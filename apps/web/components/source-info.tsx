import { Info } from "lucide-react";

/** Compact, keyboard-accessible link; hover reveals the source. */
export function SourceInfo({ name, url, label, insideButton = false }: { name: string; url: string; label: string; insideButton?: boolean }) {
  const title = `${label}: ${name}`;
  if (insideButton) return <span className="inline-flex align-middle text-stone-400" title={title} aria-label={title}><Info size={13} aria-hidden="true" /></span>;
  return <a href={url} target="_blank" rel="noreferrer" title={title} aria-label={title} className="inline-flex rounded-full p-0.5 align-middle text-stone-400 hover:text-[#234c3a] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#234c3a]"><Info size={14} aria-hidden="true" /></a>;
}
