const inr0 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const inr2 = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** ₹399 for whole amounts, ₹60.96 otherwise. */
export function formatINR(n: number): string {
  return `₹${Number.isInteger(n) ? inr0.format(n) : inr2.format(n)}`;
}
/** Always two decimals: ₹508.00 */
export const formatINR2 = (n: number) => `₹${inr2.format(n)}`;

/** "2026-07-21" -> "Mon, 21 Jul" (parsed as local date to avoid timezone shifts). */
export function formatDeliveryDate(iso?: string | null): string {
  if (!iso) return '';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const wd = date.toLocaleDateString('en-GB', { weekday: 'short' });
  const mo = date.toLocaleDateString('en-GB', { month: 'short' });
  return `${wd}, ${d} ${mo}`;
}
export function formatDateTime(iso?: string | null): string {
  if (!iso) return '';
  return new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
