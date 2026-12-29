import type { Metadata } from "next";

/** The head fields for the picture that Discord, Reddit and others show with a link.
 *  For pages finished at build time; the others get theirs from the edge functions.
 *  A page's `openGraph` replaces the root layout's as a whole, so all of it is here,
 *  except title and description: without them, every page's own ones are used. */
export function sharePicture(path: string, alt: string): Pick<Metadata, "openGraph" | "twitter"> {
  return {
    openGraph: {
      type: "website",
      locale: "en_US",
      url: "./",
      siteName: "FaB Stats",
      images: [{ url: path, width: 1200, height: 630, alt }],
    },
    twitter: { card: "summary_large_image", images: [path] },
  };
}
