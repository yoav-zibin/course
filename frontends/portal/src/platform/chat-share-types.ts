export type DraftItem = {id:string; text?:string; uri?:string; file?:File; name?:string; mime?:string; size?:number};
export type IncomingShare = {items:DraftItem[]; clear:()=>Promise<void>};
