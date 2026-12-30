import { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, KeyRound, Mail } from 'lucide-react';
import AlertBanner from '../../../components/common/AlertBanner.jsx';
import Button from '../../../components/common/Button.jsx';
import FormField from '../../../components/forms/FormField.jsx';
import PasswordInput from '../../../components/forms/PasswordInput.jsx';
import { useAuth } from '../../../hooks/useAuth.js';
import AuthLayout from '../../../layouts/AuthLayout.jsx';
import { loginThunk } from '../store/authSlice.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { loading, error, clearError } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [validationError, setValidationError] = useState(null);

  const redirectTarget = location.state?.from?.pathname || '/dashboard';

  useEffect(() => {
    clearError();
  }, [clearError]);

  async function handleSubmit(event) {
    event.preventDefault();
    setValidationError(null);
    clearError();

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !EMAIL_REGEX.test(trimmedEmail) || !password) {
      setValidationError('Please enter a valid work email and password.');
      return;
    }

    const action = await dispatch(
      loginThunk({
        email: trimmedEmail,
        password,
        rememberMe,
      }),
    );

    if (loginThunk.fulfilled.match(action)) {
      if (action.payload.requiresCompanySelection) {
        navigate('/select-company', {
          replace: true,
          state: { from: location.state?.from },
        });
      } else {
        navigate(redirectTarget, { replace: true });
      }
    }
  }

  const displayedError = validationError || error;

  return (
    <AuthLayout variant="split">
      <div className="w-full max-w-md bg-surface-container border border-outline rounded-lg p-6 sm:p-8 shadow-sm flex flex-col gap-6">
        <div className="flex flex-col gap-1.5">
          <h2 className="font-headline text-headline-md text-on-surface">Sign in to BizFlow</h2>
          <p className="font-body text-body-md text-on-surface-variant">
            Enter your workspace credentials to continue.
          </p>
        </div>

        <form className="flex flex-col gap-5" onSubmit={handleSubmit} noValidate>
          <FormField label="Work email" htmlFor="login-email">
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (validationError) setValidationError(null);
                if (error) clearError();
              }}
              placeholder="you@company.com"
              disabled={loading}
              className="w-full rounded bg-surface-container border border-outline text-on-surface placeholder-on-surface-variant px-3.5 py-2.5 font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary disabled:bg-surface-container-low"
            />
          </FormField>

          <FormField
            label="Password"
            htmlFor="login-pass"
            action={
              <Link
                to="/forgot-password"
                className="font-label text-label-sm text-primary hover:underline"
              >
                Forgot password?
              </Link>
            }
          >
            <PasswordInput
              id="login-pass"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (validationError) setValidationError(null);
                if (error) clearError();
              }}
              placeholder="Enter your password"
              autoComplete="current-password"
              required
              disabled={loading}
            />
          </FormField>

          <AlertBanner variant="error" message={displayedError} />

          <label className="flex items-center gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              disabled={loading}
              className="rounded border-outline text-primary focus:ring-primary"
            />
            <span className="font-body text-body-md text-on-surface-variant">
              Remember me on this device
            </span>
          </label>

          <Button type="submit" variant="primary" fullWidth loading={loading}>
            {loading ? 'Signing In...' : 'Sign In'}
          </Button>
        </form>

        <section className="relative overflow-hidden rounded-xl border border-primary/20 bg-gradient-to-br from-primary/10 via-surface-container-low to-secondary-container/40 p-4 shadow-[0_8px_24px_rgba(0,0,0,0.08)]">
          <div className="absolute -right-8 -top-10 h-24 w-24 rounded-full bg-primary/10 blur-2xl" />
          <div className="relative flex items-center justify-between gap-3">
            <div>
              <p className="font-label text-label-sm uppercase tracking-[0.14em] text-primary">
                Demo access
              </p>
              <p className="mt-0.5 font-body text-body-sm text-on-surface-variant">
                Sample workspace · interactive access
              </p>
            </div>
            <span className="rounded-full border border-primary/15 bg-surface-container px-2.5 py-1 font-label text-label-sm text-primary">
              Live preview
            </span>
          </div>

          <div className="relative mt-3 flex flex-col gap-2">
            <div className="flex min-w-0 items-center gap-2 rounded-lg border border-outline/70 bg-surface-container px-3 py-2.5">
              <Mail size={16} className="shrink-0 text-primary" aria-hidden="true" />
              <div className="min-w-0">
                <p className="font-label text-label-sm text-on-surface-variant">Email</p>
                <p className="truncate font-body text-body-sm text-on-surface select-all">
                    demo@bizflow-demo.local
                </p>
              </div>
            </div>
            <div className="flex min-w-0 items-center gap-2 rounded-lg border border-outline/70 bg-surface-container px-3 py-2.5">
              <KeyRound size={16} className="shrink-0 text-primary" aria-hidden="true" />
              <div className="min-w-0">
                <p className="font-label text-label-sm text-on-surface-variant">Password</p>
                <p className="font-body text-body-sm text-on-surface select-all">
                  BizFlowDemo@2027
                </p>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setEmail('demo@bizflow-demo.local');
              setPassword('BizFlowDemo@2027');
              setValidationError(null);
              clearError();
            }}
            className="relative mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 font-label text-label-md text-on-primary shadow-sm transition hover:bg-primary-container hover:text-on-primary-container focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
          >
            Use demo credentials
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        </section>

        <div className="pt-4 border-t border-outline text-center">
          <p className="font-body text-body-md text-on-surface-variant">
            Workspace access is provisioned by your company administrator.
          </p>
        </div>
      </div>
    </AuthLayout>
  );
}
