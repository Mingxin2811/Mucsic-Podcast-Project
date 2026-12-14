import { z } from 'zod';

function codePointLength(value) {
  return Array.from(value).length;
}

function requiredTrimmedText(min, max, label) {
  return z.string({ error: `${label} phải là chuỗi.` })
    .trim()
    .refine((value) => {
      const length = codePointLength(value);
      return length >= min && length <= max;
    }, `${label} phải có từ ${min} đến ${max} ký tự.`)
    .refine((value) => !value.includes('\0'), `${label} chứa ký tự không được hỗ trợ.`);
}

const optionalBio = z.union([
  z.string({ error: 'Giới thiệu kênh phải là chuỗi hoặc null.' })
    .trim()
    .refine((value) => codePointLength(value) <= 1000, 'Giới thiệu kênh tối đa 1.000 ký tự.')
    .refine((value) => !value.includes('\0'), 'Giới thiệu kênh chứa ký tự không được hỗ trợ.')
    .transform((value) => (value.length === 0 ? null : value)),
  z.null(),
]);

export const submitApplicationBody = z.strictObject({
  channelName: requiredTrimmedText(2, 100, 'Tên kênh'),
  activityField: requiredTrimmedText(2, 100, 'Lĩnh vực hoạt động'),
  bio: optionalBio.optional(),
}).transform((data) => ({
  channelName: data.channelName,
  activityField: data.activityField,
  bio: data.bio === undefined ? null : data.bio,
}));

export const updateChannelBody = z.strictObject({
  channelName: requiredTrimmedText(2, 100, 'Tên kênh').optional(),
  bio: optionalBio.optional(),
}).superRefine((data, ctx) => {
  if (data.channelName === undefined && data.bio === undefined) {
    ctx.addIssue({
      code: 'custom',
      path: [],
      message: 'Cần cung cấp ít nhất một trường để cập nhật.',
    });
  }
}).transform((data) => ({
  hasChannelName: data.channelName !== undefined,
  channelName: data.channelName,
  hasBio: data.bio !== undefined,
  bio: data.bio,
}));
