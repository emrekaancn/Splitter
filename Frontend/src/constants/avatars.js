import { theme } from '../theme.js';

// Avatar anahtarları — Backend/Controllers/AuthController.cs AllowedAvatarKeys ile aynı tutulmalı.
export const AVATAR_OPTIONS = [
  { key: 'smiley-mint', icon: 'smiley', color: theme.avatar.mint },
  { key: 'wink-coral', icon: 'smiley-wink', color: theme.avatar.coral },
  { key: 'headphones-blue', icon: 'headphones', color: theme.avatar.blue },
  { key: 'coffee-amber', icon: 'coffee', color: theme.avatar.amber },
  { key: 'rocket-violet', icon: 'rocket', color: theme.avatar.violet },
  { key: 'flower-pink', icon: 'flower', color: theme.avatar.pink },
  { key: 'game-lime', icon: 'game-controller', color: theme.avatar.lime },
  { key: 'planet-cyan', icon: 'planet', color: theme.avatar.cyan },
  { key: 'ghost-lilac', icon: 'ghost', color: theme.avatar.lilac },
  { key: 'mountain-sky', icon: 'mountains', color: theme.avatar.sky },
  { key: 'palette-orange', icon: 'palette', color: theme.avatar.orange },
  { key: 'lightning-yellow', icon: 'zap', color: theme.avatar.yellow },
];

export function getAvatarOption(key) {
  return AVATAR_OPTIONS.find(option => option.key === key) || AVATAR_OPTIONS[0];
}
