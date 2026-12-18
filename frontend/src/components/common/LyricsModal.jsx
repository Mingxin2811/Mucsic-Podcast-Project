import React, { useEffect, useState } from 'react';
import { X, Mic, Clock, Play, Loader2, RefreshCw, AlertCircle } from 'lucide-react';
import { useAudioPlayer } from '../../contexts/AudioPlayerContext';
import { fetchTrackDetail, normalizeApiTrack } from '../../api/services/tracks';

function normalizeMultilineText(value) {
  return typeof value === 'string' ? value.replace(/\r\n?/g, '\n').trim() : '';
}

export const LyricsModal = () => {
  const { currentTrack, showLyricsModal, setShowLyricsModal, seek } = useAudioPlayer();
  const [detailTrack, setDetailTrack] = useState(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [retryKey, setRetryKey] = useState(0);

  const trackId = currentTrack?.id ?? null;

  useEffect(() => {
    if (!showLyricsModal || !trackId) return undefined;

    let active = true;
    setDetailTrack(null);
    setDetailError('');
    setIsLoadingDetail(true);

    (async () => {
      const result = await fetchTrackDetail(trackId);
      if (!active) return;

      if (result.ok && result.data) {
        setDetailTrack(normalizeApiTrack(result.data));
      } else {
        setDetailError(
          result.status === 404
            ? 'Tác phẩm không còn tồn tại hoặc đã bị gỡ.'
            : result.status === 0
              ? 'Không kết nối được máy chủ. Vui lòng thử lại.'
              : result.error?.message || 'Không thể tải lời bài hát.',
        );
      }
      setIsLoadingDetail(false);
    })();

    return () => {
      active = false;
    };
  }, [showLyricsModal, trackId, retryKey]);

  if (!showLyricsModal || !currentTrack) return null;

  const displayTrack = detailTrack ? { ...currentTrack, ...detailTrack } : currentTrack;
  const isPodcast = displayTrack.track_type === 'podcast';
  const lyricsText = normalizeMultilineText(displayTrack.lyrics);
  const descriptionText = normalizeMultilineText(displayTrack.description);
  const hasExistingContent = Boolean(isPodcast ? descriptionText : lyricsText);
  const showErrorState = Boolean(detailError) && !hasExistingContent;

  // Helper to parse podcast timestamps like [05:30]
  const renderPodcastNotes = (text) => {
    if (!text) return <p className="text-gray-500 italic">Chưa có thông tin show notes cho tập podcast này.</p>;

    const lines = text.split('\n');
    return lines.map((line, idx) => {
      if (!line.trim()) return <div key={idx} className="h-2" />;

      const match = line.match(/\[(\d{2}):(\d{2})\]/);
      if (match) {
        const minutes = parseInt(match[1], 10);
        const seconds = parseInt(match[2], 10);
        const totalSeconds = minutes * 60 + seconds;

        return (
          <div
            key={idx}
            onClick={() => seek(totalSeconds)}
            className="flex items-start gap-3 p-2 rounded-xl hover:bg-[#1f2535] cursor-pointer group transition-colors"
          >
            <span className="font-mono text-xs font-bold text-[#2fd17b] bg-[#142e22] px-2 py-0.5 rounded-lg border border-[#2fd17b]/30 flex-shrink-0 group-hover:scale-105 transition-transform flex items-center gap-1">
              <Play className="w-2.5 h-2.5 fill-current" /> {match[0]}
            </span>
            <span className="text-sm text-gray-200 group-hover:text-white leading-relaxed">
              {line.replace(match[0], '').trim()}
            </span>
          </div>
        );
      }
      return (
        <p key={idx} className="text-sm text-gray-300 py-1 leading-relaxed whitespace-pre-wrap break-words">
          {line}
        </p>
      );
    });
  };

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
              </div>
              <h3 className="font-extrabold text-white text-base mt-1 line-clamp-1">{displayTrack.title}</h3>
              <p className="text-xs text-gray-400 truncate">{displayTrack.artist_name}</p>
            </div>
          </div>

          <button
            onClick={() => setShowLyricsModal(false)}
            className="p-2 rounded-full hover:bg-[#252b3b] text-gray-400 hover:text-white transition-colors flex-shrink-0"
            aria-label="Đóng lời bài hát"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-4">
          {isLoadingDetail && !detailTrack ? (
            <div className="py-16 flex items-center justify-center gap-2 text-xs text-gray-400">
              <Loader2 className="w-4 h-4 animate-spin text-[#2fd17b]" />
              <span>Đang tải lời bài hát...</span>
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
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">
                    <Clock className="w-4 h-4 text-[#2fd17b]" />
                    <span>Nội dung & Dấu mốc thời gian (Bấm để nhảy tới đoạn)</span>
                  </div>
                  {renderPodcastNotes(descriptionText)}
                </div>
              ) : (
                <div className="text-center py-4 space-y-6">
                  {lyricsText ? (
                    lyricsText.split(/\n\s*\n/).map((stanza, sIdx) => (
                      <div key={sIdx} className="space-y-2">
                        {stanza.split('\n').map((line, lIdx) => (
                          line.trim() === '' ? (
                            <div key={lIdx} className="h-2" />
                          ) : (
                            <p
                              key={lIdx}
                              className="text-base sm:text-lg font-medium text-gray-300 hover:text-[#2fd17b] transition-colors leading-relaxed cursor-default whitespace-pre-wrap break-words"
                            >
                              {line}
                            </p>
                          )
                        ))}
                      </div>
                    ))
                  ) : (
                    <div className="py-12 text-gray-500 italic space-y-2">
                      <Mic className="w-8 h-8 mx-auto text-gray-600" />
                      <p>Lời bài hát đang được cập nhật...</p>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-[#10121a] border-t border-[#1f2433] flex justify-between items-center text-xs text-gray-500">
          <span>SOUNDWAVE Karaoke & Podcast Lyrics Sync</span>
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
