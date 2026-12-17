// The server-authoritative game engine for one room.
// Holds all room and game state in memory, runs timers, validates answers and
// computes scores. It never trusts client timestamps or client-side scores.
import {
  MIN_PLAYERS_TO_START,
  type GameState,
  type Language,
} from '../../../shared/constants';
import type {
  HostRoomView,
  LeaderboardEntry,
  PlayerRoomView,
  PlayerResult,
  PlayerSummary,
  PublicQuestion,
  RevealInfo,
  RoomSettings,
  BaseRoomView,
} from '../../../shared/types';
import { checkAnswer, correctAnswerText, optionText } from '../questions/answerCheck';
import { withShuffledOptions } from '../questions/shuffle';
import type { GameQuestion } from '../questions/types';
import { calculatePoints, rankPlayers } from '../scoring/scoring';
import { nicknameKey } from '../rooms/nickname';
import { secureId, secureToken } from '../rooms/codes';
import { GameError } from './errors';

export interface Player {
  id: string;
  token: string;
  nickname: string;
  socketId: string | null;
  connected: boolean;
  score: number;
  lastPoints: number;
  rank: number | null;
  previousRank: number | null;
  correctCount: number;
  answerCount: number;
  /** Sum of response times (ms) of correct answers; used to break score ties. */
  tieBreak: number;
  joinedAt: number;
  lastSeen: number;
}

interface SubmittedAnswer {
  raw: string;
  display: string;
  receivedAt: number;
  correct: boolean;
  points: number;
}

interface ActiveQuestion {
  q: GameQuestion;
  index: number;
  startedAt: number;
  deadline: number;
  /** Eligible players fixed when the question begins. */
  roster: Set<string>;
  answers: Map<string, SubmittedAnswer>;
  closedAt: number | null;
  closeReason: 'ALL_ANSWERED' | 'TIMEOUT' | 'HOST_ENDED' | null;
  reveal: RevealInfo | null;
}

export interface RoomTimings {
  revealMs: number;
  startCountdownMs: number;
  lockedMs: number;
  hostGraceMs: number;
}

export interface RoomDeps {
  now: () => number;
  pickQuestions: (settings: RoomSettings, exclude: Set<number>) => Promise<GameQuestion[]>;
  countQuestions: (settings: RoomSettings) => Promise<number>;
  onChange: (room: Room) => void;
  onClosed: (room: Room, reason: string) => void;
  history: GameHistorySink;
  timings: RoomTimings;
}

/** Persistence hooks (database writes happen asynchronously and never block gameplay). */
export interface GameHistorySink {
  gameStarted(room: Room): Promise<void>;
  questionClosed(room: Room, question: GameQuestion, index: number, results: Array<{ nickname: string; answer: string | null; correct: boolean; points: number; responseMs: number | null }>): Promise<void>;
  gameFinished(room: Room, status: 'COMPLETED' | 'ABANDONED'): Promise<void>;
}

export class Room {
  readonly id = secureId();
  readonly hostToken = secureToken();
  readonly createdAt: number;
  hostSocketId: string | null = null;
  hostConnected = false;
  hostDisconnectedAt: number | null = null;
  settings: RoomSettings;
  players = new Map<string, Player>();
  state: GameState = 'WAITING_FOR_PLAYERS';
  questions: GameQuestion[] = [];
  current: ActiveQuestion | null = null;
  phaseEndsAt: number | null = null;
  /** A timed phase finished while the host was away; resume when they return. */
  pendingAdvance = false;
  gameId: string | null = null;
  gameNumber = 0;
  usedQuestionIds = new Set<number>();
  joinUrl = '';
  qrSvg = '';
  warning: string | null = null;
  /** Set when join links point at localhost (players' phones cannot reach it). */
  joinWarning: string | null = null;
  availableQuestions: number | null = null;
  /** First player to join; can change settings and start the game from their phone. */
  leaderId: string | null = null;
  lastActivity: number;
  closed = false;

  private phaseTimer: NodeJS.Timeout | null = null;
  private graceTimer: NodeJS.Timeout | null = null;
  private starting = false;

  constructor(
    readonly code: string,
    settings: RoomSettings,
    private readonly deps: RoomDeps,
  ) {
    this.settings = settings;
    this.createdAt = deps.now();
    this.lastActivity = this.createdAt;
  }

  // ───────────────────────── helpers ─────────────────────────

  get language(): Language {
    return this.settings.language;
  }

  get paused(): boolean {
    return !this.hostConnected && this.isInGame();
  }

  isInGame(): boolean {
    return ['STARTING', 'QUESTION_ACTIVE', 'QUESTION_LOCKED', 'ANSWER_REVEAL', 'LEADERBOARD'].includes(this.state);
  }

  connectedPlayerCount(): number {
    let n = 0;
    for (const p of this.players.values()) if (p.connected) n++;
    return n;
  }

  hasActiveConnections(): boolean {
    return this.hostConnected || this.connectedPlayerCount() > 0;
  }

  private touch() {
    this.lastActivity = this.deps.now();
  }

  private changed() {
    this.touch();
    this.deps.onChange(this);
  }

  private clearPhaseTimer() {
    if (this.phaseTimer) clearTimeout(this.phaseTimer);
    this.phaseTimer = null;
  }

  private schedule(ms: number, fn: () => void, showCountdown = true) {
    this.clearPhaseTimer();
    this.phaseEndsAt = showCountdown ? this.deps.now() + ms : null;
    this.phaseTimer = setTimeout(() => {
      this.phaseTimer = null;
      if (this.closed) return;
      fn();
    }, ms);
  }

  // ───────────────────────── host ─────────────────────────

  attachHost(socketId: string) {
    const wasAway = !this.hostConnected && this.hostDisconnectedAt !== null;
    this.hostSocketId = socketId;
    this.hostConnected = true;
    this.hostDisconnectedAt = null;
    if (this.graceTimer) clearTimeout(this.graceTimer);
    this.graceTimer = null;
    if (wasAway && this.pendingAdvance) {
      this.pendingAdvance = false;
      // Give everyone a moment to see the host is back before continuing.
      this.schedule(2000, () => this.advance());
    }
    this.changed();
  }

  detachHost(socketId: string) {
    if (this.hostSocketId !== socketId) return;
    this.hostSocketId = null;
    this.hostConnected = false;
    this.hostDisconnectedAt = this.deps.now();
    if (this.graceTimer) clearTimeout(this.graceTimer);
    this.graceTimer = setTimeout(() => {
      if (!this.hostConnected) this.close('HOST_LEFT');
    }, this.deps.timings.hostGraceMs);
    this.changed();
  }

  hostGraceEndsAt(): number | null {
    return this.hostDisconnectedAt === null ? null : this.hostDisconnectedAt + this.deps.timings.hostGraceMs;
  }

  async updateSettings(patch: Partial<RoomSettings>) {
    if (this.state !== 'WAITING_FOR_PLAYERS' && this.state !== 'FINAL_RESULTS')
      throw new GameError('GAME_IN_PROGRESS', 'Settings can only be changed in the lobby.');
    const next = { ...this.settings, ...patch };
    if (next.maxPlayers < this.players.size)
      throw new GameError('LIMIT_BELOW_PLAYERS', `There are already ${this.players.size} players in the room.`);
    this.settings = next;
    await this.refreshAvailableQuestions();
    this.changed();
  }

  async refreshAvailableQuestions() {
    try {
      this.availableQuestions = await this.deps.countQuestions(this.settings);
    } catch {
      this.availableQuestions = null;
    }
  }

  kickPlayer(playerId: string): Player {
    const p = this.players.get(playerId);
    if (!p) throw new GameError('PLAYER_NOT_FOUND', 'Player not found.');
    this.removePlayer(playerId);
    return p;
  }

  // ───────────────────────── players ─────────────────────────

  addPlayer(nickname: string, maxPlayersCap: number): Player {
    if (this.closed || this.state === 'FINISHED') throw new GameError('ROOM_CLOSED', 'This room has closed.');
    const limit = Math.min(this.settings.maxPlayers, maxPlayersCap);
    if (this.players.size >= limit)
      throw new GameError('ROOM_FULL', `This room is full (${limit}/${limit} players).`);
    const key = nicknameKey(nickname);
    for (const p of this.players.values()) {
      if (nicknameKey(p.nickname) === key) throw new GameError('NICKNAME_TAKEN', 'That nickname is already taken in this room.');
    }
    const now = this.deps.now();
    const player: Player = {
      id: secureId(),
      token: secureToken(),
      nickname,
      socketId: null,
      connected: false,
      score: 0,
      lastPoints: 0,
      rank: null,
      previousRank: null,
      correctCount: 0,
      answerCount: 0,
      tieBreak: 0,
      joinedAt: now,
      lastSeen: now,
    };
    this.players.set(player.id, player);
    if (!this.leaderId) this.leaderId = player.id;
    this.recomputeRanks(false);
    return player;
  }

  findPlayerByToken(token: string): Player | undefined {
    for (const p of this.players.values()) if (p.token === token) return p;
    return undefined;
  }

  attachPlayer(player: Player, socketId: string) {
    player.socketId = socketId;
    player.connected = true;
    player.lastSeen = this.deps.now();
    this.changed();
  }

  detachPlayer(socketId: string): Player | undefined {
    for (const p of this.players.values()) {
      if (p.socketId === socketId) {
        p.socketId = null;
        p.connected = false;
        p.lastSeen = this.deps.now();
        // Disconnected players stay in the question roster and count as unanswered.
        this.changed();
        return p;
      }
    }
    return undefined;
  }

  /** Voluntary leave or kick: the player is removed entirely. */
  removePlayer(playerId: string) {
    const p = this.players.get(playerId);
    if (!p) return;
    this.players.delete(playerId);
    if (this.leaderId === playerId) this.leaderId = this.pickNextLeader();
    if (this.current && this.state === 'QUESTION_ACTIVE') {
      this.current.roster.delete(playerId);
      this.current.answers.delete(playerId);
      this.maybeCloseEarly();
    }
    this.recomputeRanks(false);
    this.changed();
  }

  /** Earliest-joined connected player, or the earliest-joined player if nobody is connected. */
  private pickNextLeader(): string | null {
    const byJoin = [...this.players.values()].sort((a, b) => a.joinedAt - b.joinedAt);
    return (byJoin.find((p) => p.connected) ?? byJoin[0])?.id ?? null;
  }

  isLeader(playerId: string): boolean {
    return this.leaderId === playerId;
  }

  // ───────────────────────── game flow ─────────────────────────

  async startGame() {
    if (this.state !== 'WAITING_FOR_PLAYERS' && this.state !== 'FINAL_RESULTS')
      throw new GameError('GAME_IN_PROGRESS', 'A game is already running.');
    if (this.starting) throw new GameError('GAME_STARTING', 'The game is already starting.');
    if (this.connectedPlayerCount() < MIN_PLAYERS_TO_START)
      throw new GameError('NOT_ENOUGH_PLAYERS', `At least ${MIN_PLAYERS_TO_START} connected players are needed to start.`);

    this.starting = true;
    let questions: GameQuestion[];
    try {
      questions = await this.deps.pickQuestions(this.settings, this.usedQuestionIds);
    } finally {
      this.starting = false;
    }
    if (questions.length === 0)
      throw new GameError('NO_QUESTIONS', 'No approved questions match these settings. Try other categories or difficulties.');

    // Mix up answer positions every game so the correct option isn't predictable.
    this.questions = questions.map((q) => withShuffledOptions(q));
    for (const q of questions) this.usedQuestionIds.add(q.id);
    this.warning =
      questions.length < this.settings.questionCount
        ? `Only ${questions.length} matching questions were available.`
        : null;
    this.resetScores();
    this.gameNumber++;
    this.gameId = secureId();
    this.current = null;
    this.state = 'STARTING';
    void this.deps.history.gameStarted(this).catch(() => undefined);
    this.schedule(this.deps.timings.startCountdownMs, () => this.advance());
    this.changed();
  }

  private resetScores() {
    for (const p of this.players.values()) {
      p.score = 0;
      p.lastPoints = 0;
      p.rank = null;
      p.previousRank = null;
      p.correctCount = 0;
      p.answerCount = 0;
      p.tieBreak = 0;
    }
    this.recomputeRanks(false);
  }

  /** Move to the next phase. Called by timers or by the host's "next" control. */
  advance() {
    if (this.closed) return;
    if (this.paused && this.state !== 'QUESTION_ACTIVE') {
      // Host is away: hold here until they reconnect.
      this.clearPhaseTimer();
      this.phaseEndsAt = null;
      this.pendingAdvance = true;
      this.changed();
      return;
    }
    switch (this.state) {
      case 'STARTING':
      case 'LEADERBOARD':
        this.startQuestion(this.current ? this.current.index + 1 : 0);
        break;
      case 'QUESTION_LOCKED':
        this.reveal();
        break;
      case 'ANSWER_REVEAL':
        // Standings are shown on the reveal screen, so go straight to the next question.
        if (this.current && this.current.index + 1 >= this.questions.length) this.finish();
        else this.startQuestion(this.current ? this.current.index + 1 : 0);
        break;
      default:
        break;
    }
  }

  /** Host pressed "next". Only allowed between questions. */
  hostNext() {
    if (!['STARTING', 'ANSWER_REVEAL', 'LEADERBOARD'].includes(this.state))
      throw new GameError('CANNOT_SKIP', 'Nothing to skip right now.');
    this.pendingAdvance = false;
    this.clearPhaseTimer();
    this.advance();
  }

  private startQuestion(index: number) {
    const q = this.questions[index];
    if (!q) {
      this.finish();
      return;
    }
    const now = this.deps.now();
    const seconds = this.settings.timeLimit > 0 ? this.settings.timeLimit : q.timeLimit;
    this.current = {
      q,
      index,
      startedAt: now,
      deadline: now + seconds * 1000,
      roster: new Set(this.players.keys()),
      answers: new Map(),
      closedAt: null,
      closeReason: null,
      reveal: null,
    };
    for (const p of this.players.values()) p.lastPoints = 0;
    this.state = 'QUESTION_ACTIVE';
    this.pendingAdvance = false;
    // Server-authoritative deadline; a small grace absorbs timer jitter only.
    this.schedule(seconds * 1000 + 50, () => this.closeQuestion('TIMEOUT'), false);
    this.phaseEndsAt = this.current.deadline;
    this.changed();
  }

  submitAnswer(playerId: string, questionIndex: number, raw: unknown): { display: string } {
    const receivedAt = this.deps.now();
    const cur = this.current;
    if (this.state !== 'QUESTION_ACTIVE' || !cur) throw new GameError('NOT_ACCEPTING', 'Answers are not being accepted right now.');
    if (questionIndex !== cur.index) throw new GameError('WRONG_QUESTION', 'That question is no longer active.');
    if (receivedAt > cur.deadline) throw new GameError('TOO_LATE', "Time's up! Your answer arrived too late.");
    if (!cur.roster.has(playerId)) throw new GameError('NOT_IN_ROUND', 'You joined after this question started. Wait for the next one.');
    if (cur.answers.has(playerId)) throw new GameError('ALREADY_ANSWERED', 'You have already answered this question.');

    const result = checkAnswer(cur.q, raw, this.language);
    if (!result.valid) throw new GameError('INVALID_ANSWER', result.error ?? 'Invalid answer.');

    const points = calculatePoints(result.correct, receivedAt, cur.startedAt, cur.deadline);
    cur.answers.set(playerId, {
      raw: String(raw).trim(),
      display: result.display,
      receivedAt,
      correct: result.correct,
      points,
    });
    this.changed();
    this.maybeCloseEarly();
    return { display: result.display };
  }

  private maybeCloseEarly() {
    const cur = this.current;
    if (!cur || this.state !== 'QUESTION_ACTIVE') return;
    for (const id of cur.roster) if (!cur.answers.has(id)) return;
    this.closeQuestion('ALL_ANSWERED');
  }

  private closeQuestion(reason: 'ALL_ANSWERED' | 'TIMEOUT' | 'HOST_ENDED') {
    const cur = this.current;
    if (!cur || this.state !== 'QUESTION_ACTIVE') return;
    this.clearPhaseTimer();
    cur.closedAt = this.deps.now();
    cur.closeReason = reason;
    this.state = 'QUESTION_LOCKED';
    this.schedule(this.deps.timings.lockedMs, () => this.advance(), false);
    this.changed();
  }

  /** Apply scores and publish the correct answer to everyone at the same time. */
  private reveal() {
    const cur = this.current;
    if (!cur) return;
    const lang = this.language;
    const results: PlayerResult[] = [];
    const optionCounts: Record<string, number> = {};
    let correctCount = 0;
    let incorrectCount = 0;
    let unansweredCount = 0;
    const historyRows: Array<{ nickname: string; answer: string | null; correct: boolean; points: number; responseMs: number | null }> = [];

    for (const p of this.players.values()) p.previousRank = p.rank;

    for (const id of cur.roster) {
      const p = this.players.get(id);
      if (!p) continue;
      const a = cur.answers.get(id);
      if (a) {
        p.answerCount++;
        if (a.correct) {
          p.correctCount++;
          p.tieBreak += a.receivedAt - cur.startedAt;
          correctCount++;
        } else incorrectCount++;
        p.score += a.points;
        p.lastPoints = a.points;
        if (cur.q.type === 'MULTIPLE_CHOICE' || cur.q.type === 'TRUE_FALSE') optionCounts[a.raw] = (optionCounts[a.raw] ?? 0) + 1;
      } else {
        p.lastPoints = 0;
        unansweredCount++;
      }
      results.push({
        playerId: p.id,
        nickname: p.nickname,
        answered: !!a,
        answerText: a ? a.display : null,
        correct: !!a?.correct,
        points: a?.points ?? 0,
      });
      historyRows.push({
        nickname: p.nickname,
        answer: a ? a.raw : null,
        correct: !!a?.correct,
        points: a?.points ?? 0,
        responseMs: a ? a.receivedAt - cur.startedAt : null,
      });
    }
    this.recomputeRanks(true);
    results.sort((x, y) => y.points - x.points || x.nickname.localeCompare(y.nickname));

    cur.reveal = {
      correctAnswerText: correctAnswerText(cur.q, lang),
      correctOptionId: cur.q.type === 'MULTIPLE_CHOICE' || cur.q.type === 'TRUE_FALSE' ? cur.q.correctAnswer : null,
      explanation: (lang === 'ms' ? cur.q.explanation.ms : cur.q.explanation.en) ?? cur.q.explanation.en,
      correctCount,
      incorrectCount,
      unansweredCount,
      optionCounts,
      results,
    };
    this.state = 'ANSWER_REVEAL';
    void this.deps.history.questionClosed(this, cur.q, cur.index, historyRows).catch(() => undefined);
    this.schedule(this.deps.timings.revealMs, () => this.advance());
    this.changed();
  }

  private finish() {
    this.clearPhaseTimer();
    this.phaseEndsAt = null;
    this.pendingAdvance = false;
    this.state = 'FINAL_RESULTS';
    void this.deps.history.gameFinished(this, 'COMPLETED').catch(() => undefined);
    this.changed();
  }

  /** Host ends the game early and jumps to the final results. */
  endGame() {
    if (!this.isInGame()) throw new GameError('NO_GAME', 'No game is running.');
    if (this.state === 'QUESTION_ACTIVE' && this.current) {
      // Void the current question: nobody scores for it.
      this.current.answers.clear();
    }
    this.finish();
  }

  /** Back to the lobby with the same players. */
  playAgain() {
    if (this.state !== 'FINAL_RESULTS') throw new GameError('NOT_FINISHED', 'The game has not finished yet.');
    this.state = 'WAITING_FOR_PLAYERS';
    this.current = null;
    this.questions = [];
    this.warning = null;
    this.resetScores();
    this.changed();
  }

  close(reason: string) {
    if (this.closed) return;
    const wasInGame = this.isInGame();
    this.closed = true;
    this.clearPhaseTimer();
    if (this.graceTimer) clearTimeout(this.graceTimer);
    this.graceTimer = null;
    this.state = 'FINISHED';
    this.phaseEndsAt = null;
    if (wasInGame) void this.deps.history.gameFinished(this, 'ABANDONED').catch(() => undefined);
    this.deps.onClosed(this, reason);
  }

  // ───────────────────────── ranking & views ─────────────────────────

  private recomputeRanks(updateRanks: boolean) {
    const ranked = rankPlayers(
      [...this.players.values()].map((p) => ({ id: p.id, score: p.score, tieBreak: p.tieBreak, joinedAt: p.joinedAt })),
    );
    for (const r of ranked) {
      const p = this.players.get(r.id);
      if (p && (updateRanks || p.rank === null)) p.rank = r.rank;
    }
  }

  leaderboard(): LeaderboardEntry[] {
    return rankPlayers(
      [...this.players.values()].map((p) => ({ ...p, id: p.id, score: p.score, tieBreak: p.tieBreak, joinedAt: p.joinedAt })),
    ).map((p) => ({
      playerId: p.id,
      nickname: p.nickname,
      score: p.score,
      rank: p.rank,
      previousRank: p.previousRank,
      lastPoints: p.lastPoints,
      connected: p.connected,
    }));
  }

  private publicQuestion(): PublicQuestion | null {
    const cur = this.current;
    if (!cur || !['QUESTION_ACTIVE', 'QUESTION_LOCKED', 'ANSWER_REVEAL', 'LEADERBOARD'].includes(this.state)) return null;
    const lang = this.language;
    const q = cur.q;
    return {
      index: cur.index,
      total: this.questions.length,
      type: q.type,
      difficulty: q.difficulty,
      categoryName: lang === 'ms' ? q.categoryName.ms : q.categoryName.en,
      text: (lang === 'ms' ? q.text.ms : q.text.en) ?? q.text.en,
      // Option ids and texts only; never which one is correct.
      options: q.type === 'MULTIPLE_CHOICE' ? q.options.map((o) => ({ id: o.id, text: optionText(o, lang) })) : [],
      imageReference: q.imageReference,
      timeLimit: Math.round((cur.deadline - cur.startedAt) / 1000),
      startedAt: cur.startedAt,
      deadline: cur.deadline,
    };
  }

  private baseView(): BaseRoomView {
    const showReveal = this.state === 'ANSWER_REVEAL' || this.state === 'LEADERBOARD';
    const players: PlayerSummary[] = [...this.players.values()]
      .sort((a, b) => a.joinedAt - b.joinedAt)
      .map((p) => ({ id: p.id, nickname: p.nickname, connected: p.connected, score: p.score }));
    return {
      roomId: this.id,
      code: this.code,
      state: this.state,
      settings: this.settings,
      joinUrl: this.joinUrl,
      players,
      hostConnected: this.hostConnected,
      paused: this.paused,
      serverNow: this.deps.now(),
      phaseEndsAt: this.phaseEndsAt,
      question: this.publicQuestion(),
      answeredCount: this.current ? this.current.answers.size : 0,
      rosterCount: this.current ? this.current.roster.size : 0,
      reveal: showReveal && this.current?.reveal ? this.current.reveal : null,
      leaderboard: this.leaderboard(),
      gameNumber: this.gameNumber,
      leaderId: this.leaderId,
      availableQuestions: this.availableQuestions,
    };
  }

  hostView(): HostRoomView {
    return {
      ...this.baseView(),
      role: 'host',
      qrSvg: this.qrSvg,
      hostGraceEndsAt: this.hostGraceEndsAt(),
      warning: this.warning,
      joinWarning: this.joinWarning,
    };
  }

  playerView(playerId: string): PlayerRoomView | null {
    const p = this.players.get(playerId);
    if (!p) return null;
    const base = this.baseView();
    const cur = this.current;
    const ans = cur?.answers.get(playerId);
    const revealed = base.reveal !== null;
    return {
      ...base,
      role: 'player',
      me: {
        id: p.id,
        nickname: p.nickname,
        score: p.score,
        rank: p.rank,
        lastPoints: revealed ? p.lastPoints : 0,
        inRoster: cur ? cur.roster.has(playerId) : true,
        isLeader: this.leaderId === playerId,
      },
      myAnswer: {
        submitted: !!ans,
        answerText: ans ? ans.display : null,
        ...(revealed ? { correct: !!ans?.correct, points: ans?.points ?? 0 } : {}),
      },
    };
  }
}
