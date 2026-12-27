// 完全クライアント完結のセーブデータ管理 (LocalStorage)

export interface GameStats {
  highScore: number;
  playCount: number;
  clearCount: number;
  bestTime?: number; // 秒数
  lastPlayedAt: number;
}

export interface UserSettings {
  darkMode: boolean;
  soundMuted: boolean;
  volume: number;
}

export interface StreakData {
  current: number;
  best: number;
  lastPlayedDate: string; // YYYY-MM-DD (local)
}

export interface AppData {
  version: number;
  settings: UserSettings;
  favorites: string[];
  stats: Record<string, GameStats>;
  streak?: StreakData;
}

const STORAGE_KEY = 'blossomsarchive_games_data_v1';

const defaultData: AppData = {
  version: 1,
  settings: {
    darkMode: false,
    soundMuted: false,
    volume: 0.5,
  },
  favorites: [],
  stats: {},
  streak: {
    current: 0,
    best: 0,
    lastPlayedDate: '',
  },
};

function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getYesterdayDateKey(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return getLocalDateKey(d);
}

function updateStreak(data: AppData): StreakData {
  const today = getLocalDateKey();
  const yesterday = getYesterdayDateKey();
  const prev = data.streak || { current: 0, best: 0, lastPlayedDate: '' };

  if (prev.lastPlayedDate === today) {
    return prev;
  }

  const nextCurrent = prev.lastPlayedDate === yesterday ? prev.current + 1 : 1;
  const next: StreakData = {
    current: nextCurrent,
    best: Math.max(prev.best, nextCurrent),
    lastPlayedDate: today,
  };
  data.streak = next;
  return next;
}

export function loadAppData(): AppData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...defaultData };
    const parsed = JSON.parse(raw);
    return {
      ...defaultData,
      ...parsed,
      settings: { ...defaultData.settings, ...(parsed.settings || {}) },
      favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
      stats: parsed.stats || {},
      streak: { ...defaultData.streak!, ...(parsed.streak || {}) },
    };
  } catch {
    return { ...defaultData };
  }
}

export function saveAppData(data: AppData) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (e) {
    console.error('Failed to save to localStorage:', e);
  }
}

export function getGameStats(gameId: string): GameStats {
  const data = loadAppData();
  return (
    data.stats[gameId] || {
      highScore: 0,
      playCount: 0,
      clearCount: 0,
      lastPlayedAt: 0,
    }
  );
}

export function recordGameStart(gameId: string): GameStats {
  const data = loadAppData();
  const current = data.stats[gameId] || {
    highScore: 0,
    playCount: 0,
    clearCount: 0,
    lastPlayedAt: 0,
  };

  const updated: GameStats = {
    ...current,
    playCount: current.playCount + 1,
    lastPlayedAt: Date.now(),
  };

  data.stats[gameId] = updated;
  updateStreak(data);
  saveAppData(data);
  return updated;
}

export function updateHighScore(gameId: string, score: number): boolean {
  if (score <= 0) return false;
  const data = loadAppData();
  const current = data.stats[gameId] || {
    highScore: 0,
    playCount: 0,
    clearCount: 0,
    lastPlayedAt: 0,
  };

  if (score > current.highScore) {
    data.stats[gameId] = {
      ...current,
      highScore: score,
      lastPlayedAt: Date.now(),
    };
    saveAppData(data);
    return true;
  }
  return false;
}

export function recordGamePlay(
  gameId: string,
  score: number,
  isClear: boolean = false,
  timeTaken?: number
): { isNewHighScore: boolean; isNewBestTime: boolean } {
  const data = loadAppData();
  const current = data.stats[gameId] || {
    highScore: 0,
    playCount: 0,
    clearCount: 0,
    lastPlayedAt: 0,
  };

  const isNewHighScore = score > current.highScore;
  const isNewBestTime = timeTaken !== undefined && (!current.bestTime || timeTaken < current.bestTime);

  const updated: GameStats = {
    ...current,
    highScore: Math.max(current.highScore, score),
    playCount: Math.max(current.playCount, 1),
    clearCount: isClear ? current.clearCount + 1 : current.clearCount,
    bestTime: isNewBestTime ? timeTaken : current.bestTime,
    lastPlayedAt: Date.now(),
  };

  data.stats[gameId] = updated;
  updateStreak(data);
  saveAppData(data);

  return { isNewHighScore, isNewBestTime };
}

export function toggleFavorite(gameId: string): boolean {
  const data = loadAppData();
  const index = data.favorites.indexOf(gameId);
  let isFav = false;
  if (index >= 0) {
    data.favorites.splice(index, 1);
    isFav = false;
  } else {
    data.favorites.push(gameId);
    isFav = true;
  }
  saveAppData(data);
  return isFav;
}

export function isFavorite(gameId: string): boolean {
  const data = loadAppData();
  return data.favorites.includes(gameId);
}

// バックアップ JSON エクスポート
export function exportBackupJson(): string {
  const data = loadAppData();
  return JSON.stringify(data, null, 2);
}

// バックアップ JSON インポート
export function importBackupJson(jsonString: string): boolean {
  try {
    const parsed = JSON.parse(jsonString);
    if (typeof parsed !== 'object' || parsed === null) return false;
    saveAppData({
      ...defaultData,
      ...parsed,
      settings: { ...defaultData.settings, ...(parsed.settings || {}) },
      favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
      stats: parsed.stats || {},
    });
    return true;
  } catch {
    return false;
  }
}
