"""Build the declarative Walled Meadows package (based on Carcassonne).

Run from the package parent:
  python -m game_platform.tools.build_declarative_walledmeadows
The checked-in submission secret is only an example; replace it when publishing.
"""
from __future__ import annotations

import base64
import copy
import html
import json
import math
import re
from pathlib import Path

from game_platform.game_logic import GameLogic
from game_platform.tools.game_alternative_names import reviewed_names

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / 'games' / 'declarative'
KIND = 'walledmeadows'
LOCALES = ['en', 'es', 'fr', 'de', 'pt', 'zh', 'hi', 'ar']
TITLES = ['Walled Meadows', 'Prados Amurallados', 'Prés Fortifiés', 'Ummauerte Wiesen', 'Prados Murados', '城墙与草地', 'परकोटे और चरागाह', 'مروج مسوّرة']
RULES = [
    'Based on Carcassonne. 2 to 5 players build a countryside from 72 land tiles. On your turn, place the tile drawn for you next to the map so that every touching edge matches (city to city, road to road, meadow to meadow); you may turn it. Then you may put one of your 7 followers on a city, road, meadow or cloister of that tile, if no follower is already on that whole feature. A finished city scores 2 per tile and 2 per shield, a finished road 1 per tile, a cloister surrounded by 8 tiles 9; the player with the most followers on it scores (ties all score) and the followers come back. When the tiles run out, unfinished cities score 1 per tile and shield, roads 1 per tile, cloisters 1 plus 1 per neighbour, and each meadow 3 per finished city it touches, for the player with the most followers in it. Most points wins.',
    'Basado en Carcassonne. De 2 a 5 jugadores construyen un paisaje con 72 losetas. En tu turno coloca la loseta que te toca junto al mapa de modo que todos los bordes que se tocan coincidan (ciudad con ciudad, camino con camino, prado con prado); puedes girarla. Luego puedes poner uno de tus 7 seguidores en una ciudad, camino, prado o claustro de esa loseta, si nadie ocupa ya esa construcción entera. Una ciudad terminada da 2 por loseta y 2 por escudo, un camino terminado 1 por loseta, un claustro rodeado de 8 losetas 9; puntúa quien tenga más seguidores (en empate todos) y los seguidores vuelven. Al acabarse las losetas, las ciudades sin terminar dan 1 por loseta y escudo, los caminos 1 por loseta, los claustros 1 más 1 por vecina, y cada prado 3 por ciudad terminada que toque, para quien tenga más seguidores en él. Gana quien tenga más puntos.',
    'D’après Carcassonne. 2 à 5 joueurs construisent un paysage avec 72 tuiles. À votre tour, posez la tuile tirée pour vous à côté de la carte de sorte que tous les bords qui se touchent concordent (ville avec ville, route avec route, pré avec pré) ; vous pouvez la tourner. Puis vous pouvez poser l’un de vos 7 partisans sur une ville, une route, un pré ou un cloître de cette tuile, si personne n’occupe déjà toute cette construction. Une ville achevée rapporte 2 par tuile et 2 par blason, une route achevée 1 par tuile, un cloître entouré de 8 tuiles 9 ; marque celui qui y a le plus de partisans (égalité : tous) et les partisans reviennent. Quand les tuiles sont épuisées, les villes inachevées rapportent 1 par tuile et blason, les routes 1 par tuile, les cloîtres 1 plus 1 par voisine, et chaque pré 3 par ville achevée qu’il touche, pour celui qui y a le plus de partisans. Le plus de points gagne.',
    'Nach Carcassonne. 2 bis 5 Spieler bauen mit 72 Landschaftsplättchen eine Landschaft. In deinem Zug legst du das für dich gezogene Plättchen so an die Karte, dass alle berührenden Kanten passen (Stadt an Stadt, Straße an Straße, Wiese an Wiese); du darfst es drehen. Dann darfst du einen deiner 7 Gefolgsleute auf eine Stadt, Straße, Wiese oder ein Kloster dieses Plättchens setzen, wenn auf dem ganzen Gebiet noch niemand steht. Eine fertige Stadt zählt 2 pro Plättchen und 2 pro Wappen, eine fertige Straße 1 pro Plättchen, ein von 8 Plättchen umgebenes Kloster 9; wer die meisten Gefolgsleute darauf hat, punktet (bei Gleichstand alle), die Gefolgsleute kommen zurück. Sind die Plättchen aufgebraucht, zählen unfertige Städte 1 pro Plättchen und Wappen, Straßen 1 pro Plättchen, Klöster 1 plus 1 pro Nachbar und jede Wiese 3 pro angrenzender fertiger Stadt, für den mit den meisten Gefolgsleuten darin. Die meisten Punkte gewinnen.',
    'Baseado em Carcassonne. 2 a 5 jogadores constroem uma paisagem com 72 peças de terreno. Na sua vez, coloque a peça tirada para você junto ao mapa de modo que todas as bordas que se tocam combinem (cidade com cidade, estrada com estrada, prado com prado); pode girá-la. Depois pode pôr um dos seus 7 seguidores numa cidade, estrada, prado ou claustro dessa peça, se ninguém ocupar já essa construção inteira. Uma cidade completa vale 2 por peça e 2 por brasão, uma estrada completa 1 por peça, um claustro cercado por 8 peças 9; pontua quem tiver mais seguidores (empate: todos) e os seguidores voltam. Quando as peças acabam, cidades incompletas valem 1 por peça e brasão, estradas 1 por peça, claustros 1 mais 1 por vizinha, e cada prado 3 por cidade completa que toque, para quem tiver mais seguidores nele. Vence quem tiver mais pontos.',
    '改编自 Carcassonne（卡卡颂）。2 到 5 名玩家用 72 块地形板块拼出一片乡野。轮到你时，把为你抽出的板块放在地图旁，使所有相接的边都吻合（城对城、路对路、草地对草地）；可以旋转。然后可在该板块的城市、道路、草地或修道院上放一名你的 7 名随从之一，前提是整个区域还没有随从。完成的城市每块 2 分、每个盾徽 2 分，完成的道路每块 1 分，被 8 块包围的修道院 9 分；随从最多的玩家得分（平手都得分），随从返回。板块用完时，未完成的城市每块和盾徽各 1 分，道路每块 1 分，修道院 1 分加每块邻接 1 分，每片草地按相接的已完成城市每座 3 分，归其中随从最多的玩家。分数最高者获胜。',
    'Carcassonne पर आधारित। 2 से 5 खिलाड़ी 72 ज़मीनी टाइलों से एक इलाक़ा बनाते हैं। अपनी बारी में अपने लिए निकाली गई टाइल नक़्शे के पास ऐसे रखें कि छूने वाले सारे किनारे मेल खाएँ (शहर से शहर, सड़क से सड़क, चरागाह से चरागाह); आप उसे घुमा सकते हैं। फिर उस टाइल के शहर, सड़क, चरागाह या मठ पर अपने 7 अनुयायियों में से एक रख सकते हैं, अगर उस पूरे हिस्से पर पहले से कोई नहीं है। पूरा शहर प्रति टाइल 2 और प्रति ढाल 2, पूरी सड़क प्रति टाइल 1, 8 टाइलों से घिरा मठ 9 अंक देता है; जिसके सबसे ज़्यादा अनुयायी हों वह अंक पाता है (बराबरी में सब), अनुयायी लौट आते हैं। टाइलें ख़त्म होने पर अधूरे शहर प्रति टाइल और ढाल 1, सड़कें प्रति टाइल 1, मठ 1 और हर पड़ोसी का 1, और हर चरागाह छूने वाले हर पूरे शहर के 3 अंक देता है, उसमें सबसे ज़्यादा अनुयायी वाले को। सबसे ज़्यादा अंक वाला जीतता है।',
    'مبنية على Carcassonne. من 2 إلى 5 لاعبين يبنون ريفًا من 72 بلاطة أرض. في دورك ضع البلاطة المسحوبة لك بجوار الخريطة بحيث تتطابق كل الحواف المتلامسة (مدينة مع مدينة، طريق مع طريق، مرج مع مرج)؛ ويمكنك تدويرها. ثم يمكنك وضع أحد أتباعك السبعة على مدينة أو طريق أو مرج أو دير في تلك البلاطة، إن لم يكن على ذلك البناء كله تابع بعد. المدينة المكتملة تمنح 2 لكل بلاطة و2 لكل درع، والطريق المكتمل 1 لكل بلاطة، والدير المحاط بثماني بلاطات 9؛ يسجل صاحب أكثر الأتباع (وفي التعادل الجميع) ويعود الأتباع. عند نفاد البلاطات، تمنح المدن غير المكتملة 1 لكل بلاطة ودرع، والطرق 1 لكل بلاطة، والأديرة 1 و1 لكل جار، وكل مرج 3 لكل مدينة مكتملة يلامسها، لصاحب أكثر الأتباع فيه. يفوز صاحب أكثر النقاط.',
]
UI_RULES = [
    'Tap a glowing square on the map: your tile appears there, turned to fit. Turn it with ↺ ↻ (only turns that fit), tap a spot on the large tile below to put a follower there, or choose “No follower”, then press ✓. On a large map, the arrows around it show the rest.',
    'Toca una casilla iluminada del mapa: tu loseta aparece allí, girada para encajar. Gírala con ↺ ↻ (solo giros que encajan), toca un punto de la loseta grande de abajo para poner un seguidor, o elige «Sin seguidor», y pulsa ✓. En un mapa grande, las flechas alrededor muestran el resto.',
    'Touchez une case lumineuse de la carte : votre tuile y apparaît, tournée pour convenir. Tournez-la avec ↺ ↻ (seulement les sens qui conviennent), touchez un point de la grande tuile en bas pour y poser un partisan, ou choisissez « Sans partisan », puis ✓. Sur une grande carte, les flèches autour montrent le reste.',
    'Tippe auf ein leuchtendes Feld der Karte: Dein Plättchen erscheint dort, passend gedreht. Drehe es mit ↺ ↻ (nur passende Richtungen), tippe auf einen Punkt des großen Plättchens unten für einen Gefolgsmann oder wähle „Kein Gefolgsmann“, dann ✓. Bei einer großen Karte zeigen die Pfeile ringsum den Rest.',
    'Toque numa casa iluminada do mapa: a sua peça aparece lá, girada para encaixar. Gire-a com ↺ ↻ (só giros que encaixam), toque num ponto da peça grande abaixo para pôr um seguidor, ou escolha «Sem seguidor», e pressione ✓. Num mapa grande, as setas à volta mostram o resto.',
    '点击地图上发光的格子：你的板块会出现在那里并转到合适方向。用 ↺ ↻ 旋转（只在能放下的方向间切换），点下方大板块上的位置放随从，或选“不放随从”，然后按 ✓。地图很大时，用四周的箭头查看其余部分。',
    'नक़्शे पर चमकते खाने को छुएँ: आपकी टाइल वहाँ सही दिशा में दिखेगी। ↺ ↻ से घुमाएँ (सिर्फ़ मेल खाती दिशाएँ), नीचे बड़ी टाइल पर किसी जगह को छूकर अनुयायी रखें, या “कोई अनुयायी नहीं” चुनें, फिर ✓ दबाएँ। बड़े नक़्शे पर चारों ओर के तीर बाक़ी हिस्सा दिखाते हैं।',
    'المس خانة مضيئة على الخريطة: تظهر بلاطتك هناك مدوّرة لتناسب. أدرها بـ ↺ ↻ (الاتجاهات المناسبة فقط)، والمس موضعًا على البلاطة الكبيرة بالأسفل لوضع تابع، أو اختر «بلا تابع»، ثم اضغط ✓. في الخريطة الكبيرة تُظهر الأسهم حولها الباقي.',
]
TEXTS = {
    'seat_name': ['{color} · {name}'] * 8,
    'you': ['{name} (you)', '{name} (tú)', '{name} (vous)', '{name} (du)', '{name} (você)', '{name}（你）', '{name} (आप)', '{name} (أنت)'],
    'player': ['Player {n}', 'Jugador {n}', 'Joueur {n}', 'Spieler {n}', 'Jogador {n}', '玩家{n}', 'खिलाड़ी {n}', 'اللاعب {n}'],
    'color_amber': ['Amber', 'Ámbar', 'Ambre', 'Bernstein', 'Âmbar', '琥珀', 'अंबर', 'كهرماني'],
    'color_jade': ['Jade', 'Jade', 'Jade', 'Jade', 'Jade', '翠玉', 'जेड', 'يشمي'],
    'color_rose': ['Rose', 'Rosa', 'Rose', 'Rosa', 'Rosa', '玫瑰', 'गुलाबी', 'وردي'],
    'color_sky': ['Sky', 'Cielo', 'Ciel', 'Himmel', 'Céu', '天蓝', 'आसमानी', 'سماوي'],
    'color_violet': ['Violet', 'Violeta', 'Violet', 'Violett', 'Violeta', '紫罗兰', 'बैंगनी', 'بنفسجي'],
    'kind_city': ['city', 'ciudad', 'ville', 'Stadt', 'cidade', '城市', 'शहर', 'مدينة'],
    'kind_road': ['road', 'camino', 'route', 'Straße', 'estrada', '道路', 'सड़क', 'طريق'],
    'kind_cloister': ['cloister', 'claustro', 'cloître', 'Kloster', 'claustro', '修道院', 'मठ', 'دير'],
    'kind_field': ['meadow', 'prado', 'pré', 'Wiese', 'prado', '草地', 'चरागाह', 'مرج'],
    'tile_label': ['Land tile at {where}', 'Loseta en {where}', 'Tuile en {where}', 'Plättchen bei {where}', 'Peça em {where}', '位于 {where} 的板块', '{where} पर टाइल', 'بلاطة عند {where}'],
    'follower_of': ['Follower of {name} on a {kind}', 'Seguidor de {name} en {kind}', 'Partisan de {name} sur {kind}', 'Gefolgsmann von {name} auf {kind}', 'Seguidor de {name} em {kind}', '{name}在{kind}上的随从', '{kind} पर {name} का अनुयायी', 'تابع {name} على {kind}'],
    'last_tile': ['Last tile, placed by {name}', 'Última loseta, de {name}', 'Dernière tuile, posée par {name}', 'Letztes Plättchen, von {name}', 'Última peça, de {name}', '{name}刚放的板块', '{name} की रखी आख़िरी टाइल', 'آخر بلاطة، وضعها {name}'],
    'place_here': ['Put the tile here ({where} from the start)', 'Poner la loseta aquí ({where} del inicio)', 'Poser la tuile ici ({where} du départ)', 'Plättchen hierhin ({where} vom Start)', 'Pôr a peça aqui ({where} do início)', '把板块放这里（距起点 {where}）', 'टाइल यहाँ रखें (शुरुआत से {where})', 'ضع البلاطة هنا ({where} من البداية)'],
    'your_tile_here': ['Your tile goes here', 'Tu loseta va aquí', 'Votre tuile va ici', 'Dein Plättchen kommt hierhin', 'Sua peça vai aqui', '你的板块放这里', 'आपकी टाइल यहाँ जाएगी', 'بلاطتك ستوضع هنا'],
    'your_tile': ['Your tile, {name}', 'Tu loseta, {name}', 'Votre tuile, {name}', 'Dein Plättchen, {name}', 'Sua peça, {name}', '你的板块，{name}', 'आपकी टाइल, {name}', 'بلاطتك، {name}'],
    'their_tile': ['Tile drawn by {name}', 'Loseta de {name}', 'Tuile tirée par {name}', 'Plättchen von {name}', 'Peça tirada por {name}', '{name}抽到的板块', '{name} की निकाली टाइल', 'بلاطة سحبها {name}'],
    'spot_label': ['Put a follower on the {kind}', 'Poner un seguidor en {kind}', 'Poser un partisan sur {kind}', 'Gefolgsmann auf {kind} setzen', 'Pôr um seguidor em {kind}', '在{kind}上放随从', '{kind} पर अनुयायी रखें', 'ضع تابعًا على {kind}'],
    'your_follower': ['Your follower', 'Tu seguidor', 'Votre partisan', 'Dein Gefolgsmann', 'Seu seguidor', '你的随从', 'आपका अनुयायी', 'تابعك'],
    'rotate_cw': ['Turn tile clockwise', 'Girar loseta en sentido horario', 'Tourner la tuile dans le sens horaire', 'Plättchen im Uhrzeigersinn drehen', 'Girar peça no sentido horário', '顺时针旋转板块', 'टाइल घड़ी की दिशा में घुमाएँ', 'أدر البلاطة باتجاه عقارب الساعة'],
    'rotate_ccw': ['Turn tile counterclockwise', 'Girar loseta en sentido antihorario', 'Tourner la tuile dans le sens antihoraire', 'Plättchen gegen den Uhrzeigersinn drehen', 'Girar peça no sentido anti-horário', '逆时针旋转板块', 'टाइल घड़ी की उल्टी दिशा में घुमाएँ', 'أدر البلاطة عكس عقارب الساعة'],
    'place_label': ['Place tile', 'Colocar loseta', 'Poser la tuile', 'Plättchen legen', 'Colocar peça', '放置板块', 'टाइल रखें', 'ضع البلاطة'],
    'no_follower': ['No follower', 'Sin seguidor', 'Sans partisan', 'Kein Gefolgsmann', 'Sem seguidor', '不放随从', 'कोई अनुयायी नहीं', 'بلا تابع'],
    'none_left': ['No followers left', 'Sin seguidores', 'Plus de partisans', 'Keine Gefolgsleute mehr', 'Sem seguidores', '没有随从了', 'अनुयायी ख़त्म', 'لا أتباع متبقون'],
    'wins': ['{name} wins with {score}!', '¡Gana {name} con {score}!', '{name} gagne avec {score} !', '{name} gewinnt mit {score}!', '{name} venceu com {score}!', '{name}以{score}分获胜！', '{name} {score} अंकों से जीते!', 'فاز {name} بـ{score}!'],
    'tie': ['Shared win: {names} with {score}', 'Victoria compartida: {names} con {score}', 'Victoire partagée : {names} avec {score}', 'Geteilter Sieg: {names} mit {score}', 'Vitória partilhada: {names} com {score}', '并列获胜：{names}，{score}分', 'साझा जीत: {names}, {score} अंक', 'فوز مشترك: {names} بـ{score}'],
    'hint_over': ['Final count added unfinished features and meadows', 'El recuento final sumó lo inacabado y los prados', 'Le décompte final a ajouté l’inachevé et les prés', 'Die Schlusswertung zählte Unfertiges und Wiesen', 'A contagem final somou o incompleto e os prados', '终局计分已加上未完成区域和草地', 'अंतिम गिनती में अधूरे हिस्से और चरागाह जुड़े', 'أضاف العد النهائي غير المكتمل والمروج'],
    'your_turn': ['{name}: place your tile', '{name}: coloca tu loseta', '{name} : posez votre tuile', '{name}: lege dein Plättchen', '{name}: coloque sua peça', '{name}：放置你的板块', '{name}: अपनी टाइल रखें', '{name}: ضع بلاطتك'],
    'waiting': ['{name} is placing a tile', '{name} está colocando una loseta', '{name} pose une tuile', '{name} legt ein Plättchen', '{name} está colocando uma peça', '{name}正在放板块', '{name} टाइल रख रहे हैं', '{name} يضع بلاطة'],
    'hint_cell': ['Tap a glowing square to put the tile there', 'Toca una casilla iluminada para poner la loseta', 'Touchez une case lumineuse pour y poser la tuile', 'Tippe auf ein leuchtendes Feld für das Plättchen', 'Toque numa casa iluminada para pôr a peça', '点击发光的格子放板块', 'टाइल रखने के लिए चमकता खाना छुएँ', 'المس خانة مضيئة لوضع البلاطة'],
    'hint_spot': ['Turn with ↺ ↻, tap a spot for a follower, then ✓', 'Gira con ↺ ↻, toca un punto para un seguidor y ✓', 'Tournez avec ↺ ↻, touchez un point pour un partisan, puis ✓', 'Mit ↺ ↻ drehen, Punkt für Gefolgsmann antippen, dann ✓', 'Gire com ↺ ↻, toque num ponto para um seguidor e ✓', '用 ↺ ↻ 旋转，点位置放随从，再按 ✓', '↺ ↻ से घुमाएँ, अनुयायी के लिए जगह छुएँ, फिर ✓', 'أدر بـ ↺ ↻ والمس موضعًا لتابع ثم ✓'],
    'hint_none_left': ['No followers left: turn with ↺ ↻, then ✓', 'Sin seguidores: gira con ↺ ↻ y ✓', 'Plus de partisans : tournez avec ↺ ↻, puis ✓', 'Keine Gefolgsleute: mit ↺ ↻ drehen, dann ✓', 'Sem seguidores: gire com ↺ ↻ e ✓', '没有随从：用 ↺ ↻ 旋转后按 ✓', 'अनुयायी नहीं: ↺ ↻ से घुमाएँ, फिर ✓', 'لا أتباع: أدر بـ ↺ ↻ ثم ✓'],
    'scored': ['{names} scored {points} for a {kind}', '{names} anotó {points} por {kind}', '{names} a marqué {points} pour {kind}', '{names} erhielt {points} für {kind}', '{names} marcou {points} por {kind}', '{names}因{kind}得{points}分', '{names} को {kind} के {points} अंक', 'سجّل {names} {points} عن {kind}'],
    'score_chip': ['{name} {score} · ♟{left}'] * 8,
    'pan_left': ['Show more of the map to the left', 'Ver más del mapa a la izquierda', 'Voir plus de carte à gauche', 'Mehr Karte links zeigen', 'Ver mais do mapa à esquerda', '向左查看地图', 'नक़्शे का बायाँ हिस्सा देखें', 'اعرض المزيد من الخريطة يسارًا'],
    'pan_right': ['Show more of the map to the right', 'Ver más del mapa a la derecha', 'Voir plus de carte à droite', 'Mehr Karte rechts zeigen', 'Ver mais do mapa à direita', '向右查看地图', 'नक़्शे का दायाँ हिस्सा देखें', 'اعرض المزيد من الخريطة يمينًا'],
    'pan_up': ['Show more of the map above', 'Ver más del mapa arriba', 'Voir plus de carte en haut', 'Mehr Karte oben zeigen', 'Ver mais do mapa acima', '向上查看地图', 'नक़्शे का ऊपरी हिस्सा देखें', 'اعرض المزيد من الخريطة أعلى'],
    'pan_down': ['Show more of the map below', 'Ver más del mapa abajo', 'Voir plus de carte en bas', 'Mehr Karte unten zeigen', 'Ver mais do mapa abaixo', '向下查看地图', 'नक़्शे का निचला हिस्सा देखें', 'اعرض المزيد من الخريطة أسفل'],
    'spots_out': ['{count} more places off screen: tap a marker at the edge', '{count} lugares fuera de vista: toca una marca del borde', '{count} places hors écran : touchez une marque au bord', '{count} Plätze außerhalb: Markierung am Rand antippen', '{count} lugares fora da tela: toque numa marca na borda', '屏幕外还有 {count} 处：点击边缘的标记', '{count} जगहें स्क्रीन से बाहर: किनारे का निशान छुएँ', '{count} أماكن خارج الشاشة: المس علامة على الحافة'],
    'deck_left': ['{count} tiles left', 'Quedan {count} losetas', '{count} tuiles restantes', 'Noch {count} Plättchen', 'Restam {count} peças', '还剩 {count} 块', '{count} टाइलें बाक़ी', 'متبقٍ {count} بلاطة'],
    'final_line': ['{name}: {score} (end: cities {city}, roads {road}, cloisters {cloister}, meadows {field})',
                   '{name}: {score} (final: ciudades {city}, caminos {road}, claustros {cloister}, prados {field})',
                   '{name} : {score} (fin : villes {city}, routes {road}, cloîtres {cloister}, prés {field})',
                   '{name}: {score} (Ende: Städte {city}, Straßen {road}, Klöster {cloister}, Wiesen {field})',
                   '{name}: {score} (final: cidades {city}, estradas {road}, claustros {cloister}, prados {field})',
                   '{name}：{score}（终局：城市 {city}，道路 {road}，修道院 {cloister}，草地 {field}）',
                   '{name}: {score} (अंत: शहर {city}, सड़कें {road}, मठ {cloister}, चरागाह {field})',
                   '{name}: {score} (النهاية: مدن {city}، طرق {road}، أديرة {cloister}، مروج {field})'],
    'server_players': ['two to five players', 'de dos a cinco jugadores', 'deux à cinq joueurs', 'zwei bis fünf Spieler', 'dois a cinco jogadores', '需要两到五名玩家', 'दो से पाँच खिलाड़ी', 'من لاعبين إلى خمسة'],
    'server_unknown_player': ['unknown player', 'jugador desconocido', 'joueur inconnu', 'unbekannter Spieler', 'jogador desconhecido', '未知玩家', 'अज्ञात खिलाड़ी', 'لاعب غير معروف'],
    'server_game_over': ['game over', 'partida terminada', 'partie terminée', 'Spiel beendet', 'jogo encerrado', '游戏结束', 'खेल समाप्त', 'انتهت اللعبة'],
    'server_not_your_turn': ['not your turn', 'no es tu turno', 'ce n’est pas votre tour', 'du bist nicht dran', 'não é sua vez', '未轮到你', 'आपकी बारी नहीं', 'ليس دورك'],
    'server_choose': ['choose a place and a turn for the tile', 'elige lugar y giro para la loseta', 'choisissez une place et un sens pour la tuile', 'wähle Ort und Drehung für das Plättchen', 'escolha lugar e giro para a peça', '请选择板块的位置和方向', 'टाइल की जगह और दिशा चुनें', 'اختر مكانًا واتجاهًا للبلاطة'],
    'server_fit': ['the tile does not fit there', 'la loseta no encaja ahí', 'la tuile ne convient pas là', 'das Plättchen passt dort nicht', 'a peça não encaixa aí', '板块放不下', 'टाइल वहाँ मेल नहीं खाती', 'البلاطة لا تناسب هناك'],
    'server_spot': ['choose a spot on the tile you placed', 'elige un punto de la loseta colocada', 'choisissez un point de la tuile posée', 'wähle einen Punkt auf dem gelegten Plättchen', 'escolha um ponto da peça colocada', '请选择刚放板块上的位置', 'रखी गई टाइल पर जगह चुनें', 'اختر موضعًا على البلاطة الموضوعة'],
    'server_supply': ['you have no followers left', 'no te quedan seguidores', 'vous n’avez plus de partisans', 'du hast keine Gefolgsleute mehr', 'você não tem mais seguidores', '你没有随从了', 'आपके अनुयायी ख़त्म', 'لم يبق لديك أتباع'],
    'server_taken': ['that feature already has a follower', 'esa construcción ya tiene seguidor', 'cette construction a déjà un partisan', 'dort steht schon ein Gefolgsmann', 'essa construção já tem seguidor', '该区域已有随从', 'उस हिस्से पर पहले से अनुयायी है', 'على هذا البناء تابع بالفعل'],
}


def strings(index=0):
    return {'title': TITLES[index], **{key: values[index] for key, values in TEXTS.items()}}


def tile_types():
    """The tile table, read from the rules file (the game's own data)."""
    code = (DEST / f'{KIND}.server.js').read_text()
    body = code[code.index('var WM_TYPES = [') + len('var WM_TYPES = '):code.index('];', code.index('var WM_TYPES')) + 1]
    body = re.sub(r'([{,]\s*)([a-z]+):', r'\1"\2":', body).replace("'", '"')
    return json.loads(body)


PLACED = {'type': 'object', 'additionalProperties': False, 'required': ['t', 'r', 'x', 'y'],
          'properties': {'t': {'type': 'integer', 'minimum': 0, 'maximum': 23}, 'r': {'type': 'integer', 'minimum': 0, 'maximum': 3},
                         'x': {'type': 'integer'}, 'y': {'type': 'integer'}}}
FOLLOWER = {'type': 'object', 'additionalProperties': False, 'required': ['seat', 'x', 'y', 'f'],
            'properties': {'seat': {'type': 'integer', 'minimum': 0, 'maximum': 4}, 'x': {'type': 'integer'}, 'y': {'type': 'integer'},
                           'f': {'type': 'integer', 'minimum': 0, 'maximum': 9}}}
COMMON = {
    'phase': {'enum': ['play', 'over']},
    'tiles': {'type': 'array', 'minItems': 1, 'maxItems': 72, 'items': PLACED},
    'followers': {'type': 'array', 'maxItems': 35, 'items': FOLLOWER},
    'discarded': {'type': 'array', 'items': {'type': 'integer', 'minimum': 0, 'maximum': 23}},
    'current': {'type': ['integer', 'null'], 'minimum': 0, 'maximum': 23},
    'turn': {'type': 'integer', 'minimum': 0, 'maximum': 4},
    'scores': {'type': 'array', 'minItems': 2, 'maxItems': 5, 'items': {'type': 'integer', 'minimum': 0}},
    'supply': {'type': 'array', 'minItems': 2, 'maxItems': 5, 'items': {'type': 'integer', 'minimum': 0, 'maximum': 7}},
    'last': {'type': ['object', 'null']},
    'final': {'type': ['array', 'null']},
    'winners': {'type': ['array', 'null'], 'items': {'type': 'integer'}},
    'turn_no': {'type': 'integer', 'minimum': 0},
}
SCHEMAS = {
    'state': {'$schema': 'https://json-schema.org/draft/2020-12/schema', 'type': 'object', 'additionalProperties': False,
              'required': list(COMMON) + ['deck'],
              'properties': {**COMMON, 'deck': {'type': 'array', 'maxItems': 71, 'items': {'type': 'integer', 'minimum': 0, 'maximum': 23}}}},
    'move': {'$schema': 'https://json-schema.org/draft/2020-12/schema', 'type': 'object', 'additionalProperties': False,
             'required': ['x', 'y', 'r'],
             'properties': {'x': {'type': 'integer', 'minimum': 0, 'maximum': 200}, 'y': {'type': 'integer', 'minimum': 0, 'maximum': 200},
                            'r': {'type': 'integer', 'minimum': 0, 'maximum': 3}, 'f': {'type': ['integer', 'null'], 'minimum': 0, 'maximum': 9}}},
    'view': {'$schema': 'https://json-schema.org/draft/2020-12/schema', 'type': 'object', 'additionalProperties': False,
             'required': list(COMMON) + ['deck', 'me', 'winner'],
             'properties': {**COMMON, 'deck': {'type': 'integer', 'minimum': 0, 'maximum': 71},
                            'me': {'type': 'integer', 'minimum': -1, 'maximum': 4}, 'winner': {'type': ['integer', 'null'], 'minimum': -1, 'maximum': 4}}},
}


def schemas():
    return copy.deepcopy(SCHEMAS)


# ---- art (all original) ---------------------------------------------------------
SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="{0}">'
MID = {0: (50, 0), 1: (100, 50), 2: (50, 100), 3: (0, 50)}
GRASS, GRASS_DARK, STONE, STONE_DARK, WALL, ROAD, ROAD_EDGE = '#77b255', '#5e9442', '#c9a06a', '#a97c47', '#6b4526', '#efe2c0', '#8e7a52'
PLAYER_KEYS = ['amber', 'jade', 'rose', 'sky', 'violet']
PLAYER_HEX = ['#ffb347', '#3fd6a0', '#ff6f91', '#5cc8ff', '#c49bff']


def city_path(sides):
    """A city area for a set of sides, drawn for a base set and turned."""
    s = sorted(sides)
    if len(s) == 4:
        return '<rect x="0" y="0" width="100" height="100"/>', 0
    if len(s) == 1:
        return '<path d="M0 0H100Q50 56 0 0Z"/>', s[0]
    if len(s) == 2:
        if (s[1] - s[0]) % 4 == 2:     # opposite sides: a band, base east-west
            return '<path d="M0 0Q50 34 100 0V100Q50 66 0 100Z"/>', (s[0] - 1) % 4
        a = s[0] if (s[0] + 1) % 4 == s[1] else s[1]   # adjacent: a then a+1; base west+north (a = 3)
        return '<path d="M0 0H100Q22 22 0 100Z"/>', (a + 1) % 4
    missing = ({0, 1, 2, 3} - set(s)).pop()             # three sides: base missing south
    return '<path d="M0 0H100V100Q50 30 0 100Z"/>', (missing - 2) % 4


def road_svg(sides, junction, cloister, city_sides):
    parts = []
    if len(sides) == 2:
        (ax, ay), (bx, by) = MID[sides[0]], MID[sides[1]]
        d = f'M{ax} {ay}L{bx} {by}' if (sides[1] - sides[0]) % 4 == 2 else f'M{ax} {ay}Q50 50 {bx} {by}'
    else:
        ax, ay = MID[sides[0]]
        reach = 50 if junction else 36 if (cloister or city_sides) else 50
        ex, ey = ax + (50 - ax) * reach / 50, ay + (50 - ay) * reach / 50
        d = f'M{ax} {ay}L{ex:.0f} {ey:.0f}'
    parts.append(f'<path d="{d}" fill="none" stroke="{ROAD_EDGE}" stroke-width="13" stroke-linecap="butt"/>')
    parts.append(f'<path d="{d}" fill="none" stroke="{ROAD}" stroke-width="9" stroke-linecap="butt"/>')
    return ''.join(parts)


def shield_svg(x, y):
    return (f'<g transform="translate({x:.0f} {y:.0f})"><path d="M-8 -9H8V0Q8 8 0 11Q-8 8 -8 0Z" fill="#2f5bd3" stroke="#f3f0e6" stroke-width="2"/>'
            '<path d="M0 -6V8M-5 -1H5" stroke="#f3f0e6" stroke-width="2"/></g>')


def tile_svg(T):
    parts = [SVG.format('0 0 100 100'), f'<rect width="100" height="100" fill="{GRASS}"/>']
    # meadow tufts in fixed places, under everything else
    for (x, y) in [(14, 30), (78, 22), (30, 82), (86, 74), (52, 60)]:
        parts.append(f'<path d="M{x} {y}l-3 -5M{x} {y}l0 -6M{x} {y}l3 -5" stroke="{GRASS_DARK}" stroke-width="1.6" stroke-linecap="round"/>')
    city_sides = [s for c in T['cities'] for s in c['s']]
    for c in T['cities']:
        shape, turn = city_path(c['s'])
        parts.append(f'<g transform="rotate({90 * turn} 50 50)" fill="{STONE}" stroke="{WALL}" stroke-width="3">{shape}</g>')
        # roofs inside the city
        parts.append(f'<g transform="rotate({90 * turn} 50 50)" fill="{STONE_DARK}" opacity=".55">'
                     + ('<path d="M40 6l5-5l5 5zM56 8l4-4l4 4z"/>' if len(c['s']) == 1 else '<path d="M30 12l6-6l6 6zM52 10l5-5l5 5zM16 30l5-5l5 5z"/>')
                     + '</g>')
    singles = [r['s'] for r in T['roads'] if len(r['s']) == 1]
    junction = len(singles) >= 3
    for r in T['roads']:
        parts.append(road_svg(r['s'], junction, bool(T.get('cloister')), city_sides))
    if junction:
        parts.append(f'<rect x="41" y="41" width="18" height="18" fill="#8a5a3a" stroke="{WALL}" stroke-width="2"/><path d="M39 43l11-9l11 9z" fill="#b5442e"/>')
    if T.get('cloister'):
        cx, cy = T['cloister']
        parts.append(f'<g transform="translate({cx} {cy})"><rect x="-14" y="-6" width="28" height="22" fill="#e6d3a8" stroke="{WALL}" stroke-width="2"/>'
                     f'<path d="M-17 -5L0 -19L17 -5Z" fill="#b5442e" stroke="{WALL}" stroke-width="2"/><rect x="-4" y="5" width="8" height="11" fill="{WALL}"/></g>')
    for c in T['cities']:
        if c.get('shield'):
            ax, ay = c['a']
            parts.append(shield_svg(ax + (50 - ax) * 0.25 + 12, ay + (50 - ay) * 0.25 - 4))
    parts.append('<rect x=".5" y=".5" width="99" height="99" fill="none" stroke="#2c3a1f" stroke-opacity=".5"/></svg>')
    return ''.join(parts)


def follower_svg(color):
    return (SVG.format('0 0 28 30') + f'<path d="M14 2a5 5 0 1 1 0 10a5 5 0 1 1 0-10zM5 13h18l3 7h-6l2 8h-7l-1-5l-1 5H6l2-8H2z" fill="{color}" stroke="#1d1d1d" stroke-width="1.6" stroke-linejoin="round"/></svg>')


def frame_svg(color, dash=''):
    return SVG.format('0 0 100 100') + f'<rect x="3" y="3" width="94" height="94" fill="none" stroke="{color}" stroke-width="6"{dash}/></svg>'


def arrow_svg(clockwise):
    cx = cy = 36
    r = 17
    m = 1 if clockwise else -1
    start = (cx - m * r, cy)
    theta = math.radians(45)
    end = (cx + m * r * math.cos(theta), cy + r * math.sin(theta))
    d = (-m * math.sin(theta), math.cos(theta))
    perp = (d[1], -d[0])
    tip = (end[0] + d[0] * 9, end[1] + d[1] * 9)
    a = (end[0] + perp[0] * 8, end[1] + perp[1] * 8)
    b = (end[0] - perp[0] * 8, end[1] - perp[1] * 8)
    f = lambda p: f'{p[0]:.1f} {p[1]:.1f}'
    return (SVG.format('0 0 72 72') + '<circle cx="36" cy="36" r="33" fill="#2f3b22" stroke="#e9c46a" stroke-width="3"/>'
            f'<path d="M{f(start)}A{r} {r} 0 1 {1 if clockwise else 0} {f(end)}" fill="none" stroke="#ffe9b0" stroke-width="6" stroke-linecap="round"/>'
            f'<path d="M{f(tip)}L{f(a)}L{f(b)}Z" fill="#ffe9b0"/></svg>')


PLACE_OK = (SVG.format('0 0 72 72') + '<circle cx="36" cy="36" r="33" fill="#2f6b3a" stroke="#9dff9f" stroke-width="3"/>'
            '<path d="M21 37l10 10l20-22" fill="none" stroke="#eaffea" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></svg>')
OPEN = SVG.format('0 0 100 100') + '<rect x="6" y="6" width="88" height="88" rx="8" fill="#ffe08a" fill-opacity=".16" stroke="#ffe08a" stroke-width="4" stroke-dasharray="10 7"/></svg>'
SPOT = SVG.format('0 0 42 42') + '<circle cx="21" cy="21" r="15" fill="#fff6d8" fill-opacity=".25" stroke="#fff6d8" stroke-width="3.5"/></svg>'
SPOT_ON = SVG.format('0 0 42 42') + '<circle cx="21" cy="21" r="17" fill="none" stroke="#ffe08a" stroke-width="5"/></svg>'


def uri(svg):
    return 'data:image/svg+xml;base64,' + base64.b64encode(svg.encode()).decode()


def asset(svg):
    return {'uri': uri(svg), 'media_type': 'image/svg+xml'}


def specification():
    table = tile_types()
    assets = {f"tile_{T['n']}": asset(tile_svg(T)) for T in table}
    for key, color in zip(PLAYER_KEYS, PLAYER_HEX):
        assets[f'follower_{key}'] = asset(follower_svg(color))
        assets[f'frame_{key}'] = asset(frame_svg(color))
    assets.update({'frame_ok': asset(frame_svg('#9dff9f', ' stroke-dasharray="12 7"')), 'open': asset(OPEN), 'spot': asset(SPOT),
                   'spot_on': asset(SPOT_ON), 'rot_cw': asset(arrow_svg(True)), 'rot_ccw': asset(arrow_svg(False)), 'place_ok': asset(PLACE_OK)})
    assets['marker'] = asset(SVG.format('0 0 36 36') + '<circle cx="18" cy="18" r="14" fill="#ffe08a" fill-opacity=".22" stroke="#ffe08a" stroke-width="3" stroke-dasharray="6 4"/>'
                             '<circle cx="18" cy="18" r="4" fill="#ffe08a"/></svg>')
    for name, turn in (('pan_up', 0), ('pan_right', 90), ('pan_down', 180), ('pan_left', 270)):
        assets[name] = asset(SVG.format('0 0 48 48') + '<circle cx="24" cy="24" r="22" fill="#2f3b22" fill-opacity=".9" stroke="#e9c46a" stroke-width="3"/>'
                             f'<path transform="rotate({turn} 24 24)" d="M24 12L35 28H13Z" fill="#ffe9b0"/></svg>')
    server = (DEST / f'{KIND}.server.js').read_text()
    shared = server[server.index('// ---- shared rules'):server.index('// ---- end shared rules ----')]
    return {'format': 'buildplay-ui', 'version': 1, 'viewport': {'width': 600, 'height': 826},
            'motion': {'move_ms': 600, 'turn_pause_ms': 450},
            'assets': assets,
            'boards': [
                {'id': 'hud', 'kind': 'zone', 'x': 0, 'y': 0, 'width': 600, 'height': 96, 'color': '#1f2a17', 'line_color': '#1f2a17'},
                {'id': 'map', 'kind': 'zone', 'x': 0, 'y': 96, 'width': 600, 'height': 520, 'color': '#2b3a20', 'line_color': '#2b3a20'},
                {'id': 'tools', 'kind': 'zone', 'x': 0, 'y': 616, 'width': 600, 'height': 210, 'color': '#1f2a17', 'line_color': '#1f2a17'}],
            'piece_types': {
                'tile': {'shape': 'image', 'width': 100, 'height': 100, 'asset': 'tile_D', 'action_outline': 'rect'},
                'follower': {'shape': 'image', 'width': 28, 'height': 30, 'asset': 'follower_amber'},
                'frame': {'shape': 'image', 'width': 100, 'height': 100, 'asset': 'frame_ok'}},
            'strings': strings(),
            'ui_code': 'const SOURCE_STRINGS=' + json.dumps(strings(), ensure_ascii=False) + ';\n' + shared + '\n' +
                       (DEST / f'{KIND}.ui.js').read_text()}


# ---- unit test cases ----------------------------------------------------------
TILE_COLOR = {'C': STONE, 'R': ROAD, 'F': GRASS}


def illustration(view, caption):
    """A small text-free map: each tile drawn as its four edge colours."""
    table = tile_types()
    tiles = view['tiles']
    xs, ys = [t['x'] for t in tiles], [t['y'] for t in tiles]
    w, h = max(xs) - min(xs) + 1, max(ys) - min(ys) + 1
    size = min(380 / w, 200 / h)
    ox, oy = (400 - w * size) / 2 - min(xs) * size, (220 - h * size) / 2 - min(ys) * size
    parts = [SVG.format('0 0 400 220'), '<rect width="400" height="220" fill="#2b3a20"/>']
    for t in tiles:
        x, y = ox + t['x'] * size, oy + t['y'] * size
        T = table[t['t']]
        parts.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="{size:.1f}" height="{size:.1f}" fill="{GRASS}" stroke="#2c3a1f" stroke-width=".8"/>')
        for side in range(4):
            e = T['edges'][(side - t['r']) % 4]
            if e == 'F':
                continue
            cx, cy = x + size / 2, y + size / 2
            pts = {0: [(x, y), (x + size, y)], 1: [(x + size, y), (x + size, y + size)], 2: [(x + size, y + size), (x, y + size)], 3: [(x, y + size), (x, y)]}[side]
            if e == 'C':
                parts.append(f'<path d="M{pts[0][0]:.1f} {pts[0][1]:.1f}L{pts[1][0]:.1f} {pts[1][1]:.1f}L{cx:.1f} {cy:.1f}Z" fill="{STONE}"/>')
            else:
                mx, my = (pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2
                parts.append(f'<path d="M{mx:.1f} {my:.1f}L{cx:.1f} {cy:.1f}" stroke="{ROAD}" stroke-width="{max(1.5, size / 9):.1f}"/>')
    for f in view['followers']:
        x, y = ox + (f['x'] + 0.5) * size, oy + (f['y'] + 0.5) * size
        parts.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{max(2, size / 6):.1f}" fill="{PLAYER_HEX[f["seat"]]}" stroke="#111" stroke-width=".8"/>')
    parts.append('</svg>')
    return {'caption': caption, 'svg': ''.join(parts)}


def players():
    return [{'id': f'u{i + 1}', 'kind': 'human', 'display_name': n, 'picture_url': '', 'max_loss': 0, 'active': True}
            for i, n in enumerate(['Alice', 'Bob'])]


def play(logic, seed, chooser='computerMove'):
    ctx = {'players': players(), 'pot': 0, 'move_count': 0}
    result = logic.call('newMatch', ctx=ctx, seed=seed)
    steps = []
    for i in range(200):
        ctx['move_count'] = i
        state, pid, s = result['state'], result['turn'][0], seed * 1000 + i
        move = logic.call(chooser, state, pid, ctx=ctx, seed=s)
        result = logic.call('applyMove', state, pid, move, ctx=ctx, seed=s)
        steps.append((copy.deepcopy(ctx), state, pid, move, result, s))
        if result['turn'] is None:
            return steps
    raise RuntimeError('Walled Meadows did not finish')


def package():
    code = (DEST / f'{KIND}.server.js').read_text()
    game_schemas = schemas()
    logic = GameLogic(code, game_schemas=game_schemas)
    steps = play(logic, 3)
    first = lambda pred: next(s for s in steps if pred(s))
    selected = [('initial', 'The first tile, next to the start tile', steps[0]),
                ('intermediate', 'A tile placed with a follower on it', first(lambda s: s[3].get('f') is not None)),
                ('intermediate', 'A finished feature scores and its followers come back', first(lambda s: s[4]['state']['last']['events'])),
                ('terminal', 'Final count: unfinished features and meadows', steps[-1])]
    cases = []
    for kind, label, (cctx, state, pid, move, after, seed) in selected:
        other = next(p['id'] for p in cctx['players'] if p['id'] != pid)
        before = [logic.call('viewFor', state, who, ctx=cctx, seed=seed) for who in (pid, other)]
        nctx = {**cctx, 'move_count': cctx['move_count'] + 1}
        after_views = [logic.call('viewFor', after['state'], who, ctx=nctx, seed=seed) for who in (pid, other)]
        case = {'name': label, 'description': RULES[0], 'kind': kind, 'ctx': {**cctx, 'seed': seed}, 'state': state,
                'view_of_mover': before[0], 'view_of_other': before[1], 'player_id': pid, 'other_player_id': other, 'move': move,
                'expected_state': after['state'], 'expected_turn': after['turn'],
                'expected_view_of_mover': after_views[0], 'expected_view_of_other': after_views[1],
                'images': [illustration(v, c) for v, c in zip(before + after_views, ['Before: mover', 'Before: other player', 'After: mover', 'After: other player'])]}
        if 'payouts' in after:
            case['expected_payouts'] = after['payouts']
        if 'outcome' in after:
            case['expected_outcome'] = after['outcome']
        cases.append(case)
    final = cases[-1]['images'][2]['svg'].removeprefix(SVG.format('0 0 400 220')).removesuffix('</svg>')
    cover = (SVG.format('0 0 800 450') + '<rect width="800" height="450" fill="#2b3a20"/>'
             f'<g transform="translate(0 5) scale(2)">{final}</g></svg>')
    return {'name': TITLES[0], 'alternative_names': reviewed_names(TITLES[0]), 'description': RULES[0], 'allowed_player_counts': [2, 3, 4, 5], 'all_state_public': False,
            'server_code': code, 'declarative_ui': specification(),
            'game_addition_request_id_and_secret': f'example-only-declarative-{KIND}-replace-before-publishing',
            'rules': RULES[0], 'ui_instructions': UI_RULES[0],
            'tutorial': {'text': RULES[0], 'html': '<meta name="viewport" content="width=device-width,initial-scale=1"><p>' + html.escape(RULES[0]) + '</p>'},
            'images': [{'caption': 'Cover', 'svg': cover}, cases[1]['images'][0], cases[2]['images'][2], {**cases[-1]['images'][2], 'caption': 'Finished map'}],
            'unit_tests': {**{key + '_schema': value for key, value in game_schemas.items()}, 'cases': cases},
            'translations': {locale: {'display_name': TITLES[i], 'short_description': RULES[i],
                                      'game_logic_rules': RULES[i], 'game_ui_rules': UI_RULES[i],
                                      'tutorial_strings': {RULES[0]: RULES[i]}, 'client_strings': strings(i)}
                             for i, locale in enumerate(LOCALES) if i}}


def main():
    payload = package()
    target = DEST / f'{KIND}.json'
    target.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + '\n')
    print(f'{target.name}: {len(json.dumps(payload).encode())} bytes')


if __name__ == '__main__':
    main()
