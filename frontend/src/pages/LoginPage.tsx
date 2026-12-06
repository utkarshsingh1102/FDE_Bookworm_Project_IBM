import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ApiError, USE_MOCK } from '../api';
import { TextField } from '../components/FormField';
import { Spinner } from '../components/Spinner';
import { useAuth } from '../context/AuthContext';
import { isEmail } from '../lib/validation';

export default function LoginPage() {
  const { user, login } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const from = (loc.state as { from?: string } | null)?.from ?? '/';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={from} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: typeof errors = {};
    if (!isEmail(email.trim())) errs.email = 'Enter a valid email address';
    if (!password) errs.password = 'Enter your password';
    setErrors(errs);
    setFormError('');
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      await login(email.trim(), password);
      nav(from, { replace: true });
    } catch (err) {
      setFormError(err instanceof ApiError && err.status === 401 ? 'Incorrect email or password.' : (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-md flex-col px-4 py-12">
      <h1 className="mb-6 text-3xl font-light">Log in to Book Worm</h1>
      <form onSubmit={submit} noValidate className="space-y-5 bg-surface p-6" aria-label="Log in">
        {formError && <p role="alert" className="border-l-4 border-badge bg-badge/10 px-3 py-2 text-sm">{formError}</p>}
        <TextField label="Email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} />
        <TextField label="Password" type="password" autoComplete="current-password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password} />
        <button type="submit" className="btn-primary w-full" disabled={busy}>
          {busy ? <><Spinner label="Logging in" /> Logging in...</> : 'Log in'}
        </button>
        {USE_MOCK && <p className="text-xs text-muted">Demo account: demo@bookworm.test / Password123!</p>}
      </form>
      <p className="mt-6 text-sm">
        New here? <Link to="/register" className="link">Create an account</Link>
      </p>
      <p className="mt-2 text-sm">
        <Link to="/" className="link">Continue as guest</Link> <span className="text-muted">(browse without an account)</span>
      </p>
    </div>
  );
}
