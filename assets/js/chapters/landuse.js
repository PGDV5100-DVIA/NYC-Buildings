// Plate 03 · Land before / land now: PLUTO 2002 vs latest, lot by lot (flow from old use to new use)
// Wireframe stub: draws the placeholder until the chart is built. See PLAN.md.
export function landUse(el, D, tip) {
  el.innerHTML = `<div class="wf">Plate 03 · Land before / land now: PLUTO 2002 vs latest, lot by lot (flow from old use to new use)<br><br>step: <span class="s">—</span></div>`;
  return { step(s) { el.querySelector(".s").textContent = s; } };
}
