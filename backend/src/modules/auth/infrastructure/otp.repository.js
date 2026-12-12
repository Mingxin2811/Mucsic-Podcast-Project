export async function findRecentChallenges(tx, userId, purpose, limit) {
  const rows = await tx.otpChallenge.findMany({
    where: { userId, purpose },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: limit,
    select: { id: true, createdAt: true, expiresAt: true, codeDigest: true },
  });
  return rows.map((challenge) => ({
    ...challenge,
    codeDigest: Buffer.from(challenge.codeDigest),
  }));
}

export function findRecentRegistrationChallenges(tx, userId, limit) {
  return findRecentChallenges(tx, userId, 'verify_email', limit);
}

export function invalidateOpenChallenge(tx, userId, purpose, now) {
  return tx.otpChallenge.updateMany({
    where: { userId, purpose, consumedAt: null, invalidatedAt: null },
    data: { invalidatedAt: now },
  });
}

export function invalidateOpenRegistrationChallenge(tx, userId, now) {
  return invalidateOpenChallenge(tx, userId, 'verify_email', now);
}

export function insertChallenge(tx, { id, userId, purpose, digest, createdAt, expiresAt }) {
  return tx.otpChallenge.create({
    data: {
      id, userId, purpose, codeDigest: digest, requestIp: null,
      deliveryStatus: 'reserved', createdAt, expiresAt,
    },
    select: { id: true },
  });
}

export function insertRegistrationChallenge(tx, challenge) {
  return insertChallenge(tx, { ...challenge, purpose: 'verify_email' });
}

export function recordDelivery(tx, id, status) {
  return tx.$executeRaw`
    UPDATE public.otp_challenges SET delivery_status = ${status},
      invalidated_at = CASE
        WHEN ${status} = 'failed' AND consumed_at IS NULL AND invalidated_at IS NULL
          AND expires_at > statement_timestamp() THEN statement_timestamp()
        ELSE invalidated_at
      END
    WHERE id = ${id}::uuid
  `;
}

export async function lockOpenChallenge(tx, userId, purpose) {
  const [challenge] = await tx.$queryRaw`
    SELECT id,
      code_digest AS "codeDigest",
      failed_attempts AS "failedAttempts",
      created_at AS "createdAt",
      expires_at AS "expiresAt",
      delivery_status AS "deliveryStatus"
    FROM public.otp_challenges WHERE user_id = ${userId}::integer AND purpose = ${purpose}
      AND consumed_at IS NULL AND invalidated_at IS NULL FOR UPDATE
  `;
  return challenge && { ...challenge, codeDigest: Buffer.from(challenge.codeDigest) };
}

export function lockOpenRegistrationChallenge(tx, userId) {
  return lockOpenChallenge(tx, userId, 'verify_email');
}

export function markDeliveryUnknown(tx, id) {
  return tx.otpChallenge.update({
    where: { id }, data: { deliveryStatus: 'unknown' }, select: { id: true },
  });
}

export function recordIncorrectAttempt(tx, id, now) {
  return tx.$executeRaw`
    UPDATE public.otp_challenges SET failed_attempts = failed_attempts + 1,
      invalidated_at = CASE WHEN failed_attempts = 2 THEN ${now}::timestamptz ELSE NULL END
    WHERE id = ${id}::uuid
  `;
}

export function markConsumed(tx, id, now) {
  return tx.otpChallenge.update({ where: { id }, data: { consumedAt: now }, select: { id: true } });
}

export function deleteOldRegistrationChallenges(prisma) {
  return prisma.$executeRaw`
    DELETE FROM public.otp_challenges
    WHERE purpose = 'verify_email' AND created_at < statement_timestamp() - INTERVAL '7 days'
  `;
}

export function deleteOldChallenges(prisma) {
  return prisma.$executeRaw`
    DELETE FROM public.otp_challenges
    WHERE purpose IN ('verify_email', 'reset_password')
      AND created_at < statement_timestamp() - INTERVAL '7 days'
  `;
}
