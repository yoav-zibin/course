import React, {useEffect, useRef, useState} from 'react';
import {Button, Row} from './components';
import {historyButtons, HistoryGlyph} from './HistoryGlyph';
import {createMatchHistoryController, historyControls} from './matchHistory';

export type WalkthroughPaint = {
  move: number | null;
  animating: boolean;
  notify: (() => void) | null;
};

type Props = {
  start: number; end: number; index: number; moveCount: number; autoplay: boolean;
  paint: WalkthroughPaint;
  seek: (index: number) => Promise<void>;
  onError: (error: Error) => void;
};

export function WalkthroughRemote(props: Props) {
  const latest = useRef(props);
  latest.current = props;
  const [, render] = useState(0);
  const [history] = useState(() => createMatchHistoryController({
    snapshot: () => {
      const {start, end, index, seek} = latest.current;
      return {
        scope: 'walkthrough', total: end - start, replayIndex: index - start, ready: true,
        replay: async (relative) => {
          const target = relative === null ? end : start + relative;
          if (target !== latest.current.index) await seek(target);
          return target - start;
        },
      };
    },
    onChange: () => render(value => value + 1),
    onError: reason => latest.current.onError(reason),
  }));
  useEffect(() => {
    const {paint, autoplay} = latest.current;
    history.mount();
    const notify = () => {
      const {moveCount, index, start} = latest.current;
      if (paint.move !== null) history.onScene('walkthrough', null, {replay: {index: paint.move - moveCount + index - start}});
      history.onAnimationStateChange('walkthrough', paint.animating);
    };
    paint.notify = notify;
    notify();
    if (autoplay) void history.playPause();
    return () => {paint.notify = null; history.dispose();};
  }, [history]);
  return <Row>{historyButtons(historyControls(history)).map(control =>
    <Button key={control.id} compact secondary testID={control.id} label={control.label}
      icon={<HistoryGlyph kind={control.kind}/>} disabled={control.disabled} onPress={control.onPress}>{null}</Button>
  )}</Row>;
}
