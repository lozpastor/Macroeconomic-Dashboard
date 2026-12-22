import type { JSX } from "react";
import * as Flags from "country-flag-icons/react/3x2";

type FlagComponent = (props: { className?: string; title?: string }) => JSX.Element;

const FLAGS = Flags as unknown as Record<string, FlagComponent>;

export function Flag({ iso2, className }: { iso2: string; className?: string }) {
  // Detailed Spanish state flag, rather than the simplified library emblem.
  if (iso2.toUpperCase() === "ES") return <img src={(process.env.NEXT_PUBLIC_BASE_PATH ?? "") + "/flags/es.png"} alt="" className={className} style={{ objectFit: "contain" }} />;
  const Component = FLAGS[iso2.toUpperCase()];
  if (!Component) {
    return <span className={`inline-block bg-stone-200 ${className ?? ""}`} aria-hidden />;
  }
  return <Component className={className} />;
}
