import { ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface TwoPaneProps {
  left: ReactNode;
  right: ReactNode;
  collapsed: boolean;
  onToggleCollapsed(): void;
}

export function TwoPane({ left, right, collapsed, onToggleCollapsed }: TwoPaneProps) {
  return (
    <div className="flex h-full min-h-0">
      <aside
        className={cn(
          "flex shrink-0 flex-col border-r transition-[width] duration-150",
          collapsed ? "w-10" : "w-72",
        )}
      >
        <div className="flex shrink-0 justify-end p-1">
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={onToggleCollapsed}
            aria-label={collapsed ? "Expand set list" : "Collapse set list"}
            aria-expanded={!collapsed}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </Button>
        </div>
        {/* Hidden rather than unmounted so the filter text survives a collapse. */}
        <div className={cn("min-h-0 flex-1 overflow-y-auto", collapsed && "hidden")}>{left}</div>
      </aside>
      <section className="min-h-0 min-w-0 flex-1 overflow-auto p-6">{right}</section>
    </div>
  );
}
