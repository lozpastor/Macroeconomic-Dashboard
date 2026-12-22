import { describe, it, expect } from "vitest";
import { tradeCategoryAt, tradeCategoryYears, isAnnualTradeMetric, tradeFlowForMetric } from "./comparison-trade";
import type { CountryRow } from "./dataset";
const c={iso3:"ESP",trade:{year:2025,exports:{total:10,categories:{food:8,zero:0}},imports:{total:12,categories:{food:11,other:1,zero:0}}}} as unknown as CountryRow;
describe("trade comparison",()=>{
 it("uses only the published year, distinguishing real zero from missing data",()=>{
  expect(tradeCategoryAt(c,"2025","food","exports")).toBe(8);
  expect(tradeCategoryAt(c,"2024","food","exports")).toBeNull();
  expect(tradeCategoryAt(c,"2025","other","exports")).toBeNull();
  expect(tradeCategoryAt(c,"2025","zero","exports")).toBe(0);
  expect(tradeCategoryAt(c,"2025","food","balance")).toBe(-3);
  expect(tradeCategoryAt(c,"2025","other","balance")).toBeNull();
 });
 it("only lists reported breakdown years",()=>{
  expect(tradeCategoryYears([c,{...c,trade:null},{...c,trade:{...c.trade!,year:2023}}])).toEqual(["2025","2023"]);
 });
 it("defaults the product breakdown to the relevant flow",()=>{
  expect(tradeFlowForMetric("foodimports")).toBe("imports");
  expect(tradeFlowForMetric("impShare")).toBe("imports");
  expect(tradeFlowForMetric("balanceValue")).toBe("balance");
  expect(isAnnualTradeMetric("exports")).toBe(true);
  expect(isAnnualTradeMetric("foodexports")).toBe(false);
 });
});
