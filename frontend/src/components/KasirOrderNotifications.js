import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { BellRing, X, Volume2 } from 'lucide-react';
import api from '../utils/api';

const KasirOrderNotificationContext = createContext({ unreadOrderCount: 0 });
const ORDER_SOUND_PATH = '/sounds/order-notification.mp3';
const POLL_INTERVAL = 4000;
const MAX_PAGES_PER_POLL = 30;
const MAX_SEEN_IDS = 5000;
const CURSOR_END_ID = 0;

const base64UrlToUint8Array = (value) => {
  const padding = '='.repeat((4 - (value.length % 4)) % 4);
  const base64 = `${value}${padding}`.replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64);
  return Uint8Array.from([...raw].map(character => character.charCodeAt(0)));
};

const getUserStorageKey = (base) => {
  const userId = localStorage.getItem('userId') || localStorage.getItem('username') || 'kasir';
  return `${base}_${String(userId).replace(/[^a-zA-Z0-9_-]/g, '_')}`;
};

const readStoredIds = (key) => {
  try {
    const value = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(value) ? value.map(id => String(id)) : [];
  } catch (error) {
    return [];
  }
};

const writeStoredIds = (key, ids) => {
  try {
    const unique = [...new Set(ids.map(id => String(id)))].slice(-MAX_SEEN_IDS);
    localStorage.setItem(key, JSON.stringify(unique));
  } catch (error) {
    console.warn('Data notifikasi pesanan tidak dapat disimpan:', error);
  }
};

const readCursor = (timeKey, idKey) => {
  const storedMs = Number(localStorage.getItem(timeKey));
  const storedId = Number(localStorage.getItem(idKey));
  if (Number.isFinite(storedMs) && storedMs > 0) {
    return { afterMs: storedMs, afterId: Number.isFinite(storedId) && storedId >= 0 ? storedId : CURSOR_END_ID };
  }
  // Use a mount-time lower bound so the first successful poll does not alert for
  // old active orders, while orders created during an initial network outage are caught.
  return { afterMs: Date.now(), afterId: 0 };
};

const persistCursor = (timeKey, idKey, cursor) => {
  try {
    localStorage.setItem(timeKey, String(cursor.afterMs));
    localStorage.setItem(idKey, String(cursor.afterId));
  } catch (error) {
    console.warn('Cursor notifikasi tidak dapat disimpan:', error);
  }
};

const getRows = (response) => {
  const data = response?.data;
  if (Array.isArray(data?.orders)) return data.orders;
  if (Array.isArray(data)) return data;
  return [];
};

export const useKasirOrderNotifications = () => useContext(KasirOrderNotificationContext);

export const KasirOrderNotificationProvider = ({ children }) => {
  const location = useLocation();
  const role = localStorage.getItem('role');
  const isKasir = role === 'kasir' || role === 'kitchen' || role === 'cashier';
  const userStorageKey = getUserStorageKey('billion_kasir_orders');
  const seenOrderIdsKey = `${userStorageKey}_known_order_ids`;
  const unreadKey = `${userStorageKey}_unread_ids`;
  const alertKey = `${userStorageKey}_active_alert_ids`;
  const cursorMsKey = `${userStorageKey}_cursor_ms`;
  const cursorIdKey = `${userStorageKey}_cursor_id`;

  const [unreadOrderIds, setUnreadOrderIds] = useState(() => readStoredIds(unreadKey));
  const [activeAlertIds, setActiveAlertIds] = useState(() => readStoredIds(alertKey));
  const [soundBlocked, setSoundBlocked] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushMessage, setPushMessage] = useState('');
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const wakeLockRef = useRef(null);
  const keepAwakeKey = `${userStorageKey}_keep_screen_awake`;
  const pushPromptDismissedKey = `${userStorageKey}_push_prompt_dismissed`;
  const [pushPromptDismissed, setPushPromptDismissed] = useState(() => {
    try {
      return localStorage.getItem(pushPromptDismissedKey) === '1';
    } catch (error) {
      return false;
    }
  });
  const audioRef = useRef(null);
  const audioUnlockedRef = useRef(false);
  const unreadIdsRef = useRef(readStoredIds(unreadKey));
  const alertIdsRef = useRef(readStoredIds(alertKey));
  const seenOrderIdsRef = useRef(new Set(readStoredIds(seenOrderIdsKey)));
  const cursorRef = useRef(readCursor(cursorMsKey, cursorIdKey));
  const dashboardOpenRef = useRef(false);
  const requestInProgressRef = useRef(false);

  useEffect(() => {
    const dashboardOpen = location.pathname === '/kasir/dashboard' || location.pathname === '/kitchen/dashboard';
    dashboardOpenRef.current = dashboardOpen;
    if (isKasir && dashboardOpen) {
      unreadIdsRef.current = [];
      setUnreadOrderIds([]);
      writeStoredIds(unreadKey, []);
    }
  }, [location.pathname, isKasir, unreadKey]);

  const dismissAlert = useCallback(() => {
    alertIdsRef.current = [];
    setActiveAlertIds([]);
    writeStoredIds(alertKey, []);
    setSoundBlocked(false);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
  }, [alertKey]);

  const enableSound = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.muted = false;
    audio.play()
      .then(() => {
        audioUnlockedRef.current = true;
        setSoundBlocked(false);
        if (alertIdsRef.current.length === 0) {
          audio.pause();
          audio.currentTime = 0;
        }
      })
      .catch(error => {
        console.warn('Browser belum mengizinkan suara notifikasi:', error);
        setSoundBlocked(true);
      });
  }, []);

  useEffect(() => {
    if (!isKasir) return undefined;
    const audio = new Audio(ORDER_SOUND_PATH);
    audio.loop = true;
    audio.volume = 0.85;
    audio.preload = 'auto';
    audioRef.current = audio;
    audioUnlockedRef.current = false;

    const handleAudioError = () => {
      setSoundBlocked(true);
      console.error(`File suara notifikasi gagal dimuat: ${ORDER_SOUND_PATH}`);
    };

    const unlockAudioFromInteraction = () => {
      if (audioUnlockedRef.current || !audioRef.current) return;
      const hasActiveAlert = alertIdsRef.current.length > 0;
      const previousVolume = audio.volume;
      if (!hasActiveAlert) audio.volume = 0;

      audio.play()
        .then(() => {
          audioUnlockedRef.current = true;
          setSoundBlocked(false);
          if (!hasActiveAlert) {
            audio.pause();
            audio.currentTime = 0;
            audio.volume = previousVolume;
          }
        })
        .catch(error => {
          audio.volume = previousVolume;
          console.warn('Suara notifikasi menunggu izin interaksi browser:', error);
          setSoundBlocked(true);
        });
    };

    audio.addEventListener('error', handleAudioError);
    audio.load();
    const interactionEvents = ['pointerdown', 'keydown', 'touchstart'];
    interactionEvents.forEach(eventName => document.addEventListener(eventName, unlockAudioFromInteraction, true));

    return () => {
      interactionEvents.forEach(eventName => document.removeEventListener(eventName, unlockAudioFromInteraction, true));
      audio.removeEventListener('error', handleAudioError);
      audio.pause();
      audio.currentTime = 0;
      audioRef.current = null;
      audioUnlockedRef.current = false;
    };
  }, [isKasir]);

  useEffect(() => {
    if (!isKasir || !audioRef.current) return undefined;
    const syncAudio = () => {
      const audio = audioRef.current;
      if (!audio) return;
      const shouldPlay = activeAlertIds.length > 0;
      if (shouldPlay) {
        audio.play()
          .then(() => {
            audioUnlockedRef.current = true;
            setSoundBlocked(false);
          })
          .catch(error => {
            console.warn(`Suara notifikasi belum dapat diputar. Pastikan ${ORDER_SOUND_PATH} tersedia dan browser mengizinkan audio.`, error);
            setSoundBlocked(true);
          });
      } else {
        audio.pause();
        audio.currentTime = 0;
      }
    };
    syncAudio();
    document.addEventListener('visibilitychange', syncAudio);
    return () => document.removeEventListener('visibilitychange', syncAudio);
  }, [isKasir, activeAlertIds]);

  const requestScreenWakeLock = useCallback(async () => {
    if (!('wakeLock' in navigator) || document.visibilityState !== 'visible') {
      setWakeLockActive(false);
      return false;
    }
    try {
      if (wakeLockRef.current && !wakeLockRef.current.released) {
        setWakeLockActive(true);
        return true;
      }
      const lock = await navigator.wakeLock.request('screen');
      wakeLockRef.current = lock;
      setWakeLockActive(true);
      lock.addEventListener('release', () => {
        if (wakeLockRef.current === lock) wakeLockRef.current = null;
        setWakeLockActive(false);
      }, { once: true });
      return true;
    } catch (error) {
      setWakeLockActive(false);
      console.warn('Screen Wake Lock tidak dapat diaktifkan:', error);
      return false;
    }
  }, []);

  const dismissPushPrompt = useCallback(() => {
    setPushPromptDismissed(true);
    try {
      localStorage.setItem(pushPromptDismissedKey, '1');
    } catch (error) {
      console.warn('Status banner notifikasi tidak dapat disimpan:', error);
    }
  }, [pushPromptDismissedKey]);

  const activateBackgroundNotifications = useCallback(async () => {
    if (!isKasir) return;

    dismissPushPrompt();

    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
      setPushMessage('Browser ini belum mendukung notifikasi latar belakang.');
      return;
    }

    setPushBusy(true);
    setPushMessage('');

    let permissionPromise;
    try {
      permissionPromise = Notification.permission === 'default'
        ? Notification.requestPermission()
        : Promise.resolve(Notification.permission);
    } catch (error) {
      permissionPromise = Promise.resolve(Notification.permission);
    }

    let wakeLockPromise = null;
    if ('wakeLock' in navigator && document.visibilityState === 'visible') {
      wakeLockPromise = requestScreenWakeLock();
    }

    if (audioRef.current) {
      audioRef.current.play().then(() => {
        audioUnlockedRef.current = true;
        setSoundBlocked(false);
        if (audioRef.current && alertIdsRef.current.length === 0) {
          audioRef.current.pause();
          audioRef.current.currentTime = 0;
        }
      }).catch(() => setSoundBlocked(true));
    }

    try {
      const permission = await permissionPromise;
      if (permission !== 'granted') throw new Error('Izin notifikasi belum diberikan. Izinkan notifikasi untuk situs ini melalui pengaturan browser.');

      const registration = await navigator.serviceWorker.register('/service-worker.js');
      const keyResponse = await api.get('/notifications/push-public-key');
      const publicKey = keyResponse?.data?.publicKey;
      if (!publicKey) throw new Error('Kunci notifikasi belum tersedia di server. Periksa konfigurasi VAPID.');
      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: base64UrlToUint8Array(publicKey)
        });
      }

      await api.post('/notifications/push-subscriptions', subscription.toJSON());
      setPushEnabled(true);
      setPushMessage('Notifikasi latar belakang aktif. Suara notifikasi mengikuti pengaturan Windows/browser saat tab ditutup.');
      if (wakeLockPromise) {
        const locked = await wakeLockPromise;
        if (locked) localStorage.setItem(keepAwakeKey, '1');
        else setPushMessage('Notifikasi latar belakang aktif. Browser tidak dapat menjaga layar tetap menyala pada kondisi ini.');
      }
    } catch (error) {
      if (wakeLockPromise) {
        const lockSucceeded = await wakeLockPromise;
        if (lockSucceeded) localStorage.setItem(keepAwakeKey, '1');
      }
      const message = error?.response?.data?.error || error.message || 'Gagal mengaktifkan notifikasi latar belakang.';
      setPushMessage(message);
    } finally {
      setPushBusy(false);
    }
  }, [isKasir, dismissPushPrompt, keepAwakeKey, requestScreenWakeLock]);

  useEffect(() => {
    if (!pushMessage) return undefined;
    const timeoutId = setTimeout(() => {
      setPushMessage('');
    }, 4500);
    return () => clearTimeout(timeoutId);
  }, [pushMessage]);

  useEffect(() => {
    if (!isKasir || !('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return undefined;
    let cancelled = false;
    const syncExistingSubscription = async () => {
      try {
        const registration = await navigator.serviceWorker.register('/service-worker.js');
        const keyResponse = await api.get('/notifications/push-public-key');
        if (!keyResponse?.data?.publicKey) return;
        const subscription = await registration.pushManager.getSubscription();
        if (subscription && Notification.permission === 'granted') {
          await api.post('/notifications/push-subscriptions', subscription.toJSON());
          if (!cancelled) {
            setPushEnabled(true);
            dismissPushPrompt();
          }
        }
      } catch (error) {
        if (!cancelled) console.warn('Subscription notifikasi belum tersinkron:', error?.response?.data || error);
      }
    };
    syncExistingSubscription();
    return () => { cancelled = true; };
  }, [isKasir, dismissPushPrompt]);

  useEffect(() => {
    if (!isKasir) return undefined;
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && localStorage.getItem(keepAwakeKey) === '1') {
        requestScreenWakeLock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    handleVisibility();
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [isKasir, keepAwakeKey, requestScreenWakeLock]);

  useEffect(() => {
    if (!isKasir || !('serviceWorker' in navigator)) return undefined;
    const handleWorkerMessage = event => {
      if (event.data?.type !== 'DISMISS_NEW_ORDER_ALERT') return;
      const closedIds = new Set((event.data.orderIds || []).map(id => String(id)));
      if (closedIds.size === 0) {
        dismissAlert();
        return;
      }
      const remainingIds = alertIdsRef.current.filter(id => !closedIds.has(String(id)));
      alertIdsRef.current = remainingIds;
      setActiveAlertIds(remainingIds);
      writeStoredIds(alertKey, remainingIds);
      if (remainingIds.length === 0 && audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
    };
    navigator.serviceWorker.addEventListener('message', handleWorkerMessage);
    return () => navigator.serviceWorker.removeEventListener('message', handleWorkerMessage);
  }, [isKasir, dismissAlert, alertKey]);

  useEffect(() => {
    if (!isKasir) return undefined;
    let cancelled = false;

    const pollOrders = async () => {
      if (requestInProgressRef.current) return;
      requestInProgressRef.current = true;
      let pageCursor = { ...cursorRef.current };
      let fixedUntilMs = 0;
      let pages = 0;
      const fetchedEvents = [];
      let finished = false;

      try {
        while (!cancelled && pages < MAX_PAGES_PER_POLL) {
          const response = await api.get('/order/notifications', {
            params: {
              after_ms: pageCursor.afterMs,
              after_id: pageCursor.afterId,
              ...(fixedUntilMs > 0 ? { until_ms: fixedUntilMs } : {})
            }
          });
          if (cancelled) return;
          const data = response?.data || {};
          const events = getRows(response);
          fetchedEvents.push(...events);
          fixedUntilMs = Number(data.until_ms || fixedUntilMs || 0);
          pages += 1;

          if (data.has_more) {
            pageCursor = {
              afterMs: Number(data.next_after_ms),
              afterId: Number(data.next_after_id)
            };
          } else {
            pageCursor = {
              afterMs: Number(data.next_after_ms ?? fixedUntilMs),
              afterId: Number(data.next_after_id ?? CURSOR_END_ID)
            };
            finished = true;
            break;
          }
        }

        if (cancelled) return;

        const newIds = [];
        for (const order of fetchedEvents) {
          const id = order?.id ?? order?.order_id;
          if (id === null || id === undefined) continue;
          const normalizedId = String(id);
          if (seenOrderIdsRef.current.has(normalizedId)) continue;
          seenOrderIdsRef.current.add(normalizedId);
          newIds.push(normalizedId);
        }

        if (newIds.length > 0) {
          const savedSeen = [...seenOrderIdsRef.current].slice(-MAX_SEEN_IDS);
          seenOrderIdsRef.current = new Set(savedSeen);
          writeStoredIds(seenOrderIdsKey, savedSeen);

          const nextAlertIds = [...new Set([...alertIdsRef.current, ...newIds])];
          alertIdsRef.current = nextAlertIds;
          setActiveAlertIds(nextAlertIds);
          writeStoredIds(alertKey, nextAlertIds);

          if (!dashboardOpenRef.current) {
            const nextUnreadIds = [...new Set([...unreadIdsRef.current, ...newIds])];
            unreadIdsRef.current = nextUnreadIds;
            setUnreadOrderIds(nextUnreadIds);
            writeStoredIds(unreadKey, nextUnreadIds);
          }
        }

        if (finished) {
          cursorRef.current = pageCursor;
          persistCursor(cursorMsKey, cursorIdKey, pageCursor);
        } else if (fixedUntilMs > 0) {
          // Preserve the partially consumed page cursor; the next poll continues this batch.
          cursorRef.current = pageCursor;
        }
      } catch (error) {
        if (!cancelled) console.error('Gagal memeriksa pesanan baru:', error?.response?.data || error);
        // Cursor is deliberately not advanced after a failed request. Retrying is safe because
        // order IDs are de-duplicated locally, and changes during an outage remain queryable.
      } finally {
        requestInProgressRef.current = false;
      }
    };

    pollOrders();
    const intervalId = setInterval(pollOrders, POLL_INTERVAL);
    return () => {
      cancelled = true;
      clearInterval(intervalId);
      requestInProgressRef.current = false;
    };
  }, [isKasir, seenOrderIdsKey, unreadKey, alertKey, cursorMsKey, cursorIdKey]);

  const contextValue = useMemo(() => ({
    unreadOrderCount: unreadOrderIds.length,
    activeAlertCount: activeAlertIds.length,
    dismissAlert,
    enableSound,
    soundBlocked,
    pushEnabled,
    wakeLockActive,
    activateBackgroundNotifications
  }), [unreadOrderIds.length, activeAlertIds.length, dismissAlert, enableSound, soundBlocked, pushEnabled, wakeLockActive, activateBackgroundNotifications]);

  return (
    <KasirOrderNotificationContext.Provider value={contextValue}>
      {children}
      {isKasir && !pushEnabled && !pushPromptDismissed && (
        <div style={{ position: 'fixed', top: '88px', right: '18px', zIndex: 1190, width: 'min(330px, calc(100vw - 36px))', padding: '12px 14px', borderRadius: '12px', background: '#141414', border: '1px solid #333333', boxShadow: '0 10px 28px rgba(0,0,0,.45)' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '8px', marginBottom: '4px' }}>
            <div style={{ color: '#ffffff', fontSize: '0.78rem', fontWeight: 800 }}>Aktifkan notifikasi latar belakang</div>
            <button
              type="button"
              onClick={dismissPushPrompt}
              aria-label="Tutup pengingat notifikasi"
              title="Tutup"
              style={{ width: '22px', height: '22px', flex: '0 0 22px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', border: '1px solid #333333', borderRadius: '6px', background: '#262626', color: '#d4d4d4', cursor: 'pointer', padding: 0 }}
            >
              <X size={13} />
            </button>
          </div>
          <div style={{ color: '#a3a3a3', fontSize: '0.68rem', lineHeight: 1.45, marginBottom: '9px' }}>Agar pesanan tetap memberi notifikasi saat tab tidak terbuka.</div>
          <button type="button" disabled={pushBusy} onClick={activateBackgroundNotifications} style={{ width: '100%', border: 0, borderRadius: '8px', padding: '8px 10px', background: '#ffffff', color: '#0a0a0a', fontWeight: 800, fontSize: '0.72rem', cursor: pushBusy ? 'wait' : 'pointer', opacity: pushBusy ? 0.7 : 1 }}>
            {pushBusy ? 'Mengaktifkan...' : 'Aktifkan Notifikasi & Jaga Layar'}
          </button>
        </div>
      )}
      {isKasir && pushMessage && (pushEnabled || pushPromptDismissed) && (
        <div role="status" style={{ position: 'fixed', top: '88px', right: '18px', zIndex: 1180, maxWidth: '320px', display: 'flex', alignItems: 'flex-start', gap: '8px', padding: '8px 11px', borderRadius: '9px', background: '#141414', border: '1px solid #404040', color: '#e5e5e5', fontSize: '0.66rem', lineHeight: 1.4, boxShadow: '0 8px 24px rgba(0,0,0,.4)' }}>
          <span style={{ flex: 1 }}>{pushMessage}</span>
          <button
            type="button"
            onClick={() => setPushMessage('')}
            aria-label="Tutup pesan status notifikasi"
            title="Tutup"
            style={{ width: '20px', height: '20px', flex: '0 0 20px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', border: 0, borderRadius: '5px', background: 'transparent', color: '#a3a3a3', cursor: 'pointer', padding: 0 }}
          >
            <X size={13} />
          </button>
        </div>
      )}
      {isKasir && (
        <KasirNewOrderBanner
          count={activeAlertIds.length}
          onDismiss={dismissAlert}
          onEnableSound={enableSound}
          soundBlocked={soundBlocked}
        />
      )}
    </KasirOrderNotificationContext.Provider>
  );
};

const KasirNewOrderBanner = ({ count, onDismiss, onEnableSound, soundBlocked }) => {
  if (count <= 0) return null;
  return (
    <div role="alert" aria-live="assertive" style={{
      position: 'fixed', top: '88px', left: '18px', width: 'min(360px, calc(100vw - 36px))', zIndex: 1200,
      display: 'flex', alignItems: 'center', gap: '12px', padding: '14px 15px', borderRadius: '14px',
      background: 'linear-gradient(135deg, #1f1f1f 0%, #141414 100%)',
      border: '1px solid rgba(255, 255, 255, 0.45)', boxShadow: '0 14px 38px rgba(0,0,0,0.55)', color: '#ffffff'
    }}>
      <div style={{ width: '40px', height: '40px', flex: '0 0 40px', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '11px', background: 'rgba(255,255,255,0.12)', color: '#ffffff' }}>
        <BellRing size={20} />
      </div>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ fontWeight: 800, fontSize: '0.92rem', lineHeight: 1.3 }}>{count} pesanan baru masuk!</div>
        {soundBlocked && (
          <button type="button" onClick={onEnableSound} style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', marginTop: '7px', padding: 0, border: 0, background: 'transparent', color: '#e5e5e5', fontSize: '0.7rem', fontWeight: 700, cursor: 'pointer', textDecoration: 'underline' }}>
            <Volume2 size={13} /> Aktifkan suara notifikasi
          </button>
        )}
      </div>
      <button type="button" onClick={onDismiss} aria-label="Tutup notifikasi pesanan baru" title="Tutup notifikasi dan hentikan suara" style={{ width: '30px', height: '30px', flex: '0 0 30px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', border: '1px solid #333333', borderRadius: '8px', background: '#262626', color: '#ffffff', cursor: 'pointer' }}>
        <X size={17} />
      </button>
    </div>
  );
};
