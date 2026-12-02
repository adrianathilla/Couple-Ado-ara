export interface ThisOrThatPrompt {
  id: string;
  category: 'Romantic' | 'Funny' | 'Daily Life' | 'Food' | 'Travel' | 'Random';
  optionA: string;
  optionB: string;
}

export const THIS_OR_THAT_PROMPTS: ThisOrThatPrompt[] = [
  { id: 'tot-1', category: 'Romantic', optionA: 'Pelukan hangat 5 menit', optionB: 'Jalan sore pegangan tangan' },
  { id: 'tot-2', category: 'Romantic', optionA: 'Video call sebelum tidur', optionB: 'Voice note panjang pagi hari' },
  { id: 'tot-3', category: 'Romantic', optionA: 'Surat tulisan tangan', optionB: 'Kejutan paket kecil di rumah' },
  { id: 'tot-4', category: 'Funny', optionA: 'Ketawa bareng sampai sakit perut', optionB: 'Bercanda receh seharian' },
  { id: 'tot-5', category: 'Funny', optionA: 'Foto selfie jelek berdua', optionB: 'Rekam video dance konyol' },
  { id: 'tot-6', category: 'Daily Life', optionA: 'Bangun pagi lihat matahari', optionB: 'Begadang ngobrol tengah malam' },
  { id: 'tot-7', category: 'Daily Life', optionA: 'Nonton film bareng di rumah', optionB: 'Dengerin playlist favorit bareng' },
  { id: 'tot-8', category: 'Food', optionA: 'Dessert manis & es krim', optionB: 'Camilan gurih & pedas' },
  { id: 'tot-9', category: 'Food', optionA: 'Masak bareng di dapur', optionB: 'Pesan makanan favorit berdua' },
  { id: 'tot-10', category: 'Travel', optionA: 'Liburan ke pantai tenang', optionB: 'Staycation kabin di gunung' },
  { id: 'tot-11', category: 'Travel', optionA: 'Road trip tanpa rencana kaku', optionB: 'City tour kuliner & kafe' },
  { id: 'tot-12', category: 'Random', optionA: 'Pelihara kucing manja', optionB: 'Pelihara anjing ceria' },
];

export interface GuessChoicePrompt {
  id: string;
  question: string;
  choices: string[];
}

export const GUESS_CHOICE_PROMPTS: GuessChoicePrompt[] = [
  {
    id: 'gmc-1',
    question: 'Kalau besok tiba-tiba punya waktu libur berdua penuh, pilihan pertamamu adalah...',
    choices: ['Piknik di taman', 'Maraton film pakai selimut', 'Keliling cari jajanan', 'Main board game seharian'],
  },
  {
    id: 'gmc-2',
    question: 'Minuman penyelamat suasana hati pas lagi capek?',
    choices: ['Es kopi susu', 'Matcha latte', 'Cokelat hangat', 'Teh buah segar'],
  },
  {
    id: 'gmc-3',
    question: 'Hal kecil dari pasangan yang paling bikin senyum sendiri?',
    choices: ['Chat random pas lagi sibuk', 'Panggilan sayang mendadak', 'Dikirimin foto aktivitas harian', 'Didengerin cerita panjangnya'],
  },
  {
    id: 'gmc-4',
    question: 'Kalau hujan deras malam-malam, paling enak...',
    choices: ['Mie kuah panas', 'Tidur cepat pakai selimut tebal', 'Teleponan sambil dengar hujan', 'Ngemil gorengan hangat'],
  },
  {
    id: 'gmc-5',
    question: 'Destinasi impian buat liburan pertama paling berkesan?',
    choices: ['Jepang pas musim semi', 'Bali yang tenang', 'Pegunungan Swiss', 'Jalan-jalan santai di Jogja'],
  },
  {
    id: 'gmc-6',
    question: 'Gaya kencan virtual favorit pas lagi LDR?',
    choices: ['Nobar film sinkron', 'Mabar game bareng', 'Masak menu sama lewat video call', 'Ngobrol santai sebelum tidur'],
  },
];

export interface HeartPrompt {
  id: string;
  category: 'Kebiasaan' | 'Makanan favorit' | 'Kenangan' | 'Impian' | 'Perjalanan' | 'Hubungan' | 'Kepribadian' | 'Pertanyaan lucu';
  question: string;
  options: string[];
}

export const HEART_CONNECTION_PROMPTS: HeartPrompt[] = [
  {
    id: 'hc-1',
    category: 'Kenangan',
    question: 'Momen mana yang paling terasa hangat saat kita berjauhan?',
    options: ['Pertama kali bilang kangen', 'Ketawa bareng tengah malam', 'Saling semangatin saat lelah', 'Main game sampai lupa waktu'],
  },
  {
    id: 'hc-2',
    category: 'Impian',
    question: 'Rumah impian kita nanti paling wajib punya ruang apa?',
    options: ['Sudut baca & kopi hangat', 'Dapur luas buat masak bareng', 'Taman kecil penuh tanaman', 'Ruang main game & film'],
  },
  {
    id: 'hc-3',
    category: 'Kebiasaan',
    question: 'Kebiasaan yang paling sering dilakukan sebelum tidur?',
    options: ['Cek chat terakhir pasangan', 'Scroll sebentar lalu ketiduran', 'Dengar lagu tenang', 'Overthinking hal random'],
  },
  {
    id: 'hc-4',
    category: 'Makanan favorit',
    question: 'Kalau kita buka kedai kecil bareng, kita jualan apa?',
    options: ['Kopi & roti panggang', 'Dessert box & mochi', 'Ramen hangat malam hari', 'Es krim artisanal'],
  },
  {
    id: 'hc-5',
    category: 'Hubungan',
    question: 'Cara terbaik mengakhiri hari yang melelahkan?',
    options: ['Pelukan virtual lewat call 10 menit', 'Dapat pesan penyemangat singkat', 'Main 1 ronde game santai', 'Dikirimin meme lucu'],
  },
  {
    id: 'hc-6',
    category: 'Pertanyaan lucu',
    question: 'Siapa yang lebih susah dibangunin kalau pasang alarm pagi?',
    options: ['Aku jelas lebih susah', 'Pasanganku juara snooze', 'Dua-duanya sama aja', 'Tergantung hari apa'],
  },
];

export const DOODLE_WORDS = [
  'Kucing Tidur',
  'Pulau Hati',
  'Kopi Hangat',
  'Pelangi',
  'Rumah Pohon',
  'Es Krim',
  'Bintang Jatuh',
  'Payung Hujan',
  'Donat Manis',
  'Perahu Kertas',
  'Kamera',
  'Api Unggun',
];

export interface DailyQuestionItem {
  id: string;
  question: string;
  hint: string;
}

export const DAILY_QUESTIONS: DailyQuestionItem[] = [
  { id: 'dq-1', question: 'Hal kecil apa hari ini yang bikin kamu kepikiran aku?', hint: 'Ceritakan momen singkatmu hari ini.' },
  { id: 'dq-2', question: 'Lagu apa yang menurutmu paling menggambarkan suasana hati kita minggu ini?', hint: 'Tulis judul lagu atau alasannya.' },
  { id: 'dq-3', question: 'Kalau bisa teleport selama 30 menit sekarang, kita mau ngapain?', hint: 'Bebas pilih aktivitas favorit kalian.' },
  { id: 'dq-4', question: 'Satu hal yang pengen kamu bilang terima kasih ke pasangan hari ini?', hint: 'Apresiasi sederhana berarti besar.' },
  { id: 'dq-5', question: 'Menu makan malam impian kalau kita ketemu akhir pekan ini?', hint: 'Sebutkan makanan atau tempatnya.' },
  { id: 'dq-6', question: 'Apa target seru yang mau kita capai bareng bulan ini?', hint: 'Bisa soal pulau DUO atau rencana nyata.' },
  { id: 'dq-7', question: 'Cerita lucu atau random apa yang kamu alami hari ini?', hint: 'Bagikan biar pasangan ikut tersenyum.' },
];

export interface DailyChallengeItem {
  id: string;
  title: string;
  description: string;
  target: number;
  rewardCoins: number;
  rewardXp: number;
}

export const DAILY_CHALLENGES: DailyChallengeItem[] = [
  {
    id: 'dc-uno',
    title: 'Main 1 Pertandingan UNO',
    description: 'Selesaikan satu ronde UNO Online atau Same Device bersama.',
    target: 1,
    rewardCoins: 60,
    rewardXp: 45,
  },
  {
    id: 'dc-quiz',
    title: 'Selesaikan 1 Couple Quiz',
    description: 'Mainkan This or That, Guess My Choice, atau Heart Connection.',
    target: 1,
    rewardCoins: 50,
    rewardXp: 40,
  },
  {
    id: 'dc-question',
    title: 'Jawab Pertanyaan Harian',
    description: 'Kedua pasangan menulis jawaban Daily Question hari ini.',
    target: 2,
    rewardCoins: 55,
    rewardXp: 40,
  },
];
