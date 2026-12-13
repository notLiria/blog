// Photo viewer: click a gallery photo to see it large with its caption; Esc, the × or a click outside closes it.
// ← and → step through the photos of the same gallery.
(() => {
  let box, img, cap, full, list = [], at = 0, back = null;
  function build() {
    box = document.createElement("div");
    box.className = "lb"; box.hidden = true;
    box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true");
    box.innerHTML = '<button class="lb-x" aria-label="Close">×</button><button class="lb-p" aria-label="Previous">‹</button>' +
      '<button class="lb-n" aria-label="Next">›</button><figure><img alt=""><figcaption></figcaption>' +
      '<a class="lb-full" target="_blank" rel="noopener" hidden>Full size ↗</a></figure>';
    document.body.appendChild(box);
    img = box.querySelector("img"); cap = box.querySelector("figcaption"); full = box.querySelector(".lb-full");
    box.addEventListener("click", e => {
      if (e.target.closest(".lb-x") || e.target === box) close();
      else if (e.target.closest(".lb-p")) step(-1);
      else if (e.target.closest(".lb-n")) step(1);
      else if (e.target.closest(".lb-full")) return;
    });
  }
  function show(i) {
    at = (i + list.length) % list.length;
    const f = list[at];
    img.src = f.querySelector("a").href;  // the large file, not the page-size copy
    img.alt = f.querySelector("img").alt;
    cap.innerHTML = (f.querySelector("figcaption") || {}).innerHTML || "";
    full.hidden = !f.dataset.full;  // the full-size original, kept on mochi's disk
    if (f.dataset.full) full.href = f.dataset.full;
    box.classList.toggle("one", list.length < 2);
  }
  function open(fig) {
    if (!box) build();
    list = [...fig.closest(".examples").querySelectorAll("figure")];
    back = document.activeElement;
    show(list.indexOf(fig));
    box.hidden = false; document.body.classList.add("lb-on");
    box.querySelector(".lb-x").focus();
  }
  function close() {
    box.hidden = true; document.body.classList.remove("lb-on");
    if (back) back.focus();
  }
  function step(d) { show(at + d); }
  document.addEventListener("click", e => {
    const a = e.target.closest(".examples figure > a");
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault(); open(a.closest("figure"));
  });
  document.addEventListener("keydown", e => {
    if (!box || box.hidden) return;
    if (e.key === "Escape") close();
    else if (e.key === "ArrowLeft") step(-1);
    else if (e.key === "ArrowRight") step(1);
  });
})();
