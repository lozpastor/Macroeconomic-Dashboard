# Fuentes De Datos

## Principios

- Usar fuentes oficiales o reputadas.
- Guardar proveedor, frecuencia y vintage de cada observacion.
- No mezclar metodologias sin normalizacion explicita.
- Mantener trazabilidad por indicador y pais.

## Mapeo inicial

| Categoria | Indicador | Fuente prioritaria |
| --- | --- | --- |
| PIB | GDP Current USD, Constant USD, PPP, per capita, growth | World Bank, IMF |
| Inflacion | CPI, Core CPI, YoY, MoM | World Bank, IMF, OECD |
| Laboral | Unemployment, participation, employment growth | World Bank, OECD |
| Exterior | Current account, trade balance, exports, imports, FX reserves | World Bank, IMF |
| Fiscal | Debt, Debt/GDP, fiscal balance, expenditure, tax revenue | IMF, World Bank |
| Monetaria | Interest rate, central bank rate, M1, M2 | ECB, FRED, IMF |
| Financiero | Credit growth, bank assets, NPL | BIS, IMF |
| Demografia | Population, growth, urbanization | World Bank, UN |
| Desarrollo | HDI, poverty, education | UNDP, World Bank |
| Energia | Consumption, renewables, CO2 | World Bank, IEA cuando haya licencia |

## Frecuencia de actualizacion

- Alta frecuencia: cada hora si proveedor y licencia lo permiten.
- World Bank/UN/OECD: diaria o semanal, segun disponibilidad.
- IMF/BIS/ECB/FRED: diaria para series monetarias y financieras.

## Supplemental official observations (2026-12)

Run `npm run enrich:data` to update the official supplements without the full ETL.
The scheduled refresh also runs this automatically before validation and deployment.

| Series | Provider / code | Methodology |
| --- | --- | --- |
| General government gross debt and balance | IMF WEO DataMapper GGXWDG_NGDP, GGXCNL_NGDP | Annual % GDP; separate from WDI central-government measures. WEO may include staff estimates and forecasts. |
| Real GDP growth and annual CPI inflation | IMF WEO NGDP_RPCH, PCPIPCH | Annual, separate from monthly inflation and national accounts observations. |
| Harmonised unemployment | Eurostat une_rt_m | Monthly, seasonally adjusted, total sex and age 15–74. Not spliced into OECD age 15+ series. |
| HICP annual inflation | Eurostat prc_hicp_minr | Monthly annual change, ECOICOP 2 total. Separate from national CPI. |
| External trade | World Bank NE.EXP.GNFS.CD, NE.IMP.GNFS.CD, NY.GDP.MKTP.CD | Annual goods and services in current USD; GDP shares calculated only where all three observations match. |
| Goods by product | UN Comtrade | Actual published reference year only; goods are not the same universe as WDI goods and services. |

The old synthetic monthly/quarterly trade projections are removed, rather than presented as current data. Annual WDI trade is used in their place; actual subannual series can be added when compatible source observations are available. Sources can fail independently without deleting existing supplemental records. IMF observations through the current year may be estimates; no future years are displayed. Compare mode offers either each country's latest observation or the newest period present for all selected countries.

## Observed gaps in original CPI series

The `observed-gaps.json` snapshot complements the existing `cpi` and `cpiCore` series in both the dashboard and comparison table. It only fills absent monthly observations; it does not replace valid primary observations, interpolate values or mix HICP with national CPI. Observation-level source links are displayed.

- OECD national CPI, COICOP 2018, monthly YoY, total/excluding food and energy (DF_PRICES_C2018_ALL). This fixes the 2026 classification migration from COICOP 1999 for many countries.
- Spanish national headline CPI: INE base 2025, published annual variation, series IPC290750 (table 76125). Spain's INE core inflation is not substituted because its definition excludes unprocessed foods and energy, rather than all food and energy.
- BIS WS_LONG_CPI monthly national CPI, year-on-year % change, non-seasonally adjusted. BIS calculates rates using published national indices; small rounding differences may occur. Use only as a fallback.

Priority within the supplement: INE (Spain headline) > OECD 2018 > BIS. Existing primary observations always remain intact. Independently download the latest supplement using `npm run fill:gaps` (also part of the daily ETL).

## Comparison presentation

The information icon links to the source of each observation (including the CPI gap-fill provenance). In the comparison table, bars share the same zero-based scale within each row, and colours identify countries, not performance. The history view preserves missing calendar periods instead of interpolating them. Converted monetary amounts use the currently selected exchange rate, not historical exchange rates.

The Spain flag icon uses a 300×200 rasterization of [Flag of Spain.svg](https://commons.wikimedia.org/wiki/File:Flag_of_Spain.svg) (public-domain national flag; detailed coat of arms), replacing the simplified icon in the flag library.

### Trade comparison and sign encodings
Comparison table bars use green for positive observations and red for negative observations; zero is neutral. All countries in a row share a scale and a labeled zero axis. The colour reflects numeric sign, not an economic judgement. Darker fills represent larger absolute magnitudes on the shared row scale. Historical series retain country colours for identification. The trade history can be displayed as grouped annual bars or lines; the additional UN Comtrade goods panel permits a published-year, flow and product-category selection. Only observed category values are plotted, with null values retained; the category view is not an annual time series.

## Historical official coverage (2005–latest observed)
The independently persisted `official-backfill.json` adds Eurostat ESA general government gross debt and B9 balance; IMF Global Debt Database; World Bank Quarterly Public Sector Debt (general government, Q4 for the annual fallback), Eurostat quarterly GDP, industrial output, retail volume, long-term yields, HICP and unemployment; BIS national CPI; OECD COICOP 2018; and World Bank GEM. GEM year-on-year rates are calculated from the published volume or index in the same period one year earlier. National unemployment is shown separately. Central government debt and cash balance (WDI) are preserved in distinct rows, not merged into general-government statistics. WEO remains explicitly labelled as potentially estimated; it is not used as observed gapfill. Source and frequency are retained per observation.
The historical goods dataset aggregates published HS2 chapters for all 27 EU reporters from Eurostat DS-045409, with amounts converted from EUR to USD using the ECB annual-average EXR.A.USD.EUR.SP00.A rate. Unpublished/confidential chapters are not fabricated; sums may be partial. Native USD UN Comtrade observations take precedence when available. The backfill queue resumes across all reporters and years since 2005, with a bounded public API budget and rate-limit handling. To accelerate it, add a free UN Comtrade subscription key as repository Actions secret `COMTRADE_API_KEY` ([UN Comtrade subscription plans](https://uncomtrade.org/docs/subscriptions/)); never commit the credential. The audit is regenerated in daily refresh; see [summary](DATA_COVERAGE.md) and [country-period CSV](data-coverage.csv).
