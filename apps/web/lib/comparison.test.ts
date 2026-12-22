import { describe, expect, it } from "vitest";
import { addCountry, compareObservations, comparisonBar, historicalPeriods, comparisonSignColor, comparisonMagnitudeColor } from "./comparison";
describe("country comparison",()=>{
 it("limits manual selection and rejects duplicates",()=>{
  expect(addCountry(["ESP"],"ESP")).toEqual(["ESP"]);
  expect(addCountry(["ESP","USA","CHN","FRA","DEU"],"ITA")).toHaveLength(5);
  expect(addCountry(["ESP"],"USA")).toEqual(["ESP","USA"]);
 });
 it("shows each country's latest observation, including zeros",()=>{
  expect(compareObservations([{"2024":0},{"2025":2}],false)).toEqual([{date:"2024",value:0},{date:"2025",value:2}]);
 });
 it("does not compare different periods in common mode",()=>{
  expect(compareObservations([{"2024":0,"2025":1},{"2024":2}],true)).toEqual([{date:"2024",value:0},{date:"2024",value:2}]);
  expect(compareObservations([{"2024":1},{"2025":2}],true)).toEqual([null,null]);
 });
});

describe("visual comparison",()=>{
 it("uses a common signed domain, including zero",()=>{
  expect(comparisonBar([-2,6,null],-2)).toEqual({left:0,width:25,zero:25});
  expect(comparisonBar([-2,6,null],6)).toEqual({left:25,width:75,zero:25});
  expect(comparisonBar([0,0],0)).toEqual({left:0,width:0,zero:0});
 });
 it("keeps missing years, quarters and months in the historical calendar",()=>{
  expect(historicalPeriods([{"2020":1,"2022":3}],"A")).toEqual(["2020","2021","2022"]);
  expect(historicalPeriods([{"2025-Q4":2},{"2026-Q2":4}],"Q")).toEqual(["2025-Q4","2026-Q1","2026-Q2"]);
  expect(historicalPeriods([{"2025-12":1},{"2026-02":2}],"M")).toEqual(["2025-12","2026-01","2026-02"]);
 });
 it("does not invent daily trading periods or non-finite observations",()=>{
  expect(historicalPeriods([{"2026-12-18":0,"2026-12-21":1,"2026-12-22":NaN}],"D")).toEqual(["2026-12-18","2026-12-21"]);
 });
});

 it("uses sign colours, including neutral zero and all-negative bars",()=>{
  expect(comparisonSignColor(10)).toBe("#28725d");
  expect(comparisonSignColor(-0.2)).toBe("#b74444");
  expect(comparisonSignColor(0)).toBe("#78716c");
  expect(comparisonBar([-5,-2],-2)).toEqual({left:60,width:40,zero:100});
  expect(comparisonBar([2,5],2)).toEqual({left:0,width:40,zero:0});
 });

 it("uses a shared magnitude gradient and preserves neutral zero",()=>{
  const values=[-10,-2,0,2,10,null];
  expect(comparisonMagnitudeColor(values,10)).toBe("#156141");
  expect(comparisonMagnitudeColor(values,-10)).toBe("#9f232a");
  expect(comparisonMagnitudeColor(values,2)).not.toBe(comparisonMagnitudeColor(values,10));
  expect(comparisonMagnitudeColor(values,-2)).not.toBe(comparisonMagnitudeColor(values,-10));
  expect(comparisonMagnitudeColor(values,0)).toBe("#78716c");
 });
