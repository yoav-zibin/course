import {
  AUTH_RESPONSE_STORAGE_KEY,
  authFromHandoffMessage,
  authFromStorageValue,
} from '../core/feature-bundle';
import {getItem, removeItem} from './storage';

// Web delivery for OAuth and magic link sign-in. The server callback page
// posts the session to its opener and also leaves it in shared device storage, then
// navigates to the portal. Listen for the message and pick up the stored
// copy on load; both paths hand the same AuthResponse to the caller.
export function subscribeAuthHandoff(baseUrl: string, onAuth: (auth: any) => void): () => void {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return () => {};
  const receive = (event: MessageEvent) => {
    const auth = authFromHandoffMessage(event.data, event.origin, baseUrl);
    if (auth) onAuth(auth);
  };
  window.addEventListener('message', receive);
  return () => window.removeEventListener('message', receive);
}

export async function takeStoredAuthResponse(): Promise<any | null> {
  try {
    const raw = await getItem(AUTH_RESPONSE_STORAGE_KEY);
    if (raw) await removeItem(AUTH_RESPONSE_STORAGE_KEY);
    return authFromStorageValue(raw);
  } catch {
    return null;
  }
}
