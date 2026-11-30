"""Fetch authoritative BLS & FRED labor datasets for Plate 04 via official public APIs.

Sources:
  1. BLS Public Data API v2 (https://api.bls.gov/publicAPI/v2/timeseries/data/)
     OEWS MSA 35620 (New York-Newark-Jersey City, NY-NJ) — employment, median & mean annual wages
     for Construction & Extraction occupations (SOC 47-*) plus Construction Managers (11-9021),
     Architects (17-1011), Civil Engineers (17-2051), Cost Estimators (13-1051), Drafters (17-3011).
  2. FRED BLS CPI-U (CPIAUCNS, 1913-present) for inflation adjustment to real 2025/2026 dollars.
  3. FRED BLS CES Construction Avg Hourly Earnings (CES2000000008, 1947-present).

Writes to data/raw/:
  oews_35620.json      BLS OEWS MSA 35620 occupations (employment, annual median, hourly median, annual mean)
  fred_cpi.csv         BLS CPI-U monthly index (1913-present)
  fred_ces_const.csv   BLS Construction avg hourly earnings (1947-present)

Run:
  uv run --with certifi python scripts/fetch_labor.py
"""
import json
import pathlib
import ssl
import time
import urllib.request

import certifi

SSL = ssl.create_default_context(cafile=certifi.where())
RAW = pathlib.Path(__file__).resolve().parent.parent / "data" / "raw"
RAW.mkdir(parents=True, exist_ok=True)

BLS_API = "https://api.bls.gov/publicAPI/v2/timeseries/data/"
FRED_CPI = "https://fred.stlouisfed.org/graph/fredgraph.csv?id=CPIAUCNS"
FRED_CES = "https://fred.stlouisfed.org/graph/fredgraph.csv?id=CES2000000008"
FRED_PPI_MAT = "https://fred.stlouisfed.org/graph/fredgraph.csv?id=WPUSI012011"
FRED_NBER_MAT = "https://fred.stlouisfed.org/graph/fredgraph.csv?id=M0468AUSM336NNBR"

# Core NYC building-delivery occupations (SOC 6-digit without hyphen)
OCCS = [
    ("470000", "Construction and Extraction Occupations (All SOC 47)"),
    ("471011", "First-Line Supervisors of Construction Trades"),
    ("472061", "Construction Laborers"),
    ("473010", "Helpers, Construction Trades"),
    ("472031", "Carpenters"),
    ("472111", "Electricians"),
    ("472152", "Plumbers, Pipefitters, and Steamfitters"),
    ("472141", "Painters, Construction and Maintenance"),
    ("472073", "Operating Engineers & Construction Equipment Operators"),
    ("472051", "Cement Masons and Concrete Finishers"),
    ("472021", "Brickmasons and Blockmasons"),
    ("472221", "Structural Iron and Steel Workers"),
    ("472211", "Sheet Metal Workers"),
    ("472181", "Roofers"),
    ("472081", "Drywall and Ceiling Tile Installers"),
    ("472044", "Tile and Stone Setters"),
    ("472121", "Glaziers"),
    ("474021", "Elevator and Escalator Installers and Repairers"),
    ("474011", "Construction and Building Inspectors"),
    ("119021", "Construction Managers"),
    ("171011", "Architects, Except Landscape and Naval"),
    ("172051", "Civil Engineers"),
    ("131051", "Cost Estimators"),
    ("173011", "Architectural and Civil Drafters"),
]

# Measure codes: 01 = employment, 04 = annual mean, 08 = hourly median, 13 = annual median
MEASURES = [("01", "emp"), ("13", "a_median"), ("08", "h_median"), ("04", "a_mean")]


def bls_post(series_ids):
    payload = json.dumps({"seriesid": series_ids, "startyear": "2023", "endyear": "2025"}).encode("utf-8")
    req = urllib.request.Request(
        BLS_API,
        data=payload,
        headers={"Content-Type": "application/json", "User-Agent": "NYC-Buildings-Research/1.0"},
    )
    with urllib.request.urlopen(req, timeout=60, context=SSL) as r:
        return json.loads(r.read().decode("utf-8"))


def fetch_oews_api():
    all_ids = [f"OEUM0035620000000{soc}{m}" for soc, _ in OCCS for m, _ in MEASURES]
    results = {}
    # BLS v2 public API accepts up to 25 series per call without a key
    for i in range(0, len(all_ids), 25):
        batch = all_ids[i : i + 25]
        resp = bls_post(batch)
        if resp.get("status") != "REQUEST_SUCCEEDED":
            print("  BLS API warning:", resp.get("message"))
        for s in resp.get("Results", {}).get("series", []):
            sid = s["seriesID"]
            data = s.get("data", [])
            if data:
                # Latest year first in BLS API response
                latest = sorted(data, key=lambda d: int(d["year"]), reverse=True)[0]
                val = latest["value"]
                try:
                    val = float(val)
                except ValueError:
                    val = None
                results[sid] = {"year": latest["year"], "value": val}
        time.sleep(0.4)

    rows = []
    ref_year = None
    for soc, title in OCCS:
        rec = {"soc": f"{soc[:2]}-{soc[2:]}", "title": title}
        for m, key in MEASURES:
            sid = f"OEUM0035620000000{soc}{m}"
            hit = results.get(sid)
            rec[key] = hit["value"] if hit else None
            if hit and not ref_year:
                ref_year = hit["year"]
        rows.append(rec)
    print(f"  BLS OEWS MSA 35620 ({ref_year}): fetched {sum(1 for r in rows if r['emp'])}/{len(rows)} occupations with employment")
    return {"source": BLS_API, "area": "35620", "areaTitle": "New York-Newark-Jersey City, NY-NJ", "year": ref_year, "rows": rows}


def fetch_url(url):
    req = urllib.request.Request(url, headers={"User-Agent": "NYC-Buildings-Research/1.0"})
    with urllib.request.urlopen(req, timeout=90, context=SSL) as r:
        return r.read()


if __name__ == "__main__":
    print("Fetching BLS OEWS MSA 35620 via official BLS Public Data API v2...")
    oews = fetch_oews_api()
    (RAW / "oews_35620.json").write_text(json.dumps(oews, indent=2))
    print("Fetching FRED CPI-U (1913-present)...")
    (RAW / "fred_cpi.csv").write_bytes(fetch_url(FRED_CPI))
    print("Fetching FRED BLS Construction Hourly Earnings (1947-present)...")
    (RAW / "fred_ces_const.csv").write_bytes(fetch_url(FRED_CES))
    print("Fetching FRED BLS PPI Construction Materials (1947-present) & NBER Building Materials (1890-1951)...")
    (RAW / "fred_ppi_materials.csv").write_bytes(fetch_url(FRED_PPI_MAT))
    (RAW / "fred_nber_materials.csv").write_bytes(fetch_url(FRED_NBER_MAT))
    print("Done.")
