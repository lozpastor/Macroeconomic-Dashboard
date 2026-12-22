import { comparisonBar, comparisonMagnitudeColor } from "@/lib/comparison";

/** Each row shares a scale; the axis always identifies the zero position. */
export function ComparisonValueBar({values,value}:{values:(number|null)[];value:number}){
 const bar=comparisonBar(values,value);
 const alignment=bar.zero===0?"translate-x-0":bar.zero===100?"-translate-x-full":"-translate-x-1/2";
 return <div aria-hidden="true" className="relative mx-auto mt-2 max-w-[230px] pb-3.5">
  <div className="relative h-2 rounded-sm bg-stone-100">
   <span className="absolute inset-y-0 rounded-sm" style={{left:`${bar.left}%`,width:`${bar.width}%`,background:comparisonMagnitudeColor(values,value)}}/>
   <span className={`absolute -bottom-0.5 -top-0.5 z-10 w-px bg-stone-600 ${bar.zero===100?"-translate-x-full":""}`} style={{left:`${bar.zero}%`}}/>
  </div>
  <span className={`absolute bottom-0 text-[9px] leading-3 tabular-nums text-stone-500 ${alignment}`} style={{left:`${bar.zero}%`}}>0</span>
 </div>;
}
