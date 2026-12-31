"use client";

import { useLayoutEffect } from "react";

/** The title of the tab, for a page that learns it from its address or its data. When Next takes over
 *  the page it puts the title of the build into the head once more, so this one has to come after that. */
export function usePageTitle(title: string | undefined) {
  // As a layout effect, it stops watching before the next page's title is in the head
  useLayoutEffect(() => {
    if (!title) return;
    const set = () => {
      if (document.title !== title) document.title = title;
    };
    set();
    const watch = new MutationObserver(set);
    watch.observe(document.head, { childList: true, characterData: true, subtree: true });
    return () => watch.disconnect();
  }, [title]);
}
