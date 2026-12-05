import multer from 'multer';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { HttpError } from '../../shared/errors.js';
import { PROPERTY_MEDIA_LIMITS } from '../landlord/property-media.validation.js';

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

function handle(error: unknown, next: NextFunction, sizeMessage: string): void {
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      next(new HttpError(sizeMessage, 413));
      return;
    }
    if (error.code === 'LIMIT_FILE_COUNT' || error.code === 'LIMIT_PART_COUNT') {
      next(new HttpError('Too many files in upload request', 400));
      return;
    }
    next(new HttpError('Invalid upload request', 400));
    return;
  }
  next(error);
}

export const receiveProviderImages: RequestHandler = (req: Request, _res: Response, next: NextFunction) => {
  createUpload(PROPERTY_MEDIA_LIMITS.maxImageBytes, 30).array('files', 30)(req, _res, (error) => {
    handle(error, next, 'Image exceeds the 10 MB size limit');
  });
};

export const receiveProviderCover: RequestHandler = (req: Request, _res: Response, next: NextFunction) => {
  createUpload(PROPERTY_MEDIA_LIMITS.maxImageBytes, 1).single('file')(req, _res, (error) => {
    handle(error, next, 'Image exceeds the 10 MB size limit');
  });
};

export const receiveProviderVideo: RequestHandler = (req: Request, _res: Response, next: NextFunction) => {
  createUpload(PROPERTY_MEDIA_LIMITS.maxVideoBytes, 1).single('file')(req, _res, (error) => {
    handle(error, next, 'Video exceeds the 150 MB size limit');
  });
};
