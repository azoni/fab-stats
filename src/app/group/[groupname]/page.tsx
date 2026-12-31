import type { Metadata } from "next";
import GroupPage from "./GroupPage";

export async function generateStaticParams() {
  return [{ groupname: "_" }];
}

export const metadata: Metadata = {
  // One file serves every address of this kind, so it can't name one as its own. With the home page's
  // address here, the share button of a phone's browser sent people there.
  alternates: null,
  // Whether search engines should list people's own pages is a separate decision; until then they don't.
  robots: { index: false, follow: true },
  title: "Group Profile",
  description:
    "View this group's combined stats and member roster on FaB Stats.",
  openGraph: {
    title: "Group Profile | FaB Stats",
    description:
      "View this group's combined stats and member roster on FaB Stats.",
    images: [{ url: "/og-image.png", width: 1200, height: 630 }],
  },
};

export default async function GroupProfilePage() {
  return <GroupPage />;
}
