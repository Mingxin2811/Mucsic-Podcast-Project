import { z } from 'zod';
import {
  collectUnexpectedQueryFields,
  parsePaginationFields,
  parsePositiveInt,
} from '../../../shared/http.js';
import { parseSearchKeyword } from '../../../shared/search.js';

const TRACK_TYPES = new Set(['music', 'podcast']);
const ADMIN_TRACK_STATUSES = new Set(['all', 'active', 'deleted']);
const SORT_VALUES = new Set(['newest', 'trending']);
const GENRE_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const GENRE_SLUG_MAX_LENGTH = 50;
const UPLOAD_TEXT_FIELDS = new Set(['title', 'artistName', 'genreId', 'trackType', 'lyrics', 'description']);
const UPDATE_MULTIPART_TEXT_FIELDS = new Set(['title', 'artistName', 'genreId', 'lyrics', 'description']);
const HTML_TAG_PATTERN = /<!--[\s\S]*?-->|<\/?[a-zA-Z][a-zA-Z0-9-]*(?:\s[^<>]*)?\/?>/;

function codePointLength(value) {
  return Array.from(value).length;
}

export function containsHtmlTag(value) {
  return HTML_TAG_PATTERN.test(value);
}

function validatePlainText(value, { field, label, min = 0, max, nullable = false, disallowHtml = false }) {
  if (value === null) {
    if (nullable) return { value: null };
    return { error: { field, reason: `${label} không được để trống.` } };
  }
  if (typeof value !== 'string') {
    return { error: { field, reason: `${label} phải là chuỗi.` } };
  }
  if (value.includes('\0')) {
    return { error: { field, reason: `${label} chứa ký tự không được hỗ trợ.` } };
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    if (nullable) return { value: null };
    return { error: { field, reason: `${label} phải có từ ${min} đến ${max} ký tự.` } };
  }
  const length = codePointLength(trimmed);
  if (length < min || length > max) {
    return { error: { field, reason: `${label} phải có từ ${min} đến ${max} ký tự.` } };
  }
  if (disallowHtml && containsHtmlTag(trimmed)) {
    return { error: { field, reason: `${label} không được chứa thẻ HTML.` } };
  }
  return { value: trimmed };
}

function singleStringField(body, key, fields) {
  if (!Object.hasOwn(body, key)) return { present: false };
  const raw = body[key];
  if (Array.isArray(raw)) {
    fields.push({ field: `body.${key}`, reason: 'Trường không được lặp lại.' });
    return { present: true, invalid: true };
  }
  if (typeof raw !== 'string') {
    fields.push({ field: `body.${key}`, reason: 'Giá trị trường không hợp lệ.' });
    return { present: true, invalid: true };
  }
  return { present: true, raw };
}

export function parseUploadMultipart(request) {
  const fields = collectUnexpectedQueryFields(request);
  const body = request.body && typeof request.body === 'object' ? request.body : {};
  const files = request.files && typeof request.files === 'object' ? request.files : {};

  for (const key of Object.keys(body)) {
    if (!UPLOAD_TEXT_FIELDS.has(key)) {
      fields.push({ field: `body.${key}`, reason: 'Trường không được hỗ trợ.' });
    }
  }

  const audioList = Array.isArray(files.audioFile) ? files.audioFile : [];
  const coverList = Array.isArray(files.coverImage) ? files.coverImage : [];
  if (audioList.length !== 1) {
    fields.push({ field: 'body.audioFile', reason: 'Cần cung cấp đúng một file âm thanh MP3.' });
  }
  if (coverList.length > 1) {
    fields.push({ field: 'body.coverImage', reason: 'Chỉ được gửi tối đa một file ảnh bìa.' });
  }

  let title;
  const rawTitle = singleStringField(body, 'title', fields);
  if (!rawTitle.present) {
    fields.push({ field: 'body.title', reason: 'Tiêu đề tác phẩm là bắt buộc.' });
  } else if (!rawTitle.invalid) {
    const res = validatePlainText(rawTitle.raw, {
      field: 'body.title', label: 'Tiêu đề tác phẩm', min: 1, max: 150,
    });
    if (res.error) fields.push(res.error);
    else title = res.value;
  }

  let artistName;
  const rawArtist = singleStringField(body, 'artistName', fields);
  if (!rawArtist.present) {
    fields.push({ field: 'body.artistName', reason: 'Tên nghệ sĩ hoặc host là bắt buộc.' });
  } else if (!rawArtist.invalid) {
    const res = validatePlainText(rawArtist.raw, {
      field: 'body.artistName', label: 'Tên nghệ sĩ hoặc host', min: 1, max: 100,
    });
    if (res.error) fields.push(res.error);
    else artistName = res.value;
  }

  let genreId;
  const rawGenre = singleStringField(body, 'genreId', fields);
  if (!rawGenre.present) {
    fields.push({ field: 'body.genreId', reason: 'Thể loại là bắt buộc.' });
  } else if (!rawGenre.invalid) {
    const parsed = parsePositiveInt(rawGenre.raw.trim());
    if (parsed === undefined) {
      fields.push({ field: 'body.genreId', reason: 'ID thể loại phải là số nguyên dương hợp lệ.' });
    } else {
      genreId = parsed;
    }
  }

  let trackType;
  const rawType = singleStringField(body, 'trackType', fields);
  if (!rawType.present) {
    fields.push({ field: 'body.trackType', reason: 'Loại tác phẩm là bắt buộc.' });
  } else if (!rawType.invalid) {
    const normalizedType = rawType.raw.trim();
    if (!TRACK_TYPES.has(normalizedType)) {
      fields.push({ field: 'body.trackType', reason: 'Loại tác phẩm phải là music hoặc podcast.' });
    } else {
      trackType = normalizedType;
    }
  }

  let lyrics = null;
  const rawLyrics = singleStringField(body, 'lyrics', fields);
  if (rawLyrics.present && !rawLyrics.invalid) {
    const res = validatePlainText(rawLyrics.raw, {
      field: 'body.lyrics', label: 'Lời bài hát', min: 0, max: 20000, nullable: true, disallowHtml: true,
    });
    if (res.error) fields.push(res.error);
    else lyrics = res.value;
  }

  let description = null;
  const rawDescription = singleStringField(body, 'description', fields);
  if (rawDescription.present && !rawDescription.invalid) {
    const maxDescription = trackType === 'music' ? 5000 : 20000;
    const res = validatePlainText(rawDescription.raw, {
      field: 'body.description', label: 'Mô tả tác phẩm', min: 0, max: maxDescription, nullable: true, disallowHtml: true,
    });
    if (res.error) fields.push(res.error);
    else description = res.value;
  }

  if (trackType === 'podcast' && lyrics !== null) {
    fields.push({ field: 'body.lyrics', reason: 'Podcast không hỗ trợ lời bài hát.' });
  }

  return {
    fields,
    value: {
      metadata: { title, artistName, genreId, trackType, lyrics, description },
      audioFile: audioList[0],
      coverFile: coverList[0] ?? null,
    },
  };
}

const optionalPlainText = (max, label) => z.union([
  z.string({ error: `${label} phải là chuỗi hoặc null.` })
    .refine((value) => !value.includes('\0'), `${label} chứa ký tự không được hỗ trợ.`)
    .transform((value) => value.trim())
    .refine((value) => codePointLength(value) <= max, `${label} tối đa ${max.toLocaleString('vi-VN')} ký tự.`)
    .refine((value) => !containsHtmlTag(value), `${label} không được chứa thẻ HTML.`)
    .transform((value) => (value.length === 0 ? null : value)),
  z.null(),
]);

export const updateTrackJsonBody = z.strictObject({
  title: z.string({ error: 'Tiêu đề tác phẩm phải là chuỗi.' })
    .refine((value) => !value.includes('\0'), 'Tiêu đề tác phẩm chứa ký tự không được hỗ trợ.')
    .transform((value) => value.trim())
    .refine((value) => {
      const len = codePointLength(value);
      return len >= 1 && len <= 150;
    }, 'Tiêu đề tác phẩm phải có từ 1 đến 150 ký tự.')
    .optional(),
  artistName: z.string({ error: 'Tên nghệ sĩ hoặc host phải là chuỗi.' })
    .refine((value) => !value.includes('\0'), 'Tên nghệ sĩ hoặc host chứa ký tự không được hỗ trợ.')
    .transform((value) => value.trim())
    .refine((value) => {
      const len = codePointLength(value);
      return len >= 1 && len <= 100;
    }, 'Tên nghệ sĩ hoặc host phải có từ 1 đến 100 ký tự.')
    .optional(),
  genreId: z.number({ error: 'ID thể loại phải là số nguyên dương hợp lệ.' })
    .int('ID thể loại phải là số nguyên dương hợp lệ.')
    .min(1, 'ID thể loại phải là số nguyên dương hợp lệ.')
    .max(2147483647, 'ID thể loại phải là số nguyên dương hợp lệ.')
    .optional(),
  lyrics: optionalPlainText(20000, 'Lời bài hát').optional(),
  description: optionalPlainText(20000, 'Mô tả tác phẩm').optional(),
  coverImage: z.null({ error: 'Trong JSON, coverImage chỉ nhận giá trị null để đặt lại ảnh mặc định.' }).optional(),
}).superRefine((data, ctx) => {
  if (
    data.title === undefined &&
    data.artistName === undefined &&
    data.genreId === undefined &&
    data.lyrics === undefined &&
    data.description === undefined &&
    data.coverImage === undefined
  ) {
    ctx.addIssue({
      code: 'custom',
      path: [],
      message: 'Cần cung cấp ít nhất một trường để cập nhật.',
    });
  }
}).transform((data) => ({
  metadata: {
    hasTitle: data.title !== undefined,
    title: data.title,
    hasArtistName: data.artistName !== undefined,
    artistName: data.artistName,
    hasGenreId: data.genreId !== undefined,
    genreId: data.genreId,
    hasLyrics: data.lyrics !== undefined,
    lyrics: data.lyrics,
    hasDescription: data.description !== undefined,
    description: data.description,
  },
  resetCover: data.coverImage === null,
}));

export function parseUpdateTrackMultipart(request) {
  const fields = collectUnexpectedQueryFields(request);
  const body = request.body && typeof request.body === 'object' ? request.body : {};
  const files = request.files && typeof request.files === 'object' ? request.files : {};

  for (const key of Object.keys(body)) {
    if (!UPDATE_MULTIPART_TEXT_FIELDS.has(key)) {
      fields.push({ field: `body.${key}`, reason: 'Trường không được hỗ trợ.' });
    }
  }

  const coverList = Array.isArray(files.coverImage) ? files.coverImage : [];
  if (coverList.length !== 1) {
    fields.push({ field: 'body.coverImage', reason: 'Yêu cầu multipart phải kèm đúng một file ảnh bìa.' });
  }

  const metadata = {
    hasTitle: false,
    title: undefined,
    hasArtistName: false,
    artistName: undefined,
    hasGenreId: false,
    genreId: undefined,
    hasLyrics: false,
    lyrics: undefined,
    hasDescription: false,
    description: undefined,
  };

  const rawTitle = singleStringField(body, 'title', fields);
  if (rawTitle.present && !rawTitle.invalid) {
    const res = validatePlainText(rawTitle.raw, {
      field: 'body.title', label: 'Tiêu đề tác phẩm', min: 1, max: 150,
    });
    if (res.error) fields.push(res.error);
    else {
      metadata.hasTitle = true;
      metadata.title = res.value;
    }
  }

  const rawArtist = singleStringField(body, 'artistName', fields);
  if (rawArtist.present && !rawArtist.invalid) {
    const res = validatePlainText(rawArtist.raw, {
      field: 'body.artistName', label: 'Tên nghệ sĩ hoặc host', min: 1, max: 100,
    });
    if (res.error) fields.push(res.error);
    else {
      metadata.hasArtistName = true;
      metadata.artistName = res.value;
    }
  }

  const rawGenre = singleStringField(body, 'genreId', fields);
  if (rawGenre.present && !rawGenre.invalid) {
    const parsed = parsePositiveInt(rawGenre.raw.trim());
    if (parsed === undefined) {
      fields.push({ field: 'body.genreId', reason: 'ID thể loại phải là số nguyên dương hợp lệ.' });
    } else {
      metadata.hasGenreId = true;
      metadata.genreId = parsed;
    }
  }

  const rawLyrics = singleStringField(body, 'lyrics', fields);
  if (rawLyrics.present && !rawLyrics.invalid) {
    const res = validatePlainText(rawLyrics.raw, {
      field: 'body.lyrics', label: 'Lời bài hát', min: 0, max: 20000, nullable: true, disallowHtml: true,
    });
    if (res.error) fields.push(res.error);
    else {
      metadata.hasLyrics = true;
      metadata.lyrics = res.value;
    }
  }

  const rawDescription = singleStringField(body, 'description', fields);
  if (rawDescription.present && !rawDescription.invalid) {
    const res = validatePlainText(rawDescription.raw, {
      field: 'body.description', label: 'Mô tả tác phẩm', min: 0, max: 20000, nullable: true, disallowHtml: true,
    });
    if (res.error) fields.push(res.error);
    else {
      metadata.hasDescription = true;
      metadata.description = res.value;
    }
  }

  return {
    fields,
    value: {
      metadata,
      coverFile: coverList[0],
    },
  };
}

export function parseMyUploadsQuery(request) {
  const { page, limit, fields } = parsePaginationFields(request, ['type', 'page', 'limit']);
  let type;

  if (Object.hasOwn(request.query, 'type')) {
    const rawType = request.query.type;
    if (Array.isArray(rawType)) {
      fields.push({ field: 'query.type', reason: 'Tham số không được lặp lại.' });
    } else if (typeof rawType !== 'string' || !TRACK_TYPES.has(rawType)) {
      fields.push({ field: 'query.type', reason: 'Loại tác phẩm phải là music hoặc podcast.' });
    } else {
      type = rawType;
    }
  }

  return { value: { type, page, limit }, fields };
}

export function parsePublicTracksQuery(request) {
  const { page, limit, fields } = parsePaginationFields(
    request,
    ['keyword', 'genreId', 'type', 'sort', 'page', 'limit'],
  );
  let searchTerms = [];
  let genreId;
  let type;
  let sort = 'newest';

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

  if (Object.hasOwn(request.query, 'genreId')) {
    const rawGenreId = request.query.genreId;
    if (Array.isArray(rawGenreId)) {
      fields.push({ field: 'query.genreId', reason: 'Tham số không được lặp lại.' });
    } else {
      const parsed = parsePositiveInt(rawGenreId);
      if (parsed === undefined) {
        fields.push({ field: 'query.genreId', reason: 'ID thể loại phải là số nguyên dương hợp lệ.' });
      } else {
        genreId = parsed;
      }
    }
  }

  if (Object.hasOwn(request.query, 'type')) {
    const rawType = request.query.type;
    if (Array.isArray(rawType)) {
      fields.push({ field: 'query.type', reason: 'Tham số không được lặp lại.' });
    } else if (typeof rawType !== 'string' || !TRACK_TYPES.has(rawType)) {
      fields.push({ field: 'query.type', reason: 'Loại tác phẩm phải là music hoặc podcast.' });
    } else {
      type = rawType;
    }
  }

  if (Object.hasOwn(request.query, 'sort')) {
    const rawSort = request.query.sort;
    if (Array.isArray(rawSort)) {
      fields.push({ field: 'query.sort', reason: 'Tham số không được lặp lại.' });
    } else if (typeof rawSort !== 'string' || !SORT_VALUES.has(rawSort)) {
      fields.push({ field: 'query.sort', reason: 'Thứ tự sắp xếp phải là newest hoặc trending.' });
    } else {
      sort = rawSort;
    }
  }

  return { value: { searchTerms, genreId, type, sort, page, limit }, fields };
}

export function parseTrendingQuery(request) {
  const fields = collectUnexpectedQueryFields(request, ['type', 'limit']);
  let type;
  let limit = 10;

  if (Object.hasOwn(request.query, 'type')) {
    const rawType = request.query.type;
    if (Array.isArray(rawType)) {
      fields.push({ field: 'query.type', reason: 'Tham số không được lặp lại.' });
    } else if (typeof rawType !== 'string' || !TRACK_TYPES.has(rawType)) {
      fields.push({ field: 'query.type', reason: 'Loại tác phẩm phải là music hoặc podcast.' });
    } else {
      type = rawType;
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

  return { value: { type, limit }, fields };
}

export function parseGenreDetailRequest(request) {
  const fields = [];
  const rawSlug = request.params.slug;
  let slug;
  if (
    typeof rawSlug !== 'string' ||
    rawSlug.length === 0 ||
    rawSlug.length > GENRE_SLUG_MAX_LENGTH ||
    !GENRE_SLUG_PATTERN.test(rawSlug)
  ) {
    fields.push({
      field: 'params.slug',
      reason: 'Slug thể loại phải có từ 1 đến 50 ký tự chữ thường, số và dấu gạch ngang hợp lệ.',
    });
  } else {
    slug = rawSlug;
  }

  const { page, limit, fields: paginationFields } = parsePaginationFields(
    request,
    ['page', 'limit', 'sort'],
  );
  fields.push(...paginationFields);

  let sort = 'newest';
  if (Object.hasOwn(request.query, 'sort')) {
    const rawSort = request.query.sort;
    if (Array.isArray(rawSort)) {
      fields.push({ field: 'query.sort', reason: 'Tham số không được lặp lại.' });
    } else if (typeof rawSort !== 'string' || !SORT_VALUES.has(rawSort)) {
      fields.push({ field: 'query.sort', reason: 'Thứ tự sắp xếp phải là newest hoặc trending.' });
    } else {
      sort = rawSort;
    }
  }

  return { value: { slug, sort, page, limit }, fields };
}

export function parseTrackIdOnlyRequest(request) {
  const trackId = parsePositiveInt(request.params.id);
  const fields = collectUnexpectedQueryFields(request);
  if (trackId === undefined) {
    fields.unshift({ field: 'params.id', reason: 'ID tác phẩm phải là số nguyên dương hợp lệ.' });
  }
  return { value: { trackId }, fields };
}

export const playTrackBody = z.strictObject({
  listenedSeconds: z.number({ error: 'Thời gian nghe phải là số hợp lệ.' })
    .refine((value) => Number.isFinite(value), 'Thời gian nghe phải là số hữu hạn.')
    .min(10, 'Thời gian nghe tối thiểu là 10 giây.'),
});

export function parseAdminTracksQuery(request) {
  const { page, limit, fields } = parsePaginationFields(
    request,
    ['status', 'type', 'keyword', 'page', 'limit'],
  );
  let status = 'all';
  let type;
  let searchTerms = [];

  if (Object.hasOwn(request.query, 'status')) {
    const rawStatus = request.query.status;
    if (Array.isArray(rawStatus)) {
      fields.push({ field: 'query.status', reason: 'Tham số không được lặp lại.' });
    } else if (typeof rawStatus !== 'string' || !ADMIN_TRACK_STATUSES.has(rawStatus)) {
      fields.push({ field: 'query.status', reason: 'Trạng thái phải là all, active hoặc deleted.' });
    } else {
      status = rawStatus;
    }
  }

  if (Object.hasOwn(request.query, 'type')) {
    const rawType = request.query.type;
    if (Array.isArray(rawType)) {
      fields.push({ field: 'query.type', reason: 'Tham số không được lặp lại.' });
    } else if (typeof rawType !== 'string' || !TRACK_TYPES.has(rawType)) {
      fields.push({ field: 'query.type', reason: 'Loại tác phẩm phải là music hoặc podcast.' });
    } else {
      type = rawType;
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

  return { value: { status, type, searchTerms, page, limit }, fields };
}
