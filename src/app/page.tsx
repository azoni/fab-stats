import { Home } from "@/components/home/Home";
import { homeNumbers } from "@/lib/community-numbers";
import { getWrappedSeason } from "@/lib/wrapped";

export default function HomePage() {
  // The season of the build: the weekly one takes the invitation away in February
  return <Home numbers={homeNumbers} wrappedYear={getWrappedSeason()} />;
}
