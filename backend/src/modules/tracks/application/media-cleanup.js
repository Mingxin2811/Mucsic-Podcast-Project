import { stat } from 'node:fs/promises';
import { tryAcquireMediaLifecycleLock, withTransaction } from '../../../shared/postgres.js';
import { DEFAULT_IMAGE_NAMES } from '../infrastructure/media-storage.js';

export const MEDIA_CLEANUP_INTERVAL_MS = 30 * 60 * 1000;
export const MEDIA_CLEANUP_MIN_AGE_MS = 24 * 60 * 60 * 1000;

export async function runMediaCleanupOnce({
  prisma,
  storage,
  tracksRepository,
  now = Date.now(),
  minAgeMs = MEDIA_CLEANUP_MIN_AGE_MS,
}) {
  const cutoffMs = now - minAgeMs;
  const candidates = await storage.listCleanupCandidates(cutoffMs);
  const totalCandidates =
    candidates.tempEntries.length + candidates.audioFiles.length + candidates.imageFiles.length;
  if (totalCandidates === 0) {
    return { deferred: false, deletedTemp: [], deletedAudio: [], deletedImages: [] };
  }

  try {
    return await withTransaction(prisma, async (tx) => {
      const acquired = await tryAcquireMediaLifecycleLock(tx);
      if (!acquired) {
        return { deferred: true, deletedTemp: [], deletedAudio: [], deletedImages: [] };
      }

      const referenced = await tracksRepository.findReferencedMediaPaths(tx);
      const deletedTemp = [];
      const deletedAudio = [];
      const deletedImages = [];

      for (const entry of candidates.tempEntries) {
        if (storage.isTempEntryActive(entry.name)) continue;
        try {
          const info = await stat(entry.fullPath);
          if (info.mtimeMs >= cutoffMs) continue;
          await storage.removeTempEntry(entry.fullPath);
          deletedTemp.push(entry.name);
        } catch {
          // Skip entries removed or modified concurrently.
        }
      }

      for (const file of candidates.audioFiles) {
        if (storage.isPathActive(file.storageKey)) continue;
        if (referenced.has(file.storageKey)) continue;
        try {
          const info = await stat(file.fullPath);
          if (!info.isFile() || info.mtimeMs >= cutoffMs) continue;
          await storage.removePublishedPath(file.storageKey);
          deletedAudio.push(file.storageKey);
        } catch {
          // Skip files removed concurrently.
        }
      }

      for (const file of candidates.imageFiles) {
        if (DEFAULT_IMAGE_NAMES.has(file.name)) continue;
        if (storage.isPathActive(file.storageKey)) continue;
        if (referenced.has(file.storageKey)) continue;
        try {
          const info = await stat(file.fullPath);
          if (!info.isFile() || info.mtimeMs >= cutoffMs) continue;
          await storage.removePublishedPath(file.storageKey);
          deletedImages.push(file.storageKey);
        } catch {
          // Skip files removed concurrently.
        }
      }

      return { deferred: false, deletedTemp, deletedAudio, deletedImages };
    });
  } catch {
    return { deferred: true, deletedTemp: [], deletedAudio: [], deletedImages: [] };
  }
}

export function scheduleMediaCleanup(runCleanup, intervalMs = MEDIA_CLEANUP_INTERVAL_MS) {
  let stopped = false;
  let running = null;

  function trigger() {
    if (stopped || running) return;
    running = Promise.resolve()
      .then(() => runCleanup())
      .catch(() => console.error('Media cleanup run failed.'))
      .finally(() => {
        running = null;
      });
  }

  const timer = setInterval(trigger, intervalMs);
  timer.unref?.();
  trigger();

  return async function stop() {
    stopped = true;
    clearInterval(timer);
    if (running) await running;
  };
}
