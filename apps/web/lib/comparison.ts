import { latestOf } from "./dataset";
export const COMPARE_LIMIT = 5;
export function addCountry(selected: string[], code: string): string[] {
  return !code || selected.includes(code) || selected.length >= COMPARE_LIMIT ? selected : [...selected, code];
}
export function compareObservations(series: Record<string,number>[], common: boolean) {
  const clean = series.map(s=>Object.fromEntries(Object.entries(s).filter(([,v])=>Number.isFinite(v))));
  if (!common) return clean.map(latestOf);
  const same = Object.keys(clean[0]??{}).filter(p=>clean.every(s=>Object.hasOwn(s,p))).sort().at(-1);
  return clean.map(s=>same ? {date:same,value:s[same]} : null);
}

/** One shared zero-based domain per row, retaining direction for negatives. */
export function comparisonBar(values: (number | null)[], value: number) {
  const valid = values.filter((v): v is number => v !== null && Number.isFinite(v));
  const min = Math.min(0, ...valid), max = Math.max(0, ...valid);
  const span = max - min;
  if (!span) return { left: 0, width: 0, zero: 0 };
  return { left: (Math.min(0, value) - min) / span * 100, width: Math.abs(value) / span * 100, zero: -min / span * 100 };
}

/** The calendar is independent of which countries reported an observation. */
export function historicalPeriods(series: Record<string, number>[], freq: "A"|"Q"|"M"|"D") {
  const dates = [...new Set(series.flatMap(s=>Object.keys(s).filter(p=>Number.isFinite(s[p]))))].sort();
  if (!dates.length || freq === "D") return dates;
  const step = freq === "M" ? 12 : freq === "Q" ? 4 : 1;
  const ordinal = (p:string) => Number(p.slice(0,4))*step + (freq==="A" ? 0 : Number(p.slice(freq==="Q"?6:5))-1);
  const start = ordinal(dates[0]), end = ordinal(dates[dates.length-1]);
  return Array.from({length:end-start+1},(_,i)=>{
    const n=start+i, year=Math.floor(n/step), sub=n%step+1;
    return freq==="A"?String(year):freq==="Q"?`${year}-Q${sub}`:`${year}-${String(sub).padStart(2,"0")}`;
  });
}

export function countryDisplayName(country: {iso2:string;name:string}, lang: string) {
  try { return new Intl.DisplayNames([lang], {type:"region",fallback:"none"}).of(country.iso2) ?? country.name; } catch { return country.name; }
}
