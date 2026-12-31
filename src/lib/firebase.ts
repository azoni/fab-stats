import { initializeApp, getApps } from "firebase/app";
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  browserSessionPersistence,
  getAuth,
  indexedDBLocalPersistence,
  initializeAuth,
  type Auth,
  type PopupRedirectResolver,
} from "firebase/auth";
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  getFirestore,
} from "firebase/firestore";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

// Singleton — avoid re-init during HMR
const started = getApps().length > 0;
const app = started ? getApps()[0] : initializeApp(firebaseConfig);

/** Google's hidden frame that signing in with their pop-up needs. Firebase doesn't document these two. */
interface PopupFrame {
  _initialize(auth: Auth): Promise<unknown>;
  /** Phones and Safari: the pop-up only opens right after a click, so the frame has to be there before. */
  readonly _shouldInitProactively: boolean;
}

/** The one that Firebase makes of the class below */
let popup: { frame: PopupFrame; beforeClick: boolean } | undefined;
const keep = (frame: PopupFrame, beforeClick: boolean) => void (popup = { frame, beforeClick });

/**
 * getAuth() loads that frame with every page on phones and in Safari, and only then says who is
 * signed in. That's a second or more, for a pop-up few pages have. Here the frame waits until
 * `prepareGoogleSignIn()`; everything else is as getAuth() does it.
 */
function startAuth(): Auth {
  const Frame = browserPopupRedirectResolver as unknown as new () => PopupFrame;
  class PatientFrame extends Frame {
    constructor() {
      super();
      keep(this, super._shouldInitProactively);
    }
    get _shouldInitProactively() {
      return false;
    }
  }
  return initializeAuth(app, {
    persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence],
    popupRedirectResolver: PatientFrame as unknown as PopupRedirectResolver,
  });
}

const auth = started || typeof window === "undefined" ? getAuth(app) : startAuth();

/** Loads the frame, so that a click on "Continue with Google" opens the pop-up at once. */
function prepareGoogleSignIn() {
  popup?.frame._initialize(auth).catch(() => {});
}

/** For visitors who may sign in later on: the browsers that need the frame before the click get it now. */
function prepareGoogleSignInIfNeeded() {
  if (popup?.beforeClick) prepareGoogleSignIn();
}

// Use persistent local cache with multi-tab support for offline access
const db =
  getApps().length === 1
    ? initializeFirestore(app, {
        ignoreUndefinedProperties: true,
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      })
    : getFirestore(app);

export { app, auth, db, prepareGoogleSignIn, prepareGoogleSignInIfNeeded };
