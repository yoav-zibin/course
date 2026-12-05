import {requireOptionalNativeModule} from 'expo-modules-core';
import React, {useRef, useState} from 'react';
import {Image, Pressable} from 'react-native';
import {copyText} from '../platform/i18n';
import {Button,LoadingSpinner,colors} from './components';
import type {GoogleLoginProps} from './GoogleLogin';

const native = requireOptionalNativeModule<{
  signIn(serverClientId: string): Promise<string | null>;
}>('PortalGoogleSignIn');

export default function GoogleLogin({clientId, onNativeLogin, onBrowserLogin}: GoogleLoginProps) {
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [showBrowser, setShowBrowser] = useState(!native);

  async function signIn() {
    if (!native || pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      await onNativeLogin(() => native.signIn(clientId).catch(() => {
        setShowBrowser(true);
        throw new Error(copyText('Google sign-in could not be completed. Try again.'));
      }));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <>
    {native && <Pressable
      accessibilityRole="button"
      accessibilityLabel={copyText('Sign in with Google')}
      accessibilityState={{disabled: busy, busy}}
      disabled={busy}
      onPress={signIn}
      style={({pressed}) => ({minHeight: 48, alignSelf: 'flex-start', justifyContent: 'center', alignItems:'center', flexDirection:'row', gap:12, opacity: busy || pressed ? 0.65 : 1})}
    >
      <Image
        source={require('../../assets/google-sign-in-android.png')}
        style={{width: 180, height: 40}}
        accessible={false}
      />
      {busy&&<LoadingSpinner decorative color={colors.accent}/>}
    </Pressable>}
    {showBrowser && <Button secondary disabled={busy} onPress={onBrowserLogin}>
      {copyText('Continue with Google in your browser')}
    </Button>}
  </>;
}
