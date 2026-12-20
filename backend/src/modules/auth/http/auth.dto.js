import { z } from 'zod';
import { collectUnexpectedQueryFields, parsePaginationFields } from '../../../shared/http.js';
import { parseSearchKeyword } from '../../../shared/search.js';

const ADMIN_USER_ROLES = new Set(['listener', 'creator', 'admin']);
const ADMIN_USER_STATUSES = new Set(['active', 'banned']);

const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
const textLength = (schema, min, max) => schema.refine((value) => {
  const length = Array.from(value).length;
  return length >= min && length <= max;
}, `Độ dài phải từ ${min} đến ${max} ký tự.`);
const password = textLength(z.string(), 12, 128);
const username = textLength(z.string().trim(), 2, 50)
  .refine((value) => !value.includes('\0'), 'Tên hiển thị chứa ký tự không được hỗ trợ.');

export const registerBody = z.strictObject({ username, email, password });
export const resendBody = z.strictObject({ email, password });
export const verifyBody = resendBody.extend({ otp: z.string().regex(/^[0-9]{6}$/) });
export const loginBody = z.strictObject({
  email,
  password: z.string().min(1, 'Mật khẩu không được để trống.'),
});
export const forgotPasswordBody = z.strictObject({ email });
export const resetPasswordBody = z.strictObject({
  email,
  otp: z.string().regex(/^[0-9]{6}$/),
  newPassword: password,
});
export const changePasswordBody = z.strictObject({
  currentPassword: z.string().min(1, 'Mật khẩu hiện tại không được để trống.'),
  newPassword: password,
});
export const updateUserStatusBody = z.strictObject({
  action: z.enum(['ban', 'unban'], { error: 'Hành động phải là ban hoặc unban.' }),
});
export const resetAvatarJsonBody = z.strictObject({
  avatar: z.null({ error: 'Trong JSON, avatar chỉ nhận giá trị null để đặt lại ảnh mặc định.' }),
});

export function parseUpdateAvatarMultipart(request) {
  const fields = collectUnexpectedQueryFields(request);
  const body = request.body && typeof request.body === 'object' ? request.body : {};
  const files = request.files && typeof request.files === 'object' ? request.files : {};

  for (const key of Object.keys(body)) {
    fields.push({ field: `body.${key}`, reason: 'Trường không được hỗ trợ.' });
  }

  const avatarList = Array.isArray(files.avatar) ? files.avatar : [];
  if (avatarList.length !== 1) {
    fields.push({ field: 'body.avatar', reason: 'Yêu cầu multipart phải kèm đúng một file ảnh đại diện.' });
  }

  return {
    fields,
    value: {
      avatarFile: avatarList[0],
    },
  };
}

export function parseAdminUsersQuery(request) {
  const { page, limit, fields } = parsePaginationFields(
    request,
    ['role', 'status', 'keyword', 'page', 'limit'],
  );
  let role;
  let status;
  let searchTerms = [];

  if (Object.hasOwn(request.query, 'role')) {
    const rawRole = request.query.role;
    if (Array.isArray(rawRole)) {
      fields.push({ field: 'query.role', reason: 'Tham số không được lặp lại.' });
    } else if (typeof rawRole !== 'string' || !ADMIN_USER_ROLES.has(rawRole)) {
      fields.push({ field: 'query.role', reason: 'Vai trò phải là listener, creator hoặc admin.' });
    } else {
      role = rawRole;
    }
  }

  if (Object.hasOwn(request.query, 'status')) {
    const rawStatus = request.query.status;
    if (Array.isArray(rawStatus)) {
      fields.push({ field: 'query.status', reason: 'Tham số không được lặp lại.' });
    } else if (typeof rawStatus !== 'string' || !ADMIN_USER_STATUSES.has(rawStatus)) {
      fields.push({ field: 'query.status', reason: 'Trạng thái phải là active hoặc banned.' });
    } else {
      status = rawStatus;
    }
  }

  if (Object.hasOwn(request.query, 'keyword')) {
    const rawKeyword = request.query.keyword;
    if (Array.isArray(rawKeyword)) {
      fields.push({ field: 'query.keyword', reason: 'Tham số không được lặp lại.' });
    } else {
      const parsed = parseSearchKeyword(rawKeyword);
      if (parsed.errorReason) {
        fields.push({ field: 'query.keyword', reason: parsed.errorReason });
      } else {
        searchTerms = parsed.terms;
      }
    }
  }

  return {
    value: { role, status, searchTerms, page, limit },
    fields,
  };
}
