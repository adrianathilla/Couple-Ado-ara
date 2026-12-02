export type NavTab = 'home' | 'games' | 'island' | 'activity' | 'profile';

export type PresenceStatus = 'online' | 'playing' | 'away' | 'offline';

export type GameId =
  | 'uno'
  | 'ludo'
  | 'this-or-that'
  | 'guess-my-choice'
  | 'pillow-battle'
  | 'doodle-duel'
  | 'snake-race'
  | 'blanket-thief'
  | 'snack-attack'
  | 'size-matters'
  | 'kiss-and-miss'
  | 'dont-finish-first'
  | 'heart-connection';

export type PlayMode = 'online' | 'same_device';

export interface AvatarOption {
  id: string;
  label: string;
  imageUrl?: string;
  accentColor: string;
  bgTint: string;
  motif: 'fox' | 'bunny' | 'bear' | 'cat' | 'otter' | 'cloud';
}

export interface UserProfile {
  uid: string;
  nickname: string;
  avatarId: string;
  color: string;
  birthday?: string;
  partnerName?: string;
  coupleId?: string;
  totalGames: number;
  totalWins: number;
  unoWins?: number;
  ludoWins?: number;
  favoriteGame?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CoupleRoom {
  coupleId: string;
  ownerId: string;
  memberIds: string[];
  inviteCode: string;
  inviteActive: boolean;
  islandLevel: number;
  islandXp: number;
  coins: number;
  unlockedDecorations: string[];
  placedDecorations: string[];
  streakCount: number;
  bestStreak: number;
  lastActivityDate?: string;
  totalGames: number;
  totalWins: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PresenceState {
  uid: string;
  status: PresenceStatus;
  currentPage: string;
  activeGame?: string;
  activeRoomId?: string;
  updatedAt?: unknown;
}

export interface MatchRecord {
  matchId: string;
  gameId: GameId;
  gameName: string;
  winnerUid: string;
  winnerName: string;
  scores?: Record<string, number>;
  playedAt?: unknown;
}

export interface DailyActivity {
  dateKey: string;
  questionId: string;
  answers: Record<string, string>;
  challengeId: string;
  challengeProgress: number;
  challengeCompleted: boolean;
  rewardClaimedBy: string[];
  updatedAt?: unknown;
}

export interface GameRoom<TState = Record<string, unknown>> {
  roomId: string;
  coupleId: string;
  gameId: GameId;
  hostUid: string;
  allowedUids: string[];
  playerIds: string[];
  status: 'waiting' | 'playing' | 'finished';
  currentTurnUid?: string;
  winnerUid?: string;
  gameState: TState;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  type: 'invite' | 'turn' | 'partner' | 'reward' | 'info';
  roomId?: string;
  gameId?: GameId;
  createdAt: number;
}

export interface LocalPreferences {
  soundEnabled: boolean;
  musicEnabled: boolean;
  lastActiveTab: NavTab;
  rememberSession: boolean;
}
