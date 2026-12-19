// =============================================================
//  スタジアム（すり鉢・壁・場外ポケット・照明）
// =============================================================
(function () {
  const TAU = Math.PI * 2;

  function floorTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 1024;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(512, 512, 0, 512, 512, 512);
    g.addColorStop(0, '#2b3350'); g.addColorStop(0.55, '#1a1f33'); g.addColorStop(1, '#10131f');
    x.fillStyle = g; x.fillRect(0, 0, 1024, 1024);
    // 放射状のライン
    x.strokeStyle = 'rgba(120,160,255,0.10)'; x.lineWidth = 3;
    for (let i = 0; i < 48; i++) {
      const a = i / 48 * TAU;
      x.beginPath(); x.moveTo(512 + Math.cos(a) * 90, 512 + Math.sin(a) * 90); x.lineTo(512 + Math.cos(a) * 510, 512 + Math.sin(a) * 510); x.stroke();
    }
    // 同心円
    for (const [r, a] of [[120, 0.35], [250, 0.18], [370, 0.22], [470, 0.14]]) {
      x.strokeStyle = `rgba(110,200,255,${a})`; x.lineWidth = 4;
      x.beginPath(); x.arc(512, 512, r, 0, TAU); x.stroke();
    }
    // 中央マーク（六角）
    x.strokeStyle = 'rgba(255,255,255,0.25)'; x.lineWidth = 5; x.beginPath();
    for (let i = 0; i <= 6; i++) { const a = i / 6 * TAU + Math.PI / 6; x.lineTo(512 + Math.cos(a) * 60, 512 + Math.sin(a) * 60); }
    x.stroke();
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8;
    return t;
  }

  function glowTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.6)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }
  KB.glowTex = null;

  // three の Cylinder の角度 θ は +Z から +X 方向。ゲーム内角度 a は +X から +Z 方向。
  const toTheta = aDeg => (90 - aDeg) * Math.PI / 180;

  KB.buildStadium = function (scene) {
    const ph = KB.PHYS, R = ph.stadiumR, B = ph.bowl, wallH = ph.wallH;
    KB.glowTex = glowTexture();
    const group = new THREE.Group();

    // すり鉢の床
    const pts = [];
    for (let i = 0; i <= 40; i++) { const r = R * i / 40; pts.push(new THREE.Vector2(r, B * r * r)); }
    const floorGeo = new THREE.LatheGeometry(pts, 96);
    // UV を上から見た円に合わせる
    const pos = floorGeo.attributes.position, uv = floorGeo.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, 0.5 + pos.getX(i) / (2 * R), 0.5 - pos.getZ(i) / (2 * R));
    const floor = new THREE.Mesh(floorGeo, new THREE.MeshStandardMaterial({
      map: floorTexture(), roughness: 0.45, metalness: 0.35, side: THREE.DoubleSide,
    }));
    floor.receiveShadow = true;
    group.add(floor);

    // 壁（ポケット部分は切れている）
    const yR = B * R * R;
    const pockets = ph.pockets.map(p => ({ a: p.a, w: p.w })).sort((a, b) => a.a - b.a);
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x2c3550, roughness: 0.3, metalness: 0.6, side: THREE.DoubleSide, transparent: true, opacity: 0.92 });
    const neonMat = new THREE.MeshBasicMaterial({ color: 0x45d6ff });
    for (let i = 0; i < pockets.length; i++) {
      const p0 = pockets[i], p1 = pockets[(i + 1) % pockets.length];
      const a0 = p0.a + p0.w / 2, a1 = (p1.a - p1.w / 2) + (i === pockets.length - 1 ? 360 : 0);
      const len = (a1 - a0) * Math.PI / 180;
      // θ は a と逆向きなので、開始は a1 側
      const th = toTheta(a1);
      const wall = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.05, R + 0.05, wallH + 0.15, 48, 1, true, th, len), wallMat);
      wall.position.y = yR + (wallH + 0.15) / 2 - 0.15;
      group.add(wall);
      // 壁の上面（リング状）。RingGeometry の角度 t は回転後 -t になる
      const rg = new THREE.RingGeometry(R + 0.02, R + 0.3, 48, 1, -a1 * Math.PI / 180, len);
      rg.rotateX(-Math.PI / 2);
      const top = new THREE.Mesh(rg, new THREE.MeshStandardMaterial({ color: 0x3a4566, metalness: 0.7, roughness: 0.25, side: THREE.DoubleSide }));
      top.position.y = yR + wallH + 0.001;
      group.add(top);
      const neon = new THREE.Mesh(new THREE.TorusGeometry(R + 0.06, 0.03, 6, 64, len), neonMat);
      neon.rotation.x = Math.PI / 2;
      neon.rotation.z = a0 * Math.PI / 180;
      neon.position.y = yR + wallH + 0.05;
      group.add(neon);
    }
    // 場外ポケット：赤いネオンと落とし穴
    const pocketMat = new THREE.MeshBasicMaterial({ color: 0xff2e55 });
    const pitMat = new THREE.MeshBasicMaterial({ color: 0x05060a });
    for (const p of pockets) {
      const len = p.w * Math.PI / 180;
      const neon = new THREE.Mesh(new THREE.TorusGeometry(R + 0.02, 0.05, 6, 24, len), pocketMat);
      neon.rotation.x = Math.PI / 2; neon.rotation.z = (p.a - p.w / 2) * Math.PI / 180;
      neon.position.y = yR + 0.02;
      group.add(neon);
      const a = p.a * Math.PI / 180;
      const pit = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.05, R * 2 * Math.sin(len / 2) + 0.2), pitMat);
      pit.position.set(Math.cos(a) * (R + 0.85), yR - 0.4, Math.sin(a) * (R + 0.85));
      pit.rotation.y = -a;
      group.add(pit);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: KB.glowTex, color: 0xff2e55, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
      glow.scale.set(2.6, 1.2, 1); glow.position.set(Math.cos(a) * (R + 0.3), yR + 0.3, Math.sin(a) * (R + 0.3));
      group.add(glow);
    }
    // 床の光るリング
    for (const [r, c, o] of [[R * 0.17, 0x55e0ff, 0.5], [R * 0.5, 0x7d6bff, 0.35], [R * 0.78, 0x55e0ff, 0.3]]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.018, 6, 96), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o }));
      ring.rotation.x = Math.PI / 2; ring.position.y = B * r * r + 0.01;
      group.add(ring);
    }
    // 外周の台
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x141826, roughness: 0.6, metalness: 0.4, side: THREE.DoubleSide });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(R + 2.4, R + 3.2, 1.6, 64, 1, true), baseMat);
    base.position.y = yR - 0.8 - 0.05;
    group.add(base);
    // 台の上面（スタジアムの外側だけ）
    const deckG = new THREE.RingGeometry(R + 0.3, R + 2.4, 64, 1); deckG.rotateX(-Math.PI / 2);
    const deck = new THREE.Mesh(deckG, new THREE.MeshStandardMaterial({ color: 0x10131e, roughness: 0.5, metalness: 0.5 }));
    deck.position.y = yR - 0.05; deck.receiveShadow = true;
    group.add(deck);
    const baseRim = new THREE.Mesh(new THREE.TorusGeometry(R + 2.4, 0.05, 6, 96), new THREE.MeshBasicMaterial({ color: 0x7d6bff }));
    baseRim.rotation.x = Math.PI / 2; baseRim.position.y = yR - 0.05;
    group.add(baseRim);
    // 床面
    const ground = new THREE.Mesh(new THREE.CircleGeometry(60, 48), new THREE.MeshStandardMaterial({ color: 0x07080d, roughness: 0.9 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = yR - 1.65;
    group.add(ground);

    group.traverse(o => { if (o.isSprite) o.material.userData.lin = true; });
    KB.linearize(group);
    scene.add(group);
    return group;
  };

  KB.floorY = r => KB.PHYS.bowl * r * r;
})();
