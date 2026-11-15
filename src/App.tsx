import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { MySetsProvider } from "@/contexts/MySetsContext";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { AppShell } from "@/components/layout/AppShell";
import Home from "./pages/Home";
import MySets from "./pages/MySets";
import { FindCard } from "@/components/search/FindCard";
import Library from "./pages/Library";
import Admin from "./pages/Admin";
import AdminCapture from "./pages/AdminCapture";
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
          {/* Home's own search is the page, so the header search would only repeat it. */}
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <AppShell>
                  <Home />
                </AppShell>
              </ProtectedRoute>
            }
          />
          <Route
            path="/sets"
            element={
              <ProtectedRoute>
                <AppShell fullBleed headerSlot={<FindCard />}>
                  <MySets />
                </AppShell>
              </ProtectedRoute>
            }
          />
          <Route
            path="/sets/:id"
            element={
              <ProtectedRoute>
                <AppShell fullBleed headerSlot={<FindCard />}>
                  <MySets />
                </AppShell>
              </ProtectedRoute>
            }
          />
          <Route
            path="/library"
            element={
              <ProtectedRoute>
                <AppShell fullBleed headerSlot={<FindCard />}>
                  <Library />
                </AppShell>
              </ProtectedRoute>
            }
          />
          <Route
            path="/library/:id"
            element={
              <ProtectedRoute>
                <AppShell fullBleed headerSlot={<FindCard />}>
                  <Library />
                </AppShell>
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <ProtectedRoute adminOnly>
                <AppShell headerSlot={<FindCard />}>
                  <Admin />
                </AppShell>
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/capture"
            element={
              // No AppShell: the Capture set button opens this route as a compact window of its own.
              <ProtectedRoute adminOnly>
                <AdminCapture />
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
