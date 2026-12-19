// =============================================================
//  メインブレード定義
//  新しいブレードはこの配列に1つ追加するだけで、ガレージ・CPU・対戦に反映されます。
//
//  profile  : 刃の形   'upper'(アッパー) 'sharp'(とがり) 'round'(丸み) 'flame'(炎型) 'heavy'(重厚)
//  blades   : 刃の枚数
//  radius   : 外径（ゲーム単位）  thickness : 厚み
//  stats    : 0〜10 の目安値
//     weight 重さ / atk ぶっ飛ばし / destroy 破壊 / def 防御 / sta 持久
//     deflect いなし(受け流し) / upper 打ち上げ / variance 当たりのムラ(刃が少ないほど大)
//  ability  : 特殊能力（sim.js の BLADE_ABILITIES と対応）'poison' 'thorns' 'clones' 'slow' 'grow' 'critHeal' 'explode' 'regen' 'rampage' 'dodge' 'pierce'
//  metal    : 刃の金属色（省略時は銀）   shapeN : 見た目の凹凸の数（blades と別にしたいとき）
//  limited  : true なら通常のショップでは売らない限定パーツ
// =============================================================
KB.BLADES = [
  {
    id: 'horn_riser',
    name: 'ホーンライザー',
    color: '#27e05a',
    emblem: 'assets/emblems/green.webp',
    blades: 2, profile: 'upper', radius: 0.92, thickness: 0.24,
    stats: { weight: 5, atk: 8, destroy: 5, def: 3, sta: 3, deflect: 1, upper: 10, variance: 8 },
    desc: '2枚のアッパー刃で敵を下からすくい上げ、空高くぶっ飛ばす。',
  },
  {
    id: 'orca_fang',
    name: 'オルカファング',
    color: '#1f7bff',
    emblem: 'assets/emblems/blue.webp',
    blades: 3, profile: 'sharp', radius: 0.90, thickness: 0.25,
    stats: { weight: 6, atk: 9, destroy: 9, def: 3, sta: 3, deflect: 1, upper: 2, variance: 6 },
    desc: 'とがった3枚刃で攻撃しまくる。ぶっ飛ばしも破壊も高い攻撃型。',
  },
  {
    id: 'dande_veil',
    name: 'ダンデヴェール',
    color: '#ffd21a',
    emblem: 'assets/emblems/yellow.webp',
    blades: 4, profile: 'round', radius: 0.88, thickness: 0.24,
    stats: { weight: 6, atk: 3, destroy: 2, def: 6, sta: 9, deflect: 9, upper: 0, variance: 2 },
    desc: '丸みを帯びた4枚刃で攻撃をいなしながら、最後まで回り続ける持久型。',
  },
  {
    id: 'drag_nova',
    name: 'ドラグノヴァ',
    color: '#ff2a2a',
    emblem: 'assets/emblems/red.webp',
    blades: 5, profile: 'flame', radius: 0.90, thickness: 0.26,
    stats: { weight: 6, atk: 6, destroy: 6, def: 6, sta: 6, deflect: 5, upper: 3, variance: 4 },
    desc: '5枚刃の平均的スペック。どんな相手・状況にも対応できるオールラウンダー。',
  },
  {
    id: 'tusk_fortress',
    name: 'タスクフォートレス',
    color: '#3a3d48',
    emblem: 'assets/emblems/black.webp',
    blades: 6, profile: 'heavy', radius: 0.91, thickness: 0.36,
    stats: { weight: 10, atk: 5, destroy: 4, def: 10, sta: 6, deflect: 4, upper: 0, variance: 2 },
    desc: '分厚く重い6枚刃。圧倒的な重さで攻撃を受け止める防御型。',
  },

  // ---------------- 限定ブレード（ブースター・3コマセット） ----------------
  {
    id: 'venom_scorpio',
    name: 'ヴェノムスコーピオ',
    color: '#a43cff',
    emblem: 'assets/emblems/purple_scorpion.webp',
    blades: 3, profile: 'hook', radius: 0.9, thickness: 0.26, ability: 'poison', limited: true,
    stats: { weight: 5, atk: 6, destroy: 6, def: 4, sta: 5, deflect: 3, upper: 1, variance: 5 },
    desc: 'サソリの尾のような3枚刃。ぶつかった相手に毒を与え、回転をじわじわ奪う。',
  },
  {
    id: 'cactus_bastion',
    name: 'カクタスバスティオン',
    color: '#27c24a',
    emblem: 'assets/emblems/green_cactus.webp',
    blades: 8, profile: 'spike', radius: 0.88, thickness: 0.3, ability: 'thorns', limited: true,
    stats: { weight: 7, atk: 3, destroy: 3, def: 9, sta: 6, deflect: 6, upper: 0, variance: 3 },
    desc: '防御力が高いトゲの要塞。定期的にトゲを6方向に発射する。',
  },
  {
    id: 'hammer_shark',
    name: 'ハンマーシャーク',
    color: '#29d8e8',
    emblem: 'assets/emblems/cyan_shark.webp',
    blades: 1, profile: 'hammer', radius: 0.95, thickness: 0.28, offCenter: true, limited: true,
    stats: { weight: 7, atk: 10, destroy: 8, def: 3, sta: 0, deflect: 1, upper: 2, variance: 10 },
    desc: '1枚刃の変重心。攻撃力は最高クラスだが、持久力がとても低い。',
  },
  {
    id: 'kyubi_mirage',
    name: 'キュウビミラージュ',
    color: '#ff8a1f',
    emblem: 'assets/emblems/orange_fox.webp',
    blades: 9, profile: 'flame', radius: 0.9, thickness: 0.25, ability: 'clones', limited: true,
    stats: { weight: 5, atk: 5, destroy: 4, def: 4, sta: 7, deflect: 5, upper: 1, variance: 1 },
    desc: '9枚刃の妖狐。持久力が50%を下回ると、3秒間2体の分身を呼び出す。',
  },
  {
    id: 'daio_armor',
    name: 'ダイオウアーマー',
    color: '#2f6bff',
    emblem: 'assets/emblems/blue_isopod.webp',
    blades: 0, shapeN: 14, profile: 'rugged', radius: 0.9, thickness: 0.44, metal: '#26292f', limited: true,
    stats: { weight: 12, atk: 3, destroy: 2, def: 10, sta: 6, deflect: 7, upper: 0, variance: 1 },
    desc: '刃を持たないゴツゴツの装甲。とても重くて厚く、防御力が高い。',
  },
  {
    id: 'astral_deer',
    name: 'アストラルディア',
    color: '#8a3cff',
    emblem: 'assets/emblems/purple_deer.webp',
    blades: 6, profile: 'antler', radius: 0.92, thickness: 0.26, ability: 'slow', limited: true,
    stats: { weight: 7, atk: 10, destroy: 4, def: 5, sta: 6, deflect: 2, upper: 2, variance: 3 },
    desc: '吹き飛ばし特化の6枚刃。持久力が50%を下回ると、3秒間相手の動きを50%遅くする。',
  },
  {
    id: 'abyss_stag',
    name: 'アビススタッグ',
    color: '#1f5bff',
    emblem: 'assets/emblems/blue_stag.webp',
    blades: 2, profile: 'pincer', radius: 0.92, thickness: 0.18, limited: true,
    stats: { weight: 5, atk: 8, destroy: 7, def: 4, sta: 6, deflect: 2, upper: 1, variance: 6 },
    desc: '薄い2枚刃。大アゴのような刃で相手を挟み撃つ。軽くて鋭い。',
  },
  {
    id: 'blossom_mantis',
    name: 'ブロッサムマンティス',
    color: '#ff2e8a',
    emblem: 'assets/emblems/pink_mantis.webp',
    blades: 2, profile: 'sickle', radius: 0.9, thickness: 0.24, ability: 'grow', limited: true,
    stats: { weight: 6, atk: 7, destroy: 6, def: 5, sta: 6, deflect: 3, upper: 0, variance: 5 },
    desc: '2枚の鎌から始まり、相手にぶつかるたびに刃が1枚ずつ増える（最大6枚）。増えるほど攻撃が強く安定する。',
  },
  {
    id: 'hercules_titan',
    name: 'ヘラクレスタイタン',
    color: '#3ccf2e',
    emblem: 'assets/emblems/green_hercules.webp',
    blades: 3, profile: 'upper', radius: 0.92, thickness: 0.26, ability: 'critHeal', limited: true,
    stats: { weight: 7, atk: 7, destroy: 5, def: 5, sta: 5, deflect: 2, upper: 8, variance: 6 },
    desc: '3枚のアッパー刃。クリティカルヒットが出ると回転（持久力）を回復する。',
  },
  {
    id: 'void_dragoon',
    name: 'ヴォイドドラグーン',
    color: '#9a3cff',
    emblem: 'assets/emblems/purple_dragon.webp',
    blades: 4, profile: 'claw', radius: 0.92, thickness: 0.28, ability: 'explode', limited: true,
    stats: { weight: 7, atk: 7, destroy: 8, def: 5, sta: 4, deflect: 2, upper: 1, variance: 5 },
    desc: '4本の竜爪。3回ぶつかるごとに爆発を起こし、相手を大きく吹き飛ばして破壊ダメージを与える。',
  },
  {
    id: 'phoenix_blaze',
    name: 'フェニックスブレイズ',
    color: '#ff4a1a',
    emblem: 'assets/emblems/red_phoenix.webp',
    blades: 5, profile: 'wing', radius: 0.9, thickness: 0.25, ability: 'regen', limited: true,
    stats: { weight: 6, atk: 5, destroy: 4, def: 5, sta: 6, deflect: 5, upper: 1, variance: 3 },
    desc: '翼の5枚刃。回転を少しずつ回復し続け、持久力が50%を下回ると「不死鳥の炎」で回復量が2倍になる。',
  },
  {
    id: 'panda_berserk',
    name: 'パンダバーサーク',
    color: '#e8ecf5',
    emblem: 'assets/emblems/panda.webp',
    blades: 4, profile: 'paw', radius: 0.91, thickness: 0.3, ability: 'rampage', limited: true,
    stats: { weight: 9, atk: 5, destroy: 5, def: 7, sta: 6, deflect: 3, upper: 0, variance: 3 },
    desc: '爪のついた4枚の手。時間がたつほど怒りがたまり、攻撃力と防御力がどんどん上がる。',
  },
  {
    id: 'white_lynx',
    name: 'ホワイトリンクス',
    color: '#dfe6f5',
    emblem: 'assets/emblems/white_cat.webp',
    blades: 6, profile: 'whisker', radius: 0.88, thickness: 0.22, ability: 'dodge', limited: true,
    stats: { weight: 4, atk: 5, destroy: 4, def: 3, sta: 7, deflect: 6, upper: 0, variance: 2 },
    desc: '軽くしなやかな6枚刃。ネコのように相手の攻撃をひらりとかわすことがある（約30%）。',
  },
  {
    id: 'holy_unicorn',
    name: 'ホーリーユニコーン',
    color: '#4ad8ff',
    emblem: 'assets/emblems/unicorn.webp',
    blades: 3, profile: 'horn', radius: 0.93, thickness: 0.25, ability: 'pierce', limited: true,
    stats: { weight: 6, atk: 8, destroy: 7, def: 4, sta: 5, deflect: 2, upper: 1, variance: 4 },
    desc: '長い角の3枚刃。角が相手の防御と受け流しを半分つらぬいて攻撃する。',
  },
];
