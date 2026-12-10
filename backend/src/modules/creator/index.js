import { createCreatorApplicationsRepository } from './infrastructure/creator-applications.repository.js';

export function createCreatorModule({ prisma }) {
  const applications = createCreatorApplicationsRepository(prisma);
  return {
    getProfileSummary(userId) {
      return applications.findProfileSummary(userId);
    },
  };
}
