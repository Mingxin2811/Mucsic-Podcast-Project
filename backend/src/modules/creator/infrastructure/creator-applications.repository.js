export function createCreatorApplicationsRepository(prisma) {
  return {
    async findProfileSummary(userId) {
      const latest = await prisma.creatorApplication.findFirst({
        where: { userId },
        orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
        select: { status: true, channelName: true, channelBio: true },
      });
      if (!latest) {
        return { creatorStatus: 'none', channelName: null, bio: null };
      }
      if (latest.status === 'approved') {
        return {
          creatorStatus: 'approved',
          channelName: latest.channelName ?? null,
          bio: latest.channelBio ?? null,
        };
      }
      const approved = await prisma.creatorApplication.findFirst({
        where: { userId, status: 'approved' },
        select: { channelName: true, channelBio: true },
      });
      return {
        creatorStatus: latest.status,
        channelName: approved?.channelName ?? null,
        bio: approved?.channelBio ?? null,
      };
    },
  };
}
