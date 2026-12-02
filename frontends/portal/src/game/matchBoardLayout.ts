import type {GameRendererProps} from './GameRenderer';
import {BACKGAMMON_GAME_ID} from './backgammonMatchPresentation';

export const CONNECT_FOUR_GAME_ID='e299b14e-480d-44f3-8132-74282a46cebc';
export const CHECKERS_GAME_ID='04aad4ba-8cf6-4dd5-8d65-9dead4dab5ee';
export const CHESS_GAME_ID='5ceeb4a4-da2f-4218-884e-d485968d9c78';
export const MONOPOLY_CITY_GAME_ID='1a94829a-e417-4c3f-b344-c6581412dcb7';
export const MEHEN_GAME_ID='da9757af-4ab4-4e8e-88ae-eb06f1cec5b5';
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
};

const mehenMatchPresentation:NonNullable<GameRendererProps['boardPresentation']>={
  presentScene:scene=>scene,
  showSelectionFooter:false,
};

export function matchBoardPresentation(gameId:string,landscape:boolean) {
  switch(gameId) {
    case CHESS_GAME_ID: return chessMatchPresentation(landscape);
    case CHECKERS_GAME_ID: return checkersMatchPresentation;
    case CONNECT_FOUR_GAME_ID: return connectFourMatchPresentation;
    case MONOPOLY_CITY_GAME_ID: return monopolyCityMatchPresentation;
    case MEHEN_GAME_ID: return mehenMatchPresentation;
    case POKER_GAME_ID: return pokerMatchPresentation;
  }
}
