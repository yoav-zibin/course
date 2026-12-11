"""Build the declarative Three Thirteen package.

Run from the package parent:
  python -m game_platform.tools.build_declarative_threethirteen
Rules from en.wikipedia.org/wiki/Three_thirteen (the class sheet's link); see the header of
games/declarative/threethirteen.server.js for the choices made. The playing-card art is shared with
Carioca (tools/build_declarative_carioca.py). The checked-in submission secret is only an example;
replace it when publishing.
"""
from __future__ import annotations

import copy
import html
import json
from pathlib import Path

from game_platform.game_logic import GameLogic
from game_platform.tools.build_declarative_carioca import asset, card_assets, card_piece_types, ring_svg
from game_platform.tools.game_alternative_names import reviewed_names
from game_platform.tools.reviewed_walkthrough import include_reviewed_walkthrough

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / 'games' / 'declarative'
KIND = 'threethirteen'
LOCALES = ['en', 'es', 'fr', 'de', 'pt', 'zh', 'hi', 'ar']
NAMES = ['Three Thirteen', 'Tres Trece', 'Trois Treize', 'Drei Dreizehn', 'Três Treze', '三到十三', 'थ्री थर्टीन', 'ثلاثة ثلاثة عشر']
DESCRIPTIONS = [
    'Rummy over eleven rounds for 2 to 6 players: hands grow from 3 to 13 cards, the wild card changes every round, and the lowest total wins.',
    'Rummy en once rondas para 2 a 6 jugadores: las manos crecen de 3 a 13 cartas, el comodín cambia cada ronda y gana el total más bajo.',
    'Un rami en onze manches pour 2 à 6 joueurs : les mains passent de 3 à 13 cartes, le joker change à chaque manche et le plus petit total gagne.',
    'Rommé in elf Runden für 2 bis 6 Spieler: Die Hände wachsen von 3 auf 13 Karten, die Joker-Karte wechselt jede Runde, die niedrigste Summe gewinnt.',
    'Rummy em onze rodadas para 2 a 6 jogadores: as mãos crescem de 3 a 13 cartas, o curinga muda a cada rodada e vence o menor total.',
    '2 到 6 人的十一轮拉米牌：手牌从 3 张增加到 13 张，每轮的百搭牌都不同，总分最低者获胜。',
    '2 से 6 खिलाड़ियों के लिए ग्यारह दौर का रमी: हाथ 3 से 13 पत्तों तक बढ़ता है, हर दौर में जोकर बदलता है, और सबसे कम कुल जीतता है।',
    'رامي من إحدى عشرة جولة لـ 2 إلى 6 لاعبين: تكبر اليد من 3 إلى 13 ورقة، وتتغير الورقة الجامحة كل جولة، والمجموع الأقل يفوز.',
]
RULES = [
    'Three Thirteen is rummy for 2 to 6 players with two decks (no jokers), played over eleven rounds. Round 1 deals 3 cards to each player, round 2 deals 4, and so on up to 13 cards in round 11. In each round the wild card is the rank equal to the number of cards dealt: threes in round 1, fours in round 2 … jacks, queens and kings in rounds 9, 10 and 11. Wild cards can stand for any card, as many as you like. On your turn, draw the top card of the stock or of the discard pile, then discard one card. A set is three or more cards of the same rank, or three or more cards of one suit in sequence (ace is low). When all your remaining cards form sets after you discard, you go out; every other player then gets one last turn. Cards not in sets count against you: ace 1, number cards their number, jack 11, queen 12, king 13. The game always arranges your hand into the sets that leave the fewest points. After eleven rounds the lowest total wins; a tie shares the win.',
    'Tres Trece es un rummy para 2 a 6 jugadores con dos barajas (sin comodines), en once rondas. La ronda 1 reparte 3 cartas a cada uno, la 2 reparte 4, y así hasta 13 cartas en la ronda 11. En cada ronda el comodín es el valor igual al número de cartas repartidas: treses en la ronda 1, cuatros en la 2 … jotas, reinas y reyes en las rondas 9, 10 y 11. Los comodines sustituyen a cualquier carta, tantos como quieras. En tu turno roba la carta de arriba del mazo o del descarte y luego descarta una. Un juego son tres o más cartas del mismo valor, o tres o más cartas de un palo en escalera (el as es bajo). Cuando todas tus cartas restantes forman juegos tras descartar, cierras; cada uno de los demás juega un último turno. Las cartas fuera de juegos cuentan en contra: as 1, números su valor, jota 11, reina 12, rey 13. El juego ordena siempre tu mano en los juegos que dejan menos puntos. Tras once rondas gana el total más bajo; un empate comparte la victoria.',
    'Trois Treize est un rami pour 2 à 6 joueurs avec deux jeux (sans jokers), en onze manches. La manche 1 distribue 3 cartes à chacun, la 2 en distribue 4, et ainsi de suite jusqu’à 13 cartes à la manche 11. À chaque manche, la carte joker est le rang égal au nombre de cartes distribuées : les trois à la manche 1, les quatre à la 2 … valets, dames et rois aux manches 9, 10 et 11. Les jokers remplacent n’importe quelle carte, autant qu’on veut. À votre tour, piochez la carte du dessus de la pioche ou de la défausse, puis défaussez une carte. Une combinaison est trois cartes ou plus de même rang, ou trois cartes ou plus d’une couleur qui se suivent (l’as est bas). Quand toutes vos cartes restantes forment des combinaisons après la défausse, vous sortez ; chaque autre joueur a alors un dernier tour. Les cartes hors combinaison comptent contre vous : as 1, chiffres leur valeur, valet 11, dame 12, roi 13. Le jeu range toujours votre main dans les combinaisons qui laissent le moins de points. Après onze manches, le plus petit total gagne ; une égalité partage la victoire.',
    'Drei Dreizehn ist Rommé für 2 bis 6 Spieler mit zwei Kartenspielen (ohne Joker) über elf Runden. Runde 1 gibt jedem 3 Karten, Runde 2 gibt 4 und so weiter bis 13 Karten in Runde 11. In jeder Runde ist der Rang gleich der Zahl der ausgeteilten Karten wild: Dreien in Runde 1, Vieren in Runde 2 … Buben, Damen und Könige in den Runden 9, 10 und 11. Wilde Karten ersetzen jede Karte, beliebig viele. In deinem Zug ziehst du die oberste Karte vom Stapel oder von der Ablage und wirfst dann eine Karte ab. Eine Kombination sind drei oder mehr Karten gleichen Rangs oder drei oder mehr Karten einer Farbe in Folge (Ass ist niedrig). Bilden nach dem Abwerfen alle deine Karten Kombinationen, gehst du raus; jeder andere hat dann noch einen letzten Zug. Karten außerhalb von Kombinationen zählen gegen dich: Ass 1, Zahlkarten ihren Wert, Bube 11, Dame 12, König 13. Das Spiel ordnet deine Hand immer in die Kombinationen, die die wenigsten Punkte übrig lassen. Nach elf Runden gewinnt die niedrigste Summe; Gleichstand teilt den Sieg.',
    'Três Treze é um rummy para 2 a 6 jogadores com dois baralhos (sem curingas), em onze rodadas. A rodada 1 dá 3 cartas a cada um, a 2 dá 4, e assim por diante até 13 cartas na rodada 11. Em cada rodada o curinga é o valor igual ao número de cartas dadas: os três na rodada 1, os quatro na 2 … valetes, damas e reis nas rodadas 9, 10 e 11. Curingas substituem qualquer carta, quantos quiser. Na sua vez, compre a carta de cima do monte ou do descarte e depois descarte uma. Um jogo são três ou mais cartas do mesmo valor, ou três ou mais cartas de um naipe em sequência (o ás é baixo). Quando todas as suas cartas restantes formam jogos depois do descarte, você bate; cada um dos outros joga uma última vez. Cartas fora de jogos contam contra você: ás 1, números o seu valor, valete 11, dama 12, rei 13. O jogo sempre arruma sua mão nos jogos que deixam menos pontos. Depois de onze rodadas vence o menor total; empate divide a vitória.',
    '三到十三是 2 到 6 人用两副牌（不含大小王）玩的拉米牌，共十一轮。第 1 轮每人发 3 张，第 2 轮发 4 张，依此类推，第 11 轮发 13 张。每轮的百搭牌是点数等于发牌张数的牌：第 1 轮是 3，第 2 轮是 4 …… 第 9、10、11 轮分别是 J、Q、K。百搭牌可以代替任何牌，数量不限。轮到你时，从牌堆或弃牌堆顶摸一张，然后弃一张。一组是三张或以上同点数的牌，或同花色连续的三张或以上（A 只能当 1）。弃牌后若剩下的牌全部成组，你就出完了；其他每位玩家再各打最后一轮。不成组的牌算你的分：A 1，数字牌按数字，J 11，Q 12，K 13。游戏总会把你的手牌整理成剩分最少的组合。十一轮后总分最低者获胜；同分则共享胜利。',
    'थ्री थर्टीन 2 से 6 खिलाड़ियों के लिए दो गड्डियों (बिना जोकर) से ग्यारह दौर का रमी है। दौर 1 में हर किसी को 3 पत्ते, दौर 2 में 4, इसी तरह दौर 11 में 13 पत्ते। हर दौर में वाइल्ड पत्ता वह अंक है जो बाँटे गए पत्तों की संख्या के बराबर है: दौर 1 में तिक्की, दौर 2 में चौका … दौर 9, 10, 11 में गुलाम, बेगम, बादशाह। वाइल्ड पत्ते किसी भी पत्ते की जगह ले सकते हैं, जितने चाहें। अपनी बारी में गड्डी या फेंके पत्तों के ढेर से ऊपर का पत्ता लें, फिर एक पत्ता फेंकें। सेट यानी एक ही अंक के तीन या ज़्यादा पत्ते, या एक रंग के क्रम में तीन या ज़्यादा पत्ते (इक्का छोटा)। फेंकने के बाद अगर आपके सारे बचे पत्ते सेट बनाते हैं तो आप बाहर; बाकी हर खिलाड़ी को एक आख़िरी बारी मिलती है। सेट से बाहर के पत्ते आपके ख़िलाफ़ गिने जाते हैं: इक्का 1, अंक वाले अपना अंक, गुलाम 11, बेगम 12, बादशाह 13। खेल हमेशा आपके हाथ को सबसे कम अंक छोड़ने वाले सेटों में सजाता है। ग्यारह दौर के बाद सबसे कम कुल जीतता है; बराबरी में जीत बँटती है।',
    'ثلاثة ثلاثة عشر لعبة رامي لـ 2 إلى 6 لاعبين بمجموعتي ورق (بلا جوكر) على إحدى عشرة جولة. توزع الجولة 1 ثلاث أوراق لكل لاعب، والجولة 2 أربعًا، وهكذا حتى 13 ورقة في الجولة 11. في كل جولة تكون الورقة الجامحة هي الرتبة المساوية لعدد الأوراق الموزعة: الثلاثات في الجولة 1، والأربعات في 2 … والأولاد والبنات والملوك في الجولات 9 و10 و11. تحل الأوراق الجامحة محل أي ورقة، بأي عدد. في دورك اسحب الورقة العليا من الكومة أو من المرمى ثم ارمِ ورقة. المجموعة ثلاث أوراق أو أكثر من الرتبة نفسها، أو ثلاث أوراق أو أكثر من شكل واحد متتالية (الآس منخفض). عندما تشكل كل أوراقك الباقية مجموعات بعد الرمي تخرج؛ ثم يلعب كل لاعب آخر دورًا أخيرًا. الأوراق خارج المجموعات تُحسب عليك: الآس 1، والأرقام قيمتها، والولد 11، والبنت 12، والملك 13. ترتب اللعبة يدك دائمًا في المجموعات التي تترك أقل النقاط. بعد إحدى عشرة جولة يفوز المجموع الأقل؛ والتعادل يقتسم الفوز.',
]
UI_RULES = [
    'Your hand is always shown arranged: each set is underlined (lime and blue in turn), and the cards that would still count come last; the title says how many points they make. Wild cards are purple. Tap the stock or the discard to draw. To discard, tap a card (it rises), then ✓ or the same card again. At the top: the round, the wild card and everyone’s total. When someone goes out, a yellow line says it is everyone’s last turn; the next round starts with the last round’s scores.',
    'Tu mano siempre se muestra ordenada: cada juego subrayado en lima y al final las cartas que aún cuentan; el título dice cuántos puntos suman. Los comodines son morados. Toca el mazo o el descarte para robar. Para descartar, toca una carta (sube) y luego ✓ o la misma carta otra vez. Arriba: la ronda, el comodín y el total de cada uno. Cuando alguien cierra, una línea amarilla avisa que es el último turno; la ronda siguiente empieza con los puntos de la anterior.',
    'Votre main est toujours rangée : chaque combinaison soulignée en citron vert, puis les cartes qui compteraient encore ; le titre dit combien de points elles font. Les jokers sont violets. Touchez la pioche ou la défausse pour piocher. Pour défausser, touchez une carte (elle se lève), puis ✓ ou la même carte à nouveau. En haut : la manche, le joker et le total de chacun. Quand quelqu’un sort, une ligne jaune annonce le dernier tour ; la manche suivante commence par les points de la précédente.',
    'Deine Hand wird immer sortiert gezeigt: jede Kombination limettengrün unterstrichen, danach die Karten, die noch zählen würden; der Titel nennt ihre Punkte. Wilde Karten sind violett. Tippe auf Stapel oder Ablage, um zu ziehen. Zum Abwerfen eine Karte antippen (sie hebt sich), dann ✓ oder dieselbe Karte erneut. Oben: Runde, wilde Karte und die Summe aller. Geht jemand raus, sagt eine gelbe Zeile, dass jeder noch einen letzten Zug hat; die nächste Runde beginnt mit den Punkten der letzten.',
    'Sua mão aparece sempre arrumada: cada jogo sublinhado em lima e por último as cartas que ainda contam; o título diz quantos pontos elas somam. Os curingas são roxos. Toque no monte ou no descarte para comprar. Para descartar, toque numa carta (ela sobe) e depois em ✓ ou na mesma carta de novo. No alto: a rodada, o curinga e o total de cada um. Quando alguém bate, uma linha amarela avisa que é a última vez de cada um; a rodada seguinte começa com os pontos da anterior.',
    '你的手牌总是整理好显示：每一组下面有青柠色横线，最后是仍会计分的牌，标题显示它们的分数。百搭牌是紫色的。点牌堆或弃牌堆摸牌。要弃牌，点一张牌（会抬起），再点 ✓ 或再点同一张牌。顶部显示轮次、百搭牌和每个人的总分。有人出完时，黄色提示表示其他人只剩最后一回合；下一轮开始时会显示上一轮的得分。',
    'आपका हाथ हमेशा सजा हुआ दिखता है: हर सेट के नीचे नींबू-हरी रेखा, और आख़िर में वे पत्ते जो अभी गिने जाएँगे; शीर्षक बताता है कितने अंक बनते हैं। वाइल्ड पत्ते बैंगनी हैं। पत्ता लेने के लिए गड्डी या फेंका पत्ता छुएँ। फेंकने के लिए पत्ता छुएँ (वह ऊपर उठता है), फिर ✓ या वही पत्ता दोबारा। ऊपर: दौर, वाइल्ड पत्ता और सबका कुल। जब कोई बाहर हो जाए, पीली पंक्ति बताती है कि सबकी आख़िरी बारी है; अगला दौर पिछले दौर के अंकों के साथ शुरू होता है।',
    'تظهر يدك مرتبة دائمًا: كل مجموعة تحتها خط ليموني، وفي الآخر الأوراق التي ما زالت تُحسب؛ والعنوان يذكر نقاطها. الأوراق الجامحة بنفسجية. المس الكومة أو المرمى للسحب. للرمي المس ورقة (ترتفع) ثم ✓ أو الورقة نفسها مرة أخرى. في الأعلى: الجولة والورقة الجامحة ومجموع كل لاعب. عندما يخرج أحد، يقول سطر أصفر إنه الدور الأخير للجميع؛ وتبدأ الجولة التالية بنقاط الجولة السابقة.',
]
TEXTS = {
    'seat_name': ['{color} · {name}'] * 8,
    'you': ['{name} (you)', '{name} (tú)', '{name} (vous)', '{name} (du)', '{name} (você)', '{name}（你）', '{name} (आप)', '{name} (أنت)'],
    'player': ['Player {n}', 'Jugador {n}', 'Joueur {n}', 'Spieler {n}', 'Jogador {n}', '玩家{n}', 'खिलाड़ी {n}', 'اللاعب {n}'],
    'color_rose': ['Rose', 'Rosa', 'Rose', 'Rosa', 'Rosa', '玫瑰', 'गुलाबी', 'وردي'],
    'color_gold': ['Gold', 'Oro', 'Or', 'Gold', 'Ouro', '金', 'सुनहरा', 'ذهبي'],
    'color_sky': ['Sky', 'Cielo', 'Ciel', 'Himmel', 'Céu', '天蓝', 'आसमानी', 'سماوي'],
    'color_lime': ['Lime', 'Lima', 'Citron vert', 'Limette', 'Lima', '青柠', 'नींबू', 'ليموني'],
    'color_violet': ['Violet', 'Violeta', 'Violet', 'Violett', 'Violeta', '紫罗兰', 'बैंगनी', 'بنفسجي'],
    'color_amber': ['Amber', 'Ámbar', 'Ambre', 'Bernstein', 'Âmbar', '琥珀', 'अंबर', 'كهرماني'],
    'rank_A': ['ace', 'as', 'as', 'Ass', 'ás', 'A', 'इक्का', 'الآس'],
    'rank_J': ['jack', 'jota', 'valet', 'Bube', 'valete', 'J', 'गुलाम', 'الولد'],
    'rank_Q': ['queen', 'reina', 'dame', 'Dame', 'dama', 'Q', 'बेगम', 'البنت'],
    'rank_K': ['king', 'rey', 'roi', 'König', 'rei', 'K', 'बादशाह', 'الملك'],
    'suit_S': ['spades', 'picas', 'pique', 'Pik', 'espadas', '黑桃', 'हुकुम', 'البستوني'],
    'suit_H': ['hearts', 'corazones', 'cœur', 'Herz', 'copas', '红心', 'पान', 'الكبة'],
    'suit_D': ['diamonds', 'diamantes', 'carreau', 'Karo', 'ouros', '方块', 'ईंट', 'الديناري'],
    'suit_C': ['clubs', 'tréboles', 'trèfle', 'Kreuz', 'paus', '梅花', 'चिड़ी', 'السباتي'],
    'card_label': ['{rank} of {suit}', '{rank} de {suit}', '{rank} de {suit}', '{suit} {rank}', '{rank} de {suit}', '{suit}{rank}', '{suit} का {rank}', '{rank} {suit}'],
    'cards': ['{count} cards', '{count} cartas', '{count} cartes', '{count} Karten', '{count} cartas', '{count} 张', '{count} पत्ते', '{count} أوراق'],
    'out_tag': ['out!', '¡cerró!', 'sorti !', 'raus!', 'bateu!', '出完！', 'बाहर!', 'خرج!'],
    'stock': ['Stock: {count} cards', 'Mazo: {count} cartas', 'Pioche : {count} cartes', 'Stapel: {count} Karten', 'Monte: {count} cartas', '牌堆：{count} 张', 'गड्डी: {count} पत्ते', 'الكومة: {count} ورقة'],
    'discard_label': ['Discard pile: {card}', 'Descarte: {card}', 'Défausse : {card}', 'Ablage: {card}', 'Descarte: {card}', '弃牌堆：{card}', 'फेंका पत्ता: {card}', 'المرمى: {card}'],
    'draw_stock': ['Draw from the stock', 'Robar del mazo', 'Piocher dans la pioche', 'Vom Stapel ziehen', 'Comprar do monte', '从牌堆摸牌', 'गड्डी से लें', 'اسحب من الكومة'],
    'take_discard': ['Take the {card}', 'Tomar el {card}', 'Prendre le {card}', '{card} nehmen', 'Pegar o {card}', '拿走{card}', '{card} लें', 'خذ {card}'],
    'wild_line': ['★ Wild this round: every {rank}', '★ Comodín de esta ronda: todos los {rank}', '★ Joker de la manche : tous les {rank}', '★ Wild in dieser Runde: jede {rank}', '★ Curinga da rodada: todos os {rank}', '★ 本轮百搭：所有 {rank}', '★ इस दौर का वाइल्ड: हर {rank}', '★ الجامحة هذه الجولة: كل {rank}'],
    'last_draw': ['{name} drew from the stock', '{name} robó del mazo', '{name} a pioché', '{name} zog vom Stapel', '{name} comprou do monte', '{name}从牌堆摸了牌', '{name} ने गड्डी से लिया', 'سحب {name} من الكومة'],
    'last_take': ['{name} took the {card}', '{name} tomó el {card}', '{name} a pris le {card}', '{name} nahm {card}', '{name} pegou o {card}', '{name}拿走了 {card}', '{name} ने {card} लिया', 'أخذ {name} {card}'],
    'last_discard': ['{name} discarded the {card}', '{name} descartó el {card}', '{name} a défaussé le {card}', '{name} warf {card} ab', '{name} descartou o {card}', '{name}弃了 {card}', '{name} ने {card} फेंका', 'رمى {name} {card}'],
    'last_out': ['{name} discarded the {card} and went out!', '{name} descartó el {card} y cerró!', '{name} a défaussé le {card} et est sorti !', '{name} warf {card} ab und ging raus!', '{name} descartou o {card} e bateu!', '{name}弃了 {card} 并出完！', '{name} ने {card} फेंककर बाहर हो गया!', 'رمى {name} {card} وخرج!'],
    'last_stuck': ['Nothing left to draw: the round ends', 'No queda nada para robar: termina la ronda', 'Plus rien à piocher : fin de la manche', 'Nichts mehr zu ziehen: Rundenende', 'Nada para comprar: a rodada termina', '无牌可摸：本轮结束', 'लेने को कुछ नहीं: दौर ख़त्म', 'لا شيء للسحب: تنتهي الجولة'],
    'round_result': ['Round {round} scores', 'Puntos de la ronda {round}', 'Points de la manche {round}', 'Punkte der Runde {round}', 'Pontos da rodada {round}', '第 {round} 轮得分', 'दौर {round} के अंक', 'نقاط الجولة {round}'],
    'round_line': ['{name}: +{points}', '{name}: +{points}', '{name} : +{points}', '{name}: +{points}', '{name}: +{points}', '{name}：+{points}', '{name}: +{points}', '{name}: +{points}'],
    'round_line_out': ['{name}: +{points} (went out)', '{name}: +{points} (cerró)', '{name} : +{points} (sorti)', '{name}: +{points} (raus)', '{name}: +{points} (bateu)', '{name}：+{points}（出完）', '{name}: +{points} (बाहर)', '{name}: +{points} (خرج)'],
    'hand_title': ['Your hand: {sets} sets, {points} points still count', 'Tu mano: {sets} juegos, aún cuentan {points} puntos', 'Votre main : {sets} combinaisons, {points} points comptent encore', 'Deine Hand: {sets} Kombinationen, {points} Punkte zählen noch', 'Sua mão: {sets} jogos, ainda contam {points} pontos', '你的手牌：{sets} 组，仍计 {points} 分', 'आपका हाथ: {sets} सेट, अभी {points} अंक गिने जाएँगे', 'يدك: {sets} مجموعات، وما زالت {points} نقطة تُحسب'],
    'hand_title_out': ['Your hand: all in sets — ready to go out!', 'Tu mano: todo en juegos, ¡lista para cerrar!', 'Votre main : tout en combinaisons, prête à sortir !', 'Deine Hand: alles in Kombinationen, bereit zum Rausgehen!', 'Sua mão: tudo em jogos, pronta para bater!', '你的手牌：全部成组，可以出完了！', 'आपका हाथ: सब सेट में — बाहर होने को तैयार!', 'يدك: كلها في مجموعات، جاهزة للخروج!'],
    'in_set': ['in set {n}', 'en el juego {n}', 'dans la combinaison {n}', 'in Kombination {n}', 'no jogo {n}', '在第 {n} 组', 'सेट {n} में', 'في المجموعة {n}'],
    'counts': ['still counts', 'aún cuenta', 'compte encore', 'zählt noch', 'ainda conta', '仍计分', 'अभी गिना जाएगा', 'ما زالت تُحسب'],
    'discard_card': ['Discard the {card}', 'Descartar el {card}', 'Défausser le {card}', '{card} abwerfen', 'Descartar o {card}', '弃掉{card}', '{card} फेंकें', 'ارمِ {card}'],
    'confirm_btn': ['✓ Discard {card}', '✓ Descartar {card}', '✓ Défausser {card}', '✓ {card} abwerfen', '✓ Descartar {card}', '✓ 弃掉 {card}', '✓ {card} फेंकें', '✓ ارمِ {card}'],
    'confirm_label': ['Discard the raised card', 'Descartar la carta levantada', 'Défausser la carte levée', 'Die angehobene Karte abwerfen', 'Descartar a carta levantada', '弃掉抬起的牌', 'उठाया पत्ता फेंकें', 'ارمِ الورقة المرفوعة'],
    'confirm_hint': ['Discard the {card}? Tap ✓ or the card again', '¿Descartar el {card}? Toca ✓ o la carta otra vez', 'Défausser le {card} ? Touchez ✓ ou la carte à nouveau', '{card} abwerfen? ✓ oder die Karte erneut tippen', 'Descartar o {card}? Toque em ✓ ou na carta de novo', '弃掉{card}？点 ✓ 或再点这张牌', '{card} फेंकें? ✓ या वही पत्ता फिर छुएँ', 'ترمي {card}؟ المس ✓ أو الورقة مرة أخرى'],
    'discard_hint': ['Tap the card to discard (it rises first)', 'Toca la carta a descartar (primero sube)', 'Touchez la carte à défausser (elle se lève d’abord)', 'Tippe die Karte zum Abwerfen an (sie hebt sich erst)', 'Toque na carta a descartar (ela sobe primeiro)', '点要弃的牌（会先抬起）', 'फेंकने वाला पत्ता छुएँ (पहले ऊपर उठेगा)', 'المس الورقة التي سترميها (ترتفع أولًا)'],
    'draw_turn': ['Your turn: draw from the stock or take the discard', 'Tu turno: roba del mazo o toma el descarte', 'À vous : piochez ou prenez la défausse', 'Du bist dran: vom Stapel ziehen oder die Ablage nehmen', 'Sua vez: compre do monte ou pegue o descarte', '轮到你：从牌堆摸牌或拿弃牌', 'आपकी बारी: गड्डी से लें या फेंका पत्ता उठाएँ', 'دورك: اسحب من الكومة أو خذ المرمى'],
    'discard_turn': ['Your turn: discard one card', 'Tu turno: descarta una carta', 'À vous : défaussez une carte', 'Du bist dran: wirf eine Karte ab', 'Sua vez: descarte uma carta', '轮到你：弃一张牌', 'आपकी बारी: एक पत्ता फेंकें', 'دورك: ارمِ ورقة'],
    'watching': ['You are watching this match', 'Estás mirando esta partida', 'Vous regardez cette partie', 'Du schaust zu', 'Você está assistindo', '你正在观战', 'आप यह मैच देख रहे हैं', 'أنت تشاهد هذه المباراة'],
    'waiting': ['Waiting for {name}', 'Esperando a {name}', 'En attente de {name}', 'Warten auf {name}', 'Aguardando {name}', '等待{name}', '{name} की प्रतीक्षा', 'بانتظار {name}'],
    'you_are_out': ['You went out! The others play one last turn', '¡Cerraste! Los demás juegan un último turno', 'Vous êtes sorti ! Les autres jouent un dernier tour', 'Du bist raus! Die anderen haben noch einen Zug', 'Você bateu! Os outros jogam uma última vez', '你出完了！其他人再打最后一回合', 'आप बाहर! बाकी एक आख़िरी बारी खेलेंगे', 'خرجت! يلعب الآخرون دورًا أخيرًا'],
    'someone_out': ['{name} went out: last turn!', '{name} cerró: ¡último turno!', '{name} est sorti : dernier tour !', '{name} ist raus: letzter Zug!', '{name} bateu: última vez!', '{name}出完了：最后一回合！', '{name} बाहर: आख़िरी बारी!', 'خرج {name}: الدور الأخير!'],
    'meta': ['Round {round} of {rounds} · {dealt} cards each', 'Ronda {round} de {rounds} · {dealt} cartas cada uno', 'Manche {round} sur {rounds} · {dealt} cartes chacun', 'Runde {round} von {rounds} · je {dealt} Karten', 'Rodada {round} de {rounds} · {dealt} cartas cada', '第 {round}/{rounds} 轮 · 每人 {dealt} 张', 'दौर {round}/{rounds} · हर किसी को {dealt} पत्ते', 'الجولة {round} من {rounds} · {dealt} أوراق لكل لاعب'],
    'you_win': ['You win with the lowest total!', '¡Ganas con el total más bajo!', 'Vous gagnez avec le plus petit total !', 'Du gewinnst mit der niedrigsten Summe!', 'Você venceu com o menor total!', '你以最低总分获胜！', 'आप सबसे कम कुल से जीते!', 'فزت بأقل مجموع!'],
    'player_wins': ['{name} wins with the lowest total', 'Gana {name} con el total más bajo', '{name} gagne avec le plus petit total', '{name} gewinnt mit der niedrigsten Summe', '{name} venceu com o menor total', '{name}以最低总分获胜', '{name} सबसे कम कुल से जीते', 'فاز {name} بأقل مجموع'],
    'shared_win': ['The lowest totals share the win', 'Los totales más bajos comparten la victoria', 'Les plus petits totaux partagent la victoire', 'Die niedrigsten Summen teilen den Sieg', 'Os menores totais dividem a vitória', '最低总分者共享胜利', 'सबसे कम कुल वाले जीत बाँटते हैं', 'أقل المجاميع تقتسم الفوز'],
    'server_the_game_is_over': ['the game is over', 'la partida terminó', 'la partie est terminée', 'das Spiel ist vorbei', 'o jogo acabou', '游戏已结束', 'खेल समाप्त हो गया', 'انتهت اللعبة'],
    'server_it_is_not_your_turn': ['it is not your turn', 'no es tu turno', 'ce n’est pas votre tour', 'du bist nicht dran', 'não é a sua vez', '还没轮到你', 'यह आपकी बारी नहीं है', 'ليس دورك'],
    'server_you_have_already_drawn': ['you have already drawn', 'ya robaste', 'vous avez déjà pioché', 'du hast schon gezogen', 'você já comprou', '你已经摸过牌了', 'आप पहले ही ले चुके हैं', 'لقد سحبت بالفعل'],
    'server_the_discard_pile_is_empty': ['the discard pile is empty', 'el descarte está vacío', 'la défausse est vide', 'die Ablage ist leer', 'o descarte está vazio', '弃牌堆是空的', 'फेंके पत्तों का ढेर ख़ाली है', 'المرمى فارغ'],
    'server_draw_a_card_first': ['draw a card first', 'primero roba una carta', 'piochez d’abord une carte', 'zieh zuerst eine Karte', 'compre uma carta primeiro', '先摸一张牌', 'पहले एक पत्ता लें', 'اسحب ورقة أولًا'],
    'server_you_do_not_have_that_card': ['you do not have that card', 'no tienes esa carta', 'vous n’avez pas cette carte', 'du hast diese Karte nicht', 'você não tem essa carta', '你没有这张牌', 'आपके पास यह पत्ता नहीं है', 'ليست لديك هذه الورقة'],
    'server_send': ['send a draw or a discard', 'envía un robo o un descarte', 'envoyez une pioche ou une défausse', 'sende ein Ziehen oder Abwerfen', 'envie uma compra ou um descarte', '请摸牌或弃牌', 'पत्ता लें या फेंकें', 'أرسل سحبًا أو رميًا'],
    'server_players': ['two to six players', 'de dos a seis jugadores', 'deux à six joueurs', 'zwei bis sechs Spieler', 'dois a seis jogadores', '需要两到六名玩家', 'दो से छह खिलाड़ी', 'من لاعبَين إلى ستة'],
    'server_unknown_player': ['unknown player', 'jugador desconocido', 'joueur inconnu', 'unbekannter Spieler', 'jogador desconhecido', '未知玩家', 'अज्ञात खिलाड़ी', 'لاعب غير معروف'],
}


def strings(index=0):
    return {'title': NAMES[index], **{key: values[index] for key, values in TEXTS.items()}}


CARD = {'type': 'string', 'pattern': '^[A23456789TJQK][SHDC]$'}
CARDS = {'type': 'array', 'items': CARD}
SEATS = {'type': 'array', 'minItems': 2, 'maxItems': 6}
COMMON = {'round': {'type': 'integer', 'minimum': 0, 'maximum': 10}, 'to_move': {'type': 'integer'}, 'phase': {'enum': ['draw', 'discard', 'over']},
          'out': {'type': ['integer', 'null']}, 'last_turns': {'type': 'integer'}, 'taken': {'type': ['string', 'null']},
          'totals': {**SEATS, 'items': {'type': 'integer'}}, 'history': {'type': 'array', 'items': {'type': 'object'}},
          'last': {'type': ['object', 'null']}, 'over': {'type': 'boolean'}, 'winners': {'type': ['array', 'null'], 'items': {'type': 'integer'}}}
STATE = {**COMMON, 'hands': {**SEATS, 'items': CARDS}, 'stock': CARDS, 'discard': CARDS}
VIEW = {**COMMON, 'rounds': {'type': 'integer'}, 'dealt': {'type': 'integer'}, 'wild': {'type': 'string'},
        'my_hand': {'type': ['array', 'null'], 'items': CARD}, 'my_best': {'type': ['object', 'null']},
        'hand_counts': {**SEATS, 'items': {'type': 'integer'}}, 'stock_count': {'type': 'integer'},
        'discard_top': {'type': ['string', 'null']}, 'my_seat': {'type': ['integer', 'null']}}
MOVE = {'oneOf': [
    {'type': 'object', 'additionalProperties': False, 'required': ['draw'], 'properties': {'draw': {'enum': ['stock', 'discard']}}},
    {'type': 'object', 'additionalProperties': False, 'required': ['discard'], 'properties': {'discard': CARD}}]}
SCHEMAS = {
    'state': {'$schema': 'https://json-schema.org/draft/2020-12/schema', 'type': 'object', 'additionalProperties': False, 'required': list(STATE), 'properties': STATE},
    'view': {'$schema': 'https://json-schema.org/draft/2020-12/schema', 'type': 'object', 'additionalProperties': False, 'required': list(VIEW), 'properties': VIEW},
    'move': {'$schema': 'https://json-schema.org/draft/2020-12/schema', **MOVE},
}


def schemas():
    return copy.deepcopy(SCHEMAS)


SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="{0}">'
BG = '#10141F'
FELT = '#1f3d33'
WILD_INK, WILD_PAPER = '#7B3FE4', '#F1EAFF'


def specification():
    server = (DEST / f'{KIND}.server.js').read_text()
    shared = server[server.index('// ---- shared rules'):server.index('// ---- end shared rules ----')]
    types = card_piece_types('wild', WILD_INK, WILD_PAPER)
    types['setbar0'] = {'shape': 'rect', 'width': 56, 'height': 6, 'color': '#C6F432', 'border_color': '#C6F432'}
    types['setbar1'] = {'shape': 'rect', 'width': 56, 'height': 6, 'color': '#5FD4FF', 'border_color': '#5FD4FF'}
    return {'format': 'buildplay-ui', 'version': 1, 'viewport': {'width': 600, 'height': 900},
            'motion': {'move_ms': 350, 'turn_pause_ms': 600},
            'assets': card_assets(),
            'boards': [
                {'id': 'hud', 'kind': 'zone', 'x': 0, 'y': 0, 'width': 600, 'height': 100, 'color': BG, 'line_color': BG},
                {'id': 'table', 'kind': 'zone', 'x': 0, 'y': 100, 'width': 600, 'height': 370, 'color': FELT, 'line_color': FELT},
                {'id': 'hand', 'kind': 'zone', 'x': 0, 'y': 470, 'width': 600, 'height': 430, 'color': BG, 'line_color': BG}],
            'piece_types': types,
            'strings': strings(),
            'ui_code': 'const SOURCE_STRINGS=' + json.dumps(strings(), ensure_ascii=False) + ';\n' + shared + '\n' + (DEST / f'{KIND}.ui.js').read_text()}


INK = {'D': '#D7263D', 'H': '#D7263D', 'C': '#141821', 'S': '#141821'}


def mini(card, x, y, wild):
    color = WILD_INK if wild else INK[card[1]]
    return f'<rect x="{x}" y="{y}" width="30" height="42" rx="3" fill="#F7F3EA"/><rect x="{x + 4}" y="{y + 4}" width="22" height="7" fill="{color}"/>'


def table_svg(view):
    wild = view['wild']
    p = [f'<rect width="600" height="430" fill="{FELT}"/>', '<rect x="60" y="40" width="60" height="84" rx="5" fill="#8c2b2b"/>']
    if view['discard_top']:
        p.append(mini(view['discard_top'], 160, 60, view['discard_top'][0] == wild))
    best = view['my_best'] or {'sets': [], 'deadwood': []}
    x = 20
    for set_ in best['sets']:
        for c in set_:
            p.append(mini(c, x, 300, c[0] == wild))
            x += 32
        p.append(f'<rect x="{x - 32 * len(set_)}" y="348" width="{32 * len(set_) - 2}" height="5" fill="#C6F432"/>')
        x += 12
    for c in best['deadwood']:
        p.append(mini(c, x, 300, c[0] == wild))
        x += 32
    return ''.join(p)


def illustration(view, caption):
    return {'caption': caption, 'svg': SVG.format('0 0 600 430') + table_svg(view) + '</svg>'}


def cover_svg():
    sets = [['7H', '7S', '7C'], ['9D', 'TD', 'JD', 'QD'], ['5S', 'KH', '6S']]
    body = ''
    for i, set_ in enumerate(sets):
        for j, c in enumerate(set_):
            wild = c[0] == 'K'
            color = WILD_INK if wild else INK[c[1]]
            x, y = 330 + j * 130, 150 + i * 220
            body += (f'<rect x="{x}" y="{y}" width="150" height="200" rx="14" fill="{WILD_PAPER if wild else "#F7F3EA"}" stroke="#10141F" stroke-width="4"/>'
                     f'<rect x="{x + 20}" y="{y + 20}" width="110" height="30" fill="{color}"/>')
        body += f'<rect x="330" y="{150 + i * 220 + 206}" width="{130 * len(set_) + 20}" height="10" fill="#C6F432"/>'
    return SVG.format('0 0 1600 900') + f'<rect width="1600" height="900" fill="{FELT}"/>' + body + '</svg>'


def players(n=2):
    return [{'id': f'u{i + 1}', 'kind': 'human', 'display_name': name, 'picture_url': '', 'max_loss': 0, 'active': True}
            for i, name in enumerate(['Alice', 'Bob', 'Cara', 'Dan', 'Eve', 'Finn'][:n])]


def play(logic, seed):
    ctx = {'players': players(), 'pot': 0, 'move_count': 0}
    result = logic.call('newMatch', ctx=ctx, seed=seed)
    steps = []
    for i in range(6000):
        ctx['move_count'] = i
        state, pid, s = result['state'], result['turn'][0], seed * 10000 + i
        move = logic.call('computerMove', state, pid, ctx=ctx, seed=s)
        result = logic.call('applyMove', state, pid, move, ctx=ctx, seed=s)
        steps.append((copy.deepcopy(ctx), state, pid, move, result, s))
        if result['turn'] is None:
            return steps
    raise RuntimeError('Three Thirteen did not finish')


def package():
    code = (DEST / f'{KIND}.server.js').read_text()
    game_schemas = schemas()
    logic = GameLogic(code, game_schemas=game_schemas)
    steps = play(logic, 2)
    first = lambda pred: next(s for s in steps if pred(s))
    selected = [('initial', 'The first draw of the match', steps[0]),
                ('intermediate', 'A player takes the discard', first(lambda s: s[3].get('draw') == 'discard')),
                ('intermediate', 'A player goes out', first(lambda s: s[4]['state']['out'] is not None and s[1]['out'] is None)),
                ('intermediate', 'The last turn ends the round and it is scored', first(lambda s: s[4]['state']['round'] > s[1]['round'])),
                ('terminal', 'After eleven rounds the lowest total wins', steps[-1])]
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
    payload = {'name': NAMES[0], 'alternative_names': reviewed_names(NAMES[0]), 'description': DESCRIPTIONS[0],
            'allowed_player_counts': [2, 3, 4, 5, 6], 'all_state_public': False,
            'server_code': code, 'declarative_ui': specification(),
            'game_addition_request_id_and_secret': f'example-only-declarative-{KIND}-replace-before-publishing',
            'rules': RULES[0], 'ui_instructions': UI_RULES[0],
            'tutorial': {'text': RULES[0], 'html': '<meta name="viewport" content="width=device-width,initial-scale=1"><p>' + html.escape(RULES[0]) + '</p>'},
            'images': [{'caption': 'Cover', 'svg': cover_svg()}, cases[1]['images'][2], cases[2]['images'][2], {**cases[-1]['images'][2], 'caption': 'The end'}],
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
