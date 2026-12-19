// =============================================================
//  コマブレイク - アプリ本体（画面遷移・ガレージ・タイトルデモ・通信のつなぎ）
// =============================================================
(function () {
  const $ = id => document.getElementById(id);
  const UI = KB.UI;
  const STORE = 'komabreak.v1';

  if (!window.THREE) return; // three.js が読めなかった（boot に表示済み）

  // ---------------- 保存データ（マイコマ3枠） ----------------
  const DEFAULT_SLOTS = [
    { blade: 'drag_nova', sub: 'r5-60', pin: 'basic' },
    { blade: 'orca_fang', sub: 'b3-50', pin: 'flat' },
    { blade: 'dande_veil', sub: 'y4-70', pin: 'ball' },
  ];
  const ZERO_STATS = { rounds: 0, out: 0, break: 0, spin: 0, build: 0, matches: 0, matchWins: 0, teamWins: 0 };
  const app = {
    slots: DEFAULT_SLOTS.map(b => ({ ...b })), slot: 0, level: 'normal',
    match: null, demo: null, cat: 'blade', online: null,
    coins: 0, inv: { blade: [], sub: [], pin: [] }, started: false, shopCat: 'set', shopSel: null,
    stats: { ...ZERO_STATS }, claimed: [],
  };
  function loadData(d) {
    if (!d || !Array.isArray(d.slots)) return;
    app.slots = d.slots.map((b, i) => ({ ...DEFAULT_SLOTS[i], ...b }));
    app.slot = d.slot | 0; app.level = d.level || 'normal';
    if (d.inv && d.started) {
      app.inv = { blade: [...(d.inv.blade || [])], sub: [...(d.inv.sub || [])], pin: [...(d.inv.pin || [])] };
      app.coins = Math.max(0, d.coins | 0); app.started = true; app.redeemed = Array.isArray(d.redeemed) ? d.redeemed : [];
      app.stats = { ...ZERO_STATS, ...(d.stats || {}) }; app.claimed = Array.isArray(d.claimed) ? d.claimed : [];
    }
  }
  try { loadData(JSON.parse(localStorage.getItem(STORE) || 'null')); } catch (e) {}
  const hot = window.claude && window.claude.hot;
  const data = () => ({ slots: app.slots, slot: app.slot, level: app.level, coins: app.coins, inv: app.inv, started: app.started, redeemed: app.redeemed || [], stats: app.stats, claimed: app.claimed });
  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(data())); } catch (e) {}
    showCoins();
  }
  if (hot) { try { hot.snapshot(data); } catch (e) {} }

  // ---------------- 所持パーツ・コイン ----------------
  const owns = (cat, id) => app.inv[cat].includes(id);
  const ownsBuild = b => owns('blade', b.blade) && owns('sub', b.sub) && owns('pin', b.pin);
  function giveBuild(b) {
    for (const c of ['blade', 'sub', 'pin']) if (!owns(c, b[c])) app.inv[c].push(b[c]);
  }
  function showCoins() {
    document.querySelectorAll('.coins').forEach(el => { el.textContent = app.coins.toLocaleString('ja-JP'); });
  }
  const myBuild = () => app.slots[app.slot];

  // ---------------- 解放（最初の5コマのうち need 体） ----------------
  const PUB = KB.SHOP.UNLOCK.blades;
  const pubOwned = () => PUB.filter(id => owns('blade', id)).length;
  const isUnlocked = () => pubOwned() >= KB.SHOP.UNLOCK.need;
  const isLocked = it => it.kind !== 'set' && !isUnlocked();

  // ---------------- 3D ----------------
  const arena = new KB.Arena($('c'));
  UI.arena = arena;
  $('ver').textContent = KB.VERSION;

  // ---------------- 画面遷移 ----------------
  function go(id) {
    KB.Audio.unlock();
    if (id === 'title') return toTitle();
    UI.show(id);
    if (id === 'garage') { stopDemo(); openGarage(); return; }
    if (id === 'shop') { stopDemo(); openShop(); return; }
    if (id === 'start') { stopDemo(); openStart(); return; }
    if (id === 'mission') { stopDemo(); renderMissions(); return; }
    // それ以外のメニューは背景でデモバトルを流す
    arena.hideGarage();
    if (!app.demo) startDemo();
    if (id === 'cpu') { setMine($('cpuMine')); setLevel(app.level); setCpuMode(app.cpuMode || 'single'); }
    if (id === 'online') { setMine($('onMine')); onlineReset(); }
  }
  document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => { app.from = UI.screen; go(b.dataset.go); }));
  document.querySelectorAll('[data-back]').forEach(b => b.addEventListener('click', () => {
    if (UI.screen === 'garage' && app.from && app.from !== 'title' && app.from !== 'garage') go(app.from);
    else go('title');
  }));

  function setMine(el) {
    el.textContent = KB.buildName(myBuild());
    el.style.setProperty('--c', KB.getBlade(myBuild().blade).color);
  }

  function toTitle() {
    if (app.match || app.online) endMatch();
    if (!app.started) return go('start');
    showCoins();
    updateMissionBadge();
    UI.show('title');
    UI.hideHud();
    const t = $('titleComa'); t.textContent = '';
    const b = document.createElement('b'); b.textContent = KB.buildName(myBuild());
    t.append('マイコマ：', b);
    startDemo();
  }

  // ---------------- タイトルのデモバトル ----------------
  function startDemo() {
    const builds = [KB.cpuBuild('hard'), KB.cpuBuild('normal')];
    const specs = builds.map(KB.makeSpec);
    const launches = [KB.cpuLaunch(0, specs[0], 'hard'), KB.cpuLaunch(1, specs[1], 'hard')];
    app.demo = { sim: new KB.Sim(specs, launches), specs };
    arena.setupBattle(specs, 0);
    arena.onCallout = () => {}; arena.onTimeWarp = () => {};
    UI.quiet = true;
    KB.Audio.muted = true;
    $('callouts').innerHTML = '';
  }
  function stopDemo() {
    if (!app.demo) return;
    app.demo = null;
    UI.quiet = false;
    KB.Audio.muted = false;
    arena.clearTops();
  }
  function updateDemo(dt) {
    const d = app.demo, sim = d.sim;
    let acc = (d.acc || 0) + Math.min(0.1, dt) * (sim.result ? 0.5 : 1);
    while (acc >= KB.PHYS.dt) { sim.step(KB.PHYS.dt); acc -= KB.PHYS.dt; }
    d.acc = acc;
    for (const e of sim.takeEvents()) arena.handleEvent(e, d.specs);
    arena.sync(sim, dt);
    if (sim.result && sim.afterT > 2.5) startDemo();
  }

  // ---------------- ガレージ ----------------
  function openGarage() {
    renderSlots();
    renderGarage();
  }
  function renderSlots() {
    const box = $('slots'); box.innerHTML = '';
    app.slots.forEach((_, i) => {
      const b = document.createElement('button'); b.textContent = i + 1; b.title = 'マイコマ' + (i + 1);
      b.classList.toggle('on', i === app.slot);
      b.onclick = () => { app.slot = i; save(); renderSlots(); renderGarage(); };
      box.appendChild(b);
    });
  }
  function renderGarage() {
    const b = myBuild();
    arena.showGarage(b);
    const gn = $('gName'); gn.textContent = KB.buildName(b); gn.style.setProperty('--c', KB.getBlade(b.blade).color);
    $('gStats').innerHTML = KB.displayStats(b).map(([k, v]) => `<div><span>${k}</span><span class="b"><i style="width:${v}%"></i></span><span>${v}</span></div>`).join('');
    document.querySelectorAll('#gTabs button').forEach(t => t.classList.toggle('on', t.dataset.cat === app.cat));
    const box = $('gCards'); box.innerHTML = '';
    const list = app.cat === 'blade' ? KB.BLADES : app.cat === 'sub' ? KB.SUBS : KB.PINS;
    $('gHave').textContent = '持っている ' + list.filter(p => owns(app.cat, p.id)).length + ' / ' + list.length + '（灰色のものはショップで手に入る）';
    let selected = null;
    list.forEach(p => {
      const c = document.createElement('button'); c.className = 'card';
      const on = b[app.cat] === p.id; c.classList.toggle('on', on);
      const have = owns(app.cat, p.id);
      c.classList.toggle('lock', !have);
      if (app.cat === 'blade') {
        const img = document.createElement('img'); img.src = p.emblem; img.alt = ''; c.appendChild(img);
        c.style.boxShadow = `inset 0 -3px 0 ${p.color}`;
      } else {
        const sw = document.createElement('span'); sw.className = 'sw';
        const col = app.cat === 'sub' ? p.color : KB.getBlade(b.blade).color;
        sw.style.background = col; sw.textContent = app.cat === 'sub' ? p.name : p.code;
        c.appendChild(sw);
      }
      const nm = document.createElement('b'); nm.textContent = app.cat === 'sub' ? 'サブ ' + p.name + '（' + p.colorName + '）' : p.name;
      const sm = document.createElement('small');
      sm.textContent = app.cat === 'blade' ? p.blades + '枚刃' : app.cat === 'sub' ? p.type.role + ' 高さ' + p.height : p.code;
      if (!have) sm.textContent = app.cat === 'blade' && p.limited ? '限定（ブースター等）' : '未所持（ショップ）';
      c.append(nm, sm);
      c.onclick = () => {
        if (!have) { UI.toast(p.name + ' はショップのコマ・ブースター・セットで手に入ります'); return; }
        if (b[app.cat] !== p.id) app.stats.build++;
        b[app.cat] = p.id; save(); renderGarage(); KB.Audio.play('clash1', { vol: 0.3, rate: 1.4 });
      };
      box.appendChild(c);
      if (on) selected = { c, p };
    });
    if (selected) {
      const p = selected.p;
      $('gDesc').textContent = app.cat === 'sub' ? `${p.count}枚刃・高さ${p.height}：${p.type.note}` : p.desc;
      requestAnimationFrame(() => selected.c.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
    }
  }
  document.querySelectorAll('#gTabs button').forEach(t => t.addEventListener('click', () => { app.cat = t.dataset.cat; renderGarage(); }));
  $('gDone').addEventListener('click', () => {
    if (app.from && app.from !== 'title' && app.from !== 'garage') go(app.from); else go('title');
  });

  // ---------------- CPU対戦 ----------------
  function setLevel(lv) {
    app.level = lv; save();
    document.querySelectorAll('#cpuLv button').forEach(b => b.classList.toggle('on', b.dataset.lv === lv));
  }
  document.querySelectorAll('#cpuLv button').forEach(b => b.addEventListener('click', () => setLevel(b.dataset.lv)));
  $('cpuStart').addEventListener('click', startCpu);
  // 1対1 / 3対3
  function setCpuMode(md) {
    app.cpuMode = md;
    document.querySelectorAll('#cpuMode button').forEach(b => b.classList.toggle('on', b.dataset.md === md));
    const team = md === 'team';
    $('cpuMine').hidden = team; $('cpuTeam').hidden = !team;
    $('cpuRule').textContent = team
      ? '3対3：マイコマ1→2→3の順に1体ずつ出して戦う ・ ' + KB.RULES.teamWinPoints + '点先取 ・ 勝つとコイン1.5倍'
      : '2点先取 ・ 持久 1点 ／ 場外 1点 ／ 破壊 1点 ・ 勝つとコインがもらえる';
    if (team) {
      const box = $('cpuTeam'); box.innerHTML = '';
      app.slots.forEach((b, i) => {
        const d = document.createElement('div'); d.className = 'mine small';
        d.style.setProperty('--c', KB.getBlade(b.blade).color);
        d.textContent = (i + 1) + '体目　' + KB.buildName(b);
        box.appendChild(d);
      });
    }
  }
  document.querySelectorAll('#cpuMode button').forEach(b => b.addEventListener('click', () => setCpuMode(b.dataset.md)));
  function startCpu() {
    stopDemo();
    if (app.cpuMode === 'team') {
      const mine = app.slots.map(b => ({ ...b }));
      const foes = [0, 1, 2].map(() => KB.cpuBuild(app.level));
      app.match = new KB.Match({ mode: 'cpu', arena, ui: UI, level: app.level, teams: [mine, foes], builds: [mine[0], foes[0]], names: ['あなた', 'CPU'], onRound: payReward });
      UI.toast('CPUチーム：' + foes.map(KB.buildName).join(' / '), 3500);
      app.match.startRound();
      return;
    }
    const foe = KB.cpuBuild(app.level);
    app.match = new KB.Match({ mode: 'cpu', arena, ui: UI, level: app.level, builds: [{ ...myBuild() }, foe], names: ['あなた', 'CPU'], onRound: payReward });
    UI.toast('相手：' + KB.buildName(foe));
    app.match.startRound();
  }

  function endMatch() {
    clearTimeout(UI._autoT);
    app.match = null;
    $('count').innerHTML = '';
    UI.hideHud();
    if (app.online) { KB.Net.onClose = () => {}; KB.Net.close(); app.online = null; }
  }

  // シュート操作
  // 1本指ドラッグ：シュート中は方向決め / それ以外は視点を回す
  // 2本指ピンチ・マウスホイール：拡大縮小 / ダブルタップ：視点リセット
  const canvas = $('c');
  const ptrs = new Map();
  let dragMode = null, pinchD = 0, lastTap = 0;
  const canOrbit = () => ['garage', 'none', 'result', 'launch', 'title', 'cpu', 'online', 'howto'].includes(UI.screen);
  canvas.addEventListener('pointerdown', e => {
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { canvas.setPointerCapture(e.pointerId); } catch (er) {}
    if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      pinchD = Math.hypot(a.x - b.x, a.y - b.y); dragMode = 'pinch'; return;
    }
    if (UI.screen === 'launch' && !UI.locked) { dragMode = 'aim'; UI.aimAt(arena.pickFloor(e.clientX, e.clientY)); return; }
    if (canOrbit()) dragMode = 'orbit';
    const now = performance.now();
    if (now - lastTap < 300 && dragMode === 'orbit') { arena.resetView(); updateViewBtn(); }
    lastTap = now;
  });
  canvas.addEventListener('pointermove', e => {
    const p = ptrs.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (dragMode === 'aim') UI.aimAt(arena.pickFloor(e.clientX, e.clientY));
    else if (dragMode === 'orbit') { arena.orbit(dx, dy); updateViewBtn(); }
    else if (dragMode === 'pinch' && ptrs.size >= 2) {
      const [a, b] = [...ptrs.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchD > 0) arena.zoomBy(pinchD / d);
      pinchD = d; updateViewBtn();
    }
  });
  const up = e => { ptrs.delete(e.pointerId); if (ptrs.size === 0) dragMode = null; else if (dragMode === 'pinch' && ptrs.size === 1) dragMode = null; };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => { e.preventDefault(); arena.zoomBy(e.deltaY > 0 ? 1.08 : 1 / 1.08); updateViewBtn(); }, { passive: false });
  const viewBtn = $('viewReset');
  function updateViewBtn() { viewBtn.hidden = !arena.viewChanged(); }
  viewBtn.addEventListener('click', () => { arena.resetView(); updateViewBtn(); });
  $('lTilt').addEventListener('input', e => UI.setTilt(e.target.value));
  $('lShoot').addEventListener('click', () => UI.pressShoot());

  // 結果画面
  $('rNext').addEventListener('click', () => {
    const m = app.match; if (!m) return;
    if (m.over) {
      if (m.mode === 'cpu') return startCpu();
      KB.Net.send({ t: 'rematch' }); app.online.rematchMe = true;
      $('rNext').hidden = true; $('rWait').hidden = false; $('rWait').textContent = '相手の返事を待っています…';
      checkRematch();
      return;
    }
    m.next();
  });
  $('rTitle').addEventListener('click', () => go('title'));

  // ---------------- オンライン対戦 ----------------
  function onlineReset() {
    $('onCode').textContent = ''; $('onCopy').hidden = true; $('onStatus').textContent = '';
    $('onHost').disabled = false; $('onJoin').disabled = false;
    if (!KB.Net.supported()) $('onStatus').textContent = 'この表示環境では通信（WebRTC）が使えません。GitHub Pages などで公開したURLから遊んでください。';
  }
  function netStatus(s, info) {
    const m = { wait: '相手の参加を待っています…（コードを相手に伝えてね）', connected: '接続しました！', error: '接続エラー：' + (info || '') };
    $('onStatus').textContent = m[s] || s;
  }
  $('onHost').addEventListener('click', async () => {
    if (!KB.Net.supported()) return;
    $('onHost').disabled = true; $('onJoin').disabled = true;
    $('onStatus').textContent = '部屋を作っています…';
    setupNetHandlers();
    try {
      const code = await KB.Net.host();
      $('onCode').textContent = code; $('onCopy').hidden = false;
    } catch (e) { $('onStatus').textContent = '部屋を作れませんでした：' + (e.message || e.type || e); $('onHost').disabled = false; $('onJoin').disabled = false; }
  });
  $('onCopy').addEventListener('click', () => {
    navigator.clipboard && navigator.clipboard.writeText($('onCode').textContent).then(() => UI.toast('コピーしました'), () => UI.toast('コピーできませんでした'));
  });
  $('onJoin').addEventListener('click', async () => {
    const code = $('onJoinCode').value.trim().toUpperCase();
    if (code.length !== 5) { $('onStatus').textContent = '5文字のコードを入力してください'; return; }
    if (!KB.Net.supported()) return;
    $('onHost').disabled = true; $('onJoin').disabled = true;
    $('onStatus').textContent = '接続しています…';
    setupNetHandlers();
    try { await KB.Net.join(code); }
    catch (e) { $('onStatus').textContent = '部屋に入れませんでした（コードを確認してね）'; $('onHost').disabled = false; $('onJoin').disabled = false; }
  });

  function setupNetHandlers() {
    app.online = { hello: null, rematchMe: false, rematchFoe: false };
    KB.Net.onStatus = netStatus;
    KB.Net.onOpen = () => KB.Net.send({ t: 'hello', build: myBuild(), ver: KB.VERSION });
    KB.Net.onClose = () => {
      if (!app.online) return;
      UI.toast('相手との接続が切れました', 3500);
      go('title');
    };
    KB.Net.onMsg = onNetMsg;
  }
  const cleanBuild = b => ({ blade: KB.getBlade(b && b.blade).id, sub: KB.getSub(b && b.sub).id, pin: KB.getPin(b && b.pin).id });

  function onNetMsg(m) {
    if (!m || typeof m.t !== 'string' || !app.online) return;
    if (m.t === 'hello') {
      app.online.hello = cleanBuild(m.build);
      if (KB.Net.isHost) startOnlineMatch();
      return;
    }
    if (m.t === 'start' && !KB.Net.isHost) {
      // ホストから試合開始
      const builds = m.builds.map(cleanBuild);
      stopDemo();
      app.match = new KB.Match({ mode: 'guest', arena, ui: UI, builds, names: ['あいて', 'あなた'], onRound: payReward });
      app.online.rematchMe = app.online.rematchFoe = false;
      app.match.startRound();
      return;
    }
    if (m.t === 'rematch') { app.online.rematchFoe = true; checkRematch(); return; }
    if (app.match) app.match.onNet(m);
  }
  function startOnlineMatch() {
    stopDemo();
    const builds = [{ ...myBuild() }, app.online.hello];
    app.online.rematchMe = app.online.rematchFoe = false;
    app.match = new KB.Match({ mode: 'host', arena, ui: UI, builds, names: ['あなた', 'あいて'], onRound: payReward });
    KB.Net.send({ t: 'start', builds });
    app.match.startRound();
  }
  function checkRematch() {
    const o = app.online; if (!o) return;
    if (o.rematchMe && o.rematchFoe && KB.Net.isHost) startOnlineMatch();
    else if (o.rematchFoe && !o.rematchMe) UI.toast('相手がもう一度を希望しています');
  }


  // ---------------- コイン報酬 ----------------
  // ミッション用の集計（CPU対戦のみ）
  function countStats(m, r) {
    const S = app.stats;
    if (r.winner === m.myIndex) {
      S.rounds++;
      if (r.type === 'out') S.out++;
      if (r.type === 'break') S.break++;
      if (r.type === 'spin') S.spin++;
    }
    if (m.over) {
      S.matches++;
      if (m.score[m.myIndex] >= m.winPoints) { S.matchWins++; if (m.teams) S.teamWins++; }
    }
  }
  function payReward(m, r) {
    const R = KB.SHOP.REWARDS;
    const mul = m.mode === 'cpu' ? (R.levelMul[m.level] || 1) : R.levelMul.online;
    let c = 0;
    if (r.winner === m.myIndex) c += R.round[r.type] || 0;
    if (m.over) c += (m.score[m.myIndex] >= m.winPoints ? R.matchWin : R.matchLose) * (m.teams ? 1.5 : 1);
    c = Math.round(c * mul);
    if (m.mode === 'cpu') countStats(m, r);
    if (c > 0) app.coins += c;
    save();
    return c;
  }

  // ---------------- 最初のコマ選び ----------------
  function openStart() {
    const box = $('stCards'); box.innerHTML = '';
    if (app.startPick == null) app.startPick = 0;
    KB.SHOP.STARTERS.forEach((st, i) => {
      const bl = KB.getBlade(st.blade);
      const c = document.createElement('button'); c.className = 'card wide';
      c.classList.toggle('on', i === app.startPick);
      const img = document.createElement('img'); img.src = bl.emblem; img.alt = '';
      const nm = document.createElement('b'); nm.textContent = st.name;
      const bn = document.createElement('span'); bn.className = 'bn'; bn.textContent = KB.buildName(st);
      const sm = document.createElement('small'); sm.textContent = st.note;
      c.style.boxShadow = `inset 0 -3px 0 ${bl.color}`;
      c.append(img, nm, bn, sm);
      c.onclick = () => { app.startPick = i; openStart(); KB.Audio.play('clash1', { vol: 0.3, rate: 1.4 }); };
      box.appendChild(c);
    });
    arena.showGarage(KB.SHOP.STARTERS[app.startPick]);
  }
  $('stOk').addEventListener('click', () => {
    const st = KB.SHOP.STARTERS[app.startPick || 0];
    const b = { blade: st.blade, sub: st.sub, pin: st.pin };
    app.inv = { blade: [], sub: [], pin: [] };
    giveBuild(b);
    app.slots = [0, 1, 2].map(() => ({ ...b }));
    app.slot = 0; app.coins = KB.SHOP.startCoins; app.started = true;
    save();
    UI.toast(KB.buildName(b) + ' を手に入れた！');
    toTitle();
  });

  // ---------------- ショップ ----------------
  function shopItems() {
    const S = KB.SHOP, cat = app.shopCat;
    if (cat === 'booster') {
      return S.BOOSTERS.map(B => ({ kind: 'booster', id: B.id, name: B.name, price: B.price, owned: false,
        blades: B.blades, previews: B.blades.map(id => ({ blade: id, sub: myBuild().sub, pin: myBuild().pin })) }));
    }
    if (cat === 'trio') {
      return S.TRIOS.map(T => ({ kind: 'trio', id: T.id, name: T.name, price: T.price, owned: T.builds.every(ownsBuild),
        blades: T.builds.map(b => b.blade), previews: T.builds }));
    }
    if (cat === 'single') {
      return S.SINGLES.map(s => ({ kind: 'single', id: 'single_' + s.blade, blade: s.blade, name: KB.getBlade(s.blade).name + '（単品）',
        price: s.price, owned: owns('blade', s.blade), blades: [s.blade], build: { blade: s.blade, sub: myBuild().sub, pin: myBuild().pin } }));
    }
    if (cat === 'parts') {
      // コマセットに入っていないサブブレードとピンを単品で
      const inSet = c => new Set(S.SETS.map(x => x[c]));
      const subs = KB.SUBS.filter(p => !inSet('sub').has(p.id)), pins = KB.PINS.filter(p => !inSet('pin').has(p.id));
      return [...subs.map(p => ({ kind: 'sub', id: p.id, p, name: 'サブ ' + p.name + '（' + p.colorName + '）', price: S.PART_PRICE.sub })),
              ...pins.map(p => ({ kind: 'pin', id: p.id, p, name: p.name, price: S.PART_PRICE.pin }))]
        .map(it => ({ ...it, owned: owns(it.kind, it.id), build: { ...myBuild(), [it.kind]: it.id } }));
    }
    return S.SETS.map(st => ({ kind: 'set', id: st.id, st, name: st.name, price: st.price, owned: ownsBuild(st), build: { blade: st.blade, sub: st.sub, pin: st.pin } }));
  }
  let previewTimer = null, previewIdx = 0;
  function setPreview(builds) {
    clearInterval(previewTimer); previewIdx = 0;
    arena.showGarage(builds[0]);
    if (builds.length > 1) previewTimer = setInterval(() => {
      if (UI.screen !== 'shop') return clearInterval(previewTimer);
      previewIdx = (previewIdx + 1) % builds.length; arena.showGarage(builds[previewIdx]);
      $('shName').textContent = KB.buildName(builds[previewIdx]);
    }, 2200);
  }
  // 解放の進み具合（最初の5コマのチェックリスト）
  function renderUnlock() {
    const bn = $('shUnlock'), n = pubOwned(), need = KB.SHOP.UNLOCK.need;
    bn.hidden = isUnlocked();
    if (bn.hidden) return;
    bn.innerHTML = '';
    const p = document.createElement('p');
    p.textContent = 'ほかの商品は、最初の5コマのうち' + need + '体を手に入れると買えるようになります（いま ' + n + ' / ' + need + '）';
    const chips = document.createElement('div'); chips.className = 'chips';
    PUB.forEach(id => {
      const sp = document.createElement('span'); sp.className = 'chip' + (owns('blade', id) ? ' got' : '');
      sp.textContent = KB.getBlade(id).name; chips.appendChild(sp);
    });
    bn.append(p, chips);
  }
  function openShop(keepPreview) {
    showCoins();
    // 解放前は「コマ」以外の項目（タブ）を表示しない
    if (!isUnlocked()) app.shopCat = 'set';
    $('shTabs').hidden = !isUnlocked();
    document.querySelectorAll('#shTabs button').forEach(t => t.classList.toggle('on', t.dataset.cat === app.shopCat));
    renderUnlock();
    const items = shopItems();
    if (!items.find(it => it.id === app.shopSel)) app.shopSel = (items.find(it => !it.owned && !isLocked(it)) || items[0]).id;
    const box = $('shCards'); box.innerHTML = '';
    let sel = null;
    items.forEach(it => {
      const lk = isLocked(it);
      const c = document.createElement('button'); c.className = 'card' + (it.blades ? ' wide' : '');
      c.classList.toggle('on', it.id === app.shopSel);
      c.classList.toggle('owned', it.owned);
      c.classList.toggle('lock', lk);
      const ems = document.createElement('div'); ems.className = 'ems';
      if (it.kind === 'sub' || it.kind === 'pin') {
        const sw = document.createElement('span'); sw.className = 'sw';
        sw.style.background = it.kind === 'sub' ? it.p.color : KB.getBlade(myBuild().blade).color;
        sw.textContent = it.kind === 'sub' ? it.p.name : it.p.code;
        ems.appendChild(sw);
      } else for (const id of it.blades || [it.st.blade]) {
        const bl = KB.getBlade(id);
        const img = document.createElement('img'); img.src = bl.emblem; img.alt = ''; ems.appendChild(img);
        if (!it.blades) c.style.boxShadow = `inset 0 -3px 0 ${bl.color}`;
      }
      c.appendChild(ems);
      const nm = document.createElement('b'); nm.textContent = it.name;
      const pr = document.createElement('small'); pr.className = 'price';
      pr.textContent = it.owned ? '所持済み' : lk ? '🔒 あと' + (KB.SHOP.UNLOCK.need - pubOwned()) + '体で解放' : it.price.toLocaleString('ja-JP') + ' コイン';
      c.append(nm, pr);
      c.onclick = () => { app.shopSel = it.id; openShop(); };
      box.appendChild(c);
      if (it.id === app.shopSel) sel = { it, c };
    });
    if (!sel) return;
    const it = sel.it, lk = isLocked(it);
    if (!keepPreview) {
      if (it.previews) { setPreview(it.previews); $('shName').textContent = it.kind === 'booster' ? '？？？' : KB.buildName(it.previews[0]); }
      else { setPreview([it.build]); $('shName').textContent = it.name; }
    }
    let desc;
    if (lk) desc = 'まだ買えません。最初の5コマのうち' + KB.SHOP.UNLOCK.need + '体を手に入れると、ほかのコマ・ブースター・セット・パーツが買えるようになります。';
    else if (it.kind === 'set') desc = 'メインブレード・サブブレード・ピンの3つがそろったコマ。買うと今のマイコマにセットされる。';
    else if (it.kind === 'booster') desc = '限定ブレード「' + it.blades.map(id => KB.getBlade(id).name).join('」「') + '」のどれかが入ったコマが1つ出る（サブブレードとピンもランダム）。全部持っているパーツだけだった場合は ' + KB.SHOP.dupRefund + ' コイン返ってくる。';
    else if (it.kind === 'trio') desc = '限定ブレードのコマ：' + it.previews.map(b => KB.buildName(b)).join('、') + '。';
    else if (it.kind === 'single') desc = KB.getBlade(it.blade).desc + '　※ガレージでサブブレードとピンを組み合わせて使える';
    else if (it.kind === 'sub') desc = `${it.p.count}枚刃・高さ${it.p.height}：${it.p.type.note}（${it.p.type.role}）　※プレビューは今のマイコマに付けた姿`;
    else desc = it.p.desc + '　※プレビューは今のマイコマに付けた姿';
    $('shDesc').textContent = desc;
    const buy = $('shBuy');
    buy.disabled = lk || it.owned || app.coins < it.price;
    buy.textContent = lk ? '🔒 まだ買えない' : it.owned ? '所持済み' : app.coins < it.price ? 'コインが足りない（' + it.price.toLocaleString('ja-JP') + '）' : it.price.toLocaleString('ja-JP') + ' コインで買う';
    requestAnimationFrame(() => sel.c.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
  }
  document.querySelectorAll('#shTabs button').forEach(t => t.addEventListener('click', () => { app.shopCat = t.dataset.cat; app.shopSel = null; openShop(); }));
  const pick = a => a[Math.floor(Math.random() * a.length)];
  // プレゼントコード
  $('shCodeBtn').addEventListener('click', () => { $('codeBox').hidden = !$('codeBox').hidden; $('codeIn').value = ''; $('codeMsg').textContent = ''; if (!$('codeBox').hidden) $('codeIn').focus(); });
  $('codeForm').addEventListener('submit', e => {
    e.preventDefault();
    const code = $('codeIn').value.trim().toUpperCase();
    const gift = KB.SHOP.CODES[code];
    app.redeemed = app.redeemed || [];
    if (!gift) { $('codeMsg').textContent = 'コードがちがうみたい'; return; }
    if (app.redeemed.includes(code)) { $('codeMsg').textContent = 'このコードはもう使ったよ'; return; }
    app.redeemed.push(code); app.coins += gift; save();
    $('codeMsg').textContent = gift.toLocaleString('ja-JP') + ' コインを受け取った！';
    UI.flash(); KB.Audio.play('slash', { vol: 0.6, rate: 1.4 });
    openShop(true);
  });
  $('shBuy').addEventListener('click', () => {
    const it = shopItems().find(x => x.id === app.shopSel);
    if (!it || it.owned || isLocked(it) || app.coins < it.price) return;
    app.coins -= it.price;
    if (it.kind === 'set') {
      giveBuild(it.build);
      app.slots[app.slot] = { ...it.build };
      UI.toast(it.name + ' を買った！ マイコマ' + (app.slot + 1) + 'にセットしました');
      save(); openShop();
    } else if (it.kind === 'booster') {
      const b = { blade: pick(it.blades), sub: pick(KB.SUBS).id, pin: pick(KB.PINS).id };
      const dup = ownsBuild(b);
      giveBuild(b);
      if (dup) app.coins += KB.SHOP.dupRefund;
      save(); openShop(true);
      clearInterval(previewTimer);
      arena.showGarage(b);
      $('shName').textContent = 'GET! ' + KB.buildName(b);
      UI.toast(dup ? 'もう持っていたので ' + KB.SHOP.dupRefund + ' コイン返ってきた' : KB.buildName(b) + ' を手に入れた！ ガレージで使えます', 3500);
      UI.flash();
    } else if (it.kind === 'trio') {
      it.previews.forEach(giveBuild);
      UI.toast(it.name + 'を手に入れた！ ガレージで組めます', 3500);
      save(); openShop();
    } else if (it.kind === 'single') {
      app.inv.blade.push(it.blade);
      UI.toast(it.name + ' を買った！ ガレージでサブブレードとピンを組み合わせてね', 3500);
      save(); openShop();
    } else {
      app.inv[it.kind].push(it.id);
      UI.toast(it.name + ' を買った！ ガレージで付けかえられます');
      save(); openShop();
    }
    KB.Audio.play('slash', { vol: 0.5, rate: 1.3 });
  });

  // ---------------- 初心者ミッション ----------------
  const missionReady = () => KB.SHOP.MISSIONS.filter(m => !app.claimed.includes(m.id) && (app.stats[m.stat] || 0) >= m.need).length;
  function updateMissionBadge() {
    const n = missionReady();
    $('missSub').textContent = n > 0 ? 'ごほうびを受け取れます（' + n + '件）' : 'クリアするとコインがもらえる';
  }
  function claimMission(m, set) {
    if (app.claimed.includes(m.id)) return;
    app.claimed.push(m.id); app.coins += m.reward;
    let msg = m.name + ' クリア！ ＋' + m.reward + ' コイン';
    if (set) { giveBuild({ blade: set.blade, sub: set.sub, pin: set.pin }); msg += '　' + set.name + ' を手に入れた！'; }
    save(); UI.flash(); KB.Audio.play('slash', { vol: 0.5, rate: 1.3 });
    UI.toast(msg, 3500);
    renderMissions(); updateMissionBadge();
  }
  function renderMissions() {
    showCoins();
    const box = $('mList'); box.innerHTML = '';
    KB.SHOP.MISSIONS.forEach(m => {
      const have = Math.min(app.stats[m.stat] || 0, m.need);
      const got = app.claimed.includes(m.id), done = have >= m.need;
      const row = document.createElement('div');
      row.className = 'mission' + (got ? ' got' : done ? ' ready' : '');
      const nm = document.createElement('b'); nm.textContent = m.name;
      const ds = document.createElement('small'); ds.textContent = m.desc;
      const pg = document.createElement('div'); pg.className = 'mprog';
      const pi = document.createElement('i'); pi.style.width = (have / m.need * 100) + '%'; pg.appendChild(pi);
      const pt = document.createElement('span'); pt.className = 'mtxt'; pt.textContent = have + ' / ' + m.need;
      row.append(nm, ds, pg, pt);
      const act = document.createElement('div'); act.className = 'macts';
      const claimBtn = (label, set) => {
        const bt = document.createElement('button'); bt.className = 'ok'; bt.textContent = label;
        bt.onclick = () => claimMission(m, set); return bt;
      };
      if (got) act.textContent = 'クリア済み';
      else if (!done) act.textContent = '＋' + m.reward + ' コイン';
      else if (m.choose) {
        const opts = m.choose.map(id => KB.SHOP.SETS.find(s => s.id === id)).filter(st => st && !ownsBuild(st));
        const lab = document.createElement('small'); lab.textContent = 'ごほうび：＋' + m.reward + ' コインと、コマを1つ選べる';
        act.appendChild(lab);
        if (!opts.length) act.appendChild(claimBtn('コイン ＋' + m.reward + ' を受け取る', null));
        opts.forEach(st => act.appendChild(claimBtn(st.name + 'をもらう', st)));
      } else act.appendChild(claimBtn('コイン ＋' + m.reward + ' を受け取る', null));
      row.appendChild(act);
      box.appendChild(row);
    });
  }

  // ---------------- メインループ ----------------
  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (app.demo) updateDemo(dt);
    if (app.match) app.match.update(dt);
    UI.tick(dt);
    arena.render(dt);
    if (viewBtn.dataset.m !== arena.mode) { viewBtn.dataset.m = arena.mode; updateViewBtn(); }
    requestAnimationFrame(loop);
  }

  // 開始
  window.addEventListener('pointerdown', () => KB.Audio.unlock(), { once: true });
  const start = d => {
    loadData(d);
    toTitle();
    $('boot').classList.add('hide');
    requestAnimationFrame(loop);
  };
  hot && hot.ready ? hot.ready(start) : start(hot && hot.data);
  KB.app = app; // デバッグ用
})();
