import { z } from 'zod';

const PG_INT_MAX = 2147483647;

function codePointLength(value) {
  return Array.from(value).length;
}

const playlistTitle = z.string({ error: 'Tên playlist phải là chuỗi.' })
  .trim()
  .refine((value) => {
    const length = codePointLength(value);
    return length >= 1 && length <= 100;
  }, 'Tên playlist phải có từ 1 đến 100 ký tự.')
  .refine((value) => !value.includes('\0'), 'Tên playlist chứa ký tự không được hỗ trợ.');

const optionalDescription = z.union([
  z.string({ error: 'Mô tả playlist phải là chuỗi hoặc null.' })
    .trim()
    .refine((value) => codePointLength(value) <= 5000, 'Mô tả playlist tối đa 5.000 ký tự.')
    .refine((value) => !value.includes('\0'), 'Mô tả playlist chứa ký tự không được hỗ trợ.')
    .transform((value) => (value.length === 0 ? null : value)),
  z.null(),
]);

export const createPlaylistBody = z.strictObject({
  title: playlistTitle,
  description: optionalDescription.optional(),
}).transform((data) => ({
  title: data.title,
  description: data.description === undefined ? null : data.description,
}));

export const updatePlaylistBody = z.strictObject({
  title: playlistTitle.optional(),
  description: optionalDescription.optional(),
}).superRefine((data, ctx) => {
  if (data.title === undefined && data.description === undefined) {
    ctx.addIssue({
      code: 'custom',
      path: [],
      message: 'Cần cung cấp ít nhất một trường để cập nhật.',
    });
  }
}).transform((data) => ({
  hasTitle: data.title !== undefined,
  title: data.title,
  hasDescription: data.description !== undefined,
  description: data.description,
}));

const positivePgInt = z.number({ error: 'ID tác phẩm phải là số nguyên dương hợp lệ.' })
  .int('ID tác phẩm phải là số nguyên dương hợp lệ.')
  .min(1, 'ID tác phẩm phải là số nguyên dương hợp lệ.')
  .max(PG_INT_MAX, 'ID tác phẩm phải là số nguyên dương hợp lệ.');

export const addPlaylistTrackBody = z.strictObject({
  trackId: positivePgInt,
});

export const reorderPlaylistTracksBody = z.strictObject({
  trackIds: z.array(positivePgInt, { error: 'Danh sách trackIds phải là mảng số nguyên dương.' }),
}).superRefine((data, ctx) => {
  const seen = new Set();
  for (const [index, trackId] of data.trackIds.entries()) {
    if (seen.has(trackId)) {
      ctx.addIssue({
        code: 'custom',
        path: ['trackIds', index],
        message: 'Danh sách trackIds không được chứa ID trùng lặp.',
      });
    } else {
      seen.add(trackId);
    }
  }
});
