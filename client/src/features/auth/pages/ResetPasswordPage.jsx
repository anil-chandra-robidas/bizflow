import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import AlertBanner from '../../../components/common/AlertBanner.jsx';
import Button from '../../../components/common/Button.jsx';
import FormField from '../../../components/forms/FormField.jsx';
import PasswordInput from '../../../components/forms/PasswordInput.jsx';
import AuthLayout from '../../../layouts/AuthLayout.jsx';
import { extractApiErrorMessage, resetPasswordRequest } from '../services/authApi.js';

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const resetToken = searchParams.get('token')?.trim() || '';

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [completed, setCompleted] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setFeedback(null);

    if (!resetToken) {
      setFeedback({
        variant: 'error',
        message: 'Reset token is missing or invalid. Please request a new password reset link.',
      });
      return;
    }

    if (password.length < 8) {
      setFeedback({
        variant: 'error',
        message: 'New password must be at least 8 characters long.',
      });
      return;
    }

    if (password !== confirmPassword) {
      setFeedback({
        variant: 'error',
        message: 'Password confirmation does not match.',
      });
      return;
    }

    setLoading(true);
    try {
      const response = await resetPasswordRequest({
        token: resetToken,
        password,
        confirmPassword,
      });
      setCompleted(true);
      setFeedback({
        variant: 'success',
        message: response?.message || 'Your password has been updated. You can now sign in.',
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
          message: extractApiErrorMessage(error, 'Unable to update password. Please try again.'),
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
            key
          </span>
        </div>

        <div className="flex flex-col gap-1.5">
          <h1 className="font-headline text-headline-md text-on-surface">Set new password</h1>
          <p className="font-body text-body-md text-on-surface-variant">
            Create a strong password for your BizFlow enterprise account.
          </p>
        </div>

        {!resetToken && (
          <AlertBanner
            variant="warning"
            message="Reset token is missing from the link. Please request a new password reset link."
          />
        )}

        <form className="flex flex-col gap-5" onSubmit={handleSubmit} noValidate>
          <FormField label="New password" htmlFor="reset-new-password">
            <PasswordInput
              id="reset-new-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (feedback) setFeedback(null);
              }}
              placeholder="Min. 8 characters"
              autoComplete="new-password"
              required
              disabled={loading || !resetToken || completed}
            />
          </FormField>

          <FormField label="Confirm new password" htmlFor="reset-confirm-password">
            <PasswordInput
              id="reset-confirm-password"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                if (feedback) setFeedback(null);
              }}
              placeholder="Repeat new password"
              autoComplete="new-password"
              required
              disabled={loading || !resetToken || completed}
            />
          </FormField>

          <AlertBanner variant={feedback?.variant || 'error'} message={feedback?.message} />

          <Button
            type="submit"
            variant="primary"
            fullWidth
            loading={loading}
            disabled={!resetToken || completed}
          >
            {loading ? 'Updating Password...' : 'Update Password'}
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
