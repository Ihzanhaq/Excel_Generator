export const formatINR = (n) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
  }).format(n ?? 0);

export const formatDate = (s) => s?.split(' ')[0] ?? s ?? '';
