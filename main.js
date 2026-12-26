// Page behaviour first, 3D second: if WebGL or the CDN fails, the page still works.
const $ = id => document.getElementById(id);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// State shared between the page controls and the 3D scenes
const S = { zone: 'wafer', nttStart: -99, kernel: 'edge', scanStart: 0, part: 'power', attack: -99, now: 0 };

// ---------- which section are we in ----------
const scenes = [...document.querySelectorAll('.scene')];
const flats = [...document.querySelectorAll('.flat')], bar = document.querySelector('header');
function findZone() {
  // the menu bar takes the colours of the section beneath it
  const under = flats.find(f => { const r = f.getBoundingClientRect(); return r.top <= 28 && r.bottom > 28; });
  bar.className = under ? under.classList[1] : '';
  const mid = innerHeight / 2;
  for (const s of scenes) {
    const r = s.getBoundingClientRect();
    if (r.top <= mid && r.bottom > mid) {
      if (S.zone !== s.dataset.zone) {
        S.zone = document.body.dataset.zone = s.dataset.zone;
        if (S.zone === 'conv') S.scanStart = S.now;
      }
      return;
    }
  }
}
addEventListener('scroll', findZone, { passive: true });
addEventListener('resize', findZone);
findZone();

// ---------- 230 teams ----------
$('teams').innerHTML = Array.from({ length: 230 }, (_, i) => `<i${i === 106 ? ' class="us"' : ''}></i>`).join('');

// ---------- copy email ----------
$('copy').onclick = async e => {
  const b = e.currentTarget;
  try { await navigator.clipboard.writeText('mitwa.goswami@iitgn.ac.in'); b.textContent = 'Email copied'; }
  catch { b.textContent = 'Select the address above to copy it'; }
  setTimeout(() => { b.textContent = 'Copy email'; }, 2200);
};

// ---------- Kyber butterfly: Z0,Z1 = Y ± X·W mod 3329 ----------
const Q = 3329;
let nttTimer;
$('runNtt').onclick = () => {
  const [X, Y, W] = [0, 0, 0].map(() => Math.floor(Math.random() * Q));
  const t = (X * W) % Q, z0 = (Y + t) % Q, z1 = (Y - t + Q) % Q;
  S.nttStart = S.now;
  clearInterval(nttTimer);
  let c = 0;
  const step = () => {
    c++;
    if (c < 16 && !still) { $('nttOut').textContent = `X ${X}, Y ${Y}, W ${W}. Cycle ${c} of 16.`; return; }
    clearInterval(nttTimer);
    $('nttOut').textContent = `X ${X}, Y ${Y}, W ${W}. Results mod 3329: Y + XW = ${z0}, Y − XW = ${z1}.`;
  };
  step();
  if (!still) nttTimer = setInterval(step, 160);
};

// ---------- drawing pad and real 3×3 convolution ----------
const N = 28;
const img = new Float32Array(N * N);
let filtered = new Float32Array(N * N);
const KERNELS = {
  smooth: [1, 2, 1, 2, 4, 2, 1, 2, 1].map(v => v / 16),
  sharp: [0, -1, 0, -1, 5, -1, 0, -1, 0],
  edge: [-1, -1, -1, -1, 8, -1, -1, -1, -1],
};
function convolve() {
  const k = KERNELS[S.kernel];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let s = 0;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
      const u = x + i, v = y + j;
      if (u >= 0 && v >= 0 && u < N && v < N) s += img[v * N + u] * k[(j + 1) * 3 + i + 1];
    }
    filtered[y * N + x] = clamp(Math.abs(s));
  }
}
const pad = $('pad'), pg = pad.getContext('2d');
function drawPad() {
  const c = pad.width / N;
  pg.fillStyle = '#26103d'; pg.fillRect(0, 0, pad.width, pad.height);
  for (let i = 0; i < N * N; i++) if (img[i] > .02) {
    pg.fillStyle = `rgba(255,194,26,${img[i]})`;
    pg.fillRect((i % N) * c, Math.floor(i / N) * c, c - .7, c - .7);
  }
}
function dab(px, py) {
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const v = clamp(1.75 - Math.hypot(x + .5 - px, y + .5 - py));
    if (v > img[y * N + x]) img[y * N + x] = v;
  }
}
function stroke(a, b) {
  const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2) + 1;
  for (let i = 0; i <= n; i++) dab(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n);
}
// Starting picture: an M
[[6, 22], [6, 6], [14, 16], [22, 6], [22, 22]].reduce((a, b) => (stroke(a, b), b));
drawPad(); convolve();
let last = null;
const at = e => { const r = pad.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * N, (e.clientY - r.top) / r.height * N]; };
pad.onpointerdown = e => { pad.setPointerCapture(e.pointerId); last = at(e); dab(...last); drawPad(); convolve(); };
pad.onpointermove = e => { if (!last) return; const p = at(e); stroke(last, p); last = p; drawPad(); convolve(); };
pad.onpointerup = pad.onpointercancel = () => { last = null; S.scanStart = S.now; };
$('clearPad').onclick = () => { img.fill(0); drawPad(); convolve(); };

function press(group, btn) { for (const b of group.querySelectorAll('button')) b.setAttribute('aria-pressed', b === btn); }
$('kernels').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  press($('kernels'), b); S.kernel = b.dataset.k; S.scanStart = S.now; convolve();
};

// ---------- board parts ----------
const PARTS = {
  power: 'Measures up to 100 V and 160 A through galvanic isolation, sampling voltage and current together at 1.5 million samples per second, 16-bit.',
  temp: '32 thermistor channels from −20 to +200 °C, with a worst-case error of ±0.29 °C.',
  can: 'Two independent 8 Mbps CAN FD ports that only listen by default, so they never disturb the robot.',
  cpu: 'An STM32H723 Arm Cortex-M7 at 550 MHz moves every stream with DMA.',
  link: 'High-speed USB carries the data and powers the board. 10/100 Ethernet is on board too.',
};
$('partOut').textContent = PARTS.power;
$('parts').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  press($('parts'), b); S.part = b.dataset.p; $('partOut').textContent = PARTS[S.part];
};

// ---------- attack ----------
let attackTimers = [];
$('attack').onclick = () => {
  attackTimers.forEach(clearTimeout);
  S.attack = S.now;
  $('attackOut').textContent = 'Stage 3 is sending commands that do not match its water level.';
  attackTimers = [
    setTimeout(() => { $('attackOut').textContent = 'Flagged. The network and the physics disagree on stage 3.'; }, 2200),
    setTimeout(() => { $('attackOut').textContent = 'Six plant stages, all reporting normally.'; }, 8000),
  ];
};

// ================= 3D =================
import('https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js').then(start).catch(err => {
  console.warn('3D scenes unavailable:', err);
  $('stage').remove();
  document.querySelector('.hint').remove();
});

function start(T) {
  const canvas = $('stage');
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(35, 1, .1, 60);
  camera.position.z = 8;

  // Studio lighting in the page's own colours, baked to an environment map
  {
    const room = new T.Scene();
    const panel = (c, k, w, h, x, y, z) => {
      const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), side: T.DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m);
    };
    room.background = new T.Color('#5b4a70');
    panel('#ffffff', 9, 6, 3, 0, 7, 2); panel('#ffc21a', 6, 3, 6, -7, 1, 2);
    panel('#ff5fa2', 5, 3, 6, 7, 0, 1); panel('#3fd8d0', 4, 6, 2, 0, -5, 5); panel('#ffffff', 4, 4, 2, 2, 3, 7);
    const pm = new T.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(room, .03).texture;
  }
  const sun = new T.DirectionalLight('#fff4dc', 2.2); sun.position.set(-3, 6, 5); scene.add(sun);

  const mat = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: .35, metalness: .2, ...o });
  const box = (w, h, d) => new T.BoxGeometry(w, h, d);
  const C = { gold: new T.Color('#ffc21a'), violet: new T.Color('#26103d'), pink: new T.Color('#ff5fa2'), teal: new T.Color('#2bd0c4'), white: new T.Color('#fff'), red: new T.Color('#ff3b30'), plum: new T.Color('#6b2fa0') };
  const o3 = new T.Object3D(), tmp = new T.Color();
  const put = (mesh, i, x, y, z, sx = 1, sy = 1, sz = 1) => {
    o3.position.set(x, y, z); o3.scale.set(sx, sy, sz); o3.updateMatrix(); mesh.setMatrixAt(i, o3.matrix);
  };
  const inst = (geo, m, n, parent) => {
    const k = new T.InstancedMesh(geo, m, n); k.frustumCulled = false; parent.add(k);
    for (let i = 0; i < n; i++) k.setColorAt(i, C.white);
    return k;
  };
  // Seeded so the scenes look the same on every visit
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  const zones = {}, SIZE = { ntt: .78, board: .84, conv: .92, plant: .95 };
  const zone = (name, tilt, update) => {
    const g = new T.Group(), inner = new T.Group(); g.add(inner); scene.add(g); g.visible = false;
    zones[name] = { g, inner, tilt, update, p: 0 };
    return inner;
  };

  // ---- 1. Wafer: diffraction grating shader ----
  const waferU = { light: { value: new T.Vector3(2, 3, 6) }, alpha: { value: 1 } };
  {
    const g = zone('wafer', [-.42, -.5], () => {});
    const R = 2.15, sh = new T.Shape();
    sh.absarc(0, 0, R, -Math.PI / 2 + .035, Math.PI * 1.5 - .035, false);
    sh.lineTo(0, -R + .1); sh.closePath();
    const geo = new T.ExtrudeGeometry(sh, { depth: .045, bevelEnabled: false, curveSegments: 160 });
    const front = new T.ShaderMaterial({
      uniforms: waferU, transparent: true,
      vertexShader: `varying vec3 vP,vW,vN,vX,vY;void main(){vP=position;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;
        vN=normalize(mat3(modelMatrix)*normal);vX=normalize(mat3(modelMatrix)*vec3(1,0,0));vY=normalize(mat3(modelMatrix)*vec3(0,1,0));
        gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `
        varying vec3 vP,vW,vN,vX,vY;uniform vec3 light;uniform float alpha;
        float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        vec3 bump(vec3 x){return max(vec3(0.),1.-x*x);}
        // wavelength in nm to rgb
        vec3 spec(float w){float x=(w-400.)/300.;if(x<0.||x>1.)return vec3(0.);
          return bump(vec3(3.6,2.9,2.7)*(x-vec3(.70,.49,.25)))+vec3(.35,0.,.1)*max(0.,1.-abs(x-.06)*9.);}
        void main(){
          vec3 V=normalize(cameraPosition-vW),L=normalize(light-vW),N=normalize(vN);
          float r=length(vP.xy);
          vec2 cell=vP.xy/vec2(.36,.30),id=floor(cell),f=fract(cell);
          // die floorplan: blocks of different pitch
          vec2 bq=f*vec2(4.,3.);vec2 bid=floor(bq);
          if(h(id*0.+bid+3.)>.55)bid.x=floor(bid.x/2.)*2.+9.;
          float k=h(bid+1.7);
          float street=step(.035,f.x)*step(f.x,.965)*step(.04,f.y)*step(f.y,.96);
          vec2 ctr=(id+.5)*vec2(.36,.30);
          float good=step(length(ctr)+.2,2.13);
          float on=street*mix(.35,1.,good);
          float pitch=mix(1500.,2300.,k);
          float u=abs(dot(L+V,vX)),v=abs(dot(L+V,vY));
          vec3 c=vec3(0.);
          for(int m=1;m<=4;m++){float fm=float(m);
            c+=spec(pitch*u/fm)*.62/sqrt(fm)*(k>.35?1.:.25);
            c+=spec(pitch*v/fm)*.62/sqrt(fm)*(k>.35?.45:1.);}
          float nv=max(dot(N,V),0.),fr=pow(1.-nv,3.);
          float sp=pow(max(dot(N,normalize(L+V)),0.),60.);
          vec3 base=mix(vec3(.20,.11,.30),vec3(.46,.40,.56),k*.6+fr);
          // fine cell lines inside each block
          vec2 ln=abs(fract(bq*vec2(6.,5.))-.5);float px=fwidth(bq.x*6.);
          float fine=mix(1.,.82+.18*smoothstep(.0,.2,min(ln.x,ln.y)),1.-smoothstep(.3,.9,px));
          vec3 col=(base*.8+c*.8)*fine;
          col=mix(vec3(.75,.68,.80)*.55+c*.25,col,on);
          col+=sp*.55+fr*vec3(.5,.35,.2);
          col=mix(col,vec3(.88,.82,.9),smoothstep(2.09,2.12,r));
          gl_FragColor=vec4(col,alpha);}`,
    });
    const side = mat('#cfc4d8', { metalness: 1, roughness: .2, transparent: true });
    const m = new T.Mesh(geo, [front, side]); g.add(m);
    zones.wafer.side = side;
  }

  // ---- 2. 2,522 transistors under metal ----
  {
    const TN = 2522, cols = 58, W = 3.7, D = 2.9, dx = W / cols, dz = D / 44;
    const g = zone('ntt', [.62, -.6], (z, t) => {
      const run = (t - S.nttStart) / 2.56;                       // 16 cycles at 160 ms
      const wave = run >= 0 && run < 1.15 ? run * 1.15 : ((t * .16) % 1.3);
      const amp = run >= 0 && run < 1.15 ? 1 : .45;
      for (let i = 0; i < TN; i++) {
        const c = i % cols, r = Math.floor(i / cols), u = c / cols;
        const d = Math.exp(-(((u - wave + Math.sin(r * .8) * .012) * 11) ** 2)) * amp;
        put(gate, i, (c + .5) * dx - W / 2, .06 + d * .11, (r + .5) * dz - D / 2, 1, 1 + d * 2.2, 1);
        gate.setColorAt(i, tmp.copy(C.plum).lerp(C.pink, r % 8 < 4 ? .35 : .05).lerp(C.gold, clamp(d * 1.3)));
      }
      gate.instanceMatrix.needsUpdate = gate.instanceColor.needsUpdate = true;
      metal.forEach((m, i) => { m.position.y = .34 + (i * .42 + .16) * z.p; });
    });
    const sub = new T.Mesh(box(W + .25, .16, D + .25), mat('#8d7aa6', { metalness: .9, roughness: .25 })); sub.position.y = -.1; g.add(sub);
    const diff = inst(box(dx * .82, .025, dz * .5), mat('#2bb9b0', { metalness: .4 }), TN, g);
    const gate = inst(box(dx * .3, .08, dz * .86), mat('#fff', { metalness: .55, roughness: .25 }), TN, g);
    for (let i = 0; i < TN; i++) put(diff, i, (i % cols + .5) * dx - W / 2, 0, (Math.floor(i / cols) + .5) * dz - D / 2);
    const metal = [0, 1, 2].map(l => {
      const lg = new T.Group(); g.add(lg);
      const n = [26, 18, 9][l], along = l % 2 === 0;
      const k = inst(box(1, 1, 1), mat(['#ffb81a', '#ff7aa8', '#ffd66b'][l], { metalness: .55, roughness: .3 }), n * 3, lg);
      const w = [.022, .032, .06][l];
      let q = 0;
      for (let i = 0; i < n; i++) {
        const span = along ? W : D, pos = ((i + .5) / n - .5) * (along ? D : W);
        let a = -span / 2;
        for (let s = 0; s < 3; s++) {
          const len = Math.min(span / 2 - a, span * (.18 + rnd() * .3)), c = a + len / 2;
          put(k, q++, along ? c : pos, 0, along ? pos : c, along ? Math.max(len, .001) : w, w, along ? w : Math.max(len, .001));
          a += len + .06; if (a > span / 2) a = span / 2 - .001;
        }
      }
      return lg;
    });
  }

  // ---- 3. Convolution: your drawing below, the filtered image above ----
  {
    const s = .108, W = N * s, SCAN = 5;
    const g = zone('conv', [.6, -.55], (z, t) => {
      const scan = still ? 1 : clamp((t - S.scanStart) / SCAN), head = Math.floor(scan * N * N);
      for (let i = 0; i < N * N; i++) {
        const x = (i % N + .5) * s - W / 2, y = (Math.floor(i / N) + .5) * s - W / 2, a = img[i], b = i < head ? filtered[i] : 0;
        put(inp, i, x, -.95 + a * .1, y, 1, .12 + a, 1);
        inp.setColorAt(i, tmp.copy(C.violet).lerp(C.gold, a));
        const e = i < head ? 1 : .15;
        put(out, i, x, .55 + b * .28, y, e, .12 + b * 2.8, e);
        out.setColorAt(i, tmp.copy(C.white).lerp(C.plum, clamp(b * 1.2)));
      }
      for (const m of [inp, out]) m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
      const h = Math.min(head, N * N - 1), hx = (h % N + .5) * s - W / 2, hy = (Math.floor(h / N) + .5) * s - W / 2;
      win.visible = scan < 1; win.position.set(hx, 0, hy);
    });
    const inp = inst(box(s * .88, .2, s * .88), mat('#fff'), N * N, g);
    const out = inst(box(s * .88, .2, s * .88), mat('#fff', { roughness: .25 }), N * N, g);
    const win = new T.Group(); g.add(win);
    const beam = new T.Mesh(new T.CylinderGeometry(s * .4, s * 2.1, 1.35, 4, 1, true).rotateY(Math.PI / 4), new T.MeshBasicMaterial({ color: '#ff2f86', transparent: true, opacity: .32, side: T.DoubleSide, depthWrite: false }));
    beam.position.y = -.12; win.add(beam);
    const frame = new T.LineSegments(new T.EdgesGeometry(box(s * 3, .24, s * 3)), new T.LineBasicMaterial({ color: '#ff2f86' }));
    frame.position.y = -.85; win.add(frame);
  }

  // ---- 4. Neural network ----
  {
    const layers = [];
    const grid = (nx, ny, x, gap) => { const a = []; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) a.push([x, -(j - (ny - 1) / 2) * gap, (i - (nx - 1) / 2) * gap]); layers.push(a); return a; };
    const G = 14;
    const a0 = grid(G, G, -1.8, .17), a1 = grid(6, 8, -.5, .34), a2 = grid(4, 6, .7, .38), a3 = grid(1, 10, 1.8, .27);
    const cells = new Float32Array(G * G);
    const u = { t: { value: 0 } };
    const g = zone('net', [.2, -.98], (z, t) => {
      const w = (t * .33) % 1.5; u.t.value = still ? .5 : w;
      for (let i = 0; i < G * G; i++) {
        const x = i % G * 2, y = Math.floor(i / G) * 2;
        cells[i] = Math.max(img[y * N + x], img[y * N + x + 1], img[(y + 1) * N + x], img[(y + 1) * N + x + 1]);
        put(pix, i, ...a0[i], .3 + cells[i], 1, 1);
        pix.setColorAt(i, tmp.set('#0d8088').lerp(C.gold, cells[i]));
      }
      pix.instanceMatrix.needsUpdate = pix.instanceColor.needsUpdate = true;
      let q = 0;
      [a1, a2, a3].forEach((L, l) => L.forEach((p, i) => {
        const hit = Math.exp(-(((w - (l + 1) / 3) * 9) ** 2)) * (.35 + .65 * act[q]);
        put(node, q, ...p, 1 + hit * .55, 1 + hit * .55, 1 + hit * .55);
        node.setColorAt(q, tmp.copy(C.white).lerp(C.pink, .25 + .3 * l / 2).lerp(C.gold, hit)); q++;
      }));
      node.instanceMatrix.needsUpdate = node.instanceColor.needsUpdate = true;
    });
    const pix = inst(box(.14, .15, .15), mat('#fff'), G * G, g);
    const total = a1.length + a2.length + a3.length, act = Array.from({ length: total }, rnd);
    const node = inst(new T.SphereGeometry(.082, 20, 14), mat('#fff', { roughness: .18, metalness: .3 }), total, g);
    const pos = [], k = [];
    for (let l = 0; l < 3; l++) {
      const A = layers[l], B = layers[l + 1], n = [420, 520, 240][l];
      for (let i = 0; i < n; i++) {
        pos.push(...A[Math.floor(rnd() * A.length)], ...B[i % B.length]);
        k.push(l / 3, (l + 1) / 3);
      }
    }
    const lg = new T.BufferGeometry();
    lg.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    lg.setAttribute('k', new T.Float32BufferAttribute(k, 1));
    g.add(new T.LineSegments(lg, new T.ShaderMaterial({
      uniforms: u, transparent: true, depthWrite: false,
      vertexShader: 'attribute float k;varying float v;void main(){v=k;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying float v;uniform float t;void main(){float d=exp(-pow((v-t)*14.,2.));gl_FragColor=vec4(mix(vec3(.75,1.,.95),vec3(1.,.8,.2),d),.13+d*.75);}',
    })));
  }

  // ---- 5. The board ----
  {
    const cv = document.createElement('canvas'); cv.width = 1536; cv.height = 1024;
    const c = cv.getContext('2d');
    c.fillStyle = '#4a1c78'; c.fillRect(0, 0, 1536, 1024);
    c.lineWidth = 5; c.strokeStyle = '#6d35a8'; c.lineCap = 'round';
    for (let i = 0; i < 150; i++) {
      let x = rnd() * 1536, y = rnd() * 1024; c.beginPath(); c.moveTo(x, y);
      for (let s = 0; s < 3; s++) {
        const l = 40 + rnd() * 190, d = Math.floor(rnd() * 8) * Math.PI / 4;
        x += Math.cos(d) * l; y += Math.sin(d) * l; c.lineTo(x, y);
      }
      c.stroke(); c.fillStyle = '#ffcf5a'; c.beginPath(); c.arc(x, y, 6, 0, 7); c.fill();
    }
    c.setLineDash([22, 14]); c.strokeStyle = '#fff'; c.lineWidth = 5; c.beginPath(); c.moveTo(500, 40); c.lineTo(500, 600); c.lineTo(40, 600); c.stroke();
    c.fillStyle = '#fff'; c.font = '700 64px Anybody, Arial'; c.fillText('xTerra', 1200, 960);
    c.font = '500 28px Arial'; c.fillText('ISOLATION', 520, 84);
    const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8;
    const list = [];
    const g = zone('board', [.72, -.42], (z, t, dt) => {
      for (const p of list) {
        const on = p.key === S.part;
        p.h += ((on ? 1 : 0) - p.h) * clamp(dt * 7);
        p.m.position.y = p.y + p.h * .3;
        p.m.material.emissiveIntensity = p.h * .55;
        p.m.material.color.copy(p.c);
      }
    });
    const edge = mat('#d9a441', { roughness: .5 }), top = mat('#fff', { map: tex, roughness: .42 });
    g.add(new T.Mesh(box(3.9, .09, 2.6), [edge, edge, top, edge, edge, edge]));
    const add = (key, color, w, h, d, x, z, o) => {
      const m = new T.Mesh(box(w, h, d), mat(color, { emissive: '#ffc21a', emissiveIntensity: 0, ...o }));
      m.position.set(x, .045 + h / 2, z); g.add(m); list.push({ key, m, y: m.position.y, h: 0, c: new T.Color(color) }); return m;
    };
    const chip = '#1b1424', steel = { metalness: 1, roughness: .25 };
    const pins = (m, w, d, n) => { const p = inst(box(.018, .02, .05), mat('#e8e0ee', steel), n * 2, m); for (let i = 0; i < n; i++) for (const s of [-1, 1]) put(p, i * 2 + (s > 0 ? 1 : 0), ((i + .5) / n - .5) * w, -.03, s * (d / 2 + .015)); };
    // power path (isolated corner)
    add('power', '#c9753d', .62, .1, .26, -1.4, -.95, steel); add('power', '#d8d0e0', .16, .2, .42, -1.78, -.4, steel); add('power', '#d8d0e0', .16, .2, .42, -1.78, .02, steel);
    [[-.95, -.45], [-.68, -.05], [-.95, -.05]].forEach(([x, z]) => pins(add('power', chip, .2, .08, .16, x, z), .2, .16, 4));
    pins(add('power', chip, .28, .08, .28, -.28, -.35), .28, .28, 6);
    // temperature
    for (let i = 0; i < 4; i++) pins(add('temp', chip, .2, .07, .15, -1.55 + i * .34, .78), .2, .15, 6);
    pins(add('temp', chip, .22, .07, .18, -.12, .78), .22, .18, 6);
    for (let i = 0; i < 4; i++) add('temp', '#fff3d6', .3, .2, .16, -1.55 + i * .36, 1.12, { roughness: .6 });
    // processor
    const cpu = add('cpu', chip, .66, .1, .66, .45, .05, { roughness: .3 }); pins(cpu, .62, .66, 20);
    { const l = document.createElement('canvas'); l.width = l.height = 256; const k = l.getContext('2d'); k.fillStyle = chip; k.fillRect(0, 0, 256, 256); k.fillStyle = '#e9e1f2'; k.font = '700 38px Arial'; k.textAlign = 'center'; k.fillText('STM32', 128, 120); k.fillText('H723', 128, 164); k.beginPath(); k.arc(32, 32, 9, 0, 7); k.fill();
      const tx = new T.CanvasTexture(l); tx.colorSpace = T.SRGBColorSpace;
      const f = new T.Mesh(new T.PlaneGeometry(.64, .64).rotateX(-Math.PI / 2), mat('#fff', { map: tx })); f.position.y = .052; cpu.add(f); }
    add('cpu', '#d8d0e0', .2, .08, .1, .45, .58, steel);
    // CAN: two DE-9
    for (const z of [-.78, -.1]) {
      add('can', '#d8d0e0', .34, .32, .56, 1.76, z, steel);
      const p = add('can', '#3d5bff', .1, .2, .42, 1.95, z); p.scale.y = .9;
      pins(add('can', chip, .18, .07, .16, 1.3, z), .18, .16, 4);
    }
    // links
    add('link', '#e2dbe8', .42, .38, .44, 1.7, .62, steel); add('link', '#d8d0e0', .24, .1, .26, .95, 1.2, steel);
    pins(add('link', chip, .2, .07, .2, 1.22, .62), .2, .2, 6); pins(add('link', chip, .2, .07, .2, .95, .82), .2, .2, 6);
    // supply and small passives
    add('', '#5b5563', .28, .16, .28, .35, -.95); add('', '#5b5563', .2, .14, .2, .75, -.95);
    const r = inst(box(.06, .035, .034), mat('#fff'), 90, g);
    for (let i = 0; i < 90; i++) { put(r, i, -.4 + rnd() * 1.9, .06, -1.15 + rnd() * 2.2); r.setColorAt(i, tmp.set(i % 3 ? '#d6b48a' : '#2a2233')); }
  }

  // ---- 6. Plant and guard ----
  {
    const A = i => i / 6 * Math.PI * 2 + .3, RAD = 1.72, PK = 60;
    const g = zone('plant', [.62, 0], (z, t) => {
      const e = t - S.attack, hot = e >= 0 && e < 8, flagged = hot && e > 2.2;
      tanks.forEach((k, i) => {
        const bad = hot && i === 2;
        const lv = .45 + .22 * Math.sin(t * .7 + i * 1.3) + (bad ? .22 * Math.sin(t * 9) : 0);
        k.w.scale.y = clamp(lv, .1, .95); k.w.position.y = -.4 + .4 * k.w.scale.y;
        k.w.material.color.copy(bad ? C.red : C.teal);
      });
      for (let i = 0; i < PK; i++) {
        const s = i % 6, a = A(s), bad = hot && s === 2;
        const u = (t * (bad ? .55 : .22) + Math.floor(i / 6) / 10 + s * .137) % 1;
        const stop = bad && flagged ? .52 : 1, r = RAD - .4 - Math.min(u, stop) * (RAD - .75);
        const k = u > stop ? .001 : 1;
        put(pk, i, Math.cos(a) * r, -.33, Math.sin(a) * r, k, k, k);
        pk.setColorAt(i, bad ? C.red : C.gold);
      }
      pk.instanceMatrix.needsUpdate = pk.instanceColor.needsUpdate = true;
      const f = flagged ? 1 : 0;
      dome.material.color.copy(C.teal).lerp(C.red, f);
      dome.scale.setScalar(1 + f * .1 + (flagged ? Math.sin(t * 6) * .025 : 0));
      ring.material.color.copy(f ? C.red : C.gold); ring.rotation.z = t * .5;
      core.rotation.y = t * .3; z.inner.rotation.y = t * .05;
    });
    const deck = new T.Mesh(new T.CylinderGeometry(2.15, 2.15, .08, 96), mat('#4453d6', { roughness: .5 })); deck.position.y = -.46; g.add(deck);
    const tanks = Array.from({ length: 6 }, (_, i) => {
      const k = new T.Group(); k.position.set(Math.cos(A(i)) * RAD, 0, Math.sin(A(i)) * RAD); g.add(k);
      const glass = new T.Mesh(new T.CylinderGeometry(.3, .3, .82, 40, 1, true), mat('#dfe4ff', { transparent: true, opacity: .28, roughness: .05, side: T.DoubleSide, depthWrite: false }));
      const w = new T.Mesh(new T.CylinderGeometry(.27, .27, .8, 40), mat('#2bd0c4', { roughness: .15 }));
      const cap = new T.Mesh(new T.CylinderGeometry(.32, .32, .06, 40), mat('#e6e0f0', { metalness: 1, roughness: .2 })); cap.position.y = .43;
      const base = cap.clone(); base.position.y = -.4; k.add(w, glass, cap, base);
      const pipe = new T.Mesh(new T.CylinderGeometry(.035, .035, 1, 12).rotateZ(Math.PI / 2), mat('#aab2ff', { metalness: .8 }));
      pipe.position.set(Math.cos(A(i)) * .95, -.4, Math.sin(A(i)) * .95); pipe.rotation.y = -A(i); g.add(pipe);
      return { w };
    });
    const pk = inst(box(.085, .085, .085), new T.MeshBasicMaterial(), PK, g);
    const core = new T.Mesh(box(.42, .3, .42), mat('#1b1424', { roughness: .25, metalness: .6 })); core.position.y = -.2; g.add(core);
    const lid = new T.Mesh(box(.26, .03, .26), mat('#ffc21a', { metalness: 1 })); lid.position.y = .16; core.add(lid);
    const dome = new T.Mesh(new T.SphereGeometry(.62, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), mat('#2bd0c4', { transparent: true, opacity: .3, roughness: .05, side: T.DoubleSide, depthWrite: false })); dome.position.y = -.42; g.add(dome);
    const ring = new T.Mesh(new T.TorusGeometry(.7, .02, 10, 80, Math.PI * 1.7), new T.MeshBasicMaterial({ color: '#ffc21a' }));
    const rg = new T.Group(); rg.rotation.x = -Math.PI / 2; rg.position.y = -.4; rg.add(ring); g.add(rg);
  }

  // ---- size, pointer, loop ----
  let W = 1, H = 1, mobile = false, fit = 1;
  const resize = () => {
    W = document.documentElement.clientWidth; H = canvas.clientHeight || innerHeight; mobile = W <= 820;
    renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 1.75));
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    const vw = 5.04 * W / H;
    fit = mobile ? Math.min(1, vw * .88 / 4.2, .58) : Math.min(1.2, vw * .54 / 4.2);
  };
  addEventListener('resize', resize); resize();

  // On phones the wafer starts just below the opening text, whatever the screen height
  const heroTxt = document.querySelector('.hero .txt');
  const waferDrop = () => {
    const radius = 2.15 * 1.45 * fit * H / 5.04;
    return (heroTxt.offsetTop + heroTxt.offsetHeight + radius) / H - .5;
  };

  const ptr = { x: 0, y: 0 }, soft = { x: 0, y: 0 }, spin = { x: 0, y: 0, vx: 0, vy: 0 };
  addEventListener('pointermove', e => { ptr.x = e.clientX / innerWidth * 2 - 1; ptr.y = e.clientY / innerHeight * 2 - 1; }, { passive: true });
  let drag = null;
  canvas.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    if (!drag) return;
    spin.vy = (e.clientX - drag[0]) * .008; spin.vx = (e.clientY - drag[1]) * .006;
    spin.y += spin.vy; spin.x = clamp(spin.x + spin.vx, -.9, .9); drag = [e.clientX, e.clientY];
  });
  const drop = () => { drag = null; }; canvas.addEventListener('pointerup', drop); canvas.addEventListener('pointercancel', drop);

  const last = scenes[scenes.length - 1];
  let prev = performance.now(), ox = null, oy = 0, shown = S.zone;
  zones[S.zone].p = 1;
  renderer.setAnimationLoop(ms => {
    const dt = Math.min(.05, (ms - prev) / 1000); prev = ms; S.now += dt;
    if (last.getBoundingClientRect().bottom < 0) return;          // covered by the flat sections
    const t = still ? 2 : S.now, ease = 1 - Math.exp(-dt * 6);
    if (shown !== S.zone) { shown = S.zone; spin.x = spin.y = spin.vx = spin.vy = 0; }
    if (!drag) { spin.y += spin.vy; spin.vy *= .94; spin.vx = 0; spin.x *= .985; }
    soft.x += (ptr.x - soft.x) * ease; soft.y += (ptr.y - soft.y) * ease;

    const hero = S.zone === 'wafer', hp = clamp(scrollY / H);
    const tx = mobile ? 0 : hero ? .25 : .23, ty = mobile ? (hero ? waferDrop() : -.2) : 0;
    if (ox === null) { ox = tx; oy = ty; }
    ox += (tx - ox) * ease; oy += (ty - oy) * ease;
    camera.setViewOffset(W, H, -ox * W, -oy * H, W, H);

    // the outgoing model leaves before the next one arrives
    const busy = Object.entries(zones).some(([n, z]) => n !== 'wafer' && n !== S.zone && z.p > .06);
    for (const [name, z] of Object.entries(zones)) {
      const isW = name === 'wafer';
      const goal = isW ? +(hp < 1) : +(name === S.zone && !busy);
      z.p = still ? goal : z.p + (goal - z.p) * (goal ? ease : 1 - Math.exp(-dt * 14));
      z.g.visible = z.p > .01 && (!isW || hp < .97);
      if (!z.g.visible) continue;
      const mine = name === S.zone;
      z.g.scale.setScalar(fit * (isW ? (mobile ? 1.45 : 1.28) * (1 + hp * hp * 3.2) : z.p * (mobile ? 1 : SIZE[name] || 1)));
      z.g.rotation.set(
        z.tilt[0] + soft.y * .12 + (mine ? spin.x : 0) + (isW ? hp * .4 : 0),
        z.tilt[1] + soft.x * .2 + (mine ? spin.y : 0) + (1 - z.p) * 1.2 + (still || isW ? 0 : Math.sin(t * .35) * .12), 0);
      if (isW) {
        z.inner.rotation.z = still ? 0 : t * .035;
        waferU.alpha.value = z.side.opacity = 1 - smooth(.4, .92, hp);
        waferU.light.value.set(soft.x * 5 + 1 + Math.sin(t * .4) * 1.2, 3 - soft.y * 4, 6);
      }
      z.update(z, t, still ? 1 : dt);
    }
    renderer.render(scene, camera);
  });
}
