import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PaymentPanel, validateCard } from './PaymentPanel';

const setup = (over: Partial<Parameters<typeof PaymentPanel>[0]> = {}) => {
  const onPay = vi.fn();
  render(<PaymentPanel amount={580} walletBalance={1000} busy={false} onPay={onPay} {...over} />);
  return { onPay, user: userEvent.setup() };
};

describe('PaymentPanel', () => {
  it('shows the payable amount and the four tabs', () => {
    setup();
    expect(screen.getByTestId('payable')).toHaveTextContent('₹580');
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Credit Card', 'Debit card', 'UPI', 'Wallet']);
  });

  it('blocks submission and shows errors for an invalid card', async () => {
    const { onPay, user } = setup();
    await user.type(screen.getByLabelText('Card Number'), '4111111111111112');
    await user.type(screen.getByLabelText('CVV'), '12');
    await user.type(screen.getByLabelText('Date of Expiry'), '012020');
    await user.click(screen.getByRole('button', { name: /pay now/i }));
    expect(onPay).not.toHaveBeenCalled();
    expect(screen.getByText(/valid 16-digit card number/i)).toBeInTheDocument();
    expect(screen.getByText(/name on the card/i)).toBeInTheDocument();
    expect(screen.getByText(/CVV must be 3 or 4 digits/i)).toBeInTheDocument();
    expect(screen.getByText(/not in the past/i)).toBeInTheDocument();
  });

  it('submits valid card details', async () => {
    const { onPay, user } = setup();
    await user.type(screen.getByLabelText('Card Number'), '4111111111111111');
    await user.type(screen.getByLabelText('Name on Card'), 'Demo Reader');
    await user.type(screen.getByLabelText('CVV'), '123');
    await user.type(screen.getByLabelText('Date of Expiry'), '122099');
    await user.click(screen.getByRole('button', { name: /pay now/i }));
    expect(onPay).toHaveBeenCalledWith('CREDIT_CARD', { cardNumber: '4111-1111-1111-1111', nameOnCard: 'Demo Reader', expiry: '12/2099', cvv: '123' });
  });

  it('validates UPI format', async () => {
    const { onPay, user } = setup();
    await user.click(screen.getByRole('tab', { name: 'UPI' }));
    await user.type(screen.getByLabelText('UPI ID'), 'nobank');
    await user.click(screen.getByRole('button', { name: /pay now/i }));
    expect(onPay).not.toHaveBeenCalled();
    expect(screen.getByText(/valid UPI id/i)).toBeInTheDocument();
    await user.clear(screen.getByLabelText('UPI ID'));
    await user.type(screen.getByLabelText('UPI ID'), 'demo@okbank');
    await user.click(screen.getByRole('button', { name: /pay now/i }));
    expect(onPay).toHaveBeenCalledWith('UPI', { upiId: 'demo@okbank' });
  });

  it('disables wallet payment when the balance is too low', async () => {
    const { user } = setup({ walletBalance: 100 });
    await user.click(screen.getByRole('tab', { name: 'Wallet' }));
    expect(screen.getByRole('button', { name: /pay now/i })).toBeDisabled();
  });

  it('shows a decline message and a loading state', () => {
    render(<PaymentPanel amount={580} walletBalance={0} busy error="Payment declined: Card was declined" onPay={vi.fn()} />);
    expect(screen.getByTestId('pay-error')).toHaveTextContent('Card was declined');
    expect(screen.getByRole('button', { name: /processing/i })).toBeDisabled();
  });

  it('validateCard flags every empty field', () => {
    expect(Object.keys(validateCard({ cardNumber: '', nameOnCard: '', cvv: '', expiry: '' }))).toHaveLength(4);
  });

  it('notifies the parent when the user switches tab (so a stale decline message can be cleared)', async () => {
    const onMethodChange = vi.fn();
    const { user } = setup({ onMethodChange, error: 'Payment declined: Card was declined.' });
    await user.click(screen.getByRole('tab', { name: 'Wallet' }));
    expect(onMethodChange).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('tab', { name: 'Wallet' }));
    expect(onMethodChange).toHaveBeenCalledTimes(1);
  });
});
