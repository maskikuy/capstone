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
  const audioRef = useRef(null);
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
    if (!audioRef.current) return;
    audioRef.current.play()
      .then(() => setSoundBlocked(false))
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
    return () => {
      audio.pause();
      audio.currentTime = 0;
      audioRef.current = null;
    };
  }, [isKasir]);

  useEffect(() => {
    if (!isKasir || !audioRef.current) return;
    if (activeAlertIds.length > 0) {
      audioRef.current.play()
        .then(() => setSoundBlocked(false))
        .catch(error => {
          console.warn(`Audio notifikasi membutuhkan interaksi browser. Pastikan ${ORDER_SOUND_PATH} tersedia.`, error);
          setSoundBlocked(true);
        });
    } else {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      setSoundBlocked(false);
    }
  }, [isKasir, activeAlertIds.length]);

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
    soundBlocked
  }), [unreadOrderIds.length, activeAlertIds.length, dismissAlert, enableSound, soundBlocked]);

  return (
    <KasirOrderNotificationContext.Provider value={contextValue}>
      {children}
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
      background: 'linear-gradient(135deg, #202432 0%, #171923 100%)',
      border: '1px solid rgba(216, 167, 68, 0.8)', boxShadow: '0 14px 38px rgba(0,0,0,0.42)', color: '#f8fafc'
    }}>
      <div style={{ width: '40px', height: '40px', flex: '0 0 40px', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '11px', background: 'rgba(216,167,68,0.15)', color: '#e5b34c' }}>
        <BellRing size={20} />
      </div>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ fontWeight: 800, fontSize: '0.92rem', lineHeight: 1.3 }}>{count} pesanan baru masuk!</div>
        {soundBlocked && (
          <button type="button" onClick={onEnableSound} style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', marginTop: '7px', padding: 0, border: 0, background: 'transparent', color: '#e5b34c', fontSize: '0.7rem', fontWeight: 700, cursor: 'pointer' }}>
            <Volume2 size={13} /> Aktifkan suara notifikasi
          </button>
        )}
      </div>
      <button type="button" onClick={onDismiss} aria-label="Tutup notifikasi pesanan baru" title="Tutup notifikasi dan hentikan suara" style={{ width: '30px', height: '30px', flex: '0 0 30px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', border: 0, borderRadius: '8px', background: 'rgba(255,255,255,0.07)', color: '#f8fafc', cursor: 'pointer' }}>
        <X size={17} />
      </button>
    </div>
  );
};
