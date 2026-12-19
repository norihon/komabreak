// =============================================================
//  3Dシーン全体（カメラ・ライト・コマの表示・イベント演出）
// =============================================================
(function () {
  const lerp = (a, b, t) => a + (b - a) * t;

  class Arena {
    constructor(canvas) {
      const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
      r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      r.outputEncoding = THREE.sRGBEncoding;
      r.toneMapping = THREE.ACESFilmicToneMapping;
      r.toneMappingExposure = 1.15;
      r.shadowMap.enabled = true;
      r.shadowMap.type = THREE.PCFSoftShadowMap;

      const s = this.scene = new THREE.Scene();
      s.background = new THREE.Color(0x06070c);
      s.fog = new THREE.Fog(0x06070c, 32, 80);
      KB.setEnvMap(KB.makeEnvMap(r));

      this.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
      // ライト
      s.add(new THREE.HemisphereLight(0x9fb6ff, 0x1a1020, 0.55));
      const key = new THREE.DirectionalLight(0xffffff, 1.6);
      key.position.set(4, 12, 6); key.castShadow = true; this.key = key;
      key.shadow.mapSize.set(1024, 1024);
      Object.assign(key.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 34 });
      key.shadow.bias = -0.0008;
      s.add(key);
      const rimA = new THREE.PointLight(0x48c8ff, 1.4, 30); rimA.position.set(-9, 5, -6); s.add(rimA);
      const rimB = new THREE.PointLight(0xff4fa0, 1.1, 30); rimB.position.set(9, 4, -5); s.add(rimB);

      this.stadium = KB.buildStadium(s);
      this.fx = new KB.FX(s);
      this.tops = [];
      this.trails = [];
      this.mode = 'idle';
      this.myIndex = 0;
      this.shakeT = 0; this.shakeA = 0;
      this.zoom = 1; this.zoomTarget = 1;
      this.focus = new THREE.Vector3(0, 0.4, 0);
      this.focusTarget = new THREE.Vector3(0, 0.4, 0);
      this.time = 0;
      this.bview = { yaw: 0, pitch: 0, zoom: 1 };   // バトル中の視点
      this.gview = { yaw: 0, pitch: 0, zoom: 1 };   // ガレージの視点
      this.onCallout = () => {};
      this.onTimeWarp = () => {};

      // 発射方向の矢印
      const arrowShape = new THREE.Shape();
      arrowShape.moveTo(0, -0.12); arrowShape.lineTo(1.5, -0.12); arrowShape.lineTo(1.5, -0.32); arrowShape.lineTo(2.1, 0);
      arrowShape.lineTo(1.5, 0.32); arrowShape.lineTo(1.5, 0.12); arrowShape.lineTo(0, 0.12); arrowShape.lineTo(0, -0.12);
      const ag = new THREE.ShapeGeometry(arrowShape); ag.rotateX(-Math.PI / 2);
      this.arrow = new THREE.Mesh(ag, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false }));
      this.arrow.visible = false; s.add(this.arrow);
      // ガレージの台座
      const ped = new THREE.Group();
      const pm = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.4, 0.18, 64), new THREE.MeshStandardMaterial({ color: 0x1c2236, metalness: 0.7, roughness: 0.3 }));
      pm.position.y = -0.09; pm.receiveShadow = true; ped.add(pm);
      const pr = new THREE.Mesh(new THREE.TorusGeometry(1.26, 0.025, 8, 80), new THREE.MeshBasicMaterial({ color: 0x55e0ff }));
      pr.rotation.x = Math.PI / 2; ped.add(pr);
      ped.position.set(0, 2.2, 0); ped.visible = false;
      KB.linearize(ped);
      this.pedestal = ped; s.add(ped);
      this.garageTop = null;

      this.resize();
      window.addEventListener('resize', () => this.resize());
    }

    resize() {
      const c = this.renderer.domElement;
      const w = c.clientWidth || window.innerWidth, h = c.clientHeight || window.innerHeight;
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.aspect = w / h;
    }

    // ---------------- ガレージ表示 ----------------
    showGarage(build) {
      this.mode = 'garage';
      this.pedestal.visible = true;
      this.arrow.visible = false;
      this.clearTops();
      if (this.garageTop) this.pedestal.remove(this.garageTop.root);
      this.garageTop = KB.buildTopModel(KB.makeSpec(build));
      this.garageTop.root.position.y = 0.0;
      this.pedestal.add(this.garageTop.root);
    }
    hideGarage() {
      this.pedestal.visible = false;
      if (this.garageTop) { this.pedestal.remove(this.garageTop.root); this.garageTop = null; }
    }

    // ---------------- バトル準備 ----------------
    clearTops() {
      for (const t of this.tops) { t.root.parent && t.root.parent.remove(t.root); if (t.shadow) this.scene.remove(t.shadow); if (t.aura) this.scene.remove(t.aura); }
      for (const tr of this.trails) tr.dispose(this.scene);
      this.tops = []; this.trails = [];
      this.fx.clearDebris();
    }
    setupBattle(specs, myIndex) {
      this.hideGarage();
      this.clearTops();
      this.myIndex = myIndex;
      // 視点側に合わせてライトも反転（床の照り返しで白っぽくならないように）
      const sd = myIndex === 0 ? 1 : -1;
      this.key.position.set(4 * sd, 12, 6 * sd);
      specs.forEach((spec, i) => {
        const m = KB.buildTopModel(spec);
        this.scene.add(m.root);
        // 丸い影
        const sh = new THREE.Mesh(new THREE.CircleGeometry(spec.r * 1.05, 32), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.45, depthWrite: false }));
        sh.rotation.x = -Math.PI / 2; this.scene.add(sh); m.shadow = sh;
        // 足元のオーラ
        const au = new THREE.Sprite(new THREE.SpriteMaterial({ map: KB.glowTex, color: spec.color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
        au.scale.setScalar(spec.r * 3.2); this.scene.add(au); m.aura = au;
        m.spinA = Math.random() * 6; m.broken = false; m.gone = false;
        this.tops.push(m);
        this.trails.push(new KB.Trail(this.scene, spec.color, 0.17, 36));
      });
      this.zoom = this.zoomTarget = 1;
      this.focusTarget.set(0, 0.4, 0);
      this.finishCam = null;
      this.specs = specs;
      // 分身（半透明のコピー）は必要になったら作る
      for (const g of this.ghosts || []) g && this.scene.remove(g.root);
      this.ghosts = [];
    }

    // 半透明の分身モデル
    ghostModel(owner, k) {
      const key = owner * 2 + k;
      if (this.ghosts[key]) return this.ghosts[key];
      const m = KB.buildTopModel(this.specs[owner]);
      m.root.traverse(o => {
        if (!o.material) return;
        o.material = o.material.clone();
        o.material.transparent = true; o.material.opacity = 0.42; o.material.depthWrite = false;
        if (o.material.emissive) o.material.emissive.set(0xff7a1a).multiplyScalar(0.5);
        o.castShadow = false;
      });
      m.blur.visible = false;
      this.scene.add(m.root);
      return (this.ghosts[key] = m);
    }

    // トゲの弾
    syncProjs(list) {
      if (!this.spikes) {
        this.spikes = [];
        this.spikeGeo = new THREE.ConeGeometry(0.07, 0.42, 6); this.spikeGeo.rotateZ(-Math.PI / 2);
        this.spikeMat = new THREE.MeshStandardMaterial({ color: 0xe9ffd0, emissive: 0x6cff4a, emissiveIntensity: 0.8, roughness: 0.4 });
      }
      while (this.spikes.length < list.length) { const m = new THREE.Mesh(this.spikeGeo, this.spikeMat); this.scene.add(m); this.spikes.push(m); }
      this.spikes.forEach((m, i) => {
        const p = list[i];
        m.visible = !!p;
        if (p) { m.position.set(p.x, p.y, p.z); m.rotation.y = -Math.atan2(p.vz, p.vx); }
      });
    }

    // 発射前：コマを宙に浮かべ、傾きと矢印を見せる
    showLaunch(i, L, hover = true) {
      this.mode = 'launch';
      const m = this.tops[i]; if (!m) return;
      const R = KB.PHYS.stadiumR;
      const sz = i === 0 ? R * 0.52 : -R * 0.52;
      m.root.position.set(0, KB.floorY(Math.abs(sz)) + (hover ? 0.9 : 0.6), sz);
      const lean = Math.abs(L.tilt) * Math.PI / 180, side = Math.sign(L.tilt) || 1;
      const dx = Math.cos(L.dir), dz = Math.sin(L.dir);
      const ux = -dz * side, uz = dx * side;
      m.tilt.quaternion.setFromAxisAngle(new THREE.Vector3(uz, 0, -ux).normalize(), lean);
      m.shadow.position.set(0, KB.floorY(Math.abs(sz)) + 0.012, sz);
      if (i === this.myIndex) {
        this.arrow.visible = true;
        this.arrow.position.set(0, KB.floorY(Math.abs(sz)) + 0.42, sz);
        this.arrow.rotation.set(0, -L.dir, 0);
        this.arrow.material.color.set(m.spec.color).lerp(new THREE.Color(0xffffff), 0.35).convertSRGBToLinear();
        this.arrow.scale.setScalar(0.6 + L.power * 0.7);
      }
    }
    hideArrow() { this.arrow.visible = false; }

    // 画面座標 → 床の座標
    pickFloor(cx, cy) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      const v = new THREE.Vector2((cx - rect.left) / rect.width * 2 - 1, -(cy - rect.top) / rect.height * 2 + 1);
      const ray = new THREE.Raycaster(); ray.setFromCamera(v, this.camera);
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.3);
      const p = new THREE.Vector3();
      return ray.ray.intersectPlane(plane, p) ? p : null;
    }

    // ---------------- 毎フレーム：シミュレーション結果を反映 ----------------
    sync(sim, dt) {
      this.mode = 'battle';
      this.arrow.visible = false;
      sim.tops.forEach((t, i) => {
        const m = this.tops[i]; if (!m) return;
        if (m.broken) { m.shadow.visible = false; m.aura.visible = false; return; }
        m.root.position.set(t.x, t.y, t.z);
        // 傾き（低回転では首振り）
        let lean = Math.hypot(t.tx, t.tz);
        let ux = lean > 1e-4 ? t.tx / lean : 1, uz = lean > 1e-4 ? t.tz / lean : 0;
        if (!t.fallen && t.S < 0.3) lean += Math.sin(this.time * 18) * (0.3 - t.S) * 0.25;
        m.tilt.quaternion.setFromAxisAngle(new THREE.Vector3(uz, 0, -ux).normalize(), Math.min(lean, 1.45));
        // 回転
        const vis = t.fallen ? 0 : Math.min(26, 3 + t.S * 26);
        m.spinA -= vis * dt;
        m.spin.rotation.y = m.spinA;
        m.blur.material.opacity = t.fallen ? 0 : Math.max(0, (t.S - 0.25)) * 0.9;
        // 影・オーラ・軌跡
        const fy = KB.floorY(Math.hypot(t.x, t.z));
        const inStadium = Math.hypot(t.x, t.z) < KB.PHYS.stadiumR + 0.2;
        m.shadow.visible = inStadium && !t.out;
        m.shadow.position.set(t.x, fy + 0.012, t.z);
        const air = t.y - fy;
        m.shadow.material.opacity = Math.max(0.1, 0.45 - air * 0.15);
        m.aura.visible = !t.fallen && !t.out;
        m.aura.position.set(t.x, fy + 0.15, t.z);
        m.aura.material.opacity = (t.S > 0.7 ? (t.S - 0.7) * 1.2 : 0) + (t.clashing ? 0.5 : 0);
        if (m.spec.ability === 'regen' && !t.fallen && !t.out) { m.aura.material.opacity = Math.max(m.aura.material.opacity, 0.35 + Math.sin(this.time * 6) * 0.1); }
        if (t.poisonT > 0 || t.slowT > 0) {
          m.aura.material.color.set(t.poisonT > 0 ? 0xb14cff : 0x6a7bff);
          m.aura.material.opacity = 0.55 + Math.sin(this.time * 10) * 0.2;
        } else m.aura.material.color.set(m.spec.color);
        // 変重心：回転に合わせて軸がぶれる
        if (m.spec.blade.offCenter && !t.fallen) { const w = 0.05 * t.S; m.spin.position.set(Math.cos(m.spinA) * w, 0, Math.sin(m.spinA) * w); }
        const sp = Math.hypot(t.vx, t.vz);
        if (!t.out && !t.fallen) this.trails[i].push(t.x, fy, t.z, Math.min(1, sp / 6) * (0.3 + t.S * 0.7));
        else this.trails[i].push(t.x, fy, t.z, 0);
        if (t.out && t.y < -4) m.root.visible = false;
      });
      // トゲ・分身
      this.syncProjs(sim.projs || []);
      const used = new Set();
      const cnt = [0, 0];
      for (const c of sim.clones || []) {
        const k = cnt[c.owner]++; if (k > 1) continue;
        const g = this.ghostModel(c.owner, k); used.add(g);
        g.root.visible = true;
        g.root.position.set(c.x, KB.floorY(Math.hypot(c.x, c.z)), c.z);
        g.spin.rotation.y -= 22 * dt;
      }
      for (const g of this.ghosts || []) if (g && !used.has(g)) g.root.visible = false;
      // カメラの注目点：2つのコマの中間に少し寄せる
      const act = sim.tops.filter(t => !t.out && !t.broken);
      if (act.length && !this.finishCam) {
        const mx = act.reduce((a, t) => a + t.x, 0) / act.length, mz = act.reduce((a, t) => a + t.z, 0) / act.length;
        this.focusTarget.set(mx * 0.3, 0.4, mz * 0.3);
        const clash = sim.tops.some(t => t.clashing);
        this.zoomTarget = clash ? 0.72 : 1;
      }
    }

    // ---------------- イベント演出 ----------------
    handleEvent(e, specs) {
      const fx = this.fx, A = KB.Audio;
      const col = i => specs[i] ? specs[i].color : '#ffffff';
      switch (e.type) {
        case 'launch':
          A.whoosh();
          break;
        case 'hit': {
          const p = e.p;
          const big = p > 10 || e.crit;
          const y = Math.max(0.3, e.y);
          fx.spark(e.x, y, e.z, [e.nx * 0.5, e.nz * 0.5], Math.min(60, 8 + p * 3), big ? '#ffe28a' : '#ffffff', 5 + p * 0.5, 1.2);
          fx.spark(e.x, y, e.z, [-e.nx * 0.5, -e.nz * 0.5], Math.min(40, 4 + p * 2), '#9fe6ff', 4 + p * 0.4, 1.2);
          fx.flash(e.x, y, e.z, big ? '#fff2b0' : '#cfe9ff', 1 + Math.min(4, p * 0.25));
          if (big) {
            fx.ring(e.x, y, e.z, e.crit ? 0xffd24a : 0x8fe0ff, 2.6 + p * 0.1, 0.4, true);
            fx.ring(e.x, 0.1 + KB.floorY(Math.hypot(e.x, e.z)), e.z, 0xffffff, 3.2, 0.5);
            this.shake(Math.min(0.35, p * 0.02));
            this.onTimeWarp(0.07, 0.06);
            A.play('slash', { vol: 0.85, rate: 0.95 + Math.random() * 0.15 });
            A.play('punch1', { vol: 0.6, rate: 1.0 + Math.random() * 0.1 });
          } else {
            A.play(p > 5 ? 'clash4' : 'clash1', { vol: Math.min(1, 0.35 + p * 0.07), rate: 0.9 + Math.random() * 0.3 });
            this.shake(Math.min(0.12, p * 0.012));
          }
          if (e.crit) this.onCallout('CRITICAL!', 'crit');
          else if (e.up) this.onCallout('UPPER!', 'up');
          else if (e.low && e.dmg > 8) this.onCallout('BREAK HIT!', 'low');
          else if (e.high && p > 9) this.onCallout('SMASH!', 'high');
          if (e.dmg > 6) fx.glow(e.x, y, e.z, 12, '#ff5a5a', 2, 0.6);
          break;
        }
        case 'wall':
          fx.spark(e.x, 0.4 + KB.floorY(KB.PHYS.stadiumR), e.z, null, Math.min(25, e.p * 3), '#bfe8ff', 3 + e.p * 0.4);
          A.play('punch3', { vol: Math.min(0.8, 0.2 + e.p * 0.06), rate: 1.1 });
          if (e.p > 6) this.shake(0.12);
          break;
        case 'land':
          fx.ring(e.x, KB.floorY(Math.hypot(e.x, e.z)) + 0.05, e.z, 0xbfe8ff, 2, 0.35);
          A.play('punch3', { vol: 0.5, rate: 0.9 });
          this.shake(0.1);
          break;
        case 'dash':
          fx.glow(e.x, 0.4, e.z, 14, col(e.i), 3, 0.4);
          fx.ring(e.x, KB.floorY(Math.hypot(e.x, e.z)) + 0.05, e.z, new THREE.Color(col(e.i)), 1.5, 0.3);
          A.play('slash', { vol: 0.35, rate: 1.35 });
          break;
        case 'clashStart':
          this.onCallout('鍔迫り合い!!', 'clash');
          fx.flash(e.x, e.y, e.z, '#ffffff', 4, 0.3);
          fx.ring(e.x, e.y, e.z, 0xffe28a, 3.5, 0.5, true);
          A.play('clash4', { vol: 1, rate: 0.85 });
          this.shake(0.25);
          this.onTimeWarp(0.25, 0.3);
          break;
        case 'grind':
          fx.spark(e.x, e.y, e.z, [-e.nz, e.nx], 10, '#ffd27a', 7, 0.6);
          fx.spark(e.x, e.y, e.z, [e.nz, -e.nx], 10, '#9fe6ff', 7, 0.6);
          if (Math.random() < 0.35) A.play('clash1', { vol: 0.35, rate: 1.1 + Math.random() * 0.4 });
          this.shake(0.05);
          break;
        case 'clashEnd':
          fx.flash(e.x, e.y, e.z, '#ffffff', 6, 0.35);
          fx.ring(e.x, e.y, e.z, 0xffffff, 5, 0.6, true);
          fx.ring(e.x, KB.floorY(Math.hypot(e.x, e.z)) + 0.05, e.z, new THREE.Color(col(e.winner)), 6, 0.6);
          fx.spark(e.x, e.y, e.z, [e.nx, e.nz], 60, col(e.winner), 12, 0.8);
          A.play('slash', { vol: 1 }); A.play('punch1', { vol: 0.9, rate: 0.85 });
          this.shake(0.4);
          this.onTimeWarp(0.35, 0.15);
          break;
        case 'poison':
          fx.glow(e.x, 0.6, e.z, 24, '#b14cff', 2, 1);
          this.onCallout('毒!', 'poison');
          A.play('slash', { vol: 0.4, rate: 0.7 });
          break;
        case 'thorns':
          fx.ring(e.x, KB.floorY(Math.hypot(e.x, e.z)) + 0.1, e.z, 0x8cff5a, 2.2, 0.35);
          A.play('slash', { vol: 0.3, rate: 1.6 });
          break;
        case 'thornHit':
          fx.spark(e.x, e.y, e.z, null, 14, '#b8ff8a', 5);
          A.play('clash1', { vol: 0.35, rate: 1.5 });
          break;
        case 'clones':
          fx.glow(e.x, 0.6, e.z, 50, '#ff8a1f', 3, 1.2);
          fx.ring(e.x, KB.floorY(Math.hypot(e.x, e.z)) + 0.05, e.z, 0xff8a1f, 3, 0.6);
          this.onCallout('分身!!', 'clone', e.i);
          A.play('clash4', { vol: 0.6, rate: 1.3 });
          break;
        case 'cloneHit':
          fx.spark(e.x, e.y, e.z, null, 20, '#ffb066', 6);
          A.play('clash1', { vol: 0.5, rate: 1.2 });
          break;
        case 'cloneEnd':
          fx.glow(e.x, 0.5, e.z, 16, '#ff8a1f', 1.5, 0.6);
          break;
        case 'slow':
          fx.ring(e.x, KB.floorY(Math.hypot(e.x, e.z)) + 0.05, e.z, 0x8a5cff, 3.5, 0.8);
          fx.glow(e.x, 0.6, e.z, 40, '#8a5cff', 2, 1.5);
          this.onCallout('スロー!', 'slow');
          A.play('clash4', { vol: 0.5, rate: 0.6 });
          break;
        case 'grow': {
          const m = this.tops[e.i];
          if (m && !m.broken) {
            const nb = KB.buildBladePart(m.spec, e.n);
            m.spin.remove(m.parts.blade); m.spin.add(nb); m.parts.blade = nb;
          }
          fx.glow(e.x, 0.6, e.z, 16, '#ff2e8a', 2, 0.6);
          this.onCallout('刃 ×' + e.n, 'grow', e.i);
          break;
        }
        case 'heal':
          fx.glow(e.x, 0.6, e.z, 30, '#7dff5a', 2.5, 1);
          fx.ring(e.x, KB.floorY(Math.hypot(e.x, e.z)) + 0.05, e.z, 0x7dff5a, 2, 0.5);
          this.onCallout('回復!', 'heal', e.i);
          break;
        case 'levelMode':
          this.onCallout('LEVEL ' + ({ flat: 'F', assassin: 'AS', needle: 'N' })[e.mode], 'grow', e.i);
          break;
        case 'explode': {
          const y = e.y + 0.2;
          fx.flash(e.x, y, e.z, '#d58bff', 6, 0.4);
          fx.ring(e.x, y, e.z, 0x9a3cff, 5, 0.55, true);
          fx.ring(e.x, KB.floorY(Math.hypot(e.x, e.z)) + 0.05, e.z, 0xff7af0, 5.5, 0.6);
          fx.spark(e.x, y, e.z, null, 80, '#e8b0ff', 11);
          fx.glow(e.x, y, e.z, 50, '#9a3cff', 4, 1);
          this.onCallout('爆発!!', 'explode');
          A.play('punch1', { vol: 1, rate: 0.7 }); A.play('slash', { vol: 0.7, rate: 0.7 });
          this.shake(0.5); this.onTimeWarp(0.18, 0.1);
          break;
        }
        case 'phoenix':
          fx.glow(e.x, 0.6, e.z, 60, '#ff7a1a', 3, 1.4);
          fx.ring(e.x, KB.floorY(Math.hypot(e.x, e.z)) + 0.05, e.z, 0xff5a1a, 3.5, 0.8);
          this.onCallout('不死鳥の炎!', 'phoenix', e.i);
          A.play('clash4', { vol: 0.6, rate: 0.9 });
          break;
        case 'rage':
          fx.glow(e.x, 0.6, e.z, 20 + e.lv * 10, '#ff2a2a', 2.5, 0.8);
          this.onCallout('怒り Lv' + e.lv, 'rage', e.i);
          A.play('punch3', { vol: 0.6, rate: 0.8 });
          break;
        case 'dodge':
          fx.glow(e.x, 0.6, e.z, 10, '#ffffff', 2, 0.4);
          this.onCallout('かわした!', 'dodge', e.i);
          break;
        case 'awaken':
          fx.glow(e.x, 0.6, e.z, 40, '#ff2e55', 3, 1);
          fx.ring(e.x, KB.floorY(Math.hypot(e.x, e.z)) + 0.05, e.z, 0xff2e55, 3, 0.5);
          this.onCallout('覚醒!', 'stand', e.i);
          A.play('slash', { vol: 0.7, rate: 0.8 });
          break;
        case 'fall':
          A.play('punch3', { vol: 0.5, rate: 0.75 });
          break;
        case 'out': {
          const y = KB.floorY(KB.PHYS.stadiumR) + 0.5;
          fx.flash(e.x, y, e.z, col(e.i), 5, 0.4);
          fx.spark(e.x, y, e.z, [e.x * 0.15, e.z * 0.15], 70, col(e.i), 10, 0.9);
          fx.beam(e.x, y - 0.5, e.z, new THREE.Color(col(e.i)));
          A.play('punch1', { vol: 1, rate: 0.8 }); A.play('slash', { vol: 0.8, rate: 0.8 });
          this.shake(0.45);
          this.onTimeWarp(0.9, 0.25);
          break;
        }
        case 'break': this.breakTop(e, specs); break;
        case 'finish': {
          this.finishCam = { t: 0 };
          const f = KB.UI.FINISH[e.kind];
          this.onCallout(e.winner >= 0 && f ? f[0] : 'DRAW', 'finish');
          if (!KB.UI.quiet && (e.kind === 'out' || e.kind === 'break')) KB.UI.flash();
          break;
        }
      }
    }

    breakTop(e, specs) {
      const m = this.tops[e.i]; if (!m || m.broken) return;
      m.broken = true;
      const fx = this.fx, A = KB.Audio;
      const y = e.y + 0.6;
      fx.flash(e.x, y, e.z, '#ffffff', 7, 0.45);
      fx.ring(e.x, y, e.z, new THREE.Color(m.spec.color), 6, 0.7, true);
      fx.ring(e.x, KB.floorY(Math.hypot(e.x, e.z)) + 0.05, e.z, 0xffffff, 7, 0.7);
      fx.spark(e.x, y, e.z, null, 120, '#ffe7a0', 12);
      fx.glow(e.x, y, e.z, 60, m.spec.color, 4, 1.4);
      fx.beam(e.x, y - 0.6, e.z, new THREE.Color(m.spec.color));
      A.play('punch1', { vol: 1, rate: 0.75 }); A.play('slash', { vol: 1, rate: 0.85 }); A.play('clash4', { vol: 0.8, rate: 0.7 });
      this.shake(0.6);
      this.onTimeWarp(1.1, 0.2);
      // パーツがバラバラに飛ぶ
      m.root.updateMatrixWorld(true);
      const parts = [m.parts.blade, m.parts.sub, m.parts.pin];
      parts.forEach((p, k) => {
        this.scene.attach(p);
        const a = Math.random() * Math.PI * 2;
        const s = 2.5 + Math.random() * 3;
        fx.addDebris(p, (e.vx || 0) * 0.4 + Math.cos(a) * s, 4 + Math.random() * 3 - k, (e.vz || 0) * 0.4 + Math.sin(a) * s, 18);
      });
      m.blur.visible = false; m.shadow.visible = false; m.aura.visible = false;
    }

    // ---------------- 視点操作（ドラッグで回転・ピンチ/ホイールで拡大） ----------------
    curView() { return this.mode === 'garage' ? this.gview : this.bview; }
    orbit(dx, dy) {
      const v = this.curView();
      v.yaw -= dx * 0.008;
      v.pitch += dy * 0.006;
      const lim = this.mode === 'garage' ? 1.3 : 0.95;
      v.pitch = Math.max(-lim, Math.min(lim, v.pitch));
    }
    zoomBy(f) {
      const v = this.curView();
      v.zoom = Math.max(0.35, Math.min(this.mode === 'garage' ? 2.2 : 1.6, v.zoom * f));
    }
    resetView() { const v = this.curView(); v.yaw = 0; v.pitch = 0; v.zoom = 1; }
    viewChanged() { const v = this.curView(); return v.yaw !== 0 || v.pitch !== 0 || v.zoom !== 1; }

    shake(a) { this.shakeA = Math.max(this.shakeA, a); this.shakeT = 0.35; }

    // ---------------- カメラ ----------------
    updateCamera(dt) {
      const cam = this.camera, a = this.aspect || 1;
      if (this.mode === 'garage') {
        // パネルと重ならない位置にコマを映す
        cam.fov = 45; cam.updateProjectionMatrix();
        const sw = Math.sin(this.time * 0.25) * 0.4;
        const gv = this.gview, touched = gv.yaw || gv.pitch || gv.zoom !== 1;
        let pos, look;
        if (a < 0.9) { pos = new THREE.Vector3(touched ? 0 : sw, 2.2 + 3.0, 3.6 / Math.max(0.55, a * 1.1)); look = new THREE.Vector3(0, 2.2 - 0.5, 0); }
        else { pos = new THREE.Vector3(1.0 + (touched ? 0 : sw), 2.2 + 2.3, 3.0); look = new THREE.Vector3(1.0, 2.3, 0); }
        // コマ（台座の中心）を軸に回り込む
        const pivot = new THREE.Vector3(0, 2.45, 0);
        const off = pos.clone().sub(pivot), lookOff = look.clone().sub(pivot);
        const sph = new THREE.Spherical().setFromVector3(off);
        sph.theta += gv.yaw;
        sph.phi = Math.min(Math.PI - 0.15, Math.max(0.12, sph.phi - gv.pitch));
        sph.radius *= gv.zoom;
        const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), gv.yaw);
        lookOff.applyQuaternion(q).multiplyScalar(Math.min(1, gv.zoom));
        cam.position.copy(pivot).add(new THREE.Vector3().setFromSpherical(sph));
        cam.lookAt(pivot.clone().add(lookOff));
        return;
      }
      // 縦画面は真上寄り・横画面は斜め
      const portrait = a < 0.9;
      cam.fov = portrait ? 58 : 42; cam.updateProjectionMatrix();
      const vHalf = Math.tan(cam.fov * Math.PI / 360);
      const need = KB.PHYS.stadiumR + (portrait ? 0.4 : 1.2);
      const dist = Math.max(need / (vHalf * Math.min(a, 1.25)), need / vHalf * 0.95) * 1.02;
      const bv = this.bview;
      const elev = Math.min(1.5, Math.max(0.15, (portrait ? 1.15 : 0.92) + bv.pitch)); // 角度（ラジアン）
      this.zoom = lerp(this.zoom, this.zoomTarget, Math.min(1, dt * 3));
      this.focus.lerp(this.focusTarget, Math.min(1, dt * 2.5));
      let D = dist * this.zoom * bv.zoom, ang = bv.yaw;
      if (this.finishCam) {
        this.finishCam.t += dt;
        D *= Math.max(0.75, 1 - this.finishCam.t * 0.1);
        ang += Math.sin(this.finishCam.t * 0.6) * 0.25;
      }
      const side = this.myIndex === 0 ? 1 : -1;
      const ph = Math.cos(elev), pv = Math.sin(elev);
      cam.position.set(this.focus.x + Math.sin(ang) * D * ph * side, this.focus.y + D * pv, this.focus.z + Math.cos(ang) * D * ph * side);
      if (this.shakeT > 0) {
        this.shakeT -= dt;
        const k = this.shakeA * (this.shakeT / 0.35);
        cam.position.x += (Math.random() - 0.5) * k; cam.position.y += (Math.random() - 0.5) * k; cam.position.z += (Math.random() - 0.5) * k;
        if (this.shakeT <= 0) this.shakeA = 0;
      }
      cam.lookAt(this.focus);
    }

    render(dt) {
      this.time += dt;
      if (this.mode === 'garage' && this.garageTop) {
        this.pedestal.rotation.y += dt * 0.5;
        this.garageTop.spin.rotation.y -= dt * 2.5;
      }
      if (this.mode === 'launch') {
        // 浮かんだコマがゆっくり回る
        for (const m of this.tops) { m.spinA -= dt * 4; m.spin.rotation.y = m.spinA; m.blur.material.opacity = 0; }
      }
      this.fx.update(dt);
      this.updateCamera(dt);
      this.renderer.render(this.scene, this.camera);
    }
  }

  KB.Arena = Arena;
})();
