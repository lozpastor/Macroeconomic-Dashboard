import {describe,it,expect} from "vitest";
import {applyObservedGaps,observationSource,type GapfillSnapshot} from "./gapfill";
import type {Dataset} from "./dataset";
describe("compatible official gap fill",()=>{
 it("fills absent periods and preserves observed zero",()=>{
  const data={periods:{M:["2025-12"]},countries:[{iso3:"ESP",series:{cpi:{M:{"2025-12":0}}}}]} as unknown as Dataset;
  const snapshot:GapfillSnapshot={updatedAt:"2026-12-22",sources:{OECD:{name:"OECD",url:"https://oecd.org"}},observations:{ESP:{cpi:{"2025-12":{value:3,source:"OECD"},"2026-11":{value:4.04,source:"OECD"}}}}};
  applyObservedGaps(data,snapshot);
  expect(data.countries[0].series.cpi?.M).toEqual({"2025-12":0,"2026-11":4.04});
  expect(data.periods.M).toEqual(["2025-12","2026-11"]);
  expect(observationSource(data.countries[0],"cpi","2026-11")?.name).toBe("OECD");
 });
});
