// Buttons rendered as HTML strings call the app through data attributes, not inline handlers
// (the CSP allows no inline script):  <button data-run="StudioModalView.openClientModal" data-args='["id"]'>
const TARGETS = new Set(["StudioModalView", "StudioNotifications"]);

document.addEventListener("click", event => {
    const el = event.target.closest?.("[data-run]");
    if (!el) return;
    const [target, method] = el.dataset.run.split(".");
    const fn = TARGETS.has(target) ? globalThis[target]?.[method] : null;
    if (typeof fn !== "function") return;
    event.preventDefault();
    let args = [];
    try { args = el.dataset.args ? JSON.parse(el.dataset.args) : []; } catch { args = []; }
    fn.apply(globalThis[target], args);
});
