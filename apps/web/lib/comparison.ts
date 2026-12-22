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
