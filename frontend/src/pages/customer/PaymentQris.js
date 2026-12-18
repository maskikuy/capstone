import React, { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import api, { API_IMAGE_URL, getCustomerOrderHeaders } from '../../utils/api';
import { showAlert, confirmAction, notifyError, notifySuccess } from '../../utils/notify';
import {
  QRIS_FEE_LABEL,
  QRIS_FEE_MICROCOPY,
  calculateQrisAdminFee,
  formatRupiahAmount
} from '../../utils/paymentFee';

const PaymentQris = () => {
  const location = useLocation();
  const navigate = useNavigate();

  const {
    orderId,
    subtotal: stateSubtotal,
    adminFee: stateAdminFee,
    totalAmount: stateTotalAmount,
    qris_image,
    customerName,
    tableNumber
  } = location.state || {};

  const getInitialPaymentSummary = () => {
    const hasSubtotal = stateSubtotal !== undefined && stateSubtotal !== null;
    const hasAdminFee = stateAdminFee !== undefined && stateAdminFee !== null;
    const hasTotalAmount = stateTotalAmount !== undefined && stateTotalAmount !== null;

    if (hasSubtotal && hasAdminFee && hasTotalAmount) {
      return {
        subtotal: Number(stateSubtotal) || 0,
        adminFee: Number(stateAdminFee) || 0,
        totalAmount: Number(stateTotalAmount) || 0
      };
    }

    if (hasSubtotal) {
      const sub = Number(stateSubtotal) || 0;
      const fee = hasAdminFee ? (Number(stateAdminFee) || 0) : calculateQrisAdminFee(sub);
      return {
        subtotal: sub,
        adminFee: fee,
        totalAmount: hasTotalAmount ? (Number(stateTotalAmount) || 0) : (sub + fee)
      };
    }

    const total = Number(stateTotalAmount) || 0;
    const fee = hasAdminFee ? (Number(stateAdminFee) || 0) : 0;
    return {
      subtotal: Math.max(0, total - fee),
      adminFee: fee,
      totalAmount: total
    };
  };

  const [qrisImage, setQrisImage] = useState(qris_image || '');
  const [paymentSummary, setPaymentSummary] = useState(getInitialPaymentSummary);

  const [timeLeft, setTimeLeft] = useState(900);
  const [isCompleting, setIsCompleting] = useState(false);
  const [paymentVerified, setPaymentVerified] = useState(false);
  const [canCancelPayment, setCanCancelPayment] = useState(true);
  const [isCancellingPayment, setIsCancellingPayment] = useState(false);
  const pollingRef = useRef(null);

  useEffect(() => {
    if (!orderId) {
        navigate('/customer/menu');
        return;
    }

    api.get(`/order/${orderId}`, { headers: getCustomerOrderHeaders(orderId) })
      .then(res => {
        if (res.data?.qris_image && !qrisImage) setQrisImage(res.data.qris_image);
        if (res.data) {
          const fetchedSubtotal = Number(res.data.subtotal ?? 0);
          const fetchedDiscount = Number(res.data.discount_amount ?? 0);
          const fetchedAdminFee = Number(res.data.admin_fee ?? 0);
          const fetchedTotal = Number(res.data.total_amount ?? 0);
          const netSubtotal = Math.max(0, fetchedSubtotal - fetchedDiscount);

          if (fetchedTotal > 0 || fetchedSubtotal > 0) {
            setPaymentSummary({
              subtotal: netSubtotal > 0 ? netSubtotal : Math.max(0, fetchedTotal - fetchedAdminFee),
              adminFee: fetchedAdminFee,
              totalAmount: fetchedTotal > 0 ? fetchedTotal : (netSubtotal + fetchedAdminFee)
            });
          }
        }
        setCanCancelPayment(String(res.data?.payment_status || 'pending').toLowerCase() === 'pending' && String(res.data?.order_status || 'pending').toLowerCase() === 'pending');
        if (res.data?.order_status === 'cancelled') {
          navigate('/customer/status', { state: { orderId, customerName, tableNumber } });
        }
        if (res.data?.payment_status === 'paid') setPaymentVerified(true);
      })
      .catch(err => console.warn('Could not fetch order QRIS:', err));

    const timer = setInterval(() => {
      setTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);

    pollingRef.current = setInterval(async () => {
      try {
        const response = await api.get(`/order/${orderId}/payment-status`, { headers: getCustomerOrderHeaders(orderId) });
        if (response.data?.order_status === 'cancelled') {
          clearInterval(pollingRef.current);
          navigate('/customer/status', { state: { orderId, customerName, tableNumber } });
          return;
        }
        setCanCancelPayment(String(response.data?.payment_status || '').toLowerCase() === 'pending' && String(response.data?.order_status || '').toLowerCase() === 'pending');
        if (response.data && response.data.payment_status === 'paid') {
          clearInterval(pollingRef.current);
          setCanCancelPayment(false);
          setPaymentVerified(true);
        }
      } catch (err) {
      }
    }, 3000);

    return () => {
      clearInterval(timer);
      clearInterval(pollingRef.current);
    };
  }, [orderId, navigate, customerName, tableNumber]);

  const formatTime = (seconds) => {
    const min = Math.floor(seconds / 60);
    const sec = seconds % 60;
    return `${min}:${sec < 10 ? '0' : ''}${sec}`;
  };

  const handleCancelPayment = async () => {
    if (!orderId || !canCancelPayment || isCancellingPayment || paymentVerified) return;
    const confirmed = await confirmAction(
      'Batalkan Pembayaran QRIS?',
      'QRIS yang belum dibayar akan dibatalkan. Pesanan tidak diteruskan ke kasir dan stok bahan akan dikembalikan.',
      'Ya, Batalkan!'
    );
    if (!confirmed) return;

    setIsCancellingPayment(true);
    try {
      const response = await api.post(
        `/order/${orderId}/cancel-payment`,
        {},
        { headers: getCustomerOrderHeaders(orderId) }
      );
      if (pollingRef.current) clearInterval(pollingRef.current);
      notifySuccess(response.data?.message || 'Pembayaran QRIS berhasil dibatalkan.');
      navigate('/customer/status', { state: { orderId, customerName, tableNumber } });
    } catch (error) {
      notifyError(error.response?.data?.error || 'Pembayaran QRIS gagal dibatalkan. Silakan hubungi kasir.');
    } finally {
      setIsCancellingPayment(false);
    }
  };

  const handleConfirmPayment = async () => {
    if (isCompleting) return;
    setIsCompleting(true);
    try {
      const res = await api.get(`/order/${orderId}/payment-status`, { headers: getCustomerOrderHeaders(orderId) });

      if (res.data && res.data.payment_status === 'paid') {
        setPaymentVerified(true);
        if (pollingRef.current) clearInterval(pollingRef.current);
        showAlert('Pembayaran berhasil! Pesanan Anda telah diteruskan ke kasir & dapur.');
        navigate('/customer/status', {
          state: { orderId, customerName, tableNumber }
        });
      } else {
        showAlert("Pembayaran QRIS belum terdeteksi. Silakan scan kode QRIS dan selesaikan pembayaran di aplikasi m-banking / e-wallet Anda terlebih dahulu.");
      }
    } catch (err) {
      console.error('Gagal memverifikasi transaksi:', err);
      showAlert("Belum dapat memverifikasi status pembayaran. Pastikan koneksi internet stabil lalu coba beberapa saat lagi.");
    } finally {
      setIsCompleting(false);
    }
  };

  const downloadQR = async () => {
    if (!qrisImage) return;

    const imageUrl = /^https?:|^data:/i.test(qrisImage)
      ? qrisImage
      : `${API_IMAGE_URL}/${String(qrisImage).replace(/^\//, '')}`;

    try {
      const response = await fetch(imageUrl);
      if (!response.ok) throw new Error('QRIS tidak dapat diunduh');
      const blob = await response.blob();
      const file = new File([blob], `qris-order-${orderId}.png`, { type: blob.type || 'image/png' });

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: `QRIS Pesanan ${orderId}` });
        return;
      }

      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = `qris-order-${orderId}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
    } catch (error) {
      const link = document.createElement('a');
      link.href = imageUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.download = `qris-order-${orderId}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      showAlert('QRIS dibuka pada tab baru. Simpan gambar melalui menu browser.');
    }
  };

  return (
    <div className="billion-qris-page">

      <div className="status-top-divider">
        <span />
        <span className="status-divider-dot" />
        <span />
      </div>

      <div className="qris-main-wrapper">

        <div className="text-center mb-3">
          <h1 className="status-table-title" style={{ fontSize: '28px' }}>
            Meja {tableNumber || 1}
          </h1>
          {customerName && (
            <p className="status-customer-subtitle">
              A.n. {customerName}
            </p>
          )}
        </div>


        <div className="qris-timer-card mb-3">
          <small className="qris-timer-label">
            Sisa Waktu Pembayaran
          </small>
          <div className="qris-timer-clock">
            {formatTime(timeLeft)}
          </div>
        </div>


        <div className="status-luxury-card mb-3">
          <h2 className="status-card-title" style={{ color: '#ffffff', fontSize: '24px' }}>
            Scan QRIS
          </h2>
          <p style={{ color: '#a3a3a3', fontSize: '0.82rem', marginBottom: '18px' }}>
            Menerima GoPay, OVO, DANA, ShopeePay, BCA & Semua Bank
          </p>


          <div className="qris-image-container mb-3">
            {qrisImage ? (
              <img src={qrisImage} alt="QRIS Code" className="img-fluid" style={{ width: '220px', height: '220px', display: 'block' }} />
            ) : (
              <div className="d-flex align-items-center justify-content-center" style={{ width: '220px', height: '220px', background: '#f5f5f5' }}>
                <span className="spinner-border text-secondary"></span>
              </div>
            )}
          </div>


          <div className="status-realtime-wrap mb-3" style={{ marginTop: '0' }}>
            <span className="gold-realtime-spinner" />
            <small className="status-realtime-text">
              Menunggu Anda menyelesaikan pembayaran QRIS...
            </small>
          </div>


          <div className="qris-amount-box mb-3">
            <p style={{ color: '#a3a3a3', fontSize: '0.8rem', marginBottom: '4px' }}>
              Total Pembayaran:
            </p>
            <div className="d-flex justify-content-center align-items-center gap-2">
              <h3 className="qris-amount-number mb-0">
                Rp {formatRupiahAmount(paymentSummary.totalAmount)}
              </h3>
            </div>

            <div className="qris-breakdown-list">
              <div className="qris-breakdown-row">
                <span className="qris-breakdown-label">Subtotal Menu</span>
                <span className="qris-breakdown-value">Rp {formatRupiahAmount(paymentSummary.subtotal)}</span>
              </div>
              <div className="qris-breakdown-row">
                <span className="qris-breakdown-label">{QRIS_FEE_LABEL}</span>
                <span className="qris-breakdown-value">Rp {formatRupiahAmount(paymentSummary.adminFee)}</span>
              </div>
              <div className="qris-breakdown-row qris-breakdown-total">
                <span>Total Pembayaran</span>
                <span>Rp {formatRupiahAmount(paymentSummary.totalAmount)}</span>
              </div>
            </div>

            <small className="qris-fee-microcopy">
              {QRIS_FEE_MICROCOPY}
            </small>
          </div>


          <div className="qris-guide-box text-start">
            <small className="d-block fw-bold mb-1" style={{ color: '#ffffff', fontSize: '0.8rem' }}>
              💡 Petunjuk Pembayaran:
            </small>
            <small style={{ color: '#d4d4d4', fontSize: '0.75rem', lineHeight: '1.5', display: 'block' }}>
              1. Buka aplikasi e-wallet / mobile banking Anda (GoPay, DANA, OVO, BCA, dll).<br />
              2. Scan kode QRIS di atas.<br />
              3. Selesaikan pembayaran. Sistem akan memeriksa status pembayaran secara otomatis.
            </small>
          </div>
        </div>


        <div className="status-actions-group">
          {qrisImage && (
            <button
              type="button"
              className="btn-billion-outline d-flex align-items-center justify-content-center"
              onClick={downloadQR}
            >
              <i className="bi bi-download me-2"></i>
              Simpan QR ke Galeri
            </button>
          )}


          <button
            type="button"
            className="btn-billion-gold"
            disabled={!paymentVerified || isCompleting}
            onClick={handleConfirmPayment}
            style={{ opacity: !paymentVerified || isCompleting ? 0.55 : 1, cursor: !paymentVerified || isCompleting ? 'not-allowed' : 'pointer' }}
          >
            <i className="bi bi-shield-check me-2"></i>
            {isCompleting ? 'Memverifikasi Pembayaran...' : paymentVerified ? 'Selesaikan Transaksi' : 'Menunggu Pembayaran...'}
          </button>

          {!paymentVerified && (
            <button
              type="button"
              className="btn-billion-outline"
              onClick={handleCancelPayment}
              disabled={!canCancelPayment || isCancellingPayment}
              style={{
                width: '100%',
                minHeight: '44px',
                borderColor: 'rgba(255, 255, 255, 0.35)',
                color: '#d4d4d4',
                opacity: isCancellingPayment ? 0.65 : 1,
                cursor: canCancelPayment && !isCancellingPayment ? 'pointer' : 'not-allowed'
              }}
            >
              <i className="bi bi-x-circle me-2"></i>
              {isCancellingPayment ? 'Membatalkan Pembayaran...' : 'Batalkan Pembayaran'}
            </button>
          )}

          <button
            type="button"
            className="btn-qris-status-link"
            onClick={() => navigate('/customer/status', { state: { orderId, customerName, tableNumber } })}
          >
            Lihat Status Pesanan
          </button>
        </div>
      </div>

      <style>{`
        .billion-qris-page {
          min-height: 100vh;
          background: radial-gradient(ellipse at top, rgba(255, 255, 255, 0.08), transparent 55%), #0a0a0a;
          color: #f5f5f5;
          display: flex;
          flex-direction: column;
          align-items: center;
          padding: 24px 18px 40px;
        }

        .qris-main-wrapper {
          width: 100%;
          max-width: 420px;
          margin: 0 auto;
        }

        .status-top-divider {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
          width: 100%;
          max-width: 340px;
          margin: 4px auto 24px;
        }

        .status-top-divider > span:not(.status-divider-dot) {
          height: 1px;
          flex: 1;
          background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.55));
        }

        .status-top-divider > span:last-child {
          background: linear-gradient(90deg, rgba(255, 255, 255, 0.55), transparent);
        }

        .status-divider-dot {
          width: 7px;
          height: 7px;
          border-radius: 50%;
          background: #ffffff;
          box-shadow: 0 0 10px rgba(255, 255, 255, 0.45);
        }

        .status-table-title {
          font-family: Georgia, 'Times New Roman', serif;
          font-size: 30px;
          font-weight: 700;
          color: #ffffff;
          margin: 0 0 4px;
          letter-spacing: 0.3px;
        }

        .status-customer-subtitle {
          color: #a3a3a3;
          font-size: 14px;
          margin: 0;
        }

        .qris-timer-card {
          background: #141414;
          border: 1px solid rgba(255, 255, 255, 0.22);
          border-radius: 16px;
          padding: 12px 18px;
          text-align: center;
          box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
        }

        .qris-timer-label {
          color: #a3a3a3;
          text-transform: uppercase;
          font-weight: 700;
          font-size: 0.72rem;
          letter-spacing: 0.6px;
          display: block;
        }

        .qris-timer-clock {
          font-family: Georgia, 'Times New Roman', serif;
          font-weight: 700;
          color: #ffffff;
          font-size: 1.85rem;
          letter-spacing: 1.5px;
          margin-top: 2px;
        }

        .status-luxury-card {
          background: radial-gradient(ellipse at top, rgba(255, 255, 255, 0.05), transparent 55%), #141414;
          border: 1px solid rgba(255, 255, 255, 0.28);
          border-radius: 22px;
          padding: 28px 22px 24px;
          text-align: center;
          box-shadow: 0 20px 60px rgba(0, 0, 0, 0.65), 0 0 25px rgba(255, 255, 255, 0.04);
        }

        .status-card-title {
          font-family: Georgia, 'Times New Roman', serif;
          font-size: 24px;
          font-weight: 700;
          margin: 0 0 8px;
        }

        .qris-image-container {
          padding: 12px;
          display: inline-block;
          border-radius: 18px;
          background: #ffffff;
          border: 2px solid rgba(255, 255, 255, 0.4);
          box-shadow: 0 10px 30px rgba(0, 0, 0, 0.5), 0 0 20px rgba(255, 255, 255, 0.1);
        }

        .status-realtime-wrap {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
        }

        .gold-realtime-spinner {
          width: 16px;
          height: 16px;
          border: 2.2px solid rgba(255, 255, 255, 0.22);
          border-top-color: #ffffff;
          border-radius: 50%;
          animation: billion-spin 1s linear infinite;
        }

        .status-realtime-text {
          color: #a3a3a3;
          font-size: 12.5px;
        }

        @keyframes billion-spin {
          to {
            transform: rotate(360deg);
          }
        }

        .qris-amount-box {
          background: #111111;
          border: 1px solid rgba(255, 255, 255, 0.22);
          border-radius: 14px;
          padding: 14px 16px;
        }

        .qris-amount-number {
          font-family: Georgia, 'Times New Roman', serif;
          color: #ffffff;
          font-size: 1.75rem;
          font-weight: 700;
        }

        .qris-breakdown-list {
          margin-top: 12px;
          padding-top: 12px;
          border-top: 1px solid rgba(255, 255, 255, 0.14);
          display: flex;
          flex-direction: column;
          gap: 6px;
          text-align: left;
        }

        .qris-breakdown-row {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 10px;
          font-size: 0.78rem;
        }

        .qris-breakdown-label {
          color: #a3a3a3;
        }

        .qris-breakdown-value {
          color: #e5e5e5;
          font-weight: 600;
          white-space: nowrap;
        }

        .qris-breakdown-total {
          padding-top: 7px;
          margin-top: 2px;
          border-top: 1px solid rgba(255, 255, 255, 0.12);
          color: #ffffff;
          font-weight: 700;
          font-size: 0.84rem;
        }

        .qris-fee-microcopy {
          color: #a3a3a3;
          font-size: 0.72rem;
          line-height: 1.45;
          display: block;
          margin-top: 10px;
          text-align: center;
        }

        .qris-guide-box {
          background: rgba(255, 255, 255, 0.05);
          border: 1px solid rgba(255, 255, 255, 0.18);
          border-radius: 14px;
          padding: 14px 16px;
        }

        .status-actions-group {
          margin-top: 18px;
          display: flex;
          flex-direction: column;
          gap: 12px;
          width: 100%;
        }

        .btn-billion-outline {
          width: 100%;
          padding: 14px 20px;
          border-radius: 999px;
          background: #141414;
          border: 1px solid rgba(255, 255, 255, 0.45);
          color: #f5f5f5;
          font-size: 14.5px;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.2s ease;
        }

        .btn-billion-outline:hover {
          border-color: #ffffff;
          background: rgba(255, 255, 255, 0.1);
          color: #ffffff;
        }

        .btn-billion-gold {
          width: 100%;
          padding: 14px 20px;
          border-radius: 999px;
          background: linear-gradient(90deg, #e5e5e5 0%, #ffffff 50%, #d4d4d4 100%);
          border: none;
          color: #0a0a0a;
          font-size: 14.5px;
          font-weight: 700;
          cursor: pointer;
          box-shadow: 0 8px 24px rgba(255, 255, 255, 0.16);
          transition: all 0.2s ease;
          display: inline-flex;
          align-items: center;
          justify-content: center;
        }

        .btn-billion-gold:hover {
          filter: brightness(1.06);
          color: #0a0a0a;
        }

        .btn-qris-status-link {
          background: transparent;
          border: none;
          color: #a3a3a3;
          font-size: 13.5px;
          padding: 8px;
          cursor: pointer;
          transition: color 0.2s ease;
          text-align: center;
        }

        .btn-qris-status-link:hover {
          color: #ffffff;
        }
      `}</style>
    </div>
  );
};

export default PaymentQris;
