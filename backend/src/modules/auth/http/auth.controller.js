import express from 'express';
import { parseJsonRequest as parseSharedJsonRequest, parsePositiveInt } from '../../../shared/http.js';
import { AVATAR_MAX_BYTES } from '../../../shared/media-processor.js';
import {
  getMediaType,
  handleMediaHttpError,
  runMiddleware,
  runMultipartOperation,
} from '../../../shared/multipart.js';
import { AdminUsersError } from '../application/admin-users.service.js';
import { AvatarError } from '../application/avatar.service.js';
import { PasswordError } from '../application/password.service.js';
import { RegistrationError } from '../application/registration.service.js';
import { SessionError } from '../application/session.service.js';
import {
  changePasswordBody, forgotPasswordBody, loginBody, parseAdminUsersQuery,
  parseUpdateAvatarMultipart, registerBody, resendBody, resetAvatarJsonBody,
  resetPasswordBody, updateUserStatusBody, verifyBody,
} from './auth.dto.js';
import { SESSION_COOKIE_NAME, writeError, writeUnauthorized } from './auth.middleware.js';

const parseAvatarJsonBody = express.json({ limit: '128kb' });

const SESSION_COOKIE_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const successStatus = { created: 201, accepted: 202, verified: 200 };
const adminUsersErrorStatus = {
  FORBIDDEN: 403,
  NOT_FOUND: 404,
};
const registrationErrorStatus = {
  VALIDATION_ERROR: 400,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  SERVICE_UNAVAILABLE: 503,
};

function databaseUnavailable(error) {
  const driverKind = error.meta?.driverAdapterError?.cause?.kind;
  const code = error.code === 'P2010' ? error.meta?.code : error.code ?? error.cause?.code;
  const message = error.meta?.message ?? error.message ?? '';
  return ['DatabaseNotReachable', 'ConnectionClosed', 'SocketTimeout', 'TooManyConnections'].includes(driverKind) ||
    code?.startsWith('08') ||
    ['57P01', '57P02', '57P03', '53300', 'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT',
      'EPIPE', 'ENOTFOUND', 'EAI_AGAIN', 'EHOSTUNREACH', 'ENETUNREACH',
      'P1001', 'P1002', 'P1017', 'P2024'].includes(code) ||
    (error.code === 'P2028' && /unable to start a transaction in the given time|expired transaction/i.test(
      error.meta?.error ?? '',
    )) ||
    /^(Connection terminated|timeout exceeded when trying to connect)/i.test(message) ||
    /\b(ECONNREFUSED|ECONNRESET|ETIMEDOUT|EPIPE|ENOTFOUND|EAI_AGAIN|EHOSTUNREACH|ENETUNREACH)\b/.test(message);
}

function collectUnexpectedQueryFields(request) {
  return Object.keys(request.query).map((key) => ({
    field: `query.${key}`, reason: 'Tham số không được hỗ trợ.',
  }));
}

function parseJsonRequest(schema, request, response) {
  const result = schema.safeParse(request.body);
  const fields = collectUnexpectedQueryFields(request);
  if (!result.success) {
    for (const issue of result.error.issues) {
      if (issue.code === 'unrecognized_keys') {
        fields.push(...issue.keys.map((key) => ({ field: `body.${key}`, reason: 'Trường không được hỗ trợ.' })));
      } else {
        const path = issue.path.join('.');
        fields.push({ field: path ? `body.${path}` : 'body', reason: issue.message });
      }
    }
  }
  if (fields.length) {
    writeError(response, 400, 'VALIDATION_ERROR', 'Dữ liệu đầu vào không hợp lệ.', { fields });
    return undefined;
  }
  return result.data;
}

function rejectUnexpectedQuery(request, response) {
  const fields = collectUnexpectedQueryFields(request);
  if (!fields.length) return false;
  writeError(response, 400, 'VALIDATION_ERROR', 'Dữ liệu đầu vào không hợp lệ.', { fields });
  return true;
}

function sessionCookieOptions(secureCookie) {
  return {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: secureCookie,
  };
}

function registrationHandler(schema, run) {
  return async (request, response) => {
    const data = parseJsonRequest(schema, request, response);
    if (!data) return;

    const outcome = await run(data);
    response.status(successStatus[outcome]).json({ success: true, data: { emailVerified: outcome === 'verified' } });
  };
}

export function createRegistrationController(service) {
  return {
    register: registrationHandler(registerBody, service.register),
    verify: registrationHandler(verifyBody, service.verify),
    resend: registrationHandler(resendBody, service.resend),
  };
}

export function createSessionController(service, { secureCookie }) {
  const cookieOptions = sessionCookieOptions(secureCookie);
  return {
    async login(request, response) {
      const data = parseJsonRequest(loginBody, request, response);
      if (!data) return;

      const { token, user } = await service.login(data);
      response.cookie(SESSION_COOKIE_NAME, token, { ...cookieOptions, maxAge: SESSION_COOKIE_MAX_AGE_MS });
      response.status(200).json({ success: true, data: user });
    },

    async logout(request, response) {
      if (rejectUnexpectedQuery(request, response)) return;

      await service.logout(request.auth.session.id);
      response.clearCookie(SESSION_COOKIE_NAME, cookieOptions);
      response.status(204).end();
    },

    async me(request, response) {
      if (rejectUnexpectedQuery(request, response)) return;

      const user = await service.getCurrentUser(request.auth.user);
      response.set('Cache-Control', 'no-store');
      response.status(200).json({ success: true, data: user });
    },

    csrf(request, response) {
      if (rejectUnexpectedQuery(request, response)) return;

      const csrfToken = request.auth.session.csrfToken.toString('base64url');
      response.set('Cache-Control', 'no-store');
      response.status(200).json({ success: true, data: { csrfToken } });
    },
  };
}

export function createPasswordController(service, { secureCookie }) {
  const cookieOptions = sessionCookieOptions(secureCookie);
  return {
    async forgotPassword(request, response) {
      const data = parseJsonRequest(forgotPasswordBody, request, response);
      if (!data) return;

      const { message } = await service.forgotPassword(data);
      response.status(202).json({ success: true, data: null, message });
    },

    async resetPassword(request, response) {
      const data = parseJsonRequest(resetPasswordBody, request, response);
      if (!data) return;

      await service.resetPassword(data);
      response.status(204).end();
    },

    async changePassword(request, response) {
      const data = parseJsonRequest(changePasswordBody, request, response);
      if (!data) return;

      await service.changePassword({
        userId: request.auth.user.id,
        sessionId: request.auth.session.id,
        ...data,
      });
      response.clearCookie(SESSION_COOKIE_NAME, cookieOptions);
      response.status(204).end();
    },
  };
}

export function createAdminUsersController(service) {
  return {
    async listUsers(request, response) {
      const { value, fields } = parseAdminUsersQuery(request);
      if (fields.length) {
        writeError(response, 400, 'VALIDATION_ERROR', 'Dữ liệu đầu vào không hợp lệ.', { fields });
        return;
      }

      const result = await service.listUsers(value);
      response.set('Cache-Control', 'no-store');
      response.status(200).json({
        success: true,
        data: result.data,
        pagination: result.pagination,
      });
    },

    async updateUserStatus(request, response) {
      const targetUserId = parsePositiveInt(request.params.id);
      const extraFields = targetUserId === undefined
        ? [{ field: 'params.id', reason: 'ID người dùng phải là số nguyên dương hợp lệ.' }]
        : [];

      const data = parseSharedJsonRequest(updateUserStatusBody, request, response, extraFields);
      if (!data) return;

      const result = await service.updateUserStatus({
        adminUserId: request.auth.user.id,
        targetUserId,
        action: data.action,
      });
      response.status(200).json({
        success: true,
        message: result.message,
        data: result.data,
      });
    },
  };
}

export function createAvatarController({ service, storage, imageProcessor }) {
  return {
    async updateAvatar(request, response) {
      const mediaType = getMediaType(request);
      if (mediaType === 'application/json') {
        await runMiddleware(parseAvatarJsonBody, request, response);
        const parsed = parseSharedJsonRequest(resetAvatarJsonBody, request, response);
        if (!parsed) return;

        const user = await service.resetAvatar({ userId: request.auth.user.id });
        response.set('Cache-Control', 'no-store');
        response.status(200).json({
          success: true,
          message: 'Đặt lại ảnh đại diện mặc định thành công.',
          data: user,
        });
        return;
      }

      await runMultipartOperation(
        request,
        response,
        {
          storage,
          limiter: imageProcessor,
          fields: [{ name: 'avatar', maxCount: 1 }],
          maxFileSize: AVATAR_MAX_BYTES,
        },
        async (op) => {
          const { value, fields } = parseUpdateAvatarMultipart(request);
          if (fields.length) {
            writeError(response, 400, 'VALIDATION_ERROR', 'Dữ liệu đầu vào không hợp lệ.', { fields });
            return;
          }

          const user = await service.uploadAvatar({
            userId: request.auth.user.id,
            avatarFile: value.avatarFile,
            op,
          });
          response.set('Cache-Control', 'no-store');
          response.status(200).json({
            success: true,
            message: 'Cập nhật ảnh đại diện thành công.',
            data: user,
          });
        },
      );
    },
  };
}

export function handleAuthError(error, _request, response, next) {
  if (response.headersSent) return next(error);
  if (error instanceof AvatarError) {
    if (error.code === 'UNAUTHENTICATED') return writeUnauthorized(response, error.message);
    return writeError(response, 503, 'SERVICE_UNAVAILABLE', error.message);
  }
  if (handleMediaHttpError(error, response)) return;
  if (error instanceof AdminUsersError) {
    if (error.code === 'UNAUTHENTICATED') return writeUnauthorized(response, error.message);
    const status = adminUsersErrorStatus[error.code] ?? 500;
    return writeError(response, status, error.code, error.message, error.details);
  }
  if (error instanceof PasswordError) {
    if (error.code === 'UNAUTHENTICATED') return writeUnauthorized(response, error.message);
    if (error.code === 'VALIDATION_ERROR') return writeError(response, 400, error.code, error.message);
    return writeError(response, 503, 'SERVICE_UNAVAILABLE', error.message);
  }
  if (error instanceof SessionError) {
    if (error.code === 'UNAUTHENTICATED') return writeUnauthorized(response, error.message);
    return writeError(response, 503, 'SERVICE_UNAVAILABLE', error.message);
  }
  if (error instanceof RegistrationError) {
    if (error.retryAfter !== undefined) response.set('Retry-After', String(error.retryAfter));
    return writeError(response, registrationErrorStatus[error.code], error.code, error.message, error.details);
  }
  if (error.type === 'entity.too.large') {
    return writeError(response, 413, 'PAYLOAD_TOO_LARGE', 'Dữ liệu gửi lên vượt quá giới hạn.');
  }
  if (error.status === 415) {
    return writeError(response, 415, 'UNSUPPORTED_MEDIA_TYPE', 'Định dạng dữ liệu không được hỗ trợ.');
  }
  if (error.status === 400) {
    return writeError(response, 400, 'VALIDATION_ERROR', 'Dữ liệu đầu vào không hợp lệ.');
  }
  if (databaseUnavailable(error)) {
    return writeError(response, 503, 'SERVICE_UNAVAILABLE', 'Dịch vụ tạm thời không khả dụng.');
  }

  console.error('Unexpected auth error.');
  return writeError(response, 500, 'INTERNAL_ERROR', 'Đã xảy ra lỗi không mong muốn.');
}
