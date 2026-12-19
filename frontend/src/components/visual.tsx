"use client";
import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

// Image slot for generated visuals (drop files into public/visuals/).
// The image is preloaded and only shown once it really loads; until then the
// slot shows a themed gradient plus an optional fallback, so nothing looks broken.
export function Visual({ src, alt, className, fallback }: { src: string; alt: string; className?: string; fallback?: ReactNode }) {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    const img = new Image();
    img.onload = () => setOk(true);
    img.src = src;
  }, [src]);
  return (
    <div className={cn("relative overflow-hidden rounded-2xl bg-muted", className)} role="img" aria-label={alt}>
      <div className="absolute inset-0 bg-[radial-gradient(120%_90%_at_15%_10%,color-mix(in_oklab,var(--primary)_22%,transparent),transparent_60%)]" />
      {ok
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={src} alt="" className="relative size-full object-cover animate-in fade-in duration-700" />
        : fallback && <div className="relative grid size-full place-items-center">{fallback}</div>}
    </div>
  );
}
