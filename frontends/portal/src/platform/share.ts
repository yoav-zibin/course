import {Platform, Share} from 'react-native';
export async function shareInvite(url: string, textOnly = false): Promise<'shared' | 'copied' | 'cancelled'> {
  const result = await Share.share(Platform.OS === 'ios' && !textOnly ? {url} : {message: url});
  return result.action === Share.dismissedAction ? 'cancelled' : 'shared';
}
