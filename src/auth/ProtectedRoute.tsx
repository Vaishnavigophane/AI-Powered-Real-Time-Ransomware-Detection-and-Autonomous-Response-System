import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "./AuthContext";
import type { AuthUser } from "../services/auth";

export default function ProtectedRoute({ roles }: { roles?: AuthUser["role"][] }) {
  const { isAuthenticated, loading, user } = useAuth();
  const location = useLocation();

  if (loading) {
    return <div className="flex h-screen w-full items-center justify-center bg-base-900 text-sm text-ink-500">Verifying session...</div>;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (roles && (!user || !roles.includes(user.role))) {
    return <div role="alert" className="flex h-screen items-center justify-center bg-base-900 px-6 text-sm text-danger">Your role does not have access to this page.</div>;
  }

  return <Outlet />;
}
