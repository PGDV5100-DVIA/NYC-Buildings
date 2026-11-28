// Plate 02 · 2026 pictorial: 1 unit = 1,000 buildings, ordered by era, then regrouped by borough; Step 3 resizes units by volume
// Wireframe stub: draws the placeholder until the chart is built. See PLAN.md.
export function snapshot(el, D, tip) {
  el.innerHTML = `<div class="wf">Plate 02 · 2026 pictorial: 1 unit = 1,000 buildings, ordered by era, then regrouped by borough; Step 3 resizes units by volume<br><br>step: <span class="s">—</span></div>`;
  return { step(s) { el.querySelector(".s").textContent = s; } };
}
