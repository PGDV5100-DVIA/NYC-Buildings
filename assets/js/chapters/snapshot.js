// Plate 02 · Physical: 5-borough count vs. volume pictorial percentage chart with rank-shift ribbons.
// Uses a unified, unbroken 5×20 (100-window) skyscraper façade per 100% column: every window is uniform
// (1 window = 1%, 1 floor = 5%, 20 floors = 100%) with zero incomplete rows and stepped ink cut-lines.
import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";

const fmt = d3.format(",.0f");
const pct = d3.format(".1%");
const volB = v => `${(v / 1e9).toFixed(1)}B`;

const BORO_META = {
  Manhattan:       { abbr: "MN", color: "var(--boro-mn)" },
  Brooklyn:        { abbr: "BK", color: "var(--boro-bk)" },
  Queens:          { abbr: "QN", color: "var(--boro-qn)" },
  Bronx:           { abbr: "BX", color: "var(--boro-bx)" },
  "Staten Island": { abbr: "SI", color: "var(--boro-si)" },
};

const COLS = 5;
const ROWS = 20; // 5 × 20 = 100 uniform windows = 100%

function allocate100(items, key) {
  const raw = items.map(d => ({ ...d, exact: d[key] * 100 }));
  const floored = raw.map(d => ({ ...d, units: Math.floor(d.exact), rem: d.exact - Math.floor(d.exact) }));
  const rem = 100 - d3.sum(floored, d => d.units);
  [...floored].sort((a, b) => b.rem - a.rem).slice(0, rem).forEach(d => { d.units += 1; });
  let idx = 0;
  return floored.map(d => {
    const start = idx;
    idx += d.units;
    return { ...d, start, end: idx };
  });
}

// Compute a crisp stepped SVG path tracing the exact cut boundary after `boundaryIdx` windows (0 < idx < 100).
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

export function snapshot(el, D, tip) {
  const map = new Map();
  for (const [b, , , c, v] of D.rows) {
    const cur = map.get(b) || { borough: b, count: 0, volume: 0 };
    cur.count += c; cur.volume += v;
    map.set(b, cur);
  }
  const totalCount = d3.sum(map.values(), d => d.count);
  const totalVol = d3.sum(map.values(), d => d.volume);

  const items = [...map.values()].map(d => ({
    ...d,
    ...BORO_META[d.borough],
    countShare: d.count / totalCount,
    volShare: d.volume / totalVol,
    avgVol: d.volume / d.count,
  }));

  const byCount = allocate100([...items].sort((a, b) => b.count - a.count), "countShare")
    .map((d, i) => ({ ...d, rankCount: i + 1 }));
  // Rank by volume for labels/table, but KEEP Slide 1's exact top-to-bottom borough order on Slide 2
  // so ribbons never cross and side-by-side expansion/contraction reads immediately.
  const volRankList = [...items].sort((a, b) => b.volume - a.volume);
  const rankVolMap = new Map(volRankList.map((d, i) => [d.borough, i + 1]));
  const rankCountMap = new Map(byCount.map(d => [d.borough, d.rankCount]));
  const byVol = allocate100(byCount.map(d => ({ ...d })), "volShare")
    .map(d => ({ ...d, rankVol: rankVolMap.get(d.borough) }));

  const full = items.map(d => ({
    ...d,
    rankCount: rankCountMap.get(d.borough),
    rankVol: rankVolMap.get(d.borough),
    delta: rankCountMap.get(d.borough) - rankVolMap.get(d.borough),
  }));

  const svg = d3.select(el).append("svg").attr("role", "img")
    .attr("aria-label", "NYC five boroughs ranked by share of standing buildings versus share of total building volume, 2026.");
  const g = svg.append("g");
  const gRibbons = g.append("g").attr("class", "ribbons");
  const gLeft = g.append("g").attr("class", "col-count");
  const gRight = g.append("g").attr("class", "col-vol");
  const gHeads = g.append("g").attr("class", "col-heads");
  const gFoot = g.append("g").attr("class", "col-foot");

  let state = "count";
  let hoverBoro = null;

  function applyHighlight() {
    g.selectAll("[data-boro]").transition().duration(130)
      .attr("opacity", function () {
        if (!hoverBoro) return this.dataset.baseOpacity || 1;
        return this.dataset.boro === hoverBoro ? 1 : 0.14;
      });
  }

  function showTip(e, boroName) {
    const d = full.find(x => x.borough === boroName);
    const shift = d.delta > 0 ? `↑${d.delta} places` : d.delta < 0 ? `↓${Math.abs(d.delta)} places` : "no rank change";
    tip.show(e, `<b>${d.borough}</b><br>` +
      `Count: <span class="num">${fmt(d.count)}</span> (<b>${pct(d.countShare)}</b>, #${d.rankCount})<br>` +
      `Volume: <span class="num">${volB(d.volume)} cu ft</span> (<b>${pct(d.volShare)}</b>, #${d.rankVol})<br>` +
      `Avg building: <span class="num">${fmt(d.avgVol)}</span> cu ft · ${shift}`);
  }

  // Exact proportional vertical spans (used for labels & connecting ribbons along the building facade)
  function computeSpans(list, yTop, H) {
    return list.map(d => ({
      ...d,
      y0: yTop + (d.start / 100) * H,
      y1: yTop + (d.end / 100) * H,
      h: (d.units / 100) * H,
    }));
  }

  // Draw one unified 5×20 (100-window) architectural skyscraper elevation
  function drawFacade(container, spans, x, colW, yTop, colH, side, t, fromBar) {
    const pad = 4;
    const innerX = x + pad;
    const innerY = yTop + pad;
    const innerW = colW - pad * 2;
    const innerH = colH - pad * 2;
    const stepX = innerW / COLS;
    const stepY = innerH / ROWS;
    const gap = 2.2;
    const winW = Math.max(2, stepX - gap);
    const winH = Math.max(2, stepY - gap);

    const startX = fromBar ? x + colW * 0.35 : x;
    const startW = fromBar ? colW * 0.3 : colW;

    // 1. Building silhouette frame + cornice cap + ground plinth
    const frame = container.selectAll("rect.facade-frame").data([0]).join("rect")
      .attr("class", "facade-frame")
      .attr("fill", "var(--paper-2)")
      .attr("stroke", "var(--ink)")
      .attr("stroke-width", 1);
    if (fromBar) frame.attr("x", startX).attr("y", yTop).attr("width", startW).attr("height", colH);
    frame.transition(t).attr("x", x).attr("y", yTop).attr("width", colW).attr("height", colH);

    // Architectural roof cornice & foundation base
    container.selectAll("line.cornice").data([0]).join("line").attr("class", "cornice")
      .attr("stroke", "var(--ink)").attr("stroke-width", 2)
      .transition(t).attr("x1", x - 4).attr("x2", x + colW + 4).attr("y1", yTop).attr("y2", yTop);
    container.selectAll("line.plinth").data([0]).join("line").attr("class", "plinth")
      .attr("stroke", "var(--ink)").attr("stroke-width", 1.6)
      .transition(t).attr("x1", x - 6).attr("x2", x + colW + 6).attr("y1", yTop + colH).attr("y2", yTop + colH);

    // 2. All 100 uniform windows (indices 0..99, zero empty slots)
    const windows = [];
    for (const d of spans) {
      for (let i = d.start; i < d.end; i++) {
        windows.push({
          idx: i,
          r: Math.floor(i / COLS),
          c: i % COLS,
          borough: d.borough,
          color: d.color,
        });
      }
    }

    const winSel = container.selectAll("rect.win").data(windows, w => w.idx).join("rect")
      .attr("class", "win")
      .attr("data-boro", w => w.borough)
      .attr("data-base-opacity", "0.94")
      .attr("rx", 0.5)
      .style("cursor", "pointer")
      .on("pointerenter", (e, w) => { hoverBoro = w.borough; applyHighlight(); showTip(e, w.borough); })
      .on("pointermove", (e, w) => showTip(e, w.borough))
      .on("pointerleave", () => { hoverBoro = null; applyHighlight(); tip.hide(); });

    if (fromBar) {
      winSel.attr("x", startX + pad).attr("y", w => innerY + w.r * stepY).attr("width", Math.max(1, startW - pad * 2)).attr("height", 1).attr("opacity", 0.15);
    }
    winSel.transition(t)
      .attr("fill", w => w.color)
      .attr("x", w => innerX + w.c * stepX + gap / 2)
      .attr("y", w => innerY + w.r * stepY + gap / 2)
      .attr("width", winW)
      .attr("height", winH)
      .attr("opacity", 0.94);

    // 3. Stepped ink cut-lines tracing exact segment boundaries across the 5×20 window grid
    const cuts = spans.slice(0, -1).map(d => ({
      id: d.borough,
      path: steppedBoundaryPath(d.end, innerX, innerY, stepX, stepY, innerW),
    }));
    container.selectAll("path.seg-cut").data(cuts, d => d.id).join("path")
      .attr("class", "seg-cut")
      .attr("fill", "none")
      .attr("stroke", "var(--paper)")
      .attr("stroke-width", 2)
      .attr("pointer-events", "none")
      .transition(t)
      .attr("d", d => d.path);

    // 4. Quarter elevation ticks (0%, 25%, 50%, 75%, 100%) on the outer margin
    const qTicks = [0, 25, 50, 75, 100];
    const tickOnLeft = side === "single";
    const tx0 = tickOnLeft ? x - 7 : (side === "left" ? x + colW : x - 5);
    const tx1 = tickOnLeft ? x - 2 : (side === "left" ? x + colW + 4 : x);
    container.selectAll("line.qt").data(qTicks).join("line").attr("class", "qt")
      .attr("stroke", "var(--ink-3)").attr("stroke-width", 0.7)
      .transition(t)
      .attr("x1", tx0).attr("x2", tx1)
      .attr("y1", q => innerY + (q / 100) * innerH)
      .attr("y2", q => innerY + (q / 100) * innerH);

    container.selectAll("text.qtl").data(side === "single" ? qTicks : []).join(
      enter => enter.append("text").attr("class", "qtl").attr("text-anchor", "end").attr("opacity", 0),
      update => update,
      exit => exit.transition(t).attr("opacity", 0).remove()
    )
      .style("font-size", "9.5px").style("fill", "var(--ink-3)")
      .text(q => `${q}%`)
      .transition(t)
      .attr("x", x - 10)
      .attr("y", q => innerY + (q / 100) * innerH + 3)
      .attr("opacity", 1);

    // 5. Direct outside labels per borough with subtle leader line to its exact vertical midpoint
    const isLeftSide = side === "left";
    const anchor = isLeftSide ? "end" : "start";
    const lx = isLeftSide ? x - 14 : x + colW + 14;

    const labs = container.selectAll("g.seg-lab").data(spans, d => d.borough).join(
      enter => {
        const s = enter.append("g").attr("class", "seg-lab").attr("data-boro", d => d.borough);
        s.append("line").attr("class", "l-tick");
        s.append("text").attr("class", "l-main");
        s.append("text").attr("class", "l-sub");
        return s;
      }
    );

    labs.style("cursor", "pointer")
      .on("pointerenter", (e, d) => { hoverBoro = d.borough; applyHighlight(); showTip(e, d.borough); })
      .on("pointermove", (e, d) => showTip(e, d.borough))
      .on("pointerleave", () => { hoverBoro = null; applyHighlight(); tip.hide(); });

    labs.each(function (d) {
      const s = d3.select(this);
      const midY = (d.y0 + d.y1) / 2;
      const rank = side === "right" ? d.rankVol : d.rankCount;
      const shareStr = side === "right" ? pct(d.volShare) : pct(d.countShare);
      const subStr = side === "right" ? `${volB(d.volume)} cu ft · ${d.units}/100` : `${fmt(d.count)} bldgs · ${d.units}/100`;
      const f = full.find(k => k.borough === d.borough);
      const badge = side === "right"
        ? (f.delta > 0 ? ` (#${f.rankCount}→#${f.rankVol})` : f.delta < 0 ? ` (#${f.rankCount}→#${f.rankVol})` : ` (#${f.rankVol})`)
        : "";
      const mainLabel = side === "right"
        ? `${d.borough} · ${shareStr}${badge}`
        : `#${rank} ${d.borough} · ${shareStr}`;

      s.select("line.l-tick")
        .attr("stroke", d.color).attr("stroke-width", 1.2)
        .transition(t)
        .attr("x1", isLeftSide ? x - 9 : x + colW + 2)
        .attr("x2", isLeftSide ? x - 2 : x + colW + 9)
        .attr("y1", midY).attr("y2", midY);

      s.select("text.l-main")
        .attr("text-anchor", anchor)
        .style("font-family", "var(--font-display)")
        .style("font-size", "12.5px")
        .style("font-weight", d.borough === "Manhattan" || d.borough === "Queens" ? "600" : "500")
        .style("fill", "var(--ink)")
        .text(mainLabel)
        .transition(t).attr("x", lx).attr("y", midY - 1);

      s.select("text.l-sub")
        .attr("text-anchor", anchor)
        .style("font-family", "var(--font-figure)")
        .style("font-size", "10px")
        .style("fill", "var(--ink-3)")
        .text(subStr)
        .transition(t).attr("x", lx).attr("y", midY + 12);
    });
  }

  function draw(dur = 0, fromBar = false) {
    const W = el.clientWidth, H = el.clientHeight;
    if (!W || !H) return;
    svg.attr("width", W).attr("height", H);

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = svg.transition().duration(reduced ? 0 : dur).ease(d3.easeCubicInOut);
    const showVol = state === "volume";

    const topPad = 48, botPad = 34;
    const colH = Math.max(240, H - topPad - botPad);
    // Keep skyscraper window aspect crisp (~5×20 facade)
    const colW = Math.min(106, Math.max(72, colH * 0.29));

    const leftX = showVol ? Math.max(162, W * 0.27 - colW / 2) : Math.max(54, W * 0.39 - colW / 2);
    const rightX = Math.min(W - colW - 172, Math.max(leftX + colW + 84, W * 0.71 - colW / 2));

    const pad = 4;
    const spansL = computeSpans(byCount, topPad + pad, colH - pad * 2);
    const spansR = computeSpans(byVol, topPad + pad, colH - pad * 2);

    drawFacade(gLeft, spansL, leftX, colW, topPad, colH, showVol ? "left" : "single", t, fromBar && !showVol);

    if (showVol) {
      gRight.attr("display", null).transition(t).attr("opacity", 1);
      drawFacade(gRight, spansR, rightX, colW, topPad, colH, "right", t, false);
    } else {
      gRight.transition(t).attr("opacity", 0).on("end", () => { if (state !== "volume") gRight.attr("display", "none"); });
    }

    // Slope ribbons connecting left (count) to right (volume)
    const ribbonData = showVol ? spansL.map(l => {
      const r = spansR.find(x => x.borough === l.borough);
      const x0 = leftX + colW + 2, x1 = rightX - 2, mx = (x0 + x1) / 2;
      const path = `M${x0},${l.y0} C${mx},${l.y0} ${mx},${r.y0} ${x1},${r.y0} ` +
        `L${x1},${r.y1} C${mx},${r.y1} ${mx},${l.y1} ${x0},${l.y1} Z`;
      const isHero = l.borough === "Manhattan" || l.borough === "Queens";
      return { borough: l.borough, color: l.color, path, baseOpacity: isHero ? 0.34 : 0.14 };
    }) : [];

    gRibbons.selectAll("path.ribbon").data(ribbonData, d => d.borough).join(
      enter => enter.append("path").attr("class", "ribbon")
        .attr("data-boro", d => d.borough)
        .attr("fill", d => d.color).attr("stroke", d => d.color)
        .attr("stroke-width", 0.6).attr("stroke-opacity", 0.5)
        .attr("d", d => d.path).attr("opacity", 0),
      update => update,
      exit => exit.transition(t).attr("opacity", 0).remove()
    )
      .attr("data-base-opacity", d => d.baseOpacity)
      .style("cursor", "pointer")
      .on("pointerenter", (e, d) => { hoverBoro = d.borough; applyHighlight(); showTip(e, d.borough); })
      .on("pointermove", (e, d) => showTip(e, d.borough))
      .on("pointerleave", () => { hoverBoro = null; applyHighlight(); tip.hide(); })
      .transition(t).attr("d", d => d.path).attr("opacity", d => d.baseOpacity);

    const heads = showVol
      ? [
          { id: "h-l", x: leftX + colW / 2, text: "BUILDINGS (100 WINDOWS)" },
          { id: "h-r", x: rightX + colW / 2, text: "VOLUME (100 WINDOWS)" },
        ]
      : [{ id: "h-l", x: leftX + colW / 2, text: "2026 · 100 WINDOWS = 100% OF BUILDINGS" }];

    gHeads.selectAll("text").data(heads, d => d.id).join(
      enter => enter.append("text").attr("class", "lab").attr("text-anchor", "middle").attr("y", topPad - 18).attr("x", d => d.x).attr("opacity", 0),
      update => update,
      exit => exit.transition(t).attr("opacity", 0).remove()
    ).text(d => d.text).transition(t).attr("x", d => d.x).attr("y", topPad - 18).attr("opacity", 1);

    const footText = showVol
      ? "Each tower = 20 floors × 5 windows (1 window = 1%) · Hover any borough to isolate its rank shift"
      : "1 continuous tower = 20 floors × 5 windows = 100% (1 window ≈ 8,686 buildings)";
    gFoot.selectAll("text").data([footText]).join("text")
      .attr("x", W / 2).attr("y", H - 8).attr("text-anchor", "middle")
      .style("font-size", "10.5px").style("fill", "var(--ink-3)").text(d => d);
  }

  draw(0, false);
  new ResizeObserver(() => draw(0, false)).observe(el);

  return {
    step(s, opts = {}) {
      state = s;
      hoverBoro = null;
      draw(650, Boolean(opts.fromBar));
    },
    tableHtml() {
      const sorted = [...full].sort((a, b) => a.rankVol - b.rankVol);
      return `<table>
        <thead><tr><th>Borough</th><th class="n">Buildings</th><th class="n">Share</th><th class="n">Count rank</th><th class="n">Volume (cu ft)</th><th class="n">Share</th><th class="n">Vol. rank</th><th class="n">Avg cu ft / bldg</th></tr></thead>
        <tbody>${sorted.map(d => `<tr>
          <td>${d.borough}</td>
          <td class="n">${fmt(d.count)}</td>
          <td class="n">${pct(d.countShare)}</td>
          <td class="n">#${d.rankCount}</td>
          <td class="n">${volB(d.volume)}</td>
          <td class="n">${pct(d.volShare)}</td>
          <td class="n">#${d.rankVol}</td>
          <td class="n">${fmt(d.avgVol)}</td>
        </tr>`).join("")}</tbody></table>`;
    },
  };
}
