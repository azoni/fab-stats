import { buildOptimizedImageUrl } from "@/lib/profile-backgrounds";
import { PACK_PICTURE } from "./pictures";

/** The example pack in the corner of a card, for players without one of their own */
export function StillPack() {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={buildOptimizedImageUrl(PACK_PICTURE.src, 330, 80)}
      alt=""
      width={PACK_PICTURE.width}
      height={PACK_PICTURE.height}
      className="absolute left-2.5 top-2 h-auto w-full max-w-none sm:left-4"
    />
  );
}
