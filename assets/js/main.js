// Loads the data, wires each plate's scroll steps to its chart.
import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";
import { overview } from "./chapters/overview.js";
import { snapshot } from "./chapters/snapshot.js";
import { landUse } from "./chapters/landuse.js";
import { labor } from "./chapters/labor.js";

const tipEl = document.querySelector(".tip");
const tip = {
  show(e, html) {
    tipEl.innerHTML = html; tipEl.style.display = "block";
    tipEl.style.left = Math.min(innerWidth - tipEl.offsetWidth - 8, e.clientX + 14) + "px";
    tipEl.style.top = Math.max(8, e.clientY - tipEl.offsetHeight - 12) + "px";
  },
  hide() { tipEl.style.display = "none"; },
};

const [ov, snap] = await Promise.all([d3.json("data/overview.json"), d3.json("data/snapshot.json")]);
const charts = {
  overview: overview(document.querySelector("#fig-overview"), ov, tip),
  snapshot: snapshot(document.querySelector("#fig-snapshot"), snap, tip),
  landuse: landUse(document.querySelector("#fig-landuse"), null, tip),
  labor: labor(document.querySelector("#fig-labor"), null, tip),
};

// Each .step has data-chart and data-step; the one crossing mid-screen drives its chart.
const io = new IntersectionObserver(entries => {
  for (const e of entries) if (e.isIntersecting) {
    document.querySelectorAll(".step.is-active").forEach(s => s.classList.remove("is-active"));
    e.target.classList.add("is-active");
    charts[e.target.dataset.chart]?.step(e.target.dataset.step);
  }
}, { rootMargin: "-50% 0px -50% 0px" });
document.querySelectorAll(".step").forEach(s => io.observe(s));
