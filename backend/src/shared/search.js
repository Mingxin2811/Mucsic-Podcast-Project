export const SEARCH_KEYWORD_MAX_LENGTH = 100;
export const SEARCH_KEYWORD_MAX_TERMS = 10;
export const PG_COMBINING_MARKS_PATTERN = '[\u0300-\u036f\u1ab0-\u1aff\u1dc0-\u1dff\u20d0-\u20ff\ufe20-\ufe2f]';

export function normalizeSearchText(value) {
  return value
    .normalize('NFD')
    .replace(/\p{Mn}/gu, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function escapeLikePattern(term) {
  return term.replace(/[\\%_]/g, '\\$&');
}

export function parseSearchKeyword(raw) {
  if (typeof raw !== 'string') {
    return { errorReason: 'Từ khóa tìm kiếm phải là chuỗi.' };
  }
  if (raw.includes('\0')) {
    return { errorReason: 'Từ khóa tìm kiếm chứa ký tự không được hỗ trợ.' };
  }
  const trimmed = raw.trim();
  if (Array.from(trimmed.normalize('NFC')).length > SEARCH_KEYWORD_MAX_LENGTH) {
    return { errorReason: `Từ khóa tìm kiếm tối đa ${SEARCH_KEYWORD_MAX_LENGTH} ký tự.` };
  }
  const normalized = normalizeSearchText(trimmed);
  if (!normalized) {
    return { normalized: '', terms: [] };
  }
  const terms = normalized.split(' ');
  if (terms.length > SEARCH_KEYWORD_MAX_TERMS) {
    return { errorReason: `Từ khóa tìm kiếm tối đa ${SEARCH_KEYWORD_MAX_TERMS} từ.` };
  }
  return { normalized, terms };
}
