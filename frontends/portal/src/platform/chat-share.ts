import {randomUUID} from 'expo-crypto';
import {textItems,type DraftItem,type IncomingShare} from './chat-share-types';

export async function readIncomingShare():Promise<IncomingShare|null>{
  const key=new URL(location.href).searchParams.get('incoming');
  if(!key||!/^\/portal\/share\/[a-f0-9-]+\?at=\d+$/.test(key))return null;
  const cache=await caches.open('buildplay-incoming');
  const response=await cache.match(key);
  if(!response)return null;
  // React Native declares a URI-based FormData globally. This browser module
  // receives the DOM implementation from the cached multipart response.
  const form=await response.formData() as unknown as {
    get(name:string):File|string|null; getAll(name:string):(File|string)[];
  };
  const text=[...new Set(['title','text','url'].map(k=>form.get(k)).filter((s):s is string=>typeof s==='string'&&!!s))].join('\n');
  const items=textItems(text);
  for(const file of form.getAll('files'))if(typeof file!=='string')
    items.push({id:randomUUID(),file,name:file.name,mime:file.type,size:file.size});
  return {items,clear:async()=>{await cache.delete(key);}};
}
export async function uploadFile(url:string,headers:Record<string,string>,item:DraftItem){
  const file=item.file??await (await fetch(item.uri!)).blob();
  return fetch(url,{method:'PUT',headers,body:file});
}
