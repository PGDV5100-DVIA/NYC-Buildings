"""Build data/labor.json for Plate 04 from official BLS OEWS (MSA 35620).

Run:
  python3 scripts/build_labor.py
"""
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
RAW, OUT = ROOT / "data" / "raw", ROOT / "data"


def main():
    oews = json.loads((RAW / "oews_35620.json").read_text())
    by_soc = {r["soc"]: r for r in oews["rows"] if r.get("emp") and r.get("a_median")}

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

    out = {
        "oewsYear": oews["year"],
        "area": oews["area"],
        "areaTitle": oews["areaTitle"],
        "totalMappedEmp": tot_emp,
        "allSoc47Emp": round(by_soc["47-0000"]["emp"]),
        "totalMappedPayroll": tot_pay,
        "roles": roles,
        "assumptions": [
            f"MSA 35620 ({oews['areaTitle']}) serves as the proportional proxy for the labor mix constructing NYC's buildings.",
            "BLS OEWS wages report base median annual earnings, excluding union fringe benefits (pension, health, annuity funds) and informal/cash labor.",
            "Total payroll share per role is modeled as employment × median annual wage to compare workforce headcount against total pay.",
        ],
    }

    (OUT / "labor.json").write_text(json.dumps(out, separators=(",", ":")))
    print(f"Wrote data/labor.json ({len(roles)} role groups, {tot_emp:,} mapped workers, ${tot_pay/1e9:.1f}B modeled annual payroll)")


if __name__ == "__main__":
    main()
