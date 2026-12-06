import { TextField, SelectField } from './FormField';
import { isEmail } from '../lib/validation';
import type { AddressInput } from '../api';

export type AddressDraft = {
  firstName: string; lastName: string; email: string; phoneCode: string; phone: string;
  line1: string; line2: string; city: string; state: string; pin: string; country: string;
};
export const emptyAddress = (email = ''): AddressDraft => ({
  firstName: '', lastName: '', email, phoneCode: '+91', phone: '', line1: '', line2: '', city: '', state: '', pin: '', country: 'India',
});

export function validateAddress(a: AddressDraft): Partial<Record<keyof AddressDraft, string>> {
  const e: Partial<Record<keyof AddressDraft, string>> = {};
  if (!a.firstName.trim()) e.firstName = 'Enter your first name';
  if (!a.lastName.trim()) e.lastName = 'Enter your last name';
  if (!isEmail(a.email.trim())) e.email = 'Enter a valid email address';
  if (!/^[0-9]{7,15}$/.test(a.phone)) e.phone = 'Enter 7 to 15 digits';
  if (!a.line1.trim()) e.line1 = 'Enter your address';
  if (!a.city.trim()) e.city = 'Enter your city';
  if (!a.state.trim()) e.state = 'Enter your state';
  if (!/^[0-9]{4,10}$/.test(a.pin)) e.pin = 'Enter a valid PIN code';
  return e;
}

/** Drops the validation messages of the fields that were just edited, so stale errors do not linger. */
export function clearAddressErrors(errors: Partial<Record<keyof AddressDraft, string>>, patch: Partial<AddressDraft>) {
  const next = { ...errors };
  for (const k of Object.keys(patch) as (keyof AddressDraft)[]) delete next[k];
  return next;
}

export function toAddressInput(a: AddressDraft): AddressInput {
  return {
    firstName: a.firstName.trim(), lastName: a.lastName.trim(), email: a.email.trim(), phoneCode: a.phoneCode,
    phone: a.phone, line1: a.line1.trim(), line2: a.line2.trim() || null, city: a.city.trim(), state: a.state.trim(),
    pin: a.pin, country: a.country,
  };
}

interface Props {
  value: AddressDraft;
  errors: Partial<Record<keyof AddressDraft, string>>;
  onChange: (patch: Partial<AddressDraft>) => void;
}

export function AddressForm({ value, errors, onChange }: Props) {
  const set = (k: keyof AddressDraft) => (e: { target: { value: string } }) => onChange({ [k]: e.target.value });
  return (
    <div className="grid grid-cols-1 gap-x-4 gap-y-5 sm:grid-cols-6">
      <TextField className="sm:col-span-2" label="First Name" placeholder="First Name" autoComplete="given-name" value={value.firstName} onChange={set('firstName')} error={errors.firstName} />
      <TextField className="sm:col-span-2" label="Last Name" placeholder="Last Name" autoComplete="family-name" value={value.lastName} onChange={set('lastName')} error={errors.lastName} />
      <TextField className="sm:col-span-2" label="Address" placeholder="Address Line 1" autoComplete="address-line1" value={value.line1} onChange={set('line1')} error={errors.line1} />
      <TextField className="sm:col-span-3" label="e-mail" type="email" placeholder="e-mail" autoComplete="email" value={value.email} onChange={set('email')} error={errors.email} />
      <TextField className="sm:col-span-3" label="Address Line 2 (optional)" placeholder="Address Line 2" autoComplete="address-line2" value={value.line2} onChange={set('line2')} />
      <TextField className="sm:col-span-3" label="City" placeholder="City" autoComplete="address-level2" value={value.city} onChange={set('city')} error={errors.city} />
      <TextField className="sm:col-span-3" label="Pin" placeholder="000000" inputMode="numeric" autoComplete="postal-code" value={value.pin} onChange={set('pin')} error={errors.pin} />
      <div className="sm:col-span-3">
        <div className="grid grid-cols-[110px_1fr] gap-3">
          <SelectField label="Phone Code" value={value.phoneCode} onChange={set('phoneCode')}>
            <option value="+91">+91</option><option value="+1">+1</option><option value="+44">+44</option><option value="+61">+61</option>
          </SelectField>
          <TextField label="Phone Number" placeholder="12345567890" inputMode="numeric" autoComplete="tel-national" value={value.phone} onChange={set('phone')} error={errors.phone} />
        </div>
      </div>
      <TextField className="sm:col-span-2" label="State" placeholder="State" autoComplete="address-level1" value={value.state} onChange={set('state')} error={errors.state} />
      <SelectField className="sm:col-span-1" label="Country" value={value.country} onChange={set('country')}>
        <option>India</option><option>United States</option><option>United Kingdom</option><option>Australia</option>
      </SelectField>
    </div>
  );
}
