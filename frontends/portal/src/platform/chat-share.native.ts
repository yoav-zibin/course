import {getSharedPayloads,getResolvedSharedPayloadsAsync,clearSharedPayloads} from 'expo-sharing';
import {File as NativeFile} from 'expo-file-system';
import {fetch as nativeFetch} from 'expo/fetch';
import {randomUUID} from 'expo-crypto';
import {textItems,type DraftItem,type IncomingShare} from './chat-share-types';

export async function readIncomingShare():Promise<IncomingShare|null>{
  const raw=getSharedPayloads();
  if(!raw.length)return null;
  const resolved=raw.some(p=>p.shareType!=='text'&&p.shareType!=='url')?await getResolvedSharedPayloadsAsync():[];
  const items=raw.flatMap((p,i):DraftItem[]=>{
    if(p.shareType==='text'||p.shareType==='url')return textItems(p.value);
    const file=resolved[i];
    if(!file?.contentUri)throw new Error('Unable to read the shared file.');
    return [{id:randomUUID(),uri:file.contentUri,name:file.originalName||'Attachment',mime:file.contentMimeType||p.mimeType,size:file.contentSize??undefined}];
  });
  return {items,clear:async()=>{clearSharedPayloads();}};
}
export function uploadFile(url:string,headers:Record<string,string>,item:DraftItem){
  return nativeFetch(url,{method:'PUT',headers,body:new NativeFile(item.uri!)});
}
