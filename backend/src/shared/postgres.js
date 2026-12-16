const PLAYLIST_VISIBILITY_LOCK_CLASS_ID = 0x53575056;
const PLAYLIST_VISIBILITY_LOCK_OBJECT_ID = 1;
const MEDIA_LIFECYCLE_LOCK_CLASS_ID = 0x53574d44;
const MEDIA_LIFECYCLE_LOCK_OBJECT_ID = 1;

export function withTransaction(prisma, run) {
  return prisma.$transaction(run, { isolationLevel: 'ReadCommitted', maxWait: 3000, timeout: 5000 });
}

export function acquirePlaylistVisibilityLock(tx, mode = 'exclusive') {
  if (mode === 'shared') {
    return tx.$executeRaw`
      SELECT pg_advisory_xact_lock_shared(
        ${PLAYLIST_VISIBILITY_LOCK_CLASS_ID}::integer,
        ${PLAYLIST_VISIBILITY_LOCK_OBJECT_ID}::integer
      )
    `;
  }
  return tx.$executeRaw`
    SELECT pg_advisory_xact_lock(
      ${PLAYLIST_VISIBILITY_LOCK_CLASS_ID}::integer,
      ${PLAYLIST_VISIBILITY_LOCK_OBJECT_ID}::integer
    )
  `;
}

export function acquireMediaLifecycleLock(tx) {
  return tx.$executeRaw`
    SELECT pg_advisory_xact_lock(
      ${MEDIA_LIFECYCLE_LOCK_CLASS_ID}::integer,
      ${MEDIA_LIFECYCLE_LOCK_OBJECT_ID}::integer
    )
  `;
}

export async function tryAcquireMediaLifecycleLock(tx) {
  const [{ acquired }] = await tx.$queryRaw`
    SELECT pg_try_advisory_xact_lock(
      ${MEDIA_LIFECYCLE_LOCK_CLASS_ID}::integer,
      ${MEDIA_LIFECYCLE_LOCK_OBJECT_ID}::integer
    ) AS acquired
  `;
  return Boolean(acquired);
}

export async function databaseNow(tx) {
  const [{ now }] = await tx.$queryRaw`SELECT clock_timestamp() AS now`;
  return now;
}

export function isDatabaseUnavailable(error) {
  const driverKind = error?.meta?.driverAdapterError?.cause?.kind;
  const code = error?.code === 'P2010' ? error.meta?.code : error?.code ?? error?.cause?.code;
  const message = error?.meta?.message ?? error?.message ?? '';
  return ['DatabaseNotReachable', 'ConnectionClosed', 'SocketTimeout', 'TooManyConnections'].includes(driverKind) ||
    code?.startsWith('08') ||
    ['57P01', '57P02', '57P03', '53300', 'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT',
      'EPIPE', 'ENOTFOUND', 'EAI_AGAIN', 'EHOSTUNREACH', 'ENETUNREACH',
      'P1001', 'P1002', 'P1017', 'P2024'].includes(code) ||
    (error?.code === 'P2028' && /unable to start a transaction in the given time|expired transaction/i.test(
      error.meta?.error ?? '',
    )) ||
    /^(Connection terminated|timeout exceeded when trying to connect)/i.test(message) ||
    /\b(ECONNREFUSED|ECONNRESET|ETIMEDOUT|EPIPE|ENOTFOUND|EAI_AGAIN|EHOSTUNREACH|ENETUNREACH)\b/.test(message);
}

export function isUniqueViolation(error, constraintName) {
  const code = error?.code === 'P2010' ? error.meta?.code : error?.code ?? error?.cause?.code;
  const isUnique = code === '23505' || error?.code === 'P2002';
  if (!isUnique) return false;
  if (!constraintName) return true;
  const driverConstraint = error?.meta?.driverAdapterError?.cause?.constraint?.index
    ?? error?.meta?.constraint
    ?? error?.cause?.constraint
    ?? '';
  const message = error?.meta?.message ?? error?.message ?? '';
  return driverConstraint === constraintName || message.includes(constraintName);
}
