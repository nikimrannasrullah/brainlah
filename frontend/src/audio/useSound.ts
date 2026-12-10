import { useEffect, useRef, useSyncExternalStore, type MutableRefObject } from 'react';
import type { HostRoomView, PlayerRoomView } from '@shared/types';
import { sound } from './sound';

/** Re-render when sound settings or the unlock state change. */
export function useSoundState() {
  return useSyncExternalStore(
    (fn) => sound.subscribe(fn),
    () => `${sound.settings.music}|${sound.settings.effects}|${sound.settings.volume}|${sound.blocked}`,
  );
}

/** Drives music and effects on the TV from the room state. */
export function useHostSound(view: HostRoomView | null, offsetRef: MutableRefObject<number>) {
  const prev = useRef<HostRoomView | null>(null);

  // Music follows the game phase.
  const musicState = view ? (view.paused ? 'PAUSED' : view.state) : null;
  useEffect(() => {
    switch (musicState) {
      case 'WAITING_FOR_PLAYERS':
        return sound.playMusic('lobby');
      case 'QUESTION_ACTIVE':
        return sound.playMusic('question');
      case 'QUESTION_LOCKED':
      case 'ANSWER_REVEAL':
      case 'LEADERBOARD':
        return sound.playMusic('lobby', 0.6);
      default:
        return sound.stopMusic();
    }
  }, [musicState]);

  // Stop the music when leaving the host page.
  useEffect(() => () => sound.stopMusic(), []);

  // One-off effects on transitions.
  useEffect(() => {
    const p = prev.current;
    prev.current = view;
    if (!view || !p || p.code !== view.code) return;
    if (view.state === 'WAITING_FOR_PLAYERS' && view.players.length > p.players.length) sound.join();
    if (view.state === 'STARTING' && p.state !== 'STARTING') sound.start();
    if (view.state === 'QUESTION_ACTIVE' && p.state === 'QUESTION_ACTIVE' && view.answeredCount > p.answeredCount) sound.pop();
    if (p.state === 'QUESTION_ACTIVE' && view.state !== 'QUESTION_ACTIVE' && view.state !== 'FINAL_RESULTS') {
      if (p.answeredCount < p.rosterCount && view.answeredCount < view.rosterCount) sound.timeUp();
      else sound.allAnswered();
    }
    if (view.state === 'ANSWER_REVEAL' && p.state !== 'ANSWER_REVEAL') setTimeout(() => sound.reveal(), 250);
    if (view.state === 'FINAL_RESULTS' && p.state !== 'FINAL_RESULTS') {
      sound.stopMusic();
      sound.fanfare();
      setTimeout(() => {
        if (prev.current?.state === 'FINAL_RESULTS') sound.playMusic('lobby', 0.7);
      }, 3500);
    }
  }, [view]);

  // Countdown beeps before the first question, ticks and tension in the last 5 seconds.
  const phase = view && !view.paused ? view.state : null;
  const target = phase === 'STARTING' ? view!.phaseEndsAt : phase === 'QUESTION_ACTIVE' ? view!.question?.deadline ?? null : null;
  useEffect(() => {
    if (!target) return;
    let last = -1;
    const id = setInterval(() => {
      const left = Math.ceil((target - (Date.now() + offsetRef.current)) / 1000);
      if (left === last || left < 1) return;
      last = left;
      if (phase === 'STARTING') {
        if (left <= 3) sound.countdown();
      } else if (left <= 5) {
        sound.setTension(true);
        sound.tick(left <= 3);
      }
    }, 100);
    return () => {
      clearInterval(id);
      sound.setTension(false);
    };
  }, [phase, target, offsetRef]);

}

/** Short effects on the phone: taps, right/wrong, final placing. */
export function usePlayerSound(view: PlayerRoomView | null) {
  const prev = useRef<PlayerRoomView | null>(null);
  useEffect(() => {
    const p = prev.current;
    prev.current = view;
    if (!view || !p) return;
    if (view.state === 'STARTING' && p.state !== 'STARTING') sound.start();
    if (view.state === 'ANSWER_REVEAL' && p.state !== 'ANSWER_REVEAL' && view.me.inRoster) {
      if (view.myAnswer.correct) sound.correct();
      else sound.wrong();
    }
    if (view.state === 'FINAL_RESULTS' && p.state !== 'FINAL_RESULTS') {
      if (view.me.rank !== null && view.me.rank <= 3) sound.fanfare();
      else sound.allAnswered();
    }
  }, [view]);
}
