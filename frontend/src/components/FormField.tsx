import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react';

interface FieldProps {
  label: string;
  error?: string;
  hint?: string;
  children: (props: { id: string; 'aria-invalid': boolean; 'aria-describedby'?: string }) => ReactNode;
  className?: string;
}

export function FormField({ label, error, hint, children, className = '' }: FieldProps) {
  const id = useId();
  const descId = error || hint ? `${id}-desc` : undefined;
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-2 block text-xs text-fg">{label}</label>
      {children({ id, 'aria-invalid': !!error, 'aria-describedby': descId })}
      {(error || hint) && (
        <p id={descId} className={`mt-1 text-xs ${error ? 'text-badge' : 'text-muted'}`} role={error ? 'alert' : undefined}>
          {error || hint}
        </p>
      )}
    </div>
  );
}

export function TextField({ label, error, hint, className, ...rest }: { label: string; error?: string; hint?: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <FormField label={label} error={error} hint={hint} className={className}>
      {(p) => <input {...p} {...rest} className={`input ${error ? 'border-b-2 border-badge' : ''}`} />}
    </FormField>
  );
}

export function SelectField({ label, error, children, className, ...rest }: { label: string; error?: string } & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <FormField label={label} error={error} className={className}>
      {(p) => <select {...p} {...rest} className="input">{children}</select>}
    </FormField>
  );
}
