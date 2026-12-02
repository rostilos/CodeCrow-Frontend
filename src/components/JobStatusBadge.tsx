import type { ReactNode } from "react";
import { AlertTriangle, CheckCircle, Clock, Loader2, XCircle } from "lucide-react";
import type { JobStatus } from "@/api_service/job/jobApi";
import { Badge } from "@/components/ui/badge";

export const JobStatusBadge = ({ status }: { status: JobStatus }) => {
  const variants: Record<
    JobStatus,
    {
      variant: "default" | "secondary" | "destructive" | "outline";
      icon: ReactNode;
    }
  > = {
    PENDING: { variant: "secondary", icon: <Clock className="h-3 w-3" /> },
    QUEUED: { variant: "secondary", icon: <Clock className="h-3 w-3" /> },
    RUNNING: {
      variant: "default",
      icon: <Loader2 className="h-3 w-3 animate-spin" />,
    },
    COMPLETED: {
      variant: "outline",
      icon: <CheckCircle className="h-3 w-3 text-green-500" />,
    },
    FAILED: { variant: "destructive", icon: <XCircle className="h-3 w-3" /> },
    CANCELLED: {
      variant: "secondary",
      icon: <AlertTriangle className="h-3 w-3" />,
    },
    WAITING: { variant: "secondary", icon: <Clock className="h-3 w-3" /> },
    SKIPPED: {
      variant: "outline",
      icon: <AlertTriangle className="h-3 w-3 text-yellow-500" />,
    },
  };

  const { variant, icon } = variants[status] ?? variants.PENDING;

  return (
    <Badge variant={variant} className="gap-1 whitespace-nowrap">
      {icon}
      {status}
    </Badge>
  );
};
