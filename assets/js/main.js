// Loads datasets, wires Plate 01 scroll and the 2026 tabbed explorer (Boroughs / Land / Labor).
// Each tab is an independent section: its Prev/Next controls and step cards stop at that tab's bounds.
import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";
import { overview } from "./chapters/overview.js?v=12";
import { snapshot } from "./chapters/snapshot.js?v=10";
import { landUse } from "./chapters/landuse.js?v=13";
import { labor } from "./chapters/labor.js?v=17";

const tipEl = document.querySelector(".tip");
const tip = {
  show(e, html) {
    tipEl.innerHTML = html;
    tipEl.style.display = "block";
    const x = Math.min(innerWidth - tipEl.offsetWidth - 10, e.clientX + 14);
    const aboveY = e.clientY - tipEl.offsetHeight - 14;
    const y = aboveY >= 8 ? aboveY : Math.min(innerHeight - tipEl.offsetHeight - 8, e.clientY + 18);
    tipEl.style.left = Math.max(8, x) + "px";
    tipEl.style.top = Math.max(8, y) + "px";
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

// ---- Overview scroll (1880–2026) ----
const ovChart = overview(
  document.querySelector("#fig-overview"),
  ov,
  tip,
  document.querySelector("#table-overview .table-wrap")
);

const overviewEl = document.querySelector("#plate-overview");
const ovSteps = [...document.querySelectorAll("#plate-overview .step")];
let ovIdx = 0;
let ovScrollLockUntil = 0;

function activateOverviewStep(idx, { scroll = false } = {}) {
  if (!ovSteps.length) return;
  const clamped = Math.max(0, Math.min(ovSteps.length - 1, idx));
  ovIdx = clamped;
  ovSteps.forEach((s, i) => s.classList.toggle("is-active", i === clamped));
  ovChart.step(ovSteps[clamped].dataset.step);
  if (scroll) {
    ovScrollLockUntil = performance.now() + 750;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    ovSteps[clamped].scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
  }
}

window.addEventListener("wheel", () => { ovScrollLockUntil = 0; }, { passive: true });
window.addEventListener("touchstart", () => { ovScrollLockUntil = 0; }, { passive: true });

const io = new IntersectionObserver(entries => {
  if (performance.now() < ovScrollLockUntil) return;
  for (const e of entries) if (e.isIntersecting) {
    const idx = ovSteps.indexOf(e.target);
    if (idx !== -1) activateOverviewStep(idx, { scroll: false });
  }
}, { rootMargin: "-45% 0px -45% 0px" });
ovSteps.forEach(s => io.observe(s));

// ---- 2026 Tabbed Explorer: independent sections ----
const LAND_DETAILS = {
  summary: "About the 4 ground types",
  html: `
    <p><strong>Upland Till &amp; Bedrock:</strong> Glacial hills, ridges, and Manhattan schist (Upper Manhattan, the Bronx hills, and Staten Island's upland ridges).</p>
    <p><strong>Outwash Plains (Farmland):</strong> Flat, sandy glacial plains that held 19th-century market farms across Brooklyn and Queens (e.g., Flatbush, Jamaica).</p>
    <p><strong>Landfill &amp; Made Land:</strong> Reclaimed shorelines, rubble fill, coal ash, and dredge spoils (Lower Manhattan's filled slips, Battery Park City, waterfront yards).</p>
    <p><strong>Filled Marsh &amp; Wetland:</strong> Former tidal marshes, estuaries, swamps, and coastal meadows filled for urban development (Flushing, Jamaica Bay edges, Hunts Point).</p>
  `,
};

const SECTIONS = {
  snapshot: {
    id: "snapshot",
    title: "Boroughs",
    summary: "How NYC’s 868,596 standing buildings, and their physical mass, divide across the five boroughs.",
    keyClass: "key-rows",
    keyHtml: `
      <div class="key-row">
        <span><i class="sw" style="background:var(--boro-mn)"></i>Manhattan</span>
        <span><i class="sw" style="background:var(--boro-bk)"></i>Brooklyn</span>
        <span><i class="sw" style="background:var(--boro-qn)"></i>Queens</span>
      </div>
      <div class="key-row">
        <span><i class="sw" style="background:var(--boro-bx)"></i>Bronx</span>
        <span><i class="sw" style="background:var(--boro-si)"></i>Staten Island</span>
      </div>
    `,
    beats: [
      {
        id: "count",
        title: "Share of buildings",
        note: "Counting by structures gives a detached house in Queens the same weight as a Midtown supertall.",
        meta: "NYC OTI Building Footprints (2026).",
      },
      {
        id: "volume",
        title: "Count vs. volume",
        note: "Weighting each building by volume shows how verticality flips the map: the smallest borough holds the largest share of the city’s built mass.",
        meta: "NYC OTI Building Footprints (2026). Volume estimated as footprint × roof height.",
      },
    ],
  },
  landuse: {
    id: "landuse",
    title: "Land",
    summary: "What pre-urban terrain lies beneath NYC’s built volume, and how that land is used today.",
    details: LAND_DETAILS,
    beats: [
      {
        id: "ground",
        title: "Pre-urban ground",
        note: "More than a quarter of NYC’s built volume stands on manufactured ground: reclaimed shorelines, rubble fill, and filled wetlands, alongside its native geology.",
        keyHtml: `
          <span><i class="sw" style="background:#8A7E72"></i>Upland Till &amp; Bedrock</span>
          <span><i class="sw" style="background:#B59C78"></i>Outwash Plains</span>
          <span><i class="sw" style="background:#6D7A82"></i>Landfill &amp; Made Land</span>
          <span><i class="sw" style="background:#6D857B"></i>Filled Marsh</span>
        `,
        meta: "Sized by 2026 building volume. 867,412 buildings matched to USDA NYC Soil Survey polygons.",
      },
      {
        id: "icicle",
        title: "Ground → 2026 land use",
        note: "Historic terrain still acts like an invisible zoning map: flat outwash plains absorbed housing, made shorelines drew commercial towers, and filled marshes went largely to industry and infrastructure.",
        keyHtml: `
          <span><i class="sw" style="background:var(--lu-residential)"></i>Residential</span>
          <span><i class="sw" style="background:var(--lu-mixed)"></i>Mixed use</span>
          <span><i class="sw" style="background:var(--lu-commercial)"></i>Commercial</span>
          <span><i class="sw" style="background:var(--lu-institutional)"></i>Institutional</span>
          <span><i class="sw" style="background:var(--lu-industrial)"></i>Industrial &amp; Other</span>
        `,
        meta: "Sized by building volume (USDA Soil Survey × 2026 PLUTO). Click any ground layer to zoom.",
      },
    ],
  },
  labor: {
    id: "labor",
    title: "Labor",
    summary: "Who builds the NYC metro area today, and how total wages divide across roles.",
    beats: [
      {
        id: "roles",
        title: "Workforce by role (2025)",
        note: "New York’s skyline is often credited to developers and architects, yet hands-on trades and general laborers make up the bulk of the workforce.",
        keyHtml: "",
        meta: "NYC metro area (U.S. BLS, May 2025). Base wages only; excludes union fringe benefits and cash labor.",
      },
      {
        id: "wages",
        title: "Workers vs. wage share (2025)",
        note: "Comparing headcount to wage share divides the workforce in two: management, design, oversight, and heavy structural roles account for a larger slice of total wages than their headcount, while electrical, plumbing, carpentry, finishing, and general labor sit below the line.",
        keyHtml: `<div class="wage-grad-legend"><div class="wage-grad-label">Wage share minus worker share (% pts)</div><div class="wage-grad-bar"></div><div class="wage-grad-ticks"><span>−4.6% pts</span><span style="left:56.1%">0</span><span>+3.6% pts</span></div></div>`,
        meta: "Wage share modeled as workers × median annual wage (U.S. BLS, May 2025).",
      },
    ],
  },
};

const binderCharts = {
  snapshot: snapshot(document.querySelector("#fig-snapshot"), snap, tip),
  landuse: landUse(document.querySelector("#fig-landuse"), lu, tip),
  labor: labor(document.querySelector("#fig-labor"), lab, tip),
};

// Track each section's own independent beat index
const beatState = { snapshot: 0, landuse: 0, labor: 0 };
let activeSection = "snapshot";

const els = {
  heading: document.querySelector("#binder-heading"),
  summary: document.querySelector("#binder-summary"),
  beats: document.querySelector("#binder-beats"),
  key: document.querySelector("#binder-key"),
  meta: document.querySelector("#binder-meta"),
  details: document.querySelector("#binder-details"),
  detailsSummary: document.querySelector("#binder-details-summary"),
  detailsBody: document.querySelector("#binder-details-body"),
  tableSummary: document.querySelector("#table-binder-summary"),
  tableWrap: document.querySelector("#table-binder-wrap"),
};

function renderSection(sectionId, beatIdx = beatState[sectionId], animateFromBar = false) {
  const prevSec = activeSection;
  activeSection = sectionId;
  const sec = SECTIONS[sectionId];
  const clamped = Math.max(0, Math.min(sec.beats.length - 1, beatIdx));
  beatState[sectionId] = clamped;
  const beat = sec.beats[clamped];

  els.heading.textContent = sec.title;
  els.summary.textContent = sec.summary;

  // Render clickable step cards
  els.beats.innerHTML = sec.beats.map((b, i) => `
    <button type="button" class="step-card${i === clamped ? " is-active" : ""}" data-bi="${i}" role="tab" aria-selected="${i === clamped}">
      <div class="step-card-head">
        <span class="step-card-title">${b.title}</span>
      </div>
      <div class="step-card-body">${b.note}</div>
    </button>
  `).join("");
  els.beats.querySelectorAll(".step-card").forEach(btn =>
    btn.addEventListener("click", () => renderSection(sectionId, Number(btn.dataset.bi)))
  );

  // Legend
  const keyHtml = beat.keyHtml !== undefined ? beat.keyHtml : (sec.keyHtml || "");
  els.key.className = `binder-key key${sec.keyClass && beat.keyHtml === undefined ? " " + sec.keyClass : ""}`;
  els.key.innerHTML = keyHtml;

  // Under-legend extra info & expandable methods / categories
  els.meta.textContent = beat.meta || "";
  const det = beat.details || sec.details || null;
  if (det) {
    if (els.detailsSummary.textContent !== det.summary) {
      els.details.open = false;
      els.detailsSummary.textContent = det.summary;
      els.detailsBody.innerHTML = det.html;
    }
    els.details.hidden = false;
  } else {
    els.details.open = false;
    els.details.hidden = true;
  }

  // Active folder tab & chart panel
  document.querySelectorAll(".folder-tab").forEach(tab => {
    const on = tab.dataset.plate === sectionId;
    tab.classList.toggle("is-active", on);
    tab.setAttribute("aria-selected", String(on));
  });
  document.querySelectorAll(".binder-panel").forEach(panel => {
    panel.classList.toggle("is-active", panel.dataset.plate === sectionId);
  });

  // Data & methods drawer
  els.tableSummary.textContent = `Data & methods: ${sec.title}`;
  const chart = binderCharts[sectionId];
  if (chart) {
    chart.step(beat.id, { fromBar: animateFromBar, tabSwitch: prevSec !== sectionId });
    els.tableWrap.innerHTML = chart.tableHtml ? chart.tableHtml() : "";
  }
  tip.hide();
}

// Top elevated folder tabs
document.querySelectorAll(".folder-tab").forEach(tab => {
  tab.addEventListener("click", () => {
    enteredOnce = true;
    renderSection(tab.dataset.plate, beatState[tab.dataset.plate]);
  });
});

// Smooth hand-off from 2026 bar into Boroughs
const binderEl = document.querySelector("#binder");
let enteredOnce = false;
document.querySelector("#enter-binder")?.addEventListener("click", () => {
  enteredOnce = true;
  binderEl.scrollIntoView({ behavior: "smooth", block: "start" });
  renderSection("snapshot", 0, true);
});

new IntersectionObserver(entries => {
  for (const e of entries) {
    if (e.isIntersecting && !enteredOnce) {
      enteredOnce = true;
      renderSection("snapshot", 0, true);
    }
  }
}, { threshold: 0.3 }).observe(binderEl);

// Keyboard arrows step smoothly between Overview scroll steps or within the active 2026 tab
window.addEventListener("keydown", e => {
  if (e.target.matches("input, textarea, select") || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;

  const midY = innerHeight * 0.5;
  const bRect = binderEl.getBoundingClientRect();
  const ovRect = overviewEl ? overviewEl.getBoundingClientRect() : null;

  if (bRect.top <= midY && bRect.bottom >= innerHeight * 0.25) {
    e.preventDefault();
    const delta = e.key === "ArrowRight" ? 1 : -1;
    renderSection(activeSection, beatState[activeSection] + delta);
  } else if (ovRect && bRect.top > midY && ovRect.bottom > 0) {
    e.preventDefault();
    if (e.key === "ArrowRight") {
      if (ovIdx < ovSteps.length - 1) {
        activateOverviewStep(ovIdx + 1, { scroll: true });
      } else {
        enteredOnce = true;
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        binderEl.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
        renderSection("snapshot", 0, true);
      }
    } else if (ovIdx > 0) {
      activateOverviewStep(ovIdx - 1, { scroll: true });
    }
  }
});

renderSection("snapshot", 0, false);
