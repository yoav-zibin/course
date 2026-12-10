const OLD_MAID_STRINGS = {"title": "Old Maid", "server_message_1": "game over", "server_message_2": "not your turn", "server_message_3": "pick an opponent card", "server_message_4": "invalid opponent", "server_message_5": "invalid card", "seat": "Seat {number}", "seat_count": "{name} · {count}", "opening": "Starting pairs cleared", "your_turn": "Your turn", "turn": "Waiting for {name}", "replay": "Replay", "draw_from": "Pick a card from {name}", "draw_card": "Card {number} from {name}", "your_hand": "Your hand · {count}", "you_paired": "You drew {card} and cleared a pair", "you_drew": "You kept {card}", "paired": "{name} cleared a pair", "drew": "{name} kept the card", "you_lose": "You hold the Old Maid", "loser": "{name} holds the Old Maid", "you_safe": "Your hand is empty. You’re safe.", "others_safe": "Everyone else is safe", "finished": "Round complete"};

function cardFace(card) {
    const rank = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'][card % 13];
    const suit = Math.floor(card / 13);
    return {text: rank + ['♣', '♦', '♠', '♥'][suit], type: suit % 2 ? 'red-card' : 'black-card'};
}

var gameUI = {
    reduce(message) {
        const isEvent = message.type === 'ui_event';
        const m = isEvent ? message.state_changed : message;
        const v = m.view || m.state || {};
        const strings = m.strings || {};
        const t = (key, args = {}) => (strings[key] || OLD_MAID_STRINGS[key])
            .replace(/\{(\w+)\}/g, (_, field) => args[field]);
        const pieces = [];
        const scene = {pieces, labels: [], controls: [], targets: []};
        const player = m.acting_for_player_index ?? m.my_player_index;
        const over = v.done || m.status === 'over';
        const counts = v.counts || [];
        const name = (seat, limit = 18) => {
            const p = (m.players || []).find(entry => entry.player_index === seat);
            const chars = Array.from(p?.name || p?.display_name || t('seat', {number: seat + 1}));
            const width = char => /[\u2e80-\u9fff\uac00-\ud7ff\uff01-\uff60]|\p{Extended_Pictographic}/u.test(char) ? 2 : 1;
            if (chars.reduce((total, char) => total + width(char), 0) <= limit) return chars.join('');
            let shown = '';
            let remaining = limit - 1;
            for (const char of chars) {
                remaining -= width(char);
                if (remaining < 0) break;
                shown += char;
            }
            return shown + '…';
        };
        const piece = (id, type, x, y, extra) => pieces.push({
            id, type, board: 'table', position: {x, y}, ...extra,
        });
        const label = (id, type, text, y, x = 240) => piece(id, type, x, y, {text});
        const grid = (count, top, add) => {
            for (let i = 0; i < count; i++) {
                const row = Math.floor(i / 7);
                const columns = Math.min(7, count - row * 7);
                add(i, 240 + (i % 7 - (columns - 1) / 2) * 64, top + row * 74);
            }
        };
        const face = (id, card, x, y) => {
            const {type, text} = cardFace(card);
            piece(id, type, x, y, {text, aria_label: text});
        };

        counts.forEach((count, seat) => {
            const type = !over && seat === v.turn ? 'seat-active' : 'seat-label';
            label('seat-' + seat, type, t('seat_count', {name: name(seat, 8), count}),
                22 + Math.floor(seat / 4) * 27, 60 + (seat % 4) * 120);
        });

        const legal = !over && !m.replay && m.status === 'ongoing'
            && m.acting_for_player_index === v.turn && Number.isInteger(v.turn);
        const target = legal ? (v.legalTargets || [])[0] : undefined;
        const draw = v.lastDraw;
        if (draw) {
            const privateCard = Number.isInteger(draw.card) ? cardFace(draw.card).text : null;
            const key = privateCard ? (draw.paired ? 'you_paired' : 'you_drew')
                : (draw.paired ? 'paired' : 'drew');
            label('feedback', 'detail', t(key, {name: name(draw.seat), card: privateCard}), 114);
        } else if (!over) {
            label('feedback', 'detail', t('opening'), 114);
        }

        if (over) {
            const hasLoser = Number.isInteger(v.loser);
            const result = hasLoser
                ? player === v.loser ? t('you_lose') : t('loser', {name: name(v.loser)})
                : t('finished');
            label('status', 'status', result, 82);
            if (Number.isInteger(v.finalCard)) face('old-maid', v.finalCard, 240, 204);
            if (hasLoser) {
                label('safe', 'detail', Number.isInteger(player) && player !== v.loser
                    ? t('you_safe') : t('others_safe'), 269);
            }
            return {scene};
        }

        const hasTurn = Number.isInteger(v.turn);
        label('status', 'status', m.replay ? t('replay')
            : target !== undefined ? t('your_turn')
            : hasTurn ? t('turn', {name: name(v.turn)}) : t('opening'), 82);

        if (target !== undefined) {
            label('draw-source', 'heading', t('draw_from', {name: name(target)}), 145);
        } else if (hasTurn && !m.replay && Number.isInteger(player) && counts[player] === 0) {
            label('draw-source', 'heading', t('you_safe'), 145);
        }
        let make_move;
        if (target !== undefined) {
            grid(counts[target], 194, (slot, x, y) => {
                const id = 'draw-' + target + '-' + slot;
                piece(id, 'back', x, y, {
                    face: 'back', actions: ['tap'],
                    aria_label: t('draw_card', {name: name(target), number: slot + 1}),
                });
                if (isEvent && message.event.type === 'tap' && message.event.id === id) {
                    make_move = {target, cardIndex: slot};
                }
            });
        }

        if (Number.isInteger(player)) {
            const cards = (v.hand || []).slice().sort((a, b) => a % 13 - b % 13);
            const top = target === undefined ? 225 : counts[target] > 7 ? 375 : 300;
            label('hand-title', 'heading', t('your_hand', {count: cards.length}), top - 48);
            grid(cards.length, top, (i, x, y) => face('hand-' + cards[i], cards[i], x, y));
        }
        return make_move === undefined ? {scene} : {scene, make_move};
    },
};
