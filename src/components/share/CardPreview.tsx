"use client";
import { useLayoutEffect, useRef, useState, type ReactNode, type Ref } from "react";

/**
 * The card in a share window, as large as the window allows. Share cards have a
 * fixed width, more than a phone has room for. Only this view is scaled down:
 * `ref` is the card at its own size, which the image is made from.
 */
export function CardPreview({ ref, children }: { ref: Ref<HTMLDivElement>; children: ReactNode }) {
  const roomRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const [{ scale, height }, setFit] = useState<{ scale: number; height?: number }>({ scale: 1 });

  useLayoutEffect(() => {
    const room = roomRef.current;
    const card = cardRef.current;
    if (!room || !card) return;
    const fit = () => {
      const scale = Math.min(1, room.clientWidth / card.offsetWidth);
      setFit({ scale, height: card.offsetHeight * scale });
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(room);
    observer.observe(card);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={roomRef} style={{ height }}>
      <div
        ref={cardRef}
        className="mx-auto w-max origin-top-left"
        style={scale < 1 ? { transform: `scale(${scale})` } : undefined}
      >
        <div ref={ref}>{children}</div>
      </div>
    </div>
  );
}
