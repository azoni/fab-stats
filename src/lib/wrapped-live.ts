import { doc, getDoc } from "firebase/firestore";
import { db } from "./firebase";
import type { WrappedRanks } from "./wrapped-cards";

/** The comparison as it was counted last. `netlify/functions/lib/wrapped-count.ts` writes it. */
export async function readLiveRanks(year: string): Promise<WrappedRanks | null> {
  const found = (await getDoc(doc(db, "community", `_wrapped_${year}`))).data() as { data: string } | undefined;
  return found ? JSON.parse(found.data) : null;
}
