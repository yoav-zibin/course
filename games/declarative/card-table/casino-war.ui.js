const ranks = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const assetSuits = [0, 1, 3, 2];
const high = card => card.rank === 1 ? 14 : card.rank;

var gameUI = {
  reduce(message) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = state.strings;
    const active = state.status === 'ongoing' && !state.replay &&
      state.acting_for_player_index === 0 && view.phase !== 'over';
    const opening = view.phase === 'deal';
    const finished = view.phase === 'over';
    const action = opening ? strings.deal : strings.next;
    const pieces = [];
    const controls = active ? [{id: 'deal-hand', kind: 'button', label: action}] : [];
    const label = (id, type, text, x, y) => pieces.push({
      id, type, board: 'table', position: {x, y}, text, actions: []
    });
    const textCount = (key, count) => strings[key].replace('{count}', String(count));

    label('round', 'heading', textCount('hand', Math.max(1, view.round)), 210, 25);
    let status = strings.waiting;
    if (finished) {
      status = view.playerWins > view.dealerWins ? strings.match_win :
        view.playerWins < view.dealerWins ? strings.match_loss : strings.match_draw;
    } else if (state.replay) {
      status = strings.replay;
    } else if (active) {
      status = strings.your_turn;
    }
    label('status', 'heading', status, 210, 58);
    label('player-label', 'column', strings.you, 90, 96);
    label('dealer-label', 'column', strings.dealer, 330, 96);

    if (!finished) {
      pieces.push({
        id: 'stock', type: 'deck-art', asset: 'deck-stack', board: 'table',
        position: {x: 210, y: 177}, actions: active ? ['tap'] : [],
        aria_label: active ? action : strings.deck
      });
    }
    const cards = [['player', view.playerCard, 90], ['dealer', view.dealerCard, 330]];
    for (const [seat, card, x] of cards) {
      pieces.push({
        id: seat + '-' + view.round, type: 'card', board: 'table',
        asset: card ? 'face-' + ranks[card.rank - 1] + '-' + assetSuits[card.suit] : 'card_back',
        position: {x, y: 177}, opacity: card ? 1 : 0.35, actions: []
      });
    }

    label('player-score', 'column', textCount('wins', view.playerWins), 90, 260);
    label('tie-score', 'column', textCount('ties', view.ties), 210, 260);
    label('dealer-score', 'column', textCount('wins', view.dealerWins), 330, 260);

    let result = strings.ace_high;
    if (view.playerCard && view.dealerCard) {
      const player = high(view.playerCard);
      const dealer = high(view.dealerCard);
      result = player > dealer ? strings.hand_win : player < dealer ? strings.hand_loss : strings.hand_tie;
    }
    label('result', 'feedback', result, 210, 297);

    const out = {scene: {pieces, controls}};
    if (active && event?.type === 'tap' && (event.id === 'stock' || event.id === 'deal-hand')) {
      out.make_move = {kind: opening ? 'deal' : 'next'};
    }
    if (message.type === 'state_changed' && view.last_move) {
      const reveal = ([seat]) => [{
        piece_id: seat + '-' + view.round,
        from: {position: {x: 210, y: 177}, opacity: 0},
        duration_ms: 260
      }];
      const feedback = ['result', 'player-score', 'dealer-score', 'tie-score'];
      if (finished) feedback.push('status');
      out.timeline = {
        key: 'casino-hand-' + view.round,
        steps: [...cards.map(reveal), feedback.map(piece_id => ({
          piece_id, from: {opacity: 0}, duration_ms: 140
        }))]
      };
    }
    return out;
  },
  getLastMoveAnimations() {
    return [];
  }
};
