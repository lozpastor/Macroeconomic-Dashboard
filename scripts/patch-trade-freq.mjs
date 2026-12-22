// Retire synthetic projections. Only annual trade observations from WDI are shown
// in the dashboard. Comtrade product breakdowns remain in their reported year.
import { readFile, writeFile } from "node:fs/promises";
const file = new URL("../apps/web/public/data/gdp-dataset.json", import.meta.url);
const dataset=JSON.parse(await readFile(file,"utf8"));
const periods=new Set();
for(const country of dataset.countries){
  if(country.trade) delete country.trade.freq;
  for(const period of Object.keys(country.tradeAnnual??{}))periods.add(period);
}
dataset.tradePeriods={A:[...periods].sort(),Q:[],M:[]};
await writeFile(file,JSON.stringify(dataset)+"\n");
console.log("Observed annual trade periods:",dataset.tradePeriods.A);
