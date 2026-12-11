"""Build the declarative Castle Rows package (based on Kingdoms by Reiner Knizia).

Run from the package parent:
  python -m game_platform.tools.build_declarative_castlerows
Rules from en.wikipedia.org/wiki/Kingdoms_(board_game) (the class sheet's link); see the header of
games/declarative/castlerows.server.js for the choices made. Kingdoms is a trademark, so the game has
an original name and original art. The checked-in submission secret is only an example; replace it
when publishing.
"""
from __future__ import annotations

import copy
import html
import json
from pathlib import Path

from game_platform.game_logic import GameLogic
from game_platform.tools.build_declarative_carioca import asset, ring_svg
from game_platform.tools.game_alternative_names import reviewed_names
from game_platform.tools.reviewed_walkthrough import include_reviewed_walkthrough

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / 'games' / 'declarative'
KIND = 'castlerows'
LOCALES = ['en', 'es', 'fr', 'de', 'pt', 'zh', 'hi', 'ar']
NAMES = ['Castle Rows', 'Filas de Castillos', 'Rangées de Châteaux', 'Burgreihen', 'Fileiras de Castelos', '城堡行列', 'किलों की कतारें', 'صفوف القلاع']
DESCRIPTIONS = [
    'Settle a kingdom for 2 to 4 players: place castles and land tiles on a shared 5x6 board, where every row and column pays your castles — or costs them. Based on Kingdoms by Reiner Knizia.',
    'Coloniza un reino, de 2 a 4 jugadores: coloca castillos y losetas en un tablero de 5x6 donde cada fila y columna paga a tus castillos… o les cuesta. Basado en Kingdoms de Reiner Knizia.',
    'Peuplez un royaume, de 2 à 4 joueurs : posez châteaux et tuiles sur un plateau 5x6 où chaque ligne et colonne rapporte à vos châteaux… ou leur coûte. D’après Kingdoms de Reiner Knizia.',
    'Besiedelt ein Königreich, 2 bis 4 Spieler: Burgen und Landplättchen auf ein 5x6-Brett legen, wo jede Reihe und Spalte deinen Burgen einbringt – oder kostet. Nach Kingdoms von Reiner Knizia.',
    'Povoe um reino, de 2 a 4 jogadores: coloque castelos e peças num tabuleiro 5x6 onde cada linha e coluna paga aos seus castelos… ou custa. Baseado em Kingdoms de Reiner Knizia.',
    '2 到 4 人开拓王国：在 5x6 的共享棋盘上放置城堡和地块，每一行每一列都会给你的城堡带来收益，或造成损失。改编自 Reiner Knizia 的 Kingdoms。',
    '2 से 4 खिलाड़ियों के लिए राज्य बसाएँ: 5x6 के साझा बोर्ड पर किले और ज़मीन की टाइलें रखें, जहाँ हर पंक्ति और स्तंभ आपके किलों को कमाई देता है — या नुक़सान। Reiner Knizia के Kingdoms पर आधारित।',
    'استوطن مملكة، من 2 إلى 4 لاعبين: ضع القلاع وقطع الأرض على لوح 5x6 مشترك، حيث يدفع كل صف وعمود لقلاعك… أو يكلفها. مبنية على Kingdoms لراينر كنيزيا.',
]
RULES = [
    'Castle Rows is for 2 to 4 players on a 5 x 6 board, over three epochs. The 17 tiles are resources (+1 to +6), hazards (−1 to −6), two mountains, a dragon, a gold mine and a wizard. Each player has rank-1 castles (4 with 2 players, 3 with 3, 2 with 4) and one castle each of rank 2, 3 and 4, and starts with 50 gold. At the start of each epoch every player secretly takes one tile. On your turn do one thing: draw a tile and place it on any empty square, place your own tile, or place one of your castles. When the board is full, the epoch is scored. Every row and every column is scored separately; a mountain splits its row and column into two parts that are scored on their own. A part is worth the sum of its tiles; a dragon cancels its resources (not its hazards), and a gold mine doubles it. Each castle earns its rank (plus one for each wizard next to it) times its row part, plus the same for its column part — this can be negative. Then the board is cleared: rank-1 castles come back, castles of rank 2 to 4 that were placed are gone for good. After three epochs the player with the most gold wins; a tie shares the win. Based on Kingdoms by Reiner Knizia.',
    'Filas de Castillos es para 2 a 4 jugadores en un tablero de 5 x 6, a lo largo de tres épocas. Las 17 losetas son recursos (+1 a +6), peligros (−1 a −6), dos montañas, un dragón, una mina de oro y un mago. Cada jugador tiene castillos de rango 1 (4 con 2 jugadores, 3 con 3, 2 con 4) y uno de rango 2, 3 y 4, y empieza con 50 de oro. Al empezar cada época cada jugador toma en secreto una loseta. En tu turno haz una cosa: roba una loseta y colócala en una casilla vacía, coloca tu propia loseta o coloca uno de tus castillos. Cuando el tablero se llena se puntúa la época. Cada fila y cada columna se puntúan por separado; una montaña divide su fila y su columna en dos partes que puntúan aparte. Una parte vale la suma de sus losetas; un dragón anula sus recursos (no sus peligros) y una mina de oro la duplica. Cada castillo gana su rango (más uno por cada mago a su lado) por su parte de fila, más lo mismo por su parte de columna; puede ser negativo. Luego se vacía el tablero: los castillos de rango 1 vuelven y los de rango 2 a 4 colocados se pierden. Tras tres épocas gana quien tenga más oro; un empate comparte la victoria. Basado en Kingdoms de Reiner Knizia.',
    'Rangées de Châteaux se joue de 2 à 4 joueurs sur un plateau de 5 x 6, en trois époques. Les 17 tuiles sont des ressources (+1 à +6), des dangers (−1 à −6), deux montagnes, un dragon, une mine d’or et un magicien. Chaque joueur a des châteaux de rang 1 (4 à 2 joueurs, 3 à 3, 2 à 4) et un château de chaque rang 2, 3 et 4, et commence avec 50 pièces d’or. Au début de chaque époque, chacun prend une tuile en secret. À votre tour, faites une chose : piochez une tuile et posez-la sur une case vide, posez votre propre tuile, ou posez un de vos châteaux. Quand le plateau est plein, l’époque est décomptée. Chaque ligne et chaque colonne comptent séparément ; une montagne coupe sa ligne et sa colonne en deux parties comptées à part. Une partie vaut la somme de ses tuiles ; un dragon annule ses ressources (pas ses dangers) et une mine d’or la double. Chaque château gagne son rang (plus un par magicien voisin) fois sa partie de ligne, plus pareil pour sa partie de colonne ; cela peut être négatif. Puis le plateau est vidé : les châteaux de rang 1 reviennent, ceux de rang 2 à 4 posés sont perdus. Après trois époques, le plus d’or gagne ; une égalité partage la victoire. D’après Kingdoms de Reiner Knizia.',
    'Burgreihen spielen 2 bis 4 Personen auf einem 5x6-Brett über drei Epochen. Die 17 Plättchen sind Ressourcen (+1 bis +6), Gefahren (−1 bis −6), zwei Berge, ein Drache, eine Goldmine und ein Zauberer. Jeder hat Burgen der Stufe 1 (4 bei 2 Spielern, 3 bei 3, 2 bei 4) und je eine der Stufen 2, 3 und 4 und beginnt mit 50 Gold. Zu Beginn jeder Epoche nimmt jeder geheim ein Plättchen. In deinem Zug tust du eins: ein Plättchen ziehen und auf ein freies Feld legen, dein eigenes Plättchen legen oder eine Burg setzen. Ist das Brett voll, wird die Epoche gewertet. Jede Reihe und jede Spalte zählt einzeln; ein Berg teilt seine Reihe und Spalte in zwei Teile, die getrennt zählen. Ein Teil ist die Summe seiner Plättchen; ein Drache hebt die Ressourcen auf (nicht die Gefahren), eine Goldmine verdoppelt. Jede Burg bekommt ihre Stufe (plus eins je benachbartem Zauberer) mal ihren Reihenteil plus dasselbe für ihren Spaltenteil – auch negativ. Dann wird das Brett geleert: Stufe-1-Burgen kommen zurück, gesetzte Burgen der Stufen 2 bis 4 sind weg. Nach drei Epochen gewinnt das meiste Gold; Gleichstand teilt den Sieg. Nach Kingdoms von Reiner Knizia.',
    'Fileiras de Castelos é para 2 a 4 jogadores num tabuleiro de 5 x 6, ao longo de três épocas. As 17 peças são recursos (+1 a +6), perigos (−1 a −6), duas montanhas, um dragão, uma mina de ouro e um mago. Cada jogador tem castelos de nível 1 (4 com 2 jogadores, 3 com 3, 2 com 4) e um de cada nível 2, 3 e 4, e começa com 50 de ouro. No início de cada época cada um pega uma peça em segredo. Na sua vez faça uma coisa: compre uma peça e coloque-a numa casa vazia, coloque a sua própria peça ou coloque um dos seus castelos. Quando o tabuleiro enche, a época é pontuada. Cada linha e cada coluna pontuam separadamente; uma montanha divide sua linha e sua coluna em duas partes pontuadas à parte. Uma parte vale a soma das suas peças; um dragão anula os recursos (não os perigos) e uma mina de ouro dobra. Cada castelo ganha seu nível (mais um por mago vizinho) vezes sua parte da linha, mais o mesmo pela parte da coluna; pode ser negativo. Depois o tabuleiro é esvaziado: castelos de nível 1 voltam, os de nível 2 a 4 colocados se perdem. Após três épocas vence quem tiver mais ouro; empate divide a vitória. Baseado em Kingdoms de Reiner Knizia.',
    '城堡行列供 2 到 4 人在 5 x 6 的棋盘上进行，共三个时代。17 块地块包括资源（+1 到 +6）、危险（−1 到 −6）、两座山、一条龙、一座金矿和一位巫师。每位玩家有若干 1 级城堡（2 人时 4 座，3 人时 3 座，4 人时 2 座）以及 2、3、4 级城堡各一座，起始 50 金。每个时代开始时，每人秘密拿一块地块。轮到你时做一件事：摸一块地块放到空格上、放下你自己的地块，或放一座城堡。棋盘放满后结算这个时代。每一行每一列分别计分；山会把它所在的行和列分成两段，各自计分。一段的价值是其中地块之和；龙会抵消资源（不抵消危险），金矿使其翻倍。每座城堡获得其等级（每有一位相邻巫师加一）乘以所在行段的价值，再加上同样计算的列段价值，可能为负。然后清空棋盘：1 级城堡收回，放出的 2 到 4 级城堡永久失去。三个时代后金币最多者获胜；同分共享胜利。改编自 Reiner Knizia 的 Kingdoms。',
    'किलों की कतारें 2 से 4 खिलाड़ियों के लिए 5 x 6 बोर्ड पर तीन युगों का खेल है। 17 टाइलें हैं: संसाधन (+1 से +6), ख़तरे (−1 से −6), दो पहाड़, एक ड्रैगन, एक सोने की खान और एक जादूगर। हर खिलाड़ी के पास स्तर-1 किले (2 खिलाड़ियों में 4, 3 में 3, 4 में 2) और स्तर 2, 3, 4 का एक-एक किला है, और शुरुआत 50 सोने से। हर युग की शुरुआत में सब चुपके से एक टाइल लेते हैं। अपनी बारी में एक काम करें: टाइल खींचकर किसी ख़ाली खाने पर रखें, अपनी टाइल रखें, या अपना कोई किला रखें। बोर्ड भरने पर युग की गिनती होती है। हर पंक्ति और हर स्तंभ अलग गिने जाते हैं; पहाड़ अपनी पंक्ति और स्तंभ को दो हिस्सों में बाँटता है जो अलग गिने जाते हैं। एक हिस्से का मूल्य उसकी टाइलों का जोड़ है; ड्रैगन संसाधनों को रद्द करता है (ख़तरों को नहीं), सोने की खान दोगुना करती है। हर किला अपना स्तर (हर पड़ोसी जादूगर के लिए एक और) गुणा अपनी पंक्ति का हिस्सा, और वैसे ही अपने स्तंभ का हिस्सा कमाता है — यह ऋणात्मक भी हो सकता है। फिर बोर्ड ख़ाली होता है: स्तर-1 किले लौटते हैं, रखे गए स्तर 2 से 4 के किले हमेशा के लिए गए। तीन युगों के बाद सबसे ज़्यादा सोना जीतता है; बराबरी में जीत बँटती है। Reiner Knizia के Kingdoms पर आधारित।',
    'صفوف القلاع لـ 2 إلى 4 لاعبين على لوح 5 x 6، على مدى ثلاثة عصور. القطع الـ17 هي موارد (+1 إلى +6) ومخاطر (−1 إلى −6) وجبلان وتنين ومنجم ذهب وساحر. لكل لاعب قلاع من الرتبة 1 (4 مع لاعبَين، 3 مع ثلاثة، 2 مع أربعة) وقلعة واحدة من كل رتبة 2 و3 و4، ويبدأ بـ50 ذهبًا. في بداية كل عصر يأخذ كل لاعب قطعة سرًا. في دورك افعل شيئًا واحدًا: اسحب قطعة وضعها في مربع فارغ، أو ضع قطعتك الخاصة، أو ضع إحدى قلاعك. عندما يمتلئ اللوح يُحسب العصر. يُحسب كل صف وكل عمود على حدة؛ والجبل يقسم صفه وعموده إلى جزأين يُحسب كل منهما وحده. قيمة الجزء مجموع قطعه؛ والتنين يلغي الموارد (لا المخاطر)، ومنجم الذهب يضاعفه. تكسب كل قلعة رتبتها (زائد واحد لكل ساحر مجاور) مضروبة في جزء صفها، زائد مثل ذلك لجزء عمودها، وقد يكون سالبًا. ثم يُفرغ اللوح: تعود قلاع الرتبة 1، وتضيع قلاع الرتب 2 إلى 4 التي وُضعت. بعد ثلاثة عصور يفوز صاحب أكثر ذهب؛ والتعادل يقتسم الفوز. مبنية على Kingdoms لراينر كنيزيا.',
]
UI_RULES = [
    'The board shows every tile and castle (♜ with its rank, in its owner’s colour); a pink ring marks the last move. Below it, what each player would earn if the board were scored now. Your tray holds your castles (×count), your own tile and the Draw button. Tap a castle or your tile, then an empty square: a preview shows it there and how the scores would change; confirm with ✓ or the same square again. After Draw, place the drawn tile the same way.',
    'El tablero muestra cada loseta y castillo (♜ con su rango, del color de su dueño); un anillo rosa marca la última jugada. Debajo, lo que ganaría cada jugador si se puntuara ahora. Tu bandeja tiene tus castillos (×cantidad), tu loseta propia y el botón Robar. Toca un castillo o tu loseta y luego una casilla vacía: una vista previa la muestra allí y cómo cambiarían los puntos; confirma con ✓ o la misma casilla otra vez. Tras Robar, coloca la loseta robada igual.',
    'Le plateau montre chaque tuile et château (♜ avec son rang, couleur de son propriétaire) ; un anneau rose marque le dernier coup. Dessous, ce que chacun gagnerait si l’on comptait maintenant. Votre plateau personnel contient vos châteaux (×nombre), votre tuile et le bouton Piocher. Touchez un château ou votre tuile, puis une case vide : un aperçu le montre là et comment les scores changeraient ; confirmez avec ✓ ou la même case à nouveau. Après Piocher, posez la tuile piochée de la même façon.',
    'Das Brett zeigt jedes Plättchen und jede Burg (♜ mit Stufe, in der Farbe des Besitzers); ein rosa Ring markiert den letzten Zug. Darunter, was jeder bekäme, würde jetzt gewertet. In deinem Vorrat liegen deine Burgen (×Anzahl), dein eigenes Plättchen und der Knopf Ziehen. Tippe eine Burg oder dein Plättchen an, dann ein freies Feld: eine Vorschau zeigt es dort und wie sich die Punkte ändern; bestätige mit ✓ oder demselben Feld. Nach Ziehen legst du das gezogene Plättchen genauso.',
    'O tabuleiro mostra cada peça e castelo (♜ com seu nível, na cor do dono); um anel rosa marca a última jogada. Abaixo, o que cada um ganharia se a pontuação fosse agora. Sua bandeja tem seus castelos (×quantidade), sua peça própria e o botão Comprar. Toque num castelo ou na sua peça e depois numa casa vazia: uma prévia mostra ali e como os pontos mudariam; confirme com ✓ ou a mesma casa de novo. Depois de Comprar, coloque a peça comprada do mesmo jeito.',
    '棋盘显示每块地块和城堡（♜ 加等级，主人颜色）；粉色圆环标出上一步。下方显示如果现在结算每位玩家能得多少。你的托盘里有城堡（×数量）、你自己的地块和“摸牌”按钮。点一座城堡或你的地块，再点一个空格：预览显示它放在那里以及分数如何变化；点 ✓ 或再点同一格确认。摸牌后，用同样方式放下摸到的地块。',
    'बोर्ड हर टाइल और किला दिखाता है (♜ स्तर के साथ, मालिक के रंग में); गुलाबी घेरा आख़िरी चाल दिखाता है। नीचे, अभी गिनती हो तो हर कोई कितना कमाएगा। आपकी ट्रे में आपके किले (×गिनती), आपकी अपनी टाइल और "खींचें" बटन हैं। कोई किला या अपनी टाइल छुएँ, फिर कोई ख़ाली खाना: पूर्वावलोकन उसे वहाँ और अंकों का बदलाव दिखाता है; ✓ या वही खाना दोबारा छूकर पक्का करें। "खींचें" के बाद खींची टाइल ऐसे ही रखें।',
    'يُظهر اللوح كل قطعة وقلعة (♜ مع رتبتها، بلون صاحبها)؛ وحلقة وردية تُعلّم الحركة الأخيرة. تحته ما سيكسبه كل لاعب لو حُسب اللوح الآن. في صينيتك قلاعك (×العدد) وقطعتك الخاصة وزر اسحب. المس قلعة أو قطعتك ثم مربعًا فارغًا: تعرضها معاينة هناك وكيف ستتغير النقاط؛ أكّد بـ✓ أو المربع نفسه مرة أخرى. بعد السحب ضع القطعة المسحوبة بالطريقة نفسها.',
]
TEXTS = {
    'seat_name': ['{color} · {name}'] * 8,
    'you': ['{name} (you)', '{name} (tú)', '{name} (vous)', '{name} (du)', '{name} (você)', '{name}（你）', '{name} (आप)', '{name} (أنت)'],
    'player': ['Player {n}', 'Jugador {n}', 'Joueur {n}', 'Spieler {n}', 'Jogador {n}', '玩家{n}', 'खिलाड़ी {n}', 'اللاعب {n}'],
    'color_rose': ['Rose', 'Rosa', 'Rose', 'Rosa', 'Rosa', '玫瑰', 'गुलाबी', 'وردي'],
    'color_gold': ['Gold', 'Oro', 'Or', 'Gold', 'Ouro', '金', 'सुनहरा', 'ذهبي'],
    'color_sky': ['Sky', 'Cielo', 'Ciel', 'Himmel', 'Céu', '天蓝', 'आसमानी', 'سماوي'],
    'color_lime': ['Lime', 'Lima', 'Citron vert', 'Limette', 'Lima', '青柠', 'नींबू', 'ليموني'],
    'tile_res': ['Resource +{value}', 'Recurso +{value}', 'Ressource +{value}', 'Ressource +{value}', 'Recurso +{value}', '资源 +{value}', 'संसाधन +{value}', 'مورد +{value}'],
    'tile_haz': ['Hazard −{value}', 'Peligro −{value}', 'Danger −{value}', 'Gefahr −{value}', 'Perigo −{value}', '危险 −{value}', 'ख़तरा −{value}', 'خطر −{value}'],
    'tile_mountain': ['Mountain (splits its row and column)', 'Montaña (divide su fila y columna)', 'Montagne (coupe sa ligne et sa colonne)', 'Berg (teilt Reihe und Spalte)', 'Montanha (divide sua linha e coluna)', '山（分隔所在行列）', 'पहाड़ (पंक्ति और स्तंभ बाँटता है)', 'جبل (يقسم صفه وعموده)'],
    'tile_dragon': ['Dragon (cancels resources)', 'Dragón (anula recursos)', 'Dragon (annule les ressources)', 'Drache (hebt Ressourcen auf)', 'Dragão (anula recursos)', '龙（抵消资源）', 'ड्रैगन (संसाधन रद्द)', 'تنين (يلغي الموارد)'],
    'tile_gold': ['Gold mine (doubles)', 'Mina de oro (duplica)', 'Mine d’or (double)', 'Goldmine (verdoppelt)', 'Mina de ouro (dobra)', '金矿（翻倍）', 'सोने की खान (दोगुना)', 'منجم ذهب (يضاعف)'],
    'tile_wizard': ['Wizard (+1 rank to castles next to it)', 'Mago (+1 rango a castillos vecinos)', 'Magicien (+1 rang aux châteaux voisins)', 'Zauberer (+1 Stufe für Nachbarburgen)', 'Mago (+1 nível a castelos vizinhos)', '巫师（相邻城堡 +1 级）', 'जादूगर (पड़ोसी किलों को +1 स्तर)', 'ساحر (+1 رتبة للقلاع المجاورة)'],
    'square': ['row {row}, column {col}', 'fila {row}, columna {col}', 'ligne {row}, colonne {col}', 'Reihe {row}, Spalte {col}', 'linha {row}, coluna {col}', '第 {row} 行第 {col} 列', 'पंक्ति {row}, स्तंभ {col}', 'الصف {row}، العمود {col}'],
    'castle_of': ['Rank-{rank} castle of {name}, {where}', 'Castillo de rango {rank} de {name}, {where}', 'Château de rang {rank} de {name}, {where}', 'Burg der Stufe {rank} von {name}, {where}', 'Castelo nível {rank} de {name}, {where}', '{name}的 {rank} 级城堡，{where}', '{name} का स्तर-{rank} किला, {where}', 'قلعة رتبة {rank} لـ{name}، {where}'],
    'last_label': ['The last move', 'La última jugada', 'Le dernier coup', 'Der letzte Zug', 'A última jogada', '上一步', 'आख़िरी चाल', 'الحركة الأخيرة'],
    'put_here': ['Put it at {where}', 'Ponerlo en {where}', 'Le poser en {where}', 'Auf {where} legen', 'Colocar em {where}', '放在{where}', '{where} पर रखें', 'ضعها في {where}'],
    'ghost_label': ['Your choice, not yet confirmed', 'Tu elección, aún sin confirmar', 'Votre choix, pas encore confirmé', 'Deine Wahl, noch nicht bestätigt', 'Sua escolha, ainda sem confirmar', '你的选择，尚未确认', 'आपकी पसंद, अभी पक्की नहीं', 'اختيارك، لم يُؤكَّد بعد'],
    'now_title': ['If the board were scored now:', 'Si se puntuara ahora:', 'Si l’on comptait maintenant :', 'Würde jetzt gewertet:', 'Se pontuasse agora:', '如果现在结算：', 'अभी गिनती हो तो:', 'لو حُسب اللوح الآن:'],
    'epoch_scored': ['Epoch {epoch} scored:', 'Época {epoch} puntuada:', 'Époque {epoch} décomptée :', 'Epoche {epoch} gewertet:', 'Época {epoch} pontuada:', '第 {epoch} 时代结算：', 'युग {epoch} की गिनती:', 'حُسب العصر {epoch}:'],
    'tray_title': ['Your castles and tiles', 'Tus castillos y losetas', 'Vos châteaux et tuiles', 'Deine Burgen und Plättchen', 'Seus castelos e peças', '你的城堡和地块', 'आपके किले और टाइलें', 'قلاعك وقطعك'],
    'castles_left': ['Rank-{rank} castles left: {count}', 'Castillos de rango {rank}: {count}', 'Châteaux de rang {rank} restants : {count}', 'Burgen der Stufe {rank} übrig: {count}', 'Castelos nível {rank} restantes: {count}', '剩余 {rank} 级城堡：{count}', 'बचे स्तर-{rank} किले: {count}', 'قلاع الرتبة {rank} المتبقية: {count}'],
    'pick_castle': ['Choose a rank-{rank} castle', 'Elegir un castillo de rango {rank}', 'Choisir un château de rang {rank}', 'Burg der Stufe {rank} wählen', 'Escolher castelo nível {rank}', '选择一座 {rank} 级城堡', 'स्तर-{rank} किला चुनें', 'اختر قلعة رتبة {rank}'],
    'own_title': ['your tile', 'tu loseta', 'votre tuile', 'dein Plättchen', 'sua peça', '你的地块', 'आपकी टाइल', 'قطعتك'],
    'own_label': ['Your own tile: {tile}', 'Tu loseta propia: {tile}', 'Votre tuile : {tile}', 'Dein Plättchen: {tile}', 'Sua peça: {tile}', '你自己的地块：{tile}', 'आपकी अपनी टाइल: {tile}', 'قطعتك الخاصة: {tile}'],
    'pick_own': ['Choose your own tile ({tile})', 'Elegir tu loseta ({tile})', 'Choisir votre tuile ({tile})', 'Dein Plättchen wählen ({tile})', 'Escolher sua peça ({tile})', '选择你自己的地块（{tile}）', 'अपनी टाइल चुनें ({tile})', 'اختر قطعتك ({tile})'],
    'drawn_title': ['drawn', 'robada', 'piochée', 'gezogen', 'comprada', '摸到的', 'खींची', 'المسحوبة'],
    'drawn_label': ['The drawn tile: {tile}', 'La loseta robada: {tile}', 'La tuile piochée : {tile}', 'Das gezogene Plättchen: {tile}', 'A peça comprada: {tile}', '摸到的地块：{tile}', 'खींची गई टाइल: {tile}', 'القطعة المسحوبة: {tile}'],
    'draw_btn': ['Draw', 'Robar', 'Piocher', 'Ziehen', 'Comprar', '摸牌', 'खींचें', 'اسحب'],
    'draw_label': ['Draw a tile ({count} left) and place it', 'Robar una loseta (quedan {count}) y colocarla', 'Piocher une tuile ({count} restantes) et la poser', 'Plättchen ziehen ({count} übrig) und legen', 'Comprar uma peça (restam {count}) e colocá-la', '摸一块地块（剩 {count} 块）并放下', 'टाइल खींचें ({count} बची) और रखें', 'اسحب قطعة (تبقى {count}) وضعها'],
    'pass_btn': ['Pass', 'Pasar', 'Passer', 'Passen', 'Passar', '跳过', 'छोड़ें', 'تمرير'],
    'confirm_btn': ['✓ Place', '✓ Colocar', '✓ Poser', '✓ Legen', '✓ Colocar', '✓ 放下', '✓ रखें', '✓ ضع'],
    'confirm_label': ['Confirm this move', 'Confirmar esta jugada', 'Confirmer ce coup', 'Diesen Zug bestätigen', 'Confirmar esta jogada', '确认这一步', 'यह चाल पक्की करें', 'تأكيد هذه الحركة'],
    'place_drawn': ['Place the tile you drew: {tile}', 'Coloca la loseta robada: {tile}', 'Posez la tuile piochée : {tile}', 'Lege das gezogene Plättchen: {tile}', 'Coloque a peça comprada: {tile}', '放下你摸到的地块：{tile}', 'खींची टाइल रखें: {tile}', 'ضع القطعة التي سحبتها: {tile}'],
    'place_hint': ['Tap an empty square', 'Toca una casilla vacía', 'Touchez une case vide', 'Tippe auf ein freies Feld', 'Toque numa casa vazia', '点一个空格', 'कोई ख़ाली खाना छुएँ', 'المس مربعًا فارغًا'],
    'your_turn': ['Your turn: draw, place your own tile, or place a castle', 'Tu turno: roba, coloca tu loseta o un castillo', 'À vous : piochez, posez votre tuile ou un château', 'Du bist dran: ziehen, eigenes Plättchen oder eine Burg legen', 'Sua vez: compre, coloque sua peça ou um castelo', '轮到你：摸牌、放自己的地块或放城堡', 'आपकी बारी: खींचें, अपनी टाइल या किला रखें', 'دورك: اسحب أو ضع قطعتك أو قلعة'],
    'act_hint': ['Tap Draw, your tile or a castle in your tray', 'Toca Robar, tu loseta o un castillo de tu bandeja', 'Touchez Piocher, votre tuile ou un château', 'Tippe Ziehen, dein Plättchen oder eine Burg an', 'Toque em Comprar, sua peça ou um castelo', '点“摸牌”、你的地块或托盘里的城堡', '"खींचें", अपनी टाइल या कोई किला छुएँ', 'المس اسحب أو قطعتك أو قلعة'],
    'square_hint': ['Now tap an empty square', 'Ahora toca una casilla vacía', 'Touchez maintenant une case vide', 'Tippe jetzt auf ein freies Feld', 'Agora toque numa casa vazia', '现在点一个空格', 'अब कोई ख़ाली खाना छुएँ', 'المس الآن مربعًا فارغًا'],
    'confirm_hint': ['Tap ✓ (or the same square again) to place it', 'Toca ✓ (o la misma casilla otra vez) para colocarlo', 'Touchez ✓ (ou la même case) pour le poser', 'Tippe ✓ (oder dasselbe Feld) zum Legen', 'Toque em ✓ (ou na mesma casa) para colocar', '点 ✓（或再点同一格）放下', 'रखने के लिए ✓ (या वही खाना) छुएँ', 'المس ✓ (أو المربع نفسه) لوضعها'],
    'waiting': ['Waiting for {name}', 'Esperando a {name}', 'En attente de {name}', 'Warten auf {name}', 'Aguardando {name}', '等待{name}', '{name} की प्रतीक्षा', 'بانتظار {name}'],
    'watching': ['You are watching this match', 'Estás mirando esta partida', 'Vous regardez cette partie', 'Du schaust zu', 'Você está assistindo', '你正在观战', 'आप यह मैच देख रहे हैं', 'أنت تشاهد هذه المباراة'],
    'epoch_result': ['Epoch {epoch} scored: {list}', 'Época {epoch} puntuada: {list}', 'Époque {epoch} décomptée : {list}', 'Epoche {epoch} gewertet: {list}', 'Época {epoch} pontuada: {list}', '第 {epoch} 时代结算：{list}', 'युग {epoch} गिना गया: {list}', 'حُسب العصر {epoch}: {list}'],
    'meta': ['Epoch {epoch} of {epochs} · {tiles} tiles left', 'Época {epoch} de {epochs} · quedan {tiles} losetas', 'Époque {epoch} sur {epochs} · {tiles} tuiles restantes', 'Epoche {epoch} von {epochs} · {tiles} Plättchen übrig', 'Época {epoch} de {epochs} · restam {tiles} peças', '第 {epoch}/{epochs} 时代 · 剩 {tiles} 块', 'युग {epoch}/{epochs} · {tiles} टाइलें बचीं', 'العصر {epoch} من {epochs} · تبقى {tiles} قطعة'],
    'gold_chip': ['{name}: {gold} gold', '{name}: {gold} oro', '{name} : {gold} or', '{name}: {gold} Gold', '{name}: {gold} ouro', '{name}：{gold} 金', '{name}: {gold} सोना', '{name}: {gold} ذهب'],
    'you_win': ['You win with the most gold!', '¡Ganas con más oro!', 'Vous gagnez avec le plus d’or !', 'Du gewinnst mit dem meisten Gold!', 'Você venceu com mais ouro!', '你以最多金币获胜！', 'आप सबसे ज़्यादा सोने से जीते!', 'فزت بأكثر ذهب!'],
    'player_wins': ['{name} wins with the most gold', 'Gana {name} con más oro', '{name} gagne avec le plus d’or', '{name} gewinnt mit dem meisten Gold', '{name} venceu com mais ouro', '{name}以最多金币获胜', '{name} सबसे ज़्यादा सोने से जीते', 'فاز {name} بأكثر ذهب'],
    'shared_win': ['The richest players share the win', 'Los más ricos comparten la victoria', 'Les plus riches partagent la victoire', 'Die Reichsten teilen den Sieg', 'Os mais ricos dividem a vitória', '最富有的玩家共享胜利', 'सबसे अमीर खिलाड़ी जीत बाँटते हैं', 'الأغنى يقتسمون الفوز'],
    'server_the_game_is_over': ['the game is over', 'la partida terminó', 'la partie est terminée', 'das Spiel ist vorbei', 'o jogo acabou', '游戏已结束', 'खेल समाप्त हो गया', 'انتهت اللعبة'],
    'server_it_is_not_your_turn': ['it is not your turn', 'no es tu turno', 'ce n’est pas votre tour', 'du bist nicht dran', 'não é a sua vez', '还没轮到你', 'यह आपकी बारी नहीं है', 'ليس دورك'],
    'server_place_drawn': ['place the tile you drew', 'coloca la loseta robada', 'posez la tuile piochée', 'lege das gezogene Plättchen', 'coloque a peça comprada', '先放下摸到的地块', 'खींची टाइल रखें', 'ضع القطعة التي سحبتها'],
    'server_empty_square': ['choose an empty square', 'elige una casilla vacía', 'choisissez une case vide', 'wähle ein freies Feld', 'escolha uma casa vazia', '请选择空格', 'कोई ख़ाली खाना चुनें', 'اختر مربعًا فارغًا'],
    'server_no_tiles': ['there are no tiles left to draw', 'no quedan losetas para robar', 'il ne reste aucune tuile à piocher', 'keine Plättchen mehr zum Ziehen', 'não há mais peças para comprar', '没有地块可摸了', 'खींचने को टाइल नहीं बची', 'لم تبقَ قطع للسحب'],
    'server_own_used': ['you have already placed your own tile', 'ya colocaste tu loseta', 'vous avez déjà posé votre tuile', 'du hast dein Plättchen schon gelegt', 'você já colocou sua peça', '你已经放过自己的地块了', 'आप अपनी टाइल रख चुके हैं', 'لقد وضعت قطعتك بالفعل'],
    'server_no_castle': ['you have no castle of that rank left', 'no te quedan castillos de ese rango', 'il ne vous reste aucun château de ce rang', 'du hast keine Burg dieser Stufe mehr', 'não tem mais castelos desse nível', '你没有这个等级的城堡了', 'इस स्तर का कोई किला नहीं बचा', 'لم تبقَ لديك قلعة من هذه الرتبة'],
    'server_can_act': ['you can still act', 'aún puedes jugar', 'vous pouvez encore jouer', 'du kannst noch handeln', 'você ainda pode jogar', '你还能行动', 'आप अभी चल सकते हैं', 'ما زال بإمكانك اللعب'],
    'server_send': ['draw, place a tile or place a castle', 'roba, coloca una loseta o un castillo', 'piochez, posez une tuile ou un château', 'ziehen, Plättchen oder Burg legen', 'compre, coloque uma peça ou um castelo', '摸牌、放地块或放城堡', 'खींचें, टाइल या किला रखें', 'اسحب أو ضع قطعة أو قلعة'],
    'server_players': ['two to four players', 'de dos a cuatro jugadores', 'deux à quatre joueurs', 'zwei bis vier Spieler', 'dois a quatro jogadores', '需要两到四名玩家', 'दो से चार खिलाड़ी', 'من لاعبَين إلى أربعة'],
    'server_unknown_player': ['unknown player', 'jugador desconocido', 'joueur inconnu', 'unbekannter Spieler', 'jogador desconhecido', '未知玩家', 'अज्ञात खिलाड़ी', 'لاعب غير معروف'],
}


def strings(index=0):
    return {'title': NAMES[index], **{key: values[index] for key, values in TEXTS.items()}}


SEATS = {'type': 'array', 'minItems': 2, 'maxItems': 4}
CELLS = {'type': 'array', 'minItems': 30, 'maxItems': 30, 'items': {'type': ['object', 'null']}}
COMMON = {'epoch': {'type': 'integer'}, 'board': CELLS, 'drawn': {'type': ['integer', 'null']}, 'phase': {'enum': ['act', 'place', 'over']},
          'to_move': {'type': 'integer'}, 'last': {'type': ['object', 'null']}, 'history': {'type': 'array', 'items': {'type': 'object'}},
          'over': {'type': 'boolean'}, 'winners': {'type': ['array', 'null'], 'items': {'type': 'integer'}}}
STATE = {**COMMON, 'stack': {'type': 'array', 'items': {'type': 'integer'}}, 'players': {**SEATS, 'items': {'type': 'object'}}, 'first': {'type': 'integer'}}
VIEW = {**COMMON, 'epochs': {'type': 'integer'}, 'tiles': {'type': 'array', 'items': {'type': 'object'}}, 'stack_count': {'type': 'integer'},
        'players': {**SEATS, 'items': {'type': 'object'}}, 'scores_now': {**SEATS, 'items': {'type': 'integer'}},
        'my_seat': {'type': ['integer', 'null']}, 'options': {'type': 'array', 'items': {'type': 'object'}}}
CELL = {'type': 'integer', 'minimum': 0, 'maximum': 29}
MOVE = {'oneOf': [
    {'type': 'object', 'additionalProperties': False, 'required': ['draw'], 'properties': {'draw': {'const': True}}},
    {'type': 'object', 'additionalProperties': False, 'required': ['place'], 'properties': {'place': CELL}},
    {'type': 'object', 'additionalProperties': False, 'required': ['own_tile'], 'properties': {'own_tile': CELL}},
    {'type': 'object', 'additionalProperties': False, 'required': ['castle', 'cell'], 'properties': {'castle': {'enum': [1, 2, 3, 4]}, 'cell': CELL}},
    {'type': 'object', 'additionalProperties': False, 'required': ['pass'], 'properties': {'pass': {'const': True}}}]}
SCHEMAS = {
    'state': {'$schema': 'https://json-schema.org/draft/2020-12/schema', 'type': 'object', 'additionalProperties': False, 'required': list(STATE), 'properties': STATE},
    'view': {'$schema': 'https://json-schema.org/draft/2020-12/schema', 'type': 'object', 'additionalProperties': False, 'required': list(VIEW), 'properties': VIEW},
    'move': {'$schema': 'https://json-schema.org/draft/2020-12/schema', **MOVE},
}


def schemas():
    return copy.deepcopy(SCHEMAS)


SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="{0}">'
BG = '#10141F'
FIELD = '#2e4a2a'
SEAT_HEX = ['#FF5FA2', '#FFD84D', '#5FD4FF', '#C6F432']
# Original tile art on an 84x84 grid.
ART = {
    'mountain': '<rect x="2" y="2" width="80" height="80" rx="8" fill="#8f8a80"/><path d="M8 70L32 26l12 18 8-12 24 38z" fill="#5d5a54"/><path d="M32 26l6 11-6-2-5 5z" fill="#eeeeee"/>',
    'dragon': '<rect x="2" y="2" width="80" height="80" rx="8" fill="#5b2a6e"/><path d="M18 58c10-4 16-14 18-26 8 6 18 6 28 2-4 10-12 16-22 18l8 12c-8 0-16-4-20-10-4 4-8 6-12 4z" fill="#d84d4d"/>'
              '<circle cx="54" cy="38" r="3" fill="#ffd84d"/><path d="M36 32l-6-12 12 8zM48 30l2-13 7 12z" fill="#d84d4d"/>',
    'gold': '<rect x="2" y="2" width="80" height="80" rx="8" fill="#4a3a1a"/><path d="M14 66h56l-8-24H22z" fill="#2b2210"/><circle cx="34" cy="50" r="7" fill="#ffd84d"/>'
            '<circle cx="48" cy="54" r="6" fill="#ffd84d"/><circle cx="42" cy="44" r="5" fill="#ffe98a"/><path d="M18 30l14-14M66 30L52 16" stroke="#c9b88f" stroke-width="5" stroke-linecap="round"/>',
    'wizard': '<rect x="2" y="2" width="80" height="80" rx="8" fill="#26305e"/><path d="M42 10L28 50h28z" fill="#6f7bd6"/><path d="M22 52h40l-4 6H26z" fill="#6f7bd6"/>'
              '<circle cx="42" cy="64" r="8" fill="#f0d2b0"/><path d="M50 20l3 3-3 3-3-3z" fill="#ffd84d"/><path d="M36 34l2 2-2 2-2-2z" fill="#ffd84d"/>',
}


def specification():
    server = (DEST / f'{KIND}.server.js').read_text()
    shared = server[server.index('// ---- shared rules'):server.index('// ---- end shared rules ----')]
    assets = {f'tile_{k}': asset(SVG.format('0 0 84 84') + body + '</svg>') for k, body in ART.items()}
    assets.update({'ring': asset(ring_svg(88, 88, '#C6F432', 2, 0, True)), 'ring_on': asset(ring_svg(88, 88, '#C6F432', 4, .2)),
                   'last': asset(ring_svg(90, 90, '#FF5FA2', 3))})
    types = {'square': {'shape': 'rect', 'width': 88, 'height': 88, 'color': '#3b5c34', 'border_color': '#24391f'},
             'tile_res': {'shape': 'rect', 'width': 80, 'height': 80, 'color': '#9fe07a', 'border_color': '#2c5f1c', 'text_color': '#10141F', 'font_size': 30},
             'tile_haz': {'shape': 'rect', 'width': 80, 'height': 80, 'color': '#ff8a8a', 'border_color': '#7a1f1f', 'text_color': '#10141F', 'font_size': 30},
             'mark_last': {'shape': 'image', 'width': 90, 'height': 90, 'asset': 'last'}}
    for k in ART:
        types[f'tile_{k}'] = {'shape': 'image', 'width': 80, 'height': 80, 'asset': f'tile_{k}'}
    for seat, color in enumerate(SEAT_HEX):
        types[f'castle{seat}'] = {'shape': 'rect', 'width': 70, 'height': 70, 'color': color, 'border_color': BG, 'text_color': BG, 'font_size': 28}
    return {'format': 'buildplay-ui', 'version': 1, 'viewport': {'width': 600, 'height': 900},
            'motion': {'move_ms': 350, 'turn_pause_ms': 500},
            'assets': assets,
            'boards': [
                {'id': 'hud', 'kind': 'zone', 'x': 0, 'y': 0, 'width': 600, 'height': 110, 'color': BG, 'line_color': BG},
                {'id': 'board', 'kind': 'zone', 'x': 0, 'y': 110, 'width': 600, 'height': 530, 'color': FIELD, 'line_color': FIELD},
                {'id': 'tray', 'kind': 'zone', 'x': 0, 'y': 640, 'width': 600, 'height': 260, 'color': BG, 'line_color': BG}],
            'piece_types': types,
            'strings': strings(),
            'ui_code': 'const SOURCE_STRINGS=' + json.dumps(strings(), ensure_ascii=False) + ';\n' + shared + '\n' + (DEST / f'{KIND}.ui.js').read_text()}


TILE_COLORS = {'res': '#9fe07a', 'haz': '#ff8a8a', 'mountain': '#8f8a80', 'dragon': '#5b2a6e', 'gold': '#4a3a1a', 'wizard': '#26305e'}


def board_svg(view):
    p = [f'<rect width="600" height="500" fill="{FIELD}"/>']
    for cell, x in enumerate(view['board']):
        cx, cy = 24 + (cell % 6) * 92, 8 + (cell // 6) * 92
        p.append(f'<rect x="{cx + 2}" y="{cy + 2}" width="88" height="88" fill="#3b5c34"/>')
        if x and 'castle' in x:
            p.append(f'<rect x="{cx + 11}" y="{cy + 11}" width="70" height="70" fill="{SEAT_HEX[x["castle"]["seat"]]}"/>'
                     + ''.join(f'<rect x="{cx + 18 + k * 16}" y="{cy + 60}" width="10" height="10" fill="#10141F"/>' for k in range(x['castle']['rank'])))
        elif x:
            t = view['tiles'][x['tile']]
            p.append(f'<rect x="{cx + 6}" y="{cy + 6}" width="80" height="80" fill="{TILE_COLORS[t["kind"]]}"/>')
            if t['kind'] in ('res', 'haz'):
                p.append(''.join(f'<circle cx="{cx + 20 + (k % 3) * 26}" cy="{cy + 32 + (k // 3) * 26}" r="7" fill="#10141F"/>' for k in range(abs(t['value']))))
    return ''.join(p)


def illustration(view, caption):
    return {'caption': caption, 'svg': SVG.format('0 0 600 500') + board_svg(view) + '</svg>'}


def cover_svg(view):
    return SVG.format('0 0 1600 900') + f'<rect width="1600" height="900" fill="{BG}"/><g transform="translate(350 25) scale(1.7)">{board_svg(view)}</g></svg>'


def players(n=2):
    return [{'id': f'u{i + 1}', 'kind': 'human', 'display_name': name, 'picture_url': '', 'max_loss': 0, 'active': True}
            for i, name in enumerate(['Alice', 'Bob', 'Cara', 'Dan'][:n])]


def play(logic, seed):
    ctx = {'players': players(), 'pot': 0, 'move_count': 0}
    result = logic.call('newMatch', ctx=ctx, seed=seed)
    steps = []
    for i in range(3000):
        ctx['move_count'] = i
        state, pid, s = result['state'], result['turn'][0], seed * 10000 + i
        move = logic.call('computerMove', state, pid, ctx=ctx, seed=s)
        result = logic.call('applyMove', state, pid, move, ctx=ctx, seed=s)
        steps.append((copy.deepcopy(ctx), state, pid, move, result, s))
        if result['turn'] is None:
            return steps
    raise RuntimeError('Castle Rows did not finish')


def package():
    code = (DEST / f'{KIND}.server.js').read_text()
    game_schemas = schemas()
    logic = GameLogic(code, game_schemas=game_schemas)
    steps = play(logic, 4)
    first = lambda pred: next(s for s in steps if pred(s))
    selected = [('initial', 'The first move of the match', steps[0]),
                ('intermediate', 'A drawn tile is placed', first(lambda s: 'place' in s[3])),
                ('intermediate', 'A castle is placed', first(lambda s: 'castle' in s[3])),
                ('intermediate', 'The board is full: the epoch is scored and the next begins', first(lambda s: s[4]['state']['epoch'] > s[1]['epoch'])),
                ('terminal', 'After three epochs the most gold wins', steps[-1])]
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
    mid = steps[len(steps) // 4][4]['state']
    mid_view = logic.call('viewFor', mid, 'u1', ctx={'players': players(), 'pot': 0, 'move_count': 0}, seed=1)
    payload = {'name': NAMES[0], 'alternative_names': reviewed_names(NAMES[0]), 'description': DESCRIPTIONS[0],
            'allowed_player_counts': [2, 3, 4], 'all_state_public': False,
            'server_code': code, 'declarative_ui': specification(),
            'game_addition_request_id_and_secret': f'example-only-declarative-{KIND}-replace-before-publishing',
            'rules': RULES[0], 'ui_instructions': UI_RULES[0],
            'tutorial': {'text': RULES[0], 'html': '<meta name="viewport" content="width=device-width,initial-scale=1"><p>' + html.escape(RULES[0]) + '</p>'},
            'images': [{'caption': 'Cover', 'svg': cover_svg(mid_view)}, cases[1]['images'][2], cases[2]['images'][2], {**cases[-1]['images'][2], 'caption': 'The end'}],
            'unit_tests': {**{key + '_schema': value for key, value in game_schemas.items()}, 'cases': cases},
            'translations': {locale: {'display_name': NAMES[i], 'short_description': DESCRIPTIONS[i],
                                      'game_logic_rules': RULES[i], 'game_ui_rules': UI_RULES[i],
                                      'tutorial_strings': {RULES[0]: RULES[i]}, 'client_strings': strings(i)}
                             for i, locale in enumerate(LOCALES) if i}}
    return include_reviewed_walkthrough(payload, DEST / f'{KIND}.json')


def main():
    payload = package()
    target = DEST / f'{KIND}.json'
    target.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + '\n')
    print(f'{target.name}: {len(json.dumps(payload).encode())} bytes')


if __name__ == '__main__':
    main()
