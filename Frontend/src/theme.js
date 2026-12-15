// TripSplitter tasarım sistemi — renk, tipografi, boşluk ve köşe yarıçapı için TEK kaynak.
// Ekranlarda sabit hex/rgba, fontSize, fontWeight yazmak yerine buradaki token'ları kullan.

// ── Ham palet (doğrudan kullanmak yerine aşağıdaki anlamlı token'ları tercih et) ──
const palette = {
  white: '#ffffff',
  black: '#000000',

  // Nötr koyu tonlar
  gray950: '#0f0f0f',
  gray900: '#111111',
  gray850: '#141414',
  gray800: '#1a1a1a',
  gray750: '#1e1e1e',
  gray700: '#2a2a2a',
  gray650: '#303030',
  gray500: '#444444',
  gray300: '#888888',
  gray200: '#b8b8b8',

  // Yeşil (marka)
  green950: '#07110d',
  green900: '#0d1f18',
  green850: '#04251a',
  green800: '#063826',
  green700: '#0b4c36',
  green600: '#08704c',
  green500: '#00a86b',
  green450: '#00a067',
  green400: '#00c17c',
  green300: '#00d98a',
  green200: '#35f8a8',

  // Vurgu / kategori renkleri
  red: '#ff5c87',
  redStrong: '#ef4444',
  redDeep: '#9f1d2e',
  badgeRed: '#d7263d',
  amber: '#ffb347',
  orange: '#f97316',
  yellow: '#eab308',
  gold: '#f59e0b',
  cyan: '#22d3ee',
  sky: '#5cc8ff',
  blue: '#3b82f6',
  periwinkle: '#8f9bff',
  indigo: '#818cf8',
  violet: '#a855f7',
  lilac: '#c78cff',
  pink: '#ec4899',
  rose: '#ff5c87',
  coral: '#ff8f5c',
  sun: '#ffd166',
  teal: '#14b8a6',
  emerald: '#10b981',
};

export const theme = {
  palette,

  // ── Zemin ve yüzeyler ──
  bg: palette.gray800,
  surface: palette.gray900,
  card: palette.gray750,
  modal: palette.gray850,
  border: palette.gray700,
  borderStrong: palette.gray650,
  overlay: 'rgba(0, 0, 0, 0.68)',
  scrim: 'rgba(0, 0, 0, 0.45)',
  glass: 'rgba(0, 0, 0, 0.22)',               // gradyan kart üzerindeki yarı saydam kutu
  glassLight: 'rgba(255, 255, 255, 0.16)',    // gradyan kart üzerindeki açık kutu/rozet
  glassBorder: 'rgba(255, 255, 255, 0.12)',   // gradyan kart kenarlığı
  shadow: palette.black,

  // ── Marka yeşili ──
  accent: palette.green400,
  accentDark: palette.green450,
  accentDeep: palette.green800,
  accentBright: palette.green300,
  mint: palette.green200,
  accentGlow: 'rgba(0, 193, 124, 0.15)',
  accentDim: 'rgba(0, 193, 124, 0.08)',
  accentBg: palette.green900,
  onAccent: palette.green950, // vurgu rengi zemin üzerindeki metin/ikon

  // ── Durum renkleri ──
  green: palette.green400,
  greenGlow: 'rgba(0, 193, 124, 0.15)',
  red: palette.red,
  redGlow: 'rgba(255, 92, 135, 0.12)',
  danger: palette.redStrong,
  dangerDeep: palette.redDeep,
  badge: palette.badgeRed,
  amber: palette.amber,

  // ── Metin ──
  text: palette.white,
  textSub: palette.gray300,
  textDim: palette.gray500,
  textOnDark: 'rgba(255, 255, 255, 0.78)', // gradyan/koyu yeşil zemin üzerinde ikincil metin
  textOnDarkDim: 'rgba(255, 255, 255, 0.6)',
  white: palette.white,
  black: palette.black,

  // ── Gradyanlar (LinearGradient colors) ──
  gradients: {
    hero: [palette.green800, palette.green700, palette.green500],     // özet kartları
    heroDeep: [palette.green850, palette.green600, '#0ea66b'],          // profil başlığı
    card: ['#0f2f22', '#10251d', '#08110d'],                            // koyu yeşil kart
    cta: ['#07442a', palette.green300, palette.green500],               // ana eylem butonu
    danger: [palette.redDeep, '#8f1f2f'],
  },

  // ── Tipografi ──
  // Ölçek: 9 · 11 · 12 · 13 · 14 · 16 · 18 · 20 · 24 · 28 · 34
  type: {
    tiny: 9,
    xs: 11,
    sm: 12,
    md: 13,
    base: 14,
    lg: 16,
    xl: 18,
    xxl: 20,
    h2: 24,
    h1: 28,
    display: 34,
  },
  // Üç ağırlık: normal metin, vurgulu metin, başlık/tutar.
  weight: {
    regular: '500',
    medium: '700',
    bold: '800',
  },

  // ── Boşluk (4'ün katları) ──
  space: {
    xxs: 2,
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 20,
    xxl: 24,
    xxxl: 32,
  },

  // ── Köşe yarıçapı ──
  radius: {
    sm: 8,
    md: 12,
    lg: 16,
    xl: 20,
    xxl: 24,
    pill: 999,
  },

  // Avatar renkleri (backend AuthController.AllowedAvatarKeys ile aynı anahtarlar)
  avatar: {
    mint: palette.green400,
    coral: '#ff7a59',
    blue: '#5c9dff',
    amber: palette.amber,
    violet: '#9b7bff',
    pink: palette.red,
    lime: '#a3e635',
    cyan: palette.cyan,
    lilac: '#c4a7ff',
    sky: '#7dd3fc',
    orange: '#fb923c',
    yellow: '#facc15',
  },

  // Sekme çubuğu
  tabBg: palette.gray900,
  tabActive: palette.green400,
  tabInactive: palette.gray500,
};
