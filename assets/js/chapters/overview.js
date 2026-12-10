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
      const lost = r[off + 2];
      r[0] < MODERN ? (hist += built) : (mod += built);
      cl += lost;
      return { y: r[0], built, lost, hist, mod, cl, net: hist + mod - cl };
    }) };
  });

  if (tableEl) {
    const picks = [1880, 1900, 1920, 1940, 1960, 1961, 1980, 2000, 2026];
    const byY = (s, y) => s.rows.find(r => r.y === y);
    tableEl.innerHTML = `<div class="data-notes">
        <p><strong>Source</strong>NYC Office of Technology &amp; Innovation (OTI) <em>Building Footprints</em> (2026) and <em>Building Historic</em> (demolitions).</p>
        <p><strong>Processing</strong>Includes standing buildings (feature codes 2100 and 1006; excludes garages, sheds, and canopies) and recorded demolitions. Volume is a box estimate (footprint × roof height), with Web Mercator footprint areas corrected by cos²(latitude) per borough. Pre-1880 structures (8,597) and buildings without a recorded build year (6,231) are folded into the 1880 baseline.</p>
        <p><strong>Notes</strong>Demolition records start in 1996 (plus 4 stray records in 1991–95), so earlier years show surviving buildings only. Nearly half of demolished records (47.9%, including 90.2% pre-2011) lack a roof height, understating demolished volume. Pre-1950 tax-record build years cluster on round numbers (1920, 1925, 1930, 1950), and 2026 is a partial year.</p>
      </div>
      <table>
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
  const modCallout = g.append("g").attr("class", "mod-callout");
  const demoLabel = g.append("g").attr("class", "demo-label");
  const zoomCue = g.append("g").attr("class", "zoom-cue");

  let state = "count";
  let lastW = 0, lastH = 0;
  function draw(dur = 0) {
    const W = el.clientWidth, H = el.clientHeight;
    if (!W || !H) return;
    lastW = W; lastH = H;
    // Generous right margin so plain-language modern-% & demolished annotations never clip
    const m = { t: 34, r: Math.min(204, Math.max(170, W * 0.26)), b: 36, l: 74 };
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
    const ms = reduced ? 0 : dur;
    const t = svg.transition("layout").duration(ms).ease(d3.easeCubicInOut);

    grid.selectAll("line").data(y.ticks(5).filter(Boolean), d => d).join(
      enter => enter.append("line").attr("x1", m.l).attr("x2", plotR).attr("y1", y).attr("y2", y).attr("opacity", 0),
      update => update,
      exit => exit.transition(t).attr("opacity", 0).remove()
    )
      .transition(t).attr("x1", m.l).attr("x2", plotR).attr("y1", y).attr("y2", y).attr("opacity", 1);

    g.selectAll("line.zero").data([0]).join(
      enter => enter.append("line").attr("class", "zero").attr("x1", m.l).attr("x2", plotR).attr("y1", y(0)).attr("y2", y(0))
    )
      .attr("stroke", "var(--ink)").attr("stroke-width", 0.9)
      .transition(t).attr("x1", m.l).attr("x2", plotR).attr("y1", y(0)).attr("y2", y(0));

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
    axisX.selectAll("text.xtick").data(ticks, d => d).join(
      enter => enter.append("text").attr("class", "xtick").attr("text-anchor", "middle")
        .attr("x", d => barCenter(d)).attr("y", H - m.b + 18)
    )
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
      enter => enter.append("line").attr("class", "z-br")
        .attr("x1", zoomX).attr("x2", zoomX + zoomW)
        .attr("y1", H - m.b + 4).attr("y2", H - m.b + 4).attr("opacity", 0),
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
    marker.selectAll("line").data([MODERN]).join(
      enter => enter.append("line").attr("x1", x61).attr("x2", x61).attr("y1", m.t - 8).attr("y2", H - m.b)
    )
      .attr("y1", m.t - 8).attr("y2", H - m.b)
      .attr("stroke", "var(--modern)").attr("stroke-width", 0.9).attr("stroke-dasharray", "3 3")
      .transition(t).attr("x1", x61).attr("x2", x61).attr("opacity", isZoom ? 0.2 : 0.85);
    marker.selectAll("text").data([MODERN]).join(
      enter => enter.append("text").attr("class", "lab").attr("x", x61 + 5).attr("y", m.t - 10)
    )
      .attr("y", m.t - 10)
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

    bars.selectAll("g.bar").data(S.rows, r => r.y).join(
      enter => enter.append("g").attr("class", "bar").attr("transform", r => `translate(${barX(r.y)},0)`)
    )
      .each(function (r) {
        const isLast = r.y === TB;
        const gx = barX(r.y);
        const w = barW(r.y);
        const op = isZoom && !isLast ? 0.14 : 1;
        d3.select(this).transition(t).attr("transform", `translate(${gx},0)`).attr("opacity", op);
        d3.select(this).selectAll("rect").data(bands(r), d => d.k).join(
          enter => enter.append("rect")
            .attr("width", Math.max(0.8, w))
            .attr("y", d => y(Math.max(d.y0, d.y1)))
            .attr("height", d => Math.abs(y(d.y0) - y(d.y1)))
        )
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
        const demoYearHtml = state === "lost" && rc.lost
          ? `<div class="tip-row is-lost"><span class="tip-k">Demolished this year</span><span class="tip-v">${fmt(rc.lost)}</span></div>`
          : "";
        const demoCumHtml = showLost && rc.cl
          ? `<div class="tip-row is-lost"><span class="tip-k">Demolished since 1996</span><span class="tip-v">${fmt(rc.cl)}</span></div>`
          : "";
        tip.show(e,
          `<div class="tip-head"><div class="tip-head-text"><div class="tip-title num">${r.y}</div></div></div>` +
          `<div class="tip-rows">` +
            `<div class="tip-row"><span class="tip-k">Standing buildings</span><span class="tip-v">${fmt(rc.net)}</span></div>` +
            `<div class="tip-row"><span class="tip-k">Standing volume</span><span class="tip-v">${big(rv.net)} cu ft</span></div>` +
            `<div class="tip-row"><span class="tip-k">Completed this year</span><span class="tip-v">${fmt(rc.built)}</span></div>` +
            `${demoYearHtml}${demoCumHtml}` +
          `</div>`
        );
      })
      .on("pointerleave", tip.hide);

    // On-chart Built-since-1961 dimension bracket + plain-language callout beside the 2026 blue band
    const last = S.rows.at(-1);
    const modBottomVal = Math.max(0, (showLost ? -last.cl : 0) + last.hist);
    const modTopVal = modBottomVal + last.mod;
    const byTop = y(modTopVal), byBot = y(modBottomVal), byMid = (byTop + byBot) / 2;
    const bx = plotR + 8;

    const brPath = `M${bx},${byTop} L${bx + 6},${byTop} L${bx + 6},${byBot} L${bx},${byBot}`;
    modCallout.selectAll("path.m-br").data([brPath]).join(
      enter => enter.append("path").attr("class", "m-br").attr("d", d => d)
    )
      .attr("fill", "none").attr("stroke", "var(--modern)").attr("stroke-width", 1.2)
      .transition(t).attr("d", d => d);

    const modStat = isCount ? `${modPctCount.toFixed(1)}%` : `${modPctVol.toFixed(1)}%`;
    const modLines = isCount
      ? [
          { k: "s1", text: "of all buildings", fill: "var(--ink)", weight: "500" },
          { k: "s2", text: "were built since 1961", fill: "var(--ink-2)", weight: "400" },
        ]
      : [
          { k: "s1", text: "of total volume", fill: "var(--ink)", weight: "500" },
          { k: "s2", text: `from just ${Math.round(modPctCount)}% of buildings`, fill: "var(--modern)", weight: "600" },
          { k: "s3", text: "completed since 1961", fill: "var(--ink-2)", weight: "400" },
        ];
    const statY = byMid - (isCount ? 6 : 12);

    modCallout.selectAll("text.m-val").data([modStat]).join(
      enter => enter.append("text").attr("class", "m-val").attr("x", bx + 12).attr("y", statY)
    )
      .style("font-family", "var(--font-display)").style("font-size", "18px").style("font-weight", "600")
      .style("fill", "var(--modern)")
      .text(d => d)
      .transition(t).attr("x", bx + 12).attr("y", statY);

    modCallout.selectAll("text.m-sub").data(modLines, d => d.k).join(
      enter => enter.append("text").attr("class", "m-sub")
        .attr("x", bx + 12).attr("y", (d, i) => statY + 15 + i * 14).attr("opacity", 0),
      update => update,
      exit => exit.transition(t).attr("opacity", 0).remove()
    )
      .style("font-family", "var(--font-display)").style("font-size", "11px")
      .style("font-weight", d => d.weight).style("fill", d => d.fill)
      .text(d => d.text)
      .transition(t).attr("x", bx + 12).attr("y", (d, i) => statY + 15 + i * 14).attr("opacity", 1);

    // On-chart Demolished callout right beside the orange below-zero band (no year; shows both count & volume)
    const demoData = showLost ? [last] : [];
    const dyZero = y(0), dyBot = y(-last.cl);
    const dyStart = Math.min(H - 36, Math.max(dyZero + 11, (dyZero + dyBot) / 2 - 4));

    demoLabel.selectAll("text.d-lab").data(demoData).join(
      enter => enter.append("text").attr("class", "d-lab").attr("x", bx + 12).attr("y", dyStart).attr("opacity", 0),
      update => update,
      exit => exit.transition(t).attr("opacity", 0).remove()
    )
      .style("font-family", "var(--font-display)").style("font-size", "11.5px").style("font-weight", "600")
      .style("fill", "var(--lost)")
      .text("Demolished")
      .transition(t).attr("x", bx + 12).attr("y", dyStart).attr("opacity", 1);

    demoLabel.selectAll("text.d-val").data(demoData).join(
      enter => enter.append("text").attr("class", "d-val").attr("x", bx + 12).attr("y", dyStart + 14).attr("opacity", 0),
      update => update,
      exit => exit.transition(t).attr("opacity", 0).remove()
    )
      .style("font-family", "var(--font-figure)").style("font-size", "10px")
      .style("fill", "var(--ink-2)")
      .text(`${fmt(lastC.cl)} buildings`)
      .transition(t).attr("x", bx + 12).attr("y", dyStart + 14).attr("opacity", 1);

    demoLabel.selectAll("text.d-val2").data(demoData).join(
      enter => enter.append("text").attr("class", "d-val2").attr("x", bx + 12).attr("y", dyStart + 27).attr("opacity", 0),
      update => update,
      exit => exit.transition(t).attr("opacity", 0).remove()
    )
      .style("font-family", "var(--font-figure)").style("font-size", "10px")
      .style("fill", "var(--ink-3)")
      .text(`${big(lastV.cl)} cu ft`)
      .transition(t).attr("x", bx + 12).attr("y", dyStart + 27).attr("opacity", 1);
  }

  draw();
  new ResizeObserver(() => {
    if (el.clientWidth !== lastW || el.clientHeight !== lastH) draw();
  }).observe(el);
  return { step(s) { if (s !== state) { state = s; draw(680); } } };
}
