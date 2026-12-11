/** TCGplayer's scan of a card (portrait, card-ratio), or "" without a product id.
 *  The host must stay listed in `img-src` in netlify.toml's CSP. */
export function tcgplayerImage(productId: string | undefined): string {
  return productId ? `https://tcgplayer-cdn.tcgplayer.com/product/${productId}_in_1000x1000.jpg` : "";
}

/** The card-art CDN the site used until it disappeared in late 2026. Saved tier
 *  lists still carry its URLs; they can never load, so skip straight past them. */
const RETIRED_IMAGE_HOST = "d2wlb52bya4y8z.cloudfront.net";

export function isRetiredImageUrl(url: string): boolean {
  return url.includes(RETIRED_IMAGE_HOST);
}
