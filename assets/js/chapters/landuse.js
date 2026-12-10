// Plate 03 · Historical: Pre-urban ground (USDA NYC Soil Survey) -> 2026 PLUTO land use.
// Seamless continuous morph between Beat 1 ("ground") and Beat 2 ("icicle"):
// ONE shared Level-1 Pre-Urban Ground column maintains its exact architectural column width
// (matching Boroughs) while gliding into place beside an equal-width 2026 PLUTO Land Use column,
// preserving pure 1D vertical quantitative scaling without adding horizontal area distortion.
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

// Contrast-tuned ink hues matching each land-use tile/dash on --paper
const LU_TEXT_COLOR = {
  Residential:          "#9E7D28",
  "Mixed use":          "#B36E38",
  Commercial:           "#C2604E",
  Institutional:        "#3E5F7A",
  "Industrial & Other": "#81648C",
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
    el.innerHTML = `<div class="wf">Plate 03: Run <code>python3 scripts/build_landuse.py</code> to generate data/landuse.json</div>`;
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
  const gChildLabels = g.append("g").attr("class", "lu-child-labels"); // Direct outside-right Level-2 labels
  const gSeam = g.append("g").attr("class", "lu-seam");
  const gHeads = g.append("g").attr("class", "lu-heads");

  let state = "ground";
  let zoomedId = null;
  let lastW = 0, lastH = 0;

  function showGroundTip(e, d) {
    const sw = GROUND_STYLE[d.id]?.fill || "var(--ink)";
    tip.show(e,
      `<div class="tip-head"><span class="tip-sw" style="background:${sw}"></span><div class="tip-head-text"><div class="tip-title">${d.short}</div></div></div>` +
      `<div class="tip-rows">` +
        `<div class="tip-row"><span class="tip-k">Buildings</span><span class="tip-v">${pct(d.countShare)}<span class="tip-v-sub">${fmt(d.count)}</span></span></div>` +
        `<div class="tip-row"><span class="tip-k">Volume</span><span class="tip-v">${pct(d.volShare)}<span class="tip-v-sub">${volB(d.volume)} cu ft</span></span></div>` +
      `</div>` +
      `<div class="tip-note">${d.subtitle}</div>` +
      (state === "icicle" ? `<div class="tip-hint">Click to ${zoomedId === d.id ? "show all grounds" : "zoom in"}</div>` : "")
    );
  }

  function showChildTip(e, d) {
    e.stopPropagation();
    const sw = LU_COLOR[d.landUse] || "var(--lu-other)";
    tip.show(e,
      `<div class="tip-head"><span class="tip-sw" style="background:${sw}"></span><div class="tip-head-text"><div class="tip-kicker">${d.groundShort}</div><div class="tip-title">${d.landUse}</div></div></div>` +
      `<div class="tip-rows">` +
        `<div class="tip-row"><span class="tip-k">Share of ground volume</span><span class="tip-v">${pct(d.shareOfGroundVol)}<span class="tip-v-sub">${volB(d.volume)} cu ft</span></span></div>` +
        `<div class="tip-row"><span class="tip-k">Buildings on ground</span><span class="tip-v">${pct(d.count / d.groundCount)}<span class="tip-v-sub">${fmt(d.count)}</span></span></div>` +
        `<div class="tip-row"><span class="tip-k">Share of NYC volume</span><span class="tip-v">${pct(d.shareOfCityVol)}</span></div>` +
      `</div>`
    );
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

    // Geometry keeps column width strictly normalized across Beat 1 and Beat 2 (matching Boroughs)
    // so horizontal bar width never adds a second, unencoded visual dimension.
    const towerW = Math.min(106, Math.max(72, colH * 0.29));
    const towerX = Math.max(54, W * 0.38 - towerW / 2);

    const icRootW = towerW;
    const icChildW = towerW;
    const availSide = Math.max(0, W - 2 * towerW);
    const icLeftX = Math.round(availSide * 0.48);
    const icChildX = icLeftX + icRootW;

    const rootX = isIcicle ? icLeftX : towerX;
    const rootW = towerW;

    const visibleGrounds = isIcicle && zoomedId ? grounds.filter(d => d.id === zoomedId) : grounds;
    const totVisVol = d3.sum(visibleGrounds, d => d.volume);
    const pad = isIcicle ? 0 : 4;
    const innerTop = topPad + pad;
    const innerH = colH - pad * 2;

    // Compute Level-1 vertical spans (using exact volume share in both states so heights match seamlessly)
    let cy = innerTop;
    const rows = visibleGrounds.map((d, ri) => {
      const h = (d.volume / totVisVol) * innerH;
      const out = { ...d, ri, y0: cy, y1: cy + h, h };
      cy += h;
      return out;
    });

    // ---- Background fill for Beat 1 (borders & dividers render cleanly above fills in gSeam) ----
    gFrame.selectAll("rect.main-frame").data([0]).join(
      enter => enter.append("rect").attr("class", "main-frame")
        .attr("x", rootX).attr("y", topPad).attr("width", isIcicle ? icRootW + icChildW : towerW).attr("height", colH)
    )
      .attr("fill", isIcicle ? "none" : "var(--paper-2)")
      .attr("stroke", "none")
      .attr("pointer-events", "none")
      .transition(t)
      .attr("x", rootX).attr("y", topPad)
      .attr("width", isIcicle ? icRootW + icChildW : towerW)
      .attr("height", colH);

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
      .attr("stroke", "none")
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

    // ---- SHARED LEVEL-1 LABELS (outside-right on Beat 1 -> outside-left on Beat 2) ----
    const l1Placed = rows.map(d => ({ ...d, ly: (d.y0 + d.y1) / 2 }));
    const l1MinGap = 28;
    const l1MinY = topPad + 10;
    const l1MaxY = topPad + colH - 12;
    for (let i = 0; i < l1Placed.length; i++) {
      if (i === 0) l1Placed[i].ly = Math.max(l1MinY, l1Placed[i].ly);
      else if (l1Placed[i].ly - l1Placed[i - 1].ly < l1MinGap) {
        l1Placed[i].ly = l1Placed[i - 1].ly + l1MinGap;
      }
    }
    if (l1Placed.length && l1Placed.at(-1).ly > l1MaxY) {
      l1Placed[l1Placed.length - 1].ly = l1MaxY;
      for (let i = l1Placed.length - 2; i >= 0; i--) {
        if (l1Placed[i + 1].ly - l1Placed[i].ly < l1MinGap) {
          l1Placed[i].ly = l1Placed[i + 1].ly - l1MinGap;
        }
      }
    }

    const l1Anchor = isIcicle ? "end" : "start";
    const l1X = isIcicle ? rootX - 14 : rootX + rootW + 14;
    const l1TickX1 = isIcicle ? rootX - 10 : rootX + rootW + 2;
    const l1TickX2 = isIcicle ? rootX - 2 : rootX + rootW + 10;

    gLabels.selectAll("g.l1-lab").interrupt("layout");
    const labSel = gLabels.selectAll("g.l1-lab").data(l1Placed, d => d.id).join(
      enter => {
        const s = enter.append("g").attr("class", "l1-lab").attr("opacity", 0);
        s.append("line").attr("class", "l1-tick")
          .attr("x1", l1TickX1).attr("x2", l1TickX2)
          .attr("y1", d => d.ly).attr("y2", d => (d.y0 + d.y1) / 2);
        s.append("text").attr("class", "l1-main")
          .attr("x", l1X).attr("y", d => d.ly - 2);
        s.append("text").attr("class", "l1-sub")
          .attr("x", l1X).attr("y", d => d.ly + 12);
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
      const barY = d.h >= 2 ? Math.max(d.y0 + 1, Math.min(d.y1 - 1, d.ly)) : midY;

      const labelName = isIcicle
        ? (icLeftX < 185 ? st.compactLabel : st.icicleLabel)
        : d.short;
      const subText = isIcicle
        ? (icLeftX < 165 ? `${volB(d.volume)} cu ft` : `${volB(d.volume)} cu ft, ${fmt(d.count)} bldgs`)
        : `${volB(d.volume)} cu ft, ${fmt(d.count)} buildings`;

      s.select("line.l1-tick")
        .attr("stroke", st.fill).attr("stroke-width", 1.2)
        .transition(t)
        .attr("x1", l1TickX1).attr("x2", l1TickX2)
        .attr("y1", d.ly).attr("y2", barY)
        .attr("opacity", 1);

      const tMain = s.select("text.l1-main")
        .attr("text-anchor", l1Anchor)
        .style("font-family", "var(--font-display)")
        .style("font-size", "12px")
        .style("font-weight", "500")
        .style("fill", "var(--ink)");
      tMain.text(null);
      tMain.append("tspan").text(labelName);
      tMain.append("tspan")
        .style("font-family", "var(--font-figure)")
        .style("font-size", "10.5px")
        .style("font-weight", "400")
        .style("fill", "var(--ink-2)")
        .text(`\u2002${pct(d.volShare)}`);
      tMain.transition(t)
        .attr("x", l1X)
        .attr("y", d.ly - 2)
        .attr("opacity", 1);

      s.select("text.l1-sub")
        .attr("text-anchor", l1Anchor)
        .style("font-family", "var(--font-figure)")
        .style("font-size", "10px")
        .text(subText)
        .transition(t)
        .style("fill", "var(--ink-3)")
        .attr("x", l1X)
        .attr("y", d.ly + 12)
        .attr("opacity", 1);
    });

    // ---- LEVEL 2: 2026 PLUTO LAND USE BLOCKS ----
    const childData = [];
    if (isIcicle) {
      for (const row of rows) {
        let ly = row.y0;
        row.children.forEach((ch, ci) => {
          const chH = ch.shareOfGroundVol * row.h;
          childData.push({
            key: `${row.id}|${ch.landUse}`,
            ri: row.ri,
            isLastInGround: ci === row.children.length - 1,
            groundId: row.id,
            groundShort: row.short,
            groundCount: row.count,
            ...ch,
            y0: ly,
            h: chH,
          });
          ly += chH;
        });
      }
    }

    // Interrupt any in-flight exit/update transitions on Level-2 children so rapid toggling never drops or sticks elements
    gLevel2.interrupt("layout");
    gLevel2.selectAll("g.ic-child").interrupt("layout");
    gLevel2.selectAll("g.ic-child rect").interrupt("layout");
    gChildLabels.interrupt("layout");
    gChildLabels.selectAll("g.c-lab-item").interrupt("layout");
    gChildLabels.selectAll("g.c-lab-item line, g.c-lab-item text").interrupt("layout");

    if (!isIcicle) {
      gLevel2.attr("pointer-events", "none");
      gLevel2.selectAll("g.ic-child")
        .on("pointerenter", null).on("pointermove", null).on("pointerleave", null).on("click", null);
      gChildLabels.attr("pointer-events", "none");
      gChildLabels.selectAll("g.c-lab-item")
        .on("pointerenter", null).on("pointermove", null).on("pointerleave", null).on("click", null);
      if (ms === 0) {
        gLevel2.attr("opacity", 0).attr("display", "none");
        gLevel2.selectAll("g.ic-child").remove();
        gChildLabels.attr("opacity", 0).attr("display", "none");
        gChildLabels.selectAll("g.c-lab-item").remove();
      } else {
        gLevel2.selectAll("g.ic-child rect.c-box").transition("layout").duration(ms).ease(d3.easeCubicInOut).attr("width", 0).attr("opacity", 0);
        gLevel2.transition("layout").duration(ms).attr("opacity", 0).on("end", () => {
          if (state !== "icicle") {
            gLevel2.attr("display", "none");
            gLevel2.selectAll("g.ic-child").remove();
          }
        });
        gChildLabels.transition("layout").duration(ms * 0.6).attr("opacity", 0).on("end", () => {
          if (state !== "icicle") {
            gChildLabels.attr("display", "none");
            gChildLabels.selectAll("g.c-lab-item").remove();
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
          return s;
        },
        update => update,
        exit => exit.on("pointerenter", null).on("pointermove", null).on("pointerleave", null).on("click", null)
          .transition("layout").duration(ms * 0.6).attr("opacity", 0).on("end", function () { this.remove(); })
      );

      const handleEnterChild = (e, d) => {
        gChilds.select("rect.c-box").attr("opacity", x => x.key === d.key ? 1 : (x.groundId === d.groundId ? 0.55 : 0.85));
        showChildTip(e, d);
      };
      const handleLeaveChild = () => {
        gChilds.select("rect.c-box").attr("opacity", 0.96);
        tip.hide();
      };
      const handleClickChild = (e, d) => {
        e.stopPropagation();
        zoomedId = zoomedId === d.groundId ? null : d.groundId;
        tip.hide();
        draw(500);
      };

      gChilds.style("cursor", "pointer")
        .on("pointerenter", handleEnterChild)
        .on("pointermove", (e, d) => showChildTip(e, d))
        .on("pointerleave", handleLeaveChild)
        .on("click", handleClickChild);

      gChilds.each(function (d) {
        const s = d3.select(this);
        const delay = ms ? d.ri * 40 : 0;

        s.select("rect.c-box")
          .attr("fill", LU_COLOR[d.landUse] || "var(--lu-other)")
          .attr("stroke", "none")
          .transition("layout").duration(ms).delay(delay).ease(d3.easeCubicOut)
          .attr("x", icChildX).attr("y", d.y0)
          .attr("width", icChildW).attr("height", Math.max(0.5, d.h))
          .attr("opacity", 0.96);
      });

      // ---- LEVEL-2 OUTSIDE-RIGHT DIRECT LABELS ----
      const topKeyByGround = new Map();
      for (const row of rows) {
        const topCh = row.children.reduce((a, b) => (b.shareOfGroundVol > a.shareOfGroundVol ? b : a), row.children[0]);
        if (topCh) topKeyByGround.set(row.id, `${row.id}|${topCh.landUse}`);
      }

      const labeledChildren = (zoomedId
        ? childData
        : childData.filter(d => d.h >= 14 || d.key === topKeyByGround.get(d.groundId))
      ).map(d => ({ ...d, midY: d.y0 + d.h / 2, ly: d.y0 + d.h / 2 }));

      const cMinGap = zoomedId ? 22 : 16;
      const cMinY = topPad + 8;
      const cMaxY = topPad + colH - 4;
      for (let i = 0; i < labeledChildren.length; i++) {
        if (i === 0) labeledChildren[i].ly = Math.max(cMinY, labeledChildren[i].ly);
        else if (labeledChildren[i].ly - labeledChildren[i - 1].ly < cMinGap) {
          labeledChildren[i].ly = labeledChildren[i - 1].ly + cMinGap;
        }
      }
      if (labeledChildren.length && labeledChildren.at(-1).ly > cMaxY) {
        labeledChildren[labeledChildren.length - 1].ly = cMaxY;
        for (let i = labeledChildren.length - 2; i >= 0; i--) {
          if (labeledChildren[i + 1].ly - labeledChildren[i].ly < cMinGap) {
            labeledChildren[i].ly = labeledChildren[i + 1].ly - cMinGap;
          }
        }
      }

      const barYForChild = d => (d.h >= 2 ? Math.max(d.y0 + 1, Math.min(d.y0 + d.h - 1, d.ly)) : d.midY);
      const rx = icChildX + icChildW + 14;
      const rTickX1 = icChildX + icChildW + 2;
      const rTickX2 = icChildX + icChildW + 10;

      gChildLabels.attr("display", null).attr("pointer-events", null).attr("opacity", 1);
      const cLabs = gChildLabels.selectAll("g.c-lab-item").data(labeledChildren, d => d.key).join(
        enter => {
          const s = enter.append("g").attr("class", "c-lab-item").attr("opacity", 0);
          s.append("line").attr("class", "c-tick")
            .attr("x1", rTickX1).attr("x2", rTickX2)
            .attr("y1", barYForChild).attr("y2", d => d.ly);
          s.append("text").attr("class", "c-lab")
            .attr("x", rx).attr("y", d => d.ly + 3.5);
          return s;
        },
        update => update,
        exit => exit.on("pointerenter", null).on("pointermove", null).on("pointerleave", null).on("click", null)
          .transition("layout").duration(ms * 0.5).attr("opacity", 0).on("end", function () { this.remove(); })
      );

      cLabs.style("cursor", "pointer")
        .on("pointerenter", handleEnterChild)
        .on("pointermove", (e, d) => showChildTip(e, d))
        .on("pointerleave", handleLeaveChild)
        .on("click", handleClickChild);

      cLabs.each(function (d) {
        const s = d3.select(this);
        const delay = ms ? d.ri * 40 : 0;
        const col = LU_COLOR[d.landUse] || "var(--lu-other)";
        const isTop = d.key === topKeyByGround.get(d.groundId);

        s.transition("layout").duration(ms).delay(delay).ease(d3.easeCubicOut).attr("opacity", 1);

        s.select("line.c-tick")
          .attr("stroke", col).attr("stroke-width", 1.2)
          .transition("layout").duration(ms).delay(delay).ease(d3.easeCubicOut)
          .attr("x1", rTickX1).attr("x2", rTickX2)
          .attr("y1", barYForChild(d)).attr("y2", d.ly);

        const cText = s.select("text.c-lab")
          .attr("text-anchor", "start")
          .style("font-family", "var(--font-display)")
          .style("font-size", "11.5px")
          .style("font-weight", isTop ? "600" : "400")
          .style("fill", "var(--ink)");
        cText.text(null);
        cText.append("tspan").text(d.landUse);
        cText.append("tspan")
          .style("font-family", "var(--font-figure)")
          .style("font-size", "10.5px")
          .style("font-weight", isTop ? "600" : "400")
          .style("fill", isTop ? (LU_TEXT_COLOR[d.landUse] || "var(--ink-2)") : "var(--ink-2)")
          .text(`\u2002${pct(d.shareOfGroundVol)}`);
        cText.transition("layout").duration(ms).delay(delay).ease(d3.easeCubicOut)
          .attr("x", rx).attr("y", d.ly + 3.5);
      });
    }

    // ---- Borders & dividers painted cleanly above colored fills: distinct white horizontal dividers, black vertical seam & outer border ----
    const hSubData = isIcicle ? childData.filter(d => !d.isLastInGround) : [];
    gSeam.selectAll("line.h-sub").interrupt("layout");
    gSeam.selectAll("line.h-sub").data(hSubData, d => d.key).join(
      enter => enter.append("line").attr("class", "h-sub")
        .attr("x1", icChildX + 0.5).attr("x2", icChildX + icChildW - 0.5)
        .attr("y1", d => d.y0 + d.h).attr("y2", d => d.y0 + d.h).attr("opacity", 0),
      update => update,
      exit => exit.transition(t).attr("opacity", 0).remove()
    )
      .attr("stroke", "var(--paper)").attr("stroke-width", 0.6).attr("pointer-events", "none")
      .transition(t)
      .attr("x1", icChildX + 0.5).attr("x2", icChildX + icChildW - 0.5)
      .attr("y1", d => d.y0 + d.h).attr("y2", d => d.y0 + d.h)
      .attr("opacity", 0.65);

    const hMajorData = isIcicle ? rows.slice(0, -1) : [];
    gSeam.selectAll("line.h-major").interrupt("layout");
    gSeam.selectAll("line.h-major").data(hMajorData, d => d.id).join(
      enter => enter.append("line").attr("class", "h-major")
        .attr("x1", icLeftX + 0.5).attr("x2", icChildX + icChildW - 0.5)
        .attr("y1", d => d.y1).attr("y2", d => d.y1).attr("opacity", 0),
      update => update,
      exit => exit.transition(t).attr("opacity", 0).remove()
    )
      .attr("stroke", "var(--paper)").attr("stroke-width", 2.5).attr("pointer-events", "none")
      .transition(t)
      .attr("x1", icLeftX + 0.5).attr("x2", icChildX + icChildW - 0.5)
      .attr("y1", d => d.y1).attr("y2", d => d.y1)
      .attr("opacity", 1);

    gSeam.selectAll("line.ic-seam").interrupt("layout");
    gSeam.selectAll("line.ic-seam").data(isIcicle ? [0] : []).join(
      enter => enter.append("line").attr("class", "ic-seam")
        .attr("x1", icChildX).attr("x2", icChildX).attr("y1", topPad).attr("y2", topPad + colH).attr("opacity", 0),
      update => update,
      exit => exit.transition(t).attr("opacity", 0).remove()
    )
      .attr("stroke", "var(--ink)").attr("stroke-width", 1).attr("pointer-events", "none")
      .transition(t).attr("x1", icChildX).attr("x2", icChildX).attr("y1", topPad).attr("y2", topPad + colH).attr("opacity", 1);

    gSeam.selectAll("rect.main-border").interrupt("layout");
    gSeam.selectAll("rect.main-border").data([0]).join(
      enter => enter.append("rect").attr("class", "main-border")
        .attr("x", rootX).attr("y", topPad).attr("width", isIcicle ? icRootW + icChildW : towerW).attr("height", colH)
    )
      .attr("fill", "none")
      .attr("stroke", "var(--ink)").attr("stroke-width", 1)
      .attr("pointer-events", "none")
      .transition(t)
      .attr("x", rootX).attr("y", topPad)
      .attr("width", isIcicle ? icRootW + icChildW : towerW)
      .attr("height", colH);

    gSeam.selectAll("line.cornice").interrupt("layout");
    gSeam.selectAll("line.cornice").data([0]).join(
      enter => enter.append("line").attr("class", "cornice")
        .attr("x1", rootX - 4).attr("x2", rootX + rootW + 4).attr("y1", topPad).attr("y2", topPad)
    )
      .attr("stroke", "var(--ink)").attr("stroke-width", 2).attr("pointer-events", "none")
      .transition(t)
      .attr("x1", rootX - 4).attr("x2", rootX + rootW + 4).attr("y1", topPad).attr("y2", topPad)
      .attr("opacity", isIcicle ? 0 : 1);

    gSeam.selectAll("line.plinth").interrupt("layout");
    gSeam.selectAll("line.plinth").data([0]).join(
      enter => enter.append("line").attr("class", "plinth")
        .attr("x1", rootX - 6).attr("x2", rootX + rootW + 6).attr("y1", topPad + colH).attr("y2", topPad + colH)
    )
      .attr("stroke", "var(--ink)").attr("stroke-width", 1.6).attr("pointer-events", "none")
      .transition(t)
      .attr("x1", rootX - 6).attr("x2", rootX + rootW + 6).attr("y1", topPad + colH).attr("y2", topPad + colH)
      .attr("opacity", isIcicle ? 0 : 1);

    // Concise headers anchored outward from the seam on Beat 2 so narrow equal columns never collide
    const heads = isIcicle
      ? [
          { id: "h1", x: icChildX - 8, anchor: "end", text: "PRE-URBAN GROUND" },
          { id: "h2", x: icChildX + 8, anchor: "start", text: "2026 LAND USE · BY VOLUME" },
        ]
      : [{ id: "h1", x: towerX + towerW / 2, anchor: "middle", text: "PRE-URBAN GROUND · BY VOLUME" }];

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
      return `<div class="data-notes">
          <p><strong>Source</strong>USDA Natural Resources Conservation Service (NRCS) <em>NYC Soil Survey</em> (SSURGO, all 5 counties) joined to NYC OTI <em>Building Footprints</em> and NYC Dept. of City Planning <em>PLUTO</em> (2026).</p>
          <p><strong>Processing</strong>Each PLUTO tax-lot centroid was spatially joined (point-in-polygon) to a USDA soil map unit and grouped into 4 pre-urban ground types. PLUTO’s 11 land-use codes were folded into 5 categories: Residential (1–3), Mixed use (4), Commercial (5), Institutional (8), and Industrial &amp; Other (6: industrial/manufacturing, 7: transportation/utility, 9: open space, 10: parking, 11: vacant/unmatched).</p>
          <p><strong>Notes</strong>867,412 of 868,596 buildings matched a soil polygon; 1,184 (0.14%) sit on piers, over water, or outside mapped soil boundaries. All bars and percentages are weighted by 2026 building volume, not land area or building count.</p>
        </div>
        <p class="table-note">Land-use columns show each category’s share of that ground type’s 2026 building volume.</p>
        <table>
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
