"""Build the original Crosswind Cove declarative game package."""
from __future__ import annotations

import base64
import html
import json
from pathlib import Path

from game_platform.game_logic import GameLogic

DEST = Path(__file__).resolve().parents[1] / 'games' / 'declarative'
LOCALES = ('en', 'es', 'fr', 'de', 'pt', 'zh', 'hi', 'ar')
TITLES = ('Crosswind Cove', 'Cala Viento Cruzado', 'Crique des vents', 'Querwindbucht',
          'Enseada do Vento Cruzado', '横风湾', 'तिरछी हवा की खाड़ी', 'خليج الرياح المتقاطعة')
DESCRIPTIONS = (
    'Chart a course through nine ports, haul cargo, and outscore rival crews.',
    'Navega entre nueve puertos, transporta carga y supera a las demás tripulaciones.',
    'Naviguez entre neuf ports, transportez des cargaisons et devancez les équipages rivaux.',
    'Segle zwischen neun Häfen, transportiere Fracht und übertriff die anderen Crews.',
    'Navegue entre nove portos, transporte carga e supere as outras tripulações.',
    '在九座港口之间航行、运送货物，并争取超过其他船队。',
    'नौ बंदरगाहों के बीच जहाज़ चलाएँ, माल ढोएँ और दूसरे दलों से ज़्यादा अंक पाएँ।',
    'أبحر بين تسعة موانئ وانقل البضائع وتفوّق على الأطقم المنافسة.',
)
RULES = (
    'Two to four crews take one action each round for ten rounds. Sail along a lane and collect one cargo shown at the destination island; the central harbor produces nothing. Crews can share ports. Build on an island with no hideout by spending 1 timber and 1 canvas for 2 points. At the central harbor, spend 1 timber and 1 spice for a 3-point delivery, spend 2 canvas once to rig your ship for dashed shortcuts, or trade 2 identical cargo for 1 different cargo. Everyone starts with 1 timber and 1 canvas. Highest score wins; tied crews share the win.',
    'De dos a cuatro tripulaciones realizan una acción por ronda durante diez rondas. Navega por una ruta y recoge una carga del tipo indicado en la isla de destino; el puerto central no produce nada. Las tripulaciones pueden compartir puerto. En una isla libre, gasta 1 madera y 1 lona para construir un refugio y ganar 2 puntos. En el puerto central, entrega 1 madera y 1 especia por 3 puntos, gasta 2 lonas una sola vez para aparejar tu barco y usar los atajos punteados, o cambia 2 cargas iguales por 1 distinta. Cada tripulación empieza con 1 madera y 1 lona. Gana la puntuación más alta; los empatados comparten la victoria.',
    'Deux à quatre équipages jouent une action par manche pendant dix manches. Suivez une route et prenez une unité de cargaison indiquée sur l’île d’arrivée. Le port central ne produit rien. Les équipages peuvent partager un port. Sur une île sans repaire, dépensez 1 bois et 1 toile pour bâtir un repaire et gagner 2 points. Au port central, livrez 1 bois et 1 épice pour 3 points, dépensez une seule fois 2 toiles pour gréer votre navire et ouvrir les raccourcis pointillés, ou échangez 2 cargaisons identiques contre 1 différente. Chaque équipage commence avec 1 bois et 1 toile. Le meilleur score gagne; les ex æquo partagent la victoire.',
    'Zwei bis vier Crews führen in zehn Runden je eine Aktion aus. Segle auf einer Route und sammle eine auf der Zielinsel angezeigte Fracht. Der Zentralhafen liefert keine Fracht. Crews dürfen sich Häfen teilen. Baue auf einer Insel ohne Versteck mit 1 Holz und 1 Segeltuch ein Versteck für 2 Punkte. Liefere im Zentralhafen 1 Holz und 1 Gewürz für 3 Punkte, gib einmalig 2 Segeltücher aus, um Abkürzungen auf gestrichelten Routen freizuschalten, oder tausche 2 gleiche Frachten gegen 1 andere. Jede Crew startet mit 1 Holz und 1 Segeltuch. Die höchste Punktzahl gewinnt. Bei Gleichstand teilen sich die Crews den Sieg.',
    'De duas a quatro tripulações fazem uma ação por rodada durante dez rodadas. Navegue por uma rota e colete uma carga do tipo indicado na ilha de destino. O porto central não produz carga. Tripulações podem compartilhar portos. Numa ilha sem esconderijo, gaste 1 madeira e 1 lona para construir um e ganhar 2 pontos. No porto central, entregue 1 madeira e 1 especiaria por 3 pontos, gaste 2 lonas uma única vez para equipar o navio e abrir os atalhos tracejados, ou troque 2 cargas iguais por 1 diferente. Todos começam com 1 madeira e 1 lona. Vence a maior pontuação; em caso de empate, a vitória é compartilhada.',
    '两至四支船队进行十轮游戏，每轮各执行一次行动。沿航线航行可在目的岛获得一份标示货物，中央港不产货。多支船队可以停在同一港口。在没有据点的岛上花费 1 木材和 1 帆布建造据点，获得 2 分。在中央港，交付 1 木材和 1 香料可得 3 分，也可花费 2 帆布升级一次船只以使用虚线捷径，或用 2 份相同货物换 1 份其他货物。每队起始有 1 木材和 1 帆布。分数最高者获胜，同分并列获胜。',
    'दो से चार दल दस दौर खेलते हैं। हर दौर में एक काम करें। किसी मार्ग पर अगले द्वीप तक जाएँ और वहाँ दिखाए गए माल की एक इकाई लें। केंद्रीय बंदरगाह में माल नहीं मिलता। कई दल एक बंदरगाह पर रह सकते हैं। खाली द्वीप पर 1 लकड़ी और 1 पाल का कपड़ा खर्च करके अड्डा बनाएँ और 2 अंक पाएँ। केंद्रीय बंदरगाह में 1 लकड़ी और 1 मसाला देकर 3 अंक लें, या एक बार 2 पाल के कपड़े देकर बिंदीदार छोटे रास्ते खोलें, या एक तरह के 2 माल के बदले दूसरी तरह का 1 माल लें। हर दल के पास शुरुआत में 1 लकड़ी और 1 पाल का कपड़ा है। सबसे ज़्यादा अंक वाले दल जीतते हैं।',
    'ينفّذ طاقمان إلى أربعة أطقم إجراءً واحدًا في كل جولة على مدى عشر جولات. أبحر على مسار واجمع وحدة من البضاعة المبيّنة في جزيرة الوصول. الميناء المركزي لا ينتج بضائع. يمكن للأطقم أن تتشارك الموانئ. أنفق 1 خشب و1 قماش شراع لبناء مخبأ في جزيرة خالية منه وكسب نقطتين. في الميناء المركزي سلّم 1 خشب و1 توابل مقابل 3 نقاط، أو أنفق 2 قماش شراع مرة واحدة لتجهيز السفينة وفتح المسارات المتقطعة، أو بادل وحدتين متماثلتين بوحدة مختلفة. يبدأ الجميع بوحدة خشب ووحدة قماش شراع. يفوز صاحب أعلى نقاط ويتقاسم المتعادلون الفوز.',
)
INSTRUCTIONS = (
    'Tap a gold destination or drag your ship there. Use the action buttons to build, deliver, rig or trade when available. Cargo and points are shown for every crew.',
    'Toca un destino dorado o arrastra tu barco hasta él. Usa los botones disponibles para construir, entregar, aparejar o comerciar. Se muestran las cargas y los puntos de cada tripulación.',
    'Touchez une destination dorée ou faites-y glisser votre navire. Utilisez les boutons disponibles pour bâtir, livrer, gréer ou échanger. Les cargaisons et les points de chaque équipage sont affichés.',
    'Tippe auf ein goldenes Ziel oder ziehe dein Schiff dorthin. Nutze verfügbare Schaltflächen zum Bauen, Liefern, Aufrüsten oder Tauschen. Fracht und Punkte sind für alle Crews sichtbar.',
    'Toque num destino dourado ou arraste seu navio até ele. Use os botões disponíveis para construir, entregar, equipar ou trocar. A carga e os pontos de todas as tripulações ficam visíveis.',
    '点击金色目的地，或将船拖过去。用可用的按钮建造、交货、升级或交易。每队的货物和分数都可见。',
    'सुनहरे ठिकाने पर टैप करें या जहाज़ वहाँ खींचें। उपलब्ध बटन से अड्डा बनाएँ, माल पहुँचाएँ, जहाज़ सुधारें या अदला-बदली करें। सभी दलों का माल और अंक दिखाई देते हैं।',
    'المس وجهة ذهبية أو اسحب سفينتك إليها. استخدم الأزرار المتاحة للبناء أو التسليم أو التجهيز أو التبادل. تظهر بضائع كل طاقم ونقاطه.',
)
TEXT = {
    'crew': ('Crew {n}', 'Equipo {n}', 'Équipage {n}', 'Crew {n}', 'Equipe {n}', '船队 {n}', 'दल {n}', 'الطاقم {n}'),
    'round': ('Round {n} / 10', 'Ronda {n} / 10', 'Manche {n} / 10', 'Runde {n} / 10', 'Rodada {n} / 10', '第 {n} / 10 轮', 'दौर {n} / 10', 'الجولة {n} / 10'),
    'waiting': ('{name} to play', 'Turno de {name}', 'Au tour de {name}', '{name} ist dran', 'Vez de {name}', '轮到 {name}', '{name} की बारी', 'دور {name}'),
    'winner': ('{name} wins', 'Gana {name}', '{name} gagne', '{name} gewinnt', '{name} venceu', '{name} 获胜', '{name} जीता', 'فاز {name}'),
    'tie': ('Shared victory', 'Victoria compartida', 'Victoire partagée', 'Geteilter Sieg', 'Vitória compartilhada', '并列获胜', 'साझा जीत', 'فوز مشترك'),
    'history': ('Match history', 'Historial', 'Historique', 'Spielverlauf', 'Histórico', '对局记录', 'खेल का इतिहास', 'سجل المباراة'),
    'ended': ('Match ended', 'Partida terminada', 'Partie terminée', 'Spiel beendet', 'Partida encerrada', '对局结束', 'खेल समाप्त', 'انتهت المباراة'),
    'points': ('{n} pts', '{n} pts', '{n} pts', '{n} Pkt', '{n} pts', '{n} 分', '{n} अंक', '{n} نقطة'),
    'harbor': ('Central harbor', 'Puerto central', 'Port central', 'Zentralhafen', 'Porto central', '中央港', 'केंद्रीय बंदरगाह', 'الميناء المركزي'),
    'island': ('Island {n} · {cargo}', 'Isla {n} · {cargo}', 'Île {n} · {cargo}', 'Insel {n} · {cargo}', 'Ilha {n} · {cargo}', '{n} 号岛 · {cargo}', 'द्वीप {n} · {cargo}', 'الجزيرة {n} · {cargo}'),
    'sail_to': ('Sail to {island}', 'Navegar a {island}', 'Naviguer vers {island}', 'Segle nach {island}', 'Navegar até {island}', '驶往 {island}', '{island} जाएँ', 'أبحر إلى {island}'),
    'ship_at': ('Ship of {name} at {island}', 'Barco de {name} en {island}', 'Navire de {name} à {island}', 'Schiff von {name} bei {island}', 'Navio de {name} em {island}', '{name} 的船停在 {island}', '{island} में {name} का जहाज़', 'سفينة {name} في {island}'),
    'hideout_at': ('Hideout of {name} at {island}', 'Refugio de {name} en {island}', 'Repaire de {name} à {island}', 'Versteck von {name} bei {island}', 'Esconderijo de {name} em {island}', '{name} 的据点在 {island}', '{island} में {name} का अड्डा', 'مخبأ {name} في {island}'),
    'cargo_count': ('{name} has {n} × {cargo}', '{name} tiene {n} × {cargo}', '{name} a {n} × {cargo}', '{name} hat {n} × {cargo}', '{name} tem {n} × {cargo}', '{name} 有 {n} 份{cargo}', '{name} के पास {n} × {cargo}', 'لدى {name} {n} × {cargo}'),
    'timber': ('Timber', 'Madera', 'Bois', 'Holz', 'Madeira', '木材', 'लकड़ी', 'خشب'),
    'canvas': ('Canvas', 'Lona', 'Toile', 'Segeltuch', 'Lona', '帆布', 'पाल का कपड़ा', 'قماش شراع'),
    'spice': ('Spice', 'Especia', 'Épice', 'Gewürz', 'Especiaria', '香料', 'मसाला', 'توابل'),
    'build': ('Build · 1 timber + 1 canvas · +2 pts', 'Construir · 1 madera + 1 lona · +2 pts', 'Bâtir · 1 bois + 1 toile · +2 pts', 'Bauen · 1 Holz + 1 Segeltuch · +2 Pkt', 'Construir · 1 madeira + 1 lona · +2 pts', '建造 · 1 木材 + 1 帆布 · +2 分', 'अड्डा · 1 लकड़ी + 1 पाल का कपड़ा · +2 अंक', 'بناء · 1 خشب + 1 قماش شراع · +2 نقطة'),
    'deliver': ('Deliver · 1 timber + 1 spice · +3 pts', 'Entregar · 1 madera + 1 especia · +3 pts', 'Livrer · 1 bois + 1 épice · +3 pts', 'Liefern · 1 Holz + 1 Gewürz · +3 Pkt', 'Entregar · 1 madeira + 1 especiaria · +3 pts', '交货 · 1 木材 + 1 香料 · +3 分', 'पहुँचाएँ · 1 लकड़ी + 1 मसाला · +3 अंक', 'تسليم · 1 خشب + 1 توابل · +3 نقاط'),
    'rig': ('Open shortcuts · 2 canvas', 'Abrir atajos · 2 lonas', 'Ouvrir les raccourcis · 2 toiles', 'Abkürzungen öffnen · 2 Segeltücher', 'Abrir atalhos · 2 lonas', '开放捷径 · 2 帆布', 'छोटे रास्ते खोलें · 2 पाल के कपड़े', 'افتح الطرق المختصرة · 2 قماش شراع'),
    'trade': ('Trade 2 {give} → 1 {take}', 'Cambiar 2 {give} → 1 {take}', 'Échanger 2 {give} → 1 {take}', 'Tausche 2 {give} → 1 {take}', 'Trocar 2 {give} → 1 {take}', '用 2 {give} 换 1 {take}', '2 {give} → 1 {take} बदलें', 'بادل 2 {give} ← 1 {take}'),
    'choose_action': ('Tap a gold port or choose an action', 'Toca un puerto dorado o elige una acción', 'Touchez un port doré ou choisissez une action', 'Tippe auf einen goldenen Hafen oder wähle eine Aktion', 'Toque num porto dourado ou escolha uma ação', '点击金色港口或选择行动', 'सुनहरा बंदरगाह या कोई काम चुनें', 'المس ميناءً ذهبيًا أو اختر إجراءً'),
    'last_sail': ('{name} sailed to island {n} · +1 {cargo}', '{name} llegó a la isla {n} · +1 {cargo}', '{name} arrive à l’île {n} · +1 {cargo}', '{name} segelt zu Insel {n} · +1 {cargo}', '{name} chegou à ilha {n} · +1 {cargo}', '{name} 抵达 {n} 号岛 · +1 {cargo}', '{name} द्वीप {n} पहुँचा · +1 {cargo}', 'أبحر {name} إلى الجزيرة {n} · +1 {cargo}'),
    'last_harbor': ('{name} entered the central harbor', '{name} llegó al puerto central', '{name} arrive au port central', '{name} erreicht den Zentralhafen', '{name} chegou ao porto central', '{name} 抵达中央港', '{name} केंद्रीय बंदरगाह पहुँचा', 'وصل {name} إلى الميناء المركزي'),
    'last_build': ('{name} built a hideout · +2 pts', '{name} construyó un refugio · +2 pts', '{name} bâtit un repaire · +2 pts', '{name} baut ein Versteck · +2 Pkt', '{name} construiu um esconderijo · +2 pts', '{name} 建造了据点 · +2 分', '{name} ने अड्डा बनाया · +2 अंक', 'بنى {name} مخبأً · +2 نقطة'),
    'last_deliver': ('{name} delivered cargo · +3 pts', '{name} entregó carga · +3 pts', '{name} livre la cargaison · +3 pts', '{name} liefert Fracht · +3 Pkt', '{name} entregou carga · +3 pts', '{name} 交付了货物 · +3 分', '{name} ने माल पहुँचाया · +3 अंक', 'سلّم {name} البضاعة · +3 نقاط'),
    'last_rig': ('{name} unlocked shortcuts', '{name} abrió los atajos', '{name} ouvre les raccourcis', '{name} schaltet Abkürzungen frei', '{name} abriu atalhos', '{name} 开通了捷径', '{name} ने छोटे रास्ते खोले', 'فتح {name} الطرق المختصرة'),
    'last_trade': ('{name} traded 2 {give} → 1 {take}', '{name} cambió 2 {give} → 1 {take}', '{name} échange 2 {give} → 1 {take}', '{name} tauscht 2 {give} → 1 {take}', '{name} trocou 2 {give} → 1 {take}', '{name} 用 2 {give} 换了 1 {take}', '{name} ने 2 {give} के बदले 1 {take} लिया', 'بادل {name} 2 {give} ← 1 {take}'),
    'server_player_count': ('Use two to four players.', 'Juegan de dos a cuatro.', 'Jouez de deux à quatre.', 'Spielt zu zweit bis viert.', 'Jogue entre duas e quatro pessoas.', '请选择两至四名玩家。', 'दो से चार खिलाड़ी चाहिए।', 'يلزم لاعبان إلى أربعة.'),
    'server_illegal_move': ('Choose an available action on your turn.', 'Elige una acción disponible en tu turno.', 'Choisissez une action disponible à votre tour.', 'Wähle in deinem Zug eine verfügbare Aktion.', 'Escolha uma ação disponível na sua vez.', '请在你的回合选择可用行动。', 'अपनी बारी में उपलब्ध काम चुनें।', 'اختر إجراءً متاحًا في دورك.'),
}

MAP = [(245, 112), (376, 150), (427, 259), (370, 368), (247, 405),
       (113, 366), (70, 251), (124, 151), (249, 256)]
PLAY_MAP = [(245, 138), (376, 162), (427, 259), (370, 355), (247, 385),
            (113, 355), (70, 251), (124, 162), (249, 256)]
COLORS = ('#ffc46a', '#7fe0ef', '#ffa8bb', '#c8e48a')
SUPPLIES = ('timber', 'canvas', 'spice', 'timber', 'canvas', 'spice', 'timber', 'canvas')
ICONS = {
    'timber': '<path d="M7 24 19 8l24 10-12 17z" fill="#bd7147" stroke="#f7c187" stroke-width="3"/><path d="m12 24 19 8m-12-19 19 8" stroke="#693a32" stroke-width="2"/>',
    'canvas': '<path d="M11 11h28v22H11z" fill="#fae4bd" stroke="#b29674" stroke-width="3"/><path d="M15 16h20m-20 6h20m-20 6h20" stroke="#b29674" stroke-width="2"/>',
    'spice': '<path d="m17 8 17 0-4 6 8 17-7 7H18l-7-7 9-17z" fill="#ee8870" stroke="#ffd1a0" stroke-width="3"/><path d="M20 14h10m-10 10 9 5" stroke="#963f40" stroke-width="3"/>',
    'harbor': '<path d="M25 6v27M14 15h22M9 23q0 14 16 14t16-14" fill="none" stroke="#ffe2a6" stroke-width="4" stroke-linecap="round"/><circle cx="25" cy="7" r="4" fill="#ffe2a6"/>',
}


def svg(width, height, content):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}">{content}</svg>'


def asset(width, height, content):
    encoded = base64.b64encode(svg(width, height, content).encode()).decode()
    return {'media_type': 'image/svg+xml', 'uri': 'data:image/svg+xml;base64,' + encoded}


def ship(color):
    return (f'<path d="M30 5v30 M10 36h42L42 50H20z" fill="{color}" stroke="#132830" stroke-width="3"/>'
            f'<path d="M29 8 14 32h15zM33 13l13 19H33z" fill="{color}" stroke="#132830" stroke-width="2"/>'
            '<path d="m21 42 18 0" stroke="#ffffff" stroke-width="2"/>')


def hideout(color):
    return (f'<path d="M11 37V20L26 8l15 12v17z" fill="{color}" stroke="#142932" stroke-width="3"/>'
            '<path d="M23 37V25h7v12M26 8V2h12" fill="none" stroke="#142932" stroke-width="3"/>')


def chart(*, playable=False):
    positions = PLAY_MAP if playable else MAP
    content = ['<rect width="500" height="625" rx="16" fill="#102c36"/>',
               '<path d="M11 93Q239 66 487 92V438Q250 468 11 445Z" fill="#17414b" stroke="#44666a" stroke-width="2"/>']
    if playable:
        content.append('<path d="M14 446H486V481H14Z" fill="#1d3d46"/>'
                       '<path d="M250 488V618M20 553H480" stroke="#44666a" stroke-width="2"/>')
    else:
        content.append('<path d="M21 470h458m-229 0v141m-229-70h458" stroke="#44666a" stroke-width="2"/>')
    for x, y in ((37, 143), (451, 117), (446, 351), (42, 388), (175, 242), (319, 281), (240, 355)):
        content.append(f'<path d="M{x} {y}q9-7 18 0t18 0m-32 8q9-7 18 0" fill="none" stroke="#56828a" stroke-width="2"/>')
    for i, (x, y) in enumerate(positions[:8]):
        a, b = positions[(i + 1) % 8]
        content.append(f'<path d="M{x} {y}L{a} {b}" stroke="#8ab6ad" stroke-width="4"/>')
        if i % 2:
            for step in range(1, 9):
                px, py = x + (249 - x) * step / 9, y + (256 - y) * step / 9
                content.append(f'<circle cx="{px:.1f}" cy="{py:.1f}" r="2.4" fill="#e0b875"/>')
        else:
            content.append(f'<path d="M{x} {y}L249 256" stroke="#8ab6ad" stroke-width="4"/>')
    for i, (x, y) in enumerate(positions):
        icon = ICONS[SUPPLIES[i] if i < 8 else 'harbor']
        icon_y = -23 if playable and i < 8 else -17
        number = (f'<text x="0" y="22" text-anchor="middle" font-size="19" '
                  f'font-family="sans-serif" font-weight="bold" fill="#ffffff">{i + 1}</text>'
                  if playable and i < 8 else '')
        content.append(
            f'<g transform="translate({x} {y})">'
            '<path d="M-35-9-27-28-10-35 17-31 30-19 34 4 24 25 5 32-18 28-34 13Z" '
            'fill="#446f65" stroke="#99b49a" stroke-width="3"/>'
            '<path d="M-30 7-21 21-3 28 16 23 27 16" fill="none" stroke="#d7c48c" stroke-width="3"/>'
            f'<g transform="translate(-19 {icon_y}) scale(.76)">{icon}</g>{number}</g>'
        )
    return ''.join(content)


def strings(index):
    return {key: translations[index] for key, translations in TEXT.items()}


def presentation(rules):
    assets = {'chart': asset(500, 625, chart(playable=True)),
              'destination': asset(74, 74, '<circle cx="37" cy="37" r="34" fill="none" stroke="#ffda85" stroke-width="5"/>'),
              'active_ship': asset(56, 56, '<circle cx="28" cy="28" r="25" fill="#102c36" stroke="#fff2cf" stroke-width="3"/>')}
    types = {'active_ship': {'shape': 'image', 'width': 56, 'height': 56, 'asset': 'active_ship'}}
    for i, color in enumerate(COLORS):
        for kind, draw, width, height in [('ship', ship, 60, 56), ('hideout', hideout, 52, 43)]:
            key = f'{kind}_{i}'
            assets[key] = asset(width, height, draw(color))
            types[key] = {'shape': 'image', 'width': 50 if kind == 'ship' else 44,
                          'height': 46 if kind == 'ship' else 36, 'asset': key}
    for key in ('timber', 'canvas', 'spice'):
        assets[key] = asset(50, 44, ICONS[key])
        types[key] = {'shape': 'image', 'width': 34, 'height': 30, 'asset': key}
    constants = {'SOURCE_STRINGS': strings(0), 'CC_MAP': PLAY_MAP, 'CC_COLORS': COLORS}
    prefix = ''.join(f'const {key} = {json.dumps(value, ensure_ascii=False)};\n'
                     for key, value in constants.items())
    return {
        'format': 'buildplay-ui', 'version': 1,
        'viewport': {'width': 500, 'height': 625, 'camera_controls': True},
        'boards': [{'id': 'chart', 'kind': 'free', 'x': 0, 'y': 0, 'width': 500,
                    'height': 625, 'background_asset': 'chart'}],
        'assets': assets, 'piece_types': types, 'strings': strings(0),
        'ui_code': prefix + rules + (DEST / 'crosswind_cove.ui.js').read_text(),
    }


def artwork(state, caption):
    content = ['<rect width="800" height="450" fill="#102c36"/>',
               '<g transform="translate(32 -59) scale(1.05)">', chart()]
    for i, at in enumerate(state['positions']):
        x, y = MAP[at]
        content.append(f'<g transform="translate({x - 28} {y - 4})">{ship(COLORS[i])}</g>')
    for at, owner in enumerate(state['hideouts']):
        if owner >= 0:
            x, y = MAP[at]
            content.append(f'<g transform="translate({x - 26} {y - 58})">{hideout(COLORS[owner])}</g>')
    content.append('</g><g transform="translate(650 204)" fill="none" stroke="#e1b878" stroke-width="3">')
    content.append('<circle r="86"/><circle r="67"/>'
                   '<path d="M0-103 16-16 103 0 16 16 0 103-16 16-103 0-16-16Z" fill="#264551"/>'
                   '<path d="M0-103 16-16 0 0-16-16Z" fill="#e1b878"/></g>')
    return {'caption': caption, 'svg': svg(800, 450, ''.join(content))}


def object_schema(**fields):
    return {'type': 'object', 'additionalProperties': False, 'properties': fields, 'required': list(fields)}


def integer(low, high):
    return {'type': 'integer', 'minimum': low, 'maximum': high}


def array(items, low, high):
    return {'type': 'array', 'items': items, 'minItems': low, 'maxItems': high}


def schemas():
    seat = integer(0, 3)
    port = integer(0, 8)
    resource = integer(0, 2)
    move = {'oneOf': [
        object_schema(action={'const': 'sail'}, target=port),
        object_schema(action={'enum': ['build', 'deliver', 'rig']}),
        object_schema(action={'const': 'trade'}, give=resource, take=resource),
    ]}
    state = object_schema(
        positions=array(port, 2, 4),
        cargo=array(array(integer(0, 11), 3, 3), 2, 4),
        rigged=array({'type': 'boolean'}, 2, 4),
        deliveries=array(integer(0, 10), 2, 4),
        hideouts=array(integer(-1, 3), 8, 8),
        ply=integer(0, 40),
        winners={'oneOf': [{'type': 'null'}, {**array(seat, 1, 4), 'uniqueItems': True}]},
        last={'oneOf': [{'type': 'null'}, object_schema(seat=seat, **{'from': port}, move=move)]},
    )
    return {'state': state, 'move': move, 'view': state}


def examples(code, game_schemas):
    roster = [{'id': f'p{i}', 'kind': 'human', 'display_name': name,
               'picture_url': '', 'max_loss': 5, 'active': True}
              for i, name in enumerate(('Ada', 'Sam'))]
    ctx = {'players': roster, 'pot': 10, 'move_count': 0}
    logic = GameLogic(code, game_schemas=game_schemas)
    seed = 11
    start = logic.call('newMatch', ctx=ctx, seed=seed)['state']
    island = start['positions'][0]
    build = {**start, 'cargo': [[0, 0, 0], [1, 1, 0]], 'hideouts': start['hideouts'].copy(), 'ply': 1}
    build['hideouts'][island] = 0

    market = {**start, 'positions': [8, 6], 'cargo': [[2, 2, 1], [1, 1, 0]], 'ply': 6}
    exchange = {**market, 'cargo': [[0, 2, 2], [1, 1, 0]], 'ply': 7}
    rig = {**market, 'cargo': [[2, 0, 1], [1, 1, 0]], 'rigged': [True, False], 'ply': 7}
    shortcut = {**rig, 'ply': 8}
    sailed = {**shortcut, 'positions': [1, 6], 'cargo': [[2, 1, 1], [1, 1, 0]], 'ply': 9}
    final = {**start, 'positions': [3, 8], 'cargo': [[0, 0, 0], [1, 0, 1]], 'ply': 19}
    win = {**final, 'ply': 20, 'cargo': [[0, 0, 0], [0, 0, 0]], 'deliveries': [0, 1], 'winners': [1]}
    tied = {**final, 'deliveries': [1, 0]}
    tie = {**win, 'deliveries': [1, 1], 'winners': [0, 1]}
    scenarios = [
        ('initial', 'Build a hideout on the starting island', start, {'action': 'build'}, build, None),
        ('intermediate', 'Trade two timber for one spice', market, {'action': 'trade', 'give': 0, 'take': 2}, exchange, None),
        ('intermediate', 'Rig a ship with two canvas', market, {'action': 'rig'}, rig, None),
        ('intermediate', 'Sail a dashed shortcut after rigging', shortcut, {'action': 'sail', 'target': 1}, sailed, None),
        ('terminal', 'Deliver on the last turn to win', final, {'action': 'deliver'}, win, {'p1': 10}),
        ('terminal', 'Equal scores split the pot', tied, {'action': 'deliver'}, tie, {'p0': 5, 'p1': 5}),
    ]
    cases = []
    for kind, name, before, move, after, payouts in scenarios:
        i = before['ply'] % 2
        after['last'] = {'seat': i, 'from': before['positions'][i], 'move': move}
        cases.append({
            'kind': kind, 'name': name, 'description': name, 'ctx': {**ctx, 'seed': seed, 'move_count': before['ply']},
            'state': before, 'player_id': f'p{i}', 'other_player_id': f'p{1 - i}', 'move': move,
            'view_of_mover': before, 'view_of_other': before,
            'expected_state': after, 'expected_turn': None if payouts else [f'p{1 - i}'],
            'expected_view_of_mover': after, 'expected_view_of_other': after,
            'images': [artwork(snapshot, label) for snapshot, label in
                       ((before, 'Mover before'), (before, 'Other before'),
                        (after, 'Mover after'), (after, 'Other after'))],
            **({'expected_payouts': payouts, 'expected_outcome': {
                'kind': 'win', 'winner_ids': [f'p{seat}' for seat in after['winners']],
            }} if payouts else {}),
        })
    cases[-1]['ctx'] = {**cases[-1]['ctx'], 'pot': 0,
                        'players': [{**player, 'max_loss': 0} for player in roster]}
    cases[-1]['expected_payouts'] = {'p0': 0, 'p1': 0}
    cases[-1]['name'] = cases[-1]['description'] = 'Equal scores share the win in a free match'
    images = [artwork(snapshot, label) for snapshot, label in (
        (start, 'Crosswind Cove'), (build, 'Build island hideouts'),
        (sailed, 'Rig a ship to take shortcuts'), (win, 'Deliver cargo to the central harbor'))]
    return cases, images


def main():
    rules = (DEST / 'crosswind_cove.rules.js').read_text()
    server = rules + (DEST / 'crosswind_cove.server.js').read_text()
    game_schemas = schemas()
    cases, images = examples(server, game_schemas)
    payload = {
        'name': TITLES[0], 'description': DESCRIPTIONS[0], 'rules': RULES[0],
        'ui_instructions': INSTRUCTIONS[0], 'allowed_player_counts': [2, 3, 4], 'all_state_public': True,
        'server_code': server, 'declarative_ui': presentation(rules),
        'tutorial': {'text': RULES[0], 'html': '<meta name="viewport" content="width=device-width,initial-scale=1">'
                     f'<p>{html.escape(RULES[0])}</p>'},
        'images': images, 'alternative_names': [],
        'unit_tests': {**{f'{key}_schema': value for key, value in game_schemas.items()}, 'cases': cases},
        'game_addition_request_id_and_secret': 'example-only-crosswind-cove-replace-before-publishing',
        'translations': {locale: {
            'display_name': TITLES[i], 'short_description': DESCRIPTIONS[i], 'game_logic_rules': RULES[i],
            'game_ui_rules': INSTRUCTIONS[i], 'tutorial_strings': {RULES[0]: RULES[i]}, 'client_strings': strings(i),
        } for i, locale in enumerate(LOCALES) if i},
    }
    (DEST / 'crosswind_cove.json').write_text(json.dumps(payload, ensure_ascii=False, indent=2) + '\n')


if __name__ == '__main__':
    main()
