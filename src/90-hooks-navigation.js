    // ============================================================
    // HOOK WORKER
    // ============================================================

    // URL du dernier Blob Worker patché créé. On la libère
    // seulement quand un NOUVEAU Worker est créé (donc que
    // l'ancien a forcément déjà fini de charger son script),
    // pour éviter d'accumuler des Blob non libérés en mémoire
    // à chaque changement de chaîne/qualité.
    var lastPatchedBlobURL = null;

    // Mode Désactivé : le Worker de Twitch ne reçoit que ce compteur.
    // Il ne touche à rien (ni proxy, ni pub, ni playlist) : il compte
    // les octets des morceaux vidéo et les envoie à la page toutes les
    // 5 s, comme le patch complet, pour garder le débit des stats.
    function bandwidthOnlyWorker(tabId) {
        var originalFetch = self.fetch;
        var channel = null;
        var pending = 0;
        var bc = null;
        try {
            bc = new BroadcastChannel('twitch-proxy-config-v1');
        } catch (e) {}
        function isSegment(lower) {
            if (lower.indexOf('.m3u8') >= 0) {
                return false;
            }
            return /\.(ts|m4s|mp4|m4v|m4a|aac|fmp4)([?#]|$)/i.test(lower) ||
                lower.indexOf('/v1/segment/') >= 0;
        }
        function channelOf(url) {
            try {
                var parts = new URL(url).pathname.split('/').filter(Boolean);
                var i = parts.indexOf('hls');
                if (i >= 0 && parts[i + 1]) {
                    return parts[i + 1].replace(/\.m3u8$/i, '').toLowerCase();
                }
            } catch (e) {}
            return null;
        }
        self.fetch = function (input, init) {
            var promise = originalFetch.apply(this, arguments);
            try {
                var url = typeof input === 'string'
                    ? input
                    : (input && input.url) || String(input || '');
                var lower = url.toLowerCase();
                if (lower.indexOf('usher.ttvnw.net') >= 0) {
                    channel = channelOf(url) || channel;
                } else if (isSegment(lower)) {
                    promise.then(function (response) {
                        try {
                            var len = parseInt(response.headers.get('content-length'), 10);
                            if (len > 0) {
                                pending += len;
                                return;
                            }
                            response.clone().arrayBuffer().then(function (buffer) {
                                pending += buffer.byteLength;
                            }).catch(function () {});
                        } catch (e) {}
                    }).catch(function () {});
                }
            } catch (e) {}
            return promise;
        };
        setInterval(function () {
            if (pending > 0 && channel && bc) {
                try {
                    bc.postMessage({
                        type: 'bandwidth',
                        tabId: tabId,
                        channel: channel,
                        bytes: pending
                    });
                } catch (e) {}
                pending = 0;
            }
        }, 5000);
    }

    function makeBandwidthOnlyPatch() {
        return '(' + bandwidthOnlyWorker.toString() + ')(' +
            JSON.stringify(TAB_ID) + ');';
    }

    var spNativeRevokeObjectURL = typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function'
        ? URL.revokeObjectURL
        : null;
    var activePatchedBlobURLs = new Set();

    function schedulePatchedBlobUrlCleanup(blobUrl, delayMs) {
        if (!blobUrl) return;
        var waitMs = (typeof delayMs === 'number' && delayMs >= 0) ? delayMs : 30000;
        setTimeout(function () {
            if (blobUrl === lastPatchedBlobURL) {
                return;
            }
            activePatchedBlobURLs.delete(blobUrl);
            if (spNativeRevokeObjectURL) {
                try { spNativeRevokeObjectURL.call(URL, blobUrl); } catch (eCleanRev) {}
            }
        }, waitMs);
    }

    function isPatchableTwitchWorkerBlobUrl(scriptURL) {
        if (typeof scriptURL !== 'string' || scriptURL.indexOf('blob:') !== 0) {
            return false;
        }
        var inner = scriptURL.slice(5);
        var originMatch = inner.match(/^https?:\/\/([^/]+)/i);
        if (!originMatch || !originMatch[1]) {
            return true;
        }
        var host = originMatch[1].toLowerCase().replace(/:\d+$/, '');
        return host === 'twitch.tv' ||
            /\.twitch\.tv$/i.test(host) ||
            host === 'localhost' ||
            host === '127.0.0.1';
    }

    function isPatchableTwitchWorkerCode(originalCode) {
        if (!originalCode || typeof originalCode !== 'string') {
            return false;
        }
        // Ne jamais re-patcher un Worker déjà patché par ce script.
        if (
            originalCode.indexOf('[TwitchProxy] Worker patch actif') >= 0 ||
            originalCode.indexOf('__tp_originalFetch') >= 0 ||
            originalCode.indexOf('bandwidthOnlyWorker') >= 0
        ) {
            return false;
        }
        // Exclut les Workers internes de démultiplexage hls.js et les Workers tiers (Arkose, Sentry, Datadog).
        if (
            (/\b(?:TransmuxerInterface|TSDemuxer|MP4Remuxer)\b/.test(originalCode) &&
                !/wasmworker|amazon-ivs|usher\.ttvnw\.net/i.test(originalCode)) ||
            (originalCode.length < 4000 && /\b(?:arkoselabs|funcaptcha|sentry|datadoghq)\b/i.test(originalCode) &&
                !/wasmworker|amazon-ivs|mediaplayer|usher\.ttvnw\.net/i.test(originalCode))
        ) {
            return false;
        }
        // Un Worker purement interne de minuterie (setInterval/postMessage sans importScripts ni fetch/XHR)
        // ne télécharge jamais ni manifeste .m3u8 ni segment vidéo : inutile d'y injecter le patch HLS.
        if (!/\b(?:importScripts|fetch|XMLHttpRequest)\b|wasmworker|amazon-ivs|usher\.ttvnw\.net/i.test(originalCode)) {
            return false;
        }
        return true;
    }

    if (spNativeRevokeObjectURL && !spNativeRevokeObjectURL.__tp9Guarded) {
        try {
            var guardedRevoke = function (blobUrl) {
                if (blobUrl && (blobUrl === lastPatchedBlobURL || activePatchedBlobURLs.has(blobUrl))) {
                    return;
                }
                return spNativeRevokeObjectURL.call(URL, blobUrl);
            };
            guardedRevoke.__tp9Guarded = true;
            URL.revokeObjectURL = guardedRevoke;
        } catch (eRev) {}
    }

    window.Worker =
        function (
            scriptURL,
            options
        ) {
            console.log(
                '[TwitchProxy] Worker() appelé:',
                typeof scriptURL === 'string'
                    ? scriptURL.substring(
                        0,
                        120
                    )
                    : scriptURL
            );

            if (
                !(typeof isDashboardOnlyTab !== 'undefined' && isDashboardOnlyTab) &&
                isPatchableTwitchWorkerBlobUrl(scriptURL)
            ) {
                var originalCode =
                    getBlobCode(scriptURL);

                if (originalCode && isPatchableTwitchWorkerCode(originalCode)) {
                    console.log('[TwitchProxy] Blob Worker lu:', originalCode.length, 'caractères');

                    var patchedCode =
                        (scriptIsOff() ? makeBandwidthOnlyPatch() : makePatch()) +
                        '\n' +
                        originalCode;

                    var blob =
                        new Blob(
                            [patchedCode],
                            {
                                type:
                                    'application/javascript'
                            }
                        );

                    var newURL =
                        URL.createObjectURL(blob);

                    var prevURL = lastPatchedBlobURL;
                    lastPatchedBlobURL = newURL;
                    activePatchedBlobURLs.add(newURL);
                    if (prevURL && prevURL !== newURL) {
                        schedulePatchedBlobUrlCleanup(prevURL, 30000);
                    }

                    console.log('[TwitchProxy] >>> Blob Worker PATCHÉ');

                    var workerInst = new NativeWorker(
                        newURL,
                        options
                    );
                    if (workerInst && typeof workerInst.terminate === 'function') {
                        var nativeTerminate = workerInst.terminate;
                        workerInst.terminate = function () {
                            if (lastPatchedBlobURL === newURL) {
                                lastPatchedBlobURL = null;
                            }
                            schedulePatchedBlobUrlCleanup(newURL, 5000);
                            return nativeTerminate.apply(this, arguments);
                        };
                    }
                    if (!scriptIsOff() && workerInst && typeof workerInst.addEventListener === 'function') {
                        var workerCrashed = false;
                        workerInst.addEventListener('error', function (errEv) {
                            if (workerCrashed || scriptIsOff() || !vaftPlaybackOn()) return;
                            workerCrashed = true;
                            var nowErr = Date.now();
                            if (spBuffer.lastFix > nowErr - 8000) return;
                            logEvent('warn', '🛡️ Crash du Worker vidéo IVS (' + ((errEv && errEv.message) || 'RuntimeError') + ') : relance automatique du lecteur');
                            try {
                                spPlayerTask('reload', { force: true, hard: true });
                            } catch (eRec) {}
                        });
                    }
                    return workerInst;
                }

                if (!originalCode) {
                    console.warn('[TwitchProxy] Impossible de lire le Blob → Worker original');
                }
            }

            return new NativeWorker(
                scriptURL,
                options
            );
        };

    window.Worker.prototype = NativeWorker.prototype;

    if (scriptIsOff()) {
        console.log('[TwitchProxy] Mode Désactivé : aucun blocage de pub, débit seul mesuré');
    }

    // ============================================================
    // INITIALISATION UI
    // ============================================================

    // ============================================================
    // TRI AUTOMATIQUE DES PROXYS PAR PING
    // ============================================================

    function autoSortProxies() {
        var tested = pageConfig.proxies.filter(function (p) {
            return p.lastTest && p.lastTest.ok;
        });

        var failed = pageConfig.proxies.filter(function (p) {
            return !p.lastTest || !p.lastTest.ok;
        });

        tested.sort(function (a, b) {
            return a.lastTest.latency - b.lastTest.latency;
        });

        // Les proxys perso restent en tête, dans l'ordre choisi avec
        // les flèches : le tri par ping ne concerne que les autres.
        var reordered = pageConfig.proxies
            .filter(function (p) { return p.custom; })
            .concat(
                tested.concat(failed).filter(function (p) { return !p.custom; })
            );

        // Évite de sauvegarder/broadcast/logger pour rien quand le
        // tri ne change en fait rien à l'ordre (appelé toutes les
        // minutes par le re-test périodique même sans nouveaux
        // résultats) — ça spammait la console et les Workers.
        var unchanged =
            reordered.length === pageConfig.proxies.length &&
            reordered.every(function (p, i) {
                return p.id === pageConfig.proxies[i].id;
            });

        if (unchanged) {
            return;
        }

        pageConfig.proxies = reordered;

        saveConfig(pageConfig);

        broadcastConfig();

        renderDashboard();

        console.log('[TwitchProxy] Proxys re-triés par ping');
    }

    // ============================================================
    // TEST AUTO AU DÉMARRAGE
    // ============================================================

    async function autoTestOnLoad() {
        if (!proxiesOn() && !proxyAdsOnlyOn()) {
            return;
        }

        if (testInProgress) {
            console.log('[TwitchProxy] Auto-test ignoré : un test est déjà en cours');
            return;
        }

        var channel = getTestChannel();

        if (!channel) {
            console.log('[TwitchProxy] Auto-test ignoré : pas de chaîne détectée');
            return;
        }

        var delay = (pageConfig.cacheDelay || DEFAULT_CACHE_DELAY) * 60 * 1000;
        var now = Date.now();

        var recentTest = pageConfig.proxies.some(function (p) {
            return (
                p.lastTest &&
                p.lastTest.channel === channel &&
                p.lastTest.timestamp &&
                (now - p.lastTest.timestamp) < delay
            );
        });

        if (recentTest) {
            console.log('[TwitchProxy] Auto-test ignoré : résultats récents');
            autoSortProxies();
            return;
        }

        // Les relais en quarantaine ne participent pas à la salve
        // normale ; ils sont simplement re-sondés une fois par heure
        // pour pouvoir en sortir tout seuls.
        var enabled = pageConfig.proxies.filter(function (p) {
            return (
                p.enabled &&
                (!isQuarantined(p) || isQuarantineProbeDue(p))
            );
        });

        if (!enabled.length) {
            return;
        }

        testInProgress = true;

        try {
            console.log('[TwitchProxy] ===== AUTO-TEST DÉMARRAGE =====');

            await runProxyTestRound(enabled, channel, false);

            autoSortProxies();

            renderDashboard();

            console.log('[TwitchProxy] ===== AUTO-TEST TERMINÉ =====');
        } finally {
            testInProgress = false;
        }
    }

    // ============================================================
    // DÉTECTION NAVIGATION SPA (changement de stream sans reload)
    // ============================================================

    var lastKnownChannel = null;

    function handlePossibleChannelChange() {
        if (typeof handleVodRouteNavigation === 'function') {
            handleVodRouteNavigation();
        }
        if (typeof liveVodOnChannelNavigation === 'function') {
            liveVodOnChannelNavigation();
        }

        var channel = getTestChannel();

        if (channel === lastKnownChannel) {
            return;
        }

        var prevChannel = lastKnownChannel;
        lastKnownChannel = channel;

        // Le passé d'une autre chaîne n'a plus rien à faire à
        // l'écran, et son buffer encore moins en mémoire. Partir
        // vers une page sans lecteur compte tout autant : c'est
        // justement là que la RAM restait prise pour rien.
        closeDvr();

        dvrForgetMemory();

        // Si l'utilisateur quitte la page d'une chaîne vers l'accueil ou Parcourir (!channel)
        // alors que le lecteur persistant continue de jouer cette même chaîne en mini-player
        // pendant un blocage de pub VAFT, on conserve impérativement l'overlay sans pub et le muet !
        var continuingAdblockInMiniPlayer = Boolean(
            !channel &&
            prevChannel &&
            typeof spFindMiniPlayerVideo === 'function' &&
            spFindMiniPlayerVideo() &&
            (
                (spAutoplayActive && spAutoplayChannel === prevChannel.toLowerCase()) ||
                (spAd.active && spAd.channel && spAd.channel.toLowerCase() === prevChannel.toLowerCase())
            )
        );

        if (!continuingAdblockInMiniPlayer) {
            spStopAutoplayOverlay(true);
        }

        var livePageCh = typeof expVodGetLivePageChannel === 'function'
            ? expVodGetLivePageChannel()
            : null;
        if (!channel || !livePageCh) {
            if (typeof expVodLiftStartupGate === 'function') {
                expVodLiftStartupGate();
            }
            if (typeof expVodClearHudIdle === 'function') {
                expVodClearHudIdle();
            }
            if (typeof expVodRemoveChatLatencyBadge === 'function') {
                expVodRemoveChatLatencyBadge();
            }
        } else if (typeof expVodAdblockOn === 'function' && expVodAdblockOn()) {
            expVodBeginStartupGate(livePageCh);
        }

        if (continuingAdblockInMiniPlayer) {
            [0, 60, 180, 450].forEach(function (delayMs) {
                setTimeout(function () {
                    if (!spAutoplayActive) return;
                    var mv = typeof spPlaybackVideo === 'function' ? spPlaybackVideo() : null;
                    if (!mv) return;
                    spPositionAutoplayOverlay(mv);
                    if (spAutoplayMutingMain) {
                        dvrSyncVolumeFromPlayer(mv);
                    }
                    if (spBadgeData) {
                        spUpdateBadge(spBadgeData);
                    }
                }, delayMs);
            });
        } else {
            // Pub encore « en cours » sur la chaîne qu'on quitte (stream
            // coupé en pleine pub, départ vers une autre chaîne) : on la clôt ici.
            if (spAd.active) {
                spHandleMessage({ type: 'spAd', channel: spAd.channel, active: false, stripping: false });
            }
            spCurrentAdKey = null;
            spAdBreakState = null;
            spHideBadge();
            spResetStreamStats(channel);
        }
        renderAdblockStats();
        updateActiveProxyDisplay();
        if (dashboardVisible) {
            renderDashboard();
        }
        if (typeof hideSidebarLivePreview === 'function') {
            hideSidebarLivePreview();
        }
        if (typeof bttvHoverCard !== 'undefined' && bttvHoverCard && bttvHoverCard.style.display !== 'none') {
            bttvHoverCard.style.display = 'none';
        }
        if (!channel) {
            if (typeof onBttvChannelChange === 'function') {
                onBttvChannelChange('');
            }
            console.log('[TwitchProxy] Chaîne quittée, mémoire libérée');

            return;
        }

        console.log('[TwitchProxy] Changement de chaîne détecté :', channel);

        if (!(typeof expVodIsStartupGateActive === 'function' && expVodIsStartupGateActive())) {
            spWarmAutoplayForChannel(channel);
        }

        scheduleVolumeRestore(channel, 2800);
        if (typeof onBttvChannelChange === 'function') {
            onBttvChannelChange(channel);
        }

        setTimeout(function () {
            autoTestOnLoad();
        }, 3000);
    }

    (function hookHistoryForNavigation() {
        var originalPushState = history.pushState;
        var originalReplaceState = history.replaceState;

        history.pushState = function (state, title, url) {
            if (
                typeof expVodRaidHookInstalled !== 'undefined' &&
                expVodRaidHookInstalled &&
                typeof expVodTryInterceptRaidUrl === 'function' &&
                expVodTryInterceptRaidUrl(url)
            ) {
                return;
            }
            var result = originalPushState.apply(this, arguments);

            window.dispatchEvent(new Event('tp9-locationchange'));

            return result;
        };

        history.replaceState = function (state, title, url) {
            if (
                typeof expVodRaidHookInstalled !== 'undefined' &&
                expVodRaidHookInstalled &&
                typeof expVodTryInterceptRaidUrl === 'function' &&
                expVodTryInterceptRaidUrl(url)
            ) {
                return;
            }
            var result = originalReplaceState.apply(this, arguments);

            window.dispatchEvent(new Event('tp9-locationchange'));

            return result;
        };

        window.addEventListener('popstate', function () {
            window.dispatchEvent(new Event('tp9-locationchange'));
        });

        window.addEventListener('tp9-locationchange', handlePossibleChannelChange);
    })();

    // ------------------------------------------------------------
    // RACCOURCI CLAVIER
    // ------------------------------------------------------------
    //
    // Alt + P ouvre/ferme le menu. Alt volontairement : Twitch
    // réserve les lettres seules à son lecteur (k, m, f, t, espace),
    // et une combinaison avec Alt ne produit jamais de caractère —
    // le raccourci marche donc même avec le curseur dans le tchat,
    // ce qui est justement le cas le plus fréquent.

    function setupMenuShortcut() {
        document.addEventListener(
            'keydown',
            function (event) {
                if (
                    !event.altKey ||
                    event.ctrlKey ||
                    event.metaKey ||
                    (event.key || '').toLowerCase() !== 'p'
                ) {
                    return;
                }

                // Pas de bouton visible = pas de menu à ouvrir
                // (accueil, page sans lecteur, mini-player).
                if (!dashboardButton || dashboardButton.style.visibility === 'hidden') {
                    return;
                }

                event.preventDefault();

                if (dashboardVisible) {
                    hideDashboard();
                } else {
                    showDashboard();
                }
            },
            true
        );

        // Échap ferme le menu, comme il ferme déjà le dashboard.
        document.addEventListener('keydown', function (event) {
            if (event.key === 'Escape' && dashboardVisible) {
                hideDashboard();
            }
        });
    }

