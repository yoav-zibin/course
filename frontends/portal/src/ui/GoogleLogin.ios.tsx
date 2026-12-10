import {requireNativeViewManager, requireOptionalNativeModule} from 'expo-modules-core';
import React, {useRef, useState} from 'react';
import {View,type ViewProps} from 'react-native';
import {copyText} from '../platform/i18n';
import {Button,LoadingSpinner,colors} from './components';
import type {GoogleLoginProps} from './GoogleLogin';

const native = requireOptionalNativeModule<{
  isConfigured(): boolean;
  signIn(serverClientId: string): Promise<string | null>;
}>('PortalGoogleSignIn');
const GoogleButton = native?.isConfigured()
  ? requireNativeViewManager<ViewProps & {enabled: boolean; onPress: () => void}>('PortalGoogleSignIn')
  : null;

export default function GoogleLogin({clientId, onNativeLogin, onBrowserLogin}: GoogleLoginProps) {
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  if (!GoogleButton || !native) {
    return <Button secondary onPress={onBrowserLogin}>{copyText('Continue with a verified login in your browser')}</Button>;
  }
  return <View style={{flexDirection:'row',alignItems:'center',gap:12}}><GoogleButton style={{height:48,flex:1}} enabled={!busy} onPress={async () => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      await onNativeLogin(() => native.signIn(clientId).catch(() => {
        throw new Error(copyText('Google sign-in could not be completed. Try again.'));
      }));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }}/>{busy&&<LoadingSpinner color={colors.accent}/>}</View>;
}
