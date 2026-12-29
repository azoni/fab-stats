"use client";

import { AuthGuard, GuardSkeleton } from "@/components/auth/AuthGuard";
import { useAuth } from "@/contexts/AuthContext";
import { useCommunityMeta } from "@/hooks/useCommunityMeta";
import { useCommunityStats } from "@/hooks/useCommunityStats";
import { useLeaderboard } from "@/hooks/useLeaderboard";
import { Dashboard } from "./Dashboard";
import { LoggedOutHome, type HomeNumbers } from "./LoggedOutHome";

/**
 * The page for visitors is in the HTML: search engines and AI assistants read it
 * there, and people see it without waiting for the sign-in check. For players who
 * were signed in on this device, the script in layout.tsx shows the loading view
 * instead (`data-known`, see globals.css).
 */
export function Home({ numbers, wrappedYear }: { numbers: HomeNumbers; wrappedYear: string | null }) {
  const { user, isGuest, loading } = useAuth();

  if (user || isGuest)
    return (
      <AuthGuard>
        <Dashboard />
      </AuthGuard>
    );

  return (
    <>
      <div className={loading ? "for-visitors" : undefined}>
        <VisitorHome numbers={numbers} wrappedYear={wrappedYear} />
      </div>
      {loading && (
        <div className="for-known">
          <GuardSkeleton />
        </div>
      )}
    </>
  );
}

/** Starts with the numbers of the last build, then takes the current ones. */
function VisitorHome({ numbers, wrappedYear }: { numbers: HomeNumbers; wrappedYear: string | null }) {
  const { loading: authLoading } = useAuth();
  const meta = useCommunityMeta(!authLoading);
  const counts = useCommunityStats();
  const { entries, loading } = useLeaderboard("withMe", { compact: true });

  return (
    <LoggedOutHome
      user={null}
      communityMeta={meta.heroStats.length > 0 ? meta : numbers.communityMeta}
      communityCounts={counts.matchCount > 0 ? counts : numbers.communityCounts}
      lbEntries={entries}
      lbLoading={loading}
      wrappedYear={wrappedYear}
    />
  );
}
