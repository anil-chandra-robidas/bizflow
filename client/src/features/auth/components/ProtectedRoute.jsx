import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../../hooks/useAuth.js';

export default function ProtectedRoute({ children, requiredPermission = null, inline = false }) {
  const location = useLocation();
  const {
    isAuthenticated,
    sessionChecked,
    requiresCompanySelection,
    selectionToken,
    hasPermission,
  } = useAuth();

  if (!sessionChecked) {
    return (
      <div className="min-h-screen bg-surface flex flex-col items-center justify-center gap-3 px-4">
        <span
          className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin"
          aria-hidden="true"
        />
        <p className="font-body text-body-md text-on-surface-variant">
          Verifying workspace session...
        </p>
      </div>
    );
  }

  if (!isAuthenticated) {
    if (requiresCompanySelection && selectionToken) {
      return <Navigate to="/select-company" state={{ from: location }} replace />;
    }
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (requiredPermission && !hasPermission(requiredPermission)) {
    return (
      <div
        className={
          inline
            ? 'py-16 flex items-center justify-center px-4'
            : 'min-h-screen bg-surface flex items-center justify-center px-4'
        }
      >
        <div className="max-w-md w-full bg-surface-container border border-outline rounded-lg p-8 shadow-sm text-center flex flex-col gap-3">
          <span className="material-symbols-outlined text-headline-lg text-danger mx-auto">
            gpp_bad
          </span>
          <h1 className="font-headline text-headline-md text-on-surface">Access Restricted</h1>
          <p className="font-body text-body-md text-on-surface-variant">
            Your active role does not have permission to view this resource.
          </p>
        </div>
      </div>
    );
  }

  return children;
}
