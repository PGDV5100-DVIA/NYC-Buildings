# NYC Buildings

**New York is more than Manhattan’s skyline. 868,596 buildings across five boroughs reveal how neighborhoods hold density, how pre-urban ground guides land use, and who builds it.**

An interactive D3.js data story: **[pgdv5100-dvia.github.io/NYC-Buildings](https://pgdv5100-dvia.github.io/NYC-Buildings/)**.

### Structure

| Plate | View | Shows | Data |
|---|---|---|---|
| 01 | Overview (Scroll) | Running total, 1880–2026 (`count` → `volume` w/ 1961 Zoning cut-off → `demolitions` → `2026`) | S1, S2 |
| 02 | Boroughs (2026) | Paired 100-tile facades: 5-borough count vs. volume | S1 |
| 03 | Land (2026) | Pre-urban ground → 2-level 2026 PLUTO land-use icicle (by volume) | S1, S3, S4 |
| 04 | Labor (2026) | Paired 100-tile facades: workforce roles vs. wage share (`% pts`) | S5 |

---

## Data sources

| # | Dataset | Publisher | Access | Used for |
|---|---|---|---|---|
| S1 | Building Footprints | NYC OTI | ArcGIS `BUILDING_view/FeatureServer/0` | Standing buildings: year built, height, footprint, BBL |
| S2 | Building Historic | NYC OTI | ArcGIS `BUILDING_HISTORIC_view/FeatureServer/0` | Demolished buildings & demolition year |
| S3 | PLUTO | NYC DCP | NYC Open Data `64uk-42ks` | 2026 land use & tax-lot centroids |
| S4 | NYC Soil Survey (SSURGO) | USDA NRCS | Soil Data Access REST API (`NY005`, `NY047`, `NY061`, `NY081`, `NY085`) | Pre-urban ground beneath standing buildings |
| S5 | OEWS May 2025 (MSA 35620) | U.S. BLS | BLS Public Data API v2 | Construction & design roles and wage share |

### Citations

- NYC Office of Technology and Innovation. (2026). *Building Footprints* [Data set]. NYC Open Data. https://services6.arcgis.com/yG5s3afENB5iO9fj/arcgis/rest/services/BUILDING_view/FeatureServer/0 (Accessed Nov 23, 2026).
- NYC Office of Technology and Innovation. (2026). *Building Historic* [Data set]. NYC Open Data. https://services6.arcgis.com/yG5s3afENB5iO9fj/arcgis/rest/services/BUILDING_HISTORIC_view/FeatureServer/0 (Accessed Nov 23, 2026).
- NYC Department of City Planning. (2026). *Primary Land Use Tax Lot Output (PLUTO)* [Data set]. NYC Open Data. https://data.cityofnewyork.us/d/64uk-42ks (Accessed Nov 23, 2026).
- USDA Natural Resources Conservation Service. (2026). *Soil Survey Geographic Database (SSURGO): New York City (`NY005`, `NY047`, `NY061`, `NY081`, `NY085`)* [Data set]. https://sdmdataaccess.sc.egov.usda.gov
- U.S. Bureau of Labor Statistics. (2026). *Occupational Employment and Wage Statistics, May 2025: New York–Newark–Jersey City, NY-NJ (MSA 35620)* [Data set]. https://www.bls.gov/oes/

---

## Methods

Rules live in `scripts/build_data.py`, `scripts/build_landuse.py`, and `scripts/build_labor.py`.

- **Buildings:** S1 feature codes `2100` and `1006` (868,596 standing; excludes garages, sheds, canopies). S2 keeps `LAST_STATUS_TYPE = Demolition` (43,102 kept; 4,389 non-building demolitions dropped).
- **Volume:** Box estimate (`footprint × roof height`, cu ft), with Web Mercator `Shape__Area` corrected by `10.7639 × cos²(lat)` per borough (validated against 44,417 EPSG:2263 Manhattan footprints: median ratio `1.001`).
- **Overview (Plate 01):** Running total = baseline (8,597 pre-1880 + 6,231 unknown build year) + cumulative completions − cumulative demolitions. *Modern* = built 1961 or later (1961 Zoning Resolution).
- **Boroughs (Plate 02):** Assigned from first digit of `BASE_BBL`. Manhattan holds 5.1% of buildings and 33.8% of volume; Queens holds 38.5% of buildings and 22.9% of volume.
- **Land (Plate 03):** PLUTO tax-lot centroids spatially joined (point-in-polygon) to USDA SSURGO polygons and grouped into 4 pre-urban ground types (867,412 matched). PLUTO’s 11 land-use codes fold into 5 groups: Residential (1–3), Mixed use (4), Commercial (5), Institutional (8), and Industrial & Other (6, 7, 9, 10, 11). Weighted by 2026 building volume.
- **Labor (Plate 04):** 21 BLS SOC building-delivery occupations (295,200 workers in MSA 35620) grouped into 9 roles sorted by weighted median annual wage. Wage share = `(workers × median annual wage) / $24.7B`; `Diff (% pts)` = `wage share − worker share`.

## Notes

- **Demolitions start in 1996** (plus 4 stray 1991–95 records); earlier years show surviving stock only.
- **Missing heights:** 47.9% of demolished buildings (20,638, including 90.2% pre-2011) and 500 standing buildings lack roof height, understating demolished volume.
- **Rounded years & partial 2026:** Pre-1950 tax-record build years spike on round numbers (1920, 1925, 1930, 1950); 2026 is a partial year. Box volume ignores setbacks and spires and is not floor area (`bldgarea`).
- **Unmatched lots (Plate 03):** 1,184 buildings (0.14%) sit on piers, over water, or outside mapped soil polygons.
- **Metro proxy & base pay (Plate 04):** MSA 35620 proxies NYC’s construction workforce; BLS medians report base pay only (excluding union fringe benefits and cash labor).

---

## Run locally

```sh
python3 -m http.server 8000   # open http://localhost:8000 (no build step; D3 v7 via jsDelivr)
```

To rebuild `data/*.json` from raw sources, run `fetch_citywide.py`, `fetch_soils.py`, `fetch_labor.py`, then `build_data.py`, `build_landuse.py`, and `build_labor.py` under `scripts/`.
