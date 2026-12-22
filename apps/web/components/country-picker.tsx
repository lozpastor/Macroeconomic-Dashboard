"use client";
import { useId, useState } from "react";
import { Search, Plus } from "lucide-react";
import type { CountryRow } from "@/lib/dataset";
import type { Lang } from "@/lib/i18n";
import { Flag } from "./flag";
import { countryDisplayName } from "@/lib/comparison";

const normalize = (s:string) => s.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase().trim();

export function CountryPicker({countries,selected,onAdd,lang,label}:{countries:CountryRow[];selected:string[];onAdd:(code:string)=>void;lang:Lang;label:string}) {
  const id=useId(), [query,setQuery]=useState(""), [open,setOpen]=useState(false), [active,setActive]=useState(0);
  const localized=(c:CountryRow)=>countryDisplayName(c,lang);
  const results=countries.filter(c=>!selected.includes(c.iso3)&&[c.name,localized(c),c.iso2,c.iso3].some(x=>normalize(x).includes(normalize(query)))).sort((a,b)=>localized(a).localeCompare(localized(b),lang));
  const choose=(code:string)=>{onAdd(code);setQuery("");setActive(0);setOpen(false)};
  const options=results;

  return <div className="relative w-full sm:w-64" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setOpen(false)}}>
    <div className="flex items-center gap-2 rounded-md border border-stone-300 bg-white px-3 py-2 focus-within:border-[#234c3a]">
      <Search size={16} className="shrink-0 text-stone-400"/><input role="combobox" aria-label={label} aria-autocomplete="list" aria-expanded={open} aria-controls={id} aria-activedescendant={open&&options[active]?`${id}-${active}`:undefined} className="min-w-0 flex-1 bg-transparent text-sm outline-none" placeholder={label} value={query} onFocus={()=>setOpen(true)} onClick={()=>setOpen(true)} onChange={e=>{setQuery(e.target.value);setActive(0);setOpen(true)}} onKeyDown={e=>{
        if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();setOpen(true); const next=Math.max(0,Math.min(options.length-1,active+(e.key==="ArrowDown"?1:-1)));setActive(next);document.getElementById(`${id}-${next}`)?.scrollIntoView({block:"nearest"});}
        if(e.key==="Enter"&&open&&options[active]){e.preventDefault();choose(options[active].iso3)}
        if(e.key==="Escape")setOpen(false);
      }}/>
    </div>
    {open&&<div id={id} role="listbox" className="absolute z-30 mt-1 max-h-72 w-full overflow-y-auto rounded-md border border-stone-200 bg-white p-1 shadow-lg">
      {options.map((c,i)=><div id={`${id}-${i}`} role="option" aria-selected={active===i} key={c.iso3} className={`flex cursor-pointer items-center gap-2 rounded px-2 py-2 text-sm ${active===i?"bg-[#e8ebe4]":"hover:bg-stone-100"}`} onMouseEnter={()=>setActive(i)} onMouseDown={e=>e.preventDefault()} onClick={()=>choose(c.iso3)}><Flag iso2={c.iso2} className="h-4 w-6 shrink-0 rounded-sm"/><span className="flex-1">{localized(c)}</span><Plus size={14} className="text-stone-400"/></div>)}
      {!options.length&&<p className="px-3 py-4 text-sm text-stone-500">{lang==="es"?"No hay coincidencias":lang==="zh"?"无匹配结果":"No matches"}</p>}
    </div>}
  </div>;
}
