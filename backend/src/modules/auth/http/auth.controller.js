import { RegistrationError } from '../application/registration.service.js';
import { registerBody, resendBody, verifyBody } from './auth.dto.js';

const successStatus = { created: 201, accepted: 202, verified: 200 };
const registrationErrorStatus = {
  VALIDATION_ERROR: 400,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  SERVICE_UNAVAILABLE: 503,
};

function writeError(response, status, code, message, details) {
  response.status(status).json({ success: false, error: { code, message, details } });
}

function databaseUnavailable(error) {
  const code = error.code === 'P2010' ? error.meta?.code : error.code ?? error.cause?.code;
  return code?.startsWith('08') ||
    ['57P01', '57P02', '57P03', '53300', 'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT',
      'EPIPE', 'ENOTFOUND', 'EAI_AGAIN', 'EHOSTUNREACH', 'ENETUNREACH',
      'P1001', 'P1002', 'P1017', 'P2024'].includes(code) ||
    (error.code === 'P2028' && /unable to start a transaction in the given time|expired transaction/i.test(
      error.meta?.error ?? '',
    )) ||
    /^(Connection terminated|timeout exceeded when trying to connect)/i.test(error.message);
}

export function checkRegistrationHeaders(appOrigin) {
  return (request, response, next) => {
    const origin = request.get('Origin');
    if (!origin || origin !== appOrigin) {
      return writeError(response, 403, 'FORBIDDEN', 'Origin không hợp lệ.');
    }

    const mediaType = request.get('Content-Type')?.split(';', 1)[0].trim().toLowerCase();
    if (mediaType !== 'application/json') {
      return writeError(response, 415, 'UNSUPPORTED_MEDIA_TYPE', 'Yêu cầu phải dùng application/json.');
    }
    next();
  };
}

function registrationHandler(schema, run) {
  return async (request, response) => {
    const result = schema.safeParse(request.body);
    const fields = Object.keys(request.query).map((key) => ({
      field: `query.${key}`, reason: 'Tham số không được hỗ trợ.',
    }));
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
      return writeError(response, 400, 'VALIDATION_ERROR', 'Dữ liệu đầu vào không hợp lệ.', { fields });
    }

    const outcome = await run(result.data);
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

export function handleRegistrationError(error, _request, response, next) {
  if (response.headersSent) return next(error);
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

  console.error('Unexpected registration error.');
  return writeError(response, 500, 'INTERNAL_ERROR', 'Đã xảy ra lỗi không mong muốn.');
}
