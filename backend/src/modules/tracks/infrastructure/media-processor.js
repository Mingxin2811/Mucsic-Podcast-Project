import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';
import {
  COVER_MAX_BYTES,
  COVER_MAX_INPUT_EDGE,
  COVER_MAX_INPUT_PIXELS,
  COVER_MAX_OUTPUT_EDGE,
  createImageProcessor,
  createMediaConcurrencyLimiter,
  MAX_CONCURRENT_MEDIA_JOBS,
  MediaProcessingError,
  normalizeMime,
} from '../../../shared/media-processor.js';

const execFileAsync = promisify(execFile);

export const AUDIO_MAX_BYTES = 30 * 1024 * 1024;
export {
  COVER_MAX_BYTES,
  COVER_MAX_INPUT_EDGE,
  COVER_MAX_INPUT_PIXELS,
  COVER_MAX_OUTPUT_EDGE,
  MAX_CONCURRENT_MEDIA_JOBS,
  MediaProcessingError,
};

const ALLOWED_AUDIO_MIMES = new Set(['audio/mpeg', 'audio/mp3', 'application/octet-stream']);

function isToolUnavailableError(error) {
  if (!error) return false;
  if (error.killed || error.signal || error.code === 'ETIMEDOUT') return true;
  return ['ENOENT', 'EACCES', 'EPERM', 'EAGAIN', 'ENOMEM'].includes(error.code);
}

export function createMediaProcessor({
  ffmpegPath = 'ffmpeg',
  ffprobePath = 'ffprobe',
  ffprobeTimeoutMs = 5_000,
  ffmpegTimeoutMs = 120_000,
  sharpTimeoutMs = 15_000,
  maxConcurrency = MAX_CONCURRENT_MEDIA_JOBS,
  limiter = createMediaConcurrencyLimiter({ maxConcurrency }),
  imageProcessor = createImageProcessor({ sharpTimeoutMs, limiter }),
} = {}) {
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

    validateAndReencodeCover(params) {
      return imageProcessor.validateAndReencodeCover(params);
    },
  };
}
