// =============================================================
//  パーツの組み合わせ → コマの性能（spec）を作る
// =============================================================
(function () {
  const byId = (list, id) => list.find(p => p.id === id) || list[0];
  KB.getBlade = id => byId(KB.BLADES, id);
  KB.getSub = id => byId(KB.SUBS, id);
  KB.getPin = id => byId(KB.PINS, id);

  // 寸法（ゲーム単位）
  KB.DIM = {
    pinH: 0.34,
    subScale: 0.0055,   // サブブレードの高さ 40〜80 → 0.22〜0.44
  };

  KB.buildName = function (b) {
    const bl = KB.getBlade(b.blade), s = KB.getSub(b.sub), p = KB.getPin(b.pin);
    return bl.name + ' ' + s.name + p.code;
  };

  KB.randomBuild = function () {
    const r = a => a[Math.floor(Math.random() * a.length)];
    return { blade: r(KB.BLADES).id, sub: r(KB.SUBS).id, pin: r(KB.PINS).id };
  };

  // spec: シミュレーションと3Dモデルの両方が使う性能・寸法
  KB.makeSpec = function (build) {
    const bl = KB.getBlade(build.blade), sub = KB.getSub(build.sub), pin = KB.getPin(build.pin);
    const B = bl.stats, S = sub.type;
    const pinH = KB.DIM.pinH * (pin.h || 1), subH = sub.height * KB.DIM.subScale, bladeT = bl.thickness;
    const spec = {
      build: { blade: bl.id, sub: sub.id, pin: pin.id },
      name: KB.buildName(build),
      blade: bl, sub, pin,
      color: bl.color,
      r: bl.radius,
      pinH, subH, bladeT,
      bladeBottom: pinH + subH,
      bladeCY: pinH + subH + bladeT / 2,
      totalH: pinH + subH + bladeT,
      mass: 1.0 + B.weight * 0.11 + S.weight * 0.04 + (sub.height - 40) * 0.002,
      knock: (B.atk * 0.68 + S.knock * 0.32) / 10,
      destroy: (B.destroy * 0.75 + S.atk * 0.25) / 10,
      def: (B.def * 0.8 + S.dur * 0.2) / 10,
      deflect: (B.deflect * 0.6 + S.deflect * 0.4) / 10,
      sta: (B.sta * 0.55 + S.sta * 0.45) / 10,
      dur: 0.6 + S.dur / 10 * 0.8 + B.weight * 0.02,
      upper: B.upper / 10,
      variance: (B.variance * 0.6 + S.variance * 0.4) / 10,
      ability: bl.ability || null,
      // 高いサブブレードは重心が高く少し不安定
      tiltResist: pin.tiltResist * (1.15 - (sub.height - 40) * 0.006) * (0.85 + B.weight * 0.03),
    };
    return spec;
  };

  // ガレージ表示用の 0〜100 の数値
  KB.displayStats = function (build) {
    const s = KB.makeSpec(build), p = s.pin;
    const c = v => Math.max(4, Math.min(100, Math.round(v)));
    return [
      ['攻撃', c(s.knock * 100)],
      ['破壊', c(s.destroy * 100)],
      ['防御', c((s.def * 0.6 + s.deflect * 0.4) * 100)],
      ['持久', c((s.sta * 0.5 + (1.4 - p.drain) * 0.6) * 100)],
      ['重さ', c((s.mass - 1.2) / 1.3 * 100)],
      ['機動', c(p.speedCap / 10.5 * 100)],
      ['安定', c(s.tiltResist / 2.1 * 100)],
      ['高さ', c((s.sub.height - 30) / 50 * 100)],
    ];
  };
})();
