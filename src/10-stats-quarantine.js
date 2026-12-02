    // ============================================================
    // STATISTIQUES & LOGS (DASHBOARD)
    // ============================================================

    var STATS_HISTORY_MS = 7 * 24 * 60 * 60 * 1000; // 7 jours
    var STATS_MAX_LOGS = 300;

    // Table de bitrate approximative (kbps) par hauteur de vidéo,
    // utilisée pour ESTIMER la bande passante consommée (les
    // segments vidéo ne repassent pas par le fetch intercepté une
    // fois le manifest résolu par le proxy, donc pas de comptage
    // réseau exact possible ici).
    var BANDWIDTH_TABLE = [
        { minHeight: 1080, kbps: 6000 },
        { minHeight: 900, kbps: 4500 },
        { minHeight: 720, kbps: 3500 },
        { minHeight: 480, kbps: 1500 },
        { minHeight: 360, kbps: 800 },
        { minHeight: 160, kbps: 400 },
        { minHeight: 0, kbps: 200 }
    ];

    function defaultStats() {
        return {
            proxyUsage: {},
            proxyHistory: {},
            bandwidthByProxy: {},
            streamers: {},
            logs: [],
            dailyWatchTime: {},
            hourlyWatchTime: {},

            // Mêmes clés que ci-dessus, mais en octets : permet au
            // graphique d'afficher la bande passante dans le temps
            // et pas seulement un total à vie.
            dailyBandwidth: {},
            hourlyBandwidth: {},

            // Blocs de visionnage continus — voir
            // recordSessionProgress().
            sessions: [],

            // Cumul par (jour de semaine, heure) : 168 cases au
            // total, jamais purgées — c'est la base de l'onglet
            // "Habitudes". Clé "jour-heure", ex "2-21" = mardi 21h.
            watchHeatmap: {},

            // Chaque bascule en lecture directe Twitch (= le moment
            // où les pubs reviennent). C'est la raison d'être du
            // script : ça ne peut pas rester une simple ligne noyée
            // dans 300 logs.
            directPlaybacks: [],

            // Latences RÉELLES relevées pendant la lecture, par
            // proxy : { id: [{ t, ms }] }. Distinct de proxyHistory,
            // qui ne contient que les tests provoqués.
            proxyLiveLatency: {},

            // Chaque coupure pub bloquée par le mode Adblock :
            // { t, channel, ms, midroll, backup, quality }.
            adBlocks: [],

            // 'network' | 'decoder' | 'estimate' : d'où viennent
            // les octets comptabilisés. Stocké dans les stats (et
            // pas en variable locale) pour que l'onglet dashboard,
            // qui n'a aucune vidéo en cours, puisse quand même
            // afficher la provenance de la mesure.
            bandwidthSource: null,

            // Incrémenté à chaque remise à zéro et à chaque import :
            // voir mergeStatsWithStored. Il permet aux autres onglets
            // de JETER leurs incréments en attente au lieu de
            // ressusciter des chiffres qu'on vient d'effacer.
            epoch: 0,

            totals: {
                chatMessagesGlobal: 0,
                bandwidthBytesGlobal: 0,
                watchTimeMsGlobal: 0,
                testsCount: 0,

                // Mode Adblock : coupures pub bloquées, et leur durée.
                adsBlockedGlobal: 0,
                adsBlockedMsGlobal: 0,
                adblockWatchMsGlobal: 0,

                // Les pubs une par une : une coupure en regroupe
                // souvent plusieurs d'affilée.
                adPubsGlobal: 0,
                channelPointsClaimed: 0,
                channelPointsChests: 0
            }
        };
    }

    // Les pubs de début de stream ne comptent plus : elles dépendent du
    // moment où on ouvre le stream, pas du streamer. Celles gardées dans
    // l'historique sont retirées des compteurs. Refait à chaque lecture
    // du stockage, sans effet une fois l'historique propre.
    // Avant le comptage pub par pub, seules les coupures étaient
    // enregistrées : chacune compte alors pour une pub. Sans effet une
    // fois les chiffres en place.
    function migrateAdPubs(stats) {
        if (!stats || typeof stats !== 'object') {
            return stats;
        }

        if (
            stats.totals &&
            typeof stats.totals === 'object' &&
            typeof stats.totals.adPubsGlobal !== 'number'
        ) {
            stats.totals.adPubsGlobal = stats.totals.adsBlockedGlobal || 0;
        }

        if (
            stats.totals &&
            typeof stats.totals === 'object' &&
            !stats.totals.channelPointsClaimed &&
            Array.isArray(stats.logs)
        ) {
            var recoveredPts = 0;
            var recoveredChests = 0;
            stats.logs.forEach(function (entry) {
                if (entry && typeof entry.msg === 'string' && entry.msg.indexOf('Coffre de points de chaîne') !== -1) {
                    var m = entry.msg.match(/\+(\d+)\s*pts/i);
                    recoveredPts += m ? parseInt(m[1], 10) : 50;
                    recoveredChests += 1;
                }
            });
            if (recoveredPts > 0) {
                stats.totals.channelPointsClaimed = recoveredPts;
                stats.totals.channelPointsChests = recoveredChests;
            }
        }

        if (stats.streamers && typeof stats.streamers === 'object') {
            Object.keys(stats.streamers).forEach(function (channel) {
                var s = stats.streamers[channel];

                if (s && typeof s.adPubs !== 'number' && s.adsBlocked > 0) {
                    s.adPubs = s.adsBlocked;
                }
            });
        }

        return stats;
    }

    function purgePrerollAds(stats) {
        if (!stats || !Array.isArray(stats.adBlocks)) {
            return stats;
        }

        var kept = stats.adBlocks.filter(function (e) {
            if (!e || e.midroll !== false) {
                return true;
            }

            var ms = e.ms || 0;
            var totals = stats.totals || {};

            // Coupure d'avant le comptage pub par pub : une pub.
            var pubs = typeof e.pubs === 'number' ? e.pubs : 1;

            totals.adsBlockedGlobal = Math.max(0, (totals.adsBlockedGlobal || 0) - 1);
            totals.adsBlockedMsGlobal = Math.max(0, (totals.adsBlockedMsGlobal || 0) - ms);
            totals.adPubsGlobal = Math.max(0, (totals.adPubsGlobal || 0) - pubs);

            var s = stats.streamers && stats.streamers[e.channel];

            if (s) {
                s.adsBlocked = Math.max(0, (s.adsBlocked || 0) - 1);
                s.adsBlockedMs = Math.max(0, (s.adsBlockedMs || 0) - ms);

                if (typeof s.adPubs === 'number') {
                    s.adPubs = Math.max(0, s.adPubs - pubs);
                }
            }

            return false;
        });

        if (kept.length !== stats.adBlocks.length) {
            stats.adBlocks = kept;
        }

        return stats;
    }

    // Texte exact des stats dans le stockage, tel que lu ou écrit
    // en dernier par cet onglet. Comparer à statsBaseline ne marchait
    // pas : celle-ci est re-sérialisée après relecture, dans un autre
    // ordre de clés, et ne correspondait presque jamais. Chaque
    // sauvegarde refaisait alors toute la fusion (plusieurs lectures
    // et écritures JSON de plusieurs Mo).
    var statsLastRaw = null;

    function loadStats() {
        try {
            var saved = localStorage.getItem(STATS_KEY);

            statsLastRaw = saved;

            if (saved) {
                var parsed = migrateAdPubs(JSON.parse(saved));

                var stats = defaultStats();

                if (parsed && typeof parsed === 'object') {
                    stats.proxyUsage = parsed.proxyUsage || {};
                    stats.proxyHistory = parsed.proxyHistory || {};
                    stats.bandwidthByProxy = parsed.bandwidthByProxy || {};
                    stats.streamers = parsed.streamers || {};
                    stats.logs = Array.isArray(parsed.logs) ? parsed.logs : [];
                    stats.dailyWatchTime = parsed.dailyWatchTime || {};
                    stats.hourlyWatchTime = parsed.hourlyWatchTime || {};
                    stats.dailyBandwidth = parsed.dailyBandwidth || {};
                    stats.hourlyBandwidth = parsed.hourlyBandwidth || {};
                    stats.sessions = Array.isArray(parsed.sessions) ? parsed.sessions : [];
                    stats.watchHeatmap = parsed.watchHeatmap || {};
                    stats.directPlaybacks =
                        Array.isArray(parsed.directPlaybacks)
                            ? parsed.directPlaybacks
                            : [];
                    stats.proxyLiveLatency = parsed.proxyLiveLatency || {};
                    stats.adBlocks = Array.isArray(parsed.adBlocks) ? parsed.adBlocks : [];
                    stats.bandwidthSource = parsed.bandwidthSource || null;
                    stats.epoch = parsed.epoch || 0;

                    stats.totals = Object.assign(
                        defaultStats().totals,
                        parsed.totals || {}
                    );
                }

                return purgePrerollAds(stats);
            }
        } catch (e) {
            console.warn('[TwitchProxy] Stats invalides:', e);
        }

        return defaultStats();
    }

    // ------------------------------------------------------------
    // ÉCRITURE PARTAGÉE ENTRE ONGLETS
    // ------------------------------------------------------------
    //
    // Chaque onglet accumule ses incréments en mémoire et ne les
    // écrit que 15 s plus tard (scheduleStatsSave). L'écouteur
    // 'storage' remplaçait purement et simplement pageStats par la
    // version d'un autre onglet : tout ce qui n'était pas encore
    // écrit disparaissait, et la sauvegarde suivante réécrivait la
    // version du voisin par-dessus. À deux onglets qui lisent
    // chacun un live, avec un tick de 5 s et un flush à 2 s, c'est
    // une bonne part du temps de visionnage qui n'arrivait jamais
    // dans le total.
    //
    // On garde donc une PHOTO de ce que CET onglet a écrit en
    // dernier (statsBaseline). C'est la chaîne déjà sérialisée par
    // saveStatsNow : elle ne coûte rien de plus. Fusionner devient
    // alors une opération à trois :
    //
    //     résultat = ce qu'il y a dans le stockage
    //              + ( pageStats - statsBaseline )
    //
    // c'est-à-dire « la version des autres, plus ce que j'ai fait
    // depuis ma dernière écriture ». Aucun site d'incrément n'a
    // besoin d'être touché : le delta se calcule sur l'objet.

    var statsBaseline = null;

    // Les tableaux ne se concatènent JAMAIS : on les fusionne par
    // identité, exactement comme mergeStatsFrom le fait pour un
    // import. Les plafonds sont lus au moment de la fusion (par une
    // fonction, donc) : plusieurs sont déclarés plus bas dans le
    // fichier.
    var STATS_ARRAY_RULES = {
        logs: {
            key: function (e) { return e.t + '|' + e.msg; },
            time: function (e) { return e.t; },
            order: 'desc',
            max: function () { return STATS_MAX_LOGS; }
        },

        messages: {
            key: function (e) { return e.t + '|' + e.text; },
            time: function (e) { return e.t; },
            order: 'asc',
            max: function () { return CHAT_HISTORY_MAX_PER_STREAMER; }
        },

        sessions: {
            key: function (e) { return String(e.start); },
            time: function (e) { return e.start; },
            order: 'asc',
            max: function () { return SESSIONS_MAX; },

            // Une session est PROLONGÉE en place (last.end, last.ms) :
            // deux onglets qui regardent en même temps touchent donc
            // la même entrée. On garde la plus longue plutôt que
            // d'additionner deux durées qui se recouvrent.
            pick: function (a, b) {
                return (b.end || 0) > (a.end || 0) ? b : a;
            }
        },

        directPlaybacks: {
            key: function (e) { return e.t + '|' + e.channel; },
            time: function (e) { return e.t; },
            order: 'asc',
            max: function () { return DIRECT_PLAYBACKS_MAX; }
        },

        proxyHistory: {
            key: function (e) { return String(e.t); },
            time: function (e) { return e.t; },
            order: 'asc'
        },

        proxyLiveLatency: {
            key: function (e) { return String(e.t); },
            time: function (e) { return e.t; },
            order: 'asc'
        },

        // Une coupure est complétée en place (durée, flux de secours) :
        // on garde la version la plus avancée.
        adBlocks: {
            key: function (e) { return e.t + '|' + e.channel; },
            time: function (e) { return e.t; },
            order: 'asc',
            max: function () { return AD_BLOCKS_MAX; },
            // Son nombre de pubs grandit aussi pendant la coupure.
            pick: function (a, b) {
                var dms = (b.ms || 0) - (a.ms || 0);
                if (dms) {
                    return dms > 0 ? b : a;
                }
                return (b.pubs || 0) >= (a.pubs || 0) ? b : a;
            }
        }
    };

    // Ces nombres-là sont des INSTANTS, pas des compteurs : leur
    // appliquer un delta n'aurait aucun sens.
    var STATS_INSTANT_FIELDS = {
        firstSeen: 'min',
        lastSeen: 'max'
    };

    function isPlainStatsObject(value) {
        return !!value &&
            typeof value === 'object' &&
            !Array.isArray(value);
    }

    function mergeStatsArray(theirs, mine, base, rule) {

        // Tableau sans règle connue : on ne sait pas dédupliquer,
        // le stockage fait foi.
        if (!rule) {
            return theirs;
        }

        var kept = {};
        var order = [];

        function put(entry) {
            if (!entry || typeof entry !== 'object') {
                return;
            }

            var k = rule.key(entry);

            if (Object.prototype.hasOwnProperty.call(kept, k)) {
                if (rule.pick) {
                    kept[k] = rule.pick(kept[k], entry);
                }

                return;
            }

            kept[k] = entry;
            order.push(k);
        }

        theirs.forEach(put);

        var inBase = {};

        (base || []).forEach(function (entry) {
            if (entry && typeof entry === 'object') {
                inBase[rule.key(entry)] = true;
            }
        });

        mine.forEach(function (entry) {
            if (!entry || typeof entry !== 'object') {
                return;
            }

            var k = rule.key(entry);

            // Déjà dans la photo mais absente du stockage : un autre
            // onglet l'a fait expirer (plafond, purge 7 jours). On ne
            // la ressuscite pas.
            if (
                Object.prototype.hasOwnProperty.call(inBase, k) &&
                !Object.prototype.hasOwnProperty.call(kept, k)
            ) {
                return;
            }

            put(entry);
        });

        var merged = order.map(function (k) {
            return kept[k];
        });

        if (rule.time) {
            merged.sort(function (a, b) {
                var d = (rule.time(a) || 0) - (rule.time(b) || 0);

                return rule.order === 'desc' ? -d : d;
            });
        }

        var cap = rule.max ? rule.max() : 0;

        if (cap && merged.length > cap) {
            merged = rule.order === 'desc'
                ? merged.slice(0, cap)
                : merged.slice(merged.length - cap);
        }

        return merged;
    }

    function mergeStatsValue(theirs, mine, base, fieldName, rule) {
        if (Array.isArray(mine)) {
            return mergeStatsArray(
                Array.isArray(theirs) ? theirs : [],
                mine,
                Array.isArray(base) ? base : [],
                rule
            );
        }

        if (isPlainStatsObject(mine)) {
            var out = {};

            var theirObj = isPlainStatsObject(theirs) ? theirs : {};
            var baseObj = isPlainStatsObject(base) ? base : {};

            Object.keys(theirObj).forEach(function (key) {

                // Clé présente dans la photo ET dans le stockage, mais
                // plus chez nous : c'est une suppression faite ICI
                // (fiche streamer effacée, nettoyage des fantômes). On
                // la respecte au lieu de la faire réapparaître.
                if (
                    Object.prototype.hasOwnProperty.call(baseObj, key) &&
                    !Object.prototype.hasOwnProperty.call(mine, key)
                ) {
                    return;
                }

                out[key] = mergeStatsValue(
                    theirObj[key],
                    Object.prototype.hasOwnProperty.call(mine, key)
                        ? mine[key]
                        : theirObj[key],
                    baseObj[key],
                    key,
                    STATS_ARRAY_RULES[key] || rule
                );
            });

            Object.keys(mine).forEach(function (key) {
                if (Object.prototype.hasOwnProperty.call(out, key)) {
                    return;
                }

                out[key] = mergeStatsValue(
                    undefined,
                    mine[key],
                    baseObj[key],
                    key,
                    STATS_ARRAY_RULES[key] || rule
                );
            });

            return out;
        }

        if (typeof mine === 'number') {
            var theirNum = typeof theirs === 'number' ? theirs : 0;
            var baseNum = typeof base === 'number' ? base : 0;

            if (STATS_INSTANT_FIELDS[fieldName] === 'min') {
                return Math.min(theirNum || mine, mine);
            }

            if (STATS_INSTANT_FIELDS[fieldName] === 'max') {
                return Math.max(theirNum, mine);
            }

            var delta = mine - baseNum;

            if (!delta) {
                return theirNum;
            }

            // Le delta peut être négatif : supprimer une fiche
            // streamer retranche son temps des totaux.
            return Math.max(0, theirNum + delta);
        }

        // Chaînes, booléens, null : celui qui a changé depuis la
        // photo l'emporte, sinon c'est le stockage qui fait foi.
        if (typeof mine !== 'undefined' && mine !== base) {
            return mine;
        }

        return typeof theirs === 'undefined' ? mine : theirs;
    }

    function mergeStatsWithStored(stored) {
        var base = null;

        try {
            base = statsBaseline ? JSON.parse(statsBaseline) : null;
        } catch (e) {
            base = null;
        }

        // Remise à zéro ou import fait ailleurs : notre delta porte
        // sur des chiffres qui n'existent plus, on le jette.
        if (!base || (stored.epoch || 0) !== (base.epoch || 0)) {
            return stored;
        }

        return mergeStatsValue(stored, pageStats, base, null, null);
    }

    // Absorbe la version d'un autre onglet SANS perdre nos propres
    // incréments en attente.
    function adoptStoredStats(stored) {
        pageStats = mergeStatsWithStored(stored);

        // La photo redevient « ce qu'il y a dans le stockage » :
        // sans ça, la prochaine sauvegarde ré-appliquerait par-dessus
        // les incréments de l'AUTRE onglet, qu'on vient d'absorber.
        try {
            statsBaseline = JSON.stringify(stored);
        } catch (e) {
            statsBaseline = null;
        }
    }

    var pageStats = loadStats();

    try {
        statsBaseline = JSON.stringify(pageStats);
    } catch (e) {
        statsBaseline = null;
    }

    logEvent('info', 'Script démarré', true);

    var statsSaveTimer = null;

    // Le localStorage plafonne autour de 5 Mo par origine. Une fois
    // ce plafond atteint, l'écriture lève une exception et les stats
    // cessent SILENCIEUSEMENT d'être sauvegardées : on le rend
    // visible (journal + onglet Sauvegarde) plutôt que de laisser
    // l'historique s'arrêter sans prévenir.
    var STATS_SIZE_WARN_BYTES = 3.5 * 1024 * 1024;

    var statsStorageState = { bytes: 0, full: false, warned: false };

    // `authoritative` : la version en mémoire REMPLACE le stockage
    // au lieu de s'y fondre (remise à zéro, import d'une
    // sauvegarde). Elle s'accompagne d'un epoch incrémenté, qui dit
    // aux autres onglets de jeter leur delta.
    function saveStatsNow(options) {
        if (
            typeof pageConfig !== 'undefined' &&
            pageConfig &&
            pageConfig.statsEnabled === false &&
            !(options && options.force)
        ) {
            return;
        }

        // Les onglets écrivent chacun leur tour : sans ça, deux
        // relire-fusionner-réécrire simultanés se marcheraient
        // dessus exactement comme avant.
        if (navigator.locks && navigator.locks.request) {
            try {
                var pending = navigator.locks.request(
                    'tp9-stats',
                    function () {
                        saveStatsUnlocked(options);
                    }
                );

                if (pending && pending.catch) {
                    pending.catch(function () {

                        // Le verrou n'a pas pu être pris : on écrit
                        // quand même, plutôt que de perdre la
                        // sauvegarde. Rejouer est sans effet (le
                        // delta retombe à zéro une fois la photo
                        // mise à jour).
                        saveStatsUnlocked(options);
                    });
                }

                return;
            } catch (e) {}
        }

        saveStatsUnlocked(options);
    }

    function saveStatsUnlocked(options) {
        var diagStart = Date.now();

        try {
            if (!(options && options.authoritative)) {
                var raw = localStorage.getItem(STATS_KEY);

                // Cas courant (personne d'autre n'a écrit depuis notre
                // dernière lecture ou écriture) : rien à fusionner, et
                // surtout pas de JSON.parse/stringify supplémentaire
                // sur un objet qui peut peser plusieurs Mo.
                if (raw !== statsLastRaw) {
                    adoptStoredStats(loadStats());
                }
            }

            var payload = JSON.stringify(pageStats);

            statsStorageState.bytes = payload.length;

            localStorage.setItem(STATS_KEY, payload);

            // Uniquement après une écriture RÉUSSIE : sur stockage
            // saturé, la photo doit rester celle de la dernière
            // version réellement écrite, sinon le delta suivant
            // serait faux.
            statsBaseline = payload;
            statsLastRaw = payload;

            if (statsStorageState.full) {
                statsStorageState.full = false;

                logEvent('success', 'Sauvegarde des statistiques de nouveau possible');
            }

            // Averti une seule fois par session : c'est un rappel,
            // pas une alarme à répéter toutes les deux secondes.
            if (statsStorageState.bytes > STATS_SIZE_WARN_BYTES && !statsStorageState.warned) {
                statsStorageState.warned = true;

                logEvent(
                    'warn',
                    'Les statistiques occupent ' +
                    formatBytes(statsStorageState.bytes) +
                    ' de stockage local : pense à les sauvegarder sur disque'
                );
            }
        } catch (e) {

            // logEvent() replanifie une sauvegarde : sans ce garde,
            // un stockage plein tournerait en boucle d'échecs.
            if (!statsStorageState.full) {
                statsStorageState.full = true;

                logEvent(
                    'error',
                    'Stockage local saturé : les statistiques ne sont plus sauvegardées'
                );
            }

            console.warn('[TwitchProxy] Impossible de sauvegarder les stats:', e);
        }

        diagNoteStatsWork('sauvegarde', diagStart);
    }

    // Les mises à jour de stats (bande passante, tchat, ...) sont
    // fréquentes : on regroupe les écritures localStorage pour
    // éviter de sérialiser tout l'objet à chaque événement. Chaque
    // écriture recopie plusieurs Mo, et chaque autre onglet Twitch
    // relit et refusionne le tout : à 2 s, c'était un travail continu
    // pour le navigateur. Rien n'est perdu à la fermeture, voir
    // flushStatsSave.
    var STATS_SAVE_DELAY_MS = 15000;

    function scheduleStatsSave() {
        if (statsSaveTimer) {
            return;
        }

        statsSaveTimer = setTimeout(
            function () {
                statsSaveTimer = null;
                saveStatsNow();
            },
            STATS_SAVE_DELAY_MS
        );
    }

    // Onglet fermé, rechargé ou mis en arrière-plan : la sauvegarde en
    // attente part tout de suite. Sans verrou : le rappel du verrou
    // est asynchrone et n'aurait pas le temps de tourner avant la
    // fermeture.
    function flushStatsSave() {
        if (
            typeof activeLiveHeartbeatChannel === 'string' &&
            activeLiveHeartbeatChannel &&
            pageStats &&
            pageStats.streamers &&
            pageStats.streamers[activeLiveHeartbeatChannel]
        ) {
            pageStats.streamers[activeLiveHeartbeatChannel].lastSeen = Date.now();
        }

        if (!statsSaveTimer) {
            return;
        }

        clearTimeout(statsSaveTimer);
        statsSaveTimer = null;

        if (pageConfig && pageConfig.statsEnabled === false) {
            return;
        }

        saveStatsUnlocked();
    }

    window.addEventListener('pagehide', function () {
        flushStatsSave();
        if (typeof emitLiveStreamerStop === 'function') {
            emitLiveStreamerStop();
        }
        if (typeof dvrVodResetThroughput === 'function') {
            dvrVodResetThroughput(true);
        }
    });

    document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'hidden') {
            flushStatsSave();
        }
    });

    // Chaque onglet twitch.tv a sa PROPRE copie en mémoire de
    // pageStats, et la sauvegarde régulièrement (bande passante,
    // tchat, ...). Sans ça, un reset fait depuis un onglet est
    // silencieusement écrasé quelques secondes plus tard par un
    // autre onglet qui re-flush son ancien pageStats accumulé. On
    // écoute donc les changements de STATS_KEY faits par les AUTRES
    // onglets (l'event 'storage' ne se déclenche jamais dans
    // l'onglet qui a lui-même écrit) pour resynchroniser partout.
    window.addEventListener('storage', function (event) {

        // « Logs détaillés » et les autres réglages se modifient d'un onglet à l'autre :
        // on resynchronise la configuration complète sans F5.
        if (event.key === STORAGE_KEY) {
            if (!event.newValue) return;
            try {
                var savedConfig = JSON.parse(event.newValue);
                if (!savedConfig || typeof savedConfig !== 'object') return;

                var prevLang = pageConfig.lang;
                var prevNorm = pageConfig.audioNormalize;
                var prevBoost = pageConfig.audioBoost;

                pageConfig = buildConfigFromParsed(savedConfig);

                if (!pageConfig.audioBoost && typeof currentAudioBoostLevel === 'number' && currentAudioBoostLevel > 1) {
                    currentAudioBoostLevel = 1;
                }
                if (!pageConfig.tooltips && typeof hideTooltip === 'function') {
                    hideTooltip();
                }
                if (pageConfig.audioNormalize !== prevNorm || pageConfig.audioBoost !== prevBoost) {
                    audioNormRefresh();
                }
                if (pageConfig.lang !== prevLang) {
                    applyLanguage();
                }
                if (typeof applyTwitchUIClasses === 'function') applyTwitchUIClasses();
                if (typeof scheduleTwitchUIScan === 'function') scheduleTwitchUIScan();
                if (typeof applyCustomPlayerState === 'function') applyCustomPlayerState();
                if (typeof syncExpVodAdblockState === 'function') syncExpVodAdblockState();
                if (typeof syncBttvFeatures === 'function') syncBttvFeatures();
                if (dashboard && dashboardVisible) {
                    renderDashboard();
                }
            } catch (e) {}

            return;
        }

        if (event.key !== STATS_KEY) {
            return;
        }

        var diagStart = Date.now();

        adoptStoredStats(loadStats());

        diagNoteStatsWork('relecture après un autre onglet', diagStart);

        if (typeof statsDashboardVisible !== 'undefined' && statsDashboardVisible) {

            // silent = true : resynchro en arrière-plan, sans
            // rejouer l'animation d'entrée ni faire sauter le
            // scroll (sinon ça "clignote" à chaque écriture de
            // stats faite par un autre onglet, plusieurs fois par
            // minute).
            renderStatsDashboard(true);
        }
    });

    function getStreamerStats(channel) {
        if (!pageStats.streamers[channel]) {
            pageStats.streamers[channel] = {
                watchTimeMs: 0,
                chatMessages: 0,
                bandwidthBytes: 0,
                proxyUsage: {},
                messages: [],
                firstSeen: Date.now(),
                lastSeen: Date.now()
            };
        }

        ensureChannelMeta(channel, onChannelMetaUpdated);

        return pageStats.streamers[channel];
    }

    // ------------------------------------------------------------
    // NOM D'AFFICHAGE + AVATAR DES STREAMERS
    // ------------------------------------------------------------

    // Le "channel" qu'on manipule partout (extrait de l'URL) est
    // le login Twitch (toujours en minuscules, ex: "zerator"), pas
    // le nom affiché sur Twitch (ex: "ZeratoR"). On récupère les
    // deux via l'API GQL publique de Twitch (le même endpoint et
    // Client-Id que le site utilise lui-même côté navigateur pour
    // ses propres requêtes non authentifiées), avec un cache
    // localStorage pour éviter de la re-interroger à chaque fois.
    var CHANNEL_META_KEY = 'twitchProxyChannelMetaV1';
    var CHANNEL_META_TTL_MS = 24 * 60 * 60 * 1000; // 24h
    var TWITCH_GQL_CLIENT_ID = 'kimne78kx3ncx6brgo4mv6wki5h1ko';

    function loadChannelMetaCache() {
        try {
            var saved = localStorage.getItem(CHANNEL_META_KEY);

            if (saved) {
                return JSON.parse(saved) || {};
            }
        } catch (e) {}

        return {};
    }

    var channelMetaCache = loadChannelMetaCache();
    var channelMetaFetchInFlight = {};

    function saveChannelMetaCache() {
        try {
            localStorage.setItem(CHANNEL_META_KEY, JSON.stringify(channelMetaCache));
        } catch (e) {}
    }

    function getChannelMeta(channel) {
        return channelMetaCache[channel] || null;
    }

    function getStreamerDisplayName(channel) {
        var meta = getChannelMeta(channel);

        return (meta && meta.displayName) || channel;
    }

    function getStreamerAvatarUrl(channel) {
        var meta = getChannelMeta(channel);

        return meta ? meta.avatarUrl : null;
    }

    // Récupère (si besoin) le vrai nom affiché + l'avatar d'un
    // channel. `onUpdate` est rappelé une fois la donnée reçue,
    // pour rafraîchir silencieusement les vues déjà affichées.
    function ensureChannelMeta(channel, onUpdate) {
        if (!channel) {
            return;
        }

        var cached = channelMetaCache[channel];

        var isFresh =
            cached &&
            (Date.now() - cached.fetchedAt) < CHANNEL_META_TTL_MS;

        if (isFresh || channelMetaFetchInFlight[channel]) {
            return;
        }

        channelMetaFetchInFlight[channel] = true;

        fetch('https://gql.twitch.tv/gql', {
            method: 'POST',

            headers: {
                'Content-Type': 'text/plain;charset=UTF-8',
                'Client-Id': TWITCH_GQL_CLIENT_ID
            },

            body: JSON.stringify({
                query:
                    'query($login:String!){user(login:$login){displayName profileImageURL(width:70)}}',
                variables: { login: channel }
            })
        })
            .then(function (response) {
                return response.json();
            })
            .then(function (json) {
                var user =
                    json &&
                    json.data &&
                    json.data.user;

                channelMetaCache[channel] = {
                    displayName:
                        (user && user.displayName) || channel,
                    avatarUrl:
                        (user && user.profileImageURL) || null,
                    fetchedAt: Date.now()
                };

                saveChannelMetaCache();

                delete channelMetaFetchInFlight[channel];

                if (typeof onUpdate === 'function') {
                    onUpdate();
                }
            })
            .catch(function () {
                delete channelMetaFetchInFlight[channel];
            });
    }

    // Rafraîchit silencieusement le dashboard stats (s'il est
    // ouvert) une fois qu'un nom/avatar de streamer arrive.
    function onChannelMetaUpdated() {
        if (statsDashboard && statsDashboardVisible) {
            renderStatsDashboard(true);
        }
    }

    // ------------------------------------------------------------
    // LOGS
    // ------------------------------------------------------------

    // Lignes de diagnostic (detailed = true) : toujours dans la
    // console du navigateur (F12), et dans l'onglet Logs seulement
    // quand « Logs détaillés » est coché. Sans ce tri, une seule
    // coupure pub écrivait une dizaine de lignes.
    function logEvent(level, message, detailed) {
        if (detailed && !(typeof pageConfig !== 'undefined' && pageConfig && pageConfig.detailedLogs)) {
            console.log('[TwitchProxy] ' + message);

            return;
        }

        try {
            pageStats.logs.unshift({
                t: Date.now(),
                level: level,
                msg: String(message)
            });

            if (pageStats.logs.length > STATS_MAX_LOGS) {
                pageStats.logs.length = STATS_MAX_LOGS;
            }

            scheduleStatsSave();

            renderDashboardLogs();
        } catch (e) {}
    }

    // ------------------------------------------------------------
    // UTILISATION DES PROXYS
    // ------------------------------------------------------------

    function recordProxyUsage(proxyId, channel) {
        if (!proxyId) {
            return;
        }

        pageStats.proxyUsage[proxyId] = (pageStats.proxyUsage[proxyId] || 0) + 1;

        if (channel) {
            var streamer = getStreamerStats(channel);

            streamer.proxyUsage[proxyId] = (streamer.proxyUsage[proxyId] || 0) + 1;
        }

        scheduleStatsSave();
    }

    function recordProxyTest(proxyId, ok, latency) {
        if (!pageStats.proxyHistory[proxyId]) {
            pageStats.proxyHistory[proxyId] = [];
        }

        var history = pageStats.proxyHistory[proxyId];

        // `r` (round) n'est posé qu'APRÈS coup, quand on sait si la
        // salve de tests était concluante — voir applyQuarantineRules.
        var entry = {
            t: Date.now(),
            ok: !!ok,
            latency: typeof latency === 'number' ? latency : null
        };

        history.push(entry);

        var cutoff = Date.now() - STATS_HISTORY_MS;

        while (history.length && history[0].t < cutoff) {
            history.shift();
        }

        pageStats.totals.testsCount++;

        scheduleStatsSave();

        return entry;
    }

    // ============================================================
    // QUARANTAINE DES RELAIS MORTS
    // ============================================================
    //
    // Un relais qui ne répond plus JAMAIS est retiré de la course en
    // direct pour ne pas la ralentir, mais il n'est jamais supprimé
    // ni décoché : `quarantine` est un champ à part, la case à cocher
    // de l'utilisateur reste la sienne.
    //
    // Règle centrale, et c'est tout l'intérêt : un échec ne compte
    // contre un relais QUE si un autre relais a réussi dans la même
    // salve de tests. Sinon, une chaîne hors ligne ou une coupure
    // réseau ferait échouer tout le monde et mettrait toute la liste
    // en quarantaine d'un coup.

    var QUARANTINE_MIN_TESTS = 15;
    var QUARANTINE_PROBE_INTERVAL_MS = 60 * 60 * 1000; // 1 heure
    var QUARANTINE_PROTECT_MS = 24 * 60 * 60 * 1000;   // 24 heures

    function isQuarantined(proxy) {
        return !!proxy.quarantine;
    }

    // Relais réellement utilisables pour la lecture (ceux que le
    // Worker met en concurrence).
    function getRaceableProxies() {
        return pageConfig.proxies.filter(function (proxy) {
            return proxy.enabled && !isQuarantined(proxy);
        });
    }

    function releaseFromQuarantine(proxy, manual) {
        if (!proxy.quarantine) {
            return;
        }

        proxy.quarantine = null;

        if (manual) {

            // L'utilisateur l'a rouvert lui-même : on ne le remet pas
            // en quarantaine dans la foulée, même s'il rate encore
            // quelques salves.
            proxy.quarantineProtectedUntil = Date.now() + QUARANTINE_PROTECT_MS;
        }

        logEvent(
            'success',
            'Proxy ' + proxy.name +
            (manual
                ? ' sorti de quarantaine manuellement'
                : ' de nouveau fonctionnel, sorti de quarantaine')
        );
    }

    function quarantineProxy(proxy, testCount) {
        proxy.quarantine = {
            since: Date.now(),
            lastProbe: Date.now(),
            tests: testCount
        };

        logEvent(
            'warn',
            'Proxy ' + proxy.name + ' mis en quarantaine (' +
            testCount + ' échecs consécutifs sur 7 jours)'
        );
    }

    // Un relais en quarantaine reste testé, mais au compte-gouttes.
    function isQuarantineProbeDue(proxy) {
        if (!proxy.quarantine) {
            return false;
        }

        var lastProbe = proxy.quarantine.lastProbe || 0;

        return (Date.now() - lastProbe) >= QUARANTINE_PROBE_INTERVAL_MS;
    }

    // roundResults : [{ proxy, ok, entry }] pour UNE salve de tests.
    function applyQuarantineRules(roundResults) {
        if (!roundResults.length) {
            return;
        }

        var anySuccess = roundResults.some(function (result) {
            return result.ok;
        });

        // Salve non concluante (chaîne hors ligne, coupure réseau,
        // ...) : elle ne prouve rien sur l'état des relais, on ne
        // juge personne.
        if (!anySuccess) {
            return;
        }

        roundResults.forEach(function (result) {
            if (result.entry) {
                result.entry.r = 1;
            }
        });

        roundResults.forEach(function (result) {
            if (result.ok) {
                releaseFromQuarantine(result.proxy, false);

                return;
            }

            evaluateQuarantine(result.proxy);
        });

        scheduleStatsSave();
    }

    function evaluateQuarantine(proxy) {
        if (isQuarantined(proxy)) {
            return;
        }

        if (proxy.quarantineProtectedUntil && Date.now() < proxy.quarantineProtectedUntil) {
            return;
        }

        var cutoff = Date.now() - STATS_HISTORY_MS;

        var judged = (pageStats.proxyHistory[proxy.id] || []).filter(
            function (entry) {
                return entry.t >= cutoff && entry.r === 1;
            }
        );

        if (judged.length < QUARANTINE_MIN_TESTS) {
            return;
        }

        var hasSuccess = judged.some(function (entry) {
            return entry.ok;
        });

        if (hasSuccess) {
            return;
        }

        // Jamais le dernier relais debout : mieux vaut un relais
        // douteux que plus aucun relais du tout.
        if (getRaceableProxies().length <= 1) {
            return;
        }

        quarantineProxy(proxy, judged.length);
    }

    // Un relais rapide mais qui ne répond qu'une fois sur trois ne
    // vaut pas mieux qu'un relais un peu plus lent mais toujours là.
    // Le score combine donc les deux : à 100 % de réussite et
    // 300 ms il vaut 100, et il tombe de moitié vers 1,5 s.
    function computeProxyScore(successRate, avgLatency) {
        if (successRate === null || avgLatency === null) {
            return null;
        }

        var latencyFactor = 1 / (1 + Math.max(0, avgLatency - 300) / 1200);

        return Math.round(successRate * latencyFactor);
    }

    // Classement des meilleurs relais sur les 7 derniers jours,
    // trié par score (voir computeProxyScore) et non par latence
    // brute.
    function getProxyRanking24h() {
        var cutoff = Date.now() - STATS_HISTORY_MS;

        return pageConfig.proxies.map(function (proxy) {
            var history = pageStats.proxyHistory[proxy.id] || [];

            var recentOk = history.filter(function (entry) {
                return entry.t >= cutoff && entry.ok && typeof entry.latency === 'number';
            });

            var avgLatency = null;

            if (recentOk.length) {
                var sum = recentOk.reduce(function (acc, entry) {
                    return acc + entry.latency;
                }, 0);

                avgLatency = Math.round(sum / recentOk.length);
            }

            var recentAll = history.filter(function (entry) {
                return entry.t >= cutoff;
            });

            var successRate = recentAll.length
                ? Math.round((recentOk.length / recentAll.length) * 100)
                : null;

            return {
                id: proxy.id,
                name: proxy.name,
                avgLatency: avgLatency,

                // Latence subie pendant la vraie lecture, remontée
                // par le Worker quand ce proxy gagne la course. Elle
                // ne dit pas la même chose que la latence de test :
                // l'une est provoquée sur une chaîne à un instant T,
                // l'autre est ce que le flux a réellement coûté.
                liveLatency: getLiveLatencyAverage(proxy.id),

                // Les 20 derniers tests réussis, dans l'ordre, pour
                // la micro-courbe du tableau : une moyenne sur 7
                // jours noie une dégradation progressive.
                latencySeries: recentOk
                    .slice(-20)
                    .map(function (entry) {
                        return entry.latency;
                    }),

                testCount: recentAll.length,
                successRate: successRate,
                usage: pageStats.proxyUsage[proxy.id] || 0,
                bandwidth: pageStats.bandwidthByProxy[proxy.id] || 0,
                quarantined: !!proxy.quarantine,

                // Même code couleur et même pictogramme que dans le
                // menu : d'une surface à l'autre, un relais EU reste
                // bleu et gardé son drapeau.
                accent: getProxyAccent(proxy),
                icon: getProxyIcon(proxy),

                // Pays d'hébergement + CDN Twitch, en infobulle sur
                // la pastille (voir getProxyTipAttrs).
                tip: getProxyTipAttrs(proxy),

                score: computeProxyScore(successRate, avgLatency)
            };
        }).sort(function (a, b) {

            // Les relais jamais testés restent en fin de liste.
            if (a.score === null && b.score === null) return 0;
            if (a.score === null) return 1;
            if (b.score === null) return -1;

            return b.score - a.score;
        });
    }

    function getMostUsedProxy() {
        var bestId = null;
        var bestCount = 0;

        Object.keys(pageStats.proxyUsage).forEach(function (id) {
            if (pageStats.proxyUsage[id] > bestCount) {
                bestCount = pageStats.proxyUsage[id];
                bestId = id;
            }
        });

        if (!bestId) {
            return null;
        }

        var proxy = pageConfig.proxies.find(function (p) {
            return p.id === bestId;
        });

        return {
            id: bestId,
            name: proxy ? proxy.name : bestId,
            count: bestCount
        };
    }

    // Streamer avec le plus de temps de visionnage cumulé.
    function getTopStreamerByWatchTime() {
        var best = null;

        Object.keys(pageStats.streamers).forEach(function (channel) {
            var watchTimeMs = pageStats.streamers[channel].watchTimeMs;

            if (watchTimeMs > 0 && (!best || watchTimeMs > best.watchTimeMs)) {
                best = { channel: channel, watchTimeMs: watchTimeMs };
            }
        });

        return best;
    }

    // Streamer à qui TU as envoyé le plus de messages de tchat.
    function getTopStreamerByChatMessages() {
        var best = null;

        Object.keys(pageStats.streamers).forEach(function (channel) {
            var chatMessages = pageStats.streamers[channel].chatMessages;

            if (chatMessages > 0 && (!best || chatMessages > best.chatMessages)) {
                best = { channel: channel, chatMessages: chatMessages };
            }
        });

        return best;
    }

    // ------------------------------------------------------------
    // BASCULES EN LECTURE DIRECTE
    // ------------------------------------------------------------
    //
    // Le toast, lui, est volontairement limité à un par quart d'heure
    // et par chaîne (DIRECT_TOAST_COOLDOWN_MS) : c'est une alerte, la
    // répéter serait pénible. Le COMPTAGE, lui, ne suit pas ce
    // cooldown — il compterait faux. Il a sa propre fenêtre, bien
    // plus courte : un seul échec provoque souvent plusieurs fetchs
    // du manifest d'affilée (changement de qualité, reprise après
    // coupure), et ce sont ces rafales qu'on regroupe, pas deux
    // vraies bascules successives.

    var DIRECT_PLAYBACK_DEDUPE_MS = 60 * 1000;
    var DIRECT_PLAYBACKS_MAX = 500;

    function recordDirectPlayback(channel, tried) {
        var now = Date.now();

        var list = pageStats.directPlaybacks;

        var last = list[list.length - 1];

        // Même chaîne, il y a moins d'une minute : c'est la même
        // bascule qui se répète, pas une nouvelle.
        if (last && last.channel === channel && (now - last.t) < DIRECT_PLAYBACK_DEDUPE_MS) {
            last.t = now;

            last.repeats = (last.repeats || 0) + 1;

            scheduleStatsSave();

            return;
        }

        list.push({
            t: now,
            channel: channel,
            tried: typeof tried === 'number' ? tried : null
        });

        if (list.length > DIRECT_PLAYBACKS_MAX) {
            list.shift();
        }

        scheduleStatsSave();
    }

    function getDirectPlaybacks7d() {
        var cutoff = Date.now() - STATS_HISTORY_MS;

        return pageStats.directPlaybacks.filter(function (entry) {
            return entry && entry.t >= cutoff;
        });
    }

    // ------------------------------------------------------------
    // LATENCE RÉELLE DU FLUX (mesurée pendant la lecture)
    // ------------------------------------------------------------

    function recordLiveLatency(proxyId, latency) {
        if (!proxyId || typeof latency !== 'number' || latency < 0) {
            return;
        }

        if (!pageStats.proxyLiveLatency[proxyId]) {
            pageStats.proxyLiveLatency[proxyId] = [];
        }

        var samples = pageStats.proxyLiveLatency[proxyId];

        samples.push({ t: Date.now(), ms: Math.round(latency) });

        // Même fenêtre que proxyHistory : les deux latences
        // affichées côte à côte doivent couvrir la même période,
        // sinon les comparer n'a aucun sens.
        var cutoff = Date.now() - STATS_HISTORY_MS;

        while (samples.length && samples[0].t < cutoff) {
            samples.shift();
        }

        scheduleStatsSave();
    }

    function getLiveLatencyAverage(proxyId) {
        var cutoff = Date.now() - STATS_HISTORY_MS;

        var samples = (pageStats.proxyLiveLatency[proxyId] || []).filter(
            function (entry) {
                return entry.t >= cutoff;
            }
        );

        if (!samples.length) {
            return null;
        }

        var sum = samples.reduce(function (acc, entry) {
            return acc + entry.ms;
        }, 0);

        return Math.round(sum / samples.length);
    }

    // ------------------------------------------------------------
    // DÉBIT INSTANTANÉ
    // ------------------------------------------------------------
    //
    // Le Worker remonte les octets par paquets de 5 s : le débit est
    // donc quasi gratuit à en déduire. Lissé sur les trois derniers
    // paquets, sinon la valeur sautille d'un affichage à l'autre (un
    // segment vidéo n'arrive pas à intervalle régulier).

    var THROUGHPUT_MAX_AGE_MS = 25000;

    // Poids du dernier échantillon dans la moyenne glissante : un
    // segment vidéo n'arrive pas à intervalle régulier, une valeur
    // brute sautillerait d'un affichage à l'autre.
    var THROUGHPUT_SMOOTHING = 0.5;

    // Un débit PAR ONGLET émetteur, pas un seul global. L'onglet
    // dashboard n'a aucune vidéo à lui : son unique source, ce sont
    // les messages des autres onglets. Il additionne donc ce que
    // chacun télécharge, tandis que la carte de lecture du menu ne
    // montre que le débit de SON onglet.
    var throughputByTab = {};

    function recordThroughputSample(tabId, bytes, minElapsedMs) {
        if (!tabId) {
            return;
        }

        var now = Date.now();

        var previous = throughputByTab[tabId];

        var elapsedMs = previous ? (now - previous.at) : 0;

        // Premier paquet de cet onglet, ou reprise après une longue
        // pause : si la durée média du segment est connue (VOD HLS),
        // on en déduit tout de suite un débit réaliste ; sinon on
        // pose juste le repère temporel.
        if (elapsedMs <= 0 || elapsedMs > THROUGHPUT_MAX_AGE_MS) {
            if (minElapsedMs && minElapsedMs > 0 && bytes > 0) {
                throughputByTab[tabId] = {
                    at: now,
                    bps: bytes / (Math.max(1000, minElapsedMs) / 1000)
                };
            } else {
                throughputByTab[tabId] = { at: now, bps: null };
            }

            return;
        }

        var effectiveElapsedMs = (minElapsedMs && minElapsedMs > 0)
            ? Math.max(elapsedMs, minElapsedMs * 0.85)
            : elapsedMs;

        var instant = bytes / (effectiveElapsedMs / 1000);

        throughputByTab[tabId] = {
            at: now,
            bps:
                previous.bps === null
                    ? instant
                    : previous.bps +
                        (instant - previous.bps) * THROUGHPUT_SMOOTHING
        };
    }

    function clearThroughputForTab(tabId) {
        if (tabId && throughputByTab[tabId]) {
            delete throughputByTab[tabId];
        }
    }

    var dvrVodPendingThroughputBytes = 0;
    var dvrVodPendingFragDurMs = 0;
    var dvrVodQuickFlushTimer = null;

    function dvrVodFlushThroughput() {
        if (dvrVodQuickFlushTimer) {
            clearTimeout(dvrVodQuickFlushTimer);
            dvrVodQuickFlushTimer = null;
        }
        if (!(dvrVodPendingThroughputBytes > 0)) {
            dvrVodPendingThroughputBytes = 0;
            dvrVodPendingFragDurMs = 0;
            return;
        }
        var bytes = dvrVodPendingThroughputBytes;
        var minElapsedMs = dvrVodPendingFragDurMs > 0 ? Math.round(dvrVodPendingFragDurMs) : 0;
        dvrVodPendingThroughputBytes = 0;
        dvrVodPendingFragDurMs = 0;

        recordThroughputSample(TAB_ID, bytes, minElapsedMs);
        if (typeof refreshLiveThroughput === 'function') {
            refreshLiveThroughput();
        }
        if (typeof dashboardVisible !== 'undefined' && dashboardVisible && typeof updateActiveProxyDisplay === 'function') {
            updateActiveProxyDisplay();
        }
        if (typeof configChannel !== 'undefined' && configChannel) {
            try {
                configChannel.postMessage({
                    type: 'vodThroughput',
                    tabId: TAB_ID,
                    bytes: bytes,
                    minElapsedMs: minElapsedMs
                });
            } catch (eBcVodTp) {}
        }
    }

    function dvrVodRecordFragThroughput(bytes, fragDurationSec) {
        if (!(bytes > 0)) return;
        dvrVodPendingThroughputBytes += bytes;
        if (typeof fragDurationSec === 'number' && isFinite(fragDurationSec) && fragDurationSec > 0) {
            dvrVodPendingFragDurMs += fragDurationSec * 1000;
        }
        var curSample = throughputByTab[TAB_ID];
        var needsInitialSample = !curSample || curSample.bps === null || (Date.now() - curSample.at) > THROUGHPUT_MAX_AGE_MS;
        if (needsInitialSample && !dvrVodQuickFlushTimer) {
            dvrVodQuickFlushTimer = setTimeout(dvrVodFlushThroughput, 600);
        }
    }

    function dvrVodResetThroughput(broadcastStop) {
        if (dvrVodQuickFlushTimer) {
            clearTimeout(dvrVodQuickFlushTimer);
            dvrVodQuickFlushTimer = null;
        }
        dvrVodPendingThroughputBytes = 0;
        dvrVodPendingFragDurMs = 0;
        clearThroughputForTab(TAB_ID);
        if (typeof refreshLiveThroughput === 'function') {
            refreshLiveThroughput();
        }
        if (typeof dashboardVisible !== 'undefined' && dashboardVisible && typeof updateActiveProxyDisplay === 'function') {
            updateActiveProxyDisplay();
        }
        if (broadcastStop && typeof configChannel !== 'undefined' && configChannel) {
            try {
                configChannel.postMessage({
                    type: 'vodThroughputStop',
                    tabId: TAB_ID
                });
            } catch (eBcVodStop) {}
        }
    }

    function throughputForTab(tabId) {
        var sample = throughputByTab[tabId];

        if (!sample || sample.bps === null || (Date.now() - sample.at) > THROUGHPUT_MAX_AGE_MS) {
            return null;
        }

        return sample.bps;
    }

    // Débit de CET onglet : carte de lecture du menu.
    function getLiveThroughputBps() {
        return throughputForTab(TAB_ID);
    }

    // Débit de tous les onglets qui lisent : carte du dashboard.
    // Les onglets fermés cessent d'émettre, leur entrée périme
    // toute seule — on la retire au passage.
    function getTotalLiveThroughputBps() {
        var total = null;

        Object.keys(throughputByTab).forEach(function (tabId) {
            var bps = throughputForTab(tabId);

            if (bps === null) {
                if ((Date.now() - throughputByTab[tabId].at) > THROUGHPUT_MAX_AGE_MS) {
                    delete throughputByTab[tabId];
                }

                return;
            }

            total = (total || 0) + bps;
        });

        return total;
    }

    function formatThroughput(bytesPerSecond) {
        if (!bytesPerSecond || bytesPerSecond <= 0) {
            return null;
        }

        var mbps = bytesPerSecond / (1024 * 1024);

        if (mbps < 0.1) {
            return Math.round(bytesPerSecond / 1024) + tt(' Ko/s', ' KB/s');
        }

        return mbps.toFixed(1) + tt(' Mo/s', ' MB/s');
    }

    // ------------------------------------------------------------
    // TCHAT — uniquement TES messages envoyés
    // ------------------------------------------------------------

    // On ne compte QUE les messages que TOI tu envoies. Twitch
    // n'envoie plus forcément les messages du tchat web via le
    // WebSocket IRC classique (une ancienne version de ce script
    // le supposait, et ça ne comptait plus rien) : on détecte donc
    // l'envoi directement sur l'UI — appui sur Entrée dans la zone
    // de saisie, ou clic sur le bouton "Envoyer" — ce qui est
    // indépendant du transport réseau utilisé en interne par Twitch.
    var CHAT_INPUT_SELECTOR = '[data-a-target="chat-input"]';
    var CHAT_SEND_BUTTON_SELECTOR = '[data-a-target="chat-send-button"]';

    // event.target peut être un nœud texte à l'intérieur d'une zone
    // contenteditable, qui n'a pas de .closest().
    function closestElement(node, selector) {
        var el = node && node.nodeType === 1 ? node : (node && node.parentElement);

        return el ? el.closest(selector) : null;
    }

    var CHAT_HISTORY_MAX_PER_STREAMER = 300;

    function recordOwnChatMessage(text) {
        var channel = getTestChannel();

        if (!channel) {
            return;
        }

        pageStats.totals.chatMessagesGlobal++;

        var streamer = getStreamerStats(channel);

        streamer.chatMessages++;
        streamer.lastSeen = Date.now();

        if (!Array.isArray(streamer.messages)) {
            streamer.messages = [];
        }

        if (text) {
            streamer.messages.push({
                t: Date.now(),
                text: text
            });

            if (streamer.messages.length > CHAT_HISTORY_MAX_PER_STREAMER) {
                streamer.messages.shift();
            }
        }

        scheduleStatsSave();
    }

    function isChatAutocompleteOpen() {
        try {
            if (
                typeof bttvAcEl !== 'undefined' &&
                bttvAcEl &&
                bttvAcEl.style.display === 'flex' &&
                typeof bttvAcMatches !== 'undefined' &&
                bttvAcMatches.length > 0
            ) {
                return true;
            }
            var trays = document.querySelectorAll(
                '.chat-input-tray__open, [data-a-target="autocomplete-match-list"], ' +
                '[data-test-selector="autocomplete-tray-contents"], .chat-input [role="listbox"]'
            );
            for (var i = 0; i < trays.length; i++) {
                var tr = trays[i];
                if (
                    tr &&
                    !tr.classList.contains('tp9-hidden-native-ac') &&
                    tr.offsetParent !== null &&
                    tr.getBoundingClientRect().height > 8
                ) {
                    return true;
                }
            }
        } catch (e) {}
        return false;
    }

    function readChatInputRawText(input) {
        if (!input) return '';
        if (typeof input.value === 'string') return input.value.trim();
        return (input.innerText || input.textContent || '').trim();
    }

    function setupChatSendDetection() {
        document.addEventListener(
            'keydown',
            function (event) {
                if (scriptIsOff() || pageConfig.statsEnabled === false) {
                    return;
                }
                if (event.key !== 'Enter' || event.shiftKey || event.isComposing) {
                    return;
                }

                var input = closestElement(event.target, CHAT_INPUT_SELECTOR);

                if (!input) {
                    return;
                }

                if (isChatAutocompleteOpen()) {
                    return;
                }

                var text = readChatInputRawText(input);

                if (!text) {
                    return;
                }

                recordOwnChatMessage(text);
            },
            true
        );

        document.addEventListener(
            'click',
            function (event) {
                if (scriptIsOff() || pageConfig.statsEnabled === false) {
                    return;
                }
                var button = closestElement(event.target, CHAT_SEND_BUTTON_SELECTOR);

                if (!button) {
                    return;
                }

                var input = document.querySelector(CHAT_INPUT_SELECTOR);

                var text = readChatInputRawText(input);

                if (!text) {
                    return;
                }

                recordOwnChatMessage(text);
            },
            true
        );
    }

    setupChatSendDetection();

    // ------------------------------------------------------------
    // BANDE PASSANTE + TEMPS DE VISIONNAGE (estimation)
    // ------------------------------------------------------------

    function estimateKbpsForHeight(height) {
        for (var i = 0; i < BANDWIDTH_TABLE.length; i++) {
            if (height >= BANDWIDTH_TABLE[i].minHeight) {
                return BANDWIDTH_TABLE[i].kbps;
            }
        }

        return BANDWIDTH_TABLE[BANDWIDTH_TABLE.length - 1].kbps;
    }

    var BANDWIDTH_TICK_MS = 5000;

    // ------------------------------------------------------------
    // HISTORIQUE JOURNALIER DU TEMPS DE VISIONNAGE (graphique)
    // ------------------------------------------------------------

    function pad2(n) {
        return n < 10 ? '0' + n : String(n);
    }

    function dateKeyFor(date) {
        return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate());
    }

    // Clé par HEURE (contrairement à dateKeyFor qui regroupe par
    // jour) : sert uniquement au filtre "24h" du graphique, qui a
    // besoin d'un point par heure plutôt qu'un seul total par jour.
    function hourKeyFor(date) {
        return dateKeyFor(date) + '-' + pad2(date.getHours());
    }

    var DAILY_WATCH_HISTORY_DAYS = 370;

    // Fenêtre glissante de 24h + marge : 48h suffisent, pas besoin
    // de garder plus de granularité horaire que ça.
    var HOURLY_WATCH_HISTORY_HOURS = 48;

    // Les clés "YYYY-MM-DD-HH" se comparent aussi lexicographiquement
    // comme des dates (même principe que pruneDailyMap).
    function pruneHourlyMap(map) {
        var cutoff = new Date();

        cutoff.setHours(cutoff.getHours() - HOURLY_WATCH_HISTORY_HOURS);

        var cutoffKey = hourKeyFor(cutoff);

        Object.keys(map).forEach(function (key) {
            if (key < cutoffKey) {
                delete map[key];
            }
        });
    }

    // Les clés "YYYY-MM-DD" se comparent lexicographiquement comme
    // des dates, pas besoin de les reparser pour trouver les vieilles
    // entrées à purger.
    function pruneDailyMap(map) {
        var cutoff = new Date();

        cutoff.setDate(cutoff.getDate() - DAILY_WATCH_HISTORY_DAYS);

        var cutoffKey = dateKeyFor(cutoff);

        Object.keys(map).forEach(function (key) {
            if (key < cutoffKey) {
                delete map[key];
            }
        });
    }

    // ------------------------------------------------------------
    // BANDE PASSANTE : 3 sources, de la plus fiable à la moins
    // ------------------------------------------------------------
    //
    // 1. 'network'  : taille réelle de chaque segment vidéo, mesurée
    //                 dans le Worker HLS déjà patché (voir makePatch)
    //                 et remontée ici par BroadcastChannel. Exact,
    //                 et fonctionne sur tous les navigateurs.
    //
    // 2. 'decoder'  : compteurs d'octets décodés du lecteur
    //                 (webkitVideoDecodedByteCount) — exact aussi,
    //                 mais propriété non standard : Chrome/Edge
    //                 uniquement, absente de Firefox.
    //
    // 3. 'estimate' : l'ancienne méthode (table bitrate ↔ résolution),
    //                 gardée en dernier recours si aucune des deux
    //                 autres n'est disponible.

    // Date du dernier paquet d'octets reçu du Worker. Au-delà de ce
    // délai sans rien recevoir alors que la vidéo tourne, on
    // considère que le comptage réseau n'aboutit pas (Twitch peut
    // très bien charger ses segments ailleurs que dans le Worker
    // qu'on patche) et on bascule sur les sources de repli.
    var lastNetworkBytesAt = 0;
    var NETWORK_BYTES_MAX_AGE_MS = 20000;

    function isNetworkBandwidthLive() {
        return (Date.now() - lastNetworkBytesAt) < NETWORK_BYTES_MAX_AGE_MS;
    }

    // Point d'entrée unique des trois sources : c'est le seul
    // endroit qui écrit les octets dans les stats.
    //
    // `options.viaProxy === false` : octets qui ne sont pas passés
    // par la course des relais (le VOD que le lecteur de retour arri?re lit
    // lui-même). Ils comptent dans les totaux, mais pas au crédit
    // du proxy actif, qui n'y est pour rien.
    function recordBandwidthBytes(channel, bytes, source, options) {
        if (!channel || !bytes || bytes <= 0) {
            return;
        }

        bytes = Math.round(bytes);

        var streamer = getStreamerStats(channel);

        streamer.bandwidthBytes += bytes;
        streamer.lastSeen = Date.now();

        pageStats.totals.bandwidthBytesGlobal += bytes;

        if (source) {
            pageStats.bandwidthSource = source;
        }

        if (
            !(options && options.viaProxy === false) &&
            activeProxyInfo &&
            !activeProxyInfo.direct &&
            activeProxyInfo.channel === channel &&
            activeProxyInfo.proxyId
        ) {
            pageStats.bandwidthByProxy[activeProxyInfo.proxyId] =
                (pageStats.bandwidthByProxy[activeProxyInfo.proxyId] || 0) + bytes;
        }

        // Historique daté, pour le graphique : mêmes clés que le
        // temps de visionnage (un total par jour, un par heure).
        var bwNow = new Date();

        var bwDayKey = dateKeyFor(bwNow);

        pageStats.dailyBandwidth[bwDayKey] = (pageStats.dailyBandwidth[bwDayKey] || 0) + bytes;

        pruneDailyMap(pageStats.dailyBandwidth);

        var bwHourKey = hourKeyFor(bwNow);

        pageStats.hourlyBandwidth[bwHourKey] = (pageStats.hourlyBandwidth[bwHourKey] || 0) + bytes;

        pruneHourlyMap(pageStats.hourlyBandwidth);

        scheduleStatsSave();
    }

    // Compteurs d'octets décodés (Chrome/Edge). On ne garde que le
    // delta entre deux ticks ; un compteur qui repart en arrière
    // signifie qu'on a changé de flux, on repart alors de zéro.
    var decoderByteSample = { video: null, total: 0 };

    function readDecoderBytesDelta(video) {
        if (typeof video.webkitVideoDecodedByteCount !== 'number') {
            return null;
        }

        var total =
            (video.webkitVideoDecodedByteCount || 0) +
            (video.webkitAudioDecodedByteCount || 0);

        if (decoderByteSample.video !== video || total < decoderByteSample.total) {
            decoderByteSample = { video: video, total: total };

            return 0;
        }

        var delta = total - decoderByteSample.total;

        decoderByteSample.total = total;

        return delta;
    }

    // ------------------------------------------------------------
    // TEMPS DE VISIONNAGE : progression réelle de la lecture
    // ------------------------------------------------------------
    //
    // On mesure le delta de video.currentTime plutôt que d'ajouter
    // bêtement la durée du tick : c'est le temps RÉELLEMENT lu, donc
    // insensible au ralentissement des timers par le navigateur, et
    // le buffering/les coupures ne sont plus comptés comme du
    // visionnage. Les sauts (retour arrière dans le DVR, saut au
    // direct) sont ignorés ou plafonnés.

    function emptyTimeSample() {
        return {
            channel: null,
            video: null,
            currentTime: null,
            at: 0
        };
    }

    // Ce qu'on REGARDE. Le lecteur de retour arriere ouvert dans le passé,
    // c'est sa vidéo à lui qui est à l'écran — pas celle de
    // Twitch, qui continue en muet derrière pour remplir la
    // mémoire.
    var watchTimeSample = emptyTimeSample();

    // Le même relevé, tenu à part, sur la vidéo de TWITCH : c'est
    // elle qui télécharge. Sans ce second repère, la bande
    // passante estimée se calait sur le temps de visionnage, et
    // une pause dans le passé cessait de compter des octets qui
    // arrivaient pourtant.
    var bandwidthTimeSample = emptyTimeSample();

    // Marge tolérée au-dessus du temps réellement écoulé entre deux
    // ticks, pour absorber les petites imprécisions de mesure.
    var WATCH_DELTA_MAX_RATIO = 1.5;

    // Le cœur des deux relevés : combien de temps de flux a défilé
    // entre les deux photos, plafonné par l'horloge réelle.
    function sampleAdvance(previous, sample) {

        // Autre élément <video> que la fois précédente (Player
        // Custom qui passe du direct au passé, lecteur Twitch
        // remplacé par une pub) : deux horloges sans rapport,
        // leur écart ne mesure rien.
        if (
            previous.channel !== sample.channel ||
            previous.video !== sample.video ||
            typeof previous.currentTime !== 'number' ||
            typeof sample.currentTime !== 'number'
        ) {
            return 0;
        }

        var deltaMs = (sample.currentTime - previous.currentTime) * 1000;

        // Retour arrière (seek) : rien à compter pour ce tick.
        if (deltaMs <= 0) {
            return 0;
        }

        // Saut en avant : on ne peut pas avoir lu plus que le temps
        // écoulé depuis le tick précédent. Ce plafond se cale sur
        // l'horloge RÉELLE et non sur BANDWIDTH_TICK_MS : le
        // navigateur étire les minuteurs des onglets en
        // arrière-plan, et un plafond figé à 7,5 s y sous-comptait
        // le visionnage alors que la lecture, elle, avait bien
        // avancé pendant tout l'intervalle.
        var elapsedMs = previous.at
            ? (sample.at - previous.at)
            : BANDWIDTH_TICK_MS;

        return Math.min(
            deltaMs,
            Math.max(elapsedMs, BANDWIDTH_TICK_MS) * WATCH_DELTA_MAX_RATIO
        );
    }

    function readWatchedMs(video, channel) {
        var previous = watchTimeSample;

        watchTimeSample = {
            channel: channel,
            video: video,
            currentTime: video.currentTime,
            at: Date.now()
        };

        return sampleAdvance(previous, watchTimeSample);
    }

    // Ce que la vidéo de Twitch a téléchargé, elle, depuis le tick
    // précédent : la source « estimate » s'en sert pour convertir
    // du temps de flux en octets.
    function readDownloadedMs(video, channel) {
        var previous = bandwidthTimeSample;

        bandwidthTimeSample = {
            channel: channel,
            video: video,
            currentTime: video.currentTime,
            at: Date.now()
        };

        return sampleAdvance(previous, bandwidthTimeSample);
    }

    // ------------------------------------------------------------
    // SESSIONS DE VISIONNAGE
    // ------------------------------------------------------------
    //
    // Une session = un bloc de visionnage continu. Deux ticks
    // séparés de moins de SESSION_GAP_MS appartiennent à la même
    // session ; au-delà (pause, changement d'activité, nuit), une
    // nouvelle commence. Peu importe le streamer : enchaîner deux
    // chaînes sans s'arrêter reste une seule session.

    var SESSION_GAP_MS = 10 * 60 * 1000;
    var SESSIONS_MAX = 500;

    function recordSessionProgress(watchedMs) {
        var now = Date.now();

        var sessions = pageStats.sessions;

        var last = sessions[sessions.length - 1];

        if (last && (now - last.end) <= SESSION_GAP_MS) {
            last.end = now;
            last.ms += watchedMs;

            return;
        }

        sessions.push({
            start: now - watchedMs,
            end: now,
            ms: watchedMs
        });

        if (sessions.length > SESSIONS_MAX) {
            sessions.shift();
        }
    }

    // ------------------------------------------------------------
    // CE QUI COMPTE VRAIMENT COMME DU VISIONNAGE
    // ------------------------------------------------------------
    //
    // Une page Twitch peut lire une vidéo sans que tu regardes quoi
    // que ce soit : aperçu automatique du stream en vedette sur
    // l'accueil, carte survolée dans Parcourir, bande-annonce d'une
    // chaîne hors ligne... Tout ça passe par le même <video> et par
    // le même Worker HLS patché. Sans filtre, ces flux gonflent le
    // temps de visionnage ET la bande passante, et créent même des
    // fiches streamer pour des chaînes jamais regardées.
    //
    // On ne crédite donc que deux surfaces :
    //
    //   - le lecteur principal, sur la page d'une chaîne (plein
    //     écran, theatre mode ou fenêtré, peu importe) ;
    //   - le mini-player flottant, qui est bien une lecture que TU
    //     as lancée et qui continue pendant que tu navigues ailleurs
    //     sur le site.
    //
    // Rien ici ne dépend du focus ni de la visibilité de l'onglet :
    // un onglet en arrière-plan continue de compter normalement.

    // Chaîne réellement jouée par le lecteur de CET onglet, remontée
    // par le Worker HLS. C'est la seule source qui connaisse la
    // chaîne du mini-player, puisqu'elle n'est plus dans l'URL une
    // fois qu'on a navigué ailleurs.
    var playerChannel = null;
    var playerChannelAt = 0;

    var PLAYER_CHANNEL_MAX_AGE_MS = 60000;

    function getLivePlayerChannel() {
        if (!playerChannel || (Date.now() - playerChannelAt) > PLAYER_CHANNEL_MAX_AGE_MS) {
            return null;
        }

        return playerChannel;
    }

    // Repli quand le Worker n'a rien remonté (segments chargés hors
    // du Worker patché) : le conteneur flottant contient un lien
    // vers la chaîne qu'il est en train de lire.
    function getFloatingPlayerChannel(video) {
        var container = getFloatingPlayerContainer(video);

        if (!container) {
            return null;
        }

        var links = container.querySelectorAll('a[href^="/"]');

        for (var i = 0; i < links.length; i++) {
            var parts = links[i]
                .getAttribute('href')
                .split('/')
                .filter(Boolean);

            if (parts.length === 1 && NON_CHANNEL_PATHS.indexOf(parts[0].toLowerCase()) === -1) {
                return parts[0].toLowerCase();
            }
        }

        return null;
    }

    // Un live n'a pas de durée connue (MSE laisse `duration` à
    // Infinity) ; une bande-annonce ou un rediff de chaîne hors
    // ligne est une VOD, donc de durée finie. Les deux signaux se
    // couvrent l'un l'autre volontairement : on n'écarte une vidéo
    // que si AUCUN des deux ne dit « live », pour ne jamais risquer
    // d'arrêter de compter un vrai stream si Twitch changeait la
    // façon dont il renseigne `duration`.
    function isLivePlayback(video) {
        if (!isFinite(video.duration)) {
            return true;
        }

        return isNetworkBandwidthLive();
    }

    // Un lecteur flottant ouvert a la priorité : sur l'accueil par
    // exemple, l'aperçu en vedette apparaît avant lui dans le DOM et
    // serait sinon choisi à sa place.
    // La <video> du lecteur perso ne compte JAMAIS comme une
    // lecture Twitch. En mode direct elle est en display:none
    // (rect 0 x 0) sous un habillage en position:fixed : elle
    // cochait donc les deux critères de isMiniPlayerVideo et
    // était prise pour le mini-player de Twitch. Comme elle est
    // vide et en pause, getActivePlayback() renvoyait null et plus
    // RIEN n'était comptabilisé tant que le lecteur perso restait
    // ouvert — ni le temps de visionnage, ni la bande passante
    // (créditée seulement si le channel remonté par le Worker
    // correspond à getWatchedChannel()).
    //
    // Ça réglait aussi dvrSyncVolumeFromPlayer : quand le lecteur
    // Twitch est remplacé (changement de qualité, pub), il rappelle
    // dvrFindLivePlayer() alors que l'habillage existe déjà, et
    // dvrLiveVideo devenait notre propre <video> vide — le volume
    // et la pause du direct ne pilotaient plus rien.
    function isOwnPlayerVideo(video) {
        try {
            return !!(
                video === spAutoplayVideo ||
                (video && video.classList && (
                    video.classList.contains('tp9-sp-autoplay-video') ||
                    video.classList.contains('tp9dvr-video')
                )) ||
                (video && video.closest && video.closest('.tp9dvr, #tp9-sidebar-preview-card, #tp9-sp-autoplay-overlay'))
            );
        } catch (e) {
            return false;
        }
    }

    function isPreviewOrAuxiliaryVideo(video) {
        if (!video) return false;
        try {
            if (video.classList && video.classList.contains('tp9-sidebar-preview-video')) {
                return true;
            }
            if (
                video.closest &&
                video.closest(
                    '#tp9-sidebar-preview-card, #side-nav, [data-a-target="side-nav-bar"], .side-nav, ' +
                    '[data-a-target*="preview-card"], [class*="preview-card"], [data-test-selector*="preview-card"]'
                )
            ) {
                return true;
            }
        } catch (e) {}
        return false;
    }

    var lastVerifiedStreamVideo = null;
    var SDA_BADGE_TEXT_RE = /\b(?:Pub|Ad|Publicité|Advertisement)\s*[:·-]?\s*\d+:\d+\b/i;

    function isClipOrTrailerContext(video) {
        try {
            var host = (location.hostname || '').toLowerCase();
            var path = location.pathname || '';
            if (host.indexOf('clips.twitch.tv') >= 0 || /\/clip\//i.test(path)) {
                return true;
            }
            if (
                video &&
                video.closest &&
                video.closest(
                    '.channel-trailer, [data-a-target="channel-home-tab-trailer"], [data-test-selector*="clip" i]'
                )
            ) {
                return true;
            }
            var src = video ? String(video.currentSrc || video.src || '') : '';
            if (src && /clips\.twitchcdn\.net|clips-media-assets|production\.assets\.clips/i.test(src)) {
                return true;
            }
        } catch (e) {}
        return false;
    }

    // ============================================================
    // CONTRÔLE DE LA LECTURE AUTOMATIQUE (ACCUEIL / HORS LIGNE / VOD)
    // ============================================================
    var nativeAutoplayPauseRef = (typeof HTMLMediaElement !== 'undefined' && HTMLMediaElement.prototype && typeof HTMLMediaElement.prototype.pause === 'function')
        ? HTMLMediaElement.prototype.pause
        : null;
    var autoplayManualUnlock = null;
    var autoplayLastUserNavAt = 0;
    var autoplayLastSeenVodId = null;
    var autoplayLastVodEnding = null;
    var autoplayBlockedVodId = null;
    var autoplayListenersInstalled = false;

    function getPlayerPartsForVideo(video) {
        if (!video) return null;
        var now = Date.now();
        var curSrc = String(video.currentSrc || video.src || '');
        var cached = video.__tp9AutoParts;
        if (cached) {
            if (
                cached.parts &&
                (now - cached.at) < 800 &&
                ((cached.parts.state && cached.parts.state.props) || (cached.parts.player && cached.parts.player.core))
            ) {
                return cached.parts;
            }
            if (!cached.parts && cached.src === curSrc && (now - cached.at) < 500) {
                return null;
            }
        }
        var found = null;
        try {
            var anchor = (video.closest && video.closest('[data-a-target="video-player"], .video-player')) || video;
            var fKey = anchor && Object.keys(anchor).find(function (k) {
                return k.indexOf('__reactFiber$') === 0 || k.indexOf('__reactInternalInstance$') === 0;
            });
            if (fKey && anchor[fKey] && typeof extractTwitchPlayerFromFiberSubtree === 'function') {
                var anc = anchor[fKey];
                var topFiber = anc;
                for (var step = 0; anc && step < 38; step++) {
                    var sn = anc.stateNode;
                    if (sn && sn.nodeType === 1 && (sn.id === 'root' || sn.tagName === 'MAIN')) {
                        break;
                    }
                    topFiber = anc;
                    anc = anc.return;
                }
                found = extractTwitchPlayerFromFiberSubtree(topFiber, 5000);
            }
        } catch (e) {}
        if (!found && typeof findTwitchPlayerParts === 'function') {
            try {
                var globalParts = findTwitchPlayerParts();
                if (globalParts && globalParts.player && typeof globalParts.player.getHTMLVideoElement === 'function') {
                    var pVid = globalParts.player.getHTMLVideoElement();
                    if (!pVid || pVid === video) {
                        found = globalParts;
                    }
                }
            } catch (e2) {}
        }
        video.__tp9AutoParts = { at: now, src: curSrc, parts: found || null };
        return found;
    }

    function getAutoplayStableIdentity(video, parts) {
        try {
            var p = parts || getPlayerPartsForVideo(video);
            var c = p && p.state && p.state.props && p.state.props.content;
            if (c) {
                var idPart = c.channelLogin || c.channel || c.vodID || c.id || c.clipSlug || '';
                if (c.type || idPart) {
                    return String(c.type || 'media').toLowerCase() + ':' + String(idPart || location.pathname || '').toLowerCase();
                }
            }
        } catch (e) {}
        return 'path:' + String(location.pathname || '/').toLowerCase();
    }

    function isHomeCarouselVideo(video) {
        if (!video || isOwnPlayerVideo(video) || isPreviewOrAuxiliaryVideo(video) || isMiniPlayerVideo(video)) {
            return false;
        }
        try {
            if (
                video.closest &&
                video.closest(
                    '.front-page-carousel, [data-a-target="front-page-carousel"], ' +
                    '[data-a-player-type="frontpage"], [class*="front-page-carousel"], ' +
                    '[class*="featured-content-carousel"]'
                )
            ) {
                return true;
            }
            var cleanPath = (location.pathname || '/').replace(/\/+$/, '') || '/';
            if (cleanPath === '/') {
                return true;
            }
        } catch (e) {}
        return false;
    }

    function isOfflineChannelAutoplayVideo(video) {
        if (
            !video ||
            isOwnPlayerVideo(video) ||
            isPreviewOrAuxiliaryVideo(video) ||
            isMiniPlayerVideo(video) ||
            isAdVideoElement(video)
        ) {
            return false;
        }
        try {
            if (
                video.closest &&
                video.closest(
                    '.channel-trailer, [data-a-target="channel-home-tab-trailer"], ' +
                    '[data-a-target="home-offline-carousel"], [data-a-player-type="channel_home_carousel"], ' +
                    '[class*="channel-trailer"]'
                )
            ) {
                return true;
            }
            var ch = typeof getTestChannel === 'function' ? getTestChannel() : null;
            if (!ch) return false;
            var segs = (location.pathname || '').split('/').filter(Boolean);
            if (segs.length === 0 || segs.length > 2) return false;
            if (segs.length === 2 && segs[1].toLowerCase() !== 'home') return false;

            var parts = getPlayerPartsForVideo(video);
            var content = parts && parts.state && parts.state.props && parts.state.props.content;
            if (content && content.type) {
                if (content.type === 'live') {
                    return false;
                }
                return true;
            }
            var src = String(video.currentSrc || video.src || '');
            if (src && /clips\.twitchcdn\.net|clips-media-assets|production\.assets\.clips/i.test(src)) {
                return true;
            }
            var hasOfflineBadge = !!document.querySelector(
                '.channel-status-info--offline, [data-a-target="player-overlay-ChannelOffline"], [class*="channel-status-info--offline"]'
            );
            if (hasOfflineBadge) {
                var hasLiveBadge = !!document.querySelector(
                    '[data-a-target="live-ChannelStatusTextIndicator"], .tw-channel-status-text-indicator, .live-indicator-container'
                );
                if (!hasLiveBadge) {
                    return true;
                }
            }
        } catch (e) {}
        return false;
    }

    function getCurrentVodRouteId() {
        try {
            var m = (location.pathname || '').match(/^\/(?:videos|[^/]+\/video|[^/]+\/v)\/(\d+)/i);
            return m ? m[1] : null;
        } catch (e) {
            return null;
        }
    }

    function trackVodAutoplayTransition() {
        var curVodId = getCurrentVodRouteId();
        var now = Date.now();
        if (curVodId !== autoplayLastSeenVodId) {
            var prevVodId = autoplayLastSeenVodId;
            autoplayLastSeenVodId = curVodId;
            if (
                curVodId &&
                prevVodId &&
                curVodId !== prevVodId &&
                pageConfig.noVodAutoplay &&
                autoplayLastVodEnding &&
                autoplayLastVodEnding.vodId === prevVodId &&
                (now - autoplayLastVodEnding.at) < 25000 &&
                (now - autoplayLastUserNavAt) > 3000
            ) {
                autoplayBlockedVodId = curVodId;
                logEvent('info', '🛑 Lecture auto de la VOD recommandée bloquée (#' + curVodId + ')');
            } else if (!curVodId || (now - autoplayLastUserNavAt) <= 3000) {
                autoplayBlockedVodId = null;
            }
        }
        if (curVodId) {
            var v = findPlaybackVideo();
            if (v && !isOwnPlayerVideo(v) && !isMiniPlayerVideo(v)) {
                var nearEnd = v.ended || (isFinite(v.duration) && v.duration > 15 && (v.duration - v.currentTime) <= 18);
                if (nearEnd) {
                    autoplayLastVodEnding = { vodId: curVodId, at: now };
                }
            }
        }
    }

    function cancelVodRecommendedOverlay() {
        if (scriptIsOff() || !pageConfig.noVodAutoplay) return;
        var curVodId = getCurrentVodRouteId();
        if (!curVodId) return;
        try {
            var directBtns = document.querySelectorAll(
                '[data-a-target="player-overlay-autoplay-cancel"], ' +
                '[data-a-target="autoplay-overlay-cancel-button"], ' +
                '[data-a-target="recommended-video-autoplay-cancel"], ' +
                '[data-test-selector="autoplay-overlay-cancel"], ' +
                '[data-a-target*="autoplay"][data-a-target*="cancel"]'
            );
            for (var i = 0; i < directBtns.length; i++) {
                var btn = directBtns[i];
                if (!btn || btn.__tp9VodAutoplayCancelled || btn.disabled) continue;
                var rect = btn.getBoundingClientRect();
                if (rect.width <= 0 || rect.height <= 0) continue;
                btn.__tp9VodAutoplayCancelled = true;
                try { btn.click(); } catch (e0) {}
                logEvent('info', '🛑 Compte à rebours de VOD recommandée annulé automatiquement');
                return;
            }

            var v = findPlaybackVideo();
            var isNearVodEnd = v && (v.ended || (isFinite(v.duration) && v.duration > 15 && (v.duration - v.currentTime) <= 25));
            if (!isNearVodEnd) return;
            var playerBox = document.querySelector('[data-a-target="video-player"], .video-player');
            if (!playerBox) return;
            var overlayBtns = playerBox.querySelectorAll('button');
            for (var j = 0; j < overlayBtns.length; j++) {
                var ob = overlayBtns[j];
                if (!ob || ob.__tp9VodAutoplayCancelled || ob.disabled) continue;
                if (ob.closest('[data-a-target="player-controls"], [data-a-target="player-settings-menu"], .tp9dvr')) continue;
                var obLabel = ((ob.textContent || '') + ' ' + (ob.getAttribute('aria-label') || '')).trim();
                if (!/^(?:annuler|cancel)$/i.test(obLabel)) continue;
                var card = ob.parentElement && ob.parentElement.parentElement ? ob.parentElement.parentElement : ob.parentElement;
                var cardTxt = card ? (card.textContent || '') : '';
                if (/à suivre|up next|prochaine|recommended|recommand/i.test(cardTxt) || v.ended) {
                    var obRect = ob.getBoundingClientRect();
                    if (obRect.width <= 0 || obRect.height <= 0) continue;
                    ob.__tp9VodAutoplayCancelled = true;
                    try { ob.click(); } catch (e1) {}
                    logEvent('info', '🛑 Vidéo recommandée en fin de VOD annulée automatiquement');
                    return;
                }
            }
        } catch (e) {}
    }

    function isVodRecommendedAutoplayVideo(video) {
        if (
            !video ||
            !pageConfig.noVodAutoplay ||
            isOwnPlayerVideo(video) ||
            isPreviewOrAuxiliaryVideo(video) ||
            isMiniPlayerVideo(video) ||
            isAdVideoElement(video)
        ) {
            return false;
        }
        var curVodId = getCurrentVodRouteId();
        return Boolean(curVodId && autoplayBlockedVodId && curVodId === autoplayBlockedVodId);
    }

    function resolveAutoplayRoot(node) {
        if (!node || !node.closest) return null;
        return node.closest(
            '.video-player, [data-a-target="video-player"], ' +
            '.channel-trailer, [data-a-target="channel-home-tab-trailer"], ' +
            '.front-page-carousel, [data-a-target="front-page-carousel"]'
        );
    }

    function unlockAutoplayForTarget(node) {
        var root = resolveAutoplayRoot(node) || document.body;
        var vid = root && root.querySelector ? root.querySelector('video') : null;
        var stableId = vid ? getAutoplayStableIdentity(vid, null) : ('path:' + String(location.pathname || '/').toLowerCase());
        autoplayManualUnlock = {
            root: root,
            path: location.pathname || '/',
            stableId: stableId,
            until: Date.now() + 6500
        };
        if (root && root.querySelectorAll) {
            var vids = root.querySelectorAll('video');
            for (var i = 0; i < vids.length; i++) {
                vids[i].__tp9UserUnlocked = true;
                vids[i].__tp9UnlockStableId = stableId;
                vids[i].__tp9AutoplayPaused = false;
            }
        }
    }

    function lockAutoplayOnUserPause(node) {
        var root = resolveAutoplayRoot(node);
        if (!root) return;
        if (autoplayManualUnlock && autoplayManualUnlock.root === root) {
            autoplayManualUnlock = null;
        }
        if (root.querySelectorAll) {
            var vids = root.querySelectorAll('video');
            for (var i = 0; i < vids.length; i++) {
                if (isHomeCarouselVideo(vids[i]) || isOfflineChannelAutoplayVideo(vids[i]) || isVodRecommendedAutoplayVideo(vids[i])) {
                    vids[i].__tp9UserUnlocked = false;
                    vids[i].__tp9AutoplayPaused = true;
                }
            }
        }
    }

    function isVideoUnlockedByUser(video, parts) {
        if (!video) return false;
        var now = Date.now();
        var curStableId = getAutoplayStableIdentity(video, parts);
        if (video.__tp9UserUnlocked) {
            if (!video.__tp9UnlockStableId || video.__tp9UnlockStableId.indexOf('path:') === 0) {
                video.__tp9UnlockStableId = curStableId;
                return true;
            }
            if (video.__tp9UnlockStableId === curStableId) {
                return true;
            }
            // Le carrousel ou le lecteur a changé de chaîne / VOD sans nouveau clic Play
            video.__tp9UserUnlocked = false;
            video.__tp9UnlockStableId = '';
        }
        if (autoplayManualUnlock && now < autoplayManualUnlock.until) {
            var sameRoot = !autoplayManualUnlock.root ||
                autoplayManualUnlock.root === document.body ||
                (autoplayManualUnlock.root.contains && autoplayManualUnlock.root.contains(video));
            var sameTarget = (autoplayManualUnlock.path === (location.pathname || '/')) &&
                (
                    !autoplayManualUnlock.stableId ||
                    autoplayManualUnlock.stableId.indexOf('path:') === 0 ||
                    autoplayManualUnlock.stableId === curStableId
                );
            if (sameRoot && sameTarget) {
                video.__tp9UserUnlocked = true;
                video.__tp9UnlockStableId = curStableId;
                video.__tp9AutoplayPaused = false;
                return true;
            }
        }
        return false;
    }

    function shouldBlockAutoplayForVideo(video) {
        if (scriptIsOff() || !video || !(video instanceof HTMLVideoElement)) {
            return false;
        }
        trackVodAutoplayTransition();
        var matched =
            (!!pageConfig.noHomeAutoplay && isHomeCarouselVideo(video)) ||
            (!!pageConfig.noOfflineAutoplay && isOfflineChannelAutoplayVideo(video)) ||
            (!!pageConfig.noVodAutoplay && isVodRecommendedAutoplayVideo(video));
        if (!matched) {
            if (video.__tp9AutoplayPaused) {
                video.__tp9AutoplayPaused = false;
            }
            return false;
        }
        if (isVideoUnlockedByUser(video, null)) {
            return false;
        }
        return true;
    }

    function isAutoplayProtectedPause(video) {
        if (!video) return false;
        if (video.__tp9AutoplayPaused || video.__tp9ExpVodPaused) return true;
        if (shouldBlockAutoplayForVideo(video)) return true;
        if (video.paused && (isHomeCarouselVideo(video) || isOfflineChannelAutoplayVideo(video))) {
            return true;
        }
        return false;
    }

    function createAutoplayBlockedPromise() {
        var err;
        try {
            err = new DOMException('The play() request was interrupted because autoplay is disabled.', 'NotAllowedError');
        } catch (e) {
            err = new Error('Autoplay disabled');
            err.name = 'NotAllowedError';
        }
        var p = Promise.reject(err);
        p.catch(function () {});
        return p;
    }

    function pauseAutoplayVideo(video) {
        if (!video || video.__tp9PausingNow) return;
        video.__tp9PausingNow = true;
        try {
            video.autoplay = false;
            try { video.removeAttribute('autoplay'); } catch (e0) {}
            video.__tp9AutoplayPaused = true;
            if (!video.paused && nativeAutoplayPauseRef) {
                try { nativeAutoplayPauseRef.call(video); } catch (e1) {}
            }
        } finally {
            video.__tp9PausingNow = false;
        }
        if (video.__tp9CtrlPauseQueued) return;
        video.__tp9CtrlPauseQueued = true;
        var syncControllerPause = function () {
            video.__tp9CtrlPauseQueued = false;
            if (!video.isConnected || !shouldBlockAutoplayForVideo(video)) return;
            video.__tp9AutoplayPaused = true;
            var parts = getPlayerPartsForVideo(video);
            var player = parts && parts.player;
            if (player && typeof player.pause === 'function') {
                try {
                    var alreadyPaused = typeof player.isPaused === 'function' ? player.isPaused() : false;
                    if (!alreadyPaused) {
                        player.pause();
                    }
                } catch (e2) {}
            }
            if (!video.paused && nativeAutoplayPauseRef) {
                try { nativeAutoplayPauseRef.call(video); } catch (e3) {}
            }
        };
        setTimeout(syncControllerPause, 0);
        setTimeout(function () {
            if (video.isConnected && shouldBlockAutoplayForVideo(video)) {
                syncControllerPause();
            }
        }, 140);
    }

    function enforceAutoplayPolicies(forceResetUnlock) {
        if (scriptIsOff()) return;
        trackVodAutoplayTransition();
        if (pageConfig.noVodAutoplay) {
            cancelVodRecommendedOverlay();
        }
        if (!pageConfig.noHomeAutoplay && !pageConfig.noOfflineAutoplay && !pageConfig.noVodAutoplay) {
            return;
        }
        if (forceResetUnlock) {
            autoplayManualUnlock = null;
        }
        var videos = document.querySelectorAll('video');
        for (var i = 0; i < videos.length; i++) {
            var v = videos[i];
            if (forceResetUnlock) {
                if (
                    (pageConfig.noHomeAutoplay && isHomeCarouselVideo(v)) ||
                    (pageConfig.noOfflineAutoplay && isOfflineChannelAutoplayVideo(v)) ||
                    (pageConfig.noVodAutoplay && isVodRecommendedAutoplayVideo(v))
                ) {
                    v.__tp9UserUnlocked = false;
                    v.__tp9UnlockStableId = '';
                }
            }
            if (shouldBlockAutoplayForVideo(v)) {
                if (!v.paused || !v.__tp9AutoplayPaused || v.autoplay) {
                    pauseAutoplayVideo(v);
                }
            }
        }
    }

    function handleAutoplayOptionToggle(optionKey, enabled) {
        if (enabled) {
            enforceAutoplayPolicies(true);
        } else {
            var videos = document.querySelectorAll('video');
            for (var i = 0; i < videos.length; i++) {
                var v = videos[i];
                if (
                    (optionKey === 'noHomeAutoplay' && isHomeCarouselVideo(v)) ||
                    (optionKey === 'noOfflineAutoplay' && isOfflineChannelAutoplayVideo(v)) ||
                    (optionKey === 'noVodAutoplay' && isVodRecommendedAutoplayVideo(v))
                ) {
                    v.__tp9AutoplayPaused = false;
                }
            }
            if (optionKey === 'noVodAutoplay') {
                autoplayBlockedVodId = null;
            }
        }
    }

    function installAutoplayCaptureHooks() {
        if (autoplayListenersInstalled || typeof window === 'undefined' || typeof document === 'undefined') {
            return;
        }
        autoplayListenersInstalled = true;

        var onUserPointerOrClick = function (event) {
            if (!event || !event.isTrusted || scriptIsOff()) return;
            if (typeof event.button === 'number' && event.button !== 0) return;
            var t = event.target && event.target.nodeType === 3 ? event.target.parentElement : event.target;
            if (!t || !t.closest) return;

            // Mémorise tout clic de navigation de l'utilisateur (ex: clic volontaire sur une VOD)
            if (t.closest('a[href]') || !t.closest('[data-a-target="video-player"], .video-player')) {
                autoplayLastUserNavAt = Date.now();
            }

            var playBtn = t.closest(
                '[data-a-target="player-play-pause-button"], ' +
                '[data-a-target="player-overlay-play-button"], ' +
                '.channel-trailer button, [data-a-target="channel-home-tab-trailer"] button'
            );
            var surface = !playBtn
                ? t.closest('[data-a-target="player-overlay-click-handler"]')
                : null;
            var directTrailerVid = (!playBtn && !surface && t.tagName === 'VIDEO' && t.closest('.channel-trailer, [data-a-target="channel-home-tab-trailer"]'))
                ? t
                : null;

            if (!playBtn && !surface && !directTrailerVid) return;
            if (playBtn) {
                var btnLabel = ((playBtn.getAttribute('aria-label') || '') + ' ' + (playBtn.getAttribute('data-a-target') || '')).toLowerCase();
                if (/mute|unmute|son|volume|plein|fullscreen|settings|param|clip|théâtre|theatre/i.test(btnLabel) && btnLabel.indexOf('play') < 0 && btnLabel.indexOf('lecture') < 0 && btnLabel.indexOf('pause') < 0) {
                    return;
                }
            }

            var root = resolveAutoplayRoot(t);
            var vid = root && root.querySelector ? root.querySelector('video') : directTrailerVid;
            if (!vid || vid.paused || vid.ended) {
                unlockAutoplayForTarget(root || t);
            } else if (event.type === 'click') {
                lockAutoplayOnUserPause(root || t);
            }
        };

        window.addEventListener('pointerdown', onUserPointerOrClick, true);
        window.addEventListener('click', onUserPointerOrClick, true);

        window.addEventListener('keydown', function (event) {
            if (!event || !event.isTrusted || scriptIsOff()) return;
            var t = event.target && event.target.nodeType === 3 ? event.target.parentElement : event.target;
            if (t && t.closest && t.closest('input, textarea, select, [contenteditable="true"], [data-a-target="chat-input"]')) {
                return;
            }
            if (event.key === 'Enter' && t && t.closest && t.closest('a[href]')) {
                autoplayLastUserNavAt = Date.now();
            }
            if (event.key === ' ' || event.key === 'k' || event.key === 'K' || event.key === 'Enter') {
                var root = (t && resolveAutoplayRoot(t)) || document.querySelector('.front-page-carousel .video-player, [data-a-target="video-player"], .video-player');
                if (root) {
                    var vid = root.querySelector('video');
                    if (!vid || vid.paused || vid.ended) {
                        unlockAutoplayForTarget(root);
                    }
                }
            }
        }, true);

        var onMediaAutoplayEvent = function (event) {
            if (scriptIsOff()) return;
            var v = event && event.target;
            if (!v || !(v instanceof HTMLVideoElement)) return;
            if (shouldBlockAutoplayForVideo(v)) {
                pauseAutoplayVideo(v);
            }
        };
        document.addEventListener('loadedmetadata', onMediaAutoplayEvent, true);
        document.addEventListener('play', onMediaAutoplayEvent, true);
        document.addEventListener('playing', onMediaAutoplayEvent, true);
        document.addEventListener('ended', function (event) {
            if (scriptIsOff()) return;
            var v = event && event.target;
            if (v && (v instanceof HTMLVideoElement)) {
                trackVodAutoplayTransition();
                if (pageConfig.noVodAutoplay) {
                    cancelVodRecommendedOverlay();
                    setTimeout(cancelVodRecommendedOverlay, 180);
                    setTimeout(cancelVodRecommendedOverlay, 600);
                }
            }
        }, true);
    }

    installAutoplayCaptureHooks();

    var SDA_PLAYER_MODIFIER_CLASSES_RE = /\bvideo-player--stream-display-ad_(?:lower-third|squeezeback|vertical-video|left-third)\b/;

    // Sélecteurs stricts des vrais conteneurs de pub SDA (ne matche JAMAIS .video-player--stream-display-ad_*
    // posé sur le conteneur vidéo principal ni la sonde 1x1 .adsbox de détection anti-adblock Twitch).
    var SDA_EXPLICIT_CONTAINER_SELECTORS =
        '.stream-display-ad__wrapper:not(.adsbox),' +
        '[class^="stream-display-ad__"]:not(.adsbox),' +
        '[class*=" stream-display-ad__"]:not(.adsbox),' +
        '[data-test-selector="sda-wrapper"],' +
        '[data-test-selector="sda-container"],' +
        '[data-test-selector="sda-transform"],' +
        '[data-test-selector="sda-frame"],' +
        '[data-test-selector^="sda-iframe"],' +
        '[data-test-selector="shoppable-sda-wrapper"],' +
        '[data-a-target="sda-wrapper"],' +
        '[data-a-target="sda-container"],' +
        '[data-a-target="sda-frame"],' +
        '[data-test-selector="sad-overlay"],' +
        '[data-test-selector="ad-banner-default-text"]';

    function playerRootHasAdSignal(playerRoot) {
        if (!playerRoot) return false;
        try {
            if (
                playerRoot.querySelector(
                    '[data-a-target="video-ad-label"], [data-a-target="video-ad-countdown"], ' +
                    '[aria-label="Publicité"], [aria-label="Ad"], ' +
                    SDA_EXPLICIT_CONTAINER_SELECTORS
                )
            ) {
                return true;
            }
            var nodes = playerRoot.querySelectorAll('span, div, p, strong, b');
            for (var i = 0; i < nodes.length; i++) {
                var n = nodes[i];
                if (!n || n.children.length > 5) continue;
                var txt = (n.textContent || '').trim();
                if (txt.length >= 4 && txt.length <= 32 && SDA_BADGE_TEXT_RE.test(txt)) {
                    return true;
                }
            }
        } catch (e) {}
        return false;
    }

    function isConfirmedLiveOrLongStreamVideo(video) {
        if (!video || video.nodeType !== 1) return false;
        if (isOwnPlayerVideo(video) || isPreviewOrAuxiliaryVideo(video)) return false;
        try {
            if (video.closest && video.closest(SDA_EXPLICIT_CONTAINER_SELECTORS)) {
                return false;
            }
            var src = String(video.currentSrc || video.src || '');
            if (src && src.indexOf('blob:') !== 0 && src.indexOf('data:') !== 0) {
                return false;
            }
            var dur = video.duration;
            // Flux direct MediaSource (Infinity sous Chromium, ~9223372036855 s sous Firefox)
            // ou VOD > 5 min : ne peut jamais être un spot publicitaire (<= 180 s).
            // Attention : NaN (avant loadedmetadata) est volontairement exclu ici.
            if (dur === Infinity || (typeof dur === 'number' && isFinite(dur) && dur > 300)) {
                return true;
            }
            var isShortFiniteAdCandidate = (
                typeof dur === 'number' &&
                isFinite(dur) &&
                dur > 0 &&
                dur <= 180 &&
                Boolean(getTestChannel())
            );
            if (!isShortFiniteAdCandidate) {
                var parts = getPlayerPartsForVideo(video);
                if (parts && parts.player && typeof parts.player.getHTMLVideoElement === 'function') {
                    var pVid = parts.player.getHTMLVideoElement();
                    if (pVid === video) {
                        var c = parts.state && parts.state.props && parts.state.props.content;
                        var cType = c && c.type ? String(c.type).toLowerCase() : '';
                        if (cType === 'live' || cType === 'vod') {
                            return true;
                        }
                    }
                }
            }
        } catch (e) {}
        return false;
    }

    function isAdVideoElement(video) {
        if (!video || video.nodeType !== 1) return false;
        if (isOwnPlayerVideo(video) || isPreviewOrAuxiliaryVideo(video) || isMiniPlayerVideo(video)) {
            return false;
        }
        if (isClipOrTrailerContext(video)) {
            return false;
        }
        try {
            if (video.closest && video.closest(SDA_EXPLICIT_CONTAINER_SELECTORS)) {
                return true;
            }
            var src = String(video.currentSrc || video.src || '');
            // Les flux live et VOD de Twitch utilisent toujours MediaSource (blob:).
            // Hors clips/bandes-annonces déjà exclus plus haut, une URL directe http(s) est une pub.
            if (src && src.indexOf('blob:') !== 0 && src.indexOf('data:') !== 0) {
                return true;
            }
            if (video === dvrLiveVideo) {
                return false;
            }
            var playerRoot = video.closest
                ? video.closest('.video-player__default-player, .video-player, [data-a-target="video-player"]')
                : null;
            var otherStreamVid = null;
            if (playerRoot) {
                var allVids = playerRoot.querySelectorAll('video');
                for (var i = 0; i < allVids.length; i++) {
                    var v = allVids[i];
                    if (v === video || isOwnPlayerVideo(v) || isPreviewOrAuxiliaryVideo(v)) continue;
                    if (
                        (v.classList && v.classList.contains('tp9-sda-hidden')) ||
                        (v.closest && (v.closest('.tp9-sda-hidden') || v.closest(SDA_EXPLICIT_CONTAINER_SELECTORS)))
                    ) {
                        continue;
                    }
                    var vSrc = String(v.currentSrc || v.src || '');
                    if (vSrc && vSrc.indexOf('blob:') !== 0 && vSrc.indexOf('data:') !== 0) {
                        continue;
                    }
                    if (!vSrc && v.readyState === 0 && v.paused) {
                        continue;
                    }
                    if (
                        getTestChannel() &&
                        typeof v.duration === 'number' &&
                        isFinite(v.duration) &&
                        v.duration > 0 &&
                        v.duration <= 180
                    ) {
                        continue;
                    }
                    otherStreamVid = v;
                    if (v === lastVerifiedStreamVideo || v === dvrLiveVideo || isConfirmedLiveOrLongStreamVideo(v)) break;
                }
            }
            // Pour une vidéo MediaSource (blob:) ou en cours de montage (src vide pendant setSrc),
            // on n'autorise JAMAIS à la classer comme pub s'il n'existe pas une seconde vidéo
            // de flux dans le lecteur : masquer l'unique <video> blob: crée un écran noir définitif
            // (notamment pendant setSrc où video.duration est brièvement fini <= 180 s ou sur un live 9:16).
            if (!otherStreamVid) {
                return false;
            }
            // Protection absolue : un flux live MSE (Infinity / durée géante Firefox) ou une VOD > 5 min
            // ne doit JAMAIS être classé comme vidéo publicitaire.
            if (isConfirmedLiveOrLongStreamVideo(video)) {
                return false;
            }
            var inMainVideoRef = Boolean(video.closest && video.closest('[data-a-target="video-ref"], .video-ref'));
            var otherInMainVideoRef = Boolean(otherStreamVid.closest && otherStreamVid.closest('[data-a-target="video-ref"], .video-ref'));
            if (inMainVideoRef && !otherInMainVideoRef) {
                return false;
            }
            var hasCorroboratingAdSignal = Boolean(otherStreamVid) || playerRootHasAdSignal(playerRoot);

            // Vidéo publicitaire au format vertical (9:16, ex. "Pub 0:06") en présence d'une seconde vidéo :
            if (hasCorroboratingAdSignal && video.videoWidth > 0 && video.videoHeight > video.videoWidth * 1.05) {
                return true;
            }
            // Sur une chaîne en direct, une seconde vidéo à durée courte finie (<= 180 s) est un spot pub
            if (
                hasCorroboratingAdSignal &&
                getTestChannel() &&
                typeof video.duration === 'number' &&
                isFinite(video.duration) &&
                video.duration > 0 &&
                video.duration <= 180
            ) {
                return true;
            }
            if (playerRoot && otherStreamVid) {
                var branch = video;
                while (
                    branch.parentElement &&
                    branch.parentElement !== playerRoot &&
                    !branch.parentElement.contains(otherStreamVid)
                ) {
                    branch = branch.parentElement;
                }
                if (
                    branch &&
                    !branch.contains(otherStreamVid) &&
                    (typeof isProtectedPlayerUiBranch !== 'function' || !isProtectedPlayerUiBranch(branch))
                ) {
                    var branchTxt = (branch.textContent || '').trim();
                    if (SDA_BADGE_TEXT_RE.test(branchTxt)) {
                        return true;
                    }
                    var rootRect = playerRoot.getBoundingClientRect();
                    var bRect = branch.getBoundingClientRect();
                    if (
                        rootRect.width > 300 &&
                        bRect.width > 40 &&
                        bRect.width < rootRect.width * 0.48 &&
                        bRect.height > bRect.width * 1.05
                    ) {
                        return true;
                    }
                }
            }
        } catch (e) {}
        return false;
    }

    function findPlaybackVideo() {
        var onChannelOrVod = Boolean(
            (typeof getTestChannel === 'function' && getTestChannel()) ||
            (typeof getCurrentVodRouteId === 'function' && getCurrentVodRouteId())
        );
        // Hors page de chaîne ou de VOD (ex: Accueil, Parcourir), le lecteur
        // flottant réduit (mini-player) a la priorité absolue sur le carrousel
        // d'accueil pour que le suivi et le bloqueur continuent dessus.
        if (!onChannelOrVod) {
            var miniCandidates = document.querySelectorAll(
                '.persistent-player--mini video, .persistent-player video, [data-a-player-state="mini"] video, video'
            );
            for (var mi = 0; mi < miniCandidates.length; mi++) {
                var mVid = miniCandidates[mi];
                if (!mVid || isOwnPlayerVideo(mVid) || isPreviewOrAuxiliaryVideo(mVid) || isAdVideoElement(mVid)) {
                    continue;
                }
                if (
                    isMiniPlayerVideo(mVid) ||
                    (mVid.closest && mVid.closest('.persistent-player--mini, [data-a-player-state="mini"]'))
                ) {
                    return mVid;
                }
            }
        }
        var mainVideos = document.querySelectorAll(
            '.persistent-player .video-player video, [data-a-target="video-player"] video, .video-player video'
        );
        var bestMain = null;
        var bestScore = -9999;
        for (var m = 0; m < mainVideos.length; m++) {
            var mv = mainVideos[m];
            if (isOwnPlayerVideo(mv) || isPreviewOrAuxiliaryVideo(mv) || isMiniPlayerVideo(mv)) {
                continue;
            }
            if (isAdVideoElement(mv)) {
                continue;
            }
            var src = String(mv.currentSrc || mv.src || '');
            if (!src && mv.readyState === 0 && mv.paused && mainVideos.length > 1) {
                continue;
            }
            var score = 0;
            if (src.indexOf('blob:') === 0) score += 40;
            if (mv === dvrLiveVideo && (src.indexOf('blob:') === 0 || mv.readyState > 0)) score += 50;
            else if (mv === lastVerifiedStreamVideo && (src.indexOf('blob:') === 0 || mv.readyState > 0)) score += 20;
            if (!mv.paused && mv.readyState >= 2) score += 25;
            if (mv.closest && mv.closest('[data-a-target="video-ref"], .video-ref')) score += 15;
            if (mv.videoWidth > 0 && mv.videoWidth >= mv.videoHeight) score += 20;
            var mvDur = mv.duration;
            if (mvDur === Infinity || (typeof mvDur === 'number' && isFinite(mvDur) && mvDur > 300)) {
                score += 35;
            }
            if (score > bestScore) {
                bestScore = score;
                bestMain = mv;
            }
        }
        if (bestMain) {
            if (bestScore >= 40) {
                lastVerifiedStreamVideo = bestMain;
            }
            return bestMain;
        }

        var videos = document.querySelectorAll('video');

        var fallback = null;

        for (var i = 0; i < videos.length; i++) {
            if (isOwnPlayerVideo(videos[i]) || isPreviewOrAuxiliaryVideo(videos[i]) || isAdVideoElement(videos[i])) {
                continue;
            }

            if (isMiniPlayerVideo(videos[i])) {
                return videos[i];
            }

            if (!fallback) {
                fallback = videos[i];
            }
        }

        return fallback;
    }

    // Renvoie { video, channel } si cet onglet lit bien un live à
    // comptabiliser, sinon null.
    function getActivePlayback() {
        var urlChannel = getTestChannel();

        if (
            urlChannel &&
            typeof expVodIsPlayingVod === 'function' &&
            expVodIsPlayingVod() &&
            dvrVideo &&
            !dvrVideo.paused &&
            !dvrVideo.ended &&
            (dvrVideo.readyState >= 2 || (dvrVideo.currentTime > 0 && !!dvrHls))
        ) {
            return { video: dvrVideo, channel: urlChannel };
        }

        if (
            urlChannel &&
            typeof spAutoplayVisible !== 'undefined' &&
            spAutoplayVisible &&
            typeof spAutoplayVideo !== 'undefined' &&
            spAutoplayVideo &&
            spAutoplayVideo.isConnected &&
            !spAutoplayVideo.paused &&
            !spAutoplayVideo.ended &&
            spAutoplayVideo.readyState >= 2
        ) {
            return { video: spAutoplayVideo, channel: urlChannel };
        }

        var video = findPlaybackVideo();

        if (!video || video.paused || video.ended || video.readyState < 2) {
            return null;
        }

        if (!isLivePlayback(video)) {
            return null;
        }

        // Page d'une chaîne : c'est elle qu'on crédite. Twitch
        // referme le mini-player en arrivant sur une chaîne, il n'y
        // a donc pas d'ambiguïté possible ici.
        if (urlChannel) {
            return { video: video, channel: urlChannel };
        }

        // Ailleurs (accueil, Parcourir, ...) : seul le lecteur
        // flottant compte, tout le reste est un aperçu automatique.
        if (!isMiniPlayerVideo(video)) {
            return null;
        }

        var floatingChannel =
            getLivePlayerChannel() ||
            getFloatingPlayerChannel(video);

        return floatingChannel
            ? { video: video, channel: floatingChannel }
            : null;
    }

    function getWatchedChannel() {
        var playback = getActivePlayback();

        return playback ? playback.channel : null;
    }

    // La vidéo qu'on REGARDE, qui n'est pas toujours celle qui
    // joue le direct. lecteur de retour arriere ouvert dans le passé (mémoire
    // ou VOD) : c'est la sienne qui est à l'écran, et celle de
    // Twitch continue en muet derrière pour remplir la mémoire. Le
    // temps de visionnage se lisait sur celle de Twitch : une
    // pause faite dans le passé continuait donc de compter comme
    // du visionnage.
    //
    // getActivePlayback, lui, reste calé sur le lecteur Twitch :
    // c'est lui qui télécharge, et la bande passante doit suivre
    // les octets réellement reçus, pause dans le passé comprise.
    function getShownVideo(liveVideo) {
        if (dvrOverlay && dvrVideo && !dvrIsLive()) {
            return dvrVideo;
        }
        if (
            typeof spAutoplayVisible !== 'undefined' &&
            spAutoplayVisible &&
            typeof spAutoplayVideo !== 'undefined' &&
            spAutoplayVideo &&
            spAutoplayVideo.isConnected
        ) {
            return spAutoplayVideo;
        }

        return liveVideo;
    }

    function trackBandwidthAndWatchTime() {
        if (typeof dvrVodFlushThroughput === 'function' && dvrVodPendingThroughputBytes > 0) {
            dvrVodFlushThroughput();
        }

        var playback = getActivePlayback();

        if (!playback) {
            emitLiveStreamerStop();

            // Lecture interrompue, ou vidéo qui ne doit pas compter
            // (aperçu automatique, bande-annonce) : on oublie les
            // repères, sinon la reprise compterait tout le temps
            // écoulé entre les deux.
            watchTimeSample = emptyTimeSample();
            bandwidthTimeSample = emptyTimeSample();

            return;
        }

        var channel = playback.channel;
        var video = playback.video;

        if (activeLiveHeartbeatChannel && activeLiveHeartbeatChannel !== channel) {
            emitLiveStreamerStop();
        }

        // Le temps de visionnage se lit sur la vidéo À L'ÉCRAN, les
        // octets sur celle de Twitch : voir getShownVideo.
        var shownVideo = getShownVideo(video);

        var watchedMs = 0;
        var shownPlaying = Boolean(
            shownVideo &&
            !shownVideo.paused &&
            !shownVideo.ended &&
            (shownVideo.readyState >= 2 || (shownVideo === dvrVideo && shownVideo.currentTime > 0 && !!dvrHls))
        );

        if (shownVideo === video || shownPlaying) {
            watchedMs = readWatchedMs(shownVideo, channel);
        } else {
            emitLiveStreamerStop();

            // Passé mis en pause, ou source encore en chargement :
            // rien à compter, et un repère périmé ferait compter un
            // saut à la reprise.
            watchTimeSample = emptyTimeSample();
        }

        // ---- bande passante ----
        // En lecture VOD (dvrVideo), les octets sont déjà comptés au
        // segment près par hls.js (FRAG_LOADED -> 'network') : on ne
        // déclenche jamais le repli décodeur/estimation par-dessus,
        // même si hls.js a pré-chargé assez d'avance pour faire une
        // pause réseau de plus de 20 s.
        var isVodManagedVideo = (typeof dvrVideo !== 'undefined' && dvrVideo && video === dvrVideo);

        if (isNetworkBandwidthLive() || isVodManagedVideo) {

            // Déjà comptabilisée à la réception (source 'network').
        } else {
            var decoderDelta = readDecoderBytesDelta(video);

            if (decoderDelta !== null) {
                recordBandwidthBytes(channel, decoderDelta, 'decoder');
            } else {

                // Sur la vidéo de TWITCH, et non sur le temps de
                // visionnage : elle télécharge même quand le passé
                // est en pause, et ces octets-là sont bien reçus.
                var downloadedMs = readDownloadedMs(video, channel);

                if (downloadedMs > 0) {
                    var kbps = estimateKbpsForHeight(video.videoHeight || 0);

                    recordBandwidthBytes(
                        channel,
                        (kbps * 1000 / 8) * (downloadedMs / 1000),
                        'estimate'
                    );
                }
            }
        }

        // ---- temps de visionnage ----

        if (watchedMs <= 0) {
            if (shownPlaying && pageStats.streamers[channel]) {
                pageStats.streamers[channel].lastSeen = Date.now();
                emitLiveStreamerTick(channel);
            }
            return;
        }

        var streamer = getStreamerStats(channel);

        streamer.watchTimeMs += watchedMs;
        streamer.lastSeen = Date.now();

        pageStats.totals.watchTimeMsGlobal += watchedMs;
        // Mode Adblock : compté à part, pour que la part de pub d'un
        // streamer ne mélange pas les heures passées en mode Proxy,
        // où les pubs ne sont pas comptées.
        if (directPlaybackOn() && !(typeof dvrStreamEnded === 'function' && dvrStreamEnded())) {
            streamer.adblockWatchMs = (streamer.adblockWatchMs || 0) + watchedMs;
            pageStats.totals.adblockWatchMsGlobal =
                (pageStats.totals.adblockWatchMsGlobal || 0) + watchedMs;
            // Compteur de la médaille : démarré avec elle, pour que
            // les pubs comptées avant ne gonflent pas la part de pub.
            streamer.adShareWatchMs = (streamer.adShareWatchMs || 0) + watchedMs;
            spAddStreamWatch(channel, watchedMs);
            if (typeof expVodAdvanceCommercialBreak === 'function') {
                expVodAdvanceCommercialBreak(channel, watchedMs);
            }
        }

        recordSessionProgress(watchedMs);

        var now2 = new Date();

        var dayKey = dateKeyFor(now2);

        pageStats.dailyWatchTime[dayKey] = (pageStats.dailyWatchTime[dayKey] || 0) + watchedMs;

        pruneDailyMap(pageStats.dailyWatchTime);

        var hourKey = hourKeyFor(now2);

        pageStats.hourlyWatchTime[hourKey] = (pageStats.hourlyWatchTime[hourKey] || 0) + watchedMs;

        pruneHourlyMap(pageStats.hourlyWatchTime);

        var heatKey = now2.getDay() + '-' + now2.getHours();

        pageStats.watchHeatmap[heatKey] = (pageStats.watchHeatmap[heatKey] || 0) + watchedMs;

        emitLiveStreamerTick(channel);

        if (
            typeof dashboardVisible !== 'undefined' &&
            dashboardVisible &&
            typeof activeDashboardTab !== 'undefined' &&
            activeDashboardTab === 'stats' &&
            typeof updateQuickStatsPane === 'function'
        ) {
            updateQuickStatsPane();
        }

        scheduleStatsSave();
    }

    function formatBytes(bytes) {
        if (!bytes) {
            return tt('0 Mo', '0 MB');
        }

        var mb = bytes / (1024 * 1024);

        // Passe en Go dès 1000 Mo plutôt qu'à 1024, pour éviter
        // d'afficher des valeurs à 3-4 chiffres pleines de zéros.
        if (mb >= 1000) {
            return (mb / 1000).toFixed(2) + tt(' Go', ' GB');
        }

        return mb.toFixed(1) + tt(' Mo', ' MB');
    }

    function formatNumber(n) {
        var num = Number(n) || 0;
        return num.toLocaleString(typeof uiLocale === 'function' ? uiLocale() : 'fr-FR');
    }

    function formatDuration(ms) {
        if (!ms) {
            return '0 min';
        }

        var totalMinutes = Math.round(ms / 60000);

        var hours = Math.floor(totalMinutes / 60);
        var minutes = totalMinutes % 60;

        if (hours > 0) {
            return hours + 'h' + (minutes < 10 ? '0' : '') + minutes;
        }

        return minutes + ' min';
    }

    // ------------------------------------------------------------
    // CE QUI BOUGE MAINTENANT S'AFFICHE AU DÉTAIL PRÈS
    // ------------------------------------------------------------
    //
    // Un total arrondi à la minute et aux dizaines de Mo convient
    // très bien à un historique : on le lit d'un coup d'œil et on
    // n'a que faire de la troisième décimale de six mois de
    // visionnage. Mais sur une chaîne EN COURS, c'est justement le
    // dernier chiffre qu'on regarde — celui qui prouve que la mesure
    // tourne. « 2h24 » fige pendant une minute entière, « 9,37 Go »
    // pendant plusieurs minutes.
    //
    // D'où deux formats de plus, réservés aux lignes en cours.

    function formatDurationPrecise(ms) {
        var totalSeconds = Math.max(0, Math.floor(ms / 1000));

        var hours = Math.floor(totalSeconds / 3600);
        var minutes = Math.floor((totalSeconds % 3600) / 60);
        var seconds = totalSeconds % 60;

        if (hours > 0) {
            return hours + 'h ' +
                (minutes < 10 ? '0' : '') + minutes + 'm ' +
                (seconds < 10 ? '0' : '') + seconds + 's';
        }

        if (minutes > 0) {
            return minutes + 'm ' +
                (seconds < 10 ? '0' : '') + seconds + 's';
        }

        return seconds + 's';
    }

    function formatBytesPrecise(bytes) {
        if (!bytes) {
            return tt('0 Ko', '0 KB');
        }

        var mb = bytes / (1024 * 1024);

        // Même bascule à 1000 que formatBytes, une décimale de plus
        // à chaque palier : c'est elle qui bouge à vue d'œil.
        if (mb >= 1000) {
            return (mb / 1000).toFixed(3) + tt(' Go', ' GB');
        }

        if (mb >= 1) {
            return mb.toFixed(2) + tt(' Mo', ' MB');
        }

        return Math.round(bytes / 1024) + tt(' Ko', ' KB');
    }

    // Une chaîne « en cours » est une chaîne dont les stats ont bougé
    // à l'instant. lastSeen est réécrit à chaque tick de visionnage
    // (5 s) et à chaque message tchat, et il passe par le
    // localStorage : l'onglet dashboard, qui ne lit aucune vidéo,
    // voit donc aussi bien qu'un autre ce que l'onglet d'à côté est
    // en train de regarder.
    //
    // La fenêtre couvre le pire cas : un tick de 5 s, plus les 15 s
    // de regroupement des écritures localStorage (STATS_SAVE_DELAY_MS),
    // plus la marge d'étirement des minuteurs en arrière-plan. En
    // complément, BroadcastChannel transmet chaque tick en direct à
    // l'onglet Dashboard sans attendre le localStorage.
    var STREAMER_LIVE_WINDOW_MS = 30000;
    var liveStreamerHeartbeats = {};
    var activeLiveHeartbeatChannel = null;

    function pruneLiveHeartbeatTabs(hb, now) {
        if (!hb || !hb.tabs) return 0;
        var keys = Object.keys(hb.tabs);
        var alive = 0;
        for (var i = 0; i < keys.length; i++) {
            var tid = keys[i];
            if ((now - (hb.tabs[tid] || 0)) >= STREAMER_LIVE_WINDOW_MS) {
                delete hb.tabs[tid];
            } else {
                alive++;
            }
        }
        return alive;
    }

    function noteLiveStreamerHeartbeat(tabId, channel, at, watchTimeMs, bandwidthBytes) {
        if (!channel) return;
        var now = Date.now();
        var stamp = typeof at === 'number' && at > 0 ? at : now;
        var hb = liveStreamerHeartbeats[channel];
        if (!hb) {
            hb = { at: 0, stoppedAt: 0, watchTimeMs: 0, bandwidthBytes: 0, tabs: {} };
            liveStreamerHeartbeats[channel] = hb;
        }
        if (tabId) {
            hb.tabs[tabId] = stamp;
        }
        pruneLiveHeartbeatTabs(hb, now);
        if (stamp > (hb.at || 0)) {
            hb.at = stamp;
        }
        hb.stoppedAt = 0;
        if (typeof watchTimeMs === 'number' && watchTimeMs > (hb.watchTimeMs || 0)) {
            hb.watchTimeMs = watchTimeMs;
        }
        if (typeof bandwidthBytes === 'number' && bandwidthBytes > (hb.bandwidthBytes || 0)) {
            hb.bandwidthBytes = bandwidthBytes;
        }
    }

    function stopLiveStreamerHeartbeat(tabId, channel) {
        if (!channel) return;
        var now = Date.now();
        var hb = liveStreamerHeartbeats[channel];
        if (!hb) {
            hb = { at: 0, stoppedAt: now, watchTimeMs: 0, bandwidthBytes: 0, tabs: {} };
            liveStreamerHeartbeats[channel] = hb;
        }
        if (tabId && hb.tabs) {
            delete hb.tabs[tabId];
        }
        if (pruneLiveHeartbeatTabs(hb, now) === 0) {
            hb.stoppedAt = now;
        }
    }

    function clearLiveStreamerHeartbeats(channel, broadcast) {
        if (channel) {
            delete liveStreamerHeartbeats[channel];
        } else {
            liveStreamerHeartbeats = {};
        }
        if (broadcast && typeof configChannel !== 'undefined' && configChannel) {
            try {
                configChannel.postMessage({
                    type: 'streamerLiveClear',
                    channel: channel || null
                });
            } catch (eBcClr) {}
        }
    }

    function emitLiveStreamerTick(channel) {
        if (!channel) return;
        var s = pageStats && pageStats.streamers && pageStats.streamers[channel];
        var at = (s && s.lastSeen) || Date.now();
        var wt = s ? (s.watchTimeMs || 0) : 0;
        var bw = s ? (s.bandwidthBytes || 0) : 0;
        activeLiveHeartbeatChannel = channel;
        noteLiveStreamerHeartbeat(TAB_ID, channel, at, wt, bw);
        if (typeof configChannel !== 'undefined' && configChannel) {
            try {
                configChannel.postMessage({
                    type: 'streamerLiveTick',
                    tabId: TAB_ID,
                    channel: channel,
                    at: at,
                    watchTimeMs: wt,
                    bandwidthBytes: bw
                });
            } catch (eBcLive) {}
        }
    }

    function emitLiveStreamerStop() {
        var prev = activeLiveHeartbeatChannel;
        if (!prev) return;
        activeLiveHeartbeatChannel = null;
        stopLiveStreamerHeartbeat(TAB_ID, prev);
        if (typeof configChannel !== 'undefined' && configChannel) {
            try {
                configChannel.postMessage({
                    type: 'streamerLiveStop',
                    tabId: TAB_ID,
                    channel: prev
                });
            } catch (eBcStop) {}
        }
    }

    function getStreamerLiveWatchMs(channel, s) {
        var base = s ? (s.watchTimeMs || 0) : 0;
        var hb = liveStreamerHeartbeats[channel];
        if (hb && (Date.now() - (hb.at || 0)) < STREAMER_LIVE_WINDOW_MS && (hb.watchTimeMs || 0) > base) {
            return hb.watchTimeMs;
        }
        return base;
    }

    function getStreamerLiveBandwidthBytes(channel, s) {
        var base = s ? (s.bandwidthBytes || 0) : 0;
        var hb = liveStreamerHeartbeats[channel];
        if (hb && (Date.now() - (hb.at || 0)) < STREAMER_LIVE_WINDOW_MS && (hb.bandwidthBytes || 0) > base) {
            return hb.bandwidthBytes;
        }
        return base;
    }

    function isStreamerLive(channel) {
        var s = pageStats.streamers[channel];
        if (!s) return false;

        var now = Date.now();
        var hb = liveStreamerHeartbeats[channel];
        if (hb) {
            var aliveTabs = pruneLiveHeartbeatTabs(hb, now);
            if (aliveTabs > 0 && (now - (hb.at || 0)) < STREAMER_LIVE_WINDOW_MS) {
                return true;
            }
            if (hb.stoppedAt && hb.stoppedAt >= (s.lastSeen || 0)) {
                return false;
            }
        }

        return (now - (s.lastSeen || 0)) < STREAMER_LIVE_WINDOW_MS;
    }

    // ============================================================
    // SAUVEGARDE DES STATISTIQUES SUR LE DISQUE
    // ============================================================
    //
    // Les stats ne vivent que dans le localStorage de twitch.tv : un
    // "supprimer les données du site" et des mois d'historique
    // disparaissent. Un userscript ne peut PAS écrire sur le disque
    // en douce, donc deux modes :
    //
    // - File System Access API (Chrome/Edge) : l'utilisateur désigne
    //   un fichier UNE fois, on garde son "handle" dans IndexedDB
    //   (il n'est pas sérialisable en JSON, d'où IndexedDB et pas
    //   localStorage) et on réécrit dedans tout seul ensuite.
    //
    // - Partout ailleurs (Firefox...) : rappel dans le menu + export
    //   en un clic, qui passe par un téléchargement classique.

    var BACKUP_STATE_KEY = 'twitchProxyBackupStateV1';
    var BACKUP_DB_NAME = 'twitchProxyBackupV1';
    var BACKUP_STORE_NAME = 'handles';
    var BACKUP_HANDLE_KEY = 'statsFile';

    var AUTO_BACKUP_MIN_INTERVAL_MS = 15 * 60 * 1000;
    var AUTO_BACKUP_CHECK_MS = 5 * 60 * 1000;
    var BACKUP_REMINDER_AFTER_MS = 7 * 24 * 60 * 60 * 1000;

    // Passe à true quand une écriture silencieuse échoue faute
    // d'autorisation (le navigateur exige alors un clic).
    var backupNeedsPermission = false;

    // Copie en mémoire du handle stocké en IndexedDB (voir plus bas
    // pourquoi l'accès doit pouvoir être synchrone).
    var backupHandleCached = null;

    function supportsFileBackup() {
        return typeof window.showSaveFilePicker === 'function';
    }

    function loadBackupState() {
        try {
            var saved = localStorage.getItem(BACKUP_STATE_KEY);

            if (saved) {
                return JSON.parse(saved) || {};
            }
        } catch (e) {}

        return {};
    }

    var backupState = loadBackupState();

    function saveBackupState() {
        try {
            localStorage.setItem(BACKUP_STATE_KEY, JSON.stringify(backupState));
        } catch (e) {}
    }

    // ------------------------------------------------------------
    // IndexedDB : conservation du handle de fichier
    // ------------------------------------------------------------

    function openBackupDB() {
        return new Promise(function (resolve, reject) {
            if (!window.indexedDB) {
                reject(new Error('IndexedDB indisponible'));

                return;
            }

            var request = indexedDB.open(BACKUP_DB_NAME, 1);

            request.onupgradeneeded = function () {
                var db = request.result;

                if (!db.objectStoreNames.contains(BACKUP_STORE_NAME)) {
                    db.createObjectStore(BACKUP_STORE_NAME);
                }
            };

            request.onsuccess = function () {
                resolve(request.result);
            };

            request.onerror = function () {
                reject(request.error);
            };
        });
    }

    function withBackupStore(mode, action) {
        return openBackupDB().then(function (db) {
            return new Promise(function (resolve, reject) {
                var tx = db.transaction(BACKUP_STORE_NAME, mode);

                var request = action(tx.objectStore(BACKUP_STORE_NAME));

                request.onsuccess = function () {
                    resolve(request.result);
                };

                request.onerror = function () {
                    reject(request.error);
                };
            });
        });
    }

    function saveBackupHandle(handle) {
        backupHandleCached = handle;

        return withBackupStore('readwrite', function (store) {
            return store.put(handle, BACKUP_HANDLE_KEY);
        });
    }

    function loadBackupHandle() {
        return withBackupStore('readonly', function (store) {
            return store.get(BACKUP_HANDLE_KEY);
        }).then(function (handle) {
            backupHandleCached = handle || null;

            return backupHandleCached;
        }).catch(function () {
            return null;
        });
    }

    function clearBackupHandle() {
        backupHandleCached = null;

        return withBackupStore('readwrite', function (store) {
            return store.delete(BACKUP_HANDLE_KEY);
        }).catch(function () {});
    }

    // Charge le handle au démarrage pour que les clics suivants
    // puissent décider sans attendre.
    function primeBackupHandle() {
        if (!supportsFileBackup()) {
            return;
        }

        loadBackupHandle().then(function () {
            updateBackupUI();
        });
    }

    // ------------------------------------------------------------
    // Contenu sauvegardé
    // ------------------------------------------------------------

    function buildStatsBackupPayload() {
        return {
            app: 'twitch-hls-proxy',
            kind: 'stats',
            version: CURRENT_VERSION,
            exportedAt: Date.now(),
            stats: pageStats
        };
    }

    function markBackupDone(mode, fileName) {
        backupState.lastBackupAt = Date.now();
        backupState.lastBackupMode = mode;

        if (fileName) {
            backupState.fileName = fileName;
        }

        backupNeedsPermission = false;

        saveBackupState();

        updateBackupUI();
    }

    // Horodatage lisible pour un nom de fichier : jour-mois-année
    // (et pas le format ISO de dateKeyFor, qui sert au tri interne
    // des clés de statistiques).
    function backupStampFor(date) {
        return (
            pad2(date.getDate()) + '-' +
            pad2(date.getMonth() + 1) + '-' +
            date.getFullYear() + '_' +
            pad2(date.getHours()) + 'h' +
            pad2(date.getMinutes())
        );
    }

    // Téléchargement classique : fonctionne sur tous les navigateurs,
    // sans aucune permission, mais chaque sauvegarde crée un fichier
    // de plus dans le dossier Téléchargements.
    function downloadStatsBackup() {
        try {
            var blob = new Blob(
                [JSON.stringify(buildStatsBackupPayload(), null, 2)],
                { type: 'application/json' }
            );

            var url = URL.createObjectURL(blob);

            var link = document.createElement('a');

            var now = new Date();

            link.href = url;

            var fileName =
                'Twitch_Guard-' +
                backupStampFor(now) +
                '.json';

            link.download = fileName;

            document.body.appendChild(link);

            link.click();

            document.body.removeChild(link);

            setTimeout(function () {
                URL.revokeObjectURL(url);
            }, 1000);

            markBackupDone('download', fileName);

            // Le téléchargement est silencieux : sans retour, on a
            // l'impression qu'il ne s'est rien passé (ou pire, on ne
            // sait pas où le fichier est parti).
            showToast({
                icon: '📥',

                title: tt('Sauvegarde téléchargée', 'Backup downloaded'),

                text:
                    fileName + tt(' — dans ton dossier Téléchargements. Pour choisir où l\'enregistrer, active « Toujours demander où enregistrer les fichiers » dans les paramètres de ton navigateur.', ' — in your Downloads folder. To choose where to save it, turn on "Always ask where to save files" in your browser settings.'),

                ok: true,

                duration: 9000
            });

            return true;
        } catch (e) {
            console.warn('[TwitchProxy] Export des stats impossible:', e);

            return false;
        }
    }

    async function ensureBackupPermission(handle, allowPrompt) {
        if (typeof handle.queryPermission !== 'function') {
            return true;
        }

        var status = await handle.queryPermission({ mode: 'readwrite' });

        if (status === 'granted') {
            return true;
        }

        if (!allowPrompt || typeof handle.requestPermission !== 'function') {
            backupNeedsPermission = true;

            updateBackupUI();

            return false;
        }

        status = await handle.requestPermission({ mode: 'readwrite' });

        return status === 'granted';
    }

    // silent = true : appelé par le minuteur, sans clic de
    // l'utilisateur — on n'ose alors aucune boîte de dialogue.
    async function writeStatsBackup(silent) {
        var handle = backupHandleCached || await loadBackupHandle();

        if (!handle) {
            return false;
        }

        try {
            var allowed = await ensureBackupPermission(handle, !silent);

            if (!allowed) {
                return false;
            }

            var writable = await handle.createWritable();

            await writable.write(
                JSON.stringify(buildStatsBackupPayload(), null, 2)
            );

            await writable.close();

            markBackupDone('file', handle.name);

            return true;
        } catch (e) {
            console.warn('[TwitchProxy] Sauvegarde des stats impossible:', e);

            if (!silent) {
                alert(
                    tt('Impossible d\'écrire dans le fichier de sauvegarde.\n\nIl a peut-être été déplacé ou supprimé : choisis-en un nouveau.', 'Could not write to the backup file.\n\nIt may have been moved or deleted: pick a new one.')
                );

                await clearBackupHandle();

                updateBackupUI();
            }

            return false;
        }
    }

    // Doit être appelé depuis un vrai clic : le sélecteur de fichier
    // exige une interaction utilisateur.
    async function chooseStatsBackupFile() {
        if (!supportsFileBackup()) {
            downloadStatsBackup();

            return;
        }

        try {
            var handle = await window.showSaveFilePicker({
                suggestedName:
                    'Twitch_Guard-' +
                    backupStampFor(new Date()) +
                    '.json',

                types: [{
                    description: 'Sauvegarde Twitch Guard',
                    accept: { 'application/json': ['.json'] }
                }]
            });

            await saveBackupHandle(handle);

            await writeStatsBackup(false);

            logEvent('success', 'Fichier de sauvegarde des stats configuré');
        } catch (e) {

            // AbortError = l'utilisateur a simplement annulé.
            if (!e || e.name !== 'AbortError') {
                console.warn('[TwitchProxy] Choix du fichier impossible:', e);
            }
        }
    }

    // ------------------------------------------------------------
    // Restauration
    // ------------------------------------------------------------

    function maxNum(a, b) {
        return Math.max(a || 0, b || 0);
    }

    function mergeNumericMap(target, incoming) {
        Object.keys(incoming || {}).forEach(function (key) {
            target[key] = maxNum(target[key], incoming[key]);
        });
    }

    // Fusion "valeur la plus complète" : pour chaque compteur on
    // garde le plus grand des deux, jamais la somme. C'est le seul
    // comportement qui ne gonfle JAMAIS les stats si on restaure une
    // sauvegarde qui recouvre en partie ce qui est déjà là — le cas
    // normal quand on répare une perte de données.
    function mergeStatsFrom(incoming) {
        if (!incoming || typeof incoming !== 'object') {
            return false;
        }

        mergeNumericMap(pageStats.proxyUsage, incoming.proxyUsage);
        mergeNumericMap(pageStats.bandwidthByProxy, incoming.bandwidthByProxy);
        mergeNumericMap(pageStats.dailyWatchTime, incoming.dailyWatchTime);
        mergeNumericMap(pageStats.hourlyWatchTime, incoming.hourlyWatchTime);
        mergeNumericMap(pageStats.dailyBandwidth, incoming.dailyBandwidth);
        mergeNumericMap(pageStats.hourlyBandwidth, incoming.hourlyBandwidth);
        mergeNumericMap(pageStats.watchHeatmap, incoming.watchHeatmap);

        Object.keys(incoming.totals || {}).forEach(function (key) {
            pageStats.totals[key] = maxNum(
                pageStats.totals[key],
                incoming.totals[key]
            );
        });

        // Historique des tests : union dédupliquée sur l'horodatage.
        Object.keys(incoming.proxyHistory || {}).forEach(function (id) {
            var current = pageStats.proxyHistory[id] || [];

            var seen = {};

            current.forEach(function (entry) {
                seen[entry.t] = true;
            });

            (incoming.proxyHistory[id] || []).forEach(function (entry) {
                if (!seen[entry.t]) {
                    seen[entry.t] = true;

                    current.push(entry);
                }
            });

            current.sort(function (a, b) {
                return a.t - b.t;
            });

            var cutoff = Date.now() - STATS_HISTORY_MS;

            pageStats.proxyHistory[id] = current.filter(function (entry) {
                return entry.t >= cutoff;
            });
        });

        Object.keys(incoming.streamers || {}).forEach(function (channel) {
            var source = incoming.streamers[channel];

            if (!source) {
                return;
            }

            var target = getStreamerStats(channel);

            target.watchTimeMs = maxNum(target.watchTimeMs, source.watchTimeMs);
            target.chatMessages = maxNum(target.chatMessages, source.chatMessages);
            target.bandwidthBytes = maxNum(target.bandwidthBytes, source.bandwidthBytes);
            target.adsBlocked = maxNum(target.adsBlocked, source.adsBlocked);
            target.adsBlockedMs = maxNum(target.adsBlockedMs, source.adsBlockedMs);
            target.adPubs = maxNum(target.adPubs, source.adPubs);
            target.adblockWatchMs = maxNum(target.adblockWatchMs, source.adblockWatchMs);
            target.adShareAdMs = maxNum(target.adShareAdMs, source.adShareAdMs);
            target.adShareWatchMs = maxNum(target.adShareWatchMs, source.adShareWatchMs);

            mergeNumericMap(target.proxyUsage, source.proxyUsage);

            target.firstSeen = Math.min(
                target.firstSeen || source.firstSeen || Date.now(),
                source.firstSeen || target.firstSeen || Date.now()
            );

            target.lastSeen = maxNum(target.lastSeen, source.lastSeen);

            // Messages : union sur (horodatage + texte), le même
            // message envoyé deux fois à deux moments différents
            // reste donc bien compté deux fois.
            var messages = Array.isArray(target.messages) ? target.messages : [];

            var seenMessages = {};

            messages.forEach(function (message) {
                seenMessages[message.t + '|' + message.text] = true;
            });

            (source.messages || []).forEach(function (message) {
                var key = message.t + '|' + message.text;

                if (!seenMessages[key]) {
                    seenMessages[key] = true;

                    messages.push(message);
                }
            });

            messages.sort(function (a, b) {
                return a.t - b.t;
            });

            if (messages.length > CHAT_HISTORY_MAX_PER_STREAMER) {
                messages = messages.slice(
                    messages.length - CHAT_HISTORY_MAX_PER_STREAMER
                );
            }

            target.messages = messages;
        });

        // Logs : union, les plus récents d'abord.
        var logSeen = {};

        pageStats.logs.forEach(function (entry) {
            logSeen[entry.t + '|' + entry.msg] = true;
        });

        (incoming.logs || []).forEach(function (entry) {
            var key = entry.t + '|' + entry.msg;

            if (!logSeen[key]) {
                logSeen[key] = true;

                pageStats.logs.push(entry);
            }
        });

        pageStats.logs.sort(function (a, b) {
            return b.t - a.t;
        });

        if (pageStats.logs.length > STATS_MAX_LOGS) {
            pageStats.logs.length = STATS_MAX_LOGS;
        }

        // Sessions : union dédupliquée sur l'horodatage de début.
        var sessionSeen = {};

        pageStats.sessions.forEach(function (session) {
            sessionSeen[session.start] = true;
        });

        (incoming.sessions || []).forEach(function (session) {
            if (session && !sessionSeen[session.start]) {
                sessionSeen[session.start] = true;

                pageStats.sessions.push(session);
            }
        });

        pageStats.sessions.sort(function (a, b) {
            return a.start - b.start;
        });

        if (pageStats.sessions.length > SESSIONS_MAX) {
            pageStats.sessions = pageStats.sessions.slice(
                pageStats.sessions.length - SESSIONS_MAX
            );
        }

        // Bascules en direct : union dédupliquée sur (horodatage +
        // chaîne). Surtout pas une concaténation — restaurer une
        // sauvegarde qui recouvre en partie l'existant doublerait le
        // compteur, alors que tout le reste de cette fonction est
        // construit pour ne jamais gonfler les stats.
        var directSeen = {};

        pageStats.directPlaybacks.forEach(function (entry) {
            directSeen[entry.t + '|' + entry.channel] = true;
        });

        (incoming.directPlaybacks || []).forEach(function (entry) {
            if (!entry) {
                return;
            }

            var key = entry.t + '|' + entry.channel;

            if (!directSeen[key]) {
                directSeen[key] = true;

                pageStats.directPlaybacks.push(entry);
            }
        });

        pageStats.directPlaybacks.sort(function (a, b) {
            return a.t - b.t;
        });

        if (pageStats.directPlaybacks.length > DIRECT_PLAYBACKS_MAX) {
            pageStats.directPlaybacks = pageStats.directPlaybacks.slice(
                pageStats.directPlaybacks.length - DIRECT_PLAYBACKS_MAX
            );
        }

        // Pubs bloquées : union sur (horodatage + chaîne).
        var adSeen = {};

        pageStats.adBlocks.forEach(function (entry) {
            adSeen[entry.t + '|' + entry.channel] = true;
        });

        (incoming.adBlocks || []).forEach(function (entry) {
            if (entry && !adSeen[entry.t + '|' + entry.channel]) {
                adSeen[entry.t + '|' + entry.channel] = true;

                pageStats.adBlocks.push(entry);
            }
        });

        pageStats.adBlocks.sort(function (a, b) {
            return a.t - b.t;
        });

        if (pageStats.adBlocks.length > AD_BLOCKS_MAX) {
            pageStats.adBlocks = pageStats.adBlocks.slice(
                pageStats.adBlocks.length - AD_BLOCKS_MAX
            );
        }

        // Latences réelles : même principe, union sur l'horodatage.
        Object.keys(incoming.proxyLiveLatency || {}).forEach(function (id) {
            var current = pageStats.proxyLiveLatency[id] || [];

            var seen = {};

            current.forEach(function (entry) {
                seen[entry.t] = true;
            });

            (incoming.proxyLiveLatency[id] || []).forEach(function (entry) {
                if (entry && !seen[entry.t]) {
                    seen[entry.t] = true;

                    current.push(entry);
                }
            });

            current.sort(function (a, b) {
                return a.t - b.t;
            });

            var liveCutoff = Date.now() - STATS_HISTORY_MS;

            pageStats.proxyLiveLatency[id] = current.filter(function (entry) {
                return entry.t >= liveCutoff;
            });
        });

        if (!pageStats.bandwidthSource && incoming.bandwidthSource) {
            pageStats.bandwidthSource = incoming.bandwidthSource;
        }

        return true;
    }

    function importStatsBackupFromFile(file) {
        var reader = new FileReader();

        reader.onload = function () {
            try {
                var parsed = JSON.parse(reader.result);

                var incoming =
                    parsed && parsed.stats
                        ? parsed.stats
                        : parsed;

                if (!incoming || typeof incoming !== 'object' || !incoming.totals) {
                    alert(tt('Ce fichier ne ressemble pas à une sauvegarde de statistiques.', 'This file does not look like a stats backup.'));

                    return;
                }

                mergeStatsFrom(purgePrerollAds(migrateAdPubs(incoming)));

                clearLiveStreamerHeartbeats(null, true);

                // Une restauration remplace : le nouvel epoch dit aux
                // autres onglets de jeter leur delta, qui porterait
                // sinon sur des chiffres d'avant l'import.
                pageStats.epoch = (pageStats.epoch || 0) + 1;

                saveStatsNow({ authoritative: true });

                logEvent('success', 'Statistiques restaurées depuis une sauvegarde');

                renderStatsDashboard();

                alert(tt('Statistiques restaurées.', 'Stats restored.'));
            } catch (e) {
                console.warn('[TwitchProxy] Restauration impossible:', e);

                alert(tt('Fichier illisible : impossible de restaurer cette sauvegarde.', 'Unreadable file: this backup cannot be restored.'));
            }
        };

        reader.onerror = function () {
            alert(tt('Erreur de lecture du fichier.', 'Error while reading the file.'));
        };

        reader.readAsText(file);
    }

    // ------------------------------------------------------------
    // Automatisation + rappel
    // ------------------------------------------------------------

    function backupIsOverdue() {
        if (!pageConfig.autoBackupStats || pageConfig.statsEnabled === false) {
            return false;
        }

        if (backupNeedsPermission) {
            return true;
        }

        if (!backupState.lastBackupAt) {
            return true;
        }

        return (Date.now() - backupState.lastBackupAt) > BACKUP_REMINDER_AFTER_MS;
    }

    function startAutoBackup() {
        primeBackupHandle();

        if (!supportsFileBackup()) {
            return;
        }

        setInterval(function () {
            if (!pageConfig.autoBackupStats) {
                return;
            }

            // lastBackupAt est dans le localStorage, donc partagé :
            // si un autre onglet vient de sauvegarder, celui-ci ne
            // réécrit pas le fichier pour rien.
            backupState = loadBackupState();

            if (
                backupState.lastBackupAt &&
                (Date.now() - backupState.lastBackupAt) < AUTO_BACKUP_MIN_INTERVAL_MS
            ) {
                return;
            }

            writeStatsBackup(true);
        }, AUTO_BACKUP_CHECK_MS);
    }

    function formatBackupDate(timestamp) {
        if (!timestamp) {
            return tt('jamais', 'never');
        }

        try {
            return new Date(timestamp).toLocaleString(uiLocale(),
                {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit'
                }
            );
        } catch (e) {
            return '—';
        }
    }

    // Bannière de rappel dans le menu + rafraîchissement de l'onglet
    // Sauvegarde s'il est ouvert.
    function updateBackupUI() {
        if (dashboard) {
            var banner = dashboard.querySelector('.tp9-backup-banner');

            if (banner) {
                var overdue = backupIsOverdue();

                // Un encart à la fois : à deux, ils mangeaient presque
                // toute la hauteur de la liste des proxys.
                banner.style.display = overdue && !availableUpdate ? 'flex' : 'none';

                if (overdue) {
                    banner.querySelector('.tp9-backup-text-sub').textContent =
                        backupNeedsPermission
                            ? tt('Le navigateur demande de réautoriser l\'accès au fichier.', 'The browser asks to allow file access again.')
                            : tt('Dernière sauvegarde : ', 'Last backup: ') +
                                formatBackupDate(backupState.lastBackupAt);
                }
            }
        }

        if (statsDashboard && statsDashboardVisible && statsActiveTab === 'sauvegarde') {
            renderStatsTabInto(statsDashboard.querySelector('.tp9s-content'));
        }
    }

    // ============================================================
    // GARDER LA QUALITÉ QUAND L'ONGLET EST EN ARRIÈRE-PLAN
    // ============================================================

    var realDocumentHiddenGetter = null;

    function isRealDocumentHidden() {
        try {
            return realDocumentHiddenGetter
                ? !!realDocumentHiddenGetter.call(document)
                : !!document.hidden;
        } catch (e) {
            return false;
        }
    }

    (function setupBackgroundQualitySpoof() {
        try {
            var hiddenDescriptor =
                Object.getOwnPropertyDescriptor(Document.prototype, 'hidden');

            if (hiddenDescriptor && hiddenDescriptor.get) {
                realDocumentHiddenGetter = hiddenDescriptor.get;
            }

            var visibilityStateDescriptor =
                Object.getOwnPropertyDescriptor(Document.prototype, 'visibilityState');

            if (
                !hiddenDescriptor ||
                !hiddenDescriptor.get ||
                !visibilityStateDescriptor ||
                !visibilityStateDescriptor.get
            ) {
                return;
            }

            // Comme Vaft : Twitch ne doit JAMAIS apprendre que
            // l'onglet est caché, sous aucun nom. Il lit aussi les
            // variantes préfixées (webkitHidden…), et s'il s'en
            // aperçoit il ne relance pas son lecteur après une pub
            // tant qu'on n'est pas revenu sur l'onglet.
            //
            // Forcé dès que le bloqueur VAFT pilote le lecteur (Adblock,
            // proxys pendant les pubs, ou repli 403) : c'est ce qui laisse
            // la relance de fin de pub se faire en arrière-plan.
            var spoofVisibility = function () {
                return !!pageConfig.keepQualityInBackground || vaftPlaybackOn();
            };

            var fakeValues = {
                hidden: false,
                webkitHidden: false,
                mozHidden: false,
                visibilityState: 'visible',
                webkitVisibilityState: 'visible'
            };

            Object.keys(fakeValues).forEach(function (name) {
                var real = Object.getOwnPropertyDescriptor(
                    Document.prototype,
                    name
                );

                if (!real || !real.get) {
                    return;
                }

                Object.defineProperty(document, name, {
                    configurable: true,
                    get: function () {
                        return spoofVisibility()
                            ? fakeValues[name]
                            : real.get.call(document);
                    }
                });
            });

            // Chrome met en pause une vidéo muette laissée en
            // arrière-plan : au retour sur l'onglet, on la relance si
            // elle tournait avant (même garde-fou que Vaft).
            var wasVideoPlaying = true;

            // Enregistré au tout début (document-start) : bloque les
            // écouteurs posés plus tard par Twitch, sous les trois
            // noms que l'événement a portés selon les navigateurs.
            ['visibilitychange', 'webkitvisibilitychange', 'mozvisibilitychange']
                .forEach(function (type) {
                    document.addEventListener(
                        type,
                        function (event) {
                            if (!spoofVisibility()) {
                                return;
                            }

                            try {
                                var video = findPlaybackVideo();

                                if (video) {
                                    if (typeof isAutoplayProtectedPause === 'function' && isAutoplayProtectedPause(video)) {
                                        wasVideoPlaying = false;
                                    } else if (hiddenDescriptor.get.call(document)) {
                                        wasVideoPlaying = !video.paused && !video.ended;
                                    } else if (
                                        wasVideoPlaying &&
                                        !video.ended &&
                                        video.paused &&
                                        video.muted
                                    ) {
                                        var resumed = video.play();

                                        if (resumed && resumed.catch) {
                                            resumed.catch(function () {});
                                        }
                                    }
                                }
                            } catch (e) {}

                            event.stopImmediatePropagation();
                        },
                        true
                    );
                });
        } catch (e) {
            console.warn('[TwitchProxy] Spoof visibilité impossible:', e);
        }
    })();

    // ============================================================
    // BROADCAST CONFIG VERS LES WORKERS
    // ============================================================

    var configChannel = null;

    try {
        configChannel =
            new BroadcastChannel(
                'twitch-proxy-config-v1'
            );
    } catch (e) {
        console.warn('[TwitchProxy] BroadcastChannel indisponible');
    }

    function broadcastConfig() {
        if (!configChannel) {
            return;
        }

        try {
            configChannel.postMessage({
                type: 'config',
                config: pageConfig
            });
        } catch (e) {}
    }

    // Info sur le proxy réellement utilisé pour la lecture en
    // cours, remontée par le Worker via le même BroadcastChannel.
    var activeProxyInfo = null;

    // Dernière fois qu'on a noté « chaîne hors ligne », par chaîne.
    var channelOfflineLogged = {};

    // Chaînes qui refusent les proxys externes en HTTP 403 (flux protégé) :
    // mémorisées par chaîne pour afficher l'état de bascule VAFT dans le menu
    // et revenir automatiquement à l'affichage normal dès qu'on change de chaîne.
    var spChannelProxy403 = {};

    function isChannelProxy403(channel) {
        if (!channel) return false;
        var key = String(channel).toLowerCase();
        if (spChannelProxy403[key]) {
            return true;
        }
        if (activeProxyInfo && activeProxyInfo.channel === key && activeProxyInfo.proxy403) {
            return true;
        }
        // Si tous les proxys activés testés sur cette chaîne ont reçu 403
        var enabledTestedOnChannel = (pageConfig && Array.isArray(pageConfig.proxies))
            ? pageConfig.proxies.filter(function (p) {
                return p.enabled && p.lastTest && p.lastTest.channel === key;
            })
            : [];
        if (
            enabledTestedOnChannel.length > 0 &&
            enabledTestedOnChannel.every(function (p) { return p.lastTest.status === 403; })
        ) {
            spChannelProxy403[key] = Date.now();
            return true;
        }
        return false;
    }

    if (configChannel) {
        configChannel.addEventListener(
            'message',
            function (event) {
                try {
                    if (event.data && event.data.type === 'activeProxy') {

                        // BroadcastChannel est partagé par TOUS les
                        // onglets twitch.tv, pas seulement celui qui
                        // a lancé le Worker (aperçus vidéo sur
                        // l'accueil, un autre stream ouvert dans un
                        // autre onglet, l'onglet dashboard, ...).
                        // Sans ce filtre AVANT d'écraser
                        // activeProxyInfo, l'affichage "proxy actif"
                        // de CET onglet disparaissait sporadiquement
                        // en cours de stream dès qu'un autre onglet
                        // twitch.tv déclenchait son propre fetch HLS
                        // (l'ancienne info valide était alors
                        // remplacée par celle d'un channel différent,
                        // qui ne matchait plus et masquait l'affichage
                        // jusqu'au prochain fetch de CET onglet).
                        // Le test sur la chaîne ne suffit pas : à deux
                        // onglets sur la MÊME chaîne, chacun prenait la
                        // course de l'autre pour la sienne (carte "Lecture
                        // actuelle" affichant le relais et la latence du
                        // voisin, toast "Lecture directe" dans un onglet qui
                        // passait pourtant par un relais). On le garde quand
                        // même : il écarte les aperçus automatiques.
                        if (event.data.tabId !== TAB_ID) {
                            return;
                        }

                        var isThisTabChannel =
                            event.data.channel &&
                            event.data.channel === getTestChannel();

                        if (!isThisTabChannel) {
                            return;
                        }

                        activeProxyInfo = event.data;
                        if (activeProxyInfo.proxy403 && activeProxyInfo.channel) {
                            spChannelProxy403[String(activeProxyInfo.channel).toLowerCase()] = Date.now();
                        }
                        if (activeProxyInfo.sansProxy) {
                            if (activeProxyInfo.channel && typeof spWarmAutoplayForChannel === 'function') {
                                spWarmAutoplayForChannel(activeProxyInfo.channel);
                            }
                            logEvent(
                                'info',
                                'Lecture Twitch sans proxy (' + activeProxyInfo.channel + ')' +
                                (activeProxyInfo.usher ? ' · demande n°' + activeProxyInfo.usher : '') +
                                ' · bloqueur de pub actif',
                                true
                            );
                            updateActiveProxyDisplay();
                            renderDashboard();
                            return;
                        }

                        if (activeProxyInfo.proxyId && !activeProxyInfo.direct) {
                            if (activeProxyInfo.channel) {
                                delete spChannelProxy403[String(activeProxyInfo.channel).toLowerCase()];
                            }
                            recordProxyUsage(activeProxyInfo.proxyId, activeProxyInfo.channel);

                            recordLiveLatency(activeProxyInfo.proxyId, activeProxyInfo.latency);

                            logEvent(
                                'success',
                                'Proxy actif : ' +
                                activeProxyInfo.proxyName +
                                ' (' + activeProxyInfo.channel + ')' +
                                (activeProxyInfo.country
                                    ? ' · jeton ' + activeProxyInfo.country
                                    : '') +
                                (activeProxyInfo.usher
                                    ? ' · demande n°' + activeProxyInfo.usher
                                    : '') +
                                (activeProxyInfo.playerType && activeProxyInfo.playerType !== 'site'
                                    ? ' · venant du lecteur « ' + activeProxyInfo.playerType + ' » (pas le lecteur normal)'
                                    : '')
                            );

                            notifyProxyRecovered(activeProxyInfo.proxyName);
                        } else if (activeProxyInfo.direct) {
                            recordDirectPlayback(activeProxyInfo.channel, activeProxyInfo.tried);

                            logEvent(
                                'warn',
                                'Aucun proxy disponible, lecture directe Twitch (' +
                                activeProxyInfo.channel + ')'
                            );

                            showDirectPlaybackToast(activeProxyInfo.channel);
                        }

                        renderDashboard();
                    }

                    // Octets réellement téléchargés, mesurés dans
                    // le Worker HLS. Filtré sur TAB_ID : les autres
                    // onglets twitch.tv reçoivent le même message et
                    // ne doivent surtout pas le compter aussi.
                    // Le DÉBIT, lui, se nourrit des messages de TOUS
                    // les onglets (pas de filtre TAB_ID) : c'est la
                    // seule façon pour l'onglet dashboard, qui ne lit
                    // aucune vidéo, de connaître la bande passante en
                    // cours. Les OCTETS, eux, restent filtrés plus
                    // bas — les compter deux fois fausserait tout.
                    if (event.data && event.data.type === 'bandwidth') {
                        recordThroughputSample(event.data.tabId, event.data.bytes);

                        refreshLiveThroughput();
                    }

                    if (event.data && event.data.type === 'vodThroughput') {
                        recordThroughputSample(
                            event.data.tabId,
                            event.data.bytes,
                            event.data.minElapsedMs
                        );

                        refreshLiveThroughput();
                    }

                    if (event.data && event.data.type === 'vodThroughputStop') {
                        clearThroughputForTab(event.data.tabId);

                        refreshLiveThroughput();
                    }

                    if (event.data && event.data.type === 'streamerLiveTick') {
                        noteLiveStreamerHeartbeat(
                            event.data.tabId,
                            event.data.channel,
                            event.data.at,
                            event.data.watchTimeMs,
                            event.data.bandwidthBytes
                        );

                        refreshLiveStreamerRows();
                    }

                    if (event.data && event.data.type === 'streamerLiveStop') {
                        stopLiveStreamerHeartbeat(event.data.tabId, event.data.channel);

                        refreshLiveStreamerRows();
                    }

                    if (event.data && event.data.type === 'streamerLiveClear') {
                        clearLiveStreamerHeartbeats(event.data.channel, false);

                        refreshLiveStreamerRows();
                    }

                    if (event.data && event.data.type === 'vodAudioState' && event.data.tabId === TAB_ID) {
                        if (typeof vodAudioUpdateState === 'function') {
                            vodAudioUpdateState(event.data.source || 'native', event.data);
                        }
                    }

                    if (event.data && event.data.type === 'bandwidth' && event.data.tabId === TAB_ID) {
                        lastNetworkBytesAt = Date.now();

                        // Le débit s'affiche dans la carte de lecture
                        // du menu : sans ce rafraîchissement, il
                        // resterait figé sur la valeur du dernier
                        // rendu (le menu ne se redessine qu'aux
                        // changements de proxy).
                        if (dashboardVisible) {
                            updateActiveProxyDisplay();
                        }

                        // Sert à retrouver la chaîne lue par le
                        // mini-player, qui n'est plus dans l'URL.
                        playerChannel = event.data.channel;
                        playerChannelAt = Date.now();

                        // Le Worker mesure les octets de TOUT ce que
                        // la page lit, aperçu automatique de
                        // l'accueil compris : on ne crédite que si
                        // c'est bien la lecture en cours (voir
                        // getActivePlayback).
                        if (event.data.channel === getWatchedChannel()) {
                            recordBandwidthBytes(event.data.channel, event.data.bytes, 'network');
                        }
                    }

                    // Segments gardes par le Worker pour le
                    // retour arriere. Filtre sur TAB_ID : les
                    // autres onglets recoivent le message et ne
                    // doivent surtout pas melanger leurs
                    // segments aux notres.
                    if (event.data && event.data.type === 'dvrSegment' && event.data.tabId === TAB_ID) {
                        recordDvrSegment(event.data);
                    }

                    // Expiration décidée par le Worker. Elle ne
                    // vient plus seulement de la capture : fermer
                    // le lecteur ou changer la profondeur en
                    // déclenche une aussi, et les ignorer laissait
                    // la page avec des URL de Blob révoquées.
                    if (event.data && event.data.type === 'dvrDrop' && event.data.tabId === TAB_ID) {
                        dropDvrSegments(event.data);
                    }

                    if (
                        event.data &&
                        event.data.type === 'dvrUnsupported' &&
                        event.data.tabId === TAB_ID
                    ) {
                        dvrUnsupportedChannel = event.data.channel;

                        dvrResetSegments();
                    }

                    // Le Worker vient d'effacer un repère de pub : on
                    // surveille le lecteur de Twitch jusqu'après la fin
                    // de la coupure.
                    if (event.data && event.data.type === 'adCleaned' && event.data.tabId === TAB_ID) {
                        adCleanWatchStart(event.data.channel, event.data.detail);
                    }

                    if (event.data && event.data.type === 'adBreakEnd' && event.data.tabId === TAB_ID) {
                        lastAdBreakEndAt = Date.now();
                        adCleanWatchEnd(event.data.channel, event.data.seconds);
                    }

                    // Chaîne hors ligne : les proxys ne pouvaient rien servir.
                    if (
                        event.data &&
                        event.data.type === 'channelOffline' &&
                        event.data.tabId === TAB_ID
                    ) {
                        var offlineKey = event.data.channel;
                        if (
                            !channelOfflineLogged[offlineKey] ||
                            (Date.now() - channelOfflineLogged[offlineKey]) > 10 * 60 * 1000
                        ) {
                            channelOfflineLogged[offlineKey] = Date.now();
                            logEvent(
                                'info',
                                offlineKey + ' est hors ligne : rien à lire, les proxys n\'y sont pour rien'
                            );
                        }
                    }

                    // Pub repérée dans le flux par le Worker.
                    if (event.data && event.data.type === 'adDetected' && event.data.tabId === TAB_ID) {
                        lastStreamAdAt = Date.now();

                        logEvent('warn', event.data.msg || 'Pub détectée');

                        // Plus de changement de proxy (adRescue) : tous
                        // les proxys reçoivent le même repère de Twitch.
                        // Le Worker l'efface du flux à la place, voir
                        // __tp_cleanAds.
                    }

                    // Sans le filtre, chaque onglet twitch.tv ouvert
                    // enregistrait et réécrivait le même événement.
                    if (
                        event.data &&
                        event.data.tabId === TAB_ID &&
                        typeof event.data.type === 'string' &&
                        event.data.type.indexOf('sp') === 0
                    ) {
                        spHandleMessage(event.data);
                    }
                    if (event.data && event.data.type === 'log' && event.data.tabId === TAB_ID) {
                        logEvent(
                            event.data.level || 'info',
                            event.data.msg || '',
                            !!event.data.detail
                        );
                    }
                } catch (e) {}
            }
        );
    }

