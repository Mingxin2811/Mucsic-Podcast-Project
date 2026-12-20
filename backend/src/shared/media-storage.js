import { randomUUID } from 'node:crypto';
import { mkdir, readdir, rename, rm, stat, unlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_MEDIA_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../uploads',
);
const BUILTIN_IMAGES_DIR = path.join(DEFAULT_MEDIA_ROOT, 'images');

export const DEFAULT_AVATAR_URL = '/uploads/images/default-avatar.png';
export const DEFAULT_COVER_URL = '/uploads/images/default-cover.png';
export const PUBLIC_IMAGE_URL_PREFIX = '/uploads/images/';
export const DEFAULT_IMAGE_NAMES = new Set([
  'default-avatar.png',
  'default-cover.png',
  'default-playlist.png',
]);

const SAFE_FILENAME_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/;

function isSafeFilename(name) {
  return SAFE_FILENAME_PATTERN.test(name) && !name.includes('..');
}

function normalizeAudioKey(storagePath) {
  if (typeof storagePath !== 'string') return undefined;
  let candidate = storagePath.trim();
  if (candidate.startsWith('/uploads/audio/')) {
    candidate = `audio/${candidate.slice('/uploads/audio/'.length)}`;
  } else if (candidate.startsWith('uploads/audio/')) {
    candidate = `audio/${candidate.slice('uploads/audio/'.length)}`;
  }
  if (!candidate.startsWith('audio/')) return undefined;
  const filename = candidate.slice('audio/'.length);
  if (!isSafeFilename(filename)) return undefined;
  return `audio/${filename}`;
}

function normalizeImageKey(publicPath) {
  if (typeof publicPath !== 'string') return undefined;
  const trimmed = publicPath.trim();
  if (!trimmed.startsWith(PUBLIC_IMAGE_URL_PREFIX)) return undefined;
  const filename = trimmed.slice(PUBLIC_IMAGE_URL_PREFIX.length);
  if (!isSafeFilename(filename)) return undefined;
  return `${PUBLIC_IMAGE_URL_PREFIX}${filename}`;
}

export async function findReferencedMediaPaths(tx) {
  const rows = await tx.$queryRaw`
    SELECT audio_file_path AS path FROM public.tracks
    UNION
    SELECT cover_image_path AS path FROM public.tracks WHERE cover_image_path IS NOT NULL
    UNION
    SELECT cover_image_path AS path FROM public.playlists WHERE cover_image_path IS NOT NULL
    UNION
    SELECT avatar_url AS path FROM public.users WHERE avatar_url IS NOT NULL
  `;
  return new Set(rows.map((row) => row.path));
}

export function createMediaStorage(mediaRoot = DEFAULT_MEDIA_ROOT) {
  const rootDir = path.resolve(mediaRoot || DEFAULT_MEDIA_ROOT);
  const audioDir = path.join(rootDir, 'audio');
  const imagesDir = path.join(rootDir, 'images');
  const tmpDir = path.join(rootDir, '.tmp');
  const activeOperations = new Map();

  async function ensureBaseDirs() {
    await Promise.all([
      mkdir(audioDir, { recursive: true }),
      mkdir(imagesDir, { recursive: true }),
      mkdir(tmpDir, { recursive: true }),
    ]);
  }

  function resolveAudioPath(storagePath) {
    const key = normalizeAudioKey(storagePath);
    if (!key) return undefined;
    const filename = key.slice('audio/'.length);
    const fullPath = path.resolve(audioDir, filename);
    if (path.dirname(fullPath) !== audioDir) return undefined;
    return fullPath;
  }

  function resolveImagePathByFilename(filename) {
    if (!isSafeFilename(filename)) return undefined;
    const fullPath = path.resolve(imagesDir, filename);
    if (path.dirname(fullPath) !== imagesDir) return undefined;
    return fullPath;
  }

  function resolveDefaultImageFallback(filename) {
    if (!DEFAULT_IMAGE_NAMES.has(filename)) return undefined;
    const fullPath = path.resolve(BUILTIN_IMAGES_DIR, filename);
    if (path.dirname(fullPath) !== BUILTIN_IMAGES_DIR) return undefined;
    return fullPath;
  }

  function resolveImagePathByUrl(publicUrl) {
    const key = normalizeImageKey(publicUrl);
    if (!key) return undefined;
    return resolveImagePathByFilename(key.slice(PUBLIC_IMAGE_URL_PREFIX.length));
  }

  function isPathActive(storageKey) {
    for (const op of activeOperations.values()) {
      if (op.publishedPaths.has(storageKey)) return true;
    }
    return false;
  }

  function isTempEntryActive(entryName) {
    return activeOperations.has(entryName);
  }

  async function publishImage(op, sourceTempPath, ext) {
    await ensureBaseDirs();
    const safeExt = ext === 'png' ? 'png' : 'jpg';
    const filename = `${randomUUID()}.${safeExt}`;
    const publicUrl = `${PUBLIC_IMAGE_URL_PREFIX}${filename}`;
    const destination = path.join(imagesDir, filename);
    op.publishedPaths.add(publicUrl);
    await rename(sourceTempPath, destination);
    return publicUrl;
  }

  return {
    rootDir,
    audioDir,
    imagesDir,
    tmpDir,
    ensureBaseDirs,
    resolveAudioPath,
    resolveImagePathByFilename,
    resolveDefaultImageFallback,
    resolveImagePathByUrl,
    normalizeAudioKey,
    normalizeImageKey,
    isPathActive,
    isTempEntryActive,

    async beginOperation() {
      await ensureBaseDirs();
      const id = randomUUID();
      const tempDir = path.join(tmpDir, id);
      const op = { id, tempDir, publishedPaths: new Set() };
      activeOperations.set(id, op);
      try {
        await mkdir(tempDir, { recursive: true });
      } catch (error) {
        activeOperations.delete(id);
        throw error;
      }
      return op;
    },

    async publishAudio(op, sourceTempPath) {
      await ensureBaseDirs();
      const filename = `${randomUUID()}.mp3`;
      const storageKey = `audio/${filename}`;
      const destination = path.join(audioDir, filename);
      op.publishedPaths.add(storageKey);
      await rename(sourceTempPath, destination);
      return storageKey;
    },

    publishImage,

    publishCover(op, sourceTempPath, ext) {
      return publishImage(op, sourceTempPath, ext);
    },

    async cleanupTempDir(op) {
      if (!op?.tempDir) return;
      try {
        await rm(op.tempDir, { recursive: true, force: true });
      } catch {
        // Ignore cleanup failure; scheduled cleanup will sweep old temp entries.
      }
    },

    async removePublishedPath(storageKey) {
      if (typeof storageKey !== 'string') return;
      if (storageKey.startsWith(PUBLIC_IMAGE_URL_PREFIX)) {
        const filename = storageKey.slice(PUBLIC_IMAGE_URL_PREFIX.length);
        if (DEFAULT_IMAGE_NAMES.has(filename)) return;
        const fullPath = resolveImagePathByFilename(filename);
        if (!fullPath) return;
        try {
          await unlink(fullPath);
        } catch (error) {
          if (error?.code !== 'ENOENT') throw error;
        }
        return;
      }
      const fullPath = resolveAudioPath(storageKey);
      if (!fullPath) return;
      try {
        await unlink(fullPath);
      } catch (error) {
        if (error?.code !== 'ENOENT') throw error;
      }
    },

    endOperation(op) {
      if (op?.id) activeOperations.delete(op.id);
    },

    async listCleanupCandidates(cutoffMs) {
      await ensureBaseDirs();
      const candidates = { tempEntries: [], audioFiles: [], imageFiles: [] };

      const tmpNames = await readdir(tmpDir);
      for (const name of tmpNames) {
        if (name === '.gitkeep' || isTempEntryActive(name)) continue;
        const fullPath = path.join(tmpDir, name);
        try {
          const info = await stat(fullPath);
          if (info.mtimeMs < cutoffMs) {
            candidates.tempEntries.push({ name, fullPath, mtimeMs: info.mtimeMs });
          }
        } catch {
          // Entry disappeared during scan.
        }
      }

      const audioNames = await readdir(audioDir);
      for (const name of audioNames) {
        if (name === '.gitkeep' || !isSafeFilename(name)) continue;
        const storageKey = `audio/${name}`;
        if (isPathActive(storageKey)) continue;
        const fullPath = path.join(audioDir, name);
        try {
          const info = await stat(fullPath);
          if (info.isFile() && info.mtimeMs < cutoffMs) {
            candidates.audioFiles.push({ name, storageKey, fullPath, mtimeMs: info.mtimeMs });
          }
        } catch {
          // File disappeared during scan.
        }
      }

      const imageNames = await readdir(imagesDir);
      for (const name of imageNames) {
        if (name === '.gitkeep' || DEFAULT_IMAGE_NAMES.has(name) || !isSafeFilename(name)) continue;
        const storageKey = `${PUBLIC_IMAGE_URL_PREFIX}${name}`;
        if (isPathActive(storageKey)) continue;
        const fullPath = path.join(imagesDir, name);
        try {
          const info = await stat(fullPath);
          if (info.isFile() && info.mtimeMs < cutoffMs) {
            candidates.imageFiles.push({ name, storageKey, fullPath, mtimeMs: info.mtimeMs });
          }
        } catch {
          // File disappeared during scan.
        }
      }

      return candidates;
    },

    async removeTempEntry(fullPath) {
      await rm(fullPath, { recursive: true, force: true });
    },
  };
}
