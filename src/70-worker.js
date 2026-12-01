    // ============================================================
    // CODE INJECTÉ DANS LE WORKER
    // ============================================================

    function makePatch() {
        var workerConfig = JSON.stringify(pageConfig);

        var lines = [];

        lines.push('(function(){');

        lines.push('console.log("[TwitchProxy] Worker patch actif");');

        lines.push('var __tp_originalFetch = self.fetch;');

        // --------------------------------------------------------
        // Configuration initiale
        // --------------------------------------------------------

        lines.push('var __tp_config = ' + workerConfig + ';');

        lines.push('var __tp_adCleanOff = ' + JSON.stringify(loadAdCleanOff()) + ';');

        lines.push('var __tp_channelAll403 = {};');

        lines.push('var __tp_tabId = ' + JSON.stringify(TAB_ID) + ';');

        // --------------------------------------------------------
        // Réception des changements depuis le dashboard
        // --------------------------------------------------------

        lines.push(`
            try {
                var __tp_bc =
                    new BroadcastChannel(
                        'twitch-proxy-config-v1'
                    );
                __tp_bc.onmessage =
                    function(event) {
                        try {
                            if (
                                event.data &&
                                event.data.type === 'config'
                            ) {
                                var __tp_prevVsp = (typeof __vsp_on === 'function') ? __vsp_on() : false;
                                __tp_config =
                                    event.data.config;
                                __tp_channelAll403 = {};
                                var __tp_nextVsp = (typeof __vsp_on === 'function') ? __vsp_on() : false;
                                if (
                                    __tp_prevVsp !== __tp_nextVsp &&
                                    typeof __sp_streams === 'object' &&
                                    __sp_streams
                                ) {
                                    Object.keys(__sp_streams).forEach(function(ch){
                                        var st = __sp_streams[ch];
                                        if (st && typeof __sp_forget === 'function') {
                                            __sp_forget(st);
                                        }
                                        delete __sp_streams[ch];
                                    });
                                }
                                if (
                                    typeof __sp_streams === 'object' &&
                                    __sp_streams &&
                                    __tp_config &&
                                    (__tp_config.proxiesEnabled === false || !__tp_config.proxyAdsOnly)
                                ) {
                                    Object.keys(__sp_streams).forEach(function(ch){
                                        var st = __sp_streams[ch];
                                        if (st) {
                                            st.proxyCache = {};
                                            st.proxyPending = {};
                                            if (st.backupType === 'proxy') {
                                                st.backupType = null;
                                                st.backupName = null;
                                            }
                                        }
                                    });
                                }
                                console.log(
                                    '[TwitchProxy] Configuration mise à jour'
                                );
                                if (typeof __vsp_on === 'function' && !__vsp_on() && typeof __vsp_stopAll === 'function') {
                                    __vsp_stopAll();
                                }
                                if (typeof __vod_audioPublishState === 'function' && typeof __vod_audio === 'object' && __vod_audio && __vod_audio.lastSegments && __vod_audio.lastSegments.length) {
                                    __vod_audioPublishState();
                                }
                                __tp_dvrSyncConfig();
                            }

                            if (
                                event.data &&
                                event.data.type === 'spGqlResult' &&
                                event.data.tabId === __tp_tabId &&
                                __sp_gqlWait[event.data.id]
                            ) {
                                var __sp_done = __sp_gqlWait[event.data.id];
                                delete __sp_gqlWait[event.data.id];
                                __sp_done(event.data);
                            }
                            if (
                                event.data &&
                                event.data.type === 'spReloaded' &&
                                event.data.tabId === __tp_tabId
                            ) {
                                __sp_reloaded = true;
                            }
                            // La page a vu le lecteur de Twitch se
                            // bloquer après un nettoyage de pub.
                            if (
                                event.data &&
                                event.data.type === 'adCleanOff'
                            ) {
                                __tp_adCleanOff =
                                    event.data.map || {};
                            }

                            // Le lecteur de retour arrière demande
                            // qu'on suspende l'expiration des
                            // segments tant qu'il est ouvert :
                            // révoquer un blob en cours de lecture
                            // couperait la vidéo.
                            if (
                                event.data &&
                                event.data.type === 'dvrControl' &&
                                event.data.tabId === __tp_tabId
                            ) {
                                __tp_dvrHold =
                                    !!event.data.hold;

                                // Capture coupée : la chaîne a un
                                // VOD, la mémoire ne servirait qu'à
                                // manger de la RAM pour un passé
                                // qu'on a déjà.
                                if (
                                    typeof event.data.capture ===
                                    'boolean'
                                ) {
                                    var __tp_wasOff = __tp_dvrCaptureOff;
                                    __tp_dvrCaptureOff =
                                        !event.data.capture;
                                    // La page le redit toutes les 5 s :
                                    // on ne parle et ne vide qu'au
                                    // changement.
                                    if (__tp_wasOff !== __tp_dvrCaptureOff) {
                                        console.log(
                                            "[TwitchProxy][DVR] Capture " +
                                            (__tp_dvrCaptureOff ? "coupée (la chaîne a un VOD, ou vérification en cours)" : "active")
                                        );
                                    }
                                    if (__tp_dvrCaptureOff) {
                                        if (!__tp_wasOff) {
                                            __tp_dvrClear();
                                        }
                                        return;
                                    }
                                }

                                // Vidage demandé par la page : on
                                // révoque tout, c'est le seul
                                // endroit d'où ces Blob peuvent
                                // réellement être rendus à la RAM.
                                if (event.data.clear) {
                                    __tp_dvrClear();
                                } else if (!__tp_dvrHold) {
                                    __tp_dvrTrim();
                                }
                            }
                        } catch(e) {}
                    };

                __tp_bc.postMessage({
                    type: 'log',
                    tabId: __tp_tabId,
                    level: 'info',
                    msg: 'Worker HLS patché',
                    detail: true
                });
            } catch(e) {}

        `);

        // --------------------------------------------------------
        // Extraction channel
        // --------------------------------------------------------

        lines.push(`
            function __tp_getChannel(url){
                try {
                    var u = new URL(url);
                    var parts =
                        u.pathname
                            .split("/")
                            .filter(Boolean);
                    var i =
                        parts.indexOf("hls");
                    if (
                        i >= 0 &&
                        parts[i + 1]
                    ) {
                        var ch =
                            parts[i + 1];
                        ch =
                            ch.replace(
                                /\\.m3u8$/i,
                                ""
                            );
                        ch =
                            ch.trim()
                                .toLowerCase();

                        if (ch) {
                            return ch;
                        }
                    }

                    var q =
                        u.searchParams.get(
                            "channel"
                        );

                    if (q) {
                        q =
                            q.replace(
                                /\\.m3u8$/i,
                                ""
                            );
                        q =
                            q.trim()
                                .toLowerCase();

                        if (q) {
                            return q;
                        }
                    }
                } catch(e) {
                    console.warn(
                        "[TwitchProxy] Erreur extraction channel:",
                        e
                    );
                }

                return null;
            }
        `);

        // --------------------------------------------------------
        // Construction URL proxy
        // --------------------------------------------------------

        lines.push(`
            function __tp_buildURL(proxy, channel){
                return proxy.url.replace(
                    "{channel}",
                    encodeURIComponent(channel)
                );
            }
        `);

        // --------------------------------------------------------
        // Validation HLS
        // --------------------------------------------------------

        lines.push(`
            function __tp_validateResponse(response){
                if (
                    !response ||
                    !response.ok
                ) {

                    // La raison du refus est gardée sur la réponse :
                    // « HLS invalide » tout court ne disait pas si le
                    // proxy avait répondu 403, 404, 429 ou 500.
                    if (response) {
                        response.__tp_reason = "HTTP " + response.status;
                    }

                    return Promise.resolve(false);
                }

                try {
                    return response
                        .clone()
                        .text()
                        .then(function(text){
                            var isHls = (
                                text.indexOf(
                                    "#EXTM3U"
                                ) >= 0
                                ||
                                text.indexOf(
                                    "#EXT-X-"
                                ) >= 0
                            );

                            if (!isHls) {
                                response.__tp_reason =
                                    "réponse qui n'est pas un flux (" +
                                    text.replace(/\\s+/g, " ").slice(0, 60) + ")";
                            }

                            // Le manifeste de Twitch dit de quel pays
                            // le jeton a été demandé : c'est ce pays qui
                            // décide s'il y aura des pubs ou non.
                            var country =
                                text.match(/USER-COUNTRY="([^"]*)"/);
                            response.__tp_country =
                                country ? country[1] : null;

                            // Les listes de segments que CE manifeste
                            // annonce : une pub vue dans une autre liste
                            // voudrait dire que le lecteur ne lit pas le
                            // flux du proxy.
                            var media = [];

                            text.split("\\n").forEach(function(row){
                                row = row.trim();

                                if (row && row.charAt(0) !== "#") {
                                    media.push(__tp_mediaKey(row));
                                }
                            });
                            response.__tp_media = media;
                            response.__tp_mediaInfo = __tp_parseMediaInfo(text);
                            return isHls;
                        })
                        .catch(function(){
                            return false;
                        });
                } catch(e) {
                    return Promise.resolve(false);
                }
            }
        `);

        // --------------------------------------------------------
        // Fetch avec timeout
        // --------------------------------------------------------

        lines.push(`
            function __tp_fetchProxy(
                proxyURL,
                init,
                timeout,
                controller
            ){
                return new Promise(
                    function(resolve, reject){
                        var finished = false;
                        var timer =
                            setTimeout(
                                function(){
                                    if (!finished) {
                                        finished = true;

                                        try {
                                            controller.abort();
                                        } catch(e) {}

                                        reject(
                                            new Error(
                                                "Proxy timeout"
                                            )
                                        );
                                    }
                                },
                                timeout
                            );

                        // Les relais sont des TIERS : on ne leur
                        // transmet ni les en-têtes, ni les cookies, ni
                        // le referrer de la requête usher de Twitch.
                        // Et on n'écrase plus son éventuel signal
                        // d'annulation : on y ajoute le nôtre.
                        var fetchInit = {
                            credentials: "omit",
                            referrerPolicy: "no-referrer",
                            cache: "no-store",
                            signal: controller.signal
                        };

                        if (init && init.signal) {
                            try {
                                if (AbortSignal.any) {
                                    fetchInit.signal =
                                        AbortSignal.any([
                                            init.signal,
                                            controller.signal
                                        ]);
                                }
                            } catch(e) {}
                        }

                        __tp_originalFetch.call(
                            self,
                            proxyURL,
                            fetchInit
                        )
                        .then(function(response){
                            if (finished) {
                                return;
                            }

                            finished = true;
                            clearTimeout(timer);
                            resolve(response);
                        })
                        .catch(function(error){
                            if (finished) {
                                return;
                            }

                            finished = true;
                            clearTimeout(timer);
                            reject(error);
                        });
                    }
                );
            }
        `);

        // --------------------------------------------------------
        // Mesure de la bande passante réelle
        // --------------------------------------------------------
        //
        // Les segments vidéo (.ts / .m4s / ...) passent par ce même
        // fetch que celui qu'on patche pour usher : on relève leur
        // taille réelle au passage, ce qui remplace l'ancienne
        // estimation "bitrate d'après la résolution". On lit
        // d'abord Content-Length (en-tête autorisé en CORS, donc
        // lisible même sur un domaine tiers, et gratuit) ; s'il
        // manque, on mesure sur une COPIE de la réponse pour ne pas
        // consommer le corps attendu par le lecteur.

        lines.push(`

            var __tp_lastChannel = null;
            var __tp_pendingBytes = 0;

            // Qui a fourni le flux en cours : sert à dire D'OÙ vient
            // une pub quand on en voit une passer.
            var __tp_active = null;

            // Une pub par coupure publicitaire, pas une par
            // rafraîchissement de la liste (toutes les 2 s).
            var __tp_adState = { inAd: false, since: 0, channel: null };
            // Journal des listes de segments (diagnostic des pubs) :
            // chaque demande de flux est numérotée avec son type de
            // lecteur, chaque liste qu'elle annonce garde son origine,
            // et on dit quelles listes le lecteur de Twitch relit.
            var __tp_usherCount = 0;
            var __tp_mediaOrigin = {};
            var __tp_lists = {};
            var __tp_listCount = 0;
            var __tp_listsSig = "";
            function __tp_postLog(level, msg, detail){
                console.log("[TwitchProxy] " + msg);
                if (__tp_bc) {
                    try {
                        __tp_bc.postMessage({
                            type: "log",
                            tabId: __tp_tabId,
                            level: level,
                            msg: msg,
                            detail: !!detail
                        });
                    } catch(e) {}
                }
            }
            function __tp_playerType(url){
                try {
                    return new URL(url).searchParams.get("player_type") || "site";
                } catch(e) {
                    return "site";
                }
            }
            function __tp_playerTypeLabel(type){
                if (type === "site") {
                    return "lecteur normal";
                }
                if (type === "picture-by-picture") {
                    return "petite fenêtre du direct pendant une pub (picture-by-picture)";
                }
                return "lecteur « " + type + " »";
            }
            function __tp_parseMediaInfo(text){
                var info = [];
                var label = "";
                String(text || "").split("\\n").forEach(function(row){
                    row = row.trim();
                    if (row.indexOf("#EXT-X-STREAM-INF") === 0) {
                        var video = row.match(/VIDEO="([^"]*)"/i);
                        var size = row.match(/RESOLUTION=([0-9]+x[0-9]+)/i);
                        label = video ? video[1] : (size ? size[1] : "");
                    } else if (row && row.charAt(0) !== "#") {
                        info.push({ key: __tp_mediaKey(row), label: label });
                        label = "";
                    }
                });
                return info;
            }
            function __tp_noteOrigin(info, source, playerType, usher){
                (info || []).forEach(function(item){
                    __tp_mediaOrigin[item.key] = {
                        source: source,
                        playerType: playerType,
                        usher: usher,
                        label: item.label
                    };
                });
            }
            // Flux servi par Twitch sans proxy : on lit une copie du
            // manifeste pour savoir quelles listes il annonce.
            function __tp_noteDirect(promise, source, playerType, usher){
                return promise.then(function(response){
                    try {
                        response.clone().text().then(function(text){
                            __tp_noteOrigin(__tp_parseMediaInfo(text), source, playerType, usher);
                        }).catch(function(){});
                    } catch(e) {}
                    return response;
                });
            }
            function __tp_originText(key){
                var origin = __tp_mediaOrigin[key];
                if (!origin) {
                    return "origine INCONNUE (annoncée par aucune demande de flux vue par le script)";
                }
                return "annoncée par la demande n°" + origin.usher +
                    " (" + __tp_playerTypeLabel(origin.playerType) + ", " + origin.source + ")";
            }
            function __tp_listShort(item){
                return "n°" + item.n + (item.label ? " " + item.label : "") +
                    (item.marker ? " avec repère de pub" : " sans pub");
            }
            function __tp_noteList(url, marker){
                var key = __tp_mediaKey(url);
                var now = Date.now();
                var item = __tp_lists[key];
                if (!item) {
                    var host = "";
                    try {
                        host = new URL(url).host;
                    } catch(e) {}
                    var origin = __tp_mediaOrigin[key];
                    item = __tp_lists[key] = {
                        n: ++__tp_listCount,
                        last: 0,
                        marker: null,
                        label: origin ? origin.label : ""
                    };
                    __tp_postLog(
                        origin && origin.playerType === "site" ? "info" : "warn",
                        "Le lecteur Twitch lit une nouvelle liste de segments n°" + item.n +
                        (item.label ? " (rendu " + item.label + ")" : "") +
                        " · serveur " + host + " · " + __tp_originText(key),
                        !!(origin && origin.playerType === "site")
                    );
                }
                item.last = now;
                item.marker = marker || null;
                var reading = [];
                Object.keys(__tp_lists).forEach(function(other){
                    var entry = __tp_lists[other];
                    if ((now - entry.last) < 7000) {
                        reading.push(entry);
                    } else if ((now - entry.last) > 600000) {
                        delete __tp_lists[other];
                    }
                });
                reading.sort(function(a, b){
                    return a.n - b.n;
                });
                var sig = reading.map(function(entry){
                    return entry.n;
                }).join(",");
                if (sig !== __tp_listsSig) {
                    var before = __tp_listsSig;
                    __tp_listsSig = sig;
                    if (reading.length > 1) {
                        __tp_postLog("warn",
                            "Le lecteur Twitch relit " + reading.length +
                            " listes de segments en même temps : " +
                            reading.map(__tp_listShort).join(" / "));
                    } else if (before.indexOf(",") >= 0 && reading.length === 1) {
                        __tp_postLog("info",
                            "Le lecteur Twitch ne relit plus qu'une liste : " +
                            __tp_listShort(reading[0]), true);
                    }
                }
                return item;
            }

            // Adresse d'une liste de segments sans ses paramètres : le
            // lecteur peut en ajouter en la relisant.
            function __tp_mediaKey(url){
                return String(url).split("?")[0].split("#")[0];
            }

            function __tp_adMarker(text){
                if (/twitch-stitched-ad|stitched-ad/i.test(text)) {
                    return "stitched-ad";
                }

                if (/X-TV-TWITCH-AD/i.test(text)) {
                    return "X-TV-TWITCH-AD";
                }

                if (/#EXTINF:[\\d.]+,\\s*Amazon/i.test(text)) {
                    return "segment Amazon";
                }

                if (/#EXT-X-SCTE35/i.test(text)) {
                    return "SCTE35";
                }

                return null;
            }

            // Ce que la liste dit de la coupure : numéro de liste, identifiant
            // du repère, segments de pub, préchargement (faible latence).
            function __tp_adDetail(text, list){
                var line = text.match(/#EXT-X-DATERANGE:[^\\n]*stitched[^\\n]*/i) ||
                    text.match(/#EXT-X-DATERANGE:[^\\n]*/i);
                var id = line ? line[0].match(/ID="([^"]*)"/) : null;
                var ads = (text.match(/#EXTINF:[^,\\n]*,(?!live)/gi) || []).length;
                var prefetch = (text.match(/#EXT-X-TWITCH-PREFETCH/gi) || []).length;
                return " · liste n°" + list.n +
                    (id ? " · id du repère " + id[1] : "") +
                    " · segments de pub " + ads +
                    " · préchargement " + (prefetch ? "oui" : "non");
            }
            function __tp_checkAds(url, text){
                try {

                    // Le manifeste principal ne contient jamais de pub :
                    // seules les listes de segments comptent.
                    if (text.indexOf("#EXTINF") < 0) {
                        return;
                    }

                    var marker = __tp_adMarker(text);
                    var channel = __tp_lastChannel;
                    var __tp_list = __tp_noteList(url, marker);

                    if (marker && !__tp_adState.inAd) {
                        __tp_adState = {
                            inAd: true,
                            since: Date.now(),
                            channel: channel
                        };
                        var roll =
                            text.match(/X-TV-TWITCH-AD-ROLL-TYPE="([^"]*)"/i);
                        var host = "";

                        try {
                            host = new URL(url).host;
                        } catch(e) {}

                        var source =
                            !__tp_active || __tp_active.channel !== channel
                                ? "source inconnue"
                                : __tp_active.direct
                                    ? "lecture directe Twitch (aucun proxy)"
                                    : "proxy " + __tp_active.proxyName +
                                        (__tp_active.country
                                            ? " (jeton " + __tp_active.country + ")"
                                            : "");

                        // La preuve : la liste où la pub se trouve
                        // fait-elle partie de celles que le proxy
                        // gagnant a renvoyées ?
                        var origin = "";
                        if (
                            __tp_active &&
                            __tp_active.channel === channel &&
                            !__tp_active.direct
                        ) {
                            var known = __tp_active.media || [];
                            origin = !known.length
                                ? " · VÉRIF : manifeste du proxy illisible, impossible de comparer"
                                : known.indexOf(__tp_mediaKey(url)) >= 0
                                    ? " · VÉRIF : flux bien fourni par le proxy (la pub vient de chez Twitch via le proxy)"
                                    : " · VÉRIF : ce flux N'EST PAS celui du dernier proxy gagnant · " + __tp_originText(__tp_mediaKey(url));
                        }

                        var msg =
                            "Pub détectée dans le flux de " + channel +
                            (roll ? " (" + roll[1].toLowerCase() + ")" : "") +
                            " · " + source +
                            " · serveur vidéo " + host +
                            " · repère " + marker +
                            __tp_adDetail(text, __tp_list) +
                            origin;
                        console.warn("[TwitchProxy] 📺 " + msg);

                        if (__tp_bc) {
                            try {
                                __tp_bc.postMessage({
                                    type: "adDetected",
                                    tabId: __tp_tabId,
                                    channel: channel,
                                    msg: msg
                                });
                            } catch(e) {}
                        }

                        return;
                    }

                    if (!marker && __tp_adState.inAd) {
                        var seconds =
                            Math.round((Date.now() - __tp_adState.since) / 1000);
                        var cleaned = __tp_adState.cleaned || 0;
                        __tp_adState = { inAd: false, since: 0, channel: null };
                        var endMsg =
                            "Fin de la coupure pub sur " + channel +
                            " (environ " + seconds + " s, liste n°" + __tp_list.n + ")" +
                            (cleaned
                                ? " · repère effacé " + cleaned +
                                    " fois avant que le lecteur Twitch le lise"
                                : "");
                        console.log("[TwitchProxy] 📺 " + endMsg);

                        if (__tp_bc) {
                            try {
                                __tp_bc.postMessage({
                                    type: "adBreakEnd",
                                    tabId: __tp_tabId,
                                    channel: channel,
                                    seconds: seconds,
                                    cleaned: cleaned
                                });
                            } catch(e) {}
                        }

                        if (__tp_bc) {
                            try {
                                __tp_bc.postMessage({
                                    type: "log",
                                    tabId: __tp_tabId,
                                    level: "info",
                                    msg: endMsg
                                });
                            } catch(e) {}
                        }
                    }
                } catch(e) {}
            }

            // ----------------------------------------------------
            // Effacement du repère de pub
            // ----------------------------------------------------
            //
            // Pendant une coupure, le serveur vidéo de Twitch glisse
            // dans la liste de segments des lignes qui disent « pub
            // en cours ». Le lecteur de Twitch les lit et lance alors
            // SA pub par-dessus le direct. On les efface avant qu'il
            // ne les voie : il ne sait plus qu'il y a une coupure.
            //
            // Les segments eux-mêmes sont gardés (seul leur titre est
            // remis à « live ») : en retirer ferait sauter l'image.
            function __tp_stripAds(text, url){
                var rows = text.split("\\n");
                var out = [];
                var removed = 0;
                var relabeled = 0;
                var kinds = [];

                rows.forEach(function(row){
                    var line = row.trim();
                    if (
                        /^#EXT-X-DATERANGE/i.test(line) &&
                        /stitched|twitch-ad|X-TV-TWITCH-AD|twitch-maf-ad|X-TTV-MAF-AD/i.test(line)
                    ) {
                        removed++;
                        __tp_noteAdLine(kinds, line);
                        return;
                    }

                    if (
                        /^#EXT-X-(SCTE35|CUE-OUT|CUE-OUT-CONT|CUE-IN)/i.test(line) ||
                        (line.charAt(0) === "#" && /X-TV-TWITCH-AD/i.test(line))
                    ) {
                        removed++;
                        __tp_noteAdLine(kinds, line);
                        return;
                    }

                    if (
                        /^#EXTINF:/i.test(line) &&
                        !/,\\s*live\\s*$/i.test(line)
                    ) {
                        relabeled++;
                        out.push(line.replace(/,.*$/, ",live"));
                        return;
                    }

                    // La réponse réécrite perd son adresse : les
                    // segments en adresse relative doivent devenir
                    // absolus, sinon le lecteur ne les trouverait plus.
                    if (line && line.charAt(0) !== "#") {
                        try {
                            out.push(new URL(line, url).href);
                        } catch(e) {
                            out.push(row);
                        }

                        return;
                    }

                    out.push(row);
                });

                return {
                    text: out.join("\\n"),
                    removed: removed,
                    detail: kinds.join(" ; "),
                    relabeled: relabeled
                };
            }

            // Résumé lisible d'une ligne de pub retirée, pour les
            // logs : sa balise, sa classe, le type de coupure, la durée.
            function __tp_noteAdLine(kinds, line){
                try {
                    var tag = (line.match(/^#([A-Z0-9-]+)/i) || [])[1] || "?";
                    var bits = [tag];
                    [
                        ["CLASS", "classe"],
                        ["X-TV-TWITCH-AD-ROLL-TYPE", "type"],
                        ["PLANNED-DURATION", "durée prévue"],
                        ["DURATION", "durée"]
                    ].forEach(function(pair){
                        var m = line.match(
                            new RegExp("[,:]" + pair[0] + '="?([^",]+)', "i")
                        );

                        if (m) {
                            bits.push(pair[1] + " " + m[1]);
                        }
                    });
                    var text = bits.join(" ");

                    if (kinds.indexOf(text) < 0 && kinds.length < 4) {
                        kinds.push(text);
                    }
                } catch(e) {}
            }

            function __tp_cleanOffFor(channel){
                try {
                    return !!(
                        channel &&
                        __tp_adCleanOff &&
                        __tp_adCleanOff[channel] > Date.now()
                    );
                } catch(e) {
                    return false;
                }
            }

            function __tp_stripMafOnly(text, url){
                var rows = text.split("\\n");
                var out = [];
                rows.forEach(function(row){
                    var line = row.trim();
                    if (
                        /^#EXT-X-DATERANGE/i.test(line) &&
                        /twitch-maf-ad|X-TTV-MAF-AD/i.test(line)
                    ) {
                        return;
                    }
                    if (line && line.charAt(0) !== "#") {
                        try {
                            out.push(new URL(line, url).href);
                        } catch(e) {
                            out.push(row);
                        }
                        return;
                    }
                    out.push(row);
                });
                return out.join("\\n");
            }

            function __tp_cleanAds(url, response){
                try {
                    return response
                        .clone()
                        .text()
                        .then(function(text){
                            __tp_checkAds(url, text);
                            if (text.indexOf("#EXTINF") < 0) {
                                return response;
                            }
                            if (!__tp_adMarker(text)) {
                                if (/twitch-maf-ad|X-TTV-MAF-AD/i.test(text)) {
                                    var mafHeaders = new Headers(response.headers);
                                    mafHeaders.delete("content-length");
                                    return new Response(__tp_stripMafOnly(text, url), {
                                        status: response.status,
                                        statusText: response.statusText,
                                        headers: mafHeaders
                                    });
                                }
                                return response;
                            }

                            // Le nettoyage a déjà bloqué le lecteur sur
                            // cette chaîne : on laisse Twitch gérer sa pub.
                            if (__tp_cleanOffFor(__tp_lastChannel)) {
                                if (!__tp_adState.skipLogged && __tp_bc) {
                                    __tp_adState.skipLogged = true;

                                    try {
                                        __tp_bc.postMessage({
                                            type: "log",
                                            tabId: __tp_tabId,
                                            level: "warn",
                                            msg: "Repère de pub LAISSÉ dans le flux de " +
                                                __tp_lastChannel +
                                                " : le nettoyage y est coupé (il avait bloqué le lecteur Twitch), Twitch peut afficher sa pub"
                                        });
                                    } catch(e) {}
                                }

                                return response;
                            }

                            var result = __tp_stripAds(text, url);
                            __tp_adState.cleaned =
                                (__tp_adState.cleaned || 0) + 1;

                            // Une ligne par coupure, pas une à chaque
                            // relecture de la liste (toutes les 2 s).
                            if (__tp_adState.cleaned === 1 && __tp_bc) {
                                __tp_adState.detail = result.detail;

                                try {
                                    __tp_bc.postMessage({
                                        type: "adCleaned",
                                        tabId: __tp_tabId,
                                        channel: __tp_lastChannel,
                                        detail: result.detail
                                    });
                                } catch(e) {}

                                try {
                                    __tp_bc.postMessage({
                                        type: "log",
                                        tabId: __tp_tabId,
                                        level: "success",
                                        msg: "Repère de pub effacé du flux de " +
                                            __tp_lastChannel +
                                            " avant que le lecteur Twitch le lise (" +
                                            result.removed + " ligne(s) retirée(s)" +
                                            (result.relabeled
                                                ? ", " + result.relabeled +
                                                    " segment(s) marqué(s) pub renommé(s) : si une pub apparaît SANS badge, c'est qu'elle était dans la vidéo elle-même"
                                                : ", aucun segment de pub dans la vidéo") +
                                            ")" +
                                            (result.detail
                                                ? " · lignes : " + result.detail
                                                : "")
                                    });
                                } catch(e) {}
                            }

                            var headers = new Headers(response.headers);
                            headers.delete("content-length");

                            return new Response(result.text, {
                                status: response.status,
                                statusText: response.statusText,
                                headers: headers
                            });
                        })
                        .catch(function(){
                            return response;
                        });
                } catch(e) {
                    return Promise.resolve(response);
                }
            }

            function __tp_logRefusal(proxy, channel, reason){
                console.warn(
                    "[TwitchProxy] 🔴 Proxy refusé:",
                    proxy.name,
                    reason
                );

                if (__tp_bc) {
                    try {
                        __tp_bc.postMessage({
                            type: "log",
                            tabId: __tp_tabId,
                            level: "warn",
                            msg: "Proxy " + proxy.name + " refusé pour " +
                                channel + " : " + reason
                        });
                    } catch(e) {}
                }
            }

            // 🔎 Diagnostic de fin de stream : une liste de segments du
            // direct qui ne répond plus, ou qui annonce sa fin.
            var __tp_diagLists = {};
            function __tp_diagPlaylist(url, response){
                try {
                    var key = __tp_mediaKey(url);
                    if (!response || key.indexOf("ttvnw.net") < 0) {
                        return;
                    }
                    var entry = __tp_diagLists[key];
                    if (!entry) {
                        var keys = Object.keys(__tp_diagLists);
                        if (keys.length > 40) {
                            delete __tp_diagLists[keys[0]];
                        }
                        entry = __tp_diagLists[key] = { status: 200, ended: false };
                    }
                    var list = __tp_lists[key];
                    var origin = __tp_mediaOrigin[key];
                    var name = "liste de segments de " + (__tp_lastChannel || "?") +
                        (list ? " n°" + list.n : "") +
                        (origin && origin.label ? " (rendu " + origin.label + ")" : "");
                    if (response.status !== 200) {
                        if (entry.status !== response.status) {
                            entry.status = response.status;
                            __tp_postLog("warn", "🔎 Fin de stream ? La " + name + " répond HTTP " + response.status);
                        }
                        return;
                    }
                    if (entry.status !== 200) {
                        entry.status = 200;
                        __tp_postLog("info", "🔎 La " + name + " répond de nouveau");
                    }
                    if (entry.ended) {
                        return;
                    }
                    response.clone().text().then(function(text){
                        if (!entry.ended && text.indexOf("#EXT-X-ENDLIST") >= 0) {
                            entry.ended = true;
                            __tp_postLog("warn", "🔎 Fin de stream : la " + name + " annonce sa fin (#EXT-X-ENDLIST)");
                        }
                    }).catch(function(){});
                } catch(e) {}
            }

            function __tp_isSegmentURL(lowerURL){
                if (lowerURL.indexOf(".m3u8") >= 0) {
                    return false;
                }

                return (
                    // Double antislash VOLONTAIRE : ce code part dans un
                    // template literal, le Worker recevrait sinon un point
                    // libre, qui accepte n'importe quel caractère (toute
                    // URL finissant par "ts", "aac", "mp4"... était comptée
                    // comme un segment vidéo). Même raison que les
                    // \.m3u8 du reste de ce patch.
                    /\\.(ts|m4s|mp4|m4v|m4a|aac|fmp4)([?#]|$)/i.test(lowerURL)
                    ||
                    lowerURL.indexOf("/v1/segment/") >= 0
                    ||
                    lowerURL.indexOf("/v2/segment/") >= 0
                );
            }

            function __tp_measureResponse(promise){
                return promise.then(function(response){
                    try {
                        var len =
                            response.headers.get("content-length");

                        if (len) {
                            var parsed = parseInt(len, 10);

                            if (parsed > 0) {
                                __tp_pendingBytes += parsed;
                                return response;
                            }
                        }

                        response
                            .clone()
                            .arrayBuffer()
                            .then(function(buffer){
                                __tp_pendingBytes += buffer.byteLength;
                            })
                            .catch(function(){});
                    } catch(e) {}

                    return response;
                });
            }

            setInterval(
                function(){
                    if (
                        __tp_pendingBytes > 0 &&
                        __tp_lastChannel &&
                        __tp_bc
                    ) {
                        try {
                            __tp_bc.postMessage({
                                type: "bandwidth",
                                tabId: __tp_tabId,
                                channel: __tp_lastChannel,
                                bytes: __tp_pendingBytes
                            });
                        } catch(e) {}

                        __tp_pendingBytes = 0;
                    }
                },
                5000
            );
        `);

        // --------------------------------------------------------
        // Capture des segments pour le retour arrière
        // --------------------------------------------------------
        //
        // Les octets passent déjà par ici pour être comptés : les
        // garder coûte un clone de plus, pas un téléchargement de
        // plus. On stocke des Blob et on ne fait traverser que
        // leur URL — un ArrayBuffer envoyé en BroadcastChannel
        // serait recopié dans TOUS les onglets twitch.tv ouverts,
        // ce qui est hors de question pour de la vidéo.

        lines.push(`

            var __tp_dvrRing = [];
            var __tp_dvrDurations = {};
            var __tp_dvrSpan = 0;
            var __tp_dvrTotal = 0;
            var __tp_dvrBytes = 0;
            var __tp_dvrSeq = 0;

            // Incremente a chaque vidage. Une capture partie AVANT
            // le vidage se resout APRES : sans ce numero de
            // generation, son Blob entrait dans un anneau qu'on
            // venait de purger et n'en sortait plus jamais.
            var __tp_dvrGen = 0;
            var __tp_dvrHold = false;
            var __tp_dvrBlobOk = true;
            var __tp_dvrUnsupported = false;

            // Coupe-circuit posé par la page quand la chaîne a un
            // VOD exploitable : l'armement reste, la capture non.
            var __tp_dvrCaptureOff = false;

            // Le premier playlist qu'on voit contient deja une
            // trentaine de secondes de passe : c'est le dos du
            // direct, que le lecteur telecharge d'un coup pour
            // remplir son propre tampon. Les capturer donnait un
            // buffer deja a 20-30 s a chaque rechargement de page,
            // alors qu'il est cense partir de zero. On note donc
            // ces URL-la une fois pour toutes et on les laisse
            // passer sans les garder.
            var __tp_dvrPrimed = false;
            var __tp_dvrSkip = {};

            function __tp_dvrActive(){
                return (
                    __tp_dvrBlobOk &&
                    !__tp_dvrUnsupported &&
                    !__tp_dvrCaptureOff &&
                    __tp_dvrSpan > 0
                );
            }

            function __tp_dvrChannelOn(channel){
                try {
                    return !!(
                        channel &&
                        __tp_config &&
                        __tp_config.customPlayer !== false &&
                        (
                            // Option auto : armée partout, c'est la
                            // page qui coupe la capture là où il y
                            // a un VOD (ou tant qu'elle ne sait pas).
                            __tp_config.dvrAutoNoVod ||
                            (
                                __tp_config.dvrChannels &&
                                __tp_config.dvrChannels[channel]
                            )
                        )
                    );
                } catch(e) {
                    return false;
                }
            }

            function __tp_dvrSyncConfig(){
                try {
                    var span = 0;
                    if (
                        __tp_config &&
                        __tp_config.dvrBufferSeconds > 0 &&
                        __tp_dvrChannelOn(__tp_lastChannel)
                    ) {
                        span = __tp_config.dvrBufferSeconds;
                    }

                    if (span === __tp_dvrSpan) {
                        return;
                    }

                    __tp_dvrSpan = span;
                    console.log(
                        "[TwitchProxy][DVR] Mémoire " +
                        (span ? "armée pour " + __tp_lastChannel + " (" + span + " s)" : "désarmée")
                    );

                    if (!span) {
                        __tp_dvrClear();
                    } else {
                        __tp_dvrTrim();
                    }
                } catch(e) {}
            }

            function __tp_dvrClear(){
                try {
                    for (var i = 0; i < __tp_dvrRing.length; i++) {
                        try {
                            URL.revokeObjectURL(
                                __tp_dvrRing[i].url
                            );
                        } catch(e) {}
                    }
                } catch(e) {}

                __tp_dvrRing = [];
                __tp_dvrDurations = {};
                __tp_dvrTotal = 0;
                __tp_dvrBytes = 0;
                __tp_dvrGen++;
                __tp_dvrPrimed = false;
                __tp_dvrSkip = {};

                if (__tp_bc) {
                    try {
                        __tp_bc.postMessage({
                            type: "dvrDrop",
                            tabId: __tp_tabId,
                            clear: true
                        });
                    } catch(e) {}
                }
            }

            // Renvoie le nombre de segments retirés en tête, que
            // la page applique à sa propre liste pour rester
            // alignée sans qu'on ait à la lui renvoyer entière.
            // Annonce systématiquement ce qu'elle retire : la page
            // tient la même liste, et une seule expiration passée
            // sous silence lui laisse des URL de Blob révoquées.
            function __tp_dvrTrim(){

                // Pendant la lecture du passé on laisse gonfler,
                // mais pas indéfiniment : deux fois la profondeur
                // réglée reste un plafond connu.
                var limit = __tp_dvrHold
                    ? __tp_dvrSpan * 2
                    : __tp_dvrSpan;
                var dropped = 0;
                while (
                    __tp_dvrRing.length > 1 &&
                    __tp_dvrTotal > limit
                ) {
                    var gone = __tp_dvrRing.shift();
                    __tp_dvrTotal -= gone.dur;
                    __tp_dvrBytes -= (gone.size || 0);

                    if (__tp_dvrBytes < 0) {
                        __tp_dvrBytes = 0;
                    }

                    try {
                        URL.revokeObjectURL(gone.url);
                    } catch(e) {}

                    dropped++;
                }

                if (dropped && __tp_bc) {
                    try {
                        __tp_bc.postMessage({
                            type: "dvrDrop",
                            tabId: __tp_tabId,
                            count: dropped,
                            bytes: __tp_dvrBytes
                        });
                    } catch(e) {}
                }

                return dropped;
            }

            // Un segment ne porte pas sa durée : elle est dans le
            // playlist média qui vient de le référencer. On garde
            // la table à taille bornée, sinon elle fuit sur un
            // stream de plusieurs heures.
            function __tp_dvrNotePlaylist(url, text){
                try {

                    // #EXT-X-MAP = flux fMP4 : les segments ne se
                    // suffisent pas a eux-memes, il leur faut un
                    // segment d'initialisation. On refuse plutot
                    // que de reconstruire un flux injouable.
                    if (text.indexOf("#EXT-X-MAP") >= 0) {
                        if (!__tp_dvrUnsupported) {
                            __tp_dvrUnsupported = true;
                            __tp_dvrClear();

                            if (__tp_bc) {
                                try {
                                    __tp_bc.postMessage({
                                        type: "dvrUnsupported",
                                        tabId: __tp_tabId,
                                        channel: __tp_lastChannel
                                    });
                                } catch(e) {}
                            }
                        }

                        return;
                    }

                    var rows = text.split("\\n");
                    var pending = 0;
                    var seen = [];
                    var prefetchDuration = 0;

                    for (var i = 0; i < rows.length; i++) {
                        var row = rows[i].trim();

                        if (!row) {
                            continue;
                        }

                        if (row.indexOf("#EXTINF:") === 0) {
                            pending = parseFloat(
                                row.substring(8)
                            ) || 0;
                            if (pending > 0) {
                                prefetchDuration = pending;
                            }
                            continue;
                        }

                        // Segment annoncé à l'avance (faible latence) :
                        // pas encore de durée, on prend celle du
                        // précédent (2 s chez Twitch). La vraie durée
                        // la remplacera quand il entrera dans la liste.
                        if (row.indexOf("#EXT-X-TWITCH-PREFETCH:") === 0) {
                            var rawPrefetch = row.substring(23).trim();
                            var prefetch = rawPrefetch;
                            try {
                                prefetch = new URL(prefetch, url).href;
                            } catch(e) {}
                            if (typeof __sp_adSegs === "object" && (__sp_adSegs[prefetch] || __sp_adSegs[rawPrefetch])) {
                                continue;
                            }
                            if (!__tp_dvrDurations[prefetch]) {
                                __tp_dvrDurations[prefetch] = prefetchDuration || 2;
                            }
                            seen.push(prefetch);
                            continue;
                        }

                        if (row.charAt(0) === "#") {
                            continue;
                        }
                        if (pending > 0) {
                            var abs = row;

                            try {
                                abs = new URL(row, url).href;
                            } catch(e) {}

                            if (typeof __sp_adSegs === "object" && (__sp_adSegs[abs] || __sp_adSegs[row])) {
                                pending = 0;
                                continue;
                            }

                            __tp_dvrDurations[abs] = pending;
                            seen.push(abs);
                        }

                        pending = 0;
                    }

                    // Le dos du direct, une seule fois : tout ce que
                    // les rafraichissements suivants ajouteront est,
                    // lui, bel et bien enregistre depuis qu'on
                    // regarde.
                    //
                    // « seen.length » est capital, et c'est ce qui
                    // manquait : le MASTER playlist (celui rendu par
                    // le proxy, qui ne liste que des variantes)
                    // passe aussi par ici et ne contient AUCUN
                    // EXTINF. Il armait donc « primed » avec une
                    // liste vide, le vrai premier playlist media
                    // n'etait plus skippe du tout, et le buffer
                    // repartait a 20-30 s des le chargement de la
                    // page au lieu de partir de zero.
                    if (!__tp_dvrPrimed && seen.length) {
                        __tp_dvrPrimed = true;

                        for (var b = 0; b < seen.length; b++) {
                            __tp_dvrSkip[seen[b]] = 1;
                        }
                    }

                    var keys = Object.keys(__tp_dvrDurations);

                    if (keys.length > 900) {
                        for (var k = 0; k < keys.length - 600; k++) {
                            delete __tp_dvrDurations[keys[k]];
                        }
                    }
                } catch(e) {}
            }

            function __tp_dvrVariant(url){
                try {
                    var parts =
                        url.split("?")[0].split("/");
                    parts.pop();
                    return parts.pop() || "";
                } catch(e) {
                    return "";
                }
            }

            var __tp_dvrDiagSeen = {};
            function __tp_dvrDiagOnce(key, message){
                if (__tp_dvrDiagSeen[key]) {
                    return;
                }
                __tp_dvrDiagSeen[key] = 1;
                console.log("[TwitchProxy][DVR] " + message);
            }
            function __tp_dvrDiag(url){
                if (!__tp_dvrActive()) {
                    if (__tp_dvrSpan > 0) {
                        __tp_dvrDiagOnce("inactive",
                            "Mémoire armée mais inactive (capture coupée : " + __tp_dvrCaptureOff +
                            ", format non pris en charge : " + __tp_dvrUnsupported +
                            ", blob : " + __tp_dvrBlobOk + ")");
                    }
                    return;
                }
                if (!__tp_dvrPrimed) {
                    __tp_dvrDiagOnce("primed", "Segment vu avant toute liste de segments : " + url.slice(0, 140));
                    return;
                }
                if (!__tp_dvrDurations[url]) {
                    __tp_dvrDiagOnce("unknown",
                        "Segment absent de la liste : " + url.slice(0, 140) +
                        " (exemple de la liste : " + String(Object.keys(__tp_dvrDurations)[0] || "vide").slice(0, 140) + ")");
                    return;
                }
                __tp_dvrDiagOnce("ok", "Premier segment mis en mémoire");
            }
            function __tp_dvrCapture(url, response){
                __tp_dvrDiag(url);
                if (__tp_dvrSkip[url]) {
                    return;
                }

                // Aucun playlist media encore lu : impossible de
                // savoir si ce segment fait partie du dos de direct
                // que le lecteur avale au demarrage. Dans le doute
                // on ne garde rien — le prochain rafraichissement de
                // playlist (2 a 5 s) rouvre la capture.
                if (!__tp_dvrPrimed) {
                    return;
                }

                // Duree inconnue : segment qu'on ne saurait de toute
                // facon pas replacer dans le playlist reconstruit.
                if (!__tp_dvrDurations[url]) {
                    return;
                }

                if (!__tp_dvrActive()) {
                    return;
                }

                // Le numéro est pris MAINTENANT, pas à la
                // résolution du blob : deux segments peuvent se
                // terminer dans le désordre, et un DVR dans le
                // désordre ne vaut rien.
                var seq = ++__tp_dvrSeq;
                var channel = __tp_lastChannel;
                var gen = __tp_dvrGen;

                try {
                    response
                        .clone()
                        .blob()
                        .then(function(blob){

                            // Vidage, changement de chaine ou
                            // desarmement pendant que le segment
                            // arrivait : on le jette. Le garder,
                            // c'etait retenir un Blob que plus
                            // personne n'allait expirer.
                            if (
                                gen !== __tp_dvrGen ||
                                channel !== __tp_lastChannel ||
                                !__tp_dvrActive()
                            ) {
                                return;
                            }

                            var blobUrl = null;

                            try {
                                blobUrl =
                                    URL.createObjectURL(blob);
                            } catch(e) {
                                __tp_dvrBlobOk = false;
                                return;
                            }

                            var dur =
                                __tp_dvrDurations[url] || 2;

                            var item = {
                                url: blobUrl,
                                dur: dur,
                                seq: seq,
                                size: blob.size || 0
                            };
                            var at = __tp_dvrRing.length;
                            while (
                                at > 0 &&
                                __tp_dvrRing[at - 1].seq > seq
                            ) {
                                at--;
                            }

                            __tp_dvrRing.splice(at, 0, item);
                            __tp_dvrTotal += dur;
                            __tp_dvrBytes += item.size;

                            if (__tp_bc) {
                                try {
                                    __tp_bc.postMessage({
                                        type: "dvrSegment",
                                        tabId: __tp_tabId,
                                        channel: channel,
                                        url: blobUrl,
                                        duration: dur,
                                        seq: seq,
                                        bytes: __tp_dvrBytes,
                                        variant: __tp_dvrVariant(url)
                                    });
                                } catch(e) {}
                            }

                            // Après l'annonce du nouveau segment,
                            // jamais avant : la page applique les
                            // deux messages dans l'ordre reçu.
                            __tp_dvrTrim();
                        })
                        .catch(function(){});
                } catch(e) {}
            }

            __tp_dvrSyncConfig();
        `);

        // --------------------------------------------------------
        // Hook fetch
        // --------------------------------------------------------

        lines.push(`
            // ----------------------------------------------------------
            // BLOQUEUR DE PUB SANS PROXY — DOUBLE LECTEUR AUTOPLAY ZÉRO RELANCE
            // ----------------------------------------------------------
            // En mode Adblock (sans proxy), le lecteur natif de Twitch (le vrai direct)
            // garde en permanence sa propre liste de segments et sa qualité native
            // (1080p60 / 2K / 4K HEVC) sans aucune injection de segments étrangers,
            // sans segment MP4 vide et sans aucune relance (setSrc). Seules les
            // métadonnées publicitaires (#EXT-X-DATERANGE / CUE / SCTE35) sont retirées
            // pour empêcher l'interface pub de Twitch, tandis que la page superpose
            // sans coupure un second lecteur hls.js préchargé sur le flux autoplay
            // sans pub, recalé au millième via #EXT-X-PROGRAM-DATE-TIME.
            var __sp_NL = String.fromCharCode(10);
            var __sp_CR = String.fromCharCode(13);
            // Note : twitch-maf-ad (pub latérale SDA) est volontairement exclu
            // de __sp_SIGNIFIERS et retiré silencieusement à part afin de ne
            // jamais déclencher de bascule du lecteur principal.
            var __sp_SIGNIFIERS = ["stitched-ad", "EXT-X-CUE-OUT", "twitch-stitched"];
            var __sp_AD_URL_PATTERNS = ["/adsquared/", "/_404/", "/processing"];
            var __sp_URI_ATTR_RE = /URI="([^"]+)"/;
            var __sp_TOKEN_HASH = "ed230aa1e33e07eebb8928504583da78a5173989fadfb1ac94be06a04f3cdbe9";
            function __sp_hasAdTags(text){
                if (!text) return false;
                for (var s = 0; s < __sp_SIGNIFIERS.length; s++) {
                    if (text.indexOf(__sp_SIGNIFIERS[s]) >= 0) {
                        return true;
                    }
                }
                if (/#EXTINF:[\\d.]+,\\s*(?:Amazon|Adform|DCM)\\b|\\/adsquared\\//i.test(text)) {
                    return true;
                }
                return false;
            }
            function __sp_hasAdUrlPattern(url){
                if (!url) return false;
                for (var p = 0; p < __sp_AD_URL_PATTERNS.length; p++) {
                    if (url.indexOf(__sp_AD_URL_PATTERNS[p]) >= 0) {
                        return true;
                    }
                }
                return false;
            }
            var __sp_streams = {};
            var __sp_byUrl = {};
            var __sp_adSegs = {};
            var __sp_doneSegs = {};
            var __sp_segEndPdts = {};
            var __sp_inFlightLive = 0;
            var __sp_inFlightRegular = 0;
            var __sp_lastIdleSegPostAt = 0;
            var __sp_gqlWait = {};
            var __sp_gqlSeq = 0;
            var __sp_reloaded = false;
            var __sp_lastEndAt = 0;
            function __sp_trackingExitSegs(){
                var now = Date.now();
                var keys = Object.keys(__sp_streams);
                for (var i = 0; i < keys.length; i++) {
                    var st = __sp_streams[keys[i]];
                    if (st && (st.inAd || (st.lastEndAt && (now - st.lastEndAt) < 20000))) {
                        return true;
                    }
                }
                return false;
            }
            // Lecture directe sur Twitch avec ce bloqueur : mode
            // Adblock, ou mode Proxy réglé sur « proxys pendant les pubs ».
            function __sp_on(){
                return !!(__tp_config && (
                    __tp_config.proxiesEnabled === false ||
                    __tp_config.proxyAdsOnly === true
                ));
            }
            // En mode Proxy avec « Proxy uniquement pour les pubs » (jamais en mode Adblock),
            // les proxys servent de flux de secours prioritaire avant le lecteur autoplay.
            function __sp_proxyAds(){
                return !!(__tp_config && __tp_config.proxiesEnabled !== false && __tp_config.proxyAdsOnly === true);
            }
            function __sp_adProxies(){
                if (!__tp_config || !Array.isArray(__tp_config.proxies)) {
                    return [];
                }
                return __tp_config.proxies.filter(function(proxy){
                    return proxy.enabled && !proxy.quarantine;
                }).slice(0, 3);
            }
            function __sp_proxyMaster(info, proxy){
                if (info.proxyCache[proxy.id]) {
                    return Promise.resolve(info.proxyCache[proxy.id]);
                }
                if (info.proxy403 && info.proxy403[proxy.id] > Date.now() - 600000) {
                    return Promise.resolve(null);
                }
                if (info.proxyPending[proxy.id]) {
                    return info.proxyPending[proxy.id];
                }
                var timeout = (__tp_config && __tp_config.timeout) || 4000;
                var pending = info.proxyPending[proxy.id] = __tp_fetchProxy(
                    __tp_buildURL(proxy, info.channel),
                    null,
                    timeout,
                    new AbortController()
                ).then(function(response){
                    if (response && response.status === 403) {
                        if (!info.proxy403) info.proxy403 = {};
                        info.proxy403[proxy.id] = Date.now();
                        __sp_post({ type: "spProxy403", channel: info.channel });
                        return null;
                    }
                    return response && response.ok ? response.text() : null;
                }).then(function(text){
                    if (!text || text.indexOf("#EXT-X-STREAM-INF") < 0) {
                        return null;
                    }
                    info.proxyCache[proxy.id] = text;
                    return text;
                }).catch(function(){
                    return null;
                }).then(function(text){
                    if (info.proxyPending[proxy.id] === pending) {
                        delete info.proxyPending[proxy.id];
                    }
                    return text;
                });
                return pending;
            }
            function __sp_warmProxies(info){
                __sp_adProxies().slice(0, 1).forEach(function(proxy){
                    __sp_proxyMaster(info, proxy);
                });
            }
            function __sp_isDiscTag(line){
                var t = line.trim();
                return t === "#EXT-X-DISCONTINUITY";
            }
            // Garde uniquement les N derniers segments d'une playlist de secours
            // en ancrant le premier segment conservé par son #EXT-X-PROGRAM-DATE-TIME
            // (info.adBackupMinPdt) afin que #EXT-X-MEDIA-SEQUENCE et
            // #EXT-X-DISCONTINUITY-SEQUENCE restent 100 % monotones sans saut.
            function __sp_trimToLiveEdge(text, maxSegments, info){
                maxSegments = maxSegments || 3;
                var lines = __sp_lines(text);
                var segIndices = [];
                var segPdts = [];
                var curPdt = 0;
                for (var i = 0; i < lines.length - 1; i++) {
                    if (lines[i].indexOf("#EXT-X-PROGRAM-DATE-TIME:") === 0) {
                        curPdt = Date.parse(lines[i].substring(25).trim()) || 0;
                    } else if (lines[i].indexOf("#EXTINF") === 0) {
                        segIndices.push(i);
                        segPdts.push(curPdt);
                        curPdt = 0;
                    }
                }
                if (segIndices.length <= 1) {
                    return text;
                }
                var dropCount = 0;
                if (info && info.adBackupMinPdt > 0) {
                    for (var s = 0; s < segIndices.length - 1; s++) {
                        if (segPdts[s] > 0 && segPdts[s] < info.adBackupMinPdt - 50) {
                            dropCount++;
                        } else {
                            break;
                        }
                    }
                } else {
                    if (segIndices.length <= maxSegments) {
                        if (info && segPdts[0] > 0) {
                            info.adBackupMinPdt = segPdts[0];
                        }
                        return text;
                    }
                    dropCount = segIndices.length - maxSegments;
                    if (info && segPdts[dropCount] > 0) {
                        info.adBackupMinPdt = segPdts[dropCount];
                    }
                }
                if (dropCount <= 0) {
                    return text;
                }
                // Conserve uniquement le #EXT-X-PROGRAM-DATE-TIME / #EXT-X-MAP propre
                // au premier segment gardé ; toute balise #EXT-X-DISCONTINUITY située
                // avant lui est comptabilisée dans #EXT-X-DISCONTINUITY-SEQUENCE.
                var keepFromLine = segIndices[dropCount];
                while (
                    keepFromLine > 0 &&
                    (lines[keepFromLine - 1].indexOf("#EXT-X-PROGRAM-DATE-TIME:") === 0 ||
                     lines[keepFromLine - 1].indexOf("#EXT-X-MAP:") === 0)
                ) {
                    keepFromLine--;
                }
                var firstSegLine = segIndices[0];
                while (
                    firstSegLine > 0 &&
                    (lines[firstSegLine - 1].indexOf("#EXT-X-PROGRAM-DATE-TIME:") === 0 ||
                     lines[firstSegLine - 1].indexOf("#EXT-X-MAP:") === 0 ||
                     __sp_isDiscTag(lines[firstSegLine - 1]))
                ) {
                    firstSegLine--;
                }
                var droppedDisc = 0;
                var lastDroppedMap = "";
                for (var d = firstSegLine; d < keepFromLine; d++) {
                    if (__sp_isDiscTag(lines[d])) {
                        droppedDisc++;
                    } else if (lines[d].indexOf("#EXT-X-MAP:") === 0) {
                        lastDroppedMap = lines[d];
                    }
                }
                var keepStartsWithMap = lines[keepFromLine] && lines[keepFromLine].indexOf("#EXT-X-MAP:") === 0;
                var sawDiscSeq = false;
                var sawHeaderMap = false;
                var mediaSeqIdx = -1;
                var out = [];
                for (var h = 0; h < firstSegLine; h++) {
                    var hLine = lines[h];
                    if (hLine.indexOf("#EXT-X-MEDIA-SEQUENCE:") === 0) {
                        var seq = parseInt(hLine.substring(22).trim(), 10);
                        if (!isNaN(seq)) {
                            hLine = "#EXT-X-MEDIA-SEQUENCE:" + (seq + dropCount);
                        }
                        mediaSeqIdx = out.length;
                    } else if (hLine.indexOf("#EXT-X-DISCONTINUITY-SEQUENCE:") === 0) {
                        sawDiscSeq = true;
                        if (droppedDisc > 0) {
                            var dSeq = parseInt(hLine.substring(30).trim(), 10);
                            if (!isNaN(dSeq)) {
                                hLine = "#EXT-X-DISCONTINUITY-SEQUENCE:" + (dSeq + droppedDisc);
                            }
                        }
                    } else if (hLine.indexOf("#EXT-X-MAP:") === 0) {
                        sawHeaderMap = true;
                        if (lastDroppedMap && !keepStartsWithMap) {
                            hLine = lastDroppedMap;
                        }
                    }
                    out.push(hLine);
                }
                if (droppedDisc > 0 && !sawDiscSeq) {
                    var discHeader = "#EXT-X-DISCONTINUITY-SEQUENCE:" + droppedDisc;
                    if (mediaSeqIdx >= 0) {
                        out.splice(mediaSeqIdx + 1, 0, discHeader);
                    } else {
                        out.push(discHeader);
                    }
                }
                if (lastDroppedMap && !keepStartsWithMap && !sawHeaderMap) {
                    out.push(lastDroppedMap);
                }
                for (var k = keepFromLine; k < lines.length; k++) {
                    out.push(lines[k]);
                }
                return out.join(__sp_NL);
            }
            async function __sp_findProxyBackup(info, current, minimal){
                var proxies = __sp_adProxies();
                for (var p = 0; p < proxies.length; p++) {
                    var proxy = proxies[p];
                    for (var pass = 0; pass < 2; pass++) {
                        var fresh = !info.proxyCache[proxy.id];
                        // Juste après une relance, pas de nouvelle demande
                        // aux proxys : seulement ce qui est déjà en cache,
                        // ou la préparation lancée à l'ouverture du stream.
                        // Sans cette attente, la pub de début partait sur
                        // l'autoplay en 360p alors que le proxy arrivait.
                        if (fresh && minimal && !info.proxyPending[proxy.id]) {
                            break;
                        }
                        var master = await __sp_proxyMaster(info, proxy);
                        if (!master) {
                            break;
                        }
                        try {
                            var mediaURL = __sp_pickRendition(master, current);
                            var mediaResponse = mediaURL ? await __tp_originalFetch(mediaURL) : null;
                            if (mediaResponse && mediaResponse.status === 200) {
                                var list = await mediaResponse.text();
                                if (list && !__sp_hasAdTags(list)) {
                                    return {
                                        text: list,
                                        type: "proxy",
                                        label: __sp_renditionLabel(master, mediaURL),
                                        proxyName: proxy.name
                                    };
                                }
                                // Pub chez ce proxy aussi : son manifeste
                                // reste bon, on passe au suivant.
                                if (list) {
                                    break;
                                }
                            }
                        } catch(e) {}
                        // Liste périmée : manifeste redemandé une fois.
                        delete info.proxyCache[proxy.id];
                        if (fresh) {
                            break;
                        }
                    }
                }
                return null;
            }
            function __sp_post(data){
                if (!__tp_bc) {
                    return;
                }
                data.tabId = __tp_tabId;
                try {
                    __tp_bc.postMessage(data);
                } catch(e) {}
            }
            function __sp_lines(text){
                return String(text || "").split(__sp_CR).join("").split(__sp_NL);
            }
            // #EXT-X-STREAM-INF:BANDWIDTH=1,RESOLUTION=1920x1080,CODECS="avc1,mp4a"
            function __sp_attrs(line){
                var out = {};
                var s = line.substring(line.indexOf(":") + 1);
                var i = 0;
                while (i < s.length) {
                    var eq = s.indexOf("=", i);
                    if (eq < 0) {
                        break;
                    }
                    var key = s.substring(i, eq).trim();
                    var next;
                    if (s.charAt(eq + 1) === '"') {
                        var close = s.indexOf('"', eq + 2);
                        if (close < 0) {
                            close = s.length;
                        }
                        out[key] = s.substring(eq + 2, close);
                        next = s.indexOf(",", close);
                    } else {
                        next = s.indexOf(",", eq + 1);
                        out[key] = s.substring(eq + 1, next < 0 ? s.length : next);
                    }
                    if (next < 0) {
                        break;
                    }
                    i = next + 1;
                }
                return out;
            }
            function __sp_isHevc(codecs){
                codecs = String(codecs || "");
                return codecs.indexOf("hev") === 0 || codecs.indexOf("hvc") === 0;
            }
            function __sp_isAvc(codecs){
                codecs = String(codecs || "");
                return codecs.indexOf("avc") === 0 || codecs.indexOf("av0") === 0;
            }
            function __sp_area(resolution){
                var parts = String(resolution || "").split("x");
                return (Number(parts[0]) || 0) * (Number(parts[1]) || 0);
            }
            function __sp_serverTime(text, v2){
                var key = v2 ? 'DATA-ID="SERVER-TIME",VALUE="' : 'SERVER-TIME="';
                var start = text.indexOf(key);
                if (start < 0) {
                    return null;
                }
                start += key.length;
                var end = text.indexOf('"', start);
                return end < 0 ? null : { start: start, end: end, value: text.substring(start, end) };
            }
            function __sp_withServerTime(text, fresh, v2){
                var now = __sp_serverTime(fresh, v2);
                var old = __sp_serverTime(text, v2);
                if (!now || !old) {
                    return text;
                }
                return text.substring(0, old.start) + now.value + text.substring(old.end);
            }
            function __sp_forget(info){
                info.list.forEach(function(item){
                    if (__sp_byUrl[item.url] === info) {
                        delete __sp_byUrl[item.url];
                    }
                });
            }
            function __sp_readMaster(channel, text, usherURL){
                var lines = __sp_lines(text);
                var params = "";
                try {
                    params = new URL(usherURL).search;
                } catch(e) {}
                var info = {
                    channel: channel,
                    v2: usherURL.indexOf("/api/v2/") >= 0,
                    master: text,
                    params: params,
                    urls: {},
                    list: [],
                    backupType: null,
                    backupName: null,
                    backupLabel: "",
                    usedProxyInBreak: false,
                    autoplayLogged: false,
                    activePlayerType: null,
                    inAd: false,
                    adStart: 0,
                    midroll: false,
                    lastSeenAt: Date.now(),
                    lastReload: 0,
                    lastEndAt: 0,
                    podLength: 1,
                    lastCachePruneAt: 0,
                    adBackupMinPdt: 0,
                    postAdMinPdt: 0,
                    postAdReloadSeen: false,
                    postAdReloadLocked: false,
                    cleanPollsSeen: 0,
                    synthPdtBySeq: {},
                    edgeGaps: [],
                    proxyCache: {},
                    proxyPending: {}
                };
                for (var i = 0; i < lines.length - 1; i++) {
                    var nextVariant = lines[i + 1] ? lines[i + 1].trim() : "";
                    if (
                        lines[i].indexOf("#EXT-X-STREAM-INF") === 0 &&
                        nextVariant &&
                        nextVariant.charAt(0) !== "#" &&
                        (nextVariant.indexOf(".m3u8") >= 0 || nextVariant.indexOf("://") >= 0)
                    ) {
                        var a = __sp_attrs(lines[i]);
                        if (a.RESOLUTION) {
                            var item = {
                                resolution: a.RESOLUTION,
                                fps: a["FRAME-RATE"],
                                codecs: a.CODECS || "",
                                url: nextVariant
                            };
                            info.urls[item.url] = item;
                            info.list.push(item);
                        }
                        __sp_byUrl[nextVariant] = info;
                    }
                }
                return info;
            }
            // Manifeste principal (usher), proxys coupés.
            function __sp_usher(ctx, input, init, originalURL, channel, usherN, playerType){
                var lower = originalURL.toLowerCase();
                if (
                    lower.indexOf("picture-by-picture") >= 0 ||
                    lower.indexOf("/channel/hls/") < 0
                ) {
                    return __tp_originalFetch.call(ctx, input, init);
                }
                var url = originalURL;
                var vspActiveForUsher = typeof __vsp_on === "function" && __vsp_on();
                try {
                    var parsed = new URL(originalURL);
                    parsed.searchParams.delete("parent_domains");
                    if (vspActiveForUsher) {
                        parsed.searchParams.set("supported_codecs", "avc1");
                    }
                    url = parsed.toString();
                } catch(e) {}
                __tp_active = {
                    channel: channel,
                    proxyName: null,
                    direct: true,
                    sansProxy: true,
                    country: null
                };
                var fetchReqInput = typeof input === "string"
                    ? url
                    : (vspActiveForUsher && url !== originalURL ? url : input);
                return __tp_originalFetch.call(
                    ctx,
                    fetchReqInput,
                    init
                ).then(async function(response){
                    if (response.status !== 200) {
                        if (response.status === 403 && (playerType === "embed" || playerType === "popout")) {
                            __sp_post({ type: "spSwapPlusEmbed403", channel: channel, playerType: playerType });
                        }
                        __tp_postLog("warn",
                            "🔎 Twitch répond HTTP " + response.status + " à la demande de flux n°" +
                            usherN + " pour " + channel +
                            (response.status === 404 ? " : chaîne hors ligne" : ""));
                        return response;
                    }
                    var text = await response.text();
                    if (vspActiveForUsher && typeof __vsp_onMaster === "function") {
                        try {
                            text = __vsp_onMaster(channel, url, text);
                        } catch(eVspMaster) {}
                    }
                    var info = __sp_streams[channel];
                    if (info) {
                        var sameEngineMaster = Boolean(info.fromSwapPlus) === Boolean(vspActiveForUsher);
                        var recentlyActive = sameEngineMaster && (
                            (info.lastSeenAt && (Date.now() - info.lastSeenAt) < 45000) ||
                            (info.lastReload && (Date.now() - info.lastReload) < 45000) ||
                            (info.lastEndAt && (Date.now() - info.lastEndAt) < 45000)
                        );
                        var alive = recentlyActive && !vspActiveForUsher;
                        if (!alive && sameEngineMaster && !vspActiveForUsher) {
                            try {
                                alive = info.list.length > 0 &&
                                    (await __tp_originalFetch(info.list[0].url)).status === 200;
                            } catch(e) {}
                        }
                        if (!alive) {
                            __sp_forget(info);
                            info = null;
                        }
                    }
                    if (!info) {
                        __sp_reloaded = false;
                        info = __sp_readMaster(channel, text, url);
                        info.fromSwapPlus = Boolean(vspActiveForUsher);
                        __sp_streams[channel] = info;
                    }
                    info.lastSeenAt = Date.now();
                    if (playerType) {
                        info.activePlayerType = playerType;
                    }
                    if (__sp_reloaded) {
                        __sp_reloaded = false;
                        info.lastReload = Date.now();
                    }
                    if (__sp_proxyAds()) {
                        __sp_warmProxies(info);
                    }
                    var out = __sp_withServerTime(info.master, text, info.v2);
                    var is403Fallback = !__sp_on() && !!(__tp_channelAll403[channel] && __tp_channelAll403[channel] > Date.now() - 600000);
                    __tp_noteOrigin(
                        __tp_parseMediaInfo(out),
                        is403Fallback
                            ? "Twitch direct + lecteur autoplay sans pub suite au refus des proxys"
                            : (__sp_proxyAds()
                                ? "Twitch direct, proxys pendant les pubs"
                                : (vspActiveForUsher
                                    ? "Twitch direct, Swap+ (ombre continue H.264)"
                                    : "Twitch direct, lecteur autoplay sans pub pendant les coupures")),
                        playerType,
                        usherN
                    );
                    __sp_post({
                        type: "activeProxy",
                        proxyId: null,
                        proxyName: null,
                        channel: channel,
                        direct: true,
                        sansProxy: true,
                        proxy403: is403Fallback,
                        usher: usherN,
                        playerType: playerType,
                        timestamp: Date.now()
                    });
                    return new Response(out, {
                        status: 200,
                        statusText: "OK",
                        headers: { "Content-Type": "application/vnd.apple.mpegurl" }
                    });
                });
            }
            // Demande de jeton : c'est la page qui l'envoie, elle seule
            // a les en-têtes de la session Twitch.
            function __sp_gql(body){
                return new Promise(function(resolve, reject){
                    if (!__tp_bc) {
                        reject(new Error("canal indisponible"));
                        return;
                    }
                    var id = __tp_tabId + ":" + (++__sp_gqlSeq) + ":" + Math.random().toString(36).slice(2);
                    var timer = setTimeout(function(){
                        delete __sp_gqlWait[id];
                        reject(new Error("pas de réponse de la page"));
                    }, 8000);
                    __sp_gqlWait[id] = function(data){
                        clearTimeout(timer);
                        if (data.error) {
                            reject(new Error(data.error));
                        } else {
                            resolve(data);
                        }
                    };
                    __sp_post({ type: "spGql", id: id, body: JSON.stringify(body) });
                });
            }
            function __sp_token(channel, type){
                return __sp_gql({
                    operationName: "PlaybackAccessToken",
                    variables: {
                        isLive: true,
                        login: channel,
                        isVod: false,
                        vodID: "",
                        playerType: type,
                        platform: type === "autoplay" ? "android" : "web"
                    },
                    extensions: {
                        persistedQuery: {
                            version: 1,
                            sha256Hash: __sp_TOKEN_HASH
                        }
                    }
                });
            }
            // Le rendu du secours le plus proche de celui qu'on regarde
            // (compatible variantes Usher v1 en .m3u8 et Usher v2 en URL CDN brute).
            function __sp_pickRendition(master, current){
                var lines = __sp_lines(master);
                var target = __sp_area(current.resolution);
                var matched = null;
                var matchedFps = false;
                var closest = null;
                var closestGap = Infinity;
                for (var i = 0; i < lines.length - 1; i++) {
                    var nextLine = lines[i + 1] ? lines[i + 1].trim() : "";
                    if (
                        lines[i].indexOf("#EXT-X-STREAM-INF") !== 0 ||
                        !nextLine ||
                        nextLine.charAt(0) === "#" ||
                        (nextLine.indexOf(".m3u8") < 0 && nextLine.indexOf("://") < 0)
                    ) {
                        continue;
                    }
                    var a = __sp_attrs(lines[i]);
                    if (!a.RESOLUTION) {
                        continue;
                    }
                    if (
                        a.RESOLUTION === current.resolution &&
                        (!matched || (!matchedFps && a["FRAME-RATE"] === current.fps))
                    ) {
                        matched = nextLine;
                        matchedFps = a["FRAME-RATE"] === current.fps;
                        if (matchedFps) {
                            return matched;
                        }
                    }
                    var gap = Math.abs(__sp_area(a.RESOLUTION) - target);
                    if (gap < closestGap) {
                        closest = nextLine;
                        closestGap = gap;
                    }
                }
                return matched || closest;
            }
            // « 1080p60 », « 360p » : le rendu d'une adresse du manifeste.
            function __sp_renditionLabel(master, mediaURL){
                var lines = __sp_lines(master);
                for (var i = 1; i < lines.length; i++) {
                    if (lines[i].trim() !== mediaURL) {
                        continue;
                    }
                    var a = __sp_attrs(lines[i - 1]);
                    var height = Number(String(a.RESOLUTION || "").split("x")[1]) || 0;
                    if (!height) {
                        return "";
                    }
                    return height + "p" + (Number(a["FRAME-RATE"]) > 35 ? "60" : "");
                }
                return "";
            }
            // Analyse la chronologie exacte (#EXT-X-PROGRAM-DATE-TIME et #EXTINF)
            // de la playlist principale sans jamais casser sa continuité :
            // - mémorise les URLs de segments publicitaires dans __sp_adSegs
            //   (afin que le DVR et les stats de bande passante les ignorent)
            // - calcule la frontière pré-pub (lastPreAdLiveEndPdt) et post-pub
            //   (postAdLiveStartPdt, postAdLiveDurSec, mainEndPdt) pour recaler
            //   le vrai direct et le lecteur autoplay au millième de seconde.
            function __sp_markAdSegUrl(rawSeg, basePlaylistUrl, now){
                if (!rawSeg) return;
                __sp_adSegs[rawSeg] = now;
                if (basePlaylistUrl) {
                    try {
                        var absSeg = new URL(rawSeg, basePlaylistUrl).href;
                        __sp_adSegs[absSeg] = now;
                    } catch(e) {}
                }
            }
            function __sp_inspectTimeline(baseUrl, text, info){
                var lines = __sp_lines(text);
                var now = Date.now();
                var inCue = false;
                var pendingPdt = 0;
                var runningPdt = 0;
                var seenAnyAdSeg = false;
                var hasAdSegments = false;
                var preAdLiveCount = 0;
                var preAdLiveDurSec = 0;
                var lastPreAdLiveEndPdt = 0;
                var firstAdDeclaredStartPdt = 0;
                var adSegDurSec = 0;
                var postAdLiveCount = 0;
                var postAdLiveDurSec = 0;
                var confirmedPostAdLiveDurSec = 0;
                var postAdLiveStartPdt = 0;
                var mainEndPdt = 0;
                var prefetchEndPdt = 0;
                var confirmedMainEndPdt = 0;
                var lastLiveDur = 2;
                function __sp_registerLiveSegPdt(rawUri, endPdtVal, durSec, isPrefetchSeg){
                    if (!rawUri || !(endPdtVal > 0)) return;
                    var rec = {
                        endPdt: endPdtVal,
                        dur: durSec || 2,
                        channel: info ? info.channel : "",
                        isPrefetch: !!isPrefetchSeg,
                        ts: now
                    };
                    __sp_segEndPdts[rawUri] = rec;
                    var absUri = "";
                    if (baseUrl) {
                        try {
                            absUri = new URL(rawUri, baseUrl).href;
                            __sp_segEndPdts[absUri] = rec;
                        } catch(eAbs) {}
                    }
                    if (__sp_doneSegs[rawUri] || (absUri && __sp_doneSegs[absUri])) {
                        confirmedMainEndPdt = Math.max(confirmedMainEndPdt, endPdtVal);
                    }
                }
                for (var i = 0; i < lines.length; i++) {
                    var line = lines[i];
                    if (line.indexOf("#EXT-X-PROGRAM-DATE-TIME:") === 0) {
                        pendingPdt = Date.parse(line.substring(25).trim()) || 0;
                        continue;
                    }
                    if (line.indexOf("EXT-X-CUE-OUT") >= 0) {
                        inCue = true;
                        continue;
                    }
                    if (line.indexOf("EXT-X-CUE-IN") >= 0) {
                        inCue = false;
                        continue;
                    }
                    if (line.indexOf("#EXT-X-DATERANGE") === 0 && __sp_hasAdTags(line)) {
                        var drAttrs = __sp_attrs(line);
                        var drStart = Date.parse(drAttrs["START-DATE"] || "");
                        var drDur = parseFloat(drAttrs.DURATION);
                        if (!isNaN(drStart) && drStart > 0) {
                            if (!firstAdDeclaredStartPdt || drStart < firstAdDeclaredStartPdt) {
                                firstAdDeclaredStartPdt = drStart;
                            }
                            if (info && drDur > 0) {
                                info.lastAdDeclaredEndPdt = Math.max(info.lastAdDeclaredEndPdt || 0, drStart + drDur * 1000);
                            }
                        }
                        continue;
                    }
                    if (line.indexOf("#EXT-X-PART:") === 0 || line.indexOf("#EXT-X-PRELOAD-HINT:") === 0) {
                        var uriMatch = line.match(__sp_URI_ATTR_RE);
                        var partUri = uriMatch ? uriMatch[1].trim() : "";
                        if (partUri && (inCue || __sp_hasAdUrlPattern(partUri) || (seenAnyAdSeg && postAdLiveCount === 0))) {
                            __sp_markAdSegUrl(partUri, baseUrl, now);
                            hasAdSegments = true;
                        }
                        continue;
                    }
                    if (line.indexOf("#EXT-X-TWITCH-PREFETCH:") === 0) {
                        var prefUri = line.substring(23).trim();
                        if (prefUri && (inCue || __sp_hasAdUrlPattern(prefUri) || (seenAnyAdSeg && postAdLiveCount === 0))) {
                            __sp_markAdSegUrl(prefUri, baseUrl, now);
                            hasAdSegments = true;
                        } else if (prefUri) {
                            var prefBasePdt = prefetchEndPdt > 0 ? prefetchEndPdt : runningPdt;
                            if (prefBasePdt > 0) {
                                prefetchEndPdt = prefBasePdt + (lastLiveDur * 1000);
                                __sp_registerLiveSegPdt(prefUri, prefetchEndPdt, lastLiveDur, true);
                            }
                        }
                        continue;
                    }
                    if (line.indexOf("#EXTINF") === 0 && i + 1 < lines.length) {
                        var dur = parseFloat(line.substring(8)) || 2;
                        var segRaw = lines[i + 1].trim();
                        var isLive = (line.indexOf(",live") >= 0) && !inCue && !__sp_hasAdUrlPattern(segRaw);
                        // Les segments de pub cousus par Twitch portent souvent le #EXT-X-PROGRAM-DATE-TIME
                        // de la date d'encodage du spot publicitaire (plusieurs jours/semaines dans le passé) :
                        // ne jamais laisser cette date obsolète écraser l'horloge du flux direct !
                        var usablePendingPdt = 0;
                        if (pendingPdt > 0) {
                            if (isLive || Math.abs(pendingPdt - now) < 21600000) {
                                usablePendingPdt = pendingPdt;
                            }
                        }
                        pendingPdt = 0;
                        var segStart = usablePendingPdt > 0 ? usablePendingPdt : runningPdt;
                        var segEnd = segStart > 0 ? (segStart + dur * 1000) : 0;
                        if (segEnd > 0) {
                            runningPdt = segEnd;
                            if (isLive || usablePendingPdt > 0 || mainEndPdt > 0) {
                                mainEndPdt = segEnd;
                            }
                        }
                        if (!isLive) {
                            hasAdSegments = true;
                            seenAnyAdSeg = true;
                            adSegDurSec += dur;
                            postAdLiveCount = 0;
                            postAdLiveDurSec = 0;
                            confirmedPostAdLiveDurSec = 0;
                            postAdLiveStartPdt = 0;
                            prefetchEndPdt = 0;
                            if (info && segEnd > 0) {
                                info.lastAdSegEndPdt = Math.max(info.lastAdSegEndPdt || 0, segEnd);
                            }
                            __sp_markAdSegUrl(segRaw, baseUrl, now);
                        } else {
                            lastLiveDur = dur;
                            __sp_registerLiveSegPdt(segRaw, segEnd, dur, false);
                            var rolledOffPostAd = Boolean(
                                !seenAnyAdSeg &&
                                info &&
                                info.inAd &&
                                info.sawStitchedAdSegments &&
                                (segStart === 0 || !(info.lastAdSegEndPdt > 0) || segStart >= info.lastAdSegEndPdt - 500)
                            );
                            if (!seenAnyAdSeg && !rolledOffPostAd) {
                                preAdLiveCount++;
                                preAdLiveDurSec += dur;
                                if (segEnd > 0) {
                                    lastPreAdLiveEndPdt = segEnd;
                                }
                            } else {
                                if (postAdLiveCount === 0 && segStart > 0) {
                                    postAdLiveStartPdt = segStart;
                                }
                                postAdLiveCount++;
                                postAdLiveDurSec += dur;
                                var absCleanSeg = "";
                                if (baseUrl) {
                                    try {
                                        absCleanSeg = new URL(segRaw, baseUrl).href;
                                    } catch(eCleanUrl) {}
                                }
                                var doneAt = __sp_doneSegs[segRaw] || (absCleanSeg && __sp_doneSegs[absCleanSeg]) || 0;
                                if (doneAt > 0 && (now - doneAt) >= 40) {
                                    confirmedPostAdLiveDurSec += dur;
                                }
                            }
                        }
                    }
                }
                if (info && (!info.lastCachePruneAt || (now - info.lastCachePruneAt) > 60000)) {
                    info.lastCachePruneAt = now;
                    Object.keys(__sp_adSegs).forEach(function(key){
                        if (__sp_adSegs[key] < now - 180000) {
                            delete __sp_adSegs[key];
                        }
                    });
                    Object.keys(__sp_doneSegs).forEach(function(key){
                        if (__sp_doneSegs[key] < now - 180000) {
                            delete __sp_doneSegs[key];
                        }
                    });
                    Object.keys(__sp_segEndPdts).forEach(function(key){
                        if (!__sp_segEndPdts[key] || __sp_segEndPdts[key].ts < now - 180000) {
                            delete __sp_segEndPdts[key];
                        }
                    });
                }
                var srvMeta = __sp_serverTime(text, true) || __sp_serverTime(text, false);
                var srvTimeSec = srvMeta ? parseFloat(srvMeta.value) : NaN;
                var serverTimeMs = (srvTimeSec > 1000000000) ? Math.round(srvTimeSec * 1000) : 0;
                return {
                    hasAdSegments: hasAdSegments,
                    preAdLiveCount: preAdLiveCount,
                    preAdLiveDurSec: preAdLiveDurSec,
                    lastPreAdLiveEndPdt: lastPreAdLiveEndPdt,
                    adStartPdt: firstAdDeclaredStartPdt,
                    adSegDurSec: adSegDurSec,
                    postAdLiveCount: postAdLiveCount,
                    postAdLiveDurSec: postAdLiveDurSec,
                    confirmedPostAdLiveDurSec: confirmedPostAdLiveDurSec,
                    postAdLiveStartPdt: postAdLiveStartPdt,
                    mainEndPdt: mainEndPdt,
                    prefetchEndPdt: prefetchEndPdt || mainEndPdt,
                    confirmedMainEndPdt: confirmedMainEndPdt,
                    serverTimeMs: serverTimeMs
                };
            }
            // Retire uniquement les balises de signalisation publicitaire
            // (#EXT-X-DATERANGE stitched-ad/maf, #EXT-X-CUE-*, #EXT-X-SCTE35*),
            // normalise le titre #EXTINF en ",live", et réécrit tout #EXT-X-PROGRAM-DATE-TIME
            // anachronique des spots publicitaires (parfois datés de plusieurs semaines)
            // avec une horloge monotone calée sur le direct (SERVER-TIME / segments ,live) :
            // le moteur Low-Latency d'Amazon IVS ne voit jamais un retard de plusieurs jours
            // et ne tombe jamais en boucle de Buffering / pause().
            function __sp_stripAdMetaKeepStream(text, info){
                var lines = __sp_lines(text);
                var srvInfo = __sp_serverTime(text, true) || __sp_serverTime(text, false);
                var srvSec = srvInfo ? parseFloat(srvInfo.value) : NaN;
                var refNowMs = (srvSec > 1000000000) ? Math.round(srvSec * 1000) : Date.now();
                var mediaSeq = 0;
                var segMeta = [];
                var scanInCue = false;
                var scanPdtLineIdx = -1;
                var scanPdtMs = 0;
                var hasNonLiveSeg = false;
                for (var s = 0; s < lines.length; s++) {
                    var sLn = lines[s];
                    if (sLn.indexOf("#EXT-X-MEDIA-SEQUENCE:") === 0) {
                        var parsedSeq = parseInt(sLn.substring(22).trim(), 10);
                        if (!isNaN(parsedSeq)) mediaSeq = parsedSeq;
                    } else if (sLn.indexOf("EXT-X-CUE-OUT") >= 0) {
                        scanInCue = true;
                    } else if (sLn.indexOf("EXT-X-CUE-IN") >= 0) {
                        scanInCue = false;
                    } else if (sLn.indexOf("#EXT-X-PROGRAM-DATE-TIME:") === 0) {
                        scanPdtLineIdx = s;
                        scanPdtMs = Date.parse(sLn.substring(25).trim()) || 0;
                    } else if (sLn.indexOf("#EXTINF") === 0 && s + 1 < lines.length) {
                        var sDurMs = (parseFloat(sLn.substring(8)) || 2) * 1000;
                        var sUri = lines[s + 1].trim();
                        var sIsLive = (sLn.indexOf(",live") >= 0) && !scanInCue && !__sp_hasAdUrlPattern(sUri);
                        if (!sIsLive) hasNonLiveSeg = true;
                        var validLivePdt = (sIsLive && scanPdtMs > 0 && Math.abs(scanPdtMs - refNowMs) < 21600000)
                            ? scanPdtMs
                            : 0;
                        segMeta.push({
                            extinfLineIdx: s,
                            pdtLineIdx: scanPdtLineIdx,
                            durMs: sDurMs,
                            isLive: sIsLive,
                            validLivePdt: validLivePdt,
                            seq: mediaSeq + segMeta.length
                        });
                        scanPdtLineIdx = -1;
                        scanPdtMs = 0;
                    }
                }
                var pdtRewriteAtLine = null;
                if (hasNonLiveSeg && segMeta.length > 0) {
                    pdtRewriteAtLine = {};
                    var seqMap = (info && info.synthPdtBySeq) ? info.synthPdtBySeq : {};
                    if (info && !info.synthPdtBySeq) {
                        info.synthPdtBySeq = seqMap;
                    }
                    var firstLiveAnchorIdx = -1;
                    for (var a = 0; a < segMeta.length; a++) {
                        if (segMeta[a].validLivePdt > 0) {
                            seqMap[segMeta[a].seq] = segMeta[a].validLivePdt;
                            if (firstLiveAnchorIdx < 0) firstLiveAnchorIdx = a;
                        }
                    }
                    if (!seqMap[segMeta[0].seq]) {
                        var knownIdx = -1;
                        for (var f = 0; f < segMeta.length; f++) {
                            if (seqMap[segMeta[f].seq] > 0) {
                                knownIdx = f;
                                break;
                            }
                        }
                        if (knownIdx > 0) {
                            for (var b = knownIdx - 1; b >= 0; b--) {
                                seqMap[segMeta[b].seq] = seqMap[segMeta[b + 1].seq] - segMeta[b].durMs;
                            }
                        } else if (knownIdx < 0) {
                            var tailCursorMs = refNowMs - 2000;
                            for (var r = segMeta.length - 1; r >= 0; r--) {
                                tailCursorMs -= segMeta[r].durMs;
                                seqMap[segMeta[r].seq] = tailCursorMs;
                            }
                        }
                    }
                    for (var m = 0; m < segMeta.length; m++) {
                        var curMeta = segMeta[m];
                        if (m > 0) {
                            var minNextPdt = seqMap[segMeta[m - 1].seq] + segMeta[m - 1].durMs;
                            if (!seqMap[curMeta.seq] || (!curMeta.validLivePdt && seqMap[curMeta.seq] < minNextPdt - 100)) {
                                seqMap[curMeta.seq] = minNextPdt;
                            }
                        }
                        if (!curMeta.isLive && curMeta.pdtLineIdx >= 0 && seqMap[curMeta.seq] > 0) {
                            pdtRewriteAtLine[curMeta.pdtLineIdx] = "#EXT-X-PROGRAM-DATE-TIME:" + new Date(Math.round(seqMap[curMeta.seq])).toISOString();
                        }
                    }
                    var minKeepSeq = mediaSeq - 40;
                    Object.keys(seqMap).forEach(function(k){
                        if ( Number(k) < minKeepSeq ) delete seqMap[k];
                    });
                }
                var out = [];
                for (var i = 0; i < lines.length; i++) {
                    var ln = lines[i];
                    if (
                        (ln.indexOf("#EXT-X-DATERANGE") === 0 && (__sp_hasAdTags(ln) || /twitch-ad|X-TV-TWITCH-AD|twitch-maf-ad|X-TTV-MAF-AD/i.test(ln))) ||
                        /^#EXT-X-(?:SCTE35|CUE-OUT|CUE-OUT-CONT|CUE-IN)/i.test(ln) ||
                        (ln.charAt(0) === "#" && /X-TV-TWITCH-AD|X-TTV-MAF-AD/i.test(ln))
                    ) {
                        continue;
                    }
                    if (pdtRewriteAtLine && pdtRewriteAtLine[i]) {
                        ln = pdtRewriteAtLine[i];
                    }
                    if (ln.indexOf("#EXTINF:") === 0 && ln.indexOf(",live") < 0) {
                        var commaIdx = ln.indexOf(",");
                        ln = commaIdx >= 0 ? (ln.substring(0, commaIdx) + ",live") : (ln + ",live");
                    }
                    out.push(ln);
                }
                return out.join(__sp_NL);
            }
            function __sp_typeLabel(type){
                if (type === "autoplay") {
                    return "lecteur autoplay sans pub";
                }
                if (type === "proxy") {
                    return "proxy";
                }
                return type;
            }
            // Diagnostic : ce que Twitch annonce de la pub à l'avance
            // (durée, nombre de pubs de la coupure), pour savoir si on
            // peut afficher le temps restant dans le badge. Une ligne
            // par repère de pub, pas une à chaque relecture de la liste.
            function __sp_logAdInfo(info, text){
                if (!info.adIdsSeen) {
                    info.adIdsSeen = {};
                }
                var lines = __sp_lines(text);
                for (var i = 0; i < lines.length; i++) {
                    var line = lines[i];
                    if (
                        line.indexOf("#EXT-X-DATERANGE") !== 0 ||
                        !__sp_hasAdTags(line)
                    ) {
                        continue;
                    }
                    var a = __sp_attrs(line);
                    var id = a.ID || line;
                    if (info.adIdsSeen[id]) {
                        continue;
                    }
                    info.adIdsSeen[id] = true;
                    var n = Object.keys(info.adIdsSeen).length;
                    var val = function(key){
                        return a[key] !== undefined && a[key] !== "" ? a[key] : "absente";
                    };
                    __tp_postLog("info",
                        "🛡️ Infos de pub annoncées par Twitch sur " + info.channel +
                        " (repère n°" + n + " de cette coupure, vu " +
                        Math.round((Date.now() - info.adStart) / 1000) + " s après son début)" +
                        " · durée " + val("DURATION") +
                        " · durée prévue " + val("PLANNED-DURATION") +
                        " · nombre de pubs " + val("X-TV-TWITCH-AD-POD-LENGTH") +
                        " · position " + val("X-TV-TWITCH-AD-POD-POSITION") +
                        " · type " + val("X-TV-TWITCH-AD-ROLL-TYPE") +
                        " · ligne brute : " + line.slice(0, 400), true);
                }
            }
            // La pub en cours d'après les repères de Twitch : « 2 sur 3 »,
            // et son début / sa fin en heure du PC pour le compte à rebours
            // du badge. Chaque repère n'apparaît qu'au début de SA pub : la
            // plus récente est donc celle qui passe. Heure calée sur la
            // liste elle-même (date du dernier segment), pas sur l'horloge
            // du PC, qui peut être décalée de celle de Twitch.
            function __sp_podInfo(info, text){
                if (!info.adTimes) {
                    info.adTimes = {};
                }
                var lines = __sp_lines(text);
                var pendingPdt = 0;
                var lastPdt = 0;
                var lastDur = 0;
                var current = null;
                // Toutes les pubs de la liste : la page compte chacune
                // une seule fois, par son identifiant.
                var ids = [];
                for (var i = 0; i < lines.length; i++) {
                    var line = lines[i];
                    if (line.indexOf("#EXT-X-PROGRAM-DATE-TIME:") === 0) {
                        pendingPdt = Date.parse(line.substring(25).trim()) || 0;
                        continue;
                    }
                    if (line.indexOf("#EXTINF:") === 0) {
                        var podDur = parseFloat(line.substring(8)) || 0;
                        if (pendingPdt > 0 && (line.indexOf(",live") >= 0 || Math.abs(pendingPdt - Date.now()) < 21600000)) {
                            lastPdt = pendingPdt;
                            lastDur = podDur;
                        } else if (lastPdt > 0 && podDur > 0) {
                            lastPdt = lastPdt + podDur * 1000;
                            lastDur = 0;
                        }
                        pendingPdt = 0;
                        continue;
                    }
                    if (
                        line.indexOf("#EXT-X-DATERANGE") !== 0 ||
                        !__sp_hasAdTags(line)
                    ) {
                        continue;
                    }
                    var a = __sp_attrs(line);
                    ids.push(a.ID || line);
                    var ad = {
                        id: a.ID || line,
                        start: Date.parse(a["START-DATE"] || ""),
                        dur: parseFloat(a.DURATION),
                        pos: parseInt(a["X-TV-TWITCH-AD-POD-POSITION"], 10),
                        len: parseInt(a["X-TV-TWITCH-AD-POD-LENGTH"], 10)
                    };
                    if (
                        !current ||
                        (!isNaN(ad.start) && (isNaN(current.start) || ad.start > current.start))
                    ) {
                        current = ad;
                    }
                }
                if (!current) {
                    return null;
                }
                var out = {
                    ids: ids,
                    pos: isNaN(current.pos) ? 0 : current.pos + 1,
                    len: current.len > 0 ? current.len : 0,
                    start: 0,
                    end: 0
                };
                if (current.dur > 0 && !isNaN(current.start)) {
                    var times = info.adTimes[current.id];
                    if (!times) {
                        var elapsed = 0;
                        if (lastPdt) {
                            elapsed = (lastPdt + lastDur * 1000 - current.start) / 1000;
                            if (!(elapsed > 0)) {
                                elapsed = 0;
                            }
                            if (elapsed > current.dur) {
                                elapsed = current.dur;
                            }
                        }
                        var end = Date.now() + (current.dur - elapsed) * 1000;
                        times = info.adTimes[current.id] = {
                            start: end - current.dur * 1000,
                            end: end
                        };
                    }
                    out.start = times.start;
                    out.end = times.end;
                }
                return out;
            }
            // Coupure finie : on retire tous les repères ET tout le préfixe de
            // segments de pub / pré-pub qui traîne encore en haut de la fenêtre
            // glissante de Twitch (tout en gardant leurs URLs dans __sp_adSegs
            // pour garantir 0 % de pub), en gardant au moins 2 segments ,live
            // (~4 s) et en mettant à jour #EXT-X-MEDIA-SEQUENCE ET
            // #EXT-X-DISCONTINUITY-SEQUENCE pour éviter tout rejet du décodeur
            // IVS lorsque Twitch fait glisser la pub hors de sa fenêtre ~30 s après.
            function __sp_cleanAfter(text, info){
                var lines = __sp_lines(text);
                var now = Date.now();
                var segIndices = [];
                var segPdts = [];
                var segIsLive = [];
                var livePdts = [];
                var lastNonLiveIdx = -1;
                var scanPdt = 0;
                for (var s = 0; s < lines.length - 1; s++) {
                    if (lines[s].indexOf("#EXT-X-PROGRAM-DATE-TIME:") === 0) {
                        scanPdt = Date.parse(lines[s].substring(25).trim()) || 0;
                    } else if (lines[s].indexOf("#EXTINF") === 0) {
                        var isLiveSeg = lines[s].indexOf(",live") >= 0;
                        var segIdx = segIndices.length;
                        segIndices.push(s);
                        segPdts.push(scanPdt);
                        segIsLive.push(isLiveSeg);
                        if (isLiveSeg) {
                            if (scanPdt > 0) {
                                livePdts.push(scanPdt);
                            }
                        } else {
                            lastNonLiveIdx = segIdx;
                            var adSegUrl = lines[s + 1].trim();
                            if (adSegUrl) {
                                __sp_adSegs[adSegUrl] = now;
                            }
                        }
                        scanPdt = 0;
                    }
                }
                // Garde-fou absolu : ne jamais renvoyer une playlist média à 0 segment
                if (!segIndices.length || lastNonLiveIdx >= segIndices.length - 1) {
                    return __sp_stripAdMetaKeepStream(text, info);
                }
                var lastLivePdt = livePdts.length ? livePdts[livePdts.length - 1] : 0;
                if (info && !info.postAdReloadLocked && livePdts.length > 0) {
                    // Toujours conserver au moins 2 segments ,live (~4 s) pour éviter
                    // toute famine de tampon immédiate au setSrc ; spCatchUpTick recale
                    // ensuite en douceur à ~1,8 s du direct.
                    var targetIdx = Math.max(0, livePdts.length - 2);
                    info.postAdMinPdt = livePdts[targetIdx];
                    if (info.postAdReloadSeen || (info.lastEndAt && (now - info.lastEndAt) > 1200)) {
                        info.postAdReloadLocked = true;
                    }
                }
                var minKeepPdt = (info && info.postAdMinPdt > 0) ? info.postAdMinPdt : 0;
                var dropCount = lastNonLiveIdx + 1;
                while (
                    dropCount < segIndices.length - 1 &&
                    minKeepPdt > 0 &&
                    segPdts[dropCount] > 0 &&
                    segPdts[dropCount] < minKeepPdt - 50 &&
                    (!lastLivePdt || segPdts[dropCount] < lastLivePdt - 50)
                ) {
                    dropCount++;
                }
                var isAdMetaLine = function(ln){
                    return (ln.indexOf("#EXT-X-DATERANGE") === 0 && (__sp_hasAdTags(ln) || /twitch-ad|X-TV-TWITCH-AD|twitch-maf-ad|X-TTV-MAF-AD/i.test(ln))) ||
                        /^#EXT-X-(SCTE35|CUE-OUT|CUE-OUT-CONT|CUE-IN)/i.test(ln) ||
                        (ln.charAt(0) === "#" && /X-TV-TWITCH-AD|X-TTV-MAF-AD/i.test(ln));
                };
                if (dropCount <= 0) {
                    var cleanOnly = [];
                    for (var c = 0; c < lines.length; c++) {
                        if (!isAdMetaLine(lines[c])) {
                            cleanOnly.push(lines[c]);
                        }
                    }
                    return cleanOnly.join(__sp_NL);
                }
                var firstSegLine = segIndices[0];
                while (
                    firstSegLine > 0 &&
                    (lines[firstSegLine - 1].indexOf("#EXT-X-PROGRAM-DATE-TIME:") === 0 ||
                     lines[firstSegLine - 1].indexOf("#EXT-X-MAP:") === 0 ||
                     __sp_isDiscTag(lines[firstSegLine - 1]) ||
                     isAdMetaLine(lines[firstSegLine - 1]))
                ) {
                    firstSegLine--;
                }
                var keepFromLine = segIndices[dropCount];
                while (
                    keepFromLine > firstSegLine &&
                    (lines[keepFromLine - 1].indexOf("#EXT-X-PROGRAM-DATE-TIME:") === 0 ||
                     lines[keepFromLine - 1].indexOf("#EXT-X-MAP:") === 0)
                ) {
                    keepFromLine--;
                }
                var droppedDisc = 0;
                var lastDroppedMap = "";
                for (var d = firstSegLine; d < keepFromLine; d++) {
                    if (__sp_isDiscTag(lines[d])) {
                        droppedDisc++;
                    } else if (lines[d].indexOf("#EXT-X-MAP:") === 0) {
                        // On ne retient un #EXT-X-MAP du préfixe supprimé que s'il précède
                        // un segment ,live (et non le segment d'init d'une pub fMP4).
                        var nextSegIsLive = true;
                        for (var ns = 0; ns < segIndices.length; ns++) {
                            if (segIndices[ns] > d) {
                                nextSegIsLive = segIsLive[ns];
                                break;
                            }
                        }
                        if (nextSegIsLive) {
                            lastDroppedMap = lines[d];
                        }
                    }
                }
                var keepStartsWithMap = lines[keepFromLine] && lines[keepFromLine].indexOf("#EXT-X-MAP:") === 0;
                var sawDiscSeq = false;
                var sawHeaderMap = false;
                var mediaSeqIdx = -1;
                var out = [];
                for (var h = 0; h < firstSegLine; h++) {
                    var hLine = lines[h];
                    if (isAdMetaLine(hLine)) {
                        continue;
                    }
                    if (hLine.indexOf("#EXT-X-MEDIA-SEQUENCE:") === 0) {
                        var seq = parseInt(hLine.substring(22).trim(), 10);
                        if (!isNaN(seq)) {
                            hLine = "#EXT-X-MEDIA-SEQUENCE:" + (seq + dropCount);
                        }
                        mediaSeqIdx = out.length;
                    } else if (hLine.indexOf("#EXT-X-DISCONTINUITY-SEQUENCE:") === 0) {
                        sawDiscSeq = true;
                        if (droppedDisc > 0) {
                            var dSeq = parseInt(hLine.substring(30).trim(), 10);
                            if (!isNaN(dSeq)) {
                                hLine = "#EXT-X-DISCONTINUITY-SEQUENCE:" + (dSeq + droppedDisc);
                            }
                        }
                    } else if (hLine.indexOf("#EXT-X-MAP:") === 0) {
                        sawHeaderMap = true;
                        if (lastDroppedMap && !keepStartsWithMap) {
                            hLine = lastDroppedMap;
                        }
                    }
                    out.push(hLine);
                }
                if (droppedDisc > 0 && !sawDiscSeq) {
                    var discHeader = "#EXT-X-DISCONTINUITY-SEQUENCE:" + droppedDisc;
                    if (mediaSeqIdx >= 0) {
                        out.splice(mediaSeqIdx + 1, 0, discHeader);
                    } else {
                        out.push(discHeader);
                    }
                }
                if (lastDroppedMap && !keepStartsWithMap && !sawHeaderMap) {
                    out.push(lastDroppedMap);
                }
                for (var k = keepFromLine; k < lines.length; k++) {
                    if (!isAdMetaLine(lines[k])) {
                        out.push(lines[k]);
                    }
                }
                return out.join(__sp_NL);
            }
            // Coupure vraiment finie : les derniers morceaux de la liste
            // sont du direct, datés après la fin réelle de la pub,
            // et le repère de pub le plus récent est bien le dernier du bloc
            // (X-TV-TWITCH-AD-POD-POSITION / LENGTH). Dès que 2 segments
            // ,live consécutifs (~4 s + prefetch) apparaissent après la
            // dernière pub, on déclenche le drain accéléré sur le lecteur
            // principal caché pour rebasculer vite et sans aucune fuite.
            var __sp_LIVE_TAIL_MIN = 2;
            function __sp_adOver(text, info){
                var lines = __sp_lines(text);
                var pendingPdt = 0;
                var runningPdt = 0;
                var adEnd = 0;
                var latestAdStart = 0;
                var adUnknown = false;
                var inCue = false;
                var sawCueIn = false;
                var latestPodStart = -1;
                var podNotLast = false;
                var tail = 0;
                var tailStart = 0;
                var tailDurMs = 0;
                var lastNonLiveEndPdt = 0;
                for (var i = 0; i < lines.length; i++) {
                    var line = lines[i];
                    if (line.indexOf("#EXT-X-PROGRAM-DATE-TIME:") === 0) {
                        pendingPdt = Date.parse(line.substring(25).trim()) || 0;
                    } else if (line.indexOf("EXT-X-CUE-OUT") >= 0) {
                        inCue = true;
                        tail = 0;
                        tailStart = 0;
                        tailDurMs = 0;
                    } else if (line.indexOf("EXT-X-CUE-IN") >= 0) {
                        inCue = false;
                        sawCueIn = true;
                    } else if (line.indexOf("#EXT-X-DATERANGE") === 0 && __sp_hasAdTags(line)) {
                        var a = __sp_attrs(line);
                        var start = Date.parse(a["START-DATE"] || "");
                        var dur = parseFloat(a.DURATION);
                        var pos = parseInt(a["X-TV-TWITCH-AD-POD-POSITION"], 10);
                        var len = parseInt(a["X-TV-TWITCH-AD-POD-LENGTH"], 10);
                        if (!isNaN(start)) {
                            latestAdStart = Math.max(latestAdStart, start);
                        }
                        if (!isNaN(start) && start >= latestPodStart) {
                            latestPodStart = start;
                            if (!isNaN(pos) && len > 0) {
                                podNotLast = (pos + 1) < len;
                            } else {
                                podNotLast = false;
                            }
                        }
                        if (isNaN(start) || !(dur > 0)) {
                            adUnknown = true;
                        } else {
                            adEnd = Math.max(adEnd, start + dur * 1000);
                        }
                    } else if (line.indexOf("#EXTINF") === 0) {
                        var segDurMs = (parseFloat(line.substring(8)) || 2) * 1000;
                        var nextUri = (i + 1 < lines.length) ? lines[i + 1].trim() : "";
                        var isTailLiveSeg = line.indexOf(",live") >= 0 && !inCue && !__sp_hasAdUrlPattern(nextUri);
                        var usableOverPdt = (pendingPdt > 0 && (isTailLiveSeg || Math.abs(pendingPdt - Date.now()) < 21600000))
                            ? pendingPdt
                            : 0;
                        pendingPdt = 0;
                        var segStart = usableOverPdt > 0 ? usableOverPdt : runningPdt;
                        var segEnd = segStart > 0 ? (segStart + segDurMs) : 0;
                        if (segEnd > 0) {
                            runningPdt = segEnd;
                        }
                        if (isTailLiveSeg) {
                            if (!tail) {
                                tailStart = segStart;
                            }
                            tail++;
                            tailDurMs += segDurMs;
                        } else {
                            tail = 0;
                            tailStart = 0;
                            tailDurMs = 0;
                            if (segEnd > 0) {
                                lastNonLiveEndPdt = Math.max(lastNonLiveEndPdt, segEnd);
                            }
                        }
                    }
                }
                if (inCue || podNotLast || tail < __sp_LIVE_TAIL_MIN) {
                    return false;
                }
                var actualAdSegEnd = Math.max(lastNonLiveEndPdt, (info && info.lastAdSegEndPdt) || 0);
                if (actualAdSegEnd > 0 && tailStart > 0 && tailStart < actualAdSegEnd - 250) {
                    return false;
                }
                if (!adUnknown && adEnd > 0) {
                    return tailStart > 0 &&
                        tailStart >= adEnd - 2200 &&
                        (tailStart + tailDurMs) >= adEnd + 600;
                }
                return tail >= 2 &&
                    (sawCueIn || Boolean(info && info.sawStitchedAdSegments)) &&
                    (latestAdStart <= 0 || (tailStart + tailDurMs) > latestAdStart + 3000);
            }
            // Heure (d'après Twitch) de la fin du dernier morceau d'une
            // liste : comparée entre flux de secours et flux normal, elle
            // dit de combien l'un est en avance sur l'autre.
            function __sp_listEnd(text){
                var lines = __sp_lines(text);
                var pendingPdt = 0;
                var end = 0;
                for (var i = 0; i < lines.length; i++) {
                    var line = lines[i];
                    if (line.indexOf("#EXT-X-PROGRAM-DATE-TIME:") === 0) {
                        pendingPdt = Date.parse(line.substring(25).trim()) || 0;
                    } else if (line.indexOf("#EXTINF:") === 0) {
                        if (pendingPdt) {
                            end = pendingPdt + (parseFloat(line.substring(8)) || 0) * 1000;
                        }
                        pendingPdt = 0;
                    }
                }
                return end;
            }
            function __sp_median(values){
                if (!values || !values.length) {
                    return null;
                }
                var sorted = values.slice().sort(function(a, b){
                    return a - b;
                });
                return sorted[Math.floor(sorted.length / 2)];
            }
            function __sp_endAd(info, liveBack, tl){
                var usedProxy = !!info.usedProxyInBreak;
                var endAdSegPdt = info.lastAdSegEndPdt || 0;
                var now = Date.now();
                __sp_lastEndAt = now;
                info.lastEndAt = now;
                info.postAdMinPdt = 0;
                info.postAdReloadSeen = false;
                info.postAdReloadLocked = false;
                info.adBackupMinPdt = 0;
                info.inAd = false;
                info.swapPlusBypass = false;
                info.sawStitchedAdSegments = false;
                info.lastAdSegEndPdt = 0;
                info.lastAdDeclaredEndPdt = 0;
                info.adTagGoneSince = 0;
                info.usedProxyInBreak = false;
                info.autoplayLogged = false;
                info.backupType = null;
                info.backupName = null;
                info.backupLabel = "";
                __sp_post({
                    type: "spAd",
                    channel: info.channel,
                    active: false,
                    stripping: false,
                    usedProxyInBreak: usedProxy,
                    postAdLiveCount: tl ? tl.postAdLiveCount : 0,
                    postAdLiveDurSec: tl ? tl.postAdLiveDurSec : 0,
                    confirmedPostAdLiveDurSec: tl ? (tl.confirmedPostAdLiveDurSec || 0) : 0,
                    postAdLiveStartPdt: tl ? tl.postAdLiveStartPdt : 0,
                    lastAdSegEndPdt: endAdSegPdt,
                    mainEndPdt: tl ? tl.mainEndPdt : 0,
                    prefetchEndPdt: tl ? (tl.prefetchEndPdt || tl.mainEndPdt) : 0,
                    confirmedMainEndPdt: tl ? (tl.confirmedMainEndPdt || 0) : 0,
                    serverTimeMs: tl ? (tl.serverTimeMs || 0) : 0
                });
                if (!usedProxy) {
                    __tp_postLog("info",
                        "🛡️ Fin de la pub sur " + info.channel + " (" +
                        Math.round((now - info.adStart) / 1000) + " s) : retour sans relance sur le vrai direct" +
                        (liveBack ? " dès le retour des segments live" : ""));
                    return;
                }
                info.lastReload = now;
                __tp_postLog("info",
                    "🛡️ Fin de la pub (proxy temporaire) sur " + info.channel + " (" +
                    Math.round((now - info.adStart) / 1000) + " s) : relance sur Twitch direct");
                __sp_post({ type: "spPlayer", action: "reload", afterAd: true, hard: true, channel: info.channel, edgeGap: __sp_median(info.edgeGaps) });
            }
            function __sp_stripMafOnly(text){
                if (!/twitch-maf-ad|X-TTV-MAF-AD/i.test(text)) {
                    return text;
                }
                var mafLines = __sp_lines(text);
                var mafOut = [];
                for (var mi = 0; mi < mafLines.length; mi++) {
                    var ml = mafLines[mi];
                    if (ml.indexOf("#EXT-X-DATERANGE") === 0 && /twitch-maf-ad|X-TTV-MAF-AD/i.test(ml)) {
                        continue;
                    }
                    mafOut.push(ml);
                }
                return mafOut.join(__sp_NL);
            }
            async function __sp_processMedia(url, text, info){
                info.lastSeenAt = Date.now();
                if (__sp_reloaded) {
                    __sp_reloaded = false;
                    info.lastReload = Date.now();
                    if (info.lastEndAt && (Date.now() - info.lastEndAt) < 10000) {
                        info.postAdReloadSeen = true;
                    }
                }
                var marked = __sp_hasAdTags(text);
                if (marked && __sp_adOver(text, info)) {
                    var overTl = __sp_inspectTimeline(url, text, info);
                    var wasUsingProxy = !!info.usedProxyInBreak;
                    var wasInAd = !!info.inAd;
                    if (info.inAd) {
                        __sp_endAd(info, true, overTl);
                    }
                    // Ouverture / F5 pile en fin de coupure pub (segments de pub encore en tête de la
                    // fenêtre glissante mais déjà suivis des segments ,live) : on coupe ce préfixe
                    // obsolète via __sp_cleanAfter pour démarrer directement sur le direct sans discontinuité.
                    if (!wasInAd && !(info.cleanPollsSeen > 0) && !(info.lastEndAt > 0)) {
                        var coldNow = Date.now();
                        info.lastEndAt = coldNow;
                        info.lastReload = coldNow;
                        info.postAdReloadSeen = true;
                    }
                    if (wasUsingProxy || (info.lastReload && info.lastEndAt && Math.abs(info.lastReload - info.lastEndAt) < 2000 && (Date.now() - info.lastEndAt) < 45000)) {
                        return __sp_cleanAfter(text, info);
                    }
                    return __sp_stripAdMetaKeepStream(text, info);
                }
                if (marked) {
                    var tl = __sp_inspectTimeline(url, text, info);
                    var explicitPreroll = /X-TV-TWITCH-AD-ROLL-TYPE="PREROLL"/i.test(text);
                    info.midroll = (text.indexOf('"MIDROLL"') >= 0 || text.indexOf('"midroll"') >= 0) ||
                        (!explicitPreroll && tl.preAdLiveCount > 0);
                    if (!info.inAd) {
                        info.inAd = true;
                        info.adStart = Date.now();
                        var podLenMatch = text.match(/X-TV-TWITCH-AD-POD-LENGTH="([0-9]+)"/);
                        info.podLength = podLenMatch ? Math.max(1, parseInt(podLenMatch[1], 10)) : 1;
                        info.backupType = null;
                        info.backupName = null;
                        info.backupLabel = "";
                        info.usedProxyInBreak = false;
                        info.autoplayLogged = false;
                        info.sawStitchedAdSegments = false;
                        info.lastAdSegEndPdt = 0;
                        info.lastAdDeclaredEndPdt = 0;
                        info.adTagGoneSince = 0;
                        info.adIdsSeen = {};
                        info.adTimes = {};
                        info.edgeGaps = [];
                        info.adBackupMinPdt = 0;
                        __tp_postLog("warn",
                            "🛡️ Pub " + (info.midroll ? "en cours de stream" : "de début de stream") +
                            " sur " + info.channel + " : bascule sans relance sur le lecteur autoplay sans pub");
                    }
                    if (tl.hasAdSegments) {
                        info.sawStitchedAdSegments = true;
                    }
                    info.adTagGoneSince = 0;
                    __sp_logAdInfo(info, text);
                    var pod = __sp_podInfo(info, text);
                    // Pub annoncée par #EXT-X-DATERANGE avant l'arrivée du 1er segment cousu (typiquement ~2 s
                    // d'avance sur les midrolls) : on pré-démarre silencieusement le lecteur autoplay en coulisse
                    // (invisible et muet) sans couper le vrai direct, afin qu'il soit déjà chaud et aligné dès le
                    // premier segment de pub (0 image de pub à l'entrée).
                    if (!tl.hasAdSegments && !info.sawStitchedAdSegments && !__sp_proxyAds()) {
                        __sp_post({
                            type: "spAd",
                            channel: info.channel,
                            active: true,
                            midroll: info.midroll,
                            csaiOnly: true,
                            useAutoplayOverlay: false,
                            prewarmAutoplay: true,
                            stripping: false,
                            searching: false,
                            backupType: "site",
                            quality: "",
                            pod: pod,
                            preAdLiveCount: tl.preAdLiveCount,
                            preAdLiveDurSec: tl.preAdLiveDurSec,
                            lastPreAdLiveEndPdt: tl.lastPreAdLiveEndPdt,
                            adStartPdt: tl.adStartPdt || 0,
                            adSegDurSec: 0,
                            mainEndPdt: tl.mainEndPdt,
                            serverTimeMs: tl.serverTimeMs || 0
                        });
                        return __sp_stripAdMetaKeepStream(text, info);
                    }
                    // Mode Proxy avec « Proxys uniquement pour les pubs » : essai des proxys d'abord
                    var current = info.urls[url];
                    if (__sp_proxyAds() && current && !__sp_isHevc(current.codecs)) {
                        var viaProxy = await __sp_findProxyBackup(info, current, false);
                        if (!info.inAd) {
                            return __sp_stripAdMetaKeepStream(text, info);
                        }
                        if (viaProxy && viaProxy.text) {
                            info.usedProxyInBreak = true;
                            var mainEnd = __sp_listEnd(text);
                            var backupEnd = __sp_listEnd(viaProxy.text);
                            if (mainEnd && backupEnd) {
                                info.edgeGaps.push(backupEnd - mainEnd);
                                if (info.edgeGaps.length > 20) {
                                    info.edgeGaps.shift();
                                }
                            }
                            if (info.backupType !== "proxy" || info.backupName !== viaProxy.proxyName) {
                                info.backupType = "proxy";
                                info.backupName = viaProxy.proxyName;
                                info.backupLabel = viaProxy.label || "";
                                __tp_postLog("success",
                                    "🛡️ Pub bloquée sur " + info.channel + " : flux du proxy " +
                                    viaProxy.proxyName + (viaProxy.label ? " (" + viaProxy.label + ")" : "") +
                                    " le temps de la coupure");
                            }
                            __sp_post({
                                type: "spAd",
                                channel: info.channel,
                                active: true,
                                midroll: info.midroll,
                                useAutoplayOverlay: false,
                                stripping: false,
                                searching: false,
                                backupType: "proxy",
                                quality: viaProxy.label || "",
                                pod: pod
                            });
                            return __sp_stripAdMetaKeepStream(__sp_trimToLiveEdge(viaProxy.text, 3, info));
                        }
                    }
                    // Mode Adblock (ou repli 403 des proxys) : le vrai direct reste intact
                    // en arrière-plan pendant que la page affiche le lecteur autoplay sans pub.
                    if (!info.autoplayLogged) {
                        info.autoplayLogged = true;
                        info.backupType = "autoplay";
                        __tp_postLog("success",
                            "🛡️ Pub bloquée sur " + info.channel +
                            " : lecteur autoplay sans pub actif (vrai direct conservé intact sans relance)");
                    }
                    __sp_post({
                        type: "spAd",
                        channel: info.channel,
                        active: true,
                        midroll: info.midroll,
                        useAutoplayOverlay: true,
                        stripping: false,
                        searching: false,
                        backupType: "autoplay",
                        quality: "",
                        pod: pod,
                        preAdLiveCount: tl.preAdLiveCount,
                        preAdLiveDurSec: tl.preAdLiveDurSec,
                        lastPreAdLiveEndPdt: tl.lastPreAdLiveEndPdt,
                        adStartPdt: tl.adStartPdt || 0,
                        adSegDurSec: tl.adSegDurSec || 0,
                        postAdLiveCount: tl.postAdLiveCount,
                        postAdLiveDurSec: tl.postAdLiveDurSec,
                        confirmedPostAdLiveDurSec: tl.confirmedPostAdLiveDurSec || 0,
                        postAdLiveStartPdt: tl.postAdLiveStartPdt,
                        mainEndPdt: tl.mainEndPdt,
                        serverTimeMs: tl.serverTimeMs || 0
                    });
                    return __sp_stripAdMetaKeepStream(text, info);
                } else {
                    if (info.inAd) {
                        var endTl = __sp_inspectTimeline(url, text, info);
                        if (endTl.hasAdSegments) {
                            info.sawStitchedAdSegments = true;
                        }
                        var waitMoreLiveAfterRollOff = Boolean(
                            !info.usedProxyInBreak &&
                            (endTl.hasAdSegments || (
                                info.sawStitchedAdSegments &&
                                endTl.postAdLiveCount > 0 &&
                                endTl.postAdLiveCount < __sp_LIVE_TAIL_MIN &&
                                (!info.adTagGoneSince || (Date.now() - info.adTagGoneSince) < 6000)
                            ))
                        );
                        if (waitMoreLiveAfterRollOff) {
                            if (!info.adTagGoneSince) {
                                info.adTagGoneSince = Date.now();
                            }
                            __sp_post({
                                type: "spAd",
                                channel: info.channel,
                                active: true,
                                midroll: info.midroll,
                                useAutoplayOverlay: true,
                                stripping: false,
                                searching: false,
                                backupType: "autoplay",
                                quality: "",
                                preAdLiveCount: endTl.preAdLiveCount,
                                preAdLiveDurSec: endTl.preAdLiveDurSec,
                                lastPreAdLiveEndPdt: endTl.lastPreAdLiveEndPdt,
                                postAdLiveCount: endTl.postAdLiveCount,
                                postAdLiveDurSec: endTl.postAdLiveDurSec,
                                confirmedPostAdLiveDurSec: endTl.confirmedPostAdLiveDurSec || 0,
                                postAdLiveStartPdt: endTl.postAdLiveStartPdt,
                                mainEndPdt: endTl.mainEndPdt,
                                serverTimeMs: endTl.serverTimeMs || 0
                            });
                            return __sp_stripAdMetaKeepStream(text, info);
                        }
                        var hadProxy = !!info.usedProxyInBreak;
                        __sp_endAd(info, false, endTl);
                        if (hadProxy) {
                            return __sp_cleanAfter(text, info);
                        }
                    } else if (info.lastReload && info.lastEndAt && Math.abs(info.lastReload - info.lastEndAt) < 2000 && (Date.now() - info.lastEndAt) < 45000) {
                        return __sp_cleanAfter(text, info);
                    } else {
                        info.cleanPollsSeen = (info.cleanPollsSeen || 0) + 1;
                        __sp_inspectTimeline(url, text, info);
                    }
                    return __sp_stripMafOnly(text);
                }
            }
            // ============================================================
            // SWAP+ (OMBRE CONTINUE — PORTAGE DE TvShadowAdblock / XtraPlus)
            // ============================================================
            // Maintient une session ombre anonyme par chaîne active, intercepte
            // uniquement les playlists .m3u8 live (jamais les segments ni les VOD),
            // classe les segments et joint les segments propres de l'ombre dans une
            // fenêtre de continuité monotone (#EXT-X-MEDIA-SEQUENCE et
            // #EXT-X-DISCONTINUITY-SEQUENCE) avec alignement prioritaire par URI
            // d'origine (/v1/segment/) et bascule auto sur Swap classique en secours.
            var __vsp_BASE_WINDOW = 14;
            var __vsp_MAX_WINDOW = 24;
            var __vsp_MAX_INGEST = 3;
            var __vsp_MAX_EVICT = 3;
            var __vsp_SEEN_LIMIT = 600;
            var __vsp_PREROLL_WAIT_MS = 3000;
            var __vsp_MIDROLL_WAIT_MS = 2200;
            var __vsp_REFRESH_IDLE_MS = 4000;
            var __vsp_REFRESH_HOT_MS = 1000;
            var __vsp_STALE_ON_AD_MS = 800;
            var __vsp_FAST_REFRESH_TIMEOUT_MS = 1200;
            var __vsp_HOT_WINDOW_MS = 90000;
            var __vsp_SHADOW_MAX_AGE_MS = 15000;
            var __vsp_LEAVE_TTL_MS = 120000;
            var __vsp_MASTER_MAX_AGE_MS = 480000;
            var __vsp_REQ_TIMEOUT_MS = 4000;
            var __vsp_CLEAN_STREAK_RETURN = 3;
            var __vsp_MAX_HOLD_PASSES = 3;
            var __vsp_CLIENT_ID = "kimne78kx3ncx6brgo4mv6wki5h1ko";
            var __vsp_ANDROID_CLIENT_ID = "kd1unb4b3q4t58fwlpcbzcbnm76a8fp";
            var __vsp_HD_SHADOW_TYPES = [
                { platform: "web",     playerType: "frontpage", label: "frontpage" },
                { platform: "web",     playerType: "popout",    label: "popout" },
                { platform: "android", playerType: "frontpage", label: "android/frontpage" },
                { platform: "android", playerType: "popout",    label: "android/popout" },
                { platform: "web",     playerType: "embed",     label: "embed" }
            ];
            var __vsp_SD_SHADOW_TYPES = [
                { platform: "web",     playerType: "thunderdome",        label: "thunderdome" },
                { platform: "android", playerType: "autoplay",           label: "autoplay" },
                { platform: "web",     playerType: "picture-by-picture", label: "picture-by-picture" }
            ];
            var __vsp_SHADOW_TYPES = __vsp_HD_SHADOW_TYPES.concat(__vsp_SD_SHADOW_TYPES);
            var __vsp_BRAND_AD_RE = /^[A-Za-z][\\w .-]{0,40}\\|[\\w-]{4,}$/;
            var __vsp_NUMERIC_AD_RE = /^\\d{6,}$/;
            var __vsp_STRONG_AD_ID_RE = /ID="(?:stitched-ad|ad-|preroll-|midroll-)/i;
            var __vsp_channels = {};
            var __vsp_variantChannel = {};
            var __vsp_variantMeta = {};
            var __vsp_activeChannel = null;

            function __vsp_on(){
                return !!(__tp_config &&
                    __tp_config.proxiesEnabled === false &&
                    !__tp_config.experimentalVodAdblock &&
                    __tp_config.swapPlus === true);
            }
            function __vsp_isVodUrl(url){
                if (!url) return true;
                var l = String(url).toLowerCase();
                return l.indexOf("/vod/") >= 0 ||
                    l.indexOf("highlight-") >= 0 ||
                    l.indexOf(".cloudfront.net") >= 0 ||
                    l.indexOf("vod-secure.twitch.tv") >= 0 ||
                    l.indexOf("vod-metro.twitch.tv") >= 0 ||
                    l.indexOf("vod-pop-secure.twitch.tv") >= 0 ||
                    l.indexOf("index-dvr.m3u8") >= 0 ||
                    l.indexOf("index-muted-") >= 0;
            }
            function __vsp_isVodText(text){
                if (!text) return false;
                return text.indexOf("#EXT-X-ENDLIST") >= 0 ||
                    /#EXT-X-PLAYLIST-TYPE:\\s*VOD/i.test(text);
            }
            function __vsp_codecFamily(codecs){
                if (!codecs) return "";
                var parts = String(codecs).split(",");
                for (var i = 0; i < parts.length; i++) {
                    var t = parts[i].trim().toLowerCase();
                    if (!t) continue;
                    if (t.indexOf("avc1") === 0 || t.indexOf("avc3") === 0 || t === "h264") return "avc1";
                    if (t.indexOf("hev1") === 0 || t.indexOf("hvc1") === 0 || t === "h265" || t === "hevc") return "hevc";
                    if (t.indexOf("av01") === 0 || t === "av1") return "av01";
                }
                return "";
            }
            function __vsp_resolveUrl(baseUrl, rel){
                if (!rel) return "";
                if (/^https?:\\/\\//i.test(rel)) return rel;
                try { return new URL(rel, baseUrl).href; } catch(e) {
                    var dir = String(baseUrl || "").split("?")[0];
                    var slash = dir.lastIndexOf("/");
                    return (slash >= 0 ? dir.substring(0, slash) : dir) + "/" + rel.replace(/^\\/+/, "");
                }
            }
            function __vsp_absolutizeUriAttr(line, baseUrl){
                return String(line).replace(/URI="([^"]+)"/i, function(_, u){
                    return 'URI="' + __vsp_resolveUrl(baseUrl, u) + '"';
                });
            }
            function __vsp_splitAttrs(input){
                var res = [];
                var cur = "";
                var inQ = false;
                for (var i = 0; i < input.length; i++) {
                    var ch = input.charAt(i);
                    if (ch === '"') inQ = !inQ;
                    if (ch === "," && !inQ) {
                        res.push(cur);
                        cur = "";
                    } else {
                        cur += ch;
                    }
                }
                if (cur.length) res.push(cur);
                return res;
            }
            function __vsp_parseResolution(line){
                var m = String(line).match(/RESOLUTION=(\\d+)x(\\d+)/i);
                return m ? { w: parseInt(m[1], 10) || 0, h: parseInt(m[2], 10) || 0 } : { w: 0, h: 0 };
            }
            function __vsp_isPortrait(streamInf){
                if (/IVS-GROUPS/i.test(streamInf) && /portrait/i.test(streamInf)) return true;
                var r = __vsp_parseResolution(streamInf);
                return r.w > 0 && r.h > r.w;
            }
            function __vsp_filterMasterAndExtract(masterUrl, masterText){
                var lines = __sp_lines(masterText);
                var out = [];
                var variants = [];
                for (var i = 0; i < lines.length; ) {
                    var line = lines[i];
                    var tr = line.trim();
                    if (tr.indexOf("#EXT-X-STREAM-INF:") === 0) {
                        var urlLine = (i + 1 < lines.length) ? lines[i + 1].trim() : "";
                        if (!__vsp_isPortrait(tr) && urlLine && urlLine.charAt(0) !== "#") {
                            out.push(line);
                            out.push(urlLine);
                            var absUrl = __vsp_resolveUrl(masterUrl, urlLine);
                            var res = __vsp_parseResolution(tr);
                            var bwM = tr.match(/BANDWIDTH=(\\d+)/i);
                            var codM = tr.match(/CODECS="([^"]+)"/i);
                            var fpsM = tr.match(/FRAME-RATE=([0-9]+(?:\\.[0-9]+)?)/i);
                            var codecs = codM ? codM[1].trim() : "";
                            variants.push({
                                url: absUrl,
                                width: res.w,
                                height: res.h,
                                bandwidth: bwM ? (parseInt(bwM[1], 10) || 0) : 0,
                                codecs: codecs,
                                codecFamily: __vsp_codecFamily(codecs),
                                frameRate: fpsM ? (parseFloat(fpsM[1]) || 0) : 0
                            });
                        }
                        i += 2;
                        continue;
                    }
                    if (tr.indexOf("#EXT-X-MEDIA:") === 0 && /portrait/i.test(tr)) {
                        i++;
                        continue;
                    }
                    out.push(line);
                    i++;
                }
                return { text: out.join(__sp_NL), variants: variants };
            }
            function __vsp_filterMasterToCodec(masterText, family){
                var lines = __sp_lines(masterText);
                var out = [];
                var kept = 0;
                for (var i = 0; i < lines.length; ) {
                    var line = lines[i];
                    var tr = line.trim();
                    if (tr.indexOf("#EXT-X-STREAM-INF:") === 0) {
                        var urlLine = (i + 1 < lines.length) ? lines[i + 1] : null;
                        var codM = tr.match(/CODECS="([^"]+)"/i);
                        var fam = __vsp_codecFamily(codM ? codM[1] : "");
                        if (!fam || fam === family) {
                            out.push(line);
                            if (urlLine !== null) out.push(urlLine);
                            kept++;
                        }
                        i += 2;
                        continue;
                    }
                    out.push(line);
                    i++;
                }
                return kept > 0 ? out.join(__sp_NL) : masterText;
            }
            function __vsp_parseAdDateRangeWindow(tr){
                var isAd = /stitched-ad|twitch-stitched-ad|X-TV-TWITCH-AD-/i.test(tr) || __vsp_STRONG_AD_ID_RE.test(tr);
                if (!isAd) return null;
                var attrs = __vsp_splitAttrs(tr.substring(17));
                var startMs = NaN;
                var endMs = NaN;
                var durSec = NaN;
                var plannedSec = NaN;
                for (var i = 0; i < attrs.length; i++) {
                    var eq = attrs[i].indexOf("=");
                    if (eq <= 0) continue;
                    var k = attrs[i].substring(0, eq).trim().toUpperCase();
                    var v = attrs[i].substring(eq + 1).trim().replace(/^"|"$/g, "");
                    if (k === "START-DATE") startMs = Date.parse(v);
                    else if (k === "END-DATE") endMs = Date.parse(v);
                    else if (k === "DURATION") durSec = parseFloat(v);
                    else if (k === "PLANNED-DURATION") plannedSec = parseFloat(v);
                }
                if (isNaN(startMs)) return null;
                var end = !isNaN(endMs)
                    ? endMs
                    : (durSec > 0
                        ? startMs + Math.round(durSec * 1000)
                        : (plannedSec > 0 ? startMs + Math.round(plannedSec * 1000) : NaN));
                return (!isNaN(end) && end > startMs) ? [startMs, end] : null;
            }
            function __vsp_isSegmentScopedTag(tr){
                return tr.indexOf("#EXTINF:") === 0 ||
                    (tr.indexOf("#EXT-X-DISCONTINUITY") === 0 && tr.indexOf("#EXT-X-DISCONTINUITY-SEQUENCE") !== 0) ||
                    tr.indexOf("#EXT-X-PROGRAM-DATE-TIME:") === 0 ||
                    tr.indexOf("#EXT-X-KEY:") === 0 ||
                    tr.indexOf("#EXT-X-MAP:") === 0 ||
                    tr.indexOf("#EXT-X-BYTERANGE:") === 0;
            }
            function __vsp_cleanHeaderLine(raw){
                var tr = raw.trim();
                if (
                    tr.indexOf("#EXT-X-START") === 0 ||
                    tr.indexOf("#EXT-X-SKIP") === 0 ||
                    tr.indexOf("#EXT-X-SERVER-CONTROL") === 0 ||
                    tr.indexOf("#EXT-X-PART-INF") === 0 ||
                    tr.indexOf("#EXT-X-PART:") === 0 ||
                    tr.indexOf("#EXT-X-PRELOAD-HINT") === 0 ||
                    tr.indexOf("#EXT-X-RENDITION-REPORT") === 0 ||
                    /^#EXT-X-(?:SCTE35|CUE-OUT|CUE-OUT-CONT|CUE-IN)/i.test(tr)
                ) {
                    return null;
                }
                if (tr.indexOf("#EXT-X-DATERANGE:") === 0) {
                    if (/stitched-ad|twitch-stitched-ad|X-TV-TWITCH-AD-|twitch-maf-ad|X-TTV-MAF-AD/i.test(tr) || __vsp_STRONG_AD_ID_RE.test(tr)) {
                        return null;
                    }
                }
                var out = raw;
                if (/SUPPRESS="true"/i.test(out)) {
                    out = out.replace(/SUPPRESS="true"/ig, 'SUPPRESS="false"');
                }
                if (/DATA-ID="SUPPRESS"/i.test(out) && /VALUE="true"/i.test(out)) {
                    out = out.replace(/VALUE="true"/ig, 'VALUE="false"');
                }
                if (/X-TV-TWITCH-STREAM-SOURCE/i.test(out)) {
                    out = out.replace(/X-TV-TWITCH-STREAM-SOURCE="[^"]+"/ig, 'X-TV-TWITCH-STREAM-SOURCE="live"');
                }
                return out;
            }
            function __vsp_disableDeltaSkipping(text){
                if (!/CAN-SKIP-UNTIL|CAN-SKIP-DATERANGES/i.test(text)) return text;
                var lines = __sp_lines(text);
                var out = [];
                for (var i = 0; i < lines.length; i++) {
                    var tr = lines[i].trim();
                    if (/^#EXT-X-SERVER-CONTROL:/i.test(tr)) {
                        var attrs = __vsp_splitAttrs(tr.substring(22));
                        var kept = [];
                        for (var a = 0; a < attrs.length; a++) {
                            var k = attrs[a].split("=")[0].trim().toUpperCase();
                            if (k !== "CAN-SKIP-UNTIL" && k !== "CAN-SKIP-DATERANGES") kept.push(attrs[a]);
                        }
                        if (kept.length) out.push("#EXT-X-SERVER-CONTROL:" + kept.join(","));
                    } else {
                        out.push(lines[i]);
                    }
                }
                return out.join(__sp_NL);
            }
            function __vsp_hasAdUri(uri){
                var l = String(uri || "").toLowerCase();
                return l.indexOf("/stitched/") >= 0 ||
                    l.indexOf("amazon-adsystem") >= 0 ||
                    l.indexOf("/ad/") >= 0 ||
                    l.indexOf("/ads/") >= 0 ||
                    l.indexOf("adsegment") >= 0 ||
                    l.indexOf("/adsquared/") >= 0 ||
                    l.indexOf("/_404/") >= 0 ||
                    l.indexOf("/processing") >= 0;
            }
            function __vsp_classifySegment(title, uri, tags, streamSourceNotLive, inAdDateRange){
                var t = String(title || "").trim();
                var strongContent = t.toLowerCase() === "live";
                var prefix = t.split("|")[0].trim().toLowerCase();
                var knownBrand = prefix === "amazon" || prefix === "adform" || prefix === "dcm";
                var strongAd = Boolean(inAdDateRange || knownBrand || __vsp_BRAND_AD_RE.test(t));
                if (!strongAd && tags && tags.length) {
                    for (var i = 0; i < tags.length; i++) {
                        var tg = tags[i];
                        if (/twitch-stitched-ad|stitched-ad|twitch-ad-quartile|X-TV-TWITCH-AD-/i.test(tg) || __vsp_STRONG_AD_ID_RE.test(tg)) {
                            strongAd = true;
                            break;
                        }
                    }
                }
                var mediumAd = Boolean(
                    __vsp_NUMERIC_AD_RE.test(t) ||
                    __vsp_hasAdUri(uri) ||
                    (streamSourceNotLive && !strongContent)
                );
                if (strongAd) return "ad";
                if (strongContent) return "content";
                if (mediumAd) return "ad";
                return "unknown";
            }
            function __vsp_parseMedia(playlistUrl, text){
                if (text.indexOf("#EXT-X-STREAM-INF:") >= 0) {
                    return { verdict: "master", headerLines: [], mediaSequence: 0, discontinuitySequence: 0, segments: [], prefetchLines: [], activeMapLine: null, prefetchAdCount: 0, hasPrefetchAd: false, hasActiveAdAtLiveEdge: false };
                }
                var lines = __sp_lines(text);
                var headerLines = [];
                var prefetchLines = [];
                var segments = [];
                var mediaSeq = 0;
                var discSeq = 0;
                var streamSourceNotLive = false;
                var activeMapLine = null;
                var activeKeyLine = null;
                var inSegments = false;
                var curDur = 2.0;
                var curTitle = "";
                var curPdtIso = null;
                var curPdtMs = null;
                var curByteRange = null;
                var curTags = [];
                var lastPdtMs = null;
                var elapsedSincePdtMs = 0;
                var adRanges = [];
                var i;
                for (i = 0; i < lines.length; i++) {
                    var t1 = lines[i].trim();
                    if (t1.indexOf("#EXT-X-DATERANGE:") === 0) {
                        var w1 = __vsp_parseAdDateRangeWindow(t1);
                        if (w1) adRanges.push(w1);
                    }
                }
                function inRange(pdtMs, midMs){
                    if (pdtMs === null) return false;
                    for (var r = 0; r < adRanges.length; r++) {
                        var st = adRanges[r][0], en = adRanges[r][1];
                        if ((pdtMs >= st && pdtMs < en) || (midMs !== null && midMs >= st && midMs < en)) return true;
                    }
                    return false;
                }
                var prefetchAdCount = 0;
                for (i = 0; i < lines.length; i++) {
                    var raw = lines[i];
                    var tr = raw.trim();
                    if (!tr) continue;
                    if (tr.indexOf("#EXT-X-TWITCH-PREFETCH:") === 0) {
                        var pfUri = tr.substring(23).trim();
                        if (pfUri) {
                            var absPf = __vsp_resolveUrl(playlistUrl, pfUri);
                            var pfPdt = lastPdtMs !== null ? (lastPdtMs + Math.round(elapsedSincePdtMs)) : null;
                            elapsedSincePdtMs += 2000;
                            var pfMid = pfPdt !== null ? (pfPdt + 1000) : null;
                            if (inRange(pfPdt, pfMid) || __vsp_hasAdUri(absPf)) {
                                prefetchAdCount++;
                            }
                            prefetchLines.push("#EXT-X-TWITCH-PREFETCH:" + absPf);
                        }
                        continue;
                    }
                    if (/X-TV-TWITCH-STREAM-SOURCE/i.test(tr)) {
                        streamSourceNotLive = !/X-TV-TWITCH-STREAM-SOURCE="?live"?/i.test(tr);
                    }
                    if (!inSegments && !__vsp_isSegmentScopedTag(tr)) {
                        if (tr.indexOf("#EXT-X-MEDIA-SEQUENCE:") === 0) {
                            mediaSeq = parseInt(tr.substring(22).trim(), 10) || 0;
                        } else if (tr.indexOf("#EXT-X-DISCONTINUITY-SEQUENCE:") === 0) {
                            discSeq = parseInt(tr.substring(30).trim(), 10) || 0;
                        } else if (tr.indexOf("#EXT-X-START") !== 0 && tr.indexOf("#EXT-X-SKIP:") !== 0) {
                            var cleanedH = __vsp_cleanHeaderLine(raw);
                            if (cleanedH !== null) headerLines.push(cleanedH);
                        }
                        continue;
                    }
                    inSegments = true;
                    if (tr.charAt(0) === "#") {
                        if (tr.indexOf("#EXTINF:") === 0) {
                            var after = tr.substring(8);
                            var cIdx = after.indexOf(",");
                            if (cIdx >= 0) {
                                var dParsed = parseFloat(after.substring(0, cIdx).trim());
                                curDur = dParsed > 0 ? dParsed : 2.0;
                                curTitle = after.substring(cIdx + 1).trim();
                            } else {
                                var dOnly = parseFloat(after.trim());
                                curDur = dOnly > 0 ? dOnly : 2.0;
                                curTitle = "";
                            }
                        } else if (tr.indexOf("#EXT-X-PROGRAM-DATE-TIME:") === 0) {
                            var iso = tr.substring(25).trim();
                            curPdtIso = iso;
                            var pMs = Date.parse(iso);
                            if (!isNaN(pMs)) {
                                curPdtMs = pMs;
                                lastPdtMs = pMs;
                                elapsedSincePdtMs = 0;
                            }
                        } else if (tr.indexOf("#EXT-X-MAP:") === 0) {
                            activeMapLine = __vsp_absolutizeUriAttr(tr, playlistUrl);
                            curTags.push(activeMapLine);
                        } else if (tr.indexOf("#EXT-X-KEY:") === 0) {
                            activeKeyLine = __vsp_absolutizeUriAttr(tr, playlistUrl);
                            curTags.push(activeKeyLine);
                        } else if (tr.indexOf("#EXT-X-BYTERANGE:") === 0) {
                            curByteRange = tr;
                        } else if (
                            tr.indexOf("#EXT-X-PART:") !== 0 &&
                            tr.indexOf("#EXT-X-PRELOAD-HINT:") !== 0 &&
                            tr.indexOf("#EXT-X-RENDITION-REPORT:") !== 0 &&
                            tr.indexOf("#EXT-X-SKIP:") !== 0
                        ) {
                            curTags.push(tr);
                        }
                    } else {
                        var absUri = __vsp_resolveUrl(playlistUrl, tr);
                        var segPdt = curPdtMs !== null ? curPdtMs : (lastPdtMs !== null ? (lastPdtMs + Math.round(elapsedSincePdtMs)) : null);
                        var segDurMs = Math.max(1, Math.round(curDur * 1000));
                        elapsedSincePdtMs += curDur * 1000;
                        var segMid = segPdt !== null ? (segPdt + Math.floor(segDurMs / 2)) : null;
                        var segClass = __vsp_classifySegment(curTitle, absUri, curTags, streamSourceNotLive, inRange(segPdt, segMid));
                        segments.push({
                            uri: absUri,
                            durationSec: curDur,
                            title: curTitle,
                            pdtIso: curPdtIso,
                            pdtMs: segPdt,
                            mapLine: activeMapLine,
                            keyLine: activeKeyLine,
                            byteRangeLine: curByteRange,
                            attachedTags: curTags.slice(),
                            classification: segClass
                        });
                        curDur = 2.0;
                        curTitle = "";
                        curPdtIso = null;
                        curPdtMs = null;
                        curByteRange = null;
                        curTags = [];
                    }
                }
                var adCount = 0;
                for (i = 0; i < segments.length; i++) {
                    if (segments[i].classification === "ad") adCount++;
                }
                var verdict = !segments.length
                    ? "empty"
                    : (adCount === 0 ? "clean" : (adCount === segments.length ? "full-ad" : "partial-ad"));
                var lastSeg = segments.length ? segments[segments.length - 1] : null;
                var hasPrefetchAd = prefetchAdCount > 0;
                var hasActiveAdAtLiveEdge = hasPrefetchAd ||
                    verdict === "full-ad" ||
                    (verdict === "partial-ad" && lastSeg && lastSeg.classification === "ad");
                return {
                    verdict: verdict,
                    headerLines: headerLines,
                    mediaSequence: mediaSeq,
                    discontinuitySequence: discSeq,
                    segments: segments,
                    prefetchLines: prefetchLines,
                    activeMapLine: activeMapLine,
                    prefetchAdCount: prefetchAdCount,
                    hasPrefetchAd: hasPrefetchAd,
                    hasActiveAdAtLiveEdge: hasActiveAdAtLiveEdge,
                    cleanTailOnly: function(){
                        var lastAdIdx = -1;
                        for (var k = segments.length - 1; k >= 0; k--) {
                            if (segments[k].classification === "ad") { lastAdIdx = k; break; }
                        }
                        if (lastAdIdx < 0) return this;
                        var tail = segments.slice(lastAdIdx + 1);
                        return {
                            verdict: tail.length ? "clean" : "empty",
                            headerLines: headerLines,
                            mediaSequence: mediaSeq + lastAdIdx + 1,
                            discontinuitySequence: discSeq,
                            segments: tail,
                            prefetchLines: [],
                            activeMapLine: activeMapLine,
                            prefetchAdCount: 0,
                            hasPrefetchAd: false,
                            hasActiveAdAtLiveEdge: false
                        };
                    }
                };
            }
            function __vsp_segUriKey(uri){
                var clean = String(uri || "").trim().split("?")[0];
                var idx = clean.indexOf("/v1/segment/");
                return idx >= 0 ? ("seg:" + clean.substring(idx + 12)) : ("uri:" + clean);
            }
            function __vsp_segIdKey(seg){
                return seg.pdtMs !== null ? ("pdt:" + seg.pdtMs) : __vsp_segUriKey(seg.uri);
            }
            function __vsp_buildCleanSeedSegments(snap){
                if (!snap || !snap.prefetchLines || !snap.prefetchLines.length || snap.prefetchAdCount > 0 || !snap.segments.length) {
                    return snap ? snap.segments : [];
                }
                var out = snap.segments.slice();
                var last = snap.segments[snap.segments.length - 1];
                var nextPdt = last.pdtMs !== null ? (last.pdtMs + Math.max(1, Math.round(last.durationSec * 1000))) : null;
                for (var i = 0; i < snap.prefetchLines.length; i++) {
                    var pfUri = snap.prefetchLines[i].substring(23).trim();
                    if (!pfUri || __vsp_hasAdUri(pfUri)) break;
                    out.push({
                        uri: pfUri,
                        durationSec: 2.0,
                        title: "live",
                        pdtIso: nextPdt !== null ? new Date(nextPdt).toISOString() : null,
                        pdtMs: nextPdt,
                        mapLine: snap.activeMapLine || last.mapLine,
                        keyLine: last.keyLine,
                        byteRangeLine: null,
                        attachedTags: [],
                        classification: "content"
                    });
                    if (nextPdt !== null) nextPdt += 2000;
                }
                return out;
            }
            function __vsp_createWindow(){
                var w = {
                    items: [],
                    seenOrder: [],
                    seenSet: {},
                    seenUriOrder: [],
                    seenUriSet: {},
                    seenPdtMs: [],
                    mediaSequence: -1,
                    discontinuitySequence: 0,
                    activeSourceId: null,
                    currentWindowLimit: __vsp_BASE_WINDOW,
                    hasSeenContent: false,
                    consecutiveCleanPrimary: 0,
                    consecutiveHoldPasses: 0,
                    spliceCount: 0,
                    lastServedStartMs: null,
                    lastServedEndMs: null,
                    lastVariantUrl: null,
                    lastCleanSnapshot: null,
                    lastEmittedFloor: null
                };
                w.reset = function(){
                    w.items = [];
                    w.seenOrder = [];
                    w.seenSet = {};
                    w.seenUriOrder = [];
                    w.seenUriSet = {};
                    w.seenPdtMs = [];
                    w.mediaSequence = -1;
                    w.discontinuitySequence = 0;
                    w.activeSourceId = null;
                    w.currentWindowLimit = __vsp_BASE_WINDOW;
                    w.hasSeenContent = false;
                    w.consecutiveCleanPrimary = 0;
                    w.consecutiveHoldPasses = 0;
                    w.spliceCount = 0;
                    w.lastServedStartMs = null;
                    w.lastServedEndMs = null;
                    w.lastVariantUrl = null;
                    w.lastCleanSnapshot = null;
                    w.lastEmittedFloor = null;
                };
                w.isEmpty = function(){ return w.items.length === 0; };
                w.noteHoldPass = function(isHold){
                    w.consecutiveHoldPasses = isHold ? (w.consecutiveHoldPasses + 1) : 0;
                    return w.consecutiveHoldPasses;
                };
                w.noteCleanPrimary = function(isClean){
                    w.consecutiveCleanPrimary = isClean ? (w.consecutiveCleanPrimary + 1) : 0;
                };
                w.recordCleanSnapshot = function(parsed){
                    w.lastCleanSnapshot = parsed;
                    w.hasSeenContent = true;
                    w.consecutiveCleanPrimary++;
                };
                w.isAlreadySeen = function(seg){
                    if (w.seenUriSet[__vsp_segUriKey(seg.uri)]) return true;
                    var key = __vsp_segIdKey(seg);
                    if (w.seenSet[key]) return true;
                    if (seg.pdtMs === null) return false;
                    var thresh = Math.max(450, Math.round(seg.durationSec * 1000 * 0.45));
                    for (var i = 0; i < w.seenPdtMs.length; i++) {
                        var rec = w.seenPdtMs[i];
                        var tol = Math.min(thresh, Math.max(450, Math.round(rec[1] * 0.45)));
                        if (Math.abs(seg.pdtMs - rec[0]) <= tol) return true;
                    }
                    return false;
                };
                w.markSeen = function(seg){
                    var uKey = __vsp_segUriKey(seg.uri);
                    if (!w.seenUriSet[uKey]) {
                        w.seenUriSet[uKey] = true;
                        w.seenUriOrder.push(uKey);
                        if (w.seenUriOrder.length > __vsp_SEEN_LIMIT) {
                            delete w.seenUriSet[w.seenUriOrder.shift()];
                        }
                    }
                    var k = __vsp_segIdKey(seg);
                    if (!w.seenSet[k]) {
                        w.seenSet[k] = true;
                        w.seenOrder.push(k);
                        if (w.seenOrder.length > __vsp_SEEN_LIMIT) {
                            delete w.seenSet[w.seenOrder.shift()];
                        }
                    }
                    if (seg.pdtMs !== null) {
                        w.seenPdtMs.push([seg.pdtMs, Math.max(1000, Math.round(seg.durationSec * 1000))]);
                        if (w.seenPdtMs.length > __vsp_SEEN_LIMIT) {
                            w.seenPdtMs.shift();
                        }
                    }
                };
                w.onQualitySwitch = function(newVariantUrl, incoming){
                    if (w.lastVariantUrl && w.lastVariantUrl !== newVariantUrl) {
                        w.lastCleanSnapshot = null;
                        if (w.items.length) {
                            var oldSeqEnd = w.mediaSequence + w.items.length;
                            var oldDiscCount = 0;
                            for (var d = 0; d < w.items.length; d++) {
                                if (w.items[d].hasDiscontinuity) oldDiscCount++;
                            }
                            var firstIn = incoming.segments.length ? incoming.segments[0] : null;
                            var matchIdx = -1;
                            if (firstIn) {
                                var fKey = __vsp_segIdKey(firstIn);
                                for (var m = 0; m < w.items.length; m++) {
                                    if (w.items[m].identityKey === fKey) { matchIdx = m; break; }
                                }
                            }
                            if (matchIdx >= 0) {
                                var droppedDisc = 0;
                                for (var j = 0; j < matchIdx; j++) {
                                    if (w.items[j].hasDiscontinuity) droppedDisc++;
                                }
                                w.mediaSequence += matchIdx;
                                w.discontinuitySequence += droppedDisc;
                            } else {
                                w.mediaSequence = oldSeqEnd;
                                w.discontinuitySequence += oldDiscCount;
                            }
                            w.items = [];
                            w.seenOrder = [];
                            w.seenSet = {};
                            w.seenUriOrder = [];
                            w.seenUriSet = {};
                            w.seenPdtMs = [];
                            w.activeSourceId = null;
                            w.lastServedStartMs = null;
                            w.lastServedEndMs = null;
                            w.currentWindowLimit = __vsp_BASE_WINDOW;
                        }
                    }
                    w.lastVariantUrl = newVariantUrl;
                };
                w.ingest = function(opts){
                    var sourceId = opts.sourceId;
                    var nonAd = [];
                    for (var i = 0; i < opts.segments.length; i++) {
                        if (opts.segments[i].classification !== "ad") nonAd.push(opts.segments[i]);
                    }
                    if (!nonAd.length) return { insertedCount: 0, spliceEvent: null };
                    w.hasSeenContent = true;
                    var firstPass = w.mediaSequence < 0;
                    if (firstPass) {
                        w.mediaSequence = Math.max(0, opts.sourceMediaSequence || 0);
                        w.discontinuitySequence = Math.max(0, opts.sourceDiscontinuitySequence || 0);
                    }
                    var prevSource = w.activeSourceId;
                    var sourceChanged = Boolean(prevSource && prevSource !== sourceId);
                    var prevLastStartMs = w.lastServedStartMs;
                    var prevLastEndMs = w.lastServedEndMs;
                    var prevLastSeq = (w.items.length && w.mediaSequence >= 0) ? (w.mediaSequence + w.items.length - 1) : -1;

                    var lastWinTail = w.items.length ? w.items[w.items.length - 1] : null;
                    var lastWinUriKey = lastWinTail ? __vsp_segUriKey(lastWinTail.uri) : null;
                    var lastSeenUriIdx = -1;
                    if (!firstPass && sourceChanged) {
                        for (i = 0; i < nonAd.length; i++) {
                            if (w.seenUriSet[__vsp_segUriKey(nonAd[i].uri)]) {
                                lastSeenUriIdx = i;
                            }
                        }
                    }
                    var uriAnchoredToTail = Boolean(
                        lastSeenUriIdx >= 0 &&
                        lastWinUriKey &&
                        __vsp_segUriKey(nonAd[lastSeenUriIdx].uri) === lastWinUriKey
                    );
                    var fresh = [];
                    var rejectedByPdt = [];
                    var clockResetReanchor = false;
                    if (lastSeenUriIdx >= 0) {
                        for (i = lastSeenUriIdx + 1; i < nonAd.length; i++) {
                            var segU = nonAd[i];
                            if (w.seenUriSet[__vsp_segUriKey(segU.uri)]) continue;
                            // Empêche tout rollback temporel (Δ = -2s / -4s / -6s) lorsque
                            // les derniers segments d'une ombre ont eu des URI réécrites
                            // autour d'une coupure pub : n'accepter que des segments >= prevLastEndMs.
                            if (!firstPass && prevLastEndMs !== null && segU.pdtMs !== null) {
                                var segUDurMs = Math.max(1000, Math.round(segU.durationSec * 1000));
                                var tolUMs = Math.max(450, Math.round(segUDurMs * 0.45));
                                if (segU.pdtMs < prevLastEndMs - tolUMs) {
                                    w.markSeen(segU);
                                    continue;
                                }
                            }
                            if (!firstPass && sourceChanged && prevSource && prevSource.indexOf("shadow@") === 0 && sourceId.indexOf("shadow@") === 0 && w.isAlreadySeen(segU)) {
                                continue;
                            }
                            fresh.push(segU);
                        }
                    } else {
                        for (i = 0; i < nonAd.length; i++) {
                            var seg = nonAd[i];
                            if (w.isAlreadySeen(seg)) continue;
                            if (!firstPass && prevLastEndMs !== null && seg.pdtMs !== null) {
                                var segDurMs = Math.max(1000, Math.round(seg.durationSec * 1000));
                                var tolMs = Math.max(450, Math.round(segDurMs * 0.45));
                                if (seg.pdtMs < prevLastEndMs - tolMs) {
                                    rejectedByPdt.push(seg);
                                    continue;
                                }
                            }
                            fresh.push(seg);
                        }
                        if (!firstPass && sourceChanged && !fresh.length && rejectedByPdt.length && prevLastEndMs !== null) {
                            var newestPdt = rejectedByPdt[rejectedByPdt.length - 1].pdtMs;
                            // Seuil de ré-ancrage relevé à 15 s (vrai redémarrage d'horloge uniquement) :
                            // un simple décalage de 4–8 s entre deux serveurs d'ombre ne doit JAMAIS
                            // provoquer de retour en arrière (rollback). On laisse simplement l'ombre
                            // rattraper prevLastEndMs au poll suivant (~2 s).
                            if (newestPdt !== null && newestPdt < prevLastEndMs - 15000) {
                                var cands = [];
                                for (var c = 0; c < rejectedByPdt.length; c++) {
                                    if (!w.seenUriSet[__vsp_segUriKey(rejectedByPdt[c].uri)]) cands.push(rejectedByPdt[c]);
                                }
                                fresh = cands.slice(Math.max(0, cands.length - 2));
                                clockResetReanchor = fresh.length > 0;
                            } else {
                                rejectedByPdt.forEach(w.markSeen);
                            }
                        } else {
                            rejectedByPdt.forEach(w.markSeen);
                        }
                    }
                    if (!firstPass && lastSeenUriIdx < 0 && prevLastEndMs !== null && fresh.length >= 2) {
                        var p0 = fresh[0].pdtMs, p1 = fresh[1].pdtMs;
                        if (p0 !== null && p1 !== null && p0 < prevLastEndMs && Math.abs(p1 - prevLastEndMs) <= Math.abs(p0 - prevLastEndMs)) {
                            w.markSeen(fresh.shift());
                        }
                    }
                    if (!fresh.length) {
                        return { insertedCount: 0, spliceEvent: null };
                    }
                    var toAppend;
                    if (firstPass) {
                        toAppend = fresh.slice(Math.max(0, fresh.length - __vsp_BASE_WINDOW));
                        if (fresh.length > toAppend.length) {
                            w.mediaSequence += (fresh.length - toAppend.length);
                        }
                        fresh.forEach(w.markSeen);
                    } else {
                        var shadowToShadow = Boolean(
                            sourceChanged &&
                            prevSource &&
                            prevSource.indexOf("shadow@") === 0 &&
                            sourceId.indexOf("shadow@") === 0
                        );
                        if (sourceChanged && (!shadowToShadow || clockResetReanchor)) {
                            w.seenPdtMs = [];
                            w.seenSet = {};
                            w.seenOrder = [];
                        }
                        toAppend = fresh.slice(0, __vsp_MAX_INGEST);
                        toAppend.forEach(w.markSeen);
                    }
                    var firstNew = toAppend[0];
                    var seamlessContinuation = Boolean(
                        sourceChanged &&
                        lastWinTail &&
                        uriAnchoredToTail &&
                        firstNew.mapLine === lastWinTail.mapLine &&
                        firstNew.keyLine === lastWinTail.keyLine &&
                        (!opts.primaryCodec || !opts.shadowCodec || opts.primaryCodec === opts.shadowCodec) &&
                        (!opts.primaryContainer || !opts.shadowContainer || opts.primaryContainer === opts.shadowContainer)
                    );
                    var needDisc = sourceChanged && !seamlessContinuation;
                    if (sourceChanged) {
                        w.currentWindowLimit = __vsp_MAX_WINDOW;
                        w.spliceCount++;
                    } else if (w.currentWindowLimit > __vsp_BASE_WINDOW) {
                        w.currentWindowLimit = Math.max(__vsp_BASE_WINDOW, w.currentWindowLimit - 1);
                    }
                    var firstInsertedSeq = w.mediaSequence + w.items.length;
                    var discEmittedOnFirst = Boolean(needDisc && w.items.length > 0);
                    for (var idx = 0; idx < toAppend.length; idx++) {
                        var sItem = toAppend[idx];
                        var isDisc = Boolean(needDisc && idx === 0 && w.items.length > 0);
                        var dMs = Math.max(1, Math.round(sItem.durationSec * 1000));
                        var sPdt = sItem.pdtMs !== null ? sItem.pdtMs : w.lastServedEndMs;
                        w.items.push({
                            uri: sItem.uri,
                            durationSec: sItem.durationSec,
                            pdtIso: sItem.pdtIso,
                            identityMs: sPdt,
                            identityKey: __vsp_segIdKey(sItem),
                            hasDiscontinuity: isDisc,
                            mapLine: sItem.mapLine,
                            keyLine: sItem.keyLine,
                            byteRangeLine: sItem.byteRangeLine
                        });
                        if (sPdt !== null) {
                            w.lastServedStartMs = sPdt;
                            w.lastServedEndMs = sPdt + dMs;
                        }
                    }
                    w.activeSourceId = sourceId;
                    var evicted = 0;
                    while (w.items.length > w.currentWindowLimit && evicted < __vsp_MAX_EVICT) {
                        var dropped = w.items.shift();
                        w.mediaSequence++;
                        if (dropped.hasDiscontinuity) {
                            w.discontinuitySequence++;
                        }
                        evicted++;
                    }
                    var spliceEvent = null;
                    if (sourceChanged && toAppend.length) {
                        var fp = toAppend[0].pdtMs;
                        spliceEvent = {
                            sourceBefore: prevSource || "none",
                            sourceAfter: sourceId,
                            lastServedPdtMs: prevLastStartMs,
                            lastServedEndMs: prevLastEndMs,
                            lastServedSeq: prevLastSeq,
                            insertedFirstPdtMs: fp,
                            insertedFirstSeq: firstInsertedSeq,
                            deltaMs: (fp !== null && prevLastEndMs !== null) ? (fp - prevLastEndMs) : null,
                            insertedCount: toAppend.length,
                            discontinuityEmitted: discEmittedOnFirst,
                            discontinuitySequence: w.discontinuitySequence
                        };
                    }
                    return { insertedCount: toAppend.length, spliceEvent: spliceEvent };
                };
                w.enforceFloor = function(floor){
                    if (!floor || !w.items.length) return;
                    var minSeqForEnd = floor.minEndMediaSequence - w.items.length;
                    var reqSeq = Math.max(floor.minMediaSequence, minSeqForEnd);
                    if (w.mediaSequence < reqSeq) w.mediaSequence = reqSeq;
                    if (w.discontinuitySequence < floor.minDiscontinuitySequence) {
                        w.discontinuitySequence = floor.minDiscontinuitySequence;
                    }
                };
                w.emit = function(primaryHeaders, activeMapFallback){
                    var out = [];
                    var hasExtM3u = false, hasVersion = false, hasTarget = false;
                    for (var i = 0; i < primaryHeaders.length; i++) {
                        var tr = primaryHeaders[i].trim();
                        if (tr === "#EXTM3U") hasExtM3u = true;
                        if (tr.indexOf("#EXT-X-VERSION:") === 0) hasVersion = true;
                        if (tr.indexOf("#EXT-X-TARGETDURATION:") === 0) hasTarget = true;
                        if (tr.indexOf("#EXT-X-MEDIA-SEQUENCE:") === 0 || tr.indexOf("#EXT-X-DISCONTINUITY-SEQUENCE:") === 0) continue;
                        out.push(primaryHeaders[i]);
                    }
                    if (!hasExtM3u) out.unshift("#EXTM3U");
                    if (!hasVersion) out.push("#EXT-X-VERSION:3");
                    if (!hasTarget) {
                        var maxD = 2;
                        for (i = 0; i < w.items.length; i++) {
                            if (w.items[i].durationSec > maxD) maxD = w.items[i].durationSec;
                        }
                        out.push("#EXT-X-TARGETDURATION:" + Math.max(2, Math.ceil(maxD)));
                    }
                    out.push("#EXT-X-MEDIA-SEQUENCE:" + Math.max(0, w.mediaSequence));
                    if (w.discontinuitySequence > 0 || w.spliceCount > 0) {
                        out.push("#EXT-X-DISCONTINUITY-SEQUENCE:" + Math.max(0, w.discontinuitySequence));
                    }
                    var curMap = null, curKey = null;
                    var discInside = 0;
                    for (i = 0; i < w.items.length; i++) {
                        var seg = w.items[i];
                        if (seg.hasDiscontinuity) {
                            discInside++;
                            out.push("#EXT-X-DISCONTINUITY");
                            if (seg.mapLine) {
                                out.push(seg.mapLine);
                                curMap = seg.mapLine;
                            } else {
                                curMap = null;
                            }
                        } else if (i === 0) {
                            var firstMap = seg.mapLine || activeMapFallback;
                            if (firstMap) {
                                out.push(firstMap);
                                curMap = firstMap;
                            }
                        } else if (seg.mapLine && seg.mapLine !== curMap) {
                            out.push(seg.mapLine);
                            curMap = seg.mapLine;
                        }
                        if (seg.keyLine && seg.keyLine !== curKey) {
                            out.push(seg.keyLine);
                            curKey = seg.keyLine;
                        }
                        var pdtTag = seg.pdtIso || (seg.identityMs !== null ? new Date(seg.identityMs).toISOString() : null);
                        if (pdtTag) out.push("#EXT-X-PROGRAM-DATE-TIME:" + pdtTag);
                        if (seg.byteRangeLine) out.push(seg.byteRangeLine);
                        out.push("#EXTINF:" + seg.durationSec.toFixed(3) + ",live");
                        out.push(seg.uri);
                    }
                    w.lastEmittedFloor = {
                        minMediaSequence: Math.max(0, w.mediaSequence),
                        minEndMediaSequence: Math.max(0, w.mediaSequence) + w.items.length,
                        minDiscontinuitySequence: Math.max(0, w.discontinuitySequence),
                        minDiscontinuitySequenceForReset: Math.max(0, w.discontinuitySequence) + discInside
                    };
                    return out.join(__sp_NL) + __sp_NL;
                };
                return w;
            }
            function __vsp_decide(opts){
                var w = opts.window;
                var primary = opts.primaryParsed;
                var shadow = opts.shadowPlaylist;
                w.onQualitySwitch(opts.variantUrl, primary);

                var adCount = primary.prefetchAdCount || 0;
                for (var i = 0; i < primary.segments.length; i++) {
                    if (primary.segments[i].classification === "ad") adCount++;
                }
                var isInitial = opts.isInitialPlaylist;
                var primaryHasAd = isInitial
                    ? (primary.verdict === "full-ad" || primary.verdict === "partial-ad" || primary.hasPrefetchAd)
                    : primary.hasActiveAdAtLiveEdge;
                var primaryCleanAtEdge = !primaryHasAd && (primary.verdict === "clean" || primary.verdict === "partial-ad");
                var onShadow = Boolean(w.activeSourceId && w.activeSourceId.indexOf("shadow@") === 0);

                var primaryHasMap = Boolean(primary.activeMapLine || (w.lastCleanSnapshot && w.lastCleanSnapshot.activeMapLine));
                var shadowHasMap = Boolean(shadow && shadow.activeMapLine);
                var primaryContainer = primaryHasMap ? "fmp4" : "ts";
                var shadowContainer = shadow ? (shadowHasMap ? "fmp4" : "ts") : null;
                var primaryCodec = (opts.primaryMeta && opts.primaryMeta.codecFamily) || "";
                var shadowCodec = (opts.shadowMeta && opts.shadowMeta.codecFamily) || "";
                var containerCompat = primaryHasMap === shadowHasMap;
                var codecCompat = !primaryCodec || !shadowCodec || primaryCodec === shadowCodec;
                var cleanShadow = Boolean(
                    opts.shadowFresh &&
                    shadow &&
                    shadow.verdict === "clean" &&
                    opts.shadowVariantUrl &&
                    containerCompat &&
                    codecCompat
                );

                // Passthrough pur avant toute jointure (zéro overhead, conserve tous les prefetch IVS)
                if (primaryCleanAtEdge && w.spliceCount === 0 && !onShadow && w.isEmpty()) {
                    w.noteHoldPass(false);
                    var cleanSnap = primary.verdict === "clean" ? primary : primary.cleanTailOnly();
                    if (cleanSnap.segments.length) {
                        w.recordCleanSnapshot(cleanSnap);
                    }
                    w.lastEmittedFloor = {
                        minMediaSequence: primary.mediaSequence,
                        minEndMediaSequence: primary.mediaSequence + primary.segments.length + (primary.hasPrefetchAd ? 0 : primary.prefetchLines.length),
                        minDiscontinuitySequence: primary.discontinuitySequence,
                        minDiscontinuitySequenceForReset: primary.discontinuitySequence
                    };
                    return { outputPlaylist: __vsp_disableDeltaSkipping(opts.primaryRawText), sourceUsed: "primary", adSuppressed: 0, spliceEvent: null };
                }

                // Amorce la fenêtre depuis le dernier instantané propre dès le 1er mid-roll
                if (primaryHasAd && w.isEmpty()) {
                    if (w.lastCleanSnapshot) {
                        w.ingest({
                            sourceId: "primary",
                            segments: __vsp_buildCleanSeedSegments(w.lastCleanSnapshot),
                            sourceMediaSequence: w.lastCleanSnapshot.mediaSequence,
                            sourceDiscontinuitySequence: w.lastCleanSnapshot.discontinuitySequence,
                            primaryCodec: primaryCodec,
                            primaryContainer: primaryContainer,
                            shadowCodec: shadowCodec,
                            shadowContainer: shadowContainer
                        });
                    }
                    if (!w.isEmpty() && (primary.verdict === "partial-ad" || primary.verdict === "clean")) {
                        w.ingest({
                            sourceId: "primary",
                            segments: primary.segments,
                            sourceMediaSequence: primary.mediaSequence,
                            sourceDiscontinuitySequence: primary.discontinuitySequence,
                            primaryCodec: primaryCodec,
                            primaryContainer: primaryContainer,
                            shadowCodec: shadowCodec,
                            shadowContainer: shadowContainer
                        });
                    }
                }

                if (primaryCleanAtEdge) {
                    w.noteCleanPrimary(true);
                } else if (primaryHasAd) {
                    w.noteCleanPrimary(false);
                }

                var floor = w.lastEmittedFloor;
                var sourceUsed = "fallback";
                var spliceEvent = null;
                var ingestRes;

                if (primaryHasAd && cleanShadow) {
                    sourceUsed = "shadow";
                    w.noteHoldPass(false);
                    var anchorPrev = w.isEmpty() && floor && floor.minEndMediaSequence > 0;
                    ingestRes = w.ingest({
                        sourceId: "shadow@" + opts.shadowVariantUrl,
                        segments: shadow.segments,
                        sourceMediaSequence: anchorPrev ? Math.max(floor.minMediaSequence, floor.minEndMediaSequence) : shadow.mediaSequence,
                        sourceDiscontinuitySequence: anchorPrev ? Math.max(shadow.discontinuitySequence, floor.minDiscontinuitySequenceForReset + 1) : shadow.discontinuitySequence,
                        primaryCodec: primaryCodec,
                        primaryContainer: primaryContainer,
                        shadowCodec: shadowCodec,
                        shadowContainer: shadowContainer
                    });
                    spliceEvent = ingestRes.spliceEvent;
                } else if (primaryHasAd && !cleanShadow && (onShadow || (primary.verdict === "full-ad" && !w.isEmpty()))) {
                    var holds = w.noteHoldPass(true);
                    if (holds > __vsp_MAX_HOLD_PASSES) {
                        w.reset();
                        return { outputPlaylist: opts.primaryRawText, sourceUsed: "passthrough-fallback", adSuppressed: 0, spliceEvent: null };
                    }
                    sourceUsed = "hold";
                } else if (primaryHasAd && !cleanShadow && (primary.verdict === "partial-ad" || primary.verdict === "clean")) {
                    sourceUsed = "primary-partial";
                    w.noteHoldPass(false);
                    ingestRes = w.ingest({
                        sourceId: "primary",
                        segments: primary.segments,
                        sourceMediaSequence: primary.mediaSequence,
                        sourceDiscontinuitySequence: primary.discontinuitySequence,
                        primaryCodec: primaryCodec,
                        primaryContainer: primaryContainer,
                        shadowCodec: shadowCodec,
                        shadowContainer: shadowContainer
                    });
                    spliceEvent = ingestRes.spliceEvent;
                } else if (primaryCleanAtEdge && onShadow && w.consecutiveCleanPrimary < __vsp_CLEAN_STREAK_RETURN && cleanShadow) {
                    sourceUsed = "shadow-cooldown";
                    w.noteHoldPass(false);
                    ingestRes = w.ingest({
                        sourceId: "shadow@" + opts.shadowVariantUrl,
                        segments: shadow.segments,
                        sourceMediaSequence: shadow.mediaSequence,
                        sourceDiscontinuitySequence: shadow.discontinuitySequence,
                        primaryCodec: primaryCodec,
                        primaryContainer: primaryContainer,
                        shadowCodec: shadowCodec,
                        shadowContainer: shadowContainer
                    });
                    spliceEvent = ingestRes.spliceEvent;
                } else if (primaryCleanAtEdge) {
                    sourceUsed = "primary";
                    w.noteHoldPass(false);
                    var tail = primary.verdict === "clean" ? primary : primary.cleanTailOnly();
                    ingestRes = w.ingest({
                        sourceId: "primary",
                        segments: tail.segments,
                        sourceMediaSequence: tail.mediaSequence,
                        sourceDiscontinuitySequence: tail.discontinuitySequence,
                        primaryCodec: primaryCodec,
                        primaryContainer: primaryContainer,
                        shadowCodec: shadowCodec,
                        shadowContainer: shadowContainer
                    });
                    spliceEvent = ingestRes.spliceEvent;
                } else {
                    w.noteHoldPass(false);
                }

                if (!w.isEmpty()) {
                    if (floor) w.enforceFloor(floor);
                    return {
                        outputPlaylist: w.emit(primary.headerLines, primary.activeMapLine),
                        sourceUsed: sourceUsed,
                        adSuppressed: sourceUsed === "fallback" ? 0 : adCount,
                        spliceEvent: spliceEvent
                    };
                }
                if (primary.verdict === "full-ad" && cleanShadow) {
                    w.noteHoldPass(false);
                    var anchorFb = floor && floor.minEndMediaSequence > 0;
                    ingestRes = w.ingest({
                        sourceId: "shadow@" + opts.shadowVariantUrl,
                        segments: shadow.segments,
                        sourceMediaSequence: anchorFb ? Math.max(floor.minMediaSequence, floor.minEndMediaSequence) : shadow.mediaSequence,
                        sourceDiscontinuitySequence: anchorFb ? Math.max(shadow.discontinuitySequence, floor.minDiscontinuitySequenceForReset + 1) : shadow.discontinuitySequence,
                        primaryCodec: primaryCodec,
                        primaryContainer: primaryContainer,
                        shadowCodec: shadowCodec,
                        shadowContainer: shadowContainer
                    });
                    if (floor) w.enforceFloor(floor);
                    return {
                        outputPlaylist: w.emit(primary.headerLines, shadow.activeMapLine),
                        sourceUsed: "shadow-fallback",
                        adSuppressed: adCount,
                        spliceEvent: ingestRes.spliceEvent
                    };
                }
                return { outputPlaylist: opts.primaryRawText, sourceUsed: "passthrough-fallback", adSuppressed: 0, spliceEvent: null };
            }
            function __vsp_pickShadowVariant(variants, targetMeta, targetHeight){
                if (!variants || !variants.length) return null;
                var desiredCodec = (targetMeta && targetMeta.codecFamily) || "avc1";
                var pool = variants.filter(function(v){ return !v.codecFamily || v.codecFamily === desiredCodec; });
                if (!pool.length) return null;
                var effH = Math.max(targetHeight || 1080, (targetMeta && targetMeta.height > 0) ? targetMeta.height : 0);
                if (effH <= 0) effH = 1080;
                var effFps = (targetMeta && targetMeta.frameRate >= 50) ? targetMeta.frameRate : 60;
                var best = pool[0];
                for (var i = 1; i < pool.length; i++) {
                    var a = pool[i], b = best;
                    var dhA = Math.abs(a.height - effH), dhB = Math.abs(b.height - effH);
                    if (dhA !== dhB) { if (dhA < dhB) best = a; continue; }
                    if (a.frameRate > 0 && b.frameRate > 0) {
                        var dfA = Math.abs(a.frameRate - effFps), dfB = Math.abs(b.frameRate - effFps);
                        if (Math.abs(dfA - dfB) > 0.5) { if (dfA < dfB) best = a; continue; }
                    }
                    if (a.bandwidth > b.bandwidth) best = a;
                }
                return best;
            }
            function __vsp_randomDeviceId(){
                var chars = "abcdefghijklmnopqrstuvwxyz0123456789";
                var s = "";
                for (var i = 0; i < 32; i++) s += chars.charAt(Math.floor(Math.random() * chars.length));
                return s;
            }
            function __vsp_fetchText(url, timeoutMs){
                var ctrl = new AbortController();
                var timer = setTimeout(function(){ try { ctrl.abort(); } catch(e) {} }, timeoutMs || __vsp_REQ_TIMEOUT_MS);
                return __tp_originalFetch.call(self, url, {
                    credentials: "omit",
                    referrerPolicy: "no-referrer",
                    cache: "no-store",
                    signal: ctrl.signal
                }).then(function(r){
                    clearTimeout(timer);
                    return (r && r.ok) ? r.text() : null;
                }).catch(function(){
                    clearTimeout(timer);
                    return null;
                });
            }
            function __vsp_fetchShadowToken(login, platform, playerType){
                var ctrl = new AbortController();
                var timer = setTimeout(function(){ try { ctrl.abort(); } catch(e) {} }, __vsp_REQ_TIMEOUT_MS);
                var payload = {
                    operationName: "PlaybackAccessToken",
                    variables: {
                        isLive: true,
                        login: login,
                        isVod: false,
                        vodID: "",
                        playerType: playerType,
                        platform: platform
                    },
                    extensions: {
                        persistedQuery: {
                            version: 1,
                            sha256Hash: __sp_TOKEN_HASH
                        }
                    }
                };
                var devId = __vsp_randomDeviceId();
                var cid = (platform === "android") ? __vsp_ANDROID_CLIENT_ID : __vsp_CLIENT_ID;
                return __tp_originalFetch.call(self, "https://gql.twitch.tv/gql", {
                    method: "POST",
                    credentials: "omit",
                    referrerPolicy: "no-referrer",
                    cache: "no-store",
                    signal: ctrl.signal,
                    headers: {
                        "Client-ID": cid,
                        "X-Device-Id": devId,
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify(payload)
                }).then(function(r){
                    clearTimeout(timer);
                    return (r && r.ok) ? r.json() : null;
                }).then(function(json){
                    var tok = json && json.data && json.data.streamPlaybackAccessToken;
                    return (tok && tok.value && tok.signature) ? tok : null;
                }).catch(function(){
                    clearTimeout(timer);
                    return null;
                });
            }
            function __vsp_getState(login){
                var key = String(login || "").trim().toLowerCase();
                if (!key) return null;
                if (!__vsp_channels[key]) {
                    __vsp_channels[key] = {
                        login: key,
                        window: __vsp_createWindow(),
                        targetHeight: 1080,
                        primaryMeta: null,
                        lastPrimaryAdAt: 0,
                        shadowMasterVariants: [],
                        shadowMasterFetchedAt: 0,
                        shadowVariantUrl: null,
                        shadowVariantMeta: null,
                        shadowPlayerType: null,
                        shadowParsed: null,
                        shadowFetchedAt: 0,
                        warmFailures: 0,
                        backoffUntil: 0,
                        lastQualityAlignAt: 0,
                        warmPromise: null,
                        refreshTimer: null,
                        closeTimer: null,
                        inAdBreak: false,
                        adBreakStartAt: 0,
                        adBreakSplicesStart: 0,
                        adHitCooldowns: {},
                        hdAdHitTimes: []
                    };
                }
                return __vsp_channels[key];
            }
            function __vsp_noteShadowAdHit(st){
                if (!st) return;
                var now = Date.now();
                if (!st.adHitCooldowns) st.adHitCooldowns = {};
                if (st.shadowPlayerType) {
                    st.adHitCooldowns[st.shadowPlayerType] = now + 25000;
                }
                var h = st.shadowVariantMeta ? (st.shadowVariantMeta.height || 0) : 0;
                if (st.inAdBreak && h >= 720) {
                    if (!st.hdAdHitTimes) st.hdAdHitTimes = [];
                    st.hdAdHitTimes.push(now);
                    st.hdAdHitTimes = st.hdAdHitTimes.filter(function(ts){ return (now - ts) < 30000; });
                }
            }
            function __vsp_invalidateShadow(st){
                st.shadowVariantUrl = null;
                st.shadowVariantMeta = null;
                st.shadowParsed = null;
                st.shadowFetchedAt = 0;
            }
            function __vsp_isShadowFresh(st){
                return Boolean(st && st.shadowParsed && st.shadowVariantUrl && (Date.now() - st.shadowFetchedAt) < __vsp_SHADOW_MAX_AGE_MS);
            }
            function __vsp_shutdownState(st){
                if (!st) return;
                if (st.refreshTimer) { clearTimeout(st.refreshTimer); st.refreshTimer = null; }
                if (st.closeTimer) { clearTimeout(st.closeTimer); st.closeTimer = null; }
                st.warmPromise = null;
                st.inAdBreak = false;
                st.shadowMasterVariants = [];
                st.shadowMasterFetchedAt = 0;
                __vsp_invalidateShadow(st);
                st.window.reset();
            }
            function __vsp_stopAll(){
                __vsp_activeChannel = null;
                Object.keys(__vsp_channels).forEach(function(k){
                    __vsp_shutdownState(__vsp_channels[k]);
                    delete __vsp_channels[k];
                });
                __vsp_variantChannel = {};
                __vsp_variantMeta = {};
            }
            function __vsp_bypass(login){
                var st = __vsp_channels[String(login || "").toLowerCase()];
                if (st) {
                    if (!st.window.isEmpty()) st.window.reset();
                    st.inAdBreak = false;
                }
            }
            function __vsp_scheduleRefresh(st){
                if (!__vsp_on() || __vsp_channels[st.login] !== st) return;
                if (st.refreshTimer) return;
                var now = Date.now();
                var inHot = (now - st.lastPrimaryAdAt) < __vsp_HOT_WINDOW_MS;
                var delayMs = inHot ? __vsp_REFRESH_HOT_MS : __vsp_REFRESH_IDLE_MS;
                st.refreshTimer = setTimeout(async function(){
                    st.refreshTimer = null;
                    if (!__vsp_on() || __vsp_channels[st.login] !== st) return;
                    var now2 = Date.now();
                    var inHot2 = (now2 - st.lastPrimaryAdAt) < __vsp_HOT_WINDOW_MS;
                    if (!st.shadowVariantUrl) {
                        __vsp_warmShadowAsync(st, inHot2);
                        return;
                    }
                    if (!inHot2 && st.shadowMasterFetchedAt > 0 && (now2 - st.shadowMasterFetchedAt) >= __vsp_MASTER_MAX_AGE_MS) {
                        __vsp_warmShadowAsync(st, false);
                        return;
                    }
                    var txt = await __vsp_fetchText(st.shadowVariantUrl, __vsp_REQ_TIMEOUT_MS);
                    if (!txt) {
                        __vsp_invalidateShadow(st);
                        __vsp_warmShadowAsync(st, inHot2);
                        return;
                    }
                    var p = __vsp_parseMedia(st.shadowVariantUrl, txt);
                    if (p.verdict === "partial-ad" && !p.hasActiveAdAtLiveEdge) {
                        var pTail = p.cleanTailOnly();
                        if (pTail && pTail.verdict === "clean" && pTail.segments.length) p = pTail;
                    }
                    if (p.verdict === "clean") {
                        st.shadowParsed = p;
                        st.shadowFetchedAt = Date.now();
                        // Si l'ombre actuelle est sous la cible HD (ex. 360p ou 720p alors que le
                        // stream dispose du 1080p), on retente silencieusement une ombre 1080p
                        // (frontpage/embed/popout) hors coupure sans casser l'ombre de secours.
                        var curH = st.shadowVariantMeta ? (st.shadowVariantMeta.height || 0) : 0;
                        var desiredH = Math.min(1080, st.masterTopHeight || st.targetHeight || 1080);
                        if (
                            !st.inAdBreak &&
                            curH > 0 && curH < desiredH &&
                            (!st.lastHdUpgradeAt || (Date.now() - st.lastHdUpgradeAt) >= 15000)
                        ) {
                            __vsp_tryUpgradeShadowHd(st);
                        }
                        __vsp_scheduleRefresh(st);
                    } else {
                        __vsp_noteShadowAdHit(st);
                        __vsp_invalidateShadow(st);
                        __vsp_warmShadowAsync(st, inHot2);
                    }
                }, delayMs);
            }
            function __vsp_buildShadowMasterUrl(login, cand, tok){
                return "https://usher.ttvnw.net/api/v2/channel/hls/" + encodeURIComponent(login) + ".m3u8" +
                    "?allow_source=true&allow_audio_only=true&fast_bread=true" +
                    "&include_unavailable=true&multigroup_video=false" +
                    "&p=" + Math.floor(Math.random() * 9999999) +
                    "&platform=" + encodeURIComponent(cand.platform) +
                    "&playlist_include_framerate=true" +
                    "&supported_codecs=avc1" +
                    "&sig=" + encodeURIComponent(tok.signature) +
                    "&token=" + encodeURIComponent(tok.value);
            }
            function __vsp_applyShadowHit(st, hit, isUpgrade){
                if (!st || !hit) return;
                st.shadowMasterVariants = hit.ext.variants;
                st.shadowMasterFetchedAt = Date.now();
                st.shadowVariantUrl = hit.chosen.url;
                st.shadowVariantMeta = hit.chosen;
                st.shadowPlayerType = hit.cand.label || hit.cand.playerType;
                st.shadowParsed = hit.parsed;
                st.shadowFetchedAt = Date.now();
                var qTxt = hit.chosen.height
                    ? (" " + hit.chosen.height + "p" + (hit.chosen.frameRate >= 50 ? Math.round(hit.chosen.frameRate) : ""))
                    : "";
                __tp_postLog("info",
                    (isUpgrade ? "🛡️ Swap+ ombre remontée en HD sur " : "🛡️ Swap+ ombre prête sur ") +
                    st.login + " : " + st.shadowPlayerType + qTxt,
                    true);
            }
            async function __vsp_probeShadowCandidate(st, cand, wantedHeight){
                var lbl = cand.label || cand.playerType;
                try {
                    if (!__vsp_on() || __vsp_channels[st.login] !== st) {
                        return { ok: false, cand: cand, reason: "annulé" };
                    }
                    var tok = await __vsp_fetchShadowToken(st.login, cand.platform, cand.playerType);
                    if (!tok) return { ok: false, cand: cand, reason: "no-token" };
                    var masterUrl = __vsp_buildShadowMasterUrl(st.login, cand, tok);
                    var masterTxt = await __vsp_fetchText(masterUrl, __vsp_REQ_TIMEOUT_MS);
                    if (!masterTxt || masterTxt.indexOf("#EXT-X-STREAM-INF:") < 0) {
                        return { ok: false, cand: cand, reason: "usher-err" };
                    }
                    var ext = __vsp_filterMasterAndExtract(masterUrl, masterTxt);
                    if (!ext.variants.length) return { ok: false, cand: cand, reason: "no-variants" };
                    var chosen = __vsp_pickShadowVariant(ext.variants, st.primaryMeta, wantedHeight);
                    if (!chosen) return { ok: false, cand: cand, reason: "codec-mismatch" };
                    var mediaTxt = await __vsp_fetchText(chosen.url, __vsp_REQ_TIMEOUT_MS);
                    if (!mediaTxt) return { ok: false, cand: cand, reason: "media-err" };
                    var parsed = __vsp_parseMedia(chosen.url, mediaTxt);
                    if (parsed.verdict !== "clean") {
                        return { ok: false, cand: cand, reason: parsed.verdict || "ad" };
                    }
                    return { ok: true, cand: cand, ext: ext, chosen: chosen, parsed: parsed, reason: "ok" };
                } catch(ePr) {
                    return { ok: false, cand: cand, reason: "err" };
                }
            }
            // Lance tous les candidats d'un palier EN PARALLÈLE (~500 ms total) :
            // répond immédiatement dès qu'une source propre atteint minImmediateHeight,
            // sinon retourne la meilleure source propre (hauteur max puis priorité).
            function __vsp_raceShadowPool(st, pool, wantedHeight, minImmediateHeight){
                if (!pool || !pool.length) return Promise.resolve({ hit: null, diag: [] });
                return new Promise(function(resolve){
                    var settled = false;
                    var remaining = pool.length;
                    var results = new Array(pool.length);
                    function finish(winner){
                        if (settled) return;
                        settled = true;
                        var diag = [];
                        for (var k = 0; k < results.length; k++) {
                            var r = results[k];
                            if (r && !r.ok) {
                                diag.push((r.cand.label || r.cand.playerType) + "=" + r.reason);
                            }
                        }
                        resolve({ hit: winner, diag: diag });
                    }
                    function pickBestFinished(){
                        var best = null;
                        for (var k = 0; k < results.length; k++) {
                            var r = results[k];
                            if (!r || !r.ok) continue;
                            if (!best || (r.chosen.height || 0) > (best.chosen.height || 0)) {
                                best = r;
                            }
                        }
                        return best;
                    }
                    for (var i = 0; i < pool.length; i++) {
                        (function(idx, cand){
                            __vsp_probeShadowCandidate(st, cand, wantedHeight).then(function(res){
                                results[idx] = res;
                                remaining--;
                                if (!settled && res && res.ok && (res.chosen.height || 0) >= minImmediateHeight) {
                                    finish(res);
                                    return;
                                }
                                if (!settled && remaining <= 0) {
                                    finish(pickBestFinished());
                                }
                            });
                        })(i, pool[i]);
                    }
                });
            }
            async function __vsp_tryUpgradeShadowHd(st){
                if (!st || st.hdUpgradeInFlight || !__vsp_on() || __vsp_channels[st.login] !== st) return false;
                st.hdUpgradeInFlight = true;
                st.lastHdUpgradeAt = Date.now();
                try {
                    var prevH = st.shadowVariantMeta ? (st.shadowVariantMeta.height || 0) : 0;
                    var wantedH = Math.min(1080, st.masterTopHeight || st.targetHeight || 1080);
                    var hdRace = await __vsp_raceShadowPool(st, __vsp_HD_SHADOW_TYPES, wantedH, Math.min(wantedH, 1080));
                    if (
                        hdRace && hdRace.hit &&
                        (hdRace.hit.chosen.height || 0) > prevH &&
                        !st.inAdBreak &&
                        __vsp_on() &&
                        __vsp_channels[st.login] === st
                    ) {
                        __vsp_applyShadowHit(st, hdRace.hit, true);
                        return true;
                    }
                } catch(eUp) {}
                finally {
                    st.hdUpgradeInFlight = false;
                }
                return false;
            }
            async function __vsp_refreshShadowNow(st){
                if (!st || !st.shadowVariantUrl) return false;
                var txt = await __vsp_fetchText(st.shadowVariantUrl, __vsp_FAST_REFRESH_TIMEOUT_MS);
                if (!txt) return false;
                var p = __vsp_parseMedia(st.shadowVariantUrl, txt);
                if (p.verdict === "partial-ad" && !p.hasActiveAdAtLiveEdge) {
                    var pTail = p.cleanTailOnly();
                    if (pTail && pTail.verdict === "clean" && pTail.segments.length) p = pTail;
                }
                if (p.verdict === "clean") {
                    st.shadowParsed = p;
                    st.shadowFetchedAt = Date.now();
                    return true;
                }
                __vsp_noteShadowAdHit(st);
                __vsp_invalidateShadow(st);
                return false;
            }
            async function __vsp_warmShadowNow(st){
                if (!__vsp_on() || __vsp_channels[st.login] !== st) return false;
                var now = Date.now();
                var wantedH = Math.min(1080, st.masterTopHeight || st.targetHeight || 1080);
                var recentHdHits = (st.hdAdHitTimes || []).filter(function(ts){ return (now - ts) < 30000; });
                st.hdAdHitTimes = recentHdHits;
                var hdThrashing = Boolean(st.inAdBreak && recentHdHits.length >= 3);
                if (!hdThrashing) {
                    // Évite de relancer en boucle un type HD qui vient d'être coupé par une pub (< 25 s)
                    var cool = st.adHitCooldowns || {};
                    var preferredHd = __vsp_HD_SHADOW_TYPES.filter(function(c){
                        var k = c.label || c.playerType;
                        return !cool[k] || now >= cool[k];
                    });
                    var hdPool = preferredHd.length ? preferredHd : __vsp_HD_SHADOW_TYPES;
                    // Palier 1 : sources 1080p60 en parallèle (~500 ms)
                    var hdRace = await __vsp_raceShadowPool(st, hdPool, wantedH, Math.min(wantedH, 720));
                    if (!__vsp_on() || __vsp_channels[st.login] !== st) return false;
                    if (hdRace && hdRace.hit) {
                        __vsp_applyShadowHit(st, hdRace.hit, false);
                        return true;
                    }
                    if (hdRace && hdRace.diag && hdRace.diag.length) {
                        __tp_postLog("info",
                            "🛡️ Swap+ sources 1080p écartées sur " + st.login + " (" + hdRace.diag.join(", ") + ") → essai secours",
                            true);
                    }
                } else {
                    __tp_postLog("info",
                        "🛡️ Swap+ : 3 ombres 1080p coupées par le midroll sur " + st.login + " → stabilisation sur secours le temps de la coupure",
                        true);
                }
                // Palier 2 : secours 480p / 360p en parallèle (thunderdome 480p prioritaire sur autoplay 360p)
                var sdRace = await __vsp_raceShadowPool(st, __vsp_SD_SHADOW_TYPES, wantedH, 480);
                if (!__vsp_on() || __vsp_channels[st.login] !== st) return false;
                if (sdRace && sdRace.hit) {
                    __vsp_applyShadowHit(st, sdRace.hit, false);
                    return true;
                }
                return false;
            }
            function __vsp_warmShadowAsync(st, force){
                if (!st || !__vsp_on()) return Promise.resolve(false);
                var now = Date.now();
                if (force) {
                    st.backoffUntil = 0;
                } else if (now < st.backoffUntil) {
                    return Promise.resolve(false);
                }
                if (st.warmPromise) return st.warmPromise;
                var prom = __vsp_warmShadowNow(st).then(function(ok){
                    if (st.warmPromise === prom) st.warmPromise = null;
                    if (ok) {
                        st.warmFailures = 0;
                        st.backoffUntil = 0;
                        __vsp_scheduleRefresh(st);
                    } else {
                        st.warmFailures++;
                        var shift = Math.min(3, Math.max(0, st.warmFailures - 1));
                        st.backoffUntil = Date.now() + Math.min(60000, 10000 << shift);
                    }
                    return ok;
                }).catch(function(){
                    if (st.warmPromise === prom) st.warmPromise = null;
                    return false;
                });
                st.warmPromise = prom;
                return prom;
            }
            function __vsp_maybeAlignShadow(st, primaryMeta){
                if (!st || !primaryMeta) return;
                var prev = st.primaryMeta;
                st.primaryMeta = primaryMeta;
                // Ne laisse jamais un démarrage ABR en 720p/480p rabaisser la cible de l'ombre
                // en dessous de la meilleure qualité H.264 du stream (1080p60).
                var floorH = st.masterTopHeight || 1080;
                var wantedH = Math.max(floorH, primaryMeta.height || 0);
                st.targetHeight = Math.min(1080, wantedH);
                var curShadowH = st.shadowVariantMeta ? (st.shadowVariantMeta.height || 0) : 0;
                var needUpgrade = curShadowH > 0 && curShadowH < st.targetHeight;
                var resChanged = needUpgrade || !prev ||
                    Math.abs(primaryMeta.height - prev.height) > 100 ||
                    Math.abs(primaryMeta.frameRate - prev.frameRate) >= 10;
                if (!resChanged) return;
                var now = Date.now();
                if (!needUpgrade && prev && (now - st.lastQualityAlignAt) < 15000) return;
                st.lastQualityAlignAt = now;
                if ((now - st.shadowMasterFetchedAt) < __vsp_MASTER_MAX_AGE_MS && st.shadowMasterVariants.length) {
                    var cand = __vsp_pickShadowVariant(st.shadowMasterVariants, primaryMeta, st.targetHeight);
                    if (!cand || cand.url === st.shadowVariantUrl) return;
                    __vsp_fetchText(cand.url, __vsp_REQ_TIMEOUT_MS).then(function(txt){
                        if (!txt) return;
                        var p = __vsp_parseMedia(cand.url, txt);
                        if (p.verdict === "clean") {
                            st.shadowVariantUrl = cand.url;
                            st.shadowVariantMeta = cand;
                            st.shadowParsed = p;
                            st.shadowFetchedAt = Date.now();
                        }
                    });
                } else {
                    __vsp_warmShadowAsync(st, false);
                }
            }
            function __vsp_onMaster(channel, masterUrl, masterText){
                var login = String(channel || "").trim().toLowerCase();
                if (!login) return masterText;
                if (__vsp_activeChannel && __vsp_activeChannel !== login) {
                    var oldCh = __vsp_activeChannel;
                    var oldSt = __vsp_channels[oldCh];
                    if (oldSt) {
                        if (oldSt.refreshTimer) { clearTimeout(oldSt.refreshTimer); oldSt.refreshTimer = null; }
                        if (oldSt.closeTimer) clearTimeout(oldSt.closeTimer);
                        oldSt.closeTimer = setTimeout(function(){
                            if (__vsp_activeChannel !== oldCh && __vsp_channels[oldCh] === oldSt) {
                                __vsp_shutdownState(oldSt);
                                delete __vsp_channels[oldCh];
                            }
                        }, __vsp_LEAVE_TTL_MS);
                    }
                }
                __vsp_activeChannel = login;
                var ext = __vsp_filterMasterAndExtract(masterUrl, masterText);
                var st = __vsp_getState(login);
                if (st.closeTimer) { clearTimeout(st.closeTimer); st.closeTimer = null; }
                st.window.reset();
                st.inAdBreak = false;
                var hasAvc = false, hasNonAvc = false;
                var topAvc = null, topAny = null;
                for (var i = 0; i < ext.variants.length; i++) {
                    var v = ext.variants[i];
                    __vsp_variantChannel[v.url] = login;
                    __vsp_variantMeta[v.url] = v;
                    if (!topAny || v.bandwidth > topAny.bandwidth) topAny = v;
                    if (v.codecFamily === "avc1") {
                        hasAvc = true;
                        if (!topAvc || v.bandwidth > topAvc.bandwidth) topAvc = v;
                    } else if (v.codecFamily) {
                        hasNonAvc = true;
                    }
                }
                var outText = ext.text;
                var bestMasterMeta = topAvc || topAny;
                if (bestMasterMeta && bestMasterMeta.height > 0) {
                    st.masterTopHeight = Math.min(1080, bestMasterMeta.height);
                    st.targetHeight = st.masterTopHeight;
                } else {
                    st.masterTopHeight = 1080;
                    st.targetHeight = 1080;
                }
                if (hasNonAvc && hasAvc) {
                    outText = __vsp_filterMasterToCodec(ext.text, "avc1");
                    if (topAvc) {
                        st.primaryMeta = topAvc;
                    }
                } else if (topAny && !st.primaryMeta) {
                    st.primaryMeta = topAny;
                }
                if (__vsp_isShadowFresh(st)) {
                    __vsp_scheduleRefresh(st);
                } else {
                    __vsp_warmShadowAsync(st, true);
                }
                return outText;
            }
            async function __vsp_processMedia(url, text, info){
                var login = __vsp_variantChannel[url] || (info && info.channel) || __vsp_activeChannel;
                if (!login) return { handled: false, text: text };
                var st = __vsp_getState(login);
                var primaryMeta = __vsp_variantMeta[url] || st.primaryMeta;
                if (__vsp_variantMeta[url]) {
                    __vsp_maybeAlignShadow(st, __vsp_variantMeta[url]);
                }
                var parsed = __vsp_parseMedia(url, text);
                if (parsed.verdict === "master" || parsed.verdict === "empty") {
                    return { handled: true, text: text };
                }
                var isInitial = !st.window.hasSeenContent;
                var hasAd = isInitial
                    ? (parsed.verdict === "full-ad" || parsed.verdict === "partial-ad" || parsed.hasPrefetchAd)
                    : parsed.hasActiveAdAtLiveEdge;
                if (hasAd) {
                    var now = Date.now();
                    st.lastPrimaryAdAt = now;
                    var lastEndMs = st.window.lastServedEndMs;
                    if (lastEndMs === null && st.window.lastCleanSnapshot) {
                        var seed = __vsp_buildCleanSeedSegments(st.window.lastCleanSnapshot);
                        if (seed.length && seed[seed.length - 1].pdtMs !== null) {
                            lastEndMs = seed[seed.length - 1].pdtMs + Math.round(seed[seed.length - 1].durationSec * 1000);
                        }
                    }
                    var shSegs = st.shadowParsed && st.shadowParsed.segments;
                    var shLastPdt = (shSegs && shSegs.length) ? shSegs[shSegs.length - 1].pdtMs : null;
                    var shLags = Boolean(lastEndMs !== null && shLastPdt !== null && shLastPdt < lastEndMs - 500);
                    var needFast = Boolean(st.shadowVariantUrl && (
                        (now - st.shadowFetchedAt) >= __vsp_STALE_ON_AD_MS ||
                        (shLags && (now - st.shadowFetchedAt) >= 200)
                    ));
                    if (needFast) {
                        await __vsp_refreshShadowNow(st);
                    }
                    if (!__vsp_isShadowFresh(st)) {
                        var warmP = __vsp_warmShadowAsync(st, true);
                        var waitMs = isInitial ? __vsp_PREROLL_WAIT_MS : __vsp_MIDROLL_WAIT_MS;
                        await Promise.race([
                            warmP,
                            new Promise(function(resolve){ setTimeout(resolve, waitMs); })
                        ]);
                    } else {
                        __vsp_scheduleRefresh(st);
                    }
                }
                var res = __vsp_decide({
                    variantUrl: url,
                    primaryParsed: parsed,
                    primaryRawText: text,
                    window: st.window,
                    shadowPlaylist: st.shadowParsed,
                    shadowVariantUrl: st.shadowVariantUrl,
                    shadowFresh: __vsp_isShadowFresh(st),
                    isInitialPlaylist: isInitial,
                    primaryMeta: primaryMeta,
                    shadowMeta: st.shadowVariantMeta
                });
                if (res.sourceUsed === "passthrough-fallback") {
                    return { handled: false, fallbackToClassic: true, text: text };
                }
                if (res.spliceEvent) {
                    var ev = res.spliceEvent;
                    __tp_postLog("info",
                        "🛡️ Swap+ jointure sur " + login + " : " +
                        (ev.sourceBefore.indexOf("shadow@") === 0 ? "ombre" : ev.sourceBefore) + " → " +
                        (ev.sourceAfter.indexOf("shadow@") === 0 ? "ombre" : ev.sourceAfter) +
                        " · Δ=" + (ev.deltaMs !== null ? (ev.deltaMs + " ms") : "n/a") +
                        " · discontinuité=" + (ev.discontinuityEmitted ? "oui" : "non (seamless)") +
                        " · discSeq=" + ev.discontinuitySequence,
                        true);
                }
                var adActive = res.sourceUsed === "shadow" ||
                    res.sourceUsed === "shadow-cooldown" ||
                    res.sourceUsed === "shadow-fallback" ||
                    res.sourceUsed === "hold" ||
                    (hasAd && res.sourceUsed !== "primary");
                var pod = hasAd ? __sp_podInfo(info || {}, text) : null;
                var shMeta = st.shadowVariantMeta;
                var shQuality = (shMeta && shMeta.height > 0)
                    ? (shMeta.height + "p" + (shMeta.frameRate >= 50 ? Math.round(shMeta.frameRate) : ""))
                    : "";
                if (adActive) {
                    var explicitPre = /X-TV-TWITCH-AD-ROLL-TYPE="PREROLL"/i.test(text);
                    var isMid = /X-TV-TWITCH-AD-ROLL-TYPE="MIDROLL"/i.test(text) || (!explicitPre && !isInitial);
                    if (!st.inAdBreak) {
                        st.inAdBreak = true;
                        st.adBreakStartAt = Date.now();
                        st.adBreakSplicesStart = st.window.spliceCount;
                        __tp_postLog("success",
                            "🛡️ Swap+ bloque la pub " + (isMid ? "(midroll)" : "(preroll)") + " sur " + login +
                            " via l'ombre " + (st.shadowPlayerType || "anonyme") + (shQuality ? (" (" + shQuality + ")") : ""));
                    }
                    __sp_post({
                        type: "spAd",
                        channel: login,
                        active: true,
                        midroll: isMid,
                        useAutoplayOverlay: false,
                        swapPlusActive: true,
                        stripping: false,
                        searching: false,
                        backupType: "swap_plus",
                        shadowType: st.shadowPlayerType || "ombre",
                        quality: shQuality,
                        pod: pod
                    });
                } else if (st.inAdBreak) {
                    var durSec = Math.round((Date.now() - st.adBreakStartAt) / 1000);
                    var brSplices = Math.max(0, st.window.spliceCount - st.adBreakSplicesStart);
                    st.inAdBreak = false;
                    st.hdAdHitTimes = [];
                    st.adHitCooldowns = {};
                    __tp_postLog("success",
                        "🛡️ Swap+ : fin de coupure pub sur " + login + " (" + durSec + " s · " + brSplices + " jointure(s))");
                    __sp_post({
                        type: "spAd",
                        channel: login,
                        active: false,
                        stripping: false,
                        swapPlusActive: true,
                        usedProxyInBreak: false
                    });
                }
                return { handled: true, text: res.outputPlaylist };
            }

            // Liste de segments, proxys coupés.
            function __sp_media(originalURL, response){
                var trimmedUrl = originalURL.trim();
                var info = __sp_byUrl[trimmedUrl];
                if (!info || !response || response.status !== 200) {
                    if (response && response.status === 200) {
                        return __tp_cleanAds(originalURL, response);
                    }
                    return response;
                }
                return response.text().then(async function(text){
                    if (__vsp_on() && !__vsp_isVodUrl(trimmedUrl) && !__vsp_isVodText(text)) {
                        if (info.swapPlusBypass && info.inAd) {
                            __vsp_bypass(info.channel);
                        } else {
                            info.swapPlusBypass = false;
                            try {
                                var vspRes = await __vsp_processMedia(trimmedUrl, text, info);
                                if (vspRes && vspRes.handled) {
                                    return vspRes.text;
                                }
                                if (vspRes && vspRes.fallbackToClassic) {
                                    info.swapPlusBypass = true;
                                    __tp_postLog("warn",
                                        "🛡️ Swap+ : ombre indisponible sur " + info.channel +
                                        " → bascule automatique sur le Swap classique (double lecteur)");
                                }
                            } catch(eVsp) {
                                __tp_postLog("warn", "🛡️ Swap+ erreur interne (passage d'origine) : " + ((eVsp && eVsp.message) || eVsp));
                                return text;
                            }
                        }
                    }
                    return __sp_processMedia(trimmedUrl, text, info).catch(function(){
                        return text;
                    });
                }).then(function(text){
                    return new Response(text, {
                        status: 200,
                        statusText: "OK",
                        headers: { "Content-Type": "application/vnd.apple.mpegurl" }
                    });
                });
            }
            // ============================================================
            // BYPASS VOD SUB-ONLY & RÉCUPÉRATION AUDIO VOD (DMCA)
            // ============================================================

            function __vod_subBypassOn(){
                return !__tp_config || __tp_config.vodSubOnlyBypass !== false;
            }

            function __vod_audioOn(){
                return !__tp_config || __tp_config.vodAudioRecovery !== false;
            }

            function __vod_createServingId(){
                var chars = "0123456789abcdefghijklmnopqrstuvwxyz";
                var out = "";
                for (var i = 0; i < 32; i++) {
                    out += chars.charAt(Math.floor(Math.random() * chars.length));
                }
                return out;
            }

            var __vod_resolutions = [
                { key: "chunked",    name: "chunked",  res: "1920x1080", fps: 60, bw: 8534030 },
                { key: "1440p60",    name: "1440p60",  res: "2560x1440", fps: 60, bw: 8000000 },
                { key: "1080p60",    name: "1080p60",  res: "1920x1080", fps: 60, bw: 6500000 },
                { key: "1080p30",    name: "1080p30",  res: "1920x1080", fps: 30, bw: 4500000 },
                { key: "720p60",     name: "720p60",   res: "1280x720",  fps: 60, bw: 3200000 },
                { key: "720p30",     name: "720p30",   res: "1280x720",  fps: 30, bw: 2200000 },
                { key: "480p30",     name: "480p",     res: "854x480",   fps: 30, bw: 1200000 },
                { key: "360p30",     name: "360p",     res: "640x360",   fps: 30, bw: 630000 },
                { key: "160p30",     name: "160p",     res: "284x160",   fps: 30, bw: 230000 },
                { key: "audio_only", name: "audio_only", res: "",        fps: 0,  bw: 160000, audioOnly: true }
            ];

            async function __vod_fetchGqlMeta(vodId){
                try {
                    var resp = await __tp_originalFetch.call(self, "https://gql.twitch.tv/gql", {
                        method: "POST",
                        headers: {
                            "Client-Id": "kimne78kx3ncx6brgo4mv6wki5h1ko",
                            "Accept": "application/json",
                            "Content-Type": "application/json"
                        },
                        body: JSON.stringify({
                            query: "query($id:ID!){video(id:$id){broadcastType createdAt seekPreviewsURL animatedPreviewURL owner{login}}}",
                            variables: { id: String(vodId) }
                        })
                    });
                    if (!resp || !resp.ok) return null;
                    var json = await resp.json();
                    return json && json.data && json.data.video ? json.data.video : null;
                } catch(e) {
                    return null;
                }
            }

            async function __vod_probeMp4Codec(playlistUrl, playlistText){
                try {
                    var initUri = "init-0.mp4";
                    var mapM = playlistText.match(/#EXT-X-MAP:[^\\n]*URI="([^"]+)"/i);
                    if (mapM && mapM[1]) {
                        initUri = mapM[1];
                    }
                    var initUrl = /^https?:\\/\\//i.test(initUri)
                        ? initUri
                        : playlistUrl.replace(/[^\\/]*(\\?.*)?$/, initUri);
                    var initResp = await __tp_originalFetch.call(self, initUrl, {
                        method: "GET",
                        headers: { "Range": "bytes=0-4095" },
                        credentials: "omit"
                    }).catch(function(){ return null; });
                    if (!initResp || (!initResp.ok && initResp.status !== 206)) {
                        initResp = await __tp_originalFetch.call(self, initUrl, {
                            method: "GET",
                            credentials: "omit"
                        }).catch(function(){ return null; });
                    }
                    if (initResp && (initResp.ok || initResp.status === 206)) {
                        var buf = await initResp.arrayBuffer();
                        var bytes = new Uint8Array(buf, 0, Math.min(buf.byteLength, 8192));
                        var ascii = "";
                        for (var i = 0; i < bytes.length; i++) {
                            var c = bytes[i];
                            ascii += (c >= 32 && c <= 126) ? String.fromCharCode(c) : " ";
                        }
                        if (ascii.indexOf("hev1") >= 0 || ascii.indexOf("hvc1") >= 0) return "hev1.1.6.L93.B0";
                        if (ascii.indexOf("av01") >= 0) return "av01.0.08M.08";
                        return "avc1.4D001E";
                    }
                } catch(e) {}
                return "hev1.1.6.L93.B0";
            }

            async function __vod_probeVariant(entry, urls){
                for (var i = 0; i < urls.length; i++) {
                    var candUrl = urls[i];
                    try {
                        var resp = await __tp_originalFetch.call(self, candUrl, {
                            method: "GET",
                            credentials: "omit"
                        });
                        if (!resp || !resp.ok) continue;
                        var text = await resp.text();
                        if (!text || text.indexOf("#EXTINF:") < 0) continue;
                        if (entry.audioOnly) {
                            return { entry: entry, url: candUrl, codec: "mp4a.40.2" };
                        }
                        var hasTs = /\\.ts(\\?|\\r|\\n|$)/i.test(text);
                        var hasMp4 = /\\.(?:mp4|m4s)(\\?|\\r|\\n|$)/i.test(text);
                        if (!hasTs && !hasMp4) continue;
                        var vCodec = hasTs ? "avc1.4D001E" : await __vod_probeMp4Codec(candUrl, text);
                        return { entry: entry, url: candUrl, codec: vCodec + ",mp4a.40.2" };
                    } catch(e) {}
                }
                return null;
            }

            async function __vod_handleUsher(ctx, input, init, originalURL){
                var response = await __tp_originalFetch.call(ctx, input, init);
                if (!response || response.status === 200 || !__vod_subBypassOn()) {
                    return response;
                }
                var vodM = originalURL.match(/\\/vod\\/(?:(v2)\\/)?(\\d+)\\.m3u8/i);
                if (!vodM || !vodM[2]) {
                    return response;
                }
                var isUsherV2 = Boolean(vodM[1]);
                var vodId = vodM[2];
                try {
                    var vodData = await __vod_fetchGqlMeta(vodId);
                    if (!vodData) {
                        return response;
                    }
                    var previewUrl = vodData.seekPreviewsURL || vodData.animatedPreviewURL;
                    if (!previewUrl) {
                        __tp_postLog("warn", "🔓 Bypass VOD sub-only : aperçu storyboard absent pour VOD #" + vodId);
                        return response;
                    }
                    var parsedPreview = new URL(previewUrl);
                    var domain = parsedPreview.host;
                    var pathParts = parsedPreview.pathname.split("/").filter(Boolean);
                    var sbIdx = -1;
                    for (var pi = 0; pi < pathParts.length; pi++) {
                        if (pathParts[pi].toLowerCase().indexOf("storyboards") >= 0) {
                            sbIdx = pi;
                            break;
                        }
                    }
                    if (sbIdx < 1) {
                        return response;
                    }
                    var vodSpecialID = pathParts[sbIdx - 1];
                    var basePrefix = parsedPreview.origin + "/" + pathParts.slice(0, sbIdx).join("/");
                    var broadcastType = String(vodData.broadcastType || "").toLowerCase();
                    var ownerLogin = vodData.owner && vodData.owner.login ? String(vodData.owner.login).toLowerCase() : "";
                    var isOldUpload = false;
                    if (broadcastType === "upload" && vodData.createdAt) {
                        var createdMs = Date.parse(vodData.createdAt);
                        var cutoffMs = Date.parse("2023-02-03T00:00:00Z");
                        if (isFinite(createdMs) && createdMs < cutoffMs) {
                            isOldUpload = true;
                        }
                    }

                    var probePromises = __vod_resolutions.map(function(entry){
                        var urls = [];
                        if (broadcastType === "highlight") {
                            urls.push(basePrefix + "/" + entry.key + "/highlight-" + vodId + ".m3u8");
                            urls.push(basePrefix + "/" + entry.key + "/index-dvr.m3u8");
                        } else if (isOldUpload && ownerLogin) {
                            urls.push("https://" + domain + "/" + ownerLogin + "/" + vodId + "/" + vodSpecialID + "/" + entry.key + "/index-dvr.m3u8");
                            urls.push(basePrefix + "/" + entry.key + "/index-dvr.m3u8");
                        } else {
                            urls.push(basePrefix + "/" + entry.key + "/index-dvr.m3u8");
                        }
                        return __vod_probeVariant(entry, urls);
                    });

                    var results = await Promise.all(probePromises);
                    var valid = results.filter(Boolean);
                    if (!valid.length) {
                        __tp_postLog("warn", "🔓 Bypass VOD sub-only : aucune qualité trouvée sur CloudFront pour VOD #" + vodId);
                        return response;
                    }

                    var outLines = [
                        "#EXTM3U",
                        '#EXT-X-TWITCH-INFO:ORIGIN="s3",B="false",REGION="EU",USER-IP="127.0.0.1",SERVING-ID="' + __vod_createServingId() + '",CLUSTER="cloudfront_vod",USER-COUNTRY="FR",MANIFEST-CLUSTER="cloudfront_vod"'
                    ];
                    for (var vi = 0; vi < valid.length; vi++) {
                        var item = valid[vi];
                        var e = item.entry;
                        var bw = Math.max(100000, e.bw - vi * 10);
                        if (isUsherV2) {
                            var srcKind = e.key === "chunked" ? "source" : "transcode";
                            if (e.audioOnly) {
                                outLines.push(
                                    '#EXT-X-STREAM-INF:BANDWIDTH=' + bw + ',CODECS="' + item.codec + '",STABLE-VARIANT-ID="' + e.key + '",IVS-NAME="' + e.name + '",IVS-VARIANT-SOURCE="' + srcKind + '"'
                                );
                            } else {
                                outLines.push(
                                    '#EXT-X-STREAM-INF:BANDWIDTH=' + bw + ',CODECS="' + item.codec + '",RESOLUTION=' + e.res + ',FRAME-RATE=' + e.fps + ',STABLE-VARIANT-ID="' + e.key + '",IVS-NAME="' + e.name + '",IVS-VARIANT-SOURCE="' + srcKind + '"'
                                );
                            }
                            outLines.push(item.url);
                        } else {
                            var defFlag = vi === 0 ? "YES" : "NO";
                            if (e.audioOnly) {
                                outLines.push('#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="audio_only",NAME="Audio Only",AUTOSELECT=NO,DEFAULT=NO');
                                outLines.push('#EXT-X-STREAM-INF:BANDWIDTH=' + bw + ',CODECS="' + item.codec + '",VIDEO="audio_only"');
                            } else {
                                outLines.push('#EXT-X-MEDIA:TYPE=VIDEO,GROUP-ID="' + e.key + '",NAME="' + e.name + '",AUTOSELECT=' + defFlag + ',DEFAULT=' + defFlag);
                                outLines.push('#EXT-X-STREAM-INF:BANDWIDTH=' + bw + ',CODECS="' + item.codec + '",RESOLUTION=' + e.res + ',VIDEO="' + e.key + '",FRAME-RATE=' + e.fps);
                            }
                            outLines.push(item.url);
                        }
                    }

                    __tp_postLog("success", "🔓 Bypass VOD sub-only activé sur VOD #" + vodId + " (" + valid.length + " qualité(s) via " + domain + ")");
                    return new Response(outLines.join("\\n") + "\\n", {
                        status: 200,
                        statusText: "OK",
                        headers: { "Content-Type": "application/vnd.apple.mpegurl" }
                    });
                } catch(eVod) {
                    __tp_postLog("warn", "🔓 Erreur bypass VOD sub-only : " + ((eVod && eVod.message) || eVod));
                    return response;
                }
            }

            // Moteur TvVodAudioRecovery dans le Worker (pages VOD /videos/...)
            var __vod_audio = {
                vodScope: "",
                playlistUrl: "",
                segmentModes: Object.create(null),
                failedToMuted: Object.create(null),
                fallbackByRewrittenUrl: Object.create(null),
                lastSegments: [],
                totalDurationMs: 0,
                loggedKey: ""
            };

            var __vod_audioSegRe = /^(.*\\/)?(\\d+)-(?:un)?muted\\.(mp4|m4s|ts)(\\?.*)?$/i;
            var __vod_audioCrRe = /\\/(\\d+)$/;

            function __vod_audioIsVodUrl(url){
                if (!url) return false;
                var l = String(url).toLowerCase();
                return (
                    l.indexOf(".cloudfront.net/") >= 0 ||
                    l.indexOf("vod-secure.twitch.tv/") >= 0 ||
                    l.indexOf("vod-metro.twitch.tv/") >= 0 ||
                    l.indexOf("vod-pop-secure.twitch.tv/") >= 0 ||
                    l.indexOf("index-dvr.m3u8") >= 0 ||
                    l.indexOf("index-muted-") >= 0 ||
                    l.indexOf("/highlight-") >= 0
                );
            }

            function __vod_audioIsLiveUrl(url){
                if (!url) return false;
                var l = String(url).toLowerCase();
                return (
                    l.indexOf("/api/channel/hls/") >= 0 ||
                    l.indexOf("/api/v2/channel/hls/") >= 0 ||
                    l.indexOf("playlist.ttvnw.net/") >= 0 ||
                    l.indexOf("video-weaver.") >= 0 ||
                    l.indexOf(".hls.ttvnw.net/") >= 0
                );
            }

            function __vod_audioIsLiveText(text){
                if (!text) return false;
                var u = String(text).toUpperCase();
                return (
                    u.indexOf("#EXT-X-TWITCH-LIVE-SEQUENCE") >= 0 ||
                    u.indexOf("#EXT-X-TWITCH-PREFETCH:") >= 0
                );
            }

            function __vod_audioScopeOf(url){
                try {
                    var u = new URL(url);
                    var parts = u.pathname.split("/").filter(Boolean);
                    if (parts.length >= 2) {
                        return u.host + "/" + parts.slice(0, parts.length - 2).join("/");
                    }
                    return u.host + "/" + (parts[0] || "");
                } catch(e) {
                    return String(url || "").split("?")[0];
                }
            }

            function __vod_audioResolveUrl(baseUrl, relOrAbs){
                if (/^https?:\\/\\//i.test(relOrAbs)) return relOrAbs;
                try {
                    return new URL(relOrAbs, baseUrl).href;
                } catch(e) {
                    var bd = String(baseUrl || "").split("?")[0].replace(/\\/[^\\/]*$/, "");
                    return bd + "/" + String(relOrAbs || "").replace(/^\\/+/, "");
                }
            }

            function __vod_audioSegUrlFor(seg, mode){
                if (mode === "UNMUTED") return seg.prefix + seg.number + "-unmuted." + seg.ext + seg.query;
                if (mode === "PLAIN") return seg.prefix + seg.number + "." + seg.ext + seg.query;
                return seg.prefix + seg.number + "-muted." + seg.ext + seg.query;
            }

            function __vod_audioMergeRanges(raw){
                if (!raw || !raw.length) return [];
                var sorted = raw.slice().sort(function(a, b){ return a[0] - b[0]; });
                var merged = [];
                var curS = sorted[0][0];
                var curE = sorted[0][1];
                for (var i = 1; i < sorted.length; i++) {
                    var s = sorted[i][0];
                    var e = sorted[i][1];
                    if (s <= curE + 500) {
                        if (e > curE) curE = e;
                    } else {
                        merged.push([curS, curE]);
                        curS = s;
                        curE = e;
                    }
                }
                merged.push([curS, curE]);
                return merged;
            }

            function __vod_audioParseLen(resp){
                try {
                    var cr = resp.headers && resp.headers.get("content-range");
                    if (cr) {
                        var m = cr.match(__vod_audioCrRe);
                        if (m && m[1]) {
                            var tot = parseInt(m[1], 10);
                            if (isFinite(tot)) return tot;
                        }
                    }
                    var cl = resp.headers && resp.headers.get("content-length");
                    if (cl !== null && cl !== "") {
                        var n = parseInt(cl, 10);
                        if (isFinite(n)) return n;
                    }
                } catch(e) {}
                return null;
            }

            async function __vod_audioProbeSingle(url){
                async function runRange(){
                    var ctrl = typeof AbortController === "function" ? new AbortController() : null;
                    var reqOpts = { method: "GET", headers: { "Range": "bytes=0-512" }, credentials: "omit" };
                    if (ctrl) reqOpts.signal = ctrl.signal;
                    var tid = ctrl ? setTimeout(function(){ try { ctrl.abort(); } catch(e) {} }, 6500) : null;
                    try {
                        var resp = await __tp_originalFetch.call(self, url, reqOpts);
                        var status = resp ? resp.status : 0;
                        if (!resp || !resp.ok) {
                            if (tid) clearTimeout(tid);
                            if (resp && resp.body && typeof resp.body.cancel === "function") {
                                try { resp.body.cancel(); } catch(eCan) {}
                            }
                            return { ok: false, httpCode: status, contentLength: null };
                        }
                        var hdrLen = __vod_audioParseLen(resp);
                        try {
                            var buf = await resp.arrayBuffer();
                            if (tid) clearTimeout(tid);
                            var got = buf ? buf.byteLength : 0;
                            var effLen = (hdrLen !== null && hdrLen > got) ? hdrLen : got;
                            return { ok: true, httpCode: status, contentLength: effLen };
                        } catch(eBuf) {
                            if (tid) clearTimeout(tid);
                            return { ok: true, httpCode: status, contentLength: hdrLen };
                        }
                    } catch(e) {
                        if (tid) clearTimeout(tid);
                        return { ok: false, httpCode: -1, contentLength: null };
                    }
                }
                async function runAbortedGet(){
                    var ctrl = typeof AbortController === "function" ? new AbortController() : null;
                    var reqOpts = { method: "GET", credentials: "omit" };
                    if (ctrl) reqOpts.signal = ctrl.signal;
                    var tid = ctrl ? setTimeout(function(){ try { ctrl.abort(); } catch(e) {} }, 6500) : null;
                    try {
                        var resp = await __tp_originalFetch.call(self, url, reqOpts);
                        if (tid) clearTimeout(tid);
                        var status = resp ? resp.status : 0;
                        var len = resp ? __vod_audioParseLen(resp) : null;
                        if (ctrl) { try { ctrl.abort(); } catch(eAb) {} }
                        return { ok: Boolean(resp && resp.ok), httpCode: status, contentLength: len };
                    } catch(e) {
                        if (tid) clearTimeout(tid);
                        return { ok: false, httpCode: -1, contentLength: null };
                    }
                }
                var r1 = await runRange();
                if (r1.ok || r1.httpCode === 403 || r1.httpCode === 404 || r1.httpCode === 410) return r1;
                if (r1.httpCode === 405 || r1.httpCode === 416) return await runAbortedGet();
                return await runRange();
            }

            function __vod_audioIsUsable(meta){
                return Boolean(meta && meta.ok && (meta.contentLength === null || meta.contentLength > 512));
            }

            async function __vod_audioProbePair(unmutedUrl, plainUrl){
                try {
                    var unmMeta = await __vod_audioProbeSingle(unmutedUrl);
                    if (__vod_audioIsUsable(unmMeta)) return "UNMUTED";
                    var plnMeta = await __vod_audioProbeSingle(plainUrl);
                    if (__vod_audioIsUsable(plnMeta)) return "PLAIN";
                } catch(e) {}
                return "MUTED";
            }

            function __vod_audioPublishState(){
                try {
                    if (!__tp_bc) return;
                    var enabled = __vod_audioOn();
                    var segs = __vod_audio.lastSegments || [];
                    var recRaw = [];
                    var mutRaw = [];
                    for (var i = 0; i < segs.length; i++) {
                        var seg = segs[i];
                        var isRec = Boolean(
                            enabled &&
                            !__vod_audio.failedToMuted[seg.segmentKey] &&
                            __vod_audio.segmentModes[seg.segmentKey] &&
                            __vod_audio.segmentModes[seg.segmentKey] !== "MUTED"
                        );
                        if (isRec) recRaw.push([seg.startMs, seg.endMs]);
                        else mutRaw.push([seg.startMs, seg.endMs]);
                    }
                    var recMerged = __vod_audioMergeRanges(recRaw);
                    var mutMerged = __vod_audioMergeRanges(mutRaw);
                    var recMs = 0;
                    for (var r = 0; r < recMerged.length; r++) recMs += Math.max(0, recMerged[r][1] - recMerged[r][0]);
                    var mutMs = 0;
                    for (var m = 0; m < mutMerged.length; m++) mutMs += Math.max(0, mutMerged[m][1] - mutMerged[m][0]);
                    __tp_bc.postMessage({
                        type: "vodAudioState",
                        tabId: __tp_tabId,
                        source: "native",
                        playlistUrl: __vod_audio.playlistUrl,
                        recoveredRanges: recMerged,
                        mutedRanges: mutMerged,
                        recoveredDurationMs: recMs,
                        mutedDurationMs: mutMs,
                        totalDurationMs: __vod_audio.totalDurationMs || 0
                    });
                } catch(e) {}
            }

            function __vod_audioGetFallback(url){
                return url ? (__vod_audio.fallbackByRewrittenUrl[url] || null) : null;
            }

            function __vod_audioMarkFailed(segmentKey){
                if (!segmentKey) return;
                __vod_audio.failedToMuted[segmentKey] = true;
                __vod_audio.segmentModes[segmentKey] = "MUTED";
                __vod_audioPublishState();
            }

            async function __vod_audioHandlePlaylist(originalURL, response){
                var text = await response.text();
                if (!text || __vod_audioIsLiveText(text) || text.indexOf("#EXT-X-STREAM-INF:") >= 0) {
                    return new Response(text, {
                        status: 200,
                        statusText: "OK",
                        headers: { "Content-Type": "application/vnd.apple.mpegurl" }
                    });
                }
                var scope = __vod_audioScopeOf(originalURL);
                if (__vod_audio.vodScope && __vod_audio.vodScope !== scope) {
                    __vod_audio.segmentModes = Object.create(null);
                    __vod_audio.failedToMuted = Object.create(null);
                    __vod_audio.fallbackByRewrittenUrl = Object.create(null);
                    __vod_audio.lastSegments = [];
                    __vod_audio.totalDurationMs = 0;
                    __vod_audio.loggedKey = "";
                }
                __vod_audio.vodScope = scope;
                __vod_audio.playlistUrl = originalURL;

                var lower = text.toLowerCase();
                if (lower.indexOf("-muted.") < 0 && lower.indexOf("-unmuted.") < 0) {
                    __vod_audio.lastSegments = [];
                    __vod_audio.totalDurationMs = 0;
                    __vod_audioPublishState();
                    return new Response(text, {
                        status: 200,
                        statusText: "OK",
                        headers: { "Content-Type": "application/vnd.apple.mpegurl" }
                    });
                }

                var baseDir = String(originalURL || "").split("?")[0].replace(/\\/[^\\/]*$/, "");
                var lineEnding = text.indexOf("\\r\\n") >= 0 ? "\\r\\n" : "\\n";
                var rawLines = text.split(/\\r\\n|\\n/);
                var parsed = [];
                var elapsedMs = 0;
                var pendingDurMs = 0;

                for (var idx = 0; idx < rawLines.length; idx++) {
                    var trimmed = rawLines[idx].trim();
                    if (!trimmed) continue;
                    if (trimmed.charAt(0) === "#") {
                        if (trimmed.indexOf("#EXTINF:") === 0) {
                            var secs = parseFloat(trimmed.slice(8).split(",")[0].trim());
                            if (isFinite(secs) && secs > 0) {
                                pendingDurMs = Math.round(secs * 1000);
                            }
                        }
                        continue;
                    }
                    var startMs = elapsedMs;
                    var durMs = pendingDurMs > 0 ? pendingDurMs : 10000;
                    var endMs = startMs + durMs;
                    elapsedMs = endMs;
                    pendingDurMs = 0;

                    var m = __vod_audioSegRe.exec(trimmed);
                    if (!m) continue;
                    var prefix = m[1] || "";
                    var num = m[2];
                    var ext = m[3];
                    var query = m[4] || "";
                    parsed.push({
                        lineIndex: idx,
                        baseDir: baseDir,
                        prefix: prefix,
                        number: num,
                        ext: ext,
                        query: query,
                        startMs: startMs,
                        endMs: endMs,
                        segmentKey: baseDir + "/" + prefix + num + "." + ext
                    });
                }

                __vod_audio.totalDurationMs = elapsedMs;
                if (!parsed.length) {
                    __vod_audio.lastSegments = [];
                    __vod_audioPublishState();
                    return new Response(text, {
                        status: 200,
                        statusText: "OK",
                        headers: { "Content-Type": "application/vnd.apple.mpegurl" }
                    });
                }

                var enabled = __vod_audioOn();
                if (enabled) {
                    var ranges = [];
                    for (var pi = 0; pi < parsed.length; pi++) {
                        var curSeg = parsed[pi];
                        var lastR = ranges.length ? ranges[ranges.length - 1] : null;
                        if (lastR && (curSeg.startMs - lastR[lastR.length - 1].endMs) <= 500) {
                            lastR.push(curSeg);
                        } else {
                            ranges.push([curSeg]);
                        }
                    }
                    var tasks = [];
                    for (var ri = 0; ri < ranges.length; ri++) {
                        var unresolved = ranges[ri].filter(function(seg){
                            return !__vod_audio.failedToMuted[seg.segmentKey] && !__vod_audio.segmentModes[seg.segmentKey];
                        });
                        if (!unresolved.length) continue;
                        var cands = [unresolved[0], unresolved[Math.floor(unresolved.length / 2)], unresolved[unresolved.length - 1]];
                        var reps = [];
                        var seen = Object.create(null);
                        for (var ci = 0; ci < cands.length; ci++) {
                            if (!seen[cands[ci].segmentKey]) {
                                seen[cands[ci].segmentKey] = true;
                                reps.push(cands[ci]);
                            }
                        }
                        tasks.push({ unresolved: unresolved, reps: reps });
                    }
                    var cursor = 0;
                    async function runWorker(){
                        while (cursor < tasks.length) {
                            var t = tasks[cursor++];
                            var repModes = await Promise.all(t.reps.map(async function(rep){
                                var unmAbs = __vod_audioResolveUrl(originalURL, __vod_audioSegUrlFor(rep, "UNMUTED"));
                                var plnAbs = __vod_audioResolveUrl(originalURL, __vod_audioSegUrlFor(rep, "PLAIN"));
                                var mode = await __vod_audioProbePair(unmAbs, plnAbs);
                                __vod_audio.segmentModes[rep.segmentKey] = mode;
                                return mode;
                            }));
                            var needed = Math.floor((repModes.length + 1) / 2);
                            var unmHits = 0;
                            var plnHits = 0;
                            for (var k = 0; k < repModes.length; k++) {
                                if (repModes[k] === "UNMUTED") unmHits++;
                                else if (repModes[k] === "PLAIN") plnHits++;
                            }
                            var rangeMode = "MUTED";
                            if (unmHits >= needed) rangeMode = "UNMUTED";
                            else if (plnHits >= needed) rangeMode = "PLAIN";
                            else if (unmHits + plnHits >= needed) rangeMode = (unmHits >= plnHits ? "UNMUTED" : "PLAIN");
                            for (var ui = 0; ui < t.unresolved.length; ui++) {
                                var sk = t.unresolved[ui].segmentKey;
                                if (!__vod_audio.segmentModes[sk]) {
                                    __vod_audio.segmentModes[sk] = rangeMode;
                                }
                            }
                        }
                    }
                    // Sonde plage par plage (3 repères en parallèle par plage) pour éviter la saturation CORS CloudFront
                    await runWorker();
                }

                var recoveredCount = 0;
                var mutedCount = 0;
                for (var si = 0; si < parsed.length; si++) {
                    var seg = parsed[si];
                    var chosen = (!enabled || __vod_audio.failedToMuted[seg.segmentKey])
                        ? "MUTED"
                        : (__vod_audio.segmentModes[seg.segmentKey] || "MUTED");
                    var rewrittenLine = __vod_audioSegUrlFor(seg, chosen);
                    rawLines[seg.lineIndex] = rewrittenLine;
                    if (chosen !== "MUTED") {
                        recoveredCount++;
                        var rewrittenAbs = __vod_audioResolveUrl(originalURL, rewrittenLine);
                        var mutedAbs = __vod_audioResolveUrl(originalURL, __vod_audioSegUrlFor(seg, "MUTED"));
                        __vod_audio.fallbackByRewrittenUrl[rewrittenAbs] = {
                            segmentKey: seg.segmentKey,
                            mutedAbs: mutedAbs
                        };
                    } else {
                        mutedCount++;
                    }
                }

                __vod_audio.lastSegments = parsed;
                __vod_audioPublishState();
                var logSig = scope + ":" + recoveredCount + ":" + mutedCount;
                if (enabled && recoveredCount > 0 && __vod_audio.loggedKey !== logSig) {
                    __vod_audio.loggedKey = logSig;
                    __tp_postLog("success", "🎵 Audio VOD (DMCA) récupéré : " + recoveredCount + " segment(s) restauré(s)" + (mutedCount > 0 ? (" · " + mutedCount + " resté(s) muet(s)") : ""));
                }

                return new Response(rawLines.join(lineEnding), {
                    status: 200,
                    statusText: "OK",
                    headers: { "Content-Type": "application/vnd.apple.mpegurl" }
                });
            }

            self.fetch = function(input, init){
                var originalURL = "";

                try {
                    if (
                        typeof input === "string"
                    ) {
                        originalURL = input;
                    } else if (
                        input &&
                        input.url
                    ) {
                        originalURL =
                            input.url;
                    }
                } catch(e) {}

                if (/^https?:\\/\\/(?:[a-z0-9-]+\\.)*(?:amazon-adsystem\\.com|edge\\.ads\\.twitch\\.tv|imasdk\\.googleapis\\.com|(?:securepubads|pubads|googleads)\\.g\\.doubleclick\\.net|googlesyndication\\.com|flashtalking\\.com|moatads\\.com)(?:\\/|$|[?#])/i.test(originalURL)) {
                    return Promise.reject(new TypeError("Failed to fetch"));
                }

                var lowerURL =
                    originalURL.toLowerCase();
                var isUsher =
                    lowerURL.indexOf(
                        "usher.ttvnw.net"
                    ) >= 0
                    ||
                    lowerURL.indexOf(
                        "usher.twitchapps.com"
                    ) >= 0;

                if (isUsher && /\\/vod\\/(?:v2\\/)?\\d+\\.m3u8/i.test(originalURL)) {
                    return __vod_handleUsher(this, input, init, originalURL);
                }

                if (!isUsher) {
                    var trimmedOriginalURL = originalURL.trim();
                    var isAdSegRequest = !!__sp_adSegs[trimmedOriginalURL];
                    var __vod_fb = __vod_audioGetFallback(trimmedOriginalURL);
                    var __tp_passthrough;
                    if (__vod_fb && __vod_audio.failedToMuted[__vod_fb.segmentKey]) {
                        __tp_passthrough = __tp_originalFetch.call(this, __vod_fb.mutedAbs, init);
                    } else {
                        __tp_passthrough = __tp_originalFetch.call(this, input, init);
                        if (__vod_fb) {
                            __tp_passthrough = __tp_passthrough.then(function(resp){
                                if (resp && (resp.status === 403 || resp.status === 404 || resp.status === 410)) {
                                    __vod_audioMarkFailed(__vod_fb.segmentKey);
                                    return __tp_originalFetch.call(self, __vod_fb.mutedAbs, init);
                                }
                                return resp;
                            });
                        }
                    }
                    var isKnownVariantUrl = !!__sp_byUrl[trimmedOriginalURL];
                    if (
                        __tp_dvrSpan > 0 &&
                        (lowerURL.indexOf(".m3u8") >= 0 || isKnownVariantUrl)
                    ) {
                        __tp_dvrDiagOnce("playlist",
                            "Liste de segments vue (mémoire " + (__tp_dvrActive() ? "active" : "inactive") + ")");
                    }

                    if (lowerURL.indexOf(".m3u8") >= 0 || isKnownVariantUrl) {
                        __tp_passthrough = __tp_passthrough.then(
                            function(response){
                                __tp_diagPlaylist(originalURL, response);
                                if (!isKnownVariantUrl && __vod_audioIsVodUrl(originalURL) && !__vod_audioIsLiveUrl(originalURL) && response && response.status === 200) {
                                    return __vod_audioHandlePlaylist(originalURL, response);
                                }
                                return (__sp_on() || isKnownVariantUrl)
                                    ? __sp_media(originalURL, response)
                                    : __tp_cleanAds(originalURL, response);
                            }
                        );
                    }
                    if (__tp_isSegmentURL(lowerURL) || Boolean(__sp_segEndPdts[trimmedOriginalURL])) {
                        if (isAdSegRequest) {
                            return __tp_passthrough;
                        }
                        var segMetaPre = __sp_segEndPdts[trimmedOriginalURL] || null;
                        var isPrefetchReq = !!(segMetaPre && segMetaPre.isPrefetch);
                        var trackExitNow = Boolean(__sp_on() && __sp_trackingExitSegs());
                        var trackAnySeg = Boolean(trackExitNow || (__sp_on() && segMetaPre));
                        if (trackAnySeg) {
                            __sp_inFlightLive++;
                            if (!isPrefetchReq) {
                                __sp_inFlightRegular++;
                            }
                        }
                        var releasedInFlight = false;
                        function __sp_releaseLiveSlot(){
                            if (trackAnySeg && !releasedInFlight) {
                                releasedInFlight = true;
                                __sp_inFlightLive = Math.max(0, __sp_inFlightLive - 1);
                                if (!isPrefetchReq) {
                                    __sp_inFlightRegular = Math.max(0, __sp_inFlightRegular - 1);
                                }
                            }
                        }
                        return __tp_measureResponse(
                            __tp_passthrough
                        ).then(function(response){
                            if (
                                response &&
                                response.status === 200 &&
                                trackAnySeg
                            ) {
                                try {
                                    response
                                        .clone()
                                        .arrayBuffer()
                                        .then(function(){
                                            __sp_releaseLiveSlot();
                                            var doneNow = Date.now();
                                            __sp_doneSegs[trimmedOriginalURL] = doneNow;
                                            var segMeta = __sp_segEndPdts[trimmedOriginalURL];
                                            if (
                                                segMeta &&
                                                segMeta.endPdt > 0 &&
                                                (trackExitNow || (doneNow - __sp_lastIdleSegPostAt) >= 2800)
                                            ) {
                                                if (!trackExitNow) {
                                                    __sp_lastIdleSegPostAt = doneNow;
                                                }
                                                __sp_post({
                                                    type: "spMainSegDone",
                                                    channel: segMeta.channel,
                                                    endPdt: segMeta.endPdt,
                                                    dur: segMeta.dur || 2,
                                                    isPrefetch: !!segMeta.isPrefetch,
                                                    inFlight: __sp_inFlightRegular
                                                });
                                            }
                                        })
                                        .catch(function(){
                                            __sp_releaseLiveSlot();
                                        });
                                } catch(eDoneSeg) {
                                    __sp_releaseLiveSlot();
                                }
                            } else {
                                __sp_releaseLiveSlot();
                            }
                            __tp_dvrCapture(
                                originalURL,
                                response
                            );
                            return response;
                        }, function(err){
                            __sp_releaseLiveSlot();
                            throw err;
                        });
                    }

                    // Le playlist média est la seule source qui
                    // donne la durée de chaque segment ; sans elle
                    // le DVR ne saurait pas reconstruire un m3u8.
                    if (
                        __tp_dvrActive() &&
                        lowerURL.indexOf(".m3u8") >= 0
                    ) {
                        return __tp_passthrough.then(
                            function(response){
                                try {
                                    response
                                        .clone()
                                        .text()
                                        .then(function(text){
                                            __tp_dvrNotePlaylist(
                                                originalURL,
                                                text
                                            );
                                        })
                                        .catch(function(){});
                                } catch(e) {}

                                return response;
                            }
                        );
                    }

                    return __tp_passthrough;
                }

                console.log(
                    "[TwitchProxy] Usher détecté:",
                    originalURL
                );
                var isHls =
                    lowerURL.indexOf(
                        "/hls/"
                    ) >= 0
                    ||
                    /\\.m3u8([?#]|$)/i.test(
                        originalURL
                    );

                if (!isHls) {
                    console.log(
                        "[TwitchProxy] Usher non-HLS → original"
                    );
                    return __tp_originalFetch.call(
                        this,
                        input,
                        init
                    );
                }

                var channel =
                    __tp_getChannel(
                        originalURL
                    );

                if (!channel) {
                    console.warn(
                        "[TwitchProxy] Channel introuvable"
                    );
                    return __tp_originalFetch.call(
                        this,
                        input,
                        init
                    );
                }

                if (
                    __tp_lastChannel &&
                    __tp_lastChannel !== channel
                ) {
                    __tp_dvrClear();
                    __tp_dvrUnsupported = false;
                }

                __tp_lastChannel = channel;
                __tp_dvrSyncConfig();
                var __tp_usherN = ++__tp_usherCount;
                var __tp_ptype = __tp_playerType(originalURL);
                if (__sp_on() || (__tp_channelAll403[channel] && __tp_channelAll403[channel] > Date.now() - 600000)) {
                    return __sp_usher(this, input, init, originalURL, channel, __tp_usherN, __tp_ptype);
                }
                if (__tp_ptype !== "site") {
                    __tp_postLog("warn",
                        "Demande de flux n°" + __tp_usherN + " pour " + channel +
                        " venant de la " + __tp_playerTypeLabel(__tp_ptype) +
                        " : elle passe par les proxys comme les autres");
                }

                var enabled =
                    (
                        __tp_config &&
                        Array.isArray(
                            __tp_config.proxies
                        )
                    )
                    ?
                    __tp_config.proxies.filter(
                        function(proxy){
                            return proxy.enabled && !proxy.quarantine &&
                                !(proxy.stallSkipUntil > Date.now());
                        }
                    )
                    :
                    [];

                // Le chien de garde a écarté le proxy qui figeait : s'il
                // était le seul, on le garde plutôt que de passer par Twitch.
                if (
                    !enabled.length &&
                    __tp_config &&
                    Array.isArray(__tp_config.proxies)
                ) {
                    enabled = __tp_config.proxies.filter(
                        function(proxy){
                            return proxy.enabled && !proxy.quarantine;
                        }
                    );
                }

                if (!enabled.length) {
                    console.warn(
                        "[TwitchProxy] Aucun proxy activé → Twitch"
                    );

                    __tp_active = {
                        channel: channel,
                        proxyName: null,
                        direct: true,
                        country: null
                    };
                    return __tp_noteDirect(
                        __tp_originalFetch.call(this, input, init),
                        "Twitch direct, aucun proxy actif",
                        __tp_ptype,
                        __tp_usherN
                    );
                }

                console.log(
                    "[TwitchProxy] ================================="
                );
                console.log(
                    "[TwitchProxy] Channel :",
                    channel
                );
                console.log(
                    "[TwitchProxy] Proxys actifs :",
                    enabled.map(
                        function(p){
                            return p.name;
                        }
                    )
                );
                console.log(
                    "[TwitchProxy] ================================="
                );
                var timeout =
                    (
                        __tp_config &&
                        __tp_config.timeout
                    )
                    ||
                    4000;
                var fallbackEnabled =
                    !(
                        __tp_config &&
                        __tp_config.fallback === false
                    );

                // Les proxys sont tentés en PARALLÈLE (au lieu
                // d'un par un) : on garde le premier qui répond
                // avec un manifest HLS valide et on annule les
                // autres tentatives encore en vol.
                var controllers =
                    [];
                var winnerFound =
                    false;
                var winnerResponse =
                    null;
                console.log(
                    "[TwitchProxy] Lancement en parallèle sur " +
                    enabled.length +
                    " proxys :",
                    enabled.map(
                        function(proxy){
                            return {
                                name: proxy.name,
                                url: __tp_buildURL(proxy, channel)
                            };
                        }
                    )
                );
                var __tp_winnerSignal = null;
                var __tp_winnerPromise = new Promise(function(resolve){
                    __tp_winnerSignal = resolve;
                });

                // Les refus sont gardés de côté jusqu'à l'issue de la course :
                // sur une chaîne hors ligne, ils ne veulent rien dire.
                var __tp_refusals = [];
                var __tp_refusalsOpen = true;
                var __tp_had403 = false;
                function __tp_refuse(proxy, reason){
                    if (reason === "HTTP 403") {
                        __tp_had403 = true;
                    }
                    if (__tp_refusalsOpen) {
                        __tp_refusals.push([proxy, reason]);
                    } else {
                        __tp_logRefusal(proxy, channel, reason);
                    }
                }
                function __tp_flushRefusals(show){
                    __tp_refusalsOpen = false;
                    if (show) {
                        __tp_refusals.forEach(function(item){
                            __tp_logRefusal(item[0], channel, item[1]);
                        });
                    }
                    __tp_refusals = [];
                }

                var __tp_runOne =
                        function(proxy){
                            var controller =
                                new AbortController();
                            controllers.push(
                                controller
                            );
                            var proxyURL =
                                __tp_buildURL(
                                    proxy,
                                    channel
                                );
                            var start =
                                performance.now();
                            return __tp_fetchProxy(
                                proxyURL,
                                init,
                                timeout,
                                controller
                            )
                            .then(
                                function(response){
                                    return __tp_validateResponse(
                                        response
                                    )
                                    .then(
                                        function(valid){
                                            if (!valid) {

                                                // Réponse coupée parce qu'un autre proxy
                                                // a déjà gagné : ce n'est pas un refus.
                                                if (winnerFound && !response.__tp_reason) {
                                                    return;
                                                }

                                                __tp_refuse(
                                                    proxy,
                                                    response.__tp_reason || "réponse invalide"
                                                );
                                                return;
                                            }

                                            if (
                                                winnerFound
                                            ) {
                                                return;
                                            }

                                            winnerFound = true;
                                            winnerResponse =
                                                response;
                                            if (__tp_winnerSignal) {
                                                __tp_winnerSignal();
                                            }
                                            __tp_flushRefusals(true);
                                            var elapsed =
                                                Math.round(
                                                    performance.now()
                                                    -
                                                    start
                                                );
                                            console.log(
                                                "[TwitchProxy] 🟢 Proxy OK:",
                                                proxy.name,
                                                response.status,
                                                elapsed + "ms"
                                            );
                                            controllers.forEach(
                                                function(other){
                                                    if (
                                                        other !==
                                                        controller
                                                    ) {
                                                        try {
                                                            other.abort();
                                                        } catch(e) {}
                                                    }
                                                }
                                            );

                                            __tp_active = {
                                                channel: channel,
                                                proxyName: proxy.name,
                                                direct: false,
                                                country: response.__tp_country || null,
                                                media: response.__tp_media || []
                                            };
                                            __tp_noteOrigin(
                                                response.__tp_mediaInfo,
                                                "proxy " + proxy.name +
                                                    (response.__tp_country ? " jeton " + response.__tp_country : ""),
                                                __tp_ptype,
                                                __tp_usherN
                                            );

                                            if (__tp_bc) {
                                                try {
                                                    __tp_bc.postMessage({
                                                        type: "activeProxy",
                                                        tabId: __tp_tabId,
                                                        proxyId: proxy.id,
                                                        usher: __tp_usherN,
                                                        playerType: __tp_ptype,
                                                        proxyName: proxy.name,
                                                        channel: channel,
                                                        direct: false,
                                                        country: response.__tp_country || null,

                                                        // Temps reellement mis par CE proxy pour
                                                        // rendre un manifest valide, pendant la
                                                        // vraie lecture. A ne pas confondre avec
                                                        // la latence des tests : celle-ci est
                                                        // subie, l'autre est provoquee.
                                                        latency: elapsed,

                                                        timestamp: Date.now()
                                                    });
                                                } catch(e) {}
                                            }
                                        }
                                    );
                                }
                            )
                            .catch(
                                function(error){
                                    if (
                                        error &&
                                        error.name === "AbortError"
                                    ) {
                                        return;
                                    }

                                    __tp_refuse(
                                        proxy,
                                        error && error.message === "Proxy timeout"
                                            ? "pas de réponse avant le délai (" + timeout + " ms)"
                                            : "erreur réseau (" +
                                                ((error && error.message) || error) + ")"
                                    );
                                    if (/^http:/i.test(proxy.url || "")) {
                                        console.warn(
                                            "[TwitchProxy] " + proxy.name +
                                            " est en http:// : le navigateur bloque cette adresse sur Twitch (https). Il faut une adresse en https://."
                                        );
                                    }
                                }
                            );
                        };

                // Paliers : chaque proxy perso est essayé SEUL, dans
                // l'ordre choisi ; le suivant démarre au bout de 3 s, ou
                // tout de suite si le précédent a échoué. Les autres
                // passent ensuite tous ensemble. Sans proxy perso, un
                // seul palier : la course habituelle.
                var __tp_customs = enabled.filter(function(p){ return p.custom; });
                var __tp_others = enabled.filter(function(p){ return !p.custom; });
                var __tp_tiers = __tp_customs.map(function(p){ return [p]; });
                if (__tp_others.length) {
                    __tp_tiers.push(__tp_others);
                }
                if (__tp_customs.length) {
                    console.log(
                        "[TwitchProxy] Proxys perso en priorité :",
                        __tp_customs.map(function(p){ return p.name; })
                    );
                }
                var attempts = [];
                var __tp_gate = Promise.resolve();
                var __tp_prevDone = null;
                __tp_tiers.forEach(function(tier, index){
                    var previous = __tp_prevDone;
                    var gate = index === 0
                        ? __tp_gate
                        : __tp_gate.then(function(){
                            return new Promise(function(resolve){
                                var timer = setTimeout(resolve, 3000);
                                previous.then(function(){
                                    clearTimeout(timer);
                                    resolve();
                                });
                            });
                        });
                    __tp_gate = gate;
                    var tierAttempts = tier.map(function(proxy){
                        return gate.then(function(){
                            if (winnerFound) {
                                return;
                            }
                            if (index > 0) {
                                console.log("[TwitchProxy] Au tour de :", proxy.name);
                            }
                            return __tp_runOne(proxy);
                        });
                    });
                    __tp_prevDone = Promise.all(tierAttempts);
                    attempts = attempts.concat(tierAttempts);
                });

                // Le gagnant répond tout de suite, sans attendre que
                // les paliers suivants aient fini leur délai.
                return Promise.race([
                    Promise.all(attempts),
                    __tp_winnerPromise
                ])
                .then(
                    function(){
                        if (
                            winnerResponse
                        ) {
                            return winnerResponse;
                        }

                        var __tp_self = this;

                        function __tp_allFailed(response, error){
                            __tp_flushRefusals(true);
                            console.warn(
                                "[TwitchProxy] Tous les proxys ont échoué"
                            );

                            __tp_active = {
                                channel: channel,
                                proxyName: null,
                                direct: true,
                                country: null
                            };

                            if (__tp_bc) {
                                try {
                                    __tp_bc.postMessage({
                                        type: "activeProxy",
                                        tabId: __tp_tabId,
                                        usher: __tp_usherN,
                                        playerType: __tp_ptype,
                                        proxyId: null,
                                        proxyName: null,
                                        channel: channel,
                                        direct: true,
                                        proxy403: __tp_had403,

                                        // Combien de proxys ont ete mis en
                                        // course avant d'abandonner.
                                        tried: enabled.length,

                                        timestamp: Date.now()
                                    });

                                    __tp_bc.postMessage({
                                        type: "log",
                                        tabId: __tp_tabId,
                                        level: "error",
                                        msg: "Tous les proxys ont échoué pour " + channel
                                    });
                                } catch(e) {}
                            }

                            // Repli refusé : on rend une erreur au lecteur
                            // au lieu de laisser Twitch servir le flux.
                            if (!fallbackEnabled) {
                                console.warn(
                                    "[TwitchProxy] Repli désactivé → lecture abandonnée"
                                );
                                return new Response(
                                    "",
                                    {
                                        status: 502,
                                        statusText:
                                            "TwitchProxy: aucun proxy disponible"
                                    }
                                );
                            }

                            console.log(
                                "[TwitchProxy] → Fallback Twitch + relais anti-pub VAFT"
                            );

                            if (!response) {
                                return Promise.reject(error);
                            }

                            if (response.status === 200) {
                                if (__tp_had403) {
                                    __tp_channelAll403[channel] = Date.now();
                                }
                                return response.text().then(function(text){
                                    var prevInfo = __sp_streams[channel];
                                    var prevEndAt = (prevInfo && prevInfo.lastEndAt && (Date.now() - prevInfo.lastEndAt) < 45000)
                                        ? prevInfo.lastEndAt
                                        : 0;
                                    var prevMinPdt = prevEndAt ? (prevInfo.postAdMinPdt || 0) : 0;
                                    if (prevInfo) {
                                        __sp_forget(prevInfo);
                                    }
                                    var info = __sp_readMaster(channel, text, originalURL);
                                    if (prevEndAt) {
                                        info.lastEndAt = prevEndAt;
                                        info.postAdMinPdt = prevMinPdt;
                                        info.postAdReloadSeen = true;
                                    }
                                    __sp_streams[channel] = info;
                                    info.lastSeenAt = Date.now();
                                    if (__tp_ptype) {
                                        info.activePlayerType = __tp_ptype;
                                    }
                                    __sp_warmBackups(info);
                                    var out = __sp_withServerTime(
                                        info.usingModified && info.modified ? info.modified : info.master,
                                        text,
                                        info.v2
                                    );
                                    __tp_noteOrigin(
                                        __tp_parseMediaInfo(out),
                                        "Twitch direct + relais anti-pub sans proxy (VAFT) suite au refus des proxys",
                                        __tp_ptype,
                                        __tp_usherN
                                    );
                                    __tp_postLog(
                                        "info",
                                        "🛡️ Proxys indisponibles ou refusés (ex: HTTP 403) sur " + channel +
                                        " : bascule automatique sur le bloqueur interne sans proxy (VAFT)"
                                    );
                                    return new Response(out, {
                                        status: 200,
                                        statusText: "OK",
                                        headers: { "Content-Type": "application/vnd.apple.mpegurl" }
                                    });
                                }).catch(function(){
                                    return response;
                                });
                            }

                            return response;
                        }

                        // Twitch lui-même n'a rien (404) : la chaîne est
                        // hors ligne, les proxys n'y sont pour rien. Sa
                        // réponse vide est rendue telle quelle : aucune
                        // pub ne peut passer par un flux qui n'existe pas.
                        return __tp_originalFetch.call(__tp_self, input, init)
                            .then(function(response){
                                if (response && response.status === 404) {
                                    __tp_flushRefusals(false);
                                    console.log(
                                        "[TwitchProxy] " + channel + " hors ligne : rien à lire"
                                    );

                                    if (__tp_bc) {
                                        try {
                                            __tp_bc.postMessage({
                                                type: "channelOffline",
                                                tabId: __tp_tabId,
                                                channel: channel
                                            });
                                        } catch(e) {}
                                    }

                                    return response;
                                }

                                return __tp_allFailed(response, null);
                            }, function(error){
                                return __tp_allFailed(null, error);
                            });
                    }.bind(this)
                );
            };
        `);

        lines.push('})();');

        return lines.join('\n');
    }

    // ============================================================
    // LECTURE BLOB WORKER
    // ============================================================

    function getBlobCode(blobURL) {
        try {
            var xhr = new XMLHttpRequest();

            xhr.open('GET', blobURL, false);

            xhr.send(null);

            if (xhr.status >= 200 && xhr.status < 300) {
                return xhr.responseText;
            }
        } catch (e) {
            console.warn('[TwitchProxy] Lecture Blob impossible:', e);
        }

        return null;
    }

