import React, { useState, useEffect } from 'react';
import api from '../../utils/api';
import { ChefHat, CheckCircle2, Banknote, XCircle } from 'lucide-react';
import { notifySuccess, notifyError, confirmAction } from '../../utils/notify';

const KitchenDashboard = () => {
  const [orders, setOrders] = useState([]);
  const [cancellingOrderId, setCancellingOrderId] = useState(null);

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

  const handleCancelOrder = async (order) => {
    if (!order || cancellingOrderId) return;

    const isConfirmed = await confirmAction(
      'Batalkan Pesanan?',
      `Apakah Anda yakin ingin membatalkan pesanan #${order.id}? Stok bahan yang sudah terpotong akan dikembalikan ke inventori.`,
      'Ya, Batalkan!'
    );

    if (!isConfirmed) return;

    const id = order.id;
    setCancellingOrderId(id);
    try {
      const response = await api.post(`/order/${id}/cancel`);
      notifySuccess(response.data?.message || `Pesanan #${id} berhasil dibatalkan.`);
      await fetchOrders();
    } catch (err) {
      console.error('Error membatalkan pesanan:', err);
      notifyError(err.response?.data?.error || 'Gagal membatalkan pesanan.');
    } finally {
      setCancellingOrderId(null);
    }
  };

  return (
    <div style={{ backgroundColor: '#0a0a0a', color: '#f5f5f5', minHeight: '100vh', padding: '24px 28px 60px' }}>


      <div className="d-flex justify-content-between align-items-center mb-4 flex-wrap gap-3">
        <div>
          <h3 style={{ color: '#ffffff', fontWeight: '700', fontSize: '1.45rem', margin: '0 0 4px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span>Dashboard Kasir & Dapur</span>
          </h3>
        </div>
        <div className="d-flex align-items-center gap-2">
          <span
            style={{
              backgroundColor: '#141414',
              border: '1px solid #333333',
              color: '#e5e5e5',
              fontSize: '12px',
              fontWeight: '600',
              padding: '6px 14px',
              borderRadius: '9999px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#ffffff', display: 'inline-block' }} />
            Live Sync: 4s
          </span>
        </div>
      </div>


      <div className="row g-4">
        {orders.length === 0 && (
          <div className="col-12 text-center py-5">
            <div
              style={{
                backgroundColor: '#141414',
                border: '1px solid #262626',
                borderRadius: '16px',
                padding: '60px 24px',
                maxWidth: '460px',
                margin: '0 auto'
              }}
            >
              <ChefHat size={48} color="#737373" style={{ marginBottom: '16px', opacity: 0.6 }} />
              <h5 style={{ color: '#ffffff', fontWeight: '700', marginBottom: '8px' }}>
                Semua Pesanan Selesai
              </h5>
              <p style={{ color: '#a3a3a3', fontSize: '13.5px', margin: 0 }}>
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
                  backgroundColor: '#141414',
                  border: isProcessing ? '2px solid #ffffff' : '1px solid #262626',
                  borderRadius: '14px',
                  overflow: 'hidden',
                  display: 'flex',
                  flexDirection: 'column',
                  height: '100%',
                  boxShadow: isProcessing ? '0 6px 20px rgba(255, 255, 255, 0.12)' : '0 4px 14px rgba(0,0,0,0.35)',
                  transition: 'all 0.2s ease'
                }}
              >

                <div
                  style={{
                    backgroundColor: isProcessing ? '#1f1f1f' : '#181818',
                    borderBottom: isProcessing ? '1px solid #525252' : '1px solid #262626',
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
                        backgroundColor: '#ffffff',
                        color: '#0a0a0a',
                        fontWeight: '800',
                        fontSize: '13px',
                        padding: '3px 10px',
                        borderRadius: '6px'
                      }}
                    >
                      {String(order.location || '').toLowerCase() === 'takeaway'
                        ? 'TAKEAWAY'
                        : `MEJA ${order.table_number || '-'}`}
                    </span>
                    <span style={{ fontSize: '12px', color: '#a3a3a3' }}>
                      #{order.id}
                    </span>
                  </div>

                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: '700',
                      padding: '3px 9px',
                      borderRadius: '9999px',
                      backgroundColor: isPaid ? 'rgba(255, 255, 255, 0.14)' : '#1a1a1a',
                      color: isPaid ? '#ffffff' : '#a3a3a3',
                      border: `1px solid ${isPaid ? 'rgba(255, 255, 255, 0.35)' : '#333333'}`
                    }}
                  >
                    {isPaid ? 'LUNAS' : 'PENDING'}
                  </span>
                </div>


                <div style={{ padding: '16px', flex: 1, display: 'flex', flexDirection: 'column' }}>
                  <div className="d-flex justify-content-between align-items-start flex-wrap mb-3" style={{ gap: '8px', minWidth: 0 }}>
                    <span style={{ color: '#ffffff', fontWeight: '600', fontSize: '13.5px', minWidth: 0, flex: '1 1 130px', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                      {order.customer_name}
                    </span>
                    <span style={{ fontSize: '11px', color: '#a3a3a3', backgroundColor: '#1a1a1a', border: '1px solid #2e2e2e', padding: '2px 8px', borderRadius: '4px', maxWidth: '100%', whiteSpace: 'normal', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                      {order.location || 'Dine-In'} • {order.payment_method === 'qris' ? 'QRIS' : 'Tunai'}
                    </span>
                  </div>


                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', flex: 1 }}>
                    {order.items && order.items.map((item, idx) => (
                      <div
                        key={idx}
                        style={{
                          backgroundColor: '#111111',
                          border: '1px solid #262626',
                          borderRadius: '8px',
                          padding: '10px 12px',
                          minWidth: 0,
                          maxWidth: '100%',
                          overflow: 'hidden'
                        }}
                      >
                        <div style={{ color: '#f5f5f5', fontWeight: '700', fontSize: '13.5px', minWidth: 0, maxWidth: '100%', overflowWrap: 'anywhere', wordBreak: 'break-word', whiteSpace: 'normal' }}>
                          <span style={{ color: '#ffffff' }}>{item.quantity}x</span> {item.product_name}
                        </div>


                        {item.variants && item.variants.map((v, vIdx) => (
                          <div key={vIdx} style={{ fontSize: '11.5px', color: '#a3a3a3', marginTop: '3px', marginLeft: '12px', maxWidth: '100%', overflowWrap: 'anywhere', wordBreak: 'break-word', whiteSpace: 'normal' }}>
                            • {v.variant_name}
                          </div>
                        ))}


                        {item.notes && (
                          <div
                            style={{
                              backgroundColor: '#1f1f1f',
                              border: '1px solid #404040',
                              color: '#e5e5e5',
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
                      <div style={{ fontSize: '12px', color: '#a3a3a3', fontStyle: 'italic', padding: '8px 0' }}>
                        Detail item tidak tersedia.
                      </div>
                    )}
                  </div>
                </div>


                <div style={{ padding: '12px 16px', borderTop: '1px solid #262626', backgroundColor: '#111111' }}>
                  {order.order_status === 'pending' && (
                    <>
                      {isPaid ? (
                        <button
                          onClick={() => updateOrderStatus(order.id, 'processing')}
                          style={{
                            backgroundColor: '#ffffff',
                            color: '#0a0a0a',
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
                          onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#e5e5e5'; }}
                          onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = '#ffffff'; }}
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
                              backgroundColor: '#ffffff',
                              color: '#0a0a0a',
                              border: '1px solid #ffffff',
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
                            onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#e5e5e5'; }}
                            onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = '#ffffff'; }}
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
                                backgroundColor: '#1f1f1f',
                                color: '#d4d4d4',
                                border: '1px solid #404040',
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
                              onMouseEnter={(e) => { if (cancellingOrderId !== order.id) e.currentTarget.style.backgroundColor = '#2e2e2e'; }}
                              onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = '#1f1f1f'; }}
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
                        backgroundColor: '#ffffff',
                        color: '#0a0a0a',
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
                      onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#e5e5e5'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = '#ffffff'; }}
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

    </div>
  );
};

export default KitchenDashboard;
