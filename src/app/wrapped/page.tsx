import ranks from "@/lib/generated/wrapped-2026.json";
import { getWrappedSeason } from "@/lib/wrapped";
import { WrappedPageContent } from "./WrappedPageContent";

export default function WrappedPage() {
  // The year of the build, so the page starts with the text that is in its HTML
  return <WrappedPageContent season={getWrappedSeason()} players={ranks.players} />;
}
