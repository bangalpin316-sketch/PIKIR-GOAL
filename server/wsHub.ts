import type { Server as HttpServer } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { buildSessionQuestions } from '../src/data/questions.ts';
import { getSubjectById } from '../src/data/subjects.ts';
import {
  DEFAULT_AVATAR_CONFIG,
  type AvatarConfig,
  type ChatChannelType,
  type MultiplayerPlayerState,
  type Question,
  type SubjectId,
  type UserRole,
} from '../src/types/game.ts';
import { verifyFirebaseToken } from './auth.ts';

interface ClientSession {
  ws: WebSocket;
  authenticated: boolean;
  uid: string;
  displayName: string;
  username: string;
  role: UserRole;
  avatar: AvatarConfig;
  channels: Set<string>;
  lastChatAt: number;
  lastChatText: string;
  roomCode: string | null;
}

interface StageResult {
  uid: string;
  selectedIndex: number | null;
  correct: boolean;
  pointsEarned: number;
}

interface MultiplayerRoom {
  code: string;
  hostUid: string;
  subjectId: SubjectId;
  subjectName: string;
  status: 'waiting' | 'countdown' | 'playing' | 'revealing' | 'finished';
  players: MultiplayerPlayerState[];
  readyUids: Set<string>;
  deck: Question[];
  currentStage: number; // 1 to 10
  timeLimit: number;
  timeRemaining: number;
  countdownRemaining: number;
  revealRemainingMs: number;
  matchStartedAt: number;
  durationSeconds: number;
  winnerId: string | null;
  stageAnswers: Map<string, StageResult>;
  lastReveal: {
    stage: number;
    correctIndex: number;
    explanation: string;
    results: StageResult[];
  } | null;
  tickTimer: NodeJS.Timeout | null;
  disconnectTimers: Map<string, NodeJS.Timeout>;
}

const MULTIPLAYER_STAGE_TIMES = [25, 22, 20, 18, 16, 15, 13, 12, 10, 15];

const PROFANITY_WORDS = [
  'anjing',
  'babi',
  'bangsat',
  'bajingan',
  'brengsek',
  'goblok',
  'tolol',
  'idiot',
  'bego',
  'kampret',
  'kontol',
  'memek',
  'ngentot',
  'jancok',
  'asu',
  'fuck',
  'shit',
  'bitch',
  'asshole',
];

function sanitizeChatText(input: string): string {
  let out = input.trim().slice(0, 480);
  for (const word of PROFANITY_WORDS) {
    const regex = new RegExp(`\\b${word}\\b`, 'gi');
    out = out.replace(regex, '*'.repeat(word.length));
  }
  return out;
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function sanitizeAvatar(raw: unknown): AvatarConfig {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_AVATAR_CONFIG };
  const r = raw as Partial<AvatarConfig>;
  return {
    avatarModel: r.avatarModel === 'female' ? 'female' : 'male',
    hairStyle: r.hairStyle || DEFAULT_AVATAR_CONFIG.hairStyle,
    jerseyStyle: r.jerseyStyle || DEFAULT_AVATAR_CONFIG.jerseyStyle,
    jerseyNumber:
      typeof r.jerseyNumber === 'number' &&
      r.jerseyNumber >= 1 &&
      r.jerseyNumber <= 99
        ? Math.round(r.jerseyNumber)
        : 10,
    teamColor:
      typeof r.teamColor === 'string' && r.teamColor.startsWith('#')
        ? r.teamColor.slice(0, 16)
        : DEFAULT_AVATAR_CONFIG.teamColor,
    cleatColor:
      typeof r.cleatColor === 'string' && r.cleatColor.startsWith('#')
        ? r.cleatColor.slice(0, 16)
        : DEFAULT_AVATAR_CONFIG.cleatColor,
    profileFrame: r.profileFrame || 'standard',
  };
}

export function attachWebSocketHub(httpServer: HttpServer): void {
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });
  const sessions = new Map<WebSocket, ClientSession>();
  const userSockets = new Map<string, Set<WebSocket>>();
  const rooms = new Map<string, MultiplayerRoom>();
  const matchmakingQueue: Array<{
    uid: string;
    subjectId: SubjectId | 'any';
    joinedAt: number;
  }> = [];

  function sendJson(ws: WebSocket, payload: unknown): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  function broadcastToUser(uid: string, payload: unknown): void {
    const sockets = userSockets.get(uid);
    if (!sockets) return;
    for (const sock of sockets) {
      sendJson(sock, payload);
    }
  }

  function serializeRoom(room: MultiplayerRoom) {
    const q =
      room.status === 'playing' || room.status === 'revealing'
        ? room.deck[room.currentStage - 1]
        : null;

    return {
      code: room.code,
      hostUid: room.hostUid,
      subjectId: room.subjectId,
      subjectName: room.subjectName,
      status: room.status,
      players: room.players,
      readyUids: Array.from(room.readyUids),
      currentStage: room.currentStage,
      totalStages: 10,
      timeLimit: room.timeLimit,
      timeRemaining: room.timeRemaining,
      countdownRemaining: room.countdownRemaining,
      durationSeconds: room.durationSeconds,
      winnerId: room.winnerId,
      question: q
        ? {
            id: q.id,
            prompt: q.prompt,
            options: q.options,
            difficulty: q.difficulty,
          }
        : null,
      lastReveal: room.lastReveal,
    };
  }

  function broadcastRoom(room: MultiplayerRoom): void {
    const payload = {
      type: 'match:state',
      room: serializeRoom(room),
    };
    for (const player of room.players) {
      broadcastToUser(player.uid, payload);
    }
  }

  function clearRoomTimer(room: MultiplayerRoom): void {
    if (room.tickTimer) {
      clearInterval(room.tickTimer);
      room.tickTimer = null;
    }
  }

  function finalizeMatch(room: MultiplayerRoom): void {
    clearRoomTimer(room);
    room.status = 'finished';
    room.durationSeconds = Math.max(
      1,
      Math.round((Date.now() - room.matchStartedAt) / 1000)
    );
    const [p1, p2] = room.players;
    if (p1 && p2) {
      if (p1.score > p2.score) room.winnerId = p1.uid;
      else if (p2.score > p1.score) room.winnerId = p2.uid;
      else room.winnerId = 'draw';
    } else if (p1) {
      room.winnerId = p1.uid;
    }
    broadcastRoom(room);
  }

  function beginStage(room: MultiplayerRoom, stageNum: number): void {
    room.status = 'playing';
    room.currentStage = stageNum;
    room.timeLimit = MULTIPLAYER_STAGE_TIMES[stageNum - 1] || 15;
    room.timeRemaining = room.timeLimit;
    room.stageAnswers.clear();
    room.lastReveal = null;
    for (const p of room.players) {
      p.stage = stageNum;
      p.answeredCurrent = false;
      p.lastAnswerCorrect = null;
    }
    broadcastRoom(room);
  }

  function enterRevealPhase(room: MultiplayerRoom): void {
    const q = room.deck[room.currentStage - 1];
    if (!q) {
      finalizeMatch(room);
      return;
    }

    const results: StageResult[] = room.players.map((p) => {
      const existing = room.stageAnswers.get(p.uid);
      if (existing) return existing;
      p.answeredCurrent = true;
      p.lastAnswerCorrect = false;
      return {
        uid: p.uid,
        selectedIndex: null,
        correct: false,
        pointsEarned: 0,
      };
    });

    room.status = 'revealing';
    room.revealRemainingMs = 2000;
    room.lastReveal = {
      stage: room.currentStage,
      correctIndex: q.correctIndex,
      explanation: q.explanation,
      results,
    };
    broadcastRoom(room);
  }

  function startMatchLoop(room: MultiplayerRoom): void {
    clearRoomTimer(room);
    room.status = 'countdown';
    room.countdownRemaining = 3;
    room.winnerId = null;
    room.lastReveal = null;
    room.durationSeconds = 0;
    room.deck = buildSessionQuestions(room.subjectId).slice(0, 10);
    for (const p of room.players) {
      p.score = 0;
      p.stage = 1;
      p.correctCount = 0;
      p.answeredCurrent = false;
      p.lastAnswerCorrect = null;
      p.rematchReady = false;
    }
    broadcastRoom(room);

    room.tickTimer = setInterval(() => {
      if (room.status === 'countdown') {
        room.countdownRemaining -= 1;
        if (room.countdownRemaining <= 0) {
          room.matchStartedAt = Date.now();
          beginStage(room, 1);
        } else {
          broadcastRoom(room);
        }
        return;
      }

      if (room.status === 'playing') {
        room.timeRemaining = Math.max(0, room.timeRemaining - 1);
        if (room.timeRemaining <= 0) {
          enterRevealPhase(room);
        } else {
          broadcastRoom(room);
        }
        return;
      }

      if (room.status === 'revealing') {
        room.revealRemainingMs -= 1000;
        if (room.revealRemainingMs <= 0) {
          if (room.currentStage >= 10) {
            finalizeMatch(room);
          } else {
            beginStage(room, room.currentStage + 1);
          }
        }
      }
    }, 1000);
  }

  function removeFromQueue(uid: string): void {
    const idx = matchmakingQueue.findIndex((item) => item.uid === uid);
    if (idx !== -1) {
      matchmakingQueue.splice(idx, 1);
    }
  }

  function findActiveRoomForUser(uid: string): MultiplayerRoom | undefined {
    for (const room of rooms.values()) {
      if (room.players.some((p) => p.uid === uid)) {
        return room;
      }
    }
    return undefined;
  }

  function cleanupRoomIfEmpty(room: MultiplayerRoom): void {
    const anyConnected = room.players.some((p) => p.connected);
    if (!anyConnected && room.players.length === 0) {
      clearRoomTimer(room);
      rooms.delete(room.code);
    }
  }

  function createPlayerState(session: ClientSession): MultiplayerPlayerState {
    return {
      uid: session.uid,
      displayName: session.displayName,
      username: session.username,
      avatar: session.avatar,
      score: 0,
      stage: 1,
      correctCount: 0,
      answeredCurrent: false,
      lastAnswerCorrect: null,
      connected: true,
      rematchReady: false,
    };
  }

  function tryPairQueue(): void {
    if (matchmakingQueue.length < 2) return;

    for (let i = 0; i < matchmakingQueue.length; i++) {
      for (let j = i + 1; j < matchmakingQueue.length; j++) {
        const a = matchmakingQueue[i];
        const b = matchmakingQueue[j];
        if (a.uid === b.uid) continue;

        const compatible =
          a.subjectId === 'any' ||
          b.subjectId === 'any' ||
          a.subjectId === b.subjectId;

        if (!compatible) continue;

        matchmakingQueue.splice(j, 1);
        matchmakingQueue.splice(i, 1);

        const sessA = Array.from(sessions.values()).find(
          (s) => s.uid === a.uid && s.authenticated
        );
        const sessB = Array.from(sessions.values()).find(
          (s) => s.uid === b.uid && s.authenticated
        );
        if (!sessA || !sessB) return;

        const chosenSubject: SubjectId =
          a.subjectId !== 'any'
            ? a.subjectId
            : b.subjectId !== 'any'
              ? b.subjectId
              : 'pengetahuan_umum';
        const subjectInfo = getSubjectById(chosenSubject);

        let code = generateRoomCode();
        while (rooms.has(code)) code = generateRoomCode();

        const room: MultiplayerRoom = {
          code,
          hostUid: sessA.uid,
          subjectId: chosenSubject,
          subjectName: subjectInfo?.name || 'Pengetahuan Umum',
          status: 'waiting',
          players: [createPlayerState(sessA), createPlayerState(sessB)],
          readyUids: new Set([sessA.uid, sessB.uid]),
          deck: [],
          currentStage: 1,
          timeLimit: 25,
          timeRemaining: 25,
          countdownRemaining: 3,
          revealRemainingMs: 0,
          matchStartedAt: 0,
          durationSeconds: 0,
          winnerId: null,
          stageAnswers: new Map(),
          lastReveal: null,
          tickTimer: null,
          disconnectTimers: new Map(),
        };

        rooms.set(code, room);
        sessA.roomCode = code;
        sessB.roomCode = code;
        startMatchLoop(room);
        return;
      }
    }
  }

  wss.on('connection', (ws) => {
    const session: ClientSession = {
      ws,
      authenticated: false,
      uid: '',
      displayName: 'Pemain',
      username: 'pemain',
      role: 'student',
      avatar: { ...DEFAULT_AVATAR_CONFIG },
      channels: new Set(['global']),
      lastChatAt: 0,
      lastChatText: '',
      roomCode: null,
    };
    sessions.set(ws, session);

    ws.on('message', async (rawData) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(rawData.toString('utf8')) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = msg.type;
      if (typeof type !== 'string') return;

      // 1. Authentication Handshake
      if (type === 'auth') {
        const token = typeof msg.token === 'string' ? msg.token : '';
        try {
          const verified = await verifyFirebaseToken(token);
          if (!verified.emailVerified) {
            sendJson(ws, {
              type: 'auth:error',
              error: 'Akun email belum terverifikasi.',
            });
            return;
          }

          session.authenticated = true;
          session.uid = verified.uid;
          const profile =
            msg.profile && typeof msg.profile === 'object'
              ? (msg.profile as Record<string, unknown>)
              : {};
          session.displayName =
            typeof profile.displayName === 'string' &&
            profile.displayName.trim()
              ? profile.displayName.trim().slice(0, 60)
              : verified.name;
          session.username =
            typeof profile.username === 'string' && profile.username.trim()
              ? profile.username.trim().slice(0, 32)
              : verified.name.toLowerCase().replace(/[^a-z0-9]/g, '');
          session.role =
            profile.role === 'teacher' && verified.isAdmin
              ? 'teacher'
              : profile.role === 'teacher'
                ? 'teacher'
                : 'student';
          session.avatar = sanitizeAvatar(profile);

          if (!userSockets.has(session.uid)) {
            userSockets.set(session.uid, new Set());
          }
          userSockets.get(session.uid)!.add(ws);

          sendJson(ws, { type: 'auth:ok', uid: session.uid });

          // Automatic reconnect to active multiplayer room if present
          const activeRoom = findActiveRoomForUser(session.uid);
          if (activeRoom && activeRoom.status !== 'finished') {
            const p = activeRoom.players.find((pl) => pl.uid === session.uid);
            if (p) {
              p.connected = true;
              session.roomCode = activeRoom.code;
              const timer = activeRoom.disconnectTimers.get(session.uid);
              if (timer) {
                clearTimeout(timer);
                activeRoom.disconnectTimers.delete(session.uid);
              }
              broadcastRoom(activeRoom);
            }
          }
        } catch {
          sendJson(ws, {
            type: 'auth:error',
            error: 'Autentikasi WebSocket gagal.',
          });
        }
        return;
      }

      if (!session.authenticated) {
        sendJson(ws, {
          type: 'ws:error',
          error: 'Silakan autentikasi terlebih dahulu.',
        });
        return;
      }

      // 2. Real-Time Chat Handlers
      if (type === 'chat:join') {
        const channelKey =
          typeof msg.channelKey === 'string' ? msg.channelKey.slice(0, 160) : '';
        if (channelKey) session.channels.add(channelKey);
        return;
      }

      if (type === 'chat:leave') {
        const channelKey =
          typeof msg.channelKey === 'string' ? msg.channelKey : '';
        if (channelKey) session.channels.delete(channelKey);
        return;
      }

      if (type === 'chat:send') {
        const now = Date.now();
        if (now - session.lastChatAt < 1200) {
          sendJson(ws, {
            type: 'chat:error',
            error: 'Terlalu cepat mengirim pesan. Tunggu sebentar untuk mencegah spam.',
          });
          return;
        }

        const rawText = typeof msg.text === 'string' ? msg.text : '';
        const sanitized = sanitizeChatText(rawText);
        if (!sanitized) {
          sendJson(ws, {
            type: 'chat:error',
            error: 'Pesan tidak boleh kosong.',
          });
          return;
        }

        if (
          sanitized.toLowerCase() === session.lastChatText.toLowerCase() &&
          now - session.lastChatAt < 6000
        ) {
          sendJson(ws, {
            type: 'chat:error',
            error: 'Hindari mengirim pesan berulang yang sama.',
          });
          return;
        }

        session.lastChatAt = now;
        session.lastChatText = sanitized;

        const channelType: ChatChannelType =
          msg.channelType === 'class' ||
          msg.channelType === 'challenge' ||
          msg.channelType === 'private'
            ? msg.channelType
            : 'global';
        const channelKey =
          typeof msg.channelKey === 'string' && msg.channelKey
            ? msg.channelKey.slice(0, 160)
            : 'global';
        const recipientId =
          typeof msg.recipientId === 'string' ? msg.recipientId : undefined;
        const messageId =
          typeof msg.messageId === 'string' && msg.messageId
            ? msg.messageId
            : `msg_${now}_${Math.random().toString(36).slice(2, 8)}`;

        const payload = {
          type: 'chat:message',
          message: {
            id: messageId,
            channelType,
            channelKey,
            senderId: session.uid,
            senderName: session.displayName,
            senderRole: session.role,
            recipientId,
            text: sanitized,
            deleted: false,
            createdAt: new Date().toISOString(),
          },
        };

        if (channelType === 'private' && recipientId) {
          broadcastToUser(session.uid, payload);
          broadcastToUser(recipientId, payload);
        } else {
          for (const client of sessions.values()) {
            if (client.authenticated && client.channels.has(channelKey)) {
              sendJson(client.ws, payload);
            }
          }
        }
        return;
      }

      if (type === 'chat:moderate') {
        const messageId =
          typeof msg.messageId === 'string' ? msg.messageId : '';
        if (messageId && session.role === 'teacher') {
          for (const client of sessions.values()) {
            if (client.authenticated) {
              sendJson(client.ws, { type: 'chat:deleted', messageId });
            }
          }
        }
        return;
      }

      // 3. Multiplayer 1v1 Handlers
      if (type === 'match:create') {
        removeFromQueue(session.uid);
        const subjectId = (
          typeof msg.subjectId === 'string' && getSubjectById(msg.subjectId)
            ? msg.subjectId
            : 'ppkn'
        ) as SubjectId;
        const subjectInfo = getSubjectById(subjectId)!;

        let code = generateRoomCode();
        while (rooms.has(code)) code = generateRoomCode();

        const room: MultiplayerRoom = {
          code,
          hostUid: session.uid,
          subjectId,
          subjectName: subjectInfo.name,
          status: 'waiting',
          players: [createPlayerState(session)],
          readyUids: new Set(),
          deck: [],
          currentStage: 1,
          timeLimit: 25,
          timeRemaining: 25,
          countdownRemaining: 3,
          revealRemainingMs: 0,
          matchStartedAt: 0,
          durationSeconds: 0,
          winnerId: null,
          stageAnswers: new Map(),
          lastReveal: null,
          tickTimer: null,
          disconnectTimers: new Map(),
        };
        rooms.set(code, room);
        session.roomCode = code;
        broadcastRoom(room);
        return;
      }

      if (type === 'match:join') {
        removeFromQueue(session.uid);
        const code =
          typeof msg.roomCode === 'string'
            ? msg.roomCode.trim().toUpperCase()
            : '';
        const room = rooms.get(code);
        if (!room) {
          sendJson(ws, {
            type: 'match:error',
            error: `Room dengan kode "${code}" tidak ditemukan atau sudah berakhir.`,
          });
          return;
        }

        const existingPlayer = room.players.find((p) => p.uid === session.uid);
        if (existingPlayer) {
          existingPlayer.connected = true;
          existingPlayer.avatar = session.avatar;
          existingPlayer.displayName = session.displayName;
          session.roomCode = room.code;
          const timer = room.disconnectTimers.get(session.uid);
          if (timer) {
            clearTimeout(timer);
            room.disconnectTimers.delete(session.uid);
          }
          broadcastRoom(room);
          return;
        }

        if (room.players.length >= 2 || room.status !== 'waiting') {
          sendJson(ws, {
            type: 'match:error',
            error: 'Room sudah penuh atau pertandingan sedang berlangsung.',
          });
          return;
        }

        room.players.push(createPlayerState(session));
        session.roomCode = room.code;
        broadcastRoom(room);
        return;
      }

      if (type === 'match:queue') {
        const subjectParam =
          typeof msg.subjectId === 'string' &&
          (msg.subjectId === 'any' || getSubjectById(msg.subjectId))
            ? (msg.subjectId as SubjectId | 'any')
            : 'any';
        removeFromQueue(session.uid);
        matchmakingQueue.push({
          uid: session.uid,
          subjectId: subjectParam,
          joinedAt: Date.now(),
        });
        sendJson(ws, {
          type: 'match:queued',
          subjectId: subjectParam,
          queueCount: matchmakingQueue.length,
        });
        tryPairQueue();
        return;
      }

      if (type === 'match:cancel_queue') {
        removeFromQueue(session.uid);
        sendJson(ws, { type: 'match:queue_cancelled' });
        return;
      }

      if (type === 'match:set_subject') {
        const code =
          typeof msg.roomCode === 'string' ? msg.roomCode.toUpperCase() : '';
        const room = rooms.get(code);
        if (!room || room.hostUid !== session.uid || room.status !== 'waiting') {
          return;
        }
        const subjectId =
          typeof msg.subjectId === 'string' && getSubjectById(msg.subjectId)
            ? (msg.subjectId as SubjectId)
            : room.subjectId;
        room.subjectId = subjectId;
        room.subjectName = getSubjectById(subjectId)?.name || room.subjectName;
        room.readyUids.clear();
        broadcastRoom(room);
        return;
      }

      if (type === 'match:ready') {
        const code =
          typeof msg.roomCode === 'string' ? msg.roomCode.toUpperCase() : '';
        const room = rooms.get(code);
        if (!room || room.status !== 'waiting') return;
        if (!room.players.some((p) => p.uid === session.uid)) return;

        room.readyUids.add(session.uid);
        if (room.players.length === 2 && room.readyUids.size === 2) {
          startMatchLoop(room);
        } else {
          broadcastRoom(room);
        }
        return;
      }

      if (type === 'match:answer') {
        const code =
          typeof msg.roomCode === 'string' ? msg.roomCode.toUpperCase() : '';
        const room = rooms.get(code);
        if (!room || room.status !== 'playing') return;

        const stageNum = typeof msg.stage === 'number' ? msg.stage : -1;
        if (stageNum !== room.currentStage) return;

        const player = room.players.find((p) => p.uid === session.uid);
        if (!player || room.stageAnswers.has(session.uid)) return;

        const selectedIndex =
          typeof msg.selectedIndex === 'number' ? msg.selectedIndex : -1;
        const q = room.deck[room.currentStage - 1];
        if (!q) return;

        const isCorrect = selectedIndex === q.correctIndex;
        const speedRatio =
          room.timeLimit > 0 ? room.timeRemaining / room.timeLimit : 0;
        const pointsEarned = isCorrect
          ? 100 + room.currentStage * 15 + Math.round(speedRatio * 80)
          : 0;

        if (isCorrect) {
          player.score += pointsEarned;
          player.correctCount += 1;
        }
        player.answeredCurrent = true;
        player.lastAnswerCorrect = isCorrect;

        room.stageAnswers.set(session.uid, {
          uid: session.uid,
          selectedIndex,
          correct: isCorrect,
          pointsEarned,
        });

        if (room.stageAnswers.size >= room.players.length) {
          enterRevealPhase(room);
        } else {
          broadcastRoom(room);
        }
        return;
      }

      if (type === 'match:rematch') {
        const code =
          typeof msg.roomCode === 'string' ? msg.roomCode.toUpperCase() : '';
        const room = rooms.get(code);
        if (!room || room.status !== 'finished') return;

        const player = room.players.find((p) => p.uid === session.uid);
        if (!player) return;
        player.rematchReady = true;

        if (
          room.players.length === 2 &&
          room.players.every((p) => p.rematchReady && p.connected)
        ) {
          startMatchLoop(room);
        } else {
          broadcastRoom(room);
        }
        return;
      }

      if (type === 'match:reconnect') {
        const activeRoom = findActiveRoomForUser(session.uid);
        if (activeRoom) {
          const p = activeRoom.players.find((pl) => pl.uid === session.uid);
          if (p) {
            p.connected = true;
            session.roomCode = activeRoom.code;
            const timer = activeRoom.disconnectTimers.get(session.uid);
            if (timer) {
              clearTimeout(timer);
              activeRoom.disconnectTimers.delete(session.uid);
            }
            sendJson(ws, {
              type: 'match:state',
              room: serializeRoom(activeRoom),
            });
          }
        }
        return;
      }

      if (type === 'match:leave') {
        const code =
          typeof msg.roomCode === 'string'
            ? msg.roomCode.toUpperCase()
            : session.roomCode || '';
        const room = rooms.get(code);
        session.roomCode = null;
        if (!room) return;

        if (room.status === 'waiting') {
          room.players = room.players.filter((p) => p.uid !== session.uid);
          room.readyUids.delete(session.uid);
          if (room.hostUid === session.uid && room.players.length > 0) {
            room.hostUid = room.players[0].uid;
          }
          broadcastRoom(room);
          cleanupRoomIfEmpty(room);
        } else if (room.status !== 'finished') {
          const remaining = room.players.find((p) => p.uid !== session.uid);
          clearRoomTimer(room);
          room.status = 'finished';
          room.winnerId = remaining ? remaining.uid : null;
          room.durationSeconds = Math.max(
            1,
            Math.round((Date.now() - room.matchStartedAt) / 1000)
          );
          broadcastRoom(room);
        }
      }
    });

    ws.on('close', () => {
      sessions.delete(ws);
      if (session.uid) {
        const set = userSockets.get(session.uid);
        if (set) {
          set.delete(ws);
          if (set.size === 0) {
            userSockets.delete(session.uid);
            removeFromQueue(session.uid);

            const activeRoom = findActiveRoomForUser(session.uid);
            if (activeRoom) {
              const p = activeRoom.players.find((pl) => pl.uid === session.uid);
              if (p) {
                p.connected = false;
                broadcastRoom(activeRoom);

                if (activeRoom.status === 'waiting') {
                  const timer = setTimeout(() => {
                    activeRoom.players = activeRoom.players.filter(
                      (pl) => pl.uid !== session.uid
                    );
                    activeRoom.readyUids.delete(session.uid);
                    broadcastRoom(activeRoom);
                    cleanupRoomIfEmpty(activeRoom);
                  }, 12000);
                  activeRoom.disconnectTimers.set(session.uid, timer);
                } else if (activeRoom.status !== 'finished') {
                  // 45s reconnect grace period before awarding forfeit
                  const timer = setTimeout(() => {
                    if (
                      activeRoom.status !== 'finished' &&
                      !p.connected
                    ) {
                      const other = activeRoom.players.find(
                        (pl) => pl.uid !== session.uid
                      );
                      clearRoomTimer(activeRoom);
                      activeRoom.status = 'finished';
                      activeRoom.winnerId = other ? other.uid : null;
                      activeRoom.durationSeconds = Math.max(
                        1,
                        Math.round(
                          (Date.now() - activeRoom.matchStartedAt) / 1000
                        )
                      );
                      broadcastRoom(activeRoom);
                    }
                  }, 45000);
                  activeRoom.disconnectTimers.set(session.uid, timer);
                }
              }
            }
          }
        }
      }
    });
  });
}
