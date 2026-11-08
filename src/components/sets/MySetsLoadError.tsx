import { Button } from "@/components/ui/button";

interface MySetsLoadErrorProps {
  message: string;
  onRetry(): void;
}

export function MySetsLoadError({ message, onRetry }: MySetsLoadErrorProps) {
  return (
    <div role="alert" className="flex flex-col items-center justify-center gap-3 py-16 text-center">
      <p className="text-lg font-semibold">{message}</p>
      <p className="text-sm text-muted-foreground">Check your connection and try again.</p>
      <Button variant="outline" size="sm" onClick={onRetry}>
        Retry
      </Button>
    </div>
  );
}
