import {exclusive,getItem,setItem} from './storage';

// Bounded, account-scoped cosmetic favorites. Never store pictures or API data.
export function shopFavoritesKey(baseUrl:string,userId:string){return `buildplay.shop.favorites.v1.${encodeURIComponent(baseUrl)}.${encodeURIComponent(userId)}`;}
export function parseFavorites(value:string|null):string[]{
  try {const parsed=JSON.parse(value||'[]');return Array.isArray(parsed)?[...new Set(parsed.filter((id:unknown):id is string=>typeof id==='string'&&id.length<180))].slice(0,500):[];}catch{return [];}
}
export async function readShopFavorites(key:string){return parseFavorites(await getItem(key));}
export async function toggleShopFavorite(key:string,id:string){
  return exclusive(key,async()=>{
    const before=await readShopFavorites(key),next=before.includes(id)?before.filter(value=>value!==id):[...before,id].slice(-500);
    await setItem(key,JSON.stringify(next));return next;
  });
}

export type SavedLook={id:string;name:string;cosmeticIds:string[]};
export function shopLooksKey(baseUrl:string,userId:string){return `buildplay.shop.looks.v1.${encodeURIComponent(baseUrl)}.${encodeURIComponent(userId)}`;}
export function parseLooks(value:string|null):SavedLook[]{
  try{const parsed=JSON.parse(value||'[]');if(!Array.isArray(parsed))return [];
    const seen=new Set<string>();
    return parsed.filter(item=>item&&typeof item.id==='string'&&item.id.length<=80&&!seen.has(item.id)&&(seen.add(item.id),true)&&typeof item.name==='string'&&item.name.trim().length>0&&item.name.length<=40&&Array.isArray(item.cosmeticIds)&&item.cosmeticIds.length>0&&item.cosmeticIds.length<=5&&item.cosmeticIds.every((id:unknown)=>typeof id==='string'&&id.length<180)).slice(0,10).map(item=>({id:item.id,name:item.name,cosmeticIds:[...new Set<string>(item.cosmeticIds)]}));
  }catch{return [];}
}
export async function readShopLooks(key:string){return parseLooks(await getItem(key));}
export async function saveShopLook(key:string,look:SavedLook){return exclusive(key,async()=>{
  const next=parseLooks(JSON.stringify([look,...(await readShopLooks(key)).filter(item=>item.id!==look.id)]));await setItem(key,JSON.stringify(next));return next;
});}
export async function removeShopLook(key:string,id:string){return exclusive(key,async()=>{const next=(await readShopLooks(key)).filter(item=>item.id!==id);await setItem(key,JSON.stringify(next));return next;});}
