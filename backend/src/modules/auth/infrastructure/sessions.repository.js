export function createSessionsRepository(prisma) {
  return {
    insert(tx, { id, userId, csrfToken, createdAt, expiresAt }) {
      return tx.authSession.create({
        data: { id, userId, csrfToken, createdAt, expiresAt },
        select: { id: true },
      });
    },

    async findActiveWithUser(sessionId, userId) {
      const [row] = await prisma.$queryRaw`
        SELECT
          s.id AS "sessionId",
          s.user_id AS "sessionUserId",
          s.csrf_token AS "csrfToken",
          s.created_at AS "sessionCreatedAt",
          s.expires_at AS "sessionExpiresAt",
          u.id AS "userId",
          u.username,
          u.email,
          u.role,
          u.avatar_url AS "avatarUrl",
          u.created_at AS "userCreatedAt"
        FROM public.auth_sessions s
        JOIN public.users u ON u.id = s.user_id
        WHERE s.id = ${sessionId}::uuid
          AND s.user_id = ${userId}::integer
          AND s.revoked_at IS NULL
          AND s.expires_at > clock_timestamp()
          AND u.email_verified_at IS NOT NULL
          AND u.deleted_at IS NULL
      `;
      if (!row) return undefined;
      return {
        session: {
          id: row.sessionId,
          userId: row.sessionUserId,
          csrfToken: Buffer.from(row.csrfToken),
          createdAt: row.sessionCreatedAt,
          expiresAt: row.sessionExpiresAt,
        },
        user: {
          id: row.userId,
          username: row.username,
          email: row.email,
          role: row.role,
          avatarUrl: row.avatarUrl,
          createdAt: row.userCreatedAt,
        },
      };
    },

    async revokeById(sessionId) {
      const rows = await prisma.$queryRaw`
        UPDATE public.auth_sessions
        SET revoked_at = clock_timestamp()
        WHERE id = ${sessionId}::uuid AND revoked_at IS NULL
        RETURNING id
      `;
      return rows.length === 1;
    },

    async isActive(tx, sessionId, userId) {
      const rows = await tx.$queryRaw`
        SELECT id
        FROM public.auth_sessions
        WHERE id = ${sessionId}::uuid
          AND user_id = ${userId}::integer
          AND revoked_at IS NULL
          AND expires_at > clock_timestamp()
      `;
      return rows.length === 1;
    },

    revokeAllForUser(tx, userId, now) {
      return tx.$executeRaw`
        UPDATE public.auth_sessions
        SET revoked_at = ${now}::timestamptz
        WHERE user_id = ${userId}::integer AND revoked_at IS NULL
      `;
    },
  };
}
