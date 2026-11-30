// Plate 03 · Historical: Pre-urban ground (USDA NYC Soil Survey) -> 2026 PLUTO land use.
// Seamless continuous morph between Beat 1 ("ground") and Beat 2 ("icicle"):
// ONE shared Level-1 Pre-Urban Ground column glides left and widens from the centered 5×20 100-window
// tower into the tight icicle spine, while the 100 windows dissolve into solid stratum fills and the
// Level-2 2026 PLUTO Land Use blocks extrude flush rightward. Click any ground stratum to zoom 100%.
import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";

const fmt = d3.format(",.0f");
const pct = d3.format(".1%");
const volB = v => `${(v / 1e9).toFixed(1)}B`;

const COLS = 5;
const ROWS = 20;

const GROUND_STYLE = {
  "Upland Till & Bedrock":     { fill: "#8A7E72", text: "#FAF8F4", icicleLabel: "Upland Till & Bedrock", compactLabel: "Upland Till", desc: "Glacial hills, ridges, and exposed Manhattan schist (Upper Manhattan, Bronx hills, Staten Island ridges)." },
  "Outwash Plains (Farmland)": { fill: "#B59C78", text: "#1C1B19", icicleLabel: "Outwash Plains",        compactLabel: "Outwash Plains", desc: "Flat, sandy glacial plains of 19th-century Brooklyn and Queens market farms (e.g., Flatbush, Jamaica)." },
  "Landfill & Made Land":      { fill: "#6D7A82", text: "#FAF8F4", icicleLabel: "Landfill & Made Land",  compactLabel: "Landfill", desc: "Reclaimed shorelines, rubble fill, coal ash, and dredge spoils (Lower Manhattan slips, Battery Park City)." },
  "Filled Marsh & Wetland":    { fill: "#6D857B", text: "#FAF8F4", icicleLabel: "Filled Marsh & Wetland", compactLabel: "Filled Marsh", desc: "Former tidal marshes, estuaries, swamps, and coastal meadows filled for development (Flushing, Jamaica Bay)." },
};

const LU_COLOR = {
  Residential:          "var(--lu-residential)",
  "Mixed use":          "var(--lu-mixed)",
  Commercial:           "var(--lu-commercial)",
  Institutional:        "var(--lu-institutional)",
  "Industrial & Other": "var(--lu-industrial)",
};

function allocate100(items, key) {
  const raw = items.map(d => ({ ...d, exact: d[key] * 100 }));
  const floored = raw.map(d => ({ ...d, units: Math.max(1, Math.floor(d.exact)), rem: d.exact - Math.floor(d.exact) }));
  const diff = 100 - d3.sum(floored, d => d.units);
  if (diff > 0) [...floored].sort((a, b) => b.rem - a.rem).slice(0, diff).forEach(d => { d.units += 1; });
  else if (diff < 0) [...floored].sort((a, b) => a.rem - b.rem).slice(0, -diff).forEach(d => { if (d.units > 1) d.units -= 1; });
  let idx = 0;
  return floored.map(d => {
    const start = idx;
    idx += d.units;
    return { ...d, start, end: idx };
  });
}

function steppedBoundaryPath(boundaryIdx, x, y, stepX, stepY, innerW) {
  const r = Math.floor(boundaryIdx / COLS);
  const c = boundaryIdx % COLS;
  if (c === 0) {
    const yy = y + r * stepY;
    return `M${x},${yy} L${x + innerW},${yy}`;
  }
  const yTop = y + r * stepY;
  const yBot = y + (r + 1) * stepY;
  const xStep = x + c * stepX;
  return `M${x},${yBot} L${xStep},${yBot} L${xStep},${yTop} L${x + innerW},${yTop}`;
}

export function landUse(el, D, tip) {
  if (!D) {
    el.innerHTML = `<div class="wf">Plate 03 · Run <code>python3 scripts/build_landuse.py</code> to generate data/landuse.json</div>`;
    return { step() {}, tableHtml: () => "" };
  }

  const grounds = allocate100(D.grounds, "volShare");

  const root = d3.select(el);
  const resetBtn = root.append("button")
    .attr("type", "button").attr("class", "tb-btn")
    .style("position", "absolute").style("top", "4px").style("right", "4px").style("z-index", "4")
    .style("display", "none").style("padding", "4px 9px").style("font-size", "10px")
    .text("← All 4 grounds")
    .on("click", () => { zoomedId = null; draw(520); });

  const svg = root.append("svg").attr("role", "img")
    .attr("aria-label", "Pre-urban ground beneath New York City buildings morphed into a 2-level 2026 PLUTO land-use icicle.");
  const g = svg.append("g");
  const gFrame = g.append("g").attr("class", "lu-frame");
  const gLevel1 = g.append("g").attr("class", "lu-level1");     // Shared continuous Level-1 ground blocks
  const gWindows = g.append("g").attr("class", "lu-windows");   // 100-tile overlay on Level-1 (fades into solid icicle)
  const gLevel2 = g.append("g").attr("class", "lu-level2");     // Level-2 2026 land-use extrusion
  const gLabels = g.append("g").attr("class", "lu-labels");     // Smoothly transitioning Level-1 labels
  const gSeam = g.append("g").attr("class", "lu-seam");
  const gHeads = g.append("g").attr("class", "lu-heads");

  let state = "ground";
  let zoomedId = null;
  let lastW = 0, lastH = 0;

  function showGroundTip(e, d) {
    tip.show(e, `<b>${d.short}</b><br>` +
      `Buildings: <b>${pct(d.countShare)}</b> (<span class="num">${fmt(d.count)}</span>)<br>` +
      `Volume: <b>${pct(d.volShare)}</b> (<span class="num">${volB(d.volume)} cu ft</span>)<br>` +
      `<span class="tip-sub">${d.subtitle}</span>` +
      (state === "icicle" ? `<br><span class="tip-hint">Click to ${zoomedId === d.id ? "show all grounds" : "zoom in"}</span>` : ""));
  }

  function showChildTip(e, d) {
    e.stopPropagation();
    tip.show(e, `<b>${d.groundShort} → ${d.landUse}</b><br>` +
      `Buildings: <b>${pct(d.count / d.groundCount)}</b> (<span class="num">${fmt(d.count)}</span>)<br>` +
      `Volume: <b>${pct(d.shareOfGroundVol)}</b> (<span class="num">${volB(d.volume)} cu ft</span>)<br>` +
      `<span class="tip-sub">${pct(d.shareOfCityVol)} of total NYC volume</span>`);
  }

  function draw(dur = 0) {
    const W = el.clientWidth, H = el.clientHeight;
    if (!W || !H) return;
    lastW = W; lastH = H;
    svg.attr("width", W).attr("height", H);

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ms = reduced ? 0 : dur;
    const t = svg.transition("layout").duration(ms).ease(d3.easeCubicInOut);
    const isIcicle = state === "icicle";

    resetBtn.style("display", isIcicle && zoomedId ? "inline-block" : "none");

    const topPad = 42, botPad = 18;
    const colH = Math.max(240, H - topPad - botPad);

    // Geometry morphs cleanly from Beat 1 (5×20 tower with generous right room) -> Beat 2 (2-level icicle)
    const towerW = Math.min(106, Math.max(72, colH * 0.29));
    const towerX = Math.max(48, W * 0.27 - towerW / 2);

    const icLeftX = 8;
    const icRootW = Math.min(218, Math.max(164, W * 0.36));
    const icChildX = icLeftX + icRootW;
    const icChildW = Math.max(160, W - icChildX - 8);

    const rootX = isIcicle ? icLeftX : towerX;
    const rootW = isIcicle ? icRootW : towerW;

    const visibleGrounds = isIcicle && zoomedId ? grounds.filter(d => d.id === zoomedId) : grounds;
    const totVisVol = d3.sum(visibleGrounds, d => d.volume);
    const rowGap = isIcicle ? 1 : 0;
    const pad = isIcicle ? 0 : 4;
    const innerTop = topPad + pad;
    const innerH = colH - pad * 2;
    const usableH = innerH - rowGap * (visibleGrounds.length - 1);

    // Compute Level-1 vertical spans (using exact volume share in both states so heights match seamlessly)
    let cy = innerTop;
    const rows = visibleGrounds.map((d, ri) => {
      const h = (d.volume / totVisVol) * usableH;
      const out = { ...d, ri, y0: cy, y1: cy + h, h };
      cy += h + rowGap;
      return out;
    });

    // ---- Outer frame + cornice/plinth ----
    gFrame.selectAll("rect.main-frame").data([0]).join(
      enter => enter.append("rect").attr("class", "main-frame")
        .attr("x", rootX).attr("y", topPad).attr("width", isIcicle ? icRootW + icChildW : towerW).attr("height", colH)
    )
      .attr("fill", isIcicle ? "none" : "var(--paper-2)")
      .attr("stroke", "var(--ink)").attr("stroke-width", 1)
      .attr("pointer-events", "none")
      .transition(t)
      .attr("x", rootX).attr("y", topPad)
      .attr("width", isIcicle ? icRootW + icChildW : towerW)
      .attr("height", colH);

    gFrame.selectAll("line.cornice").data([0]).join(
      enter => enter.append("line").attr("class", "cornice")
        .attr("x1", rootX - 4).attr("x2", rootX + rootW + 4).attr("y1", topPad).attr("y2", topPad)
    )
      .attr("stroke", "var(--ink)").attr("stroke-width", 2).attr("pointer-events", "none")
      .transition(t)
      .attr("x1", rootX - 4).attr("x2", rootX + rootW + 4).attr("y1", topPad).attr("y2", topPad)
      .attr("opacity", isIcicle ? 0 : 1);

    gFrame.selectAll("line.plinth").data([0]).join(
      enter => enter.append("line").attr("class", "plinth")
        .attr("x1", rootX - 6).attr("x2", rootX + rootW + 6).attr("y1", topPad + colH).attr("y2", topPad + colH)
    )
      .attr("stroke", "var(--ink)").attr("stroke-width", 1.6).attr("pointer-events", "none")
      .transition(t)
      .attr("x1", rootX - 6).attr("x2", rootX + rootW + 6).attr("y1", topPad + colH).attr("y2", topPad + colH)
      .attr("opacity", isIcicle ? 0 : 1);

    // Quarter ticks on Beat 1 left edge only
    const qTicks = [0, 25, 50, 75, 100];
    gFrame.selectAll("text.qtl").data(qTicks, q => q).join(
      enter => enter.append("text").attr("class", "qtl").attr("text-anchor", "end")
        .attr("x", rootX - 9).attr("y", q => innerTop + (q / 100) * innerH + 3)
    )
      .style("font-size", "9.5px").style("fill", "var(--ink-3)")
      .text(q => `${q}%`)
      .transition(t)
      .attr("x", rootX - 9)
      .attr("y", q => innerTop + (q / 100) * innerH + 3)
      .attr("opacity", isIcicle ? 0 : 1);

    // ---- SHARED LEVEL-1 GROUND BLOCKS ----
    gLevel1.selectAll("rect.r-box").interrupt("layout");
    const gRoots = gLevel1.selectAll("rect.r-box").data(rows, d => d.id).join(
      enter => enter.append("rect").attr("class", "r-box")
        .attr("x", rootX).attr("width", rootW).attr("y", d => d.y0).attr("height", d => Math.max(1, d.h)).attr("opacity", 0),
      update => update,
      exit => exit.transition(t).attr("opacity", 0).remove()
    );

    gRoots.style("cursor", "pointer")
      .on("pointermove", (e, d) => showGroundTip(e, d))
      .on("pointerleave", tip.hide)
      .on("click", (e, d) => {
        if (!isIcicle) return;
        zoomedId = zoomedId === d.id ? null : d.id;
        tip.hide();
        draw(500);
      })
      .attr("fill", d => GROUND_STYLE[d.id].fill)
      .attr("stroke", "var(--paper)").attr("stroke-width", isIcicle ? 0.6 : 0)
      .transition(t)
      .attr("x", rootX).attr("y", d => d.y0)
      .attr("width", rootW).attr("height", d => Math.max(1, d.h))
      .attr("opacity", isIcicle ? 1 : 0.14);

    // ---- 100-TILE OVERLAY (Beat 1 -> dissolves on Beat 2) ----
    const winInnerX = rootX + 4, winInnerY = topPad + 4;
    const winInnerW = rootW - 8, winInnerH = colH - 8;
    const stepX = winInnerW / COLS, stepY = winInnerH / ROWS;
    const gap = 2.2;
    const winW = Math.max(2, stepX - gap), winH = Math.max(2, stepY - gap);

    const windows = [];
    for (const d of grounds) {
      const fill = GROUND_STYLE[d.id].fill;
      for (let i = d.start; i < d.end; i++) {
        windows.push({ idx: i, r: Math.floor(i / COLS), c: i % COLS, ground: d, fill });
      }
    }

    gWindows.attr("pointer-events", isIcicle ? "none" : null);
    gWindows.selectAll("rect.win").data(windows, w => w.idx).join(
      enter => enter.append("rect").attr("class", "win")
        .attr("x", w => winInnerX + w.c * stepX + gap / 2)
        .attr("y", w => winInnerY + w.r * stepY + gap / 2)
        .attr("width", winW).attr("height", winH)
        .attr("fill", w => w.fill).attr("opacity", isIcicle ? 0 : 0.94)
    )
      .attr("rx", 0.5).style("cursor", "pointer")
      .on("pointermove", (e, w) => showGroundTip(e, w.ground))
      .on("pointerleave", tip.hide)
      .transition(t)
      .attr("fill", w => w.fill)
      .attr("x", w => winInnerX + w.c * stepX + gap / 2)
      .attr("y", w => winInnerY + w.r * stepY + gap / 2)
      .attr("width", winW).attr("height", winH)
      .attr("opacity", isIcicle ? 0 : 0.94);

    const cuts = grounds.slice(0, -1).map(d => ({
      id: d.id,
      path: steppedBoundaryPath(d.end, winInnerX, winInnerY, stepX, stepY, winInnerW),
    }));
    gWindows.selectAll("path.seg-cut").data(cuts, d => d.id).join(
      enter => enter.append("path").attr("class", "seg-cut").attr("d", d => d.path)
    )
      .attr("fill", "none").attr("stroke", "var(--paper)").attr("stroke-width", 2).attr("pointer-events", "none")
      .transition(t).attr("d", d => d.path).attr("opacity", isIcicle ? 0 : 1);

    // ---- SHARED LEVEL-1 LABELS (outside-right on Beat 1 -> cleanly inside Level-1 column on Beat 2) ----
    gLabels.selectAll("g.l1-lab").interrupt("layout");
    const labSel = gLabels.selectAll("g.l1-lab").data(rows, d => d.id).join(
      enter => {
        const s = enter.append("g").attr("class", "l1-lab").attr("opacity", 0);
        const initX = isIcicle ? rootX + 10 : rootX + rootW + 14;
        s.append("line").attr("class", "l1-tick")
          .attr("x1", rootX + rootW + 2).attr("x2", rootX + rootW + 10)
          .attr("y1", d => (d.y0 + d.y1) / 2).attr("y2", d => (d.y0 + d.y1) / 2);
        s.append("text").attr("class", "l1-main")
          .attr("x", initX).attr("y", d => (d.y0 + d.y1) / 2 - 2);
        s.append("text").attr("class", "l1-sub")
          .attr("x", initX).attr("y", d => (d.y0 + d.y1) / 2 + 12);
        return s;
      },
      update => update,
      exit => exit.transition(t).attr("opacity", 0).remove()
    );

    labSel.attr("pointer-events", "none").transition(t).attr("opacity", 1);
    labSel.each(function (d) {
      const s = d3.select(this);
      const st = GROUND_STYLE[d.id];
      const midY = (d.y0 + d.y1) / 2;
      const compactRow = isIcicle && d.h < 36;
      const lx = isIcicle ? rootX + 10 : rootX + rootW + 14;

      const mainText = isIcicle
        ? (compactRow ? `${st.compactLabel} · ${pct(d.volShare)}` : st.icicleLabel)
        : `${d.short} · ${pct(d.volShare)}`;
      const subText = isIcicle
        ? `${pct(d.volShare)} of volume`
        : `${volB(d.volume)} cu ft · ${fmt(d.count)} buildings`;

      s.select("line.l1-tick")
        .attr("stroke", st.fill).attr("stroke-width", 1.2)
        .transition(t)
        .attr("x1", rootX + rootW + 2).attr("x2", rootX + rootW + 10)
        .attr("y1", midY).attr("y2", midY)
        .attr("opacity", isIcicle ? 0 : 1);

      s.select("text.l1-main")
        .style("font-family", "var(--font-display)")
        .style("font-size", compactRow ? "11px" : "12px")
        .style("font-weight", "500")
        .text(mainText)
        .transition(t)
        .style("fill", isIcicle ? st.text : "var(--ink)")
        .attr("x", lx)
        .attr("y", compactRow ? midY + 3.5 : midY - 2)
        .attr("opacity", !isIcicle || d.h >= 14 ? 1 : 0);

      s.select("text.l1-sub")
        .style("font-family", "var(--font-figure)")
        .style("font-size", "10px")
        .text(subText)
        .transition(t)
        .style("fill", isIcicle ? st.text : "var(--ink-3)")
        .attr("x", lx)
        .attr("y", midY + 12)
        .attr("opacity", !isIcicle ? 1 : (d.h >= 36 ? 0.88 : 0));
    });

    // ---- LEVEL 2: 2026 PLUTO LAND USE BLOCKS ----
    const childData = [];
    if (isIcicle) {
      for (const row of rows) {
        let ly = row.y0;
        for (const ch of row.children) {
          const chH = ch.shareOfGroundVol * row.h;
          childData.push({
            key: `${row.id}|${ch.landUse}`,
            ri: row.ri,
            groundId: row.id,
            groundShort: row.short,
            groundCount: row.count,
            ...ch,
            y0: ly,
            h: chH,
          });
          ly += chH;
        }
      }
    }

    // Interrupt any in-flight exit/update transitions on Level-2 children so rapid toggling never drops or sticks elements
    gLevel2.interrupt("layout");
    gLevel2.selectAll("g.ic-child").interrupt("layout");
    gLevel2.selectAll("g.ic-child rect, g.ic-child text").interrupt("layout");

    if (!isIcicle) {
      gLevel2.attr("pointer-events", "none");
      gLevel2.selectAll("g.ic-child")
        .on("pointerenter", null).on("pointermove", null).on("pointerleave", null).on("click", null);
      if (ms === 0) {
        gLevel2.attr("opacity", 0).attr("display", "none");
        gLevel2.selectAll("g.ic-child").remove();
      } else {
        gLevel2.selectAll("g.ic-child rect.c-box").transition("layout").duration(ms).ease(d3.easeCubicInOut).attr("width", 0).attr("opacity", 0);
        gLevel2.selectAll("g.ic-child text").transition("layout").duration(ms * 0.6).attr("opacity", 0);
        gLevel2.transition("layout").duration(ms).attr("opacity", 0).on("end", () => {
          if (state !== "icicle") {
            gLevel2.attr("display", "none");
            gLevel2.selectAll("g.ic-child").remove();
          }
        });
      }
    } else {
      gLevel2.attr("display", null).attr("pointer-events", null).attr("opacity", 1);
      const gChilds = gLevel2.selectAll("g.ic-child").data(childData, d => d.key).join(
        enter => {
          const s = enter.append("g").attr("class", "ic-child");
          s.append("rect").attr("class", "c-box")
            .attr("x", icChildX).attr("width", 0).attr("y", d => d.y0).attr("height", d => Math.max(0.5, d.h)).attr("opacity", 0.96);
          s.append("text").attr("class", "c-lab").attr("x", icChildX + 10).attr("y", d => d.y0 + d.h / 2 + 4).attr("opacity", 0);
          s.append("text").attr("class", "c-pct").attr("x", icChildX + icChildW - 10).attr("y", d => d.y0 + d.h / 2 + 4).attr("opacity", 0);
          return s;
        },
        update => update,
        exit => exit.on("pointerenter", null).on("pointermove", null).on("pointerleave", null).on("click", null)
          .transition("layout").duration(ms * 0.6).attr("opacity", 0).on("end", function () { this.remove(); })
      );

      gChilds.style("cursor", "pointer")
        .on("pointerenter", (e, d) => {
          gChilds.select("rect.c-box").attr("opacity", x => x.key === d.key ? 1 : (x.groundId === d.groundId ? 0.55 : 0.85));
          showChildTip(e, d);
        })
        .on("pointermove", (e, d) => showChildTip(e, d))
        .on("pointerleave", () => {
          gChilds.select("rect.c-box").attr("opacity", 0.96);
          tip.hide();
        })
        .on("click", (e, d) => {
          e.stopPropagation();
          zoomedId = zoomedId === d.groundId ? null : d.groundId;
          tip.hide();
          draw(500);
        });

      gChilds.each(function (d) {
        const s = d3.select(this);
        const darkFill = d.landUse === "Institutional" || d.landUse === "Commercial";
        const textFill = darkFill ? "var(--paper)" : "var(--ink)";
        const delay = ms ? d.ri * 40 : 0;

        s.select("rect.c-box")
          .attr("fill", LU_COLOR[d.landUse] || "var(--lu-other)")
          .attr("stroke", "var(--paper)").attr("stroke-width", 0.5)
          .transition("layout").duration(ms).delay(delay).ease(d3.easeCubicOut)
          .attr("x", icChildX).attr("y", d.y0)
          .attr("width", icChildW).attr("height", Math.max(0.5, d.h))
          .attr("opacity", 0.96);

        s.select("text.c-lab")
          .style("font-family", "var(--font-display)").style("font-size", "11.5px").style("font-weight", "500")
          .style("fill", textFill)
          .text(d.h >= 15 ? d.landUse : "")
          .transition("layout").duration(ms).delay(delay).ease(d3.easeCubicOut)
          .attr("x", icChildX + 10).attr("y", d.y0 + d.h / 2 + 4)
          .attr("opacity", d.h >= 15 ? 1 : 0);

        s.select("text.c-pct")
          .attr("text-anchor", "end")
          .style("font-family", "var(--font-figure)").style("font-size", "10.5px")
          .style("fill", textFill)
          .text(d.h >= 15 ? pct(d.shareOfGroundVol) : "")
          .transition("layout").duration(ms).delay(delay).ease(d3.easeCubicOut)
          .attr("x", icChildX + icChildW - 10).attr("y", d.y0 + d.h / 2 + 4)
          .attr("opacity", d.h >= 15 ? 0.9 : 0);
      });
    }

    // Crisp 0.9px ink seam between Level 1 & Level 2
    gSeam.selectAll("line.ic-seam").interrupt("layout");
    gSeam.selectAll("line.ic-seam").data(isIcicle ? [0] : []).join(
      enter => enter.append("line").attr("class", "ic-seam")
        .attr("x1", icChildX).attr("x2", icChildX).attr("y1", topPad).attr("y2", topPad + colH).attr("opacity", 0),
      update => update,
      exit => exit.transition(t).attr("opacity", 0).remove()
    )
      .attr("stroke", "var(--ink)").attr("stroke-width", 0.9).attr("pointer-events", "none")
      .transition(t).attr("x1", icChildX).attr("x2", icChildX).attr("y1", topPad).attr("y2", topPad + colH).attr("opacity", 1);

    // Concise headers
    const heads = isIcicle
      ? [
          { id: "h1", x: icLeftX, anchor: "start", text: "PRE-URBAN GROUND" },
          { id: "h2", x: icChildX, anchor: "start", text: "2026 LAND USE" },
        ]
      : [{ id: "h1", x: towerX + towerW / 2, anchor: "middle", text: "PRE-URBAN GROUND" }];

    gHeads.selectAll("text").interrupt("layout");
    gHeads.selectAll("text").data(heads, d => d.id).join(
      enter => enter.append("text").attr("class", "lab").attr("x", d => d.x).attr("y", topPad - 14).attr("opacity", 0),
      update => update,
      exit => exit.transition(t).attr("opacity", 0).remove()
    ).attr("text-anchor", d => d.anchor).text(d => d.text)
      .transition(t).attr("x", d => d.x).attr("y", topPad - 14).attr("opacity", 1);
  }

  draw(0);
  new ResizeObserver(() => {
    if (el.clientWidth !== lastW || el.clientHeight !== lastH) draw(0);
  }).observe(el);

  return {
    step(s) {
      const same = s === state && !zoomedId;
      state = s;
      zoomedId = null;
      draw(same ? 0 : 620);
    },
    tableHtml() {
      const luCols = D.landUseOrder;
      return `<table>
        <thead><tr><th>Pre-urban ground</th><th class="n">Buildings</th><th class="n">Volume share</th>${luCols.map(l => `<th class="n">${l}</th>`).join("")}</tr></thead>
        <tbody>${D.grounds.map(g => `<tr>
          <td>${g.short}</td>
          <td class="n">${fmt(g.count)}</td>
          <td class="n">${pct(g.volShare)}</td>
          ${g.children.map(c => `<td class="n">${pct(c.shareOfGroundVol)}</td>`).join("")}
        </tr>`).join("")}</tbody></table>`;
    },
  };
}
