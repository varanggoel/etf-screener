export const formatPrice = (n: number): string =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n);

export const formatAUM = (crore: number): string => {
  if (crore >= 100000) return `₹${(crore / 100000).toFixed(1)}L Cr`;
  if (crore >= 1000) return `₹${(crore / 1000).toFixed(1)}K Cr`;
  return `₹${crore.toFixed(0)} Cr`;
};

export const formatPct = (n: number): string =>
  `${n >= 0 ? '+' : ''}${n.toFixed(2)}%`;

export const formatVolume = (n: number): string => {
  if (n >= 10000000) return `${(n / 10000000).toFixed(1)}Cr`;
  if (n >= 100000) return `${(n / 100000).toFixed(1)}L`;
  if (n >= 1000) return `${(n / 1000).toFixed(0)}K`;
  return n.toString();
};

export const formatExpenseRatio = (decimal: number): string =>
  `${(decimal * 100).toFixed(2)}%`;

export const formatPE = (n: number): string => n.toFixed(2);

export const changeColor = (n: number): string =>
  n >= 0 ? 'text-emerald-400' : 'text-rose-400';

// Discount (price below iNAV) → emerald (favourable); premium (above) → rose (overpaying).
export const premiumColor = (n: number): string =>
  n > 0 ? 'text-rose-400' : n < 0 ? 'text-emerald-400' : 'text-gray-500';

export const formatPremium = (n: number): string =>
  `${n > 0 ? '+' : ''}${n.toFixed(2)}%`;

export const formatINAV = (n: number): string =>
  `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const changeBg = (n: number): string =>
  n >= 0 ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400';
