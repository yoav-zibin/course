// Portal themes: the token palettes behind the account theme choice
// (User.theme on the server; "" is the default theme). A theme is only a
// palette: components.tsx holds the live `colors` object every screen
// reads, and applyTheme swaps the palette values and rebuilds the shared
// styles. "gamenight" ports the Game Night skin's tokens (deep ink navy,
// warm gold, cream text) from the feature workspace's gamenight.css.

export interface ThemePalette {
  background: string; surface: string; raised: string; border: string;
  text: string; muted: string; accent: string; ink: string; blue: string;
  purple: string; pink: string; error: string; success: string;
  selectedBackground: string;
}

export const THEME_PALETTES: Record<string, ThemePalette> = {
  '': {
    background: '#10141f', surface: '#171c2a', raised: '#222a3d', border: '#3b4760',
    text: '#eef0f5', muted: '#b8c2d5', accent: '#c6f432', ink: '#10141f', blue: '#70d5ff',
    purple: '#bda8ff', pink: '#ff85b7', error: '#ffaaaa', success: '#c6f432',
    selectedBackground: '#26321c',
  },
  gamenight: {
    background: '#0a0f1e', surface: '#0f1729', raised: '#162138', border: '#2a3a5f',
    text: '#f8f1de', muted: '#bfae8d', accent: '#eaa93c', ink: '#241703', blue: '#6d87b5',
    purple: '#97876a', pink: '#f6c05c', error: '#ff9d9d', success: '#6fce8f',
    selectedBackground: '#2b2110',
  },
};

export const THEME_OPTIONS: {value: string; label: string}[] = [
  {value: '', label: 'Default'},
  {value: 'gamenight', label: 'Game Night'},
];

export function themePalette(key: string | undefined): ThemePalette {
  return THEME_PALETTES[key || ''] || THEME_PALETTES[''];
}
