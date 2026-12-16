import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import sharp from 'sharp';

const execFileAsync = promisify(execFile);

export const AUDIO_MAX_BYTES = 30 * 1024 * 1024;
export const COVER_MAX_BYTES = 5 * 1024 * 1024;
export const COVER_MAX_INPUT_EDGE = 4096;
export const COVER_MAX_INPUT_PIXELS = 16_000_000;
export const COVER_MAX_OUTPUT_EDGE = 1024;
export const MAX_CONCURRENT_MEDIA_JOBS = 2;

const ALLOWED_AUDIO_MIMES = new Set(['audio/mpeg', 'audio/mp3', 'application/octet-stream']);
const ALLOWED_COVER_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'application/octet-stream']);
const ALLOWED_COVER_EXTS = new Set(['.jpg', '.jpeg', '.png']);

export class MediaProcessingError extends Error {
  constructor(code, message, details) {
    super(message);
    this.code = code;
    this.details = details;
  }
}

function isToolUnavailableError(error) {
  if (!error) return false;
  if (error.killed || error.signal || error.code === 'ETIMEDOUT') return true;
  return ['ENOENT', 'EACCES', 'EPERM', 'EAGAIN', 'ENOMEM'].includes(error.code);
}

function normalizeMime(mime) {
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

export function createMediaProcessor({
  ffmpegPath = 'ffmpeg',
  ffprobePath = 'ffprobe',
  ffprobeTimeoutMs = 5_000,
  ffmpegTimeoutMs = 120_000,
  sharpTimeoutMs = 15_000,
  maxConcurrency = MAX_CONCURRENT_MEDIA_JOBS,
} = {}) {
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

    async inspectAndVerifyAudio({ tempPath, originalName, declaredMime, size }) {
      if (size > AUDIO_MAX_BYTES) {
        throw new MediaProcessingError('PAYLOAD_TOO_LARGE', 'File âm thanh vượt quá giới hạn 30 MiB.');
      }
      if (size <= 0) {
        throw new MediaProcessingError('VALIDATION_ERROR', 'File âm thanh không hợp lệ.', {
          fields: [{ field: 'body.audioFile', reason: 'File âm thanh rỗng hoặc không hợp lệ.' }],
        });
      }

      const ext = path.extname(originalName ?? '').toLowerCase();
      if (ext !== '.mp3') {
        throw new MediaProcessingError('VALIDATION_ERROR', 'File âm thanh không hợp lệ.', {
          fields: [{ field: 'body.audioFile', reason: 'File âm thanh phải có phần mở rộng .mp3.' }],
        });
      }

      const mime = normalizeMime(declaredMime);
      if (mime && !ALLOWED_AUDIO_MIMES.has(mime)) {
        throw new MediaProcessingError('VALIDATION_ERROR', 'File âm thanh không hợp lệ.', {
          fields: [{ field: 'body.audioFile', reason: 'MIME khai báo không khớp định dạng MP3.' }],
        });
      }

      let probeOutput;
      try {
        const result = await execFileAsync(
          ffprobePath,
          ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', tempPath],
          { timeout: ffprobeTimeoutMs, windowsHide: true, maxBuffer: 4 * 1024 * 1024 },
        );
        probeOutput = result.stdout;
      } catch (error) {
        if (isToolUnavailableError(error)) {
          throw new MediaProcessingError('SERVICE_UNAVAILABLE', 'Công cụ kiểm tra âm thanh tạm thời không khả dụng.');
        }
        throw new MediaProcessingError('VALIDATION_ERROR', 'File âm thanh không hợp lệ.', {
          fields: [{ field: 'body.audioFile', reason: 'Không thể đọc metadata định dạng MP3.' }],
        });
      }

      let parsed;
      try {
        parsed = JSON.parse(probeOutput);
      } catch {
        throw new MediaProcessingError('VALIDATION_ERROR', 'File âm thanh không hợp lệ.', {
          fields: [{ field: 'body.audioFile', reason: 'Định dạng MP3 không hợp lệ.' }],
        });
      }

      const formatNames = String(parsed?.format?.format_name ?? '')
        .split(',')
        .map((item) => item.trim().toLowerCase());
      const streams = Array.isArray(parsed?.streams) ? parsed.streams : [];
      const audioStreams = streams.filter((stream) => stream.codec_type === 'audio');
      const disallowedStreams = streams.filter(
        (stream) => stream.codec_type !== 'audio' && !(stream.codec_type === 'video' && stream.disposition?.attached_pic === 1),
      );
      const mp3Stream = audioStreams.find((stream) => stream.codec_name === 'mp3');

      if (!formatNames.includes('mp3') || !mp3Stream || audioStreams.length !== 1 || disallowedStreams.length > 0) {
        throw new MediaProcessingError('VALIDATION_ERROR', 'File âm thanh không hợp lệ.', {
          fields: [{ field: 'body.audioFile', reason: 'File âm thanh phải đúng định dạng và codec MP3.' }],
        });
      }

      const rawDuration = Number(parsed?.format?.duration ?? mp3Stream.duration);
      if (!Number.isFinite(rawDuration) || rawDuration <= 0) {
        throw new MediaProcessingError('VALIDATION_ERROR', 'File âm thanh không hợp lệ.', {
          fields: [{ field: 'body.audioFile', reason: 'Không xác định được thời lượng hợp lệ của file MP3.' }],
        });
      }

      try {
        await execFileAsync(
          ffmpegPath,
          ['-v', 'error', '-xerror', '-i', tempPath, '-map', '0:a:0', '-f', 'null', '-'],
          { timeout: ffmpegTimeoutMs, windowsHide: true, maxBuffer: 4 * 1024 * 1024 },
        );
      } catch (error) {
        if (isToolUnavailableError(error)) {
          throw new MediaProcessingError('SERVICE_UNAVAILABLE', 'Công cụ giải mã âm thanh tạm thời không khả dụng.');
        }
        throw new MediaProcessingError('VALIDATION_ERROR', 'File âm thanh không hợp lệ.', {
          fields: [{ field: 'body.audioFile', reason: 'File MP3 bị hỏng hoặc không thể giải mã hoàn chỉnh.' }],
        });
      }

      return { duration: Math.ceil(rawDuration) };
    },

    async validateAndReencodeCover({ tempPath, originalName, declaredMime, size, outputDir }) {
      if (size > COVER_MAX_BYTES) {
        throw new MediaProcessingError('PAYLOAD_TOO_LARGE', 'Ảnh bìa vượt quá giới hạn 5 MiB.');
      }
      if (size <= 0) {
        throw new MediaProcessingError('VALIDATION_ERROR', 'Ảnh bìa không hợp lệ.', {
          fields: [{ field: 'body.coverImage', reason: 'File ảnh bìa rỗng hoặc không hợp lệ.' }],
        });
      }

      const ext = path.extname(originalName ?? '').toLowerCase();
      if (!ALLOWED_COVER_EXTS.has(ext)) {
        throw new MediaProcessingError('VALIDATION_ERROR', 'Ảnh bìa không hợp lệ.', {
          fields: [{ field: 'body.coverImage', reason: 'Ảnh bìa phải có định dạng JPG hoặc PNG.' }],
        });
      }

      const mime = normalizeMime(declaredMime);
      if (mime && !ALLOWED_COVER_MIMES.has(mime)) {
        throw new MediaProcessingError('VALIDATION_ERROR', 'Ảnh bìa không hợp lệ.', {
          fields: [{ field: 'body.coverImage', reason: 'MIME ảnh bìa không được hỗ trợ.' }],
        });
      }

      const inputBuffer = await readFile(tempPath);

      const processImage = async () => {
        let metadata;
        try {
          metadata = await sharp(inputBuffer, { limitInputPixels: COVER_MAX_INPUT_PIXELS }).metadata();
        } catch {
          throw new MediaProcessingError('VALIDATION_ERROR', 'Ảnh bìa không hợp lệ.', {
            fields: [{ field: 'body.coverImage', reason: 'Không thể đọc ảnh JPG/PNG hợp lệ hoặc ảnh vượt giới hạn pixel.' }],
          });
        }

        const format = metadata.format;
        if (format !== 'jpeg' && format !== 'png') {
          throw new MediaProcessingError('VALIDATION_ERROR', 'Ảnh bìa không hợp lệ.', {
            fields: [{ field: 'body.coverImage', reason: 'Nội dung ảnh bìa phải là JPG hoặc PNG.' }],
          });
        }

        const expectedMimeFormat = (mime === 'image/jpeg' || mime === 'image/jpg')
          ? 'jpeg'
          : (mime === 'image/png' ? 'png' : undefined);
        if (expectedMimeFormat && expectedMimeFormat !== format) {
          throw new MediaProcessingError('VALIDATION_ERROR', 'Ảnh bìa không hợp lệ.', {
            fields: [{ field: 'body.coverImage', reason: 'MIME khai báo mâu thuẫn với định dạng thực tế của ảnh.' }],
          });
        }

        const expectedExtFormat = ext === '.png' ? 'png' : 'jpeg';
        if (expectedExtFormat !== format) {
          throw new MediaProcessingError('VALIDATION_ERROR', 'Ảnh bìa không hợp lệ.', {
            fields: [{ field: 'body.coverImage', reason: 'Phần mở rộng file mâu thuẫn với định dạng thực tế của ảnh.' }],
          });
        }

        const { width, height } = metadata;
        if (!Number.isInteger(width) || !Number.isInteger(height) ||
            width < 1 || height < 1 ||
            width > COVER_MAX_INPUT_EDGE || height > COVER_MAX_INPUT_EDGE ||
            width * height > COVER_MAX_INPUT_PIXELS) {
          throw new MediaProcessingError('VALIDATION_ERROR', 'Ảnh bìa không hợp lệ.', {
            fields: [{ field: 'body.coverImage', reason: 'Kích thước ảnh vượt quá giới hạn 4.096 px mỗi cạnh hoặc 16 triệu pixel.' }],
          });
        }

        const outputExt = format === 'png' ? 'png' : 'jpg';
        const outputPath = path.join(outputDir, `processed-cover.${outputExt}`);
        const pipeline = sharp(inputBuffer, { limitInputPixels: COVER_MAX_INPUT_PIXELS })
          .rotate()
          .resize({
            width: COVER_MAX_OUTPUT_EDGE,
            height: COVER_MAX_OUTPUT_EDGE,
            fit: 'inside',
            withoutEnlargement: true,
          });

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
        'Công cụ xử lý ảnh bìa quá thời gian cho phép.',
      );
    },
  };
}
