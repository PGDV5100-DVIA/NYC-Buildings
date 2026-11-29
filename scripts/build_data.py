"""Build the small JSON files the site reads, from the raw tables in data/raw/.

  python3 scripts/build_data.py

Writes:
  data/overview.json   Chapter 1: count and volume per year, 1880-2026 (running total)
  data/snapshot.json   Chapters 2-3: the 2026 stock by borough, era and land use

Every rule here is documented in README.md > Methods. Change one, change both.
"""
import json
import math
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
RAW, OUT = ROOT / "data" / "raw", ROOT / "data"

TA, TB = 1880, 2026
MODERN_YEAR = 1961                    # 1961 Zoning Resolution cut-off; see README > Methods
KEEP_CODES = {2100, 1006}             # building, cantilevered building
HIST_CODES = KEEP_CODES | {None}      # most historic demolitions carry no feature code
BORO = {"1": "Manhattan", "2": "Bronx", "3": "Brooklyn", "4": "Queens", "5": "Staten Island"}
# True sq ft = Shape__Area (Web Mercator m^2) * 10.7639 * cos^2(lat), one latitude per borough.
BORO_LAT = {"1": 40.78, "2": 40.85, "3": 40.65, "4": 40.71, "5": 40.58}
SQFT = {k: 10.7639 * math.cos(math.radians(v)) ** 2 for k, v in BORO_LAT.items()}
ROUNDED_YEARS = [1900, 1910, 1920, 1925, 1930, 1950]   # heaped construction years
# PLUTO land use codes folded to the six groups the site draws.
LANDUSE = {"1": "Residential", "2": "Residential", "3": "Residential", "4": "Mixed use",
           "5": "Commercial", "6": "Industrial", "7": "Other", "8": "Institutional",
           "9": "Open space", "10": "Other", "11": "Other"}


def load(name):
    d = json.loads((RAW / f"{name}.json").read_text())
    return [dict(zip(d["fields"], r)) for r in d["rows"]]


def boro(r):
    return (r["BASE_BBL"] or "")[:1]


def volume(r):
    return (r["HEIGHT_ROOF"] or 0) * (r["Shape__Area"] or 0) * SQFT.get(boro(r), SQFT["1"])


def bbl(v):
    return str(v).split(".")[0] if v else None


def main():
    cur = [r for r in load("citywide_current") if r["FEATURE_CODE"] in KEEP_CODES]
    his = [r for r in load("citywide_historic") if r["LAST_STATUS_TYPE"] == "Demolition" and r["DEMOLITION_YEAR"]]
    lu = {bbl(p["bbl"]): LANDUSE.get(p["landuse"], "Unknown") for p in load("pluto")}

    # ---- Chapter 1: per year [completed & standing, completed & since demolished, demolished] x [count, volume]
    tl = {y: [0] * 6 for y in range(TA, TB + 1)}
    base = {k: [0, 0] for k in ("standingBefore", "standingUnknown", "lostBefore", "lostUnknown")}
    dropped = {"noHeightStanding": 0, "noHeightLost": 0, "histOtherCode": 0}
    for r in cur:
        v, y = volume(r), r["CONSTRUCTION_YEAR"]
        dropped["noHeightStanding"] += not r["HEIGHT_ROOF"]
        key = "standingUnknown" if not y else "standingBefore" if y < TA else None
        if key:
            base[key][0] += 1; base[key][1] += v
        else:
            tl[y][0] += 1; tl[y][3] += v
    for r in his:
        if r["FEATURE_CODE"] not in HIST_CODES:
            dropped["histOtherCode"] += 1
            continue
        v, y, dy = volume(r), r["CONSTRUCTION_YEAR"], r["DEMOLITION_YEAR"]
        dropped["noHeightLost"] += not r["HEIGHT_ROOF"]
        key = "lostUnknown" if not y or y > dy else "lostBefore" if y < TA else None
        if key:
            base[key][0] += 1; base[key][1] += v
        else:
            tl[y][1] += 1; tl[y][4] += v
        if TA <= dy <= TB:
            tl[dy][2] += 1; tl[dy][5] += v
    overview = {
        "range": [TA, TB], "modernYear": MODERN_YEAR,
        "fields": ["year", "standing", "gone", "lost", "standingVol", "goneVol", "lostVol"],
        "timeline": [[y, *tl[y][:3], *(round(x) for x in tl[y][3:])] for y in sorted(tl)],
        "base": {k: [c, round(v)] for k, (c, v) in base.items()},
        "dropped": dropped, "rounded": ROUNDED_YEARS,
    }

    # ---- Chapters 2-3: the 2026 stock, one cell per borough x era x land use: [count, volume]
    cells, nolu = {}, 0
    for r in cur:
        b = BORO.get(boro(r))
        if not b:
            continue
        y = r["CONSTRUCTION_YEAR"]
        era = "unknown" if not y else "modern" if y >= MODERN_YEAR else "historic"
        use = lu.get(bbl(r["MAPPLUTO_BBL"])) or lu.get(bbl(r["BASE_BBL"])) or "Unknown"
        nolu += use == "Unknown"
        c = cells.setdefault(f"{b}|{era}|{use}", [0, 0])
        c[0] += 1; c[1] += volume(r)
    snapshot = {
        "year": TB, "modernYear": MODERN_YEAR,
        "fields": ["borough", "era", "landUse", "count", "volume"],
        "rows": [[*k.split("|"), c, round(v)] for k, (c, v) in sorted(cells.items())],
        "unmatchedLandUse": nolu,
    }

    for name, obj in (("overview", overview), ("snapshot", snapshot)):
        (OUT / f"{name}.json").write_text(json.dumps(obj, separators=(",", ":")))
    tc = sum(r[3] for r in snapshot["rows"]); tv = sum(r[4] for r in snapshot["rows"])
    for b in BORO.values():
        c = sum(r[3] for r in snapshot["rows"] if r[0] == b); v = sum(r[4] for r in snapshot["rows"] if r[0] == b)
        print(f"{b:14} {c / tc:6.1%} of buildings  {v / tv:6.1%} of volume")
    print("total", tc, "buildings;", f"{tv / 1e9:.1f}B cu ft;", nolu, "without a PLUTO land use;", dropped)


if __name__ == "__main__":
    main()
