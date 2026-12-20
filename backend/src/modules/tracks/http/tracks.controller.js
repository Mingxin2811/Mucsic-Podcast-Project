import { open } from 'node:fs/promises';
import path from 'node:path';
import express from 'express';
import {
  collectUnexpectedQueryFields,
  handleCommonHttpError,
  parseJsonRequest,
  parsePositiveInt,
  rejectUnexpectedQuery,
  writeError,
  writeUnauthorized,
} from '../../../shared/http.js';
import {
  getMediaType,
  handleMediaHttpError,
  requireJsonOrMultipartContentType,
  requireMultipartContentType,
  runMiddleware,
  runMultipartOperation,
} from '../../../shared/multipart.js';
import { isDatabaseUnavailable } from '../../../shared/postgres.js';
import { TrackError } from '../application/tracks.service.js';
import {
  GUEST_COOKIE_NAME,
  guestCookieOptions,
  resolveGuestIdentity,
} from '../infrastructure/guest-cookie.js';
import {
  AUDIO_MAX_BYTES,
  COVER_MAX_BYTES,
} from '../infrastructure/media-processor.js';
import { evaluateAudioPreconditions, parseByteRange } from './range.js';
import {
  parseAdminTracksQuery,
  parseGenreDetailRequest,
  parseMyUploadsQuery,
  parsePublicTracksQuery,
  parseTrackIdOnlyRequest,
  parseTrendingQuery,
  parseUpdateTrackMultipart,
  parseUploadMultipart,
  playTrackBody,
  updateTrackJsonBody,
} from './tracks.dto.js';

const trackErrorStatus = {
  VALIDATION_ERROR: 400,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  TRACK_NOT_AVAILABLE: 404,
  PAYLOAD_TOO_LARGE: 413,
  MEDIA_UNAVAILABLE: 503,
  SERVICE_UNAVAILABLE: 503,
};

const parseJsonBody = express.json({ limit: '128kb' });

export { requireJsonOrMultipartContentType, requireMultipartContentType };

function writeAudioError(response, isHead, status, code, message, details) {
  response.set('Cache-Control', 'no-store');
  if (isHead) {
    return response.status(status).end();
  }
  return writeError(response, status, code, message, details);
}

export function createTracksController({
  service,
  storage,
  processor,
  guestCookieSecret,
  secureCookie = false,
}) {
  async function handleAudioRequest(request, response, isHead) {
    response.set('Cache-Control', 'no-store');

    const trackId = parsePositiveInt(request.params.id);
    const fields = collectUnexpectedQueryFields(request);
    if (trackId === undefined) {
      fields.unshift({ field: 'params.id', reason: 'ID tác phẩm phải là số nguyên dương hợp lệ.' });
    }
    if (fields.length) {
      return writeAudioError(response, isHead, 400, 'VALIDATION_ERROR', 'Dữ liệu đầu vào không hợp lệ.', { fields });
    }

    let opened;
    try {
      opened = await service.openPlayableAudio(trackId);
    } catch (error) {
      if (error instanceof TrackError) {
        const status = trackErrorStatus[error.code] ?? 500;
        return writeAudioError(response, isHead, status, error.code, error.message, error.details);
      }
      if (isDatabaseUnavailable(error)) {
        return writeAudioError(response, isHead, 503, 'SERVICE_UNAVAILABLE', 'Dịch vụ tạm thời không khả dụng.');
      }
      console.error('Unexpected audio lookup error.');
      return writeAudioError(response, isHead, 500, 'INTERNAL_ERROR', 'Đã xảy ra lỗi không mong muốn.');
    }

    const { fileHandle, size } = opened;
    let streamStarted = false;
    const closeHandle = () => {
      fileHandle.close().catch(() => {});
    };

    try {
      const precondition = evaluateAudioPreconditions(request);
      if (precondition.action === 'precondition_failed') {
        closeHandle();
        return writeAudioError(response, isHead, 412, 'PRECONDITION_FAILED', 'Điều kiện HTTP không được thỏa mãn.');
      }
      if (precondition.action === 'not_modified') {
        closeHandle();
        return response.status(304).end();
      }

      if (isHead) {
        closeHandle();
        response.set('Content-Type', 'audio/mpeg');
        response.set('Accept-Ranges', 'bytes');
        response.set('Content-Length', String(size));
        return response.status(200).end();
      }

      const rangeResult = parseByteRange(request.get('Range'), request.get('If-Range'), size);
      if (rangeResult.mode === 'malformed') {
        closeHandle();
        return writeAudioError(response, false, 400, 'VALIDATION_ERROR', 'Header Range không đúng cú pháp.');
      }
      if (rangeResult.mode === 'unsatisfiable') {
        closeHandle();
        response.set('Content-Range', `bytes */${size}`);
        return writeAudioError(response, false, 416, 'RANGE_NOT_SATISFIABLE', 'Khoảng byte yêu cầu vượt quá kích thước tệp.');
      }

      const start = rangeResult.mode === 'partial' ? rangeResult.start : 0;
      const end = rangeResult.mode === 'partial' ? rangeResult.end : size - 1;
      const contentLength = end - start + 1;

      response.set('Content-Type', 'audio/mpeg');
      response.set('Accept-Ranges', 'bytes');
      response.set('Content-Length', String(contentLength));
      if (rangeResult.mode === 'partial') {
        response.set('Content-Range', `bytes ${start}-${end}/${size}`);
        response.status(206);
      } else {
        response.status(200);
      }

      streamStarted = true;
      const stream = fileHandle.createReadStream({ start, end, autoClose: true });
      stream.on('error', () => {
        console.error(`Error while streaming audio for track ${trackId}.`);
        if (!response.writableEnded) {
          response.destroy();
        }
      });
      response.on('close', () => {
        if (!stream.destroyed) stream.destroy();
      });
      stream.pipe(response);
    } catch {
      if (!streamStarted) {
        closeHandle();
        return writeAudioError(response, isHead, 500, 'INTERNAL_ERROR', 'Đã xảy ra lỗi không mong muốn.');
      }
      if (!response.writableEnded) response.destroy();
    }
  }

  return {
    async listGenres(request, response) {
      if (rejectUnexpectedQuery(request, response)) return;
      const data = await service.listGenres();
      response.status(200).json({
        success: true,
        data,
      });
    },

    async getGenreBySlug(request, response) {
      const { value, fields } = parseGenreDetailRequest(request);
      if (fields.length) {
        writeError(response, 400, 'VALIDATION_ERROR', 'Dữ liệu đầu vào không hợp lệ.', { fields });
        return;
      }

      const result = await service.getGenreBySlug(value);
      response.status(200).json({
        success: true,
        data: result.data,
        pagination: result.pagination,
      });
    },

    async listTracks(request, response) {
      const { value, fields } = parsePublicTracksQuery(request);
      if (fields.length) {
        writeError(response, 400, 'VALIDATION_ERROR', 'Dữ liệu đầu vào không hợp lệ.', { fields });
        return;
      }

      const result = await service.listPublicTracks(value);
      response.status(200).json({
        success: true,
        data: result.data,
        pagination: result.pagination,
      });
    },

    async getTrendingTracks(request, response) {
      const { value, fields } = parseTrendingQuery(request);
      if (fields.length) {
        writeError(response, 400, 'VALIDATION_ERROR', 'Dữ liệu đầu vào không hợp lệ.', { fields });
        return;
      }

      const data = await service.listTrendingTracks(value);
      response.status(200).json({
        success: true,
        data,
      });
    },

    async getTrackById(request, response) {
      const { value, fields } = parseTrackIdOnlyRequest(request);
      if (fields.length) {
        writeError(response, 400, 'VALIDATION_ERROR', 'Dữ liệu đầu vào không hợp lệ.', { fields });
        return;
      }

      const data = await service.getPublicTrackById(value.trackId);
      response.status(200).json({
        success: true,
        data,
      });
    },

    async recordPlay(request, response) {
      const trackId = parsePositiveInt(request.params.id);
      const extraFields = trackId === undefined
        ? [{ field: 'params.id', reason: 'ID tác phẩm phải là số nguyên dương hợp lệ.' }]
        : [];
      const data = parseJsonRequest(playTrackBody, request, response, extraFields);
      if (!data) return;

      let result;
      let issuedGuestCookie = null;
      if (request.auth) {
        result = await service.recordPlay({
          trackId,
          userId: request.auth.user.id,
          guestId: null,
        });
      } else {
        if (!guestCookieSecret) {
          writeError(response, 503, 'SERVICE_UNAVAILABLE', 'Dịch vụ tạm thời không khả dụng.');
          return;
        }
        const guest = resolveGuestIdentity(request, guestCookieSecret);
        issuedGuestCookie = guest.issuedCookieValue;
        result = await service.recordPlay({
          trackId,
          userId: null,
          guestId: guest.guestId,
        });
      }

      if (issuedGuestCookie) {
        response.cookie(GUEST_COOKIE_NAME, issuedGuestCookie, guestCookieOptions(secureCookie));
      }
      response.set('Cache-Control', 'no-store');
      response.status(200).json({
        success: true,
        message: result.counted
          ? 'Ghi nhận lượt nghe thành công.'
          : 'Lượt nghe đã được ghi nhận trong cửa sổ 30 phút.',
        data: result,
      });
    },

    async listAdminTracks(request, response) {
      const { value, fields } = parseAdminTracksQuery(request);
      if (fields.length) {
        writeError(response, 400, 'VALIDATION_ERROR', 'Dữ liệu đầu vào không hợp lệ.', { fields });
        return;
      }

      const result = await service.listAdminTracks(value);
      response.set('Cache-Control', 'no-store');
      response.status(200).json({
        success: true,
        data: result.data,
        pagination: result.pagination,
      });
    },

    async deleteAdminTrack(request, response) {
      const { value, fields } = parseTrackIdOnlyRequest(request);
      if (fields.length) {
        writeError(response, 400, 'VALIDATION_ERROR', 'Dữ liệu đầu vào không hợp lệ.', { fields });
        return;
      }

      await service.deleteAdminTrack({
        adminUserId: request.auth.user.id,
        trackId: value.trackId,
      });
      response.status(204).end();
    },

    async uploadTrack(request, response) {
      await runMultipartOperation(
        request,
        response,
        {
          storage,
          limiter: processor,
          fields: [
            { name: 'audioFile', maxCount: 1 },
            { name: 'coverImage', maxCount: 1 },
          ],
          maxFileSize: AUDIO_MAX_BYTES,
        },
        async (op) => {
          const { value, fields } = parseUploadMultipart(request);
          if (fields.length) {
            writeError(response, 400, 'VALIDATION_ERROR', 'Dữ liệu đầu vào không hợp lệ.', { fields });
            return;
          }

          const track = await service.uploadTrack({
            userId: request.auth.user.id,
            metadata: value.metadata,
            audioFile: value.audioFile,
            coverFile: value.coverFile,
            op,
          });
          response.status(201).json({
            success: true,
            message: 'Tải lên tác phẩm thành công.',
            data: track,
          });
        },
      );
    },

    async updateTrack(request, response) {
      const trackId = parsePositiveInt(request.params.id);
      if (trackId === undefined) {
        const fields = [
          { field: 'params.id', reason: 'ID tác phẩm phải là số nguyên dương hợp lệ.' },
          ...collectUnexpectedQueryFields(request),
        ];
        writeError(response, 400, 'VALIDATION_ERROR', 'Dữ liệu đầu vào không hợp lệ.', { fields });
        return;
      }

      await service.checkTrackEditable({
        userId: request.auth.user.id,
        role: request.auth.user.role,
        trackId,
      });

      const mediaType = getMediaType(request);
      if (mediaType === 'application/json') {
        await runMiddleware(parseJsonBody, request, response);
        const parsed = parseJsonRequest(updateTrackJsonBody, request, response);
        if (!parsed) return;

        const updated = await service.updateTrack({
          userId: request.auth.user.id,
          trackId,
          metadata: parsed.metadata,
          coverFile: null,
          resetCover: parsed.resetCover,
          op: null,
        });
        response.status(200).json({
          success: true,
          message: 'Cập nhật thông tin tác phẩm thành công.',
          data: updated,
        });
        return;
      }

      await runMultipartOperation(
        request,
        response,
        {
          storage,
          limiter: processor,
          fields: [{ name: 'coverImage', maxCount: 1 }],
          maxFileSize: COVER_MAX_BYTES,
        },
        async (op) => {
          const { value, fields } = parseUpdateTrackMultipart(request);
          if (fields.length) {
            writeError(response, 400, 'VALIDATION_ERROR', 'Dữ liệu đầu vào không hợp lệ.', { fields });
            return;
          }

          const updated = await service.updateTrack({
            userId: request.auth.user.id,
            trackId,
            metadata: value.metadata,
            coverFile: value.coverFile,
            resetCover: false,
            op,
          });
          response.status(200).json({
            success: true,
            message: 'Cập nhật thông tin tác phẩm thành công.',
            data: updated,
          });
        },
      );
    },

    async deleteTrack(request, response) {
      const trackId = parsePositiveInt(request.params.id);
      if (trackId === undefined) {
        const fields = [
          { field: 'params.id', reason: 'ID tác phẩm phải là số nguyên dương hợp lệ.' },
          ...collectUnexpectedQueryFields(request),
        ];
        writeError(response, 400, 'VALIDATION_ERROR', 'Dữ liệu đầu vào không hợp lệ.', { fields });
        return;
      }
      if (rejectUnexpectedQuery(request, response)) return;

      await service.deleteTrack({
        userId: request.auth.user.id,
        trackId,
      });
      response.status(204).end();
    },

    async listMyUploads(request, response) {
      const { value, fields } = parseMyUploadsQuery(request);
      if (fields.length) {
        writeError(response, 400, 'VALIDATION_ERROR', 'Dữ liệu đầu vào không hợp lệ.', { fields });
        return;
      }

      const result = await service.listMyUploads({
        userId: request.auth.user.id,
        ...value,
      });
      response.set('Cache-Control', 'no-store');
      response.status(200).json({
        success: true,
        data: result.data,
        pagination: result.pagination,
      });
    },

    streamAudio(request, response) {
      return handleAudioRequest(request, response, false);
    },

    headAudio(request, response) {
      return handleAudioRequest(request, response, true);
    },

    async servePublicImage(request, response) {
      const isHead = request.method === 'HEAD';
      const filePath = storage.resolveImagePathByFilename(request.params.filename);
      if (!filePath) {
        return response.status(404).end();
      }

      const ext = path.extname(filePath).toLowerCase();
      const contentType = ext === '.png' ? 'image/png' : (ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : undefined);
      if (!contentType) {
        return response.status(404).end();
      }

      let fileHandle;
      try {
        try {
          fileHandle = await open(filePath, 'r');
        } catch (openError) {
          const fallbackPath = openError?.code === 'ENOENT'
            ? storage.resolveDefaultImageFallback(request.params.filename)
            : undefined;
          if (!fallbackPath) throw openError;
          fileHandle = await open(fallbackPath, 'r');
        }
        const info = await fileHandle.stat();
        if (!info.isFile()) {
          await fileHandle.close();
          return response.status(404).end();
        }
        response.set('Content-Type', contentType);
        response.set('Content-Length', String(info.size));
        if (isHead) {
          await fileHandle.close();
          return response.status(200).end();
        }
        const stream = fileHandle.createReadStream({ autoClose: true });
        stream.on('error', () => {
          if (!response.writableEnded) response.destroy();
        });
        response.on('close', () => {
          if (!stream.destroyed) stream.destroy();
        });
        response.status(200);
        stream.pipe(response);
      } catch {
        if (fileHandle) fileHandle.close().catch(() => {});
        if (!response.headersSent) response.status(404).end();
      }
    },
  };
}

export function handleTracksError(error, _request, response, next) {
  if (response.headersSent) return next(error);
  if (error instanceof TrackError) {
    if (error.code === 'UNAUTHENTICATED') return writeUnauthorized(response, error.message);
    const status = trackErrorStatus[error.code] ?? 500;
    return writeError(response, status, error.code, error.message, error.details);
  }
  if (handleMediaHttpError(error, response)) return;
  return handleCommonHttpError(error, response, 'tracks');
}
