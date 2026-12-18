
import React, { useEffect, useState, useCallback, useMemo } from 'react';
import api from '../../utils/api';
import ProductImage from '../../components/ProductImage';
import { Link, useNavigate } from 'react-router-dom';
import {
  Banknote,
  FileText,
  Users,
  Clock,
  ChevronRight,
  ArrowUpRight,
  Calendar
} from 'lucide-react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip
} from 'recharts';

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

const formatRupiah = (value) =>
  `Rp ${Number(value || 0).toLocaleString('id-ID')}`;

const Dashboard = () => {
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  const [period, setPeriod] = useState('today');

  const now = useMemo(() => new Date(), []);
  const currentYearMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const [customMonth, setCustomMonth] = useState(currentYearMonth);

  const openRevenuePage = () => {
    const query = period === 'custom_month'
      ? `?period=${encodeURIComponent(period)}&month=${encodeURIComponent(customMonth)}`
      : `?period=${encodeURIComponent(period)}`;
    navigate(`/admin/revenue${query}`);
  };

  const fetchData = useCallback(async () => {
    try {
      const [orderRes, productRes] = await Promise.all([
        api.get('/order'),
        api.get('/product')
      ]);

      setOrders(orderRes.data || []);
      setProducts(productRes.data || []);
    } catch (err) {
      console.error('Gagal memuat dashboard', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const isOrderInPeriod = useCallback((orderDateStr, currentPeriod, chosenMonthStr) => {
    if (!orderDateStr) return false;

    const d = new Date(orderDateStr);
    if (isNaN(d.getTime())) return false;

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

      return (
        d.getFullYear() === year &&
        d.getMonth() === month - 1
      );
    }

    return true;
  }, []);

  const getPeriodTitle = useCallback(() => {
    const currDate = new Date();

    if (period === 'today') return 'OMZET HARI INI';
    if (period === 'week') return 'OMZET 7 HARI TERAKHIR';
    if (period === 'month') return `OMZET BULAN INI (${MONTH_NAMES[currDate.getMonth()]})`;

    if (period === 'custom_month') {
      const [year, month] = customMonth.split('-').map(Number);
      return `OMZET ${(MONTH_NAMES[month - 1] || '').toUpperCase()} ${year}`;
    }

    return 'OMZET';
  }, [period, customMonth]);

  const periodOrders = useMemo(() => {
    return orders.filter((o) =>
      isOrderInPeriod(o.created_at, period, customMonth)
    );
  }, [orders, period, customMonth, isOrderInPeriod]);

  const periodPaidOrders = useMemo(() => {
    return periodOrders.filter((o) => o.payment_status === 'paid');
  }, [periodOrders]);

  const paymentMethodCounts = useMemo(() => {
    return periodOrders.reduce((counts, order) => {
      const method = String(order.payment_method || '').trim().toLowerCase();
      if (method === 'qris') counts.qris += 1;
      if (method === 'cash' || method === 'tunai') counts.cash += 1;
      return counts;
    }, { qris: 0, cash: 0 });
  }, [periodOrders]);

  const periodRevenue = useMemo(() => {
    return periodPaidOrders.reduce(
      (sum, o) => sum + (parseFloat(o.total_amount) || 0),
      0
    );
  }, [periodPaidOrders]);

  const activeOrdersCount = useMemo(() => {
    return orders.filter(
      (o) => o.order_status === 'pending' || o.order_status === 'processing'
    ).length;
  }, [orders]);

  const unavailableItemsCount = useMemo(() => {
    return products.filter(
      (p) => p.is_available === 0 || p.is_available === false
    ).length;
  }, [products]);

  const topProducts = useMemo(() => {
    return products.slice(0, 4);
  }, [products]);

  const chartData = useMemo(() => {
    if (period === 'month' || period === 'custom_month') {
      let targetYear = now.getFullYear();
      let targetMonth = now.getMonth();

      if (period === 'custom_month' && customMonth) {
        const [y, m] = customMonth.split('-').map(Number);
        targetYear = y;
        targetMonth = m - 1;
      }

      const daysInMonth = new Date(
        targetYear,
        targetMonth + 1,
        0
      ).getDate();

      return [...Array(daysInMonth)].map((_, i) => {
        const day = i + 1;

        const omzet = orders
          .filter((o) => {
            if (o.payment_status !== 'paid') return false;

            const d = new Date(o.created_at);

            return (
              d.getFullYear() === targetYear &&
              d.getMonth() === targetMonth &&
              d.getDate() === day
            );
          })
          .reduce(
            (sum, o) => sum + (parseFloat(o.total_amount) || 0),
            0
          );

        return {
          name: `${day}`,
          fullDate: `${day} ${MONTH_NAMES[targetMonth]} ${targetYear}`,
          omzet
        };
      });
    }

    return [...Array(7)].map((_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (6 - i));

      const fullDateStr = d.toLocaleDateString('id-ID');
      const day = d.getDate();
      const month = d.getMonth() + 1;

      const omzet = orders
        .filter(
          (o) =>
            new Date(o.created_at).toLocaleDateString('id-ID') === fullDateStr &&
            o.payment_status === 'paid'
        )
        .reduce(
          (sum, o) => sum + (parseFloat(o.total_amount) || 0),
          0
        );

      return {
        name: `${day}/${month}`,
        fullDate: d.toLocaleDateString('id-ID', {
          day: 'numeric',
          month: 'short',
          year: 'numeric'
        }),
        omzet
      };
    });
  }, [period, customMonth, orders, now]);

  const chartTitle = useMemo(() => {
    if (period === 'month') {
      return `Tren Penjualan Harian (${MONTH_NAMES[now.getMonth()]} ${now.getFullYear()})`;
    }

    if (period === 'custom_month') {
      const [year, month] = customMonth.split('-').map(Number);
      return `Tren Penjualan Harian (${MONTH_NAMES[month - 1]} ${year})`;
    }

    return 'Tren Penjualan (7 Hari Terakhir)';
  }, [period, customMonth, now]);

  if (loading) {
    return (
      <div
        className="d-flex justify-content-center align-items-center"
        style={{ minHeight: '60vh' }}
      >
        <div
          className="spinner-border"
          style={{ color: '#ffffff' }}
          role="status"
        />
      </div>
    );
  }

  return (
    <div style={{
      backgroundColor: '#0a0a0a',
      color: '#f5f5f5',
      paddingBottom: '30px'
    }}>


      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 pt-3 pb-3 mb-2">
        <div>
          <h3 style={{
            color: '#ffffff',
            fontWeight: '700',
            fontSize: '1.45rem',
            margin: 0
          }}>
            Dashboard Admin
          </h3>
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


      <div className="row g-3 mb-4">


        <div className="col-12 col-sm-6 col-xl-3">
          <div
            onClick={openRevenuePage}
            title="Klik untuk membuka halaman rincian omzet"
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                openRevenuePage();
              }
            }}
            style={{
              backgroundColor: '#141414',
              border: '1px solid rgba(255,255,255,0.35)',
              borderRadius: '12px',
              padding: '16px 20px',
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              minHeight: '136px',
              cursor: 'pointer',
              transition: 'all 0.2s ease'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.transform = 'translateY(-2px)';
              e.currentTarget.style.boxShadow = '0 8px 24px rgba(255,255,255,0.08)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.transform = 'none';
              e.currentTarget.style.boxShadow = 'none';
            }}
          >
            <div className="d-flex align-items-center justify-content-between mb-2">
              <div className="d-flex align-items-center gap-2">
                <span style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '26px',
                  height: '26px',
                  borderRadius: '6px',
                  backgroundColor: 'rgba(255,255,255,0.1)',
                  color: '#ffffff'
                }}>
                  <Banknote size={15} />
                </span>

                <span style={{
                  color: '#e5e5e5',
                  fontSize: '11px',
                  fontWeight: '700',
                  letterSpacing: '0.4px'
                }}>
                  {getPeriodTitle()}
                </span>
              </div>

              <span style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '3px',
                backgroundColor: 'rgba(255,255,255,0.08)',
                color: '#ffffff',
                fontSize: '10.5px',
                fontWeight: '600',
                padding: '2px 8px',
                borderRadius: '9999px',
                border: '1px solid rgba(255,255,255,0.25)'
              }}>
                Lihat Detail <ArrowUpRight size={12} />
              </span>
            </div>

            <div style={{
              color: '#ffffff',
              fontSize: '1.65rem',
              fontWeight: '700'
            }}>
              {formatRupiah(periodRevenue)}
            </div>

            <div
              className="d-flex align-items-center justify-content-between pt-1"
              style={{ fontSize: '11.5px' }}
            >
              <span style={{ color: '#a3a3a3' }}>
                {periodPaidOrders.length} pesanan berhasil
              </span>

              <span style={{
                color: '#e5e5e5',
                fontWeight: '600'
              }}>
                Klik rincian &gt;
              </span>
            </div>
          </div>
        </div>


        <div className="col-12 col-sm-6 col-xl-3">
          <div style={{
            backgroundColor: '#141414',
            border: '1px solid #262626',
            borderRadius: '12px',
            padding: '16px 20px',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            minHeight: '136px'
          }}>
            <div className="d-flex align-items-center gap-2 mb-2">
              <span style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '26px',
                height: '26px',
                borderRadius: '6px',
                backgroundColor: 'rgba(255,255,255,0.08)',
                color: '#a3a3a3'
              }}>
                <FileText size={15} />
              </span>

              <span style={{
                color: '#a3a3a3',
                fontSize: '11px',
                fontWeight: '700',
                letterSpacing: '0.4px'
              }}>
                PESANAN
              </span>
            </div>

            <div style={{
              color: '#ffffff',
              fontSize: '1.65rem',
              fontWeight: '700'
            }}>
              {periodOrders.length}
            </div>

            <div style={{
              display: 'flex',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '7px',
              color: '#a3a3a3',
              fontSize: '11.5px',
              lineHeight: 1.4
            }}>
              <span>
                <strong style={{ color: '#ffffff', fontWeight: '600' }}>QRIS</strong>
                {' '}{paymentMethodCounts.qris}
              </span>
              <span style={{ color: '#525252' }}>•</span>
              <span>
                <strong style={{ color: '#d4d4d4', fontWeight: '600' }}>Tunai</strong>
                {' '}{paymentMethodCounts.cash}
              </span>
            </div>
          </div>
        </div>


        <div className="col-12 col-sm-6 col-xl-3">
          <div style={{
            backgroundColor: '#141414',
            border: '1px solid #262626',
            borderRadius: '12px',
            padding: '16px 20px',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            minHeight: '136px'
          }}>
            <div className="d-flex align-items-center gap-2 mb-2">
              <span style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '26px',
                height: '26px',
                borderRadius: '6px',
                backgroundColor: 'rgba(255,255,255,0.08)',
                color: '#d4d4d4'
              }}>
                <Users size={15} />
              </span>

              <span style={{
                color: '#d4d4d4',
                fontSize: '11px',
                fontWeight: '700',
                letterSpacing: '0.4px'
              }}>
                ANTREAN DAPUR
              </span>
            </div>

            <div style={{
              color: '#ffffff',
              fontSize: '1.65rem',
              fontWeight: '700'
            }}>
              {activeOrdersCount}
            </div>

            <div style={{ color: '#a3a3a3', fontSize: '11.5px' }}>
              Pending / Processing
            </div>
          </div>
        </div>


        <div className="col-12 col-sm-6 col-xl-3">
          <div style={{
            backgroundColor: '#141414',
            border: '1px solid #262626',
            borderRadius: '12px',
            padding: '16px 20px',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            minHeight: '136px'
          }}>
            <div className="d-flex align-items-center gap-2 mb-2">
              <span style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '26px',
                height: '26px',
                borderRadius: '6px',
                backgroundColor: 'rgba(255,255,255,0.08)',
                color: '#a3a3a3'
              }}>
                <Clock size={15} />
              </span>

              <span style={{
                color: '#a3a3a3',
                fontSize: '11px',
                fontWeight: '700',
                letterSpacing: '0.4px'
              }}>
                MENU HABIS
              </span>
            </div>

            <div style={{
              color: '#ffffff',
              fontSize: '1.65rem',
              fontWeight: '700'
            }}>
              {unavailableItemsCount}
            </div>

            <div>
              <Link
                to="/admin/products"
                style={{
                  color: '#e5e5e5',
                  fontSize: '11.5px',
                  textDecoration: 'none',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '3px'
                }}
              >
                Cek Stok <ArrowUpRight size={12} />
              </Link>
            </div>
          </div>
        </div>
      </div>


      <div className="row g-3">


        <div className="col-12 col-lg-8">
          <div style={{
            backgroundColor: '#141414',
            border: '1px solid #262626',
            borderRadius: '14px',
            padding: '20px 24px',
            height: '100%'
          }}>
            <div className="d-flex flex-wrap justify-content-between align-items-center mb-2">
              <h5 style={{
                color: '#f5f5f5',
                fontSize: '14.5px',
                fontWeight: '600',
                margin: 0
              }}>
                {chartTitle}
              </h5>

              <small style={{
                color: '#a3a3a3',
                fontSize: '11.5px'
              }}>
                Omzet Periode:{' '}
                <strong style={{ color: '#ffffff' }}>
                  {formatRupiah(periodRevenue)}
                </strong>
              </small>
            </div>

            <div className="d-flex justify-content-center align-items-center gap-2 mb-3">
              <div style={{
                width: '32px',
                height: '3px',
                background: 'linear-gradient(90deg,#737373,#ffffff,#a3a3a3)',
                borderRadius: '4px'
              }} />

              <span style={{
                fontSize: '11.5px',
                color: '#d4d4d4'
              }}>
                Omzet (Rp)
              </span>
            </div>

            <div style={{ width: '100%', height: '330px' }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={chartData}
                  margin={{ top: 10, right: 15, left: -20, bottom: 5 }}
                >
                  <CartesianGrid stroke="#242424" />

                  <XAxis
                    dataKey="name"
                    stroke="#737373"
                    tick={{ fill: '#8a8a8a', fontSize: 11 }}
                    tickLine={false}
                    axisLine={{ stroke: '#333333' }}
                  />

                  <YAxis
                    stroke="#737373"
                    tick={{ fill: '#8a8a8a', fontSize: 11 }}
                    tickLine={false}
                    axisLine={{ stroke: '#333333' }}
                    domain={[0, 'auto']}
                  />

                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#141414',
                      borderColor: '#333333',
                      borderRadius: '8px',
                      color: '#f5f5f5',
                      fontSize: '12px'
                    }}
                    formatter={(val) => [
                      formatRupiah(val),
                      'Omzet'
                    ]}
                    labelFormatter={(label, payload) =>
                      payload?.[0]?.payload?.fullDate || label
                    }
                  />

                  <Line
                    type="linear"
                    dataKey="omzet"
                    stroke="#ffffff"
                    strokeWidth={2}
                    dot={{ r: 3, fill: '#ffffff', stroke: '#d4d4d4' }}
                    activeDot={{ r: 5, fill: '#ffffff' }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>


        <div className="col-12 col-lg-4 d-flex flex-column gap-3" style={{ minWidth: 0, maxWidth: '100%' }}>


          <div style={{
            backgroundColor: '#141414',
            border: '1px solid #262626',
            borderRadius: '14px',
            padding: '20px',
            width: '100%',
            minWidth: 0,
            maxWidth: '100%',
            boxSizing: 'border-box'
          }}>
            <div className="d-flex justify-content-between align-items-center mb-3" style={{ minWidth: 0, gap: '12px' }}>
              <h5 style={{
                color: '#f5f5f5',
                fontSize: '14.5px',
                fontWeight: '600',
                margin: 0
              }}>
                Menu Preview
              </h5>

              <Link
                to="/admin/products"
                style={{
                  color: '#e5e5e5',
                  fontSize: '11.5px',
                  textDecoration: 'none'
                }}
              >
                Lihat Semua
              </Link>
            </div>

            <div className="d-flex flex-column gap-3" style={{ width: '100%', minWidth: 0, maxWidth: '100%' }}>
              {topProducts.length > 0 ? (
                topProducts.map((product) => (
                  <div
                    key={product.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px',
                      width: '100%',
                      minWidth: 0,
                      maxWidth: '100%'
                    }}
                  >
                    <div style={{
                      width: '38px',
                      height: '38px',
                      minWidth: '38px',
                      borderRadius: '8px',
                      overflow: 'hidden',
                      backgroundColor: '#1f1f1f',
                      flex: '0 0 38px'
                    }}>
                      <ProductImage
                        src={product.image_url}
                        alt={product.name}
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    </div>

                    <span style={{
                      color: '#f5f5f5',
                      fontSize: '13.5px',
                      fontWeight: '500',
                      textTransform: 'lowercase',
                      display: 'block',
                      flex: '1 1 0%',
                      width: '100%',
                      minWidth: 0,
                      maxWidth: '100%',
                      whiteSpace: 'normal',
                      overflowWrap: 'anywhere',
                      wordBreak: 'break-word',
                      lineHeight: 1.4
                    }}>
                      {product.name}
                    </span>
                  </div>
                ))
              ) : (
                <div style={{ color: '#a3a3a3', fontSize: '13px' }}>
                  Belum ada menu.
                </div>
              )}
            </div>
          </div>


          <div style={{
            backgroundColor: '#141414',
            border: '1px solid #262626',
            borderRadius: '14px',
            padding: '20px'
          }}>
            <h5 style={{
              color: '#f5f5f5',
              fontSize: '14.5px',
              fontWeight: '600',
              marginBottom: '10px'
            }}>
              Aksi Cepat
            </h5>

            <div className="d-flex flex-column">
              {[
                { label: 'Tambah Menu Baru', to: '/admin/product/new' },
                { label: 'Cetak QR Code Meja', to: '/admin/qr-codes' },
                { label: 'Pengaturan Google Review', to: '/admin/google-review' },
                { label: 'Buat Akun Dapur', to: '/admin/users' }
              ].map((action, idx, arr) => (
                <Link
                  key={action.label}
                  to={action.to}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '12px 2px',
                    borderBottom: idx === arr.length - 1 ? 'none' : '1px solid #242424',
                    color: '#d4d4d4',
                    textDecoration: 'none',
                    fontSize: '13px',
                    transition: 'color 0.15s ease'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.color = '#ffffff';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.color = '#d4d4d4';
                  }}
                >
                  <span>{action.label}</span>
                  <ChevronRight size={15} color="#737373" />
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
