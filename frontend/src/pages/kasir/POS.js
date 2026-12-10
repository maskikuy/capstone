import React, { useState, useEffect, useRef, useMemo } from 'react';
import api from '../../utils/api';
import ProductImage from '../../components/ProductImage';
import { notifyError, notifySuccess, showAlert } from '../../utils/notify';
import {
  Search, ShoppingCart, Trash2, Plus, Minus, X, User, MapPin,
  CreditCard, Banknote, QrCode, Printer, SlidersHorizontal, RefreshCw,
  Tag, Percent, Coins, CheckCircle2, Gift, ChevronDown
} from 'lucide-react';

const isProductAvailable = value => value === true || value === 1 || value === '1' || String(value).trim().toLowerCase() === 'true';
const isDiscountActive = value => {
  if (value === true || value === 1) return true;
  if (value === false || value === 0 || value == null) return false;
  return ['1', 'true', 'yes', 'aktif', 'active', 'on', 'enabled'].includes(String(value).trim().toLowerCase());
};
const getRows = response => {
  let data = response?.data ?? response;
  const possibleKeys = ['data', 'rows', 'categories', 'discounts', 'items', 'result', 'records', 'list'];
  for (let i = 0; i < 8; i += 1) {
    if (Array.isArray(data)) return data;
    if (!data || typeof data !== 'object') return [];
    const nextKey = possibleKeys.find(key => data[key] !== undefined && data[key] !== null);
    if (!nextKey) {
      if (data.id != null || data.category_id != null || data.discount_id != null) return [data];
      return [];
    }
    data = data[nextKey];
  }
  return Array.isArray(data) ? data : [];
};
const getCategoryId = category => category?.id ?? category?.category_id ?? category?.categoryId ?? category?.value ?? null;
const getCategoryName = category => String(category?.name ?? category?.category_name ?? category?.categoryName ?? category?.label ?? category?.title ?? '').trim();
const getDiscountIsActive = discount => {
  const keys = ['is_active', 'isActive', 'active', 'status', 'aktif'];
  const statusKey = keys.find(key => Object.prototype.hasOwnProperty.call(discount || {}, key) && discount[key] != null);
  return statusKey ? isDiscountActive(discount[statusKey]) : true;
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
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [editingCartVariantId, setEditingCartVariantId] = useState(null);
  const [draftCartVariants, setDraftCartVariants] = useState([]);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [orderQty, setOrderQty] = useState(1);
  const [orderNotes, setOrderNotes] = useState('');
  const [selectedVariants, setSelectedVariants] = useState([]);

  const [selectedDiscount, setSelectedDiscount] = useState(null);
  const [showDiscountModal, setShowDiscountModal] = useState(false);
  const [discountSearch, setDiscountSearch] = useState('');

  const [customerName, setCustomerName] = useState('');
  const [tableNumber, setTableNumber] = useState('');
  const [diningMethod, setDiningMethod] = useState('dine-in');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [cashReceived, setCashReceived] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [completedOrder, setCompletedOrder] = useState(null);

  const searchRef = useRef(null);
  const submitLockRef = useRef(false);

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
      api.get('/categories?type=menu'),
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
      console.error('Gagal memuat produk POS:', productResult.reason?.response?.data || productResult.reason);
      setProducts([]);
      setProductLoadError(true);
    }

    let categoryData = categoryResult.status === 'fulfilled' ? getRows(categoryResult.value) : [];
    if (categoryResult.status === 'rejected') {
      console.error('Gagal mengambil kategori seperti halaman Admin:', categoryResult.reason?.response?.data || categoryResult.reason);
    }

    if (categoryData.length === 0) {
      try {
        const allCategoriesResponse = await api.get('/categories');
        const allCategories = getRows(allCategoriesResponse);
        const productCategoryIds = new Set(
          productData
            .map(product => product.category_id ?? product.categoryId)
            .filter(value => value !== undefined && value !== null && String(value).trim() !== '')
            .map(String)
        );
        categoryData = allCategories.filter(category => {
          const id = getCategoryId(category);
          const type = String(category?.type ?? category?.category_type ?? 'menu').trim().toLowerCase();
          return type === 'menu' || (id != null && productCategoryIds.has(String(id)));
        });
      } catch (error) {
        console.error('Gagal mengambil daftar seluruh kategori:', error?.response?.data || error);
      }
    }

    const categoryMap = new Map();
    categoryData.forEach(category => {
      const id = getCategoryId(category);
      const name = getCategoryName(category);
      const type = String(category?.type ?? category?.category_type ?? 'menu').trim().toLowerCase();
      if (id != null && name && (type === 'menu' || type === '' || type === 'null')) {
        categoryMap.set(String(id), { ...category, id, name, type: 'menu' });
      } else if (id != null && name) {
        const linkedToProduct = productData.some(product => String(product.category_id ?? product.categoryId ?? '') === String(id));
        if (linkedToProduct) categoryMap.set(String(id), { ...category, id, name, type: 'menu' });
      }
    });

    productData.forEach(product => {
      const categoryId = product.category_id ?? product.categoryId;
      const categoryName = getCategoryName({
        name: product.category_name ?? product.categoryName ?? product.category
      });
      if (categoryName) {
        const key = categoryId != null ? String(categoryId) : `name:${categoryName.toLocaleLowerCase('id')}`;
        if (!categoryMap.has(key)) {
          categoryMap.set(key, {
            id: categoryId ?? key,
            name: categoryName,
            type: 'menu'
          });
        }
      }
    });

    setCategories([...categoryMap.values()]);

    if (variantResult.status === 'fulfilled') {
      setProductVariants(getRows(variantResult.value));
    } else {
      console.error('Gagal memuat varian produk POS:', variantResult.reason?.response?.data || variantResult.reason);
      setProductVariants([]);
    }

    if (discountResult.status === 'fulfilled') {
      const discountData = getRows(discountResult.value);
      const normalizedDiscounts = discountData
        .map(discount => {
          const id = discount.id ?? discount.discount_id ?? discount.discountId;
          const active = getDiscountIsActive(discount);
          return {
            ...discount,
            id,
            name: String(discount.name ?? discount.discount_name ?? discount.title ?? 'Promo').trim(),
            type: ['fixed', 'nominal', 'amount', 'nominal_amount'].includes(String(discount.type ?? discount.discount_type ?? '').toLowerCase()) ? 'fixed' : 'percentage',
            value: discount.value ?? discount.discount_value ?? 0,
            min_order: discount.min_order ?? discount.minimum_order ?? 0,
            max_discount: discount.max_discount ?? discount.maximum_discount ?? 0,
            is_active: active
          };
        })
        .filter(discount => discount.id != null);
      setDiscounts(normalizedDiscounts);
      console.info('Data POS berhasil dimuat:', {
        products: productData.length,
        categories: categoryMap.size,
        discountsFromAdmin: normalizedDiscounts.length,
        activeDiscounts: normalizedDiscounts.filter(discount => discount.is_active).length
      });
    } else {
      console.error('Gagal mengambil daftar diskon seperti halaman Admin:', discountResult.reason?.response?.data || discountResult.reason);
      setDiscounts([]);
    }
  };

  const sortedCategories = useMemo(() => {
    const uniqueCategories = new Map();
    categories.forEach(category => {
      const id = getCategoryId(category);
      const name = getCategoryName(category);
      if (id != null && name) uniqueCategories.set(String(id), { ...category, id, name });
    });
    return [...uniqueCategories.values()].sort((a, b) =>
      a.name.localeCompare(b.name, 'id', { sensitivity: 'base', numeric: true })
    );
  }, [categories]);

  useEffect(() => {
    if (activeCategory !== 'all' && !sortedCategories.some(category => String(category.id) === String(activeCategory))) {
      setActiveCategory('all');
    }
  }, [activeCategory, sortedCategories]);

  useEffect(() => {
    if (selectedDiscount && !discounts.some(discount => String(discount.id) === String(selectedDiscount.id) && discount.is_active)) {
      setSelectedDiscount(null);
    }
  }, [discounts, selectedDiscount]);

  const filteredProducts = useMemo(() => products.filter(product => {
    const productCategoryId = product.category_id ?? product.categoryId;
    const productCategoryName = String(product.category_name ?? product.categoryName ?? product.category ?? '').trim().toLocaleLowerCase('id');
    const selectedCategory = sortedCategories.find(category => String(category.id) === String(activeCategory));
    const matchCategory = activeCategory === 'all' ||
      String(productCategoryId ?? '') === String(activeCategory) ||
      (selectedCategory && productCategoryName && productCategoryName === selectedCategory.name.toLocaleLowerCase('id'));
    const productName = String(product.name || '');
    const matchSearch = !searchQuery || productName.toLocaleLowerCase('id').includes(searchQuery.trim().toLocaleLowerCase('id'));
    return matchCategory && matchSearch;
  }).sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'id', { sensitivity: 'base', numeric: true })), [products, activeCategory, searchQuery, sortedCategories]);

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
    if (editingCartVariantId === tempId) cancelCartVariantEdit();
  };

  const updateCartNotes = (tempId, notes) => {
    setCart(prev => prev.map(item => item.tempId === tempId ? { ...item, notes } : item));
  };

  const openCartVariantEditor = (item) => {
    const availableVariants = productVariants.filter(variant => Number(variant.product_id) === Number(item.product.id));
    if (availableVariants.length === 0) return;
    setEditingCartVariantId(item.tempId);
    setDraftCartVariants([...(item.variants || [])]);
  };

  const toggleCartVariantDraft = (variant) => {
    setDraftCartVariants(prev =>
      prev.some(selected => String(selected.id) === String(variant.id))
        ? prev.filter(selected => String(selected.id) !== String(variant.id))
        : [...prev, variant]
    );
  };

  const saveCartVariants = (tempId) => {
    setCart(prev => prev.map(item => {
      if (item.tempId !== tempId) return item;
      const unitPrice = getProductUnitPrice(item.product, item.quantity);
      const variantsTotal = draftCartVariants.reduce((sum, variant) => sum + toNumber(variant.extra_price), 0);
      return {
        ...item,
        variants: [...draftCartVariants],
        unitPrice,
        totalPrice: (unitPrice + variantsTotal) * item.quantity
      };
    }));
    setEditingCartVariantId(null);
    setDraftCartVariants([]);
    notifySuccess('Varian pesanan berhasil diperbarui');
  };

  const cancelCartVariantEdit = () => {
    setEditingCartVariantId(null);
    setDraftCartVariants([]);
  };

  const clearCart = () => {
    setCart([]);
    cancelCartVariantEdit();
    setCustomerName('');
    setTableNumber('');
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
  const isCashInsufficient = paymentMethod === 'cash' && numericCashReceived < cartTotal;
  const isPayDisabled = isSubmitting || cart.length === 0 || isCashInsufficient;

  const handleSubmitOrder = async () => {
    if (submitLockRef.current) return;
    if (cart.length === 0) {
      showAlert('Keranjang belanja masih kosong');
      return;
    }

    if (paymentMethod === 'cash' && numericCashReceived < cartTotal) {
      showAlert(`Uang tunai yang diterima (Rp ${numericCashReceived.toLocaleString('id-ID')}) kurang dari total tagihan (Rp ${cartTotal.toLocaleString('id-ID')})`);
      return;
    }

    submitLockRef.current = true;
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
        table_number: tableNumber.trim() ? String(parseInt(tableNumber, 10)) : '',
        customer_name: customerName.trim() || 'Pelanggan Kasir',
        location: diningMethod,
        subtotal: cartSubtotal,
        discount_id: selectedDiscount ? selectedDiscount.id : null,
        discount_name: selectedDiscount ? selectedDiscount.name : null,
        discount_amount: discountAmount,
        total_amount: cartTotal,
        payment_method: paymentMethod,
        cash_received: paymentMethod === 'cash' ? numericCashReceived : null,
        payment_status: 'paid',
        order_status: 'pending',
        items: itemsPayload
      };

      const fingerprint = JSON.stringify(payload);
      let storedRequest = null;
      try { storedRequest = JSON.parse(sessionStorage.getItem('pos_order_idempotency') || 'null'); } catch (error) { storedRequest = null; }
      const idempotencyKey = storedRequest?.fingerprint === fingerprint
        ? storedRequest.key
        : (window.crypto?.randomUUID?.() || `pos-${Date.now()}-${Math.random().toString(36).slice(2)}`);
      sessionStorage.setItem('pos_order_idempotency', JSON.stringify({ fingerprint, key: idempotencyKey }));
      const res = await api.post('/order', payload, { headers: { 'Idempotency-Key': idempotencyKey } });
      sessionStorage.removeItem('pos_order_idempotency');
      const newOrderId = res.data.id;
      const serverTotal = Number(res.data.total_amount ?? cartTotal);
      if (paymentMethod === 'cash' && numericCashReceived < serverTotal) {
        showAlert(`Total transaksi terbaru adalah Rp ${serverTotal.toLocaleString('id-ID')}. Uang diterima belum mencukupi; periksa harga dan ulangi transaksi.`);
        setCashReceived('');
        setSelectedDiscount(null);
        return;
      }

      const orderSummary = {
        orderId: newOrderId,
        customerName: payload.customer_name,
        tableNumber: payload.table_number,
        diningMethod,
        paymentMethod,
        paymentStatus: 'paid',
        items: [...cart],
        subtotal: Number(res.data.subtotal ?? cartSubtotal),
        discountName: selectedDiscount ? selectedDiscount.name : null,
        discountAmount: Number(res.data.discount_amount ?? discountAmount),
        totalAmount: serverTotal,
        cashReceived: paymentMethod === 'cash' ? numericCashReceived : serverTotal,
        cashChange: paymentMethod === 'cash' ? Math.max(0, numericCashReceived - serverTotal) : 0,
        date: new Date()
      };

      notifySuccess(`Transaksi #${newOrderId} berhasil & lunas! Pesanan langsung masuk ke antrean dapur.`);
      setCompletedOrder(orderSummary);

      setCart([]);
      setCustomerName('');
      setTableNumber('');
      setCashReceived('');
      setSelectedDiscount(null);
      fetchData();
    } catch (err) {
      console.error(err);
      notifyError(err?.response?.data?.error || 'Gagal memproses transaksi kasir.');
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handlePrintReceipt = () => {
    window.print();
  };

  const cardBg = '#161720';
  const borderColor = '#23253a';
  const goldColor = '#d8a744';
  const activeDiscounts = discounts
    .filter(discount => discount.is_active === true)
    .sort((a, b) => {
      const aMinimum = Math.max(0, toNumber(a.min_order));
      const bMinimum = Math.max(0, toNumber(b.min_order));
      const aHasMinimum = aMinimum > 0;
      const bHasMinimum = bMinimum > 0;

      if (aHasMinimum !== bHasMinimum) return aHasMinimum ? 1 : -1;
      if (!aHasMinimum) {
        return toNumber(a.value) - toNumber(b.value) || String(a.name || '').localeCompare(String(b.name || ''), 'id', { sensitivity: 'base' });
      }
      return aMinimum - bMinimum || toNumber(a.value) - toNumber(b.value) || String(a.name || '').localeCompare(String(b.name || ''), 'id', { sensitivity: 'base' });
    });
  const activeDiscountCount = activeDiscounts.length;
  const visibleDiscounts = activeDiscounts.filter(discount =>
    String(discount.name || '').toLocaleLowerCase('id').includes(discountSearch.trim().toLocaleLowerCase('id'))
  );
  const visibleDiscountsWithoutMinimum = visibleDiscounts.filter(discount => toNumber(discount.min_order) <= 0);
  const visibleDiscountsWithMinimum = visibleDiscounts.filter(discount => toNumber(discount.min_order) > 0);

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
        .pos-cart-panel { background: #171923; border: 1px solid #2a2e3e; border-radius: 15px; position: sticky; top: 76px; max-height: calc(100vh - 92px); min-height: 320px; display: flex; flex-direction: column; overflow-x: hidden; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: #3b4052 transparent; box-shadow: 0 8px 28px rgba(0,0,0,.12); }
        .pos-cart-panel > * { flex-shrink: 0; }
        .pos-cart-items { flex: 0 0 auto; overflow: visible; max-height: none; min-height: 0; padding: 0 13px; }
        .pos-cart-item { display: flex; align-items: flex-start; gap: 9px; padding: 12px 1px; border-bottom: 1px solid #292d3c; min-width: 0; }
        .pos-cart-item > div:first-child { flex: 1 1 auto; min-width: 0; }
        .pos-cart-item > div:nth-child(2) { flex: 0 0 auto; margin-top: 1px; }
        .pos-cart-item > button { flex: 0 0 auto; margin-top: 4px; }
        .pos-cart-item-name { color: #f1f5f9; font-size: .82rem; font-weight: 700; line-height: 1.4; overflow-wrap: anywhere; word-break: break-word; white-space: normal; }
        .pos-checkout { flex: 0 0 auto; padding: 14px; border-top: 1px solid #2a2e3e; background: #14161f; }
        .pos-section-label { color: #a5afc0; font-size: .72rem; font-weight: 700; letter-spacing: .02em; margin-bottom: 6px; }
        .pos-checkout .form-control { min-width: 0; background: #222938; border: 1px solid #536078; color: #f8fafc; border-radius: 9px; }
        .pos-checkout .form-control::placeholder { color: #a8b3c5 !important; opacity: 1; }
        .pos-checkout .form-control:focus { background: #273144; border-color: #e0ad43; color: #ffffff; box-shadow: 0 0 0 3px rgba(216,167,68,.18); }
        .pos-checkout .pos-input-field { min-height: 46px; padding: 9px 11px; font-size: .86rem; font-weight: 600; }
        .pos-checkout .pos-input-hint { color: #d5a94c; font-size: .64rem; font-weight: 700; }
        .pos-dining-button { min-height: 50px; padding: 10px 12px !important; border-radius: 9px !important; font-size: .84rem !important; font-weight: 750 !important; }
        .pos-action-card { width: 100%; min-height: 74px; padding: 12px 13px !important; display: flex; align-items: center; justify-content: space-between; gap: 12px; border-radius: 10px; text-align: left; color: #e2e8f0; background: #1c1f2a; border: 1px solid #303447; transition: background .18s ease, border-color .18s ease, box-shadow .18s ease; }
        .pos-action-card:hover { background: #222634; border-color: #465168; }
        .pos-action-card:focus-visible { outline: 2px solid #d8a744; outline-offset: 2px; }
        .pos-action-card.is-selected { background: rgba(216,167,68,.10); border-color: rgba(216,167,68,.65); }
        .pos-action-card-icon { width: 36px; height: 36px; flex: 0 0 36px; display: inline-flex; align-items: center; justify-content: center; border-radius: 9px; color: #d8a744; background: rgba(216,167,68,.14); }
        .pos-action-card-copy { min-width: 0; display: flex; flex-direction: column; gap: 3px; }
        .pos-action-card-title { min-width: 0; color: #f1f5f9; font-size: .82rem; font-weight: 800; line-height: 1.35; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .pos-action-card-description { min-width: 0; color: #94a3b8; font-size: .69rem; line-height: 1.35; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .pos-action-card-action { flex: 0 0 auto; display: inline-flex; align-items: center; gap: 5px; color: #d8a744; font-size: .75rem; font-weight: 800; white-space: nowrap; }
        .pos-checkout-section { padding-top: 11px; margin-top: 11px; border-top: 1px solid #2a2e3e; }
        .pos-modal-title { min-width: 0; overflow-wrap: anywhere; word-break: break-word; line-height: 1.35; }
        .pos-variant-option { display: grid !important; grid-template-columns: minmax(0, 1fr) minmax(88px, 34%); align-items: center; gap: 12px; width: 100%; min-width: 0; margin: 0 0 8px !important; padding: 11px 12px !important; box-sizing: border-box; background: #1c1f2a; border: 1px solid #303447; border-radius: 10px; }
        .pos-variant-detail { display: flex; align-items: flex-start; gap: 10px; min-width: 0; }
        .pos-variant-detail .form-check-input { position: static; float: none; flex: 0 0 17px; width: 17px; height: 17px; margin: 3px 0 0 !important; cursor: pointer; }
        .pos-variant-name { display: block; flex: 1 1 auto; min-width: 0; color: #f1f5f9; font-size: .82rem; line-height: 1.45; white-space: normal; overflow-wrap: anywhere; word-break: break-word; }
        .pos-variant-price { display: block; min-width: 0; max-width: 100%; color: #e4b94e; font-size: .78rem; font-weight: 700; line-height: 1.4; text-align: right; white-space: normal; overflow-wrap: anywhere; word-break: break-word; }
        @media (max-width: 420px) { .pos-variant-option { grid-template-columns: minmax(0, 1fr) minmax(76px, 33%); gap: 8px; padding: 10px !important; } .pos-variant-price { font-size: .73rem; } }
        @media (max-width: 991.98px) { .pos-cart-panel { position: static; height: auto; max-height: none; overflow: visible; } .pos-cart-panel > * { flex-shrink: 0; } .pos-cart-items { flex: 0 0 auto; max-height: none; overflow: visible; } }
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
              <div style={{ padding: '12px 13px' }}>
                <button
                  type="button"
                  onClick={() => setShowOrderModal(true)}
                  className="pos-action-card"
                  aria-label="Lihat daftar pesanan pelanggan"
                >
                  <span className="d-flex align-items-center gap-2" style={{ minWidth: 0, flex: '1 1 auto' }}>
                    <span className="pos-action-card-icon">
                      <ShoppingCart size={17} />
                    </span>
                    <span className="pos-action-card-copy">
                      <strong className="pos-action-card-title">Lihat pesanan pelanggan</strong>
                      <small className="pos-action-card-description">
                        {cart.length} jenis menu · {cart.reduce((sum, item) => sum + item.quantity, 0)} item · Periksa foto dan catatan
                      </small>
                    </span>
                  </span>
                  <span className="pos-action-card-action">Lihat</span>
                </button>
              </div>
            )}
          </div>


          {cart.length > 0 && (
            <div className="pos-checkout">

              <div className="d-flex align-items-center gap-2 mb-2">
                <span style={{ width: '23px', height: '23px', borderRadius: '7px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(216,167,68,0.14)', color: goldColor, fontSize: '0.66rem', fontWeight: 800 }}>01</span>
                <div style={{ minWidth: 0 }}>
                  <div style={{ color: '#e2e8f0', fontSize: '0.78rem', fontWeight: 750 }}>Detail pesanan</div>
                </div>
              </div>

              <div className="d-flex gap-2 mb-2">
                <div className="flex-grow-1">
                  <div className="d-flex align-items-center justify-content-between gap-2 mb-1">
                    <div className="d-flex align-items-center gap-1">
                      <User size={13} style={{ color: '#cbd5e1' }} />
                      <span className="pos-section-label" style={{ color: '#dbe3ef', marginBottom: 0 }}>Nama Pelanggan</span>
                    </div>
                  </div>
                  <input
                    type="text"
                    placeholder="Masukkan nama pelanggan"
                    value={customerName}
                    onChange={e => setCustomerName(e.target.value)}
                    className="form-control pos-input-field"
                    aria-label="Nama pelanggan"
                    style={{
                      backgroundColor: '#222938', border: '1px solid #536078',
                      color: '#f8fafc', borderRadius: '9px'
                    }}
                  />
                </div>
                <div style={{ width: '118px', flex: '0 0 118px' }}>
                  <div className="d-flex align-items-center justify-content-between gap-1 mb-1">
                    <div className="d-flex align-items-center gap-1">
                      <MapPin size={13} style={{ color: '#cbd5e1' }} />
                      <span className="pos-section-label" style={{ color: '#dbe3ef', marginBottom: 0 }}>No Meja</span>
                    </div>
                  </div>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    placeholder="—"
                    value={tableNumber}
                    onChange={e => setTableNumber(e.target.value)}
                    className="form-control pos-input-field text-center"
                    aria-label="Nomor meja"
                    style={{
                      backgroundColor: '#222938', border: '1px solid #536078',
                      color: '#f8fafc', borderRadius: '9px'
                    }}
                  />
                </div>
              </div>


              <div className="pos-checkout-section mb-2">
                <div className="d-flex align-items-center gap-2 mb-2">
                  <span style={{ width: '23px', height: '23px', borderRadius: '7px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(216,167,68,0.14)', color: goldColor, fontSize: '0.66rem', fontWeight: 800 }}>02</span>
                  <div>
                    <div style={{ color: '#e2e8f0', fontSize: '0.78rem', fontWeight: 750 }}>Jenis Layanan</div>
                  </div>
                </div>
                <div className="d-flex gap-2">
                  {[{ val: 'dine-in', label: 'Makan di Sini' }, { val: 'takeaway', label: 'Bawa Pulang' }].map(opt => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => setDiningMethod(opt.val)}
                      className="btn flex-fill pos-dining-button"
                      aria-pressed={diningMethod === opt.val}
                      style={{
                        backgroundColor: diningMethod === opt.val ? 'rgba(216,167,68,0.18)' : '#202635',
                        border: diningMethod === opt.val ? `1.5px solid ${goldColor}` : '1px solid #465168',
                        color: diningMethod === opt.val ? '#f0bd55' : '#cbd5e1',
                        boxShadow: diningMethod === opt.val ? 'inset 0 0 0 1px rgba(216,167,68,.08)' : 'none'
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>


              <div className="mb-2 pt-2" style={{ borderTop: `1px solid ${borderColor}` }}>
                <div className="d-flex align-items-center gap-2 mb-2">
                  <span style={{ width: '23px', height: '23px', borderRadius: '7px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(216,167,68,0.14)', color: goldColor, fontSize: '0.66rem', fontWeight: 800 }}>03</span>
                  <div>
                    <div style={{ color: '#e2e8f0', fontSize: '0.78rem', fontWeight: 750 }}>Pembayaran</div>
                  </div>
                </div>
                <div className="d-flex gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('cash')}
                    className="btn flex-fill fw-bold d-flex align-items-center justify-content-center gap-2"
                    style={{
                      minHeight: '54px', padding: '12px 8px', fontSize: '0.86rem', lineHeight: 1.25, borderRadius: '9px',
                      backgroundColor: paymentMethod === 'cash' ? 'rgba(216,167,68,0.15)' : '#1c1d27',
                      border: paymentMethod === 'cash' ? `1.5px solid ${goldColor}` : `1px solid ${borderColor}`,
                      color: paymentMethod === 'cash' ? goldColor : '#94a3b8'
                    }}
                  >
                    <Banknote size={18} /> Tunai (Cash)
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('qris')}
                    className="btn flex-fill fw-bold d-flex align-items-center justify-content-center gap-2"
                    style={{
                      minHeight: '54px', padding: '12px 8px', fontSize: '0.86rem', lineHeight: 1.25, borderRadius: '9px',
                      backgroundColor: paymentMethod === 'qris' ? 'rgba(216,167,68,0.15)' : '#1c1d27',
                      border: paymentMethod === 'qris' ? `1.5px solid ${goldColor}` : `1px solid ${borderColor}`,
                      color: paymentMethod === 'qris' ? goldColor : '#94a3b8'
                    }}
                  >
                    <QrCode size={18} /> QRIS / Mesin EDC
                  </button>
                </div>
              </div>


              <div className="mb-2 pt-2" style={{ borderTop: `1px solid ${borderColor}` }}>
                <div className="d-flex justify-content-between align-items-center mb-2">
                  <div className="d-flex align-items-center gap-2">
                    <span style={{ width: '23px', height: '23px', borderRadius: '7px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(216,167,68,0.14)', color: goldColor, fontSize: '0.66rem', fontWeight: 800 }}>04</span>
                    <div>
                      <div style={{ color: '#e2e8f0', fontSize: '0.78rem', fontWeight: 750 }}>Promo</div>
                    </div>
                  </div>
                  <small style={{ color: '#78849a', fontSize: '0.66rem' }}>
                    {activeDiscountCount} tersedia
                  </small>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setDiscountSearch('');
                    setShowDiscountModal(true);
                  }}
                  className={`pos-action-card ${selectedDiscount ? 'is-selected' : ''}`}
                  aria-label={selectedDiscount ? `Ganti promo ${selectedDiscount.name}` : 'Pilih diskon atau promo'}
                >
                  <span className="d-flex align-items-center gap-2" style={{ minWidth: 0, flex: '1 1 auto' }}>
                    <span className="pos-action-card-icon">
                      <Tag size={17} />
                    </span>
                    <span className="pos-action-card-copy">
                      <strong className="pos-action-card-title">
                        {selectedDiscount ? selectedDiscount.name : 'Pilih diskon atau promo'}
                      </strong>
                      <small className="pos-action-card-description">
                        {selectedDiscount
                          ? `${selectedDiscount.type === 'percentage' ? `${toNumber(selectedDiscount.value)}%` : formatRupiah(selectedDiscount.value)}${toNumber(selectedDiscount.min_order) > 0 ? ` · Min. ${formatRupiah(selectedDiscount.min_order)}` : ''}`
                          : activeDiscountCount > 0 ? 'Lihat daftar promo yang tersedia' : 'Belum ada promo aktif'}
                      </small>
                    </span>
                  </span>
                  <span className="pos-action-card-action">
                    {selectedDiscount ? 'Ganti' : 'Pilih'} <ChevronDown size={14} />
                  </span>
                </button>

                {!selectedDiscount && activeDiscountCount === 0 && (
                  <small style={{ display: 'block', color: '#78849a', fontSize: '0.67rem', marginTop: '5px' }}>
                    Diskon yang dibuat di Super Admin akan muncul di sini.
                  </small>
                )}
              </div>


              <div className="mb-2 pt-2" style={{ borderTop: `1px solid ${borderColor}` }}>
                <div className="d-flex align-items-center gap-2 mb-2">
                  <span style={{ width: '23px', height: '23px', borderRadius: '7px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(216,167,68,0.14)', color: goldColor, fontSize: '0.66rem', fontWeight: 800 }}>05</span>
                  <div>
                    <div style={{ color: '#e2e8f0', fontSize: '0.78rem', fontWeight: 750 }}>Ringkasan pembayaran</div>
                  </div>
                </div>

                <div className="d-flex justify-content-between align-items-center mb-1">
                  <span style={{ color: '#94a3b8', fontSize: '0.78rem' }}>Subtotal Belanja:</span>
                  <span style={{ color: '#cbd5e1', fontWeight: '600', fontSize: '0.82rem' }}>
                    Rp {cartSubtotal.toLocaleString('id-ID')}
                  </span>
                </div>

                {selectedDiscount && (
                  <div className="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-1" style={{ minWidth: 0 }}>
                    <span style={{ color: '#22c55e', fontSize: '0.78rem', minWidth: 0, flex: '1 1 120px', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                      Potongan ({selectedDiscount.name}):
                    </span>
                    <span style={{ color: '#22c55e', fontWeight: '700', fontSize: '0.82rem', flex: '0 1 auto', maxWidth: '100%', textAlign: 'right', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                      - Rp {discountAmount.toLocaleString('id-ID')}
                    </span>
                  </div>
                )}

                {selectedDiscount && discountAmount === 0 && cartSubtotal < toNumber(selectedDiscount.min_order) && (
                  <div className="mb-2" style={{ color: '#f59e0b', fontSize: '0.68rem' }}>
                    Minimal belanja {formatRupiah(selectedDiscount.min_order)} belum terpenuhi.
                  </div>
                )}

                <div className="d-flex justify-content-between align-items-start flex-wrap gap-2 pt-2 mt-1" style={{ borderTop: `1px dashed ${borderColor}`, minWidth: 0 }}>
                  <span style={{ color: '#cbd5e1', fontWeight: '700', fontSize: '0.88rem' }}>Total Tagihan:</span>
                  <span style={{ color: goldColor, fontWeight: '800', fontSize: '1.25rem', minWidth: 0, maxWidth: '100%', textAlign: 'right', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                    Rp {cartTotal.toLocaleString('id-ID')}
                  </span>
                </div>

                {paymentMethod === 'cash' && (
                  <div className="p-2 mt-2 rounded" style={{ backgroundColor: '#1b2230', border: '1px solid #536078' }}>
                    <div className="d-flex justify-content-between align-items-center mb-2 gap-2">
                      <span style={{ fontSize: '0.78rem', color: '#e2e8f0', fontWeight: '750' }}>Uang Diterima</span>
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
                      min="0"
                      placeholder="Contoh: 50000"
                      value={cashReceived}
                      onChange={e => setCashReceived(e.target.value)}
                      className="form-control pos-input-field mb-2 fw-bold"
                      aria-label="Jumlah uang diterima"
                      style={{
                        backgroundColor: '#222938', border: '1px solid #66758d',
                        color: '#ffffff', borderRadius: '9px', minHeight: '48px', padding: '10px 12px', fontSize: '0.92rem'
                      }}
                    />
                    <div className="d-flex gap-1 mb-2">
                      {[10000, 20000, 50000, 100000].map(amt => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setCashReceived(amt.toString())}
                          className="btn flex-fill p-1"
                          style={{
                            backgroundColor: '#222433', border: `1px solid ${borderColor}`,
                            color: '#cbd5e1', fontSize: '0.68rem', borderRadius: '5px'
                          }}
                        >
                          +{amt / 1000}k
                        </button>
                      ))}
                    </div>
                    <div className="d-flex justify-content-between align-items-center pt-2" style={{ borderTop: `1px dashed ${borderColor}` }}>
                      <span style={{ fontSize: '0.76rem', color: '#94a3b8' }}>Kembalian:</span>
                      <span style={{ fontSize: '0.9rem', fontWeight: '800', color: numericCashReceived >= cartTotal && numericCashReceived > 0 ? '#22c55e' : '#ef4444' }}>
                        Rp {cashChange.toLocaleString('id-ID')}
                      </span>
                    </div>
                    {numericCashReceived > 0 && numericCashReceived < cartTotal && (
                      <div className="mt-1" style={{ color: '#f87171', fontSize: '0.68rem' }}>
                        Uang diterima kurang {formatRupiah(cartTotal - numericCashReceived)}.
                      </div>
                    )}
                  </div>
                )}
              </div>


              <button
                onClick={handleSubmitOrder}
                disabled={isPayDisabled}
                className="w-100 border-0 fw-bold py-2 transition-all"
                style={{
                  backgroundColor: goldColor, color: '#101116',
                  borderRadius: '10px', fontSize: '0.95rem', minHeight: '48px',
                  cursor: isPayDisabled ? 'not-allowed' : 'pointer',
                  opacity: isPayDisabled ? 0.52 : 1,
                  boxShadow: isPayDisabled ? 'none' : '0 4px 14px rgba(216,167,68,0.35)'
                }}
              >
                {isSubmitting ? 'Memproses Transaksi...' : 'Bayar & Selesaikan Transaksi'}
              </button>
            </div>
          )}
        </div>
      </div>


      {showOrderModal && (
        <div
          className="modal show d-block"
          role="presentation"
          onClick={e => { if (e.target === e.currentTarget) setShowOrderModal(false); }}
          style={{ position: 'fixed', inset: 0, zIndex: 1080, backgroundColor: 'rgba(0,0,0,0.78)', backdropFilter: 'blur(6px)', padding: '12px', overflowY: 'auto' }}
        >
          <div className="d-flex align-items-center justify-content-center" style={{ minHeight: '100%', width: '100%' }}>
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="pos-order-modal-title"
              onClick={e => e.stopPropagation()}
              style={{ width: '100%', maxWidth: '680px', maxHeight: '88vh', display: 'flex', flexDirection: 'column', minHeight: 0, background: '#171923', border: `1px solid ${borderColor}`, borderRadius: '16px', color: '#f1f5f9', boxShadow: '0 24px 70px rgba(0,0,0,0.5)', overflow: 'hidden' }}
            >
              <div className="d-flex align-items-center justify-content-between gap-3" style={{ flex: '0 0 auto', padding: '16px 18px', borderBottom: `1px solid ${borderColor}` }}>
                <div className="d-flex align-items-center gap-2" style={{ minWidth: 0 }}>
                  <span style={{ width: '38px', height: '38px', flex: '0 0 38px', borderRadius: '10px', background: 'rgba(216,167,68,0.14)', color: goldColor, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                    <ShoppingCart size={18} />
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <h6 id="pos-order-modal-title" style={{ margin: 0, fontSize: '0.98rem', fontWeight: 800, color: '#f8fafc' }}>Daftar Pesanan Pelanggan</h6>
                    <small style={{ color: '#94a3b8', fontSize: '0.71rem' }}>
                      {cart.reduce((sum, item) => sum + item.quantity, 0)} item dalam {cart.length} jenis menu
                    </small>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Tutup daftar pesanan"
                  onClick={() => setShowOrderModal(false)}
                  style={{ width: '38px', height: '38px', flex: '0 0 38px', borderRadius: '9px', border: `1px solid ${borderColor}`, background: '#222633', color: '#cbd5e1', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                >
                  <X size={18} />
                </button>
              </div>

              <div style={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto', padding: '14px 16px' }}>
                {cart.length === 0 ? (
                  <div className="text-center py-5" style={{ color: '#94a3b8' }}>
                    <ShoppingCart size={30} style={{ opacity: 0.45, marginBottom: '8px' }} />
                    <div>Belum ada menu dalam pesanan.</div>
                  </div>
                ) : (
                  <div className="d-flex flex-column" style={{ gap: '12px' }}>
                    {cart.map(item => {
                      const availableItemVariants = productVariants.filter(variant => Number(variant.product_id) === Number(item.product.id));
                      const isEditingItemVariants = editingCartVariantId === item.tempId;
                      return (
                        <div key={item.tempId} className="pos-order-modal-item" style={{ display: 'grid', gridTemplateColumns: '88px minmax(0,1fr) auto', gap: '12px', padding: '12px', borderRadius: '12px', background: '#1d202b', border: `1px solid ${borderColor}`, minWidth: 0 }}>
                          <div style={{ width: '88px', height: '88px', borderRadius: '9px', overflow: 'hidden', background: '#252938', flex: '0 0 auto' }}>
                            <ProductImage src={item.product.image_url} className="w-100 h-100" style={{ width: '100%', height: '100%', objectFit: 'cover' }} alt={item.product.name} />
                          </div>

                          <div style={{ minWidth: 0 }}>
                            <div style={{ color: '#f1f5f9', fontSize: '0.84rem', fontWeight: 800, lineHeight: 1.4, overflowWrap: 'anywhere', wordBreak: 'break-word' }}>{item.product.name}</div>
                            {item.variants?.length > 0 && (
                              <div style={{ color: '#94a3b8', fontSize: '0.7rem', marginTop: '3px', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                                Varian: {item.variants.map(variant => variant.name).join(', ')}
                              </div>
                            )}
                            <div style={{ color: goldColor, fontSize: '0.77rem', fontWeight: 750, marginTop: '5px' }}>{formatRupiah(item.totalPrice)}</div>
                            {availableItemVariants.length > 0 && (
                              <div style={{ marginTop: '8px' }}>
                                {!isEditingItemVariants ? (
                                  <button
                                    type="button"
                                    onClick={() => openCartVariantEditor(item)}
                                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '6px 9px', borderRadius: '7px', background: 'rgba(216,167,68,0.12)', border: '1px solid rgba(216,167,68,0.4)', color: goldColor, fontSize: '0.69rem', fontWeight: 750, cursor: 'pointer' }}
                                  >
                                    <SlidersHorizontal size={12} /> {item.variants?.length > 0 ? 'Ubah varian' : 'Pilih varian'}
                                  </button>
                                ) : (
                                  <div style={{ marginTop: '3px', padding: '10px', borderRadius: '9px', background: '#151821', border: `1px solid ${borderColor}` }}>
                                    <div style={{ color: '#e2e8f0', fontSize: '0.72rem', fontWeight: 800, marginBottom: '8px' }}>Pilih varian tambahan</div>
                                    <div className="d-flex flex-column" style={{ gap: '6px' }}>
                                      {availableItemVariants.map(variant => {
                                        const checked = draftCartVariants.some(selected => String(selected.id) === String(variant.id));
                                        return (
                                          <label key={variant.id} style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '10px', padding: '7px 8px', borderRadius: '7px', background: checked ? 'rgba(216,167,68,0.10)' : '#1d202b', border: checked ? '1px solid rgba(216,167,68,0.45)' : `1px solid ${borderColor}`, cursor: 'pointer', minWidth: 0 }}>
                                            <span style={{ display: 'flex', alignItems: 'flex-start', gap: '7px', minWidth: 0, flex: 1 }}>
                                              <input
                                                type="checkbox"
                                                checked={checked}
                                                onChange={() => toggleCartVariantDraft(variant)}
                                                style={{ marginTop: '2px', flex: '0 0 auto', accentColor: goldColor }}
                                              />
                                              <span style={{ color: '#dbe2ee', fontSize: '0.7rem', lineHeight: 1.35, overflowWrap: 'anywhere', wordBreak: 'break-word' }}>{variant.name}</span>
                                            </span>
                                            <strong style={{ color: goldColor, fontSize: '0.68rem', whiteSpace: 'nowrap', flex: '0 0 auto' }}>+{formatRupiah(variant.extra_price)}</strong>
                                          </label>
                                        );
                                      })}
                                    </div>
                                    <div className="d-flex justify-content-end gap-2 mt-2">
                                      <button type="button" onClick={cancelCartVariantEdit} style={{ padding: '6px 10px', borderRadius: '7px', border: `1px solid ${borderColor}`, background: '#222633', color: '#cbd5e1', fontSize: '0.68rem', fontWeight: 700 }}>Batal</button>
                                      <button type="button" onClick={() => saveCartVariants(item.tempId)} style={{ padding: '6px 10px', borderRadius: '7px', border: `1px solid ${goldColor}`, background: goldColor, color: '#15151a', fontSize: '0.68rem', fontWeight: 800 }}>Simpan varian</button>
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}
                            <label style={{ display: 'block', color: '#aab4c7', fontSize: '0.69rem', fontWeight: 700, marginTop: '9px', marginBottom: '5px' }}>Catatan untuk menu ini</label>
                            <textarea
                              value={item.notes || ''}
                              onChange={e => updateCartNotes(item.tempId, e.target.value)}
                              rows={2}
                              placeholder="Contoh: less sugar, tanpa es, extra pedas..."
                              className="form-control"
                              style={{ width: '100%', minHeight: '54px', resize: 'vertical', background: '#151821', border: `1px solid ${borderColor}`, color: '#f1f5f9', borderRadius: '8px', padding: '7px 9px', fontSize: '0.73rem' }}
                            />
                          </div>

                          <div className="d-flex flex-column align-items-end justify-content-between" style={{ minWidth: '84px', gap: '10px' }}>
                            <button
                              type="button"
                              onClick={() => removeFromCart(item.tempId)}
                              title="Hapus menu"
                              aria-label={`Hapus ${item.product.name}`}
                              className="btn p-1"
                              style={{ color: '#f87171', border: 'none', background: 'transparent' }}
                            >
                              <Trash2 size={16} />
                            </button>
                            <div className="d-flex align-items-center" style={{ border: `1px solid ${borderColor}`, borderRadius: '8px', overflow: 'hidden', background: '#151821' }}>
                              <button type="button" onClick={() => updateCartQty(item.tempId, item.quantity - 1)} className="btn p-0 d-flex align-items-center justify-content-center" style={{ width: '27px', height: '30px', border: 'none', background: '#252938', color: '#cbd5e1' }}>
                                <Minus size={12} />
                              </button>
                              <span style={{ minWidth: '27px', textAlign: 'center', color: '#f1f5f9', fontSize: '0.78rem', fontWeight: 800 }}>{item.quantity}</span>
                              <button type="button" onClick={() => updateCartQty(item.tempId, item.quantity + 1)} className="btn p-0 d-flex align-items-center justify-content-center" style={{ width: '27px', height: '30px', border: 'none', background: '#252938', color: '#cbd5e1' }}>
                                <Plus size={12} />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="d-flex align-items-center justify-content-between gap-3" style={{ flex: '0 0 auto', padding: '12px 16px', borderTop: `1px solid ${borderColor}`, background: '#14161f' }}>
                <div style={{ minWidth: 0 }}>
                  <small style={{ display: 'block', color: '#94a3b8', fontSize: '0.68rem' }}>Subtotal pesanan</small>
                  <strong style={{ color: goldColor, fontSize: '0.95rem' }}>{formatRupiah(cartSubtotal)}</strong>
                </div>
                <button type="button" onClick={() => setShowOrderModal(false)} style={{ padding: '9px 20px', borderRadius: '9px', background: goldColor, border: `1px solid ${goldColor}`, color: '#15151a', fontSize: '0.78rem', fontWeight: 800, cursor: 'pointer' }}>Selesai</button>
              </div>
            </div>
          </div>
          <style>{`@media (max-width: 575.98px) { .pos-order-modal-item { grid-template-columns: 68px minmax(0,1fr) !important; } .pos-order-modal-item > div:first-child { width: 68px !important; height: 68px !important; } .pos-order-modal-item > div:last-child { grid-column: 2; flex-direction: row !important; align-items: center !important; justify-content: flex-end !important; } }`}</style>
        </div>
      )}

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
                      <div key={v.id} className="form-check pos-variant-option">
                        <div className="pos-variant-detail">
                          <input
                            type="checkbox"
                            className="form-check-input"
                            checked={selectedVariants.some(sv => sv.id === v.id)}
                            onChange={() => handleVariantToggle(v)}
                            aria-label={`Pilih varian ${v.name}`}
                          />
                          <span className="pos-variant-name">{v.name}</span>
                        </div>
                        <span className="pos-variant-price">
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
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowDiscountModal(false);
              setDiscountSearch('');
            }
          }}
          style={{
            position: 'fixed', inset: 0, zIndex: 1200,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            padding: '16px', background: 'rgba(4,6,12,0.78)',
            backdropFilter: 'blur(6px)'
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pos-discount-modal-title"
            onClick={e => e.stopPropagation()}
            style={{
              width: 'min(100%, 650px)', maxHeight: 'min(88vh, 760px)',
              display: 'flex', flexDirection: 'column', minHeight: 0,
              overflow: 'hidden', background: '#171923', color: '#f1f5f9',
              border: `1px solid ${borderColor}`, borderRadius: '16px',
              boxShadow: '0 24px 70px rgba(0,0,0,0.5)'
            }}
          >
            <div style={{
              flex: '0 0 auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              gap: '14px', padding: '16px 18px', borderBottom: `1px solid ${borderColor}`
            }}>
              <div className="d-flex align-items-center gap-3" style={{ minWidth: 0 }}>
                <span style={{
                  width: '42px', height: '42px', flex: '0 0 42px', borderRadius: '11px',
                  background: 'rgba(216,167,68,0.14)', color: goldColor,
                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center'
                }}>
                  <Tag size={19} />
                </span>
                <div style={{ minWidth: 0 }}>
                  <h6 id="pos-discount-modal-title" style={{ margin: 0, color: '#f8fafc', fontSize: '1rem', fontWeight: 800 }}>
                    Pilih Diskon / Promo
                  </h6>
                  <small style={{ color: '#929db0', fontSize: '0.72rem' }}>
                    {activeDiscountCount} promo aktif · Pilih satu promo untuk transaksi ini
                  </small>
                </div>
              </div>
              <button
                type="button"
                aria-label="Tutup daftar diskon"
                title="Tutup"
                onClick={() => {
                  setShowDiscountModal(false);
                  setDiscountSearch('');
                }}
                style={{
                  width: '38px', height: '38px', flex: '0 0 38px', borderRadius: '10px',
                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                  border: `1px solid ${borderColor}`, background: '#222633', color: '#cbd5e1', cursor: 'pointer'
                }}
              >
                <X size={19} />
              </button>
            </div>

            <div style={{ flex: '0 0 auto', padding: '14px 18px 0' }}>
              <div style={{
                display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px',
                padding: '12px 14px', background: '#11141d', border: `1px solid ${borderColor}`, borderRadius: '11px'
              }}>
                <div>
                  <small style={{ display: 'block', color: '#8e9aaf', fontSize: '0.69rem' }}>Subtotal belanja</small>
                  <strong style={{ color: '#f1f5f9', fontSize: '1rem' }}>{formatRupiah(cartSubtotal)}</strong>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <small style={{ display: 'block', color: '#8e9aaf', fontSize: '0.69rem' }}>Promo tersedia</small>
                  <strong style={{ color: goldColor, fontSize: '1rem' }}>{activeDiscountCount}</strong>
                </div>
              </div>
              <div className="position-relative" style={{ margin: '12px 0 4px' }}>
                <Search size={16} style={{ position: 'absolute', left: '13px', top: '50%', transform: 'translateY(-50%)', color: '#8290a6', pointerEvents: 'none' }} />
                <input
                  type="text"
                  value={discountSearch}
                  onChange={e => setDiscountSearch(e.target.value)}
                  placeholder="Cari nama diskon atau promo..."
                  autoFocus
                  className="form-control"
                  style={{
                    height: '42px', background: '#202330', border: `1px solid ${borderColor}`,
                    color: '#f1f5f9', borderRadius: '9px', padding: '9px 12px 9px 39px', fontSize: '0.82rem'
                  }}
                />
              </div>
            </div>

            <div style={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto', padding: '12px 18px 16px' }}>
              {activeDiscountCount === 0 ? (
                <div className="text-center py-5" style={{ color: '#7e8ba1' }}>
                  <Tag size={30} style={{ opacity: 0.45, marginBottom: '9px' }} />
                  <div style={{ color: '#cbd5e1', fontWeight: 700, fontSize: '0.86rem' }}>Belum ada promo aktif</div>
                  <small style={{ fontSize: '0.73rem' }}>Promo aktif dari Super Admin akan muncul di sini.</small>
                </div>
              ) : visibleDiscounts.length === 0 ? (
                <div className="text-center py-4" style={{ color: '#94a3b8', fontSize: '0.8rem' }}>
                  Promo dengan nama tersebut tidak ditemukan.
                </div>
              ) : (
                <>
                  {visibleDiscountsWithoutMinimum.length > 0 && (
                    <section style={{ marginBottom: visibleDiscountsWithMinimum.length > 0 ? '18px' : 0 }}>
                      <div className="d-flex justify-content-between align-items-center gap-2 mb-2">
                        <div style={{ color: '#e2e8f0', fontSize: '0.78rem', fontWeight: 800 }}>Tanpa minimal belanja</div>
                        <small style={{ color: '#7f8ba1', fontSize: '0.66rem' }}>Nilai terkecil ke terbesar</small>
                      </div>
                      <div className="d-flex flex-column" style={{ gap: '8px' }}>
                        {visibleDiscountsWithoutMinimum.map(disc => {
                          const isPercent = disc.type === 'percentage';
                          const isSelected = String(selectedDiscount?.id) === String(disc.id);
                          const estimatedDiscount = calculateDiscountAmount(disc, cartSubtotal);
                          return (
                            <button
                              key={disc.id}
                              type="button"
                              onClick={() => {
                                setSelectedDiscount(disc);
                                setShowDiscountModal(false);
                                setDiscountSearch('');
                                notifySuccess(`Promo "${disc.name}" berhasil diterapkan`);
                              }}
                              className="w-100 text-start"
                              style={{
                                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '14px',
                                minWidth: 0, padding: '12px 14px', borderRadius: '10px',
                                background: isSelected ? 'rgba(216,167,68,0.12)' : '#1d202b',
                                border: isSelected ? `1.5px solid ${goldColor}` : `1px solid ${borderColor}`,
                                color: '#e2e8f0', cursor: 'pointer', textAlign: 'left', transition: 'border-color .15s ease, background .15s ease'
                              }}
                            >
                              <span style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0, flex: 1 }}>
                                <strong style={{ display: 'block', fontSize: '0.81rem', lineHeight: 1.4, overflowWrap: 'anywhere', wordBreak: 'break-word' }}>{disc.name}</strong>
                                <small style={{ color: '#8f9bb0', fontSize: '0.69rem' }}>Tidak ada minimal pembelian</small>
                              </span>
                              <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '5px', flex: '0 0 auto', maxWidth: '48%' }}>
                                <span style={{
                                  display: 'inline-block', padding: '5px 8px', borderRadius: '7px',
                                  background: isPercent ? 'rgba(56,189,248,0.12)' : 'rgba(216,167,68,0.13)',
                                  color: isPercent ? '#38bdf8' : goldColor, fontSize: '0.74rem', fontWeight: 800,
                                  whiteSpace: 'normal', textAlign: 'right', overflowWrap: 'anywhere'
                                }}>{isPercent ? `${toNumber(disc.value)}%` : formatRupiah(disc.value)}</span>
                                <small style={{ color: '#4ade80', fontSize: '0.66rem', whiteSpace: 'nowrap' }}>Hemat {formatRupiah(estimatedDiscount)}</small>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  {visibleDiscountsWithMinimum.length > 0 && (
                    <section>
                      <div className="d-flex justify-content-between align-items-center gap-2 mb-2">
                        <div style={{ color: '#e2e8f0', fontSize: '0.78rem', fontWeight: 800 }}>Dengan minimal belanja</div>
                        <small style={{ color: '#7f8ba1', fontSize: '0.66rem' }}>Minimum terkecil ke terbesar</small>
                      </div>
                      <div className="d-flex flex-column" style={{ gap: '8px' }}>
                        {visibleDiscountsWithMinimum.map(disc => {
                          const isPercent = disc.type === 'percentage';
                          const isSelected = String(selectedDiscount?.id) === String(disc.id);
                          const minimumOrder = Math.max(0, toNumber(disc.min_order));
                          const minimumNotMet = cartSubtotal < minimumOrder;
                          const remaining = Math.max(0, minimumOrder - cartSubtotal);
                          const estimatedDiscount = calculateDiscountAmount(disc, cartSubtotal);
                          return (
                            <button
                              key={disc.id}
                              type="button"
                              disabled={minimumNotMet}
                              onClick={() => {
                                if (minimumNotMet) return;
                                setSelectedDiscount(disc);
                                setShowDiscountModal(false);
                                setDiscountSearch('');
                                notifySuccess(`Promo "${disc.name}" berhasil diterapkan`);
                              }}
                              className="w-100 text-start"
                              style={{
                                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '14px',
                                minWidth: 0, padding: '12px 14px', borderRadius: '10px',
                                background: isSelected ? 'rgba(216,167,68,0.12)' : '#1d202b',
                                border: isSelected ? `1.5px solid ${goldColor}` : `1px solid ${borderColor}`,
                                color: '#e2e8f0', opacity: minimumNotMet ? 0.64 : 1,
                                cursor: minimumNotMet ? 'not-allowed' : 'pointer', textAlign: 'left', transition: 'border-color .15s ease, background .15s ease'
                              }}
                            >
                              <span style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0, flex: 1 }}>
                                <strong style={{ display: 'block', fontSize: '0.81rem', lineHeight: 1.4, overflowWrap: 'anywhere', wordBreak: 'break-word' }}>{disc.name}</strong>
                                <small style={{ color: minimumNotMet ? '#f0b45d' : '#8f9bb0', fontSize: '0.69rem', lineHeight: 1.4 }}>
                                  {minimumNotMet ? `Kurang ${formatRupiah(remaining)} · Minimal ${formatRupiah(minimumOrder)}` : `Minimal belanja ${formatRupiah(minimumOrder)} · Syarat terpenuhi`}
                                </small>
                              </span>
                              <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '5px', flex: '0 0 auto', maxWidth: '48%' }}>
                                <span style={{
                                  display: 'inline-block', padding: '5px 8px', borderRadius: '7px',
                                  background: isPercent ? 'rgba(56,189,248,0.12)' : 'rgba(216,167,68,0.13)',
                                  color: isPercent ? '#38bdf8' : goldColor, fontSize: '0.74rem', fontWeight: 800,
                                  whiteSpace: 'normal', textAlign: 'right', overflowWrap: 'anywhere'
                                }}>{isPercent ? `${toNumber(disc.value)}%` : formatRupiah(disc.value)}</span>
                                {!minimumNotMet && <small style={{ color: '#4ade80', fontSize: '0.66rem', whiteSpace: 'nowrap' }}>Hemat {formatRupiah(estimatedDiscount)}</small>}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  )}
                </>
              )}
            </div>

            <div style={{
              flex: '0 0 auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px',
              padding: '12px 18px', borderTop: `1px solid ${borderColor}`, background: '#151821'
            }}>
              {selectedDiscount ? (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDiscount(null);
                    setShowDiscountModal(false);
                    setDiscountSearch('');
                    notifySuccess('Diskon dibatalkan');
                  }}
                  style={{ padding: '8px 12px', borderRadius: '8px', background: 'rgba(248,113,113,0.10)', border: '1px solid rgba(248,113,113,0.3)', color: '#f87171', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer' }}
                >
                  Hapus promo terpilih
                </button>
              ) : <span style={{ color: '#7f8ba1', fontSize: '0.7rem' }}>Pilih promo yang sesuai</span>}
              <button
                type="button"
                onClick={() => {
                  setShowDiscountModal(false);
                  setDiscountSearch('');
                }}
                style={{ marginLeft: 'auto', padding: '8px 18px', borderRadius: '8px', background: goldColor, border: `1px solid ${goldColor}`, color: '#15151a', fontSize: '0.76rem', fontWeight: 800, cursor: 'pointer' }}
              >
                Selesai
              </button>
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
                <img
                  src="/images/bilion-coffee-logo-black.png"
                  alt="Billion Coffee"
                  style={{ display: 'block', width: 'min(220px, 82%)', maxHeight: '84px', height: 'auto', objectFit: 'contain', margin: '0 auto 8px' }}
                />
                <div style={{ fontSize: '0.75rem', marginTop: '4px', color: '#64748b' }}>
                  {new Date(completedOrder.date).toLocaleString('id-ID')}
                </div>
              </div>

              <div style={{ fontSize: '0.8rem', lineHeight: '1.4', marginBottom: '8px' }}>
                <div><strong>No Order:</strong> #{completedOrder.orderId}</div>
                <div><strong>Pelanggan:</strong> {completedOrder.customerName}</div>
                <div><strong>Meja:</strong> {completedOrder.tableNumber ? completedOrder.tableNumber : 'Belum ditentukan'} ({completedOrder.diningMethod === 'dine-in' ? 'Dine In' : 'Take Away'})</div>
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
                Terima kasih atas kunjungan Anda!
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
