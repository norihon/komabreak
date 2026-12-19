// =============================================================
//  コマの3Dモデル（three.js）
//  メインブレード = 銀の刃 + カラークリア + 中央エンブレム
//  サブブレード   = カラークリア
//  ピン           = 単色（クリアではない）
//  新しい刃の形は BLADE_PROFILES に関数を追加すると使えます。
// =============================================================
(function () {
  const TAU = Math.PI * 2;
  const texCache = {};
  let envMap = null;

  KB.setEnvMap = m => { envMap = m; };

  // three r128 では 16進カラーがリニア扱いになり、sRGB出力で白っぽくなるので補正する
  KB.linearize = function (root) {
    root.traverse(o => {
      if (!o.material) return;
      for (const m of [].concat(o.material)) {
        if (m.userData.lin) continue;
        m.userData.lin = true;
        if (m.color) m.color.convertSRGBToLinear();
        if (m.emissive && !m.emissiveMap) m.emissive.convertSRGBToLinear();
      }
    });
    return root;
  };

  function loadTex(url) {
    if (!texCache[url]) {
      const t = new THREE.TextureLoader().load(url);
      t.encoding = THREE.sRGBEncoding;
      t.anisotropy = 4;
      texCache[url] = t;
    }
    return texCache[url];
  }

  // 刃の外形：1枚分の区間 ph(0〜1) → 外への張り出し 0〜1
  const BLADE_PROFILES = {
    // アッパー：長いスロープで、後ろ側が切り立つ
    upper: ph => ph < 0.82 ? Math.pow(ph / 0.82, 1.3) : 1 - (ph - 0.82) / 0.18,
    // とがり：鋭い牙
    sharp: ph => ph < 0.7 ? Math.pow(ph / 0.7, 2.6) : Math.max(0, 1 - (ph - 0.7) / 0.12),
    // 丸み：なめらかな山
    round: ph => Math.pow(0.5 - 0.5 * Math.cos(ph * TAU), 0.45) * 0.9,
    // 炎型：反り返った刃
    flame: ph => ph < 0.62 ? Math.sin(ph / 0.62 * Math.PI / 2) : Math.max(0, 1 - (ph - 0.62) / 0.3),
    // 重厚：台形のブロック
    // サソリの尾：反り返ったフック
    hook: ph => ph < 0.5 ? Math.pow(ph / 0.5, 0.8) : ph < 0.62 ? 1 - (ph - 0.5) / 0.12 * 0.45 : ph < 0.72 ? 0.55 + (ph - 0.62) / 0.1 * 0.25 : Math.max(0, 0.8 - (ph - 0.72) / 0.1 * 0.8),
    // クワガタ：大アゴ（2つに分かれた先端）
    pincer: ph => ph < 0.3 ? Math.pow(ph / 0.3, 1.5) : ph < 0.36 ? 1 - (ph - 0.3) / 0.06 * 0.45 : ph < 0.44 ? 0.55 + (ph - 0.36) / 0.08 * 0.4 : Math.max(0, 0.95 - (ph - 0.44) / 0.08),
    // カマキリ：三日月の鎌
    sickle: ph => ph < 0.55 ? Math.sin(ph / 0.55 * Math.PI / 2) * (0.6 + 0.4 * ph / 0.55) : Math.max(0, 1 - (ph - 0.55) / 0.08),
    // 竜の爪：鋭くカーブした爪
    claw: ph => ph < 0.6 ? Math.pow(ph / 0.6, 1.6) : ph < 0.66 ? 1 - (ph - 0.6) / 0.06 * 0.3 : Math.max(0, 0.7 - (ph - 0.66) / 0.1 * 0.7),
    // 翼：羽根が重なったギザギザ
    wing: ph => { const f = ph < 0.75 ? ph / 0.75 : Math.max(0, 1 - (ph - 0.75) / 0.1); return f * (0.82 + 0.18 * Math.abs(Math.sin(ph * Math.PI * 4))); },
    // パンダの手：丸い手に小さな爪
    paw: ph => ph < 0.55 ? 0.75 * Math.sin(ph / 0.55 * Math.PI) : ph < 0.62 ? 0.5 + (ph - 0.55) / 0.07 * 0.5 : Math.max(0, 1 - (ph - 0.62) / 0.06),
    // ネコ：細いヒゲのような刃
    whisker: ph => ph < 0.4 ? Math.pow(ph / 0.4, 2) * 0.9 : Math.max(0, 0.9 - (ph - 0.4) / 0.08 * 0.9),
    // 角：長く伸びた先端
    horn: ph => ph < 0.5 ? Math.pow(ph / 0.5, 2.4) : Math.max(0, 1 - (ph - 0.5) / 0.08),
    // サボテン：細いトゲ
    spike: ph => ph < 0.5 ? Math.pow(ph / 0.5, 3) * 0.95 : Math.pow(Math.max(0, 1 - (ph - 0.5) / 0.18), 1.5) * 0.95,
    // ハンマー：大きな1枚刃（T字の頭）
    hammer: ph => ph < 0.03 ? ph / 0.03 : ph < 0.11 ? 1 : ph < 0.15 ? 0.55 : ph < 0.23 ? 1 : ph < 0.27 ? 1 - (ph - 0.23) / 0.04 : 0,
    // 角（つの）：枝分かれした刃
    antler: ph => ph < 0.35 ? ph / 0.35 * 0.7 : ph < 0.45 ? 0.7 - (ph - 0.35) * 3 : ph < 0.7 ? 0.4 + Math.sin((ph - 0.45) / 0.25 * Math.PI / 2) * 0.6 : Math.max(0, 1 - (ph - 0.7) / 0.12),
    // ゴツゴツの装甲（刃なし）
    rugged: ph => 0.35 + 0.18 * Math.pow(Math.sin(ph * Math.PI), 2),
    heavy: ph => { const e = 0.08; if (ph < 0.08) return 0.35 + 0.65 * ph / e; if (ph < 0.72) return 1; if (ph < 0.8) return 1 - 0.65 * (ph - 0.72) / e; return 0.35; },
  };
  KB.BLADE_PROFILES = BLADE_PROFILES;

  function polarShape(n, fn, rIn, rOut, steps = 360, rot = 0) {
    const s = new THREE.Shape();
    for (let i = 0; i <= steps; i++) {
      const a = i / steps * TAU;
      const ph = ((a * n / TAU) + rot) % 1;
      const r = rIn + (rOut - rIn) * fn(ph);
      // 時計回りの回転で刃先が前に来るよう反転
      const x = Math.cos(-a) * r, y = Math.sin(-a) * r;
      i === 0 ? s.moveTo(x, y) : s.lineTo(x, y);
    }
    return s;
  }

  function extrudeUp(shape, depth, bevel = 0.02) {
    const g = new THREE.ExtrudeGeometry(shape, {
      depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 4,
    });
    g.rotateX(-Math.PI / 2); // 押し出し方向を上(Y)へ
    g.translate(0, bevel, 0);
    g.computeVertexNormals();
    return g;
  }

  const metal = (c = 0xf0f3f8) => new THREE.MeshStandardMaterial({ color: c, metalness: 1, roughness: 0.12, envMap, envMapIntensity: 1.6 });
  const darkMetal = () => new THREE.MeshStandardMaterial({ color: 0x4a505e, metalness: 1, roughness: 0.3, envMap, envMapIntensity: 0.9 });
  function clear(color, op = 0.62) {
    const c = new THREE.Color(color);
    const hsl = c.getHSL({});
    const dark = hsl.l < 0.3;
    // 色を濃く：彩度を上げて少し暗めに
    if (hsl.s < 0.3 && !dark) c.setHSL(hsl.h, 0.05, 0.82); else if (!dark) c.setHSL(hsl.h, Math.min(1, hsl.s * 1.15 + 0.1), hsl.l * 0.6); else c.multiplyScalar(0.55);
    return new THREE.MeshPhysicalMaterial({
      color: c, transparent: true, opacity: dark ? 0.95 : Math.min(0.93, op + 0.3), roughness: 0.08, metalness: 0.0,
      clearcoat: 0.6, clearcoatRoughness: 0.08, envMap, envMapIntensity: 0.55,
      emissive: c.clone().multiplyScalar(dark ? 0.1 : 0.35),
    });
  }
  function solid(color) {
    const c = new THREE.Color(color);
    return new THREE.MeshStandardMaterial({ color: c, roughness: 0.38, metalness: 0.15, envMap, envMapIntensity: 0.6 });
  }

  // ---------------- メインブレード ----------------
  function buildBlade(spec) {
    const bl = spec.blade, R = bl.radius, T = bl.thickness;
    const fn = BLADE_PROFILES[bl.profile] || BLADE_PROFILES.round;
    const g = new THREE.Group();
    const rIn = R * 0.46;                 // エンブレムの台座
    const ringR = R * 0.64;               // 銀の刃の付け根

    // 銀の刃（下段）：付け根リング＋外へ張り出す刃
    const N = bl.shapeN || bl.blades || 1;
    const mt = () => metal(bl.metal ? new THREE.Color(bl.metal).getHex() : undefined);
    const outer = polarShape(N, fn, ringR, R);
    const hole = new THREE.Path(); hole.absarc(0, 0, R * 0.57, 0, TAU, true);
    outer.holes.push(hole);
    const geo = extrudeUp(outer, T * 0.46, 0.025);
    // アッパー刃：回転の前側を下げてすくい上げる形に / 炎型は少し反らせる
    if (bl.profile === 'upper' || bl.profile === 'flame') {
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), z = pos.getZ(i), r = Math.hypot(x, z);
        if (r < ringR) continue;
        let a = Math.atan2(z, x); if (a < 0) a += TAU;
        const ph = (a * N / TAU) % 1;
        const k = (r - ringR) / (R - ringR);
        const drop = bl.profile === 'upper' ? Math.min(ph, 0.82) / 0.82 * 0.2 * k : Math.sin(ph * Math.PI) * 0.06 * k;
        pos.setY(i, pos.getY(i) - drop);
      }
      geo.computeVertexNormals();
    }
    g.add(new THREE.Mesh(geo, mt()));
    // 銀の刃（上段）：一回り小さい段を重ねて立体的に
    const step = polarShape(N, ph => Math.max(0, fn(ph) - 0.15) / 0.85, ringR * 1.04, R * 0.9);
    const sh = new THREE.Path(); sh.absarc(0, 0, ringR * 0.98, 0, TAU, true); step.holes.push(sh);
    const sm = new THREE.Mesh(extrudeUp(step, T * 0.16, 0.012), mt());
    sm.position.y = T * 0.46;
    g.add(sm);
    // 付け根の黒い溝
    const groove = new THREE.Mesh(new THREE.CylinderGeometry(ringR * 1.01, ringR * 1.01, T * 0.5, 64, 1, true), darkMetal());
    groove.position.y = T * 0.5;
    g.add(groove);

    // カラークリアの本体：刃の形に沿って色が見える
    const body = polarShape(N, ph => fn(ph) * 0.85, R * 0.58, R * 0.84, 300);
    const bh = new THREE.Path(); bh.absarc(0, 0, rIn * 0.95, 0, TAU, true); body.holes.push(bh);
    const bm = new THREE.Mesh(extrudeUp(body, T * 0.7, 0.025), clear(bl.color));
    bm.position.y = T * 0.12;
    g.add(bm);
    // 中央の台座
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(rIn, rIn * 1.08, T * 0.92, 56), darkMetal());
    hub.position.y = T * 0.46;
    g.add(hub);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rIn * 0.98, 0.02, 10, 56), metal());
    ring.rotation.x = Math.PI / 2; ring.position.y = T * 0.92;
    g.add(ring);
    // エンブレム
    const em = new THREE.Mesh(new THREE.CircleGeometry(rIn * 0.94, 56), new THREE.MeshStandardMaterial({
      map: loadTex(bl.emblem), transparent: true, roughness: 0.3, metalness: 0.05,
      emissive: 0xffffff, emissiveMap: loadTex(bl.emblem), emissiveIntensity: 0.32,
    }));
    em.rotation.x = -Math.PI / 2; em.position.y = T * 0.92 + 0.004;
    g.add(em);
    return g;
  }

  // ---------------- サブブレード（ラチェット） ----------------
  const SUB_PROFILES = {
    0: () => 0.12,
    1: ph => ph < 0.3 ? Math.sin(ph / 0.3 * Math.PI) : 0,
    3: ph => ph < 0.4 ? Math.sin(ph / 0.4 * Math.PI) : 0,
    9: ph => ph < 0.5 ? Math.sin(ph / 0.5 * Math.PI) * 0.8 : 0,
    4: ph => Math.pow(Math.max(0, Math.sin(ph * Math.PI)), 0.8) * 0.85,
    5: ph => ph < 0.65 ? Math.min(1, Math.sin(ph / 0.65 * Math.PI) * 1.4) : 0,
    6: ph => ph < 0.5 ? Math.sin(ph / 0.5 * Math.PI) : 0,
  };
  function buildSub(spec) {
    const s = spec.sub, H = spec.subH, R = spec.r;
    const g = new THREE.Group();
    const r0 = R * 0.46, r1 = R * (s.count === 1 ? 0.7 : 0.62);
    let fn = SUB_PROFILES[s.count] || SUB_PROFILES[4];
    let n = Math.max(1, s.count);
    if (s.count === 6) { // 2種類の刃を交互に
      n = 3; const base = SUB_PROFILES[6];
      fn = ph => ph < 0.5 ? base(ph * 2 % 1 * 0.5) : base((ph - 0.5) * 2 % 1 * 0.5) * 0.6;
    }
    const shape = polarShape(n, fn, r0, r1, 240);
    const body = new THREE.Mesh(extrudeUp(shape, H * 0.92, 0.015), clear(s.color, 0.66));
    g.add(body);
    // 中心の芯（奥行き感）
    const core = new THREE.Mesh(new THREE.CylinderGeometry(r0 * 0.55, r0 * 0.6, H * 0.98, 24), darkMetal());
    core.position.y = H * 0.49;
    g.add(core);
    return g;
  }

  // ---------------- ピン ----------------
  function buildPin(spec) {
    const p = spec.pin, H = spec.pinH, color = spec.blade.color;
    const g = new THREE.Group();
    const mat = solid(color);
    const top = 0.3, mid = 0.22;
    let pts;
    switch (p.shape) {
      case 'needle': pts = [[0.001, 0], [0.04, 0.04], [0.1, 0.14], [mid, H * 0.6], [top, H]]; break;
      case 'ball': pts = [[0.001, 0], [0.07, 0.012], [0.12, 0.05], [0.15, 0.1], [0.16, 0.15], [mid, H * 0.62], [top, H]]; break;
      case 'round': pts = [[0.001, 0], [0.08, 0.008], [0.12, 0.03], [0.15, 0.08], [mid, H * 0.6], [top, H]]; break;
      case 'flat': pts = [[0.001, 0], [0.2, 0], [0.22, 0.03], [0.23, H * 0.55], [top, H]]; break;
      case 'gear': pts = [[0.001, 0], [0.17, 0], [0.19, 0.03], [0.21, H * 0.55], [top, H]]; break;
      case 'sgear': pts = [[0.001, 0], [0.06, 0.01], [0.15, 0.04], [0.21, H * 0.55], [top, H]]; break;
      case 'level': pts = [[0.001, 0], [0.1, 0.005], [0.15, 0.04], [0.2, H * 0.4], [0.24, H * 0.62], [top, H]]; break;
      case 'assassin': pts = [[0.001, 0], [0.05, 0.03], [0.09, 0.1], [0.2, H * 0.45], [0.13, H * 0.62], [top, H]]; break;
      case 'hex': pts = [[0.001, 0], [0.13, 0], [0.15, 0.03], [mid, H * 0.6], [top, H]]; break;
      default: pts = [[0.001, 0], [0.1, 0.02], [mid, H * 0.6], [top, H]];
    }
    const lathe = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), p.shape === 'hex' ? 6 : 28);
    lathe.computeVertexNormals();
    g.add(new THREE.Mesh(lathe, mat));
    if (p.shape === 'sgear') {
      const gear = polarShape(8, ph => ph < 0.4 ? 1 : 0, 0.12, 0.2, 128);
      g.add(new THREE.Mesh(extrudeUp(gear, 0.05, 0.006), mat));
    }
    if (p.shape === 'level') {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.025, 8, 32), new THREE.MeshStandardMaterial({ color: 0xffd24a, metalness: 0.6, roughness: 0.3 }));
      ring.rotation.x = Math.PI / 2; ring.position.y = H * 0.42; g.add(ring);
    }
    if (p.shape === 'gear') { // アタック：歯車状の先端
      const gear = polarShape(10, ph => ph < 0.5 ? 1 : 0, 0.16, 0.24, 160);
      const gm = new THREE.Mesh(extrudeUp(gear, 0.06, 0.008), mat);
      g.add(gm);
    }
    if (p.shape === 'hex') {
      const hx = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.08, 6), mat);
      hx.position.y = 0.04; g.add(hx);
    }
    // 上部の固定ツメ
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(top * 0.9, top, 0.04, 28), mat);
    cap.position.y = H - 0.02; g.add(cap);
    return g;
  }

  // 高速回転のブレ（残像ディスク）
  function blurDisc(spec) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d');
    const gr = x.createRadialGradient(64, 64, 20, 64, 64, 64);
    const col = new THREE.Color(spec.blade.color);
    const rgb = `${col.r * 255 | 0},${col.g * 255 | 0},${col.b * 255 | 0}`;
    gr.addColorStop(0, `rgba(${rgb},0)`); gr.addColorStop(0.62, `rgba(${rgb},0.12)`);
    gr.addColorStop(0.8, 'rgba(235,240,255,0.55)'); gr.addColorStop(0.97, 'rgba(235,240,255,0.35)'); gr.addColorStop(1, 'rgba(235,240,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    const m = new THREE.Mesh(new THREE.CircleGeometry(spec.r * 1.04, 48), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, opacity: 0 }));
    m.rotation.x = -Math.PI / 2;
    m.position.y = spec.bladeCY + spec.bladeT * 0.3;
    return m;
  }

  // 刃の枚数を変えたメインブレード（ブロッサムマンティス用）
  KB.buildBladePart = function (spec, n) {
    const s2 = { ...spec, blade: { ...spec.blade, blades: n, shapeN: n } };
    const g = buildBlade(s2);
    g.position.y = spec.pinH + spec.subH;
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return KB.linearize(g);
  };

  // 組み立て。root → tilt → spin の階層。原点はピン先端。
  KB.buildTopModel = function (spec) {
    const root = new THREE.Group(), tilt = new THREE.Group(), spin = new THREE.Group();
    root.add(tilt); tilt.add(spin);
    const pin = buildPin(spec);
    const sub = buildSub(spec); sub.position.y = spec.pinH;
    const blade = buildBlade(spec); blade.position.y = spec.pinH + spec.subH;
    spin.add(pin, sub, blade);
    const blur = blurDisc(spec); tilt.add(blur);
    root.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
    KB.linearize(root);
    return { root, tilt, spin, parts: { pin, sub, blade }, blur, spec };
  };

  // 発射方向などを示す環境マップ（金属の映り込み用）
  KB.makeEnvMap = function (renderer) {
    const scene = new THREE.Scene();
    const geo = new THREE.SphereGeometry(50, 32, 16);
    const c = document.createElement('canvas'); c.width = 512; c.height = 256;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#202838'); g.addColorStop(0.3, '#cfd8ea'); g.addColorStop(0.42, '#3a4560'); g.addColorStop(0.55, '#10131c'); g.addColorStop(1, '#05060a');
    x.fillStyle = g; x.fillRect(0, 0, 512, 256);
    // 明るいパネル（スポットライトの映り込み）
    x.fillStyle = '#ffffff';
    for (let i = 0; i < 6; i++) x.fillRect(i * 86 + 10, 40, 40, 26);
    x.fillStyle = '#9fe6ff'; x.fillRect(0, 140, 512, 5);
    const t = new THREE.CanvasTexture(c);
    scene.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide })));
    const pm = new THREE.PMREMGenerator(renderer);
    const rt = pm.fromScene(scene, 0.02);
    pm.dispose();
    return rt.texture;
  };
})();
