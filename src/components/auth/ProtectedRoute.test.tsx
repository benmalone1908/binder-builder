import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

const auth = vi.hoisted(() => ({
  value: { user: null, profileLoaded: true, isAdmin: true, hasAccess: true, loading: false } as Record<string, unknown>,
}));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => auth.value }));

import { ProtectedRoute } from "./ProtectedRoute";

function LoginProbe() {
  const location = useLocation();
  return <p>login, from: {JSON.stringify((location.state as { from?: string } | null)?.from ?? null)}</p>;
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/login" element={<LoginProbe />} />
        <Route
          path="/admin/capture"
          element={
            <ProtectedRoute adminOnly>
              <p>capture screen</p>
            </ProtectedRoute>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe("ProtectedRoute", () => {
  it("sends a signed-out visitor to the login page and says where they came from", () => {
    auth.value = { ...auth.value, user: null };
    renderAt("/admin/capture");
    expect(screen.getByText('login, from: "/admin/capture"')).toBeInTheDocument();
  });

  it("shows the page to a signed-in admin", () => {
    auth.value = { ...auth.value, user: { id: "u1" } };
    renderAt("/admin/capture");
    expect(screen.getByText("capture screen")).toBeInTheDocument();
  });
});
