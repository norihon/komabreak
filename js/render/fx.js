// =============================================================
//  エフェクト：火花・衝撃波・閃光・軌跡・破片
// =============================================================
(function () {
  class FX {
    constructor(scene) {
      this.scene = scene;
      // ---- 火花（線分） ----
      this.MAX = 700;
      this.sp = [];
      const g = new THREE.BufferGeometry();
      this.sPos = new Float32Array(this.MAX * 6);
      this.sCol = new Float32Array(this.MAX * 6);
      g.setAttribute('position', new THREE.BufferAttribute(this.sPos, 3));
      g.setAttribute('color', new THREE.BufferAttribute(this.sCol, 3));
      this.sparkMesh = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      this.sparkMesh.frustumCulled = false;
      scene.add(this.sparkMesh);
      // ---- 光の粒 ----
      this.MAXP = 300;
      this.pts = [];
      const pg = new THREE.BufferGeometry();
      this.pPos = new Float32Array(this.MAXP * 3); this.pCol = new Float32Array(this.MAXP * 3);
      pg.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3));
      pg.setAttribute('color', new THREE.BufferAttribute(this.pCol, 3));
      this.ptMesh = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.16, map: KB.glowTex, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      this.ptMesh.frustumCulled = false;
      scene.add(this.ptMesh);
      // ---- 衝撃波・閃光 ----
      this.rings = []; this.flashes = []; this.debris = []; this.beams = [];
      this.ringGeo = new THREE.RingGeometry(0.82, 1, 48);
      this.light = new THREE.PointLight(0xffffff, 0, 8, 2);
      scene.add(this.light);
      this.lightT = 0;
    }

    spark(x, y, z, dir, n, color, speed = 8, spread = 1) {
      const c = new THREE.Color(color);
      for (let i = 0; i < n; i++) {
        if (this.sp.length >= this.MAX) this.sp.shift();
        const a = Math.random() * Math.PI * 2, u = Math.random() * 2 - 1;
        let vx = Math.cos(a) * Math.sqrt(1 - u * u), vy = Math.abs(u) * 0.8 + 0.2, vz = Math.sin(a) * Math.sqrt(1 - u * u);
        if (dir) { vx = vx * spread + dir[0]; vz = vz * spread + dir[1]; }
        const s = speed * (0.4 + Math.random() * 0.9);
        const hot = Math.random() < 0.5;
        this.sp.push({ x, y, z, vx: vx * s, vy: vy * s * 0.7, vz: vz * s, life: 0.25 + Math.random() * 0.4, t: 0,
          r: hot ? 1 : c.r, g: hot ? 0.95 : c.g, b: hot ? 0.7 : c.b });
      }
    }

    glow(x, y, z, n, color, speed = 2.5, life = 0.8) {
      const c = new THREE.Color(color);
      for (let i = 0; i < n; i++) {
        if (this.pts.length >= this.MAXP) this.pts.shift();
        const a = Math.random() * Math.PI * 2, s = speed * Math.random();
        this.pts.push({ x, y, z, vx: Math.cos(a) * s, vy: Math.random() * speed, vz: Math.sin(a) * s, life: life * (0.5 + Math.random() * 0.6), t: 0, r: c.r, g: c.g, b: c.b });
      }
    }

    ring(x, y, z, color, size = 3, life = 0.45, vertical = false) {
      const m = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      m.position.set(x, y, z);
      if (!vertical) m.rotation.x = -Math.PI / 2;
      else m.lookAt(x, y, z + 1);
      this.scene.add(m);
      this.rings.push({ m, t: 0, life, size });
    }

    flash(x, y, z, color, size = 2.5, life = 0.18) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: KB.glowTex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      s.position.set(x, y, z); s.scale.setScalar(size);
      this.scene.add(s);
      this.flashes.push({ s, t: 0, life, size });
      this.light.position.set(x, y + 0.5, z); this.light.color.set(color); this.light.intensity = 6; this.lightT = 0.12;
    }

    // 光の柱（場外・破壊）
    beam(x, y, z, color) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, 8, 24, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      m.position.set(x, y + 4, z);
      this.scene.add(m);
      this.beams.push({ m, t: 0, life: 1.1 });
    }

    // 破片（破壊されたコマのパーツ）
    addDebris(obj, vx, vy, vz, spin) {
      this.debris.push({ o: obj, vx, vy, vz, rx: (Math.random() - 0.5) * spin, ry: (Math.random() - 0.5) * spin * 2, rz: (Math.random() - 0.5) * spin, t: 0 });
    }

    update(dt) {
      // 火花
      const sp = this.sp, P = this.sPos, C = this.sCol;
      for (let i = sp.length - 1; i >= 0; i--) { const s = sp[i]; s.t += dt; if (s.t > s.life) sp.splice(i, 1); }
      for (let i = 0; i < this.MAX; i++) {
        const s = sp[i], o = i * 6;
        if (!s) { P[o] = P[o + 1] = P[o + 2] = P[o + 3] = P[o + 4] = P[o + 5] = 0; C.fill(0, o, o + 6); continue; }
        s.vy -= 14 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
        if (s.y < 0.02) { s.y = 0.02; s.vy *= -0.4; }
        const k = 1 - s.t / s.life, L = 0.035;
        P[o] = s.x; P[o + 1] = s.y; P[o + 2] = s.z;
        P[o + 3] = s.x - s.vx * L; P[o + 4] = s.y - s.vy * L; P[o + 5] = s.z - s.vz * L;
        C[o] = s.r * k; C[o + 1] = s.g * k; C[o + 2] = s.b * k; C[o + 3] = s.r * k * 0.3; C[o + 4] = s.g * k * 0.3; C[o + 5] = s.b * k * 0.3;
      }
      this.sparkMesh.geometry.attributes.position.needsUpdate = true;
      this.sparkMesh.geometry.attributes.color.needsUpdate = true;
      // 粒
      const pt = this.pts, PP = this.pPos, PC = this.pCol;
      for (let i = pt.length - 1; i >= 0; i--) { const s = pt[i]; s.t += dt; if (s.t > s.life) pt.splice(i, 1); }
      for (let i = 0; i < this.MAXP; i++) {
        const s = pt[i], o = i * 3;
        if (!s) { PP[o] = PP[o + 1] = PP[o + 2] = -99; continue; }
        s.vy -= 1.5 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
        const k = 1 - s.t / s.life;
        PP[o] = s.x; PP[o + 1] = s.y; PP[o + 2] = s.z; PC[o] = s.r * k; PC[o + 1] = s.g * k; PC[o + 2] = s.b * k;
      }
      this.ptMesh.geometry.attributes.position.needsUpdate = true;
      this.ptMesh.geometry.attributes.color.needsUpdate = true;
      // リング
      for (let i = this.rings.length - 1; i >= 0; i--) {
        const r = this.rings[i]; r.t += dt; const k = r.t / r.life;
        r.m.scale.setScalar(0.2 + r.size * (1 - Math.pow(1 - k, 3)));
        r.m.material.opacity = 1 - k;
        if (k >= 1) { this.scene.remove(r.m); r.m.material.dispose(); this.rings.splice(i, 1); }
      }
      for (let i = this.flashes.length - 1; i >= 0; i--) {
        const f = this.flashes[i]; f.t += dt; const k = f.t / f.life;
        f.s.scale.setScalar(f.size * (1 + k)); f.s.material.opacity = 1 - k;
        if (k >= 1) { this.scene.remove(f.s); f.s.material.dispose(); this.flashes.splice(i, 1); }
      }
      for (let i = this.beams.length - 1; i >= 0; i--) {
        const b = this.beams[i]; b.t += dt; const k = b.t / b.life;
        b.m.scale.set(1 - k * 0.7, 1 + k, 1 - k * 0.7); b.m.material.opacity = 0.6 * (1 - k);
        if (k >= 1) { this.scene.remove(b.m); this.beams.splice(i, 1); }
      }
      for (const d of this.debris) {
        d.t += dt; d.vy -= 14 * dt;
        d.o.position.x += d.vx * dt; d.o.position.y += d.vy * dt; d.o.position.z += d.vz * dt;
        const fy = KB.floorY(Math.hypot(d.o.position.x, d.o.position.z)) + 0.05;
        if (d.o.position.y < fy && Math.hypot(d.o.position.x, d.o.position.z) < KB.PHYS.stadiumR) {
          d.o.position.y = fy; d.vy *= -0.35; d.vx *= 0.7; d.vz *= 0.7; d.rx *= 0.6; d.ry *= 0.7; d.rz *= 0.6;
        }
        d.o.rotation.x += d.rx * dt; d.o.rotation.y += d.ry * dt; d.o.rotation.z += d.rz * dt;
      }
      if (this.lightT > 0) { this.lightT -= dt; this.light.intensity = Math.max(0, this.lightT / 0.12 * 6); }
    }

    clearDebris() {
      for (const d of this.debris) d.o.parent && d.o.parent.remove(d.o);
      this.debris = [];
    }
  }

  // 床をなぞる光の軌跡（リボン）
  class Trail {
    constructor(scene, color, width = 0.32, n = 40) {
      this.n = n; this.w = width; this.pts = [];
      const g = new THREE.BufferGeometry();
      this.pos = new Float32Array(n * 2 * 3); this.alpha = new Float32Array(n * 2);
      g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
      const idx = [];
      for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      g.setIndex(idx);
      const c = new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.1);
      const colors = new Float32Array(n * 2 * 3);
      for (let i = 0; i < n * 2; i++) { const k = 1 - Math.floor(i / 2) / n; colors[i * 3] = c.r * k; colors[i * 3 + 1] = c.g * k; colors[i * 3 + 2] = c.b * k; }
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      this.mesh.frustumCulled = false;
      scene.add(this.mesh);
    }
    push(x, y, z, intensity) {
      this.mesh.material.opacity = 0.6 * intensity;
      const last = this.pts[0];
      if (last && Math.hypot(last[0] - x, last[2] - z) < 0.05) { last[0] = x; last[1] = y; last[2] = z; }
      else { this.pts.unshift([x, y, z]); if (this.pts.length > this.n) this.pts.pop(); }
      const P = this.pos;
      for (let i = 0; i < this.n; i++) {
        const p = this.pts[Math.min(i, this.pts.length - 1)] || [x, y, z];
        const q = this.pts[Math.min(i + 1, this.pts.length - 1)] || p;
        let dx = p[0] - q[0], dz = p[2] - q[2]; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
        const w = this.w * (1 - i / this.n);
        P[i * 6] = p[0] - dz * w; P[i * 6 + 1] = p[1] + 0.03; P[i * 6 + 2] = p[2] + dx * w;
        P[i * 6 + 3] = p[0] + dz * w; P[i * 6 + 4] = p[1] + 0.03; P[i * 6 + 5] = p[2] - dx * w;
      }
      this.mesh.geometry.attributes.position.needsUpdate = true;
    }
    reset() { this.pts = []; }
    dispose(scene) { scene.remove(this.mesh); this.mesh.geometry.dispose(); }
  }

  KB.FX = FX;
  KB.Trail = Trail;
})();
