import type {SetStateAction} from 'react';

export function changeChatDraft(rooms:Record<string,string>,roomId:string,change:SetStateAction<string>){
  const current=rooms[roomId]??'';
  const draft=typeof change==='function'?change(current):change;
  if(draft===current)return rooms;
  const next={...rooms};
  if(draft)next[roomId]=draft;
  else delete next[roomId];
  return next;
}
