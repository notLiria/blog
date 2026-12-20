/* Search, on every page.
   search.html: loads search.json (the text of every section, model, pattern and topic page, written by build_site.py)
   once, then finds the words as you type, in the browser. Every word must appear in a paragraph (or its heading or page
   title); "quotes" keep a phrase together. Case, accents (pinyin tones) and curly quotes are ignored.
   Other pages: a result opens page.html?hl=<words>#<heading>; the words are marked there and the first one under that
   heading is scrolled to, with a small bar to step through them. "/" jumps to the search box. */
(() => {
  // lower case, tone marks and accents off, curly quotes and dashes plain; keeps the length, so places line up
  const one = new Map();
  const fold1 = ch => {
    let c = one.get(ch);
    if (c === undefined) {
      c = ch.normalize('NFD').replace(/[̀-ͯ]/g, '');
      if (c.length !== ch.length) c = ch;
      one.set(ch, c);
    }
    return c;
  };
  const fold = s => {
    let l = s.toLowerCase();
    if (l.length !== s.length) l = [...s].map(ch => { const x = ch.toLowerCase(); return x.length === ch.length ? x : ch; }).join('');
    return l.replace(/[À-ɏḀ-ỿ]/g, fold1).replace(/[‘’ʼ]/g, "'").replace(/[“”]/g, '"').replace(/[‐-―]/g, '-');
  };
  const terms = q => {
    const out = [];
    q.replace(/"([^"]+)"|(\S+)/g, (_, ph, w) => { const t = fold((ph || w).trim()); if (t) out.push(t); });
    return [...new Set(out)];
  };
  const escH = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const count = (hay, t) => { let n = 0, i = 0; while ((i = hay.indexOf(t, i)) !== -1 && n < 20) { n++; i += t.length; } return n; };

  // "/" focuses the box in the header (or the search page's own box)
  addEventListener('keydown', e => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)) return;
    const box = document.getElementById('q') || document.querySelector('form.hq input');
    if (box) { e.preventDefault(); box.focus(); box.select(); }
  });

  const res = document.getElementById('sres');
  if (res) searchPage(); else markPage();

  function searchPage() {
    const box = document.getElementById('q'), stat = document.getElementById('sstat');
    const hq = document.querySelector('form.hq'); if (hq) hq.hidden = true;
    let pages = null, flat = null, timer = 0, shown = 40;
    box.value = new URLSearchParams(location.search).get('q') || '';
    // the gzipped copy, unpacked here, is a third of the size; search.json if the browser cannot unpack it
    const load = () => (typeof DecompressionStream === 'function'
      ? fetch('search.json.gz').then(r => { if (!r.ok) throw r; return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json(); })
      : Promise.reject()).catch(() => fetch('search.json').then(r => r.json()));
    load().then(p => {
      pages = p;
      for (const pg of pages) { pg.ft = fold(pg.t); pg.fh = pg.h.map(h => fold(h[1])); }
      flat = [];
      pages.forEach((pg, pi) => pg.b.forEach(([hi, text], bi) => flat.push({ pi, hi, bi, text, f: fold(text) })));
      run();
    }).catch(() => { stat.textContent = 'Could not load the search text (search.json).'; });
    box.addEventListener('input', () => { clearTimeout(timer); shown = 40; timer = setTimeout(run, 60); });
    res.addEventListener('click', e => {
      const more = e.target.closest('button.smore');
      if (more) { more.parentElement.querySelectorAll('.snip[hidden]').forEach(s => { s.hidden = false; }); more.remove(); }
      const all = e.target.closest('button.sall');
      if (all) { shown += 40; run(); }
    });

    function snippet(text, f, ts) {
      let at = Infinity;
      for (const t of ts) { const i = f.indexOf(t); if (i !== -1 && i < at) at = i; }
      if (at === Infinity) at = 0;
      let a = Math.max(0, at - 90), z = Math.min(text.length, at + 170);
      if (a > 0) { const sp = text.indexOf(' ', a); if (sp !== -1 && sp < at) a = sp + 1; }
      if (z < text.length) { const sp = text.lastIndexOf(' ', z); if (sp > at + 20) z = sp; }
      // mark every term in the window, longest first, without overlaps
      const fw = f.slice(a, z), marks = [];
      for (const t of [...ts].sort((x, y) => y.length - x.length)) {
        let i = 0;
        while ((i = fw.indexOf(t, i)) !== -1) {
          if (!marks.some(([s, e]) => i < e && i + t.length > s)) marks.push([i, i + t.length]);
          i += t.length;
        }
      }
      marks.sort((x, y) => x[0] - y[0]);
      const tw = text.slice(a, z);
      let o = a > 0 ? '… ' : '', k = 0;
      for (const [s, e] of marks) { o += escH(tw.slice(k, s)) + '<mark>' + escH(tw.slice(s, e)) + '</mark>'; k = e; }
      return o + escH(tw.slice(k)) + (z < text.length ? ' …' : '');
    }

    function run() {
      if (!flat) return;
      const q = box.value.trim();
      history.replaceState(null, '', q ? '?q=' + encodeURIComponent(q) : location.pathname);
      document.title = q ? q + ' · Search' : 'Search';
      const tagq = [];
      const words = q.replace(/(^|\s)tag:(\S+)/gi, (_, sp, v) => { tagq.push(fold(v)); return sp; }).trim();
      const ts = terms(words);
      if (!ts.length && !tagq.length) { res.innerHTML = ''; stat.textContent = `Search ${flat.length.toLocaleString()} paragraphs on ${pages.length} pages. Add tag:circular (or any tag) to keep to one tag.`; return; }
      const t0 = performance.now();
      const allowed = tagq.length ? new Set(pages.map((pg, i) => tagq.every(t => (pg.g || []).some(g => g === t || g.endsWith('-' + t))) ? i : -1).filter(i => i >= 0)) : null;
      const whole = fold(words.replace(/"/g, ''));
      const hits = new Map();
      if (!ts.length) {
        for (const i of allowed) { const b = flat.find(x => x.pi === i); if (b) hits.set(i, { pi: i, best: 0, bs: [[0, b]] }); }
      }
      for (const b of ts.length ? flat : []) {
        if (allowed && !allowed.has(b.pi)) continue;
        const pg = pages[b.pi], fh = pg.fh[b.hi] || '';
        let inText = 0, ok = true, score = 0;
        for (const t of ts) {
          const n = count(b.f, t);
          if (n) { inText++; score += Math.min(n, 5); }
          else if (fh.includes(t)) score += 2;
          else if (pg.ft.includes(t)) score += 1;
          else { ok = false; break; }
        }
        if (!ok || !inText) continue;
        for (const t of ts) { if (fh.includes(t)) score += 3; if (pg.ft.includes(t)) score += 4; }
        if (ts.length > 1 && b.f.includes(whole)) score += 6;
        let h = hits.get(b.pi);
        if (!h) hits.set(b.pi, h = { pi: b.pi, best: 0, bs: [] });
        h.bs.push([score, b]);
        if (score > h.best) h.best = score;
      }
      const ranked = [...hits.values()].map(h => ({ ...h, rank: h.best + Math.log2(1 + h.bs.length) })).sort((x, y) => y.rank - x.rank || pages[x.pi].t.localeCompare(pages[y.pi].t));
      const nb = ranked.reduce((s, h) => s + h.bs.length, 0);
      const ms = performance.now() - t0;
      stat.textContent = ranked.length
        ? `${nb.toLocaleString()} paragraph${nb === 1 ? '' : 's'} on ${ranked.length} page${ranked.length === 1 ? '' : 's'} (${ms < 1 ? '<1' : Math.round(ms)} ms)`
        : `Nothing found for ${q}.`;
      if (!ts.length && ranked.length) stat.textContent = `${ranked.length} page${ranked.length === 1 ? '' : 's'} tagged ${tagq.join(' + ')}`;
      const kind = { sections: 'Reading', models: '3D model', patterns: 'Pattern', topics: 'Topic' };
      const hl = encodeURIComponent(words);
      let o = '';
      for (const h of ranked.slice(0, shown)) {
        const pg = pages[h.pi];
        h.bs.sort((x, y) => y[0] - x[0] || x[1].bi - y[1].bi);
        const snips = h.bs.slice(0, 30).map(([, b], k) => {
          const hd = pg.h[b.hi] || ['', ''];
          const url = `${pg.u}?hl=${hl}${hd[0] ? '#' + hd[0] : ''}`;
          return `<a class="snip" href="${url}"${k >= 3 ? ' hidden' : ''}>${hd[1] && hd[1] !== pg.t ? `<b>${escH(hd[1])}</b>` : ''}<span>${snippet(b.text, b.f, ts)}</span></a>`;
        }).join('');
        const extra = h.bs.length - 3;
        o += `<section class="shit"><h2><a href="${pg.u}?hl=${hl}">${escH(pg.t)}</a><small>${kind[pg.k] || ''}</small></h2>${snips}` +
             (extra > 0 ? `<button class="smore" type="button">${Math.min(extra, 27)} more on this page${h.bs.length > 30 ? ' (of ' + (h.bs.length - 3) + ')' : ''}</button>` : '') + '</section>';
      }
      if (ranked.length > shown) o += `<button class="sall" type="button">Show more pages (${ranked.length - shown} left)</button>`;
      res.innerHTML = o;
    }
  }

  function markPage() {
    const q = new URLSearchParams(location.search).get('hl');
    const root = document.querySelector('main');
    if (!q || !root) return;
    const ts = terms(q).sort((x, y) => y.length - x.length);
    if (!ts.length) return;
    const nodes = [], walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: n => n.parentElement.closest('script,style,svg,aside,nav,button,select,textarea,.plate') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
    });
    while (walk.nextNode()) nodes.push(walk.currentNode);
    const marks = [];
    for (const n of nodes) {
      const s = n.nodeValue, f = fold(s), cuts = [];
      for (const t of ts) {
        let i = 0;
        while ((i = f.indexOf(t, i)) !== -1) {
          if (!cuts.some(([a, b]) => i < b && i + t.length > a)) cuts.push([i, i + t.length]);
          i += t.length;
        }
      }
      if (!cuts.length) continue;
      cuts.sort((x, y) => x[0] - y[0]);
      const frag = document.createDocumentFragment();
      let k = 0;
      for (const [a, b] of cuts) {
        frag.append(s.slice(k, a));
        const m = document.createElement('mark'); m.className = 'hl'; m.textContent = s.slice(a, b);
        frag.append(m); marks.push(m); k = b;
      }
      frag.append(s.slice(k));
      n.replaceWith(frag);
    }
    if (!marks.length) return;
    // start at the first mark under the heading the result came from
    const head = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    let cur = head ? marks.findIndex(m => head.compareDocumentPosition(m) & Node.DOCUMENT_POSITION_FOLLOWING) : 0;
    if (cur < 0) cur = 0;
    const bar = document.createElement('div');
    bar.className = 'hlbar';
    bar.innerHTML = `<span></span><button type="button" data-d="-1" aria-label="Previous">↑</button><button type="button" data-d="1" aria-label="Next">↓</button>` +
                    `<a href="../search.html?q=${encodeURIComponent(q)}">Results</a><button type="button" data-x aria-label="Clear">✕</button>`;
    document.body.append(bar);
    const go = (i, smooth) => {
      marks[cur]?.classList.remove('cur');
      cur = (i + marks.length) % marks.length;
      marks[cur].classList.add('cur');
      marks[cur].scrollIntoView({ block: 'center', behavior: smooth ? 'smooth' : 'auto' });
      bar.querySelector('span').textContent = `${cur + 1} / ${marks.length}`;
    };
    bar.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.x !== undefined) {
        for (const m of marks) m.replaceWith(m.textContent);
        root.normalize(); bar.remove();
        history.replaceState(null, '', location.pathname + location.hash);
      } else go(cur + +b.dataset.d, true);
    });
    // after the page has laid out (photos, footnotes), so the scroll lands
    requestAnimationFrame(() => setTimeout(() => go(cur, false), 50));
  }
})();
