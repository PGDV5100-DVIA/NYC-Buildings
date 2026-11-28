// Plate 04 · The people: construction occupations and NYC metro wages (BLS OEWS)
// Wireframe stub: draws the placeholder until the chart is built. See PLAN.md.
export function labor(el, D, tip) {
  el.innerHTML = `<div class="wf">Plate 04 · The people: construction occupations and NYC metro wages (BLS OEWS)<br><br>step: <span class="s">—</span></div>`;
  return { step(s) { el.querySelector(".s").textContent = s; } };
}
