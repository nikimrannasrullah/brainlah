// Host / main game screen (route "/"). Creates and runs rooms on the TV or laptop.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Language } from '@shared/constants';
import type { HostRoomView } from '@shared/types';
import { ConnectionBanner } from '../../components/ConnectionBanner';
import { useConnection } from '../../hooks/useConnection';
import { useT } from '../../hooks/useLang';
import { useRoomState } from '../../hooks/useRoomState';
import { storage } from '../../services/storage';
import { emitAck, getSocket } from '../../sockets/socket';
import { HostGame } from './HostGame';
import { HostHome } from './HostHome';
import { useHostSound } from '../../audio/useSound';
import { SoundControl } from '../../components/SoundControl';

export default function HostPage() {
  const { view, setView, offsetRef } = useRoomState<HostRoomView>();
  const connected = useConnection();
  const [uiLang, setUiLang] = useState<Language>(storage.getLang());
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [resumable, setResumable] = useState(storage.getHost());
  const lang = view?.settings.language ?? uiLang;
  const { t, te } = useT(lang);
  const sessionRef = useRef(storage.getHost());
  useHostSound(view, offsetRef);

  const reconnect = useCallback(async () => {
    const s = sessionRef.current;
    if (!s) return;
    const res = await emitAck('host_reconnect', { ...s, origin: window.location.origin });
    if (!res.ok) {
      sessionRef.current = null;
      storage.setHost(null);
      setResumable(null);
      setView(null);
    }
  }, [setView]);

  // Restore the room after a page refresh.
  useEffect(() => {
    if (sessionRef.current) void reconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reconnect automatically after network drops (socket.io reconnects, we re-attach as host).
  useEffect(() => {
    const s = getSocket();
    const onConnect = () => {
      if (sessionRef.current && view) void reconnect();
    };
    s.on('connect', onConnect);
    return () => {
      s.off('connect', onConnect);
    };
  }, [reconnect, view]);

  useEffect(() => {
    const s = getSocket();
    const onClosed = () => {
      sessionRef.current = null;
      storage.setHost(null);
      setResumable(null);
      setView(null);
    };
    const onReplaced = () => {
      setNotice(t('hostReplaced'));
      setView(null);
    };
    s.on('room_closed', onClosed);
    s.on('host_replaced', onReplaced);
    return () => {
      s.off('room_closed', onClosed);
      s.off('host_replaced', onReplaced);
    };
  }, [setView, t]);

  const createRoom = async () => {
    setCreating(true);
    setError(null);
    setNotice(null);
    const res = await emitAck<{ roomCode: string; hostToken: string }>('create_room', {
      settings: { language: uiLang },
      origin: window.location.origin,
    });
    setCreating(false);
    if (!res.ok || !res.data) {
      setError(te(res.code, res.error));
      return;
    }
    sessionRef.current = { roomCode: res.data.roomCode, hostToken: res.data.hostToken };
    storage.setHost(sessionRef.current);
    setResumable(sessionRef.current);
  };

  const resume = async () => {
    setNotice(null);
    sessionRef.current = storage.getHost();
    await reconnect();
  };

  const changeUiLang = (l: Language) => {
    setUiLang(l);
    storage.setLang(l);
  };

  const leave = () => {
    sessionRef.current = null;
    storage.setHost(null);
    setResumable(null);
    setView(null);
  };

  return (
    <>
      <ConnectionBanner show={!connected} text={t('reconnecting')} />
      {view && (view.state === 'FINAL_RESULTS' || view.state === 'FINISHED') && <SoundControl lang={lang} floating />}
      {view ? (
        <HostGame view={view} offsetRef={offsetRef} onLeave={leave} />
      ) : (
        <HostHome
          lang={uiLang}
          onLangChange={changeUiLang}
          onCreate={createRoom}
          creating={creating}
          error={error ?? notice}
          resumeCode={resumable?.roomCode ?? null}
          onResume={resume}
        />
      )}
    </>
  );
}
