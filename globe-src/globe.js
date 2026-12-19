// Globo 3D di Meetyourteam: terra disegnata da /world.json, archi di luce dalle partenze alla meta, etichette senza sovrapposizioni.
import * as THREE from "three";
const D2R = Math.PI / 180, RR = 1000 / (2 * Math.PI), FOV = 35, TAN = Math.tan(FOV * D2R / 2);
const ll = (lat, lon, r = 1) => new THREE.Vector3(r * Math.cos(lat * D2R) * Math.cos(lon * D2R), r * Math.sin(lat * D2R), -r * Math.cos(lat * D2R) * Math.sin(lon * D2R));
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

function landTexture(w) {
  const W = 4096, H = 2048, c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d");
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#0D1A40"); g.addColorStop(.5, "#0B173A"); g.addColorStop(1, "#091433");
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.strokeStyle = "rgba(120,160,255,.07)"; x.lineWidth = 1; x.beginPath();
  for (let lo = -180; lo <= 180; lo += 15) { const px = (lo + 180) / 360 * W; x.moveTo(px, 0); x.lineTo(px, H); }
  for (let la = -75; la <= 75; la += 15) { const py = (90 - la) / 180 * H; x.moveTo(0, py); x.lineTo(W, py); }
  x.stroke();
  const path = d => { // path "M x,y L x,y ... Z" in Mercator 1000-wide -> equirectangular canvas
    const p = new Path2D(); const re = /([MLZ])\s*([-\d.]+)?,?([-\d.]+)?/g; let m;
    while ((m = re.exec(d))) {
      if (m[1] === "Z") { p.closePath(); continue; }
      const lon = parseFloat(m[2]) * 360 / 1000 - 180, lat = (2 * Math.atan(Math.exp(-parseFloat(m[3]) / RR)) - Math.PI / 2) / D2R;
      const px = (lon + 180) / 360 * W, py = (90 - lat) / 180 * H;
      m[1] === "M" ? p.moveTo(px, py) : p.lineTo(px, py);
    }
    return p;
  };
  const land = path(w.land);
  x.fillStyle = "#2A4488"; x.fill(land);
  x.strokeStyle = "rgba(150,185,255,.55)"; x.lineWidth = 1.6; x.stroke(land);
  x.strokeStyle = "rgba(150,185,255,.14)"; x.lineWidth = 1; x.stroke(path(w.borders));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

const globeMat = tex => new THREE.ShaderMaterial({
  uniforms: { map: { value: tex } },
  vertexShader: "varying vec2 vUv;varying vec3 vN;void main(){vUv=uv;vN=normalize(normalMatrix*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
  fragmentShader: "uniform sampler2D map;varying vec2 vUv;varying vec3 vN;void main(){vec3 n=normalize(vN);vec3 c=texture2D(map,vUv).rgb;float d=dot(n,normalize(vec3(-.45,.55,.7)));float lit=.42+.78*smoothstep(-.25,.95,d);float rim=pow(1.-max(n.z,0.),3.);gl_FragColor=linearToOutputTexel(vec4(c*lit+vec3(.18,.38,1.)*rim*.6,1.));}"
});
const atmoMat = () => new THREE.ShaderMaterial({
  vertexShader: "varying vec3 vN;void main(){vN=normalize(normalMatrix*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
  fragmentShader: "varying vec3 vN;void main(){float i=pow(max(.68-dot(vN,vec3(0.,0.,1.)),0.),2.6);gl_FragColor=linearToOutputTexel(vec4(.25,.5,1.,1.)*i*1.5);}",
  side: THREE.BackSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false
});
const arcMat = (color, rad, uOff) => new THREE.ShaderMaterial({
  uniforms: { uColor: { value: new THREE.Color(color) }, uProg: { value: 0 }, uTime: { value: 0 }, uOff: { value: uOff }, uGlow: { value: rad } },
  vertexShader: "varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
  fragmentShader: "uniform vec3 uColor;uniform float uProg,uTime,uOff,uGlow;varying vec2 vUv;void main(){if(vUv.x>uProg)discard;float p=smoothstep(.16,0.,abs(fract(uTime*.32+uOff)-vUv.x));float a=uGlow>0.5?.14:(.7+.6*p);gl_FragColor=linearToOutputTexel(vec4(uColor*(1.+p*1.4),a));}",
  transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
});

function create(container, opts = {}) {
  let renderer;
  try {
    const t = document.createElement("canvas");
    if (!(t.getContext("webgl2") || t.getContext("webgl"))) return null;
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch (e) { return null; }
  renderer.setClearColor(0x000000, 0);
  const canvas = renderer.domElement; canvas.className = "gcanvas"; container.prepend(canvas);
  const labelsEl = document.createElement("div"); labelsEl.className = "glabels"; container.appendChild(labelsEl);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(FOV, 1, .1, 120);
  const holder = new THREE.Object3D(), spin = new THREE.Object3D(); scene.add(holder); holder.add(spin);
  const mat = globeMat(null), sphere = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), mat);
  spin.add(sphere);
  holder.add(new THREE.Mesh(new THREE.SphereGeometry(1.16, 64, 48), atmoMat()));
  // stelle
  { const n = 1400, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const v = new THREE.Vector3().randomDirection().multiplyScalar(40 + Math.random() * 20); a.set([v.x, v.y, v.z], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(a, 3));
    scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xaecbff, size: 1.3, sizeAttenuation: false, transparent: true, opacity: .55, depthWrite: false }))); }
  window.__mytTex = window.__mytTex || fetch("/world.json").then(r => r.json()).then(landTexture);
  window.__mytTex.then(t => { mat.uniforms.map.value = t; }).catch(() => {});

  const dyn = new THREE.Object3D(); spin.add(dyn);
  let state = { origins: [], dests: [], sel: 0 }, pins = [], rings = [], arcs = [], labels = [], hits = [], pinMeshes = [];
  let fitK = 1, dist = 3.6, distT = 3.6, tq = new THREE.Quaternion(), cx = 0, cy = 0, W = 1, H = 1, t0 = performance.now(), intro = 0;
  { const la = 40 * D2R, lo = 15 * D2R; spin.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), la).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2 - lo)); tq.copy(spin.quaternion); }

  function clear() { while (dyn.children.length) { const o = dyn.children.pop(); o.traverse(m => { m.geometry && m.geometry.dispose(); m.material && m.material.dispose && m.material.dispose(); }); } labelsEl.innerHTML = ""; pins = []; rings = []; arcs = []; labels = []; hits = []; pinMeshes = []; }
  function arcPoints(a, b) {
    const A = ll(a.lat, a.lon).normalize(), B = ll(b.lat, b.lon).normalize(), ang = A.angleTo(B), pts = [];
    for (let i = 0; i <= 80; i++) { const t = i / 80, v = new THREE.Vector3().copy(A).lerp(B, t).normalize().multiplyScalar(1.004 + Math.sin(Math.PI * t) * (.04 + .26 * ang / Math.PI)); pts.push(v); }
    return new THREE.CatmullRomCurve3(pts);
  }
  function addLabel(text, cls, color) { const el = document.createElement("div"); el.className = "glab " + cls; el.textContent = text; if (color) el.style.setProperty("--c", color); labelsEl.appendChild(el); return el; }
  function addPin(p, color, r, cls, name, idx, kind) {
    const pos = ll(p.lat, p.lon, 1.003);
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), new THREE.MeshBasicMaterial({ color })); m.position.copy(pos); dyn.add(m); pinMeshes.push(m);
    const o = { pos, el: addLabel(name, cls, kind === "o" ? color : null), kind, idx, r }; labels.push(o); pins.push(o);
    if (kind === "d") { const h = new THREE.Mesh(new THREE.SphereGeometry(.04, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); h.position.copy(pos); h.userData.idx = idx; dyn.add(h); hits.push(h); }
    return o;
  }
  function ring(p, color) {
    const m = new THREE.Mesh(new THREE.RingGeometry(.02, .024, 48), new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.position.copy(ll(p.lat, p.lon, 1.004)); m.lookAt(m.position.clone().multiplyScalar(2)); dyn.add(m); rings.push({ m, ph: rings.length * .5 });
  }
  function set(s) {
    state = s; clear();
    const O = s.origins, D = s.dests, sd = D[s.sel];
    D.forEach((c, i) => { if (c && i !== s.sel) addPin(c, 0xFFD08A, .009, "d", c.name, i, "d"); });
    O.forEach((c, k) => { if (c) addPin(c, c.color, .0125, "o", c.name, k, "o"); });
    if (sd) { addPin(sd, 0xFFFFFF, .016, "d sel", sd.name, s.sel, "d"); ring(sd, 0xFFE2B0); ring(sd, 0xFFE2B0);
      O.forEach((c, k) => { if (!c) return; const curve = arcPoints(c, sd);
        const core = new THREE.Mesh(new THREE.TubeGeometry(curve, 90, .0042, 6, false), arcMat(c.color, 0, k * .27)), glow = new THREE.Mesh(new THREE.TubeGeometry(curve, 90, .016, 6, false), arcMat(c.color, 1, 0));
        dyn.add(glow); dyn.add(core); arcs.push(core.material, glow.material); }); }
    intro = performance.now();
    // inquadratura: centroide di partenze e meta scelta (o di tutte le mete se non c'è ancora una scelta)
    const pts = [...O.filter(Boolean), ...(sd ? [sd] : D.filter(Boolean))].map(c => ll(c.lat, c.lon).normalize());
    if (pts.length) {
      const m = new THREE.Vector3(); pts.forEach(p => m.add(p)); if (m.length() < .01) m.copy(pts[0]); m.normalize();
      const spread = Math.max(...pts.map(p => p.angleTo(m)));
      // il globo ruota ma la camera resta ferma: portiamo il centroide davanti alla camera
      { const lat0 = Math.asin(m.y), lon0 = Math.atan2(-m.z, m.x); tq.setFromAxisAngle(new THREE.Vector3(1, 0, 0), lat0).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2 - lon0)); } distT = state.world ? 4.6 : Math.min(4.6, Math.max(1.7, 1 + Math.max(spread * 1.9, .22) * fitK / .3153));
      if (!s.anim || reduced()) { spin.quaternion.copy(tq); dist = distT; }
    }
  }
  function layout() {
    const r = container.getBoundingClientRect(); W = Math.max(1, r.width); H = Math.max(1, r.height);
    const dpr = Math.min(devicePixelRatio || 1, 2); renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
    cam.aspect = W / H; cam.updateProjectionMatrix();
    const a = opts.anchor && opts.anchor !== container ? opts.anchor.getBoundingClientRect() : null;
    fitK = a ? 1.35 * H / (2 * Math.min(340, Math.max(220, Math.min(a.width, a.height) / 2))) : 1; cx = a ? (a.left + a.width / 2) - (r.left + W / 2) : 0; cy = a ? Math.min(a.top + a.height / 2, r.top + Math.min(H / 2, 470)) - (r.top + H / 2) : 0;
  }
  new ResizeObserver(layout).observe(container); if (opts.anchor) new ResizeObserver(layout).observe(opts.anchor); layout();

  // trascinamento + click sulle mete
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(); let drag = null;
  const hitAt = (x, y) => { const r = canvas.getBoundingClientRect(); ndc.set((x - r.left) / r.width * 2 - 1, -((y - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, cam); const h = ray.intersectObjects(hits, false)[0]; return h ? h.object.userData.idx : -1; };
  if (!opts.story) container.addEventListener("pointerdown", e => { if (e.target.closest("button,a,input,select,form,label")) return; drag = { x: e.clientX, y: e.clientY, moved: 0, t: e.pointerType }; });
  if (!opts.story) window.addEventListener("pointermove", e => {
    if (!drag) { if (e.target === canvas || container.contains(e.target)) canvas.style.cursor = hitAt(e.clientX, e.clientY) >= 0 ? "pointer" : "grab"; return; }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
    if (drag.moved > 5) { const k = .0042 * dist / 3; const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(drag.t === "touch" ? 0 : dy * k, dx * k, 0, "XYZ")); spin.quaternion.premultiply(q); tq.copy(spin.quaternion); canvas.style.cursor = "grabbing"; }
  });
  if (!opts.story) window.addEventListener("pointerup", e => { if (drag && drag.moved <= 5 && (e.target === canvas || container.contains(e.target))) { const i = hitAt(e.clientX, e.clientY); if (i >= 0 && opts.onPick) opts.onPick(i); } drag = null; });
  canvas.style.touchAction = "pan-y"; if (opts.story) canvas.style.cursor = "default";

  // etichette: priorità alla meta scelta, poi le partenze, poi le altre mete; niente sovrapposizioni
  const v3 = new THREE.Vector3(), rects = [];
  function placeLabels() {
    rects.length = 0; const camDir = cam.position.clone().sub(holder.position).normalize();
    const order = [...labels].sort((a, b) => (b.el.classList.contains("sel") - a.el.classList.contains("sel")) || ((a.kind === "o" ? 0 : 1) - (b.kind === "o" ? 0 : 1)));
    const scr = o => { v3.copy(o.pos).applyMatrix4(spin.matrixWorld); const f = v3.clone().normalize().dot(camDir); const p = v3.clone().project(cam); return { x: (p.x + 1) / 2 * W, y: (1 - p.y) / 2 * H, front: f > .12 }; };
    const sp = new Map(order.map(o => [o, scr(o)]));
    sp.forEach((s, o) => { if (s.front) rects.push({ x0: s.x - 9, y0: s.y - 9, x1: s.x + 9, y1: s.y + 9, own: o }); });
    const hit = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0, placed = [];
    order.forEach(o => {
      const s = sp.get(o); if (!s.front) { o.el.style.opacity = 0; return; }
      const w = o.el.offsetWidth || 70, h = o.el.offsetHeight || 22, g = 12;
      const cands = [[s.x + g, s.y - h / 2], [s.x - g - w, s.y - h / 2], [s.x - w / 2, s.y - g - h], [s.x - w / 2, s.y + g], [s.x + g, s.y - h - 6], [s.x + g, s.y + 6], [s.x - g - w, s.y - h - 6], [s.x - g - w, s.y + 6]];
      const ok = cands.find(c => { const r = { x0: c[0], y0: c[1], x1: c[0] + w, y1: c[1] + h }; return r.x0 > 4 && r.x1 < W - 4 && r.y0 > 4 && r.y1 < H - 4 && !placed.some(p => hit(r, p)) && !rects.some(p => p.own !== o && hit(r, p)); });
      if (!ok) { o.el.style.opacity = 0; return; }
      placed.push({ x0: ok[0], y0: ok[1], x1: ok[0] + w, y1: ok[1] + h }); o.el.style.opacity = 1; o.el.style.transform = `translate(${ok[0].toFixed(1)}px,${ok[1].toFixed(1)}px)`;
    });
  }
  let man = null; // modo scroll: { prog, ring }
  let vis = true, raf = 0, last = performance.now();
  new IntersectionObserver(es => { vis = es[0].isIntersecting; if (vis && !raf) raf = requestAnimationFrame(loop); }).observe(container);
  function loop(now) {
    raf = 0; if (!vis) return;
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    if (!drag || drag.moved <= 5) { const k = 1 - Math.exp(-dt * 3.2); if (!reduced()) { spin.quaternion.slerp(tq, k); dist += (distT - dist) * k; } }
    cam.position.set(0, 0, dist);
    const wpp = 2 * TAN * dist / H; holder.position.set(cx * wpp, -cy * wpp, 0);
    const time = (now - t0) / 1000, ip = reduced() ? 1 : Math.min(1, (now - intro) / 1400), e = man ? man.prog : 1 - Math.pow(1 - ip, 3);
    arcs.forEach(m => { m.uniforms.uTime.value = time; m.uniforms.uProg.value = e; });
    const ks = Math.min(1.5, Math.max(.45, dist / 3.2)); pinMeshes.forEach(m => m.scale.setScalar(ks));
    rings.forEach(r => { const p = reduced() ? .3 : (time * .55 + r.ph) % 1; r.m.scale.setScalar((.8 + p * 3.2) * ks); r.m.material.opacity = (1 - p) * .9 * (man ? man.ring : 1); });
    spin.updateMatrixWorld(true); holder.updateMatrixWorld(true); cam.updateMatrixWorld(true);
    renderer.render(scene, cam); placeLabels();
    raf = requestAnimationFrame(loop);
  }
  raf = requestAnimationFrame(loop);
  // scroll: p da 0 a 1. 0 = mondo intero, poi la camera scende sulla regione, gli archi si disegnano, l'anello si accende
  function scrub(p) {
    const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const z = sm(0, .45, p), q0 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 20 * D2R).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (-90 - 70) * D2R));
    man = { prog: sm(.35, .72, p), ring: sm(.7, .9, p) };
    tq.copy(q0).slerp(finalQ, z); distT = 4.6 + (fitDist - 4.6) * z;
    labels.forEach(l => l.el.style.visibility = p > .08 ? "visible" : "hidden");
  }
  let fitDist = 3, finalQ = new THREE.Quaternion();
  const _set = set;
  function setStory(s) { _set(s); fitDist = distT; finalQ = tq.clone(); man = { prog: 0, ring: 0 }; scrub(0); spin.quaternion.copy(tq); dist = distT; }
  return { set, setStory, scrub, destroy() { cancelAnimationFrame(raf); renderer.dispose(); canvas.remove(); labelsEl.remove(); } };
}
window.MytGlobe = { create };
