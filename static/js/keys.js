// keys.js -- a few keyboard shortcuts for people who live on the keyboard.
//   j k  scroll · gg G  top, bottom · g p/r/c/l/h  go to a page · ?  list
// Nothing on the page depends on this file.
(() => {
  "use strict";
  const go = { h: "/", p: "/projects/", r: "/research/", c: "/cv/", l: "/leo/", o: "/colophon/" };
  const dialog = document.getElementById("keys");
  const smooth = () => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");
  let g = false, timer;

  addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const t = e.target;
    if (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(t.tagName)) return;
    const k = e.key;

    if (g) {
      g = false; clearTimeout(timer);
      if (k === "g") scrollTo({ top: 0, behavior: smooth() });
      else if (go[k]) location.href = go[k];
      return;
    }
    if (k === "j") scrollBy({ top: 90, behavior: smooth() });
    else if (k === "k") scrollBy({ top: -90, behavior: smooth() });
    else if (k === "G") scrollTo({ top: document.body.scrollHeight, behavior: smooth() });
    else if (k === "g") { g = true; timer = setTimeout(() => (g = false), 1200); }
    else if (k === "?" && dialog?.showModal) { e.preventDefault(); dialog.open ? dialog.close() : dialog.showModal(); }
  });

  dialog?.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
})();
