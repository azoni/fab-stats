/** Where a pack is about to be. As plain HTML, because on `/wrapped` it already has to be there
 *  before the page's code is. `out` is the way back. */
export function Packing({ id, className, out }: { id?: string; className: string; out: React.ReactNode }) {
  return (
    <div id={id} className={`fixed inset-0 z-[70] items-center justify-center bg-[#080604] p-6 ${className}`}>
      <PackingText />
      <div className="absolute right-2 top-2 [&>*]:block [&>*]:p-3 [&>*]:text-[#d9c8ab]">{out}</div>
    </div>
  );
}

export function PackingText() {
  return (
    <p className="animate-pulse select-none bg-gradient-to-b from-[#fff0c2] via-[#f3c765] to-[#ffdf97] bg-clip-text text-center font-[family-name:var(--font-cinzel),Georgia,serif] text-2xl font-extrabold text-transparent">
      Packing your cards
    </p>
  );
}
