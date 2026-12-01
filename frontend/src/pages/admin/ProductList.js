import React, { useCallback, useEffect, useMemo, useState } from 'react';
import api from '../../utils/api';
import { Link, useLocation } from 'react-router-dom';
import { notifyError, notifySuccess, confirmAction } from '../../utils/notify';
import ProductImage from '../../components/ProductImage';
import DarkSelect from '../../components/DarkSelect';
import { Search, Plus, SquarePen, Trash2, X, ChevronLeft, ChevronRight, Package, Tag, Filter } from 'lucide-react';

const ProductList = () => {
  const location = useLocation();
  const restoredState = location.state?.productListState || {};
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [searchQuery, setSearchQuery] = useState(restoredState.searchQuery || '');
  const [categoryFilter, setCategoryFilter] = useState(restoredState.categoryFilter || 'all');
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(Number(restoredState.currentPage) || 1);
  const [itemsPerPage, setItemsPerPage] = useState(restoredState.itemsPerPage || '5');

  const fetchProducts = useCallback(async () => {
    try {
      setLoading(true);
      const response = await api.get('/product');
      setProducts(Array.isArray(response.data) ? response.data : []);
    } catch (error) {
      console.error('Gagal mengambil daftar menu:', error);
      notifyError('Gagal memuat daftar menu');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchCategories = useCallback(async () => {
    try {
      const response = await api.get('/categories?type=menu');
      const data = Array.isArray(response.data) ? response.data : [];
      setCategories(data.filter(category => !category.type || category.type === 'menu').sort((a, b) => String(a.name).localeCompare(String(b.name), 'id')));
    } catch (error) {
      console.error('Gagal mengambil kategori menu:', error);
    }
  }, []);

  useEffect(() => {
    fetchProducts();
    fetchCategories();
  }, [fetchProducts, fetchCategories]);

  const filteredProducts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return [...products]
      .filter(product => {
        const name = String(product.name || product.product_name || '').toLowerCase();
        const categoryName = String(product.category_name || product.category?.name || '').toLowerCase();
        const matchesSearch = !query || name.includes(query) || categoryName.includes(query);
        const matchesCategory = categoryFilter === 'all'
          || (categoryFilter === 'uncategorized' && !product.category_id)
          || String(product.category_id) === String(categoryFilter);
        return matchesSearch && matchesCategory;
      })
      .sort((a, b) => Number(b.id) - Number(a.id));
  }, [products, searchQuery, categoryFilter]);

  const pageSize = itemsPerPage === 'all' ? Math.max(filteredProducts.length, 1) : Number(itemsPerPage);
  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / pageSize));
  const validCurrentPage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = (validCurrentPage - 1) * pageSize;
  const paginatedProducts = itemsPerPage === 'all' ? filteredProducts : filteredProducts.slice(startIndex, startIndex + pageSize);
  const hasUncategorized = products.some(product => !product.category_id);

  const handleDelete = async (id) => {
    const confirmed = await confirmAction('Hapus Menu?', 'Yakin ingin menghapus menu ini? Data tidak bisa dikembalikan.');
    if (!confirmed) return;
    try {
      await api.delete(`/product/${id}`);
      notifySuccess('Menu berhasil dihapus');
      await fetchProducts();
    } catch (error) {
      console.error('Gagal menghapus menu:', error);
      notifyError(error?.response?.data?.error || 'Gagal menghapus menu');
    }
  };


  const productListState = {
    currentPage: validCurrentPage,
    itemsPerPage,
    searchQuery,
    categoryFilter
  };

  return (
    <div style={{ backgroundColor: '#0d0d12', color: '#f8fafc', minHeight: '100vh', padding: '24px 28px 48px' }}>
      <div className="d-flex justify-content-between align-items-center flex-wrap gap-3 mb-4">
        <h3 style={{ color: '#f1f5f9', fontWeight: '700', fontSize: '1.45rem', margin: 0 }}>Daftar Menu Management</h3>
      </div>

      <div className="d-flex justify-content-between align-items-center mb-4 flex-wrap gap-3">
        <div className="d-flex align-items-center flex-wrap gap-3" style={{ flex: 1 }}>
          <div style={searchContainerStyle} onFocusCapture={event => { event.currentTarget.style.borderColor = '#d8a744'; }} onBlurCapture={event => { event.currentTarget.style.borderColor = '#282a36'; }}>
            <Search size={16} color="#64748b" style={{ flexShrink: 0 }} />
            <input type="text" placeholder="Cari nama menu..." value={searchQuery} onChange={event => { setSearchQuery(event.target.value); setCurrentPage(1); }} style={searchInputStyle} />
            {searchQuery && <button type="button" onClick={() => { setSearchQuery(''); setCurrentPage(1); }} aria-label="Hapus pencarian" style={clearSearchStyle}><X size={15} /></button>}
          </div>
          <div style={filterContainerStyle}>
            <Filter size={15} color="#94a3b8" style={{ flexShrink: 0 }} />
            <DarkSelect
              ariaLabel="Filter kategori menu"
              value={categoryFilter}
              onChange={value => { setCategoryFilter(value); setCurrentPage(1); }}
              placeholder="Semua Kategori"
              menuOffsetLeft={-37}
              menuWidth="280px"
              style={{ backgroundColor: 'transparent', border: 'none', minHeight: '46px', padding: '0', color: '#cbd5e1', fontSize: '13px' }}
              options={[
                { value: 'all', label: 'Semua Kategori' },
                ...categories.map(category => ({ value: String(category.id), label: category.name })),
                ...(hasUncategorized ? [{ value: 'uncategorized', label: 'Tanpa Kategori' }] : [])
              ]}
            />
          </div>
        </div>

        <Link to="/admin/product/new" style={addButtonStyle}>
          <Plus size={16} strokeWidth={2.5} />
          Tambah Menu
        </Link>
      </div>

      <div style={{ backgroundColor: '#161720', border: '1px solid #23253a', borderRadius: '14px', overflow: 'hidden' }}>
        <div className="table-responsive" style={{ margin: 0 }}>
          <table style={{ width: '100%', minWidth: '950px', borderCollapse: 'collapse', backgroundColor: '#161720', color: '#cbd5e1' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #23253a' }}>
                <th style={thStyle({ width: '65px', textAlign: 'center' })}>No</th>
                <th style={thStyle({ width: '105px' })}>Foto</th>
                <th style={thStyle({ minWidth: '220px' })}>Nama</th>
                <th style={thStyle({ width: '170px' })}>Kategori</th>
                <th style={thStyle({ width: '145px' })}>Harga Dasar</th>
                <th style={thStyle({ width: '155px', textAlign: 'center' })}>Status</th>
                <th style={thStyle({ width: '110px', textAlign: 'center' })}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="7" style={emptyStyle}><span className="spinner-border spinner-border-sm me-2" style={{ color: '#d8a744' }} role="status" />Memuat daftar menu...</td></tr>
              ) : paginatedProducts.length > 0 ? (
                paginatedProducts.map((product, index) => {
                  const isAvailable = product.is_available === true || Number(product.is_available) === 1;
                  return (
                    <tr key={product.id} style={{ borderBottom: '1px solid #1e2030' }} onMouseEnter={event => { [...event.currentTarget.cells].forEach(cell => { cell.style.backgroundColor = '#1b1d2b'; }); }} onMouseLeave={event => { [...event.currentTarget.cells].forEach(cell => { cell.style.backgroundColor = '#161720'; }); }}>
                      <td style={tdStyle({ textAlign: 'center', color: '#94a3b8' })}>{startIndex + index + 1}</td>
                      <td style={tdStyle({})}>
                        <div style={{ width: '62px', height: '62px', borderRadius: '10px', overflow: 'hidden', backgroundColor: '#222433', border: '1px solid #2c2f40', boxShadow: '0 2px 6px rgba(0,0,0,0.25)' }}>
                          <ProductImage src={product.image_url} alt={product.name || product.product_name || 'Foto menu'} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        </div>
                      </td>
                      <td style={tdStyle({ color: '#f1f5f9', fontWeight: '600', fontSize: '14px', maxWidth: '360px', minWidth: '220px', wordBreak: 'break-word', overflowWrap: 'anywhere', whiteSpace: 'normal' })}>
                        <span style={{ display: 'block', wordBreak: 'break-word', overflowWrap: 'anywhere' }}>{product.name || product.product_name}</span>
                      </td>
                      <td style={tdStyle({})}>
                        {product.category_name ? (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '5px 11px', borderRadius: '8px', fontSize: '12.5px', fontWeight: '600', backgroundColor: 'rgba(216, 167, 68, 0.12)', color: '#e5c165', border: '1px solid rgba(216, 167, 68, 0.28)', maxWidth: '100%', whiteSpace: 'normal', overflowWrap: 'anywhere' }}>
                            <Tag size={12} color="#e5c165" style={{ flexShrink: 0 }} />{product.category_name}
                          </span>
                        ) : <span style={{ color: '#64748b', fontSize: '12px', fontStyle: 'italic' }}>Tanpa Kategori</span>}
                      </td>
                      <td style={tdStyle({ color: '#cbd5e1', fontSize: '14px', whiteSpace: 'nowrap' })}>Rp {Number(product.base_price || 0).toLocaleString('id-ID')}</td>
                      <td style={tdStyle({ textAlign: 'center' })}>
                        <span role="status" aria-label={`Status ${product.name || product.product_name}: ${isAvailable ? 'Tersedia' : 'Tidak Tersedia'}`} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', backgroundColor: isAvailable ? 'rgba(34,197,94,0.12)' : 'rgba(239,68,68,0.12)', border: `1px solid ${isAvailable ? 'rgba(34,197,94,0.3)' : 'rgba(239,68,68,0.3)'}`, borderRadius: '9999px', padding: '6px 12px', minWidth: '126px', cursor: 'default' }}>
                          <span style={{ color: isAvailable ? '#4ade80' : '#f87171', fontSize: '11.5px', fontWeight: '600' }}>{isAvailable ? 'Tersedia' : 'Tidak Tersedia'}</span>
                        </span>
                      </td>
                      <td style={tdStyle({ textAlign: 'center', whiteSpace: 'nowrap' })}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', flexWrap: 'nowrap' }}>
                          <Link to={`/admin/product/edit/${product.id}`} state={{ productListState }} title="Edit menu" aria-label={`Edit ${product.name || product.product_name}`} style={actionIconStyle}>
                            <SquarePen size={16} />
                          </Link>
                          <button type="button" onClick={() => handleDelete(product.id)} title="Hapus menu" aria-label={`Hapus ${product.name || product.product_name}`} style={{ ...actionIconStyle, color: '#fca5a5', backgroundColor: 'rgba(127,29,29,0.72)', borderColor: 'rgba(239,68,68,0.35)' }}>
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr><td colSpan="7" style={emptyStyle}><div className="d-flex flex-column align-items-center gap-2"><Package size={28} color="#475569" strokeWidth={1.5} /><span>{searchQuery ? `Menu "${searchQuery}" tidak ditemukan.` : categoryFilter !== 'all' ? 'Belum ada menu pada kategori ini.' : 'Belum ada data menu.'}</span></div></td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {!loading && filteredProducts.length > 0 && (
        <div className="d-flex justify-content-between align-items-center flex-wrap gap-3 mt-4">
          <div style={{ color: '#64748b', fontSize: '13px' }}>
            Menampilkan <strong style={{ color: '#cbd5e1' }}>{startIndex + 1}</strong> - <strong style={{ color: '#cbd5e1' }}>{itemsPerPage === 'all' ? filteredProducts.length : Math.min(startIndex + pageSize, filteredProducts.length)}</strong> dari <strong style={{ color: '#cbd5e1' }}>{filteredProducts.length}</strong> menu
          </div>
          <div className="d-flex align-items-center gap-2 flex-wrap">
            <label htmlFor="product-page-size" style={{ color: '#94a3b8', fontSize: '12px' }}>Tampilkan</label>
            <div style={{ width: '82px' }}>
              <DarkSelect
                ariaLabel="Jumlah menu per halaman"
                value={itemsPerPage}
                onChange={value => { setItemsPerPage(value); setCurrentPage(1); }}
                style={{ backgroundColor: '#161720', color: '#cbd5e1', border: '1px solid #282a36', borderRadius: '7px', padding: '6px 9px', minHeight: '34px', fontSize: '12px' }}
                menuMaxHeight={220}
                options={[
                  { value: '5', label: '5' },
                  { value: '10', label: '10' },
                  { value: '15', label: '15' },
                  { value: '20', label: '20' },
                  { value: '25', label: '25' },
                  { value: '50', label: '50' },
                  { value: 'all', label: 'Semua' }
                ]}
              />
            </div>
            <span style={{ color: '#94a3b8', fontSize: '12px' }}>per halaman</span>
            {itemsPerPage !== 'all' && totalPages > 1 && (
              <>
                <button type="button" style={pageBtnStyle(false, validCurrentPage <= 1)} disabled={validCurrentPage <= 1} onClick={() => setCurrentPage(page => Math.max(1, page - 1))} aria-label="Halaman sebelumnya"><ChevronLeft size={15} /></button>
                {Array.from({ length: totalPages }, (_, index) => index + 1).map(pageNumber => (
                  <button key={pageNumber} type="button" style={pageBtnStyle(pageNumber === validCurrentPage)} onClick={() => setCurrentPage(pageNumber)}>{pageNumber}</button>
                ))}
                <button type="button" style={pageBtnStyle(false, validCurrentPage >= totalPages)} disabled={validCurrentPage >= totalPages} onClick={() => setCurrentPage(page => Math.min(totalPages, page + 1))} aria-label="Halaman berikutnya"><ChevronRight size={15} /></button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

const thStyle = (extra = {}) => ({ backgroundColor: '#161720', color: '#94a3b8', fontSize: '13px', fontWeight: '600', padding: '16px 18px', textAlign: 'left', borderTop: 'none', borderLeft: 'none', borderRight: 'none', whiteSpace: 'nowrap', ...extra });
const tdStyle = (extra = {}) => ({ backgroundColor: '#161720', color: '#cbd5e1', fontSize: '13.5px', padding: '18px', verticalAlign: 'middle', borderTop: 'none', borderLeft: 'none', borderRight: 'none', transition: 'background-color 0.15s', ...extra });
const searchContainerStyle = { backgroundColor: '#161720', border: '1px solid #282a36', borderRadius: '8px', padding: '9px 13px', display: 'flex', alignItems: 'center', gap: '10px', width: '100%', maxWidth: '340px', transition: 'border-color 0.15s ease' };
const searchInputStyle = { backgroundColor: 'transparent', border: 'none', outline: 'none', color: '#f1f5f9', fontSize: '13px', width: '100%', minWidth: 0 };
const clearSearchStyle = { background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', padding: 0, display: 'flex', flexShrink: 0 };
const filterContainerStyle = { backgroundColor: '#161720', border: '1px solid #282a36', borderRadius: '8px', padding: '0 12px', display: 'flex', alignItems: 'center', gap: '9px', width: '280px', minWidth: '260px', maxWidth: '100%', height: '48px', flex: '0 0 280px', boxSizing: 'border-box' };
const addButtonStyle = { backgroundColor: '#c9973b', color: '#fff', fontWeight: '600', fontSize: '13px', padding: '9px 18px', borderRadius: '8px', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '7px', boxShadow: '0 2px 4px rgba(0,0,0,0.2)', cursor: 'pointer', whiteSpace: 'nowrap' };
const actionIconStyle = { width: '36px', height: '36px', backgroundColor: 'transparent', color: '#d8a744', border: '1px solid #a87928', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', textDecoration: 'none', flexShrink: 0, transition: 'all 0.15s ease' };
const emptyStyle = { textAlign: 'center', padding: '45px 20px', color: '#64748b', fontSize: '13px', backgroundColor: '#161720' };
const pageBtnStyle = (active, disabled = false) => ({ backgroundColor: active ? '#c9973b' : '#161720', border: active ? 'none' : '1px solid #282a36', color: active ? '#fff' : disabled ? '#475569' : '#94a3b8', fontWeight: active ? '700' : '500', borderRadius: '8px', minWidth: '34px', height: '34px', padding: '0 10px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: '13px', cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.45 : 1, transition: 'all 0.15s ease' });

export default ProductList;
