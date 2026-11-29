"""Build data/landuse.json for Plate 03 by spatially joining NYC's 868,596 standing buildings
to the USDA NRCS NYC Soil Survey (SSURGO, 5 counties) and 2026 PLUTO land use.

Pure Python (standard library only) using a uniform spatial grid + ray-casting point-in-polygon.

Run:
  python3 scripts/build_landuse.py
"""
import json
import math
import pathlib
import re
from collections import Counter, defaultdict

ROOT = pathlib.Path(__file__).resolve().parent.parent
RAW, OUT = ROOT / "data" / "raw", ROOT / "data"

KEEP_CODES = {2100, 1006}
BORO = {"1": "Manhattan", "2": "Bronx", "3": "Brooklyn", "4": "Queens", "5": "Staten Island"}
BORO_LAT = {"1": 40.78, "2": 40.85, "3": 40.65, "4": 40.71, "5": 40.58}
SQFT = {k: 10.7639 * math.cos(math.radians(v)) ** 2 for k, v in BORO_LAT.items()}

# Folded 5 land-use groups for Plate 03 (strict fixed order in the horizontal icicle)
LU_ORDER = ["Residential", "Mixed use", "Commercial", "Institutional", "Industrial & Other"]
LU_MAP = {
    "1": "Residential", "2": "Residential", "3": "Residential",
    "4": "Mixed use",
    "5": "Commercial",
    "8": "Institutional",
    "6": "Industrial & Other", "7": "Industrial & Other",
    "9": "Industrial & Other", "10": "Industrial & Other", "11": "Industrial & Other",
}

GROUND_ORDER = [
    "Upland Till & Bedrock",
    "Outwash Plains (Farmland)",
    "Landfill & Made Land",
    "Filled Marsh & Wetland",
]

# Classify each USDA NRCS map unit into one of 4 plain-English pre-urban ground strata.
def classify_mapunit(muname, pms):
    name = (muname or "").lower()
    pm_str = " ".join(p.lower() for p in pms)

    # 1. Water / unmapped
    if name.strip() == "water":
        return None

    # 2. Filled Marsh & Wetland (explicit tidal marsh, estuarine, muck, swamp, ponded wetland)
    if any(k in name for k in (
        "tidal marsh", "marsh", "muck", "peat", "ipswich", "pawcatuck", "hook",
        "natchaug", "limerick", "pootatuck", "olinville", "swamp", "pond", "flooded",
        "wetland", "fluventic", "hapludolls", "endoaquolls", "haledon-hasbrouck", "hasbrouck",
    )) or any(k in pm_str for k in ("herbaceous organic", "woody organic", "estuarine", "lagoonal", "fluviomarine")):
        return "Filled Marsh & Wetland"

    # 3. Landfill & Made Land (explicit reclaimed substratum, rubble/artifactual fill, dredge spoils, coal ash, landfills)
    if any(k in name for k in (
        "reclaimed", "laguardia", "ebbets", "secaucus", "bigapple", "fortress",
        "breeze", "freshkills", "canarsie", "artifactual", "landfill", "dredge",
        "ash", "filled", "rubble", "beach", "dune", "verrazano", "barren", "udorthent",
    )) or "dredge spoils" in pm_str:
        return "Landfill & Made Land"

    # 4. Outwash Plains / 19th-Century Farmland Belt (outwash substratum, Flatbush, glaciofluvial plains)
    if any(k in name for k in (
        "outwash", "flatbush", "plymouth", "riverhead", "haven", "enfield",
        "hempstead", "carver", "montauk", "sudbury", "walpole", "scio", "tonawanda",
        "siwanoy", "eolian", "marine", "sandy",
    )) or any(k in pm_str for k in ("outwash", "glaciofluvial", "marine deposits")):
        return "Outwash Plains (Farmland)"

    # 5. Upland Glacial Till & Bedrock (till substratum, Greenbelt, Centralpark, Chatfield, Charlton, Hollis, Paxton, Boonton, rock outcrop)
    if any(k in name for k in (
        "till", "greenbelt", "centralpark", "chatfield", "charlton", "hollis",
        "paxton", "woodbridge", "boonton", "cheshire", "wethersfield", "rock outcrop",
        "watchung", "holyoke", "haledon", "ridgebury", "sutton", "canton",
    )) or "till" in pm_str or "drift" in pm_str:
        return "Upland Till & Bedrock"

    # Fallback: pure human-transported urban fill without natural substratum noted
    if "human-transported" in pm_str:
        return "Landfill & Made Land"
    return "Upland Till & Bedrock"


# Parse WKT POLYGON / MULTIPOLYGON into list of (outer_ring, [hole_rings])
RING_RE = re.compile(r"\(([^()]+)\)")


def parse_wkt_polygons(wkt):
    s = wkt.strip()
    if s.upper().startswith("MULTIPOLYGON"):
        body = s[s.find("((") + 1 : s.rfind("))") + 1]
        # Split polygons separated by ")), (("
        parts = re.split(r"\)\s*,\s*\(\(", body)
        polys = []
        for p in parts:
            rings = []
            for m in RING_RE.finditer("(" + p.strip("()") + ")"):
                pts = [tuple(map(float, pair.split()[:2])) for pair in m.group(1).split(",")]
                rings.append(pts)
            if rings:
                polys.append((rings[0], rings[1:]))
        return polys
    elif s.upper().startswith("POLYGON"):
        rings = []
        for m in RING_RE.finditer(s):
            pts = [tuple(map(float, pair.split()[:2])) for pair in m.group(1).split(",")]
            rings.append(pts)
        return [(rings[0], rings[1:])] if rings else []
    return []


def point_in_ring(x, y, ring):
    inside = False
    n = len(ring)
    x1, y1 = ring[-1]
    for i in range(n):
        x2, y2 = ring[i]
        if ((y1 > y) != (y2 > y)) and (x < (x2 - x1) * (y - y1) / (y2 - y1) + x1):
            inside = not inside
        x1, y1 = x2, y2
    return inside


def point_in_poly(x, y, bbox, outer, holes):
    if x < bbox[0] or x > bbox[2] or y < bbox[1] or y > bbox[3]:
        return False
    if not point_in_ring(x, y, outer):
        return False
    for h in holes:
        if point_in_ring(x, y, h):
            return False
    return True


def main():
    print("Loading USDA soil metadata & polygons...")
    meta = json.loads((RAW / "soils_meta.json").read_text())
    fi = {f: i for i, f in enumerate(meta["fields"])}
    mu_info = {}
    for r in meta["rows"]:
        mk = str(r[fi["mukey"]])
        d = mu_info.setdefault(mk, {"muname": r[fi["muname"]], "pms": set()})
        if r[fi["pmkind"]]:
            d["pms"].add(r[fi["pmkind"]])

    mu_class = {mk: classify_mapunit(v["muname"], v["pms"]) for mk, v in mu_info.items()}
    print("Mapunit classifications:", Counter(mu_class.values()))

    polys_raw = json.loads((RAW / "soils_polys.json").read_text())["rows"]
    # Build uniform spatial grid over NYC
    X0, X1, Y0, Y1 = -74.265, -73.695, 40.490, 40.920
    GX, GY = 120, 120
    dx, dy = (X1 - X0) / GX, (Y1 - Y0) / GY
    grid = defaultdict(list)

    parsed_count = 0
    for _, mk, wkt in polys_raw:
        gcls = mu_class.get(str(mk))
        if not gcls:
            continue
        for outer, holes in parse_wkt_polygons(wkt):
            xs = [p[0] for p in outer]
            ys = [p[1] for p in outer]
            bbox = (min(xs), min(ys), max(xs), max(ys))
            item = (gcls, bbox, outer, holes)
            ix0 = max(0, min(GX - 1, int((bbox[0] - X0) / dx)))
            ix1 = max(0, min(GX - 1, int((bbox[2] - X0) / dx)))
            iy0 = max(0, min(GY - 1, int((bbox[1] - Y0) / dy)))
            iy1 = max(0, min(GY - 1, int((bbox[3] - Y0) / dy)))
            for ix in range(ix0, ix1 + 1):
                for iy in range(iy0, iy1 + 1):
                    grid[(ix, iy)].append(item)
            parsed_count += 1
    print(f"Indexed {parsed_count:,} classified USDA soil polygons into {len(grid):,} grid cells.")

    def lookup_ground(lon, lat):
        ix = int((lon - X0) / dx)
        iy = int((lat - Y0) / dy)
        if not (0 <= ix < GX and 0 <= iy < GY):
            return None
        for gcls, bbox, outer, holes in grid.get((ix, iy), ()):
            if point_in_poly(lon, lat, bbox, outer, holes):
                return gcls
        # Tiny shoreline tolerance: check 4 adjacent cells if near a water edge
        for ox, oy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            for gcls, bbox, outer, holes in grid.get((ix + ox, iy + oy), ()):
                if bbox[0] - 0.001 <= lon <= bbox[2] + 0.001 and bbox[1] - 0.001 <= lat <= bbox[3] + 0.001:
                    if point_in_poly(lon, lat, bbox, outer, holes):
                        return gcls
        return None

    print("Spatially joining PLUTO lot centroids to USDA soil polygons...")
    coords = json.loads((RAW / "pluto_coords.json").read_text())["rows"]
    bbl_ground = {}
    matched_lots = 0
    for bbl, lon, lat in coords:
        g = lookup_ground(lon, lat)
        if g:
            bbl_ground[bbl] = g
            matched_lots += 1
    print(f"Matched {matched_lots:,} / {len(coords):,} PLUTO lots ({matched_lots / len(coords):.1%}).")

    print("Joining standing buildings + PLUTO land use...")
    pluto_raw = json.loads((RAW / "pluto.json").read_text())
    pi = {f: i for i, f in enumerate(pluto_raw["fields"])}
    bbl_lu = {
        str(r[pi["bbl"]]).split(".")[0]: LU_MAP.get(str(r[pi["landuse"]]), "Industrial & Other")
        for r in pluto_raw["rows"] if r[pi["bbl"]]
    }

    cur_raw = json.loads((RAW / "citywide_current.json").read_text())
    ci = {f: i for i, f in enumerate(cur_raw["fields"])}

    # Decade bins: <1880, 1880, 1890, ..., 2020 (16 bins)
    DECADES = [1870] + list(range(1880, 2030, 10))
    DEC_IDX = {d: i for i, d in enumerate(DECADES)}

    def dec_bin(yr):
        if not yr:
            return None
        if yr < 1880:
            return 0
        d = min(2020, (yr // 10) * 10)
        return DEC_IDX.get(d, len(DECADES) - 1)

    ground_totals = {g: {"count": 0, "volume": 0.0, "decCount": [0] * len(DECADES), "decVol": [0.0] * len(DECADES), "boros": Counter()} for g in GROUND_ORDER}
    cells = {}
    for g in GROUND_ORDER:
        for lu in LU_ORDER:
            cells[(g, lu)] = {"count": 0, "volume": 0.0, "decCount": [0] * len(DECADES), "decVol": [0.0] * len(DECADES), "boros": Counter()}

    matched_bldgs, unmatched_bldgs = 0, 0
    for r in cur_raw["rows"]:
        if r[ci["FEATURE_CODE"]] not in KEEP_CODES:
            continue
        bcode = (r[ci["BASE_BBL"]] or "")[:1]
        bname = BORO.get(bcode)
        if not bname:
            continue
        mbbl = str(r[ci["MAPPLUTO_BBL"]]).split(".")[0] if r[ci["MAPPLUTO_BBL"]] else None
        bbbl = str(r[ci["BASE_BBL"]]).split(".")[0] if r[ci["BASE_BBL"]] else None
        g = bbl_ground.get(mbbl) or bbl_ground.get(bbbl)
        if not g:
            unmatched_bldgs += 1
            continue
        matched_bldgs += 1
        lu = bbl_lu.get(mbbl) or bbl_lu.get(bbbl) or "Industrial & Other"
        vol = (r[ci["HEIGHT_ROOF"]] or 0) * (r[ci["Shape__Area"]] or 0) * SQFT.get(bcode, SQFT["1"])
        yr = r[ci["CONSTRUCTION_YEAR"]]
        db = dec_bin(yr)

        gt = ground_totals[g]
        gt["count"] += 1
        gt["volume"] += vol
        gt["boros"][bname] += vol
        if db is not None:
            gt["decCount"][db] += 1
            gt["decVol"][db] += vol

        cell = cells[(g, lu)]
        cell["count"] += 1
        cell["volume"] += vol
        cell["boros"][bname] += vol
        if db is not None:
            cell["decCount"][db] += 1
            cell["decVol"][db] += vol

    total_c = sum(v["count"] for v in ground_totals.values())
    total_v = sum(v["volume"] for v in ground_totals.values())
    print(f"\nJoined {matched_bldgs:,} standing buildings ({matched_bldgs / (matched_bldgs + unmatched_bldgs):.1%}); {unmatched_bldgs:,} outside soil polygons (piers/water/unmatched).")
    for g in GROUND_ORDER:
        gt = ground_totals[g]
        top_b = [b for b, _ in gt["boros"].most_common(2)]
        peak_i = max(range(1, len(DECADES)), key=lambda i: gt["decCount"][i])
        print(f"  {g:28} bldgs={gt['count']:7,} ({gt['count']/total_c:5.1%})  vol={gt['volume']/1e9:5.2f}B ({gt['volume']/total_v:5.1%})  peak={DECADES[peak_i]}s  top={top_b}")

    # Curated factual annotations grounded in the spatial join & NYC urban history
    ANNOTATIONS = {
        "Upland Till & Bedrock": {
            "short": "Upland Till & Bedrock",
            "subtitle": "Glacial hills, ridges & Manhattan schist",
            "callout": "Manhattan's schist spine, the Bronx hills, and Staten Island's upland ridges—built in two waves: early 1900s tenements and post-1964 Staten Island growth.",
        },
        "Outwash Plains (Farmland)": {
            "short": "Outwash Plains (Farmland)",
            "subtitle": "Flat sandy plains of 19th-c. Brooklyn & Queens farms",
            "callout": "Once Kings and Queens County market farms; subway lines turned these flat glacial plains into NYC's largest residential belt in the 1920s–1930s.",
        },
        "Landfill & Made Land": {
            "short": "Landfill & Made Land",
            "subtitle": "Reclaimed shorelines, rubble fill & dredge spoils",
            "callout": "Lower Manhattan's filled slips, Battery Park City, and waterfront debris/dredge fill—heavily weighted toward high-volume commercial and mixed-use towers.",
        },
        "Filled Marsh & Wetland": {
            "short": "Filled Marsh & Wetland",
            "subtitle": "Tidal marshes, estuaries & coastal meadows",
            "callout": "Low-lying coastal marshes around Jamaica Bay, Flushing, and the Bronx—filled for mid-century housing, industry, and civic infrastructure.",
        },
    }

    out = {
        "source": "USDA NRCS NYC Soil Survey (SSURGO: NY005, NY047, NY061, NY081, NY085) joined to NYC OTI Building Footprints & DCP PLUTO (2026)",
        "matchedBuildings": matched_bldgs,
        "unmatchedBuildings": unmatched_bldgs,
        "totalCount": total_c,
        "totalVolume": round(total_v),
        "decades": DECADES,
        "landUseOrder": LU_ORDER,
        "grounds": [
            {
                "id": g,
                **ANNOTATIONS[g],
                "count": ground_totals[g]["count"],
                "volume": round(ground_totals[g]["volume"]),
                "countShare": round(ground_totals[g]["count"] / total_c, 4),
                "volShare": round(ground_totals[g]["volume"] / total_v, 4),
                "decCount": ground_totals[g]["decCount"],
                "decVol": [round(x) for x in ground_totals[g]["decVol"]],
                "topBoroughs": [
                    {"borough": b, "volShare": round(v / ground_totals[g]["volume"], 3)}
                    for b, v in ground_totals[g]["boros"].most_common(3)
                ],
                "children": [
                    {
                        "landUse": lu,
                        "count": cells[(g, lu)]["count"],
                        "volume": round(cells[(g, lu)]["volume"]),
                        "shareOfGroundVol": round(cells[(g, lu)]["volume"] / ground_totals[g]["volume"], 4) if ground_totals[g]["volume"] else 0,
                        "shareOfCityVol": round(cells[(g, lu)]["volume"] / total_v, 4),
                        "decCount": cells[(g, lu)]["decCount"],
                        "decVol": [round(x) for x in cells[(g, lu)]["decVol"]],
                        "topBorough": cells[(g, lu)]["boros"].most_common(1)[0][0] if cells[(g, lu)]["boros"] else None,
                    }
                    for lu in LU_ORDER
                ],
            }
            for g in GROUND_ORDER
        ],
    }

    (OUT / "landuse.json").write_text(json.dumps(out, separators=(",", ":")))
    print("Wrote data/landuse.json")


if __name__ == "__main__":
    main()
