import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { CAPTURE_PATH } from "@/capture/button";

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: null, signIn: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

import Login from "./Login";

const NOTICE = "Sign in, then go back to the page you were on and click Capture set again.";

function renderLogin(state?: unknown) {
  return render(
    <MemoryRouter
      initialEntries={[{ pathname: "/login", state }]}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <Login />
    </MemoryRouter>,
  );
}

describe("Login", () => {
  it("tells a visitor who came from the capture screen to sign in and capture again", () => {
    renderLogin({ from: CAPTURE_PATH });
    expect(screen.getByText(NOTICE)).toBeInTheDocument();
  });

  it("says nothing extra otherwise", () => {
    renderLogin({ from: "/sets" });
    expect(screen.queryByText(NOTICE)).not.toBeInTheDocument();
  });

  it("says nothing extra when nobody sent the visitor", () => {
    renderLogin();
    expect(screen.queryByText(NOTICE)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign In" })).toBeInTheDocument();
  });
});
