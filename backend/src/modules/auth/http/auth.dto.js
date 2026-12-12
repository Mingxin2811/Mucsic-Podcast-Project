import { z } from 'zod';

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
