import React, { useState, useEffect, useCallback } from 'react';
import api, { API_IMAGE_URL } from '../../utils/api';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { notifySuccess, notifyError } from '../../utils/notify';
import { ArrowLeft, Plus, Trash2, AlertCircle, Eye, X, Upload } from 'lucide-react';
import DarkSelect from '../../components/DarkSelect';

const cleanNumericValue = (val) => {
  if (val === undefined || val === null || val === '') return '';
  const value = String(val).trim().replace(/,/g, '.');
  if (!/^\d+(?:\.\d+)?$/.test(value)) return '';
  const [wholePart, decimalPart = ''] = value.split('.');
  const normalizedWhole = wholePart.replace(/^0+(?=\d)/, '');
  const normalizedDecimal = decimalPart.replace(/0+$/, '');
  return normalizedDecimal ? `${normalizedWhole}.${normalizedDecimal}` : normalizedWhole;
};

const DeleteIconButton = ({ onClick, label, disabled = false }) => (
  <button
    type="button"
    className="product-delete-icon-button"
    onClick={onClick}
    disabled={disabled}
    title={`Hapus ${label}`}
    aria-label={`Hapus ${label}`}
  >
    <Trash2 size={16} strokeWidth={2} />
  </button>
);

const ProductForm = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { id } = useParams();

  const [categories, setCategories] = useState([]);
  const [inventories, setInventories] = useState([]);

  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [basePrice, setBasePrice] = useState('');
  const [description, setDescription] = useState('');
  const [image, setImage] = useState(null);
  const [currentImage, setCurrentImage] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [imageMeta, setImageMeta] = useState(null);
  const [priceType, setPriceType] = useState('retail');
  const [grosirPricePerUnit, setGrosirPricePerUnit] = useState('');
  const [grosirMinQty, setGrosirMinQty] = useState('');
  const [saving, setSaving] = useState(false);
  const [isAvailable, setIsAvailable] = useState(true);
  const [variantSelectionMode, setVariantSelectionMode] = useState('multiple');
  const [errors, setErrors] = useState({});

  const [variants, setVariants] = useState([{ name: '', extra_price: '', ingredient_changes: [] }]);
  const [deletedVariantIds, setDeletedVariantIds] = useState([]);
  const [recipes, setRecipes] = useState([{ inventory_id: '', quantity_required: '' }]);

  const fetchCategories = useCallback(async () => {
    try {
      const res = await api.get('/categories?type=menu');
      const menuCategories = Array.isArray(res.data) ? res.data : [];
      setCategories(menuCategories);
    } catch (err) {
      console.error("Gagal ambil kategori menu", err);
    }
  }, []);

  const fetchInventories = useCallback(async () => {
    try {
      const res = await api.get('/inventory');
      setInventories(res.data);
    } catch (err) {
      console.error("Gagal ambil data inventori", err);
    }
  }, []);

  const fetchProductData = useCallback(async () => {
    try {
      const { data: product } = await api.get(`/product/${id}`);
      setName(product.name);
      setCategoryId(product.category_id || '');
      setBasePrice(cleanNumericValue(product.base_price));
      setDescription(product.description || '');
      setCurrentImage(product.image_url);
      if (product.image_url) {
        setPreviewUrl(`${API_IMAGE_URL}/${product.image_url}`);
      }
      setPriceType(product.price_type || 'retail');
      setGrosirPricePerUnit(cleanNumericValue(product.grosir_price_per_unit));
      setGrosirMinQty(cleanNumericValue(product.grosir_min_qty));
      setIsAvailable(product.manual_is_available === true || Number(product.manual_is_available ?? product.is_available) === 1);
      setVariantSelectionMode(String(product.variant_selection_mode || 'multiple').trim().toLowerCase() === 'single' ? 'single' : 'multiple');

      const { data: allVariants } = await api.get('/product-variant');
      const productVariants = allVariants.filter(v => v.product_id === parseInt(id));

      if (productVariants.length > 0) {
        const variantsWithChanges = await Promise.all(productVariants.map(async v => {
          try {
            const { data: changes } = await api.get(`/product-variant/${v.id}/ingredient-changes`);
            return {
              id: v.id,
              name: v.name,
              extra_price: cleanNumericValue(v.extra_price),
              ingredient_changes: (Array.isArray(changes) ? changes : []).map(change => ({
                inventory_id: String(change.inventory_id),
                quantity_adjustment: String(change.quantity_adjustment)
              }))
            };
          } catch (changeError) {
            console.error(`Gagal memuat penyesuaian bahan varian ${v.name}`, changeError);
            return { id: v.id, name: v.name, extra_price: cleanNumericValue(v.extra_price), ingredient_changes: [] };
          }
        }));
        setVariants(variantsWithChanges);
      } else {
        setVariants([{ name: '', extra_price: '', ingredient_changes: [] }]);
      }

      try {
        const { data: recipeData } = await api.get(`/product-recipe/${id}`);
        if (recipeData && recipeData.length > 0) {
          setRecipes(recipeData.map(r => ({
            inventory_id: r.inventory_id,
            quantity_required: cleanNumericValue(r.quantity_required)
          })));
        }
      } catch (rErr) {
        console.error("Gagal ambil resep produk", rErr);
      }
    } catch (err) {
      console.error("Gagal ambil data produk", err);
      notifyError("Gagal memuat data produk");
    }
  }, [id]);

  useEffect(() => {
    fetchCategories();
    fetchInventories();
    if (id) {
      fetchProductData();
    }
  }, [id, fetchCategories, fetchInventories, fetchProductData]);

  const handleVariantChange = (index, field, value) => {
    const newVariants = [...variants];
    const nextValue = field === 'extra_price'
      ? String(value).replace(/[^0-9]/g, '').slice(0, 16)
      : value;
    newVariants[index][field] = nextValue;
    setVariants(newVariants);
    if (errors[`variant_name_${index}`] || errors[`variant_price_${index}`]) {
      setErrors(prev => ({
        ...prev,
        [`variant_name_${index}`]: null,
        [`variant_price_${index}`]: null
      }));
    }
  };

  const addVariantField = () => {
    setVariants([...variants, { name: '', extra_price: '', ingredient_changes: [] }]);
  };

  const handleVariantIngredientChange = (variantIndex, changeIndex, field, value) => {
    setVariants(prev => prev.map((variant, index) => {
      if (index !== variantIndex) return variant;
      const changes = [...(variant.ingredient_changes || [])];
      changes[changeIndex] = { ...changes[changeIndex], [field]: value };
      return { ...variant, ingredient_changes: changes };
    }));
  };

  const addVariantIngredientChange = (variantIndex) => {
    setVariants(prev => prev.map((variant, index) => index === variantIndex
      ? { ...variant, ingredient_changes: [...(variant.ingredient_changes || []), { inventory_id: '', quantity_adjustment: '' }] }
      : variant));
  };

  const removeVariantIngredientChange = (variantIndex, changeIndex) => {
    setVariants(prev => prev.map((variant, index) => index === variantIndex
      ? { ...variant, ingredient_changes: (variant.ingredient_changes || []).filter((_, i) => i !== changeIndex) }
      : variant));
  };

  const removeVariantField = (index) => {
    const variantToRemove = variants[index];
    if (variantToRemove.id) {
      setDeletedVariantIds([...deletedVariantIds, variantToRemove.id]);
    }
    const newVariants = variants.filter((_, i) => i !== index);
    setVariants(newVariants);
  };

  const handleRecipeChange = (index, field, value) => {
    const newRecipes = [...recipes];
    newRecipes[index][field] = value;
    setRecipes(newRecipes);
    if (errors[`recipe_inv_${index}`] || errors[`recipe_qty_${index}`]) {
      setErrors(prev => ({
        ...prev,
        [`recipe_inv_${index}`]: null,
        [`recipe_qty_${index}`]: null
      }));
    }
  };

  const addRecipeField = () => {
    setRecipes([...recipes, { inventory_id: '', quantity_required: '' }]);
  };

  const removeRecipeField = (index) => {
    const newRecipes = recipes.filter((_, i) => i !== index);
    setRecipes(newRecipes);
  };

  const handleImageChange = (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) {
      setImage(file);
      const url = URL.createObjectURL(file);
      setPreviewUrl(url);
      setImageMeta({
        name: file.name,
        size: (file.size / 1024).toFixed(1) + ' KB'
      });
    }
  };

  const handleRemoveImage = () => {
    setImage(null);
    if (currentImage) {
      setPreviewUrl(`${API_IMAGE_URL}/${currentImage}`);
    } else {
      setPreviewUrl('');
    }
    setImageMeta(null);
    const fileInput = document.getElementById('menu-image-input');
    if (fileInput) fileInput.value = '';
  };

  const validateForm = () => {
    const newErrors = {};

    if (!name || !name.trim()) {
      newErrors.name = 'Nama menu wajib diisi';
    } else if (name.trim().length > 15) {
      newErrors.name = 'Nama menu tidak boleh melebihi 15 huruf';
    }

    if (!categoryId) {
      newErrors.categoryId = 'Kategori menu wajib dipilih';
    }

    if (basePrice === '' || basePrice === null || basePrice === undefined) {
      newErrors.basePrice = 'Harga dasar wajib diisi';
    } else if (Number(basePrice) <= 0) {
      newErrors.basePrice = 'Harga dasar harus lebih besar dari Rp 0';
    }

    const selectedCategory = categories.find(c => c.id === parseInt(categoryId));
    const isBahanBaku = selectedCategory && selectedCategory.name.toLowerCase() === 'bahan baku';
    if (isBahanBaku && priceType === 'grosir') {
      if (!grosirMinQty || Number(grosirMinQty) < 3) {
        newErrors.grosirMinQty = 'Minimal pembelian grosir minimal 3 pcs';
      }
      if (!grosirPricePerUnit || Number(grosirPricePerUnit) <= 0) {
        newErrors.grosirPricePerUnit = 'Harga grosir per unit harus lebih besar dari Rp 0';
      }
    }

    variants.forEach((v, idx) => {
      const vName = String(v.name || '').trim();
      const vPrice = v.extra_price !== '' && v.extra_price !== null && v.extra_price !== undefined ? Number(v.extra_price) : null;
      if (vName.length > 15) {
        newErrors[`variant_name_${idx}`] = 'Nama varian maksimal 15 huruf';
      }
      if (vPrice !== null && vPrice < 0) {
        newErrors[`variant_price_${idx}`] = 'Harga ekstra varian tidak boleh bernilai negatif';
      }
      if (vPrice !== null && vPrice > 0 && !vName) {
        newErrors[`variant_name_${idx}`] = 'Nama varian wajib diisi jika harga ekstra diisi';
      }
      if ((v.ingredient_changes || []).some(change => change.inventory_id || String(change.quantity_adjustment || '').trim()) && !vName) {
        newErrors[`variant_name_${idx}`] = 'Nama varian wajib diisi jika penyesuaian bahan digunakan';
      }
    });

    const baseRecipeQuantities = new Map();
    recipes.forEach(recipe => {
      if (!recipe.inventory_id) return;
      const inventoryId = String(recipe.inventory_id);
      baseRecipeQuantities.set(inventoryId, (baseRecipeQuantities.get(inventoryId) || 0) + (Number(recipe.quantity_required) || 0));
    });

    variants.forEach((variant, variantIndex) => {
      const seenInventory = new Set();
      (variant.ingredient_changes || []).forEach((change, changeIndex) => {
        const inventoryId = String(change.inventory_id || '').trim();
        const rawAdjustment = String(change.quantity_adjustment ?? '').trim().replace(',', '.');
        const adjustment = Number(rawAdjustment);
        if (!inventoryId && rawAdjustment) {
          newErrors[`variant_ingredient_${variantIndex}_${changeIndex}`] = 'Pilih bahan baku terlebih dahulu';
        } else if (inventoryId && (!rawAdjustment || !Number.isFinite(adjustment) || adjustment === 0)) {
          newErrors[`variant_ingredient_${variantIndex}_${changeIndex}`] = 'Takaran harus angka positif atau negatif dan tidak boleh 0';
        } else if (inventoryId && Math.abs(adjustment * 1000 - Math.round(adjustment * 1000)) > 0.000001) {
          newErrors[`variant_ingredient_${variantIndex}_${changeIndex}`] = 'Maksimal 3 angka di belakang koma';
        }
        if (inventoryId && Number.isFinite(adjustment) && adjustment < 0) {
          const baseQuantity = baseRecipeQuantities.get(inventoryId) || 0;
          if (baseQuantity + adjustment < -0.000001) {
            newErrors[`variant_ingredient_${variantIndex}_${changeIndex}`] = `Pengurangan tidak boleh melebihi resep dasar (${baseQuantity}).`;
          }
        }
        if (inventoryId && seenInventory.has(inventoryId)) {
          newErrors[`variant_ingredient_${variantIndex}_${changeIndex}`] = 'Bahan yang sama hanya boleh dipilih sekali';
        }
        if (inventoryId) seenInventory.add(inventoryId);
      });
    });

    recipes.forEach((r, idx) => {
      const quantity = Number(r.quantity_required);
      if (r.inventory_id && (!r.quantity_required || !Number.isFinite(quantity) || quantity <= 0)) {
        newErrors[`recipe_qty_${idx}`] = 'Jumlah takaran per porsi harus berupa angka lebih dari 0';
      }
      if (!r.inventory_id && String(r.quantity_required || '').trim() !== '') {
        newErrors[`recipe_inv_${idx}`] = 'Pilih bahan inventori untuk takaran resep';
      }
    });

    return newErrors;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const validationErrors = validateForm();
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      const firstErrorMessage = Object.values(validationErrors)[0];
      notifyError(firstErrorMessage || 'Mohon lengkapi field wajib dengan benar');
      return;
    }

    setErrors({});
    setSaving(true);

    const formData = new FormData();
    formData.append('name', name);
    formData.append('category_id', categoryId);
    formData.append('base_price', basePrice);
    formData.append('description', description);
    const validRecipes = recipes.filter(r => r.inventory_id && Number(r.quantity_required) > 0);
    formData.append('is_available', isAvailable ? 1 : 0);
    formData.append('price_type', priceType);
    formData.append('grosir_price_per_unit', priceType === 'grosir' ? (Number(grosirPricePerUnit) || 0) : 0);
    formData.append('grosir_min_qty', priceType === 'grosir' ? (Number(grosirMinQty) || 0) : 0);
    formData.append('variant_selection_mode', variantSelectionMode);

    if (image) {
      formData.append('image', image);
    } else if (currentImage && !image) {
      formData.append('image_url', currentImage);
    } else {
      formData.append('image_url', '');
    }

    try {
      let targetProductId = id;

      if (id) {
        await api.put(`/product/${id}`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
      } else {
        const res = await api.post('/product', formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
        targetProductId = res.data.id;
      }

      await api.put(`/product-recipe/${targetProductId}`, { recipes: validRecipes });

      for (const varId of deletedVariantIds) {
        await api.delete(`/product-variant/${varId}`);
      }

      for (const variant of variants) {
        if (variant.name && variant.name.trim() !== '') {
          const payload = {
            product_id: Number(targetProductId),
            name: variant.name.trim(),
            extra_price: Number(variant.extra_price) || 0,
            ingredient_changes: (variant.ingredient_changes || [])
              .filter(change => change.inventory_id && Number(change.quantity_adjustment) !== 0)
              .map(change => ({
                inventory_id: Number(change.inventory_id),
                quantity_adjustment: Number(String(change.quantity_adjustment).replace(',', '.'))
              }))
          };

          if (variant.id) {
            await api.put(`/product-variant/${variant.id}`, payload);
          } else {
            await api.post('/product-variant', payload);
          }
        }
      }

      const recipeRequirements = new Map();
      validRecipes.forEach(recipe => {
        const inventoryId = String(recipe.inventory_id);
        recipeRequirements.set(inventoryId, (recipeRequirements.get(inventoryId) || 0) + Number(recipe.quantity_required));
      });
      const hasSufficientStock = recipeRequirements.size > 0 && Array.from(recipeRequirements.entries()).every(([inventoryId, requiredQuantity]) => {
        const inventory = inventories.find(item => String(item.id) === inventoryId);
        return inventory && Number(inventory.is_available) === 1 && Number(inventory.stock_available) >= requiredQuantity;
      });
      if (isAvailable && hasSufficientStock) {
        await api.put(`/product/${targetProductId}/availability`, { is_available: 1 });
      }

      if (validRecipes.length === 0) {
        notifySuccess('Data berhasil disimpan. Menu belum tersedia karena belum memiliki komposisi bahan baku.');
      } else if (!hasSufficientStock && isAvailable) {
        notifySuccess('Data berhasil disimpan. Menu belum tersedia karena stok bahan baku belum mencukupi.');
      } else {
        notifySuccess('Data berhasil disimpan!');
      }
      const listState = id ? location.state?.productListState : null;
      navigate('/admin/products', listState ? { state: { productListState: listState } } : undefined);
    } catch (err) {
      console.error(err);
      notifyError(err?.response?.data?.error || err?.message || 'Gagal menyimpan data.');
    } finally {
      setSaving(false);
    }
  };

  const inputStyle = {
    backgroundColor: '#1a1a1a',
    border: '1px solid #333333',
    color: '#f5f5f5',
    borderRadius: '8px',
    padding: '10px 14px',
    fontSize: '13.5px',
    outline: 'none',
    width: '100%',
    maxWidth: '100%',
    boxSizing: 'border-box',
    wordBreak: 'break-word',
    overflowWrap: 'anywhere'
  };

  const labelStyle = {
    color: '#a3a3a3',
    fontSize: '13px',
    fontWeight: '500',
    marginBottom: '6px',
    display: 'block'
  };
  const selectedCategory = categories.find(category => Number(category.id) === Number(categoryId));
  const isBahanBaku = selectedCategory?.name?.toLowerCase() === 'bahan baku';
  const categoryOptions = categories.map(category => ({ value: String(category.id), label: category.name }));
  const inventoryOptions = inventories.map(item => ({ value: String(item.id), label: `${item.name} (Stok: ${item.stock_available} ${item.stock_unit})` }));

  return (
    <div style={{ backgroundColor: '#0a0a0a', color: '#f5f5f5', minHeight: '88vh', paddingBottom: '60px' }}>
      <style>{`
        .product-delete-icon-button {
          width: 40px; height: 40px; min-width: 40px; flex: 0 0 40px;
          display: inline-flex; align-items: center; justify-content: center;
          padding: 0; border-radius: 8px;
          border: 1px solid #404040;
          background: #242424; color: #d4d4d4;
          cursor: pointer;
          transition: background-color .16s ease, border-color .16s ease, color .16s ease, transform .16s ease;
        }
        .product-delete-icon-button:hover:not(:disabled) {
          background: #333333; border-color: #737373;
          color: #ffffff; transform: translateY(-1px);
        }
        .product-delete-icon-button:active:not(:disabled) { transform: scale(.96); }
        .product-delete-icon-button:focus-visible { outline: 3px solid rgba(255, 255, 255, .28); outline-offset: 2px; }
        .product-delete-icon-button:disabled { opacity: .45; cursor: not-allowed; }
      `}</style>
      <div style={{ maxWidth: '960px', margin: '0 auto', width: '100%', padding: '0 12px' }}>


        <div className="d-flex justify-content-between align-items-center pt-3 pb-4 flex-wrap gap-3">
          <div>
            <h3 style={{ color: '#ffffff', fontWeight: '700', fontSize: '1.45rem', margin: 0 }}>
              {id ? 'Edit Menu' : 'Tambah Menu Baru'}
            </h3>
            <span style={{ color: '#737373', fontSize: '12.5px' }}>
              Atur detail menu, harga, resep komposisi bahan, dan varian pesanan.
            </span>
          </div>
          <button
            type="button"
            onClick={() => { const listState = id ? location.state?.productListState : null; navigate('/admin/products', listState ? { state: { productListState: listState } } : undefined); }}
            style={{
              backgroundColor: '#141414',
              border: '1px solid #333333',
              color: '#d4d4d4',
              borderRadius: '8px',
              padding: '8px 16px',
              fontSize: '13px',
              fontWeight: '500',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
            onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#262626'; }}
            onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = '#141414'; }}
          >
            <ArrowLeft size={15} />
            <span>Kembali</span>
          </button>
        </div>


        <div
          style={{
            backgroundColor: '#141414',
            border: '1px solid #262626',
            borderRadius: '14px',
            padding: '28px 30px',
            boxShadow: '0 4px 20px rgba(0,0,0,0.35)',
            maxWidth: '100%',
            boxSizing: 'border-box',
            overflow: 'visible'
          }}
        >
          <form onSubmit={handleSubmit} noValidate>


            <div className="d-flex align-items-center gap-2 mb-3">
              <span style={{ width: '4px', height: '18px', backgroundColor: '#ffffff', borderRadius: '2px' }} />
              <h5 style={{ color: '#ffffff', fontSize: '15px', fontWeight: '700', margin: 0 }}>Informasi Menu</h5>
            </div>

            <div className="row g-4 align-items-stretch">
              <div className="col-lg-8">
                <div className="row g-3">
                  <div className="col-12">
                    <div className="d-flex justify-content-between align-items-center mb-1">
                      <label style={{ ...labelStyle, marginBottom: 0 }}>Nama Menu <span style={{ color: '#ffffff' }}>*</span></label>
                      <span style={{ fontSize: '11px', color: name.length >= 15 ? '#ffffff' : '#737373', fontWeight: '600' }}>{name.length}/15 huruf</span>
                    </div>
                    <input
                      type="text"
                      style={{ ...inputStyle, ...(errors.name ? { border: '1px solid #ffffff', backgroundColor: 'rgba(255, 255, 255, 0.06)' } : {}) }}
                      placeholder="Contoh: Es Kopi Susu"
                      value={name}
                      maxLength={15}
                      onChange={event => {
                        setName(event.target.value.slice(0, 15));
                        if (errors.name) setErrors(previous => ({ ...previous, name: null }));
                      }}
                    />
                    {errors.name && <div style={{ color: '#d4d4d4', fontSize: '11.5px', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}><AlertCircle size={12} /><span>{errors.name}</span></div>}
                  </div>

                  <div className="col-md-6">
                    <label style={labelStyle}>Kategori Menu <span style={{ color: '#ffffff' }}>*</span></label>
                    <DarkSelect
                      ariaLabel="Kategori menu"
                      value={categoryId}
                      onChange={value => {
                        setCategoryId(value);
                        if (errors.categoryId) setErrors(previous => ({ ...previous, categoryId: null }));
                      }}
                      placeholder="Pilih kategori menu"
                      invalid={Boolean(errors.categoryId)}
                      style={{ ...inputStyle, display: 'flex', textAlign: 'left' }}
                      options={categoryOptions}
                    />
                    {errors.categoryId && <div style={{ color: '#d4d4d4', fontSize: '11.5px', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}><AlertCircle size={12} /><span>{errors.categoryId}</span></div>}
                  </div>

                  <div className="col-md-6">
                    <label style={labelStyle}>Harga Dasar (Rp) <span style={{ color: '#ffffff' }}>*</span></label>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      style={{ ...inputStyle, ...(errors.basePrice ? { border: '1px solid #ffffff', backgroundColor: 'rgba(255, 255, 255, 0.06)' } : {}) }}
                      placeholder="Contoh: 25000"
                      value={basePrice}
                      onFocus={event => { if (event.target.value === '0') setBasePrice(''); else event.target.select(); }}
                      onChange={event => {
                        let value = event.target.value.replace(/[^0-9]/g, '');
                        if (value.length > 1 && value.startsWith('0')) value = value.replace(/^0+/, '');
                        setBasePrice(value);
                        if (errors.basePrice) setErrors(previous => ({ ...previous, basePrice: null }));
                      }}
                      maxLength={16}
                      aria-invalid={Boolean(errors.basePrice)}
                    />
                    {errors.basePrice && <div style={{ color: '#d4d4d4', fontSize: '11.5px', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}><AlertCircle size={12} /><span>{errors.basePrice}</span></div>}
                  </div>

                  {isBahanBaku && (
                    <div className="col-12">
                      <div style={{ backgroundColor: '#1a1a1a', border: '1px solid #333333', borderRadius: '10px', padding: '16px' }}>
                        <h6 style={{ color: '#ffffff', fontWeight: '700', fontSize: '13.5px', marginBottom: '14px' }}>Pengaturan Grosir & Retail</h6>
                        <div className="row g-3">
                          <div className="col-md-4">
                            <label style={labelStyle}>Tipe Harga</label>
                            <DarkSelect
                              ariaLabel="Tipe harga"
                              value={priceType}
                              onChange={setPriceType}
                              style={inputStyle}
                              options={[{ value: 'retail', label: 'Retail (Eceran)' }, { value: 'grosir', label: 'Grosir' }]}
                            />
                          </div>
                          {priceType === 'grosir' && (
                            <>
                              <div className="col-md-4">
                                <label style={labelStyle}>Minimal Pembelian Grosir (pcs) <span style={{ color: '#ffffff' }}>*</span></label>
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  pattern="[0-9]*"
                                  placeholder="3"
                                  style={{ ...inputStyle, ...(errors.grosirMinQty ? { border: '1px solid #ffffff', backgroundColor: 'rgba(255, 255, 255, 0.06)' } : {}) }}
                                  value={grosirMinQty}
                                  maxLength={18}
                                  onFocus={event => { if (event.target.value === '0') setGrosirMinQty(''); else event.target.select(); }}
                                  onChange={event => {
                                    let value = event.target.value.replace(/[^0-9]/g, '');
                                    if (value.length > 1 && value.startsWith('0')) value = value.replace(/^0+/, '');
                                    setGrosirMinQty(value);
                                    if (errors.grosirMinQty) setErrors(previous => ({ ...previous, grosirMinQty: null }));
                                  }}
                                />
                                {errors.grosirMinQty && <div style={{ color: '#d4d4d4', fontSize: '11.5px', marginTop: '4px' }}><AlertCircle size={12} /> {errors.grosirMinQty}</div>}
                              </div>
                              <div className="col-md-4">
                                <label style={labelStyle}>Harga Grosir per Unit (Rp) <span style={{ color: '#ffffff' }}>*</span></label>
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  pattern="[0-9]*"
                                  placeholder="0"
                                  style={{ ...inputStyle, ...(errors.grosirPricePerUnit ? { border: '1px solid #ffffff', backgroundColor: 'rgba(255, 255, 255, 0.06)' } : {}) }}
                                  value={grosirPricePerUnit}
                                  onFocus={event => { if (event.target.value === '0') setGrosirPricePerUnit(''); else event.target.select(); }}
                                  onChange={event => {
                                    let value = event.target.value.replace(/[^0-9]/g, '');
                                    if (value.length > 1 && value.startsWith('0')) value = value.replace(/^0+/, '');
                                    setGrosirPricePerUnit(value);
                                    if (errors.grosirPricePerUnit) setErrors(previous => ({ ...previous, grosirPricePerUnit: null }));
                                  }}
                                  maxLength={16}
                                  aria-invalid={Boolean(errors.grosirPricePerUnit)}
                                />
                                {errors.grosirPricePerUnit && <div style={{ color: '#d4d4d4', fontSize: '11.5px', marginTop: '4px' }}><AlertCircle size={12} /> {errors.grosirPricePerUnit}</div>}
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="col-12">
                    <label style={labelStyle}>Deskripsi</label>
                    <textarea
                      rows={7}
                      wrap="soft"
                      style={{ ...inputStyle, resize: 'vertical', whiteSpace: 'pre-wrap', wordBreak: 'break-word', overflowWrap: 'anywhere', overflowX: 'hidden', lineHeight: '1.55', minHeight: '205px' }}
                      placeholder="Tuliskan keterangan singkat tentang menu ini..."
                      value={description}
                      onChange={event => setDescription(event.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div className="col-lg-4">
                <label style={labelStyle}>Foto Menu</label>
                <div style={{ height: 'calc(100% - 22px)', minHeight: '340px', backgroundColor: '#1a1a1a', border: '1px solid #2e2e2e', borderRadius: '12px', padding: '14px', display: 'flex', flexDirection: 'column', gap: '12px', boxSizing: 'border-box' }}>
                  {previewUrl ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setPreviewModalOpen(true)}
                        title="Klik untuk melihat pratinjau foto penuh"
                        style={{ flex: 1, minHeight: '240px', width: '100%', padding: '8px', border: '1px solid #404040', borderRadius: '9px', backgroundColor: '#0f0f0f', cursor: 'zoom-in', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}
                      >
                        <img src={previewUrl} alt="Pratinjau foto menu" onError={event => { event.currentTarget.onerror = null; event.currentTarget.src = '/images/productplaceholder.png'; }} style={{ display: 'block', width: '100%', height: '100%', maxHeight: '290px', objectFit: 'contain', borderRadius: '6px' }} />
                      </button>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px', marginBottom: '7px' }}>
                          <span style={{ fontSize: '10.5px', fontWeight: '700', letterSpacing: '0.4px', textTransform: 'uppercase', color: image ? '#ffffff' : '#e5e5e5', backgroundColor: image ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.08)', border: image ? '1px solid rgba(255,255,255,0.35)' : '1px solid rgba(255,255,255,0.2)', padding: '3px 7px', borderRadius: '5px' }}>{image ? 'Foto Baru Dipilih' : 'Foto Saat Ini'}</span>
                          {imageMeta?.size && <span style={{ fontSize: '11px', color: '#737373' }}>{imageMeta.size}</span>}
                        </div>
                        <div title={image ? image.name : currentImage} style={{ fontSize: '12px', color: '#d4d4d4', marginBottom: '10px', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>{image ? image.name : currentImage}</div>
                        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '7px' }}>
                          <button type="button" onClick={() => setPreviewModalOpen(true)} style={{ backgroundColor: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.3)', color: '#ffffff', borderRadius: '7px', padding: '6px 10px', fontSize: '11.5px', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '5px', cursor: 'pointer' }}><Eye size={13} /> Pratinjau</button>
                          <label htmlFor="menu-image-input" style={{ backgroundColor: '#262626', border: '1px solid #404040', color: '#e5e5e5', borderRadius: '7px', padding: '6px 10px', fontSize: '11.5px', fontWeight: '500', display: 'inline-flex', alignItems: 'center', gap: '5px', cursor: 'pointer', margin: 0 }}><Upload size={13} /> Ganti</label>
                          {image && <DeleteIconButton onClick={handleRemoveImage} label="foto menu" />}
                        </div>
                      </div>
                    </>
                  ) : (
                    <label
                      htmlFor="menu-image-input"
                      style={{ flex: 1, minHeight: '300px', border: '1.5px dashed #404040', backgroundColor: '#121212', borderRadius: '9px', padding: '18px', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '12px', color: '#a3a3a3', margin: 0, textAlign: 'center' }}
                    >
                      <img src="/images/productplaceholder.png" alt="Placeholder menu" style={{ width: 'min(100%, 190px)', height: '145px', objectFit: 'contain', borderRadius: '8px', backgroundColor: '#f5f5f5' }} />
                      <span style={{ color: '#ffffff', fontWeight: '700', fontSize: '13px' }}>Pilih foto menu</span>
                      <span style={{ color: '#737373', fontSize: '11.5px', lineHeight: 1.5 }}>Klik untuk mengunggah foto<br />Mendukung JPG, PNG, WEBP</span>
                    </label>
                  )}
                  <input id="menu-image-input" type="file" onChange={handleImageChange} accept="image/jpeg,image/png,image/webp" style={{ display: 'none' }} />
                </div>
              </div>
            </div>

            <div style={{ marginTop: '18px', padding: '16px 18px', backgroundColor: '#1a1a1a', border: '1px solid #333333', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '16px', flexWrap: 'wrap' }}>
              <div style={{ minWidth: 0, flex: '1 1 260px' }}>
                <div style={{ color: '#ffffff', fontSize: '13px', fontWeight: '700', marginBottom: '4px' }}>Status Ketersediaan Menu</div>
                <div style={{ color: '#a3a3a3', fontSize: '12px', lineHeight: 1.55 }}>Atur apakah menu diaktifkan secara manual. Menu tanpa komposisi atau dengan stok bahan yang tidak mencukupi tetap otomatis ditampilkan sebagai Tidak Tersedia.</div>
              </div>
              <button type="button" role="switch" aria-checked={isAvailable} aria-label="Status ketersediaan menu" onClick={() => setIsAvailable(value => !value)} style={{ display: 'inline-flex', alignItems: 'center', gap: '10px', padding: '8px 12px', borderRadius: '999px', border: `1px solid ${isAvailable ? 'rgba(255,255,255,0.35)' : '#333333'}`, backgroundColor: isAvailable ? 'rgba(255,255,255,0.12)' : '#141414', color: isAvailable ? '#ffffff' : '#737373', cursor: 'pointer', flexShrink: 0 }}>
                <span style={{ width: '38px', height: '22px', borderRadius: '999px', backgroundColor: isAvailable ? '#ffffff' : '#404040', padding: '3px', display: 'flex', alignItems: 'center', justifyContent: isAvailable ? 'flex-end' : 'flex-start', transition: 'background-color 0.18s ease' }}>
                  <span style={{ width: '16px', height: '16px', borderRadius: '50%', backgroundColor: isAvailable ? '#0a0a0a' : '#a3a3a3', boxShadow: '0 1px 3px rgba(0,0,0,0.4)' }} />
                </span>
                <span style={{ minWidth: '94px', textAlign: 'left', fontSize: '12px', fontWeight: '700' }}>{isAvailable ? 'Tersedia' : 'Tidak Tersedia'}</span>
              </button>
            </div>

            <div style={{ borderTop: '1px solid #262626', margin: '28px 0' }}></div>


            <div className="d-flex align-items-center justify-content-between mb-2">
              <div className="d-flex align-items-center gap-2">
                <span style={{ width: '4px', height: '18px', backgroundColor: '#a3a3a3', borderRadius: '2px' }}></span>
                <h5 style={{ color: '#ffffff', fontSize: '15px', fontWeight: '700', margin: 0 }}>
                  Komposisi / Resep Bahan Baku
                </h5>
              </div>
            </div>
            <p style={{ color: '#737373', fontSize: '12.5px', marginBottom: '16px', lineHeight: 1.6 }}>
              Tambahkan komposisi bahan dari inventori agar menu dapat diaktifkan. Menu tanpa komposisi tetap dapat disimpan, tetapi tidak tersedia untuk dipesan. Stok bahan akan otomatis berkurang setiap kali menu dipesan.
            </p>

            <div className="d-flex flex-column gap-2 mb-3">
              {recipes.map((recipe, index) => {
                const selectedItem = inventories.find(i => i.id === parseInt(recipe.inventory_id));
                return (
                  <div
                    key={index}
                    style={{
                      backgroundColor: '#1a1a1a',
                      border: '1px solid #2e2e2e',
                      borderRadius: '8px',
                      padding: '12px 14px'
                    }}
                  >
                    <div className="row g-2 align-items-center">
                      <div className="col-md-6">
                        <DarkSelect
                          ariaLabel={`Bahan baku resep ${index + 1}`}
                          value={recipe.inventory_id}
                          onChange={value => handleRecipeChange(index, 'inventory_id', value)}
                          placeholder="Pilih bahan baku dari inventori"
                          invalid={Boolean(errors[`recipe_inv_${index}`])}
                          style={inputStyle}
                          menuMaxHeight={280}
                          options={inventoryOptions}
                        />
                      </div>
                      <div className="col-md-4">
                        <div style={{ display: 'flex', alignItems: 'stretch', width: '100%' }}>
                          <input
                            type="text"
                            inputMode="decimal"
                            pattern="[0-9]*[.]?[0-9]*"
                            placeholder="Jumlah per Porsi"
                            value={recipe.quantity_required}
                            onFocus={(e) => {
                              if (e.target.value === '0') handleRecipeChange(index, 'quantity_required', '');
                              else e.target.select();
                            }}
                            maxLength={19}
                            onChange={e => {
                              let val = e.target.value.replace(/,/g, '.').replace(/[^0-9.]/g, '');
                              const parts = val.split('.');
                              const wholePart = (parts[0] || '').slice(0, 15);
                              const decimalPart = (parts[1] || '').slice(0, 3);
                              val = parts.length > 1 ? `${wholePart}.${decimalPart}` : wholePart;
                              if (val.length > 1 && val.startsWith('0') && !val.startsWith('0.')) val = val.replace(/^0+/, '');
                              handleRecipeChange(index, 'quantity_required', val);
                            }}
                            style={{
                              ...inputStyle,
                              width: 'auto',
                              flex: 1,
                              borderTopRightRadius: 0,
                              borderBottomRightRadius: 0,
                              ...(errors[`recipe_qty_${index}`] ? { border: '1px solid #ffffff', backgroundColor: 'rgba(255, 255, 255, 0.06)' } : {})
                            }}
                          />
                          <span
                            style={{
                              backgroundColor: '#262626',
                              border: '1px solid #333333',
                              borderLeft: 'none',
                              color: '#d4d4d4',
                              fontSize: '12.5px',
                              padding: '10px 14px',
                              borderTopRightRadius: '8px',
                              borderBottomRightRadius: '8px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              whiteSpace: 'nowrap'
                            }}
                          >
                            {selectedItem ? selectedItem.stock_unit : 'unit'}
                          </span>
                        </div>
                      </div>
                      <div className="col-md-2 d-flex align-items-center justify-content-end justify-content-md-center">
                        <DeleteIconButton onClick={() => removeRecipeField(index)} label="bahan resep" />
                      </div>
                    </div>
                    {(errors[`recipe_inv_${index}`] || errors[`recipe_qty_${index}`]) && (
                      <div style={{ color: '#d4d4d4', fontSize: '11.5px', marginTop: '6px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <AlertCircle size={12} color="#d4d4d4" />
                        <span>{errors[`recipe_inv_${index}`] || errors[`recipe_qty_${index}`]}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={addRecipeField}
              style={{
                backgroundColor: 'transparent',
                border: '1px dashed #404040',
                color: '#e5e5e5',
                borderRadius: '8px',
                padding: '8px 16px',
                fontSize: '12.5px',
                fontWeight: '600',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
              onMouseEnter={(e) => { e.currentTarget.style.borderColor = '#ffffff'; }}
              onMouseLeave={(e) => { e.currentTarget.style.borderColor = '#404040'; }}
            >
              <Plus size={14} />
              <span>Tambah Bahan Baku</span>
            </button>

            <div style={{ borderTop: '1px solid #262626', margin: '28px 0' }}></div>


            <div className="d-flex align-items-center justify-content-between mb-2">
              <div className="d-flex align-items-center gap-2">
                <span style={{ width: '4px', height: '18px', backgroundColor: '#737373', borderRadius: '2px' }}></span>
                <h5 style={{ color: '#ffffff', fontSize: '15px', fontWeight: '700', margin: 0 }}>
                  Varian / Opsi Tambahan
                </h5>
              </div>
            </div>
            <p style={{ color: '#737373', fontSize: '12.5px', marginBottom: '16px' }}>
              Tambahkan opsi kustomisasi seperti "Level Pedas", "Extra Telur", atau "Less Sugar".
            </p>

            <div
              style={{
                backgroundColor: '#1a1a1a',
                border: '1px solid #2e2e2e',
                borderRadius: '10px',
                padding: '14px 16px',
                marginBottom: '16px'
              }}
            >
              <div style={{ color: '#ffffff', fontSize: '13px', fontWeight: '700', marginBottom: '4px' }}>
                Aturan Pemilihan Varian (Kasir & Pelanggan)
              </div>
              <div style={{ color: '#a3a3a3', fontSize: '12px', marginBottom: '12px', lineHeight: 1.5 }}>
                Tentukan apakah menu ini hanya boleh memilih satu varian saja atau boleh memilih beberapa varian sekaligus.
              </div>
              <div className="row g-2">
                {[
                  {
                    value: 'single',
                    title: 'Hanya Bisa Pilih 1 Varian',
                    desc: 'Cocok untuk pilihan eksklusif (misal: Hot / Ice, Ukuran S/M/L, Level Pedas).'
                  },
                  {
                    value: 'multiple',
                    title: 'Bisa Pilih Lebih dari 1 Varian',
                    desc: 'Cocok untuk topping / tambahan (misal: Extra Shot, Extra Keju, Oat Milk).'
                  }
                ].map(option => {
                  const selected = variantSelectionMode === option.value;
                  return (
                    <div key={option.value} className="col-md-6">
                      <button
                        type="button"
                        onClick={() => setVariantSelectionMode(option.value)}
                        aria-pressed={selected}
                        style={{
                          width: '100%',
                          height: '100%',
                          textAlign: 'left',
                          padding: '12px 14px',
                          borderRadius: '9px',
                          border: selected ? '1.5px solid #ffffff' : '1px solid #333333',
                          backgroundColor: selected ? 'rgba(255,255,255,0.12)' : '#121212',
                          color: '#f5f5f5',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: '10px',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        <span
                          style={{
                            width: '18px',
                            height: '18px',
                            borderRadius: '50%',
                            border: selected ? '5px solid #ffffff' : '2px solid #666666',
                            backgroundColor: '#121212',
                            flexShrink: 0,
                            marginTop: '2px',
                            boxSizing: 'border-box'
                          }}
                        />
                        <span>
                          <strong style={{ display: 'block', fontSize: '12.5px', color: '#ffffff', marginBottom: '2px' }}>
                            {option.title}
                          </strong>
                          <span style={{ display: 'block', fontSize: '11.5px', color: '#a3a3a3', lineHeight: 1.45 }}>
                            {option.desc}
                          </span>
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="d-flex flex-column gap-2 mb-3">
              {variants.map((variant, index) => (
                <div
                  key={index}
                  style={{
                    backgroundColor: '#1a1a1a',
                    border: '1px solid #2e2e2e',
                    borderRadius: '8px',
                    padding: '12px 14px'
                  }}
                >
                  <div className="row g-2 align-items-center">
                    <div className="col-md-6">
                      <input
                        type="text"
                        placeholder="Nama Varian (misal: Extra Keju)"
                        value={variant.name}
                        maxLength={15}
                        onChange={e => handleVariantChange(index, 'name', e.target.value.slice(0, 15))}
                        style={{
                          ...inputStyle,
                          ...(errors[`variant_name_${index}`] ? { border: '1px solid #ffffff', backgroundColor: 'rgba(255, 255, 255, 0.06)' } : {})
                        }}
                      />
                    </div>
                    <div className="col-md-4">
                      <div style={{ display: 'flex', alignItems: 'stretch', width: '100%' }}>
                        <span
                          style={{
                            backgroundColor: '#262626',
                            border: '1px solid #333333',
                            borderRight: 'none',
                            color: '#d4d4d4',
                            fontSize: '12.5px',
                            padding: '10px 14px',
                            borderTopLeftRadius: '8px',
                            borderBottomLeftRadius: '8px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          +Rp
                        </span>
                        <input
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          placeholder="0"
                          value={variant.extra_price}
                          onFocus={(e) => {
                            if (e.target.value === '0') handleVariantChange(index, 'extra_price', '');
                            else e.target.select();
                          }}
                          maxLength={16}
                          onChange={e => {
                            let val = e.target.value.replace(/[^0-9]/g, '').slice(0, 16);
                            if (val.length > 1 && val.startsWith('0')) val = val.replace(/^0+/, '');
                            handleVariantChange(index, 'extra_price', val);
                          }}
                          style={{
                            ...inputStyle,
                            width: 'auto',
                            flex: 1,
                            borderTopLeftRadius: 0,
                            borderBottomLeftRadius: 0,
                            ...(errors[`variant_price_${index}`] ? { border: '1px solid #ffffff', backgroundColor: 'rgba(255, 255, 255, 0.06)' } : {})
                          }}
                        />
                      </div>
                    </div>
                    <div className="col-md-2 d-flex align-items-center justify-content-end justify-content-md-center">
                      <DeleteIconButton onClick={() => removeVariantField(index)} label="varian menu" />
                    </div>
                  </div>
                  {(errors[`variant_name_${index}`] || errors[`variant_price_${index}`]) && (
                    <div style={{ color: '#d4d4d4', fontSize: '11.5px', marginTop: '6px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <AlertCircle size={12} color="#d4d4d4" />
                      <span>{errors[`variant_name_${index}`] || errors[`variant_price_${index}`]}</span>
                    </div>
                  )}

                  <div style={{ marginTop: '14px', paddingTop: '12px', borderTop: '1px solid #2e2e2e' }}>
                    <div style={{ color: '#e5e5e5', fontSize: '12.5px', fontWeight: 700, marginBottom: '4px' }}>Penyesuaian Bahan Baku Varian</div>
                    <div style={{ color: '#a3a3a3', fontSize: '11.5px', lineHeight: 1.5, marginBottom: '10px' }}>
                      Takaran dihitung per 1 porsi. Angka positif menambah pemakaian bahan, sedangkan angka negatif mengurangi resep dasar. Contoh: Extra Gula +5 gram, Less Sugar -5 gram.
                    </div>
                    {(variant.ingredient_changes || []).map((change, changeIndex) => {
                      const selectedInventory = inventories.find(item => String(item.id) === String(change.inventory_id));
                      const errorKey = `variant_ingredient_${index}_${changeIndex}`;
                      return (
                        <div key={changeIndex} className="row g-2 align-items-start mb-2">
                          <div className="col-md-6">
                            <select
                              value={change.inventory_id || ''}
                              onChange={e => handleVariantIngredientChange(index, changeIndex, 'inventory_id', e.target.value)}
                              style={{ ...inputStyle, minHeight: '40px', ...(errors[errorKey] ? { border: '1px solid #ffffff' } : {}) }}
                            >
                              <option value="">Pilih bahan baku</option>
                              {inventories.map(item => (
                                <option key={item.id} value={item.id}>{item.name} ({item.stock_unit || 'unit'})</option>
                              ))}
                            </select>
                          </div>
                          <div className="col-md-4">
                            <div style={{ position: 'relative' }}>
                              <input
                                type="text"
                                inputMode="decimal"
                                placeholder="+5 atau -5"
                                value={change.quantity_adjustment ?? ''}
                                onChange={e => {
                                  let value = e.target.value.replace(/[^0-9.,-]/g, '').replace(/(?!^)-/g, '');
                                  const separator = value.search(/[.,]/);
                                  if (separator >= 0) value = value.slice(0, separator + 1) + value.slice(separator + 1).replace(/[.,]/g, '');
                                  handleVariantIngredientChange(index, changeIndex, 'quantity_adjustment', value);
                                }}
                                style={{ ...inputStyle, minHeight: '40px', paddingRight: '54px', ...(errors[errorKey] ? { border: '1px solid #ffffff' } : {}) }}
                              />
                              <span style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', color: '#a3a3a3', fontSize: '10.5px', pointerEvents: 'none' }}>
                                {selectedInventory?.stock_unit || 'unit'}
                              </span>
                            </div>
                          </div>
                          <div className="col-md-2 d-flex align-items-center justify-content-end justify-content-md-center">
                            <DeleteIconButton onClick={() => removeVariantIngredientChange(index, changeIndex)} label="penyesuaian bahan" />
                          </div>
                          {errors[errorKey] && <div className="col-12" style={{ color: '#d4d4d4', fontSize: '11px' }}>{errors[errorKey]}</div>}
                        </div>
                      );
                    })}
                    <button type="button" onClick={() => addVariantIngredientChange(index)} className="btn btn-sm" style={{ color: '#e5e5e5', border: '1px dashed #525252', background: 'rgba(255,255,255,.05)', borderRadius: '7px' }}>
                      <Plus size={12} className="me-1" /> Tambah Penyesuaian Bahan
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={addVariantField}
              style={{
                backgroundColor: 'transparent',
                border: '1px dashed #404040',
                color: '#e5e5e5',
                borderRadius: '8px',
                padding: '8px 16px',
                fontSize: '12.5px',
                fontWeight: '600',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
              onMouseEnter={(e) => { e.currentTarget.style.borderColor = '#ffffff'; }}
              onMouseLeave={(e) => { e.currentTarget.style.borderColor = '#404040'; }}
            >
              <Plus size={14} />
              <span>Tambah Varian</span>
            </button>


            <div className="mt-5">
              <button
                type="submit"
                disabled={saving}
                style={{
                  backgroundColor: '#ffffff',
                  color: '#0a0a0a',
                  fontWeight: '700',
                  fontSize: '14px',
                  padding: '13px 28px',
                  borderRadius: '8px',
                  border: 'none',
                  cursor: 'pointer',
                  width: '100%',
                  boxShadow: '0 4px 12px rgba(255, 255, 255, 0.14)',
                  transition: 'background-color 0.15s ease'
                }}
                onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#e5e5e5'; }}
                onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = '#ffffff'; }}
              >
                {saving ? 'Menyimpan...' : (id ? 'Simpan Perubahan Menu' : 'Simpan Menu Baru')}
              </button>
            </div>

          </form>
        </div>

      </div>


      {previewModalOpen && previewUrl && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.88)',
            backdropFilter: 'blur(8px)',
            zIndex: 99999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px'
          }}
          onClick={() => setPreviewModalOpen(false)}
        >
          <div
            style={{
              backgroundColor: '#141414',
              border: '1px solid #333333',
              borderRadius: '16px',
              maxWidth: '620px',
              width: '100%',
              overflow: 'hidden',
              boxShadow: '0 25px 60px rgba(0, 0, 0, 0.85)',
              position: 'relative'
            }}
            onClick={e => e.stopPropagation()}
          >

            <div
              className="d-flex justify-content-between align-items-center"
              style={{
                padding: '16px 22px',
                borderBottom: '1px solid #262626',
                backgroundColor: '#101010'
              }}
            >
              <div className="d-flex align-items-center gap-2">
                <Eye size={17} color="#ffffff" />
                <span style={{ fontSize: '14px', fontWeight: '700', color: '#ffffff' }}>
                  Pratinjau Foto Menu
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPreviewModalOpen(false)}
                style={{
                  background: '#262626',
                  border: 'none',
                  borderRadius: '8px',
                  color: '#a3a3a3',
                  width: '32px',
                  height: '32px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
                onMouseEnter={(e) => { e.currentTarget.style.color = '#ffffff'; e.currentTarget.style.backgroundColor = '#333333'; }}
                onMouseLeave={(e) => { e.currentTarget.style.color = '#a3a3a3'; e.currentTarget.style.backgroundColor = '#262626'; }}
              >
                <X size={16} />
              </button>
            </div>


            <div
              style={{
                padding: '24px',
                backgroundColor: '#0a0a0a',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                maxHeight: '65vh'
              }}
            >
              <img
                src={previewUrl}
                alt="Pratinjau Foto Menu Penuh"
                style={{
                  maxWidth: '100%',
                  maxHeight: '55vh',
                  objectFit: 'contain',
                  borderRadius: '10px',
                  boxShadow: '0 10px 30px rgba(0,0,0,0.6)'
                }}
              />
            </div>


            <div
              className="d-flex justify-content-between align-items-center"
              style={{
                padding: '14px 22px',
                borderTop: '1px solid #262626',
                backgroundColor: '#121212'
              }}
            >
              <div style={{ fontSize: '12.5px', color: '#a3a3a3', maxWidth: '380px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                📷 {image ? image.name : currentImage} {imageMeta?.size && `(${imageMeta.size})`}
              </div>
              <button
                type="button"
                onClick={() => setPreviewModalOpen(false)}
                style={{
                  backgroundColor: '#ffffff',
                  border: 'none',
                  color: '#0a0a0a',
                  borderRadius: '8px',
                  padding: '7px 18px',
                  fontSize: '13px',
                  fontWeight: '700',
                  cursor: 'pointer'
                }}
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProductForm;
