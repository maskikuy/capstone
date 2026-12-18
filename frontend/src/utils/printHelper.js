const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

const toNumber = (value) => {
  const number = Number.parseFloat(value);
  return Number.isFinite(number) ? number : 0;
};

const formatRp = (value) => Math.round(toNumber(value)).toLocaleString('id-ID');

const formatDate = (value) => {
  const date = value ? new Date(value) : new Date();
  return Number.isNaN(date.getTime())
    ? new Date().toLocaleString('id-ID')
    : date.toLocaleString('id-ID');
};

/**
 * Template cetak mengikuti struktur visual CustomerReceipt.
 * customer: tampilkan harga, total, dan metode pembayaran.
 * kitchen: kerangka visual sama, tetapi tanpa harga/total pembayaran.
 */
export const printReceipt = (order, type = 'customer') => {
  if (!order) return false;

  const isKitchen = type === 'kitchen';
  const logoUrl = `${window.location.origin}/images/bilion-coffee-logo-black.png`;
  const items = Array.isArray(order.items) ? order.items : [];
  const orderId = escapeHtml(order.id ?? order.order_id ?? '-');
  const customerName = escapeHtml(order.customer_name || 'Guest');
  const isTakeaway = String(order.location || '').toLowerCase() === 'takeaway';
  const tableNumber = escapeHtml(order.table_number || '-');
  const location = escapeHtml(order.location || '-');
  const paymentMethod = escapeHtml(order.payment_method || '-').toUpperCase();
  const dateDisplay = escapeHtml(formatDate(order.created_at));

  const rowStyle = 'display:flex;justify-content:space-between;align-items:flex-start;gap:10px;min-width:0;max-width:100%;overflow-wrap:anywhere;word-break:break-word;';
  const valueStyle = 'min-width:0;max-width:68%;text-align:right;overflow-wrap:anywhere;word-break:break-word;';

  const itemRows = items.length ? items.map(item => {
    const variants = Array.isArray(item.variants)
      ? item.variants
      : (typeof item.variants === 'string' && item.variants.trim()
        ? [{ variant_name: item.variants, variant_price: 0 }]
        : []);
    const basePrice = toNumber(item.price_at_order ?? item.price);
    const variantTotal = variants.reduce((sum, variant) => sum + toNumber(variant.variant_price), 0);
    const quantity = Math.max(0, toNumber(item.quantity));
    const unitPrice = basePrice + variantTotal;
    const lineTotal = unitPrice * quantity;
    const productName = escapeHtml(item.product_name || item.name || 'Produk');
    const variantNames = variants
      .map(variant => escapeHtml(`${variant.variant_group_name ? `${variant.variant_group_name}: ` : ''}${variant.variant_name || variant.name || ''}`))
      .filter(Boolean).join(', ');
    const notes = escapeHtml(item.notes || '');

    return `
      <div class="item-row">
        <div class="item-heading" style="${rowStyle}">
          <span class="item-name">${productName}</span>
          ${!isKitchen ? `<span class="item-price">Rp ${formatRp(lineTotal)}</span>` : ''}
        </div>
        ${!isKitchen ? `<div class="item-subline" style="${rowStyle}"><span>${quantity} x Rp ${formatRp(unitPrice)}</span></div>` : ''}
        ${variantNames ? `<div class="variant">+ ${variantNames}</div>` : ''}
        ${notes ? `<div class="note">Catatan: ${notes}</div>` : ''}
      </div>`;
  }).join('') : '<div class="empty-items">- Tidak ada item -</div>';

  const adminFee = toNumber(order.admin_fee);
  const subtotalAmount = order.subtotal !== undefined && order.subtotal !== null
    ? toNumber(order.subtotal)
    : Math.max(0, toNumber(order.total_amount) - adminFee);

  const adminFeeSection = adminFee > 0 ? `
      <div class="fee-breakdown">
        <div class="meta-row"><span>Subtotal Menu</span><span class="meta-value">Rp ${formatRp(subtotalAmount)}</span></div>
        <div class="meta-row"><span>Biaya Layanan QRIS (0,7% + Rp300)</span><span class="meta-value">Rp ${formatRp(adminFee)}</span></div>
      </div>` : '';

  const financialSection = isKitchen ? '' : `
    <div class="financial-section">
      ${adminFeeSection}
      <div class="total-row" style="${rowStyle}">
        <span>TOTAL</span><strong>Rp ${formatRp(order.total_amount)}</strong>
      </div>
      <div class="payment-method">Metode: ${paymentMethod}</div>
    </div>`;

  const footer = isKitchen
    ? '<div class="footer"><strong>SEGERA DIPROSES!</strong></div>'
    : `<div class="footer">
        <p>Terima Kasih sudah mampir!</p>
        <p>Password Wifi: <strong>miegoreng123</strong></p>
        <p class="footer-italic">Simpan gambar ini sebagai bukti transaksi.</p>
      </div>`;

  const htmlContent = `<!doctype html>
  <html lang="id"><head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${isKitchen ? 'Tiket Dapur' : 'Nota Pesanan'} #${orderId} - Billion Coffee</title>
    <style>
      *{box-sizing:border-box}
      html,body{margin:0;padding:0;background:#f1f2f5;color:#000;min-width:0}
      body{font-family:"Courier New",Courier,monospace;padding:18px 12px;}
      .receipt{display:block;width:100%;max-width:350px;margin:0 auto;padding:24px;border:1px solid #ddd;border-radius:4px;background:#fff;color:#000;overflow:hidden;overflow-wrap:anywhere;word-break:break-word;box-shadow:0 8px 28px rgba(0,0,0,.12)}
      .receipt-header{text-align:center;margin-bottom:12px;padding-bottom:9px;border-bottom:2px dashed #000}
      .receipt-logo{display:block;width:min(58mm,82%);max-width:100%;max-height:22mm;height:auto;object-fit:contain;margin:0 auto 3mm}
      .receipt-type{margin-top:5px;font-size:10px;font-weight:700;letter-spacing:.7px}
      .date{margin-top:7px;font-size:12px}
      .meta{display:grid;gap:4px;margin-bottom:12px;font-size:12px;min-width:0}
      .meta-row{${rowStyle}} .meta-value{${valueStyle}}
      .items{min-width:0;margin-bottom:16px;padding-bottom:9px;border-bottom:2px dashed #000}
      .item-row{margin-bottom:10px;font-size:12px;min-width:0;max-width:100%}.item-row:last-child{margin-bottom:0}
      .item-name{min-width:0;flex:1 1 auto;font-weight:700;overflow-wrap:anywhere;word-break:break-word}
      .item-price{min-width:0;max-width:45%;flex:0 1 auto;text-align:right;font-weight:700;overflow-wrap:anywhere;word-break:break-word}
      .item-subline{margin-top:2px;color:#666;font-size:11px}
      .variant{padding-left:10px;color:#555;font-size:11px;overflow-wrap:anywhere;word-break:break-word}
      .note{padding-left:10px;color:#b91c1c;font-size:11px;overflow-wrap:anywhere;word-break:break-word}
      .empty-items{padding:8px 0;color:#666;text-align:center;font-size:11px}
      .financial-section{min-width:0;margin:2px 0 24px}.fee-breakdown{display:grid;gap:3px;margin-bottom:6px;padding-bottom:6px;border-bottom:1px dashed #999;font-size:12px}.total-row{font-size:18px;font-weight:800}
      .total-row strong{max-width:68%;text-align:right;font-size:16px;overflow-wrap:anywhere;word-break:break-word}
      .payment-method{margin-top:8px;color:#666;text-align:center;font-size:11px;overflow-wrap:anywhere}
      .footer{color:#555;text-align:center;font-size:11px;overflow-wrap:anywhere}.footer p{margin:0 0 4px}
      .footer-italic{margin-top:8px!important;font-style:italic}.footer-muted{display:inline-block;margin-top:6px;color:#666;font-size:10px}
      .powered{margin-top:8px;color:#777;font-size:10px}
      /* Preview layar dibuat seperti nota mobile; ukuran media cetak dipisahkan di bawah. */
      @page{size:80mm auto;margin:0}
      @media print{
        html,body{width:80mm!important;min-width:80mm!important;max-width:80mm!important;margin:0!important;padding:0!important;background:#fff!important}
        body{display:block!important;font-size:12px!important}
        .receipt{display:block!important;width:74mm!important;min-width:0!important;max-width:74mm!important;margin:0 auto!important;padding:3mm!important;border:0!important;border-radius:0!important;box-shadow:none!important;overflow:visible!important}
        .receipt-header,.item-row{break-inside:avoid;page-break-inside:avoid}
        .item-heading,.meta-row,.total-row{min-width:0;max-width:100%;}
        .item-name,.variant,.note,.meta-value,.total-row strong{overflow-wrap:anywhere!important;word-break:break-word!important;white-space:normal!important}
      }
    </style>
  </head><body>
    <main class="receipt">
      <header class="receipt-header">
        <img class="receipt-logo" src="${logoUrl}" alt="Billion Coffee" />
        ${isKitchen ? '<div class="receipt-type">TIKET DAPUR</div>' : ''}
        <div class="date">${dateDisplay}</div>
      </header>
      <section class="meta">
        <div class="meta-row"><span>Order ID:</span><strong class="meta-value">#${orderId}</strong></div>
        <div class="meta-row"><span>Pelanggan:</span><span class="meta-value">${customerName}</span></div>
        ${isTakeaway
          ? '<div class="meta-row"><span>Layanan:</span><strong class="meta-value">TAKEAWAY</strong></div>'
          : `<div class="meta-row"><span>Meja:</span><strong class="meta-value">${tableNumber}</strong></div>
        <div class="meta-row"><span>Tipe:</span><span class="meta-value">${location}</span></div>`}
      </section>
      <section class="items">${itemRows}</section>
      ${financialSection}${footer}
    </main>
    <script>
      window.addEventListener('load',()=>setTimeout(()=>{window.focus();window.print();},250));
      window.addEventListener('afterprint',()=>window.close());
    </script>
  </body></html>`;

  const printWindow = window.open('', '_blank', 'width=420,height=720');
  if (!printWindow) return false;
  printWindow.document.open();
  printWindow.document.write(htmlContent);
  printWindow.document.close();
  return true;
};
