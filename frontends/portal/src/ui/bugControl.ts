import {copyText} from '../platform/i18n';
import type {MatchHistoryControls} from './matchHistory';
export type BugButtonProps={
  onMenuPress?:()=>void;
  menuExpanded?:boolean;
  history?:MatchHistoryControls;
  matchStatus?:string;
  focused?:boolean;
  onToggleFocus?:()=>void;
};
export const focusButtonLabel=(focused:boolean)=>copyText(focused?'Exit full screen':'Full screen');
let open=()=>{};
export const bugButtonLabel=()=>copyText('Report a bug or request a feature');
export function configureBugControl(callback:()=>void) {open=callback;return()=>{if(open===callback)open=()=>{};};}
export function openBugReport(){open();}
