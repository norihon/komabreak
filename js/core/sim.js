// =============================================================
//  コマブレイク - バトル物理シミュレーション
//  描画とは切り離されているので、CPU戦・対人戦(ホスト)の両方で同じものが動きます。
//  ここで起きた出来事は this.events に積まれ、描画・音・エフェクト側が拾います。
//
//  主な再現ポイント
//   ・傾いたコマはピン先端の摩擦で横に走る（シュート角度で動きが変わる）
//   ・高い位置からの攻撃 → 相手が傾く（体勢を崩す）
//   ・低い位置からサブブレードを叩く → 破壊ダメージ増
//   ・傾くと刃の当たる高さが変わる
//  ゲームならではの演出（ロマン）
//   ・鍔迫り合い（正面衝突で火花を散らしながら押し合う）
//   ・クリティカルヒット / アッパーで空中へ
// =============================================================
(function () {
  const P = () => KB.PHYS;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);

  // ---------------------------------------------------------
  //  ピンごとの動き。新しいピンを作るときはここに追加。
  //  戻り値: { ax, az, mu, center } を返す（加速度と係数の補正）
  // ---------------------------------------------------------
  // フラット系の走り方。strength: 0〜1（ベーシックの序盤は弱め）
  function flatRun(top, sim, ctx, strength) {
    const R = KB.PHYS.stadiumR;
    const out = { roam: 0, muMul: 0.6 + 0.4 * strength, centerMul: 0.3, curl: 0 };
    top.wpT = (top.wpT || 0) + ctx.dt;
    let tx, tz;
    const foe = sim.tops[1 - top.i];
    const sp = Math.hypot(top.vx, top.vz) || 1;
    if (foe.active) {
      const dx = foe.x - top.x, dz = foe.z - top.z, d = Math.hypot(dx, dz) || 1;
      // 進行方向の前方にいる相手には突っ込む
      const ahead = (dx * top.vx + dz * top.vz) / (d * sp);
      if (d < R * 0.35 && ahead > 0.35) { tx = foe.x; tz = foe.z; }
    }
    if (tx === undefined) {
      const w = top.wp;
      if (!w || Math.hypot(w.x - top.x, w.z - top.z) < 1.6 || top.wpT > 3.0) {
        // 次の目標：今いる場所のほぼ反対側（中央を通る楕円・花びら軌道）
        const phi = Math.atan2(top.z, top.x) + Math.PI + (Math.random() < 0.5 ? -1 : 1) * rnd(0.35, 0.8);
        const rr = R * rnd(0.55, 0.78);
        top.wp = { x: Math.cos(phi) * rr, z: Math.sin(phi) * rr };
        top.wpT = 0;
      }
      tx = top.wp.x; tz = top.wp.z;
    }
    const dx = tx - top.x, dz = tz - top.z, d = Math.hypot(dx, dz) || 1;
    const want = (6.5 + 5 * strength) * (0.45 + 0.55 * top.S);
    const k = 2.0 * strength;
    out.ax = (dx / d * want - top.vx) * k;
    out.az = (dz / d * want - top.vz) * k;
    return out;
  }

  const PIN_BEHAVIORS = {
    flat(top, sim, ctx) {
      // 平らな先端：中央を横切る楕円（花びら）軌道で走り回り、相手を見つけたら突っ込む
      return flatRun(top, sim, ctx, 1);
    },
    attack(top, sim, ctx) {
      const foe = sim.tops[1 - top.i];
      const out = { roam: 3, muMul: 0.8, centerMul: 0.6 };
      if (!foe.active) return out;
      const dx = foe.x - top.x, dz = foe.z - top.z, d = Math.hypot(dx, dz) || 1;
      const nx = dx / d, nz = dz / d;
      top.aiT -= ctx.dt;
      const R = KB.PHYS.stadiumR;
      const myR = Math.hypot(top.x, top.z);
      if (top.aiT <= 0 && top.grounded && top.S > 0.1 && d < R * 0.95 && myR < R * 0.8) {
        // いきなり突撃！
        const sp = 11.5 + 5.5 * top.S;
        top.vx = nx * sp; top.vz = nz * sp;
        top.aiT = rnd(1.2, 2.0);
        sim.emit({ type: 'dash', i: top.i, x: top.x, z: top.z, dx: nx, dz: nz });
      } else {
        // 相手の周りを旋回
        const want = 2.2;
        const tx = -nz, tz = nx;
        out.ax = tx * 9 * top.S + nx * (d - want) * 2.2;
        out.az = tz * 9 * top.S + nz * (d - want) * 2.2;
      }
      // 壁際では内側へ戻ろうとする（自滅しにくい）
      if (myR > R * 0.66) { const k = (myR - R * 0.66) * 5 / myR; out.ax = (out.ax || 0) - top.x * k; out.az = (out.az || 0) - top.z * k; }
      return out;
    },
    needle(top) {
      return { roam: 0, muMul: 0.35, centerMul: 1.0, damp: 1.0 };
    },
    ball(top) {
      return { roam: 0.8, muMul: 0.6, centerMul: 1.0, damp: 0.7 };
    },
    basic(top, sim, ctx) {
      // 序盤：攻め / 中盤：勢いが落ちる / 終盤：中央で粘る
      const agg = clamp((top.S - 0.42) / 0.38, 0, 1);
      if (agg > 0.05) {
        // 序盤はフラットのように走り回る（勢いが落ちるにつれて弱まる）
        const o = flatRun(top, sim, ctx, 0.85 * agg);
        o.centerMul = 0.4 + (1 - agg) * 2.4; o.damp = (1 - agg) * 1.2; o.muMul = 0.35 + 0.9 * agg;
        return o;
      }
      return { roam: 0, muMul: 0.35, centerMul: 2.8, damp: 1.2 };
    },
    assassin(top, sim, ctx) {
      // 序盤：真ん中で持久 → 終盤（回転50%未満）：いきなり攻撃的に
      if (top.S >= 0.5) return { roam: 0, muMul: 0.3, centerMul: 2.2, damp: 1.3 };
      if (!top.awake) { top.awake = true; sim.emit({ type: 'awaken', i: top.i, x: top.x, z: top.z }); top.aiT = 0; }
      const o = PIN_BEHAVIORS.attack(top, sim, ctx);
      const f = flatRun(top, sim, ctx, 0.9);
      o.ax = (o.ax || 0) * 0.6 + f.ax * 0.6; o.az = (o.az || 0) * 0.6 + f.az * 0.6;
      o.muMul = 1.2; o.centerMul = 0.3;
      return o;
    },
    level(top, sim, ctx) {
      // シュート角度で動きが変わる：25°以上 F / 10〜24° AS / 10°未満 N
      const deg = top.launchTilt * 180 / Math.PI;
      const mode = deg >= 25 ? 'flat' : deg >= 10 ? 'assassin' : 'needle';
      if (top.levelMode !== mode) { top.levelMode = mode; sim.emit({ type: 'levelMode', i: top.i, mode, x: top.x, z: top.z }); }
      const o = PIN_BEHAVIORS[mode](top, sim, ctx);
      if (mode === 'needle') { o.muMul = 0.25; o.centerMul = 2.0; }
      return o;
    },
    glide(top) {
      // 大きな円をえがいてすべる
      return { roam: 4.5, muMul: 0.8, centerMul: 0.6, curl: 1.3 };
    },
    hexa(top) {
      return { roam: 2.5, muMul: 0.9, centerMul: 1.0 };
    },
  };
  KB.PIN_BEHAVIORS = PIN_BEHAVIORS;

  // ---------------------------------------------------------
  //  メインブレードの特殊能力（毎ステップ呼ばれる）。追加するときはここに関数を足す。
  //  衝突時の効果は onHit に書く。
  // ---------------------------------------------------------
  const BLADE_ABILITIES = {
    poison: {
      onHit(att, def, sim) {
        if (!def.active) return;
        if (!(def.poisonT > 0)) sim.emit({ type: 'poison', i: def.i, x: def.x, z: def.z });
        def.poisonT = 3;
      },
    },
    thorns: {
      tick(top, sim, dt) {
        top.thornT = (top.thornT ?? 2.5) - dt;
        if (top.thornT > 0 || !top.grounded || top.S < 0.08) return;
        top.thornT = 3.2;
        const a0 = Math.random() * Math.PI * 2;
        for (let k = 0; k < 6; k++) {
          const a = a0 + k * Math.PI / 3;
          sim.projs.push({ owner: top.i, x: top.x + Math.cos(a) * top.spec.r, z: top.z + Math.sin(a) * top.spec.r,
            y: top.y + top.spec.bladeCY, vx: Math.cos(a) * 9, vz: Math.sin(a) * 9, t: 0 });
        }
        sim.emit({ type: 'thorns', i: top.i, x: top.x, z: top.z });
      },
    },
    clones: {
      tick(top, sim) {
        if (top.cloneUsed || top.S >= 0.5 || top.S <= 0.05) return;
        top.cloneUsed = true;
        for (const sgn of [-1, 1]) {
          const a = Math.atan2(top.vz, top.vx) + sgn * Math.PI / 2;
          sim.clones.push({ owner: top.i, x: top.x + Math.cos(a) * 1.4, z: top.z + Math.sin(a) * 1.4,
            vx: Math.cos(a) * 5, vz: Math.sin(a) * 5, t: 0, life: 3, cool: 0 });
        }
        sim.emit({ type: 'clones', i: top.i, x: top.x, z: top.z });
      },
    },
    grow: {
      // ぶつかるたびに刃が1枚増える（最大6）
      onHit(att, def, sim) {
        att.bladeN = att.bladeN || att.spec.blade.blades;
        if (att.bladeN >= 6) return;
        att.bladeN++;
        att.knockMul = 1 + (att.bladeN - 2) * 0.1;
        sim.emit({ type: 'grow', i: att.i, n: att.bladeN, x: att.x, z: att.z });
      },
    },
    critHeal: {
      onHit(att, def, sim, info) {
        if (!info.crit) return;
        att.S = Math.min(1, att.S + 0.08);
        sim.emit({ type: 'heal', i: att.i, x: att.x, z: att.z });
      },
    },
    explode: {
      // 3回ぶつかるごとに爆発
      onHit(att, def, sim) {
        att.charge = (att.charge || 0) + 1;
        if (att.charge < 3 || !def.active) return;
        att.charge = 0;
        const dx = def.x - att.x, dz = def.z - att.z, d = Math.hypot(dx, dz) || 1;
        const k = 9 / def.spec.mass * (1 - def.spec.deflect * 0.3);
        def.vx += dx / d * k; def.vz += dz / d * k; def.hitT = 0.6;
        def.vy = Math.max(def.vy, 2.2); def.grounded = false;
        def.S = Math.max(0, def.S - 0.05 * (1 - def.spec.deflect * 0.4));
        def.hp -= 14 / def.spec.dur;
        att.vx -= dx / d * 2; att.vz -= dz / d * 2;
        sim.emit({ type: 'explode', i: att.i, x: (att.x + def.x) / 2, z: (att.z + def.z) / 2, y: def.y + def.spec.bladeCY });
      },
    },
    regen: {
      // 回転を少しずつ回復。50%未満で不死鳥の炎（回復2倍）
      tick(top, sim, dt) {
        if (!top.grounded) return;
        const low = top.S < 0.5;
        if (low && !top.flame) { top.flame = true; sim.emit({ type: 'phoenix', i: top.i, x: top.x, z: top.z }); }
        top.S = Math.min(1, top.S + (low ? 0.011 : 0.0055) * dt);
      },
    },
    rampage: {
      // 時間がたつほど強くなる（怒りLv1〜4）
      tick(top, sim) {
        const lv = Math.min(4, Math.floor(sim.t / 7));
        top.knockMul = 1 + lv * 0.16;
        top.defMul = 1 + lv * 0.14;
        if (lv > (top.rageLv || 0)) { top.rageLv = lv; sim.emit({ type: 'rage', i: top.i, lv, x: top.x, z: top.z }); }
      },
    },
    slow: {
      tick(top, sim) {
        if (top.slowUsed || top.S >= 0.5 || top.S <= 0.05) return;
        const foe = sim.tops[1 - top.i];
        if (!foe.active) return;
        top.slowUsed = true;
        foe.slowT = 3;
        sim.emit({ type: 'slow', i: foe.i, by: top.i, x: foe.x, z: foe.z });
      },
    },
  };
  KB.BLADE_ABILITIES = BLADE_ABILITIES;

  class Sim {
    // specs: [spec0, spec1]   launches: [{dir, tilt, power}, ...]
    constructor(specs, launches) {
      this.t = 0;
      this.events = [];
      this.result = null;
      this.afterT = 0;
      this.clash = null;
      this.pairCool = 0;
      this.projs = [];   // カクタスのトゲ
      this.clones = [];  // キュウビの分身
      const R = P().stadiumR;
      this.tops = specs.map((spec, i) => {
        const L = launches[i];
        const sx = 0, sz = i === 0 ? R * 0.52 : -R * 0.52;
        const dx = Math.cos(L.dir), dz = Math.sin(L.dir);
        const pw = clamp(L.power, 0, 1);
        const lean = Math.abs(L.tilt) * Math.PI / 180;
        const side = Math.sign(L.tilt) || 1;
        // 傾き方向 = 発射方向に対して左右
        const ux = -dz * side, uz = dx * side;
        return {
          i, spec, pin: spec.pin,
          x: sx, z: sz, y: 0.6 + this.floorY(Math.hypot(sx, sz)), vy: -1,
          vx: dx * (2.2 + pw * 3.8), vz: dz * (2.2 + pw * 3.8),
          S: 0.72 + 0.28 * pw,
          tx: ux * lean, tz: uz * lean,
          hp: 100, grounded: false,
          active: true, out: false, broken: false, fallen: false,
          aiT: rnd(0.8, 1.4), clashing: false,
          launchTilt: lean,
        };
      });
      this.emit({ type: 'launch' });
    }

    floorY(r) { return P().bowl * r * r; }
    emit(e) { this.events.push(e); }
    takeEvents() { const e = this.events; this.events = []; return e; }

    step(dt) {
      const ph = P();
      this.t += dt;
      if (this.pairCool > 0) this.pairCool -= dt;
      if (this.result) this.afterT += dt;

      if (this.clash) this.stepClash(dt);

      for (const top of this.tops) {
        const ab = BLADE_ABILITIES[top.spec.ability];
        if (ab && ab.tick && top.active && !this.result) ab.tick(top, this, dt);
        this.stepTop(top, dt);
      }
      this.stepProjs(dt);
      this.stepClones(dt);
      const [a, b] = this.tops;
      if (a.active && b.active && !this.clash) this.collide(a, b);
      else if (!this.clash) this.softPush(a, b);

      // 決着判定
      if (!this.result) {
        const lose = this.tops.map(t => t.out ? 'out' : t.broken ? 'break' : t.fallen ? 'spin' : null);
        if (lose[0] && lose[1]) this.finish(-1, lose[0]);
        else if (lose[0]) this.finish(1, lose[0]);
        else if (lose[1]) this.finish(0, lose[1]);
        else if (this.t > KB.RULES.roundTimeLimit) {
          const d = a.S - b.S;
          this.finish(Math.abs(d) < 0.01 ? -1 : d > 0 ? 0 : 1, 'time');
        }
      }
    }

    // トゲの弾
    stepProjs(dt) {
      const R = P().stadiumR;
      for (let k = this.projs.length - 1; k >= 0; k--) {
        const p = this.projs[k];
        p.t += dt; p.x += p.vx * dt; p.z += p.vz * dt;
        const foe = this.tops[1 - p.owner];
        let hit = false;
        if (foe.active && Math.hypot(foe.x - p.x, foe.z - p.z) < foe.spec.r + 0.12) {
          const n = Math.hypot(p.vx, p.vz) || 1;
          foe.vx += p.vx / n * 2.4 / foe.spec.mass; foe.vz += p.vz / n * 2.4 / foe.spec.mass;
          foe.S = Math.max(0, foe.S - 0.024 * (1 - foe.spec.deflect * 0.4));
          foe.hp -= 2.5 / foe.spec.dur;
          foe.tx += p.vx / n * 0.05 / foe.spec.tiltResist; foe.tz += p.vz / n * 0.05 / foe.spec.tiltResist;
          this.emit({ type: 'thornHit', x: p.x, z: p.z, y: p.y });
          hit = true;
        }
        if (hit || p.t > 1.4 || Math.hypot(p.x, p.z) > R) this.projs.splice(k, 1);
      }
    }

    // 分身：相手を追いかけて体当たり
    stepClones(dt) {
      for (let k = this.clones.length - 1; k >= 0; k--) {
        const c = this.clones[k], owner = this.tops[c.owner], foe = this.tops[1 - c.owner];
        c.t += dt; c.cool -= dt;
        if (c.t > c.life || this.result) { this.emit({ type: 'cloneEnd', x: c.x, z: c.z, i: c.owner }); this.clones.splice(k, 1); continue; }
        if (foe.active) {
          const dx = foe.x - c.x, dz = foe.z - c.z, d = Math.hypot(dx, dz) || 1;
          c.vx += (dx / d * 9 - c.vx) * 3 * dt; c.vz += (dz / d * 9 - c.vz) * 3 * dt;
          if (d < owner.spec.r + foe.spec.r && c.cool <= 0) {
            c.cool = 0.45;
            const k2 = 3.2 * owner.spec.knock / foe.spec.mass * (1 - foe.spec.deflect * 0.4);
            foe.vx += dx / d * k2; foe.vz += dz / d * k2; foe.hitT = 0.35;
            foe.S = Math.max(0, foe.S - 0.012 * (1 - foe.spec.deflect * 0.5));
            foe.hp -= 3 * owner.spec.destroy / foe.spec.dur;
            c.vx = -dx / d * 4; c.vz = -dz / d * 4;
            this.emit({ type: 'cloneHit', x: (c.x + foe.x) / 2, z: (c.z + foe.z) / 2, y: foe.y + foe.spec.bladeCY, i: c.owner });
            if (foe.hp <= 0 && !foe.broken) { foe.broken = true; foe.active = false; this.emit({ type: 'break', i: foe.i, x: foe.x, z: foe.z, y: foe.y, vx: foe.vx, vz: foe.vz }); }
          }
        }
        c.x += c.vx * dt; c.z += c.vz * dt;
        const r = Math.hypot(c.x, c.z), R = P().stadiumR - 0.6;
        if (r > R) { c.x *= R / r; c.z *= R / r; }
      }
    }

    finish(winner, type) {
      this.result = { winner, type, t: this.t };
      this.emit({ type: 'finish', winner, kind: type });
    }

    // ---------------------------------------------------------
    stepTop(top, dt) {
      const ph = P(), spec = top.spec, pin = top.pin;
      const R = ph.stadiumR;

      // 場外に飛んだコマ：放物線で飛んでいくだけ
      if (top.out) {
        top.vy -= ph.gravity * dt;
        top.x += top.vx * dt; top.z += top.vz * dt; top.y += top.vy * dt;
        return;
      }
      if (top.broken) return; // 破壊されたコマは描画側でバラバラに

      const r = Math.hypot(top.x, top.z) || 1e-6;
      const rx = top.x / r, rz = top.z / r;
      const fy = this.floorY(r);
      let ax = 0, az = 0;

      // 空中判定
      top.grounded = top.y <= fy + 0.04 && top.vy <= 0.5;

      let lean = Math.hypot(top.tx, top.tz);
      const ux = lean > 1e-5 ? top.tx / lean : 0, uz = lean > 1e-5 ? top.tz / lean : 0;
      const S = top.S;

      if (!top.fallen) {
        // ---- 傾きのダイナミクス ----
        // 歳差運動：傾いた方向がぐるぐる回る（回転が落ちるほど速く）
        const prec = (1.6 + lean * 2.0) / (0.25 + S) * dt;
        const c = Math.cos(prec), s = Math.sin(prec);
        const ntx = top.tx * c - top.tz * s, ntz = top.tx * s + top.tz * c;
        top.tx = ntx; top.tz = ntz;
        // 回転が強いと起き上がる
        const right = (0.55 + spec.tiltResist * 0.55) * S * S * dt;
        top.tx *= 1 - right; top.tz *= 1 - right;
        // 回転が弱るとふらつき始める
        if (S < 0.32) {
          const g = pin.tiltGain * (0.32 - S) * 2.6 * dt / Math.max(0.6, spec.tiltResist * 0.8);
          if (lean < 0.02) { const a = rnd(0, Math.PI * 2); top.tx += Math.cos(a) * 0.02; top.tz += Math.sin(a) * 0.02; }
          else { top.tx += ux * g; top.tz += uz * g; }
        }
        lean = Math.hypot(top.tx, top.tz);

        // ---- 回転の消耗 ----
        const sp = Math.hypot(top.vx, top.vz);
        let drain = ph.baseDrain * pin.drain * (1.2 - spec.sta * 0.5)
          * (1 + sp * 0.025 + lean * 0.7) / (0.7 + spec.mass * 0.18);
        if (!top.grounded) drain *= 0.5;
        if (top.poisonT > 0) { top.poisonT -= dt; drain += 0.011; } // 毒
        top.S = Math.max(0, top.S - drain * dt);

        // ---- 倒れる判定（持久負け） ----
        if (top.S <= 0 || lean > 1.12) {
          top.fallen = true; top.S = 0;
          const a = lean > 0.01 ? Math.atan2(top.tz, top.tx) : rnd(0, 6.28);
          top.tx = Math.cos(a) * 1.4; top.tz = Math.sin(a) * 1.4;
          this.emit({ type: 'fall', i: top.i, x: top.x, z: top.z });
        }
      }

      // ---- 地面との相互作用 ----
      if (top.grounded && !top.fallen) {
        top.y = fy; top.vy = 0;
        const beh = (PIN_BEHAVIORS[pin.behavior] || PIN_BEHAVIORS.basic)(top, this, { dt });
        // すり鉢の坂 → 中央へ
        let slope = ph.gravity * 2 * ph.bowl * r * ph.slopeK;
        // スタジアムのふち付近は坂が急になる
        const rim = R * 0.74;
        if (r > rim) slope += (r - rim) * (top.hitT > 0 ? 3 : 9);
        ax -= rx * slope; az -= rz * slope;
        // ピンの中央に寄る力
        const cen = pin.center * (beh.centerMul ?? 1) * 0.9;
        ax -= top.x * cen; az -= top.z * cen;
        // 傾いた先端の摩擦で走る（傾き方向と直交）
        const mu = pin.mu * (beh.muMul ?? 1);
        const drive = 34 * mu * Math.sin(Math.min(lean, 0.9)) * (0.35 + 0.65 * S);
        ax += -uz * drive; az += ux * drive;
        // 走り回る性質（フラットなど）
        const sp = Math.hypot(top.vx, top.vz);
        if (beh.roam && S > 0.08 && !(top.hitT > 0)) {
          const want = beh.roam * (0.4 + 0.6 * S);
          if (sp < want) {
            const dx = sp > 0.3 ? top.vx / sp : -rz, dz = sp > 0.3 ? top.vz / sp : rx;
            ax += dx * (want - sp) * 3; az += dz * (want - sp) * 3;
          }
          // 先端が床をつかんで少しずつ曲がる → フラワー軌道
          const curl = 1.6 * mu * S * (beh.curl ?? 1);
          ax += -top.vz * curl * 0.35; az += top.vx * curl * 0.35;
        }
        if (beh.ax) { ax += beh.ax; az += beh.az; }
        // 床の摩擦（減速）
        const fr = 0.35 + mu * 0.25 + (beh.damp || 0);
        ax -= top.vx * fr; az -= top.vz * fr;
        // 最高速度
        const cap = pin.speedCap * (0.45 + 0.55 * S) * (top.clashing ? 0 : 1) + 2;
        if (top.hitT > 0) top.hitT -= dt; // 弾かれた直後は速度制限なし
        else if (sp > cap) { const k = 1 - Math.min(1, (sp - cap) * 1.5 * dt); top.vx *= k; top.vz *= k; }
      } else if (top.fallen) {
        // 倒れたコマは床をすべって止まる
        top.y = Math.max(top.y + top.vy * dt, fy);
        top.vy = top.y <= fy ? 0 : top.vy - ph.gravity * dt;
        const slope = ph.gravity * 2 * ph.bowl * r * 0.5;
        ax -= rx * slope + top.vx * 3.5; az -= rz * slope + top.vz * 3.5;
      } else {
        // 空中
        top.vy -= ph.gravity * dt;
        ax -= top.vx * ph.airDrag; az -= top.vz * ph.airDrag;
      }

      top.vx += ax * dt; top.vz += az * dt;
      // スロー：動きが50%遅くなる
      let mv = 1;
      if (top.slowT > 0) { top.slowT -= dt; mv = 0.5; }
      top.x += top.vx * dt * mv; top.z += top.vz * dt * mv;
      if (!top.grounded || top.fallen) {
        if (!top.fallen) top.y += top.vy * dt;
        const nfy = this.floorY(Math.hypot(top.x, top.z));
        if (top.y <= nfy && !top.fallen) {
          // 着地
          if (top.vy < -2.5) {
            this.emit({ type: 'land', i: top.i, x: top.x, z: top.z, p: -top.vy });
            const a = rnd(0, 6.28), j = Math.min(0.35, -top.vy * 0.03) / spec.tiltResist;
            top.tx += Math.cos(a) * j; top.tz += Math.sin(a) * j;
            top.S = Math.max(0, top.S + top.vy * 0.004);
          }
          top.y = nfy;
          top.vy = top.vy < -3 ? -top.vy * 0.22 : 0;
        }
      }

      // ---- 壁・場外 ----
      this.handleWall(top);
    }

    inPocket(x, z) {
      let a = Math.atan2(z, x) * 180 / Math.PI; if (a < 0) a += 360;
      for (const p of P().pockets) {
        let d = Math.abs(a - p.a); if (d > 180) d = 360 - d;
        if (d < p.w / 2) return true;
      }
      return false;
    }

    handleWall(top) {
      const ph = P(), R = ph.stadiumR;
      const r = Math.hypot(top.x, top.z);
      const rad = top.spec.r;
      if (r + rad * 0.6 < R) return;
      const rx = top.x / r, rz = top.z / r;
      const vr = top.vx * rx + top.vz * rz;
      const air = top.y - this.floorY(R);
      // 壁より高く飛んでいたら場外
      if (air > ph.wallH && r > R - 0.1) return this.goOut(top, 'over');
      if (vr <= 0) { // 壁の内側へ戻る
        if (r + rad * 0.6 > R) { const k = (R - rad * 0.6) / r; top.x *= k; top.z *= k; }
        return;
      }
      const pocket = this.inPocket(top.x, top.z);
      if (pocket && vr > ph.pocketOutSpeed && !top.fallen && this.t > 2.0) return this.goOut(top, 'pocket');
      if (vr > ph.overSpeed && !top.fallen) {
        // 勢いがありすぎて壁を越える！
        top.vy = Math.max(top.vy, vr * 0.35);
        return this.goOut(top, 'over');
      }
      // 壁で反射
      const e = ph.wallRestitution;
      top.vx -= (1 + e) * vr * rx; top.vz -= (1 + e) * vr * rz;
      const k = (R - rad * 0.6) / r; top.x *= k; top.z *= k;
      if (!top.fallen) top.S = Math.max(0.0, top.S - 0.006 * vr);
      if (vr > 2.2) this.emit({ type: 'wall', i: top.i, x: top.x, z: top.z, p: vr });
    }

    goOut(top, how) {
      if (top.out) return;
      top.out = true; top.active = false;
      const r = Math.hypot(top.x, top.z) || 1;
      const sp = Math.max(4, Math.hypot(top.vx, top.vz));
      top.vx = top.x / r * sp; top.vz = top.z / r * sp;
      top.vy = Math.max(top.vy, 3.5);
      this.emit({ type: 'out', i: top.i, x: top.x, z: top.z, how });
    }

    // 決着後などに重ならないよう軽く押し合うだけ
    softPush(a, b) {
      if (a.out || b.out || a.broken || b.broken) return;
      const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), m = a.spec.r + b.spec.r;
      if (d > 0 && d < m) {
        const o = (m - d) / 2, nx = dx / d, nz = dz / d;
        a.x -= nx * o; a.z -= nz * o; b.x += nx * o; b.z += nz * o;
        const vr = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
        if (vr > 0) { a.vx -= nx * vr; a.vz -= nz * vr; b.vx += nx * vr; b.vz += nz * vr; }
      }
    }

    // 刃の当たる高さ（傾きで変わる）
    contactH(top, nx, nz) {
      const lean = Math.hypot(top.tx, top.tz);
      if (lean < 1e-5) return top.y + top.spec.bladeCY;
      const ux = top.tx / lean, uz = top.tz / lean;
      return top.y + top.spec.bladeCY - top.spec.r * Math.sin(lean) * (ux * nx + uz * nz);
    }

    // ---------------------------------------------------------
    //  衝突
    // ---------------------------------------------------------
    collide(A, B) {
      const ph = P();
      const dx = B.x - A.x, dz = B.z - A.z;
      const d = Math.hypot(dx, dz) || 1e-6;
      const minD = A.spec.r + B.spec.r;
      if (d >= minD) return;
      // 縦方向に重なっているか（空中のコマは当たらないことがある）
      const aLo = A.y + A.spec.pinH * 0.6, aHi = A.y + A.spec.totalH;
      const bLo = B.y + B.spec.pinH * 0.6, bHi = B.y + B.spec.totalH;
      if (aHi < bLo || bHi < aLo) return;

      const nx = dx / d, nz = dz / d;
      const mA = A.spec.mass, mB = B.spec.mass;
      // めり込み解消
      const ov = minD - d;
      A.x -= nx * ov * mB / (mA + mB); A.z -= nz * ov * mB / (mA + mB);
      B.x += nx * ov * mA / (mA + mB); B.z += nz * ov * mA / (mA + mB);

      const vRel = (A.vx - B.vx) * nx + (A.vz - B.vz) * nz;
      if (this.pairCool > 0 && vRel < 1.5) {
        // 連続ヒット防止：軽く離すだけ
        if (vRel > 0) {
          const j = vRel / (mA + mB);
          A.vx -= nx * j * mB; A.vz -= nz * j * mB; B.vx += nx * j * mA; B.vz += nz * j * mA;
        }
        return;
      }
      // 9枚刃のサブブレードは連続で当てやすい
      this.pairCool = (A.spec.sub.count === 9 || B.spec.sub.count === 9) ? 0.045 : 0.085;

      const closing = Math.max(0, vRel);
      const spinClash = (A.S * A.spec.r + B.S * B.spec.r) * 3.2;
      const J = closing * 1.0 + spinClash * 1.0 + 1.0;

      // 当たる高さ
      const eA = this.contactH(A, nx, nz), eB = this.contactH(B, -nx, -nz);
      const lowB = clamp((B.y + B.spec.bladeBottom + 0.1 - eA) / 0.25, 0, 1); // Aの刃がBのサブブレードへ
      const lowA = clamp((A.y + A.spec.bladeBottom + 0.1 - eB) / 0.25, 0, 1);
      const highA = clamp((eA - eB) / 0.2, 0, 1); // Aが上から叩いた
      const highB = clamp((eB - eA) / 0.2, 0, 1);

      // 当たりの質（刃が少ないほどムラが大きい）
      const qual = (s) => {
        let q = 1 + (Math.random() * 2 - 1) * s.variance * 0.45;
        let crit = Math.random() < ph.romance.criticalChance * (0.5 + s.variance);
        if (crit) q *= 1.7;
        return [q, crit];
      };
      const [qA, critA] = qual(A.spec), [qB, critB] = qual(B.spec);

      // ---- 正面衝突 → 鍔迫り合い（ロマン枠） ----
      if (closing > ph.romance.clashSpeed && Math.random() < ph.romance.clashChance && A.grounded && B.grounded) {
        this.clash = { t: 0, dur: rnd(0.9, 1.5), ang: Math.atan2(nz, nx), cx: (A.x + B.x) / 2, cz: (A.z + B.z) / 2, spark: 0 };
        A.clashing = B.clashing = true;
        this.emit({ type: 'clashStart', x: (A.x + B.x) / 2, z: (A.z + B.z) / 2, y: (A.y + B.y) / 2 + 0.6 });
        return;
      }

      // 勢いよく突っ込んだ側（攻撃側）が有利
      const va = Math.max(0, A.vx * nx + A.vz * nz), vb = Math.max(0, -(B.vx * nx + B.vz * nz));
      const shA = (va + 0.5) / (va + vb + 1), shB = 1 - shA;
      const K = ph.knockScale;
      // 防御・受け流し（ユニコーンの角はつらぬいて半分にする、パンダは怒りで防御アップ）
      const defOf = (t, att) => t.spec.def * (t.defMul || 1) * (att.spec.ability === 'pierce' ? 0.5 : 1);
      const dflOf = (t, att) => t.spec.deflect * (att.spec.ability === 'pierce' ? 0.5 : 1);
      // ネコはひらりとかわす
      const evA = A.spec.ability === 'dodge' && Math.random() < 0.3, evB = B.spec.ability === 'dodge' && Math.random() < 0.3;
      let kB = J * A.spec.knock * (A.knockMul || 1) * A.pin.grip * qA * K * (0.55 + 0.9 * shA) / (mB * (0.6 + defOf(B, A) * 0.8)) * (1 - dflOf(B, A) * 0.45);
      let kA = J * B.spec.knock * (B.knockMul || 1) * B.pin.grip * qB * K * (0.55 + 0.9 * shB) / (mA * (0.6 + defOf(A, B) * 0.8)) * (1 - dflOf(A, B) * 0.45);
      if (evB) { kB *= 0.12; this.emit({ type: 'dodge', i: B.i, x: B.x, z: B.z }); }
      if (evA) { kA *= 0.12; this.emit({ type: 'dodge', i: A.i, x: A.x, z: A.z }); }
      const tx = -nz, tz = nx; // 同じ回転方向どうしは接点で逆向きに擦れる
      A.hitT = B.hitT = 0.45;
      B.vx += nx * kB * 0.75 + tx * kB * 0.4 * (1 + B.spec.deflect);
      B.vz += nz * kB * 0.75 + tz * kB * 0.4 * (1 + B.spec.deflect);
      A.vx -= nx * kA * 0.75 + tx * kA * 0.4 * (1 + A.spec.deflect);
      A.vz -= nz * kA * 0.75 + tz * kA * 0.4 * (1 + A.spec.deflect);

      // ---- アッパー：下からすくい上げて空中へ ----
      const lift = (att, def, q, eAtt, eDef) => {
        if (att.spec.upper <= 0 || eAtt > eDef + 0.06) return 0;
        const v = J * att.spec.upper * q * 0.62 / def.spec.mass;
        if (v > 1.2) { def.vy = Math.max(def.vy, v); def.y += 0.02; def.grounded = false; }
        return v;
      };
      const upB = lift(A, B, qA, eA, eB), upA = lift(B, A, qB, eB, eA);

      // ---- 体勢を崩す：上から叩かれた側が大きく傾く ----
      const tilt = (att, def, q, high, n1, n2) => {
        const imp = J * att.spec.knock * q * (0.35 + 1.7 * high) * 0.013 / (def.spec.tiltResist * (0.5 + def.spec.mass * 0.35));
        def.tx += n1 * imp; def.tz += n2 * imp;
      };
      if (!evB) tilt(A, B, qA, highA, nx, nz);
      if (!evA) tilt(B, A, qB, highB, -nx, -nz);

      // ---- 回転の消耗 ----
      if (!evB) B.S = Math.max(0, B.S - ph.hitDrain * J * (0.5 + A.spec.knock) * (1 - B.spec.deflect * 0.6) * (1.4 - shB * 0.9) / mB);
      if (!evA) A.S = Math.max(0, A.S - ph.hitDrain * J * (0.5 + B.spec.knock) * (1 - A.spec.deflect * 0.6) * (1.4 - shA * 0.9) / mA);

      // ---- 破壊ダメージ：低い位置からサブブレードを叩くと大きい ----
      const dmg = (att, def, q, low) => {
        const v = J * att.spec.destroy * q * (1 + 1.3 * low) * (0.6 + 0.8 * (att === A ? shA : shB)) * (1.3 - def.S * 0.5) * 1.55 / def.spec.dur * ph.breakScale;
        return v > 3.5 ? v : 0; // 小さな衝撃はロックが耐える
      };
      const dB = evB ? 0 : dmg(A, B, qA, lowB), dA = evA ? 0 : dmg(B, A, qB, lowA);
      B.hp -= dB; A.hp -= dA;

      for (const [att, def, crit] of [[A, B, critA], [B, A, critB]]) {
        const ab = BLADE_ABILITIES[att.spec.ability];
        if (ab && ab.onHit) ab.onHit(att, def, this, { crit });
      }
      const pw = J * Math.max(qA, qB);
      this.emit({
        type: 'hit', x: (A.x + B.x) / 2, z: (A.z + B.z) / 2, y: (eA + eB) / 2,
        nx, nz, p: pw, crit: critA || critB, low: Math.max(lowA, lowB) > 0.5,
        high: Math.max(highA, highB) > 0.5, up: Math.max(upA, upB) > 1.2, dmg: Math.max(dA, dB),
      });

      for (const [t, d] of [[A, dA], [B, dB]]) {
        if (t.hp <= 0 && !t.broken) {
          t.broken = true; t.active = false;
          this.emit({ type: 'break', i: t.i, x: t.x, z: t.z, y: t.y, vx: t.vx, vz: t.vz });
        }
      }
    }

    // 鍔迫り合い中
    stepClash(dt) {
      const c = this.clash, [A, B] = this.tops;
      c.t += dt;
      c.ang += dt * 5.5; // 2つのコマが火花を散らしながら回り込む
      const half = (A.spec.r + B.spec.r) / 2 * 0.98;
      const nx = Math.cos(c.ang), nz = Math.sin(c.ang);
      // 中心はゆっくり外側へ流れる
      c.cx *= 1 - 0.3 * dt; c.cz *= 1 - 0.3 * dt;
      A.x = c.cx - nx * half; A.z = c.cz - nz * half;
      B.x = c.cx + nx * half; B.z = c.cz + nz * half;
      A.vx = B.vx = A.vz = B.vz = 0;
      A.S = Math.max(0.02, A.S - 0.1 * dt); B.S = Math.max(0.02, B.S - 0.1 * dt);
      c.spark -= dt;
      if (c.spark <= 0) { c.spark = 0.045; this.emit({ type: 'grind', x: c.cx, z: c.cz, y: (A.y + B.y) / 2 + (A.spec.bladeCY + B.spec.bladeCY) / 2, nx, nz }); }
      if (c.t >= c.dur || !A.active || !B.active) {
        const pow = t => t.S * t.spec.mass * (0.5 + t.spec.knock) * rnd(0.75, 1.25);
        const pA = pow(A), pB = pow(B);
        const w = pA >= pB ? 0 : 1, W = this.tops[w], L = this.tops[1 - w];
        const dir = w === 0 ? 1 : -1;
        const blast = 9 + Math.min(8, Math.abs(pA - pB) * 10);
        L.vx = nx * dir * blast; L.vz = nz * dir * blast;
        W.vx = -nx * dir * 2.5; W.vz = -nz * dir * 2.5;
        L.tx += nx * dir * 0.35 / L.spec.tiltResist; L.tz += nz * dir * 0.35 / L.spec.tiltResist;
        L.hp -= 14 * W.spec.destroy / L.spec.dur;
        A.clashing = B.clashing = false;
        this.clash = null;
        this.pairCool = 0.3;
        this.emit({ type: 'clashEnd', winner: w, x: c.cx, z: c.cz, y: (A.y + B.y) / 2 + 0.6, nx: nx * dir, nz: nz * dir });
        if (L.hp <= 0 && !L.broken) {
          L.broken = true; L.active = false;
          this.emit({ type: 'break', i: L.i, x: L.x, z: L.z, y: L.y, vx: L.vx, vz: L.vz });
        }
      }
    }

    // ---------------------------------------------------------
    //  通信用：状態を小さな配列にする / 戻す
    // ---------------------------------------------------------
    snapshot() {
      const f = v => Math.round(v * 1000) / 1000;
      return {
        t: f(this.t),
        tops: this.tops.map(t => [f(t.x), f(t.y), f(t.z), f(t.vx), f(t.vz), f(t.S), f(t.tx), f(t.tz), Math.round(t.hp),
          (t.out ? 1 : 0) | (t.broken ? 2 : 0) | (t.fallen ? 4 : 0) | (t.clashing ? 8 : 0) | (t.grounded ? 16 : 0) | (t.poisonT > 0 ? 32 : 0) | (t.slowT > 0 ? 64 : 0), f(t.vy)]),
        p: this.projs.map(q => [f(q.x), f(q.y), f(q.z), f(q.vx), f(q.vz)]),
        c: this.clones.map(q => [f(q.x), f(q.z), q.owner]),
        result: this.result,
      };
    }
  }

  // 通信クライアント側：スナップショットを受け取って同じ形の状態を持つ
  class RemoteSim {
    constructor(specs) {
      this.t = 0; this.result = null; this.events = []; this.afterT = 0;
      this.tops = specs.map((spec, i) => ({ i, spec, pin: spec.pin, x: 0, y: 1, z: 0, vx: 0, vz: 0, vy: 0, S: 1, tx: 0, tz: 0, hp: 100, active: true }));
      this.prev = null; this.next = null; this.recvAt = 0;
      this.projs = []; this.clones = [];
    }
    apply(snap) {
      this.prev = this.next; this.next = { snap, at: performance.now() };
      if (snap.result && !this.result) this.result = snap.result;
      this.t = snap.t;
      snap.tops.forEach((a, i) => {
        const t = this.tops[i];
        [t.x, t.y, t.z, t.vx, t.vz, t.S, t.tx, t.tz, t.hp] = a;
        t.vy = a[10] || 0;
        t.out = !!(a[9] & 1); t.broken = !!(a[9] & 2); t.fallen = !!(a[9] & 4); t.clashing = !!(a[9] & 8); t.grounded = !!(a[9] & 16);
        t.active = !t.out && !t.broken && !t.fallen;
        t.poisonT = a[9] & 32 ? 1 : 0; t.slowT = a[9] & 64 ? 1 : 0;
      });
      this.projs = (snap.p || []).map(q => ({ x: q[0], y: q[1], z: q[2], vx: q[3], vz: q[4] }));
      this.clones = (snap.c || []).map(q => ({ x: q[0], z: q[1], owner: q[2] }));
    }
    // 受信の間は速度で少し先読み
    step(dt) {
      if (this.result) this.afterT += dt;
      for (const t of this.tops) {
        if (t.broken) continue;
        t.x += t.vx * dt; t.z += t.vz * dt;
      }
      for (const q of this.projs) { q.x += q.vx * dt; q.z += q.vz * dt; }
    }
    takeEvents() { const e = this.events; this.events = []; return e; }
  }

  KB.Sim = Sim;
  KB.RemoteSim = RemoteSim;
})();
