// =============================================================
//  コイン・ショップ・最初のコマの設定
//  パーツの単品販売はせず、コマ（3パーツのセット）・ブースター・3コマセットを売ります。
// =============================================================
KB.SHOP = {
  startCoins: 300,

  // ゲーム開始時に3つから1つ選ぶコマ
  STARTERS: [
    { name: 'バランス型', blade: 'drag_nova',  sub: 'r5-60', pin: 'basic', note: 'どんな相手にも戦える万能型' },
    { name: '攻撃型',     blade: 'orca_fang',  sub: 'b3-50', pin: 'flat',  note: '走り回って相手をぶっ飛ばす' },
    { name: '持久型',     blade: 'dande_veil', sub: 'y4-70', pin: 'ball',  note: '攻撃をいなして最後まで回る' },
  ],

  // ショップで買えるコマ（メインブレード1種類につき1組まで）
  SETS: [
    { id: 'set_horn',  name: 'ホーンライザー 1-40AT',      blade: 'horn_riser',    sub: 'g1-40', pin: 'attack', price: 1200 },
    { id: 'set_orca',  name: 'オルカファング 3-40F',       blade: 'orca_fang',     sub: 'r3-40', pin: 'flat',   price: 1200 },
    { id: 'set_dande', name: 'ダンデヴェール 5-80B',       blade: 'dande_veil',    sub: 'y5-80', pin: 'ball',   price: 1200 },
    { id: 'set_drag',  name: 'ドラグノヴァ 4-60HX',        blade: 'drag_nova',     sub: 'b4-60', pin: 'hexa',   price: 1200 },
    { id: 'set_tusk',  name: 'タスクフォートレス 6-80N',   blade: 'tusk_fortress', sub: 'k6-80', pin: 'needle', price: 1300 },
  ],

  // 単品パーツの値段（コマセットに入っていないサブブレードとピンを単品で売る）
  PART_PRICE: { sub: 300, pin: 400 },

  // プレゼントコード（1回だけ使える）
  CODES: { '5963': 4000 },

  // ランダムブースター：限定ブレードのコマがランダムで1つ出る（サブとピンもランダム）
  BOOSTERS: [
    { id: 'booster', name: 'ランダムブースター', price: 900,
      blades: ['cactus_bastion', 'hammer_shark', 'astral_deer'] },
    { id: 'booster2', name: 'ランダムブースター 第2弾', price: 1000,
      blades: ['holy_unicorn', 'phoenix_blaze', 'white_lynx'] },
  ],
  dupRefund: 300, // 全パーツ持っていたときに返ってくるコイン

  // 解放ルール：最初の5コマ（下のblades）のうち need 体を手に入れるまで、
  // ショップでは「コマ」タブ（5つのセット）しか買えない。
  UNLOCK: {
    need: 3,
    blades: ['horn_riser', 'orca_fang', 'dande_veil', 'drag_nova', 'tusk_fortress'],
  },

  // ブレード単品（サブブレードとピンはマイコマで自分で組み合わせる）
  SINGLES: [
    { blade: 'void_dragoon',  price: 1500 },
    { blade: 'panda_berserk', price: 1500 },
  ],

  // 初心者ミッション：stat は集計キー、need は必要数、reward は受け取れるコイン。
  // choose があるミッションは、クリア時に choose の中からコマ（セット）を1つ選べる。
  MISSIONS: [
    { id: 'm_round', name: 'はじめての1ポイント', desc: 'CPU対戦でラウンドを1つ取る', stat: 'rounds', need: 1, reward: 100 },
    { id: 'm_out',   name: '場外で決める',         desc: '相手を場外に落として1ポイント取る', stat: 'out', need: 1, reward: 100 },
    { id: 'm_break', name: 'コマを壊す',           desc: '相手のコマを破壊して1ポイント取る', stat: 'break', need: 1, reward: 150 },
    { id: 'm_spin',  name: '持久で勝つ',           desc: '相手の回転を止めて1ポイント取る', stat: 'spin', need: 1, reward: 100 },
    { id: 'm_build', name: 'コマを組みかえる',     desc: 'ガレージでパーツを3回変える', stat: 'build', need: 3, reward: 100 },
    { id: 'm_match', name: 'はじめての試合',       desc: 'CPU対戦の試合を最後まで戦う', stat: 'matches', need: 1, reward: 150 },
    { id: 'm_team',  name: 'チームで勝つ',         desc: '3対3の試合に勝つ', stat: 'teamWins', need: 1, reward: 300 },
    { id: 'm_pick',  name: 'CPU対戦で3勝',         desc: 'CPU対戦の試合に3回勝つ。ごほうびにコマを1つ選べる', stat: 'matchWins', need: 3, reward: 300,
      choose: ['set_horn', 'set_tusk'] },
  ],

  // スペシャルセット：限定ブレードのコマが入ったセット
  TRIOS: [
    { id: 'trio', name: 'スペシャル3コマセット', price: 3500,
      builds: [
        { blade: 'venom_scorpio', sub: 'p5-40', pin: 'l_attack' },
        { blade: 'kyubi_mirage',  sub: 'o6-50', pin: 'h_flat' },
        { blade: 'daio_armor',    sub: 'k0-70', pin: 'h_needle' },
      ] },
    { id: 'trio2', name: 'スペシャル3コマセット 第2弾', price: 3800,
      builds: [
        { blade: 'abyss_stag',     sub: 'b4-40', pin: 'sharp_attack' },
        { blade: 'blossom_mantis', sub: 'm9-50', pin: 'assassin' },
        { blade: 'hercules_titan', sub: 'y1-60', pin: 'level' },
      ] },
    { id: 'duo', name: 'スペシャル2コマセット ドラゴン＆パンダ', price: 2800,
      builds: [
        { blade: 'void_dragoon',  sub: 'p3-60', pin: 'rush' },
        { blade: 'panda_berserk', sub: 'k3-70', pin: 'defense' },
      ] },
  ],

  // バトルでもらえるコイン
  REWARDS: {
    round: { spin: 30, out: 40, break: 50, time: 20 }, // 自分がラウンドを取ったとき
    matchWin: 120,          // 試合に勝ったとき
    matchLose: 30,          // 負けても参加賞
    levelMul: { easy: 0.6, normal: 1, hard: 1.6, online: 1.2 },
  },
};

