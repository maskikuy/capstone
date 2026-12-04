import React, { useState, useEffect, useRef, useMemo } from 'react';
import api from '../../utils/api';
import ProductImage from '../../components/ProductImage';
import { notifyError, notifySuccess, showAlert } from '../../utils/notify';
import {
  Search, ShoppingCart, Trash2, Plus, Minus, X, User, MapPin,
  CreditCard, Banknote, QrCode, Printer, SlidersHorizontal, RefreshCw,
  Tag, Percent, Coins, CheckCircle2, Gift
} from 'lucide-react';

const isProductAvailable = value => value === true || value === 1 || value === '1' || String(value).trim().toLowerCase() === 'true';
const isDiscountActive = value => {
  if (value === true || value === 1) return true;
  if (value === false || value === 0 || value == null) return false;
  return ['1', 'true', 'yes', 'aktif', 'active', 'on', 'enabled'].includes(String(value).trim().toLowerCase());
};
const getRows = response => {
  const data = response?.data;
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.rows)) return data.rows;
  return [];
};
const toNumber = value => {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
};
const formatRupiah = value => `Rp ${(Number(value) || 0).toLocaleString('id-ID')}`;

const KasirPOS = () => {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [productVariants, setProductVariants] = useState([]);
  const [discounts, setDiscounts] = useState([]);
  const [productLoadError, setProductLoadError] = useState(false);
  const [activeCategory, setActiveCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [cart, setCart] = useState([]);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [orderQty, setOrderQty] = useState(1);
  const [orderNotes, setOrderNotes] = useState('');
  const [selectedVariants, setSelectedVariants] = useState([]);

  const [selectedDiscount, setSelectedDiscount] = useState(null);
  const [showDiscountModal, setShowDiscountModal] = useState(false);

  const [customerName, setCustomerName] = useState('');
  const [tableNumber, setTableNumber] = useState('1');
  const [diningMethod, setDiningMethod] = useState('dine-in');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [cashReceived, setCashReceived] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [completedOrder, setCompletedOrder] = useState(null);

  const searchRef = useRef(null);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 8000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const handleKey = (e) => {
      if (e.key === '/' && document.activeElement.tagName !== 'INPUT') {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  const fetchData = async () => {
    const results = await Promise.allSettled([
      api.get('/product'),
      api.get('/categories'),
      api.get('/product-variant'),
      api.get('/discounts')
    ]);

    const [productResult, categoryResult, variantResult, discountResult] = results;
    let productData = [];

    if (productResult.status === 'fulfilled') {
      productData = getRows(productResult.value);
      setProducts(productData);
      setProductLoadError(false);
    } else {
      console.error('Gagal memuat produk POS', productResult.reason);
      setProducts([]);
      setProductLoadError(true);
    }

    if (categoryResult.status === 'fulfilled') {
      const categoryData = getRows(categoryResult.value);
      const productCategoryIds = new Set(
        productData
          .map(product => product.category_id)
          .filter(categoryId => categoryId != null)
          .map(categoryId => String(categoryId))
      );

      const menuCategories = categoryData.filter(category => {
        const categoryId = category?.id ?? category?.category_id;
        const categoryType = String(category?.type ?? 'menu').trim().toLowerCase();
        const isMenuCategory = !categoryType || categoryType === 'menu';
        const isUsedByMenuProduct = categoryId != null && productCategoryIds.has(String(categoryId));
        return categoryId != null && String(category.name || '').trim() && (isMenuCategory || isUsedByMenuProduct);
      });

      setCategories(menuCategories);
    } else {
      console.error('Gagal memuat kategori menu POS', categoryResult.reason);
      setCategories([]);
    }

    if (variantResult.status === 'fulfilled') {
      setProductVariants(getRows(variantResult.value));
    } else {
      console.error('Gagal memuat varian produk POS', variantResult.reason);
      setProductVariants([]);
    }

    if (discountResult.status === 'fulfilled') {
      const discountData = getRows(discountResult.value);
      setDiscounts(discountData.filter(discount => {
        const activeValue = discount?.is_active ?? discount?.active ?? discount?.status;
        return isDiscountActive(activeValue);
      }));
    } else {
      console.error('Gagal memuat diskon POS', discountResult.reason);
      setDiscounts([]);
    }
  };

  const sortedCategories = useMemo(() => {
    const uniqueCategories = new Map();
    categories.forEach(category => {
      if (category?.id != null && String(category.name || '').trim()) {
        uniqueCategories.set(String(category.id), category);
      }
    });
    return [...uniqueCategories.values()].sort((a, b) =>
      String(a.name || '').localeCompare(String(b.name || ''), 'id', { sensitivity: 'base', numeric: true })
    );
  }, [categories]);

  useEffect(() => {
    if (activeCategory !== 'all' && !sortedCategories.some(category => String(category.id) === String(activeCategory))) {
      setActiveCategory('all');
    }
  }, [activeCategory, sortedCategories]);

  useEffect(() => {
    if (selectedDiscount && !discounts.some(discount => String(discount.id) === String(selectedDiscount.id))) {
      setSelectedDiscount(null);
    }
  }, [discounts, selectedDiscount]);

  const filteredProducts = useMemo(() => products.filter(product => {
    const matchCategory = activeCategory === 'all' || String(product.category_id ?? '') === String(activeCategory);
    const productName = String(product.name || '');
    const matchSearch = !searchQuery || productName.toLocaleLowerCase('id').includes(searchQuery.trim().toLocaleLowerCase('id'));
    return matchCategory && matchSearch;
  }).sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'id', { sensitivity: 'base', numeric: true })), [products, activeCategory, searchQuery]);

  const getProductUnitPrice = (product, qty) => {
    if (product.price_type === 'grosir' && qty >= product.grosir_min_qty) {
      return parseFloat(product.grosir_price_per_unit);
    }
    return parseFloat(product.base_price);
  };

  const hasVariants = (productId) => {
    return productVariants.some(v => Number(v.product_id) === Number(productId));
  };

  const openCustomModal = (product) => {
    if (!isProductAvailable(product.is_available)) return;
    setSelectedProduct(product);
    setOrderQty(1);
    setOrderNotes('');
    setSelectedVariants([]);
  };

  const handleProductCardClick = (product) => {
    if (!isProductAvailable(product.is_available)) return;
    if (hasVariants(product.id)) {
      openCustomModal(product);
    } else {
      quickAddToCart(product);
    }
  };

  const quickAddToCart = (product) => {
    const existingIndex = cart.findIndex(item =>
      item.product.id === product.id &&
      (!item.variants || item.variants.length === 0) &&
      (!item.notes || item.notes.trim() === '')
    );

    let updatedCart;
    if (existingIndex > -1) {
      updatedCart = [...cart];
      const existingItem = updatedCart[existingIndex];
      const newQty = existingItem.quantity + 1;
      const unitPrice = getProductUnitPrice(product, newQty);
      updatedCart[existingIndex] = {
        ...existingItem,
        quantity: newQty,
        unitPrice,
        totalPrice: unitPrice * newQty
      };
    } else {
      const unitPrice = getProductUnitPrice(product, 1);
      updatedCart = [...cart, {
        tempId: Date.now(),
        product,
        quantity: 1,
        variants: [],
        notes: '',
        unitPrice,
        totalPrice: unitPrice
      }];
    }
    setCart(updatedCart);
  };

  const handleVariantToggle = (variant) => {
    setSelectedVariants(prev =>
      prev.some(v => v.id === variant.id)
        ? prev.filter(v => v.id !== variant.id)
        : [...prev, variant]
    );
  };

  const addToCartFromModal = () => {
    if (!selectedProduct) return;

    const areVariantsEqual = (v1 = [], v2 = []) => {
      if (v1.length !== v2.length) return false;
      const ids1 = v1.map(v => v.id).sort();
      const ids2 = v2.map(v => v.id).sort();
      return ids1.every((id, i) => id === ids2[i]);
    };

    const existingIndex = cart.findIndex(item =>
      item.product.id === selectedProduct.id &&
      areVariantsEqual(item.variants, selectedVariants) &&
      (item.notes || '').trim().toLowerCase() === (orderNotes || '').trim().toLowerCase()
    );

    let updatedCart;
    if (existingIndex > -1) {
      updatedCart = [...cart];
      const ei = updatedCart[existingIndex];
      const newQty = ei.quantity + orderQty;
      const unitPrice = getProductUnitPrice(selectedProduct, newQty);
      const varPrice = selectedVariants.reduce((s, v) => s + parseFloat(v.extra_price), 0);
      updatedCart[existingIndex] = {
        ...ei,
        quantity: newQty,
        unitPrice,
        totalPrice: (unitPrice + varPrice) * newQty
      };
    } else {
      const unitPrice = getProductUnitPrice(selectedProduct, orderQty);
      const varPrice = selectedVariants.reduce((s, v) => s + parseFloat(v.extra_price), 0);
      updatedCart = [...cart, {
        tempId: Date.now(),
        product: selectedProduct,
        quantity: orderQty,
        variants: selectedVariants,
        notes: orderNotes,
        unitPrice,
        totalPrice: (unitPrice + varPrice) * orderQty
      }];
    }

    setCart(updatedCart);
    setSelectedProduct(null);
  };

  const updateCartQty = (tempId, newQty) => {
    if (newQty <= 0) {
      removeFromCart(tempId);
      return;
    }
    setCart(cart.map(item => {
      if (item.tempId !== tempId) return item;
      const unitPrice = getProductUnitPrice(item.product, newQty);
      const varPrice = (item.variants || []).reduce((s, v) => s + parseFloat(v.extra_price), 0);
      return {
        ...item,
        quantity: newQty,
        unitPrice,
        totalPrice: (unitPrice + varPrice) * newQty
      };
    }));
  };

  const removeFromCart = (tempId) => {
    setCart(cart.filter(i => i.tempId !== tempId));
  };

  const clearCart = () => {
    setCart([]);
    setCustomerName('');
    setCashReceived('');
    setSelectedDiscount(null);
  };

  const cartSubtotal = cart.reduce((s, i) => s + i.totalPrice, 0);

  const calculateDiscountAmount = (discount, subtotal) => {
    const safeSubtotal = Math.max(0, toNumber(subtotal));
    if (!discount || safeSubtotal <= 0) return 0;

    const minimumOrder = Math.max(0, toNumber(discount.min_order));
    if (safeSubtotal < minimumOrder) return 0;

    const discountValue = Math.max(0, toNumber(discount.value));
    let amount = discount.type === 'percentage'
      ? (safeSubtotal * discountValue) / 100
      : discountValue;

    const maximumDiscount = Math.max(0, toNumber(discount.max_discount));
    if (maximumDiscount > 0) amount = Math.min(amount, maximumDiscount);

    return Math.min(Math.max(0, Math.round(amount)), safeSubtotal);
  };

  const discountAmount = calculateDiscountAmount(selectedDiscount, cartSubtotal);
  const cartTotal = Math.max(0, cartSubtotal - discountAmount);

  const numericCashReceived = parseFloat(cashReceived) || 0;
  const cashChange = numericCashReceived >= cartTotal ? numericCashReceived - cartTotal : 0;

  const handleSubmitOrder = async () => {
    if (cart.length === 0) {
      showAlert('Keranjang belanja masih kosong');
      return;
    }

    if (paymentMethod === 'cash' && numericCashReceived < cartTotal) {
      showAlert(`Uang tunai yang diterima (Rp ${numericCashReceived.toLocaleString('id-ID')}) kurang dari total tagihan (Rp ${cartTotal.toLocaleString('id-ID')})`);
      return;
    }

    setIsSubmitting(true);
    try {
      const itemsPayload = cart.map(item => ({
        product_id: item.product.id,
        quantity: item.quantity,
        price_at_order: item.unitPrice,
        notes: item.notes || null,
        itemVariants: (item.variants || []).map(v => ({
          variant_name: v.name,
          variant_price: v.extra_price
        }))
      }));

      const payload = {
        table_number: parseInt(tableNumber) || 0,
        customer_name: customerName.trim() || 'Pelanggan Kasir',
        location: diningMethod,
        subtotal: cartSubtotal,
        discount_id: selectedDiscount ? selectedDiscount.id : null,
        discount_name: selectedDiscount ? selectedDiscount.name : null,
        discount_amount: discountAmount,
        total_amount: cartTotal,
        payment_method: paymentMethod,
        payment_status: 'paid',
        order_status: 'pending',
        items: itemsPayload
      };

      const res = await api.post('/order', payload);
      const newOrderId = res.data.id;

      const orderSummary = {
        orderId: newOrderId,
        customerName: payload.customer_name,
        tableNumber: payload.table_number,
        diningMethod,
        paymentMethod,
        paymentStatus: 'paid',
        items: [...cart],
        subtotal: cartSubtotal,
        discountName: selectedDiscount ? selectedDiscount.name : null,
        discountAmount: discountAmount,
        totalAmount: cartTotal,
        cashReceived: paymentMethod === 'cash' ? numericCashReceived : cartTotal,
        cashChange: paymentMethod === 'cash' ? cashChange : 0,
        date: new Date()
      };

      notifySuccess(`Transaksi #${newOrderId} berhasil & lunas! Pesanan langsung masuk ke antrean dapur.`);
      setCompletedOrder(orderSummary);

      setCart([]);
      setCustomerName('');
      setCashReceived('');
      setSelectedDiscount(null);
      fetchData();
    } catch (err) {
      console.error(err);
      notifyError('Gagal memproses transaksi kasir.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePrintReceipt = () => {
    window.print();
  };

  const cardBg = '#161720';
  const borderColor = '#23253a';
  const goldColor = '#d8a744';

  return (
    <div className="row g-3 mt-1 pos-layout" style={{ minHeight: 'calc(100vh - 80px)' }}>
      <style>{`
        .pos-layout { --pos-bg: #101116; --pos-panel: #171923; --pos-field: #202330; --pos-line: #2a2e3e; }
        .pos-searchbar { min-width: 0; }
        .pos-search-input { min-height: 44px; transition: border-color .18s ease, box-shadow .18s ease; }
        .pos-search-input:focus { border-color: #d8a744 !important; box-shadow: 0 0 0 3px rgba(216,167,68,.12); }
        .pos-category-list { display: flex; align-items: center; gap: 8px; overflow-x: auto; padding: 1px 1px 9px; scrollbar-width: thin; scrollbar-color: #3b4052 transparent; }
        .pos-category-chip { flex: 0 0 auto; max-width: 230px; min-height: 36px; padding: 7px 15px; border-radius: 999px; font-size: .78rem; font-weight: 650; transition: all .18s ease; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .pos-category-chip:not(.active) { background: #1b1e29 !important; border: 1px solid #303447 !important; color: #aab4c7 !important; }
        .pos-category-chip.active { background: #d8a744 !important; border: 1px solid #d8a744 !important; color: #15151a !important; box-shadow: 0 3px 10px rgba(216,167,68,.15); }
        .pos-product-card { background: #171923; border: 1px solid #2a2e3e; border-radius: 13px; overflow: hidden; min-width: 0; transition: transform .18s ease, border-color .18s ease, box-shadow .18s ease; }
        .pos-product-card.is-available { cursor: pointer; }
        .pos-product-card.is-available:hover { transform: translateY(-2px); border-color: rgba(216,167,68,.7) !important; box-shadow: 0 8px 22px rgba(0,0,0,.22); }
        .pos-product-image { height: 126px; background: #222533; overflow: hidden; position: relative; }
        .pos-product-image img { width: 100%; height: 100%; object-fit: cover; display: block; }
        .pos-product-info { padding: 10px 11px 8px; min-width: 0; }
        .pos-product-name { color: #eef1f7; font-size: .84rem; font-weight: 700; line-height: 1.35; min-height: 2.3em; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; word-break: break-word; }
        .pos-product-price { margin-top: 5px; color: #e4b94e; font-size: .92rem; font-weight: 800; overflow-wrap: anywhere; }
        .pos-product-footer { padding: 0 10px 10px; }
        .pos-cart-panel { background: #171923; border: 1px solid #2a2e3e; border-radius: 15px; position: sticky; top: 76px; max-height: calc(100vh - 92px); min-height: 320px; display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 8px 28px rgba(0,0,0,.12); }
        .pos-cart-items { flex: 1; overflow-y: auto; max-height: 285px; padding: 0 13px; scrollbar-width: thin; scrollbar-color: #3b4052 transparent; }
        .pos-cart-item { display: flex; align-items: center; gap: 9px; padding: 11px 1px; border-bottom: 1px solid #292d3c; min-width: 0; }
        .pos-cart-item-name { color: #f1f5f9; font-size: .82rem; font-weight: 700; line-height: 1.35; overflow-wrap: anywhere; word-break: break-word; white-space: normal; }
        .pos-checkout { padding: 14px; border-top: 1px solid #2a2e3e; background: #14161f; }
        .pos-section-label { color: #a5afc0; font-size: .72rem; font-weight: 700; letter-spacing: .02em; margin-bottom: 6px; }
        .pos-checkout .form-control { min-width: 0; background: #1c1f2a; border: 1px solid #303447; color: #f1f5f9; border-radius: 8px; }
        .pos-checkout .form-control:focus { border-color: #d8a744; box-shadow: 0 0 0 3px rgba(216,167,68,.1); }
        .pos-modal-title { min-width: 0; overflow-wrap: anywhere; word-break: break-word; line-height: 1.35; }
        @media (max-width: 991.98px) { .pos-cart-panel { position: static; max-height: none; } .pos-cart-items { max-height: 300px; } }
        @media (max-width: 575.98px) { .pos-layout { margin-left: 0; margin-right: 0; } .pos-product-image { height: 112px; } .pos-product-info { padding: 9px; } .pos-product-footer { padding: 0 9px 9px; } .pos-searchbar { align-items: stretch !important; } .pos-refresh-button { flex: 0 0 auto; } .pos-cart-panel { border-radius: 12px; } }
      `}</style>

      <div className="col-lg-8">

        <div className="mb-3">
          <div className="d-flex align-items-center gap-2 mb-3 pos-searchbar">
            <div className="position-relative flex-grow-1" style={{ minWidth: 0 }}>
              <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#64748b' }} />
              <input
                ref={searchRef}
                type="text"
                placeholder='Cari menu... (tekan "/" untuk mencari cepat)'
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="form-control pos-search-input"
                style={{
                  backgroundColor: '#1c1d27',
                  border: `1px solid ${borderColor}`,
                  color: '#f1f5f9',
                  borderRadius: '10px',
                  padding: '9px 12px 9px 36px',
                  fontSize: '0.88rem'
                }}
              />
            </div>
            <button
              onClick={fetchData}
              className="btn d-flex align-items-center gap-1 pos-refresh-button"
              style={{
                backgroundColor: '#222433',
                border: `1px solid ${borderColor}`,
                color: '#cbd5e1',
                borderRadius: '10px',
                padding: '9px 14px',
                fontSize: '0.85rem'
              }}
              title="Refresh Menu & Stok"
            >
              <RefreshCw size={14} /> Refresh
            </button>
          </div>


          <div className="pos-category-list" aria-label="Filter kategori menu">
            <button
              type="button"
              className={`btn border-0 pos-category-chip ${activeCategory === 'all' ? 'active' : ''}`}
              onClick={() => setActiveCategory('all')}
            >
              Semua Menu
            </button>
            {sortedCategories.map(cat => (
              <button
                key={cat.id}
                type="button"
                className={`btn border-0 pos-category-chip ${String(activeCategory) === String(cat.id) ? 'active' : ''}`}
                onClick={() => setActiveCategory(String(cat.id))}
                title={cat.name}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>

        <div className="row g-2">
          {filteredProducts.length === 0 && (
            <div className="col-12 text-center py-5" style={{ color: '#7f8ba3', background: '#171923', border: '1px dashed #303447', borderRadius: '13px' }}>
              <div style={{ fontSize: '1.8rem', marginBottom: '8px' }}>{productLoadError ? '!' : '⌕'}</div>
              <div style={{ fontWeight: '700', color: '#cbd5e1', marginBottom: '4px' }}>{productLoadError ? 'Menu gagal dimuat' : 'Menu tidak ditemukan'}</div>
              <div style={{ fontSize: '.8rem' }}>{productLoadError ? 'Periksa koneksi server lalu muat ulang menu.' : 'Coba kata pencarian atau kategori lainnya.'}</div>
              {productLoadError && <button type="button" onClick={fetchData} className="btn btn-sm mt-3" style={{ background: goldColor, color: '#15151a', fontWeight: 700 }}>Coba Muat Ulang</button>}
            </div>
          )}
          {filteredProducts.map(product => {
            const available = isProductAvailable(product.is_available);
            const hasGrosir = product.price_type === 'grosir';
            const cartQty = cart.filter(i => i.product.id === product.id).reduce((s, i) => s + i.quantity, 0);
            const withVariants = hasVariants(product.id);

            return (
              <div key={product.id} className="col-6 col-md-4 col-xl-3">
                <div
                  onClick={() => handleProductCardClick(product)}
                  style={{
                    borderColor: cartQty > 0 ? goldColor : borderColor,
                    opacity: available ? 1 : 0.68,
                    position: 'relative',
                    boxShadow: cartQty > 0 ? '0 6px 18px rgba(216, 167, 68, 0.14)' : 'none'
                  }}
                  className={`pos-product-card h-100 d-flex flex-column justify-content-between ${available ? 'is-available' : ''}`}
                >

                  {cartQty > 0 && (
                    <div style={{
                      position: 'absolute', top: '6px', right: '6px', zIndex: 2,
                      backgroundColor: goldColor, color: '#101116',
                      borderRadius: '50%', width: '24px', height: '24px',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: '0.75rem', fontWeight: '800',
                      boxShadow: '0 2px 6px rgba(0,0,0,0.5)'
                    }}>
                      {cartQty}
                    </div>
                  )}


                  <div>
                    <div className="pos-product-image">
                      <ProductImage
                        src={product.image_url}
                        className="w-100 h-100"
                        style={{ objectFit: 'cover', filter: !available ? 'grayscale(100%)' : 'none' }}
                        alt={product.name}
                      />

                      {!available && (
                        <div className="position-absolute top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center"
                          style={{ backgroundColor: 'rgba(0,0,0,0.65)' }}>
                          <span style={{ backgroundColor: '#ef4444', color: '#fff', fontSize: '0.72rem', fontWeight: '700', padding: '3px 10px', borderRadius: '6px' }}>
                            HABIS
                          </span>
                        </div>
                      )}


                      {withVariants && available && (
                        <span
                          style={{
                            position: 'absolute',
                            bottom: '6px',
                            left: '6px',
                            backgroundColor: 'rgba(28, 29, 39, 0.85)',
                            color: '#cbd5e1',
                            fontSize: '0.65rem',
                            padding: '2px 6px',
                            borderRadius: '4px',
                            border: '1px solid #3b3e54'
                          }}
                        >
                          + Opsi
                        </span>
                      )}
                    </div>


                    <div className="pos-product-info">
                      <div className="pos-product-name" title={product.name}>{product.name}</div>
                      <div className="pos-product-price">{formatRupiah(product.base_price)}</div>
                      {hasGrosir && (
                        <div style={{ fontSize: '0.68rem', color: '#9aa5b8', marginTop: '4px', lineHeight: 1.35, overflowWrap: 'anywhere' }}>
                          Grosir {formatRupiah(product.grosir_price_per_unit)} · min {product.grosir_min_qty} pcs
                        </div>
                      )}
                    </div>
                  </div>


                  <div className="pos-product-footer">
                    <div className="d-flex gap-1">
                      <button
                        type="button"
                        className="btn flex-fill py-1 fw-bold"
                        disabled={!available}
                        style={{
                          backgroundColor: available ? goldColor : '#282a36',
                          color: available ? '#101116' : '#64748b',
                          borderRadius: '8px',
                          fontSize: '0.78rem',
                          border: 'none'
                        }}
                      >
                        {available ? '+ Tambah' : 'Stok Habis'}
                      </button>
                      {available && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openCustomModal(product);
                          }}
                          className="btn p-1"
                          style={{
                            backgroundColor: '#222433',
                            border: `1px solid ${borderColor}`,
                            color: '#cbd5e1',
                            borderRadius: '8px',
                            width: '28px'
                          }}
                          title="Kustomisasi varian / catatan"
                        >
                          <SlidersHorizontal size={13} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>


      <div className="col-lg-4">
        <div className="pos-cart-panel">

          <div className="d-flex justify-content-between align-items-center px-3 pt-3 pb-2"
            style={{ borderBottom: `1px solid ${borderColor}` }}>
            <div className="d-flex align-items-center gap-2">
              <ShoppingCart size={18} style={{ color: goldColor }} />
              <span className="fw-bold" style={{ color: '#f1f5f9', fontSize: '0.95rem' }}>
                Pesanan Transaksi
              </span>
              {cart.length > 0 && (
                <span style={{
                  backgroundColor: goldColor, color: '#101116',
                  borderRadius: '10px', padding: '1px 8px',
                  fontSize: '0.72rem', fontWeight: '700'
                }}>
                  {cart.reduce((s, i) => s + i.quantity, 0)} item
                </span>
              )}
            </div>
            {cart.length > 0 && (
              <button
                onClick={clearCart}
                className="btn btn-sm p-0 d-flex align-items-center gap-1"
                style={{ color: '#ef4444', fontSize: '0.78rem', border: 'none', background: 'none' }}
              >
                <Trash2 size={13} /> Hapus Semua
              </button>
            )}
          </div>


          <div className="pos-cart-items">
            {cart.length === 0 ? (
              <div className="text-center py-5" style={{ color: '#4a4d5e', fontSize: '0.85rem' }}>
                <ShoppingCart size={32} style={{ opacity: 0.3, marginBottom: '8px', display: 'block', margin: '0 auto 8px' }} />
                Belum ada menu yang dipilih.<br />Klik menu di samping untuk menambahkan.
              </div>
            ) : (
              cart.map(item => (
                <div key={item.tempId} className="pos-cart-item">
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="pos-cart-item-name">
                      {item.product.name}
                    </div>
                    {item.variants?.length > 0 && (
                      <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>
                        + {item.variants.map(v => v.name).join(', ')}
                      </div>
                    )}
                    {item.notes && (
                      <div style={{ fontSize: '0.7rem', color: goldColor }}>"{item.notes}"</div>
                    )}
                    <div style={{ fontSize: '0.78rem', color: goldColor, fontWeight: '600' }}>
                      Rp {item.totalPrice.toLocaleString('id-ID')}
                      <span style={{ color: '#64748b', fontWeight: 'normal', fontSize: '0.72rem', marginLeft: '4px' }}>
                        (@ Rp {item.unitPrice.toLocaleString('id-ID')})
                      </span>
                    </div>
                  </div>


                  <div className="d-flex align-items-center" style={{
                    border: `1px solid ${borderColor}`, borderRadius: '8px', overflow: 'hidden',
                    backgroundColor: '#1c1d27'
                  }}>
                    <button onClick={() => updateCartQty(item.tempId, item.quantity - 1)}
                      className="btn p-0 d-flex align-items-center justify-content-center"
                      style={{ width: '28px', height: '28px', border: 'none', backgroundColor: '#222433', color: '#cbd5e1' }}>
                      <Minus size={13} />
                    </button>
                    <span className="px-2 fw-bold" style={{ fontSize: '0.82rem', color: '#f1f5f9', minWidth: '24px', textAlign: 'center' }}>
                      {item.quantity}
                    </span>
                    <button onClick={() => updateCartQty(item.tempId, item.quantity + 1)}
                      className="btn p-0 d-flex align-items-center justify-content-center"
                      style={{ width: '28px', height: '28px', border: 'none', backgroundColor: '#222433', color: '#cbd5e1' }}>
                      <Plus size={13} />
                    </button>
                  </div>


                  <button onClick={() => removeFromCart(item.tempId)}
                    className="btn p-0" style={{ border: 'none', background: 'none', color: '#ef4444' }}
                    title="Hapus menu">
                    <X size={16} />
                  </button>
                </div>
              ))
            )}
          </div>


          {cart.length > 0 && (
            <div className="pos-checkout">

              <div className="d-flex gap-2 mb-2">
                <div className="flex-grow-1">
                  <div className="d-flex align-items-center gap-1 mb-1">
                    <User size={12} style={{ color: '#94a3b8' }} />
                    <span className="pos-section-label">Nama Pelanggan</span>
                  </div>
                  <input
                    type="text"
                    placeholder="Pelanggan Kasir"
                    value={customerName}
                    onChange={e => setCustomerName(e.target.value)}
                    className="form-control"
                    style={{
                      backgroundColor: '#1c1d27', border: `1px solid ${borderColor}`,
                      color: '#f1f5f9', borderRadius: '8px', padding: '6px 10px', fontSize: '0.82rem'
                    }}
                  />
                </div>
                <div style={{ width: '80px' }}>
                  <div className="d-flex align-items-center gap-1 mb-1">
                    <MapPin size={12} style={{ color: '#94a3b8' }} />
                    <span className="pos-section-label">No Meja</span>
                  </div>
                  <input
                    type="number"
                    value={tableNumber}
                    onChange={e => setTableNumber(e.target.value)}
                    className="form-control"
                    style={{
                      backgroundColor: '#1c1d27', border: `1px solid ${borderColor}`,
                      color: '#f1f5f9', borderRadius: '8px', padding: '6px 10px', fontSize: '0.82rem',
                      textAlign: 'center'
                    }}
                  />
                </div>
              </div>


              <div className="mb-2">
                <div className="d-flex gap-1">
                  {[{ val: 'dine-in', label: 'Makan di Sini' }, { val: 'takeaway', label: 'Bawa Pulang' }].map(opt => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => setDiningMethod(opt.val)}
                      className="btn flex-fill py-1 fw-bold"
                      style={{
                        fontSize: '0.75rem', borderRadius: '7px',
                        backgroundColor: diningMethod === opt.val ? 'rgba(216,167,68,0.15)' : '#1c1d27',
                        border: diningMethod === opt.val ? `1.5px solid ${goldColor}` : `1px solid ${borderColor}`,
                        color: diningMethod === opt.val ? goldColor : '#94a3b8'
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>


              <div className="mb-2">
                <div className="d-flex justify-content-between align-items-center mb-1">
                  <div className="d-flex align-items-center gap-1">
                    <Tag size={12} style={{ color: goldColor }} />
                    <span className="pos-section-label">Pilih Diskon / Promo</span>
                  </div>
                  {selectedDiscount && (
                    <button
                      type="button"
                      onClick={() => setSelectedDiscount(null)}
                      className="btn btn-sm p-0"
                      style={{ fontSize: '0.7rem', color: '#ef4444', border: 'none', background: 'none', cursor: 'pointer' }}
                    >
                      Batal Diskon
                    </button>
                  )}
                </div>


                {discounts.length > 0 ? (
                  <div className="d-flex flex-wrap gap-1 mb-1">
                    {discounts.map(disc => {
                      const isSelected = selectedDiscount?.id === disc.id;
                      const isPercent = disc.type === 'percentage';
                      const minimumOrder = Math.max(0, toNumber(disc.min_order));
                      const minimumNotMet = cartSubtotal < minimumOrder;
                      const badgeLabel = isPercent ? `${toNumber(disc.value)}%` : formatRupiah(disc.value);

                      return (
                        <button
                          key={disc.id}
                          type="button"
                          onClick={() => {
                            if (minimumNotMet) return;
                            if (isSelected) {
                              setSelectedDiscount(null);
                            } else {
                              setSelectedDiscount(disc);
                            }
                          }}
                          disabled={minimumNotMet}
                          title={minimumNotMet ? `Minimal belanja ${formatRupiah(minimumOrder)}` : `Gunakan diskon ${disc.name}`}
                          className="btn btn-sm py-1 px-2 d-inline-flex align-items-center gap-1"
                          style={{
                            fontSize: '0.75rem',
                            borderRadius: '8px',
                            fontWeight: isSelected ? '700' : '500',
                            backgroundColor: isSelected ? 'rgba(216, 167, 68, 0.22)' : '#1c1d27',
                            border: isSelected ? `1.5px solid ${goldColor}` : `1px solid ${borderColor}`,
                            color: isSelected ? goldColor : '#cbd5e1',
                            cursor: minimumNotMet ? 'not-allowed' : 'pointer',
                            opacity: minimumNotMet ? 0.48 : 1,
                            transition: 'all 0.15s ease',
                            minWidth: 0,
                            maxWidth: '100%',
                            flexWrap: 'wrap',
                            justifyContent: 'flex-start',
                            whiteSpace: 'normal',
                            overflowWrap: 'anywhere',
                            wordBreak: 'break-word'
                          }}
                        >
                          {isSelected && <CheckCircle2 size={12} style={{ color: goldColor }} />}
                          <span style={{ minWidth: 0, overflowWrap: 'anywhere', wordBreak: 'break-word', whiteSpace: 'normal' }}>{disc.name}</span>
                          <span style={{
                            fontSize: '0.68rem',
                            padding: '1px 5px',
                            borderRadius: '4px',
                            backgroundColor: isSelected ? goldColor : '#222433',
                            color: isSelected ? '#101116' : '#94a3b8',
                            fontWeight: '700'
                          }}>
                            {badgeLabel}
                          </span>
                          {minimumNotMet && (
                            <small style={{ width: '100%', color: '#f59e0b', fontSize: '0.65rem' }}>
                              Min. belanja {formatRupiah(minimumOrder)}
                            </small>
                          )}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div style={{ fontSize: '0.72rem', color: '#64748b', fontStyle: 'italic' }}>
                    Belum ada diskon aktif. Tambah di Admin &gt; Diskon.
                  </div>
                )}


                {selectedDiscount && cartSubtotal < toNumber(selectedDiscount.min_order) && (
                  <div className="mt-1" style={{ color: '#f59e0b', fontSize: '0.7rem' }}>
                    Minimal belanja {formatRupiah(selectedDiscount.min_order)} agar diskon dapat digunakan.
                  </div>
                )}

                {selectedDiscount && (
                  <div
                    className="p-2 mt-1 rounded d-flex justify-content-between align-items-center"
                    style={{
                      backgroundColor: 'rgba(34, 197, 94, 0.12)',
                      border: '1px solid rgba(34, 197, 94, 0.35)',
                      borderRadius: '8px'
                    }}
                  >
                    <div>
                      <div className="fw-bold d-flex align-items-center gap-1" style={{ fontSize: '0.8rem', color: '#22c55e' }}>
                        <Tag size={13} style={{ flexShrink: 0 }} /> <span style={{ minWidth: 0, overflowWrap: 'anywhere', wordBreak: 'break-word' }}>{selectedDiscount.name} Aktif</span>
                      </div>
                      <small style={{ fontSize: '0.7rem', color: '#94a3b8' }}>
                        Potongan: {selectedDiscount.type === 'percentage'
                          ? `${parseFloat(selectedDiscount.value)}%`
                          : `Rp ${parseFloat(selectedDiscount.value).toLocaleString('id-ID')}`}
                      </small>
                    </div>

                    <div className="text-end">
                      <div className="fw-bold" style={{ color: '#22c55e', fontSize: '0.92rem' }}>
                        - Rp {discountAmount.toLocaleString('id-ID')}
                      </div>
                    </div>
                  </div>
                )}
              </div>


              <div className="mb-2">
                <div className="d-flex align-items-center gap-1 mb-1">
                  <CreditCard size={12} style={{ color: '#94a3b8' }} />
                  <span className="pos-section-label">Metode Pembayaran</span>
                </div>
                <div className="d-flex gap-1">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('cash')}
                    className="btn flex-fill py-1 fw-bold d-flex align-items-center justify-content-center gap-1"
                    style={{
                      fontSize: '0.78rem', borderRadius: '7px',
                      backgroundColor: paymentMethod === 'cash' ? 'rgba(216,167,68,0.15)' : '#1c1d27',
                      border: paymentMethod === 'cash' ? `1.5px solid ${goldColor}` : `1px solid ${borderColor}`,
                      color: paymentMethod === 'cash' ? goldColor : '#94a3b8'
                    }}
                  >
                    <Banknote size={14} /> Tunai (Cash)
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('qris')}
                    className="btn flex-fill py-1 fw-bold d-flex align-items-center justify-content-center gap-1"
                    style={{
                      fontSize: '0.78rem', borderRadius: '7px',
                      backgroundColor: paymentMethod === 'qris' ? 'rgba(216,167,68,0.15)' : '#1c1d27',
                      border: paymentMethod === 'qris' ? `1.5px solid ${goldColor}` : `1px solid ${borderColor}`,
                      color: paymentMethod === 'qris' ? goldColor : '#94a3b8'
                    }}
                  >
                    <QrCode size={14} /> QRIS / Mesin EDC
                  </button>
                </div>
              </div>


              {paymentMethod === 'cash' && (
                <div className="p-2 mb-2 rounded" style={{ backgroundColor: '#1c1d27', border: `1px solid ${borderColor}` }}>
                  <div className="d-flex justify-content-between align-items-center mb-1">
                    <span style={{ fontSize: '0.75rem', color: '#94a3b8', fontWeight: '600' }}>Uang Diterima</span>
                    <button
                      type="button"
                      onClick={() => setCashReceived(cartTotal.toString())}
                      className="btn btn-sm p-0"
                      style={{ fontSize: '0.7rem', color: goldColor, border: 'none', background: 'none' }}
                    >
                      Uang Pas
                    </button>
                  </div>
                  <input
                    type="number"
                    placeholder="0"
                    value={cashReceived}
                    onChange={e => setCashReceived(e.target.value)}
                    className="form-control mb-1 fw-bold"
                    style={{
                      backgroundColor: '#161720', border: `1px solid ${borderColor}`,
                      color: '#f1f5f9', borderRadius: '6px', padding: '5px 8px', fontSize: '0.85rem'
                    }}
                  />
                  <div className="d-flex gap-1 mb-1">
                    {[10000, 20000, 50000, 100000].map(amt => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setCashReceived(amt.toString())}
                        className="btn flex-fill p-1"
                        style={{
                          backgroundColor: '#222433', border: `1px solid ${borderColor}`,
                          color: '#cbd5e1', fontSize: '0.68rem', borderRadius: '4px'
                        }}
                      >
                        +{amt / 1000}k
                      </button>
                    ))}
                  </div>
                  <div className="d-flex justify-content-between align-items-center pt-1" style={{ borderTop: `1px dashed ${borderColor}` }}>
                    <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Kembalian:</span>
                    <span style={{ fontSize: '0.85rem', fontWeight: '800', color: cashChange >= 0 && numericCashReceived >= cartTotal ? '#22c55e' : '#ef4444' }}>
                      Rp {cashChange.toLocaleString('id-ID')}
                    </span>
                  </div>
                </div>
              )}


              <div className="mb-2 pt-1" style={{ borderTop: `1px solid ${borderColor}` }}>
                <div className="d-flex justify-content-between align-items-center mb-1">
                  <span style={{ color: '#94a3b8', fontSize: '0.78rem' }}>Subtotal Belanja:</span>
                  <span style={{ color: '#cbd5e1', fontWeight: '600', fontSize: '0.82rem' }}>
                    Rp {cartSubtotal.toLocaleString('id-ID')}
                  </span>
                </div>

                {discountAmount > 0 && (
                  <div className="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-1" style={{ minWidth: 0 }}>
                    <span style={{ color: '#22c55e', fontSize: '0.78rem', minWidth: 0, flex: '1 1 120px', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                      Diskon ({selectedDiscount?.name}):
                    </span>
                    <span style={{ color: '#22c55e', fontWeight: '700', fontSize: '0.82rem', flex: '0 1 auto', maxWidth: '100%', textAlign: 'right', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                      - Rp {discountAmount.toLocaleString('id-ID')}
                    </span>
                  </div>
                )}

                <div className="d-flex justify-content-between align-items-start flex-wrap gap-2 pt-1" style={{ borderTop: `1px dashed ${borderColor}`, minWidth: 0 }}>
                  <span style={{ color: '#cbd5e1', fontWeight: '700', fontSize: '0.88rem' }}>Total Tagihan:</span>
                  <span style={{ color: goldColor, fontWeight: '800', fontSize: '1.25rem', minWidth: 0, maxWidth: '100%', textAlign: 'right', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                    Rp {cartTotal.toLocaleString('id-ID')}
                  </span>
                </div>
              </div>


              <button
                onClick={handleSubmitOrder}
                disabled={isSubmitting || cart.length === 0}
                className="w-100 border-0 fw-bold py-2 transition-all"
                style={{
                  backgroundColor: goldColor, color: '#101116',
                  borderRadius: '10px', fontSize: '0.95rem',
                  cursor: isSubmitting ? 'not-allowed' : 'pointer',
                  opacity: isSubmitting ? 0.7 : 1,
                  boxShadow: '0 4px 14px rgba(216,167,68,0.35)'
                }}
              >
                {isSubmitting ? 'Memproses Transaksi...' : 'Bayar & Selesaikan Transaksi'}
              </button>
            </div>
          )}
        </div>
      </div>


      {selectedProduct && (
        <div className="modal show d-block"
          style={{ backgroundColor: 'rgba(0,0,0,0.75)', zIndex: 1050, backdropFilter: 'blur(5px)' }}>
          <div className="modal-dialog modal-dialog-centered" style={{ maxWidth: '420px' }}>
            <div className="modal-content border-0 shadow-lg"
              style={{ backgroundColor: cardBg, border: `1px solid ${borderColor}`, borderRadius: '16px', color: '#f1f5f9' }}>
              <div className="modal-header border-0 pb-0 pt-3 px-4 d-flex justify-content-between align-items-center">
                <h6 className="modal-title fw-bold pos-modal-title" style={{ color: '#f1f5f9', flex: 1, marginRight: '12px' }}>{selectedProduct.name}</h6>
                <button type="button" className="btn-close btn-close-white" onClick={() => setSelectedProduct(null)} />
              </div>
              <div className="modal-body px-4 pt-2 pb-3">
                <ProductImage
                  src={selectedProduct.image_url}
                  className="w-100 rounded mb-3"
                  style={{ maxHeight: '160px', objectFit: 'cover', borderRadius: '10px' }}
                  alt={selectedProduct.name}
                />


                {selectedProduct.price_type === 'grosir' && (
                  <div style={{
                    backgroundColor: 'rgba(216,167,68,0.1)', border: '1px solid rgba(216,167,68,0.3)',
                    borderRadius: '10px', padding: '10px 12px', fontSize: '0.8rem', marginBottom: '12px'
                  }}>
                    <div className="d-flex justify-content-between align-items-center mb-1">
                      <strong style={{ color: goldColor }}>Promo Grosir</strong>
                      {orderQty >= selectedProduct.grosir_min_qty ? (
                        <span style={{ backgroundColor: '#22c55e', color: '#fff', fontSize: '0.68rem', fontWeight: '700', padding: '2px 6px', borderRadius: '5px' }}>
                          Harga Grosir Aktif
                        </span>
                      ) : (
                        <span style={{ color: '#94a3b8', fontSize: '0.7rem' }}>
                          Kurang {selectedProduct.grosir_min_qty - orderQty} pcs untuk harga grosir
                        </span>
                      )}
                    </div>
                    <div style={{ color: '#cbd5e1' }}>
                      Beli min {selectedProduct.grosir_min_qty} pcs: <strong style={{ color: goldColor }}>Rp {parseInt(selectedProduct.grosir_price_per_unit, 10).toLocaleString('id-ID')}</strong>/pcs
                    </div>
                    <div style={{ color: '#94a3b8', fontSize: '0.72rem' }}>
                      Harga normal: Rp {parseInt(selectedProduct.base_price, 10).toLocaleString('id-ID')}
                    </div>
                  </div>
                )}


                {productVariants.filter(v => Number(v.product_id) === Number(selectedProduct.id)).length > 0 && (
                  <div className="mb-3">
                    <label style={{ color: '#cbd5e1', fontWeight: '600', fontSize: '0.82rem', marginBottom: '6px', display: 'block' }}>
                      Opsi / Varian Tambahan:
                    </label>
                    {productVariants.filter(v => Number(v.product_id) === Number(selectedProduct.id)).map(v => (
                      <div key={v.id}
                        className="form-check d-flex justify-content-between align-items-center p-2 rounded mb-1"
                        style={{ backgroundColor: '#1c1d27', border: `1px solid ${borderColor}` }}>
                        <div className="d-flex align-items-center gap-2">
                          <input type="checkbox" className="form-check-input"
                            checked={selectedVariants.some(sv => sv.id === v.id)}
                            onChange={() => handleVariantToggle(v)}
                            style={{ cursor: 'pointer' }} />
                          <span style={{ fontSize: '0.82rem', color: '#f1f5f9' }}>{v.name}</span>
                        </div>
                        <span style={{ fontSize: '0.78rem', color: goldColor }}>
                          +Rp {parseFloat(v.extra_price).toLocaleString('id-ID')}
                        </span>
                      </div>
                    ))}
                  </div>
                )}


                <div className="mb-3">
                  <label style={{ color: '#cbd5e1', fontWeight: '600', fontSize: '0.82rem', marginBottom: '6px', display: 'block' }}>
                    Catatan Pesanan:
                  </label>
                  <input
                    type="text"
                    placeholder="Contoh: Less sugar, extra pedas"
                    value={orderNotes}
                    onChange={e => setOrderNotes(e.target.value)}
                    className="form-control"
                    style={{
                      backgroundColor: '#1c1d27', border: `1px solid ${borderColor}`,
                      color: '#f1f5f9', borderRadius: '8px', padding: '8px 12px', fontSize: '0.85rem'
                    }}
                  />
                </div>


                <div className="d-flex justify-content-between align-items-center">
                  <div className="d-flex align-items-center" style={{
                    border: `1px solid ${borderColor}`, borderRadius: '10px', overflow: 'hidden'
                  }}>
                    <button onClick={() => setOrderQty(Math.max(1, orderQty - 1))}
                      className="btn p-0 d-flex align-items-center justify-content-center"
                      style={{ width: '36px', height: '36px', border: 'none', backgroundColor: '#222433', color: '#cbd5e1' }}>
                      <Minus size={15} />
                    </button>
                    <input
                      type="number"
                      value={orderQty}
                      onChange={e => setOrderQty(Math.max(1, parseInt(e.target.value) || 1))}
                      className="text-center fw-bold"
                      style={{
                        width: '50px', height: '36px', border: 'none',
                        backgroundColor: '#1c1d27', color: '#f1f5f9', fontSize: '0.95rem', outline: 'none'
                      }}
                    />
                    <button onClick={() => setOrderQty(orderQty + 1)}
                      className="btn p-0 d-flex align-items-center justify-content-center"
                      style={{ width: '36px', height: '36px', border: 'none', backgroundColor: '#222433', color: '#cbd5e1' }}>
                      <Plus size={15} />
                    </button>
                  </div>
                  <div style={{ color: goldColor, fontWeight: '800', fontSize: '1.15rem' }}>
                    Rp {(() => {
                      const up = getProductUnitPrice(selectedProduct, orderQty);
                      const vp = selectedVariants.reduce((s, v) => s + parseFloat(v.extra_price), 0);
                      return ((up + vp) * orderQty).toLocaleString('id-ID');
                    })()}
                  </div>
                </div>
              </div>
              <div className="modal-footer border-0 pt-0 px-4 pb-3">
                <button
                  onClick={addToCartFromModal}
                  className="w-100 border-0 fw-bold py-2"
                  style={{ backgroundColor: goldColor, color: '#101116', borderRadius: '10px', fontSize: '0.95rem' }}
                >
                  Tambah ke Keranjang
                </button>
              </div>
            </div>
          </div>
        </div>
      )}


      {showDiscountModal && (
        <div
          className="modal show d-block"
          style={{ backgroundColor: 'rgba(0,0,0,0.78)', zIndex: 1060, backdropFilter: 'blur(5px)' }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowDiscountModal(false);
          }}
        >
          <div className="modal-dialog modal-dialog-centered" style={{ maxWidth: '460px' }}>
            <div
              className="modal-content border-0 shadow-lg"
              style={{ backgroundColor: cardBg, border: `1px solid ${borderColor}`, borderRadius: '16px', color: '#f1f5f9' }}
            >
              <div className="modal-header border-0 pb-0 pt-3 px-4 d-flex justify-content-between align-items-center">
                <div className="d-flex align-items-center gap-2">
                  <span
                    style={{
                      width: '32px', height: '32px', borderRadius: '8px',
                      backgroundColor: 'rgba(216, 167, 68, 0.15)', color: goldColor,
                      display: 'inline-flex', alignItems: 'center', justifyContent: 'center'
                    }}
                  >
                    <Tag size={16} />
                  </span>
                  <div>
                    <h6 className="modal-title fw-bold mb-0" style={{ color: '#f1f5f9', fontSize: '1rem' }}>
                      Pilih Diskon / Promo
                    </h6>
                    <small style={{ color: '#94a3b8', fontSize: '0.72rem' }}>
                      Pilih diskon untuk memotong tagihan transaksi kasir
                    </small>
                  </div>
                </div>
                <button type="button" className="btn-close btn-close-white" onClick={() => setShowDiscountModal(false)} />
              </div>

              <div className="modal-body px-4 pt-3 pb-3">
                <div
                  className="p-2 mb-3 rounded d-flex justify-content-between align-items-center"
                  style={{ backgroundColor: '#141520', border: `1px solid ${borderColor}` }}
                >
                  <span style={{ color: '#94a3b8', fontSize: '0.78rem' }}>Subtotal Keranjang:</span>
                  <span style={{ color: '#f1f5f9', fontWeight: '800', fontSize: '0.95rem' }}>
                    Rp {cartSubtotal.toLocaleString('id-ID')}
                  </span>
                </div>

                {discounts.length === 0 ? (
                  <div className="text-center py-4" style={{ color: '#64748b' }}>
                    <Tag size={32} style={{ opacity: 0.3, display: 'block', margin: '0 auto 8px' }} />
                    <p className="mb-1" style={{ fontSize: '0.85rem', color: '#94a3b8' }}>Belum ada promo diskon aktif.</p>
                    <small style={{ fontSize: '0.75rem' }}>Tambahkan promo terlebih dahulu di menu Admin &gt; Diskon.</small>
                  </div>
                ) : (
                  <div className="d-flex flex-column gap-2" style={{ maxHeight: '340px', overflowY: 'auto', paddingRight: '2px' }}>
                    {discounts.map((disc) => {
                      const isPercent = disc.type === 'percentage';
                      const isSelected = String(selectedDiscount?.id) === String(disc.id);
                      const minimumOrder = Math.max(0, toNumber(disc.min_order));
                      const minimumNotMet = cartSubtotal < minimumOrder;
                      const estimatedPotongan = calculateDiscountAmount(disc, cartSubtotal);

                      return (
                        <div
                          key={disc.id}
                          onClick={() => {
                            if (minimumNotMet) return;
                            setSelectedDiscount(disc);
                            setShowDiscountModal(false);
                            notifySuccess(`Promo "${disc.name}" berhasil diterapkan`);
                          }}
                          aria-disabled={minimumNotMet}
                          style={{
                            padding: '12px 14px',
                            borderRadius: '12px',
                            backgroundColor: isSelected ? 'rgba(216, 167, 68, 0.18)' : '#1c1d27',
                            border: isSelected ? `1.5px solid ${goldColor}` : `1px solid ${borderColor}`,
                            cursor: minimumNotMet ? 'not-allowed' : 'pointer',
                            opacity: minimumNotMet ? 0.55 : 1,
                            transition: 'all 0.15s ease'
                          }}
                        >
                          <div className="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-1" style={{ minWidth: 0 }}>
                            <div className="fw-bold d-flex align-items-center gap-1" style={{ fontSize: '0.88rem', color: isSelected ? goldColor : '#f1f5f9', minWidth: 0, flex: '1 1 120px', whiteSpace: 'normal', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                              {disc.name}
                            </div>
                            <span
                              style={{
                                padding: '2px 8px',
                                borderRadius: '6px',
                                fontSize: '0.72rem',
                                fontWeight: '700',
                                backgroundColor: isPercent ? 'rgba(56, 189, 248, 0.15)' : 'rgba(216, 167, 68, 0.15)',
                                color: isPercent ? '#38bdf8' : goldColor
                              }}
                            >
                              {isPercent ? `${toNumber(disc.value)}%` : formatRupiah(disc.value)}
                            </span>
                          </div>

                          <div className="d-flex justify-content-between align-items-start flex-wrap gap-2 pt-1" style={{ fontSize: '0.75rem', minWidth: 0 }}>
                            <span style={{ color: '#94a3b8', minWidth: 0, flex: '1 1 110px', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                              Potongan: {isPercent ? `${toNumber(disc.value)}%` : formatRupiah(disc.value)}
                              {minimumOrder > 0 && <span style={{ display: 'block', color: '#f59e0b' }}>Minimal belanja {formatRupiah(minimumOrder)}</span>}
                            </span>
                            <span style={{ color: '#22c55e', fontWeight: '700', minWidth: 0, maxWidth: '100%', textAlign: 'right', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                              Hemat Rp {estimatedPotongan.toLocaleString('id-ID')}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="modal-footer border-0 pt-0 px-4 pb-3 d-flex justify-content-between">
                {selectedDiscount && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDiscount(null);
                      setShowDiscountModal(false);
                      notifySuccess('Diskon dibatalkan');
                    }}
                    className="btn btn-sm btn-outline-danger"
                    style={{ fontSize: '0.78rem', borderRadius: '8px' }}
                  >
                    Batal Pakai Diskon
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowDiscountModal(false)}
                  className="btn btn-sm ms-auto"
                  style={{ backgroundColor: '#222433', border: `1px solid ${borderColor}`, color: '#cbd5e1', borderRadius: '8px', fontSize: '0.78rem' }}
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}


      {completedOrder && (
        <div className="modal show d-block"
          style={{ backgroundColor: 'rgba(0,0,0,0.85)', zIndex: 1070, backdropFilter: 'blur(8px)' }}>
          <div className="modal-dialog modal-dialog-centered" style={{ maxWidth: '380px' }}>
            <div className="modal-content border-0 shadow-lg p-4"
              style={{ backgroundColor: '#ffffff', color: '#1e293b', borderRadius: '16px', fontFamily: 'monospace' }}>

              <div className="text-center pb-2 mb-2" style={{ borderBottom: '2px dashed #94a3b8' }}>
                <h5 className="fw-bold mb-0" style={{ letterSpacing: '1px' }}>BILLION CAFE</h5>
                <small style={{ color: '#64748b' }}>Struk Pembayaran Kasir</small>
                <div style={{ fontSize: '0.75rem', marginTop: '4px', color: '#64748b' }}>
                  {new Date(completedOrder.date).toLocaleString('id-ID')}
                </div>
              </div>

              <div style={{ fontSize: '0.8rem', lineHeight: '1.4', marginBottom: '8px' }}>
                <div><strong>No Order:</strong> #{completedOrder.orderId}</div>
                <div><strong>Pelanggan:</strong> {completedOrder.customerName}</div>
                <div><strong>Meja:</strong> {completedOrder.tableNumber} ({completedOrder.diningMethod === 'dine-in' ? 'Dine In' : 'Take Away'})</div>
                <div><strong>Metode:</strong> {completedOrder.paymentMethod === 'cash' ? 'TUNAI' : 'QRIS / MESIN EDC'} ({completedOrder.paymentStatus.toUpperCase()})</div>
              </div>


              <div className="py-2" style={{ borderTop: '1px dashed #cbd5e1', borderBottom: '1px dashed #cbd5e1', fontSize: '0.8rem' }}>
                {completedOrder.items.map((it, idx) => (
                  <div key={idx} className="mb-1">
                    <div className="d-flex justify-content-between">
                      <span>{it.quantity}x {it.product.name}</span>
                      <span>Rp {it.totalPrice.toLocaleString('id-ID')}</span>
                    </div>
                    {it.variants?.length > 0 && (
                      <div style={{ fontSize: '0.7rem', color: '#64748b', paddingLeft: '12px' }}>
                        + {it.variants.map(v => v.name).join(', ')}
                      </div>
                    )}
                  </div>
                ))}
              </div>


              <div className="pt-2 mb-3" style={{ fontSize: '0.85rem' }}>
                {completedOrder.discountAmount > 0 && (
                  <>
                    <div className="d-flex justify-content-between text-muted" style={{ fontSize: '0.8rem' }}>
                      <span>Subtotal:</span>
                      <span>Rp {completedOrder.subtotal.toLocaleString('id-ID')}</span>
                    </div>
                    <div className="d-flex justify-content-between text-success" style={{ fontSize: '0.8rem', fontWeight: '600' }}>
                      <span>Diskon ({completedOrder.discountName}):</span>
                      <span>- Rp {completedOrder.discountAmount.toLocaleString('id-ID')}</span>
                    </div>
                  </>
                )}
                <div className="d-flex justify-content-between fw-bold pt-1" style={{ fontSize: '0.9rem', borderTop: completedOrder.discountAmount > 0 ? '1px dashed #cbd5e1' : 'none' }}>
                  <span>TOTAL:</span>
                  <span>Rp {completedOrder.totalAmount.toLocaleString('id-ID')}</span>
                </div>
                {completedOrder.paymentMethod === 'cash' && (
                  <>
                    <div className="d-flex justify-content-between text-muted" style={{ fontSize: '0.8rem' }}>
                      <span>Tunai Diterima:</span>
                      <span>Rp {completedOrder.cashReceived.toLocaleString('id-ID')}</span>
                    </div>
                    <div className="d-flex justify-content-between text-muted" style={{ fontSize: '0.8rem' }}>
                      <span>Kembalian:</span>
                      <span>Rp {completedOrder.cashChange.toLocaleString('id-ID')}</span>
                    </div>
                  </>
                )}
              </div>

              <div className="text-center text-muted small mb-3" style={{ fontSize: '0.72rem' }}>
                Terima kasih atas kunjungan Anda!<br />Billion Cafe
              </div>


              <div className="d-flex gap-2">
                <button
                  type="button"
                  onClick={handlePrintReceipt}
                  className="btn flex-fill d-flex align-items-center justify-content-center gap-1"
                  style={{ backgroundColor: '#0f172a', color: '#ffffff', borderRadius: '8px', fontSize: '0.85rem', fontWeight: 'bold' }}
                >
                  <Printer size={15} /> Cetak
                </button>
                <button
                  type="button"
                  onClick={() => setCompletedOrder(null)}
                  className="btn flex-fill"
                  style={{ backgroundColor: goldColor, color: '#101116', borderRadius: '8px', fontSize: '0.85rem', fontWeight: 'bold' }}
                >
                  Pesanan Baru
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default KasirPOS;
