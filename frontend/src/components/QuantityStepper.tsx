interface Props {
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  disabled?: boolean;
  label?: string;
}

export function QuantityStepper({ value, onChange, min = 1, max = 20, disabled, label = 'Quantity' }: Props) {
  return (
    <div role="group" aria-label={label} className="inline-flex items-center border-b border-line bg-field text-sm">
      <span className="min-w-[3.5rem] px-4 py-3" aria-live="polite" data-testid="qty-value">{value}</span>
      <button type="button" aria-label="Decrease quantity" disabled={disabled || value <= min} onClick={() => onChange(value - 1)} className="px-4 py-3 hover:bg-line/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-40">&minus;</button>
      <span className="h-5 w-px bg-line" aria-hidden="true" />
      <button type="button" aria-label="Increase quantity" disabled={disabled || value >= max} onClick={() => onChange(value + 1)} className="px-4 py-3 hover:bg-line/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-40">+</button>
    </div>
  );
}
