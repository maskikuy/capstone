import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { BellRing, X, Volume2 } from 'lucide-react';
import api from '../utils/api';

const KasirOrderNotificationContext = createContext({ unreadOrderCount: 0 });
const ORDER_SOUND_PATH = '/sounds/order-notification.mp3';
const POLL_INTERVAL = 4000;

const getUserStorageKey = (base) => {
  const userId = localStorage.getItem('userId') || localStorage.getItem('username') || 'kasir';
  return `${base}_${String(userId).replace(/[^a-zA-Z0-9_-]/g, '_')}`;
};

const readStoredIds = (key) => {
  try {
    const value = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(value) ? value.map(id => String(id)) : [];
  } catch (error) {
    console.warn('Data notifikasi pesanan lokal tidak dapat dibaca:', error);
    return [];
  }
};

const writeStoredIds = (key, ids) => {
  try {
    localStorage.setItem(key, JSON.stringify([...new Set(ids.map(id => String(id)))]));
  } catch (error) {
    console.warn('Data notifikasi pesanan tidak dapat disimpan:', error);
  }
};

const getOrderRows = (response) => {
  const data = response?.data;
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.orders)) return data.orders;
  return [];
};

const getOrderId = (order) => order?.id ?? order?.order_id ?? null;

export const useKasirOrderNotifications = () => useContext(KasirOrderNotificationContext);

export const KasirOrderNotificationProvider = ({ children }) => {
  const location = useLocation();
  const role = localStorage.getItem('role');
  const isKasir = role === 'kasir' || role === 'kitchen';
  const userStorageKey = getUserStorageKey('billion_kasir_orders');
  const seenOrderIdsKey = `${userStorageKey}_known_order_ids`;
  const unreadKey = `${userStorageKey}_unread_ids`;
  const alertKey = `${userStorageKey}_active_alert_ids`;

  const [unreadOrderIds, setUnreadOrderIds] = useState(() => readStoredIds(unreadKey));
  const [activeAlertIds, setActiveAlertIds] = useState(() => readStoredIds(alertKey));
  const [soundBlocked, setSoundBlocked] = useState(false);
  const audioRef = useRef(null);
  const unreadIdsRef = useRef(readStoredIds(unreadKey));
  const alertIdsRef = useRef(readStoredIds(alertKey));
  const isDashboardOpenRef = useRef(false);
  const seenOrderIdsRef = useRef(new Set(readStoredIds(seenOrderIdsKey)));
  const hasBaselineRef = useRef(localStorage.getItem(seenOrderIdsKey) !== null);
  const requestInProgressRef = useRef(false);

  useEffect(() => {
    const dashboardOpen = location.pathname === '/kasir/dashboard' || location.pathname === '/kitchen/dashboard';
    isDashboardOpenRef.current = dashboardOpen;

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
          console.warn(`Suara notifikasi tidak dapat diputar. Pastikan file ${ORDER_SOUND_PATH} tersedia dan browser mengizinkan audio.`, error);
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

      try {
        const response = await api.get('/order');
        if (cancelled) return;

        const orders = getOrderRows(response);
        const currentIds = orders
          .map(getOrderId)
          .filter(id => id !== null && id !== undefined && String(id).trim() !== '')
          .map(String);

        if (!hasBaselineRef.current) {
          seenOrderIdsRef.current = new Set(currentIds);
          hasBaselineRef.current = true;
          writeStoredIds(seenOrderIdsKey, currentIds);
          return;
        }

        const newOrders = orders.filter(order => {
          const id = getOrderId(order);
          return id !== null && id !== undefined && !seenOrderIdsRef.current.has(String(id));
        });

        currentIds.forEach(id => seenOrderIdsRef.current.add(id));
        writeStoredIds(seenOrderIdsKey, [...seenOrderIdsRef.current]);

        if (newOrders.length === 0) return;

        const newIds = newOrders
          .map(getOrderId)
          .filter(id => id !== null && id !== undefined)
          .map(String);

        const nextAlertIds = [...new Set([...alertIdsRef.current, ...newIds])];
        alertIdsRef.current = nextAlertIds;
        setActiveAlertIds(nextAlertIds);
        writeStoredIds(alertKey, nextAlertIds);

        if (!isDashboardOpenRef.current) {
          const nextUnreadIds = [...new Set([...unreadIdsRef.current, ...newIds])];
          unreadIdsRef.current = nextUnreadIds;
          setUnreadOrderIds(nextUnreadIds);
          writeStoredIds(unreadKey, nextUnreadIds);
        }
      } catch (error) {
        if (!cancelled) console.error('Gagal memeriksa pesanan baru:', error?.response?.data || error);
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
  }, [isKasir, seenOrderIdsKey, unreadKey, alertKey]);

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
    <div
      role="alert"
      aria-live="assertive"
      style={{
        position: 'fixed',
        top: '88px',
        left: '18px',
        width: 'min(360px, calc(100vw - 36px))',
        zIndex: 1200,
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        padding: '14px 15px',
        borderRadius: '14px',
        background: 'linear-gradient(135deg, #202432 0%, #171923 100%)',
        border: '1px solid rgba(216, 167, 68, 0.8)',
        boxShadow: '0 14px 38px rgba(0,0,0,0.42)',
        color: '#f8fafc'
      }}
    >
      <div style={{
        width: '40px',
        height: '40px',
        flex: '0 0 40px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: '11px',
        background: 'rgba(216,167,68,0.15)',
        color: '#e5b34c'
      }}>
        <BellRing size={20} />
      </div>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ fontWeight: 800, fontSize: '0.92rem', lineHeight: 1.3 }}>
          {count} pesanan baru masuk!
        </div>
        {soundBlocked && (
          <button
            type="button"
            onClick={onEnableSound}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              marginTop: '7px',
              padding: 0,
              border: 0,
              background: 'transparent',
              color: '#e5b34c',
              fontSize: '0.7rem',
              fontWeight: 700,
              cursor: 'pointer'
            }}
          >
            <Volume2 size={13} /> Aktifkan suara notifikasi
          </button>
        )}
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Tutup notifikasi dan hentikan suara"
        title="Tutup notifikasi dan hentikan suara"
        style={{
          width: '30px',
          height: '30px',
          flex: '0 0 30px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          border: '1px solid #34394a',
          borderRadius: '8px',
          background: '#252938',
          color: '#cbd5e1',
          cursor: 'pointer'
        }}
      >
        <X size={17} />
      </button>
    </div>
  );
};
