"""Localized player-facing text for the Escape Circuit package."""

LOCALES = ('en', 'es', 'fr', 'de', 'pt', 'zh', 'hi', 'ar')
TITLES = ('Escape Circuit', 'Circuito de escape', 'Circuit d’évasion', 'Fluchtparcours',
          'Circuito de fuga', '滑块逃脱赛', 'एस्केप सर्किट', 'حلبة الهروب')
RULES = (
    'Two players start with identical trays. Take turns sliding one block exactly one square into available space. Blocks cannot rotate, jump, or leave the tray. Get your orange core into the two marked squares at the bottom to escape. Both players get a slide in every round. If both escape in the same round, or neither escapes within 60 rounds, it is a draw.',
    'Dos jugadores empiezan con tableros idénticos. Por turnos, desliza un bloque exactamente una casilla hacia un espacio libre. Los bloques no pueden girar, saltar ni salir del tablero. Lleva tu núcleo naranja a las dos casillas marcadas abajo para escapar. Ambos jugadores mueven en cada ronda. Si ambos escapan en la misma ronda, o ninguno lo logra en 60 rondas, hay empate.',
    'Deux joueurs commencent avec des plateaux identiques. À tour de rôle, faites glisser un bloc d’une case vers un espace libre. Les blocs ne peuvent ni pivoter, ni sauter, ni sortir du plateau. Amenez votre noyau orange sur les deux cases marquées en bas pour vous échapper. Chaque joueur joue une fois par manche. Si les deux s’échappent dans la même manche, ou si personne ne s’échappe en 60 manches, la partie est nulle.',
    'Zwei Spieler beginnen mit identischen Brettern. Schiebe abwechselnd einen Block genau ein Feld auf freien Platz. Blöcke dürfen sich nicht drehen, springen oder das Brett verlassen. Bringe deinen orangefarbenen Kern auf die beiden markierten Felder unten, um zu entkommen. Beide Spieler ziehen in jeder Runde. Entkommen beide in derselben Runde oder niemand in 60 Runden, endet die Partie unentschieden.',
    'Dois jogadores começam com tabuleiros idênticos. Em turnos, deslize um bloco exatamente uma casa para um espaço livre. Os blocos não podem girar, saltar ou sair do tabuleiro. Leve seu núcleo laranja às duas casas marcadas embaixo para escapar. Cada jogador faz um movimento por rodada. Se ambos escaparem na mesma rodada ou ninguém escapar em 60 rodadas, há empate.',
    '两名玩家从相同的棋盘开始。轮流将一个滑块向有空位的方向滑动一格。滑块不能旋转、跳跃或离开棋盘。将橙色核心移到棋盘底部标出的两个格子即可逃脱。每轮两人各走一步。同一轮都逃脱，或60轮内都未逃脱，即为平局。',
    'दोनों खिलाड़ी एक जैसे बोर्ड से शुरू करते हैं। बारी-बारी से एक ब्लॉक को खाली जगह की ओर ठीक एक खाना खिसकाएँ। ब्लॉक घूम, कूद या बोर्ड से बाहर नहीं जा सकते। निकलने के लिए अपना नारंगी कोर नीचे के दो चिह्नित खानों पर लाएँ। हर राउंड में दोनों को एक चाल मिलती है। अगर दोनों एक ही राउंड में निकलें, या 60 राउंड तक कोई न निकले, तो खेल बराबर है।',
    'يبدأ لاعبان بلوحتين متطابقتين. بالتناوب، حرّك كتلة خانة واحدة نحو مساحة خالية. لا يمكن تدوير الكتل أو القفز بها أو إخراجها من اللوحة. أوصل قلبك البرتقالي إلى الخانتين المحددتين في الأسفل للخروج. لكل لاعب حركة واحدة في الجولة. إذا خرج كلاهما في الجولة نفسها، أو لم يخرج أحد خلال 60 جولة، تنتهي المباراة بالتعادل.',
)
INSTRUCTIONS = (
    'Drag an outlined block one square, or tap the block and then a destination arrow. The triangle beside a player’s name marks the active tray. Each exit is at the bottom center of its tray.',
    'Arrastra un bloque marcado una casilla o toca el bloque y luego una flecha. El triángulo junto al nombre indica el tablero activo. La salida está en el centro del borde inferior.',
    'Glissez un bloc encadré d’une case ou touchez-le puis touchez une flèche. Le triangle à côté du nom indique le plateau actif. La sortie est au milieu du bord inférieur.',
    'Ziehe einen markierten Block ein Feld weiter oder tippe auf den Block und dann auf einen Pfeil. Das Dreieck neben dem Namen zeigt das aktive Brett. Der Ausgang liegt unten in der Mitte.',
    'Arraste um bloco marcado uma casa ou toque no bloco e depois numa seta. O triângulo ao lado do nome indica o tabuleiro ativo. A saída fica no centro da borda inferior.',
    '将带边框的滑块拖动一格，或先点滑块再点目标箭头。玩家名字旁的三角形标出当前行动的棋盘。出口在棋盘底边中央。',
    'घेरे वाले ब्लॉक को एक खाना खींचें या ब्लॉक पर और फिर लक्ष्य के तीर पर टैप करें। नाम के पास का त्रिकोण बताता है कि किस बोर्ड पर चाल चलनी है। निकास बोर्ड के निचले किनारे के बीच में है।',
    'اسحب كتلة محددة خانة واحدة أو المس الكتلة ثم سهم الوجهة. يشير المثلث بجوار الاسم إلى اللوحة النشطة. يقع المخرج في منتصف الحافة السفلية.',
)
STRINGS = {
    'core': ('Core', 'Núcleo', 'Noyau', 'Kern', 'Núcleo', '核心', 'कोर', 'القلب'),
    'bar': ('Bar', 'Barra', 'Barre', 'Riegel', 'Barra', '长块', 'पट्टी', 'قضيب'),
    'chip': ('Chip', 'Ficha', 'Jeton', 'Stein', 'Peça', '小块', 'छोटा ब्लॉक', 'قطعة'),
    'runner': ('Player {number}', 'Jugador {number}', 'Joueur {number}', 'Spieler {number}', 'Jogador {number}', '玩家 {number}', 'खिलाड़ी {number}', 'اللاعب {number}'),
    'you': ('{player} (you)', '{player} (tú)', '{player} (vous)', '{player} (du)', '{player} (você)', '{player}（你）', '{player} (आप)', '{player} (أنت)'),
    'wins': ('{player} wins!', '¡Gana {player}!', '{player} gagne !', '{player} gewinnt!', '{player} venceu!', '{player} 获胜！', '{player} जीते!', 'فاز {player}!'),
    'turn': ('{player} to slide', 'Turno de {player}', 'À {player} de jouer', '{player} ist dran', 'Vez de {player}', '轮到 {player}', '{player} की बारी', 'دور {player}'),
    'draw': ('Draw', 'Empate', 'Match nul', 'Unentschieden', 'Empate', '平局', 'बराबरी', 'تعادل'),
    'round': ('Round {round}/{total}', 'Ronda {round}/{total}', 'Manche {round}/{total}', 'Runde {round}/{total}', 'Rodada {round}/{total}', '第 {round}/{total} 轮', 'राउंड {round}/{total}', 'الجولة {round}/{total}'),
    'ended': ('Match ended', 'Partida terminada', 'Partie terminée', 'Partie beendet', 'Partida encerrada', '对局结束', 'मैच समाप्त', 'انتهت المباراة'),
    'both_escaped': ('Both cores escaped in the same round.', 'Ambos núcleos escaparon en la misma ronda.', 'Les deux noyaux sont sortis à la même manche.', 'Beide Kerne entkamen in derselben Runde.', 'Os dois núcleos escaparam na mesma rodada.', '两个核心在同一轮逃脱。', 'दोनों कोर एक ही राउंड में निकले।', 'خرج القلبان في الجولة نفسها.'),
    'round_limit': ('Neither core escaped in {total} rounds.', 'Ningún núcleo escapó en {total} rondas.', 'Aucun noyau ne s’est échappé en {total} manches.', 'Kein Kern entkam in {total} Runden.', 'Nenhum núcleo escapou em {total} rodadas.', '{total} 轮内两个核心均未逃脱。', '{total} राउंड में कोई कोर नहीं निकला।', 'لم يخرج أي قلب خلال {total} جولة.'),
    'core_escaped': ('The winning core reached the exit.', 'El núcleo ganador llegó a la salida.', 'Le noyau gagnant a atteint la sortie.', 'Der Siegerkern hat den Ausgang erreicht.', 'O núcleo vencedor chegou à saída.', '获胜的核心到达了出口。', 'विजेता कोर निकास तक पहुँचा।', 'وصل القلب الفائز إلى المخرج.'),
    'replay': ('Match history', 'Historial', 'Historique', 'Verlauf', 'Histórico', '对局回放', 'खेल का इतिहास', 'سجل المباراة'),
    'waiting': ('Waiting to start', 'Esperando el inicio', 'En attente du départ', 'Warten auf den Start', 'Aguardando o início', '等待开始', 'शुरू होने का इंतज़ार', 'بانتظار البدء'),
    'choose': ('Drag, or tap a block then an arrow.', 'Arrastra o toca un bloque y una flecha.', 'Glissez ou touchez un bloc puis une flèche.', 'Ziehe oder tippe auf Block und Pfeil.', 'Arraste ou toque num bloco e numa seta.', '拖动滑块，或先点滑块再点箭头。', 'खींचें या ब्लॉक पर और फिर तीर पर टैप करें।', 'اسحب كتلة أو المسها ثم المس سهماً.'),
    'final_slide': ('The first core escaped. One reply remains.', 'El primer núcleo escapó. Queda una jugada.', 'Le premier noyau est sorti. Il reste un coup.', 'Der erste Kern ist entkommen. Ein Zug bleibt.', 'O primeiro núcleo escapou. Falta uma jogada.', '第一个核心已逃脱，还剩一步回应。', 'पहला कोर निकल गया। एक जवाबी चाल बाकी है।', 'خرج القلب الأول. بقيت حركة أخيرة.'),
    'goal': ('Guide the orange core to the gate.', 'Lleva el núcleo naranja a la salida.', 'Amenez le noyau orange à la sortie.', 'Bring den orangen Kern zum Ausgang.', 'Leve o núcleo laranja até a saída.', '将橙色核心移到出口。', 'नारंगी कोर को निकास तक ले जाएँ।', 'أوصل القلب البرتقالي إلى المخرج.'),
    'escaped': ('Escaped', 'Escapó', 'Échappé', 'Entkommen', 'Escapou', '已逃脱', 'निकल गए', 'خرج'),
    'exit': ('Exit', 'Salida', 'Sortie', 'Ausgang', 'Saída', '出口', 'निकास', 'المخرج'),
    'tile_at': ('{tile} at {square}', '{tile} en {square}', '{tile} en {square}', '{tile} auf {square}', '{tile} em {square}', '{tile}位于{square}', '{tile}, {square} पर', '{tile} في {square}'),
    'slide_to': ('Slide {tile} to {square}', 'Desliza {tile} a {square}', 'Glisser {tile} en {square}', '{tile} nach {square} schieben', 'Deslize {tile} para {square}', '将{tile}移到{square}', '{tile} को {square} तक खिसकाएँ', 'حرّك {tile} إلى {square}'),
    'server_invalid_slide': ('Choose a legal slide on your turn.', 'Elige un movimiento válido en tu turno.', 'Choisissez un déplacement autorisé à votre tour.', 'Wähle einen erlaubten Zug, wenn du an der Reihe bist.', 'Escolha um movimento válido na sua vez.', '请在你的回合选择合法滑动。', 'अपनी बारी पर वैध चाल चुनें।', 'اختر حركة قانونية في دورك.'),
}
