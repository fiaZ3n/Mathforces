import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { PageLoader } from './UI';

export function ProtectedRoute() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <PageLoader />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (user.emailVerified === false && location.pathname !== '/verify-required') return <Navigate to="/verify-required" replace />;
  if (user.emailVerified !== false && location.pathname === '/verify-required') return <Navigate to="/app" replace />;
  if (!user.profileCompleted && location.pathname !== '/complete-profile') return <Navigate to="/complete-profile" replace />;
  if (user.profileCompleted && location.pathname === '/complete-profile') return <Navigate to="/app" replace />;
  return <Outlet />;
}

export function AdminRoute() {
  const { user } = useAuth();
  return user?.role === 'admin' ? <Outlet /> : <Navigate to="/app" replace />;
}
