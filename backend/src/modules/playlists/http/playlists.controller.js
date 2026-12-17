import {
  collectUnexpectedQueryFields,
  handleCommonHttpError,
  parseJsonRequest,
  parsePositiveInt,
  rejectUnexpectedQuery,
  writeError,
  writeUnauthorized,
} from '../../../shared/http.js';
import { PlaylistError } from '../application/playlists.service.js';
import {
  addPlaylistTrackBody,
  createPlaylistBody,
  reorderPlaylistTracksBody,
  updatePlaylistBody,
} from './playlists.dto.js';

const playlistErrorStatus = {
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
};

function parsePlaylistIdOnly(request, response) {
  const fields = collectUnexpectedQueryFields(request);
  const playlistId = parsePositiveInt(request.params.id);
  if (playlistId === undefined) {
    fields.unshift({ field: 'params.id', reason: 'ID playlist phải là số nguyên dương hợp lệ.' });
  }
  if (fields.length) {
    writeError(response, 400, 'VALIDATION_ERROR', 'Dữ liệu đầu vào không hợp lệ.', { fields });
    return undefined;
  }
  return playlistId;
}

export function createPlaylistsController(service) {
  return {
    async listMyPlaylists(request, response) {
      if (rejectUnexpectedQuery(request, response)) return;

      const data = await service.listMyPlaylists({
        userId: request.auth.user.id,
      });
      response.set('Cache-Control', 'no-store');
      response.status(200).json({ success: true, data });
    },

    async createPlaylist(request, response) {
      const data = parseJsonRequest(createPlaylistBody, request, response);
      if (!data) return;

      const playlist = await service.createPlaylist({
        userId: request.auth.user.id,
        ...data,
      });
      response.status(201).json({
        success: true,
        message: 'Tạo playlist thành công',
        data: playlist,
      });
    },

    async getMyPlaylistDetail(request, response) {
      const playlistId = parsePlaylistIdOnly(request, response);
      if (playlistId === undefined) return;

      const playlist = await service.getMyPlaylistDetail({
        userId: request.auth.user.id,
        playlistId,
      });
      response.set('Cache-Control', 'no-store');
      response.status(200).json({ success: true, data: playlist });
    },

    async updatePlaylist(request, response) {
      const playlistId = parsePositiveInt(request.params.id);
      const extraFields = playlistId === undefined
        ? [{ field: 'params.id', reason: 'ID playlist phải là số nguyên dương hợp lệ.' }]
        : [];

      const data = parseJsonRequest(updatePlaylistBody, request, response, extraFields);
      if (!data) return;

      const playlist = await service.updatePlaylist({
        userId: request.auth.user.id,
        playlistId,
        ...data,
      });
      response.status(200).json({
        success: true,
        message: 'Cập nhật playlist thành công',
        data: playlist,
      });
    },

    async deletePlaylist(request, response) {
      const playlistId = parsePlaylistIdOnly(request, response);
      if (playlistId === undefined) return;

      await service.deletePlaylist({
        userId: request.auth.user.id,
        playlistId,
      });
      response.status(204).end();
    },

    async addTrackToPlaylist(request, response) {
      const playlistId = parsePositiveInt(request.params.id);
      const extraFields = playlistId === undefined
        ? [{ field: 'params.id', reason: 'ID playlist phải là số nguyên dương hợp lệ.' }]
        : [];

      const data = parseJsonRequest(addPlaylistTrackBody, request, response, extraFields);
      if (!data) return;

      const result = await service.addTrackToPlaylist({
        userId: request.auth.user.id,
        playlistId,
        trackId: data.trackId,
      });
      response.status(result.created ? 201 : 200).json({
        success: true,
        data: result.data,
      });
    },

    async removeTrackFromPlaylist(request, response) {
      const fields = collectUnexpectedQueryFields(request);
      const playlistId = parsePositiveInt(request.params.id);
      const trackId = parsePositiveInt(request.params.trackId);
      if (trackId === undefined) {
        fields.unshift({ field: 'params.trackId', reason: 'ID tác phẩm phải là số nguyên dương hợp lệ.' });
      }
      if (playlistId === undefined) {
        fields.unshift({ field: 'params.id', reason: 'ID playlist phải là số nguyên dương hợp lệ.' });
      }
      if (fields.length) {
        writeError(response, 400, 'VALIDATION_ERROR', 'Dữ liệu đầu vào không hợp lệ.', { fields });
        return;
      }

      await service.removeTrackFromPlaylist({
        userId: request.auth.user.id,
        playlistId,
        trackId,
      });
      response.status(204).end();
    },

    async reorderPlaylistTracks(request, response) {
      const playlistId = parsePositiveInt(request.params.id);
      const extraFields = playlistId === undefined
        ? [{ field: 'params.id', reason: 'ID playlist phải là số nguyên dương hợp lệ.' }]
        : [];

      const data = parseJsonRequest(reorderPlaylistTracksBody, request, response, extraFields);
      if (!data) return;

      const result = await service.reorderPlaylistTracks({
        userId: request.auth.user.id,
        playlistId,
        trackIds: data.trackIds,
      });
      response.status(200).json({
        success: true,
        data: result,
      });
    },
  };
}

export function handlePlaylistError(error, _request, response, next) {
  if (response.headersSent) return next(error);
  if (error instanceof PlaylistError) {
    if (error.code === 'UNAUTHENTICATED') return writeUnauthorized(response, error.message);
    const status = playlistErrorStatus[error.code] ?? 500;
    return writeError(response, status, error.code, error.message, error.details);
  }
  return handleCommonHttpError(error, response, 'playlists');
}
