import type { CountryRow, Dataset } from "./dataset";
export type GapfillMetric="cpi"|"cpiCore";
export type GapfillObservation={value:number;source:string};
export type GapfillSnapshot={updatedAt:string;observations:Record<string,Partial<Record<GapfillMetric,Record<string,GapfillObservation>>>>;sources:Record<string,{name:string;url:string}>};
export function applyObservedGaps(data:Dataset,snapshot:GapfillSnapshot){
 const periods=new Set(data.periods.M);
 for(const country of data.countries){
  const observations=snapshot.observations?.[country.iso3];
  if(!observations)continue;
  for(const metric of ["cpi","cpiCore"] as const){
   for(const [period,obs] of Object.entries(observations[metric]??{})){
    if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)||!Number.isFinite(obs.value)||!snapshot.sources[obs.source])continue;
    const series=(country.series[metric]??={});
    const monthly=(series.M??={});
    // Historical primary observations always win, including a real zero.
    if(Number.isFinite(monthly[period]))continue;
    monthly[period]=obs.value;
    ((country.observationSources??={})[metric]??={})[period]=snapshot.sources[obs.source];
    periods.add(period);
   }
  }
 }
 data.periods.M=[...periods].sort();
 return data;
}
export function observationSource(country:CountryRow,metric:string,period:string|null){
 if(!period)return undefined;
 return country.observationSources?.[metric]?.[period];
}
