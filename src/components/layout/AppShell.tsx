import { ReactNode, useMemo } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { LogOut, AlertTriangle } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface AppShellProps {
  children: ReactNode;
  headerSlot?: ReactNode;
  // Pages that manage their own panes and scrolling opt out of main's padding and scroll.
  fullBleed?: boolean;
}

const navLinkClass = (isActive: boolean) =>
  cn(
    "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
    isActive
      ? "bg-accent text-accent-foreground"
      : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
  );

export function AppShell({ children, headerSlot, fullBleed = false }: AppShellProps) {
  const { isAdmin, profile, signOut } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  // Set detail pages belong to All sets, which NavLink's own matching can't express.
  const allSetsActive = pathname === "/sets" || pathname.startsWith("/sets/");

  const trialDaysRemaining = useMemo(() => {
    if (!profile) return null;
    if (profile.subscription_status !== "trial") return null;
    if (!profile.trial_ends_at) return null;
    const diff = new Date(profile.trial_ends_at).getTime() - Date.now();
    return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
  }, [profile]);

  async function handleSignOut() {
    await signOut();
    navigate("/login");
  }

  return (
    <div className="flex h-screen flex-col">
      <header className="flex h-14 shrink-0 items-center gap-6 border-b px-4">
        <img src="/image.png" alt="Bindered logo" className="h-8" />
        <nav className="flex items-center gap-1">
          <NavLink to="/" end className={({ isActive }) => navLinkClass(isActive)}>
            Home
          </NavLink>
          {/* Plain Link: NavLink only sets aria-current from its own route matching, which can't cover /sets/*. */}
          <Link
            to="/sets"
            aria-current={allSetsActive ? "page" : undefined}
            className={navLinkClass(allSetsActive)}
          >
            All sets
          </Link>
          <NavLink to="/library" className={({ isActive }) => navLinkClass(isActive)}>
            Library
          </NavLink>
          {isAdmin && (
            <NavLink to="/admin" className={({ isActive }) => navLinkClass(isActive)}>
              Admin
            </NavLink>
          )}
        </nav>
        <div className="flex flex-1 items-center">{headerSlot}</div>
        <div className="flex items-center gap-3">
          {profile && (
            <span className="truncate text-xs text-muted-foreground">{profile.email}</span>
          )}
          <Button variant="ghost" size="sm" onClick={handleSignOut}>
            <LogOut className="mr-2 h-4 w-4" />
            Sign out
          </Button>
        </div>
      </header>
      {trialDaysRemaining !== null && trialDaysRemaining <= 7 && (
        <div className={cn(
          "flex items-center gap-2 px-4 py-2 text-sm font-medium border-b",
          trialDaysRemaining <= 1
            ? "bg-red-50 text-red-800 border-red-200"
            : trialDaysRemaining <= 3
              ? "bg-amber-50 text-amber-800 border-amber-200"
              : "bg-blue-50 text-blue-800 border-blue-200"
        )}>
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {trialDaysRemaining === 0
            ? "Your free trial expires today."
            : trialDaysRemaining === 1
              ? "Your free trial expires tomorrow."
              : `Your free trial expires in ${trialDaysRemaining} days.`}
        </div>
      )}
      {/* Stacked-content pages rely on main for scroll and padding; full-bleed pages fill it exactly. */}
      <main className={cn("flex-1 min-h-0", fullBleed ? "overflow-hidden" : "overflow-auto p-6")}>
        {children}
      </main>
    </div>
  );
}
