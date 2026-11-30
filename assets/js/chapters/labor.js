// Plate 04 · Social: Who raised them — Modern workforce roles, continuous wage-scale disparity,
// and 1907–2025 real (2026$) historical building-trade wages on a true linear time axis.
// Beat 1 ("roles"): 5×20 100-window skyscraper façade in high-contrast stepped neutral stones.
// Beat 2 ("wages"): Beat 1's exact tower glides left, cross-fades into a continuous cyanotype wage
// scale ($61k–$158k), and unfolds the Payroll tower + ribbons smoothly out of its right edge.
// Beat 3 ("history"): Real 2026$/hr trade wages (1907–2025) on a proportional linear year scale,
// aligned above uniform 10-year decade standing-building bars (1900s–2020s).
import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";

const fmt = d3.format(",.0f");
const pct = d3.format(".1%");
const moneyK = v => `$${Math.round(v / 1000)}k`;

const COLS = 5;
const ROWS = 20;

// High-contrast neutral architectural stone cycle for Slide 5 (guarantees strong adjacent contrast!)
const NEUTRAL_CYCLE = ["#2B2926", "#9E968B", "#524D47", "#C2BAAF"];

const ENR_COLOR = "#C85A32";   // Burnt orange: All building costs (ENR CCI)
const MAT_COLOR = "#8A7E72";   // Warm grey: Material costs (BLS PPI)
const LABOR_COLOR = "#3E5F7A"; // Solid blue: Construction labor (All trades)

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

export function labor(el, D, tip) {
  if (!D) {
    el.innerHTML = `<div class="wf">Plate 04 · Run <code>python3 scripts/build_labor.py</code> to generate data/labor.json</div>`;
    return { step() {}, tableHtml: () => "" };
  }

  const byEmp = allocate100(D.roles, "empShare");
  const byPay = allocate100(D.roles, "payShare");

  // Wage-anchored darker cyanotype scale ($61k -> $80k -> $102k -> $130k -> $158k)
  // Gives strong contrast on --paper-2 even at the lowest wage and separates the dense $61k-$102k trades.
  const minWage = d3.min(D.roles, r => r.medianAnnual);
  const maxWage = d3.max(D.roles, r => r.medianAnnual);
  const wageColor = d3.scaleLinear()
    .domain([minWage, 80000, 102000, 130000, maxWage])
    .range(["#8FA9BD", "#6385A0", "#3D5E79", "#233E57", "#112233"])
    .clamp(true);

  const svg = d3.select(el).append("svg").attr("role", "img")
    .attr("aria-label", "NYC metro construction roles, continuous wage disparity, and 1907–2025 real building-trade wages.");
  const gModern = svg.append("g").attr("class", "modern-view");
  const gRibbons = gModern.append("g");
  const gLeft = gModern.append("g");
  const gRight = gModern.append("g");
  const gMHeads = gModern.append("g");

  const gHist = svg.append("g").attr("class", "hist-view").attr("display", "none").attr("opacity", 0);

  let state = "roles";
  let prevState = "roles";
  let hoverRole = null;
  let lastW = 0, lastH = 0;

  function applyRoleHighlight() {
    gModern.selectAll("[data-role]").transition("hl").duration(130)
      .attr("opacity", function () {
        if (!hoverRole) return this.dataset.baseOpacity || 1;
        return this.dataset.role === hoverRole ? 1 : 0.14;
      });
  }

  function showRoleTip(e, roleName) {
    const r = D.roles.find(x => x.role === roleName);
    const diffPts = (r.payShare - r.empShare) * 100;
    const diffStr = `${diffPts >= 0 ? "+" : ""}${diffPts.toFixed(1)} pts vs. workers`;
    if (state === "roles") {
      const members = r.members.length > 1
        ? `<br><span class="tip-sub">Includes: ${r.members.map(m => m.title.split(",")[0]).join(", ")}</span>`
        : "";
      tip.show(e, `<b>${r.role}</b><br>` +
        `Workers: <b>${pct(r.empShare)}</b> (<span class="num">${fmt(r.emp)}</span>)<br>` +
        `Median wage: <span class="num"><b>$${fmt(r.medianAnnual)}/yr</b></span> ($${r.medianHourly.toFixed(2)}/hr)` +
        members);
      return;
    }
    tip.show(e, `<b>${r.role}</b><br>` +
      `Workers: <b>${pct(r.empShare)}</b> (<span class="num">${fmt(r.emp)}</span>)<br>` +
      `Wage portion: <b>${pct(r.payShare)}</b> (${diffStr})<br>` +
      `Median wage: <span class="num"><b>$${fmt(r.medianAnnual)}/yr</b></span>`);
  }

  function computeSpans(list, yTop, H) {
    return list.map(d => ({
      ...d,
      y0: yTop + (d.start / 100) * H,
      y1: yTop + (d.end / 100) * H,
      h: (d.units / 100) * H,
    }));
  }

  function drawModernFacade(container, spans, x, colW, yTop, colH, mode, showWageColor, t, emergeFromX = null) {
    const pad = 4;
    const innerX = x + pad;
    const innerY = yTop + pad;
    const innerW = colW - pad * 2;
    const innerH = colH - pad * 2;
    const stepX = innerW / COLS;
    const stepY = innerH / ROWS;
    const gap = 2.0;
    const winW = Math.max(2, stepX - gap);
    const winH = Math.max(2, stepY - gap);
    const initX = emergeFromX ?? x;

    const roleFill = (d, si) => (showWageColor ? wageColor(d.medianAnnual) : NEUTRAL_CYCLE[si % NEUTRAL_CYCLE.length]);

    const frame = container.selectAll("rect.facade-frame").data([0]).join(
      enter => enter.append("rect").attr("class", "facade-frame")
        .attr("x", initX).attr("y", yTop).attr("width", colW).attr("height", colH)
    );
    if (emergeFromX != null) frame.attr("x", initX).attr("y", yTop).attr("width", colW).attr("height", colH);
    frame.attr("fill", "var(--paper-2)").attr("stroke", "var(--ink)").attr("stroke-width", 1)
      .transition(t).attr("x", x).attr("y", yTop).attr("width", colW).attr("height", colH);

    const cornice = container.selectAll("line.cornice").data([0]).join(
      enter => enter.append("line").attr("class", "cornice")
        .attr("x1", initX - 4).attr("x2", initX + colW + 4).attr("y1", yTop).attr("y2", yTop)
    );
    if (emergeFromX != null) cornice.attr("x1", initX - 4).attr("x2", initX + colW + 4).attr("y1", yTop).attr("y2", yTop);
    cornice.attr("stroke", "var(--ink)").attr("stroke-width", 2)
      .transition(t).attr("x1", x - 4).attr("x2", x + colW + 4).attr("y1", yTop).attr("y2", yTop);

    const plinth = container.selectAll("line.plinth").data([0]).join(
      enter => enter.append("line").attr("class", "plinth")
        .attr("x1", initX - 6).attr("x2", initX + colW + 6).attr("y1", yTop + colH).attr("y2", yTop + colH)
    );
    if (emergeFromX != null) plinth.attr("x1", initX - 6).attr("x2", initX + colW + 6).attr("y1", yTop + colH).attr("y2", yTop + colH);
    plinth.attr("stroke", "var(--ink)").attr("stroke-width", 1.6)
      .transition(t).attr("x1", x - 6).attr("x2", x + colW + 6).attr("y1", yTop + colH).attr("y2", yTop + colH);

    const windows = [];
    spans.forEach((d, si) => {
      const fill = roleFill(d, si);
      for (let i = d.start; i < d.end; i++) {
        windows.push({ idx: i, r: Math.floor(i / COLS), c: i % COLS, role: d.role, fill });
      }
    });

    const winSel = container.selectAll("rect.win").data(windows, w => w.idx).join(
      enter => enter.append("rect").attr("class", "win")
        .attr("x", w => initX + pad + w.c * stepX + gap / 2)
        .attr("y", w => innerY + w.r * stepY + gap / 2)
        .attr("width", winW).attr("height", winH)
        .attr("fill", w => w.fill).attr("opacity", emergeFromX != null ? 0.25 : 0.96)
    );
    if (emergeFromX != null) {
      winSel.attr("x", w => initX + pad + w.c * stepX + gap / 2).attr("y", w => innerY + w.r * stepY + gap / 2);
    }
    winSel
      .attr("data-role", w => w.role)
      .attr("data-base-opacity", "0.96")
      .attr("rx", 0.5)
      .style("cursor", "pointer")
      .on("pointerenter", (e, w) => { hoverRole = w.role; applyRoleHighlight(); showRoleTip(e, w.role); })
      .on("pointermove", (e, w) => showRoleTip(e, w.role))
      .on("pointerleave", () => { hoverRole = null; applyRoleHighlight(); tip.hide(); })
      .transition(t)
      .attr("fill", w => w.fill)
      .attr("x", w => innerX + w.c * stepX + gap / 2)
      .attr("y", w => innerY + w.r * stepY + gap / 2)
      .attr("width", winW).attr("height", winH)
      .attr("opacity", 0.96);

    // Crisp two-pass stepped architectural cut-lines (paper halo + dark ink line)
    const cuts = spans.slice(0, -1).map(d => ({
      id: d.role,
      initPath: steppedBoundaryPath(d.end, initX + pad, innerY, stepX, stepY, innerW),
      path: steppedBoundaryPath(d.end, innerX, innerY, stepX, stepY, innerW),
    }));
    const cutHalo = container.selectAll("path.seg-cut-halo").data(cuts, d => d.id).join(
      enter => enter.append("path").attr("class", "seg-cut-halo").attr("d", d => d.initPath)
    );
    if (emergeFromX != null) cutHalo.attr("d", d => d.initPath);
    cutHalo.attr("fill", "none").attr("stroke", "var(--paper)").attr("stroke-width", 3.4)
      .attr("stroke-linejoin", "miter").attr("pointer-events", "none")
      .transition(t).attr("d", d => d.path);

    const cutInk = container.selectAll("path.seg-cut").data(cuts, d => d.id).join(
      enter => enter.append("path").attr("class", "seg-cut").attr("d", d => d.initPath)
    );
    if (emergeFromX != null) cutInk.attr("d", d => d.initPath);
    cutInk.attr("fill", "none").attr("stroke", "var(--ink)").attr("stroke-width", 1.15)
      .attr("stroke-linejoin", "miter").attr("stroke-opacity", 0.78).attr("pointer-events", "none")
      .transition(t).attr("d", d => d.path);

    // Quarter elevation ruler + wage-order cue on Beat 1 left side only
    const qTicks = mode === "single" ? [0, 25, 50, 75, 100] : [];
    container.selectAll("text.qtl").data(qTicks, q => q).join(
      enter => enter.append("text").attr("class", "qtl").attr("text-anchor", "end")
        .attr("x", x - 9).attr("y", q => innerY + (q / 100) * innerH + 3).attr("opacity", 0),
      update => update,
      exit => exit.transition(t).attr("opacity", 0).remove()
    )
      .style("font-size", "9.5px").style("fill", "var(--ink-3)")
      .text(q => `${q}%`)
      .transition(t).attr("x", x - 9).attr("y", q => innerY + (q / 100) * innerH + 3).attr("opacity", 1);

    // Subtle vertical "ORDERED BY MEDIAN WAGE ↓" cue on Beat 1 left side so order connects into Beat 2
    const orderCue = mode === "single" ? [0] : [];
    const cueX = Math.max(16, x - 48);
    container.selectAll("text.wage-order-cue").data(orderCue).join(
      enter => enter.append("text").attr("class", "wage-order-cue lab")
        .attr("transform", `translate(${cueX}, ${innerY + innerH / 2}) rotate(-90)`)
        .attr("text-anchor", "middle").attr("opacity", 0),
      update => update,
      exit => exit.transition(t).attr("opacity", 0).remove()
    )
      .style("font-size", "9.5px").style("fill", "var(--ink-3)")
      .text("LOWER WAGE ←  ·  → HIGHER WAGE")
      .transition(t)
      .attr("transform", `translate(${cueX}, ${innerY + innerH / 2}) rotate(-90)`)
      .attr("opacity", 0.9);

    // Direct labels with vertical anti-overlap dodge
    const isLeft = mode === "left";
    const anchor = isLeft ? "end" : "start";
    const lx = isLeft ? x - 12 : x + colW + 12;
    const tickX1 = isLeft ? x - 8 : x + colW + 2;
    const tickX2 = isLeft ? x - 2 : x + colW + 8;

    const placed = spans.map((d, si) => ({ ...d, si, ly: (d.y0 + d.y1) / 2 }));
    const minGap = 22;
    for (let i = 1; i < placed.length; i++) {
      if (placed[i].ly - placed[i - 1].ly < minGap) placed[i].ly = placed[i - 1].ly + minGap;
    }
    // Pull stack gently upward if bottom label pushed past plinth
    const maxY = yTop + colH - 4;
    if (placed.length && placed.at(-1).ly > maxY) {
      const overflow = placed.at(-1).ly - maxY;
      placed.forEach(p => { p.ly -= overflow; });
      for (let i = 1; i < placed.length; i++) {
        if (placed[i].ly - placed[i - 1].ly < minGap) placed[i].ly = placed[i - 1].ly + minGap;
      }
    }

    const labs = container.selectAll("g.rlab").data(placed, d => d.role).join(
      enter => {
        const s = enter.append("g").attr("class", "rlab")
          .attr("data-role", d => d.role).attr("data-base-opacity", "1").attr("opacity", 0);
        s.append("line").attr("class", "r-tick")
          .attr("x1", tickX1).attr("x2", tickX2)
          .attr("y1", d => d.ly).attr("y2", d => (d.y0 + d.y1) / 2);
        s.append("text").attr("class", "r-main").attr("x", lx).attr("y", d => d.ly - 1);
        s.append("text").attr("class", "r-sub").attr("x", lx).attr("y", d => d.ly + 10);
        return s;
      }
    );

    labs.attr("data-base-opacity", "1").style("cursor", "pointer")
      .on("pointerenter", (e, d) => { hoverRole = d.role; applyRoleHighlight(); showRoleTip(e, d.role); })
      .on("pointermove", (e, d) => showRoleTip(e, d.role))
      .on("pointerleave", () => { hoverRole = null; applyRoleHighlight(); tip.hide(); })
      .transition(t).attr("opacity", 1);

    labs.each(function (d) {
      const s = d3.select(this);
      const midY = (d.y0 + d.y1) / 2;
      const col = roleFill(d, d.si);
      const shortRole = d.role
        .replace("Concrete, Roofers, Glaziers & Finishers", "Concrete, Roof & Finish")
        .replace("Iron, Masonry, Cranes & Elevators", "Iron, Masonry & Cranes")
        .replace("Plumbers, Pipefitters & Sheet Metal", "Plumbers & Sheet Metal");
      const diffPts = (d.payShare - d.empShare) * 100;
      const mainText = mode === "right"
        ? `${pct(d.payShare)} · ${moneyK(d.medianAnnual)}/yr`
        : `${shortRole} · ${pct(d.empShare)}`;
      const subText = mode === "right"
        ? `${diffPts >= 0 ? "+" : ""}${diffPts.toFixed(1)} pts vs. workers`
        : mode === "single"
        ? `${fmt(d.emp)} workers · ${moneyK(d.medianAnnual)}/yr`
        : `${fmt(d.emp)} workers`;

      s.select("line.r-tick")
        .attr("stroke", col).attr("stroke-width", 1.3)
        .transition(t)
        .attr("x1", tickX1).attr("x2", tickX2)
        .attr("y1", d.ly).attr("y2", midY);

      s.select("text.r-main")
        .attr("text-anchor", anchor)
        .style("font-family", "var(--font-display)")
        .style("font-size", "11px")
        .style("font-weight", d.role === "Construction Managers" || d.role === "Construction Laborers" ? "600" : "500")
        .style("fill", "var(--ink)")
        .text(mainText)
        .transition(t).attr("x", lx).attr("y", d.ly - 1);

      s.select("text.r-sub")
        .attr("text-anchor", anchor)
        .style("font-family", "var(--font-figure)")
        .style("font-size", "9.5px")
        .style("fill", "var(--ink-3)")
        .text(subText)
        .transition(t).attr("x", lx).attr("y", d.ly + 10);
    });
  }

  // ---- Beat 3: Stacked Small Multiples in Real 2026$ Native Units (Zero arbitrary index base year) ----
  function drawHistory(W, H) {
    gHist.selectAll("*").remove();
    const m = { t: 22, r: 126, b: 22, l: 54 };
    const plotL = m.l;
    const plotR = W - m.r;

    const gap = 28;
    const availH = Math.max(320, H - m.t - m.b - gap * 3);
    const h1 = availH * 0.28; // All building costs (2026$)
    const h2 = availH * 0.28; // Construction labor (2026$/hr)
    const h3 = availH * 0.24; // Material costs (real % of 2025)
    const h4 = availH * 0.20; // Standing buildings per decade

    const y1Top = m.t,              y1Bot = y1Top + h1;
    const y2Top = y1Bot + gap,      y2Bot = y2Top + h2;
    const y3Top = y2Bot + gap,      y3Bot = y3Top + h3;
    const y4Top = y3Bot + gap,      y4Bot = y4Top + h4;

    // Shared true linear calendar-year axis (1900 -> 2027)
    const x = d3.scaleLinear().domain([1900, 2027]).range([plotL, plotR]);
    const decTicks = [1900, 1920, 1940, 1960, 1980, 2000, 2020];

    // Continuous faint 20-year vertical guides across all 4 aligned bands
    gHist.selectAll("line.vx").data(decTicks).join("line").attr("class", "vx")
      .attr("x1", d => x(d)).attr("x2", d => x(d)).attr("y1", y1Top).attr("y2", y4Bot)
      .attr("stroke", "var(--rule)").attr("stroke-width", 0.5).attr("stroke-dasharray", "2 4");

    // Subtle 1970 vertical reference line (aligns the real wage peak across all panels without forcing a crossover)
    const x70 = x(1970);
    gHist.append("line")
      .attr("x1", x70).attr("x2", x70).attr("y1", y1Top - 4).attr("y2", y4Bot)
      .attr("stroke", "var(--ink-3)").attr("stroke-width", 0.75).attr("stroke-dasharray", "3 3")
      .attr("opacity", 0.65);
    gHist.append("text").attr("class", "lab")
      .attr("x", x70 + 4).attr("y", y1Top - 6)
      .style("font-size", "9px").style("fill", "var(--ink-3)")
      .text("1970");

    // Helper to draw horizontal grid, baseline, left axis, and panel eyebrow
    function drawBandFrame(top, bot, yScale, ticks, tickFmt, title, color) {
      gHist.append("g").attr("class", "grid")
        .selectAll("line").data(ticks.filter(v => v > 0)).join("line")
        .attr("x1", plotL).attr("x2", plotR).attr("y1", yScale).attr("y2", yScale);
      gHist.append("line")
        .attr("x1", plotL).attr("x2", plotR).attr("y1", bot).attr("y2", bot)
        .attr("stroke", "var(--ink-3)").attr("stroke-width", 0.65);
      gHist.append("g").attr("transform", `translate(${plotL - 7},0)`)
        .call(d3.axisLeft(yScale).tickValues(ticks).tickSize(0).tickFormat(tickFmt))
        .call(a => a.select(".domain").remove());
      gHist.append("text").attr("class", "lab")
        .attr("x", plotL).attr("y", top - 7)
        .style("fill", color).style("font-weight", "600")
        .text(title);
    }

    // ---- BAND 1: All Building Costs (ENR CCI in real 2026$) ----
    const enr = D.enrCost || [];
    const y1 = d3.scaleLinear().domain([0, 16000]).range([y1Bot, y1Top]);
    drawBandFrame(y1Top, y1Bot, y1, [0, 5000, 10000, 15000], v => v ? `$${v / 1000}k` : "$0",
      `ALL BUILDING COSTS (${D.cpiAnchorYear}$ · ENR BASKET)`, ENR_COLOR);

    if (enr.length) {
      const area1 = d3.area().x(d => x(d.year)).y0(y1Bot).y1(d => y1(d.real2026CCI)).curve(d3.curveMonotoneX);
      const line1 = d3.line().x(d => x(d.year)).y(d => y1(d.real2026CCI)).curve(d3.curveMonotoneX);
      gHist.append("path").datum(enr).attr("fill", ENR_COLOR).attr("fill-opacity", 0.09).attr("d", area1);
      gHist.append("path").datum(enr).attr("fill", "none").attr("stroke", ENR_COLOR).attr("stroke-width", 2.3).attr("d", line1);

      gHist.selectAll("circle.pt-enr").data(enr).join("circle")
        .attr("class", "pt-enr")
        .attr("cx", d => x(d.year)).attr("cy", d => y1(d.real2026CCI))
        .attr("r", 3.6).attr("fill", ENR_COLOR).attr("stroke", "var(--paper)").attr("stroke-width", 1.2)
        .style("cursor", "pointer")
        .on("pointermove", (e, d) => {
          tip.show(e, `<b>All building costs · ${d.year}</b><br>` +
            `Real cost (${D.cpiAnchorYear}$): <b>$${fmt(d.real2026CCI)}</b><br>` +
            `Actual cost (${d.year}): <span class="num">$${fmt(d.nominalCCI)}</span><br>` +
            `<span class="tip-sub">ENR 20-city basket: 200 hrs union labor + steel, cement &amp; lumber</span>`);
        })
        .on("pointerleave", tip.hide);

      const lastE = enr.at(-1);
      const ly1 = Math.max(y1Top + 10, Math.min(y1Bot - 12, y1(lastE.real2026CCI)));
      gHist.append("text").attr("x", plotR + 9).attr("y", ly1)
        .style("font-family", "var(--font-display)").style("font-size", "12px").style("font-weight", "600")
        .style("fill", ENR_COLOR).text(`$${(lastE.real2026CCI / 1000).toFixed(1)}k (${lastE.year})`);
      gHist.append("text").attr("x", plotR + 9).attr("y", ly1 + 13)
        .style("font-family", "var(--font-figure)").style("font-size", "9.5px")
        .style("fill", "var(--ink-3)").text(`${lastE.realMultiple1913.toFixed(1)}× 1913 real`);
    }

    // ---- BAND 2: Construction Labor (All trades, real 2026$/hr) ----
    const laborPts = (D.history || []).map(h => ({
      year: h.year,
      source: h.source,
      ...h.trades["All Construction"],
    }));
    const y2 = d3.scaleLinear().domain([0, 60]).range([y2Bot, y2Top]);
    drawBandFrame(y2Top, y2Bot, y2, [0, 20, 40, 60], v => `$${v}`,
      `CONSTRUCTION LABOR (${D.cpiAnchorYear}$ / HR · ALL TRADES)`, LABOR_COLOR);

    if (laborPts.length) {
      const area2 = d3.area().x(d => x(d.year)).y0(y2Bot).y1(d => y2(d.real2026)).curve(d3.curveMonotoneX);
      const line2 = d3.line().x(d => x(d.year)).y(d => y2(d.real2026)).curve(d3.curveMonotoneX);
      gHist.append("path").datum(laborPts).attr("fill", LABOR_COLOR).attr("fill-opacity", 0.09).attr("d", area2);
      gHist.append("path").datum(laborPts).attr("fill", "none").attr("stroke", LABOR_COLOR).attr("stroke-width", 2.3).attr("d", line2);

      gHist.selectAll("circle.pt-labor").data(laborPts).join("circle")
        .attr("class", "pt-labor")
        .attr("cx", d => x(d.year)).attr("cy", d => y2(d.real2026))
        .attr("r", 3.6).attr("fill", LABOR_COLOR).attr("stroke", "var(--paper)").attr("stroke-width", 1.2)
        .style("cursor", "pointer")
        .on("pointermove", (e, d) => {
          tip.show(e, `<b>Construction labor · ${d.year}</b><br>` +
            `Real wage (${D.cpiAnchorYear}$): <b>$${d.real2026.toFixed(2)}/hr</b><br>` +
            `Actual wage (${d.year}): <span class="num">$${d.nominal.toFixed(2)}/hr</span><br>` +
            `<span class="tip-sub">All construction trades (SOC 47-0000: electricians, carpenters, plumbers, masons, laborers, supervisors)</span>`);
        })
        .on("pointerleave", tip.hide);

      // Direct peak callout at 1970
      const peakL = laborPts.find(d => d.year === 1970);
      if (peakL) {
        gHist.append("text").attr("x", x(1970) + 7).attr("y", y2(peakL.real2026) - 5)
          .style("font-family", "var(--font-figure)").style("font-size", "9.5px").style("fill", LABOR_COLOR)
          .text(`$${peakL.real2026.toFixed(0)}/hr peak`);
      }

      const lastL = laborPts.at(-1);
      const ly2 = Math.max(y2Top + 10, Math.min(y2Bot - 12, y2(lastL.real2026)));
      gHist.append("text").attr("x", plotR + 9).attr("y", ly2)
        .style("font-family", "var(--font-display)").style("font-size", "12px").style("font-weight", "600")
        .style("fill", LABOR_COLOR).text(`$${lastL.real2026.toFixed(0)}/hr (${lastL.year})`);
      gHist.append("text").attr("x", plotR + 9).attr("y", ly2 + 13)
        .style("font-family", "var(--font-figure)").style("font-size", "9.5px")
        .style("fill", "var(--ink-3)").text("−29% from 1970");
    }

    // ---- BAND 3: Material Costs (BLS PPI, real % of 2025 price) ----
    const matsRaw = D.materialsCost || [];
    const mat25 = matsRaw.at(-1)?.realIndex1970 || 104.4;
    const mats = matsRaw.map(d => ({ ...d, pct2025: (d.realIndex1970 / mat25) * 100 }));
    const y3 = d3.scaleLinear().domain([0, 125]).range([y3Bot, y3Top]);
    drawBandFrame(y3Top, y3Bot, y3, [0, 50, 100], v => `${v}%`,
      "MATERIAL COSTS (REAL % OF 2025 PRICE · BLS PPI)", MAT_COLOR);

    if (mats.length) {
      // Faint 100% (= 2025 real price) horizontal guide
      gHist.append("line")
        .attr("x1", plotL).attr("x2", plotR).attr("y1", y3(100)).attr("y2", y3(100))
        .attr("stroke", MAT_COLOR).attr("stroke-width", 0.7).attr("stroke-dasharray", "2 3").attr("opacity", 0.6);

      const area3 = d3.area().x(d => x(d.year)).y0(y3Bot).y1(d => y3(d.pct2025)).curve(d3.curveMonotoneX);
      const line3 = d3.line().x(d => x(d.year)).y(d => y3(d.pct2025)).curve(d3.curveMonotoneX);
      gHist.append("path").datum(mats).attr("fill", MAT_COLOR).attr("fill-opacity", 0.09).attr("d", area3);
      gHist.append("path").datum(mats).attr("fill", "none").attr("stroke", MAT_COLOR).attr("stroke-width", 2.1).attr("d", line3);

      gHist.selectAll("circle.pt-mat").data(mats).join("circle")
        .attr("class", "pt-mat")
        .attr("cx", d => x(d.year)).attr("cy", d => y3(d.pct2025))
        .attr("r", 3.5).attr("fill", MAT_COLOR).attr("stroke", "var(--paper)").attr("stroke-width", 1.2)
        .style("cursor", "pointer")
        .on("pointermove", (e, d) => {
          tip.show(e, `<b>Material costs · ${d.year}</b><br>` +
            `Real price vs. 2025: <b>${Math.round(d.pct2025)}%</b><br>` +
            `Nominal PPI (${d.year}): <span class="num">${d.nominalPPI.toFixed(1)}</span> (1982 = 100)<br>` +
            `<span class="tip-sub">${d.source}</span>`);
        })
        .on("pointerleave", tip.hide);

      const lastM = mats.at(-1);
      const ly3 = Math.max(y3Top + 10, Math.min(y3Bot - 12, y3(lastM.pct2025)));
      gHist.append("text").attr("x", plotR + 9).attr("y", ly3)
        .style("font-family", "var(--font-display)").style("font-size", "12px").style("font-weight", "600")
        .style("fill", MAT_COLOR).text(`100% (${lastM.year})`);
      gHist.append("text").attr("x", plotR + 9).attr("y", ly3 + 13)
        .style("font-family", "var(--font-figure)").style("font-size", "9.5px")
        .style("fill", "var(--ink-3)").text("79%–107% range");
    }

    // ---- BAND 4: Standing Buildings Built per Decade (1900s -> 2020s) ----
    const decs = D.decades || [];
    const maxS = d3.max(decs, d => d.countShare) || 0.25;
    const y4 = d3.scaleLinear().domain([0, maxS * 1.18]).range([y4Bot, y4Top]);

    gHist.append("text").attr("class", "lab")
      .attr("x", plotL).attr("y", y4Top - 7)
      .text("SHARE OF STANDING BUILDINGS BUILT PER DECADE");
    gHist.append("line")
      .attr("x1", plotL).attr("x2", plotR).attr("y1", y4Bot).attr("y2", y4Bot)
      .attr("stroke", "var(--ink)").attr("stroke-width", 0.7);

    gHist.selectAll("rect.dec-bar").data(decs).join("rect")
      .attr("x", d => x(d.decade) + 1)
      .attr("width", d => Math.max(2, x(Math.min(2027, d.decade + 10)) - x(d.decade) - 2))
      .attr("y", d => y4(d.countShare))
      .attr("height", d => Math.max(1, y4Bot - y4(d.countShare)))
      .attr("fill", d => d.decade >= 1960 ? "var(--modern)" : "var(--historic)")
      .attr("opacity", 0.85)
      .style("cursor", "pointer")
      .on("pointermove", (e, d) => {
        tip.show(e, `<b>Built ${d.decade}–${d.endYear}</b><br>` +
          `Buildings: <b>${pct(d.countShare)}</b> (<span class="num">${fmt(d.count)}</span>)<br>` +
          `Volume: <b>${pct(d.volShare)}</b>`);
      })
      .on("pointerleave", tip.hide);

    gHist.selectAll("text.dec-pct").data(decs.filter(d => d.countShare >= 0.08)).join("text")
      .attr("x", d => x(d.decade + 5))
      .attr("y", d => y4(d.countShare) - 3)
      .attr("text-anchor", "middle")
      .style("font-size", "9px").style("fill", "var(--ink-2)")
      .text(d => `${Math.round(d.countShare * 100)}%`);

    gHist.selectAll("text.x-yr").data(decTicks).join("text")
      .attr("x", d => x(d)).attr("y", y4Bot + 15).attr("text-anchor", "middle")
      .style("font-size", "10px").style("fill", "var(--ink-2)")
      .text(d => d);
  }

  function draw(dur = 0) {
    const W = el.clientWidth, H = el.clientHeight;
    if (!W || !H) return;
    lastW = W; lastH = H;
    svg.attr("width", W).attr("height", H);

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ms = reduced ? 0 : dur;
    const t = svg.transition("layout").duration(ms).ease(d3.easeCubicInOut);
    const isHist = state === "history";
    const isWages = state === "wages";
    const fromRolesToWages = prevState === "roles" && state === "wages" && ms > 0;

    gModern.interrupt("layout");
    gHist.interrupt("layout");

    if (isHist) {
      if (ms === 0) {
        gModern.attr("opacity", 0).attr("display", "none").attr("pointer-events", "none");
      } else {
        gModern.attr("pointer-events", "none").transition(t).attr("opacity", 0)
          .on("end", () => { if (state === "history") gModern.attr("display", "none"); });
      }
      gHist.attr("display", null).attr("pointer-events", null).transition(t).attr("opacity", 1);
      drawHistory(W, H);
    } else {
      if (ms === 0) {
        gHist.attr("opacity", 0).attr("display", "none").attr("pointer-events", "none");
      } else {
        gHist.attr("pointer-events", "none").transition(t).attr("opacity", 0)
          .on("end", () => { if (state !== "history") gHist.attr("display", "none"); });
      }
      gModern.attr("display", null).attr("pointer-events", null).transition(t).attr("opacity", 1);

      const topPad = 44, botPad = 18;
      const colH = Math.max(240, H - topPad - botPad);
      const colW = Math.min(102, Math.max(68, colH * 0.28));
      const leftMargin = Math.min(208, Math.max(196, W * 0.30));
      const rightMargin = Math.min(156, Math.max(134, W * 0.21));
      const leftX = isWages ? Math.max(leftMargin, W * 0.35 - colW / 2) : Math.max(66, W * 0.30 - colW / 2);
      const rightX = Math.min(W - colW - rightMargin, Math.max(leftX + colW + 58, W * 0.69 - colW / 2));

      const pad = 4;
      const spansL = computeSpans(byEmp, topPad + pad, colH - pad * 2);
      const spansR = computeSpans(byPay, topPad + pad, colH - pad * 2);

      // Beat 1's exact gLeft tower glides left and cross-fades into the continuous wage scale
      drawModernFacade(gLeft, spansL, leftX, colW, topPad, colH, isWages ? "left" : "single", isWages, t);

      gRight.interrupt("layout");
      if (isWages) {
        gRight.attr("display", null).attr("pointer-events", null);
        drawModernFacade(gRight, spansR, rightX, colW, topPad, colH, "right", true, t, fromRolesToWages ? leftX : null);
        gRight.transition(t).attr("opacity", 1);
      } else if (ms === 0) {
        gRight.attr("opacity", 0).attr("display", "none").attr("pointer-events", "none");
      } else {
        gRight.attr("pointer-events", "none").transition(t).attr("opacity", 0)
          .on("end", () => { if (state !== "wages") gRight.attr("display", "none"); });
      }

      gRibbons.interrupt("layout");
      if (isWages) {
        const ribbons = spansL.map(l => {
          const r = spansR.find(x => x.role === l.role);
          const x0 = leftX + colW + 2, x1 = rightX - 2, mx = (x0 + x1) / 2;
          const collapsed = `M${x0},${l.y0} C${x0},${l.y0} ${x0},${l.y0} ${x0},${l.y0} L${x0},${l.y1} C${x0},${l.y1} ${x0},${l.y1} ${x0},${l.y1} Z`;
          const path = `M${x0},${l.y0} C${mx},${l.y0} ${mx},${r.y0} ${x1},${r.y0} ` +
            `L${x1},${r.y1} C${mx},${r.y1} ${mx},${l.y1} ${x0},${l.y1} Z`;
          const isHero = l.role === "Construction Managers" || l.role === "Construction Laborers";
          return { role: l.role, color: wageColor(l.medianAnnual), collapsed, path, baseOpacity: isHero ? 0.44 : 0.22 };
        });

        gRibbons.attr("display", null).attr("pointer-events", null).attr("opacity", 1);
        gRibbons.selectAll("path.w-rib").interrupt("layout").interrupt("hl");
        gRibbons.selectAll("path.w-rib").data(ribbons, d => d.role).join(
          enter => enter.append("path").attr("class", "w-rib")
            .attr("d", d => d.collapsed).attr("opacity", 0),
          update => update,
          exit => exit.remove()
        )
          .attr("data-role", d => d.role)
          .attr("fill", d => d.color).attr("stroke", "var(--ink)").attr("stroke-width", 0.55).attr("stroke-opacity", 0.45)
          .attr("data-base-opacity", d => d.baseOpacity)
          .style("cursor", "pointer")
          .on("pointerenter", (e, d) => { hoverRole = d.role; applyRoleHighlight(); showRoleTip(e, d.role); })
          .on("pointermove", (e, d) => showRoleTip(e, d.role))
          .on("pointerleave", () => { hoverRole = null; applyRoleHighlight(); tip.hide(); })
          .transition(t).attr("d", d => d.path).attr("opacity", d => d.baseOpacity);
      } else {
        // Immediately strip data-role + hover transitions so hover can NEVER keep exiting ribbons alive
        gRibbons.attr("pointer-events", "none");
        gRibbons.selectAll("path.w-rib")
          .interrupt("layout").interrupt("hl")
          .attr("data-role", null)
          .on("pointerenter", null).on("pointermove", null).on("pointerleave", null);
        if (ms === 0) {
          gRibbons.attr("opacity", 0).attr("display", "none");
          gRibbons.selectAll("path.w-rib").remove();
        } else {
          gRibbons.transition(t).attr("opacity", 0).on("end", () => {
            if (state !== "wages") {
              gRibbons.attr("display", "none");
              gRibbons.selectAll("path.w-rib").remove();
            }
          });
        }
      }

      const heads = isWages
        ? [
            { id: "hl", x: leftX + colW / 2, text: "% OF WORKERS BY ROLE" },
            { id: "hr", x: rightX + colW / 2, text: "WAGE PORTION" },
          ]
        : [{ id: "hl", x: leftX + colW / 2, text: "% OF WORKERS BY ROLE" }];

      gMHeads.selectAll("text").interrupt("layout");
      gMHeads.selectAll("text").data(heads, d => d.id).join(
        enter => enter.append("text").attr("class", "lab").attr("text-anchor", "middle").attr("x", d => d.x).attr("y", topPad - 16).attr("opacity", 0),
        update => update,
        exit => exit.transition(t).attr("opacity", 0).remove()
      ).text(d => d.text).transition(t).attr("x", d => d.x).attr("y", topPad - 16).attr("opacity", 1);
    }
  }

  draw(0);
  new ResizeObserver(() => {
    if (el.clientWidth !== lastW || el.clientHeight !== lastH) draw(0);
  }).observe(el);

  return {
    step(s) {
      const same = s === state;
      prevState = state;
      state = s;
      hoverRole = null;
      gModern.selectAll("[data-role]").interrupt("hl").attr("opacity", function () { return this.dataset.baseOpacity || 1; });
      draw(same ? 0 : 650);
    },
    tableHtml() {
      return `<table>
        <thead><tr><th>Role group (BLS OEWS May ${D.oewsYear}, MSA 35620)</th><th class="n">Workers</th><th class="n">Workforce %</th><th class="n">Median annual</th><th class="n">Payroll %</th></tr></thead>
        <tbody>${D.roles.map(r => `<tr>
          <td>${r.role}</td>
          <td class="n">${fmt(r.emp)}</td>
          <td class="n">${pct(r.empShare)}</td>
          <td class="n">$${fmt(r.medianAnnual)}</td>
          <td class="n">${pct(r.payShare)}</td>
        </tr>`).join("")}</tbody></table>`;
    },
  };
}
