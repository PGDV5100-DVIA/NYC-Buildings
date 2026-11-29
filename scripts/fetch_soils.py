"""Fetch USDA NRCS NYC Soil Survey (SSURGO) polygons + PLUTO lot centroids for Plate 03.

Sources (100% open federal & NYC municipal APIs):
  1. USDA NRCS Soil Data Access (SDA) REST API: 5 NYC counties
     (NY005 Bronx, NY047 Kings/Brooklyn, NY061 New York/Manhattan, NY081 Queens, NY085 Richmond/SI)
  2. NYC Open Data PLUTO (64uk-42ks): bbl, latitude, longitude

Writes to data/raw/:
  soils_meta.json      USDA mapunit & parent-material metadata across all 5 NYC counties
  soils_polys.json     USDA SSURGO soil polygons (WKT in WGS84) per county
  pluto_coords.json    PLUTO bbl -> [lon, lat]

Run:
  uv run --with certifi python scripts/fetch_soils.py
"""
import json
import pathlib
import ssl
import urllib.parse
import urllib.request

import certifi

SSL = ssl.create_default_context(cafile=certifi.where())
RAW = pathlib.Path(__file__).resolve().parent.parent / "data" / "raw"
RAW.mkdir(parents=True, exist_ok=True)

SDA_URL = "https://sdmdataaccess.sc.egov.usda.gov/tabular/post.rest"
COUNTIES = ["NY005", "NY047", "NY061", "NY081", "NY085"]
PLUTO_URL = "https://data.cityofnewyork.us/resource/64uk-42ks.json"


def sda_query(sql):
    body = json.dumps({"query": sql, "format": "JSON+COLUMNNAME"}).encode("utf-8")
    req = urllib.request.Request(
        SDA_URL,
        data=body,
        headers={"Content-Type": "application/json", "Accept": "application/json", "User-Agent": "NYC-Buildings-Research/1.0"},
    )
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=180, context=SSL) as r:
                d = json.loads(r.read().decode("utf-8"))
                table = d.get("Table", [])
                if not table:
                    return [], []
                return table[0], table[1:]
        except Exception as e:
            if attempt == 3:
                raise
            print("  SDA retry:", e)


def fetch_soils_meta():
    sql = """
    SELECT l.areasymbol, m.mukey, m.musym, m.muname,
           c.compname, c.comppct_r, c.taxclname, c.geomdesc,
           pm.pmkind, pm.pmorigin
    FROM legend l
    JOIN mapunit m ON m.lkey = l.lkey
    LEFT JOIN component c ON c.mukey = m.mukey
    LEFT JOIN copmgrp pmg ON pmg.cokey = c.cokey AND pmg.rvindicator = 'Yes'
    LEFT JOIN copm pm ON pm.copmgrpkey = pmg.copmgrpkey
    WHERE l.areasymbol IN ('NY005','NY047','NY061','NY081','NY085')
    ORDER BY l.areasymbol, m.mukey, c.comppct_r DESC
    """
    cols, rows = sda_query(sql)
    print(f"  soils_meta: {len(rows)} component-parent-material rows")
    return {"fields": cols, "rows": rows}


def fetch_soils_polys():
    all_rows = []
    for cty in COUNTIES:
        sql = f"""
        SELECT l.areasymbol, p.mukey, p.mupolygongeo.STAsText() AS wkt
        FROM mupolygon p
        JOIN mapunit m ON m.mukey = p.mukey
        JOIN legend l ON l.lkey = m.lkey
        WHERE l.areasymbol = '{cty}'
        """
        cols, rows = sda_query(sql)
        print(f"  soils_polys {cty}: {len(rows)} polygons")
        all_rows.extend(rows)
    return {"fields": ["areasymbol", "mukey", "wkt"], "rows": all_rows}


def fetch_pluto_coords():
    rows, offset = [], 0
    while True:
        params = urllib.parse.urlencode({
            "$select": "bbl,longitude,latitude",
            "$where": "longitude IS NOT NULL AND latitude IS NOT NULL",
            "$order": "bbl",
            "$limit": 50000,
            "$offset": offset,
        })
        for attempt in range(4):
            try:
                with urllib.request.urlopen(f"{PLUTO_URL}?{params}", timeout=180, context=SSL) as r:
                    chunk = json.load(r)
                    break
            except Exception as e:
                if attempt == 3:
                    raise
                print("  PLUTO retry:", e)
        rows.extend([[r["bbl"].split(".")[0], round(float(r["longitude"]), 6), round(float(r["latitude"]), 6)] for r in chunk])
        offset += len(chunk)
        print(f"  pluto_coords: {offset}")
        if len(chunk) < 50000:
            break
    return {"fields": ["bbl", "lon", "lat"], "rows": rows}


if __name__ == "__main__":
    print("Fetching USDA NRCS NYC Soil Survey metadata...")
    (RAW / "soils_meta.json").write_text(json.dumps(fetch_soils_meta(), separators=(",", ":")))
    print("Fetching USDA NRCS NYC Soil Survey polygons...")
    (RAW / "soils_polys.json").write_text(json.dumps(fetch_soils_polys(), separators=(",", ":")))
    print("Fetching PLUTO lot centroids...")
    (RAW / "pluto_coords.json").write_text(json.dumps(fetch_pluto_coords(), separators=(",", ":")))
    print("Done.")
