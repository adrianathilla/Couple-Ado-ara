import { LocalPreferences } from '../../types/duo';

const PREFS_KEY = 'duo_preferences_v1';
const LOCAL_HISTORY_KEY = 'duo_local_match_history_v1';
const LOCAL_ISLAND_KEY = 'duo_local_island_v1';

const DEFAULT_PREFS: LocalPreferences = {
  soundEnabled: true,
  musicEnabled: false,
  lastActiveTab: 'home',
  rememberSession: true,
};

export function loadPreferences(): LocalPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function savePreferences(next: Partial<LocalPreferences>): LocalPreferences {
  const current = loadPreferences();
  const merged = { ...current, ...next };
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(merged));
  } catch {
    // ignore storage quota failures
  }
  return merged;
}

export interface LocalMatchSummary {
  id: string;
  gameId: string;
  gameName: string;
  winnerName: string;
  playedAt: string;
  scores?: Record<string, number>;
}

export function loadLocalMatchHistory(): LocalMatchSummary[] {
  try {
    const raw = localStorage.getItem(LOCAL_HISTORY_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function appendLocalMatchHistory(item: LocalMatchSummary): LocalMatchSummary[] {
  const existing = loadLocalMatchHistory();
  const next = [item, ...existing].slice(0, 20);
  try {
    localStorage.setItem(LOCAL_HISTORY_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export interface LocalSandboxState {
  coins: number;
  islandXp: number;
  unlockedDecorations: string[];
  placedDecorations: string[];
  streakCount: number;
  dailyAnswers: Record<string, string>;
}

const DEFAULT_SANDBOX: LocalSandboxState = {
  coins: 120,
  islandXp: 65,
  unlockedDecorations: ['sakura-tree'],
  placedDecorations: ['sakura-tree'],
  streakCount: 1,
  dailyAnswers: {},
};

export function loadLocalSandbox(): LocalSandboxState {
  try {
    const raw = localStorage.getItem(LOCAL_ISLAND_KEY);
    return raw ? { ...DEFAULT_SANDBOX, ...JSON.parse(raw) } : DEFAULT_SANDBOX;
  } catch {
    return DEFAULT_SANDBOX;
  }
}

export function saveLocalSandbox(next: Partial<LocalSandboxState>): LocalSandboxState {
  const merged = { ...loadLocalSandbox(), ...next };
  try {
    localStorage.setItem(LOCAL_ISLAND_KEY, JSON.stringify(merged));
  } catch {
    // ignore
  }
  return merged;
}
