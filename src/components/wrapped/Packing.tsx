import { packFonts } from "./pack/fonts";

/** Where a pack is about to be. As plain HTML, because on `/wrapped` it already has to be there
 *  before the page's code is. `out` is the way back. */
export function Packing({ id, className, out }: { id?: string; className: string; out: React.ReactNode }) {
  return (
    <div
      id={id}
      className={`${packFonts} fixed inset-0 z-[70] items-center justify-center bg-[#050403] p-6 ${className}`}
    >
      <PackingText />
      <div className="absolute right-2 top-2 [&>*]:block [&>*]:p-3 [&>*]:text-[#c2b18f]">{out}</div>
    </div>
  );
}

export function PackingText() {
  return (
    <p className="animate-pulse select-none text-center font-[family-name:var(--font-pack-title),Georgia,serif] text-[1.7rem] font-bold text-[#f4ead2]">
      Packing your cards
    </p>
  );
}
