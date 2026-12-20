import { randomUUID } from 'node:crypto';
import path from 'node:path';
import multer, { MulterError } from 'multer';
import { writeError } from './http.js';
import { MediaProcessingError } from './media-processor.js';

const mediaErrorStatus = {
  VALIDATION_ERROR: 400,
  PAYLOAD_TOO_LARGE: 413,
  SERVICE_UNAVAILABLE: 503,
};

export function runMiddleware(middleware, request, response) {
  return new Promise((resolve, reject) => {
    middleware(request, response, (error) => {
      if (error) reject(error);
      else resolve();
    });
  });
}

export function getMediaType(request) {
  return request.get('Content-Type')?.split(';', 1)[0].trim().toLowerCase() ?? '';
}

export function requireMultipartContentType(request, response, next) {
  if (getMediaType(request) !== 'multipart/form-data') {
    return writeError(response, 415, 'UNSUPPORTED_MEDIA_TYPE', 'Yêu cầu phải dùng multipart/form-data.');
  }
  next();
}

export function requireJsonOrMultipartContentType(request, response, next) {
  const mediaType = getMediaType(request);
  if (mediaType !== 'application/json' && mediaType !== 'multipart/form-data') {
    return writeError(
      response,
      415,
      'UNSUPPORTED_MEDIA_TYPE',
      'Yêu cầu phải dùng application/json hoặc multipart/form-data.',
    );
  }
  next();
}

export async function runMultipartOperation(
  request,
  response,
  { storage, limiter, fields, maxFileSize },
  handler,
) {
  if (!limiter.tryAcquireSlot()) {
    writeError(response, 503, 'SERVICE_UNAVAILABLE', 'Hệ thống đang bận xử lý tệp tải lên, vui lòng thử lại sau.');
    return;
  }

  let op;
  try {
    op = await storage.beginOperation();
    const upload = multer({
      storage: multer.diskStorage({
        destination: (_req, _file, cb) => cb(null, op.tempDir),
        filename: (_req, file, cb) => {
          const safeExt = path.extname(file.originalname ?? '').replace(/[^a-zA-Z0-9.]/g, '').slice(0, 16);
          cb(null, `${randomUUID()}${safeExt}`);
        },
      }),
      limits: {
        fileSize: maxFileSize,
        files: fields.reduce((sum, item) => sum + item.maxCount, 0),
        fields: 32,
        fieldSize: 256 * 1024,
      },
    }).fields(fields);

    await runMiddleware(upload, request, response);
    await handler(op);
  } finally {
    if (op) {
      await storage.cleanupTempDir(op);
      storage.endOperation(op);
    }
    limiter.releaseSlot();
  }
}

export function handleMediaHttpError(error, response) {
  if (error instanceof MediaProcessingError) {
    const status = mediaErrorStatus[error.code] ?? 500;
    writeError(response, status, error.code, error.message, error.details);
    return true;
  }
  if (error instanceof MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE' || error.code === 'LIMIT_FIELD_VALUE') {
      writeError(response, 413, 'PAYLOAD_TOO_LARGE', 'Dữ liệu gửi lên vượt quá giới hạn.');
      return true;
    }
    writeError(response, 400, 'VALIDATION_ERROR', 'Dữ liệu multipart không hợp lệ.', {
      fields: [{ field: error.field ? `body.${error.field}` : 'body', reason: 'Phần dữ liệu multipart không hợp lệ hoặc bị lặp.' }],
    });
    return true;
  }
  if (/multipart|boundary|unexpected end of form/i.test(error?.message ?? '')) {
    writeError(response, 400, 'VALIDATION_ERROR', 'Dữ liệu multipart không hợp lệ.');
    return true;
  }
  return false;
}
