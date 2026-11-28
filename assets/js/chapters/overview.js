// Plate 01: every building NYC has completed since 1880, as a running total.
// One bar per year. Bar top = buildings standing that year. The stack is coloured by era of
// construction; everything demolished so far hangs below zero as a dashed, hatched band.
// Steps: "count" -> "volume" -> "lost" -> "zoom" (isolates 2026, hands off to Plate 02).
import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";

const fmt = d3.format(",.0f");
const big = v => d3.format(".3~s")(v).replace("G", "B");

export function overview(el, D, tip) {
  const [TA, TB] = D.range, MODERN = 1945;
  const sum = (k, i) => Object.values(D.base).reduce((t, v) => t + v[i], 0);
  // Per measure: running totals split by era. i = 0 count, 1 volume (column offsets in D.timeline).
  const series = ["count", "volume"].map((key, i) => {
    const off = i ? 4 : 1, base = sum(key, i);
    let hist = 0, mod = 0, cl = 0;
    return { key, base, rows: D.timeline.map(r => {
      const built = r[off] + r[off + 1];
      r[0] < MODERN ? (hist += built) : (mod += built);
      cl += r[off + 2];
      return { y: r[0], built, hist, mod, cl, net: base + hist + mod - cl };
    }) };
  });

  const svg = d3.select(el).append("svg").attr("role", "img");
  const g = svg.append("g"), grid = g.append("g").attr("class", "grid"), bars = g.append("g");
  const axisY = g.append("g"), axisX = g.append("g"), notes = g.append("g");
  const defs = svg.append("defs");
  defs.append("pattern").attr("id", "hatch-lost").attr("width", 4).attr("height", 4)
    .attr("patternUnits", "userSpaceOnUse").attr("patternTransform", "rotate(45)")
    .append("line").attr("y2", 4).attr("stroke", "var(--lost)").attr("stroke-width", 0.8);

  let state = "count";
  function draw(dur = 0) {
    const W = el.clientWidth, H = el.clientHeight, m = { t: 56, r: 16, b: 28, l: 64 };
    svg.attr("width", W).attr("height", H)
      .attr("aria-label", `Running total of NYC buildings by ${state === "volume" ? "volume" : "count"}, ${TA}–${TB}.`);
    const S = series[state === "count" ? 0 : 1], showLost = state !== "count" && state !== "volume";
    const x = d3.scaleBand().domain(d3.range(TA, TB + 1)).range([m.l, W - m.r]).paddingInner(0.15);
    const top = d3.max(S.rows, r => r.net), bot = showLost ? d3.max(S.rows, r => r.cl) : 0;
    const y = d3.scaleLinear().domain([-bot, top]).nice().range([H - m.b, m.t]);
    const t = svg.transition().duration(dur);

    grid.selectAll("line").data(y.ticks(5).filter(Boolean)).join("line")
      .attr("x1", m.l).attr("x2", W - m.r).transition(t).attr("y1", y).attr("y2", y);
    axisY.attr("transform", `translate(${m.l - 8},0)`).transition(t)
      .call(d3.axisLeft(y).ticks(5).tickSize(0).tickFormat(v => v ? big(Math.abs(v)) : "0")).call(a => a.select(".domain").remove());
    axisX.attr("transform", `translate(0,${H - m.b + 16})`)
      .call(d3.axisBottom(x).tickValues(d3.range(1880, TB + 1, 20)).tickSize(0)).call(a => a.select(".domain").remove());

    // Bands per bar, bottom to top: demolished (below 0), base stock, 1880-1944, 1945+.
    const bands = r => {
      const z = showLost ? -r.cl : 0, b1 = z + S.base, b2 = b1 + r.hist;
      return [
        { k: "lost", y0: showLost ? -r.cl : 0, y1: 0 },
        { k: "stock", y0: z, y1: b1 },
        { k: "historic", y0: b1, y1: b2 },
        { k: "modern", y0: b2, y1: b2 + r.mod },
      ];
    };
    const fade = r => state === "zoom" && r.y !== TB ? 0.12 : 1;
    bars.selectAll("g.bar").data(S.rows, r => r.y).join(e => e.append("g").attr("class", "bar"))
      .attr("transform", r => `translate(${x(r.y)},0)`)
      .each(function (r) {
        d3.select(this).transition(t).attr("opacity", fade(r));
        d3.select(this).selectAll("rect").data(bands(r)).join("rect")
          .attr("width", x.bandwidth())
          .attr("fill", d => d.k === "lost" ? "url(#hatch-lost)" : `var(--${d.k})`)
          .attr("stroke", d => d.k === "lost" ? "var(--lost)" : null)
          .attr("stroke-dasharray", d => d.k === "lost" ? "4 3" : null)
          .attr("stroke-width", 0.5)
          .transition(t).attr("y", d => y(Math.max(d.y0, d.y1))).attr("height", d => Math.abs(y(d.y0) - y(d.y1)));
      })
      .on("pointermove", (e, r) => tip.show(e, `<b>${r.y}</b><br><span class="num">${fmt(series[0].rows[r.y - TA].net)}</span> buildings standing<br><span class="num">${big(series[1].rows[r.y - TA].net)}</span> cu ft standing<br><span class="num">${fmt(series[0].rows[r.y - TA].built)}</span> completed this year`))
      .on("pointerleave", tip.hide);

    const last = S.rows.at(-1);
    notes.selectAll("text").data([`${S.key === "count" ? fmt(last.net) + " buildings" : big(last.net) + " cu ft"} in ${TB}`]).join("text")
      .attr("class", "ann").attr("text-anchor", "end").attr("x", W - m.r).attr("y", m.t - 28).text(d => d);
  }

  draw();
  new ResizeObserver(() => draw()).observe(el);
  return { step(s) { if (s !== state) { state = s; draw(700); } } };
}
