import React from 'react';
import type {PhotoPasteProps} from './PhotoPaste';

export function PhotoPaste({children,onPhoto}:PhotoPasteProps) {
  return <div style={{display:'flex',flex:1,minWidth:120}} onPaste={event=>{
    const photos=Array.from(event.clipboardData.files).filter(file=>file.type.startsWith('image/'));
    if(!photos.length)return;
    event.preventDefault();
    for(const file of photos)onPhoto({name:file.name||'Pasted photo',file,mime:file.type,size:file.size});
  }}>{children}</div>;
}
