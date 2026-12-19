import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  statusBadgeClass,
  type StatusTone,
} from "@/lib/status-styles";

export function StatusBadge({
  status,
  tone,
  compact,
  className,
}: {
  status: string;
  tone?: StatusTone;
  compact?: boolean;
  className?: string;
}) {
  return (
    <Badge
      variant="secondary"
      className={cn(statusBadgeClass(status, { tone, compact }), className)}
    >
      {status}
    </Badge>
  );
}
