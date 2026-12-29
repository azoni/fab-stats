import type { ComponentProps } from "react";

/**
 * A bookmarklet to drag to the bookmarks bar. React doesn't let a `javascript:` address into
 * `href` and puts one there that does nothing, so the element gets it directly.
 */
export function BookmarkletLink({ code, ...props }: Omit<ComponentProps<"a">, "href" | "ref" | "onClick"> & { code: string }) {
  return <a {...props} href="#" ref={(node) => node?.setAttribute("href", code)} onClick={(e) => e.preventDefault()} />;
}
