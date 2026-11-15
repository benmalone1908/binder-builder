import { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";

interface ProtectedRouteProps {
  children: ReactNode;
  adminOnly?: boolean;
}

export function ProtectedRoute({ children, adminOnly = false }: ProtectedRouteProps) {
  const { user, profileLoaded, isAdmin, hasAccess, loading } = useAuth();
  const location = useLocation();

  // Wait for both auth and profile fetch to complete before making access decisions
  if (loading || (user && !profileLoaded)) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="text-muted-foreground">Loading...</div>
      </div>
    );
  }

  // The login page reads where the visitor was headed, to explain a lost capture.
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (!hasAccess) return <Navigate to="/subscription" replace />;
  if (adminOnly && !isAdmin) return <Navigate to="/" replace />;

  return <>{children}</>;
}
