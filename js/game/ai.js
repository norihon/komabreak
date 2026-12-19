// =============================================================
//  CPU：コマの選び方とシュートの仕方
// =============================================================
(function () {
  const rnd = (a, b) => a + Math.random() * (b - a);

  KB.CPU_LEVELS = {
    easy:   { name: 'よわい', power: [0.45, 0.75], aimErr: 0.9 },
    normal: { name: 'ふつう', power: [0.7, 0.95], aimErr: 0.5 },
    hard:   { name: 'つよい', power: [0.88, 1.0], aimErr: 0.25 },
  };

  // 強めの組み合わせ（つよい用）
  const HARD_BUILDS = [
    { blade: 'orca_fang', sub: 'r3-40', pin: 'flat' },
    { blade: 'horn_riser', sub: 'g1-40', pin: 'attack' },
    { blade: 'dande_veil', sub: 'r5-60', pin: 'ball' },
    { blade: 'tusk_fortress', sub: 'g6-50', pin: 'hexa' },
    { blade: 'drag_nova', sub: 'b3-50', pin: 'basic' },
    { blade: 'tusk_fortress', sub: 'b4-60', pin: 'needle' },
  ];

  // CPUのコマ：ショップのコマ・限定コマ・最初のコマ・完全ランダムを混ぜていろんな種類が出る
  const pick = a => a[Math.floor(Math.random() * a.length)];
  KB.cpuBuild = function (level) {
    const S = KB.SHOP || {};
    const named = [...(S.SETS || []), ...(S.STARTERS || []), ...(S.TRIOS || []).flatMap(t => t.builds)];
    const limited = KB.BLADES.filter(b => b.limited).map(b => b.id);
    const r = Math.random();
    let b;
    if (level === 'hard') b = r < 0.4 ? pick(HARD_BUILDS) : r < 0.75 ? pick((S.TRIOS || []).flatMap(t => t.builds)) : { ...KB.randomBuild(), blade: pick(limited) };
    else if (level === 'easy') b = r < 0.6 ? pick(S.STARTERS || HARD_BUILDS) : KB.randomBuild();
    else b = r < 0.45 ? pick(named) : r < 0.65 ? { ...KB.randomBuild(), blade: pick(limited) } : KB.randomBuild();
    return { blade: b.blade, sub: b.sub, pin: b.pin };
  };

  // i: 自分の番号, spec: 自分の性能
  KB.cpuLaunch = function (i, spec, level) {
    const L = KB.CPU_LEVELS[level] || KB.CPU_LEVELS.normal;
    const base = i === 0 ? 0 : Math.PI;
    const b = spec.pin.behavior;
    const aggressive = b === 'flat' || b === 'attack';
    // 攻撃型は少し内側（相手の方）へ向けて、大きく傾けて撃つ
    const inward = i === 0 ? -1 : 1; // 中央へ向かう向きの符号
    let dir = base + (aggressive ? inward * rnd(0.2, 0.6) : rnd(-0.2, 0.2)) + rnd(-L.aimErr, L.aimErr) * 0.4;
    let tilt;
    if (aggressive) tilt = rnd(18, 34) * (Math.random() < 0.5 ? -1 : 1);
    else if (b === 'basic' || b === 'hexa') tilt = rnd(6, 22) * (Math.random() < 0.5 ? -1 : 1);
    else tilt = rnd(-6, 6);
    return { dir, tilt, power: rnd(L.power[0], L.power[1]) };
  };
})();
