import { escapeLikePattern, PG_COMBINING_MARKS_PATTERN } from '../../../shared/search.js';

const PG_WHITESPACE_PATTERN = '\\s+';
const PG_LIKE_ESCAPE = '\\';

export function createUsersRepository(prisma) {
  return {
    async findByEmail(email) {
      return (await prisma.user.findUnique({
        where: { email },
        select: {
          id: true,
          username: true,
          email: true,
          passwordHash: true,
          role: true,
          avatarUrl: true,
          createdAt: true,
          emailVerifiedAt: true,
          deletedAt: true,
        },
      })) ?? undefined;
    },

    async findById(userId) {
      return (await prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          passwordHash: true,
          emailVerifiedAt: true,
          deletedAt: true,
        },
      })) ?? undefined;
    },

    async lockByEmail(tx, email) {
      const [user] = await tx.$queryRaw`
        SELECT id,
          password_hash AS "passwordHash",
          created_at AS "createdAt",
          email_verified_at AS "emailVerifiedAt",
          deleted_at AS "deletedAt"
        FROM public.users WHERE email = ${email} FOR UPDATE
      `;
      return user;
    },

    lockById(tx, userId) {
      return tx.$queryRaw`SELECT id FROM public.users WHERE id = ${userId}::integer FOR UPDATE`;
    },

    async lockAccountById(tx, userId) {
      const [user] = await tx.$queryRaw`
        SELECT id,
          username,
          email,
          password_hash AS "passwordHash",
          role,
          avatar_url AS "avatarUrl",
          created_at AS "createdAt",
          email_verified_at AS "emailVerifiedAt",
          deleted_at AS "deletedAt"
        FROM public.users WHERE id = ${userId}::integer FOR UPDATE
      `;
      return user;
    },

    async insertPending(tx, { username, email, hash }) {
      const [user] = await tx.$queryRaw`
        INSERT INTO public.users (username, email, password_hash) VALUES (${username}, ${email}, ${hash})
        ON CONFLICT (email) DO NOTHING RETURNING id
      `;
      return user;
    },

    updateRegistration(tx, userId, username, hash) {
      return tx.user.update({
        where: { id: userId }, data: { username, passwordHash: hash }, select: { id: true },
      });
    },

    markEmailVerified(tx, userId, now) {
      return tx.user.update({
        where: { id: userId }, data: { emailVerifiedAt: now }, select: { id: true },
      });
    },

    updatePasswordHash(tx, userId, hash) {
      return tx.user.update({
        where: { id: userId }, data: { passwordHash: hash }, select: { id: true },
      });
    },

    updateRole(tx, userId, role) {
      return tx.user.update({
        where: { id: userId }, data: { role }, select: { id: true, role: true },
      });
    },

    setDeletedAt(tx, userId, deletedAt) {
      return tx.user.update({
        where: { id: userId },
        data: { deletedAt },
        select: { id: true, deletedAt: true },
      });
    },

    updateAvatarUrl(tx, userId, avatarUrl) {
      return tx.user.update({
        where: { id: userId },
        data: { avatarUrl },
        select: {
          id: true,
          username: true,
          email: true,
          role: true,
          avatarUrl: true,
          createdAt: true,
          emailVerifiedAt: true,
          deletedAt: true,
        },
      });
    },

    async listForAdmin({ role, status, searchTerms = [], page, limit }) {
      const roleFilter = role ?? null;
      const statusFilter = status ?? null;
      const patterns = searchTerms.map((term) => `%${escapeLikePattern(term)}%`);

      const [{ total }] = await prisma.$queryRaw`
        SELECT COUNT(*)::integer AS total
        FROM public.users u
        WHERE (${roleFilter}::text IS NULL OR u.role = ${roleFilter}::text)
          AND (
            ${statusFilter}::text IS NULL
            OR (${statusFilter}::text = 'active' AND u.deleted_at IS NULL)
            OR (${statusFilter}::text = 'banned' AND u.deleted_at IS NOT NULL)
          )
          AND (
            cardinality(${patterns}::text[]) = 0
            OR NOT EXISTS (
              SELECT 1
              FROM unnest(${patterns}::text[]) AS p(pattern)
              WHERE NOT (
                btrim(
                  regexp_replace(
                    translate(
                      lower(
                        regexp_replace(
                          normalize(u.email || ' ' || u.username, NFD),
                          ${PG_COMBINING_MARKS_PATTERN}::text,
                          '',
                          'g'
                        )
                      ),
                      'đĐ',
                      'dd'
                    ),
                    ${PG_WHITESPACE_PATTERN}::text,
                    ' ',
                    'g'
                  )
                ) LIKE p.pattern ESCAPE ${PG_LIKE_ESCAPE}::text
              )
            )
          )
      `;

      const offset = (page - 1) * limit;
      if (total === 0 || offset >= total) {
        return { items: [], total };
      }

      const items = await prisma.$queryRaw`
        SELECT
          u.id,
          u.username,
          u.email,
          u.role,
          u.avatar_url AS "avatarUrl",
          u.created_at AS "createdAt",
          u.email_verified_at AS "emailVerifiedAt",
          u.deleted_at AS "deletedAt"
        FROM public.users u
        WHERE (${roleFilter}::text IS NULL OR u.role = ${roleFilter}::text)
          AND (
            ${statusFilter}::text IS NULL
            OR (${statusFilter}::text = 'active' AND u.deleted_at IS NULL)
            OR (${statusFilter}::text = 'banned' AND u.deleted_at IS NOT NULL)
          )
          AND (
            cardinality(${patterns}::text[]) = 0
            OR NOT EXISTS (
              SELECT 1
              FROM unnest(${patterns}::text[]) AS p(pattern)
              WHERE NOT (
                btrim(
                  regexp_replace(
                    translate(
                      lower(
                        regexp_replace(
                          normalize(u.email || ' ' || u.username, NFD),
                          ${PG_COMBINING_MARKS_PATTERN}::text,
                          '',
                          'g'
                        )
                      ),
                      'đĐ',
                      'dd'
                    ),
                    ${PG_WHITESPACE_PATTERN}::text,
                    ' ',
                    'g'
                  )
                ) LIKE p.pattern ESCAPE ${PG_LIKE_ESCAPE}::text
              )
            )
          )
        ORDER BY u.created_at DESC, u.id DESC
        LIMIT ${limit}::integer
        OFFSET ${offset}::integer
      `;

      return { items, total };
    },
  };
}
