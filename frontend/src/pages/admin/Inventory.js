
import React, { useEffect, useState } from 'react';
import api from '../../utils/api';
import InventoryForm from './InventoryForm';
import { notifyError, notifySuccess, confirmAction } from '../../utils/notify';
import {
  Plus,
  Search,
  X,
  SquarePen,
  Trash2,
  LayoutGrid,
  FlaskConical,
  ShoppingBag,
  Boxes,
  Package,
  AlertTriangle
} from 'lucide-react';

const Inventory = () => {
  const [items, setItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [editing, setEditing] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    fetchItems();
  }, []);

  const fetchItems = async () => {
    try {
      setLoading(true);
      const res = await api.get('/inventory');
      setItems(res.data || []);
    } catch (err) {
      console.error(err);
      notifyError('Gagal mengambil data inventori');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const fetchCategories = async () => {
      try {
        const res = await api.get('/categories');
        setCategories(res.data || []);
      } catch (err) {
        console.error('Gagal ambil kategori', err);
      }
    };

    fetchCategories();
  }, []);

  const handleCreate = () => {
    setEditing(null);
    setShowForm(true);
  };

  const handleEdit = (item) => {
    setEditing(item);
    setShowForm(true);
  };

  const handleDelete = async (id) => {
    const ok = await confirmAction(
      'Hapus Inventori?',
      'Yakin ingin menghapus item ini? Jika item ini adalah Retail/Grosir, menu penjualannya juga akan dihapus.'
    );

    if (!ok) return;

    try {
      await api.delete(`/inventory/${id}`);
      notifySuccess('Item inventori berhasil dihapus');
      await fetchItems();
    } catch (err) {
      console.error(err);
      notifyError('Gagal menghapus item');
    }
  };

  const onSaved = () => {
    setShowForm(false);
    setEditing(null);
    fetchItems();
  };

  const handleCancel = () => {
    setShowForm(false);
    setEditing(null);
  };

  const lowStockItems = items.filter(it => {
    const stock = Number(it.stock_available || 0);
    const threshold = Number(it.low_stock_threshold || 0);
    return stock <= threshold;
  });

  const tabs = [
    {
      id: 'all',
      label: 'Semua',
      count: items.length,
      icon: LayoutGrid,
      color: '#ffffff'
    },
    {
      id: 'low_stock',
      label: 'Stok Menipis',
      count: lowStockItems.length,
      icon: AlertTriangle,
      color: '#e5e5e5'
    },
    {
      id: 'bahan_baku',
      label: 'Bahan Baku',
      count: items.filter(i => (i.price_type || 'bahan_baku') === 'bahan_baku').length,
      icon: FlaskConical,
      color: '#a3a3a3'
    },
    {
      id: 'retail',
      label: 'Retail',
      count: items.filter(i => i.price_type === 'retail').length,
      icon: ShoppingBag,
      color: '#d4d4d4'
    },
    {
      id: 'grosir',
      label: 'Grosir',
      count: items.filter(i => i.price_type === 'grosir').length,
      icon: Boxes,
      color: '#f5f5f5'
    }
  ];

  const filteredItems = items.filter(it => {
    const itemType = it.price_type || 'bahan_baku';
    const isLow = Number(it.stock_available || 0) <= Number(it.low_stock_threshold || 0);

    let matchTab = true;
    if (activeTab === 'low_stock') {
      matchTab = isLow;
    } else if (activeTab !== 'all') {
      matchTab = itemType === activeTab;
    }

    const matchSearch = String(it.name || '')
      .toLowerCase()
      .includes(searchQuery.trim().toLowerCase());

    return matchTab && matchSearch;
  });

  const stockPriority = item => {
    const stock = Number(item.stock_available || 0);
    const threshold = Number(item.low_stock_threshold || 0);
    if (stock <= 0) return 0;
    if (stock <= threshold) return 1;
    return 2;
  };

  filteredItems.sort((a, b) => stockPriority(a) - stockPriority(b));

  return (
    <div
      style={{
        backgroundColor: '#0a0a0a',
        color: '#f5f5f5',
        minHeight: '100vh',
        padding: '24px 28px 48px'
      }}
    >

      
      <div
        className="d-flex justify-content-between align-items-center flex-wrap gap-3 mb-4"
      >
        <div>
          <h3
            style={{
              color: '#ffffff',
              fontWeight: '700',
              fontSize: '1.45rem',
              margin: '0 0 6px'
            }}
          >
            Kelola Inventori
          </h3>
        </div>

        {!showForm && (
          <button
            type="button"
            onClick={handleCreate}
            style={addButtonStyle}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = '#e5e5e5';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = '#ffffff';
            }}
          >
            <Plus size={16} strokeWidth={2.5} />
            Tambah Inventori
          </button>
        )}
      </div>

      
      {showForm && (
        <div className="mb-4">
          <InventoryForm
            item={editing}
            onSaved={onSaved}
            onCancel={handleCancel}
          />
        </div>
      )}

      {!showForm && (
        <>
          
          {lowStockItems.length > 0 && (
            <div
              className="d-flex align-items-center justify-content-between flex-wrap gap-3 mb-4"
              style={{
                backgroundColor: '#171717',
                border: '1px solid #404040',
                borderRadius: '12px',
                padding: '14px 18px',
                color: '#e5e5e5'
              }}
            >
              <div className="d-flex align-items-center gap-3">
                <div
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '10px',
                    backgroundColor: 'rgba(255, 255, 255, 0.1)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0
                  }}
                >
                  <AlertTriangle size={20} color="#ffffff" />
                </div>
                <div>
                  <div style={{ fontWeight: '700', fontSize: '13.5px', color: '#ffffff', marginBottom: '2px' }}>
                    Peringatan Stok Rendah ({lowStockItems.length} Item Membutuhkan Perhatian)
                  </div>
                  <div style={{ fontSize: '12.5px', color: '#a3a3a3' }}>
                    Harap segera lakukan restock!
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveTab('low_stock')}
                style={{
                  backgroundColor: '#ffffff',
                  color: '#0a0a0a',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '8px 14px',
                  fontSize: '12px',
                  fontWeight: '600',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                  whiteSpace: 'nowrap'
                }}
                onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#e5e5e5'; }}
                onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = '#ffffff'; }}
              >
                Lihat Item Menipis
              </button>
            </div>
          )}

          
          <div
            className="d-flex align-items-center gap-3 mb-4"
            style={{
              borderBottom: '1px solid #262626',
              overflowX: 'auto',
              scrollbarWidth: 'none'
            }}
          >
            {tabs.map(tab => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;

              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    background: 'none',
                    border: 'none',
                    borderBottom: isActive
                      ? '2px solid #ffffff'
                      : '2px solid transparent',
                    color: isActive ? '#ffffff' : '#a3a3a3',
                    fontWeight: isActive ? '700' : '500',
                    fontSize: '13px',
                    padding: '11px 5px',
                    whiteSpace: 'nowrap',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                    flexShrink: 0
                  }}
                >
                  <Icon
                    size={15}
                    strokeWidth={2}
                  />

                  {tab.label}

                  <span
                    style={{
                      fontSize: '11px',
                      color: isActive ? '#ffffff' : '#737373',
                      fontWeight: '600'
                    }}
                  >
                    ({tab.count})
                  </span>
                </button>
              );
            })}
          </div>

          
          <div className="d-flex justify-content-between align-items-center flex-wrap gap-3 mb-4">

            <div
              style={{
                backgroundColor: '#141414',
                border: '1px solid #2e2e2e',
                borderRadius: '8px',
                padding: '9px 13px',
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                width: '100%',
                maxWidth: '340px',
                transition: 'border-color 0.15s ease'
              }}
              onFocus={(e) => {
                e.currentTarget.style.borderColor = '#ffffff';
              }}
              onBlur={(e) => {
                e.currentTarget.style.borderColor = '#2e2e2e';
              }}
            >
              <Search
                size={16}
                color="#737373"
                style={{ flexShrink: 0 }}
              />

              <input
                type="text"
                placeholder="Cari nama inventori..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  backgroundColor: 'transparent',
                  border: 'none',
                  outline: 'none',
                  color: '#f5f5f5',
                  fontSize: '13px',
                  width: '100%',
                  minWidth: 0
                }}
              />

              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Hapus pencarian"
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#737373',
                    cursor: 'pointer',
                    padding: 0,
                    display: 'flex',
                    flexShrink: 0
                  }}
                >
                  <X size={15} />
                </button>
              )}
            </div>

            <span
              style={{
                color: '#737373',
                fontSize: '12px',
                fontWeight: '500'
              }}
            >
              Menampilkan {filteredItems.length} dari {items.length} item
            </span>
          </div>

          
          <div
            style={{
              backgroundColor: '#141414',
              border: '1px solid #262626',
              borderRadius: '14px',
              overflow: 'hidden'
            }}
          >
            <div
              className="table-responsive"
              style={{ margin: 0 }}
            >
              <table
                style={{
                  width: '100%',
                  borderCollapse: 'collapse',
                  backgroundColor: '#141414',
                  color: '#d4d4d4',
                  minWidth: '1050px'
                }}
              >
                <thead>
                  <tr
                    style={{
                      borderBottom: '1px solid #262626'
                    }}
                  >
                    <th style={thStyle({ width: '60px', textAlign: 'center' })}>
                      No
                    </th>

                    <th style={thStyle({ minWidth: '180px' })}>
                      Nama
                    </th>

                    <th style={thStyle({ width: '140px' })}>
                      Kategori
                    </th>

                    <th style={thStyle({ width: '140px' })}>
                      Harga Jual
                    </th>

                    <th style={thStyle({ width: '125px' })}>
                      Tipe Item
                    </th>

                    <th style={thStyle({ width: '190px' })}>
                      Harga Grosir
                    </th>

                    <th style={thStyle({ minWidth: '150px' })}>
                      Stok & Ambang
                    </th>

                    <th style={thStyle({ width: '110px', textAlign: 'center' })}>
                      Status
                    </th>

                    <th style={thStyle({ width: '120px', textAlign: 'center' })}>
                      Aksi
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {loading ? (
                    <tr>
                      <td
                        colSpan="9"
                        style={emptyStyle}
                      >
                        <div
                          className="spinner-border spinner-border-sm me-2"
                          style={{ color: '#ffffff' }}
                          role="status"
                        />
                        Memuat data inventori...
                      </td>
                    </tr>
                  ) : filteredItems.length > 0 ? (
                    filteredItems.map((it, idx) => {
                      const itemType = it.price_type || 'bahan_baku';
                      const stock = Number(it.stock_available || 0);
                      const threshold = Number(it.low_stock_threshold || 0);
                      const isLowStock = stock <= threshold;
                      const isOutOfStock = stock <= 0;

                      const categoryName =
                        categories.find(c => String(c.id) === String(it.category_id))?.name ||
                        (it.category_id ? it.category_id : '-');

                      const typeConfig = {
                        bahan_baku: {
                          label: 'Bahan Baku',
                          icon: FlaskConical,
                          color: '#d4d4d4',
                          background: '#1f1f1f',
                          border: '#333333'
                        },
                        retail: {
                          label: 'Retail',
                          icon: ShoppingBag,
                          color: '#e5e5e5',
                          background: 'rgba(255,255,255,0.08)',
                          border: 'rgba(255,255,255,0.22)'
                        },
                        grosir: {
                          label: 'Grosir',
                          icon: Boxes,
                          color: '#ffffff',
                          background: 'rgba(255,255,255,0.14)',
                          border: 'rgba(255,255,255,0.34)'
                        }
                      };

                      const type = typeConfig[itemType] || typeConfig.bahan_baku;
                      const TypeIcon = type.icon;

                      return (
                        <tr
                          key={it.id}
                          style={{
                            borderBottom: '1px solid #242424',
                            borderLeft: isOutOfStock
                              ? '3px solid #ffffff'
                              : isLowStock
                              ? '3px solid #a3a3a3'
                              : '3px solid transparent'
                          }}
                          onMouseEnter={(e) => {
                            [...e.currentTarget.cells].forEach(cell => {
                              cell.style.backgroundColor = '#1c1c1c';
                            });
                          }}
                          onMouseLeave={(e) => {
                            [...e.currentTarget.cells].forEach(cell => {
                              cell.style.backgroundColor = '#141414';
                            });
                          }}
                        >
                          
                          <td
                            style={tdStyle({
                              textAlign: 'center',
                              color: '#a3a3a3'
                            })}
                          >
                            {idx + 1}
                          </td>

                          
                          <td
                            style={tdStyle({
                              color: '#ffffff',
                              fontWeight: '600',
                              fontSize: '14px',
                              maxWidth: '240px',
                              wordBreak: 'break-word',
                              overflowWrap: 'anywhere',
                              whiteSpace: 'normal'
                            })}
                          >
                            <span style={{ wordBreak: 'break-word', overflowWrap: 'anywhere' }}>{it.name}</span>
                          </td>

                          
                          <td
                            style={tdStyle({
                              color: '#a3a3a3',
                              fontSize: '13px'
                            })}
                          >
                            <span style={{ wordBreak: 'break-word', overflowWrap: 'anywhere' }}>{categoryName}</span>
                          </td>

                          
                          <td style={tdStyle({ color: '#e5e5e5' })}>
                            {itemType === 'bahan_baku'
                              ? <span style={{ color: '#737373' }}>-</span>
                              : `Rp ${parseFloat(it.selling_price || 0).toLocaleString('id-ID')}`
                            }
                          </td>

                          
                          <td style={tdStyle()}>
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '6px',
                                padding: '5px 9px',
                                borderRadius: '6px',
                                fontSize: '11.5px',
                                fontWeight: '600',
                                backgroundColor: type.background,
                                color: type.color,
                                border: `1px solid ${type.border}`,
                                whiteSpace: 'nowrap'
                              }}
                            >
                              <TypeIcon size={12} />
                              {type.label}
                            </span>
                          </td>

                          
                          <td
                            style={tdStyle({
                              color: '#a3a3a3',
                              fontSize: '13px'
                            })}
                          >
                            {itemType === 'grosir'
                              ? `Rp ${parseFloat(it.grosir_price_per_unit || 0).toLocaleString('id-ID')} (min ${it.grosir_min_qty || 3} ${it.stock_unit})`
                              : <span style={{ color: '#737373' }}>-</span>
                            }
                          </td>

                          
                          <td
                            style={tdStyle({
                              color: '#d4d4d4'
                            })}
                          >
                            <div className="d-flex flex-column gap-1">
                              <span
                                style={{
                                  fontWeight: '700',
                                  color: isOutOfStock ? '#a3a3a3' : isLowStock ? '#e5e5e5' : '#ffffff'
                                }}
                              >
                                Stok: {it.stock_unit === 'gram' ? `${Math.round(stock)} gram` : `${parseInt(stock, 10)} pcs`}
                              </span>
                              <span style={{ fontSize: '11px', color: '#737373' }}>
                                Ambang: {it.stock_unit === 'gram' ? `${Math.round(threshold)} gram` : `${parseInt(threshold, 10)} pcs`}
                              </span>
                            </div>
                          </td>

                          
                          <td
                            style={tdStyle({
                              textAlign: 'center'
                            })}
                          >
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                padding: '5px 12px',
                                borderRadius: '9999px',
                                fontSize: '11px',
                                fontWeight: '600',
                                backgroundColor: isOutOfStock ? '#1a1a1a' : isLowStock ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.14)',
                                color: isOutOfStock ? '#737373' : isLowStock ? '#d4d4d4' : '#ffffff',
                                border: `1px solid ${isOutOfStock ? '#333333' : isLowStock ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.35)'}`
                              }}
                            >
                              {isOutOfStock ? 'Habis' : isLowStock ? 'Menipis' : 'Tersedia'}
                            </span>
                          </td>

                          
                          <td
                            style={tdStyle({
                              textAlign: 'center'
                            })}
                          >
                            <div className="d-flex align-items-center justify-content-center gap-2 flex-nowrap">
                              <button
                                type="button"
                                onClick={() => handleEdit(it)}
                                title="Edit inventori"
                                aria-label={`Edit ${it.name}`}
                                style={editIconButtonStyle}
                                onMouseEnter={(e) => {
                                  e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.12)';
                                }}
                                onMouseLeave={(e) => {
                                  e.currentTarget.style.backgroundColor = 'transparent';
                                }}
                              >
                                <SquarePen size={17} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(it.id)}
                                title="Hapus inventori"
                                aria-label={`Hapus ${it.name}`}
                                style={deleteIconButtonStyle}
                                onMouseEnter={(e) => {
                                  e.currentTarget.style.backgroundColor = '#333333';
                                  e.currentTarget.style.color = '#ffffff';
                                }}
                                onMouseLeave={(e) => {
                                  e.currentTarget.style.backgroundColor = '#262626';
                                  e.currentTarget.style.color = '#d4d4d4';
                                }}
                              >
                                <Trash2 size={17} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td
                        colSpan="9"
                        style={emptyStyle}
                      >
                        <div className="d-flex flex-column align-items-center gap-2">
                          <Package
                            size={28}
                            color="#525252"
                            strokeWidth={1.5}
                          />

                          <span>
                            {searchQuery
                              ? `Item "${searchQuery}" tidak ditemukan.`
                              : `Belum ada data inventori ${activeTab !== 'all' ? `tipe ${activeTab.replace('_', ' ')}` : ''}.`
                            }
                          </span>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

    </div>
  );
};

const thStyle = (extra = {}) => ({
  backgroundColor: '#141414',
  color: '#a3a3a3',
  fontSize: '13px',
  fontWeight: '600',
  padding: '16px 18px',
  textAlign: 'left',
  borderTop: 'none',
  borderLeft: 'none',
  borderRight: 'none',
  whiteSpace: 'nowrap',
  ...extra
});

const tdStyle = (extra = {}) => ({
  backgroundColor: '#141414',
  color: '#d4d4d4',
  fontSize: '13.5px',
  padding: '18px',
  verticalAlign: 'middle',
  borderTop: 'none',
  borderLeft: 'none',
  borderRight: 'none',
  transition: 'background-color 0.15s',
  ...extra
});

const addButtonStyle = {
  backgroundColor: '#ffffff',
  color: '#0a0a0a',
  fontWeight: '600',
  fontSize: '13px',
  padding: '9px 18px',
  borderRadius: '8px',
  border: 'none',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '7px',
  boxShadow: '0 2px 4px rgba(0,0,0,0.3)',
  cursor: 'pointer',
  transition: 'background-color 0.15s ease',
  whiteSpace: 'nowrap'
};

const editIconButtonStyle = {
  width: '38px',
  height: '38px',
  padding: 0,
  backgroundColor: 'transparent',
  border: '1.5px solid #525252',
  color: '#e5e5e5',
  borderRadius: '8px',
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: 0,
  transition: 'all 0.15s ease'
};

const deleteIconButtonStyle = {
  width: '38px',
  height: '38px',
  padding: 0,
  backgroundColor: '#262626',
  border: '1px solid #404040',
  color: '#d4d4d4',
  borderRadius: '8px',
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: 0,
  transition: 'background-color 0.15s ease'
};

const emptyStyle = {
  textAlign: 'center',
  padding: '45px 20px',
  color: '#737373',
  fontSize: '13px',
  backgroundColor: '#141414'
};

export default Inventory;
