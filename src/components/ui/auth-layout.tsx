import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { CodeCrowLogo } from "@/components/CodeCrowLogo";
import { ThemeToggle } from "@/components/ThemeToggle";

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col">
      <header className="flex items-center justify-between px-5 lg:justify-end py-5 sm:px-10">
        <Link to="/" className="lg:hidden">
          <CodeCrowLogo size="sm" />
        </Link>
        <ThemeToggle />
      </header>
      <main className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-14 px-4 pb-16 sm:px-10 lg:grid-cols-2">
        <div className="hidden lg:block">
          <Link to="/" className="mb-8 inline-flex rounded-lg" aria-label="CodeCrow home">
            <CodeCrowLogo size="xl" className="gap-4 [&_img]:size-24 [&>span]:text-4xl" />
          </Link>
          <h2 className="max-w-md text-5xl font-bold !tracking-[-.05em]">
            Code review in context.
          </h2>
          <p className="mt-5 max-w-sm text-base leading-relaxed text-muted-foreground">
            Review pull requests, investigate findings and track fixes across your repositories.
          </p>
        </div>
        <div className="mx-auto w-full min-w-0 max-w-[28rem]">{children}</div>
      </main>
    </div>
  );
}
