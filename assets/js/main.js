// Loads datasets, wires Plate 01 scrollytelling and the Plates 02–04 Architectural Drawing Binder.
import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";
import { overview } from "./chapters/overview.js";
import { snapshot } from "./chapters/snapshot.js";
import { landUse } from "./chapters/landuse.js";
import { labor } from "./chapters/labor.js";

const tipEl = document.querySelector(".tip");
const tip = {
  show(e, html) {
    tipEl.innerHTML = html;
    tipEl.style.display = "block";
    const x = Math.min(innerWidth - tipEl.offsetWidth - 10, e.clientX + 14);
    const y = Math.max(8, e.clientY - tipEl.offsetHeight - 12);
    tipEl.style.left = Math.max(8, x) + "px";
    tipEl.style.top = y + "px";
  },
  hide() { tipEl.style.display = "none"; },
};

async function safeJson(path) {
  try { return await d3.json(path); } catch { return null; }
}

const [ov, snap, lu, lab] = await Promise.all([
  d3.json("data/overview.json"),
  d3.json("data/snapshot.json"),
  safeJson("data/landuse.json"),
  safeJson("data/labor.json"),
]);

// ---- Plate 01: vertical scroll ----
const ovChart = overview(
  document.querySelector("#fig-overview"),
  ov,
  tip,
  document.querySelector("#table-overview .table-wrap")
);

const io = new IntersectionObserver(entries => {
  for (const e of entries) if (e.isIntersecting) {
    document.querySelectorAll(".step.is-active").forEach(s => s.classList.remove("is-active"));
    e.target.classList.add("is-active");
    ovChart.step(e.target.dataset.step);
  }
}, { rootMargin: "-45% 0px -45% 0px" });
document.querySelectorAll(".step").forEach(s => io.observe(s));

// ---- Plates 02–04: Architectural Drawing Binder ----
const PLATES = [
  {
    id: "snapshot",
    no: "02",
    title: "Plan · Where they stand, 2026",
    meta: "5 boroughs · 868,596 buildings",
    key: [
      { label: "Manhattan", color: "var(--boro-mn)" },
      { label: "Brooklyn", color: "var(--boro-bk)" },
      { label: "Queens", color: "var(--boro-qn)" },
      { label: "Bronx", color: "var(--boro-bx)" },
      { label: "Staten Island", color: "var(--boro-si)" },
    ],
    beats: [
      {
        id: "count",
        eyebrow: "02.1 · SHARE OF BUILDINGS",
        label: "Share of buildings (count)",
        heading: "By count, the outer boroughs dominate",
        copy: "<p>Split the 2026 bar into 100 equal architectural units—one mark per 1% of NYC's buildings—and rank the five boroughs by count.</p><p><strong>Queens (#1)</strong> holds 38.5% of the city's buildings and <strong>Brooklyn (#2)</strong> holds 31.7%. Together, the two outer boroughs account for seven in ten structures, while <strong>Manhattan sits last (#5)</strong> at just 5.1%.</p>",
        stat: { v: "38.5%", l: "of New York's buildings stand in Queens—nearly eight times Manhattan's count (5.1%)." },
      },
      {
        id: "volume",
        eyebrow: "02.2 · SHARE OF VOLUME (RANK FLIP)",
        label: "Count vs. volume rank flip",
        heading: "Weighed by volume, the city turns upside down",
        copy: "<p>Place each borough's share of total building volume (footprint × roof height) beside its share of count and the rankings invert.</p><p><strong>Manhattan leaps from #5 to #1</strong>, swelling from 5.1% of buildings to <strong>33.8%</strong> of total built volume—while <strong>Queens drops from #1 to #3</strong> (22.9%) and Staten Island falls from #3 to #5 (6.2%).</p>",
        stat: { v: "5.1% → 33.8%", l: "Manhattan jumps four places (#5 → #1): one-twentieth of the buildings, one-third of the volume." },
      },
    ],
  },
  {
    id: "landuse",
    no: "03",
    title: "Section B–B′ · What the land was before",
    meta: "USDA NYC Soil Survey × PLUTO 2026",
    key: [
      { label: "Residential", color: "var(--lu-residential)" },
      { label: "Mixed use", color: "var(--lu-mixed)" },
      { label: "Commercial", color: "var(--lu-commercial)" },
      { label: "Institutional", color: "var(--lu-institutional)" },
      { label: "Industrial & Other", color: "var(--lu-industrial)" },
    ],
    beats: [
      {
        id: "ground",
        eyebrow: "03.1 · PRE-URBAN GROUND",
        label: "Pre-urban ground beneath NYC",
        heading: "What stood here before the buildings",
        copy: "<p>Rather than comparing two recent zoning snapshots where 90% of lots never changed, we spatially join <strong>867,412</strong> standing NYC buildings (99.9% match) to the <strong>USDA NRCS NYC Soil Survey</strong>.</p><p>More than a quarter of New York's entire built volume (<strong>26.0%</strong>) rests on <strong>artificial landfill (21.1%)</strong> or <strong>filled coastal marshes (4.9%)</strong>—while nearly a third of its buildings (<strong>31.6%</strong>) cover the former farmland outwash plains of Brooklyn and Queens.</p>",
        stat: { v: "26.0%", l: "of NYC's standing building volume (22.2B cu ft across 111,750 buildings) sits on artificial landfill or filled marsh." },
      },
      {
        id: "icicle",
        eyebrow: "03.2 · GROUND → 2026 LAND USE",
        label: "Icicle: pre-urban ground → 2026 land use",
        heading: "Farms became homes; landfill became towers",
        copy: "<p>Unfold each ground stratum horizontally into <strong>2026 PLUTO land use</strong> (fixed top-to-bottom order so categories never jump). Former <strong>outwash farmland</strong> turned <strong>74.3% residential</strong>; <strong>landfill</strong> is 45.2% commercial and mixed use; <strong>filled marshes</strong> are 43.4% industrial and infrastructure.</p><p class=\"caption\">Click any stratum to zoom it to full height; hover any band for exact volume, building count, and peak construction decade.</p>",
        stat: { v: "74.3% vs 43.4%", l: "Outwash farmland became 74.3% residential; filled marshes became 43.4% industrial & infrastructure." },
      },
    ],
  },
  {
    id: "labor",
    no: "04",
    title: "Elevation · Who raised them",
    meta: "BLS OEWS May 2025 × Building Trades 1907–1970",
    key: [],
    beats: [
      {
        id: "roles",
        eyebrow: "04.1 · MODERN BUILDING WORKFORCE (2025)",
        label: "Job roles building NYC today",
        heading: "Who makes up the workforce behind the skyline",
        copy: "<p>From laborers and carpenters to electricians, architects, and construction managers, we group <strong>295,200</strong> NYC metro building-delivery workers (<strong>BLS OEWS May 2025</strong>, MSA 35620) into nine core role groups.</p><div class=\"binder-spec\"><div class=\"binder-spec-k\">+ Assumptions &amp; Scope</div>Data is a single-year 2025 snapshot for MSA 35620 (NY–NJ–PA), used as a proportional proxy for NYC's building labor mix. Wages reflect BLS base median pay—excluding union fringe/pension funds and informal cash labor.</div>",
        stat: { v: "295,200", l: "mapped building-delivery workers across 9 role groups in the NYC metro (BLS OEWS May 2025)." },
      },
      {
        id: "wages",
        eyebrow: "04.2 · WAGE DISPARITY (BLS OEWS MAY 2025)",
        label: "Wage disparity: workers vs. total pay",
        heading: "Who does the work vs. where the pay goes",
        copy: "<p>Using the exact same <strong>2025 BLS OEWS</strong> workforce on the left, multiply each role's headcount by its median annual wage to unfold <strong>share of total payroll ($24.7B)</strong> on the right—shaded on a continuous scale from lowest to highest median pay.</p><p>Construction laborers make up <strong>17.2%</strong> of workers yet receive <strong>12.6%</strong> of pay ($61k); construction managers are <strong>4.1%</strong> of workers yet draw <strong>7.7%</strong> ($158k).</p>",
        stat: { v: "2.58×", l: "median pay gap between construction managers ($158,000) and construction laborers ($61,270) in 2025." },
        keyHtml: `<div class="wage-grad-legend"><div class="wage-grad-bar"></div><div class="wage-grad-ticks"><span>$61k · lowest median</span><span>$158k · highest</span></div></div>`,
      },
      {
        id: "history",
        eyebrow: "04.3 · BUILDING COST VS. BUILDER WAGES (1907–2025)",
        label: "Building cost vs. builder wages (1907–2025)",
        heading: "Building costs kept climbing—builder wages didn't",
        copy: "<p>Indexing both the <strong>ENR Construction Cost Index (1913–2024)</strong> and official <strong>BLS building-trade wages (1907–2025)</strong> to <strong>1970 = 100</strong> in real 2026 dollars puts building erection cost and worker pay on one honest scale—aligned above NYC's decade-by-decade building boom.</p><p>For sixty years they climbed together. After 1970, they split: real building cost rose another <strong>+22%</strong> (4.3× 1913), while real carpenter and electrician wages fell <strong>−33%</strong>.</p>",
        stat: { v: "+22% vs −33%", l: "Since 1970, real building erection cost rose +22% while real carpenter & electrician wages fell −33%." },
        keyHtml: `<span><i class="sw" style="background:#C85A32"></i>Real building cost (ENR CCI)</span><span><i class="sw" style="background:#1C3144"></i>Electricians</span><span><i class="sw" style="background:#3E5F7A"></i>Carpenters</span><span><i class="sw" style="background:#6E90A8"></i>Laborers</span>`,
      },
    ],
  },
];

// Flatten all binder beats into a linear sequence for Prev/Next & arrow keys
const TIMELINE = PLATES.flatMap((p, pi) => p.beats.map((b, bi) => ({ pi, bi, plate: p, beat: b })));
let cursor = 0;

const binderCharts = {
  snapshot: snapshot(document.querySelector("#fig-snapshot"), snap, tip),
  landuse: landUse(document.querySelector("#fig-landuse"), lu, tip),
  labor: labor(document.querySelector("#fig-labor"), lab, tip),
};

const els = {
  no: document.querySelector("#binder-no"),
  title: document.querySelector("#binder-title"),
  meta: document.querySelector("#binder-meta"),
  eyebrow: document.querySelector("#binder-eyebrow"),
  heading: document.querySelector("#binder-heading"),
  copy: document.querySelector("#binder-copy"),
  stat: document.querySelector("#binder-stat"),
  key: document.querySelector("#binder-key"),
  beats: document.querySelector("#binder-beats"),
  progress: document.querySelector("#tb-progress"),
  prev: document.querySelector("#tb-prev"),
  next: document.querySelector("#tb-next"),
  tableSummary: document.querySelector("#table-binder-summary"),
  tableWrap: document.querySelector("#table-binder-wrap"),
};

function renderBinder(idx, animateFromBar = false) {
  cursor = Math.max(0, Math.min(TIMELINE.length - 1, idx));
  const { plate, beat, bi } = TIMELINE[cursor];

  els.no.textContent = plate.no;
  els.title.textContent = plate.title;
  els.meta.textContent = plate.meta;
  els.eyebrow.textContent = beat.eyebrow;
  els.heading.textContent = beat.heading;
  els.copy.innerHTML = beat.copy;
  els.stat.innerHTML = beat.stat
    ? `<div class="stat-v">${beat.stat.v}</div><div class="stat-l">${beat.stat.l}</div>`
    : "";
  els.key.innerHTML = beat.keyHtml
    ? beat.keyHtml
    : plate.key.map(k => `<span><i class="sw" style="background:${k.color}"></i>${k.label}</span>`).join("");

  els.beats.innerHTML = plate.beats.map((b, i) => {
    const targetIdx = TIMELINE.findIndex(t => t.plate.id === plate.id && t.bi === i);
    return `<button type="button" class="beat-pill${i === bi ? " is-active" : ""}" data-idx="${targetIdx}" role="tab" aria-selected="${i === bi}"><span class="beat-dot"></span><span>${b.label}</span></button>`;
  }).join("");
  els.beats.querySelectorAll(".beat-pill").forEach(btn =>
    btn.addEventListener("click", () => renderBinder(Number(btn.dataset.idx)))
  );

  // Toggle active plate tab & panel
  document.querySelectorAll(".tb-tab").forEach(tab => {
    const active = tab.dataset.plate === plate.id;
    tab.classList.toggle("is-active", active);
    tab.setAttribute("aria-selected", String(active));
  });
  document.querySelectorAll(".binder-panel").forEach(panel => {
    panel.classList.toggle("is-active", panel.dataset.plate === plate.id);
  });

  els.progress.textContent = `${cursor + 1} / ${TIMELINE.length}`;
  els.prev.disabled = cursor === 0;
  els.next.disabled = cursor === TIMELINE.length - 1;
  els.tableSummary.textContent = `Data table · Plate ${plate.no} (${plate.title.split("·")[1]?.trim() || plate.id})`;

  const chart = binderCharts[plate.id];
  if (chart) {
    chart.step(beat.id, { fromBar: animateFromBar });
    if (chart.tableHtml) els.tableWrap.innerHTML = chart.tableHtml();
    else els.tableWrap.innerHTML = `<p class="caption">Table available once data for Plate ${plate.no} is built.</p>`;
  }
  tip.hide();
}

// Wire bottom title-block tabs & buttons
document.querySelectorAll(".tb-tab").forEach(tab => {
  tab.addEventListener("click", () => {
    const idx = TIMELINE.findIndex(t => t.plate.id === tab.dataset.plate);
    if (idx >= 0) renderBinder(idx);
  });
});
els.prev.addEventListener("click", () => renderBinder(cursor - 1));
els.next.addEventListener("click", () => renderBinder(cursor + 1));

// Smooth hand-off from Plate 01's 2026 bar into Plate 02
const binderEl = document.querySelector("#binder");
document.querySelector("#enter-binder")?.addEventListener("click", () => {
  binderEl.scrollIntoView({ behavior: "smooth", block: "start" });
  renderBinder(0, true);
});

let enteredBinderOnce = false;
new IntersectionObserver(entries => {
  for (const e of entries) {
    if (e.isIntersecting && !enteredBinderOnce) {
      enteredBinderOnce = true;
      renderBinder(0, true);
    }
  }
}, { threshold: 0.35 }).observe(binderEl);

// Keyboard navigation (ArrowLeft / ArrowRight when binder is near viewport)
window.addEventListener("keydown", e => {
  if (e.target.matches("input, textarea, select")) return;
  const r = binderEl.getBoundingClientRect();
  const inView = r.top < innerHeight * 0.75 && r.bottom > innerHeight * 0.25;
  if (!inView) return;
  if (e.key === "ArrowRight") { e.preventDefault(); renderBinder(cursor + 1); }
  else if (e.key === "ArrowLeft") { e.preventDefault(); renderBinder(cursor - 1); }
});

renderBinder(0, false);
