import { useEffect, useRef, useState } from 'react';
import type { RoomView } from '@shared/types';
import { getSocket } from '../sockets/socket';

/** Latest room view pushed by the server, plus the client/server clock offset. */
export function useRoomState<T extends RoomView>() {
  const [view, setView] = useState<T | null>(null);
  const offsetRef = useRef(0);
  useEffect(() => {
    const s = getSocket();
    const handler = (v: T) => {
      offsetRef.current = v.serverNow - Date.now();
      setView(v);
    };
    s.on('room_state', handler);
    return () => {
      s.off('room_state', handler);
    };
  }, []);
  return { view, setView, offsetRef };
}
