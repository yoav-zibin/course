import json
import os
from pathlib import Path
from game_platform.declarative_ui import client_document

if os.environ['BAGELS_CANDIDATE'] != 'true':
    raise SystemExit(0)
path = Path('game-catalog.json')
(game,) = json.loads(path.read_text())
assert game['id'] == 'a21b22bb-fc9d-462e-9201-6128c06e763c' and game['version'] == 1
source = json.loads(Path('games/declarative/bagels.json').read_text())
game['declarative_ui'] = source['declarative_ui']
game['description'] = source['description']
game['game_logic_rules'] = source['rules']
game['game_ui_rules'] = source['ui_instructions']
game['translations'].update(source['translations'])
game['translations']['en']['client_strings'] = source['declarative_ui']['strings']
game['version'] += 1
game['code'] = client_document(game['declarative_ui'])
path.write_text(json.dumps([game], ensure_ascii=False))
