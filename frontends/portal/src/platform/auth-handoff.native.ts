// Native apps receive sign-in results through the app session flow, not the
// web handoff page, so there is nothing to subscribe to or pick up here.
export function subscribeAuthHandoff(_baseUrl: string, _onAuth: (auth: any) => void): () => void {
  return () => {};
}

export async function takeStoredAuthResponse(): Promise<any | null> {
  return null;
}

export function takeOAuthLinkResult(): {provider:string;ticket:string} | null {
  return null;
}
