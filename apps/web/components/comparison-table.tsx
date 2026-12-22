"use client";
import { useRef, type ReactNode } from "react";
import type { CountryRow } from "@/lib/dataset";
import type { Lang } from "@/lib/i18n";
import { countryDisplayName } from "@/lib/comparison";
import { Flag } from "./flag";
import { countryColors } from "@/lib/comparison";

/** Two synchronized horizontal viewports keep the compact header sticky to the
 * page, rather than trapping it inside the table's horizontal scroll area. */
export function ComparisonTable({countries,lang,indicator,children}:{countries:CountryRow[];lang:Lang;indicator:string;children:ReactNode}){
 const head=useRef<HTMLDivElement>(null), body=useRef<HTMLDivElement>(null);
 const sync=(from:HTMLDivElement,to:HTMLDivElement|null)=>{if(to&&to.scrollLeft!==from.scrollLeft)to.scrollLeft=from.scrollLeft};
 const indicatorWidth="clamp(132px, 28vw, 190px)";
 const width={minWidth:`calc(${indicatorWidth} + ${countries.length*148}px)`};
 const cols=()=> <colgroup><col style={{width:indicatorWidth}}/>{countries.map(c=><col key={c.iso3}/>)}</colgroup>;
 const headings=(compact:boolean)=><thead className={compact?undefined:"sr-only"}><tr className="bg-stone-100">
  <th scope="col" className="sticky left-0 z-10 border-b border-stone-200 bg-stone-100 px-3 py-2 text-left text-xs font-semibold">{indicator}</th>
  {countries.map((c,i)=><th key={c.iso3} scope="col" className="border-b border-l border-stone-200 px-2 py-2 text-center" style={{borderTop:"2px solid "+countryColors[i]}}>
   <div className="flex items-center justify-center gap-1.5"><Flag iso2={c.iso2} className="h-4 w-6 shrink-0 rounded-sm"/><span className="min-w-0 break-words text-xs font-semibold" title={countryDisplayName(c,lang)}>{countryDisplayName(c,lang)}</span></div>
  </th>)}
 </tr></thead>;
 return <div className="relative rounded-md border border-stone-200 bg-white">
  <div className="sticky top-0 z-20 rounded-t-md bg-stone-100 shadow-sm" aria-hidden="true">
   <div ref={head} onScroll={e=>sync(e.currentTarget,body.current)} className="overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
    <table className="w-full table-fixed border-collapse" style={width}>{cols()}{headings(true)}</table>
   </div>
  </div>
  <div ref={body} onScroll={e=>sync(e.currentTarget,head.current)} className="overflow-x-auto rounded-b-md">
   <table className="w-full table-fixed border-collapse text-sm" style={width}>{cols()}{headings(false)}{children}</table>
  </div>
 </div>;
}
