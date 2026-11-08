import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { MySetsProvider } from "@/contexts/MySetsContext";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { AppShell } from "@/components/layout/AppShell";
import SetsIndex from "./pages/SetsIndex";
import SetDetail from "./pages/SetDetail";
import CardSearch from "./pages/CardSearch";
import BrowseLibrary from "./pages/BrowseLibrary";
import Admin from "./pages/Admin";
import Login from "./pages/Login";
import SignUp from "./pages/SignUp";
import ForgotPassword from "./pages/ForgotPassword";
import SubscriptionRequired from "./pages/SubscriptionRequired";
import NotFound from "./pages/NotFound";

const App = () => (
  <TooltipProvider>
    <Toaster />
    <BrowserRouter>
      <AuthProvider>
        <MySetsProvider>
        <Routes>
          {/* Public routes */}
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<SignUp />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/subscription" element={<SubscriptionRequired />} />

          {/* Protected routes */}
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <AppShell>
                  <SetsIndex />
                </AppShell>
              </ProtectedRoute>
            }
          />
          <Route
            path="/sets/:id"
            element={
              <ProtectedRoute>
                <AppShell>
                  <SetDetail />
                </AppShell>
              </ProtectedRoute>
            }
          />
          <Route
            path="/library"
            element={
              <ProtectedRoute>
                <AppShell>
                  <BrowseLibrary />
                </AppShell>
              </ProtectedRoute>
            }
          />
          <Route
            path="/search"
            element={
              <ProtectedRoute>
                <AppShell>
                  <CardSearch />
                </AppShell>
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <ProtectedRoute adminOnly>
                <AppShell>
                  <Admin />
                </AppShell>
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<NotFound />} />
        </Routes>
        </MySetsProvider>
      </AuthProvider>
    </BrowserRouter>
  </TooltipProvider>
);

export default App;
