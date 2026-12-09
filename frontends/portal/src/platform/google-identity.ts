let loading: Promise<void> | undefined;

export function loadGoogleIdentity(feature: 'id' | 'oauth2'): Promise<void> {
  if ((window as any).google?.accounts?.[feature]) return Promise.resolve();
  return loading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      loading = undefined;
      script.remove();
      reject(new Error('Could not load Google sign-in. Check your connection.'));
    };
    document.head.appendChild(script);
  });
}
