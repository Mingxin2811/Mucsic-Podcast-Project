import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { requestJson } from '../api/services/auth';
import { useAuth } from './AuthContext';

const AudioPlayerContext = createContext();

export const AudioPlayerProvider = ({ children }) => {
  const { currentUser, authorizedFetch } = useAuth();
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
  const stateRef = useRef({ currentTrack: null, queue: [], isShuffle: false, isRepeat: false, playbackRate: 1, volume: 0.8, isMuted: false });
  const playNextRef = useRef(null);
  const recordedTrackIdRef = useRef(null);
  const recordListenRef = useRef(null);
  const pendingSeekRef = useRef(null);

  stateRef.current = { currentTrack, queue, isShuffle, isRepeat, playbackRate, volume, isMuted };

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
      if (audio.currentTime >= 10) {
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

    audio.addEventListener('loadedmetadata', handleLoadedMetadata);
    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('play', handlePlay);
    audio.addEventListener('pause', handlePause);
    audio.addEventListener('error', handleError);
    audio.addEventListener('ended', handleEnded);

    return () => {
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('play', handlePlay);
      audio.removeEventListener('pause', handlePause);
      audio.removeEventListener('error', handleError);
      audio.removeEventListener('ended', handleEnded);
      audio.pause();
    };
  }, []);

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
    pendingSeekRef.current = null;
    setCurrentTime(Math.floor(target));
    if (audioRef.current) {
      audioRef.current.currentTime = target;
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
