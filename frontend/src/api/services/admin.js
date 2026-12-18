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

export function buildAdminUsersPath({ role = 'all', status = 'all', keyword = '', page = 1, limit = 10 } = {}) {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });

  if (role && role !== 'all') {
    params.set('role', role);
  }
  if (status && status !== 'all') {
    params.set('status', status);
  }
  if (typeof keyword === 'string' && keyword.trim()) {
    params.set('keyword', keyword.trim());
  }

  return `/api/admin/users?${params.toString()}`;
}

export async function fetchAdminUsers(authorizedFetch, options = {}) {
  return authorizedFetch(buildAdminUsersPath(options), {
    method: 'GET',
    cache: 'no-store',
  });
}

export async function updateAdminUserStatus(authorizedFetch, userId, action) {
  return authorizedFetch(`/api/admin/users/${userId}/status`, {
    method: 'PATCH',
    body: { action },
  });
}

export function buildAdminTracksPath({ status = 'all', type = 'all', keyword = '', page = 1, limit = 10 } = {}) {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });

  if (status && status !== 'all') {
    params.set('status', status);
  }
  if (type === 'music' || type === 'podcast') {
    params.set('type', type);
  }
  if (typeof keyword === 'string' && keyword.trim()) {
    params.set('keyword', keyword.trim());
  }

  return `/api/admin/tracks?${params.toString()}`;
}

export async function fetchAdminTracks(authorizedFetch, options = {}) {
  return authorizedFetch(buildAdminTracksPath(options), {
    method: 'GET',
    cache: 'no-store',
  });
}

export async function deleteAdminTrack(authorizedFetch, trackId) {
  return authorizedFetch(`/api/admin/tracks/${trackId}`, {
    method: 'DELETE',
  });
}
