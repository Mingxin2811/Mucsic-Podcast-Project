import { isDatabaseUnavailable } from './postgres.js';

const PG_INT_MAX = 2147483647;
const POSITIVE_INT_PATTERN = /^[1-9][0-9]*$/;
const UNAUTHORIZED_CHALLENGE = 'SoundwaveSession realm="Soundwave"';

export function writeError(response, status, code, message, details) {
  response.status(status).json({ success: false, error: { code, message, details } });
}

export function writeUnauthorized(response, message) {
  response.set('WWW-Authenticate', UNAUTHORIZED_CHALLENGE);
  response.set('Cache-Control', 'no-store');
  return writeError(response, 401, 'UNAUTHENTICATED', message);
}

export function collectUnexpectedQueryFields(request, allowedKeys = []) {
  const allowed = new Set(allowedKeys);
  const fields = [];
  for (const key of Object.keys(request.query)) {
    if (!allowed.has(key)) {
      fields.push({ field: `query.${key}`, reason: 'Tham số không được hỗ trợ.' });
    }
  }
  return fields;
}

export function rejectUnexpectedQuery(request, response) {
  const fields = collectUnexpectedQueryFields(request);
  if (!fields.length) return false;
  writeError(response, 400, 'VALIDATION_ERROR', 'Dữ liệu đầu vào không hợp lệ.', { fields });
  return true;
}

export function parsePositiveInt(raw) {
  if (typeof raw !== 'string' || !POSITIVE_INT_PATTERN.test(raw)) return undefined;
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > PG_INT_MAX) return undefined;
  return parsed;
}

export function parsePaginationFields(request, allowedKeys = ['page', 'limit']) {
  const fields = collectUnexpectedQueryFields(request, allowedKeys);
  let page = 1;
  let limit = 10;

  if (Object.hasOwn(request.query, 'page')) {
    const rawPage = request.query.page;
    if (Array.isArray(rawPage)) {
      fields.push({ field: 'query.page', reason: 'Tham số không được lặp lại.' });
    } else {
      const parsed = parsePositiveInt(rawPage);
      if (parsed === undefined) {
        fields.push({ field: 'query.page', reason: 'Trang phải là số nguyên dương hợp lệ.' });
      } else {
        page = parsed;
      }
    }
  }

  if (Object.hasOwn(request.query, 'limit')) {
    const rawLimit = request.query.limit;
    if (Array.isArray(rawLimit)) {
      fields.push({ field: 'query.limit', reason: 'Tham số không được lặp lại.' });
    } else {
      const parsed = parsePositiveInt(rawLimit);
      if (parsed === undefined || parsed > 100) {
        fields.push({ field: 'query.limit', reason: 'Giới hạn phải là số nguyên từ 1 đến 100.' });
      } else {
        limit = parsed;
      }
    }
  }

  return { page, limit, fields };
}

export function parsePaginationQuery(request, response) {
  const { page, limit, fields } = parsePaginationFields(request);
  if (fields.length) {
    writeError(response, 400, 'VALIDATION_ERROR', 'Dữ liệu đầu vào không hợp lệ.', { fields });
    return undefined;
  }
  return { page, limit };
}

function formatBodyFieldPath(path) {
  if (!path.length) return 'body';
  let result = 'body';
  for (const segment of path) {
    result += typeof segment === 'number' ? `[${segment}]` : `.${segment}`;
  }
  return result;
}

export function parseJsonRequest(schema, request, response, extraFields = []) {
  const fields = [...extraFields, ...collectUnexpectedQueryFields(request)];
  const result = schema.safeParse(request.body);
  if (!result.success) {
    for (const issue of result.error.issues) {
      if (issue.code === 'unrecognized_keys') {
        fields.push(...issue.keys.map((key) => ({ field: `body.${key}`, reason: 'Trường không được hỗ trợ.' })));
      } else {
        fields.push({ field: formatBodyFieldPath(issue.path), reason: issue.message });
      }
    }
  }
  if (fields.length) {
    writeError(response, 400, 'VALIDATION_ERROR', 'Dữ liệu đầu vào không hợp lệ.', { fields });
    return undefined;
  }
  return result.data;
}

export function handleCommonHttpError(error, response, logLabel) {
  if (error?.type === 'entity.too.large') {
    return writeError(response, 413, 'PAYLOAD_TOO_LARGE', 'Dữ liệu gửi lên vượt quá giới hạn.');
  }
  if (error?.status === 415) {
    return writeError(response, 415, 'UNSUPPORTED_MEDIA_TYPE', 'Định dạng dữ liệu không được hỗ trợ.');
  }
  if (error?.status === 400) {
    return writeError(response, 400, 'VALIDATION_ERROR', 'Dữ liệu đầu vào không hợp lệ.');
  }
  if (isDatabaseUnavailable(error)) {
    return writeError(response, 503, 'SERVICE_UNAVAILABLE', 'Dịch vụ tạm thời không khả dụng.');
  }

  console.error(`Unexpected ${logLabel} error.`);
  return writeError(response, 500, 'INTERNAL_ERROR', 'Đã xảy ra lỗi không mong muốn.');
}
