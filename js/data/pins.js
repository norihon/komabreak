// =============================================================
//  ピン定義（本家のビットに相当）
//  behavior の名前は sim.js の PIN_BEHAVIORS と対応しています。
//  新しい動きを足すときは PIN_BEHAVIORS に関数を1つ追加してください。
//
//  mu         : 床をつかむ力（大きいほど速く動く）
//  drain      : 回転の消耗倍率（大きいほど早く止まる）
//  center     : 中央に戻ろうとする力
//  tiltResist : 体勢の崩れにくさ
//  tiltGain   : 傾きやすさ（自然に傾いていく速さ）
//  speedCap   : 最高速度
//  grip       : 攻撃時の押し出す力の倍率
//  shape      : 見た目 'flat' 'gear' 'needle' 'ball' 'round' 'hex'
//  h          : 高さの倍率（L=低い 0.72 / H=高い 1.3）。低いほど安定して相手のサブブレードを狙いやすい
// =============================================================
KB.PINS = [
  { id: 'flat',   name: 'フラット',   code: 'F',  shape: 'flat',   behavior: 'flat',
    mu: 1.35, drain: 1.12, center: 0.15, tiltResist: 0.95, tiltGain: 0.85, grip: 1.15, speedCap: 9.5,
    desc: '平らな先端で床をつかみ、速く動き回る。持久力は低い。' },
  { id: 'attack', name: 'アタック',   code: 'AT', shape: 'gear',   behavior: 'attack',
    mu: 1.15, drain: 1.2, center: 0.2, tiltResist: 0.9, tiltGain: 0.9, grip: 0.9, speedCap: 9.0,
    desc: '相手の周りを旋回し、隙を見ていきなり突撃する。' },
  { id: 'needle', name: 'ニードル',   code: 'N',  shape: 'needle', behavior: 'needle',
    mu: 0.12, drain: 0.66, center: 1.4, tiltResist: 0.45, tiltGain: 1.6, grip: 0.85, speedCap: 4.5,
    desc: 'とがった先端で持久力に優れ、中央に行きやすい。ただし傾きやすい。' },
  { id: 'ball',   name: 'ボール',     code: 'B',  shape: 'ball',   behavior: 'ball',
    mu: 0.35, drain: 0.76, center: 0.8, tiltResist: 1.0, tiltGain: 0.8, grip: 0.9, speedCap: 6,
    desc: '丸い先端でなめらかに回り、持久力に優れる。' },
  { id: 'basic',  name: 'ベーシック', code: 'BS', shape: 'round',  behavior: 'basic',
    mu: 0.9, drain: 0.88, center: 0.8, tiltResist: 1.0, tiltGain: 1.0, grip: 1.15, speedCap: 8,
    desc: '序盤は速く攻め、中盤で勢いが落ち、終盤は真ん中で粘る平均型。' },
  { id: 'hexa',   name: 'ヘキサ',     code: 'HX', shape: 'hex',    behavior: 'hexa',
    mu: 0.75, drain: 1.05, center: 0.7, tiltResist: 2.0, tiltGain: 0.6, grip: 1.1, speedCap: 7.5,
    desc: '六角形の先端で体勢を崩しにくい。そのぶん持久力の消耗が少し激しい。' },
];

// L（低い）/ H（高い）バリエーション：元のピンをコピーして高さだけ変える
(function () {
  const base = id => KB.PINS.find(p => p.id === id);
  const variant = (id, kind) => {
    const b = base(id), low = kind === 'L';
    return { ...b, id: kind.toLowerCase() + '_' + id, name: kind + b.name, code: kind + b.code, h: low ? 0.72 : 1.3,
      tiltResist: b.tiltResist * (low ? 1.2 : 0.85),
      desc: (low ? '背が低い' : '背が高い') + b.name + '。' + (low ? '安定しやすく、低い位置から相手のサブブレードを狙える。' : '高い位置から攻撃して相手の体勢を崩しやすいが、少し不安定。') };
  };
  KB.PINS.push(variant('flat', 'L'), variant('flat', 'H'), variant('attack', 'L'), variant('needle', 'L'), variant('needle', 'H'));
  KB.PINS.push({ id: 'sharp_attack', name: 'シャープアタック', code: 'SAT', shape: 'sgear', behavior: 'attack',
    mu: 1.0, drain: 1.12, center: 0.3, tiltResist: 1.0, tiltGain: 0.9, grip: 0.95, speedCap: 9.0,
    desc: '先端のとがったアタック。攻撃しながら持久力にも優れる。' });
  KB.PINS.push({ id: 'level', name: 'レベル', code: 'LV', shape: 'level', behavior: 'level',
    mu: 0.9, drain: 0.92, center: 1.0, tiltResist: 1.0, tiltGain: 1.0, grip: 1.1, speedCap: 9.0,
    desc: 'シュート角度で動きが変わる。25°以上→フラット、10〜24°→アサシン、10°未満→ニードルの動き。' });
  KB.PINS.push({ id: 'rush', name: 'ラッシュ', code: 'RS', shape: 'flat', behavior: 'flat',
    mu: 1.5, drain: 1.15, center: 0.15, tiltResist: 0.9, tiltGain: 0.9, grip: 1.25, speedCap: 10.5, h: 0.9,
    desc: '幅広の平たい先端で床を強くつかみ、フラット以上の勢いで突っ込む。持久力は低め。' });
  KB.PINS.push({ id: 'defense', name: 'ディフェンス', code: 'DF', shape: 'ball', behavior: 'ball',
    mu: 0.25, drain: 0.8, center: 1.0, tiltResist: 1.8, tiltGain: 0.6, grip: 0.95, speedCap: 5.5,
    desc: '大きな丸い先端で体勢をくずしにくい。真ん中でどっしり受け止める。' });
  KB.PINS.push({ id: 'glide', name: 'グライド', code: 'GL', shape: 'round', behavior: 'glide',
    mu: 0.6, drain: 0.78, center: 0.6, tiltResist: 1.1, tiltGain: 0.9, grip: 1.0, speedCap: 7.5,
    desc: 'すべるように大きな円をえがいて回る。攻撃と持久のバランス型。' });
  KB.PINS.push({ id: 'assassin', name: 'アサシン', code: 'AS', shape: 'assassin', behavior: 'assassin',
    mu: 0.5, drain: 1.0, center: 1.2, tiltResist: 1.0, tiltGain: 1.0, grip: 1.1, speedCap: 9.5,
    desc: '序盤は真ん中で静かに耐え、終盤になるといきなり攻撃的になる暗殺者。' });
})();
