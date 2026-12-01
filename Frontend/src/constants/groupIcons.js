import { resolveApiUrl } from '../api/client';

// Grup ikonu, Group.Description içinde `group-icon:<key>` önekiyle saklanır.
export const GROUP_ICON_PREFIX = 'group-icon:';

export const GROUP_ICON_OPTIONS = [
  { key: 'travel', label: 'Seyahat', icon: 'airplane', iconSet: 'MaterialCommunityIcons', color: '#5cc8ff' },
  { key: 'home', label: 'Ev', icon: 'home', color: '#ffb347' },
  { key: 'work', label: 'İş', icon: 'briefcase', color: '#8f9bff' },
  { key: 'friends', label: 'Arkadaş', icon: 'users', color: '#00c17c' },
  { key: 'couple', label: 'Partner', icon: 'heart', color: '#ff5c87' },
  { key: 'school', label: 'Okul', icon: 'book-open', color: '#c78cff' },
  { key: 'shopping', label: 'Alışveriş', icon: 'shopping-bag', color: '#ff8f5c' },
  { key: 'event', label: 'Etkinlik', icon: 'music', color: '#ffd166' },
  { key: 'other', label: 'Diğer', icon: 'circle', color: '#b8b8b8' },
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
