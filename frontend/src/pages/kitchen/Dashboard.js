import React, { useState, useEffect } from 'react';
import api from '../../utils/api';
import { ChefHat, CheckCircle2, Banknote, XCircle } from 'lucide-react';
import { notifySuccess, notifyError } from '../../utils/notify';

const KitchenDashboard = () => {
  const [orders, setOrders] = useState([]);
  const [cancellingOrderId, setCancellingOrderId] = useState(null);
  const [cancelOrderToConfirm, setCancelOrderToConfirm] = useState(null);

  useEffect(() => {
    fetchOrders();
    const interval = setInterval(fetchOrders, 4000);
    return () => clearInterval(interval);
  }, []);

  const fetchOrders = async () => {
    try {
      const res = await api.get('/order');
      const activeOrders = res.data.filter(o => {
        const isActive = o.order_status === 'pending' || o.order_status === 'processing';
        if (!isActive) return false;

        if (o.payment_method === 'qris' && o.payment_status !== 'paid') {
          return false;
        }

        return true;
      });

      activeOrders.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
      setOrders(activeOrders);
    } catch (err) {
      console.error("Error polling orders:", err);
    }
  };

  const updateOrderStatus = async (id, newStatus) => {
    try {
      await api.put(`/order/${id}/status`, { order_status: newStatus });
      fetchOrders();
    } catch (err) {
      notifyError("Gagal update status pesanan.");
    }
  };

  const handleConfirmPayment = async (id) => {
    try {
      await api.post(`/order/${id}/complete-transaction`);
      notifySuccess(`Pembayaran pesanan #${id} berhasil dikonfirmasi!`);
      fetchOrders();
    } catch (err) {
      console.error('Error konfirmasi kasir:', err);
      notifyError("Gagal konfirmasi pembayaran kasir.");
    }
  };

  const handleCancelOrder = (order) => {
    setCancelOrderToConfirm(order);
  };

  const confirmCancelOrder = async () => {
    if (!cancelOrderToConfirm || cancellingOrderId) return;

    const id = cancelOrderToConfirm.id;
    setCancellingOrderId(id);
    try {
      const response = await api.post(`/order/${id}/cancel`);
      notifySuccess(response.data?.message || `Pesanan #${id} berhasil dibatalkan.`);
      setCancelOrderToConfirm(null);
      await fetchOrders();
    } catch (err) {
      console.error('Error membatalkan pesanan:', err);
      notifyError(err.response?.data?.error || 'Gagal membatalkan pesanan.');
    } finally {
      setCancellingOrderId(null);
    }
  };

  return (
    <div style={{ backgroundColor: '#101116', color: '#f8fafc', minHeight: '100vh', padding: '24px 28px 60px' }}>


      <div className="d-flex justify-content-between align-items-center mb-4 flex-wrap gap-3">
        <div>
          <h3 style={{ color: '#f1f5f9', fontWeight: '700', fontSize: '1.45rem', margin: '0 0 4px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span>Dashboard Kasir & Dapur</span>
          </h3>
        </div>
        <div className="d-flex align-items-center gap-2">
          <span
            style={{
              backgroundColor: '#161720',
              border: '1px solid #23253a',
              color: '#4ade80',
              fontSize: '12px',
              fontWeight: '600',
              padding: '6px 14px',
              borderRadius: '9999px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#22c55e', display: 'inline-block' }} />
            Live Sync: 4s
          </span>
        </div>
      </div>


      <div className="row g-4">
        {orders.length === 0 && (
          <div className="col-12 text-center py-5">
            <div
              style={{
                backgroundColor: '#161720',
                border: '1px solid #23253a',
                borderRadius: '16px',
                padding: '60px 24px',
                maxWidth: '460px',
                margin: '0 auto'
              }}
            >
              <ChefHat size={48} color="#64748b" style={{ marginBottom: '16px', opacity: 0.6 }} />
              <h5 style={{ color: '#f1f5f9', fontWeight: '700', marginBottom: '8px' }}>
                Semua Pesanan Selesai
              </h5>
              <p style={{ color: '#94a3b8', fontSize: '13.5px', margin: 0 }}>
                Belum ada pesanan aktif saat ini. Menunggu pesanan dari customer ☕
              </p>
            </div>
          </div>
        )}

        {orders.map(order => {
          const isProcessing = order.order_status === 'processing';
          const isPaid = order.payment_status === 'paid';

          return (
            <div key={order.id} className="col-12 col-md-6 col-lg-4 col-xl-3">
              <div
                style={{
                  backgroundColor: '#161720',
                  border: isProcessing ? '2px solid #c9973b' : '1px solid #23253a',
                  borderRadius: '14px',
                  overflow: 'hidden',
                  display: 'flex',
                  flexDirection: 'column',
                  height: '100%',
                  boxShadow: isProcessing ? '0 6px 20px rgba(201, 151, 59, 0.15)' : '0 4px 14px rgba(0,0,0,0.3)',
                  transition: 'all 0.2s ease'
                }}
              >

                <div
                  style={{
                    backgroundColor: isProcessing ? '#231e13' : '#1a1c28',
                    borderBottom: isProcessing ? '1px solid #785a28' : '1px solid #23253a',
                    padding: '14px 16px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '8px',
                    minWidth: 0
                  }}
                >
                  <div className="d-flex align-items-center gap-2">
                    <span
                      style={{
                        backgroundColor: '#c9973b',
                        color: '#101116',
                        fontWeight: '800',
                        fontSize: '13px',
                        padding: '3px 10px',
                        borderRadius: '6px'
                      }}
                    >
                      MEJA {order.table_number}
                    </span>
                    <span style={{ fontSize: '12px', color: '#94a3b8' }}>
                      #{order.id}
                    </span>
                  </div>

                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: '700',
                      padding: '3px 9px',
                      borderRadius: '9999px',
                      backgroundColor: isPaid ? 'rgba(34, 197, 94, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                      color: isPaid ? '#4ade80' : '#f87171',
                      border: `1px solid ${isPaid ? '#166534' : '#7f1d1d'}`
                    }}
                  >
                    {isPaid ? 'LUNAS' : 'PENDING'}
                  </span>
                </div>


                <div style={{ padding: '16px', flex: 1, display: 'flex', flexDirection: 'column' }}>
                  <div className="d-flex justify-content-between align-items-start flex-wrap mb-3" style={{ gap: '8px', minWidth: 0 }}>
                    <span style={{ color: '#f1f5f9', fontWeight: '600', fontSize: '13.5px', minWidth: 0, flex: '1 1 130px', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                      {order.customer_name}
                    </span>
                    <span style={{ fontSize: '11px', color: '#94a3b8', backgroundColor: '#0d0e17', padding: '2px 8px', borderRadius: '4px', maxWidth: '100%', whiteSpace: 'normal', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                      {order.location || 'Dine-In'} • {order.payment_method === 'qris' ? 'QRIS' : 'Tunai'}
                    </span>
                  </div>


                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', flex: 1 }}>
                    {order.items && order.items.map((item, idx) => (
                      <div
                        key={idx}
                        style={{
                          backgroundColor: '#0d0e17',
                          border: '1px solid #1f2233',
                          borderRadius: '8px',
                          padding: '10px 12px',
                          minWidth: 0,
                          maxWidth: '100%',
                          overflow: 'hidden'
                        }}
                      >
                        <div style={{ color: '#f1f5f9', fontWeight: '700', fontSize: '13.5px', minWidth: 0, maxWidth: '100%', overflowWrap: 'anywhere', wordBreak: 'break-word', whiteSpace: 'normal' }}>
                          <span style={{ color: '#c9973b' }}>{item.quantity}x</span> {item.product_name}
                        </div>


                        {item.variants && item.variants.map((v, vIdx) => (
                          <div key={vIdx} style={{ fontSize: '11.5px', color: '#818cf8', marginTop: '3px', marginLeft: '12px', maxWidth: '100%', overflowWrap: 'anywhere', wordBreak: 'break-word', whiteSpace: 'normal' }}>
                            • {v.variant_name}
                          </div>
                        ))}


                        {item.notes && (
                          <div
                            style={{
                              backgroundColor: 'rgba(239, 68, 68, 0.1)',
                              border: '1px solid rgba(239, 68, 68, 0.25)',
                              color: '#fca5a5',
                              fontSize: '11px',
                              padding: '4px 8px',
                              borderRadius: '4px',
                              marginTop: '6px',
                              maxWidth: '100%',
                              whiteSpace: 'pre-wrap',
                              overflowWrap: 'anywhere',
                              wordBreak: 'break-word'
                            }}
                          >
                            📝 Note: {item.notes}
                          </div>
                        )}
                      </div>
                    ))}

                    {(!order.items || order.items.length === 0) && (
                      <div style={{ fontSize: '12px', color: '#ef4444', fontStyle: 'italic', padding: '8px 0' }}>
                        Detail item tidak tersedia.
                      </div>
                    )}
                  </div>
                </div>


                <div style={{ padding: '12px 16px', borderTop: '1px solid #23253a', backgroundColor: '#13141d' }}>
                  {order.order_status === 'pending' && (
                    <>
                      {isPaid ? (
                        <button
                          onClick={() => updateOrderStatus(order.id, 'processing')}
                          style={{
                            backgroundColor: '#c9973b',
                            color: '#101116',
                            border: 'none',
                            borderRadius: '8px',
                            padding: '10px',
                            width: '100%',
                            fontWeight: '700',
                            fontSize: '13px',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '6px',
                            transition: 'background-color 0.15s ease'
                          }}
                          onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#d8a744'; }}
                          onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = '#c9973b'; }}
                        >
                          <ChefHat size={16} />
                          <span>Mulai Masak</span>
                        </button>
                      ) : (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px', alignItems: 'stretch' }}>
                          <button
                            type="button"
                            onClick={() => handleConfirmPayment(order.id)}
                            style={{
                              backgroundColor: '#0786c4',
                              color: '#ffffff',
                              border: '1px solid #1596d2',
                              borderRadius: '10px',
                              padding: '9px 10px',
                              width: '100%',
                              minWidth: 0,
                              minHeight: '54px',
                              fontWeight: '700',
                              fontSize: '11.5px',
                              lineHeight: 1.25,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '8px',
                              textAlign: 'left',
                              transition: 'background-color 0.15s ease, border-color 0.15s ease'
                            }}
                            onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#0674ad'; }}
                            onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = '#0786c4'; }}
                          >
                            <Banknote size={17} style={{ flex: '0 0 auto' }} />
                            <span style={{ minWidth: 0, display: 'block' }}>
                              <span style={{ display: 'block' }}>Terima Tunai &amp;</span>
                              <span style={{ display: 'block' }}>Siap Masak</span>
                            </span>
                          </button>
                          {String(order.payment_method).toLowerCase() === 'cash' && (
                            <button
                              type="button"
                              onClick={() => handleCancelOrder(order)}
                              disabled={cancellingOrderId === order.id}
                              style={{
                                backgroundColor: 'rgba(220, 38, 38, 0.12)',
                                color: '#fca5a5',
                                border: '1px solid rgba(239, 68, 68, 0.48)',
                                borderRadius: '10px',
                                padding: '9px 10px',
                                width: '100%',
                                minWidth: 0,
                                minHeight: '54px',
                                fontWeight: '700',
                                fontSize: '11.5px',
                                lineHeight: 1.25,
                                cursor: cancellingOrderId === order.id ? 'not-allowed' : 'pointer',
                                opacity: cancellingOrderId === order.id ? 0.65 : 1,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '8px',
                                textAlign: 'left',
                                transition: 'background-color 0.15s ease, border-color 0.15s ease'
                              }}
                              onMouseEnter={(e) => { if (cancellingOrderId !== order.id) e.currentTarget.style.backgroundColor = 'rgba(220, 38, 38, 0.22)'; }}
                              onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'rgba(220, 38, 38, 0.12)'; }}
                            >
                              <XCircle size={17} style={{ flex: '0 0 auto' }} />
                              <span style={{ minWidth: 0, display: 'block' }}>
                                {cancellingOrderId === order.id ? 'Membatalkan...' : <><span style={{ display: 'block' }}>Batalkan</span><span style={{ display: 'block' }}>Pesanan</span></>}
                              </span>
                            </button>
                          )}
                        </div>
                      )}
                    </>
                  )}

                  {order.order_status === 'processing' && (
                    <button
                      onClick={() => updateOrderStatus(order.id, 'completed')}
                      style={{
                        backgroundColor: '#166534',
                        color: '#ffffff',
                        border: 'none',
                        borderRadius: '8px',
                        padding: '10px',
                        width: '100%',
                        fontWeight: '700',
                        fontSize: '13px',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px',
                        transition: 'background-color 0.15s ease'
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#15803d'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = '#166534'; }}
                    >
                      <CheckCircle2 size={16} />
                      <span>Selesai Sajikan</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {cancelOrderToConfirm && (
        <div
          role="presentation"
          onClick={() => { if (!cancellingOrderId) setCancelOrderToConfirm(null); }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 20000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            backgroundColor: 'rgba(0, 0, 0, 0.78)',
            backdropFilter: 'blur(3px)'
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="cancel-order-title"
            aria-describedby="cancel-order-description"
            onClick={event => event.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '400px',
              minHeight: 'min(500px, calc(100vh - 32px))',
              boxSizing: 'border-box',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '48px 36px 32px',
              backgroundColor: '#171923',
              border: '1px solid #252838',
              borderRadius: '6px',
              boxShadow: '0 20px 60px rgba(0, 0, 0, 0.55)',
              textAlign: 'center'
            }}
          >
            <div
              aria-hidden="true"
              style={{
                width: '110px',
                height: '110px',
                flex: '0 0 110px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: '42px',
                border: '5px solid #ffb77f',
                borderRadius: '50%',
                color: '#ffb77f',
                fontSize: '76px',
                fontWeight: 300,
                lineHeight: 1
              }}
            >
              !
            </div>
            <h2
              id="cancel-order-title"
              style={{
                color: '#f8fafc',
                fontSize: '36px',
                fontWeight: 500,
                lineHeight: 1.2,
                margin: '0 0 24px'
              }}
            >
              Batalkan Pesanan?
            </h2>
            <p
              id="cancel-order-description"
              style={{
                maxWidth: '320px',
                color: '#f1f5f9',
                fontSize: '21px',
                fontWeight: 400,
                lineHeight: 1.42,
                margin: '0 0 36px'
              }}
            >
              Apakah Anda yakin ingin membatalkan pesanan ini? Tindakan ini tidak dapat dibatalkan.
            </p>
            <div
              style={{
                width: '100%',
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '12px'
              }}
            >
              <button
                type="button"
                disabled={Boolean(cancellingOrderId)}
                onClick={() => setCancelOrderToConfirm(null)}
                style={{
                  minWidth: '94px',
                  minHeight: '55px',
                  padding: '12px 22px',
                  border: 'none',
                  borderRadius: '5px',
                  backgroundColor: '#252838',
                  color: '#f8fafc',
                  fontSize: '17px',
                  fontWeight: 700,
                  cursor: cancellingOrderId ? 'not-allowed' : 'pointer',
                  opacity: cancellingOrderId ? 0.6 : 1
                }}
              >
                Batal
              </button>
              <button
                type="button"
                disabled={Boolean(cancellingOrderId)}
                onClick={confirmCancelOrder}
                style={{
                  minWidth: '156px',
                  minHeight: '55px',
                  padding: '12px 20px',
                  border: 'none',
                  borderRadius: '5px',
                  backgroundColor: '#d8a744',
                  color: '#171923',
                  fontSize: '17px',
                  fontWeight: 800,
                  cursor: cancellingOrderId ? 'not-allowed' : 'pointer',
                  opacity: cancellingOrderId ? 0.7 : 1
                }}
              >
                {cancellingOrderId ? 'Memproses...' : 'Ya, Lakukan!'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default KitchenDashboard;
