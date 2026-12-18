
import React, { useState, useEffect } from 'react';
import api from '../../utils/api';
import ProductImage from '../../components/ProductImage';
import { useSearchParams, useNavigate } from 'react-router-dom';
import MenuDropdown from './MenuDropdown';
import { Coffee, Utensils, ShoppingBag, Check, X, Mail, HeartHandshake, Info, ArrowUpRight } from 'lucide-react';


const isSingleSelectVariant = (variant) =>
  String(variant?.selection_mode || 'multiple').trim().toLowerCase() === 'single';

const getVariantGroupKey = (variant) => {
  const groupName = String(variant?.group_name || '').trim();
  if (groupName) return `group:${groupName.toLocaleLowerCase('id')}`;
  return `legacy:${isSingleSelectVariant(variant) ? 'single' : 'multiple'}`;
};

const groupVariantsForSelection = (variants) => {
  const groups = new Map();
  (variants || []).forEach(variant => {
    const singleOnly = isSingleSelectVariant(variant);
    const key = getVariantGroupKey(variant);
    const title = String(variant?.group_name || '').trim() || (singleOnly ? 'Pilihan Varian' : 'Opsi Tambahan');
    if (!groups.has(key)) {
      groups.set(key, { key, title, singleOnly, items: [] });
    }
    groups.get(key).items.push(variant);
  });
  return Array.from(groups.values());
};

const diningStylesCSS = `
  .dining-modal-dialog {
    width: 100%;
    margin: 0 auto;
    padding-top: 18px;
    padding-bottom: 18px;
  }

  .dining-modal-body {
    padding: 29px 30px 23px;
    text-align: center;
  }

  .dining-modal-brand-icon {
    width: min(260px, 82%);
    height: auto;
    margin: 0 auto 18px;
    display: flex;
    align-items: center;
    justify-content: center;
    border: 0;
    border-radius: 0;
    background: transparent;
    box-shadow: none;
    overflow: visible;
  }

  .dining-modal-brand-icon img {
    display: block;
    width: 100%;
    height: auto;
    max-height: 96px;
    object-fit: contain;
    background: transparent;
    border: 0;
    border-radius: 0;
    box-shadow: none;
    mix-blend-mode: normal;
  }

  .dining-eyebrow {
    margin: 0 0 3px;
    color: #d4d4d4;
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 2.4px;
  }

  .dining-modal-title {
    margin: 0;
    color: #ffffff;
    font-family: Georgia, 'Times New Roman', serif;
    font-size: 27px;
    font-weight: 700;
    letter-spacing: 0.2px;
  }

  .dining-title-divider {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    width: 70%;
    margin: 15px auto 13px;
  }

  .dining-title-divider > span:not(.dining-divider-dot) {
    height: 1px;
    flex: 1;
    background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.55));
  }

  .dining-title-divider > span:last-child {
    background: linear-gradient(90deg, rgba(255, 255, 255, 0.55), transparent);
  }

  .dining-divider-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: #ffffff;
    box-shadow: 0 0 8px rgba(255, 255, 255, 0.45);
  }

  .dining-modal-subtitle {
    margin: 0 0 22px;
    color: #a3a3a3;
    font-size: 12.5px;
    line-height: 1.5;
  }

  .dining-choice-list {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 13px;
  }

  .dining-choice-card {
    position: relative;
    width: 100%;
    min-height: 176px;
    padding: 20px 12px 18px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    border: 1px solid #333333;
    border-radius: 16px;
    background: linear-gradient(145deg, #1c1c1c, #121212 75%);
    color: #f5f5f5;
    cursor: pointer;
    transition: border-color 0.2s ease, background 0.2s ease, transform 0.2s ease, box-shadow 0.2s ease;
    overflow: hidden;
  }

  .dining-choice-card:hover {
    border-color: rgba(255, 255, 255, 0.72);
    background: linear-gradient(145deg, #262626, #171717 75%);
    transform: translateY(-2px);
    box-shadow: 0 8px 23px rgba(0,0,0,0.35);
  }

  .dining-choice-card.selected {
    border: 1.5px solid #ffffff;
    background: linear-gradient(145deg, rgba(255, 255, 255, 0.14), #171717 78%);
    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.12), 0 0 20px rgba(255, 255, 255, 0.08);
  }

  .dining-choice-card:focus-visible {
    outline: 2px solid #ffffff;
    outline-offset: 3px;
  }

  .dining-choice-check {
    position: absolute;
    top: 10px;
    right: 10px;
    width: 21px;
    height: 21px;
    display: flex;
    align-items: center;
    justify-content: center;
    border: 1px solid rgba(255, 255, 255, 0.45);
    border-radius: 50%;
    color: #0a0a0a;
    background: transparent;
  }

  .dining-choice-card.selected .dining-choice-check {
    background: #ffffff;
  }

  .dining-choice-icon {
    width: 54px;
    height: 54px;
    margin-bottom: 13px;
    display: flex;
    align-items: center;
    justify-content: center;
    border: 1px solid rgba(255, 255, 255, 0.3);
    border-radius: 15px;
    color: #ffffff;
    background: rgba(255, 255, 255, 0.08);
  }

  .dining-choice-title {
    display: block;
    margin-bottom: 7px;
    color: #ffffff;
    font-size: 15px;
    font-weight: 800;
    line-height: 1.25;
  }

  .dining-choice-description {
    display: block;
    max-width: 190px;
    margin: 0 auto;
    color: #a3a3a3;
    font-size: 11.5px;
    font-weight: 400;
    line-height: 1.5;
  }

  .dining-choice-accent {
    position: absolute;
    bottom: 0;
    left: 25%;
    width: 50%;
    height: 2px;
    border-radius: 99px;
    background: linear-gradient(90deg, transparent, #ffffff, transparent);
    opacity: 0.7;
  }

  .dining-about-trigger {
    width: 100%;
    min-height: 43px;
    margin-top: 15px;
    padding: 9px 13px;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 9px;
    position: relative;
    border: 1px solid rgba(255, 255, 255, 0.32);
    border-radius: 11px;
    background: linear-gradient(110deg, rgba(255, 255, 255, 0.08), rgba(255, 255, 255, 0.025));
    color: #f5f5f5;
    font-size: 12.5px;
    font-weight: 700;
    cursor: pointer;
    transition: background 0.2s ease, border-color 0.2s ease;
  }

  .dining-about-trigger:hover {
    border-color: rgba(255, 255, 255, 0.72);
    background: rgba(255, 255, 255, 0.12);
  }

  .dining-about-trigger-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: #ffffff;
  }

  .dining-about-trigger-arrow {
    position: absolute;
    right: 12px;
    color: #a3a3a3;
    font-size: 10px;
    font-weight: 500;
  }

  .dining-modal-footer {
    margin: 14px 0 0;
    color: #737373;
    font-size: 10.5px;
    line-height: 1.5;
  }

  @media (max-width: 420px) {
    .dining-modal-body {
      padding: 25px 19px 20px;
    }

    .dining-choice-list {
      grid-template-columns: 1fr;
      gap: 11px;
    }

    .dining-choice-card {
      min-height: 145px;
      padding: 16px 12px;
    }

    .dining-choice-icon {
      width: 47px;
      height: 47px;
      margin-bottom: 9px;
    }
  }
`;


const aboutTeamMembers = [
  {
    id: 'mesi',
    name: 'MESI ANANDA PUTRI',
    role: 'Tim Pengembang',
    photoPosition: '75%',
    portfolioUrl: 'https://www.linkedin.com/in/mesi-ananda-putri-2023-teknologiinformasi/',
    portfolioLabel: 'LinkedIn'
  },
  {
    id: 'rizky',
    name: 'RIZKY GUSTI AFIQ MAULANA',
    role: 'Tim Pengembang',
    photoPosition: '34%',
    portfolioUrl: 'https://www.linkedin.com/in/rizky-gusti-afiq-maulana-1772aa259/',
    portfolioLabel: 'LinkedIn'
  },
  {
    id: 'regina',
    name: 'REGINA RANA NABILA',
    role: 'Tim Pengembang',
    photoPosition: '94%',
    portfolioUrl: 'https://www.linkedin.com/in/regina-rana-nabila-76b114289/',
    portfolioLabel: 'LinkedIn'
  },
  {
    id: 'irsyad',
    name: 'MUHAMMAD IRSYAD RAHMAD MAULANA',
    role: 'Tim Pengembang',
    photoPosition: '13%',
    portfolioUrl: 'https://github.com/icad08',
    portfolioLabel: 'GitHub'
  }
];

const Menu = () => {
  const [searchParams] = useSearchParams();
  const tableNumber = searchParams.get('table') || '0';
  const navigate = useNavigate();

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [activeCategory, setActiveCategory] = useState('all');

  const [cart, setCart] = useState([]);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [orderQty, setOrderQty] = useState(1);
  const [orderNotes, setOrderNotes] = useState('');
  const [selectedVariants, setSelectedVariants] = useState([]);
  const [productVariants, setProductVariants] = useState([]);

  const [diningMethod, setDiningMethod] = useState(() => {
    const currentTable = searchParams.get('table') || '0';
    const savedTable = sessionStorage.getItem('wow_table');
    const savedLocation = sessionStorage.getItem('wow_location');

    if (savedLocation && savedTable === currentTable && currentTable !== '0') {
      return savedLocation;
    }
    return null;
  });

  const [showDiningModal, setShowDiningModal] = useState(false);

  const [showAboutModal, setShowAboutModal] = useState(false);

  useEffect(() => {
    if (!showAboutModal) return undefined;

    const handleAboutEscape = (event) => {
      if (event.key === 'Escape') setShowAboutModal(false);
    };

    window.addEventListener('keydown', handleAboutEscape);
    return () => window.removeEventListener('keydown', handleAboutEscape);
  }, [showAboutModal]);

  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [orderHistory, setOrderHistory] = useState([]);

  useEffect(() => {
    const savedHistory = localStorage.getItem('wow_order_history');
    if (savedHistory) {
      setOrderHistory(JSON.parse(savedHistory));
    }
  }, [showHistoryModal]);

  useEffect(() => {
    fetchData();

    const interval = setInterval(fetchData, 5000);

    const savedCart = localStorage.getItem('wow_cart');
    if (savedCart) setCart(JSON.parse(savedCart));

    if (tableNumber !== '0') {
      const savedTable = sessionStorage.getItem('wow_table');
      if (savedTable && savedTable !== tableNumber) {
        sessionStorage.removeItem('wow_location');
        sessionStorage.removeItem('wow_table');
        setDiningMethod(null);
      }
      localStorage.setItem('wow_table', tableNumber);
    }

    return () => clearInterval(interval);
  }, [tableNumber]);

  const handleSelectDiningMethod = (method) => {
    setDiningMethod(method);
    sessionStorage.setItem('wow_location', method);
    sessionStorage.setItem('wow_table', tableNumber);
    localStorage.setItem('wow_location', method);
    setShowDiningModal(false);
  };

  const fetchData = async () => {
    try {
      const [prodRes, catRes, varRes] = await Promise.all([
        api.get('/product'),
        api.get('/categories?type=menu'),
        api.get('/product-variant')
      ]);

      setProducts(prodRes.data || []);
      setCategories(catRes.data || []);
      setProductVariants(varRes.data || []);
    } catch (err) {
      console.error('Gagal memuat menu', err);
    }
  };

  const isProductAvailable = (product) => {
    const value = product?.is_available;
    if (value === undefined || value === null) return true;
    return value === true || value === 1 || value === '1' || String(value).toLowerCase() === 'true';
  };

  const sortProductsByAvailability = (items) => [...items].sort((first, second) => {
    const availabilityDifference = Number(isProductAvailable(second)) - Number(isProductAvailable(first));
    if (availabilityDifference !== 0) return availabilityDifference;
    return String(first.name || '').localeCompare(String(second.name || ''), 'id', { sensitivity: 'base' });
  });

  const filteredProducts = activeCategory === 'all'
    ? products
    : products.filter(product => String(product.category_id) === String(activeCategory));

  const uncategorizedProducts = products.filter(product => !categories.some(category => String(category.id) === String(product.category_id)));

  const categorySections = activeCategory === 'all'
    ? categories.map(category => ({
        id: category.id,
        name: category.name,
        products: sortProductsByAvailability(products.filter(product => String(product.category_id) === String(category.id)))
      }))
    : [];

  const sortedFilteredProducts = sortProductsByAvailability(filteredProducts);


  const openProductModal = (product) => {
    if (!isProductAvailable(product)) return;

    setSelectedProduct(product);
    setOrderQty(1);
    setOrderNotes('');
    setSelectedVariants([]);
  };

  const handleVariantToggle = (variant) => {
    const isSelected = selectedVariants.some(v => String(v.id) === String(variant.id));
    if (isSelected) {
      setSelectedVariants(selectedVariants.filter(v => String(v.id) !== String(variant.id)));
      return;
    }

    if (isSingleSelectVariant(variant)) {
      const targetGroupKey = getVariantGroupKey(variant);
      setSelectedVariants([...selectedVariants.filter(v => getVariantGroupKey(v) !== targetGroupKey), variant]);
      return;
    }

    setSelectedVariants([...selectedVariants, variant]);
  };

  const getProductUnitPrice = (product, qty) => {
    if (product.price_type === 'grosir' && qty >= product.grosir_min_qty) {
      return parseFloat(product.grosir_price_per_unit);
    }

    return parseFloat(product.base_price);
  };

  const addToCart = () => {
    if (!selectedProduct) return;

    const areVariantsEqual = (varList1, varList2) => {
      const v1 = varList1 || [];
      const v2 = varList2 || [];

      if (v1.length !== v2.length) return false;

      const ids1 = v1.map(v => v.id).sort();
      const ids2 = v2.map(v => v.id).sort();

      return ids1.every((id, idx) => id === ids2[idx]);
    };

    const areNotesEqual = (note1, note2) => {
      return (note1 || '').trim().toLowerCase() === (note2 || '').trim().toLowerCase();
    };

    const existingIndex = cart.findIndex(item =>
      item.product.id === selectedProduct.id &&
      areVariantsEqual(item.variants, selectedVariants) &&
      areNotesEqual(item.notes, orderNotes)
    );

    let updatedCart;

    if (existingIndex > -1) {
      updatedCart = [...cart];
      const existingItem = updatedCart[existingIndex];
      const newQty = existingItem.quantity + orderQty;

      const activeUnitPrice = getProductUnitPrice(selectedProduct, newQty);
      const variantsPrice = selectedVariants.reduce((total, v) => total + parseFloat(v.extra_price), 0);
      const finalPrice = (activeUnitPrice + variantsPrice) * newQty;

      updatedCart[existingIndex] = {
        ...existingItem,
        quantity: newQty,
        totalPrice: finalPrice,
        unitPrice: activeUnitPrice
      };
    } else {
      const activeUnitPrice = getProductUnitPrice(selectedProduct, orderQty);
      const variantsPrice = selectedVariants.reduce((total, v) => total + parseFloat(v.extra_price), 0);
      const finalPrice = (activeUnitPrice + variantsPrice) * orderQty;

      const newItem = {
        tempId: Date.now(),
        product: selectedProduct,
        quantity: orderQty,
        variants: selectedVariants,
        notes: orderNotes,
        totalPrice: finalPrice,
        unitPrice: activeUnitPrice
      };

      updatedCart = [...cart, newItem];
    }

    setCart(updatedCart);
    localStorage.setItem('wow_cart', JSON.stringify(updatedCart));
    setSelectedProduct(null);
  };

  const cartTotal = cart.reduce((sum, item) => sum + item.totalPrice, 0);
  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  const renderProductCard = (product) => {
    const isAvailable = isProductAvailable(product);
    const hasGrosir = product.price_type === 'grosir';

    return (
      <div
        key={product.id}
        className="col-6 col-md-4 col-lg-3"
        onClick={() => isAvailable && openProductModal(product)}
        style={{ cursor: isAvailable ? 'pointer' : 'default', minWidth: 0 }}
      >
        <div
          className="h-100 d-flex flex-column justify-content-between transition-all"
          style={{
            background: 'radial-gradient(ellipse at top, rgba(255, 255, 255, 0.06), transparent 60%), #141414',
            border: '1px solid rgba(255, 255, 255, 0.22)',
            borderRadius: '20px',
            overflow: 'hidden',
            opacity: isAvailable ? 1 : 0.6,
            padding: '12px',
            minWidth: 0,
            boxSizing: 'border-box',
            boxShadow: '0 10px 30px rgba(0, 0, 0, 0.55), 0 0 15px rgba(255, 255, 255, 0.03)'
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                height: '135px',
                overflow: 'hidden',
                position: 'relative',
                borderRadius: '14px',
                backgroundColor: '#111111',
                border: '1px solid rgba(255, 255, 255, 0.14)'
              }}
            >
              <ProductImage
                src={product.image_url}
                className="w-100 h-100"
                style={{ objectFit: 'cover', filter: !isAvailable ? 'grayscale(100%)' : 'none' }}
                alt={product.name}
              />
              {!isAvailable && (
                <div
                  className="position-absolute top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center"
                  style={{ backgroundColor: 'rgba(0,0,0,0.65)' }}
                >
                  <span
                    className="badge"
                    style={{
                      backgroundColor: '#ffffff',
                      color: '#0a0a0a',
                      fontSize: '0.8rem',
                      padding: '6px 14px',
                      borderRadius: '8px',
                      letterSpacing: '0.5px',
                      fontWeight: '700'
                    }}
                  >
                    HABIS
                  </span>
                </div>
              )}
            </div>

            <div className="pt-2 px-1" style={{ minWidth: 0 }}>
              <h2
                className="mb-1 fw-bold"
                style={{
                  fontSize: '0.98rem',
                  fontFamily: "Georgia, 'Times New Roman', serif",
                  color: isAvailable ? '#ffffff' : '#8a8a8a',
                  textDecoration: !isAvailable ? 'line-through' : 'none',
                  display: '-webkit-box',
                  WebkitBoxOrient: 'vertical',
                  WebkitLineClamp: 2,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'normal',
                  overflowWrap: 'anywhere',
                  wordBreak: 'break-word',
                  minWidth: 0,
                  lineHeight: 1.35,
                  minHeight: '2.7em'
                }}
                title={product.name}
              >
                {product.name}
              </h2>

              <div
                style={{
                  color: '#e5e5e5',
                  fontWeight: '700',
                  fontSize: '1.05rem',
                  fontFamily: "Georgia, 'Times New Roman', serif",
                  marginBottom: hasGrosir ? '2px' : '4px',
                  minWidth: 0,
                  maxWidth: '100%',
                  overflowWrap: 'anywhere',
                  wordBreak: 'break-word',
                  lineHeight: 1.4
                }}
              >
                Rp {parseInt(product.base_price, 10).toLocaleString('id-ID')}
              </div>

              {hasGrosir && (
                <div
                  style={{
                    fontSize: '0.72rem',
                    color: '#bfbfbf',
                    fontWeight: '500',
                    marginBottom: '6px',
                    minWidth: 0,
                    maxWidth: '100%',
                    overflowWrap: 'anywhere',
                    wordBreak: 'break-word',
                    lineHeight: 1.45
                  }}
                >
                  Grosir: Rp {parseInt(product.grosir_price_per_unit, 10).toLocaleString('id-ID')} (min {product.grosir_min_qty} pcs)
                </div>
              )}
            </div>
          </div>

          <div className="pt-2">
            <button
              type="button"
              className="w-100 border-0 fw-bold transition-all"
              style={{
                background: isAvailable ? 'linear-gradient(90deg, #e5e5e5 0%, #ffffff 50%, #d4d4d4 100%)' : '#1c1c1c',
                color: isAvailable ? '#0a0a0a' : '#737373',
                padding: '9px 0',
                borderRadius: '999px',
                fontSize: '0.88rem',
                fontWeight: '700',
                cursor: isAvailable ? 'pointer' : 'not-allowed',
                boxShadow: isAvailable ? '0 4px 12px rgba(255, 255, 255, 0.14)' : 'none'
              }}
              disabled={!isAvailable}
              onClick={(event) => {
                event.stopPropagation();
                if (isAvailable) openProductModal(product);
              }}
            >
              {isAvailable ? 'Tambah' : 'Stok Habis'}
            </button>
          </div>
        </div>
      </div>
    );
  };

  if (!diningMethod) {
    return (
      <div
        className="billion-service-selection-page"
        style={{
          backgroundColor: '#0a0a0a',
          backgroundImage: 'radial-gradient(ellipse at top, rgba(255, 255, 255, 0.09), transparent 55%)',
          minHeight: '100vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px 18px',
          color: '#f5f5f5'
        }}
      >
        <div
          className="dining-modal-content border-0 shadow-lg w-100"
          style={{
            maxWidth: '460px',
            background: 'radial-gradient(ellipse at top, rgba(255, 255, 255, 0.07), transparent 48%), #141414',
            border: '1px solid rgba(255, 255, 255, 0.3)',
            borderRadius: '24px',
            overflow: 'hidden',
            color: '#f5f5f5',
            boxShadow: '0 25px 70px rgba(0,0,0,0.75), 0 0 35px rgba(255, 255, 255, 0.05)'
          }}
        >
          <div className="dining-modal-body" style={{ padding: '36px 28px 28px', textAlign: 'center' }}>
            <div className="dining-modal-brand-icon">
              <img src="/images/bilion-coffee-logo.png" alt="Logo Billion Coffee" />
            </div>

            <div className="dining-title-divider">
              <span />
              <span className="dining-divider-dot" />
              <span />
            </div>

            <p className="dining-modal-subtitle">
              Silakan pilih metode pelayanan untuk pesanan Anda
            </p>

            <div className="dining-choice-list">
              <button
                type="button"
                className="dining-choice-card"
                onClick={() => handleSelectDiningMethod('dine-in')}
              >
                <span className="dining-choice-check" />
                <span className="dining-choice-icon">
                  <Utensils size={28} strokeWidth={1.7} />
                </span>
                <span className="dining-choice-title">
                  Makan di Sini
                </span>
                <span className="dining-choice-description">
                  {tableNumber !== '0' ? `Disajikan langsung di Meja ${tableNumber}` : 'Disajikan langsung di meja Anda'}
                </span>
                <span className="dining-choice-accent" />
              </button>

              <button
                type="button"
                className="dining-choice-card"
                onClick={() => handleSelectDiningMethod('takeaway')}
              >
                <span className="dining-choice-check" />
                <span className="dining-choice-icon">
                  <ShoppingBag size={28} strokeWidth={1.7} />
                </span>
                <span className="dining-choice-title">
                  Bawa Pulang
                </span>
                <span className="dining-choice-description">
                  Dibungkus untuk dibawa pulang
                </span>
                <span className="dining-choice-accent" />
              </button>
            </div>


            <button
              type="button"
              className="dining-about-trigger"
              onClick={() => setShowAboutModal(true)}
              aria-label="Buka informasi tentang tim Billion Coffee"
            >
              <span className="dining-about-trigger-icon">
                <Info size={20} strokeWidth={1.8} />
              </span>
              <span className="dining-about-trigger-content">
                <span className="dining-about-trigger-title">
                  Tentang Kami
                </span>
              </span>
              <span className="dining-about-trigger-arrow" aria-hidden="true">
                →
              </span>
            </button>

            <p className="dining-modal-footer">
              Pilihan ini dapat diubah kembali melalui menu pesanan.
            </p>
          </div>
        </div>

        <style>{diningStylesCSS}</style>
      </div>
    );
  }

  return (
    <div
      className="billion-customer-menu-page"
      style={{
        backgroundColor: '#0a0a0a',
        backgroundImage: 'radial-gradient(ellipse at top, rgba(255, 255, 255, 0.08), transparent 55%)',
        minHeight: '100vh',
        color: '#f5f5f5',
        paddingBottom: '95px'
      }}
    >


      <div
        className="d-flex justify-content-between align-items-center p-3 sticky-top"
        style={{
          backgroundColor: 'rgba(14, 14, 14, 0.95)',
          borderBottom: '1px solid rgba(255, 255, 255, 0.18)',
          backdropFilter: 'blur(10px)',
          top: 0,
          zIndex: 1020,
          boxShadow: '0 4px 16px rgba(0,0,0,0.45)'
        }}
      >
        <div style={{ minWidth: 0 }}>
          <div className="d-flex align-items-center gap-2">
            <img
              src="/images/bilion-coffee-logo.png"
              alt="Logo Billion Coffee"
              style={{ width: '132px', height: '52px', objectFit: 'contain', flexShrink: 0, background: 'transparent', border: 0, borderRadius: 0, boxShadow: 'none', mixBlendMode: 'normal' }}
            />
            <h1 className="mb-0 fw-bold" style={{ color: '#ffffff', fontSize: '1.3rem', fontFamily: "Georgia, 'Times New Roman', serif", letterSpacing: '0.3px', minWidth: 0 }}>
              Menu
            </h1>
          </div>

          <div className="customer-service-meta mt-2">
            <span className="customer-table-badge">
              Meja {tableNumber}
            </span>

            {diningMethod && (
              <>
                <span className="customer-service-separator" aria-hidden="true" />
                <button
                  type="button"
                  className="customer-dining-method-button"
                  aria-label={`Metode pelayanan saat ini ${diningMethod === 'dine-in' ? 'Makan di Sini' : 'Bawa Pulang'}. Tekan untuk memilih metode lain`}
                  title="Pilih metode pelayanan"
                  onClick={() => setShowDiningModal(true)}
                >
                  {diningMethod === 'dine-in' ? <Utensils size={15} strokeWidth={2.2} /> : <ShoppingBag size={15} strokeWidth={2.2} />}
                  <span className="customer-dining-method-label">
                    {diningMethod === 'dine-in' ? 'Makan di Sini' : 'Bawa Pulang'}
                  </span>
                </button>
              </>
            )}
          </div>
        </div>

        <MenuDropdown
          onHistoryClick={() => setShowHistoryModal(true)}
          onAboutClick={() => setShowAboutModal(true)}
        />
      </div>


      <div className="status-top-divider my-2" style={{ maxWidth: '300px' }}>
        <span />
        <span className="status-divider-dot" />
        <span />
      </div>


      <div
        className="d-flex overflow-auto p-3 gap-2 hide-scrollbar sticky-top"
        style={{
          whiteSpace: 'nowrap',
          top: '77px',
          zIndex: 1010,
          backgroundColor: 'rgba(10, 10, 10, 0.95)',
          borderBottom: '1px solid rgba(255, 255, 255, 0.14)',
          backdropFilter: 'blur(8px)'
        }}
      >
        <button
          className="border-0 transition-all"
          style={{
            borderRadius: '999px',
            padding: '8px 20px',
            fontSize: '0.85rem',
            fontWeight: '700',
            background: activeCategory === 'all'
              ? 'linear-gradient(90deg, #e5e5e5 0%, #ffffff 50%, #d4d4d4 100%)'
              : '#141414',
            color: activeCategory === 'all' ? '#0a0a0a' : '#a3a3a3',
            border: activeCategory === 'all' ? 'none' : '1px solid rgba(255, 255, 255, 0.22)',
            cursor: 'pointer',
            boxShadow: activeCategory === 'all' ? '0 4px 14px rgba(255, 255, 255, 0.2)' : 'none'
          }}
          onClick={() => setActiveCategory('all')}
        >
          Semua
        </button>

        {categories.map(cat => {
          const isActive = activeCategory === cat.id;

          return (
            <button
              key={cat.id}
              className="border-0 transition-all"
              style={{
                borderRadius: '999px',
                padding: '8px 20px',
                fontSize: '0.85rem',
                fontWeight: '700',
                background: isActive
                  ? 'linear-gradient(90deg, #e5e5e5 0%, #ffffff 50%, #d4d4d4 100%)'
                  : '#141414',
                color: isActive ? '#0a0a0a' : '#a3a3a3',
                border: isActive ? 'none' : '1px solid rgba(255, 255, 255, 0.22)',
                cursor: 'pointer',
                boxShadow: isActive ? '0 4px 14px rgba(255, 255, 255, 0.2)' : 'none'
              }}
              onClick={() => setActiveCategory(cat.id)}
            >
              {cat.name}
            </button>
          );
        })}
      </div>


      <div className="container-fluid px-3 pt-3 customer-menu-content">
        {activeCategory === 'all' ? (
          <>
            {categorySections.map(section => (
              <section className="customer-menu-category-section" key={section.id}>
                <div className="customer-menu-category-heading">
                  <span>{section.name}</span>
                  <span className="customer-menu-category-line" />
                </div>
                {section.products.length > 0 ? (
                  <div className="row g-3">
                    {section.products.map(renderProductCard)}
                  </div>
                ) : (
                  <div className="customer-menu-empty-category">
                    Produk untuk kategori ini belum tersedia.
                  </div>
                )}
              </section>
            ))}

            {uncategorizedProducts.length > 0 && (
              <section className="customer-menu-category-section">
                <div className="customer-menu-category-heading">
                  <span>Lainnya</span>
                  <span className="customer-menu-category-line" />
                </div>
                <div className="row g-3">
                  {sortProductsByAvailability(uncategorizedProducts).map(renderProductCard)}
                </div>
              </section>
            )}

            {categorySections.length === 0 && uncategorizedProducts.length === 0 && (
              <div className="customer-menu-empty-category">
                Produk untuk kategori ini belum tersedia.
              </div>
            )}
          </>
        ) : (
          sortedFilteredProducts.length > 0 ? (
            <div className="row g-3">
              {sortedFilteredProducts.map(renderProductCard)}
            </div>
          ) : (
            <div className="customer-menu-empty-category">
              Produk untuk kategori ini belum tersedia.
            </div>
          )
        )}
      </div>


      {cart.length > 0 && (
        <div
          className="fixed-bottom p-3 d-flex justify-content-center"
          style={{ zIndex: 1040 }}
        >
          <div style={{ width: '100%', maxWidth: '500px' }}>
            <button
              className="w-100 border-0 d-flex justify-content-between align-items-center shadow-lg transition-all"
              style={{
                background: 'linear-gradient(90deg, #e5e5e5 0%, #ffffff 50%, #d4d4d4 100%)',
                color: '#0a0a0a',
                padding: '14px 24px',
                borderRadius: '999px',
                fontWeight: '700',
                cursor: 'pointer',
                boxShadow: '0 10px 32px rgba(255, 255, 255, 0.2)'
              }}
              onClick={() => navigate('/customer/checkout')}
            >
              <span className="d-flex align-items-center gap-2" style={{ fontSize: '0.98rem', fontWeight: '700' }}>
                🛒 {cartCount} Item
              </span>

              <span style={{ fontSize: '1.1rem', fontWeight: '800', fontFamily: "Georgia, 'Times New Roman', serif" }}>
                Rp {cartTotal.toLocaleString('id-ID')}
              </span>
            </button>
          </div>
        </div>
      )}


      {selectedProduct && (
        <div
          className="modal show d-block customer-product-modal-overlay"
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0,0,0,0.85)',
            zIndex: 1050,
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'center',
            overflowY: 'auto',
            padding: '12px 0',
            boxSizing: 'border-box'
          }}
        >
          <div
            className="modal-dialog customer-product-modal-dialog"
            style={{
              maxWidth: '440px',
              width: 'calc(100% - 24px)',
              margin: 'auto'
            }}
          >
            <div
              className="modal-content border-0 customer-product-modal-content"
              style={{
                background: 'radial-gradient(ellipse at top, rgba(255, 255, 255, 0.07), transparent 55%), #141414',
                border: '1px solid rgba(255, 255, 255, 0.3)',
                borderRadius: '24px',
                color: '#f5f5f5',
                overflow: 'hidden',
                height: 'auto',
                minHeight: 0,
                display: 'flex',
                flexDirection: 'column',
                boxShadow: '0 25px 60px rgba(0, 0, 0, 0.8), 0 0 30px rgba(255, 255, 255, 0.05)'
              }}
            >
              <div className="modal-header customer-product-modal-header border-0 pb-0 pt-4 px-4 d-flex justify-content-between align-items-start">
                <h2 className="modal-title customer-product-modal-title fw-bold" style={{ color: '#ffffff', fontSize: '1.35rem', fontFamily: "Georgia, 'Times New Roman', serif", minWidth: 0, flex: 1, overflowWrap: 'anywhere', wordBreak: 'break-word', whiteSpace: 'normal', paddingRight: '12px' }}>
                  {selectedProduct.name}
                </h2>

                <button
                  type="button"
                  className="btn-close btn-close-white"
                  onClick={() => setSelectedProduct(null)}
                />
              </div>

              <div className="modal-body customer-product-modal-body px-4 pt-3 pb-2">
                <ProductImage
                  src={selectedProduct.image_url}
                  className="w-100 rounded mb-3 customer-product-detail-image"
                  style={{ height: '150px', maxHeight: '150px', objectFit: 'cover', objectPosition: 'center', borderRadius: '16px', border: '1px solid rgba(255, 255, 255, 0.18)' }}
                  alt={selectedProduct.name}
                />

                {selectedProduct.description && (
                  <div className="customer-product-description">
                    <p style={{
                      color: '#d4d4d4',
                      fontSize: '0.88rem',
                      lineHeight: '1.6',
                      margin: 0,
                      whiteSpace: 'pre-wrap',
                      wordBreak: 'break-word',
                      overflowWrap: 'anywhere'
                    }}>
                      {selectedProduct.description}
                    </p>
                  </div>
                )}

                {selectedProduct.price_type === 'grosir' && (
                  <div
                    style={{
                      backgroundColor: 'rgba(255, 255, 255, 0.06)',
                      border: '1px solid rgba(255, 255, 255, 0.25)',
                      borderRadius: '14px',
                      padding: '12px 14px',
                      fontSize: '0.82rem',
                      marginBottom: '16px'
                    }}
                  >
                    <div className="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-1" style={{ minWidth: 0 }}>
                      <strong style={{ color: '#ffffff', minWidth: 0, overflowWrap: 'anywhere' }}>📦 Promo Grosir</strong>

                      {orderQty >= selectedProduct.grosir_min_qty ? (
                        <span
                          style={{
                            backgroundColor: '#ffffff',
                            color: '#0a0a0a',
                            fontSize: '0.7rem',
                            fontWeight: '700',
                            padding: '2px 8px',
                            borderRadius: '6px'
                          }}
                        >
                          Harga Grosir Aktif
                        </span>
                      ) : (
                        <span style={{ color: '#a3a3a3', fontSize: '0.72rem' }}>
                          Kurang {selectedProduct.grosir_min_qty - orderQty} pcs
                        </span>
                      )}
                    </div>

                    <div style={{ color: '#d4d4d4', minWidth: 0, overflowWrap: 'anywhere', wordBreak: 'break-word', lineHeight: 1.5 }}>
                      Beli min {selectedProduct.grosir_min_qty} pcs:{' '}
                      <strong style={{ color: '#ffffff', overflowWrap: 'anywhere' }}>
                        Rp {parseInt(selectedProduct.grosir_price_per_unit, 10).toLocaleString('id-ID')}
                      </strong>/pcs
                    </div>

                    <div style={{ color: '#a3a3a3', fontSize: '0.75rem', minWidth: 0, overflowWrap: 'anywhere', wordBreak: 'break-word', lineHeight: 1.5 }}>
                      Harga Satuan Normal: Rp {parseInt(selectedProduct.base_price, 10).toLocaleString('id-ID')}/pcs
                    </div>
                  </div>
                )}

                {productVariants.filter(v => v.product_id === selectedProduct.id).length > 0 && (() => {
                  const modalVariants = productVariants.filter(v => v.product_id === selectedProduct.id);
                  const groups = groupVariantsForSelection(modalVariants).map(group => ({
                    ...group,
                    badge: group.singleOnly ? 'Pilih 1' : 'Bisa pilih > 1'
                  }));

                  return (
                    <div className="mb-3 d-flex flex-column gap-3">
                      {groups.map(group => (
                        <div key={group.key}>
                          <div className="d-flex justify-content-between align-items-center gap-2 mb-2">
                            <label style={{ color: '#d4d4d4', fontWeight: '600', fontSize: '0.85rem', margin: 0 }}>
                              {group.title}:
                            </label>
                            <span
                              style={{
                                fontSize: '0.7rem',
                                color: '#d4d4d4',
                                backgroundColor: 'rgba(255, 255, 255, 0.08)',
                                border: '1px solid rgba(255, 255, 255, 0.2)',
                                borderRadius: '999px',
                                padding: '2px 9px',
                                fontWeight: '600'
                              }}
                            >
                              {group.badge}
                            </span>
                          </div>

                          <div className="d-flex flex-column gap-2">
                            {group.items.map(v => {
                              const isSelected = selectedVariants.some(sv => String(sv.id) === String(v.id));
                              return (
                                <button
                                  key={v.id}
                                  type="button"
                                  onClick={() => handleVariantToggle(v)}
                                  aria-pressed={isSelected}
                                  style={{
                                    display: 'grid',
                                    gridTemplateColumns: 'minmax(0, 1fr) minmax(88px, 38%)',
                                    alignItems: 'center',
                                    gap: '10px',
                                    width: '100%',
                                    minWidth: 0,
                                    maxWidth: '100%',
                                    minHeight: '48px',
                                    padding: '11px 13px',
                                    backgroundColor: isSelected ? 'rgba(255, 255, 255, 0.13)' : '#111111',
                                    border: isSelected ? '1.5px solid #ffffff' : '1px solid rgba(255, 255, 255, 0.18)',
                                    borderRadius: '12px',
                                    boxSizing: 'border-box',
                                    overflow: 'hidden',
                                    textAlign: 'left',
                                    cursor: 'pointer',
                                    transition: 'all 0.15s ease'
                                  }}
                                >
                                  <span style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, maxWidth: '100%' }}>
                                    <span
                                      aria-hidden="true"
                                      style={{
                                        flex: '0 0 18px',
                                        width: '18px',
                                        height: '18px',
                                        borderRadius: group.singleOnly ? '50%' : '5px',
                                        border: isSelected ? '2px solid #ffffff' : '1.5px solid rgba(255, 255, 255, 0.45)',
                                        backgroundColor: isSelected ? '#ffffff' : '#141414',
                                        color: '#0a0a0a',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        boxSizing: 'border-box'
                                      }}
                                    >
                                      {isSelected && (
                                        group.singleOnly
                                          ? <span style={{ width: '7px', height: '7px', borderRadius: '50%', backgroundColor: '#0a0a0a' }} />
                                          : <Check size={12} strokeWidth={3} />
                                      )}
                                    </span>

                                    <span
                                      style={{ color: '#f5f5f5', fontSize: '0.86rem', fontWeight: isSelected ? 600 : 400, display: 'block', minWidth: 0, maxWidth: '100%', whiteSpace: 'normal', overflowWrap: 'anywhere', wordBreak: 'break-word', lineHeight: 1.45 }}
                                    >
                                      {v.name}
                                    </span>
                                  </span>

                                  <span style={{ color: '#e5e5e5', fontSize: '0.82rem', fontWeight: '700', minWidth: 0, maxWidth: '100%', textAlign: 'right', whiteSpace: 'normal', overflowWrap: 'anywhere', wordBreak: 'break-word', lineHeight: 1.4 }}>
                                    +Rp {parseInt(v.extra_price, 10).toLocaleString('id-ID')}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })()}

                <div className="mb-3">
                  <label style={{ color: '#d4d4d4', fontWeight: '600', fontSize: '0.85rem', marginBottom: '6px', display: 'block' }}>
                    Catatan Khusus
                  </label>

                  <input
                    type="text"
                    className="form-control"
                    placeholder="Contoh: Jangan terlalu manis, tanpa es batu"
                    value={orderNotes}
                    onChange={e => setOrderNotes(e.target.value)}
                    style={{
                      backgroundColor: '#111111',
                      border: '1px solid rgba(255, 255, 255, 0.25)',
                      color: '#ffffff',
                      fontSize: '0.88rem',
                      borderRadius: '12px',
                      padding: '12px 14px'
                    }}
                  />
                </div>

                <div className="d-flex align-items-center justify-content-center gap-4 my-3">
                  <button
                    type="button"
                    className="border-0 rounded-circle d-flex align-items-center justify-content-center"
                    onClick={() => setOrderQty(Math.max(1, orderQty - 1))}
                    style={{
                      width: 42,
                      height: 42,
                      backgroundColor: '#1a1a1a',
                      border: '1px solid rgba(255, 255, 255, 0.35)',
                      color: '#ffffff',
                      fontSize: '1.25rem',
                      fontWeight: '600',
                      cursor: 'pointer',
                      transition: 'all 0.2s ease'
                    }}
                  >
                    -
                  </button>

                  <span style={{ fontSize: '1.45rem', fontWeight: '700', color: '#ffffff', fontFamily: "Georgia, 'Times New Roman', serif" }}>
                    {orderQty}
                  </span>

                  <button
                    type="button"
                    className="border-0 rounded-circle d-flex align-items-center justify-content-center"
                    onClick={() => setOrderQty(orderQty + 1)}
                    style={{
                      width: 42,
                      height: 42,
                      backgroundColor: '#1a1a1a',
                      border: '1px solid rgba(255, 255, 255, 0.35)',
                      color: '#ffffff',
                      fontSize: '1.25rem',
                      fontWeight: '600',
                      cursor: 'pointer',
                      transition: 'all 0.2s ease'
                    }}
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="modal-footer customer-product-modal-footer border-0 p-4 pt-2">
                <button
                  type="button"
                  className="w-100 border-0 fw-bold py-3 transition-all"
                  style={{
                    background: 'linear-gradient(90deg, #e5e5e5 0%, #ffffff 50%, #d4d4d4 100%)',
                    color: '#0a0a0a',
                    borderRadius: '999px',
                    fontSize: '1rem',
                    fontWeight: '700',
                    cursor: 'pointer',
                    boxShadow: '0 8px 24px rgba(255, 255, 255, 0.18)'
                  }}
                  onClick={addToCart}
                >
                  Tambah ke Pesanan • Rp {((getProductUnitPrice(selectedProduct, orderQty) + selectedVariants.reduce((t, v) => t + parseFloat(v.extra_price), 0)) * orderQty).toLocaleString('id-ID')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}


      {showDiningModal && (
        <div
          className="modal show d-block dining-modal-overlay"
          role="presentation"
          style={{
            backgroundColor: 'rgba(0,0,0,0.82)',
            zIndex: 1060,
            backdropFilter: 'blur(9px)',
            overflowY: 'auto'
          }}
        >
          <div
            className="modal-dialog modal-dialog-centered dining-modal-dialog"
            style={{ maxWidth: '490px', minHeight: '100%', display: 'flex', alignItems: 'center' }}
          >
            <div
              className="modal-content dining-modal-content border-0 shadow-lg mx-3 position-relative"
              style={{
                background: 'radial-gradient(ellipse at top, rgba(255, 255, 255, 0.06), transparent 48%), #141414',
                border: '1px solid rgba(255, 255, 255, 0.3)',
                borderRadius: '22px',
                overflow: 'hidden',
                color: '#f5f5f5',
                boxShadow: '0 22px 70px rgba(0,0,0,0.65), 0 0 30px rgba(255, 255, 255, 0.05)'
              }}
            >
              <button
                type="button"
                className="btn-close btn-close-white position-absolute top-0 end-0 m-3"
                onClick={() => setShowDiningModal(false)}
                aria-label="Tutup"
                style={{ zIndex: 10, cursor: 'pointer' }}
              />

              <div className="modal-body dining-modal-body">

                <div className="dining-modal-brand-icon">
                  <img src="/images/bilion-coffee-logo.png" alt="Logo Billion Coffee" />
                </div>

                <div className="dining-title-divider">
                  <span />
                  <span className="dining-divider-dot" />
                  <span />
                </div>

                <p className="dining-modal-subtitle">
                  Silakan pilih metode pelayanan untuk pesanan Anda
                </p>

                <div className="dining-choice-list">
                  <button
                    type="button"
                    className={`dining-choice-card ${diningMethod === 'dine-in' ? 'selected' : ''}`}
                    onClick={() => handleSelectDiningMethod('dine-in')}
                    aria-pressed={diningMethod === 'dine-in'}
                  >
                    <span className="dining-choice-check">
                      {diningMethod === 'dine-in' && <Check size={13} strokeWidth={3} />}
                    </span>

                    <span className="dining-choice-icon">
                      <Utensils size={26} strokeWidth={1.7} />
                    </span>

                    <span className="dining-choice-title">
                      Makan di Sini
                    </span>

                    <span className="dining-choice-description">
                      {tableNumber !== '0' ? `Disajikan langsung di Meja ${tableNumber}` : 'Disajikan langsung di meja Anda'}
                    </span>

                    <span className="dining-choice-accent" />
                  </button>

                  <button
                    type="button"
                    className={`dining-choice-card ${diningMethod === 'takeaway' ? 'selected' : ''}`}
                    onClick={() => handleSelectDiningMethod('takeaway')}
                    aria-pressed={diningMethod === 'takeaway'}
                  >
                    <span className="dining-choice-check">
                      {diningMethod === 'takeaway' && <Check size={13} strokeWidth={3} />}
                    </span>

                    <span className="dining-choice-icon">
                      <ShoppingBag size={26} strokeWidth={1.7} />
                    </span>

                    <span className="dining-choice-title">
                      Bawa Pulang
                    </span>

                    <span className="dining-choice-description">
                      Dibungkus untuk dibawa pulang
                    </span>

                    <span className="dining-choice-accent" />
                  </button>
                </div>


                <button
                  type="button"
                  className="dining-about-trigger"
                  onClick={() => {
                    const query = searchParams.toString();
                    navigate(query ? `/customer/about?${query}` : '/customer/about');
                  }}
                  aria-label="Buka informasi tentang tim Billion Coffee"
                >
                  <span className="dining-about-trigger-icon">
                    <Info size={20} strokeWidth={1.8} />
                  </span>

                  <span className="dining-about-trigger-content">
                    <span className="dining-about-trigger-title">
                      Tentang Kami
                    </span>
                  </span>

                  <span className="dining-about-trigger-arrow" aria-hidden="true">
                    →
                  </span>
                </button>

                <p className="dining-modal-footer">
                  Pilihan ini dapat diubah kembali melalui menu pesanan.
                </p>
              </div>
            </div>
          </div>

          <style>{diningStylesCSS}</style>
        </div>
      )}


      {showAboutModal && (
        <div
          className="about-modal-overlay"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setShowAboutModal(false);
          }}
        >
          <div
            className="about-modal-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="aboutModalTitle"
          >
            <header className="about-modal-header">
              <div className="about-modal-header-title">
                <span className="about-modal-header-icon">
                  <img src="/images/bilion-coffee-logo.png" alt="Logo Billion Coffee" />
                </span>

                <div>
                  <h5 id="aboutModalTitle">Tentang Kami</h5>
                  <p>Informasi sistem dan tim pengembang</p>
                </div>
              </div>

              <button
                type="button"
                className="about-modal-close"
                onClick={() => setShowAboutModal(false)}
                aria-label="Tutup Tentang Kami"
              >
                <X size={20} />
              </button>
            </header>

            <div className="about-modal-body">


              <section className="about-identity-card">
                <div className="about-logo-row">
                  <img
                    src="/images/logo-umy.png"
                    alt="Logo Universitas Muhammadiyah Yogyakarta"
                    className="about-umy-logo"
                  />

                  <span className="about-logo-separator" />

                  <img
                    src="/images/logo-ti-umy.png"
                    alt="Logo Teknologi Informasi UMY"
                    className="about-ti-logo"
                  />
                </div>

                <span className="about-project-badge">CAPSTONE PROJECT</span>

                <h2>Billion Coffee</h2>

                <p>
                  Kami merupakan tim pengembang yang merancang dan mengembangkan
                  sistem informasi Billion Coffee sebagai bagian dari Capstone Project.
                  Melalui pengembangan sistem ini, kami berupaya menghadirkan solusi
                  digital yang mendukung proses pemesanan mandiri serta pengelolaan
                  inventaris coffee berbasis web.
                </p>
              </section>


              <section className="about-team-section">
                <div className="about-section-heading">
                  <span>OUR TEAM</span>
                  <h4>Tim Pengembang</h4>
                  <p>Bersama membangun inovasi melalui kolaborasi dan teknologi.</p>
                </div>

                <div className="about-team-photo-card">
                  <img
                    src="/images/team-kami.jpg"
                    alt="Foto bersama Tim Pengembang Billion Coffee"
                  />
                </div>

                <div className="about-team-member-grid">
                  {aboutTeamMembers.map((member) => (
                    <article className="about-team-member-card" key={member.id}>
                      <div
                        className="about-team-member-avatar"
                        role="img"
                        aria-label={`Foto ${member.name}`}
                        style={{
                          backgroundImage: "url('/images/team-kami.jpg')",
                          backgroundSize: '500% auto',
                          backgroundPosition: `${member.photoPosition} 28%`
                        }}
                      />

                      <div className="about-team-member-info">
                        <span className="about-team-member-role">{member.role}</span>
                        <a
                          className="about-team-member-name"
                          href={member.portfolioUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={`Buka portfolio ${member.name}`}
                        >
                          {member.name}
                          <ArrowUpRight size={14} strokeWidth={2} />
                        </a>
                        <a
                          className="about-team-member-portfolio"
                          href={member.portfolioUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Lihat Portfolio {member.portfolioLabel}
                          <ArrowUpRight size={13} />
                        </a>
                      </div>
                    </article>
                  ))}
                </div>
              </section>


              <section className="about-contact-card">
                <div className="about-contact-icon">
                  <Mail size={21} />
                </div>

                <h5>Hubungi Tim Kami</h5>

                <div className="about-gold-divider" />

                <a href="mailto:sarimicapstone@gmail.com">
                  sarimicapstone@gmail.com
                </a>
              </section>


              <section className="about-thanks-card">
                <div className="about-thanks-icon">
                  <HeartHandshake size={34} strokeWidth={1.6} />
                </div>

                <h4>Ucapan Terima Kasih</h4>

                <p>
                  Segala puji dan syukur kami panjatkan ke hadirat Allah SWT atas
                  rahmat, karunia, kesehatan, dan kemudahan yang telah diberikan
                  sehingga kami dapat menyelesaikan proses pengembangan sistem
                  Billion Coffee ini.
                </p>

                <p>
                  Kami mengucapkan terima kasih kepada orang tua dan keluarga
                  atas doa, kasih sayang, serta dukungan yang tidak pernah
                  berhenti diberikan selama proses pengerjaan proyek ini.
                </p>

                <p>
                  Terima kasih juga kepada teman-teman dan seluruh pihak yang
                  telah memberikan bantuan, semangat, masukan, serta dukungan,
                  baik secara langsung maupun tidak langsung, sehingga proyek
                  ini dapat terselesaikan.
                </p>

                <p>
                  Setiap proses dan tantangan yang kami lalui menjadi pengalaman
                  serta pembelajaran berharga bagi kami. Semoga sistem yang
                  dikembangkan dapat memberikan manfaat dan menjadi langkah
                  kecil dalam mendukung digitalisasi layanan Billion Coffee.
                </p>

                <div className="about-thanks-divider" />

                <h6>With Gratitude,</h6>
                <span>Tim Pengembang Billion Coffee</span>
              </section>

              <footer className="about-modal-footer">
                <p>Billion Coffee · Capstone Project</p>
                <span>Teknologi Informasi · Universitas Muhammadiyah Yogyakarta</span>
              </footer>

            </div>
          </div>

          <style>{`
            
            .about-modal-overlay {
              position: fixed;
              inset: 0;
              z-index: 1080;
              display: flex;
              align-items: center;
              justify-content: center;
              padding: 26px 18px;
              overflow-y: auto;
              background: rgba(0, 0, 0, 0.72);
              backdrop-filter: blur(8px);
              -webkit-backdrop-filter: blur(8px);
            }

            
            .about-modal-dialog {
              display: flex;
              flex-direction: column;
              width: 100%;
              max-width: 680px;
              max-height: 84vh;
              max-height: 84dvh;
              min-height: 0;
              margin: auto;
              overflow: hidden;
              background: #0a0a0a;
              border: 1px solid rgba(255, 255, 255, 0.3);
              border-radius: 22px;
              box-shadow: 0 28px 90px rgba(0,0,0,0.8), 0 0 35px rgba(255, 255, 255, 0.05);
              animation: aboutModalEnter 0.24s ease-out;
            }

            @keyframes aboutModalEnter {
              from {
                opacity: 0;
                transform: translateY(10px) scale(0.985);
              }
              to {
                opacity: 1;
                transform: translateY(0) scale(1);
              }
            }

            .about-modal-header {
              position: relative;
              z-index: 2;
              flex-shrink: 0;
              display: flex;
              align-items: center;
              justify-content: space-between;
              gap: 12px;
              padding: 15px 19px;
              background: #141414;
              border-bottom: 1px solid #262626;
            }

            .about-modal-header-title {
              display: flex;
              align-items: center;
              gap: 11px;
              min-width: 0;
            }

            .about-modal-header-icon {
              width: 138px;
              height: 52px;
              flex: 0 0 auto;
              display: flex;
              align-items: center;
              justify-content: center;
              border: 0;
              border-radius: 0;
              background: transparent;
              box-shadow: none;
              overflow: visible;
            }

            .about-modal-header-icon img {
              width: 100%;
              height: auto;
              max-height: 52px;
              display: block;
              object-fit: contain;
              background: transparent;
              border: 0;
              border-radius: 0;
              box-shadow: none;
              mix-blend-mode: normal;
            }

            .about-modal-header h5 {
              margin: 0 0 3px;
              color: #ffffff;
              font-size: 15px;
              font-weight: 700;
            }

            .about-modal-header p {
              margin: 0;
              color: #a3a3a3;
              font-size: 10.5px;
            }

            .about-modal-close {
              width: 36px;
              height: 36px;
              flex-shrink: 0;
              display: flex;
              align-items: center;
              justify-content: center;
              color: #d4d4d4;
              background: #1f1f1f;
              border: 1px solid #333333;
              border-radius: 10px;
              cursor: pointer;
              transition: background 0.2s ease, color 0.2s ease;
            }

            .about-modal-close:hover {
              color: #ffffff;
              background: #333333;
            }

            .about-modal-body {
              min-height: 0;
              overflow-y: auto;
              overscroll-behavior: contain;
              padding: 20px;
              scrollbar-width: thin;
              scrollbar-color: #525252 #141414;
            }

            .about-identity-card,
            .about-contact-card,
            .about-thanks-card {
              background: #141414;
              border: 1px solid #262626;
              border-radius: 16px;
            }

            .about-identity-card {
              padding: 25px 22px;
              text-align: center;
              margin-bottom: 22px;
            }

            .about-logo-row {
              display: flex;
              align-items: center;
              justify-content: center;
              flex-wrap: wrap;
              gap: 23px;
              margin-bottom: 20px;
            }

            .about-umy-logo {
              width: 82px;
              height: 82px;
              object-fit: contain;
            }

            .about-ti-logo {
              width: 94px;
              height: 94px;
              object-fit: contain;
            }

            .about-logo-separator {
              width: 1px;
              height: 62px;
              background: #333333;
            }

            .about-project-badge {
              display: inline-block;
              padding: 5px 12px;
              margin-bottom: 12px;
              color: #ffffff;
              background: rgba(255, 255, 255, 0.08);
              border: 1px solid rgba(255, 255, 255, 0.28);
              border-radius: 20px;
              font-size: 10px;
              font-weight: 700;
              letter-spacing: 1px;
            }

            .about-identity-card h2 {
              margin: 0 0 10px;
              color: #ffffff;
              font-size: 25px;
              font-weight: 700;
            }

            .about-identity-card p {
              max-width: 570px;
              margin: 0 auto;
              color: #a3a3a3;
              font-size: 12px;
              line-height: 1.85;
            }

            .about-team-section {
              margin-bottom: 22px;
            }

            .about-section-heading {
              margin-bottom: 13px;
              text-align: center;
            }

            .about-section-heading > span {
              color: #d4d4d4;
              font-size: 10px;
              font-weight: 700;
              letter-spacing: 1.5px;
            }

            .about-section-heading h4 {
              margin: 5px 0 6px;
              color: #ffffff;
              font-size: 19px;
              font-weight: 700;
            }

            .about-section-heading p {
              margin: 0;
              color: #a3a3a3;
              font-size: 11.5px;
            }

            .about-team-photo-card {
              padding: 9px;
              overflow: hidden;
              background: #141414;
              border: 1px solid #262626;
              border-radius: 16px;
            }

            .about-team-photo-card img {
              display: block;
              width: 100%;
              max-height: 360px;
              min-height: 170px;
              object-fit: cover;
              object-position: center;
              border-radius: 10px;
            }

            .about-team-member-grid {
              display: grid;
              grid-template-columns: repeat(2, minmax(0, 1fr));
              gap: 11px;
              margin-top: 13px;
            }

            .about-team-member-card {
              min-width: 0;
              display: flex;
              align-items: center;
              gap: 11px;
              padding: 12px;
              background: linear-gradient(145deg, #1a1a1a, #121212);
              border: 1px solid #2e2e2e;
              border-radius: 12px;
              transition: border-color 0.2s ease, background 0.2s ease, transform 0.2s ease;
            }

            .about-team-member-card:hover {
              background: linear-gradient(145deg, #242424, #171717);
              border-color: rgba(255, 255, 255, 0.55);
              transform: translateY(-2px);
            }

            .about-team-member-avatar {
              width: 66px;
              height: 66px;
              flex: 0 0 66px;
              overflow: hidden;
              background-color: #262626;
              background-repeat: no-repeat;
              border: 2px solid rgba(255, 255, 255, 0.55);
              border-radius: 50%;
              box-shadow: 0 3px 12px rgba(0,0,0,0.35);
            }

            .about-team-member-info {
              min-width: 0;
              flex: 1;
              display: flex;
              flex-direction: column;
              align-items: flex-start;
              gap: 5px;
            }

            .about-team-member-role {
              color: #b3b3b3;
              font-size: 9px;
              font-weight: 700;
              letter-spacing: 0.7px;
              text-transform: uppercase;
            }

            .about-team-member-name {
              display: inline-flex;
              align-items: flex-start;
              gap: 4px;
              max-width: 100%;
              color: #f5f5f5;
              font-size: 10.5px;
              font-weight: 800;
              line-height: 1.45;
              text-decoration: none;
              overflow-wrap: anywhere;
              transition: color 0.2s ease;
            }

            .about-team-member-name:hover {
              color: #ffffff;
            }

            .about-team-member-name svg {
              flex: 0 0 14px;
              margin-top: 1px;
              color: #d4d4d4;
            }

            .about-team-member-portfolio {
              display: inline-flex;
              align-items: center;
              gap: 5px;
              margin-top: 2px;
              color: #e5e5e5;
              font-size: 9px;
              font-weight: 700;
              text-decoration: none;
            }

            .about-team-member-portfolio:hover {
              color: #ffffff;
              text-decoration: underline;
            }

            .about-contact-card {
              padding: 23px 18px;
              margin-bottom: 22px;
              text-align: center;
            }

            .about-contact-icon {
              width: 43px;
              height: 43px;
              display: flex;
              align-items: center;
              justify-content: center;
              margin: 0 auto 12px;
              color: #ffffff;
              background: rgba(255, 255, 255, 0.08);
              border: 1px solid rgba(255, 255, 255, 0.25);
              border-radius: 13px;
            }

            .about-contact-card h5 {
              margin: 0 0 12px;
              color: #ffffff;
              font-size: 17px;
              font-weight: 700;
            }

            .about-gold-divider {
              width: 65px;
              height: 2px;
              margin: 0 auto 13px;
              border-radius: 2px;
              background: linear-gradient(90deg, #525252, #ffffff, #525252);
            }

            .about-contact-card a {
              color: #d4d4d4;
              font-size: 12.5px;
              font-weight: 500;
              text-decoration: none;
              overflow-wrap: anywhere;
            }

            .about-contact-card a:hover {
              color: #ffffff;
            }

            .about-thanks-card {
              padding: 28px 25px;
              border-color: #2e2e2e;
              text-align: center;
              box-shadow: 0 8px 25px rgba(0,0,0,0.25);
            }

            .about-thanks-icon {
              width: 62px;
              height: 62px;
              display: flex;
              align-items: center;
              justify-content: center;
              margin: 0 auto 17px;
              color: #ffffff;
              background: rgba(255, 255, 255, 0.08);
              border: 1px solid rgba(255, 255, 255, 0.25);
              border-radius: 50%;
            }

            .about-thanks-card h4 {
              margin: 0 0 17px;
              color: #ffffff;
              font-size: 20px;
              font-weight: 700;
            }

            .about-thanks-card p {
              margin: 0 0 12px;
              color: #d4d4d4;
              font-size: 12px;
              line-height: 1.85;
            }

            .about-thanks-divider {
              width: 55px;
              height: 2px;
              margin: 22px auto 13px;
              background: linear-gradient(90deg, #525252, #ffffff, #525252);
            }

            .about-thanks-card h6 {
              margin: 0 0 5px;
              color: #ffffff;
              font-size: 13px;
              font-weight: 700;
            }

            .about-thanks-card > span {
              color: #d4d4d4;
              font-size: 12px;
              font-weight: 600;
            }

            .about-modal-footer {
              padding: 17px 0 2px;
              text-align: center;
            }

            .about-modal-footer p {
              margin: 0 0 4px;
              color: #737373;
              font-size: 10px;
            }

            .about-modal-footer span {
              color: #525252;
              font-size: 9px;
            }

            @media (max-width: 520px) {
              .about-modal-overlay {
                align-items: center;
                padding: 24px 17px;
              }

              .about-modal-dialog {
                width: 100%;
                max-height: 80vh;
                max-height: 80dvh;
                border-radius: 19px;
              }

              .about-modal-body {
                padding: 13px;
              }

              .about-identity-card {
                padding: 20px 14px;
              }

              .about-umy-logo {
                width: 68px;
                height: 68px;
              }

              .about-ti-logo {
                width: 78px;
                height: 78px;
              }

              .about-logo-row {
                gap: 15px;
              }

              .about-thanks-card {
                padding: 24px 17px;
              }

              .about-team-photo-card img {
                min-height: 150px;
                max-height: 260px;
              }

              .about-team-member-grid {
                grid-template-columns: 1fr;
                gap: 9px;
              }

              .about-team-member-card {
                padding: 11px;
              }

              .about-team-member-avatar {
                width: 60px;
                height: 60px;
                flex-basis: 60px;
              }
            }
          `}</style>
        </div>
      )}


      {showHistoryModal && (
        <div
          className="modal show d-block"
          style={{
            backgroundColor: 'rgba(0,0,0,0.75)',
            zIndex: 1050,
            backdropFilter: 'blur(6px)'
          }}
        >
          <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable" style={{ maxWidth: '440px' }}>
            <div
              className="modal-content border-0 shadow-lg"
              style={{
                backgroundColor: '#141414',
                border: '1px solid #2e2e2e',
                borderRadius: '20px',
                color: '#f5f5f5'
              }}
            >
              <div className="modal-header border-0 pb-0 pt-4 px-4 d-flex justify-content-between align-items-center">
                <h5 className="modal-title fw-bold" style={{ color: '#ffffff', fontSize: '1.2rem' }}>
                  Riwayat Pesanan
                </h5>

                <button
                  type="button"
                  className="btn-close btn-close-white"
                  onClick={() => setShowHistoryModal(false)}
                />
              </div>

              <div className="modal-body p-4">
                {orderHistory.length > 0 ? (
                  <div className="d-flex flex-column gap-3">
                    {orderHistory.slice().reverse().map((item) => (
                      <div
                        key={item.orderId}
                        className="p-3 transition-all"
                        style={{
                          backgroundColor: '#1a1a1a',
                          border: '1px solid #2e2e2e',
                          borderRadius: '12px',
                          cursor: 'pointer'
                        }}
                        onClick={() => {
                          setShowHistoryModal(false);
                          navigate('/customer/status', {
                            state: {
                              orderId: item.orderId,
                              customerName: item.customerName,
                              tableNumber: item.tableNumber
                            }
                          });
                        }}
                      >
                        <div className="d-flex justify-content-between align-items-start mb-2">
                          <div>
                            <span
                              style={{
                                backgroundColor: 'rgba(255, 255, 255, 0.14)',
                                color: '#ffffff',
                                fontSize: '0.75rem',
                                fontWeight: '700',
                                padding: '3px 8px',
                                borderRadius: '6px',
                                marginRight: '6px'
                              }}
                            >
                              #{item.orderId}
                            </span>

                            <span
                              style={{
                                backgroundColor: '#262626',
                                color: '#a3a3a3',
                                fontSize: '0.72rem',
                                padding: '3px 8px',
                                borderRadius: '6px'
                              }}
                            >
                              Meja {item.tableNumber}
                            </span>
                          </div>

                          <small style={{ color: '#737373', fontSize: '0.75rem' }}>
                            {new Date(item.date).toLocaleDateString('id-ID', {
                              day: 'numeric',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit'
                            })}
                          </small>
                        </div>

                        <div className="d-flex justify-content-between align-items-center mt-3">
                          <div>
                            <span style={{ color: '#a3a3a3', fontSize: '0.72rem', display: 'block' }}>
                              Total Pembayaran
                            </span>

                            <span style={{ color: '#ffffff', fontWeight: '700', fontSize: '0.95rem' }}>
                              Rp {parseInt(item.totalAmount || 0, 10).toLocaleString('id-ID')}
                            </span>
                          </div>

                          <span
                            style={{
                              backgroundColor: '#262626',
                              color: '#e5e5e5',
                              fontSize: '0.75rem',
                              fontWeight: '600',
                              padding: '5px 12px',
                              borderRadius: '20px',
                              border: '1px solid #3a3a3a'
                            }}
                          >
                            Lacak Status
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-4" style={{ color: '#737373' }}>
                    <div style={{ fontSize: '2.5rem', marginBottom: '8px' }}>📭</div>
                    <p className="mb-0 small">Belum ada riwayat pesanan dari perangkat ini.</p>
                  </div>
                )}
              </div>

              <div className="modal-footer border-0 p-4 pt-0">
                <button
                  className="w-100 border-0 fw-bold py-2"
                  style={{
                    backgroundColor: '#262626',
                    color: '#e5e5e5',
                    borderRadius: '10px',
                    fontSize: '0.88rem',
                    cursor: 'pointer'
                  }}
                  onClick={() => setShowHistoryModal(false)}
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <style>{`
        .customer-menu-content {
          min-width: 0;
          max-width: 100%;
          overflow-x: clip;
        }

        .customer-menu-category-section {
          margin: 0 0 26px;
          min-width: 0;
        }

        .customer-menu-category-heading {
          display: flex;
          align-items: center;
          gap: 12px;
          margin: 4px 0 14px;
          color: #ffffff;
          font-family: Georgia, 'Times New Roman', serif;
          font-size: 1.05rem;
          font-weight: 700;
          letter-spacing: 0.2px;
          text-transform: capitalize;
        }

        .customer-menu-category-line {
          height: 1px;
          flex: 1;
          min-width: 12px;
          background: linear-gradient(90deg, rgba(255, 255, 255, 0.4), transparent);
        }

        .customer-menu-empty-category {
          width: 100%;
          min-width: 0;
          padding: 18px 16px;
          border: 1px dashed rgba(255, 255, 255, 0.22);
          border-radius: 14px;
          background: rgba(20, 20, 20, 0.72);
          color: #a3a3a3;
          font-size: 0.86rem;
          line-height: 1.5;
          text-align: center;
          overflow-wrap: anywhere;
        }


        .customer-service-meta {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 9px;
          min-width: 0;
        }

        .customer-table-badge {
          min-height: 32px;
          padding: 6px 11px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          border: 1px solid #333333;
          border-radius: 8px;
          background: #1a1a1a;
          color: #d4d4d4;
          font-size: 0.74rem;
          font-weight: 600;
          line-height: 1.2;
          white-space: nowrap;
          flex: 0 0 auto;
        }

        .customer-service-separator {
          width: 1px;
          height: 24px;
          margin: 0 2px;
          flex: 0 0 1px;
          background: linear-gradient(180deg, transparent, rgba(255, 255, 255, 0.5), transparent);
        }

        .customer-dining-method-button {
          min-height: 36px;
          max-width: 100%;
          padding: 7px 11px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          border: 1px solid #ffffff;
          border-radius: 10px;
          background: linear-gradient(135deg, #ffffff 0%, #e5e5e5 100%);
          color: #0a0a0a;
          font-size: 0.76rem;
          font-weight: 800;
          line-height: 1.2;
          cursor: pointer;
          box-shadow: 0 3px 10px rgba(255, 255, 255, 0.14);
          transition: background 0.18s ease, box-shadow 0.18s ease, transform 0.18s ease;
        }

        .customer-dining-method-button:hover {
          background: linear-gradient(135deg, #ffffff 0%, #f5f5f5 100%);
          box-shadow: 0 5px 14px rgba(255, 255, 255, 0.22);
          transform: translateY(-1px);
        }

        .customer-dining-method-button:focus-visible {
          outline: 3px solid rgba(255, 255, 255, 0.45);
          outline-offset: 3px;
        }

        .customer-dining-method-button:active {
          transform: translateY(0);
          box-shadow: 0 2px 6px rgba(255, 255, 255, 0.14);
        }

        .customer-dining-method-label {
          white-space: nowrap;
        }

        @media (max-width: 360px) {
          .customer-service-meta {
            gap: 7px;
          }

          .customer-dining-method-button {
            padding: 7px 9px;
            gap: 5px;
            font-size: 0.72rem;
          }

        }

        .status-top-divider {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
          width: 100%;
          margin: 4px auto 16px;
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

        .customer-product-modal-dialog {
          display: flex;
          flex-direction: column;
          min-height: 0;
        }

        .customer-product-modal-content {
          display: flex;
          flex-direction: column;
          height: auto;
          min-height: 0;
        }

        .customer-product-modal-header {
          flex: 0 0 auto;
          gap: 12px;
        }

        .customer-product-modal-title {
          max-height: none;
          overflow: visible;
          line-height: 1.35;
          white-space: normal;
          overflow-wrap: anywhere;
          word-break: break-word;
        }

        .customer-product-modal-body {
          flex: 0 0 auto;
          min-height: 0;
          overflow: visible;
        }

        .customer-product-description {
          display: block;
          max-height: none;
          margin: 0 0 16px;
          padding: 9px 11px;
          overflow: visible;
          border: 1px solid rgba(255, 255, 255, 0.16);
          border-radius: 11px;
          background: rgba(10, 10, 10, 0.55);
          overflow-wrap: anywhere;
          word-break: break-word;
        }

        .customer-product-modal-footer {
          flex: 0 0 auto;
          position: relative;
          z-index: 2;
          margin-top: 0;
          background: #141414;
          padding-bottom: max(1rem, env(safe-area-inset-bottom));
        }

        .billion-customer-menu-page .form-control:focus {
          border-color: #ffffff;
          box-shadow: 0 0 0 0.2rem rgba(255, 255, 255, 0.18);
        }

        .billion-customer-menu-page .form-control::placeholder {
          color: #737373;
        }

        .billion-customer-menu-page .form-check-input:checked {
          background-color: #ffffff !important;
          border-color: #ffffff !important;
          background-image: url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20'%3e%3cpath fill='none' stroke='%230a0a0a' stroke-linecap='round' stroke-linejoin='round' stroke-width='3' d='m6 10 3 3 6-6'/%3e%3c/svg%3e");
        }

        .billion-customer-menu-page .form-check-input:focus {
          border-color: #ffffff;
          box-shadow: 0 0 0 0.2rem rgba(255, 255, 255, 0.2);
        }

        @media (max-width: 480px) {
          .customer-product-modal-dialog {
            width: calc(100% - 16px) !important;
          }

          .customer-product-modal-header {
            padding: 16px 18px 0 !important;
          }

          .customer-product-modal-body {
            padding: 12px 18px 8px !important;
          }

          .customer-product-modal-footer {
            padding: 10px 18px max(14px, env(safe-area-inset-bottom)) !important;
          }

          .customer-product-detail-image {
            height: 138px !important;
          }
        }
      `}</style>

    </div>
  );
};

export default Menu;
