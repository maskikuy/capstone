import React, { useEffect, useState } from 'react';
import api, { API_IMAGE_URL } from '../../utils/api';
import { notifyError, notifySuccess } from '../../utils/notify';
import { ArrowLeft, Upload, X, AlertTriangle, AlertCircle, Eye } from 'lucide-react';
import DarkSelect from '../../components/DarkSelect';

const cleanNumericValue = (value) => {
  if (value === undefined || value === null || value === '') return '';
  const number = Number(value);
  if (!Number.isFinite(number)) return '';
  return Number.isInteger(number) ? String(number) : String(parseFloat(number.toFixed(4)));
};

const InventoryForm = ({ item, onSaved, onCancel }) => {
  const [form, setForm] = useState({
    name: '',
    category_id: '',
    selling_price: '',
    initial_cost: '',
    price_type: 'bahan_baku',
    retail_price_per_unit: '',
    grosir_price_per_unit: '',
    grosir_min_qty: '',
    stock_available: '',
    stock_unit: 'pcs',
    low_stock_threshold: '',
    warehouse_stock: '',
    is_available: true
  });
  const [categories, setCategories] = useState([]);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const [previewModalOpen, setPreviewModalOpen] = useState(false);

  useEffect(() => {
    if (!item) return;
    setForm(previous => ({
      ...previous,
      ...item,
      price_type: item.price_type || 'bahan_baku',
      selling_price: cleanNumericValue(item.selling_price),
      initial_cost: cleanNumericValue(item.initial_cost),
      retail_price_per_unit: cleanNumericValue(item.retail_price_per_unit),
      grosir_price_per_unit: cleanNumericValue(item.grosir_price_per_unit),
      grosir_min_qty: cleanNumericValue(item.grosir_min_qty),
      stock_available: cleanNumericValue(item.stock_available),
      low_stock_threshold: cleanNumericValue(item.low_stock_threshold),
      warehouse_stock: cleanNumericValue(item.warehouse_stock)
    }));
    if (item.image_url) setImagePreview(`${API_IMAGE_URL}/${item.image_url}`);
  }, [item]);

  useEffect(() => {
    const fetchCategories = async () => {
      try {
        const response = await api.get('/categories');
        setCategories(response.data || []);
      } catch (error) {
        console.error('Gagal ambil kategori', error);
      }
    };
    fetchCategories();
  }, []);

  useEffect(() => () => {
    if (imagePreview && imagePreview.startsWith('blob:')) URL.revokeObjectURL(imagePreview);
  }, [imagePreview]);

  const handleChange = (event) => {
    const { name, value, type, checked } = event.target;
    let nextValue = value;
    if (type === 'number' && value.length > 1 && value.startsWith('0') && !value.startsWith('0.')) {
      nextValue = value.replace(/^0+/, '');
    }
    if (type === 'checkbox') nextValue = checked;

    setForm(previous => {
      const updated = { ...previous, [name]: nextValue };
      if (name === 'stock_available') {
        const stock = Number(nextValue) || 0;
        if (stock <= 0) updated.is_available = false;
        else if (Number(previous.stock_available || 0) <= 0) updated.is_available = true;
      }
      return updated;
    });

    if (errors[name]) setErrors(previous => ({ ...previous, [name]: null }));
  };

  const handleSelectChange = (name, value) => {
    handleChange({ target: { name, value, type: 'select-one' } });
  };

  const handleImageChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (imagePreview?.startsWith('blob:')) URL.revokeObjectURL(imagePreview);
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const removeImage = () => {
    if (imagePreview?.startsWith('blob:')) URL.revokeObjectURL(imagePreview);
    setImageFile(null);
    setImagePreview(null);
    const input = document.getElementById('inventory-image-input');
    if (input) input.value = '';
  };

  const handleNumberFocus = (event) => {
    if (event.target.value === '0') {
      const { name } = event.target;
      setForm(previous => ({ ...previous, [name]: '' }));
    } else {
      event.target.select();
    }
  };

  const validateForm = () => {
    const nextErrors = {};
    const unit = form.stock_unit === 'gram' ? 'gram' : 'pcs';
    const minimumWholesaleQuantity = 5;

    if (!form.name || !form.name.trim()) nextErrors.name = 'Nama item inventori wajib diisi';
    if (Number(form.stock_available || 0) < 0) nextErrors.stock_available = 'Jumlah stok tidak boleh bernilai negatif';

    if (form.price_type !== 'bahan_baku') {
      if (!form.selling_price || Number(form.selling_price) <= 0) nextErrors.selling_price = 'Harga jual wajib diisi dan lebih dari Rp 0';
      if (form.price_type === 'grosir') {
        if (!form.grosir_min_qty || Number(form.grosir_min_qty) < minimumWholesaleQuantity) {
          nextErrors.grosir_min_qty = `Minimal pembelian grosir minimal ${minimumWholesaleQuantity} ${unit}`;
        }
        if (!form.grosir_price_per_unit || Number(form.grosir_price_per_unit) <= 0) {
          nextErrors.grosir_price_per_unit = 'Harga grosir per unit harus lebih besar dari Rp 0';
        }
      }
    }

    return nextErrors;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const validationErrors = validateForm();
    if (Object.keys(validationErrors).length) {
      setErrors(validationErrors);
      notifyError(Object.values(validationErrors)[0] || 'Mohon lengkapi field wajib dengan benar');
      return;
    }

    setErrors({});
    const payload = {
      ...form,
      selling_price: form.price_type === 'bahan_baku' ? 0 : Number(form.selling_price) || 0,
      initial_cost: Number(form.initial_cost) || 0,
      retail_price_per_unit: Number(form.retail_price_per_unit) || 0,
      grosir_price_per_unit: form.price_type === 'grosir' ? Number(form.grosir_price_per_unit) || 0 : 0,
      grosir_min_qty: form.price_type === 'grosir' ? Number(form.grosir_min_qty) || 0 : 0,
      stock_available: Number(form.stock_available) || 0,
      low_stock_threshold: Number(form.low_stock_threshold) || 0,
      warehouse_stock: Number(form.warehouse_stock) || 0,
      category_id: form.category_id ? Number(form.category_id) || null : null,
      is_available: !!form.is_available
    };

    setSaving(true);
    try {
      const formData = new FormData();
      Object.entries(payload).forEach(([key, value]) => {
        if (value !== undefined && value !== null) formData.append(key, value);
      });
      if (imageFile) formData.append('image', imageFile);

      if (item) {
        await api.put(`/inventory/${item.id}`, formData);
        notifySuccess('Inventori berhasil diperbarui');
      } else {
        await api.post('/inventory', formData);
        notifySuccess('Inventori berhasil dibuat');
      }
      onSaved();
    } catch (error) {
      console.error(error);
      notifyError(error?.response?.data?.error || 'Gagal menyimpan inventori');
    } finally {
      setSaving(false);
    }
  };

  const inputStyle = {
    backgroundColor: '#1c1d27',
    border: '1px solid #282a36',
    color: '#f1f5f9',
    borderRadius: '8px',
    padding: '10px 14px',
    fontSize: '13.5px',
    width: '100%',
    minWidth: 0,
    boxSizing: 'border-box',
    outline: 'none',
    colorScheme: 'dark'
  };

  const labelStyle = {
    color: '#94a3b8',
    fontSize: '13px',
    fontWeight: '500',
    marginBottom: '6px',
    display: 'block'
  };

  const isSellable = form.price_type === 'retail' || form.price_type === 'grosir';
  const hasLowStock = form.low_stock_threshold !== '' && Number(form.low_stock_threshold) > 0 && Number(form.stock_available || 0) <= Number(form.low_stock_threshold);
  const unitLabel = form.stock_unit === 'gram' ? 'gram' : 'pcs';
  const inventoryCategories = categories.filter(category => !category.type || category.type === 'inventory');
  const typeOptions = [
    { value: 'bahan_baku', label: 'Bahan Baku' },
    { value: 'retail', label: 'Retail' },
    { value: 'grosir', label: 'Grosir' }
  ];
  const categoryOptions = inventoryCategories.map(category => ({ value: String(category.id), label: category.name }));
  const unitOptions = [
    { value: 'pcs', label: 'pcs' },
    { value: 'gram', label: 'gram' }
  ];

  const renderError = name => errors[name] ? (
    <div style={{ color: '#ef4444', fontSize: '11.5px', marginTop: '5px', display: 'flex', alignItems: 'center', gap: '5px' }}>
      <AlertCircle size={12} />
      <span>{errors[name]}</span>
    </div>
  ) : null;

  const renderSectionTitle = (title, accent = '#d8a744') => (
    <div className="d-flex align-items-center gap-2 mb-3">
      <span style={{ width: '4px', height: '18px', backgroundColor: accent, borderRadius: '2px', flexShrink: 0 }} />
      <h5 style={{ color: '#f1f5f9', fontSize: '15px', fontWeight: '700', margin: 0 }}>{title}</h5>
    </div>
  );

  const renderUnitInput = (name, value, label, step = '1') => (
    <div className="inventory-unit-control">
      <input
        name={name}
        type="number"
        value={value}
        onChange={handleChange}
        onFocus={handleNumberFocus}
        placeholder="0"
        className="form-control"
        style={{ ...inputStyle, borderTopRightRadius: 0, borderBottomRightRadius: 0, ...(errors[name] ? { border: '1px solid #ef4444' } : {}) }}
        min="0"
        step={step}
      />
      <span className="inventory-unit-addon">{label}</span>
    </div>
  );

  return (
    <div className="inventory-form-page">
      <style>{`
        .inventory-form-page { width: 100%; max-width: 960px; margin: 0 auto; padding: 0 12px 36px; color: #f1f5f9; box-sizing: border-box; }
        .inventory-form-header { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 14px; padding: 16px 0 22px; }
        .inventory-form-card { background: #161720; border: 1px solid #232530; border-radius: 14px; padding: 28px 30px; box-shadow: 0 4px 20px rgba(0,0,0,0.2); box-sizing: border-box; }
        .inventory-form-layout { display: grid; grid-template-columns: minmax(0, 1.8fr) minmax(270px, 1fr); gap: 24px; align-items: stretch; }
        .inventory-form-main { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
        .inventory-form-fields { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
        .inventory-form-row { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; min-width: 0; }
        .inventory-form-field { min-width: 0; }
        .inventory-form-field input { width: 100%; min-width: 0; box-sizing: border-box; }
        .inventory-unit-control { display: flex; align-items: stretch; width: 100%; min-width: 0; }
        .inventory-unit-control input { flex: 1 1 auto; width: 1%; min-width: 0; }
        .inventory-unit-addon { display: inline-flex; align-items: center; justify-content: center; min-width: 58px; padding: 0 12px; border: 1px solid #282a36; border-left: 0; border-radius: 0 8px 8px 0; background: #282a36; color: #cbd5e1; font-size: 12.5px; white-space: nowrap; }
        .inventory-form-note { border-radius: 8px; padding: 11px 14px; font-size: 12.5px; line-height: 1.55; }
        .inventory-form-photo { display: flex; flex-direction: column; gap: 12px; min-width: 0; height: 100%; padding: 14px; background: #1c1d27; border: 1px solid #282a36; border-radius: 12px; box-sizing: border-box; }
        .inventory-photo-stage { display: flex; align-items: center; justify-content: center; flex: 1 1 auto; min-height: 350px; width: 100%; padding: 12px; background: #12131b; border: 1px dashed #3b3f52; border-radius: 9px; overflow: hidden; box-sizing: border-box; }
        .inventory-photo-stage img { display: block; width: 100%; max-width: 245px; height: 245px; object-fit: contain; border-radius: 8px; background: #f8fafc; }
        .inventory-photo-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
        .inventory-form-actions { display: flex; align-items: center; gap: 10px; margin-top: 24px; }
        .inventory-submit-button { display:block; width:100%; min-width:0; min-height:44px; background:#d8a744; color:#101116; border:0; border-radius:8px; padding:12px 22px; font-size:13.5px; font-weight:700; cursor:pointer; box-shadow:0 4px 12px rgba(216,167,68,0.2); transition:background 0.15s ease; }
        .inventory-submit-button:disabled { opacity: 0.65; cursor: not-allowed; }
        .inventory-form-divider { border: 0; border-top: 1px solid #232530; margin: 4px 0; }
        @media (max-width: 760px) {
          .inventory-form-card { padding: 22px 20px; }
          .inventory-form-layout { grid-template-columns: minmax(0, 1fr); }
          .inventory-form-photo { grid-row: 2; min-height: 390px; }
          .inventory-photo-stage { min-height: 280px; }
          .inventory-photo-stage img { height: 210px; }
        }
        @media (max-width: 520px) {
          .inventory-form-page { padding-left: 8px; padding-right: 8px; }
          .inventory-form-card { padding: 18px 16px; }
          .inventory-form-row { grid-template-columns: minmax(0, 1fr); }
          .inventory-form-actions { flex-direction: column; align-items: stretch; }
          .inventory-submit-button, .inventory-cancel-button { width: 100%; }
        }
      `}</style>

      <div className="inventory-form-header">
        <div>
          <h3 style={{ color: '#f1f5f9', fontWeight: '700', fontSize: '1.45rem', margin: 0 }}>
            {item ? 'Edit Inventori' : 'Tambah Inventori'}
          </h3>
          <span style={{ color: '#64748b', fontSize: '12.5px' }}>Atur identitas item, tipe, stok, harga, dan foto inventori.</span>
        </div>
        <button
          type="button"
          onClick={onCancel}
          style={{ backgroundColor: '#161720', border: '1px solid #282a36', color: '#cbd5e1', borderRadius: '8px', padding: '8px 16px', fontSize: '13px', fontWeight: '500', display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}
        >
          <ArrowLeft size={15} />
          Kembali
        </button>
      </div>

      <div className="inventory-form-card">
        <form onSubmit={handleSubmit} noValidate>
          <div className="inventory-form-layout">
            <div className="inventory-form-main">
              <section>
                {renderSectionTitle('Informasi Inventori')}
                <div className="inventory-form-fields">
                  <div className="inventory-form-field">
                    <label style={labelStyle}>Nama Item <span style={{ color: '#ef4444' }}>*</span></label>
                    <input
                      name="name"
                      value={form.name}
                      onChange={handleChange}
                      className="form-control"
                      style={{ ...inputStyle, ...(errors.name ? { border: '1px solid #ef4444', backgroundColor: 'rgba(239,68,68,0.06)' } : {}) }}
                      placeholder={form.price_type === 'bahan_baku' ? 'Contoh: Biji Kopi Arabika, Daging Ayam' : 'Contoh: Kopi Botol 250ml, Sirup Coklat'}
                    />
                    {renderError('name')}
                  </div>

                  <div className="inventory-form-row">
                    <div className="inventory-form-field">
                      <label style={labelStyle}>Tipe Item <span style={{ color: '#ef4444' }}>*</span></label>
                      <DarkSelect ariaLabel="Tipe item" value={form.price_type} onChange={value => handleSelectChange('price_type', value)} style={inputStyle} options={typeOptions} />
                    </div>
                    <div className="inventory-form-field">
                      <label style={labelStyle}>Kategori Inventori</label>
                      <DarkSelect ariaLabel="Kategori inventori" value={String(form.category_id || '')} onChange={value => handleSelectChange('category_id', value)} placeholder="Pilih kategori" style={inputStyle} options={categoryOptions} />
                    </div>
                  </div>

                  <div className="inventory-form-row">
                    <div className="inventory-form-field">
                      <label style={labelStyle}>Stok Tersedia</label>
                      <input
                        name="stock_available"
                        type="number"
                        value={form.stock_available}
                        onChange={handleChange}
                        onFocus={handleNumberFocus}
                        placeholder="0"
                        className="form-control"
                        style={{ ...inputStyle, ...(errors.stock_available ? { border: '1px solid #ef4444' } : {}) }}
                        min="0"
                        step={form.stock_unit === 'gram' ? '0.001' : '1'}
                      />
                      {renderError('stock_available')}
                    </div>
                    <div className="inventory-form-field">
                      <label style={labelStyle}>Satuan / Unit</label>
                      <DarkSelect ariaLabel="Satuan inventori" value={form.stock_unit} onChange={value => handleSelectChange('stock_unit', value)} style={inputStyle} options={unitOptions} />
                    </div>
                  </div>
                </div>
              </section>

              {form.price_type === 'bahan_baku' && (
                <div className="inventory-form-note" style={{ backgroundColor: 'rgba(100,116,139,0.12)', border: '1px solid rgba(100,116,139,0.25)', color: '#94a3b8' }}>
                  <strong style={{ color: '#cbd5e1' }}>Bahan Baku:</strong> Item dicatat di inventori/gudang untuk kebutuhan resep dan dapur. Item tidak muncul pada daftar menu penjualan.
                </div>
              )}

              {isSellable && (
                <div className="inventory-form-note" style={{ backgroundColor: form.price_type === 'grosir' ? 'rgba(216,167,68,0.12)' : 'rgba(59,130,246,0.12)', border: form.price_type === 'grosir' ? '1px solid rgba(216,167,68,0.3)' : '1px solid rgba(59,130,246,0.3)', color: form.price_type === 'grosir' ? '#facc15' : '#60a5fa' }}>
                  <strong>Siap Jual:</strong> Item tipe <strong>{form.price_type === 'grosir' ? 'Grosir' : 'Retail'}</strong> otomatis terdaftar di Menu Penjualan dan stoknya berkurang saat transaksi.
                </div>
              )}

              {isSellable && (
                <div className="inventory-form-field">
                  <label style={labelStyle}>Harga Jual (Rp) <span style={{ color: '#ef4444' }}>*</span></label>
                  <input
                    name="selling_price"
                    type="number"
                    value={form.selling_price}
                    onChange={handleChange}
                    onFocus={handleNumberFocus}
                    placeholder="0"
                    className="form-control"
                    style={{ ...inputStyle, ...(errors.selling_price ? { border: '1px solid #ef4444', backgroundColor: 'rgba(239,68,68,0.06)' } : {}) }}
                    min="0"
                    step="0.01"
                  />
                  {renderError('selling_price')}
                </div>
              )}

              {form.price_type === 'grosir' && (
                <section>
                  {renderSectionTitle('Pengaturan Grosir', '#d8a744')}
                  <div className="inventory-form-row">
                    <div className="inventory-form-field">
                      <label style={labelStyle}>Minimal Grosir <span style={{ color: '#ef4444' }}>*</span></label>
                      {renderUnitInput('grosir_min_qty', form.grosir_min_qty, unitLabel, '1')}
                      {renderError('grosir_min_qty')}
                    </div>
                    <div className="inventory-form-field">
                      <label style={labelStyle}>Harga Grosir per Unit (Rp) <span style={{ color: '#ef4444' }}>*</span></label>
                      <input
                        name="grosir_price_per_unit"
                        type="number"
                        value={form.grosir_price_per_unit}
                        onChange={handleChange}
                        onFocus={handleNumberFocus}
                        placeholder="0"
                        className="form-control"
                        style={{ ...inputStyle, ...(errors.grosir_price_per_unit ? { border: '1px solid #ef4444' } : {}) }}
                        min="0"
                        step="0.01"
                      />
                      {renderError('grosir_price_per_unit')}
                    </div>
                  </div>
                  <div style={{ color: '#60a5fa', fontSize: '12px', marginTop: '10px' }}>Grosir aktif mulai {form.grosir_min_qty || 5} {unitLabel}.</div>
                </section>
              )}

              <hr className="inventory-form-divider" />

              <section>
                {renderSectionTitle('Pengaturan Stok', '#38bdf8')}
                <div className="inventory-form-row">
                  <div className="inventory-form-field">
                    <label style={labelStyle}>Stok Gudang</label>
                    {renderUnitInput('warehouse_stock', form.warehouse_stock, unitLabel, form.stock_unit === 'gram' ? '0.001' : '1')}
                  </div>
                  <div className="inventory-form-field">
                    <label style={labelStyle}>Ambang Stok Rendah</label>
                    {renderUnitInput('low_stock_threshold', form.low_stock_threshold, unitLabel, form.stock_unit === 'gram' ? '0.001' : '1')}
                  </div>
                </div>
                {hasLowStock && (
                  <div className="inventory-stock-warning">
                    <AlertTriangle size={17} color="#f59e0b" style={{ flexShrink: 0 }} />
                    <span><strong>Peringatan Ambang Batas:</strong> Stok tersedia saat ini (<strong>{Number(form.stock_available || 0)} {unitLabel}</strong>) berada pada atau di bawah ambang stok rendah (<strong>{Number(form.low_stock_threshold)} {unitLabel}</strong>).</span>
                  </div>
                )}
              </section>

              <div className="inventory-availability-card">
                <div style={{ minWidth: 0, flex: '1 1 220px' }}>
                  <div style={{ color: '#f1f5f9', fontSize: '13px', fontWeight: '700', marginBottom: '4px' }}>Status Ketersediaan Inventori</div>
                  <div style={{ color: '#8490a5', fontSize: '12px', lineHeight: 1.55 }}>Item hanya dapat digunakan ketika status operasional aktif dan stok tersedia.</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={Number(form.stock_available || 0) > 0 && !!form.is_available}
                  aria-label="Status ketersediaan inventori"
                  onClick={() => handleChange({ target: { name: 'is_available', type: 'checkbox', checked: !form.is_available } })}
                  disabled={Number(form.stock_available || 0) <= 0}
                  className={`inventory-availability-switch ${form.is_available && Number(form.stock_available || 0) > 0 ? 'is-active' : ''}`}
                >
                  <span className="inventory-switch-track"><span /></span>
                  <span>{form.is_available && Number(form.stock_available || 0) > 0 ? 'Tersedia' : 'Tidak Tersedia'}</span>
                </button>
              </div>
            </div>

            <aside className="inventory-form-photo">
              <label style={labelStyle}>Foto Inventori (Opsional)</label>
              <button type="button" className="inventory-photo-stage" onClick={() => imagePreview && setPreviewModalOpen(true)} aria-label="Pratinjau foto inventori" style={{ cursor: imagePreview ? 'zoom-in' : 'default' }}>
                <img
                  src={imagePreview || '/images/productplaceholder.png'}
                  alt={form.name ? `Foto ${form.name}` : 'Placeholder foto inventori'}
                  onError={event => { event.currentTarget.onerror = null; event.currentTarget.src = '/images/productplaceholder.png'; }}
                />
              </button>
              <div className="inventory-photo-actions">
                <label htmlFor="inventory-image-input" className="inventory-photo-button">
                  <Upload size={14} />
                  {imagePreview ? 'Ganti Foto' : 'Pilih Foto'}
                </label>
                {imagePreview && (
                  <>
                    <button type="button" onClick={() => setPreviewModalOpen(true)} className="inventory-photo-secondary"><Eye size={13} /> Pratinjau</button>
                    <button type="button" onClick={removeImage} className="inventory-photo-remove"><X size={13} /> Hapus</button>
                  </>
                )}
              </div>
              <span style={{ color: '#64748b', fontSize: '11.5px', lineHeight: 1.5 }}>Mendukung format JPG, PNG, WEBP.</span>
              <input id="inventory-image-input" type="file" accept="image/jpeg,image/png,image/webp" onChange={handleImageChange} style={{ display: 'none' }} />
            </aside>
          </div>

          <div className="inventory-form-actions">
            <button type="submit" disabled={saving} className="inventory-submit-button">
              {saving ? 'Menyimpan...' : item ? 'Simpan Perubahan Inventori' : 'Simpan Inventori'}
            </button>
          </div>
        </form>
      </div>

      {previewModalOpen && imagePreview && (
        <div className="inventory-preview-overlay" onClick={() => setPreviewModalOpen(false)}>
          <div className="inventory-preview-modal" onClick={event => event.stopPropagation()}>
            <div className="inventory-preview-header">
              <div className="d-flex align-items-center gap-2"><Eye size={16} color="#d8a744" /><span>Pratinjau Foto Inventori</span></div>
              <button type="button" onClick={() => setPreviewModalOpen(false)} aria-label="Tutup pratinjau"><X size={15} /></button>
            </div>
            <div className="inventory-preview-content">
              <img src={imagePreview} alt="Pratinjau foto inventori" onError={event => { event.currentTarget.onerror = null; event.currentTarget.src = '/images/productplaceholder.png'; }} />
            </div>
            <div className="inventory-preview-footer">
              <span>{imageFile ? imageFile.name : item?.image_url || 'Foto Terlampir'}</span>
              <button type="button" onClick={() => setPreviewModalOpen(false)}>Tutup</button>
            </div>
          </div>
        </div>
      )}

      <style>{`
        .inventory-stock-warning { display:flex; align-items:flex-start; gap:10px; margin-top:14px; padding:11px 13px; border:1px solid rgba(245,158,11,0.35); border-radius:8px; background:rgba(245,158,11,0.12); color:#fbbf24; font-size:12px; line-height:1.55; }
        .inventory-availability-card { display:flex; align-items:center; justify-content:space-between; gap:14px; flex-wrap:wrap; padding:14px 15px; border:1px solid #303344; border-radius:10px; background:#1c1d27; }
        .inventory-availability-switch { display:inline-flex; align-items:center; gap:9px; flex-shrink:0; padding:8px 12px; border:1px solid rgba(239,68,68,0.35); border-radius:999px; background:rgba(239,68,68,0.1); color:#f87171; font-size:12px; font-weight:700; cursor:pointer; }
        .inventory-availability-switch.is-active { border-color:rgba(34,197,94,0.35); background:rgba(34,197,94,0.1); color:#4ade80; }
        .inventory-availability-switch:disabled { cursor:not-allowed; opacity:0.6; }
        .inventory-switch-track { display:flex; align-items:center; justify-content:flex-start; width:38px; height:22px; padding:3px; border-radius:999px; background:#424653; transition:background 0.18s ease; }
        .inventory-switch-track span { display:block; width:16px; height:16px; border-radius:50%; background:#fff; box-shadow:0 1px 3px rgba(0,0,0,0.3); transition:transform 0.18s ease; }
        .inventory-availability-switch.is-active .inventory-switch-track { background:#16834a; }
        .inventory-availability-switch.is-active .inventory-switch-track span { transform:translateX(16px); }
        .inventory-photo-button, .inventory-photo-secondary, .inventory-photo-remove { display:inline-flex; align-items:center; justify-content:center; gap:6px; padding:7px 11px; border-radius:7px; font-size:12px; font-weight:600; cursor:pointer; }
        .inventory-photo-button { border:1px solid rgba(216,167,68,0.35); background:rgba(216,167,68,0.15); color:#e5c165; margin:0; }
        .inventory-photo-secondary { border:1px solid #3b3f52; background:#282a36; color:#cbd5e1; }
        .inventory-photo-remove { border:1px solid rgba(239,68,68,0.25); background:rgba(239,68,68,0.1); color:#f87171; }
        .inventory-preview-overlay { position:fixed; inset:0; z-index:99999; display:flex; align-items:center; justify-content:center; padding:24px; background:rgba(0,0,0,0.88); backdrop-filter:blur(8px); }
        .inventory-preview-modal { width:100%; max-width:600px; overflow:hidden; border:1px solid rgba(216,167,68,0.35); border-radius:16px; background:#161822; box-shadow:0 25px 60px rgba(0,0,0,0.8); }
        .inventory-preview-header, .inventory-preview-footer { display:flex; align-items:center; justify-content:space-between; gap:12px; padding:14px 20px; background:#12131b; }
        .inventory-preview-header { border-bottom:1px solid #232530; color:#f1f5f9; font-size:13.5px; font-weight:700; }
        .inventory-preview-header button { display:flex; align-items:center; justify-content:center; width:30px; height:30px; border:0; border-radius:8px; background:#202230; color:#94a3b8; cursor:pointer; }
        .inventory-preview-content { display:flex; align-items:center; justify-content:center; max-height:65vh; padding:20px; background:#0a0a0e; }
        .inventory-preview-content img { max-width:100%; max-height:55vh; object-fit:contain; border-radius:10px; }
        .inventory-preview-footer { border-top:1px solid #232530; background:#14151e; }
        .inventory-preview-footer span { min-width:0; overflow-wrap:anywhere; color:#94a3b8; font-size:12px; }
        .inventory-preview-footer button { flex-shrink:0; padding:7px 16px; border:0; border-radius:8px; background:#d8a744; color:#101116; font-size:12.5px; font-weight:700; cursor:pointer; }
        @media (max-width:760px) { .inventory-form-page { max-width:620px; } .inventory-photo-stage { min-height:260px; } }
        @media (max-width:520px) { .inventory-form-header { align-items:flex-start; } .inventory-form-card { padding:18px 16px; } }
      `}</style>
    </div>
  );
};

export default InventoryForm;
