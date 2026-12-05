import { describe, expect, it } from 'vitest';
import { HttpError, ValidationError } from '../../shared/errors.js';
import {
  PROPERTY_MEDIA_LIMITS,
  validateImageCount,
  validateMediaFile,
  validateVideoDuration,
  type MediaFile,
} from './property-media.validation.js';

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j7YkAAAAASUVORK5CYII=',
  'base64',
);

function mp4(): Buffer {
  const buffer = Buffer.alloc(32);
  buffer.writeUInt32BE(buffer.length, 0);
  buffer.write('ftyp', 4);
  buffer.write('isom', 8);
  buffer.writeUInt32BE(0, 12);
  buffer.write('isomiso2avc1mp41', 16);
  return buffer;
}

function file(buffer: Buffer, mimetype: string, size = buffer.length): MediaFile {
  return { buffer, mimetype, size, originalname: 'upload' };
}

describe('Property media validation', () => {
  it('accepts image and video at their exact configured byte limits', async () => {
    await expect(
      validateMediaFile(file(png, 'image/png', PROPERTY_MEDIA_LIMITS.maxImageBytes), 'image'),
    ).resolves.toBeUndefined();
    await expect(
      validateMediaFile(file(mp4(), 'video/mp4', PROPERTY_MEDIA_LIMITS.maxVideoBytes), 'video'),
    ).resolves.toBeUndefined();
  });

  it('rejects image and video files one byte above their respective limits', async () => {
    await expect(
      validateMediaFile(file(png, 'image/png', PROPERTY_MEDIA_LIMITS.maxImageBytes + 1), 'image'),
    ).rejects.toMatchObject({ status: 413 });
    await expect(
      validateMediaFile(file(mp4(), 'video/mp4', PROPERTY_MEDIA_LIMITS.maxVideoBytes + 1), 'video'),
    ).rejects.toMatchObject({ status: 413 });
  });

  it('rejects unsupported and mismatched MIME types based on file content', async () => {
    await expect(validateMediaFile(file(png, 'image/gif'), 'image')).rejects.toBeInstanceOf(
      ValidationError,
    );
    await expect(validateMediaFile(file(png, 'image/jpeg'), 'image')).rejects.toBeInstanceOf(
      ValidationError,
    );
  });

  it('enforces the per-property image count boundary', () => {
    expect(() => validateImageCount(4, 1)).not.toThrow();
    expect(() => validateImageCount(5, 1)).toThrow(HttpError);
    expect(() => validateImageCount(0, 5)).not.toThrow();
    expect(() => validateImageCount(0, 6)).toThrow(HttpError);
  });

  it('accepts a 60-second video and rejects missing, zero, or over-limit duration', () => {
    expect(() => validateVideoDuration(60)).not.toThrow();
    expect(() => validateVideoDuration(null)).toThrow(ValidationError);
    expect(() => validateVideoDuration(0)).toThrow(ValidationError);
    expect(() => validateVideoDuration(60.01)).toThrow(ValidationError);
  });
});
