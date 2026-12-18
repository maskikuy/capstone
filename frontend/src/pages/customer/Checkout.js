import React, { useState, useEffect, useRef } from 'react';
import api, { API_IMAGE_URL } from '../../utils/api';
import { useNavigate } from 'react-router-dom';
import { notifyError, showAlert } from '../../utils/notify';
import {
  QRIS_FEE_LABEL,
  QRIS_FEE_MICROCOPY,
  calculateQrisAdminFee,
  formatRupiahAmount
} from '../../utils/paymentFee';
const CartItemQuantity = ({ quantity, onChange, onRemove }) => {
  const [localQty, setLocalQty] = useState(quantity.toString());

  useEffect(() => {
    setLocalQty(quantity.toString());
  }, [quantity]);

  const handleInputChange = (e) => {
    const val = e.target.value.replace(/[^0-9]/g, '');
    setLocalQty(val);
    
    if (val !== '') {
      const parsed = parseInt(val, 10);
      if (parsed > 0) {
        onChange(parsed);
      }
    }
  };

  const handleBlur = () => {
    if (localQty === '' || parseInt(localQty, 10) <= 0) {
      setLocalQty(quantity.toString());
      onChange(quantity);
    } else {
      const parsed = parseInt(localQty, 10);
      setLocalQty(parsed.toString());
      onChange(parsed);
    }
  };

  const handleMinus = () => {
    if (quantity <= 1) {
      onRemove();
    } else {
      onChange(quantity - 1);
    }
  };

  const handlePlus = () => {
    onChange(quantity + 1);
  };

  return (
    <div
      className="d-flex align-items-center"
      style={{
        border: '1px solid rgba(255, 255, 255, 0.28)',
        borderRadius: '999px',
        overflow: 'hidden',
        height: '34px',
        backgroundColor: '#111111'
      }}
    >
      <button
        type="button"
        onClick={handleMinus}
        className="btn d-flex align-items-center justify-content-center p-0"
        style={{
          width: '32px',
          height: '100%',
          border: 'none',
          borderRadius: '0',
          backgroundColor: '#1a1a1a',
          color: '#ffffff',
          fontSize: '1rem',
          fontWeight: '600',
          cursor: 'pointer'
        }}
      >
        -
      </button>
      <input
        type="text"
        inputMode="numeric"
        value={localQty}
        onChange={handleInputChange}
        onBlur={handleBlur}
        className="text-center p-0 fw-bold"
        style={{
          width: '42px',
          height: '100%',
          borderTop: 'none',
          borderBottom: 'none',
          borderLeft: '1px solid rgba(255, 255, 255, 0.2)',
          borderRight: '1px solid rgba(255, 255, 255, 0.2)',
          borderRadius: '0',
          fontSize: '0.9rem',
          outline: 'none',
          color: '#ffffff',
          backgroundColor: '#111111',
          boxShadow: 'none'
        }}
      />
      <button
        type="button"
        onClick={handlePlus}
        className="btn d-flex align-items-center justify-content-center p-0"
        style={{
          width: '32px',
          height: '100%',
          border: 'none',
          borderRadius: '0',
          backgroundColor: '#1a1a1a',
          color: '#ffffff',
          fontSize: '1rem',
          fontWeight: '600',
          cursor: 'pointer'
        }}
      >
        +
      </button>
    </div>
  );
};

const Checkout = () => {
  const navigate = useNavigate();
  const [cart, setCart] = useState([]);
  const [tableNumber, setTableNumber] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('qris');
  const [diningMethod, setDiningMethod] = useState('dine-in');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitLockRef = useRef(false);

  useEffect(() => {
    const savedCart = localStorage.getItem('wow_cart');
    const savedTable = localStorage.getItem('wow_table');
    const savedLocation = localStorage.getItem('wow_location');
    
    if (savedCart) setCart(JSON.parse(savedCart));
    if (savedTable) setTableNumber(savedTable);
    if (savedLocation) setDiningMethod(savedLocation);
  }, []);

  const cartSubtotal = cart.reduce((sum, item) => sum + item.totalPrice, 0);
  const qrisAdminFee = paymentMethod === 'qris' ? calculateQrisAdminFee(cartSubtotal) : 0;
  const finalTotal = cartSubtotal + qrisAdminFee;

  const handleRemoveItem = (tempId) => {
    const newCart = cart.filter(item => item.tempId !== tempId);
    setCart(newCart);
    localStorage.setItem('wow_cart', JSON.stringify(newCart));
  };

  const getProductUnitPrice = (product, qty) => {
    if (product.price_type === 'grosir' && qty >= product.grosir_min_qty) {
      return parseFloat(product.grosir_price_per_unit);
    }
    return parseFloat(product.base_price);
  };

  const handleUpdateQuantity = (tempId, newQty) => {
    if (newQty <= 0) {
      handleRemoveItem(tempId);
      return;
    }

    const newCart = cart.map((item) => {
      if (item.tempId === tempId) {
        const activeUnitPrice = getProductUnitPrice(item.product, newQty);
        const variantsPrice = (item.variants || []).reduce(
          (total, v) => total + parseFloat(v.extra_price),
          0
        );
        const totalPrice = (activeUnitPrice + variantsPrice) * newQty;

        return {
          ...item,
          quantity: newQty,
          unitPrice: activeUnitPrice,
          totalPrice
        };
      }
      return item;
    });

    setCart(newCart);
    localStorage.setItem('wow_cart', JSON.stringify(newCart));
  };

  const handleUpdateNotes = (tempId, notes) => {
    const updatedCart = cart.map(item => item.tempId === tempId ? { ...item, notes } : item);
    setCart(updatedCart);
    localStorage.setItem('wow_cart', JSON.stringify(updatedCart));
  };

  const handleSubmitOrder = async () => {
    if (submitLockRef.current) return;
    if (!customerName.trim()) {
      showAlert('Mohon isi nama Anda terlebih dahulu');
      return;
    }

    if (cart.length === 0) {
      showAlert('Keranjang belanja Anda kosong');
      return;
    }

    submitLockRef.current = true;
    setIsSubmitting(true);

    try {
      const itemsPayload = cart.map(item => ({
        product_id: item.product.id,
        quantity: item.quantity,
        price_at_order: item.unitPrice !== undefined ? item.unitPrice : item.product.base_price,
        notes: String(item.notes || '').trim() || null,
        itemVariants: (item.variants || []).map(v => ({
          variant_id: v.id,
          variant_name: v.name,
          variant_group_name: v.group_name || null,
          variant_price: v.extra_price
        }))
      }));

      const payload = {
        table_number: tableNumber || 0,
        customer_name: customerName,
        location: diningMethod,
        subtotal: cartSubtotal,
        admin_fee: qrisAdminFee,
        total_amount: finalTotal,
        payment_method: paymentMethod,
        payment_status: 'pending',
        order_status: 'pending',
        items: itemsPayload
      };

      const fingerprint = JSON.stringify(payload);
      let storedRequest = null;
      try { storedRequest = JSON.parse(sessionStorage.getItem('wow_checkout_idempotency') || 'null'); } catch (error) { storedRequest = null; }
      const idempotencyKey = storedRequest?.fingerprint === fingerprint
        ? storedRequest.key
        : (window.crypto?.randomUUID?.() || `checkout-${Date.now()}-${Math.random().toString(36).slice(2)}`);
      sessionStorage.setItem('wow_checkout_idempotency', JSON.stringify({ fingerprint, key: idempotencyKey }));
      const res = await api.post('/order', payload, { headers: { 'Idempotency-Key': idempotencyKey } });
      const newOrderId = res.data.id;
      if (res.data.customer_access_token) {
        sessionStorage.setItem(`billion_order_access_${String(newOrderId)}`, res.data.customer_access_token);
      }
      sessionStorage.removeItem('wow_checkout_idempotency');

      localStorage.removeItem('wow_cart');
      localStorage.removeItem('wow_location');
      sessionStorage.removeItem('wow_location');
      sessionStorage.removeItem('wow_table');

      if (paymentMethod === 'qris') {
        const responseSubtotal = Number(res.data.subtotal ?? cartSubtotal);
        const responseAdminFee = Number(res.data.admin_fee ?? qrisAdminFee);
        const responseTotalAmount = Number(res.data.total_amount ?? (responseSubtotal + responseAdminFee));

        navigate('/customer/payment-qris', { 
            state: { 
                orderId: newOrderId,
                subtotal: responseSubtotal,
                adminFee: responseAdminFee,
                totalAmount: responseTotalAmount,
                qris_image: res.data.qris_image,
                payment_link_url: res.data.payment_link_url,
                customerName, 
                tableNumber 
            } 
        });
      } else {
        showAlert('Pesanan Berhasil Dibuat! Silakan lakukan pembayaran tunai di kasir.');
        navigate('/customer/status', { 
          state: { 
            orderId: newOrderId,
            customerName, 
            tableNumber 
          } 
        });
      }
    } catch (err) {
      console.error(err);
      const serverMsg = err.response?.data?.error || err.response?.data?.message;
      notifyError(serverMsg || 'Gagal membuat pesanan. Silakan coba lagi.');
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const inputStyle = {
    backgroundColor: '#111111',
    border: '1px solid rgba(255, 255, 255, 0.25)',
    color: '#ffffff',
    borderRadius: '12px',
    padding: '12px 14px',
    fontSize: '0.92rem'
  };

  return (
    <div className="billion-checkout-page">
<div className="status-top-divider">
        <span />
        <span className="status-divider-dot" />
        <span />
      </div>

      <div className="checkout-main-wrapper">
<div className="text-center mb-4">
          <h1 className="status-table-title" style={{ fontSize: '28px' }}>
            Konfirmasi Pesanan
          </h1>
          <p className="status-customer-subtitle">
            Ringkasan menu dan metode pelayanan pesanan Anda
          </p>
        </div>
<div className="status-luxury-card mb-4" style={{ textAlign: 'left', padding: '0', overflow: 'hidden' }}>
          <div
            className="p-3 px-4 d-flex justify-content-between align-items-center"
            style={{
              borderBottom: '1px solid rgba(255, 255, 255, 0.16)',
              background: 'rgba(255, 255, 255, 0.04)'
            }}
          >
            <h2 className="mb-0 fw-bold" style={{ color: '#ffffff', fontSize: '1.05rem', fontFamily: "Georgia, 'Times New Roman', serif" }}>
              Ringkasan Pesanan ({diningMethod === 'takeaway' ? 'Takeaway' : `Meja ${tableNumber || '-'}`})
            </h2>
            <span style={{ fontSize: '0.8rem', color: '#a3a3a3' }}>
              {cart.length} item
            </span>
          </div>

          <div className="checkout-items">
            {cart.map((item) => {
              const imageSource = item.product.image_url
                ? (/^(https?:\/\/|data:image\/|blob:)/i.test(item.product.image_url) ? item.product.image_url : `${API_IMAGE_URL}/${String(item.product.image_url).replace(/^\/+/, '')}`)
                : '/images/productplaceholder.png';

              return (
                <div key={item.tempId} className="checkout-item">
                  <div className="checkout-item-image-wrap">
                    <img
                      src={imageSource}
                      alt={item.product.name}
                      className="checkout-item-image"
                      onError={(event) => {
                        if (event.currentTarget.src.endsWith('/images/productplaceholder.png')) return;
                        event.currentTarget.src = '/images/productplaceholder.png';
                      }}
                    />
                  </div>
                  <div className="checkout-item-content">
                    <div className="checkout-item-top">
                      <div className="checkout-item-info">
                        <h3>{item.product.name}</h3>
                        {(item.variants || []).length > 0 && <span>+ {(item.variants || []).map(variant => variant.name).join(', ')}</span>}
                      </div>
                      <strong className="checkout-item-price">Rp {Number(item.totalPrice || 0).toLocaleString('id-ID')}</strong>
                    </div>
                    <div className="checkout-item-note-editor">
                      <label htmlFor={`checkout-note-${item.tempId}`}>Catatan tambahan</label>
                      <textarea
                        id={`checkout-note-${item.tempId}`}
                        className="checkout-item-note-input"
                        rows={2}
                        value={item.notes || ''}
                        onChange={event => handleUpdateNotes(item.tempId, event.target.value)}
                        placeholder="Contoh: Less sugar, tanpa es, saus dipisah"
                        aria-label={`Catatan tambahan untuk ${item.product.name}`}
                      />
                    </div>
                    <div className="checkout-item-bottom">
                      <span className="checkout-item-unit">{item.quantity} × Rp {Number(item.unitPrice || item.product.base_price || 0).toLocaleString('id-ID')}</span>
                      <div className="checkout-item-controls">
                        <CartItemQuantity
                          quantity={item.quantity}
                          onChange={(newQty) => handleUpdateQuantity(item.tempId, newQty)}
                          onRemove={() => handleRemoveItem(item.tempId)}
                        />
                        <button type="button" className="btn-item-delete" onClick={() => handleRemoveItem(item.tempId)} title="Hapus" aria-label={`Hapus ${item.product.name}`}>✕</button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
            {cart.length === 0 && <div className="checkout-empty">Keranjang Kosong</div>}
          </div>

          <div
            className="checkout-payment-breakdown py-3 px-4"
            style={{
              backgroundColor: 'rgba(255, 255, 255, 0.05)',
              borderTop: '1px solid rgba(255, 255, 255, 0.16)'
            }}
          >
            {paymentMethod === 'qris' ? (
              <>
                <div className="checkout-breakdown-row">
                  <span className="checkout-breakdown-label">Subtotal Menu</span>
                  <span className="checkout-breakdown-value">Rp {formatRupiahAmount(cartSubtotal)}</span>
                </div>
                <div className="checkout-breakdown-row">
                  <span className="checkout-breakdown-label">{QRIS_FEE_LABEL}</span>
                  <span className="checkout-breakdown-value">Rp {formatRupiahAmount(qrisAdminFee)}</span>
                </div>
                <div className="checkout-breakdown-row checkout-breakdown-total">
                  <span style={{ color: '#e5e5e5', fontWeight: '700', fontSize: '0.95rem' }}>Total Pembayaran</span>
                  <span style={{ color: '#ffffff', fontWeight: '800', fontSize: '1.35rem', fontFamily: "Georgia, 'Times New Roman', serif" }}>
                    Rp {formatRupiahAmount(finalTotal)}
                  </span>
                </div>
                <small className="checkout-fee-microcopy">
                  {QRIS_FEE_MICROCOPY}
                </small>
              </>
            ) : (
              <div className="d-flex justify-content-between align-items-center">
                <span style={{ color: '#d4d4d4', fontWeight: '600', fontSize: '0.95rem' }}>Total Pembayaran</span>
                <span style={{ color: '#ffffff', fontWeight: '800', fontSize: '1.35rem', fontFamily: "Georgia, 'Times New Roman', serif" }}>
                  Rp {formatRupiahAmount(cartSubtotal)}
                </span>
              </div>
            )}
          </div>
        </div>
<div className="status-luxury-card mb-4" style={{ textAlign: 'left', padding: '24px' }}>
          <div className="mb-3">
            <label style={{ color: '#d4d4d4', fontWeight: '600', fontSize: '0.88rem', marginBottom: '8px', display: 'block' }}>
              Nama Pemesan <span style={{ color: '#ffffff' }}>*</span>
            </label>
            <input
              type="text"
              className="form-control"
              placeholder="Masukkan nama Anda"
              value={customerName}
              onChange={e => setCustomerName(e.target.value)}
              style={inputStyle}
              required
            />
          </div>

          <div className="mb-3">
            <label style={{ color: '#d4d4d4', fontWeight: '600', fontSize: '0.88rem', marginBottom: '8px', display: 'block' }}>
              Tipe Pelayanan
            </label>
            <div className="d-flex gap-2">
              <button
                type="button"
                className="btn flex-fill py-2 fw-bold d-flex align-items-center justify-content-center gap-2"
                style={{
                  borderRadius: '999px',
                  backgroundColor: diningMethod === 'dine-in' ? 'rgba(255, 255, 255, 0.15)' : '#111111',
                  border: diningMethod === 'dine-in' ? '1.5px solid #ffffff' : '1px solid rgba(255, 255, 255, 0.22)',
                  color: diningMethod === 'dine-in' ? '#ffffff' : '#a3a3a3',
                  fontSize: '0.88rem',
                  transition: 'all 0.2s ease'
                }}
                onClick={() => {
                  setDiningMethod('dine-in');
                  localStorage.setItem('wow_location', 'dine-in');
                }}
              >
                Makan di Sini
              </button>
              <button
                type="button"
                className="btn flex-fill py-2 fw-bold d-flex align-items-center justify-content-center gap-2"
                style={{
                  borderRadius: '999px',
                  backgroundColor: diningMethod === 'takeaway' ? 'rgba(255, 255, 255, 0.15)' : '#111111',
                  border: diningMethod === 'takeaway' ? '1.5px solid #ffffff' : '1px solid rgba(255, 255, 255, 0.22)',
                  color: diningMethod === 'takeaway' ? '#ffffff' : '#a3a3a3',
                  fontSize: '0.88rem',
                  transition: 'all 0.2s ease'
                }}
                onClick={() => {
                  setDiningMethod('takeaway');
                  localStorage.setItem('wow_location', 'takeaway');
                }}
              >
                Bawa Pulang
              </button>
            </div>
          </div>

          <div className="mb-1">
            <label style={{ color: '#d4d4d4', fontWeight: '600', fontSize: '0.88rem', marginBottom: '8px', display: 'block' }}>
              Metode Pembayaran
            </label>
            <select
              className="form-select"
              value={paymentMethod}
              onChange={e => setPaymentMethod(e.target.value)}
              style={inputStyle}
            >
              <option value="qris" style={{ backgroundColor: '#111111', color: '#ffffff' }}>QRIS (Otomatis & Cepat)</option>
              <option value="cash" style={{ backgroundColor: '#111111', color: '#ffffff' }}>Tunai (Bayar di Kasir)</option>
            </select>
            {paymentMethod === 'qris' && (
              <small
                style={{
                  color: '#a3a3a3',
                  fontSize: '0.76rem',
                  display: 'block',
                  marginTop: '8px',
                  lineHeight: 1.45
                }}
              >
                {QRIS_FEE_MICROCOPY}
              </small>
            )}
          </div>
        </div>
<div className="status-actions-group">
          <button
            type="button"
            className="btn-billion-gold"
            style={{
              cursor: isSubmitting || cart.length === 0 ? 'not-allowed' : 'pointer',
              opacity: isSubmitting || cart.length === 0 ? 0.6 : 1
            }}
            onClick={handleSubmitOrder}
            disabled={isSubmitting || cart.length === 0}
          >
            {isSubmitting
              ? 'Memproses...'
              : (paymentMethod === 'qris' ? 'Lanjut ke Pembayaran QRIS' : 'Selesaikan Transaksi (Bayar Tunai)')}
          </button>
          <button
            type="button"
            className="btn-billion-outline"
            onClick={() => navigate(-1)}
          >
            Kembali ke Menu
          </button>
        </div>
      </div>

      <style>{`
        .billion-checkout-page {
          min-height: 100vh;
          background: radial-gradient(ellipse at top, rgba(255, 255, 255, 0.08), transparent 55%), #0a0a0a;
          color: #f5f5f5;
          display: flex;
          flex-direction: column;
          align-items: center;
          padding: 24px 18px 40px;
        }

        .billion-checkout-page .form-control:focus,
        .billion-checkout-page .form-select:focus {
          border-color: #ffffff;
          box-shadow: 0 0 0 0.2rem rgba(255, 255, 255, 0.18);
        }

        .billion-checkout-page .form-control::placeholder {
          color: #737373;
        }

        .checkout-main-wrapper {
          width: 100%;
          max-width: 480px;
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

        .checkout-items {
          background: transparent;
        }

        .checkout-item {
          display: grid;
          grid-template-columns: 64px minmax(0, 1fr);
          gap: 14px;
          padding: 16px 18px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.12);
        }

        .checkout-item-image-wrap {
          width: 64px;
          height: 64px;
          border-radius: 12px;
          overflow: hidden;
          background: #111111;
          border: 1px solid rgba(255, 255, 255, 0.16);
          flex-shrink: 0;
        }

        .checkout-item-image {
          width: 100%;
          height: 100%;
          display: block;
          object-fit: cover;
        }

        .checkout-item-content {
          min-width: 0;
          display: flex;
          flex-direction: column;
          gap: 9px;
        }

        .checkout-item-top {
          display: grid;
          grid-template-columns: minmax(0, 1fr) auto;
          gap: 12px;
          align-items: start;
        }

        .checkout-item-info {
          min-width: 0;
        }

        .checkout-item-info h3 {
          color: #ffffff;
          font-size: 0.96rem;
          font-family: Georgia, 'Times New Roman', serif;
          font-weight: 700;
          line-height: 1.35;
          margin: 0;
          overflow-wrap: anywhere;
        }

        .checkout-item-info span {
          display: block;
          color: #a3a3a3;
          font-size: 0.74rem;
          line-height: 1.45;
          margin-top: 3px;
          overflow-wrap: anywhere;
        }

        .checkout-item-note-editor {
          display: flex;
          flex-direction: column;
          gap: 5px;
          width: 100%;
          min-width: 0;
        }

        .checkout-item-note-editor label {
          color: #a3a3a3;
          font-size: 0.7rem;
          font-weight: 600;
        }

        .checkout-item-note-input {
          display: block;
          width: 100%;
          min-width: 0;
          min-height: 54px;
          max-height: 100px;
          padding: 9px 11px;
          resize: vertical;
          overflow-y: auto;
          border: 1px solid rgba(255, 255, 255, 0.2);
          border-radius: 10px;
          outline: none;
          background: #111111;
          color: #f5f5f5;
          font: inherit;
          font-size: 0.78rem;
          line-height: 1.45;
          overflow-wrap: anywhere;
          box-sizing: border-box;
        }

        .checkout-item-note-input::placeholder {
          color: #737373;
        }

        .checkout-item-note-input:focus {
          border-color: #ffffff;
          box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.12);
        }

        .checkout-item-price {
          max-width: 42%;
          color: #ffffff;
          font-size: 0.88rem;
          line-height: 1.3;
          text-align: right;
          white-space: normal;
          overflow-wrap: anywhere;
          word-break: break-word;
        }

        .checkout-item-bottom {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          min-width: 0;
        }

        .checkout-item-unit {
          color: #737373;
          font-size: 0.7rem;
          overflow-wrap: anywhere;
        }

        .checkout-item-controls {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-shrink: 0;
        }

        .checkout-empty {
          padding: 24px 18px;
          text-align: center;
          color: #a3a3a3;
        }

        .checkout-payment-breakdown {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .checkout-breakdown-row {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
        }

        .checkout-breakdown-label {
          color: #a3a3a3;
          font-size: 0.84rem;
        }

        .checkout-breakdown-value {
          color: #e5e5e5;
          font-size: 0.88rem;
          font-weight: 600;
          white-space: nowrap;
        }

        .checkout-breakdown-total {
          padding-top: 10px;
          margin-top: 2px;
          border-top: 1px solid rgba(255, 255, 255, 0.14);
        }

        .checkout-fee-microcopy {
          color: #a3a3a3;
          font-size: 0.74rem;
          line-height: 1.45;
          display: block;
          margin-top: 4px;
        }

        .btn-item-delete {
          width: 32px;
          height: 32px;
          border-radius: 50%;
          border: 1px solid rgba(255, 255, 255, 0.35);
          background: rgba(255, 255, 255, 0.06);
          color: #e5e5e5;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          cursor: pointer;
        }

        @media (max-width: 380px) {
          .checkout-item {
            grid-template-columns: 56px minmax(0, 1fr);
            gap: 11px;
            padding: 14px 14px;
          }

          .checkout-item-image-wrap {
            width: 56px;
            height: 56px;
          }

          .checkout-item-top {
            grid-template-columns: minmax(0, 1fr);
            gap: 5px;
          }

          .checkout-item-price {
            text-align: left;
          }

          .checkout-item-bottom {
            align-items: flex-end;
          }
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

        .status-luxury-card {
          background: radial-gradient(ellipse at top, rgba(255, 255, 255, 0.05), transparent 55%), #141414;
          border: 1px solid rgba(255, 255, 255, 0.28);
          border-radius: 22px;
          box-shadow: 0 20px 60px rgba(0, 0, 0, 0.65), 0 0 25px rgba(255, 255, 255, 0.04);
        }

        .btn-item-delete {
          width: 32px;
          height: 32px;
          border-radius: 50%;
          background: #141414;
          border: 1px solid rgba(255, 255, 255, 0.35);
          color: #d4d4d4;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          font-size: 0.82rem;
          cursor: pointer;
          transition: all 0.2s ease;
        }

        .btn-item-delete:hover {
          background: rgba(255, 255, 255, 0.14);
          border-color: #ffffff;
          color: #ffffff;
        }

        .status-actions-group {
          margin-top: 10px;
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
          display: inline-flex;
          align-items: center;
          justify-content: center;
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
      `}</style>
    </div>
  );
};

export default Checkout;
