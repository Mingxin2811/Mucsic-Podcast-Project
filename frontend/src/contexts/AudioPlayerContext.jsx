import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { requestJson } from '../api/services/auth';
import { useAuth } from './AuthContext';

const AudioPlayerContext = createContext();
const PLAYER_STORAGE_KEY = 'soundwave_player_state';
const AUTH_PAUSE_MODALS = new Set(['login', 'register', 'verify-email']);

function loadSavedPlayerState() {
  try {
    const raw = window.sessionStorage.getItem(PLAYER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.currentTrack?.id) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function savePlayerState(snapshot) {
  try {
    window.sessionStorage.setItem(PLAYER_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota or privacy-mode errors.
  }
}

function clearSavedPlayerState() {
  try {
    window.sessionStorage.removeItem(PLAYER_STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
}

export const AudioPlayerProvider = ({ children }) => {
  const { currentUser, isAuthLoading, activeModal, authorizedFetch } = useAuth();
  const [currentTrack, setCurrentTrack] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(0.8);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1.0);
  const [isShuffle, setIsShuffle] = useState(false);
  const [isRepeat, setIsRepeat] = useState(false);
  const [showLyricsModal, setShowLyricsModal] = useState(false);
  const [queue, setQueue] = useState([]);

  const audioRef = useRef(null);
  const stateRef = useRef({
    currentTrack: null,
    queue: [],
    currentTime: 0,
    duration: 0,
    isShuffle: false,
    isRepeat: false,
    playbackRate: 1,
    volume: 0.8,
    isMuted: false,
    currentUserId: null,
    isAuthLoading: true,
  });
  const playNextRef = useRef(null);
  const recordedTrackIdRef = useRef(null);
  const recordListenRef = useRef(null);
  const pendingSeekRef = useRef(null);
  const prevUserIdRef = useRef(undefined);
  const hasRestoredRef = useRef(false);

  const currentUserId = currentUser?.id ?? null;

  stateRef.current = {
    currentTrack,
    queue,
    currentTime,
    duration,
    isShuffle,
    isRepeat,
    playbackRate,
    volume,
    isMuted,
    currentUserId,
    isAuthLoading,
  };

  const pausePlayer = useCallback(() => {
    const audio = audioRef.current;
    if (audio && !audio.paused) {
      audio.pause();
    }
    setIsPlaying(false);
  }, []);

  const closePlayer = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
    pendingSeekRef.current = null;
    recordedTrackIdRef.current = null;
    clearSavedPlayerState();
    setCurrentTrack(null);
    setQueue([]);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setShowLyricsModal(false);
  }, []);

  recordListenRef.current = async () => {
    const track = stateRef.current.currentTrack;
    if (!track?.id || recordedTrackIdRef.current === track.id) return;
    const trackId = track.id;
    recordedTrackIdRef.current = trackId;

    const result = currentUser
      ? await authorizedFetch(`/api/tracks/${trackId}/play`, {
        method: 'POST',
        body: { listenedSeconds: 10 },
      })
      : await requestJson(`/api/tracks/${trackId}/play`, {
        method: 'POST',
        body: { listenedSeconds: 10 },
      });

    if (result.ok && result.data && typeof result.data.playCount === 'number') {
      const playCount = result.data.playCount;
      setCurrentTrack((prev) => (prev && prev.id === trackId ? { ...prev, play_count: playCount } : prev));
      setQueue((prev) => prev.map((item) => (item.id === trackId ? { ...item, play_count: playCount } : item)));
    }
  };

  useEffect(() => {
    const audio = new Audio();
    audioRef.current = audio;

    const handleLoadedMetadata = () => {
      if (audio.duration && Number.isFinite(audio.duration)) {
        const total = Math.floor(audio.duration);
        setDuration(total);
        if (pendingSeekRef.current !== null) {
          const target = Math.max(0, Math.min(pendingSeekRef.current, audio.duration));
          pendingSeekRef.current = null;
          audio.currentTime = target;
          setCurrentTime(Math.floor(target));
        }
      } else if (pendingSeekRef.current !== null) {
        const target = Math.max(0, pendingSeekRef.current);
        pendingSeekRef.current = null;
        audio.currentTime = target;
        setCurrentTime(Math.floor(target));
      }
    };

    const handleTimeUpdate = () => {
      const seconds = Math.floor(audio.currentTime);
      setCurrentTime(seconds);
      if (!audio.paused && audio.currentTime >= 10) {
        recordListenRef.current?.();
      }
    };

    const handlePlay = () => setIsPlaying(true);
    const handlePause = () => setIsPlaying(false);
    const handleError = () => setIsPlaying(false);

    const handleEnded = () => {
      const state = stateRef.current;
      if (state.isRepeat) {
        audio.currentTime = 0;
        audio.play().catch(() => setIsPlaying(false));
      } else if (playNextRef.current) {
        playNextRef.current();
      }
    };

    const handlePageHide = () => {
      const state = stateRef.current;
      if (state.isAuthLoading || !hasRestoredRef.current || !state.currentTrack) return;
      const exactTime = pendingSeekRef.current !== null
        ? Math.floor(pendingSeekRef.current)
        : (audio.readyState >= 1 && Number.isFinite(audio.currentTime))
          ? Math.floor(audio.currentTime)
          : state.currentTime;
      savePlayerState({
        ownerUserId: state.currentUserId,
        currentTrack: state.currentTrack,
        queue: state.queue,
        currentTime: exactTime,
        duration: state.duration,
        volume: state.volume,
        isMuted: state.isMuted,
        playbackRate: state.playbackRate,
        isShuffle: state.isShuffle,
        isRepeat: state.isRepeat,
        recordedTrackId: recordedTrackIdRef.current,
      });
    };

    audio.addEventListener('loadedmetadata', handleLoadedMetadata);
    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('play', handlePlay);
    audio.addEventListener('pause', handlePause);
    audio.addEventListener('error', handleError);
    audio.addEventListener('ended', handleEnded);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('play', handlePlay);
      audio.removeEventListener('pause', handlePause);
      audio.removeEventListener('error', handleError);
      audio.removeEventListener('ended', handleEnded);
      window.removeEventListener('pagehide', handlePageHide);
      audio.pause();
    };
  }, []);

  useEffect(() => {
    if (isAuthLoading) return;

    if (prevUserIdRef.current === undefined) {
      prevUserIdRef.current = currentUserId;
      hasRestoredRef.current = true;

      const saved = loadSavedPlayerState();
      if (!saved) return;

      const savedOwnerId = saved.ownerUserId ?? null;
      if (savedOwnerId !== currentUserId) {
        clearSavedPlayerState();
        return;
      }

      if (stateRef.current.currentTrack) return;

      const restoredTrack = saved.currentTrack;
      const restoredQueue = Array.isArray(saved.queue) ? saved.queue : [];
      const restoredDuration = Number.isFinite(saved.duration) && saved.duration > 0
        ? Math.floor(saved.duration)
        : (restoredTrack.duration || 0);
      const rawSavedTime = Number.isFinite(saved.currentTime) && saved.currentTime > 0
        ? Math.floor(saved.currentTime)
        : 0;
      const restoredTime = restoredDuration > 0
        ? Math.min(rawSavedTime, restoredDuration)
        : rawSavedTime;
      const restoredVolume = Number.isFinite(saved.volume)
        ? Math.max(0, Math.min(saved.volume, 1))
        : 0.8;
      const restoredMuted = Boolean(saved.isMuted);
      const restoredRate = Number.isFinite(saved.playbackRate) && saved.playbackRate > 0
        ? saved.playbackRate
        : 1.0;

      recordedTrackIdRef.current = saved.recordedTrackId ?? null;
      setCurrentTrack(restoredTrack);
      setQueue(restoredQueue);
      setCurrentTime(restoredTime);
      setDuration(restoredDuration);
      setVolumeState(restoredVolume);
      setIsMuted(restoredMuted);
      setPlaybackRate(restoredRate);
      setIsShuffle(Boolean(saved.isShuffle));
      setIsRepeat(Boolean(saved.isRepeat));
      setIsPlaying(false);

      const audio = audioRef.current;
      if (audio && restoredTrack.audio_file_path) {
        pendingSeekRef.current = restoredTime > 0 ? restoredTime : null;
        audio.preload = 'metadata';
        audio.src = restoredTrack.audio_file_path;
        audio.playbackRate = restoredRate;
        audio.volume = restoredMuted ? 0 : restoredVolume;
      }
      return;
    }

    if (prevUserIdRef.current !== currentUserId) {
      const previousUserId = prevUserIdRef.current;
      prevUserIdRef.current = currentUserId;
      if (previousUserId === null && currentUserId !== null) {
        pausePlayer();
      } else {
        closePlayer();
      }
    }
  }, [currentUserId, isAuthLoading, closePlayer, pausePlayer]);

  useEffect(() => {
    if (AUTH_PAUSE_MODALS.has(activeModal)) {
      pausePlayer();
    }
  }, [activeModal, pausePlayer]);

  useEffect(() => {
    if (isAuthLoading || !hasRestoredRef.current || !currentTrack) return;
    savePlayerState({
      ownerUserId: currentUserId,
      currentTrack,
      queue,
      currentTime,
      duration,
      volume,
      isMuted,
      playbackRate,
      isShuffle,
      isRepeat,
      recordedTrackId: recordedTrackIdRef.current,
    });
  }, [
    isAuthLoading,
    currentUserId,
    currentTrack,
    queue,
    currentTime,
    duration,
    volume,
    isMuted,
    playbackRate,
    isShuffle,
    isRepeat,
  ]);

  const playTrack = (track, newQueue = null, options = {}) => {
    if (!track) return;
    const state = stateRef.current;
    const startTime = Number.isFinite(options?.startTime) && options.startTime > 0
      ? options.startTime
      : 0;
    const maxDuration = Number.isFinite(track.duration) && track.duration > 0 ? track.duration : null;
    const clampedStart = maxDuration !== null ? Math.min(startTime, maxDuration) : startTime;

    setCurrentTrack(track);
    if (newQueue) setQueue(newQueue);
    recordedTrackIdRef.current = null;

    const audio = audioRef.current;
    if (!audio) return;
    if (!track.audio_file_path) {
      pendingSeekRef.current = null;
      audio.pause();
      return;
    }

    pendingSeekRef.current = clampedStart > 0 ? clampedStart : null;
    audio.src = track.audio_file_path;
    audio.playbackRate = state.playbackRate;
    audio.volume = state.isMuted ? 0 : state.volume;
    setCurrentTime(Math.floor(clampedStart));
    setDuration(track.duration || 0);
    audio.play().catch((error) => {
      console.warn('Audio playback note:', error.message);
      setIsPlaying(false);
    });
  };

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;
    if (isPlaying) {
      audio.pause();
      return;
    }
    if (!audio.src) return;
    audio.play().catch((error) => {
      console.warn('Audio playback note:', error.message);
      setIsPlaying(false);
    });
  };

  const seek = (timeInSeconds) => {
    if (!Number.isFinite(timeInSeconds)) return;
    const target = Math.max(0, Math.min(timeInSeconds, duration || timeInSeconds));
    setCurrentTime(Math.floor(target));
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.readyState >= 1) {
      pendingSeekRef.current = null;
      audio.currentTime = target;
    } else {
      pendingSeekRef.current = target;
    }
  };

  // Podcast requirement: Skip backward / forward 15s (SCR01 / SCR04)
  const skip15 = (seconds) => {
    seek(currentTime + seconds);
  };

  const setVolume = (val) => {
    const v = Math.max(0, Math.min(val, 1));
    setVolumeState(v);
    setIsMuted(v === 0);
    if (audioRef.current) {
      audioRef.current.volume = v;
    }
  };

  const toggleMute = () => {
    if (isMuted) {
      setIsMuted(false);
      if (audioRef.current) audioRef.current.volume = volume || 0.8;
    } else {
      setIsMuted(true);
      if (audioRef.current) audioRef.current.volume = 0;
    }
  };

  const setSpeed = (speed) => {
    setPlaybackRate(speed);
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
  };

  const toggleShuffle = () => setIsShuffle((prev) => !prev);
  const toggleRepeat = () => setIsRepeat((prev) => !prev);

  const playNext = () => {
    const state = stateRef.current;
    if (!state.queue.length) return;
    const currentIndex = state.queue.findIndex((t) => t.id === state.currentTrack?.id);
    const nextIndex = state.isShuffle
      ? Math.floor(Math.random() * state.queue.length)
      : (currentIndex + 1) % state.queue.length;
    playTrack(state.queue[nextIndex]);
  };
  playNextRef.current = playNext;

  const playPrev = () => {
    const state = stateRef.current;
    if (!state.queue.length) return;
    const currentIndex = state.queue.findIndex((t) => t.id === state.currentTrack?.id);
    const prevIndex = (currentIndex - 1 + state.queue.length) % state.queue.length;
    playTrack(state.queue[prevIndex]);
  };

  // Format time MM:SS
  const formatTime = (seconds) => {
    if (Number.isNaN(seconds)) return '00:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <AudioPlayerContext.Provider
      value={{
        currentTrack,
        isPlaying,
        currentTime,
        duration,
        volume,
        isMuted,
        playbackRate,
        isShuffle,
        isRepeat,
        showLyricsModal,
        queue,
        playTrack,
        togglePlay,
        closePlayer,
        seek,
        skip15,
        setVolume,
        toggleMute,
        setSpeed,
        toggleShuffle,
        toggleRepeat,
        setShowLyricsModal,
        playNext,
        playPrev,
        formatTime,
      }}
    >
      {children}
    </AudioPlayerContext.Provider>
  );
};

export const useAudioPlayer = () => useContext(AudioPlayerContext);
