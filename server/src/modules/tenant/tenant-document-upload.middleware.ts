import multer from 'multer';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { HttpError, ValidationError } from '../../shared/errors.js';

// Tenant document uploads: PDF/JPEG/PNG/WebP only, single file, 10 MB max.
// Mirrors the existing verification-document upload middleware conventions.
export const MAX_TENANT_DOCUMENT_BYTES = 10 * 1024 * 1024;

const allowedMimeTypes = new Set([
  'application/pdf', 'image/jpeg', 'image/png', 'image/webp',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_TENANT_DOCUMENT_BYTES, files: 1, fields: 4, parts: 5 },
  fileFilter: (_req, file, callback) => {
    if (!allowedMimeTypes.has(file.mimetype)) {
      callback(new ValidationError('Use a PDF, JPEG, PNG, or WebP document'));
      return;
    }
    callback(null, true);
  },
});

export const receiveTenantDocument: RequestHandler = (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  upload.single('file')(req, res, (error: unknown) => {
    if (error instanceof multer.MulterError) {
      next(error.code === 'LIMIT_FILE_SIZE'
        ? new HttpError('Document must be 10 MB or smaller', 413)
        : new ValidationError('Invalid document upload form'));
      return;
    }
    next(error);
  });
};