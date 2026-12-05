import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { v2 as cloudinary } from 'cloudinary';
import { loadEnv } from '../../config/env.js';
import { HttpError } from '../../shared/errors.js';
import { PROPERTY_MEDIA_LIMITS, type MediaFile } from './property-media.validation.js';

interface CloudinaryUploadResult {
  secure_url?: string;
  asset_id?: string;
  public_id?: string;
  format?: string;
  width?: number;
  height?: number;
  duration?: number;
  bytes?: number;
  resource_type?: string;
}

interface CloudinaryDeleteResult {
  result?: string;
}

export interface UploadedMediaAsset {
  url: string;
  publicId: string;
  resourceType: 'image' | 'video';
  mimeType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  durationSeconds: number | null;
}

function configureCloudinary(): void {
  const env = loadEnv();
  if (!env.CLOUDINARY_CLOUD_NAME || !env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET) {
    throw new HttpError('Media uploads are not configured on this server', 503);
  }
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

function streamUpload(
  file: MediaFile,
  options: Record<string, unknown>,
): Promise<CloudinaryUploadResult> {
  return new Promise<CloudinaryUploadResult>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      options,
      (error: unknown, uploaded: CloudinaryUploadResult | undefined) => {
        if (error) {
          reject(error);
          return;
        }
        if (!uploaded) {
          reject(new Error('Cloudinary returned no upload result'));
          return;
        }
        resolve(uploaded);
      },
    );
    stream.on('error', reject);
    Readable.from([file.buffer]).pipe(stream);
  }).catch((error: unknown) => {
    const uploadError = new HttpError('Media upload failed', 502);
    uploadError.cause = error;
    throw uploadError;
  });
}

export async function uploadPropertyMedia(file: MediaFile, kind: 'image' | 'video'): Promise<UploadedMediaAsset> {
  configureCloudinary();

  if (kind === 'image') {
    if (file.size > PROPERTY_MEDIA_LIMITS.maxImageBytes) {
      throw new HttpError('Image must be 10 MB or smaller', 413);
    }
  } else {
    if (file.size > PROPERTY_MEDIA_LIMITS.maxVideoBytes) {
      throw new HttpError('Video must be 150 MB or smaller', 413);
    }
  }

  const folder = `getkeja/properties/media`;
  const result = await streamUpload(file, {
    folder,
    public_id: randomUUID(),
    resource_type: kind,
    overwrite: false,
    allowed_formats: kind === 'image'
      ? ['jpg', 'jpeg', 'png', 'webp']
      : ['mp4', 'mov', 'webm'],
    transformation: kind === 'image'
      ? [{ width: 2048, height: 2048, crop: 'limit', quality: 'auto' }]
      : [],
  });

  if (!result.secure_url || !result.public_id) {
    throw new HttpError('Media provider returned incomplete upload metadata', 502);
  }

  const format = (result.format ?? (kind === 'image' ? 'jpeg' : 'mp4')).toLowerCase();
  const mimeType = kind === 'image'
    ? format === 'jpg' || format === 'jpeg' ? 'image/jpeg' : `image/${format}`
    : format === 'mov' || format === 'quicktime' ? 'video/quicktime' : `video/${format}`;

  return {
    url: result.secure_url,
    publicId: result.public_id,
    resourceType: kind,
    mimeType,
    sizeBytes: result.bytes ?? file.size,
    width: result.width ?? null,
    height: result.height ?? null,
    durationSeconds: kind === 'video' && typeof result.duration === 'number'
      ? Math.floor(result.duration)
      : null,
  };
}

export async function uploadProviderMedia(
  file: MediaFile,
  kind: 'image' | 'video',
  folder: string,
): Promise<UploadedMediaAsset> {
  configureCloudinary();
  const result = await streamUpload(file, {
    folder,
    public_id: randomUUID(),
    resource_type: kind,
    overwrite: false,
    allowed_formats: kind === 'image'
      ? ['jpg', 'jpeg', 'png', 'webp']
      : ['mp4', 'mov', 'webm'],
    transformation: kind === 'image'
      ? [{ width: 2048, height: 2048, crop: 'limit', quality: 'auto' }]
      : [],
  });
  if (!result.secure_url || !result.public_id) {
    throw new HttpError('Media provider returned incomplete upload metadata', 502);
  }
  const format = (result.format ?? (kind === 'image' ? 'jpeg' : 'mp4')).toLowerCase();
  return {
    url: result.secure_url,
    publicId: result.public_id,
    resourceType: kind,
    mimeType: kind === 'image'
      ? format === 'jpg' || format === 'jpeg' ? 'image/jpeg' : `image/${format}`
      : format === 'mov' || format === 'quicktime' ? 'video/quicktime' : `video/${format}`,
    sizeBytes: result.bytes ?? file.size,
    width: result.width ?? null,
    height: result.height ?? null,
    durationSeconds: kind === 'video' && typeof result.duration === 'number'
      ? Math.floor(result.duration)
      : null,
  };
}

export async function deleteMediaAsset(publicId: string, resourceType: 'image' | 'video'): Promise<void> {
  configureCloudinary();
  try {
    const result = await cloudinary.uploader.destroy(publicId, {
      resource_type: resourceType,
      type: 'upload',
    }) as CloudinaryDeleteResult;
    if (result.result !== 'ok' && result.result !== 'not found') {
      throw new Error('Cloudinary did not confirm asset deletion');
    }
  } catch {
    throw new HttpError('Media provider could not delete this asset', 502);
  }
}
