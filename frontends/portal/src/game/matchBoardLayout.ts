import type {GameRendererProps} from './GameRenderer';
import {BACKGAMMON_GAME_ID} from './backgammonMatchPresentation';

export const CONNECT_FOUR_GAME_ID='e299b14e-480d-44f3-8132-74282a46cebc';
export const CHECKERS_GAME_ID='04aad4ba-8cf6-4dd5-8d65-9dead4dab5ee';
export const CHESS_GAME_ID='5ceeb4a4-da2f-4218-884e-d485968d9c78';
export const FOUR_PLAYER_CHESS_GAME_ID='9ec4c247-3a06-4099-a529-7912e53f31fa';
export const MONOPOLY_CITY_GAME_ID='1a94829a-e417-4c3f-b344-c6581412dcb7';
export const MEHEN_GAME_ID='da9757af-4ab4-4e8e-88ae-eb06f1cec5b5';
const WAR_GAME_ID='12f59de6-21d0-4d89-a6ab-3c50345d5b68';
export const POKER_GAME_ID='52558ab7-e15e-4295-832a-31088ccd2ad1';

export function fillsMatchLandscape(gameId:string|undefined,width:number,height:number) {
  return (gameId===CHESS_GAME_ID||gameId===BACKGAMMON_GAME_ID)&&width>height&&height<600;
}

const chessPresentation:NonNullable<GameRendererProps['boardPresentation']>={
  presentScene:(scene,message)=>{
    const strings=message.strings as Record<string,string>|undefined;
    return {...scene,labels:scene.labels?.filter(label=>label.id!=='title'),
      controls:scene.controls?.filter(control=>control.label!==(strings?.text_20||'Resign'))};
  },
  showSelectionFooter:false,
  animateOwnPaths:true,
};
const chessLandscapePresentation={...chessPresentation,visibleBoard:()=>true};
export const chessMatchPresentation=(landscape:boolean)=>landscape?chessLandscapePresentation:chessPresentation;

const fourPlayerChessMatchPresentation:NonNullable<GameRendererProps['boardPresentation']>={
  presentScene:(scene,message,previousScene,previousMessage)=>{
    const view=message.view&&typeof message.view==='object'&&!Array.isArray(message.view)
      ? message.view as Record<string,unknown> : null;
    const lastMove=view?.lastMove;
    if(!previousScene||!previousMessage||message.replay||previousMessage.replay||
      !Number.isSafeInteger(message.move_count)||message.move_count!==previousMessage.move_count!+1||
      !Number.isInteger(message.last_move_player_index)||!lastMove||typeof lastMove!=='object'||Array.isArray(lastMove))return scene;
    const move=lastMove as Record<string,unknown>;
    const {fr,fc,tr,tc}=move;
    const valid=[fr,fc,tr,tc].every(value=>Number.isInteger(value)&&Number(value)>=0&&Number(value)<14);
    if(!valid)return scene;
    const at=(r:number,c:number)=>(piece:{id:string;board:string;position:{x:number;y:number}|{cell:string}})=>
      piece.board==='main'&&'x' in piece.position&&piece.position.x===21+c*42&&piece.position.y===21+r*42;
    const from=previousScene.pieces?.find(piece=>/^piece_\d+_\d+$/.test(piece.id)&&at(Number(fr),Number(fc))(piece));
    const to=scene.pieces?.find(piece=>/^piece_\d+_\d+$/.test(piece.id)&&at(Number(tr),Number(tc))(piece));
    if(!from||!to||from.id===to.id)return scene;
    return {...scene,pieces:scene.pieces?.map(piece=>piece.id===to.id?{...piece,id:from.id}:piece)};
  },
  pieceTypeOverrides:{
    seat_0:{shape:'circle',width:38,height:38,font_size:30,border_color:'#7f1d1d'},
    seat_1:{shape:'circle',width:38,height:38,font_size:30,border_color:'#1e3a8a'},
    seat_2:{shape:'circle',width:38,height:38,font_size:30,border_color:'#14532d'},
    seat_3:{shape:'circle',width:38,height:38,font_size:30,border_color:'#581c87'},
  },
  animateOwnPaths:true,
};

export const checkersMatchPresentation:NonNullable<GameRendererProps['boardPresentation']>={
  presentScene:scene=>({...scene,labels:[]}),
  showSelectionFooter:false,
  animateOwnPaths:true,
};

export const connectFourMatchPresentation:NonNullable<GameRendererProps['boardPresentation']>={
  presentScene:scene=>scene,
  animateOwnPaths:true,
};

const monopolyCityMatchPresentation:NonNullable<GameRendererProps['boardPresentation']>={
  presentScene:scene=>scene,
  animateOwnPaths:true,
};

const pokerMatchPresentation:NonNullable<GameRendererProps['boardPresentation']>={
  presentScene:scene=>scene,
  controlsBelowBoard:true,
  showSelectionFooter:false,
};

const matchPresentationWithoutSelectionFooter:NonNullable<GameRendererProps['boardPresentation']>={
  presentScene:scene=>scene,
  showSelectionFooter:false,
};

export function matchBoardPresentation(gameId:string,landscape:boolean) {
  switch(gameId) {
    case CHESS_GAME_ID: return chessMatchPresentation(landscape);
    case FOUR_PLAYER_CHESS_GAME_ID: return fourPlayerChessMatchPresentation;
    case CHECKERS_GAME_ID: return checkersMatchPresentation;
    case CONNECT_FOUR_GAME_ID: return connectFourMatchPresentation;
    case MONOPOLY_CITY_GAME_ID: return monopolyCityMatchPresentation;
    case MEHEN_GAME_ID:
    case WAR_GAME_ID: return matchPresentationWithoutSelectionFooter;
    case POKER_GAME_ID: return pokerMatchPresentation;
  }
}
