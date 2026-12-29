import type { ReactNode } from "react";
import { AuthGuard } from "@/components/auth/AuthGuard";

/**
 * A page that waits for the sign-in check, with a text below that doesn't. Without it
 * the page's HTML has no words, and a search engine learns nothing about the page.
 * The route has to be public in LayoutShell, or the text waits as well.
 */
export function PageWithText({ page, title, children }: { page: ReactNode; title: string; children: ReactNode }) {
  return (
    <>
      {/* As high as the screen, so the text isn't in view and doesn't jump when the page arrives */}
      <div className="min-h-screen">
        <AuthGuard>{page}</AuthGuard>
      </div>
      <section className="mx-auto mt-12 max-w-3xl space-y-2 border-t border-fab-border/60 pt-5 text-sm leading-6 text-fab-muted">
        <h2 className="text-base font-bold tracking-tight text-fab-text">{title}</h2>
        {children}
      </section>
    </>
  );
}
