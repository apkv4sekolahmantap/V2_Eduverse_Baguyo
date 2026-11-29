
/* =====================================================================
   DUNIA 3D VOXEL — satu draw-call untuk seluruh kota (geometri digabung).
   Pemain lain disinkron lewat polling + interpolasi halus.
   ===================================================================== */
const World = (() => {
  let T = null, renderer, scene, camera, canvas, me, raf = 0, running = false, last = 0, ok = false, failed = false, ready = null;
  const remotes = new Map(), colliders = [], tags = {}, markers = {}, plates = [], geoC = {}, matC = {};
  const inp = { x: 0, y: 0, keys: {}, jump: false }, st = { x: 0, z: 9, r: Math.PI, vy: 0, y: 0, moving: false };
  let cyaw = Math.PI, opts = { names: true }, anim = null, idleHint = null, hintCache = '', target = null, gEl = null, gA = null, gT = null, gShow = false, gKey = '', missions = [], near = null, onInteract = null, meInfo = { nama: '-', level: 1, avatar: 0 }, slowFrames = 0, dprLow = false;
  const SPEED = 7.2, TURN = 1.7;   // TURN = kecepatan belok (rad/detik)

  function Mesher() {
    const P = [], N = [], C = [], F = [[[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1], 1, 0, 0], [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0], -1, 0, 0], [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0], 0, 1, 0], [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1], 0, -1, 0], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1], 0, 0, 1], [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0], 0, 0, -1]];
    return {
      box(cx, y0, cz, w, h, d, hex) {
        const c = new T.Color(hex), x0 = cx - w / 2, z0 = cz - d / 2;
        F.forEach(f => { const v = f.slice(0, 4).map(o => [x0 + o[0] * w, y0 + o[1] * h, z0 + o[2] * d]); [0, 1, 2, 0, 2, 3].forEach(i => { P.push(v[i][0], v[i][1], v[i][2]); N.push(f[4], f[5], f[6]); C.push(c.r, c.g, c.b); }); });
      },
      mesh(mat) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); return new T.Mesh(g, mat); }
    };
  }

  function atmos(sc) {
    sc.background = new T.Color(0xd6f0ff); sc.fog = new T.Fog(0xd6f0ff, 70, 330);
    sc.add(new T.HemisphereLight(0xffffff, 0x8fbf7a, .92)); const dl = new T.DirectionalLight(0xfff1d0, .85); dl.position.set(50, 90, 40); sc.add(dl);
  }
  function inRects(list, x, z, m) { return list.some(r => x > r[0] - m && x < r[2] + m && z > r[1] - m && z < r[3] + m); }

  function buildCity(sc, cols) {
    const L = Mesher(), B = Mesher(); let rs = 11; const rnd = () => (rs = (rs * 9301 + 49297) % 233280) / 233280, pick = a => a[(rnd() * a.length) | 0];
    const C = (x0, z0, x1, z1) => cols.push({ x0, x1, z0, z1 }), anims = [], NOGO = [[64, -19, 93, 19], [-27, 53, 27, 87], [72, 39, 90, 49], [72, 57, 90, 67], [44, 69, 58, 83]];

    /* ---- pulau, pantai, laut ---- */
    B.box(0, -1.4, 0, 900, 1.1, 900, '#3a9ae6'); L.box(0, -.62, 0, 214, .58, 214, '#f3dd9c'); L.box(0, -.6, 0, 198, .6, 198, '#58b85a');
    for (let i = 0; i < 90; i++) L.box((rnd() - .5) * 190, 0, (rnd() - .5) * 190, 6 + rnd() * 10, .01, 6 + rnd() * 10, pick(['#52b055', '#66c667']));

    /* ---- jalan, sungai, danau, jembatan ---- */
    CITY_ROADS.forEach(r => L.box((r[0] + r[2]) / 2, 0, (r[1] + r[3]) / 2, r[2] - r[0], .05, r[3] - r[1], '#5a607a'));
    for (let x = -70; x <= 58; x += 4) if (Math.abs(x) > 6 && Math.abs(x + 48) > 7) B.box(x, .06, 0, 1.8, .01, .25, '#fff');
    for (let z = -59; z <= 52; z += 4) if (Math.abs(z) > 6 && Math.abs(z + 30) > 5 && Math.abs(z - 28) > 5) B.box(0, .06, z, .25, .01, 1.8, '#fff');
    CITY_WATER.forEach((w, i) => { const cx = (w[0] + w[2]) / 2, cz = (w[1] + w[3]) / 2; if (i) L.box(cx, 0, cz, w[2] - w[0] + 3, .03, w[3] - w[1] + 3, '#ecdca0'); B.box(cx, -.1, cz, w[2] - w[0], .12, w[3] - w[1], '#4db3f0'); });
    C(-52, -100, -44, -5); C(-52, 5, -44, 100); C(44, -84, 70, -62);
    L.box(-48, 0, 0, 10, .15, 10, '#a88556'); [-4.7, 4.7].forEach(o => { L.box(-48, .15, o, 10, .8, .3, '#7a5a38'); [-4.5, 0, 4.5].forEach(px => L.box(-48 + px, .15, o, .5, 1.3, .5, '#5e4329')); });
    L.box(43, 0, -73, 4, .2, 2, '#a88556'); L.box(41.2, 0, -73, 1, .5, 2.4, '#7a5a38');

    /* ---- pijakan di titik misi ---- */
    MAP_SLOTS.forEach(s => L.box(s.x, .04, s.z, 7, .03, 4, '#ffe9a8'));

    /* ---- gunung (latar luas) ---- */
    const mount = (cx, cz, s, c1, c2, top) => { let y = 0;[[1, 6, c1], [.78, 6, c1], [.56, 5, c2], [.34, 4, top], [.16, 3, top]].forEach(l => { L.box(cx, y, cz, s * l[0], l[1], s * l[0], l[2]); y += l[1]; }); C(cx - s / 2 - .5, cz - s / 2 - .5, cx + s / 2 + .5, cz + s / 2 + .5); };
    mount(-80, -82, 28, '#8a7a66', '#a39684', '#f4f8ff'); mount(85, -86, 22, '#7d6f5e', '#9b8f7d', '#fff'); mount(-84, 80, 20, '#5d9b4a', '#79b95c', '#a6dc7a');

    /* ---- gedung ---- */
    const bld = (cx, cz, w, d, h, wall, roof, front, sign) => {
      L.box(cx, 0, cz, w, h, d, wall); L.box(cx, h, cz, w + .8, .6, d + .8, roof); C(cx - w / 2 - .6, cz - d / 2 - .6, cx + w / 2 + .6, cz + d / 2 + .6);
      const hz = front[1] !== 0, n = Math.max(2, Math.floor((hz ? w : d) / 2.6)), rows = Math.max(1, Math.floor((h - 1.4) / 2.4));
      for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) { const t = (i + .5) / n - .5, y = 2.4 + j * 2.4; if (hz) B.box(cx + t * (w - 1.6), y, cz + front[1] * (d / 2 + .05), 1.1, 1.3, .1, '#bfe6ff'); else B.box(cx + front[0] * (w / 2 + .05), y, cz + t * (d - 1.6), .1, 1.3, 1.1, '#bfe6ff'); }
      if (hz) { B.box(cx, 0, cz + front[1] * (d / 2 + .06), 1.8, 2.2, .12, '#ff9f43'); B.box(cx, h - 1, cz + front[1] * (d / 2 + .2), Math.min(w - 1, 7), .9, .25, sign); }
      else { B.box(cx + front[0] * (w / 2 + .06), 0, cz, .12, 2.2, 1.8, '#ff9f43'); B.box(cx + front[0] * (w / 2 + .2), h - 1, cz, .25, .9, Math.min(d - 1, 7), sign); }
    };
    // Perpustakaan
    bld(-32, -40, 14, 9, 8, '#7d93b8', '#34456a', [0, 1], '#9fd8ff'); [-5, -1.7, 1.7, 5].forEach(o => L.box(-32 + o, 0, -35, .8, 5.4, .8, '#f1ecff')); L.box(-32, 0, -34.4, 12, .3, 1.4, '#d9d5ee'); L.box(-32, 8.6, -40, 8, 1.2, 6, '#34456a');
    // Sekolah
    bld(32, -40, 18, 10, 8, '#d9654f', '#7a2e24', [0, 1], '#ffe28a'); L.box(32, 8.6, -40, 4, 2.6, 4, '#d9654f'); B.box(32, 9.2, -37.95, 1.8, 1.8, .12, '#fff6c8'); L.box(32, 11.2, -40, 5, .5, 5, '#7a2e24'); L.box(45, 0, -35, .25, 12, .25, '#ddd'); B.box(45.9, 10, -35, 1.6, 1, .1, '#ff5252'); C(44.5, -35.5, 45.5, -34.5);
    for (let i = 0; i < 3; i++) L.box(44 + i * 3, 0, -45, 2.2, 1.6 + i * .5, 2.2, ['#ff6b6b', '#ffd43b', '#4dabf7'][i]);
    // Toko Pizza
    bld(-34, 19, 10, 8, 5, '#f0903c', '#9b3d1c', [0, 1], '#ff5e5e'); for (let i = 0; i < 5; i++) L.box(-38 + i * 2, 3.1, 24, 2, .3, 1.6, i % 2 ? '#fff' : '#ff4d4d'); B.box(-34, 5.9, 23.2, 3, 3, .3, '#ffd54f'); B.box(-34.6, 6.5, 23.4, .8, .8, .1, '#e53935'); B.box(-33.4, 6.9, 23.4, .8, .8, .1, '#e53935'); B.box(-34, 6, 23.4, .7, .7, .1, '#e53935');
    // Menara Jam
    bld(34, 19, 6, 6, 14, '#c9b8e8', '#5a4a8a', [0, 1], '#fff6c8'); L.box(34, 14.6, 19, 5, 3.4, 5, '#e0d4f5'); L.box(34, 18, 19, 3.6, 2, 3.6, '#5a4a8a'); L.box(34, 20, 19, 1.6, 2, 1.6, '#5a4a8a'); L.box(34, 22, 19, .8, .8, .8, '#ffd54f'); B.box(34, 15.5, 21.55, 3, 3, .12, '#fffdf0'); B.box(34, 16.8, 21.65, .2, 1.2, .1, '#222'); B.box(34.4, 16.4, 21.65, .9, .2, .1, '#222');
    // Balai Kota
    bld(0, -65, 22, 8, 10, '#e8e2cf', '#7a6a4a', [0, 1], '#ffe28a'); [-8, -4.8, -1.6, 1.6, 4.8, 8].forEach(x => L.box(x, 0, -60.4, .9, 6.5, .9, '#fff')); L.box(0, 10.6, -65, 10, 2, 6, '#d9cfae'); L.box(0, 12.6, -65, 7, 2, 5, '#4a90d9'); L.box(0, 14.6, -65, 4, 2, 3, '#4a90d9'); L.box(0, 16.6, -65, .4, 3.4, .4, '#ffd54f');
    [-10.5, 10.5].forEach(x => { L.box(x, 0, -60.5, .2, 10, .2, '#ddd'); B.box(x + (x < 0 ? -.9 : .9), 9, -60.5, 1.6, .9, .1, x < 0 ? '#ff5252' : '#fff'); });
    // Lab IPA
    bld(-78, 0, 12, 16, 7, '#4fb5a5', '#1f6f63', [1, 0], '#9fffe8'); L.box(-80, 7.6, -5, 1.2, 3.5, 1.2, '#e8e8f0'); L.box(-76, 7.6, -5, 1.2, 2.5, 1.2, '#e8e8f0'); L.box(-78, 7.6, 3, 6, 1.6, 6, '#bfefe6'); L.box(-78, 9.2, 3, 4, 1.4, 4, '#bfefe6'); L.box(-78, 10.6, 3, 2, 1, 2, '#bfefe6'); B.box(-71.7, 4.6, 4, .2, 2.4, 1.4, '#7cffb0'); B.box(-71.7, 4.6, -4, .2, 2.4, 1.4, '#ff9ad5');

    /* ---- stadion ---- */
    L.box(78, 0, 0, 25, .03, 33, '#d9644a'); L.box(78, .02, 0, 18, .03, 26, '#3fae4e'); for (let i = 0; i < 5; i++) L.box(78, .05, -10 + i * 5, 18, .01, 2.5, '#4cc15d');
    B.box(78, .07, 0, 18, .01, .3, '#fff'); B.box(78, .07, -13, 18, .01, .3, '#fff'); B.box(78, .07, 13, 18, .01, .3, '#fff'); B.box(69, .07, 0, .3, .01, 26, '#fff'); B.box(87, .07, 0, .3, .01, 26, '#fff');
    [[78, -16.5, 28, 3], [78, 16.5, 28, 3]].forEach(s => { L.box(s[0], 0, s[1], s[2], 5, s[3], '#cfd3e8'); L.box(s[0], 0, s[1] + (s[1] < 0 ? 2.2 : -2.2), s[2] - 2, 2.4, 1.6, '#6f7fd6'); }); L.box(90.5, 0, 0, 3, 5, 36, '#cfd3e8'); L.box(88.6, 0, 0, 1.6, 2.4, 30, '#6f7fd6'); L.box(65.5, 0, -10.5, 3, 5, 15, '#cfd3e8'); L.box(65.5, 0, 10.5, 3, 5, 15, '#cfd3e8');
    C(64, -18, 92, -15); C(64, 15, 92, 18); C(89, -18, 92, 18); C(64, -18, 67, -3); C(64, 3, 67, 18);
    [[64, -18], [92, -18], [64, 18], [92, 18]].forEach(p => { L.box(p[0], 0, p[1], .6, 12, .6, '#9aa0b8'); B.box(p[0], 12, p[1], 2.2, .8, 2.2, '#fff6c8'); });
    L.box(69.2, 0, 0, .2, 2.4, 4, '#fff'); L.box(86.8, 0, 0, .2, 2.4, 4, '#fff'); L.box(65.6, 5.2, 0, 1, 1.4, 5, '#ff8c42'); B.box(65, 6.3, 0, .2, 1.4, 4.6, '#fff6c8');

    /* ---- taman kota (gerbang, kolam, air mancur, bunga) ---- */
    L.box(0, 0, 70, 52, .04, 32, '#6fcf6a'); L.box(0, .02, 72, 16, .04, 12, '#cfc7b0'); B.box(0, .05, 72, 14, .04, 10, '#4db3f0'); L.box(0, .05, 72, 2.4, 1.4, 2.4, '#dfe6f2'); L.box(0, 1.4, 72, .8, 2, .8, '#dfe6f2'); B.box(0, 3.4, 72, 2.2, .15, 2.2, '#8fdcff'); C(-8, 66, 8, 78);
    [[-15, 54, 22, .2], [15, 54, 22, .2], [0, 86, 52, .2]].forEach(f => { L.box(f[0], 0, f[1], f[2], .9, f[3], '#fff'); C(f[0] - f[2] / 2, f[1] - .3, f[0] + f[2] / 2, f[1] + .3); }); [-26, 26].forEach(x => { L.box(x, 0, 70, .2, .9, 32, '#fff'); C(x - .3, 54, x + .3, 86); });
    [-4.5, 4.5].forEach(x => L.box(x, 0, 54, 1, 5.4, 1, '#e8d5a8')); L.box(0, 5.4, 54, 10, 1, 1, '#e8d5a8'); B.box(0, 5.5, 53.4, 7, .8, .2, '#7ad07a');
    [[-12, 62], [12, 62], [-18, 78], [18, 78], [-12, 80], [12, 80]].forEach(p => { L.box(p[0], 0, p[1], 3, .5, .9, '#8d6b43'); L.box(p[0], .5, p[1] + .5, 3, .6, .2, '#8d6b43'); });
    for (let i = 0; i < 70; i++) { const x = (rnd() - .5) * 46, z = 56 + rnd() * 28; if (Math.abs(x) < 10 && z > 64 && z < 80) continue; L.box(x, .04, z, .6, .5, .6, pick(['#ff6b8a', '#ffd43b', '#ffffff', '#b583ff', '#ff9f43'])); }

    /* ---- rumah warga, pertanian, kincir angin, bianglala ---- */
    const house = (x, z, wall, roof) => { L.box(x, 0, z, 4, 3, 4, wall); L.box(x, 3, z, 4.8, .5, 4.8, roof); L.box(x, 3.5, z, 3.4, .9, 3.4, roof); L.box(x, 4.4, z, 1.8, .8, 1.8, roof); B.box(x, 0, z + 2.05, 1, 1.9, .1, '#ff9f43'); B.box(x - 1.3, 1.4, z + 2.05, .8, .8, .1, '#bfe6ff'); B.box(x + 1.3, 1.4, z + 2.05, .8, .8, .1, '#bfe6ff'); C(x - 2.6, z - 2.6, x + 2.6, z + 2.6); };
    [[-68, -42, '#ff8a80', '#8a3b34'], [-82, -36, '#82b1ff', '#2c4a8a'], [-66, -58, '#ffe082', '#8a6a1a'], [-80, -54, '#a5d6a7', '#2e6b34'], [-68, 40, '#ce93d8', '#5b2a7a'], [-82, 36, '#80cbc4', '#1f6a62'], [-66, 56, '#ffab91', '#8a3a1e'], [-76, 66, '#f48fb1', '#8a2a52'],
    [64, -50, '#ffcc80', '#8a5a1a'], [78, -44, '#90caf9', '#2a5a8a'], [66, -64, '#c5e1a5', '#3e6a1e'], [-18, 42, '#ffe0b2', '#8a4a2a'], [-10, 48, '#b39ddb', '#4a2a8a'], [18, 44, '#ef9a9a', '#8a2a2a'], [10, 50, '#9fa8da', '#2a3a8a'], [40, 44, '#fff59d', '#8a7a1a'], [-44, 46, '#a5d6a7', '#2e6b34']].forEach(h => house(h[0], h[1], h[2], h[3]));
    [[81, 44], [81, 62], [51, 76]].forEach(p => { L.box(p[0], 0, p[1], 12, .06, 8, '#a9763f'); for (let i = 0; i < 5; i++) L.box(p[0] - 5 + i * 2.5, .06, p[1], .9, .35, 7, pick(['#6dd25a', '#f4c542', '#e8793a', '#8bdc6a'])); });
    L.box(66, 0, 56, 5, 3, 5, '#e8d9b8'); L.box(66, 3, 56, 4, 3, 4, '#efe2c4'); L.box(66, 6, 56, 3, 3, 3, '#f4e9d0'); L.box(66, 9, 56, 3.6, 1.2, 3.6, '#b0523c'); L.box(66, 10.2, 56, 2, 1, 2, '#b0523c'); B.box(66, 0, 58.55, 1.2, 2, .1, '#8a5a2b'); C(62.8, 52.8, 69.2, 59.2);
    const mill = new T.Group(); mill.position.set(66, 8.4, 58.4); [[.8, 9.5, 0], [9.5, .8, 0]].forEach(b => part(mill, b[0], b[1], .3, 0, 0, 0, '#f2f2f2')); [[0, 4.6], [0, -4.6], [4.6, 0], [-4.6, 0]].forEach(b => part(mill, b[0] ? 2 : 1.6, b[0] ? 1.6 : 2, .35, b[0], b[1], .02, '#ff7043')); part(mill, 1, 1, 1, 0, 0, 0, '#8a5a2b'); sc.add(mill); anims.push((t) => { mill.rotation.z = t * .8; });
    L.box(-42, 0, 62, 10, .4, 3, '#8a8fb8'); [-1.8, 1.8].forEach(o => L.box(-42 + o, 0, 62, .8, 11.5, .8, '#6c7bd9')); C(-47, 60.5, -37, 63.5);
    const fw = new T.Group(); fw.position.set(-42, 11.5, 62.8); for (let i = 0; i < 4; i++) { const m = part(fw, .3, 18.4, .3, 0, 0, 0, '#e8e8f0'); m.rotation.z = i * Math.PI / 4; } for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, c = Math.cos(a) * 9, s = Math.sin(a) * 9; const r = part(fw, 2, .3, .3, c, s, 0, '#b0b8d8'); r.rotation.z = a + Math.PI / 2; part(fw, 1.4, 1.2, 1.2, c, s - .7, .2, ['#ff5252', '#ffd43b', '#4dabf7', '#7ee081'][i % 4]); } part(fw, 1.2, 1.2, 1.2, 0, 0, 0, '#ffd43b'); sc.add(fw); anims.push((t) => { fw.rotation.z = -t * .25; });

    /* ---- lampu jalan ---- */
    for (let x = -66; x <= 54; x += 12) if (Math.abs(x) > 8 && Math.abs(x + 48) > 8) [-5.8, 5.8].forEach(o => { L.box(x, 0, o, .2, 4.5, .2, '#3a3a52'); B.box(x, 4.4, o, .8, .45, .8, '#ffe9a0'); });
    for (let z = -56; z <= 50; z += 12) if (Math.abs(z) > 8 && Math.abs(z + 30) > 6 && Math.abs(z - 28) > 6) [-5.8, 5.8].forEach(o => { L.box(o, 0, z, .2, 4.5, .2, '#3a3a52'); B.box(o, 4.4, z, .8, .45, .8, '#ffe9a0'); });

    /* ---- pepohonan, bunga, pantai ---- */
    const tree = (x, z, k) => {
      const s = .85 + rnd() * .5, g = pick(['#2fa64f', '#38b85a', '#3aa050', '#f59f3a', '#f48fb1']), g2 = g === '#f59f3a' ? '#ffc266' : g === '#f48fb1' ? '#ffc1d9' : '#4fcf6e';
      if (k) { L.box(x, 0, z, .5 * s, 1.4 * s, .5 * s, '#6b4a2b'); L.box(x, 1.4 * s, z, 2.6 * s, 1.8 * s, 2.6 * s, g); L.box(x, 3.2 * s, z, 1.8 * s, 1.4 * s, 1.8 * s, g2); L.box(x, 4.6 * s, z, .8 * s, 1 * s, .8 * s, g2); }
      else { L.box(x, 0, z, .5 * s, 1.2 * s, .5 * s, '#6b4a2b'); L.box(x, 1 * s, z, 3 * s, 1.3 * s, 3 * s, '#1f8a4a'); L.box(x, 2.3 * s, z, 2.2 * s, 1.3 * s, 2.2 * s, '#27a85c'); L.box(x, 3.6 * s, z, 1.4 * s, 1.3 * s, 1.4 * s, '#37c46c'); L.box(x, 4.9 * s, z, .6 * s, 1 * s, .6 * s, '#5be08a'); }
    };
    const blocked = (x, z) => inRects(CITY_ROADS, x, z, 3) || inRects(CITY_WATER, x, z, 3) || inRects(NOGO, x, z, 1) || cols.some(c => x > c.x0 - 2.5 && x < c.x1 + 2.5 && z > c.z0 - 2.5 && z < c.z1 + 2.5) || MAP_SLOTS.some(s => Math.hypot(s.x - x, s.z - z) < 8);
    for (let i = 0; i < 560; i++) { const x = (rnd() - .5) * 190, z = (rnd() - .5) * 190; if (!blocked(x, z)) tree(x, z, rnd() < .5 ? 0 : 1); }
    for (let i = 0; i < 260; i++) { const x = (rnd() - .5) * 190, z = (rnd() - .5) * 190; if (!blocked(x, z)) L.box(x, 0, z, .5, .5 + rnd() * .3, .5, pick(['#ff6b8a', '#ffd43b', '#ffffff', '#b583ff', '#ff9f43'])); }
    [[-14, 66], [14, 66], [-20, 72], [20, 72], [-10, 84], [10, 84], [-22, 60], [22, 60]].forEach(p => tree(p[0], p[1], p[0] % 2 ? 1 : 0));
    for (let i = -90; i <= 90; i += 15) [[i, 96.5], [i + 6, -96.5], [96.5, i + 3], [-96.5, i + 8]].forEach(p => { const x = p[0], z = p[1]; if (inRects(CITY_WATER, x, z, 6)) return; L.box(x, 0, z, .5, 5, .5, '#8a6a3a'); L.box(x, 5, z, 4, .3, .7, '#2db35c'); L.box(x, 5, z, .7, .3, 4, '#2db35c'); L.box(x, 5.3, z, 1, .5, 1, '#1f9a4a'); });
    for (let i = 0; i < 14; i++) { const x = -90 + i * 14 + rnd() * 6, z = 100 + rnd() * 4; L.box(x, 0, z, .2, 3, .2, '#ddd'); L.box(x, 3, z, 2.6, .3, 2.6, pick(['#ff5252', '#ffd54f', '#4dabf7', '#ffffff'])); L.box(x + 1.8, 0, z + .6, 1.6, .4, .7, '#fff'); }

    /* ---- kendaraan (hiasan bergerak) ---- */
    [['x', -70, 58, 2, 8, '#ff5252', 0], ['x', -66, 50, 2, 5.5, '#4dabf7', 0], ['z', -58, 50, 2, 7, '#ffd43b', 0], ['z', -52, 46, 2, 5, '#7ee081', 0], ['x', -40, 40, 2.2, 6, '#b583ff', -30], ['x', -40, 40, 2.2, 4.5, '#ff9f43', 28], ['x', -40, 40, 2.2, 6.5, '#4dd0c8', 28], ['x', -40, 40, 2.2, 4, '#ff7aa8', -30]].forEach((c, n) => {
      const g = new T.Group(); part(g, 2, .8, 4.2, 0, .7, 0, c[5]); part(g, 1.7, .8, 2, 0, 1.45, -.2, '#cfeaff'); [-1, 1].forEach(a => [-1.4, 1.4].forEach(b => part(g, .35, .7, .8, a * 1.05, .35, b, '#222'))); sc.add(g);
      let p = c[1] + (c[2] - c[1]) * ((n * .37) % 1), dir = n % 2 ? -1 : 1;
      anims.push((t, dt) => { p += dir * c[4] * dt; if (p > c[2]) { p = c[2]; dir = -1; } else if (p < c[1]) { p = c[1]; dir = 1; }
        if (c[0] === 'x') { g.position.set(p, 0, c[6] + (dir > 0 ? c[3] : -c[3])); g.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2; } else { g.position.set(c[6] + (dir > 0 ? -c[3] : c[3]), 0, p); g.rotation.y = dir > 0 ? 0 : Math.PI; } });
    });

    /* ---- langit: kubah gradasi, matahari, awan ---- */
    const dg = new T.SphereGeometry(520, 24, 12), pos = dg.attributes.position, cc = new Float32Array(pos.count * 3), hz = new T.Color('#d6f0ff'), zn = new T.Color('#3f9bf0'), tmp = new T.Color();
    for (let i = 0; i < pos.count; i++) { tmp.copy(hz).lerp(zn, clamp(pos.getY(i) / 520 * 1.4, 0, 1)); cc[i * 3] = tmp.r; cc[i * 3 + 1] = tmp.g; cc[i * 3 + 2] = tmp.b; }
    dg.setAttribute('color', new T.BufferAttribute(cc, 3)); const dome = new T.Mesh(dg, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide, fog: false, depthWrite: false })); dome.renderOrder = -2; sc.add(dome);
    const sun = new T.Mesh(new T.SphereGeometry(16, 16, 12), new T.MeshBasicMaterial({ color: 0xfff3a0, fog: false })); sun.position.set(180, 230, -300); sc.add(sun);
    const halo = new T.Mesh(new T.SphereGeometry(26, 16, 12), new T.MeshBasicMaterial({ color: 0xfff7c8, transparent: true, opacity: .35, fog: false, depthWrite: false })); halo.position.copy(sun.position); sc.add(halo);
    const cm = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .94, fog: false });
    for (let i = 0; i < 14; i++) { const g = new T.Group(); [[0, 0, 0, 14, 3, 7], [-5, 1.2, 1, 8, 3, 6], [5, 1, -1, 9, 2.6, 6], [0, 2.4, 0, 8, 2.5, 5]].forEach(p => { const m = new T.Mesh(geo(p[3], p[4], p[5]), cm); m.position.set(p[0], p[1], p[2]); g.add(m); }); g.position.set((rnd() - .5) * 460, 60 + rnd() * 34, (rnd() - .5) * 380); g.scale.setScalar(.8 + rnd()); sc.add(g); const sp = 1.2 + rnd() * 1.8; anims.push((t, dt) => { g.position.x += sp * dt; if (g.position.x > 250) g.position.x = -250; }); }

    sc.add(L.mesh(new T.MeshLambertMaterial({ vertexColors: true })), B.mesh(new T.MeshBasicMaterial({ vertexColors: true })));
    return (t, dt) => { for (let i = 0; i < anims.length; i++) anims[i](t, dt); };
  }

  const mat = c => matC[c] || (matC[c] = new T.MeshLambertMaterial({ color: c }));
  const geo = (w, h, d) => { const k = w + '_' + h + '_' + d; return geoC[k] || (geoC[k] = new T.BoxGeometry(w, h, d)); };
  function part(g, w, h, d, x, y, z, col, op) { const m = new T.Mesh(geo(w, h, d), op ? new T.MeshLambertMaterial({ color: col, transparent: true, opacity: op }) : mat(col)); m.position.set(x, y, z); g.add(m); return m; }
  function makeAvatar(i) {
    const a = AVATARS[(i | 0) % 8], g = new T.Group(), body = new T.Group(); g.add(body);
    const legL = new T.Group(), legR = new T.Group(), armL = new T.Group(), armR = new T.Group();
    legL.position.set(-.28, .9, 0); legR.position.set(.28, .9, 0); armL.position.set(-.76, 2, 0); armR.position.set(.76, 2, 0);
    part(legL, .46, .9, .5, 0, -.45, 0, a.pants); part(legR, .46, .9, .5, 0, -.45, 0, a.pants); part(legL, .5, .2, .6, 0, -.8, .05, '#1b1b2f'); part(legR, .5, .2, .6, 0, -.8, .05, '#1b1b2f');
    part(armL, .36, 1, .4, 0, -.5, 0, a.skin); part(armR, .36, 1, .4, 0, -.5, 0, a.skin);
    body.add(legL, legR, armL, armR); part(body, 1.1, 1.1, .6, 0, 1.45, 0, a.shirt);
    part(body, .95, .95, .95, 0, 2.5, 0, a.skin); part(body, 1.02, .3, 1.02, 0, 3.08, 0, a.hair); part(body, .12, .12, .05, -.22, 2.55, .48, '#1b1b2f'); part(body, .12, .12, .05, .22, 2.55, .48, '#1b1b2f');
    if (a.acc === 'helm') part(body, 1.3, 1.3, 1.3, 0, 2.55, 0, a.c, .32); else if (a.acc === 'antena') { part(body, .12, .5, .12, 0, 3.4, 0, '#f2f4ff'); part(body, .3, .3, .3, 0, 3.75, 0, a.c); }
    else if (a.acc === 'telinga') { part(body, .3, .35, .2, -.3, 3.35, 0, a.c); part(body, .3, .35, .2, .3, 3.35, 0, a.c); } else if (a.acc === 'topi') { part(body, 1.5, .1, 1.5, 0, 3.15, 0, a.c); part(body, .9, .6, .9, 0, 3.5, 0, a.c); part(body, .5, .5, .5, 0, 4, 0, a.c); }
    else if (a.acc === 'duri') { [-.25, .25].forEach(x => part(body, .2, .3, .2, x, 3.3, 0, a.c)); part(body, .2, .45, .2, 0, 3.4, 0, a.c); } else if (a.acc === 'ikat') part(body, 1, .16, 1, 0, 2.7, 0, a.c);
    else if (a.acc === 'syal') { part(body, 1.2, .25, .7, 0, 2.05, 0, a.c); part(body, .25, .8, .1, .35, 1.6, .38, a.c); } else if (a.acc === 'ekor') part(body, .35, .35, .9, 0, 1, -.7, a.c);
    g.userData = { legL, legR, armL, armR, body, ph: Math.random() * 6 }; g.scale.setScalar(.85); return g;
  }
  function animate(g, moving, dt, rev) {
    const u = g.userData; u.ph += dt * (moving ? (rev ? -11 : 11) : 0); const s = moving ? Math.sin(u.ph) * .85 : 0;
    u.legL.rotation.x = s; u.legR.rotation.x = -s; u.armL.rotation.x = -s; u.armR.rotation.x = s; u.body.position.y = moving ? Math.abs(Math.sin(u.ph)) * .12 : Math.sin(performance.now() / 600 + u.ph) * .03;
  }

  function label(id, text, cls) { let el = tags[id]; if (!el) { el = document.createElement('div'); el.className = 'tagp ' + (cls || ''); $('#wlabels').appendChild(el); tags[id] = el; } if (el._t !== text) { el.textContent = text; el._t = text; } return el; }
  function place(el, v, w, h, off) { v.project(camera); if (v.z > 1 || v.z < -1) { el.style.display = 'none'; return false; } el.style.display = ''; el.style.transform = 'translate3d(' + Math.round((v.x * .5 + .5) * w) + 'px,' + Math.round((-v.y * .5 + .5) * h + (off || 0)) + 'px,0) translate(-50%,-100%)'; return true; }

  function collide(x, z) {
    for (const c of colliders) {
      if (x > c.x0 - .45 && x < c.x1 + .45 && z > c.z0 - .45 && z < c.z1 + .45) {
        const dx = Math.min(x - (c.x0 - .45), c.x1 + .45 - x), dz = Math.min(z - (c.z0 - .45), c.z1 + .45 - z);
        if (dx < dz) x = (x - c.x0 < c.x1 - x) ? c.x0 - .45 : c.x1 + .45; else z = (z - c.z0 < c.z1 - z) ? c.z0 - .45 : c.z1 + .45;
      }
    }
    return [clamp(x, -94, 94), clamp(z, -94, 94)];
  }

  function frame(t) {
    raf = 0; if (!running) return; raf = requestAnimationFrame(frame);
    const dt = Math.min(.05, (t - last) / 1000 || .016); last = t;
    if (dt > .034) { if (++slowFrames > 50 && !dprLow) { dprLow = true; renderer.setPixelRatio(1); resize(); } } else slowFrames = Math.max(0, slowFrames - 1);
    let ix = inp.x, iy = inp.y; const k = inp.keys;
    if (k.ArrowLeft || k.a) ix -= 1; if (k.ArrowRight || k.d) ix += 1; if (k.ArrowUp || k.w) iy -= 1; if (k.ArrowDown || k.s) iy += 1;
    const m = Math.hypot(ix, iy); st.moving = m > .12; let rev = false;
    if (k.q) st.r += 1.9 * dt; if (k.r) st.r -= 1.9 * dt;   // Q / R = putar pandangan
    if (st.moving) {
      const f = Math.min(1, m), ux = ix / m, uy = iy / m;
      if (Math.abs(ux) > .22) st.r -= ux * f * TURN * dt;   // belok kiri/kanan: karakter & kamera berputar bersama
      const fx = Math.sin(st.r), fz = Math.cos(st.r), rx = -Math.cos(st.r), rz = Math.sin(st.r), fw = -uy * (uy > 0 ? .6 : 1), sd = ux * .5, sp = SPEED * f * dt;
      [st.x, st.z] = collide(st.x + (fx * fw + rx * sd) * sp, st.z + (fz * fw + rz * sd) * sp); rev = uy > .25 && Math.abs(ux) < .7;
    }
    if (inp.jump && st.y <= 0.001) { st.vy = 7.5; inp.jump = false; Snd.sfx('jump'); } st.vy -= 20 * dt; st.y = Math.max(0, st.y + st.vy * dt); if (st.y === 0 && st.vy < 0) st.vy = 0;
    me.position.set(st.x, st.y, st.z); let dr = st.r - me.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); me.rotation.y += dr * Math.min(1, dt * 14); animate(me, st.moving && st.y < .05, dt, rev);
    remotes.forEach(r => { const dx = r.tx - r.g.position.x, dz = r.tz - r.g.position.z, d = Math.hypot(dx, dz), mv = d > .15; r.g.position.x += dx * Math.min(1, dt * 3.2); r.g.position.z += dz * Math.min(1, dt * 3.2); const tg = r.tr != null ? r.tr : (mv ? Math.atan2(dx, dz) : null); if (tg != null) { let a = tg - r.g.rotation.y; a = Math.atan2(Math.sin(a), Math.cos(a)); r.g.rotation.y += a * Math.min(1, dt * 8); } animate(r.g, mv, dt); });
    const W = canvas.clientWidth, H = canvas.clientHeight, portrait = H > W, dist = portrait ? 13 : 11, hgt = portrait ? 8.5 : 7.5;
    let da = st.r - cyaw; da = Math.atan2(Math.sin(da), Math.cos(da)); cyaw += da * Math.min(1, dt * 5);
    const cfx = Math.sin(cyaw), cfz = Math.cos(cyaw), crx = -Math.cos(cyaw), crz = Math.sin(cyaw), k6 = Math.min(1, dt * 8);
    camera.position.x += (st.x - cfx * dist - camera.position.x) * k6; camera.position.z += (st.z - cfz * dist - camera.position.z) * k6; camera.position.y += (hgt - camera.position.y) * Math.min(1, dt * 4);
    camera.lookAt(st.x + cfx * 6, 1.2, st.z + cfz * 6);
    if (anim) anim(t / 1000, dt);
    renderer.render(scene, camera);
    // label & marker (DOM overlay)
    const v = new T.Vector3(); v.set(st.x, 3.9, st.z); const meEl = label('me', meInfo.nama, 'me'); if (opts.names) place(meEl, v, W, H); else meEl.style.display = 'none';
    const arr = []; remotes.forEach((r, id) => arr.push([id, r, Math.hypot(r.g.position.x - st.x, r.g.position.z - st.z)])); arr.sort((a, b) => a[2] - b[2]);
    arr.forEach((a, i) => { const el = label(a[0], a[1].text); if (opts.names && i < 40 && a[2] < 90) { v.set(a[1].g.position.x, 3.9, a[1].g.position.z); place(el, v, W, H); el.style.opacity = a[2] < 28 ? '1' : '.8'; } else el.style.display = 'none'; });
    let nm = null, nd = 1e9;
    missions.forEach(ms => { const s = SLOT[ms.lokasi]; if (!s) return; const d = Math.hypot(s.x - st.x, s.z - st.z), el = markers[ms.id]; if (!el) return; v.set(s.x, 5.2, s.z); if (place(el, v, W, H)) { el.lastChild.textContent = d < 30 && ms.status !== 'selesai' ? Math.round(d) + 'm' : ''; } if (ms.status !== 'selesai' && d < nd) { nd = d; nm = ms; } });
    const was = near; near = nd < 6 ? nm : null; if (was !== near) { $('#bAct').classList.toggle('near', !!near); if (near) Snd.sfx('open'); }
    const ht = near ? '📍 ' + near.judul : idleHint; if (ht !== hintCache) { hintCache = ht; const he = $('#hHint'); he.classList.toggle('hide', !ht); if (ht) he.textContent = ht; }
    const gm = (target && missions.find(m => m.id === target && m.status !== 'selesai')) || nm;   // panah petunjuk ke misi belum selesai
    if (gEl) { const gs = gm && SLOT[gm.lokasi]; if (!gs) { if (gShow) { gEl.classList.add('hide'); gShow = false; } } else { const dx = gs.x - st.x, dz = gs.z - st.z, dd = Math.round(Math.hypot(dx, dz)), key = gm.id + '|' + dd; if (!gShow) { gEl.classList.remove('hide'); gShow = true; } if (key !== gKey) { gKey = key; gT.textContent = dd + ' m'; gEl.title = gs.nama; } gA.style.transform = 'rotate(' + Math.round(Math.atan2(dx * crx + dz * crz, dx * cfx + dz * cfz) * 180 / Math.PI) + 'deg)'; } }
    plates.forEach(p => { p.material.opacity = (p.userData.o || .35) + Math.sin(t / 300) * .1; });
  }

  function resize() { if (!ok) return; const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.fov = h > w ? 72 : 60; camera.aspect = w / h; camera.updateProjectionMatrix(); }

  function initInput() {
    const j = $('#joy'), k = $('#joyK'); let act = false, pid = null;
    const mv = e => { const r = j.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; let dx = e.clientX - cx, dy = e.clientY - cy; const m = Math.hypot(dx, dy), mx = r.width * .36; if (m > mx) { dx *= mx / m; dy *= mx / m; } k.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'; inp.x = dx / mx; inp.y = dy / mx; };
    j.addEventListener('pointerdown', e => { act = true; pid = e.pointerId; j.setPointerCapture(pid); mv(e); e.preventDefault(); });
    j.addEventListener('pointermove', e => { if (act && e.pointerId === pid) mv(e); });
    const rs = () => { act = false; inp.x = inp.y = 0; k.style.transform = ''; }; j.addEventListener('pointerup', rs); j.addEventListener('pointercancel', rs);
    $('#bJump').addEventListener('click', () => { inp.jump = true; });
    $('#bAct').addEventListener('click', () => interact());
    window.addEventListener('keydown', e => { if (App.view !== 'v-world' || /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '') || $('#ov').classList.contains('on')) return; const kk = e.key.length === 1 ? e.key.toLowerCase() : e.key; if ('wasdqr'.includes(kk) && kk.length === 1 || kk.startsWith('Arrow')) { inp.keys[kk] = true; e.preventDefault(); } else if (kk === ' ') { inp.jump = true; e.preventDefault(); } else if (kk === 'e' || kk === 'Enter') interact(); });
    window.addEventListener('keyup', e => { const kk = e.key.length === 1 ? e.key.toLowerCase() : e.key; delete inp.keys[kk]; });
    window.addEventListener('blur', () => { inp.keys = {}; });
    // geser layar kiri/kanan = putar pandangan (karakter ikut menghadap ke depan)
    let dg = null; canvas.addEventListener('pointerdown', e => { dg = { id: e.pointerId, x: e.clientX }; try { canvas.setPointerCapture(e.pointerId); } catch (x) { } });
    canvas.addEventListener('pointermove', e => { if (dg && e.pointerId === dg.id) { st.r += (e.clientX - dg.x) * .0085; dg.x = e.clientX; } });
    const dgEnd = () => { dg = null; }; canvas.addEventListener('pointerup', dgEnd); canvas.addEventListener('pointercancel', dgEnd);
    new ResizeObserver(resize).observe($('#v-world'));
  }
  const interact = () => { if (near && onInteract) { Snd.sfx('tap'); onInteract(near); } else toast('Dekati tanda seru kuning (!) dulu ya.', 'in', 1800); };

  async function init() {
    if (ready) return ready;
    return ready = (async () => {
      canvas = $('#world'); gEl = $('#mGuide'); gA = $('#gArrow'); gT = $('#gTxt'); initInput();
      try {
        await LIB.three(); T = window.THREE;
        renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
        scene = new T.Scene(); atmos(scene);
        camera = new T.PerspectiveCamera(55, 1, .5, 900); camera.position.set(0, 9, 22);
        anim = buildCity(scene, colliders); me = makeAvatar(0); scene.add(me); ok = true; resize();
      } catch (e) { failed = true; canvas.style.display = 'none'; $('#hHint').textContent = 'Grafik 3D tidak tersedia di perangkat ini. Buka daftar Misi untuk tetap bermain.'; }
    })();
  }
  function setMe(info) { meInfo = info; if (ok && me) { const p = me.position.clone(), r = me.rotation.y; scene.remove(me); me = makeAvatar(info.avatar); me.position.copy(p); me.rotation.y = r; scene.add(me); } }
  function setMissions(list) {
    missions = list; Object.values(markers).forEach(e => e.remove()); Object.keys(markers).forEach(k => delete markers[k]); plates.splice(0).forEach(p => scene && scene.remove(p));
    list.forEach(ms => { const el = document.createElement('button'); el.type = 'button'; el.className = 'mk' + (ms.status === 'selesai' ? ' done' : ''); el.innerHTML = '<b>' + (ms.status === 'selesai' ? '✓' : '!') + '</b><span></span>'; el.setAttribute('aria-label', 'Misi ' + ms.judul); el.addEventListener('click', () => { if (onInteract) onInteract(ms); }); $('#wlabels').appendChild(el); el.style.pointerEvents = 'auto'; markers[ms.id] = el;
      if (ok && SLOT[ms.lokasi]) { const s = SLOT[ms.lokasi], dn = ms.status === 'selesai', p = new T.Mesh(geo(3.6, .06, 3.6), new T.MeshBasicMaterial({ color: dn ? 0x4be38a : 0xffc83d, transparent: true, opacity: .5 })); p.position.set(s.x, .22, s.z); p.userData.o = .4; scene.add(p); plates.push(p);
        if (!dn) { const bm = new T.Mesh(geo(1.4, 70, 1.4), new T.MeshBasicMaterial({ color: 0xffd45e, transparent: true, opacity: .3, depthWrite: false, fog: false })); bm.position.set(s.x, 35, s.z); bm.userData.o = .26; scene.add(bm); plates.push(bm); } } });
    if (target && !list.some(m => m.id === target && m.status !== 'selesai')) target = null;
  }
  function setOthers(list) {
    const seen = {}; list.forEach(o => {
      seen[o.id] = 1; let r = remotes.get(o.id);
      if (!r) { if (!ok) return; const g = makeAvatar(o.av); g.position.set(o.x, 0, o.z); scene.add(g); r = { g, av: o.av }; remotes.set(o.id, r); }
      if (r.av !== o.av && ok) { const p = r.g.position.clone(); scene.remove(r.g); r.g = makeAvatar(o.av); r.g.position.copy(p); scene.add(r.g); r.av = o.av; }
      r.tx = o.x; r.tz = o.z; r.tr = typeof o.r === 'number' ? o.r : null; r.text = o.n;
    });
    remotes.forEach((r, id) => { if (!seen[id]) { scene.remove(r.g); remotes.delete(id); if (tags[id]) { tags[id].remove(); delete tags[id]; } } });
  }
  function start() { if (running) return; running = true; last = performance.now(); resize(); if (ok && !raf) raf = requestAnimationFrame(frame); }
  function stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; inp.x = inp.y = 0; inp.keys = {}; }
  function reset() { stop(); remotes.forEach(r => scene && scene.remove(r.g)); remotes.clear(); $('#wlabels').innerHTML = ''; Object.keys(tags).forEach(k => delete tags[k]); Object.keys(markers).forEach(k => delete markers[k]); }
  return {
    init, start, stop, reset, setMe, setMissions, setOthers, setIdle: t => { idleHint = t || null; }, setOpts: o => { Object.assign(opts, o); }, setTarget: id => { target = id || null; },
    // Kit bersama: dipakai mode pengawas CCTV guru agar kota & avatarnya identik dengan tampilan HP siswa
    kit: { ensure: async () => { await LIB.three(); T = window.THREE; }, atmos, buildCity, makeAvatar, animate }, get ok() { return ok; }, get failed() { return failed; },
    state: () => ({ x: Math.round(st.x * 10) / 10, z: Math.round(st.z * 10) / 10, r: Math.round(st.r * 100) / 100 }),
    onInteract: f => { onInteract = f; }, nearest: () => near, remotes: () => Array.from(remotes.entries()).map(([id, r]) => ({ id, x: r.tx, z: r.tz, text: r.text })), pos: () => st
  };
})();
