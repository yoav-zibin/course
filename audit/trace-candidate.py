import json
from pathlib import Path
from game_platform.agent_import import GameImport
from game_platform.game_traces import RESOLUTIONS
from game_platform.tools.publish_declarative_games import publication_configurations, play_trace, offered_events

def enter_guess(ui, message, frame, move):
    for ident in [*(f'digit_{digit}' for digit in move['guess']), 'guess_submit']:
        event = {'type': 'tap', 'id': ident}
        assert event in offered_events(frame['scene']), (event, move)
        frame = ui.reduce({'type': 'ui_event', 'state_changed': message, 'event': event}, frame.get('local_state'))
    assert frame['make_move'] == move
    return frame

source = json.loads(Path('games/declarative/bagels.json').read_text())
body = GameImport.model_construct(**source)
sessions = []
for i, (mode, count, seat) in enumerate(publication_configurations(body)):
    trace, observations = play_trace(body, seed=903+i, mode=mode, num_players=count,
                                     human_seat=seat, find_event=enter_guess)
    config = dict(num_players=count, resolution=RESOLUTIONS[i % len(RESOLUTIONS)]['label'],
                  orientation='vertical' if i % 2 == 0 else 'horizontal', human_player_index=seat)
    observation = next(row for row in observations if row['player_index'] == seat) if seat is not None else None
    assert trace['states'][-1]['over']
    sessions.append(dict(mode=mode, config=config, trace=trace, observation=observation))
    print(mode, count, seat, len(trace['moves']), flush=True)
Path('publication-traces.json').write_text(json.dumps(sessions, separators=(',', ':')))
