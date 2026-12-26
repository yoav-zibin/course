import {importPortalSite} from './portalSiteImport.web';

export async function loadPhoneLogin() {
  return (await importPortalSite()).phoneLogin();
}
