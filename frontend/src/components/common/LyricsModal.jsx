import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X, Mic, FileText, Play, Loader2, RefreshCw, AlertCircle } from 'lucide-react';
import { useAudioPlayer } from '../../contexts/AudioPlayerContext';
import { fetchTrackDetail, normalizeApiTrack } from '../../api/services/tracks';
import {
  normalizePlainText,
  parseSyncedLyrics,
  findActiveLyricIndex,
  parseShowNotesSegments,
} from '../../utils/lyricsParser';

export const LyricsModal = () => {
  const { currentTrack, currentTime, showLyricsModal, setShowLyricsModal, seek } = useAudioPlayer();
  const [detailTrack, setDetailTrack] = useState(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [detailErrorStatus, setDetailErrorStatus] = useState(null);
  const [retryKey, setRetryKey] = useState(0);
  const activeLyricRef = useRef(null);

  const trackId = currentTrack?.id ?? null;

  useEffect(() => {
    if (!showLyricsModal || !trackId) {
      setDetailTrack(null);
      setDetailError('');
      setDetailErrorStatus(null);
      setIsLoadingDetail(false);
      return undefined;
    }

    let active = true;
    const controller = new AbortController();
    setDetailTrack(null);
    setDetailError('');
    setDetailErrorStatus(null);
    setIsLoadingDetail(true);

    const validId = Number.isInteger(trackId) && trackId > 0;
    if (!validId) {
      setDetailError('Mã tác phẩm không hợp lệ.');
      setDetailErrorStatus(400);
      setIsLoadingDetail(false);
      return () => {
        active = false;
        controller.abort();
      };
    }

    (async () => {
      const result = await fetchTrackDetail(trackId, { signal: controller.signal });
      if (!active || controller.signal.aborted) return;

      if (result.ok && result.data) {
        const normalized = normalizeApiTrack(result.data);
        if (normalized?.id === trackId) {
          setDetailTrack(normalized);
        } else {
          setDetailError('Dữ liệu tác phẩm không khớp.');
          setDetailErrorStatus(500);
        }
      } else {
        setDetailErrorStatus(result.status ?? null);
        setDetailError(
          result.status === 404
            ? 'Tác phẩm không còn tồn tại hoặc đã bị gỡ.'
            : result.status === 0
              ? 'Không kết nối được máy chủ. Vui lòng thử lại.'
              : result.error?.message || 'Không thể tải nội dung tác phẩm.',
        );
      }
      setIsLoadingDetail(false);
    })();

    return () => {
      active = false;
      controller.abort();
    };
  }, [showLyricsModal, trackId, retryKey]);

  // Guard against stale detail state during the render right after trackId changes
  const activeDetail = detailTrack && detailTrack.id === trackId ? detailTrack : null;
  const displayTrack = activeDetail ? { ...currentTrack, ...activeDetail } : currentTrack;
  const isPodcast = displayTrack?.track_type === 'podcast';
  const lyricsText = useMemo(() => normalizePlainText(displayTrack?.lyrics), [displayTrack?.lyrics]);
  const descriptionText = useMemo(() => normalizePlainText(displayTrack?.description), [displayTrack?.description]);
  const parsedLyrics = useMemo(
    () => (isPodcast ? { hasSynced: false, lines: [] } : parseSyncedLyrics(lyricsText)),
    [isPodcast, lyricsText],
  );
  const parsedShowNotes = useMemo(
    () => (isPodcast ? parseShowNotesSegments(descriptionText) : { hasTimestamps: false, lines: [] }),
    [isPodcast, descriptionText],
  );
  const activeLyricIndex = useMemo(
    () => (showLyricsModal && parsedLyrics.hasSynced ? findActiveLyricIndex(parsedLyrics.lines, currentTime) : -1),
    [showLyricsModal, parsedLyrics, currentTime],
  );

  useEffect(() => {
    if (activeLyricIndex < 0 || !activeLyricRef.current) return;
    activeLyricRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [activeLyricIndex]);

  if (!showLyricsModal || !currentTrack) return null;

  const hasExistingContent = Boolean(isPodcast ? descriptionText : lyricsText);
  const showErrorState = Boolean(detailError) && (detailErrorStatus === 404 || !hasExistingContent);

  return (
    <div onClick={(event) => event.target === event.currentTarget && setShowLyricsModal(false)} className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 animate-in fade-in">
      <div className="bg-[#141720] border border-[#262c3d] rounded-3xl max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="p-6 border-b border-[#212635] flex items-center justify-between bg-[#181c26]">
          <div className="flex items-center gap-4 min-w-0">
            <img
              src={displayTrack.cover_image_path}
              alt={displayTrack.title}
              className="w-14 h-14 rounded-2xl object-cover border border-[#2b3345] shadow-md flex-shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#2fd17b] bg-[#142e22] px-2 py-0.5 rounded-full border border-[#2fd17b]/30">
                  {isPodcast ? 'PODCAST SHOW NOTES' : 'LỜI BÀI HÁT'}
                </span>
                {(isPodcast ? parsedShowNotes.hasTimestamps : parsedLyrics.hasSynced) && (
                  <span className="text-[10px] font-semibold text-purple-300 bg-purple-950/70 px-2 py-0.5 rounded-full border border-purple-500/30">
                    {isPodcast ? 'Mốc thời gian' : 'Đồng bộ'}
                  </span>
                )}
              </div>
              <h3 className="font-extrabold text-white text-base mt-1 line-clamp-1">{displayTrack.title}</h3>
              <p className="text-xs text-gray-400 truncate">{displayTrack.artist_name}</p>
            </div>
          </div>

          <button
            onClick={() => setShowLyricsModal(false)}
            className="p-2 rounded-full hover:bg-[#252b3b] text-gray-400 hover:text-white transition-colors flex-shrink-0"
            aria-label={isPodcast ? 'Đóng show notes' : 'Đóng lời bài hát'}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-4">
          {isLoadingDetail && !activeDetail ? (
            <div className="py-16 flex items-center justify-center gap-2 text-xs text-gray-400">
              <Loader2 className="w-4 h-4 animate-spin text-[#2fd17b]" />
              <span>{isPodcast ? 'Đang tải show notes...' : 'Đang tải lời bài hát...'}</span>
            </div>
          ) : showErrorState ? (
            <div className="py-12 text-center space-y-3">
              <AlertCircle className="w-8 h-8 mx-auto text-rose-400" />
              <p className="text-sm text-rose-200">{detailError}</p>
              <button
                type="button"
                onClick={() => setRetryKey((key) => key + 1)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#242938] hover:bg-[#30384a] text-xs text-white"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Thử lại
              </button>
            </div>
          ) : (
            <>
              {detailError && hasExistingContent && (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-950/40 px-3.5 py-2.5 text-xs text-amber-200">
                  <span>Không thể tải bản mới nhất: {detailError}</span>
                  <button
                    type="button"
                    onClick={() => setRetryKey((key) => key + 1)}
                    className="inline-flex items-center gap-1 font-semibold text-amber-100 hover:text-white flex-shrink-0"
                  >
                    <RefreshCw className="w-3 h-3" /> Thử lại
                  </button>
                </div>
              )}

              {isPodcast ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">
                    <FileText className="w-4 h-4 text-[#2fd17b]" />
                    <span>{parsedShowNotes.hasTimestamps ? 'Tóm tắt & Mốc thời gian (Show Notes)' : 'Tóm tắt & Ghi chú (Show Notes)'}</span>
                  </div>
                  {parsedShowNotes.hasTimestamps ? (
                    <div className="space-y-2.5">
                      {parsedShowNotes.lines.map((line) => {
                        if (line.segments.length === 0) {
                          return <div key={line.key} className="h-2" />;
                        }
                        const hasLineTimestamp = line.segments.some((seg) => seg.type === 'timestamp');
                        return (
                          <div
                            key={line.key}
                            className={`text-sm text-gray-200 leading-relaxed break-words ${hasLineTimestamp ? 'flex flex-wrap items-center gap-x-2 gap-y-1' : 'whitespace-pre-wrap'}`}
                          >
                            {line.segments.map((seg, segIdx) => {
                              if (seg.type === 'timestamp') {
                                return (
                                  <button
                                    key={`${line.key}-ts-${segIdx}`}
                                    type="button"
                                    onClick={() => seek(seg.seconds)}
                                    aria-label={`Tua đến mốc ${seg.label}`}
                                    className="inline-flex items-center gap-1 font-mono text-xs font-bold text-purple-300 bg-purple-950/90 hover:bg-purple-900 px-2 py-0.5 rounded-lg border border-purple-500/40 transition-colors cursor-pointer flex-shrink-0"
                                  >
                                    <Play className="w-2.5 h-2.5 fill-current" />
                                    <span>{seg.label}</span>
                                  </button>
                                );
                              }
                              return (
                                <span key={`${line.key}-txt-${segIdx}`} className="whitespace-pre-wrap">
                                  {seg.value}
                                </span>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  ) : descriptionText ? (
                    <div className="text-sm text-gray-200 leading-relaxed whitespace-pre-wrap break-words">
                      {descriptionText}
                    </div>
                  ) : (
                    <div className="py-12 text-center text-gray-500 text-xs italic space-y-2">
                      <Mic className="w-8 h-8 mx-auto text-gray-600" />
                      <p>Chưa có thông tin show notes cho tập podcast này.</p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="py-2">
                  {parsedLyrics.hasSynced ? (
                    <div className="space-y-2">
                      {parsedLyrics.lines.map((line, index) => {
                        const isActive = index === activeLyricIndex;
                        const isPast = activeLyricIndex >= 0 && index < activeLyricIndex;
                        return (
                          <button
                            key={line.key}
                            ref={isActive ? activeLyricRef : null}
                            type="button"
                            onClick={() => seek(line.time)}
                            aria-label={`Tua đến ${line.label}: ${line.text || 'nhạc dạo'}`}
                            className={`w-full text-left flex items-start gap-3 px-3 py-2 rounded-xl transition-colors cursor-pointer
                              ${isActive
                                ? 'bg-[#142e22] border border-[#2fd17b]/40 text-[#2fd17b]'
                                : isPast
                                  ? 'text-gray-400 hover:bg-[#1a1f2c] hover:text-gray-200 border border-transparent'
                                  : 'text-gray-200 hover:bg-[#1a1f2c] hover:text-white border border-transparent'}`}
                          >
                            <span className={`font-mono text-[11px] pt-1 flex-shrink-0 ${isActive ? 'text-[#2fd17b] font-bold' : 'text-gray-500'}`}>
                              {line.label}
                            </span>
                            <span className={`text-base leading-relaxed break-words ${isActive ? 'font-bold' : 'font-medium'}`}>
                              {line.text || '♪'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : lyricsText ? (
                    <div className="text-base sm:text-lg font-medium text-gray-200 leading-relaxed whitespace-pre-wrap break-words text-center">
                      {lyricsText}
                    </div>
                  ) : (
                    <div className="py-12 text-center text-gray-500 text-xs italic space-y-2">
                      <Mic className="w-8 h-8 mx-auto text-gray-600" />
                      <p>Lời bài hát chưa được cập nhật cho tác phẩm này.</p>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-[#10121a] border-t border-[#1f2433] flex justify-between items-center text-xs text-gray-500">
          <span>SOUNDWAVE Lyrics & Show Notes</span>
          <button
            onClick={() => setShowLyricsModal(false)}
            className="px-4 py-1.5 rounded-xl bg-[#1e2330] hover:bg-[#282e3f] text-gray-200 font-semibold transition-colors"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};
