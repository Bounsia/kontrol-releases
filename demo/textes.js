"use strict";
// Les textes de la démo : ici et pas dans locales/, l'appli n'en a pas besoin.
// Neuf langues séparées par « | » : fr en de es it ja nl pl pt.
const DEMO_LANGUES = ["fr", "en", "de", "es", "it", "ja", "nl", "pl", "pt"];
const DEMO_TEXTES = {
  // ---------- autour du téléphone ----------
  bandeau: "Démo, rien n'est réel | Demo, nothing is real | Demo, nichts ist echt | Demo, nada es real | Demo, niente è reale | デモです。すべて架空です | Demo, niets is echt | Demo, nic nie jest prawdziwe | Demo, nada é real",
  telecharger: "Télécharger | Download | Herunterladen | Descargar | Scarica | ダウンロード | Downloaden | Pobierz | Transferir",
  telecharger_long: "Télécharger Kontrol pour Windows | Download Kontrol for Windows | Kontrol für Windows herunterladen | Descargar Kontrol para Windows | Scarica Kontrol per Windows | Windows版Kontrolをダウンロード | Kontrol voor Windows downloaden | Pobierz Kontrol dla Windows | Transferir o Kontrol para Windows",
  titre: "Essaie Kontrol sans PC | Try Kontrol without a PC | Kontrol ohne PC testen | Prueba Kontrol sin PC | Prova Kontrol senza PC | PCなしでKontrolを試す | Probeer Kontrol zonder pc | Wypróbuj Kontrol bez komputera | Experimenta o Kontrol sem PC",
  cote_jeu: "Touche à tout : le PC d'en face est faux, il vit dans cette page. Recharge-la et tout repart de zéro. | Tap anything: the PC on the other side is fake and lives in this page. Reload it to start over. | Tippe alles an: Der PC gegenüber ist erfunden und steckt in dieser Seite. Neu laden setzt alles zurück. | Toca lo que quieras: el PC de enfrente es falso y vive en esta página. Recárgala para empezar de cero. | Tocca tutto: il PC dall'altra parte è finto e vive in questa pagina. Ricaricala per ripartire da zero. | 自由に触ってください。相手のPCは架空で、このページの中だけで動いています。再読み込みすると最初に戻ります。 | Tik gerust overal op: de pc aan de andere kant is nep en leeft in deze pagina. Herlaad om opnieuw te beginnen. | Klikaj, w co chcesz: komputer po drugiej stronie jest zmyślony i żyje tylko na tej stronie. Odśwież, aby zacząć od nowa. | Toca em tudo: o PC do outro lado é falso e vive nesta página. Recarrega-a para voltares ao início.",
  cote_vie: "Rien n'est gardé, rien n'est envoyé, aucune statistique. | Nothing is kept, nothing is sent, no statistics. | Nichts wird gespeichert oder gesendet, keine Statistik. | No se guarda ni se envía nada, sin estadísticas. | Niente viene salvato o inviato, nessuna statistica. | 保存も送信も統計もありません。 | Er wordt niets bewaard of verstuurd, geen statistieken. | Nic nie jest zapisywane ani wysyłane, żadnych statystyk. | Nada é guardado nem enviado, sem estatísticas.",
  chargement: "La démo se charge… | Loading the demo… | Demo wird geladen… | Cargando la demo… | Caricamento della demo… | デモを読み込み中… | Demo wordt geladen… | Wczytywanie demo… | A carregar a demo…",
  echec: "La démo n'a pas pu se charger. Recharge la page. | The demo couldn't load. Reload the page. | Die Demo konnte nicht geladen werden. Lade die Seite neu. | La demo no se ha podido cargar. Recarga la página. | Impossibile caricare la demo. Ricarica la pagina. | デモを読み込めませんでした。ページを再読み込みしてください。 | De demo kon niet laden. Herlaad de pagina. | Nie udało się wczytać demo. Odśwież stronę. | Não foi possível carregar a demo. Recarrega a página.",

  // ---------- ce que la démo dit dans le téléphone ----------
  visage: "Face ID (simulé) | Face ID (simulated) | Face ID (simuliert) | Face ID (simulado) | Face ID (simulato) | Face ID（シミュレーション） | Face ID (nagebootst) | Face ID (symulacja) | Face ID (simulado)",
  empreinte: "Empreinte (simulée) | Fingerprint (simulated) | Fingerabdruck (simuliert) | Huella (simulada) | Impronta (simulata) | 指紋認証（シミュレーション） | Vingerafdruk (nagebootst) | Odcisk palca (symulacja) | Impressão digital (simulada)",
  visage_texte: "Dans la vraie appli, ton téléphone vérifie que c'est bien toi. Ici, un appui suffit : rien n'est lu. | In the real app, your phone checks that it's really you. Here, one tap is enough: nothing is read. | In der echten App prüft dein Telefon, ob du es bist. Hier reicht ein Tippen: Nichts wird gelesen. | En la app real, tu teléfono comprueba que eres tú. Aquí basta un toque: no se lee nada. | Nell'app vera, il telefono verifica che sia tu. Qui basta un tocco: non viene letto nulla. | 本物のアプリでは、スマホが本人かどうか確認します。ここではタップするだけで、何も読み取りません。 | In de echte app controleert je telefoon of jij het bent. Hier is één tik genoeg: er wordt niets gelezen. | W prawdziwej aplikacji telefon sprawdza, czy to ty. Tutaj wystarczy dotknąć: nic nie jest odczytywane. | Na app verdadeira, o telefone confirma que és tu. Aqui basta um toque: nada é lido.",
  visage_oui: "C'est moi | It's me | Ich bin's | Soy yo | Sono io | 本人です | Ik ben het | To ja | Sou eu",
  visage_non: "Annuler | Cancel | Abbrechen | Cancelar | Annulla | キャンセル | Annuleren | Anuluj | Cancelar",
  pas_ici: "La démo ne fait pas ça. La vraie appli, si. | The demo doesn't do this. The real app does. | Die Demo kann das nicht. Die echte App schon. | La demo no hace esto. La app real, sí. | La demo non lo fa. L'app vera sì. | デモではできません。本物のアプリではできます。 | De demo doet dit niet. De echte app wel. | Demo tego nie robi. Prawdziwa aplikacja tak. | A demo não faz isto. A app verdadeira faz.",
  lien: "Démo : aucun lien ne s'ouvre d'ici. | Demo: no link opens from here. | Demo: Von hier öffnet sich kein Link. | Demo: desde aquí no se abre ningún enlace. | Demo: da qui non si apre nessun link. | デモ：ここからリンクは開きません。 | Demo: hier opent geen enkele link. | Demo: stąd nie otworzy się żaden link. | Demo: nenhum link abre a partir daqui.",
  fichier: "Démo : ton fichier n'est parti nulle part. | Demo: your file went nowhere. | Demo: Deine Datei wurde nirgendwohin gesendet. | Demo: tu archivo no ha ido a ninguna parte. | Demo: il tuo file non è andato da nessuna parte. | デモ：ファイルはどこにも送信されていません。 | Demo: je bestand is nergens naartoe gegaan. | Demo: twój plik nigdzie nie został wysłany. | Demo: o teu ficheiro não foi para lado nenhum.",
  garde: "Démo : rien n'est enregistré sur ton appareil. | Demo: nothing is saved on your device. | Demo: Auf deinem Gerät wird nichts gespeichert. | Demo: no se guarda nada en tu dispositivo. | Demo: niente viene salvato sul tuo dispositivo. | デモ：端末には何も保存されません。 | Demo: er wordt niets op je apparaat opgeslagen. | Demo: nic nie jest zapisywane na twoim urządzeniu. | Demo: nada é guardado no teu dispositivo.",
  copie: "Démo : rien n'est copié pour de vrai. | Demo: nothing is really copied. | Demo: Es wird nichts wirklich kopiert. | Demo: no se copia nada de verdad. | Demo: non viene copiato nulla davvero. | デモ：実際には何もコピーされません。 | Demo: er wordt niet echt iets gekopieerd. | Demo: nic nie jest naprawdę kopiowane. | Demo: nada é copiado de verdade.",
  ecran_pc: "Sur l'écran du faux PC : | On the fake PC's screen: | Auf dem Bildschirm des erfundenen PCs: | En la pantalla del PC falso: | Sullo schermo del PC finto: | 架空のPCの画面： | Op het scherm van de nep-pc: | Na ekranie zmyślonego komputera: | No ecrã do PC falso:",
  alerte: "Une alerte de ton PC ressemble à ça. | An alert from your PC looks like this. | So sieht eine Meldung von deinem PC aus. | Así se ve una alerta de tu PC. | Ecco come appare un avviso del tuo PC. | PCからの通知はこのように表示されます。 | Zo ziet een melding van je pc eruit. | Tak wygląda powiadomienie z twojego komputera. | Um alerta do teu PC tem este aspeto.",
  parti: "Le faux PC ne répond plus, comme un vrai. Il revient dans quelques secondes. | The fake PC stopped answering, like a real one. It will be back in a few seconds. | Der erfundene PC antwortet nicht mehr, wie ein echter. In ein paar Sekunden ist er zurück. | El PC falso ya no responde, como uno real. Vuelve en unos segundos. | Il PC finto non risponde più, come uno vero. Torna tra qualche secondo. | 架空のPCが本物のように応答しなくなりました。数秒で戻ります。 | De nep-pc antwoordt niet meer, net als een echte. Over een paar seconden is hij terug. | Zmyślony komputer przestał odpowiadać, jak prawdziwy. Wróci za kilka sekund. | O PC falso deixou de responder, como um verdadeiro. Volta dentro de segundos.",
  revenu: "Le faux PC est revenu. | The fake PC is back. | Der erfundene PC ist zurück. | El PC falso ha vuelto. | Il PC finto è tornato. | 架空のPCが戻りました。 | De nep-pc is terug. | Zmyślony komputer wrócił. | O PC falso voltou.",

  // ---------- ce que contient le faux PC ----------
  b_jeu: "Soirée jeu | Game night | Spieleabend | Noche de juego | Serata gioco | ゲームの夜 | Spelavond | Wieczór gier | Noite de jogo",
  b_stream: "Mon stream | My stream | Mein Stream | Mi directo | La mia live | 自分の配信 | Mijn stream | Mój stream | A minha live",
  b_travail: "Travail | Work | Arbeit | Trabajo | Lavoro | 仕事 | Werk | Praca | Trabalho",
  b_film: "Film | Movie | Film | Película | Film | 映画 | Film | Film | Filme",
  r_onglet: "Rouvrir l'onglet | Reopen the tab | Tab wieder öffnen | Reabrir la pestaña | Riapri la scheda | タブを開き直す | Tabblad heropenen | Otwórz kartę ponownie | Reabrir o separador",
  r_bureau: "Afficher le bureau | Show the desktop | Desktop anzeigen | Mostrar el escritorio | Mostra il desktop | デスクトップを表示 | Bureaublad tonen | Pokaż pulpit | Mostrar o ambiente de trabalho",
  casque: "Casque | Headset | Headset | Auriculares | Cuffie | ヘッドセット | Headset | Słuchawki | Auscultadores",
  enceintes: "Enceintes du salon | Living room speakers | Wohnzimmer-Lautsprecher | Altavoces del salón | Casse del salotto | リビングのスピーカー | Speakers in de woonkamer | Głośniki w salonie | Colunas da sala",
  p_soir: "Le soir | Evening | Abends | Por la noche | La sera | 夜 | 's Avonds | Wieczorem | À noite",
  p_jeu: "En jeu | In game | Im Spiel | Jugando | In gioco | ゲーム中 | In een spel | W grze | A jogar",
  micro: "Micro du bureau | Desk microphone | Tischmikrofon | Micrófono de mesa | Microfono da tavolo | デスクマイク | Bureaumicrofoon | Mikrofon biurkowy | Microfone de mesa",
  sc_debut: "Ça commence | Starting soon | Gleich geht's los | Empezamos pronto | Si comincia | まもなく開始 | Zo beginnen we | Zaraz zaczynamy | Já vai começar",
  sc_jeu: "Jeu | Game | Spiel | Juego | Gioco | ゲーム | Spel | Gra | Jogo",
  sc_parle: "Discussion | Just talking | Plaudern | Charla | Chiacchiere | 雑談 | Kletsen | Rozmowa | Conversa",
  sc_pause: "Pause | Break | Pause | Pausa | Pausa | 休憩 | Pauze | Przerwa | Pausa",
  so_micro: "Micro | Microphone | Mikrofon | Micrófono | Microfono | マイク | Microfoon | Mikrofon | Microfone",
  so_jeu: "Son du jeu | Game sound | Spielton | Sonido del juego | Audio del gioco | ゲーム音 | Spelgeluid | Dźwięk gry | Som do jogo",
  so_musique: "Musique | Music | Musik | Música | Musica | 音楽 | Muziek | Muzyka | Música",
  it_chat: "Chat à l'écran | On-screen chat | Chat im Bild | Chat en pantalla | Chat a schermo | 画面上のチャット | Chat in beeld | Czat na ekranie | Chat no ecrã",
  it_logo: "Logo | Logo | Logo | Logo | Logo | ロゴ | Logo | Logo | Logótipo",
  sb_klaxon: "Klaxon | Horn | Hupe | Bocina | Clacson | クラクション | Toeter | Klakson | Buzina",
  sb_bravo: "Bravo | Applause | Applaus | Aplausos | Applausi | 拍手 | Applaus | Brawa | Aplausos",
  sb_rire: "Rires | Laughs | Lachen | Risas | Risate | 笑い声 | Gelach | Śmiech | Risos",
  sb_tambour: "Tambour | Drum roll | Trommelwirbel | Redoble | Rullo di tamburi | ドラムロール | Tromgeroffel | Werble | Rufar de tambores",
  m_live: "Avant le live | Before the stream | Vor dem Stream | Antes del directo | Prima della live | 配信の前に | Voor de stream | Przed streamem | Antes da live",
  m_nuit: "Bonne nuit | Good night | Gute Nacht | Buenas noches | Buonanotte | おやすみ | Welterusten | Dobranoc | Boa noite",
  a_ocean: "Océan | Ocean | Ozean | Océano | Oceano | 海 | Oceaan | Ocean | Oceano",
  a_braise: "Braise | Embers | Glut | Brasas | Brace | 残り火 | Gloed | Żar | Brasas",
  a_calme: "Nuit calme | Quiet night | Ruhige Nacht | Noche tranquila | Notte calma | 静かな夜 | Rustige nacht | Spokojna noc | Noite calma",
  clavier: "Clavier | Keyboard | Tastatur | Teclado | Tastiera | キーボード | Toetsenbord | Klawiatura | Teclado",
  tour: "Tour du PC | PC tower | PC-Gehäuse | Torre del PC | Case del PC | PC本体 | Pc-kast | Obudowa komputera | Torre do PC",
  carte: "Carte graphique | Graphics card | Grafikkarte | Tarjeta gráfica | Scheda grafica | グラフィックカード | Grafische kaart | Karta graficzna | Placa gráfica",
  processeur: "Processeur | Processor | Prozessor | Procesador | Processore | プロセッサー | Processor | Procesor | Processador",
  n_pain: "Acheter du pain | Buy bread | Brot kaufen | Comprar pan | Comprare il pane | パンを買う | Brood kopen | Kupić chleb | Comprar pão",
  n_live: "Avant le live | Before the stream | Vor dem Stream | Antes del directo | Prima della live | 配信の前に | Voor de stream | Przed streamem | Antes da live",
  n_eau: "Un verre d'eau | A glass of water | Ein Glas Wasser | Un vaso de agua | Un bicchiere d'acqua | 水を一杯 | Een glas water | Szklanka wody | Um copo de água",
  n_titre: "Changer le titre | Change the title | Titel ändern | Cambiar el título | Cambiare il titolo | タイトルを変える | Titel aanpassen | Zmienić tytuł | Mudar o título",
  n_idee: "Idée : un tournoi avec les amis | Idea: a tournament with friends | Idee: ein Turnier mit Freunden | Idea: un torneo con amigos | Idea: un torneo con gli amici | アイデア：友達と大会 | Idee: een toernooi met vrienden | Pomysł: turniej ze znajomymi | Ideia: um torneio com amigos",
  t_pizza: "Pizza au four | Pizza in the oven | Pizza im Ofen | Pizza en el horno | Pizza in forno | オーブンのピザ | Pizza in de oven | Pizza w piekarniku | Pizza no forno",
  tx_nom: "Horaires | Schedule | Zeiten | Horarios | Orari | スケジュール | Tijden | Godziny | Horários",
  tx_texte: "Je suis en live le mardi et le samedi à 21 h. | I stream on Tuesdays and Saturdays at 9 pm. | Ich streame dienstags und samstags um 21 Uhr. | Hago directo los martes y sábados a las 21 h. | Sono in live il martedì e il sabato alle 21. | 火曜と土曜の21時に配信しています。 | Ik stream op dinsdag en zaterdag om 21 uur. | Streamuję we wtorki i soboty o 21. | Faço live às terças e sábados às 21 h.",
  tx_merci: "Merci d'être là ! | Thanks for being here! | Danke, dass du da bist! | ¡Gracias por estar aquí! | Grazie di essere qui! | 来てくれてありがとう！ | Bedankt dat je er bent! | Dzięki, że jesteś! | Obrigado por estares aqui!",
  d_images: "Images | Pictures | Bilder | Imágenes | Immagini | ピクチャ | Afbeeldingen | Obrazy | Imagens",
  d_documents: "Documents | Documents | Dokumente | Documentos | Documenti | ドキュメント | Documenten | Dokumenty | Documentos",
  d_telechargements: "Téléchargements | Downloads | Downloads | Descargas | Download | ダウンロード | Downloads | Pobrane | Transferências",
  d_videos: "Vidéos | Videos | Videos | Vídeos | Video | ビデオ | Video's | Wideo | Vídeos",
  titre_live: "Soirée tranquille, venez discuter | Chill evening, come and talk | Ruhiger Abend, kommt plaudern | Noche tranquila, ven a charlar | Serata tranquilla, venite a chiacchierare | まったり夜、話しに来てね | Rustige avond, kom kletsen | Spokojny wieczór, wpadnij pogadać | Noite calma, venham conversar",
  c_salut: "Salut tout le monde ! | Hi everyone! | Hallo zusammen! | ¡Hola a todos! | Ciao a tutti! | みんな、こんばんは！ | Hallo allemaal! | Cześć wszystkim! | Olá a todos!",
  c_requin: "Le requin en haut est trop bien | That shark up there is great | Der Hai da oben ist super | El tiburón de arriba mola mucho | Lo squalo in alto è fantastico | 上のサメ、いいね | Die haai bovenin is geweldig | Ten rekin na górze jest świetny | O tubarão lá em cima é o máximo",
  c_boss: "Attention, derrière toi ! | Look out, behind you! | Pass auf, hinter dir! | ¡Cuidado, detrás de ti! | Attento, dietro di te! | 後ろ、気をつけて！ | Pas op, achter je! | Uważaj, za tobą! | Cuidado, atrás de ti!",
  c_musique: "C'est quoi cette musique ? | What's this song? | Welches Lied ist das? | ¿Qué canción es esta? | Che canzone è? | この曲は何？ | Welk nummer is dit? | Co to za piosenka? | Que música é esta?",
  c_gg: "Bien joué ! | Well played! | Gut gespielt! | ¡Bien jugado! | Ben giocato! | ナイス！ | Goed gespeeld! | Dobra robota! | Bem jogado!",
  c_retard: "Je viens d'arriver, j'ai raté quoi ? | Just got here, what did I miss? | Bin gerade da, was habe ich verpasst? | Acabo de llegar, ¿qué me he perdido? | Appena arrivato, cosa mi sono perso? | 今来たよ、何があった？ | Net binnen, wat heb ik gemist? | Dopiero wszedłem, co mnie ominęło? | Acabei de chegar, o que perdi?",
  al_disque: "Un disque se remplit | A drive is filling up | Ein Laufwerk wird voll | Un disco se está llenando | Un disco si sta riempiendo | ドライブの空きが減っています | Een schijf raakt vol | Dysk się zapełnia | Um disco está a encher",
  al_disque_texte: "Il reste 38 Go sur D: | 38 GB left on D: | Noch 38 GB auf D: | Quedan 38 GB en D: | Restano 38 GB su D: | D: の残り 38 GB | Nog 38 GB over op D: | Zostało 38 GB na D: | Restam 38 GB em D:",
  al_fini: "Un programme a fini | A program has finished | Ein Programm ist fertig | Un programa ha terminado | Un programma ha finito | プログラムが完了しました | Een programma is klaar | Program skończył pracę | Um programa terminou",
  al_essai: "Alerte d'essai | Test alert | Testmeldung | Alerta de prueba | Avviso di prova | テスト通知 | Testmelding | Powiadomienie testowe | Alerta de teste",
  l_nuit: "Nuit lente | Slow night | Langsame Nacht | Noche lenta | Notte lenta | ゆっくりな夜 | Trage nacht | Powolna noc | Noite lenta",
  l_route: "Pour la route | For the road | Für unterwegs | Para el camino | Per la strada | ドライブ用 | Voor onderweg | Na drogę | Para a estrada",
};

/** Le texte `cle` dans la langue `langue` (anglais sinon). */
function demoTexte(cle, langue) {
  const tous = DEMO_TEXTES[cle]?.split(" | ");
  if (!tous) return cle;
  const i = DEMO_LANGUES.indexOf(langue);
  const texte = tous[i < 0 ? 1 : i].trim();
  // Comme l'appli : jamais de retour à la ligne avant une ponctuation double.
  return i === 0 ? texte.replace(/« /g, "«\u00a0").replace(/ (»|[:;!?](?=\s|$))/g, "\u00a0$1") : texte;
}
