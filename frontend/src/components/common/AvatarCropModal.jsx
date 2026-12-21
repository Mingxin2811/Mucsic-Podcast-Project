import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  X,
  ZoomIn,
  ZoomOut,
  RotateCw,
  RefreshCw,
  Loader2,
  Check,
} from 'lucide-react';

const CROP_VIEW_SIZE = 280;
const OUTPUT_SIZE = 512;
const MIN_ZOOM = 1;
const MAX_ZOOM = 4;
const ZOOM_STEP = 0.1;
const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function getEffectiveSize(naturalWidth, naturalHeight, rotation) {
  return rotation % 180 !== 0
    ? { width: naturalHeight, height: naturalWidth }
    : { width: naturalWidth, height: naturalHeight };
}

function clampOffset(offset, naturalWidth, naturalHeight, rotation, zoom) {
  if (!naturalWidth || !naturalHeight) return { x: 0, y: 0 };
  const eff = getEffectiveSize(naturalWidth, naturalHeight, rotation);
  const baseScale = Math.max(CROP_VIEW_SIZE / eff.width, CROP_VIEW_SIZE / eff.height);
  const scale = baseScale * zoom;
  const maxX = Math.max(0, (eff.width * scale - CROP_VIEW_SIZE) / 2);
  const maxY = Math.max(0, (eff.height * scale - CROP_VIEW_SIZE) / 2);
  return {
    x: clamp(offset.x, -maxX, maxX),
    y: clamp(offset.y, -maxY, maxY),
  };
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), type, quality);
  });
}

async function exportCroppedAvatarFile({
  imageElement,
  originalFile,
  naturalWidth,
  naturalHeight,
  rotation,
  zoom,
  offset,
}) {
  const eff = getEffectiveSize(naturalWidth, naturalHeight, rotation);
  const baseScale = Math.max(CROP_VIEW_SIZE / eff.width, CROP_VIEW_SIZE / eff.height);
  const scale = baseScale * zoom;
  const ratio = OUTPUT_SIZE / CROP_VIEW_SIZE;

  const canvas = document.createElement('canvas');
  canvas.width = OUTPUT_SIZE;
  canvas.height = OUTPUT_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Trình duyệt không hỗ trợ xử lý ảnh.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#0e1015';
  ctx.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);

  ctx.save();
  ctx.translate(OUTPUT_SIZE / 2 + offset.x * ratio, OUTPUT_SIZE / 2 + offset.y * ratio);
  ctx.scale(scale * ratio, scale * ratio);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.drawImage(imageElement, -naturalWidth / 2, -naturalHeight / 2, naturalWidth, naturalHeight);
  ctx.restore();

  const isPng = originalFile?.type === 'image/png' || /\.png$/i.test(originalFile?.name || '');
  let mimeType = isPng ? 'image/png' : 'image/jpeg';
  let ext = isPng ? 'png' : 'jpg';
  let blob = await canvasToBlob(canvas, mimeType, isPng ? undefined : 0.92);

  if (blob && blob.size > MAX_AVATAR_BYTES && isPng) {
    mimeType = 'image/jpeg';
    ext = 'jpg';
    blob = await canvasToBlob(canvas, mimeType, 0.92);
  }

  if (!blob) {
    throw new Error('Không thể xuất ảnh đã cắt xén. Vui lòng thử lại.');
  }

  const baseName = (originalFile?.name || 'avatar')
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 48) || 'avatar';

  return new File([blob], `${baseName}.${ext}`, { type: mimeType });
}

export const AvatarCropModal = ({
  isOpen,
  file,
  isSubmitting = false,
  error = '',
  onCancel,
  onConfirm,
}) => {
  const imgRef = useRef(null);
  const stageRef = useRef(null);
  const dragRef = useRef(null);
  const [imageUrl, setImageUrl] = useState('');
  const [naturalSize, setNaturalSize] = useState({ width: 0, height: 0 });
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    if (!isOpen || !file) {
      setImageUrl('');
      setNaturalSize({ width: 0, height: 0 });
      setZoom(1);
      setRotation(0);
      setOffset({ x: 0, y: 0 });
      setLocalError('');
      return;
    }

    const nextUrl = URL.createObjectURL(file);
    setImageUrl(nextUrl);
    setNaturalSize({ width: 0, height: 0 });
    setZoom(1);
    setRotation(0);
    setOffset({ x: 0, y: 0 });
    setLocalError('');

    return () => {
      URL.revokeObjectURL(nextUrl);
    };
  }, [isOpen, file]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !isSubmitting && !isExporting) {
        onCancel?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSubmitting, isExporting, onCancel]);

  const applyZoom = useCallback((nextZoomRaw) => {
    const nextZoom = clamp(Number(nextZoomRaw.toFixed(2)), MIN_ZOOM, MAX_ZOOM);
    setZoom(nextZoom);
    setOffset((prev) => clampOffset(prev, naturalSize.width, naturalSize.height, rotation, nextZoom));
  }, [naturalSize.width, naturalSize.height, rotation]);

  useEffect(() => {
    const stageEl = stageRef.current;
    if (!isOpen || !stageEl) return undefined;
    const onWheel = (event) => {
      if (!naturalSize.width || isSubmitting || isExporting) return;
      event.preventDefault();
      const delta = event.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP;
      applyZoom(zoom + delta);
    };
    stageEl.addEventListener('wheel', onWheel, { passive: false });
    return () => stageEl.removeEventListener('wheel', onWheel);
  }, [isOpen, naturalSize.width, isSubmitting, isExporting, zoom, applyZoom]);

  const handleImageLoad = (event) => {
    const { naturalWidth, naturalHeight } = event.currentTarget;
    setNaturalSize({ width: naturalWidth, height: naturalHeight });
    setZoom(1);
    setRotation(0);
    setOffset({ x: 0, y: 0 });
  };

  const handlePointerDown = (event) => {
    if (!naturalSize.width || isSubmitting || isExporting) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: offset.x,
      originY: offset.y,
    };
    setIsDragging(true);
  };

  const handlePointerMove = (event) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const next = {
      x: drag.originX + (event.clientX - drag.startX),
      y: drag.originY + (event.clientY - drag.startY),
    };
    setOffset(clampOffset(next, naturalSize.width, naturalSize.height, rotation, zoom));
  };

  const handlePointerUp = (event) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    dragRef.current = null;
    setIsDragging(false);
  };

  const handleRotate = () => {
    if (!naturalSize.width || isSubmitting || isExporting) return;
    const nextRotation = (rotation + 90) % 360;
    setRotation(nextRotation);
    setOffset((prev) => clampOffset(prev, naturalSize.width, naturalSize.height, nextRotation, zoom));
  };

  const handleResetTransform = () => {
    if (isSubmitting || isExporting) return;
    setZoom(1);
    setRotation(0);
    setOffset({ x: 0, y: 0 });
  };

  const handleConfirm = async () => {
    if (!imgRef.current || !naturalSize.width || isSubmitting || isExporting) return;
    setIsExporting(true);
    setLocalError('');
    try {
      const croppedFile = await exportCroppedAvatarFile({
        imageElement: imgRef.current,
        originalFile: file,
        naturalWidth: naturalSize.width,
        naturalHeight: naturalSize.height,
        rotation,
        zoom,
        offset,
      });
      await onConfirm?.(croppedFile);
    } catch (err) {
      setLocalError(err?.message || 'Không thể xử lý ảnh. Vui lòng thử lại.');
    } finally {
      setIsExporting(false);
    }
  };

  if (!isOpen || !file) return null;

  const eff = getEffectiveSize(naturalSize.width, naturalSize.height, rotation);
  const baseScale = naturalSize.width && naturalSize.height
    ? Math.max(CROP_VIEW_SIZE / eff.width, CROP_VIEW_SIZE / eff.height)
    : 1;
  const renderScale = baseScale * zoom;
  const busy = isSubmitting || isExporting;
  const displayError = localError || error;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) {
          onCancel?.();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="avatar-crop-title"
        className="w-full max-w-md rounded-3xl bg-[#141720] border border-[#252b3b] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#212634]">
          <h3 id="avatar-crop-title" className="text-base font-extrabold text-white">
            Cắt xén & căn chỉnh ảnh đại diện
          </h3>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            aria-label="Đóng"
            className="p-1.5 rounded-xl text-gray-400 hover:text-white hover:bg-[#1e2330] transition-colors disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Crop Viewport */}
        <div className="px-6 pt-6 pb-4 space-y-5">
          <div className="flex flex-col items-center gap-3">
            <div
              ref={stageRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className={`relative rounded-2xl bg-[#0b0d12] overflow-hidden select-none touch-none border border-[#252b3b] ${
                isDragging ? 'cursor-grabbing' : 'cursor-grab'
              }`}
              style={{ width: CROP_VIEW_SIZE + 40, height: CROP_VIEW_SIZE + 40 }}
            >
              {/* Image Layer */}
              {imageUrl && (
                <img
                  ref={imgRef}
                  src={imageUrl}
                  alt="Xem trước cắt ảnh đại diện"
                  onLoad={handleImageLoad}
                  onError={() => setLocalError('Không đọc được tệp ảnh này. Vui lòng chọn ảnh JPG hoặc PNG hợp lệ.')}
                  draggable={false}
                  style={{
                    position: 'absolute',
                    left: '50%',
                    top: '50%',
                    width: naturalSize.width || 'auto',
                    height: naturalSize.height || 'auto',
                    maxWidth: 'none',
                    maxHeight: 'none',
                    opacity: naturalSize.width ? 1 : 0,
                    transform: `translate(-50%, -50%) translate(${offset.x}px, ${offset.y}px) scale(${renderScale}) rotate(${rotation}deg)`,
                    transformOrigin: 'center center',
                    willChange: 'transform',
                    pointerEvents: 'none',
                  }}
                />
              )}

              {/* Loading spinner while decoding image */}
              {!naturalSize.width && !localError && (
                <div className="absolute inset-0 flex items-center justify-center">
                  <Loader2 className="w-6 h-6 animate-spin text-[#2fd17b]" />
                </div>
              )}

              {/* Circular Mask Overlay */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#2fd17b] shadow-[0_0_0_9999px_rgba(11,13,18,0.68)]"
                style={{ width: CROP_VIEW_SIZE, height: CROP_VIEW_SIZE }}
              >
                {/* Subtle alignment grid shown while dragging */}
                {isDragging && (
                  <div className="absolute inset-0 rounded-full overflow-hidden">
                    <div className="absolute left-1/2 top-0 bottom-0 w-px -translate-x-1/2 bg-white/25" />
                    <div className="absolute top-1/2 left-0 right-0 h-px -translate-y-1/2 bg-white/25" />
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Controls */}
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => applyZoom(zoom - ZOOM_STEP)}
                disabled={busy || zoom <= MIN_ZOOM || !naturalSize.width}
                aria-label="Thu nhỏ"
                className="p-2 rounded-xl bg-[#1b202c] hover:bg-[#232939] border border-[#272e40] text-gray-200 transition-colors disabled:opacity-40"
              >
                <ZoomOut className="w-4 h-4" />
              </button>

              <input
                type="range"
                min={MIN_ZOOM}
                max={MAX_ZOOM}
                step={0.05}
                value={zoom}
                onChange={(e) => applyZoom(parseFloat(e.target.value))}
                disabled={busy || !naturalSize.width}
                aria-label="Tỉ lệ thu phóng"
                className="flex-1 accent-[#2fd17b] cursor-pointer disabled:opacity-50"
              />

              <button
                type="button"
                onClick={() => applyZoom(zoom + ZOOM_STEP)}
                disabled={busy || zoom >= MAX_ZOOM || !naturalSize.width}
                aria-label="Phóng to"
                className="p-2 rounded-xl bg-[#1b202c] hover:bg-[#232939] border border-[#272e40] text-gray-200 transition-colors disabled:opacity-40"
              >
                <ZoomIn className="w-4 h-4" />
              </button>

              <span className="w-11 text-right text-xs font-mono text-gray-300">
                {Math.round(zoom * 100)}%
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleRotate}
                disabled={busy || !naturalSize.width}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1b202c] hover:bg-[#232939] border border-[#272e40] text-xs font-semibold text-gray-200 transition-colors disabled:opacity-40"
              >
                <RotateCw className="w-3.5 h-3.5 text-[#2fd17b]" />
                <span>Xoay 90°</span>
              </button>
              <button
                type="button"
                onClick={handleResetTransform}
                disabled={busy || !naturalSize.width}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1b202c] hover:bg-[#232939] border border-[#272e40] text-xs font-semibold text-gray-300 transition-colors disabled:opacity-40"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Đặt lại</span>
              </button>
            </div>
          </div>

          {displayError && (
            <p
              role="alert"
              className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-300"
            >
              {displayError}
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 px-6 py-4 border-t border-[#212634] bg-[#11141c]">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="px-4 py-2 rounded-xl bg-[#1b202c] hover:bg-[#232939] border border-[#272e40] text-xs font-semibold text-gray-200 transition-colors disabled:opacity-50"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={busy || !naturalSize.width}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#2fd17b] hover:bg-[#28b86c] text-black text-xs font-extrabold transition-colors disabled:opacity-50"
          >
            {busy ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Đang lưu...</span>
              </>
            ) : (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Lưu ảnh đại diện</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
