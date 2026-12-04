    // ============================================================
    // RETOUR ARRIÈRE (DVR)
    // ============================================================
    //
    // Un seul lecteur, deux sources :
    //
    //   mémoire — les segments que le Worker garde pour CETTE
    //             chaîne, quand elle a été armée dans le menu.
    //             Marche partout, profondeur = ce qui a été
    //             enregistré depuis qu'on l'a armée.
    //
    //   VOD     — l'enregistrement que Twitch fabrique en parallèle
    //             du live, quand le streamer l'a activé. Profondeur
    //             = tout le stream, zéro mémoire, mais une
    //             quinzaine de secondes de retard : il n'a pas
    //             encore la toute fin.
    //
    // La source la plus proche du direct gagne. Le VOD ne remplace
    // donc jamais la mémoire, il prolonge ce qu'elle ne couvre pas.

    var dvrSegments = [];
    var dvrSegmentsChannel = null;
    var dvrSegmentsSpan = 0;

    // Octets réellement retenus par le Worker, qu'il annonce avec
    // chaque segment. Une estimation dit ce que ça VA coûter ; ça,
    // c'est ce que ça coûte.
    var dvrSegmentsBytes = 0;

    // Heure murale du segment le plus récent reçu. La mémoire ne
    // s'arrête plus forcément au direct : mettre le lecteur Twitch
    // en pause gèle aussi ce qu'elle enregistre, et sans cette date
    // on rejouait un décalage de toute la durée de la pause.
    var dvrSegmentsEndWall = 0;

    var dvrOverlay = null;
    var dvrVideo = null;
    var dvrHls = null;
    var dvrNativeBar = null;
    var dvrNativeInfo = null;
    var dvrNativeUnbind = null;

    function dvrQuery(selector) {
        return (dvrOverlay && dvrOverlay.querySelector(selector)) ||
            (dvrNativeBar && dvrNativeBar.querySelector(selector)) ||
            (dvrNativeInfo && dvrNativeInfo.querySelector(selector));
    }

    function dvrFindPlayerRoot() {
        var video = (dvrLiveVideo && dvrLiveVideo.isConnected) ? dvrLiveVideo : findPlaybackVideo();
        if (video && video.isConnected) {
            var p = video.closest('.video-player');
            if (p) return p;
        }
        return document.querySelector(
            '.channel-root__player .video-player, .persistent-player .video-player, .video-player, .channel-root__player'
        );
    }

    function dvrNativeControls() {
        var player = dvrFindPlayerRoot();
        return player && player.querySelector('[data-a-target="player-controls"]');
    }

    var dvrChannelInUse = null;
    var dvrSourceKind = null;

    // Heure murale correspondant à l'instant 0 de la source en
    // cours. C'est la seule chose à connaître pour convertir une
    // position de lecture en « il y a X secondes », et elle rend les
    // deux sources interchangeables.
    var dvrSourceStartWall = 0;

    var dvrPlaylistUrl = null;
    var dvrLiveVideo = null;
    var dvrTicker = null;
    var dvrScrubbing = false;
    var dvrSwitching = false;

    // Instant du gel quand on met le DIRECT en pause, 0 sinon.
    // C'est lui qui dit où reprendre : la reprise ne repart pas au
    // direct, elle repart de là.
    var dvrLivePauseAt = 0;

    // Pause demandée pour une source encore en cours de chargement :
    // hls.js ne sait pas démarrer figé, il faut attendre le manifest.
    var dvrPendingPause = false;

    // Twitch owns audio controls and persistence; rewind only redirects output.
    var dvrAudioBridge = null;

    var dvrUnsupportedChannel = null;

    var dvrVodCache = {};
    var dvrVodInFlight = {};

    // Durée de vie du seul fait qui bouge : « cette chaîne a-t-elle
    // un enregistrement en cours ». L'ACCÈS à cet enregistrement,
    // lui, est mis en cache par VOD et sans péremption.
    var DVR_VOD_TTL_MS = 120000;

    // Le VOD traîne derrière le direct. Mesuré autour de 15 s sur un
    // vrai live ; on prend une marge pour ne jamais demander un
    // segment qui n'existe pas encore.
    var DVR_VOD_LAG_SECONDS = 25;

    function dvrHlsLib() {
        try {
            if (typeof Hls !== 'undefined' && Hls) {
                return Hls;
            }
        } catch (e) {}

        return window.Hls || null;
    }

    function dvrSupported() {
        var lib = dvrHlsLib();

        return !!(
            lib &&
            lib.isSupported &&
            lib.isSupported()
        );
    }

    // ------------------------------------------------------------
    // Armement par chaîne
    // ------------------------------------------------------------
    //
    // Le buffer coûte de la mémoire en permanence : il ne s'arme que
    // là où on l'a demandé, jamais sur tout ce qu'on regarde.

    // Lecteur custom coupé : tout le retour arrière s'éteint, mémoire
    // comprise, même sur une chaîne restée armée. Les chaînes armées
    // sont gardées pour le jour où on le rallume.
    function isCustomPlayerOn() {
        if (typeof expVodAdblockOn === 'function' && expVodAdblockOn()) {
            return true;
        }
        return pageConfig.customPlayer !== false;
    }

    function applyCustomPlayerState() {
        if (isCustomPlayerOn()) {
            logEvent('info', 'Lecteur custom activé');
            positionPlayerUI();
            return;
        }
        closeDvr();
        if (typeof closeVodPlayerControls === 'function') {
            closeVodPlayerControls();
        }
        dvrForgetMemory();
        dvrMemorySuppressed = null;
        if (dvrHintBox) dvrHintBox.classList.remove('tp9dvr-vol-hint-on');
        logEvent('info', 'Lecteur custom désactivé : lecteur Twitch d\'origine, mémoire coupée');
    }

    function isDvrChannelArmed(channel) {
        return dvrArmedByHand(channel) || dvrAutoArmedFor(channel);
    }

    // Armée à la main depuis le ⚙ du lecteur.
    function dvrArmedByHand(channel) {
        return !!(
            isCustomPlayerOn() &&
            channel &&
            pageConfig.dvrChannels &&
            pageConfig.dvrChannels[channel]
        );
    }

    // Option « Auto · chaînes sans VOD » : la chaîne s'arme toute
    // seule, mais seulement une fois SÛR qu'elle n'a pas de VOD
    // lisible. Pendant une nouvelle vérification (le cache périme
    // toutes les 2 min), on garde la réponse d'avant : sans ça la
    // mémoire se viderait à chaque vérification.
    function dvrAutoArmedFor(channel) {
        if (!pageConfig.dvrAutoNoVod || !channel || !isCustomPlayerOn()) {
            return false;
        }

        if (dvrVodInfoFor(channel)) {
            return false;
        }

        var entry = dvrVodCache[channel];

        if (!entry) {
            return false;
        }

        return !(entry.id && dvrVodAccessPending[entry.id]);
    }

    // Option auto cochée, chaîne pas armée à la main, VOD pas encore
    // tranché : la capture attend la réponse au lieu d'enregistrer
    // pour rien.
    function dvrAutoWaiting(channel) {
        return !!(
            pageConfig.dvrAutoNoVod &&
            channel &&
            isCustomPlayerOn() &&
            !dvrArmedByHand(channel) &&
            !dvrAutoArmedFor(channel)
        );
    }

    function setDvrAutoNoVod(on) {
        pageConfig.dvrAutoNoVod = !!on;

        var channel = dvrSettingsChannel();

        if (!on && !dvrArmedByHand(channel)) {
            dvrForgetMemory();
        }

        saveConfig(pageConfig);
        broadcastConfig();
        console.log(
            '[TwitchProxy][DVR] Mémoire automatique sur les chaînes sans VOD ' +
            (on ? 'activée' : 'désactivée')
        );
        syncDvrMemorySuppression();
    }

    function setDvrChannelArmed(channel, armed) {
        if (!channel) {
            return;
        }

        if (!pageConfig.dvrChannels) {
            pageConfig.dvrChannels = {};
        }

        if (armed) {
            pageConfig.dvrChannels[channel] = true;
        } else {
            delete pageConfig.dvrChannels[channel];

            // Même si la mémoire porte une autre chaîne : rien ne
            // doit rester en RAM une fois l'option décochée.
            dvrForgetMemory();
        }

        saveConfig(pageConfig);
        broadcastConfig();
        console.log(
            '[TwitchProxy][DVR] Mémoire ' + (armed ? 'armée' : 'désarmée') +
            ' pour ' + channel + ' depuis le menu'
        );
        syncDvrMemorySuppression();
    }
    // Toute la source « mémoire » repose sur des Blob créés DANS
    // le Worker : rien ne garantit a priori qu'une URL de Blob
    // fabriquée là soit lisible depuis la page. On le vérifie une
    // fois, sur le premier segment reçu, au lieu de le découvrir
    // par un échec de lecture qui ne dirait pas d'où il vient.
    //
    //   null      — pas encore su',
    //   'pending' — vérification en cours
    //   true      — lisible
    //   false     — illisible, la mémoire cesse alors de compter
    var dvrBlobProbe = null;

    // Détail de la dernière erreur fatale de hls.js, repris dans
    // le message affiché : « Lecture impossible » tout court
    // ne permet de diagnostiquer quoi que ce soit.
    var dvrLastErrorDetail = null;

    function dvrProbeBlobAccess(url) {
        if (dvrBlobProbe !== null || !url) {
            return;
        }

        dvrBlobProbe = 'pending';

        fetch(url)
            .then(function (response) {
                dvrBlobProbe = !!response.ok;

                if (dvrBlobProbe) {
                    console.log('[TwitchProxy][DVR] Mémoire du Worker lisible depuis la page');

                    return;
                }

                dvrReportBlobFailure(response.status);
            })
            .catch(function (error) {
                dvrBlobProbe = false;

                dvrReportBlobFailure(error);
            });
    }

    function dvrReportBlobFailure(reason) {
        console.warn(
            '[TwitchProxy][DVR] Les segments gardés par le Worker ne sont pas lisibles depuis la page :',
            reason
        );

        logEvent(
            'error',
            'Retour arrière : la mémoire du Worker est inaccessible, seul le VOD reste utilisable'
        );

        syncDvrMemorySuppression();
    }

    function dvrResetSegments() {
        dvrSegments = [];
        dvrSegmentsSpan = 0;
        dvrSegmentsBytes = 0;
        dvrSegmentsEndWall = 0;
        dvrSegmentsChannel = null;
    }

    // Le Worker n'envoie que l'URL d'un Blob, jamais les octets : un
    // ArrayBuffer en BroadcastChannel serait recopié dans tous les
    // onglets twitch.tv ouverts.
    function recordDvrSegment(data) {
        dvrProbeBlobAccess(data.url);

        if (data.channel !== dvrSegmentsChannel) {
            dvrResetSegments();

            dvrSegmentsChannel = data.channel;
        }

        // Deux segments peuvent arriver dans le désordre : on les
        // range par numéro, sinon le playlist reconstruit ferait
        // sauter la lecture.
        var at = dvrSegments.length;

        while (at > 0 && dvrSegments[at - 1].seq > data.seq) {
            at--;
        }

        dvrSegments.splice(
            at,
            0,
            {
                url: data.url,
                dur: data.duration,
                seq: data.seq,
                variant: data.variant || ''
            }
        );

        dvrSegmentsSpan += data.duration;

        if (typeof data.bytes === 'number') {
            dvrSegmentsBytes = data.bytes;
        }

        dvrSegmentsEndWall = Date.now();

        // Filet de sécurité : la liste de la page ne vit que des
        // messages « dvrDrop » du Worker pour se vider. Un message
        // perdu et elle grandirait sans fin, en référençant des Blob
        // révoqués depuis longtemps. Trois fois la profondeur
        // demandée ne peut pas arriver normalement.
        var cap =
            (
                pageConfig.dvrBufferSeconds ||
                DEFAULT_DVR_BUFFER_SECONDS
            ) * 3;

        while (dvrSegments.length > 1 && dvrSegmentsSpan > cap) {
            var extra = dvrSegments.shift();

            dvrSegmentsSpan -= extra.dur;
        }

        syncDvrMemorySuppression();
    }

    // Le Worker a révoqué ces Blob de son côté : on suit, sinon on
    // référencerait des URL mortes — et hls.js n'y verrait pas une
    // erreur réseau mais un fragment illisible (fragParsingError).
    function dropDvrSegments(data) {
        if (data.clear) {
            dvrResetSegments();

            syncDvrMemorySuppression();

            return;
        }

        for (var i = 0; i < (data.count || 0); i++) {
            var gone = dvrSegments.shift();

            if (gone) {
                dvrSegmentsSpan -= gone.dur;
            }
        }

        if (typeof data.bytes === 'number') {
            dvrSegmentsBytes = data.bytes;
        }

        if (dvrSegmentsSpan < 0) {
            dvrSegmentsSpan = 0;
        }

        syncDvrMemorySuppression();
    }

    // Retenu ici parce que le Worker relit `hold` à CHAQUE message
    // de contrôle : l'oublier dans dvrSendCapture relâcherait la
    // rétention au beau milieu d'une lecture du passé.
    var dvrHoldOn = false;

    // Tant que le lecteur de passé est ouvert, le Worker doit cesser
    // d'expirer ses segments : révoquer un Blob en cours de lecture
    // couperait l'image.
    function dvrSendHold(hold) {
        dvrHoldOn = !!hold;

        if (!configChannel) {
            return;
        }

        try {
            configChannel.postMessage({
                type: 'dvrControl',
                tabId: TAB_ID,
                hold: dvrHoldOn
            });
        } catch (e) {}
    }

    // Coupe la capture sans toucher à l'armement : l'armement est le
    // choix de l'utilisateur, la capture est ce qu'on en fait ici et
    // maintenant. Voir syncDvrMemorySuppression.
    function dvrSendCapture(on) {
        if (!configChannel) {
            return;
        }

        try {
            configChannel.postMessage({
                type: 'dvrControl',
                tabId: TAB_ID,
                hold: dvrHoldOn,
                capture: !!on
            });
        } catch (e) {}
    }

    // ------------------------------------------------------------
    // LÀ OÙ IL Y A UN VOD, LA MÉMOIRE NE SERT À RIEN
    // ------------------------------------------------------------
    //
    // Le VOD remonte à tout le stream et ne coûte pas un octet de
    // RAM ; la mémoire garde quelques minutes et en mange en
    // permanence. Les deux ensemble, c'est payer pour un passé qu'on
    // a déjà — la seule chose que le VOD ne sache pas servir, ce
    // sont ses dernières secondes (DVR_VOD_LAG_SECONDS), et
    // dvrGoToOffset s'y recale tout seul.
    //
    // On coupe donc la capture au lieu de désarmer : le VOD
    // disparaît avec le stream, et l'armement doit alors reprendre
    // tout seul sans que l'utilisateur ait à y repenser.

    function dvrMemoryBlocked(channel) {
        return !!(channel && dvrVodInfoFor(channel));
    }

    var dvrMemorySuppressed = null;
    var dvrCaptureSentAt = 0;

    function syncDvrMemorySuppression() {
        if (!isCustomPlayerOn()) {
            return;
        }

        var channel = getTestChannel();

        var blocked =
            dvrMemoryBlocked(channel) ||
            dvrAutoWaiting(channel);
        if (blocked === dvrMemorySuppressed) {
            // Redit toutes les 5 s : un Worker neuf (lecteur
            // reconstruit par Twitch) repart capture active et ne
            // saurait pas qu'on l'avait coupée.
            if (Date.now() - dvrCaptureSentAt > 5000) {
                dvrCaptureSentAt = Date.now();
                dvrSendCapture(!blocked);
            }
            return;
        }

        // Le VOD peut être résolu en pleine lecture depuis la
        // mémoire : vider les Blob à cet instant couperait l'image.
        // On repassera au tick suivant, une fois revenu au direct.
        if (blocked && dvrOverlay && dvrSourceKind === 'buffer') {
            return;
        }

        dvrMemorySuppressed = blocked;

        dvrSendCapture(!blocked);
        dvrCaptureSentAt = Date.now();

        if (blocked) {
            dvrResetSegments();
        }

        // Les deux surfaces portent le même interrupteur : il doit
        // se griser des deux côtés, et dire pourquoi.
        if (dashboard) {
            renderDashboardSettings();
        }

        if (dvrOverlay) {
            dvrRenderSettingsMenu();
        }
    }

    // Les segments ne vivent PAS dans la page : ce sont des Blob
    // créés dans le Worker, et seul le Worker peut les révoquer.
    // Vider la liste ici ne rendait donc pas un octet de mémoire —
    // il faut le lui dire. Quitter la chaîne, désarmer l'option ou
    // fermer l'onglet passent maintenant tous par ici.
    function dvrSendClear() {
        if (!configChannel) {
            return;
        }

        try {
            configChannel.postMessage({
                type: 'dvrControl',
                tabId: TAB_ID,
                hold: false,
                clear: true
            });
        } catch (e) {}
    }

    function dvrForgetMemory() {
        dvrResetSegments();

        dvrSendClear();
    }

    // ------------------------------------------------------------
    // VOD en cours : existence, accès, et contournement sub-only
    // ------------------------------------------------------------
    //
    // Trois états, tranchés AVANT que le bouton ne s'allume. C'est
    // tout l'intérêt : un bouton qui propose une source injouable ne
    // vaut pas mieux qu'un bouton grisé.
    //
    //   'open'    — usher rend le manifest, lecture normale.
    //
    //   'bypass'  — usher répond 403 (VOD réservé aux abonnés), mais
    //               le CDN qui héberge l'enregistrement sert ses
    //               segments SANS jeton, et avec un en-tête CORS qui
    //               autorise explicitement twitch.tv. On récupère le
    //               chemin de stockage via l'URL des vignettes de la
    //               barre de progression, la seule qui le donne.
    //
    //   'blocked' — ni l'un ni l'autre : on fait comme s'il n'y avait
    //               pas de VOD du tout, et la mémoire prend le relais.
    //
    // L'accès est mis en cache PAR VOD et sans péremption : c'est une
    // propriété de l'enregistrement, pas un état passager. Sans ça un
    // VOD refusé repassait en « disponible » à chaque expiration du
    // cache, et le lecteur repartait sur une source dont on savait
    // déjà qu'elle ne marcherait pas.

    var dvrVodAccess = {};
    var dvrVodAccessPending = {};
    var dvrVodBlockedRetries = {};

    // Renditions tentées pour un accès direct, de la meilleure à la
    // plus modeste. 'chunked' est la source : elle existe toujours,
    // les autres ne sont là que pour les vieux enregistrements.
    var DVR_VOD_RENDITIONS = [
        'chunked',
        '1080p60',
        '1080p30',
        '720p60',
        '720p30',
        '480p30'
    ];

    // Ne renvoie un VOD que s'il est RÉELLEMENT lisible : tout le
    // reste du module peut donc se contenter de tester sa présence.
    function dvrVodInfoFor(channel) {
        if (!channel || !isCustomPlayerOn()) {
            return null;
        }

        var entry = dvrVodCache[channel];

        var fresh =
            entry &&
            (Date.now() - entry.at) < DVR_VOD_TTL_MS;

        if (!fresh && !dvrVodInFlight[channel]) {
            fetchDvrVodInfo(channel);
        }

        if (!entry || !entry.id) {
            return null;
        }

        var access = dvrVodAccess[entry.id];

        if (!access || !access.url) {
            return null;
        }

        return {
            id: entry.id,
            startWall: entry.startWall,
            url: access.url,
            state: access.state
        };
    }

    // Vrai tant qu'on ne sait pas encore à quoi s'en tenir : le
    // bouton peut le dire au lieu d'annoncer une absence de VOD qui
    // n'est peut-être que de l'attente.
    function dvrVodPendingFor(channel) {
        if (!channel) {
            return false;
        }

        if (dvrVodInFlight[channel]) {
            return true;
        }

        var entry = dvrVodCache[channel];

        return !!(
            entry &&
            entry.id &&
            dvrVodAccessPending[entry.id]
        );
    }

    // 🔎 Diagnostic : le stream de la chaîne a disparu, est revenu ou a
    // été relancé (nouvel id, donc nouveau VOD).
    function dvrDiagStreamChange(channel, previous, next) {
        if (!previous || previous.failed) {
            return;
        }
        var before = previous.streamId || null;
        var after = next.streamId || null;
        if (before === after) {
            return;
        }
        if (before && !after) {
            logEvent(
                'warn',
                '🔎 Twitch dit que ' + channel + ' n\'a plus de stream en cours' +
                (next.id ? ' : le VOD n°' + next.id + ' reste utilisable pour revoir la fin' : '')
            );
        } else if (!before && after) {
            logEvent(
                'info',
                '🔎 ' + channel + ' est de nouveau en direct (stream n°' + after +
                (next.id ? ', VOD n°' + next.id : ', pas de VOD') + ')'
            );
        } else {
            logEvent(
                'warn',
                '🔎 Nouveau stream sur ' + channel + ' (n°' + after + ') : le VOD n°' +
                (previous.id || '?') + ' est remplacé par ' + (next.id ? 'le n°' + next.id : 'aucun VOD')
            );
        }
    }

    var DVR_CF_DEFAULT_HOSTS = [
        'https://d1ndex63qxojbr.cloudfront.net',
        'https://d2vi6trrdongqn.cloudfront.net',
        'https://d3stzm2eumvgb4.cloudfront.net',
        'https://d3fi1amfgojobc.cloudfront.net',
        'https://d3aqoihi2n8ty8.cloudfront.net',
        'https://ddacn6pr5v0tl.cloudfront.net',
        'https://d1mhjrowxxagfy.cloudfront.net',
        'https://d1ymi26ma8va5x.cloudfront.net',
        'https://d2vjef5jvl6bfs.cloudfront.net',
        'https://d3vd9lfkzbru3h.cloudfront.net',
        'https://d1m7jfoe9zdc1j.cloudfront.net',
        'https://dgeft87wbj63p.cloudfront.net',
        'https://d3c27h4odz752x.cloudfront.net',
        'https://d2aba1wr3818hz.cloudfront.net',
        'https://d2nvs31859zcd8.cloudfront.net',
        'https://ds0h3roq6wcgc.cloudfront.net',
        'https://dqrpb9wgowsf5.cloudfront.net',
        'https://d2e2de1etea730.cloudfront.net',
        'https://d1xhnb4ptk05mw.cloudfront.net',
        'https://vod-pop-secure.twitch.tv',
        'https://vod-secure.twitch.tv',
        'https://vod-metro.twitch.tv'
    ];

    var dvrCfBaseCache = {};

    function dvrSha1Hex20(str) {
        if (!window.crypto || !window.crypto.subtle || typeof TextEncoder === 'undefined') {
            return Promise.resolve('');
        }
        var data = new TextEncoder().encode(str);
        return window.crypto.subtle.digest('SHA-1', data).then(function (buf) {
            var bytes = new Uint8Array(buf);
            var hex = '';
            for (var i = 0; i < 10 && i < bytes.length; i++) {
                hex += (bytes[i] < 16 ? '0' : '') + bytes[i].toString(16);
            }
            return hex;
        }).catch(function () {
            return '';
        });
    }

    function dvrResolveHiddenCloudfrontVod(id, channel) {
        var entry = channel && dvrVodCache[channel];
        var meta = entry && entry.cfMeta;
        if (!meta || !meta.streamId || !isFinite(meta.startWall)) {
            dvrMarkVodBlocked(id, false);
            return;
        }
        var cacheKey = channel + '_' + meta.streamId;
        var resolved = false;
        function finishWithBase(baseUrl) {
            if (resolved) return;
            resolved = true;
            if (cacheKey) {
                var ckKeys = Object.keys(dvrCfBaseCache);
                if (ckKeys.length >= 40) {
                    delete dvrCfBaseCache[ckKeys[0]];
                }
                dvrCfBaseCache[cacheKey] = baseUrl;
            }
            var url = baseUrl + '/chunked/index-dvr.m3u8';
            dvrVodAccess[id] = {
                state: 'bypass',
                url: url,
                base: baseUrl,
                index: 0
            };
            delete dvrVodBlockedRetries[id];
            delete dvrVodAccessPending[id];
            syncDvrMemorySuppression();
            dvrNotifyBypass(id, true);
            if (dvrOverlay) {
                dvrRefreshControls();
            }
            if (typeof expVodOnVodResolutionChanged === 'function') {
                expVodOnVodResolutionChanged(channel);
            }
        }

        if (cacheKey && dvrCfBaseCache[cacheKey]) {
            var rememberedBase = dvrCfBaseCache[cacheKey];
            dvrFetchWithTimeout(rememberedBase + '/chunked/index-dvr.m3u8', { method: 'GET' }, 5000)
                .then(function (r) {
                    if (r && r.ok) {
                        finishWithBase(rememberedBase);
                        return;
                    }
                    delete dvrCfBaseCache[cacheKey];
                    dvrResolveHiddenCloudfrontVod(id, channel);
                })
                .catch(function () {
                    delete dvrCfBaseCache[cacheKey];
                    dvrResolveHiddenCloudfrontVod(id, channel);
                });
            return;
        }

        var baseSec = Math.floor(meta.startWall / 1000);
        var deltas = [0, -1, 1, -2, 2, -3, -5, -7, -8, -9, -10];
        var hosts = [];
        if (meta.preferredHost) {
            hosts.push(meta.preferredHost);
        }
        for (var h = 0; h < DVR_CF_DEFAULT_HOSTS.length; h++) {
            if (hosts.indexOf(DVR_CF_DEFAULT_HOSTS[h]) < 0) {
                hosts.push(DVR_CF_DEFAULT_HOSTS[h]);
            }
        }

        Promise.all(deltas.map(function (d) {
            var ts = baseSec + d;
            var slug = channel + '_' + meta.streamId + '_' + ts;
            return dvrSha1Hex20(slug).then(function (hash20) {
                return hash20 ? (hash20 + '_' + slug) : '';
            });
        })).then(function (dirNames) {
            var validDirs = dirNames.filter(Boolean);
            if (!validDirs.length) {
                dvrMarkVodBlocked(id, false);
                return;
            }

            // Passe 1 : teste d'abord delta=0 sur l'hôte CloudFront habituel du streamer (réponse immédiate dans 95 % des cas)
            var fastBase = hosts[0] + '/' + validDirs[0];
            dvrFetchWithTimeout(fastBase + '/chunked/index-dvr.m3u8', { method: 'GET' }, 5000)
                .then(function (r) {
                    if (r && r.ok) {
                        finishWithBase(fastBase);
                        return;
                    }
                    runFallbackProbes();
                })
                .catch(function () {
                    runFallbackProbes();
                });

            function runFallbackProbes() {
                if (resolved) return;
                var candidates = [];
                var seen = {};
                function addCandidate(cand) {
                    if (!seen[cand] && cand !== fastBase) {
                        seen[cand] = true;
                        candidates.push(cand);
                    }
                }
                // Tous les deltas sur l'hôte préféré en priorité
                for (var di = 1; di < validDirs.length; di++) {
                    addCandidate(hosts[0] + '/' + validDirs[di]);
                }
                // Deltas principaux (0, -1, 1, -2, 2) sur l'ensemble des hôtes CDN Twitch
                var perHostCount = Math.min(validDirs.length, 5);
                for (var dIdx = 0; dIdx < perHostCount; dIdx++) {
                    for (var hi = 1; hi < hosts.length; hi++) {
                        addCandidate(hosts[hi] + '/' + validDirs[dIdx]);
                    }
                }
                if (!candidates.length) {
                    dvrMarkVodBlocked(id, false);
                    return;
                }
                // Pool limité à 6 requêtes parallèles max pour ne jamais saturer le navigateur
                var cursor = 0;
                var inFlight = 0;
                var activeCtrls = [];
                function abortAll() {
                    for (var k = 0; k < activeCtrls.length; k++) {
                        try { activeCtrls[k].abort(); } catch (eAb) {}
                    }
                    activeCtrls.length = 0;
                }
                function pump() {
                    if (resolved) return;
                    if (cursor >= candidates.length && inFlight <= 0) {
                        dvrMarkVodBlocked(id, false);
                        return;
                    }
                    while (!resolved && inFlight < 6 && cursor < candidates.length) {
                        (function (candBase) {
                            inFlight++;
                            var opts = { method: 'GET' };
                            var ctrl = null;
                            var tid = null;
                            if (typeof AbortController === 'function') {
                                ctrl = new AbortController();
                                opts.signal = ctrl.signal;
                                activeCtrls.push(ctrl);
                                tid = setTimeout(function () {
                                    try { ctrl.abort(); } catch (eTo) {}
                                }, 6500);
                            }
                            fetch(candBase + '/chunked/index-dvr.m3u8', opts)
                                .then(function (r) {
                                    if (!resolved && r && r.ok) {
                                        abortAll();
                                        finishWithBase(candBase);
                                    }
                                })
                                .catch(function () {})
                                .finally(function () {
                                    if (tid) clearTimeout(tid);
                                    inFlight--;
                                    if (!resolved) {
                                        pump();
                                    }
                                });
                        })(candidates[cursor++]);
                    }
                }
                pump();
            }
        });
    }

    function fetchDvrVodInfo(channel) {
        dvrVodInFlight[channel] = true;

        dvrGql(
            'query($login:String!){user(login:$login){id stream{id createdAt archiveVideo{id}} videos(first:2,type:ARCHIVE,sort:TIME){edges{node{id createdAt seekPreviewsURL animatedPreviewURL}}}}}',
            { login: channel },
            function (json) {
                var user =
                    json &&
                    json.data &&
                    json.data.user;

                var stream = user && user.stream;

                var archive =
                    stream &&
                    stream.archiveVideo;

                var startWall =
                    stream && stream.createdAt
                        ? Date.parse(stream.createdAt)
                        : NaN;

                var edges =
                    user &&
                    user.videos &&
                    Array.isArray(user.videos.edges)
                        ? user.videos.edges
                        : [];

                var preferredHost = null;
                for (var ei = 0; ei < edges.length; ei++) {
                    var spUrl = edges[ei] && edges[ei].node && (edges[ei].node.seekPreviewsURL || edges[ei].node.animatedPreviewURL);
                    if (spUrl) {
                        try {
                            preferredHost = new URL(spUrl).origin;
                            break;
                        } catch (e) {}
                    }
                }

                // Si archiveVideo est null mais que la dernière vidéo ARCHIVE correspond au début de ce stream
                var resolvedVodId = (archive && archive.id && !isNaN(startWall)) ? String(archive.id) : null;
                var matchedSeekPreviewsUrl = null;
                var matchedAnimatedPreviewUrl = null;
                if (!isNaN(startWall) && edges.length > 0 && edges[0] && edges[0].node) {
                    var firstNode = edges[0].node;
                    var vCreated = Date.parse(firstNode.createdAt || '');
                    var matchesStream = (!isNaN(vCreated) && Math.abs(vCreated - startWall) < 600000) ||
                        (resolvedVodId && firstNode.id && String(firstNode.id) === resolvedVodId);
                    if (matchesStream) {
                        if (!resolvedVodId && firstNode.id) {
                            resolvedVodId = String(firstNode.id);
                        }
                        if (firstNode.seekPreviewsURL) {
                            matchedSeekPreviewsUrl = firstNode.seekPreviewsURL;
                        }
                        if (firstNode.animatedPreviewURL) {
                            matchedAnimatedPreviewUrl = firstNode.animatedPreviewURL;
                        }
                    }
                }

                // Si archiveVideo est null (VOD non publiée / masquée dans l'API Twitch, ex: fugu_fps),
                // on utilise un identifiant synthétique cf_<streamId> pour reconstruire l'URL CloudFront directe
                var cfMeta = null;
                if (!resolvedVodId && stream && stream.id && !isNaN(startWall)) {
                    resolvedVodId = 'cf_' + String(stream.id);
                    cfMeta = {
                        streamId: String(stream.id),
                        startWall: startWall,
                        preferredHost: preferredHost
                    };
                }

                var previousVod = dvrVodCache[channel];

                dvrVodCache[channel] = {
                    at: Date.now(),
                    id: resolvedVodId,
                    startWall: startWall,
                    channelId: user && user.id ? String(user.id) : (previousVod && previousVod.channelId ? previousVod.channelId : null),
                    streamId: stream && stream.id ? String(stream.id) : null,
                    seekPreviewsURL: matchedSeekPreviewsUrl || null,
                    animatedPreviewURL: matchedAnimatedPreviewUrl || null,
                    cfMeta: cfMeta
                };

                // Stream terminé : Twitch ne le rattache plus à la chaîne,
                // mais son VOD existe toujours. On le garde, c'est lui qui
                // permet de revoir la fin.
                if (!stream && previousVod && previousVod.id && !previousVod.failed) {
                    dvrVodCache[channel].id = previousVod.id;
                    dvrVodCache[channel].startWall = previousVod.startWall;
                    dvrVodCache[channel].seekPreviewsURL = previousVod.seekPreviewsURL || null;
                    dvrVodCache[channel].animatedPreviewURL = previousVod.animatedPreviewURL || null;
                    dvrVodCache[channel].cfMeta = previousVod.cfMeta || null;
                    dvrVodCache[channel].ended = true;
                }

                dvrDiagStreamChange(channel, previousVod, dvrVodCache[channel]);

                if (typeof liveVodNoteDvrCache === 'function') {
                    liveVodNoteDvrCache(channel, dvrVodCache[channel]);
                }

                if (stream && stream.id) {
                    streamEndNewStream(channel, String(stream.id));
                } else if (!stream && previousVod && previousVod.streamId) {
                    streamEndMark(channel, 'Twitch n\'a plus de stream en cours', previousVod.streamId);
                }

                delete dvrVodInFlight[channel];

                var id = dvrVodCache[channel].id;

                if (id && !dvrVodAccess[id] && !dvrVodAccessPending[id]) {
                    resolveDvrVodAccess(id, channel);
                } else if (typeof expVodOnVodResolutionChanged === 'function') {
                    expVodOnVodResolutionChanged(channel);
                }

                syncDvrMemorySuppression();
            },
            function () {

                // Échec réseau : on retient l'absence pour ne pas
                // réinterroger en boucle, la péremption relancera.
                dvrVodCache[channel] = {
                    at: Date.now(),
                    id: null,
                    startWall: NaN,
                    failed: true
                };

                delete dvrVodInFlight[channel];

                if (typeof expVodOnVodResolutionChanged === 'function') {
                    expVodOnVodResolutionChanged(channel);
                }
            }
        );
    }

    // Décide une fois pour toutes par quel chemin ce VOD se lit.
    function resolveDvrVodAccess(id, channel) {
        dvrVodAccessPending[id] = true;

        if (String(id).indexOf('cf_') === 0) {
            dvrResolveHiddenCloudfrontVod(id, channel);
            return;
        }

        dvrGql(
            'query($id:ID!){videoPlaybackAccessToken(id:$id,params:{platform:"web",playerBackend:"mediaplayer",playerType:"site"}){value signature}}',
            { id: id },
            function (json) {
                var token =
                    json &&
                    json.data &&
                    json.data.videoPlaybackAccessToken;

                if (token && token.value && token.signature && dvrTokenIsOpen(token.value)) {
                    dvrVodAccess[id] = {
                        state: 'open',
                        url:
                            'https://usher.ttvnw.net/vod/' +
                            encodeURIComponent(id) +
                            '.m3u8?allow_source=true&allow_audio_only=true&player=twitchweb' +
                            '&nauth=' +
                            encodeURIComponent(token.value) +
                            '&nauthsig=' +
                            encodeURIComponent(token.signature)
                    };

                    delete dvrVodBlockedRetries[id];
                    delete dvrVodAccessPending[id];

                    syncDvrMemorySuppression();

                    if (typeof expVodOnVodResolutionChanged === 'function') {
                        expVodOnVodResolutionChanged(channel);
                    }

                    return;
                }

                // Jeton refusé ou bridé : reste le chemin direct.
                dvrResolveBypass(id, channel);
            },
            function () {
                dvrResolveBypass(id, channel);
            }
        );
    }

    // Le jeton dit lui-même ce à quoi on n'a pas droit :
    // `restricted_bitrates` énumère les qualités refusées, et il les
    // liste TOUTES quand le VOD est réservé aux abonnés.
    function dvrTokenIsOpen(value) {
        try {
            var parsed = JSON.parse(value);

            if (parsed && parsed.authorization && parsed.authorization.forbidden) {
                return false;
            }

            var restricted =
                parsed &&
                parsed.chansub &&
                parsed.chansub.restricted_bitrates;

            return !(restricted && restricted.length);
        } catch (e) {
            return false;
        }
    }

    // L'URL des vignettes de la barre de progression est la seule
    // qui expose le chemin de stockage de l'enregistrement — son
    // préfixe contient une empreinte aléatoire, impossible à
    // deviner autrement.
    function dvrResolveBypass(id, channel) {
        var cachedEntry = channel && dvrVodCache[channel];
        var cachedPreviews = (cachedEntry && String(cachedEntry.id) === String(id) && cachedEntry.seekPreviewsURL)
            ? cachedEntry.seekPreviewsURL
            : null;
        if (cachedPreviews) {
            var cachedCut = cachedPreviews.indexOf('/storyboards/');
            if (cachedCut > 0) {
                dvrProbeRenditions(cachedPreviews.substring(0, cachedCut), 0, id, channel);
                return;
            }
        }

        dvrGql(
            'query($id:ID!){video(id:$id){broadcastType seekPreviewsURL animatedPreviewURL}}',
            { id: id },
            function (json) {
                var videoNode =
                    json &&
                    json.data &&
                    json.data.video;

                var previews =
                    videoNode &&
                    (videoNode.seekPreviewsURL || videoNode.animatedPreviewURL);

                var cut =
                    previews
                        ? previews.indexOf('/storyboards/')
                        : -1;

                if (cut < 0) {
                    dvrMarkVodBlocked(id, false);

                    return;
                }

                var playlistFile =
                    videoNode && String(videoNode.broadcastType || '').toLowerCase() === 'highlight'
                        ? ('highlight-' + encodeURIComponent(id) + '.m3u8')
                        : 'index-dvr.m3u8';

                dvrProbeRenditions(previews.substring(0, cut), 0, id, channel, playlistFile);
            },
            function () {
                dvrMarkVodBlocked(id, false);
            }
        );
    }

    function dvrFetchWithTimeout(url, init, timeoutMs) {
        var opts = Object.assign({}, init || {});
        if (typeof AbortController === 'function') {
            var ctrl = new AbortController();
            opts.signal = ctrl.signal;
            var tid = setTimeout(function () {
                try { ctrl.abort(); } catch (e) {}
            }, timeoutMs || 10000);
            return fetch(url, opts).finally(function () {
                clearTimeout(tid);
            });
        }
        return fetch(url, opts);
    }

    function dvrProbeRenditions(base, index, id, channel, playlistFile) {
        var fileName = playlistFile || 'index-dvr.m3u8';
        if (index >= DVR_VOD_RENDITIONS.length) {
            dvrMarkVodBlocked(id, false);

            return;
        }

        var url = base + '/' + DVR_VOD_RENDITIONS[index] + '/' + fileName;

        dvrFetchWithTimeout(url, { method: 'GET' }, 8000)
            .then(function (response) {
                if (!response.ok) {
                    dvrProbeRenditions(base, index + 1, id, channel, fileName);

                    return;
                }

                dvrVodAccess[id] = {
                    state: 'bypass',
                    url: url,
                    base: base,
                    index: index,
                    playlistFile: fileName
                };

                delete dvrVodBlockedRetries[id];
                delete dvrVodAccessPending[id];

                syncDvrMemorySuppression();

                dvrNotifyBypass(id, true);

                if (typeof expVodOnVodResolutionChanged === 'function') {
                    expVodOnVodResolutionChanged(channel);
                }
            })
            .catch(function () {
                dvrProbeRenditions(base, index + 1, id, channel, fileName);
            });
    }

    function dvrMarkVodBlocked(id, fromPlaybackError) {
        if (!id) {
            return;
        }

        var retries = dvrVodBlockedRetries[id] || 0;

        dvrVodAccess[id] = {
            state: 'blocked',
            url: null,
            at: Date.now(),
            retries: retries,
            fromPlaybackError: Boolean(fromPlaybackError)
        };

        delete dvrVodAccessPending[id];

        syncDvrMemorySuppression();

        if (typeof expVodOnVodResolutionChanged === 'function') {
            expVodOnVodResolutionChanged();
        }

        dvrNotifyBypass(id, false);
    }

    var dvrRecoverTries = 0;

    // Mode prudent : un seul codec gardé et chargement lancé à la main.
    // Il ne s'allume qu'après un refus de codec par le navigateur ; le
    // reste du temps, hls.js choisit seul sa qualité, comme avant la PR
    // (un membre sur Brave n'avait alors aucun écran noir).
    var dvrSafeCodecs = false;

    // Hôte de l'adresse en échec, pour le journal : « bloqué par le
    // navigateur » et « refusé par Twitch » ne visent pas le même.
    function dvrErrorHost(data) {
        try {
            var failed = data.url || (data.context && data.context.url);

            return failed ? ' · ' + new URL(failed).host : '';
        } catch (e) {
            return '';
        }
    }

    // Le VOD en attente de son accès direct, relancé dès qu'on sait.
    var dvrVodBypassWaiting = {};

    function dvrNotifyBypass(id, ok) {
        var waiter = dvrVodBypassWaiting[id];

        if (!waiter) {
            return;
        }

        delete dvrVodBypassWaiting[id];

        waiter(ok);
    }

    // Renvoie true si un second chemin est tenté : l'appelant ne doit
    // alors rien condamner. La timeline reste en place pendant ce temps.
    function dvrTryVodBypass(channel, offset) {
        var entry = channel ? dvrVodCache[channel] : null;

        var access = entry && entry.id ? dvrVodAccess[entry.id] : null;

        if (!access || access.state !== 'open' || access.bypassTried) {
            return false;
        }

        access.bypassTried = true;

        var id = entry.id;

        dvrDestroyPlayback();

        dvrSwitching = true;

        dvrSetStatus(tt('Chargement du VOD…', 'Loading VOD…'));

        logEvent('info', 'Retour arrière : accès normal au VOD refusé, essai par l\'accès direct');

        dvrVodBypassWaiting[id] = function (ok) {
            dvrSwitching = false;

            if (!dvrOverlay || dvrChannelInUse !== channel || dvrIsLive()) {
                return;
            }

            if (ok) {
                dvrLoadSource('vod', offset);

                return;
            }

            dvrHandleSourceFailure(offset);
        };

        dvrResolveBypass(id, channel);

        return true;
    }

    function dvrVodAccessFor(channel) {
        var entry = channel ? dvrVodCache[channel] : null;
        return entry && entry.id
            ? { id: entry.id, access: dvrVodAccess[entry.id] }
            : null;
    }

    // Rendu lu en accès direct, pour le journal : « chunked » ou
    // « 720p60 » ne se diagnostiquent pas pareil.
    function dvrVodRenditionLabel() {
        if (dvrSourceKind !== 'vod') return '';
        var found = dvrVodAccessFor(dvrChannelInUse);
        var access = found && found.access;
        if (!access) return '';
        if (access.state !== 'bypass') return ' · accès normal';
        return ' · accès direct ' + (DVR_VOD_RENDITIONS[access.index] || '?');
    }

    // Renvoie true si un autre rendu est tenté : l'appelant ne doit
    // alors rien condamner.
    function dvrTryNextRendition(channel, offset) {
        var found = dvrVodAccessFor(channel);
        var access = found && found.access;
        if (
            !access ||
            access.state !== 'bypass' ||
            !access.base ||
            typeof access.index !== 'number' ||
            access.index + 1 >= DVR_VOD_RENDITIONS.length
        ) {
            return false;
        }
        var id = found.id;
        dvrDestroyPlayback();
        dvrSwitching = true;
        dvrSetStatus(tt('Chargement du VOD…', 'Loading VOD…'));
        logEvent(
            'info',
            'Retour arrière : rendu ' + DVR_VOD_RENDITIONS[access.index] +
            ' illisible ici, essai du rendu suivant'
        );
        dvrVodBypassWaiting[id] = function (ok) {
            dvrSwitching = false;
            if (!dvrOverlay || dvrChannelInUse !== channel || dvrIsLive()) {
                return;
            }
            if (ok) {
                dvrLoadSource('vod', offset);
                return;
            }
            dvrHandleSourceFailure(offset);
        };
        dvrProbeRenditions(access.base, access.index + 1, id, channel, access.playlistFile);
        return true;
    }

    // Échec constaté pendant la lecture : on condamne ce VOD pour de
    // bon plutôt que de le represcrire au prochain clic.
    function dvrMarkChannelVodBlocked(channel) {
        var entry = channel ? dvrVodCache[channel] : null;

        if (entry && entry.id) {
            dvrMarkVodBlocked(entry.id, true);
        }
    }

    function dvrGql(query, variables, done, fail) {
        dvrFetchWithTimeout('https://gql.twitch.tv/gql', {
            method: 'POST',

            headers: {
                'Content-Type': 'text/plain;charset=UTF-8',
                'Client-Id': TWITCH_GQL_CLIENT_ID
            },

            body: JSON.stringify({
                query: query,
                variables: variables
            })
        }, 10000)
            .then(function (response) {
                return response.json();
            })
            .then(done)
            .catch(function () {
                if (fail) {
                    fail();
                }
            });
    }

    function dvrVodDepthSeconds(info) {
        if (!info) {
            return 0;
        }

        var depth = (dvrLiveNow() - info.startWall) / 1000;

        return depth > 0 ? depth : 0;
    }

    // ------------------------------------------------------------
    // Profondeur disponible
    // ------------------------------------------------------------

    // Il faut au moins de quoi reculer d'un cran : sous 30 s, la
    // mémoire ne sert à rien — ⟲30 y retomberait aussitôt au
    // direct. Elle ne se présente donc pas comme une source
    // utilisable tant qu'elle n'a pas ça, et c'est ce seuil qui
    // grise le bouton ⏪ sous le lecteur comme le bouton ⟲30.
    var DVR_MIN_BUFFER_SECONDS = 30;

    // Ce que la mémoire contient vraiment, seuil non appliqué :
    // pour les infobulles, qui doivent pouvoir annoncer « 12 s sur
    // les 30 qu'il faut ».
    function dvrBufferRawDepthFor(channel) {
        if (dvrBlobProbe === false) {
            return 0;
        }

        if (
            !channel ||
            dvrUnsupportedChannel === channel ||
            dvrSegmentsChannel !== channel ||
            dvrSegments.length < 2
        ) {
            return 0;
        }

        return dvrSegmentsSpan;
    }

    function dvrBufferDepthFor(channel) {
        var depth = dvrBufferRawDepthFor(channel);

        return depth >= DVR_MIN_BUFFER_SECONDS ? depth : 0;
    }

    // ------------------------------------------------------------
    // HORLOGE DE RÉFÉRENCE
    // ------------------------------------------------------------
    //
    // « Reculer de 30 s », c'est trente secondes avant CE QUI EST À
    // L'ÉCRAN — pas avant l'heure qu'il est. Les deux sont loin l'un
    // de l'autre : le lecteur Twitch garde en permanence plusieurs
    // secondes déjà téléchargées mais pas encore affichées, et c'est
    // exactement ce contenu-là que la mémoire enregistre.
    //
    // Compter les retards depuis Date.now() demandait donc un moment
    // situé APRÈS l'image affichée : le lecteur atterrissait à la
    // toute fin du playlist, jouait deux secondes, tombait sur
    // #EXT-X-ENDLIST et repartait au direct. C'est très exactement
    // « je recule de 30 s et ça me remet au direct », et « plus le
    // buffer avance, plus il faut reculer loin pour que ça charge ».

    var DVR_LIVE_AHEAD_MAX = 120;

    // Ce que le lecteur Twitch a déjà téléchargé mais pas encore
    // montré.
    function dvrLivePlayerAhead() {
        var video = dvrLiveVideo;

        if (!video) {
            return 0;
        }

        try {
            var ranges = video.buffered;

            if (!ranges || !ranges.length) {
                return 0;
            }

            var ahead =
                ranges.end(ranges.length - 1) -
                video.currentTime;

            if (!isFinite(ahead) || ahead < 0) {
                return 0;
            }

            return ahead > DVR_LIVE_AHEAD_MAX
                ? DVR_LIVE_AHEAD_MAX
                : ahead;
        } catch (e) {
            return 0;
        }
    }

    // L'avance du lecteur Twitch varie sans cesse : il bufferise
    // plus ou moins selon le réseau et l'état de l'onglet. Tant
    // qu'on lit le passé, la laisser entrer dans l'horloge faisait
    // DÉRIVER le retard affiché — une avance qui passe de 10 s à
    // 40 s fait tomber un « -30 s » à zéro, et le lecteur repartait
    // au direct tout seul au bout d'un moment. On la fige donc à
    // l'instant où l'on quitte le direct, et on la relâche en y
    // revenant.
    var dvrFrozenAhead = null;

    // Échelle de la barre de position, figée elle aussi tant
    // qu'on lit le passé. Sans ça, elle bougeait à l'instant
    // précis de la bascule (dvrLiveNow change, donc toutes les
    // fenêtres avec) et la pastille sautait alors qu'on n'avait
    // rien demandé de plus qu'un recul de 30 s.
    var dvrFrozenTimelineMax = null;

    function dvrReferenceAhead() {
        if (dvrFrozenAhead !== null && !dvrIsLive()) {
            return dvrFrozenAhead;
        }

        return dvrLivePlayerAhead();
    }

    // Vrai quand la lecture est arrivée au bout de ce que la source
    // contient. C'est un FAIT, contrairement au retard calculé, qui
    // dépend d'une horloge : les deux sont exigés avant de rendre la
    // main au direct.
    function dvrAtEndOfSource() {
        if (!dvrVideo) {
            return false;
        }

        try {
            var ranges = dvrVideo.buffered;

            if (!ranges || !ranges.length) {
                return false;
            }

            return (
                ranges.end(ranges.length - 1) - dvrVideo.currentTime
            ) < 1;
        } catch (e) {
            return false;
        }
    }

    // Heure murale de l'image affichée par le lecteur Twitch.
    // Origine de TOUS les retards, demandés comme affichés.
    function dvrLiveNow() {

        // Stream terminé : le direct ne bouge plus. Sans ça, « -30 s »
        // reculait chaque seconde un peu plus loin de la fin.
        if (dvrStreamEnded()) {
            return streamEnd.liveNow;
        }

        var reference = (typeof expVodIsPlayingVod === 'function' && expVodIsPlayingVod())
            ? Date.now()
            : dvrSegmentsEndWall;

        // Une mémoire figée (lecteur arrêté) ne dit plus où en est le
        // direct : au-delà d'une demi-minute on repasse sur l'horloge,
        // le gel étant compté à part par dvrLivePauseAt.
        if (!reference || Date.now() - reference > 30000) {
            reference = Date.now();
        }

        return reference - dvrReferenceAhead() * 1000;
    }

    // ------------------------------------------------------------
    // Fenêtre couverte par chaque source
    // ------------------------------------------------------------
    //
    // En retard sur l'image affichée : « min » = le plus près du
    // direct que la source sache servir, « max » = le plus loin.
    // Demander hors de cette fenêtre, c'est le gel — le lecteur y
    // cherche un moment que la source n'a pas.

    function dvrSourceWindow(kind, channel) {
        if (!channel) {
            channel = dvrChannelInUse;
        }

        var now = dvrLiveNow();

        if (kind === 'buffer') {
            var depth = dvrBufferDepthFor(channel);

            if (depth <= 0) {
                return null;
            }

            // Le segment le plus récent est normalement PLUS FRAIS
            // que l'image affichée : la mémoire part donc de zéro de
            // retard. Elle ne décroche que si le lecteur Twitch a
            // cessé de télécharger.
            var min = (now - dvrSegmentsEndWall) / 1000;

            if (!(min > 0)) {
                min = 0;
            }

            if (min >= depth) {
                return null;
            }

            return {
                min: min,
                max: min + depth
            };
        }

        var info = dvrVodInfoFor(channel);

        if (!info) {
            return null;
        }

        // Le VOD traîne une quinzaine de secondes derrière le direct :
        // il ne sert pas les tout derniers instants, et c'est ce qui
        // gelait un « -10 s » demandé sur lui.
        var vodMin =
            (
                now -
                (Date.now() - DVR_VOD_LAG_SECONDS * 1000)
            ) / 1000;

        if (!(vodMin > 0)) {
            vodMin = 0;
        }

        var vodMax = (now - info.startWall) / 1000;

        if (vodMax <= vodMin + 2) {
            return null;
        }

        return {
            min: vodMin,
            max: vodMax
        };
    }

    function dvrMaxOffsetFor(channel) {
        var buffer = dvrSourceWindow('buffer', channel);

        var vod = dvrSourceWindow('vod', channel);

        var max = 0;

        if (buffer && buffer.max > max) {
            max = buffer.max;
        }

        if (vod && vod.max > max) {
            max = vod.max;
        }

        return max;
    }

    // Le plus près du direct qu'on sache servir, toutes sources
    // confondues. En deçà il n'y a rien à jouer : c'est le lecteur
    // Twitch qui a l'image, et lui seul.
    function dvrMinOffsetFor(channel) {
        var buffer = dvrSourceWindow('buffer', channel);

        var vod = dvrSourceWindow('vod', channel);

        var min = null;

        if (buffer) {
            min = buffer.min;
        }

        if (vod && (min === null || vod.min < min)) {
            min = vod.min;
        }

        return min === null ? 0 : min;
    }

    // Échelle de la barre de position. Sans VOD, elle se cale sur la
    // profondeur DEMANDÉE et non sur ce qui est déjà en mémoire : la
    // zone colorée grandit alors vers la gauche au fur et à mesure du
    // remplissage, ce qui se lit comme une barre de progression au
    // lieu d'une barre toujours pleine.
    function dvrTimelineMax(channel) {
        if (!channel) {
            channel = dvrChannelInUse;
        }

        // Hors direct, l'échelle ne bouge plus : c'est elle qui
        // donne sa place à chaque repère, et la voir changer
        // sous la pastille se lit comme un saut de lecture.
        // Exception : en mode Bloqueur de pub (Experimental), tant qu'on
        // suit le bord de la VOD (~30 s) sans recul manuel ni pause,
        // l'échelle suit la durée croissante de la VOD.
        if (dvrFrozenTimelineMax !== null && channel === dvrChannelInUse && !dvrIsLive()) {
            if (
                typeof expVodIsPlayingVod === 'function' &&
                expVodIsPlayingVod() &&
                !(typeof expVodIsRewoundFromVodEdge === 'function' && expVodIsRewoundFromVodEdge())
            ) {
                var liveVodMax = dvrMaxOffsetFor(channel);
                if (liveVodMax > 0) {
                    dvrFrozenTimelineMax = liveVodMax;
                }
            }
            return dvrFrozenTimelineMax;
        }

        var max = dvrMaxOffsetFor(channel);

        if (!dvrVodInfoFor(channel) && isDvrChannelArmed(channel)) {
            var target =
                pageConfig.dvrBufferSeconds ||
                DEFAULT_DVR_BUFFER_SECONDS;

            if (target > max) {
                max = target;
            }
        }

        return max;
    }

    // ------------------------------------------------------------
    // Playlist reconstruit à partir de la mémoire
    // ------------------------------------------------------------

    var dvrMemoryPlaylistUrlCache = null;

    function dvrMemoryPlaylistUrl() {
        if (!dvrMemoryPlaylistUrlCache) {

            // Une URL de façade : elle n'est jamais appelée sur le
            // réseau (dvrMemoryLoader répond à sa place), mais
            // hls.js s'en sert comme base pour résoudre l'adresse
            // des segments — d'où une vraie URL absolue.
            dvrMemoryPlaylistUrlCache = location.origin + '/tp9dvr-memoire.m3u8';
        }

        return dvrMemoryPlaylistUrlCache;
    }

    // Chargeur de playlist maison, branché sur hls.js à la place de
    // son chargeur réseau (option « pLoader ») pour la seule source
    // mémoire. hls.js relit un playlist vivant toutes les quelques
    // secondes : à chaque relecture, celui-ci le reconstruit à
    // partir des segments actuellement gardés par le Worker.
    function dvrMemoryLoader() {
        this.stats = {
            aborted: false,
            loaded: 0,
            retry: 0,
            total: 0,
            chunkCount: 0,
            bwEstimate: 0,
            loading: { start: 0, first: 0, end: 0 },
            parsing: { start: 0, end: 0 },
            buffering: { start: 0, first: 0, end: 0 }
        };

        this.context = null;
        this.timer = null;
    }

    dvrMemoryLoader.prototype.destroy = function () {
        this.abort();
    };

    dvrMemoryLoader.prototype.abort = function () {
        this.stats.aborted = true;

        if (this.timer) {
            clearTimeout(this.timer);

            this.timer = null;
        }
    };

    // hls.js interroge ces deux-là au rechargement d'un playlist
    // vivant : sans elles, il lèverait sur un chargeur qui ne les
    // expose pas.
    dvrMemoryLoader.prototype.getCacheAge = function () {
        return null;
    };

    dvrMemoryLoader.prototype.getResponseHeader = function () {
        return null;
    };

    dvrMemoryLoader.prototype.load = function (context, config, callbacks) {
        var self = this;

        var stats = this.stats;

        this.context = context;

        stats.aborted = false;

        stats.loading.start = performance.now();

        // Asynchrone volontairement : hls.js suppose qu'un chargeur
        // lui rend la main avant de répondre.
        this.timer = setTimeout(
            function () {
                self.timer = null;

                if (stats.aborted) {
                    return;
                }

                var text = dvrBuildBufferPlaylist();

                stats.loading.first = performance.now();
                stats.loading.end = stats.loading.first;

                stats.loaded = text.length;
                stats.total = text.length;

                try {
                    callbacks.onSuccess(
                        {
                            url: context.url,
                            data: text
                        },
                        stats,
                        context,
                        null
                    );
                } catch (e) {
                    console.warn('[TwitchProxy][DVR] Playlist mémoire refusé :', e);
                }
            },
            0
        );
    };

    function dvrBuildBufferPlaylist() {
        var target = 2;

        dvrSegments.forEach(
            function (segment) {
                if (segment.dur > target) {
                    target = segment.dur;
                }
            }
        );

        // Surtout pas un playlist VOD terminé par #EXT-X-ENDLIST :
        // c'était une PHOTO de la mémoire à l'instant du clic. Le
        // lecteur arrivait au bout de cette photo au bout de
        // « retard » secondes de lecture et repartait au direct —
        // d'où « ça se coupe » et « ça me remet au direct alors
        // qu'il restait cinq minutes ».
        //
        // C'est maintenant un playlist VIVANT : pas d'ENDLIST, une
        // vraie séquence média, et un chargeur maison
        // (dvrMemoryLoader) qui le RECONSTRUIT chaque fois que
        // hls.js vient le relire. Les segments capturés pendant la
        // lecture s'y ajoutent donc tout seuls, et la lecture peut
        // courir jusqu'au direct sans jamais buter sur une fin.
        var rows = [
            '#EXTM3U',
            '#EXT-X-VERSION:3',
            '#EXT-X-TARGETDURATION:' + Math.ceil(target),
            '#EXT-X-MEDIA-SEQUENCE:' +
                (dvrSegments.length ? dvrSegments[0].seq : 0)
        ];

        // Un changement de qualité en cours de route change la
        // résolution et parfois le codec : sans discontinuité
        // annoncée, le lecteur se bloque à la jointure.
        var previousVariant = null;

        dvrSegments.forEach(
            function (segment) {
                if (previousVariant !== null && segment.variant !== previousVariant) {
                    rows.push('#EXT-X-DISCONTINUITY');
                }

                previousVariant = segment.variant;

                rows.push('#EXTINF:' + segment.dur.toFixed(3) + ',');

                rows.push(segment.url);
            }
        );

        return rows.join('\n');
    }

    // ------------------------------------------------------------
    // Conversion position de lecture <-> retard sur le direct
    // ------------------------------------------------------------

    function dvrCurrentOffset() {

        // Direct en pause : rien ne joue, mais le direct, lui,
        // continue d'avancer sans nous. Le retard, c'est le temps
        // passé depuis le gel — et c'est exactement là qu'on
        // repartira.
        if (dvrIsLivePaused()) {
            return (Date.now() - dvrLivePauseAt) / 1000;
        }

        // En mode direct notre lecteur ne joue rien : sa position
        // vaut zéro et la convertir donnerait un retard absurde.
        if (dvrIsLive() || !dvrVideo) {
            return 0;
        }

        var offset =
            (
                dvrLiveNow() -
                (
                    dvrSourceStartWall +
                    dvrVideo.currentTime * 1000
                )
            ) / 1000;

        return offset > 0 ? offset : 0;
    }

    // La source est chargée mais n'a pas encore d'image :
    // sa position de lecture ne veut rien dire tant qu'elle
    // n'en a pas une.
    function dvrSourceNotReady() {
        return (
            !dvrVideo ||
            dvrVideo.readyState < 2 ||
            !isFinite(dvrVideo.currentTime)
        );
    }

    // Ce que la barre et l'horloge MONTRENT, qui n'est pas
    // toujours la position calculée.
    //
    // Pendant la seconde que met une source à se charger,
    // dvrSourceStartWall et currentTime ne sont pas encore
    // ceux de la source demandée : le retard calculé part
    // n'importe où, la pastille file à gauche puis revient se
    // caler. C'est tout le « ça fait bizarre » de la bascule.
    //
    // On montre donc le retard DEMANDÉ — celui vers lequel la
    // lecture est en route — jusqu'à ce que la source ait une
    // image à montrer. L'affichage ne recule jamais : il part
    // directement où il va.
    function dvrDisplayOffset(real) {
        if (!dvrIsLive() && dvrAimedOffset !== null && (dvrSwitching || dvrSourceNotReady())) {
            return dvrAimedOffset;
        }

        return real;
    }

    function dvrMediaTimeForOffset(offset) {
        return (
            dvrLiveNow() -
            offset * 1000 -
            dvrSourceStartWall
        ) / 1000;
    }

    // « 45 s », « 3 min », « 2 h 10 » : une portée s'annonce
    // autrement qu'une position de lecture.
    function dvrFormatReach(seconds) {
        var total = Math.round(seconds);

        if (total < 90) {
            return total + ' s';
        }

        if (total < 3600) {
            return Math.round(total / 60) + ' min';
        }

        var hours = Math.floor(total / 3600);
        var minutes = Math.round((total % 3600) / 60);

        return minutes
            ? hours + ' h ' + minutes
            : hours + ' h';
    }

    // Le retard survolé, pas celui qu'on joue : on le veut lisible
    // d'un coup d'œil et pas au dixième de seconde près. Plus fin
    // sous les dix minutes, parce qu'un buffer mémoire fait trois
    // minutes en tout et qu'une précision à la minute n'y dirait
    // plus rien.
    function dvrFormatHover(seconds) {
        var total = Math.max(0, Math.round(seconds));

        if (total < 60) {
            return '-' + total + ' s';
        }

        if (total < 600) {
            return (
                '-' + Math.floor(total / 60) + ' min ' +
                (total % 60) + ' s'
            );
        }

        if (total < 3600) {
            return '-' + Math.round(total / 60) + ' min';
        }

        var hours = Math.floor(total / 3600);
        var minutes = Math.round((total % 3600) / 60);

        return minutes
            ? '-' + hours + ' h ' + minutes + ' min'
            : '-' + hours + ' h';
    }

    function dvrFormatOffset(seconds) {
        var total = Math.max(0, Math.round(seconds));

        var hours = Math.floor(total / 3600);
        var minutes = Math.floor((total % 3600) / 60);
        var rest = total % 60;

        var text =
            minutes +
            ':' +
            (rest < 10 ? '0' : '') +
            rest;

        if (hours > 0) {
            text =
                hours +
                ':' +
                (minutes < 10 ? '0' : '') +
                text;
        }

        return '-' + text;
    }

    // ------------------------------------------------------------
    // Ouverture / fermeture
    // ------------------------------------------------------------

    var dvrOpenedAt = 0;

    function openDvr(startOffset) {
        if (dvrOverlay) {
            return;
        }

        var livePageCh =
            typeof expVodAdblockOn === 'function' &&
            expVodAdblockOn() &&
            typeof expVodGetLivePageChannel === 'function'
                ? expVodGetLivePageChannel()
                : null;
        var channel =
            livePageCh ||
            getWatchedChannel() ||
            getTestChannel();

        if (!channel) {
            return;
        }

        if (!dvrSupported()) {
            alert(
                tt('Le retour arrière a besoin de hls.js, que Tampermonkey n\'a pas réussi à charger. Recharge la page, ou vérifie que le script a bien le droit de récupérer ses dépendances.', 'Rewind needs hls.js, which Tampermonkey could not load. Reload the page, or check that the script is allowed to fetch its dependencies.')
            );

            return;
        }

        dvrChannelInUse = channel;
        dvrOpenedAt = Date.now();

        injectDvrCSS();

        // Le lecteur Twitch doit être repéré AVANT que la barre ne
        // se câble : c'est de lui qu'elle prend le volume. L'ordre
        // inverse faisait démarrer le lecteur perso à 100 %.
        dvrFindLivePlayer();

        dvrBuildOverlay();

        dvrStartTicker();

        // On n'ouvre plus dans le passé : la barre se pose sur le
        // direct, qui continue de jouer sur le lecteur Twitch avec
        // son son. Rien n'est remplacé tant qu'on n'a pas reculé.
        dvrEnterLiveMode(true);

        // Sauf quand on vient rattraper une pause faite sur le
        // lecteur de Twitch lui-même : voir watchNativeTwitchPause.
        if (startOffset > DVR_LIVE_EDGE_SECONDS) {
            dvrGoToOffset(startOffset);
        }
    }

    function closeDvr() {
        if (!dvrOverlay) {
            return;
        }

        dvrStopTicker();
        if (typeof dvrPreviewReleaseVideo === 'function') {
            dvrPreviewReleaseVideo();
        }
        if (dvrNativeUnbind) dvrNativeUnbind();
        dvrNativeUnbind = null;
        if (dvrNativeBar) dvrNativeBar.remove();
        dvrNativeBar = null;
        if (dvrNativeInfo) dvrNativeInfo.remove();
        dvrNativeInfo = null;
        if (dvrFallbackGroup) dvrFallbackGroup.remove();
        dvrFallbackGroup = null;
        if (dvrSettingsFloat) dvrSettingsFloat.remove();
        dvrSettingsFloat = null;
        if (dvrSpeedFloat) dvrSpeedFloat.remove();
        dvrSpeedFloat = null;
        document.body.classList.remove('tp9dvr-menu-open');

        dvrCloseMenu();

        // Ces trois-là visent des éléments qu'on est en train de
        // retirer : les laisser courir, c'est garder l'habillage
        // vivant jusqu'à leur échéance.

        if (dvrStatusTimer) {
            clearTimeout(dvrStatusTimer);

            dvrStatusTimer = null;
        }

        if (typeof dvrOnReturnToLiveChat === 'function') {
            dvrOnReturnToLiveChat(true);
        }

        dvrDestroyPlayback();

        dvrUncoverPicture();

        dvrSendHold(false);

        try {
            dvrOverlay.remove();
        } catch (e) {}

        if (dvrVideo && typeof audioNormDetach === 'function') {
            audioNormDetach(dvrVideo, true);
        }

        dvrOverlay = null;
        dvrVideo = null;
        dvrSourceKind = null;
        dvrChannelInUse = null;
        dvrOpenedAt = 0;
        dvrLivePauseAt = 0;
        dvrPendingPause = false;

        document.body.classList.remove('tp9dvr-open');

        dvrRestoreLivePlayer();
    }

    function dvrDestroyPlayback() {

        // Le choix de rendu appartient à la source qu'on quitte.
        dvrManualLevel = -1;
        dvrSwitching = false;

        if (typeof dvrVodResetThroughput === 'function') {
            dvrVodResetThroughput(true);
        }

        if (dvrHls) {
            try {
                dvrHls.destroy();
            } catch (e) {}

            dvrHls = null;
        }

        if (dvrPlaylistUrl) {
            try {
                URL.revokeObjectURL(dvrPlaylistUrl);
            } catch (e) {}

            dvrPlaylistUrl = null;
        }

        if (typeof vodAudioClearState === 'function') {
            vodAudioClearState('dvr');
        }
    }

    // Repère le lecteur Twitch et retient son état sonore, sans
    // y toucher : en mode direct c'est lui qu'on écoute.
    function dvrFindLivePlayer() {
        dvrLiveVideo = findPlaybackVideo();
    }

    function dvrRestoreLiveSound() {
        dvrPauseReplay();
        if (spAutoplayMutingMain || (typeof expVodIsStartupGateActive === 'function' && expVodIsStartupGateActive())) {
            dvrSyncVolumeFromPlayer();
        } else {
            dvrReleaseAudioBridge();
        }

        if (!dvrLiveVideo || dvrStreamEnded()) {
            return;
        }

        try {
            dvrLiveVideo.__tp9ExpVodPaused = false;
            if (dvrLiveVideo.paused) {
                var resumed = dvrLiveVideo.play();

                if (resumed && resumed.catch) {
                    resumed.catch(function () {});
                }
            }
        } catch (e) {}
    }

    function dvrRestoreLivePlayer() {
        dvrRestoreLiveSound();

        dvrLiveVideo = null;
    }

    // ------------------------------------------------------------
    // Mode direct
    // ------------------------------------------------------------
    //
    // ⏪ ne fait plus reculer : il pose la barre par-dessus le
    // lecteur Twitch, qui continue de jouer le direct avec son
    // son. La surface laisse passer les clics, les contrôles de
    // Twitch restent donc utilisables, et RIEN n'est remplacé
    // tant qu'on n'a pas tiré le curseur en arrière.
    //
    // Conséquence voulue : tant qu'on ne touche à rien, il ne se
    // passe rien — aucun rechargement, et le direct ne prend
    // aucun retard puisque c'est toujours Twitch qui joue.

    var DVR_LIVE_EDGE_SECONDS = 3;

    // Pas des boutons ⏪ / ⏩. À 10 s il fallait cliquer trois fois
    // pour revoir une action ratée ; ici on fouille un passé court,
    // autant avancer par vraies enjambées.
    var DVR_SKIP_SECONDS = 30;

    // Recul maximal retiré du plus ancien instant disponible : voir
    // dvrGoToOffset.
    var DVR_REACH_MARGIN = 6;

    function dvrIsLive() {
        return dvrSourceKind === 'live';
    }

    // Suivi explicite d'une pause demandée par l'utilisateur sur le direct :
    // permet de ne JAMAIS confondre une pause interne posée par Twitch/IVS
    // pendant ou après un blocage pub avec une vraie pause volontaire.
    var userExplicitLivePaused = false;
    var userExplicitPauseChannel = null;
    var userExplicitPauseAt = 0;
    var livePlayVerifyTimer = null;

    function setUserExplicitLivePause(paused) {
        if (paused) {
            userExplicitLivePaused = true;
            userExplicitPauseChannel = getTestChannel();
            userExplicitPauseAt = Date.now();
            if (livePlayVerifyTimer) {
                clearTimeout(livePlayVerifyTimer);
                livePlayVerifyTimer = null;
            }
        } else {
            userExplicitLivePaused = false;
            userExplicitPauseChannel = null;
            userExplicitPauseAt = 0;
        }
    }

    function isUserExplicitlyPausedLive() {
        if (dvrIsLivePaused()) return true;
        var ch = getTestChannel();
        return Boolean(userExplicitLivePaused && ch && userExplicitPauseChannel === ch);
    }

    function dvrHasLivePlaybackStarted(video) {
        var v = video || ((dvrLiveVideo && dvrLiveVideo.isConnected) ? dvrLiveVideo : findPlaybackVideo());
        if (!v) return false;
        if ((v.currentTime || 0) >= 0.15) return true;
        var ch = getTestChannel();
        return Boolean(ch && twitchSpy.channel === ch && twitchSpy.played);
    }

    var ivsRebufferPauseSince = 0;
    var ivsRebufferPauseVideo = null;

    function isIvsTransientRebufferPause(video) {
        var v = video || ((dvrLiveVideo && dvrLiveVideo.isConnected) ? dvrLiveVideo : findPlaybackVideo());
        if (!v || !v.paused || v.error || v.ended) {
            ivsRebufferPauseSince = 0;
            ivsRebufferPauseVideo = null;
            return false;
        }
        var pState = '';
        var bufDur = 0;
        try {
            var parts = spPlayerParts(false);
            var player = parts && parts.player;
            if (player) {
                if (typeof player.getState === 'function') pState = player.getState() || '';
                if (typeof player.getBufferDuration === 'function') bufDur = Number(player.getBufferDuration()) || 0;
            }
        } catch (e) {}
        if (!pState && twitchSpy.channel === getTestChannel()) {
            pState = twitchSpy.state || '';
        }
        if (pState !== 'Playing' && pState !== 'Buffering') {
            ivsRebufferPauseSince = 0;
            ivsRebufferPauseVideo = null;
            return false;
        }
        var ahead = Math.max(typeof spAheadOf === 'function' ? spAheadOf(v) : 0, bufDur);
        if (v.readyState >= 4 || ahead >= 1.2) {
            ivsRebufferPauseSince = 0;
            ivsRebufferPauseVideo = null;
            return false;
        }
        var now = Date.now();
        if (ivsRebufferPauseVideo !== v || !ivsRebufferPauseSince) {
            ivsRebufferPauseVideo = v;
            ivsRebufferPauseSince = now;
        }
        return (now - ivsRebufferPauseSince) < 12000;
    }

    function isLivePlayerBrokenOrStuck(video) {
        var v = video || ((dvrLiveVideo && dvrLiveVideo.isConnected) ? dvrLiveVideo : findPlaybackVideo());
        if (!v || !v.isConnected) return Boolean(getTestChannel());
        if (v.error || v.ended) return true;
        var ch = getTestChannel();
        if (
            ch &&
            twitchSpy.channel === ch &&
            twitchSpy.played &&
            (twitchSpy.state === 'Ended' || twitchSpy.state === 'Idle')
        ) {
            return true;
        }
        if (v.readyState < 2 && v.networkState === 3) {
            if (dvrHasLivePlaybackStarted(v)) return true;
            if (dvrOpenedAt > 0 && (Date.now() - dvrOpenedAt) > 6000) return true;
            return false;
        }
        return false;
    }

    function rescueLivePlayerIfStuck(forceImmediate) {
        setUserExplicitLivePause(false);
        clearStraySdaHiddenOnPlayer(null);
        var ch = getTestChannel();
        if (!ch) return false;
        if (spAd.active && spAd.lastUpdateAt && (Date.now() - spAd.lastUpdateAt) > 6000) {
            spHandleMessage({ type: 'spAd', channel: spAd.channel || ch, active: false, stripping: false });
        }
        var v = (dvrLiveVideo && dvrLiveVideo.isConnected) ? dvrLiveVideo : findPlaybackVideo();
        if (forceImmediate || isLivePlayerBrokenOrStuck(v) || !v || v.readyState < 2) {
            if (livePlayVerifyTimer) {
                clearTimeout(livePlayVerifyTimer);
                livePlayVerifyTimer = null;
            }
            return reloadTwitchPlayer();
        }
        try {
            if (v.paused) {
                var p = v.play();
                if (p && p.catch) p.catch(function () {});
            }
        } catch (e) {}
        if (livePlayVerifyTimer) {
            clearTimeout(livePlayVerifyTimer);
        }
        var startT = v.currentTime;
        var startCh = ch;
        livePlayVerifyTimer = setTimeout(function () {
            livePlayVerifyTimer = null;
            if (isUserExplicitlyPausedLive() || dvrStreamEnded() || getTestChannel() !== startCh) return;
            if (dvrOverlay && !dvrIsLive()) return;
            var curV = (dvrLiveVideo && dvrLiveVideo.isConnected) ? dvrLiveVideo : findPlaybackVideo();
            if (
                !curV ||
                curV.error ||
                curV.ended ||
                curV.paused ||
                curV.readyState < 2 ||
                (curV === v && Math.abs(curV.currentTime - startT) < 0.02)
            ) {
                logEvent('info', '🔄 Reprise manuelle sans mouvement d\'image sur ' + startCh + ' : relance complète du lecteur');
                reloadTwitchPlayer();
            }
        }, 1600);
        return true;
    }

    function dvrEnterLiveMode(isInitialMount) {
        if (!dvrOverlay) {
            return;
        }

        var wasReplayingBeforeLive = !isInitialMount && !dvrIsLive();

        dvrDestroyPlayback();

        dvrRestoreNativeControls();
        dvrUncoverPicture();
        clearStraySdaHiddenOnPlayer(null);
        dvrSourceKind = 'live';

        if (wasReplayingBeforeLive && typeof dvrOnReturnToLiveChat === 'function') {
            dvrOnReturnToLiveChat(false);
        }

        // Revenir au direct annule le gel : on y est, il n'y a plus
        // rien à rattraper. Et le retard visé n'a plus d'objet.
        setUserExplicitLivePause(false);
        dvrLivePauseAt = 0;
        dvrPendingPause = false;
        dvrAimedOffset = null;

        // L'horloge reprend l'avance réelle du lecteur Twitch,
        // et la barre son échelle vivante.
        dvrFrozenAhead = null;
        dvrFrozenTimelineMax = null;

        dvrOverlay.classList.add('tp9dvr-live-mode');
        if (typeof dvrUncoverPicture === 'function') {
            dvrUncoverPicture();
        }
        if (typeof positionDvrOverlay === 'function') {
            positionDvrOverlay();
        }

        dvrSetStatus('');

        // Plus rien ne se lit depuis la mémoire : le Worker peut
        // reprendre son expiration normale.
        dvrSendHold(false);

        dvrRestoreLiveSound();
        if (typeof expVodResumeBackgroundLive === 'function') {
            expVodResumeBackgroundLive();
        }

        if (!isInitialMount && !dvrStreamEnded()) {
            if (!dvrLiveVideo || isLivePlayerBrokenOrStuck(dvrLiveVideo)) {
                reloadTwitchPlayer();
            } else if (dvrLiveVideo.paused) {
                try {
                    dvrLiveVideo.__tp9ExpVodPaused = false;
                    var resumedLive = dvrLiveVideo.play();
                    if (resumedLive && resumedLive.catch) resumedLive.catch(function () {});
                } catch (e) {}
            }
        }

        dvrRefreshControls();
    }

    function dvrLeaveLiveMode() {
        if (!dvrOverlay) {
            return;
        }

        dvrOverlay.classList.remove('tp9dvr-live-mode');
        if (typeof positionDvrOverlay === 'function') {
            positionDvrOverlay();
        }
        if (typeof dvrCoverScan === 'function') {
            setTimeout(function () {
                if (dvrOverlay && !dvrIsLive()) {
                    positionDvrOverlay();
                    dvrCoverScan(true);
                }
            }, 120);
        }

        // Figée AVANT toute autre chose : tout le calage du passé
        // se fait sur cette valeur (voir dvrReferenceAhead).
        dvrFrozenAhead = dvrLivePlayerAhead();

        // Puis l'échelle, calculée SUR cette avance-là : on est
        // encore en direct à cet instant, c'est donc exactement
        // celle que l'utilisateur avait sous les yeux.
        dvrFrozenTimelineMax = dvrTimelineMax(dvrChannelInUse);

        dvrSourceKind = null;

        dvrLivePauseAt = 0;

        // Le lecteur Twitch continue de tourner derrière : c'est
        // lui qui alimente la mémoire, et c est ce qui rend le
        // retour au direct instantané. On le fait juste taire.
        if (dvrLiveVideo) {
            try {
                dvrSyncVolumeFromPlayer();

                // Il a pu être arrêté par le bouton pause du
                // direct : on le relance, sinon la mémoire cesse de
                // se remplir et le retour au direct devient lent.
                // Stream terminé : il n'a plus rien à lire.
                // En mode Bloqueur de pub (Experimental) sur VOD, on
                // garde le direct coupé (0 Ko/s) sans le relancer.
                if (
                    dvrLiveVideo.paused &&
                    !dvrStreamEnded() &&
                    !(typeof expVodAdblockOn === 'function' && expVodAdblockOn() && dvrVodInfoFor(dvrChannelInUse))
                ) {
                    var restarted = dvrLiveVideo.play();

                    if (restarted && restarted.catch) {
                        restarted.catch(function () {});
                    }
                }
            } catch (e) {}
        }

        dvrSendHold(true);
    }

    // ------------------------------------------------------------
    // PAUSE SUR LE DIRECT
    // ------------------------------------------------------------
    //
    // Le bouton était grisé, au motif que mettre le direct en pause
    // arrêterait ce qui remplit la mémoire. C'est vrai — mais ça ne
    // vaut que pour la mémoire : quand la chaîne a un VOD, il
    // s'enregistre tout seul pendant qu'on ne regarde pas, et rien
    // ne justifie alors de refuser la pause.
    //
    // Deux chemins, donc, et ils ne se valent pas :
    //
    //   VOD     — vraie pause : on arrête le lecteur Twitch, donc
    //             aussi le téléchargement, et la reprise repart du
    //             moment du gel, lue dans l'enregistrement. Aucune
    //             limite de durée.
    //
    //   mémoire — le lecteur Twitch DOIT continuer, c'est lui qui
    //             la remplit : on bascule sur la mémoire et c'est
    //             NOTRE lecteur qu'on fige. La pause tient tant que
    //             le Worker garde les segments.
    //
    // Dans les deux cas la reprise passe par dvrGoToOffset : elle
    // repart où on s'est arrêté, jamais au direct.

    function dvrIsLivePaused() {
        return dvrLivePauseAt > 0;
    }

    function dvrLivePauseKind() {
        if (!dvrChannelInUse) {
            return null;
        }

        if (dvrVodInfoFor(dvrChannelInUse)) {
            return 'vod';
        }

        if (dvrBufferDepthFor(dvrChannelInUse) > 0) {
            return 'buffer';
        }

        // Ni mémoire ni VOD : il n'y a rien à rattraper, mais rien
        // n'interdit de figer l'image pour autant. C'est la pause
        // de Twitch, celle qu'on vient justement de masquer — la
        // refuser reviendrait à retirer une commande.
        return 'plain';
    }

    function dvrPauseLive() {
        var kind = dvrLivePauseKind();

        if (!kind) {
            return;
        }

        if (kind === 'buffer') {
            dvrPendingPause = true;

            // Juste derrière le bord du direct : assez pour que la
            // mémoire ait déjà le passage, pas assez pour que le
            // saut se voie.
            dvrGoToOffset(dvrMinOffsetFor(dvrChannelInUse) + DVR_LIVE_EDGE_SECONDS + 1);

            return;
        }

        if (!dvrLiveVideo) {
            return;
        }

        setUserExplicitLivePause(true);
        dvrLivePauseAt = Date.now();

        try {
            dvrLiveVideo.pause();
        } catch (e) {}

        dvrRefreshControls();
    }

    function dvrResumeLive() {
        var offset = (Date.now() - dvrLivePauseAt) / 1000;

        var kind = dvrLivePauseKind();

        setUserExplicitLivePause(false);
        dvrLivePauseAt = 0;

        // Rien à rattraper sur cette chaîne : on repart au direct,
        // exactement comme le ferait la reprise de Twitch.
        if (kind === 'plain') {
            dvrEnterLiveMode();

            return;
        }

        // Un gel de deux secondes ne vaut pas qu'on charge une
        // source : dvrGoToOffset renvoie alors au direct tout seul.
        dvrGoToOffset(offset);
    }

    // Le gel demandé depuis le direct ne peut s'appliquer qu'une
    // fois la source prête à rendre une image.
    function dvrApplyPendingPause() {
        if (!dvrPendingPause) {
            return false;
        }

        dvrPendingPause = false;

        dvrPauseReplay();

        dvrRefreshControls();

        return true;
    }

    var spAutoplayOverlay = null;
    var spAutoplayVideo = null;
    var spAutoplayMutingMain = false;
    var spAutoplayVisible = false;

    function spAutoplayShouldHaveAudio() {
        return Boolean(
            spAutoplayVisible &&
            spAutoplayVideo &&
            (!dvrOverlay || dvrIsLive())
        );
    }

    function getForegroundStreamVideo() {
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
        return findPlaybackVideo();
    }

    // Native controls keep their normal handlers and state. During replay or
    // during an ad covered by the ad-free autoplay player, the native element
    // reports Twitch's requested settings while its real output stays muted.
    // Only the active foreground player (replay or autoplay) receives audio.
    function dvrReleaseAudioBridge() {
        var bridge = dvrAudioBridge;
        if (!bridge) return;
        dvrAudioBridge = null;
        dvrAllowDirectVolumeWrite = true;
        try {
            ['volume', 'muted'].forEach(function (key) {
                if (bridge.own[key]) Object.defineProperty(bridge.video, key, bridge.own[key]);
                else delete bridge.video[key];
            });
            if (bridge.descriptors.volume && bridge.descriptors.volume.set) {
                bridge.descriptors.volume.set.call(bridge.video, bridge.volume);
            }
            if (bridge.descriptors.muted && bridge.descriptors.muted.set) {
                bridge.descriptors.muted.set.call(bridge.video, bridge.muted);
            }
        } catch (e) {}
        dvrAllowDirectVolumeWrite = false;
        if (typeof audioNormSyncVolumeGain === 'function') {
            audioNormSyncVolumeGain(bridge.video);
        }
    }

    function dvrSyncVolumeFromPlayer(fallbackVideo) {
        var needDvrBridge = Boolean(dvrOverlay && dvrVideo && !dvrIsLive());
        var needSpBridge = Boolean(spAutoplayMutingMain);
        var needExpGateBridge = typeof expVodIsStartupGateActive === 'function' && expVodIsStartupGateActive();
        if (!needDvrBridge && !needSpBridge && !needExpGateBridge) {
            dvrReleaseAudioBridge();
            return;
        }
        var spTargetVideo = (needSpBridge && !needDvrBridge && typeof spPlaybackVideo === 'function')
            ? spPlaybackVideo()
            : null;
        if (!spTargetVideo && (!dvrLiveVideo || !dvrLiveVideo.isConnected)) dvrFindLivePlayer();
        var video = spTargetVideo || ((dvrLiveVideo && dvrLiveVideo.isConnected) ? dvrLiveVideo : (fallbackVideo || findPlaybackVideo()));
        if (dvrAudioBridge && dvrAudioBridge.video === video) {
            if (nativeMediaMutedDesc && nativeMediaMutedDesc.set) {
                try { nativeMediaMutedDesc.set.call(video, true); } catch (e) {}
            }
            if (dvrAudioBridge.syncTargets) {
                dvrAudioBridge.syncTargets();
            }
            return;
        }
        dvrReleaseAudioBridge();
        if (!video) return;
        var bridge = { video: video, volume: video.volume, muted: video.muted, own: {}, descriptors: {}, syncTargets: null };
        var keys = ['volume', 'muted'];
        keys.forEach(function (key) {
            bridge.own[key] = Object.getOwnPropertyDescriptor(video, key);
            bridge.descriptors[key] = (key === 'volume' && nativeMediaVolumeDesc)
                ? nativeMediaVolumeDesc
                : ((key === 'muted' && nativeMediaMutedDesc)
                    ? nativeMediaMutedDesc
                    : Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, key));
        });
        // Leave non-configurable properties installed by other extensions alone.
        if (keys.some(function (key) { return bridge.own[key] && !bridge.own[key].configurable; })) return;
        function syncReplay() {
            if (dvrOverlay && dvrVideo && !dvrIsLive()) {
                setVideoVolumeRaw(dvrVideo, bridge.volume, bridge.muted);
            }
            if (spAutoplayVideo) {
                var spMuted = spAutoplayShouldHaveAudio() ? bridge.muted : true;
                setVideoVolumeRaw(spAutoplayVideo, bridge.volume, spMuted);
                if (spAutoplayShouldHaveAudio() && typeof audioNormSyncVolumeGain === 'function') {
                    audioNormSyncVolumeGain(spAutoplayVideo);
                }
            }
        }
        bridge.syncTargets = syncReplay;
        keys.forEach(function (key) {
            Object.defineProperty(video, key, {
                configurable: true,
                enumerable: true,
                get: function () { return bridge[key]; },
                set: function (value) {
                    // The media setter validates volume; physical mute stays on.
                    if (!dvrAllowDirectVolumeWrite && !isNativeVolumeUserActive()) {
                        var savedBg = getSavedChannelVolume(spAutoplayChannel || getTestChannel());
                        if (savedBg !== null) {
                            var expBg = Math.max(0, Math.min(1, savedBg));
                            bridge.descriptors.volume.set.call(video, expBg);
                            if (bridge.descriptors.muted && bridge.descriptors.muted.set) {
                                bridge.descriptors.muted.set.call(video, true);
                            }
                            bridge.volume = expBg;
                            bridge.muted = Boolean(dvrUserExplicitMuted || expBg === 0);
                            syncReplay();
                            return;
                        }
                    }
                    if (key === 'volume') {
                        bridge.descriptors.volume.set.call(video, value);
                        value = bridge.descriptors.volume.get.call(video);
                    } else {
                        value = Boolean(value);
                    }
                    if (bridge.descriptors.muted && bridge.descriptors.muted.set) {
                        bridge.descriptors.muted.set.call(video, true);
                    }
                    if (bridge[key] === value) return;
                    bridge[key] = value;
                    syncReplay();
                    if (key === 'muted') video.dispatchEvent(new Event('volumechange'));
                }
            });
        });
        dvrAudioBridge = bridge;
        if (bridge.descriptors.muted && bridge.descriptors.muted.set) {
            bridge.descriptors.muted.set.call(video, true);
        }
        syncReplay();
    }

    var DVR_SKIP_ACCUM_MS = 1100;

    var dvrSkipAccum = 0;
    var dvrSkipAccumAt = 0;

    // Des curseurs de réglage : la roue dentée est déjà celle de
    // Twitch, juste à côté, et les deux ne doivent pas se confondre.
    var DVR_ICON_PLAYER_SETTINGS = dvrSvg(
        '<path fill="currentColor" d="M3 17v2h6v-2H3zM3 5v2h10V5H3zm10 16v-2h8v-2h-8v-2h-2v6h2zM7 9v2H3v2h4v2h2V9H7zm14 4v-2H11v2h10zm-6-4h2V7h4V5h-4V3h-2v6z"/>'
    );

    // Le carton qui s'affiche au milieu du lecteur : « 42 % »,
    // « − 1 min ». Il vit hors du lecteur, en position fixe calée
    // sur son cadre : l'habillage, lui, est masqué en direct.
    var dvrHintBox = null;
    var dvrHintTimer = null;

    function dvrShowHint(html) {
        var video = (dvrLiveVideo && dvrLiveVideo.isConnected) ? dvrLiveVideo : findPlaybackVideo();
        var player = video && video.closest('.video-player, [data-a-target="video-player"]');
        if (!player) return;
        if (typeof dvrInjectIconCSS === 'function') {
            dvrInjectIconCSS();
        }
        if (!dvrHintBox) {
            dvrHintBox = document.createElement('div');
            dvrHintBox.className = 'tp9dvr-vol-hint';
        }
        // En plein écran, seul l'élément affiché est dessiné : le
        // carton doit y vivre, sinon il existe mais reste invisible.
        var hintHost = document.fullscreenElement || document.body;
        if (dvrHintBox.parentNode !== hintHost) hintHost.appendChild(dvrHintBox);
        var rect = player.getBoundingClientRect();
        dvrHintBox.style.left = (rect.left + rect.width / 2) + 'px';
        dvrHintBox.style.top = (rect.top + rect.height / 2) + 'px';
        dvrHintBox.innerHTML = html;
        dvrHintBox.classList.add('tp9dvr-vol-hint-on');
        if (dvrHintTimer) clearTimeout(dvrHintTimer);
        dvrHintTimer = setTimeout(function () {
            dvrHintTimer = null;
            dvrHintBox.classList.remove('tp9dvr-vol-hint-on');
        }, 900);
    }

    function dvrShowVolumeHint(level, muted) {
        dvrShowHint(
            (muted ? DVR_ICONS.volumeOff : {
                none: DVR_ICONS.volumeNone, low: DVR_ICONS.volumeLow, mid: DVR_ICONS.volumeMid, high: DVR_ICONS.volume
            }[dvrVolumeLevel(level)]) +
            '<span>' + (muted ? tt('Muet', 'Muted') : formatVolumePctLabel(level, true)) + '</span>'
        );
    }

    // Les clics rapprochés se CUMULENT : deux coups sur ⟲30
    // annoncent « − 1 min ».
    function dvrShowSkipHint(back) {
        var now = Date.now();
        var step = back ? DVR_SKIP_SECONDS : -DVR_SKIP_SECONDS;
        if ((now - dvrSkipAccumAt) > DVR_SKIP_ACCUM_MS || (dvrSkipAccum > 0) !== (step > 0)) {
            dvrSkipAccum = 0;
        }
        dvrSkipAccum += step;
        dvrSkipAccumAt = now;
        dvrShowHint(
            (back ? DVR_ICONS.back : DVR_ICONS.forward) +
            '<span>' + (back ? '− ' : '+ ') + dvrFormatReach(Math.abs(dvrSkipAccum)) + '</span>'
        );
    }

    // ------------------------------------------------------------
    // La molette règle le son, par pas réglable (1 % par défaut)
    // ------------------------------------------------------------
    //
    // C'est Twitch qui tient le volume maintenant : on passe donc
    // par SON curseur (valeur posée comme le ferait la souris, puis
    // événements input/change pour que Twitch l'enregistre), et par
    // son bouton muet. Dans le passé, le détournement de volume de
    // l'habillage fait suivre notre vidéo toute seule.
    var dvrWheelWatched = false;

    // Vidéo dont la molette a descendu le son jusqu'à 0 : remonter
    // repart alors du premier cran, pas du niveau d'avant la coupure.
    var dvrWheelZeroVideo = null;
    var dvrWheelTargetPct = null;
    var dvrWheelTargetTime = 0;
    var dvrWheelTargetChannel = null;
    var dvrVolumeSaveTimer = null;
    var dvrVolumeRestoreLockUntil = 0;
    var dvrVolumeRestoreTimers = [];
    var dvrSuppressNativeVolumeTrack = false;
    var currentAudioBoostLevel = 1;

    function dvrWheelStep() {
        return WHEEL_VOLUME_STEPS.indexOf(pageConfig.wheelVolumeStep) >= 0
            ? pageConfig.wheelVolumeStep
            : 1;
    }

    function dvrSetTwitchSlider(slider, value) {
        if (!slider) return;
        dvrSuppressNativeVolumeTrack = true;
        try {
            if (slider.step !== '0.001' && slider.step !== 'any') {
                slider.step = '0.001';
            }
            var setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
            setter.call(slider, String(value));
            slider.dispatchEvent(new Event('input', { bubbles: true }));
            slider.dispatchEvent(new Event('change', { bubbles: true }));
        } catch (e) {}
        dvrSuppressNativeVolumeTrack = false;
    }

    var dvrAllowDirectVolumeWrite = false;
    var dvrNativeUserVolumeUntil = 0;
    var dvrNativeSliderDragging = false;
    var dvrUserExplicitMuted = (function () {
        try { return localStorage.getItem('muted') === 'true'; } catch (e) { return false; }
    })();
    var dvrExplicitMutedChannel = '';
    var dvrLastNativeMuteClickAt = 0;
    var nativeMediaVolumeDesc = (typeof HTMLMediaElement !== 'undefined' && HTMLMediaElement.prototype)
        ? Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'volume')
        : null;
    var nativeMediaMutedDesc = (typeof HTMLMediaElement !== 'undefined' && HTMLMediaElement.prototype)
        ? Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'muted')
        : null;

    function isNativeVolumeUserActive() {
        return dvrNativeSliderDragging || Date.now() < dvrNativeUserVolumeUntil;
    }

    function isDvrBackgroundLiveVideo(video) {
        if (!video || video === dvrVideo || video === spAutoplayVideo) {
            return false;
        }
        if (dvrOverlay && dvrVideo && !dvrIsLive()) {
            return true;
        }
        if (typeof expVodIsStartupGateMutingVideo === 'function' && expVodIsStartupGateMutingVideo(video)) {
            return true;
        }
        if (spAutoplayMutingMain) {
            return true;
        }
        return false;
    }

    function setVideoVolumeRaw(video, vol, muted) {
        if (!video) return;
        var isBgLive = isDvrBackgroundLiveVideo(video);
        dvrAllowDirectVolumeWrite = true;
        try {
            if (typeof vol === 'number' && Number.isFinite(vol)) {
                var clampedVol = Math.max(0, Math.min(1, vol));
                if (nativeMediaVolumeDesc && nativeMediaVolumeDesc.set) {
                    nativeMediaVolumeDesc.set.call(video, clampedVol);
                } else {
                    video.volume = clampedVol;
                }
                if (isBgLive && dvrAudioBridge && dvrAudioBridge.video === video) {
                    dvrAudioBridge.volume = clampedVol;
                }
                if (isBgLive && dvrOverlay && dvrVideo && !dvrIsLive()) {
                    if (nativeMediaVolumeDesc && nativeMediaVolumeDesc.set) {
                        nativeMediaVolumeDesc.set.call(dvrVideo, clampedVol);
                    } else {
                        dvrVideo.volume = clampedVol;
                    }
                }
                if (isBgLive && spAutoplayVideo) {
                    if (nativeMediaVolumeDesc && nativeMediaVolumeDesc.set) {
                        nativeMediaVolumeDesc.set.call(spAutoplayVideo, clampedVol);
                    } else {
                        spAutoplayVideo.volume = clampedVol;
                    }
                }
            }
            if (typeof muted === 'boolean') {
                var physicalMute = isBgLive ? true : muted;
                if (nativeMediaMutedDesc && nativeMediaMutedDesc.set) {
                    nativeMediaMutedDesc.set.call(video, physicalMute);
                } else {
                    video.muted = physicalMute;
                }
                if (isBgLive && dvrAudioBridge && dvrAudioBridge.video === video) {
                    dvrAudioBridge.muted = muted;
                }
                if (isBgLive && dvrOverlay && dvrVideo && !dvrIsLive()) {
                    if (nativeMediaMutedDesc && nativeMediaMutedDesc.set) {
                        nativeMediaMutedDesc.set.call(dvrVideo, muted);
                    } else {
                        dvrVideo.muted = muted;
                    }
                }
                if (isBgLive && spAutoplayVideo) {
                    var spMuteTarget = spAutoplayShouldHaveAudio() ? muted : true;
                    if (nativeMediaMutedDesc && nativeMediaMutedDesc.set) {
                        nativeMediaMutedDesc.set.call(spAutoplayVideo, spMuteTarget);
                    } else {
                        spAutoplayVideo.muted = spMuteTarget;
                    }
                }
            } else if (isBgLive && nativeMediaMutedDesc && nativeMediaMutedDesc.set) {
                nativeMediaMutedDesc.set.call(video, true);
            }
        } catch (e) {}
        dvrAllowDirectVolumeWrite = false;
    }

    var cachedVodChannelById = { id: '', login: '', checkedAt: 0 };

    function getVodChannelLogin() {
        var vodId = typeof getCurrentVodRouteId === 'function' ? getCurrentVodRouteId() : null;
        if (!vodId) {
            return null;
        }
        try {
            var pathParts = (location.pathname || '').split('/').filter(Boolean);
            if (
                pathParts.length >= 3 &&
                (pathParts[1].toLowerCase() === 'video' || pathParts[1].toLowerCase() === 'v') &&
                NON_CHANNEL_PATHS.indexOf(pathParts[0].toLowerCase()) === -1
            ) {
                var routeLogin = pathParts[0].toLowerCase();
                cachedVodChannelById = { id: vodId, login: routeLogin, checkedAt: Date.now() };
                return routeLogin;
            }
        } catch (ePath) {}

        var now = Date.now();
        if (cachedVodChannelById.id === vodId && cachedVodChannelById.login) {
            return cachedVodChannelById.login;
        }
        if (cachedVodChannelById.id === vodId && (now - cachedVodChannelById.checkedAt) < 350) {
            return null;
        }
        cachedVodChannelById = { id: vodId, login: '', checkedAt: now };

        try {
            var vodVid = typeof findPlaybackVideo === 'function' ? findPlaybackVideo() : null;
            var parts = vodVid && typeof getPlayerPartsForVideo === 'function' ? getPlayerPartsForVideo(vodVid) : null;
            var content = parts && parts.state && parts.state.props && parts.state.props.content;
            var propLogin = content && (content.channelLogin || content.channel);
            if (typeof propLogin === 'string' && propLogin && NON_CHANNEL_PATHS.indexOf(propLogin.toLowerCase()) === -1) {
                cachedVodChannelById.login = propLogin.toLowerCase();
                return cachedVodChannelById.login;
            }
        } catch (eProps) {}

        if (typeof document !== 'undefined' && document.querySelectorAll) {
            var scopes = document.querySelectorAll(
                '.channel-info-content, [data-target="channel-header-left"], .channel-root__info, [data-a-target="video-player-metadata"]'
            );
            for (var s = 0; s < scopes.length; s++) {
                var links = scopes[s].querySelectorAll('a[href^="/"]');
                for (var i = 0; i < links.length; i++) {
                    var href = (links[i].getAttribute('href') || '').split('?')[0].split('#')[0];
                    var m = href.match(/^\/([a-zA-Z0-9_]{2,30})(?:\/videos)?$/i);
                    if (m && NON_CHANNEL_PATHS.indexOf(m[1].toLowerCase()) === -1) {
                        cachedVodChannelById.login = m[1].toLowerCase();
                        return cachedVodChannelById.login;
                    }
                }
            }
            var fBtn = typeof findFollowButton === 'function' ? findFollowButton() : null;
            var hb = fBtn && fBtn.parentElement;
            for (var up = 0; hb && hb !== document.body && up < 6; up++, hb = hb.parentElement) {
                if (!hb.querySelectorAll) continue;
                var hLinks = hb.querySelectorAll('a[href^="/"]');
                for (var h = 0; h < hLinks.length; h++) {
                    var hHref = (hLinks[h].getAttribute('href') || '').split('?')[0].split('#')[0];
                    var hm = hHref.match(/^\/([a-zA-Z0-9_]{2,30})(?:\/videos)?$/i);
                    if (hm && NON_CHANNEL_PATHS.indexOf(hm[1].toLowerCase()) === -1) {
                        cachedVodChannelById.login = hm[1].toLowerCase();
                        return cachedVodChannelById.login;
                    }
                }
            }
        }
        return null;
    }

    function getEffectiveVolumeChannel(explicitChannel) {
        var ch = explicitChannel ||
            (typeof getTestChannel === 'function' && getTestChannel()) ||
            getVodChannelLogin() ||
            '';
        return String(ch).toLowerCase();
    }

    function getSavedChannelVolume(channel) {
        var ch = getEffectiveVolumeChannel(channel);
        if (pageConfig.perStreamerVolume !== false && ch && pageConfig.channelVolumes && typeof pageConfig.channelVolumes[ch] === 'number') {
            var v = pageConfig.channelVolumes[ch];
            return (!pageConfig.audioBoost && v > 1) ? 1 : v;
        }
        if (typeof pageConfig.lastGlobalVolume === 'number') {
            var g = pageConfig.lastGlobalVolume;
            return (!pageConfig.audioBoost && g > 1) ? 1 : g;
        }
        try {
            var lsVol = parseFloat(localStorage.getItem('volume'));
            if (Number.isFinite(lsVol) && lsVol >= 0 && lsVol <= 1) {
                if (dvrUserExplicitMuted && localStorage.getItem('muted') === 'true') {
                    return 0;
                }
                if (lsVol > 0) {
                    return lsVol;
                }
            }
        } catch (e) {}
        return null;
    }

    function saveChannelVolume(channel, level) {
        var maxLevel = pageConfig.audioBoost ? 2 : 1;
        level = Math.max(0, Math.min(maxLevel, Math.round(level * 1000) / 1000));
        var ch = getEffectiveVolumeChannel(channel);
        dvrUserExplicitMuted = (level === 0);
        dvrExplicitMutedChannel = (level === 0) ? ch : '';
        pageConfig.lastGlobalVolume = level;
        if (!pageConfig.channelVolumes || typeof pageConfig.channelVolumes !== 'object') {
            pageConfig.channelVolumes = {};
        }
        if (ch && pageConfig.perStreamerVolume !== false) {
            pageConfig.channelVolumes[ch] = level;
        }
        try {
            var baseVol = Math.max(0, Math.min(1, level));
            localStorage.setItem('volume', String(baseVol));
            localStorage.setItem('muted', String(level === 0));
        } catch (e) {}
        if (dvrVolumeSaveTimer) clearTimeout(dvrVolumeSaveTimer);
        dvrVolumeSaveTimer = setTimeout(function () {
            dvrVolumeSaveTimer = null;
            saveConfig(pageConfig);
            broadcastConfig();
        }, 150);
        if (typeof updateMenuVolumeUI === 'function') {
            updateMenuVolumeUI(level, ch);
        }
    }

    function applyVolumeLevelToPlayer(level, showHint) {
        var maxLevel = pageConfig.audioBoost ? 2 : 1;
        level = Math.max(0, Math.min(maxLevel, Math.round(level * 1000) / 1000));
        var baseLevel = Math.max(0, Math.min(1, level));
        var shouldMute = dvrUserExplicitMuted || (baseLevel === 0);
        var boostFactor = (pageConfig.audioBoost && level > 1) ? level : 1;
        currentAudioBoostLevel = boostFactor;
        var player = document.querySelector(PLAYER_ROOT);
        var video = player ? dvrPlayerVideo(player) : findPlaybackVideo();
        var controls = player && player.querySelector('[data-a-target="player-controls"]');
        var slider = controls && controls.querySelector('[data-a-target="player-volume-slider"]');
        var core = player ? twitchPlayerCore(player) : null;

        try {
            var lsVol = Math.max(0, Math.min(1, baseLevel));
            localStorage.setItem('volume', String(lsVol));
            localStorage.setItem('muted', String(shouldMute));
        } catch (e) {}

        if (slider) {
            var max = parseFloat(slider.max) || 1;
            var sliderValue = shouldMute ? 0 : (Math.round(baseLevel * max * 1000) / 1000);
            if (Math.abs(parseFloat(slider.value) - sliderValue) > 0.0005) {
                dvrSetTwitchSlider(slider, sliderValue);
            }
        }
        if (core) {
            dvrAllowDirectVolumeWrite = true;
            try {
                core.setVolume(baseLevel);
                if (core.setMuted) core.setMuted(shouldMute);
            } catch (e) {}
            dvrAllowDirectVolumeWrite = false;
        }
        if (video) {
            setVideoVolumeRaw(video, baseLevel, shouldMute);
        }
        if (spAutoplayVideo) {
            setVideoVolumeRaw(spAutoplayVideo, baseLevel, spAutoplayShouldHaveAudio() ? shouldMute : true);
        }
        if (typeof audioNormRefresh === 'function') {
            audioNormRefresh();
        }
        if (typeof audioNormSyncVolumeGain === 'function') {
            audioNormSyncVolumeGain(getForegroundStreamVideo());
        }
        if (dvrOverlay) {
            dvrSetVolume(baseLevel, shouldMute, true);
        }
        if (showHint) {
            dvrShowVolumeHint(level, shouldMute);
        }
    }

    function isExcludedFromMainVolumeGuard(video) {
        if (!video || isMiniPlayerVideo(video) || isOwnPlayerVideo(video) || isPreviewOrAuxiliaryVideo(video)) {
            return true;
        }
        if (typeof isHomeCarouselVideo === 'function' && isHomeCarouselVideo(video)) {
            return true;
        }
        // Hors page de chaîne, de VOD ou de clip (ex: Accueil, Parcourir, Recherche),
        // laisser le navigateur et Twitch gérer librement le mode muet requis par l'autoplay.
        if (
            !(typeof getTestChannel === 'function' && getTestChannel()) &&
            !(typeof getCurrentVodRouteId === 'function' && getCurrentVodRouteId()) &&
            !(typeof isClipOrTrailerContext === 'function' && isClipOrTrailerContext(video))
        ) {
            return true;
        }
        return false;
    }

    function enforceSavedVolumeOnVideoSync(video) {
        if (scriptIsOff() || !video || !(video instanceof HTMLVideoElement)) return;
        if (isMiniPlayerVideo(video) || isOwnPlayerVideo(video)) return;
        if (isAdVideoElement(video)) {
            setVideoVolumeRaw(video, 0, true);
            return;
        }
        if (isExcludedFromMainVolumeGuard(video)) return;
        var effCh = typeof getEffectiveVolumeChannel === 'function' ? getEffectiveVolumeChannel() : getTestChannel();
        var saved = getSavedChannelVolume(effCh);
        if (saved === null) return;
        if (typeof pageConfig !== 'undefined' && typeof currentAudioBoostLevel !== 'undefined') {
            var nextBoost = (pageConfig.audioBoost && saved > 1) ? saved : 1;
            if (currentAudioBoostLevel !== nextBoost) {
                currentAudioBoostLevel = nextBoost;
                if (typeof audioNormRefresh === 'function') {
                    audioNormRefresh();
                }
            }
        }
        var expectedBase = Math.max(0, Math.min(1, saved));
        var shouldMute = dvrUserExplicitMuted || (expectedBase === 0);
        setVideoVolumeRaw(video, expectedBase, shouldMute);
        if (typeof audioNormSyncVolumeGain === 'function') {
            audioNormSyncVolumeGain(video);
        }
    }

    // Intercepte de manière synchrone le setter natif HTMLMediaElement.prototype.volume
    // et HTMLMediaElement.prototype.play afin que Twitch ne puisse jamais réinitialiser
    // brièvement le volume à 100 % lors d'un rechargement de flux ou de pub.
    (function installSynchronousVolumeGuard() {
        if (typeof HTMLMediaElement === 'undefined' || !HTMLMediaElement.prototype) return;
        if (HTMLMediaElement.prototype.__tp9VolumeGuarded) return;
        try {
            Object.defineProperty(HTMLMediaElement.prototype, '__tp9VolumeGuarded', {
                value: true,
                configurable: false,
                enumerable: false
            });
        } catch (e) {}

        if (nativeMediaVolumeDesc && nativeMediaVolumeDesc.get && nativeMediaVolumeDesc.set) {
            try {
                Object.defineProperty(HTMLMediaElement.prototype, 'volume', {
                    configurable: true,
                    enumerable: true,
                    get: function () {
                        return nativeMediaVolumeDesc.get.call(this);
                    },
                    set: function (val) {
                        var num = Number(val);
                        if (!Number.isFinite(num)) return;
                        var clamped = Math.max(0, Math.min(1, num));
                        if (!scriptIsOff() && (this instanceof HTMLVideoElement) && isAdVideoElement(this)) {
                            nativeMediaVolumeDesc.set.call(this, 0);
                            if (nativeMediaMutedDesc && nativeMediaMutedDesc.set) {
                                nativeMediaMutedDesc.set.call(this, true);
                            }
                            return;
                        }
                        if (
                            !scriptIsOff() &&
                            !dvrAllowDirectVolumeWrite &&
                            (this instanceof HTMLVideoElement) &&
                            !isExcludedFromMainVolumeGuard(this)
                        ) {
                            var bgLiveVol = isDvrBackgroundLiveVideo(this);
                            var fgAudioTarget = bgLiveVol ? getForegroundStreamVideo() : this;
                            if (isNativeVolumeUserActive()) {
                                var curChVol = (typeof getEffectiveVolumeChannel === 'function' ? getEffectiveVolumeChannel() : (getTestChannel() || '')).toLowerCase();
                                var isMuteBtnZero = (clamped === 0 && (Date.now() - dvrLastNativeMuteClickAt) < 450);
                                dvrUserExplicitMuted = (clamped === 0);
                                dvrExplicitMutedChannel = dvrUserExplicitMuted ? curChVol : '';
                                nativeMediaVolumeDesc.set.call(this, clamped);
                                if (bgLiveVol && nativeMediaMutedDesc && nativeMediaMutedDesc.set) {
                                    nativeMediaMutedDesc.set.call(this, true);
                                }
                                if (bgLiveVol && spAutoplayVideo && nativeMediaVolumeDesc.set) {
                                    nativeMediaVolumeDesc.set.call(spAutoplayVideo, clamped);
                                    if (nativeMediaMutedDesc && nativeMediaMutedDesc.set) {
                                        nativeMediaMutedDesc.set.call(spAutoplayVideo, spAutoplayShouldHaveAudio() ? dvrUserExplicitMuted : true);
                                    }
                                }
                                if (isMuteBtnZero) {
                                    try { localStorage.setItem('muted', 'true'); } catch (e) {}
                                    if (typeof updateMenuVolumeUI === 'function') updateMenuVolumeUI(0, curChVol);
                                } else {
                                    saveChannelVolume(curChVol, clamped);
                                }
                                if (typeof audioNormSyncVolumeGain === 'function') {
                                    audioNormSyncVolumeGain(fgAudioTarget);
                                }
                                return;
                            }
                            var saved = getSavedChannelVolume(typeof getEffectiveVolumeChannel === 'function' ? getEffectiveVolumeChannel() : getTestChannel());
                            if (saved !== null) {
                                var expectedBase = Math.max(0, Math.min(1, saved));
                                nativeMediaVolumeDesc.set.call(this, expectedBase);
                                if (nativeMediaMutedDesc && nativeMediaMutedDesc.set) {
                                    nativeMediaMutedDesc.set.call(this, bgLiveVol ? true : (dvrUserExplicitMuted || expectedBase === 0));
                                }
                                if (typeof audioNormSyncVolumeGain === 'function') {
                                    audioNormSyncVolumeGain(fgAudioTarget);
                                }
                                return;
                            }
                            // Empêche une mise à 0 % silencieuse par Twitch (ex: survol barre latérale)
                            var curVol = nativeMediaVolumeDesc.get.call(this);
                            if (clamped === 0 && curVol > 0 && !dvrUserExplicitMuted) {
                                return;
                            }
                        }
                        nativeMediaVolumeDesc.set.call(this, clamped);
                        if (isDvrBackgroundLiveVideo(this) && nativeMediaMutedDesc && nativeMediaMutedDesc.set) {
                            nativeMediaMutedDesc.set.call(this, true);
                        }
                        if (
                            typeof audioNormSyncVolumeGain === 'function' &&
                            (this instanceof HTMLVideoElement) &&
                            (this === dvrVideo || this === spAutoplayVideo || !isExcludedFromMainVolumeGuard(this))
                        ) {
                            audioNormSyncVolumeGain(this);
                        }
                    }
                });
            } catch (e) {}
        }

        if (nativeMediaMutedDesc && nativeMediaMutedDesc.get && nativeMediaMutedDesc.set) {
            try {
                Object.defineProperty(HTMLMediaElement.prototype, 'muted', {
                    configurable: true,
                    enumerable: true,
                    get: function () {
                        return nativeMediaMutedDesc.get.call(this);
                    },
                    set: function (val) {
                        var boolVal = !!val;
                        if (!scriptIsOff() && (this instanceof HTMLVideoElement) && isAdVideoElement(this)) {
                            nativeMediaMutedDesc.set.call(this, true);
                            return;
                        }
                        if (isDvrBackgroundLiveVideo(this)) {
                            if (isNativeVolumeUserActive()) {
                                dvrUserExplicitMuted = boolVal;
                                dvrExplicitMutedChannel = boolVal ? (getTestChannel() || '').toLowerCase() : '';
                                try { localStorage.setItem('muted', String(boolVal)); } catch (e) {}
                                if (dvrOverlay && dvrVideo && !dvrIsLive()) {
                                    nativeMediaMutedDesc.set.call(dvrVideo, boolVal);
                                }
                                if (spAutoplayVideo) {
                                    nativeMediaMutedDesc.set.call(spAutoplayVideo, spAutoplayShouldHaveAudio() ? boolVal : true);
                                }
                                if (typeof audioNormSyncVolumeGain === 'function') {
                                    audioNormSyncVolumeGain(getForegroundStreamVideo());
                                }
                            }
                            nativeMediaMutedDesc.set.call(this, true);
                            return;
                        }
                        if (
                            !scriptIsOff() &&
                            !dvrAllowDirectVolumeWrite &&
                            (this instanceof HTMLVideoElement) &&
                            !isExcludedFromMainVolumeGuard(this)
                        ) {
                            if (isNativeVolumeUserActive()) {
                                var curChMute = (typeof getEffectiveVolumeChannel === 'function' ? getEffectiveVolumeChannel() : (getTestChannel() || '')).toLowerCase();
                                dvrUserExplicitMuted = boolVal;
                                dvrExplicitMutedChannel = boolVal ? curChMute : '';
                                try { localStorage.setItem('muted', String(boolVal)); } catch (e) {}
                                nativeMediaMutedDesc.set.call(this, boolVal);
                                if (!boolVal) {
                                    var unmutedSaved = getSavedChannelVolume(curChMute);
                                    if (unmutedSaved && unmutedSaved > 0 && nativeMediaVolumeDesc && nativeMediaVolumeDesc.set) {
                                        nativeMediaVolumeDesc.set.call(this, Math.min(1, unmutedSaved));
                                    }
                                }
                                if (typeof updateMenuVolumeUI === 'function') {
                                    updateMenuVolumeUI(boolVal ? 0 : undefined, curChMute);
                                }
                                if (typeof audioNormSyncVolumeGain === 'function') {
                                    audioNormSyncVolumeGain(this);
                                }
                                return;
                            }
                            var saved = getSavedChannelVolume(typeof getEffectiveVolumeChannel === 'function' ? getEffectiveVolumeChannel() : getTestChannel());
                            if (saved !== null) {
                                var expectedBase = Math.max(0, Math.min(1, saved));
                                if (nativeMediaVolumeDesc && nativeMediaVolumeDesc.set) {
                                    nativeMediaVolumeDesc.set.call(this, expectedBase);
                                }
                                var shouldMute = dvrUserExplicitMuted || (expectedBase === 0);
                                nativeMediaMutedDesc.set.call(this, shouldMute);
                                if (typeof audioNormSyncVolumeGain === 'function') {
                                    audioNormSyncVolumeGain(this);
                                }
                                return;
                            }
                            // Empêche Twitch de couper le son du lecteur principal lors du survol d'un aperçu dans la barre latérale
                            if (boolVal && !dvrUserExplicitMuted) {
                                nativeMediaMutedDesc.set.call(this, false);
                                return;
                            }
                        }
                        nativeMediaMutedDesc.set.call(this, boolVal);
                    }
                });
            } catch (e) {}
        }

        var nativePlay = HTMLMediaElement.prototype.play;
        if (typeof nativePlay === 'function') {
            try {
                HTMLMediaElement.prototype.play = function () {
                    if (
                        !scriptIsOff() &&
                        (this instanceof HTMLVideoElement) &&
                        !isMiniPlayerVideo(this) &&
                        !isOwnPlayerVideo(this)
                    ) {
                        var selfVid = this;
                        if (
                            selfVid.__tp9ExpVodPaused &&
                            typeof expVodShouldHoldBackgroundLive === 'function' &&
                            expVodShouldHoldBackgroundLive()
                        ) {
                            return Promise.resolve();
                        }
                        if (typeof shouldBlockAutoplayForVideo === 'function' && shouldBlockAutoplayForVideo(selfVid)) {
                            pauseAutoplayVideo(selfVid);
                            return createAutoplayBlockedPromise();
                        }
                        if (!selfVid.__tp9SdaMetaHooked) {
                            selfVid.__tp9SdaMetaHooked = true;
                            selfVid.addEventListener('loadedmetadata', function () {
                                if (typeof scheduleSdaSweep === 'function') {
                                    scheduleSdaSweep();
                                }
                            });
                        }
                        if (typeof scheduleSdaSweep === 'function') {
                            scheduleSdaSweep();
                        }
                        if (isAdVideoElement(selfVid)) {
                            setVideoVolumeRaw(selfVid, 0, true);
                        } else {
                            enforceSavedVolumeOnVideoSync(selfVid);
                            if (!selfVid.__tp9InPlayHook && typeof expVodOnNativeVideoPlay === 'function') {
                                selfVid.__tp9InPlayHook = true;
                                try {
                                    expVodOnNativeVideoPlay(selfVid);
                                } finally {
                                    selfVid.__tp9InPlayHook = false;
                                }
                            }
                            if (
                                selfVid.__tp9ExpVodPaused &&
                                typeof expVodShouldHoldBackgroundLive === 'function' &&
                                expVodShouldHoldBackgroundLive()
                            ) {
                                return Promise.resolve();
                            }
                        }
                    }
                    return nativePlay.apply(this, arguments);
                };
            } catch (e) {}
        }
    })();

    function scheduleVolumeRestore(channel, lockMs) {
        if (scriptIsOff()) return;
        var targetCh = getEffectiveVolumeChannel(channel);
        if (
            dvrUserExplicitMuted &&
            pageConfig.perStreamerVolume !== false &&
            targetCh &&
            dvrExplicitMutedChannel &&
            targetCh !== dvrExplicitMutedChannel &&
            pageConfig.channelVolumes &&
            typeof pageConfig.channelVolumes[targetCh] === 'number' &&
            pageConfig.channelVolumes[targetCh] > 0
        ) {
            dvrUserExplicitMuted = false;
            dvrExplicitMutedChannel = '';
        }
        var saved = getSavedChannelVolume(targetCh);
        if (saved === null) return;
        if (saved === 0) {
            dvrUserExplicitMuted = true;
            dvrExplicitMutedChannel = targetCh;
        }
        dvrVolumeRestoreLockUntil = Date.now() + (lockMs || 2200);
        while (dvrVolumeRestoreTimers.length) {
            clearTimeout(dvrVolumeRestoreTimers.pop());
        }
        dvrWheelTargetPct = Math.round(saved * 1000) / 10;
        dvrWheelTargetTime = Date.now();
        dvrWheelTargetChannel = targetCh;
        applyVolumeLevelToPlayer(saved, false);
        [30, 90, 220, 500, 1000, 1800].forEach(function (delay) {
            var tid = setTimeout(function () {
                var resolvedCh = getEffectiveVolumeChannel(channel);
                var targetSaved = getSavedChannelVolume(resolvedCh);
                if (targetSaved !== null) {
                    applyVolumeLevelToPlayer(targetSaved, false);
                }
            }, delay);
            dvrVolumeRestoreTimers.push(tid);
        });
    }

    // Molette et clic ne dépendent pas du lecteur custom : seul le mode
    // Désactivé les coupe.
    var PLAYER_ROOT = '.video-player,.video-player__container,[data-a-target="video-player"]';

    var dvrPlayerInputLogged = {};

    // Une ligne par cas et par page : si la molette ou le clic ne
    // répond pas, les logs disent où ça s'arrête.
    function dvrPlayerInputLog(text) {
        if (dvrPlayerInputLogged[text]) return;
        dvrPlayerInputLogged[text] = true;
        logEvent('info', text);
    }

    var PLAYER_SCROLLABLE_MENUS =
        '#tp9-dashboard,#tp9-stats,#tp9-toast,#tp9-chat-modal,.tp9dvr-menu,' +
        '.tp9-emote-picker,#tp9-emote-autocomplete,#tp9-sidebar-preview-card,#tp9-emote-hover-card,' +
        '[data-a-target="player-settings-menu"],[data-a-target="emote-picker"]';

    var NON_PLAYER_OVERLAYS =
        PLAYER_SCROLLABLE_MENUS + ',' +
        '[role="dialog"],[role="menu"],[role="listbox"],[aria-modal="true"],' +
        '.ReactModalPortal,.tw-modal-layer,.tw-balloon,[data-a-target*="modal"],' +
        '.chat-room,.chat-shell,.channel-root__right-column,.top-nav,.side-nav';

    // Détecte si l'élément sous la souris appartient à une fenêtre, modale
    // ou popup flottante posée DEVANT le lecteur (ex: menu d'émotes BTTV,
    // paramètres BTTV, modales Twitch) qui ne fait pas partie du lecteur.
    function isFloatingOverlayInFrontOfPlayer(target, around) {
        if (!target || target.nodeType !== 1) return false;
        if (target.closest(NON_PLAYER_OVERLAYS)) return true;
        if (around && around.contains(target)) return false;
        if (dvrOverlay && dvrOverlay.contains(target)) return false;
        if (target.closest('.persistent-player,.channel-root__player,.tp9dvr-overlay,.tp9dvr-native-bar,.tp9dvr-native-info')) {
            return false;
        }

        for (var el = target; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
            if (around && (el === around || el.contains(around))) {
                return false;
            }
            if (el.querySelector && el.querySelector('.video-player,.channel-root__player')) {
                return false;
            }
            var cls = typeof el.className === 'string' ? el.className : '';
            var id = el.id || '';
            if (/(^|\s)bttv-/.test(cls) || id.indexOf('bttv') === 0) {
                return true;
            }
            try {
                var cs = window.getComputedStyle(el);
                if (cs.position === 'fixed') {
                    return true;
                }
                if (cs.overflowY === 'auto' || cs.overflowY === 'scroll') {
                    return true;
                }
                var bg = cs.backgroundColor && cs.backgroundColor.match(/rgba?\(([^)]+)\)/);
                if (bg) {
                    var parts = bg[1].split(',');
                    var alpha = parts.length > 3 ? parseFloat(parts[3]) : 1;
                    if (alpha >= 0.65) {
                        var r = el.getBoundingClientRect();
                        if (r.width > 40 && r.height > 40 && (r.width < window.innerWidth * 0.92 || r.height < window.innerHeight * 0.92)) {
                            return true;
                        }
                    }
                }
            } catch (e) {}
        }
        return false;
    }

    // Le lecteur sous la souris. On part de ce qui est sous le curseur ;
    // et si le calque sous la souris est à côté du lecteur (layout Twitch),
    // on vérifie la position de la vidéo tout en excluant les fenêtres flottantes.
    function dvrPlayerAt(event) {
        var target = event.target;
        if (target && target.nodeType === 3) {
            target = target.parentElement;
        }
        if (target && target.closest) {
            if (target.closest(PLAYER_SCROLLABLE_MENUS)) return null;
            var root = target.closest(PLAYER_ROOT);
            if (root) return root.closest('.video-player') || root;
            if (target.closest(NON_PLAYER_OVERLAYS)) return null;
        }
        var video = (dvrLiveVideo && dvrLiveVideo.isConnected) ? dvrLiveVideo : findPlaybackVideo();
        var around = video && (video.closest('.video-player') || video.closest(PLAYER_ROOT));
        if (!around) return null;
        if (target && isFloatingOverlayInFrontOfPlayer(target, around)) return null;
        var rect = around.getBoundingClientRect();
        var inside = event.clientX >= rect.left && event.clientX <= rect.right &&
            event.clientY >= rect.top && event.clientY <= rect.bottom;
        return inside ? around : null;
    }

    function dvrPlayerVideo(player) {
        var videos = player.querySelectorAll('video');
        for (var i = 0; i < videos.length; i++) {
            if (!isOwnPlayerVideo(videos[i])) return videos[i];
        }
        return (dvrLiveVideo && dvrLiveVideo.isConnected) ? dvrLiveVideo : findPlaybackVideo();
    }

    // Comme BetterTTV : le lecteur de Twitch lui-même, retrouvé par React
    // en remontant depuis son calque de clic. Il garde le volume et
    // l'interface alignés, sans passer par le curseur du lecteur.
    function twitchPlayerCore(player) {
        if (!player) return null;
        if (player.__tp9Core && typeof player.__tp9Core.setVolume === 'function') {
            return player.__tp9Core;
        }
        var element = player.querySelector('[data-a-target="player-overlay-click-handler"]') || player;
        var keys = Object.keys(element);
        var key = null;
        for (var k = 0; k < keys.length; k++) {
            if (keys[k].indexOf('__reactFiber$') === 0 || keys[k].indexOf('__reactInternalInstance$') === 0) {
                key = keys[k];
                break;
            }
        }
        var node = key ? element[key] : null;
        for (var depth = 0; node && depth <= 35; depth++) {
            try {
                var value = node.dependencies.firstContext.memoizedValue;
                var core = value.mediaPlayerInstance.playerInstance.core;
                if (core && typeof core.setVolume === 'function') {
                    player.__tp9Core = core;
                    return core;
                }
            } catch (e) {}
            node = node.return;
        }
        return null;
    }

    function dvrWheelVolume(event) {
        if (scriptIsOff()) return;
        if (pageConfig.wheelVolumeLock === false) return;
        // Ctrl + molette, c'est le zoom du navigateur.
        if (event.ctrlKey) return;
        // Menus posés sur le lecteur : la molette y fait défiler.
        if (event.target && event.target.closest && event.target.closest(
            '#tp9-dashboard,#tp9-stats,#tp9-toast,#tp9-chat-modal,.tp9dvr-menu,' +
            '[data-a-target="player-settings-menu"],.tp9-emote-picker'
        )) return;
        var player = dvrPlayerAt(event);
        if (!player) return;
        if (player.closest && player.closest('.video-player__container--mini,[data-a-player-state="mini"]')) return;
        var video = dvrPlayerVideo(player);
        if (video && isMiniPlayerVideo(video)) return;

        // Bloque IMMÉDIATEMENT le défilement de la page dès que la souris
        // est sur le lecteur principal (même si la vidéo est en train de
        // recharger pendant une pub).
        event.preventDefault();
        event.stopPropagation();

        if (!video) {
            dvrPlayerInputLog('Molette sur le lecteur : vidéo en rechargement');
            return;
        }
        if (event.deltaY === 0) return;

        var now = Date.now();
        var up = event.deltaY < 0;
        var ch = getEffectiveVolumeChannel();
        var step = dvrWheelStep();
        var maxPct = pageConfig.audioBoost ? 200 : 100;
        if (typeof audioNormWake === 'function') {
            audioNormWake();
        }

        var muted = video.muted || video.volume === 0;
        if (!muted) dvrWheelZeroVideo = null;

        // Cible en mémoire : permet d'enchaîner les crans de molette très vite
        // sans attendre le retour asynchrone de video.volume par Twitch.
        var current;
        if (dvrWheelTargetPct !== null && (now - dvrWheelTargetTime) < 750 && dvrWheelTargetChannel === ch) {
            current = dvrWheelTargetPct;
        } else {
            var saved = getSavedChannelVolume(ch);
            if (saved !== null && saved > 1 && pageConfig.audioBoost && !muted && video.volume >= 0.98) {
                current = Math.round(saved * 1000) / 10;
            } else if (saved !== null && saved > 0 && saved < 0.01 && !muted && Math.abs(video.volume - saved) < 0.006) {
                current = Math.round(saved * 1000) / 10;
            } else {
                current = muted ? 0 : Math.round(video.volume * 1000) / 10;
            }
        }

        // Entre 0 % et 1 %, la molette règle toujours par paliers ultra-fins de 0,10 %
        // (1% → 0.90% → 0.80% … → 0.10% → 0% et inversement) ;
        // au-dessus de 1 %, elle utilise le pas choisi par l'utilisateur (1 %, 2 %, 5 %, 10 %).
        var target;
        if (up) {
            if (current < 1) {
                target = Math.min(1, Math.round((current + 0.1) * 10) / 10);
            } else {
                target = (Math.floor(current / step) + 1) * step;
            }
        } else {
            if (current <= 1) {
                target = Math.max(0, Math.round((current - 0.1) * 10) / 10);
            } else {
                target = (Math.ceil(current / step) - 1) * step;
                if (target < 1) {
                    target = 1;
                }
            }
        }
        if (target < 0) target = 0;
        if (target > maxPct) target = maxPct;

        dvrWheelTargetPct = target;
        dvrWheelTargetTime = now;
        dvrWheelTargetChannel = ch;

        var level = Math.round((target / 100) * 1000) / 1000;
        dvrWheelZeroVideo = level === 0 ? video : null;

        saveChannelVolume(ch, level);
        applyVolumeLevelToPlayer(level, true);
    }

    // Clic sur l'image : lecture ou pause. Les boutons, menus et barres
    // du lecteur gardent leurs clics.
    var PLAYER_NOT_SURFACE =
        'button,a,input,select,textarea,label,' +
        '[role="button"],[role="menu"],[role="dialog"],[role="slider"],' +
        '[data-a-target="player-controls"],[data-a-target="player-settings-menu"],' +
        '.tp9dvr-native-bar,.tp9dvr-native-info,.tp9dvr-menu,.tp9-sp-badge';

    // Le temps de voir arriver un second clic : le double clic reste le
    // plein écran, sans pause et reprise au passage.
    var PLAYER_CLICK_DELAY_MS = 220;
    var dvrPlayerClickTimer = null;

    function dvrPlayerMenuOpen(player) {
        if (player.querySelector('[data-a-target="player-settings-menu"]')) return true;
        if (typeof bttvPickerEl !== 'undefined' && bttvPickerEl && bttvPickerEl.style.display === 'flex') return true;
        return [
            dvrSettingsFloat,
            dvrSpeedFloat,
            typeof vodSettingsFloat !== 'undefined' ? vodSettingsFloat : null,
            typeof vodSpeedFloat !== 'undefined' ? vodSpeedFloat : null
        ].some(function (menu) {
            return !!menu && menu.getClientRects().length > 0;
        });
    }

    function dvrPlayerSurfaceToggle(player) {
        if (dvrOverlay) {
            dvrTogglePlayback();
            return;
        }
        if (
            typeof spAutoplayActive !== 'undefined' && spAutoplayActive &&
            typeof spAutoplayVisible !== 'undefined' && spAutoplayVisible &&
            typeof spAutoplayVideo !== 'undefined' && spAutoplayVideo &&
            spAutoplayVideo.isConnected
        ) {
            var resumeAp = isUserExplicitlyPausedLive() || spAutoplayVideo.paused || spAutoplayVideo.ended;
            setUserExplicitLivePause(!resumeAp);
            if (resumeAp) {
                try {
                    var pApSurf = spAutoplayVideo.play();
                    if (pApSurf && pApSurf.catch) pApSurf.catch(function () {});
                } catch (eApSurf) {}
            } else {
                try { spAutoplayVideo.pause(); } catch (eApPause) {}
            }
            return;
        }
        var v = dvrPlayerVideo(player);
        var onLiveChannel = Boolean(getTestChannel()) && !isClipOrTrailerContext(v) && !isOfflineChannelAutoplayVideo(v);
        if (onLiveChannel && (!v || isLivePlayerBrokenOrStuck(v))) {
            rescueLivePlayerIfStuck(true);
            return;
        }
        var wantsPlay = !v || v.paused || v.ended;
        if (wantsPlay) {
            unlockAutoplayForTarget(player);
        } else {
            lockAutoplayOnUserPause(player);
        }
        if (onLiveChannel) {
            setUserExplicitLivePause(!wantsPlay);
        }
        var button = player.querySelector('[data-a-target="player-play-pause-button"]');
        if (button) {
            button.click();
        } else {
            var core = twitchPlayerCore(player);
            if (core) {
                if (core.isPaused()) core.play();
                else core.pause();
            }
        }
        if (onLiveChannel && wantsPlay) {
            rescueLivePlayerIfStuck(false);
        }
    }

    function dvrPlayerClick(event) {
        if (scriptIsOff() || event.button !== 0 || !event.target.closest) return;
        var player = dvrPlayerAt(event);
        if (!player) return;
        // Le calque de clic de Twitch : c'est lui, l'image.
        if (
            !event.target.closest('[data-a-target="player-overlay-click-handler"]') &&
            event.target.closest(PLAYER_NOT_SURFACE)
        ) return;
        var video = dvrPlayerVideo(player);
        var isMini = (video && isMiniPlayerVideo(video)) ||
            !!(player.closest && player.closest('.persistent-player--mini, .video-player__container--mini, [data-a-player-state="mini"]'));
        if (isMini || (!video && !getTestChannel() && !(typeof getCurrentVodRouteId === 'function' && getCurrentVodRouteId()))) return;
        // Ce clic-là ferme un menu : il ne met pas en pause.
        if (dashboardVisible || dvrPlayerMenuOpen(player)) {
            dvrPlayerInputLog('Clic sur le lecteur ignoré : un menu est ouvert');
            return;
        }
        dvrPlayerInputLog('Clic sur le lecteur pris en charge');
        // Seul ce script agit : une extension qui ferait de même
        // annulerait la pause.
        event.stopPropagation();
        if (dvrPlayerClickTimer) {
            clearTimeout(dvrPlayerClickTimer);
            dvrPlayerClickTimer = null;
            return;
        }
        dvrPlayerClickTimer = setTimeout(function () {
            dvrPlayerClickTimer = null;
            dvrPlayerSurfaceToggle(player);
        }, PLAYER_CLICK_DELAY_MS);
    }

    // Sur window à la capture : avant Twitch et ses gestionnaires, qui
    // pouvaient garder l'évènement pour eux.
    function watchPlayerWheel() {
        if (dvrWheelWatched) return;
        dvrWheelWatched = true;
        window.addEventListener('wheel', dvrWheelVolume, { capture: true, passive: false });
        window.addEventListener('click', dvrPlayerClick, true);

        // Permet d'interagir avec une extension Twitch uniquement si l'utilisateur clique sur le dock d'extension à droite du lecteur ;
        // le reste du temps, l'iframe cross-origin d'extension laisse passer la molette et le clic vers le lecteur vidéo.
        var extInteractiveTimer = null;
        document.addEventListener('pointerdown', function (e) {
            var t = e.target && e.target.nodeType === 3 ? e.target.parentElement : e.target;
            if (t && t.closest && t.closest('.extension-taskbar, .extensions-dock__layout, [data-a-target="extension-taskbar"]')) {
                document.body.classList.add('tp9-ext-interactive');
                if (extInteractiveTimer) clearTimeout(extInteractiveTimer);
                extInteractiveTimer = setTimeout(function () {
                    document.body.classList.remove('tp9-ext-interactive');
                }, 6000);
            } else if (document.body && document.body.classList.contains('tp9-ext-interactive')) {
                document.body.classList.remove('tp9-ext-interactive');
            }
        }, true);

        // Détecte une interaction directe de l'utilisateur sur le curseur ou le bouton muet natif
        // de Twitch afin d'autoriser ce changement volontaire tout en bloquant les réinitialisations
        // automatiques de Twitch à 100 %.
        var markNativeVolumeInteraction = function (event) {
            if (!event || !event.isTrusted) return;
            var t = event.target && event.target.nodeType === 3 ? event.target.parentElement : event.target;
            if (!t || !t.closest) return;
            var isMuteBtn = Boolean(t.closest('[data-a-target="player-mute-unmute-button"]'));
            if (
                isMuteBtn ||
                t.closest('[data-a-target="player-volume-slider"]') ||
                t.closest('.player-controls__volume-control')
            ) {
                dvrNativeUserVolumeUntil = Date.now() + 600;
                if (isMuteBtn) {
                    dvrLastNativeMuteClickAt = Date.now();
                } else if (event.type === 'pointerdown' || event.type === 'mousedown') {
                    dvrNativeSliderDragging = true;
                }
            }
        };
        document.addEventListener('pointerdown', markNativeVolumeInteraction, true);
        document.addEventListener('mousedown', markNativeVolumeInteraction, true);
        document.addEventListener('click', markNativeVolumeInteraction, true);
        ['pointerup', 'pointercancel', 'mouseup', 'blur'].forEach(function (evName) {
            window.addEventListener(evName, function () {
                if (dvrNativeSliderDragging) {
                    dvrNativeSliderDragging = false;
                    dvrNativeUserVolumeUntil = Date.now() + 350;
                }
            }, true);
        });
        document.addEventListener('click', function (event) {
            if (scriptIsOff() || !event || !event.isTrusted || dvrNativeBypass) return;
            var t = event.target && event.target.nodeType === 3 ? event.target.parentElement : event.target;
            if (!t || !t.closest) return;
            if (!dvrOverlay && t.closest('[data-a-target="player-play-pause-button"]') && getTestChannel()) {
                var v = getForegroundStreamVideo();
                var apOn = typeof spAutoplayVisible !== 'undefined' && spAutoplayVisible;
                if (!v || v.paused || v.ended || (!apOn && isLivePlayerBrokenOrStuck(v))) {
                    setUserExplicitLivePause(false);
                    if (apOn && typeof spAutoplayVideo !== 'undefined' && spAutoplayVideo) {
                        try {
                            var pBtnAp = spAutoplayVideo.play();
                            if (pBtnAp && pBtnAp.catch) pBtnAp.catch(function () {});
                        } catch (eBtnAp) {}
                    } else {
                        rescueLivePlayerIfStuck(false);
                    }
                } else {
                    setUserExplicitLivePause(true);
                }
            }
        }, true);
        document.addEventListener('keydown', function (event) {
            if (!event || !event.isTrusted) return;
            var key = event.key || '';
            if (!dvrOverlay && !scriptIsOff() && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
                var lk = key.toLowerCase();
                if ((lk === 'k' || lk === ' ') && getTestChannel()) {
                    var actEl = document.activeElement;
                    var inField = actEl && (
                        actEl.tagName === 'INPUT' ||
                        actEl.tagName === 'TEXTAREA' ||
                        actEl.tagName === 'SELECT' ||
                        actEl.tagName === 'BUTTON' ||
                        actEl.isContentEditable ||
                        (actEl.closest && actEl.closest('[role="textbox"], [contenteditable="true"]'))
                    );
                    if (!inField) {
                        var kv = getForegroundStreamVideo();
                        var kApOn = typeof spAutoplayVisible !== 'undefined' && spAutoplayVisible;
                        if (!kv || kv.paused || kv.ended || (!kApOn && isLivePlayerBrokenOrStuck(kv))) {
                            setUserExplicitLivePause(false);
                            if (kApOn && typeof spAutoplayVideo !== 'undefined' && spAutoplayVideo) {
                                try {
                                    var pKeyAp = spAutoplayVideo.play();
                                    if (pKeyAp && pKeyAp.catch) pKeyAp.catch(function () {});
                                } catch (eKeyAp) {}
                            } else {
                                rescueLivePlayerIfStuck(false);
                            }
                        } else {
                            setUserExplicitLivePause(true);
                        }
                    }
                }
            }
            if (key === 'm' || key === 'M' || key === 'ArrowUp' || key === 'ArrowDown') {
                var active = document.activeElement;
                var inInput = active && (
                    active.tagName === 'INPUT' ||
                    active.tagName === 'TEXTAREA' ||
                    active.isContentEditable
                ) && (!active.matches || !active.matches('[data-a-target="player-volume-slider"]'));
                if (!inInput) {
                    dvrNativeUserVolumeUntil = Date.now() + 500;
                    if (key === 'm' || key === 'M') {
                        dvrLastNativeMuteClickAt = Date.now();
                    }
                }
            }
        }, true);

        // Quand l'utilisateur bouge le curseur natif de Twitch à la souris,
        // on mémorise aussi ce volume pour le streamer en cours.
        var handleNativeSliderInput = function (event) {
            if (scriptIsOff() || dvrSuppressNativeVolumeTrack || !event.isTrusted) return;
            var target = event.target;
            if (!target || !target.matches || !target.matches('[data-a-target="player-volume-slider"]')) return;
            dvrNativeUserVolumeUntil = Date.now() + 600;
            var max = parseFloat(target.max) || 1;
            var val = parseFloat(target.value);
            if (!Number.isFinite(val)) return;
            var level = Math.max(0, Math.min(1, val / max));
            var ch = getEffectiveVolumeChannel();
            dvrWheelTargetPct = Math.round(level * 100);
            dvrWheelTargetTime = Date.now();
            dvrWheelTargetChannel = ch;
            saveChannelVolume(ch, level);
        };
        document.addEventListener('input', handleNativeSliderInput, true);
        document.addEventListener('change', handleNativeSliderInput, true);

        // Dès qu'une vidéo Twitch commence à charger ou redémarre (ouverture d'un stream,
        // changement de chaîne, ou relance Vaft/Proxy après une pub), on verrouille
        // immédiatement le volume mémorisé avant même le premier échantillon audio.
        ['loadstart', 'loadeddata', 'loadedmetadata', 'play', 'playing', 'emptied'].forEach(function (evType) {
            document.addEventListener(evType, function (event) {
                if (scriptIsOff()) return;
                var v = event.target;
                if (v instanceof HTMLVideoElement && !isMiniPlayerVideo(v) && !isOwnPlayerVideo(v)) {
                    if (evType === 'playing' && userExplicitLivePaused && (Date.now() - userExplicitPauseAt) > 450 && !isAdVideoElement(v)) {
                        setUserExplicitLivePause(false);
                    }
                    enforceSavedVolumeOnVideoSync(v);
                    if (evType === 'loadedmetadata' || evType === 'loadstart') {
                        scheduleVolumeRestore(getEffectiveVolumeChannel(), 1800);
                    }
                }
            }, true);
        });

        document.addEventListener('volumechange', function (event) {
            if (scriptIsOff() || dvrSuppressNativeVolumeTrack || dvrAllowDirectVolumeWrite) return;
            var v = event.target;
            if (!(v instanceof HTMLVideoElement) || isMiniPlayerVideo(v) || isOwnPlayerVideo(v)) return;
            if (isDvrBackgroundLiveVideo(v)) {
                if (nativeMediaMutedDesc && nativeMediaMutedDesc.set) {
                    try { nativeMediaMutedDesc.set.call(v, true); } catch (e) {}
                }
                return;
            }
            if (isNativeVolumeUserActive()) return;
            var saved = getSavedChannelVolume(getEffectiveVolumeChannel());
            if (saved === null) return;
            var expectedBase = Math.max(0, Math.min(1, saved));
            var shouldMute = dvrUserExplicitMuted || (expectedBase === 0);
            if (Math.abs(v.volume - expectedBase) > 0.015 || v.muted !== shouldMute) {
                applyVolumeLevelToPlayer(saved, false);
            }
        }, true);
    }

    watchPlayerWheel();

    // ------------------------------------------------------------
    // Menus flottants (réglages du retour arrière, vitesse)
    // ------------------------------------------------------------
    //
    // Ils ne vivent PLUS dans la barre de Twitch : React la
    // reconstruit à chaque changement d'état et emportait le menu
    // avec elle, au beau milieu d'un clic. Ils sont posés sur la
    // page, en position fixe au-dessus de leur bouton.
    //
    // Les clics qu'ils reçoivent s'arrêtent sur eux : sans ça, ils
    // remontaient jusqu'au lecteur de Twitch, qui les prenait pour
    // un clic sur l'image.
    var dvrSettingsFloat = null;
    var dvrSpeedFloat = null;

    function dvrMakeFloatingMenu(kind) {
        var menu = document.createElement('div');
        menu.className = 'tp9dvr-menu tp9dvr-floating ' + kind;
        [
            'click', 'dblclick', 'mousedown', 'mouseup',
            'pointerdown', 'pointerup', 'wheel', 'keydown'
        ].forEach(function (type) {
            menu.addEventListener(type, function (event) {
                event.stopPropagation();
            });
        });
        (document.fullscreenElement || document.body).appendChild(menu);
        return menu;
    }

    document.addEventListener('fullscreenchange', function () {
        if (dvrOverlay) {
            dvrCloseMenu();
        }
    });

    // ------------------------------------------------------------
    // Vitesse de lecture (VOD et mémoire seulement)
    // ------------------------------------------------------------
    var DVR_RATES = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
    var dvrPlaybackRate = 1;

    function dvrRateLabel(rate) {
        return (uiLang() === 'en' ? String(rate) : String(rate).replace('.', ',')) + '×';
    }

    function dvrCloseSpeedMenu() {
        if (dvrSpeedFloat) {
            dvrSpeedFloat.classList.remove('tp9dvr-menu-on');
        }
        dvrMenuOpen = dvrMenusOpen();
    }

    function dvrSetPlaybackRate(rate) {
        dvrPlaybackRate = rate;
        if (dvrVideo && !dvrIsLive()) {
            dvrVideo.defaultPlaybackRate = rate;
            dvrVideo.playbackRate = rate;
        }
        dvrShowHint(
            '<span>' + tt('Vitesse ', 'Speed ') +
            (rate === 1 ? tt('normale', 'normal') : dvrRateLabel(rate)) +
            '</span>'
        );
        dvrSyncReplayControls();
    }

    function dvrToggleSpeedMenu() {
        var menu = dvrSpeedFloat;
        if (!menu) {
            return;
        }
        var open = menu.classList.contains('tp9dvr-menu-on');
        dvrCloseMenu();
        if (open || dvrIsLive()) {
            return;
        }
        menu.innerHTML =
            '<div class="tp9dvr-set-head">' + tt('Vitesse', 'Speed') + '</div>' +
            DVR_RATES.map(function (rate) {
                return '<button type="button" data-rate="' + rate + '"' +
                    (rate === dvrPlaybackRate ? ' class="tp9dvr-menu-active"' : '') +
                    '>' + (rate === 1 ? tt('Normale', 'Normal') : dvrRateLabel(rate)) + '</button>';
            }).join('');
        Array.prototype.forEach.call(
            menu.querySelectorAll('button[data-rate]'),
            function (button) {
                button.addEventListener('click', function () {
                    dvrSetPlaybackRate(parseFloat(button.dataset.rate));
                    dvrCloseSpeedMenu();
                });
            }
        );
        menu.classList.add('tp9dvr-menu-on');
        dvrMenuOpen = true;
        dvrPlaceMenu(menu, dvrQuery('.tp9dvr-speed'));
    }

    // Vrai quand la lecture touche le dernier morceau que le VOD
    // propose pour l'instant : un stream en cours a un VOD qui
    // grossit, et au-delà il n'y a plus qu'à attendre. Un VOD
    // terminé (stream fini) a une vraie fin : on n'y touche pas.
    function dvrAtVodEdge() {
        if (!dvrHls || !dvrVideo) {
            return false;
        }
        try {
            var levels = dvrHls.levels || [];
            var index = dvrHls.currentLevel >= 0
                ? dvrHls.currentLevel
                : dvrHls.loadLevel;
            var level = levels[index] || levels[0];
            var details = level && level.details;
            if (!details || !details.live || !details.fragments || !details.fragments.length) {
                return false;
            }
            var last = details.fragments[details.fragments.length - 1];
            var edge = last.start + last.duration;
            var margin = Math.max(3, (details.targetduration || 2) * 1.5);
            return (edge - dvrVideo.currentTime) < margin;
        } catch (e) {
            return false;
        }
    }

    // ------------------------------------------------------------
    // Pause sans VOD ni mémoire : celle de Twitch
    // ------------------------------------------------------------
    //
    // Rien à rattraper : on appuie sur SON bouton, qui fige l'image
    // et repart au direct à la reprise. Le drapeau laisse passer ce
    // clic-là jusqu'à Twitch au lieu de l'intercepter.
    var dvrNativeBypass = false;

    function dvrTwitchNativePlayPause() {
        var controls = dvrNativeControls();
        var button = controls &&
            controls.querySelector('[data-a-target="player-play-pause-button"]');
        if (!button) {
            // Twitch a retiré ses commandes : on pilote sa vidéo.
            if (dvrLiveVideo) {
                try {
                    if (dvrLiveVideo.paused) {
                        var resumed = dvrLiveVideo.play();
                        if (resumed && resumed.catch) resumed.catch(function () {});
                    } else {
                        dvrLiveVideo.pause();
                    }
                } catch (e) {}
            }
            return;
        }
        dvrNativeBypass = true;
        try {
            button.click();
        } finally {
            dvrNativeBypass = false;
        }
    }

    // ------------------------------------------------------------
    // État des commandes : grisées s'il n'y a rien à rejouer
    // ------------------------------------------------------------
    //
    // ⟲30 / ⟳30 ne répondent que si le VOD ou la mémoire ont
    // quelque chose. La vitesse n'existe que dans le passé et
    // revient à la normale au retour au direct.
    function dvrSyncReplayControls() {
        if (!dvrOverlay) {
            return;
        }
        var live = dvrIsLive();
        var atExpVodEdge = !live &&
            !dvrStreamEnded() &&
            typeof expVodLockLiveReturn === 'function' &&
            expVodLockLiveReturn() &&
            !(typeof expVodIsRewoundFromVodEdge === 'function' && expVodIsRewoundFromVodEdge());
        var playable = !!(dvrSourceWindow('buffer') || dvrSourceWindow('vod'));
        var back = dvrQuery('.tp9dvr-back');
        var fwd = dvrQuery('.tp9dvr-fwd');
        var speed = dvrQuery('.tp9dvr-speed');
        if (back && back.disabled !== !playable) {
            back.disabled = !playable;
        }
        var fwdOff = !playable || live || atExpVodEdge;
        if (fwd && fwd.disabled !== fwdOff) {
            fwd.disabled = fwdOff;
        }
        if (live && dvrPlaybackRate !== 1) {
            dvrPlaybackRate = 1;
            dvrCloseSpeedMenu();
        }
        if (speed) {
            var display = (live || (atExpVodEdge && dvrPlaybackRate === 1)) ? 'none' : '';
            if (speed.style.display !== display) {
                speed.style.display = display;
            }
            var label = dvrRateLabel(dvrPlaybackRate);
            if (speed.textContent !== label) {
                speed.textContent = label;
            }
        }
        // Un changement de source remet la vitesse à 1 : on la
        // réimpose à chaque passage.
        if (!live && dvrVideo && dvrVideo.playbackRate !== dvrPlaybackRate) {
            dvrVideo.defaultPlaybackRate = dvrPlaybackRate;
            dvrVideo.playbackRate = dvrPlaybackRate;
        }
        document.body.classList.toggle('tp9dvr-menu-open', dvrMenusOpen());
    }

    // ------------------------------------------------------------
    // Mode cinéma de Twitch : la ligne du bouton Suivre passe sur
    // l'image, nos boutons n'ont rien à y faire.
    // ------------------------------------------------------------
    function followButtonOverVideo(followButton, video) {
        var follow = followButton.getBoundingClientRect();
        if (!follow.width || !follow.height) {
            return true;
        }
        var frame = video.getBoundingClientRect();
        return (
            follow.left >= frame.left &&
            follow.right <= frame.right &&
            follow.top >= frame.top &&
            follow.bottom <= frame.bottom
        );
    }

    // ------------------------------------------------------------
    // Proxys perso : ordre de priorité
    // ------------------------------------------------------------
    function moveCustomProxy(id, direction) {
        var customs = pageConfig.proxies.filter(function (p) {
            return p.custom;
        });
        var index = customs.findIndex(function (p) {
            return p.id === id;
        });
        var target = index + direction;
        if (index < 0 || target < 0 || target >= customs.length) {
            return;
        }
        var moved = customs.splice(index, 1)[0];
        customs.splice(target, 0, moved);
        pageConfig.proxies = customs.concat(
            pageConfig.proxies.filter(function (p) {
                return !p.custom;
            })
        );
        saveConfig(pageConfig);
        broadcastConfig();
        renderDashboard();
    }

    // ------------------------------------------------------------
    // Dashboard et statistiques : on / off
    // ------------------------------------------------------------
    function setStatsEnabled(on, wipe) {
        if (!on) {
            if (wipe) {
                var previousEpoch = pageStats.epoch || 0;
                pageStats = defaultStats();
                pageStats.epoch = previousEpoch + 1;
                saveStatsNow({ authoritative: true, force: true });
            } else {
                // Ce qui attendait d'être écrit l'est une dernière fois.
                saveStatsNow({ force: true });
            }
            logEvent(
                'warn',
                'Dashboard et statistiques désactivés' +
                (wipe ? ', données supprimées' : ', données gardées')
            );
        }
        pageConfig.statsEnabled = on;
        if (on) {
            // Ce qui s'est passé pendant la coupure n'est pas repris :
            // on repart de ce qui est sur le disque.
            pageStats = loadStats();
            try {
                statsBaseline = localStorage.getItem(STATS_KEY) || JSON.stringify(pageStats);
            } catch (e) {
                statsBaseline = null;
            }
            logEvent('success', 'Dashboard et statistiques réactivés');
        }
        saveConfig(pageConfig);
        renderDashboard();
        updateBackupUI();
    }

    // ------------------------------------------------------------
    // Interface Twitch : masquer des zones
    // ------------------------------------------------------------
    //
    // Twitch ne donne pas de nom stable à ces zones : on les repère
    // à leur texte (« sans publicité », « Offre soumise à
    // conditions »…) ou à leur repère data-a-target, on leur pose un
    // attribut data-tp9-hide, et c'est une règle CSS qui les masque
    // tant que l'option est cochée. Décocher les rend tout de suite.
    //
    // Le repérage tourne juste avant l'affichage (requestAnimationFrame
    // après chaque changement de la page) : une zone qui arrive est
    // étiquetée avant d'avoir été dessinée, donc aucun clignotement.
    var twitchUIScanPending = false;

    var TWITCH_SUB_TARGETS =
        '[data-a-target="subscribe-button"],' +
        '[data-a-target="gift-button"],' +
        '[data-a-target="bits-button"]';

    var TWITCH_HEADER_TARGETS =
        'h1, video, [data-a-target="follow-button"], [data-a-target="unfollow-button"]';

    var bttvChatLeftWasActive = false;
    var bttvChatToggleHooked = false;

    function syncChatOnLeftLayout() {
        if (!document.body) return;
        if (!bttvChatToggleHooked) {
            bttvChatToggleHooked = true;
            document.addEventListener('click', function (e) {
                var t = e.target && e.target.nodeType === 3 ? e.target.parentElement : e.target;
                if (t && t.closest && t.closest('.right-column__toggle-visibility, [data-a-target="right-column-chat-bar-collapse-button"]')) {
                    [16, 60, 140, 280, 480].forEach(function (ms) {
                        setTimeout(syncChatOnLeftLayout, ms);
                    });
                }
            }, true);
        }
        var pp = document.querySelector('.persistent-player');
        if (!pageConfig.chatOnLeft || scriptIsOff()) {
            var hadActive = bttvChatLeftWasActive || document.body.classList.contains('tp9-chat-left-active');
            bttvChatLeftWasActive = false;
            document.body.classList.remove('tp9-chat-left-active');
            document.body.style.removeProperty('--tp9-chat-left-offset');
            if (hadActive) {
                if (pp && !pp.classList.contains('persistent-player--mini')) {
                    pp.style.left = '0px';
                }
                setTimeout(function () {
                    try { window.dispatchEvent(new Event('resize')); } catch (e) {}
                }, 20);
            }
            return;
        }
        var chatCol = document.querySelector('.channel-root__right-column');
        var rightWrap = document.querySelector('.right-column') || (chatCol ? chatCol.parentElement : null);
        if (rightWrap && !rightWrap.classList.contains('tp9-right-col-target')) {
            rightWrap.classList.add('tp9-right-col-target');
        }
        var chatWidth = 0;
        if (chatCol) {
            var isCollapsed =
                (rightWrap && rightWrap.classList.contains('right-column--collapsed')) ||
                !chatCol.classList.contains('channel-root__right-column--expanded');
            if (!isCollapsed) {
                var rect = chatCol.getBoundingClientRect();
                chatWidth = rect.width > 120 ? Math.round(rect.width) : 340;
            }
        }
        var isMini = false;
        if (pp) {
            if (pp.classList.contains('persistent-player--mini')) {
                isMini = true;
            } else {
                var ppRect = pp.getBoundingClientRect();
                if (ppRect.width > 0 && ppRect.width < 420) {
                    isMini = true;
                }
            }
        }
        var active = !!(getTestChannel() && chatWidth > 80 && !isMini);
        var changed = (active !== bttvChatLeftWasActive);
        bttvChatLeftWasActive = active;
        document.body.classList.toggle('tp9-chat-left-active', active);
        if (active) {
            document.body.style.setProperty('--tp9-chat-left-offset', chatWidth + 'px');
        } else {
            document.body.style.removeProperty('--tp9-chat-left-offset');
            if (changed && pp && !isMini) {
                pp.style.left = '0px';
            }
        }
        if (changed) {
            setTimeout(function () {
                try { window.dispatchEvent(new Event('resize')); } catch (e) {}
            }, 20);
        }
    }

    function applyTwitchUIClasses() {
        if (!document.body) {
            return;
        }
        if (document.documentElement) {
            document.documentElement.setAttribute('data-tp9-off', scriptIsOff() ? '1' : '0');
        }
        if (scriptIsOff()) {
            [
                'tp9-hide-turbo', 'tp9-hide-subs', 'tp9-hide-promo', 'tp9-hide-chat-carousel', 'tp9-wheel-lock-on',
                'tp9-bttv-split-chat', 'tp9-bttv-chat-left', 'tp9-bttv-reverse-chat',
                'tp9-bttv-big-emotes', 'tp9-bttv-hide-badges', 'tp9-bttv-hide-notices',
                'tp9-bttv-hide-offline', 'tp9-hide-for-you', 'tp9-hide-luna', 'tp9-bttv-hide-recom', 'tp9-hide-categories', 'tp9-bttv-close-banners',
                'tp9-bttv-role-hl', 'tp9-bttv-chat-ts', 'tp9-bttv-bot-badges',
                'tp9-bttv-hide-bots', 'tp9-bttv-hl-kw', 'tp9-bttv-hl-mentions',
                'tp9-bttv-reply-nav', 'tp9-bttv-uncensor', 'tp9-vod-sub-bypass'
            ].forEach(function (cls) {
                document.body.classList.remove(cls);
            });
            if (typeof syncUncensoredChatDomState === 'function') {
                syncUncensoredChatDomState();
            }
            if (typeof syncAllReplyHeaderNativeTitles === 'function') {
                syncAllReplyHeaderNativeTitles();
            }
            if (typeof restoreAllReadableUsernameColors === 'function') {
                restoreAllReadableUsernameColors();
            }
            if (typeof clearReplyThreadHover === 'function') {
                clearReplyThreadHover(true);
            }
            syncChatOnLeftLayout();
            if (typeof releaseChatHoverPause === 'function') {
                releaseChatHoverPause(true);
            }
            if (typeof cleanupChatInputSlowModeLayout === 'function') {
                cleanupChatInputSlowModeLayout();
            }
            if (typeof restoreAllBigEmoteSources === 'function') {
                restoreAllBigEmoteSources();
            }
            if (typeof sweepChatPromoCarousel === 'function') {
                sweepChatPromoCarousel();
            }
            if (typeof sweepChatTopBanners === 'function') {
                sweepChatTopBanners();
            }
            if (typeof ensureChatBannerObserver === 'function') {
                ensureChatBannerObserver();
            }
            if (typeof sweepSidebarForYouSection === 'function') {
                sweepSidebarForYouSection();
            }
            if (typeof sweepSidebarLunaSection === 'function') {
                sweepSidebarLunaSection();
            }
            if (typeof syncBlockedCategoriesState === 'function') {
                syncBlockedCategoriesState();
            }
            if (typeof sweepSidebarRedundantShowMoreButtons === 'function') {
                sweepSidebarRedundantShowMoreButtons();
            }
            return;
        }
        document.body.classList.toggle('tp9-hide-turbo', !!pageConfig.hideTwitchTurbo);
        document.body.classList.toggle('tp9-hide-subs', !!pageConfig.hideTwitchSubButtons);
        document.body.classList.toggle('tp9-hide-promo', !!pageConfig.hideTwitchPromo);
        document.body.classList.toggle('tp9-hide-chat-carousel', !!pageConfig.hideChatCarousel);
        document.body.classList.toggle('tp9-wheel-lock-on', pageConfig.wheelVolumeLock !== false);
        document.body.classList.toggle('tp9-bttv-split-chat', pageConfig.splitChat !== false);
        document.body.classList.toggle('tp9-bttv-chat-left', !!pageConfig.chatOnLeft);
        document.body.classList.toggle('tp9-bttv-reverse-chat', !!pageConfig.reverseChat);
        document.body.classList.toggle('tp9-bttv-big-emotes', !!pageConfig.bigEmotes);
        document.body.classList.toggle('tp9-bttv-hide-badges', !!pageConfig.hideBadges);
        document.body.classList.toggle('tp9-bttv-hide-notices', !!pageConfig.hideChatNotices);
        document.body.classList.toggle('tp9-bttv-hide-offline', !!pageConfig.hideOfflineChannels);
        document.body.classList.toggle('tp9-hide-for-you', !!pageConfig.hideForYou);
        document.body.classList.toggle('tp9-hide-luna', !!pageConfig.hideLuna);
        document.body.classList.toggle('tp9-bttv-hide-recom', !!pageConfig.hideRecom);
        document.body.classList.toggle(
            'tp9-hide-categories',
            pageConfig.hideCategories !== false && Array.isArray(pageConfig.blockedCategories) && pageConfig.blockedCategories.length > 0
        );
        document.body.classList.toggle('tp9-bttv-close-banners', !!pageConfig.closeBanners);
        document.body.classList.toggle('tp9-bttv-role-hl', pageConfig.roleHighlights !== false);
        document.body.classList.toggle('tp9-bttv-chat-ts', !!pageConfig.chatTimestamps);
        document.body.classList.toggle('tp9-bttv-bot-badges', pageConfig.botBadges !== false);
        document.body.classList.toggle('tp9-bttv-hide-bots', !!pageConfig.hideBots);
        document.body.classList.toggle('tp9-bttv-hl-kw', pageConfig.highlightKeywords !== false);
        document.body.classList.toggle('tp9-bttv-hl-mentions', pageConfig.highlightMentions !== false);
        document.body.classList.toggle('tp9-bttv-reply-nav', pageConfig.replyThreadNav !== false);
        document.body.classList.toggle('tp9-vod-sub-bypass', pageConfig.vodSubOnlyBypass !== false);
        document.body.classList.toggle('tp9-bttv-uncensor', pageConfig.uncensorChat !== false);
        if (typeof syncUncensoredChatDomState === 'function') {
            syncUncensoredChatDomState();
        }
        if (typeof syncAllReplyHeaderNativeTitles === 'function') {
            syncAllReplyHeaderNativeTitles();
        }
        if (pageConfig.replyThreadNav === false && typeof clearReplyThreadHover === 'function') {
            clearReplyThreadHover(true);
        }
        if (typeof reapplySplitChatOnExisting === 'function') {
            reapplySplitChatOnExisting();
        }
        document.body.style.setProperty('--tp9-split-color', pageConfig.splitChatColor || '#9147ff');
        document.body.style.setProperty('--tp9-hl-color', pageConfig.highlightColor || '#9147ff');
        syncChatOnLeftLayout();
        if (pageConfig.hoverPause === false && typeof releaseChatHoverPause === 'function') {
            releaseChatHoverPause(true);
        }
        if (typeof sweepChatPromoCarousel === 'function') {
            sweepChatPromoCarousel();
        }
        if (typeof sweepChatTopBanners === 'function') {
            sweepChatTopBanners();
        }
        if (typeof ensureChatBannerObserver === 'function') {
            ensureChatBannerObserver();
        }
        if (typeof sweepOfflineSidebarChannels === 'function') {
            sweepOfflineSidebarChannels();
        }
        if (typeof sweepSidebarForYouSection === 'function') {
            sweepSidebarForYouSection();
        }
        if (typeof sweepSidebarLunaSection === 'function') {
            sweepSidebarLunaSection();
        }
        if (typeof syncBlockedCategoriesState === 'function') {
            syncBlockedCategoriesState();
        }
        if (typeof sweepSidebarRedundantShowMoreButtons === 'function') {
            sweepSidebarRedundantShowMoreButtons();
        }
        if (pageConfig.autoExpandHomeLive && typeof expandHomeRecommendedLiveShelf === 'function') {
            expandHomeRecommendedLiveShelf(false);
        }
    }

    // Liste des messages du tchat : elle change plusieurs fois par
    // seconde et ne contient rien de ce que le script masque ou place.
    var TWITCH_CHAT_MESSAGES =
        '.chat-scrollable-area__message-container, [data-a-target="chat-scroller"]';

    function mutationsOnlyInChat(records) {
        if (!records || !records.length) {
            return false;
        }
        for (var i = 0; i < records.length; i++) {
            var target = records[i].target;
            var el = target && target.nodeType === 1 ? target : target && target.parentElement;
            if (!el || !el.closest(TWITCH_CHAT_MESSAGES)) {
                return false;
            }
        }
        return true;
    }

    // Au plus deux passages par seconde : chaque passage relit tous
    // les boutons de la page et leur taille. Le premier part tout de
    // suite, un bouton qui apparaît reste donc masqué sans délai.
    var TWITCH_UI_SCAN_GAP_MS = 500;
    var twitchUIScanLast = 0;

    function scheduleTwitchUIScan(records) {
        if (scriptIsOff() || twitchUIScanPending || (typeof document !== 'undefined' && document.hidden)) {
            return;
        }
        if (mutationsOnlyInChat(records)) {
            return;
        }
        var hasBlockedCats = Boolean(
            pageConfig.hideCategories !== false &&
            Array.isArray(pageConfig.blockedCategories) &&
            pageConfig.blockedCategories.length > 0
        );
        var onHomeForExpand = Boolean(
            pageConfig.autoExpandHomeLive &&
            typeof location !== 'undefined' &&
            ((location.pathname || '/') === '/' || location.pathname === '')
        );
        if (
            !pageConfig.hideTwitchTurbo &&
            !pageConfig.hideTwitchSubButtons &&
            !pageConfig.hideTwitchPromo &&
            !pageConfig.hideChatCarousel &&
            !pageConfig.closeBanners &&
            !pageConfig.hideOfflineChannels &&
            !pageConfig.hideForYou &&
            !pageConfig.hideLuna &&
            !onHomeForExpand &&
            !hasBlockedCats
        ) {
            return;
        }
        twitchUIScanPending = true;
        var wait = Math.max(0, TWITCH_UI_SCAN_GAP_MS - (Date.now() - twitchUIScanLast));
        setTimeout(function () {
            requestAnimationFrame(function () {
                twitchUIScanPending = false;
                twitchUIScanLast = Date.now();
                try {
                    scanTwitchUI();
                    if (typeof sweepChatPromoCarousel === 'function') {
                        sweepChatPromoCarousel();
                    }
                    if (typeof sweepChatTopBanners === 'function') {
                        sweepChatTopBanners();
                    }
                    if (typeof sweepOfflineSidebarChannels === 'function') {
                        sweepOfflineSidebarChannels();
                    }
                    if (typeof sweepSidebarForYouSection === 'function') {
                        sweepSidebarForYouSection();
                    }
                    if (typeof sweepSidebarLunaSection === 'function') {
                        sweepSidebarLunaSection();
                    }
                    if (onHomeForExpand && typeof expandHomeRecommendedLiveShelf === 'function') {
                        expandHomeRecommendedLiveShelf(false);
                    }
                    if (hasBlockedCats && typeof sweepBlockedCategories === 'function') {
                        sweepBlockedCategories();
                    }
                    if (typeof sweepSidebarRedundantShowMoreButtons === 'function') {
                        sweepSidebarRedundantShowMoreButtons();
                    }
                } catch (e) {}
            });
        }, wait);
    }

    function startTwitchUIHider() {
        // L'observation DOM globale est unifiée dans le MutationObserver unique
        // d'initUI() (document.body) pour éviter deux observateurs subtree concurrents.
        scheduleTwitchUIScan();
    }

    // Remonte tant que le parent n'a que cet enfant : on masque la
    // boîte entière, pas seulement le bouton, pour ne pas laisser de
    // marge vide à sa place.
    function twitchHideRoot(node, stop) {
        var el = node;
        while (
            el.parentElement &&
            el.parentElement !== stop &&
            el.parentElement !== document.body &&
            el.parentElement.children.length === 1
        ) {
            el = el.parentElement;
        }
        return el;
    }

    // Tout ce qu'il ne faut JAMAIS masquer : le bouton Suivre (cœur),
    // la cloche des notifications, le nom de la chaîne, le lecteur.
    var TWITCH_FOLLOW_ANY =
        '[data-a-target="follow-button"],' +
        '[data-a-target="unfollow-button"],' +
        '[data-a-target="channel-follow-button"],' +
        'button[data-a-target*="follow"]';

    var twitchFollowAnchor = null;

    // Pour le bandeau : le même garde-fou sans les titres h2, que le
    // bandeau peut porter lui-même.
    var TWITCH_PROTECTED_PROMO =
        TWITCH_FOLLOW_ANY + ',' +
        'h1, video,' +
        '[data-a-target*="notification"],' +
        'button[aria-label*="otification" i],' +
        'button[aria-label*="uivre" i],' +
        'button[aria-label*="ollow" i]';

    // Là où des boutons « S'abonner » / « Bits » existent aussi mais
    // ne sont pas ceux qu'on veut cacher.
    var TWITCH_SUB_EXCLUDED =
        'nav, aside, .video-player, .chat-shell, .chat-room, .stream-chat,' +
        '.channel-root__right-column, [data-a-target="right-column-chat-bar"],' +
        '[data-test-selector="chat-room-component-layout"], [data-a-target="side-nav-bar"]';

    // Le bouton Suivre visible s'il y en a un (c'est aussi celui où se
    // cale le bouton du menu proxy), sinon le dernier trouvé.
    function twitchFollowButton() {
        var found = findFollowButton();
        if (found) {
            twitchFollowAnchor = found;
            return found;
        }
        if (twitchFollowAnchor && twitchFollowAnchor.isConnected) {
            return twitchFollowAnchor;
        }
        return d_query(TWITCH_FOLLOW_ANY);
    }

    var TWITCH_PROTECTED =
        TWITCH_FOLLOW_ANY + ',' +
        'h1, h2, video,' +
        '[data-a-target*="notification"],' +
        'button[aria-label*="otification" i],' +
        'button[aria-label*="uivre" i],' +
        'button[aria-label*="ollow" i]';

    function d_query(selector) {
        try {
            return document.querySelector(selector);
        } catch (e) {
            return null;
        }
    }

    function twitchIsSubButton(el) {
        if (el.matches(TWITCH_PROTECTED)) {
            return false;
        }
        var text = (el.textContent || '').trim();
        var label = el.getAttribute('aria-label') || '';
        return (
            el.matches(TWITCH_SUB_TARGETS) ||
            /^(s['’]abonner|subscribe|offrir un sub|gift a sub|bits\b)/i.test(text) ||
            /^(s['’]abonner|subscribe|offrir|gift|bits\b)/i.test(label)
        );
    }

    // Une zone ne se masque que si elle ne contient rien de protégé
    // et qu'elle a la taille d'un bouton (pas d'un bloc de page).
    function twitchSafeToHide(el, maxHeight, protectedSelector) {
        protectedSelector = protectedSelector || TWITCH_PROTECTED;
        if (!el || el === document.body || el === document.documentElement) {
            return false;
        }
        if (el.matches(protectedSelector) || el.querySelector(protectedSelector)) {
            return false;
        }
        if (twitchFollowAnchor && el.contains(twitchFollowAnchor)) {
            return false;
        }
        var box = el.getBoundingClientRect();
        return !(box.height > maxHeight);
    }

    // Un emplacement vide posé par Twitch à côté du bandeau : la
    // section « Concernant » s'y charge seulement quand il devient
    // visible. Masqué avec le bandeau, il ne se remplit jamais → le
    // grand fond noir sous le lecteur. On ne remonte donc jamais dans
    // un bloc qui contient un tel emplacement.
    // Les calques de décor (position absolue) ne comptent pas.
    function twitchHasEmptySlot(parent, from) {
        return Array.prototype.some.call(parent.children, function (child) {
            if (child === from || (child.textContent || '').trim()) {
                return false;
            }
            if (child.matches('img, svg, picture, video, canvas, iframe') ||
                child.querySelector('img, svg, picture, video, canvas, iframe')) {
                return false;
            }
            var style = getComputedStyle(child);
            return (
                style.display !== 'none' &&
                style.display !== 'inline' &&
                style.position !== 'absolute' &&
                style.position !== 'fixed'
            );
        });
    }

    function tagTwitchHidden(el, kind) {
        if (el && el.getAttribute('data-tp9-hide') !== kind) {
            el.setAttribute('data-tp9-hide', kind);
            el.setAttribute('data-tp9-count', String(el.querySelectorAll('button').length));
        }
    }

    function untagTwitchHidden(el) {
        el.removeAttribute('data-tp9-hide');
        el.removeAttribute('data-tp9-count');
        el.removeAttribute('data-tp9-len');
    }

    var TWITCH_GOALS_HEADING_RE =
        /^(?:objectifs?\s+de\s+\S[^\r\n]{0,50}|creator\s+goals?|streamer\s+goals?|\S[^\r\n]{0,40}['\u2019]s\s+goals?)$/i;

    var TWITCH_GOALS_STOP_GUARD =
        '.about-section, [data-a-target*="about" i], [data-test-selector*="about" i], ' +
        '.default-panel, [data-test-selector*="panel" i], [data-a-target="stream-title"], ' +
        '[data-a-target="stream-game-link"]';

    // Twitch charge la page par morceaux : une zone masquée peut
    // recevoir APRÈS coup le cœur, la cloche ou une section entière
    // (c'était le cas des boutons qui disparaissaient « parfois »).
    // À chaque passage, toute zone masquée qui contient désormais
    // quelque chose de protégé, ou plus de boutons qu'au moment où on
    // l'a masquée, est rendue — puis la recherche vise plus juste.
    function recheckTwitchHidden() {
        Array.prototype.forEach.call(
            document.querySelectorAll('[data-tp9-hide]'),
            function (el) {
                var kind = el.getAttribute('data-tp9-hide');
                var guard = (kind === 'promo' || kind === 'subs-goal') ? TWITCH_PROTECTED_PROMO : TWITCH_PROTECTED;
                var count = parseInt(el.getAttribute('data-tp9-count'), 10);
                var maxLen = parseInt(el.getAttribute('data-tp9-len'), 10);
                if (
                    el.querySelector(guard) ||
                    (kind === 'subs-goal' && el.querySelector(TWITCH_GOALS_STOP_GUARD)) ||
                    (twitchFollowAnchor && el.contains(twitchFollowAnchor)) ||
                    (!isNaN(count) && el.querySelectorAll('button').length > count) ||
                    (!isNaN(maxLen) && (el.textContent || '').length > maxLen + 160)
                ) {
                    untagTwitchHidden(el);
                }
            }
        );
    }

    function tagTwitchGoalRoot(node) {
        if (!node || !twitchSafeToHide(node, 380, TWITCH_PROTECTED_PROMO)) {
            return false;
        }
        if (node.matches(TWITCH_GOALS_STOP_GUARD) || node.querySelector(TWITCH_GOALS_STOP_GUARD)) {
            return false;
        }
        Array.prototype.forEach.call(node.querySelectorAll('[data-tp9-hide="subs"]'), untagTwitchHidden);
        tagTwitchHidden(node, 'subs-goal');
        node.setAttribute('data-tp9-len', String((node.textContent || '').length));
        return true;
    }

    function scanTwitchCreatorGoals(scope) {
        if (!scope) {
            return;
        }
        var chanLower = (getTestChannel() || '').toLowerCase();
        var h1El = d_query('h1');
        var h1Name = h1El ? (h1El.textContent || '').trim().toLowerCase() : '';

        var promoteGoalContainer = function (startEl) {
            var hdrWrap = twitchHideRoot(startEl, scope);
            if (!twitchSafeToHide(hdrWrap, 380, TWITCH_PROTECTED_PROMO)) {
                hdrWrap = startEl;
            }
            var node = hdrWrap;
            while (
                node.parentElement &&
                node.parentElement !== scope &&
                node.parentElement !== document.body &&
                (node.parentElement.textContent || '').length < 650 &&
                !node.parentElement.querySelector(TWITCH_GOALS_STOP_GUARD) &&
                !twitchHasEmptySlot(node.parentElement, node) &&
                twitchSafeToHide(node.parentElement, 380, TWITCH_PROTECTED_PROMO)
            ) {
                node = node.parentElement;
            }
            if (node !== hdrWrap) {
                tagTwitchGoalRoot(node);
            } else {
                var nextSib = hdrWrap.nextElementSibling;
                if (
                    nextSib &&
                    !nextSib.matches(TWITCH_GOALS_STOP_GUARD) &&
                    !nextSib.querySelector(TWITCH_GOALS_STOP_GUARD) &&
                    (nextSib.textContent || '').length < 550 &&
                    twitchSafeToHide(nextSib, 340, TWITCH_PROTECTED_PROMO) &&
                    twitchSafeToHide(hdrWrap, 90, TWITCH_PROTECTED_PROMO)
                ) {
                    tagTwitchGoalRoot(hdrWrap);
                    tagTwitchGoalRoot(nextSib);
                } else if (
                    hdrWrap.querySelector('[role="progressbar"], progress, svg, img') &&
                    twitchSafeToHide(hdrWrap, 340, TWITCH_PROTECTED_PROMO)
                ) {
                    tagTwitchGoalRoot(hdrWrap);
                }
            }
        };

        Array.prototype.forEach.call(
            scope.querySelectorAll(
                '[data-a-target*="creator-goal" i], [data-test-selector*="creator-goal" i], ' +
                '[data-a-target*="community-goal" i], [data-test-selector*="community-goal" i], ' +
                '[class*="creator-goal" i]'
            ),
            function (el) {
                if (el.closest('[data-tp9-hide="subs-goal"]') || el.closest(TWITCH_SUB_EXCLUDED) || el.closest(TWITCH_GOALS_STOP_GUARD)) {
                    return;
                }
                promoteGoalContainer(el);
            }
        );

        Array.prototype.forEach.call(
            scope.querySelectorAll('h2, h3, h4, p, span, div'),
            function (el) {
                if (el.closest('[data-tp9-hide="subs-goal"]') || el.closest(TWITCH_SUB_EXCLUDED) || el.closest(TWITCH_GOALS_STOP_GUARD)) {
                    return;
                }
                if (el.children && el.children.length > 2) {
                    return;
                }
                var txt = (el.textContent || '').replace(/\s+/g, ' ').trim();
                if (!txt || txt.length > 80 || !TWITCH_GOALS_HEADING_RE.test(txt)) {
                    return;
                }
                for (var c = 0; c < el.children.length; c++) {
                    var cTxt = (el.children[c].textContent || '').replace(/\s+/g, ' ').trim();
                    if (cTxt === txt) {
                        return;
                    }
                }
                var lowerTxt = txt.toLowerCase();
                var matchesChannel =
                    (chanLower && lowerTxt.indexOf(chanLower) !== -1) ||
                    (h1Name && lowerTxt.indexOf(h1Name) !== -1) ||
                    /^(?:creator|streamer)\s+goals?$/i.test(txt);
                if (!matchesChannel) {
                    var probe = el.parentElement;
                    if (!probe || !probe.querySelector('[role="progressbar"], progress, svg, img')) {
                        return;
                    }
                }
                promoteGoalContainer(el);
            }
        );
    }

    function scanTwitchUI() {
        recheckTwitchHidden();

        if (pageConfig.hideTwitchTurbo) {
            var nav =
                document.querySelector('[data-a-target="top-nav-container"]') ||
                document.querySelector('nav');
            if (nav && !nav.querySelector('[data-tp9-hide="turbo"]')) {
                Array.prototype.forEach.call(
                    nav.querySelectorAll('button, a'),
                    function (el) {
                        var text = (el.textContent || '').trim();
                        if (text && text.length < 60 && /sans pub|ad-free|turbo/i.test(text)) {
                            var turboRoot = twitchHideRoot(el, nav);
                            if (!twitchSafeToHide(turboRoot, 60) || turboRoot.querySelector('input')) {
                                turboRoot = el;
                            }
                            tagTwitchHidden(turboRoot, 'turbo');
                        }
                    }
                );
            }
        }

        // Les boutons Suivre, S'abonner / Bits, Objectifs de créateur et bandeaux promo
        // n'existent que sur une page de chaîne ou de VOD : inutile de parcourir <main>
        // ni de forcer des reflows sur tous les boutons de l'accueil ou de Parcourir.
        var isChannelOrVodPage = Boolean(
            (typeof getTestChannel === 'function' && getTestChannel()) ||
            (typeof getCurrentVodRouteId === 'function' && getCurrentVodRouteId())
        );
        if (!isChannelOrVodPage) {
            return;
        }

        twitchFollowButton();

        if (pageConfig.hideTwitchSubButtons) {
            // Tous les boutons d'achat de la page + encart complet « Objectifs de <streamer> »,
            // hors tchat, barres de navigation et lecteur.
            var area = document.querySelector('main') || document.body;
            var goalsScope = document.querySelector('.channel-root__info') || area;
            scanTwitchCreatorGoals(goalsScope);
            Array.prototype.forEach.call(
                area.querySelectorAll('button'),
                function (el) {
                    if (el.closest('[data-tp9-hide]') || el.closest(TWITCH_SUB_EXCLUDED)) {
                        return;
                    }
                    if (!twitchIsSubButton(el)) {
                        return;
                    }
                    var root = twitchHideRoot(el, area);
                    if (!twitchSafeToHide(root, 70, TWITCH_PROTECTED)) {
                        root = el;
                    }
                    // Bouton en deux morceaux (le texte + la flèche du
                    // menu) : on masque les deux ensemble.
                    var group = root.parentElement;
                    if (
                        group &&
                        group !== area &&
                        group.children.length <= 3 &&
                        twitchSafeToHide(group, 70, TWITCH_PROTECTED)
                    ) {
                        var groupRoot = twitchHideRoot(group, area);
                        root = twitchSafeToHide(groupRoot, 70, TWITCH_PROTECTED) ? groupRoot : group;
                    }
                    if (!twitchSafeToHide(root, 70, TWITCH_PROTECTED)) {
                        return;
                    }
                    tagTwitchHidden(root, 'subs');
                }
            );
        }

        if (pageConfig.hideTwitchPromo) {
            // Le bandeau est posé avant que la section « Concernant »
            // ne se charge : le bloc choisi pouvait alors être celui qui
            // allait la recevoir, d'où le grand fond noir. On revérifie
            // à chaque passage : si le bloc masqué a grossi, on le rend
            // et on recommence, en visant plus juste.
            var tagged = document.querySelector('[data-tp9-hide="promo"]');
            if (
                tagged &&
                (
                    (tagged.textContent || '').length >
                        (parseInt(tagged.getAttribute('data-tp9-len'), 10) || 0) + 80 ||
                    tagged.querySelector(TWITCH_PROTECTED_PROMO)
                )
            ) {
                tagged.removeAttribute('data-tp9-hide');
                tagged.removeAttribute('data-tp9-len');
                tagged = null;
            }
            var scope = !tagged && (
                document.querySelector('.channel-root__info') ||
                document.querySelector('main')
            );
            if (scope) {
                Array.prototype.forEach.call(
                    scope.querySelectorAll('a, button'),
                    function (el) {
                        if (document.querySelector('[data-tp9-hide="promo"]')) {
                            return;
                        }
                        var text = (el.textContent || '').trim();
                        if (!/^(offre soumise à conditions|terms apply|conditions apply)/i.test(text)) {
                            return;
                        }
                        // On remonte jusqu'au bandeau entier : un bloc
                        // court, peu haut, qui ne contient ni le nom de
                        // la chaîne ni le lecteur, et dont le parent
                        // n'ajoute presque rien (sinon c'est lui qui
                        // porte d'autres contenus).
                        var node = el;
                        while (
                            node.parentElement &&
                            node.parentElement !== scope &&
                            (node.parentElement.textContent || '').length < 500 &&
                            !twitchHasEmptySlot(node.parentElement, node) &&
                            twitchSafeToHide(node.parentElement, 260, TWITCH_PROTECTED_PROMO)
                        ) {
                            node = node.parentElement;
                        }
                        if (node !== el && twitchSafeToHide(node, 260, TWITCH_PROTECTED_PROMO)) {
                            tagTwitchHidden(node, 'promo');
                            node.setAttribute('data-tp9-len', String((node.textContent || '').length));
                        }
                    }
                );
            }
        }
    }

    // ------------------------------------------------------------
    // Chien de garde : image figée → on relance, par un autre proxy
    // ------------------------------------------------------------
    //
    // Il ne regarde que le direct, onglet affiché, lecture en cours :
    // une pause (la nôtre ou celle de Twitch), un onglet en arrière-
    // plan ou le passé (notre propre lecteur) ne le déclenchent pas.
    //
    // 5 s sans que l'image n'avance → le proxy utilisé est écarté
    // 5 min et le lecteur de Twitch est relancé, ce qui refait la
    // course des proxys sans lui. Au démarrage, tant que l'image n'a
    // jamais bougé, on lui laisse 15 s : les proxys perso passent
    // un par un et un premier chargement peut être long.
    var WATCHDOG_STALL_MS = 5000;
    var WATCHDOG_START_MS = 15000;
    var WATCHDOG_COOLDOWN_MS = 20000;
    var WATCHDOG_SKIP_MS = 5 * 60 * 1000;
    var WATCHDOG_MAX_RESCUES = 3;
    var WATCHDOG_WINDOW_MS = 3 * 60 * 1000;

    var watchdogVideo = null;
    var watchdogTime = -1;
    var watchdogSince = 0;
    var watchdogStarted = false;
    var watchdogLastRescue = 0;
    var watchdogRescues = [];
    var watchdogChannel = null;
    var watchdogGaveUp = false;

    function watchdogReset() {
        watchdogVideo = null;
        watchdogTime = -1;
        watchdogSince = 0;
    }

    // ------------------------------------------------------------
    // Pub affichée par le lecteur de Twitch
    // ------------------------------------------------------------
    //
    // Deux sortes de pubs : celles collées dans le flux (vues par le
    // Worker, message « adDetected ») et celles que la page Twitch
    // affiche elle-même par-dessus ou à côté du lecteur. Quand
    // l'étiquette « Publicité » apparaît sans qu'aucune pub n'ait été
    // vue dans le flux, c'est la seconde sorte : aucun proxy n'y peut
    // rien. Les sélecteurs dépendent du markup de Twitch.
    var lastStreamAdAt = 0;
    var twitchAdOverlayShown = false;

    var TWITCH_AD_OVERLAY =
        '[data-a-target="video-ad-label"],' +
        '[data-a-target="video-ad-countdown"],' +
        '[data-test-selector="ad-banner-default-text"]';

    var SDA_SELECTORS =
        SDA_EXPLICIT_CONTAINER_SELECTORS + ',' +
        'iframe[src*="imasdk.googleapis.com"],' +
        'iframe[src*="amazon-adsystem.com"],' +
        'iframe[src*="doubleclick.net"]';

    var sdaObserver = null;
    var sdaObserverTarget = null;
    var sdaRafPending = false;
    var sdaSweeping = false;

    function scheduleSdaSweep() {
        if (sdaRafPending || scriptIsOff()) return;
        sdaRafPending = true;
        requestAnimationFrame(function () {
            sdaRafPending = false;
            sweepStreamDisplayAds();
        });
    }

    var PROTECTED_PLAYER_UI_SELECTORS =
        '.video-player__container,.video-ref,[data-a-target="video-ref"],' +
        '.video-player__overlay,[data-a-target="player-overlay-click-handler"],' +
        '.player-overlay-background,.player-controls,[data-a-target="player-controls"],' +
        '[data-a-target="player-settings-menu"],' +
        '#tp9-dashboard,#tp9-stats,#tp9-player-button,.tp9dvr-bar,.tp9-sp-badge,.tp9-player-tool-btn,' +
        '.extension-taskbar,.extensions-dock__layout,.extension-container,' +
        '.extensions-video-overlay-size-container,[data-a-target="extension-taskbar"]';

    function isProtectedPlayerUiBranch(el) {
        if (!el || el.nodeType !== 1) return true;
        if (typeof el.className === 'string' && SDA_PLAYER_MODIFIER_CLASSES_RE.test(el.className)) {
            return true;
        }
        if (
            el.id === 'tp9-dashboard' ||
            el.id === 'tp9-stats' ||
            el.id === 'tp9-player-button' ||
            (typeof el.className === 'string' && el.className.indexOf('tp9') >= 0 && el.className.indexOf('tp9-sda-') < 0)
        ) {
            return true;
        }
        if (el.matches && el.matches(PROTECTED_PLAYER_UI_SELECTORS)) {
            return true;
        }
        if (el.querySelector && el.querySelector(PROTECTED_PLAYER_UI_SELECTORS)) {
            return true;
        }
        return false;
    }

    function clearStraySdaHiddenOnPlayer(root) {
        try {
            var scope = root || document.querySelector('.video-player__default-player, .video-player, [data-a-target="video-player"]');
            if (!scope) return;
            var hiddenNodes = scope.querySelectorAll('.tp9-sda-hidden');
            for (var i = 0; i < hiddenNodes.length; i++) {
                var hn = hiddenNodes[i];
                if (isProtectedPlayerUiBranch(hn)) {
                    hn.classList.remove('tp9-sda-hidden');
                }
            }
        } catch (e) {}
    }

    // Filet passif léger en complément du blocage réseau amont + règles CSS façon uBlock Origin :
    // coupe uniquement le son d'éventuelles vidéos publicitaires externes (ex. m.media-amazon.com)
    // sans JAMAIS relancer le lecteur, sans JAMAIS appeler .play()/.pause() sur le stream principal
    // et sans JAMAIS modifier les styles ou classes du conteneur vidéo principal.
    function sweepStreamDisplayAds() {
        if (sdaSweeping || scriptIsOff() || isClipOrTrailerContext(null)) return false;
        var playerRoot = document.querySelector('.video-player__default-player, .video-player, [data-a-target="video-player"]');
        if (!playerRoot) return false;

        sdaSweeping = true;
        var mutedAny = false;
        try {
            var mainVideo = findPlaybackVideo();
            if (mainVideo && isAdVideoElement(mainVideo)) {
                mainVideo = null;
            }
            var allVideos = document.querySelectorAll('.video-player video, .chat-shell video');
            for (var vIdx = 0; vIdx < allVideos.length; vIdx++) {
                var vid = allVideos[vIdx];
                if (
                    !vid ||
                    vid === mainVideo ||
                    vid === dvrVideo ||
                    vid === dvrLiveVideo ||
                    isOwnPlayerVideo(vid) ||
                    isPreviewOrAuxiliaryVideo(vid) ||
                    isConfirmedLiveOrLongStreamVideo(vid)
                ) {
                    continue;
                }
                var vidSrc = String(vid.currentSrc || vid.src || '');
                var isExternalAdVid = (
                    /^https?:\/\/m\.media-amazon\.com\//i.test(vidSrc) ||
                    Boolean(vid.closest && vid.closest(SDA_EXPLICIT_CONTAINER_SELECTORS))
                );
                if (isExternalAdVid || isAdVideoElement(vid)) {
                    try {
                        setVideoVolumeRaw(vid, 0, true);
                    } catch (eMute) {}
                    var sdaWrap = vid.closest ? vid.closest(SDA_EXPLICIT_CONTAINER_SELECTORS) : null;
                    if (sdaWrap && (!mainVideo || !sdaWrap.contains(mainVideo)) && !isProtectedPlayerUiBranch(sdaWrap)) {
                        if (!sdaWrap.classList.contains('tp9-sda-hidden')) {
                            sdaWrap.classList.add('tp9-sda-hidden');
                            mutedAny = true;
                        }
                    } else if (!isProtectedPlayerUiBranch(vid) && (!mainVideo || vid !== mainVideo)) {
                        if (!vid.classList.contains('tp9-sda-hidden')) {
                            vid.classList.add('tp9-sda-hidden');
                            mutedAny = true;
                        }
                    }
                }
            }
            var returnBtns = playerRoot.querySelectorAll('button[aria-label="Return to stream"]');
            for (var bIdx = 0; bIdx < returnBtns.length; bIdx++) {
                var rBtn = returnBtns[bIdx];
                if (rBtn && (!rBtn.dataset || !rBtn.dataset.tp9AutoClicked)) {
                    if (rBtn.dataset) rBtn.dataset.tp9AutoClicked = '1';
                    try { rBtn.click(); } catch (eClick) {}
                }
            }
        } catch (e) {} finally {
            sdaSweeping = false;
        }
        return mutedAny;
    }

    function ensureSdaObserver() {
        if (scriptIsOff()) return;
        var playerRoot = document.querySelector('.video-player__default-player, .video-player, [data-a-target="video-player"]');
        if (!playerRoot || sdaObserverTarget === playerRoot) return;
        if (sdaObserver) {
            try { sdaObserver.disconnect(); } catch (e) {}
        }
        sdaObserverTarget = playerRoot;
        sdaObserver = new MutationObserver(function (mutations) {
            if (sdaSweeping || sdaRafPending || scriptIsOff()) return;
            for (var i = 0; i < mutations.length; i++) {
                if (mutations[i].addedNodes && mutations[i].addedNodes.length > 0) {
                    scheduleSdaSweep();
                    break;
                }
            }
        });
        try {
            sdaObserver.observe(playerRoot, {
                childList: true,
                subtree: true
            });
        } catch (e) {}
        sweepStreamDisplayAds();
    }

    var twitchAdOverlayPendingChannel = null;

    function detectTwitchAdOverlay() {
        ensureSdaObserver();
        sweepStreamDisplayAds();
        if (directPlaybackOn()) {
            return;
        }
        var channel = getTestChannel();
        var found = null;
        try {
            var candidates = channel ? document.querySelectorAll(TWITCH_AD_OVERLAY) : [];
            for (var i = 0; i < candidates.length; i++) {
                var c = candidates[i];
                if (c && !c.closest('.tp9-sda-hidden') && c.offsetParent !== null) {
                    found = c;
                    break;
                }
            }
        } catch (e) {}
        if (!found) {
            // Vue puis disparue avant le démarrage du flux : on le dit
            // tel quel, sans prétendre savoir d'où elle venait.
            if (twitchAdOverlayPendingChannel && !twitchAdOverlayShown) {
                logEvent(
                    'warn',
                    'Twitch a affiché une pub au chargement de ' +
                    twitchAdOverlayPendingChannel +
                    ', avant le démarrage du flux : impossible de savoir d\'où elle venait'
                );
            }
            twitchAdOverlayPendingChannel = null;
            twitchAdOverlayShown = false;
            return;
        }
        if (twitchAdOverlayShown) {
            return;
        }
        // Flux pas encore démarré, ou démarré à l'instant : le Worker n'a
        // pas encore lu la vidéo, « aucune pub dans le flux » serait faux.
        var streamKnown = !!(activeProxyInfo && activeProxyInfo.channel === channel);
        if (!streamKnown || (Date.now() - (activeProxyInfo.timestamp || 0)) < 5000) {
            twitchAdOverlayPendingChannel = channel;
            return;
        }
        twitchAdOverlayPendingChannel = null;
        twitchAdOverlayShown = true;
        var source = !activeProxyInfo || activeProxyInfo.channel !== channel
            ? 'proxy inconnu'
            : activeProxyInfo.direct
                ? 'lecture directe Twitch'
                : 'proxy ' + activeProxyInfo.proxyName +
                    (activeProxyInfo.country ? ' (jeton ' + activeProxyInfo.country + ')' : '');
        var inStream = (Date.now() - lastStreamAdAt) < 60000;
        logEvent(
            'error',
            'Twitch affiche une pub dans le lecteur (' + channel + ') · ' + source + ' · ' +
            (inStream
                ? 'le repère de pub avait été effacé du flux, Twitch l\'affiche quand même : le nettoyage ne suffit pas'
                : 'aucune pub dans le flux vidéo : pub ajoutée par la page Twitch')
        );
    }

    // ------------------------------------------------------------
    // Surveillance du lecteur après un nettoyage de pub
    // ------------------------------------------------------------
    //
    // Effacer le repère de pub marche sur certaines chaînes (aucune
    // pub, lecture normale) et en bloque d'autres : le lecteur de
    // Twitch attend une fin de pub qui ne vient jamais → « hors
    // ligne », puis image figée même après un F5. Pendant la coupure
    // et 30 s après, on regarde le lecteur ; au premier blocage, on
    // coupe le nettoyage sur cette chaîne (30 min, gardé au F5) et on
    // relance le lecteur. Chaque étape laisse une ligne dans les Logs.
    var AD_CLEAN_OFF_MS = 30 * 60 * 1000;
    var adCleanWatch = null;

    function loadAdCleanOff() {
        var map = {};
        try {
            map = JSON.parse(localStorage.getItem('twitchProxyAdCleanOff') || '{}') || {};
        } catch (e) {
            map = {};
        }
        var now = Date.now();
        Object.keys(map).forEach(function (channel) {
            if (!(map[channel] > now)) {
                delete map[channel];
            }
        });
        return map;
    }

    function setAdCleanOff(channel) {
        var map = loadAdCleanOff();
        map[channel] = Date.now() + 30 * 60 * 1000;
        try {
            localStorage.setItem('twitchProxyAdCleanOff', JSON.stringify(map));
        } catch (e) {}
        if (configChannel) {
            try {
                configChannel.postMessage({ type: 'adCleanOff', map: map });
            } catch (e) {}
        }
    }

    function adCleanWatchStart(channel, detail) {
        if (!channel) {
            return;
        }
        adCleanWatch = {
            channel: channel,
            detail: detail || '',
            since: Date.now(),
            endedAt: 0,
            seconds: 0,
            lastTime: null,
            lastMove: Date.now(),
            noVideoSince: 0,
            emptySince: 0,
            pausedLogged: false,
            overlaySeen: false
        };
    }

    function adCleanWatchEnd(channel, seconds) {
        if (adCleanWatch && adCleanWatch.channel === channel) {
            adCleanWatch.endedAt = Date.now();
            adCleanWatch.seconds = seconds || 0;
        }
    }

    function adCleanVideoState(video) {
        if (!video) {
            return 'aucune vidéo dans la page';
        }
        var ahead = 0;
        try {
            for (var i = 0; i < video.buffered.length; i++) {
                if (
                    video.buffered.start(i) <= video.currentTime + 0.5 &&
                    video.buffered.end(i) > video.currentTime
                ) {
                    ahead = video.buffered.end(i) - video.currentTime;
                }
            }
        } catch (e) {}
        return 'vidéo ' + (video.paused ? 'en pause' : 'en lecture') +
            ' · état ' + video.readyState + '/4' +
            ' · réseau ' + video.networkState +
            ' · avance chargée ' + ahead.toFixed(1) + ' s' +
            (video.error ? ' · erreur vidéo code ' + video.error.code : '');
    }

    // Écran « hors ligne » de Twitch dans le cadre du lecteur. Texte
    // cherché faute de sélecteur connu (non vérifié sur le vrai Twitch).
    function adCleanOfflineShown(video) {
        try {
            if (video && !video.paused && !video.ended && video.readyState >= 2) {
                return false;
            }
            var box = video
                ? video.closest('[data-a-target="video-player"], .video-player')
                : document.querySelector('[data-a-target="video-player"], .video-player');
            if (!box) return false;
            var statusNode = box.querySelector(
                '.player-streamstatus__label, [data-a-target="player-overlay-content-gate"], ' +
                '[class*="offline-embeds"], [class*="channel-status-info--offline"]'
            );
            if (statusNode && /hors ligne|\boffline\b/i.test(statusNode.textContent || '')) {
                return true;
            }
            return false;
        } catch (e) {
            return false;
        }
    }

    function adCleanPlaybackVideo() {
        var video = (dvrLiveVideo && dvrLiveVideo.isConnected)
            ? dvrLiveVideo
            : findPlaybackVideo();
        if (!video || isOwnPlayerVideo(video) || isMiniPlayerVideo(video)) {
            return null;
        }
        return video;
    }

    function adCleanWatchTick() {
        if (vaftPlaybackOn()) {
            adCleanWatch = null;
            return;
        }
        var w = adCleanWatch;
        if (!w || isDashboardOnlyTab) {
            return;
        }
        var now = Date.now();
        var currentCh = getTestChannel() || getWatchedChannel();
        if (currentCh !== w.channel) {
            adCleanWatch = null;
            return;
        }
        try {
            if (document.querySelector(TWITCH_AD_OVERLAY)) {
                w.overlaySeen = true;
            }
        } catch (e) {}
        if ((w.endedAt && (now - w.endedAt) > 30000) || (now - w.since) > 5 * 60 * 1000) {
            adCleanWatch = null;
            logEvent(
                w.overlaySeen ? 'warn' : 'success',
                'Coupure pub sur ' + w.channel +
                (w.seconds ? ' (environ ' + w.seconds + ' s)' : '') +
                ' passée sans blocage du lecteur · ' +
                (w.overlaySeen
                    ? 'Twitch a quand même affiché sa pub'
                    : 'aucune pub affichée par Twitch') +
                (w.pausedLogged ? ' · la vidéo a été en pause pendant la coupure' : '')
            );
            return;
        }
        if (isRealDocumentHidden()) {
            return;
        }
        if (dvrOverlay && (!dvrIsLive() || dvrIsLivePaused())) {
            return;
        }
        var video = adCleanPlaybackVideo();
        var reason = null;
        if (!video) {
            if (!w.noVideoSince) {
                w.noVideoSince = now;
            } else if ((now - w.noVideoSince) >= 4000) {
                reason = 'la vidéo du lecteur Twitch a disparu';
            }
        } else {
            w.noVideoSince = 0;
            if (video.error) {
                reason = 'erreur du lecteur Twitch (code ' + video.error.code + ')';
            } else if (video.ended) {
                reason = 'le lecteur Twitch croit le stream terminé';
            } else if (adCleanOfflineShown(video)) {
                reason = 'Twitch affiche « hors ligne »';
            } else if (video.paused) {
                if (video.readyState < 2) {
                    if (!w.emptySince) {
                        w.emptySince = now;
                    } else if ((now - w.emptySince) >= 8000) {
                        reason = 'chargement sans fin (vidéo vide depuis ' +
                            Math.round((now - w.emptySince) / 1000) + ' s)';
                    }
                } else {
                    w.emptySince = 0;
                }
                if (!w.pausedLogged) {
                    w.pausedLogged = true;
                    logEvent(
                        'info',
                        'Vidéo en pause pendant la coupure pub sur ' + w.channel +
                        ' (' + adCleanVideoState(video) + ')'
                    );
                }
            } else {
                w.emptySince = 0;
                if (video.currentTime !== w.lastTime) {
                    w.lastTime = video.currentTime;
                    w.lastMove = now;
                } else if ((now - w.lastMove) >= 6000) {
                    reason = 'image figée depuis ' +
                        Math.round((now - w.lastMove) / 1000) + ' s';
                }
            }
        }
        if (reason) {
            adCleanFailed(reason);
        }
    }

    function adCleanFailed(reason) {
        var w = adCleanWatch;
        if (!w) {
            return;
        }
        adCleanWatch = null;
        var now = Date.now();
        logEvent(
            'error',
            'Le nettoyage de pub a bloqué le lecteur Twitch sur ' + w.channel +
            ' : ' + reason +
            ' · ' + Math.round((now - w.since) / 1000) + ' s après le début de la coupure' +
            (w.endedAt
                ? ', ' + Math.round((now - w.endedAt) / 1000) + ' s après sa fin'
                : ', coupure encore en cours') +
            ' · ' + adCleanVideoState(adCleanPlaybackVideo()) +
            (w.detail ? ' · repère effacé : ' + w.detail : '') +
            ' → nettoyage coupé ' + (AD_CLEAN_OFF_MS / 60000) +
            ' min sur cette chaîne, relance du lecteur'
        );
        setAdCleanOff(w.channel);
        watchdogLastRescue = now;
        setTimeout(function () {
            if (!reloadTwitchPlayer()) {
                logEvent('error', 'Relance du lecteur impossible sur ' + w.channel + ' : recharge la page (F5)');
                return;
            }
            showToast({
                icon: '🔄',
                title: tt('Lecture relancée', 'Playback restarted'),
                text: tt('Le nettoyage des pubs a bloqué le lecteur : il est coupé 30 min sur cette chaîne.', 'Ad cleaning blocked the player: it is off for 30 min on this channel.'),
                ok: true,
                duration: 6000
            });
        }, 100);
    }

        // ------------------------------------------------------------
    // JOURNAL DU LECTEUR TWITCH (diagnostic des pubs)
    // ------------------------------------------------------------
    //
    // Lit l'état interne du lecteur de Twitch (en direct ou non, en
    // lecture, en chargement, terminé…) et écrit une ligne dans les
    // Logs à chaque changement qui compte, avec le contexte des pubs.
    // Diagnostic seulement : n'agit sur rien.
    var lastAdBreakEndAt = 0;
    var twitchSpy = {
        parts: null,
        foundAt: 0,
        lookedAt: 0,
        announced: false,
        channel: null,
        content: null,
        state: null,
        played: false,
        bufferingSince: 0,
        bufferingLogged: false,
        pausedDuring: false,
        offlineSince: 0,
        stoppedAt: 0
    };
    function extractTwitchPlayerFromFiberSubtree(rootFiber, maxNodes) {
        var stack = rootFiber ? [rootFiber] : [];
        var visited = 0;
        var state = null;
        var player = null;
        while (stack.length && visited < maxNodes && !(state && player)) {
            var node = stack.pop();
            visited++;
            var instance = node.stateNode;
            if (instance) {
                if (
                    !state &&
                    typeof instance.setSrc === 'function' &&
                    typeof instance.setInitialPlaybackSettings === 'function'
                ) {
                    state = instance;
                }
                if (
                    !player &&
                    typeof instance.setPlayerActive === 'function' &&
                    instance.props &&
                    instance.props.mediaPlayerInstance
                ) {
                    player = instance.props.mediaPlayerInstance;
                    if (player && player.playerInstance) {
                        player = player.playerInstance;
                    }
                }
            }
            if (!player) {
                try {
                    var ctxVal = node.dependencies &&
                        node.dependencies.firstContext &&
                        node.dependencies.firstContext.memoizedValue;
                    var mp = ctxVal && ctxVal.mediaPlayerInstance;
                    if (mp) {
                        player = mp.playerInstance || mp;
                    }
                } catch (e) {}
            }
            if (node !== rootFiber && node.sibling) {
                stack.push(node.sibling);
            }
            if (node.child) {
                stack.push(node.child);
            }
        }
        return (state || player) ? { state: state, player: player } : null;
    }

    var twitchRootFiberFallbackLastAt = 0;

    function findTwitchPlayerParts() {
        // Chemin court : remonte d'abord depuis le DOM du lecteur vidéo
        // (~100 à ~1 000 nœuds au lieu de parcourir les 300 000 nœuds de #root).
        var playerEl = null;
        var partialLocalParts = null;
        try {
            playerEl = document.querySelector(
                '.persistent-player [data-a-target="player-overlay-click-handler"], ' +
                '.persistent-player [data-a-target="video-player"], ' +
                '.persistent-player .video-player, ' +
                '[data-a-target="player-overlay-click-handler"], [data-a-target="video-player"], .video-player'
            );
            if (playerEl) {
                var fKey = Object.keys(playerEl).find(function (k) {
                    return k.indexOf('__reactFiber$') === 0 || k.indexOf('__reactInternalInstance$') === 0;
                });
                if (fKey && playerEl[fKey]) {
                    var anc = playerEl[fKey];
                    var topPlayerFiber = anc;
                    for (var step = 0; anc && step < 40; step++) {
                        var sn = anc.stateNode;
                        if (sn && sn.nodeType === 1 && (sn.id === 'root' || sn.tagName === 'MAIN')) {
                            break;
                        }
                        topPlayerFiber = anc;
                        anc = anc.return;
                    }
                    var localParts = extractTwitchPlayerFromFiberSubtree(topPlayerFiber, 6500);
                    if (localParts && localParts.state && localParts.player) {
                        return localParts;
                    }
                    if (localParts) {
                        partialLocalParts = localParts;
                    }
                }
            }
        } catch (e) {}

        // Hors page de chaîne ou de VOD (ex: Accueil, Parcourir), ou lorsqu'aucun
        // lecteur vidéo n'est monté dans le DOM, ne JAMAIS parcourir les ~200 000+
        // nœuds Fiber de #root sur le thread principal.
        var onChannelOrVod = Boolean(
            (typeof getTestChannel === 'function' && getTestChannel()) ||
            (typeof getCurrentVodRouteId === 'function' && getCurrentVodRouteId())
        );
        if (!onChannelOrVod) {
            return partialLocalParts;
        }
        if (!playerEl && !document.querySelector('video')) {
            return partialLocalParts;
        }

        var now = Date.now();
        if ((now - twitchRootFiberFallbackLastAt) < 3000) {
            return partialLocalParts;
        }
        twitchRootFiberFallbackLastAt = now;

        var rootNode = document.querySelector('#root');
        if (!rootNode) {
            return partialLocalParts;
        }
        var fiber = null;
        try {
            if (rootNode._reactRootContainer && rootNode._reactRootContainer._internalRoot) {
                fiber = rootNode._reactRootContainer._internalRoot.current;
            }
            if (!fiber) {
                var key = Object.keys(rootNode).find(function (name) {
                    return name.indexOf('__reactContainer') === 0;
                });
                if (key) {
                    fiber = rootNode[key];
                }
            }
        } catch (e) {
            return partialLocalParts;
        }
        return extractTwitchPlayerFromFiberSubtree(fiber, 300000) || partialLocalParts;
    }
    function twitchSpyRead(parts) {
        var out = { content: null, state: null, paused: null, buffer: null };
        try {
            var content = parts.state && parts.state.props && parts.state.props.content;
            out.content = content ? (content.type || null) : null;
        } catch (e) {}
        try {
            out.state = parts.player && parts.player.getState ? parts.player.getState() : null;
        } catch (e) {}
        try {
            out.paused = parts.player && parts.player.isPaused ? parts.player.isPaused() : null;
        } catch (e) {}
        try {
            out.buffer = parts.player && parts.player.getBufferDuration
                ? parts.player.getBufferDuration()
                : null;
        } catch (e) {}
        return out;
    }
    function twitchSpyPlayerBox() {
        if (!pageConfig.detailedLogs) {
            return '';
        }
        try {
            var box = document.querySelector('[data-a-target="video-player"], .video-player');
            if (!box) {
                return 'cadre du lecteur absent';
            }
            var text = (box.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 90);
            return box.querySelectorAll('video').length + ' vidéo(s) dans le cadre' +
                (text ? ' · texte affiché « ' + text + ' »' : '');
        } catch (e) {
            return '';
        }
    }
    function twitchSpyContext(channel, read) {
        var now = Date.now();
        var bits = [];
        if (lastStreamAdAt && lastStreamAdAt > lastAdBreakEndAt) {
            bits.push('pub en cours depuis ' + Math.round((now - lastStreamAdAt) / 1000) + ' s');
        } else if (lastAdBreakEndAt) {
            bits.push('dernière pub finie il y a ' + Math.round((now - lastAdBreakEndAt) / 1000) + ' s');
        } else {
            bits.push('aucune pub vue');
        }
        bits.push(loadAdCleanOff()[channel] ? 'nettoyage des pubs coupé sur cette chaîne' : 'nettoyage des pubs actif');
        if (activeProxyInfo && activeProxyInfo.channel === channel) {
            bits.push(activeProxyInfo.direct
                ? 'lecture directe Twitch'
                : 'proxy ' + activeProxyInfo.proxyName +
                    (activeProxyInfo.usher ? ' (demande n°' + activeProxyInfo.usher + ')' : ''));
        }
        if (read) {
            bits.push('lecteur Twitch : état ' + (read.state || '?') +
                ', contenu ' + (read.content || '?') +
                (read.buffer != null ? ', tampon ' + Number(read.buffer).toFixed(1) + ' s' : ''));
        }
        bits.push(adCleanVideoState(adCleanPlaybackVideo()));
        var box = twitchSpyPlayerBox();
        if (box) {
            bits.push(box);
        }
        return bits.join(' · ');
    }
    function twitchSpyAlive(parts) {
        if (!parts) {
            return false;
        }
        if (parts.player && ('core' in parts.player) && !parts.player.core) {
            return false;
        }
        if (parts.state && !parts.state.props) {
            return false;
        }
        return true;
    }
    function twitchSpyTick() {
        if (isDashboardOnlyTab) {
            return;
        }
        var channel = getWatchedChannel();
        // Lecture arrêtée (fin de stream, pause) : on continue de suivre
        // la chaîne de la page 10 min, c'est justement là que Twitch
        // passe sur son écran hors ligne.
        if (channel) {
            twitchSpy.stoppedAt = 0;
        } else if (twitchSpy.channel && twitchSpy.channel === getTestChannel()) {
            if (!twitchSpy.stoppedAt) {
                twitchSpy.stoppedAt = Date.now();
            }
            if ((Date.now() - twitchSpy.stoppedAt) < 10 * 60 * 1000) {
                channel = twitchSpy.channel;
            }
        }
        if (!channel) {
            twitchSpy.channel = null;
            return;
        }
        var now = Date.now();
        if (channel !== twitchSpy.channel) {
            twitchSpy.channel = channel;
            twitchSpy.content = null;
            twitchSpy.state = null;
            twitchSpy.played = false;
            twitchSpy.bufferingSince = 0;
            twitchSpy.bufferingLogged = false;
            twitchSpy.offlineSince = 0;
        }
        var parts = twitchSpy.parts;
        var complete = parts && parts.state && parts.player;
        // Relecture de l'arbre : lecteur remplacé (relance, pub), ou
        // toutes les 20 s par sécurité, ou 15 s s'il manquait un bout.
        if (!twitchSpyAlive(parts) || (now - twitchSpy.foundAt) > (complete ? 20000 : 15000)) {
            if ((now - twitchSpy.lookedAt) < 3000) {
                return;
            }
            twitchSpy.lookedAt = now;
            parts = twitchSpy.parts = findTwitchPlayerParts();
            twitchSpy.foundAt = now;
            if (!parts) {
                return;
            }
        }
        var read = twitchSpyRead(parts);
        if (!twitchSpy.announced && (read.state || read.content)) {
            twitchSpy.announced = true;
            logEvent(
                parts.state && parts.player ? 'info' : 'warn',
                'Journal du lecteur Twitch actif sur ' + channel + ' (état ' + (read.state || 'illisible') +
                ', contenu ' + (read.content || 'illisible') + ')',
                true
            );
        }
        if (read.content !== twitchSpy.content) {
            var beforeContent = twitchSpy.content;
            twitchSpy.content = read.content;
            if (beforeContent !== null || read.content !== 'live') {
                logEvent(
                    'info',
                    '🔎 Lecteur Twitch sur ' + channel + ' : contenu « ' + (beforeContent || 'aucun') +
                    ' » → « ' + (read.content || 'aucun') + ' » (état ' + (read.state || '?') + ')',
                    true
                );
            }
            if (beforeContent === 'live' && read.content !== 'live') {
                twitchSpy.offlineSince = now;
                logEvent(
                    'error',
                    'Le lecteur Twitch a quitté le direct sur ' + channel +
                    ' (contenu « ' + (read.content || 'aucun') + ' » : écran hors ligne probable) · ' +
                    twitchSpyContext(channel, read)
                );
            } else if (read.content === 'live' && twitchSpy.offlineSince) {
                logEvent(
                    'success',
                    'Le lecteur Twitch est revenu sur le direct de ' + channel + ' après ' +
                    Math.round((now - twitchSpy.offlineSince) / 1000) + ' s'
                );
                twitchSpy.offlineSince = 0;
            }
        }
        if (read.state !== twitchSpy.state) {
            var beforeState = twitchSpy.state;
            twitchSpy.state = read.state;
            // Playing ↔ Buffering arrive à chaque pub : seuls les autres
            // états (Idle, Ended, Ready…) disent quelque chose d'une fin.
            if (
                beforeState &&
                !(/^(Playing|Buffering)$/.test(beforeState) &&
                    /^(Playing|Buffering)$/.test(read.state || ''))
            ) {
                logEvent(
                    'info',
                    '🔎 Lecteur Twitch sur ' + channel + ' : état ' + beforeState + ' → ' +
                    (read.state || '?') + ' (contenu ' + (read.content || '?') + ')',
                    true
                );
            }
            if (read.state === 'Playing') {
                twitchSpy.played = true;
            }
            if (read.state === 'Buffering') {
                twitchSpy.bufferingSince = now;
                twitchSpy.bufferingLogged = false;
                twitchSpy.pausedDuring = false;
            } else if (beforeState === 'Buffering' && twitchSpy.bufferingLogged) {
                logEvent(
                    'info',
                    'Le lecteur Twitch est sorti du chargement sur ' + channel + ' après ' +
                    Math.round((now - twitchSpy.bufferingSince) / 1000) + ' s (état ' +
                    (read.state || '?') + ')' +
                    (read.paused || twitchSpy.pausedDuring ? ' · il était mis en pause (pause/lecture à la main ?)' : '')
                );
                twitchSpy.bufferingLogged = false;
            }
            if (
                twitchSpy.played &&
                (read.state === 'Ended' || (read.state === 'Idle' && !read.paused)) &&
                beforeState !== 'Ended' &&
                beforeState !== 'Idle'
            ) {
                logEvent(
                    'warn',
                    'Le lecteur Twitch est passé à l\'état « ' + read.state + ' » sur ' + channel +
                    ' (il a arrêté de lire) · ' + twitchSpyContext(channel, read)
                );
            }
        }
        if (read.state === 'Buffering') {
            if (read.paused) {
                twitchSpy.pausedDuring = true;
            }
            if (
                twitchSpy.played &&
                !twitchSpy.bufferingLogged &&
                (now - twitchSpy.bufferingSince) >= 3000 &&
                !isRealDocumentHidden()
            ) {
                twitchSpy.bufferingLogged = true;
                logEvent(
                    'warn',
                    'Le lecteur Twitch tourne en chargement depuis 3 s sur ' + channel + ' · ' +
                    twitchSpyContext(channel, read)
                );
            }
        }
    }
    // ------------------------------------------------------------
    // 🔎 DIAGNOSTIC DE FIN DE STREAM (provisoire)
    // ------------------------------------------------------------
    //
    // Quand un stream s'arrête ou redémarre, rien ne le voyait : ces
    // lignes disent dans quel ordre Twitch fait les choses, avant de
    // décider quoi corriger. Toutes commencent par 🔎.
    var diagVideo = null;
    var diagChannel = null;
    var diagCounted = null;

    // Page bloquée juste avant une pause : pendant une tâche longue,
    // le lecteur de Twitch ne peut plus nourrir sa vidéo, qui se vide
    // alors qu'il a encore de la réserve. On garde les tâches de plus
    // de 50 ms vues par le navigateur, et à part le travail des stats
    // du script (relues et réécrites en entier à chaque sauvegarde).
    var diagLongTasks = [];
    var diagStatsWork = [];

    // Firefox ne mesure pas les tâches longues : sans ce drapeau, il
    // affichait « page bloquée 0 ms » quoi qu'il se passe.
    var diagLongTasksMeasured = false;

    try {
        diagLongTasksMeasured =
            (PerformanceObserver.supportedEntryTypes || []).indexOf('longtask') >= 0;
        new PerformanceObserver(function (list) {
            if (!pageConfig.detailedLogs) {
                return;
            }
            list.getEntries().forEach(function (entry) {
                diagLongTasks.push({
                    at: performance.timeOrigin + entry.startTime + entry.duration,
                    ms: entry.duration
                });
            });
            if (diagLongTasks.length > 100) {
                diagLongTasks.splice(0, diagLongTasks.length - 100);
            }
        }).observe({ type: 'longtask', buffered: true });
    } catch (e) {}

    function diagNoteStatsWork(what, startedAt) {
        if (!diagStatsWork) {
            return;
        }
        var ms = Date.now() - startedAt;
        if (ms < 20) {
            return;
        }
        diagStatsWork.push({
            at: Date.now(),
            ms: ms,
            what: what,
            bytes: statsStorageState && statsStorageState.bytes
        });
        if (diagStatsWork.length > 50) {
            diagStatsWork.splice(0, diagStatsWork.length - 50);
        }
    }

    function diagRecentJank() {
        var since = Date.now() - 5000;
        var total = 0;
        var worst = 0;
        diagLongTasks.forEach(function (task) {
            if (task.at >= since) {
                total += task.ms;
                worst = Math.max(worst, task.ms);
            }
        });
        var out = diagLongTasksMeasured
            ? 'page bloquée ' + Math.round(total) + ' ms sur les 5 dernières s' +
                (worst ? ' (pire tâche ' + Math.round(worst) + ' ms)' : '')
            : 'blocage de la page non mesurable sur ce navigateur';
        var stats = diagStatsWork.filter(function (work) {
            return work.at >= since;
        });
        if (stats.length) {
            out += ', dont stats du script : ' + stats.map(function (work) {
                return work.what + ' ' + work.ms + ' ms';
            }).join(', ') +
                (stats[stats.length - 1].bytes ? ' (' + formatBytes(stats[stats.length - 1].bytes) + ')' : '');
        }
        return out;
    }

    // Qui a demandé une pause de la vidéo Twitch : Twitch, ce script,
    // ou personne (le navigateur lui-même). On note la pile d'appel
    // de pause(), sans rien changer à la pause.
    var diagPauseCall = null;

    (function () {
        try {
            var nativePause = HTMLMediaElement.prototype.pause;
            HTMLMediaElement.prototype.pause = function () {
                if (pageConfig.detailedLogs && this instanceof HTMLVideoElement && !isOwnPlayerVideo(this)) {
                    diagPauseCall = {
                        video: this,
                        at: Date.now(),
                        stack: String(new Error().stack || '')
                    };
                }
                return nativePause.apply(this, arguments);
            };
        } catch (e) {}
    })();

    function diagPauseOrigin(video) {
        var call = diagPauseCall;
        if (!call || call.video !== video || (Date.now() - call.at) > 1000) {
            return 'aucun appel à pause() : le navigateur l\'a décidée';
        }
        var stack = call.stack;
        var ours = stack.match(/\b(spPlayerTask|dvrPauseLive|dvrTwitchNativePlayPause|spResumeAfterAd|pauseAutoplayVideo|expVodPauseBackgroundLive)\b/);
        if (ours) {
            return 'ce script (' + ours[1] + ')';
        }
        if (/twitch(cdn)?\.(tv|net)/i.test(stack)) {
            return 'le lecteur de Twitch';
        }
        var frames = stack.split('\n').slice(2, 4).map(function (line) {
            return line.trim().slice(0, 120);
        });
        return 'inconnu (' + frames.join(' ← ') + ')';
    }

    function diagTwitchPlayerState() {
        try {
            var parts = spPlayerParts(false);
            var player = parts && parts.player;
            if (!player) {
                return 'introuvable';
            }
            var buffer = player.getBufferDuration();
            var latency = spLiveLatency(player);
            return player.getState() +
                (typeof buffer === 'number' ? ', réserve ' + buffer.toFixed(1) + ' s' : '') +
                (latency !== null ? ', retard ' + latency.toFixed(1) + ' s' : '');
        } catch (e) {
            return 'illisible';
        }
    }

    function diagShortText(el) {
        try {
            var text = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
            return text ? ' « ' + text.slice(0, 70) + ' »' : '';
        } catch (e) {
            return '';
        }
    }

    // Pourquoi la lecture ne compte plus comme du visionnage.
    function diagPlaybackReason(video) {
        if (!video) {
            return 'plus aucune vidéo dans la page';
        }
        if (video.ended) {
            return 'vidéo terminée';
        }
        if (video.paused) {
            return 'vidéo en pause';
        }
        if (video.readyState < 2) {
            return 'vidéo sans image (état ' + video.readyState + '/4)';
        }
        if (!isLivePlayback(video)) {
            return 'la vidéo n\'est plus un direct (durée ' + Math.round(video.duration) + ' s)';
        }
        return 'raison inconnue';
    }

    function diagTwitchVideoTick() {
        if (isDashboardOnlyTab || !pageConfig.detailedLogs) {
            return;
        }
        var channel = getTestChannel();
        if (channel !== diagChannel) {
            diagChannel = channel;
            diagCounted = null;
        }
        if (!channel) {
            return;
        }
        var video = (dvrLiveVideo && dvrLiveVideo.isConnected) ? dvrLiveVideo : findPlaybackVideo();
        if (video && (isOwnPlayerVideo(video) || isMiniPlayerVideo(video) || isAutoplayProtectedPause(video))) {
            video = null;
        }
        if (video && video !== diagVideo) {
            if (diagVideo) {
                logEvent('info', '🔎 Twitch a remplacé la vidéo de son lecteur sur ' + channel, true);
            }
            diagVideo = video;
            if (!video.__tp9Diag) {
                video.__tp9Diag = true;
                ['ended', 'emptied', 'error', 'abort', 'pause'].forEach(function (type) {
                    video.addEventListener(type, function () {
                        var here = getTestChannel();
                        if (!here) {
                            return;
                        }
                        var rare = type === 'ended' || type === 'error';
                        logEvent(
                            rare ? 'warn' : 'info',
                            '🔎 Vidéo du lecteur Twitch : « ' + type + ' » sur ' + here + ' · ' +
                            adCleanVideoState(video) + ' · durée ' +
                            (isFinite(video.duration) ? Math.round(video.duration) + ' s' : 'infinie (direct)') +
                            (type === 'pause'
                                ? ' · demandée par ' + diagPauseOrigin(video) +
                                    ' · lecteur Twitch : ' + diagTwitchPlayerState() +
                                    ' · ' + diagRecentJank()
                                : ''),
                            !rare
                        );
                    });
                });
            }
        }
        var counted = !!getActivePlayback();
        if (diagCounted === true && !counted) {
            logEvent(
                'info',
                '🔎 La lecture de ' + channel + ' ne compte plus comme visionnage : ' + diagPlaybackReason(video),
                true
            );
        } else if (diagCounted === false && counted) {
            logEvent('info', '🔎 La lecture de ' + channel + ' compte de nouveau comme visionnage', true);
        }
        diagCounted = counted;
    }

    // ------------------------------------------------------------
    // FIN DE STREAM
    // ------------------------------------------------------------
    //
    // Le streamer coupe : le lecteur de Twitch passe à « terminé »
    // et retire lecture et volume. Le retour arrière fige alors son
    // horloge sur la dernière image du direct et garde le VOD, pour
    // revoir la fin. Une pub en cours de blocage est close et son
    // badge retiré : plus rien ne viendrait le faire. Tout repart dès
    // qu'un nouveau stream démarre sur la chaîne.
    var streamEnd = null;

    // Dernier relevé de la vidéo de Twitch, et l'heure du direct au
    // dernier instant où elle avançait : c'est là que l'horloge se fige.
    var streamLastLive = null;

    function dvrStreamEnded() {
        var channel = dvrChannelInUse || getTestChannel();
        return !!(streamEnd && channel && streamEnd.channel === channel);
    }

    function streamEndMark(channel, reason, streamId) {
        if (!channel || channel !== getTestChannel()) {
            return;
        }
        if (streamEnd && streamEnd.channel === channel) {
            return;
        }
        var last = streamLastLive && streamLastLive.channel === channel ? streamLastLive : null;
        streamEnd = {
            channel: channel,
            at: Date.now(),
            liveNow: (last && last.liveNow) || Date.now(),
            streamId: streamId || null
        };
        if (dvrOverlay && dvrIsLive()) {
            dvrLivePauseAt = 0;
        }
        if (spAd.active && spAd.channel === channel) {
            spHandleMessage({ type: 'spAd', channel: channel, active: false, stripping: false });
        }
        logEvent(
            'info',
            '🏁 Stream terminé sur ' + channel + ' (' + reason + ')' +
            (dvrOverlay ? ' : le retour arrière reste disponible pour revoir la fin' : '')
        );
        if (dvrOverlay) {
            dvrRefreshControls();
        }
    }

    // keepVod : le cache VOD vient d'être rempli avec le nouveau stream.
    function streamEndClear(channel, reason, keepVod) {
        if (!streamEnd || streamEnd.channel !== channel) {
            return;
        }
        streamEnd = null;
        // Le VOD gardé est celui du stream d'avant.
        if (!keepVod) {
            delete dvrVodCache[channel];
        }
        logEvent(
            'info',
            '▶️ ' + channel + ' est de nouveau en direct (' + reason + ')' +
            (dvrOverlay ? ' : le retour arrière suit le nouveau stream' : '')
        );
        if (dvrOverlay) {
            dvrRefreshControls();
        }
    }

    // Twitch annonce un stream : ce n'est un redémarrage que s'il ne
    // s'agit pas de celui qui vient de finir (Twitch le garde listé un
    // moment après la fin).
    function streamEndNewStream(channel, streamId) {
        if (
            streamEnd &&
            streamEnd.channel === channel &&
            streamEnd.streamId &&
            streamEnd.streamId !== streamId
        ) {
            streamEndClear(channel, 'nouveau stream n°' + streamId, true);
        }
    }

    var spLastAdEndedAt = 0;
    var streamEndVerifyInFlight = null;
    var streamEndVerifyAt = 0;
    var streamEndLastRescueAt = 0;

    function isRecentOrActiveAdWindow() {
        var now = Date.now();
        return Boolean(
            spAd.active ||
            adCleanWatch ||
            (lastStreamAdAt && (now - lastStreamAdAt) < 90000) ||
            (lastAdBreakEndAt && (now - lastAdBreakEndAt) < 90000) ||
            (spLastAdEndedAt && (now - spLastAdEndedAt) < 90000)
        );
    }

    function streamEndTick() {
        if (isDashboardOnlyTab) {
            return;
        }
        var channel = getTestChannel();
        if (streamEnd && streamEnd.channel !== channel) {
            streamEnd = null;
        }
        if (!channel) {
            streamLastLive = null;
            return;
        }
        var video = (dvrLiveVideo && dvrLiveVideo.isConnected) ? dvrLiveVideo : findPlaybackVideo();
        if (video && (isOwnPlayerVideo(video) || isMiniPlayerVideo(video) || isAutoplayProtectedPause(video))) {
            video = null;
        }
        var prev = streamLastLive && streamLastLive.channel === channel ? streamLastLive : null;
        var moving = !!(
            video && prev && prev.video === video &&
            !video.paused && !video.ended && video.readyState >= 2 &&
            video.currentTime !== prev.time
        );
        var spyHere = twitchSpy.channel === channel;
        if (streamEnd) {
            // Il faut que la vidéo avance ET que le lecteur de Twitch
            // lise un direct : pas un reste de tampon, pas une rediff.
            if (
                moving &&
                (spyHere
                    ? twitchSpy.state === 'Playing' && twitchSpy.content === 'live'
                    : isLivePlayback(video))
            ) {
                streamEndClear(channel, 'le lecteur Twitch rejoue le direct');
            }
        } else if (
            (video && video.ended) ||
            (spyHere && twitchSpy.played && twitchSpy.state === 'Ended')
        ) {
            var endReason = video && video.ended
                ? 'la vidéo du lecteur Twitch est terminée'
                : 'le lecteur Twitch est passé à « terminé »';
            var nowMs = Date.now();
            // Pendant ou dans les 90 s suivant une pub, l'état Ended/video.ended
            // est un faux positif causé par la coupure pub : ne jamais griser
            // les boutons Lecture / Direct, et relancer aussitôt le lecteur.
            if (isRecentOrActiveAdWindow()) {
                if (!isUserExplicitlyPausedLive() && (!dvrOverlay || dvrIsLive()) && (nowMs - streamEndLastRescueAt) > 6000) {
                    streamEndLastRescueAt = nowMs;
                    logEvent('info', '🛡️ Faux état « terminé » intercepté après/pendant une pub sur ' + channel + ' : relance automatique du lecteur');
                    reloadTwitchPlayer();
                }
            } else if (streamEndVerifyInFlight !== channel && (nowMs - streamEndVerifyAt) > 8000) {
                // Vérifie auprès de l'API GQL de Twitch que le streamer est
                // réellement hors ligne avant de déclarer le stream terminé.
                streamEndVerifyInFlight = channel;
                streamEndVerifyAt = nowMs;
                dvrGql(
                    'query($login:String!){user(login:$login){stream{id}}}',
                    { login: channel },
                    function (json) {
                        if (streamEndVerifyInFlight === channel) {
                            streamEndVerifyInFlight = null;
                        }
                        if (getTestChannel() !== channel || streamEnd) {
                            return;
                        }
                        var liveStream = json && json.data && json.data.user && json.data.user.stream;
                        if (liveStream && liveStream.id) {
                            if (!isUserExplicitlyPausedLive() && (!dvrOverlay || dvrIsLive()) && (Date.now() - streamEndLastRescueAt) > 6000) {
                                streamEndLastRescueAt = Date.now();
                                logEvent('info', '🔄 Le lecteur Twitch s\'est arrêté alors que ' + channel + ' est toujours en direct : relance automatique');
                                reloadTwitchPlayer();
                            }
                            return;
                        }
                        if (json && json.data) {
                            var vod = dvrVodCache[channel];
                            streamEndMark(channel, endReason, vod && vod.streamId);
                        }
                    },
                    function () {
                        if (streamEndVerifyInFlight === channel) {
                            streamEndVerifyInFlight = null;
                        }
                    }
                );
            }
        }
        streamLastLive = {
            channel: channel,
            video: video,
            time: video ? video.currentTime : null,
            liveNow: moving && !streamEnd ? dvrLiveNow() : (prev ? prev.liveNow : null)
        };
    }

    function watchdogTick() {
        if (isDashboardOnlyTab) {
            return;
        }
        if (vaftPlaybackOn() || scriptIsOff()) {
            watchdogReset();
            return;
        }
        var routeChannel = getTestChannel() || getWatchedChannel();
        if (routeChannel !== watchdogChannel) {
            watchdogChannel = routeChannel;
            watchdogRescues = [];
            watchdogGaveUp = false;
            watchdogStarted = false;
            watchdogReset();
        }
        var channel = getWatchedChannel() || getTestChannel();
        if (!channel || isRealDocumentHidden()) {
            watchdogReset();
            return;
        }
        if (isUserExplicitlyPausedLive() || dvrStreamEnded() || (dvrOverlay && !dvrIsLive())) {
            watchdogReset();
            return;
        }
        var now = Date.now();
        var video = (dvrLiveVideo && dvrLiveVideo.isConnected)
            ? dvrLiveVideo
            : findPlaybackVideo();
        if (video && isAutoplayProtectedPause(video)) {
            watchdogReset();
            return;
        }
        if (
            !video ||
            isOwnPlayerVideo(video) ||
            isMiniPlayerVideo(video)
        ) {
            if (watchdogStarted && watchdogSince && (now - watchdogSince) >= WATCHDOG_STALL_MS && (now - watchdogLastRescue) >= WATCHDOG_COOLDOWN_MS) {
                watchdogRescue(channel);
                watchdogReset();
                return;
            }
            if (!watchdogStarted) {
                watchdogReset();
            }
            return;
        }
        if ((video.paused || video.ended) && !watchdogStarted && !video.error) {
            watchdogReset();
            return;
        }
        if (video !== watchdogVideo) {
            watchdogVideo = video;
            watchdogTime = video.currentTime;
            watchdogSince = now;
            watchdogStarted = false;
            return;
        }
        if (video.currentTime !== watchdogTime) {
            watchdogTime = video.currentTime;
            watchdogSince = now;
            watchdogStarted = true;
            video.__tp9WatchdogPlayTriedAt = 0;
            return;
        }
        if (
            video.paused &&
            !video.ended &&
            !video.error &&
            watchdogStarted &&
            (now - watchdogSince) >= 1200 &&
            (now - (video.__tp9WatchdogPlayTriedAt || 0)) >= 4000
        ) {
            video.__tp9WatchdogPlayTriedAt = now;
            try {
                var wParts = findTwitchPlayerParts();
                if (wParts && wParts.player && typeof wParts.player.play === 'function') {
                    wParts.player.play();
                }
                if (video.paused) {
                    var wp = video.play();
                    if (wp && typeof wp.catch === 'function') wp.catch(function () {});
                }
            } catch (eWp) {}
        }
        var limit = watchdogStarted ? WATCHDOG_STALL_MS : WATCHDOG_START_MS;
        if ((now - watchdogSince) < limit) {
            return;
        }
        if ((now - watchdogLastRescue) < WATCHDOG_COOLDOWN_MS) {
            return;
        }
        watchdogRescue(channel);
        watchdogReset();
    }

    function watchdogRescue(channel) {
        if (adCleanWatch && adCleanWatch.channel === channel) {
            adCleanFailed('image figée depuis ' + (WATCHDOG_STALL_MS / 1000) + ' s (chien de garde)');
            return;
        }
        var now = Date.now();
        watchdogRescues = watchdogRescues.filter(function (at) {
            return (now - at) < WATCHDOG_WINDOW_MS;
        });
        if (watchdogRescues.length >= WATCHDOG_MAX_RESCUES) {
            if (!watchdogGaveUp) {
                watchdogGaveUp = true;
                logEvent(
                    'error',
                    'Image toujours figée sur ' + channel + ' après ' +
                    WATCHDOG_MAX_RESCUES + ' relances : le chien de garde s\'arrête là'
                );
                showToast({
                    icon: '⚠️',
                    title: tt('Le stream reste figé', 'The stream is still frozen'),
                    text: tt('Trois relances n\'ont rien donné. Recharge la page ou essaie d\'autres proxys.', 'Three restarts did not help. Reload the page or try other proxies.'),
                    duration: 9000
                });
            }
            return;
        }
        watchdogRescues.push(now);
        watchdogLastRescue = now;

        var proxy = null;
        if (
            activeProxyInfo &&
            activeProxyInfo.channel === channel &&
            !activeProxyInfo.direct &&
            activeProxyInfo.proxyId
        ) {
            proxy = pageConfig.proxies.find(function (p) {
                return p.id === activeProxyInfo.proxyId;
            }) || null;
        }
        if (proxy) {
            proxy.stallSkipUntil = now + WATCHDOG_SKIP_MS;
            broadcastConfig();
        }

        logEvent(
            'warn',
            'Image figée depuis ' + (WATCHDOG_STALL_MS / 1000) + ' s sur ' + channel +
            (proxy ? ' (proxy ' + proxy.name + ')' : '') + ' : relance du lecteur'
        );

        var runReload = function () {
            if (!reloadTwitchPlayer()) {
                return;
            }

            showToast({
                icon: '🔄',
                title: tt('Lecture relancée', 'Playback restarted'),
                text: proxy
                    ? tt('L\'image était figée sur ' + proxy.name + ' : le flux passe par un autre proxy.', 'The picture was frozen on ' + proxy.name + ': the stream now goes through another proxy.')
                    : tt('L\'image était figée : le lecteur a été relancé.', 'The picture was frozen: the player was restarted.'),
                ok: true,
                duration: 5000
            });
        };

        if (proxy) {
            setTimeout(runReload, 100);
        } else {
            runReload();
        }
    }

    // ------------------------------------------------------------
    // Pub dans le flux : on relance par un autre proxy
    // ------------------------------------------------------------
    //
    // Le proxy protège le début du stream, pas toujours les pubs de
    // milieu de stream : Twitch les colle directement dans la vidéo.
    // Quand le Worker en voit une, le proxy utilisé est écarté 5 min
    // et le lecteur relancé, ce qui refait la course sans lui. Chaque
    // proxy écarté le reste 5 min : on les essaie donc tous une fois,
    // puis on laisse passer la pub quand il n'en reste plus.
    var adRescueGaveUp = null;

    function adRescue(channel) {
        if (isDashboardOnlyTab || !channel || channel !== getTestChannel()) {
            return;
        }
        // Dans le passé, c'est la mémoire ou le VOD qu'on regarde.
        if (dvrOverlay && !dvrIsLive()) {
            return;
        }
        if (
            !activeProxyInfo ||
            activeProxyInfo.channel !== channel ||
            activeProxyInfo.direct ||
            !activeProxyInfo.proxyId
        ) {
            return;
        }
        var now = Date.now();
        var proxy = pageConfig.proxies.find(function (p) {
            return p.id === activeProxyInfo.proxyId;
        });
        if (!proxy) {
            return;
        }
        // Tous les autres déjà essayés : relancer reviendrait au même.
        var others = getRaceableProxies().filter(function (p) {
            return p.id !== proxy.id && !(p.stallSkipUntil > now);
        });
        if (!others.length) {
            // Un seul message par coupure, pas un à chaque relecture.
            if (!adRescueGaveUp || adRescueGaveUp.channel !== channel ||
                (now - adRescueGaveUp.at) > WATCHDOG_SKIP_MS) {
                adRescueGaveUp = { channel: channel, at: now };
                logEvent(
                    'warn',
                    'Pub toujours là sur ' + channel +
                    ' : tous les proxys ont été essayés, on la laisse passer'
                );
            }
            return;
        }
        proxy.stallSkipUntil = now + WATCHDOG_SKIP_MS;
        broadcastConfig();
        logEvent(
            'warn',
            'Pub dans le flux de ' + channel + ' via ' + proxy.name +
            ' : relance du lecteur par un autre proxy'
        );
        // Laisse au Worker le temps de recevoir la liste sans ce proxy.
        setTimeout(function () {
            if (!reloadTwitchPlayer()) {
                return;
            }
            showToast({
                icon: '🔄',
                title: tt('Pub détectée : changement de proxy', 'Ad detected: switching proxy'),
                text: tt('Twitch a glissé une pub via ' + proxy.name + ' : le lecteur repart par un autre proxy.', 'Twitch slipped an ad in via ' + proxy.name + ': the player restarts through another proxy.'),
                ok: true,
                duration: 5000
            });
        }, 300);
    }

    // Le lecteur de Twitch se relance sans recharger la page en
    // passant par son propre état React (même méthode que Vaft) :
    // il redemande alors le flux, donc refait la course des proxys.
    function findTwitchPlayerState() {
        // Parcours à la main plutôt que récursif : l'arbre de Twitch
        // est profond. Réutilise findTwitchPlayerParts() qui remonte
        // d'abord depuis le lecteur vidéo avant de parcourir #root.
        var cached = twitchSpy.parts;
        if (cached && twitchSpyAlive(cached) && cached.state && typeof cached.state.setSrc === 'function') {
            return cached.state;
        }
        var parts = findTwitchPlayerParts();
        if (parts) {
            twitchSpy.parts = parts;
            twitchSpy.foundAt = Date.now();
        }
        return (parts && parts.state) || null;
    }

    function reloadTwitchPlayer() {
        var state = findTwitchPlayerState();
        if (!state) {
            logEvent('warn', 'Relance impossible : lecteur Twitch introuvable');
            return false;
        }
        clearStraySdaHiddenOnPlayer(null);
        var ch = getTestChannel();
        var savedVol = getSavedChannelVolume(ch);
        if (savedVol !== null) {
            try {
                var baseVol = Math.max(0, Math.min(1, savedVol));
                localStorage.setItem('volume', String(baseVol));
                localStorage.setItem('muted', String(baseVol === 0));
            } catch (e) {}
        }
        spBuffer.lastFix = Date.now();
        spBuffer.same = 0;
        spBuffer.deadTicks = 0;
        spBuffer.rebufferTicks = 0;
        try {
            state.setSrc({ isNewMediaPlayerInstance: true, refreshAccessToken: true });
            scheduleVolumeRestore(ch, 2500);
            [120, 400, 900, 1800].forEach(function (delayMs) {
                setTimeout(audioNormScan, delayMs);
            });
            if (configChannel) {
                try {
                    configChannel.postMessage({ type: 'spReloaded', tabId: TAB_ID });
                } catch (e2) {}
            }
            if (!isUserExplicitlyPausedLive()) {
                try {
                    var parts = twitchSpy.parts || findTwitchPlayerParts();
                    if (parts && parts.player && typeof parts.player.play === 'function') {
                        parts.player.play();
                    }
                } catch (e3) {}
            }
            return true;
        } catch (e) {
            logEvent('warn', 'Relance du lecteur Twitch refusée : ' + (e && e.message));
            return false;
        }
    }

    // ------------------------------------------------------------
    // RETARD VISÉ
    // ------------------------------------------------------------
    //
    // Deux clics rapprochés sur ⟲30 partaient tous les deux de la
    // position ACTUELLE — qui n'a pas encore bougé pendant le
    // chargement — si bien que le second annulait le premier au
    // lieu de s'y ajouter. On retient donc le retard DEMANDÉ le
    // temps que la source s'y rende, et c'est lui qui sert de base
    // au clic suivant comme au calage après lecture du manifeste.
    var DVR_AIM_TTL_MS = 2500;

    var dvrAimedOffset = null;
    var dvrAimedAt = 0;

    function dvrAimOffset(fallback) {
        if (dvrAimedOffset !== null && (Date.now() - dvrAimedAt) < DVR_AIM_TTL_MS) {
            return dvrAimedOffset;
        }

        return typeof fallback === 'number'
            ? fallback
            : dvrCurrentOffset();
    }

    // ------------------------------------------------------------
    // MOLETTE = VOLUME, SUR TOUT LE LECTEUR
    // ------------------------------------------------------------
    //
    // Uniquement quand le lecteur perso est OUVERT : ailleurs, la
    // molette appartient à Twitch et à la page, et la détourner
    // surprenait plus qu'elle n'aidait.
    //
    // L'écouteur vit quand même sur le DOCUMENT et non sur
    // l'habillage : en mode direct celui-ci laisse passer les
    // événements (pointer-events: none), il ne verrait donc rien. On
    // compare la position du curseur au cadre du lecteur, comme pour
    // l'effacement de la barre.
    //
    // Twitch règle par pas de 10 % ; ici c'est 1 %, de quoi ajuster.

    var playerWheelWatched = false;

    // findPlayer() remonte les ancêtres de la vidéo en mesurant
    // chacun : c'est une poignée de calculs de mise en page. Or une
    // molette part à chaque cran, plusieurs dizaines de fois par
    // seconde en défilement rapide — d'où le cache court, sur le
    // modèle de dvrTwitchBarCache.
    var dvrPlayerCache = { at: 0, value: null };

    // ------------------------------------------------------------
    // Choix et chargement de la source
    // ------------------------------------------------------------

    function dvrPickSource(offset) {
        var buffer = dvrSourceWindow('buffer');

        var vod = dvrSourceWindow('vod');

        // En mode Bloqueur de pub (Experimental), dès qu'un VOD est
        // disponible, on lit exclusivement le VOD (sans jamais dépendre
        // de la mémoire alimentée par le direct).
        if (typeof expVodAdblockOn === 'function' && expVodAdblockOn() && vod) {
            return 'vod';
        }

        // La mémoire d'abord tant qu'elle couvre VRAIMENT le moment
        // demandé : elle est instantanée, et elle seule a les toutes
        // dernières secondes. Les deux secondes retirées de sa borne
        // haute évitent son tout premier segment, celui que
        // l'expiration est sur le point de retirer.
        if (buffer && offset >= buffer.min && offset <= buffer.max - 2) {
            return 'buffer';
        }

        if (vod && offset >= vod.min && offset <= vod.max) {
            return 'vod';
        }

        // Hors des deux fenêtres : on prend celle qui s'en approche le
        // plus plutôt que de renvoyer le lecteur vers une source qui
        // n'a pas ce qu'on lui demande.
        if (buffer && vod) {
            return offset > buffer.max ? 'vod' : 'buffer';
        }

        if (buffer) {
            return 'buffer';
        }

        return vod ? 'vod' : null;
    }

    function dvrGoToOffset(offset) {
        if (!dvrOverlay) {
            return;
        }

        var lockVodEdge = typeof expVodLockLiveReturn === 'function' && expVodLockLiveReturn() && !dvrStreamEnded();

        // Le retard DEMANDÉ, avant tout recadrage : c'est lui qui dit
        // si l'utilisateur veut revenir au direct. Le recadrer d'abord
        // ferait passer pour « je veux le direct » un « -5 s » qu'aucune
        // source ne sait servir.
        if (offset <= DVR_LIVE_EDGE_SECONDS && !lockVodEdge) {
            dvrEnterLiveMode();

            return;
        }

        // Le bouton part sur 30 s par défaut : si la mémoire n'a que
        // 20 s et qu'il n'y a pas de VOD, on lit ces 20 s au lieu de
        // chercher une source capable d'aller plus loin.
        //
        // La marge n'est pas un détail : demander EXACTEMENT le plus
        // ancien instant disponible, c'est viser un segment que le
        // lecteur n'a pas encore chargé — ou que l'expiration est
        // sur le point de retirer. hls.js recalait alors la lecture
        // au bord du direct, d'où « ça gèle et ça me ramène tout à
        // droite » quand on tire la timeline à fond à gauche.
        var reach = dvrMaxOffsetFor(dvrChannelInUse);

        if (reach > DVR_REACH_MARGIN) {
            reach -= DVR_REACH_MARGIN;
        }

        if (reach > 0 && offset > reach) {
            offset = reach;
        }

        // Et le plancher : un VOD seul ne sait pas servir les quinze
        // dernières secondes. Demander moins que ça revenait à
        // chercher un moment que personne n'a — le lecteur se figeait
        // en attendant qu'il existe. On donne le plus proche du direct
        // qui soit réellement jouable.
        var floor = dvrMinOffsetFor(dvrChannelInUse) + 2;
        if (lockVodEdge) {
            var expEdge = typeof expVodCurrentEdgeOffset === 'function'
                ? expVodCurrentEdgeOffset()
                : (typeof expVodTargetEdgeOffset === 'function' ? expVodTargetEdgeOffset() : floor);
            if (
                !dvrIsLive() &&
                dvrSourceKind === 'vod' &&
                dvrHls &&
                typeof expVodSnapToVodEdge === 'function' &&
                offset <= expEdge + 3
            ) {
                expVodSnapToVodEdge(false);
                return;
            }
            if (expEdge > floor) {
                floor = expEdge;
            }
        }

        if (reach > 0 && offset < floor) {
            offset = floor > reach ? reach : floor;
        }

        if (offset < 1) {
            offset = 1;
        }

        if (offset <= DVR_LIVE_EDGE_SECONDS) {
            if (lockVodEdge) {
                offset = Math.max(DVR_LIVE_EDGE_SECONDS + 1, floor);
            } else {
                dvrEnterLiveMode();

                return;
            }
        }

        if (typeof expVodNoteTargetOffset === 'function') {
            expVodNoteTargetOffset(offset);
        }

        // Noté AVANT toute tentative de chargement : dvrLoadSource
        // refuse une seconde demande pendant qu'il travaille, et
        // sans ça ce second clic serait perdu pour de bon.
        dvrAimedOffset = offset;
        dvrAimedAt = Date.now();

        if (dvrIsLive()) {
            dvrLeaveLiveMode();
        }

        var kind = dvrPickSource(offset);

        if (!kind) {
            dvrPendingPause = false;

            // Rien à rejouer : les commandes sont grisées, pas de message.

            return;
        }

        dvrStartJump(offset);

        if (kind === dvrSourceKind && dvrHls) {
            dvrSeekWithinSource(offset);

            dvrApplyPendingPause();

            return;
        }

        dvrLoadSource(kind, offset);
    }

    function dvrSeekWithinSource(offset) {
        if (!dvrVideo) {
            return;
        }

        var target = dvrMediaTimeForOffset(offset);

        if (target < 0) {
            target = 0;
        }

        var duration = dvrVideo.duration;

        if (duration && isFinite(duration) && target > duration - 0.5) {
            target = duration - 0.5;
        }

        // Sur un playlist vivant, la plage réellement atteignable
        // n'est PAS [0, duration] : elle glisse avec le playlist.
        // Viser en dehors, c'est un lecteur qui se fige puis se
        // recale tout seul au bord du direct.
        try {
            var ranges = dvrVideo.seekable;

            if (ranges && ranges.length) {
                var low = ranges.start(0) + 0.5;
                var high = ranges.end(ranges.length - 1) - 0.5;

                if (target < low) {
                    target = low;
                }

                if (high > low && target > high) {
                    target = high;
                }
            }
        } catch (e) {}

        try {
            dvrVideo.currentTime = target;
        } catch (e) {}

        if (typeof dvrScheduleReplayChatSync === 'function') {
            dvrScheduleReplayChatSync('seek');
        }
    }

    function dvrLoadSource(kind, offset) {
        if (dvrSwitching) {
            return;
        }

        dvrSwitching = true;

        dvrSetStatus(
            kind === 'vod'
                ? tt('Chargement du VOD…', 'Loading VOD…')
                : tt('Chargement…', 'Loading…')
        );

        if (kind === 'vod') {

            // dvrVodInfoFor ne renvoie que du lisible, et son URL est
            // résolue depuis longtemps : le clic ne déclenche plus
            // aucun aller-retour réseau avant la lecture.
            var info = dvrVodInfoFor(dvrChannelInUse);

            if (!info) {
                dvrSwitching = false;

                dvrHandleSourceFailure(offset);

                return;
            }

            dvrAttachSource('vod', info.url, info.startWall, offset);

            return;
        }

        if (dvrSegments.length < 2) {
            dvrSwitching = false;

            // Rien à rejouer : les commandes sont grisées, pas de message.

            return;
        }

        dvrDestroyPlayback();

        console.log(
            '[TwitchProxy][DVR] Lecture depuis la mémoire :',
            dvrSegments.length,
            'segments,',
            Math.round(dvrSegmentsSpan),
            's'
        );

        // Le playlist est une photo de la mémoire à cet instant :
        // son instant 0, c'est la fin de ce qu'elle a reçu moins sa
        // profondeur. Surtout pas « maintenant » : le lecteur Twitch
        // a pu cesser de télécharger entre-temps (une pause), et
        // tout se retrouvait alors décalé de la durée de cet arrêt.
        dvrAttachSource(
            'buffer',
            dvrMemoryPlaylistUrl(),
            (dvrSegmentsEndWall || Date.now()) - dvrSegmentsSpan * 1000,
            offset
        );
    }

