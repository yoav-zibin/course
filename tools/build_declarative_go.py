"""Regenerate all three Go packages with python -m game_platform.tools.build_declarative_go."""
import base64
import html
import json
from pathlib import Path

from game_platform.game_logic import GameLogic
from game_platform.tools.update_game_outcomes import report_outcome
from game_platform.tools.reviewed_walkthrough import include_reviewed_walkthrough

PACKAGES = Path(__file__).resolve().parents[1] / 'games' / 'declarative'
SIZES = (9, 13, 19)
LOCALES = ('en', 'es', 'fr', 'de', 'pt', 'zh', 'hi', 'ar')
TEXT = json.loads((PACKAGES / 'locales' / 'go.json').read_text())


def object_schema(**properties):
    return {'type': 'object', 'properties': properties, 'required': list(properties),
            'additionalProperties': False}


def array(items, *, minimum=0, maximum=None):
    schema = {'type': 'array', 'items': items, 'minItems': minimum}
    if maximum is not None:
        schema['maxItems'] = maximum
    return schema


def schemas(size):
    total = size ** 2
    cell = {'type': 'integer', 'minimum': 0, 'maximum': total - 1}
    cells = array(cell, maximum=total)
    seat = {'enum': [0, 1]}
    code_length = (total + 3) // 4
    counts = array({'type': 'integer', 'minimum': 0}, minimum=2, maximum=2)
    move = {'oneOf': [
        object_schema(action={'enum': ['place', 'mark']}, cell=cell),
        object_schema(action={'enum': ['pass', 'accept', 'resume', 'resign']})
    ]}
    last = {'oneOf': [
        {'type': 'null'},
        object_schema(action={'enum': ['place', 'mark']}, cell=cell, seat=seat, captured=cells),
        object_schema(action={'enum': ['pass', 'accept', 'resume', 'resign', 'leave']},
                      seat=seat, captured=cells),
    ]}
    public = dict(board=array({'enum': [-1, 0, 1]}, minimum=total, maximum=total),
                  captures=counts, turn=seat, phase={'enum': ['play', 'scoring', 'finished']},
                  passes={'enum': [0, 1, 2]}, approved={'type': 'boolean'}, dead=cells,
                  winner={'enum': [None, 0, 1]}, last=last)
    return {
        'state': object_schema(**public, counts=counts, positions={
            'type': 'object',
            'patternProperties': {r'^[0-9]+,[0-9]+$': array({
                'type': 'string', 'minLength': code_length, 'maxLength': code_length
            }, minimum=1)},
            'additionalProperties': False,
        }),
        'view': object_schema(**public, legal=array(move, maximum=total + 3),
                              scores={'oneOf': [{'type': 'null'}, array(
                                  {'type': 'number', 'minimum': 0}, minimum=2, maximum=2)]},
                              territory={'oneOf': [array({}, maximum=0),
                                                   array({'enum': [-1, 0, 1]}, minimum=total, maximum=total)]}),
        'move': move,
    }


def svg_asset(body):
    svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">' + body + '</svg>'
    return {'media_type': 'image/svg+xml',
            'uri': 'data:image/svg+xml;base64,' + base64.b64encode(svg.encode()).decode()}


def presentation(size, strings):
    step = 600 / (size - 1)

    def circle(width, color):
        return {'shape': 'circle', 'width': width, 'height': width, 'color': color}

    spec = {
        'format': 'buildplay-ui', 'version': 1,
        'viewport': {'width': 680, 'height': 840, 'camera_controls': True},
        'motion': {'move_ms': 230, 'scene_transitions': True},
        'boards': [
            {'id': 'header', 'kind': 'free', 'x': 0, 'y': 8,
             'width': 680, 'height': 84, 'color': '#31281f'},
            {'id': 'go', 'kind': 'free', 'x': 0, 'y': 100,
             'width': 680, 'height': 680, 'color': '#e5b577'},
            {'id': 'footer', 'kind': 'free', 'x': 0, 'y': 788,
             'width': 680, 'height': 43, 'color': '#31281f'},
        ],
        'piece_types': {
            'black': circle(step * 0.9, '#231d19'), 'white': circle(step * 0.9, '#fff6e7'),
            'star': circle(7, '#51351e'),
            'black_area': circle(7, '#231d19'), 'white_area': circle(7, '#fff6e7'),
            'dead': {'shape': 'image', 'width': step * 0.62, 'height': step * 0.62, 'asset': 'dead_cross'},
        },
        'assets': {
            'black_hint': svg_asset('<circle cx="24" cy="24" r="3.4" fill="#795633"/>'),
            'white_hint': svg_asset('<circle cx="24" cy="24" r="3.4" fill="#fff0cf"/>'),
            'mark_hint': svg_asset('<circle cx="24" cy="24" r="21" fill="none" stroke="#875039" stroke-width="1.5"/>'),
            'dead_cross': svg_asset('<path d="M10 10L38 38M38 10L10 38" stroke="#8e2929" stroke-width="6"/>'),
        },
        'strings': strings,
        'ui_code': f'const GO_SIZE = {size};\nconst GO_TEXT = {json.dumps(strings, ensure_ascii=False)};\n'
                   + (PACKAGES / 'go.ui.js').read_text(),
    }

    spec['viewport']['height'] = 873
    spec['boards'][-1]['height'] = 77
    spec['ui_code'] += '\n' + (PACKAGES / 'go_9.ui.js').read_text()
    spec['assets'].update(
        black_hint=svg_asset('<circle cx="24" cy="24" r="5.5" fill="none" stroke="#302219" stroke-width="2.4"/>'),
        white_hint=svg_asset('<circle cx="24" cy="24" r="5.5" fill="#fff6e7" stroke="#302219" stroke-width="2.4"/>'),
        mark_hint=svg_asset('<circle cx="24" cy="24" r="20" fill="none" stroke="#28545c" stroke-width="3"/>'),
        last_ring=svg_asset('<circle cx="24" cy="24" r="15" fill="none" stroke="#231d19" stroke-width="6"/>'
                            '<circle cx="24" cy="24" r="15" fill="none" stroke="#ffe09a" stroke-width="3"/>'),
    )
    spec['piece_types'].update(
        last_ring={'shape': 'image', 'width': step * 0.56, 'height': step * 0.56, 'asset': 'last_ring'},
        black_area_square={'shape': 'rect', 'width': 17, 'height': 17, 'color': '#231d19'},
        white_area_square={'shape': 'rect', 'width': 17, 'height': 17, 'color': '#fff6e7'},
    )
    if size == 19:
        spec['ui_code'] += '\n' + (PACKAGES / 'go_19.ui.js').read_text()
        spec['assets']['black_hint'] = svg_asset(
            '<circle cx="24" cy="24" r="8" fill="#e5b577" stroke="#302219" stroke-width="3"/>')
        spec['assets']['white_hint'] = svg_asset(
            '<circle cx="24" cy="24" r="8" fill="#fff6e7" stroke="#302219" stroke-width="3"/>')
    if size == 13:
        spec['ui_code'] += '\n' + (PACKAGES / 'go_13.ui.js').read_text()
    return spec


def illustration(size, board, caption, *, cover=False):
    width = 800 if cover else 420
    step = 350 / (size - 1)
    far = 35 + 350
    parts = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} 450">',
             f'<rect width="{width}" height="450" fill="#31281f"/>',
             f'<g transform="translate({(width - 420) // 2} 15)">',
             '<rect width="420" height="420" rx="11" fill="#e5b577"/>']
    for i in range(size):
        x = 35 + step * i
        parts.append(f'<path d="M{x:g} 35V{far}M35 {x:g}H{far}" stroke="#51351e"/>')
    stars = (2, 4, 6) if size == 9 else (3, size // 2, size - 4)
    for row in stars:
        for col in stars:
            if size == 19 or (row == size // 2) == (col == size // 2):
                parts.append(f'<circle cx="{35 + step * col:g}" cy="{35 + step * row:g}" r="3" fill="#51351e"/>')
    for cell, seat in enumerate(board):
        if seat in (0, 1):
            col, row = cell % size, cell // size
            color = '#231d19' if seat == 0 else '#fff6e7'
            parts.append(f'<circle cx="{35 + step * col:g}" cy="{35 + step * row:g}" r="{step * 0.45:g}" fill="{color}"/>')
    return {'caption': caption, 'svg': ''.join(parts) + '</g></svg>'}


def examples(size, logic):
    players = [{'id': ident, 'kind': 'human', 'display_name': name, 'picture_url': '',
                'max_loss': stake, 'active': True}
               for ident, name, stake in [('p0', 'Alice', 3), ('p1', 'Bob', 4)]]
    ctx = {'players': players, 'pot': 7, 'move_count': 0, 'seed': 1}
    result = logic.call('newMatch', ctx=ctx, seed=1)
    corner = size * (size - 1)
    sequence = [
        ('initial', 'Black places the first stone', {'action': 'place', 'cell': corner - size}),
        (None, '', {'action': 'place', 'cell': corner}),
        ('intermediate', 'Black captures at the corner', {'action': 'place', 'cell': corner + 1}),
        (None, '', {'action': 'place', 'cell': size + 1}),
        (None, '', {'action': 'place', 'cell': corner - size + 1}),
        (None, '', {'action': 'pass'}),
        ('intermediate', 'Two passes open scoring', {'action': 'pass'}),
        ('intermediate', 'Marking one stone marks its whole group', {'action': 'mark', 'cell': corner + 1}),
        (None, '', {'action': 'mark', 'cell': corner + 1}),
        (None, '', {'action': 'accept'}),
        ('terminal', 'Both players accept the area score', {'action': 'accept'}),
    ]
    for kind, name, move in sequence:
        state = result['state']
        pid = result['turn'][0]
        other = 'p1' if pid == 'p0' else 'p0'
        before = ctx
        result = logic.call('applyMove', state, pid, move, ctx=before, seed=1)
        ctx = {**before, 'move_count': before['move_count'] + 1}
        if not kind:
            continue
        views = [logic.call('viewFor', state, who, ctx=before, seed=1) for who in (pid, other)]
        after = [logic.call('viewFor', result['state'], who, ctx=ctx, seed=1) for who in (pid, other)]
        case = {'name': name, 'description': name, 'kind': kind, 'ctx': before, 'state': state,
                'view_of_mover': views[0], 'view_of_other': views[1], 'player_id': pid,
                'other_player_id': other, 'move': move, 'expected_state': result['state'],
                'expected_turn': result['turn'], 'expected_view_of_mover': after[0],
                'expected_view_of_other': after[1],
                'images': [illustration(size, view['board'], caption) for view, caption in zip(
                    views + after, ('Before: mover', 'Before: opponent', 'After: mover', 'After: opponent'))]}
        if 'payouts' in result:
            case['expected_payouts'] = result['payouts']
        yield case


def package(size):
    text = dict(TEXT)
    text.update(json.loads((PACKAGES / 'locales' / 'go_9.json').read_text()))
    translations = []
    for i in range(len(LOCALES)):
        row = {key: values[i].replace('{size}', str(size)) for key, values in text.items()}
        title, description, rules, instructions = (row.pop(key) for key in
                                                    ('title', 'description', 'rules', 'instructions'))
        translations.append({'display_name': title, 'short_description': description,
                             'game_logic_rules': rules, 'game_ui_rules': instructions,
                             'client_strings': row})
    source = translations[0]
    rules = source['game_logic_rules']
    instructions = source['game_ui_rules']
    for translation in translations:
        translation['tutorial_strings'] = {
            rules: translation['game_logic_rules'], instructions: translation['game_ui_rules']
        }
    server_code = f'const GO_SIZE = {size};\n' + (PACKAGES / 'go.server.js').read_text()
    server_code += '\n' + (PACKAGES / 'go_9.computer.js').read_text()
    if size in (13, 19):
        server_code = report_outcome(server_code, 'winner')
    contracts = schemas(size)
    cases = list(examples(size, GameLogic(server_code, game_schemas=contracts)))
    cover = [-1] * (size ** 2)
    for row, col, seat in [(2, 2, 0), (2, 3, 1), (3, 2, 0), (3, 3, 1), (4, 4, 0),
                           (4, 3, 1), (3, 4, 1), (size - 3, size - 3, 1), (size - 4, size - 3, 0)]:
        cover[row * size + col] = seat
    dimension = f'{size}×{size}'
    payload = {
        'name': source['display_name'], 'description': source['short_description'],
        'alternative_names': [f'Go {size}x{size}', *[f'{name} {dimension}'
                              for name in ('Baduk', 'Weiqi', 'Igo', '바둑', '围棋', '囲碁')]],
        'allowed_player_counts': [2], 'allows_leave_mid_match': True, 'all_state_public': True,
        'game_addition_request_id_and_secret': f'example-only-go-{size}-replace-before-publishing',
        'server_code': server_code, 'declarative_ui': presentation(size, source['client_strings']),
        'rules': rules, 'ui_instructions': instructions,
        'tutorial': {'text': rules + '\n\n' + instructions,
                     'html': '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">'
                             f'<p>{html.escape(rules)}</p><p>{html.escape(instructions)}</p>'},
        'images': [illustration(size, cover, 'Cover', cover=True),
                   cases[0]['images'][0],
                   {**cases[1]['images'][2], 'caption': 'Corner capture'},
                   {**cases[-1]['images'][2], 'caption': 'Score agreed'}],
        'unit_tests': {**{key + '_schema': value for key, value in contracts.items()}, 'cases': cases},
        'translations': dict(zip(LOCALES[1:], translations[1:])),
    }
    return include_reviewed_walkthrough(payload, PACKAGES / f'go_{size}.json')


if __name__ == '__main__':
    for board_size in SIZES:
        path = PACKAGES / f'go_{board_size}.json'
        path.write_text(json.dumps(package(board_size), ensure_ascii=False, indent=2) + '\n')
