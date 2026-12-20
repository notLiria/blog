// Photo viewer: click a gallery photo to see it large with its caption; Esc, the × or a click outside closes it.
// ← and → step through the photos of the same gallery.
(() => {
  let box, img, cap, full, list = [], at = 0, back = null, turn = 0;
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
  function put(src, n, miss) {
    const ready = () => { if (n === turn && img.currentSrc === src && img.naturalWidth) box.classList.remove("wait"); };
    img.onload = ready;
    img.onerror = miss;
    img.src = src;
    if (img.complete) ready();
  }
  function show(i) {
    at = (i + list.length) % list.length;
    const f = list[at], a = f.querySelector(":scope > a"), small = a.querySelector("img"), n = ++turn;
    const [w, h] = (f.dataset.wh || "").split("x");
    box.classList.add("wait");
    img.alt = small.alt;
    img.classList.toggle("sized", !!h);
    img.style.setProperty("--w", w || 1);
    img.style.setProperty("--h", h || 1);
    let misses = 0;
    const miss = () => { if (n === turn && ++misses === 2) box.classList.remove("wait"); };
    put(small.currentSrc || small.src, n, miss);
    const large = new Image();
    large.onload = () => { if (n === turn) put(large.src, n, miss); };
    large.onerror = miss;
    large.src = a.href;
    cap.innerHTML = (f.querySelector("figcaption") || {}).innerHTML || "";
    full.hidden = !f.dataset.full;  // the full-size original, kept on mochi's disk
    if (f.dataset.full) full.href = f.dataset.full;
    box.classList.toggle("one", list.length < 2);
  }
  function open(fig) {
    if (!box) build();
    list = [...fig.closest(".examples").querySelectorAll("figure")].filter(f => f.querySelector(":scope > a > img"));
    back = document.activeElement;
    show(list.indexOf(fig));
    box.hidden = false; document.body.classList.add("lb-on");
    box.querySelector(".lb-x").focus();
  }
  function close() {
    turn++;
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
