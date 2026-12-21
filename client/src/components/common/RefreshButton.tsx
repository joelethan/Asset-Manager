import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Reloads a table's data. The icon spins while the reload is running. */
export function RefreshButton({
  onRefresh,
  refreshing = false,
  label = "Refresh",
  className = "",
}: {
  onRefresh: () => unknown;
  refreshing?: boolean;
  label?: string;
  className?: string;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className={`text-slate-600 ${className}`}
      onClick={() => void onRefresh()}
      disabled={refreshing}
      aria-busy={refreshing}
      title="Load the latest data"
    >
      <RefreshCw className={`mr-2 h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
      {refreshing ? "Refreshing…" : label}
    </Button>
  );
}
