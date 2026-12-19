// =============================================================
//  試合の進行（2点先取）
//  mode: 'cpu'  … 自分(0) vs CPU(1)、物理は手元
//        'host' … 自分(0) vs ゲスト(1)、物理は手元で計算して送信
//        'guest'… 自分(1)、ホストから届く状態を表示
// =============================================================
(function () {
  class Match {
    constructor(o) {
      this.mode = o.mode;
      this.arena = o.arena;
      this.ui = o.ui;
      this.level = o.level || 'normal';
      this.myIndex = o.mode === 'guest' ? 1 : 0;
      this.builds = o.builds;              // [build0, build1]
      this.specs = this.builds.map(KB.makeSpec);
      this.names = o.names || ['あなた', 'CPU'];
      this.score = [0, 0];
      this.round = 0;
      this.phase = 'idle';
      this.sim = null;
      this.acc = 0;
      this.warpT = 0; this.warpScale = 1;
      this.sendAcc = 0;
      this.launches = [null, null];
      this.over = false;
      // 3対3バトル：teams = [[自分の3体], [相手の3体]]。ラウンドごとに順番に出す
      this.teams = o.teams || null;
      this.winPoints = o.winPoints || (this.teams ? KB.RULES.teamWinPoints : KB.RULES.winPoints);
      this.onRound = o.onRound || null;
      this.reward = 0;
      this.arena.onTimeWarp = (dur, scale) => { this.warpT = Math.max(this.warpT, dur); this.warpScale = Math.min(this.warpT > 0 ? this.warpScale : 1, scale); };
      this.arena.onCallout = (txt, kind, i) => this.ui.callout(txt, kind, i);
    }

    // ------------------------------------------------------
    startRound() {
      this.round++;
      if (this.teams) {
        this.order = (this.round - 1) % 3;
        this.builds = this.teams.map(t => t[this.order]);
        this.specs = this.builds.map(KB.makeSpec);
      }
      this.phase = 'launch';
      this.sim = null;
      this.launches = [null, null];
      this.arena.setupBattle(this.specs, this.myIndex);
      this.ui.hud(this, null);
      const def = { dir: this.myIndex === 0 ? 0 : Math.PI, tilt: 0, power: 0.75 };
      // 相手の初期表示
      const other = 1 - this.myIndex;
      this.arena.showLaunch(other, { dir: other === 0 ? 0 : Math.PI, tilt: 0, power: 0.7 });
      this.ui.showLaunch(this, def);
      if (this.mode === 'cpu') {
        const L = KB.cpuLaunch(1, this.specs[1], this.level);
        this.launches[1] = L;
      }
    }

    // 自分のシュート確定
    lockLaunch(L) {
      this.launches[this.myIndex] = L;
      if (this.mode === 'guest') { KB.Net.send({ t: 'launch', L }); this.ui.waiting(true); return; }
      if (this.mode === 'host') { KB.Net.send({ t: 'ready', i: 0 }); }
      this.tryStart();
    }

    tryStart() {
      if (!this.launches[0] || !this.launches[1] || this.phase !== 'launch') return;
      this.phase = 'count';
      if (this.mode === 'host') KB.Net.send({ t: 'go', launches: this.launches, round: this.round });
      this.countdown();
    }

    countdown() {
      this.phase = 'count';
      this.ui.waiting(false);
      // 両方のコマを構えた状態で見せる
      this.launches.forEach((L, i) => L && this.arena.showLaunch(i, L, false));
      this.arena.hideArrow();
      this.ui.countdown(() => this.beginBattle());
    }

    beginBattle() {
      this.phase = 'battle';
      this.acc = 0;
      if (this.mode === 'guest') this.sim = new KB.RemoteSim(this.specs);
      else this.sim = new KB.Sim(this.specs, this.launches);
      this.arena.mode = 'battle';
      this.ui.battleStart();
    }

    // ------------------------------------------------------
    //  通信メッセージ
    // ------------------------------------------------------
    onNet(m) {
      switch (m.t) {
        case 'launch': // ゲスト → ホスト
          if (this.mode === 'host') { this.launches[1] = m.L; this.ui.foeReady(); this.tryStart(); }
          break;
        case 'ready':
          if (this.mode === 'guest') this.ui.foeReady();
          break;
        case 'go': // ホスト → ゲスト
          if (this.mode === 'guest' && this.phase === 'launch') { this.launches = m.launches; this.countdown(); }
          break;
        case 's':
          if (this.mode === 'guest') {
            if (!this.sim) this.sim = new KB.RemoteSim(this.specs), this.phase = 'battle';
            this.sim.apply(m.s);
            for (const e of m.e || []) this.arena.handleEvent(e, this.specs);
          }
          break;
        case 'roundEnd':
          if (this.mode === 'guest') { this.score = m.score; this.endRound(m.result); }
          break;
        case 'next':
          if (this.mode === 'guest') this.startRound();
          break;
      }
    }

    // ------------------------------------------------------
    update(dt) {
      if (this.phase !== 'battle' && this.phase !== 'after' && this.phase !== 'result') return;
      const sim = this.sim; if (!sim) return;
      let scale = 1;
      if (this.warpT > 0) { this.warpT -= dt; scale = this.warpScale; if (this.warpT <= 0) this.warpScale = 1; }
      if (sim.result && this.mode !== 'guest') scale = Math.min(scale, 0.45); // 決着後はスロー

      if (this.mode !== 'guest') {
        const step = KB.PHYS.dt;
        this.acc += Math.min(0.1, dt) * scale;
        let ev = [];
        while (this.acc >= step) { sim.step(step); this.acc -= step; }
        ev = sim.takeEvents();
        for (const e of ev) this.arena.handleEvent(e, this.specs);
        if (this.mode === 'host') {
          this.pendingEv = (this.pendingEv || []).concat(ev);
          this.sendAcc += dt;
          if (this.sendAcc > 1 / 30 || ev.some(e => e.type !== 'grind')) {
            this.sendAcc = 0;
            KB.Net.send({ t: 's', s: sim.snapshot(), e: this.pendingEv });
            this.pendingEv = [];
          }
        }
        if (sim.result && sim.afterT > 1.4 && this.phase === 'battle') {
          this.phase = 'after';
          const r = sim.result;
          if (r.winner >= 0) this.score[r.winner] += KB.RULES.points[r.type] || 1;
          if (this.mode === 'host') KB.Net.send({ t: 'roundEnd', result: r, score: this.score });
          this.endRound(r);
        }
      } else {
        sim.step(dt);
      }
      this.arena.sync(sim, dt);
      this.ui.hud(this, sim);
    }

    endRound(r) {
      this.phase = 'result';
      this.over = this.score[0] >= this.winPoints || this.score[1] >= this.winPoints;
      this.reward = this.onRound ? this.onRound(this, r) || 0 : 0;
      this.ui.roundResult(this, r);
    }

    // 次のラウンドへ（ホスト/CPUが進める）
    next() {
      if (this.mode === 'guest') return;
      if (this.mode === 'host') KB.Net.send({ t: 'next' });
      this.startRound();
    }
  }
  KB.Match = Match;
})();
