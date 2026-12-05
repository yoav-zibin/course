export const IDENTITY_VIEW = "\nObject.defineProperty(game, 'viewFor', {value: function (state) { return state; }});\n";
export const PUBLIC_PROJECTION = '\n\n// Derive the viewer’s presentation from the public rules state.\n';

export function publicProjection(uiCode) {
  const index = uiCode?.indexOf(PUBLIC_PROJECTION) ?? -1;
  return index < 0 ? '' : uiCode.slice(index);
}
