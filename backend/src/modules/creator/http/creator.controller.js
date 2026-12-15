import {
  handleCommonHttpError, parseJsonRequest, parsePaginationQuery, parsePositiveInt, writeError,
  writeUnauthorized,
} from '../../../shared/http.js';
import { CreatorError } from '../application/creator.service.js';
import {
  reviewApplicationBody, submitApplicationBody, updateChannelBody,
} from './creator.dto.js';

const creatorErrorStatus = {
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
};

export function createCreatorController(service) {
  return {
    async submitApplication(request, response) {
      const data = parseJsonRequest(submitApplicationBody, request, response);
      if (!data) return;

      const application = await service.submitApplication({
        userId: request.auth.user.id,
        ...data,
      });
      response.status(201).json({ success: true, data: application });
    },

    async getMyApplications(request, response) {
      const pagination = parsePaginationQuery(request, response);
      if (!pagination) return;

      const result = await service.getMyApplications({
        userId: request.auth.user.id,
        ...pagination,
      });
      response.set('Cache-Control', 'no-store');
      response.status(200).json({
        success: true,
        data: result.data,
        pagination: result.pagination,
      });
    },

    async updateChannel(request, response) {
      const data = parseJsonRequest(updateChannelBody, request, response);
      if (!data) return;

      const channel = await service.updateChannel({
        userId: request.auth.user.id,
        ...data,
      });
      response.status(200).json({ success: true, data: channel });
    },

    async listPendingApplications(request, response) {
      const pagination = parsePaginationQuery(request, response);
      if (!pagination) return;

      const result = await service.listPendingApplications(pagination);
      response.set('Cache-Control', 'no-store');
      response.status(200).json({
        success: true,
        data: result.data,
        pagination: result.pagination,
      });
    },

    async reviewApplication(request, response) {
      const applicationId = parsePositiveInt(request.params.id);
      const extraFields = applicationId === undefined
        ? [{ field: 'params.id', reason: 'ID hồ sơ phải là số nguyên dương hợp lệ.' }]
        : [];

      const data = parseJsonRequest(reviewApplicationBody, request, response, extraFields);
      if (!data) return;

      const result = await service.reviewApplication({
        adminUserId: request.auth.user.id,
        applicationId,
        ...data,
      });
      response.status(200).json({ success: true, data: result });
    },
  };
}

export function handleCreatorError(error, _request, response, next) {
  if (response.headersSent) return next(error);
  if (error instanceof CreatorError) {
    if (error.code === 'UNAUTHENTICATED') return writeUnauthorized(response, error.message);
    const status = creatorErrorStatus[error.code] ?? 500;
    return writeError(response, status, error.code, error.message, error.details);
  }
  return handleCommonHttpError(error, response, 'creator');
}
