"""IMF WEO full workbook, filtered by each series' explicit latest actual year.

DataMapper alone cannot separate estimates and projections. Never use a
country/series if its actual-year metadata is missing or its fiscal period is
non-calendar. Workbook revisions replace the snapshot only after validation.
"""
import io
import json
import math
import os
import re
import sys
import urllib.request
from datetime import date
from pathlib import Path
from urllib.parse import urljoin

import openpyxl

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "apps/web/public/data/weo-observed.json"
PAGE = "https://data.imf.org/datasets/WEO"
DEFS = {"NGDP_RPCH": ("gdp:A", "Percent"), "NGDPDPC": ("gdpPerCapita:A", "US dollar"),
        "PCPIPCH": ("cpi:A", "Percent"), "GGXCNL_NGDP": ("deficit:A", "Percent"),
        "GGXWDG_NGDP": ("publicDebt:A", "Percent")}

def request(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Macroeconomic-Dashboard/1.0"}), timeout=90) as r:
        return r.read()

def parse(content):
    sheet = openpyxl.load_workbook(io.BytesIO(content), read_only=True, data_only=True)["Countries"]
    rows = sheet.values
    headers = next(rows)
    ix = {key: n for n, key in enumerate(headers)}
    required = ("COUNTRY.ID", "INDICATOR.ID", "UNIT", "SCALE", "FREQUENCY",
                "LATEST_ACTUAL_ANNUAL_DATA", "START_END_MONTHS_OF_REPORTING_YEAR")
    if not all(k in ix for k in required):
        raise ValueError("Missing required WEO actual-year metadata")
    allowed = {c["iso3"] for c in json.loads((ROOT / "apps/web/public/data/gdp-dataset.json").read_text())["countries"]}
    result = {}
    for row in rows:
        def get(k):
            return row[ix[k]]
        code = get("INDICATOR.ID")
        iso = get("COUNTRY.ID")
        cutoff = get("LATEST_ACTUAL_ANNUAL_DATA")
        if code not in DEFS or iso not in allowed or not isinstance(cutoff, (int, float)) or not math.isfinite(cutoff):
            continue
        metric, unit = DEFS[code]
        if get("UNIT") != unit or get("SCALE") != "Units" or get("FREQUENCY") != "Annual":
            continue
        if code != "PCPIPCH" and get("START_END_MONTHS_OF_REPORTING_YEAR") != "January/December":
            continue
        values = {str(y): row[pos] for y, pos in ix.items() if isinstance(y, int) and
                  2005 <= y <= min(cutoff, date.today().year - 1) and
                  isinstance(row[pos], (int, float)) and math.isfinite(row[pos])}
        if values:
            result.setdefault(metric, {})[iso] = {"IMF-WEO-ACTUAL": values}
    if len(result.get("deficit:A", {})) < 50:
        raise ValueError("Unexpectedly sparse WEO historical data")
    return result

def main():
    cache = os.getenv("WEO_WORKBOOK")
    if cache:
        content = Path(cache).read_bytes()
    else:
        page = request(PAGE).decode("utf-8")
        match = re.search(r'href="([^"]+/WEO[^"/]+all\.xlsx)"', page, re.I)
        if not match:
            raise ValueError("Latest WEO workbook link not found")
        content = request(urljoin(PAGE, match.group(1)))
    series = parse(content)
    data = {"updatedAt": str(date.today()), "series": series,
            "sources": {"IMF-WEO-ACTUAL": {"name": "IMF WEO · historical, latest actual year cutoff",
                                           "url": PAGE}}}
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")
    print("IMF WEO actual countries:", {metric: len(values) for metric, values in series.items()})

if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        print("WEO refresh:", e, file=sys.stderr)
        if not OUT.exists():
            raise
