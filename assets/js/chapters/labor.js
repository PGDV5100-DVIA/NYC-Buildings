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

const TRADE_STYLE = {
  Electricians:       { color: "#1C3144", dash: null },
  Carpenters:         { color: "#3E5F7A", dash: null },
  "All Construction": { color: "#8A7E72", dash: "4 3" },
  Laborers:           { color: "#6E90A8", dash: null },
};
const ENR_COLOR = "#C85A32"; // Contrasting burnt orange reserved for Real Building Cost (ENR CCI)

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

  // Continuous D3 colour scale mapped directly to exact median annual wages ($61k -> $158k)
  const minWage = d3.min(D.roles, r => r.medianAnnual);
  const maxWage = d3.max(D.roles, r => r.medianAnnual);
  const wageColor = d3.scaleSequential()
    .domain([minWage, maxWage])
    .interpolator(d3.interpolateRgbBasis(["#DCE4EA", "#84A0B4", "#3E5F7A", "#1C3144"]));

  const svg = d3.select(el).append("svg").attr("role", "img")
    .attr("aria-label", "NYC metro construction roles, continuous wage disparity, and 1907–2025 real building-trade wages.");
  const gModern = svg.append("g").attr("class", "modern-view");
  const gRibbons = gModern.append("g");
  const gLeft = gModern.append("g");
  const gRight = gModern.append("g");
  const gMHeads = gModern.append("g");

  const gHist = svg.append("g").attr("class", "hist-view").attr("display", "none").attr("opacity", 0);
  const gFoot = svg.append("g");

  let state = "roles";
  let prevState = "roles";
  let hoverRole = null;

  function applyRoleHighlight() {
    gModern.selectAll("[data-role]").transition().duration(130)
      .attr("opacity", function () {
        if (!hoverRole) return this.dataset.baseOpacity || 1;
        return this.dataset.role === hoverRole ? 1 : 0.14;
      });
  }

  function showRoleTip(e, roleName) {
    const r = D.roles.find(x => x.role === roleName);
    const diffPts = (r.payShare - r.empShare) * 100;
    const diffStr = `${diffPts >= 0 ? "+" : ""}${diffPts.toFixed(1)} pp vs. headcount`;
    const sub = r.members.slice(0, 3).map(m => `${m.title.split(",")[0]} ($${Math.round(m.medianAnnual / 1000)}k)`).join("<br>");
    tip.show(e, `<b>${r.role}</b> (${r.phase})<br>` +
      `Workers (BLS OEWS ${D.oewsYear}): <span class="num">${fmt(r.emp)}</span> (<b>${pct(r.empShare)}</b>)<br>` +
      `Median wage: <span class="num"><b>$${fmt(r.medianAnnual)}/yr</b></span> ($${r.medianHourly.toFixed(2)}/hr)<br>` +
      `Payroll share: <span class="num"><b>${pct(r.payShare)}</b></span> (${diffStr})<br>` +
      `<span style="color:var(--ink-3);font-size:11px">${sub}</span>`);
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

    const roleFill = (d, si) => (showWageColor ? wageColor(d.medianAnnual) : NEUTRAL_CYCLE[si % NEUTRAL_CYCLE.length]);

    const frame = container.selectAll("rect.facade-frame").data([0]).join(
      enter => enter.append("rect").attr("class", "facade-frame")
        .attr("x", emergeFromX ?? x).attr("y", yTop).attr("width", colW).attr("height", colH)
    );
    frame.attr("fill", "var(--paper-2)").attr("stroke", "var(--ink)").attr("stroke-width", 1)
      .transition(t).attr("x", x).attr("y", yTop).attr("width", colW).attr("height", colH);

    container.selectAll("line.cornice").data([0]).join(
      enter => enter.append("line").attr("class", "cornice")
        .attr("x1", (emergeFromX ?? x) - 4).attr("x2", (emergeFromX ?? x) + colW + 4).attr("y1", yTop).attr("y2", yTop)
    )
      .attr("stroke", "var(--ink)").attr("stroke-width", 2)
      .transition(t).attr("x1", x - 4).attr("x2", x + colW + 4).attr("y1", yTop).attr("y2", yTop);

    container.selectAll("line.plinth").data([0]).join(
      enter => enter.append("line").attr("class", "plinth")
        .attr("x1", (emergeFromX ?? x) - 6).attr("x2", (emergeFromX ?? x) + colW + 6).attr("y1", yTop + colH).attr("y2", yTop + colH)
    )
      .attr("stroke", "var(--ink)").attr("stroke-width", 1.6)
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
        .attr("x", w => (emergeFromX ?? x) + pad + w.c * stepX + gap / 2)
        .attr("y", w => innerY + w.r * stepY + gap / 2)
        .attr("width", winW).attr("height", winH)
        .attr("fill", w => w.fill).attr("opacity", emergeFromX != null ? 0.2 : 0.96)
    );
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

    const cuts = spans.slice(0, -1).map(d => ({
      id: d.role,
      path: steppedBoundaryPath(d.end, innerX, innerY, stepX, stepY, innerW),
    }));
    container.selectAll("path.seg-cut").data(cuts, d => d.id).join("path")
      .attr("class", "seg-cut")
      .attr("fill", "none").attr("stroke", "var(--paper)").attr("stroke-width", 2.2)
      .attr("pointer-events", "none")
      .transition(t).attr("d", d => d.path);

    // Quarter elevation ruler on Beat 1 left side
    const qTicks = [0, 25, 50, 75, 100];
    container.selectAll("text.qtl").data(mode === "single" ? qTicks : []).join(
      enter => enter.append("text").attr("class", "qtl").attr("text-anchor", "end").attr("opacity", 0),
      update => update,
      exit => exit.transition(t).attr("opacity", 0).remove()
    )
      .style("font-size", "9.5px").style("fill", "var(--ink-3)")
      .text(q => `${q}%`)
      .transition(t).attr("x", x - 9).attr("y", q => innerY + (q / 100) * innerH + 3).attr("opacity", 1);

    // Direct labels with vertical anti-overlap dodge
    const isLeft = mode === "left";
    const anchor = isLeft ? "end" : "start";
    const lx = isLeft ? x - 12 : x + colW + 12;

    const placed = spans.map((d, si) => ({ ...d, si, ly: (d.y0 + d.y1) / 2 }));
    const minGap = 20;
    for (let i = 1; i < placed.length; i++) {
      if (placed[i].ly - placed[i - 1].ly < minGap) placed[i].ly = placed[i - 1].ly + minGap;
    }

    const labs = container.selectAll("g.rlab").data(placed, d => d.role).join(
      enter => {
        const s = enter.append("g").attr("class", "rlab").attr("data-role", d => d.role).attr("opacity", 0);
        s.append("line").attr("class", "r-tick");
        s.append("text").attr("class", "r-main");
        s.append("text").attr("class", "r-sub");
        return s;
      }
    );

    labs.style("cursor", "pointer")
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
      const mainText = mode === "right"
        ? `${pct(d.payShare)} pay · ${moneyK(d.medianAnnual)}/yr`
        : `${shortRole} · ${pct(d.empShare)}`;
      const subText = mode === "right"
        ? `${d.payShare >= d.empShare ? "+" : ""}${((d.payShare - d.empShare) * 100).toFixed(1)} pp`
        : `${fmt(d.emp)} workers`;

      s.select("line.r-tick")
        .attr("stroke", col).attr("stroke-width", 1.3)
        .transition(t)
        .attr("x1", isLeft ? x - 8 : x + colW + 2)
        .attr("x2", isLeft ? x - 2 : x + colW + 8)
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

  // ---- Beat 3: Real Building Cost (ENR CCI) vs. Real Builder Wages (1970 = 100) on a TRUE LINEAR year scale ----
  function drawHistory(W, H) {
    gHist.selectAll("*").remove();
    const m = { t: 44, r: 148, b: 34, l: 54 };
    const histTop = m.t;
    const splitGap = 36;
    const stripH = Math.min(70, Math.max(46, (H - m.t - m.b) * 0.21));
    const chartH = Math.max(155, H - m.t - m.b - stripH - splitGap);
    const chartBot = histTop + chartH;
    const stripTop = chartBot + splitGap;
    const stripBot = stripTop + stripH;

    // True linear year scale (1900 -> 2027) so every gap reflects exact calendar years
    const x = d3.scaleLinear().domain([1900, 2027]).range([m.l, W - m.r]);

    const trades = D.historyTrades;
    const enr = D.enrCost || [];
    const maxIdx = Math.max(
      d3.max(enr, e => e.realIndex1970) || 125,
      d3.max(D.history, h => d3.max(trades, tr => h.trades[tr].realIndex1970)) || 105
    );
    const y = d3.scaleLinear().domain([0, Math.ceil(maxIdx / 10) * 10 + 10]).range([chartBot, histTop]);

    gHist.append("g").attr("class", "grid")
      .selectAll("line").data(y.ticks(5)).join("line")
      .attr("x1", m.l).attr("x2", W - m.r).attr("y1", y).attr("y2", y);

    gHist.append("g").attr("transform", `translate(${m.l - 8},0)`)
      .call(d3.axisLeft(y).ticks(5).tickSize(0).tickFormat(v => v === 100 ? "100" : `${v}`))
      .call(a => a.select(".domain").remove());

    // Vertical Y-axis title
    gHist.append("text").attr("class", "lab")
      .attr("transform", `translate(14, ${(histTop + chartBot) / 2}) rotate(-90)`)
      .attr("text-anchor", "middle")
      .text("REAL INDEX (1970 = 100)");

    // Vertical faint 20-year guide lines spanning both top chart & bottom strip
    const decTicks = [1900, 1920, 1940, 1960, 1980, 2000, 2020];
    gHist.selectAll("line.vx").data(decTicks).join("line").attr("class", "vx")
      .attr("x1", d => x(d)).attr("x2", d => x(d)).attr("y1", histTop).attr("y2", stripBot)
      .attr("stroke", "var(--rule)").attr("stroke-width", 0.5).attr("stroke-dasharray", "2 4");

    // Crisp horizontal 1970 = 100 reference line
    gHist.append("line")
      .attr("x1", m.l).attr("x2", W - m.r).attr("y1", y(100)).attr("y2", y(100))
      .attr("stroke", "var(--ink-3)").attr("stroke-width", 0.9).attr("stroke-dasharray", "2 3");

    // 1970 Divergence vertical marker
    const x70 = x(1970);
    gHist.append("line")
      .attr("x1", x70).attr("x2", x70).attr("y1", histTop - 6).attr("y2", stripBot)
      .attr("stroke", "var(--modern)").attr("stroke-width", 1).attr("stroke-dasharray", "3 3");
    gHist.append("text").attr("class", "lab")
      .attr("x", x70 + 5).attr("y", histTop - 8)
      .style("fill", "var(--modern)")
      .text("1970 PIVOT (= 100)");

    // Subtle shaded post-1970 divergence wedge between rising ENR Building Cost & falling All Construction wages
    const postEnr = enr.filter(e => e.year >= 1970);
    const postWage = D.history.filter(h => h.year >= 1970);
    if (postEnr.length >= 2 && postWage.length >= 2) {
      const wedgePts = postEnr.map(e => {
        const w = postWage.find(h => h.year === e.year) || postWage.at(-1);
        return { year: e.year, top: e.realIndex1970, bot: w.trades["All Construction"].realIndex1970 };
      });
      const area = d3.area()
        .x(d => x(d.year))
        .y0(d => y(d.bot))
        .y1(d => y(d.top))
        .curve(d3.curveMonotoneX);
      gHist.append("path").datum(wedgePts)
        .attr("fill", ENR_COLOR).attr("fill-opacity", 0.11).attr("d", area);

      const midYear = 2002;
      gHist.append("text")
        .attr("x", x(midYear)).attr("y", y(90)).attr("text-anchor", "middle")
        .style("font-family", "var(--font-text)").style("font-style", "italic")
        .style("font-size", "10.5px").style("fill", ENR_COLOR)
        .text("cost–wage divergence");
    }

    // Builder wage lines (real 2026$ indexed to 1970 = 100)
    const wageLine = tr => d3.line().x(h => x(h.year)).y(h => y(h.trades[tr].realIndex1970)).curve(d3.curveMonotoneX);
    const endLabels = [];
    for (const tr of trades) {
      const st = TRADE_STYLE[tr];
      gHist.append("path")
        .datum(D.history)
        .attr("fill", "none")
        .attr("stroke", st.color)
        .attr("stroke-width", tr === "All Construction" ? 1.5 : 1.9)
        .attr("stroke-dasharray", st.dash)
        .attr("d", wageLine(tr));

      gHist.selectAll(`circle.pt-${tr.replace(/\s+/g, "")}`).data(D.history).join("circle")
        .attr("cx", h => x(h.year))
        .attr("cy", h => y(h.trades[tr].realIndex1970))
        .attr("r", 3.1)
        .attr("fill", st.color)
        .attr("stroke", "var(--paper)").attr("stroke-width", 1.1)
        .style("cursor", "pointer")
        .on("pointermove", (e, h) => {
          const v = h.trades[tr];
          const vs70 = v.realIndex1970 - 100;
          const vs70Str = `${vs70 >= 0 ? "+" : ""}${vs70.toFixed(0)}% vs. 1970`;
          tip.show(e, `<b>${tr} · ${h.year}</b><br>` +
            `Real ${D.cpiAnchorYear} wage: <span class="num"><b>$${v.real2026.toFixed(2)}/hr</b></span><br>` +
            `Real index (1970=100): <span class="num"><b>${v.realIndex1970.toFixed(1)}</b></span> (${vs70Str})<br>` +
            `<span style="color:var(--ink-3);font-size:11px">${h.source}</span>`);
        })
        .on("pointerleave", tip.hide);

      const last = D.history.at(-1);
      const lv = last.trades[tr];
      const delta = Math.round(lv.realIndex1970 - 100);
      endLabels.push({
        label: `${tr.replace("All Construction", "All Const.")} ${delta >= 0 ? "+" : ""}${delta}% ($${lv.real2026.toFixed(0)}/h)`,
        y: y(lv.realIndex1970),
        color: st.color,
        bold: false,
      });
    }

    // Bold ENR Real Construction Cost Index line (1913–2024)
    if (enr.length) {
      const enrLine = d3.line().x(d => x(d.year)).y(d => y(d.realIndex1970)).curve(d3.curveMonotoneX);
      gHist.append("path")
        .datum(enr)
        .attr("fill", "none")
        .attr("stroke", ENR_COLOR)
        .attr("stroke-width", 2.7)
        .attr("d", enrLine);

      gHist.selectAll("circle.pt-enr").data(enr).join("circle")
        .attr("cx", d => x(d.year))
        .attr("cy", d => y(d.realIndex1970))
        .attr("r", 4)
        .attr("fill", ENR_COLOR)
        .attr("stroke", "var(--paper)").attr("stroke-width", 1.3)
        .style("cursor", "pointer")
        .on("pointermove", (e, d) => {
          const vs70 = d.realIndex1970 - 100;
          tip.show(e, `<b>Building Erection Cost · ${d.year}</b><br>` +
            `Real index (1970=100): <span class="num"><b>${d.realIndex1970.toFixed(1)}</b></span> (${vs70 >= 0 ? "+" : ""}${vs70.toFixed(0)}% vs. 1970)<br>` +
            `Real cost vs. 1913: <span class="num"><b>${d.realMultiple1913.toFixed(2)}×</b></span> (nominal ENR CCI: ${fmt(d.nominalCCI)})<br>` +
            `<span style="color:var(--ink-3);font-size:11px">Engineering News-Record Construction Cost Index (labor + steel + cement + lumber), CPI-U adjusted</span>`);
        })
        .on("pointerleave", tip.hide);

      const lastE = enr.at(-1);
      endLabels.push({
        label: `Building cost +${Math.round(lastE.realIndex1970 - 100)}% (4.3× 1913)`,
        y: y(lastE.realIndex1970),
        color: ENR_COLOR,
        bold: true,
      });
    }

    // Collision-free right-hand direct line labels
    endLabels.sort((a, b) => a.y - b.y);
    for (let i = 1; i < endLabels.length; i++) {
      if (endLabels[i].y - endLabels[i - 1].y < 14) endLabels[i].y = endLabels[i - 1].y + 14;
    }
    for (const l of endLabels) {
      gHist.append("text")
        .attr("x", W - m.r + 8).attr("y", l.y + 3.5)
        .style("font-family", "var(--font-display)")
        .style("font-size", l.bold ? "11.5px" : "10.5px")
        .style("font-weight", l.bold ? "600" : "500")
        .style("fill", l.color)
        .text(l.label);
    }

    gHist.append("text").attr("class", "lab")
      .attr("x", m.l).attr("y", histTop - 22)
      .text(`REAL BUILDING COST (ENR CCI) VS. REAL BUILDER WAGES (${D.cpiAnchorYear}$, 1970 = 100)`);

    // ---- Uniform 10-year decade standing-building bars (1900s -> 2020s) on the exact same linear scale ----
    const decs = D.decades || [];
    const maxS = d3.max(decs, d => d.countShare) || 0.25;
    const yS = d3.scaleLinear().domain([0, maxS * 1.18]).range([stripBot, stripTop]);

    gHist.append("text").attr("class", "lab")
      .attr("x", m.l).attr("y", stripTop - 8)
      .text("SHARE OF NYC'S 868,596 STANDING BUILDINGS BUILT PER DECADE (1900s–2020s)");
    gHist.append("line")
      .attr("x1", m.l).attr("x2", W - m.r).attr("y1", stripBot).attr("y2", stripBot)
      .attr("stroke", "var(--ink)").attr("stroke-width", 0.7);

    gHist.selectAll("rect.dec-bar").data(decs).join("rect")
      .attr("x", d => x(d.decade) + 1)
      .attr("width", d => Math.max(2, x(Math.min(2027, d.decade + 10)) - x(d.decade) - 2))
      .attr("y", d => yS(d.countShare))
      .attr("height", d => Math.max(1, stripBot - yS(d.countShare)))
      .attr("fill", d => d.decade >= 1960 ? "var(--modern)" : "var(--historic)")
      .attr("opacity", 0.85)
      .style("cursor", "pointer")
      .on("pointermove", (e, d) => {
        tip.show(e, `<b>Buildings built ${d.decade}–${d.endYear}</b><br>` +
          `Standing today: <span class="num"><b>${fmt(d.count)}</b></span> (<b>${pct(d.countShare)}</b> of NYC)<br>` +
          `Volume share: <span class="num">${pct(d.volShare)}</span>`);
      })
      .on("pointerleave", tip.hide);

    gHist.selectAll("text.dec-pct").data(decs.filter(d => d.countShare >= 0.08)).join("text")
      .attr("x", d => x(d.decade + 5))
      .attr("y", d => yS(d.countShare) - 3)
      .attr("text-anchor", "middle")
      .style("font-size", "9px").style("fill", "var(--ink-2)")
      .text(d => `${Math.round(d.countShare * 100)}%`);

    gHist.selectAll("text.x-yr").data(decTicks).join("text")
      .attr("x", d => x(d)).attr("y", stripBot + 15).attr("text-anchor", "middle")
      .style("font-size", "10px").style("fill", "var(--ink-2)")
      .text(d => d);
  }

  function draw(dur = 0) {
    const W = el.clientWidth, H = el.clientHeight;
    if (!W || !H) return;
    svg.attr("width", W).attr("height", H);

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = svg.transition().duration(reduced ? 0 : dur).ease(d3.easeCubicInOut);
    const isHist = state === "history";
    const isWages = state === "wages";
    const fromRolesToWages = prevState === "roles" && state === "wages";

    if (isHist) {
      gModern.transition(t).attr("opacity", 0).on("end", () => { if (state === "history") gModern.attr("display", "none"); });
      gHist.attr("display", null).transition(t).attr("opacity", 1);
      drawHistory(W, H);
    } else {
      gHist.transition(t).attr("opacity", 0).on("end", () => { if (state !== "history") gHist.attr("display", "none"); });
      gModern.attr("display", null).transition(t).attr("opacity", 1);

      const topPad = 44, botPad = 30;
      const colH = Math.max(240, H - topPad - botPad);
      const colW = Math.min(102, Math.max(68, colH * 0.28));
      const leftX = isWages ? Math.max(194, W * 0.35 - colW / 2) : Math.max(54, W * 0.36 - colW / 2);
      const rightX = Math.min(W - colW - 158, Math.max(leftX + colW + 64, W * 0.69 - colW / 2));

      const pad = 4;
      const spansL = computeSpans(byEmp, topPad + pad, colH - pad * 2);
      const spansR = computeSpans(byPay, topPad + pad, colH - pad * 2);

      // Slide 5's exact gLeft tower glides left and smoothly cross-fades into the continuous wage scale
      drawModernFacade(gLeft, spansL, leftX, colW, topPad, colH, isWages ? "left" : "single", isWages, t);
      if (isWages) {
        gRight.attr("display", null).transition(t).attr("opacity", 1);
        // Right Payroll tower emerges directly out of gLeft's position for visual continuity!
        drawModernFacade(gRight, spansR, rightX, colW, topPad, colH, "right", true, t, fromRolesToWages ? leftX : null);
      } else {
        gRight.transition(t).attr("opacity", 0).on("end", () => { if (state !== "wages") gRight.attr("display", "none"); });
      }

      const ribbons = isWages ? spansL.map(l => {
        const r = spansR.find(x => x.role === l.role);
        const x0 = leftX + colW + 2, x1 = rightX - 2, mx = (x0 + x1) / 2;
        const collapsed = `M${x0},${l.y0} C${x0},${l.y0} ${x0},${l.y0} ${x0},${l.y0} L${x0},${l.y1} C${x0},${l.y1} ${x0},${l.y1} ${x0},${l.y1} Z`;
        const path = `M${x0},${l.y0} C${mx},${l.y0} ${mx},${r.y0} ${x1},${r.y0} ` +
          `L${x1},${r.y1} C${mx},${r.y1} ${mx},${l.y1} ${x0},${l.y1} Z`;
        const isHero = l.role === "Construction Managers" || l.role === "Construction Laborers";
        return { role: l.role, color: wageColor(l.medianAnnual), collapsed, path, baseOpacity: isHero ? 0.40 : 0.18 };
      }) : [];

      gRibbons.selectAll("path.w-rib").data(ribbons, d => d.role).join(
        enter => enter.append("path").attr("class", "w-rib").attr("data-role", d => d.role)
          .attr("d", d => d.collapsed).attr("opacity", 0),
        update => update,
        exit => exit.transition(t).attr("opacity", 0).remove()
      )
        .attr("fill", d => d.color).attr("stroke", d => d.color).attr("stroke-width", 0.5).attr("stroke-opacity", 0.5)
        .attr("data-base-opacity", d => d.baseOpacity)
        .style("cursor", "pointer")
        .on("pointerenter", (e, d) => { hoverRole = d.role; applyRoleHighlight(); showRoleTip(e, d.role); })
        .on("pointermove", (e, d) => showRoleTip(e, d.role))
        .on("pointerleave", () => { hoverRole = null; applyRoleHighlight(); tip.hide(); })
        .transition(t).attr("d", d => d.path).attr("opacity", d => d.baseOpacity);

      const heads = isWages
        ? [
            { id: "hl", x: leftX + colW / 2, text: `WORKERS · BLS OEWS ${D.oewsYear}` },
            { id: "hr", x: rightX + colW / 2, text: "PAYROLL (N × MEDIAN)" },
          ]
        : [{ id: "hl", x: leftX + colW / 2, text: `WORKFORCE · 100 WINDOWS = 100% (BLS ${D.oewsYear})` }];

      gMHeads.selectAll("text").data(heads, d => d.id).join(
        enter => enter.append("text").attr("class", "lab").attr("text-anchor", "middle").attr("y", topPad - 16).attr("opacity", 0),
        update => update,
        exit => exit.transition(t).attr("opacity", 0).remove()
      ).text(d => d.text).transition(t).attr("x", d => d.x).attr("y", topPad - 16).attr("opacity", 1);
    }

    const footText = isHist
      ? `Real ${D.cpiAnchorYear}$ indexed to 1970 = 100 · ENR Construction Cost Index (1913–2024) · BLS Building Trades & OEWS ${D.oewsYear}`
      : isWages
      ? `Continuous wage colour scale ($${Math.round(minWage / 1000)}k → $${Math.round(maxWage / 1000)}k) · BLS OEWS May ${D.oewsYear}, MSA 35620`
      : `20 floors × 5 windows = 100% (1 window ≈ ${fmt(D.totalMappedEmp / 100)} workers) · BLS OEWS May ${D.oewsYear}, MSA 35620`;
    gFoot.selectAll("text").data([footText]).join("text")
      .attr("x", W / 2).attr("y", H - 6).attr("text-anchor", "middle")
      .style("font-size", "10px").style("fill", "var(--ink-3)").text(d => d);
  }

  draw(0);
  new ResizeObserver(() => draw(0)).observe(el);

  return {
    step(s) {
      prevState = state;
      state = s;
      hoverRole = null;
      draw(650);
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
