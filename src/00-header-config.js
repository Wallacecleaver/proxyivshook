// ==UserScript==
// @name         Twitch Guard
// @namespace    twitch-guard
// @version      1.16.2
// @author       razeNFR
// @description  Twitch Guard : bloque les pubs Twitch (Adblock Swap+/Swap/VOD & Proxys), débloque les VOD sub-only, récupère l'audio DMCA, retour arrière live (DVR), émotes BTTV/7TV/FFZ et dashboard de statistiques
// @match        https://www.twitch.tv/*
// @noframes
// @run-at       document-start
// @grant        none
// @require      https://cdn.jsdelivr.net/npm/hls.js@1.5.17/dist/hls.min.js
// @updateURL    https://raw.githubusercontent.com/razeNFR/twitch-guard/main/twitch-guard.user.js
// @downloadURL  https://raw.githubusercontent.com/razeNFR/twitch-guard/main/twitch-guard.user.js
// ==/UserScript==

// ==Changelog==
// 1.16.2
// - Nouveau panneau Tchat VOD natif pour le retour arrière DVR (façon XtraPlus) : remplace l'injection IRC qui était ignorée par le dédoublonnage React de Twitch par un panneau Tchat VOD superposé alimenté directement par VideoCommentsByOffsetOrCursor (+ pont IRC local sur les ~10 dernières secondes), avec émotes Twitch + BTTV/7TV/FFZ, badges, couleurs lisibles pour les pseudos sombres, Split Chat, pause au scroll, verrouillage de l'envoi de messages pendant la lecture VOD (avec bouton DIRECT) et retour instantané au tchat live intact au clic sur DIRECT || New native VOD Chat overlay panel for DVR rewind (XtraPlus-style): replaces IRC socket injection (which Twitch's React msg-id deduplication dropped) with a dedicated VOD chat overlay fed directly by VideoCommentsByOffsetOrCursor (+ local IRC bridge for the latest ~10s), featuring Twitch + BTTV/7TV/FFZ emotes, badges, readable colors for dark usernames, Split Chat, scroll pause, disabled live message sending during VOD replay (with quick LIVE button), and instant restore of untouched live chat on LIVE
// - Correctifs Adblock Swap+ / Swap normal sous Firefox : démarrage rapide du lecteur de secours rétabli (startFragPrefetch & prefetch 1 conservés tout en gardant le verrouillage audio 1.00x sans grésillement sous Firefox) et conservation du blocage de pub sans fuite lors d'un basculement Swap+ → Swap normal (tout en débloquant instantanément le 1440p/4K HEVC) || Adblock Swap+ / Classic Swap fixes on Firefox: restored fast backup player startup (keeping startFragPrefetch & prefetch 1 alongside the Firefox 1.00x anti-crackling audio lock) and preserved leak-free ad blocking when switching from Swap+ to Classic Swap (while still unlocking 1440p/4K HEVC immediately)
// 1.16.1
// - Correctif du tchat qui disparaissait lors d'un retour arrière DVR (-30 s) : ne masque plus les messages existants avant d'avoir des commentaires de contexte prêts à injecter, bascule automatiquement sur l'historique IRC live si les commentaires VOD ne sont pas encore indexés et ajoute un filet de sécurité qui restaure les lignes masquées si le tchat devient vide || Fixed chat disappearing when rewinding with DVR (-30s): never hides existing chat messages before verified replay context is ready, falls back to local live IRC history when VOD comments aren't indexed yet, and adds an automatic visibility guard restoring hidden rows if chat ever goes blank
// - Correctif du retour arrière DVR en fin de live : remonte correctement le lecteur DVR même si Twitch démonte la vidéo live ou ses contrôles pour afficher l'écran hors ligne des streams précédents, masque cet écran (CSS + sonde 3 points & détection dégradés/recommandations) et affiche une barre de contrôles autonome si besoin || Fixed DVR rewind at stream end: properly remounts the DVR overlay even when Twitch unmounts the live video or native controls to show the offline previous-streams screen, hides the end-of-stream recommendations overlay (CSS + 3-point probe & gradient/card detection), and mounts standalone playback controls if needed
// - Correctif des grésillements/craquements audio sous Firefox en Adblock (Swap normal) avec la normalisation audio : verrouille hls.js à 1.00x (maxLiveSyncPlaybackRate: 1, lowLatencyMode: false, prefetch coupé sous Firefox) et lisse les variations de gain Web Audio via setTargetAtTime || Fixed Firefox audio crackling in Classic Swap with audio normalization enabled: locks hls.js playbackRate to 1.00x (disables lowLatencyMode & prefetch promotion on Firefox) and smooths Web Audio gain transitions via setTargetAtTime
// - Mode par défaut rétabli sur « Adblock (Swap+) » || Restored "Adblock (Swap+)" as the default mode
// 1.16.0
// - Retour d'« Adblock (Swap) » comme mode par défaut et déblocage instantané du 1440p / 4K HEVC lors du passage de Swap+ vers Swap normal sans recharger la page (purge automatique du cache master H.264 dans le Worker dès le changement de mode) || Restored "Adblock (Swap)" as the default mode and fixed instant 1440p / 4K HEVC unlock when switching from Swap+ to Classic Swap without reloading the page (automatically purges the Swap+ H.264 cached master inside the Worker on mode switch)
// - Architecture modulaire & nettoyage complet (zéro régression) : découpage du dépôt en 11 modules src/ compilés par build.js, suppression de 15 fonctions mortes, déduplication stricte des règles CSS masquées, unification du hook history.pushState/replaceState et du lecteur twilight.user || Modular architecture & full code cleanup (zero regression): split repository into 11 src/ modules built via build.js, removed 15 dead functions, deduplicated strictly shadowed CSS rules, and unified history.pushState/replaceState and twilight.user readers
// - Optimisations CPU / RAM en live et en arrière-plan : fusion des deux MutationObserver plein-document en un seul observateur global filtré hors tchat, et mise en veille automatique des timers purement visuels lorsque l'onglet est masqué (tout en gardant actifs les stats, la qualité arrière-plan et les bloqueurs de pub) || Live & background CPU/RAM optimizations: merged the two full-document MutationObservers into a single chat-filtered global observer and paused purely visual UI timers while the tab is hidden (while keeping stats, background quality, and adblockers fully active)
// 1.15.5
// - Nouvelle option « Exclure les lives de « Reprendre la lecture » » (Lecteur & Son, désactivée par défaut, inspirée de TvVodHistorySync dans XtraPlus) : bloque en amont le suivi UpdateUserViewedVideo pendant un live, filtre immédiatement les archives de lives en cours ou regardés dans « Reprendre la lecture » et remet leur position à 0 côté serveur Twitch à la sortie du stream (nettoyant aussi XtraPlus et l'app mobile), sans jamais toucher aux vraies VOD ouvertes manuellement sur /videos/ || New "Exclude lives from 'Continue Watching'" option (Player & Audio, off by default, inspired by TvVodHistorySync in XtraPlus): blocks UpdateUserViewedVideo tracking while watching live streams, immediately filters ongoing or watched live archives from Continue Watching, and resets their position to 0 on Twitch's servers when leaving a live (keeping web, XtraPlus, and mobile clean) without ever affecting real VODs opened manually on /videos/
// 1.15.4
// - Correctif des rollbacks (-2s / -4s / -6s) en boucle pendant les pubs avec Swap+ : impose une monotonie PDT stricte lors des jointures ombre → ombre (y compris en cas d'ancrage URI sur un segment plus ancien), relève le seuil de ré-ancrage d'horloge de 4 s à 15 s, conserve l'historique PDT entre deux ombres et ajoute un garde-fou anti-boucle (cooldown 25 s par source HD coupée + stabilisation automatique si 3 ombres HD tombent coup sur coup en midroll) || Fixed repeated -2s/-4s/-6s rollbacks during ad breaks in Swap+: enforces strict PDT monotonicity on shadow-to-shadow splices (even when URI-anchoring on an older segment), raises the clock-reset re-anchor threshold from 4s to 15s, preserves PDT history across shadow switches, and adds an anti-thrashing guard (25s per-source HD cooldown + automatic stabilization if 3 HD shadows get midroll-hit in a row)
// 1.15.3
// - Correctifs audio et freeze en entrée de pub pour Adblock (Swap normal) : empêche le lecteur de secours caché ou muet de couper le gain global de la normalisation audio partagée, supprime le saut currentTime après affichage (fini le freeze IDR et le bégaiement audio) et stabilise le tampon basse latence d'hls.js (prefetch 1, réserve 1.8x) || Fixed audio glitches and ad-entry freezes in Adblock (Classic Swap): prevents hidden/muted background players from zeroing the shared audio normalizer gain, removes post-display currentTime seeks (eliminating IDR freezes and audio stutter), and smooths hls.js low-latency buffering (prefetch 1, 1.8x sync reserve)
// - Alignement d'Adblock (Swap normal) sur XtraPlus : flux principal promu en « popout » (moins de pubs tout en gardant la 2K/4K HEVC, avec repli auto sur « site » si refusé), requêtes de secours migrées sur usher v2 avec le Client-ID Android d'XtraPlus, ajout de « picture-by-picture » et « frontpage » dans les candidats et filtrage des variantes verticales/AV1 || Aligned Adblock (Classic Swap) with XtraPlus: promotes the primary stream to "popout" (fewer ads while preserving native 2K/4K HEVC, with automatic fallback to "site" if rejected), migrates backup requests to usher v2 with XtraPlus's Android Client-ID, adds "picture-by-picture" and "frontpage" candidates, and filters portrait/AV1 variants
// 1.15.2
// - Sondage parallèle des ombres 1080p60 dans Swap+ (~500 ms au lieu de 3 s) : lance simultanément 5 sources 1080p (web/frontpage, web/popout, android/frontpage, android/popout avec le Client-ID Android d'XtraPlus, web/embed) sur usher v2 (/api/v2/channel/hls/) avant tout repli en 480p/360p, avec diagnostic précis dans les logs si une source HD est rejetée || Parallel 1080p60 shadow probing in Swap+ (~500ms instead of 3s): races 5 full-HD sources simultaneously (web/frontpage, web/popout, android/frontpage, android/popout with XtraPlus's Android Client-ID, web/embed) on usher v2 (/api/v2/channel/hls/) before ever falling back to 480p/360p, plus detailed diagnostic logging whenever HD sources are rejected
// 1.15.1
// - Correctif Swap+ 1080p60 : empêche le démarrage rapide ABR en 720p du lecteur Twitch (Amazon IVS) de rabaisser la qualité de l'ombre, sélectionne toujours la meilleure variante H.264 disponible (1080p60) et remonte automatiquement toute ombre < 1080p vers 1080p60 (frontpage → embed → popout) || Swap+ 1080p60 fix: prevents Twitch's Amazon IVS 720p ABR fast-start from downgrading the shadow stream, always prefers the highest available H.264 shadow quality (1080p60), and automatically upgrades any shadow below 1080p back to 1080p60 (frontpage → embed → popout)
// 1.15
// - Miniatures au survol de la timeline DVR (inspirées de TvSeekPreview dans XtraPlus) : suit fluidement le curseur avec le temps et l'heure locale encadrés sous la miniature (storyboards Twitch + aperçu vidéo basse résolution pour les lives en cours et la mémoire RAM, libéré automatiquement après 8 s) || Cursor-following hover preview thumbnails on the DVR timeline (inspired by XtraPlus's TvSeekPreview): tracks the mouse smoothly with a framed timestamp & local clock under the thumbnail (Twitch storyboards + low-res live/RAM video preview fallback, auto-released after 8s)
// - Mode par défaut basculé sur « Adblock (Swap+) » et refonte de l'onglet Adblock en 3 choix exclusifs clairs avec descriptions détaillées : Adblock (Swap), Adblock (Swap+) et Adblock (VOD) || Switched default mode to "Adblock (Swap+)" and redesigned the Adblock tab into 3 clear exclusive radio choices with concise descriptions: Adblock (Swap), Adblock (Swap+), and Adblock (VOD)
// - Badge de blocage de pub rendu beaucoup plus compact sur une seule ligne (ex. « Pub 3/8 · 1080p · 24s ») avec le détail complet (midroll/preroll, moteur actif) affiché en infobulle au survol || Redesigned the ad-blocking overlay badge into a much narrower single-line pill (e.g. "Ad 3/8 · 1080p · 24s") with full engine details shown in a hover tooltip
// - Déblocage des VOD réservées aux abonnés (Sub-only) sur les pages /videos/... (option activable dans Lecteur & Son) : intercepte les réponses 403 d'usher v1/v2 dans le Worker HLS, reconstruit en parallèle une master playlist complète (chunked jusqu'à 160p/audio_only, H.264/HEVC/AV1, archives & temps forts) via seekPreviewsURL / animatedPreviewURL sur CloudFront, masque le bandeau verrouillé des miniatures et améliore aussi le repli du retour arrière DVR || Subscriber-only VOD bypass on /videos/... pages (toggleable in Player & Audio): intercepts usher v1/v2 HTTP 403 responses inside the HLS Worker, builds a full multi-quality master playlist in parallel (chunked down to 160p/audio_only, H.264/HEVC/AV1, archives & highlights) via seekPreviewsURL / animatedPreviewURL on CloudFront, hides locked thumbnail overlays, and enhances live DVR fallback
// - Récupération des musiques coupées dans les VOD (DMCA), portée depuis TvVodAudioRecovery (XtraPlus) pour les pages VOD natives (/videos/...), le retour arrière DVR et le Bloqueur de pub (Experimental) : sonde 3 points par plage muette (N-unmuted en priorité puis N, vote majoritaire >= 2/3), bascule automatiquement sur -muted sans coupure en cas de 403/404/410 et ignore strictement les flux live || DMCA-muted VOD audio recovery ported from XtraPlus's TvVodAudioRecovery across native VOD pages (/videos/...), live DVR rewind, and Experimental VOD Adblock: probes 3 points per muted range (N-unmuted prioritized over plain N, >= 2/3 majority), transparently falls back to -muted on 403/404/410 without stalling, and strictly ignores live streams
// - Repères visuels vert (audio récupéré) et rouge (audio resté muet) affichés directement sur la barre de progression des VOD Twitch et du lecteur DVR, accompagnés d'un indicateur compact dans la barre de contrôles || Green (recovered audio) and red (still muted) range markers rendered directly on both Twitch's native VOD seekbar and the custom DVR timeline, with a compact status indicator in the player bar
// - Correctif d'affichage dans l'onglet Flux & Pubs : les deux lignes d'état de Swap+ passent désormais proprement à la ligne au lieu d'être coupées sur le bord droit || Fixed Flux & Ads layout: Swap+ status summary lines now wrap cleanly instead of clipping on the right edge
// 1.14
// - Nouvelle option « Swap+ (Ombre continue) » dans l'onglet Adblock (inspirée de TvShadowAdblock dans XtraPlus, compatible Firefox & Chromium) : maintient en arrière-plan une session ombre anonyme (frontpage → embed → thunderdome → autoplay → picture-by-picture) et reconstruit un flux HLS unique continu directement dans Amazon IVS (sans second lecteur vidéo, H.264 1080p max, passthrough pur hors pub) || New "Swap+ (Shadow stream)" option in the Adblock tab (inspired by XtraPlus's TvShadowAdblock, Firefox & Chromium compatible): keeps a lightweight anonymous shadow session warm in the background (frontpage → embed → thunderdome → autoplay → picture-by-picture) and splices a single continuous HLS playlist directly inside Amazon IVS (no dual video player, H.264 1080p max, zero-overhead passthrough outside ads)
// - Session principale en mode « embed » avec repli automatique transparent sur « site » (en cas de jeton forbidden ou HTTP 403) pour réduire drastiquement les pubs dès le départ, filtrage H.264 (avc1) et suppression des variantes verticales (portrait) || Primary stream requested via "embed" with transparent automatic fallback to "site" (on forbidden tokens or HTTP 403) to cut ad frequency upstream, plus H.264 (avc1) alignment and vertical/portrait variant filtering
// - Fenêtre de continuité monotone (14→24 segments) avec alignement prioritaire par URI d'origine (/v1/segment/) permettant des jointures fluides sans #EXT-X-DISCONTINUITY lorsque possible, recalcul strict de #EXT-X-MEDIA-SEQUENCE et #EXT-X-DISCONTINUITY-SEQUENCE, vérification de compatibilité codec/conteneur et bascule automatique de secours vers le Swap classique si l'ombre est indisponible || Monotonic continuity window (14→24 segments) with origin-URI (/v1/segment/) alignment enabling seamless splices without #EXT-X-DISCONTINUITY when possible, strict #EXT-X-MEDIA-SEQUENCE and #EXT-X-DISCONTINUITY-SEQUENCE tracking, codec/container compatibility checks, and automatic fallback to Classic Swap if the shadow stream is unavailable
// 1.13
// - Moteur Adblock VAFT basse latence et transitions ultra-fluides (inspiré de XtraATV, compatible Firefox & Chromium) : prise en charge native des segments #EXT-X-TWITCH-PREFETCH dans le lecteur de secours (hls.js) avec rattrapage live imperceptible (jusqu'à 1.03x) et repli automatique en cas de 404 CDN, alignant sa latence (~2–3 s) sur le vrai direct Twitch (Amazon IVS) afin d'éliminer le décalage en entrée comme en sortie de pub || Low-latency VAFT Adblock engine and seamless transitions (inspired by XtraATV, Firefox & Chromium compatible): added native #EXT-X-TWITCH-PREFETCH segment promotion in the backup player (hls.js) with imperceptible live-edge catch-up (up to 1.03x) and automatic CDN 404 step-down, aligning its latency (~2–3s) with Twitch's native live stream (Amazon IVS) to eliminate entry and exit time jumps
// - Sortie de pub par « drain accéléré » sans saut brutal de currentTime : accélère en douceur le lecteur principal caché/muet (jusqu'à 2x tout en préservant la réserve tampon d'IVS) pour traverser naturellement la frontière pub → direct, puis synchronise silencieusement son horloge PDT sur le lecteur de secours (qui reste à 1.0x constant, sans ralenti audio) avant la bascule instantanée — supprimant les freezes, reculs sur image clé (IDR) et pauses Buffering sous Firefox et Chromium || Accelerated-drain ad exit without harsh currentTime seeks: smoothly speeds up the hidden/muted main player (up to 2x while preserving IVS buffer headroom) to cross the ad → live boundary naturally, then silently phase-locks its PDT clock to the backup player (kept at steady 1.0x with no audio slowdown) before cutting over — eliminating freezes, IDR backward snaps, and Buffering pauses on Firefox and Chromium
// - Entrée en pub sans aucune fuite d'image : préchauffage silencieux du lecteur de secours dès l'annonce #EXT-X-DATERANGE (~2 s avant la pub), calcul de la frontière exacte par horodatage PDT (sans inclure les segments de pub préchargés par IVS), pré-alignement strict en coulisse et sondage en parallèle des lecteurs de secours anonymes (embed, popout, thunderdome, site) || Zero-leak ad entry: silent background pre-warming of the backup player as soon as the #EXT-X-DATERANGE ad announcement arrives (~2s ahead), exact PDT ad-boundary calculation (excluding IVS-preloaded ad segments), strict hidden pre-alignment, and parallel probing of anonymous backup player types (embed, popout, thunderdome, site)
// 1.12.7
// - Correctif de l'affichage des étagères sur la page d'accueil avec le masquage de catégories actif : conserve la taille normale des miniatures de streams (fini les streams géants à 50 % / 100 % ou écrasés en colonne) || Fixed homepage shelf layout when category hiding is active: keeps stream thumbnails at their normal grid size (no more giant 50% / 100% streams or squished columns)
// - Correctif d'alignement dans la barre latérale lorsque « Pour vous » est masqué : l'icône de tri de « Chaînes suivies » ne chevauche plus le bouton pour replier la barre latérale || Fixed sidebar header alignment when "For You" is hidden: the "Followed Channels" sort icon no longer overlaps the sidebar collapse button
// 1.12.6
// - Nouvelle option « Masquer des catégories & leurs streams » (Auto & Épur.) avec recherche auto-complétée : cache les catégories choisies ainsi que tous les streamers qui les diffusent sur tout Twitch (barre latérale, accueil, parcourir, recherche) || New "Hide categories & their streams" option (Auto & Clean UI) with autocomplete search: hides selected categories and all streamers broadcasting them across Twitch (sidebar, home, browse, search)
// - Nouveau mode « Garder si molette » sur la « Pause du défilement au focus » (Tchat & Filtres) : maintient le tchat en pause même lorsque le curseur sort du tchat après avoir remonté la discussion à la molette || New "Keep on wheel" mode on "Pause scroll on focus" (Chat & Filters): keeps chat paused even after the cursor leaves the chat window once scrolled up with the mouse wheel
// - Nouvelles options de barre latérale & d'accueil (Auto & Épur.) : ajout de « Cacher la section « Pour vous » » (Stories), « Cacher « Jouer sur Luna » » à gauche, et « Toujours « Afficher plus » sur l'accueil » pour déplier automatiquement les chaînes live recommandées || New sidebar & homepage options (Auto & Clean UI): added "Hide 'For You' section" (Stories), "Hide 'Play on Luna'" on the left, and "Always 'Show more' on homepage" to automatically expand recommended live channels
// 1.12.5
// - Correctif de la double barre de progression pour les abonnés à la chaîne et les membres Turbo : masque automatiquement le retour arrière natif de Twitch (barre + temps écoulé) quand celui du script est actif, pour ne garder qu'une seule barre || Fixed the double progress bar for channel subscribers and Turbo members: automatically hides Twitch's native rewind (bar + elapsed time) when the script's rewind is active, so only one bar remains
// 1.12.4
// - Masquage instantané du HUD en mode « Bloqueur de pub (Experimental) » dès que la souris quitte le lecteur (0 ms de délai), exactement comme sur le lecteur classique de Twitch || Instant HUD auto-hide in "Ad blocker (Experimental)" mode as soon as the mouse leaves the player (0 ms delay), matching Twitch's native player
// 1.12.3
// - Correctif du freeze de la page d'accueil Twitch et des pages hors chaîne (Parcourir, Recherche, etc.) : suppression du parcours synchrone de #root (jusqu'à 300 000 nœuds React Fiber) et des relances Adblock sur le carrousel d'accueil, respect de la politique d'autoplay muet du navigateur sur le carrousel et les cartes d'aperçu (éliminant les boucles NotAllowedError), et désactivation des scans DOM complets de <main> et recalculs de layout hors page de chaîne ou de VOD || Fixed Twitch homepage and non-channel page freezes (Browse, Search, etc.): eliminated synchronous #root React Fiber walks (up to 300,000 nodes) and Adblock reloads on the frontpage carousel, preserved browser muted-autoplay policy on the homepage carousel and preview cards (preventing NotAllowedError retry loops), and skipped full <main> DOM scans and layout reflows outside channel and VOD pages
// 1.12.2
// - Tchat VOD synchronisé même plusieurs heures en arrière (en mode « Bloqueur de pub (Experimental) » comme en retour arrière DVR ⏪ classique) : récupération et relecture en temps réel de l'historique officiel des commentaires de la VOD via GraphQL (VideoCommentsByOffsetOrCursor) couplée à une mémoire locale des messages récents du direct, masquage propre des messages hors contexte lors des sauts temporels, horodatages exacts d'époque et prise en charge intégrale des émotes BTTV/7TV/FFZ, couleurs lisibles, badges et lignes alternées (Split Chat) || Synchronized historical VOD chat even hours back (in both "Ad blocker (Experimental)" mode and classic ⏪ DVR rewind): fetches and streams official VOD comments in real time via GraphQL (VideoCommentsByOffsetOrCursor) paired with a local live IRC buffer for recent messages, cleanly hides out-of-context chat on timeline jumps, preserves original message timestamps, and maintains full support for BTTV/7TV/FFZ emotes, readable username colors, badges, and Split Chat
// - Correctif des statistiques en mode « Bloqueur de pub (Experimental) » : suppression du double comptage de la bande passante (~2x) en lecture VOD, restauration de l'affichage du débit en direct (Mo/s, Ko/s) dans le menu latéral et la Vue d'ensemble, et comptabilisation précise des coupures pub évitées, du nombre de pubs, du temps sauvé, de la part de pub et des médailles via les notifications temps réel Hermes / PubSub (« VOD sans pub ») malgré la coupure du lecteur direct (0 Ko/s) || Fixed statistics in "Ad blocker (Experimental)" mode: eliminated ~2x bandwidth double-counting during VOD playback, restored live throughput (MB/s, KB/s) display in both the side menu and Overview tab, and added accurate tracking of avoided ad breaks, ad count, time saved, ad share, and streamer medals via real-time Hermes / PubSub commercial events ("Ad-free VOD") while the background live player is paused (0 KB/s)
// - Correctif du clignotement vert / gris dans l'onglet « Streamers » du Dashboard : synchronisation directe de la lecture active entre onglets via BroadcastChannel et élargissement de la fenêtre d'activité pour que le streamer regardé reste vert en continu (avec secondes et Mo mis à jour en temps réel) sans coupure entre deux sauvegardes localStorage ni lors des retours arrière DVR, tout en repassant immédiatement en gris à l'arrêt || Fixed green / gray intermittent flickering in the Dashboard's "Streamers" tab: added real-time cross-tab playback heartbeats via BroadcastChannel and widened the live activity window so the watched streamer stays solid green (with live seconds and MB updates) across localStorage save intervals and DVR rewinds while turning gray immediately when playback stops
// 1.12.1
// - Synchronisation ultra-précise du tchat et des raids en mode « Bloqueur de pub (Experimental) » : ancrage direct de l'horloge VOD sur l'arrivée réelle des segments HLS (index-dvr.m3u8) au lieu de l'heure théorique de début de stream (éliminant tout décalage initial ainsi que la dérive progressive liée aux pertes d'images OBS sur les longs lives), compensation automatique de la latence ~2,2 s des viewers en direct sur les horodatages IRC (tmi-sent-ts) et protection contre les décalages d'horloge PC ou l'historique IRC || Ultra-accurate chat and raid synchronization in "Ad blocker (Experimental)" mode: anchors the VOD clock directly to live HLS segment arrivals (index-dvr.m3u8) instead of theoretical stream start time (eliminating startup offset and cumulative OBS frame-drop drift on multi-hour streams), automatically compensates for live viewers' ~2.2s latency on IRC timestamps (tmi-sent-ts), and hardens against PC clock skew and IRC history replay
// 1.12
// - Nouvelle option « Bloqueur de pub (Experimental) » dans l'onglet Adblock : lit automatiquement la VOD sans pub du stream au plus près du direct (~30 s) sans jamais sauter sur le flux publicitaire, synchronise le tchat à la seconde près ainsi que les raids sortants, conserve 100 % des Points de chaîne, coffres bonus, séries de visionnage et Drops Twitch, masque le direct dès l'ouverture de la chaîne et bascule automatiquement sur le VAFT classique s'il n'y a pas de VOD ou en tout début de live || New "Ad blocker (Experimental)" option in the Adblock tab: automatically plays the stream's ad-free VOD as close to live as possible (~30s) without ever jumping to the ad-bearing live feed, synchronizes chat messages to the exact second as well as outgoing raids, preserves 100% of Channel Points, bonus chests, watch streaks, and Twitch Drops, hides the live feed from channel open, and automatically falls back to classic VAFT if no VOD exists or right as a stream starts
// - Nouvelle option « Afficher « Synchro tchat VOD » » (caché par défaut) : permet d'afficher ou de masquer à la demande l'indicateur du décalage exact du tchat en bas de la discussion tout en gardant la synchronisation active || New "Show 'VOD chat sync' badge" option (hidden by default): lets you toggle the exact chat delay indicator at the bottom of chat on demand while keeping chat synchronization active
// 1.11.12
// - Suppression des freezes et relances inutiles du lecteur en cours de stream (mode Adblock) : ne confond plus un rechargement temporaire de tampon d'Amazon IVS (notamment sous Firefox où le lecteur met la balise <video> en pause tout en restant à l'état Playing) avec un blocage, reprend la lecture en douceur via video.play() dès que le tampon est regarni sans détruire le lecteur par setSrc, et ignore les sous-frames (iframes) internes de Twitch || Eliminated mid-stream freezes and unnecessary player reloads (Adblock mode): no longer mistakes temporary Amazon IVS rebuffering (especially on Firefox where IVS pauses <video> while staying in Playing state) for a frozen pause, smoothly resumes via video.play() once buffered without destroying the player via setSrc, and ignores Twitch internal sub-frames (iframes)
// 1.11.11
// - Correctif des lignes alternées (Split Chat) : garantit désormais strictement 1 ligne colorée sur 2 sur les messages visibles même en présence de messages masqués (anti-spam, liste noire, bots, mode lent) ou de confirmation d'un message envoyé, sans aucun clignotement lors du défilement || Fixed alternating chat lines (Split Chat): now strictly enforces 1-out-of-2 coloring across visible messages even with hidden rows (anti-spam, blacklist, bots, slow mode) or self-message confirmation, with zero flicker on scroll eviction
// - Correctif du suivi de discussion : suppression des messages en double lors de l'envoi d'une réponse, isolation des branches de conversation pour ne plus mélanger les échanges eus avec d'autres membres, et retrait de l'infobulle native redondante au survol de « Répond à @… » || Fixed reply thread tracking: eliminated duplicate entries on sent replies, isolated conversation branches so parallel chats with other members no longer mix together, and suppressed the overlapping native browser tooltip on "Replying to @…"
// - Amélioration de « Cacher Bits & Abonnements » : masque désormais l'encart complet « Objectifs de <streamer> » (titre + carte de progression) au lieu du seul bouton interne || Improved "Hide Bits & Subscriptions": now hides the entire "Creator Goals" section (heading + progress card) instead of only its inner button
// 1.11.10
// - Correctif du bouton « DIRECT » restant allumé à l'arrivée sur un stream : ne confond plus le chargement initial du lecteur natif de Twitch avec un blocage et resynchronise l'état du bouton à chaque tick même sur les chaînes sans rediffusion VOD || Fixed "LIVE" button staying lit when arriving on a stream: no longer mistakes Twitch's initial player load for a stall and keeps button state synced on every tick even on channels without VODs
// - Suppression totale des fuites d'image de pub en sortie de blocage Adblock : empêche toute fausse bascule CSAI en fin de coupure, attend au moins 3 segments live post-pub réellement chargés en tampon MSE et le décodage des premières images propres avant de retirer l'écran autoplay || Eliminated brief ad-frame leaks on Adblock exit: prevents premature CSAI teardown at the end of stitched breaks, and waits for 3 MSE-buffered post-ad live segments plus decoded clean frames before removing the autoplay overlay
// 1.11.9
// - Correctif des micro-coupures en cours de stream et du bouton « DIRECT » : suppression du rattrapage forcé de latence hors pub (accélération 1.06x et sauts de currentTime) qui vidait le tampon du lecteur natif de Twitch (Amazon IVS) et faisait prendre du retard sur le direct || Fixed mid-stream micro-stutters and "LIVE" button unlocking: removed forced live-edge catch-up outside ads (1.06x speed-up and currentTime jumps) that starved Twitch's native IVS player buffer and caused live drift
// 1.11.8
// - Nouveau moteur Adblock par lecteur Autoplay sans pub en double lecteur (zéro blocage, zéro relance) : le vrai direct Twitch reste intact en arrière-plan (qualité native 1080p60/2K/4K HEVC conservée sans aucune modification de segments ni appel à setSrc), préchargement automatique du flux autoplay sans pub à l'ouverture de la chaîne, bascule instantanée sur un second lecteur superposé pendant les pubs et recalage exact par horodatage (#EXT-X-PROGRAM-DATE-TIME) à l'entrée comme au retour sur le vrai direct || New dual-player ad-free Autoplay Adblock engine (zero freeze, zero reload): keeps Twitch's native live player untouched underneath (preserving native 1080p60/2K/4K HEVC without segment splicing or setSrc reloads), pre-warms the ad-free autoplay stream on channel load, seamlessly overlays a secondary player during ads, and synchronizes exact #EXT-X-PROGRAM-DATE-TIME timestamps on both entry and return to live
// - Nouvelle option « Afficher les mots censurés (***) » (Tchat & Filtres) : révèle automatiquement en clair les mots remplacés par des astérisques violets par le filtre du tchat Twitch || New "Show censored words (***)" option (Chat & Filters): automatically reveals words masked with purple asterisks by Twitch's client-side chat filter
// - Suivi de discussion & @mentions façon BetterTTV : surlignage rouge des réponses reçues et @mentions, aperçu flottant du fil de discussion au survol et clic pour remonter au message parent avec bouton de retour en bas || BetterTTV-style Reply & @mention tracking: red highlight on incoming replies and @mentions, floating thread preview on hover, and click-to-jump to parent message with return-to-bottom pill
// - Correctif des Émotes géantes (100 %) dans le tchat : recalage automatique du défilement en bas lors de l'agrandissement et du chargement des émotes HD 3x pour qu'elles ne soient plus jamais coupées sous la zone de saisie, et prise en compte des @mentions/liens dans la détection 100 % émotes || Fixed Giant Emotes (100%) in chat: automatic bottom scroll adjustment on emote expansion and 3x HD image load so emotes are never clipped under the chat input box, plus proper @mention/link detection
// - Couleurs de pseudos lisibles & Saisie du tchat alignées sur BetterTTV : adoption de l'algorithme exact YIQ/HSL de BetterTTV pour éclaircir uniquement les pseudos réellement sombres sans décolorer les couleurs vives, et conservation du texte brut dans la zone de saisie pendant la frappe || Readable username colors & Chat input aligned with BetterTTV: adopted BetterTTV's exact YIQ/HSL algorithm to lighten only genuinely dark usernames without washing out vivid colors, and kept typed text as plain text in the chat input box
// 1.11.7
// - Blocage en amont des pubs sur le côté (SDA) façon uBlock Origin sans jamais relancer le lecteur : blocage réseau/script/iframe dès document-start des SDK publicitaires (amazon-adsystem/apstag, Google IMA imasdk, edge.ads.twitch.tv, doubleclick, vidéos m.media-amazon.com), neutralisation de la requête GraphQL FetchAdsService_FetchAds et retrait silencieux des balises HLS #EXT-X-DATERANGE twitch-maf-ad, combinés aux règles cosmétiques exactes d'uBlock Origin (EasyList + uAssets) gardant le lecteur à 100 % sans aucun appel à .play() ni rechargement || uBlock Origin-style upstream blocking of side-by-side ads (SDA) without ever restarting the player: document-start network/script/iframe blocking of ad SDKs (amazon-adsystem/apstag, Google IMA imasdk, edge.ads.twitch.tv, doubleclick, m.media-amazon.com videos), GraphQL FetchAdsService_FetchAds neutralization, and silent stripping of HLS #EXT-X-DATERANGE twitch-maf-ad tags, paired with exact uBlock Origin cosmetic rules keeping the player at 100% with zero .play() calls or reloads
// - Menu d'Émotes & Émojis complet façon BetterTTV : ajout des émotes Twitch natives du streamer (followers, abonnés et verrouillées 🔒 avec avatar), des chaînes abonnées, des émotes Twitch débloquées (🔓), des 310+ émotes Twitch Global, de toutes les émotes 7TV/FFZ/BTTV sans limite, et du catalogue complet de 1 870 émojis standard en 8 catégories avec recherche et auto-complétion :shortcode: || Complete BetterTTV-style Emote & Emoji Picker: added streamer's native Twitch emotes (follower, sub, and locked 🔒 with avatar), subscribed channels, unlocked Twitch emotes (🔓), 310+ Twitch Global emotes, uncapped 7TV/FFZ/BTTV emotes, and the full 1,870 standard emoji catalog across 8 categories with :shortcode: search and autocomplete
// 1.11.6
// - Mode Adblock : retrait de l'option « Proxys pendant les pubs » dans la section Adblock et garantie d'utiliser uniquement le bloqueur sans proxy (VAFT) lors du passage de Proxy à Adblock || Adblock mode: removed the "Proxies during ads" option from the Adblock section and ensured only the proxy-free blocker (VAFT) is used when switching from Proxy to Adblock
// 1.11.5
// - Nouvelles options de Lecture Automatique (Lecteur) : ajout de « Stopper l'autoplay des chaînes hors ligne » (bande-annonce ou dernier stream) et « Stopper l'autoplay des VOD » (vidéos recommandées), et correction de la boucle Lecture/Pause sur « Stopper l'autoplay de l'accueil » || New Autoplay options (Player): added "Stop offline channels autoplay" (welcome trailer or last broadcast) and "Stop VOD autoplay" (recommended videos), and fixed the Play/Pause loop on "Stop homepage autoplay"
// - Correctif des coupures aléatoires du direct lors des pubs latérales (SDA) : suppression totale des appels à .pause() dans le bloqueur SDA et blindage de la détection des flux live (notamment sous Firefox) pour ne plus jamais mettre le stream en pause || Fixed random live stream cutouts during side-by-side ads (SDA): removed all .pause() calls from the SDA blocker and hardened live stream detection (especially on Firefox) so the stream is never paused
// 1.11.4
// - Nouvelle option « Cacher le carrousel promo du tchat » (Auto & Épur.) : masque uniquement le carrousel permanent en haut du tchat (Offrir un abonnement, Créer un clip, Classement), séparée de « Fermer bannières (Hype Train, Sondages) » afin de pouvoir conserver les sondages, prédictions et messages épinglés || New "Hide chat promo carousel" option (Auto & Clean UI): hides only the permanent top-of-chat carousel (Gift a Sub, Create a Clip, Leaderboard), separated from "Close banners (Hype Train, Polls)" so polls, predictions, and pinned messages can stay visible
// 1.11.3
// - Nouvelle option « Ralentir le tchat (Mode lent) » : limite la cadence d'affichage (1, 2, 4 ou 6 msg/s) sur les gros streams tout en conservant vos messages, mentions, streamer, modérateurs et VIP || New "Slow down chat (Slow mode)" option: limits chat display rate (1, 2, 4, or 6 msg/s) on busy streams while preserving your own messages, mentions, broadcaster, moderators, and VIPs
// - Correctif de la « Pause du défilement au focus » du tchat : suppression du saut visuel au survol de la souris et reprise automatique du direct à la sortie du tchat sans rester bloqué sur « Chat mis en pause à cause du défilement » || Fixed chat "Pause scroll on focus": removed the visual jump on hover and ensured automatic live scroll resume on mouse leave without getting stuck on "Chat paused due to scroll"
// - Correctif d'alignement du Mode lent natif Twitch : empêche le message « Vous pourrez envoyer un autre message dans Xs » de déborder hors de la colonne du tchat et de décaler les boutons || Fixed native Twitch Slow Mode layout: prevents the "You can send another message in Xs" notice from overflowing outside the chat column and misaligning chat buttons
// 1.11.2
// - Fix le bloquage de pub qui pouvais se retrouver bloquer et faire planter le lecteur || Fixes an issue where the ad blocker could get stuck, causing the player to crash.
// 1.11.1
// - Fiabilité & Correctifs globaux : protection complète des flux verticaux 9:16 et des clips contre le filtre SDA, persistance exacte du mode Muet et des volumes fins (0.10 %), recherche étendue à toutes les options du menu, auto-complétion Tab/@pseudo préservée, émotes de chaîne appliquées aux premiers messages, et fiabilisation des points de chaîne, Drops, Anti-Raid et aperçus vidéo || Global reliability & bug fixes: full protection of 9:16 vertical streams and clips from SDA filtering, exact persistence of Mute mode and fine volume steps (0.10%), menu search extended to all controls, preserved Tab/@username autocomplete, channel emotes applied to initial messages, and hardened Channel Points, Drops, Anti-Raid, and video previews
// 1.11
// - Nouvelle interface Twitch Guard : menu unifié par onglets avec barre de recherche instantanée, icônes dédiées et sélecteur de langue FR / EN complet || New Twitch Guard interface: unified tabbed menu with instant search bar, dedicated icons, and full FR / EN language selector
// - Intégration complète de BetterTTV, 7TV & FrankerFaceZ : émotes globales et de chaîne (animées, statiques et Zero-Width), menu d'émotes intégré, auto-complétion (Tab et :code), aperçu au survol, rendu des émotes dans la zone de saisie et mode émotes/émojis géants 100 % || Full BetterTTV, 7TV & FrankerFaceZ integration: global and channel emotes (animated, static, and Zero-Width), built-in emote picker, Tab & :code autocomplete, hover preview, live emote rendering in chat input, and 100% giant emotes/emojis mode
// - Améliorations du Tchat & Filtres : mode tchat anonyme, tchat à gauche du lecteur, lignes alternées (Split Chat), couleurs de pseudos lisibles, conservation des messages supprimés, pause au survol, historique avec ↑, double-clic pour répondre, surlignage par rôles/mots-clés et liste noire || Chat & Filters enhancements: anonymous chat mode, chat on left of player, alternating lines (Split Chat), readable username colors, keep deleted messages, pause on hover, ↑ message history, double-click to reply, role/keyword highlights, and keyword blacklist
// - Contrôles avancés du Lecteur & Son : volume à la molette sur le lecteur (avec réglage précis par paliers de 0.10 % entre 0 % et 1 %), clic sur la vidéo pour mettre en pause/reprendre, mémorisation du volume par streamer, boost audio jusqu'à 200 %, boutons Capture PNG & Picture-in-Picture, et barre de progression VOD même sur les VOD non publiées || Advanced Player & Audio controls: mouse wheel volume on player (with fine 0.10% steps between 0% and 1%), click video to pause/resume, per-streamer volume memory, audio boost up to 200%, PNG Screenshot & Picture-in-Picture buttons, and VOD progress bar recovery even on unpublished VODs
// - Automatisation & Navigation : récupération automatique des coffres de points de chaîne et des Drops Twitch, anti-raid automatique, fermeture automatique des bannières (Train de la Hype, sondages, prédictions, classements), aperçu vidéo en direct sans pub au survol de la barre latérale et dépliage automatique des chaînes suivies || Automation & Navigation: auto-claim channel points chests and Twitch Drops, auto anti-raid, auto-close chat banners (Hype Train, polls, predictions, leaderboards), ad-free live video preview on sidebar hover, and auto-expand followed channels
// - Blocage publicitaire amélioré : contournement automatique des erreurs 403 des proxys sur les flux protégés/2K (bascule transparente en Relais Adblock VAFT), blocage des bannières publicitaires à côté du lecteur (Stream Display Ads) et reprise instantanée du direct sans décalage après une pub || Enhanced ad blocking: automatic bypass for proxy 403 errors on protected/2K streams (seamless fallback to VAFT Adblock Relay), side-by-side player ad banner blocking (Stream Display Ads), and instant lag-free live recovery after ads
// 1.10.1
// - Le menu s'ouvre au-dessus du bouclier, comme les menus de Twitch || The menu opens above the shield, like Twitch menus
// 1.10
// - Nouveau menu : plus clair, mieux rangé, avec des icônes dessinées || New menu: clearer, better organised, with drawn icons
// - Écran Nouveautés pour voir ce qui change avant de mettre à jour || What's new screen to see the changes before updating
// ==/Changelog==

(function () {
    'use strict';

    // Ignore les sous-frames (iframes internes montées par Twitch lors d'un rechargement
    // du lecteur, analytics, extensions, etc.) pour éviter toute exécution parasite.
    try {
        if (typeof window !== 'undefined' && window.top && window.self && window.self !== window.top) {
            return;
        }
    } catch (eFrame) {
        return;
    }

    // ============================================================
    // CONFIGURATION
    // ============================================================

    var STORAGE_KEY = 'twitchProxyManagerV1';
    var STATS_KEY = 'twitchProxyStatsV1';
    var UPDATE_CHECK_KEY = 'twitchProxyUpdateCheckV1';

    // Identifiant unique de CET onglet. Le BroadcastChannel est
    // partagé par tous les onglets twitch.tv : sans ça, les octets
    // mesurés par le Worker d'un onglet seraient aussi comptés par
    // les autres onglets ouverts sur la même chaîne.
    var TAB_ID =
        Date.now().toString(36) +
        '-' +
        Math.random().toString(36).substring(2, 9);

    // Doit être tenu à jour avec le @version de l'en-tête du script.
    var CURRENT_VERSION = '1.16.2';

    // Même URL que @updateURL : contient toujours la dernière version
    // publiée. On la relit nous-même (plutôt que de compter sur le
    // check auto de Tampermonkey) pour pouvoir afficher un badge/bannière
    // custom dans le menu du script.
    var UPDATE_CHECK_URL = 'https://raw.githubusercontent.com/razeNFR/twitch-guard/main/twitch-guard.user.js';
    var UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000; // 1 heure
    var CHANGELOG_MAX_VERSIONS = 10;

    var DEFAULT_TIMEOUT = 2000;
    var DEFAULT_CACHE_DELAY = 60;

    function readTwitchStoredUser() {
        try {
            if (typeof localStorage === 'undefined' || !localStorage) return null;
            var raw = localStorage.getItem('twilight.user');
            if (!raw) return null;
            var parsed = JSON.parse(raw);
            return parsed && typeof parsed === 'object' ? parsed : null;
        } catch (e) {
            return null;
        }
    }

    var DEFAULT_PROXIES = [
        {
            id: 'luminous-eu',
            name: 'Luminous EU',
            url: 'https://eu.luminous.dev/live/{channel}?allow_source=true&allow_audio_only=true&fast_bread=true',
            enabled: true
        },
        {
            id: 'luminous-eu2',
            name: 'Luminous EU 2',
            url: 'https://eu2.luminous.dev/live/{channel}?allow_source=true&allow_audio_only=true&fast_bread=true',
            enabled: true
        },
		{
            id: 'luminous-eu3',
            name: 'Luminous EU 3',
            url: 'https://eu3.luminous.dev/live/{channel}?allow_source=true&allow_audio_only=true&fast_bread=true',
            enabled: true
        },
		{
            id: 'luminous-as',
            name: 'Luminous AS',
            url: 'https://as.luminous.dev/live/{channel}?allow_source=true&allow_audio_only=true&fast_bread=true',
            enabled: true
        },
        {
            id: 'perfprod-eu5',
            name: 'Perfprod EU 5',
            url: 'https://lb-eu5.cdn-perfprod.com/live/{channel}?allow_source=true&allow_audio_only=true&fast_bread=true',
            enabled: true
        },
        {
            id: 'Nadeko',
            name: 'Nadeko',
            url: 'https://twitch-al.nadeko.net/live/{channel}?allow_source=true&allow_audio_only=true&fast_bread=true',
            enabled: true
        },
        {
            id: 'perfprod-eu',
            name: 'Perfprod EU',
            url: 'https://lb-eu.cdn-perfprod.com/live/{channel}?allow_source=true&allow_audio_only=true&fast_bread=true',
            enabled: true
        },
        {
            id: 'perfprod-eu2',
            name: 'Perfprod EU 2',
            url: 'https://lb-eu2.cdn-perfprod.com/live/{channel}?allow_source=true&allow_audio_only=true&fast_bread=true',
            enabled: true
        },
        {
            id: 'perfprod-eu3',
            name: 'Perfprod EU 3',
            url: 'https://lb-eu3.cdn-perfprod.com/live/{channel}?allow_source=true&allow_audio_only=true&fast_bread=true',
            enabled: true
        },
        {
            id: 'perfprod-eu4',
            name: 'Perfprod EU 4',
            url: 'https://lb-eu4.cdn-perfprod.com/live/{channel}?allow_source=true&allow_audio_only=true&fast_bread=true',
            enabled: true
        },
        {
            id: 'perfprod-na',
            name: 'Perfprod NA',
            url: 'https://lb-na.cdn-perfprod.com/live/{channel}?allow_source=true&allow_audio_only=true&fast_bread=true',
            enabled: true
        },
        {
            id: 'perfprod-as',
            name: 'Perfprod Asia',
            url: 'https://lb-as.cdn-perfprod.com/live/{channel}?allow_source=true&allow_audio_only=true&fast_bread=true',
            enabled: true
        },
        {
            id: 'perfprod-sa',
            name: 'Perfprod SA',
            url: 'https://lb-sa.cdn-perfprod.com/live/{channel}?allow_source=true&allow_audio_only=true&fast_bread=true',
            enabled: true
        }
    ];

    console.log('[TwitchProxy] ===== SCRIPT START =====');

    function resolveCleanNativeWorker(w) {
        if (!w) return null;
        var cur = w;
        var guard = 0;
        while (typeof cur === 'function' && guard++ < 8) {
            if (typeof EventTarget === 'function' && cur === EventTarget) {
                break;
            }
            var fnStr = '';
            var ownStr = '';
            try { fnStr = Function.prototype.toString.call(cur); } catch (eStr) {}
            try { ownStr = String(cur); } catch (eOwn) {}
            if ((fnStr.indexOf('[native code]') >= 0 || ownStr.indexOf('[native code]') >= 0) && cur.name === 'Worker') {
                return cur;
            }
            var parent = null;
            try { parent = Object.getPrototypeOf(cur); } catch (eProto) {}
            if (
                typeof parent === 'function' &&
                parent !== cur &&
                parent !== Function.prototype &&
                parent.name !== '' &&
                (typeof EventTarget !== 'function' || parent !== EventTarget)
            ) {
                cur = parent;
            } else {
                break;
            }
        }
        return w;
    }

    var NativeWorker = resolveCleanNativeWorker(window.Worker);

    if (!NativeWorker) {
        console.error('[TwitchProxy] ERREUR: Worker introuvable');
        return;
    }

    console.log('[TwitchProxy] Native Worker trouvé');

    // ============================================================
    // CONFIGURATION
    // ============================================================

    function createDefaultProxy(p) {
        return {
            id: p.id,
            name: p.name,
            url: p.url,
            enabled: p.enabled
        };
    }

    function generateCustomProxyId() {
        return (
            'custom-' +
            Date.now().toString(36) +
            '-' +
            Math.random()
                .toString(36)
                .substring(2, 9)
        );
    }

    // ------------------------------------------------------------
    // Habillage visuel des proxys (icône + couleur) dans le menu
    // ------------------------------------------------------------

    // ------------------------------------------------------------
    // LANGUE : FRANÇAIS / ANGLAIS
    // ------------------------------------------------------------
    //
    // Français si Twitch (ou à défaut le navigateur) est en français,
    // anglais sinon. Un clic sur un drapeau du menu fige le choix
    // (pageConfig.lang = 'fr' | 'en' ; 'auto' = détection).
    //
    // Deux outils :
    // - tt('texte fr', 'text en') pour les textes écrits par le code ;
    // - UI_EN (français -> anglais) pour les textes FIXES des gabarits
    //   HTML, appliqué par translateStatic() après chaque rendu. Le
    //   texte d'origine est gardé sur le nœud : on repasse en
    //   français sans rien reconstruire.
    function detectLang() {
        var lang = '';
        try {
            lang = document.documentElement.getAttribute('lang') || '';
        } catch (e) {}
        if (!lang) {
            try {
                lang = navigator.language || '';
            } catch (e) {}
        }
        return /^fr/i.test(lang) ? 'fr' : 'en';
    }

    function uiLang() {
        var chosen = typeof pageConfig !== 'undefined' && pageConfig && pageConfig.lang;
        return chosen === 'fr' || chosen === 'en' ? chosen : detectLang();
    }

    function tt(fr, en) {
        return uiLang() === 'en' ? en : fr;
    }

    function uiLocale() {
        return uiLang() === 'en' ? 'en-GB' : 'fr-FR';
    }

    var UI_EN = {
        'Voir les nouveautés': 'See what\'s new',
        'Fermer': 'Close',
        'Ouvrir le dashboard': 'Open the dashboard',
        'Langue': 'Language',
        'Données': 'Data',
        'Mettre à jour': 'Update',
        'Sauvegarde tes statistiques': 'Back up your stats',
        'Un nettoyage du navigateur les effacerait': 'Clearing browser data would erase them',
        'Sauvegarder': 'Back up',
        'En attente du flux…': 'Waiting for the stream…',
        'Bloqueur de pub actif': 'Ad blocker active',
        'sur ce stream': 'on this stream',
        '0 coupure': '0 breaks',
        'de pub évitée': 'of ads avoided',
        'sur la chaîne': 'on this channel',
        'Le compte démarre avec la lecture': 'Counting starts with playback',
        'Qualité réduite pendant une pub': 'Lower quality during an ad',
        'Lecteur autoplay sans pub pendant les coupures': 'Ad-free autoplay player during ad breaks',
        'Zéro blocage ni relance · recalage direct auto': 'Zero freeze or reload · auto live resync',
        'Bloqueur de pub (Experimental)': 'Ad blocker (Experimental)',
        'VOD sans pub (~30 s du direct) · Tchat & Raids synchro': 'Ad-free VOD (~30s behind live) · Synced chat & raids',
        'Lit la VOD sans pub au plus près du direct (~30 s), synchronise le tchat et les raids, garde les Points/Drops actifs et bascule sur le VAFT classique s\'il n\'y a pas de VOD.': 'Plays the ad-free VOD as close to live as possible (~30s), syncs chat and raids, keeps Channel Points/Drops active, and falls back to classic VAFT if there is no VOD.',
        'Swap+ (Ombre continue)': 'Swap+ (Shadow stream)',
        'Flux unique sans double lecteur (H.264 1080p max · embed) · Repli auto sur Swap': 'Single spliced stream, no dual player (H.264 1080p max · embed) · Auto Swap fallback',
        'Maintient une session ombre anonyme et reconstruit un flux unique continu (sans 2e lecteur, H.264 1080p max, principal en embed avec repli site). Bascule automatiquement sur le Swap classique si l\'ombre est indisponible.': 'Maintains an anonymous shadow session and splices a single continuous stream (no dual player, H.264 1080p max, embed primary with site fallback). Automatically falls back to Classic Swap if the shadow is unavailable.',
        'Afficher « Synchro tchat VOD »': 'Show "VOD chat sync" badge',
        'Affiche la mention « Synchro tchat VOD » et le décalage exact (-XX s) en bas du tchat. La synchronisation du tchat reste active même si ce bandeau est caché.': 'Displays the "VOD chat sync" badge and exact delay (-XXs) at the bottom of chat. Chat sync stays active even when this badge is hidden.',
        'Pubs de début (preroll) non comptées': 'Pre-roll ads not counted',
        'Tester': 'Test',
        'Réglages': 'Settings',
        'Retour': 'Back',
        'Fallback automatique': 'Automatic fallback',
        'Qualité en arrière-plan': 'Background quality',
        'Lecteur custom': 'Custom player',
        'Re-test auto': 'Auto re-test',
        '1 heure': '1 hour',
        '3 heures': '3 hours',
        'Cacher l\'offre sans pub': 'Hide the ad-free offer',
        'Cacher Bits et abonnements': 'Hide Bits and subscriptions',
        'Cacher le bandeau promo': 'Hide the promo banner',
        'Infobulles d\'aide': 'Help tooltips',
        'Dashboard et statistiques': 'Dashboard and stats',
        'Supprimer aussi les statistiques déjà enregistrées ?': 'Also delete the stats already saved?',
        'Supprimer': 'Delete',
        'Les garder': 'Keep them',
        'Sauvegarde auto des stats': 'Auto backup of stats',
        'Mode de lecture': 'Playback mode',
        'Mode Proxy': 'Proxy mode',
        'Le stream passe par des proxys situés dans un pays sans pub.': 'The stream goes through proxies located in an ad-free country.',
        'Mode Adblock': 'Adblock mode',
        'Désactivé': 'Disabled',
        'Aucun blocage de pub : Twitch fonctionne normalement. Pratique pour utiliser un autre bloqueur de pub. La page se recharge.': 'No ad blocking: Twitch works normally. Handy to use another ad blocker. The page reloads.',
        'Bloqueur de pub désactivé': 'Ad blocker disabled',
        'Ni proxy ni Adblock : Twitch fonctionne comme sans le script, tu peux utiliser un autre bloqueur de pub. Choisis Proxy ou Adblock pour le réactiver (la page se recharge).': 'No proxy, no Adblock: Twitch works as if the script were not there, you can use another ad blocker. Pick Proxy or Adblock to turn it back on (the page reloads).',
        'Twitch lu en direct, sans proxy. Pendant une pub, on passe sur un autre lecteur Twitch sans pub.': 'Twitch played directly, no proxy. During an ad, it switches to another ad-free Twitch player.',
        'Pubs bloquées sur ce stream': 'Ads blocked on this stream',
        'Depuis l\'ouverture du stream. Dessous : les coupures (pubs d\'affilée).': 'Since the stream was opened. Below: ad breaks (ads in a row).',
        'Temps de pub évité': 'Ad time avoided',
        'Durée cumulée des coupures pub bloquées sur ce stream.': 'Total length of the ad breaks blocked on this stream.',
        'Pubs bloquées sur cette chaîne': 'Ads blocked on this channel',
        'Depuis toujours, sur cette chaîne. Dessous : les coupures.': 'All time, on this channel. Below: ad breaks.',
        'Part de pub de cette chaîne': 'Ad share of this channel',
        'Temps de pub / temps regardé. Médaille après 30 min : 🏆 0 % · 🥇 <3 % · 🥈 <7 % · 🥉 <12 % · 💩 ≥20 %': 'Ad time / watch time. Medal after 30 min: 🏆 0% · 🥇 <3% · 🥈 <7% · 🥉 <12% · 💩 ≥20%',
        'Rechercher un proxy…': 'Search a proxy…',
        'Repli sur Twitch': 'Fall back to Twitch',
        'Aucun proxy dispo → retour sur Twitch, avec les pubs.': 'No proxy available → back to Twitch, ads included.',
        'Garde la qualité quand tu changes d\'onglet.': 'Keeps the quality when you switch tabs.',
        'Retour arrière, ⟲30/⟳30, vitesse.': 'Rewind, ⟲30/⟳30, speed.',
        'Offre « sans publicité »': 'Ad-free offer',
        'Masque le bouton « Essayez 1 mois sans publicité » en haut de la page.': 'Hides the ad-free trial button at the top of the page.',
        'Bits, sub offert, abonnement': 'Bits, gift sub, subscribe',
        'Le bouton Suivre reste.': 'The Follow button stays.',
        'Bandeau promo': 'Promo banner',
        'Masque le grand bandeau d\'offre sous le lecteur (SUBtember et les suivants).': 'Hides the big offer banner under the player (SUBtember and the next ones).',
        'Coupées : seules restent celles qui donnent un chiffre.': 'Off: only the ones showing a number remain.',
        'Coupé : plus aucune stat enregistrée.': 'Off: no stats are recorded anymore.',
        // Liste des proxys
        'Amérique du Nord': 'North America',
        'Asie': 'Asia',
        'Amérique du Sud': 'South America',
        'Perso': 'Custom',
        'Autres': 'Others',
        'En quarantaine': 'Quarantined',
        'Tout activer ou tout désactiver': 'Enable or disable all',
        'Sortir de la quarantaine': 'Release from quarantine',
        'Le proxy est protégé 24 h avant de pouvoir y retourner.': 'The proxy is protected for 24 h before it can go back.',
        'Plus prioritaire': 'Higher priority',
        'Moins prioritaire': 'Lower priority',
        'Essayés un par un dans cet ordre, 3 s chacun, avant les autres.': 'Tried one by one in this order, 3 s each, before the others.',
        'Monter': 'Move up',
        'Descendre': 'Move down',
        'Supprimer ce proxy': 'Delete this proxy',
        'Aucun proxy ne correspond.': 'No matching proxy.',
        // Formulaire « Ajouter un proxy »
        'Ajouter un proxy': 'Add a proxy',
        'Nom': 'Name',
        'Mon proxy': 'My proxy',
        'https://exemple.com/live/{channel}': 'https://example.com/live/{channel}',
        'L\'URL doit contenir': 'The URL must contain',
        'Annuler': 'Cancel',
        'Ajouter': 'Add',
        // Lecteur custom
        'Retour arrière': 'Rewind',
        'Position dans le direct': 'Position in the stream',
        'Reculer de 30 s': 'Back 30 s',
        'Repart 30 secondes plus tôt que la position actuelle.': 'Goes back 30 seconds from the current position.',
        'Avancer de 30 s': 'Forward 30 s',
        'Se rapproche du direct de 30 secondes.': 'Moves 30 seconds closer to live.',
        'Vitesse de lecture': 'Playback speed',
        'De x0,5 à x2, dans le VOD ou la mémoire. Au retour au direct, on repasse en vitesse normale.': 'From x0.5 to x2, in the VOD or memory. Back to normal speed when you return to live.',
        'Revenir au direct': 'Back to live',
        'DIRECT': 'LIVE',
        'Réglages du lecteur': 'Player settings',
        'Mémoire du retour arrière et pas du volume à la molette.': 'Rewind memory and mouse wheel volume step.',
        'Inutile sur cette chaîne': 'Not needed on this channel',
        'Armée automatiquement': 'Armed automatically',
        'Garder cette chaîne en mémoire': 'Keep this channel in memory',
        'Cette chaîne a un VOD : il couvre tout le stream, la mémoire est inutile ici.': 'This channel has a VOD: it covers the whole stream, memory is not needed here.',
        'Pas de VOD : l\'option « Auto · chaînes sans VOD » la garde en mémoire.': 'No VOD: the "Auto · channels without VOD" option keeps it in memory.',
        'Mémoire automatique sans VOD': 'Automatic memory without VOD',
        'Mémoire lancée toute seule sur les chaînes sans VOD.': 'Memory starts on its own on channels without a VOD.',
        'Auto · chaînes sans VOD': 'Auto · channels without VOD',
        'Profondeur gardée en mémoire': 'Depth kept in memory',
        'Plus elle est longue, plus elle prend de RAM. 30 s minimum.': 'The longer it is, the more RAM it uses. 30 s minimum.',
        'Profondeur': 'Depth',
        'Pas du volume à la molette': 'Mouse wheel volume step',
        'De combien le son monte ou descend à chaque cran de molette sur le lecteur.': 'How much the volume changes per wheel notch on the player.',
        'Molette': 'Wheel',
        'Lecture': 'Play',
        'Couper le son': 'Mute',
        'Son': 'Sound',
        'Coupe ou rétablit le son. La molette sur le lecteur règle le volume.': 'Mutes or unmutes. The mouse wheel on the player sets the volume.',
        // Dashboard
        'Vue d’ensemble': 'Overview',
        'Proxys': 'Proxies',
        'Anti-pub': 'Ad blocking',
        'Habitudes': 'Habits',
        'Sauvegarde': 'Backup',
        'GÉNÉRAL': 'GENERAL',
        'SYSTÈME': 'SYSTEM',
        'Fermer le dashboard': 'Close the dashboard',
        'Rafraîchir les stats': 'Refresh stats',
        'Relit les statistiques enregistrées par les autres onglets.': 'Reloads the stats saved by other tabs.',
        'Réinitialiser les stats': 'Reset stats',
        'Efface tout : usage des proxys, tchat, bande passante, logs.': 'Clears everything: proxy usage, chat, bandwidth, logs.',
        'TOP STREAMER REGARDÉ': 'TOP WATCHED STREAMER',
        'aucune donnée': 'no data',
        'TOP STREAMER CHATTÉ': 'TOP CHATTED STREAMER',
        'BANDE PASSANTE TOTALE': 'TOTAL BANDWIDTH',
        'TEMPS DE VISIONNAGE': 'WATCH TIME',
        'mesuré · lecture réelle • cumulé sur tous les streamers': 'measured · real playback • all streamers combined',
        'PASSAGES EN DIRECT (7J)': 'DIRECT PLAYBACKS (7D)',
        'aucun · les proxys ont toujours tenu': 'none · the proxies always held',
        'PUBS BLOQUÉES (ADBLOCK)': 'ADS BLOCKED (ADBLOCK)',
        'TESTS EFFECTUÉS': 'TESTS RUN',
        'depuis le début': 'since the start',
        'TES MESSAGES TCHAT': 'YOUR CHAT MESSAGES',
        'tous streamers confondus': 'all streamers combined',
        'PROXY LE PLUS UTILISÉ': 'MOST USED PROXY',
        'PROXYS ACTIFS': 'ACTIVE PROXIES',
        'MEILLEURE LATENCE (7J)': 'BEST LATENCY (7D)',
        'aucun test récent': 'no recent test',
        'non testé': 'not tested',
        '🏆 Meilleurs proxys (7 jours)': '🏆 Best proxies (7 days)',
        'Score combinant le taux de réussite et la latence moyenne': 'Score combining success rate and average latency',
        'Voir tous les proxys →': 'See all proxies →',
        'Lance un test pour voir le classement.': 'Run a test to see the ranking.',
        '7 jours': '7 days',
        '30 jours': '30 days',
        '1 an': '1 year',
        'PROXY EN TÊTE': 'TOP PROXY',
        'RÉUSSITE GLOBALE (7J)': 'OVERALL SUCCESS (7D)',
        'aucun test sur la période': 'no test in this period',
        'EN QUARANTAINE': 'QUARANTINED',
        'ÉCART TEST ↔ RÉEL': 'TEST ↔ REAL GAP',
        'il faut les deux mesures sur un même proxy': 'both measures are needed on the same proxy',
        'Proxy en quarantaine': 'Quarantined proxy',
        'Aucune réponse depuis des jours : écarté de la course, mais re-testé automatiquement toutes les heures.': 'No answer for days: out of the race, but automatically retested every hour.',
        'Tendance de la latence': 'Latency trend',
        '📡 Classement des proxys': '📡 Proxy ranking',
        'Score = réussite pondérée par la latence, sur les 7 derniers jours · « latence test » = mesurée par les tests automatiques, « latence réelle » = subie pendant la lecture · clique un en-tête pour trier': 'Score = success weighted by latency, over the last 7 days · "test latency" = measured by the automatic tests, "real latency" = felt during playback · click a header to sort',
        'Score sur 100 · plus il est haut, mieux c\'est': 'Score out of 100 · the higher, the better',
        'Réussite sur 7 jours, rabotée si la latence dépasse 300 ms.': 'Success over 7 days, reduced if latency goes above 300 ms.',
        'Latence test': 'Test latency',
        'Latence des tests provoqués': 'Latency of the script\'s tests',
        'Moyenne des tests du script sur 7 jours.': 'Average of the script\'s tests over 7 days.',
        'Latence réelle': 'Real latency',
        'Latence subie pendant la lecture': 'Latency during playback',
        'Temps de réponse du relais quand il a gagné la course.': 'Response time of the relay when it won the race.',
        'Réussite': 'Success',
        'Tests 7j': 'Tests 7d',
        'Utilisations': 'Uses',
        'Bande passante (total)': 'Bandwidth (total)',
        'Aucun proxy configuré.': 'No proxy configured.',
        'STREAMERS SUIVIS': 'STREAMERS WATCHED',
        'TEMPS MOYEN PAR STREAMER': 'AVERAGE TIME PER STREAMER',
        'aucun visionnage enregistré': 'no watch time recorded',
        'de ton temps sur tes 3 streamers préférés': 'of your time on your 3 favourite streamers',
        'BAVARDAGE': 'CHATTINESS',
        'messages envoyés par heure regardée': 'messages sent per hour watched',
        'En cours de lecture': 'Playing now',
        'Chiffres mis à jour en direct pendant la lecture.': 'Numbers updated live during playback.',
        'Supprimer cette fiche': 'Delete this entry',
        'Retire ce streamer et sa part des totaux.': 'Removes this streamer and its share of the totals.',
        '🎥 Streamers suivis': '🎥 Streamers watched',
        'Temps de visionnage, tes messages tchat et bande passante par streamer · clique un en-tête pour trier, ou sur le nombre de messages pour voir l\'historique': 'Watch time, your chat messages and bandwidth per streamer · click a header to sort, or the number of messages to see the history',
        'Nettoyer les fiches fantômes': 'Clean up ghost entries',
        'Temps regardé': 'Time watched',
        'Tes messages': 'Your messages',
        'Pubs bloquées': 'Ads blocked',
        'Pubs bloquées par le mode Adblock': 'Ads blocked by Adblock mode',
        'Pubs en cours de stream. Survole un nombre pour le détail.': 'Mid-stream ads. Hover a number for details.',
        'Proxy principal': 'Main proxy',
        'Regarde un stream pour commencer à collecter des stats.': 'Watch a stream to start collecting stats.',
        'PUBS BLOQUÉES': 'ADS BLOCKED',
        'TEMPS DE PUB ÉVITÉ': 'AD TIME AVOIDED',
        'aucune coupure terminée': 'no finished break',
        'PLUS LONGUE COUPURE': 'LONGEST BREAK',
        'FLUX DE SECOURS': 'BACKUP STREAM',
        'Pas encore assez de visionnage': 'Not enough watch time yet',
        'Calculée à partir d\'1 min regardée en mode Adblock.': 'Computed from 1 min watched in Adblock mode.',
        'Nombre de pubs inconnu': 'Unknown number of ads',
        'Coupure enregistrée avant le comptage pub par pub : comptée comme 1 pub.': 'Break recorded before per-ad counting: counted as 1 ad.',
        '🎥 Par streamer': '🎥 Per streamer',
        'Les chaînes où le mode Adblock a bloqué des pubs, de la plus chargée en pub à la moins chargée': 'Channels where Adblock mode blocked ads, from the most ad-heavy to the least',
        'Pubs et coupures': 'Ads and breaks',
        'Chaque pub compte. Une coupure regroupe les pubs qui passent d\'affilée.': 'Every ad counts. A break groups the ads that play in a row.',
        'Temps évité': 'Time avoided',
        'Part de pub': 'Ad share',
        'Temps de pub sur temps regardé, en mode Adblock.': 'Ad time over watch time, in Adblock mode.',
        'Dernière pub': 'Last ad',
        'Aucune pub bloquée pour l\'instant. Le compteur tourne en mode Adblock (menu du script → 🔀 MODE).': 'No ad blocked yet. The counter runs in Adblock mode (script menu → 🔀 MODE).',
        '🕒 Dernières coupures pub': '🕒 Latest ad breaks',
        'Les 15 dernières coupures, avec leur nombre de pubs et le flux utilisé à la place': 'The last 15 breaks, with their number of ads and the stream used instead',
        'Quand': 'When',
        'Durée': 'Length',
        'Pubs': 'Ads',
        'À la place': 'Instead',
        'Rien pour le moment.': 'Nothing yet.',
        'JOUR LE PLUS ACTIF': 'MOST ACTIVE DAY',
        'HEURE DE POINTE': 'PEAK HOUR',
        'TOTAL CARTOGRAPHIÉ': 'TOTAL MAPPED',
        'depuis la mise en place du suivi horaire': 'since hourly tracking started',
        'SESSION MOYENNE': 'AVERAGE SESSION',
        'aucune session enregistrée': 'no session recorded',
        'PLUS LONGUE SESSION': 'LONGEST SESSION',
        'SÉRIE EN COURS': 'CURRENT STREAK',
        'jours consécutifs avec du visionnage': 'consecutive days with watching',
        'aucune série en cours': 'no current streak',
        'aucun visionnage': 'nothing watched',
        'aucun visionnage enregistré ce jour-là': 'nothing watched on that day',
        'Moins': 'Less',
        'Plus': 'More',
        '🔥 Carte de tes sessions': '🔥 Map of your sessions',
        'Chaque case = une heure de la semaine, plus elle est violette plus tu regardes à ce moment-là · survole une case pour le détail': 'Each cell = one hour of the week, the more purple, the more you watch at that time · hover a cell for details',
        'Cette carte se construit au fil de tes sessions : reviens dans quelques jours.': 'This map fills up as you watch: come back in a few days.',
        '🕒 Dernières sessions': '🕒 Latest sessions',
        'Tes 10 derniers blocs de visionnage continu, placés sur la journée : la position de la barre donne l\'heure, sa longueur la durée': 'Your last 10 continuous watching blocks, placed on the day: the bar position gives the time, its length the duration',
        'Aucune session enregistrée pour le moment.': 'No session recorded yet.',
        '📅 Répartition par jour de la semaine': '📅 Split by day of the week',
        'Aucun historique de visionnage pour le moment.': 'No watch history yet.',
        'Dernière sauvegarde': 'Last backup',
        'Fichier': 'File',
        '💾 Sauvegarder maintenant': '💾 Back up now',
        '💾 Choisir le fichier de sauvegarde': '💾 Choose the backup file',
        '📤 Exporter un fichier': '📤 Export a file',
        '📥 Restaurer une sauvegarde': '📥 Restore a backup',
        '🔄 Changer de fichier': '🔄 Change file',
        'ℹ️ La restauration': 'ℹ️ Restoring',
        'fusionne': 'merges',
        'avec tes stats actuelles en gardant la valeur la plus complète : rien n\'est jamais compté en double.': 'with your current stats, keeping the most complete value: nothing is ever counted twice.',
        '📄 Journal des événements': '📄 Event log',
        'Logs détaillés': 'Detailed logs',
        'Lignes de diagnostic, pour chercher un bug.': 'Diagnostic lines, to track down a bug.',
        '📝 Logs détaillés': '📝 Detailed logs',
        'Vider les logs': 'Clear logs',
        'Rechercher dans les messages…': 'Search in messages…',
        'Aucun événement ne correspond.': 'No matching event.',
        'Aucun événement pour le moment.': 'No event yet.',
        'Tous': 'All',
        // Menu unifié 7 onglets (Bento UI + BTTV / 7TV / FFZ)
        'Chercher une option…': 'Search an option…',
        'Ouvrir le dashboard complet': 'Open full dashboard',
        'Catégories': 'Categories',
        'Flux & Pubs': 'Stream & Ads',
        'Lecteur & Son': 'Player & Audio',
        'Émotes BTTV': 'BTTV Emotes',
        'Tchat & Filtres': 'Chat & Filters',
        'Auto & Épur.': 'Auto & Clean',
        'Statistiques': 'Statistics',
        'Système': 'System',
        'Volume mémorisé pour ce streamer': 'Saved volume for this streamer',
        'Clique pour régler le son de cette chaîne': 'Click to adjust this channel\'s volume',
        'Son mémorisé': 'Saved volume',
        'Aucun blocage de pub : Twitch fonctionne normalement. La page se recharge.': 'No ad blocking: Twitch works normally. The page reloads.',
        'Proxys pendant les pubs': 'Proxies during ads',
        'Proxy uniquement pour les pubs': 'Proxy only for ads',
        'Hors pub, lecture directe sur Twitch (qualité d\'origine, 2K comprise). Pendant une pub, un proxy prend le relais.': 'Outside ads, direct playback on Twitch (original quality, 2K included). During an ad, a proxy takes over.',
        '2K/1080p direct hors pub · Proxy durant la pub': 'Direct 2K/1080p outside ads · Proxy during ads',
        'Ni proxy ni Adblock : Twitch fonctionne comme sans le script. Choisis Proxy ou Adblock pour le réactiver.': 'No proxy or Adblock: Twitch runs as without the script. Choose Proxy or Adblock to re-enable it.',
        'Depuis l\'ouverture du stream. Dessous : les coupures.': 'Since the stream was opened. Below: ad breaks.',
        'Depuis toujours, sur cette chaîne.': 'All time, on this channel.',
        'Son du streamer verrouillé pendant/après pub': 'Streamer volume locked during/after ads',
        'Tester tous les proxys': 'Test all proxies',
        'Volume du Streamer': 'Streamer Volume',
        'Volume mémorisé par streamer': 'Per-streamer saved volume',
        'Chaque chaîne garde son propre volume et le restaure après chaque pub.': 'Each channel keeps its own volume and restores it after every ad.',
        'Sauvegarde par chaîne + anti-reset pendant les pubs': 'Per-channel save + anti-reset during ads',
        'Audio & Molette': 'Audio & Mouse Wheel',
        'Boost Audio jusqu\'à 200%': 'Audio Boost up to 200%',
        'Amplifie les streams trop faibles via Web Audio GainNode.': 'Amplifies quiet streams via Web Audio GainNode.',
        'Amplifie les streams faibles au-delà de 100%': 'Boosts quiet streams beyond 100%',
        'Normalisation du son': 'Audio normalization',
        'Compresseur multibande : remonte les voix basses et calme les cris.': 'Multiband compressor: boosts quiet voices and tames loud screams.',
        'Compresseur & Normalisation': 'Compressor & Normalization',
        'Égalise les écarts entre chuchotements et cris': 'Levels out differences between whispers and screams',
        'Molette volume sur le lecteur': 'Mouse wheel volume on player',
        'Bloque le défilement de la page quand la souris est sur la vidéo.': 'Prevents page scrolling when the cursor is over the video.',
        'Réponse instantanée · Bloque le scroll sur la vidéo': 'Instant response · Blocks page scroll on video',
        'Pas de la molette': 'Wheel step',
        'Contrôles & Vidéo': 'Controls & Video',
        'Lecteur custom (DVR)': 'Custom player (DVR)',
        'Retour arrière sur le direct, ⟲30/⟳30, vitesse.': 'Live rewind, ⟲30/⟳30 jumps, playback speed.',
        'Lecteur custom (DVR / Direct)': 'Custom player (DVR / Live)',
        'Retour en arrière sur le live, sauts ±30s, vitesse': 'Live stream rewind, ±30s jumps, playback speed',
        'Garde la qualité maximale quand tu changes d\'onglet.': 'Keeps maximum video quality when switching tabs.',
        'Qualité max en arrière-plan': 'Max quality in background',
        'Empêche Twitch de baisser en 160p/480p': 'Prevents Twitch from dropping to 160p/480p',
        'Boutons Capture & PiP': 'Screenshot & PiP buttons',
        'Ajoute Capture PNG et Picture-in-Picture dans la barre du lecteur.': 'Adds PNG Screenshot and Picture-in-Picture buttons to the player bar.',
        'Capture d\'écran PNG en 1 clic et lecteur flottant': '1-click PNG screenshot and floating mini-player',
        'Débloquer les VOD réservées aux abonnés': 'Unlock subscriber-only VODs',
        'Débloque la lecture des VOD réservées aux abonnés directement via le CDN CloudFront (archives & temps forts).': 'Unlocks subscriber-only VOD playback directly via CloudFront CDN (archives & highlights).',
        'Lit les VOD sub-only sur /videos/ sans abonnement': 'Plays sub-only VODs on /videos/ without subscribing',
        'Récupérer l\'audio coupé des VOD (DMCA)': 'Recover muted VOD audio (DMCA)',
        'Restaure les musiques coupées dans les VOD quand les segments originaux sont encore en cache, avec repères vert/rouge sur la barre.': 'Restores DMCA-muted music in VODs when unmuted segments are still cached, with green/red seekbar markers.',
        'Restaure le son DMCA + repères vert/rouge sur la barre': 'Restores DMCA audio + green/red seekbar markers',
        'Exclure les lives de « Reprendre la lecture »': 'Exclude lives from "Continue Watching"',
        'Empêche les lives regardés d\'apparaître en VOD dans « Reprendre la lecture » (bloque le suivi pendant le live et nettoie l\'historique Twitch sans toucher aux vraies VOD ouvertes sur /videos/).': 'Prevents watched live streams from showing up as VODs in "Continue Watching" (blocks live tracking and clears them on Twitch without touching real VODs opened on /videos/).',
        'Évite que les lives polluent « Reprendre la lecture » (PC, XtraPlus, mobile)': 'Keeps watched live streams out of "Continue Watching" (web, XtraPlus, mobile)',
        'Lecture Automatique': 'Autoplay',
        'Stopper l\'autoplay de l\'accueil': 'Stop homepage autoplay',
        'Coupe le carrousel vidéo de la page d\'accueil et les bandes-annonces.': 'Stops the homepage video carousel and channel trailers.',
        'Met en pause le carrousel et les bandes-annonces': 'Pauses homepage carousel and channel trailers',
        'Empêche les vidéos de la page d\'accueil de se lancer automatiquement.': 'Prevents videos on the homepage from playing automatically.',
        'Coupe la lecture auto des vidéos sur la page d\'accueil': 'Stops automatic video playback on the homepage',
        'Stopper l\'autoplay hors ligne': 'Stop offline channel autoplay',
        'Empêche la vidéo de bienvenue ou le dernier stream de se lancer sur les chaînes hors ligne.': 'Prevents the welcome trailer or last broadcast from playing automatically on offline channels.',
        'Stopper l\'autoplay des chaînes hors ligne': 'Stop offline channels autoplay',
        'Coupe la vidéo de bienvenue ou le dernier stream hors ligne': 'Stops the welcome video or last stream on offline channels',
        'Stopper l\'autoplay des VOD': 'Stop VOD autoplay',
        'Empêche la lecture automatique des vidéos recommandées à la fin d\'une VOD.': 'Prevents recommended videos from playing automatically at the end of a VOD.',
        'Coupe la lecture auto des vidéos recommandées sur les VOD': 'Stops automatic playback of recommended videos on VODs',
        'Sources d\'Émotes': 'Emote Sources',
        'Émotes BetterTTV (BTTV)': 'BetterTTV Emotes (BTTV)',
        'Affiche les émotes globales et de chaîne BetterTTV dans le tchat.': 'Displays global and channel BetterTTV emotes in chat.',
        'Émotes globales + chaîne (GIF & statiques)': 'Global + channel emotes (GIF & static)',
        'Émotes 7TV & FrankerFaceZ': '7TV & FrankerFaceZ Emotes',
        'Affiche aussi les émotes 7TV et FFZ globales et du streamer.': 'Also displays global and channel 7TV & FFZ emotes.',
        'Émotes 7TV & FrankerFaceZ (FFZ)': '7TV & FrankerFaceZ (FFZ) Emotes',
        'Support complet des catalogues 7TV et FFZ': 'Full support for 7TV and FFZ emote catalogs',
        'Émotes animées (GIF / WebP)': 'Animated emotes (GIF / WebP)',
        'Active ou fige les émotes animées BTTV, 7TV et FFZ.': 'Enables or freezes animated BTTV, 7TV, and FFZ emotes.',
        'Affiche les animations ou les fige sur la 1re image': 'Plays animations or freezes them on the 1st frame',
        'Émotes superposées (Zero-Width)': 'Zero-Width overlay emotes',
        'Superpose les chapeaux, lunettes, neige et effets 7TV/BTTV sur l\'émote précédente.': 'Overlays hats, glasses, snow, and 7TV/BTTV effects onto the previous emote.',
        'Empile les effets 7TV/BTTV sur l\'émote précédente': 'Stacks 7TV/BTTV effects onto the previous emote',
        'Menu & Confort d\'Émotes': 'Emote Menu & Comfort',
        'Bouton Menu d\'Émotes BTTV': 'BTTV Emote Menu button',
        'Remplace le bouton natif par un sélecteur complet avec favoris et recherche.': 'Replaces the native button with a full picker featuring favorites and search.',
        'Bouton Menu d\'Émotes dans le tchat': 'Emote Menu button in chat',
        'Sélecteur complet avec recherche et favoris ⭐': 'Full emote picker with search and favorites ⭐',
        'Auto-complétion Tab': 'Tab auto-completion',
        'Appuie sur Tab dans le tchat pour compléter les émotes.': 'Press Tab in chat to auto-complete emote names.',
        'Auto-complétion avec la touche Tab': 'Auto-complete with Tab key',
        'Complète rapidement le nom d\'une émote avec Tab': 'Quickly complete emote names using Tab',
        'Menu flottant :émote': 'Floating :emote menu',
        'Ouvre une liste visuelle d\'émotes dès que tu tapes : suivi de 2 lettres.': 'Opens a visual emote list as soon as you type : followed by 2 letters.',
        'Menu flottant :émote à la saisie': 'Floating :emote menu while typing',
        'Suggestions visuelles dès que tu tapes :code': 'Visual suggestions as soon as you type :code',
        'Aperçu géant au survol': 'Large preview on hover',
        'Affiche l\'émote en grand avec son nom et sa provenance au survol.': 'Shows a large emote preview with its name and source on hover.',
        'Zoom HD, nom et origine (BTTV / 7TV / FFZ)': 'HD zoom, name, and source (BTTV / 7TV / FFZ)',
        'Émotes géantes': 'Giant emotes',
        'Agrandit les émotes quand un message ne contient aucun texte.': 'Enlarges emotes when a message contains only emotes and no text.',
        'Émotes géantes (Messages 100% émotes)': 'Giant emotes (Emote-only messages)',
        'Double la taille des émotes isolées': 'Doubles the size of standalone emotes',
        'Lisibilité & Comportement': 'Readability & Behavior',
        'Lignes alternées (Split Chat)': 'Alternating lines (Split Chat)',
        'Alterne la couleur de fond des messages un sur deux pour mieux lire le tchat rapide.': 'Alternates message background colors to make fast chat easier to read.',
        'Tchat à gauche du lecteur': 'Chat on left of player',
        'Place la colonne de tchat à gauche de la vidéo comme dans BetterTTV.': 'Places the chat column on the left side of the video like BetterTTV.',
        'Inverse la position de la vidéo et du tchat': 'Swaps the video and chat positions',
        'Sens du tchat inversé': 'Reverse chat direction',
        'Fait apparaître les nouveaux messages en haut du tchat plutôt qu\'en bas.': 'Shows new messages at the top of chat instead of the bottom.',
        'Sens du tchat inversé (Haut → Bas)': 'Reverse chat direction (Top → Bottom)',
        'Les nouveaux messages arrivent par le haut': 'New messages arrive at the top',
        'Tchat Anonyme (Mode Fantôme)': 'Anonymous Chat (Ghost Mode)',
        'Se connecte au tchat en lecture anonyme (justinfan) pour ne pas apparaître dans la liste des spectateurs.': 'Connects to chat anonymously (justinfan) so you don\'t appear in the viewer list.',
        'Tchat Anonyme (Invisible dans la liste)': 'Anonymous Chat (Hidden from viewer list)',
        'Cache ta présence dans la liste des viewers du tchat': 'Hides your presence from the chat viewer list',
        'Surligner Modos, VIP & Streamer': 'Highlight Mods, VIPs & Streamer',
        'Ajoute un liseré coloré aux messages du Streamer, des Modérateurs, des VIP et des 1ers messages.': 'Adds a colored border to messages from the Streamer, Moderators, VIPs, and 1st-time chatters.',
        'Surligner Streamer, Modos, VIP & 1er msg': 'Highlight Streamer, Mods, VIP & 1st msg',
        'Repère d\'un coup d\'œil le staff et les nouveaux': 'Spot staff and first-time chatters at a glance',
        'Horodatage avec secondes': 'Timestamps with seconds',
        'Affiche l\'heure exacte (HH:MM:SS) devant chaque message du tchat.': 'Displays the exact time (HH:MM:SS) before each chat message.',
        'Horodatage précis (HH:MM:SS)': 'Precise timestamps (HH:MM:SS)',
        'Affiche les heures, minutes et secondes': 'Shows hours, minutes, and seconds',
        'Afficher les messages supprimés': 'Show deleted messages',
        'Garde les messages modérés visibles en grisé/barré.': 'Keeps moderated messages visible in grey strikethrough text.',
        'Conserve le texte barré au lieu de l\'effacer': 'Keeps strikethrough text instead of removing it',
        'Couleurs de pseudos lisibles': 'Readable username colors',
        'Éclaircit automatiquement les pseudos trop sombres sur fond noir.': 'Automatically brightens usernames that are too dark on a black background.',
        'Corrige les pseudos bleu foncé / noirs illisibles': 'Fixes unreadable dark blue / black usernames',
        'Anti-spam (Regrouper doublons)': 'Anti-spam (Group duplicates)',
        'Fusionne les messages identiques consécutifs avec un badge x2, x3…': 'Merges consecutive identical messages with a x2, x3… badge.',
        'Anti-spam (Compteur x2, x3…)': 'Anti-spam (x2, x3… counter)',
        'Regroupe les copiés-collés consécutifs': 'Groups consecutive copy-pasted messages',
        'Ralentir les tchats rapides': 'Slow down fast chats',
        'Limite la cadence des messages en direct sans retard (protège tes messages, @mentions, Streamer, Modos et VIP).': 'Caps live message rate with zero delay (always keeps your messages, @mentions, Streamer, Mods, and VIPs).',
        'Ralentir le tchat (Mode lent)': 'Slow down chat (Slow Mode)',
        'Limite le débit sur les gros lives sans retard': 'Limits message flood on big streams with zero delay',
        'Cadence maximale du tchat': 'Maximum chat message rate',
        'Pause du tchat au survol': 'Pause chat on hover',
        'Fige le défilement quand ta souris survole les messages.': 'Freezes chat scrolling when your mouse hovers over messages.',
        'Pause du défilement au survol': 'Pause scrolling on hover',
        'Empêche le tchat de sauter pendant que tu lis': 'Prevents chat from jumping while you read',
        'Fige le défilement au survol. « Garder si molette » ne redescend pas le tchat quand ta souris sort si tu as remonté à la molette.': 'Freezes chat on hover. "Keep if scrolled" keeps chat paused on mouse leave when you manually scrolled up.',
        'Comportement à la sortie du tchat': 'Behavior when leaving chat',
        'Reprendre en sortant': 'Resume on leave',
        'Garder si molette': 'Keep if scrolled',
        'Historique flèche Haut ↑': 'Up Arrow ↑ input history',
        'Rappelle tes derniers messages envoyés avec les flèches ↑ et ↓.': 'Recalls your last sent messages using the ↑ and ↓ arrow keys.',
        'Historique de saisie (Flèche ↑)': 'Input history (Up Arrow ↑)',
        'Retrouve tes derniers messages envoyés': 'Recall your recently sent messages',
        'Double-clic pour mentionner': 'Double-click to mention',
        'Double-clique sur un message pour insérer @pseudo dans la zone de saisie.': 'Double-click a message to insert @username into the chat input.',
        'Double-clic pour @répondre': 'Double-click to @reply',
        'Mentionne rapidement un utilisateur du tchat': 'Quickly mention a chat user',
        'Suivi des réponses et @mentions': 'Reply & @mention thread tracking',
        'Affiche l\'historique de l\'échange au survol d\'une réponse ou @mention et remonte au message parent d\'un clic.': 'Shows conversation history when hovering a reply or @mention and scrolls to the parent message on click.',
        'Suivi de discussion (survol & clic réponses)': 'Thread tracking (hover & click replies)',
        'Aperçu du fil au survol et clic pour remonter au message': 'Preview thread on hover and click to jump to parent message',
        'Afficher les mots censurés (***)': 'Show censored words (***)',
        'Révèle automatiquement les mots masqués par des astérisques violets par le filtre du tchat Twitch.': 'Automatically reveals words masked with purple asterisks by Twitch\'s client-side chat filter.',
        'Démasque les *** violets du filtre de langage Twitch': 'Unmasks purple *** from Twitch\'s profanity filter',
        'Mot démasqué (censuré par Twitch) : ': 'Uncensored word (filtered by Twitch): ',
        'Cacher les badges secondaires': 'Hide secondary badges',
        'Masque les badges Prime, Bits, Gifter et classements.': 'Hides Prime, Bits, Sub Gifter, and leaderboard badges.',
        'Cacher les badges encombrants': 'Hide cluttered badges',
        'Garde uniquement Modérateur, VIP, Broadcaster et Sub': 'Keeps only Moderator, VIP, Broadcaster, and Subscriber badges',
        'Cacher les annonces système': 'Hide system notices',
        'Masque les alertes de Sub, Resub, Subgift et annonces dans le flux du tchat.': 'Hides Sub, Resub, Gift Sub alerts and system notices in chat.',
        'Cacher les alertes système (Subs, Dons)': 'Hide system alerts (Subs, Gifts)',
        'Ne garde que les vrais messages des spectateurs': 'Keeps only actual viewer chat messages',
        'Mots-clés, Bots & Blacklist': 'Keywords, Bots & Blacklist',
        'Surligner mes @mentions & réponses': 'Highlight my @mentions & replies',
        'Surligne automatiquement en rouge tous les messages qui te répondent ou contiennent ton pseudo.': 'Automatically highlights in red any message replying to you or mentioning your username.',
        'Surligner mes @mentions et réponses en rouge': 'Highlight my @mentions & replies in red',
        'Met en rouge (façon BTTV) les messages qui te mentionnent ou te répondent': 'Highlights in red (BTTV-style) messages mentioning or replying to you',
        'Surligner les mots-clés': 'Highlight keywords',
        'Met en évidence les messages contenant tes mots-clés.': 'Highlights messages containing your custom keywords.',
        'Mots-clés surlignés (Highlight)': 'Highlighted keywords',
        'Son de notification': 'Notification sound',
        'Joue un son discret lorsqu\'un message surligné ou une @mention apparaît.': 'Plays a soft sound when a highlighted message or @mention appears.',
        'Son sur mention / mot-clé surligné': 'Sound on mention / highlighted keyword',
        'Alerte sonore douce quand on te mentionne': 'Soft audio alert when you are mentioned',
        'Ajouter un mot à surligner…': 'Add a word to highlight…',
        'Badge [BOT] automatique': 'Automatic [BOT] badge',
        'Ajoute un badge [BOT] aux robots connus (Nightbot, StreamElements, Moobot, Fossabot, Wizebot…).': 'Adds a [BOT] badge to known bots (Nightbot, StreamElements, Moobot, Fossabot, Wizebot…).',
        'Badge [BOT] sur les bots connus': '[BOT] badge on known bots',
        'Identifie Nightbot, StreamElements, Moobot, Wizebot…': 'Identifies Nightbot, StreamElements, Moobot, Wizebot…',
        'Masquer tous les bots': 'Hide all bots',
        'Cache automatiquement tous les messages postés par les bots de modération.': 'Automatically hides all messages posted by moderation bots.',
        'Masquer les messages des bots': 'Hide bot messages',
        'Cache les rappels automatiques des bots': 'Hides automated bot reminders',
        'Filtrer les mots bannis': 'Filter blacklisted words',
        'Masque les messages du tchat contenant ces mots ou pseudos.': 'Hides chat messages containing these words or usernames.',
        'Mots & Pseudos filtrés (Blacklist)': 'Filtered Words & Users (Blacklist)',
        'Ajouter un mot ou bot à masquer…': 'Add a word or bot to hide…',
        'Automatisation': 'Automation',
        'Coffres de points de chaîne auto': 'Auto channel points chests',
        'Clique automatiquement sur les coffres bonus (+50 pts) dès qu\'ils apparaissent.': 'Automatically clicks bonus chests (+50 pts) as soon as they appear.',
        'Réclamer les coffres de points auto': 'Auto-claim channel points chests',
        'Récupère instantanément les bonus +50 pts': 'Instantly claims +50 pts bonus chests',
        'Drops Twitch automatiques': 'Automatic Twitch Drops',
        'Réclame les Drops dès qu\'ils atteignent 100%.': 'Claims Twitch Drops as soon as they reach 100%.',
        'Réclamer les Drops Twitch auto': 'Auto-claim Twitch Drops',
        'Valide automatiquement les Drops terminés': 'Automatically claims completed Drops',
        'Anti-Raid automatique': 'Automatic Anti-Raid',
        'Annule la redirection vers une autre chaîne en fin de stream.': 'Cancels redirection to another channel when the stream ends.',
        'Reste sur la chaîne à la fin du live': 'Stays on the channel when the stream ends',
        'Fermer les bannières du tchat': 'Close chat banners',
        'Replie Hype Train, Sondages, Prédictions et messages épinglés.': 'Collapses Hype Train, Polls, Predictions, and pinned messages.',
        'Fermer bannières (Hype Train, Sondages)': 'Close banners (Hype Train, Polls)',
        'Garde le haut du tchat propre et dégagé': 'Keeps the top of the chat clean and uncluttered',
        'Navigation & Épuration UI': 'Navigation & Clean UI',
        'Aperçu live sans pub au survol': 'Ad-free live preview on hover',
        'Joue le flux vidéo en direct (sans pub via lecteur autoplay VAFT) au survol de la barre latérale.': 'Plays the live video stream (ad-free via VAFT autoplay player) when hovering sidebar channels.',
        'Aperçu vidéo barre latérale (Sans Pub)': 'Sidebar video preview (Ad-Free)',
        'Flux live direct sans pub au survol des chaînes suivies': 'Ad-free live stream when hovering followed channels',
        'Déplier toutes les chaînes suivies': 'Expand all followed channels',
        'Clique automatiquement sur « Afficher plus » dans la barre latérale gauche.': 'Automatically clicks "Show More" in the left sidebar.',
        'Déplier toute la liste des chaînes suivies': 'Expand full followed channels list',
        'Ouvre automatiquement « Afficher plus » à gauche': 'Automatically expands "Show More" on the left',
        'Déplier les chaînes live de l\'accueil': 'Expand homepage live channels',
        'Clique automatiquement sur « Afficher plus » sous « Chaînes live qui pourraient vous plaire » sur la page d\'accueil.': 'Automatically clicks "Show more" under "Live channels we think you’ll like" on the homepage.',
        'Toujours « Afficher plus » sur l\'accueil': 'Always "Show more" on homepage',
        'Déplie automatiquement « Chaînes live qui pourraient vous plaire »': 'Automatically expands "Live channels we think you’ll like"',
        'Cacher les chaînes hors ligne': 'Hide offline channels',
        'Masque les chaînes « Déconnecté(e) » dans la liste des chaînes suivies à gauche.': 'Hides "Offline" channels in the followed channels list on the left.',
        'Cacher les chaînes suivies hors ligne': 'Hide offline followed channels',
        'N\'affiche que les chaînes actuellement en direct à gauche': 'Only shows channels currently live on the left',
        'Cacher « Pour vous » (barre latérale)': 'Hide "For You" (sidebar)',
        'Masque l\'en-tête « Pour vous », « Ouvrir les stories » et « Protégez votre série » au-dessus de tes chaînes suivies.': 'Hides the "For You" header, "Open stories", and "Protect your streak" above your followed channels.',
        'Cacher la section « Pour vous »': 'Hide "For You" section',
        'Masque Stories et Série de visionnage en haut à gauche': 'Hides Stories and Watch Streak at the top-left',
        'Cacher « Jouer sur Luna » (barre latérale)': 'Hide "Play on Luna" (sidebar)',
        'Masque la section Amazon Luna et ses jeux cloud dans la barre latérale gauche.': 'Hides the Amazon Luna section and its cloud games in the left sidebar.',
        'Cacher « Jouer sur Luna »': 'Hide "Play on Luna"',
        'Masque la section de jeux Amazon Luna à gauche': 'Hides the Amazon Luna games section on the left',
        'Cacher chaînes recommandées': 'Hide recommended channels',
        'Masque les sections Recommandé et les extensions vidéo.': 'Hides Recommended sections and video extensions.',
        'Cacher chaînes recommandées & extensions': 'Hide recommended channels & extensions',
        'Ne garde que tes chaînes suivies à gauche': 'Keeps only your followed channels on the left',
        'Masquer des catégories Twitch': 'Hide Twitch categories',
        'Cache les catégories choisies ainsi que tous les streamers qui les diffusent (barre latérale, accueil, parcourir, recherche).': 'Hides selected categories and all streamers broadcasting them (sidebar, home, browse, search).',
        'Masquer des catégories & leurs streams': 'Hide categories & their streams',
        'Cache la catégorie et tous les lives dessus partout sur Twitch': 'Hides the category and all live streams in it across Twitch',
        'Ajouter une catégorie (ex: Grand Theft Auto VI)…': 'Add a category (e.g. Grand Theft Auto VI)…',
        'Cacher l\'offre Twitch Turbo': 'Hide Twitch Turbo offer',
        'Cacher Bits et boutons d\'abonnement': 'Hide Bits and subscribe buttons',
        'Cacher le bandeau promo sous le lecteur': 'Hide promo banner under player',
        'Masque le grand bandeau d\'offre sous le lecteur (SUBtember, etc.).': 'Hides the large offer banner under the player (SUBtember, etc.).',
        'Bannières & carrousel en haut du tchat': 'Top-of-chat promo carousel',
        'Masque le carrousel non fermable sous « Chat du stream » (Offrir un sub, Créer un clip, Classement) sans toucher aux sondages ni prédictions.': 'Hides the permanent carousel below "Stream Chat" (Gift a Sub, Create a Clip, Leaderboard) without affecting polls or predictions.',
        'Cacher le carrousel promo du tchat': 'Hide chat promo carousel',
        'Masque Offrir un sub, Créer un clip et Classement en haut du tchat': 'Hides Gift Sub, Create a Clip, and Leaderboard at the top of chat',
        'Aperçu Global': 'Global Overview',
        'Temps visionné': 'Watch time',
        'Data échangée': 'Data transferred',
        'Pubs évitées': 'Ads avoided',
        'Points bonus': 'Bonus points',
        'Ouvrir le Dashboard Complet': 'Open Full Dashboard',
        'Collecte & Sauvegarde': 'Collection & Backup',
        'Collecter les statistiques': 'Collect statistics',
        'Réseau & Proxys': 'Network & Proxies',
        'Fallback automatique sur Twitch': 'Automatic fallback to Twitch',
        'Évite l\'écran noir si tous les proxys tombent': 'Prevents a black screen if all proxies go down',
        'Préférences & Sauvegarde': 'Preferences & Backup',
        'Infobulles d\'aide au survol': 'Hover help tooltips',
        'Langue de l\'interface': 'Interface language',
        'Exporter': 'Export',
        'Importer': 'Import',
        'Reset': 'Reset'
    };

    var UI_FR = {};
    Object.keys(UI_EN).forEach(function (fr) {
        if (UI_EN[fr] !== fr) {
            UI_FR[UI_EN[fr]] = fr;
        }
    });

    var I18N_ATTRS = ['data-tp9-tip', 'data-tp9-tip-sub', 'placeholder', 'aria-label'];

    // Une valeur (texte ou attribut) dans la langue voulue. « state »
    // retient les deux versions ; il est oublié si le code a réécrit
    // la valeur entre-temps.
    function i18nValue(value, state, en) {
        if (state && value !== state.fr && value !== state.en) {
            state = null;
        }
        if (!state) {
            var key = value.replace(/\s+/g, ' ').trim();
            var other = en ? UI_EN[key] : UI_FR[key];
            if (!other) {
                return null;
            }
            var swapped = value.match(/^\s*/)[0] + other + value.match(/\s*$/)[0];
            state = en ? { fr: value, en: swapped } : { fr: swapped, en: value };
        }
        return state;
    }

    function translateStatic(root) {
        if (!root) {
            return;
        }
        var en = uiLang() === 'en';
        // data-tp9-raw : noms de chaînes, messages de logs… jamais
        // traduits, même s'ils tombent sur un mot du dictionnaire.
        var walker = document.createTreeWalker(root, 5, {
            acceptNode: function (n) {
                return n.nodeType === 1
                    ? (n.hasAttribute('data-tp9-raw') ? 2 : 3)
                    : 1;
            }
        });
        var node;
        while ((node = walker.nextNode())) {
            var state = i18nValue(node.nodeValue, node.__tp9i18n, en);
            if (!state) {
                continue;
            }
            node.__tp9i18n = state;
            var want = en ? state.en : state.fr;
            if (node.nodeValue !== want) {
                node.nodeValue = want;
            }
        }
        root.querySelectorAll('[data-tp9-tip],[data-tp9-tip-sub],[placeholder],[aria-label]').forEach(function (el) {
            if (el.closest('[data-tp9-raw]')) {
                return;
            }
            I18N_ATTRS.forEach(function (name) {
                var value = el.getAttribute(name);
                if (!value) {
                    return;
                }
                el.__tp9i18nAttr = el.__tp9i18nAttr || {};
                var state = i18nValue(value, el.__tp9i18nAttr[name], en);
                if (!state) {
                    return;
                }
                el.__tp9i18nAttr[name] = state;
                var want = en ? state.en : state.fr;
                if (value !== want) {
                    el.setAttribute(name, want);
                }
            });
        });
    }

    // Icônes du menu : dessinées, pour rendre pareil partout (un emoji
    // change d'aspect selon le système).
    function tp9Icon(size, paths) {
        return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none"' +
            ' stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"' +
            ' aria-hidden="true">' + paths + '</svg>';
    }

    function tp9OptIcon(paths) {
        return '<span class="tp9-opt-ico" aria-hidden="true">' + tp9Icon(14, paths) + '</span>';
    }

    var TP9_ICON_PATHS = {
        shield: '<path d="M12 3l7 3v5c0 5-3 8-7 10c-4-2-7-5-7-10V6z"/>',
        chart: '<path d="M5 20V10"/><path d="M12 20V4"/><path d="M19 20v-7"/>',
        gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
        close: '<path d="M6 6l12 12"/><path d="M18 6L6 18"/>',
        back: '<path d="M15 6l-6 6l6 6"/>',
        globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c3 3 3 15 0 18"/><path d="M12 3c-3 3-3 15 0 18"/>',
        power: '<path d="M12 3v9"/><path d="M6.3 7a8 8 0 1 0 11.4 0"/>',
        search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
        plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
        caret: '<path d="M6 9l6 6l6-6"/>',
        flask: '<path d="M9 3h6"/><path d="M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3"/>',
        up: '<path d="M12 19V5"/><path d="M6 11l6-6l6 6"/>',
        down: '<path d="M12 5v14"/><path d="M6 13l6 6l6-6"/>',
        unlock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/>',
        // Icônes de navigation et d'options du menu
        navPlayer: '<rect x="2" y="4" width="20" height="16" rx="2.5"/><polygon points="10 9 15 12 10 15 10 9"/>',
        navEmote: '<circle cx="12" cy="12" r="9"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/>',
        navChat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
        navAuto: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
        speaker: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>',
        proxyAds: '<path d="M12 2l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V5z"/><path d="M13 7l-3 5h4l-3 5"/>',
        userVol: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M18 8a3 3 0 0 1 0 6"/><path d="M21 5.5a6.5 6.5 0 0 1 0 11"/>',
        audioBoost: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><polygon points="18 5 14 12 18 12 16 19 21 11 17 11 18 5"/>',
        audioNorm: '<path d="M4 10v4"/><path d="M8 6v12"/><path d="M12 3v18"/><path d="M16 7v10"/><path d="M20 10v4"/>',
        mouseWheel: '<rect x="6" y="3" width="12" height="18" rx="6"/><line x1="12" y1="7" x2="12" y2="11"/>',
        wheelStep: '<line x1="4" y1="8" x2="20" y2="8"/><line x1="4" y1="16" x2="20" y2="16"/><circle cx="9" cy="8" r="2.5"/><circle cx="15" cy="16" r="2.5"/>',
        dvr: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><polygon points="10 9 16 12 10 15 10 9"/>',
        hdQuality: '<rect x="2" y="4" width="20" height="14" rx="2"/><path d="M8 21h8"/><path d="M12 18v3"/><path d="M7.5 9v4"/><path d="M10.5 9v4"/><path d="M7.5 11h3"/><path d="M13.5 9h2a2 2 0 0 1 0 4h-2V9z"/>',
        theater: '<rect x="2" y="5" width="20" height="14" rx="2"/><line x1="16.5" y1="5" x2="16.5" y2="19"/>',
        cameraPip: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
        vodUnlock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>',
        vodAudio: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
        vodHistoryOff: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/><line x1="2" y1="2" x2="22" y2="22"/>',
        pauseCircle: '<circle cx="12" cy="12" r="9"/><line x1="10" y1="9" x2="10" y2="15"/><line x1="14" y1="9" x2="14" y2="15"/>',
        autoplayOffline: '<rect x="2" y="4" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="18" x2="12" y2="21"/><line x1="10" y1="8.5" x2="10" y2="13.5"/><line x1="14" y1="8.5" x2="14" y2="13.5"/>',
        autoplayVod: '<rect x="2" y="4" width="20" height="16" rx="2"/><line x1="6" y1="4" x2="6" y2="20"/><line x1="18" y1="4" x2="18" y2="20"/><line x1="10.5" y1="9" x2="10.5" y2="15"/><line x1="13.5" y1="9" x2="13.5" y2="15"/>',
        emoteSparkles: '<path d="M12 3l1.9 5.8a2 2 0 0 0 1.3 1.3L21 12l-5.8 1.9a2 2 0 0 0-1.3 1.3L12 21l-1.9-5.8a2 2 0 0 0-1.3-1.3L3 12l5.8-1.9a2 2 0 0 0 1.3-1.3L12 3z"/>',
        emoteGif: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M7 4v16"/><path d="M17 4v16"/><polygon points="10 9 15 12 10 15 10 9"/>',
        emoteLayers: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 12 12 17 22 12"/><polyline points="2 17 12 22 22 17"/>',
        emoteGrid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/>',
        tabKey: '<path d="M4 12h12"/><polyline points="11 7 16 12 11 17"/><line x1="20" y1="6" x2="20" y2="18"/>',
        colonPopup: '<circle cx="4.5" cy="9" r="1.3" fill="currentColor"/><circle cx="4.5" cy="15" r="1.3" fill="currentColor"/><rect x="8.5" y="5" width="12.5" height="14" rx="2"/><line x1="11.5" y1="9.5" x2="18" y2="9.5"/><line x1="11.5" y1="14" x2="16" y2="14"/>',
        zoomIn: '<circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/>',
        maximize: '<polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/>',
        splitChat: '<rect x="3" y="4" width="18" height="4" rx="1"/><rect x="3" y="10" width="18" height="4" rx="1" fill="currentColor" fill-opacity="0.3"/><rect x="3" y="16" width="18" height="4" rx="1"/>',
        chatLeft: '<rect x="3" y="4" width="18" height="16" rx="2"/><line x1="9" y1="4" x2="9" y2="20"/>',
        reverseChat: '<path d="M7 4v16"/><polyline points="3 8 7 4 11 8"/><path d="M17 20V4"/><polyline points="13 16 17 20 21 16"/>',
        anonGhost: '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/>',
        crownRole: '<path d="M3 19h18"/><path d="M4 15l-1-9 5 4 4-6 4 6 5-4-1 9H4z"/>',
        clockTs: '<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 15"/>',
        trashRestore: '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
        contrastSun: '<circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/>',
        antiSpam: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 16V6a2 2 0 0 1 2-2h10"/>',
        slowChat: '<path d="M12 14l3.5-3.5"/><path d="M20.3 18A9 9 0 1 0 3.7 18"/><line x1="6" y1="18" x2="18" y2="18"/><circle cx="12" cy="14" r="1.2"/>',
        hoverPause: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
        historyUp: '<circle cx="12" cy="12" r="9"/><polyline points="8 12 12 8 16 12"/><line x1="12" y1="16" x2="12" y2="8"/>',
        atReply: '<circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-3.92 7.94"/>',
        replyThread: '<polyline points="9 14 4 9 9 4"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/>',
        mentionRed: '<circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-3.92 7.94"/><circle cx="19" cy="5" r="2.6" fill="#ff3b30" stroke="none"/>',
        uncensorEye: '<path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"/><circle cx="12" cy="12" r="3"/>',
        badgeOff: '<path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/><line x1="2" y1="22" x2="22" y2="2"/>',
        bellOff: '<path d="M13.73 21a2 2 0 0 1-3.46 0"/><path d="M18.63 13A17.89 17.89 0 0 1 18 8"/><path d="M6.26 6.26A5.86 5.86 0 0 0 6 8c0 7-3 9-3 9h14"/><path d="M18 8a6 6 0 0 0-9.33-5"/><line x1="1" y1="1" x2="23" y2="23"/>',
        highlightKw: '<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>',
        bellRing: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
        botBadge: '<rect x="3" y="8" width="18" height="12" rx="2"/><path d="M12 2v6"/><circle cx="9" cy="14" r="1"/><circle cx="15" cy="14" r="1"/><path d="M8 2h8"/>',
        botHide: '<rect x="3" y="8" width="18" height="12" rx="2"/><path d="M12 2v6"/><line x1="2" y1="2" x2="22" y2="22"/>',
        blacklistBan: '<circle cx="12" cy="12" r="9"/><line x1="5.7" y1="5.7" x2="18.3" y2="18.3"/>',
        chestPoints: '<polyline points="20 12 20 22 4 22 4 12"/><rect x="2" y="7" width="20" height="5"/><line x1="12" y1="22" x2="12" y2="7"/><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"/><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"/>',
        trophyDrops: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2z"/>',
        antiRaid: '<path d="M12 2l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V5z"/><line x1="9.5" y1="9.5" x2="14.5" y2="14.5"/><line x1="14.5" y1="9.5" x2="9.5" y2="14.5"/>',
        closeBanners: '<rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><polyline points="9 15 12 12 15 15"/>',
        sidebarPreview: '<rect x="2" y="4" width="20" height="16" rx="2"/><line x1="8" y1="4" x2="8" y2="20"/><polygon points="13 9 18 12 13 15 13 9"/>',
        expandSidebar: '<polyline points="7 13 12 18 17 13"/><polyline points="7 6 12 11 17 6"/>',
        expandHomeLive: '<rect x="3" y="3" width="8" height="6" rx="1.2"/><rect x="13" y="3" width="8" height="6" rx="1.2"/><polyline points="7 14 12 19 17 14"/>',
        hideOffline: '<path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="18" y1="8" x2="23" y2="13"/><line x1="23" y1="8" x2="18" y2="13"/>',
        hideForYou: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5"/><line x1="2" y1="2" x2="22" y2="22"/>',
        hideLuna: '<polygon points="12 4 4.5 18 19.5 18"/><line x1="2" y1="2" x2="22" y2="22"/>',
        hideRecom: '<circle cx="12" cy="12" r="9"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/><line x1="2" y1="2" x2="22" y2="22"/>',
        hideCategory: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="8" rx="1.5"/><rect x="3" y="15" width="7" height="6" rx="1.5"/><circle cx="17.5" cy="17.5" r="3.5"/><line x1="15" y1="15" x2="20" y2="20"/>',
        hideTurbo: '<polyline points="12.41 6.75 13 2 10.57 4.92"/><polyline points="18.57 12.91 21 10 15.66 10"/><polyline points="8 8 3 14 12 14 11 22 16 16"/><line x1="1" y1="1" x2="23" y2="23"/>',
        hideSubs: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/><line x1="2" y1="2" x2="22" y2="22"/>',
        hidePromo: '<rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="15" x2="21" y2="15"/><line x1="2" y1="2" x2="22" y2="22"/>',
        hideChatCarousel: '<rect x="5" y="5" width="14" height="14" rx="2"/><polyline points="3 9.5 1 12 3 14.5"/><polyline points="21 9.5 23 12 21 14.5"/><line x1="2" y1="2" x2="22" y2="22"/>',
        autoBackup: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/>',
        fallback: '<polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>',
        tooltips: '<circle cx="12" cy="12" r="9"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>'
    };

    // Drapeaux dessinés (Windows n'affiche pas les emojis drapeaux).
    var LANG_FLAGS_HTML =
        '<span class="tp9-lang">' +
            '<button type="button" class="tp9-lang-btn" data-lang="fr" data-tp9-tip="Français" aria-label="Français">' +
                '<svg viewBox="0 0 3 2" width="18" height="12" aria-hidden="true">' +
                    '<rect width="1" height="2" fill="#0055A4"/>' +
                    '<rect x="1" width="1" height="2" fill="#fff"/>' +
                    '<rect x="2" width="1" height="2" fill="#EF4135"/>' +
                '</svg>' +
            '</button>' +
            '<button type="button" class="tp9-lang-btn" data-lang="en" data-tp9-tip="English" aria-label="English">' +
                '<svg viewBox="0 0 60 30" width="18" height="12" preserveAspectRatio="none" aria-hidden="true">' +
                    '<clipPath id="tp9-uk-clip"><path d="M30,15 h30 v15 z v15 h-30 z h-30 v-15 z v-15 h30 z"/></clipPath>' +
                    '<path d="M0,0 v30 h60 v-30 z" fill="#012169"/>' +
                    '<path d="M0,0 L60,30 M60,0 L0,30" stroke="#fff" stroke-width="6"/>' +
                    '<path d="M0,0 L60,30 M60,0 L0,30" clip-path="url(#tp9-uk-clip)" stroke="#C8102E" stroke-width="4"/>' +
                    '<path d="M30,0 v30 M0,15 h60" stroke="#fff" stroke-width="10"/>' +
                    '<path d="M30,0 v30 M0,15 h60" stroke="#C8102E" stroke-width="6"/>' +
                '</svg>' +
            '</button>' +
        '</span>';

    function syncLangFlags() {
        var lang = uiLang();
        [dashboard, statsDashboard].forEach(function (root) {
            if (!root) {
                return;
            }
            root.querySelectorAll('.tp9-lang-btn').forEach(function (button) {
                var on = button.getAttribute('data-lang') === lang;
                button.classList.toggle('tp9-lang-on', on);
                button.setAttribute('aria-pressed', on ? 'true' : 'false');
            });
        });
    }

    // Tout ce qui est à l'écran repasse dans la langue choisie.
    function applyLanguage() {
        if (typeof hideTooltip === 'function') {
            hideTooltip();
        }
        if (dashboardButton) {
            dashboardButton.dataset.tp9TipSub = tt('Alt + P pour ouvrir ou fermer', 'Alt + P to open or close');
        }
        if (dashboard) {
            renderDashboard();
            renderAdblockStats();
            updateActiveProxyDisplay();
            updateBackupUI();
            updateUpdateUI();
        }
        if (dvrNativeBar) {
            translateStatic(dvrNativeBar);
        }
        if (dvrNativeInfo) {
            translateStatic(dvrNativeInfo);
        }
        if (dvrFallbackGroup) {
            translateStatic(dvrFallbackGroup);
            var fbPlay = dvrFallbackGroup.querySelector('.tp9dvr-fb-play');
            if (fbPlay) {
                fbPlay.removeAttribute('data-tp9-tip');
            }
        }
        if (dvrOverlay) {
            dvrRefreshControls();
            var openMenu = dvrSettingsMenu();
            if (openMenu && openMenu.classList.contains('tp9dvr-menu-on')) {
                dvrRenderSettingsMenu();
            }
            dvrCloseSpeedMenu();
        }
        if (spBadge) {
            spRenderBadge();
        }
        if (statsDashboard) {
            translateStatic(statsDashboard);
            syncLangFlags();
            if (statsDashboardVisible) {
                renderStatsDashboard();
            }
        }
        if (chatHistoryModal && chatHistoryModal.style.display === 'flex') {
            hideChatHistoryModal();
        }
    }

    function setLanguage(lang) {
        if (lang !== 'fr' && lang !== 'en') {
            return;
        }
        // L'onglet dashboard ne lit aucun stream : sa copie des
        // réglages peut dater de son ouverture.
        if (typeof isDashboardOnlyTab !== 'undefined' && isDashboardOnlyTab) {
            pageConfig = loadConfig();
        }
        pageConfig.lang = lang;
        saveConfig(pageConfig);
        applyLanguage();
    }

    var HOST_EN = {
        'Russie': 'Russia', 'Bulgarie': 'Bulgaria', 'Allemagne': 'Germany', 'Pays-Bas': 'Netherlands',
        'Royaume-Uni': 'United Kingdom', 'États-Unis': 'United States', 'Suède': 'Sweden', 'Pologne': 'Poland',
        'Turquie': 'Turkey', 'Espagne': 'Spain', 'Italie': 'Italy', 'Suisse': 'Switzerland', 'Finlande': 'Finland',
        'Roumanie': 'Romania', 'Autriche': 'Austria', 'Belgique': 'Belgium', 'Japon': 'Japan', 'Brésil': 'Brazil',
        'Singapour': 'Singapore', 'Inde': 'India', 'Australie': 'Australia', 'Canada': 'Canada'
    };

    function proxyHostLabel(meta) {
        if (uiLang() !== 'en') {
            return meta.host;
        }
        return meta.host.replace(/[A-Za-zÀ-ÿ-]+/g, function (word) {
            return HOST_EN[word] || word;
        });
    }

    var PROXY_REGION_META = {
        eu: { icon: '🇪🇺', accent: '#4fc3f7', label: 'Europe', labelEn: 'Europe' },
        na: { icon: '🇺🇸', accent: '#ff9d4d', label: 'Amérique du Nord', labelEn: 'North America' },
        as: { icon: '🌏', accent: '#00d084', label: 'Asie', labelEn: 'Asia' },
        sa: { icon: '🌎', accent: '#ff8fd6', label: 'Amérique du Sud', labelEn: 'South America' }
    };

    // La région d'un relais ne se devine plus : elle est déclarée.
    //
    // L'ancienne version la déduisait du suffixe de l'id, et se
    // trompait sur deux relais : lb-sa est à New York et sert du CDN
    // nord-américain, as.luminous.dev est au Kazakhstan mais sert du
    // CDN européen. Un nom d'hôte ne prouve rien.
    //
    // Deux champs parce qu'il y a deux faits, et qu'ils ne sont pas
    // toujours d'accord :
    //
    //   cdn  — le CDN Twitch attaqué, donc d'où le flux sort vraiment.
    //          C'est lui qui donne le drapeau, la couleur et le groupe.
    //   host — le pays où le relais est hébergé, donc à qui TA connexion
    //          parle, et ce qui explique une latence inattendue. null
    //          quand le fournisseur répartit sur plusieurs pays.
    var PROXY_META = {
        'luminous-eu':  { cdn: 'eu', host: '🇷🇺 Russie' },
        'luminous-eu2': { cdn: 'eu', host: '🇺🇦 Ukraine' },
        'luminous-eu3': { cdn: 'eu', host: '🇧🇬 Bulgarie' },
        'luminous-as':  { cdn: 'eu', host: '🇰🇿 Kazakhstan' },
        'perfprod-eu':  { cdn: 'eu', host: null },
        'perfprod-eu2': { cdn: 'eu', host: null },
        'perfprod-eu3': { cdn: 'eu', host: '🇷🇺 Russie' },
        'perfprod-eu4': { cdn: 'eu', host: null },
        'perfprod-eu5': { cdn: 'eu', host: null },
        'perfprod-na':  { cdn: 'na', host: '🇺🇸 Phoenix (Arizona)' },
        'perfprod-as':  { cdn: 'as', host: null },
        'perfprod-sa':  { cdn: 'na', host: '🇺🇸 New York' }
    };

    // Un relais absent de la table (Nadeko, ou un proxy perso) n'a
    // pas de région : il garde son 📡 générique plutôt qu'un drapeau
    // inventé.
    function getProxyRegion(proxy) {
        var meta = PROXY_META[proxy.id];

        return meta ? meta.cdn : null;
    }

    // Infobulle posée sur la pastille de région, dans le menu comme
    // dans le tableau du dashboard : un drapeau seul ne peut pas dire
    // les deux faits à la fois.
    function getProxyTipAttrs(proxy) {
        var meta = PROXY_META[proxy.id];

        if (!meta) {
            return '';
        }

        var region = PROXY_REGION_META[meta.cdn];

        return (
            ' data-tp9-tip-info data-tp9-tip="' +
            escapeHTML(
                meta.host
                    ? tt('Hébergé en ', 'Hosted in ') + proxyHostLabel(meta)
                    : tt('Hébergement réparti sur plusieurs pays', 'Hosting spread over several countries')
            ) +
            '" data-tp9-tip-sub="' +
            escapeHTML(
                tt(
                    'Flux servi par le CDN Twitch ' + (region ? region.label : '?') + " — c'est lui qui donne la région.",
                    'Stream served by the Twitch ' + (region ? region.labelEn : '?') + ' CDN, which sets the region.'
                )
            ) +
            '"'
        );
    }

    function getProxyIcon(proxy) {
        if (proxy.custom) {
            return '⚙️';
        }

        var region = getProxyRegion(proxy);

        return (region && PROXY_REGION_META[region].icon) || '📡';
    }

    function getProxyAccent(proxy) {
        if (proxy.custom) {
            return '#bf94ff';
        }

        var region = getProxyRegion(proxy);

        return (region && PROXY_REGION_META[region].accent) || '#9147ff';
    }

    // Le liseré gauche d'une ligne de proxy porte désormais son
    // ÉTAT, et non plus sa région : celle-ci était déjà dite trois
    // fois (le groupe, le drapeau, la couleur de l'avatar), tandis
    // que l'état n'était lisible qu'en lisant le texte de chaque
    // pastille, ligne par ligne.
    //
    // Quatre couleurs, pas une de plus : pas de nuance selon la
    // latence, car l'ambre sert déjà à la quarantaine et deux sens
    // pour une même couleur rendraient la lecture ambiguë.
    function getProxyHealthColor(proxy) {
        if (proxy.quarantine) {
            return '#ffcf7a';
        }

        // Décoché : il ne court pas, il n'a donc aucun état à
        // signaler — même gris que « jamais testé ».
        if (!proxy.enabled || !proxy.lastTest) {
            return '#6b6b73';
        }

        if (proxy.lastTest.ok) {
            return '#00d084';
        }

        if (
            proxy.lastTest.status === 403 &&
            typeof isChannelProxy403 === 'function' &&
            isChannelProxy403(getTestChannel())
        ) {
            return '#ffcf7a';
        }

        return '#ff6b6b';
    }

    // Construit un objet config valide (proxys fusionnés avec les
    // défauts, champs validés) à partir d'un objet arbitraire —
    // utilisé à la fois pour charger depuis localStorage et pour
    // l'import d'un fichier JSON exporté.
    // ------------------------------------------------------------
    // RETOUR ARRIÈRE (DVR)
    // ------------------------------------------------------------
    //
    // Les crans du curseur de profondeur. Une plage libre de 30 s
    // à 30 min n'aurait aucun intérêt : personne ne règle un
    // buffer à 7 min 20. Des crans donnent en prime une étiquette
    // lisible et une estimation mémoire stable.
    // Pas du volume à la molette, en %. Réglé dans les réglages du
    // lecteur custom.
    var WHEEL_VOLUME_STEPS = [1, 2, 5, 10];

    var DVR_BUFFER_STEPS = [
        30, 60, 120, 180, 300, 600, 900, 1200, 1800
    ];

    var DEFAULT_DVR_BUFFER_SECONDS = 180;

    // Débit de repli quand rien n'a encore été mesuré : le
    // 1080p60 de Twitch tourne autour de 6,2 Mbps (relevé sur un
    // master playlist réel), soit ~775 Ko/s.
    var DVR_FALLBACK_BYTES_PER_SECOND = 775000;

    // Sert autant aux crans du curseur (qui tombent juste) qu'a la
    // profondeur REELLEMENT en memoire, qui elle ne tombe jamais
    // juste : 256 s donnait « 4.266666666666667 min ».
    function dvrBufferLabel(seconds) {
        var total = Math.round(seconds || 0);

        if (total < 60) {
            return total + ' s';
        }

        var minutes = Math.floor(total / 60);
        var rest = total % 60;

        if (!rest) {
            return minutes + ' min';
        }

        return minutes + ' min ' + rest + ' s';
    }

    // Une URL de relais valide : http(s), et {channel} dedans. Le
    // formulaire d'ajout le vérifiait, l'import non — n'importe quel
    // javascript:... ou data:... passait.
    function isProxyURLValid(url) {
        if (
            typeof url !== 'string' ||
            url.indexOf('{channel}') === -1
        ) {
            return false;
        }

        try {

            // {channel} est remplacé le temps du contrôle seulement :
            // le proxy enregistré le conserve.
            var parsed = new URL(
                url.replace('{channel}', 'testchannel')
            );

            return (
                parsed.protocol === 'http:' ||
                parsed.protocol === 'https:'
            );
        } catch (e) {
            return false;
        }
    }

    function buildConfigFromParsed(parsed) {
        var config = {
            proxies: DEFAULT_PROXIES.map(
                createDefaultProxy
            ),
            fallback: true,
            timeout: DEFAULT_TIMEOUT,
            cacheDelay: DEFAULT_CACHE_DELAY,
            cacheDelayV2: true,
            keepQualityInBackground: true,
            autoBackupStats: true,
            dvrChannels: {},
            dvrBufferSeconds: DEFAULT_DVR_BUFFER_SECONDS,
            statsEnabled: true,
            dvrAutoNoVod: false,
            wheelVolumeStep: 1,
            audioNormalize: false,
            customPlayer: true,
            hideTwitchTurbo: false,
            proxiesEnabled: false,
            proxyAdsOnly: false,
            swapPlus: true,
            experimentalVodAdblock: false,
            showVodChatSyncBadge: false,
            scriptOff: false,
            hideTwitchSubButtons: false,
            hideTwitchPromo: false,
            hideChatCarousel: false,
            detailedLogs: false,
            tooltips: true,
            lang: 'auto',
            perStreamerVolume: true,
            wheelVolumeLock: true,
            audioBoost: false,
            playerTools: true,
            vodSubOnlyBypass: true,
            vodAudioRecovery: true,
            noLiveVodResume: false,
            noHomeAutoplay: false,
            noOfflineAutoplay: false,
            noVodAutoplay: false,
            bttvEmotes: true,
            stvEmotes: true,
            gifEmotes: true,
            zeroWidthEmotes: true,
            emoteMenu: true,
            tabComplete: true,
            colonAutocomplete: true,
            emoteHover: true,
            bigEmotes: false,
            splitChat: true,
            chatOnLeft: false,
            reverseChat: false,
            anonChat: false,
            roleHighlights: true,
            highlightSound: false,
            chatTimestamps: false,
            botBadges: true,
            hideBots: false,
            hideChatNotices: false,
            showDeleted: true,
            uncensorChat: true,
            readableColors: true,
            antiSpam: true,
            slowChat: false,
            slowChatRate: 2,
            hoverPause: true,
            hoverPauseMode: 'always',
            upArrowHistory: true,
            dblClickReply: false,
            replyThreadNav: true,
            hideBadges: false,
            highlightMentions: true,
            highlightKeywords: true,
            blacklistKeywords: true,
            autoPoints: true,
            autoDrops: true,
            antiRaid: false,
            closeBanners: false,
            sidebarPreview: true,
            autoExpandSidebar: false,
            autoExpandHomeLive: false,
            hideOfflineChannels: false,
            hideForYou: false,
            hideLuna: false,
            hideRecom: false,
            hideCategories: true,
            channelVolumes: {},
            lastGlobalVolume: null,
            splitChatColor: '#9147ff',
            highlightColor: '#9147ff',
            frequentEmotes: [],
            favoriteEmotes: [],
            highlightWords: [],
            blacklistWords: [],
            blockedCategories: [],
            blockedCategoryMeta: {}
        };

        if (!parsed || typeof parsed !== 'object') {
            return config;
        }

        if (Array.isArray(parsed.proxies)) {
            var ordered = [];

            parsed.proxies.forEach(
                function (savedProxy) {
                    if (!savedProxy || !savedProxy.id) {
                        return;
                    }

                    var original =
                        DEFAULT_PROXIES.find(
                            function (p) {
                                return (
                                    p.id ===
                                    savedProxy.id
                                );
                            }
                        );

                    // ------------------------------------------------
                    // Proxy par défaut
                    // ------------------------------------------------

                    if (original) {
                        ordered.push({
                            id: original.id,

                            name: original.name,

                            url: original.url,

                            enabled:
                                !!savedProxy.enabled,

                            lastTest:
                                savedProxy.lastTest ||
                                null,

                            quarantine:
                                savedProxy.quarantine ||
                                null,

                            quarantineProtectedUntil:
                                savedProxy.quarantineProtectedUntil ||
                                0
                        });

                        return;
                    }

                    // ------------------------------------------------
                    // Proxy personnalisé
                    // ------------------------------------------------

                    if (savedProxy.name && isProxyURLValid(savedProxy.url)) {
                        ordered.push({
                            id:
                                savedProxy.id,

                            name:
                                savedProxy.name,

                            url:
                                savedProxy.url,

                            enabled:
                                savedProxy.enabled !== false,

                            custom:
                                true,

                            lastTest:
                                savedProxy.lastTest ||
                                null,

                            quarantine:
                                savedProxy.quarantine ||
                                null,

                            quarantineProtectedUntil:
                                savedProxy.quarantineProtectedUntil ||
                                0
                        });
                    }
                }
            );

            // ------------------------------------------------
            // Ajoute les nouveaux proxys par défaut absents
            // ------------------------------------------------

            DEFAULT_PROXIES.forEach(
                function (original) {
                    var exists =
                        ordered.some(
                            function (p) {
                                return (
                                    p.id ===
                                    original.id
                                );
                            }
                        );

                    if (!exists) {
                        ordered.push(createDefaultProxy(original)
                        );
                    }
                }
            );

            config.proxies = ordered;
        }

        if (typeof parsed.fallback === 'boolean') {
            config.fallback = parsed.fallback;
        }

        if (typeof parsed.timeout === 'number' && parsed.timeout >= 1000 && parsed.timeout <= 30000) {
            config.timeout = parsed.timeout;
        }

        if (
            typeof parsed.cacheDelay ===
            'number' &&
            parsed.cacheDelay >= 1 &&
            parsed.cacheDelay <= 180
        ) {
            config.cacheDelay = parsed.cacheDelay;

            // L'ancien défaut (5 min) passe au nouveau (1 h), une
            // seule fois : un 5 min choisi après coup est gardé.
            if (parsed.cacheDelay === 5 && parsed.cacheDelayV2 !== true) {
                config.cacheDelay = DEFAULT_CACHE_DELAY;
            }
        }

        if (typeof parsed.keepQualityInBackground === 'boolean') {
            config.keepQualityInBackground = parsed.keepQualityInBackground;
        }

        if (typeof parsed.autoBackupStats === 'boolean') {
            config.autoBackupStats = parsed.autoBackupStats;
        }

        [
            'statsEnabled', 'customPlayer', 'hideTwitchTurbo', 'hideTwitchSubButtons',
            'hideTwitchPromo', 'hideChatCarousel', 'proxiesEnabled', 'proxyAdsOnly', 'swapPlus', 'experimentalVodAdblock', 'showVodChatSyncBadge', 'scriptOff',
            'dvrAutoNoVod', 'audioNormalize', 'detailedLogs', 'tooltips',
            'perStreamerVolume', 'wheelVolumeLock', 'audioBoost',
            'playerTools', 'vodSubOnlyBypass', 'vodAudioRecovery', 'noLiveVodResume', 'noHomeAutoplay', 'noOfflineAutoplay', 'noVodAutoplay', 'bttvEmotes', 'stvEmotes',
            'gifEmotes', 'zeroWidthEmotes', 'emoteMenu', 'tabComplete',
            'colonAutocomplete', 'emoteHover', 'bigEmotes', 'splitChat',
            'chatOnLeft', 'reverseChat', 'anonChat', 'roleHighlights',
            'highlightSound', 'chatTimestamps', 'botBadges', 'hideBots',
            'hideChatNotices', 'showDeleted', 'uncensorChat', 'readableColors', 'antiSpam',
            'slowChat', 'hoverPause', 'upArrowHistory', 'dblClickReply', 'replyThreadNav', 'hideBadges',
            'highlightMentions', 'highlightKeywords', 'blacklistKeywords', 'autoPoints', 'autoDrops',
            'antiRaid', 'closeBanners', 'sidebarPreview', 'autoExpandSidebar', 'autoExpandHomeLive',
            'hideOfflineChannels', 'hideForYou', 'hideLuna', 'hideRecom', 'hideCategories'
        ].forEach(
            function (key) {
                if (typeof parsed[key] === 'boolean') {
                    config[key] = parsed[key];
                }
            }
        );

        if (parsed.channelVolumes && typeof parsed.channelVolumes === 'object') {
            Object.keys(parsed.channelVolumes).forEach(function (ch) {
                var val = Number(parsed.channelVolumes[ch]);
                if (Number.isFinite(val) && val >= 0 && val <= 2) {
                    config.channelVolumes[ch.toLowerCase()] = Math.round(val * 1000) / 1000;
                }
            });
        }

        if (typeof parsed.lastGlobalVolume === 'number' && Number.isFinite(parsed.lastGlobalVolume) && parsed.lastGlobalVolume >= 0 && parsed.lastGlobalVolume <= 2) {
            config.lastGlobalVolume = Math.round(parsed.lastGlobalVolume * 1000) / 1000;
        }

        if (parsed.slowChatRate !== undefined) {
            var parsedRate = Number(parsed.slowChatRate);
            if (parsedRate === 1 || parsedRate === 2 || parsedRate === 4 || parsedRate === 6) {
                config.slowChatRate = parsedRate;
            }
        }

        if (parsed.hoverPauseMode === 'always' || parsed.hoverPauseMode === 'keep') {
            config.hoverPauseMode = parsed.hoverPauseMode;
        }

        ['frequentEmotes', 'favoriteEmotes', 'highlightWords', 'blacklistWords', 'blockedCategories'].forEach(function (arrKey) {
            if (Array.isArray(parsed[arrKey])) {
                config[arrKey] = parsed[arrKey].filter(function (x) {
                    return typeof x === 'string' && x.trim().length > 0;
                }).slice(0, 200);
            }
        });

        if (parsed.blockedCategoryMeta && typeof parsed.blockedCategoryMeta === 'object') {
            var metaKeys = Object.keys(parsed.blockedCategoryMeta).slice(0, 200);
            metaKeys.forEach(function (mk) {
                var entry = parsed.blockedCategoryMeta[mk];
                if (!entry || typeof entry !== 'object') return;
                var cleanSlug = typeof entry.slug === 'string' ? entry.slug.trim().toLowerCase() : '';
                var cleanName = typeof entry.name === 'string' ? entry.name.trim() : '';
                var cleanDisp = typeof entry.displayName === 'string' ? entry.displayName.trim() : '';
                if (cleanSlug || cleanName || cleanDisp) {
                    config.blockedCategoryMeta[mk] = {
                        slug: cleanSlug,
                        name: cleanName,
                        displayName: cleanDisp
                    };
                }
            });
        }

        ['splitChatColor', 'highlightColor'].forEach(function (colKey) {
            if (typeof parsed[colKey] === 'string' && /^#[0-9a-fA-F]{6}$/.test(parsed[colKey])) {
                config[colKey] = parsed[colKey].toLowerCase();
            }
        });

        if (parsed.lang === 'fr' || parsed.lang === 'en' || parsed.lang === 'auto') {
            config.lang = parsed.lang;
        }

        // Une chaine absente de la table n'enregistre rien : le
        // buffer coute de la memoire, il ne s'arme que la ou on
        // l'a demande.
        if (parsed.dvrChannels && typeof parsed.dvrChannels === 'object') {
            Object.keys(
                parsed.dvrChannels
            ).forEach(
                function (channel) {
                    if (parsed.dvrChannels[channel]) {
                        config.dvrChannels[channel] = true;
                    }
                }
            );
        }

        if (
            typeof parsed.dvrBufferSeconds ===
            'number' &&
            DVR_BUFFER_STEPS.indexOf(
                parsed.dvrBufferSeconds
            ) >= 0
        ) {
            config.dvrBufferSeconds = parsed.dvrBufferSeconds;
        }

        if (WHEEL_VOLUME_STEPS.indexOf(parsed.wheelVolumeStep) >= 0) {
            config.wheelVolumeStep = parsed.wheelVolumeStep;
        }

        return config;
    }

    function loadConfig() {
        try {
            var saved =
                localStorage.getItem(STORAGE_KEY);

            if (saved) {
                return buildConfigFromParsed(
                    JSON.parse(saved)
                );
            }
        } catch (e) {
            console.warn('[TwitchProxy] Configuration invalide:', e);
        }

        return buildConfigFromParsed(
            null
        );
    }

    function saveConfig(config) {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
        } catch (e) {
            console.warn('[TwitchProxy] Impossible de sauvegarder:', e);
        }
    }

    // ============================================================
    // VÉRIFICATION DE MISE À JOUR
    // ============================================================

    // Compare deux versions "x.y.z" (nombre de segments variable).
    // Retourne true si `latest` est strictement plus récente que
    // `current`.
    function isNewerVersion(latest, current) {
        var a = String(latest).split('.').map(Number);
        var b = String(current).split('.').map(Number);

        var len = Math.max(a.length, b.length);

        for (var i = 0; i < len; i++) {
            var x = a[i] || 0;
            var y = b[i] || 0;

            if (x > y) return true;
            if (x < y) return false;
        }

        return false;
    }

    function loadUpdateCheck() {
        try {
            var saved = localStorage.getItem(UPDATE_CHECK_KEY);

            if (saved) {
                return JSON.parse(saved) || {};
            }
        } catch (e) {}

        return {};
    }

    function saveUpdateCheck(data) {
        try {
            localStorage.setItem(UPDATE_CHECK_KEY, JSON.stringify(data));
        } catch (e) {}
    }

    // null tant qu'aucune mise à jour n'est détectée, sinon
    // { version: "x.y.z" }.
    var availableUpdate = null;

    var updateCheckState = loadUpdateCheck();

    if (
        updateCheckState.latestVersion &&
        isNewerVersion(updateCheckState.latestVersion, CURRENT_VERSION)
    ) {
        availableUpdate = { version: updateCheckState.latestVersion };
    }

    // Nouveautés d'une version : le bloc ==Changelog== en tête du
    // fichier en ligne, déjà téléchargé pour lire son numéro. Une ligne
    // par changement, le français puis l'anglais après « || ».
    function parseChangelog(text) {
        var block = text.match(/==Changelog==([\s\S]*?)==\/Changelog==/);

        if (!block) {
            return [];
        }

        var versions = [];

        block[1].split('\n').forEach(function (raw) {
            var line = raw.replace(/^\s*\/\/\s?/, '').trim();
            var version = line.match(/^(\d+(?:\.\d+)+)$/);

            if (version) {
                versions.push({ version: version[1], items: [] });
            } else if (versions.length && line.indexOf('- ') === 0) {
                var parts = line.slice(2).split('||');
                versions[versions.length - 1].items.push({
                    fr: parts[0].trim(),
                    en: (parts[1] || parts[0]).trim()
                });
            }
        });

        return versions.slice(0, CHANGELOG_MAX_VERSIONS);
    }

    function applyUpdateCheckResult(latestVersion, text) {
        updateCheckState.latestVersion = latestVersion;
        updateCheckState.lastCheck = Date.now();
        updateCheckState.changelog = parseChangelog(text);

        saveUpdateCheck(updateCheckState);

        if (isNewerVersion(latestVersion, CURRENT_VERSION)) {
            availableUpdate = { version: latestVersion };
        } else {
            availableUpdate = null;
        }

        updateUpdateUI();
    }

    // Interroge le raw GitHub du script (même URL que @updateURL) et
    // en extrait le numéro de version depuis l'en-tête UserScript,
    // sans dépendre du check auto de Tampermonkey (on veut notre
    // propre badge/bannière dans le menu).
    function checkForScriptUpdate(force) {
        var now = Date.now();

        if (
            !force &&
            updateCheckState.lastCheck &&
            (now - updateCheckState.lastCheck) < UPDATE_CHECK_INTERVAL_MS
        ) {
            return;
        }

        fetch(UPDATE_CHECK_URL, { cache: 'no-store' })
            .then(function (response) {
                return response.text();
            })
            .then(function (text) {
                var match = text.match(/@version\s+([\d.]+)/);

                if (match) {
                    applyUpdateCheckResult(match[1], text);
                }
            })
            .catch(function (e) {
                console.warn('[TwitchProxy] Vérification de mise à jour impossible:', e);
            });
    }

    // ============================================================
    // EXPORT / IMPORT DE LA CONFIGURATION
    // ============================================================

    function exportConfig() {
        try {

            // On exporte une config "propre" : ni les résultats de
            // test (lastTest), ni rien de lié au réseau/à la chaîne
            // regardée au moment de l'export — juste la structure
            // des proxys et les réglages, réutilisable tel quel.
            var cleanConfig = {
                proxies:
                    pageConfig.proxies.map(
                        function (proxy) {
                            var clean = {
                                id: proxy.id,
                                name: proxy.name,
                                url: proxy.url,
                                enabled: proxy.enabled
                            };

                            if (proxy.custom) {
                                clean.custom = true;
                            }

                            return clean;
                        }
                    ),

                fallback:
                    pageConfig.fallback,

                timeout:
                    pageConfig.timeout,

                cacheDelay:
                    pageConfig.cacheDelay,

                cacheDelayV2: true,

                keepQualityInBackground:
                    pageConfig.keepQualityInBackground,

                autoBackupStats:
                    pageConfig.autoBackupStats,

                dvrChannels:
                    pageConfig.dvrChannels,

                dvrBufferSeconds:
                    pageConfig.dvrBufferSeconds,

                dvrAutoNoVod:
                    !!pageConfig.dvrAutoNoVod,

                wheelVolumeStep:
                    pageConfig.wheelVolumeStep || 1,

                audioNormalize:
                    !!pageConfig.audioNormalize,

                statsEnabled:
                    pageConfig.statsEnabled !== false,

                detailedLogs:
                    !!pageConfig.detailedLogs,

                customPlayer:
                    pageConfig.customPlayer !== false,

                hideTwitchTurbo:
                    !!pageConfig.hideTwitchTurbo,
                proxiesEnabled:
                    pageConfig.proxiesEnabled === true,
                proxyAdsOnly:
                    !!pageConfig.proxyAdsOnly,
                swapPlus:
                    !!pageConfig.swapPlus,
                experimentalVodAdblock:
                    !!pageConfig.experimentalVodAdblock,
                showVodChatSyncBadge:
                    !!pageConfig.showVodChatSyncBadge,
                scriptOff:
                    !!pageConfig.scriptOff,

                hideTwitchSubButtons:
                    !!pageConfig.hideTwitchSubButtons,

                hideTwitchPromo:
                    !!pageConfig.hideTwitchPromo,

                hideChatCarousel:
                    !!pageConfig.hideChatCarousel,

                tooltips:
                    pageConfig.tooltips !== false,

                lang:
                    pageConfig.lang || 'auto',

                perStreamerVolume: pageConfig.perStreamerVolume !== false,
                wheelVolumeLock: pageConfig.wheelVolumeLock !== false,
                audioBoost: !!pageConfig.audioBoost,
                playerTools: pageConfig.playerTools !== false,
                vodSubOnlyBypass: pageConfig.vodSubOnlyBypass !== false,
                vodAudioRecovery: pageConfig.vodAudioRecovery !== false,
                noLiveVodResume: !!pageConfig.noLiveVodResume,
                noHomeAutoplay: !!pageConfig.noHomeAutoplay,
                noOfflineAutoplay: !!pageConfig.noOfflineAutoplay,
                noVodAutoplay: !!pageConfig.noVodAutoplay,
                bttvEmotes: pageConfig.bttvEmotes !== false,
                stvEmotes: pageConfig.stvEmotes !== false,
                gifEmotes: pageConfig.gifEmotes !== false,
                zeroWidthEmotes: pageConfig.zeroWidthEmotes !== false,
                emoteMenu: pageConfig.emoteMenu !== false,
                tabComplete: pageConfig.tabComplete !== false,
                colonAutocomplete: pageConfig.colonAutocomplete !== false,
                emoteHover: pageConfig.emoteHover !== false,
                bigEmotes: !!pageConfig.bigEmotes,
                splitChat: pageConfig.splitChat !== false,
                chatOnLeft: !!pageConfig.chatOnLeft,
                reverseChat: !!pageConfig.reverseChat,
                anonChat: !!pageConfig.anonChat,
                roleHighlights: pageConfig.roleHighlights !== false,
                highlightSound: !!pageConfig.highlightSound,
                chatTimestamps: !!pageConfig.chatTimestamps,
                botBadges: pageConfig.botBadges !== false,
                hideBots: !!pageConfig.hideBots,
                hideChatNotices: !!pageConfig.hideChatNotices,
                showDeleted: pageConfig.showDeleted !== false,
                uncensorChat: pageConfig.uncensorChat !== false,
                readableColors: pageConfig.readableColors !== false,
                antiSpam: pageConfig.antiSpam !== false,
                slowChat: !!pageConfig.slowChat,
                slowChatRate: pageConfig.slowChatRate || 2,
                hoverPause: pageConfig.hoverPause !== false,
                hoverPauseMode: pageConfig.hoverPauseMode === 'keep' ? 'keep' : 'always',
                upArrowHistory: pageConfig.upArrowHistory !== false,
                dblClickReply: !!pageConfig.dblClickReply,
                replyThreadNav: pageConfig.replyThreadNav !== false,
                hideBadges: !!pageConfig.hideBadges,
                highlightMentions: pageConfig.highlightMentions !== false,
                highlightKeywords: pageConfig.highlightKeywords !== false,
                blacklistKeywords: pageConfig.blacklistKeywords !== false,
                autoPoints: pageConfig.autoPoints !== false,
                autoDrops: pageConfig.autoDrops !== false,
                antiRaid: !!pageConfig.antiRaid,
                closeBanners: !!pageConfig.closeBanners,
                sidebarPreview: pageConfig.sidebarPreview !== false,
                autoExpandSidebar: !!pageConfig.autoExpandSidebar,
                autoExpandHomeLive: !!pageConfig.autoExpandHomeLive,
                hideOfflineChannels: !!pageConfig.hideOfflineChannels,
                hideForYou: !!pageConfig.hideForYou,
                hideLuna: !!pageConfig.hideLuna,
                hideRecom: !!pageConfig.hideRecom,
                hideCategories: pageConfig.hideCategories !== false,
                channelVolumes: pageConfig.channelVolumes || {},
                lastGlobalVolume: pageConfig.lastGlobalVolume,
                splitChatColor: pageConfig.splitChatColor || '#9147ff',
                highlightColor: pageConfig.highlightColor || '#9147ff',
                frequentEmotes: pageConfig.frequentEmotes || [],
                favoriteEmotes: pageConfig.favoriteEmotes || [],
                highlightWords: pageConfig.highlightWords || [],
                blacklistWords: pageConfig.blacklistWords || [],
                blockedCategories: pageConfig.blockedCategories || [],
                blockedCategoryMeta: pageConfig.blockedCategoryMeta || {}
            };

            var json =
                JSON.stringify(cleanConfig, null, 2);

            var blob =
                new Blob(
                    [json],
                    { type: 'application/json' }
                );

            var url =
                URL.createObjectURL(blob);

            var link =
                document.createElement('a');

            link.href = url;

            // Même convention de nommage que les sauvegardes de
            // statistiques (voir backupStampFor).
            link.download =
                'Twitch_Guard-Config-' +
                backupStampFor(new Date()) +
                '.json';

            document.body.appendChild(link);

            link.click();

            document.body.removeChild(link);

            setTimeout(
                function () {
                    URL.revokeObjectURL(url);
                },
                1000
            );
        } catch (e) {
            console.warn('[TwitchProxy] Export impossible:', e);

            alert(
                tt("Impossible d'exporter la configuration.", 'Could not export the configuration.')
            );
        }
    }

    function importConfigFromFile(file) {
        var reader = new FileReader();

        reader.onload =
            function () {
                try {
                    var parsed =
                        JSON.parse(reader.result);

                    pageConfig =
                        buildConfigFromParsed(parsed);

                    if (!pageConfig.audioBoost && typeof currentAudioBoostLevel === 'number' && currentAudioBoostLevel > 1) {
                        currentAudioBoostLevel = 1;
                    }

                    saveConfig(pageConfig);

                    broadcastConfig();

                    if (!!pageConfig.scriptOff !== SCRIPT_OFF_AT_LOAD) {
                        alert(tt('Configuration importée avec succès. La page va être rechargée.', 'Configuration imported. Reloading page.'));
                        location.reload();
                        return;
                    }

                    if (typeof applyLanguage === 'function') applyLanguage();
                    if (typeof applyTwitchUIClasses === 'function') applyTwitchUIClasses();
                    if (typeof scheduleTwitchUIScan === 'function') scheduleTwitchUIScan();
                    if (typeof applyCustomPlayerState === 'function') applyCustomPlayerState();
                    if (typeof syncExpVodAdblockState === 'function') syncExpVodAdblockState();
                    if (typeof audioNormRefresh === 'function') audioNormRefresh();
                    if (typeof syncBttvFeatures === 'function') syncBttvFeatures();
                    if (typeof updateBackupUI === 'function') updateBackupUI();

                    renderDashboard();

                    alert(tt('Configuration importée avec succès.', 'Configuration imported.'));
                } catch (e) {
                    console.warn('[TwitchProxy] Import impossible:', e);

                    alert(
                        tt("Fichier invalide : impossible d'importer cette configuration.", 'Invalid file: this configuration cannot be imported.')
                    );
                }
            };

        reader.onerror =
            function () {
                alert(tt('Erreur de lecture du fichier.', 'Error while reading the file.'));
            };

        reader.readAsText(file);
    }

    var pageConfig = loadConfig();

    // Mode Désactivé, lu une seule fois au chargement : les accroches
    // (Worker, fetch) se posent maintenant ou jamais, un changement
    // de mode recharge donc la page.
    var SCRIPT_OFF_AT_LOAD = pageConfig.scriptOff === true;
    try {
        if (document.documentElement) {
            document.documentElement.setAttribute('data-tp9-off', SCRIPT_OFF_AT_LOAD ? '1' : '0');
        }
    } catch (e) {}

    function scriptIsOff() {
        return SCRIPT_OFF_AT_LOAD;
    }

