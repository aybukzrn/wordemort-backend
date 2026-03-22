import { Room, GameMode } from './types';

const rooms = new Map<string, Room>();

function generateCode(): string {
  let code: string;
  do {
    code = String(Math.floor(1000 + Math.random() * 9000));
  } while (rooms.has(code));
  return code;
}

function generateSeeds(count: number): number[] {
  return Array.from({ length: count }, () => Math.floor(Math.random() * 2 ** 31));
}

export function createRoom(
  socketId: string,
  playerName: string,
  mode: GameMode,
  totalLevels: number,
): Room {
  const code = generateCode();
  const room: Room = {
    code,
    mode,
    totalLevels,
    players: [
      { socketId, name: playerName, score: 0, ready: false },
      null,
    ],
    status: 'waiting',
    currentLevelIndex: 0,
    levelSeeds: generateSeeds(totalLevels),
    foundWords: new Map(),
    totalWordsInLevel: 0,
    levelCompleteTimer: null,
  };
  rooms.set(code, room);
  return room;
}

export function joinRoom(
  code: string,
  socketId: string,
  playerName: string,
): Room | null {
  const room = rooms.get(code);
  if (!room) return null;
  if (room.status !== 'waiting') return null;
  if (room.players[1] !== null) return null;

  room.players[1] = { socketId, name: playerName, score: 0, ready: false };
  room.status = 'playing';
  return room;
}

export function getRoomBySocket(socketId: string): Room | null {
  for (const room of rooms.values()) {
    if (room.players[0]?.socketId === socketId || room.players[1]?.socketId === socketId) {
      return room;
    }
  }
  return null;
}

export function getPlayerIndex(room: Room, socketId: string): 0 | 1 | null {
  if (room.players[0]?.socketId === socketId) return 0;
  if (room.players[1]?.socketId === socketId) return 1;
  return null;
}

export function deleteRoom(code: string): void {
  const room = rooms.get(code);
  if (room?.levelCompleteTimer) clearTimeout(room.levelCompleteTimer);
  rooms.delete(code);
}

export function advanceLevel(room: Room): boolean {
  room.currentLevelIndex++;
  room.foundWords = new Map();
  room.totalWordsInLevel = 0;
  if (room.levelCompleteTimer) {
    clearTimeout(room.levelCompleteTimer);
    room.levelCompleteTimer = null;
  }
  return room.currentLevelIndex < room.totalLevels;
}
