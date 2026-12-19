export const DEFAULT_PLAYLIST_COVER_PATH = '/uploads/images/default-playlist.png';

export async function fetchPlaylists(authorizedFetch, { signal } = {}) {
  return authorizedFetch('/api/playlists', {
    method: 'GET',
    cache: 'no-store',
    signal,
  });
}

export async function fetchPlaylistDetail(authorizedFetch, playlistId, { signal } = {}) {
  return authorizedFetch(`/api/playlists/${playlistId}`, {
    method: 'GET',
    cache: 'no-store',
    signal,
  });
}

export async function createPlaylist(authorizedFetch, { title, description }) {
  const trimmedDescription = typeof description === 'string' ? description.trim() : '';
  return authorizedFetch('/api/playlists', {
    method: 'POST',
    body: {
      title: title.trim(),
      description: trimmedDescription ? trimmedDescription : null,
    },
  });
}

export async function updatePlaylist(authorizedFetch, playlistId, { title, description }) {
  const body = {};
  if (title !== undefined) {
    body.title = String(title).trim();
  }
  if (description !== undefined) {
    const trimmedDescription = typeof description === 'string' ? description.trim() : '';
    body.description = trimmedDescription ? trimmedDescription : null;
  }
  return authorizedFetch(`/api/playlists/${playlistId}`, {
    method: 'PATCH',
    body,
  });
}

export async function deletePlaylist(authorizedFetch, playlistId) {
  return authorizedFetch(`/api/playlists/${playlistId}`, {
    method: 'DELETE',
  });
}

export async function addTrackToPlaylist(authorizedFetch, playlistId, trackId) {
  return authorizedFetch(`/api/playlists/${playlistId}/tracks`, {
    method: 'POST',
    body: { trackId: Number(trackId) },
  });
}

export async function removeTrackFromPlaylist(authorizedFetch, playlistId, trackId) {
  return authorizedFetch(`/api/playlists/${playlistId}/tracks/${trackId}`, {
    method: 'DELETE',
  });
}

export async function reorderPlaylistTracks(authorizedFetch, playlistId, trackIds) {
  return authorizedFetch(`/api/playlists/${playlistId}/order`, {
    method: 'PATCH',
    body: { trackIds: trackIds.map((id) => Number(id)) },
  });
}
