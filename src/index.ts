import express from 'express';
import { createServer } from 'http';
import { Server, Socket } from 'socket.io';
import {
  createRoom,
  joinRoom,
  getRoomBySocket,
  getPlayerIndex,
  deleteRoom,
  advanceLevel,
} from './roomManager';
import {
  CreateRoomPayload,
  JoinRoomPayload,
  WordFoundPayload,
  LevelCompletePayload,
  LevelStartPayload,
  GameOverPayload,
} from './types';

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: '*' },
});

app.get('/health', (_req, res) => res.json({ ok: true }));

io.on('connection', (socket: Socket) => {
  console.log('connected', socket.id);

  // ─── Create room ────────────────────────────────────────────────────────────
  socket.on('create_room', (payload: CreateRoomPayload) => {
    const { mode, totalLevels, playerName } = payload;
    if (!playerName || !mode || !totalLevels) {
      socket.emit('error', { message: 'Geçersiz istek' });
      return;
    }
    const room = createRoom(socket.id, playerName, mode, totalLevels);
    socket.join(room.code);
    socket.emit('room_created', {
      code: room.code,
      seed: room.levelSeeds[0],
      levelNum: 1,
      mode: room.mode,
      totalLevels: room.totalLevels,
    });
    console.log(`Room ${room.code} created by ${playerName}`);
  });

  // ─── Join room ───────────────────────────────────────────────────────────────
  socket.on('join_room', (payload: JoinRoomPayload) => {
    const { code, playerName } = payload;
    const room = joinRoom(code, socket.id, playerName);
    if (!room) {
      socket.emit('join_error', { message: 'Oda bulunamadı veya dolu' });
      return;
    }

    socket.join(code);
    const creator = room.players[0]!;

    // Notify joiner
    socket.emit('join_success', {
      code,
      opponentName: creator.name,
      mode: room.mode,
      totalLevels: room.totalLevels,
      seed: room.levelSeeds[0],
      levelNum: 1,
    });

    // Notify creator
    io.to(creator.socketId).emit('opponent_joined', {
      opponentName: playerName,
    });

    console.log(`Room ${code}: ${playerName} joined`);
  });

  // ─── Word found ──────────────────────────────────────────────────────────────
  socket.on('word_found', (payload: WordFoundPayload) => {
    const { word, totalWordsInLevel } = payload;
    const room = getRoomBySocket(socket.id);
    if (!room || room.status !== 'playing') return;

    const playerIndex = getPlayerIndex(room, socket.id);
    if (playerIndex === null) return;

    // Already found by someone — reject
    if (room.foundWords.has(word)) {
      socket.emit('word_rejected', { word });
      return;
    }

    // Accept
    room.foundWords.set(word, playerIndex);
    if (totalWordsInLevel > 0) room.totalWordsInLevel = totalWordsInLevel;

    const player = room.players[playerIndex]!;
    player.score += word.length * 10;

    const opponent = room.players[playerIndex === 0 ? 1 : 0];

    socket.emit('word_accepted', {
      word,
      myScore: player.score,
    });

    if (opponent) {
      io.to(opponent.socketId).emit('opponent_word', {
        word,
        opponentScore: player.score,
      });
    }

    // Check level complete
    if (room.totalWordsInLevel > 0 && room.foundWords.size >= room.totalWordsInLevel) {
      handleLevelComplete(room);
    }
  });

  // ─── Disconnect ──────────────────────────────────────────────────────────────
  socket.on('disconnect', () => {
    const room = getRoomBySocket(socket.id);
    if (!room) return;

    const playerIndex = getPlayerIndex(room, socket.id);
    const opponent = room.players[playerIndex === 0 ? 1 : 0];

    if (opponent) {
      io.to(opponent.socketId).emit('opponent_left', {});
    }

    deleteRoom(room.code);
    console.log(`Room ${room.code} deleted (disconnect)`);
  });

  // ─── Leave room ──────────────────────────────────────────────────────────────
  socket.on('leave_room', () => {
    const room = getRoomBySocket(socket.id);
    if (!room) return;

    const playerIndex = getPlayerIndex(room, socket.id);
    const opponent = room.players[playerIndex === 0 ? 1 : 0];

    if (opponent) {
      io.to(opponent.socketId).emit('opponent_left', {});
    }

    deleteRoom(room.code);
    socket.leave(room.code);
  });

  // ─── Level complete handler ──────────────────────────────────────────────────
  function handleLevelComplete(room: ReturnType<typeof getRoomBySocket> & object) {
    if (!room) return;

    const p0 = room.players[0];
    const p1 = room.players[1];

    const levelComplete = (socketId: string, myIdx: 0 | 1) => {
      const myScore = room.players[myIdx]?.score ?? 0;
      const oppScore = room.players[myIdx === 0 ? 1 : 0]?.score ?? 0;
      const payload: LevelCompletePayload = {
        myScore,
        opponentScore: oppScore,
        levelNum: room.currentLevelIndex + 1,
      };
      io.to(socketId).emit('level_complete', payload);
    };

    if (p0) levelComplete(p0.socketId, 0);
    if (p1) levelComplete(p1.socketId, 1);

    // Auto-advance after 3 seconds
    room.levelCompleteTimer = setTimeout(() => {
      const hasNext = advanceLevel(room);
      if (hasNext) {
        const levelStart: LevelStartPayload = {
          seed: room.levelSeeds[room.currentLevelIndex],
          levelNum: room.currentLevelIndex + 1,
        };
        if (p0) io.to(p0.socketId).emit('level_start', levelStart);
        if (p1) io.to(p1.socketId).emit('level_start', levelStart);
      } else {
        room.status = 'finished';
        const gameOver = (socketId: string, myIdx: 0 | 1) => {
          const myScore = room.players[myIdx]?.score ?? 0;
          const oppScore = room.players[myIdx === 0 ? 1 : 0]?.score ?? 0;
          let result: 'win' | 'lose' | 'draw' =
            myScore > oppScore ? 'win' : myScore < oppScore ? 'lose' : 'draw';
          const payload: GameOverPayload = { myScore, opponentScore: oppScore, result };
          io.to(socketId).emit('game_over', payload);
        };
        if (p0) gameOver(p0.socketId, 0);
        if (p1) gameOver(p1.socketId, 1);
      }
    }, 3000);
  }
});

const PORT = process.env.PORT ?? 3001;
httpServer.listen(PORT, () => console.log(`wordemort-backend running on :${PORT}`));
