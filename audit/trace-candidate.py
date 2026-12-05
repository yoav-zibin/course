from pathlib import Path
import json
from game_platform.agent_import import GameImport
from game_platform.tools.publish_declarative_games import publication_configurations,play_trace
data=json.loads(Path('diagnostic-input/rules.json').read_text())
data['declarative_ui']=json.loads(Path('diagnostic-input/ui.json').read_text())
body=GameImport.model_construct(**data)
dest=Path('diagnostic-results')
dest.mkdir()
for i,(mode,count,seat) in enumerate(publication_configurations(body)):
    trace,obs=play_trace(body,seed=903+i,mode=mode,num_players=count,human_seat=seat)
    item={'trace':trace,'observation':next((r for r in obs if r['player_index']==seat),None),'index':i,'mode':mode,'count':count,'seat':seat}
    (dest/f'{i}.json').write_text(json.dumps(item))
    print(mode,count,seat,len(trace['moves']),flush=True)
