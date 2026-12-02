import { AvatarOption, GameId } from '../types/duo';

export interface GameMeta {
  id: GameId;
  name: string;
  category: 'Card & Board' | 'Couple Quiz' | 'Reflex & Arcade' | 'Strategy & Puzzle';
  tagline: string;
  players: string;
  duration: string;
  accentBg: string;
  accentText: string;
  featured?: boolean;
  rulesSummary: string[];
}

export const AVATAR_OPTIONS: AvatarOption[] = [
  {
    id: 'peach-fox',
    label: 'Mochi Fox',
    imageUrl: '/src/assets/images/duo_avatar_peach_1796213284871.jpg',
    accentColor: '#FF7F6B',
    bgTint: '#FFE2CE',
    motif: 'fox',
  },
  {
    id: 'lavender-bunny',
    label: 'Lumi Bunny',
    imageUrl: '/src/assets/images/duo_avatar_lavender_1796213285962.jpg',
    accentColor: '#6C4D8B',
    bgTint: '#E5D9F8',
    motif: 'bunny',
  },
  {
    id: 'coral-bear',
    label: 'Boba Bear',
    accentColor: '#E8624D',
    bgTint: '#FADCE4',
    motif: 'bear',
  },
  {
    id: 'plum-cat',
    label: 'Nori Cat',
    accentColor: '#7B5EA7',
    bgTint: '#EDE4FA',
    motif: 'cat',
  },
  {
    id: 'apricot-otter',
    label: 'Pebble Otter',
    accentColor: '#D97757',
    bgTint: '#FFEAD9',
    motif: 'otter',
  },
  {
    id: 'rose-cloud',
    label: 'Mellow Cloud',
    accentColor: '#C85A7C',
    bgTint: '#FDE4EC',
    motif: 'cloud',
  },
];

export const CHARACTER_COLORS = [
  { id: 'coral', name: 'Warm Coral', hex: '#FF7F6B' },
  { id: 'plum', name: 'Soft Plum', hex: '#6C4D8B' },
  { id: 'rose', name: 'Blush Rose', hex: '#E06C88' },
  { id: 'peach', name: 'Sunset Peach', hex: '#F2956B' },
  { id: 'lavender', name: 'Twilight Lavender', hex: '#8D72B5' },
];

export const GAMES_CATALOG: GameMeta[] = [
  {
    id: 'uno',
    name: 'UNO Online',
    category: 'Card & Board',
    tagline: 'Pertarungan kartu klasik 2 pemain dengan tantangan teriak UNO.',
    players: '2 Pemain',
    duration: '5–10 mnt',
    accentBg: '#FFE2CE',
    accentText: '#B9422E',
    featured: true,
    rulesSummary: [
      'Masing-masing mendapat 7 kartu rahasia yang hanya bisa dilihat pemiliknya.',
      'Cocokkan warna, angka, atau simbol. Wild mengganti warna kapan saja.',
      'Skip dan Reverse di duel 2 pemain otomatis melewati giliran lawan.',
      'Tekan tombol UNO saat tersisa 1 kartu sebelum lawan menantang penalti +2!',
    ],
  },
  {
    id: 'ludo',
    name: 'Duo Ludo',
    category: 'Card & Board',
    tagline: 'Balapan bidak di papan klasik dengan zona aman & lempar dadu.',
    players: '2 Pemain',
    duration: '8–12 mnt',
    accentBg: '#E5D9F8',
    accentText: '#583A7A',
    featured: true,
    rulesSummary: [
      'Lempar dadu 6 untuk mengeluarkan bidak dari markas dan dapat bonus giliran.',
      'Mendarat di bidak lawan di luar petak bintang memulangkan bidak lawan.',
      'Masukkan seluruh 4 bidak ke rumah tengah untuk menang.',
    ],
  },
  {
    id: 'this-or-that',
    name: 'This or That',
    category: 'Couple Quiz',
    tagline: 'Pilih satu dari dua opsi lalu buka jawaban bersamaan.',
    players: '2 Pemain',
    duration: '3–5 mnt',
    accentBg: '#FADCE4',
    accentText: '#9D3B56',
    featured: true,
    rulesSummary: [
      'Pilih kategori Romantic, Funny, Daily Life, Food, Travel, atau Random.',
      'Kedua pasangan memilih secara rahasia sebelum hasil dibuka bersama.',
      'Lihat persentase kecocokan kalian di akhir 6 ronde.',
    ],
  },
  {
    id: 'guess-my-choice',
    name: 'Guess My Choice',
    category: 'Couple Quiz',
    tagline: 'Tebak pilihan pasanganmu sebelum jawabannya terbuka.',
    players: '2 Pemain',
    duration: '4–6 mnt',
    accentBg: '#FFEAD9',
    accentText: '#A84E24',
    rulesSummary: [
      'Pemain A mengunci jawaban rahasia, Pemain B mencoba menebaknya.',
      'Dapatkan 10 poin setiap tebakan tepat, lalu bertukar peran setiap ronde.',
    ],
  },
  {
    id: 'heart-connection',
    name: 'Heart Connection',
    category: 'Couple Quiz',
    tagline: 'Pertanyaan mendalam soal kenangan, impian, dan kebiasaan kalian.',
    players: '2 Pemain',
    duration: '5–8 mnt',
    accentBg: '#FDE4EC',
    accentText: '#A33A5C',
    rulesSummary: [
      'Jawab pertanyaan terbuka & pilihan secara terpisah.',
      'Bandingkan jawaban yang sama, berbeda, dan hitung skor koneksi hati.',
    ],
  },
  {
    id: 'pillow-battle',
    name: 'Pillow Battle',
    category: 'Reflex & Arcade',
    tagline: 'Duel bantal cepat dengan serangan, blokir perisai, dan energi.',
    players: '2 Pemain',
    duration: '2–4 mnt',
    accentBg: '#FFE2CE',
    accentText: '#B9422E',
    rulesSummary: [
      'Serang menghabiskan energi; Bertahan memulihkan energi & menahan 75% damage.',
      'Serangan Super tersedia saat energi penuh untuk damage ganda.',
    ],
  },
  {
    id: 'doodle-duel',
    name: 'Doodle Duel',
    category: 'Reflex & Arcade',
    tagline: 'Gambar kata rahasia di kanvas dan biarkan pasangan menebak cepat.',
    players: '2 Pemain',
    duration: '5–7 mnt',
    accentBg: '#E5D9F8',
    accentText: '#583A7A',
    rulesSummary: [
      'Gunakan pensil, penghapus, warna, dan ketebalan garis untuk menggambar.',
      'Semakin cepat pasangan menebak sebelum timer habis, semakin besar poinnya.',
    ],
  },
  {
    id: 'snake-race',
    name: 'Snake Race',
    category: 'Reflex & Arcade',
    tagline: 'Dua ular berebut buah di arena selama 45 detik.',
    players: '2 Pemain',
    duration: '2 mnt',
    accentBg: '#E4F3EA',
    accentText: '#2A6E49',
    rulesSummary: [
      'Kendalikan arah ular untuk memakan buah & bintang emas.',
      'Hindari menabrak dinding atau tubuh ular lain sebelum waktu habis.',
    ],
  },
  {
    id: 'blanket-thief',
    name: 'Blanket Thief',
    category: 'Reflex & Arcade',
    tagline: 'Tangkap item bantal & selimut hangat, hindari alarm jebakan.',
    players: '2 Pemain',
    duration: '1–2 mnt',
    accentBg: '#FADCE4',
    accentText: '#9D3B56',
    rulesSummary: [
      'Tap cepat selimut (+10) dan bantal hati (+20) saat muncul di kasur.',
      'Jangan sentuh jam weker atau kaktus (-15 poin).',
    ],
  },
  {
    id: 'snack-attack',
    name: 'Snack Attack',
    category: 'Reflex & Arcade',
    tagline: 'Kumpulkan camilan sesuai target menu sebelum waktu habis.',
    players: '2 Pemain',
    duration: '2 mnt',
    accentBg: '#FFEAD9',
    accentText: '#A84E24',
    rulesSummary: [
      'Perhatikan target camilan yang muncul di atas papan.',
      'Kumpulkan camilan target (+15) dan kue bonus (+25); hindari cabai (-10).',
    ],
  },
  {
    id: 'size-matters',
    name: 'Size Matters',
    category: 'Strategy & Puzzle',
    tagline: 'Urutkan benda dari terkecil hingga terbesar secepat mungkin.',
    players: '2 Pemain',
    duration: '2–3 mnt',
    accentBg: '#EDE4FA',
    accentText: '#583A7A',
    rulesSummary: [
      'Susun 4 hingga 7 objek sesuai urutan ukuran yang diminta tiap level.',
      'Kesalahan mengurangi bonus akurasi; selesaikan 4 ronde lebih cepat.',
    ],
  },
  {
    id: 'kiss-and-miss',
    name: 'Kiss & Miss',
    category: 'Strategy & Puzzle',
    tagline: 'Permainan memori mencari pasangan kartu simbol romantis.',
    players: '2 Pemain',
    duration: '3–4 mnt',
    accentBg: '#FDE4EC',
    accentText: '#A33A5C',
    rulesSummary: [
      'Buka 2 kartu per giliran untuk mencocokkan simbol pasangan.',
      'Menemukan pasangan memberi +1 poin dan giliran bonus.',
    ],
  },
  {
    id: 'dont-finish-first',
    name: "Don't Finish First",
    category: 'Strategy & Puzzle',
    tagline: 'Strategi ambil 1–3 bintang; siapa ambil bintang terakhir kalah!',
    players: '2 Pemain',
    duration: '3–5 mnt',
    accentBg: '#E4EFFA',
    accentText: '#2A557D',
    rulesSummary: [
      'Tersedia 15 bintang di meja setiap ronde (total 3 ronde).',
      'Di giliranmu, ambil 1, 2, atau 3 bintang.',
      'Pemain yang terpaksa mengambil bintang ke-15 (terakhir) kalah ronde itu!',
    ],
  },
];

export const getGameMeta = (id: GameId): GameMeta => {
  return GAMES_CATALOG.find((g) => g.id === id) ?? GAMES_CATALOG[0];
};
