import React from 'react';

export const CustomerReceipt = ({ order, receiptRef }) => {
  if (!order) return null;

  const formatRp = (value) => {
    const number = Number.parseFloat(value);
    return (Number.isFinite(number) ? number : 0).toLocaleString('id-ID');
  };

  const parsedDate = order.created_at ? new Date(order.created_at) : new Date();
  const dateDisplay = Number.isNaN(parsedDate.getTime())
    ? new Date().toLocaleString('id-ID')
    : parsedDate.toLocaleString('id-ID');

  const receiptRowStyle = {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: '10px',
    minWidth: 0,
    maxWidth: '100%',
    overflowWrap: 'anywhere',
    wordBreak: 'break-word'
  };

  const valueStyle = {
    minWidth: 0,
    maxWidth: '68%',
    textAlign: 'right',
    overflowWrap: 'anywhere',
    wordBreak: 'break-word'
  };

  return (
    <div
      ref={receiptRef}
      className="bg-white p-4 mx-auto"
      style={{
        width: '100%',
        maxWidth: '350px',
        color: '#000',
        fontFamily: '"Courier New", Courier, monospace',
        border: '1px solid #ddd',
        height: 'auto',
        boxSizing: 'border-box',
        overflow: 'hidden',
        overflowWrap: 'anywhere',
        wordBreak: 'break-word'
      }}
    >
      <div className="text-center mb-3 pb-2" style={{ borderBottom: '2px dashed #000' }}>
        <img
          src="/images/bilion-coffee-logo-black.png"
          alt="Billion Coffee"
          style={{ display: 'block', width: 'min(220px, 82%)', maxHeight: '84px', height: 'auto', objectFit: 'contain', margin: '0 auto 8px' }}
        />
        <div className="mt-2" style={{ fontSize: '12px' }}>{dateDisplay}</div>
      </div>

      <div className="mb-3" style={{ fontSize: '12px', display: 'grid', gap: '4px', minWidth: 0 }}>
        <div style={receiptRowStyle}>
          <span>Order ID:</span>
          <span className="fw-bold" style={valueStyle}>#{order.id}</span>
        </div>
        <div style={receiptRowStyle}>
          <span>Pelanggan:</span>
          <span style={valueStyle}>{order.customer_name || 'Guest'}</span>
        </div>
        {String(order.location || '').toLowerCase() === 'takeaway' ? (
          <div style={receiptRowStyle}>
            <span>Layanan:</span>
            <span className="fw-bold text-uppercase" style={valueStyle}>Takeaway</span>
          </div>
        ) : (
          <>
            <div style={receiptRowStyle}>
              <span>Meja:</span>
              <span className="fw-bold" style={valueStyle}>{order.table_number || '-'}</span>
            </div>
            <div style={receiptRowStyle}>
              <span>Tipe:</span>
              <span className="text-uppercase" style={valueStyle}>{order.location || '-'}</span>
            </div>
          </>
        )}
      </div>

      <div className="mb-3 pb-2" style={{ borderBottom: '2px dashed #000', minWidth: 0 }}>
        {Array.isArray(order.items) && order.items.length > 0 ? (
          order.items.map((item, index) => {
            const variants = Array.isArray(item.variants) ? item.variants : [];
            const basePrice = Number.parseFloat(item.price_at_order || 0) || 0;
            const variantsTotal = variants.reduce(
              (total, variant) => total + (Number.parseFloat(variant.variant_price || 0) || 0),
              0
            );
            const quantity = Number.parseFloat(item.quantity) || 0;
            const unitPrice = basePrice + variantsTotal;
            const subtotal = unitPrice * quantity;

            return (
              <div key={item.id || index} className="mb-2" style={{ fontSize: '12px', minWidth: 0, maxWidth: '100%' }}>
                <div style={{ ...receiptRowStyle, fontWeight: 700 }}>
                  <span style={{ minWidth: 0, flex: '1 1 auto', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                    {item.product_name || 'Produk'}
                  </span>
                  <span style={{ minWidth: 0, maxWidth: '45%', textAlign: 'right', flex: '0 1 auto', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                    Rp {formatRp(subtotal)}
                  </span>
                </div>
                <div style={{ ...receiptRowStyle, fontSize: '11px', color: '#666' }}>
                  <span>{quantity} x Rp {formatRp(unitPrice)}</span>
                </div>
                {variants.length > 0 && (
                  <div style={{ fontSize: '11px', paddingLeft: '10px', color: '#555', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                    + {variants.map((variant) => `${variant.variant_group_name ? `${variant.variant_group_name}: ` : ''}${variant.variant_name}`).filter(Boolean).join(', ')}
                  </div>
                )}
                {item.notes && (
                  <div style={{ fontSize: '11px', paddingLeft: '10px', color: '#333333', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                    Catatan: {item.notes}
                  </div>
                )}
              </div>
            );
          })
        ) : (
          <div className="text-center text-muted fst-italic py-2">- Tidak ada item -</div>
        )}
      </div>

      <div className="mb-4" style={{ minWidth: 0 }}>
        {Number.parseFloat(order.admin_fee || 0) > 0 && (
          <div style={{ fontSize: '12px', marginBottom: '6px', paddingBottom: '6px', borderBottom: '1px dashed #999', display: 'grid', gap: '3px' }}>
            <div style={receiptRowStyle}>
              <span>Subtotal Menu</span>
              <span style={valueStyle}>Rp {formatRp(order.subtotal ?? (Number.parseFloat(order.total_amount || 0) - Number.parseFloat(order.admin_fee || 0)))}</span>
            </div>
            <div style={receiptRowStyle}>
              <span>Biaya Layanan QRIS (0,7% + Rp300)</span>
              <span style={valueStyle}>Rp {formatRp(order.admin_fee)}</span>
            </div>
          </div>
        )}
        <div style={{ ...receiptRowStyle, fontWeight: 700, fontSize: '18px' }}>
          <span>TOTAL</span>
          <span style={{ ...valueStyle, fontSize: '16px' }}>Rp {formatRp(order.total_amount)}</span>
        </div>
        <div className="text-center mt-2" style={{ fontSize: '11px', color: '#666', overflowWrap: 'anywhere' }}>
          Metode: {order.payment_method || '-'}
        </div>
      </div>

      <div className="text-center" style={{ fontSize: '11px', color: '#555', overflowWrap: 'anywhere' }}>
        <p className="mb-1">Terima Kasih sudah mampir!</p>
        <p className="mb-0">Password Wifi: <strong>miegoreng123</strong></p>
        <p className="mt-2 mb-0 fst-italic">Simpan gambar ini sebagai bukti transaksi.</p>
      </div>
    </div>
  );
};
