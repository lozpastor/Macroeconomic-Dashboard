"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import type { EChartsOption } from "echarts";
import {
  categories,
  continents,
  MAX_COMPARE,
  metricConfig,
  tabForMetric,
  stockIndices,
  baseCurrencies,
  fxCurrencies,
  type Frequency,
  type MetricKey
} from "@/lib/demo-data";
import {
  useDataset,
  valueAt,
  tradeValueAt,
  tradeRecAt,
  globalValueAt,
  globalSeriesAt,
  fxRateSeries,
  latestOf,
  usdToBaseFactor,
  type CountryRow,
  type Dataset,
  type GlobalIndicators,
  type TradeFlowKey,
  type TradeMode
} from "@/lib/dataset";
import { averageAt, averageBy, extremesAt, extremesBy, formatPeriod, formatValue, formatMoney, rankAt, rankBy, setMoneyContext } from "@/lib/analytics";
import { buildInsights, type Insight } from "@/lib/insights";
import { useMacroStore } from "@/lib/store";

const linkedinUrl = "https://es.linkedin.com/in/alejandro-lozano-pastor-52437a251";
const portfolioUrl = "https://lozpastor.github.io/";

function LinkedInIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
      <path d="M4.98 3.5C4.98 4.88 3.86 6 2.5 6S0 4.88 0 3.5 1.12 1 2.5 1s2.48 1.12 2.48 2.5ZM.32 8h4.35v14H.32V8Zm7.1 0h4.17v1.91h.06c.58-1.1 2-2.26 4.12-2.26 4.41 0 5.23 2.9 5.23 6.67V22h-4.35v-6.81c0-1.62-.03-3.71-2.26-3.71-2.26 0-2.61 1.77-2.61 3.6V22H7.42V8Z" />
    </svg>
  );
}

function PortfolioIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7">
      <circle cx="12" cy="12" r="9" />
      <path d="M3.6 9h16.8M3.6 15h16.8M12 3c2.3 2.5 3.5 5.5 3.5 9S14.3 18.5 12 21M12 3C9.7 5.5 8.5 8.5 8.5 12s1.2 6.5 3.5 9" />
    </svg>
  );
}

function SiteFooter() {
  return (
    <footer className="border-t border-stone-200/80 bg-[#f6f5f0]">
      <div className="mx-auto flex max-w-[1500px] flex-col gap-3 px-6 py-6 text-xs text-stone-500 sm:flex-row sm:items-center sm:justify-between">
        <p>
          Creado por <span className="font-medium text-stone-800">Alejandro Lozano Pastor</span>
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <a
            href={linkedinUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white/60 px-3 py-1.5 transition hover:border-stone-300 hover:bg-white hover:text-stone-900"
          >
            <LinkedInIcon />
            LinkedIn
          </a>
          <a
            href={portfolioUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white/60 px-3 py-1.5 transition hover:border-stone-300 hover:bg-white hover:text-stone-900"
          >
            <PortfolioIcon />
            Portfolio
          </a>
        </div>
      </div>
    </footer>
  );
}
import { createT, languages, noData, numberLocale, type Lang } from "@/lib/i18n";
import { Flag } from "./flag";
import { WorldMap } from "./world-map";
import { CountryAnalysis, GlobalSpread } from "./supplementary-charts";
import { Chart } from "./chart";
import { observationSource } from "@/lib/gapfill";
import { goodsTradeSource, tradeRecordAt } from "@/lib/official-backfill";
import { tradeCategoryAt } from "@/lib/comparison-trade";
import { Comparison } from "./comparison";
import { SourceInfo } from "./source-info";
import { MacroAssistant } from "./macro-assistant";

const LINE_COLORS = [
  "#234c3a",
  "#c98a6b",
  "#6b8fb5",
  "#a98bbf",
  "#c7a93b",
  "#7a7d76",
  "#3f7155",
  "#b5654f"
];

function normalize(text: string) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

// ---------------------------------------------------------------------------
// Shared UI components
// ---------------------------------------------------------------------------

function SearchBox() {
  const { search, setSearch, lang } = useMacroStore();
  const tr = createT(lang);
  return (
    <div className="relative px-3 py-3">
      <input
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder={tr.t("searchPlaceholder")}
        className="w-full rounded-sm border border-stone-300 bg-white px-3 py-1.5 text-sm text-stone-800 placeholder:text-stone-400 focus:border-stone-500 focus:outline-none"
      />
      {search && (
        <button
          onClick={() => setSearch("")}
          className="absolute right-5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700"
          aria-label={tr.t("clearSearch")}
        >
          ×
        </button>
      )}
    </div>
  );
}

function CountryList({
  rows,
  metric,
  freq,
  period,
  resolve,
  fmt
}: {
  rows: CountryRow[];
  metric: MetricKey;
  freq: Frequency;
  period: string | null;
  resolve?: (country: CountryRow) => number | null;
  fmt?: (value: number | null) => string;
}) {
  const { selected, toggleCountry, lang } = useMacroStore();
  const tr = createT(lang);
  const ranked = resolve ? rankBy(rows, resolve) : rankAt(rows, metric, freq, period);
  const valueOf = (country: CountryRow) =>
    resolve ? resolve(country) : valueAt(country, metric, freq, period);
  const display = (country: CountryRow) =>
    fmt ? fmt(valueOf(country)) : formatValue(valueOf(country), metric);

  if (!ranked.length) {
    return <p className="px-4 py-6 text-sm text-stone-400">{tr.t("noDataSelection")}</p>;
  }

  return (
    <ul className="flex flex-col">
      {ranked.map((country) => {
        const active = selected.includes(country.iso3);
        return (
          <li key={country.iso3}>
            <button
              onClick={() => toggleCountry(country.iso3)}
              className={`group flex w-full items-center gap-3 border-l-2 px-3 py-2 text-left transition ${
                active ? "border-stone-800 bg-stone-900/[0.05]" : "border-transparent hover:bg-stone-900/[0.03]"
              }`}
            >
              <span
                className={`grid h-4 w-4 shrink-0 place-items-center rounded-[3px] border text-[10px] leading-none ${
                  active ? "border-stone-800 bg-stone-900 text-stone-50" : "border-stone-300 text-transparent"
                }`}
              >
                ✓
              </span>
              <Flag iso2={country.iso2} className="h-4 w-6 shrink-0 rounded-[2px] object-cover shadow-[0_0_0_1px_rgba(0,0,0,0.06)]" />
              <span className="flex-1 truncate text-sm text-stone-700">{country.name}</span>
              <span className="font-serif text-sm tabular-nums text-stone-900">
                {display(country)}
                {(() => { const src = metric==="tradeBalance"&&period?country.tradeAnnualSources?.[period]??observationSource(country,metric,period):observationSource(country, metric, period); return src && <SourceInfo {...src} label={tr.t("dataSources")} insideButton />; })()}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function ContinentFilter() {
  const { continent, setContinent, lang } = useMacroStore();
  const tr = createT(lang);
  return (
    <div className="grid grid-cols-2 gap-1.5">
      {continents.map((item) => {
        const active = continent === item.key;
        return (
          <button
            key={item.key}
            onClick={() => setContinent(item.key)}
            className={`rounded-sm border px-2.5 py-1.5 text-xs transition ${
              active
                ? "border-stone-800 bg-stone-900 text-stone-50"
                : "border-stone-300 text-stone-600 hover:border-stone-400 hover:text-stone-900"
            }`}
          >
            {tr.continent(item.key)}
          </button>
        );
      })}
    </div>
  );
}

function Segmented<T extends string>({
  options,
  value,
  onChange
}: {
  options: Array<{ key: T; label: string }>;
  value: T;
  onChange: (key: T) => void;
}) {
  return (
    <div className="inline-flex rounded-md border border-stone-300 bg-white p-0.5">
      {options.map((item) => (
        <button
          key={item.key}
          onClick={() => onChange(item.key)}
          className={`rounded-[5px] px-3 py-1.5 text-sm transition ${
            value === item.key ? "bg-stone-900 text-stone-50" : "text-stone-500 hover:text-stone-900"
          }`}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

function InfoTip({ text, align = "left" }: { text: string; align?: "left" | "right" }) {
  return (
    <span className="group/info relative inline-flex">
      <button
        type="button"
        aria-label={createT(useMacroStore.getState().lang).t("infoAria")}
        className="grid h-4 w-4 place-items-center rounded-full border border-stone-300 text-[10px] font-medium leading-none text-stone-400 transition hover:border-stone-500 hover:text-stone-700"
      >
        i
      </button>
      <span
        className={`pointer-events-none invisible absolute top-6 z-30 w-64 rounded-md border border-stone-200 bg-white p-3 text-xs font-normal normal-case leading-relaxed tracking-normal text-stone-600 opacity-0 shadow-xl transition-all duration-150 group-hover/info:visible group-hover/info:opacity-100 ${
          align === "right" ? "right-0" : "left-0"
        }`}
      >
        {text}
      </span>
    </span>
  );
}

function InsightsCarousel({ insights }: { insights: Insight[] }) {
  const [index, setIndex] = useState(0);
  const tr = createT(useMacroStore((s) => s.lang));
  const safe = insights.length ? insights : [{ tag: "Insights", text: tr.t("insightsFallback") }];
  const i = Math.min(index, safe.length - 1);
  const current = safe[i];
  const go = (delta: number) => setIndex((prev) => {
    const n = (prev + delta + safe.length) % safe.length;
    return n;
  });

  return (
    <div className="flex w-full items-stretch gap-3">
      <button
        onClick={() => go(-1)}
        disabled={safe.length <= 1}
        className="shrink-0 rounded-md border border-stone-300 bg-white px-2 text-stone-500 transition hover:text-stone-900 disabled:opacity-30"
        aria-label={tr.t("prevInsight")}
      >
        ‹
      </button>
      <div className="flex min-w-0 flex-1 flex-col justify-center rounded-md border border-stone-200 bg-white/70 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-medium uppercase tracking-[0.18em] text-stone-400">{current.tag}</span>
          <span className="ml-auto flex shrink-0 gap-1">
            {safe.map((_, n) => (
              <span
                key={n}
                className={`h-1.5 w-1.5 rounded-full ${n === i ? "bg-stone-800" : "bg-stone-300"}`}
              />
            ))}
          </span>
        </div>
        <p className="mt-1 text-sm leading-snug text-stone-700">{current.text}</p>
      </div>
      <button
        onClick={() => go(1)}
        disabled={safe.length <= 1}
        className="shrink-0 rounded-md border border-stone-300 bg-white px-2 text-stone-500 transition hover:text-stone-900 disabled:opacity-30"
        aria-label={tr.t("nextInsight")}
      >
        ›
      </button>
    </div>
  );
}

function PeriodSelector({
  periods,
  value,
  freq,
  onChange
}: {
  periods: string[];
  value: string | null;
  freq: Frequency;
  onChange: (period: string) => void;
}) {
  const tr = createT(useMacroStore((s) => s.lang));
  const index = value ? periods.indexOf(value) : -1;
  const go = (delta: number) => {
    const next = index + delta;
    if (next >= 0 && next < periods.length) onChange(periods[next]);
  };

  const displayPeriods = useMemo(() => {
    if (freq !== "D" || periods.length <= 200) return periods;
    // For daily data show only every Nth to keep select manageable
    const step = Math.ceil(periods.length / 200);
    const sampled = periods.filter((_, i) => i % step === 0 || i === periods.length - 1);
    if (value && !sampled.includes(value)) sampled.push(value);
    return sampled.sort();
  }, [periods, freq, value]);

  return (
    <div className="inline-flex items-center rounded-md border border-stone-300 bg-white">
      <button
        onClick={() => go(-1)}
        disabled={index <= 0}
        className="px-2 py-1.5 text-stone-500 transition hover:text-stone-900 disabled:opacity-30"
        aria-label={tr.t("prevPeriod")}
      >
        ‹
      </button>
      <select
        value={value ?? ""}
        onChange={(event) => onChange(event.target.value)}
        className="border-x border-stone-200 bg-transparent px-2 py-1.5 text-sm text-stone-800 focus:outline-none"
      >
        {[...displayPeriods].reverse().map((period) => (
          <option key={period} value={period}>
            {formatPeriod(period, freq)}
          </option>
        ))}
      </select>
      <button
        onClick={() => go(1)}
        disabled={index < 0 || index >= periods.length - 1}
        className="px-2 py-1.5 text-stone-500 transition hover:text-stone-900 disabled:opacity-30"
        aria-label={tr.t("nextPeriod")}
      >
        ›
      </button>
    </div>
  );
}

function AboutButton({ dataset }: { dataset: Dataset }) {
  const tr = createT(useMacroStore((s) => s.lang));
  return (
    <div className="group relative">
      <button className="rounded-full border border-stone-300 px-3 py-1.5 text-xs text-stone-500 transition hover:border-stone-500 hover:text-stone-900">
        {tr.t("about")}
      </button>
      <div className="invisible absolute right-0 z-20 mt-2 w-80 translate-y-1 rounded-md border border-stone-200 bg-white p-4 text-left opacity-0 shadow-xl transition-all duration-150 group-hover:visible group-hover:opacity-100">
        <p className="text-xs font-medium uppercase tracking-[0.18em] text-stone-500">{tr.t("dataSources")}</p>
        <ul className="mt-3 space-y-3">
          {dataset.sources.map((source) => (
            <li key={source.url}>
              <a
                href={source.url}
                target="_blank"
                rel="noreferrer"
                className="text-sm font-medium text-stone-900 underline-offset-2 hover:underline"
              >
                {source.name}
              </a>
              <p className="mt-0.5 text-xs leading-relaxed text-stone-500">{tr.sourceDetail(source.url, source.detail)}</p>
            </li>
          ))}
        </ul>
        <p className="mt-3 border-t border-stone-100 pt-3 text-xs text-stone-400">
          {tr.t("aboutFooter", { n: dataset.countries.length, date: dataset.updatedAt })}
        </p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Country-scope time series (with map, ranking, comparison)
// ---------------------------------------------------------------------------

function CountryTimeSeries({
  rows,
  metric,
  freq,
  periods,
  marker
}: {
  rows: CountryRow[];
  metric: MetricKey;
  freq: Frequency;
  periods: string[];
  marker: string | null;
}) {
  const { selected, lang, baseCurrency } = useMacroStore();
  const tr = createT(lang);
  const isCompare = selected.length > 0;

  const option: EChartsOption = useMemo(() => {
    const chartPeriods = freq === "D" && periods.length > 500 ? periods.slice(-500) : periods;
    const series = rows.map((country, index) => ({
      name: country.name,
      type: "line" as const,
      smooth: true,
      symbol: "circle",
      symbolSize: 3,
      connectNulls: false,
      lineStyle: { width: 2 },
      itemStyle: { color: LINE_COLORS[index % LINE_COLORS.length] },
      emphasis: { focus: "series" as const },
      data: chartPeriods.map((period) => valueAt(country, metric, freq, period)),
      ...(index === 0 && marker
        ? {
            markLine: {
              silent: true,
              symbol: "none",
              lineStyle: { color: "#b9a87f", type: "dashed" as const, width: 1 },
              label: { show: false },
              data: [{ xAxis: formatPeriod(marker, freq) }]
            }
          }
        : {})
    }));

    return {
      color: LINE_COLORS,
      backgroundColor: "transparent",
      tooltip: {
        trigger: "axis",
        borderWidth: 0,
        backgroundColor: "rgba(28,31,28,0.92)",
        textStyle: { color: "#f4f3ee", fontSize: 12 },
        renderMode:"richText",
        formatter:(params:unknown)=>{
          const entries=params as {seriesIndex:number;dataIndex:number;value:number|null}[];
          const date=chartPeriods[entries[0]?.dataIndex];
          if(!date)return "";
          return [formatPeriod(date,freq),...entries.map(p=>{
            const c=rows[p.seriesIndex],v=p.value;
            const source=observationSource(c,metric,date);
            return c.name+": "+(v==null?"s/d":formatValue(Number(v),metric)+(source?" · "+source.name:""));
          })].join("\n");
        }
      },
      legend: {
        bottom: 0,
        type: "scroll",
        icon: "roundRect",
        itemWidth: 10,
        itemHeight: 4,
        textStyle: { color: "#6b6f68", fontSize: 11 }
      },
      grid: { left: 8, right: 18, top: 16, bottom: 44, containLabel: true },
      xAxis: {
        type: "category" as const,
        boundaryGap: false,
        data: (freq === "D" && periods.length > 500 ? periods.slice(-500) : periods).map((p) => formatPeriod(p, freq)),
        axisTick: { show: false },
        axisLine: { lineStyle: { color: "#dcdbd2" } },
        axisLabel: { color: "#8a8d86", fontSize: 11, hideOverlap: true }
      },
      yAxis: {
        type: "value",
        scale: true,
        splitLine: { lineStyle: { color: "#ecebe3" } },
        axisLabel: { color: "#8a8d86", fontSize: 11, formatter: (value: number) => formatValue(value, metric) }
      },
      series
    } as EChartsOption;
  }, [rows, metric, freq, periods, marker, lang, baseCurrency]);

  return (
    <section className="rounded-md border border-stone-200 bg-white/70 p-5">
      <div className="mb-1 flex items-baseline justify-between">
        <h2 className="text-xs font-medium uppercase tracking-[0.18em] text-stone-500">
          {isCompare ? tr.t("comparison") : tr.t("history")}
        </h2>
        <span className="text-xs text-stone-400">
          {tr.mLabel(metric)} · {tr.freqAdj(freq)}
        </span>
      </div>
      {!isCompare && (
        <p className="mb-2 text-xs text-stone-400">
          {tr.t("compareHint", { n: MAX_COMPARE })}
        </p>
      )}
      <Chart option={option} height={260} />
    </section>
  );
}

// ---------------------------------------------------------------------------
// Global-scope time series (no map — just a large chart)
// ---------------------------------------------------------------------------

function GlobalTimeSeries({
  global,
  metric,
  freq,
  periods
}: {
  global: GlobalIndicators;
  metric: MetricKey;
  freq: Frequency;
  periods: string[];
}) {
  const lang = useMacroStore((s) => s.lang);
  const baseCurrency = useMacroStore((s) => s.baseCurrency);
  const tr = createT(lang);
  const tab = tabForMetric(metric);

  const option: EChartsOption = useMemo(() => {
    const chartPeriods = freq === "D" && periods.length > 500 ? periods.slice(-500) : periods;
    const globalMetrics = tab.metrics.filter((m) => m.scope === "global" || m.scope === "globalMulti");
    const series = globalMetrics.flatMap((m, index) => {
      const gKey = m.globalKeys?.[0];
      if (!gKey) return [];
      const data = globalSeriesAt(global, gKey, freq);
      return [
        {
          name: tr.mShort(m.key),
          type: "line" as const,
          smooth: true,
          symbol: "none" as const,
          lineStyle: { width: 2 },
          itemStyle: { color: LINE_COLORS[index % LINE_COLORS.length] },
          emphasis: { focus: "series" as const },
          data: chartPeriods.map((p) => data[p] ?? null)
        }
      ];
    });

    return {
      color: LINE_COLORS,
      backgroundColor: "transparent",
      tooltip: {
        trigger: "axis",
        borderWidth: 0,
        backgroundColor: "rgba(28,31,28,0.92)",
        textStyle: { color: "#f4f3ee", fontSize: 12 },
        valueFormatter: (value) => (value == null ? "s/d" : formatValue(Number(value), metric))
      },
      legend: series.length > 1 ? {
        bottom: 0,
        type: "scroll",
        icon: "roundRect",
        itemWidth: 10,
        itemHeight: 4,
        textStyle: { color: "#6b6f68", fontSize: 11 }
      } : undefined,
      grid: { left: 8, right: 18, top: 16, bottom: series.length > 1 ? 44 : 24, containLabel: true },
      xAxis: {
        type: "category" as const,
        boundaryGap: false,
        data: (freq === "D" && periods.length > 500 ? periods.slice(-500) : periods).map((p) => formatPeriod(p, freq)),
        axisTick: { show: false },
        axisLine: { lineStyle: { color: "#dcdbd2" } },
        axisLabel: { color: "#8a8d86", fontSize: 11, hideOverlap: true }
      },
      yAxis: {
        type: "value",
        scale: true,
        splitLine: { lineStyle: { color: "#ecebe3" } },
        axisLabel: { color: "#8a8d86", fontSize: 11 }
      },
      series
    } as EChartsOption;
  }, [global, metric, freq, periods, tab.metrics, lang, baseCurrency]);

  // Latest values as KPI cards
  const latestPeriod = periods.at(-1) ?? null;
  const kpis = tab.metrics
    .filter((m) => m.scope === "global" || m.scope === "globalMulti")
    .map((m) => {
      const gKey = m.globalKeys?.[0];
      const val = gKey ? globalValueAt(global, gKey, freq, latestPeriod) : null;
      return { label: tr.mShort(m.key), value: val, metric: m.key };
    });

  return (
    <div className="space-y-5">
      {/* KPI row */}
      <div className="flex flex-wrap gap-4">
        {kpis.map((kpi) => (
          <div key={kpi.label} className="flex-1 rounded-md border border-stone-200 bg-white/70 px-5 py-5 text-center min-w-[180px]">
            <p className="text-xs uppercase tracking-[0.18em] text-stone-400">{kpi.label}</p>
            <p className="mt-2 font-serif text-3xl font-medium tracking-tight text-stone-900">
              {formatValue(kpi.value, kpi.metric)}
            </p>
            {latestPeriod && (
              <p className="mt-1 text-xs text-stone-400">{formatPeriod(latestPeriod, freq)}</p>
            )}
          </div>
        ))}
      </div>
      {/* Chart */}
      <section className="rounded-md border border-stone-200 bg-white/70 p-5">
        <div className="mb-1 flex items-baseline justify-between">
          <h2 className="text-xs font-medium uppercase tracking-[0.18em] text-stone-500">{tr.t("history")}</h2>
          <span className="text-xs text-stone-400">
            {tr.mLabel(metric)} · {tr.freqAdj(freq)}
          </span>
        </div>
        <Chart option={option} height={340} />
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Exchange rate (per-currency vs selectable base)
// ---------------------------------------------------------------------------

function sparkOption(values: Array<number | null>, color: string, formatter: (v: number) => string): EChartsOption {
  return {
    backgroundColor: "transparent",
    grid: { left: 0, right: 0, top: 6, bottom: 6 },
    xAxis: { type: "category" as const, show: false, boundaryGap: false, data: values.map((_, i) => String(i)) },
    yAxis: { type: "value", scale: true, show: false },
    tooltip: {
      trigger: "axis",
      borderWidth: 0,
      backgroundColor: "rgba(28,31,28,0.92)",
      textStyle: { color: "#f4f3ee", fontSize: 11 },
      formatter: (params) => {
        const p = Array.isArray(params) ? params[0] : params;
        const v = p?.value;
        return v == null ? "s/d" : formatter(Number(v));
      }
    },
    series: [
      {
        type: "line",
        data: values,
        smooth: true,
        symbol: "none",
        lineStyle: { width: 1.5, color },
        areaStyle: { color: `${color}14` },
        connectNulls: true
      }
    ]
  } as EChartsOption;
}

function fmtRate(value: number) {
  const abs = Math.abs(value);
  const decimals = abs >= 100 ? 2 : abs >= 1 ? 4 : 6;
  return new Intl.NumberFormat("es-ES", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(value);
}

function fmtPct(value: number | null) {
  if (value == null || Number.isNaN(value)) return "";
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(2)}%`;
}

function FxView({ global }: { global: GlobalIndicators }) {
  const { baseCurrency, lang } = useMacroStore();
  const tr = createT(lang);

  const cards = useMemo(() => {
    return fxCurrencies
      .filter((c) => c.code !== baseCurrency && global.fx?.[c.code])
      .map((c) => {
        const series = fxRateSeries(global, c.code, baseCurrency);
        const dates = Object.keys(series).sort();
        const trimmed = dates.length > 260 ? dates.slice(-260) : dates;
        const values = trimmed.map((d) => series[d]);
        const latest = values.length ? values[values.length - 1] : null;
        const prev = values.length ? values[Math.max(0, values.length - 22)] : null;
        const changePct = latest != null && prev != null && prev !== 0 ? ((latest - prev) / prev) * 100 : null;
        return { ...c, values, latest, changePct, date: trimmed[trimmed.length - 1] ?? null };
      })
      .filter((c) => c.latest != null);
  }, [global, baseCurrency]);

  return (
    <div className="space-y-4">
      <p className="text-xs text-stone-400">
        {tr.t("fxHint", { cur: baseCurrency })}
      </p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {cards.map((c) => (
          <div key={c.code} className="rounded-md border border-stone-200 bg-white/70 p-4">
            <div className="flex items-center gap-2">
              <Flag iso2={c.flag} className="h-4 w-6 rounded-[2px] shadow-[0_0_0_1px_rgba(0,0,0,0.06)]" />
              <span className="font-serif text-sm font-medium text-stone-900">
                {c.code} / {baseCurrency}
              </span>
              <span className="ml-auto text-xs text-stone-400">{c.label}</span>
            </div>
            <div className="mt-2 flex items-end justify-between">
              <span className="font-serif text-2xl font-medium tabular-nums tracking-tight text-stone-900">
                {c.latest != null ? fmtRate(c.latest) : "s/d"}
              </span>
              <span className={`text-xs font-medium tabular-nums ${(c.changePct ?? 0) >= 0 ? "text-emerald-700" : "text-red-700"}`}>
                {fmtPct(c.changePct)}
              </span>
            </div>
            <div className="mt-2 h-10">
              <Chart option={sparkOption(c.values, (c.changePct ?? 0) >= 0 ? "#3f7155" : "#b5654f", fmtRate)} height={40} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Stock indices (cards with country/region flag)
// ---------------------------------------------------------------------------

function IndicesView({ global }: { global: GlobalIndicators }) {
  const cards = useMemo(() => {
    return stockIndices
      .filter((ix) => {
        const s = global.indices?.[ix.key]?.D;
        return s && Object.keys(s).length > 0;
      })
      .map((ix) => {
        const series = global.indices[ix.key].D;
        const dates = Object.keys(series).sort();
        const trimmed = dates.length > 260 ? dates.slice(-260) : dates;
        const values = trimmed.map((d) => series[d]);
        const latest = values[values.length - 1];
        const prev = values[Math.max(0, values.length - 22)];
        const changePct = prev ? ((latest - prev) / prev) * 100 : null;
        return { ...ix, values, latest, changePct, date: trimmed[trimmed.length - 1] ?? null };
      });
  }, [global]);

  const lang = useMacroStore((s) => s.lang);
  const tr = createT(lang);
  const fmtPoints = (v: number) => new Intl.NumberFormat(numberLocale(lang), { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);

  return (
    <div className="space-y-4">
      <p className="text-xs text-stone-400">
        {tr.t("indicesHint")}
      </p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {cards.map((ix) => (
          <div key={ix.key} className="rounded-md border border-stone-200 bg-white/70 p-4">
            <div className="flex items-center gap-2">
              <Flag iso2={ix.flag} className="h-4 w-6 rounded-[2px] shadow-[0_0_0_1px_rgba(0,0,0,0.06)]" />
              <span className="font-serif text-sm font-medium text-stone-900">{ix.short}</span>
            </div>
            <p className="mt-0.5 truncate text-xs text-stone-400">{ix.label}</p>
            <div className="mt-2 flex items-end justify-between">
              <span className="font-serif text-2xl font-medium tabular-nums tracking-tight text-stone-900">{fmtPoints(ix.latest)}</span>
              <span className={`text-xs font-medium tabular-nums ${(ix.changePct ?? 0) >= 0 ? "text-emerald-700" : "text-red-700"}`}>
                {fmtPct(ix.changePct)}
              </span>
            </div>
            <div className="mt-2 h-10">
              <Chart option={sparkOption(ix.values, (ix.changePct ?? 0) >= 0 ? "#3f7155" : "#b5654f", fmtPoints)} height={40} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Trade values & breakdown by category (UN Comtrade)
// ---------------------------------------------------------------------------

const CATEGORY_COLORS = [
  "#234c3a", "#c98a6b", "#6b8fb5", "#a98bbf", "#c7a93b", "#7a7d76",
  "#3f7155", "#b5654f", "#8a9a5b", "#bf8b6b", "#6b7fb5", "#9b7bb5"
];

function TradePanel({
  global,
  countries,
  freq,
  period
}: {
  global: GlobalIndicators;
  countries: CountryRow[];
  freq: Frequency;
  period: string | null;
}) {
  const {
    baseCurrency, tradeFlow, tradeCategory, setTradeCategory,
    focusedCountry, selected, continent, lang
  } = useMacroStore();
  const tr = createT(lang);

  const factor = usdToBaseFactor(global, baseCurrency) ?? 1;
  const cats = global.tradeCategories ?? [];
  const catLabel = (key: string) => tr.tradeCat(key);
  const periodLabel = period ? formatPeriod(period, freq) : "";

  // Countries with trade data for the active period, restricted to the continent.
  const tradeCountries = useMemo(
    () => countries.filter((c) => (!continent || c.continent === continent) && (tradeRecAt(c, freq, period) != null || (freq==="A"&&period&&tradeRecordAt(c,period)!=null))),
    [countries, continent, freq, period]
  );

  const selectedCountries = useMemo(
    () => selected.map((iso) => tradeCountries.find((c) => c.iso3 === iso)).filter((c): c is CountryRow => Boolean(c)),
    [selected, tradeCountries]
  );
  const multi = selectedCountries.length >= 2;

  // Active country for the single-country breakdown (follows focus/selection).
  const target =
    (focusedCountry && tradeCountries.find((c) => c.iso3 === focusedCountry)) ||
    selectedCountries[selectedCountries.length - 1] ||
    (selected.length === 0
      ? [...tradeCountries].sort((a, b) => (tradeRecAt(b, freq, period)?.exports??0) - (tradeRecAt(a, freq, period)?.exports??0))[0]
      : null) ||
    null;

  // Category values only from the actual Comtrade reference year.
  const catValue = (c: CountryRow, cat: string): number | null => {
    if (freq !== "A" || !period) return null;
    const value=tradeCategoryAt(c,period,cat,tradeFlow==="exports"?"exports":tradeFlow==="imports"?"imports":"balance");
    return value==null?null:value*factor;
  };

  // Cross-country ranking when a category is selected (limited to the selection
  // when several countries are selected, otherwise the whole scope).
  const ranking = useMemo(() => {
    if (!tradeCategory) return [];
    const base = multi ? selectedCountries : tradeCountries;
    return base
      .map((c) => ({ country: c, value: catValue(c, tradeCategory) }))
      .filter((r): r is typeof r & {value:number} => r.value != null)
      .sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
      .slice(0, 15);
  }, [tradeCountries, selectedCountries, multi, tradeCategory, tradeFlow, freq, period, factor]);

  // Single-country breakdown by category (no category filter, single country).
  const breakdown = useMemo(() => {
    if (tradeCategory || !target || !period) return [];
    const trade=tradeRecordAt(target,period);if(!trade)return [];
    const keys = new Set([...Object.keys(trade.exports?.categories??{}),...Object.keys(trade.imports?.categories??{})]);
    return Array.from(keys)
      .map((key) => ({ key, label: catLabel(key), value: catValue(target, key) }))
      .filter((r): r is typeof r & {value:number} => r.value != null)
      .sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
  }, [target, tradeCategory, tradeFlow, freq, period, factor]);

  const flowWord = tradeFlow === "exports" ? tr.t("exports") : tradeFlow === "imports" ? tr.t("imports") : tr.t("balanceExpImp");

  // Horizontal bars for ranking / breakdown.
  const horizontalBars = (rows: Array<{ name: string; value: number }>): EChartsOption => {
    const ordered = [...rows].reverse();
    return {
      backgroundColor: "transparent",
      grid: { left: 8, right: 90, top: 8, bottom: 8, containLabel: true },
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        borderWidth: 0,
        backgroundColor: "rgba(28,31,28,0.92)",
        textStyle: { color: "#f4f3ee", fontSize: 12 },
        valueFormatter: (v) => (v == null ? "s/d" : formatMoney(Number(v), baseCurrency))
      },
      xAxis: { type: "value", axisLabel: { show: false }, splitLine: { lineStyle: { color: "#ecebe3" } } },
      yAxis: {
        type: "category" as const,
        data: ordered.map((r) => r.name),
        axisTick: { show: false },
        axisLine: { lineStyle: { color: "#dcdbd2" } },
        axisLabel: { color: "#6b6f68", fontSize: 12 }
      },
      series: [
        {
          type: "bar",
          data: ordered.map((r, i) => ({
            value: r.value,
            itemStyle: { color: CATEGORY_COLORS[(ordered.length - 1 - i) % CATEGORY_COLORS.length], borderRadius: [0, 3, 3, 0] }
          })),
          barWidth: "62%",
          label: {
            show: true,
            position: "right",
            color: "#8a8d86",
            fontSize: 11,
            formatter: (p) => formatMoney(Number(p.value), baseCurrency)
          }
        }
      ]
    } as EChartsOption;
  };

  // Grouped horizontal bars BY CATEGORY with one bar per selected country, so
  // the breakdown keeps the single-country layout (categories on the Y axis)
  // while adding a bar per country to compare them within each category.
  const multiCatKeys = useMemo(() => {
    const keys = cats.map((c) => c.key).filter((k) => selectedCountries.some((c) => catValue(c, k) != null));
    const agg = (k: string) => selectedCountries.reduce((s, c) => s + Math.abs(catValue(c, k)??0), 0);
    return keys.sort((a, b) => agg(b) - agg(a));
  }, [cats, selectedCountries, tradeFlow, freq, period, factor]);

  const multiBreakdownOption: EChartsOption = useMemo(() => {
    const ordered = [...multiCatKeys].reverse(); // largest category on top
    return {
      backgroundColor: "transparent",
      grid: { left: 8, right: 90, top: 28, bottom: 8, containLabel: true },
      legend: { top: 0, right: 0, textStyle: { color: "#6b6f68", fontSize: 11 }, itemWidth: 12, itemHeight: 8 },
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        borderWidth: 0,
        backgroundColor: "rgba(28,31,28,0.92)",
        textStyle: { color: "#f4f3ee", fontSize: 12 },
        valueFormatter: (v) => (v == null ? "s/d" : formatMoney(Number(v), baseCurrency))
      },
      xAxis: { type: "value", axisLabel: { show: false }, splitLine: { lineStyle: { color: "#ecebe3" } } },
      yAxis: {
        type: "category" as const,
        data: ordered.map((k) => catLabel(k)),
        axisTick: { show: false },
        axisLine: { lineStyle: { color: "#dcdbd2" } },
        axisLabel: { color: "#6b6f68", fontSize: 12 }
      },
      series: selectedCountries.map((c, idx) => ({
        name: c.name,
        type: "bar",
        data: ordered.map((k) => catValue(c, k)),
        barMaxWidth: 16,
        itemStyle: { color: CATEGORY_COLORS[idx % CATEGORY_COLORS.length], borderRadius: [0, 3, 3, 0] }
      }))
    } as EChartsOption;
  }, [multiCatKeys, selectedCountries, tradeFlow, freq, period, factor, baseCurrency]);

  // Evolution of observed annual WDI trade for the active country.
  const evoFreq: Frequency = "A";
  const evoOption: EChartsOption | null = useMemo(() => {
    const data = target?.tradeAnnual;
    if (!data) return null;
    const periods = Object.keys(data).sort();
    if (!periods.length) return null;
    const labels = periods.map((p) => formatPeriod(p, evoFreq));
    const series =
      tradeFlow === "exports"
        ? [{ name: tr.t("exports"), color: "#3f7155", data: periods.map((p) => data[p].exports * factor) }]
        : tradeFlow === "imports"
        ? [{ name: tr.t("imports"), color: "#c98a6b", data: periods.map((p) => data[p].imports * factor) }]
        : [
            { name: tr.t("exports"), color: "#3f7155", data: periods.map((p) => data[p].exports * factor) },
            { name: tr.t("imports"), color: "#c98a6b", data: periods.map((p) => data[p].imports * factor) }
          ];
    return {
      backgroundColor: "transparent",
      grid: { left: 8, right: 16, top: 28, bottom: 8, containLabel: true },
      legend: { top: 0, right: 0, textStyle: { color: "#6b6f68", fontSize: 11 }, itemWidth: 12, itemHeight: 8 },
      tooltip: {
        trigger: "axis",
        borderWidth: 0,
        backgroundColor: "rgba(28,31,28,0.92)",
        textStyle: { color: "#f4f3ee", fontSize: 12 },
        valueFormatter: (v) => (v == null ? "s/d" : formatMoney(Number(v), baseCurrency))
      },
      xAxis: {
        type: "category" as const,
        data: labels,
        axisTick: { show: false },
        axisLine: { lineStyle: { color: "#dcdbd2" } },
        axisLabel: { color: "#6b6f68", fontSize: 11 }
      },
      yAxis: { type: "value", axisLabel: { show: false }, splitLine: { lineStyle: { color: "#ecebe3" } } },
      series: series.map((s) => ({
        name: s.name,
        type: "bar",
        data: s.data,
        barMaxWidth: 18,
        itemStyle: { color: s.color, borderRadius: [3, 3, 0, 0] }
      }))
    } as EChartsOption;
  }, [target, evoFreq, tradeFlow, factor, baseCurrency]);

  const targetRec = target ? tradeRecAt(target, freq, period) : null;

  return (
    <section className="rounded-md border border-stone-200 bg-white/70 p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xs font-medium uppercase tracking-[0.18em] text-stone-500">
          {tr.t("tradeTitle")}
          {periodLabel && <span className="ml-2 normal-case tracking-normal text-stone-400">· {periodLabel}</span>}
        </h2>
      </div>

      <p className="mb-4 text-xs text-stone-500">{lang==="es"?"Totales: Banco Mundial / BEA / Eurostat (bienes y servicios). Categorías: UN Comtrade / Eurostat Comext (bienes, año publicado); conversión Comext con cambio medio anual BCE.":lang==="zh"?"总量：世界银行 / BEA / Eurostat（商品和服务）；分类：UN Comtrade / Eurostat Comext（商品，仅发布年份）。":"Totals: World Bank / BEA / Eurostat (goods and services). Categories: UN Comtrade / Eurostat Comext (goods, published year); Comext uses ECB annual FX."}</p>
      {tradeCountries.length === 0 ? (
        <p className="py-8 text-center text-sm text-stone-400">{tr.t("noTradePeriod")}</p>
      ) : tradeCategory ? (
        <>
          <p className="mb-3 text-xs text-stone-400">
            {flowWord} · <span className="font-medium text-stone-600">{catLabel(tradeCategory)}</span> ·{" "}
            {multi ? tr.t("comparisonSelected") : tr.t("rankingCountries")} ({tr.t("valueIn")} {baseCurrency}
            {periodLabel ? `, ${periodLabel}` : ""})
          </p>
          <Chart option={horizontalBars(ranking.map((r) => ({ name: r.country.name, value: r.value })))} height={Math.max(220, ranking.length * 28)} />
        </>
      ) : multi ? (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className="text-xs text-stone-400">{tr.t("comparisonByCategoryOf")}</span>
            {selectedCountries.map((c) => (
              <span key={c.iso3} className="inline-flex items-center gap-1">
                <Flag iso2={c.iso2} className="h-3.5 w-5 rounded-[2px] shadow-[0_0_0_1px_rgba(0,0,0,0.06)]" />
                <span className="text-xs text-stone-600">{c.name}</span>
              </span>
            ))}
            <span className="text-xs text-stone-400">· {flowWord} ({tr.t("valueIn")} {baseCurrency}{periodLabel ? `, ${periodLabel}` : ""})</span>
          </div>
          {multiCatKeys.length === 0 ? (
            <p className="py-8 text-center text-sm text-stone-400">{tr.t("noCategorySelected")}</p>
          ) : (
            <Chart option={multiBreakdownOption} height={Math.max(280, multiCatKeys.length * (selectedCountries.length * 16 + 16))} />
          )}
        </>
      ) : target ? (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <Flag iso2={target.iso2} className="h-5 w-7 rounded-[2px] shadow-[0_0_0_1px_rgba(0,0,0,0.06)]" />
              <span className="font-serif text-lg font-medium text-stone-900">{target.name}</span>
              {periodLabel && <span className="text-xs text-stone-400">· {periodLabel}</span>}
            </div>
            {targetRec && <div className="ml-auto flex gap-5 text-right">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-stone-400">{tr.t("exports")}</p>
                <p className="font-serif text-lg text-stone-900">{formatMoney(targetRec.exports * factor, baseCurrency)} <SourceInfo {...(target.tradeAnnualSources?.[period??""]??{name:"World Bank WDI",url:"https://data.worldbank.org"})} label={tr.t("dataSources")}/></p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-stone-400">{tr.t("imports")}</p>
                <p className="font-serif text-lg text-stone-900">{formatMoney(targetRec.imports * factor, baseCurrency)} <SourceInfo {...(target.tradeAnnualSources?.[period??""]??{name:"World Bank WDI",url:"https://data.worldbank.org"})} label={tr.t("dataSources")}/></p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-stone-400">{tr.t("balanceShort")}</p>
                <p className="font-serif text-lg text-stone-900">
                  {formatMoney((targetRec.exports - targetRec.imports) * factor, baseCurrency)}
                </p>
              </div>
            </div>}
          </div>
          <p className="mb-2 text-xs text-stone-400">
            {tr.t("byProductCategory", { flow: flowWord })} {period&&breakdown.length>0&&<SourceInfo {...goodsTradeSource(target,period)} label={tr.t("dataSources")}/>}
          </p>
          {breakdown.length ? <Chart option={horizontalBars(breakdown.map((r) => ({ name: r.label, value: r.value })))} height={Math.max(220, breakdown.length * 30)} /> : <p className="py-4 text-sm text-stone-500">{noData(lang)}</p>}
          {evoOption && (
            <div className="mt-6 border-t border-stone-200 pt-4">
              <p className="mb-2 text-xs text-stone-400">
                {tr.t("evolution", { adj: tr.freqAdj(evoFreq), flow: flowWord, cur: baseCurrency })}
              </p>
              <Chart option={evoOption} height={220} />
            </div>
          )}
        </>
      ) : (
        <p className="py-8 text-center text-sm text-stone-400">{tr.t("selectTradeCountry")}</p>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Category pills + tab navigation
// ---------------------------------------------------------------------------

function GlobalCurrencySelector() {
  const { baseCurrency, setBaseCurrency, lang } = useMacroStore();
  const tr = createT(lang);
  return (
    <label className="inline-flex items-center gap-1.5">
      <span className="text-stone-400">{tr.t("currency")}</span>
      <span className="inline-flex items-center rounded border border-stone-300 bg-white pl-1.5">
        <Flag
          iso2={baseCurrencies.find((b) => b.code === baseCurrency)?.flag ?? "EU"}
          className="h-3 w-4 rounded-[2px] shadow-[0_0_0_1px_rgba(0,0,0,0.06)]"
        />
        <select
          value={baseCurrency}
          onChange={(event) => setBaseCurrency(event.target.value)}
          className="bg-transparent px-1 py-0.5 text-[11px] text-stone-700 focus:outline-none"
        >
          {baseCurrencies.map((b) => (
            <option key={b.code} value={b.code}>
              {b.code}
            </option>
          ))}
        </select>
      </span>
    </label>
  );
}

function LanguageSelector() {
  const { lang, setLang } = useMacroStore();
  const tr = createT(lang);
  return (
    <label className="inline-flex items-center gap-1.5">
      <span className="text-stone-400">{tr.t("language")}</span>
      <select
        value={lang}
        onChange={(event) => setLang(event.target.value as Lang)}
        className="rounded border border-stone-300 bg-white px-1.5 py-0.5 text-[11px] text-stone-700 focus:outline-none"
      >
        {languages.map((l) => (
          <option key={l.code} value={l.code}>
            {l.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function DataUpdatedBadge({ date }: { date: string }) {
  const lang = useMacroStore((s) => s.lang);
  const tr = createT(lang);
  return (
    <span className="inline-flex items-center gap-1.5 rounded border border-stone-300 bg-white px-2 py-0.5 text-[11px] text-stone-500">
      <span>{tr.t("dataUpdated")}</span>
      <time dateTime={date} className="font-medium text-stone-800">
        {date}
      </time>
    </span>
  );
}

function HeaderNav({onNavigate}:{onNavigate?:()=>void}) {
  const { category, metric, setCategory, setMetric, lang } = useMacroStore();
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState(category);
  const tr = createT(lang);
  const current = categories.find((item) => item.key === preview) ?? categories[0];
  return (
    <div className="relative min-w-0" onMouseEnter={() => { setPreview(category); setOpen(true); }} onMouseLeave={() => setOpen(false)}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
      onKeyDown={(event) => { if (event.key === "Escape") { setOpen(false); event.currentTarget.querySelector('button')?.focus(); } }}>
      <button type="button" aria-expanded={open} aria-controls="atlas-navigation"
        onClick={() => { setPreview(category); setOpen(!open); }}
        onKeyDown={(event) => { if (event.key === "ArrowDown") { event.preventDefault(); setOpen(true); } }}
        className="flex min-h-9 items-center gap-2 rounded px-2 text-left text-sm text-stone-900 hover:bg-stone-200 focus-visible:outline focus-visible:outline-2">
        <span className="font-medium">{tr.cat(category)}</span>
        <span aria-hidden="true">/</span>
        <span>{tr.tab(tabForMetric(metric).key)}</span>
        <ChevronDown size={14} aria-hidden="true" className="shrink-0" />
      </button>
      {open && <nav id="atlas-navigation" aria-label={tr.cat(category)} className="absolute left-0 top-full z-50 grid w-[min(560px,calc(100vw-48px))] grid-cols-2 overflow-hidden rounded-md border border-stone-300 bg-white shadow-lg">
        <div className="max-h-[60vh] overflow-y-auto border-r border-stone-200 p-1.5">
          {categories.map((item) => <button type="button" key={item.key}
            onMouseEnter={() => setPreview(item.key)} onFocus={() => setPreview(item.key)} onClick={() => setPreview(item.key)}
            aria-pressed={preview === item.key}
            className={`flex w-full items-center justify-between gap-2 rounded px-3 py-2.5 text-left text-sm ${preview === item.key ? "bg-stone-100 font-medium text-stone-900" : "text-stone-600 hover:bg-stone-50"}`}>
            {tr.cat(item.key)}<ChevronRight size={14} aria-hidden="true" className="shrink-0" />
          </button>)}
        </div>
        <div className="max-h-[60vh] overflow-y-auto p-1.5">
          {current.tabs.map((item) => <button type="button" key={item.key}
            aria-current={tabForMetric(metric).key === item.key ? "page" : undefined}
            title={item.desc ? tr.tabDesc(item.key) : undefined}
            onClick={() => { if (current.key !== category) setCategory(current.key); setMetric(item.metrics[0].key); setOpen(false); onNavigate?.(); }}
            className={`block w-full rounded px-3 py-2.5 text-left text-sm ${tabForMetric(metric).key === item.key ? "bg-stone-900 text-white" : "text-stone-600 hover:bg-stone-100"}`}>
            {tr.tab(item.key)}
          </button>)}
        </div>
      </nav>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main Dashboard
// ---------------------------------------------------------------------------

export function Dashboard() {
  const state = useDataset();
  const [comparisonOpen, setComparisonOpen] = useState(false);
  const [comparisonCountries, setComparisonCountries] = useState<string[]>([]);
  const {
    metric, setMetric,
    frequency, setFrequency,
    period, setPeriod,
    continent, selected, search,
    focusedCountry, reset, clearSelection,
    baseCurrency, tradeFlow, setTradeFlow,
    tradeCategory, setTradeCategory, tradeMetric, setTradeMetric, lang
  } = useMacroStore();
  const tr = createT(lang);
  const tradeShare = tradeMetric === "share";

  const data = state.status === "ready" ? state.data : null;
  const countries = useMemo(() => data?.countries ?? [], [data]);

  const tab = tabForMetric(metric);
  const meta = metricConfig(metric);
  const view = tab.view;
  const isGlobal = meta.scope === "global" || meta.scope === "globalMulti";

  // Periods available for current metric/frequency
  const { metricPeriods, defaultPeriod } = useMemo(() => {
    const all = data?.periods[frequency] ?? [];

    if (isGlobal) {
      const gKey = meta.globalKeys?.[0];
      if (gKey && data?.global) {
        const series = globalSeriesAt(data.global, gKey, frequency);
        const withData = all.filter((p) => series[p] != null);
        return { metricPeriods: withData, defaultPeriod: withData.at(-1) ?? null };
      }
      return { metricPeriods: all, defaultPeriod: all.at(-1) ?? null };
    }

    const counts = all.map((p) => countries.reduce((n, c) => n + (valueAt(c, metric, frequency, p) != null ? 1 : 0), 0));
    const withData = all.filter((_, i) => counts[i] > 0);
    const threshold = Math.max(0, ...counts) * 0.5;
    let def: string | null = null;
    for (let i = all.length - 1; i >= 0; i -= 1) {
      if (counts[i] > 0 && counts[i] >= threshold) {
        def = all[i];
        break;
      }
    }
    return { metricPeriods: withData, defaultPeriod: def ?? withData.at(-1) ?? null };
  }, [data, countries, metric, frequency, isGlobal, meta.globalKeys]);

  const isTrade = view === "trade";
  const tradeMode: TradeMode = tradeShare ? "share" : "value";
  const tradeFactor = data ? usdToBaseFactor(data.global, baseCurrency) ?? 1 : 1;
  // Make USD-denominated metrics (GDP per capita, oil) honour the global currency.
  setMoneyContext(baseCurrency, tradeFactor);

  // Trade uses its own period catalogue (annual/quarterly/monthly), independent
  // from the generic dataset periods, since trade has its own coverage.
  const activePeriods = isTrade ? data?.tradePeriods?.[frequency] ?? [] : metricPeriods;
  const tradeDefault = isTrade ? [...activePeriods].reverse().find(p => {
    const relevant = selected.length ? countries.filter(c=>selected.includes(c.iso3)) : countries;
    return relevant.filter(c=>tradeRecAt(c,frequency,p)!=null).length >= Math.max(1,Math.ceil(relevant.length*(selected.length?1:0.5)));
  }) ?? activePeriods.at(-1) ?? null : null;
  const effectivePeriod = isTrade
    ? (period && activePeriods.includes(period) ? period : tradeDefault)
    : (period && metricPeriods.includes(period) ? period : defaultPeriod) ?? null;

  // Single resolver used across list / map / KPIs so everything stays in sync
  // with mode (variacion/valor), flow (total/exp/imp), frequency and period.
  const tradeResolve = (country: CountryRow): number | null =>
    tradeValueAt(country, { mode: tradeMode, flow: tradeFlow, freq: frequency, period: effectivePeriod, factor: tradeFactor });
  const tradeFmt = (value: number | null): string =>
    value == null ? noData(lang) : tradeShare ? formatValue(value, "tradeBalance") : formatMoney(value, baseCurrency);

  const scopeRows = useMemo(
    () => (continent ? countries.filter((country) => country.continent === continent) : countries),
    [countries, continent]
  );

  const listRows = useMemo(() => {
    const query = normalize(search.trim());
    if (!query) return scopeRows;
    return scopeRows.filter((country) => normalize(country.name).includes(query));
  }, [scopeRows, search]);

  const compareRows = useMemo(
    () => selected.map((iso3) => countries.find((country) => country.iso3 === iso3)).filter((c): c is CountryRow => Boolean(c)),
    [countries, selected]
  );

  const scopeLabel = continent ? tr.continent(continent) : tr.t("world");
  const kpiRows = compareRows.length ? compareRows : scopeRows;
  const average = isGlobal
    ? null
    : isTrade
    ? averageBy(kpiRows, tradeResolve)
    : averageAt(kpiRows, metric, frequency, effectivePeriod);
  const { top, bottom } = isGlobal
    ? { top: null, bottom: null }
    : isTrade
    ? extremesBy(scopeRows, tradeResolve)
    : extremesAt(scopeRows, metric, frequency, effectivePeriod);
  const focused = focusedCountry ? countries.find((country) => country.iso3 === focusedCountry) ?? null : null;
  const seriesRows = compareRows.length ? compareRows : rankAt(scopeRows, metric, frequency, effectivePeriod).slice(0, 6);

  // Trade target (mirrors TradePanel selection) for synced insights/map.
  const tradeCountries = useMemo(() => countries.filter((c) => c.trade), [countries]);
  const tradeTarget = useMemo(() => {
    if (view !== "trade" || !tradeCountries.length) return null;
    return (
      (focusedCountry && tradeCountries.find((c) => c.iso3 === focusedCountry)) ||
      (selected.length ? tradeCountries.find((c) => selected.includes(c.iso3)) ?? null : null) ||
      [...tradeCountries].sort((a, b) => b.trade!.exports.total - a.trade!.exports.total)[0] ||
      null
    );
  }, [view, tradeCountries, focusedCountry, selected]);

  // Country whose series drives the insights for non-trade views.
  const insightSubject = focused ?? compareRows[0] ?? seriesRows[0] ?? null;

  const insights = useMemo(() => {
    if (!data) return [];
    return buildInsights({
      data,
      view,
      isGlobal,
      metric,
      freq: frequency,
      period: effectivePeriod,
      subject: insightSubject,
      compareRows,
      scopeLabel,
      baseCurrency,
      tradeFlow,
      tradeShare,
      tradeTarget,
      tradeFactor
    });
  }, [data, view, isGlobal, metric, frequency, effectivePeriod, insightSubject, compareRows, scopeLabel, baseCurrency, tradeFlow, tradeShare, tradeTarget, tradeFactor]);

  const insightsKey = `${view ?? "country"}-${metric}-${frequency}-${effectivePeriod ?? ""}-${tradeFlow}-${tradeShare ? "s" : "v"}-${selected.join(",")}-${insightSubject?.iso3 ?? tradeTarget?.iso3 ?? ""}`;

  if (state.status !== "ready" || !data) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#f6f5f0] text-stone-500">
        {state.status === "error" ? (
          <div className="text-center">
            <p className="text-sm">{tr.t("loadError")}</p>
            <p className="mt-1 text-xs text-stone-400">{state.error}</p>
          </div>
        ) : (
          <p className="text-sm">{tr.t("loading")}</p>
        )}
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#f6f5f0] text-stone-900">
      {/* Global top bar: title + category (left) and currency + language (right),
          common to every view. Keeping the title here fixes the controls below in
          place so they don't shift when the category name changes width. */}
      <div className="border-b border-stone-200 bg-stone-100/70">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-x-6 gap-y-1.5 px-6 py-2 text-[11px]">
          <div className="flex min-w-0 flex-wrap items-center gap-x-3">
            <span className="text-[10px] uppercase tracking-[0.32em] text-stone-400">Macroeconomic Atlas</span>
            <HeaderNav onNavigate={() => setComparisonOpen(false)} />
            <button type="button" onClick={() => setComparisonOpen(v=>!v)} aria-pressed={comparisonOpen} className={`rounded border px-3 py-1.5 text-xs font-medium ${comparisonOpen ? "border-[#234c3a] bg-[#234c3a] text-white" : "border-stone-300 bg-white text-stone-700"}`}>{lang==="es"?"Comparativa":lang==="zh"?"国家对比":"Compare"}</button>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <GlobalCurrencySelector />
            <LanguageSelector />
            <DataUpdatedBadge date={data.updatedAt} />
            <AboutButton dataset={data} />
          </div>
        </div>
      </div>
      {comparisonOpen ? <Comparison data={data} lang={lang} baseCurrency={baseCurrency} selected={comparisonCountries} setSelected={setComparisonCountries} /> : <>
      <header className="border-b border-stone-200">
        <div data-testid="analysis-toolbar" className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-4 px-6 py-3">
          <div data-testid="toolbar-insights" className="min-w-0 flex-[1_1_360px]">
            <p className="mb-1 text-[10px] font-medium uppercase tracking-[0.18em] text-stone-400">{tr.t("insightsAuto")}</p>
            <InsightsCarousel key={insightsKey} insights={insights} />
          </div>
          <div data-testid="toolbar-controls" className="ml-auto flex max-w-full flex-[0_1_auto] flex-wrap items-center justify-end gap-3 lg:max-w-[55%]">
            {tab.metrics.length > 1 && (
              <Segmented
                options={tab.metrics.map((item) => ({ key: item.key, label: tr.mShort(item.key) }))}
                value={metric}
                onChange={setMetric}
              />
            )}
            {!view && meta.freqs.length > 1 && (
              <Segmented
                options={meta.freqs.map((f) => ({ key: f, label: tr.freqShort(f) }))}
                value={frequency}
                onChange={setFrequency}
              />
            )}
            {view === "trade" && (
              <>
                <Segmented
                  options={[{ key: "share", label: tr.t("variation") }, { key: "value", label: tr.t("value") }]}
                  value={tradeMetric}
                  onChange={setTradeMetric}
                />
                <Segmented
                  options={[{ key: "total", label: tr.t("total") }, { key: "exports", label: tr.t("exports") }, { key: "imports", label: tr.t("imports") }]}
                  value={tradeFlow}
                  onChange={setTradeFlow}
                />
                {meta.freqs.length > 1 && (
                  <Segmented
                    options={meta.freqs.map((f) => ({ key: f, label: tr.freqShort(f) }))}
                    value={frequency}
                    onChange={setFrequency}
                  />
                )}
                <select aria-label={tr.t("category")} value={tradeCategory ?? ""}
                  onChange={(event) => setTradeCategory(event.target.value || null)}
                  className="max-w-full rounded-md border border-stone-300 bg-white px-2 py-1.5 text-sm text-stone-800">
                  <option value="">{tr.t("allBreakdown")}</option>
                  {data.global.tradeCategories.map((item) => <option key={item.key} value={item.key}>{tr.tradeCat(item.key)}</option>)}
                </select>
              </>
            )}
            {(!view || view === "trade") && (
              <div className="flex items-center gap-2">
                <span className="text-xs uppercase tracking-[0.18em] text-stone-400">{tr.t("period")}</span>
                <PeriodSelector periods={activePeriods} value={effectivePeriod} freq={frequency} onChange={setPeriod} />
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1500px] px-6 py-6">
        {view === "fx" ? (
          <FxView global={data.global} />
        ) : view === "indices" ? (
          <IndicesView global={data.global} />
        ) : isGlobal ? (
          /* GLOBAL indicator layout — large chart, no map */
          <>
            <GlobalTimeSeries global={data.global} metric={metric} freq={frequency} periods={metricPeriods} />
            <GlobalSpread global={data.global} metric={metric} factor={tradeFactor} currency={baseCurrency} />
          </>
        ) : (
          /* COUNTRY indicator layout — map + ranking + comparison */
          <>
            <div className="grid gap-5 lg:grid-cols-[280px_1fr_236px]">
              {/* Left: search + countries */}
              <aside className="flex max-h-[640px] flex-col rounded-md border border-stone-200 bg-white/70">
                <div className="border-b border-stone-200">
                  <div className="flex items-center justify-between px-3 pt-3">
                    <h2 className="text-xs font-medium uppercase tracking-[0.18em] text-stone-500">{tr.t("countries")}</h2>
                    <span className="text-[10px] uppercase tracking-wider text-stone-400">
                      {isTrade
                        ? `${tradeFlow === "exports" ? tr.t("exportsShort") : tradeFlow === "imports" ? tr.t("importsShort") : tr.t("balanceShort")} · ${tradeShare ? tr.t("pctGdp") : baseCurrency}`
                        : `${meta.unit === "USD" ? baseCurrency : meta.unit} · ${tr.freqAdj(frequency)}`}
                    </span>
                  </div>
                  <SearchBox />
                </div>
                <div className="flex-1 overflow-y-auto">
                  <CountryList
                    rows={listRows}
                    metric={metric}
                    freq={frequency}
                    period={effectivePeriod}
                    resolve={isTrade ? tradeResolve : undefined}
                    fmt={isTrade ? tradeFmt : undefined}
                  />
                </div>
              </aside>

              {/* Center: map */}
              <section className="relative flex min-h-[520px] flex-col overflow-hidden rounded-md border border-stone-200 bg-white/70">
                <div className="flex items-center justify-between gap-3 px-5 pt-4">
                  <h2 className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium uppercase tracking-[0.18em] text-stone-500">
                    {compareRows.length > 0 ? (
                      <span className="flex flex-wrap items-center gap-1.5">
                        {compareRows.map((c) => (
                          <Flag
                            key={c.iso3}
                            iso2={c.iso2}
                            className="h-4 w-6 rounded-[2px] shadow-[0_0_0_1px_rgba(0,0,0,0.06)]"
                          />
                        ))}
                        {compareRows.length === 1 && (
                          <span className="normal-case tracking-normal text-stone-700">{compareRows[0].name}</span>
                        )}
                      </span>
                    ) : (
                      <span>{scopeLabel}</span>
                    )}
                    {view === "trade" ? (
                      <span className="font-normal normal-case tracking-normal text-stone-400">
                        · {tradeFlow === "exports" ? tr.t("exports") : tradeFlow === "imports" ? tr.t("imports") : tr.t("tradeBalance")} (
                        {tradeShare ? tr.t("pctGdp") : baseCurrency}){effectivePeriod ? ` · ${formatPeriod(effectivePeriod, frequency)}` : ""}
                      </span>
                    ) : (
                      effectivePeriod && (
                        <span className="font-normal normal-case tracking-normal text-stone-400">
                          · {formatPeriod(effectivePeriod, frequency)}
                        </span>
                      )
                    )}
                  </h2>
                  <div className="flex shrink-0 items-center gap-3">
                    {selected.length > 0 && (
                      <button
                        onClick={clearSelection}
                        className="text-xs text-stone-400 underline-offset-2 hover:text-stone-700 hover:underline"
                      >
                        {tr.t("resetSelection")}
                      </button>
                    )}
                    {(focusedCountry || continent || search) && (
                      <button
                        onClick={reset}
                        className="text-xs text-stone-400 underline-offset-2 hover:text-stone-700 hover:underline"
                      >
                        {tr.t("seeWorld")}
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex-1">
                  {isTrade ? (
                    <WorldMap
                      metric={metric}
                      freq={frequency}
                      period={effectivePeriod}
                      rows={scopeRows}
                      allCountries={countries}
                      resolve={tradeResolve}
                      valueFmt={tradeFmt}
                      colorKind={tradeFlow === "total" ? "growth" : "level"}
                    />
                  ) : (
                    <WorldMap metric={metric} freq={frequency} period={effectivePeriod} rows={scopeRows} allCountries={countries} />
                  )}
                </div>
              </section>

              {/* Right: KPI + continent + extremes */}
              <aside className="flex flex-col gap-5">
                <div className="rounded-md border border-stone-200 bg-white/70 px-5 py-6 text-center">
                  <p className="text-xs uppercase tracking-[0.18em] text-stone-400">
                    {tr.t("average")} · {compareRows.length ? tr.t("selectedShort", { n: compareRows.length }) : scopeLabel}
                  </p>
                  <p className="mt-3 font-serif text-4xl font-medium tracking-tight text-stone-900">
                    {isTrade ? tradeFmt(average) : formatValue(average, metric)}
                  </p>
                  <p className="mt-2 text-xs text-stone-400">
                    {tr.mLabel(metric)}
                    {effectivePeriod ? ` · ${formatPeriod(effectivePeriod, frequency)}` : ""}
                  </p>
                </div>

                <div className="rounded-md border border-stone-200 bg-white/70 p-4">
                  <h2 className="mb-3 text-xs font-medium uppercase tracking-[0.18em] text-stone-500">{tr.t("continent")}</h2>
                  <ContinentFilter />
                </div>

                {top && bottom && (
                  <div className="space-y-3 rounded-md border border-stone-200 bg-white/70 p-4">
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-stone-400">{tr.t("highest")} · {scopeLabel}</p>
                      <div className="mt-1 flex items-center gap-2">
                        <Flag iso2={top.iso2} className="h-3.5 w-5 rounded-[2px] shadow-[0_0_0_1px_rgba(0,0,0,0.06)]" />
                        <span className="flex-1 truncate text-sm text-stone-700">{top.name}</span>
                        <span className="font-serif text-sm text-stone-900">
                          {isTrade ? tradeFmt(tradeResolve(top)) : formatValue(valueAt(top, metric, frequency, effectivePeriod), metric)}
                        </span>
                      </div>
                    </div>
                    <div className="border-t border-stone-100 pt-3">
                      <p className="text-[10px] uppercase tracking-wider text-stone-400">{tr.t("lowest")} · {scopeLabel}</p>
                      <div className="mt-1 flex items-center gap-2">
                        <Flag iso2={bottom.iso2} className="h-3.5 w-5 rounded-[2px] shadow-[0_0_0_1px_rgba(0,0,0,0.06)]" />
                        <span className="flex-1 truncate text-sm text-stone-700">{bottom.name}</span>
                        <span className="font-serif text-sm text-stone-900">
                          {isTrade ? tradeFmt(tradeResolve(bottom)) : formatValue(valueAt(bottom, metric, frequency, effectivePeriod), metric)}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </aside>
            </div>

            {!view && <CountryAnalysis rows={kpiRows} metric={metric} freq={frequency} period={effectivePeriod} factor={tradeFactor} currency={baseCurrency} />}
            <div className="mt-5">
              {view === "trade" ? (
                <TradePanel global={data.global} countries={countries} freq={frequency} period={effectivePeriod} />
              ) : (
                <CountryTimeSeries rows={seriesRows} metric={metric} freq={frequency} periods={metricPeriods} marker={effectivePeriod} />
              )}
            </div>
          </>
        )}
      </div>
      </>}
      <SiteFooter />
      <MacroAssistant data={data} context={{metric:view==="trade"?(tradeCategory&&tradeFlow!=="total"?tradeCategory+"_"+tradeFlow:tradeFlow==="exports"?(tradeShare?"expShare":"exports"):tradeFlow==="imports"?(tradeShare?"impShare":"imports"):tradeShare?"tradeBalance":"balanceValue"):metric,frequency,countries:(comparisonOpen?comparisonCountries:selected).slice(0,5),period:effectivePeriod??"",lang}}/>
    </main>
  );
}
