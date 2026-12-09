// Loads datasets, wires Plate 01 scroll and the 2026 tabbed explorer (Boroughs / Land / Labor).
// Each tab is an independent section: its Prev/Next controls and step cards stop at that tab's bounds.
import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";
import { overview } from "./chapters/overview.js?v=11";
import { snapshot } from "./chapters/snapshot.js?v=9";
import { landUse } from "./chapters/landuse.js?v=12";
import { labor } from "./chapters/labor.js?v=16";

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
    summary: "How NYC's 868,596 standing buildings and their volumes distribute across the five boroughs.",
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
        note: "Counting by structures gives the same weight to a detached house in Queens as a supertall in Manhattan.",
        meta: "",
      },
      {
        id: "volume",
        title: "Count vs. volume",
        note: "Weighing each building by size reveals how verticality reshapes the city as the smallest island holds the largest share of physical mass.",
        meta: "",
      },
    ],
  },
  landuse: {
    id: "landuse",
    title: "Land",
    summary: "What terrain lay beneath NYC's buildings, and how that land is being used today.",
    details: LAND_DETAILS,
    beats: [
      {
        id: "ground",
        title: "Pre-urban ground",
        note: "New York manufactured a large part of the ground it stands on through reclaimed shorelines, rubble fill, and filled marshes and wetland, in addition to its native geology.",
        keyHtml: `
          <span><i class="sw" style="background:#8A7E72"></i>Upland Till &amp; Bedrock</span>
          <span><i class="sw" style="background:#B59C78"></i>Outwash Plains</span>
          <span><i class="sw" style="background:#6D7A82"></i>Landfill &amp; Made Land</span>
          <span><i class="sw" style="background:#6D857B"></i>Filled Marsh</span>
        `,
        meta: "867,412 buildings matched to USDA NRCS NYC Soil Survey polygons (SSURGO).",
      },
      {
        id: "icicle",
        title: "Ground → 2026 land use",
        note: "Today, pre-urban terrain acts like an invisible zoning map where flat plains absorbed residential expansion, engineered shorelines drew commercial waterfront towers, and filled marshes were left to industry.",
        keyHtml: `
          <span><i class="sw" style="background:var(--lu-residential)"></i>Residential</span>
          <span><i class="sw" style="background:var(--lu-mixed)"></i>Mixed use</span>
          <span><i class="sw" style="background:var(--lu-commercial)"></i>Commercial</span>
          <span><i class="sw" style="background:var(--lu-institutional)"></i>Institutional</span>
          <span><i class="sw" style="background:var(--lu-industrial)"></i>Industrial &amp; Other</span>
        `,
        meta: "USDA NRCS Soil Survey × 2026 PLUTO. Click any ground layer to zoom.",
      },
    ],
  },
  labor: {
    id: "labor",
    title: "Labor",
    summary: "Who builds New York City today, and how pay divides across trades.",
    beats: [
      {
        id: "roles",
        title: "Workforce by role (2025)",
        note: "New York’s skyline is largely credited to developers and architects, but it wouldn’t be possible without the hands-on building from the trades and labourers who make up the majority of the workforce.",
        keyHtml: "",
        meta: "BLS OEWS May 2025 (NYC Metro MSA 35620). Base wages only, excluding union fringe & cash labor.",
      },
      {
        id: "wages",
        title: "Workers vs. wage portion (2025)",
        note: "Comparing workers to total wages shows a divide between the roles that claim a larger slice of payroll than their headcount, while the building trades and general labor compresses below the line.",
        keyHtml: `<div class="wage-grad-legend"><div class="wage-grad-label">Wage share vs. worker share</div><div class="wage-grad-bar"></div><div class="wage-grad-ticks"><span>−4.6%</span><span style="left:56.1%">0%</span><span>+3.6%</span></div></div>`,
        meta: "Wage portion modeled as workers × median annual wage (BLS OEWS May 2025, MSA 35620).",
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

  // Reference table
  els.tableSummary.textContent = `Reference data: ${sec.title}`;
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
