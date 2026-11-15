import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const auth = vi.hoisted(() => ({
  value: {} as Record<string, unknown>,
}));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => auth.value,
}));

import { AppShell } from "./AppShell";

const daysFromNow = (d: number) =>
  new Date(Date.now() + d * 24 * 60 * 60 * 1000).toISOString();

function setAuth(overrides: Record<string, unknown> = {}) {
  auth.value = {
    isAdmin: false,
    signOut: vi.fn(),
    profile: {
      email: "ben@example.com",
      subscription_status: "active",
      trial_ends_at: null,
    },
    ...overrides,
  };
}

const renderShell = (path = "/") =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppShell headerSlot={<span>slot</span>}>
        <p>page body</p>
      </AppShell>
    </MemoryRouter>,
  );

describe("AppShell", () => {
  beforeEach(() => setAuth());

  it("renders Home, All sets and Library links plus children, slot, email", () => {
    renderShell();
    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "All sets" })).toHaveAttribute("href", "/sets");
    expect(screen.getByRole("link", { name: "All sets" })).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("link", { name: "Library" })).toHaveAttribute("href", "/library");
    expect(screen.getByText("page body")).toBeInTheDocument();
    expect(screen.getByText("slot")).toBeInTheDocument();
    expect(screen.getByText("ben@example.com")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /sign out/i })).toBeInTheDocument();
  });

  it("does not render Admin or Card Search links for non-admins", () => {
    renderShell();
    expect(screen.queryByRole("link", { name: "Admin" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /card search/i })).not.toBeInTheDocument();
  });

  it("renders the Admin link for admins", () => {
    setAuth({ isAdmin: true });
    renderShell();
    expect(screen.getByRole("link", { name: "Admin" })).toHaveAttribute("href", "/admin");
  });

  it("marks All sets active on /sets and /sets/*, but not Home or Library", () => {
    renderShell("/sets/abc");
    expect(screen.getByRole("link", { name: "All sets" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Home" })).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("link", { name: "Library" })).not.toHaveAttribute("aria-current");
  });

  it("shows the amber trial banner with 3 days remaining", () => {
    setAuth({
      profile: {
        email: "ben@example.com",
        subscription_status: "trial",
        trial_ends_at: daysFromNow(2.5),
      },
    });
    renderShell();
    const banner = screen.getByText("Your free trial expires in 3 days.");
    expect(banner.className).toContain("bg-amber-50");
  });

  it("pads and scrolls main by default; fullBleed hands both to the page", () => {
    const { unmount } = renderShell();
    expect(screen.getByRole("main").className).toContain("overflow-auto");
    expect(screen.getByRole("main").className).toContain("p-6");
    unmount();
    render(
      <MemoryRouter>
        <AppShell fullBleed>
          <p>panes</p>
        </AppShell>
      </MemoryRouter>,
    );
    expect(screen.getByRole("main").className).toContain("overflow-hidden");
    expect(screen.getByRole("main").className).not.toContain("p-6");
  });

  it("shows no banner for non-trial users", () => {
    renderShell();
    expect(screen.queryByText(/free trial/i)).not.toBeInTheDocument();
  });
});
