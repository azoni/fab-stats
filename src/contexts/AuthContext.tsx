"use client";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useMemo,
  useRef,
  useCallback,
  type ReactNode,
} from "react";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  signOut as firebaseSignOut,
  sendPasswordResetEmail,
  sendEmailVerification,
  type User,
  type ActionCodeSettings,
} from "firebase/auth";
import { toast } from "sonner";
import { auth, prepareGoogleSignInIfNeeded } from "@/lib/firebase";
import { getMatchesByUserId, getProfile, importMatchesFirestore, waitForProfile } from "@/lib/firestore-storage";
import { forgetForGem, passToAccount } from "@/lib/gem-update-state";
import { loadMatches } from "@/lib/match-store";
import { checkIsAdmin } from "@/lib/admin-check";
import { setActivityUsername } from "@/lib/activity-log";
import { getAllMatches, clearAllData } from "@/lib/storage";
import type { UserProfile } from "@/types";

const googleProvider = new GoogleAuthProvider();
const GUEST_KEY = "fab-stats-guest-mode";

/** Pages about the player's own matches, and the sign-in page, which leads to one. They only appear
 *  once the profile is there, so the list is asked for at the same time and not after it. */
const ABOUT_MATCHES =
  /^\/(events|matches|opponents|trends|tournament-stats|wrapped|share-stats|import|login)?\/?$/;

const emailActionSettings: ActionCodeSettings = {
  url: "https://www.fabstats.net/login",
  handleCodeInApp: false,
};

interface AuthContextType {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  needsSetup: boolean;
  isGuest: boolean;
  isAdmin: boolean;
  enterGuestMode: () => void;
  refreshProfile: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

/** Stays on screen until the profile is there. */
const showProfileTrouble = () =>
  void toast.error("Your profile can't be loaded. Check your connection, we keep trying.", {
    id: "profile-trouble",
    duration: Infinity,
  });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileLoading, setProfileLoading] = useState(true);
  const [isGuest, setIsGuest] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const isGuestRef = useRef(false);

  // Restore guest mode from localStorage on mount
  useEffect(() => {
    if (typeof window !== "undefined" && localStorage.getItem(GUEST_KEY) === "true") {
      setIsGuest(true);
      isGuestRef.current = true;
    }
  }, []);

  const enterGuestMode = useCallback(() => {
    localStorage.setItem(GUEST_KEY, "true");
    setIsGuest(true);
    isGuestRef.current = true;
    setLoading(false);
  }, []);

  // Listen to auth state — fetch profile + admin in parallel immediately
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      // Somebody can sign in while another one still is: nobody gets the other's profile
      setProfile((p) => (p?.uid === u?.uid ? p : null));
      // From here on "no profile" means "not read yet", also while guest data is moved
      if (u) setProfileLoading(true);

      // Migrate guest data to Firestore when user signs in. This must NEVER throw
      // out of the auth callback: a failed import used to reject before the
      // setLoading(false) below ran, leaving AuthGuard on a permanent spinner at
      // the exact moment a guest converts to an account. On failure we keep the
      // guest data in localStorage (nothing lost — they can retry the import) and
      // fall through to the normal profile fetch.
      if (u && isGuestRef.current) {
        try {
          const localMatches = getAllMatches();
          if (localMatches.length > 0) {
            const { toCount } = await importMatchesFirestore(u.uid, localMatches);
            // Count the migrated matches into the community matchup aggregates —
            // guest-mode matches were never incremented, but every delete path
            // decrements, so skipping this would let later deletes subtract
            // tallies that were never added.
            if (toCount.length > 0) {
              const { updateCommunityHeroMatchups } = await import("@/lib/hero-matchups");
              updateCommunityHeroMatchups(u.uid, toCount).catch(() => {});
            }
            passToAccount(u.uid);
          }
          clearAllData();
          forgetForGem("guest");
          localStorage.removeItem(GUEST_KEY);
        } catch (err) {
          console.error("Guest → account data migration failed; keeping local data:", err);
        } finally {
          setIsGuest(false);
          isGuestRef.current = false;
        }
      }

      if (!u) {
        setProfile(null);
        setIsAdmin(false);
        setProfileLoading(false);
        setLoading(false);
        setActivityUsername(null);
        toast.dismiss("profile-trouble");
        return;
      }

      if (ABOUT_MATCHES.test(window.location.pathname)) loadMatches(u.uid, getMatchesByUserId).catch(() => {});

      // Run profile fetch + admin check concurrently (no extra render cycle)
      const [p, admin] = await Promise.all([
        waitForProfile(u.uid, showProfileTrouble),
        u.email ? checkIsAdmin(u.email).catch(() => false) : false,
      ]);
      toast.dismiss("profile-trouble");
      if (auth.currentUser?.uid !== u.uid) return; // signed out or switched while waiting

      setProfile(p);
      setActivityUsername(p?.username ?? null);
      setIsAdmin(admin);
      setProfileLoading(false);
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  // Nobody is signed in: once the page has settled, get ready for the case that they want to
  const signedOut = !loading && !user;
  useEffect(() => {
    if (!signedOut) return;
    const later = setTimeout(prepareGoogleSignInIfNeeded, 3000);
    return () => clearTimeout(later);
  }, [signedOut]);

  const refreshProfile = useCallback(async () => {
    if (!user) return;
    const p = await getProfile(user.uid);
    setProfile(p);
    setActivityUsername(p?.username ?? null);
  }, [user]);

  const needsSetup = !!user && !profileLoading && !profile;

  const signIn = useCallback(async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email, password);
  }, []);

  const signUp = useCallback(async (email: string, password: string) => {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    sendEmailVerification(cred.user, emailActionSettings).catch(() => {});
  }, []);

  const signInWithGoogle = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email, emailActionSettings);
  }, []);

  const signOut = useCallback(async () => {
    localStorage.removeItem(GUEST_KEY);
    setIsGuest(false);
    isGuestRef.current = false;
    await firebaseSignOut(auth);
  }, []);

  const combinedLoading = loading || profileLoading;

  const value = useMemo(() => ({
    user,
    profile,
    loading: combinedLoading,
    needsSetup,
    isGuest,
    isAdmin,
    enterGuestMode,
    refreshProfile,
    signIn,
    signUp,
    signInWithGoogle,
    signOut,
    resetPassword,
  }), [user, profile, combinedLoading, needsSetup, isGuest, isAdmin, enterGuestMode, refreshProfile, signIn, signUp, signInWithGoogle, signOut, resetPassword]);

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
