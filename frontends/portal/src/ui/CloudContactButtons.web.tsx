import React, {useEffect, useState} from 'react';
import {BrowserCacheLocation, PublicClientApplication} from '@azure/msal-browser';
import {loadGoogleIdentity} from '../platform/google-identity';
import {readCloudContacts} from '../platform/cloud-contacts';
import {Button, Notice} from './components';
import type {CloudContactProps} from './CloudContactButtons';

const googleScope = 'https://www.googleapis.com/auth/contacts.readonly';

function googleToken(clientId: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const oauth = (window as any).google.accounts.oauth2;
    oauth.initTokenClient({
      client_id: clientId, scope: googleScope, include_granted_scopes: false,
      callback: (result: {access_token?: string; error?: string}) => {
        if (result.access_token && oauth.hasGrantedAllScopes(result, googleScope)) resolve(result.access_token);
        else reject(new Error('Google contact access was not granted.'));
      },
      error_callback: () => reject(new Error('Google authorization did not finish. Please try again.')),
    }).requestAccessToken();
  });
}

export default function CloudContactButtons({googleId, outlookId, onImport, busy}: CloudContactProps) {
  const [googleReady, setGoogleReady] = useState(false);
  const [outlook, setOutlook] = useState<PublicClientApplication>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setGoogleReady(false);
    setOutlook(undefined);
    setFailed(false);
    const onError = () => { if (active) setFailed(true); };
    if (googleId) void loadGoogleIdentity('oauth2').then(() => active && setGoogleReady(true)).catch(onError);
    if (outlookId) {
      const client = new PublicClientApplication({
        auth: {clientId: outlookId, authority: 'https://login.microsoftonline.com/common',
          redirectUri: location.origin + '/static/outlook-contacts.html'},
        cache: {cacheLocation: BrowserCacheLocation.MemoryStorage},
      });
      void client.initialize().then(() => active && setOutlook(client)).catch(onError);
    }
    return () => {active = false;};
  }, [googleId, outlookId, attempt]);

  return <>
    {googleId && <Button compact secondary disabled={busy || !googleReady} onPress={() => onImport(async () =>
      readCloudContacts('Google', await googleToken(googleId)))}>Import Google contacts</Button>}
    {outlookId && <Button compact secondary disabled={busy || !outlook} onPress={() => onImport(async () => {
      const result = await outlook!.acquireTokenPopup({scopes: ['https://graph.microsoft.com/Contacts.Read'], prompt: 'select_account'});
      try {return await readCloudContacts('Outlook', result.accessToken);}
      finally {await outlook!.clearCache();}
    })}>Import Outlook contacts</Button>}
    {failed && <><Notice error>Could not load contact import.</Notice><Button compact secondary onPress={() => setAttempt(n => n + 1)}>Retry</Button></>}
  </>;
}
