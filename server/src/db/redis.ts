import { Redis } from 'ioredis';
import type { Logger } from 'pino';
import { loadEnv } from '../config/env.js';
import { resolveIsolatedTestRedisUrl } from '../test-infrastructure-safety.js';

let redisClient: Redis | null = null;
let redisLogger: Logger | undefined;

export function getTestRedisNamespace(): string | null {
  if (process.env.NODE_ENV !== 'test') return null;
  return process.env.TEST_REDIS_NAMESPACE?.trim() || null;
}

export function getNamespacedTestRedisKey(namespace: string, key: string): string {
  return isTestRunKey(key, namespace) ? key : `${namespace}:${key}`;
}

function isTestRunKey(key: string, namespace: string): boolean {
  return key.startsWith(`${namespace}:`);
}

function enforceTestRedisNamespace(namespace: string | null, operation: string, args: unknown[]): void {
  if (!namespace) return;
  const firstKey = args.find((arg) => typeof arg === 'string') as string | undefined;
  if (firstKey && !isTestRunKey(firstKey, namespace)) {
    throw new Error(`Test Redis isolation forbids ${operation} outside namespace ${namespace}.`);
  }
}

export function configureRedisLogger(logger: Logger): void {
  redisLogger = logger.child({ component: 'redis' });
}

export function getRedisClient(): Redis {
  if (!redisClient) {
    const env = loadEnv();
    if (process.env.NODE_ENV === 'test') {
      resolveIsolatedTestRedisUrl(process.env);
      if (!getTestRedisNamespace()) {
        throw new Error('Test Redis requires TEST_REDIS_NAMESPACE to isolate this test run.');
      }
    }

    redisClient = new Redis(process.env.NODE_ENV === 'test'
      ? process.env.TEST_REDIS_URL!.trim()
      : env.REDIS_URL || 'redis://localhost:6379', {
      maxRetriesPerRequest: 3,
      retryStrategy: (times) => {
        if (times > 3) return null;
        return Math.min(times * 100, 3000);
      },
      lazyConnect: true,
    });

    redisClient.on('error', (err) => {
      if (redisLogger) {
        redisLogger.error({ err }, 'Redis connection error');
      } else {
        console.error('[redis] connection error', err);
      }
    });

    redisClient.on('connect', () => {
      if (redisLogger) {
        redisLogger.info('Redis connected');
      } else {
        console.log('[redis] connected');
      }
    });
  }
  const namespace = getTestRedisNamespace();
  if (namespace) {
    return new Proxy(redisClient, {
      get(target, prop, receiver) {
        const value = Reflect.get(target, prop, receiver);
        if (typeof prop !== 'string' || typeof value !== 'function') return value;
        const method = prop.toLowerCase();
        if (method === 'flushall' || method === 'flushdb' || method === 'evalsha') {
          return () => { throw new Error(`Test Redis forbids ${method.toUpperCase()} operations.`); };
        }
        const keyMethods = new Set([
          'get', 'set', 'del', 'unlink', 'incr', 'decr', 'expire', 'pexpire', 'exists', 'eval', 'mget', 'mset',
          'sadd', 'smembers', 'srem', 'smove', 'hget', 'hset', 'hmget', 'hmset', 'hdel', 'hgetall',
          'lpush', 'rpush', 'lpop', 'rpop', 'lrange', 'linsert', 'lrem', 'zadd', 'zrange', 'zrem', 'zscore',
          'keys', 'scan', 'rename', 'renamenx', 'type', 'ttl', 'pttl', 'getdel', 'setnx',
        ]);
        if (method === 'pipeline' || method === 'multi' || method === 'transaction') {
          return (...args: unknown[]) => {
            const pipeline = Reflect.apply(value, target, args);
            if ((typeof pipeline !== 'object' && typeof pipeline !== 'function') || pipeline === null) {
              throw new Error('Redis pipeline operation did not return an object.');
            }
            return new Proxy(pipeline, {
              get(pipelineTarget, pipelineProp) {
                const pipelineValue = Reflect.get(pipelineTarget, pipelineProp);
                if (typeof pipelineProp !== 'string' || typeof pipelineValue !== 'function') return pipelineValue;
                const pipelineMethod = pipelineProp.toLowerCase();
                if (pipelineMethod === 'flushall' || pipelineMethod === 'flushdb' || pipelineMethod === 'evalsha') {
                  return () => { throw new Error(`Test Redis forbids ${pipelineMethod.toUpperCase()} operations.`); };
                }
                if (!keyMethods.has(pipelineMethod)) return pipelineValue.bind(pipelineTarget);
                if (pipelineMethod === 'mget') {
                  return (...pipelineArgs: unknown[]) => Reflect.apply(pipelineValue, pipelineTarget, pipelineArgs.map((arg) => typeof arg === 'string' ? getNamespacedTestRedisKey(namespace, arg) : arg));
                }
                if (pipelineMethod === 'mset') {
                  return (...pipelineArgs: unknown[]) => {
                    const namespacedArgs = [...pipelineArgs];
                    for (let i = 0; i < namespacedArgs.length; i += 2) {
                      const key = namespacedArgs[i];
                      if (typeof key === 'string') namespacedArgs[i] = getNamespacedTestRedisKey(namespace, key);
                    }
                    return Reflect.apply(pipelineValue, pipelineTarget, namespacedArgs);
                  };
                }
                if (pipelineMethod === 'eval') {
                  return (...pipelineArgs: unknown[]) => {
                    const scriptArgCount = typeof pipelineArgs[1] === 'number' ? pipelineArgs[1] : 0;
                    for (let i = 0; i < scriptArgCount; i++) {
                      const keyIndex = i + 2;
                      const key = pipelineArgs[keyIndex];
                      if (typeof key === 'string') pipelineArgs[keyIndex] = getNamespacedTestRedisKey(namespace, key);
                    }
                    return Reflect.apply(pipelineValue, pipelineTarget, pipelineArgs);
                  };
                }
                return (...pipelineArgs: unknown[]) => {
                  if (typeof pipelineArgs[0] === 'string') pipelineArgs[0] = getNamespacedTestRedisKey(namespace, pipelineArgs[0]);
                  return Reflect.apply(pipelineValue, pipelineTarget, pipelineArgs);
                };
              },
            });
          };
        }
        if (!keyMethods.has(method)) return value.bind(target);
        if (method === 'scan') {
          return (...args: unknown[]) => {
            const patternIndex = args.findIndex((arg) => arg === 'MATCH');
            if (patternIndex >= 0 && typeof args[patternIndex + 1] === 'string') {
              args[patternIndex + 1] = getNamespacedTestRedisKey(namespace, String(args[patternIndex + 1]).replace(/^\*$/, '*'));
            }
            return Reflect.apply(value, target, args);
          };
        }
        if (method === 'keys') {
          return () => { throw new Error('Test Redis forbids KEYS operations; use SCAN with the test-run namespace.'); };
        }
        if (method === 'eval') {
          return (...args: unknown[]) => {
            const scriptArgCount = typeof args[1] === 'number' ? args[1] : 0;
            for (let i = 0; i < scriptArgCount; i++) {
              const keyIndex = i + 2;
              const key = args[keyIndex];
              if (typeof key === 'string') args[keyIndex] = getNamespacedTestRedisKey(namespace, key);
            }
            return Reflect.apply(value, target, args);
          };
        }
        if (method === 'mget') {
          return (...args: unknown[]) => Reflect.apply(value, target, args.map((arg) => typeof arg === 'string' ? getNamespacedTestRedisKey(namespace, arg) : arg));
        }
        if (method === 'mset') {
          return (...args: unknown[]) => {
            const namespacedArgs = [...args];
            for (let i = 0; i < namespacedArgs.length; i += 2) {
              const key = namespacedArgs[i];
              if (typeof key === 'string') namespacedArgs[i] = getNamespacedTestRedisKey(namespace, key);
            }
            return Reflect.apply(value, target, namespacedArgs);
          };
        }
        return (...args: unknown[]) => {
          if (typeof args[0] === 'string') args[0] = getNamespacedTestRedisKey(namespace, args[0]);
          return Reflect.apply(value, target, args);
        };
      },
    });
  }

  return redisClient;
}

export async function connectRedis(): Promise<void> {
  const client = getRedisClient();
  if (client.status === 'wait') {
    await client.connect();
  }
}

export async function closeRedis(): Promise<void> {
  if (redisClient) {
    await redisClient.quit();
    redisClient = null;
  }
}

export function getRedis(): Redis {
  return getRedisClient();
}