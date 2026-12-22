import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "./button";

export function PageControls({
  page,
  total,
  onChange,
}: {
  page: number;
  total: number;
  onChange: (page: number) => void;
}) {
  return (
    <nav aria-label="Pagination" className="flex items-center gap-3">
      <Button
        variant="outline"
        size="sm"
        aria-label="Previous"
        disabled={page === 0}
        onClick={() => onChange(page - 1)}
      >
        <ChevronLeft />
        <span className="hidden sm:inline">Previous</span>
      </Button>
      <span className="text-sm tabular-nums text-muted-foreground">
        Page {page + 1} of {total}
      </span>
      <Button
        variant="outline"
        size="sm"
        aria-label="Next"
        disabled={page + 1 >= total}
        onClick={() => onChange(page + 1)}
      >
        <span className="hidden sm:inline">Next</span>
        <ChevronRight />
      </Button>
    </nav>
  );
}
