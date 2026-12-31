/** Firebase doesn't start without these. No test asks the real database for anything. */
process.env.NEXT_PUBLIC_FIREBASE_API_KEY = "test";
process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = "demo";

export {};
