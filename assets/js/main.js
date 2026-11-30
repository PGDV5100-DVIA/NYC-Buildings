// Loads datasets, wires Plate 01 scroll and the 2026 tabbed explorer (Boroughs / Land / Labor).
// Each tab is an independent section: its Prev/Next controls and step cards stop at that tab's bounds.
import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";
import { overview } from "./chapters/overview.js?v=9";
import { snapshot } from "./chapters/snapshot.js?v=8";
import { landUse } from "./chapters/landuse.js?v=8";
import { labor } from "./chapters/labor.js?v=10";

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

// ---- Overview scroll (1880–2026) ----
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

// ---- 2026 Tabbed Explorer: independent sections ----
const KEY_TIPS = {
  "const-labor": `<b>Construction labor (All trades · BLS SOC 47-0000)</b><br>` +
    `<span class="tip-desc">Combined hourly wages across all construction and extraction trades: electricians, carpenters, plumbers, masons, ironworkers, equipment operators, painters, roofers, concrete finishers, laborers, and site supervisors.</span>`,
};

const LAND_DETAILS = {
  summary: "About the 4 ground types",
  html: `
    <p><strong>Upland Till &amp; Bedrock</strong> — Glacial hills, ridges, and Manhattan schist (Upper Manhattan, the Bronx hills, and Staten Island's upland ridges).</p>
    <p><strong>Outwash Plains (Farmland)</strong> — Flat, sandy glacial plains that held 19th-century market farms across Brooklyn and Queens (e.g., Flatbush, Jamaica).</p>
    <p><strong>Landfill &amp; Made Land</strong> — Reclaimed shorelines, rubble fill, coal ash, and dredge spoils (Lower Manhattan's filled slips, Battery Park City, waterfront yards).</p>
    <p><strong>Filled Marsh &amp; Wetland</strong> — Former tidal marshes, estuaries, swamps, and coastal meadows filled for urban development (Flushing, Jamaica Bay edges, Hunts Point).</p>
  `,
};

const LABOR_METHODS = {
  summary: "Methods & data sources",
  html: `
    <p><strong>Why separate panels in real 2026$?</strong> Building costs ($), hourly wages ($/hr), and material price indexes use different native units. Stacking them on one shared timeline in their own inflation-adjusted units (via BLS CPI-U) avoids forcing an arbitrary crossover year.</p>
    <p><strong>All building costs (ENR CCI):</strong> Engineering News-Record's 20-city index prices a fixed basket of 200 hrs union labor (including fringe) plus structural steel, Portland cement, and lumber (1913 = $100 nominal), converted to 2026 dollars via CPI-U.</p>
    <p><strong>Construction labor:</strong> All construction &amp; extraction trades (BLS SOC 47-0000: electricians, carpenters, plumbers, masons, ironworkers, equipment operators, painters, roofers, finishers, laborers, and supervisors). Base hourly wages only (excluding union fringe) from BLS Building Trades (1907–1970), FRED CES (1990–2010), and BLS OEWS NYC Metro (2025), adjusted to 2026$/hr.</p>
    <p><strong>Material costs:</strong> BLS Producer Price Index for Construction Materials (FRED <code>WPUSI012011</code>, 1947–2025) spliced at the 1947–1951 overlap with NBER/BLS Wholesale Building Materials (<code>M0468AUSM336NNBR</code>, 1907–1951), adjusted for CPI-U inflation and shown as a percentage of 2025 real material prices.</p>
  `,
};

const SECTIONS = {
  snapshot: {
    id: "snapshot",
    title: "Boroughs",
    summary: "How NYC's 868,596 standing buildings—and their total volume—distribute across the five boroughs.",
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
        note: "Queens (38.5%) and Brooklyn (31.7%) hold over two-thirds of NYC's standing buildings, while Manhattan accounts for 5.1%.",
        meta: "",
      },
      {
        id: "volume",
        title: "Count vs. volume",
        note: "Measured by volume, Manhattan jumps from 5.1% of buildings to 33.8% of total space, while Queens drops from 38.5% to 22.9%.",
        meta: "",
      },
    ],
  },
  landuse: {
    id: "landuse",
    title: "Land",
    summary: "What pre-urban terrain lay beneath NYC's buildings and how that ground is used today.",
    details: LAND_DETAILS,
    beats: [
      {
        id: "ground",
        title: "Pre-urban ground",
        note: "Over half of NYC's building volume rests on upland glacial till and bedrock (59.1%), while 26.0% stands on landfill or filled marsh.",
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
        note: "Former farmland became 74.3% residential; landfill became 45.2% commercial and mixed use; filled marshes became 43.4% industrial and other.",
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
    summary: "Who builds New York City today, how pay divides across roles, and how wages compare with building costs since 1907.",
    beats: [
      {
        id: "roles",
        title: "Workforce by role (2025)",
        note: "295,200 NYC metro construction workers across nine role groups, ordered top to bottom by median wage (highest to lowest) to connect into the wage view.",
        keyHtml: "",
        meta: "1 tile ≈ 2,952 workers · BLS OEWS May 2025 (NYC Metro MSA 35620). Base wages only, excluding union fringe & cash labor.",
      },
      {
        id: "wages",
        title: "Workers vs. wage portion (2025)",
        note: "Laborers are 17.2% of workers but earn 12.6% of total wages ($61k median); construction managers are 4.1% of workers and 7.7% of wages ($158k).",
        keyHtml: `<div class="wage-grad-legend"><div class="wage-grad-label">Median annual wage (ordered top → bottom)</div><div class="wage-grad-bar"></div><div class="wage-grad-ticks"><span>$61k</span><span style="left:19.4%">$80k</span><span style="left:42.1%">$102k</span><span>$158k</span></div></div>`,
        meta: "Wage portion modeled as workers × median annual wage · BLS OEWS May 2025, MSA 35620.",
      },
      {
        id: "history",
        title: "Building cost vs. labor & materials (1907–2025)",
        note: "In real 2026 dollars, total building costs climbed steadily to $14.4k (4.3× 1913) and material prices stayed near a flat band, while real hourly construction wages peaked at $53/hr in 1970 and fell to $38/hr.",
        keyHtml: `
          <span><i class="sw-line" style="color:#C85A32"></i>All building costs (ENR)</span>
          <span class="key-tip" data-key-tip="const-labor" tabindex="0"><i class="sw-line" style="color:#3E5F7A"></i>Construction labor (all trades)</span>
          <span><i class="sw-line" style="color:#8A7E72"></i>Material costs (BLS PPI)</span>
        `,
        meta: "",
        details: LABOR_METHODS,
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
  els.key.querySelectorAll("[data-key-tip]").forEach(el => {
    const html = KEY_TIPS[el.dataset.keyTip];
    if (!html) return;
    el.addEventListener("pointerenter", e => tip.show(e, html));
    el.addEventListener("pointermove", e => tip.show(e, html));
    el.addEventListener("pointerleave", tip.hide);
    el.addEventListener("focus", () => {
      const r = el.getBoundingClientRect();
      tip.show({ clientX: r.right, clientY: r.top }, html);
    });
    el.addEventListener("blur", tip.hide);
  });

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
  els.tableSummary.textContent = `Reference data · ${sec.title}`;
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

// Keyboard arrows step within the active section (stops at section bounds)
window.addEventListener("keydown", e => {
  if (e.target.matches("input, textarea, select")) return;
  const r = binderEl.getBoundingClientRect();
  if (!(r.top < innerHeight * 0.75 && r.bottom > innerHeight * 0.25)) return;
  if (e.key === "ArrowRight") { e.preventDefault(); renderSection(activeSection, beatState[activeSection] + 1); }
  else if (e.key === "ArrowLeft") { e.preventDefault(); renderSection(activeSection, beatState[activeSection] - 1); }
});

renderSection("snapshot", 0, false);
