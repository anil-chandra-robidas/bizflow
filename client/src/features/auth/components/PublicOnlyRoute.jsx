import { Navigate } from 'react-router-dom';
import { useAuth } from '../../../hooks/useAuth.js';

export default function PublicOnlyRoute({ children, redirectIfSelecting = false }) {
  const { isAuthenticated, sessionChecked, requiresCompanySelection, selectionToken } = useAuth();

  if (!sessionChecked) {
    return (
      <div className="min-h-screen bg-surface flex flex-col items-center justify-center gap-3 px-4">
        <span
          className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin"
          aria-hidden="true"
        />
        <p className="font-body text-body-md text-on-surface-variant">
          Loading BizFlow...
        </p>
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  if (redirectIfSelecting && requiresCompanySelection && selectionToken) {
    return <Navigate to="/select-company" replace />;
  }

  return children;
}
