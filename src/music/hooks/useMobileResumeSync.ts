import { useCallback, useEffect, useRef, useState } from 'react';
import type { MusicTrack } from '../../shared/musicPlayerTypes';
import type { ResumeWatchEntry } from '../../shared/types';
import { pushResumeProgressToDrive } from '../services/driveSync';
import { getValidAccessToken } from '../services/googleWebAuth';

/** 同期対象にする最小再生位置（秒） */
const MIN_SYNC_POSITION_SEC = 30;
/** デバウンス時間（ms） */
const PUSH_DEBOUNCE_MS = 12_000;

interface UseMobileResumeSyncOptions {
  isAuthenticated: boolean;
  currentTrack: MusicTrack | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  onSynced?: (resumeWatchList: ResumeWatchEntry[], updatedAt: number) => void;
}

interface TrackSnapshot {
  track: MusicTrack;
  currentTime: number;
  duration: number;
}

function isVideoCompleted(currentTime: number, duration: number): boolean {
  if (duration <= 0) return false;
  return duration - currentTime < 60 || currentTime / duration >= 0.9;
}

/**
 * モバイル側アプリ内プレイヤーの再生位置・完了状態を Google Drive へ逆同期するフック
 * - 未認証時はイベントリスナー・タイマーを一切動かさない
 * - 一時停止・曲切替・画面非表示（visibilitychange）を契機にデバウンス送信する
 */
export function useMobileResumeSync({
  isAuthenticated,
  currentTrack,
  isPlaying,
  currentTime,
  duration,
  onSynced,
}: UseMobileResumeSyncOptions): {
  lastResumePushAt: number | null;
  resumeSyncing: boolean;
} {
  const [lastResumePushAt, setLastResumePushAt] = useState<number | null>(null);
  const [resumeSyncing, setResumeSyncing] = useState(false);

  const pendingEntriesRef = useRef<Map<string, ResumeWatchEntry>>(new Map());
  const pendingCompletedRef = useRef<Record<string, number>>({});
  const pushTimerRef = useRef<number | null>(null);
  const flushingRef = useRef(false);
  const onSyncedRef = useRef(onSynced);
  onSyncedRef.current = onSynced;

  const lastSnapshotRef = useRef<TrackSnapshot | null>(null);
  const prevTrackIdRef = useRef<string | null>(null);
  const prevIsPlayingRef = useRef(false);

  const flushPending = useCallback(async () => {
    if (!isAuthenticated || flushingRef.current) return;
    const entries = Array.from(pendingEntriesRef.current.values());
    const completedIds = { ...pendingCompletedRef.current };
    if (entries.length === 0 && Object.keys(completedIds).length === 0) return;

    flushingRef.current = true;
    setResumeSyncing(true);
    try {
      const token = await getValidAccessToken();
      if (!token) return;
      const res = await pushResumeProgressToDrive(token, entries, completedIds);
      if (res) {
        pendingEntriesRef.current.clear();
        pendingCompletedRef.current = {};
        setLastResumePushAt(res.updatedAt);
        onSyncedRef.current?.(res.resumeWatchList, res.updatedAt);
      }
    } catch {
      // ネットワーク一時障害時はペンディングを残して次回トリガーで再送
    } finally {
      flushingRef.current = false;
      setResumeSyncing(false);
    }
  }, [isAuthenticated]);

  const schedulePush = useCallback(() => {
    if (!isAuthenticated) return;
    if (pushTimerRef.current !== null) {
      window.clearTimeout(pushTimerRef.current);
    }
    pushTimerRef.current = window.setTimeout(() => {
      pushTimerRef.current = null;
      void flushPending();
    }, PUSH_DEBOUNCE_MS);
  }, [flushPending, isAuthenticated]);

  const recordSnapshot = useCallback((snap: TrackSnapshot | null) => {
    if (!snap?.track?.videoId) return;
    const vid = snap.track.videoId;
    const pos = Math.max(0, snap.currentTime);
    const dur = Math.max(0, snap.duration);
    if (pos < MIN_SYNC_POSITION_SEC && !isVideoCompleted(pos, dur)) return;

    const now = Date.now();
    if (isVideoCompleted(pos, dur)) {
      pendingEntriesRef.current.delete(vid);
      pendingCompletedRef.current[vid] = now;
    } else {
      pendingEntriesRef.current.set(vid, {
        videoId: vid,
        title: snap.track.title || vid,
        channelId: '',
        channelTitle: snap.track.channelTitle || '',
        thumbnailUrl: snap.track.thumbnailUrl || '',
        currentTimeSec: Math.floor(pos),
        durationSec: Math.floor(dur),
        updatedAt: now,
      });
    }
  }, []);

  // 現在の再生位置スナップショットを常に最新保持（0リセットで上書きしない）
  useEffect(() => {
    if (!isAuthenticated) return;
    if (!currentTrack) {
      lastSnapshotRef.current = null;
      return;
    }
    const prev = lastSnapshotRef.current;
    const isSameTrack = prev?.track.videoId === currentTrack.videoId;
    lastSnapshotRef.current = {
      track: currentTrack,
      currentTime:
        isSameTrack && currentTime === 0 && (prev?.currentTime ?? 0) >= MIN_SYNC_POSITION_SEC
          ? prev!.currentTime
          : currentTime,
      duration: duration > 0 ? duration : isSameTrack ? prev?.duration ?? 0 : 0,
    };
  }, [currentTime, currentTrack, duration, isAuthenticated]);

  // 曲切替トリガー
  useEffect(() => {
    if (!isAuthenticated) return;
    const nextId = currentTrack?.videoId ?? null;
    const prevId = prevTrackIdRef.current;
    if (prevId && prevId !== nextId && lastSnapshotRef.current?.track.videoId === prevId) {
      recordSnapshot(lastSnapshotRef.current);
      schedulePush();
    }
    prevTrackIdRef.current = nextId;
  }, [currentTrack, isAuthenticated, recordSnapshot, schedulePush]);

  // 一時停止トリガー（true -> false）
  useEffect(() => {
    if (!isAuthenticated) return;
    if (prevIsPlayingRef.current && !isPlaying) {
      recordSnapshot(lastSnapshotRef.current);
      schedulePush();
    }
    prevIsPlayingRef.current = isPlaying;
  }, [isAuthenticated, isPlaying, recordSnapshot, schedulePush]);

  // ページ非表示トリガー（スリープ・タブ切替前に即フラッシュ）
  useEffect(() => {
    if (!isAuthenticated) return;
    const onVisibilityChange = () => {
      if (document.visibilityState !== 'hidden') return;
      recordSnapshot(lastSnapshotRef.current);
      if (pushTimerRef.current !== null) {
        window.clearTimeout(pushTimerRef.current);
        pushTimerRef.current = null;
      }
      void flushPending();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (pushTimerRef.current !== null) {
        window.clearTimeout(pushTimerRef.current);
        pushTimerRef.current = null;
      }
    };
  }, [flushPending, isAuthenticated, recordSnapshot]);

  return { lastResumePushAt, resumeSyncing };
}
