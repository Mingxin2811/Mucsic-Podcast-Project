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
  };
}
