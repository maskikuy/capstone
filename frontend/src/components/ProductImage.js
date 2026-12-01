import React, { useEffect, useState } from 'react';
import { API_IMAGE_URL } from '../utils/api';

export const PRODUCT_PLACEHOLDER_IMAGE = '/images/productplaceholder.png';

const resolveImageSource = (source, baseUrl) => {
  if (typeof source !== 'string' || !source.trim()) return PRODUCT_PLACEHOLDER_IMAGE;

  const value = source.trim();
  if (/^(https?:\/\/|data:image\/|blob:)/i.test(value)) return value;
  if (/^\/images\//i.test(value)) return value;
  if (/^\/uploads\//i.test(value)) return `${baseUrl.replace(/\/uploads\/?$/i, '')}${value}`;

  return `${baseUrl.replace(/\/+$/, '')}/${value.replace(/^\/+/, '')}`;
};

const ProductImage = ({ src, baseUrl = API_IMAGE_URL, alt = 'Foto produk', onError, loading = 'lazy', decoding = 'async', ...props }) => {
  const resolvedSource = resolveImageSource(src, baseUrl);
  const [currentSource, setCurrentSource] = useState(resolvedSource);

  useEffect(() => {
    setCurrentSource(resolvedSource);
  }, [resolvedSource]);

  const handleImageError = (event) => {
    if (currentSource !== PRODUCT_PLACEHOLDER_IMAGE) setCurrentSource(PRODUCT_PLACEHOLDER_IMAGE);
    if (onError) onError(event);
  };

  return <img {...props} src={currentSource} alt={alt} onError={handleImageError} loading={loading} decoding={decoding} />;
};

export default ProductImage;
