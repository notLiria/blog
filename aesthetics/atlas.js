/* Atlas viewer: one model's pieces in 3D, with explode, a section plane, labels and a parts list.
   mountViewer(root, data, opts) — data is a model JSON written by build_models.py (pieces with base64 triangles).
   opts: {compact: true} hides the controls (index hero), {explode: 0..1}, {labels: bool}, {spin: bool}. */
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';

const WOOD = ['#c99a62', '#a97445', '#ddb680', '#b8844f', '#cfa06a', '#9c6a3d', '#e2c391', '#bd8c58'];
const KIND = {key: '#5e3d24', stone: '#b9b2a6', ghost: '#d9d1c4'};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const dec = b => { const s = atob(b), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new Float32Array(u.buffer); };

const EYE = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';
const EYE_OFF = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="1.8" opacity=".55"/><path d="M4 4l16 16" stroke="currentColor" stroke-width="1.8"/></svg>';

export function mountViewer(root, data, opts = {}) {
  const compact = !!opts.compact;
  root.classList.add('av');
  if (compact) root.classList.add('av-compact');
  root.innerHTML = `
    <div class="av-stage"><canvas></canvas><div class="av-labels"></div>
      <div class="av-hint">Drag to turn, scroll or pinch to zoom, tap a part.</div></div>
    ${compact ? '' : `<div class="av-bar">
      <div class="av-ctl av-ex"><button type="button" class="av-play">Take apart</button>
        <input type="range" class="av-explode" min="0" max="1" step="0.01" value="0" aria-label="Explode"></div>
      <div class="av-ctl av-sec"><label>Section <select class="av-axis">
          <option value="">off</option><option value="x">across x</option><option value="y">across y</option><option value="z">level z</option></select></label>
        <input type="range" class="av-cut" min="0" max="1" step="0.005" value="0.5" aria-label="Section position" disabled>
        <label class="av-chk"><input type="checkbox" class="av-flip" disabled> flip</label></div>
      <div class="av-ctl"><label class="av-chk"><input type="checkbox" class="av-lab" checked> labels</label>
        <button type="button" class="av-reset">Reset</button></div>
    </div>
    <aside class="av-parts"><div class="av-info"></div><ol class="av-list"></ol></aside>`}`;
  const $ = s => root.querySelector(s);
  const stage = $('.av-stage'), canvas = $('canvas'), labelLayer = $('.av-labels');

  const renderer = new THREE.WebGLRenderer({canvas, antialias: true, alpha: true});
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.localClippingEnabled = true;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 1e5); cam.up.set(0, 0, 1); cam.position.set(1, -1, 1);
  const ctl = new OrbitControls(cam, canvas); ctl.enableDamping = true; ctl.dampingFactor = 0.12;
  scene.add(new THREE.HemisphereLight(0xfff6e8, 0x5a4a3a, 1.9));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(0.6, -0.9, 1.4); scene.add(sun);
  const fill = new THREE.DirectionalLight(0xdfe8ff, 0.7); fill.position.set(-1, 0.6, 0.3); scene.add(fill);

  const B = data.box, lo = new THREE.Vector3(B[0], B[1], B[2]), hi = new THREE.Vector3(B[3], B[4], B[5]);
  let maxEx = 0; data.pieces.forEach(p => { maxEx = Math.max(maxEx, Math.hypot(...p.explode)); });
  // frame the assembled and the taken-apart model together
  const U = new THREE.Box3(lo.clone(), hi.clone());
  data.pieces.forEach(p => { const e = new THREE.Vector3(...p.explode); U.expandByPoint(new THREE.Vector3(...p.lo).add(e)); U.expandByPoint(new THREE.Vector3(...p.hi).add(e)); });
  const ctr = U.getCenter(new THREE.Vector3()), R = U.getSize(new THREE.Vector3()).length() / 2;
  const plane = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0);
  const clip = [];

  const items = data.pieces.map((p, k) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(dec(p.pos), 3));
    g.computeVertexNormals();
    const col = new THREE.Color(KIND[p.kind] || WOOD[p.tone % WOOD.length]);
    const ghost = p.kind === 'ghost';
    const mat = new THREE.MeshStandardMaterial({color: col, roughness: 0.78, metalness: 0, clippingPlanes: clip,
      transparent: ghost, opacity: ghost ? 0.35 : 1, depthWrite: !ghost, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1});
    const cap = new THREE.MeshBasicMaterial({color: col.clone().multiplyScalar(0.62), side: THREE.BackSide, clippingPlanes: clip});
    const grp = new THREE.Group();
    const mesh = new THREE.Mesh(g, mat); grp.add(mesh);
    if (!ghost) grp.add(new THREE.Mesh(g, cap));
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(g, 28),
      new THREE.LineBasicMaterial({color: 0x3b2a1c, transparent: true, opacity: ghost ? 0.15 : 0.55, clippingPlanes: clip}));
    grp.add(edges);
    mesh.userData.k = k;
    scene.add(grp);
    const key = `${p.zh}|${p.en}`;
    return {p, k, grp, mesh, mat, edges, key, c: new THREE.Vector3(...p.c), ex: new THREE.Vector3(...p.explode), base: col.clone()};
  });

  // labels: one per piece marked label (repeats are unlabelled)
  const svgNS = 'http://www.w3.org/2000/svg', lead = document.createElementNS(svgNS, 'svg');
  lead.setAttribute('class', 'av-lead'); labelLayer.appendChild(lead);
  const labels = items.filter(it => it.p.label && it.p.kind !== 'ghost').map(it => {
    const el = document.createElement('div'); el.className = 'av-tag';
    el.innerHTML = `<b>${esc(it.p.zh)}</b><span>${esc(it.p.en)}</span>`;
    el.onclick = () => select(it.key);
    labelLayer.appendChild(el);
    const ln = document.createElementNS(svgNS, 'path'); lead.appendChild(ln);
    return {it, el, ln, w: 0};
  });

  // parts list: grouped by name; the eye on a row hides or shows that part's label
  const hiddenLab = new Set();
  const groups = [];
  items.forEach(it => { let g = groups.find(x => x.key === it.key); if (!g) groups.push(g = {key: it.key, items: [], p: it.p}); g.items.push(it); if (!g.p.role && it.p.role) g.p = it.p; });
  if (!compact) {
    $('.av-list').innerHTML = groups.map((g, i) => `<li data-i="${i}" tabindex="0"><span class="sw" style="background:${'#' + g.items[0].base.getHexString()}"></span>
      <span class="nm"><b>${esc(g.p.zh)}</b> <i>${esc(g.p.py)}</i><br>${esc(g.p.en)}${g.items.length > 1 ? ` <em>×${g.items.length}</em>` : ''}</span>${labels.some(l => l.it.key === g.key)
        ? `<button class="av-eye" type="button" aria-pressed="true" title="Hide this label" aria-label="Hide the ${esc(g.p.en)} label">${EYE}</button>` : ''}</li>`).join('');
    root.querySelectorAll('.av-list li').forEach(li => {
      const g = groups[+li.dataset.i];
      li.onclick = () => select(selected === g.key ? null : g.key);
      li.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); li.click(); } };
      li.onmouseenter = () => hover(g.key); li.onmouseleave = () => hover(null);
      const eye = li.querySelector('.av-eye');
      if (eye) eye.onclick = e => {
        e.stopPropagation();
        const off = !hiddenLab.has(g.key); off ? hiddenLab.add(g.key) : hiddenLab.delete(g.key);
        eye.setAttribute('aria-pressed', String(!off)); eye.classList.toggle('off', off);
        eye.title = off ? 'Show this label' : 'Hide this label';
        eye.setAttribute('aria-label', `${off ? 'Show' : 'Hide'} the ${g.p.en} label`);
        eye.innerHTML = off ? EYE_OFF : EYE; dirty = true;
      };
      if (eye) eye.onkeydown = e => e.stopPropagation();
    });
  }

  let selected = null, hovered = null, dirty = true;
  function paint() {
    items.forEach(it => {
      const on = it.key === selected, hv = it.key === hovered;
      it.mat.emissive.set(on ? 0x8a2e14 : hv ? 0x5a3a18 : 0x000000);
      it.mat.emissiveIntensity = on ? 0.55 : hv ? 0.45 : 0;
      const dim = selected && !on && it.p.kind !== 'ghost';
      const tr = dim || it.p.kind === 'ghost';
      if (it.mat.transparent !== tr) { it.mat.transparent = tr; it.mat.depthWrite = !tr; it.mat.needsUpdate = true; }
      it.mat.opacity = dim ? 0.22 : it.p.kind === 'ghost' ? 0.35 : 1;
      it.edges.material.opacity = dim ? 0.12 : it.p.kind === 'ghost' ? 0.15 : 0.55;
      it.grp.children[1] && (it.grp.children[1].visible = !dim);
    });
    labels.forEach(l => l.el.classList.toggle('on', l.it.key === selected));
    dirty = true;
    if (compact) return;
    root.querySelectorAll('.av-list li').forEach(li => li.classList.toggle('on', groups[+li.dataset.i].key === selected));
    const g = groups.find(x => x.key === selected);
    $('.av-info').innerHTML = g
      ? `<div class="zh">${esc(g.p.zh)}</div><div class="py">${esc(g.p.py)}</div><div class="en">${esc(g.p.en)}${g.items.length > 1 ? ` · ${g.items.length} in this model` : ''}</div><p>${esc(g.p.role)}</p>`
      : `<p class="muted">${groups.length} kinds of part, ${items.filter(i => i.p.kind !== 'ghost').length} pieces. Tap one to see what it does.</p>`;
  }
  function select(key) { selected = key; paint(); }
  function hover(key) { hovered = key; paint(); }

  // explode
  let ex = opts.explode ?? 0;
  function place() { items.forEach(it => it.grp.position.copy(it.ex).multiplyScalar(ex)); dirty = true; }
  // section
  let axis = '', cut = 0.5, flip = false;
  let clipOn = false;
  function section() {
    clip.length = 0;
    if (axis) {
      // keep the half away from the camera, so the cut faces look at you; flip keeps the near half
      const i = 'xyz'.indexOf(axis), n = new THREE.Vector3(), d = cam.position.getComponent(i) - ctl.target.getComponent(i);
      const s0 = d > 0 ? -1 : 1; n.setComponent(i, flip ? -s0 : s0);
      const lo2 = lo.getComponent(i) - (axis === 'z' ? 0 : maxEx * ex), hi2 = hi.getComponent(i) + maxEx * ex;
      const at = lo2 + (hi2 - lo2) * cut;
      plane.normal.copy(n); plane.constant = -n.getComponent(i) * at;
      clip.push(plane);
    }
    // the shaders only change when the plane is switched on or off, not when it moves
    if (clipOn !== !!axis) { clipOn = !!axis; items.forEach(it => { it.mat.needsUpdate = true; }); }
    dirty = true;
  }
  place(); section(); paint();

  if (!compact) {
    const exEl = $('.av-explode'), play = $('.av-play');
    exEl.value = ex;
    exEl.oninput = () => { ex = +exEl.value; anim = null; place(); section(); play.textContent = ex > 0.5 ? 'Put together' : 'Take apart'; };
    play.onclick = () => {
      const to = ex > 0.5 ? 0 : 1;
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) { ex = to; exEl.value = ex; place(); section(); }
      else anim = {from: ex, to, t0: performance.now()};
      play.textContent = to ? 'Put together' : 'Take apart';
    };
    const ax = $('.av-axis'), cutEl = $('.av-cut'), flipEl = $('.av-flip');
    ax.onchange = () => { axis = ax.value; cutEl.disabled = flipEl.disabled = !axis; section(); };
    cutEl.oninput = () => { cut = +cutEl.value; section(); };
    flipEl.onchange = () => { flip = flipEl.checked; section(); };
    const lab = $('.av-lab'); lab.onchange = () => { labelLayer.classList.toggle('off', !lab.checked); dirty = true; };
    $('.av-reset').onclick = () => { ex = 0; exEl.value = 0; axis = ''; ax.value = ''; cutEl.disabled = flipEl.disabled = true; play.textContent = 'Take apart'; select(null); place(); section(); frame(); };
  }
  if (opts.labels === false) labelLayer.classList.add('off');
  let anim = null;

  // pick
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(); let down = null;
  canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointerup', e => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
    const r = canvas.getBoundingClientRect();
    ptr.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
    ray.setFromCamera(ptr, cam);
    const hits = ray.intersectObjects(items.filter(i => i.p.kind !== 'ghost').map(i => i.mesh))
      .filter(h => !clip.length || clip[0].distanceToPoint(h.point) >= 0);
    const it = hits.length ? items[hits[0].object.userData.k] : null;
    select(it && it.key !== selected ? it.key : null);
  });

  const dir = new THREE.Vector3(...(data.view || [1, -1.3, 0.8])).normalize();
  function frame() {
    const vf = THREE.MathUtils.degToRad(cam.fov) / 2, hf = Math.atan(Math.tan(vf) * cam.aspect);
    ctl.target.copy(ctr); cam.position.copy(ctr).addScaledVector(dir, R / Math.sin(Math.min(vf, hf)) * 0.78);
    cam.near = R / 50; cam.far = R * 50; cam.updateProjectionMatrix(); ctl.update();
  }
  let W = 0, H = 0;
  const ro = new ResizeObserver(() => {
    W = stage.clientWidth; H = stage.clientHeight; if (!W || !H) return;
    renderer.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); frame(); dirty = true;
  });
  ro.observe(stage);
  if (opts.spin) {
    ctl.autoRotate = true; ctl.autoRotateSpeed = 0.8;
    canvas.addEventListener('pointerdown', () => { ctl.autoRotate = false; }, {once: true});
    setTimeout(() => { ctl.autoRotate = false; }, 30000);  // a page left open should not keep the GPU busy
  }

  const v = new THREE.Vector3(), at = new THREE.Vector3();
  ctl.addEventListener('change', () => { dirty = true; });
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) ctl.autoRotate = false;
  // the loop runs only while the viewer is on screen and the page is visible, and draws only when something changed
  let onScreen = true, running = false, disposed = false, last = 0;
  function run() {
    const on = onScreen && !document.hidden && !disposed;
    if (on === running) return;
    running = on; renderer.setAnimationLoop(on ? tick : null);
    if (on) dirty = true;
  }
  const io = new IntersectionObserver(es => { onScreen = es[es.length - 1].isIntersecting; run(); });
  io.observe(stage);
  document.addEventListener('visibilitychange', run);
  // free the GPU when the page is left: the back/forward cache would otherwise keep every viewer's WebGL context alive
  function dispose() {
    if (disposed) return; disposed = true; run();
    io.disconnect(); ro.disconnect(); ctl.dispose();
    document.removeEventListener('visibilitychange', run);
    items.forEach(it => { it.mesh.geometry.dispose(); it.mat.dispose(); it.grp.children[1]?.material?.dispose(); it.edges.geometry.dispose(); it.edges.material.dispose(); });
    renderer.dispose(); renderer.forceContextLoss();
  }
  addEventListener('pagehide', dispose, {once: true});
  addEventListener('pageshow', e => { if (e.persisted && disposed) location.reload(); });
  function tick(now) {
    if (anim) {
      const t = Math.min(1, (now - anim.t0) / 1100), e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      ex = anim.from + (anim.to - anim.from) * e; place(); section();
      if (!compact) root.querySelector('.av-explode').value = ex;
      if (t >= 1) anim = null;
    }
    if (ctl.autoRotate && !anim && now - last < 32) return;  // the idle spin needs no more than 30 frames a second
    last = now;
    if (ctl.update()) dirty = true;  // damping and auto-rotate move the camera on their own
    if (!dirty) return;
    dirty = false;
    renderer.render(scene, cam);
    // labels: anchor dot at the piece, text set off to the side, nudged so no two overlap
    const placed = [], vis = [];
    labels.forEach(l => {
      at.copy(l.it.c).addScaledVector(l.it.ex, ex);
      v.copy(at).project(cam);
      const hide = !W || !Number.isFinite(v.x) || !Number.isFinite(v.y) || v.z > 1 ||
        (clip.length && clip[0].distanceToPoint(at) < 0) || labelLayer.classList.contains('off') || hiddenLab.has(l.it.key);
      if (l.hid !== hide) { l.hid = hide; l.el.style.display = l.ln.style.display = hide ? 'none' : ''; }
      if (!hide) { l.x = (v.x + 1) / 2 * W; l.y = (1 - v.y) / 2 * H; vis.push(l); }
    });
    vis.sort((a, b) => a.y - b.y);
    vis.forEach(l => {
      if (!l.w) { l.w = l.el.offsetWidth; l.h = l.el.offsetHeight || 18; }
      const right = l.x < W * 0.62, dx = right ? 26 : -26 - l.w;
      const tx = Math.max(4, Math.min(W - l.w - 4, l.x + dx)), y0 = l.y - l.h / 2 - 10;
      const free = ty => ty >= 4 && ty + l.h <= H - 30 && !placed.some(r => tx < r.x + r.w + 6 && tx + l.w + 6 > r.x && ty < r.y + r.h + 2 && ty + l.h + 2 > r.y);
      let ty = null;
      for (let n = 0; n <= 24 && ty === null; n++) for (const t of n ? [y0 - n * 6, y0 + n * 6] : [y0]) if (ty === null && free(t)) ty = t;
      if (ty === null) { l.hid = true; l.el.style.display = l.ln.style.display = 'none'; return; }
      placed.push({x: tx, y: ty, w: l.w, h: l.h});
      const tf = `translate(${tx | 0}px, ${ty | 0}px)`;
      if (l.tf !== tf) { l.tf = tf; l.el.style.transform = tf; }
      const ex2 = right ? tx - 3 : tx + l.w + 3, ey = ty + l.h / 2;
      const d = `M${l.x.toFixed(1)},${l.y.toFixed(1)} L${ex2.toFixed(1)},${ey.toFixed(1)}`;
      if (l.d !== d) { l.d = d; l.ln.setAttribute('d', d); }
    });
  }
  run();
  return {select, setExplode: x => { ex = x; place(); section(); }, dispose};
}
