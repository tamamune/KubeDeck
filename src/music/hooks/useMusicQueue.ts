import { useCallback, useEffect, useState } from 'react';
import type { MusicTrack, RepeatMode } from '../../shared/musicPlayerTypes';

const QUEUE_CACHE_KEY = 'kd_music_queue_v1';

interface CachedQueueState {
  queue: MusicTrack[];
  currentIndex: number;
}

/**
 * 保存済みの再生キューを読み込む
 */
function loadCachedQueue(): CachedQueueState {
  try {
    const raw = localStorage.getItem(QUEUE_CACHE_KEY);
    if (!raw) return { queue: [], currentIndex: -1 };
    const parsed = JSON.parse(raw) as Partial<CachedQueueState>;
    const queue = Array.isArray(parsed.queue)
      ? parsed.queue.filter(
          (item): item is MusicTrack =>
            !!item && typeof item.videoId === 'string' && typeof item.title === 'string',
        )
      : [];
    const currentIndex =
      typeof parsed.currentIndex === 'number' &&
      parsed.currentIndex >= 0 &&
      parsed.currentIndex < queue.length
        ? parsed.currentIndex
        : queue.length > 0
          ? 0
          : -1;
    return { queue, currentIndex };
  } catch {
    return { queue: [], currentIndex: -1 };
  }
}

/**
 * 配列を Fisher-Yates 法でシャッフルして返す
 */
function shuffleTracks(tracks: MusicTrack[]): MusicTrack[] {
  const copy = [...tracks];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * 再生キューを管理するフック
 */
export function useMusicQueue(repeatMode: RepeatMode, shuffle: boolean) {
  const [state, setState] = useState<CachedQueueState>(() => loadCachedQueue());

  useEffect(() => {
    try {
      localStorage.setItem(QUEUE_CACHE_KEY, JSON.stringify(state));
    } catch {
      // 容量制限等は無視する
    }
  }, [state]);

  const currentTrack =
    state.currentIndex >= 0 && state.currentIndex < state.queue.length
      ? state.queue[state.currentIndex]
      : null;

  /**
   * 再生リストや曲一覧をキューに設定して再生開始する
   */
  const playPlaylist = useCallback(
    (tracks: MusicTrack[], startIndex = 0, shuffleStart = false) => {
      if (tracks.length === 0) return;
      if (shuffleStart) {
        const nextQueue = shuffleTracks(tracks);
        setState({ queue: nextQueue, currentIndex: 0 });
        return;
      }
      const safeIndex = Math.min(Math.max(0, startIndex), tracks.length - 1);
      setState({ queue: [...tracks], currentIndex: safeIndex });
    },
    [],
  );

  /**
   * キュー内の指定インデックスの曲へ切り替える
   */
  const playTrackAt = useCallback((index: number) => {
    setState((prev) => {
      if (index < 0 || index >= prev.queue.length) return prev;
      return { ...prev, currentIndex: index };
    });
  }, []);

  /**
   * 次の曲へ進む（返り値: 実際に曲が変わった/継続再生が必要かどうか）
   */
  const nextTrack = useCallback(
    (manual = true): 'changed' | 'replay' | 'ended' => {
      let result: 'changed' | 'replay' | 'ended' = 'ended';
      setState((prev) => {
        if (prev.queue.length === 0) return prev;

        if (!manual && repeatMode === 'one') {
          result = 'replay';
          return prev;
        }

        if (shuffle && prev.queue.length > 1) {
          let randomIdx = prev.currentIndex;
          while (randomIdx === prev.currentIndex) {
            randomIdx = Math.floor(Math.random() * prev.queue.length);
          }
          result = 'changed';
          return { ...prev, currentIndex: randomIdx };
        }

        if (prev.currentIndex + 1 < prev.queue.length) {
          result = 'changed';
          return { ...prev, currentIndex: prev.currentIndex + 1 };
        }

        if (repeatMode === 'all' || manual) {
          result = 'changed';
          return { ...prev, currentIndex: 0 };
        }

        result = 'ended';
        return prev;
      });
      return result;
    },
    [repeatMode, shuffle],
  );

  /**
   * 前の曲へ戻る
   */
  const prevTrack = useCallback(() => {
    setState((prev) => {
      if (prev.queue.length === 0) return prev;
      const nextIndex = prev.currentIndex > 0 ? prev.currentIndex - 1 : prev.queue.length - 1;
      return { ...prev, currentIndex: nextIndex };
    });
  }, []);

  /**
   * 現在の曲の直後に曲を追加する（「次に再生」）
   */
  const addNext = useCallback((track: MusicTrack) => {
    setState((prev) => {
      if (prev.queue.length === 0) {
        return { queue: [track], currentIndex: 0 };
      }
      const insertAt = Math.min(prev.currentIndex + 1, prev.queue.length);
      const nextQueue = [...prev.queue];
      nextQueue.splice(insertAt, 0, track);
      return { ...prev, queue: nextQueue };
    });
  }, []);

  /**
   * キューの末尾に曲を追加する
   */
  const addToEnd = useCallback((track: MusicTrack) => {
    setState((prev) => {
      if (prev.queue.length === 0) {
        return { queue: [track], currentIndex: 0 };
      }
      return { ...prev, queue: [...prev.queue, track] };
    });
  }, []);

  /**
   * キュー内の指定インデックスの曲を削除する
   */
  const removeAt = useCallback((index: number) => {
    setState((prev) => {
      if (index < 0 || index >= prev.queue.length) return prev;
      const nextQueue = prev.queue.filter((_, i) => i !== index);
      if (nextQueue.length === 0) {
        return { queue: [], currentIndex: -1 };
      }
      let nextIndex = prev.currentIndex;
      if (index < prev.currentIndex) {
        nextIndex -= 1;
      } else if (index === prev.currentIndex) {
        nextIndex = Math.min(prev.currentIndex, nextQueue.length - 1);
      }
      return { queue: nextQueue, currentIndex: nextIndex };
    });
  }, []);

  /**
   * キュー内の曲を移動して並び替える
   */
  const moveItem = useCallback((fromIndex: number, toIndex: number) => {
    setState((prev) => {
      if (
        fromIndex === toIndex ||
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= prev.queue.length ||
        toIndex >= prev.queue.length
      ) {
        return prev;
      }
      const nextQueue = [...prev.queue];
      const [moved] = nextQueue.splice(fromIndex, 1);
      nextQueue.splice(toIndex, 0, moved);

      let nextIndex = prev.currentIndex;
      if (prev.currentIndex === fromIndex) {
        nextIndex = toIndex;
      } else if (fromIndex < prev.currentIndex && toIndex >= prev.currentIndex) {
        nextIndex -= 1;
      } else if (fromIndex > prev.currentIndex && toIndex <= prev.currentIndex) {
        nextIndex += 1;
      }
      return { queue: nextQueue, currentIndex: nextIndex };
    });
  }, []);

  /**
   * 再生キューをすべて空にする
   */
  const clearQueue = useCallback(() => {
    setState({ queue: [], currentIndex: -1 });
  }, []);

  return {
    queue: state.queue,
    currentIndex: state.currentIndex,
    currentTrack,
    playPlaylist,
    playTrackAt,
    nextTrack,
    prevTrack,
    addNext,
    addToEnd,
    removeAt,
    moveItem,
    clearQueue,
  };
}
