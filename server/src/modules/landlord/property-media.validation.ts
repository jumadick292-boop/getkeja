import { fileTypeFromBuffer } from 'file-type';
import { HttpError, ValidationError } from '../../shared/errors.js';

// Configurable limits (kept in one place so operators can tune them).
export const PROPERTY_MEDIA_LIMITS = {
  maxImageBytes: 10 * 1024 * 1024, // 10 MB per image
  maxImagesPerProperty: 5,
  minImagesForPublication: 2,
  allowedImageMimes: new Set(['image/jpeg', 'image/png', 'image/webp']),
  maxVideoBytes: 150 * 1024 * 1024, // 150 MB per video
  maxVideoDurationSeconds: 60, // 1 minute
  allowedVideoMimes: new Set(['video/mp4', 'video/quicktime', 'video/webm']),
} as const;

export interface MediaFile {
  buffer: Buffer;
  mimetype: string;
  size: number;
  originalname: string;
}

export async function validateMediaFile(file: MediaFile, kind: 'image' | 'video'): Promise<void> {
  if (kind === 'image') {
    if (file.size > PROPERTY_MEDIA_LIMITS.maxImageBytes) {
      throw new HttpError('Image must be 10 MB or smaller', 413);
    }
  } else {
    if (file.size > PROPERTY_MEDIA_LIMITS.maxVideoBytes) {
      throw new HttpError('Video must be 150 MB or smaller', 413);
    }
  }

  const detectedType = await fileTypeFromBuffer(file.buffer);
  const allowed = kind === 'image' ? PROPERTY_MEDIA_LIMITS.allowedImageMimes : PROPERTY_MEDIA_LIMITS.allowedVideoMimes;
  if (!detectedType || !allowed.has(detectedType.mime) || detectedType.mime !== file.mimetype) {
    throw new ValidationError(
      kind === 'image'
        ? 'Only JPEG, PNG, and WebP images are supported'
        : 'Only MP4, QuickTime and WebM videos are supported',
    );
  }
}

export function validateVideoDuration(durationSeconds: number | null): void {
  if (
    durationSeconds === null ||
    !Number.isFinite(durationSeconds) ||
    durationSeconds <= 0 ||
    durationSeconds > PROPERTY_MEDIA_LIMITS.maxVideoDurationSeconds
  ) {
    throw new ValidationError('Video duration must be greater than 0 and no longer than 60 seconds');
  }
}

export function validateImageCount(existing: number, adding: number): void {
  if (existing + adding > PROPERTY_MEDIA_LIMITS.maxImagesPerProperty) {
    throw new HttpError(
      `A property listing can have at most ${PROPERTY_MEDIA_LIMITS.maxImagesPerProperty} photos`,
      400,
    );
  }
}
