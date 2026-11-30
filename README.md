# NYC Buildings

**There is a story behind every building in New York: where it stands, what the land was before it, and who built it.**

A scrolling data story in D3.js, published with GitHub Pages: **[pgdv5100-dvia.github.io/NYC-Buildings](https://pgdv5100-dvia.github.io/NYC-Buildings/)**. It starts with every building completed in New York since 1880, then zooms in on 2026: the 868,596 buildings that stand today.

### Questions

1. How do modern buildings differ from historical ones?
2. How has the function of buildings changed over time?
3. What effects do these buildings have?

### Structure

| Plate | Layer | Shows | Data |
|---|---|---|---|
| 01 | Overview (Scroll) | Running total of buildings 1880–2026 (`count` → `volume` w/ 1961 Zoning cut-off → `lost` → `zoom 2026`) | S1, S2 |
| 02 | Physical (Binder) | Paired 100% pictorial percentage bars: 5-borough count vs. volume rank flip | S1 |
| 03 | Historical (Binder) | 2-level horizontal icicle: pre-urban ground (USDA Soil Survey) → 2026 PLUTO land use + aligned 1880–2026 era histograms | S1, S3, S4 |
| 04 | Social (Binder) | 100% pictorial workforce roles → payroll wage disparity (`N × median wage`) → 1907–2025 historical wages anchored to building eras | S1, S5 |

---

## Data sources

| # | Dataset | Publisher | Access | Used for |
|---|---|---|---|---|
| S1 | Building Footprints | NYC Office of Technology and Innovation (OTI) | ArcGIS `BUILDING_view/FeatureServer/0` | Standing buildings: construction year, roof height, footprint area, BBL |
| S2 | Building Historic | NYC OTI | ArcGIS `BUILDING_HISTORIC_view/FeatureServer/0` | Demolished buildings and demolition year |
| S3 | PLUTO (Primary Land Use Tax Lot Output) | NYC Department of City Planning (DCP) | NYC Open Data `64uk-42ks` | Current land use & lot centroids per tax lot |
| S4 | New York City Soil Survey (SSURGO, 5 counties: `NY005`, `NY047`, `NY061`, `NY081`, `NY085`) | USDA Natural Resources Conservation Service (NRCS) | Soil Data Access REST API (`sdmdataaccess.sc.egov.usda.gov`) | Pre-urban ground / landfill / marsh / outwash / till beneath standing buildings (Plate 03) |
| S5 | OEWS May 2025 (MSA 35620), *Union Wages & Hours: Building Trades* (1907–1970), CES (`CES2000000008`), CPI-U (`CPIAUCNS`), ENR Construction Cost Index (1913–2024) | U.S. BLS, St. Louis Fed (FRED / FRASER) & Engineering News-Record | BLS Public Data API v2, FRED CSVs & ENR CCI tables | Construction job roles, modern wage disparity, and 1907–2025 real building cost vs. builder wages (Plate 04) |

### Citations

- NYC Office of Technology and Innovation. (2026). *Building Footprints* [Data set]. NYC Open Data. https://services6.arcgis.com/yG5s3afENB5iO9fj/arcgis/rest/services/BUILDING_view/FeatureServer/0. Accessed 23 November 2026.
- NYC Office of Technology and Innovation. (2026). *Building Historic* [Data set]. NYC Open Data. https://services6.arcgis.com/yG5s3afENB5iO9fj/arcgis/rest/services/BUILDING_HISTORIC_view/FeatureServer/0. Accessed 23 November 2026.
- NYC Department of City Planning. (2026). *Primary Land Use Tax Lot Output (PLUTO)* [Data set]. NYC Open Data. https://data.cityofnewyork.us/resource/64uk-42ks.json. Accessed 23 November 2026.
- NYC Department of City Planning. (2002). *PLUTO, release 02b* [Data set]. BYTES of the BIG APPLE Archive. https://www.nyc.gov/site/planning/data-maps/open-data/bytes-archive.page. *To be accessed.*
- U.S. Bureau of Labor Statistics. (*release year at fetch*). *Occupational Employment and Wage Statistics: New York–Newark–Jersey City, NY-NJ (MSA 35620)* [Data set]. https://www.bls.gov/oes/. *To be accessed.*

Record the PLUTO version (e.g. `25v1`) and the OEWS reference period when each is fetched.

---

## Methods

All rules live in `scripts/build_data.py`. If you change one, update this section too.

**Which buildings count.** S1 feature codes `2100` (building) and `1006` (cantilevered building): 868,596 records. Garages, sheds and canopies (`5110` etc.) are left out. S2 records count when `LAST_STATUS_TYPE = Demolition`. Most S2 records have no feature code, so those are kept too. 4,389 S2 demolitions of other types are left out.

**Volume.** `roof height × footprint area`, in cubic feet. This is a box: it ignores setbacks and spires, so towers on podiums are overstated.

**Footprint area.** The ArcGIS services return `Shape__Area` in Web Mercator square metres, which inflates area by sec²(latitude). True sq ft = `Shape__Area × 10.7639 × cos²(lat)`, using one latitude per borough. Checked against 44,417 Manhattan footprints in true state-plane feet (EPSG:2263): median ratio 1.001, middle 80% of buildings between −1.5% and +1.8%.

**Running total (Plate 01).** For each year *y*: completed so far = starting stock + all buildings completed by *y*, including ones demolished since; demolished so far = S2 demolitions by *y*; standing = completed − demolished. The 2026 bar equals the S1 count, 868,596. The starting stock is buildings completed before 1880 or with no construction year.

**Modern vs historic.** *Modern* means a construction year of 1961 or later; *historic* means built before 1961. The 1961 Zoning Resolution replaced NYC's 1916 setback rules with Floor Area Ratio (FAR) and plaza bonuses, ushering in sheer modernist towers—and cleanly clears the 1945 and 1960 tax-record rounding spikes. Set by `MODERN_YEAR` in `scripts/build_data.py`.

**Land use.** S1 buildings are joined to S3 through `MAPPLUTO_BBL`, which matches 99.98% of them; 1,261 buildings have no land use. PLUTO's 11 codes are grouped into Residential (1–3), Mixed use (4), Commercial (5), Industrial (6), Institutional (8), Open space (9) and Other (7, 10, 11: transport, parking, vacant).

**2026 by borough.** Borough comes from the first digit of `BASE_BBL`.

| Borough | Share of buildings | Share of volume |
|---|---:|---:|
| Manhattan | 5.1% | 33.8% |
| Bronx | 10.3% | 12.0% |
| Brooklyn | 31.7% | 25.1% |
| Queens | 38.5% | 22.9% |
| Staten Island | 14.4% | 6.2% |

## Caveats

1. **Demolitions are recorded only from 1996** (4 stray records in 1991–95). Earlier years show the buildings that survived, never the ones that were lost.
2. **20,638 demolished buildings (43%) have no roof height.** They are counted but add no volume, so demolished volume is understated. 500 standing buildings also have no height.
3. **Construction years cluster on round numbers.** Older years come from tax records: 1920 (89,000), 1930, 1925, 1950 and 1910 spike. Read pre-1950 years by decade, not by single year.
4. **2026 is a partial year.** It holds 503 demolitions so far.
5. **Known errors are kept as recorded,** e.g. 270 Park Avenue at 700 ft, and Steinway Tower dated 1924.
6. **A building's volume is not its floor area.** For floor area, use PLUTO `bldgarea`.

---

## Repository

```
index.html                 the story (GitHub Pages serves the repo root)
assets/css/tokens.css      colours, type, spacing
assets/css/site.css        shared components
assets/js/main.js          loads data, connects scroll steps to charts
assets/js/chapters/*.js    one module per plate
data/*.json                small, processed files the site reads (committed)
data/raw/                  full downloads, ~190 MB (gitignored; rebuild with the fetch script)
scripts/                   Python pipeline
process/                   Prototype It 1 deck (.pptx) and style guide (.pdf)
```

### Run locally

```sh
uv run --with certifi python scripts/fetch_citywide.py   # once, ~10 min: data/raw/
python3 scripts/build_data.py                           # data/overview.json, data/snapshot.json
python3 -m http.server 8000                             # open http://localhost:8000
```

No build step. D3 v7 loads from jsDelivr as an ES module.
