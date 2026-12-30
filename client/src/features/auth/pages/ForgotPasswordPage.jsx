import { useState } from 'react';
import { Link } from 'react-router-dom';
import AlertBanner from '../../../components/common/AlertBanner.jsx';
import Button from '../../../components/common/Button.jsx';
import FormField from '../../../components/forms/FormField.jsx';
import AuthLayout from '../../../layouts/AuthLayout.jsx';
import { extractApiErrorMessage, forgotPasswordRequest } from '../services/authApi.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();
    setFeedback(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !EMAIL_REGEX.test(trimmedEmail)) {
      setFeedback({
        variant: 'error',
        message: 'Please enter a valid work email address.',
      });
      return;
    }

    setLoading(true);
    try {
      const response = await forgotPasswordRequest({ email: trimmedEmail });
      setFeedback({
        variant: 'success',
        message:
          response?.message ||
          'If an active account matches that email, a secure password reset link has been sent.',
      });
    } catch (error) {
      if (error?.response?.status === 404) {
        setFeedback({
          variant: 'warning',
          message:
            'Self-service password reset is not yet enabled on this server. Please contact your workspace administrator.',
        });
      } else {
        setFeedback({
          variant: 'error',
          message: extractApiErrorMessage(error, 'Unable to process password reset request.'),
        });
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout variant="centered">
      <div className="w-full max-w-md bg-surface-container border border-outline rounded-lg p-6 sm:p-8 shadow-sm flex flex-col gap-6">
        <div className="w-12 h-12 rounded bg-primary-soft text-primary flex items-center justify-center">
          <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
            lock_reset
          </span>
        </div>

        <div className="flex flex-col gap-1.5">
          <h1 className="font-headline text-headline-md text-on-surface">Forgot your password?</h1>
          <p className="font-body text-body-md text-on-surface-variant">
            Enter your work email and we will send a secure password reset link.
          </p>
        </div>

        <form className="flex flex-col gap-5" onSubmit={handleSubmit} noValidate>
          <FormField label="Work email" htmlFor="forgot-email">
            <input
              id="forgot-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (feedback) setFeedback(null);
              }}
              placeholder="you@company.com"
              disabled={loading}
              className="w-full rounded bg-surface-container border border-outline text-on-surface placeholder-on-surface-variant px-3.5 py-2.5 font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary disabled:bg-surface-container-low"
            />
          </FormField>

          <AlertBanner variant={feedback?.variant || 'error'} message={feedback?.message} />

          <Button type="submit" variant="primary" fullWidth loading={loading}>
            {loading ? 'Sending Reset Link...' : 'Send Reset Link'}
          </Button>
        </form>

        <div className="pt-4 border-t border-outline text-center">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 font-label text-label-lg text-on-surface-variant hover:text-on-surface"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              arrow_back
            </span>
            <span>Back to Sign In</span>
          </Link>
        </div>
      </div>
    </AuthLayout>
  );
}
