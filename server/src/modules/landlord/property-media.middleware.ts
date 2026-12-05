import multer from 'multer';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { HttpError } from '../../shared/errors.js';
import { PROPERTY_MEDIA_LIMITS } from './property-media.validation.js';

function createUpload(maxFileSize: number, maxFiles: number) {
  return multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: maxFileSize,
      files: maxFiles,
      fields: 10,
      parts: maxFiles + 10,
    },
  });
}

function handleMulterError(error: unknown, next: NextFunction, sizeLimitMessage: string): void {
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      next(new HttpError(sizeLimitMessage, 413));
      return;
    }
    if (error.code === 'LIMIT_FILE_COUNT' || error.code === 'LIMIT_PART_COUNT' || error.code === 'LIMIT_UNEXPECTED_FILE') {
      next(new HttpError('Too many files in upload request', 400));
      return;
    }
    next(new HttpError('Invalid upload request', 400));
    return;
  }
  next(error);
}

export const receivePropertyImages: RequestHandler = (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  createUpload(
    PROPERTY_MEDIA_LIMITS.maxImageBytes,
    PROPERTY_MEDIA_LIMITS.maxImagesPerProperty,
  ).array('files', PROPERTY_MEDIA_LIMITS.maxImagesPerProperty)(req, res, (error: unknown) => {
    handleMulterError(error, next, 'Image exceeds the 10 MB size limit');
  });
};

export const receivePropertyVideo: RequestHandler = (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  createUpload(PROPERTY_MEDIA_LIMITS.maxVideoBytes, 1).single('file')(req, res, (error: unknown) => {
    handleMulterError(error, next, 'Video exceeds the 150 MB size limit');
  });
};
