import {describe,it,expect} from "vitest";
import {applyOfficialBackfill,applyTradeHistory,tradeRecordAt,type BackfillSnapshot} from "./official-backfill";
import {tradeCategorySeries,tradeCategoryAt} from "./comparison-trade";
import type {Dataset} from "./dataset";
describe("observed fiscal and trade history",()=>{
 it("separates central debt, prefers Eurostat over GDD, preserves real zeros",()=>{
  const data={periods:{A:["2024"],Q:[],M:[],D:[]},countries:[{iso3:"FRA",series:{publicDebt:{A:{"2024":99}},deficit:{A:{"2024":0}},gdp:{A:{"2024":0}}}}]} as unknown as Dataset;
  const snapshot:BackfillSnapshot={updatedAt:"2026-12-22",sources:{"IMF-GDD":{name:"GDD",url:"gdd"},"EU-debt":{name:"Eurostat",url:"eu"}},series:{"publicDebt:A":{FRA:{"IMF-GDD":{"2024":113},"EU-debt":{"2024":112.6,"2025":115.7}}},"gdp:A":{FRA:{"EU-debt":{"2024":1}}}}};
  applyOfficialBackfill(data,snapshot);
  expect(data.countries[0].official?.wbCentralDebt).toEqual({"2024":99});
  expect(data.countries[0].official?.wbCashBalance).toEqual({"2024":0});
  expect(data.countries[0].series.publicDebt?.A).toEqual({"2024":112.6,"2025":115.7});
  expect(data.countries[0].series.gdp?.A?.["2024"]).toBe(0);
  expect(data.countries[0].observationSources?.publicDebt["2025"].name).toBe("Eurostat");
 });
 it("unifies Eurostat unemployment and only fills holes, ignoring incompatible national rates",()=>{
  const data={periods:{A:[],Q:[],M:["2025-01"],D:[]},countries:[{iso3:"ESP",series:{unemployment:{M:{"2025-01":0}}},official:{imfDebt:{"2025":100},gemUnemployment:{"2025-03":12}}}]} as unknown as Dataset;
  const snapshot:BackfillSnapshot={updatedAt:"2026",sources:{"EU-unemployment":{name:"Eurostat",url:"eu"}},series:{"euroUnemployment:M":{ESP:{"EU-unemployment":{"2025-01":8,"2025-02":9}}}}};
  applyOfficialBackfill(data,snapshot);
  const c=data.countries[0];
  expect(c.series.unemployment?.M).toEqual({"2025-01":0,"2025-02":9});
  expect(c.observationSources?.unemployment["2025-02"].name).toContain("Eurostat");
  expect(c.series.publicDebt?.A).toEqual({});
 });
 it("fills observed BEA totals without overwriting World Bank and preserves product years",()=>{
  const data={countries:[{iso3:"USA",series:{},tradeAnnual:{"2024":{exports:1,imports:2,expShare:3,impShare:4,balShare:-1}}}],tradePeriods:{A:["2024"]}} as unknown as Dataset;
  const rec={exports:3,imports:4,expShare:10,impShare:12,balShare:-2};
  applyTradeHistory(data,{updatedAt:"2026",records:{},totals:{USA:{"2024":rec,"2025":rec}}});
  expect(data.countries[0].tradeAnnual?.["2024"].exports).toBe(1);
  expect(data.countries[0].tradeAnnual?.["2025"]).toEqual(rec);
  expect(data.countries[0].tradeAnnualSources?.["2025"].name).toContain("BEA");
  expect(data.tradePeriods?.A).toEqual(["2024","2025"]);
 });
 it("retrieves different published years, missing flows are not zero",()=>{
  const data={countries:[{iso3:"FRA",trade:null}]} as unknown as Dataset;
  applyTradeHistory(data,{updatedAt:"2026",records:{FRA:{"2005":{year:2005,source:"Eurostat Comext",exports:{total:9,categories:{food:9}}},"2025":{year:2025,source:"Eurostat Comext",exports:{total:10,categories:{food:10}},imports:{total:5,categories:{food:5}}}}}});
  expect(tradeRecordAt(data.countries[0],"2005")?.source).toBe("Eurostat Comext");
  expect(tradeCategorySeries(data.countries[0],"food","exports")).toEqual({"2005":9,"2025":10});
  expect(tradeCategoryAt(data.countries[0],"2005","food","balance")).toBeNull();
 });
});
