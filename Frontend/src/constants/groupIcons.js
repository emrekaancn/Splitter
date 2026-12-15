import { resolveApiUrl } from '../api/client';
import { theme } from '../theme.js';

const { palette } = theme;

// Grup ikonu, Group.Description içinde `group-icon:<key>` önekiyle saklanır.
export const GROUP_ICON_PREFIX = 'group-icon:';

export const GROUP_ICON_OPTIONS = [
  { key: 'travel', label: 'Seyahat', icon: 'airplane', iconSet: 'MaterialCommunityIcons', color: palette.sky },
  { key: 'home', label: 'Ev', icon: 'home', color: palette.amber },
  { key: 'work', label: 'İş', icon: 'briefcase', color: palette.periwinkle },
  { key: 'friends', label: 'Arkadaş', icon: 'users', color: palette.green400 },
  { key: 'couple', label: 'Partner', icon: 'heart', color: palette.rose },
  { key: 'school', label: 'Okul', icon: 'book-open', color: palette.lilac },
  { key: 'shopping', label: 'Alışveriş', icon: 'shopping-bag', color: palette.coral },
  { key: 'event', label: 'Etkinlik', icon: 'music', color: palette.sun },
  { key: 'other', label: 'Diğer', icon: 'circle', color: palette.gray200 },
];

const DEFAULT_GROUP_ICON = GROUP_ICON_OPTIONS[3];

/** Grubun ikon seçeneğini döner: önce kayıtlı ikon, yoksa grup adından tahmin. */
export function getGroupIconOption(group) {
  const description = group?.description || group?.Description || '';
  if (description.startsWith(GROUP_ICON_PREFIX)) {
    const key = description.replace(GROUP_ICON_PREFIX, '');
    return GROUP_ICON_OPTIONS.find(option => option.key === key) || DEFAULT_GROUP_ICON;
  }

  const name = (group?.name || group?.Name || '').toLocaleLowerCase('tr-TR');
  if (/(tatil|seyahat|gezi|trip|travel|uçak|otel|italya)/.test(name)) return GROUP_ICON_OPTIONS[0];
  if (/(ev|home|kira|apartman|oda)/.test(name)) return GROUP_ICON_OPTIONS[1];
  if (/(iş|work|ofis|office|şirket|ekip)/.test(name)) return GROUP_ICON_OPTIONS[2];
  if (/(okul|school|ders|kurs)/.test(name)) return GROUP_ICON_OPTIONS.find(option => option.key === 'school');
  return DEFAULT_GROUP_ICON;
}

export function getGroupPhotoUri(group) {
  const photoUrl = group?.photoUrl || group?.PhotoUrl;
  return photoUrl ? resolveApiUrl(photoUrl) : null;
}
