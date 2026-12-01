export function withTransaction(prisma, run) {
  return prisma.$transaction(run, { isolationLevel: 'ReadCommitted', maxWait: 3000, timeout: 5000 });
}

export async function databaseNow(tx) {
  const [{ now }] = await tx.$queryRaw`SELECT clock_timestamp() AS now`;
  return now;
}
