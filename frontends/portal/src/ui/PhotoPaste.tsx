import React from 'react';
import type {DraftItem} from '../platform/chat-share-types';

export interface PhotoPasteProps {
  children:React.ReactNode;
  onPhoto:(image:Omit<DraftItem,'id'>)=>void;
  onError:()=>void;
}

export function PhotoPaste({children}:PhotoPasteProps) {
  return <>{children}</>;
}
