// =============================================================
//  効果音
//  assets/se の mp3 を WebAudio で鳴らします（重ねがけ・ピッチ変化OK）。
//  ファイルを増やすときは FILES に名前とパスを追加してください。
// =============================================================
(function () {
  const FILES = {
    slash: 'assets/se/slash.mp3',    // 剣で斬る
    clash1: 'assets/se/clash1.mp3',  // 剣で打ち合う1
    clash4: 'assets/se/clash4.mp3',  // 剣で打ち合う4
    punch1: 'assets/se/punch1.mp3',  // ロボットを殴る1
    punch3: 'assets/se/punch3.mp3',  // ロボットを殴る3
  };

  const A = {
    ctx: null, buffers: {}, html: {}, master: null, muted: false, volume: 0.8, last: {},
    init() {
      if (this.ctx) return;
      try {
        const C = window.AudioContext || window.webkitAudioContext;
        this.ctx = new C();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.volume;
        this.master.connect(this.ctx.destination);
      } catch (e) { this.ctx = null; }
      for (const [k, url] of Object.entries(FILES)) {
        fetch(url).then(r => r.arrayBuffer()).then(b => new Promise((res, rej) => this.ctx.decodeAudioData(b, res, rej)))
          .then(buf => { this.buffers[k] = buf; })
          .catch(() => { const a = new Audio(url); a.preload = 'auto'; this.html[k] = a; }); // file:// などのとき
      }
    },
    // 最初のタップで呼ぶ（スマホの自動再生制限対策）
    unlock() {
      this.init();
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    },
    setVolume(v) { this.volume = v; if (this.master) this.master.gain.value = v; },
    play(name, { vol = 1, rate = 1 } = {}) {
      if (this.muted) return;
      const now = performance.now();
      if (this.last[name] && now - this.last[name] < 35) return; // 同じ音の鳴らしすぎ防止
      this.last[name] = now;
      const buf = this.buffers[name];
      if (buf && this.ctx) {
        const s = this.ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate;
        const g = this.ctx.createGain(); g.gain.value = vol;
        s.connect(g); g.connect(this.master); s.start();
      } else if (this.html[name]) {
        try { const a = this.html[name].cloneNode(); a.volume = Math.min(1, vol * this.volume); a.playbackRate = rate; a.play().catch(() => {}); } catch (e) {}
      }
    },
    // シンセ音（カウントダウン・発射）
    beep(freq = 880, dur = 0.12, vol = 0.25, type = 'square') {
      if (this.muted || !this.ctx) return;
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(vol, this.ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + dur);
      o.connect(g); g.connect(this.master); o.start(); o.stop(this.ctx.currentTime + dur);
    },
    whoosh() {
      if (this.muted || !this.ctx) return;
      const c = this.ctx, len = c.sampleRate * 0.5;
      const buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
      const s = c.createBufferSource(); s.buffer = buf;
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2;
      f.frequency.setValueAtTime(600, c.currentTime); f.frequency.exponentialRampToValueAtTime(3500, c.currentTime + 0.35);
      const g = c.createGain(); g.gain.value = 0.5;
      s.connect(f); f.connect(g); g.connect(this.master); s.start();
    },
  };
  KB.Audio = A;
})();
