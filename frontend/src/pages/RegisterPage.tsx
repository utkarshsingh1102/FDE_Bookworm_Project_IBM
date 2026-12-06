import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ApiError } from '../api';
import { TextField } from '../components/FormField';
import { Spinner } from '../components/Spinner';
import { useAuth } from '../context/AuthContext';
import { isEmail } from '../lib/validation';

export default function RegisterPage() {
  const { user, register } = useAuth();
  const nav = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/" replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!name.trim()) errs.name = 'Enter your name';
    if (!isEmail(email.trim())) errs.email = 'Enter a valid email address';
    if (password.length < 8) errs.password = 'Use at least 8 characters';
    setErrors(errs);
    setFormError('');
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      await register(name.trim(), email.trim(), password);
      nav('/', { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'EMAIL_TAKEN') setErrors({ email: 'This email is already registered' });
      else setFormError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-md flex-col px-4 py-12">
      <h1 className="mb-6 text-3xl font-light">Create your account</h1>
      <form onSubmit={submit} noValidate className="space-y-5 bg-surface p-6" aria-label="Register">
        {formError && <p role="alert" className="border-l-4 border-badge bg-badge/10 px-3 py-2 text-sm">{formError}</p>}
        <TextField label="Name" autoComplete="name" placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} />
        <TextField label="Email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} />
        <TextField label="Password" type="password" autoComplete="new-password" placeholder="At least 8 characters" value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password} />
        <button type="submit" className="btn-primary w-full" disabled={busy}>
          {busy ? <><Spinner label="Creating account" /> Creating account...</> : 'Register'}
        </button>
      </form>
      <p className="mt-6 text-sm">Already a member? <Link to="/login" className="link">Log in</Link></p>
      <p className="mt-2 text-sm"><Link to="/" className="link">Continue as guest</Link></p>
    </div>
  );
}
