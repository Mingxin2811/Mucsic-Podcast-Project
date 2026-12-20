import { readFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

export const IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const COVER_MAX_BYTES = IMAGE_MAX_BYTES;
export const AVATAR_MAX_BYTES = IMAGE_MAX_BYTES;
export const IMAGE_MAX_INPUT_EDGE = 4096;
export const COVER_MAX_INPUT_EDGE = IMAGE_MAX_INPUT_EDGE;
export const IMAGE_MAX_INPUT_PIXELS = 16_000_000;
export const COVER_MAX_INPUT_PIXELS = IMAGE_MAX_INPUT_PIXELS;
export const COVER_MAX_OUTPUT_EDGE = 1024;
export const AVATAR_OUTPUT_SIZE = 512;
export const MAX_CONCURRENT_MEDIA_JOBS = 2;

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'application/octet-stream']);
const ALLOWED_IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png']);

export class MediaProcessingError extends Error {
  constructor(code, message, details) {
    super(message);
    this.code = code;
    this.details = details;
  }
}

export function normalizeMime(mime) {
  if (typeof mime !== 'string') return '';
  return mime.split(';', 1)[0].trim().toLowerCase();
}

function withTimeout(promise, timeoutMs, onTimeoutMessage) {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(new MediaProcessingError('SERVICE_UNAVAILABLE', onTimeoutMessage));
    }, timeoutMs);
    timer.unref?.();
  });
  return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timer));
}

export function createMediaConcurrencyLimiter({ maxConcurrency = MAX_CONCURRENT_MEDIA_JOBS } = {}) {
  let activeJobs = 0;

  return {
    tryAcquireSlot() {
      if (activeJobs >= maxConcurrency) return false;
      activeJobs += 1;
      return true;
    },

    releaseSlot() {
      if (activeJobs > 0) activeJobs -= 1;
    },

    getActiveJobCount() {
      return activeJobs;
    },
  };
}

export function createImageProcessor({
  sharpTimeoutMs = 15_000,
  limiter = createMediaConcurrencyLimiter(),
} = {}) {
  async function validateAndReencodeImage({
    tempPath,
    originalName,
    declaredMime,
    size,
    outputDir,
    field,
    label,
    maxBytes,
    resizeOptions,
    outputPrefix,
  }) {
    if (size > maxBytes) {
      throw new MediaProcessingError('PAYLOAD_TOO_LARGE', `${label} vượt quá giới hạn 5 MiB.`);
    }
    if (size <= 0) {
      throw new MediaProcessingError('VALIDATION_ERROR', `${label} không hợp lệ.`, {
        fields: [{ field, reason: `File ${label.toLowerCase()} rỗng hoặc không hợp lệ.` }],
      });
    }

    const ext = path.extname(originalName ?? '').toLowerCase();
    if (!ALLOWED_IMAGE_EXTS.has(ext)) {
      throw new MediaProcessingError('VALIDATION_ERROR', `${label} không hợp lệ.`, {
        fields: [{ field, reason: `${label} phải có định dạng JPG hoặc PNG.` }],
      });
    }

    const mime = normalizeMime(declaredMime);
    if (mime && !ALLOWED_IMAGE_MIMES.has(mime)) {
      throw new MediaProcessingError('VALIDATION_ERROR', `${label} không hợp lệ.`, {
        fields: [{ field, reason: `MIME ${label.toLowerCase()} không được hỗ trợ.` }],
      });
    }

    const inputBuffer = await readFile(tempPath);

    const processImage = async () => {
      let metadata;
      try {
        metadata = await sharp(inputBuffer, { limitInputPixels: IMAGE_MAX_INPUT_PIXELS }).metadata();
      } catch {
        throw new MediaProcessingError('VALIDATION_ERROR', `${label} không hợp lệ.`, {
          fields: [{ field, reason: 'Không thể đọc ảnh JPG/PNG hợp lệ hoặc ảnh vượt giới hạn pixel.' }],
        });
      }

      const format = metadata.format;
      if (format !== 'jpeg' && format !== 'png') {
        throw new MediaProcessingError('VALIDATION_ERROR', `${label} không hợp lệ.`, {
          fields: [{ field, reason: `Nội dung ${label.toLowerCase()} phải là JPG hoặc PNG.` }],
        });
      }

      const expectedMimeFormat = (mime === 'image/jpeg' || mime === 'image/jpg')
        ? 'jpeg'
        : (mime === 'image/png' ? 'png' : undefined);
      if (expectedMimeFormat && expectedMimeFormat !== format) {
        throw new MediaProcessingError('VALIDATION_ERROR', `${label} không hợp lệ.`, {
          fields: [{ field, reason: 'MIME khai báo mâu thuẫn với định dạng thực tế của ảnh.' }],
        });
      }

      const expectedExtFormat = ext === '.png' ? 'png' : 'jpeg';
      if (expectedExtFormat !== format) {
        throw new MediaProcessingError('VALIDATION_ERROR', `${label} không hợp lệ.`, {
          fields: [{ field, reason: 'Phần mở rộng file mâu thuẫn với định dạng thực tế của ảnh.' }],
        });
      }

      const { width, height } = metadata;
      if (!Number.isInteger(width) || !Number.isInteger(height) ||
          width < 1 || height < 1 ||
          width > IMAGE_MAX_INPUT_EDGE || height > IMAGE_MAX_INPUT_EDGE ||
          width * height > IMAGE_MAX_INPUT_PIXELS) {
        throw new MediaProcessingError('VALIDATION_ERROR', `${label} không hợp lệ.`, {
          fields: [{ field, reason: 'Kích thước ảnh vượt quá giới hạn 4.096 px mỗi cạnh hoặc 16 triệu pixel.' }],
        });
      }

      const outputExt = format === 'png' ? 'png' : 'jpg';
      const outputPath = path.join(outputDir, `${outputPrefix}.${outputExt}`);
      const pipeline = sharp(inputBuffer, { limitInputPixels: IMAGE_MAX_INPUT_PIXELS })
        .rotate()
        .resize(resizeOptions);

      if (outputExt === 'png') {
        await pipeline.png().toFile(outputPath);
      } else {
        await pipeline.jpeg({ quality: 85 }).toFile(outputPath);
      }

      return { outputPath, ext: outputExt };
    };

    return withTimeout(
      processImage(),
      sharpTimeoutMs,
      `Công cụ xử lý ${label.toLowerCase()} quá thời gian cho phép.`,
    );
  }

  return {
    tryAcquireSlot() {
      return limiter.tryAcquireSlot();
    },

    releaseSlot() {
      limiter.releaseSlot();
    },

    getActiveJobCount() {
      return limiter.getActiveJobCount();
    },

    validateAndReencodeCover({ tempPath, originalName, declaredMime, size, outputDir }) {
      return validateAndReencodeImage({
        tempPath,
        originalName,
        declaredMime,
        size,
        outputDir,
        field: 'body.coverImage',
        label: 'Ảnh bìa',
        maxBytes: COVER_MAX_BYTES,
        resizeOptions: {
          width: COVER_MAX_OUTPUT_EDGE,
          height: COVER_MAX_OUTPUT_EDGE,
          fit: 'inside',
          withoutEnlargement: true,
        },
        outputPrefix: 'processed-cover',
      });
    },

    validateAndReencodeAvatar({ tempPath, originalName, declaredMime, size, outputDir }) {
      return validateAndReencodeImage({
        tempPath,
        originalName,
        declaredMime,
        size,
        outputDir,
        field: 'body.avatar',
        label: 'Ảnh đại diện',
        maxBytes: AVATAR_MAX_BYTES,
        resizeOptions: {
          width: AVATAR_OUTPUT_SIZE,
          height: AVATAR_OUTPUT_SIZE,
          fit: 'cover',
          position: 'centre',
        },
        outputPrefix: 'processed-avatar',
      });
    },
  };
}
