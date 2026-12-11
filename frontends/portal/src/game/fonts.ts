import type {GameFont} from './types';

/* A game may opt its scene text into a host-owned font family:
 * `font: {family: 'rounded' | 'sans'}` on the spec. Absent means exactly
 * what it always meant — no fontFamily at all, so existing games keep the
 * platform default their geometry was estimated against. The game never
 * names a real typeface: each platform maps the choice to fonts it already
 * ships, so nothing is downloaded, bundled or licensed, and an unknown
 * name can never reach a renderer.
 *
 * Web gets a stack. Native fontFamily is one name, and the names below are
 * the ones the installed renderers actually resolve: iOS SVG text goes
 * through React Native's legacy RCTFont, which knows real families like
 * Arial Rounded MT Bold but not the `ui-rounded` design keyword (that one
 * is only in the newer text layout manager, and an unknown family there
 * quietly becomes the plain system font). Android ships no rounded system
 * face, so rounded is honestly its sans there rather than a casual OEM
 * face whose widths nobody estimated. */
const WEB: Record<GameFont['family'], string> = {
  rounded: 'ui-rounded, "SF Pro Rounded", "Hiragino Maru Gothic ProN", Quicksand, Nunito, '
    + '"Baloo 2", "Arial Rounded MT Bold", "Comic Sans MS", "Chalkboard SE", system-ui, sans-serif',
  sans: 'system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", sans-serif',
};
const NATIVE: Record<string, Record<GameFont['family'], string>> = {
  ios: {rounded: 'Arial Rounded MT Bold', sans: 'System'},
  android: {rounded: 'sans-serif', sans: 'sans-serif'},
};

/** The fontFamily for a game's scene text, or undefined — the historical
 * default, untouched — when the game did not opt in. */
export function sceneFontFamily(font: GameFont | undefined, platform: string): string | undefined {
  if (!font) return undefined;
  return (NATIVE[platform] ?? WEB)[font.family];
}
