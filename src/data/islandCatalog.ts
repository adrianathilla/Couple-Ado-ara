export interface IslandLevelInfo {
  level: number;
  name: string;
  unlockFeature: string;
  xpRequired: number;
  description: string;
}

export interface IslandDecoration {
  id: string;
  name: string;
  category: 'Alam' | 'Rumah' | 'Pantai' | 'Hewan' | 'Dekorasi';
  costCoins: number;
  minLevel: number;
  emojiSymbol: string;
  xPercent: number;
  yPercent: number;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  requirementText: string;
  check: (stats: { totalGames: number; totalWins: number; unoWins: number; streak: number; islandLevel: number }) => boolean;
}

export const ISLAND_LEVELS: IslandLevelInfo[] = [
  { level: 1, name: 'Pulau Kecil', unlockFeature: 'Pantai awal & dermaga kayu', xpRequired: 0, description: 'Titik awal dunia kecil kalian di tengah awan pastel.' },
  { level: 2, name: 'Rumah Sederhana', unlockFeature: 'Pondok kayu hangat berdua', xpRequired: 100, description: 'Rumah nyaman beratap peach tempat pulang setelah main.' },
  { level: 3, name: 'Taman Bunga', unlockFeature: 'Kebun sakura & lavender', xpRequired: 240, description: 'Taman bunga mekar yang selalu dirawat bersama.' },
  { level: 4, name: 'Teluk Pantai', unlockFeature: 'Perahu dayung & kursi santai', xpRequired: 420, description: 'Pantai pasir hangat dengan debur ombak lembut.' },
  { level: 5, name: 'Sudut Dekorasi', unlockFeature: 'Lentera taman & bangku kayu', xpRequired: 650, description: 'Hiasi setiap sudut pulau dengan lampu senja romantis.' },
  { level: 6, name: 'Sahabat Peliharaan', unlockFeature: 'Kucing & rubah pulau', xpRequired: 920, description: 'Hewan peliharaan menggemaskan ikut tinggal di pulau!' },
  { level: 7, name: 'Rumah Lebih Besar', unlockFeature: 'Loteng bintang & beranda', xpRequired: 1250, description: 'Rumah dua lantai dengan balkon melihat bintang.' },
  { level: 8, name: 'Surga Terapung', unlockFeature: 'Air terjun & pulau satelit', xpRequired: 1650, description: 'Pulau impian lengkap dengan area rahasia baru.' },
];

export const ISLAND_DECORATIONS: IslandDecoration[] = [
  { id: 'sakura-tree', name: 'Pohon Sakura Mini', category: 'Alam', costCoins: 40, minLevel: 1, emojiSymbol: '🌸', xPercent: 26, yPercent: 34 },
  { id: 'lantern-pair', name: 'Lentera Senja', category: 'Dekorasi', costCoins: 55, minLevel: 1, emojiSymbol: '🏮', xPercent: 62, yPercent: 60 },
  { id: 'flower-patch', name: 'Kebun Lavender', category: 'Alam', costCoins: 65, minLevel: 2, emojiSymbol: '🪻', xPercent: 35, yPercent: 58 },
  { id: 'beach-umbrella', name: 'Payung Pantai', category: 'Pantai', costCoins: 80, minLevel: 3, emojiSymbol: '⛱️', xPercent: 20, yPercent: 68 },
  { id: 'cozy-bench', name: 'Bangku Berdua', category: 'Dekorasi', costCoins: 90, minLevel: 3, emojiSymbol: '🪑', xPercent: 48, yPercent: 66 },
  { id: 'pond-lotus', name: 'Kolam Teratai', category: 'Alam', costCoins: 110, minLevel: 4, emojiSymbol: '🪷', xPercent: 72, yPercent: 70 },
  { id: 'mochi-cat', name: 'Kucing Pulau', category: 'Hewan', costCoins: 140, minLevel: 5, emojiSymbol: '🐱', xPercent: 56, yPercent: 52 },
  { id: 'peach-bunny', name: 'Kelinci Taman', category: 'Hewan', costCoins: 150, minLevel: 6, emojiSymbol: '🐰', xPercent: 41, yPercent: 48 },
  { id: 'treehouse-swing', name: 'Ayunan Pohon', category: 'Rumah', costCoins: 180, minLevel: 7, emojiSymbol: '🌿', xPercent: 78, yPercent: 38 },
];

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first-match',
    title: 'Permainan Pertama',
    description: 'Selesaikan 1 pertandingan di DUO.',
    requirementText: '1 game selesai',
    check: (s) => s.totalGames >= 1,
  },
  {
    id: 'uno-champ',
    title: 'Jagoan Kartu UNO',
    description: 'Menangkan 3 pertandingan UNO.',
    requirementText: '3 menang UNO',
    check: (s) => s.unoWins >= 3,
  },
  {
    id: 'streak-3',
    title: '3 Hari Tak Terputus',
    description: 'Jaga Daily Streak selama 3 hari berturut-turut.',
    requirementText: '3 hari streak',
    check: (s) => s.streak >= 3,
  },
  {
    id: 'island-builder',
    title: 'Arsitek Pulau',
    description: 'Naikkan Our Little Island ke Level 3.',
    requirementText: 'Pulau Level 3',
    check: (s) => s.islandLevel >= 3,
  },
  {
    id: 'ten-games',
    title: 'Pasangan Kompak',
    description: 'Mainkan 10 game bersama.',
    requirementText: '10 game',
    check: (s) => s.totalGames >= 10,
  },
  {
    id: 'five-wins',
    title: 'Kolektor Tropi',
    description: 'Raih 5 kemenangan di berbagai game.',
    requirementText: '5 kemenangan',
    check: (s) => s.totalWins >= 5,
  },
];

export const computeIslandLevelFromXp = (xp: number): number => {
  let lvl = 1;
  for (const item of ISLAND_LEVELS) {
    if (xp >= item.xpRequired) {
      lvl = item.level;
    }
  }
  return lvl;
};
