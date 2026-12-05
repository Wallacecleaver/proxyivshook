    // ============================================================
    // BLOQUEUR DE PUB SANS PROXY (CÔTÉ PAGE)
    // ============================================================
    //
    // Proxys coupés, le Worker redemande la chaîne à Twitch comme un
    // autre lecteur pendant les pubs (voir __sp_ dans le Worker). Il
    // lui faut les en-têtes de la session : on les relève au passage
    // sur les requêtes GQL de Twitch, et c'est la page qui envoie ses
    // demandes de jeton. Elle relance aussi le lecteur après la pub
    // et le débloque quand il tourne en rond. Méthode reprise de
    // TwitchAdSolutions (vaft), réécrite ici.
    function proxiesOn() {
        return pageConfig.proxiesEnabled === true;
    }

    // Proxys gardés pour les seules pubs, uniquement en mode Proxy :
    // en mode Adblock, seul le bloqueur sans proxy (VAFT) est actif.
    function proxyAdsOnlyOn() {
        return proxiesOn() && pageConfig.proxyAdsOnly === true && !scriptIsOff();
    }

    // Lecture directe sur Twitch avec le bloqueur façon vaft : mode
    // Adblock, ou mode Proxy avec « proxys pendant les pubs ».
    function directPlaybackOn() {
        return !proxiesOn() || proxyAdsOnlyOn();
    }

    // Vrai dès que le bloqueur interne VAFT pilote la lecture de la chaîne
    // courante : mode Adblock, « proxys pendant les pubs », OU bascule
    // automatique suite à un refus HTTP 403 de tous les proxys sur ce stream.
    function vaftPlaybackOn() {
        if (scriptIsOff()) return false;
        return directPlaybackOn() || isChannelProxy403(getTestChannel());
    }

    // Mode Swap+ (Ombre continue) : actif uniquement en mode Adblock lorsque
    // l'option est cochée et que le mode VOD Expérimental n'est pas actif.
    function swapPlusOn() {
        if (scriptIsOff() || proxiesOn()) return false;
        return !!pageConfig.swapPlus && !pageConfig.experimentalVodAdblock;
    }

    // Mode Swap normal (double lecteur façon XtraPlus) : actif en mode Adblock
    // lorsque Swap+ et VOD Expérimental sont désactivés.
    function classicSwapOn() {
        if (scriptIsOff() || proxiesOn()) return false;
        return !pageConfig.swapPlus && !pageConfig.experimentalVodAdblock;
    }

    // Chaînes où le jeton principal promu ("embed" en Swap+, "popout" en Swap normal)
    // a été refusé (403 ou forbidden) : mémorisées 30 min pour retomber sur "site".
    var spSwapPlusEmbedFallbackCh = {};
    var spSwapPlusEmbedReloadAt = {};

    function spPrimaryPromoteKey(channel, pType) {
        return String(channel || '').trim().toLowerCase() + ':' + String(pType || 'embed').toLowerCase();
    }

    function spSwapPlusIsEmbedBlocked(channel, pType) {
        if (!channel) return false;
        var key = spPrimaryPromoteKey(channel, pType || (swapPlusOn() ? 'embed' : 'popout'));
        var ts = spSwapPlusEmbedFallbackCh[key];
        return !!(ts && (Date.now() - ts) < 30 * 60 * 1000);
    }

    function spSwapPlusMarkEmbedBlocked(channel, reason, pType) {
        if (!channel) return;
        var chClean = String(channel).trim().toLowerCase();
        var usedType = String(pType || (swapPlusOn() ? 'embed' : 'popout')).toLowerCase();
        var key = spPrimaryPromoteKey(chClean, usedType);
        var wasBlocked = !!(spSwapPlusEmbedFallbackCh[key] && (Date.now() - spSwapPlusEmbedFallbackCh[key]) < 30 * 60 * 1000);
        spSwapPlusEmbedFallbackCh[key] = Date.now();
        if (!wasBlocked) {
            var label = usedType === 'embed' ? 'Swap+' : 'Swap';
            logEvent('info', '🛡️ ' + label + ' : lecteur principal ' + usedType + ' refusé sur ' + chClean + (reason ? ' (' + reason + ')' : '') + ' → repli automatique sur site');
        }
    }

    var SP_CLIENT_ID = 'kimne78kx3ncx6brgo4mv6wki5h1ko';
    var SP_ANDROID_CLIENT_ID = 'kd1unb4b3q4t58fwlpcbzcbnm76a8fp';
    var SP_HEADER_NAMES = [
        'Client-ID',
        'Authorization',
        'Client-Integrity',
        'Client-Version',
        'Client-Session-Id'
    ];
    var spHeaders = {};
    var spDeviceId = null;
    var spNativeFetch = window.fetch;
    var spAd = { active: false, stripping: false, searching: false, channel: null, lastUpdateAt: 0 };
    var spBadge = null;
    var spParts = null;
    var spBuffer = {
        path: null,
        started: false,
        position: 0,
        buffered: 0,
        duration: 0,
        time: null,
        same: 0,
        deadTicks: 0,
        rebufferTicks: 0,
        lastFix: 0
    };

    function spHeaderOf(headers, name) {
        if (!headers) {
            return null;
        }
        try {
            if (typeof headers.get === 'function') {
                return headers.get(name);
            }
            var lower = name.toLowerCase();
            for (var key in headers) {
                if (key.toLowerCase() === lower && typeof headers[key] === 'string') {
                    return headers[key];
                }
            }
        } catch (e) {}
        return null;
    }

    function spNoteHeaders(headers) {
        var deviceId =
            spHeaderOf(headers, 'X-Device-Id') ||
            spHeaderOf(headers, 'Device-ID');
        if (deviceId) {
            spDeviceId = deviceId;
        }
        SP_HEADER_NAMES.forEach(function (name) {
            var value = spHeaderOf(headers, name);
            if (value) {
                spHeaders[name] = value;
            }
        });
    }

    // Proxys coupés (aligné sur ExoPlayerService.kt d'XtraPlus) :
    // - les jetons de la petite fenêtre picture-by-picture au-dessus du tchat sont annulés ;
    // - en mode Swap+, le jeton principal "site" est demandé en "embed" (repli auto sur "site") ;
    // - en mode Swap normal, le jeton principal "site" est demandé en "popout" (moins de pubs
    //   que "site" tout en gardant le 2K/4K HEVC natif, avec repli auto sur "site" si refusé).
    function spRewriteTokenBody(body, metaOut) {
        if (body.indexOf('PlaybackAccessToken') < 0) {
            return body;
        }
        var targetPrimaryType = swapPlusOn() ? 'embed' : (classicSwapOn() ? 'popout' : null);
        if (!targetPrimaryType && body.indexOf('picture-by-picture') < 0) {
            return body;
        }
        function maybePromotePrimary(entry) {
            if (!targetPrimaryType || !entry || !entry.variables) return entry;
            var vars = entry.variables;
            var pType = vars.playerType;
            var isLiveReq = vars.isLive === true || (vars.login && !vars.isVod);
            if (!isLiveReq || (pType && pType !== 'site')) return entry;
            var login = String(vars.login || '').trim().toLowerCase();
            if (!login || login === 'tp9proxydashboard' || spSwapPlusIsEmbedBlocked(login, targetPrimaryType)) return entry;
            if (metaOut) {
                metaOut.promotedType = targetPrimaryType;
                if (Array.isArray(metaOut.embedChannels) && metaOut.embedChannels.indexOf(login) < 0) {
                    metaOut.embedChannels.push(login);
                }
            }
            return Object.assign({}, entry, {
                variables: Object.assign({}, vars, { playerType: targetPrimaryType })
            });
        }
        try {
            var parsed = JSON.parse(body);
            if (Array.isArray(parsed)) {
                if (parsed.length === 1) {
                    var single = parsed[0];
                    var singleType = single && single.variables && single.variables.playerType;
                    if (singleType === 'picture-by-picture') {
                        return '';
                    }
                }
                var outArr = [];
                var changedArr = false;
                var nonPbpCount = 0;
                for (var i = 0; i < parsed.length; i++) {
                    var entry = parsed[i];
                    var pType = entry && entry.variables && entry.variables.playerType;
                    if (pType === 'picture-by-picture') {
                        // Dans un lot GraphQL multi-opérations d'Apollo, retirer un élément
                        // décale les indices de réponse et fait échouer les opérations suivantes :
                        // on neutralise login="" à la même position pour préserver l'alignement 1:1.
                        entry = Object.assign({}, entry, {
                            variables: Object.assign({}, entry.variables, { login: '', playerType: 'embed' })
                        });
                        changedArr = true;
                        outArr.push(entry);
                        continue;
                    }
                    var nextEntry = maybePromotePrimary(entry);
                    if (nextEntry !== entry) {
                        changedArr = true;
                    }
                    nonPbpCount++;
                    outArr.push(nextEntry);
                }
                if (!nonPbpCount) return '';
                return changedArr ? JSON.stringify(outArr) : body;
            }
            if (parsed && parsed.variables && parsed.variables.playerType === 'picture-by-picture') {
                return '';
            }
            var nextSingle = maybePromotePrimary(parsed);
            if (nextSingle !== parsed) {
                return JSON.stringify(nextSingle);
            }
            return body;
        } catch (e) {
            if (body.indexOf('picture-by-picture') >= 0) {
                return '';
            }
            return body;
        }
    }

    // ============================================================
    // BLOCAGE RÉSEAU / SCRIPT / IFRAME EN AMONT FAÇON UBLOCK ORIGIN
    // ============================================================
    // Réplique exactement l'approche d'uBlock Origin (EasyList + uAssets) :
    // bloque avant tout chargement les SDK et enchères publicitaires (apstag.js,
    // amazon-adsystem.com, edge.ads.twitch.tv, Google IMA imasdk.googleapis.com,
    // doubleclick, googlesyndication, flashtalking, moatads, vidéos m.media-amazon.com)
    // et neutralise FetchAdsService_FetchAds pour qu'aucune pub latérale (SDA) ne se
    // charge ni ne mette jamais le lecteur en pause.
    var AD_NETWORK_BLOCK_RE = /^(?:https?:)?\/\/(?:[a-z0-9-]+\.)*(?:amazon-adsystem\.com|edge\.ads\.twitch\.tv|imasdk\.googleapis\.com|(?:securepubads|pubads|googleads)\.g\.doubleclick\.net|googlesyndication\.com|flashtalking\.com|moatads\.com)(?:\/|$|[?#])|^(?:https?:)?\/\/m\.media-amazon\.com\/images\/[^?#]*\.(?:mp4|webm|m4v)(?:[?#]|$)/i;
    var AMAZON_ADBLOCK_PROBE_RE = /^https?:\/\/s\.amazon-adsystem\.com\/?$/i;

    function isBlockedAdNetworkUrl(rawUrl) {
        if (!rawUrl || typeof rawUrl !== 'string') return false;
        var u = rawUrl.trim();
        if (!u) return false;
        if (u.indexOf('//') === 0 || u.indexOf('http://') === 0 || u.indexOf('https://') === 0) {
            return AD_NETWORK_BLOCK_RE.test(u);
        }
        try {
            var resolved = new URL(u, window.location.href).href;
            return AD_NETWORK_BLOCK_RE.test(resolved);
        } catch (e) {
            return false;
        }
    }

    function interceptGqlFetchAdsRequest(bodyStr) {
        if (!bodyStr || typeof bodyStr !== 'string' || bodyStr.indexOf('FetchAdsService_FetchAds') < 0) {
            return null;
        }
        try {
            var parsed = JSON.parse(bodyStr);
            if (!Array.isArray(parsed)) {
                if (parsed && parsed.operationName === 'FetchAdsService_FetchAds') {
                    return {
                        immediateResponse: new Response('{"data":{"fetchAds":null}}', {
                            status: 200,
                            headers: { 'Content-Type': 'application/json' }
                        }),
                        batchIndices: null
                    };
                }
                return null;
            }
            var indices = [];
            for (var i = 0; i < parsed.length; i++) {
                if (parsed[i] && parsed[i].operationName === 'FetchAdsService_FetchAds') {
                    indices.push(i);
                }
            }
            if (!indices.length) return null;
            if (indices.length === parsed.length) {
                var emptyBatch = [];
                for (var j = 0; j < parsed.length; j++) {
                    emptyBatch.push({ data: { fetchAds: null } });
                }
                return {
                    immediateResponse: new Response(JSON.stringify(emptyBatch), {
                        status: 200,
                        headers: { 'Content-Type': 'application/json' }
                    }),
                    batchIndices: null
                };
            }
            return { immediateResponse: null, batchIndices: indices };
        } catch (e) {
            return null;
        }
    }

    // ============================================================
    // EXCLURE LES LIVES DE « REPRENDRE LA LECTURE » (ANTI-VOD LIVE)
    // ============================================================
    // Inspiré de TvVodHistorySync (XtraPlus) et renforcé côté réseau :
    // 1. Bloque en amont toute mutation UpdateUserViewedVideo émise
    //    pendant un live (hors /videos/...), sans jamais toucher aux
    //    VOD ouvertes manuellement sur /videos/<id>.
    // 2. Mémorise les sessions live regardées (chaîne, début, archive)
    //    et filtre immédiatement les réponses « Reprendre la lecture »
    //    (viewedVideos / personalSections continue_watching) pour les
    //    archives de lives en cours ou regardés.
    // 3. Remet à zéro (position: 0 via updateUserViewedVideo) la VOD
    //    d'archive du live côté serveur Twitch à la sortie du stream
    //    et lors des chargements d'historique, nettoyant aussi XtraPlus
    //    et l'application mobile.
    var LIVE_VOD_SESSIONS_KEY = 'tp9_live_vod_sessions_v1';
    var LIVE_VOD_EXPLICIT_KEY = 'tp9_explicit_vods_v1';
    var LIVE_VOD_MAX_SESSIONS = 80;
    var LIVE_VOD_MAX_EXPLICIT = 150;
    var LIVE_VOD_SESSION_MAX_AGE_MS = 7 * 24 * 3600 * 1000;
    var LIVE_VOD_STREAM_MATCH_WINDOW_MS = 20 * 60 * 1000;
    var LIVE_VOD_RESET_COOLDOWN_MS = 12 * 1000;

    var liveVodSessionsCache = null;
    var liveVodExplicitCache = null;
    var liveVodLastFlushAt = 0;
    var liveVodCachedUserId = null;
    var liveVodUserIdPromise = null;
    var liveVodLastResetByVideo = Object.create(null);
    var liveVodLookupInFlight = Object.create(null);
    var liveVodDelayedTimers = Object.create(null);
    var liveVodCurrentChannel = null;
    var liveVodCurrentEnteredAt = 0;

    function liveVodResumeBlockOn() {
        return !scriptIsOff() && !!(typeof pageConfig !== 'undefined' && pageConfig && pageConfig.noLiveVodResume);
    }

    function liveVodParseIsoMs(iso) {
        if (!iso || typeof iso !== 'string') return 0;
        var t = Date.parse(iso);
        return Number.isFinite(t) && t > 0 ? t : 0;
    }

    function liveVodIsNumericId(id) {
        return typeof id === 'string' && /^\d+$/.test(id.trim());
    }

    function liveVodLoadExplicitMap() {
        if (liveVodExplicitCache) return liveVodExplicitCache;
        var out = Object.create(null);
        try {
            var raw = localStorage.getItem(LIVE_VOD_EXPLICIT_KEY);
            if (raw) {
                var parsed = JSON.parse(raw);
                if (parsed && typeof parsed === 'object') {
                    Object.keys(parsed).forEach(function (k) {
                        var ts = Number(parsed[k]);
                        if (liveVodIsNumericId(k) && Number.isFinite(ts) && ts > 0) {
                            out[k] = ts;
                        }
                    });
                }
            }
        } catch (e) {}
        liveVodExplicitCache = out;
        return out;
    }

    function liveVodSaveExplicitMap(map) {
        try {
            var pairs = Object.keys(map).map(function (k) {
                return [k, map[k]];
            });
            pairs.sort(function (a, b) { return b[1] - a[1]; });
            var trimmed = {};
            var nextCache = Object.create(null);
            for (var i = 0; i < pairs.length && i < LIVE_VOD_MAX_EXPLICIT; i++) {
                trimmed[pairs[i][0]] = pairs[i][1];
                nextCache[pairs[i][0]] = pairs[i][1];
            }
            liveVodExplicitCache = nextCache;
            localStorage.setItem(LIVE_VOD_EXPLICIT_KEY, JSON.stringify(trimmed));
        } catch (e) {}
    }

    function liveVodMarkExplicitOpened(videoId, atMs) {
        var clean = String(videoId || '').trim();
        if (!liveVodIsNumericId(clean)) return;
        var map = liveVodLoadExplicitMap();
        var now = typeof atMs === 'number' && atMs > 0 ? atMs : Date.now();
        var prev = map[clean];
        map[clean] = prev && prev > 0 ? Math.min(prev, now) : now;
        liveVodSaveExplicitMap(map);
        if (liveVodDelayedTimers[clean]) {
            clearTimeout(liveVodDelayedTimers[clean]);
            delete liveVodDelayedTimers[clean];
        }
    }

    function liveVodIsExplicitOpened(videoId) {
        var clean = String(videoId || '').trim();
        if (!liveVodIsNumericId(clean)) return false;
        var map = liveVodLoadExplicitMap();
        return !!map[clean];
    }

    function liveVodLoadSessions() {
        if (liveVodSessionsCache) return liveVodSessionsCache;
        var list = [];
        var now = Date.now();
        try {
            var raw = localStorage.getItem(LIVE_VOD_SESSIONS_KEY);
            if (raw) {
                var arr = JSON.parse(raw);
                if (Array.isArray(arr)) {
                    for (var i = 0; i < arr.length; i++) {
                        var o = arr[i];
                        if (!o || typeof o !== 'object') continue;
                        var login = String(o.l || '').trim().toLowerCase();
                        var cid = o.c ? String(o.c).trim() : null;
                        var aid = o.v && liveVodIsNumericId(String(o.v)) ? String(o.v).trim() : null;
                        if (!login && !cid && !aid) continue;
                        var opened = Number(o.o) || 0;
                        var seen = Number(o.u) || opened;
                        if (opened <= 0 && seen <= 0) continue;
                        var lastSeen = Math.max(opened, seen);
                        if (now - lastSeen > LIVE_VOD_SESSION_MAX_AGE_MS) continue;
                        list.push({
                            channelId: cid || null,
                            channelLogin: login,
                            streamId: o.s ? String(o.s).trim() : null,
                            streamStartMs: Number(o.st) || 0,
                            openedAtMs: opened > 0 ? opened : lastSeen,
                            lastSeenAtMs: lastSeen,
                            archiveVideoId: aid
                        });
                    }
                }
            }
        } catch (e) {}
        list.sort(function (a, b) { return b.lastSeenAtMs - a.lastSeenAtMs; });
        if (list.length > LIVE_VOD_MAX_SESSIONS) {
            list = list.slice(0, LIVE_VOD_MAX_SESSIONS);
        }
        liveVodSessionsCache = list;
        return list;
    }

    function liveVodSaveSessions(sessions) {
        try {
            var sorted = sessions.slice().sort(function (a, b) {
                return b.lastSeenAtMs - a.lastSeenAtMs;
            }).slice(0, LIVE_VOD_MAX_SESSIONS);
            liveVodSessionsCache = sorted;
            var compact = sorted.map(function (s) {
                var o = { o: s.openedAtMs, u: s.lastSeenAtMs };
                if (s.channelId) o.c = s.channelId;
                if (s.channelLogin) o.l = s.channelLogin;
                if (s.streamId) o.s = s.streamId;
                if (s.streamStartMs > 0) o.st = s.streamStartMs;
                if (s.archiveVideoId) o.v = s.archiveVideoId;
                return o;
            });
            localStorage.setItem(LIVE_VOD_SESSIONS_KEY, JSON.stringify(compact));
            liveVodLastFlushAt = Date.now();
        } catch (e) {}
    }

    function liveVodRecordSession(info) {
        if (!liveVodResumeBlockOn() || !info) return null;
        var cleanCid = info.channelId ? String(info.channelId).trim() : null;
        var cleanLogin = info.channelLogin ? String(info.channelLogin).trim().toLowerCase() : '';
        var cleanSid = info.streamId ? String(info.streamId).trim() : null;
        var rawVid = info.archiveVideoId ? String(info.archiveVideoId).trim() : '';
        var cleanVid = liveVodIsNumericId(rawVid) ? rawVid : null;
        if (!cleanCid && !cleanLogin && !cleanVid) return null;

        var startMs = typeof info.streamStartMs === 'number' && Number.isFinite(info.streamStartMs) && info.streamStartMs > 0
            ? info.streamStartMs
            : liveVodParseIsoMs(info.streamCreatedAt);
        var now = Date.now();
        var touchTimestamp = info.touchTimestamp !== false;
        var forcePersist = info.forcePersist !== false;
        var sessions = liveVodLoadSessions();

        var idx = -1;
        for (var i = 0; i < sessions.length; i++) {
            var s = sessions[i];
            if (cleanVid && s.archiveVideoId === cleanVid) { idx = i; break; }
            if (cleanSid && s.streamId === cleanSid) { idx = i; break; }
            var sameCh = (cleanCid && s.channelId === cleanCid) || (cleanLogin && s.channelLogin === cleanLogin);
            if (sameCh) {
                if (startMs > 0 && s.streamStartMs > 0) {
                    if (Math.abs(startMs - s.streamStartMs) <= LIVE_VOD_STREAM_MATCH_WINDOW_MS) {
                        idx = i;
                        break;
                    }
                } else if (now - s.lastSeenAtMs <= 45 * 60 * 1000) {
                    idx = i;
                    break;
                }
            }
        }

        var enriched = false;
        var entry;
        if (idx >= 0) {
            var prev = sessions[idx];
            var mCid = cleanCid || prev.channelId;
            var mLogin = cleanLogin || prev.channelLogin;
            var mSid = cleanSid || prev.streamId;
            var mStart = startMs > 0 ? startMs : prev.streamStartMs;
            var mVid = cleanVid || prev.archiveVideoId;
            enriched = (mCid !== prev.channelId || mLogin !== prev.channelLogin || mSid !== prev.streamId || mStart !== prev.streamStartMs || mVid !== prev.archiveVideoId);
            entry = {
                channelId: mCid,
                channelLogin: mLogin,
                streamId: mSid,
                streamStartMs: mStart,
                openedAtMs: touchTimestamp ? Math.min(prev.openedAtMs, now) : prev.openedAtMs,
                lastSeenAtMs: touchTimestamp ? Math.max(prev.lastSeenAtMs, now) : prev.lastSeenAtMs,
                archiveVideoId: mVid
            };
            sessions.splice(idx, 1);
            sessions.unshift(entry);
        } else {
            enriched = true;
            entry = {
                channelId: cleanCid,
                channelLogin: cleanLogin,
                streamId: cleanSid,
                streamStartMs: startMs,
                openedAtMs: now,
                lastSeenAtMs: now,
                archiveVideoId: cleanVid
            };
            sessions.unshift(entry);
            if (sessions.length > LIVE_VOD_MAX_SESSIONS) {
                sessions.length = LIVE_VOD_MAX_SESSIONS;
            }
        }

        if (forcePersist || enriched || (now - liveVodLastFlushAt >= 60 * 1000)) {
            liveVodSaveSessions(sessions);
        }
        return entry;
    }

    function liveVodNoteDvrCache(channel, cacheEntry) {
        if (!liveVodResumeBlockOn() || !channel || !cacheEntry) return;
        var cleanCh = String(channel).trim().toLowerCase();
        var activeLive = typeof expVodGetLivePageChannel === 'function' ? expVodGetLivePageChannel() : null;
        if (!activeLive || activeLive !== cleanCh) return;
        liveVodRecordSession({
            channelLogin: cleanCh,
            channelId: cacheEntry.channelId || null,
            streamId: cacheEntry.streamId || null,
            streamStartMs: Number.isFinite(cacheEntry.startWall) ? cacheEntry.startWall : 0,
            archiveVideoId: cacheEntry.id || null,
            forcePersist: true
        });
    }

    function liveVodIsOngoingRecording(video) {
        if (!video || typeof video !== 'object') return false;
        var vid = video.id ? String(video.id).trim() : '';
        var thumb = String(video.previewThumbnailURL || video.thumbnailURL || '');
        if (thumb && thumb.indexOf('404_processing') >= 0) return true;
        var st = String(video.status || '').trim();
        if (st && st.toUpperCase() !== 'RECORDED') return true;
        var ownerStream = video.owner && video.owner.stream;
        if (ownerStream && typeof ownerStream === 'object') {
            var archId = ownerStream.archiveVideo && ownerStream.archiveVideo.id
                ? String(ownerStream.archiveVideo.id).trim()
                : '';
            if (archId && vid && archId === vid) return true;
            var vStart = liveVodParseIsoMs(video.createdAt || video.publishedAt);
            var sStart = liveVodParseIsoMs(ownerStream.createdAt);
            if (vStart > 0 && sStart > 0 && Math.abs(vStart - sStart) <= LIVE_VOD_STREAM_MATCH_WINDOW_MS) {
                return true;
            }
        }
        return false;
    }

    function liveVodFindMatchingSession(video) {
        if (!video || typeof video !== 'object') return null;
        var sessions = liveVodLoadSessions();
        if (!sessions.length) return null;
        var vid = video.id ? String(video.id).trim() : '';
        if (vid) {
            for (var i = 0; i < sessions.length; i++) {
                if (sessions[i].archiveVideoId && sessions[i].archiveVideoId === vid) {
                    return sessions[i];
                }
            }
        }
        var bType = String(video.broadcastType || '').trim();
        if (bType && bType.toUpperCase() !== 'ARCHIVE') {
            return null;
        }
        var owner = video.owner && typeof video.owner === 'object' ? video.owner : null;
        var cid = owner && owner.id ? String(owner.id).trim() : null;
        var login = owner && owner.login ? String(owner.login).trim().toLowerCase() : '';
        if (!cid && !login) return null;

        var vStart = liveVodParseIsoMs(video.createdAt || video.publishedAt);
        if (vStart <= 0) return null;
        var durSec = Number(video.lengthSeconds) || 0;
        var vEnd = durSec > 0 ? vStart + durSec * 1000 : Number.MAX_SAFE_INTEGER;

        for (var j = 0; j < sessions.length; j++) {
            var s = sessions[j];
            var sameCh = (cid && s.channelId === cid) || (login && s.channelLogin && s.channelLogin === login);
            if (!sameCh) continue;
            if (s.streamStartMs > 0 && Math.abs(vStart - s.streamStartMs) <= LIVE_VOD_STREAM_MATCH_WINDOW_MS) {
                return s;
            }
            if (
                vStart <= s.lastSeenAtMs + 3 * 60 * 1000 &&
                vEnd >= s.openedAtMs - 3 * 60 * 1000 &&
                (s.openedAtMs - vStart) <= 48 * 3600 * 1000
            ) {
                return s;
            }
        }
        return null;
    }

    function liveVodShouldExcludeVideo(video) {
        if (!video || typeof video !== 'object') return false;
        var vid = video.id ? String(video.id).trim() : '';
        if (!liveVodIsNumericId(vid)) return false;
        if (liveVodIsExplicitOpened(vid)) return false;

        if (liveVodIsOngoingRecording(video)) {
            return true;
        }
        var matched = liveVodFindMatchingSession(video);
        if (!matched) return false;

        var vh = video.self && video.self.viewingHistory;
        var updatedMs = vh && vh.updatedAt ? liveVodParseIsoMs(vh.updatedAt) : 0;
        // Si la VOD a été regardée plus tard sur un autre appareil (> 10 min après la fin du live), on la conserve.
        if (updatedMs > 0 && updatedMs > matched.lastSeenAtMs + 10 * 60 * 1000) {
            return false;
        }
        if (matched.archiveVideoId !== vid) {
            var owner = video.owner || {};
            liveVodRecordSession({
                channelId: owner.id || matched.channelId,
                channelLogin: owner.login || matched.channelLogin,
                streamId: matched.streamId,
                streamCreatedAt: video.createdAt || video.publishedAt,
                archiveVideoId: vid,
                touchTimestamp: false,
                forcePersist: true
            });
        }
        return true;
    }

    function liveVodGetSyncUserId() {
        if (liveVodCachedUserId) return liveVodCachedUserId;
        var parsed = typeof readTwitchStoredUser === 'function' ? readTwitchStoredUser() : null;
        if (!parsed) {
            try {
                var raw = localStorage.getItem('twilight.user');
                parsed = raw ? JSON.parse(raw) : null;
            } catch (e) {}
        }
        if (parsed && parsed.id && liveVodIsNumericId(String(parsed.id))) {
            liveVodCachedUserId = String(parsed.id).trim();
            return liveVodCachedUserId;
        }
        return null;
    }

    function liveVodResolveUserId() {
        var syncId = liveVodGetSyncUserId();
        if (syncId) return Promise.resolve(syncId);
        if (liveVodUserIdPromise) return liveVodUserIdPromise;
        if (typeof getTwitchAuthHeaderFallback === 'function' && !getTwitchAuthHeaderFallback()) {
            return Promise.resolve(null);
        }
        liveVodUserIdPromise = (typeof sendAuthenticatedTwitchGql === 'function'
            ? sendAuthenticatedTwitchGql({ query: 'query { currentUser { id } }' })
            : Promise.resolve(null)
        ).then(function (json) {
            var root = Array.isArray(json) ? json[0] : json;
            var uid = root && root.data && root.data.currentUser && root.data.currentUser.id
                ? String(root.data.currentUser.id).trim()
                : null;
            if (uid && liveVodIsNumericId(uid)) {
                liveVodCachedUserId = uid;
                return uid;
            }
            return null;
        }).catch(function () {
            return null;
        }).finally(function () {
            liveVodUserIdPromise = null;
        });
        return liveVodUserIdPromise;
    }

    function liveVodBuildAuthHeaders() {
        var authHeader = typeof getTwitchAuthHeaderFallback === 'function' ? getTwitchAuthHeaderFallback() : null;
        if (!authHeader) return null;
        var devId = typeof getTwitchDeviceIdFallback === 'function' ? getTwitchDeviceIdFallback() : null;
        var headers = {
            'Content-Type': 'text/plain;charset=UTF-8',
            'Client-ID': (spHeaders && spHeaders['Client-ID']) || SP_CLIENT_ID
        };
        headers['Authorization'] = authHeader;
        if (devId) headers['X-Device-Id'] = devId;
        SP_HEADER_NAMES.forEach(function (name) {
            if (spHeaders && spHeaders[name]) headers[name] = spHeaders[name];
        });
        return headers;
    }

    function liveVodResetOnTwitch(videoId, channelHint, opts) {
        if (!liveVodResumeBlockOn()) return Promise.resolve(false);
        var cleanId = String(videoId || '').trim();
        if (!liveVodIsNumericId(cleanId)) return Promise.resolve(false);
        if (liveVodIsExplicitOpened(cleanId)) return Promise.resolve(false);

        var options = opts || {};
        var now = Date.now();
        var lastAt = liveVodLastResetByVideo[cleanId] || 0;
        if (!options.force && (now - lastAt) < LIVE_VOD_RESET_COOLDOWN_MS) {
            return Promise.resolve(false);
        }

        var headers = liveVodBuildAuthHeaders();
        if (!headers) return Promise.resolve(false);

        function sendReset(userId) {
            if (!userId || liveVodIsExplicitOpened(cleanId)) return Promise.resolve(false);
            liveVodLastResetByVideo[cleanId] = Date.now();
            var payload = JSON.stringify({
                operationName: 'TwitchGuardResetLiveVodHistory',
                query: 'mutation TwitchGuardResetLiveVodHistory($input: UpdateUserViewedVideoInput!) { updateUserViewedVideo(input: $input) { video { id } } }',
                variables: {
                    input: {
                        userID: userId,
                        videoID: cleanId,
                        position: 0,
                        videoType: 'VOD'
                    }
                }
            });
            var fetchOpts = {
                method: 'POST',
                headers: headers,
                body: payload
            };
            if (options.keepalive) {
                fetchOpts.keepalive = true;
            }
            var req;
            try {
                req = spNativeFetch('https://gql.twitch.tv/gql', fetchOpts);
            } catch (eKa) {
                delete fetchOpts.keepalive;
                req = spNativeFetch('https://gql.twitch.tv/gql', fetchOpts);
            }
            return req.then(function (r) {
                return r && r.ok ? r.json().catch(function () { return null; }) : null;
            }).then(function (data) {
                var root = Array.isArray(data) ? data[0] : data;
                var ok = !!(root && root.data && root.data.updateUserViewedVideo && !(root.errors && root.errors.length));
                if (ok && typeof logEvent === 'function' && pageConfig && pageConfig.detailedLogs) {
                    logEvent('info', '🧹 Historique VOD live nettoyé : ' + (channelHint ? channelHint + ' · ' : '') + 'VOD ' + cleanId + ' retirée de « Reprendre la lecture »');
                }
                return ok;
            }).catch(function () {
                return false;
            });
        }

        if (options.keepalive) {
            var syncUid = liveVodGetSyncUserId();
            return syncUid ? sendReset(syncUid) : Promise.resolve(false);
        }
        return liveVodResolveUserId().then(sendReset);
    }

    function liveVodResolveAndResetChannel(channelLogin, sessionSnapshot, opts) {
        if (!liveVodResumeBlockOn() || !channelLogin) return;
        var cleanCh = String(channelLogin).trim().toLowerCase();
        var options = opts || {};

        var knownVid = (sessionSnapshot && sessionSnapshot.archiveVideoId) || null;
        if (!knownVid && typeof dvrVodCache !== 'undefined' && dvrVodCache && dvrVodCache[cleanCh]) {
            var dvrId = dvrVodCache[cleanCh].id;
            if (dvrId && liveVodIsNumericId(String(dvrId))) {
                knownVid = String(dvrId);
            }
        }
        if (!knownVid) {
            var sessions = liveVodLoadSessions();
            for (var i = 0; i < sessions.length; i++) {
                if (sessions[i].channelLogin === cleanCh && sessions[i].archiveVideoId) {
                    knownVid = sessions[i].archiveVideoId;
                    break;
                }
            }
        }

        function scheduleReset(vid) {
            if (!vid || !liveVodIsNumericId(vid) || liveVodIsExplicitOpened(vid)) return;
            liveVodResetOnTwitch(vid, cleanCh, options);
            // Second passage différé (+7 s) au cas où Twitch enregistre la dernière
            // position de visionnage quelques secondes après la fermeture du flux.
            if (!options.keepalive) {
                if (liveVodDelayedTimers[vid]) {
                    clearTimeout(liveVodDelayedTimers[vid]);
                }
                liveVodDelayedTimers[vid] = setTimeout(function () {
                    delete liveVodDelayedTimers[vid];
                    if (!liveVodResumeBlockOn() || liveVodIsExplicitOpened(vid)) return;
                    var curLive = typeof expVodGetLivePageChannel === 'function' ? expVodGetLivePageChannel() : null;
                    if (curLive === cleanCh) return;
                    liveVodResetOnTwitch(vid, cleanCh, { force: true });
                }, 7000);
            }
        }

        if (knownVid) {
            scheduleReset(knownVid);
            return;
        }
        if (options.keepalive || liveVodLookupInFlight[cleanCh]) return;
        liveVodLookupInFlight[cleanCh] = true;

        var headers = liveVodBuildAuthHeaders() || {
            'Content-Type': 'text/plain;charset=UTF-8',
            'Client-ID': SP_CLIENT_ID
        };
        spNativeFetch('https://gql.twitch.tv/gql', {
            method: 'POST',
            headers: headers,
            body: JSON.stringify({
                query: 'query($login:String!){user(login:$login){id login stream{id createdAt archiveVideo{id}} videos(first:1,type:ARCHIVE,sort:TIME){edges{node{id createdAt status broadcastType}}}}}',
                variables: { login: cleanCh }
            })
        }).then(function (r) {
            return r && r.ok ? r.json().catch(function () { return null; }) : null;
        }).then(function (json) {
            var root = Array.isArray(json) ? json[0] : json;
            var user = root && root.data && root.data.user;
            if (!user) return;
            var stream = user.stream;
            var resolvedVid = stream && stream.archiveVideo && stream.archiveVideo.id
                ? String(stream.archiveVideo.id).trim()
                : null;
            var streamStartIso = stream && stream.createdAt ? stream.createdAt : null;
            if (!resolvedVid) {
                var edge = user.videos && user.videos.edges && user.videos.edges[0];
                var node = edge && edge.node;
                if (node && node.id && liveVodIsNumericId(String(node.id))) {
                    var nodeStart = liveVodParseIsoMs(node.createdAt);
                    var refMs = (sessionSnapshot && sessionSnapshot.openedAtMs) || Date.now();
                    if (
                        (node.status && String(node.status).toUpperCase() !== 'RECORDED') ||
                        (nodeStart > 0 && Math.abs(refMs - nodeStart) <= 18 * 3600 * 1000)
                    ) {
                        resolvedVid = String(node.id).trim();
                        if (!streamStartIso && node.createdAt) streamStartIso = node.createdAt;
                    }
                }
            }
            if (resolvedVid && liveVodIsNumericId(resolvedVid)) {
                liveVodRecordSession({
                    channelId: user.id || null,
                    channelLogin: cleanCh,
                    streamId: stream && stream.id ? String(stream.id) : null,
                    streamCreatedAt: streamStartIso,
                    archiveVideoId: resolvedVid,
                    touchTimestamp: false,
                    forcePersist: true
                });
                scheduleReset(resolvedVid);
            }
        }).catch(function () {}).finally(function () {
            delete liveVodLookupInFlight[cleanCh];
        });
    }

    function liveVodOnChannelNavigation(prevChannel, nextChannel) {
        var curVod = typeof getCurrentVodRouteId === 'function' ? getCurrentVodRouteId() : null;
        if (curVod) {
            liveVodMarkExplicitOpened(curVod);
        }
        var nextLive = typeof expVodGetLivePageChannel === 'function' ? expVodGetLivePageChannel() : null;
        if (nextLive === liveVodCurrentChannel) {
            return;
        }
        var prevLive = liveVodCurrentChannel || (prevChannel ? String(prevChannel).trim().toLowerCase() : null);

        if (prevLive && prevLive !== nextLive) {
            var prevWatchedMs = liveVodCurrentEnteredAt > 0 ? (Date.now() - liveVodCurrentEnteredAt) : 0;
            if (liveVodResumeBlockOn() && (prevWatchedMs >= 3000 || liveVodCurrentChannel === prevLive)) {
                var sessions = liveVodLoadSessions();
                var snap = null;
                for (var i = 0; i < sessions.length; i++) {
                    if (sessions[i].channelLogin === prevLive) { snap = sessions[i]; break; }
                }
                liveVodResolveAndResetChannel(prevLive, snap, { keepalive: false });
            }
        }

        if (nextLive) {
            liveVodCurrentChannel = nextLive;
            liveVodCurrentEnteredAt = Date.now();
            if (liveVodResumeBlockOn()) {
                var dvrInfo = (typeof dvrVodCache !== 'undefined' && dvrVodCache && dvrVodCache[nextLive]) || null;
                liveVodRecordSession({
                    channelLogin: nextLive,
                    channelId: dvrInfo && dvrInfo.channelId ? dvrInfo.channelId : null,
                    streamId: dvrInfo && dvrInfo.streamId ? dvrInfo.streamId : null,
                    streamStartMs: dvrInfo && Number.isFinite(dvrInfo.startWall) ? dvrInfo.startWall : 0,
                    archiveVideoId: dvrInfo && dvrInfo.id ? dvrInfo.id : null,
                    forcePersist: true
                });
            }
        } else {
            liveVodCurrentChannel = null;
            liveVodCurrentEnteredAt = 0;
        }
    }

    function liveVodIsViewedVideoMutationOp(op) {
        if (!op || typeof op !== 'object') return false;
        var opName = String(op.operationName || '');
        if (opName === 'TwitchGuardResetLiveVodHistory') return false;
        if (/UpdateUserViewedVideo|SetUserViewedVideo|SaveUserViewedVideo/i.test(opName)) return true;
        if (typeof op.query === 'string' && op.query.indexOf('updateUserViewedVideo') >= 0) return true;
        return false;
    }

    function liveVodExtractMutationMeta(op) {
        var vars = op && op.variables && typeof op.variables === 'object' ? op.variables : null;
        if (!vars) return null;
        var input = vars.input && typeof vars.input === 'object' ? vars.input : vars;
        var vid = input.videoID || input.videoId || vars.videoID || vars.videoId || input.id || vars.id || '';
        vid = String(vid || '').trim();
        var posRaw = input.position !== undefined ? input.position : vars.position;
        var posNum = Number(posRaw);
        var vType = input.videoType || vars.videoType || '';
        return {
            videoId: vid,
            position: Number.isFinite(posNum) ? posNum : null,
            videoType: String(vType || ''),
            hasInputObj: !!(vars.input && typeof vars.input === 'object')
        };
    }

    function liveVodShouldBlockMutation(videoId, position) {
        if (!liveVodResumeBlockOn()) return false;
        if (position === 0) return false;
        var cleanVid = String(videoId || '').trim();
        if (!liveVodIsNumericId(cleanVid)) return false;

        var curVodRoute = typeof getCurrentVodRouteId === 'function' ? getCurrentVodRouteId() : null;
        if (curVodRoute && String(curVodRoute) === cleanVid) {
            liveVodMarkExplicitOpened(cleanVid);
            return false;
        }
        if (liveVodIsExplicitOpened(cleanVid)) {
            return false;
        }

        // Sur une page live (hors /videos/...) : bloquer systématiquement !
        var curLive = typeof expVodGetLivePageChannel === 'function' ? expVodGetLivePageChannel() : null;
        if (curLive) {
            liveVodRecordSession({
                channelLogin: curLive,
                archiveVideoId: cleanVid,
                forcePersist: true
            });
            return true;
        }

        // Hors page VOD : bloquer aussi si la VOD correspond à une session live récente
        var sessions = liveVodLoadSessions();
        for (var i = 0; i < sessions.length; i++) {
            if (sessions[i].archiveVideoId === cleanVid) {
                return true;
            }
        }
        return false;
    }

    function liveVodInterceptGqlRequest(bodyStr) {
        if (!liveVodResumeBlockOn() || !bodyStr || typeof bodyStr !== 'string') return null;
        if (
            bodyStr.indexOf('ViewedVideo') < 0 &&
            bodyStr.indexOf('viewedVideo') < 0
        ) {
            return null;
        }
        if (bodyStr.indexOf('TwitchGuardResetLiveVodHistory') >= 0) return null;
        try {
            var parsed = JSON.parse(bodyStr);
            if (!Array.isArray(parsed)) {
                if (!liveVodIsViewedVideoMutationOp(parsed)) return null;
                var meta = liveVodExtractMutationMeta(parsed);
                if (!meta || !liveVodShouldBlockMutation(meta.videoId, meta.position)) return null;
                if (typeof logEvent === 'function' && pageConfig && pageConfig.detailedLogs) {
                    logEvent('info', '🛡️ Suivi « Reprendre la lecture » bloqué pendant le live (VOD ' + meta.videoId + ')');
                }
                return {
                    immediateResponse: new Response(
                        JSON.stringify({ data: { updateUserViewedVideo: { video: { id: meta.videoId } } } }),
                        { status: 200, headers: { 'Content-Type': 'application/json' } }
                    ),
                    rewrittenBody: null
                };
            }

            var blockedIndices = [];
            var blockedMeta = Object.create(null);
            for (var i = 0; i < parsed.length; i++) {
                var item = parsed[i];
                if (!liveVodIsViewedVideoMutationOp(item)) continue;
                var m = liveVodExtractMutationMeta(item);
                if (m && liveVodShouldBlockMutation(m.videoId, m.position)) {
                    blockedIndices.push(i);
                    blockedMeta[i] = m;
                }
            }
            if (!blockedIndices.length) return null;

            if (blockedIndices.length === parsed.length) {
                var fakeArr = parsed.map(function (_el, idx) {
                    var vid = blockedMeta[idx] ? blockedMeta[idx].videoId : '';
                    return { data: { updateUserViewedVideo: { video: { id: vid } } } };
                });
                return {
                    immediateResponse: new Response(JSON.stringify(fakeArr), {
                        status: 200,
                        headers: { 'Content-Type': 'application/json' }
                    }),
                    rewrittenBody: null
                };
            }

            // Lot Apollo mixte : on réécrit position=0 sur place pour préserver l'alignement 1:1
            // des indices de réponse (compatible persistedQuery & fetchAdsIntercept).
            var cloned = parsed.slice();
            for (var b = 0; b < blockedIndices.length; b++) {
                var idx = blockedIndices[b];
                var entry = cloned[idx];
                if (!entry || !entry.variables) continue;
                var nextVars = Object.assign({}, entry.variables);
                if (nextVars.input && typeof nextVars.input === 'object') {
                    nextVars.input = Object.assign({}, nextVars.input, { position: 0 });
                } else if (nextVars.position !== undefined) {
                    nextVars.position = 0;
                }
                cloned[idx] = Object.assign({}, entry, { variables: nextVars });
            }
            return {
                immediateResponse: null,
                rewrittenBody: JSON.stringify(cloned)
            };
        } catch (e) {
            return null;
        }
    }

    function liveVodShouldFilterResponseForBody(bodyStr) {
        if (!liveVodResumeBlockOn() || !bodyStr || typeof bodyStr !== 'string') return false;
        return /ResumeWatching|ContinueWatching|ViewedVideos|PersonalSections/i.test(bodyStr);
    }

    function liveVodIsContinueWatchingSection(sec) {
        if (!sec || typeof sec !== 'object') return false;
        var fields = [
            sec.type,
            sec.id,
            sec.title && typeof sec.title === 'object' ? sec.title.localizedFallback : sec.title
        ];
        for (var i = 0; i < fields.length; i++) {
            var s = String(fields[i] || '');
            if (/continue[_\s-]*watch|resume[_\s-]*watch|reprendre/i.test(s)) {
                return true;
            }
        }
        return false;
    }

    function liveVodFilterParsedGqlData(rootData) {
        var result = { changed: false, removedVideos: [] };
        if (!rootData || typeof rootData !== 'object') return result;

        var seenObj = typeof WeakSet !== 'undefined' ? new WeakSet() : null;
        var removedIds = Object.create(null);

        function noteRemoved(videoNode) {
            var vid = videoNode && videoNode.id ? String(videoNode.id).trim() : '';
            if (vid && !removedIds[vid]) {
                removedIds[vid] = true;
                result.removedVideos.push({
                    id: vid,
                    channelLogin: (videoNode.owner && videoNode.owner.login) ? String(videoNode.owner.login).toLowerCase() : null
                });
            }
        }

        function filterVideoCollection(container) {
            if (!container || typeof container !== 'object') return;
            if (Array.isArray(container.edges)) {
                var nextEdges = [];
                var edgeChanged = false;
                for (var e = 0; e < container.edges.length; e++) {
                    var edge = container.edges[e];
                    var node = edge && edge.node;
                    if (node && liveVodShouldExcludeVideo(node)) {
                        edgeChanged = true;
                        noteRemoved(node);
                    } else {
                        nextEdges.push(edge);
                    }
                }
                if (edgeChanged) {
                    container.edges = nextEdges;
                    result.changed = true;
                }
            }
            if (Array.isArray(container.nodes)) {
                var nextNodes = [];
                var nodeChanged = false;
                for (var n = 0; n < container.nodes.length; n++) {
                    var nd = container.nodes[n];
                    if (nd && liveVodShouldExcludeVideo(nd)) {
                        nodeChanged = true;
                        noteRemoved(nd);
                    } else {
                        nextNodes.push(nd);
                    }
                }
                if (nodeChanged) {
                    container.nodes = nextNodes;
                    result.changed = true;
                }
            }
            if (Array.isArray(container.items)) {
                var nextItems = [];
                var itemChanged = false;
                for (var k = 0; k < container.items.length; k++) {
                    var it = container.items[k];
                    var content = (it && it.content && typeof it.content === 'object') ? it.content : it;
                    if (content && content.__typename === 'Video' && liveVodShouldExcludeVideo(content)) {
                        itemChanged = true;
                        noteRemoved(content);
                    } else {
                        nextItems.push(it);
                    }
                }
                if (itemChanged) {
                    container.items = nextItems;
                    result.changed = true;
                }
            }
        }

        function walk(obj, depth) {
            if (!obj || typeof obj !== 'object' || depth > 12) return;
            if (seenObj) {
                if (seenObj.has(obj)) return;
                seenObj.add(obj);
            }
            if (Array.isArray(obj)) {
                for (var i = 0; i < obj.length; i++) {
                    walk(obj[i], depth + 1);
                }
                return;
            }
            if (obj.currentUser && typeof obj.currentUser === 'object') {
                if (obj.currentUser.id && liveVodIsNumericId(String(obj.currentUser.id))) {
                    liveVodCachedUserId = String(obj.currentUser.id).trim();
                }
                if (obj.currentUser.viewedVideos && typeof obj.currentUser.viewedVideos === 'object') {
                    filterVideoCollection(obj.currentUser.viewedVideos);
                }
            }
            if (obj.viewedVideos && typeof obj.viewedVideos === 'object') {
                filterVideoCollection(obj.viewedVideos);
            }
            if (Array.isArray(obj.personalSections)) {
                for (var p = 0; p < obj.personalSections.length; p++) {
                    var sec = obj.personalSections[p];
                    if (liveVodIsContinueWatchingSection(sec)) {
                        filterVideoCollection(sec);
                    }
                }
            }
            var keys = Object.keys(obj);
            for (var ki = 0; ki < keys.length; ki++) {
                var val = obj[keys[ki]];
                if (val && typeof val === 'object') {
                    walk(val, depth + 1);
                }
            }
        }

        walk(rootData, 0);
        return result;
    }

    function liveVodObserveGqlResponse(data) {
        if (!liveVodResumeBlockOn() || !data || typeof data !== 'object') return;
        try {
            var activeLive = typeof expVodGetLivePageChannel === 'function' ? expVodGetLivePageChannel() : null;
            var items = Array.isArray(data) ? data : [data];
            for (var i = 0; i < items.length; i++) {
                var d = items[i] && items[i].data;
                if (!d || typeof d !== 'object') continue;
                if (d.currentUser && d.currentUser.id && liveVodIsNumericId(String(d.currentUser.id))) {
                    liveVodCachedUserId = String(d.currentUser.id).trim();
                }
                if (activeLive) {
                    var u = d.user || d.channel;
                    if (u && typeof u === 'object') {
                        var uLogin = String(u.login || '').trim().toLowerCase();
                        if (uLogin === activeLive && u.stream && typeof u.stream === 'object') {
                            var archId = u.stream.archiveVideo && u.stream.archiveVideo.id
                                ? String(u.stream.archiveVideo.id).trim()
                                : null;
                            if (archId || u.stream.id) {
                                liveVodRecordSession({
                                    channelId: u.id || null,
                                    channelLogin: uLogin,
                                    streamId: u.stream.id || null,
                                    streamCreatedAt: u.stream.createdAt || null,
                                    archiveVideoId: archId,
                                    forcePersist: !!archId
                                });
                            }
                        }
                    }
                }
            }
        } catch (e) {}
    }

    function liveVodSweepViewedVideos() {
        if (!liveVodResumeBlockOn()) return;
        var headers = liveVodBuildAuthHeaders();
        if (!headers) return;
        var query = 'query { currentUser { id viewedVideos(first: 25) { edges { node { id status broadcastType createdAt publishedAt lengthSeconds previewThumbnailURL(width: 320, height: 180) owner { id login stream { id createdAt archiveVideo { id } } } self { viewingHistory { position updatedAt } } } } } } }';
        spNativeFetch('https://gql.twitch.tv/gql', {
            method: 'POST',
            headers: headers,
            body: JSON.stringify({ query: query })
        }).then(function (r) {
            return r && r.ok ? r.json().catch(function () { return null; }) : null;
        }).then(function (json) {
            if (!json) return;
            var res = liveVodFilterParsedGqlData(json);
            if (res && res.removedVideos && res.removedVideos.length) {
                res.removedVideos.forEach(function (rv) {
                    liveVodResetOnTwitch(rv.id, rv.channelLogin, { force: false });
                });
            }
        }).catch(function () {});
    }

    function liveVodHandleOptionToggle(enabled) {
        if (!enabled) return;
        var curVod = typeof getCurrentVodRouteId === 'function' ? getCurrentVodRouteId() : null;
        if (curVod) {
            liveVodMarkExplicitOpened(curVod);
        }
        var curLive = typeof expVodGetLivePageChannel === 'function' ? expVodGetLivePageChannel() : null;
        if (curLive) {
            liveVodCurrentChannel = curLive;
            liveVodCurrentEnteredAt = Date.now();
            var dvrInfo = (typeof dvrVodCache !== 'undefined' && dvrVodCache && dvrVodCache[curLive]) || null;
            liveVodRecordSession({
                channelLogin: curLive,
                channelId: dvrInfo && dvrInfo.channelId ? dvrInfo.channelId : null,
                streamId: dvrInfo && dvrInfo.streamId ? dvrInfo.streamId : null,
                streamStartMs: dvrInfo && Number.isFinite(dvrInfo.startWall) ? dvrInfo.startWall : 0,
                archiveVideoId: dvrInfo && dvrInfo.id ? dvrInfo.id : null,
                forcePersist: true
            });
        }
        liveVodSweepViewedVideos();
    }

    (function initLiveVodResumeGuard() {
        try {
            var initVod = typeof getCurrentVodRouteId === 'function' ? getCurrentVodRouteId() : null;
            if (initVod) {
                liveVodMarkExplicitOpened(initVod);
            }
            var initLive = typeof expVodGetLivePageChannel === 'function' ? expVodGetLivePageChannel() : null;
            if (initLive) {
                liveVodCurrentChannel = initLive;
                liveVodCurrentEnteredAt = Date.now();
                if (liveVodResumeBlockOn()) {
                    liveVodRecordSession({ channelLogin: initLive, forcePersist: true });
                }
            }
            setInterval(function () {
                if (!liveVodResumeBlockOn()) return;
                var curLive = typeof expVodGetLivePageChannel === 'function' ? expVodGetLivePageChannel() : null;
                if (curLive) {
                    if (liveVodCurrentChannel !== curLive) {
                        liveVodCurrentChannel = curLive;
                        liveVodCurrentEnteredAt = Date.now();
                    }
                    var dvrInfo = (typeof dvrVodCache !== 'undefined' && dvrVodCache && dvrVodCache[curLive]) || null;
                    liveVodRecordSession({
                        channelLogin: curLive,
                        channelId: dvrInfo && dvrInfo.channelId ? dvrInfo.channelId : null,
                        streamId: dvrInfo && dvrInfo.streamId ? dvrInfo.streamId : null,
                        streamStartMs: dvrInfo && Number.isFinite(dvrInfo.startWall) ? dvrInfo.startWall : 0,
                        archiveVideoId: dvrInfo && dvrInfo.id ? dvrInfo.id : null,
                        forcePersist: false
                    });
                }
            }, 30000);
            window.addEventListener('pagehide', function () {
                if (!liveVodResumeBlockOn()) return;
                var leavingLive = liveVodCurrentChannel || (typeof expVodGetLivePageChannel === 'function' ? expVodGetLivePageChannel() : null);
                if (!leavingLive) return;
                var sessions = liveVodLoadSessions();
                var snap = null;
                for (var i = 0; i < sessions.length; i++) {
                    if (sessions[i].channelLogin === leavingLive) { snap = sessions[i]; break; }
                }
                liveVodResolveAndResetChannel(leavingLive, snap, { keepalive: true });
            });
        } catch (eInitLv) {}
    })();

    (function installUpstreamAdNetworkHooks() {
        // 1. XMLHttpRequest (identique à ERR_BLOCKED_BY_CLIENT d'uBlock Origin)
        try {
            var nativeXhrOpen = XMLHttpRequest.prototype.open;
            var nativeXhrSend = XMLHttpRequest.prototype.send;
            XMLHttpRequest.prototype.open = function (method, url) {
                var uStr = typeof url === 'string' ? url : (url ? String(url) : '');
                this.__tp9ReqUrl = uStr;
                this.__tp9BlockedAdUrl = (!scriptIsOff() && isBlockedAdNetworkUrl(uStr)) ? uStr : '';
                if (this.__tp9BlockedAdUrl) {
                    return nativeXhrOpen.call(this, method || 'GET', 'data:text/plain,', true);
                }
                return nativeXhrOpen.apply(this, arguments);
            };
            XMLHttpRequest.prototype.send = function () {
                if (!scriptIsOff() && this.__tp9BlockedAdUrl) {
                    var selfXhr = this;
                    setTimeout(function () {
                        try { selfXhr.dispatchEvent(new Event('error')); } catch (e1) {}
                        try { selfXhr.dispatchEvent(new Event('loadend')); } catch (e2) {}
                    }, 0);
                    return;
                }
                if (!scriptIsOff() && this.__tp9ReqUrl && typeof expVodInspectSpadeRequest === 'function') {
                    try { expVodInspectSpadeRequest(this.__tp9ReqUrl, arguments[0]); } catch (eSp) {}
                }
                return nativeXhrSend.apply(this, arguments);
            };
        } catch (e) {}

        try {
            if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function' && !navigator.sendBeacon.__tp9SpadeHooked) {
                var nativeSendBeacon = navigator.sendBeacon;
                var hookedSendBeacon = function (url, data) {
                    if (!scriptIsOff() && url && typeof expVodInspectSpadeRequest === 'function') {
                        try { expVodInspectSpadeRequest(String(url), data); } catch (eSb) {}
                    }
                    return nativeSendBeacon.apply(this, arguments);
                };
                hookedSendBeacon.__tp9SpadeHooked = true;
                navigator.sendBeacon = hookedSendBeacon;
            }
        } catch (e) {}

        // 2. Balises <script> (apstag.js, ima3.js, gpt.js) et <iframe> publicitaires
        function neutralizeAdElementSrc(el, val) {
            if (!el || scriptIsOff() || !isBlockedAdNetworkUrl(val)) return false;
            var tag = el.tagName;
            if (tag === 'SCRIPT') {
                setTimeout(function () {
                    try { el.dispatchEvent(new Event('error')); } catch (e) {}
                }, 0);
                return true;
            }
            if (tag === 'IFRAME') {
                return true;
            }
            return false;
        }

        try {
            var nativeSetAttribute = Element.prototype.setAttribute;
            Element.prototype.setAttribute = function (name, value) {
                if (
                    !scriptIsOff() &&
                    (this.tagName === 'SCRIPT' || this.tagName === 'IFRAME') &&
                    typeof name === 'string' &&
                    name.toLowerCase() === 'src' &&
                    neutralizeAdElementSrc(this, String(value || ''))
                ) {
                    if (this.tagName === 'IFRAME') {
                        return nativeSetAttribute.call(this, 'src', 'about:blank');
                    }
                    return;
                }
                return nativeSetAttribute.apply(this, arguments);
            };
        } catch (e) {}

        try {
            var scriptSrcDesc = typeof HTMLScriptElement !== 'undefined'
                ? Object.getOwnPropertyDescriptor(HTMLScriptElement.prototype, 'src')
                : null;
            if (scriptSrcDesc && scriptSrcDesc.configurable && typeof scriptSrcDesc.set === 'function') {
                Object.defineProperty(HTMLScriptElement.prototype, 'src', {
                    configurable: true,
                    enumerable: scriptSrcDesc.enumerable,
                    get: scriptSrcDesc.get,
                    set: function (val) {
                        if (neutralizeAdElementSrc(this, String(val || ''))) {
                            return;
                        }
                        return scriptSrcDesc.set.call(this, val);
                    }
                });
            }
        } catch (e) {}

        try {
            var iframeSrcDesc = typeof HTMLIFrameElement !== 'undefined'
                ? Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'src')
                : null;
            if (iframeSrcDesc && iframeSrcDesc.configurable && typeof iframeSrcDesc.set === 'function') {
                Object.defineProperty(HTMLIFrameElement.prototype, 'src', {
                    configurable: true,
                    enumerable: iframeSrcDesc.enumerable,
                    get: iframeSrcDesc.get,
                    set: function (val) {
                        if (neutralizeAdElementSrc(this, String(val || ''))) {
                            return iframeSrcDesc.set.call(this, 'about:blank');
                        }
                        return iframeSrcDesc.set.call(this, val);
                    }
                });
            }
        } catch (e) {}

        // 3. Popups publicitaires window.open (équivalent +js(nowoif, /amazon-adsystem|flashtalking/))
        try {
            var nativeWindowOpen = window.open;
            if (typeof nativeWindowOpen === 'function') {
                window.open = function (url) {
                    if (!scriptIsOff() && url && isBlockedAdNetworkUrl(String(url))) {
                        return null;
                    }
                    return nativeWindowOpen.apply(this, arguments);
                };
            }
        } catch (e) {}
    })();

    window.fetch = function (input, init) {
        var isGql = false;
        var fetchAdsIntercept = null;
        var liveVodFilterResp = false;
        var swapPlusEmbedMeta = null;
        var swapPlusOrigInit = null;
        try {
            var url = typeof input === 'string'
                ? input
                : (input && input.url) || '';
            if (!scriptIsOff() && url) {
                var reqMethod = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
                if (reqMethod === 'HEAD' && AMAZON_ADBLOCK_PROBE_RE.test(url.trim())) {
                    return Promise.resolve(new Response('', { status: 200 }));
                }
                if (isBlockedAdNetworkUrl(url)) {
                    return Promise.reject(new TypeError('Failed to fetch'));
                }
                if (init && init.body && typeof expVodInspectSpadeRequest === 'function') {
                    expVodInspectSpadeRequest(url, init.body);
                }
            }
            if (url.indexOf('gql.twitch.tv') >= 0) {
                isGql = true;
                if (init && init.headers) {
                    spNoteHeaders(init.headers);
                } else if (input && input.headers) {
                    spNoteHeaders(input.headers);
                }
                if (!scriptIsOff() && init && typeof init.body === 'string') {
                    fetchAdsIntercept = interceptGqlFetchAdsRequest(init.body);
                    if (fetchAdsIntercept && fetchAdsIntercept.immediateResponse) {
                        return Promise.resolve(fetchAdsIntercept.immediateResponse);
                    }
                    var liveVodIntercept = liveVodInterceptGqlRequest(init.body);
                    if (liveVodIntercept) {
                        if (liveVodIntercept.immediateResponse) {
                            return Promise.resolve(liveVodIntercept.immediateResponse);
                        }
                        if (liveVodIntercept.rewrittenBody && liveVodIntercept.rewrittenBody !== init.body) {
                            init = Object.assign({}, init, { body: liveVodIntercept.rewrittenBody });
                        }
                    }
                    if (liveVodShouldFilterResponseForBody(init.body)) {
                        liveVodFilterResp = true;
                    }
                }
                if (init && vaftPlaybackOn() && typeof init.body === 'string') {
                    var rwMeta = { embedChannels: [] };
                    var body = spRewriteTokenBody(init.body, rwMeta);
                    if (body === '') {
                        var pbpRespJson = '{"data":{"streamPlaybackAccessToken":null}}';
                        try {
                            var pbpOrig = JSON.parse(init.body);
                            if (Array.isArray(pbpOrig)) {
                                pbpRespJson = JSON.stringify(pbpOrig.map(function () {
                                    return { data: { streamPlaybackAccessToken: null } };
                                }));
                            }
                        } catch (ePbp) {}
                        return Promise.resolve(new Response(pbpRespJson, {
                            status: 200,
                            headers: { 'Content-Type': 'application/json' }
                        }));
                    }
                    if (body !== init.body) {
                        if (rwMeta.embedChannels.length > 0) {
                            swapPlusEmbedMeta = rwMeta;
                            swapPlusOrigInit = init;
                        }
                        init = Object.assign({}, init, { body: body });
                    }
                }
            }
        } catch (e) {}
        var p = spNativeFetch.call(window, input, init);
        if (swapPlusEmbedMeta && swapPlusOrigInit && p && typeof p.then === 'function') {
            var spRetryInit = swapPlusOrigInit;
            var spEmbedChs = swapPlusEmbedMeta.embedChannels;
            var spPromotedType = swapPlusEmbedMeta.promotedType || 'embed';
            p = p.then(function (res) {
                if (!res || !res.ok) {
                    spEmbedChs.forEach(function (ch) { spSwapPlusMarkEmbedBlocked(ch, 'HTTP ' + (res ? res.status : 0), spPromotedType); });
                    return spNativeFetch.call(window, input, spRetryInit);
                }
                return res.clone().text().then(function (txt) {
                    var needSiteFallback = false;
                    try {
                        var parsedRes = JSON.parse(txt);
                        var items = Array.isArray(parsedRes) ? parsedRes : [parsedRes];
                        for (var rIdx = 0; rIdx < items.length; rIdx++) {
                            var tok = items[rIdx] && items[rIdx].data && items[rIdx].data.streamPlaybackAccessToken;
                            if (tok && typeof tok.value === 'string' && tok.value.indexOf('"forbidden":true') >= 0) {
                                needSiteFallback = true;
                                break;
                            }
                            if (items[rIdx] && items[rIdx].data && Object.prototype.hasOwnProperty.call(items[rIdx].data, 'streamPlaybackAccessToken') && !tok) {
                                needSiteFallback = true;
                                break;
                            }
                        }
                    } catch (eTokCheck) {}
                    if (needSiteFallback) {
                        spEmbedChs.forEach(function (ch) { spSwapPlusMarkEmbedBlocked(ch, 'jeton forbidden', spPromotedType); });
                        return spNativeFetch.call(window, input, spRetryInit);
                    }
                    return res;
                }).catch(function () { return res; });
            }, function () {
                spEmbedChs.forEach(function (ch) { spSwapPlusMarkEmbedBlocked(ch, 'erreur réseau', spPromotedType); });
                return spNativeFetch.call(window, input, spRetryInit);
            });
        }
        if (fetchAdsIntercept && fetchAdsIntercept.batchIndices && p && typeof p.then === 'function') {
            var targetIndices = fetchAdsIntercept.batchIndices;
            p = p.then(function (res) {
                if (!res || !res.ok) return res;
                return res.clone().text().then(function (txt) {
                    try {
                        var arr = JSON.parse(txt);
                        if (Array.isArray(arr)) {
                            for (var k = 0; k < targetIndices.length; k++) {
                                var idx = targetIndices[k];
                                if (idx >= 0 && idx < arr.length) {
                                    arr[idx] = { data: { fetchAds: null } };
                                }
                            }
                            var h = new Headers(res.headers);
                            h.delete('content-length');
                            return new Response(JSON.stringify(arr), {
                                status: res.status,
                                statusText: res.statusText,
                                headers: h
                            });
                        }
                    } catch (eBatch) {}
                    return res;
                }).catch(function () { return res; });
            });
        }
        if (liveVodFilterResp && p && typeof p.then === 'function') {
            p = p.then(function (res) {
                if (!res || !res.ok || !liveVodResumeBlockOn()) return res;
                return res.clone().text().then(function (txt) {
                    if (!txt || (txt.indexOf('viewedVideos') < 0 && txt.indexOf('personalSections') < 0)) {
                        return res;
                    }
                    try {
                        var parsedLv = JSON.parse(txt);
                        var lvRes = liveVodFilterParsedGqlData(parsedLv);
                        if (lvRes && lvRes.removedVideos && lvRes.removedVideos.length) {
                            lvRes.removedVideos.forEach(function (rv) {
                                liveVodResetOnTwitch(rv.id, rv.channelLogin, { force: false });
                            });
                        }
                        if (lvRes && lvRes.changed) {
                            var lh = new Headers(res.headers);
                            lh.delete('content-length');
                            return new Response(JSON.stringify(parsedLv), {
                                status: res.status,
                                statusText: res.statusText,
                                headers: lh
                            });
                        }
                    } catch (eLvResp) {}
                    return res;
                }).catch(function () { return res; });
            });
        }
        if (isGql && p && typeof p.then === 'function') {
            p.then(function (res) {
                try {
                    if (res && res.ok && !res.__tp9GqlInspected) {
                        res.__tp9GqlInspected = true;
                        var cloned = res.clone();
                        cloned.__tp9GqlInspected = true;
                        cloned.json().then(function (gqlData) {
                            if (typeof inspectGqlForAutoClaims === 'function') {
                                inspectGqlForAutoClaims(gqlData);
                            }
                            if (typeof liveVodObserveGqlResponse === 'function') {
                                liveVodObserveGqlResponse(gqlData);
                            }
                        }).catch(function () {});
                    }
                } catch (e) {}
            }).catch(function () {});
        }
        return p;
    };

    // Mode Désactivé : fetch de Twitch rendu tel quel.
    if (scriptIsOff()) {
        window.fetch = spNativeFetch;
    }

    function spAnswerGql(data) {
        var anonHeaders = typeof spBuildAutoplayGqlHeaders === 'function'
            ? spBuildAutoplayGqlHeaders(false)
            : {
                'Client-ID': SP_CLIENT_ID,
                'X-Device-Id': 'anon' + Math.random().toString(36).slice(2, 18) + Math.random().toString(36).slice(2, 18),
                'Content-Type': 'application/json'
            };
        spNativeFetch('https://gql.twitch.tv/gql', {
            method: 'POST',
            credentials: 'omit',
            body: data.body,
            headers: anonHeaders
        })
            .then(function (response) {
                return response.text().then(function (text) {
                    return { status: response.status, body: text };
                });
            })
            .catch(function (e) {
                return { status: 0, body: '', error: String((e && e.message) || e) };
            })
            .then(function (result) {
                try {
                    configChannel.postMessage({
                        type: 'spGqlResult',
                        tabId: TAB_ID,
                        id: data.id,
                        status: result.status,
                        body: result.body,
                        error: result.error || null
                    });
                } catch (e) {}
            });
    }

    // Le lecteur de Twitch, gardé tant qu'il vit : le chercher coûte
    // un parcours de toute la page.
    function spPlayerParts(fresh) {
        if (!fresh && spParts && spParts.player && spParts.player.core) {
            return spParts;
        }
        spParts = findTwitchPlayerParts();
        return spParts;
    }

    function spPlayerTask(action, options) {
        var parts = spPlayerParts(true);
        if (!parts || !parts.player || !parts.state) {
            logEvent('warn', 'Bloqueur de pub : lecteur Twitch introuvable');
            return;
        }
        var player = parts.player;
        var isForced = !!(options && (options.force || options.afterAd));
        if (isUserExplicitlyPausedLive()) {
            return;
        }
        if (!isForced) {
            try {
                if (player.isPaused() || (player.core && player.core.paused)) {
                    return;
                }
            } catch (e) {}
        }
        clearStraySdaHiddenOnPlayer(null);
        spBuffer.lastFix = Date.now();
        spBuffer.same = 0;
        spBuffer.deadTicks = 0;
        spBuffer.rebufferTicks = 0;
        if (action === 'pausePlay' || (typeof document !== 'undefined' && document.pictureInPictureElement)) {
            try {
                player.pause();
                var playRes = player.play();
                if (playRes && typeof playRes.catch === 'function') {
                    playRes.catch(function () {});
                }
            } catch (e) {}
            return;
        }
        if (options && options.afterAd) {
            spCatchUpArm(player, options.channel, options.edgeGap);
        }
        var targetCh = (options && options.channel) || getTestChannel();
        var savedVol = getSavedChannelVolume(targetCh);
        if (savedVol !== null) {
            try {
                var baseVol = Math.max(0, Math.min(1, savedVol));
                localStorage.setItem('volume', String(baseVol));
                localStorage.setItem('muted', String(baseVol === 0));
            } catch (e) {}
        }
        try {
            if (player.core && player.core.state && player.core.state.quality && player.core.state.quality.group) {
                localStorage.setItem('video-quality', JSON.stringify({ default: player.core.state.quality.group }));
            }
        } catch (eQual) {}
        var hardReload = !options || options.hard !== false;
        try {
            parts.state.setSrc({ isNewMediaPlayerInstance: hardReload, refreshAccessToken: hardReload });
        } catch (e) {
            spCatchUp = null;
            logEvent('warn', 'Relance du lecteur Twitch refusée : ' + (e && e.message));
            return;
        }
        scheduleVolumeRestore(targetCh, 2500);
        // Rebranche immédiatement la normalisation audio sur la nouvelle
        // instance <video> créée par setSrc
        [120, 400, 900, 1800].forEach(function (delayMs) {
            setTimeout(audioNormScan, delayMs);
        });
        try {
            configChannel.postMessage({ type: 'spReloaded', tabId: TAB_ID });
        } catch (e) {}
        try {
            player.play();
        } catch (e) {}
    }

    // ------------------------------------------------------------
    // Retour après une pub & maintien du direct : zéro décalage
    // ------------------------------------------------------------
    //
    // Un lecteur relancé (ou basculé sur un flux de secours/proxy) se
    // constitue souvent 4 à 8 s de tampon de réserve, ce qui crée un
    // décalage avec le direct. Pour le résorber sans jamais vider le
    // tampon de Twitch (ce qui faisait sauter le son quand la marge
    // descendait à 1,5 s) :
    // 1. Si l'avance chargée en tampon dépasse 3,8 s, on fait un saut
    //    partiel sécurisé qui garde 2,4 s de réserve (plus d'un segment).
    // 2. Pour le reste de l'écart (jusqu'à ~2,0 s du direct), on applique
    //    une micro-accélération imperceptible (playbackRate = 1.06x)
    //    pendant quelques secondes, exactement comme le contrôleur
    //    Low-Latency natif.
    var SP_CATCHUP_SEEK = true;
    var SP_CATCHUP_WAIT_MS = 12000;
    var SP_CATCHUP_STABLE_MS = 600;
    var SP_CATCHUP_MARGIN = 2.4;
    var SP_CATCHUP_TARGET_AHEAD = 2.0;
    var SP_CATCHUP_MIN = 0.5;
    var spCatchUp = null;
    var spCatchUpTimer = null;
    var spRateCatchUpTimer = null;
    var spRateCatchUpVideo = null;

    function spStopSmoothRateCatchUp() {
        if (spRateCatchUpTimer) {
            clearInterval(spRateCatchUpTimer);
            spRateCatchUpTimer = null;
        }
        if (spRateCatchUpVideo) {
            try {
                if (Math.abs(spRateCatchUpVideo.playbackRate - 1.04) < 0.04) {
                    spRateCatchUpVideo.playbackRate = 1;
                }
            } catch (e) {}
            spRateCatchUpVideo = null;
        }
    }

    function spStartSmoothRateCatchUp(video) {
        spStopSmoothRateCatchUp();
        if (!video) return;
        // Ne touche pas à la vitesse si l'utilisateur a choisi une vitesse manuelle (ex: 0.5x, 1.5x, 2x)
        if (video.playbackRate !== 1 && Math.abs(video.playbackRate - 1.04) > 0.04) {
            return;
        }
        // Sécurité : aucun saut forcé de currentTime ni famine sous 3,0 s de tampon,
        // afin de ne jamais provoquer de coupure ni dégriser le bouton DIRECT d'IVS.
        if (spAheadOf(video) <= 3.2) {
            return;
        }
        spRateCatchUpVideo = video;
        var startedAt = Date.now();
        try {
            video.playbackRate = 1.04;
        } catch (e) {
            spRateCatchUpVideo = null;
            return;
        }
        spRateCatchUpTimer = setInterval(function () {
            if (
                !spRateCatchUpVideo ||
                !spRateCatchUpVideo.isConnected ||
                spRateCatchUpVideo.paused ||
                (dvrOverlay && !dvrIsLive()) ||
                (Date.now() - startedAt) > 25000
            ) {
                spStopSmoothRateCatchUp();
                return;
            }
            var ahead = spAheadOf(spRateCatchUpVideo);
            if (ahead <= 3.0) {
                spStopSmoothRateCatchUp();
            }
        }, 250);
    }

    // Hors coupure pub en mode Proxy temporaire, on ne touche JAMAIS au tampon,
    // à currentTime ni à playbackRate du lecteur natif de Twitch (Amazon IVS) :
    // IVS gère lui-même son bord du direct sans jamais tomber à sec de tampon
    // ni dégriser le bouton « DIRECT ».
    function spLiveEdgeKeepUpTick() {
        if (isDashboardOnlyTab || scriptIsOff()) return;
        if (dvrOverlay && !dvrIsLive()) return;
        if (spAutoplayActive || !spAd.active || !proxyAdsOnlyOn()) {
            if (spRateCatchUpTimer && !spCatchUp) {
                spStopSmoothRateCatchUp();
            }
            return;
        }
        var video = adCleanPlaybackVideo();
        if (!video || video.paused || video.readyState < 3) return;
        var ahead = spAheadOf(video);
        // Uniquement pendant une coupure pub via proxy temporaire ayant chargé
        // toute une fenêtre glissante (> 6,5 s), on recale en gardant >= 3,2 s de marge.
        if (ahead > 6.5) {
            try {
                video.currentTime = video.currentTime + (ahead - 3.2);
            } catch (e) {}
            spStartSmoothRateCatchUp(video);
        } else if (ahead > 4.5) {
            if (!spRateCatchUpTimer) {
                spStartSmoothRateCatchUp(video);
            }
        }
    }

    function spLiveLatency(player) {
        try {
            var value = player && typeof player.getLiveLatency === 'function'
                ? player.getLiveLatency()
                : NaN;
            return typeof value === 'number' && isFinite(value) && value > 0 ? value : null;
        } catch (e) {
            return null;
        }
    }

    function spAheadOf(video) {
        try {
            for (var i = 0; i < video.buffered.length; i++) {
                if (
                    video.buffered.start(i) <= video.currentTime + 0.5 &&
                    video.buffered.end(i) > video.currentTime
                ) {
                    return video.buffered.end(i) - video.currentTime;
                }
            }
        } catch (e) {}
        return 0;
    }

    function spSec(value) {
        return (Math.round(value * 10) / 10).toFixed(1).replace('.', ',') + ' s';
    }

    function spCatchUpStop() {
        if (spCatchUpTimer) {
            clearInterval(spCatchUpTimer);
            spCatchUpTimer = null;
        }
        if (spCatchUp && spCatchUp.boundVideo && spCatchUp.onReady) {
            try {
                spCatchUp.boundVideo.removeEventListener('loadeddata', spCatchUp.onReady);
                spCatchUp.boundVideo.removeEventListener('canplay', spCatchUp.onReady);
            } catch (e) {}
        }
        spCatchUp = null;
    }

    function spCatchUpArm(player, channel, edgeGap) {
        spCatchUpStop();
        var latency = spLiveLatency(player);
        var prevVideo = adCleanPlaybackVideo();
        spCatchUp = {
            channel: channel || getTestChannel(),
            at: Date.now(),
            readySince: 0,
            latency: latency,
            edgeGap: typeof edgeGap === 'number' ? edgeGap : null,
            prevVideo: prevVideo,
            boundVideo: null,
            onReady: function () {
                spCatchUpTick();
            }
        };
        spCatchUpTimer = setInterval(spCatchUpTick, 25);
    }

    function spCatchUpTick() {
        var w = spCatchUp;
        if (!w || !vaftPlaybackOn() || getTestChannel() !== w.channel) {
            spCatchUpStop();
            return;
        }
        var now = Date.now();
        if ((now - w.at) > SP_CATCHUP_WAIT_MS) {
            spCatchUpStop();
            logEvent('warn', 'Retour après pub sur ' + w.channel +
                ' : le lecteur n\'est pas reparti dans les ' + (SP_CATCHUP_WAIT_MS / 1000) +
                ' s, pas de rattrapage');
            return;
        }
        // Dans le passé (retour arrière), c'est notre lecteur qu'on regarde.
        if (dvrOverlay && !dvrIsLive()) {
            spCatchUpStop();
            return;
        }
        var video = adCleanPlaybackVideo();
        if (!video) {
            return;
        }
        // Tant que setSrc n'a pas encore remplacé ou réinitialisé l'élément
        // vidéo (pendant les ~50 premières ms), on attend la nouvelle instance
        if (video === w.prevVideo && (now - w.at) < 180 && video.currentTime > 2) {
            return;
        }
        // Branche immédiatement les écouteurs loadeddata / canplay sur la
        // nouvelle vidéo
        if (video !== w.boundVideo) {
            if (w.boundVideo && w.onReady) {
                try {
                    w.boundVideo.removeEventListener('loadeddata', w.onReady);
                    w.boundVideo.removeEventListener('canplay', w.onReady);
                } catch (e) {}
            }
            w.boundVideo = video;
            w.readySince = 0;
            try {
                video.addEventListener('loadeddata', w.onReady, { once: true });
                video.addEventListener('canplay', w.onReady, { once: true });
            } catch (e) {}
        }
        if (video.paused || video.readyState < 2 || !video.buffered || video.buffered.length === 0) {
            return;
        }
        var aheadNow = spAheadOf(video);
        if (aheadNow <= 0.1) {
            return;
        }
        if (!w.readySince) {
            w.readySince = now;
        }
        var parts = spPlayerParts(true);
        var after = spLiveLatency(parts && parts.player);
        var targetLat = (w.latency !== null && w.latency >= 1.1 && w.latency <= 3.0)
            ? w.latency
            : 1.8;
        var latGap = (after !== null && after > targetLat) ? (after - targetLat) : 0;
        // Si la latence réelle (getLiveLatency) est encore élevée (ex: 5,0 s)
        // mais que seul le 1er segment de 2 s est dans video.buffered, on
        // active tout de suite 1.06x et on attend (jusqu'à 900 ms) que le
        // segment suivant entre dans video.buffered pour pouvoir sauter
        if (aheadNow < 2.6 && ( (latGap > 0.6 && (now - w.readySince) < 900) || (now - w.readySince) < 280 )) {
            try {
                if (video.playbackRate === 1) video.playbackRate = 1.06;
            } catch (e) {}
            return;
        }
        spCatchUpStop();
        var repeat = (after !== null)
            ? (after - targetLat)
            : (aheadNow - SP_CATCHUP_TARGET_AHEAD);
        var summary = (w.latency !== null && after !== null)
            ? (' (retard sur le direct : ' + spSec(w.latency) + ' avant la relance, ' +
                spSec(after) + ' après' +
                (w.edgeGap !== null
                    ? ' · 🔎 flux de secours ' + (w.edgeGap >= 0 ? 'en avance' : 'en retard') +
                        ' de ' + spSec(Math.abs(w.edgeGap) / 1000) + ' sur le flux normal'
                    : '') +
                ')')
            : '';
        if (repeat < SP_CATCHUP_MIN && aheadNow <= 2.3) {
            try {
                if (Math.abs(video.playbackRate - 1.06) < 0.03) video.playbackRate = 1;
            } catch (e) {}
            logEvent('info', 'Retour après pub sur ' + w.channel +
                ' : déjà calé sur le direct' + summary, true);
            return;
        }
        if (!SP_CATCHUP_SEEK) {
            logEvent('info', 'Retour après pub sur ' + w.channel + ' : ' + spSec(repeat) +
                ' revues, laissées telles quelles' + summary, true);
            return;
        }
        var safeMargin = 1.85;
        var room = Math.max(0, aheadNow - safeMargin);
        var wantedJump = Math.max(repeat, aheadNow - SP_CATCHUP_TARGET_AHEAD);
        var jump = Math.min(wantedJump, room);
        if (jump >= 0.35) {
            try {
                video.currentTime = video.currentTime + jump;
            } catch (e) {
                logEvent('warn', 'Retour après pub sur ' + w.channel + ' : avance refusée par le lecteur (' +
                    (e && e.message) + ')' + summary);
            }
        }
        var remainingLat = (after !== null) ? (after - Math.max(0, jump >= 0.35 ? jump : 0)) : 0;
        // Complète le recalage en douceur (1.06x + saut dès que le segment suivant est en tampon)
        if (spAheadOf(video) > SP_CATCHUP_TARGET_AHEAD + 0.1 || remainingLat > targetLat + 0.35) {
            spStartSmoothRateCatchUp(video, targetLat);
        }
        var channel = w.channel;
        var appliedJump = jump >= 0.35 ? jump : 0;
        setTimeout(function () {
            var check = spPlayerParts(false);
            var final = spLiveLatency(check && check.player);
            logEvent(
                'success',
                'Retour après pub sur ' + channel + ' : transition fluide' +
                (appliedJump >= 0.35 ? ' (recalage de ' + spSec(appliedJump) + ' + lissage 1.06x)' : ' (lissage 1.06x)') +
                summary +
                (final !== null ? ', ' + spSec(final) + ' maintenant' : '')
            );
        }, 1500);
    }

    // Fin de pub : pause/lecture, invisible ou presque. Si l'image
    // n'a pas bougé une seule fois en 5 s, relance complète en secours.
    //
    // On regarde si l'image BOUGE, pas si elle a avancé depuis le
    // début : en reprenant le flux normal, le lecteur de Twitch peut
    // repartir d'une nouvelle horloge (la position retombe près de
    // zéro). L'ancienne vérification y voyait une image restée en
    // arrière et relançait un lecteur qui tournait très bien.
    var SP_RESUME_CHECK_MS = 5000;
    var SP_RESUME_POLL_MS = 500;
    var spResumeTimer = null;

    function spResumeAfterAd() {
        spPlayerTask('pausePlay');
        if (spResumeTimer) {
            clearInterval(spResumeTimer);
        }
        var started = Date.now();
        var last = null;
        spResumeTimer = setInterval(function () {
            function stop() {
                clearInterval(spResumeTimer);
                spResumeTimer = null;
            }
            if (!vaftPlaybackOn()) {
                stop();
                return;
            }
            var video = adCleanPlaybackVideo();
            if (
                video &&
                !video.paused &&
                video.readyState >= 3 &&
                last &&
                last.video === video &&
                Math.abs(video.currentTime - last.time) > 0.1
            ) {
                stop();
                return;
            }
            last = video ? { video: video, time: video.currentTime } : null;
            if ((Date.now() - started) < SP_RESUME_CHECK_MS) {
                return;
            }
            stop();
            // Mis en pause volontairement par l'utilisateur : on ne touche à rien.
            if (isUserExplicitlyPausedLive()) {
                return;
            }
            logEvent(
                'info',
                '🛡️ Flux normal pas reparti après la pub (image immobile ' +
                (SP_RESUME_CHECK_MS / 1000) + ' s · ' +
                adCleanVideoState(video) + ') : relance du lecteur'
            );
            spPlayerTask('reload', { force: true });
        }, SP_RESUME_POLL_MS);
    }

    // ============================================================
    // LECTEUR AUTOPLAY SANS PUB EN DOUBLE LECTEUR (ZÉRO RELANCE)
    // ============================================================
    // Le vrai direct Twitch continue en arrière-plan sans jamais être
    // coupé ni relancé (setSrc = 0), muet pendant la pub via dvrAudioBridge.
    // Pendant la coupure, un second élément <video> alimenté par le flux
    // sans pub "autoplay" (Android/mediaplayer, préchargé à l'avance) est
    // superposé au lecteur et recalé image par image via
    // #EXT-X-PROGRAM-DATE-TIME à l'entrée comme à la sortie de la pub.
    var SP_AUTOPLAY_CACHE_TTL_MS = 10 * 60 * 1000;
    var SP_AUTOPLAY_TOKEN_HASH = 'ed230aa1e33e07eebb8928504583da78a5173989fadfb1ac94be06a04f3cdbe9';
    var SP_AUTOPLAY_GQL_QUERY =
        'query PlaybackAccessToken_Template($login: String!, $isLive: Boolean!, $vodID: ID!, $isVod: Boolean!, $playerType: String!, $platform: String!) {' +
        '  streamPlaybackAccessToken(channelName: $login, params: {platform: $platform, playerBackend: "mediaplayer", playerType: $playerType}) @include(if: $isLive) {' +
        '    value signature __typename' +
        '  }' +
        '  videoPlaybackAccessToken(id: $vodID, params: {platform: $platform, playerBackend: "mediaplayer", playerType: $playerType}) @include(if: $isVod) {' +
        '    value signature __typename' +
        '  }' +
        '}';

    var spAutoplayCache = {};
    var spAutoplayPending = {};
    var spAutoplayHls = null;
    var spAutoplayActive = false;
    var spAutoplayChannel = null;
    var spAutoplayQuality = '';
    var spAutoplayPlayerType = 'autoplay';
    var spAutoplayCandidateIdx = 0;
    var spAnonSwapDeviceId = null;
    var spLastCleanSwapSegByCh = {};
    var SP_SWAP_CANDIDATES = [
        { playerType: 'autoplay', platform: 'android' },
        { playerType: 'picture-by-picture', platform: 'web' },
        { playerType: 'embed', platform: 'web' },
        { playerType: 'thunderdome', platform: 'web' },
        { playerType: 'popout', platform: 'web' },
        { playerType: 'frontpage', platform: 'web' }
    ];
    var spAutoplaySessionSeq = 0;
    var spAutoplayPdtZeroMs = 0;
    var spAutoplayLastEndPdt = 0;
    var spMainAdBoundaryTime = null;
    var spMainBoundaryEndPdt = 0;
    var spLastPureAdBufEnd = 0;
    var spSwapTimer = null;
    var spReturnTimer = null;
    var spReturnInProgress = false;
    var spAutoplayAlignedOnce = false;
    var spAutoplayAlignedExact = false;
    var spAutoplayStartedWallMs = 0;
    var spSwapAnchorPdt = 0;
    var spSwapAnchorWallMs = 0;
    var spMainLivePdtZeroMs = 0;
    var spMainLivePdtChannel = '';
    var spLastMainSegEndPdt = 0;
    var spServerClockOffsetMs = 0;
    var spLastAdEndedAt = 0;
    var spMainPostAdPdtZeroMs = 0;
    var spAutoplayRetriedFresh = false;
    var spLastBgPlayNudgeAt = 0;
    var spAutoplayPrefetchMax = 1;
    var spAutoplayPrefetchUrls = {};
    var spAutoplayPrefetchErrCount = 0;
    var spAutoplayPrewarmOnly = false;
    var spMainDrainActive = false;

    function spRestoreMainPlaybackRate(video) {
        if (!spMainDrainActive) {
            return;
        }
        spMainDrainActive = false;
        var mv = video || spPlaybackVideo();
        if (mv && mv.playbackRate && Math.abs(mv.playbackRate - 1) > 0.02) {
            try { mv.playbackRate = 1; } catch (eRateReset) {}
        }
    }

    function spEnsureAutoplayPlaying() {
        if (!spAutoplayActive || !spAutoplayVideo || isUserExplicitlyPausedLive()) {
            return;
        }
        if (spAutoplayVideo.paused) {
            try {
                var p = spAutoplayVideo.play();
                if (p && typeof p.catch === 'function') p.catch(function () {});
            } catch (e) {}
        }
        if (spAutoplayOverlay && spAutoplayOverlay.classList) {
            spAutoplayOverlay.classList.toggle(
                'tp9-sp-autoplay-playing',
                Boolean(!spAutoplayVideo.paused && spAutoplayVideo.readyState >= 2)
            );
        }
    }

    function spNudgeMainVideoIfIdleOrStuck(video, parts, minCooldownMs) {
        if (!video || !video.paused || isUserExplicitlyPausedLive()) {
            return;
        }
        var now = Date.now();
        if ((now - spLastBgPlayNudgeAt) < (minCooldownMs || 2500)) {
            return;
        }
        var player = parts && parts.player;
        var pState = '';
        try {
            pState = (player && typeof player.getState === 'function') ? (player.getState() || '') : '';
        } catch (eSt) {}
        // Sous Firefox, Amazon IVS met volontairement <video> en pause tant que son état
        // interne vaut 'Buffering' (traversée d'une discontinuité ou regarnissage du tampon).
        // Appeler video.play() pendant 'Buffering' force IVS à rappeler video.pause() en boucle !
        if (pState === 'Buffering') {
            if (video.seeking || video.readyState < 4 || spAheadOf(video) < 3.8) {
                return;
            }
        }
        spLastBgPlayNudgeAt = now;
        if (pState === 'Idle' || pState === 'Ready') {
            try {
                if (player && typeof player.play === 'function') {
                    player.play();
                    return;
                }
            } catch (ePPlay) {}
        }
        try {
            var pVid = video.play();
            if (pVid && typeof pVid.catch === 'function') pVid.catch(function () {});
        } catch (eVPlay) {}
    }

    function spBuildAutoplayGqlHeaders(forceRotateDeviceId, platform) {
        if (forceRotateDeviceId || !spAnonSwapDeviceId || spAnonSwapDeviceId === spDeviceId) {
            var chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
            var nextId = '';
            for (var i = 0; i < 32; i++) {
                nextId += chars.charAt(Math.floor(Math.random() * chars.length));
            }
            if (nextId === spDeviceId) {
                nextId = 'a' + nextId.slice(1);
            }
            spAnonSwapDeviceId = nextId;
        }
        // Jeton strictement anonyme et isolé de la session principale :
        // aucun Authorization (OAuth), aucun Client-Integrity / Client-Session-Id lié
        // au compte connecté, et Client-ID Android d'XtraPlus pour les flux android/*.
        return {
            'Client-ID': platform === 'android' ? SP_ANDROID_CLIENT_ID : SP_CLIENT_ID,
            'X-Device-Id': spAnonSwapDeviceId,
            'Content-Type': 'application/json'
        };
    }

    function spBuildAuthenticatedFallbackGqlHeaders() {
        var headers = {
            'Client-ID': (spHeaders && spHeaders['Client-ID']) || SP_CLIENT_ID,
            'X-Device-Id': spDeviceId || spAnonSwapDeviceId || 'anon0000000000000000000000000000',
            'Content-Type': 'application/json'
        };
        if (typeof SP_HEADER_NAMES !== 'undefined' && Array.isArray(SP_HEADER_NAMES)) {
            SP_HEADER_NAMES.forEach(function (name) {
                if (name !== 'Client-ID' && spHeaders && spHeaders[name]) {
                    headers[name] = spHeaders[name];
                }
            });
        }
        return headers;
    }

    function spHasSwapAdUrlPattern(rawUrl) {
        if (!rawUrl) return false;
        return rawUrl.indexOf('/adsquared/') >= 0 ||
            rawUrl.indexOf('/_404/') >= 0 ||
            rawUrl.indexOf('/processing') >= 0;
    }

    // Détecte si une playlist média (.m3u8) du lecteur swap contient une coupure pub active
    // ou des segments publicitaires cousus (Amazon / stitched-ad / CUE-OUT).
    // Ignore les manifestes maîtres (#EXT-X-STREAM-INF) et les pubs latérales inoffensives (twitch-maf-ad).
    function spSwapPlaylistHasAds(text) {
        if (!text || typeof text !== 'string') return false;
        if (text.indexOf('#EXT-X-STREAM-INF') >= 0) return false;
        var lines = text.replace(/\r/g, '').split('\n');
        var inCue = false;
        var pendingPdt = 0;
        var lastLiveEndPdt = 0;
        var liveTailCount = 0;
        var activeDateRangeEnd = 0;
        var hasUnboundedAdDateRange = false;
        var podHasMore = false;
        for (var i = 0; i < lines.length; i++) {
            var ln = lines[i].trim();
            if (!ln) continue;
            if (ln.indexOf('#EXT-X-PROGRAM-DATE-TIME:') === 0) {
                pendingPdt = Date.parse(ln.substring(25).trim()) || 0;
                continue;
            }
            if (ln.indexOf('#EXT-X-CUE-OUT') === 0) {
                inCue = true;
                return true;
            }
            if (ln.indexOf('#EXT-X-CUE-IN') === 0) {
                inCue = false;
                continue;
            }
            if (
                ln.indexOf('#EXT-X-DATERANGE') === 0 &&
                !/twitch-maf-ad|X-TTV-MAF-AD/i.test(ln) &&
                /stitched-ad|twitch-stitched|X-TV-TWITCH-AD/i.test(ln)
            ) {
                var startMatch = ln.match(/START-DATE="([^"]+)"/);
                var durMatch = ln.match(/(?:^|,)DURATION=([0-9.]+)/);
                var posMatch = ln.match(/X-TV-TWITCH-AD-POD-POSITION="([0-9]+)"/);
                var lenMatch = ln.match(/X-TV-TWITCH-AD-POD-LENGTH="([0-9]+)"/);
                var stMs = startMatch ? Date.parse(startMatch[1]) : NaN;
                var durSec = durMatch ? parseFloat(durMatch[1]) : NaN;
                if (posMatch && lenMatch) {
                    var pPos = parseInt(posMatch[1], 10);
                    var pLen = parseInt(lenMatch[1], 10);
                    if (!isNaN(pPos) && pLen > 0 && (pPos + 1) < pLen) {
                        podHasMore = true;
                    }
                }
                if (!isNaN(stMs) && durSec > 0) {
                    activeDateRangeEnd = Math.max(activeDateRangeEnd, stMs + (durSec * 1000));
                } else {
                    hasUnboundedAdDateRange = true;
                }
                continue;
            }
            if (ln.indexOf('#EXT-X-TWITCH-PREFETCH:') === 0) {
                var prefUrl = ln.substring(23).trim();
                if (inCue || spHasSwapAdUrlPattern(prefUrl)) {
                    return true;
                }
                continue;
            }
            if (ln.indexOf('#EXT-X-PART:') === 0 || ln.indexOf('#EXT-X-PRELOAD-HINT:') === 0) {
                var partUriM = ln.match(/URI="([^"]+)"/);
                if (partUriM && (inCue || spHasSwapAdUrlPattern(partUriM[1]))) {
                    return true;
                }
                continue;
            }
            if (ln.indexOf('#EXTINF:') === 0 && i + 1 < lines.length) {
                var dur = parseFloat(ln.substring(8)) || 2;
                var segUri = lines[i + 1].trim();
                var isLiveSeg = ln.indexOf(',live') >= 0 && !inCue && !spHasSwapAdUrlPattern(segUri);
                if (!isLiveSeg) {
                    return true;
                }
                liveTailCount++;
                if (pendingPdt > 0) {
                    lastLiveEndPdt = pendingPdt + (dur * 1000);
                } else if (lastLiveEndPdt > 0) {
                    lastLiveEndPdt += (dur * 1000);
                }
                pendingPdt = 0;
            }
        }
        if (podHasMore || hasUnboundedAdDateRange) {
            return true;
        }
        if (activeDateRangeEnd > 0) {
            var refPdt = lastLiveEndPdt > 0 ? lastLiveEndPdt : Date.now();
            if (refPdt < activeDateRangeEnd + 1500 || liveTailCount < 3) {
                return true;
            }
        }
        return false;
    }

    // Nettoie une playlist média du lecteur swap :
    // - retire toutes les balises de pub (#EXT-X-DATERANGE, #EXT-X-CUE-*, #EXT-X-SCTE35*)
    // - promeut jusqu'à maxPrefetchPromote lignes #EXT-X-TWITCH-PREFETCH en vrais segments
    //   #EXTINF:2.000,live horodatés (façon HlsPlaylistParser d'XtraATV) pour aligner la
    //   latence d'hls.js (~2–3 s) sur celle d'Amazon IVS
    // - en dernier recours (stripAdSegments), retire aussi chaque segment publicitaire.
    function spCleanSwapMediaPlaylist(text, channel, stripAdSegments, maxPrefetchPromote, prefetchUrlMap) {
        if (!text || typeof text !== 'string' || text.indexOf('#EXT-X-STREAM-INF') >= 0) {
            return text;
        }
        var lines = text.replace(/\r/g, '').split('\n');
        var prefetchLimit = typeof maxPrefetchPromote === 'number' ? Math.max(0, maxPrefetchPromote) : 2;
        var isAdMeta = function (ln) {
            return (ln.indexOf('#EXT-X-DATERANGE') === 0 && /stitched-ad|twitch-stitched|twitch-ad|X-TV-TWITCH-AD|twitch-maf-ad|X-TTV-MAF-AD/i.test(ln)) ||
                /^#EXT-X-(?:SCTE35|CUE-OUT|CUE-OUT-CONT|CUE-IN)/i.test(ln) ||
                (ln.charAt(0) === '#' && /X-TV-TWITCH-AD|X-TTV-MAF-AD/i.test(ln));
        };
        if (!stripAdSegments) {
            var metaCleaned = [];
            var seenSegUris = {};
            var inCueClean = false;
            var pendingPdtMs = 0;
            var runningEndPdtMs = 0;
            var lastLiveDurSec = 2.0;
            var lastSegWasLive = true;
            var sawEndList = false;
            var pendingPrefetches = [];
            for (var c = 0; c < lines.length; c++) {
                var rawLn = lines[c];
                var trLn = rawLn.trim();
                if (!trLn) continue;
                if (trLn.indexOf('#EXT-X-ENDLIST') === 0) { sawEndList = true; metaCleaned.push(rawLn); continue; }
                if (trLn.indexOf('#EXT-X-CUE-OUT') === 0) { inCueClean = true; continue; }
                if (trLn.indexOf('#EXT-X-CUE-IN') === 0) { inCueClean = false; continue; }
                if (isAdMeta(trLn)) continue;
                if (trLn.indexOf('#EXT-X-TWITCH-PREFETCH:') === 0) {
                    var pfUri = trLn.substring(23).trim();
                    if (pfUri && !inCueClean && lastSegWasLive && !spHasSwapAdUrlPattern(pfUri)) {
                        pendingPrefetches.push(pfUri);
                    }
                    continue;
                }
                if (trLn.indexOf('#EXT-X-PROGRAM-DATE-TIME:') === 0) {
                    pendingPdtMs = Date.parse(trLn.substring(25).trim()) || 0;
                    metaCleaned.push(rawLn);
                    continue;
                }
                if (trLn.indexOf('#EXTINF:') === 0 && c + 1 < lines.length) {
                    var segDur = parseFloat(trLn.substring(8)) || 2.0;
                    var segU = lines[c + 1].trim();
                    var segLive = trLn.indexOf(',live') >= 0 && !inCueClean && !spHasSwapAdUrlPattern(segU);
                    lastSegWasLive = segLive;
                    if (segU) {
                        seenSegUris[segU] = true;
                    }
                    if (segLive) {
                        if (segDur >= 1.5 && segDur <= 2.5) {
                            lastLiveDurSec = segDur;
                        }
                        if (pendingPdtMs > 0) {
                            runningEndPdtMs = pendingPdtMs + (segDur * 1000);
                        } else if (runningEndPdtMs > 0) {
                            runningEndPdtMs += (segDur * 1000);
                        }
                    }
                    pendingPdtMs = 0;
                    metaCleaned.push(rawLn);
                    metaCleaned.push(lines[++c]);
                    continue;
                }
                metaCleaned.push(rawLn);
            }
            if (prefetchLimit > 0 && !sawEndList && lastSegWasLive && pendingPrefetches.length > 0) {
                var promotedCount = 0;
                var prefNow = Date.now();
                var prefDurStr = lastLiveDurSec.toFixed(3);
                for (var pIdx = 0; pIdx < pendingPrefetches.length && promotedCount < prefetchLimit; pIdx++) {
                    var pUrl = pendingPrefetches[pIdx];
                    if (!pUrl || seenSegUris[pUrl]) continue;
                    seenSegUris[pUrl] = true;
                    if (runningEndPdtMs > 0) {
                        metaCleaned.push('#EXT-X-PROGRAM-DATE-TIME:' + new Date(Math.round(runningEndPdtMs)).toISOString());
                        runningEndPdtMs += (lastLiveDurSec * 1000);
                    }
                    metaCleaned.push('#EXTINF:' + prefDurStr + ',live');
                    metaCleaned.push(pUrl);
                    if (prefetchUrlMap && typeof prefetchUrlMap === 'object') {
                        prefetchUrlMap[pUrl] = prefNow;
                    }
                    promotedCount++;
                }
            }
            return metaCleaned.join('\n');
        }
        var headers = [];
        var segments = [];
        var inCue = false;
        var pendingPdtLine = '';
        var pendingMapLine = '';
        var pendingDisc = false;
        var mediaSeq = 0;
        var discSeq = 0;
        var sawFirstSeg = false;
        var seenStripUris = {};
        var stripLastLiveDur = 2.0;
        var stripLastLiveEndPdt = 0;
        for (var i = 0; i < lines.length; i++) {
            var ln = lines[i];
            var trimmed = ln.trim();
            if (!trimmed) continue;
            if (trimmed.indexOf('#EXT-X-CUE-OUT') === 0) { inCue = true; continue; }
            if (trimmed.indexOf('#EXT-X-CUE-IN') === 0) { inCue = false; continue; }
            if (isAdMeta(trimmed)) continue;
            if (trimmed.indexOf('#EXT-X-TWITCH-PREFETCH:') === 0) {
                var pf = trimmed.substring(23).trim();
                if (pf && !inCue && !spHasSwapAdUrlPattern(pf) && (!segments.length || segments[segments.length - 1].isLive)) {
                    segments.push({ isPrefetch: true, isLive: true, uriLine: pf, rawLine: trimmed });
                }
                continue;
            }
            if (trimmed.indexOf('#EXT-X-PART:') === 0 || trimmed.indexOf('#EXT-X-PRELOAD-HINT:') === 0) {
                continue;
            }
            if (trimmed.indexOf('#EXT-X-PROGRAM-DATE-TIME:') === 0) {
                pendingPdtLine = trimmed;
                sawFirstSeg = true;
                continue;
            }
            if (trimmed.indexOf('#EXT-X-MAP:') === 0) {
                pendingMapLine = trimmed;
                sawFirstSeg = true;
                continue;
            }
            if (trimmed === '#EXT-X-DISCONTINUITY') {
                pendingDisc = true;
                sawFirstSeg = true;
                continue;
            }
            if (trimmed.indexOf('#EXTINF:') === 0 && i + 1 < lines.length) {
                sawFirstSeg = true;
                var uri = lines[++i].trim();
                var durParsed = parseFloat(trimmed.substring(8)) || 2.0;
                var isLive = trimmed.indexOf(',live') >= 0 && !inCue && !spHasSwapAdUrlPattern(uri);
                if (uri) seenStripUris[uri] = true;
                if (isLive) {
                    if (durParsed >= 1.5 && durParsed <= 2.5) stripLastLiveDur = durParsed;
                    var pdtVal = pendingPdtLine ? (Date.parse(pendingPdtLine.substring(25).trim()) || 0) : 0;
                    if (pdtVal > 0) {
                        stripLastLiveEndPdt = pdtVal + (durParsed * 1000);
                    } else if (stripLastLiveEndPdt > 0) {
                        stripLastLiveEndPdt += (durParsed * 1000);
                    }
                }
                var segObj = {
                    isPrefetch: false,
                    isLive: isLive,
                    pdtLine: pendingPdtLine,
                    mapLine: pendingMapLine,
                    disc: pendingDisc,
                    extinfLine: trimmed,
                    uriLine: uri,
                    seq: mediaSeq + segments.filter(function (x) { return !x.isPrefetch; }).length
                };
                if (isLive && channel) {
                    spLastCleanSwapSegByCh[channel] = segObj;
                }
                segments.push(segObj);
                pendingPdtLine = '';
                pendingMapLine = '';
                pendingDisc = false;
                continue;
            }
            if (!sawFirstSeg) {
                if (trimmed.indexOf('#EXT-X-MEDIA-SEQUENCE:') === 0) {
                    mediaSeq = parseInt(trimmed.substring(22).trim(), 10) || 0;
                    continue;
                }
                if (trimmed.indexOf('#EXT-X-DISCONTINUITY-SEQUENCE:') === 0) {
                    discSeq = parseInt(trimmed.substring(30).trim(), 10) || 0;
                    continue;
                }
                headers.push(trimmed);
            }
        }
        var realSegs = segments.filter(function (x) { return !x.isPrefetch; });
        var firstKeepIdx = -1;
        var droppedDisc = 0;
        for (var s = 0; s < realSegs.length; s++) {
            if (realSegs[s].isLive) {
                firstKeepIdx = s;
                break;
            }
            if (realSegs[s].disc) droppedDisc++;
        }
        var out = headers.slice();
        if (firstKeepIdx < 0) {
            var fallbackSeg = channel ? spLastCleanSwapSegByCh[channel] : null;
            if (fallbackSeg) {
                out.push('#EXT-X-MEDIA-SEQUENCE:' + fallbackSeg.seq);
                if (discSeq + droppedDisc > 0) out.push('#EXT-X-DISCONTINUITY-SEQUENCE:' + (discSeq + droppedDisc));
                if (fallbackSeg.mapLine) out.push(fallbackSeg.mapLine);
                if (fallbackSeg.pdtLine) out.push(fallbackSeg.pdtLine);
                out.push(fallbackSeg.extinfLine);
                out.push(fallbackSeg.uriLine);
            } else {
                out.push('#EXT-X-MEDIA-SEQUENCE:' + (mediaSeq + realSegs.length));
                if (discSeq + droppedDisc > 0) out.push('#EXT-X-DISCONTINUITY-SEQUENCE:' + (discSeq + droppedDisc));
            }
            return out.join('\n');
        }
        out.push('#EXT-X-MEDIA-SEQUENCE:' + (mediaSeq + firstKeepIdx));
        if (discSeq + droppedDisc > 0) {
            out.push('#EXT-X-DISCONTINUITY-SEQUENCE:' + (discSeq + droppedDisc));
        }
        var needDiscNext = false;
        var stripPromoted = 0;
        var stripPrefNow = Date.now();
        for (var k = 0; k < segments.length; k++) {
            var item = segments[k];
            if (item.isPrefetch) {
                if (prefetchLimit > 0 && stripPromoted < prefetchLimit && item.uriLine && !seenStripUris[item.uriLine]) {
                    seenStripUris[item.uriLine] = true;
                    if (stripLastLiveEndPdt > 0) {
                        out.push('#EXT-X-PROGRAM-DATE-TIME:' + new Date(Math.round(stripLastLiveEndPdt)).toISOString());
                        stripLastLiveEndPdt += (stripLastLiveDur * 1000);
                    }
                    out.push('#EXTINF:' + stripLastLiveDur.toFixed(3) + ',live');
                    out.push(item.uriLine);
                    if (prefetchUrlMap && typeof prefetchUrlMap === 'object') {
                        prefetchUrlMap[item.uriLine] = stripPrefNow;
                    }
                    stripPromoted++;
                }
                continue;
            }
            if (item.seq < mediaSeq + firstKeepIdx) continue;
            if (!item.isLive) {
                needDiscNext = true;
                continue;
            }
            if ((item.disc || needDiscNext) && item.seq > mediaSeq + firstKeepIdx) {
                out.push('#EXT-X-DISCONTINUITY');
            }
            needDiscNext = false;
            if (item.mapLine) out.push(item.mapLine);
            if (item.pdtLine) out.push(item.pdtLine);
            out.push(item.extinfLine);
            out.push(item.uriLine);
        }
        return out.join('\n');
    }

    function spParseAutoplayMaster(masterText, masterUrl) {
        if (!masterText || masterText.indexOf('#EXTM3U') < 0) {
            return null;
        }
        var lines = masterText.replace(/\r/g, '').split('\n');
        var mediaNames = {};
        var best = null;
        var i;
        for (i = 0; i < lines.length; i++) {
            var mLine = lines[i];
            if (mLine.indexOf('#EXT-X-MEDIA:') === 0) {
                var gidMatch = mLine.match(/GROUP-ID="([^"]+)"/);
                var nameMatch = mLine.match(/NAME="([^"]+)"/);
                if (gidMatch && nameMatch) {
                    mediaNames[gidMatch[1]] = nameMatch[1];
                }
            }
        }
        for (i = 0; i < lines.length - 1; i++) {
            var line = lines[i];
            if (line.indexOf('#EXT-X-STREAM-INF:') !== 0) {
                continue;
            }
            var rawTarget = '';
            for (var j = i + 1; j < lines.length; j++) {
                var cand = lines[j].trim();
                if (!cand) continue;
                if (cand.charAt(0) !== '#') {
                    rawTarget = cand;
                }
                break;
            }
            if (!rawTarget) continue;
            var videoGroupMatch = line.match(/VIDEO="([^"]+)"/);
            var videoGroup = videoGroupMatch ? videoGroupMatch[1] : '';
            if (videoGroup === 'audio_only') continue;
            var codecsMatch = line.match(/CODECS="([^"]+)"/);
            var codecs = codecsMatch ? codecsMatch[1] : '';
            if (/hvc1|hev1|av01/i.test(codecs)) continue;
            if (/IVS-GROUPS/i.test(line) && /portrait/i.test(line)) continue;
            var resMatch = line.match(/RESOLUTION=(\d+)x(\d+)/);
            var width = resMatch ? (parseInt(resMatch[1], 10) || 0) : 0;
            var height = resMatch ? (parseInt(resMatch[2], 10) || 0) : 0;
            if (width > 0 && height > width) continue;
            var bwMatch = line.match(/BANDWIDTH=(\d+)/);
            var bw = bwMatch ? (parseInt(bwMatch[1], 10) || 0) : 0;
            var fpsMatch = line.match(/FRAME-RATE=([\d.]+)/);
            var fps = fpsMatch ? Math.round(parseFloat(fpsMatch[1]) || 0) : 0;
            var resolvedUrl = rawTarget;
            try {
                resolvedUrl = new URL(rawTarget, masterUrl).href;
            } catch (eUrl) {}
            var label = mediaNames[videoGroup] || '';
            if (label) {
                label = label.replace(/\s*\(source\)\s*/i, '');
            } else if (height > 0) {
                label = height + 'p' + (fps >= 50 ? fps : '');
            }
            var score = (height * 10000000) + bw;
            if (!best || score > best.score) {
                best = {
                    url: resolvedUrl,
                    qualityLabel: label,
                    height: height,
                    bandwidth: bw,
                    score: score
                };
            }
        }
        return best;
    }

    function spRequestAutoplayAccessToken(ch, useFullQuery, candidate, useAuthFallback, forceRotateDevice) {
        var cand = candidate || SP_SWAP_CANDIDATES[0];
        var vars = {
            isLive: true,
            login: ch,
            isVod: false,
            vodID: '',
            playerType: cand.playerType || 'autoplay',
            platform: cand.platform || 'android'
        };
        var payload = useFullQuery
            ? {
                operationName: 'PlaybackAccessToken_Template',
                query: SP_AUTOPLAY_GQL_QUERY,
                variables: vars
            }
            : {
                operationName: 'PlaybackAccessToken',
                variables: vars,
                extensions: {
                    persistedQuery: {
                        version: 1,
                        sha256Hash: SP_AUTOPLAY_TOKEN_HASH
                    }
                }
            };
        var fetchInit = {
            method: 'POST',
            credentials: useAuthFallback ? 'same-origin' : 'omit',
            referrerPolicy: 'no-referrer',
            cache: 'no-store',
            headers: useAuthFallback
                ? spBuildAuthenticatedFallbackGqlHeaders()
                : spBuildAutoplayGqlHeaders(!!forceRotateDevice, vars.platform),
            body: JSON.stringify(payload)
        };
        return spNativeFetch('https://gql.twitch.tv/gql', fetchInit)
            .then(function (r) { return r && r.ok ? r.json() : null; })
            .then(function (json) {
                var tok = json && json.data && json.data.streamPlaybackAccessToken;
                if (tok && tok.value && tok.signature) {
                    return tok;
                }
                if (!useFullQuery) {
                    return spRequestAutoplayAccessToken(ch, true, cand, useAuthFallback, false);
                }
                return null;
            })
            .catch(function () {
                if (!useFullQuery) {
                    return spRequestAutoplayAccessToken(ch, true, cand, useAuthFallback, false);
                }
                return null;
            });
    }

    function spBuildSwapMasterUrl(ch, token, cand) {
        var plat = (cand && cand.platform) || 'android';
        return 'https://usher.ttvnw.net/api/v2/channel/hls/' + encodeURIComponent(ch) + '.m3u8' +
            '?allow_source=true&allow_audio_only=true&fast_bread=true' +
            '&include_unavailable=true&multigroup_video=false' +
            '&p=' + Math.floor(Math.random() * 9999999) +
            '&platform=' + encodeURIComponent(plat) +
            '&playlist_include_framerate=true&supported_codecs=avc1' +
            '&sig=' + encodeURIComponent(token.signature) +
            '&token=' + encodeURIComponent(token.value);
    }

    function spProbeSwapCandidate(ch, candIdx, verifyMediaClean, useAuthFallback, rotateDevice) {
        var cand = SP_SWAP_CANDIDATES[candIdx] || SP_SWAP_CANDIDATES[0];
        return spRequestAutoplayAccessToken(ch, false, cand, !!useAuthFallback, !!rotateDevice)
            .then(function (token) {
                if (!token || !token.value || !token.signature) {
                    return null;
                }
                var masterUrl = spBuildSwapMasterUrl(ch, token, cand);
                return spNativeFetch(masterUrl, { credentials: 'omit' })
                    .then(function (r) { return r && r.ok ? r.text() : ''; })
                    .catch(function () { return ''; })
                    .then(function (masterText) {
                        var best = spParseAutoplayMaster(masterText, masterUrl);
                        if (!best && (!masterText || masterText.indexOf('#EXTM3U') < 0)) {
                            return null;
                        }
                        var entry = {
                            channel: ch,
                            masterUrl: masterUrl,
                            bestMediaUrl: best && best.url ? best.url : masterUrl,
                            qualityLabel: best && best.qualityLabel ? best.qualityLabel : '',
                            playerType: cand.playerType,
                            candidateIdx: candIdx,
                            hasAds: false,
                            stripAdsFallback: false,
                            fetchedAt: Date.now()
                        };
                        if (!verifyMediaClean || !entry.bestMediaUrl || entry.bestMediaUrl === masterUrl) {
                            return entry;
                        }
                        return spNativeFetch(entry.bestMediaUrl, { credentials: 'omit' })
                            .then(function (mr) { return mr && mr.ok ? mr.text() : ''; })
                            .catch(function () { return ''; })
                            .then(function (mediaText) {
                                if (mediaText && spSwapPlaylistHasAds(mediaText)) {
                                    entry.hasAds = true;
                                }
                                return entry;
                            });
                    });
            })
            .catch(function () { return null; });
    }

    function spFetchAutoplayStreamInfo(channel, forceFresh, startCandidateIdx) {
        var ch = String(channel || '').trim().toLowerCase();
        if (!ch) {
            return Promise.resolve(null);
        }
        var startIdx = (typeof startCandidateIdx === 'number' && startCandidateIdx >= 0) ? startCandidateIdx : 0;
        var now = Date.now();
        var cached = spAutoplayCache[ch];
        if (!forceFresh && startIdx === 0 && cached && (now - cached.fetchedAt) < SP_AUTOPLAY_CACHE_TTL_MS) {
            return Promise.resolve(cached);
        }
        if (!forceFresh && startIdx === 0 && spAutoplayPending[ch]) {
            return spAutoplayPending[ch];
        }
        // Si on redemande un flux en pleine coupure pub (rotation suite à une pub détectée
        // dans le 1er flux ou rafraîchissement forcé), on vérifie que la playlist média est propre
        // et on sonde les candidats anonymes restants EN PARALLÈLE (gain de 1,5 à 3 s à l'entrée).
        var verifyClean = Boolean(startIdx > 0 || (forceFresh && spAd && spAd.active));

        function runParallelRotation(fromIdx) {
            return new Promise(function (resolve) {
                var indices = [];
                for (var idx = fromIdx; idx < SP_SWAP_CANDIDATES.length; idx++) {
                    indices.push(idx);
                }
                if (!indices.length) {
                    if (spHeaders && spHeaders.Authorization) {
                        spProbeSwapCandidate(ch, 0, false, true, false).then(resolve, function () { resolve(null); });
                    } else {
                        resolve(null);
                    }
                    return;
                }
                var settled = false;
                var pendingCount = indices.length;
                var bestClean = null;
                var bestTainted = null;
                var graceTimer = null;

                function finishWith(winner) {
                    if (settled) return;
                    settled = true;
                    if (graceTimer) {
                        clearTimeout(graceTimer);
                        graceTimer = null;
                    }
                    if (winner && !winner.hasAds) {
                        spAutoplayCache[ch] = winner;
                    }
                    resolve(winner);
                }

                indices.forEach(function (candIdx) {
                    spProbeSwapCandidate(ch, candIdx, true, false, true)
                        .then(function (entry) {
                            if (settled) return;
                            if (entry) {
                                if (!entry.hasAds) {
                                    if (!bestClean || candIdx < bestClean.candidateIdx) {
                                        bestClean = entry;
                                    }
                                    // Si le candidat le plus prioritaire répond propre, on l'utilise immédiatement ;
                                    // sinon on laisse 180 ms au candidat supérieur avant de basculer sans attendre.
                                    if (candIdx === fromIdx) {
                                        finishWith(bestClean);
                                        return;
                                    }
                                    if (!graceTimer) {
                                        graceTimer = setTimeout(function () {
                                            finishWith(bestClean);
                                        }, 180);
                                    }
                                } else if (!bestTainted || candIdx < bestTainted.candidateIdx) {
                                    bestTainted = entry;
                                }
                            }
                        })
                        .catch(function () {})
                        .then(function () {
                            pendingCount--;
                            if (settled || pendingCount > 0) return;
                            if (bestClean) {
                                finishWith(bestClean);
                            } else if (bestTainted) {
                                bestTainted.stripAdsFallback = true;
                                finishWith(bestTainted);
                            } else if (spHeaders && spHeaders.Authorization) {
                                spProbeSwapCandidate(ch, 0, false, true, false).then(finishWith, function () { finishWith(null); });
                            } else {
                                finishWith(null);
                            }
                        });
                });
            });
        }

        function runFastInitial(idx) {
            return spProbeSwapCandidate(ch, idx, false, false, false).then(function (entry) {
                if (entry) {
                    spAutoplayCache[ch] = entry;
                    return entry;
                }
                return runParallelRotation(idx + 1);
            });
        }

        var p = (verifyClean ? runParallelRotation(startIdx) : runFastInitial(startIdx))
            .catch(function () { return null; })
            .then(function (res) {
                if (spAutoplayPending[ch] === p) {
                    delete spAutoplayPending[ch];
                }
                return res;
            });
        if (startIdx === 0 && !forceFresh) {
            spAutoplayPending[ch] = p;
        }
        return p;
    }

    function spWarmAutoplayForChannel(channel) {
        if (scriptIsOff() || isDashboardOnlyTab || !channel || !vaftPlaybackOn()) {
            return;
        }
        var ch = String(channel).trim().toLowerCase();
        if (!ch) return;
        var cached = spAutoplayCache[ch];
        if (cached && (Date.now() - cached.fetchedAt) < (SP_AUTOPLAY_CACHE_TTL_MS - 90000)) {
            return;
        }
        spFetchAutoplayStreamInfo(ch, false);
    }

    function spInjectAutoplayCSS() {
        if (document.getElementById('tp9-sp-autoplay-style')) {
            return;
        }
        var style = document.createElement('style');
        style.id = 'tp9-sp-autoplay-style';
        style.textContent =
            '#tp9-sp-autoplay-overlay{position:absolute;inset:0;z-index:auto;background:#000;' +
            'pointer-events:none!important;opacity:0;transition:opacity .1s linear;overflow:hidden}' +
            '#tp9-sp-autoplay-overlay.tp9-sp-autoplay-visible{opacity:1}' +
            '.tp9-sp-autoplay-video{width:100%;height:100%;object-fit:contain;display:block;' +
            'pointer-events:none!important;background:#000}' +
            '.video-player:has(#tp9-sp-autoplay-overlay.tp9-sp-autoplay-visible.tp9-sp-autoplay-playing) .tw-loading-spinner,' +
            '.video-player:has(#tp9-sp-autoplay-overlay.tp9-sp-autoplay-visible.tp9-sp-autoplay-playing) [data-a-target="player-overlay-loading-spinner"]{' +
            'opacity:0!important;visibility:hidden!important;pointer-events:none!important}';
        (document.head || document.documentElement).appendChild(style);
    }

    function spFindMiniPlayerVideo() {
        if (typeof document === 'undefined' || !document.querySelectorAll) {
            return null;
        }
        try {
            var vids = document.querySelectorAll(
                '.persistent-player--mini video, [data-a-player-state="mini"] video, .persistent-player video, .video-player video'
            );
            for (var i = 0; i < vids.length; i++) {
                var v = vids[i];
                if (!v || isOwnPlayerVideo(v) || isPreviewOrAuxiliaryVideo(v) || isAdVideoElement(v)) {
                    continue;
                }
                if (
                    v.closest &&
                    v.closest(
                        '.front-page-carousel, [data-a-target="front-page-carousel"], ' +
                        '[data-a-player-type="frontpage"], [class*="front-page-carousel"], ' +
                        '[class*="featured-content-carousel"]'
                    )
                ) {
                    continue;
                }
                if (
                    isMiniPlayerVideo(v) ||
                    (v.closest && v.closest('.persistent-player--mini, [data-a-player-state="mini"], .persistent-player'))
                ) {
                    return v;
                }
            }
        } catch (e) {}
        return null;
    }

    function spPlaybackVideo() {
        if (typeof getTestChannel === 'function' && getTestChannel()) {
            return adCleanPlaybackVideo();
        }
        return spFindMiniPlayerVideo();
    }

    function spGetActiveTargetChannel() {
        var urlCh = typeof getTestChannel === 'function' ? getTestChannel() : null;
        if (urlCh) {
            return String(urlCh).toLowerCase();
        }
        var wCh = typeof getWatchedChannel === 'function' ? getWatchedChannel() : null;
        if (wCh) {
            return String(wCh).toLowerCase();
        }
        var miniV = spFindMiniPlayerVideo();
        if (miniV) {
            var floatCh =
                (typeof getFloatingPlayerChannel === 'function' && getFloatingPlayerChannel(miniV)) ||
                (typeof getLivePlayerChannel === 'function' && getLivePlayerChannel()) ||
                spAutoplayChannel ||
                (spAd && spAd.channel) ||
                null;
            return floatCh ? String(floatCh).toLowerCase() : null;
        }
        return null;
    }

    function spPositionAutoplayOverlay(targetMainVideo) {
        if (!spAutoplayOverlay) return;
        var mainVideo = targetMainVideo || spPlaybackVideo();
        var host = mainVideo && mainVideo.parentElement;
        if (!host) return;
        if (spAutoplayOverlay.parentNode !== host || spAutoplayOverlay.previousSibling !== mainVideo) {
            host.insertBefore(spAutoplayOverlay, mainVideo.nextSibling);
        }
        if (dvrOverlay && typeof positionDvrOverlay === 'function') {
            positionDvrOverlay();
        }
    }

    function spBufferedEndAt(video) {
        if (!video || !video.buffered || !video.buffered.length) {
            return video ? (video.currentTime || 0) : 0;
        }
        try {
            for (var i = 0; i < video.buffered.length; i++) {
                if (
                    video.buffered.start(i) <= video.currentTime + 0.6 &&
                    video.buffered.end(i) >= video.currentTime
                ) {
                    return video.buffered.end(i);
                }
            }
            return video.buffered.end(video.buffered.length - 1);
        } catch (e) {
            return video.currentTime || 0;
        }
    }

    function spBufferedStartAt(video, refTime) {
        if (!video || !video.buffered || !video.buffered.length) {
            return 0;
        }
        var ref = typeof refTime === 'number' ? refTime : (video.currentTime || 0);
        try {
            for (var i = 0; i < video.buffered.length; i++) {
                if (
                    video.buffered.start(i) <= ref + 0.6 &&
                    video.buffered.end(i) >= ref - 0.6
                ) {
                    return video.buffered.start(i);
                }
            }
            return video.buffered.start(video.buffered.length - 1);
        } catch (e) {
            return 0;
        }
    }

    function spUpdateAutoplayPdtMapping(fragments) {
        if (!Array.isArray(fragments) || !fragments.length) return;
        var curT = spAutoplayVideo ? (spAutoplayVideo.currentTime || 0) : 0;
        var matchedFrag = null;
        var lastPdtFrag = null;
        for (var i = 0; i < fragments.length; i++) {
            var f = fragments[i];
            if (!f || !(f.programDateTime > 0) || !Number.isFinite(f.start)) {
                continue;
            }
            lastPdtFrag = f;
            var fDur = f.duration || 2;
            if (curT > 0 && curT >= (f.start - 0.5) && curT <= (f.start + fDur + 0.5)) {
                matchedFrag = f;
            }
        }
        var refFrag = matchedFrag || lastPdtFrag;
        if (refFrag) {
            spAutoplayPdtZeroMs = refFrag.programDateTime - (refFrag.start * 1000);
        }
        if (lastPdtFrag) {
            spAutoplayLastEndPdt = lastPdtFrag.programDateTime + ((lastPdtFrag.duration || 2) * 1000);
        }
    }

    function spGetAutoplayCurrentPdt() {
        if (!spAutoplayVideo || !(spAutoplayPdtZeroMs > 0)) {
            return 0;
        }
        return spAutoplayPdtZeroMs + ((spAutoplayVideo.currentTime || 0) * 1000);
    }

    function spEstimateMainCurrentPdt(mainVideo) {
        if (mainVideo && spMainAdBoundaryTime !== null && spMainBoundaryEndPdt > 0) {
            var remSec = Math.max(0, spMainAdBoundaryTime - (mainVideo.currentTime || 0));
            return spMainBoundaryEndPdt - (remSec * 1000);
        }
        var clkOff = (typeof spServerClockOffsetMs !== 'undefined' && spServerClockOffsetMs) ? spServerClockOffsetMs : 0;
        var approxServerNow = Date.now() + clkOff;
        var liveZero = typeof spMainLivePdtZeroMs !== 'undefined' ? spMainLivePdtZeroMs : 0;
        var liveCh = typeof spMainLivePdtChannel !== 'undefined' ? spMainLivePdtChannel : '';
        if (
            mainVideo &&
            liveZero > 0 &&
            (mainVideo.currentTime || 0) > 0.1 &&
            (!liveCh || liveCh === spGetActiveTargetChannel())
        ) {
            var anchoredPdt = liveZero + ((mainVideo.currentTime || 0) * 1000);
            if (Math.abs(approxServerNow - anchoredPdt) < 45000) {
                return anchoredPdt;
            }
        }
        var parts = spPlayerParts(false);
        var lat = spLiveLatency(parts && parts.player);
        if (lat !== null && lat > 0 && lat < 30) {
            return approxServerNow - (lat * 1000);
        }
        return 0;
    }

    function spDismissStuckPlayerHud() {
        if (scriptIsOff() || typeof document === 'undefined' || !document.querySelector) {
            return;
        }
        if (typeof expVodPointerInPlayer !== 'undefined' && expVodPointerInPlayer) {
            return;
        }
        if (isUserExplicitlyPausedLive()) {
            return;
        }
        var player = document.querySelector('.video-player');
        if (!player) {
            return;
        }
        if (
            (typeof dvrMenusOpen === 'function' && dvrMenusOpen()) ||
            (typeof dvrTwitchQualityOpen === 'function' && dvrTwitchQualityOpen()) ||
            (typeof dvrPlayerMenuOpen === 'function' && dvrPlayerMenuOpen(player))
        ) {
            return;
        }
        try {
            if (typeof MouseEvent === 'function') {
                var overlayEl = player.querySelector('[data-a-target="player-overlay-click-handler"], .video-player__overlay');
                var outBody = document.body || document.documentElement || null;
                if (overlayEl && typeof overlayEl.dispatchEvent === 'function') {
                    overlayEl.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, cancelable: true, relatedTarget: outBody }));
                    overlayEl.dispatchEvent(new MouseEvent('mouseleave', { bubbles: false, cancelable: false, relatedTarget: outBody }));
                }
                if (typeof player.dispatchEvent === 'function') {
                    player.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, cancelable: true, relatedTarget: outBody }));
                    player.dispatchEvent(new MouseEvent('mouseleave', { bubbles: false, cancelable: false, relatedTarget: outBody }));
                }
            }
        } catch (eHud) {}
        if (typeof expVodSyncHudIdle === 'function') {
            expVodSyncHudIdle();
        }
    }

    function spGetDesiredEntryPdt(mainVideo) {
        if (spAutoplayVisible && spSwapAnchorPdt > 0 && spSwapAnchorWallMs > 0) {
            return spSwapAnchorPdt + Math.max(0, Date.now() - spSwapAnchorWallMs);
        }
        return spEstimateMainCurrentPdt(mainVideo);
    }

    function spSetMainMutedForAd(mute) {
        var next = !!mute;
        if (spAutoplayMutingMain === next) {
            dvrSyncVolumeFromPlayer(spPlaybackVideo());
            return;
        }
        spAutoplayMutingMain = next;
        dvrSyncVolumeFromPlayer(spPlaybackVideo());
        if (!next) {
            var mainVideo = spPlaybackVideo();
            if (mainVideo) {
                enforceSavedVolumeOnVideoSync(mainVideo);
            }
        }
    }

    function spShowAutoplayVisual(visible) {
        var next = !!visible;
        if (next && !spAutoplayVisible && spSwapAnchorPdt <= 0) {
            var mvNow = spPlaybackVideo();
            var anchor = spEstimateMainCurrentPdt(mvNow);
            if (anchor > 0) {
                spSwapAnchorPdt = anchor;
                spSwapAnchorWallMs = Date.now();
            }
        }
        spAutoplayVisible = next;
        if (spAutoplayOverlay) {
            spAutoplayOverlay.classList.toggle('tp9-sp-autoplay-visible', next);
        }
        dvrSyncVolumeFromPlayer(spPlaybackVideo());
        if (spAutoplayVideo && !dvrAudioBridge) {
            var saved = getSavedChannelVolume(spAutoplayChannel || spGetActiveTargetChannel());
            var baseVol = saved !== null ? Math.max(0, Math.min(1, saved)) : 1;
            var userMuted = Boolean(dvrUserExplicitMuted || baseVol === 0);
            setVideoVolumeRaw(spAutoplayVideo, baseVol, next && (!dvrOverlay || dvrIsLive()) ? userMuted : true);
        }
        if (typeof audioNormScan === 'function') {
            audioNormScan();
        }
        if (typeof audioNormSyncVolumeGain === 'function') {
            audioNormSyncVolumeGain(next ? spAutoplayVideo : spPlaybackVideo());
        }
        if (next && typeof expVodSyncHudIdle === 'function') {
            expVodSyncHudIdle();
        }
    }

    function spAlignAutoplayToPdt(targetPdt) {
        if (!spAutoplayVideo || !(targetPdt > 0) || !(spAutoplayPdtZeroMs > 0)) {
            return false;
        }
        if (!spAutoplayVideo.buffered || !spAutoplayVideo.buffered.length) {
            return false;
        }
        var wantedTime = ((targetPdt - spAutoplayPdtZeroMs) / 1000) + 0.02;
        var bufStart = spAutoplayVideo.buffered.start(0);
        var bufEnd = spAutoplayVideo.buffered.end(spAutoplayVideo.buffered.length - 1);
        if (!(bufEnd > bufStart + 0.40)) {
            return false;
        }
        var edgeMargin = spAutoplayPrefetchMax > 0 ? 0.16 : 0.22;
        var isExact = (wantedTime >= bufStart && wantedTime <= bufEnd - edgeMargin);
        var clamped = Math.max(bufStart + 0.04, Math.min(bufEnd - edgeMargin, wantedTime));
        if (Math.abs((spAutoplayVideo.currentTime || 0) - clamped) > 0.08) {
            try {
                spAutoplayVideo.currentTime = clamped;
            } catch (e) {}
        }
        if (isExact) {
            spAutoplayAlignedExact = true;
        }
        return true;
    }

    function spClearSwapTimer() {
        if (spSwapTimer) {
            clearInterval(spSwapTimer);
            spSwapTimer = null;
        }
    }

    function spCancelReturnToMain() {
        if (spReturnTimer) {
            clearInterval(spReturnTimer);
            spReturnTimer = null;
        }
        spReturnInProgress = false;
        spRestoreMainPlaybackRate();
        if (spAutoplayVideo && spAutoplayVideo.playbackRate && spAutoplayVideo.playbackRate !== 1) {
            try { spAutoplayVideo.playbackRate = 1; } catch (eRate) {}
        }
    }

    function spStopAutoplayOverlay(restoreMainAudio) {
        spAutoplaySessionSeq++;
        spClearSwapTimer();
        spCancelReturnToMain();
        spAutoplayActive = false;
        spAutoplayChannel = null;
        spAutoplayQuality = '';
        spAutoplayPlayerType = 'autoplay';
        spAutoplayCandidateIdx = 0;
        spAutoplayPdtZeroMs = 0;
        spAutoplayLastEndPdt = 0;
        spMainAdBoundaryTime = null;
        spMainBoundaryEndPdt = 0;
        spLastPureAdBufEnd = 0;
        spAutoplayAlignedOnce = false;
        spAutoplayAlignedExact = false;
        spAutoplayStartedWallMs = 0;
        spSwapAnchorPdt = 0;
        spSwapAnchorWallMs = 0;
        spMainPostAdPdtZeroMs = 0;
        spAutoplayRetriedFresh = false;
        spAutoplayPrefetchMax = 1;
        spAutoplayPrefetchUrls = {};
        spAutoplayPrefetchErrCount = 0;
        spAutoplayPrewarmOnly = false;
        spAutoplayVisible = false;
        if (spAutoplayHls) {
            try {
                spAutoplayHls.stopLoad();
                spAutoplayHls.destroy();
            } catch (eHls) {}
            spAutoplayHls = null;
        }
        if (spAutoplayVideo) {
            if (typeof audioNormDetach === 'function') {
                audioNormDetach(spAutoplayVideo, true);
            }
            try {
                spAutoplayVideo.pause();
                spAutoplayVideo.removeAttribute('src');
                spAutoplayVideo.load();
            } catch (eVid) {}
            spAutoplayVideo = null;
        }
        if (spAutoplayOverlay) {
            try {
                spAutoplayOverlay.remove();
            } catch (eDom) {}
            spAutoplayOverlay = null;
        }
        if (restoreMainAudio !== false) {
            spSetMainMutedForAd(false);
        }
        if (typeof audioNormScan === 'function') {
            audioNormScan();
        }
        if (typeof expVodSyncHudIdle === 'function') {
            expVodSyncHudIdle();
        }
    }

    function spSyncAutoplayQualityMeta(qLabel, pType) {
        if (pType && pType !== spAutoplayPlayerType) {
            spAutoplayPlayerType = pType;
            if (spBadgeData && spAutoplayActive) {
                spBadgeData.backupType = pType;
                spRenderBadge();
            }
            if (spAutoplayChannel && typeof spCurrentAdEntry === 'function') {
                var eType = spCurrentAdEntry(spAutoplayChannel);
                if (eType && eType.backup !== pType) {
                    eType.backup = pType;
                    scheduleStatsSave();
                }
            }
        }
        if (!qLabel || qLabel === spAutoplayQuality) {
            return;
        }
        spAutoplayQuality = qLabel;
        if (spBadgeData && (spBadgeData.backupType === 'autoplay' || spAutoplayActive)) {
            spBadgeData.quality = qLabel;
            spRenderBadge();
        }
        if (spAutoplayChannel && typeof spCurrentAdEntry === 'function') {
            var entry = spCurrentAdEntry(spAutoplayChannel);
            if (entry && (entry.backup === 'autoplay' || entry.backup === spAutoplayPlayerType) && entry.quality !== qLabel) {
                entry.quality = qLabel;
                scheduleStatsSave();
            }
        }
    }

    function spDetailsHaveSwapAd(details) {
        if (!details) return false;
        if (typeof details.m3u8 === 'string' && spSwapPlaylistHasAds(details.m3u8)) {
            return true;
        }
        if (Array.isArray(details.fragments)) {
            for (var i = 0; i < details.fragments.length; i++) {
                var frag = details.fragments[i];
                if (!frag) continue;
                var fUrl = frag.url || frag.relurl || '';
                if (spHasSwapAdUrlPattern(fUrl)) return true;
                if (typeof frag.title === 'string' && frag.title.length > 0 && frag.title.indexOf('live') < 0) {
                    return true;
                }
            }
        }
        return false;
    }

    function spCreateSwapPlaylistLoader(BaseLoader, onAdPlaylistDetected, ch, forceStripAds, getPrefetchLimit, prefetchUrlMap) {
        if (typeof BaseLoader !== 'function') return null;
        function SwapPlaylistLoader(config) {
            this.inner = new BaseLoader(config);
            this.stats = this.inner.stats;
            this.context = null;
        }
        SwapPlaylistLoader.prototype.destroy = function () {
            if (this.inner && typeof this.inner.destroy === 'function') {
                this.inner.destroy();
            }
        };
        SwapPlaylistLoader.prototype.abort = function () {
            if (this.inner && typeof this.inner.abort === 'function') {
                this.inner.abort();
            }
        };
        SwapPlaylistLoader.prototype.load = function (context, config, callbacks) {
            var self = this;
            this.context = context;
            var origSuccess = callbacks && callbacks.onSuccess;
            var wrappedCallbacks = Object.assign({}, callbacks, {
                onSuccess: function (response, stats, ctx, networkDetails) {
                    self.stats = stats || self.inner.stats;
                    if (response && typeof response.data === 'string' && response.data.indexOf('#EXT-X-STREAM-INF') < 0) {
                        var hasAds = spSwapPlaylistHasAds(response.data);
                        if (hasAds && !forceStripAds && onAdPlaylistDetected()) {
                            return;
                        }
                        var prefLimit = typeof getPrefetchLimit === 'function' ? getPrefetchLimit() : 2;
                        response = Object.assign({}, response, {
                            data: spCleanSwapMediaPlaylist(response.data, ch, hasAds || !!forceStripAds, prefLimit, prefetchUrlMap)
                        });
                    }
                    if (typeof origSuccess === 'function') {
                        origSuccess(response, stats, ctx, networkDetails);
                    }
                }
            });
            this.inner.load(context, config, wrappedCallbacks);
            this.stats = this.inner.stats;
        };
        return SwapPlaylistLoader;
    }

    function spBootAutoplayHls(ch, seq, forceFresh, startCandIdx) {
        var reqCandIdx = (typeof startCandIdx === 'number' && startCandIdx >= 0) ? startCandIdx : 0;
        spFetchAutoplayStreamInfo(ch, !!forceFresh, reqCandIdx).then(function (info) {
            if (!spAutoplayActive || spAutoplaySessionSeq !== seq || !spAutoplayVideo) {
                return;
            }
            if (!info || (!info.bestMediaUrl && !info.masterUrl)) {
                logEvent('warn', '🛡️ Flux swap sans pub indisponible sur ' + ch + ' : nouvelle tentative en cours');
                return;
            }
            var activeCandIdx = typeof info.candidateIdx === 'number' ? info.candidateIdx : reqCandIdx;
            spAutoplayCandidateIdx = activeCandIdx;
            spAutoplayPrefetchMax = 1;
            spAutoplayPrefetchUrls = {};
            spAutoplayPrefetchErrCount = 0;
            spSyncAutoplayQualityMeta(info.qualityLabel || '', info.playerType || 'autoplay');
            var sourceUrl = info.bestMediaUrl || info.masterUrl;
            var stripFallback = !!info.stripAdsFallback;
            if (spAutoplayHls) {
                try {
                    spAutoplayHls.stopLoad();
                    spAutoplayHls.destroy();
                } catch (eOld) {}
                spAutoplayHls = null;
            }
            var HlsLib = typeof dvrHlsLib === 'function' ? dvrHlsLib() : window.Hls;
            if (HlsLib && HlsLib.isSupported && HlsLib.isSupported()) {
                var rotatedFromAd = false;
                var rotateToNextCleanCandidate = function () {
                    if (rotatedFromAd) return true;
                    if (spAutoplaySessionSeq !== seq || !spAutoplayActive) return true;
                    if (activeCandIdx + 1 >= SP_SWAP_CANDIDATES.length) {
                        return false;
                    }
                    rotatedFromAd = true;
                    delete spAutoplayCache[ch];
                    if (spAutoplayVideo) {
                        try { spAutoplayVideo.pause(); } catch (ePauseAd) {}
                    }
                    if (spAutoplayOverlay && spAutoplayOverlay.classList) {
                        spAutoplayOverlay.classList.remove('tp9-sp-autoplay-playing');
                    }
                    if (spAutoplayHls === hls) {
                        spAutoplayHls = null;
                    }
                    setTimeout(function () {
                        try { hls.stopLoad(); hls.destroy(); } catch (eKill) {}
                    }, 0);
                    logEvent(
                        'info',
                        '🛡️ Pub détectée sur le flux swap (' + (info.playerType || 'autoplay') +
                        ') pour ' + ch + ' : rotation immédiate du jeton anonyme vers le lecteur suivant'
                    );
                    spBootAutoplayHls(ch, seq, true, activeCandIdx + 1);
                    return true;
                };
                var baseLoader = HlsLib.DefaultConfig && HlsLib.DefaultConfig.loader;
                var CustomPLoader = baseLoader
                    ? spCreateSwapPlaylistLoader(
                        baseLoader,
                        rotateToNextCleanCandidate,
                        ch,
                        stripFallback,
                        function () { return spAutoplayPrefetchMax; },
                        spAutoplayPrefetchUrls
                    )
                    : null;
                var isFirefoxSwap = typeof navigator !== 'undefined' && /Firefox/i.test(navigator.userAgent || '');
                var hlsCfg = {
                    enableWorker: false,
                    lowLatencyMode: !isFirefoxSwap,
                    startFragPrefetch: true,
                    backBufferLength: 12,
                    maxBufferLength: 10,
                    maxMaxBufferLength: 16,
                    liveSyncDurationCount: 1.8,
                    liveMaxLatencyDurationCount: isFirefoxSwap ? 5.5 : 4.5,
                    maxLiveSyncPlaybackRate: isFirefoxSwap ? 1 : 1.02,
                    fragLoadPolicy: {
                        default: {
                            maxTimeToFirstByteMs: 4500,
                            maxLoadTimeMs: 9000,
                            timeoutRetry: { maxNumRetry: 3, retryDelayMs: 250, maxRetryDelayMs: 1000 },
                            errorRetry: { maxNumRetry: 4, retryDelayMs: 200, maxRetryDelayMs: 900 }
                        }
                    },
                    xhrSetup: function (xhr) {
                        try { xhr.withCredentials = false; } catch (eXhr) {}
                    },
                    fetchSetup: function (context, initParams) {
                        var nextInit = Object.assign({}, initParams || {}, { credentials: 'omit' });
                        return new Request(context.url, nextInit);
                    }
                };
                if (CustomPLoader) {
                    hlsCfg.pLoader = CustomPLoader;
                }
                var hls = new HlsLib(hlsCfg);
                spAutoplayHls = hls;
                hls.loadSource(sourceUrl);
                hls.attachMedia(spAutoplayVideo);

                if (HlsLib.Events && HlsLib.Events.LEVEL_LOADED) {
                    hls.on(HlsLib.Events.LEVEL_LOADED, function (ev, lvLoaded) {
                        if (rotatedFromAd || spAutoplaySessionSeq !== seq || spAutoplayHls !== hls) return;
                        if (!stripFallback && spDetailsHaveSwapAd(lvLoaded && lvLoaded.details)) {
                            rotateToNextCleanCandidate();
                        }
                    });
                }

                hls.on(HlsLib.Events.MANIFEST_PARSED, function () {
                    if (rotatedFromAd || spAutoplaySessionSeq !== seq || spAutoplayHls !== hls) return;
                    if (hls.levels && hls.levels.length > 1) {
                        var bestIdx = 0;
                        var bestScore = -1;
                        for (var l = 0; l < hls.levels.length; l++) {
                            var lv = hls.levels[l];
                            var sc = ((lv.height || 0) * 10000000) + (lv.bitrate || 0);
                            if (sc > bestScore) {
                                bestScore = sc;
                                bestIdx = l;
                            }
                        }
                        hls.currentLevel = bestIdx;
                    }
                    if (!spAutoplayQuality && hls.levels && hls.levels.length) {
                        var chosen = hls.levels[Math.max(0, hls.currentLevel)];
                        if (chosen && chosen.height) {
                            var fps = chosen.frameRate ? Math.round(chosen.frameRate) : 0;
                            spSyncAutoplayQualityMeta(chosen.height + 'p' + (fps >= 50 ? fps : ''), info.playerType || 'autoplay');
                        }
                    }
                    spEnsureAutoplayPlaying();
                });

                hls.on(HlsLib.Events.LEVEL_UPDATED, function (ev, lvData) {
                    if (rotatedFromAd || spAutoplaySessionSeq !== seq || spAutoplayHls !== hls) return;
                    var details = lvData && lvData.details;
                    if (!stripFallback && spDetailsHaveSwapAd(details)) {
                        if (rotateToNextCleanCandidate()) return;
                    }
                    if (details && Array.isArray(details.fragments)) {
                        spUpdateAutoplayPdtMapping(details.fragments);
                    }
                    spEnsureAutoplayPlaying();
                });

                hls.on(HlsLib.Events.FRAG_BUFFERED, function (ev, fragData) {
                    if (spAutoplaySessionSeq !== seq || spAutoplayHls !== hls) return;
                    var frag = fragData && fragData.frag;
                    if (frag && frag.programDateTime > 0 && Number.isFinite(frag.start)) {
                        spAutoplayPdtZeroMs = frag.programDateTime - (frag.start * 1000);
                    }
                    var stats = (fragData && fragData.stats) || (frag && frag.stats);
                    var bytes = stats && (stats.total || stats.loaded);
                    if (spAutoplayVisible && bytes > 0) {
                        recordBandwidthBytes(ch, bytes, null, { viaProxy: false });
                    }
                    spEnsureAutoplayPlaying();
                    // Recale l'entrée uniquement tant que le lecteur de secours est encore caché
                    // (préchauffage silencieux) : ne jamais déplacer currentTime une fois visible
                    // pour éviter tout freeze sur image clé (IDR) ou bégaiement audio en entrée de pub.
                    if (
                        !spAutoplayAlignedExact &&
                        !spAutoplayVisible &&
                        spMainAdBoundaryTime !== null
                    ) {
                        var mainV = spPlaybackVideo();
                        var targetPdt = spGetDesiredEntryPdt(mainV);
                        if (spAlignAutoplayToPdt(targetPdt)) {
                            spAutoplayAlignedOnce = true;
                        }
                    }
                });

                hls.on(HlsLib.Events.ERROR, function (ev, errData) {
                    if (spAutoplaySessionSeq !== seq || spAutoplayHls !== hls || !errData) {
                        return;
                    }
                    // Si un segment #EXT-X-TWITCH-PREFETCH promu renvoie 404/timeout sur ce CDN,
                    // on abaisse automatiquement la profondeur prefetch (2 -> 1 -> 0) sans jamais figer.
                    if (
                        !errData.fatal &&
                        spAutoplayPrefetchMax > 0 &&
                        (errData.details === 'fragLoadError' || errData.details === 'fragLoadTimeOut')
                    ) {
                        var errFragUrl = errData.frag && (errData.frag.url || errData.frag.relurl);
                        if (errFragUrl && spAutoplayPrefetchUrls[errFragUrl]) {
                            spAutoplayPrefetchErrCount++;
                            if (spAutoplayPrefetchErrCount >= 2) {
                                spAutoplayPrefetchMax = Math.max(0, spAutoplayPrefetchMax - 1);
                                spAutoplayPrefetchErrCount = 0;
                            }
                        }
                        return;
                    }
                    if (!errData.fatal) {
                        return;
                    }
                    if (errData.type === HlsLib.ErrorTypes.MEDIA_ERROR) {
                        try { hls.recoverMediaError(); } catch (eRec) {}
                        return;
                    }
                    if (!spAutoplayRetriedFresh) {
                        spAutoplayRetriedFresh = true;
                        delete spAutoplayCache[ch];
                        spBootAutoplayHls(ch, seq, true, activeCandIdx);
                    }
                });
            } else if (spAutoplayVideo.canPlayType('application/vnd.apple.mpegurl')) {
                spAutoplayVideo.src = sourceUrl;
                if (!isUserExplicitlyPausedLive()) {
                    var pNat = spAutoplayVideo.play();
                    if (pNat && typeof pNat.catch === 'function') pNat.catch(function () {});
                }
            }
        });
    }

    function spComputeExactAdBoundaryTime(mainVideo, data, ch, isPrewarmOnly) {
        if (!mainVideo) return null;
        var curT = mainVideo.currentTime || 0;
        var bufEnd = spBufferedEndAt(mainVideo);
        var boundaryPdt = 0;
        if (data && data.lastPreAdLiveEndPdt > 0 && data.adStartPdt > 0) {
            boundaryPdt = Math.min(data.lastPreAdLiveEndPdt, data.adStartPdt);
        } else if (data) {
            boundaryPdt = data.lastPreAdLiveEndPdt || data.adStartPdt || 0;
        }
        var liveZero = typeof spMainLivePdtZeroMs !== 'undefined' ? spMainLivePdtZeroMs : 0;
        var liveCh = typeof spMainLivePdtChannel !== 'undefined' ? spMainLivePdtChannel : '';
        if (boundaryPdt > 0 && liveZero > 0 && (!liveCh || liveCh === ch)) {
            var pdtBoundaryT = (boundaryPdt - liveZero) / 1000;
            if (pdtBoundaryT >= curT - 5.0 && pdtBoundaryT <= bufEnd + 6.0) {
                return Math.min(bufEnd, pdtBoundaryT);
            }
        }
        if (isPrewarmOnly) {
            if (data && data.adStartPdt > 0) {
                var clkOff = typeof spServerClockOffsetMs !== 'undefined' ? spServerClockOffsetMs : 0;
                var secUntilAd = (data.adStartPdt - (Date.now() + clkOff)) / 1000;
                if (secUntilAd > 0.2 && secUntilAd < 8.0) {
                    return curT + secUntilAd;
                }
            }
            return bufEnd;
        }
        // Des segments de pub sont déjà dans la playlist : Amazon IVS a potentiellement déjà
        // préchargé le 1er segment de pub dans mainVideo.buffered. On retranche donc au minimum
        // la durée des segments de pub présents (au moins 2 s) pour ne JAMAIS dépasser la frontière.
        var adDur = Math.max(2.0, (data && data.adSegDurSec > 0) ? data.adSegDurSec : 2.0);
        return bufEnd - adDur;
    }

    function spStartOrUpdateAutoplayOverlay(data) {
        if (scriptIsOff() || isDashboardOnlyTab || !data || !data.channel) {
            return;
        }
        var ch = String(data.channel).trim().toLowerCase();
        var watched = spGetActiveTargetChannel();
        if (!ch || (watched && watched.toLowerCase() !== ch)) {
            return;
        }
        var isPrewarmOnly = Boolean(data.prewarmAutoplay && !data.useAutoplayOverlay);
        spCancelReturnToMain();
        spStopSmoothRateCatchUp();
        if (spAutoplayActive && spAutoplayChannel === ch && spAutoplayOverlay && spAutoplayVideo) {
            spPositionAutoplayOverlay();
            var curMainExist = spPlaybackVideo();
            if (!isPrewarmOnly && !data.postAdLiveCount && curMainExist) {
                spLastPureAdBufEnd = Math.max(spLastPureAdBufEnd, spBufferedEndAt(curMainExist));
            }
            if (isPrewarmOnly) {
                // Toujours en phase d'annonce avant l'arrivée des segments de pub :
                // on affine la frontière PDT mais on garde le lecteur principal visible.
                if (curMainExist && spAutoplayPrewarmOnly) {
                    var prewarmBound = spComputeExactAdBoundaryTime(curMainExist, data, ch, true);
                    if (prewarmBound !== null) {
                        spMainAdBoundaryTime = prewarmBound;
                    }
                    if (data.lastPreAdLiveEndPdt > 0 || data.adStartPdt > 0) {
                        spMainBoundaryEndPdt = data.lastPreAdLiveEndPdt || data.adStartPdt || spMainBoundaryEndPdt;
                    }
                }
                return;
            }
            // Les vrais segments de pub viennent d'arriver : on sort du mode préchauffage silencieux
            // et on recalcule la frontière exacte par PDT (sans inclure le 1er segment de pub !).
            if (spAutoplayPrewarmOnly) {
                spAutoplayPrewarmOnly = false;
                if (curMainExist) {
                    var exactBoundNow = spComputeExactAdBoundaryTime(curMainExist, data, ch, false);
                    if (exactBoundNow !== null) {
                        spMainAdBoundaryTime = exactBoundNow;
                    }
                    spMainBoundaryEndPdt = data.lastPreAdLiveEndPdt || data.adStartPdt || spMainBoundaryEndPdt;
                    var distNow = spMainAdBoundaryTime - (curMainExist.currentTime || 0);
                    if (!spAutoplayVisible && distNow <= 0.28) {
                        spClearSwapTimer();
                        spSetMainMutedForAd(true);
                        spShowAutoplayVisual(true);
                    }
                }
            }
            if (!spSwapTimer && !spAutoplayVisible) {
                spSetMainMutedForAd(true);
                spShowAutoplayVisual(true);
            }
            if (spAutoplayQuality && !data.quality) {
                data.quality = spAutoplayQuality;
            }
            return;
        }
        spStopAutoplayOverlay(false);
        spInjectAutoplayCSS();

        var seq = ++spAutoplaySessionSeq;
        spAutoplayActive = true;
        spAutoplayPrewarmOnly = isPrewarmOnly;
        spAutoplayChannel = ch;
        spAutoplayStartedWallMs = Date.now();
        var cachedInfo = spAutoplayCache[ch];
        if (cachedInfo && cachedInfo.qualityLabel) {
            spAutoplayQuality = cachedInfo.qualityLabel;
            if (!data.quality) {
                data.quality = spAutoplayQuality;
            }
        }

        var overlay = document.createElement('div');
        overlay.id = 'tp9-sp-autoplay-overlay';
        var vid = document.createElement('video');
        vid.className = 'tp9-sp-autoplay-video';
        vid.playsInline = true;
        vid.autoplay = false;
        vid.controls = false;
        vid.muted = true;
        if (typeof vid.addEventListener === 'function') {
            ['loadeddata', 'canplay'].forEach(function (evReady) {
                vid.addEventListener(evReady, spEnsureAutoplayPlaying);
            });
            ['playing', 'timeupdate', 'pause', 'waiting', 'emptied'].forEach(function (evSt) {
                vid.addEventListener(evSt, function () {
                    if (overlay && overlay.classList) {
                        overlay.classList.toggle('tp9-sp-autoplay-playing', Boolean(!vid.paused && vid.readyState >= 2));
                    }
                });
            });
        }
        overlay.appendChild(vid);
        spAutoplayOverlay = overlay;
        spAutoplayVideo = vid;

        var mainVideo = spPlaybackVideo();
        spPositionAutoplayOverlay(mainVideo);
        if (mainVideo && !isPrewarmOnly && !data.postAdLiveCount) {
            spLastPureAdBufEnd = spBufferedEndAt(mainVideo);
        }

        var exactBoundary = spComputeExactAdBoundaryTime(mainVideo, data, ch, isPrewarmOnly);
        var curMainT0 = mainVideo ? (mainVideo.currentTime || 0) : 0;
        var distToBoundary0 = exactBoundary !== null ? (exactBoundary - curMainT0) : 0;
        var canSeamlessMidrollHandoff = Boolean(
            isPrewarmOnly ||
            (
                mainVideo &&
                !mainVideo.paused &&
                data.midroll &&
                data.preAdLiveCount > 0 &&
                distToBoundary0 >= 0.30
            )
        );

        if (!canSeamlessMidrollHandoff) {
            spMainAdBoundaryTime = curMainT0;
            spMainBoundaryEndPdt = data.lastPreAdLiveEndPdt || data.adStartPdt || 0;
            spSetMainMutedForAd(true);
            spShowAutoplayVisual(true);
        } else {
            spMainAdBoundaryTime = exactBoundary !== null ? exactBoundary : curMainT0;
            spMainBoundaryEndPdt = data.lastPreAdLiveEndPdt || data.adStartPdt || 0;
            spSwapTimer = setInterval(function () {
                if (!spAutoplayActive || spAutoplaySessionSeq !== seq) {
                    spClearSwapTimer();
                    return;
                }
                var mv = spPlaybackVideo();
                if (!mv) {
                    if (!spAutoplayPrewarmOnly) {
                        spSetMainMutedForAd(true);
                        spShowAutoplayVisual(true);
                        spClearSwapTimer();
                    }
                    return;
                }
                var distToAd = spMainAdBoundaryTime - (mv.currentTime || 0);
                var apReady = Boolean(
                    spAutoplayVideo &&
                    spAutoplayVideo.readyState >= 2 &&
                    !spAutoplayVideo.seeking &&
                    !spAutoplayVideo.paused
                );
                if (apReady && !spAutoplayAlignedExact) {
                    var estPdt = spEstimateMainCurrentPdt(mv);
                    if (spAlignAutoplayToPdt(estPdt)) {
                        spAutoplayAlignedOnce = true;
                    }
                }
                // En phase de préchauffage silencieux (avant confirmation de vrais segments cousus),
                // on pré-aligne le lecteur en coulisse mais on ne coupe pas le direct tant que
                // le Worker n'a pas confirmé l'arrivée de segments publicitaires.
                if (spAutoplayPrewarmOnly) {
                    return;
                }
                if (apReady) {
                    if ((!spAutoplayAlignedExact || spAutoplayVideo.seeking || spAutoplayVideo.readyState < 3) && distToAd > 0.28) {
                        return;
                    }
                    spSetMainMutedForAd(true);
                    spShowAutoplayVisual(true);
                    spClearSwapTimer();
                    return;
                }
                // Garde-fou absolu : 260 ms avant la frontière PDT exacte de la pub,
                // on coupe le son du lecteur principal et on bascule sur l'écran autoplay.
                if (distToAd <= 0.26) {
                    spSetMainMutedForAd(true);
                    spShowAutoplayVisual(true);
                    spClearSwapTimer();
                }
            }, 30);
        }

        spBootAutoplayHls(ch, seq, false);
    }

    function spFinishReturnToMainVideo(mainVideo, channel, seekDeltaSec, viaDrain) {
        if (typeof spLastAdEndedAt !== 'undefined') {
            spLastAdEndedAt = Date.now();
        }
        spRestoreMainPlaybackRate(mainVideo);
        spCancelReturnToMain();
        spStopSmoothRateCatchUp();
        spSetMainMutedForAd(false);
        spStopAutoplayOverlay(true);
        spHideBadge();
        updateActiveProxyDisplay();
        renderAdblockStats();
        spDismissStuckPlayerHud();
        if (typeof setTimeout === 'function') {
            [180, 950, 2600].forEach(function (ms) {
                setTimeout(spDismissStuckPlayerHud, ms);
            });
        }
        logEvent(
            'success',
            '🛡️ Retour sur le vrai direct sans aucune relance sur ' + (channel || getTestChannel() || '') +
            (viaDrain
                ? ' (drain accéléré fluide sans saut)'
                : (typeof seekDeltaSec === 'number' && Math.abs(seekDeltaSec) >= 0.15
                    ? ' (recalage horodaté de ' + (seekDeltaSec >= 0 ? '+' : '') + spSec(seekDeltaSec) + ')'
                    : ' (alignement horodaté continu)'))
        );
    }

    // Sortie de pub inspirée d'XtraATV (returnToLiveAfterAd) :
    // 1. Accélère en douceur le lecteur principal caché/muet (jusqu'à 2x tout en gardant
    //    la réserve tampon minimale d'IVS) pour traverser naturellement la frontière pub -> live
    //    sans aucun seek MSE (élimine le recul IDR et les pauses Buffering sous Firefox & Chromium).
    // 2. Une fois en zone live propre, synchronise l'horloge PDT du lecteur principal caché
    //    (1.45x–1.85x s'il est en retard, 0.65x–0.80x s'il est légèrement en avance) sur le lecteur
    //    de secours qui reste à 1.0x constant (zéro ralenti audio perceptible).
    // 3. Garde un saut currentTime uniquement en filet de sécurité (retard > 6,5 s ou blocage IVS).
    function spScheduleReturnToMainVideo(data) {
        if (!spAutoplayActive) {
            spHideBadge();
            return;
        }
        spClearSwapTimer();
        spCancelReturnToMain();
        // Si l'entrée était encore en attente de bascule et que la pub est déjà finie,
        // le lecteur principal n'a jamais été masqué : on nettoie immédiatement.
        if (!spAutoplayVisible && !spAutoplayMutingMain) {
            spStopAutoplayOverlay(true);
            spHideBadge();
            return;
        }
        var mainVideo = spPlaybackVideo();
        if (!mainVideo) {
            spStopAutoplayOverlay(true);
            spHideBadge();
            return;
        }
        spReturnInProgress = true;
        var startedAt = Date.now();
        var bufEndAtEndMsg = spBufferedEndAt(mainVideo);
        var pureAdWatermark = (spLastPureAdBufEnd > 0 && spLastPureAdBufEnd <= bufEndAtEndMsg + 0.5)
            ? spLastPureAdBufEnd
            : 0;
        var cleanDurSec = (data && data.postAdLiveDurSec > 0) ? data.postAdLiveDurSec : 4.0;
        var confirmedDurSec = (data && data.confirmedPostAdLiveDurSec > 0) ? data.confirmedPostAdLiveDurSec : 0;
        var postAdStartPdt = (data && data.postAdLiveStartPdt > 0)
            ? data.postAdLiveStartPdt
            : ((data && data.lastAdSegEndPdt > 0) ? data.lastAdSegEndPdt : 0);
        var initialMainEndPdt = (data && data.mainEndPdt > 0) ? data.mainEndPdt : 0;
        var soughtMain = false;
        var seekAt = 0;
        var readySince = 0;
        var postSeekFloorTime = 0;
        var postSeekBaseTime = 0;
        var soughtTargetTime = 0;
        var soughtTargetPdt = 0;
        var didFineCatchup = false;
        var retriedPostSeek = false;
        var appliedSeekDelta = 0;
        var liveReadySteps = 0;
        var liveZoneEnteredAt = 0;
        var lastDrainTime = mainVideo.currentTime || 0;
        var lastDrainProgressAt = startedAt;
        var channel = (data && data.channel) || spAutoplayChannel || spGetActiveTargetChannel();

        if (mainVideo.paused && !isUserExplicitlyPausedLive()) {
            spNudgeMainVideoIfIdleOrStuck(mainVideo, spPlayerParts(false), 1200);
        }

        function setHiddenMainRate(mvEl, rate) {
            if (!mvEl) return;
            if (Math.abs((mvEl.playbackRate || 1) - rate) > 0.03) {
                try {
                    mvEl.playbackRate = rate;
                    spMainDrainActive = Math.abs(rate - 1) > 0.02;
                } catch (eDrainRate) {}
            } else if (Math.abs(rate - 1) > 0.02) {
                spMainDrainActive = true;
            } else {
                spMainDrainActive = false;
            }
        }

        spReturnTimer = setInterval(function () {
            if (!spAutoplayActive) {
                spCancelReturnToMain();
                return;
            }
            var mv = spPlaybackVideo();
            var now = Date.now();
            var elapsed = now - startedAt;
            if (!mv) {
                spFinishReturnToMainVideo(null, channel, appliedSeekDelta, false);
                return;
            }
            if (mv.paused && !isUserExplicitlyPausedLive()) {
                spNudgeMainVideoIfIdleOrStuck(mv, spPlayerParts(false), 1200);
            }
            if (elapsed > 10500) {
                spRestoreMainPlaybackRate(mv);
                var timeoutBufEnd = spBufferedEndAt(mv);
                var timeoutSafe = Math.max(postSeekFloorTime, timeoutBufEnd - 0.85);
                if (timeoutBufEnd > 0 && (mv.currentTime || 0) < timeoutSafe - 0.1) {
                    try {
                        appliedSeekDelta = timeoutSafe - (mv.currentTime || 0);
                        mv.currentTime = timeoutSafe;
                    } catch (eTimeoutSeek) {}
                }
                spFinishReturnToMainVideo(mv, channel, appliedSeekDelta, false);
                return;
            }
            if (soughtMain) {
                var isFfPostSeek = Boolean(
                    (typeof navigator !== 'undefined' && /Firefox/i.test(navigator.userAgent || '')) ||
                    (mv.duration > 1e12)
                );
                var apStillHealthy = Boolean(
                    spAutoplayVideo &&
                    !spAutoplayVideo.paused &&
                    !spAutoplayVideo.ended &&
                    spAutoplayVideo.readyState >= 2
                );
                if (
                    mv.seeking ||
                    mv.readyState < 3 ||
                    (mv.paused && !isUserExplicitlyPausedLive() && elapsed < 7800) ||
                    (isFfPostSeek && apStillHealthy && spAheadOf(mv) < 1.35 && elapsed < 7800)
                ) {
                    readySince = 0;
                    if (!retriedPostSeek && mv.seeking && (now - seekAt) >= 2200) {
                        retriedPostSeek = true;
                        var rescueMargin = isFfPostSeek ? 1.60 : 0.75;
                        var rescueTarget = Math.max(postSeekFloorTime, spBufferedEndAt(mv) - rescueMargin);
                        try {
                            mv.currentTime = rescueTarget;
                            postSeekBaseTime = rescueTarget;
                            seekAt = now;
                        } catch (eRescueSeek) {}
                    }
                    return;
                }
                var curMainT = mv.currentTime || 0;
                if (!retriedPostSeek && curMainT < postSeekFloorTime - 0.15) {
                    retriedPostSeek = true;
                    readySince = 0;
                    var snapMargin = isFfPostSeek ? 1.60 : 0.75;
                    var forwardClean = Math.max(postSeekFloorTime + 0.85, spBufferedEndAt(mv) - snapMargin);
                    try {
                        mv.currentTime = forwardClean;
                        postSeekBaseTime = forwardClean;
                        seekAt = now;
                    } catch (eSnapSeek) {}
                    return;
                }
                if (!didFineCatchup && soughtTargetPdt > 0) {
                    var liveApNowPdt = spGetAutoplayCurrentPdt();
                    if (liveApNowPdt > 0) {
                        var mvCurrentEstPdt = soughtTargetPdt + ((curMainT - soughtTargetTime) * 1000);
                        var lagBehindApSec = (liveApNowPdt - mvCurrentEstPdt) / 1000;
                        var postSeekBufEnd = spBufferedEndAt(mv);
                        var minHopReserve = isFfPostSeek ? 1.55 : 0.55;
                        if (lagBehindApSec > 0.24 && (postSeekBufEnd - curMainT) > (lagBehindApSec + minHopReserve)) {
                            didFineCatchup = true;
                            readySince = 0;
                            var hopTarget = Math.min(postSeekBufEnd - minHopReserve, curMainT + lagBehindApSec + 0.08);
                            try {
                                mv.currentTime = hopTarget;
                                postSeekBaseTime = hopTarget;
                                soughtTargetTime = hopTarget;
                                soughtTargetPdt = liveApNowPdt + 80;
                                seekAt = now;
                            } catch (eHopSeek) {}
                            return;
                        }
                    }
                }
                if (!readySince) {
                    readySince = now;
                }
                if (
                    curMainT >= postSeekBaseTime + 0.04 ||
                    isUserExplicitlyPausedLive() ||
                    (now - readySince) >= 95
                ) {
                    spFinishReturnToMainVideo(mv, channel, appliedSeekDelta, false);
                }
                return;
            }

            var curT = mv.currentTime || 0;
            if (Math.abs(curT - lastDrainTime) >= 0.025) {
                lastDrainTime = curT;
                lastDrainProgressAt = now;
            }
            var curBufEnd = spBufferedEndAt(mv);
            var ahead = spAheadOf(mv);
            var isFirefoxIvs = Boolean(
                (typeof navigator !== 'undefined' && /Firefox/i.test(navigator.userAgent || '')) ||
                (mv.duration > 1e12)
            );
            var minIvsReserveSec = isFirefoxIvs ? 1.45 : 0.55;
            var apPlayingHealthy = Boolean(
                spAutoplayVideo &&
                !spAutoplayVideo.paused &&
                !spAutoplayVideo.ended &&
                spAutoplayVideo.readyState >= 2
            );
            // Garde toujours le lecteur de secours visible à vitesse normale 1.0x (zéro ralenti audio)
            if (spAutoplayVideo && spAutoplayVideo.playbackRate && Math.abs(spAutoplayVideo.playbackRate - 1) > 0.02) {
                try { spAutoplayVideo.playbackRate = 1; } catch (eApNorm) {}
            }

            var minPostAdCushion = isFirefoxIvs ? 2.2 : 1.9;
            var grewAfterEndMsg = curBufEnd >= bufEndAtEndMsg + (isFirefoxIvs ? 0.65 : 0.35);
            var confirmedAlreadyBuffered = confirmedDurSec >= 2.1 &&
                (pureAdWatermark === 0 || curBufEnd >= pureAdWatermark + 2.0);
            var pastAdWatermark = pureAdWatermark === 0 || curBufEnd >= pureAdWatermark + minPostAdCushion;
            var pdtConfirmsPostAd = Boolean(
                spMainPostAdPdtZeroMs > 0 &&
                postAdStartPdt > 0 &&
                (spMainPostAdPdtZeroMs + (curBufEnd * 1000)) >= (postAdStartPdt + 2000)
            );
            var postAdBuffered = (grewAfterEndMsg && pastAdWatermark) || confirmedAlreadyBuffered || pdtConfirmsPostAd;

            var bufStart = spBufferedStartAt(mv, curBufEnd);
            var addedBufSec = Math.max(0, curBufEnd - bufEndAtEndMsg);
            var mainBufEndPdt = 0;
            if (spMainPostAdPdtZeroMs > 0) {
                mainBufEndPdt = spMainPostAdPdtZeroMs + (curBufEnd * 1000);
            } else if (postAdStartPdt > 0 && confirmedDurSec > 0) {
                mainBufEndPdt = postAdStartPdt + ((confirmedDurSec + addedBufSec) * 1000);
            } else if (initialMainEndPdt > 0) {
                var unbufAtEndSec = Math.min(2.0, Math.max(0, cleanDurSec - 2.5));
                mainBufEndPdt = (initialMainEndPdt - (unbufAtEndSec * 1000)) + (addedBufSec * 1000);
            }

            var unbufferedSlack = cleanDurSec >= 5.0 ? 2.4 : 1.2;
            var estimatedBufferedClean = confirmedDurSec > 0
                ? Math.min(cleanDurSec + addedBufSec, confirmedDurSec + addedBufSec)
                : (Math.max(0, cleanDurSec - unbufferedSlack) + addedBufSec);
            var safeLookbackSec = Math.min(4.5, Math.max(1.6, estimatedBufferedClean));
            var minCleanTime = Math.max(bufStart + 0.08, curBufEnd - safeLookbackSec + 0.40);
            if (pureAdWatermark > 0 && curBufEnd >= pureAdWatermark + 1.4) {
                minCleanTime = Math.max(minCleanTime, pureAdWatermark + 0.45);
            }
            if (spMainPostAdPdtZeroMs > 0 && postAdStartPdt > 0) {
                minCleanTime = Math.max(minCleanTime, ((postAdStartPdt - spMainPostAdPdtZeroMs) / 1000) + 0.35);
            }
            // Ne JAMAIS faire reculer minCleanTime sous la frontière pub -> live : si le tampon
            // n'a pas encore assez d'avance après minCleanTime, on attend simplement qu'il grandisse.
            postSeekFloorTime = minCleanTime;

            // Phase 1 : le lecteur principal caché est encore dans les dernières secondes de pub
            // ou attend les premiers segments live post-pub -> drain accéléré progressif (façon XtraATV)
            // sans jamais affamer le tampon IVS.
            if (!postAdBuffered || curBufEnd < (minCleanTime + 0.40) || curT < minCleanTime) {
                liveReadySteps = 0;
                liveZoneEnteredAt = 0;
                if (!mv.paused) {
                    var drainRate = 1.0;
                    if (ahead > minIvsReserveSec + 1.4) {
                        drainRate = 2.0;
                    } else if (ahead > minIvsReserveSec + 0.55) {
                        drainRate = 1.65;
                    } else if (ahead > minIvsReserveSec + 0.18) {
                        drainRate = 1.25;
                    }
                    setHiddenMainRate(mv, drainRate);
                }
                // Filet de sécurité : bascule sur un unique seek propre uniquement si le retard
                // dépasse 6,5 s, si IVS est bloqué > 1,4 s sur la discontinuité, ou après 5,2 s.
                var canSafeFallbackSeek = Boolean(
                    postAdBuffered &&
                    curBufEnd >= (minCleanTime + minIvsReserveSec + 0.15)
                );
                var drainStalled = Boolean((now - lastDrainProgressAt) > 1400 && elapsed > 1600);
                var hugeDrainGap = (minCleanTime - curT) > 6.5;
                if (canSafeFallbackSeek && (hugeDrainGap || drainStalled || elapsed > 5200)) {
                    spRestoreMainPlaybackRate(mv);
                    var maxSafeTime = Math.max(minCleanTime, curBufEnd - minIvsReserveSec);
                    var fallbackSeekTarget = Math.max(minCleanTime, curBufEnd - (isFirefoxIvs ? 1.65 : 1.0));
                    var apPdtFb = spGetAutoplayCurrentPdt();
                    var handoffPdtFb = 0;
                    if (apPdtFb > 0 && mainBufEndPdt > 0) {
                        handoffPdtFb = apPdtFb + 100;
                        var matchedFb = curBufEnd - ((mainBufEndPdt - handoffPdtFb) / 1000);
                        fallbackSeekTarget = Math.max(minCleanTime, Math.min(maxSafeTime, matchedFb));
                    }
                    try {
                        mv.currentTime = fallbackSeekTarget;
                        appliedSeekDelta = fallbackSeekTarget - curT;
                    } catch (eFbSeek) {}
                    soughtMain = true;
                    seekAt = now;
                    readySince = 0;
                    postSeekBaseTime = mv.currentTime || fallbackSeekTarget;
                    soughtTargetTime = postSeekBaseTime;
                    soughtTargetPdt = handoffPdtFb > 0 && mainBufEndPdt > 0
                        ? (mainBufEndPdt - ((curBufEnd - postSeekBaseTime) * 1000))
                        : 0;
                }
                return;
            }

            // Phase 2 : le lecteur principal caché joue DÉJÀ du vrai direct post-pub (0 seek !).
            // On ajuste silencieusement sa vitesse (caché/muet) pour caler son PDT exactement sur
            // le lecteur de secours, puis on coupe à la milliseconde près dès qu'il est stable à 1.0x.
            if (!liveZoneEnteredAt) {
                liveZoneEnteredAt = now;
            }
            var phaseLockElapsed = now - liveZoneEnteredAt;
            var apPdt = spGetAutoplayCurrentPdt();
            var mainCurPdt = 0;
            if (spMainPostAdPdtZeroMs > 0) {
                mainCurPdt = spMainPostAdPdtZeroMs + (curT * 1000);
            } else if (mainBufEndPdt > 0) {
                mainCurPdt = mainBufEndPdt - ((curBufEnd - curT) * 1000);
            }
            var deltaMs = (apPdt > 0 && mainCurPdt > 0) ? (mainCurPdt - apPdt) : 0;

            if (phaseLockElapsed < 2200 && apPlayingHealthy && apPdt > 0 && mainCurPdt > 0) {
                if (deltaMs < -170 && ahead > minIvsReserveSec + 0.30) {
                    // Principal légèrement en retard sur l'autoplay -> rattrapage discret côté caché
                    liveReadySteps = 0;
                    setHiddenMainRate(mv, deltaMs < -700 ? 1.85 : 1.45);
                    return;
                }
                if (deltaMs > 200 && deltaMs < 3500) {
                    // Principal légèrement en avance -> on ralentit le lecteur CACHÉ (et on regarnit son tampon !)
                    // pendant que l'autoplay continue à 1.0x parfaitement naturel pour l'utilisateur.
                    liveReadySteps = 0;
                    setHiddenMainRate(mv, deltaMs > 900 ? 0.65 : 0.80);
                    return;
                }
            }

            // Horloges alignées (ou délai de calage atteint) : retour à 1.0x et vérification de stabilité
            setHiddenMainRate(mv, 1.0);
            var minExitAhead = isFirefoxIvs ? 1.15 : 0.40;
            if (
                mv.seeking ||
                mv.readyState < 3 ||
                (mv.paused && !isUserExplicitlyPausedLive() && elapsed < 8200) ||
                (apPlayingHealthy && ahead < minExitAhead && elapsed < 7200)
            ) {
                liveReadySteps = 0;
                return;
            }
            liveReadySteps++;
            if (liveReadySteps >= 2 || isUserExplicitlyPausedLive()) {
                spFinishReturnToMainVideo(mv, channel, 0, true);
            }
        }, 40);
    }

    function isWatchingAdFreeDvrVod() {
        return Boolean(dvrOverlay && !dvrIsLive() && dvrSourceKind === 'vod');
    }

    function spHandleMessage(data) {
        var activeTargetCh = typeof spGetActiveTargetChannel === 'function'
            ? spGetActiveTargetChannel()
            : (
                (typeof getTestChannel === 'function' && getTestChannel()) ||
                (typeof getWatchedChannel === 'function' && getWatchedChannel()) ||
                null
            );
        if (data.type === 'spMainSegDone') {
            if (
                activeTargetCh &&
                (!data.channel || String(data.channel).toLowerCase() === String(activeTargetCh).toLowerCase()) &&
                data.endPdt > 0 &&
                (!(data.inFlight > 0) || data.isPrefetch)
            ) {
                var prevSegEnd = typeof spLastMainSegEndPdt !== 'undefined' ? spLastMainSegEndPdt : 0;
                if (prevSegEnd > 0 && data.endPdt < prevSegEnd - 15000) {
                    prevSegEnd = 0;
                    if (typeof spLastMainSegEndPdt !== 'undefined') spLastMainSegEndPdt = 0;
                }
                if (data.endPdt >= prevSegEnd - 500) {
                    if (typeof spLastMainSegEndPdt !== 'undefined') spLastMainSegEndPdt = data.endPdt;
                    var segChLower = String(activeTargetCh).toLowerCase();
                    var applySegAnchor = function () {
                        var mvSeg = spPlaybackVideo();
                        if (!mvSeg) return;
                        var bEnd = spBufferedEndAt(mvSeg);
                        if (!(bEnd > 0.5)) return;
                        if (spAutoplayActive) {
                            if (spLastPureAdBufEnd <= 0 || bEnd > spLastPureAdBufEnd + 0.4) {
                                spMainPostAdPdtZeroMs = data.endPdt - (bEnd * 1000);
                                if (typeof spMainLivePdtZeroMs !== 'undefined') spMainLivePdtZeroMs = spMainPostAdPdtZeroMs;
                                if (typeof spMainLivePdtChannel !== 'undefined') spMainLivePdtChannel = segChLower;
                            }
                        } else if (!spAd.active) {
                            if (typeof spMainLivePdtZeroMs !== 'undefined') spMainLivePdtZeroMs = data.endPdt - (bEnd * 1000);
                            if (typeof spMainLivePdtChannel !== 'undefined') spMainLivePdtChannel = segChLower;
                        }
                    };
                    if (typeof setTimeout === 'function') {
                        setTimeout(applySegAnchor, 35);
                    } else {
                        applySegAnchor();
                    }
                }
            }
            return;
        }
        if (data.type === 'spSwapPlusEmbed403') {
            if (data.channel && !scriptIsOff()) {
                var chEmb = String(data.channel).trim().toLowerCase();
                var pType403 = data.playerType || (swapPlusOn() ? 'embed' : 'popout');
                spSwapPlusMarkEmbedBlocked(chEmb, 'Usher HTTP 403', pType403);
                var nowEmb = Date.now();
                if (
                    activeTargetCh &&
                    String(activeTargetCh).toLowerCase() === chEmb &&
                    (!spSwapPlusEmbedReloadAt[chEmb] || (nowEmb - spSwapPlusEmbedReloadAt[chEmb]) > 15000)
                ) {
                    spSwapPlusEmbedReloadAt[chEmb] = nowEmb;
                    spPlayerTask('reload', { force: true, hard: true, channel: chEmb });
                }
            }
            return;
        }
        if (data.type === 'spProxy403') {
            if (data.channel) {
                var ch403 = String(data.channel).toLowerCase();
                spChannelProxy403[ch403] = Date.now();
                if (
                    activeTargetCh &&
                    String(activeTargetCh).toLowerCase() === ch403 &&
                    !isWatchingAdFreeDvrVod() &&
                    !(typeof expVodIsStartupGateActive === 'function' && expVodIsStartupGateActive())
                ) {
                    spWarmAutoplayForChannel(data.channel);
                }
                updateActiveProxyDisplay();
                if (dashboardVisible) {
                    renderDashboard();
                }
            }
            return;
        }
        if (data.type === 'spGql') {
            if (!scriptIsOff()) {
                spAnswerGql(data);
            }
            return;
        }
        if (data.type === 'spPlayer') {
            if (
                activeTargetCh &&
                (!data.channel || String(data.channel).toLowerCase() === String(activeTargetCh).toLowerCase()) &&
                !scriptIsOff() &&
                !(typeof expVodIsPlayingVod === 'function' && expVodIsPlayingVod()) &&
                !(typeof expVodIsStartupGateActive === 'function' && expVodIsStartupGateActive())
            ) {
                if (data.action === 'resume') {
                    spResumeAfterAd();
                } else {
                    spPlayerTask(data.action, data);
                }
            }
            return;
        }
        if (data.type === 'spAd') {
            if (!activeTargetCh) {
                if (spAutoplayActive) {
                    spStopAutoplayOverlay(true);
                }
                spAd.active = false;
                spAd.stripping = false;
                spAd.searching = false;
                spHideBadge();
                return;
            }
            if (data.channel && String(data.channel).toLowerCase() !== String(activeTargetCh).toLowerCase()) {
                return;
            }
            if (data.serverTimeMs > 1000000000000 && typeof spServerClockOffsetMs !== 'undefined') {
                spServerClockOffsetMs = data.serverTimeMs - Date.now();
            }
            var wasSpAdActive = spAd.active;
            var onVodReplay = isWatchingAdFreeDvrVod();
            var onExpVodStartupGate = typeof expVodIsStartupGateActive === 'function' && expVodIsStartupGateActive();
            if (onVodReplay || onExpVodStartupGate) {
                if (spAutoplayActive) {
                    spStopAutoplayOverlay(true);
                }
                spHideBadge();
            } else if (data.active && (data.useAutoplayOverlay || data.prewarmAutoplay)) {
                spStartOrUpdateAutoplayOverlay(data);
                if (data.useAutoplayOverlay && spAutoplayPlayerType) {
                    data.backupType = spAutoplayPlayerType;
                }
                if (data.useAutoplayOverlay && spAutoplayQuality && !data.quality) {
                    data.quality = spAutoplayQuality;
                }
            } else if (data.active && spAutoplayActive && !data.useAutoplayOverlay && data.backupType === 'proxy') {
                spStopAutoplayOverlay(true);
            }
            if (!onVodReplay && !onExpVodStartupGate) {
                spCountAd(data);
            }
            spAd.active = !!data.active;
            spAd.stripping = !!data.stripping;
            spAd.searching = !!data.searching;
            spAd.channel = data.channel || null;
            spAd.lastUpdateAt = Date.now();
            if (wasSpAdActive && !spAd.active) {
                spLastAdEndedAt = Date.now();
            }
            if (onVodReplay || onExpVodStartupGate) {
                spHideBadge();
            } else if (!data.active && spAutoplayActive && !data.usedProxyInBreak) {
                spScheduleReturnToMainVideo(data);
                if (!spReturnInProgress) {
                    spUpdateBadge(data);
                }
            } else {
                if (!data.active && spAutoplayActive) {
                    spStopAutoplayOverlay(true);
                }
                spUpdateBadge(data);
            }
            updateActiveProxyDisplay();
            renderAdblockStats();
        }
    }

    // ------------------------------------------------------------
    // Compteur de pubs bloquées (mode Adblock)
    // ------------------------------------------------------------
    //
    // Une coupure = un passage de « pas de pub » à « pub » dans les
    // messages du Worker, qui en envoie un à chaque relecture de la
    // liste (toutes les 2 s). Le compte du stream en cours est gardé
    // dans sessionStorage : il survit à un F5, pas au changement de
    // chaîne.
    var SP_STREAM_STATS_KEY = 'twitchProxyAdblockStream';

    // v: 2 = sans les pubs de début. Un compte sans ce numéro vient
    // d'une version qui les comptait : il survivait au F5 et n'était
    // jamais purgé, on repart de zéro.
    var SP_STREAM_STATS_VERSION = 2;

    function spLoadStreamStats() {
        try {
            var saved = JSON.parse(sessionStorage.getItem(SP_STREAM_STATS_KEY) || 'null');
            if (saved && saved.v === SP_STREAM_STATS_VERSION && typeof saved.count === 'number') {
                saved.adStart = 0;
                // Compte d'avant le comptage pub par pub : une pub par
                // coupure.
                if (typeof saved.pubs !== 'number') {
                    saved.pubs = saved.count;
                }
                return saved;
            }
        } catch (e) {}
        return { v: SP_STREAM_STATS_VERSION, channel: null, count: 0, pubs: 0, ms: 0, adStart: 0, watchMs: 0 };
    }

    var spStreamStats = spLoadStreamStats();

    function spSaveStreamStats() {
        try {
            sessionStorage.setItem(SP_STREAM_STATS_KEY, JSON.stringify(spStreamStats));
        } catch (e) {}
    }

    function spResetStreamStats(channel) {
        spStreamStats = { v: SP_STREAM_STATS_VERSION, channel: channel || null, count: 0, pubs: 0, ms: 0, adStart: 0, watchMs: 0 };
        spSaveStreamStats();
    }
    function spAddStreamWatch(channel, ms) {
        if (!spStreamStats || !channel) {
            return;
        }
        if (spStreamStats.channel !== channel) {
            spResetStreamStats(channel);
        }
        spStreamStats.watchMs = (spStreamStats.watchMs || 0) + ms;
        spSaveStreamStats();
        renderAdblockStats();
    }

    var AD_BLOCKS_MAX = 500;

    // Pub en cours lancée par le streamer (et non pub de début).
    var spAdMidroll = false;

    // Coupure en cours, retrouvée par sa clé : pageStats peut être
    // remplacé entre deux messages (fusion avec un autre onglet).
    var spCurrentAdKey = null;

    // Où en est le comptage de la coupure en cours : 'preroll' (pub
    // de début, pas comptée), 'counted', ou 'purged' (comptée puis
    // reconnue comme pub de début, on n'y revient plus).
    var spAdBreakState = null;

    function spCurrentAdEntry(channel) {
        if (!spCurrentAdKey || spCurrentAdKey.channel !== channel) {
            return null;
        }
        var list = pageStats.adBlocks || [];
        for (var i = list.length - 1; i >= 0; i--) {
            if (list[i].t === spCurrentAdKey.t && list[i].channel === channel) {
                return list[i];
            }
        }
        return null;
    }

    // Pubs déjà vues, par chaîne : une pub reste plusieurs relectures
    // dans la liste de segments, elle ne compte qu'une fois. Twitch
    // donne un identifiant à chacune, c'est lui qui sert de repère.
    var spSeenAdIds = {};
    var SP_SEEN_AD_IDS_MS = 30 * 60 * 1000;

    function spPodIds(data) {
        return data.pod && Array.isArray(data.pod.ids) ? data.pod.ids : [];
    }

    // Nombre de pubs de la liste jamais vues jusqu'ici. Elles sont
    // notées même quand on ne les compte pas (pub de début) : une
    // coupure qui enchaîne sur des pubs de stream ne doit pas les
    // compter après coup.
    function spTakeNewAdIds(data) {
        var now = Date.now();
        var fresh = 0;
        spPodIds(data).forEach(function (id) {
            var key = data.channel + '|' + id;
            if (!spSeenAdIds[key]) {
                fresh++;
            }
            spSeenAdIds[key] = now;
        });
        Object.keys(spSeenAdIds).forEach(function (key) {
            if (now - spSeenAdIds[key] > SP_SEEN_AD_IDS_MS) {
                delete spSeenAdIds[key];
            }
        });
        return fresh;
    }

    // Une pub compte dès qu'elle commence : fermer l'onglet en pleine
    // coupure garde celles déjà passées.
    function spAddPubs(channel, entry, n) {
        if (!(n > 0)) {
            return;
        }
        spStreamStats.pubs = (spStreamStats.pubs || 0) + n;
        pageStats.totals.adPubsGlobal = (pageStats.totals.adPubsGlobal || 0) + n;
        var streamer = getStreamerStats(channel);
        streamer.adPubs = (streamer.adPubs || 0) + n;
        if (entry) {
            entry.pubs = (entry.pubs || 0) + n;
        }
    }

    // La coupure en cours a-t-elle annoncé au moins une pub ? Sinon,
    // elle en comptera une à sa fin.
    var spAdBreakSawPubs = false;

    function spCountAd(data) {
        var channel = data.channel || null;
        if (!channel) {
            return;
        }
        if (channel !== spStreamStats.channel) {
            spResetStreamStats(channel);
        }
        var totals = pageStats.totals;
        var streamer;
        var entry;
        // Le Worker n'envoie « searching » qu'au tout début d'une
        // coupure. Si la page en croit encore une ouverte (sa fin n'est
        // jamais arrivée), on l'oublie : sinon cette nouvelle pub serait
        // prise pour la suite de l'ancienne et jamais comptée.
        if (data.active && data.searching && spAd.active) {
            logEvent(
                'info',
                '🔎 Une coupure pub précédente n\'avait jamais été close : oubliée, la nouvelle pub sur ' +
                channel + ' est comptée normalement'
            );
            spAd.active = false;
            spCurrentAdKey = null;
            spStreamStats.adStart = 0;
        }
        var freshPubs = data.active ? spTakeNewAdIds(data) : 0;
        if (data.active) {
            spAdMidroll = !!data.midroll;
        }
        // Pub de début : bloquée, mais pas comptée.
        if (data.active && !spAd.active && !data.midroll) {
            spAdBreakState = 'preroll';
            spCurrentAdKey = null;
            spStreamStats.adStart = 0;
            return;
        }
        // Une pub de début peut enchaîner directement sur une série de
        // pubs de stream, dans la même coupure : c'est ce passage-là
        // qui est compté, avec la seule durée des pubs de stream.
        if (data.active && (!spAd.active || (data.midroll && spAdBreakState === 'preroll'))) {
            spAdBreakState = 'counted';
            var now = Date.now();
            spStreamStats.count++;
            spStreamStats.adStart = now;
            totals.adsBlockedGlobal = (totals.adsBlockedGlobal || 0) + 1;
            streamer = getStreamerStats(channel);
            streamer.adsBlocked = (streamer.adsBlocked || 0) + 1;
            streamer.adPubs = streamer.adPubs || 0;
            if (!Array.isArray(pageStats.adBlocks)) {
                pageStats.adBlocks = [];
            }
            var created = {
                t: now,
                channel: channel,
                ms: 0,
                pubs: 0,
                midroll: !!data.midroll,
                backup: null,
                quality: ''
            };
            pageStats.adBlocks.push(created);
            if (pageStats.adBlocks.length > AD_BLOCKS_MAX) {
                pageStats.adBlocks.shift();
            }
            spCurrentAdKey = { t: now, channel: channel };
            spAdBreakSawPubs = spPodIds(data).length > 0;
            spAddPubs(channel, created, freshPubs);
        } else if (data.active) {
            // Le flux de secours n'est connu qu'aux messages suivants.
            entry = spCurrentAdEntry(channel);
            if (!entry || data.searching) {
                return;
            }
            // Comptée au premier message comme pub en cours de stream,
            // puis annoncée comme pub de début : on la retire des
            // compteurs (purgePrerollAds s'occupe des stats).
            if (!data.midroll) {
                entry.midroll = false;
                spAdBreakState = 'purged';
                spStreamStats.count = Math.max(0, spStreamStats.count - 1);
                spStreamStats.pubs = Math.max(0, (spStreamStats.pubs || 0) - (entry.pubs || 0));
                purgePrerollAds(pageStats);
                spStreamStats.adStart = 0;
                spCurrentAdKey = null;
                spSaveStreamStats();
                scheduleStatsSave();
                return;
            }
            var changed = freshPubs > 0;
            if (spPodIds(data).length) {
                spAdBreakSawPubs = true;
            }
            spAddPubs(channel, entry, freshPubs);
            var backup = data.backupType || 'blank';
            var quality = data.backupType ? (data.quality || '') : '';
            if (
                entry.backup !== backup ||
                entry.quality !== quality ||
                entry.midroll !== !!data.midroll
            ) {
                entry.backup = backup;
                entry.quality = quality;
                entry.midroll = !!data.midroll;
                changed = true;
            }
            if (!changed) {
                return;
            }
        } else if (spAd.active && spStreamStats.adStart) {
            var ms = Date.now() - spStreamStats.adStart;
            spStreamStats.ms += ms;
            spStreamStats.adStart = 0;
            totals.adsBlockedMsGlobal = (totals.adsBlockedMsGlobal || 0) + ms;
            streamer = getStreamerStats(channel);
            streamer.adsBlockedMs = (streamer.adsBlockedMs || 0) + ms;
            // La médaille juge la chaîne : la pub de début dépend de quand
            // on ouvre le stream, pas du streamer.
            if (spAdMidroll) {
                streamer.adShareAdMs = (streamer.adShareAdMs || 0) + ms;
            }
            entry = spCurrentAdEntry(channel);
            if (entry) {
                entry.ms = ms;
                // Twitch n'a annoncé aucune pub de toute la coupure :
                // elle en contenait au moins une.
                if (!entry.pubs && !spAdBreakSawPubs) {
                    spAddPubs(channel, entry, 1);
                }
            }
            spCurrentAdKey = null;
        } else {
            return;
        }
        spSaveStreamStats();
        scheduleStatsSave();
    }

    // « 42 s », « 3 min », « 1 h 05 » : une case de 90 px de large.
    function spFormatAdTime(ms) {
        var seconds = Math.round((ms || 0) / 1000);
        if (seconds < 60) {
            return seconds + ' s';
        }
        var minutes = Math.round(seconds / 60);
        if (minutes < 60) {
            return minutes + ' min';
        }
        return Math.floor(minutes / 60) + ' h ' + pad2(minutes % 60);
    }

    // Part de pub dans le temps regardé, en %. null = pas calculable.
    function adSharePercent(adMs, watchMs) {
        if (!(watchMs > 0) || (adMs || 0) > watchMs) {
            return null;
        }
        return (adMs || 0) / watchMs * 100;
    }
    // « 0,8 % » sous 10 %, « 14 % » au-dessus.
    function formatAdShare(pct) {
        if (pct === null) {
            return '—';
        }
        if (pct > 0 && pct < 10) {
            return tt(String(Math.round(pct * 10) / 10).replace('.', ',') + ' %', (Math.round(pct * 10) / 10) + '%');
        }
        return Math.round(pct) + tt(' %', '%');
    }
    var AD_SHARE_HIGH = 15;

    // ------------------------------------------------------------
    // Médaille d'une chaîne selon sa part de pub
    // ------------------------------------------------------------
    //
    // Calculée sur un compteur à part (adShareAdMs / adShareWatchMs),
    // démarré avec elle : les pubs étaient comptées bien avant le
    // temps regardé, les mélanger aurait donné des 💩 injustes. Rien
    // avant 30 min regardées : la pub d'ouverture ferait passer
    // n'importe quelle chaîne pour un enfer de pubs.
    var AD_MEDAL_MIN_WATCH_MS = 30 * 60 * 1000;

    var AD_MEDALS = [
        { max: 0, zero: true, icon: '🏆', label: 'Zéro pub', labelEn: 'Zero ads' },
        { max: 3, icon: '🥇', label: 'Très peu de pub', labelEn: 'Very few ads' },
        { max: 7, icon: '🥈', label: 'Peu de pub', labelEn: 'Few ads' },
        { max: 12, icon: '🥉', label: 'Pub raisonnable', labelEn: 'Reasonable ads' },
        { max: 20, icon: '', label: 'Pas mal de pub', labelEn: 'Quite a lot of ads' },
        { max: Infinity, icon: '💩', label: 'Beaucoup de pub', labelEn: 'Lots of ads' }
    ];

    function medalLabel(medal) {
        return tt(medal.label, medal.labelEn || medal.label);
    }

    function adShareOf(s) {
        return s ? adSharePercent(s.adShareAdMs || 0, s.adShareWatchMs || 0) : null;
    }

    function adMedalFor(s) {
        if (!s || (s.adShareWatchMs || 0) < AD_MEDAL_MIN_WATCH_MS) {
            return null;
        }
        var pct = adShareOf(s);
        if (pct === null) {
            return null;
        }
        for (var i = 0; i < AD_MEDALS.length; i++) {
            if (AD_MEDALS[i].zero ? pct === 0 : pct < AD_MEDALS[i].max) {
                return AD_MEDALS[i];
            }
        }
        return null;
    }

    // La médaille seule, avec son infobulle, pour les tableaux du
    // dashboard. Vide tant qu'il n'y en a pas.
    function adMedalHTML(s) {
        var medal = adMedalFor(s);
        if (!medal || !medal.icon) {
            return '';
        }
        return (
            '<span class="tp9-ad-medal" data-tp9-tip-info data-tp9-tip="' +
                escapeHTML(medal.icon + ' ' + medalLabel(medal)) + '"' +
                ' data-tp9-tip-sub="' + escapeHTML(
                    medal.zero
                        ? tt('Jamais de pub pendant que tu regardes.', 'Never an ad while you watch.')
                        : formatAdShare(adShareOf(s)) + tt(' de pub sur ', ' ads over ') +
                            formatDuration(s.adShareWatchMs) + tt(' regardées.', ' watched.')
                ) + '">' + medal.icon + '</span>'
        );
    }
    function renderAdblockStats() {
        if (!dashboard) {
            return;
        }
        var card = dashboard.querySelector('.tp9-sans-proxy-card');
        if (!card) {
            return;
        }
        var current = spStreamStats.channel && spStreamStats.channel === getTestChannel();
        var onExpVod = typeof expVodAdblockOn === 'function' && expVodAdblockOn();
        var playingExpVod = onExpVod && typeof expVodIsPlayingVod === 'function' && expVodIsPlayingVod();
        var live = !playingExpVod && !!(spAd.active && spAd.channel && spAd.channel === getTestChannel());
        card.classList.toggle('tp9-ab-live', live);
        card.querySelector('.tp9-sans-proxy-title').textContent = playingExpVod
            ? tt('VOD sans pub active (~' + Math.max(1, Math.round(dvrCurrentOffset())) + ' s)', 'Ad-free VOD active (~' + Math.max(1, Math.round(dvrCurrentOffset())) + 's)')
            : (live
                ? tt('Pub en cours de blocage…', 'Blocking an ad…')
                : tt('Bloqueur de pub actif', 'Ad blocker active'));
        var notesWrap = card.querySelectorAll('.tp9-sans-proxy-note');
        if (notesWrap && notesWrap.length >= 2) {
            if (onExpVod) {
                notesWrap[0].textContent = playingExpVod
                    ? tt('Lecture sur la VOD sans pub · Direct coupé en arrière-plan (0 Ko/s)', 'Playing ad-free VOD · Background live paused (0 KB/s)')
                    : tt('En attente d\'une VOD lisible (≥ 35 s) · Repli auto sur VAFT actif', 'Waiting for readable VOD (≥ 35s) · Auto VAFT fallback active');
                notesWrap[1].textContent = tt('Tchat & Raids synchronisés · Points de chaîne & Drops conservés', 'Chat & Raids synced · Channel Points & Drops preserved');
            } else if (swapPlusOn()) {
                notesWrap[0].textContent = tt('Swap+ actif · Flux unique reconstruit via session ombre (H.264)', 'Swap+ active · Single spliced stream via shadow session (H.264)');
                notesWrap[1].textContent = tt('Principal en embed (repli site) · Secours auto sur Swap classique', 'Embed primary (site fallback) · Auto Classic Swap fallback');
            } else {
                notesWrap[0].textContent = tt('Lecteur autoplay sans pub pendant les coupures', 'Ad-free autoplay player during ad breaks');
                notesWrap[1].textContent = tt('Zéro blocage ni relance · recalage direct auto', 'Zero freeze or reload · auto live resync');
            }
        }
        card.querySelector('.tp9-ab-count').textContent =
            current ? (spStreamStats.pubs || 0) : 0;
        card.querySelector('.tp9-ab-count-sub').textContent =
            formatCoupures(current ? spStreamStats.count : 0);
        card.querySelector('.tp9-ab-time').textContent =
            spFormatAdTime(current ? spStreamStats.ms : 0);
        // Chaîne affichée, depuis toujours : ni un F5 ni un changement
        // de chaîne ne remettent ces chiffres à zéro.
        var channelNow = getTestChannel();
        var channelStats = channelNow ? pageStats.streamers[channelNow] : null;
        card.querySelector('.tp9-ab-total').textContent =
            channelStats ? (channelStats.adPubs || 0) : 0;
        card.querySelector('.tp9-ab-total-sub').textContent =
            formatCoupures(channelStats ? channelStats.adsBlocked : 0);
        var ratio = card.querySelector('.tp9-ab-ratio');
        if (ratio) {
            var adMs = channelStats ? (channelStats.adShareAdMs || 0) : 0;
            var watchMs = channelStats ? (channelStats.adShareWatchMs || 0) : 0;
            var pct = adSharePercent(adMs, watchMs);
            var medal = adMedalFor(channelStats);
            ratio.querySelector('.tp9-ab-ratio-text').innerHTML =
                watchMs < 1000
                    ? tt('Le compte démarre avec la lecture', 'Counting starts with playback')
                    : adMs
                        ? '<b>' + spFormatAdTime(adMs) + tt('</b> de pub sur <b>', '</b> of ads in <b>') +
                            spFormatAdTime(watchMs) + tt('</b> regardées', '</b> watched')
                        : tt('Aucune pub sur <b>', 'No ads in <b>') + spFormatAdTime(watchMs) + tt('</b> regardées', '</b> watched');
            ratio.querySelector('.tp9-ab-ratio-medal').textContent =
                medal ? medal.icon : '';
            ratio.querySelector('.tp9-ab-ratio-note').textContent =
                watchMs < 1000
                    ? ''
                    : medal
                        ? medalLabel(medal) + tt(' sur cette chaîne', ' on this channel')
                        : tt('Médaille dans ', 'Medal in ') +
                            Math.max(1, Math.ceil((AD_MEDAL_MIN_WATCH_MS - watchMs) / 60000)) + ' min';
            ratio.querySelector('.tp9-ab-ratio-pct').textContent = formatAdShare(pct);
            ratio.querySelector('.tp9-ab-ratio-fill').style.width =
                Math.min(100, pct || 0).toFixed(1) + '%';
            ratio.classList.toggle('tp9-ab-ratio-high', pct !== null && pct >= AD_SHARE_HIGH);
        }
    }

    // ------------------------------------------------------------
    // Badge « pub bloquée » en haut à gauche du lecteur
    // ------------------------------------------------------------
    //
    // Comme celui de vaft : il dit qu'une pub est en train d'être
    // bloquée, laquelle (début ou milieu de stream) et en quelle
    // qualité on regarde pendant ce temps. Il disparaît avec la pub.
    var SP_BADGE_TYPES = {
        site: 'site',
        popout: 'popout',
        mobile_web: 'mobile',
        embed: 'intégré',
        frontpage: 'Swap+ (frontpage)',
        thunderdome: 'Swap+ (thunderdome)',
        'picture-by-picture': 'Swap+ (pbp)',
        swap_plus: 'Swap+',
        autoplay: 'autoplay',
        vod: 'VOD',
        proxy: 'proxy'
    };

    var SP_BADGE_TYPES_EN = {
        site: 'site',
        popout: 'popout',
        mobile_web: 'mobile',
        embed: 'embed',
        frontpage: 'Swap+ (frontpage)',
        thunderdome: 'Swap+ (thunderdome)',
        'picture-by-picture': 'Swap+ (pbp)',
        swap_plus: 'Swap+',
        autoplay: 'autoplay',
        vod: 'VOD',
        proxy: 'proxy'
    };

    function spInjectBadgeCSS() {
        if (document.getElementById('tp9-sp-badge-style')) {
            return;
        }
        var style = document.createElement('style');
        style.id = 'tp9-sp-badge-style';
        style.textContent =
            '.player-overlay-background:has(a[href*="turbo"]),' +
            '.player-overlay-background:has(a[href*="how-to-allow-ads"]),' +
            '.turbo-sda-upsell,[role="banner"][aria-label*="Turbo"]{display:none!important}' +
            '.tp9-sp-badge{position:absolute;top:10px;left:10px;z-index:20;' +
            'display:inline-flex;align-items:center;gap:6px;max-width:calc(100% - 20px);' +
            'padding:4px 9px 4px 8px;border-radius:999px;' +
            'background:rgba(10,10,14,.80);border:1px solid rgba(0,229,122,.45);' +
            'box-shadow:0 4px 14px rgba(0,0,0,.45);backdrop-filter:blur(6px);' +
            'color:#e8fff3;font:600 11.5px Inter,Roobert,"Helvetica Neue",Arial,sans-serif;' +
            'white-space:nowrap;pointer-events:auto;cursor:default;' +
            'animation:tp9-sp-badge-in .18s ease-out}' +
            '.tp9-sp-badge-dot{flex:none;width:7px;height:7px;border-radius:50%;' +
            'background:#00e57a;box-shadow:0 0 0 0 rgba(0,229,122,.6);' +
            'animation:tp9-sp-badge-pulse 1.6s ease-out infinite}' +
            '.tp9-sp-badge-sub{display:none}' +
            '.tp9-sp-badge-q{flex:none;padding:1px 5px;border-radius:4px;' +
            'background:rgba(0,229,122,.16);color:#7dffbe;font-size:10.5px;font-weight:700;' +
            'font-variant-numeric:tabular-nums}' +
            '.tp9-sp-badge-title:empty,.tp9-sp-badge-q:empty,.tp9-sp-badge-time:empty{display:none}' +
            '.tp9-sp-badge-time{flex:none;text-align:right;color:#9fe8c4;' +
            'font-size:11px;font-weight:700;font-variant-numeric:tabular-nums}' +
            '.tp9-sp-badge-bar{display:none;position:absolute;left:11px;right:11px;bottom:2px;height:2px;' +
            'border-radius:2px;background:rgba(255,255,255,.12);overflow:hidden}' +
            '.tp9-sp-badge-bar i{display:block;width:0;height:100%;border-radius:inherit;' +
            'background:#00e57a;transition:width .25s linear}' +
            '.tp9-sp-badge-timed{padding-bottom:7px}' +
            '.tp9-sp-badge-timed .tp9-sp-badge-bar{display:block}' +
            '.persistent-player--mini .tp9-sp-badge,[data-a-player-state="mini"] .tp9-sp-badge{top:auto;bottom:6px;left:6px;padding:3px 7px 3px 6px;font-size:10px;gap:5px;max-width:calc(100% - 12px)}' +
            '.persistent-player--mini .tp9-sp-badge-timed,[data-a-player-state="mini"] .tp9-sp-badge-timed{padding-bottom:5px}' +
            '@keyframes tp9-sp-badge-in{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}' +
            '@keyframes tp9-sp-badge-pulse{0%{box-shadow:0 0 0 0 rgba(0,229,122,.6)}' +
            '70%{box-shadow:0 0 0 7px rgba(0,229,122,0)}100%{box-shadow:0 0 0 0 rgba(0,229,122,0)}}' +
            '@media (prefers-reduced-motion:reduce){.tp9-sp-badge,.tp9-sp-badge-dot{animation:none}}';
        (document.head || document.documentElement).appendChild(style);
    }

    // Dernier message reçu du Worker : le badge se redessine quatre fois
    // par seconde entre deux messages, pour le compte à rebours.
    var spBadgeData = null;

    // Délai entre la fin de la dernière pub et la relance du lecteur :
    // trois morceaux de direct (2 s chacun) et la relecture suivante de
    // la liste, voir __sp_adOver dans le Worker. Avant, la relance
    // attendait que Twitch efface ses repères de pub (33 à 36 s). C'est
    // une estimation, d'où le « relance du lecteur… » quand elle est
    // dépassée plutôt qu'un « 0 s » figé.
    var SP_RELOAD_AFTER_AD_MS = 3000;
    var spBadgeTimer = null;
    var spBadgeProgress = null;

    function spHideBadge() {
        spBadgeData = null;
        spBadgeProgress = null;
        if (spBadgeTimer) {
            clearInterval(spBadgeTimer);
            spBadgeTimer = null;
        }
        if (spBadge) {
            spBadge.remove();
            spBadge = null;
        }
    }

    function spUpdateBadge(data) {
        var activeCh = typeof spGetActiveTargetChannel === 'function'
            ? spGetActiveTargetChannel()
            : getTestChannel();
        if (
            isWatchingAdFreeDvrVod() ||
            (typeof expVodIsStartupGateActive === 'function' && expVodIsStartupGateActive()) ||
            !data.active ||
            scriptIsOff() ||
            !data.channel ||
            !activeCh ||
            String(data.channel).toLowerCase() !== String(activeCh).toLowerCase()
        ) {
            spHideBadge();
            return;
        }
        var targetVid = typeof spPlaybackVideo === 'function' ? spPlaybackVideo() : null;
        var player = (targetVid && targetVid.closest && targetVid.closest('.video-player, [data-a-target="video-player"]')) ||
            (getTestChannel() ? document.querySelector('.video-player') : null);
        if (!player) {
            return;
        }
        spInjectBadgeCSS();
        if (!spBadge) {
            spBadge = document.createElement('div');
            spBadge.className = 'tp9-sp-badge';
            spBadge.setAttribute('data-tp9-tip-info', '');
            spBadge.innerHTML =
                '<span class="tp9-sp-badge-dot"></span>' +
                '<span class="tp9-sp-badge-title"></span>' +
                '<span class="tp9-sp-badge-sub"></span>' +
                '<span class="tp9-sp-badge-q"></span>' +
                '<span class="tp9-sp-badge-time"></span>' +
                '<span class="tp9-sp-badge-bar"><i></i></span>';
            if (typeof attachTooltips === 'function') {
                attachTooltips(spBadge);
            }
        }
        // Twitch reconstruit son lecteur (relance en 2K/4K) : le badge
        // est reposé dans le nouveau à chaque relecture de la liste.
        if (spBadge.parentNode !== player) {
            player.appendChild(spBadge);
        }
        spBadgeData = data;
        spRenderBadge();
        if (!spBadgeTimer) {
            spBadgeTimer = setInterval(spRenderBadge, 250);
        }
    }

    function spSetBadgeText(selector, text) {
        var el = spBadge.querySelector(selector);
        if (el && el.textContent !== text) {
            el.textContent = text;
        }
    }

    // « Pub 2/3 · autoplay 480p 12 s », et une barre sous le texte qui
    // se remplit pendant la pub en cours puis repart de zéro.
    function spRenderBadge() {
        var data = spBadgeData;
        if (!spBadge || !data) {
            return;
        }
        var pod = data.pod || null;
        var now = Date.now();
        var pos = pod && pod.pos ? pod.pos : 0;
        var len = pod && pod.len ? pod.len : 0;
        var timed = !!(pod && pod.end > pod.start);
        var ended = timed && now >= pod.end;
        var title;
        var engineDetail = '';
        var quality = '';
        var time = '';
        var progress = null;
        var kindWord = data.midroll ? 'midroll' : 'preroll';
        var isZeroReloadAutoplay = (data.backupType === 'autoplay' || data.backupType === 'swap_plus' || !!data.swapPlusActive || spAutoplayActive);
        if (data.swapPlusActive && data.shadowType) {
            engineDetail = 'Swap+ (' + data.shadowType + ')';
        } else if (data.backupType) {
            engineDetail = tt(SP_BADGE_TYPES[data.backupType] || data.backupType, SP_BADGE_TYPES_EN[data.backupType] || data.backupType);
        } else {
            engineDetail = 'autoplay';
        }
        if (spReturnInProgress) {
            title = tt('Retour…', 'Resuming…');
            quality = data.quality || spAutoplayQuality || '';
            progress = 1;
        } else if (data.searching) {
            title = tt('Pub…', 'Ad…');
        } else if (ended && pos && len && pos >= len) {
            var reloadIn = Math.ceil((pod.end + SP_RELOAD_AFTER_AD_MS - now) / 1000);
            title = isZeroReloadAutoplay ? tt('Retour…', 'Resuming…') : tt('Relance…', 'Reload…');
            if (reloadIn >= 1) {
                time = reloadIn + 's';
            }
            quality = data.quality || (isZeroReloadAutoplay ? spAutoplayQuality : '') || '';
            progress = (now - pod.end) / SP_RELOAD_AFTER_AD_MS;
        } else {
            if (pos && len) {
                title = tt('Pub ', 'Ad ') + (ended ? Math.min(pos + 1, len) : pos) + '/' + len;
            } else {
                title = tt('Pub', 'Ad');
            }
            if (data.swapPlusActive && data.shadowType) {
                quality = data.quality || '';
            } else if (data.backupType) {
                quality = data.quality || ((data.backupType === 'autoplay' || spAutoplayActive) ? spAutoplayQuality : '') || '';
            } else if (spAutoplayActive) {
                quality = spAutoplayQuality || '';
            }
            if (timed && !ended) {
                time = Math.max(1, Math.ceil((pod.end - now) / 1000)) + 's';
                progress = (now - pod.start) / (pod.end - pod.start);
            } else if (ended && pos && len) {
                progress = 0;
            }
        }
        var shortQuality = quality ? String(quality).replace(/(\d+p)(?:30|60)$/i, '$1') : '';
        spSetBadgeText('.tp9-sp-badge-title', title);
        spSetBadgeText('.tp9-sp-badge-sub', '');
        spSetBadgeText('.tp9-sp-badge-q', shortQuality);
        spSetBadgeText('.tp9-sp-badge-time', time);
        var tipTitle = tt('Pub bloquée (', 'Ad blocked (') + kindWord + ')' + (pos && len ? (' · ' + pos + '/' + len) : '');
        var tipSub = engineDetail + (quality ? (' · ' + quality) : '') + (time ? (' · ' + time) : '');
        if (spBadge.getAttribute('data-tp9-tip') !== tipTitle) {
            spBadge.setAttribute('data-tp9-tip', tipTitle);
        }
        if (spBadge.getAttribute('data-tp9-tip-sub') !== tipSub) {
            spBadge.setAttribute('data-tp9-tip-sub', tipSub);
        }
        spBadge.classList.toggle('tp9-sp-badge-timed', progress !== null);
        var fill = spBadge.querySelector('.tp9-sp-badge-bar i');
        if (fill && progress !== null) {
            progress = Math.max(0, Math.min(1, progress));
            // Nouvelle pub : la barre repart de zéro d'un coup, sans
            // glisser à reculons.
            if (spBadgeProgress !== null && progress < spBadgeProgress - 0.05) {
                fill.style.transition = 'none';
                fill.style.width = (progress * 100).toFixed(1) + '%';
                void fill.offsetWidth;
                fill.style.transition = '';
            } else {
                fill.style.width = (progress * 100).toFixed(1) + '%';
            }
        }
        spBadgeProgress = progress;
    }

    // Surveillance douce du lecteur principal HORS coupure pub, et maintien
    // sans aucune relance du double lecteur pendant les pubs autoplay.
    function sansProxyBufferTick() {
        if (isDashboardOnlyTab || !vaftPlaybackOn()) {
            return;
        }
        if (isUserExplicitlyPausedLive()) {
            if (spAutoplayActive && spAutoplayVideo && !spAutoplayVideo.paused) {
                try { spAutoplayVideo.pause(); } catch (ePauseAp) {}
            }
            spBuffer.same = 0;
            spBuffer.deadTicks = 0;
            spBuffer.rebufferTicks = 0;
            return;
        }
        if (dvrStreamEnded() || (dvrOverlay && !dvrIsLive())) {
            spBuffer.same = 0;
            spBuffer.deadTicks = 0;
            spBuffer.rebufferTicks = 0;
            return;
        }
        var curCh = getTestChannel();
        var watchedCh = typeof spGetActiveTargetChannel === 'function'
            ? spGetActiveTargetChannel()
            : (curCh || (typeof getWatchedChannel === 'function' ? getWatchedChannel() : null));
        if (!watchedCh) {
            if (spAutoplayActive) {
                spStopAutoplayOverlay(true);
                spAd.active = false;
                spAd.stripping = false;
                spAd.searching = false;
                spHideBadge();
            }
            spBuffer.same = 0;
            spBuffer.deadTicks = 0;
            spBuffer.rebufferTicks = 0;
            return;
        }
        if (curCh && !spAd.active && !(typeof expVodIsStartupGateActive === 'function' && expVodIsStartupGateActive())) {
            spWarmAutoplayForChannel(curCh);
        }
        // En mode lecteur réduit (mini-player hors page de chaîne) pendant une pub VAFT :
        // maintient l'overlay autoplay et le muet sur la vidéo de pub sans parcourir le Fiber #root.
        if (!curCh && (spAutoplayActive || (spAd.active && !proxyAdsOnlyOn()))) {
            var miniNow = Date.now();
            var miniVid = typeof spPlaybackVideo === 'function' ? spPlaybackVideo() : null;
            spBuffer.same = 0;
            spBuffer.deadTicks = 0;
            spBuffer.rebufferTicks = 0;
            if (!miniVid) {
                if (spAutoplayActive) {
                    spStopAutoplayOverlay(true);
                }
                spAd.active = false;
                spAd.stripping = false;
                spAd.searching = false;
                spHideBadge();
                return;
            }
            spPositionAutoplayOverlay(miniVid);
            if (spAutoplayMutingMain) {
                dvrSyncVolumeFromPlayer(miniVid);
            }
            var lastMiniBgNudge = typeof spLastBgPlayNudgeAt !== 'undefined' ? spLastBgPlayNudgeAt : 0;
            if (miniVid.paused && miniVid.readyState >= 3 && (miniNow - lastMiniBgNudge) >= 2800) {
                if (typeof spLastBgPlayNudgeAt !== 'undefined') spLastBgPlayNudgeAt = miniNow;
                try {
                    var pMiniBg = miniVid.play();
                    if (pMiniBg && typeof pMiniBg.catch === 'function') pMiniBg.catch(function () {});
                } catch (eMiniBg) {}
            }
            if (spAutoplayVideo && spAutoplayVideo.paused && spAutoplayVideo.readyState >= 2) {
                if (typeof spEnsureAutoplayPlaying === 'function') {
                    spEnsureAutoplayPlaying();
                } else {
                    try {
                        var pMiniFg = spAutoplayVideo.play();
                        if (pMiniFg && typeof pMiniFg.catch === 'function') pMiniFg.catch(function () {});
                    } catch (eMiniFg) {}
                }
            }
            if (spAd.active && spAd.lastUpdateAt > 0 && (miniNow - spAd.lastUpdateAt) > 25000) {
                spHandleMessage({
                    type: 'spAd',
                    channel: spAd.channel || watchedCh,
                    active: false,
                    stripping: false,
                    usedProxyInBreak: false
                });
            }
            return;
        }
        var parts = spPlayerParts(false);
        if (!parts || !parts.player || !parts.state) {
            return;
        }
        var player = parts.player;
        try {
            if (!player.core) {
                spParts = null;
                return;
            }
            var now = Date.now();
            var content = parts.state.props && parts.state.props.content;
            if (!content || content.type !== 'live') {
                return;
            }
            var video = player.getHTMLVideoElement && player.getHTMLVideoElement();
            if (
                video &&
                (
                    isAutoplayProtectedPause(video) ||
                    (typeof isHomeCarouselVideo === 'function' && isHomeCarouselVideo(video)) ||
                    (typeof isPreviewOrAuxiliaryVideo === 'function' && isPreviewOrAuxiliaryVideo(video))
                )
            ) {
                spBuffer.same = 0;
                spBuffer.deadTicks = 0;
                spBuffer.rebufferTicks = 0;
                return;
            }
            // Pendant toute la durée d'une pub couverte par le lecteur autoplay
            // (et pendant le recalage de sortie), AUCUNE relance setSrc n'est émise.
            if (spAutoplayActive || (spAd.active && !proxyAdsOnlyOn())) {
                spBuffer.same = 0;
                spBuffer.deadTicks = 0;
                spBuffer.rebufferTicks = 0;
                if (video) {
                    spPositionAutoplayOverlay(video);
                    if (video.paused) {
                        if (typeof spNudgeMainVideoIfIdleOrStuck === 'function') {
                            spNudgeMainVideoIfIdleOrStuck(video, parts, 2800);
                        }
                    }
                    // Maintient le lecteur principal caché proche du bord du direct pendant les longues
                    // pubs par accélération douce (zéro seek MSE), pour qu'IVS télécharge immédiatement
                    // les segments live de sortie dès la fin de la pub.
                    if (!spReturnInProgress && spAutoplayVisible) {
                        var bgAhead = spAheadOf(video);
                        if (bgAhead > 8.5) {
                            spRestoreMainPlaybackRate(video);
                            var bgBufEnd = spBufferedEndAt(video);
                            if ((video.currentTime || 0) < bgBufEnd - 3.0) {
                                try { video.currentTime = bgBufEnd - 2.6; } catch (eBgDrain) {}
                            }
                        } else if (bgAhead > 4.2 && !video.paused) {
                            if (Math.abs((video.playbackRate || 1) - 1.5) > 0.03) {
                                try {
                                    video.playbackRate = 1.5;
                                    spMainDrainActive = true;
                                } catch (eBgRate) {}
                            }
                        } else if (spMainDrainActive && bgAhead <= 2.8) {
                            spRestoreMainPlaybackRate(video);
                        }
                    }
                }
                if (spAutoplayVideo && spAutoplayVideo.paused && spAutoplayVideo.readyState >= 2) {
                    if (typeof spEnsureAutoplayPlaying === 'function') {
                        spEnsureAutoplayPlaying();
                    } else {
                        try {
                            var pFg = spAutoplayVideo.play();
                            if (pFg && typeof pFg.catch === 'function') pFg.catch(function () {});
                        } catch (eFgPlay) {}
                    }
                }
                if (spAd.active && spAd.lastUpdateAt > 0 && (now - spAd.lastUpdateAt) > 25000) {
                    spHandleMessage({
                        type: 'spAd',
                        channel: spAd.channel || curCh,
                        active: false,
                        stripping: false,
                        usedProxyInBreak: false
                    });
                }
                return;
            }
            if (spAd.active) {
                var adPollDead = spAd.lastUpdateAt > 0 && (now - spAd.lastUpdateAt) > 16000;
                var adMediaErr = !!(video && video.error && spAd.lastUpdateAt > 0 && (now - spAd.lastUpdateAt) > 6000);
                if ((adPollDead || adMediaErr) && spBuffer.lastFix <= now - 8000) {
                    spHandleMessage({ type: 'spAd', channel: spAd.channel || curCh, active: false, stripping: false });
                    logEvent('warn', '🛡️ Flux proxy temporaire interrompu pendant la pub : relance automatique du lecteur');
                    spPlayerTask('reload', { force: true });
                    return;
                }
                if (spBuffer.lastFix > now - 10000) {
                    return;
                }
            } else if (spBuffer.lastFix > now - 8000) {
                return;
            }
            var coreState = player.core.state || {};
            if (coreState.path && coreState.path !== spBuffer.path) {
                spBuffer.path = coreState.path;
                spBuffer.started = false;
                spBuffer.same = 0;
                spBuffer.deadTicks = 0;
                spBuffer.rebufferTicks = 0;
            }
            var pState = '';
            try {
                pState = typeof player.getState === 'function' ? player.getState() : '';
            } catch (e2) {}
            if (pState === 'Playing') {
                spBuffer.started = true;
            }
            if (!spAd.active) {
                if ((video && (video.error || video.ended)) || pState === 'Ended' || (spBuffer.started && !video)) {
                    spBuffer.rebufferTicks = 0;
                    spBuffer.deadTicks = (spBuffer.deadTicks || 0) + 1;
                    if (spBuffer.deadTicks >= 5) {
                        spBuffer.deadTicks = 0;
                        logEvent('info', '🔄 Lecteur Twitch interrompu (écran noir / fin prématurée) : relance automatique du lecteur');
                        spPlayerTask('reload', { force: true });
                    }
                    return;
                }
                if (video && video.paused) {
                    // Chargement initial avant le tout premier démarrage : ne pas perturber IVS.
                    if (!spBuffer.started) {
                        spBuffer.rebufferTicks = 0;
                        if (pState === 'Idle') {
                            spBuffer.deadTicks = (spBuffer.deadTicks || 0) + 1;
                            if (spBuffer.deadTicks === 4) {
                                try { player.play(); } catch (eInitPlay) {}
                            } else if (spBuffer.deadTicks >= 25) {
                                spBuffer.deadTicks = 0;
                                spPlayerTask('reload', { force: true });
                            }
                        } else {
                            spBuffer.deadTicks = 0;
                        }
                        return;
                    }
                    var videoAhead = spAheadOf(video);
                    var ivsBufDur = 0;
                    try {
                        ivsBufDur = typeof player.getBufferDuration === 'function'
                            ? (Number(player.getBufferDuration()) || 0)
                            : 0;
                    } catch (eBufDur) {}
                    var maxAhead = Math.max(videoAhead, ivsBufDur);
                    var ivsWantsPlay = (pState === 'Playing' || pState === 'Buffering');
                    var hasReadyCushion = (video.readyState >= 4 || maxAhead >= 0.9);

                    // Cas 1 : Rechargement temporaire de tampon d'Amazon IVS (notamment sous Firefox,
                    // où IVS appelle video.pause() quand la réserve tombe à ~0 s tout en gardant
                    // player.getState() sur 'Playing' ou 'Buffering'). On laisse IVS regarnir son
                    // tampon sans jamais détruire le lecteur par setSrc au bout de 5 s.
                    if (ivsWantsPlay && !hasReadyCushion) {
                        spBuffer.deadTicks = 0;
                        if (
                            typeof spBuffer.rebufferTime === 'number' &&
                            Math.abs((video.currentTime || 0) - spBuffer.rebufferTime) > 0.05
                        ) {
                            spBuffer.rebufferTicks = 0;
                        }
                        spBuffer.rebufferTime = video.currentTime || 0;
                        spBuffer.rebufferTicks = (spBuffer.rebufferTicks || 0) + 1;
                        if (
                            video.readyState >= 3 &&
                            maxAhead >= 0.45 &&
                            (spBuffer.rebufferTicks === 5 || spBuffer.rebufferTicks === 12)
                        ) {
                            try {
                                var pNudge = video.play();
                                if (pNudge && typeof pNudge.catch === 'function') pNudge.catch(function () {});
                            } catch (eNudge) {}
                        } else if (spBuffer.rebufferTicks >= 30) {
                            spBuffer.rebufferTicks = 0;
                            logEvent('info', '🔄 Tampon du lecteur Twitch tari depuis plus de 18 s : relance automatique du lecteur');
                            spPlayerTask('reload', { force: true });
                        }
                        return;
                    }

                    // Cas 2 : Le tampon est regarni (>= 0,9 s ou readyState 4) mais la balise <video>
                    // est restée en pause, ou l'état IVS a décroché hors Playing/Buffering :
                    // reprise douce directe via video.play() (car player.play() seul est ignoré par IVS
                    // quand son état interne vaut déjà 'Playing'), sans aucun setSrc destructif.
                    spBuffer.rebufferTicks = 0;
                    spBuffer.deadTicks = (spBuffer.deadTicks || 0) + 1;
                    var shouldNudgeDead = (pState === 'Buffering')
                        ? (spBuffer.deadTicks === 8 || spBuffer.deadTicks === 18)
                        : (
                            spBuffer.deadTicks === 2 ||
                            spBuffer.deadTicks === 5 ||
                            spBuffer.deadTicks === 10 ||
                            spBuffer.deadTicks === 18
                        );
                    if (shouldNudgeDead) {
                        if (!ivsWantsPlay) {
                            try { player.play(); } catch (ePlayP) {}
                        }
                        try {
                            var pSoft = video.play();
                            if (pSoft && typeof pSoft.catch === 'function') pSoft.catch(function () {});
                        } catch (ePlayV) {}
                    } else if (spBuffer.deadTicks >= 30) {
                        spBuffer.deadTicks = 0;
                        logEvent('info', '🔄 Lecteur Twitch figé en pause involontaire : relance automatique du lecteur');
                        spPlayerTask('reload', { force: true });
                    }
                    return;
                }
                spBuffer.deadTicks = 0;
                spBuffer.rebufferTicks = 0;
            }
            var position = coreState.position;
            var buffered = coreState.bufferedPosition;
            var duration = player.getBufferDuration();
            var time = video ? video.currentTime : null;
            if (position === undefined || buffered === undefined || time === null) {
                spBuffer.same = 0;
                spBuffer.time = time;
                return;
            }
            var stallThreshold = spAd.active ? 14 : 25;
            if (
                spBuffer.started &&
                spBuffer.time !== null &&
                Math.abs(time - spBuffer.time) < 0.05 &&
                spBuffer.position === position &&
                spBuffer.buffered === buffered &&
                spBuffer.duration >= duration &&
                (position !== 0 || buffered !== 0 || duration !== 0)
            ) {
                spBuffer.same++;
                if (!spAd.active && spBuffer.same === 6 && video && video.readyState >= 3 && spAheadOf(video) >= 0.6) {
                    try {
                        var pUnstick = video.play();
                        if (pUnstick && typeof pUnstick.catch === 'function') pUnstick.catch(function () {});
                    } catch (eUnstick) {}
                } else if (spBuffer.same >= stallThreshold) {
                    spBuffer.same = 0;
                    logEvent('info', 'Lecteur Twitch bloqué en chargement : relance automatique du lecteur');
                    spPlayerTask('reload', { force: true });
                }
            } else {
                spBuffer.same = 0;
            }
            spBuffer.position = position;
            spBuffer.buffered = buffered;
            spBuffer.duration = duration;
            spBuffer.time = time;
        } catch (e) {
            spParts = null;
        }
    }

    // Proxy / Adblock / Désactivé. Entrer dans le mode Désactivé ou en
    // sortir recharge la page : les accroches se posent au chargement.
    function setPlayMode(mode) {
        var off = mode === 'off';
        if (off === scriptIsOff()) {
            pageConfig.scriptOff = off;
            if (off) {
                saveConfig(pageConfig);
            } else {
                setProxiesEnabled(mode === 'proxy');
                saveConfig(pageConfig);
            }
            return;
        }
        pageConfig.scriptOff = off;
        if (!off) {
            pageConfig.proxiesEnabled = mode === 'proxy';
        }
        saveConfig(pageConfig);
        broadcastConfig();
        logEvent(
            'info',
            off
                ? 'Bloqueur de pub désactivé : la page se recharge, Twitch sans proxy ni Adblock'
                : 'Bloqueur de pub réactivé en mode ' + (mode === 'proxy' ? 'Proxy' : 'Adblock') + ' : la page se recharge'
        );
        setTimeout(function () {
            location.reload();
        }, 150);
    }

    function setProxiesEnabled(on) {
        if (proxiesOn() === on) {
            return;
        }
        pageConfig.proxiesEnabled = on;
        saveConfig(pageConfig);
        broadcastConfig();
        if (typeof syncExpVodAdblockState === 'function') {
            syncExpVodAdblockState();
        }
        watchdogReset();
        adCleanWatch = null;
        spStopAutoplayOverlay(true);
        spAd.active = false;
        spAd.stripping = false;
        spBuffer.same = 0;
        spHideBadge();
        if (!on && activeProxyInfo && activeProxyInfo.channel) {
            activeProxyInfo = {
                proxyId: null,
                proxyName: null,
                channel: activeProxyInfo.channel,
                direct: true,
                sansProxy: true,
                timestamp: Date.now()
            };
        } else if (on && !proxyAdsOnlyOn() && activeProxyInfo && activeProxyInfo.sansProxy) {
            activeProxyInfo = null;
        }
        logEvent(
            'info',
            on
                ? (proxyAdsOnlyOn()
                    ? 'Mode Proxy réactivé (proxy uniquement pendant les pubs)'
                    : 'Proxys réactivés : le flux repasse par les proxys')
                : 'Mode Adblock activé : lecture Twitch directe avec lecteur autoplay sans pub (zéro relance)'
        );
        renderDashboard();
        if (on) {
            setTimeout(autoTestOnLoad, 3000);
        }
        // Le mode choisi ne s'applique qu'à la prochaine demande de
        // flux : on relance le lecteur, le temps que le Worker ait
        // reçu la nouvelle configuration.
        var activeCh = getWatchedChannel() || (getTestChannel() && findPlaybackVideo() ? getTestChannel() : null);
        if (!activeCh) {
            return;
        }
        if (!on) {
            spWarmAutoplayForChannel(activeCh);
        }
        setTimeout(function () {
            if (!reloadTwitchPlayer()) {
                return;
            }
            showToast({
                icon: on ? '📡' : '🛡️',
                title: on ? tt('Proxys réactivés', 'Proxies back on') : tt('Bloqueur de pub sans proxy', 'Ad blocker without proxy'),
                text: tt('Le lecteur a été relancé pour appliquer le changement.', 'The player was restarted to apply the change.'),
                ok: true,
                duration: 4000
            });
        }, 300);
    }

    function setProxyAdsOnly(on) {
        on = !!on;
        if (!!pageConfig.proxyAdsOnly === on) {
            return;
        }
        pageConfig.proxyAdsOnly = on;
        saveConfig(pageConfig);
        broadcastConfig();
        watchdogReset();
        adCleanWatch = null;
        spStopAutoplayOverlay(true);
        spAd.active = false;
        spAd.stripping = false;
        spBuffer.same = 0;
        spHideBadge();
        logEvent(
            'info',
            on
                ? 'Proxy uniquement pour les pubs : lecture Twitch directe, un proxy prend le relais le temps d\'une coupure'
                : 'Proxys en permanence : le flux repasse par les proxys'
        );
        renderDashboard();
        if (on && proxiesOn()) {
            setTimeout(autoTestOnLoad, 3000);
        }
        if (!proxiesOn() || !(getWatchedChannel() || (getTestChannel() && findPlaybackVideo()))) {
            return;
        }
        setTimeout(function () {
            reloadTwitchPlayer();
        }, 300);
    }

    // ============================================================
    // BLOQUEUR DE PUB (EXPERIMENTAL) — VOD SANS PUB (~30 S DU DIRECT)
    // ============================================================
    // Actif UNIQUEMENT en mode Adblock lorsque l'utilisateur coche
    // « Bloqueur de pub (Experimental) » :
    // 1. Se cale au plus près du bord lisible de la VOD du live (~30 s)
    //    sans jamais basculer dans le DIRECT contenant des pubs.
    // 2. Coupe le téléchargement du flux live en arrière-plan (0 Ko/s)
    //    dès que la VOD tourne, tout en envoyant le signal Spade
    //    « minute-watched » chaque minute (Points de chaîne, Coffres,
    //    Drops et Séries de visionnage conservés à 100 %).
    // 3. Synchronise le tchat IRC (tmi-sent-ts) et retarde les Raids
    //    sortants (~30 s) sur l'horloge exacte de la VOD.
    // 4. Bascule automatiquement sur le VAFT classique si le streamer
    //    n'a pas de VOD accessible ou vient tout juste de lancer son live.
    var EXP_VOD_MIN_DEPTH_SECONDS = 40;
    var EXP_VOD_TARGET_OFFSET_SECONDS = 30;
    var EXP_VOD_CHAT_QUEUE_MAX = 2500;
    // Latence moyenne d'un viewer Twitch en direct (Low-Latency HLS ~2,2 s) :
    // un message envoyé à tmi-sent-ts réagit à une image capturée au mieux à
    // (tmi-sent-ts - 2,2 s). Ajouter ce décalage à l'horloge de la tête de lecture
    // VOD aligne les réactions du tchat sur l'action à l'écran exactement comme en
    // direct, sans aucun risque de spoil.
    var EXP_VOD_LIVE_VIEWER_LATENCY_MS = 2200;
    // Délai moyen d'empaquetage/publication CloudFront après la fin d'un segment VOD.
    var EXP_VOD_PACKAGER_DELAY_MS = 2000;

    var expVodHoverListenersBound = false;
    var expVodHoverTimer = null;
    var expVodHoveredChannel = null;
    var expVodPrefetchCooldowns = {};

    var expVodWasActive = false;
    var expVodActiveChannel = null;
    var expVodAutoEnteredVod = false;
    var expVodAnnouncedChannel = null;
    var expVodUserRewound = false;
    var expVodInitialSnapPending = false;
    var expVodPlaylistHasEndlist = false;
    var expVodPdtZeroMs = 0;
    var expVodLocalZeroMs = 0;
    var expVodPrevLevelPollAt = 0;
    var expVodAnchorSamples = 0;
    var expVodLastVodEndSec = 0;
    var expVodLastCushionSec = 24;
    var expVodMeasuredEdgeLagSec = 0;
    var expVodPlayingSince = 0;
    var expVodWasBgPaused = false;
    var expVodLastReprobeAt = 0;
    var expVodEndedVerifyInFlight = false;

    var expVodHudListenersBound = false;
    var expVodPointerInPlayer = false;
    var expVodHoveringControls = false;
    var expVodLastClientX = -9999;
    var expVodLastClientY = -9999;
    var expVodLastHudWakeAt = 0;
    var expVodLastKeyWakeAt = 0;
    var expVodPointerLeftAt = 0;
    var expVodHudIdleTimer = null;

    var expVodStartupGateChannel = null;
    var expVodStartupDeadline = 0;
    var expVodStartupTimer = null;
    var expVodBootCheckQueued = false;
    var expVodCurtainEl = null;

    var EXP_VOD_LIVE_IRC_HISTORY_MAX = 1800;
    var EXP_VOD_LIVE_IRC_MAX_AGE_MS = 45 * 60 * 1000;
    var DVR_VOD_COMMENTS_SHA256 = 'b70a3591ff0f4e0313d126c6a1502d79a1c02baebb288227c582044aa76adf6a';
    var DVR_VOD_CHAT_CONTEXT_COUNT = 12;
    var DVR_VOD_CHAT_PREFETCH_AHEAD_SEC = 26;
    var DVR_VOD_CHAT_QUEUE_MAX = 3000;

    var expVodChatQueue = [];
    var expVodChatFlushTimer = null;
    var expVodChatVisBound = false;
    var expVodServerClockOffsetMs = 0;
    var expVodHasServerClockOffset = false;
    var expVodClockLowStreak = 0;
    var expVodCachedSelfLogin = '';
    var expVodCachedSelfLoginAt = 0;

    var expVodLiveIrcHistory = [];
    var expVodLiveIrcSeenIds = Object.create(null);
    var expVodLiveIrcChannel = '';

    var dvrVodChatActive = false;
    var dvrVodChatSessionToken = 0;
    var dvrVodChatVideoId = '';
    var dvrVodChatChannel = '';
    var dvrVodChatQueue = [];
    var dvrVodChatSeenIds = Object.create(null);
    var dvrVodChatSeenCount = 0;
    var dvrVodChatNextCursor = '';
    var dvrVodChatHasNextPage = false;
    var dvrVodChatFetchInFlight = false;
    var dvrVodChatLastReqOffsetSec = -1;
    var dvrVodChatLastMaxOffsetSec = -1;
    var dvrVodChatDisableCursor = false;
    var dvrVodChatTailPollAt = 0;

    var dvrReplayChatDebounceTimer = null;
    var dvrReplayChatWasActive = false;
    var dvrReplayChatHasCustomView = false;
    var dvrReplayChatLastChannel = '';
    var dvrReplayChatLastMediaSec = -1;
    var dvrReplayChatPendingSocket = false;

    var expVodSpadeUrl = 'https://spade.twitch.tv/track';
    var expVodSpadeBaseProps = {};
    var expVodCapturedMinuteProps = null;
    var expVodLastNativeMinuteWatchedAt = 0;
    var expVodLastSentMinuteWatchedAt = 0;

    var expVodRaidHookInstalled = false;
    var expVodBypassRaidHook = false;
    var expVodPendingRaid = null;

    function expVodAdblockOn() {
        return !(typeof isDashboardOnlyTab !== 'undefined' && isDashboardOnlyTab) && !scriptIsOff() && !proxiesOn() && !!pageConfig.experimentalVodAdblock;
    }

    function expVodIsPlayingVod() {
        return Boolean(
            expVodAdblockOn() &&
            dvrOverlay &&
            !dvrIsLive() &&
            dvrSourceKind === 'vod' &&
            dvrVideo
        );
    }

    function expVodLockLiveReturn() {
        if (!expVodAdblockOn() || dvrStreamEnded()) {
            return false;
        }
        var ch = dvrChannelInUse || getTestChannel();
        if (!ch) {
            return false;
        }
        var info = dvrVodInfoFor(ch);
        return Boolean(info && dvrVodDepthSeconds(info) >= EXP_VOD_MIN_DEPTH_SECONDS);
    }

    function expVodTargetEdgeOffset() {
        var ch = dvrChannelInUse || getTestChannel();
        var minOff = ch ? (dvrMinOffsetFor(ch) + 4) : EXP_VOD_TARGET_OFFSET_SECONDS;
        return Math.max(EXP_VOD_TARGET_OFFSET_SECONDS, minOff);
    }

    function expVodCurrentEdgeOffset() {
        if (expVodMeasuredEdgeLagSec > 0) {
            return expVodMeasuredEdgeLagSec;
        }
        return expVodTargetEdgeOffset();
    }

    function expVodRelativeOffset(rawOffset) {
        var raw = typeof rawOffset === 'number' ? rawOffset : dvrCurrentOffset();
        if (!expVodLockLiveReturn()) {
            return raw;
        }
        if (!expVodIsRewoundFromVodEdge()) {
            return 0;
        }
        return Math.max(0, raw - expVodCurrentEdgeOffset());
    }

    function expVodNoteTargetOffset(offset) {
        if (!expVodAdblockOn()) {
            expVodUserRewound = false;
            return;
        }
        if (expVodInitialSnapPending) {
            return;
        }
        expVodUserRewound = offset > (expVodCurrentEdgeOffset() + 4);
    }

    function expVodIsRewoundFromVodEdge() {
        if (!expVodIsPlayingVod()) {
            return false;
        }
        if (dvrVideo && dvrVideo.paused) {
            return true;
        }
        var aimedBusy = Boolean(
            dvrSwitching ||
            (typeof dvrAimedOffset === 'number' && (Date.now() - (dvrAimedAt || 0)) < 1500)
        );
        if (expVodLastVodEndSec > 0 && dvrVideo) {
            var idealT = Math.max(0.5, expVodLastVodEndSec - expVodLastCushionSec);
            var distFromIdeal = idealT - (dvrVideo.currentTime || 0);
            if (!aimedBusy && distFromIdeal <= 3.5) {
                expVodUserRewound = false;
                return false;
            }
            return Boolean(expVodUserRewound || distFromIdeal > 8);
        }
        return Boolean(expVodUserRewound || dvrCurrentOffset() > (expVodCurrentEdgeOffset() + 8));
    }

    function expVodSnapToVodEdge(showHint) {
        if (!expVodAdblockOn()) {
            return;
        }
        var ch = dvrChannelInUse || getTestChannel();
        if (!ch) {
            return;
        }
        expVodUserRewound = false;
        dvrAimedOffset = null;
        dvrAimedAt = 0;
        if (dvrPlaybackRate > 1) {
            dvrSetPlaybackRate(1);
        }
        if (
            dvrOverlay &&
            !dvrIsLive() &&
            dvrSourceKind === 'vod' &&
            dvrHls &&
            dvrVideo &&
            expVodLastVodEndSec > 0
        ) {
            var prevMediaSecBeforeSnap = Number(dvrVideo.currentTime) || 0;
            var idealT = Math.max(0.5, expVodLastVodEndSec - expVodLastCushionSec);
            try {
                dvrVideo.currentTime = idealT;
            } catch (eSeek) {}
            if (typeof dvrOnSnapToVodEdgeChat === 'function') {
                dvrOnSnapToVodEdgeChat(prevMediaSecBeforeSnap, idealT);
            }
            if (dvrVideo.paused) {
                try {
                    var pPlay = dvrVideo.play();
                    if (pPlay && pPlay.catch) pPlay.catch(function () {});
                } catch (ePlay) {}
            }
            dvrRefreshControls();
        } else {
            expVodInitialSnapPending = true;
            dvrGoToOffset(expVodCurrentEdgeOffset());
        }
        if (showHint) {
            dvrShowHint(
                '<span>' +
                tt('Calé au bord de la VOD sans pub (~30 s)', 'Snapped to ad-free VOD edge (~30s)') +
                '</span>'
            );
        }
    }

    function expVodOnVodFragBuffered(fragData) {
        var frag = fragData && fragData.frag;
        if (frag && frag.programDateTime > 0 && Number.isFinite(frag.start)) {
            expVodPdtZeroMs = frag.programDateTime - (frag.start * 1000);
        }
    }

    function expVodOnVodLevelLoaded(lvData) {
        var details = lvData && lvData.details;
        if (!details) {
            return;
        }
        expVodPlaylistHasEndlist = details.live === false;
        var frags = details.fragments;
        if (!Array.isArray(frags) || !frags.length) {
            return;
        }
        for (var i = frags.length - 1; i >= 0; i--) {
            if (frags[i] && frags[i].programDateTime > 0 && Number.isFinite(frags[i].start)) {
                expVodPdtZeroMs = frags[i].programDateTime - (frags[i].start * 1000);
                break;
            }
        }
        var lastFrag = frags[frags.length - 1];
        var lastEnd = (Number(lastFrag.start) || 0) + (Number(lastFrag.duration) || 0);
        var targetDur = Number(details.targetduration) || Number(lastFrag.duration) || 10;
        var cushion = Math.max(20, Math.min(32, targetDur * 2.4));
        var prevVodEnd = expVodLastVodEndSec;
        var nowLoad = Date.now();
        if (lastEnd > 0 && details.live !== false) {
            if (prevVodEnd > 0 && lastEnd > prevVodEnd) {
                var rawGap = expVodPrevLevelPollAt > 0 ? Math.max(0, nowLoad - expVodPrevLevelPollAt) : (targetDur * 500);
                var pubWindowMs = Math.max(1000, Math.min(rawGap, targetDur * 1000));
                var sampleZero = nowLoad - (lastEnd * 1000) - (0.5 * pubWindowMs + EXP_VOD_PACKAGER_DELAY_MS);
                if (expVodAnchorSamples === 0 || !(expVodLocalZeroMs > 0) || Math.abs(sampleZero - expVodLocalZeroMs) > 8000) {
                    expVodLocalZeroMs = sampleZero;
                } else {
                    expVodLocalZeroMs = expVodLocalZeroMs * 0.75 + sampleZero * 0.25;
                }
                expVodAnchorSamples++;
            } else if (!(expVodLocalZeroMs > 0)) {
                expVodLocalZeroMs = nowLoad - (lastEnd * 1000) - (0.5 * targetDur * 1000 + EXP_VOD_PACKAGER_DELAY_MS);
            }
            expVodPrevLevelPollAt = nowLoad;
        }
        if (lastEnd > 0) {
            expVodLastVodEndSec = lastEnd;
            expVodLastCushionSec = cushion;
        }
        var idealTime = Math.max(0.5, lastEnd - cushion);
        if (
            lastEnd > 0 &&
            dvrSourceStartWall > 0 &&
            !(dvrVideo && dvrVideo.paused) &&
            (lastEnd > prevVodEnd || !(expVodMeasuredEdgeLagSec > 0))
        ) {
            var rawLag = (Date.now() - (dvrSourceStartWall + idealTime * 1000)) / 1000;
            if (isFinite(rawLag) && rawLag >= 6 && rawLag <= 120) {
                expVodMeasuredEdgeLagSec = expVodMeasuredEdgeLagSec > 0
                    ? (expVodMeasuredEdgeLagSec * 0.8 + rawLag * 0.2)
                    : rawLag;
            }
        }
        if (expVodInitialSnapPending && expVodIsPlayingVod() && !dvrStreamEnded() && lastEnd > 0) {
            expVodInitialSnapPending = false;
            if (dvrVideo && Math.abs((dvrVideo.currentTime || 0) - idealTime) > 3.5) {
                try {
                    dvrVideo.currentTime = idealTime;
                } catch (eSnap) {}
            }
            dvrRefreshControls();
        }
        expVodCheckCurtainReady();
    }

    function expVodHandleVodEnded() {
        if (!expVodLockLiveReturn()) {
            return false;
        }
        var ch = dvrChannelInUse || getTestChannel();
        if (!ch || expVodPlaylistHasEndlist || dvrStreamEnded()) {
            if (ch && expVodPlaylistHasEndlist && !dvrStreamEnded()) {
                var vodEntry = dvrVodCache[ch];
                streamEndMark(ch, 'fin de la VOD du stream atteinte', vodEntry && vodEntry.streamId);
            }
            return false;
        }
        // Pas de #EXT-X-ENDLIST : vérifie si le live est toujours actif.
        // Tant qu'il est en direct, on ne saute JAMAIS sur le flux live avec pubs.
        if (!expVodEndedVerifyInFlight) {
            expVodEndedVerifyInFlight = true;
            dvrGql(
                'query($login:String!){user(login:$login){stream{id}}}',
                { login: ch },
                function (json) {
                    expVodEndedVerifyInFlight = false;
                    if (getTestChannel() !== ch) return;
                    var liveStream = json && json.data && json.data.user && json.data.user.stream;
                    if (!liveStream || !liveStream.id) {
                        var vod = dvrVodCache[ch];
                        streamEndMark(ch, 'Twitch n\'a plus de stream en cours', vod && vod.streamId);
                        if (dvrOverlay && !dvrIsLive()) {
                            dvrEnterLiveMode();
                        }
                        return;
                    }
                    if (expVodAdblockOn()) {
                        dvrDestroyPlayback();
                        expVodInitialSnapPending = true;
                        dvrLoadSource('vod', expVodTargetEdgeOffset());
                    }
                },
                function () {
                    expVodEndedVerifyInFlight = false;
                    if (expVodAdblockOn() && getTestChannel() === ch) {
                        dvrDestroyPlayback();
                        expVodInitialSnapPending = true;
                        dvrLoadSource('vod', expVodTargetEdgeOffset());
                    }
                }
            );
        }
        return true;
    }

    var expVodCommercialBreak = null;
    var expVodLastCommercialSig = '';
    var expVodLastCommercialAt = 0;

    function expVodCurrentQualityLabel() {
        if (typeof dvrHls !== 'undefined' && dvrHls && Array.isArray(dvrHls.levels) && dvrHls.currentLevel >= 0) {
            var lv = dvrHls.levels[dvrHls.currentLevel];
            if (lv && lv.height > 0) {
                var fps = lv.attrs && lv.attrs['FRAME-RATE'] ? Math.round(parseFloat(lv.attrs['FRAME-RATE'])) : 0;
                return lv.height + 'p' + (fps >= 50 ? '60' : '');
            }
        }
        if (typeof dvrVideo !== 'undefined' && dvrVideo && dvrVideo.videoHeight > 0) {
            return dvrVideo.videoHeight + 'p';
        }
        if (typeof dvrChannelInUse !== 'undefined' && dvrChannelInUse && typeof dvrVodAccessFor === 'function') {
            var found = dvrVodAccessFor(dvrChannelInUse);
            var u = found && found.access && found.access.url;
            if (u) {
                var m = u.match(/\/(\d{3,4}p(?:30|60)?)\/index-dvr\.m3u8/i);
                if (m && m[1]) return m[1];
                if (/\/chunked\/index-dvr\.m3u8/i.test(u)) return 'Source';
            }
        }
        return '';
    }

    function expVodKnownChannelIdsFor(channel) {
        var ids = [];
        if (!channel) return ids;
        var vod = typeof dvrVodCache !== 'undefined' && dvrVodCache[channel];
        if (vod && vod.channelId) {
            ids.push(String(vod.channelId));
        }
        if (typeof dvrLastKnownRoomIdByChannel !== 'undefined' && dvrLastKnownRoomIdByChannel && dvrLastKnownRoomIdByChannel[channel]) {
            var rid = String(dvrLastKnownRoomIdByChannel[channel]);
            if (ids.indexOf(rid) === -1) ids.push(rid);
        }
        if (typeof expVodSpadeBaseProps !== 'undefined' && expVodSpadeBaseProps && expVodSpadeBaseProps.channel_id) {
            var spCh = expVodSpadeBaseProps.channel ? String(expVodSpadeBaseProps.channel).toLowerCase() : '';
            if (!spCh || spCh === channel) {
                var spId = String(expVodSpadeBaseProps.channel_id);
                if (ids.indexOf(spId) === -1) ids.push(spId);
            }
        }
        return ids;
    }

    function expVodFindCommercialAdEntry(channel, stamp) {
        var list = pageStats && pageStats.adBlocks;
        if (!Array.isArray(list) || !channel || !stamp) return null;
        for (var i = list.length - 1; i >= 0; i--) {
            if (list[i] && list[i].t === stamp && list[i].channel === channel) {
                return list[i];
            }
        }
        return null;
    }

    function expVodOnPubsubCommercial(lengthSec, serverTimeSec, topicChannelId) {
        if (pageConfig.statsEnabled === false) return false;
        if (!expVodAdblockOn()) return false;
        if (!expVodIsPlayingVod() && !expVodIsStartupGateActive()) return false;
        if (typeof dvrStreamEnded === 'function' && dvrStreamEnded()) return false;

        var channel = (dvrChannelInUse || expVodStartupGateChannel || getTestChannel() || '').toLowerCase();
        if (!channel) return false;

        if (topicChannelId) {
            var knownIds = expVodKnownChannelIdsFor(channel);
            if (knownIds.length > 0 && knownIds.indexOf(String(topicChannelId)) === -1) {
                return false;
            }
        }

        var rawSec = Math.round(Number(lengthSec) || 0);
        if (!(rawSec > 0)) return false;
        var sec = Math.max(5, Math.min(600, rawSec));
        var now = Date.now();
        var srvBucket = Math.round((Number(serverTimeSec) || 0) / 2);
        var sig = channel + '|' + srvBucket + '|' + sec;

        if (sig === expVodLastCommercialSig && (now - expVodLastCommercialAt) < 45000) {
            return false;
        }
        if (
            expVodCommercialBreak &&
            expVodCommercialBreak.channel === channel &&
            expVodCommercialBreak.remainingMs > 0 &&
            (now - expVodCommercialBreak.startedAt) < Math.max(15000, expVodCommercialBreak.targetMs - 5000)
        ) {
            return false;
        }

        expVodLastCommercialSig = sig;
        expVodLastCommercialAt = now;

        if (spStreamStats.channel !== channel) {
            spResetStreamStats(channel);
        }

        spStreamStats.count = (spStreamStats.count || 0) + 1;
        pageStats.totals.adsBlockedGlobal = (pageStats.totals.adsBlockedGlobal || 0) + 1;
        var streamer = getStreamerStats(channel);
        streamer.adsBlocked = (streamer.adsBlocked || 0) + 1;
        streamer.adPubs = streamer.adPubs || 0;

        if (!Array.isArray(pageStats.adBlocks)) {
            pageStats.adBlocks = [];
        }
        var created = {
            t: now,
            channel: channel,
            ms: 0,
            pubs: 0,
            midroll: true,
            backup: 'vod',
            quality: expVodCurrentQualityLabel()
        };
        pageStats.adBlocks.push(created);
        if (pageStats.adBlocks.length > AD_BLOCKS_MAX) {
            pageStats.adBlocks.shift();
        }

        var totalPubs = Math.max(1, Math.round(sec / 30));
        spAddPubs(channel, created, 1);

        expVodCommercialBreak = {
            t: now,
            channel: channel,
            startedAt: now,
            targetMs: sec * 1000,
            creditedMs: 0,
            remainingMs: sec * 1000,
            totalPubs: totalPubs,
            creditedPubs: 1
        };

        logEvent(
            'success',
            '🛡️ Coupure pub évitée via VOD sans pub sur ' + channel +
            ' (' + sec + ' s · ' + formatPubs(totalPubs) + ')'
        );

        spSaveStreamStats();
        scheduleStatsSave();
        renderAdblockStats();
        if (
            typeof dashboardVisible !== 'undefined' &&
            dashboardVisible &&
            typeof activeDashboardTab !== 'undefined' &&
            activeDashboardTab === 'stats' &&
            typeof updateQuickStatsPane === 'function'
        ) {
            updateQuickStatsPane();
        }
        if (statsDashboardVisible) {
            renderStatsDashboard(true);
        }
        return true;
    }

    function expVodAdvanceCommercialBreak(channel, watchedMs) {
        if (!expVodCommercialBreak) return;
        if (!channel || expVodCommercialBreak.channel !== channel) {
            expVodCommercialBreak = null;
            return;
        }
        if (!(watchedMs > 0) || !(expVodCommercialBreak.remainingMs > 0)) {
            if (expVodCommercialBreak.remainingMs <= 0) {
                expVodCommercialBreak = null;
            }
            return;
        }

        var sliceMs = Math.min(watchedMs, expVodCommercialBreak.remainingMs);
        expVodCommercialBreak.creditedMs += sliceMs;
        expVodCommercialBreak.remainingMs -= sliceMs;

        if (spStreamStats.channel !== channel) {
            spResetStreamStats(channel);
        }
        spStreamStats.ms = (spStreamStats.ms || 0) + sliceMs;
        pageStats.totals.adsBlockedMsGlobal = (pageStats.totals.adsBlockedMsGlobal || 0) + sliceMs;
        var streamer = getStreamerStats(channel);
        streamer.adsBlockedMs = (streamer.adsBlockedMs || 0) + sliceMs;
        streamer.adShareAdMs = (streamer.adShareAdMs || 0) + sliceMs;

        var entry = expVodFindCommercialAdEntry(channel, expVodCommercialBreak.t);
        if (entry) {
            entry.ms = expVodCommercialBreak.creditedMs;
            if (!entry.quality) {
                var q = expVodCurrentQualityLabel();
                if (q) entry.quality = q;
            }
        }

        var duePubs = expVodCommercialBreak.remainingMs <= 0
            ? expVodCommercialBreak.totalPubs
            : Math.min(
                expVodCommercialBreak.totalPubs,
                1 + Math.floor(expVodCommercialBreak.creditedMs / 30000)
            );
        var addPubs = duePubs - expVodCommercialBreak.creditedPubs;
        if (addPubs > 0) {
            spAddPubs(channel, entry, addPubs);
            expVodCommercialBreak.creditedPubs += addPubs;
        }

        if (expVodCommercialBreak.remainingMs <= 0) {
            expVodCommercialBreak = null;
        }

        spSaveStreamStats();
        renderAdblockStats();
    }

    function expVodShouldHoldBackgroundLive() {
        return expVodIsPlayingVod();
    }

    function expVodPauseBackgroundLive() {
        if (!expVodShouldHoldBackgroundLive()) {
            return;
        }
        if (typeof spAd !== 'undefined' && spAd && spAd.active) {
            if (typeof spCountAd === 'function') {
                spCountAd({ active: false, channel: spAd.channel || getTestChannel() });
            }
            spAd.active = false;
            spAd.stripping = false;
            spAd.searching = false;
            if (typeof spHideBadge === 'function') {
                spHideBadge();
            }
            if (typeof renderAdblockStats === 'function') {
                renderAdblockStats();
            }
        }
        var liveVid = (dvrLiveVideo && dvrLiveVideo.isConnected) ? dvrLiveVideo : findPlaybackVideo();
        if (!liveVid || isOwnPlayerVideo(liveVid)) {
            return;
        }
        if (typeof dvrSyncVolumeFromPlayer === 'function') {
            dvrSyncVolumeFromPlayer(liveVid);
        }
        liveVid.__tp9ExpVodPaused = true;
        expVodWasBgPaused = true;
        try {
            var parts = spPlayerParts(false);
            var player = parts && parts.player;
            if (player && typeof player.pause === 'function') {
                var alreadyPaused = typeof player.isPaused === 'function' ? player.isPaused() : false;
                if (!alreadyPaused) {
                    player.pause();
                }
            }
        } catch (ePlayerPause) {}
        if (!liveVid.paused) {
            try {
                liveVid.pause();
            } catch (eVidPause) {}
        }
    }

    function expVodResumeBackgroundLive() {
        var clearedAny = false;
        if (typeof dvrLiveVideo !== 'undefined' && dvrLiveVideo && dvrLiveVideo.__tp9ExpVodPaused) {
            dvrLiveVideo.__tp9ExpVodPaused = false;
            clearedAny = true;
        }
        try {
            if (typeof document !== 'undefined' && document.querySelectorAll) {
                var vids = document.querySelectorAll('.video-player video, .persistent-player video, [data-a-target="video-player"] video');
                for (var i = 0; i < vids.length; i++) {
                    if (vids[i].__tp9ExpVodPaused) {
                        vids[i].__tp9ExpVodPaused = false;
                        clearedAny = true;
                    }
                }
            }
        } catch (eQuery) {}
        if (!expVodWasBgPaused && !clearedAny) {
            return;
        }
        expVodWasBgPaused = false;
        if (isUserExplicitlyPausedLive() || dvrStreamEnded() || expVodIsPlayingVod()) {
            return;
        }
        try {
            var parts = spPlayerParts(false);
            if (parts && parts.player && typeof parts.player.play === 'function') {
                parts.player.play();
            }
        } catch (ePlayP) {}
        var liveVid = (dvrLiveVideo && dvrLiveVideo.isConnected) ? dvrLiveVideo : findPlaybackVideo();
        if (liveVid && !isOwnPlayerVideo(liveVid) && liveVid.paused) {
            try {
                var p = liveVid.play();
                if (p && p.catch) p.catch(function () {});
            } catch (ePlayV) {}
        }
    }

    // ---- Changement de qualité sur accès direct CloudFront & Pré-résolution légère au survol ----
    function expVodTrimKeyMap(mapObj, maxKeys) {
        var keys = Object.keys(mapObj);
        if (keys.length <= maxKeys) return;
        var extra = keys.length - maxKeys;
        for (var i = 0; i < extra; i++) {
            delete mapObj[keys[i]];
        }
    }

    function expVodSwitchDirectRendition(requestedLabel) {
        if (!expVodAdblockOn() || !dvrOverlay || dvrIsLive() || dvrSourceKind !== 'vod' || !dvrHls) {
            return false;
        }
        if (dvrHls.levels && dvrHls.levels.length > 1) {
            return false;
        }
        var ch = dvrChannelInUse;
        var found = (ch && typeof dvrVodAccessFor === 'function') ? dvrVodAccessFor(ch) : null;
        var access = found && found.access;
        if (!access || access.state !== 'bypass' || !access.base) {
            return false;
        }
        var clean = String(requestedLabel || 'Auto').replace(/\(Source\)/i, '').trim().toLowerCase();
        var candidates = [];
        if (!clean || clean === 'auto' || clean === 'source' || clean === 'chunked') {
            candidates = ['chunked'];
        } else {
            var m = clean.match(/^(\d{3,4}p(?:30|60)?)/);
            var tag = m ? m[1] : '';
            if (tag === '1080p') candidates = ['1080p60', '1080p30', 'chunked'];
            else if (tag === '720p') candidates = ['720p60', '720p30'];
            else if (tag === '480p') candidates = ['480p30'];
            else if (tag === '360p') candidates = ['360p30'];
            else if (tag === '160p') candidates = ['160p30'];
            else if (tag) candidates = [tag];
            if (candidates.indexOf('chunked') < 0) {
                candidates.push('chunked');
            }
        }
        var currentUrl = access.url;
        var targetOffset = dvrCurrentOffset() || expVodCurrentEdgeOffset();
        var rendList = typeof DVR_VOD_RENDITIONS !== 'undefined' && Array.isArray(DVR_VOD_RENDITIONS)
            ? DVR_VOD_RENDITIONS
            : ['chunked', '1080p60', '1080p30', '720p60', '720p30', '480p30'];

        (function tryRend(idx) {
            if (idx >= candidates.length) return;
            var rend = candidates[idx];
            var nextUrl = access.base + '/' + rend + '/index-dvr.m3u8';
            if (nextUrl === currentUrl) return;
            dvrFetchWithTimeout(nextUrl, { method: 'GET' }, 6000)
                .then(function (resp) {
                    if (!resp || !resp.ok) {
                        tryRend(idx + 1);
                        return;
                    }
                    if (!expVodAdblockOn() || !dvrOverlay || dvrChannelInUse !== ch || dvrIsLive()) {
                        return;
                    }
                    var rIdx = rendList.indexOf(rend);
                    access.url = nextUrl;
                    access.index = rIdx >= 0 ? rIdx : 0;
                    var resumeOffset = dvrCurrentOffset() || targetOffset;
                    dvrDestroyPlayback();
                    dvrLoadSource('vod', resumeOffset);
                })
                .catch(function () {
                    tryRend(idx + 1);
                });
        })(0);
        return true;
    }

    function expVodExtractChannelFromAnchor(anchor) {
        if (!anchor || typeof anchor.getAttribute !== 'function') {
            return null;
        }
        var rawHref = anchor.getAttribute('href');
        if (!rawHref) return null;
        try {
            var baseOrigin = (typeof window !== 'undefined' && window.location && window.location.origin) || 'https://www.twitch.tv';
            var parsed = new URL(rawHref, baseOrigin);
            if (parsed.origin !== baseOrigin) return null;
            var m = (parsed.pathname || '').match(/^\/([a-z0-9_]{2,30})\/?$/i);
            if (!m || !m[1]) return null;
            var ch = m[1].toLowerCase();
            var nonCh = typeof NON_CHANNEL_PATHS !== 'undefined' && Array.isArray(NON_CHANNEL_PATHS)
                ? NON_CHANNEL_PATHS
                : [];
            if (nonCh.indexOf(ch) !== -1) return null;
            return ch;
        } catch (eHref) {
            return null;
        }
    }

    function expVodInstallHoverPrefetch() {
        if (expVodHoverListenersBound || typeof document === 'undefined' || typeof document.addEventListener !== 'function') {
            return;
        }
        expVodHoverListenersBound = true;

        document.addEventListener('pointerover', function (e) {
            if (!expVodAdblockOn()) {
                if (expVodHoverTimer) {
                    clearTimeout(expVodHoverTimer);
                    expVodHoverTimer = null;
                    expVodHoveredChannel = null;
                }
                return;
            }
            var t = e && e.target && e.target.nodeType === 1 ? e.target : (e && e.target && e.target.parentElement);
            var anchor = t && t.closest ? t.closest('a[href]') : null;
            var ch = expVodExtractChannelFromAnchor(anchor);
            if (!ch || ch === getTestChannel() || ch === expVodGetLivePageChannel()) {
                if (expVodHoverTimer) {
                    clearTimeout(expVodHoverTimer);
                    expVodHoverTimer = null;
                }
                expVodHoveredChannel = null;
                return;
            }
            if (expVodHoveredChannel === ch) {
                return;
            }
            expVodHoveredChannel = ch;
            if (expVodHoverTimer) {
                clearTimeout(expVodHoverTimer);
                expVodHoverTimer = null;
            }
            var now = Date.now();
            if (expVodPrefetchCooldowns[ch] && (now - expVodPrefetchCooldowns[ch]) < 30000) {
                return;
            }
            var existing = dvrVodCache[ch];
            if (existing && existing.id && dvrVodAccess[existing.id] && dvrVodAccess[existing.id].url && (now - existing.at) < 30000) {
                return;
            }
            expVodHoverTimer = setTimeout(function () {
                expVodHoverTimer = null;
                if (!expVodAdblockOn() || expVodHoveredChannel !== ch || dvrVodInFlight[ch]) {
                    return;
                }
                expVodTrimKeyMap(expVodPrefetchCooldowns, 60);
                expVodPrefetchCooldowns[ch] = Date.now();
                fetchDvrVodInfo(ch);
            }, 150);
        }, { capture: true, passive: true });

        document.addEventListener('pointerdown', function (e) {
            if (!expVodAdblockOn() || !e) return;
            if (typeof e.button === 'number' && e.button !== 0) return;
            if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
            var t = e.target && e.target.nodeType === 1 ? e.target : (e.target && e.target.parentElement);
            var anchor = t && t.closest ? t.closest('a[href]') : null;
            var ch = expVodExtractChannelFromAnchor(anchor);
            if (!ch || ch === expVodGetLivePageChannel()) return;
            if (expVodHoverTimer) {
                clearTimeout(expVodHoverTimer);
                expVodHoverTimer = null;
            }
            var existing = dvrVodCache[ch];
            if ((!existing || existing.failed) && !dvrVodInFlight[ch]) {
                expVodTrimKeyMap(expVodPrefetchCooldowns, 60);
                expVodPrefetchCooldowns[ch] = Date.now();
                fetchDvrVodInfo(ch);
            }
        }, { capture: true, passive: true });
    }

    // ---- Spade « minute-watched » (Points de chaîne, Coffres, Drops, Streaks) ----
    function expVodExtractSpadeDataParam(body) {
        if (!body) return '';
        var str = '';
        if (typeof body === 'string') {
            str = body;
        } else if (typeof URLSearchParams !== 'undefined' && body instanceof URLSearchParams) {
            return body.get('data') || '';
        } else if (typeof FormData !== 'undefined' && body instanceof FormData) {
            var fdVal = body.get('data');
            return typeof fdVal === 'string' ? fdVal : '';
        } else {
            return '';
        }
        var trimmed = str.trim();
        if (trimmed.indexOf('data=') === 0) {
            var raw = trimmed.slice(5);
            var amp = raw.indexOf('&');
            if (amp !== -1) raw = raw.slice(0, amp);
            try {
                return decodeURIComponent(raw.replace(/\+/g, '%2B'));
            } catch (eDec) {
                return raw;
            }
        }
        if (trimmed.indexOf('W3s') === 0 || trimmed.indexOf('eyJ') === 0) {
            return trimmed;
        }
        return '';
    }

    function expVodDecodeBase64Utf8(b64) {
        if (!b64 || typeof b64 !== 'string') return '';
        var norm = b64.replace(/-/g, '+').replace(/_/g, '/');
        while (norm.length % 4) norm += '=';
        var bin = atob(norm);
        try {
            var esc = '';
            for (var i = 0; i < bin.length; i++) {
                var hex = bin.charCodeAt(i).toString(16);
                esc += '%' + (hex.length < 2 ? '0' + hex : hex);
            }
            return decodeURIComponent(esc);
        } catch (eUtf) {
            return bin;
        }
    }

    function expVodEncodeBase64Utf8(str) {
        return btoa(unescape(encodeURIComponent(str)));
    }

    var EXP_VOD_SPADE_SESSION_KEYS = [
        'app_session_id',
        'tab_session_id',
        'device_id',
        'distinct_id',
        'user_id',
        'login',
        'logged_in',
        'client_build_id',
        'benchmark_server_id',
        'preferred_language',
        'bornuser',
        'medium'
    ];

    function expVodInspectSpadeRequest(url, body) {
        if (!url || typeof url !== 'string') return;
        if (!/spade\.twitch\.tv|\/track(?:\?|$|\/)/i.test(url)) return;
        var b64 = expVodExtractSpadeDataParam(body);
        if (!b64) return;
        try {
            if (/^https?:\/\//i.test(url)) {
                expVodSpadeUrl = url;
            }
            var decoded = expVodDecodeBase64Utf8(b64);
            if (!decoded || decoded.charAt(0) !== '[') return;
            var arr = JSON.parse(decoded);
            if (!Array.isArray(arr)) return;
            for (var i = 0; i < arr.length; i++) {
                var item = arr[i];
                var p = item && item.properties;
                if (!p || typeof p !== 'object') continue;
                for (var k = 0; k < EXP_VOD_SPADE_SESSION_KEYS.length; k++) {
                    var key = EXP_VOD_SPADE_SESSION_KEYS[k];
                    if (p[key] !== undefined && p[key] !== null && p[key] !== '') {
                        expVodSpadeBaseProps[key] = p[key];
                    }
                }
                if (item.event === 'minute-watched') {
                    expVodLastNativeMinuteWatchedAt = Date.now();
                    expVodCapturedMinuteProps = Object.assign({}, p);
                }
            }
        } catch (eSpade) {}
    }

    function expVodReadLocalTwitchIdentity() {
        var out = { userId: null, login: null, deviceId: null };
        try {
            var twRaw = localStorage.getItem('twilight-user');
            if (twRaw) {
                var tw = JSON.parse(twRaw);
                if (tw && tw.id) out.userId = Number(tw.id) || tw.id;
                if (tw && tw.login) out.login = String(tw.login).toLowerCase();
            }
        } catch (eTw) {}
        try {
            out.deviceId = spHeaders['X-Device-Id'] || localStorage.getItem('unique_id') || null;
            if (!out.deviceId && typeof document !== 'undefined' && document.cookie) {
                var mUid = document.cookie.match(/(?:^|;\s*)unique_id=([^;]+)/);
                if (mUid && mUid[1]) out.deviceId = decodeURIComponent(mUid[1]);
            }
            if (!out.login && typeof document !== 'undefined' && document.cookie) {
                var mLog = document.cookie.match(/(?:^|;\s*)login=([^;]+)/);
                if (mLog && mLog[1]) out.login = decodeURIComponent(mLog[1]).toLowerCase();
            }
        } catch (eCk) {}
        return out;
    }

    function expVodSendMinuteWatchedIfDue(now) {
        if (!expVodIsPlayingVod() || !dvrVideo || dvrVideo.paused || dvrVideo.ended || dvrVideo.readyState < 2) {
            return;
        }
        if ((now - expVodLastNativeMinuteWatchedAt) < 52000 || (now - expVodLastSentMinuteWatchedAt) < 59000) {
            return;
        }
        var ch = getTestChannel();
        var vodEntry = ch && dvrVodCache[ch];
        var broadcastId = vodEntry && vodEntry.streamId ? String(vodEntry.streamId) : null;
        var channelId = vodEntry && vodEntry.channelId ? String(vodEntry.channelId) : null;
        if (!ch || !broadcastId || !channelId) {
            return;
        }
        var ident = expVodReadLocalTwitchIdentity();
        var tmpl = expVodCapturedMinuteProps || {};
        var props = Object.assign({}, expVodSpadeBaseProps, tmpl);
        props.channel = ch;
        props.channel_id = typeof tmpl.channel_id === 'number' ? (Number(channelId) || channelId) : channelId;
        props.broadcast_id = typeof tmpl.broadcast_id === 'number' ? (Number(broadcastId) || broadcastId) : broadcastId;
        if (!props.device_id && ident.deviceId) {
            props.device_id = ident.deviceId;
            if (!props.distinct_id) props.distinct_id = ident.deviceId;
        }
        if (!props.user_id && ident.userId) {
            props.user_id = ident.userId;
            props.logged_in = true;
        }
        if (!props.login && (ident.login || bttvDetectedUserLogin)) {
            props.login = ident.login || bttvDetectedUserLogin;
        }
        props.live = true;
        props.hidden = false;
        props.player = props.player || 'site';
        props.played_from = props.played_from || 'channel_page';
        props.medium = props.medium || 'twitch_tv';
        props.quality = props.quality || 'chunked';
        props.url = window.location.href;
        props.client_time = Math.round(now) / 1000;
        if (dvrVideo.videoWidth > 0 && dvrVideo.videoHeight > 0) {
            props.vid_width = dvrVideo.videoWidth;
            props.vid_height = dvrVideo.videoHeight;
        }
        expVodLastSentMinuteWatchedAt = now;
        try {
            var payloadJson = JSON.stringify([{ event: 'minute-watched', properties: props }]);
            var b64 = expVodEncodeBase64Utf8(payloadJson);
            spNativeFetch.call(window, expVodSpadeUrl || 'https://spade.twitch.tv/track', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: 'data=' + encodeURIComponent(b64),
                mode: 'cors',
                credentials: 'omit',
                keepalive: true
            }).catch(function () {});
        } catch (eSendMw) {}
    }

    // ---- Synchronisation du tchat IRC & Relecture de l'historique VOD/DVR ----
    function dvrIsActiveReplay() {
        return Boolean(
            dvrOverlay &&
            !dvrIsLive() &&
            (dvrSourceKind === 'vod' || dvrSourceKind === 'buffer') &&
            dvrVideo &&
            !dvrVideo.ended
        );
    }

    function dvrUseNativeVodChatPanel() {
        return Boolean(
            dvrIsActiveReplay() &&
            (!expVodAdblockOn() || expVodIsRewoundFromVodEdge())
        );
    }

    function expVodShouldDelayChat() {
        if (dvrUseNativeVodChatPanel()) {
            // En retour arrière DVR, le panneau Tchat VOD natif recouvre proprement
            // le tchat live : on laisse le tchat live tourner dessous sans le perturber
            // afin que le retour sur DIRECT soit instantané et 100 % intact.
            return false;
        }
        if (expVodIsPlayingVod() && !dvrStreamEnded()) {
            return true;
        }
        return false;
    }

    function expVodGetSelfLogin() {
        var now = Date.now();
        if (expVodCachedSelfLogin && (now - expVodCachedSelfLoginAt) < 10000) {
            return expVodCachedSelfLogin;
        }
        expVodCachedSelfLoginAt = now;
        if (bttvDetectedUserLogin) {
            expVodCachedSelfLogin = bttvDetectedUserLogin;
            return expVodCachedSelfLogin;
        }
        if (expVodSpadeBaseProps.login) {
            expVodCachedSelfLogin = String(expVodSpadeBaseProps.login).toLowerCase();
            return expVodCachedSelfLogin;
        }
        var ident = expVodReadLocalTwitchIdentity();
        expVodCachedSelfLogin = ident.login || '';
        return expVodCachedSelfLogin;
    }

    function expVodUpdateServerClockFromTs(ts, now) {
        if (!(ts > 0)) return false;
        var measuredSkew = ts - now;
        var offsetChanged = false;
        if (!expVodHasServerClockOffset || measuredSkew > expVodServerClockOffsetMs + 1500) {
            expVodServerClockOffsetMs = measuredSkew;
            expVodHasServerClockOffset = true;
            expVodClockLowStreak = 0;
            offsetChanged = true;
        } else if (measuredSkew >= expVodServerClockOffsetMs - 3000) {
            expVodServerClockOffsetMs = expVodServerClockOffsetMs * 0.9 + measuredSkew * 0.1;
            expVodClockLowStreak = 0;
            offsetChanged = true;
        } else {
            expVodClockLowStreak++;
            if (expVodClockLowStreak >= 5) {
                expVodServerClockOffsetMs = measuredSkew;
                expVodClockLowStreak = 0;
                offsetChanged = true;
            }
        }
        return offsetChanged;
    }

    function dvrVodZeroUtcMs(now) {
        var refNow = now > 0 ? now : Date.now();
        var serverNow = expVodHasServerClockOffset ? (refNow + expVodServerClockOffsetMs) : refNow;
        var candidates = [];
        if (expVodPdtZeroMs > 0) {
            candidates.push(expVodPdtZeroMs);
        }
        if (expVodLocalZeroMs > 0) {
            candidates.push(expVodLocalZeroMs + (expVodHasServerClockOffset ? expVodServerClockOffsetMs : 0));
        }
        if (dvrSourceKind === 'vod' && dvrSourceStartWall > 0) {
            candidates.push(dvrSourceStartWall);
        }
        var ch = dvrChannelInUse || getTestChannel();
        if (ch && dvrVodCache[ch] && dvrVodCache[ch].startWall > 0) {
            candidates.push(dvrVodCache[ch].startWall);
        }
        for (var i = 0; i < candidates.length; i++) {
            var z = candidates[i];
            if (z > 0 && (serverNow - z) >= 1000 && (serverNow - z) <= 72 * 3600 * 1000) {
                return z;
            }
        }
        return 0;
    }

    function expVodCurrentPlayheadWallMs(now) {
        if (!dvrVideo) return 0;
        var curSec = Number(dvrVideo.currentTime) || 0;
        var serverNow = expVodHasServerClockOffset ? (now + expVodServerClockOffsetMs) : now;
        var candidates = [];
        if (dvrSourceKind === 'vod') {
            if (expVodPdtZeroMs > 0) {
                candidates.push(expVodPdtZeroMs + curSec * 1000);
            }
            if (expVodLocalZeroMs > 0) {
                candidates.push(
                    (expVodLocalZeroMs + curSec * 1000) +
                    (expVodHasServerClockOffset ? expVodServerClockOffsetMs : 0)
                );
            }
            if (dvrSourceStartWall > 0) {
                candidates.push(dvrSourceStartWall + curSec * 1000);
            }
        } else if (dvrSourceKind === 'buffer') {
            if (dvrSourceStartWall > 0) {
                candidates.push(
                    (dvrSourceStartWall + curSec * 1000) +
                    (expVodHasServerClockOffset ? expVodServerClockOffsetMs : 0)
                );
            }
        } else if (dvrSourceStartWall > 0) {
            candidates.push(dvrSourceStartWall + curSec * 1000);
        }
        for (var i = 0; i < candidates.length; i++) {
            var wallMs = candidates[i];
            if (wallMs > 0) {
                var lag = serverNow - wallMs;
                if (lag >= 1500 && lag <= 48 * 3600 * 1000) {
                    return wallMs;
                }
            }
        }
        return 0;
    }

    function expVodEffectiveChatTargetWallMs(now) {
        var vodWallMs = expVodCurrentPlayheadWallMs(now);
        return vodWallMs > 0 ? (vodWallMs + EXP_VOD_LIVE_VIEWER_LATENCY_MS) : 0;
    }

    function expVodEffectiveChatDelayMs(now, targetWallMs) {
        var target = targetWallMs > 0 ? targetWallMs : expVodEffectiveChatTargetWallMs(now);
        if (target > 0) {
            var serverNow = expVodHasServerClockOffset ? (now + expVodServerClockOffsetMs) : now;
            return Math.max(1000, serverNow - target);
        }
        return Math.max(1000, (dvrCurrentOffset() || expVodCurrentEdgeOffset()) * 1000);
    }

    function expVodGetActiveIrcSocket(preferredWs) {
        if (preferredWs && preferredWs.readyState === 1 && typeof preferredWs.dispatchEvent === 'function') {
            return preferredWs;
        }
        for (var i = bttvActiveIrcSockets.length - 1; i >= 0; i--) {
            var s = bttvActiveIrcSockets[i];
            if (s && s.readyState === 1 && typeof s.dispatchEvent === 'function') {
                return s;
            }
        }
        return null;
    }

    function expVodEnsureTrackedIrcSocket(ws) {
        if (!ws || typeof ws.dispatchEvent !== 'function') return;
        if (ws.url && ws.url.indexOf('irc-ws') === -1) return;
        if (bttvActiveIrcSockets.indexOf(ws) === -1) {
            bttvActiveIrcSockets.push(ws);
            if (typeof ws.addEventListener === 'function') {
                try {
                    ws.addEventListener('close', function () {
                        var idx = bttvActiveIrcSockets.indexOf(ws);
                        if (idx !== -1) bttvActiveIrcSockets.splice(idx, 1);
                    });
                } catch (eCl) {}
            }
        }
    }

    function expVodExtractIrcMsgId(line) {
        if (!line || line.charCodeAt(0) !== 64) return '';
        var sp = line.indexOf(' ');
        if (sp <= 1) return '';
        var m = line.slice(1, sp).match(/(?:^|;)id=([^;]+)/);
        return (m && m[1]) ? m[1] : '';
    }

    function expVodObserveIncomingIrcEvent(ws, ev, rawText) {
        if (typeof rawText !== 'string' || !rawText) return;
        if (ev && (ev.__tp9SyntheticReplay || ev.__tp9LiveHistoryRecorded)) return;
        if (ev) {
            try { ev.__tp9LiveHistoryRecorded = true; } catch (eMark) {}
        }
        var sock = ws || (ev && (ev.__tp9Ws || (ev.target && typeof ev.target.dispatchEvent === 'function' ? ev.target : null))) || null;
        if (sock) {
            expVodEnsureTrackedIrcSocket(sock);
        }
        if (rawText.indexOf('PRIVMSG #') === -1 && rawText.indexOf('USERNOTICE #') === -1) {
            return;
        }
        var now = Date.now();
        var activeCh = (getTestChannel() || expVodGetLivePageChannel() || '').toLowerCase();
        if (activeCh && expVodLiveIrcChannel && expVodLiveIrcChannel !== activeCh) {
            expVodLiveIrcHistory = [];
            expVodLiveIrcSeenIds = Object.create(null);
        }
        if (activeCh) {
            expVodLiveIrcChannel = activeCh;
        }
        var lines = rawText.split('\r\n');
        for (var i = 0; i < lines.length; i++) {
            var ln = lines[i];
            if (!ln) continue;
            var cmdMatch = ln.match(/\s(PRIVMSG|USERNOTICE)\s+#([a-z0-9_]+)/i);
            if (!cmdMatch) continue;
            var msgCh = cmdMatch[2].toLowerCase();
            var isHistorical = /(?:^@|;)historical=1(?:;|\s)/.test(ln);
            var ts = 0;
            var tsMatch = ln.match(/(?:^@|;)tmi-sent-ts=(\d+)/);
            if (tsMatch && tsMatch[1]) {
                ts = parseInt(tsMatch[1], 10) || 0;
                if (ts > 0 && !isHistorical) {
                    expVodUpdateServerClockFromTs(ts, now);
                }
            }
            if (activeCh && msgCh !== activeCh) continue;
            if (!expVodLiveIrcChannel) expVodLiveIrcChannel = msgCh;
            var msgId = expVodExtractIrcMsgId(ln);
            if (msgId && expVodLiveIrcSeenIds[msgId]) continue;
            if (msgId) expVodLiveIrcSeenIds[msgId] = 1;
            var effTs = ts > 0 ? ts : (expVodHasServerClockOffset ? (now + expVodServerClockOffsetMs) : now);
            var rec = {
                id: msgId,
                channel: msgCh,
                line: ln,
                tmiSentTs: effTs,
                recordedAt: now
            };
            if (!expVodLiveIrcHistory.length || expVodLiveIrcHistory[expVodLiveIrcHistory.length - 1].tmiSentTs <= effTs) {
                expVodLiveIrcHistory.push(rec);
            } else {
                var ins = expVodLiveIrcHistory.length;
                while (ins > 0 && expVodLiveIrcHistory[ins - 1].tmiSentTs > effTs) {
                    ins--;
                }
                expVodLiveIrcHistory.splice(ins, 0, rec);
            }
            if (
                dvrVodPanelEl &&
                dvrVodPanelEl.isConnected &&
                (!dvrVodChatActive || !dvrVodChatHasNextPage) &&
                (!dvrVodChatChannel || msgCh === dvrVodChatChannel)
            ) {
                var bridgedMsg = dvrParseIrcLineToMsg(ln, effTs, dvrVodZeroUtcMs(now));
                if (bridgedMsg && (!bridgedMsg.id || !dvrVodChatSeenIds[bridgedMsg.id])) {
                    dvrVodPanelIrcQueue.push({
                        id: bridgedMsg.id,
                        channel: msgCh,
                        tmiSentTs: effTs,
                        msgData: bridgedMsg
                    });
                    if (dvrVodPanelIrcQueue.length > EXP_VOD_CHAT_QUEUE_MAX) {
                        dvrVodPanelIrcQueue.splice(0, dvrVodPanelIrcQueue.length - EXP_VOD_CHAT_QUEUE_MAX);
                    }
                }
            }
        }
        var minKeepTs = (expVodHasServerClockOffset ? (now + expVodServerClockOffsetMs) : now) - EXP_VOD_LIVE_IRC_MAX_AGE_MS;
        while (
            expVodLiveIrcHistory.length > EXP_VOD_LIVE_IRC_HISTORY_MAX ||
            (expVodLiveIrcHistory.length > 0 && expVodLiveIrcHistory[0].tmiSentTs < minKeepTs)
        ) {
            var oldRec = expVodLiveIrcHistory.shift();
            if (oldRec && oldRec.id) {
                delete expVodLiveIrcSeenIds[oldRec.id];
            }
        }
    }

    function dvrVodChatMarkSeen(msgId) {
        if (!msgId) return;
        if (!dvrVodChatSeenIds[msgId]) {
            if (dvrVodChatSeenCount >= 6000) {
                dvrVodChatSeenIds = Object.create(null);
                dvrVodChatSeenCount = 0;
            }
            dvrVodChatSeenIds[msgId] = 1;
            dvrVodChatSeenCount++;
        }
    }

    function dvrVodChatReset() {
        dvrVodChatSessionToken++;
        dvrVodChatActive = false;
        dvrVodChatVideoId = '';
        dvrVodChatChannel = '';
        dvrVodChatQueue = [];
        dvrVodChatSeenIds = Object.create(null);
        dvrVodChatSeenCount = 0;
        dvrVodChatNextCursor = '';
        dvrVodChatHasNextPage = false;
        dvrVodChatFetchInFlight = false;
        dvrVodChatLastReqOffsetSec = -1;
        dvrVodChatLastMaxOffsetSec = -1;
        dvrVodChatTailPollAt = 0;
    }

    function dvrNumericVodIdFor(ch) {
        var entry = ch && dvrVodCache[ch];
        var rawId = entry && entry.id ? String(entry.id) : '';
        return /^\d+$/.test(rawId) ? rawId : '';
    }

    function dvrEscapeIrcTagValue(str) {
        return String(str == null ? '' : str)
            .replace(/\\/g, '\\\\')
            .replace(/;/g, '\\:')
            .replace(/ /g, '\\s')
            .replace(/\r/g, '\\r')
            .replace(/\n/g, '\\n');
    }

    function dvrConvertGqlCommentToIrc(node, channel, roomId, vodZeroUtcMs, smoothOffsetSec) {
        if (!node || !node.message || !node.commenter) return null;
        var login = String(node.commenter.login || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
        if (!login) return null;
        var displayName = String(node.commenter.displayName || login).trim();
        var userId = String(node.commenter.id || '');
        var msgId = String(node.id || ('vodc-' + Math.round(smoothOffsetSec * 1000) + '-' + login));
        var rawColor = String(node.message.userColor || '').trim();
        var color = /^#[0-9a-fA-F]{3,6}$/.test(rawColor) ? rawColor : '';

        var badgeList = [];
        var isMod = false;
        var isSub = false;
        var isVip = false;
        var userBadges = Array.isArray(node.message.userBadges) ? node.message.userBadges : [];
        for (var b = 0; b < userBadges.length; b++) {
            var ub = userBadges[b];
            if (!ub || !ub.setID) continue;
            var setId = String(ub.setID).trim();
            if (!setId) continue;
            var ver = (ub.version !== undefined && ub.version !== null && ub.version !== '') ? String(ub.version) : '1';
            badgeList.push(setId + '/' + ver);
            var lowSet = setId.toLowerCase();
            if (lowSet === 'moderator' || lowSet === 'lead_moderator') isMod = true;
            else if (lowSet === 'subscriber' || lowSet === 'founder') isSub = true;
            else if (lowSet === 'vip') isVip = true;
        }
        var badgesStr = badgeList.join(',');

        var frags = Array.isArray(node.message.fragments) ? node.message.fragments : [];
        var bodyParts = [];
        var structuredFrags = [];
        var emoteRangesById = Object.create(null);
        var emoteOrder = [];
        var cpOffset = 0;
        for (var f = 0; f < frags.length; f++) {
            var frag = frags[f];
            if (!frag) continue;
            var fText = String(frag.text != null ? frag.text : '').replace(/[\r\n]+/g, ' ');
            if (!fText) continue;
            var cpLen = Array.from(fText).length;
            var emObj = frag.emoticon || frag.emote || null;
            var emId = emObj && (emObj.emoticonID || emObj.emoteID || emObj.id);
            structuredFrags.push({
                text: fText,
                emoteId: emId ? String(emId) : null
            });
            if (emId && cpLen > 0) {
                var emKey = String(emId);
                if (!emoteRangesById[emKey]) {
                    emoteRangesById[emKey] = [];
                    emoteOrder.push(emKey);
                }
                emoteRangesById[emKey].push(cpOffset + '-' + (cpOffset + cpLen - 1));
            }
            bodyParts.push(fText);
            cpOffset += cpLen;
        }
        var fullBody = bodyParts.join('');
        if (!fullBody.trim()) return null;

        var emoteTagParts = [];
        for (var e = 0; e < emoteOrder.length; e++) {
            var ek = emoteOrder[e];
            emoteTagParts.push(ek + ':' + emoteRangesById[ek].join(','));
        }
        var emotesTag = emoteTagParts.join('/');

        var parsedCreated = node.createdAt ? Date.parse(node.createdAt) : NaN;
        var sentTs = (isFinite(parsedCreated) && parsedCreated > 0)
            ? Math.round(parsedCreated)
            : Math.round((vodZeroUtcMs > 0 ? vodZeroUtcMs : Date.now()) + smoothOffsetSec * 1000);

        var tags =
            '@badge-info=;' +
            'badges=' + dvrEscapeIrcTagValue(badgesStr) + ';' +
            'color=' + color + ';' +
            'display-name=' + dvrEscapeIrcTagValue(displayName) + ';' +
            'emotes=' + emotesTag + ';' +
            'first-msg=0;flags=;' +
            'id=' + dvrEscapeIrcTagValue(msgId) + ';' +
            'mod=' + (isMod ? '1' : '0') + ';' +
            'returning-chatter=0;' +
            'room-id=' + dvrEscapeIrcTagValue(roomId || '') + ';' +
            'subscriber=' + (isSub ? '1' : '0') + ';' +
            'tmi-sent-ts=' + sentTs + ';' +
            'turbo=0;' +
            'user-id=' + dvrEscapeIrcTagValue(userId) + ';' +
            'user-type=' + (isMod ? 'mod' : '') +
            (isVip ? ';vip=1' : '');

        var structuredBadges = [];
        for (var sb = 0; sb < userBadges.length; sb++) {
            if (userBadges[sb] && userBadges[sb].setID) {
                structuredBadges.push({
                    setID: String(userBadges[sb].setID).toLowerCase(),
                    version: String(userBadges[sb].version || '1')
                });
            }
        }

        return {
            id: msgId,
            sentTs: sentTs,
            smoothOffsetSec: smoothOffsetSec,
            line: tags + ' :' + login + '!' + login + '@' + login + '.tmi.twitch.tv PRIVMSG #' + channel + ' :' + fullBody,
            msgData: {
                id: msgId,
                login: login,
                displayName: displayName,
                color: color,
                badges: structuredBadges,
                fragments: structuredFrags,
                sentTs: sentTs,
                smoothOffsetSec: smoothOffsetSec
            }
        };
    }

    function dvrPostVodCommentsGql(bodyObj, onOk, onErr) {
        try {
            spNativeFetch.call(window, 'https://gql.twitch.tv/gql', {
                method: 'POST',
                headers: {
                    'Client-Id': TWITCH_GQL_CLIENT_ID,
                    'Content-Type': 'text/plain;charset=UTF-8'
                },
                body: JSON.stringify(bodyObj)
            })
                .then(function (r) { return r && r.ok ? r.json() : null; })
                .then(function (json) {
                    if (json) onOk(json);
                    else if (onErr) onErr();
                })
                .catch(function () {
                    if (onErr) onErr();
                });
        } catch (eFetch) {
            if (onErr) onErr();
        }
    }

    function dvrFetchVodCommentsPage(videoId, reqOpts, sessionToken, onDone) {
        var useCursor = Boolean(reqOpts && reqOpts.cursor && !dvrVodChatDisableCursor);
        var fallbackOffset = Math.max(0, Math.floor(Number(reqOpts && reqOpts.offsetSec) || 0));
        var vars = useCursor
            ? { videoID: String(videoId), cursor: String(reqOpts.cursor) }
            : { videoID: String(videoId), contentOffsetSeconds: fallbackOffset };
        var persistedPayload = {
            operationName: 'VideoCommentsByOffsetOrCursor',
            variables: vars,
            extensions: {
                persistedQuery: {
                    version: 1,
                    sha256Hash: DVR_VOD_COMMENTS_SHA256
                }
            }
        };

        var finishWithComments = function (commentsObj, reqOffsetUsed) {
            if (sessionToken !== dvrVodChatSessionToken) return;
            onDone(commentsObj || null, reqOffsetUsed);
        };

        var tryInlineFallback = function (offSec) {
            var inlineQuery =
                'query($videoID:ID!,$offset:Int){video(id:$videoID){comments(contentOffsetSeconds:$offset){' +
                'edges{cursor node{id createdAt contentOffsetSeconds commenter{id login displayName}' +
                'message{fragments{text emoticon{emoticonID}}userBadges{setID version}userColor}}}' +
                'pageInfo{hasNextPage hasPreviousPage}}}}';
            dvrPostVodCommentsGql(
                { query: inlineQuery, variables: { videoID: String(videoId), offset: offSec } },
                function (json2) {
                    var c2 = json2 && json2.data && json2.data.video && json2.data.video.comments;
                    finishWithComments(c2 || null, offSec);
                },
                function () { finishWithComments(null, offSec); }
            );
        };

        dvrPostVodCommentsGql(
            persistedPayload,
            function (json) {
                if (sessionToken !== dvrVodChatSessionToken) return;
                var comments = json && json.data && json.data.video && json.data.video.comments;
                if (comments && Array.isArray(comments.edges)) {
                    finishWithComments(comments, fallbackOffset);
                    return;
                }
                var hasPqNotFound = false;
                if (json && Array.isArray(json.errors)) {
                    for (var i = 0; i < json.errors.length; i++) {
                        var msg = String((json.errors[i] && json.errors[i].message) || '');
                        if (/PersistedQueryNotFound/i.test(msg)) {
                            hasPqNotFound = true;
                        }
                    }
                }
                if (useCursor) {
                    dvrVodChatDisableCursor = true;
                    dvrFetchVodCommentsPage(videoId, { offsetSec: fallbackOffset }, sessionToken, onDone);
                    return;
                }
                if (hasPqNotFound) {
                    tryInlineFallback(fallbackOffset);
                    return;
                }
                finishWithComments(null, fallbackOffset);
            },
            function () {
                if (sessionToken !== dvrVodChatSessionToken) return;
                if (useCursor) {
                    dvrVodChatDisableCursor = true;
                    dvrFetchVodCommentsPage(videoId, { offsetSec: fallbackOffset }, sessionToken, onDone);
                    return;
                }
                finishWithComments(null, fallbackOffset);
            }
        );
    }

    function dvrConvertGqlEdgesToItems(edges, channel, roomId, vodZeroUtcMs) {
        if (!Array.isArray(edges) || !edges.length) {
            return { items: [], maxOffsetSec: -1, lastCursor: '' };
        }
        var items = [];
        var maxOffsetSec = -1;
        var lastCursor = '';
        var idx = 0;
        while (idx < edges.length) {
            var e0 = edges[idx];
            if (e0 && e0.cursor) lastCursor = String(e0.cursor);
            var n0 = e0 && e0.node;
            if (!n0) {
                idx++;
                continue;
            }
            var baseSec = Math.max(0, Math.floor(Number(n0.contentOffsetSeconds) || 0));
            var runEnd = idx + 1;
            while (runEnd < edges.length) {
                var en = edges[runEnd];
                if (en && en.cursor) lastCursor = String(en.cursor);
                var nn = en && en.node;
                if (!nn) {
                    runEnd++;
                    continue;
                }
                var nextSec = Math.max(0, Math.floor(Number(nn.contentOffsetSeconds) || 0));
                if (nextSec !== baseSec) break;
                runEnd++;
            }
            var validNodes = [];
            for (var r = idx; r < runEnd; r++) {
                if (edges[r] && edges[r].node) validNodes.push(edges[r].node);
            }
            var count = validNodes.length;
            for (var k = 0; k < count; k++) {
                var smooth = baseSec + (count > 1 ? (k / count) * 0.88 : 0);
                if (smooth > maxOffsetSec) maxOffsetSec = smooth;
                var conv = dvrConvertGqlCommentToIrc(validNodes[k], channel, roomId, vodZeroUtcMs, smooth);
                if (conv) {
                    items.push(conv);
                }
            }
            if (baseSec > maxOffsetSec) maxOffsetSec = baseSec;
            idx = runEnd;
        }
        return {
            items: items,
            maxOffsetSec: maxOffsetSec,
            lastCursor: lastCursor
        };
    }

    // ============================================================
    // PANNEAU TCHAT VOD NATIF POUR LE DVR (FAÇON XTRAPLUS)
    // ============================================================
    // Au lieu de pirater la WebSocket irc-ws du tchat live (où React
    // dédoublonne les msg-id déjà vus ou coupe la socket en fin de live),
    // on superpose un panneau Tchat VOD natif directement sur la liste
    // des messages, alimenté par VideoCommentsByOffsetOrCursor (+ pont
    // sur les ~10 dernières secondes via le tampon IRC local).
    // Au retour sur DIRECT, on retire simplement le panneau : le tchat
    // live intact réapparaît instantanément.
    var DVR_VOD_PANEL_MAX_ROWS = 180;
    var DVR_VOD_DEFAULT_COLORS = [
        '#FF6B6B', '#4ECDC4', '#A78BFA', '#F59E0B', '#38BDF8',
        '#34D399', '#F472B6', '#FB923C', '#60A5FA', '#C084FC',
        '#2DD4BF', '#FACC15', '#E879F9', '#818CF8', '#22C55E'
    ];
    var DVR_VOD_BADGE_STYLES = {
        broadcaster: { label: 'LIVE', bg: '#e91916', fg: '#fff' },
        moderator: { label: 'MOD', bg: '#00ad03', fg: '#fff' },
        lead_moderator: { label: 'MOD', bg: '#00ad03', fg: '#fff' },
        vip: { label: 'VIP', bg: '#e005b9', fg: '#fff' },
        founder: { label: '★', bg: '#9147ff', fg: '#fff' },
        subscriber: { label: 'SUB', bg: '#772ce8', fg: '#fff' },
        premium: { label: 'P', bg: '#009cdc', fg: '#fff' },
        turbo: { label: 'T', bg: '#6441a5', fg: '#fff' },
        partner: { label: '✓', bg: '#9147ff', fg: '#fff' },
        staff: { label: 'STAFF', bg: '#200f33', fg: '#fff' }
    };

    var dvrVodPanelEl = null;
    var dvrVodPanelListEl = null;
    var dvrVodPanelTimeEl = null;
    var dvrVodPanelStatusEl = null;
    var dvrVodPanelResumeBtn = null;
    var dvrVodPanelHostEl = null;
    var dvrVodPanelHostOrigPos = '';
    var dvrVodPanelPinned = true;
    var dvrVodPanelRowParity = 0;
    var dvrVodPanelIrcQueue = [];
    var dvrVodPanelStyleInjected = false;

    function dvrVodPanelInjectCSS() {
        if (dvrVodPanelStyleInjected || typeof document === 'undefined' || !document.head) return;
        if (document.getElementById('tp9-dvr-vod-chat-style')) {
            dvrVodPanelStyleInjected = true;
            return;
        }
        dvrVodPanelStyleInjected = true;
        var st = document.createElement('style');
        st.id = 'tp9-dvr-vod-chat-style';
        st.textContent =
            '#tp9-dvr-vod-chat{' +
                'position:absolute;inset:0;z-index:25;display:flex;flex-direction:column;' +
                'background:#18181b;color:#efeff1;font-family:Inter,Roobert,"Helvetica Neue",Helvetica,Arial,sans-serif;' +
                'font-size:13px;line-height:1.48;overflow:hidden;pointer-events:auto;' +
            '}' +
            '#tp9-dvr-vod-chat.tp9-vc-light{background:#fff;color:#0e0e10;}' +
            '.tp9-vc-head{' +
                'flex:none;display:flex;align-items:center;justify-content:space-between;gap:8px;' +
                'padding:6px 12px;border-bottom:1px solid rgba(255,255,255,.08);' +
                'background:rgba(145,71,255,.12);font-size:11.5px;font-weight:600;' +
            '}' +
            '#tp9-dvr-vod-chat.tp9-vc-light .tp9-vc-head{border-bottom-color:rgba(0,0,0,.08);background:rgba(145,71,255,.10);}' +
            '.tp9-vc-head-left{display:flex;align-items:center;gap:6px;min-width:0;}' +
            '.tp9-vc-dot{width:7px;height:7px;border-radius:50%;background:#9147ff;flex:none;}' +
            '.tp9-vc-time{font-variant-numeric:tabular-nums;opacity:.85;}' +
            '.tp9-vc-status{font-size:11px;font-weight:500;opacity:.75;white-space:nowrap;}' +
            '.tp9-vc-list{' +
                'flex:1 1 auto;overflow-y:auto;overflow-x:hidden;padding:6px 0;' +
                'scrollbar-width:thin;scrollbar-color:rgba(255,255,255,.22) transparent;' +
            '}' +
            '.tp9-vc-empty{padding:18px 14px;text-align:center;font-size:12px;opacity:.6;}' +
            '.tp9-vc-row{padding:4px 14px;word-wrap:break-word;overflow-wrap:anywhere;}' +
            '.tp9-vc-row.tp9-vc-alt{background:rgba(255,255,255,.035);}' +
            '#tp9-dvr-vod-chat.tp9-vc-light .tp9-vc-row.tp9-vc-alt{background:rgba(0,0,0,.035);}' +
            '.tp9-vc-ts{font-size:11px;opacity:.55;margin-right:5px;font-variant-numeric:tabular-nums;}' +
            '.tp9-vc-badge{' +
                'display:inline-block;padding:0 4px;margin-right:4px;border-radius:3px;' +
                'font-size:9.5px;font-weight:700;line-height:15px;vertical-align:middle;letter-spacing:.02em;' +
            '}' +
            '.tp9-vc-user{font-weight:700;}' +
            '.tp9-vc-sep{margin-right:4px;}' +
            '.tp9-vc-emote{height:24px;width:auto;vertical-align:middle;margin:-3px 2px;display:inline-block;}' +
            '.tp9-vc-zw-wrap{display:inline-grid;align-items:center;justify-items:center;vertical-align:middle;margin:-3px 2px;}' +
            '.tp9-vc-zw-wrap > img{grid-area:1/1;margin:0;}' +
            '.tp9-vc-resume{' +
                'position:absolute;left:50%;bottom:10px;transform:translateX(-50%);z-index:5;' +
                'display:none;align-items:center;gap:5px;padding:5px 12px;border-radius:999px;' +
                'border:1px solid rgba(255,255,255,.18);background:rgba(24,24,27,.94);color:#fff;' +
                'font-size:11.5px;font-weight:600;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.45);' +
            '}' +
            '.tp9-vc-resume.tp9-vc-show{display:inline-flex;}' +
            '.tp9-vc-resume:hover{background:#9147ff;border-color:#9147ff;}' +
            'body.tp9-dvr-vod-chat-open .chat-input__textarea > :not(#tp9-dvr-vod-chat-lock),' +
            'body.tp9-dvr-vod-chat-open [data-a-target="chat-input"],' +
            'body.tp9-dvr-vod-chat-open [data-a-target="chat-send-button"],' +
            'body.tp9-dvr-vod-chat-open [data-a-target="emote-picker-button"]{' +
                'opacity:.35!important;pointer-events:none!important;user-select:none!important;' +
            '}' +
            '#tp9-dvr-vod-chat-lock{' +
                'position:absolute;inset:0;z-index:26;display:flex;align-items:center;justify-content:space-between;gap:8px;' +
                'padding:0 10px;border-radius:6px;background:rgba(24,24,27,.88);border:1px solid rgba(145,71,255,.35);' +
                'color:#efeff1;font-size:11.5px;font-weight:500;pointer-events:auto;backdrop-filter:blur(2px);' +
            '}' +
            '#tp9-dvr-vod-chat-lock.tp9-vc-light{background:rgba(247,247,248,.92);color:#0e0e10;border-color:rgba(145,71,255,.4);}' +
            '.tp9-vc-lock-txt{display:flex;align-items:center;gap:6px;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
            '.tp9-vc-lock-live{' +
                'flex:none;padding:3px 9px;border:none;border-radius:4px;background:#9147ff;color:#fff;' +
                'font-size:11px;font-weight:700;cursor:pointer;letter-spacing:.02em;' +
            '}' +
            '.tp9-vc-lock-live:hover{background:#772ce8;}';
        document.head.appendChild(st);
    }

    function dvrVodPanelFindHost() {
        if (typeof document === 'undefined' || typeof document.querySelector !== 'function') return null;
        var el = document.querySelector(
            '.chat-list--default, .chat-list--other, .chat-list, [data-test-selector="chat-room-component-layout"] .chat-scrollable-area__message-container'
        );
        if (!el) return null;
        if (el.classList && el.classList.contains('chat-scrollable-area__message-container') && el.parentElement) {
            return el.parentElement;
        }
        return el;
    }

    function dvrVodPanelFormatOffset(sec) {
        var s = Math.max(0, Math.floor(Number(sec) || 0));
        var h = Math.floor(s / 3600);
        var m = Math.floor((s % 3600) / 60);
        var r = s % 60;
        var pad = function (n) { return n < 10 ? ('0' + n) : String(n); };
        return h > 0 ? (h + ':' + pad(m) + ':' + pad(r)) : (m + ':' + pad(r));
    }

    function dvrVodPanelPickColor(rawColor, login, isDark) {
        var col = rawColor && /^#[0-9a-fA-F]{3,6}$/.test(rawColor) ? rawColor : '';
        if (!col) {
            var h = 0;
            var s = String(login || 'user');
            for (var i = 0; i < s.length; i++) {
                h = ((h << 5) - h + s.charCodeAt(i)) | 0;
            }
            col = DVR_VOD_DEFAULT_COLORS[Math.abs(h) % DVR_VOD_DEFAULT_COLORS.length];
        }
        if (
            typeof pageConfig !== 'undefined' &&
            pageConfig &&
            pageConfig.readableColors !== false &&
            typeof parseCssColorToRgb === 'function' &&
            typeof calculateBetterTtvReadableRgb === 'function'
        ) {
            var rgb = parseCssColorToRgb(col);
            if (rgb) {
                var adj = calculateBetterTtvReadableRgb(rgb[0], rgb[1], rgb[2], isDark);
                if (typeof adj === 'string' && adj) {
                    return adj;
                }
                if (adj && adj.length === 3) {
                    return 'rgb(' + adj[0] + ',' + adj[1] + ',' + adj[2] + ')';
                }
            }
        }
        return col;
    }

    var dvrVodChatLockEl = null;
    var dvrVodChatLockHostEl = null;
    var dvrVodChatLockHostOrigPos = '';
    var dvrVodChatGuardBound = false;

    function dvrVodPanelIsOpen() {
        return Boolean(dvrVodPanelEl && dvrVodPanelEl.isConnected);
    }

    function dvrVodPanelInstallSendGuards() {
        if (dvrVodChatGuardBound || typeof document === 'undefined') return;
        dvrVodChatGuardBound = true;
        document.addEventListener('keydown', function (ev) {
            if (!dvrVodPanelIsOpen()) return;
            var t = ev && ev.target;
            if (!t || typeof t.closest !== 'function') return;
            if (!t.closest('.chat-input, [data-a-target="chat-input"], .chat-input__textarea')) return;
            if (ev.key === 'Enter' && !ev.shiftKey) {
                ev.preventDefault();
                ev.stopImmediatePropagation();
            }
        }, true);
        document.addEventListener('click', function (ev) {
            if (!dvrVodPanelIsOpen()) return;
            var t = ev && ev.target;
            if (!t || typeof t.closest !== 'function') return;
            if (t.closest('[data-a-target="chat-send-button"]')) {
                ev.preventDefault();
                ev.stopImmediatePropagation();
            }
        }, true);
    }

    function dvrVodPanelLockChatInput(isDark) {
        dvrVodPanelInstallSendGuards();
        if (document.body && document.body.classList) {
            document.body.classList.add('tp9-dvr-vod-chat-open');
        }
        try {
            var activeEl = document.activeElement;
            if (activeEl && typeof activeEl.closest === 'function' && activeEl.closest('.chat-input, [data-a-target="chat-input"], .chat-input__textarea')) {
                activeEl.blur();
            }
        } catch (eBlur) {}

        var inputWrap = document.querySelector('.chat-input__textarea, [data-a-target="chat-input"]');
        if (inputWrap && inputWrap.getAttribute && inputWrap.getAttribute('data-a-target') === 'chat-input' && inputWrap.parentElement) {
            inputWrap = inputWrap.parentElement;
        }
        if (!inputWrap) return;

        if (!dvrVodChatLockEl) {
            var lockEl = document.createElement('div');
            lockEl.id = 'tp9-dvr-vod-chat-lock';
            lockEl.innerHTML =
                '<span class="tp9-vc-lock-txt">🔒 ' + tt('Envoi désactivé en lecture VOD', 'Chat input disabled in VOD replay') + '</span>' +
                '<button type="button" class="tp9-vc-lock-live">' + tt('DIRECT', 'LIVE') + '</button>';
            var liveBtn = lockEl.querySelector('.tp9-vc-lock-live');
            liveBtn.addEventListener('click', function (ev) {
                ev.preventDefault();
                ev.stopPropagation();
                if (typeof dvrEnterLiveMode === 'function' && !dvrStreamEnded()) {
                    dvrEnterLiveMode(false);
                }
            });
            dvrVodChatLockEl = lockEl;
        }

        var btn = dvrVodChatLockEl.querySelector('.tp9-vc-lock-live');
        if (btn) {
            btn.style.display = (typeof dvrStreamEnded === 'function' && dvrStreamEnded()) ? 'none' : '';
        }
        dvrVodChatLockEl.classList.toggle('tp9-vc-light', !isDark);

        if (dvrVodChatLockEl.parentNode !== inputWrap) {
            if (dvrVodChatLockHostEl) {
                try { dvrVodChatLockHostEl.style.position = dvrVodChatLockHostOrigPos || ''; } catch (e0) {}
            }
            dvrVodChatLockHostEl = inputWrap;
            dvrVodChatLockHostOrigPos = inputWrap.style.position || '';
            try {
                if (getComputedStyle(inputWrap).position === 'static') {
                    inputWrap.style.position = 'relative';
                }
            } catch (eP) {}
            inputWrap.appendChild(dvrVodChatLockEl);
        }
    }

    function dvrVodPanelUnlockChatInput() {
        if (typeof document !== 'undefined' && document.body && document.body.classList) {
            document.body.classList.remove('tp9-dvr-vod-chat-open');
        }
        if (dvrVodChatLockEl && dvrVodChatLockEl.parentNode) {
            try { dvrVodChatLockEl.parentNode.removeChild(dvrVodChatLockEl); } catch (eRmL) {}
        }
        if (dvrVodChatLockHostEl) {
            try { dvrVodChatLockHostEl.style.position = dvrVodChatLockHostOrigPos || ''; } catch (eRestL) {}
            dvrVodChatLockHostEl = null;
            dvrVodChatLockHostOrigPos = '';
        }
    }

    function dvrVodPanelEnsure() {
        dvrVodPanelInjectCSS();
        var host = dvrVodPanelFindHost();
        if (!host) return null;

        if (!dvrVodPanelEl) {
            var panel = document.createElement('div');
            panel.id = 'tp9-dvr-vod-chat';
            panel.innerHTML =
                '<div class="tp9-vc-head">' +
                    '<span class="tp9-vc-head-left"><span class="tp9-vc-dot"></span><span>' + tt('Tchat VOD', 'VOD Chat') + '</span><span class="tp9-vc-time"></span></span>' +
                    '<span class="tp9-vc-status"></span>' +
                '</div>' +
                '<div class="tp9-vc-list"></div>' +
                '<button type="button" class="tp9-vc-resume">↓ ' + tt('Reprendre le défilement', 'Resume scroll') + '</button>';
            dvrVodPanelEl = panel;
            dvrVodPanelListEl = panel.querySelector('.tp9-vc-list');
            dvrVodPanelTimeEl = panel.querySelector('.tp9-vc-time');
            dvrVodPanelStatusEl = panel.querySelector('.tp9-vc-status');
            dvrVodPanelResumeBtn = panel.querySelector('.tp9-vc-resume');

            dvrVodPanelListEl.addEventListener('scroll', function () {
                if (!dvrVodPanelListEl) return;
                var gap = dvrVodPanelListEl.scrollHeight - dvrVodPanelListEl.scrollTop - dvrVodPanelListEl.clientHeight;
                var atBottom = gap <= 28;
                dvrVodPanelPinned = atBottom;
                if (dvrVodPanelResumeBtn) {
                    dvrVodPanelResumeBtn.classList.toggle('tp9-vc-show', !atBottom);
                }
            });
            dvrVodPanelResumeBtn.addEventListener('click', function () {
                dvrVodPanelPinned = true;
                if (dvrVodPanelResumeBtn) dvrVodPanelResumeBtn.classList.remove('tp9-vc-show');
                if (dvrVodPanelListEl) dvrVodPanelListEl.scrollTop = dvrVodPanelListEl.scrollHeight;
            });
        }

        if (dvrVodPanelEl.parentNode !== host) {
            if (dvrVodPanelHostEl && dvrVodPanelHostOrigPos !== null) {
                try { dvrVodPanelHostEl.style.position = dvrVodPanelHostOrigPos; } catch (e0) {}
            }
            dvrVodPanelHostEl = host;
            dvrVodPanelHostOrigPos = host.style.position || '';
            try {
                if (getComputedStyle(host).position === 'static') {
                    host.style.position = 'relative';
                }
            } catch (ePos) {}
            host.appendChild(dvrVodPanelEl);
        }

        var dark = typeof isTwitchChatDarkMode === 'function' ? isTwitchChatDarkMode(host) : true;
        dvrVodPanelEl.classList.toggle('tp9-vc-light', !dark);
        dvrVodPanelLockChatInput(dark);
        return dvrVodPanelEl;
    }

    function dvrVodPanelSetStatus(statusText, mediaSec) {
        if (!dvrVodPanelEl) return;
        if (dvrVodPanelStatusEl && typeof statusText === 'string') {
            dvrVodPanelStatusEl.textContent = statusText;
        }
        if (dvrVodPanelTimeEl && typeof mediaSec === 'number' && isFinite(mediaSec) && mediaSec >= 0) {
            dvrVodPanelTimeEl.textContent = '· ' + dvrVodPanelFormatOffset(mediaSec);
        }
    }

    function dvrVodPanelClear(placeholderText) {
        dvrVodPanelRowParity = 0;
        dvrVodPanelPinned = true;
        if (dvrVodPanelResumeBtn) dvrVodPanelResumeBtn.classList.remove('tp9-vc-show');
        if (!dvrVodPanelListEl) return;
        dvrVodPanelListEl.innerHTML = '';
        if (placeholderText) {
            var empty = document.createElement('div');
            empty.className = 'tp9-vc-empty';
            empty.textContent = placeholderText;
            dvrVodPanelListEl.appendChild(empty);
        }
    }

    function dvrVodPanelClose() {
        dvrVodPanelUnlockChatInput();
        dvrVodPanelIrcQueue = [];
        dvrVodPanelRowParity = 0;
        dvrVodPanelPinned = true;
        if (dvrVodPanelEl && dvrVodPanelEl.parentNode) {
            try { dvrVodPanelEl.parentNode.removeChild(dvrVodPanelEl); } catch (eRm) {}
        }
        if (dvrVodPanelHostEl) {
            try { dvrVodPanelHostEl.style.position = dvrVodPanelHostOrigPos || ''; } catch (eRest) {}
            dvrVodPanelHostEl = null;
            dvrVodPanelHostOrigPos = '';
        }
        if (dvrVodPanelListEl) {
            dvrVodPanelListEl.innerHTML = '';
        }
    }

    function dvrVodPanelAppendTextWithThirdPartyEmotes(parentEl, text) {
        if (!text) return;
        var hasThirdParty = Boolean(
            typeof bttvEmoteMap !== 'undefined' &&
            bttvEmoteMap &&
            bttvEmoteMap.size > 0 &&
            (pageConfig.bttvEmotes !== false || pageConfig.stvEmotes !== false)
        );
        if (!hasThirdParty) {
            parentEl.appendChild(document.createTextNode(text));
            return;
        }
        var parts = text.split(/(\s+)/);
        var lastImg = null;
        var lastWrap = null;
        for (var i = 0; i < parts.length; i++) {
            var tok = parts[i];
            if (!tok) continue;
            var em = bttvEmoteMap.get(tok);
            if (em) {
                var img = document.createElement('img');
                img.className = 'tp9-vc-emote';
                var url = typeof resolveEmoteDisplayUrl === 'function'
                    ? resolveEmoteDisplayUrl(em, false)
                    : (em.url1x || em.url || '');
                img.src = url;
                img.alt = em.code || tok;
                img.title = em.code || tok;
                img.loading = 'lazy';
                if (em.zeroWidth && pageConfig.zeroWidthEmotes !== false && lastImg) {
                    if (!lastWrap) {
                        lastWrap = document.createElement('span');
                        lastWrap.className = 'tp9-vc-zw-wrap';
                        if (lastImg.parentNode === parentEl) {
                            parentEl.replaceChild(lastWrap, lastImg);
                        }
                        lastWrap.appendChild(lastImg);
                    }
                    lastWrap.appendChild(img);
                } else {
                    parentEl.appendChild(img);
                    lastImg = img;
                    lastWrap = null;
                }
            } else {
                parentEl.appendChild(document.createTextNode(tok));
                if (tok.trim()) {
                    lastImg = null;
                    lastWrap = null;
                }
            }
        }
    }

    function dvrVodPanelAppendMessages(msgList) {
        if (!msgList || !msgList.length) return;
        var panel = dvrVodPanelEnsure();
        if (!panel || !dvrVodPanelListEl) return;

        var emptyNode = dvrVodPanelListEl.querySelector('.tp9-vc-empty');
        if (emptyNode) emptyNode.remove();

        var isDark = !panel.classList.contains('tp9-vc-light');
        var showTs = !!(typeof pageConfig !== 'undefined' && pageConfig && pageConfig.chatTimestamps);
        var hideBadges = !!(typeof pageConfig !== 'undefined' && pageConfig && pageConfig.hideBadges);
        var splitChatOn = !(typeof pageConfig !== 'undefined' && pageConfig && pageConfig.splitChat === false);
        var frag = document.createDocumentFragment();

        for (var i = 0; i < msgList.length; i++) {
            var msg = msgList[i];
            if (!msg) continue;
            var row = document.createElement('div');
            row.className = 'tp9-vc-row' + (splitChatOn && (dvrVodPanelRowParity % 2 === 1) ? ' tp9-vc-alt' : '');
            dvrVodPanelRowParity++;

            if (showTs) {
                var tsSpan = document.createElement('span');
                tsSpan.className = 'tp9-vc-ts';
                if (msg.sentTs > 0) {
                    var dt = new Date(msg.sentTs);
                    var hh = dt.getHours();
                    var mm = dt.getMinutes();
                    tsSpan.textContent = (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
                } else if (typeof msg.smoothOffsetSec === 'number') {
                    tsSpan.textContent = dvrVodPanelFormatOffset(msg.smoothOffsetSec);
                }
                row.appendChild(tsSpan);
            }

            if (!hideBadges && Array.isArray(msg.badges) && msg.badges.length) {
                var addedBadges = 0;
                for (var b = 0; b < msg.badges.length && addedBadges < 3; b++) {
                    var bKey = String(msg.badges[b].setID || '').toLowerCase();
                    var bCfg = DVR_VOD_BADGE_STYLES[bKey];
                    if (!bCfg) continue;
                    var bSpan = document.createElement('span');
                    bSpan.className = 'tp9-vc-badge';
                    bSpan.style.background = bCfg.bg;
                    bSpan.style.color = bCfg.fg;
                    bSpan.textContent = bCfg.label;
                    row.appendChild(bSpan);
                    addedBadges++;
                }
            }

            var userSpan = document.createElement('span');
            userSpan.className = 'tp9-vc-user';
            userSpan.style.color = dvrVodPanelPickColor(msg.color, msg.login, isDark);
            userSpan.textContent = msg.displayName || msg.login || '?';
            row.appendChild(userSpan);

            var sep = document.createElement('span');
            sep.className = 'tp9-vc-sep';
            sep.textContent = ':';
            row.appendChild(sep);

            var frags = Array.isArray(msg.fragments) ? msg.fragments : [];
            for (var f = 0; f < frags.length; f++) {
                var fr = frags[f];
                if (!fr) continue;
                if (fr.emoteId) {
                    var emImg = document.createElement('img');
                    emImg.className = 'tp9-vc-emote';
                    emImg.src = 'https://static-cdn.jtvnw.net/emoticons/v2/' + encodeURIComponent(fr.emoteId) + '/default/' + (isDark ? 'dark' : 'light') + '/1.0';
                    emImg.alt = fr.text || '';
                    emImg.title = fr.text || '';
                    emImg.loading = 'lazy';
                    row.appendChild(emImg);
                } else if (fr.text) {
                    dvrVodPanelAppendTextWithThirdPartyEmotes(row, fr.text);
                }
            }
            frag.appendChild(row);
        }

        dvrVodPanelListEl.appendChild(frag);
        while (dvrVodPanelListEl.children.length > DVR_VOD_PANEL_MAX_ROWS) {
            dvrVodPanelListEl.removeChild(dvrVodPanelListEl.firstChild);
        }
        if (dvrVodPanelPinned) {
            dvrVodPanelListEl.scrollTop = dvrVodPanelListEl.scrollHeight;
        }
    }

    function dvrParseIrcLineToMsg(line, sentTs, vodZeroMs) {
        if (!line || typeof line !== 'string') return null;
        var m = line.match(/^(?:@([^\s]+)\s+)?:([a-z0-9_]+)![^\s]+\s+PRIVMSG\s+#[^\s]+\s+:(.*)$/i);
        if (!m) return null;
        var rawTags = m[1] || '';
        var login = m[2].toLowerCase();
        var body = m[3] || '';
        if (!body.trim()) return null;

        var tagMap = Object.create(null);
        if (rawTags) {
            var pairs = rawTags.split(';');
            for (var i = 0; i < pairs.length; i++) {
                var eq = pairs[i].indexOf('=');
                if (eq > 0) {
                    tagMap[pairs[i].slice(0, eq)] = pairs[i].slice(eq + 1);
                }
            }
        }
        var displayName = (tagMap['display-name'] || login).replace(/\\s/g, ' ');
        var color = tagMap['color'] || '';
        var msgId = tagMap['id'] || ('irc-' + (sentTs || Date.now()) + '-' + login);
        var badges = [];
        if (tagMap['badges']) {
            tagMap['badges'].split(',').forEach(function (bp) {
                var sl = bp.indexOf('/');
                if (sl > 0) badges.push({ setID: bp.slice(0, sl).toLowerCase(), version: bp.slice(sl + 1) });
            });
        }

        // Parse Twitch native emotes tag (id:start-end,start-end/id2:...)
        var emoteSpans = [];
        if (tagMap['emotes']) {
            tagMap['emotes'].split('/').forEach(function (grp) {
                var col = grp.indexOf(':');
                if (col <= 0) return;
                var eid = grp.slice(0, col);
                grp.slice(col + 1).split(',').forEach(function (rng) {
                    var dash = rng.indexOf('-');
                    if (dash <= 0) return;
                    var a = parseInt(rng.slice(0, dash), 10);
                    var b = parseInt(rng.slice(dash + 1), 10);
                    if (isFinite(a) && isFinite(b) && b >= a) {
                        emoteSpans.push({ start: a, end: b, id: eid });
                    }
                });
            });
            emoteSpans.sort(function (x, y) { return x.start - y.start; });
        }

        var fragments = [];
        if (!emoteSpans.length) {
            fragments.push({ text: body, emoteId: null });
        } else {
            var chars = Array.from(body);
            var pos = 0;
            for (var e = 0; e < emoteSpans.length; e++) {
                var sp = emoteSpans[e];
                if (sp.start < pos || sp.end >= chars.length) continue;
                if (sp.start > pos) {
                    fragments.push({ text: chars.slice(pos, sp.start).join(''), emoteId: null });
                }
                fragments.push({ text: chars.slice(sp.start, sp.end + 1).join(''), emoteId: sp.id });
                pos = sp.end + 1;
            }
            if (pos < chars.length) {
                fragments.push({ text: chars.slice(pos).join(''), emoteId: null });
            }
        }

        var effTs = sentTs || parseInt(tagMap['tmi-sent-ts'], 10) || Date.now();
        var smoothSec = (vodZeroMs > 0 && effTs > vodZeroMs) ? ((effTs - vodZeroMs) / 1000) : 0;
        return {
            id: msgId,
            login: login,
            displayName: displayName,
            color: color,
            badges: badges,
            fragments: fragments,
            sentTs: effTs,
            smoothOffsetSec: smoothSec
        };
    }

    function dvrSeedPanelFromLiveIrcHistory(channel, targetWallMs, clearPanel) {
        var ch = (channel || '').toLowerCase();
        var vodZeroMs = dvrVodZeroUtcMs(Date.now());
        var ctxMsgs = [];
        var upcoming = [];
        for (var i = 0; i < expVodLiveIrcHistory.length; i++) {
            var rec = expVodLiveIrcHistory[i];
            if (ch && rec.channel && rec.channel !== ch) continue;
            var msg = dvrParseIrcLineToMsg(rec.line, rec.tmiSentTs, vodZeroMs);
            if (!msg) continue;
            if (targetWallMs > 0 && rec.tmiSentTs <= targetWallMs) {
                if (rec.tmiSentTs >= targetWallMs - 120000) {
                    ctxMsgs.push(msg);
                }
            } else {
                upcoming.push({
                    id: msg.id,
                    channel: rec.channel || ch,
                    tmiSentTs: rec.tmiSentTs,
                    msgData: msg
                });
            }
        }
        upcoming.sort(function (a, b) { return (a.tmiSentTs || 0) - (b.tmiSentTs || 0); });
        if (clearPanel) {
            dvrVodPanelClear(ctxMsgs.length ? '' : tt('En attente des messages VOD…', 'Waiting for VOD chat…'));
        }
        if (ctxMsgs.length > DVR_VOD_CHAT_CONTEXT_COUNT) {
            ctxMsgs = ctxMsgs.slice(ctxMsgs.length - DVR_VOD_CHAT_CONTEXT_COUNT);
        }
        for (var c = 0; c < ctxMsgs.length; c++) {
            if (ctxMsgs[c].id) dvrVodChatMarkSeen(ctxMsgs[c].id);
        }
        if (ctxMsgs.length) {
            dvrVodPanelAppendMessages(ctxMsgs);
        }
        dvrVodPanelIrcQueue = upcoming;
        dvrVodPanelSetStatus(
            dvrVideo && dvrVideo.paused ? tt('En pause', 'Paused') : tt('Synchronisé', 'Synced'),
            dvrVideo ? Number(dvrVideo.currentTime) : 0
        );
        expVodStartChatFlushTimer();
        return ctxMsgs.length > 0 || upcoming.length > 0;
    }

    var dvrChatVisibilityGuardTimer = null;

    function dvrGetChatMessageContainer() {
        if (typeof document === 'undefined' || typeof document.querySelector !== 'function') {
            return null;
        }
        return (
            (typeof bttvObservedChatNode !== 'undefined' && bttvObservedChatNode && bttvObservedChatNode.isConnected ? bttvObservedChatNode : null) ||
            document.querySelector('.chat-scrollable-area__message-container, [data-test-selector="chat-scrollable-area__message-container"]')
        );
    }

    function dvrCountVisibleChatRows(container) {
        var box = container || dvrGetChatMessageContainer();
        if (!box || typeof box.querySelectorAll !== 'function') return 0;
        var rows = box.querySelectorAll(
            '.chat-line__message, [data-a-target="chat-line-message"], ' +
            '.user-notice-line, [data-test-selector="user-notice-line"], .chat-line__status'
        );
        var visible = 0;
        for (var i = 0; i < rows.length; i++) {
            var r = rows[i];
            if (r && r.style && r.style.display !== 'none' && !r.__tp9HiddenBySeek) {
                visible++;
            }
        }
        return visible;
    }

    function dvrRestoreHiddenChatRows() {
        if (dvrChatVisibilityGuardTimer) {
            clearTimeout(dvrChatVisibilityGuardTimer);
            dvrChatVisibilityGuardTimer = null;
        }
        var container = dvrGetChatMessageContainer();
        if (!container || typeof container.querySelectorAll !== 'function') {
            return 0;
        }
        var rows = container.querySelectorAll(
            '.chat-line__message, [data-a-target="chat-line-message"], ' +
            '.user-notice-line, [data-test-selector="user-notice-line"], .chat-line__status'
        );
        var restored = 0;
        for (var i = 0; i < rows.length; i++) {
            var r = rows[i];
            if (r && r.__tp9HiddenBySeek) {
                r.__tp9HiddenBySeek = false;
                if (!r.__tp9HiddenBySpam && !r.__tp9HiddenBySlow && !r.__tp9HiddenByBlacklist && r.style) {
                    r.style.display = '';
                    restored++;
                }
            }
        }
        if (restored > 0 && typeof reapplySplitChatOnExisting === 'function') {
            reapplySplitChatOnExisting(container);
        }
        return restored;
    }

    function dvrScheduleChatVisibilityGuard() {
        if (dvrChatVisibilityGuardTimer) {
            clearTimeout(dvrChatVisibilityGuardTimer);
        }
        dvrChatVisibilityGuardTimer = setTimeout(function () {
            dvrChatVisibilityGuardTimer = null;
            // Filet de sécurité : si aucun message rejoué n'est apparu après le masquage
            // (ex. WebSocket IRC remplacé ou bloqué), on réaffiche les lignes existantes
            // pour ne jamais laisser le tchat complètement vide.
            if (dvrCountVisibleChatRows() === 0) {
                dvrRestoreHiddenChatRows();
            }
        }, 450);
    }

    function dvrHideExistingChatRows() {
        var container = dvrGetChatMessageContainer();
        if (!container || typeof container.querySelectorAll !== 'function') {
            return 0;
        }
        var rows = container.querySelectorAll(
            '.chat-line__message, [data-a-target="chat-line-message"], ' +
            '.user-notice-line, [data-test-selector="user-notice-line"], .chat-line__status'
        );
        var hiddenCount = 0;
        for (var i = 0; i < rows.length; i++) {
            var r = rows[i];
            if (r && r.style && r.style.display !== 'none') {
                r.__tp9HiddenBySeek = true;
                r.style.display = 'none';
                hiddenCount++;
            }
        }
        if (typeof bttvLastSpamNorm !== 'undefined') {
            bttvLastSpamNorm = '';
            bttvLastSpamEl = null;
            bttvLastSpamCount = 0;
        }
        if (hiddenCount > 0 && typeof reapplySplitChatOnExisting === 'function') {
            reapplySplitChatOnExisting(container);
        }
        return hiddenCount;
    }

    function dvrDispatchIrcLinesOnSocket(ws, lines, bypassSlowRate) {
        if (!ws || ws.readyState !== 1 || !lines || !lines.length) return;
        try {
            var payload = lines.join('\r\n') + '\r\n';
            var synEv = new MessageEvent('message', { data: payload });
            synEv.__tp9SyntheticReplay = true;
            if (bypassSlowRate) {
                synEv.__tp9BypassSlowRate = true;
            }
            synEv.__tp9Ws = ws;
            ws.dispatchEvent(synEv);
        } catch (eDisp) {}
    }

    function dvrSeedFromLiveIrcHistory(channel, targetWallMs, hideExisting) {
        var ws = expVodGetActiveIrcSocket(null);
        if (!ws) {
            dvrReplayChatPendingSocket = true;
            return false;
        }
        var ch = (channel || '').toLowerCase();
        var contextLines = [];
        var upcoming = [];
        var queuedIds = Object.create(null);

        for (var i = 0; i < expVodLiveIrcHistory.length; i++) {
            var rec = expVodLiveIrcHistory[i];
            if (ch && rec.channel && rec.channel !== ch) continue;
            if (targetWallMs > 0 && rec.tmiSentTs <= targetWallMs) {
                if (rec.tmiSentTs >= targetWallMs - 90000) {
                    contextLines.push(rec);
                }
            } else {
                if (rec.id) queuedIds[rec.id] = 1;
                upcoming.push({
                    ws: ws,
                    id: rec.id || '',
                    channel: rec.channel || ch,
                    line: rec.line,
                    tmiSentTs: rec.tmiSentTs,
                    fallbackDueAt: Date.now() + Math.max(500, rec.tmiSentTs - (targetWallMs || Date.now()))
                });
            }
        }

        for (var q = 0; q < expVodChatQueue.length; q++) {
            var existing = expVodChatQueue[q];
            if (ch && existing.channel && existing.channel !== ch) continue;
            if (existing.id && queuedIds[existing.id]) continue;
            if (targetWallMs > 0 && existing.tmiSentTs > 0 && existing.tmiSentTs <= targetWallMs) continue;
            if (existing.id) queuedIds[existing.id] = 1;
            upcoming.push({
                ws: existing.ws && existing.ws.readyState === 1 ? existing.ws : ws,
                id: existing.id || '',
                channel: existing.channel || ch,
                line: existing.line,
                tmiSentTs: existing.tmiSentTs,
                fallbackDueAt: existing.fallbackDueAt
            });
        }

        upcoming.sort(function (a, b) {
            return (a.tmiSentTs || 0) - (b.tmiSentTs || 0);
        });
        if (upcoming.length > EXP_VOD_CHAT_QUEUE_MAX) {
            upcoming = upcoming.slice(upcoming.length - EXP_VOD_CHAT_QUEUE_MAX);
        }

        expVodChatQueue = upcoming;
        if (contextLines.length > DVR_VOD_CHAT_CONTEXT_COUNT) {
            contextLines = contextLines.slice(contextLines.length - DVR_VOD_CHAT_CONTEXT_COUNT);
        }
        // Ne jamais vider le tchat existant si l'on n'a aucun message de contexte prêt à injecter.
        if (hideExisting && contextLines.length > 0) {
            dvrHideExistingChatRows();
            dvrReplayChatHasCustomView = true;
        }
        if (contextLines.length) {
            var rawCtx = [];
            for (var c = 0; c < contextLines.length; c++) {
                if (contextLines[c].id) dvrVodChatMarkSeen(contextLines[c].id);
                rawCtx.push(contextLines[c].line);
            }
            dvrDispatchIrcLinesOnSocket(ws, rawCtx, true);
            if (hideExisting) {
                dvrScheduleChatVisibilityGuard();
            }
        }
        if (expVodChatQueue.length || expVodShouldDelayChat()) {
            expVodStartChatFlushTimer();
        }
        return true;
    }

    function dvrTryRefreshArchiveVodId(channel, sessionToken, targetMediaSec) {
        var entry = channel && dvrVodCache[channel];
        var now = Date.now();
        if (!entry || (entry.noArchiveCommentsAt && (now - entry.noArchiveCommentsAt) < 60000)) {
            return;
        }
        entry.noArchiveCommentsAt = now;
        dvrGql(
            'query($login:String!){user(login:$login){stream{archiveVideo{id}}}}',
            { login: channel },
            function (json) {
                if (sessionToken !== dvrVodChatSessionToken) return;
                var archId = json && json.data && json.data.user && json.data.user.stream &&
                    json.data.user.stream.archiveVideo && json.data.user.stream.archiveVideo.id;
                if (archId && /^\d+$/.test(String(archId))) {
                    var oldId = entry.id;
                    entry.id = String(archId);
                    if (oldId && dvrVodAccess[oldId] && !dvrVodAccess[entry.id]) {
                        dvrVodAccess[entry.id] = dvrVodAccess[oldId];
                    }
                    dvrStartVodCommentsStream(channel, entry.id, targetMediaSec, sessionToken);
                }
            },
            function () {}
        );
    }

    function dvrStartVodCommentsStream(channel, videoId, targetMediaSec, sessionToken) {
        dvrVodChatActive = true;
        dvrVodChatVideoId = String(videoId);
        dvrVodChatChannel = channel;
        dvrVodChatQueue = [];
        dvrVodPanelIrcQueue = [];
        dvrVodChatNextCursor = '';
        dvrVodChatHasNextPage = false;
        dvrVodChatFetchInFlight = true;

        var viewerOffsetSec = EXP_VOD_LIVE_VIEWER_LATENCY_MS / 1000;
        var targetCommentSec = Math.max(0, targetMediaSec + viewerOffsetSec);
        var initialReqOffset = Math.max(0, Math.floor(targetCommentSec - 25));
        dvrVodChatLastReqOffsetSec = initialReqOffset;
        dvrVodChatLastMaxOffsetSec = initialReqOffset;

        dvrVodPanelEnsure();
        dvrVodPanelClear(tt('Chargement du tchat VOD…', 'Loading VOD chat…'));
        dvrVodPanelSetStatus(tt('Chargement…', 'Loading…'), targetMediaSec);
        dvrReplayChatHasCustomView = true;
        expVodStartChatFlushTimer();

        dvrFetchVodCommentsPage(
            videoId,
            { offsetSec: initialReqOffset },
            sessionToken,
            function (commentsObj, reqUsed) {
                dvrVodChatFetchInFlight = false;
                if (sessionToken !== dvrVodChatSessionToken || !dvrVodChatActive) return;
                if (!commentsObj || !Array.isArray(commentsObj.edges) || !commentsObj.edges.length) {
                    // Aucun commentaire VOD indexé à cet instant (ex. tout début de live ou < 10 s du direct) :
                    // bascule sur l'historique IRC live local dans le même panneau Tchat VOD.
                    if (expVodLiveIrcHistory.length > 0 && expVodLiveIrcChannel === channel) {
                        var seeded = dvrSeedPanelFromLiveIrcHistory(channel, expVodEffectiveChatTargetWallMs(Date.now()), true);
                        if (seeded) {
                            expVodSyncChatLatencyBadge();
                            return;
                        }
                    }
                    dvrVodPanelClear(tt('Aucun message VOD à cet instant.', 'No VOD messages at this timestamp.'));
                    dvrVodPanelSetStatus(tt('Synchronisé', 'Synced'), targetMediaSec);
                    expVodSyncChatLatencyBadge();
                    return;
                }

                var vodEntry = dvrVodCache[channel];
                var roomId = (vodEntry && vodEntry.channelId) ? String(vodEntry.channelId) : '';
                var vodZeroMs = dvrVodZeroUtcMs(Date.now());
                var parsed = dvrConvertGqlEdgesToItems(commentsObj.edges, channel, roomId, vodZeroMs);

                var curMediaNow = dvrVideo ? (Number(dvrVideo.currentTime) || targetMediaSec) : targetMediaSec;
                var nowCommentTarget = Math.max(0, curMediaNow + viewerOffsetSec);

                var ctxBatch = [];
                var futureBatch = [];
                for (var i = 0; i < parsed.items.length; i++) {
                    var it = parsed.items[i];
                    if (it.id && dvrVodChatSeenIds[it.id]) continue;
                    if (it.smoothOffsetSec <= nowCommentTarget) {
                        ctxBatch.push(it);
                    } else {
                        dvrVodChatMarkSeen(it.id);
                        futureBatch.push(it);
                    }
                }

                if (ctxBatch.length > DVR_VOD_CHAT_CONTEXT_COUNT) {
                    ctxBatch = ctxBatch.slice(ctxBatch.length - DVR_VOD_CHAT_CONTEXT_COUNT);
                }
                if (ctxBatch.length) {
                    var ctxMsgs = [];
                    for (var c = 0; c < ctxBatch.length; c++) {
                        dvrVodChatMarkSeen(ctxBatch[c].id);
                        if (ctxBatch[c].msgData) ctxMsgs.push(ctxBatch[c].msgData);
                    }
                    if (ctxMsgs.length) {
                        dvrVodPanelClear('');
                        dvrVodPanelAppendMessages(ctxMsgs);
                    }
                } else {
                    dvrVodPanelClear(tt('En attente des prochains messages VOD…', 'Waiting for upcoming VOD chat…'));
                }

                for (var u = 0; u < futureBatch.length; u++) {
                    dvrVodChatQueue.push(futureBatch[u]);
                }

                var hasNext = Boolean(commentsObj.pageInfo && commentsObj.pageInfo.hasNextPage);
                dvrVodChatNextCursor = parsed.lastCursor || '';
                dvrVodChatHasNextPage = hasNext;
                if (parsed.maxOffsetSec > dvrVodChatLastMaxOffsetSec) {
                    dvrVodChatLastMaxOffsetSec = parsed.maxOffsetSec;
                }
                dvrVodPanelSetStatus(
                    dvrVideo && dvrVideo.paused ? tt('En pause', 'Paused') : tt('Synchronisé', 'Synced'),
                    curMediaNow
                );

                // Sur un gros tchat (> 3 msg/s), une page partie à T-25 s peut finir avant T :
                // on saute directement à T en une seule requête plutôt que de paginer pas à pas.
                if (!futureBatch.length && hasNext && parsed.maxOffsetSec >= 0 && parsed.maxOffsetSec < (nowCommentTarget - 1)) {
                    var directOff = Math.max(reqUsed + 1, Math.floor(nowCommentTarget));
                    dvrVodChatNextCursor = '';
                    dvrVodChatLastReqOffsetSec = directOff;
                    dvrVodChatLastMaxOffsetSec = directOff;
                    dvrVodChatPrefetchNext(sessionToken, directOff);
                }
                expVodSyncChatLatencyBadge();
            }
        );
    }

    function dvrVodChatPrefetchNext(sessionToken, explicitOffsetSec) {
        if (!dvrVodChatActive || dvrVodChatFetchInFlight || !dvrVodChatVideoId) return;
        var vodZeroMs = dvrVodZeroUtcMs(Date.now());
        if (
            vodZeroMs > 0 &&
            dvrVodChatLastMaxOffsetSec > 0 &&
            expVodLiveIrcHistory.length > 0 &&
            expVodLiveIrcChannel === dvrVodChatChannel &&
            (vodZeroMs + dvrVodChatLastMaxOffsetSec * 1000) >= (expVodLiveIrcHistory[0].tmiSentTs + 2000)
        ) {
            // Jonction atteinte avec le tampon IRC live local : transfert fluide sans doublon.
            dvrVodChatHasNextPage = false;
            dvrVodChatNextCursor = '';
            var handoffWallMs = vodZeroMs + dvrVodChatLastMaxOffsetSec * 1000;
            var existingIds = Object.create(null);
            for (var q = 0; q < dvrVodPanelIrcQueue.length; q++) {
                if (dvrVodPanelIrcQueue[q].id) existingIds[dvrVodPanelIrcQueue[q].id] = 1;
            }
            for (var h = 0; h < expVodLiveIrcHistory.length; h++) {
                var hr = expVodLiveIrcHistory[h];
                if (hr.channel === dvrVodChatChannel && hr.tmiSentTs >= handoffWallMs - 2000) {
                    if (hr.id && (dvrVodChatSeenIds[hr.id] || existingIds[hr.id])) continue;
                    var parsedIrc = dvrParseIrcLineToMsg(hr.line, hr.tmiSentTs, vodZeroMs);
                    if (!parsedIrc) continue;
                    if (hr.id) existingIds[hr.id] = 1;
                    dvrVodPanelIrcQueue.push({
                        id: hr.id || parsedIrc.id,
                        channel: hr.channel,
                        tmiSentTs: hr.tmiSentTs,
                        msgData: parsedIrc
                    });
                }
            }
            dvrVodPanelIrcQueue.sort(function (a, b) { return (a.tmiSentTs || 0) - (b.tmiSentTs || 0); });
            return;
        }

        dvrVodChatFetchInFlight = true;
        var nextFallbackOff = typeof explicitOffsetSec === 'number'
            ? explicitOffsetSec
            : Math.max(dvrVodChatLastReqOffsetSec + 1, Math.floor(dvrVodChatLastMaxOffsetSec));
        var reqOpts = (typeof explicitOffsetSec === 'number' || !dvrVodChatNextCursor || dvrVodChatDisableCursor)
            ? { offsetSec: nextFallbackOff }
            : { cursor: dvrVodChatNextCursor, offsetSec: nextFallbackOff };
        dvrVodChatLastReqOffsetSec = nextFallbackOff;

        dvrFetchVodCommentsPage(
            dvrVodChatVideoId,
            reqOpts,
            sessionToken,
            function (commentsObj) {
                dvrVodChatFetchInFlight = false;
                if (sessionToken !== dvrVodChatSessionToken || !dvrVodChatActive) return;
                if (!commentsObj || !Array.isArray(commentsObj.edges)) {
                    dvrVodChatHasNextPage = false;
                    return;
                }
                var vodEntry = dvrVodCache[dvrVodChatChannel];
                var roomId = (vodEntry && vodEntry.channelId) ? String(vodEntry.channelId) : '';
                var zMs = dvrVodZeroUtcMs(Date.now());
                var parsed = dvrConvertGqlEdgesToItems(commentsObj.edges, dvrVodChatChannel, roomId, zMs);

                for (var i = 0; i < parsed.items.length; i++) {
                    var it = parsed.items[i];
                    if (it.id && dvrVodChatSeenIds[it.id]) continue;
                    dvrVodChatMarkSeen(it.id);
                    dvrVodChatQueue.push(it);
                }
                if (dvrVodChatQueue.length > DVR_VOD_CHAT_QUEUE_MAX) {
                    dvrVodChatQueue.splice(0, dvrVodChatQueue.length - DVR_VOD_CHAT_QUEUE_MAX);
                }
                dvrVodChatNextCursor = parsed.lastCursor || '';
                dvrVodChatHasNextPage = Boolean(commentsObj.pageInfo && commentsObj.pageInfo.hasNextPage);
                if (parsed.maxOffsetSec > dvrVodChatLastMaxOffsetSec) {
                    dvrVodChatLastMaxOffsetSec = parsed.maxOffsetSec;
                }
            }
        );
    }

    function dvrVodChatFlushDue(now, curCh) {
        if (!dvrVideo) return;
        if (curCh && dvrVodChatChannel && curCh !== dvrVodChatChannel) {
            dvrVodChatReset();
            dvrVodPanelClose();
            return;
        }
        var curMediaSec = Number(dvrVideo.currentTime) || 0;
        if (dvrVodPanelEl) {
            dvrVodPanelSetStatus(
                dvrVideo.paused
                    ? tt('En pause', 'Paused')
                    : (dvrVodChatFetchInFlight && !dvrVodChatQueue.length && !dvrVodPanelIrcQueue.length
                        ? tt('Chargement…', 'Loading…')
                        : tt('Synchronisé', 'Synced')),
                curMediaSec
            );
        }
        if (dvrVideo.paused) return;

        var viewerOffsetSec = EXP_VOD_LIVE_VIEWER_LATENCY_MS / 1000;
        var nowCommentSec = Math.max(0, curMediaSec + viewerOffsetSec);
        if (dvrVodChatActive && dvrVodChatQueue.length) {
            var dueMsgs = [];
            var keep = [];
            for (var i = 0; i < dvrVodChatQueue.length; i++) {
                var item = dvrVodChatQueue[i];
                if (item.smoothOffsetSec <= nowCommentSec + 0.08) {
                    if (item.msgData) dueMsgs.push(item.msgData);
                } else {
                    keep.push(item);
                }
            }
            dvrVodChatQueue = keep;
            if (dueMsgs.length) {
                dvrVodPanelAppendMessages(dueMsgs);
            }
        }

        if (dvrVodPanelIrcQueue.length) {
            var targetWallMs = expVodEffectiveChatTargetWallMs(now);
            var dueIrcMsgs = [];
            var keepIrc = [];
            for (var j = 0; j < dvrVodPanelIrcQueue.length; j++) {
                var qItem = dvrVodPanelIrcQueue[j];
                if (curCh && qItem.channel && qItem.channel !== curCh) continue;
                if (targetWallMs > 0 && qItem.tmiSentTs <= targetWallMs + 80) {
                    if (qItem.id && dvrVodChatSeenIds[qItem.id]) continue;
                    if (qItem.id) dvrVodChatMarkSeen(qItem.id);
                    if (qItem.msgData) dueIrcMsgs.push(qItem.msgData);
                } else {
                    keepIrc.push(qItem);
                }
            }
            dvrVodPanelIrcQueue = keepIrc;
            if (dueIrcMsgs.length) {
                dvrVodPanelAppendMessages(dueIrcMsgs);
            }
        }

        if (dvrVodChatActive && !dvrVodChatFetchInFlight) {
            var rate = (dvrVideo.playbackRate && dvrVideo.playbackRate > 1) ? dvrVideo.playbackRate : 1;
            var runwaySec = dvrVodChatLastMaxOffsetSec - nowCommentSec;
            if (dvrVodChatHasNextPage && (dvrVodChatQueue.length < 15 || runwaySec < (DVR_VOD_CHAT_PREFETCH_AHEAD_SEC * rate))) {
                dvrVodChatPrefetchNext(dvrVodChatSessionToken);
            } else if (
                !dvrVodChatHasNextPage &&
                !dvrStreamEnded() &&
                runwaySec <= 2 &&
                (now - dvrVodChatTailPollAt) >= 8000
            ) {
                var vodZeroMs = dvrVodZeroUtcMs(now);
                var coveredByLive = Boolean(
                    vodZeroMs > 0 &&
                    expVodLiveIrcHistory.length > 0 &&
                    expVodLiveIrcChannel === dvrVodChatChannel &&
                    expVodLiveIrcHistory[0].tmiSentTs <= (vodZeroMs + nowCommentSec * 1000 + 2000)
                );
                if (!coveredByLive) {
                    dvrVodChatTailPollAt = now;
                    dvrVodChatPrefetchNext(
                        dvrVodChatSessionToken,
                        Math.max(0, Math.floor(dvrVodChatLastMaxOffsetSec))
                    );
                }
            }
        }
    }

    function dvrSyncReplayChatNow() {
        if (dvrReplayChatDebounceTimer) {
            clearTimeout(dvrReplayChatDebounceTimer);
            dvrReplayChatDebounceTimer = null;
        }
        if (!dvrIsActiveReplay()) {
            return;
        }
        if (dvrSwitching || (typeof dvrScrubbing !== 'undefined' && dvrScrubbing)) {
            dvrScheduleReplayChatSync('wait');
            return;
        }
        var curCh = (dvrChannelInUse || getTestChannel() || '').toLowerCase();
        if (!curCh) return;
        var curSec = Number(dvrVideo.currentTime) || 0;

        // En mode Bloqueur de pub (Experimental) au bord normal de la VOD (~25-30 s),
        // le flux IRC live différé gère déjà le tchat sans aucun besoin de panneau superposé.
        if (expVodAdblockOn() && !expVodIsRewoundFromVodEdge() && !dvrVodChatActive && !dvrReplayChatHasCustomView) {
            dvrReplayChatWasActive = true;
            dvrReplayChatLastChannel = curCh;
            dvrReplayChatLastMediaSec = curSec;
            return;
        }

        var prevSec = dvrReplayChatLastMediaSec;
        var wasActive = dvrReplayChatWasActive && dvrReplayChatLastChannel === curCh;
        var deltaSec = (wasActive && prevSec >= 0) ? (curSec - prevSec) : -999999;
        if (wasActive && deltaSec >= -3.5 && deltaSec <= 14 && dvrVodPanelEl && dvrVodPanelEl.isConnected) {
            dvrReplayChatLastMediaSec = curSec;
            return;
        }

        dvrReplayChatWasActive = true;
        dvrReplayChatLastChannel = curCh;
        dvrReplayChatLastMediaSec = curSec;
        dvrReplayChatPendingSocket = false;

        var now = Date.now();
        var targetWallMs = expVodEffectiveChatTargetWallMs(now);

        dvrVodChatReset();
        dvrVodPanelIrcQueue = [];
        var sessionToken = dvrVodChatSessionToken;

        // Priorité 1 (façon XtraPlus) : vrais commentaires VOD via VideoCommentsByOffsetOrCursor
        // (aucune dépendance à la WebSocket irc-ws : fonctionne sur -30 s, -2 h et en fin de live !).
        if (dvrSourceKind === 'vod') {
            var vodId = dvrNumericVodIdFor(curCh);
            if (vodId) {
                dvrStartVodCommentsStream(curCh, vodId, curSec, sessionToken);
                return;
            }
            var rawEntry = dvrVodCache[curCh];
            if (rawEntry && rawEntry.id && /^cf_/.test(String(rawEntry.id))) {
                dvrTryRefreshArchiveVodId(curCh, sessionToken, curSec);
            }
        }

        // Priorité 2 (mémoire RAM ou chaîne sans VOD numérique) : historique IRC local dans le panneau Tchat VOD.
        dvrVodPanelEnsure();
        dvrReplayChatHasCustomView = true;
        if (expVodLiveIrcHistory.length > 0 && expVodLiveIrcChannel === curCh) {
            dvrSeedPanelFromLiveIrcHistory(curCh, targetWallMs, true);
        } else {
            dvrVodPanelClear(tt('En attente des messages VOD…', 'Waiting for VOD chat…'));
            dvrVodPanelSetStatus(tt('Synchronisé', 'Synced'), curSec);
            expVodStartChatFlushTimer();
        }
        expVodSyncChatLatencyBadge();
    }

    function dvrScheduleReplayChatSync() {
        if (dvrReplayChatDebounceTimer) {
            clearTimeout(dvrReplayChatDebounceTimer);
        }
        dvrReplayChatDebounceTimer = setTimeout(dvrSyncReplayChatNow, 200);
    }

    function dvrOnSnapToVodEdgeChat(prevMediaSec, idealMediaSec) {
        if (dvrReplayChatDebounceTimer) {
            clearTimeout(dvrReplayChatDebounceTimer);
            dvrReplayChatDebounceTimer = null;
        }
        var jumpedFar = (idealMediaSec - prevMediaSec) > 14;
        var hadCustomReplay = dvrVodChatActive || dvrReplayChatHasCustomView || !!dvrVodPanelEl;
        dvrVodChatReset();
        dvrVodPanelClose();
        dvrRestoreHiddenChatRows();
        dvrReplayChatHasCustomView = false;
        dvrReplayChatWasActive = true;
        dvrReplayChatLastMediaSec = idealMediaSec;
        if (hadCustomReplay || jumpedFar) {
            expVodChatQueue = [];
        }
        expVodSyncChatLatencyBadge();
    }

    function dvrOnReturnToLiveChat(isClosing) {
        if (dvrReplayChatDebounceTimer) {
            clearTimeout(dvrReplayChatDebounceTimer);
            dvrReplayChatDebounceTimer = null;
        }
        dvrVodChatReset();
        dvrVodPanelClose();
        dvrRestoreHiddenChatRows();
        dvrReplayChatHasCustomView = false;
        dvrReplayChatWasActive = false;
        dvrReplayChatLastMediaSec = -1;
        dvrReplayChatPendingSocket = false;
        expVodRemoveChatLatencyBadge();

        if (expVodChatQueue.length && !isClosing) {
            expVodFlushChatTick();
        } else {
            expVodChatQueue = [];
            expVodStopChatFlushTimer();
        }
    }

    function dvrTickReplayChatSync() {
        if (!dvrIsActiveReplay()) {
            if (dvrReplayChatWasActive || dvrVodChatActive || (dvrVodPanelEl && dvrVodPanelEl.isConnected)) {
                dvrOnReturnToLiveChat(false);
            }
            return;
        }
        expVodSyncChatLatencyBadge();
        if (dvrSwitching || (typeof dvrScrubbing !== 'undefined' && dvrScrubbing)) {
            return;
        }
        if (dvrReplayChatDebounceTimer) {
            return;
        }
        var curCh = (dvrChannelInUse || getTestChannel() || '').toLowerCase();
        var curSec = Number(dvrVideo.currentTime) || 0;
        if (!dvrReplayChatWasActive || (curCh && dvrReplayChatLastChannel && curCh !== dvrReplayChatLastChannel)) {
            if (!expVodAdblockOn() || expVodIsRewoundFromVodEdge()) {
                dvrScheduleReplayChatSync('enter');
            } else {
                dvrReplayChatWasActive = true;
                dvrReplayChatLastChannel = curCh;
                dvrReplayChatLastMediaSec = curSec;
            }
            return;
        }
        if ((!expVodAdblockOn() || expVodIsRewoundFromVodEdge()) && (!dvrVodPanelEl || !dvrVodPanelEl.isConnected)) {
            dvrScheduleReplayChatSync('remount');
            return;
        }
        if (dvrReplayChatLastMediaSec >= 0) {
            var delta = curSec - dvrReplayChatLastMediaSec;
            if (delta < -3.5 || delta > 14) {
                dvrScheduleReplayChatSync('jump');
                return;
            }
        }
        dvrReplayChatLastMediaSec = curSec;
    }

    function expVodStartChatFlushTimer() {
        if (!expVodChatVisBound && typeof document !== 'undefined' && document && typeof document.addEventListener === 'function') {
            expVodChatVisBound = true;
            document.addEventListener('visibilitychange', function () {
                if (!document.hidden && (expVodChatQueue.length || dvrVodChatActive)) {
                    expVodFlushChatTick();
                }
            });
        }
        if (expVodChatFlushTimer) return;
        expVodChatFlushTimer = setInterval(expVodFlushChatTick, 80);
    }

    function expVodStopChatFlushTimer() {
        if (expVodChatFlushTimer) {
            clearInterval(expVodChatFlushTimer);
            expVodChatFlushTimer = null;
        }
    }

    function expVodFilterIncomingIrc(ev, rawText) {
        if (typeof rawText !== 'string' || !rawText) return rawText;
        var ws = expVodGetActiveIrcSocket(
            ev && (ev.__tp9Ws || (ev.target && typeof ev.target.dispatchEvent === 'function' ? ev.target : null))
        );
        if (!ws || ws.readyState !== 1) {
            return rawText;
        }
        expVodObserveIncomingIrcEvent(ws, ev, rawText);
        var lines = rawText.split('\r\n');
        var immediate = [];
        var queuedAny = false;
        var now = Date.now();
        var selfLogin = expVodGetSelfLogin();
        var targetWallMs = expVodEffectiveChatTargetWallMs(now);
        var fallbackDelayMs = expVodEffectiveChatDelayMs(now, targetWallMs);

        for (var i = 0; i < lines.length; i++) {
            var ln = lines[i];
            if (!ln) continue;
            var cmdMatch = ln.match(/\s(PRIVMSG|USERNOTICE|CLEARCHAT|CLEARMSG)\s+#([a-z0-9_]+)/i);
            if (!cmdMatch) {
                immediate.push(ln);
                continue;
            }
            var cmd = cmdMatch[1].toUpperCase();
            var msgCh = cmdMatch[2].toLowerCase();
            if (cmd === 'PRIVMSG' && selfLogin) {
                var senderMatch = ln.match(/(?:^|\s):([a-z0-9_]+)![a-z0-9_]+@/i);
                if (senderMatch && senderMatch[1].toLowerCase() === selfLogin) {
                    immediate.push(ln);
                    continue;
                }
            }
            var ts = 0;
            var tsMatch = ln.match(/(?:^@|;)tmi-sent-ts=(\d+)/);
            if (tsMatch && tsMatch[1]) {
                ts = parseInt(tsMatch[1], 10) || 0;
                if (ts > 0 && !/(?:^@|;)historical=1(?:;|\s)/.test(ln)) {
                    var offsetChanged = expVodUpdateServerClockFromTs(ts, now);
                    if (offsetChanged || !(targetWallMs > 0)) {
                        targetWallMs = expVodEffectiveChatTargetWallMs(now);
                        fallbackDelayMs = expVodEffectiveChatDelayMs(now, targetWallMs);
                    }
                }
            }
            var msgId = expVodExtractIrcMsgId(ln);
            if (!dvrVideo.paused && ts > 0 && targetWallMs > 0 && ts <= targetWallMs + 80) {
                if (msgId && dvrVodChatSeenIds[msgId]) {
                    queuedAny = true;
                    continue;
                }
                if (msgId) dvrVodChatMarkSeen(msgId);
                immediate.push(ln);
                continue;
            }
            expVodChatQueue.push({
                ws: ws,
                id: msgId,
                channel: msgCh,
                line: ln,
                tmiSentTs: ts,
                fallbackDueAt: now + fallbackDelayMs
            });
            queuedAny = true;
        }

        if (expVodChatQueue.length > EXP_VOD_CHAT_QUEUE_MAX) {
            expVodChatQueue.splice(0, expVodChatQueue.length - EXP_VOD_CHAT_QUEUE_MAX);
        }
        if (queuedAny) {
            expVodStartChatFlushTimer();
        }
        if (!queuedAny) {
            return rawText;
        }
        if (!immediate.length) {
            return '';
        }
        return immediate.join('\r\n') + '\r\n';
    }

    function expVodDispatchQueuedIrcBatches(items) {
        if (!items || !items.length) return;
        var groups = [];
        for (var i = 0; i < items.length; i++) {
            var it = items[i];
            if (!it.ws || it.ws.readyState !== 1) continue;
            var found = null;
            for (var g = 0; g < groups.length; g++) {
                if (groups[g].ws === it.ws) {
                    found = groups[g];
                    break;
                }
            }
            if (!found) {
                found = { ws: it.ws, lines: [] };
                groups.push(found);
            }
            found.lines.push(it.line);
        }
        for (var b = 0; b < groups.length; b++) {
            try {
                var payload = groups[b].lines.join('\r\n') + '\r\n';
                var synEv = new MessageEvent('message', { data: payload });
                synEv.__tp9SyntheticReplay = true;
                synEv.__tp9Ws = groups[b].ws;
                groups[b].ws.dispatchEvent(synEv);
            } catch (eDisp) {}
        }
    }

    function expVodFlushChatTick() {
        var now = Date.now();
        var curCh = (dvrChannelInUse || getTestChannel() || '').toLowerCase();
        var panelActive = Boolean(dvrVodChatActive || dvrVodPanelIrcQueue.length || (dvrVodPanelEl && dvrVodPanelEl.isConnected));
        if (panelActive) {
            dvrVodChatFlushDue(now, curCh);
        }
        if (!expVodChatQueue.length) {
            if (!expVodShouldDelayChat() && !panelActive) {
                expVodStopChatFlushTimer();
            }
            return;
        }
        if (!expVodShouldDelayChat()) {
            var sameChTail = [];
            for (var k = 0; k < expVodChatQueue.length; k++) {
                if (curCh && expVodChatQueue[k].channel === curCh) {
                    sameChTail.push(expVodChatQueue[k]);
                }
            }
            expVodChatQueue.length = 0;
            if (!panelActive) {
                expVodStopChatFlushTimer();
            }
            if (sameChTail.length > 25) {
                sameChTail = sameChTail.slice(sameChTail.length - 25);
            }
            expVodDispatchQueuedIrcBatches(sameChTail);
            return;
        }
        if (dvrVideo && dvrVideo.paused) {
            return;
        }
        var targetWallMs = expVodEffectiveChatTargetWallMs(now);
        var due = [];
        var keep = [];
        for (var i = 0; i < expVodChatQueue.length; i++) {
            var item = expVodChatQueue[i];
            if (!item.ws || item.ws.readyState !== 1 || (curCh && item.channel && item.channel !== curCh)) {
                continue;
            }
            var isDue = (targetWallMs > 0 && item.tmiSentTs > 0)
                ? (item.tmiSentTs <= targetWallMs)
                : (now >= item.fallbackDueAt);
            if (isDue) {
                if (item.id && dvrVodChatSeenIds[item.id]) {
                    continue;
                }
                if (item.id) dvrVodChatMarkSeen(item.id);
                due.push(item);
            } else {
                keep.push(item);
            }
        }
        expVodChatQueue = keep;
        if (due.length) {
            expVodDispatchQueuedIrcBatches(due);
        }
    }

    // ---- Synchronisation des Raids (~30 s de délai VOD) ----
    function expVodCancelPendingRaid() {
        if (!expVodPendingRaid) return;
        if (expVodPendingRaid.timer) {
            clearInterval(expVodPendingRaid.timer);
        }
        if (expVodPendingRaid.bannerEl) {
            try { expVodPendingRaid.bannerEl.remove(); } catch (eRm) {}
        }
        expVodPendingRaid = null;
    }

    function expVodExecuteRaidRedirect(raidObj) {
        var targetHref = raidObj && raidObj.targetHref;
        var originCh = raidObj && raidObj.originChannel;
        expVodCancelPendingRaid();
        if (!targetHref) return;
        if (originCh && getTestChannel() && getTestChannel() !== originCh) {
            return;
        }
        expVodBypassRaidHook = true;
        try {
            window.location.assign(targetHref);
        } catch (eNav) {}
        setTimeout(function () {
            expVodBypassRaidHook = false;
        }, 1000);
    }

    function expVodRenderRaidBanner() {
        if (!expVodPendingRaid) return;
        var remSec = Math.max(0, Math.ceil((expVodPendingRaid.dueAt - Date.now()) / 1000));
        var el = expVodPendingRaid.bannerEl;
        if (!el) {
            el = document.createElement('div');
            el.id = 'tp9-exp-raid-banner';
            el.style.cssText =
                'position:fixed;top:64px;right:18px;z-index:2147483640;display:flex;align-items:center;gap:10px;' +
                'padding:9px 13px;border-radius:10px;background:rgba(14,14,18,.94);' +
                'border:1px solid rgba(145,71,255,.55);box-shadow:0 8px 24px rgba(0,0,0,.55);' +
                'color:#efeff1;font:600 12px Inter,Roobert,"Helvetica Neue",Arial,sans-serif;backdrop-filter:blur(8px);';
            el.innerHTML =
                '<span class="tp9-exp-raid-txt"></span>' +
                '<button type="button" class="tp9-exp-raid-now" style="padding:4px 9px;border-radius:6px;border:0;background:#9147ff;color:#fff;font-size:11px;font-weight:700;cursor:pointer;"></button>' +
                '<button type="button" class="tp9-exp-raid-stay" style="padding:4px 8px;border-radius:6px;border:1px solid rgba(255,255,255,.2);background:transparent;color:#adadb8;font-size:11px;font-weight:600;cursor:pointer;"></button>';
            el.querySelector('.tp9-exp-raid-now').addEventListener('click', function () {
                if (expVodPendingRaid) expVodExecuteRaidRedirect(expVodPendingRaid);
            });
            el.querySelector('.tp9-exp-raid-stay').addEventListener('click', function () {
                logEvent('info', '🛑 Raid différé annulé par l\'utilisateur');
                expVodCancelPendingRaid();
            });
            (document.fullscreenElement || document.body || document.documentElement).appendChild(el);
            expVodPendingRaid.bannerEl = el;
        }
        var txtEl = el.querySelector('.tp9-exp-raid-txt');
        var nowBtn = el.querySelector('.tp9-exp-raid-now');
        var stayBtn = el.querySelector('.tp9-exp-raid-stay');
        if (txtEl) {
            txtEl.textContent = tt(
                '🚀 Raid vers ' + expVodPendingRaid.targetChannel + ' dans ' + remSec + ' s (synchro VOD)',
                '🚀 Raiding ' + expVodPendingRaid.targetChannel + ' in ' + remSec + 's (VOD sync)'
            );
        }
        if (nowBtn) nowBtn.textContent = tt('Suivre', 'Join now');
        if (stayBtn) stayBtn.textContent = tt('Rester', 'Stay');
    }

    function expVodStartDelayedRaid(originChannel, targetChannel, targetHref, delaySec) {
        if (expVodPendingRaid && expVodPendingRaid.targetChannel === targetChannel) {
            return;
        }
        expVodCancelPendingRaid();
        logEvent(
            'info',
            '🚀 Raid vers ' + targetChannel + ' retardé de ' + delaySec +
            ' s pour laisser la fin du live en VOD se terminer'
        );
        expVodPendingRaid = {
            originChannel: originChannel,
            targetChannel: targetChannel,
            targetHref: targetHref,
            dueAt: Date.now() + delaySec * 1000,
            bannerEl: null,
            timer: null
        };
        expVodRenderRaidBanner();
        expVodPendingRaid.timer = setInterval(function () {
            if (!expVodPendingRaid) return;
            if (pageConfig.antiRaid || (getTestChannel() && getTestChannel() !== expVodPendingRaid.originChannel)) {
                expVodCancelPendingRaid();
                return;
            }
            if (Date.now() >= expVodPendingRaid.dueAt) {
                expVodExecuteRaidRedirect(expVodPendingRaid);
                return;
            }
            expVodRenderRaidBanner();
        }, 500);
    }

    function expVodTryInterceptRaidUrl(rawUrl) {
        if (expVodBypassRaidHook || !rawUrl || !expVodIsPlayingVod() || pageConfig.antiRaid) {
            return false;
        }
        try {
            var parsed = new URL(String(rawUrl), window.location.origin);
            if (parsed.origin !== window.location.origin) return false;
            if (!/[?&]referrer=raid\b/i.test(parsed.search || '')) return false;
            var m = (parsed.pathname || '').match(/^\/([a-z0-9_]{2,30})\/?$/i);
            if (!m || !m[1]) return false;
            var targetCh = m[1].toLowerCase();
            var originCh = getTestChannel();
            if (!originCh || targetCh === originCh) return false;
            var nowRaid = Date.now();
            var vodWallRaid = expVodCurrentPlayheadWallMs(nowRaid);
            var serverNowRaid = expVodHasServerClockOffset ? (nowRaid + expVodServerClockOffsetMs) : nowRaid;
            var rawRaidLagSec = vodWallRaid > 0
                ? ((serverNowRaid - vodWallRaid) / 1000)
                : (dvrCurrentOffset() || expVodCurrentEdgeOffset());
            var delaySec = Math.max(4, Math.min(120, Math.round(rawRaidLagSec)));
            expVodStartDelayedRaid(originCh, targetCh, parsed.href, delaySec);
            return true;
        } catch (eRaid) {
            return false;
        }
    }

    function expVodInstallRaidSyncHook() {
        // L'interception pushState/replaceState est unifiée dans hookHistoryForNavigation()
        expVodRaidHookInstalled = true;
    }

    // ---- Masquage auto du HUD lecteur, Badge latence en bas du tchat & Rideau anti-direct ----
    function expVodFindVideoPlayerEl() {
        if (typeof dvrOverlay !== 'undefined' && dvrOverlay && typeof dvrOverlay.closest === 'function') {
            var p = dvrOverlay.closest('.video-player');
            if (p) return p;
        }
        if (typeof document !== 'undefined' && typeof document.querySelector === 'function') {
            return document.querySelector('.video-player');
        }
        return null;
    }

    function expVodClearHudIdle() {
        var player = expVodFindVideoPlayerEl();
        if (player && player.classList && player.classList.contains('tp9-exp-hud-idle')) {
            player.classList.remove('tp9-exp-hud-idle');
        }
    }

    function expVodScheduleHudIdleCheck(delayMs) {
        if (expVodHudIdleTimer) {
            clearTimeout(expVodHudIdleTimer);
            expVodHudIdleTimer = null;
        }
        if (typeof setTimeout !== 'function') {
            return;
        }
        expVodHudIdleTimer = setTimeout(function () {
            expVodHudIdleTimer = null;
            expVodSyncHudIdle();
        }, Math.max(20, delayMs || 0));
        if (expVodHudIdleTimer && typeof expVodHudIdleTimer.unref === 'function') {
            expVodHudIdleTimer.unref();
        }
    }

    function expVodSyncHudIdle() {
        var player = expVodFindVideoPlayerEl();
        if (!player || !player.classList) {
            return;
        }
        var now = Date.now();
        var onExpVodMode = expVodIsPlayingVod();
        var onVaftHudGuard = Boolean(
            !onExpVodMode &&
            !scriptIsOff() &&
            !(typeof isUserExplicitlyPausedLive === 'function' && isUserExplicitlyPausedLive()) &&
            (
                (typeof spAutoplayActive !== 'undefined' && spAutoplayActive && typeof spAutoplayVisible !== 'undefined' && spAutoplayVisible && typeof spAutoplayVideo !== 'undefined' && spAutoplayVideo && !spAutoplayVideo.paused) ||
                (typeof spLastAdEndedAt !== 'undefined' && spLastAdEndedAt > 0 && (now - spLastAdEndedAt) < 15000)
            )
        );
        var keepAwake = Boolean(
            (!onExpVodMode && !onVaftHudGuard) ||
            (onExpVodMode && (!dvrVideo || dvrVideo.paused || dvrSwitching || expVodIsStartupGateActive())) ||
            (typeof dvrScrubbing !== 'undefined' && dvrScrubbing) ||
            (typeof dvrFbVolDragging !== 'undefined' && dvrFbVolDragging) ||
            (typeof dvrNativeSliderDragging !== 'undefined' && dvrNativeSliderDragging) ||
            (typeof dvrMenusOpen === 'function' && dvrMenusOpen()) ||
            (typeof dvrTwitchQualityOpen === 'function' && dvrTwitchQualityOpen()) ||
            (typeof dvrPlayerMenuOpen === 'function' && dvrPlayerMenuOpen(player))
        );
        if (keepAwake) {
            if (player.classList.contains('tp9-exp-hud-idle')) {
                player.classList.remove('tp9-exp-hud-idle');
            }
            return;
        }
        var shouldIdle = expVodPointerInPlayer
            ? ((now - expVodLastHudWakeAt) >= (expVodHoveringControls ? 3200 : 2400))
            : (!expVodLastKeyWakeAt || (now - expVodLastKeyWakeAt) >= 1500);
        var wasIdle = player.classList.contains('tp9-exp-hud-idle');
        if (shouldIdle !== wasIdle) {
            player.classList.toggle('tp9-exp-hud-idle', shouldIdle);
            if (shouldIdle && typeof hideTooltip === 'function') {
                hideTooltip();
            }
        }
    }

    function expVodInstallHudIdleListeners() {
        if (expVodHudListenersBound || typeof document === 'undefined' || typeof document.addEventListener !== 'function') {
            return;
        }
        expVodHudListenersBound = true;
        document.addEventListener('mousemove', function (e) {
            if (!e) return;
            var cx = Number(e.clientX);
            var cy = Number(e.clientY);
            if (isFinite(cx) && isFinite(cy)) {
                if (Math.abs(cx - expVodLastClientX) < 1 && Math.abs(cy - expVodLastClientY) < 1) {
                    return;
                }
                expVodLastClientX = cx;
                expVodLastClientY = cy;
            }
            var t = e.target && e.target.nodeType === 1 ? e.target : (e.target && e.target.parentElement);
            var inPlayer = Boolean(t && t.closest && t.closest('.video-player'));
            var inControls = Boolean(
                inPlayer &&
                t.closest(
                    '[data-a-target="player-controls"], .player-controls, .top-bar, ' +
                    '.tp9dvr-native-bar, .tp9dvr-native-info, .tp9dvr-fallback, .tp9dvr-menu'
                )
            );
            var now = Date.now();
            if (inPlayer) {
                expVodPointerInPlayer = true;
                expVodHoveringControls = inControls;
                expVodLastHudWakeAt = now;
                expVodClearHudIdle();
                expVodScheduleHudIdleCheck(inControls ? 3220 : 2420);
            } else {
                if (expVodPointerInPlayer) {
                    expVodPointerLeftAt = now;
                }
                expVodPointerInPlayer = false;
                expVodHoveringControls = false;
                expVodLastKeyWakeAt = 0;
                expVodSyncHudIdle();
            }
        }, true);
        document.addEventListener('mouseout', function (e) {
            if (!e) return;
            var fromEl = e.target && e.target.nodeType === 1 ? e.target : (e.target && e.target.parentElement);
            if (fromEl && fromEl.isConnected === false) {
                return;
            }
            var toRaw = e.relatedTarget || e.toElement || null;
            var toEl = toRaw && toRaw.nodeType === 1 ? toRaw : (toRaw && toRaw.parentElement);
            var leftWindow = !toRaw;
            var leftPlayer = Boolean(
                fromEl &&
                fromEl.closest &&
                fromEl.closest('.video-player') &&
                (!toEl || !toEl.closest || !toEl.closest('.video-player, .tp9dvr-menu'))
            );
            if (leftWindow || leftPlayer) {
                expVodPointerInPlayer = false;
                expVodHoveringControls = false;
                expVodLastKeyWakeAt = 0;
                expVodPointerLeftAt = Date.now();
                expVodSyncHudIdle();
            }
        }, true);
        if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
            window.addEventListener('blur', function () {
                expVodPointerInPlayer = false;
                expVodHoveringControls = false;
                expVodLastKeyWakeAt = 0;
                expVodPointerLeftAt = Date.now();
                expVodSyncHudIdle();
            });
        }
        document.addEventListener('pointerdown', function (e) {
            var t = e && e.target && e.target.nodeType === 1 ? e.target : (e && e.target && e.target.parentElement);
            if (t && t.closest && t.closest('.video-player, .tp9dvr-menu')) {
                expVodPointerInPlayer = true;
                expVodLastHudWakeAt = Date.now();
                expVodClearHudIdle();
                expVodScheduleHudIdleCheck(3220);
            }
        }, true);
        document.addEventListener('wheel', function (e) {
            var t = e && e.target && e.target.nodeType === 1 ? e.target : (e && e.target && e.target.parentElement);
            if (t && t.closest && t.closest('.video-player')) {
                expVodPointerInPlayer = true;
                expVodLastHudWakeAt = Date.now();
                expVodClearHudIdle();
                expVodScheduleHudIdleCheck(2420);
            }
        }, { capture: true, passive: true });
        document.addEventListener('keydown', function (e) {
            var t = e && e.target;
            if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) {
                if (!t.classList || !t.classList.contains('tp9dvr-seek')) {
                    return;
                }
            }
            if (expVodIsPlayingVod()) {
                var nowKey = Date.now();
                expVodLastHudWakeAt = nowKey;
                expVodLastKeyWakeAt = nowKey;
                expVodClearHudIdle();
                expVodScheduleHudIdleCheck(expVodPointerInPlayer ? 2420 : 1520);
            }
        }, true);
    }

    function expVodRemoveChatLatencyBadge() {
        if (typeof document === 'undefined' || typeof document.getElementById !== 'function') {
            return;
        }
        var existing = document.getElementById('tp9-exp-chat-sync');
        if (existing) {
            try { existing.remove(); } catch (eRm) {}
        }
    }

    function expVodSyncChatLatencyBadge() {
        if (
            typeof document === 'undefined' ||
            typeof document.getElementById !== 'function' ||
            typeof document.querySelector !== 'function'
        ) {
            return;
        }
        if (!pageConfig.showVodChatSyncBadge || !expVodShouldDelayChat()) {
            expVodRemoveChatLatencyBadge();
            return;
        }
        var host = (typeof resolveChatInputAreaRoot === 'function' && resolveChatInputAreaRoot()) ||
            document.querySelector('.chat-input, [data-test-selector="chat-input-container"]');
        if (!host) {
            var inp = document.querySelector('.chat-input__textarea, [data-a-target="chat-input"]');
            if (inp) {
                host = (inp.closest && inp.closest('.chat-input')) || inp.parentElement;
            }
        }
        if (!host) {
            return;
        }
        var el = document.getElementById('tp9-exp-chat-sync');
        if (!el) {
            el = document.createElement('div');
            el.id = 'tp9-exp-chat-sync';
            el.setAttribute('data-tp9-tip-info', '');
            el.setAttribute(
                'data-tp9-tip',
                tt('Tchat synchronisé avec la VOD sans pub', 'Chat synced with ad-free VOD')
            );
            el.style.cssText =
                'display:flex;align-items:center;justify-content:space-between;gap:8px;' +
                'margin:0 10px 6px 10px;padding:4px 9px;border-radius:6px;' +
                'background:rgba(145,71,255,0.12);border:1px solid rgba(145,71,255,0.32);' +
                'color:#e9d5ff;font-size:11px;font-weight:600;line-height:1.3;user-select:none;';

            var leftSpan = document.createElement('span');
            leftSpan.style.cssText = 'display:inline-flex;align-items:center;gap:6px;min-width:0;';

            var dotSpan = document.createElement('span');
            dotSpan.className = 'tp9-exp-chat-sync-dot';
            dotSpan.style.cssText =
                'width:7px;height:7px;border-radius:50%;flex-shrink:0;' +
                'background:#a855f7;box-shadow:0 0 6px rgba(168,85,247,0.85);';

            var titleSpan = document.createElement('span');
            titleSpan.className = 'tp9-exp-chat-sync-label';
            titleSpan.style.cssText = 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
            var titleText = document.createTextNode('');
            titleSpan.appendChild(titleText);

            leftSpan.appendChild(dotSpan);
            leftSpan.appendChild(titleSpan);

            var rightSpan = document.createElement('span');
            rightSpan.className = 'tp9-exp-chat-sync-val';
            rightSpan.style.cssText =
                'padding:1px 7px;border-radius:999px;flex-shrink:0;' +
                'background:rgba(145,71,255,0.24);color:#f3e8ff;' +
                'font-size:10.5px;font-weight:700;font-variant-numeric:tabular-nums;';
            var rightText = document.createTextNode('');
            rightSpan.appendChild(rightText);

            el.appendChild(leftSpan);
            el.appendChild(rightSpan);
            el.__tp9Dot = dotSpan;
            el.__tp9RightSpan = rightSpan;
            el.__tp9TitleText = titleText;
            el.__tp9ValText = rightText;
            el.__tp9LastSig = '';

            var anonBadge = document.getElementById('tp9-anon-chat-badge');
            var refBefore = (anonBadge && anonBadge.parentElement === host)
                ? anonBadge.nextSibling
                : host.firstChild;
            host.insertBefore(el, refBefore);
            if (typeof attachTooltips === 'function') {
                attachTooltips(el);
            }
        } else if (el.parentElement !== host) {
            var anonB = document.getElementById('tp9-anon-chat-badge');
            var refNode = (anonB && anonB.parentElement === host)
                ? anonB.nextSibling
                : host.firstChild;
            host.insertBefore(el, refNode);
        }

        var now = Date.now();
        var lagSec = Math.max(1, Math.round(expVodEffectiveChatDelayMs(now, 0) / 1000));
        var isPaused = Boolean(dvrVideo && dvrVideo.paused);
        var queuedCount = expVodChatQueue.length + dvrVodChatQueue.length;
        var lagFormatted;
        if (lagSec < 60) {
            lagFormatted = '-' + lagSec + ' s';
        } else if (lagSec < 3600) {
            var lm = Math.floor(lagSec / 60);
            var ls = lagSec % 60;
            lagFormatted = '-' + lm + ':' + (ls < 10 ? '0' + ls : ls);
        } else {
            var lh = Math.floor(lagSec / 3600);
            var lmm = Math.floor((lagSec % 3600) / 60);
            var lss = lagSec % 60;
            lagFormatted = '-' + lh + ':' + (lmm < 10 ? '0' + lmm : lmm) + ':' + (lss < 10 ? '0' + lss : lss);
        }
        var labelStr = tt('Synchro tchat VOD', 'VOD chat sync');
        var valStr = isPaused
            ? (tt('⏸ Pause · ', '⏸ Paused · ') + lagFormatted)
            : lagFormatted;
        var sig = labelStr + '|' + valStr + '|' + (isPaused ? '1' : '0') + '|' + queuedCount;
        if (el.__tp9LastSig === sig) {
            return;
        }
        el.__tp9LastSig = sig;
        if (el.__tp9TitleText) el.__tp9TitleText.nodeValue = labelStr;
        if (el.__tp9ValText) el.__tp9ValText.nodeValue = valStr;
        if (el.__tp9Dot) {
            el.__tp9Dot.style.background = isPaused ? '#f59e0b' : '#a855f7';
            el.__tp9Dot.style.boxShadow = isPaused
                ? '0 0 6px rgba(245,158,11,0.85)'
                : '0 0 6px rgba(168,85,247,0.85)';
        }
        if (el.__tp9RightSpan) {
            el.__tp9RightSpan.style.background = isPaused
                ? 'rgba(245,158,11,0.22)'
                : 'rgba(145,71,255,0.24)';
            el.__tp9RightSpan.style.color = isPaused ? '#fde68a' : '#f3e8ff';
        }
        el.setAttribute(
            'data-tp9-tip-sub',
            tt(
                'Décalage exact du tchat : ' + lagFormatted + ' · ' + queuedCount + (queuedCount > 1 ? ' messages en file' : ' message en file'),
                'Exact chat delay: ' + lagFormatted + ' · ' + queuedCount + (queuedCount === 1 ? ' queued message' : ' queued messages')
            )
        );
    }

    function expVodGetLivePageChannel() {
        try {
            var loc = (typeof window !== 'undefined' && window.location) || (typeof location !== 'undefined' ? location : null);
            if (!loc || typeof loc.pathname !== 'string') {
                return null;
            }
            var parts = loc.pathname.split('/').filter(Boolean);
            if (!parts.length) {
                return null;
            }
            var nonCh = typeof NON_CHANNEL_PATHS !== 'undefined' && Array.isArray(NON_CHANNEL_PATHS)
                ? NON_CHANNEL_PATHS
                : [];
            var p0 = parts[0].toLowerCase();
            if (parts.length === 1 && nonCh.indexOf(p0) === -1 && /^[a-z0-9_]{2,30}$/.test(p0)) {
                return p0;
            }
            if (parts.length === 2 && p0 === 'moderator') {
                var p1 = parts[1].toLowerCase();
                if (nonCh.indexOf(p1) === -1 && /^[a-z0-9_]{2,30}$/.test(p1)) {
                    return p1;
                }
            }
        } catch (ePath) {}
        return null;
    }

    function expVodInjectEarlyCSS() {
        if (
            typeof document === 'undefined' ||
            typeof document.getElementById !== 'function' ||
            typeof document.createElement !== 'function'
        ) {
            return;
        }
        if (document.getElementById('tp9-exp-vod-early-css')) {
            return;
        }
        var target = document.head || document.documentElement;
        if (!target || typeof target.appendChild !== 'function') {
            return;
        }
        var style = document.createElement('style');
        style.id = 'tp9-exp-vod-early-css';
        style.textContent =
            'html.tp9-exp-vod-gate .video-player video:not(.tp9dvr-video),' +
            'html.tp9-exp-vod-gate .persistent-player video:not(.tp9dvr-video),' +
            'html.tp9-exp-vod-gate [data-a-target="video-player"] video:not(.tp9dvr-video){' +
            'opacity:0!important;' +
            '}' +
            '#tp9-exp-vod-curtain{' +
            'position:absolute;inset:0;z-index:4;display:flex;align-items:center;justify-content:center;gap:10px;' +
            'background:#000;color:rgba(239,239,241,0.86);pointer-events:none;user-select:none;' +
            'font:600 13px Inter,Roobert,"Helvetica Neue",Arial,sans-serif;' +
            '}' +
            '#tp9-exp-vod-curtain .tp9-exp-vod-spin{' +
            'width:16px;height:16px;border-radius:50%;' +
            'border:2px solid rgba(145,71,255,0.28);border-top-color:#a855f7;' +
            'animation:tp9ExpVodSpin .75s linear infinite;' +
            '}' +
            '@keyframes tp9ExpVodSpin{to{transform:rotate(360deg)}}';
        target.appendChild(style);
    }

    function expVodIsStartupGateActive() {
        if (!expVodStartupGateChannel) {
            return false;
        }
        if (!expVodAdblockOn() || Date.now() >= expVodStartupDeadline) {
            return false;
        }
        return true;
    }

    function expVodIsStartupGateMutingVideo(video) {
        if (!video || !expVodIsStartupGateActive()) {
            return false;
        }
        if (isOwnPlayerVideo(video)) {
            return false;
        }
        if (typeof isPreviewOrAuxiliaryVideo === 'function' && isPreviewOrAuxiliaryVideo(video)) {
            return false;
        }
        if (typeof isMiniPlayerVideo === 'function' && isMiniPlayerVideo(video)) {
            return false;
        }
        return true;
    }

    function expVodMountStartupCurtain() {
        if (
            !expVodIsStartupGateActive() ||
            typeof document === 'undefined' ||
            typeof document.querySelector !== 'function' ||
            typeof document.createElement !== 'function'
        ) {
            return;
        }
        // N'insère rien dans le conteneur React avant que les contrôles du lecteur
        // soient montés (évite tout conflit d'hydratation DOM React). D'ici là, la
        // règle CSS html.tp9-exp-vod-gate masque déjà 100 % du flux live dès 0 ms.
        if (!document.querySelector('[data-a-target="player-controls"]')) {
            return;
        }
        var container = document.querySelector('.video-player__container, .video-player, [data-a-target="video-player"]');
        if (!container || typeof container.appendChild !== 'function') {
            return;
        }
        if (expVodCurtainEl && expVodCurtainEl.parentElement === container) {
            return;
        }
        if (!expVodCurtainEl) {
            var el = document.createElement('div');
            el.id = 'tp9-exp-vod-curtain';
            el.innerHTML =
                '<span class="tp9-exp-vod-spin"></span>' +
                '<span>' + tt('Chargement du flux sans pub…', 'Loading ad-free stream…') + '</span>';
            expVodCurtainEl = el;
        }
        container.appendChild(expVodCurtainEl);
    }

    function expVodLiftStartupGate() {
        var gatedCh = expVodStartupGateChannel;
        var wasActive = Boolean(gatedCh);
        expVodStartupGateChannel = null;
        expVodStartupDeadline = 0;
        if (expVodStartupTimer) {
            clearInterval(expVodStartupTimer);
            expVodStartupTimer = null;
        }
        if (typeof document !== 'undefined' && document.documentElement && document.documentElement.classList) {
            document.documentElement.classList.remove('tp9-exp-vod-gate');
        }
        if (expVodCurtainEl) {
            try { expVodCurtainEl.remove(); } catch (eRmC) {}
            expVodCurtainEl = null;
        }
        if (typeof document !== 'undefined' && typeof document.getElementById === 'function') {
            var stray = document.getElementById('tp9-exp-vod-curtain');
            if (stray) {
                try { stray.remove(); } catch (eRmS) {}
            }
        }
        if (wasActive) {
            if (!expVodIsPlayingVod() && !(typeof dvrOverlay !== 'undefined' && dvrOverlay && !dvrIsLive())) {
                if (typeof dvrRestoreLiveSound === 'function') {
                    dvrRestoreLiveSound();
                }
                if (gatedCh && !dvrStreamEnded() && typeof spWarmAutoplayForChannel === 'function') {
                    spWarmAutoplayForChannel(gatedCh);
                }
            }
            if (typeof audioNormSyncVolumeGain === 'function') {
                audioNormSyncVolumeGain();
            }
        }
    }

    function expVodCheckCurtainReady() {
        if (!expVodStartupGateChannel) {
            return;
        }
        if (!expVodIsStartupGateActive()) {
            expVodLiftStartupGate();
            return;
        }
        if (
            expVodIsPlayingVod() &&
            dvrVideo &&
            dvrVideo.readyState >= 2 &&
            !expVodInitialSnapPending
        ) {
            expVodLiftStartupGate();
            setTimeout(function () {
                if (expVodIsPlayingVod() && dvrVideo && !dvrVideo.paused && dvrVideo.readyState >= 2) {
                    expVodPauseBackgroundLive();
                }
            }, 900);
        }
    }

    function expVodScheduleFastBoot(ch) {
        if (expVodBootCheckQueued) {
            return;
        }
        expVodBootCheckQueued = true;
        setTimeout(function () {
            expVodBootCheckQueued = false;
            expVodTryFastBoot(ch || expVodStartupGateChannel || expVodGetLivePageChannel());
        }, 0);
    }

    function expVodOnNativeVideoPlay(video) {
        if (!expVodIsStartupGateMutingVideo(video)) {
            return;
        }
        if (typeof dvrSyncVolumeFromPlayer === 'function') {
            dvrSyncVolumeFromPlayer(video);
        }
        expVodMountStartupCurtain();
        if (expVodStartupGateChannel) {
            expVodScheduleFastBoot(expVodStartupGateChannel);
        }
    }

    function expVodHandleAutoplayBlocked(err) {
        if (!expVodIsPlayingVod()) {
            return false;
        }
        if (err && (err.name === 'NotAllowedError' || /notallowed|interact/i.test(String(err.message || err)))) {
            expVodLiftStartupGate();
            dvrRefreshControls();
            return true;
        }
        return false;
    }

    function expVodTryFastBoot(ch) {
        var targetCh = ch || expVodStartupGateChannel || expVodGetLivePageChannel();
        if (!targetCh || !expVodAdblockOn()) {
            if (expVodStartupGateChannel) {
                expVodLiftStartupGate();
            }
            return;
        }
        var curPageCh = expVodGetLivePageChannel();
        if (curPageCh && curPageCh !== targetCh) {
            if (expVodStartupGateChannel === targetCh) {
                expVodLiftStartupGate();
            }
            return;
        }
        if (expVodStartupGateChannel === targetCh) {
            if (Date.now() >= expVodStartupDeadline) {
                expVodLiftStartupGate();
                return;
            }
            expVodMountStartupCurtain();
        }
        if (typeof dvrSupported === 'function' && !dvrSupported()) {
            if (expVodStartupGateChannel) {
                expVodLiftStartupGate();
            }
            return;
        }

        var entry = dvrVodCache[targetCh];
        if (!entry) {
            if (!dvrVodInFlight[targetCh]) {
                fetchDvrVodInfo(targetCh);
            }
            return;
        }
        if (dvrVodInFlight[targetCh]) {
            return;
        }
        if (!entry.id || entry.failed || entry.ended || dvrStreamEnded()) {
            if (expVodStartupGateChannel === targetCh) {
                expVodLiftStartupGate();
            }
            return;
        }
        if (!dvrVodAccess[entry.id]) {
            if (!dvrVodAccessPending[entry.id]) {
                resolveDvrVodAccess(entry.id, targetCh);
            }
            return;
        }
        if (dvrVodAccessPending[entry.id]) {
            return;
        }
        var info = dvrVodInfoFor(targetCh);
        var vodDepth = dvrVodDepthSeconds(info);
        if (!info || vodDepth < EXP_VOD_MIN_DEPTH_SECONDS) {
            if (expVodStartupGateChannel === targetCh) {
                expVodLiftStartupGate();
            }
            return;
        }

        var liveVid = findPlaybackVideo();
        var nativeCtrls = typeof dvrNativeControls === 'function' ? dvrNativeControls() : true;
        if (!dvrOverlay && (!liveVid || !nativeCtrls)) {
            return;
        }
        if (!dvrOverlay && liveVid && nativeCtrls) {
            if (expVodActiveChannel !== targetCh) {
                expVodResetChannelState(targetCh);
            }
            openDvr();
        }
        if (
            dvrOverlay &&
            dvrChannelInUse === targetCh &&
            dvrIsLive() &&
            !dvrIsLivePaused() &&
            !dvrSwitching
        ) {
            if (spAutoplayActive) {
                spStopAutoplayOverlay(true);
            }
            spHideBadge();
            expVodWasActive = true;
            if (expVodActiveChannel !== targetCh) {
                expVodResetChannelState(targetCh);
            }
            expVodAutoEnteredVod = true;
            expVodUserRewound = false;
            expVodInitialSnapPending = true;
            expVodSnapToVodEdge(false);
            if (expVodAnnouncedChannel !== targetCh) {
                expVodAnnouncedChannel = targetCh;
                logEvent(
                    'info',
                    '🛡️ Bloqueur de pub (Experimental) actif sur ' + targetCh +
                    ' : lecture VOD sans pub (~30 s du direct) · tchat & raids synchronisés'
                );
            }
        }
        expVodCheckCurtainReady();
    }

    function expVodOnVodResolutionChanged(channel) {
        if (!expVodAdblockOn()) {
            return;
        }
        expVodScheduleFastBoot(channel || expVodStartupGateChannel || expVodGetLivePageChannel());
    }

    function expVodBeginStartupGate(ch) {
        if (!ch || !expVodAdblockOn()) {
            expVodLiftStartupGate();
            return;
        }
        if (typeof dvrSupported === 'function' && !dvrSupported()) {
            return;
        }
        var cachedEntry = dvrVodCache[ch];
        if (cachedEntry) {
            if (cachedEntry.failed) {
                delete dvrVodCache[ch];
            } else if (
                cachedEntry.id &&
                dvrVodAccess[cachedEntry.id] &&
                dvrVodAccess[cachedEntry.id].state === 'blocked' &&
                !dvrVodAccess[cachedEntry.id].fromPlaybackError
            ) {
                delete dvrVodBlockedRetries[cachedEntry.id];
                delete dvrVodAccess[cachedEntry.id];
            }
        }
        expVodStartupGateChannel = ch;
        expVodStartupDeadline = Date.now() + 3800;
        expVodInjectEarlyCSS();
        if (typeof document !== 'undefined' && document.documentElement && document.documentElement.classList) {
            document.documentElement.classList.add('tp9-exp-vod-gate');
        }
        expVodMountStartupCurtain();
        var existingVid = typeof findPlaybackVideo === 'function' ? findPlaybackVideo() : null;
        if (existingVid && typeof dvrSyncVolumeFromPlayer === 'function') {
            dvrSyncVolumeFromPlayer(existingVid);
        }
        if (typeof audioNormSyncVolumeGain === 'function') {
            audioNormSyncVolumeGain();
        }
        if (!dvrVodCache[ch] && !dvrVodInFlight[ch]) {
            fetchDvrVodInfo(ch);
        } else if (
            dvrVodCache[ch] &&
            dvrVodCache[ch].id &&
            !dvrVodAccess[dvrVodCache[ch].id] &&
            !dvrVodAccessPending[dvrVodCache[ch].id]
        ) {
            resolveDvrVodAccess(dvrVodCache[ch].id, ch);
        }
        if (!expVodStartupTimer) {
            expVodStartupTimer = setInterval(function () {
                if (!expVodStartupGateChannel) {
                    clearInterval(expVodStartupTimer);
                    expVodStartupTimer = null;
                    return;
                }
                var liveVidNow = typeof findPlaybackVideo === 'function' ? findPlaybackVideo() : null;
                if (liveVidNow && typeof dvrSyncVolumeFromPlayer === 'function') {
                    dvrSyncVolumeFromPlayer(liveVidNow);
                }
                expVodTryFastBoot(expVodStartupGateChannel);
            }, 180);
        }
        expVodScheduleFastBoot(ch);
    }

    function expVodInitEarlyStartupGate() {
        if (!expVodAdblockOn()) {
            return;
        }
        var ch = expVodGetLivePageChannel();
        if (ch) {
            expVodBeginStartupGate(ch);
        }
    }

    // ---- Pilotage principal 1 Hz & Bascule automatique VOD / VAFT ----
    function expVodResetChannelState(newCh) {
        if (expVodActiveChannel && expVodActiveChannel !== newCh) {
            if (dvrReplayChatDebounceTimer) {
                clearTimeout(dvrReplayChatDebounceTimer);
                dvrReplayChatDebounceTimer = null;
            }
            dvrVodChatReset();
            dvrReplayChatHasCustomView = false;
            dvrReplayChatWasActive = false;
            dvrReplayChatLastMediaSec = -1;
            dvrReplayChatPendingSocket = false;
            expVodChatQueue.length = 0;
            expVodStopChatFlushTimer();
            expVodCancelPendingRaid();
            expVodRemoveChatLatencyBadge();
            if (!newCh || expVodLiveIrcChannel !== newCh) {
                expVodLiveIrcHistory = [];
                expVodLiveIrcSeenIds = Object.create(null);
                expVodLiveIrcChannel = newCh || '';
            }
        }
        if (!newCh || (expVodCommercialBreak && expVodCommercialBreak.channel !== newCh)) {
            expVodCommercialBreak = null;
        }
        if (newCh && newCh !== expVodActiveChannel) {
            expVodLastSentMinuteWatchedAt = Date.now();
        }
        expVodActiveChannel = newCh || null;
        expVodAutoEnteredVod = false;
        expVodUserRewound = false;
        expVodInitialSnapPending = false;
        expVodPlaylistHasEndlist = false;
        expVodPdtZeroMs = 0;
        expVodLocalZeroMs = 0;
        expVodPrevLevelPollAt = 0;
        expVodAnchorSamples = 0;
        expVodLastVodEndSec = 0;
        expVodLastCushionSec = 24;
        expVodMeasuredEdgeLagSec = 0;
        expVodPlayingSince = 0;
        expVodEndedVerifyInFlight = false;
        expVodClearHudIdle();
    }

    function expVodDeactivate(returnToLive) {
        var hasDvr = typeof dvrOverlay !== 'undefined' && dvrOverlay;
        var shouldReturnLive = returnToLive && expVodAutoEnteredVod && hasDvr && !dvrIsLive();
        expVodWasActive = false;
        expVodLiftStartupGate();
        expVodClearHudIdle();
        expVodRemoveChatLatencyBadge();
        if (dvrReplayChatDebounceTimer) {
            clearTimeout(dvrReplayChatDebounceTimer);
            dvrReplayChatDebounceTimer = null;
        }
        dvrVodChatReset();
        dvrReplayChatHasCustomView = false;
        dvrReplayChatWasActive = false;
        dvrReplayChatLastMediaSec = -1;
        dvrReplayChatPendingSocket = false;
        expVodResetChannelState(null);
        expVodChatQueue.length = 0;
        expVodStopChatFlushTimer();
        expVodCancelPendingRaid();
        if (shouldReturnLive) {
            dvrEnterLiveMode();
        } else if (hasDvr) {
            dvrRefreshControls();
        }
        expVodResumeBackgroundLive();
    }

    function expVodTick() {
        if (!expVodAdblockOn()) {
            if (expVodWasActive || expVodStartupGateChannel) {
                expVodDeactivate(true);
            }
            return;
        }
        expVodWasActive = true;
        var now = Date.now();
        var ch = getTestChannel();
        if (!ch) {
            if (expVodStartupGateChannel) {
                expVodLiftStartupGate();
            }
            expVodClearHudIdle();
            expVodRemoveChatLatencyBadge();
            if (expVodActiveChannel) {
                expVodResetChannelState(null);
                expVodResumeBackgroundLive();
            }
            return;
        }
        if (ch !== expVodActiveChannel) {
            expVodResumeBackgroundLive();
            expVodResetChannelState(ch);
        }

        var entry = dvrVodCache[ch];
        if (!entry && !dvrVodInFlight[ch]) {
            fetchDvrVodInfo(ch);
        } else if (entry && !dvrVodInFlight[ch]) {
            // Si le streamer vient tout juste de lancer son live (< 3 min) ou si
            // un essai réseau transitoire a échoué (hors erreur fatale de lecture),
            // on revérifie proprement sans jamais bloquer définitivement le VOD.
            var streamAgeMs = isFinite(entry.startWall) ? (now - entry.startWall) : Infinity;
            if ((!entry.id || entry.failed) && (now - entry.at) >= 10000) {
                fetchDvrVodInfo(ch);
            } else if (
                entry.id &&
                dvrVodAccess[entry.id] &&
                dvrVodAccess[entry.id].state === 'blocked' &&
                !dvrVodAccess[entry.id].fromPlaybackError &&
                !dvrVodAccessPending[entry.id]
            ) {
                var blockedInfo = dvrVodAccess[entry.id];
                var isYoungStream = (streamAgeMs >= 0 && streamAgeMs < 180000);
                var retryCount = dvrVodBlockedRetries[entry.id] || blockedInfo.retries || 0;
                var retryWaitMs = isYoungStream ? 10000 : 25000;
                if ((isYoungStream || retryCount < 3) && (now - expVodLastReprobeAt) >= retryWaitMs) {
                    expVodLastReprobeAt = now;
                    if (!isYoungStream) {
                        dvrVodBlockedRetries[entry.id] = retryCount + 1;
                    }
                    delete dvrVodAccess[entry.id];
                    resolveDvrVodAccess(entry.id, ch);
                }
            }
        }

        var info = dvrVodInfoFor(ch);
        var vodDepth = dvrVodDepthSeconds(info);
        var vodReady = Boolean(info && vodDepth >= EXP_VOD_MIN_DEPTH_SECONDS && !dvrStreamEnded());

        if (!vodReady) {
            expVodPlayingSince = 0;
            expVodClearHudIdle();
            expVodRemoveChatLatencyBadge();
            if (!expVodIsStartupGateActive()) {
                expVodResumeBackgroundLive();
                if (!dvrStreamEnded()) {
                    spWarmAutoplayForChannel(ch);
                }
            }
            if (dashboardVisible) {
                updateActiveProxyDisplay();
                renderAdblockStats();
            }
            return;
        }

        var hasNativeCtrls = typeof dvrNativeControls === 'function' ? Boolean(dvrNativeControls()) : true;
        if (!dvrOverlay && findPlaybackVideo() && hasNativeCtrls && (typeof dvrSupported !== 'function' || dvrSupported())) {
            openDvr();
        }

        if (
            dvrOverlay &&
            dvrChannelInUse === ch &&
            dvrIsLive() &&
            !dvrIsLivePaused() &&
            !dvrSwitching
        ) {
            if (spAutoplayActive) {
                spStopAutoplayOverlay(true);
            }
            spHideBadge();
            expVodAutoEnteredVod = true;
            expVodUserRewound = false;
            expVodInitialSnapPending = true;
            expVodSnapToVodEdge(false);
            if (expVodAnnouncedChannel !== ch) {
                expVodAnnouncedChannel = ch;
                logEvent(
                    'info',
                    '🛡️ Bloqueur de pub (Experimental) actif sur ' + ch +
                    ' : lecture VOD sans pub (~30 s du direct) · tchat & raids synchronisés'
                );
            }
        }

        expVodCheckCurtainReady();

        if (expVodIsPlayingVod()) {
            if (dvrVideo && !dvrVideo.paused && !dvrVideo.ended && dvrVideo.readyState >= 2) {
                if (!expVodPlayingSince) {
                    expVodPlayingSince = now;
                } else if ((now - expVodPlayingSince) >= 1200) {
                    expVodPauseBackgroundLive();
                }
            } else {
                expVodPlayingSince = 0;
            }
            expVodSendMinuteWatchedIfDue(now);
        } else {
            expVodPlayingSince = 0;
        }

        expVodSyncHudIdle();
        expVodSyncChatLatencyBadge();

        if (dashboardVisible) {
            updateActiveProxyDisplay();
            renderAdblockStats();
        }
    }

    function syncExpVodAdblockState() {
        if (!expVodAdblockOn()) {
            expVodDeactivate(true);
            if (typeof applyCustomPlayerState === 'function' && pageConfig.customPlayer === false) {
                applyCustomPlayerState();
            }
        } else {
            expVodTick();
        }
        if (typeof dashboard !== 'undefined' && dashboard) {
            renderDashboardSettings();
            updateActiveProxyDisplay();
        }
    }

    function setAdblockEngine(engine) {
        if (engine === 'swap_plus') {
            if (pageConfig.experimentalVodAdblock) {
                setExperimentalVodAdblock(false);
            }
            setSwapPlus(true);
            return;
        }
        if (engine === 'vod') {
            if (pageConfig.swapPlus) {
                pageConfig.swapPlus = false;
            }
            setExperimentalVodAdblock(true);
            renderAdblockStats();
            renderDashboard();
            return;
        }
        if (engine === 'swap') {
            var hadVod = !!pageConfig.experimentalVodAdblock;
            var hadSwapPlus = !!pageConfig.swapPlus;
            if (!hadVod && !hadSwapPlus) {
                return;
            }
            if (hadVod) {
                setExperimentalVodAdblock(false);
            }
            if (hadSwapPlus) {
                setSwapPlus(false);
            } else {
                renderAdblockStats();
                renderDashboard();
            }
        }
    }

    function setSwapPlus(on) {
        on = !!on;
        if (!!pageConfig.swapPlus === on) {
            return;
        }
        pageConfig.swapPlus = on;
        if (on && pageConfig.experimentalVodAdblock) {
            pageConfig.experimentalVodAdblock = false;
        }
        spSwapPlusEmbedFallbackCh = {};
        spSwapPlusEmbedReloadAt = {};
        saveConfig(pageConfig);
        broadcastConfig();
        spStopAutoplayOverlay(true);
        spAd.active = false;
        spAd.stripping = false;
        spHideBadge();
        logEvent(
            'info',
            on
                ? '🛡️ Swap+ (Ombre continue) activé : flux unique H.264 reconstruit sans 2e lecteur (principal embed avec repli site, secours auto sur Swap classique)'
                : 'Swap+ (Ombre continue) désactivé : retour au Swap classique (double lecteur, 2K/HEVC préservée)'
        );
        if (typeof syncExpVodAdblockState === 'function') {
            syncExpVodAdblockState();
        }
        renderAdblockStats();
        renderDashboard();
        var activeCh = getWatchedChannel() || (getTestChannel() && findPlaybackVideo() ? getTestChannel() : null);
        if (!activeCh || proxiesOn() || scriptIsOff()) {
            return;
        }
        setTimeout(function () {
            if (!reloadTwitchPlayer()) {
                return;
            }
            showToast({
                icon: '🛡️',
                title: on ? tt('Swap+ activé', 'Swap+ enabled') : tt('Swap classique réactivé', 'Classic Swap restored'),
                text: tt('Le lecteur a été relancé pour appliquer le changement.', 'The player was restarted to apply the change.'),
                ok: true,
                duration: 4000
            });
        }, 300);
    }

    function setExperimentalVodAdblock(on) {
        on = !!on;
        if (!!pageConfig.experimentalVodAdblock === on) {
            return;
        }
        var hadSwapPlus = !!pageConfig.swapPlus;
        pageConfig.experimentalVodAdblock = on;
        if (on && pageConfig.swapPlus) {
            pageConfig.swapPlus = false;
        }
        saveConfig(pageConfig);
        broadcastConfig();
        logEvent(
            'info',
            on
                ? '🧪 Bloqueur de pub (Experimental) activé : lecture sur la VOD sans pub (~30 s du direct) avec synchronisation du tchat et des raids'
                : 'Bloqueur de pub (Experimental) désactivé : retour au bloqueur Adblock (VAFT) classique en direct'
        );
        if (on && typeof applyCustomPlayerState === 'function') {
            applyCustomPlayerState();
        }
        syncExpVodAdblockState();
        if (on && hadSwapPlus && typeof dashboard !== 'undefined' && dashboard) {
            renderDashboard();
        }
    }

    function setShowVodChatSyncBadge(on) {
        on = !!on;
        if (!!pageConfig.showVodChatSyncBadge === on) {
            return;
        }
        pageConfig.showVodChatSyncBadge = on;
        saveConfig(pageConfig);
        broadcastConfig();
        expVodSyncChatLatencyBadge();
        if (typeof dashboard !== 'undefined' && dashboard) {
            renderDashboardSettings();
        }
    }

