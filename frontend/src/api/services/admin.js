export function buildPendingCreatorsPath({ page = 1, limit = 10 } = {}) {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });
  return `/api/admin/creators/pending?${params.toString()}`;
}

export async function fetchPendingCreatorApplications(authorizedFetch, { page = 1, limit = 10 } = {}) {
  return authorizedFetch(buildPendingCreatorsPath({ page, limit }), {
    method: 'GET',
    cache: 'no-store',
  });
}

export async function reviewCreatorApplication(authorizedFetch, applicationId, { decision, rejectionReason } = {}) {
  const body = decision === 'approve'
    ? { decision: 'approve' }
    : {
        decision: 'reject',
        rejectionReason: typeof rejectionReason === 'string' ? rejectionReason.trim() : '',
      };

  return authorizedFetch(`/api/admin/creators/${applicationId}/review`, {
    method: 'PATCH',
    body,
  });
}
