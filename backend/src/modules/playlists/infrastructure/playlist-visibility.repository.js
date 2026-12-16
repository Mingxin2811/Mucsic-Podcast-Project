async function reorderAffectedPlaylists(tx, affectedTrackIds, becameVisible) {
  if (affectedTrackIds.length === 0) return;

  const affectedSet = new Set(affectedTrackIds);
  const affectedPlaylists = await tx.$queryRaw`
    SELECT p.id
    FROM public.playlists p
    WHERE p.deleted_at IS NULL
      AND EXISTS (
        SELECT 1
        FROM public.playlist_tracks pt
        WHERE pt.playlist_id = p.id
          AND pt.track_id = ANY(${affectedTrackIds}::integer[])
      )
    ORDER BY p.id ASC
    FOR UPDATE
  `;
  if (affectedPlaylists.length === 0) return;

  for (const { id: playlistId } of affectedPlaylists) {
    const links = await tx.$queryRaw`
      SELECT
        pt.track_id AS "trackId",
        pt.sort_order AS "sortOrder",
        (t.deleted_at IS NULL AND u.deleted_at IS NULL) AS "isVisible"
      FROM public.playlist_tracks pt
      JOIN public.tracks t ON t.id = pt.track_id
      JOIN public.users u ON u.id = t.creator_id
      WHERE pt.playlist_id = ${playlistId}::integer
      ORDER BY pt.sort_order ASC
    `;

    let reordered;
    if (becameVisible) {
      const otherVisible = [];
      const newlyRevealed = [];
      const stillHidden = [];
      for (const link of links) {
        if (link.isVisible) {
          if (affectedSet.has(link.trackId)) newlyRevealed.push(link);
          else otherVisible.push(link);
        } else {
          stillHidden.push(link);
        }
      }
      reordered = [...otherVisible, ...newlyRevealed, ...stillHidden];
    } else {
      const visible = [];
      const alreadyHidden = [];
      const newlyHidden = [];
      for (const link of links) {
        if (link.isVisible) {
          visible.push(link);
        } else if (affectedSet.has(link.trackId)) {
          newlyHidden.push(link);
        } else {
          alreadyHidden.push(link);
        }
      }
      reordered = [...visible, ...alreadyHidden, ...newlyHidden];
    }

    const changed = reordered.some((link, index) => link.sortOrder !== index + 1);
    if (!changed) continue;

    const trackIds = reordered.map((link) => link.trackId);
    const sortOrders = reordered.map((_, index) => index + 1);
    await tx.$executeRaw`
      UPDATE public.playlist_tracks AS pt
      SET sort_order = v.sort_order
      FROM unnest(${trackIds}::integer[], ${sortOrders}::integer[]) AS v(track_id, sort_order)
      WHERE pt.playlist_id = ${playlistId}::integer
        AND pt.track_id = v.track_id
    `;
  }
}

export function createPlaylistVisibilityRepository() {
  return {
    async syncCreatorTrackVisibility(tx, { creatorId, becameVisible }) {
      const affectedTracks = await tx.$queryRaw`
        SELECT id
        FROM public.tracks
        WHERE creator_id = ${creatorId}::integer
          AND deleted_at IS NULL
        ORDER BY id ASC
        FOR UPDATE
      `;
      if (affectedTracks.length === 0) return;
      await reorderAffectedPlaylists(tx, affectedTracks.map((row) => row.id), becameVisible);
    },

    syncTrackVisibility(tx, { trackId, becameVisible }) {
      return reorderAffectedPlaylists(tx, [trackId], becameVisible);
    },
  };
}
