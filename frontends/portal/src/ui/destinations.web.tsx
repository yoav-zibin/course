import React,{useEffect,useState} from 'react';
import {ActivityIndicator} from 'react-native';
import {afterPaint,markWebStartupPaint} from '../platform/startup-paint';
import {importPortalSite} from '../platform/portalSiteImport.web';
import {installWebApp} from './webApp';
import type {destinations} from './site';

type Site=typeof destinations;
let site:Site|undefined;
let loading:Promise<Site>|undefined;

function loadSite() {
  return loading??=importPortalSite().then(module=>{
    site=module.destinations;
    performance.mark('buildplay-site-ready');
    return site;
  }).catch(error=>{
    loading=undefined;
    throw error;
  });
}

export function warmSiteAfterLogin() {
  // Effects can run before the browser paints. Wait for a frame containing
  // the enabled login controls, then start the download without remounting them.
  return afterPaint(()=>{
    markWebStartupPaint('login');
    // Registration precaches both scripts after the deferred download.
    void loadSite().then(installWebApp).catch(()=>{}); // A real navigation will retry.
  });
}

function useSite(needed:boolean):Site|null {
  const [loaded,setLoaded]=useState<Site|undefined>(site);
  const [failure,setFailure]=useState<Error>();
  useEffect(()=>{
    if(!needed||loaded)return;
    if(site){setLoaded(site);return;}
    let active=true;
    void loadSite().then(result=>{if(active)setLoaded(result);},error=>{if(active)setFailure(error);});
    return ()=>{active=false;};
  },[needed,loaded]);
  if(needed&&failure&&!site)throw failure;
  return needed ? loaded??site??null : null;
}

export function useDestinations(needed:boolean) {
  const loaded=useSite(needed);
  useEffect(()=>{if(loaded)installWebApp();},[loaded]);
  return loaded;
}

// Account forms can use the phone picker outside the running Portal.
export function usePhoneLogin(needed:boolean) {
  return useSite(needed);
}

export function EmbeddedPreview({element}:{element:HTMLElement}) {
  const Host=useSite(true)?.EmbeddedGameHost;
  return Host?<Host spec={JSON.parse(element.textContent||'null')}/>:<ActivityIndicator/>;
}
