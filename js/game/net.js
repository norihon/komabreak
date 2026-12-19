// =============================================================
//  PeerJS による対人戦の通信
//  ホスト（部屋を作った側）が物理計算をして、ゲストへ状態を送ります。
//  メッセージは { t: '種類', ... } の形。
// =============================================================
(function () {
  const PREFIX = 'komabreak-x-';
  const LIBS = [
    'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js',
    'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js',
  ];

  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src; s.onload = res; s.onerror = rej;
      document.head.appendChild(s);
    });
  }

  const Net = {
    peer: null, conn: null, isHost: false, code: '',
    onMsg: () => {}, onOpen: () => {}, onClose: () => {}, onStatus: () => {},

    async loadLib() {
      if (window.Peer) return true;
      for (const u of LIBS) { try { await loadScript(u); if (window.Peer) return true; } catch (e) {} }
      return false;
    },
    supported() { return typeof RTCPeerConnection !== 'undefined'; },

    makeCode() {
      const c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      let s = ''; for (let i = 0; i < 5; i++) s += c[Math.floor(Math.random() * c.length)];
      return s;
    },

    async host() {
      this.close();
      if (!(await this.loadLib())) throw new Error('通信ライブラリを読み込めませんでした');
      this.isHost = true;
      this.code = this.makeCode();
      return new Promise((res, rej) => {
        const p = this.peer = new Peer(PREFIX + this.code);
        p.on('open', () => { this.onStatus('wait'); res(this.code); });
        p.on('connection', c => {
          if (this.conn && this.conn.open) { c.close(); return; }
          this.setup(c);
        });
        p.on('error', e => {
          if (e.type === 'unavailable-id') { this.code = this.makeCode(); p.destroy(); this.host().then(res, rej); return; }
          this.onStatus('error', e.type || String(e)); rej(e);
        });
      });
    },

    async join(code) {
      this.close();
      if (!(await this.loadLib())) throw new Error('通信ライブラリを読み込めませんでした');
      this.isHost = false;
      this.code = code.trim().toUpperCase();
      return new Promise((res, rej) => {
        const p = this.peer = new Peer();
        p.on('open', () => {
          const c = p.connect(PREFIX + this.code, { reliable: true });
          this.setup(c);
          const to = setTimeout(() => { if (!c.open) { this.onStatus('error', 'timeout'); rej(new Error('timeout')); } }, 12000);
          c.on('open', () => { clearTimeout(to); res(); });
        });
        p.on('error', e => { this.onStatus('error', e.type || String(e)); rej(e); });
      });
    },

    setup(c) {
      this.conn = c;
      c.on('open', () => { this.onStatus('connected'); this.onOpen(); });
      c.on('data', d => { try { this.onMsg(typeof d === 'string' ? JSON.parse(d) : d); } catch (e) { console.warn(e); } });
      c.on('close', () => { this.onClose(); });
      c.on('error', () => { this.onClose(); });
    },

    send(obj) { if (this.conn && this.conn.open) this.conn.send(obj); },
    connected() { return !!(this.conn && this.conn.open); },
    close() {
      try { this.conn && this.conn.close(); } catch (e) {}
      try { this.peer && this.peer.destroy(); } catch (e) {}
      this.conn = null; this.peer = null;
    },
  };
  KB.Net = Net;
})();
