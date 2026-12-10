import {copyText,t} from '../platform/i18n';
import type {Player,PortalState} from './types';

export function matchPlayerLabel(player: Player, portal: Pick<PortalState,'account'|'profiles'|'network'>): string {
  if(player.name)return player.name;
  const userId=player.user_id;
  if(userId){
    const name=portal.profiles[userId]?.display_name||(
      userId===portal.account?.id||userId===portal.account?.canonical_user_id?portal.account?.display_name:undefined
    );
    if(name)return name;
    if(portal.network&&player.kind==='human'&&player.active!==false)return t('ui.state.loading',{},'Loading…');
  }
  return copyText(player.kind==='computer'?'Computer {v0}':'Player {v0}',{v0:player.player_index+1});
}
