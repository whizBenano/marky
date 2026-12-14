const naira = new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 });

/** Amounts are stored in kobo. */
export const money = (kobo) => naira.format((kobo || 0) / 100);

export const dateTime = (d) =>
  d ? new Date(d).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' }) : '';

export const STATUS_LABELS = {
  pending_payment: 'Awaiting payment',
  paid: 'Paid',
  assigned: 'Installer assigned',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  installed: 'Installed',
  cancelled: 'Cancelled',
};
export const statusLabel = (s) => STATUS_LABELS[s] || s;
