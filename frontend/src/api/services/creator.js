export function buildCreatorApplicationsPath({ page = 1, limit = 5 } = {}) {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });
  return `/api/creator-applications/me?${params.toString()}`;
}

export async function fetchMyCreatorApplications(authorizedFetch, { page = 1, limit = 5 } = {}) {
  return authorizedFetch(buildCreatorApplicationsPath({ page, limit }), {
    method: 'GET',
    cache: 'no-store',
  });
}

export async function submitCreatorApplication(authorizedFetch, { channelName, activityField, bio }) {
  const payload = {
    channelName: channelName.trim(),
    activityField: activityField.trim(),
    bio: bio && bio.trim().length > 0 ? bio.trim() : null,
  };

  return authorizedFetch('/api/creator-applications', {
    method: 'POST',
    body: payload,
  });
}

export async function updateCreatorChannel(authorizedFetch, { channelName, bio }) {
  const payload = {};
  if (channelName !== undefined) {
    payload.channelName = channelName.trim();
  }
  if (bio !== undefined) {
    payload.bio = bio !== null && bio.trim().length > 0 ? bio.trim() : null;
  }

  return authorizedFetch('/api/creator/channel', {
    method: 'PATCH',
    body: payload,
  });
}
