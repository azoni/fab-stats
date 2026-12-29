import { Home } from "@/components/home/Home";
import { homeNumbers } from "@/lib/community-numbers";

export default function HomePage() {
  return <Home numbers={homeNumbers} />;
}
