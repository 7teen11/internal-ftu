import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
  useCallback,
  useMemo
} from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';

const SocketContext = createContext(null);

let sharedAudioCtx = null;

function getSharedAudioContext() {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function playNotificationChime() {
  try {
    const ctx = getSharedAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gainNode = ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(587.33, now);
    osc1.frequency.exponentialRampToValueAtTime(880, now + 0.15);

    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(880, now);
    osc2.frequency.exponentialRampToValueAtTime(1174.66, now + 0.2);

    gainNode.gain.setValueAtTime(0.15, now);
    gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

    osc1.connect(gainNode);
    osc2.connect(gainNode);
    gainNode.connect(ctx.destination);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.4);
    osc2.stop(now + 0.4);
  } catch (e) {
    console.warn('Audio chime playback error:', e);
  }
}

export function SocketProvider({ children }) {
  const { user, token, handleForcedLogout, refreshRoster } = useAuth();
  const [socket, setSocket] = useState(null);
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [activeChatContext, setActiveChatContext] = useState(null);
  const activeChatRef = useRef(activeChatContext);
  const soundEnabledRef = useRef(soundEnabled);

  useEffect(() => {
    activeChatRef.current = activeChatContext;
  }, [activeChatContext]);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    if (!token || !user) {
      setSocket((prev) => {
        if (prev) prev.disconnect();
        return null;
      });
      return;
    }

    const newSocket = io({
      auth: { token },
      transports: ['websocket', 'polling']
    });

    newSocket.on('connect', () => {
      console.log('[Socket] Connected as', user.name);
    });

    newSocket.on('online_users', (ids) => {
      setOnlineUsers(ids);
    });

    newSocket.on('session_terminated', (data) => {
      console.warn('[Socket] Session terminated:', data.reason);
      handleForcedLogout(data.reason);
    });

    newSocket.on('notification_bell_alert', (alert) => {
      const current = activeChatRef.current;
      const isViewingActive =
        current &&
        ((alert.type === 'DirectMessage' && current.type === 'direct' && current.id === alert.reference_id) ||
          (alert.type === 'GroupMessage' && current.type === 'group' && current.id === alert.reference_id));

      if (isViewingActive) return;

      const newNotif = {
        id: Date.now() + Math.random(),
        type: alert.type,
        title: alert.title,
        body: alert.body,
        reference_id: alert.reference_id,
        created_at: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        is_read: false
      };

      setNotifications((prev) => [newNotif, ...prev.slice(0, 49)]);

      if (alert.play_sound && soundEnabledRef.current) {
        playNotificationChime();
      }
    });

    newSocket.on('user_roster_updated', () => {
      refreshRoster();
    });

    setSocket(newSocket);

    return () => {
      newSocket.disconnect();
    };
  }, [token, user?.id, handleForcedLogout, refreshRoster]);

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
  }, []);

  const clearNotification = useCallback((id) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.is_read).length,
    [notifications]
  );

  const value = useMemo(
    () => ({
      socket,
      onlineUsers,
      notifications,
      unreadCount,
      markAllNotificationsRead,
      clearNotification,
      soundEnabled,
      setSoundEnabled,
      activeChatContext,
      setActiveChatContext
    }),
    [
      socket,
      onlineUsers,
      notifications,
      unreadCount,
      markAllNotificationsRead,
      clearNotification,
      soundEnabled,
      activeChatContext
    ]
  );

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

export function useSocket() {
  return useContext(SocketContext);
}
