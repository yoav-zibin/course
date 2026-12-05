import json
from pathlib import Path
from game_platform.agent_import import GameImport
from game_platform.tools.publish_declarative_games import publication_configurations,play_trace,offered_events
root=Path('diagnostic-input')
data=json.loads((root/'rules.json').read_text())
data['declarative_ui']=json.loads((root/'candidate.json').read_text())['ui']
body=GameImport.model_construct(**data)
out=Path('diagnostic-results')
out.mkdir()
for i,(mode,count,seat) in enumerate(publication_configurations(body)):
    def event(ui,message,frame,move):
        if move['type']=='answer': ids=['answer_'+str(move['choice']),'confirm_answer']
        elif any(m.get('difficulty') for m in message['view']['legal']):
            level=['easy','standard','hard'][i%3]
            ids=['roll_'+level]
            if level!='standard':move={**move,'difficulty':level}
        else:ids=['roll']
        for id in ids:
            tap={'type':'tap','id':id}
            assert tap in offered_events(frame['scene']), (id,frame['scene']['controls'])
            frame=ui.reduce({'type':'ui_event','event':tap,'state_changed':message},frame.get('local_state'))
        assert frame['make_move']==move
        return frame
    trace,obs=play_trace(body,seed=903+i,mode=mode,num_players=count,human_seat=seat,find_event=event,
                         stop_after_human_move=seat is not None)
    item={'trace':trace,'observation':next((r for r in obs if r['player_index']==seat),None),'index':i,'mode':mode,'count':count,'seat':seat}
    (out/f'{i}.json').write_text(json.dumps(item))
    print(mode,count,seat,len(trace['moves']),flush=True)
