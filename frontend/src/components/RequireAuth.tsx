import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

/**
 * Route guard for pages that should require a (fake) logged-in session --
 * Voyage Setup and Results. Redirects to /login, remembering the page the
 * visitor was trying to reach in router state so Login can send them back
 * after the fake sign-in.
 */
export default function RequireAuth({ children }: { children: ReactNode }) {
  const { isLoggedIn } = useAuth();
  const location = useLocation();

  if (!isLoggedIn) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  return <>{children}</>;
}
