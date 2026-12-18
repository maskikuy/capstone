import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../../utils/api';
import {
  ArrowLeft,
  Calendar,
  Search,
  X,
  Receipt,
  CheckCircle2,
  Clock,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

const ITEMS_PER_PAGE = 20;

const formatRupiah = (value) =>
  `Rp ${Number(value || 0).toLocaleString('id-ID')}`;

const formatDateTime = (dateStr) => {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

const getValidPeriod = (value) =>
  ['today', 'week', 'month', 'custom_month'].includes(value) ? value : 'today';

const RevenueDetail = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  const defaultMonth = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }, []);

  const [period, setPeriod] = useState(() => getValidPeriod(searchParams.get('period')));
  const [customMonth, setCustomMonth] = useState(() => {
    const paramMonth = searchParams.get('month');
    return paramMonth && /^\d{4}-\d{2}$/.test(paramMonth) ? paramMonth : defaultMonth;
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [expandedOrderId, setExpandedOrderId] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);

  const fetchOrders = useCallback(async () => {
    try {
      const res = await api.get('/order');
      setOrders(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Gagal memuat rincian omzet', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  useEffect(() => {
    const nextParams = { period };
    if (period === 'custom_month') {
      nextParams.month = customMonth;
    }
    setSearchParams(nextParams, { replace: true });
    setCurrentPage(1);
  }, [period, customMonth, setSearchParams]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, paymentFilter]);

  const isOrderInPeriod = useCallback((orderDateStr, currentPeriod, chosenMonthStr) => {
    if (!orderDateStr) return false;
    const d = new Date(orderDateStr);
    if (Number.isNaN(d.getTime())) return false;

    const today = new Date();

    if (currentPeriod === 'today') {
      return (
        d.getFullYear() === today.getFullYear() &&
        d.getMonth() === today.getMonth() &&
        d.getDate() === today.getDate()
      );
    }

    if (currentPeriod === 'week') {
      const sevenDaysAgo = new Date(today);
      sevenDaysAgo.setDate(today.getDate() - 6);
      sevenDaysAgo.setHours(0, 0, 0, 0);
      return d >= sevenDaysAgo && d <= today;
    }

    if (currentPeriod === 'month') {
      return (
        d.getFullYear() === today.getFullYear() &&
        d.getMonth() === today.getMonth()
      );
    }

    if (currentPeriod === 'custom_month' && chosenMonthStr) {
      const [year, month] = chosenMonthStr.split('-').map(Number);
      return d.getFullYear() === year && d.getMonth() === month - 1;
    }

    return true;
  }, []);

  const periodLabel = useMemo(() => {
    const currDate = new Date();
    if (period === 'today') {
      return currDate.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      });
    }
    if (period === 'week') return '7 Hari Terakhir';
    if (period === 'month') return `${MONTH_NAMES[currDate.getMonth()]} ${currDate.getFullYear()}`;
    if (period === 'custom_month') {
      const [year, month] = customMonth.split('-').map(Number);
      return `${MONTH_NAMES[month - 1] || ''} ${year}`;
    }
    return '';
  }, [period, customMonth]);

  const periodPaidOrders = useMemo(() => {
    return orders.filter(
      (o) =>
        o.payment_status === 'paid' &&
        o.order_status !== 'cancelled' &&
        isOrderInPeriod(o.created_at, period, customMonth)
    );
  }, [orders, period, customMonth, isOrderInPeriod]);

  const periodRevenue = useMemo(() => {
    return periodPaidOrders.reduce((sum, o) => sum + (parseFloat(o.total_amount) || 0), 0);
  }, [periodPaidOrders]);

  const paymentMethodRevenue = useMemo(() => {
    return periodPaidOrders.reduce((totals, order) => {
      const method = String(order.payment_method || '').trim().toLowerCase();
      const amount = Number(order.total_amount) || 0;
      if (method === 'qris') {
        totals.qris += amount;
        totals.qrisCount += 1;
      } else if (method === 'cash' || method === 'tunai') {
        totals.cash += amount;
        totals.cashCount += 1;
      }
      return totals;
    }, { qris: 0, cash: 0, qrisCount: 0, cashCount: 0 });
  }, [periodPaidOrders]);

  const filteredOrders = useMemo(() => {
    let result = periodPaidOrders;

    if (paymentFilter !== 'all') {
      result = result.filter((o) => {
        const pm = String(o.payment_method || '').toLowerCase();
        if (paymentFilter === 'qris') return pm === 'qris';
        if (paymentFilter === 'cash') return pm === 'cash' || pm === 'tunai';
        return true;
      });
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const cleanTableQuery = q.replace(/^meja\s*/i, '').trim();

      result = result.filter((o) => {
        const idMatch = String(o.id || '').includes(q);
        const nameMatch = (o.customer_name || '').toLowerCase().includes(q);
        const tableValue = o.table_number ?? o.table ?? o.table_no ?? o.table_id ?? '';
        const tableStr = String(tableValue).toLowerCase().replace(/^meja\s*/i, '').trim();
        const normalizedTableQuery = cleanTableQuery || q.replace(/^meja\s*/i, '').trim();
        const tableMatch = Boolean(tableStr) && (
          tableStr.includes(normalizedTableQuery) ||
          `meja ${tableStr}`.includes(q)
        );
        const locationMatch = (o.location || '').toLowerCase().includes(q);
        const itemMatch = (o.items || []).some((it) =>
          (it.product_name || '').toLowerCase().includes(q)
        );
        return idMatch || nameMatch || tableMatch || locationMatch || itemMatch;
      });
    }

    return result;
  }, [periodPaidOrders, paymentFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedOrders = useMemo(() => {
    const startIdx = (safePage - 1) * ITEMS_PER_PAGE;
    return filteredOrders.slice(startIdx, startIdx + ITEMS_PER_PAGE);
  }, [filteredOrders, safePage]);

  if (loading) {
    return (
      <div className="d-flex justify-content-center align-items-center" style={{ minHeight: '60vh' }}>
        <div className="spinner-border" style={{ color: '#ffffff' }} role="status" />
      </div>
    );
  }

  return (
    <div className="revenue-page">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 pt-3 pb-3 mb-2">
        <div className="d-flex align-items-center gap-3 flex-wrap">
          <Link to="/admin/dashboard" className="revenue-back-btn">
            <ArrowLeft size={16} />
            <span>Dashboard</span>
          </Link>
          <div>
            <h3 style={{ color: '#ffffff', fontWeight: '700', fontSize: '1.45rem', margin: 0 }}>
              Rincian Omzet
            </h3>
            <span style={{ color: '#a3a3a3', fontSize: '12.5px' }}>
              Periode: {periodLabel}
            </span>
          </div>
        </div>

        <div className="d-flex align-items-center gap-2 flex-wrap">
          <div
            className="d-flex align-items-center p-1"
            style={{
              backgroundColor: '#141414',
              border: '1px solid #262626',
              borderRadius: '10px'
            }}
          >
            {[
              { key: 'today', label: 'Hari Ini' },
              { key: 'week', label: '7 Hari' },
              { key: 'month', label: 'Bulan Ini' },
              { key: 'custom_month', label: 'Pilih Bulan' }
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setPeriod(tab.key)}
                className="btn btn-sm"
                style={{
                  border: 'none',
                  borderRadius: '7px',
                  padding: '6px 14px',
                  fontSize: '12px',
                  fontWeight: period === tab.key ? '700' : '500',
                  backgroundColor: period === tab.key ? '#ffffff' : 'transparent',
                  color: period === tab.key ? '#0a0a0a' : '#a3a3a3',
                  cursor: 'pointer'
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {period === 'custom_month' && (
            <div
              className="d-flex align-items-center gap-1.5 px-2 py-1"
              style={{
                backgroundColor: '#141414',
                border: '1px solid #ffffff',
                borderRadius: '10px',
                boxShadow: '0 2px 8px rgba(255,255,255,0.08)'
              }}
            >
              <Calendar size={14} style={{ color: '#ffffff', marginLeft: '2px' }} />
              <input
                type="month"
                value={customMonth}
                onClick={(e) => { if (typeof e.currentTarget.showPicker === 'function') e.currentTarget.showPicker(); }}
                onChange={(e) => {
                  if (/^\d{4}-\d{2}$/.test(e.target.value)) setCustomMonth(e.target.value);
                }}
                className="form-control form-control-sm border-0"
                style={{
                  width: '160px',
                  minWidth: '160px',
                  backgroundColor: 'transparent',
                  color: '#f5f5f5',
                  padding: '4px 6px',
                  fontSize: '12.5px',
                  fontWeight: '600',
                  outline: 'none',
                  boxShadow: 'none',
                  cursor: 'pointer',
                  colorScheme: 'dark'
                }}
              />
            </div>
          )}
        </div>
      </div>

      <div className="revenue-card mb-3">
        <div className="revenue-summary">
          <div className="revenue-total">
            <span>Total Omzet</span>
            <strong>{formatRupiah(periodRevenue)}</strong>
          </div>

          <div className="revenue-summary-stat">
            <span>Transaksi Lunas</span>
            <strong>{periodPaidOrders.length}</strong>
          </div>

          <div className="revenue-summary-stat">
            <span>Rata-rata Transaksi</span>
            <strong>
              {formatRupiah(
                periodPaidOrders.length > 0
                  ? Math.round(periodRevenue / periodPaidOrders.length)
                  : 0
              )}
            </strong>
          </div>

          <div className="revenue-method-breakdown">
            <div className="revenue-method-stat revenue-method-qris">
              <span>Total Pembayaran QRIS</span>
              <strong>{formatRupiah(paymentMethodRevenue.qris)}</strong>
              <small>{paymentMethodRevenue.qrisCount} transaksi lunas</small>
            </div>
            <div className="revenue-method-stat revenue-method-cash">
              <span>Total Pembayaran Tunai</span>
              <strong>{formatRupiah(paymentMethodRevenue.cash)}</strong>
              <small>{paymentMethodRevenue.cashCount} transaksi lunas</small>
            </div>
          </div>
        </div>
      </div>

      <div className="revenue-card">
        <div className="revenue-tools">
          <div className="revenue-search">
            <Search size={17} />
            <input
              type="text"
              placeholder="Cari nama pelanggan, ID, meja/takeaway, atau menu..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Hapus pencarian"
              >
                <X size={15} />
              </button>
            )}
          </div>

          <div className="revenue-filter">
            <span>Metode pembayaran</span>
            <div className="revenue-filter-options">
              {[
                { key: 'all', label: 'Semua' },
                { key: 'qris', label: 'QRIS' },
                { key: 'cash', label: 'Tunai' }
              ].map((filter) => (
                <button
                  key={filter.key}
                  type="button"
                  className={paymentFilter === filter.key ? 'active' : ''}
                  onClick={() => setPaymentFilter(filter.key)}
                >
                  {filter.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="revenue-list">
          <div className="revenue-list-heading">
            <span>Daftar transaksi</span>
            <span>
              Menampilkan {paginatedOrders.length} dari {filteredOrders.length} pesanan
            </span>
          </div>

          {paginatedOrders.length === 0 ? (
            <div className="revenue-empty">
              <Receipt size={30} />
              <strong>Pesanan tidak ditemukan</strong>
              <span>Coba ubah periode, kata pencarian, atau filter pembayaran.</span>
            </div>
          ) : (
            paginatedOrders.map((order) => {
              const isExpanded = expandedOrderId === order.id;
              const isTakeaway = String(order.location || '').toLowerCase() === 'takeaway';
              const adminFee = parseFloat(order.admin_fee || 0) || 0;
              const discountAmount = parseFloat(order.discount_amount || 0) || 0;

              return (
                <div key={order.id} className="revenue-order">
                  <div className="revenue-order-main">
                    <div className="revenue-order-left">
                      <span className="revenue-order-id">#{order.id}</span>
                      <div className="revenue-customer">
                        <strong>{order.customer_name || 'Pelanggan'}</strong>
                        <span>
                          {isTakeaway
                            ? 'Takeaway'
                            : `Meja ${order.table_number || '-'} · ${order.location || 'Dine-In'}`}
                        </span>
                      </div>
                    </div>

                    <strong className="revenue-order-total">
                      {formatRupiah(order.total_amount)}
                    </strong>
                  </div>

                  <div className="revenue-order-info">
                    <div className="revenue-badges">
                      <span className="revenue-method">
                        {order.payment_method || 'QRIS'}
                      </span>
                      <span className="revenue-status">
                        <CheckCircle2 size={13} />
                        Lunas
                      </span>
                    </div>

                    <span className="revenue-date">
                      <Clock size={13} />
                      {formatDateTime(order.created_at)}
                    </span>
                  </div>

                  <button
                    type="button"
                    className="revenue-detail-toggle"
                    onClick={() => setExpandedOrderId(isExpanded ? null : order.id)}
                    aria-expanded={isExpanded}
                  >
                    <span>
                      {isExpanded ? 'Sembunyikan item' : 'Lihat item pesanan'}
                      <span className="revenue-item-count">
                        {order.items?.length || 0}
                      </span>
                    </span>
                    {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  </button>

                  {isExpanded && (
                    <div className="revenue-items">
                      {(order.items || []).length > 0 ? (
                        order.items.map((item, idx) => {
                          const basePrice = parseFloat(item.price_at_order) || 0;
                          const variantsExtra = (item.variants || []).reduce(
                            (sum, v) => sum + (parseFloat(v.variant_price) || 0),
                            0
                          );
                          const unitPrice = basePrice + variantsExtra;
                          return (
                            <div key={idx} className="revenue-item">
                              <div className="revenue-item-description">
                                <strong>{item.product_name || 'Item'}</strong>
                                <span>
                                  {item.quantity} × {formatRupiah(unitPrice)}
                                </span>
                                {item.variants && item.variants.length > 0 && (
                                  <small>
                                    Varian: {item.variants.map((v) => v.variant_name).join(', ')}
                                  </small>
                                )}
                                {item.notes && (
                                  <small>Catatan: {item.notes}</small>
                                )}
                              </div>
                              <strong className="revenue-item-subtotal">
                                {formatRupiah(unitPrice * item.quantity)}
                              </strong>
                            </div>
                          );
                        })
                      ) : (
                        <div className="revenue-no-items">
                          Tidak ada rincian item untuk pesanan ini.
                        </div>
                      )}

                      {(discountAmount > 0 || adminFee > 0) && (
                        <div className="revenue-item-breakdown">
                          <div>
                            <span>Subtotal Menu</span>
                            <span>{formatRupiah(order.subtotal ?? order.total_amount)}</span>
                          </div>
                          {discountAmount > 0 && (
                            <div>
                              <span>Diskon ({order.discount_name || 'Promo'})</span>
                              <span>- {formatRupiah(discountAmount)}</span>
                            </div>
                          )}
                          {adminFee > 0 && (
                            <div>
                              <span>Biaya Layanan QRIS (0,7% + Rp300)</span>
                              <span>{formatRupiah(adminFee)}</span>
                            </div>
                          )}
                          <div className="revenue-item-breakdown-total">
                            <span>Total Pembayaran</span>
                            <strong>{formatRupiah(order.total_amount)}</strong>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="revenue-footer">
          <span className="revenue-count">
            Total {filteredOrders.length} transaksi lunas pada periode ini
          </span>

          {totalPages > 1 && (
            <div className="revenue-pagination">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={safePage <= 1}
              >
                <ChevronLeft size={14} /> Sebelumnya
              </button>
              <span>
                Halaman {safePage} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage >= totalPages}
              >
                Berikutnya <ChevronRight size={14} />
              </button>
            </div>
          )}
        </div>
      </div>

      <style>{`
        .revenue-page {
          background-color: #0a0a0a;
          color: #f5f5f5;
          padding-bottom: 40px;
        }

        .revenue-back-btn {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          padding: 8px 14px;
          border-radius: 9px;
          background: #141414;
          border: 1px solid #333333;
          color: #e5e5e5;
          font-size: 13px;
          font-weight: 600;
          text-decoration: none;
          transition: all 0.15s ease;
        }

        .revenue-back-btn:hover {
          background: #242424;
          border-color: #ffffff;
          color: #ffffff;
        }

        .revenue-card {
          background: #141414;
          border: 1px solid #262626;
          border-radius: 15px;
          overflow: hidden;
        }

        .revenue-summary {
          display: grid;
          grid-template-columns: minmax(0, 1.5fr) minmax(140px, 0.7fr) minmax(170px, 0.8fr);
          align-items: center;
          gap: 22px;
          padding: 20px 23px;
          background: #141414;
        }

        .revenue-total {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }

        .revenue-total span,
        .revenue-summary-stat span {
          color: #a3a3a3;
          font-size: 12px;
        }

        .revenue-total strong {
          color: #ffffff;
          font-size: 28px;
          font-weight: 800;
          line-height: 1.2;
          letter-spacing: -0.5px;
        }

        .revenue-summary-stat {
          display: flex;
          flex-direction: column;
          gap: 7px;
          padding-left: 20px;
          border-left: 1px solid #2e2e2e;
        }

        .revenue-summary-stat strong {
          color: #ffffff;
          font-size: 17px;
          font-weight: 700;
        }

        .revenue-method-breakdown {
          grid-column: 1 / -1;
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 12px;
          padding-top: 4px;
        }

        .revenue-method-stat {
          display: flex;
          flex-direction: column;
          gap: 6px;
          min-width: 0;
          padding: 13px 15px;
          border: 1px solid #2e2e2e;
          border-radius: 10px;
          background: #0f0f0f;
        }

        .revenue-method-stat span {
          color: #a3a3a3;
          font-size: 11.5px;
          font-weight: 650;
        }

        .revenue-method-stat strong {
          overflow-wrap: anywhere;
          color: #ffffff;
          font-size: 18px;
          font-weight: 800;
        }

        .revenue-method-stat small {
          color: #737373;
          font-size: 10.5px;
        }

        .revenue-method-qris { border-left: 3px solid #ffffff; }
        .revenue-method-cash { border-left: 3px solid #737373; }

        .revenue-tools {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 17px;
          padding: 16px 23px;
          background: #181818;
          border-bottom: 1px solid #262626;
        }

        .revenue-search {
          min-width: 180px;
          max-width: 440px;
          width: 100%;
          height: 42px;
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 0 13px;
          background: #0f0f0f;
          border: 1px solid #333333;
          border-radius: 9px;
          color: #8a8a8a;
          transition: border-color 0.2s ease;
        }

        .revenue-search:focus-within {
          border-color: #ffffff;
        }

        .revenue-search input {
          flex: 1;
          min-width: 0;
          border: none;
          outline: none;
          background: transparent;
          color: #f5f5f5;
          font-size: 12.5px;
        }

        .revenue-search input::placeholder {
          color: #737373;
        }

        .revenue-search button {
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 0;
          border: none;
          background: transparent;
          color: #a3a3a3;
          cursor: pointer;
        }

        .revenue-filter {
          display: flex;
          flex-direction: column;
          gap: 6px;
          flex-shrink: 0;
        }

        .revenue-filter > span {
          color: #a3a3a3;
          font-size: 11px;
        }

        .revenue-filter-options {
          display: flex;
          align-items: center;
          gap: 6px;
        }

        .revenue-filter-options button {
          min-width: 60px;
          padding: 7px 13px;
          border: 1px solid #333333;
          border-radius: 7px;
          background: #1f1f1f;
          color: #a3a3a3;
          font-size: 11.5px;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.15s ease;
        }

        .revenue-filter-options button:hover {
          border-color: #ffffff;
          color: #ffffff;
        }

        .revenue-filter-options button.active {
          color: #0a0a0a;
          background: linear-gradient(135deg, #ffffff, #d4d4d4);
          border-color: #ffffff;
        }

        .revenue-list {
          padding: 18px 23px;
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .revenue-list-heading {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 4px;
          color: #e5e5e5;
          font-size: 12.5px;
          font-weight: 700;
        }

        .revenue-list-heading span:last-child {
          color: #a3a3a3;
          font-size: 11.5px;
          font-weight: 500;
        }

        .revenue-order {
          padding: 15px 17px;
          background: #1a1a1a;
          border: 1px solid #2e2e2e;
          border-radius: 11px;
          transition: border-color 0.2s ease;
        }

        .revenue-order:hover {
          border-color: #525252;
        }

        .revenue-order-main {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 15px;
        }

        .revenue-order-left {
          display: flex;
          align-items: center;
          gap: 11px;
          min-width: 0;
        }

        .revenue-order-id {
          flex-shrink: 0;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-width: 39px;
          padding: 6px 8px;
          color: #ffffff;
          background: rgba(255,255,255,0.08);
          border: 1px solid rgba(255,255,255,0.22);
          border-radius: 6px;
          font-size: 11px;
          font-weight: 700;
        }

        .revenue-customer {
          display: flex;
          flex-direction: column;
          gap: 3px;
          min-width: 0;
        }

        .revenue-customer strong {
          color: #ffffff;
          font-size: 13.5px;
          font-weight: 700;
          overflow-wrap: anywhere;
        }

        .revenue-customer span {
          color: #a3a3a3;
          font-size: 11.5px;
        }

        .revenue-order-total {
          flex-shrink: 0;
          color: #ffffff;
          font-size: 16px;
          font-weight: 800;
          white-space: nowrap;
        }

        .revenue-order-info {
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 9px;
          margin-top: 13px;
        }

        .revenue-badges {
          display: flex;
          align-items: center;
          gap: 7px;
        }

        .revenue-method,
        .revenue-status {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 5px 9px;
          border-radius: 20px;
          font-size: 10.5px;
          font-weight: 600;
        }

        .revenue-method {
          color: #e5e5e5;
          background: rgba(255,255,255,0.08);
          border: 1px solid rgba(255,255,255,0.2);
          text-transform: uppercase;
        }

        .revenue-status {
          color: #ffffff;
          background: rgba(255,255,255,0.14);
          border: 1px solid rgba(255,255,255,0.3);
        }

        .revenue-date {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          color: #a3a3a3;
          font-size: 11.5px;
        }

        .revenue-detail-toggle {
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-top: 12px;
          padding: 11px 0 0;
          border: none;
          border-top: 1px solid #2e2e2e;
          background: transparent;
          color: #e5e5e5;
          font-size: 11.5px;
          font-weight: 600;
          text-align: left;
          cursor: pointer;
        }

        .revenue-detail-toggle > span {
          display: inline-flex;
          align-items: center;
          gap: 8px;
        }

        .revenue-detail-toggle:hover {
          color: #ffffff;
        }

        .revenue-item-count {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-width: 19px;
          height: 19px;
          padding: 0 5px;
          background: rgba(255,255,255,0.12);
          border-radius: 5px;
          color: #ffffff;
          font-size: 10px;
        }

        .revenue-items {
          margin-top: 11px;
          padding: 12px 14px;
          background: #101010;
          border: 1px solid #262626;
          border-radius: 8px;
        }

        .revenue-item {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 14px;
          padding: 10px 0;
          border-bottom: 1px solid #242424;
        }

        .revenue-item:first-child { padding-top: 0; }
        .revenue-item:last-child { padding-bottom: 0; border-bottom: none; }

        .revenue-item-description {
          min-width: 0;
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .revenue-item-description strong {
          color: #ffffff;
          font-size: 12.5px;
          font-weight: 600;
        }

        .revenue-item-description span {
          color: #a3a3a3;
          font-size: 11.5px;
        }

        .revenue-item-description small {
          color: #8a8a8a;
          font-size: 10.5px;
        }

        .revenue-item-subtotal {
          flex-shrink: 0;
          color: #ffffff;
          font-size: 12.5px;
          font-weight: 700;
          white-space: nowrap;
        }

        .revenue-item-breakdown {
          margin-top: 10px;
          padding-top: 10px;
          border-top: 1px dashed #333333;
          display: flex;
          flex-direction: column;
          gap: 5px;
          font-size: 11.5px;
          color: #a3a3a3;
        }

        .revenue-item-breakdown > div {
          display: flex;
          justify-content: space-between;
          gap: 12px;
        }

        .revenue-item-breakdown-total {
          padding-top: 5px;
          color: #ffffff;
          font-weight: 700;
        }

        .revenue-no-items {
          color: #a3a3a3;
          font-size: 11.5px;
        }

        .revenue-empty {
          min-height: 200px;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 10px;
          text-align: center;
          color: #d4d4d4;
        }

        .revenue-empty strong {
          color: #ffffff;
          font-size: 14px;
        }

        .revenue-empty span {
          color: #a3a3a3;
          font-size: 12px;
        }

        .revenue-footer {
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 12px;
          padding: 14px 23px;
          background: #181818;
          border-top: 1px solid #262626;
        }

        .revenue-count {
          color: #a3a3a3;
          font-size: 11.5px;
        }

        .revenue-pagination {
          display: inline-flex;
          align-items: center;
          gap: 10px;
          font-size: 12px;
          color: #d4d4d4;
        }

        .revenue-pagination button {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 6px 12px;
          border-radius: 7px;
          border: 1px solid #333333;
          background: #1f1f1f;
          color: #e5e5e5;
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
        }

        .revenue-pagination button:hover:not(:disabled) {
          border-color: #ffffff;
          color: #ffffff;
        }

        .revenue-pagination button:disabled {
          opacity: 0.45;
          cursor: not-allowed;
        }

        @media (max-width: 650px) {
          .revenue-summary {
            grid-template-columns: 1fr 1fr;
            gap: 13px;
            padding: 16px;
          }

          .revenue-total {
            grid-column: 1 / -1;
            padding-bottom: 12px;
            border-bottom: 1px solid #2e2e2e;
          }

          .revenue-summary-stat {
            padding-left: 0;
            border-left: none;
          }

          .revenue-method-breakdown {
            grid-template-columns: 1fr;
            gap: 8px;
          }

          .revenue-tools {
            align-items: stretch;
            flex-direction: column;
            padding: 13px 16px;
            gap: 12px;
          }

          .revenue-search {
            max-width: none;
          }

          .revenue-list {
            padding: 14px 13px;
          }

          .revenue-footer {
            padding: 13px 15px;
          }
        }
      `}</style>
    </div>
  );
};

export default RevenueDetail;
