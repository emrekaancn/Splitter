import { theme } from '../theme.js';

const { palette } = theme;

// "Diğer" seçeneği kategoriye "<Grup> - Diğer" olarak kaydedilir.
export const OTHER_OPTION = 'Diğer';

// Harcama kategorileri: grup başlığı, ikon, renk ve alt seçenekler.
// `keywords` serbest metinli/eski kayıtları doğru gruba eşlemek için kullanılır.
export const CATEGORY_GROUPS = [
  {
    key: 'transport', title: 'Ulaşım', icon: 'navigation', color: palette.cyan,
    options: ['Araba', 'Taksi', 'Otobüs', 'Metro', 'Tren', 'Uçak', 'Yakıt', 'Otopark', OTHER_OPTION],
    keywords: ['ulaşım', 'araba', 'taksi', 'otobüs', 'metro', 'tren', 'uçak', 'yakıt', 'otopark'],
  },
  {
    key: 'home', title: 'Ev', icon: 'home', color: palette.gold,
    options: ['Kira', 'Fatura', 'Tamir', 'Mobilya', 'Temizlik', 'Aidat', 'Bahçe', OTHER_OPTION],
    keywords: ['home', 'kira', 'fatura', 'tamir', 'mobilya', 'temizlik', 'aidat', 'bahçe'],
  },
  {
    key: 'food', title: 'Yiyecek & İçecek', icon: 'silverware-fork-knife', color: palette.emerald,
    options: ['Yemek', 'Market', 'İçecek', 'Kahve', 'Tatlı', 'Atıştırmalık', OTHER_OPTION],
    keywords: ['yemek', 'restoran', 'market', 'içecek', 'kahve', 'tatlı', 'atıştırmalık', 'yiyecek'],
  },
  {
    key: 'stay', title: 'Konaklama', icon: 'map-pin', color: palette.indigo,
    options: ['Otel', 'Airbnb', 'Hostel', 'Kamp', 'Resort', OTHER_OPTION],
    keywords: ['konaklama', 'otel', 'airbnb', 'hostel', 'kamp', 'resort'],
  },
  {
    key: 'fun', title: 'Eğlence', icon: 'music', color: palette.pink,
    options: ['Sinema', 'Konser', 'Bar', 'Oyun', 'Spor Etkinliği', 'Müze', OTHER_OPTION],
    keywords: ['eğlence', 'sinema', 'konser', 'bar', 'oyun', 'spor etkinliği', 'müze', 'etkinlik'],
  },
  {
    key: 'shopping', title: 'Alışveriş', icon: 'shopping-bag', color: palette.orange,
    options: ['Giyim', 'Elektronik', 'Hediye', 'Kozmetik', 'Ev Eşyası', 'Aksesuar', OTHER_OPTION],
    keywords: ['alışveriş', 'giyim', 'elektronik', 'hediye', 'kozmetik', 'ev eşyası', 'aksesuar'],
  },
  {
    key: 'health', title: 'Sağlık', icon: 'activity', color: palette.redStrong,
    options: ['Doktor', 'İlaç', 'Diş', 'Terapi', 'Spor Salonu', 'Sigorta', OTHER_OPTION],
    keywords: ['sağlık', 'doktor', 'ilaç', 'diş', 'terapi', 'spor salonu', 'sigorta'],
  },
  {
    key: 'education', title: 'Eğitim', icon: 'edit-3', color: palette.violet,
    options: ['Kurs', 'Kitap', 'Okul', 'Online Eğitim', 'Sertifika', OTHER_OPTION],
    keywords: ['eğitim', 'kurs', 'kitap', 'okul', 'online eğitim', 'sertifika'],
  },
  {
    key: 'work', title: 'İş', icon: 'briefcase', color: palette.blue,
    options: ['Ofis', 'Toplantı', 'Yazılım', 'Ekipman', 'Kargo', OTHER_OPTION],
    keywords: ['ofis', 'toplantı', 'yazılım', 'ekipman', 'kargo'],
  },
  {
    key: 'personal', title: 'Kişisel', icon: 'user', color: palette.yellow,
    options: ['Bakım', 'Kuaför', 'Hobi', 'Abonelik', 'Bağış', OTHER_OPTION],
    keywords: ['kişisel', 'bakım', 'kuaför', 'hobi', 'abonelik', 'bağış'],
  },
  {
    key: 'finance', title: 'Finans', icon: 'credit-card', color: palette.teal,
    options: ['Banka Ücreti', 'Vergi', 'Komisyon', 'Borç', 'Yatırım', OTHER_OPTION],
    keywords: ['finans', 'banka', 'vergi', 'komisyon', 'borç', 'yatırım'],
  },
];

const DEFAULT_VISUAL = { icon: 'file-text', color: palette.gray200 };

// Eski kayıtlar İngilizce etiketlerle saklanmış olabilir ("Home - Other", "Ulaşım - Other").
const LEGACY_LABELS = [
  [/^Home(?= - |$)/, 'Ev'],
  [/ - Other$/, ` - ${OTHER_OPTION}`],
  [/^Other$/, OTHER_OPTION],
];

/** Kayıtlı kategori metnini ekranda gösterilecek Türkçe biçime çevirir. */
export function formatCategoryLabel(category) {
  if (!category) return 'Kategori yok';
  return LEGACY_LABELS.reduce((label, [pattern, replacement]) => label.replace(pattern, replacement), category);
}

/** "<Grup> - Diğer" biçimindeki kategori metni. */
export function otherCategoryFor(group) {
  return `${group.title} - ${OTHER_OPTION}`;
}

/** Kategorinin ait olduğu grubu bulur; bulunamazsa null. */
export function getCategoryGroup(category) {
  if (!category) return null;
  const label = formatCategoryLabel(category);

  // "Diğer" her grupta seçenek olduğundan tek başına bir gruba bağlanmaz (yoksa ilk gruba, Ulaşım'a düşer).
  const exact = CATEGORY_GROUPS.find(group =>
    (label !== OTHER_OPTION && group.options.includes(label)) || label.startsWith(`${group.title} - `));
  if (exact) return exact;

  const normalized = label.toLocaleLowerCase('tr-TR');
  return CATEGORY_GROUPS.find(group =>
    normalized === group.title.toLocaleLowerCase('tr-TR') ||
    group.keywords.some(keyword => normalized.includes(keyword))) || null;
}

/** Kategori için ikon ve renk. */
export function getCategoryVisual(category) {
  const group = getCategoryGroup(category);
  return group ? { icon: group.icon, color: group.color } : DEFAULT_VISUAL;
}
