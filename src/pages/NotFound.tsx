import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { useLocation } from "react-router-dom";
import { useEffect } from "react";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error(
      "404 Error: User attempted to access non-existent route:",
      location.pathname
    );
  }, [location.pathname]);

  return (
    <div className="standalone">
      <main className="ui-panel w-full max-w-lg p-8">
        <PageHeader eyebrow="Error 404" title="Page not found" description="Check the address or return to CodeCrow." />
        <Button asChild className="mt-6"><a href="/">Return to home</a></Button>
      </main>
    </div>
  );
};

export default NotFound;
