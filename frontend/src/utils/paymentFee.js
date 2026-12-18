export const QRIS_FEE_LABEL = 'Biaya Layanan QRIS (0,7% + Rp300)';
export const QRIS_FEE_MICROCOPY = 'Termasuk biaya layanan QRIS (0,7% + Rp300) yang ditanggung pelanggan.';

/**
 * Hitung biaya layanan resmi QRIS SumoPod (0,7% + Rp300)
 */
export const calculateQrisAdminFee = (subtotal) => {
  const base = Math.max(0, Math.round(Number(subtotal) || 0));
  if (base <= 0) return 0;
  return Math.round(base * 0.007) + 300;
};

export const formatRupiahAmount = (value) => {
  const parsed = Number(value);
  return (Number.isFinite(parsed) ? Math.round(parsed) : 0).toLocaleString('id-ID');
};
