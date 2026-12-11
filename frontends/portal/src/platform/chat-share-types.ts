import {randomUUID} from 'expo-crypto';

export const MAX_CHAT_ATTACHMENT_BYTES=32*1024*1024;

export type DraftItem = {id:string; text?:string; uri?:string; file?:File; name?:string; mime?:string; size?:number};
export type IncomingShare = {items:DraftItem[]; clear:()=>Promise<void>};

export function textItems(text:string):DraftItem[]{
  const characters=Array.from(text.trim());
  const items:DraftItem[]=[];
  for(let i=0;i<characters.length;i+=2000){
    const part=characters.slice(i,i+2000).join('').trim();
    if(part)items.push({id:randomUUID(),text:part});
  }
  return items;
}
