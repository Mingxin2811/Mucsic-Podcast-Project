import { databaseNow, withTransaction } from '../../shared/postgres.js';
import { createCreatorService } from './application/creator.service.js';
import { createCreatorRouter } from './http/creator.routes.js';
import { createCreatorApplicationsRepository } from './infrastructure/creator-applications.repository.js';

export function createCreatorModule({ prisma, guards, userAccess }) {
  const applications = createCreatorApplicationsRepository(prisma);
  const creatorService = createCreatorService({
    applications,
    userAccess,
    withTransaction: (run) => withTransaction(prisma, run),
    databaseNow,
  });

  return {
    router: createCreatorRouter({ creatorService, guards }),
    getProfileSummary(userId) {
      return applications.findProfileSummary(userId);
    },
    getProfileSummaries(userIds) {
      return applications.findProfileSummariesByUserIds(userIds);
    },
  };
}
