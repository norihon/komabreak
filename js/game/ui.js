// =============================================================
//  画面まわり（HUD・シュート操作・カウントダウン・結果）
// =============================================================
(function () {
  const $ = id => document.getElementById(id);
  const FINISH = {
    spin: ['SPIN FINISH', '持久勝ち'],
    out: ['OUT FINISH!', '場外'],
    break: ['BREAK FINISH!!', 'コマ破壊'],
    time: ['TIME UP', '判定勝ち'],
  };

  const UI = {
    arena: null, match: null, L: null,

    show(id) {
      document.querySelectorAll('.screen').forEach(s => s.classList.toggle('on', s.id === 's-' + id));
      this.screen = id;
    },
    toast(msg, ms = 2600) {
      const t = $('toast'); t.textContent = msg; t.classList.add('on');
      clearTimeout(this._tt); this._tt = setTimeout(() => t.classList.remove('on'), ms);
    },
    callout(txt, kind = '', i) {
      if (this.quiet) return;
      const box = $('callouts');
      while (box.children.length > 2) box.firstChild.remove();
      const d = document.createElement('div');
      d.className = 'callout ' + kind; d.textContent = txt;
      if (i !== undefined && this.match) d.style.setProperty('--g', this.match.specs[i].color);
      box.appendChild(d);
      setTimeout(() => d.remove(), kind === 'finish' ? 2300 : 1000);
    },
    flash() {
      const f = document.createElement('div'); f.className = 'flashScreen';
      document.body.appendChild(f); setTimeout(() => f.remove(), 400);
    },

    // ---------------- HUD ----------------
    hud(match, sim) {
      $('hud').hidden = false;
      $('rnd').textContent = 'ROUND ' + match.round + (match.teams ? '・' + (match.order + 1) + '体目' : '');
      $('tmr').textContent = sim ? Math.max(0, sim.t).toFixed(1) : '0.0';
      // 自分を左に表示
      const order = match.myIndex === 0 ? [0, 1] : [1, 0];
      order.forEach((idx, slot) => {
        const el = $('hp' + slot), spec = match.specs[idx];
        el.style.setProperty('--c', spec.color);
        const nm = el.querySelector('.nm');
        if (nm.dataset.k !== match.names[idx] + spec.name) {
          nm.dataset.k = match.names[idx] + spec.name; nm.textContent = '';
          const who = document.createElement('small'); who.textContent = match.names[idx];
          nm.append(who, spec.name);
        }
        const t = sim ? sim.tops[idx] : null;
        el.querySelector('.spin i').style.width = ((t ? t.S : 1) * 100).toFixed(1) + '%';
        el.querySelector('.brk i').style.width = Math.max(0, t ? t.hp : 100).toFixed(0) + '%';
        const pips = el.querySelector('.pips');
        if (pips.children.length !== match.winPoints) pips.innerHTML = '<span></span>'.repeat(match.winPoints);
        [...pips.children].forEach((p, k) => p.classList.toggle('on', k < match.score[idx]));
      });
    },
    hideHud() { $('hud').hidden = true; },

    // ---------------- シュート ----------------
    showLaunch(match, def) {
      this.match = match;
      this.L = { ...def };
      this.charging = false; this.locked = false; this.chargeT = 0;
      this.show('launch');
      $('lTilt').value = 0; this.setTilt(0);
      $('lShoot').textContent = 'パワーをためる'; $('lShoot').classList.remove('charging'); $('lShoot').disabled = false;
      $('lWait').hidden = true;
      $('lPow').style.width = '0%';
      document.querySelector('.panel.launch').style.setProperty('--c', match.specs[match.myIndex].color);
      $('s-launch').style.setProperty('--c', match.specs[match.myIndex].color);
      this.updatePreview();
      // オンラインは制限時間
      clearTimeout(this._autoT);
      if (match.mode !== 'cpu') this._autoT = setTimeout(() => { if (!this.locked && this.screen === 'launch') { this.L.power = this.charging ? this.L.power : 0.6; this.lock(); } }, 25000);
    },
    setTilt(v) {
      v = +v; if (this.L) this.L.tilt = v;
      $('lTiltV').textContent = (v === 0 ? '0°' : Math.abs(v) + '° ' + (v < 0 ? '左' : '右'));
      $('tiltG').style.transform = `rotate(${v}deg)`;
      this.updatePreview();
    },
    updatePreview() {
      if (!this.match || !this.L) return;
      this.arena.showLaunch(this.match.myIndex, this.L);
    },
    aimAt(p) {
      if (!this.L || this.locked || !p) return;
      const i = this.match.myIndex, R = KB.PHYS.stadiumR;
      const sz = i === 0 ? R * 0.52 : -R * 0.52;
      const dx = p.x, dz = p.z - sz;
      if (Math.hypot(dx, dz) < 0.3) return;
      this.L.dir = Math.atan2(dz, dx);
      this.updatePreview();
    },
    pressShoot() {
      if (this.locked) return;
      KB.Audio.unlock();
      if (!this.charging) {
        this.charging = true; this.chargeT = 0;
        $('lShoot').textContent = 'SHOOT!'; $('lShoot').classList.add('charging');
        KB.Audio.beep(520, 0.08, 0.15);
      } else this.lock();
    },
    lock() {
      if (this.locked) return;
      this.locked = true; this.charging = false;
      clearTimeout(this._autoT);
      $('lShoot').classList.remove('charging'); $('lShoot').disabled = true;
      const p = this.L.power;
      $('lShoot').textContent = p > 0.92 ? 'MAX POWER!!' : 'パワー ' + Math.round(p * 100) + '%';
      KB.Audio.beep(p > 0.92 ? 1320 : 880, 0.15, 0.2);
      this.match.lockLaunch({ dir: this.L.dir, tilt: this.L.tilt, power: p });
    },
    waiting(on) { $('lWait').hidden = !on; },
    foeReady() { if (this.match && this.match.mode !== 'cpu') this.toast('相手のシュート準備OK！', 1500); },
    tick(dt) {
      if (this.charging && !this.locked) {
        this.chargeT += dt;
        const p = 0.5 - 0.5 * Math.cos(this.chargeT * Math.PI * 2 / 1.25);
        this.L.power = p;
        $('lPow').style.width = (p * 100).toFixed(1) + '%';
        this.arena.showLaunch(this.match.myIndex, this.L);
      }
    },

    countdown(cb) {
      this.show('none');
      const c = $('count');
      const steps = ['3', '2', '1', 'GO SHOOT!'];
      let k = 0;
      const next = () => {
        if (k >= steps.length) { c.innerHTML = ''; return; }
        const s = steps[k];
        c.innerHTML = '';
        const sp = document.createElement('span'); sp.textContent = s; if (k === 3) sp.className = 'go';
        c.appendChild(sp);
        KB.Audio.beep(k === 3 ? 1320 : 660, k === 3 ? 0.35 : 0.12, 0.22);
        if (k === 3) { cb(); setTimeout(() => { c.innerHTML = ''; }, 800); }
        k++;
        if (k < steps.length) setTimeout(next, 650);
      };
      next();
    },
    battleStart() { this.show('none'); },

    // ---------------- 結果 ----------------
    roundResult(match, r) {
      const me = match.myIndex;
      const [en, jp] = FINISH[r.type] || ['FINISH', ''];
      setTimeout(() => {
        this.show('result');
        $('rFin').textContent = en;
        const pt = r.winner >= 0 ? (KB.RULES.points[r.type] || 1) : 0;
        $('rPts').textContent = r.winner >= 0 ? jp + ' ＋' + pt + 'pt' : '引き分け（得点なし）';
        let who;
        if (r.winner < 0) who = '引き分け';
        else if (match.over) who = r.winner === me ? 'あなたの勝利！' : match.names[r.winner] + 'の勝利…';
        else who = r.winner === me ? 'あなたのラウンド！' : match.names[r.winner] + 'のラウンド';
        $('rWho').textContent = who;
        $('rCoin').textContent = match.reward > 0 ? '＋' + match.reward + ' コイン' : '';
        const s = $('rScore'); s.innerHTML = '';
        const a = document.createElement('span'); a.className = 'me'; a.textContent = match.score[me];
        const b = document.createElement('span'); b.className = 'foe'; b.textContent = match.score[1 - me];
        s.append(a, ' - ', b);
        const guestWait = match.mode === 'guest' && !match.over;
        $('rNext').hidden = guestWait;
        $('rWait').hidden = !guestWait;
        $('rNext').textContent = match.over ? 'もう一度' : '次のラウンド';
        // 3対3：次に出るコマを表示
        if (match.teams && !match.over) {
          const k = match.round % 3;
          $('rNextUp').textContent = '次：' + KB.buildName(match.teams[me][k]) + ' vs ' + KB.buildName(match.teams[1 - me][k]);
        } else $('rNextUp').textContent = '';
      }, 900);
    },
  };

  // 結果ラベルはアリーナからも使う
  UI.FINISH = FINISH;
  KB.UI = UI;
})();
