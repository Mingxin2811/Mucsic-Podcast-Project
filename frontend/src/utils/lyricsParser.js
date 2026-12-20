const LRC_META_REGEX = /^\s*\[[a-zA-Z]+:[^\]]*\]\s*$/;
const SHOW_NOTE_TIMESTAMP_REGEX = /\[((?:\d{1,2}:)?[0-5]\d:[0-5]\d|(?:\d{1,3}):[0-5]\d)(?:\.(\d{1,3}))?\]/g;

export function normalizePlainText(value) {
  if (typeof value !== 'string') return '';
  const normalized = value.replace(/\r\n?/g, '\n');
  return normalized.trim() ? normalized.replace(/^\n+|\n+$/g, '') : '';
}

export function parseTimestampToSeconds(rawTime, rawFraction = '') {
  if (typeof rawTime !== 'string') return null;
  const parts = rawTime.split(':').map((part) => Number.parseInt(part, 10));
  if (parts.some((n) => !Number.isInteger(n) || n < 0)) return null;

  let seconds = 0;
  if (parts.length === 2) {
    const [mins, secs] = parts;
    if (secs >= 60) return null;
    seconds = mins * 60 + secs;
  } else if (parts.length === 3) {
    const [hours, mins, secs] = parts;
    if (mins >= 60 || secs >= 60) return null;
    seconds = hours * 3600 + mins * 60 + secs;
  } else {
    return null;
  }

  if (rawFraction) {
    const denom = 10 ** rawFraction.length;
    const fraction = Number.parseInt(rawFraction, 10);
    if (Number.isInteger(fraction) && fraction >= 0) {
      seconds += fraction / denom;
    }
  }

  return Number.isFinite(seconds) ? seconds : null;
}

export function formatTimestampLabel(seconds) {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

/**
 * Parse LRC-style synced lyrics.
 * Returns { hasSynced: false, lines: [] } when no timestamped lyric line exists,
 * so callers can fall back to static plain text with zero errors.
 */
export function parseSyncedLyrics(rawText) {
  const text = normalizePlainText(rawText);
  if (!text) return { hasSynced: false, lines: [] };

  const rawLines = text.split('\n');
  const entries = [];
  let order = 0;

  for (const line of rawLines) {
    if (!line.trim()) continue;
    if (LRC_META_REGEX.test(line)) continue;

    // Only treat leading consecutive [MM:SS] / [MM:SS.xx] tags on a line as LRC timestamps
    const timestamps = [];
    let cursor = 0;
    while (cursor < line.length) {
      const rest = line.slice(cursor);
      const match = rest.match(/^\s*\[((?:\d{1,2}:)?\d{1,3}:[0-5]\d)(?:\.(\d{1,3}))?\]/);
      if (!match) break;
      const secs = parseTimestampToSeconds(match[1], match[2] || '');
      if (secs === null) break;
      timestamps.push(secs);
      cursor += match[0].length;
    }

    if (timestamps.length > 0) {
      const lyricText = line.slice(cursor).trim();
      for (const time of timestamps) {
        entries.push({
          key: `${order++}-${time}`,
          time,
          label: formatTimestampLabel(time),
          text: lyricText,
          order,
        });
      }
    }
  }

  if (entries.length === 0) {
    return { hasSynced: false, lines: [] };
  }

  entries.sort((a, b) => (a.time - b.time) || (a.order - b.order));
  return { hasSynced: true, lines: entries };
}

/**
 * Return the index of the active synced lyric line for currentTime, or -1.
 */
export function findActiveLyricIndex(lines, currentTime) {
  if (!Array.isArray(lines) || lines.length === 0) return -1;
  const time = Number.isFinite(currentTime) ? currentTime : 0;
  let activeIndex = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i].time <= time) {
      activeIndex = i;
    } else {
      break;
    }
  }
  return activeIndex;
}

/**
 * Parse Podcast show notes into lines of plain-text & clickable timestamp segments.
 * Supports [MM:SS] and [HH:MM:SS] (optional .ms). Text is never interpreted as HTML.
 * Returns { hasTimestamps: false, lines: [] } when no valid timestamp is found.
 */
export function parseShowNotesSegments(rawText) {
  const text = normalizePlainText(rawText);
  if (!text) return { hasTimestamps: false, lines: [] };

  let hasTimestamps = false;
  const lines = text.split('\n').map((line, lineIndex) => {
    const segments = [];
    SHOW_NOTE_TIMESTAMP_REGEX.lastIndex = 0;
    let lastIndex = 0;
    let match;

    while ((match = SHOW_NOTE_TIMESTAMP_REGEX.exec(line)) !== null) {
      const secs = parseTimestampToSeconds(match[1], match[2] || '');
      if (secs === null) continue;

      if (match.index > lastIndex) {
        segments.push({
          type: 'text',
          value: line.slice(lastIndex, match.index),
        });
      }

      hasTimestamps = true;
      segments.push({
        type: 'timestamp',
        label: match[0],
        seconds: secs,
      });
      lastIndex = match.index + match[0].length;
    }

    if (lastIndex < line.length) {
      segments.push({
        type: 'text',
        value: line.slice(lastIndex),
      });
    }

    return {
      key: `line-${lineIndex}`,
      segments,
    };
  });

  if (!hasTimestamps) {
    return { hasTimestamps: false, lines: [] };
  }

  return { hasTimestamps: true, lines };
}
