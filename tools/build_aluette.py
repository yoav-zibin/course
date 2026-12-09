"""Build the Aluette authoring package from the rules, table, and localized text."""
import base64
import html
import json
from pathlib import Path

from game_platform.game_logic import GameLogic

ROOT = Path(__file__).resolve().parents[1]
GAMES = ROOT / 'games' / 'declarative'
KEYS = ('choose', 'turn', 'waiting', 'any', 'win', 'draw', 'first', 'most',
        'you', 'team', 'tricks_won', 'completed', 'trick', 'lead', 'spoiled',
        'took', 'hand', 'play', 'suit_D', 'suit_C', 'suit_B', 'suit_E',
        'replay', 'server_the_game_is_over', 'server_it_is_not_your_turn',
        'server_that_move_is_not_allowed')
ICONS = {
    'D': '<circle cx="36" cy="60" r="12" fill="none" stroke="#95551e" stroke-width="4"/><circle cx="36" cy="60" r="4" fill="#95551e"/>',
    'C': '<path d="M22 49h28c0 10-4 16-12 17v6h8v4H26v-4h8v-6c-8-1-12-7-12-17Z" fill="#a22d3f"/>',
    'B': '<path d="m25 72 17-24 9 6-17 22Z" fill="#327153"/><path d="m33 61 10 6" stroke="#fff3dc" stroke-width="2"/>',
    'E': '<path d="m26 69 22-23-3 14-14 14Z" fill="#365e8c"/><path d="m24 63 12 12m-6-6-7 7" stroke="#365e8c" stroke-width="4"/>',
}
GROUPS = [
    ['3D'], ['3C'], ['2D'], ['2C'], ['9C'], ['9D'], ['2B'], ['2E'],
    *[[f'{rank}{suit}' for suit in ICONS] for rank in (1, 12, 11, 10)],
    ['9B', '9E'],
    *[[f'{rank}{suit}' for suit in ICONS] for rank in (8, 7, 6, 5, 4)],
    ['3B', '3E'],
]


def card_face(card, strength):
    rank = card[:-1]
    rank = {'1': 'A', '12': 'K', '11': 'C', '10': 'J'}.get(rank, rank)
    return (
        '<rect x="1" y="1" width="70" height="78" rx="8" fill="#fff3dc" stroke="#dcc69e" stroke-width="2"/>'
        f'<text x="10" y="29" font-family="sans-serif" font-weight="bold" font-size="24" fill="#172937">{rank}</text>'
        '<rect x="35" y="9" width="29" height="23" rx="6" fill="#174b44"/>'
        f'<text x="49.5" y="26" text-anchor="middle" font-family="sans-serif" font-size="17" fill="#fff3dc">{strength}</text>'
        + ICONS[card[-1]]
    )


def svg(body, width, height):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}">{body}</svg>'


def cover():
    body = '<rect width="352" height="198" rx="12" fill="#174b44"/>'
    for index, artwork in enumerate(ICONS.values()):
        x = 25 + index * 76
        angle = (-9, -3, 3, 9)[index]
        body += (f'<g transform="translate({x} 50) rotate({angle} 36 40)">'
                 '<rect width="72" height="92" rx="9" fill="#fff3dc" stroke="#dcc69e" stroke-width="2"/>'
                 f'<g transform="translate(0 -12)">{artwork}</g></g>')
    return {'caption': 'Coins, cups, batons and swords', 'svg': svg(body, 352, 198)}


def image(caption, cards):
    body = '<rect width="360" height="202" rx="12" fill="#174b44"/>'
    for index, (card, strength) in enumerate(cards):
        x = (360 - (len(cards) * 72 + (len(cards) - 1) * 8)) / 2 + index * 80
        body += f'<g transform="translate({x} 61)">{card_face(card, strength)}</g>'
    return {'caption': caption, 'svg': svg(body, 360, 202)}


def object_schema(properties):
    return {'type': 'object', 'properties': properties, 'required': list(properties),
            'additionalProperties': False}


def array(items, minimum, maximum):
    return {'type': 'array', 'items': items, 'minItems': minimum, 'maxItems': maximum}


def schemas():
    card = {'type': 'string', 'pattern': r'^(?:[1-9]|1[012])[DCBE]$'}
    seat = {'type': 'integer', 'minimum': 0, 'maximum': 3}
    nullable_seat = {**seat, 'type': ['integer', 'null']}
    number = {'type': 'integer', 'minimum': 0, 'maximum': 9}
    play = object_schema({'seat': seat, 'card': card})
    hand = {**array(card, 0, 9), 'uniqueItems': True}
    common = {
        'current': array(play, 0, 3), 'previous': array(play, 0, 4),
        'results': array(nullable_seat, 0, 9), 'turn': nullable_seat,
    }
    return {
        'state': object_schema({**common, 'hands': array(hand, 4, 4)}),
        'view': object_schema({**common, 'hand': hand, 'legal': hand, 'leader': nullable_seat,
                               'counts': array(number, 4, 4), 'scores': array(number, 4, 4)}),
        'move': object_schema({'card': card}),
    }


def examples(code, schema):
    logic = GameLogic(code, game_schemas=schema)
    players = [{'id': f'p{i}', 'kind': 'human', 'display_name': name, 'picture_url': '', 'max_loss': 5}
               for i, name in enumerate(('Alice', 'Benoît', 'Camille', 'Diane'))]
    ctx = {'players': players, 'pot': 10, 'move_count': 0}
    seed = 28

    def capture(kind, description, state, card, move_count, pot=10):
        context = {**ctx, 'move_count': move_count, 'pot': pot}
        actor = players[state['turn']]['id']
        move = {'card': card}
        result = logic.call('applyMove', state, actor, move, ctx=context, seed=seed)

        def view(position, viewer):
            return logic.call('viewFor', position, viewer, ctx=context, seed=seed)

        case = {
            'kind': kind, 'name': description, 'description': description,
            'ctx': {**context, 'seed': seed}, 'state': state,
            'player_id': actor, 'other_player_id': None, 'move': move,
            'view_of_mover': view(state, actor), 'view_of_other': view(state, None),
            'expected_state': result['state'], 'expected_turn': result['turn'],
            'expected_view_of_mover': view(result['state'], actor),
            'expected_view_of_other': view(result['state'], None),
            'images': [image(caption, [(card, strength[card])])
                       for caption in ('Before: player', 'Before: spectator',
                                       'After: player', 'After: spectator')],
        }
        if result['turn'] is None:
            case.update(expected_outcome=result['outcome'], expected_payouts=result['payouts'])
        return case

    strength = {card: 19 - index for index, group in enumerate(GROUPS) for card in group}
    current = logic.call('newMatch', ctx=ctx, seed=seed)
    start = current['state']
    cases = [capture('initial', 'Lead any of nine cards', start, start['hands'][0][0], 0)]
    for step in range(36):
        state = current['state']
        seat = state['turn']
        actor = players[seat]['id']
        context = {**ctx, 'move_count': step}
        move = logic.call('randomMove', state, actor, ctx=context, seed=seed + step)
        current = logic.call('applyMove', state, actor, move, ctx=context, seed=seed + step)
        if len(state['current']) == 3 and current['state']['results'][-1] is None and not any(
                case['kind'] == 'intermediate' for case in cases):
            cases.append(capture('intermediate', 'Equal highest cards spoil the trick; its leader leads again',
                                 state, move['card'], step))
        if step == 35:
            cases.append(capture('terminal', 'Settle the deal and pay the winning partnership',
                                 state, move['card'], step))
            cases.append(capture('terminal', 'Settle the same deal without tokens',
                                 state, move['card'], step, pot=0))
    tied = {
        'hands': [[], [], ['3B'], []], 'turn': 2,
        'current': [{'seat': 3, 'card': '5E'}, {'seat': 0, 'card': '2D'}, {'seat': 1, 'card': '4C'}],
        'previous': [{'seat': 1, 'card': '7E'}, {'seat': 2, 'card': '8C'},
                     {'seat': 3, 'card': '9D'}, {'seat': 0, 'card': '4E'}],
        'results': [1, 2, 0, None, 2, 3, 1, 3],
    }
    tie_case = capture('terminal', 'Award the deal to the first player who reached two tricks', tied, '3B', 35)
    tie_case['expected_outcome'] = {'kind': 'win', 'winner_ids': ['p0', 'p2']}
    tie_case['expected_payouts'] = {'p0': 5, 'p1': 0, 'p2': 5, 'p3': 0}
    cases.append(tie_case)
    spoiled = {
        'hands': [[], [], [], ['1E']], 'turn': 3,
        'current': [{'seat': 0, 'card': '1D'}, {'seat': 1, 'card': '5E'}, {'seat': 2, 'card': '4C'}],
        'previous': [{'seat': 0, 'card': '8E'}, {'seat': 1, 'card': '8C'},
                     {'seat': 2, 'card': '4E'}, {'seat': 3, 'card': '3B'}],
        'results': [None] * 8,
    }
    draw_case = capture('terminal', 'Draw when all nine tricks are spoiled', spoiled, '1E', 35)
    draw_case['expected_outcome'] = {'kind': 'draw'}
    draw_case['expected_payouts'] = {'p0': 3, 'p1': 3, 'p2': 2, 'p3': 2}
    cases.append(draw_case)
    return cases


def build():
    text = json.loads((GAMES / 'aluette_text.json').read_text(encoding='utf-8'))

    def strings(locale):
        values = text[locale]['strings']
        return dict(zip(KEYS, values, strict=True))

    english = text['en']
    ui = {
        'format': 'buildplay-ui', 'version': 1, 'viewport': {'width': 440, 'height': 574},
        'boards': [
            {'id': 'table', 'kind': 'free', 'x': 0, 'y': 0, 'width': 440, 'height': 574,
             'color': '#123e38', 'line_color': '#123e38'},
            {'id': 'scoreboard', 'kind': 'zone', 'x': 12, 'y': 68, 'width': 416, 'height': 111,
             'color': '#195148', 'line_color': '#568276'},
            {'id': 'trick_area', 'kind': 'zone', 'x': 12, 'y': 216, 'width': 416, 'height': 112,
             'color': '#0f352f', 'line_color': '#568276'},
        ],
        'motion': {'scene_transitions': True, 'move_ms': 300},
        'piece_types': {'card': {'shape': 'card', 'width': 72, 'height': 80}},
        'assets': {f'face_{card}': {'media_type': 'image/svg+xml', 'uri':
                   'data:image/svg+xml;base64,' + base64.b64encode(
                       svg(card_face(card, 19 - index), 72, 80).encode()).decode()}
                   for index, group in enumerate(GROUPS) for card in group},
        'strings': strings('en'),
        'ui_code': 'const SOURCE_STRINGS = ' + json.dumps(strings('en'), ensure_ascii=False) + ';\n'
                   + (GAMES / 'aluette_ui.js').read_text(encoding='utf-8'),
    }
    code = (GAMES / 'aluette_rules.js').read_text(encoding='utf-8')
    schema = schemas()
    tips = english['rules']
    path = GAMES / 'aluette.json'
    package = {
        'name': 'Aluette', 'description': english['description'], 'allowed_player_counts': [4],
        'alternative_names': ['La Vache'], 'all_state_public': False,
        'allows_join_mid_match': False, 'allows_leave_mid_match': False, 'language': 'en',
        'server_code': code, 'declarative_ui': ui, 'rules': tips, 'ui_instructions': english['instructions'],
        'tutorial': {'text': tips, 'html': '<meta name="viewport" content="width=device-width, initial-scale=1">'
                                         '<p>' + html.escape(tips) + '</p>'},
        'images': [
            cover(),
            image('Choose a card from your hand', [('1D', 11), ('12B', 10), ('11C', 9)]),
            image('Matching strengths can spoil a trick', [('8D', 6), ('8C', 6), ('4B', 2), ('3E', 1)]),
            image('A single highest card wins', [('2E', 12), ('9C', 15), ('9D', 14), ('12B', 10)]),
        ],
        'unit_tests': {**{f'{key}_schema': value for key, value in schema.items()}, 'cases': examples(code, schema)},
        'translations': {locale: {
            'display_name': row.get('name', 'Aluette'), 'short_description': row['description'],
            'game_logic_rules': row['rules'], 'game_ui_rules': row['instructions'],
            'tutorial_strings': {tips: row['rules']}, 'client_strings': strings(locale),
        } for locale, row in text.items() if locale != 'en'},
        'game_addition_request_id_and_secret': 'example-only-aluette-replace-before-publishing',
    }
    path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


if __name__ == '__main__':
    build()
