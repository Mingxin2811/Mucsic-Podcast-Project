export const DEFAULT_PLAYLIST_COVER_PATH = '/uploads/images/default-playlist.png';

export async function fetchPlaylists(authorizedFetch) {
  return authorizedFetch('/api/playlists', {
    method: 'GET',
    cache: 'no-store',
  });
}

export async function fetchPlaylistDetail(authorizedFetch, playlistId) {
  return authorizedFetch(`/api/playlists/${playlistId}`, {
    method: 'GET',
    cache: 'no-store',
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

export async function updatePlaylist(authorizedFetch, playlistId, payload) {
  return authorizedFetch(`/api/playlists/${playlistId}`, {
    method: 'PATCH',
    body: payload,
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
