/** Luhn checksum over the digits of a card number. */
export function luhn(digits: string): boolean {
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = digits.charCodeAt(i) - 48;
    if (n < 0 || n > 9) return false;
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return digits.length > 0 && sum % 10 === 0;
}

export const onlyDigits = (s: string) => s.replace(/\D/g, '');

export function isCardNumberValid(raw: string): boolean {
  if (!/^[0-9 -]+$/.test(raw)) return false;
  const d = onlyDigits(raw);
  return d.length === 16 && luhn(d);
}

/** Expiry is MM/YYYY and must not be in the past (current month is still valid). */
export function isExpiryValid(raw: string, now: Date = new Date()): boolean {
  const m = /^(0[1-9]|1[0-2])\/(\d{4})$/.exec(raw.trim());
  if (!m) return false;
  const month = Number(m[1]);
  const year = Number(m[2]);
  const curY = now.getFullYear();
  const curM = now.getMonth() + 1;
  return year > curY || (year === curY && month >= curM);
}

export const isCvvValid = (raw: string) => /^[0-9]{3,4}$/.test(raw);
export const isUpiValid = (raw: string) => /^[A-Za-z0-9._-]{2,}@[A-Za-z]{2,}$/.test(raw.trim());

/** Group digits as XXXX-XXXX-XXXX-XXXX while typing. */
export function formatCardNumber(raw: string): string {
  const d = onlyDigits(raw).slice(0, 16);
  return d.replace(/(.{4})(?=.)/g, '$1-');
}
/** Insert the slash while typing MM/YYYY. */
export function formatExpiry(raw: string): string {
  const d = onlyDigits(raw).slice(0, 6);
  return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
}

export const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

export function dateOnly(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
