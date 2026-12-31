/** Reads how often links to players' Wrapped foils were opened. `netlify/functions/wrapped-visit.mts`
 *  counts it. Only admins may read it. */
import { doc, getDoc } from "firebase/firestore";
import { db } from "./firebase";
import { getDateOffset } from "./games/date";
import { LINK_VISITS, visitDay } from "./wrapped-link";

/** Each of the last days, today at the end */
export async function getLinkVisits(days: number): Promise<{ date: string; total: number }[]> {
  const visits = ((await getDoc(doc(db, LINK_VISITS))).data() ?? {}) as Record<string, number>;
  const today = visitDay(new Date());
  return Array.from({ length: days }, (_, i) => {
    const date = getDateOffset(today, i - days + 1);
    return { date, total: visits[date] ?? 0 };
  });
}
