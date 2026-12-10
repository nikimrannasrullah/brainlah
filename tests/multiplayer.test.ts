import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { HostRoomView, PlayerRoomView } from '../shared/types';
import { correctFor, insertTestQuestions, nullHistory, resetDb, startServer, wrongFor, type TestClient } from './helpers';

let srv: Awaited<ReturnType<typeof startServer>>;

beforeAll(async () => {
  await resetDb();
  await insertTestQuestions();
});

beforeEach(async () => {
  if (srv) await srv.stop();
  srv = await startServer({}, nullHistory);
});

afterAll(async () => {
  await srv?.stop();
});

async function hostWithRoom(settings: Record<string, unknown> = {}) {
  const host = await srv.client();
  const res = await host.emit<{ roomCode: string; hostToken: string }>('create_room', { settings });
  expect(res.ok).toBe(true);
  await host.waitFor((v) => v.code === res.data!.roomCode);
  return { host, code: res.data!.roomCode, hostToken: res.data!.hostToken };
}

async function join(code: string, nickname: string) {
  const c = await srv.client();
  const res = await c.emit<{ sessionToken: string; playerId: string }>('join_room', { roomCode: code, nickname });
  return { c, res };
}

describe('rooms and lobby', () => {
  it('creates a room with a QR code built from PUBLIC_URL', async () => {
    const { host, code } = await hostWithRoom();
    const v = host.view as HostRoomView;
    expect(v.state).toBe('WAITING_FOR_PLAYERS');
    expect(v.joinUrl).toBe(`http://quiz.example.test/play?room=${code}`);
    expect(v.qrSvg).toContain('<svg');
    expect(code).toMatch(/^[A-Z2-9]{5}$/);
  });

  it('joins by room code (case-insensitive) and shows players to the host', async () => {
    const { host, code } = await hostWithRoom();
    const { res } = await join(code.toLowerCase(), 'Ali');
    expect(res.ok).toBe(true);
    const v = await host.waitFor((x) => x.players.length === 1);
    expect(v.players[0].nickname).toBe('Ali');
  });

  it('rejects unknown rooms and duplicate nicknames', async () => {
    const { code } = await hostWithRoom();
    expect((await join('ZZZZZ', 'Ali')).res.code).toBe('ROOM_NOT_FOUND');
    await join(code, 'Ali');
    expect((await join(code, 'ali')).res.code).toBe('NICKNAME_TAKEN');
  });

  it('rejects the 31st player', async () => {
    const { code } = await hostWithRoom();
    for (let i = 1; i <= 30; i++) {
      const { res } = await join(code, `Player ${i}`);
      expect(res.ok).toBe(true);
    }
    const { res } = await join(code, 'Player 31');
    expect(res.ok).toBe(false);
    expect(res.code).toBe('ROOM_FULL');
  });

  it('lets the host remove a player', async () => {
    const { host, code } = await hostWithRoom();
    const { c, res } = await join(code, 'Kicked');
    const kick = await host.emit('kick_player', { playerId: res.data!.playerId });
    expect(kick.ok).toBe(true);
    await c.waitForEvent('kicked');
    await host.waitFor((v) => v.players.length === 0);
  });

  it('only the host or the room leader can start, and 2 players are needed', async () => {
    const { host, code } = await hostWithRoom();
    const { c: leader } = await join(code, 'Solo');
    expect((await host.emit('start_game')).code).toBe('NOT_ENOUGH_PLAYERS');
    expect((await leader.emit('start_game')).code).toBe('NOT_ENOUGH_PLAYERS');
    const { c: other } = await join(code, 'Second');
    expect((await other.emit('start_game')).code).toBe('NOT_LEADER');
    expect((await other.emit('update_settings', { settings: { questionCount: 5 } })).code).toBe('NOT_LEADER');
  });

  it('makes the first player the room leader, who can change settings and start from their phone', async () => {
    const { host, code } = await hostWithRoom();
    const a = await join(code, 'First');
    const b = await join(code, 'Second');
    const av = (await a.c.waitFor((v) => v.players.length === 2)) as PlayerRoomView;
    const bv = (await b.c.waitFor((v) => v.players.length === 2)) as PlayerRoomView;
    expect(av.me.isLeader).toBe(true);
    expect(bv.me.isLeader).toBe(false);
    expect(av.leaderId).toBe(a.res.data!.playerId);
    expect((await a.c.emit('update_settings', { settings: { mode: 'TRUE_FALSE_CHALLENGE', questionCount: 5 } })).ok).toBe(true);
    const hv = await host.waitFor((v) => v.settings.mode === 'TRUE_FALSE_CHALLENGE');
    expect(hv.settings.questionCount).toBe(5);
    expect((await a.c.emit('start_game')).ok).toBe(true);
    await host.waitFor((v) => v.state === 'STARTING' || v.state === 'QUESTION_ACTIVE');
  });

  it('passes leadership to the next player when the leader leaves', async () => {
    const { host, code } = await hostWithRoom();
    const a = await join(code, 'First');
    const b = await join(code, 'Second');
    await join(code, 'Third');
    await host.waitFor((v) => v.players.length === 3);
    expect((await a.c.emit('leave_room')).ok).toBe(true);
    const v = await host.waitFor((x) => x.players.length === 2);
    expect(v.leaderId).toBe(b.res.data!.playerId);
    expect((await b.c.emit('update_settings', { settings: { questionCount: 5 } })).ok).toBe(true);
  });

  it('rejects invalid socket events', async () => {
    const { host } = await hostWithRoom();
    expect((await host.emit('update_settings', { settings: { maxPlayers: 99 } })).code).toBe('INVALID_REQUEST');
    expect((await host.emit('update_settings', { settings: { hacked: true } })).code).toBe('INVALID_REQUEST');
    expect((await host.emit('join_room', 'nonsense')).code).toBe('INVALID_REQUEST');
  });

  it('restores a player session on reconnect without duplicating', async () => {
    const { host, code } = await hostWithRoom();
    const { c, res } = await join(code, 'Mei');
    c.socket.disconnect();
    await host.waitFor((v) => v.players[0]?.connected === false);
    const c2 = await srv.client();
    const rec = await c2.emit('reconnect_player', { roomCode: code, sessionToken: res.data!.sessionToken });
    expect(rec.ok).toBe(true);
    const v = await host.waitFor((x) => x.players[0]?.connected === true);
    expect(v.players.length).toBe(1);
  });

  it('host can reconnect with its token; room closes after the grace period', async () => {
    const { host, code, hostToken } = await hostWithRoom();
    const { c } = await join(code, 'Abu');
    host.socket.disconnect();
    await c.waitFor((v) => v.hostConnected === false);
    const host2 = await srv.client();
    expect((await host2.emit('host_reconnect', { roomCode: code, hostToken })).ok).toBe(true);
    await c.waitFor((v) => v.hostConnected === true);
    expect((await host2.emit('host_reconnect', { roomCode: code, hostToken: 'x'.repeat(40) })).code).toBe('ROOM_NOT_FOUND');
    host2.socket.disconnect();
    await c.waitForEvent('room_closed', 4000);
  });
});

describe('gameplay', () => {
  async function setupGame(n: number, settings: Record<string, unknown> = {}) {
    const { host, code, hostToken } = await hostWithRoom({ questionCount: 4, difficulties: ['EASY'], ...settings });
    const players: Array<{ c: TestClient; token: string; id: string }> = [];
    for (let i = 0; i < n; i++) {
      const { c, res } = await join(code, `P${i}`);
      players.push({ c, token: res.data!.sessionToken, id: res.data!.playerId });
    }
    await host.waitFor((v) => v.players.length === n);
    return { host, code, hostToken, players };
  }

  it('plays a full mixed-format game with speed scoring and closes when everyone answered', async () => {
    const { host, players } = await setupGame(3);
    expect((await host.emit('start_game')).ok).toBe(true);
    const seenTypes = new Set<string>();
    for (let qi = 0; qi < 4; qi++) {
      const v = await host.waitFor((x) => x.state === 'QUESTION_ACTIVE' && x.question?.index === qi);
      const type = v.question!.type;
      seenTypes.add(type);
      expect(v.question!.text).not.toContain('PENDING');
      // P0 correct fast, P1 wrong, P2 correct
      expect((await players[0].c.emit('submit_answer', { questionIndex: qi, answer: correctFor(type) })).ok).toBe(true);
      expect((await players[1].c.emit('submit_answer', { questionIndex: qi, answer: wrongFor(type) })).ok).toBe(true);
      // Cannot submit twice / change answer
      expect((await players[0].c.emit('submit_answer', { questionIndex: qi, answer: wrongFor(type) })).code).toBe('ALREADY_ANSWERED');
      // Host sees progress but no answers yet
      const mid = await host.waitFor((x) => x.answeredCount === 2);
      expect(mid.reveal).toBeNull();
      expect(mid.state).toBe('QUESTION_ACTIVE');
      expect((await players[2].c.emit('submit_answer', { questionIndex: qi, answer: correctFor(type) })).ok).toBe(true);
      // Question closes immediately once all have answered
      await host.waitFor((x) => x.state !== 'QUESTION_ACTIVE', 1000);
      const reveal = await host.waitFor((x) => x.state === 'ANSWER_REVEAL' && x.question?.index === qi);
      expect(reveal.reveal!.correctCount).toBe(2);
      expect(reveal.reveal!.incorrectCount).toBe(1);
      const p0 = reveal.reveal!.results.find((r) => r.nickname === 'P0')!;
      const p1 = reveal.reveal!.results.find((r) => r.nickname === 'P1')!;
      expect(p0.points).toBeGreaterThanOrEqual(500);
      expect(p0.points).toBeLessThanOrEqual(1000);
      expect(p1.points).toBe(0);
      const pv = (await players[0].c.waitFor((x) => x.state === 'ANSWER_REVEAL' && x.question?.index === qi)) as PlayerRoomView;
      expect(pv.myAnswer.correct).toBe(true);
    }
    expect(seenTypes.size).toBe(4);
    const final = await host.waitFor((x) => x.state === 'FINAL_RESULTS');
    // No separate leaderboard screen between questions: standings ride along with the reveal.
    expect(host.views.some((x) => x.state === 'LEADERBOARD')).toBe(false);
    const board = final.leaderboard;
    expect(board.find((e) => e.nickname === 'P1')!.score).toBe(0);
    expect(board[board.length - 1].nickname).toBe('P1');
    expect(board[0].score).toBeGreaterThan(2000);
    expect(board[0].rank).toBe(1);
  });

  it('never leaks correct answers before the reveal', async () => {
    const { host, players } = await setupGame(2, { questionCount: 4 });
    await host.emit('start_game');
    await host.waitFor((x) => x.state === 'QUESTION_ACTIVE');
    for (let qi = 0; qi < 4; qi++) {
      await host.waitFor((x) => x.state === 'QUESTION_ACTIVE' && x.question?.index === qi);
      const before = [...host.raw, ...players[0].c.raw].filter((r) => r.includes('"QUESTION_ACTIVE"') || r.includes('"QUESTION_LOCKED"'));
      for (const r of before) {
        expect(r).not.toContain('correctAnswer');
        expect(r).not.toContain('"correct":');
        expect(r).not.toContain('Explanation');
        expect(r).not.toContain('"reveal":{');
      }
      for (const p of players) await p.c.emit('submit_answer', { questionIndex: qi, answer: correctFor(host.view!.question!.type) });
      await host.waitFor((x) => x.state === 'ANSWER_REVEAL' || x.state === 'FINAL_RESULTS');
    }
  });

  it('closes on timeout, rejects late submissions and keeps disconnected players in the roster', async () => {
    const { host, players } = await setupGame(2, { questionCount: 1, timeLimit: 5 });
    await host.emit('start_game');
    const v = await host.waitFor((x) => x.state === 'QUESTION_ACTIVE');
    expect(v.rosterCount).toBe(2);
    players[1].c.socket.disconnect();
    await players[0].c.emit('submit_answer', { questionIndex: 0, answer: correctFor(v.question!.type) });
    // Still waiting for the disconnected player
    await new Promise((r) => setTimeout(r, 400));
    expect(host.view!.state).toBe('QUESTION_ACTIVE');
    const closed = await host.waitFor((x) => x.state === 'QUESTION_LOCKED' || x.state === 'ANSWER_REVEAL', 7000);
    expect(closed.state).not.toBe('QUESTION_ACTIVE');
    const late = await players[0].c.emit('submit_answer', { questionIndex: 0, answer: 'x' });
    expect(late.ok).toBe(false);
    const rev = await host.waitFor((x) => x.state === 'ANSWER_REVEAL');
    expect(rev.reveal!.unansweredCount).toBe(1);
  });

  it('rejects malformed answers without locking the player', async () => {
    const { host, players } = await setupGame(2, { questionCount: 4 });
    await host.emit('start_game');
    for (let qi = 0; qi < 4; qi++) {
      const v = await host.waitFor((x) => x.state === 'QUESTION_ACTIVE' && x.question?.index === qi);
      if (v.question!.type === 'NUMERIC_INPUT') {
        expect((await players[0].c.emit('submit_answer', { questionIndex: qi, answer: '2+2' })).code).toBe('INVALID_ANSWER');
        expect((await players[0].c.emit('submit_answer', { questionIndex: qi, answer: '42' })).ok).toBe(true);
      }
      if (v.question!.type === 'MULTIPLE_CHOICE') {
        expect((await players[0].c.emit('submit_answer', { questionIndex: qi, answer: 'z' })).code).toBe('INVALID_ANSWER');
      }
      for (const p of players) await p.c.emit('submit_answer', { questionIndex: qi, answer: correctFor(v.question!.type) });
      await host.waitFor((x) => x.state === 'ANSWER_REVEAL' || x.state === 'FINAL_RESULTS');
    }
  });

  it('True/False Challenge only uses true/false questions; Malay games skip untranslated questions', async () => {
    const { host, players } = await setupGame(2, { mode: 'TRUE_FALSE_CHALLENGE', language: 'ms', questionCount: 5 });
    await host.emit('start_game');
    const v = await host.waitFor((x) => x.state === 'QUESTION_ACTIVE');
    expect(v.question!.total).toBe(1); // only "Langit biru" is approved + translated + TF
    expect(v.question!.type).toBe('TRUE_FALSE');
    expect(v.question!.text).toBe('Langit biru');
    for (const p of players) await p.c.emit('submit_answer', { questionIndex: 0, answer: 'true' });
    const rev = await host.waitFor((x) => x.state === 'ANSWER_REVEAL');
    expect(rev.reveal!.explanation).toBe('Penjelasan');
  });

  it('pauses between questions while the host is away and resumes on reconnect', async () => {
    const { host, code, hostToken, players } = await setupGame(2, { questionCount: 2 });
    await host.emit('start_game');
    const v = await host.waitFor((x) => x.state === 'QUESTION_ACTIVE');
    host.socket.disconnect();
    for (const p of players) await p.c.emit('submit_answer', { questionIndex: 0, answer: correctFor(v.question!.type) });
    const paused = await players[0].c.waitFor((x) => x.paused && x.state === 'QUESTION_LOCKED' && x.phaseEndsAt === null, 3000);
    expect(paused.question!.index).toBe(0);
    const host2 = await srv.client();
    await host2.emit('host_reconnect', { roomCode: code, hostToken });
    await players[0].c.waitFor((x) => x.state === 'ANSWER_REVEAL', 5000);
  });

  it('players cannot submit for other states or modify scores', async () => {
    const { host, players } = await setupGame(2);
    expect((await players[0].c.emit('submit_answer', { questionIndex: 0, answer: 'b' })).code).toBe('NOT_ACCEPTING');
    expect((await players[0].c.emit('submit_answer', { questionIndex: 0, answer: 'b', score: 9999 })).code).toBe('INVALID_REQUEST');
    expect((await players[0].c.emit('host_next')).code).toBe('NOT_HOST');
    expect((await players[0].c.emit('kick_player', { playerId: players[1].id })).code).toBe('NOT_HOST');
    expect(host.view!.players.every((p) => p.score === 0)).toBe(true);
  });

  it('handles many simultaneous submissions consistently', async () => {
    const { host, players } = await setupGame(20, { questionCount: 1 });
    await host.emit('start_game');
    const v = await host.waitFor((x) => x.state === 'QUESTION_ACTIVE');
    const results = await Promise.all(players.map((p) => p.c.emit('submit_answer', { questionIndex: 0, answer: correctFor(v.question!.type) })));
    expect(results.every((r) => r.ok)).toBe(true);
    const rev = await host.waitFor((x) => x.state === 'ANSWER_REVEAL');
    expect(rev.reveal!.correctCount).toBe(20);
    expect(rev.reveal!.results.every((r) => r.points >= 500 && r.points <= 1000)).toBe(true);
  });

  it('play again returns to the lobby with scores reset', async () => {
    const { host, players } = await setupGame(2, { questionCount: 1 });
    await host.emit('start_game');
    const v = await host.waitFor((x) => x.state === 'QUESTION_ACTIVE');
    for (const p of players) await p.c.emit('submit_answer', { questionIndex: 0, answer: correctFor(v.question!.type) });
    await host.waitFor((x) => x.state === 'FINAL_RESULTS');
    expect((await host.emit('play_again')).ok).toBe(true);
    const lobby = await host.waitFor((x) => x.state === 'WAITING_FOR_PLAYERS');
    expect(lobby.players.every((p) => p.score === 0)).toBe(true);
  });
});
