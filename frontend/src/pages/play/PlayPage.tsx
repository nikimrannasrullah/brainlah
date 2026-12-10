// Mobile player controller (route "/play").
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { Language } from '@shared/constants';
import type { PlayerRoomView } from '@shared/types';
import { ConnectionBanner } from '../../components/ConnectionBanner';
import { Spinner } from '../../components/Spinner';
import { useConnection } from '../../hooks/useConnection';
import { useT } from '../../hooks/useLang';
import { useRoomState } from '../../hooks/useRoomState';
import type { StringKey } from '../../i18n/strings';
import { storage } from '../../services/storage';
import { emitAck, getSocket } from '../../sockets/socket';
import { JoinScreen } from './JoinScreen';
import { MessageScreen } from './MessageScreen';
import { PlayerGame } from './PlayerGame';
import { usePlayerSound } from '../../audio/useSound';

export default function PlayPage() {
  const [params, setParams] = useSearchParams();
  const roomParam = (params.get('room') ?? '').toUpperCase();
  const { view, setView, offsetRef } = useRoomState<PlayerRoomView>();
  const connected = useConnection();
  usePlayerSound(view);
  const [preLang, setPreLang] = useState<Language>(storage.getLang());
  const [restoring, setRestoring] = useState(() => {
    const s = storage.getPlayer();
    return !!s && (!roomParam || s.roomCode === roomParam);
  });
  const [ended, setEnded] = useState<StringKey | null>(null);
  const lang = view?.settings.language ?? preLang;
  const { t } = useT(lang);
  const sessionRef = useRef(storage.getPlayer());

  const clearSession = useCallback(() => {
    sessionRef.current = null;
    storage.setPlayer(null);
  }, []);

  const reconnect = useCallback(async () => {
    const s = sessionRef.current;
    if (!s) return false;
    const res = await emitAck('reconnect_player', { roomCode: s.roomCode, sessionToken: s.sessionToken });
    if (!res.ok && res.code !== 'CONNECTION_ERROR' && res.code !== 'RATE_LIMITED') {
      clearSession();
      setView(null);
    }
    return res.ok;
  }, [clearSession, setView]);

  // Restore an existing session (page refresh, phone woke up, QR scanned again).
  useEffect(() => {
    if (!restoring) return;
    void reconnect().finally(() => setRestoring(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-attach after the socket reconnects.
  useEffect(() => {
    const s = getSocket();
    const onConnect = () => {
      if (sessionRef.current && view) void reconnect();
    };
    const onKicked = () => {
      clearSession();
      setView(null);
      setEnded('kicked');
    };
    const onClosed = (data: { reason?: string }) => {
      clearSession();
      setView(null);
      setEnded(data?.reason === 'HOST_LEFT' ? 'roomClosedHostLeft' : 'roomClosed');
    };
    const onReplaced = () => {
      setView(null);
      setEnded('sessionReplaced');
    };
    s.on('connect', onConnect);
    s.on('kicked', onKicked);
    s.on('room_closed', onClosed);
    s.on('session_replaced', onReplaced);
    return () => {
      s.off('connect', onConnect);
      s.off('kicked', onKicked);
      s.off('room_closed', onClosed);
      s.off('session_replaced', onReplaced);
    };
  }, [reconnect, clearSession, setView, view]);

  const onJoined = (session: { roomCode: string; sessionToken: string; playerId: string; nickname: string }) => {
    sessionRef.current = session;
    storage.setPlayer(session);
    storage.setNickname(session.nickname);
    setEnded(null);
    if (roomParam !== session.roomCode) setParams({ room: session.roomCode }, { replace: true });
  };

  const leave = async () => {
    await emitAck('leave_room');
    clearSession();
    setView(null);
  };

  const restart = () => {
    setEnded(null);
    setParams({}, { replace: true });
  };

  return (
    <div className="mx-auto flex min-h-full max-w-lg flex-col">
      <ConnectionBanner show={!connected && !!view} text={t('reconnecting')} />
      {restoring ? (
        <div className="grid flex-1 place-items-center">
          <Spinner />
        </div>
      ) : ended ? (
        <MessageScreen lang={lang} message={t(ended)} actionLabel={t('joinAnother')} onAction={restart} />
      ) : view ? (
        <PlayerGame view={view} offsetRef={offsetRef} onLeave={leave} connected={connected} />
      ) : (
        <JoinScreen initialCode={roomParam} lang={preLang} onLangChange={(l) => { setPreLang(l); storage.setLang(l); }} onJoined={onJoined} />
      )}
    </div>
  );
}
