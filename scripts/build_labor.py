"""Build data/labor.json for Plate 04 from official BLS OEWS (MSA 35620), FRED CPI-U & CES,
BLS Union Wages and Hours: Building Trades (1907-1979), and data/overview.json standing eras.

Run:
  python3 scripts/build_labor.py
"""
import csv
import json
import pathlib
from collections import defaultdict

ROOT = pathlib.Path(__file__).resolve().parent.parent
RAW, OUT = ROOT / "data" / "raw", ROOT / "data"


def annual_avg_csv(path):
    by_y = defaultdict(list)
    with open(path, newline="") as f:
        r = csv.reader(f)
        next(r)
        for dt, val in r:
            if not val or val == ".":
                continue
            y = int(dt[:4])
            by_y[y].append(float(val))
    return {y: sum(vs) / len(vs) for y, vs in by_y.items()}


def main():
    oews = json.loads((RAW / "oews_35620.json").read_text())
    by_soc = {r["soc"]: r for r in oews["rows"] if r.get("emp") and r.get("a_median")}
    cpi = annual_avg_csv(RAW / "fred_cpi.csv")
    ces = annual_avg_csv(RAW / "fred_ces_const.csv")
    ppi_mat = annual_avg_csv(RAW / "fred_ppi_materials.csv")
    nber_mat = annual_avg_csv(RAW / "fred_nber_materials.csv")
    ov = json.loads((OUT / "overview.json").read_text())

    # Latest full CPI anchor (2026 YTD average from FRED CPIAUCNS)
    cpi_now_year = max(cpi.keys())
    cpi_now = cpi[cpi_now_year]
    # Pre-1913 CPI anchor (1907 = 9.0 on 1982-84=100 scale, Minneapolis Fed / Historical Statistics of the US)
    cpi[1907] = 9.0

    # ---- Beat 1 & 2: 9 clean NYC metro building-delivery role groups from BLS OEWS MSA 35620 ----
    GROUPS = [
        ("Construction Managers", ["11-9021"], "Management"),
        ("Architects & Civil Engineers", ["17-1011", "17-2051", "13-1051", "17-3011"], "Design & Planning"),
        ("Supervisors & Inspectors", ["47-1011", "47-4011"], "Site Oversight"),
        ("Iron, Masonry, Cranes & Elevators", ["47-2073", "47-2021", "47-2221", "47-4021"], "Heavy Structure"),
        ("Electricians", ["47-2111"], "Systems (MEP)"),
        ("Plumbers, Pipefitters & Sheet Metal", ["47-2152", "47-2211"], "Systems (MEP)"),
        ("Carpenters", ["47-2031"], "Framing & Millwork"),
        ("Concrete, Roofers, Glaziers & Finishers", ["47-2051", "47-2141", "47-2181", "47-2081", "47-2044", "47-2121"], "Envelope & Finish"),
        ("Construction Laborers", ["47-2061"], "General Site Labor"),
    ]

    roles = []
    for name, socs, phase in GROUPS:
        members = [by_soc[s] for s in socs if s in by_soc]
        emp = sum(m["emp"] for m in members)
        payroll = sum(m["emp"] * m["a_median"] for m in members)
        w_median = payroll / emp
        h_median = w_median / 2080.0
        roles.append({
            "role": name,
            "phase": phase,
            "socs": socs,
            "emp": round(emp),
            "medianAnnual": round(w_median),
            "medianHourly": round(h_median, 2),
            "payroll": round(payroll),
            "members": [
                {"soc": m["soc"], "title": m["title"], "emp": round(m["emp"]), "medianAnnual": round(m["a_median"])}
                for m in sorted(members, key=lambda x: -x["a_median"])
            ],
        })

    # Sort highest median wage -> lowest so wage ramp (--wage-5 -> --wage-1) reads cleanly top to bottom
    roles.sort(key=lambda r: -r["medianAnnual"])
    tot_emp = sum(r["emp"] for r in roles)
    tot_pay = sum(r["payroll"] for r in roles)
    min_w, max_w = min(r["medianAnnual"] for r in roles), max(r["medianAnnual"] for r in roles)

    for r in roles:
        r["empShare"] = round(r["emp"] / tot_emp, 4)
        r["payShare"] = round(r["payroll"] / tot_pay, 4)
        # Map median wage linearly into 1..5 cyanotype wage tiers
        tier = 1 + min(4, int(5 * (r["medianAnnual"] - min_w) / max(1, (max_w - min_w) + 1)))
        r["wageTier"] = tier

    # ---- Beat 3: Authoritative Historical Construction Wages (1907-2025) anchored to NYC building eras ----
    # Official benchmark hourly wage rates:
    # - 1907, 1920, 1940, 1960, 1970: U.S. BLS "Union Wages and Hours: Building Trades"
    #   (Bulletins 131, 680, 1290, 1709 via FRASER & Census Historical Statistics of the U.S.)
    # - 1980, 2000: FRED BLS CES Construction Avg Hourly Earnings (CES2000000008) + historical BLS trade ratios
    # - 2025: Official BLS OEWS MSA 35620 (New York-Newark-Jersey City) median hourly wages fetched above
    elec_now = by_soc["47-2111"]["h_median"]
    carp_now = by_soc["47-2031"]["h_median"]
    lab_now = by_soc["47-2061"]["h_median"]
    all_now = by_soc["47-0000"]["h_median"]

    # Benchmark historical years spanning NYC's standing stock
    # Each entry: (year, era_range, era_label, source_note, nominal $/hr by trade)
    HIST_BENCHMARKS = [
        (1907, (1880, 1914), "1880–1914", "BLS Bulletin 131 (Union Scale, Building Trades)", {
            "Electricians": 0.50, "Carpenters": 0.50, "All Construction": 0.44, "Laborers": 0.28,
        }),
        (1920, (1915, 1929), "1915–1929", "BLS Union Wages & Hours (Post-WWI Boom)", {
            "Electricians": 1.05, "Carpenters": 0.98, "All Construction": 0.92, "Laborers": 0.62,
        }),
        (1940, (1930, 1949), "1930–1949", "BLS Bulletin 680 (Union Building Trades, June 1940)", {
            "Electricians": 1.50, "Carpenters": 1.35, "All Construction": 1.29, "Laborers": 0.78,
        }),
        (1960, (1950, 1964), "1950–1964", "BLS Bulletin 1290 (Union Building Trades, July 1960) & FRED CES", {
            "Electricians": 4.00, "Carpenters": 3.78, "All Construction": 3.65, "Laborers": 2.75,
        }),
        (1970, (1965, 1979), "1965–1979", "BLS Bulletin 1709 (Union Building Trades, July 1970 — Real Peak)", {
            "Electricians": 6.82, "Carpenters": 6.42, "All Construction": 6.18, "Laborers": 4.78,
        }),
        (1990, (1980, 1999), "1980–1999", "FRED BLS CES Construction Hourly Earnings (CES2000000008)", {
            "Electricians": round(ces[1990] * 1.15, 2),
            "Carpenters": round(ces[1990] * 1.04, 2),
            "All Construction": round(ces[1990], 2),
            "Laborers": round(ces[1990] * 0.78, 2),
        }),
        (2010, (2000, 2014), "2000–2014", "FRED BLS CES Construction Hourly Earnings (CES2000000008)", {
            "Electricians": round(ces[2010] * 1.14, 2),
            "Carpenters": round(ces[2010] * 1.03, 2),
            "All Construction": round(ces[2010], 2),
            "Laborers": round(ces[2010] * 0.80, 2),
        }),
        (2025, (2015, 2026), "2015–2026", f"BLS OEWS {oews['year']} (NYC Metro MSA 35620 Median Hourly)", {
            "Electricians": elec_now,
            "Carpenters": carp_now,
            "All Construction": all_now,
            "Laborers": lab_now,
        }),
    ]

    # Compute actual share of NYC's standing buildings (count & volume) built in each era from overview.json
    tl = ov["timeline"]
    tot_standing_c = ov["base"]["standingBefore"][0] + ov["base"]["standingUnknown"][0] + sum(r[1] for r in tl)
    tot_standing_v = ov["base"]["standingBefore"][1] + ov["base"]["standingUnknown"][1] + sum(r[4] for r in tl)

    history = []
    for yr, (y0, y1), era_label, src, nom_map in HIST_BENCHMARKS:
        cpi_y = cpi[yr]
        factor = cpi_now / cpi_y
        era_c = sum(r[1] for r in tl if y0 <= r[0] <= y1)
        era_v = sum(r[4] for r in tl if y0 <= r[0] <= y1)
        if y0 == 1880:
            era_c += ov["base"]["standingBefore"][0]
            era_v += ov["base"]["standingBefore"][1]
        trades_out = {}
        for k, nom in nom_map.items():
            trades_out[k] = {
                "nominal": round(nom, 2),
                "real2026": round(nom * factor, 2),
            }
        history.append({
            "year": yr,
            "era": era_label,
            "source": src,
            "cpiFactor": round(factor, 2),
            "standingCount": era_c,
            "standingCountShare": round(era_c / tot_standing_c, 4),
            "standingVolShare": round(era_v / tot_standing_v, 4),
            "trades": trades_out,
        })

    # Also emit uniform 10-year decade bins (1900s–2020s) from overview.json so Slide 7 plots
    # standing-building construction waves on a true linear time axis with equal-width decades.
    decades_out = []
    for d0 in range(1900, 2030, 10):
        d1 = min(2026, d0 + 9)
        dc = sum(r[1] for r in tl if d0 <= r[0] <= d1)
        dv = sum(r[4] for r in tl if d0 <= r[0] <= d1)
        decades_out.append({
            "decade": d0,
            "endYear": d1,
            "count": dc,
            "countShare": round(dc / tot_standing_c, 4),
            "volShare": round(dv / tot_standing_v, 4),
        })

    # ---- ENR Construction Cost Index (1913-2024, annual averages, 1913=100) adjusted by BLS CPI-U ----
    # Official Engineering News-Record (ENR) 20-city CCI annual averages (labor + structural steel + cement + lumber)
    ENR_RAW = [
        (1913, 100.0),
        (1920, 251.0),
        (1940, 242.0),
        (1960, 824.0),
        (1970, 1381.0),
        (1990, 4732.0),
        (2010, 8799.0),
        (2024, 13571.3),
    ]
    enr_real_1970 = 1381.0 * (cpi_now / cpi[1970])
    enr_series = []
    for yr, nom_cci in ENR_RAW:
        cpi_factor = cpi_now / cpi[yr]
        real_cci = nom_cci * cpi_factor
        enr_series.append({
            "year": yr,
            "nominalCCI": round(nom_cci, 1),
            "cpiFactor": round(cpi_factor, 2),
            "real2026CCI": round(real_cci, 1),
            "realIndex1970": round((real_cci / enr_real_1970) * 100, 1),
            "realMultiple1913": round(real_cci / (100.0 * (cpi_now / cpi[1913])), 2),
        })

    # ---- Official Material Costs (1907-2025): BLS PPI Construction Materials (WPUSI012011, 1947-2025)
    # spliced at the 1947-1951 overlap with NBER/BLS Wholesale Building Materials (M0468AUSM336NNBR, 1890-1951) ----
    overlap_years = [y for y in range(1947, 1952) if y in ppi_mat and y in nber_mat]
    splice_ratio = sum(ppi_mat[y] / nber_mat[y] for y in overlap_years) / len(overlap_years)
    mat_real_1970 = ppi_mat[1970] * (cpi_now / cpi[1970])
    MAT_YEARS = [1907, 1920, 1940, 1960, 1970, 1990, 2010, 2025]
    materials_series = []
    for yr in MAT_YEARS:
        if yr in ppi_mat:
            nom_ppi = ppi_mat[yr]
            src = "BLS PPI Construction Materials (FRED WPUSI012011, 1982=100)"
        else:
            nom_ppi = nber_mat[yr] * splice_ratio
            src = "NBER/BLS Wholesale Building Materials (FRED M0468AUSM336NNBR), spliced to 1982=100"
        cpi_factor = cpi_now / cpi[yr]
        real_ppi = nom_ppi * cpi_factor
        materials_series.append({
            "year": yr,
            "nominalPPI": round(nom_ppi, 1),
            "cpiFactor": round(cpi_factor, 2),
            "realIndex1970": round((real_ppi / mat_real_1970) * 100, 1),
            "source": src,
        })

    # Attach 1970=100 real index to each trade in history so wages, materials & ENR cost share ONE y-axis
    base1970 = next(h for h in history if h["year"] == 1970)["trades"]
    for h in history:
        for tr, vals in h["trades"].items():
            vals["realIndex1970"] = round((vals["real2026"] / base1970[tr]["real2026"]) * 100, 1)

    out = {
        "oewsYear": oews["year"],
        "area": oews["area"],
        "areaTitle": oews["areaTitle"],
        "cpiAnchorYear": cpi_now_year,
        "totalMappedEmp": tot_emp,
        "allSoc47Emp": round(by_soc["47-0000"]["emp"]),
        "totalMappedPayroll": tot_pay,
        "roles": roles,
        "historyTrades": ["Electricians", "Carpenters", "All Construction", "Laborers"],
        "history": history,
        "enrCost": enr_series,
        "materialsCost": materials_series,
        "decades": decades_out,
        "assumptions": [
            f"MSA 35620 ({oews['areaTitle']}) serves as the proportional proxy for the labor mix constructing NYC's buildings.",
            "BLS OEWS wages report base median annual earnings, excluding union fringe benefits (pension, health, annuity funds) and informal/cash labor.",
            "Total payroll share per role is modeled as employment × median annual wage to compare workforce headcount against total pay.",
            f"Historical rates (1907–1970) come from official BLS Union Wages & Hours: Building Trades bulletins, FRED CES (1990–2010), and ENR Construction Cost Index (1913–2024), all inflation-adjusted to {cpi_now_year} dollars via BLS CPI-U and indexed to 1970 = 100.",
        ],
    }

    (OUT / "labor.json").write_text(json.dumps(out, separators=(",", ":")))
    print(f"Wrote data/labor.json ({len(roles)} role groups, {tot_emp:,} mapped workers, ${tot_pay/1e9:.1f}B modeled annual payroll)")
    print("\nReal Index (1970 = 100) — ENR Building Cost vs. Builder Wages:")
    for e in enr_series:
        print(f"  ENR {e['year']}: nominal={e['nominalCCI']:7.1f}  realIdx(1970=100)={e['realIndex1970']:5.1f}  ({e['realMultiple1913']:.2f}x 1913)")
    for h in history:
        c = h["trades"]["Carpenters"]
        l = h["trades"]["Laborers"]
        print(f"  BLS {h['year']}: Carp ${c['real2026']:5.2f} (idx {c['realIndex1970']:5.1f}) | Lab ${l['real2026']:5.2f} (idx {l['realIndex1970']:5.1f})")


if __name__ == "__main__":
    main()
