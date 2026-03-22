export type GameMode = 'TR' | 'TR_EN' | 'EN_TR';

export interface Player {
  socketId: string;
  name: string;
  score: number;
  ready: boolean;
}

export interface Room {
  code: string;
  mode: GameMode;
  totalLevels: number;
  players: [Player | null, Player | null];
  status: 'waiting' | 'playing' | 'finished';
  currentLevelIndex: number;
  levelSeeds: number[];
  // Words found this level: word → playerIndex (0 or 1)
  foundWords: Map<string, 0 | 1>;
  totalWordsInLevel: number;
  levelCompleteTimer: ReturnType<typeof setTimeout> | null;
}

// ─── Client → Server ─────────────────────────────────────────────────────────

export interface CreateRoomPayload {
  mode: GameMode;
  totalLevels: number;
  playerName: string;
}

export interface JoinRoomPayload {
  code: string;
  playerName: string;
}

export interface WordFoundPayload {
  word: string;
  totalWordsInLevel: number;
}

// ─── Server → Client ─────────────────────────────────────────────────────────

export interface RoomCreatedPayload {
  code: string;
  seed: number;
  levelNum: number;
  mode: GameMode;
  totalLevels: number;
}

export interface JoinSuccessPayload {
  code: string;
  opponentName: string;
  mode: GameMode;
  totalLevels: number;
  seed: number;
  levelNum: number;
}

export interface WordAcceptedPayload {
  word: string;
  myScore: number;
}

export interface OpponentWordPayload {
  word: string;
  opponentScore: number;
}

export interface LevelCompletePayload {
  myScore: number;
  opponentScore: number;
  levelNum: number;
}

export interface LevelStartPayload {
  seed: number;
  levelNum: number;
}

export interface GameOverPayload {
  myScore: number;
  opponentScore: number;
  result: 'win' | 'lose' | 'draw';
}
