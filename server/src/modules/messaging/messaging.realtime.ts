import type { Server as HttpServer } from 'node:http';
import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { createHash } from 'node:crypto';
import { getRedisClient } from '../../db/redis.js';
import { pool } from '../../db/pool.js';
import { validateAccessToken } from '../auth/session.service.js';
import * as repo from './messaging.repository.js';

const CHANNEL = 'getkeja:messaging:events';
const sockets = new Map<string, Set<RealtimeSocket>>();

interface RealtimeSocket {
  send: (payload: string) => void;
  close: (code?: number, reason?: string) => void;
  conversationIds: Set<string>;
  userId: string;
  receiveBuffer: Buffer;
}

interface WebSocketFrame {
  payload: Buffer;
  opcode: number;
  length: number;
}

function websocketAccept(key: string): string {
  return createHash('sha1')
    .update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
    .digest('base64');
}

function encodeTextFrame(payload: string): Buffer {
  const data = Buffer.from(payload);
  if (data.length < 126) {
    const frame = Buffer.allocUnsafe(2 + data.length);
    frame[0] = 0x81;
    frame[1] = data.length;
    data.copy(frame, 2);
    return frame;
  }
  if (data.length < 65536) {
    const frame = Buffer.allocUnsafe(4 + data.length);
    frame[0] = 0x81;
    frame[1] = 126;
    frame.writeUInt16BE(data.length, 2);
    data.copy(frame, 4);
    return frame;
  }
  const frame = Buffer.allocUnsafe(10 + data.length);
  frame[0] = 0x81;
  frame[1] = 127;
  frame.writeBigUInt64BE(BigInt(data.length), 2);
  data.copy(frame, 10);
  return frame;
}

function parseFrame(buffer: Buffer): WebSocketFrame | null {
  if (buffer.length < 2) return null;
  const second = buffer[1]!;
  const masked = (second & 0x80) !== 0;
  let length = second & 0x7f;
  let offset = 2;
  if (length === 126) {
    if (buffer.length < 4) return null;
    length = buffer.readUInt16BE(2);
    offset = 4;
  } else if (length === 127) {
    if (buffer.length < 10) return null;
    const value = buffer.readBigUInt64BE(2);
    if (value > BigInt(Number.MAX_SAFE_INTEGER)) return null;
    length = Number(value);
    offset = 10;
  }
  const maskOffset = masked ? offset : 0;
  if (masked) {
    if (buffer.length < offset + 4) return null;
  }
  const payloadOffset = masked ? offset + 4 : offset;
  if (buffer.length < payloadOffset + length) return null;
  let payload = buffer.subarray(payloadOffset, payloadOffset + length);
  if (masked) {
    payload = Buffer.from(payload);
    const mask = buffer.subarray(offset, offset + 4);
    for (let index = 0; index < payload.length; index += 1) {
      payload[index] = payload[index]! ^ mask[index % 4]!;
    }
  }
  return {
    payload,
    opcode: buffer[0]! & 0x0f,
    length: payloadOffset + length,
  };
}

export async function attachMessagingRealtime(server: HttpServer): Promise<void> {
  server.on('upgrade', async (request: IncomingMessage, socket: Duplex, head: Buffer) => {
    if (request.url !== '/api/v1/messaging/realtime') {
      socket.destroy();
      return;
    }
    const token = readToken(request);
    if (!token) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }
    const session = await validateAccessToken(token);
    if (!session) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }
    const key = request.headers['sec-websocket-key'];
    if (typeof key !== 'string') {
      socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
      socket.destroy();
      return;
    }
    socket.write(
      `HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${websocketAccept(key)}\r\n\r\n`,
    );
    const realtimeSocket = createRealtimeSocket(socket, session.user.id);
    socket.on('data', (buffer: Buffer) => handleSocketData(realtimeSocket, buffer));
    socket.on('close', () => removeRealtimeSocket(realtimeSocket));
  });

  const redis = getRedisClient();
  const subscriber = redis.duplicate();
  await subscriber.connect();
  await subscriber.subscribe(CHANNEL);
  subscriber.on('message', (_channel, payload) => {
    try {
      const event = JSON.parse(payload) as {
        conversationId: string;
        message: Record<string, unknown>;
      };
      broadcastConversationEvent(event.conversationId, event.message);
    } catch {
      // Ignore malformed cross-process events.
    }
  });
}

function readToken(request: IncomingMessage): string | null {
  const authorization = request.headers.authorization;
  if (typeof authorization === 'string' && authorization.startsWith('Bearer ')) {
    return authorization.slice(7);
  }
  const headerToken = request.headers['x-access-token'];
  if (typeof headerToken === 'string') return headerToken;
  const url = new URL(request.url ?? '/', 'http://localhost');
  return url.searchParams.get('access_token');
}

function createRealtimeSocket(socket: Duplex, userId: string): RealtimeSocket {
  const realtime: RealtimeSocket = {
    conversationIds: new Set(),
    receiveBuffer: Buffer.alloc(0),
    userId,
    send: (payload) => socket.write(encodeTextFrame(payload)),
    close: (code = 1000, reason = '') => {
      const reasonBuffer = Buffer.from(reason);
      const frame = Buffer.allocUnsafe(2 + reasonBuffer.length);
      frame[0] = 0x88;
      frame[1] = reasonBuffer.length;
      frame.writeUInt16BE(code, 2);
      reasonBuffer.copy(frame, 4);
      socket.write(frame);
      socket.end();
    },
  };
  return realtime;
}

async function handleSocketData(socket: RealtimeSocket, buffer: Buffer): Promise<void> {
  socket.receiveBuffer = Buffer.concat([socket.receiveBuffer, buffer]);
  while (socket.receiveBuffer.length >= 2) {
    const frame = parseFrame(socket.receiveBuffer);
    if (!frame) return;
    socket.receiveBuffer = socket.receiveBuffer.subarray(frame.length);
    if (frame.opcode === 8) {
      socket.close();
      return;
    }
    if (frame.opcode === 9) {
      socket.send(JSON.stringify({ type: 'pong' }));
      continue;
    }
    if (frame.opcode !== 1) continue;
    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(frame.payload.toString()) as Record<string, unknown>;
    } catch {
      socket.send(JSON.stringify({ type: 'error', error: 'INVALID_PAYLOAD' }));
      continue;
    }
    if (payload.type !== 'subscribe') continue;
    const conversationId = typeof payload.conversationId === 'string'
      ? payload.conversationId
      : null;
    if (!conversationId) continue;
    const participant = await repo.isActiveParticipant(pool, conversationId, socket.userId);
    if (!participant) {
      socket.send(JSON.stringify({ type: 'error', error: 'FORBIDDEN' }));
      continue;
    }
    socket.conversationIds.add(conversationId);
    sockets.set(conversationId, new Set([...(sockets.get(conversationId) ?? []), socket]));
    socket.send(JSON.stringify({ type: 'subscribed', conversationId }));
  }
}

function removeRealtimeSocket(socket: RealtimeSocket): void {
  for (const conversationId of socket.conversationIds) {
    const set = sockets.get(conversationId);
    set?.delete(socket);
    if (set?.size === 0) sockets.delete(conversationId);
  }
}

function broadcastConversationEvent(conversationId: string, message: Record<string, unknown>): void {
  const payload = JSON.stringify({ type: 'message.created', conversationId, message });
  for (const socket of sockets.get(conversationId) ?? []) {
    socket.send(payload);
  }
}

export async function publishMessagingEvent(
  conversationId: string,
  message: Record<string, unknown>,
): Promise<void> {
  const redis = getRedisClient();
  await redis.publish(CHANNEL, JSON.stringify({ conversationId, message }));
  broadcastConversationEvent(conversationId, message);
}
