"""Fetch citywide (all five boroughs) attribute tables, no geometry.

Writes to data/raw/ (gitignored; run this to rebuild it):
  citywide_current.json   every current Building Footprints record
  citywide_historic.json  every Building Historic record
  pluto.json              MapPLUTO lot attributes (land use, building class, floors, units)

Each file is {"fields": [...], "rows": [[...], ...]} to keep it compact.

Footprint area: the services publish geometry in Web Mercator, and the metadata
says not to use Shape__Area as is. Web Mercator inflates area by sec^2(latitude),
so true sq ft = Shape__Area * 10.7639 * cos^2(lat). build_data.py applies
that per borough (see BORO_LAT there). Checked against the Empire State Building:
the true EPSG:2263 footprint is 85,501 sq ft, and the correction gives 85,520 (+0.02%).

  uv run --with certifi python scripts/fetch_citywide.py
"""
import json
import pathlib
import ssl
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import certifi

SSL = ssl.create_default_context(cafile=certifi.where())
DATA = pathlib.Path(__file__).resolve().parent.parent / "data" / "raw"
DATA.mkdir(parents=True, exist_ok=True)

ARC = "https://services6.arcgis.com/yG5s3afENB5iO9fj/arcgis/rest/services"
LAYERS = {
    "citywide_current": (f"{ARC}/BUILDING_view/FeatureServer/0/query",
                         "BASE_BBL,MAPPLUTO_BBL,BIN,NAME,CONSTRUCTION_YEAR,HEIGHT_ROOF,FEATURE_CODE,LAST_STATUS_TYPE,Shape__Area"),
    "citywide_historic": (f"{ARC}/BUILDING_HISTORIC_view/FeatureServer/0/query",
                          "BASE_BBL,MAPPLUTO_BBL,BIN,NAME,CONSTRUCTION_YEAR,DEMOLITION_YEAR,HEIGHT_ROOF,FEATURE_CODE,LAST_STATUS_TYPE,Shape__Area"),
}
PLUTO = "https://data.cityofnewyork.us/resource/64uk-42ks.json"
PLUTO_FIELDS = ["bbl", "borough", "landuse", "bldgclass", "numfloors", "unitsres", "unitstotal", "numbldgs",
                "yearbuilt", "yearalter1", "yearalter2", "ownertype", "histdist", "landmark", "lotarea", "bldgarea",
                "zonedist1"]
PAGE = 2000


def get(url, params):
    for attempt in range(4):
        try:
            with urllib.request.urlopen(url + "?" + urllib.parse.urlencode(params), timeout=180, context=SSL) as r:
                return json.load(r)
        except Exception as e:  # noqa: BLE001 - retry transient network errors
            if attempt == 3:
                raise
            print("  retry", e)


def arcgis(url, fields):
    n = get(url, dict(where="1=1", returnCountOnly="true", f="json"))["count"]
    names = fields.split(",")

    def page(offset):
        d = get(url, dict(where="1=1", outFields=fields, returnGeometry="false", f="json",
                          resultOffset=offset, resultRecordCount=PAGE, orderByFields="OBJECTID"))
        return [[f["attributes"].get(k) for k in names] for f in d["features"]]

    with ThreadPoolExecutor(8) as ex:
        rows = [r for chunk in ex.map(page, range(0, n, PAGE)) for r in chunk]
    print(f"  {url.split('/')[-4]}: {len(rows)} of {n}")
    return {"fields": names, "rows": rows}


def pluto():
    def page(offset):
        return get(PLUTO, {"$select": ",".join(PLUTO_FIELDS), "$order": "bbl", "$limit": 50000, "$offset": offset})

    rows, offset = [], 0
    while True:
        chunk = page(offset)
        rows += [[r.get(k) for k in PLUTO_FIELDS] for r in chunk]
        offset += len(chunk)
        print(f"  pluto: {offset}")
        if len(chunk) < 50000:
            return {"fields": PLUTO_FIELDS, "rows": rows}


if __name__ == "__main__":
    for name, (url, fields) in LAYERS.items():
        (DATA / f"{name}.json").write_text(json.dumps(arcgis(url, fields), separators=(",", ":")))
    (DATA / "pluto.json").write_text(json.dumps(pluto(), separators=(",", ":")))
