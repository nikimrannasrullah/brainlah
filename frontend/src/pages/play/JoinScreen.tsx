import { motion } from 'framer-motion';
import { LogIn } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { NICKNAME_MAX_LENGTH, ROOM_CODE_LENGTH, type Language } from '@shared/constants';
import { LangToggle } from '../../components/LangToggle';
import { Logo } from '../../components/Logo';
import { useT } from '../../hooks/useLang';
import { api } from '../../services/api';
import { storage } from '../../services/storage';
import { emitAck } from '../../sockets/socket';

interface RoomInfo {
  code: string;
  language: Language;
  playerCount: number;
  maxPlayers: number;
}

export function JoinScreen({
  initialCode,
  lang,
  onLangChange,
  onJoined,
}: {
  initialCode: string;
  lang: Language;
  onLangChange: (l: Language) => void;
  onJoined: (s: { roomCode: string; sessionToken: string; playerId: string; nickname: string }) => void;
}) {
  const { t, te } = useT(lang);
  const [code, setCode] = useState(initialCode);
  const [nickname, setNickname] = useState(storage.getNickname());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [room, setRoom] = useState<RoomInfo | null>(null);
  const nickRef = useRef<HTMLInputElement>(null);

  // Look the room up as soon as a full code is entered, so we can show it and use its language.
  useEffect(() => {
    setRoom(null);
    if (code.length < ROOM_CODE_LENGTH) return;
    let cancelled = false;
    api<RoomInfo>(`/rooms/${encodeURIComponent(code)}`)
      .then((info) => {
        if (cancelled) return;
        setRoom(info);
        setError(null);
        if (info.language !== lang) onLangChange(info.language);
        nickRef.current?.focus();
      })
      .catch(() => !cancelled && setError(te('ROOM_NOT_FOUND')));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nick = nickname.trim();
    if (code.length < 3) return setError(te('ROOM_NOT_FOUND'));
    if (nick.length < 2) return setError(te('NICKNAME_TOO_SHORT'));
    setBusy(true);
    setError(null);
    const res = await emitAck<{ playerId: string; sessionToken: string; roomCode: string; nickname: string }>('join_room', {
      roomCode: code,
      nickname: nick,
    });
    setBusy(false);
    if (!res.ok || !res.data) return setError(te(res.code, res.error));
    onJoined({ roomCode: res.data.roomCode, sessionToken: res.data.sessionToken, playerId: res.data.playerId, nickname: res.data.nickname });
  };

  return (
    <div className="flex flex-1 flex-col px-5 pt-5 pb-8">
      <div className="flex justify-end">
        <LangToggle value={lang} onChange={onLangChange} />
      </div>
      <div className="mt-8 mb-10 flex justify-center">
        <Logo size="lg" animate />
      </div>
      <motion.form initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} onSubmit={submit} className="card flex flex-col gap-4 p-5">
        <label className="flex flex-col gap-2">
          <span className="label">{t('enterRoomCode')}</span>
          <input
            className="input tabular text-center text-3xl font-black tracking-[0.3em] uppercase"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8))}
            placeholder="ABCDE"
            autoCapitalize="characters"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            inputMode="text"
            aria-label={t('enterRoomCode')}
            data-testid="room-input"
          />
        </label>
        {room && (
          <p className="-mt-2 text-center text-sm text-muted">
            {room.playerCount} / {room.maxPlayers} {t('players').toLowerCase()} · {room.language === 'en' ? 'English' : 'Bahasa Melayu'}
          </p>
        )}
        <label className="flex flex-col gap-2">
          <span className="label">{t('enterNickname')}</span>
          <input
            ref={nickRef}
            className="input text-xl font-semibold"
            value={nickname}
            onChange={(e) => setNickname(e.target.value.slice(0, NICKNAME_MAX_LENGTH))}
            maxLength={NICKNAME_MAX_LENGTH}
            autoComplete="nickname"
            enterKeyHint="go"
            aria-label={t('enterNickname')}
            data-testid="nickname-input"
          />
        </label>
        {error && <p className="text-center text-sm font-semibold text-error" role="alert">{error}</p>}
        <button type="submit" className="btn btn-primary py-4 text-xl" disabled={busy} data-testid="join-button">
          <LogIn size={22} /> {busy ? t('joining') : t('join')}
        </button>
      </motion.form>
    </div>
  );
}
