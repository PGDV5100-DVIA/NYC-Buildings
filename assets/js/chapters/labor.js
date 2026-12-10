// Plate 04 · Social: Who raised them — Modern workforce roles and continuous wage-scale disparity.
// Beat 1 ("roles"): 5×20 100-window skyscraper façade in high-contrast stepped neutral stones.
// Beat 2 ("wages"): Beat 1's exact tower glides left, cross-fades into a continuous cyanotype wage
// scale ($61k–$158k), and unfolds the Wage portion tower + ribbons smoothly out of its right edge.
import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";

const fmt = d3.format(",.0f");
const pct = d3.format(".1%");
const moneyK = v => `$${Math.round(v / 1000)}k`;

const COLS = 5;
const ROWS = 20;

// High-contrast neutral architectural stone cycle for Slide 5 (guarantees strong adjacent contrast!)
const NEUTRAL_CYCLE = ["#2B2926", "#9E968B", "#524D47", "#C2BAAF"];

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
    el.innerHTML = `<div class="wf">Plate 04: Run <code>python3 scripts/build_labor.py</code> to generate data/labor.json</div>`;
    return { step() {}, tableHtml: () => "" };
  }

  const byEmp = allocate100(D.roles, "empShare");
  const byPay = allocate100(D.roles, "payShare");

  // 0%-centered diverging scale on Beat 2 based on wage share minus worker share (%):
  // positive (> 0%, earns larger share of wages than workers) -> cyanotype slate blue
  // zero     (0%) -> warm neutral stone
  // negative (< 0%, earns smaller share of wages than workers) -> burnt terracotta-orange
  const diffPct = r => (r.payShare - r.empShare) * 100;
  const fmtShift = v => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(1)}% pts`;
  const shiftColor = d3.scaleLinear()
    .domain([-4.6, -2.3, -0.4, 0, 0.4, 2.3, 4.6])
    .range(["#A83E1B", "#CE6A45", "#E2B29C", "#EAE5DA", "#AEC3D4", "#557997", "#1A3650"])
    .clamp(true);

  const svg = d3.select(el).append("svg").attr("role", "img")
    .attr("aria-label", "NYC metro construction roles and wage-share vs. worker-share disparity.");
  const gModern = svg.append("g").attr("class", "modern-view");
  const gRibbons = gModern.append("g");
  const gLeft = gModern.append("g");
  const gRight = gModern.append("g");
  const gBoundary = gModern.append("g").attr("class", "shift-boundary").attr("pointer-events", "none");
  const gMHeads = gModern.append("g");
  const gFoot = gModern.append("g").attr("class", "col-foot");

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
    const idx = D.roles.findIndex(x => x.role === roleName);
    const r = D.roles[idx];
    const sw = state === "wages" ? shiftColor(diffPct(r)) : NEUTRAL_CYCLE[idx % NEUTRAL_CYCLE.length];
    const diff = diffPct(r);
    const diffStr = `${fmtShift(diff)} vs. workers`;
    const head = `<div class="tip-head"><span class="tip-sw" style="background:${sw}"></span><div class="tip-head-text"><div class="tip-title">${r.role}</div></div></div>`;
    if (state === "roles") {
      const members = r.members.length > 1
        ? `<div class="tip-note">Includes: ${r.members.map(m => m.title.split(",")[0]).join(", ")}</div>`
        : "";
      tip.show(e, head +
        `<div class="tip-rows">` +
          `<div class="tip-row"><span class="tip-k">Workers</span><span class="tip-v">${pct(r.empShare)}<span class="tip-v-sub">${fmt(r.emp)}</span></span></div>` +
          `<div class="tip-row"><span class="tip-k">Median wage</span><span class="tip-v">$${fmt(r.medianAnnual)}/yr<span class="tip-v-sub">$${r.medianHourly.toFixed(2)}/hr</span></span></div>` +
        `</div>` +
        members);
      return;
    }
    tip.show(e, head +
      `<div class="tip-rows">` +
        `<div class="tip-row"><span class="tip-k">Workers</span><span class="tip-v">${pct(r.empShare)}<span class="tip-v-sub">${fmt(r.emp)}</span></span></div>` +
        `<div class="tip-row"><span class="tip-k">Wage share</span><span class="tip-v">${pct(r.payShare)}<span class="tip-v-sub">${diffStr}</span></span></div>` +
        `<div class="tip-row"><span class="tip-k">Median wage</span><span class="tip-v">$${fmt(r.medianAnnual)}/yr</span></div>` +
      `</div>`);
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

    const roleFill = (d, si) => (showWageColor ? shiftColor(diffPct(d)) : NEUTRAL_CYCLE[si % NEUTRAL_CYCLE.length]);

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

    // Crisp two-pass stepped architectural cut-lines (emphasizes 0% crossover boundary between Architects & Electricians on Beat 2)
    const cuts = spans.slice(0, -1).map(d => ({
      id: d.role,
      isSplit: showWageColor && d.role === "Architects & Civil Engineers",
      initPath: steppedBoundaryPath(d.end, initX + pad, innerY, stepX, stepY, innerW),
      path: steppedBoundaryPath(d.end, innerX, innerY, stepX, stepY, innerW),
    }));
    const cutHalo = container.selectAll("path.seg-cut-halo").data(cuts, d => d.id).join(
      enter => enter.append("path").attr("class", "seg-cut-halo").attr("d", d => d.initPath)
    );
    if (emergeFromX != null) cutHalo.attr("d", d => d.initPath);
    cutHalo.attr("fill", "none").attr("stroke", "var(--paper)")
      .attr("stroke-width", d => d.isSplit ? 4.4 : 3.2)
      .attr("stroke-linejoin", "miter").attr("pointer-events", "none")
      .transition(t).attr("d", d => d.path);

    const cutInk = container.selectAll("path.seg-cut").data(cuts, d => d.id).join(
      enter => enter.append("path").attr("class", "seg-cut").attr("d", d => d.initPath)
    );
    if (emergeFromX != null) cutInk.attr("d", d => d.initPath);
    cutInk.attr("fill", "none").attr("stroke", "var(--ink)")
      .attr("stroke-width", d => d.isSplit ? 2.2 : 1.05)
      .attr("stroke-linejoin", "miter")
      .attr("stroke-opacity", d => d.isSplit ? 1 : (showWageColor ? 0.65 : 0.78))
      .attr("pointer-events", "none")
      .transition(t).attr("d", d => d.path);

    // Compact vertical "WAGE ↑" cue on Beat 1 left side (points upward without spanning the full height)
    const orderCue = mode === "single" ? [0] : [];
    const midAxisY = innerY + innerH / 2;
    const cueX = x - 14;
    const arrowX = cueX - 3.5;

    container.selectAll("line.wage-axis").data(orderCue).join(
      enter => enter.append("line").attr("class", "wage-axis")
        .attr("x1", arrowX).attr("x2", arrowX).attr("y1", midAxisY - 12).attr("y2", midAxisY - 34).attr("opacity", 0),
      update => update,
      exit => exit.transition(t).attr("opacity", 0).remove()
    )
      .attr("stroke", "var(--ink-3)").attr("stroke-width", 0.9)
      .transition(t)
      .attr("x1", arrowX).attr("x2", arrowX).attr("y1", midAxisY - 12).attr("y2", midAxisY - 34)
      .attr("opacity", 0.9);

    const arrowD = `M${arrowX - 3},${midAxisY - 31} L${arrowX},${midAxisY - 36} L${arrowX + 3},${midAxisY - 31}`;
    container.selectAll("path.wage-arrow").data(orderCue).join(
      enter => enter.append("path").attr("class", "wage-arrow")
        .attr("d", arrowD).attr("fill", "none").attr("opacity", 0),
      update => update,
      exit => exit.transition(t).attr("opacity", 0).remove()
    )
      .attr("stroke", "var(--ink-3)").attr("stroke-width", 0.9)
      .transition(t).attr("d", arrowD).attr("opacity", 0.9);

    container.selectAll("text.wage-order-cue").data(orderCue).join(
      enter => enter.append("text").attr("class", "wage-order-cue lab")
        .attr("transform", `translate(${cueX}, ${midAxisY + 14}) rotate(-90)`)
        .attr("text-anchor", "middle").attr("opacity", 0),
      update => update,
      exit => exit.transition(t).attr("opacity", 0).remove()
    )
      .style("font-size", "10px").style("fill", "var(--ink-2)")
      .text("WAGE")
      .transition(t)
      .attr("transform", `translate(${cueX}, ${midAxisY + 14}) rotate(-90)`)
      .attr("opacity", 1);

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
      const diff = diffPct(d);
      const isBold = d.role === "Construction Managers" || d.role === "Construction Laborers";
      const pctCol = col;
      const subText = mode === "right"
        ? fmtShift(diff)
        : mode === "single"
        ? `${fmt(d.emp)} workers, ${moneyK(d.medianAnnual)}/yr`
        : `${fmt(d.emp)} workers`;

      const barY = d.h >= 2 ? Math.max(d.y0 + 1, Math.min(d.y1 - 1, d.ly)) : midY;
      s.select("line.r-tick")
        .attr("stroke", col).attr("stroke-width", 1.3)
        .transition(t)
        .attr("x1", tickX1).attr("x2", tickX2)
        .attr("y1", d.ly).attr("y2", barY);

      const tMain = s.select("text.r-main")
        .attr("text-anchor", anchor)
        .style("font-family", "var(--font-display)")
        .style("font-size", "11px")
        .style("font-weight", isBold ? "600" : "500")
        .style("fill", "var(--ink)");
      tMain.text(null);
      if (mode === "right") {
        tMain.append("tspan")
          .style("font-family", "var(--font-figure)")
          .style("font-size", "10.5px")
          .style("font-weight", isBold ? "600" : "400")
          .style("fill", isBold ? pctCol : "var(--ink)")
          .text(pct(d.payShare));
        tMain.append("tspan")
          .style("font-family", "var(--font-figure)")
          .style("font-size", "10px")
          .style("font-weight", "400")
          .style("fill", "var(--ink-2)")
          .text(`\u2002${moneyK(d.medianAnnual)}/yr`);
      } else {
        tMain.append("tspan").text(shortRole);
        tMain.append("tspan")
          .style("font-family", "var(--font-figure)")
          .style("font-size", "10px")
          .style("font-weight", isBold ? "600" : "400")
          .style("fill", isBold ? pctCol : "var(--ink-2)")
          .text(`\u2002${pct(d.empShare)}`);
      }
      tMain.transition(t).attr("x", lx).attr("y", d.ly - 1);

      s.select("text.r-sub")
        .attr("text-anchor", anchor)
        .style("font-family", "var(--font-figure)")
        .style("font-size", "9.5px")
        .style("fill", "var(--ink-3)")
        .text(subText)
        .transition(t).attr("x", lx).attr("y", d.ly + 10);
    });
  }

  function draw(dur = 0) {
    const W = el.clientWidth, H = el.clientHeight;
    if (!W || !H) return;
    lastW = W; lastH = H;
    svg.attr("width", W).attr("height", H);

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ms = reduced ? 0 : dur;
    const t = svg.transition("layout").duration(ms).ease(d3.easeCubicInOut);
    const isWages = state === "wages";
    const fromRolesToWages = prevState === "roles" && state === "wages" && ms > 0;

    gModern.interrupt("layout");

    const topPad = 44, botPad = isWages ? 18 : 34;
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
        return { role: l.role, color: shiftColor(diffPct(l)), collapsed, path, baseOpacity: isHero ? 0.56 : 0.34 };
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

      // Emphasized 0% crossover boundary between Architects & Civil Engineers (+1.9%) and Electricians (−0.7%)
      const splitL = spansL.find(d => d.role === "Architects & Civil Engineers");
      const splitR = spansR.find(d => d.role === "Architects & Civil Engineers");
      gBoundary.interrupt("layout");
      gBoundary.selectAll("*").interrupt("layout");
      if (splitL && splitR) {
        const x0 = leftX + colW + 2, x1 = rightX - 2, mx = (x0 + x1) / 2;
        const bCollapsed = `M${x0},${splitL.y1} C${x0},${splitL.y1} ${x0},${splitL.y1} ${x0},${splitL.y1}`;
        const bPath = `M${x0},${splitL.y1} C${mx},${splitL.y1} ${mx},${splitR.y1} ${x1},${splitR.y1}`;

        gBoundary.attr("display", null).attr("opacity", 1);
        gBoundary.selectAll("path.b-halo").data([0]).join(
          enter => enter.append("path").attr("class", "b-halo").attr("d", fromRolesToWages ? bCollapsed : bPath).attr("opacity", 0)
        )
          .attr("fill", "none").attr("stroke", "var(--paper)").attr("stroke-width", 4.5)
          .transition(t).attr("d", bPath).attr("opacity", 1);

        gBoundary.selectAll("path.b-line").data([0]).join(
          enter => enter.append("path").attr("class", "b-line").attr("d", fromRolesToWages ? bCollapsed : bPath).attr("opacity", 0)
        )
          .attr("fill", "none").attr("stroke", "var(--ink)").attr("stroke-width", 2.2)
          .transition(t).attr("d", bPath).attr("opacity", 1);
      }
    } else {
      // Immediately strip data-role + hover transitions so hover can NEVER keep exiting ribbons alive
      gRibbons.attr("pointer-events", "none");
      gRibbons.selectAll("path.w-rib")
        .interrupt("layout").interrupt("hl")
        .attr("data-role", null)
        .on("pointerenter", null).on("pointermove", null).on("pointerleave", null);
      gBoundary.interrupt("layout");
      gBoundary.selectAll("*").interrupt("layout");
      if (ms === 0) {
        gRibbons.attr("opacity", 0).attr("display", "none");
        gRibbons.selectAll("path.w-rib").remove();
        gBoundary.attr("opacity", 0).attr("display", "none");
        gBoundary.selectAll("*").remove();
      } else {
        gRibbons.transition(t).attr("opacity", 0).on("end", () => {
          if (state !== "wages") {
            gRibbons.attr("display", "none");
            gRibbons.selectAll("path.w-rib").remove();
          }
        });
        gBoundary.transition(t).attr("opacity", 0).on("end", () => {
          if (state !== "wages") {
            gBoundary.attr("display", "none");
            gBoundary.selectAll("*").remove();
          }
        });
      }
    }

    const heads = isWages
      ? [
          { id: "hl", x: leftX + colW / 2, text: "% OF WORKERS BY ROLE" },
          { id: "hr", x: rightX + colW / 2, text: "WAGE SHARE" },
        ]
      : [{ id: "hl", x: leftX + colW / 2, text: "% OF WORKERS BY ROLE" }];

    gMHeads.selectAll("text").interrupt("layout");
    gMHeads.selectAll("text").data(heads, d => d.id).join(
      enter => enter.append("text").attr("class", "lab").attr("text-anchor", "middle").attr("x", d => d.x).attr("y", topPad - 16).attr("opacity", 0),
      update => update,
      exit => exit.transition(t).attr("opacity", 0).remove()
    ).text(d => d.text).transition(t).attr("x", d => d.x).attr("y", topPad - 16).attr("opacity", 1);

    // Keep concise scale note on Beat 1 only; remove completely on Beat 2 (matches Boroughs)
    const footData = isWages ? [] : ["1 tile ≈ 2,952 workers"];
    gFoot.selectAll("text").interrupt("layout");
    gFoot.selectAll("text").data(footData).join(
      enter => enter.append("text").attr("x", leftX + colW / 2).attr("y", H - 8).attr("text-anchor", "middle").attr("opacity", 0),
      update => update,
      exit => exit.transition(t).attr("opacity", 0).remove()
    )
      .style("font-size", "10.5px").style("fill", "var(--ink-3)").text(d => d)
      .transition(t).attr("x", leftX + colW / 2).attr("y", H - 8).attr("opacity", 1);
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
      return `<div class="data-notes">
          <p><strong>Source</strong>U.S. Bureau of Labor Statistics (BLS) <em>Occupational Employment and Wage Statistics (OEWS)</em>, May ${D.oewsYear}, New York–Newark–Jersey City, NY–NJ metropolitan area (MSA ${D.area}).</p>
          <p><strong>Processing</strong>21 core building-delivery occupations (295,200 workers across construction trades plus managers, architects, civil engineers, estimators, and drafters) are grouped into 9 roles ordered by weighted median annual wage. Wage share is modeled as workers × median annual wage divided by total modeled wages ($24.7B); Diff (% pts) is wage share minus worker share.</p>
          <p><strong>Notes</strong>Metro-area data serves as a proportional proxy for NYC’s construction workforce (city-only occupational breakdowns are not published by BLS). Wages reflect base median annual pay only and exclude union fringe benefits (pension, health, annuity funds) and informal or cash labor.</p>
        </div>
        <table>
        <thead><tr><th>Role group (BLS OEWS May ${D.oewsYear}, MSA ${D.area})</th><th class="n">Workers</th><th class="n">Worker share</th><th class="n">Median annual</th><th class="n">Wage share</th><th class="n">Diff (% pts)</th></tr></thead>
        <tbody>${D.roles.map(r => `<tr>
          <td>${r.role}</td>
          <td class="n">${fmt(r.emp)}</td>
          <td class="n">${pct(r.empShare)}</td>
          <td class="n">$${fmt(r.medianAnnual)}</td>
          <td class="n">${pct(r.payShare)}</td>
          <td class="n">${fmtShift(diffPct(r))}</td>
        </tr>`).join("")}</tbody></table>`;
    },
  };
}
