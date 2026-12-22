import { describe, expect, it } from "vitest";
import { addCountry, compareObservations } from "./comparison";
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
