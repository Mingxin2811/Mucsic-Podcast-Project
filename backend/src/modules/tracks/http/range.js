const CLOSED_OR_OPEN_RANGE = /^([0-9]+)-([0-9]*)$/;
const SUFFIX_RANGE = /^-([0-9]+)$/;

export function evaluateAudioPreconditions(request) {
  const ifMatch = request.get('If-Match');
  if (ifMatch !== undefined && ifMatch.trim() !== '*') {
    return { action: 'precondition_failed' };
  }

  const ifNoneMatch = request.get('If-None-Match');
  if (ifNoneMatch !== undefined && ifNoneMatch.trim() === '*') {
    return { action: 'not_modified' };
  }

  return { action: 'proceed' };
}

function parseSingleByteSpec(spec) {
  const closedOrOpen = CLOSED_OR_OPEN_RANGE.exec(spec);
  if (closedOrOpen) {
    const start = Number(closedOrOpen[1]);
    if (!Number.isSafeInteger(start)) return undefined;
    if (closedOrOpen[2] === '') {
      return { kind: 'open', start };
    }
    const end = Number(closedOrOpen[2]);
    if (!Number.isSafeInteger(end) || start > end) return undefined;
    return { kind: 'closed', start, end };
  }

  const suffixMatch = SUFFIX_RANGE.exec(spec);
  if (suffixMatch) {
    const suffixLength = Number(suffixMatch[1]);
    if (!Number.isSafeInteger(suffixLength)) return undefined;
    return { kind: 'suffix', suffixLength };
  }

  return undefined;
}

export function parseByteRange(rangeHeader, ifRangeHeader, fileSize) {
  if (rangeHeader === undefined) {
    return { mode: 'full' };
  }

  const trimmed = rangeHeader.trim();
  const separator = trimmed.indexOf('=');
  if (separator <= 0) {
    return { mode: 'malformed' };
  }

  const unit = trimmed.slice(0, separator).trim().toLowerCase();
  if (unit !== 'bytes') {
    return { mode: 'full' };
  }

  if (ifRangeHeader !== undefined) {
    return { mode: 'full' };
  }

  const specPart = trimmed.slice(separator + 1).trim();
  if (!specPart) {
    return { mode: 'malformed' };
  }

  const rawParts = specPart.split(',').map((part) => part.trim());
  const parsedSpecs = [];
  for (const part of rawParts) {
    if (!part) return { mode: 'malformed' };
    const parsed = parseSingleByteSpec(part);
    if (!parsed) return { mode: 'malformed' };
    parsedSpecs.push(parsed);
  }

  if (parsedSpecs.length > 1) {
    return { mode: 'full' };
  }

  const [spec] = parsedSpecs;
  if (spec.kind === 'closed') {
    if (spec.start >= fileSize) return { mode: 'unsatisfiable' };
    return { mode: 'partial', start: spec.start, end: Math.min(spec.end, fileSize - 1) };
  }
  if (spec.kind === 'open') {
    if (spec.start >= fileSize) return { mode: 'unsatisfiable' };
    return { mode: 'partial', start: spec.start, end: fileSize - 1 };
  }
  if (spec.suffixLength === 0) {
    return { mode: 'unsatisfiable' };
  }
  return { mode: 'partial', start: Math.max(0, fileSize - spec.suffixLength), end: fileSize - 1 };
}
