// Plate 01: every building NYC has completed since 1880, as a running total.
// One bar per year. Bar top = buildings standing that year. Two bands above zero:
// Historic (<1961, including pre-1880 stock) and Modern (>=1961 Zoning Resolution).
// Demolished buildings (recorded from 1996) hang below zero in contrasting burnt orange.
// Steps: "count" -> "volume" -> "lost" -> "zoom" (compresses 1880–2025 left, expands 2026 bar).
import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";

const fmt = d3.format(",.0f");
const big = v => d3.format(".3~s")(v).replace("G", "B");

export function overview(el, D, tip, tableEl) {
  const [TA, TB] = D.range, MODERN = D.modernYear || 1961;
  const sum = i => Object.values(D.base).reduce((t, v) => t + v[i], 0);
  const series = ["count", "volume"].map((key, i) => {
    const off = i ? 4 : 1, base = sum(i);
    let hist = base, mod = 0, cl = 0; // Fold pre-1880/unknown stock cleanly into Historic (<1961)
    return { key, rows: D.timeline.map(r => {
      const built = r[off] + r[off + 1];
      r[0] < MODERN ? (hist += built) : (mod += built);
      cl += r[off + 2];
      return { y: r[0], built, hist, mod, cl, net: hist + mod - cl };
    }) };
  });

  if (tableEl) {
    const picks = [1880, 1900, 1920, 1940, 1960, 1961, 1980, 2000, 2026];
    const byY = (s, y) => s.rows.find(r => r.y === y);
    tableEl.innerHTML = `<table>
      <thead><tr><th>Year</th><th class="n">Standing buildings</th><th class="n">Standing volume (cu ft)</th><th class="n">Cumulative demolished</th></tr></thead>
      <tbody>${picks.map(y => {
        const c = byY(series[0], y), v = byY(series[1], y);
        return `<tr><td class="num">${y}</td><td class="n">${fmt(c.net)}</td><td class="n">${big(v.net)}</td><td class="n">${fmt(c.cl)}</td></tr>`;
      }).join("")}</tbody></table>`;
  }

  // Modern share of standing stock in 2026 (count vs volume) for on-chart callout
  const lastC = series[0].rows.at(-1);
  const lastV = series[1].rows.at(-1);
  const modPctCount = (lastC.mod / lastC.net) * 100;
  const modPctVol = (lastV.mod / lastV.net) * 100;

  const svg = d3.select(el).append("svg").attr("role", "img");
  const g = svg.append("g");
  const grid = g.append("g").attr("class", "grid");
  const bars = g.append("g");
  const marker = g.append("g").attr("class", "marker-1961");
  const axisY = g.append("g"), axisX = g.append("g");
  const yTitle = g.append("g").attr("class", "y-title");
  const notes = g.append("g");
  const modCallout = g.append("g").attr("class", "mod-callout");
  const demoLabel = g.append("g").attr("class", "demo-label");
  const zoomCue = g.append("g").attr("class", "zoom-cue");

  let state = "count";
  function draw(dur = 0) {
    const W = el.clientWidth, H = el.clientHeight;
    if (!W || !H) return;
    // Extra right margin to hold the clean on-chart modern-% bracket callout without colliding with bars
    const m = { t: 54, r: 126, b: 36, l: 74 };
    svg.attr("width", W).attr("height", H)
      .attr("aria-label", `Running total of NYC buildings by ${state === "count" ? "count" : "volume"}, ${TA}–${TB}.`);

    const isCount = state === "count";
    const S = series[isCount ? 0 : 1];
    const showLost = state === "lost" || state === "zoom";
    const isZoom = state === "zoom";

    const plotR = W - m.r;
    const zoomW = Math.min(80, Math.max(54, (plotR - m.l) * 0.16));
    const zoomGap = 20;
    const zoomX = plotR - zoomW;

    const xNormal = d3.scaleBand().domain(d3.range(TA, TB + 1)).range([m.l, plotR]).paddingInner(0.12);
    const xPriorZoom = d3.scaleBand().domain(d3.range(TA, TB)).range([m.l, zoomX - zoomGap]).paddingInner(0.12);

    const barX = yVal => (isZoom ? (yVal === TB ? zoomX : xPriorZoom(yVal)) : xNormal(yVal));
    const barW = yVal => (isZoom ? (yVal === TB ? zoomW : xPriorZoom.bandwidth()) : xNormal.bandwidth());
    const barCenter = yVal => barX(yVal) + barW(yVal) / 2;

    const top = d3.max(S.rows, r => r.net), bot = showLost ? d3.max(S.rows, r => r.cl) : 0;
    const y = d3.scaleLinear().domain([-bot, top]).nice().range([H - m.b, m.t]);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = svg.transition().duration(reduced ? 0 : dur).ease(d3.easeCubicInOut);

    grid.selectAll("line").data(y.ticks(5).filter(Boolean)).join("line")
      .attr("x1", m.l).attr("x2", plotR).transition(t).attr("y1", y).attr("y2", y);

    g.selectAll("line.zero").data([0]).join("line").attr("class", "zero")
      .attr("x1", m.l).attr("x2", plotR).attr("stroke", "var(--ink)").attr("stroke-width", 0.9)
      .transition(t).attr("y1", y(0)).attr("y2", y(0));

    axisY.attr("transform", `translate(${m.l - 8},0)`).transition(t)
      .call(d3.axisLeft(y).ticks(5).tickSize(0).tickFormat(v => v ? big(Math.abs(v)) : "0"))
      .call(a => a.select(".domain").remove());

    // Clear vertical Y-axis label on the SVG
    yTitle.selectAll("text").data([isCount ? "STANDING BUILDINGS" : "BUILDING VOLUME (CU FT)"]).join("text")
      .attr("class", "lab")
      .attr("transform", `translate(16, ${(m.t + H - m.b) / 2}) rotate(-90)`)
      .attr("text-anchor", "middle")
      .text(d => d);

    // Synced X-axis ticks
    const ticks = [1880, 1900, 1920, 1940, 1961, 1980, 2000, TB];
    axisX.selectAll("text.xtick").data(ticks, d => d).join("text")
      .attr("class", "xtick")
      .attr("text-anchor", "middle")
      .attr("y", H - m.b + 18)
      .style("font-family", "var(--font-figure)")
      .style("font-size", d => isZoom && d === TB ? "12px" : "10.5px")
      .style("font-weight", d => isZoom && d === TB ? "600" : "400")
      .style("fill", d => isZoom && d === TB ? "var(--ink)" : "var(--ink-3)")
      .text(d => d)
      .transition(t)
      .attr("x", d => barCenter(d))
      .attr("opacity", d => isZoom && d !== TB ? 0.35 : 1);

    // Underline bracket beneath expanded 2026 bar
    zoomCue.selectAll("line.z-br").data(isZoom ? [TB] : []).join(
      enter => enter.append("line").attr("class", "z-br").attr("opacity", 0),
      update => update,
      exit => exit.transition(t).attr("opacity", 0).remove()
    )
      .attr("stroke", "var(--modern)").attr("stroke-width", 1.5)
      .transition(t)
      .attr("x1", zoomX).attr("x2", zoomX + zoomW)
      .attr("y1", H - m.b + 4).attr("y2", H - m.b + 4)
      .attr("opacity", 1);

    // 1961 Zoning Resolution reference rule
    const x61 = barCenter(MODERN);
    marker.selectAll("line").data([MODERN]).join("line")
      .attr("y1", m.t - 10).attr("y2", H - m.b)
      .attr("stroke", "var(--modern)").attr("stroke-width", 0.9).attr("stroke-dasharray", "3 3")
      .transition(t).attr("x1", x61).attr("x2", x61).attr("opacity", isZoom ? 0.2 : 0.85);
    marker.selectAll("text").data([MODERN]).join("text")
      .attr("class", "lab").attr("y", m.t - 12)
      .style("fill", "var(--modern)")
      .text("1961 ZONING")
      .transition(t).attr("x", x61 + 5).attr("opacity", isZoom ? 0.2 : 1);

    // Clean bands (no light-grey pre-1880 band; crisp burnt-orange demolished bars with zero moiré hatch)
    const bands = r => {
      const z = showLost ? -r.cl : 0;
      const b1 = z + r.hist;
      return [
        { k: "lost", y0: showLost ? -r.cl : 0, y1: 0 },
        { k: "historic", y0: Math.max(0, z), y1: Math.max(0, b1) },
        { k: "modern", y0: Math.max(0, b1), y1: Math.max(0, b1 + r.mod) },
      ];
    };

    bars.selectAll("g.bar").data(S.rows, r => r.y).join(e => e.append("g").attr("class", "bar"))
      .each(function (r) {
        const isLast = r.y === TB;
        const gx = barX(r.y);
        const w = barW(r.y);
        const op = isZoom && !isLast ? 0.14 : 1;
        d3.select(this).transition(t).attr("transform", `translate(${gx},0)`).attr("opacity", op);
        d3.select(this).selectAll("rect").data(bands(r), d => d.k).join("rect")
          .attr("fill", d => `var(--${d.k})`)
          .attr("fill-opacity", d => d.k === "lost" ? 0.88 : 1)
          .attr("stroke", d => (isZoom && isLast && d.k !== "lost") ? "var(--paper)" : "none")
          .attr("stroke-width", d => (isZoom && isLast && d.k !== "lost") ? 0.7 : 0)
          .transition(t)
          .attr("width", Math.max(0.8, w))
          .attr("y", d => y(Math.max(d.y0, d.y1)))
          .attr("height", d => Math.abs(y(d.y0) - y(d.y1)));
      })
      .on("pointermove", (e, r) => {
        const rc = series[0].rows[r.y - TA], rv = series[1].rows[r.y - TA];
        tip.show(e, `<b>${r.y}</b><br><span class="num">${fmt(rc.net)}</span> buildings standing<br><span class="num">${big(rv.net)}</span> cu ft standing<br><span class="num">${fmt(rc.built)}</span> completed this year${rc.cl ? `<br><span class="num" style="color:var(--lost)">${fmt(rc.cl)}</span> demolished since 1996` : ""}`);
      })
      .on("pointerleave", tip.hide);

    // On-chart Modern (>=1961) dimension bracket + % callout right next to the 2026 blue band
    const last = S.rows.at(-1);
    const modBottomVal = Math.max(0, (showLost ? -last.cl : 0) + last.hist);
    const modTopVal = modBottomVal + last.mod;
    const byTop = y(modTopVal), byBot = y(modBottomVal), byMid = (byTop + byBot) / 2;
    const bx = plotR + 8;

    const brPath = `M${bx},${byTop} L${bx + 6},${byTop} L${bx + 6},${byBot} L${bx},${byBot}`;
    modCallout.selectAll("path.m-br").data([brPath]).join("path").attr("class", "m-br")
      .attr("fill", "none").attr("stroke", "var(--modern)").attr("stroke-width", 1.2)
      .transition(t).attr("d", d => d);

    const modStat = isCount ? `${modPctCount.toFixed(1)}%` : `${modPctVol.toFixed(1)}%`;
    const modSub1 = "modern (≥1961)";
    const modSub2 = isCount ? "of standing count" : "nearly 2× count share";

    modCallout.selectAll("text.m-val").data([modStat]).join("text").attr("class", "m-val")
      .style("font-family", "var(--font-display)").style("font-size", "17px").style("font-weight", "600")
      .style("fill", "var(--modern)")
      .text(d => d)
      .transition(t).attr("x", bx + 12).attr("y", byMid - 3);

    modCallout.selectAll("text.m-s1").data([modSub1]).join("text").attr("class", "m-s1")
      .style("font-family", "var(--font-display)").style("font-size", "11px").style("fill", "var(--ink)")
      .text(d => d)
      .transition(t).attr("x", bx + 12).attr("y", byMid + 11);

    modCallout.selectAll("text.m-s2").data([modSub2]).join("text").attr("class", "m-s2")
      .style("font-family", "var(--font-figure)").style("font-size", "9.5px")
      .style("fill", isCount ? "var(--ink-3)" : "var(--modern)")
      .text(d => d)
      .transition(t).attr("x", bx + 12).attr("y", byMid + 24);

    // On-chart Demolitions label right beside the orange below-zero band
    const demoData = showLost ? [last] : [];
    const dyZero = y(0), dyBot = y(-last.cl), dyMid = Math.max(dyZero + 11, (dyZero + dyBot) / 2 + 3);
    demoLabel.selectAll("text.d-lab").data(demoData).join(
      enter => enter.append("text").attr("class", "d-lab").attr("opacity", 0),
      update => update,
      exit => exit.transition(t).attr("opacity", 0).remove()
    )
      .style("font-family", "var(--font-display)").style("font-size", "11px").style("font-weight", "600")
      .style("fill", "var(--lost)")
      .text("Demolished (1996+)")
      .transition(t).attr("x", bx + 12).attr("y", dyMid).attr("opacity", 1);

    demoLabel.selectAll("text.d-val").data(demoData).join(
      enter => enter.append("text").attr("class", "d-val").attr("opacity", 0),
      update => update,
      exit => exit.transition(t).attr("opacity", 0).remove()
    )
      .style("font-family", "var(--font-figure)").style("font-size", "9.5px")
      .style("fill", "var(--ink-2)")
      .text(isCount ? `${fmt(last.cl)} lost` : `${big(last.cl)} cu ft lost`)
      .transition(t).attr("x", bx + 12).attr("y", dyMid + 13).attr("opacity", 1);

    // Top-right summary headline
    const headline = isZoom
      ? `2026 isolated: ${fmt(lastC.net)} buildings · ${big(lastV.net)} cu ft`
      : `${S.key === "count" ? fmt(last.net) + " buildings" : big(last.net) + " cu ft"} standing in ${TB}`;
    notes.selectAll("text").data([headline]).join("text")
      .attr("class", "ann").attr("text-anchor", "end").attr("x", plotR).attr("y", m.t - 28).text(d => d);
  }

  draw();
  new ResizeObserver(() => draw()).observe(el);
  return { step(s) { if (s !== state) { state = s; draw(680); } } };
}
