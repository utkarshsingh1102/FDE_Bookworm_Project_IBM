import { describe, expect, it } from 'vitest';
import { clearAddressErrors, emptyAddress, validateAddress } from './AddressForm';

describe('clearAddressErrors', () => {
  it('removes only the errors of the edited fields', () => {
    const errors = validateAddress(emptyAddress());
    expect(errors.firstName).toBeTruthy();
    const next = clearAddressErrors(errors, { firstName: 'Eve' });
    expect(next.firstName).toBeUndefined();
    expect(next.lastName).toBeTruthy();
    expect(errors.firstName).toBeTruthy();
  });
});
