import { describe, expect, it } from 'vitest';
import { formatCardNumber, formatExpiry, isCardNumberValid, isExpiryValid, isUpiValid, luhn } from './validation';

describe('card validation', () => {
  it('accepts Luhn-valid 16 digit numbers with dashes or spaces', () => {
    expect(isCardNumberValid('4111-1111-1111-1111')).toBe(true);
    expect(isCardNumberValid('4111 1111 1111 1111')).toBe(true);
    expect(isCardNumberValid('5555555555554444')).toBe(true);
  });
  it('rejects bad checksums, short numbers and letters', () => {
    expect(isCardNumberValid('4111-1111-1111-1112')).toBe(false);
    expect(isCardNumberValid('4111')).toBe(false);
    expect(isCardNumberValid('4111-1111-1111-11ab')).toBe(false);
    expect(luhn('')).toBe(false);
  });
  it('formats digits while typing', () => {
    expect(formatCardNumber('41111111')).toBe('4111-1111');
    expect(formatCardNumber('4111111111111111999')).toBe('4111-1111-1111-1111');
    expect(formatExpiry('122030')).toBe('12/2030');
    expect(formatExpiry('1')).toBe('1');
  });
});

describe('expiry validation', () => {
  const now = new Date(2026, 6, 15); // July 2026
  it('accepts the current month and the future', () => {
    expect(isExpiryValid('07/2026', now)).toBe(true);
    expect(isExpiryValid('12/2030', now)).toBe(true);
  });
  it('rejects past dates and malformed input', () => {
    expect(isExpiryValid('06/2026', now)).toBe(false);
    expect(isExpiryValid('12/2020', now)).toBe(false);
    expect(isExpiryValid('13/2030', now)).toBe(false);
    expect(isExpiryValid('1/30', now)).toBe(false);
  });
});

describe('UPI validation', () => {
  it('requires name@bank', () => {
    expect(isUpiValid('demo@okbank')).toBe(true);
    expect(isUpiValid('demo.user-1@upi')).toBe(true);
    expect(isUpiValid('demo')).toBe(false);
    expect(isUpiValid('@bank')).toBe(false);
    expect(isUpiValid('a@b')).toBe(false);
  });
});
