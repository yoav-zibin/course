export async function importPortalSite() {
  // The compatibility loader registers both bundles in embedded previews.
  if(document.getElementById('declarative-spec')){
    await (window as Window & {buildPlayPreviewScripts?:Promise<void>}).buildPlayPreviewScripts;
  }
  return import('../ui/portalSite');
}
