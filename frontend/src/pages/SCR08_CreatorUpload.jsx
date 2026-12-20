import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Upload,
  Music,
  Mic,
  Image as ImageIcon,
  FileAudio,
  CheckCircle2,
  ArrowLeft,
  AlertCircle,
  Loader2,
  X,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { ROUTES } from '../router/routes';
import {
  DEFAULT_COVER_PATH,
  fetchGenres,
  fetchMyUploads,
  uploadTrack,
} from '../api/services/tracks';

const MAX_AUDIO_BYTES = 30 * 1024 * 1024; // 30 MiB
const MAX_COVER_BYTES = 5 * 1024 * 1024; // 5 MiB
const HTML_TAG_PATTERN = /<!--[\s\S]*?-->|<\/?[a-zA-Z][a-zA-Z0-9-]*(?:\s[^<>]*)?\/?>/;

function codePointLength(value) {
  return Array.from(value).length;
}

function createEmptyTimestampRow(id) {
  return { id, mm: '', ss: '', text: '' };
}

function serializeTimestampRows(rows) {
  const lines = [];
  for (const row of rows) {
    const mm = row.mm.trim();
    const ss = row.ss.trim();
    const text = row.text.trim();
    if (!mm && !ss && !text) continue;
    if (mm && ss) {
      const paddedMm = mm.padStart(2, '0');
      const paddedSs = ss.padStart(2, '0');
      lines.push(text ? `[${paddedMm}:${paddedSs}]: ${text}` : `[${paddedMm}:${paddedSs}]:`);
    } else if (text) {
      lines.push(text);
    }
  }
  return lines.join('\n');
}

function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
}

function validateAudioFile(file) {
  if (!file) return 'Vui lòng chọn file âm thanh MP3.';
  const lowerName = (file.name || '').toLowerCase();
  const mime = (file.type || '').toLowerCase();
  const validExt = lowerName.endsWith('.mp3');
  const validMime = !mime || mime === 'audio/mpeg' || mime === 'audio/mp3';
  if (!validExt || !validMime) {
    return 'File âm thanh phải đúng định dạng .mp3 (audio/mpeg).';
  }
  if (file.size === 0) {
    return 'File âm thanh đang rỗng (0 byte).';
  }
  if (file.size > MAX_AUDIO_BYTES) {
    return 'File âm thanh vượt quá giới hạn tối đa 30 MiB.';
  }
  return '';
}

function validateCoverFile(file) {
  if (!file) return '';
  const lowerName = (file.name || '').toLowerCase();
  const mime = (file.type || '').toLowerCase();
  const validExt = lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg') || lowerName.endsWith('.png');
  const validMime = !mime || mime === 'image/jpeg' || mime === 'image/png';
  if (!validExt || !validMime) {
    return 'Ảnh bìa phải đúng định dạng JPG hoặc PNG.';
  }
  if (file.size === 0) {
    return 'File ảnh bìa đang rỗng (0 byte).';
  }
  if (file.size > MAX_COVER_BYTES) {
    return 'Ảnh bìa vượt quá giới hạn tối đa 5 MiB.';
  }
  return '';
}

function mapServerFieldErrors(fields = []) {
  const mapped = {};
  for (const item of fields) {
    const rawField = item?.field || '';
    const key = rawField.startsWith('body.') ? rawField.slice(5) : rawField;
    if (key && item?.reason && !mapped[key]) {
      mapped[key] = item.reason;
    }
  }
  return mapped;
}

function findMatchingUploadedTrack(items, { title, artistName, trackType, genreId, submittedAt }) {
  if (!Array.isArray(items)) return null;
  const minCreatedAt = submittedAt - 10 * 60 * 1000;
  return (
    items.find((item) => {
      const sameTitle = (item.title || '').trim() === title;
      const sameArtist = (item.artistName || '').trim() === artistName;
      const sameType = item.trackType === trackType;
      const sameGenre = Number(item.genre?.id) === Number(genreId);
      const createdMs = item.createdAt ? Date.parse(item.createdAt) : NaN;
      const isRecent = Number.isNaN(createdMs) || createdMs >= minCreatedAt;
      return sameTitle && sameArtist && sameType && sameGenre && isRecent;
    }) || null
  );
}

export const SCR08_CreatorUpload = () => {
  const navigate = useNavigate();
  const { currentUser, authorizedFetch, showToast } = useAuth();

  const [genres, setGenres] = useState([]);
  const [isGenresLoading, setIsGenresLoading] = useState(true);
  const [genresError, setGenresError] = useState('');

  const [trackType, setTrackType] = useState('music'); // 'music' | 'podcast'
  const [title, setTitle] = useState('');
  const [artistName, setArtistName] = useState(
    currentUser?.channelName || currentUser?.channel_name || currentUser?.username || '',
  );
  const [genreId, setGenreId] = useState('');
  const [lyrics, setLyrics] = useState('');
  const [timestampRows, setTimestampRows] = useState(() => [createEmptyTimestampRow(1)]);
  const description = serializeTimestampRows(timestampRows);

  const [audioFile, setAudioFile] = useState(null);
  const [coverFile, setCoverFile] = useState(null);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState('');
  const [isAudioDragging, setIsAudioDragging] = useState(false);
  const [isCoverDragging, setIsCoverDragging] = useState(false);

  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [uncertainWarning, setUncertainWarning] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [isReconciling, setIsReconciling] = useState(false);

  const audioInputRef = useRef(null);
  const coverInputRef = useRef(null);
  const uploadInFlightRef = useRef(false);
  const nextTimestampRowIdRef = useRef(2);
  const timestampRefs = useRef({});

  const focusTimestampField = (rowId, field) => {
    window.requestAnimationFrame(() => {
      timestampRefs.current[rowId]?.[field]?.focus();
    });
  };

  const updateTimestampRow = (rowId, patch) => {
    setTimestampRows((prev) => prev.map((row) => (row.id === rowId ? { ...row, ...patch } : row)));
    clearFieldError('description');
  };

  const addTimestampRowAfter = (rowId) => {
    const newId = nextTimestampRowIdRef.current++;
    setTimestampRows((prev) => {
      const index = prev.findIndex((row) => row.id === rowId);
      const next = [...prev];
      next.splice(index >= 0 ? index + 1 : next.length, 0, createEmptyTimestampRow(newId));
      return next;
    });
    clearFieldError('description');
    focusTimestampField(newId, 'mm');
  };

  const removeTimestampRow = (rowId) => {
    setTimestampRows((prev) => {
      if (prev.length <= 1) return [createEmptyTimestampRow(prev[0]?.id ?? 1)];
      const filtered = prev.filter((row) => row.id !== rowId);
      delete timestampRefs.current[rowId];
      return filtered;
    });
    clearFieldError('description');
  };

  const handleTimestampMinuteChange = (rowId, rawValue) => {
    // Support pasting/typing "00:05" or "0005" directly into MM
    const colonMatch = rawValue.match(/^(\d{1,3}):(\d{0,2})$/);
    if (colonMatch) {
      const [, mmRaw, ssRaw] = colonMatch;
      updateTimestampRow(rowId, { mm: mmRaw, ss: ssRaw });
      if (ssRaw.length === 2) {
        focusTimestampField(rowId, 'text');
      } else {
        focusTimestampField(rowId, 'ss');
      }
      return;
    }

    const digits = rawValue.replace(/\D/g, '');
    if (digits.length > 3) {
      const mmVal = digits.slice(0, 2);
      const ssVal = digits.slice(2, 4);
      updateTimestampRow(rowId, { mm: mmVal, ss: ssVal });
      if (ssVal.length === 2) {
        focusTimestampField(rowId, 'text');
      } else {
        focusTimestampField(rowId, 'ss');
      }
      return;
    }

    updateTimestampRow(rowId, { mm: digits });
    if (digits.length === 2) {
      focusTimestampField(rowId, 'ss');
    }
  };

  const handleTimestampSecondChange = (rowId, rawValue) => {
    const digits = rawValue.replace(/\D/g, '').slice(0, 2);
    updateTimestampRow(rowId, { ss: digits });
    if (digits.length === 2) {
      focusTimestampField(rowId, 'text');
    }
  };

  const isApprovedCreatorOrAdmin =
    Boolean(currentUser) &&
    (currentUser.role === 'admin' ||
      (currentUser.role === 'creator' &&
        (!currentUser.creatorStatus || currentUser.creatorStatus === 'approved')));

  const loadGenres = async () => {
    setIsGenresLoading(true);
    setGenresError('');
    const result = await fetchGenres();
    if (result.ok && Array.isArray(result.data)) {
      setGenres(result.data);
      setGenreId((prev) => {
        if (prev && result.data.some((g) => String(g.id) === String(prev))) {
          return prev;
        }
        return result.data.length > 0 ? String(result.data[0].id) : '';
      });
    } else {
      setGenresError(
        result.error?.message || 'Không thể tải danh sách thể loại từ máy chủ. Vui lòng thử lại.',
      );
    }
    setIsGenresLoading(false);
  };

  useEffect(() => {
    if (isApprovedCreatorOrAdmin) {
      loadGenres();
    }
  }, [isApprovedCreatorOrAdmin]);

  useEffect(() => {
    if (currentUser && !artistName) {
      setArtistName(currentUser.channelName || currentUser.channel_name || currentUser.username || '');
    }
  }, [currentUser]);

  useEffect(() => {
    return () => {
      if (coverPreviewUrl) {
        URL.revokeObjectURL(coverPreviewUrl);
      }
    };
  }, [coverPreviewUrl]);

  // Guard: Only approved creator or admin
  if (!isApprovedCreatorOrAdmin) {
    return (
      <div className="py-20 text-center space-y-4 max-w-md mx-auto">
        <AlertCircle className="w-16 h-16 text-yellow-500 mx-auto" />
        <h2 className="text-xl font-bold text-white">Quyền Truy Cập Bị Giới Hạn</h2>
        <p className="text-xs text-gray-400">
          Chỉ các tài khoản Nhà sáng tạo (Creator) đã được phê duyệt hoặc Admin mới có quyền tải lên tác phẩm.
        </p>
        <button
          onClick={() => navigate(ROUTES.PROFILE)}
          className="px-6 py-2.5 rounded-xl bg-[#2fd17b] text-black font-extrabold text-xs shadow-brand-glow"
        >
          Đến Trang Cá Nhân
        </button>
      </div>
    );
  }

  const clearFieldError = (key) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleSelectAudioFile = (file) => {
    if (!file) return;
    setSubmitError('');
    setUncertainWarning('');
    const err = validateAudioFile(file);
    if (err) {
      setAudioFile(null);
      setFieldErrors((prev) => ({ ...prev, audioFile: err }));
      return;
    }
    setAudioFile(file);
    clearFieldError('audioFile');
  };

  const handleRemoveAudioFile = (e) => {
    e.stopPropagation();
    setAudioFile(null);
    if (audioInputRef.current) {
      audioInputRef.current.value = '';
    }
    clearFieldError('audioFile');
  };

  const handleSelectCoverFile = (file) => {
    if (!file) return;
    setSubmitError('');
    setUncertainWarning('');
    const err = validateCoverFile(file);
    if (err) {
      setCoverFile(null);
      if (coverPreviewUrl) {
        URL.revokeObjectURL(coverPreviewUrl);
        setCoverPreviewUrl('');
      }
      setFieldErrors((prev) => ({ ...prev, coverImage: err }));
      return;
    }
    if (coverPreviewUrl) {
      URL.revokeObjectURL(coverPreviewUrl);
    }
    setCoverFile(file);
    setCoverPreviewUrl(URL.createObjectURL(file));
    clearFieldError('coverImage');
  };

  const handleClearCoverFile = (e) => {
    e.stopPropagation();
    setCoverFile(null);
    if (coverPreviewUrl) {
      URL.revokeObjectURL(coverPreviewUrl);
      setCoverPreviewUrl('');
    }
    if (coverInputRef.current) {
      coverInputRef.current.value = '';
    }
    clearFieldError('coverImage');
  };

  const validateForm = () => {
    const errors = {};
    const audioErr = validateAudioFile(audioFile);
    if (audioErr) errors.audioFile = audioErr;

    const coverErr = validateCoverFile(coverFile);
    if (coverErr) errors.coverImage = coverErr;

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      errors.title = 'Tiêu đề tác phẩm là bắt buộc.';
    } else if (trimmedTitle.includes('\0')) {
      errors.title = 'Tiêu đề tác phẩm chứa ký tự không được hỗ trợ.';
    } else if (codePointLength(trimmedTitle) > 150) {
      errors.title = 'Tiêu đề tác phẩm tối đa 150 ký tự.';
    }

    const trimmedArtist = artistName.trim();
    if (!trimmedArtist) {
      errors.artistName = 'Tên nghệ sĩ hoặc host là bắt buộc.';
    } else if (trimmedArtist.includes('\0')) {
      errors.artistName = 'Tên nghệ sĩ hoặc host chứa ký tự không được hỗ trợ.';
    } else if (codePointLength(trimmedArtist) > 100) {
      errors.artistName = 'Tên nghệ sĩ hoặc host tối đa 100 ký tự.';
    }

    const numericGenreId = Number(genreId);
    if (!genreId || !Number.isInteger(numericGenreId) || numericGenreId <= 0) {
      errors.genreId = 'Vui lòng chọn thể loại hợp lệ.';
    }

    if (trackType !== 'music' && trackType !== 'podcast') {
      errors.trackType = 'Loại tác phẩm phải là music hoặc podcast.';
    }

    if (trackType === 'music') {
      const trimmedLyrics = lyrics.trim();
      if (trimmedLyrics.includes('\0')) {
        errors.lyrics = 'Lời bài hát chứa ký tự không được hỗ trợ.';
      } else if (codePointLength(trimmedLyrics) > 20000) {
        errors.lyrics = 'Lời bài hát tối đa 20.000 ký tự.';
      } else if (HTML_TAG_PATTERN.test(trimmedLyrics)) {
        errors.lyrics = 'Lời bài hát không được chứa thẻ HTML.';
      }
    } else {
      const invalidIncomplete = timestampRows.some((row) => {
        const hasMm = Boolean(row.mm.trim());
        const hasSs = Boolean(row.ss.trim());
        return hasMm !== hasSs;
      });
      const invalidSeconds = timestampRows.some((row) => {
        const ssRaw = row.ss.trim();
        if (!ssRaw) return false;
        const ssNum = Number.parseInt(ssRaw, 10);
        return !Number.isInteger(ssNum) || ssNum < 0 || ssNum > 59;
      });
      const trimmedDesc = description.trim();
      if (invalidIncomplete) {
        errors.description = 'Vui lòng nhập đầy đủ phút và giây (MM:SS) cho mỗi mốc thời gian.';
      } else if (invalidSeconds) {
        errors.description = 'Số giây (SS) trong mốc thời gian phải từ 00 đến 59.';
      } else if (trimmedDesc.includes('\0')) {
        errors.description = 'Mô tả tác phẩm chứa ký tự không được hỗ trợ.';
      } else if (codePointLength(trimmedDesc) > 20000) {
        errors.description = 'Mô tả tác phẩm tối đa 20.000 ký tự.';
      } else if (HTML_TAG_PATTERN.test(trimmedDesc)) {
        errors.description = 'Mô tả tác phẩm không được chứa thẻ HTML.';
      }
    }

    return errors;
  };

  const reconcileUncertainUpload = async (submittedMeta) => {
    setIsReconciling(true);
    try {
      const checkResult = await fetchMyUploads(authorizedFetch, {
        type: submittedMeta.trackType,
        page: 1,
        limit: 20,
      });

      if (checkResult.ok && Array.isArray(checkResult.data)) {
        const matched = findMatchingUploadedTrack(checkResult.data, submittedMeta);
        if (matched) {
          showToast(
            'Đã đối chiếu danh sách tải lên: tác phẩm của bạn đã được ghi nhận trên hệ thống.',
            'success',
          );
          navigate(ROUTES.CREATOR_STUDIO, { state: { uploadedTrack: matched } });
          return;
        }
        setSubmitError(
          'Kết nối bị gián đoạn khi tải lên. Đã đối chiếu GET /api/tracks/my-uploads và chưa thấy tác phẩm mới, bạn có thể thử gửi lại.',
        );
        return;
      }

      if (checkResult.status === 401) {
        return;
      }

      setUncertainWarning(
        'Kết quả tải lên chưa rõ và chưa thể đối chiếu danh sách tác phẩm của bạn. Vui lòng kiểm tra Creator Studio trước khi gửi lại để tránh trùng lặp.',
      );
    } finally {
      setIsReconciling(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (uploadInFlightRef.current || isUploading) return;

    setSubmitError('');
    setUncertainWarning('');

    const validationErrors = validateForm();
    if (Object.keys(validationErrors).length > 0) {
      setFieldErrors(validationErrors);
      showToast('Vui lòng kiểm tra lại các thông tin chưa hợp lệ.', 'error');
      return;
    }

    setFieldErrors({});
    uploadInFlightRef.current = true;
    setIsUploading(true);

    const trimmedTitle = title.trim();
    const trimmedArtist = artistName.trim();
    const submittedAt = Date.now();

    const formData = new FormData();
    formData.append('audioFile', audioFile);
    if (coverFile) {
      formData.append('coverImage', coverFile);
    }
    formData.append('title', trimmedTitle);
    formData.append('artistName', trimmedArtist);
    formData.append('genreId', String(genreId));
    formData.append('trackType', trackType);

    if (trackType === 'music') {
      const trimmedLyrics = lyrics.trim();
      if (trimmedLyrics) {
        formData.append('lyrics', trimmedLyrics);
      }
    } else {
      const trimmedDesc = description.trim();
      if (trimmedDesc) {
        formData.append('description', trimmedDesc);
      }
    }

    try {
      const result = await uploadTrack(authorizedFetch, formData);

      if (result.status === 201 && result.ok && result.data) {
        showToast(result.message || 'Tải lên tác phẩm thành công!', 'success');
        navigate(ROUTES.CREATOR_STUDIO, { state: { uploadedTrack: result.data } });
        return;
      }

      if (result.status === 401) {
        return;
      }

      if (result.status === 400) {
        const mapped = mapServerFieldErrors(result.error?.details?.fields);
        setFieldErrors(mapped);
        setSubmitError(result.error?.message || 'Dữ liệu hoặc file tải lên không hợp lệ.');
        return;
      }

      if (result.status === 413) {
        setSubmitError(result.error?.message || 'Dung lượng file vượt quá giới hạn cho phép.');
        return;
      }

      if (result.status === 415) {
        setSubmitError(result.error?.message || 'Định dạng yêu cầu không được hỗ trợ.');
        return;
      }

      if (result.status === 403) {
        setSubmitError(
          result.error?.message || 'Bạn không có quyền tải lên tác phẩm hoặc phiên bảo mật CSRF không hợp lệ.',
        );
        return;
      }

      if (result.status === 503) {
        setSubmitError(
          result.error?.message || 'Dịch vụ xử lý media hoặc cơ sở dữ liệu đang tạm bận. Vui lòng thử lại sau.',
        );
        return;
      }

      // Uncertain outcome (network drop, timeout, 500/502/504, etc.): reconcile via GET /api/tracks/my-uploads
      await reconcileUncertainUpload({
        title: trimmedTitle,
        artistName: trimmedArtist,
        trackType,
        genreId,
        submittedAt,
      });
    } finally {
      uploadInFlightRef.current = false;
      setIsUploading(false);
    }
  };

  return (
    <div className="space-y-6 pb-16 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between pb-4 border-b border-[#212635]">
        <div>
          <button
            type="button"
            disabled={isUploading}
            onClick={() => navigate(ROUTES.CREATOR_STUDIO)}
            className="flex items-center gap-1.5 text-xs text-gray-400 hover:text-white disabled:opacity-50 transition-colors mb-2"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Quay lại Creator Studio</span>
          </button>
          <h1 className="text-2xl font-extrabold text-white tracking-tight flex items-center gap-2">
            <Upload className="w-6 h-6 text-[#2fd17b]" />
            <span>Tải Lên Tác Phẩm Mới (SCR08 - Creator Upload)</span>
          </h1>
          <p className="text-xs text-gray-400 mt-0.5">
            Kênh:{' '}
            <strong className="text-white">
              {currentUser.channelName || currentUser.channel_name || currentUser.username}
            </strong>
          </p>
        </div>
      </div>

      {/* Genres Error Banner */}
      {(genresError || (!isGenresLoading && genres.length === 0)) && (
        <div className="p-4 rounded-2xl bg-rose-950/50 border border-rose-500/40 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 text-xs text-rose-200">
            <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0" />
            <span>{genresError || 'Chưa có thể loại trong cơ sở dữ liệu. Hãy áp dụng migration mới nhất rồi tải lại.'}</span>
          </div>
          <button
            type="button"
            onClick={loadGenres}
            className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 text-xs font-bold flex items-center gap-1.5 flex-shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Thử lại</span>
          </button>
        </div>
      )}

      {/* Submit Error Banner */}
      {submitError && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-rose-950/60 border border-rose-500/40 flex items-start gap-3 text-xs text-rose-200"
        >
          <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
          <span>{submitError}</span>
        </div>
      )}

      {/* Uncertain Outcome Warning Banner */}
      {uncertainWarning && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-amber-950/60 border border-amber-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-200"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
            <span>{uncertainWarning}</span>
          </div>
          <button
            type="button"
            onClick={() => navigate(ROUTES.CREATOR_STUDIO)}
            className="px-3.5 py-2 rounded-lg bg-amber-500 text-black font-bold text-xs flex-shrink-0"
          >
            Kiểm tra Creator Studio
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-6">
        {/* Track Type Selector */}
        <div className="p-4 rounded-2xl bg-[#141720] border border-[#212634] space-y-2">
          <label className="block text-xs font-bold text-gray-300 uppercase tracking-wider">
            1. Định dạng tác phẩm
          </label>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={isUploading}
              onClick={() => {
                setTrackType('music');
                clearFieldError('trackType');
              }}
              className={`flex items-center justify-center gap-3 p-3.5 rounded-xl border text-xs font-bold transition-all disabled:opacity-60
                ${
                  trackType === 'music'
                    ? 'bg-[#152e22] border-[#2fd17b] text-[#2fd17b] shadow-sm'
                    : 'bg-[#1a1e28] border-[#262c3b] text-gray-400 hover:text-white'
                }`}
            >
              <Music className="w-5 h-5" />
              <span>Bài hát / Ca khúc (Music)</span>
            </button>

            <button
              type="button"
              disabled={isUploading}
              onClick={() => {
                setTrackType('podcast');
                clearFieldError('trackType');
                clearFieldError('lyrics');
              }}
              className={`flex items-center justify-center gap-3 p-3.5 rounded-xl border text-xs font-bold transition-all disabled:opacity-60
                ${
                  trackType === 'podcast'
                    ? 'bg-purple-950/60 border-purple-500 text-purple-300 shadow-sm'
                    : 'bg-[#1a1e28] border-[#262c3b] text-gray-400 hover:text-white'
                }`}
            >
              <Mic className="w-5 h-5" />
              <span>Tập Podcast / Talkshow</span>
            </button>
          </div>
          {fieldErrors.trackType && (
            <p className="text-[11px] text-rose-400 pt-1">{fieldErrors.trackType}</p>
          )}
        </div>

        {/* File Dropzones: Audio & Cover */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Audio Dropzone */}
          <div className="space-y-1.5">
            <div
              role="button"
              tabIndex={0}
              onClick={() => !isUploading && audioInputRef.current?.click()}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && !isUploading) {
                  e.preventDefault();
                  audioInputRef.current?.click();
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                if (!isUploading) setIsAudioDragging(true);
              }}
              onDragLeave={() => setIsAudioDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsAudioDragging(false);
                if (isUploading) return;
                const file = e.dataTransfer?.files?.[0];
                if (file) handleSelectAudioFile(file);
              }}
              className={`p-6 rounded-2xl bg-[#141720] border-2 border-dashed flex flex-col items-center justify-center text-center cursor-pointer transition-colors group min-h-[168px]
                ${
                  isAudioDragging
                    ? 'border-[#2fd17b] bg-[#152e22]/40'
                    : fieldErrors.audioFile
                      ? 'border-rose-500/70'
                      : 'border-[#293043] hover:border-[#2fd17b]/60'
                }`}
            >
              <input
                ref={audioInputRef}
                type="file"
                accept=".mp3,audio/mpeg"
                disabled={isUploading}
                onChange={(e) => handleSelectAudioFile(e.target.files?.[0])}
                className="hidden"
                data-testid="audio-file-input"
              />
              <div className="w-12 h-12 rounded-full bg-[#1e2330] flex items-center justify-center text-[#2fd17b] mb-3 group-hover:scale-110 transition-transform">
                <FileAudio className="w-6 h-6" />
              </div>
              <p className="text-xs font-bold text-white break-all">
                {audioFile ? audioFile.name : 'Kéo thả hoặc nhấp chọn file Audio .MP3 *'}
              </p>
              <p className="text-[11px] text-gray-400 mt-1">
                {audioFile
                  ? `Dung lượng: ${formatFileSize(audioFile.size)}`
                  : 'Định dạng MP3, tối đa 30 MiB'}
              </p>
              {audioFile && (
                <div className="mt-2 flex items-center gap-2">
                  <span className="text-[10px] text-[#2fd17b] bg-[#142e22] px-2.5 py-0.5 rounded-full flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" /> Hợp lệ
                  </span>
                  <button
                    type="button"
                    disabled={isUploading}
                    onClick={handleRemoveAudioFile}
                    className="text-[10px] text-rose-300 hover:text-rose-200 bg-rose-950/60 px-2 py-0.5 rounded-full flex items-center gap-1"
                  >
                    <X className="w-3 h-3" /> Bỏ chọn
                  </button>
                </div>
              )}
            </div>
            {fieldErrors.audioFile && (
              <p className="text-[11px] text-rose-400 px-1" data-testid="audio-file-error">
                {fieldErrors.audioFile}
              </p>
            )}
          </div>

          {/* Cover Dropzone */}
          <div className="space-y-1.5">
            <div
              role="button"
              tabIndex={0}
              onClick={() => !isUploading && coverInputRef.current?.click()}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && !isUploading) {
                  e.preventDefault();
                  coverInputRef.current?.click();
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                if (!isUploading) setIsCoverDragging(true);
              }}
              onDragLeave={() => setIsCoverDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsCoverDragging(false);
                if (isUploading) return;
                const file = e.dataTransfer?.files?.[0];
                if (file) handleSelectCoverFile(file);
              }}
              className={`p-4 rounded-2xl bg-[#141720] border-2 border-dashed flex items-center gap-4 cursor-pointer transition-colors min-h-[168px]
                ${
                  isCoverDragging
                    ? 'border-[#2fd17b] bg-[#152e22]/40'
                    : fieldErrors.coverImage
                      ? 'border-rose-500/70'
                      : 'border-[#212634] hover:border-[#2fd17b]/60'
                }`}
            >
              <input
                ref={coverInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                disabled={isUploading}
                onChange={(e) => handleSelectCoverFile(e.target.files?.[0])}
                className="hidden"
                data-testid="cover-file-input"
              />
              <img
                src={coverPreviewUrl || DEFAULT_COVER_PATH}
                alt="Xem trước ảnh bìa"
                className="w-24 h-24 rounded-xl object-cover border border-[#2a3040] shadow-md flex-shrink-0 bg-[#1a1e28]"
              />
              <div className="overflow-hidden flex-1 space-y-1.5">
                <p className="text-xs font-bold text-white flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-[#2fd17b] flex-shrink-0" />
                  <span>Ảnh bìa tác phẩm (Tùy chọn)</span>
                </p>
                <p className="text-[11px] text-gray-400">
                  {coverFile
                    ? `${coverFile.name} (${formatFileSize(coverFile.size)})`
                    : 'Định dạng JPG/PNG, tối đa 5 MiB. Không chọn sẽ dùng ảnh mặc định từ hệ thống.'}
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-[10px] font-semibold text-[#2fd17b]">
                    {coverFile ? 'Nhấp để đổi ảnh khác' : 'Kéo thả hoặc nhấp chọn ảnh'}
                  </span>
                  {coverFile && (
                    <button
                      type="button"
                      disabled={isUploading}
                      onClick={handleClearCoverFile}
                      className="text-[10px] text-rose-300 hover:text-rose-200 bg-rose-950/60 px-2 py-0.5 rounded-full"
                    >
                      Dùng ảnh mặc định
                    </button>
                  )}
                </div>
              </div>
            </div>
            {fieldErrors.coverImage && (
              <p className="text-[11px] text-rose-400 px-1" data-testid="cover-file-error">
                {fieldErrors.coverImage}
              </p>
            )}
          </div>
        </div>

        {/* Metadata inputs */}
        <div className="p-6 rounded-2xl bg-[#141720] border border-[#212634] space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="upload-title" className="block text-xs font-semibold text-gray-300 mb-1.5">
                Tiêu đề tác phẩm *
              </label>
              <input
                id="upload-title"
                type="text"
                value={title}
                disabled={isUploading}
                onChange={(e) => {
                  setTitle(e.target.value);
                  clearFieldError('title');
                }}
                placeholder="Ví dụ: Chúng Ta Của Hiện Tại"
                maxLength={150}
                className={`w-full bg-[#1b1f2b] border rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-gray-500 focus:outline-none ${
                  fieldErrors.title
                    ? 'border-rose-500 focus:border-rose-400'
                    : 'border-[#272d3e] focus:border-[#2fd17b]'
                }`}
              />
              {fieldErrors.title && (
                <p className="text-[11px] text-rose-400 mt-1">{fieldErrors.title}</p>
              )}
            </div>

            <div>
              <label htmlFor="upload-artist" className="block text-xs font-semibold text-gray-300 mb-1.5">
                Nghệ danh / Host kênh *
              </label>
              <input
                id="upload-artist"
                type="text"
                value={artistName}
                disabled={isUploading}
                onChange={(e) => {
                  setArtistName(e.target.value);
                  clearFieldError('artistName');
                }}
                placeholder="Tên hiển thị nghệ sĩ hoặc host"
                maxLength={100}
                className={`w-full bg-[#1b1f2b] border rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-gray-500 focus:outline-none ${
                  fieldErrors.artistName
                    ? 'border-rose-500 focus:border-rose-400'
                    : 'border-[#272d3e] focus:border-[#2fd17b]'
                }`}
              />
              {fieldErrors.artistName && (
                <p className="text-[11px] text-rose-400 mt-1">{fieldErrors.artistName}</p>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="upload-genre" className="block text-xs font-semibold text-gray-300 mb-1.5">
              Phân loại Thể loại *
            </label>
            <select
              id="upload-genre"
              value={genreId}
              disabled={isUploading || isGenresLoading || genres.length === 0}
              onChange={(e) => {
                setGenreId(e.target.value);
                clearFieldError('genreId');
              }}
              className={`w-full bg-[#1b1f2b] border rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none disabled:opacity-60 ${
                fieldErrors.genreId
                  ? 'border-rose-500 focus:border-rose-400'
                  : 'border-[#272d3e] focus:border-[#2fd17b]'
              }`}
            >
              {isGenresLoading ? (
                <option value="">Đang tải danh sách thể loại...</option>
              ) : genres.length === 0 ? (
                <option value="">Chưa có thể loại — tải lại trang</option>
              ) : (
                genres.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))
              )}
            </select>
            {fieldErrors.genreId && (
              <p className="text-[11px] text-rose-400 mt-1">{fieldErrors.genreId}</p>
            )}
          </div>

          {/* Conditional field: Lyrics (Music) vs Show notes (Podcast) */}
          {trackType === 'music' ? (
            <div>
              <label htmlFor="upload-lyrics" className="block text-xs font-semibold text-gray-300 mb-1.5">
                Lời bài hát (Lyrics - tùy chọn)
              </label>
              <textarea
                id="upload-lyrics"
                value={lyrics}
                disabled={isUploading}
                onChange={(e) => {
                  setLyrics(e.target.value);
                  clearFieldError('lyrics');
                }}
                placeholder="Dán lời bài hát vào đây (không chứa thẻ HTML)..."
                rows={5}
                className={`w-full bg-[#1b1f2b] border rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-gray-500 focus:outline-none ${
                  fieldErrors.lyrics
                    ? 'border-rose-500 focus:border-rose-400'
                    : 'border-[#272d3e] focus:border-[#2fd17b]'
                }`}
              />
              {fieldErrors.lyrics && (
                <p className="text-[11px] text-rose-400 mt-1">{fieldErrors.lyrics}</p>
              )}
            </div>
          ) : (
            <div>
              <label htmlFor={`upload-description-mm-${timestampRows[0]?.id ?? 1}`} className="block text-xs font-semibold text-gray-300 mb-1.5">
                Mô tả tập & Mốc thời gian (Show Notes & Timestamps - tùy chọn)
              </label>
              <div
                className={`w-full bg-[#1b1f2b] border rounded-xl p-2.5 space-y-2 focus-within:border-purple-400 transition-colors ${
                  fieldErrors.description
                    ? 'border-rose-500 focus-within:border-rose-400'
                    : 'border-[#272d3e]'
                }`}
              >
                {timestampRows.map((row, index) => (
                  <div
                    key={row.id}
                    className="flex items-center gap-1.5 text-xs text-white"
                  >
                    <div className="inline-flex items-center font-mono text-purple-300 bg-[#141720] border border-[#2c3347] rounded-lg px-2 py-1.5 flex-shrink-0">
                      <span className="select-none">[</span>
                      <input
                        id={`upload-description-mm-${row.id}`}
                        ref={(el) => {
                          if (!timestampRefs.current[row.id]) timestampRefs.current[row.id] = {};
                          timestampRefs.current[row.id].mm = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        value={row.mm}
                        disabled={isUploading}
                        onChange={(e) => handleTimestampMinuteChange(row.id, e.target.value)}
                        onBlur={() => {
                          if (row.mm.trim().length === 1) {
                            updateTimestampRow(row.id, { mm: row.mm.trim().padStart(2, '0') });
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addTimestampRowAfter(row.id);
                          } else if (e.key === ':') {
                            e.preventDefault();
                            focusTimestampField(row.id, 'ss');
                          }
                        }}
                        placeholder="MM"
                        aria-label={`Phút mốc ${index + 1}`}
                        className="w-7 bg-transparent text-center text-white placeholder-gray-500 focus:outline-none disabled:opacity-60"
                      />
                      <span className="select-none">:</span>
                      <input
                        ref={(el) => {
                          if (!timestampRefs.current[row.id]) timestampRefs.current[row.id] = {};
                          timestampRefs.current[row.id].ss = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        maxLength={2}
                        value={row.ss}
                        disabled={isUploading}
                        onChange={(e) => handleTimestampSecondChange(row.id, e.target.value)}
                        onBlur={() => {
                          if (row.ss.trim().length === 1) {
                            updateTimestampRow(row.id, { ss: row.ss.trim().padStart(2, '0') });
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addTimestampRowAfter(row.id);
                          } else if (e.key === 'Backspace' && !row.ss) {
                            e.preventDefault();
                            focusTimestampField(row.id, 'mm');
                          }
                        }}
                        placeholder="SS"
                        aria-label={`Giây mốc ${index + 1}`}
                        className="w-6 bg-transparent text-center text-white placeholder-gray-500 focus:outline-none disabled:opacity-60"
                      />
                      <span className="select-none">]:</span>
                    </div>

                    <input
                      ref={(el) => {
                        if (!timestampRefs.current[row.id]) timestampRefs.current[row.id] = {};
                        timestampRefs.current[row.id].text = el;
                      }}
                      type="text"
                      value={row.text}
                      disabled={isUploading}
                      onChange={(e) => updateTimestampRow(row.id, { text: e.target.value })}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addTimestampRowAfter(row.id);
                        }
                      }}
                      placeholder="Nhập nội dung mốc thời gian (nhấn Enter để thêm mốc mới)..."
                      aria-label={`Nội dung mốc ${index + 1}`}
                      className="flex-1 min-w-0 bg-transparent px-2 py-1.5 text-xs text-white placeholder-gray-500 focus:outline-none disabled:opacity-60"
                    />

                    {timestampRows.length > 1 && (
                      <button
                        type="button"
                        disabled={isUploading}
                        onClick={() => removeTimestampRow(row.id)}
                        aria-label={`Xóa mốc ${index + 1}`}
                        title="Xóa mốc này"
                        className="p-1 text-gray-500 hover:text-rose-400 rounded-md hover:bg-[#242a3a] transition-colors flex-shrink-0 disabled:opacity-50"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              {fieldErrors.description && (
                <p className="text-[11px] text-rose-400 mt-1">{fieldErrors.description}</p>
              )}
            </div>
          )}
        </div>

        {/* Upload status banner if active */}
        {(isUploading || isReconciling) && (
          <div className="p-4 rounded-xl bg-[#181c26] border border-[#252b3a] flex items-center gap-3 text-xs text-gray-200">
            <Loader2 className="w-4 h-4 animate-spin text-[#2fd17b] flex-shrink-0" />
            <span>
              {isReconciling
                ? 'Đang đối chiếu danh sách tác phẩm trên hệ thống (GET /api/tracks/my-uploads)...'
                : 'Đang tải file lên và xử lý audio trên máy chủ... Vui lòng không đóng trang.'}
            </span>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            disabled={isUploading}
            onClick={() => navigate(ROUTES.CREATOR_STUDIO)}
            className="px-5 py-2.5 rounded-xl bg-[#202534] hover:bg-[#282e3f] disabled:opacity-50 text-xs font-semibold text-gray-300 transition-colors"
          >
            Hủy bỏ
          </button>
          <button
            type="submit"
            disabled={isUploading || isGenresLoading || genres.length === 0}
            className="px-7 py-3 rounded-xl bg-[#2fd17b] hover:bg-[#28b86c] disabled:opacity-50 text-black font-extrabold text-xs shadow-brand-glow transition-all flex items-center gap-2"
          >
            {isUploading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Đang Tải Lên...</span>
              </>
            ) : (
              <>
                <Upload className="w-4 h-4" />
                <span>Tải Lên Tác Phẩm Ngay</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
};
