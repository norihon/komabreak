// =============================================================
//  サブブレード定義（本家のラチェットに相当）
//  height : 40/50/60/70/80   count : 刃の枚数 0/1/3/4/5/6/9
//  枚数ごとの基本性能は SUB_TYPES、個別パーツは KB.SUBS に追加してください。
// =============================================================
KB.SUB_TYPES = {
  9: { role: '⚔️連続攻撃',     note: '細かい9枚刃で何度も素早く当てる', atk: 6, knock: 6, deflect: 3, sta: 5, dur: 6, weight: 6, variance: 1 },
  0: { role: '🛡️防御',         note: '刃の無い丸い形で攻撃を受け流す', atk: 2, knock: 3, deflect: 9, sta: 7, dur: 9, weight: 7, variance: 1 },
  1: { role: '⚔️攻撃',         note: '大きな突起で強い攻撃を狙える',   atk: 8, knock: 5, deflect: 1, sta: 3, dur: 4, weight: 4, variance: 8 },
  3: { role: '⚔️攻撃・バランス', note: '相手を弾く力が高い',             atk: 6, knock: 9, deflect: 3, sta: 5, dur: 6, weight: 5, variance: 5 },
  4: { role: '🛡️防御',         note: '相手の攻撃を受け流しやすい',     atk: 3, knock: 4, deflect: 8, sta: 6, dur: 8, weight: 5, variance: 3 },
  5: { role: '🌀持久・安定',     note: '分厚い刃で遠心力に優れる',       atk: 4, knock: 4, deflect: 5, sta: 9, dur: 7, weight: 7, variance: 2 },
  6: { role: '⚔️攻撃',         note: '2種類の刃を交互に配置して弾く', atk: 7, knock: 7, deflect: 3, sta: 4, dur: 6, weight: 6, variance: 3 },
};

KB.SUBS = [
  { id: 'r5-60', count: 5, height: 60, color: '#ff2a2a' },
  { id: 'g1-40', count: 1, height: 40, color: '#27e05a' },
  { id: 'y4-70', count: 4, height: 70, color: '#ffd21a' },
  { id: 'b3-50', count: 3, height: 50, color: '#1f7bff' },
  { id: 'k6-80', count: 6, height: 80, color: '#3a3d48' },
  { id: 'r3-40', count: 3, height: 40, color: '#ff2a2a' },
  { id: 'g6-50', count: 6, height: 50, color: '#27e05a' },
  { id: 'y5-80', count: 5, height: 80, color: '#ffd21a' },
  { id: 'b4-60', count: 4, height: 60, color: '#1f7bff' },
  { id: 'k1-80', count: 1, height: 80, color: '#3a3d48' },
  { id: 'p4-40', count: 4, height: 40, color: '#a43cff' },
  { id: 'g4-50', count: 4, height: 50, color: '#27e05a' },
  { id: 'o6-50', count: 6, height: 50, color: '#ff8a1f' },
  { id: 'o6-40', count: 6, height: 40, color: '#ff8a1f' },
  { id: 'c1-50', count: 1, height: 50, color: '#29d8e8' },
  { id: 'p5-40', count: 5, height: 40, color: '#a43cff' },
  { id: 'k0-70', count: 0, height: 70, color: '#3a3d48' },
  { id: 'b4-40', count: 4, height: 40, color: '#1f7bff' },
  { id: 'm9-50', count: 9, height: 50, color: '#ff2e8a' },
  { id: 'y1-60', count: 1, height: 60, color: '#ffd21a' },
  { id: 'p3-60', count: 3, height: 60, color: '#a43cff' },
  { id: 'r5-70', count: 5, height: 70, color: '#ff2a2a' },
  { id: 'k3-70', count: 3, height: 70, color: '#3a3d48' },
  { id: 'w6-60', count: 6, height: 60, color: '#e8ecf5' },
  { id: 'c3-60', count: 3, height: 60, color: '#29d8e8' },
];

// 表示名（例: 5-60）と性能を自動で付ける
const COLOR_NAMES = { '#ff2a2a': '赤', '#27e05a': '緑', '#ffd21a': '黄', '#1f7bff': '青', '#3a3d48': '黒', '#a43cff': '紫', '#ff8a1f': 'オレンジ', '#29d8e8': '水色', '#ff2e8a': 'ピンク', '#e8ecf5': '白' };
KB.SUBS.forEach(s => {
  s.name = s.count + '-' + s.height;
  s.colorName = COLOR_NAMES[s.color] || '';
  s.type = KB.SUB_TYPES[s.count];
});
