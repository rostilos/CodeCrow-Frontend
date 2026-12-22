import { Skeleton } from "./skeleton";

export function PageSkeleton() {
  return (
    <div className="app-page" role="status">
      <span className="sr-only">Loading</span>
      <Skeleton className="h-9 w-52" />
      <Skeleton className="h-4 w-full max-w-md" />
      <div className="grid gap-5 md:grid-cols-2">
        <Skeleton className="h-44" />
        <Skeleton className="h-44" />
      </div>
    </div>
  );
}
