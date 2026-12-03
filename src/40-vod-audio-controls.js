    // ============================================================
    // RÉCUPÉRATION AUDIO VOD (DMCA) & REPÈRES BARRE DE PROGRESSION
    // ============================================================
    // Port fidèle de TvVodAudioRecovery (XtraPlus) pour les VOD
    // (pages /videos/..., retour arrière DVR et Bloqueur de pub
    // Experimental) : sonde 3 points par plage muette (N-unmuted
    // prioritaire puis N, vote majoritaire >= 2/3), réécrit les
    // playlists VOD uniquement (jamais les lives), bascule sans
    // coupure sur -muted en cas de 403/404/410 et affiche les
    // plages vertes (récupérées) / rouges (muettes) sur la barre.

    var VOD_AUDIO_SEG_RE = /^(.*\/)?(\d+)-(?:un)?muted\.(mp4|m4s|ts)(\?.*)?$/i;
    var VOD_AUDIO_CONTENT_RANGE_RE = /\/(\d+)$/;
    var VOD_AUDIO_PROBE_TIMEOUT_MS = 6500;
    var VOD_AUDIO_MIN_VALID_BYTES = 512;
    var VOD_AUDIO_MERGE_GAP_MS = 500;

    var vodAudioStateBySource = {
        native: null,
        dvr: null
    };
    var vodAudioDvrSession = null;
    var vodAudioNativePill = null;
    var vodAudioNativeTicker = null;

    function vodAudioRecoveryOn() {
        return !scriptIsOff() && pageConfig.vodAudioRecovery !== false;
    }

    function vodAudioIsLiveUrl(url) {
        if (!url) return false;
        var l = String(url).toLowerCase();
        return (
            l.indexOf('/api/channel/hls/') >= 0 ||
            l.indexOf('/api/v2/channel/hls/') >= 0 ||
            l.indexOf('playlist.ttvnw.net/') >= 0 ||
            l.indexOf('video-weaver.') >= 0 ||
            l.indexOf('.hls.ttvnw.net/') >= 0
        );
    }

    function vodAudioIsLiveText(text) {
        if (!text) return false;
        var u = String(text).toUpperCase();
        return (
            u.indexOf('#EXT-X-TWITCH-LIVE-SEQUENCE') >= 0 ||
            u.indexOf('#EXT-X-TWITCH-PREFETCH:') >= 0
        );
    }

    function vodAudioResolveUrl(baseUrl, relOrAbs) {
        if (/^https?:\/\//i.test(relOrAbs)) {
            return relOrAbs;
        }
        try {
            return new URL(relOrAbs, baseUrl).href;
        } catch (e) {
            var baseDir = String(baseUrl || '').split('?')[0].replace(/\/[^\/]*$/, '');
            return baseDir + '/' + String(relOrAbs || '').replace(/^\/+/, '');
        }
    }

    function vodAudioMergeRanges(raw) {
        if (!raw || !raw.length) return [];
        var sorted = raw.slice().sort(function (a, b) {
            return a[0] - b[0];
        });
        var merged = [];
        var curStart = sorted[0][0];
        var curEnd = sorted[0][1];
        for (var i = 1; i < sorted.length; i++) {
            var s = sorted[i][0];
            var e = sorted[i][1];
            if (s <= curEnd + VOD_AUDIO_MERGE_GAP_MS) {
                if (e > curEnd) curEnd = e;
            } else {
                merged.push([curStart, curEnd]);
                curStart = s;
                curEnd = e;
            }
        }
        merged.push([curStart, curEnd]);
        return merged;
    }

    function vodAudioIsUsableProbe(meta) {
        return Boolean(meta && meta.ok && (meta.contentLength === null || meta.contentLength > VOD_AUDIO_MIN_VALID_BYTES));
    }

    function vodAudioEvaluateProbe(unmuted, plain) {
        if (vodAudioIsUsableProbe(unmuted)) return 'UNMUTED';
        if (vodAudioIsUsableProbe(plain)) return 'PLAIN';
        return 'MUTED';
    }

    function vodAudioParseContentLength(resp) {
        try {
            var cr = resp.headers && resp.headers.get('content-range');
            if (cr) {
                var m = cr.match(VOD_AUDIO_CONTENT_RANGE_RE);
                if (m && m[1]) {
                    var tot = parseInt(m[1], 10);
                    if (isFinite(tot)) return tot;
                }
            }
            var cl = resp.headers && resp.headers.get('content-length');
            if (cl !== null && cl !== '') {
                var n = parseInt(cl, 10);
                if (isFinite(n)) return n;
            }
        } catch (e) {}
        return null;
    }

    function vodAudioProbeSingle(url) {
        // CloudFront VOD CORS autorise uniquement GET (+ header Range), jamais HEAD :
        // on sonde directement avec GET Range: bytes=0-512 (513 octets lus pour
        // confirmer la taille réelle même quand Content-Range/Content-Length sont
        // masqués par CORS), avec 1 repli auto en cas d'erreur transitoire.
        var doRangeFetch = function () {
            var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
            var reqOpts = { method: 'GET', headers: { Range: 'bytes=0-512' }, credentials: 'omit' };
            if (ctrl) reqOpts.signal = ctrl.signal;
            var tid = ctrl
                ? setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, VOD_AUDIO_PROBE_TIMEOUT_MS)
                : null;
            return fetch(url, reqOpts).then(function (resp) {
                var status = resp ? resp.status : 0;
                if (!resp || !resp.ok) {
                    if (tid) clearTimeout(tid);
                    if (resp && resp.body && typeof resp.body.cancel === 'function') {
                        try { resp.body.cancel(); } catch (eCan) {}
                    }
                    return { ok: false, httpCode: status, contentLength: null };
                }
                var hdrLen = vodAudioParseContentLength(resp);
                return resp.arrayBuffer().then(function (buf) {
                    if (tid) clearTimeout(tid);
                    var got = buf ? buf.byteLength : 0;
                    var effectiveLen = (hdrLen !== null && hdrLen > got) ? hdrLen : got;
                    return { ok: true, httpCode: status, contentLength: effectiveLen };
                }).catch(function () {
                    if (tid) clearTimeout(tid);
                    return { ok: true, httpCode: status, contentLength: hdrLen };
                });
            }).catch(function () {
                if (tid) clearTimeout(tid);
                return { ok: false, httpCode: -1, contentLength: null };
            });
        };

        var doAbortedGet = function () {
            var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
            var reqOpts = { method: 'GET', credentials: 'omit' };
            if (ctrl) reqOpts.signal = ctrl.signal;
            var tid = ctrl
                ? setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, VOD_AUDIO_PROBE_TIMEOUT_MS)
                : null;
            return fetch(url, reqOpts).then(function (resp) {
                if (tid) clearTimeout(tid);
                var status = resp ? resp.status : 0;
                var len = resp ? vodAudioParseContentLength(resp) : null;
                if (ctrl) { try { ctrl.abort(); } catch (eAb) {} }
                return { ok: Boolean(resp && resp.ok), httpCode: status, contentLength: len };
            }).catch(function () {
                if (tid) clearTimeout(tid);
                return { ok: false, httpCode: -1, contentLength: null };
            });
        };

        return doRangeFetch().then(function (r1) {
            if (r1.ok || r1.httpCode === 403 || r1.httpCode === 404 || r1.httpCode === 410) {
                return r1;
            }
            if (r1.httpCode === 405 || r1.httpCode === 416) {
                return doAbortedGet();
            }
            // Erreur réseau / timeout transitoire : 1 nouvel essai propre
            return doRangeFetch();
        });
    }

    function vodAudioProbeInParallel(unmutedUrl, plainUrl) {
        // Teste d'abord N-unmuted.<ext> : s'il est valide, on évite la requête 403 sur N.<ext>
        return vodAudioProbeSingle(unmutedUrl).then(function (unmMeta) {
            if (vodAudioIsUsableProbe(unmMeta)) {
                return 'UNMUTED';
            }
            return vodAudioProbeSingle(plainUrl).then(function (plnMeta) {
                return vodAudioEvaluateProbe(unmMeta, plnMeta);
            });
        }).catch(function () {
            return 'MUTED';
        });
    }

    function vodAudioCreateSession(source) {
        return {
            source: source || 'dvr',
            segmentModes: Object.create(null),
            failedToMuted: Object.create(null),
            fallbackByRewrittenUrl: Object.create(null),
            lastSegments: [],
            totalDurationMs: 0,
            lastPlaylistUrl: '',
            loggedRecovery: false
        };
    }

    function vodAudioSegUrlFor(seg, mode) {
        if (mode === 'UNMUTED') return seg.prefix + seg.number + '-unmuted.' + seg.ext + seg.query;
        if (mode === 'PLAIN') return seg.prefix + seg.number + '.' + seg.ext + seg.query;
        return seg.prefix + seg.number + '-muted.' + seg.ext + seg.query;
    }

    function vodAudioRecomputeSession(session, enabled) {
        if (!session) return;
        var segs = session.lastSegments || [];
        if (!segs.length) {
            vodAudioUpdateState(session.source, {
                playlistUrl: session.lastPlaylistUrl,
                recoveredRanges: [],
                mutedRanges: [],
                recoveredDurationMs: 0,
                mutedDurationMs: 0,
                totalDurationMs: session.totalDurationMs || 0
            });
            return;
        }
        var recoveredRaw = [];
        var mutedRaw = [];
        for (var i = 0; i < segs.length; i++) {
            var seg = segs[i];
            var isRec = Boolean(
                enabled &&
                !session.failedToMuted[seg.segmentKey] &&
                session.segmentModes[seg.segmentKey] &&
                session.segmentModes[seg.segmentKey] !== 'MUTED'
            );
            if (isRec) {
                recoveredRaw.push([seg.startMs, seg.endMs]);
            } else {
                mutedRaw.push([seg.startMs, seg.endMs]);
            }
        }
        var recMerged = vodAudioMergeRanges(recoveredRaw);
        var mutMerged = vodAudioMergeRanges(mutedRaw);
        var recDur = 0;
        for (var r = 0; r < recMerged.length; r++) recDur += Math.max(0, recMerged[r][1] - recMerged[r][0]);
        var mutDur = 0;
        for (var m = 0; m < mutMerged.length; m++) mutDur += Math.max(0, mutMerged[m][1] - mutMerged[m][0]);
        vodAudioUpdateState(session.source, {
            playlistUrl: session.lastPlaylistUrl,
            recoveredRanges: recMerged,
            mutedRanges: mutMerged,
            recoveredDurationMs: recDur,
            mutedDurationMs: mutDur,
            totalDurationMs: session.totalDurationMs || 0
        });
    }

    function vodAudioRewritePlaylist(playlistUrl, playlistText, session, enabled) {
        if (!playlistText || vodAudioIsLiveUrl(playlistUrl) || vodAudioIsLiveText(playlistText)) {
            return Promise.resolve(playlistText);
        }
        if (playlistText.indexOf('#EXT-X-STREAM-INF:') >= 0) {
            return Promise.resolve(playlistText);
        }
        var lower = playlistText.toLowerCase();
        if (lower.indexOf('-muted.') < 0 && lower.indexOf('-unmuted.') < 0) {
            session.lastPlaylistUrl = playlistUrl;
            session.lastSegments = [];
            vodAudioRecomputeSession(session, enabled);
            return Promise.resolve(playlistText);
        }

        var baseDir = String(playlistUrl || '').split('?')[0].replace(/\/[^\/]*$/, '');
        var lineEnding = playlistText.indexOf('\r\n') >= 0 ? '\r\n' : '\n';
        var rawLines = playlistText.split(/\r\n|\n/);
        var parsedSegments = [];
        var elapsedMs = 0;
        var pendingDurMs = 0;

        for (var idx = 0; idx < rawLines.length; idx++) {
            var trimmed = rawLines[idx].trim();
            if (!trimmed) continue;
            if (trimmed.charAt(0) === '#') {
                if (trimmed.indexOf('#EXTINF:') === 0) {
                    var secsStr = trimmed.slice(8).split(',')[0].trim();
                    var secs = parseFloat(secsStr);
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

            var match = VOD_AUDIO_SEG_RE.exec(trimmed);
            if (!match) continue;
            var prefix = match[1] || '';
            var number = match[2];
            var ext = match[3];
            var query = match[4] || '';
            parsedSegments.push({
                lineIndex: idx,
                baseDir: baseDir,
                prefix: prefix,
                number: number,
                ext: ext,
                query: query,
                startMs: startMs,
                endMs: endMs,
                segmentKey: baseDir + '/' + prefix + number + '.' + ext
            });
        }

        session.lastPlaylistUrl = playlistUrl;
        session.totalDurationMs = elapsedMs;
        if (!parsedSegments.length) {
            session.lastSegments = [];
            vodAudioRecomputeSession(session, enabled);
            return Promise.resolve(playlistText);
        }

        var finishRewrite = function () {
            var recoveredCount = 0;
            for (var s = 0; s < parsedSegments.length; s++) {
                var seg = parsedSegments[s];
                var chosenMode = (!enabled || session.failedToMuted[seg.segmentKey])
                    ? 'MUTED'
                    : (session.segmentModes[seg.segmentKey] || 'MUTED');
                var rewrittenLine = vodAudioSegUrlFor(seg, chosenMode);
                rawLines[seg.lineIndex] = rewrittenLine;
                if (chosenMode !== 'MUTED') {
                    recoveredCount++;
                    var rewrittenAbs = vodAudioResolveUrl(playlistUrl, rewrittenLine);
                    var mutedAbs = vodAudioResolveUrl(playlistUrl, vodAudioSegUrlFor(seg, 'MUTED'));
                    session.fallbackByRewrittenUrl[rewrittenAbs] = {
                        segmentKey: seg.segmentKey,
                        mutedAbsoluteUrl: mutedAbs
                    };
                }
            }
            session.lastSegments = parsedSegments;
            vodAudioRecomputeSession(session, enabled);
            if (recoveredCount > 0 && !session.loggedRecovery) {
                session.loggedRecovery = true;
                logEvent('success', '🎵 Audio VOD (DMCA) récupéré sur ' + recoveredCount + ' segment(s) (DVR)');
            }
            return rawLines.join(lineEnding);
        };

        if (!enabled) {
            return Promise.resolve(finishRewrite());
        }

        // Regroupe les segments muets contigus (écart <= 500 ms) en plages
        var ranges = [];
        for (var i = 0; i < parsedSegments.length; i++) {
            var cur = parsedSegments[i];
            var lastRange = ranges.length ? ranges[ranges.length - 1] : null;
            if (lastRange && (cur.startMs - lastRange[lastRange.length - 1].endMs) <= VOD_AUDIO_MERGE_GAP_MS) {
                lastRange.push(cur);
            } else {
                ranges.push([cur]);
            }
        }

        var probeTasks = [];
        for (var r = 0; r < ranges.length; r++) {
            var unresolved = ranges[r].filter(function (seg) {
                return !session.failedToMuted[seg.segmentKey] && !session.segmentModes[seg.segmentKey];
            });
            if (!unresolved.length) continue;
            var repCandidates = [unresolved[0], unresolved[Math.floor(unresolved.length / 2)], unresolved[unresolved.length - 1]];
            var reps = [];
            var seenKeys = Object.create(null);
            for (var rc = 0; rc < repCandidates.length; rc++) {
                if (!seenKeys[repCandidates[rc].segmentKey]) {
                    seenKeys[repCandidates[rc].segmentKey] = true;
                    reps.push(repCandidates[rc]);
                }
            }
            probeTasks.push({ unresolved: unresolved, reps: reps });
        }

        if (!probeTasks.length) {
            return Promise.resolve(finishRewrite());
        }

        // Sondage plage par plage (3 repères en parallèle par plage) pour ne jamais saturer CloudFront
        var taskIdx = 0;
        var runNextTask = function () {
            if (taskIdx >= probeTasks.length) return Promise.resolve();
            var task = probeTasks[taskIdx++];
            return Promise.all(task.reps.map(function (rep) {
                var unmutedAbs = vodAudioResolveUrl(playlistUrl, vodAudioSegUrlFor(rep, 'UNMUTED'));
                var plainAbs = vodAudioResolveUrl(playlistUrl, vodAudioSegUrlFor(rep, 'PLAIN'));
                return vodAudioProbeInParallel(unmutedAbs, plainAbs).then(function (mode) {
                    session.segmentModes[rep.segmentKey] = mode;
                    return mode;
                });
            })).then(function (repModes) {
                var needed = Math.floor((repModes.length + 1) / 2);
                var unmutedHits = 0;
                var plainHits = 0;
                for (var k = 0; k < repModes.length; k++) {
                    if (repModes[k] === 'UNMUTED') unmutedHits++;
                    else if (repModes[k] === 'PLAIN') plainHits++;
                }
                var rangeMode = 'MUTED';
                if (unmutedHits >= needed) rangeMode = 'UNMUTED';
                else if (plainHits >= needed) rangeMode = 'PLAIN';
                else if (unmutedHits + plainHits >= needed) rangeMode = (unmutedHits >= plainHits ? 'UNMUTED' : 'PLAIN');
                for (var u = 0; u < task.unresolved.length; u++) {
                    var key = task.unresolved[u].segmentKey;
                    if (!session.segmentModes[key]) {
                        session.segmentModes[key] = rangeMode;
                    }
                }
                return runNextTask();
            });
        };

        return runNextTask().then(finishRewrite, finishRewrite);
    }

    function dvrCreateVodAudioPlaylistLoader(BaseLoader, session) {
        function VodAudioPlaylistLoader(cfg) {
            this._inner = new BaseLoader(cfg);
            this.stats = this._inner.stats;
            this.context = null;
            this._aborted = false;
        }
        VodAudioPlaylistLoader.prototype.destroy = function () {
            this._aborted = true;
            if (this._inner && this._inner.destroy) this._inner.destroy();
        };
        VodAudioPlaylistLoader.prototype.abort = function () {
            this._aborted = true;
            if (this._inner && this._inner.abort) this._inner.abort();
        };
        VodAudioPlaylistLoader.prototype.getCacheAge = function () {
            return this._inner && this._inner.getCacheAge ? this._inner.getCacheAge() : null;
        };
        VodAudioPlaylistLoader.prototype.getResponseHeader = function (name) {
            return this._inner && this._inner.getResponseHeader ? this._inner.getResponseHeader(name) : null;
        };
        VodAudioPlaylistLoader.prototype.load = function (context, config, callbacks) {
            var self = this;
            this.context = context;
            this._aborted = false;
            var wrappedCallbacks = Object.assign({}, callbacks, {
                onSuccess: function (response, stats, ctx, networkDetails) {
                    if (self._aborted) return;
                    var text = response && typeof response.data === 'string' ? response.data : null;
                    var finalUrl = (response && response.url) || (ctx && ctx.url) || '';
                    if (!text || !session) {
                        callbacks.onSuccess(response, stats, ctx, networkDetails);
                        return;
                    }
                    vodAudioRewritePlaylist(finalUrl, text, session, vodAudioRecoveryOn()).then(function (rewritten) {
                        if (self._aborted) return;
                        callbacks.onSuccess(
                            Object.assign({}, response, { data: rewritten }),
                            stats,
                            ctx,
                            networkDetails
                        );
                    }, function () {
                        if (self._aborted) return;
                        callbacks.onSuccess(response, stats, ctx, networkDetails);
                    });
                }
            });
            this._inner.load(context, config, wrappedCallbacks);
        };
        return VodAudioPlaylistLoader;
    }

    function dvrCreateVodAudioFragLoader(BaseLoader, session) {
        function VodAudioFragLoader(cfg) {
            this._cfg = cfg;
            this._inner = new BaseLoader(cfg);
            this.stats = this._inner.stats;
            this.context = null;
            this._aborted = false;
        }
        VodAudioFragLoader.prototype.destroy = function () {
            this._aborted = true;
            if (this._inner && this._inner.destroy) this._inner.destroy();
        };
        VodAudioFragLoader.prototype.abort = function () {
            this._aborted = true;
            if (this._inner && this._inner.abort) this._inner.abort();
        };
        VodAudioFragLoader.prototype.getCacheAge = function () {
            return this._inner && this._inner.getCacheAge ? this._inner.getCacheAge() : null;
        };
        VodAudioFragLoader.prototype.getResponseHeader = function (name) {
            return this._inner && this._inner.getResponseHeader ? this._inner.getResponseHeader(name) : null;
        };
        VodAudioFragLoader.prototype.load = function (context, config, callbacks) {
            var self = this;
            this.context = context;
            this._aborted = false;
            var reqUrl = context && context.url ? String(context.url) : '';
            var fbEntry = session && reqUrl ? session.fallbackByRewrittenUrl[reqUrl] : null;
            if (fbEntry && session.failedToMuted[fbEntry.segmentKey]) {
                context.url = fbEntry.mutedAbsoluteUrl;
                this._inner.load(context, config, callbacks);
                return;
            }
            if (!fbEntry) {
                this._inner.load(context, config, callbacks);
                return;
            }
            var retried = false;
            var wrappedCallbacks = Object.assign({}, callbacks, {
                onError: function (error, ctx, networkDetails, stats) {
                    var code = error && Number(error.code);
                    if (!self._aborted && !retried && (code === 403 || code === 404 || code === 410)) {
                        retried = true;
                        session.failedToMuted[fbEntry.segmentKey] = true;
                        session.segmentModes[fbEntry.segmentKey] = 'MUTED';
                        vodAudioRecomputeSession(session, vodAudioRecoveryOn());
                        ctx.url = fbEntry.mutedAbsoluteUrl;
                        try {
                            if (self._inner && self._inner.destroy) self._inner.destroy();
                        } catch (eD) {}
                        self._inner = new BaseLoader(self._cfg);
                        self.stats = self._inner.stats;
                        self._inner.load(ctx, config, callbacks);
                        return;
                    }
                    callbacks.onError(error, ctx, networkDetails, stats);
                }
            });
            this._inner.load(context, config, wrappedCallbacks);
        };
        return VodAudioFragLoader;
    }

    function vodAudioFormatShortDuration(ms) {
        var totalSec = Math.max(1, Math.round((Number(ms) || 0) / 1000));
        var h = Math.floor(totalSec / 3600);
        var m = Math.floor((totalSec % 3600) / 60);
        var s = totalSec % 60;
        if (h > 0) return h + 'h' + (m < 10 ? '0' : '') + m;
        if (m > 0) return m + 'm' + (s < 10 ? '0' : '') + s;
        return s + 's';
    }

    function vodAudioClearState(source) {
        if (!source || source === 'dvr') {
            vodAudioStateBySource.dvr = null;
            vodAudioDvrSession = null;
            var dvrLayer = dvrQuery && dvrQuery('.tp9dvr-audio-markers');
            if (dvrLayer) dvrLayer.innerHTML = '';
        }
        if (!source || source === 'native') {
            vodAudioStateBySource.native = null;
            document.querySelectorAll('.tp9-vod-audio-markers').forEach(function (el) { el.remove(); });
            if (vodAudioNativePill) {
                vodAudioNativePill.remove();
                vodAudioNativePill = null;
            }
        }
    }

    function vodAudioUpdateState(source, data) {
        var key = source === 'dvr' ? 'dvr' : 'native';
        var rec = Array.isArray(data && data.recoveredRanges) ? data.recoveredRanges : [];
        var mut = Array.isArray(data && data.mutedRanges) ? data.mutedRanges : [];
        var recMs = Number(data && data.recoveredDurationMs) || 0;
        var mutMs = Number(data && data.mutedDurationMs) || 0;
        if (!mutMs && mut.length) {
            for (var i = 0; i < mut.length; i++) mutMs += Math.max(0, (mut[i][1] || 0) - (mut[i][0] || 0));
        }
        vodAudioStateBySource[key] = {
            playlistUrl: (data && data.playlistUrl) || '',
            recoveredRanges: rec,
            mutedRanges: mut,
            recoveredDurationMs: recMs,
            mutedDurationMs: mutMs,
            totalDurationMs: Number(data && data.totalDurationMs) || 0,
            updatedAt: Date.now()
        };
        if (key === 'native') {
            renderNativeVodAudioMarkers();
            if ((rec.length > 0 || mut.length > 0) && !vodAudioNativeTicker) {
                vodAudioNativeTicker = setInterval(function () {
                    if (!getCurrentVodRouteId() || scriptIsOff() || !vodAudioStateBySource.native) {
                        clearInterval(vodAudioNativeTicker);
                        vodAudioNativeTicker = null;
                        return;
                    }
                    renderNativeVodAudioMarkers();
                }, 1000);
            }
        } else if (dvrOverlay && typeof dvrPaintTimeline === 'function' && typeof dvrMaxDepth === 'function') {
            dvrPaintTimeline(dvrMaxDepth());
        }
    }

    function vodFindNativeSeekbarTrack(player) {
        if (!player) return null;
        var seekbar =
            player.querySelector('[data-a-target="player-seekbar"]') ||
            player.querySelector('.seekbar-interaction-area') ||
            player.querySelector('[data-test-selector="seekbar-interaction-area"]');
        if (!seekbar) return null;
        var slider =
            seekbar.querySelector('[role="slider"]') ||
            seekbar.querySelector('.seekbar-bar') ||
            seekbar.querySelector('input[type="range"]') ||
            seekbar;
        var host = slider.tagName === 'INPUT' ? (slider.parentElement || seekbar) : slider;
        return host;
    }

    function renderNativeVodAudioMarkers() {
        var vodId = typeof getCurrentVodRouteId === 'function' ? getCurrentVodRouteId() : null;
        var state = vodAudioStateBySource.native;
        if (
            !vodId ||
            scriptIsOff() ||
            dvrOverlay ||
            !state ||
            (!state.recoveredRanges.length && !state.mutedRanges.length)
        ) {
            document.querySelectorAll('.tp9-vod-audio-markers').forEach(function (el) { el.remove(); });
            if (vodAudioNativePill) {
                vodAudioNativePill.remove();
                vodAudioNativePill = null;
            }
            return;
        }

        var video = findPlaybackVideo();
        var player = video && video.closest('.video-player, [data-a-target="video-player"]');
        if (!player) return;

        var core = twitchPlayerCore(player);
        var durSec = (core && typeof core.getDuration === 'function') ? Number(core.getDuration()) : NaN;
        if (!isFinite(durSec) || durSec <= 0) {
            durSec = video ? Number(video.duration) : NaN;
        }
        var durMs = (isFinite(durSec) && durSec > 0) ? (durSec * 1000) : (state.totalDurationMs || 0);
        if (!(durMs > 0)) return;

        var track = vodFindNativeSeekbarTrack(player);
        if (track) {
            try {
                if (getComputedStyle(track).position === 'static') {
                    track.style.position = 'relative';
                }
            } catch (ePos) {}
            var layer = track.querySelector(':scope > .tp9-vod-audio-markers');
            if (!layer) {
                layer = document.createElement('div');
                layer.className = 'tp9-vod-audio-markers';
                track.appendChild(layer);
            }
            var html = '';
            var renderRange = function (pair, cls) {
                var s = Math.max(0, Math.min(durMs, pair[0]));
                var e = Math.max(s, Math.min(durMs, pair[1]));
                var leftPct = (s / durMs) * 100;
                var widthPct = Math.max(0.25, ((e - s) / durMs) * 100);
                if (leftPct + widthPct > 100) widthPct = Math.max(0.2, 100 - leftPct);
                html += '<span class="tp9-vod-audio-seg ' + cls + '" style="left:' + leftPct.toFixed(3) + '%;width:' + widthPct.toFixed(3) + '%;"></span>';
            };
            for (var m = 0; m < state.mutedRanges.length; m++) {
                renderRange(state.mutedRanges[m], 'tp9-vod-audio-seg-muted');
            }
            for (var r = 0; r < state.recoveredRanges.length; r++) {
                renderRange(state.recoveredRanges[r], 'tp9-vod-audio-seg-recovered');
            }
            if (layer.__tp9LastHtml !== html) {
                layer.innerHTML = html;
                layer.__tp9LastHtml = html;
            }
        }

        // Badge compact dans la barre de contrôles gauche
        var controls = player.querySelector('[data-a-target="player-controls"]');
        var leftControls = controls && controls.querySelector('.player-controls__left-control-group');
        if (leftControls) {
            if (!vodAudioNativePill) {
                vodAudioNativePill = document.createElement('span');
                vodAudioNativePill.className = 'tp9-vod-audio-pill';
                vodAudioNativePill.setAttribute('data-tp9-tip-info', '');
                attachTooltips(vodAudioNativePill);
            }
            var hasRec = state.recoveredRanges.length > 0;
            var hasMut = state.mutedRanges.length > 0;
            var pillCls = 'tp9-vod-audio-pill ' + (hasRec && hasMut ? 'tp9-vod-audio-pill-mixed' : (hasRec ? 'tp9-vod-audio-pill-ok' : 'tp9-vod-audio-pill-muted'));
            var pillText = hasRec
                ? ('♪ +' + vodAudioFormatShortDuration(state.recoveredDurationMs))
                : ('♪ ' + vodAudioFormatShortDuration(state.mutedDurationMs) + tt(' muet', ' muted'));
            var tipTitle = hasRec
                ? tt('Audio VOD récupéré (DMCA)', 'VOD audio recovered (DMCA)')
                : tt('Segments audio coupés (DMCA)', 'Muted audio segments (DMCA)');
            var tipParts = [];
            if (hasRec) {
                tipParts.push(tt('Vert : ', 'Green: ') + vodAudioFormatShortDuration(state.recoveredDurationMs) + tt(' récupérées (', ' recovered (') + state.recoveredRanges.length + tt(' plage(s))', ' range(s))'));
            }
            if (hasMut) {
                tipParts.push(tt('Rouge : ', 'Red: ') + vodAudioFormatShortDuration(state.mutedDurationMs) + tt(' restées muettes (', ' still muted (') + state.mutedRanges.length + tt(' plage(s))', ' range(s))'));
            }
            if (vodAudioNativePill.className !== pillCls) vodAudioNativePill.className = pillCls;
            if (vodAudioNativePill.textContent !== pillText) vodAudioNativePill.textContent = pillText;
            vodAudioNativePill.setAttribute('data-tp9-tip', tipTitle);
            vodAudioNativePill.setAttribute('data-tp9-tip-sub', tipParts.join(' · '));
            var pillHost = (vodNativeInfo && vodNativeInfo.parentNode === leftControls) ? vodNativeInfo : leftControls;
            if (vodAudioNativePill.parentNode !== pillHost) {
                pillHost.appendChild(vodAudioNativePill);
            }
        }
    }

    function dvrRenderAudioMarkers(width, paintMax, lockPaint, paintEdgeOff) {
        var layer = dvrQuery('.tp9dvr-audio-markers');
        if (!layer) return;
        var state = vodAudioStateBySource.dvr;
        if (
            dvrSourceKind !== 'vod' ||
            !state ||
            !(paintMax > 0) ||
            !width ||
            !isFinite(dvrSourceStartWall) ||
            (!state.recoveredRanges.length && !state.mutedRanges.length)
        ) {
            if (layer.__tp9LastHtml !== '') {
                layer.innerHTML = '';
                layer.__tp9LastHtml = '';
            }
            return;
        }
        var nowWall = dvrLiveNow();
        var html = '';
        var paintPair = function (pair, cls) {
            var startOff = (nowWall - (dvrSourceStartWall + pair[0])) / 1000;
            var endOff = (nowWall - (dvrSourceStartWall + pair[1])) / 1000;
            if (lockPaint) {
                startOff -= paintEdgeOff;
                endOff -= paintEdgeOff;
            }
            var left = (1 - startOff / paintMax) * width;
            var right = (1 - endOff / paintMax) * width;
            if (right < 0 || left > width) return;
            if (left < 0) left = 0;
            if (right > width) right = width;
            var wPx = Math.max(2, right - left);
            html += '<span class="tp9-vod-audio-seg ' + cls + '" style="left:' + left.toFixed(1) + 'px;width:' + wPx.toFixed(1) + 'px;"></span>';
        };
        for (var m = 0; m < state.mutedRanges.length; m++) {
            paintPair(state.mutedRanges[m], 'tp9-vod-audio-seg-muted');
        }
        for (var r = 0; r < state.recoveredRanges.length; r++) {
            paintPair(state.recoveredRanges[r], 'tp9-vod-audio-seg-recovered');
        }
        if (layer.__tp9LastHtml !== html) {
            layer.innerHTML = html;
            layer.__tp9LastHtml = html;
        }
    }

    function dvrAttachSource(kind, url, startWall, offset) {
        var lib = dvrHlsLib();

        if (!lib) {
            dvrSwitching = false;

            return;
        }

        var isExpVodMode = kind === 'vod' && typeof expVodAdblockOn === 'function' && expVodAdblockOn();

        if (kind === 'vod') {
            dvrDestroyPlayback();
        }

        dvrSourceKind = kind;
        dvrSourceStartWall = startWall;

        var options = {
            enableWorker: false,
            lowLatencyMode: false,
            backBufferLength: 90,

            // En mode prudent seulement, le chargement attend que les
            // rendus soient triés (voir dvrKeepOneCodec).
            autoStartLoad: !dvrSafeCodecs
        };

        if (kind === 'buffer') {

            // Le playlist de la mémoire n'existe nulle part : il
            // est fabriqué à la demande, à chaque relecture.
            options.pLoader = dvrMemoryLoader;
        } else if (kind === 'vod' && lib.DefaultConfig && lib.DefaultConfig.loader) {
            vodAudioDvrSession = vodAudioCreateSession('dvr');
            options.pLoader = dvrCreateVodAudioPlaylistLoader(lib.DefaultConfig.loader, vodAudioDvrSession);
            options.fLoader = dvrCreateVodAudioFragLoader(lib.DefaultConfig.loader, vodAudioDvrSession);
        }

        // La position de départ est donnée à hls.js AVANT qu'il ne
        // charge quoi que ce soit, en plus du calage fait une fois
        // le manifeste lu : sur un playlist vivant, il place sinon
        // la lecture au bord du direct de lui-même, et notre calage
        // n'arrivait qu'après.
        var hasExactExpVodEdge = Boolean(
            isExpVodMode &&
            expVodInitialSnapPending &&
            expVodLastVodEndSec > 0
        );
        var startAt = hasExactExpVodEdge
            ? Math.max(0.5, expVodLastVodEndSec - expVodLastCushionSec)
            : dvrMediaTimeForOffset(offset);

        if (isFinite(startAt) && startAt > 0) {
            options.startPosition = startAt;
        }

        dvrHls = new lib(options);

        dvrRecoverTries = 0;

        // Un fragment bien reçu : la source vit, un futur accroc aura
        // droit à son propre nouvel essai.
        dvrHls.on(lib.Events.FRAG_BUFFERED, function (event, fragData) {
            dvrRecoverTries = 0;
            if (kind === 'vod' && typeof expVodOnVodFragBuffered === 'function') {
                expVodOnVodFragBuffered(fragData);
            }
        });

        if (kind === 'vod' && typeof expVodOnVodLevelLoaded === 'function') {
            dvrHls.on(lib.Events.LEVEL_LOADED, function (event, lvData) {
                expVodOnVodLevelLoaded(lvData);
            });
        }

        dvrHls.on(lib.Events.FRAG_LOADED, function (event, data) {
            var bytes = data && data.payload && data.payload.byteLength;
            if (bytes > 0) dvrJumpBytes += bytes;
        });

        // Le VOD se télécharge ICI, par hls.js, hors du Worker qui
        // compte les octets : regarder le passé depuis le VOD ne
        // coûtait donc rien au compteur. La mémoire, elle, rejoue
        // des segments déjà comptés quand le lecteur Twitch les a
        // reçus : on ne la recompte pas.
        //
        // Les octets sont mesurés directement sur les segments reçus
        // par hls.js ('network'), et le débit instantané est lissé sur
        // la durée réelle des segments VOD (~10 s) puis diffusé aux
        // autres onglets (Dashboard compris).
        if (kind === 'vod') {
            dvrHls.on(
                lib.Events.FRAG_LOADED,
                function (event, data) {
                    var bytes =
                        data &&
                        data.payload &&
                        data.payload.byteLength;

                    if (bytes > 0 && dvrChannelInUse) {
                        lastNetworkBytesAt = Date.now();

                        recordBandwidthBytes(
                            dvrChannelInUse,
                            bytes,
                            'network',
                            { viaProxy: false }
                        );

                        dvrVodRecordFragThroughput(
                            bytes,
                            data && data.frag && data.frag.duration
                        );

                        if (activeLiveHeartbeatChannel === dvrChannelInUse) {
                            emitLiveStreamerTick(dvrChannelInUse);
                        }
                    }
                }
            );
        }

        dvrHls.on(
            lib.Events.LEVEL_SWITCHED,
            function () {

                // En Auto, le libellé du bouton doit suivre le
                // rendu réellement joué.
                dvrRefreshControls();
            }
        );

        dvrHls.on(
            lib.Events.MANIFEST_PARSED,
            function () {
                dvrSwitching = false;

                dvrSetStatus('');

                // Comme avant la PR : hls.js choisit seul sa qualité. On
                // n'impose que celle choisie à la main dans le menu de
                // Twitch, et on ne trie les codecs qu'en mode prudent.
                if (dvrSafeCodecs) {
                    dvrKeepOneCodec();
                }

                if (!/^auto$/i.test(dvrRequestedQuality)) {
                    dvrUseTwitchQuality(dvrRequestedQuality);
                }

                if (dvrSafeCodecs) {
                    try {
                        dvrHls.startLoad();
                    } catch (e) {}
                }

                // Le dernier retard demandé, et non celui qui a
                // déclenché ce chargement : un second clic sur ⟲30
                // pendant le chargement était purement perdu (voir
                // dvrAimOffset).
                dvrSeekWithinSource(dvrAimOffset(offset));

                // Gel demandé depuis le direct : la source a été
                // chargée pour s'y arrêter, pas pour la jouer.
                if (dvrApplyPendingPause()) {
                    return;
                }

                var played = dvrVideo.play();

                if (played && played.then) {
                    played.then(dvrRefreshControls, function (err) {
                        if (
                            typeof expVodHandleAutoplayBlocked === 'function' &&
                            expVodHandleAutoplayBlocked(err)
                        ) {
                            return;
                        }
                        dvrRefreshControls();
                    });
                }

                dvrRefreshControls();
            }
        );

        dvrHls.on(
            lib.Events.ERROR,
            function (event, data) {
                if (!data) {
                    return;
                }

                if (!data.fatal) {
                    dvrLastSoftError = {
                        at: Date.now(),
                        detail: data.details || data.type
                    };
                    return;
                }

                var isVodCodecErr = (dvrSourceKind === 'vod' && /codec/i.test(data.details || ''));

                // Un accroc passager (réseau, décodeur) se rattrape : on
                // retente une fois avant de déclarer la source morte, sauf
                // refus explicite de codec VOD où l'on bascule tout de suite
                // sur le filtre H.264 / rendu suivant sans boucler.
                if (!isVodCodecErr && dvrRecoverTries < 1 && dvrHls) {
                    dvrRecoverTries++;

                    console.warn('[TwitchProxy][DVR] Erreur fatale, nouvel essai :', data.details);

                    try {
                        if (data.type === lib.ErrorTypes.MEDIA_ERROR) {
                            dvrHls.recoverMediaError();
                            return;
                        }

                        if (data.type === lib.ErrorTypes.NETWORK_ERROR) {
                            if (/manifest/i.test(data.details || '')) {
                                dvrHls.loadSource(url);
                            } else {
                                dvrHls.startLoad();
                            }

                            return;
                        }
                    } catch (e) {}
                }

                dvrSwitching = false;

                dvrLastErrorDetail = data.details || data.type || null;

                // Sans ce détail, « Lecture impossible » ne dit ni
                // quelle source a échoué, ni pourquoi.
                console.warn(
                    '[TwitchProxy][DVR] Erreur fatale',
                    {
                        source: dvrSourceKind,
                        type: data.type,
                        details: data.details,
                        reason: data.reason,
                        url: data.url ||
                            (data.context && data.context.url),
                        status: data.response && data.response.code
                    }
                );

                logEvent(
                    'error',
                    'Retour arrière (' +
                    (dvrSourceKind === 'vod' ? 'VOD' : 'mémoire') +
                    ') : ' +
                    (data.details || data.type) +
                    (data.response && data.response.code
                        ? ' · HTTP ' + data.response.code
                        : '') +
                    dvrErrorHost(data) +
                    (/codec/i.test(data.details || '')
                        ? ' · codecs ' + dvrLevelCodecs()
                        : '') +
                    dvrVodRenditionLabel()
                );

                // Le VOD a échoué alors qu'on le croyait lisible :
                // on le condamne définitivement plutôt que de le
                // reproposer à la prochaine expiration du cache.
                if (dvrSourceKind === 'vod') {

                    // Codec refusé en accès normal : on recharge le même
                    // VOD en mode prudent (un seul codec, le H.264).
                    if (
                        /codec/i.test(data.details || '') &&
                        !dvrSafeCodecs &&
                        dvrVodRenditionLabel() === ' · accès normal'
                    ) {
                        var codecOffset = dvrCurrentOffset() || offset;
                        dvrSafeCodecs = true;
                        logEvent(
                            'info',
                            'Retour arrière : le navigateur refuse un des formats vidéo du VOD, nouvel essai en ne gardant que le H.264'
                        );
                        dvrDestroyPlayback();
                        dvrLoadSource('vod', codecOffset);
                        return;
                    }

                    // Le rendu « source » (chunked) de certains VOD est en
                    // HEVC, que hls.js ne sait pas lire : on passe au
                    // rendu suivant (720p60…), toujours en H.264.
                    if (
                        /codec/i.test(data.details || '') &&
                        dvrTryNextRendition(dvrChannelInUse, dvrCurrentOffset() || offset)
                    ) {
                        return;
                    }

                    // Accès normal refusé en cours de lecture : avant de
                    // condamner ce VOD, on tente l'accès direct au stockage.
                    if (dvrTryVodBypass(dvrChannelInUse, dvrCurrentOffset() || offset)) {
                        return;
                    }

                    dvrMarkChannelVodBlocked(dvrChannelInUse);
                }

                dvrHandleSourceFailure(dvrCurrentOffset() || offset);
            }
        );

        dvrHls.loadSource(url);

        dvrHls.attachMedia(dvrVideo);
    }

    function dvrHandleSourceFailure(offset) {
        dvrPendingPause = false;

        dvrDestroyPlayback();

        var previous = dvrSourceKind;

        dvrSourceKind = null;

        var fallback = dvrPickSource(offset);

        if (!fallback || fallback === previous) {
            var message =
                (
                    previous === 'vod'
                        ? tt('Ce VOD est inaccessible.', 'This VOD cannot be reached.')
                        : tt('Lecture impossible depuis la mémoire.', 'Cannot play from memory.')
                ) +
                (
                    dvrLastErrorDetail
                        ? ' (' + dvrLastErrorDetail + ')'
                        : ''
                );

            // Rester sur un écran noir ne sert à rien : on remet le
            // direct, et le message s'efface tout seul.
            dvrEnterLiveMode();

            dvrSetStatus(message, true);

            return;
        }

        dvrLoadSource(fallback, offset);
    }

    // ------------------------------------------------------------
    // Pictogrammes des commandes
    // ------------------------------------------------------------
    //
    // Même facture que les boutons de Twitch : un tracé plein, à
    // la couleur du texte, dans une boîte de 16 px. Un emoji, lui,
    // dépend de la police du système — taille, couleur et ligne de
    // base varient d'une machine à l'autre, et c'est ce qui
    // faisait tache juste au-dessus de la barre de Twitch.

    function dvrSvg(body) {
        return (
            '<svg width="16" height="16" viewBox="0 0 24 24"' +
            ' aria-hidden="true">' +
            body +
            '</svg>'
        );
    }

    // Une flèche qui tourne avec « 30 » au milieu, comme sur les
    // lecteurs que tout le monde connaît. Les doubles triangles
    // précédents ne disaient pas de combien on recule — et se
    // lisaient comme un retour au début.
    function dvrSkipIcon(forward) {
        return (
            '<svg width="18" height="18" viewBox="0 0 24 24"' +
            ' aria-hidden="true">' +
            '<path fill="currentColor" d="' +
            (
                forward
                    ? 'M18 13c0 3.31-2.69 6-6 6s-6-2.69-6-6 2.69-6 6-6v4l5-5-5-5v4c-4.42 0-8 3.58-8 8s3.58 8 8 8 8-3.58 8-8h-2z'
                    : 'M12 5V1L7 6l5 5V7c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6H4c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8z'
            ) +
            '"/>' +
            '<text x="12" y="16.3" text-anchor="middle"' +
            ' font-size="7.6" font-weight="700"' +
            ' font-family="Inter, Arial, sans-serif"' +
            ' fill="currentColor">30</text>' +
            '</svg>'
        );
    }

    var DVR_ICONS = {
        play: dvrSvg(
            '<path fill="currentColor" d="M7 4.5v15l12-7.5z"/>'
        ),

        pause: dvrSvg(
            '<path fill="currentColor" d="M6.5 4.5h4v15h-4zm7 0h4v15h-4z"/>'
        ),

        back: dvrSkipIcon(false),

        forward: dvrSkipIcon(true),

        volume: dvrSvg(
            '<path fill="currentColor" d="M2 9h3.5L10 5v14l-4.5-4H2z"/>' +
            '<path fill="none" stroke="currentColor" stroke-width="1.8"' +
            ' stroke-linecap="round" d="M13.3 10a2.8 2.8 0 0 1 0 4"/>' +
            '<path fill="none" stroke="currentColor" stroke-width="1.8"' +
            ' stroke-linecap="round" d="M15.8 7.8a6 6 0 0 1 0 8.4"/>' +
            '<path fill="none" stroke="currentColor" stroke-width="1.8"' +
            ' stroke-linecap="round" d="M18.4 5.6a9.2 9.2 0 0 1 0 12.8"/>'
        ),

        volumeMid: dvrSvg(
            '<path fill="currentColor" d="M2 9h3.5L10 5v14l-4.5-4H2z"/>' +
            '<path fill="none" stroke="currentColor" stroke-width="1.8"' +
            ' stroke-linecap="round" d="M13.3 10a2.8 2.8 0 0 1 0 4"/>' +
            '<path fill="none" stroke="currentColor" stroke-width="1.8"' +
            ' stroke-linecap="round" d="M15.8 7.8a6 6 0 0 1 0 8.4"/>'
        ),

        volumeNone: dvrSvg(
            '<path fill="currentColor" d="M2 9h3.5L10 5v14l-4.5-4H2z"/>'
        ),

        volumeLow: dvrSvg(
            '<path fill="currentColor" d="M2 9h3.5L10 5v14l-4.5-4H2z"/>' +
            '<path fill="none" stroke="currentColor" stroke-width="1.8"' +
            ' stroke-linecap="round" d="M13.3 10a2.8 2.8 0 0 1 0 4"/>'
        ),

        volumeOff: dvrSvg(
            '<path fill="currentColor" d="M2 9h3.5L10 5v14l-4.5-4H2z"/>' +
            '<path fill="none" stroke="currentColor" stroke-width="1.9"' +
            ' stroke-linecap="round" d="M14.5 9.5l5 5m0-5l-5 5"/>'
        ),

        fullscreen: dvrSvg(
            '<path fill="currentColor" d="M4 9V4h5v2H6v3H4zm11-5h5v5h-2V6h-3V4zM4 15h2v3h3v2H4v-5zm14 0h2v5h-5v-2h3v-3z"/>'
        ),

        close: dvrSvg(
            '<path fill="none" stroke="currentColor" stroke-width="2"' +
            ' stroke-linecap="round" d="M6 6l12 12M18 6L6 18"/>'
        ),

        clip: dvrSvg(
            '<circle cx="6" cy="6.2" r="2.4" fill="none"' +
            ' stroke="currentColor" stroke-width="1.7"/>' +
            '<circle cx="6" cy="17.8" r="2.4" fill="none"' +
            ' stroke="currentColor" stroke-width="1.7"/>' +
            '<path fill="none" stroke="currentColor" stroke-width="1.7"' +
            ' stroke-linecap="round" d="M8.1 7.5 20 17.6M8.1 16.5 20 6.4"/>'
        ),

        pip: dvrSvg(
            '<rect x="2.8" y="5" width="18.4" height="14" rx="2.2"' +
            ' fill="none" stroke="currentColor" stroke-width="1.7"/>' +
            '<rect x="12" y="11.4" width="7.2" height="6"' +
            ' rx="1.2" fill="currentColor"/>'
        ),

        settings: dvrSvg(
            '<path fill="currentColor" d="M19.14 12.94c.04-.3.06-.61.06-.94s-.02-.64-.07-.94l2.03-1.58a.48.48 0 0 0 .12-.61l-1.92-3.32a.48.48 0 0 0-.59-.22l-2.39.96a7 7 0 0 0-1.62-.94l-.36-2.54a.47.47 0 0 0-.48-.41h-3.84a.47.47 0 0 0-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96a.47.47 0 0 0-.59.22L2.83 8.87a.47.47 0 0 0 .12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.48.48 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32a.48.48 0 0 0-.12-.61l-2.08-1.58zM12 15.6A3.6 3.6 0 1 1 12 8.4a3.6 3.6 0 0 1 0 7.2z"/>'
        ),

        theatre: dvrSvg(
            '<rect x="2.4" y="6.4" width="19.2" height="11.2" rx="2"' +
            ' fill="none" stroke="currentColor" stroke-width="1.7"/>' +
            '<path fill="currentColor" d="M5.6 9.2h12.8v1.6H5.6z"/>'
        )
    };

    // ------------------------------------------------------------
    // Effacement automatique de la barre
    // ------------------------------------------------------------
    //
    // La souris est suivie sur le DOCUMENT et non sur l'habillage :
    // en mode direct celui-ci est en `pointer-events: none` pour
    // laisser passer les clics vers le lecteur Twitch, il ne
    // recevrait donc aucun survol. On compare la position du
    // curseur au cadre de l'habillage, qui épouse déjà le lecteur.

    function dvrShowBar() {
        // Twitch owns visibility of the entire controls container.
    }

    // ------------------------------------------------------------
    // SUR LE DIRECT, LA BARRE SUIT CELLE DE TWITCH
    // ------------------------------------------------------------
    //
    // Notre barre est posée SUR le lecteur Twitch, dont les
    // commandes restent utilisables juste dessous : les deux doivent
    // donc apparaître et disparaître ensemble. Avec deux minuteurs
    // indépendants — 2,5 s chez nous, environ 3 s chez eux — la
    // nôtre s'effaçait toujours un peu avant, et on restait devant
    // le lecteur de Twitch tout seul.
    //
    // On ne se fie à aucun nom de classe, ils changent à chaque
    // refonte : on part d'un repère stable (leur bouton lecture) et
    // on remonte ses parents en lisant l'opacité calculée, qui est
    // ce qu'ils animent.

    function dvrSyncBarWithTwitch() {
        dvrRefreshNativeControls();
    }

    // Le VOD est résolu en tâche de fond : le bouton pause peut
    // devenir disponible bien après l'ouverture de la barre.
    var dvrLastPauseKind = null;

    // ------------------------------------------------------------
    // Habillage
    // ------------------------------------------------------------

    function dvrBuildOverlay() {
        dvrOverlay = document.createElement('div');
        dvrOverlay.className = 'tp9dvr tp9dvr-integrated';
        dvrOverlay.innerHTML =
            '<video class="tp9dvr-video" playsinline></video>' +
            '<div class="tp9dvr-status"></div>';
        dvrVideo = dvrQuery('.tp9dvr-video');
        dvrNativeBar = document.createElement('div');
        dvrNativeBar.className = 'tp9dvr-native-bar';
        dvrNativeBar.innerHTML =
            '<div class="tp9dvr-seek-wrap" data-tp9-tip-info data-tp9-tip="Retour arrière">' +
            '<input type="range" class="tp9dvr-seek" min="0" max="1000" value="1000" aria-label="Position dans le direct">' +
            '<span class="tp9dvr-seek-paint"><span class="tp9dvr-zone tp9dvr-zone-vod"></span>' +
            '<span class="tp9dvr-zone tp9dvr-zone-buf"></span><span class="tp9dvr-audio-markers"></span><span class="tp9dvr-head"></span></span>' +
            '<span class="tp9dvr-seek-wait"><span class="tp9dvr-seek-wait-track">' +
            '<span class="tp9dvr-seek-wait-fill"></span></span><span class="tp9dvr-seek-wait-text"></span></span>' +
            '<div class="tp9dvr-preview">' +
                '<div class="tp9dvr-preview-frame"><video class="tp9dvr-preview-video" muted playsinline preload="auto"></video></div>' +
                '<div class="tp9dvr-preview-pill"><span class="tp9dvr-preview-delta"></span><span class="tp9dvr-preview-sep">·</span><span class="tp9dvr-preview-clock"></span></div>' +
            '</div></div>';
        dvrNativeInfo = document.createElement('div');
        dvrNativeInfo.className = 'tp9dvr-native-info';
        dvrNativeInfo.innerHTML =
            '<button class="tp9dvr-btn tp9dvr-back" type="button" aria-label="Reculer de 30 s"' +
            ' data-tp9-tip="Reculer de 30 s"' +
            ' data-tp9-tip-sub="Repart 30 secondes plus tôt que la position actuelle.">' +
            DVR_ICONS.back + '</button>' +
            '<button class="tp9dvr-btn tp9dvr-fwd" type="button" aria-label="Avancer de 30 s"' +
            ' data-tp9-tip="Avancer de 30 s"' +
            ' data-tp9-tip-sub="Se rapproche du direct de 30 secondes.">' +
            DVR_ICONS.forward + '</button>' +
            '<span class="tp9dvr-time"></span>' +
            '<button class="tp9dvr-btn tp9dvr-speed" type="button" aria-label="Vitesse de lecture"' +
            ' data-tp9-tip="Vitesse de lecture"' +
            ' data-tp9-tip-sub="De x0,5 à x2, dans le VOD ou la mémoire. Au retour au direct, on repasse en vitesse normale."' +
            ' style="display:none">1×</button>' +
            '<button class="tp9dvr-live" type="button" aria-label="Revenir au direct">' +
            '<span class="tp9dvr-live-dot"></span>DIRECT</button>' +
            '<button class="tp9dvr-btn tp9dvr-settings" type="button" aria-label="Réglages du lecteur"' +
            ' data-tp9-tip="Réglages du lecteur"' +
            ' data-tp9-tip-sub="Mémoire du retour arrière et pas du volume à la molette.">' +
            DVR_ICON_PLAYER_SETTINGS + '</button>';
        translateStatic(dvrNativeBar);
        translateStatic(dvrNativeInfo);
        positionDvrOverlay();
        attachTooltips(dvrNativeBar);
        attachTooltips(dvrNativeInfo);
        dvrSettingsFloat = dvrMakeFloatingMenu('tp9dvr-settings-menu');
        dvrSpeedFloat = dvrMakeFloatingMenu('tp9dvr-speed-menu');
        attachTooltips(dvrSettingsFloat);
        dvrWireControls();
        watchMenuOutsideClick();
    }

    // Un clic ailleurs referme le menu de qualité. En capture : en
    // mode direct l'habillage laisse passer les clics, ils
    // n'arriveraient jamais jusqu'à lui.
    //
    // Posé UNE fois pour toutes, jamais à chaque construction de
    // l'habillage : celui-ci se reconstruit à chaque ouverture, et
    // les écouteurs se seraient empilés sur le document, qui lui ne
    // disparaît jamais.
    var menuClickWatched = false;

    function watchMenuOutsideClick() {
        if (menuClickWatched) {
            return;
        }

        menuClickWatched = true;

        document.addEventListener(
            'click',
            function (event) {
                if (!dvrMenuOpen || !dvrOverlay) {
                    return;
                }

                var target = event.target;

                if (
                    target.closest &&
                    (
                        target.closest('.tp9dvr-menu') ||
                        target.closest('.tp9dvr-settings') ||
                        target.closest('.tp9dvr-speed') ||
                        target.closest('[data-a-target="player-settings-button"]')
                    )
                ) {
                    return;
                }

                dvrCloseMenu();
            },
            true
        );
    }

    // En plein écran, seul le contenu de l'élément plein écran est
    // visible : l'habillage doit y déménager, sinon il disparaît.

    var dvrStatusTimer = null;

    // `transient` : message posé par-dessus le direct, qui doit
    // donc disparaître au lieu de masquer le stream.
    function dvrSetStatus(text, transient) {
        if (!dvrOverlay) {
            return;
        }

        var node = dvrQuery('.tp9dvr-status');

        if (!node) {
            return;
        }

        if (dvrStatusTimer) {
            clearTimeout(dvrStatusTimer);

            dvrStatusTimer = null;
        }

        node.textContent = text || '';

        node.style.display = text ? 'flex' : 'none';

        if (text && transient) {
            dvrStatusTimer = setTimeout(
                function () {
                    dvrStatusTimer = null;

                    dvrSetStatus('');
                },
                6000
            );
        }
    }

    // ------------------------------------------------------------
    // QUALITÉ
    // ------------------------------------------------------------
    //
    // hls.js expose les rendus du flux qu'IL lit — donc ceux de la
    // source en cours, VOD ou mémoire. La mémoire est reconstruite
    // à partir d'un seul rendu (celui que le lecteur Twitch
    // téléchargeait) : elle n'en proposera qu'un, et le bouton se
    // grise de lui-même. C'est honnête, et c'est mieux qu'un menu
    // qui promettrait un choix inexistant.

    var dvrMenuOpen = false;

    // NOTRE choix, et non celui que hls.js veut bien avouer. Son
    // getter « currentLevel » ne renvoie le nouveau rendu qu'une
    // fois le changement réellement appliqué : le libellé affichait
    // donc toujours le rendu PRÉCÉDENT — clic sur 160p, le bouton
    // restait à « 1080p », puis clic sur 1080p et il passait à
    // « 160p ». -1 = Auto.
    var dvrManualLevel = -1;
    var dvrRequestedQuality = 'Auto';

    function dvrLevelName(level) {
        if (!level) {
            return '';
        }

        if (level.height) {
            var fps =
                level.attrs &&
                parseFloat(level.attrs['FRAME-RATE']);

            return (
                level.height + 'p' +
                (fps && fps > 35 ? '60' : '')
            );
        }

        if (level.name) {
            return level.name;
        }

        return Math.round((level.bitrate || 0) / 1000) + ' kb/s';
    }

    function dvrQualityLevels() {
        if (!dvrHls || !dvrHls.levels) {
            return [];
        }

        return dvrHls.levels;
    }

    // Sur le direct, l'image vient du lecteur de Twitch : ni
    // hls.js ni nos niveaux ne savent ce qui est joué, et le
    // bouton se contentait du mot « Qualité ». Sa <video>, elle,
    // le sait — sa hauteur EST le rendu courant. La cadence, que
    // rien n'expose, se déduit du compteur d'images décodées
    // relevé d'un tick à l'autre.

    // Tant que la hauteur n'est pas connue (lecteur pas encore
    // démarré, pub en cours), le mot seul reste préférable à un
    // bouton vide.

    // Ce que le bouton affiche en ce moment : Twitch change de
    // rendu tout seul en Auto, et dvrRefreshControls ne tourne
    // pas à chaque changement. Le tick relit donc le libellé,
    // mais n'écrit que s'il a bougé — toucher textContent à
    // 4 Hz relancerait une mise en page pour rien.

    function dvrSettingsMenu() {
        return dvrOverlay
            ? dvrSettingsFloat
            : null;
    }

    // La barre ne s'efface pas sous un panneau ouvert : il y en a
    // deux maintenant, et dvrMenuOpen doit dire « l'un OU l'autre ».
    function dvrMenusOpen() {
        var settings = dvrSettingsMenu();

        return !!(
            (settings && settings.classList.contains('tp9dvr-menu-on')) ||
            (dvrSpeedFloat && dvrSpeedFloat.classList.contains('tp9dvr-menu-on'))
        );
    }

    function dvrCloseSettingsMenu() {
        var menu = dvrSettingsMenu();

        if (menu) {
            menu.classList.remove('tp9dvr-menu-on');
        }

        dvrMenuOpen = dvrMenusOpen();
    }

    function dvrCloseMenu() {
        dvrCloseSettingsMenu();
        dvrCloseSpeedMenu();
    }

    // Le menu de qualité était collé au bord droit du lecteur, très
    // loin du bouton qui l'ouvre. Les panneaux se posent maintenant
    // juste au-dessus de LEUR bouton, centrés sur lui, et recadrés
    // s'ils débordent d'un côté.
    // Le menu est en position fixe : on le pose au-dessus de son
    // bouton, centré, sans déborder du lecteur. En plein écran il
    // doit vivre DANS l'élément affiché, sinon il serait invisible.
    function dvrPlaceMenu(menu, button) {
        if (!menu) return;
        var host = document.fullscreenElement || document.body;
        if (menu.parentNode !== host) host.appendChild(menu);
        var video = (dvrLiveVideo && dvrLiveVideo.isConnected) ? dvrLiveVideo : findPlaybackVideo();
        var player = video && video.closest('.video-player, [data-a-target="video-player"]');
        var frame = player
            ? player.getBoundingClientRect()
            : { left: 0, right: window.innerWidth, bottom: window.innerHeight };
        var width = menu.offsetWidth;
        var anchor = (button && button.isConnected) ? button.getBoundingClientRect() : null;
        var left = anchor
            ? anchor.left + anchor.width / 2 - width / 2
            : frame.right - width - 12;
        left = Math.max(frame.left + 8, Math.min(left, frame.right - width - 8));
        var above = anchor ? anchor.top - 10 : frame.bottom - 60;
        menu.style.left = Math.round(left) + 'px';
        menu.style.right = 'auto';
        menu.style.top = 'auto';
        menu.style.bottom = Math.round(window.innerHeight - above) + 'px';
    }

    // ------------------------------------------------------------
    // RÉGLAGES DU RETOUR ARRIÈRE, SUR LE LECTEUR
    // ------------------------------------------------------------
    //
    // Armer la mémoire, choisir sa profondeur et l'ouverture
    // automatique se faisaient à l'autre bout de la page, dans le
    // menu du bouclier. Ces trois réglages ne concernent que cette
    // barre : ils vivent donc aussi ici, sous une roue dentée.
    //
    // Chaque ligne garde son infobulle : une option qui coûte de la
    // RAM doit dire ce qu'elle coûte, sinon on la coche sans savoir.
    //
    // Les réglages restent DOUBLÉS dans le menu du bouclier, et ce
    // n'est pas un oubli : sans mémoire ni VOD, le bouton ⏪ est
    // grisé et cette barre ne s'ouvre pas — il faut bien pouvoir
    // armer la chaîne de quelque part.

    function dvrSettingsChannel() {
        return dvrChannelInUse || getTestChannel();
    }

    function dvrRenderSettingsMenu() {
        var menu = dvrSettingsMenu();

        if (!menu) {
            return;
        }

        var channel = dvrSettingsChannel();

        var blocked = dvrMemoryBlocked(channel);

        // Grisé plutôt que retiré : l'option existe toujours, elle
        // n'a simplement rien à faire ici — et son infobulle le dit,
        // sans quoi un interrupteur mort passe pour une panne.
        var armed = isDvrChannelArmed(channel) && !blocked;
        var autoArmed =
            !blocked &&
            dvrAutoArmedFor(channel) &&
            !dvrArmedByHand(channel);
        var seconds =
            pageConfig.dvrBufferSeconds ||
            DEFAULT_DVR_BUFFER_SECONDS;

        var index = DVR_BUFFER_STEPS.indexOf(seconds);

        if (index < 0) {
            index = DVR_BUFFER_STEPS.indexOf(
                DEFAULT_DVR_BUFFER_SECONDS
            );
        }

        menu.innerHTML =

            '<div class="tp9dvr-set-head">Retour arrière</div>' +

            '<label class="tp9dvr-set-row' +
                (blocked ? ' tp9dvr-set-row-off' : '') + '"' +
                ' data-tp9-tip="' +
                (blocked
                    ? 'Inutile sur cette chaîne'
                    : autoArmed
                        ? 'Armée automatiquement'
                        : 'Garder cette chaîne en mémoire') +
                '" data-tp9-tip-sub="' +
                (blocked
                    ? 'Cette chaîne a un VOD : il couvre tout le stream, la mémoire est inutile ici.'
                    : autoArmed
                        ? 'Pas de VOD : l\'option « Auto · chaînes sans VOD » la garde en mémoire.'
                    : tt('Enregistre les dernières minutes de ' + escapeHTML(channel || 'cette chaîne') + ' en RAM pour pouvoir les rejouer.', 'Keeps the last minutes of ' + escapeHTML(channel || 'this channel') + ' in RAM to replay them.')) +
                '">' +
                '<span class="tp9dvr-set-label">' + tt('Mémoire · ', 'Memory · ') +
                    escapeHTML(channel || '—') +
                '</span>' +
                '<span class="tp9dvr-set-switch">' +
                    '<input type="checkbox" class="tp9dvr-set-armed"' +
                    (armed ? ' checked' : '') +
                    (channel && !blocked && !autoArmed ? '' : ' disabled') + '>' +
                    '<span class="tp9dvr-set-track"></span>' +
                '</span>' +
            '</label>' +
            '<label class="tp9dvr-set-row"' +
                ' data-tp9-tip="Mémoire automatique sans VOD"' +
                ' data-tp9-tip-sub="Mémoire lancée toute seule sur les chaînes sans VOD.">' +
                '<span class="tp9dvr-set-label">Auto · chaînes sans VOD</span>' +
                '<span class="tp9dvr-set-switch">' +
                    '<input type="checkbox" class="tp9dvr-set-auto"' +
                    (pageConfig.dvrAutoNoVod ? ' checked' : '') + '>' +
                    '<span class="tp9dvr-set-track"></span>' +
                '</span>' +
            '</label>' +
            '<div class="tp9dvr-set-block' +
                (armed ? '' : ' tp9dvr-set-idle') + '"' +
                ' data-tp9-tip="Profondeur gardée en mémoire"' +
                ' data-tp9-tip-sub="Plus elle est longue, plus elle prend de RAM. 30 s minimum.">' +
                '<div class="tp9dvr-set-line">' +
                    '<span class="tp9dvr-set-label">Profondeur</span>' +
                    '<span class="tp9dvr-set-value">' +
                        escapeHTML(dvrBufferLabel(seconds)) +
                    '</span>' +
                '</div>' +

                // L'avancement de l'enregistrement ne vit plus ici :
                // il fallait ouvrir un menu pour lire une valeur qui
                // bouge à la seconde. Il est passé au-dessus de la
                // timeline (voir dvrUpdateBufferMeta).

                '<input type="range" class="tp9dvr-set-range" min="0" max="' +
                    (DVR_BUFFER_STEPS.length - 1) +
                    '" step="1" value="' + index + '">' +
                '<div class="tp9dvr-set-hint"></div>' +
            '</div>' +

            '<div class="tp9dvr-set-foot"></div>' +

            '<div class="tp9dvr-set-head">Volume</div>' +
            '<div class="tp9dvr-set-block"' +
                ' data-tp9-tip="Pas du volume à la molette"' +
                ' data-tp9-tip-sub="De combien le son monte ou descend à chaque cran de molette sur le lecteur.">' +
                '<div class="tp9dvr-set-line">' +
                    '<span class="tp9dvr-set-label">Molette</span>' +
                    '<span class="tp9dvr-set-value">' + dvrWheelStep() + tt(' % par cran', '% per notch') + '</span>' +
                '</div>' +
                '<div class="tp9dvr-set-steps">' +
                    WHEEL_VOLUME_STEPS.map(function (step) {
                        return '<button type="button" class="tp9dvr-set-step' +
                            (step === dvrWheelStep() ? ' tp9dvr-set-step-on' : '') +
                            '" data-step="' + step + '">' + step + ' %</button>';
                    }).join('') +
                '</div>' +
            '</div>' +
            '<label class="tp9dvr-set-row"' +
                ' data-tp9-tip="' + tt('Normaliser le son', 'Normalize audio') + '"' +
                ' data-tp9-tip-sub="' + tt(
                    'Compresseur multibande : rapproche les sons forts et faibles, par exemple un micro trop fort face à la vidéo qu\'il regarde.',
                    'Multiband compressor: brings loud and quiet sounds closer, e.g. a mic too loud compared to the video being watched.'
                ) + '">' +
                '<span class="tp9dvr-set-label">' + tt('Normaliser le son', 'Normalize audio') + '</span>' +
                '<span class="tp9dvr-set-switch">' +
                    '<input type="checkbox" class="tp9dvr-set-norm"' +
                    (pageConfig.audioNormalize ? ' checked' : '') + '>' +
                    '<span class="tp9dvr-set-track"></span>' +
                '</span>' +
            '</label>';

        dvrUpdateSettingsHint();

        translateStatic(menu);

        dvrWireSettingsMenu();
    }

    // « preview » : la valeur que le curseur affiche pendant qu'on le
    // tire, avant enregistrement.
    function dvrUpdateSettingsHint(preview) {
        var menu = dvrSettingsMenu();

        if (!menu) {
            return;
        }

        var seconds =
            preview ||
            pageConfig.dvrBufferSeconds ||
            DEFAULT_DVR_BUFFER_SECONDS;

        var channel = dvrSettingsChannel();

        var blocked = dvrMemoryBlocked(channel);

        var armed = isDvrChannelArmed(channel) && !blocked;

        var held = armed ? dvrBufferRawDepthFor(channel) : 0;

        // ---- ce que la profondeur choisie coûtera ----

        var hint = menu.querySelector('.tp9dvr-set-hint');

        if (hint) {
            hint.textContent =
                tt('Plafond ≈ ', 'Cap ≈ ') +
                formatBytes(dvrEstimateBytes(seconds)) +
                tt(' de RAM · ', ' of RAM · ') +
                (
                    getLiveThroughputBps()
                        ? tt('d\'après ton débit mesuré', 'based on your measured bitrate')
                        : tt('estimation, aucun débit mesuré pour l\'instant', 'estimate, no bitrate measured yet')
                );
        }

        var foot = menu.querySelector('.tp9dvr-set-foot');

        if (!foot) {
            return;
        }

        var parts = [];

        if (held > 0) {
            parts.push(
                held >= DVR_MIN_BUFFER_SECONDS
                    ? tt('Mémoire : ', 'Memory: ') + dvrFormatReach(held) + tt(' rejouables', ' replayable')
                    : tt('Mémoire : ', 'Memory: ') + Math.round(held) + tt(' s sur les ', ' s of the ') +
                        DVR_MIN_BUFFER_SECONDS + tt(' s qu\'il faut pour reculer', ' s needed to go back')
            );
        } else if (blocked) {
            parts.push(tt('Mémoire : coupée, le VOD couvre déjà tout', 'Memory: off, the VOD already covers everything'));
        } else if (armed) {
            parts.push(tt('Mémoire : rien d\'enregistré pour l\'instant', 'Memory: nothing recorded yet'));
        }

        var vod = dvrVodInfoFor(channel);

        if (vod) {
            parts.push(
                tt('VOD : jusqu\'à ', 'VOD: up to ') +
                dvrFormatReach(dvrVodDepthSeconds(vod))
            );
        }

        foot.textContent = parts.join(' · ');
    }

    // Tant que le curseur est tenu, le tick n'a pas à réécrire les
    // chiffres sous la main : c'est l'aperçu du glissement qui
    // commande.
    var dvrSettingsDragging = false;

    var dvrSettingsTickAt = 0;

    // Le panneau reste ouvert pendant que la mémoire se remplit :
    // il doit donc vivre, pas afficher une photo prise à
    // l'ouverture. Deux fois par seconde suffit pour des chiffres
    // qui bougent à la seconde.
    function dvrTickSettingsMenu() {
        var menu = dvrSettingsMenu();

        if (!menu || !menu.classList.contains('tp9dvr-menu-on') || dvrSettingsDragging) {
            return;
        }

        var now = Date.now();

        if ((now - dvrSettingsTickAt) < 500) {
            return;
        }

        dvrSettingsTickAt = now;

        // L'armement a pu changer depuis le menu du bouclier : là il
        // faut reconstruire, le bloc de profondeur se grise avec lui.
        var box = menu.querySelector('.tp9dvr-set-armed');

        if (box && box.checked !== isDvrChannelArmed(dvrSettingsChannel())) {
            dvrRenderSettingsMenu();

            return;
        }

        dvrUpdateSettingsHint();
    }

    function dvrWireSettingsMenu() {
        var menu = dvrSettingsMenu();

        if (!menu) {
            return;
        }

        var armedBox = menu.querySelector('.tp9dvr-set-armed');

        if (armedBox) {
            armedBox.addEventListener(
                'change',
                function (event) {
                    setDvrChannelArmed(dvrSettingsChannel(), event.target.checked);

                    if (dashboard) {
                        renderDashboardSettings();
                    }

                    // Le panneau se reconstruit : le bloc de
                    // profondeur se grise ou se réveille avec lui.
                    dvrRenderSettingsMenu();

                    dvrPlaceMenu(menu, dvrQuery('.tp9dvr-settings'));

                    syncDvrMemorySuppression();
                }
            );
        }

        var autoBox = menu.querySelector('.tp9dvr-set-auto');
        if (autoBox) {
            autoBox.addEventListener(
                'change',
                function (event) {
                    setDvrAutoNoVod(event.target.checked);
                    dvrRenderSettingsMenu();
                    dvrPlaceMenu(menu, dvrQuery('.tp9dvr-settings'));
                }
            );
        }
        var normBox = menu.querySelector('.tp9dvr-set-norm');
        if (normBox) {
            normBox.addEventListener(
                'change',
                function (event) {
                    setAudioNormalize(event.target.checked);
                }
            );
        }
        Array.prototype.forEach.call(
            menu.querySelectorAll('.tp9dvr-set-step'),
            function (button) {
                button.addEventListener('click', function () {
                    pageConfig.wheelVolumeStep = parseInt(button.getAttribute('data-step'), 10);
                    saveConfig(pageConfig);
                    dvrRenderSettingsMenu();
                    dvrPlaceMenu(menu, dvrQuery('.tp9dvr-settings'));
                });
            }
        );
        var range = menu.querySelector('.tp9dvr-set-range');

        if (range) {

            // L'estimation suit le curseur pendant qu'on le tire,
            // mais on n'enregistre qu'au relâchement.
            range.addEventListener(
                'input',
                function (event) {
                    dvrSettingsDragging = true;

                    var value =
                        DVR_BUFFER_STEPS[
                            parseInt(event.target.value, 10)
                        ] ||
                        DEFAULT_DVR_BUFFER_SECONDS;

                    var label = menu.querySelector('.tp9dvr-set-value');

                    if (label) {
                        label.textContent = dvrBufferLabel(value);
                    }

                    dvrUpdateSettingsHint(value);
                }
            );

            range.addEventListener(
                'change',
                function (event) {
                    dvrSettingsDragging = false;

                    pageConfig.dvrBufferSeconds =
                        DVR_BUFFER_STEPS[
                            parseInt(event.target.value, 10)
                        ] ||
                        DEFAULT_DVR_BUFFER_SECONDS;

                    saveConfig(pageConfig);

                    broadcastConfig();

                    dvrUpdateSettingsHint();

                    if (dashboard) {
                        renderDashboardSettings();
                    }
                }
            );
        }
    }

    function dvrToggleSettingsMenu() {
        var menu = dvrSettingsMenu();

        if (!menu) {
            return;
        }

        var open = menu.classList.contains('tp9dvr-menu-on');

        dvrCloseMenu();

        if (open) {
            return;
        }

        dvrRenderSettingsMenu();

        menu.classList.add('tp9dvr-menu-on');

        dvrMenuOpen = true;

        dvrPlaceMenu(menu, dvrQuery('.tp9dvr-settings'));

        dvrShowBar();
    }

    // ------------------------------------------------------------
    // COMMANDES QUI APPARTIENNENT À TWITCH
    // ------------------------------------------------------------
    //
    // Découper un clip ou passer en mode cinéma n'a pas d'équivalent
    // de notre côté : un clip se taille dans le direct, et le mode
    // cinéma réagence la PAGE. On clique donc le bouton de Twitch
    // depuis le nôtre. Les sélecteurs dépendent de son markup —
    // s'ils ne répondent plus, notre bouton disparaît au lieu de
    // faire semblant.

    var DVR_TWITCH_CONTROLS = {
        clip: [
            '[data-a-target="player-clip-button"]',
            '[data-test-selector="player-clip-button"]',
            'button[aria-label="Clip"]',
            'button[aria-label="Créer un clip"]',
            'button[aria-label*="clip" i]'
        ],

        theatre: [
            '[data-a-target="player-theatre-mode-button"]',
            'button[aria-label*="Mode studio" i]',
            'button[aria-label*="Mode cinéma" i]',
            'button[aria-label*="cinéma" i]',
            'button[aria-label*="theatre" i]',
            'button[aria-label*="theater" i]'
        ],

        pip: [
            '[data-a-target="player-picture-by-picture-button"]',
            '[data-a-target="player-pip-button"]',
            'button[aria-label="Miniature"]',
            'button[aria-label*="miniature" i]',
            'button[aria-label*="picture" i]'
        ],

        // Le plein écran aussi s'emprunte, et c'était le seul à ne
        // pas l'être : findPlayer() renvoie le premier ancêtre de la
        // vidéo assez grand, qui n'est PAS l'élément que Twitch met
        // en plein écran. On se retrouvait sur un plein écran amputé
        // — ni notre barre, ni les commandes de Twitch — dont seul
        // Échap permettait de sortir.
        fullscreen: [
            '[data-a-target="player-fullscreen-button"]',
            'button[aria-label="Plein écran"]',
            'button[aria-label*="plein écran" i]',
            'button[aria-label*="fullscreen" i]'
        ]
    };

    // La roue dentée de Twitch et l'entrée « Qualité » de son menu :
    // sur le direct, c'est son lecteur qui a l'image, donc lui qui a
    // la qualité (voir dvrOpenTwitchQuality).
    var DVR_TWITCH_SETTINGS = [
        '[data-a-target="player-settings-button"]',
        'button[aria-label="Paramètres"]',
        'button[aria-label="Settings"]',
        'button[aria-label*="paramètre" i]'
    ];

    // Comment savoir que le menu de Twitch est DÉJÀ ouvert : son
    // bouton l'annonce (aria-expanded), et à défaut le menu lui-même
    // n'existe dans le DOM que déplié.
    var DVR_TWITCH_SETTINGS_MENU = [
        '[data-a-target="player-settings-menu"]',
        '[data-a-target="player-settings-menu-item-quality"]',
        '[data-a-target="player-settings-submenu-quality-option"]'
    ];

    var DVR_TWITCH_QUALITY_ITEM = [
        '[data-a-target="player-settings-menu-item-quality"]',
        '[data-a-target="player-settings-submenu-quality-option"]'
    ];

    // Le lecteur d'abord, la page ensuite : plusieurs de ces boutons
    // vivent HORS du conteneur que findPlayer renvoie, et s'y
    // limiter était la raison pour laquelle « clip » et
    // « miniature » disparaissaient purement et simplement.
    //
    // Le try/catch couvre les sélecteurs à drapeau « i », qu'un
    // navigateur ancien refuserait en bloc.
    function dvrQueryTwitch(list) {
        var root = findPlayer();

        for (var i = 0; i < list.length; i++) {
            try {
                var found =
                    (root && root.querySelector(list[i])) ||
                    document.querySelector(list[i]);

                if (found) {
                    return found;
                }
            } catch (e) {}
        }

        return null;
    }

    function dvrTwitchControl(name) {
        return dvrQueryTwitch(DVR_TWITCH_CONTROLS[name] || []);
    }

    // Lire l'état du menu de Twitch au moment du CLIC ne marche
    // pas, et c'est ce qui faisait échouer les deux corrections
    // précédentes : Twitch referme son menu dès le mousedown, sur un
    // clic n'importe où en dehors — donc y compris sur notre bouton,
    // qui vit dans un habillage à part. Quand notre gestionnaire de
    // clic tourne, le menu est déjà parti ; on le voyait fermé et on
    // le rouvrait aussitôt.
    //
    // On relève donc son état au pointerdown, qui précède le
    // mousedown, avant que Twitch n'ait eu la main.
    var dvrTwitchQualityWasOpen = false;

    // Notre propre minuteur est l'autre suspect : un second clic
    // arrivé dans les 140 ms rouvrirait « Qualité » par-dessus la
    // fermeture qu'on vient de demander.
    var dvrTwitchQualityTimer = null;

    function dvrTwitchQualityOpen() {
        var gear = dvrQueryTwitch(DVR_TWITCH_SETTINGS);

        return !!(
            (gear && gear.getAttribute('aria-expanded') === 'true') ||
            dvrQueryTwitch(DVR_TWITCH_SETTINGS_MENU)
        );
    }

    function dvrOpenTwitchQuality() {
        var wasOpen = dvrTwitchQualityWasOpen;

        dvrTwitchQualityWasOpen = false;

        if (dvrTwitchQualityTimer) {
            clearTimeout(dvrTwitchQualityTimer);

            dvrTwitchQualityTimer = null;
        }

        var gear = dvrQueryTwitch(DVR_TWITCH_SETTINGS);

        if (!gear) {
            dvrSetStatus(
                tt('Twitch ne propose pas ses réglages ici.', 'Twitch has no settings here.'),
                true
            );

            return;
        }

        // Il était ouvert quand on a appuyé : ce clic-ci le FERME.
        // Le plus souvent Twitch s'en est déjà chargé lui-même, et
        // il ne reste alors rien à faire — cliquer la roue dentée le
        // rouvrirait.
        if (wasOpen) {
            if (dvrTwitchQualityOpen()) {
                try {
                    gear.click();
                } catch (e) {}
            }

            return;
        }

        try {
            gear.click();
        } catch (e) {
            return;
        }

        // Le menu de Twitch n'est monté qu'après le clic : on le
        // laisse arriver avant de viser « Qualité ».
        dvrTwitchQualityTimer = setTimeout(
            function () {
                dvrTwitchQualityTimer = null;

                var item = dvrQueryTwitch(DVR_TWITCH_QUALITY_ITEM);

                if (item) {
                    try {
                        item.click();
                    } catch (e) {}
                }
            },
            140
        );
    }

    function dvrBindVideoEvents(video) {
        if (!video || video.__tp9DvrEventsBound) {
            return;
        }
        video.__tp9DvrEventsBound = true;
        video.addEventListener('ended', function () {
            if (typeof expVodHandleVodEnded === 'function' && expVodHandleVodEnded()) {
                return;
            }
            dvrEnterLiveMode();
        });
        video.addEventListener('play', dvrRefreshControls);
        video.addEventListener('pause', dvrRefreshControls);
        video.addEventListener('pause', dvrOnReplayPause);
        ['seeked', 'canplay', 'playing'].forEach(function (type) {
            video.addEventListener(type, dvrCheckJumpDone);
        });
        ['loadeddata', 'canplay', 'playing', 'seeked'].forEach(function (type) {
            video.addEventListener(type, function () {
                if (typeof expVodCheckCurtainReady === 'function') {
                    expVodCheckCurtainReady();
                }
            });
        });
        video.tabIndex = -1;
        video.addEventListener('pointerdown', function () {
            video.focus({ preventScroll: true });
        });
    }

    function dvrWireControls() {
        var seek = dvrQuery('.tp9dvr-seek');
        var wrap = dvrQuery('.tp9dvr-seek-wrap');
        dvrQuery('.tp9dvr-live').addEventListener('click', function () {
            var wasAlreadyLive = dvrIsLive() && !dvrIsLivePaused();
            if (dvrStreamEnded() && wasAlreadyLive) {
                var ch = dvrChannelInUse || getTestChannel();
                if (ch) {
                    streamEnd = null;
                    delete dvrVodCache[ch];
                }
                rescueLivePlayerIfStuck(true);
                dvrRefreshControls();
                return;
            }
            if (!dvrStreamEnded() && typeof expVodLockLiveReturn === 'function' && expVodLockLiveReturn()) {
                expVodSnapToVodEdge(true);
                return;
            }
            dvrEnterLiveMode();
            if (wasAlreadyLive && !dvrStreamEnded()) {
                rescueLivePlayerIfStuck(true);
            }
        });
        dvrQuery('.tp9dvr-settings').addEventListener('click', dvrToggleSettingsMenu);
        dvrQuery('.tp9dvr-back').addEventListener('click', function () {
            dvrShowSkipHint(true);
            dvrGoToOffset(dvrAimOffset() + DVR_SKIP_SECONDS);
        });
        dvrQuery('.tp9dvr-speed').addEventListener('click', dvrToggleSpeedMenu);
        dvrQuery('.tp9dvr-fwd').addEventListener('click', function () {
            if (dvrIsLive()) return;
            if (
                !dvrStreamEnded() &&
                typeof expVodLockLiveReturn === 'function' &&
                expVodLockLiveReturn() &&
                !(typeof expVodIsRewoundFromVodEdge === 'function' && expVodIsRewoundFromVodEdge())
            ) {
                return;
            }
            dvrShowSkipHint(false);
            dvrGoToOffset(Math.max(1, dvrAimOffset() - DVR_SKIP_SECONDS));
        });
        seek.addEventListener('pointerdown', function () { dvrScrubbing = true; });
        seek.addEventListener('pointercancel', function () { dvrScrubbing = false; });
        seek.addEventListener('pointerup', function () { dvrScrubbing = false; });
        seek.addEventListener('input', function () {
            dvrScrubbing = true;
            dvrPaintTimeline(dvrTimelineMax(dvrChannelInUse));
        });
        seek.addEventListener('change', function () {
            dvrScrubbing = false;
            var tMax = dvrTimelineMax(dvrChannelInUse);
            var fracLeft = 1 - Number(seek.value) / 1000;
            if (!dvrStreamEnded() && typeof expVodLockLiveReturn === 'function' && expVodLockLiveReturn()) {
                var eOff = typeof expVodCurrentEdgeOffset === 'function' ? expVodCurrentEdgeOffset() : 30;
                var relSpan = Math.max(1, tMax - eOff);
                dvrGoToOffset(eOff + relSpan * fracLeft);
                return;
            }
            dvrGoToOffset(Math.max(1, tMax * fracLeft));
        });
        seek.addEventListener('blur', function () { dvrScrubbing = false; });
        wrap.addEventListener('mousemove', function (event) {
            dvrTrackHover(wrap, event.clientX);
            if (wrap.classList.contains('tp9dvr-seek-off')) {
                dvrKeepSeekTooltip(wrap);
            }
        });
        wrap.addEventListener('mouseleave', function () {
            dvrHoverOffset = null;
            if (typeof dvrPreviewHide === 'function') {
                dvrPreviewHide();
            }
        });
        dvrBindVideoEvents(dvrVideo);

        function stop(event) {
            event.preventDefault();
            event.stopImmediatePropagation();
        }
        function click(event) {
            var quality = event.target.closest('[data-a-target="player-settings-submenu-quality-option"]');
            if (quality && !dvrIsLive() && dvrHls) {
                dvrUseTwitchQuality(quality.textContent);
            }
            var controls = dvrNativeControls();
            if (!controls) return;
            if (!controls.contains(event.target)) return;
            if (event.target.closest('[data-a-target="player-play-pause-button"]')) {
                // Clic relayé par nous-mêmes vers la pause de Twitch.
                if (dvrNativeBypass) return;
                stop(event);
                dvrTogglePlayback();
            } else if (!dvrIsLive() && event.target.closest('[data-a-target="seventv-player-picture-in-picture-button"], [data-a-target="player-pip-button"], #tp_pip_btn')) {
                stop(event);
                var action = document.pictureInPictureElement
                    ? document.exitPictureInPicture() : dvrVideo.requestPictureInPicture();
                if (action && action.catch) action.catch(function () {});
            }
        }
        function keyboard(event) {
            if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
            if (event.target.closest('input, textarea, select, button, [role="textbox"], [contenteditable="true"]')) return;
            var player = dvrLiveVideo && dvrLiveVideo.closest('.video-player');
            var overReplay = !dvrIsLive() && dvrOverlay &&
                (dvrOverlay.contains(event.target) || dvrOverlay.matches(':hover'));
            if (!player || !(player.contains(event.target) || player.matches(':hover') || overReplay)) return;
            var key = event.key.toLowerCase();
            if (key === 'k' || key === ' ') {
                stop(event); dvrTogglePlayback();
            } else if (key === 'arrowleft' || key === 'arrowright') {
                if (
                    key === 'arrowright' &&
                    !dvrStreamEnded() &&
                    typeof expVodLockLiveReturn === 'function' &&
                    expVodLockLiveReturn() &&
                    !(typeof expVodIsRewoundFromVodEdge === 'function' && expVodIsRewoundFromVodEdge())
                ) {
                    stop(event);
                    return;
                }
                stop(event);
                dvrGoToOffset(Math.max(1, dvrAimOffset() + (key === 'arrowleft' ? 10 : -10)));
            }
        }
        document.addEventListener('click', click, true);
        document.addEventListener('keydown', keyboard, true);
        dvrNativeUnbind = function () {
            document.removeEventListener('click', click, true);
            document.removeEventListener('keydown', keyboard, true);
            dvrRestoreNativeControls();
        };
    }

    // ------------------------------------------------------------
    // UN SEUL CODEC VIDÉO PAR SOURCE
    // ------------------------------------------------------------
    //
    // Les VOD récents de Twitch proposent certains rendus en HEVC ou
    // AV1 à côté du H.264. Passer de l'un à l'autre en cours de
    // lecture (Auto, ou la qualité recopiée de Twitch) demande au
    // navigateur de changer de décodeur au vol : Brave refuse, d'où
    // « bufferAddCodecError » / « bufferIncompatibleCodecsError » et
    // un VOD condamné. On ne garde que le H.264 quand il y en a — lu
    // partout — et on ne mélange jamais deux familles.
    function dvrCodecFamily(level) {
        var codec = String((level && (level.videoCodec ||
            (level.attrs && level.attrs.CODECS))) || '').toLowerCase();
        if (/avc[13]/.test(codec)) return 'avc';
        if (/hvc1|hev1/.test(codec)) return 'hevc';
        if (/av01/.test(codec)) return 'av1';
        return codec ? 'autre' : '';
    }

    function dvrLevelCodecs() {
        var seen = [];
        dvrQualityLevels().forEach(function (level) {
            var codec = (level.videoCodec || level.audioCodec || '?');
            if (seen.indexOf(codec) < 0) seen.push(codec);
        });
        return seen.join(', ') || 'inconnus';
    }

    function dvrKeepOneCodec() {
        var levels = dvrQualityLevels();
        if (levels.length < 2 || typeof dvrHls.removeLevel !== 'function') return;
        var families = levels.map(dvrCodecFamily);
        var keep = families.indexOf('avc') >= 0 ? 'avc' : families[0];
        var removed = [];
        for (var i = levels.length - 1; i >= 0; i--) {
            // Codec non annoncé (audio seul, vieux manifest) : on garde.
            if (!families[i] || families[i] === keep) continue;
            removed.push(dvrLevelName(levels[i]) + ' ' + families[i]);
            try {
                dvrHls.removeLevel(i);
            } catch (e) {}
        }
        if (removed.length) {
            console.log('[TwitchProxy][DVR] Rendus écartés (autre codec) :', removed);
        }
    }

    function dvrUseTwitchQuality(label) {
        dvrRequestedQuality = (label || 'Auto').trim();
        if (!dvrHls) return;
        if (
            typeof expVodAdblockOn === 'function' &&
            expVodAdblockOn() &&
            typeof expVodSwitchDirectRendition === 'function' &&
            expVodSwitchDirectRendition(dvrRequestedQuality)
        ) {
            return;
        }
        var requested = dvrRequestedQuality.replace(/\(Source\)/i, '').trim();
        if (/^auto$/i.test(requested)) {
            dvrManualLevel = -1;
            dvrHls.currentLevel = -1;
            return;
        }
        var levels = dvrQualityLevels();
        var match = levels.findIndex(function (level) {
            return dvrLevelName(level).replace(/\(Source\)/i, '').trim() === requested;
        });
        if (match < 0) {
            var height = parseInt(requested, 10);
            if (!isNaN(height)) {
                match = levels.findIndex(function (level) { return level.height === height; });
            }
        }
        if (match >= 0) {
            dvrManualLevel = match;
            dvrHls.currentLevel = match;
        }
    }

    function dvrTogglePlayback() {
        // Écran de fin : rien à lire, on recule avec ⟲30 ou la timeline.
        if (dvrIsLive() && dvrStreamEnded()) {
            return;
        }
        if (dvrIsLive()) {
            if (
                typeof spAutoplayActive !== 'undefined' && spAutoplayActive &&
                typeof spAutoplayVisible !== 'undefined' && spAutoplayVisible &&
                typeof spAutoplayVideo !== 'undefined' && spAutoplayVideo &&
                spAutoplayVideo.isConnected
            ) {
                if (dvrIsLivePaused() || isUserExplicitlyPausedLive() || spAutoplayVideo.paused || spAutoplayVideo.ended) {
                    setUserExplicitLivePause(false);
                    dvrLivePauseAt = 0;
                    try {
                        var pApToggle = spAutoplayVideo.play();
                        if (pApToggle && pApToggle.catch) pApToggle.catch(function () {});
                    } catch (eApToggle) {}
                    if (dvrLiveVideo && dvrLiveVideo.paused) {
                        try {
                            var apParts = spPlayerParts(false);
                            if (apParts && apParts.player && typeof apParts.player.getState === 'function' && apParts.player.getState() === 'Idle') {
                                apParts.player.play();
                            }
                        } catch (eWakeBg) {}
                    }
                } else {
                    setUserExplicitLivePause(true);
                    try { spAutoplayVideo.pause(); } catch (eApPause2) {}
                }
                dvrRefreshNativeControls();
                return;
            }
            if (dvrIsLivePaused()) {
                dvrResumeLive();
            } else if (!dvrLiveVideo || isLivePlayerBrokenOrStuck(dvrLiveVideo)) {
                rescueLivePlayerIfStuck(true);
            } else if (dvrLiveVideo.paused) {
                setUserExplicitLivePause(false);
                dvrTwitchNativePlayPause();
                rescueLivePlayerIfStuck(false);
            } else if (dvrLivePauseKind() === 'plain') {
                setUserExplicitLivePause(true);
                dvrTwitchNativePlayPause();
            } else {
                dvrPauseLive();
            }
        } else if (dvrVideo.paused) {
            var played = dvrVideo.play();
            if (played && played.catch) played.catch(function () {});
        } else {
            dvrPauseReplay();
        }
        dvrRefreshNativeControls();
    }

    var dvrNativeButtonState = new Map();

    function dvrRestoreNativeControls() {
        dvrNativeButtonState.forEach(function (state, button) {
            if (state.label === null) button.removeAttribute('aria-label');
            else button.setAttribute('aria-label', state.label);
        });
        dvrNativeButtonState.clear();
        document.body.classList.remove('tp9-own-icons');
    }

    var DVR_ICON_TARGETS = {
        play: '[data-a-target="player-play-pause-button"]',
        mute: '[data-a-target="player-mute-unmute-button"]',
        clip: '[data-a-target="player-clip-button"],[data-test-selector="player-clip-button"]',
        pip: '[data-a-target="player-pip-button"],[data-a-target="player-picture-by-picture-button"]',
        theatre: '[data-a-target="player-theatre-mode-button"]',
        fullscreen: '[data-a-target="player-fullscreen-button"]',
        settings: '[data-a-target="player-settings-button"]'
    };

    function dvrIconMask(name) {
        var svg = DVR_ICONS[name].replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
        return 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';
    }

    function dvrInjectIconCSS() {
        if (document.getElementById('tp9-own-icons-style')) return;
        var scope = 'body.tp9-own-icons [data-a-target="player-controls"] ';
        function on(key) {
            return DVR_ICON_TARGETS[key].split(',').map(function (s) { return scope + s; }).join(',');
        }
        function after(key, prefix) {
            return DVR_ICON_TARGETS[key].split(',').map(function (s) {
                return 'body' + (prefix || '') + scope.slice(4) + s + '::after';
            }).join(',');
        }
        var all = Object.keys(DVR_ICON_TARGETS);
        var css =
            all.map(function (k) { return on(k).split(',').map(function (s) { return s + ' svg'; }).join(','); }).join(',') +
            '{visibility:hidden!important}' +
            all.map(on).join(',') + '{position:relative!important}' +
            all.map(function (k) { return after(k); }).join(',') +
            '{content:"";position:absolute;left:50%;top:50%;width:24px;height:24px;' +
            'transform:translate(-50%,-50%);background:currentColor;pointer-events:none;' +
            '-webkit-mask:var(--tp9-icon) center/contain no-repeat;mask:var(--tp9-icon) center/contain no-repeat}' +
            after('play') + '{--tp9-icon:' + dvrIconMask('pause') + '}' +
            after('play', '[data-tp9-paused="1"]') + '{--tp9-icon:' + dvrIconMask('play') + '}' +
            after('mute') + '{--tp9-icon:' + dvrIconMask('volume') + '}' +
            after('mute', '[data-tp9-vol="mid"]') + '{--tp9-icon:' + dvrIconMask('volumeMid') + '}' +
            after('mute', '[data-tp9-vol="low"]') + '{--tp9-icon:' + dvrIconMask('volumeLow') + '}' +
            after('mute', '[data-tp9-vol="none"]') + '{--tp9-icon:' + dvrIconMask('volumeNone') + '}' +
            after('mute', '[data-tp9-muted="1"]') + '{--tp9-icon:' + dvrIconMask('volumeOff') + '}' +
            // Curseur caché par Twitch : on replie sa boîte pour que les boutons
            // suivants se collent au bouton du son. Il se déplie dès qu'on
            // survole le bouton du son ou le curseur lui-même.
            'body [data-tp9-volhidden]:not(.player-controls__left-control-group):not(:hover):not(:has(:focus-visible)){' +
            'width:auto!important;min-width:0!important;flex-basis:auto!important}' +
            'body [data-tp9-volhidden] > [data-tp9-mutebox]:not(:hover):not(:has(:focus-visible)) ~ ' +
            '[data-tp9-volbox]:not(:hover):not(:has(:focus-visible)){width:0!important;min-width:0!important;' +
            'max-width:0!important;flex-basis:0!important;margin-left:0!important;margin-right:0!important;' +
            'padding-left:0!important;padding-right:0!important;overflow:hidden!important}' +
            after('clip') + '{--tp9-icon:' + dvrIconMask('clip') + '}' +
            after('pip') + '{--tp9-icon:' + dvrIconMask('pip') + '}' +
            after('theatre') + '{--tp9-icon:' + dvrIconMask('theatre') + '}' +
            after('fullscreen') + '{--tp9-icon:' + dvrIconMask('fullscreen') + '}' +
            after('settings') + '{--tp9-icon:' + dvrIconMask('settings') + '}' +
            '.tp9dvr-vol-hint{position:fixed;z-index:2147483000;display:flex;align-items:center;gap:8px;' +
            'padding:9px 16px;border-radius:10px;background:rgba(0,0,0,.72);color:#fff;font-size:15px;' +
            'font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap;pointer-events:none;' +
            'opacity:0;transform:translate(-50%,-50%) scale(.94);transition:opacity .12s ease,transform .12s ease}' +
            '.tp9dvr-vol-hint.tp9dvr-vol-hint-on{opacity:1;transform:translate(-50%,-50%) scale(1)}' +
            '.tp9dvr-vol-hint svg{width:20px;height:20px}' +
            'body .tp9dvr-native-info :is(.tp9dvr-back,.tp9dvr-fwd,.tp9dvr-settings,.tp9dvr-speed){' +
            'width:30px!important;height:30px!important;padding:0!important;display:inline-flex;' +
            'align-items:center;justify-content:center;border:0;border-radius:var(--border-radius-medium,4px);' +
            'background:transparent!important;color:#fff;cursor:pointer;transition:background-color .1s ease}' +
            'body .tp9dvr-native-info .tp9dvr-speed{width:auto!important;min-width:30px;padding:0 6px!important;' +
            'font-size:12px;font-weight:700;font-variant-numeric:tabular-nums}' +
            'body .tp9dvr-native-info :is(.tp9dvr-back,.tp9dvr-fwd,.tp9dvr-settings,.tp9dvr-speed,.tp9dvr-live):hover:not(:disabled){' +
            'background:var(--color-background-button-text-hover,rgba(255,255,255,.15))!important}' +
            'body .tp9dvr-native-info :is(.tp9dvr-back,.tp9dvr-fwd,.tp9dvr-settings,.tp9dvr-speed,.tp9dvr-live):active:not(:disabled){' +
            'background:var(--color-background-button-text-active,rgba(255,255,255,.25))!important}' +
            'body .tp9dvr-native-info .tp9dvr-live{border-radius:var(--border-radius-medium,4px)}' +
            'body .tp9dvr-native-info :is(.tp9dvr-back,.tp9dvr-fwd,.tp9dvr-settings) svg{width:24px!important;height:24px!important}' +
            'body .tp9dvr-native-info :is(.tp9dvr-back,.tp9dvr-fwd):disabled{opacity:.35;cursor:default}' +
            'body .tp9dvr-native-info .tp9dvr-settings.tp9dvr-btn-off{opacity:.35;cursor:default}' +
            'body .tp9dvr-native-info .tp9dvr-settings.tp9dvr-btn-off:hover,' +
            'body .tp9dvr-native-info .tp9dvr-settings.tp9dvr-btn-off:active{background:transparent!important}' +
            '.tp9dvr-fallback-left{display:flex;align-items:center;gap:0;margin-right:auto;padding-left:6px}' +
            'body .tp9dvr-fallback-left :is(.tp9dvr-fb-play,.tp9dvr-fb-mute){width:30px!important;height:30px!important;' +
            'padding:0!important;display:inline-flex;align-items:center;justify-content:center;border:0;' +
            'border-radius:var(--border-radius-medium,4px);background:transparent!important;color:#fff;cursor:pointer;' +
            'transition:background-color .1s ease}' +
            'body .tp9dvr-fallback-left :is(.tp9dvr-fb-play,.tp9dvr-fb-mute):hover:not(:disabled){' +
            'background:var(--color-background-button-text-hover,rgba(255,255,255,.15))!important}' +
            'body .tp9dvr-fallback-left :is(.tp9dvr-fb-play,.tp9dvr-fb-mute) svg{width:24px!important;height:24px!important}' +
            'body .tp9dvr-fallback-left .tp9dvr-fb-play:disabled{opacity:.35;cursor:default}' +
            '.tp9dvr-fallback-left input.tp9dvr-fb-vol{-webkit-appearance:none;appearance:none;width:72px;height:4px;' +
            'margin:0 8px 0 2px;padding:0;border-radius:2px;background:rgba(255,255,255,.35);cursor:pointer}' +
            '.tp9dvr-fallback-left input.tp9dvr-fb-vol::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;' +
            'width:12px;height:12px;border:0;border-radius:50%;background:#fff}' +
            '.tp9dvr-fallback-left input.tp9dvr-fb-vol::-moz-range-thumb{width:12px;height:12px;border:0;border-radius:50%;background:#fff}' +
            '.tp9dvr-fallback-left input.tp9dvr-fb-vol::-moz-range-track{background:transparent}' +
            '.tp9dvr-fallback-left .tp9dvr-native-info{margin-left:0}' +
            '.tp9dvr-live.tp9dvr-live-ended .tp9dvr-live-dot{background:#9a9aa3}' +
            '.tp9dvr-menu.tp9dvr-floating{position:fixed;z-index:100000;max-height:60vh}' +
            '.tp9dvr-floating.tp9dvr-settings-menu{width:300px;min-width:300px;max-width:300px}' +
            '.tp9dvr-floating .tp9dvr-set-hint{min-height:2.8em}' +
            '.tp9dvr-floating .tp9dvr-set-foot,.tp9dvr-floating .tp9dvr-set-foot:empty{display:block;min-height:2.8em}' +
            '.tp9dvr-floating.tp9dvr-speed-menu{min-width:120px}' +
            'body.tp9dvr-menu-open .video-player__overlay > .tw-transition{opacity:1!important}' +
            'body.tp9-hide-turbo [data-tp9-hide="turbo"],' +
            'body.tp9-hide-subs [data-tp9-hide="subs"],' +
            'body.tp9-hide-subs [data-tp9-hide="subs-goal"],' +
            'body.tp9-hide-promo [data-tp9-hide="promo"]{display:none!important}' +
            '.tp9-stats-ask{margin:2px 0 6px;padding:10px 12px;border-radius:10px;' +
            'background:rgba(145,71,255,.10);border:1px solid rgba(145,71,255,.28)}' +
            '.tp9-stats-ask-text{font-size:12px;color:#efeff1;margin-bottom:8px}' +
            '.tp9-stats-ask-actions{display:flex;gap:8px}' +
            '.tp9-stats-ask-actions button{flex:1;padding:6px 8px;border-radius:8px;border:1px solid rgba(255,255,255,.12);' +
            'background:rgba(255,255,255,.06);color:#efeff1;font-size:12px;font-weight:600;cursor:pointer}' +
            '.tp9-stats-ask-actions button:hover{background:rgba(255,255,255,.12)}' +
            '.tp9-stats-ask-actions .tp9-stats-ask-delete{border-color:rgba(235,4,0,.45);color:#ff8a8a}' +
            '.tp9-prio{width:28px;height:28px;padding:0;margin-right:4px;display:flex;align-items:center;' +
            'justify-content:center;border:1px solid rgba(255,255,255,.08);border-radius:50%;' +
            'background:rgba(255,255,255,.05);font-size:12px;cursor:pointer}' +
            '.tp9-prio:hover:not(:disabled){background:rgba(145,71,255,.2);border-color:rgba(145,71,255,.45)}' +
            '.tp9-prio:disabled{opacity:.3;cursor:default}';
        var style = document.createElement('style');
        style.id = 'tp9-own-icons-style';
        style.textContent = css;
        (document.head || document.documentElement).appendChild(style);
    }

    // Niveau du son pour l'icône : aucune onde sous 15 %, une jusqu'à
    // 35 %, deux jusqu'à 65 %, trois au-delà. 0 % = icône muet.
    function dvrVolumeLevel(volume) {
        var pct = Math.round((volume || 0) * 100);
        return pct < 15 ? 'none' : pct < 35 ? 'low' : pct < 65 ? 'mid' : 'high';
    }

    function dvrSyncVolumeIcon() {
        var video = (dvrOverlay && dvrLiveVideo)
            ? dvrLiveVideo
            : ((typeof vodNativeInfo !== 'undefined' && vodNativeInfo) ? findPlaybackVideo() : dvrLiveVideo);
        if (!video) return;
        var muted = !!(video.muted || video.volume === 0);
        var mutedFlag = muted ? '1' : '0';
        var level = dvrVolumeLevel(video.volume);
        if (document.body.dataset.tp9Muted !== mutedFlag) document.body.dataset.tp9Muted = mutedFlag;
        if (document.body.dataset.tp9Vol !== level) document.body.dataset.tp9Vol = level;
    }

    var dvrVolumeShownSince = 0;

    // Twitch cache son curseur de volume sans lui retirer sa place.
    // On repère la boîte du curseur et celle du bouton du son, puis on
    // note si Twitch l'a rendu invisible ; le CSS la replie alors.
    function dvrSyncVolumeSlider(controls) {
        var slider = controls.querySelector('[data-a-target="player-volume-slider"]');
        var mute = controls.querySelector('[data-a-target="player-mute-unmute-button"]');
        if (!slider || !mute) return;
        var box = slider;
        while (box.parentElement && !box.parentElement.contains(mute)) box = box.parentElement;
        var group = box.parentElement;
        if (!group || group === controls) return;
        var muteBox = mute;
        while (muteBox.parentElement && muteBox.parentElement !== group) muteBox = muteBox.parentElement;
        if (muteBox.parentElement !== group) return;
        if (!box.hasAttribute('data-tp9-volbox')) box.setAttribute('data-tp9-volbox', '');
        if (!muteBox.hasAttribute('data-tp9-mutebox')) muteBox.setAttribute('data-tp9-mutebox', '');
        var hidden = false;
        var fullyShown = true;
        for (var el = slider; el && el !== group; el = el.parentElement) {
            var cs = getComputedStyle(el);
            var opacity = parseFloat(cs.opacity);
            if (cs.display === 'none' || cs.visibility === 'hidden' || opacity < 0.05 || cs.maxWidth === '0px') hidden = true;
            if (opacity < 0.95) fullyShown = false;
        }
        if (!hidden && mute.getBoundingClientRect && slider.getBoundingClientRect) {
            var muteRect = mute.getBoundingClientRect();
            var sliderRect = slider.getBoundingClientRect();
            if (muteRect.width > 8 && sliderRect.width < 8) {
                hidden = true;
                fullyShown = false;
            }
        }
        if (hidden) {
            dvrVolumeShownSince = 0;
            if (!group.hasAttribute('data-tp9-volhidden')) group.setAttribute('data-tp9-volhidden', '');
            return;
        }
        // Visible sans être survolé pendant 1,5 s : Twitch l'affiche en
        // permanence (grand lecteur), on ne replie plus rien.
        var hovered = box.matches(':hover') || muteBox.matches(':hover') ||
            !!box.querySelector(':focus-visible') || !!muteBox.querySelector(':focus-visible');
        if (!fullyShown || hovered) { dvrVolumeShownSince = 0; return; }
        if (!dvrVolumeShownSince) dvrVolumeShownSince = Date.now();
        else if (Date.now() - dvrVolumeShownSince > 1500) group.removeAttribute('data-tp9-volhidden');
    }

    // L'icône change au moment même où le son bouge (molette, curseur,
    // touches), sans attendre le rafraîchissement suivant.
    document.addEventListener('volumechange', function () {
        if (document.body && document.body.classList.contains('tp9-own-icons')) dvrSyncVolumeIcon();
    }, true);

    function dvrRefreshNativeControls() {
        var controls = dvrNativeControls();
        if (!controls || !dvrOverlay) return;
        var apVis = typeof spAutoplayVisible !== 'undefined' && spAutoplayVisible &&
            typeof spAutoplayVideo !== 'undefined' && spAutoplayVideo && spAutoplayVideo.isConnected;
        var fgLiveVid = apVis ? spAutoplayVideo : dvrLiveVideo;
        var paused = dvrIsLive()
            ? (
                dvrIsLivePaused() ||
                isUserExplicitlyPausedLive() ||
                !!(fgLiveVid && fgLiveVid.paused && (!apVis || fgLiveVid.readyState >= 2))
            )
            : dvrVideo.paused;
        function update(selector, label) {
            var button = controls.querySelector(selector);
            if (!button) return;
            if (!dvrNativeButtonState.has(button)) dvrNativeButtonState.set(button, {
                label: button.getAttribute('aria-label')
            });
            if (button.getAttribute('aria-label') !== label) button.setAttribute('aria-label', label);
        }
        update('[data-a-target="player-play-pause-button"]', paused ? tt('Reprendre (K)', 'Play (K)') : 'Pause (K)');
        dvrInjectIconCSS();
        if (!document.body.classList.contains('tp9-own-icons')) {
            document.body.classList.add('tp9-own-icons');
        }
        var pausedFlag = paused ? '1' : '0';
        if (document.body.dataset.tp9Paused !== pausedFlag) document.body.dataset.tp9Paused = pausedFlag;
        dvrSyncVolumeIcon();
        dvrSyncVolumeSlider(controls);
        dvrSyncReplayControls();
        dvrSyncFallbackControls();
        var seek = dvrQuery('.tp9dvr-seek');
        if (seek) {
            var lockAria = !dvrIsLive() && !dvrStreamEnded() && typeof expVodLockLiveReturn === 'function' && expVodLockLiveReturn();
            var ariaValText = dvrIsLive() && !paused
                ? tt('Direct', 'Live')
                : (lockAria
                    ? ((typeof expVodIsRewoundFromVodEdge === 'function' && expVodIsRewoundFromVodEdge())
                        ? dvrFormatOffset(typeof expVodRelativeOffset === 'function' ? expVodRelativeOffset(dvrCurrentOffset()) : dvrCurrentOffset()) + tt(' du bord VOD', ' from VOD edge')
                        : tt('Bord VOD sans pub', 'Ad-free VOD edge'))
                    : dvrFormatOffset(dvrCurrentOffset()) + tt(' du direct', ' from live'));
            if (seek.getAttribute('aria-valuetext') !== ariaValText) {
                seek.setAttribute('aria-valuetext', ariaValText);
            }
        }
        if (typeof expVodSyncHudIdle === 'function') {
            expVodSyncHudIdle();
        }
        if (typeof expVodSyncChatLatencyBadge === 'function') {
            expVodSyncChatLatencyBadge();
        }
    }

    // Ce que la mémoire a déjà, ce qu'elle vise, ce qu'elle
    // coûte, et jusqu'où le VOD remonte — en une ligne, au-dessus
    // de la timeline. C'est une valeur qui bouge à la seconde :
    // elle n'a rien à faire derrière un menu à ouvrir.
    function dvrUpdateBufferMeta() {
        if (!dvrOverlay) {
            return;
        }

        var meta = dvrQuery('.tp9dvr-meta');

        if (!meta) {
            return;
        }

        var channel = dvrChannelInUse;

        var parts = [];

        if (isDvrChannelArmed(channel)) {
            var target =
                pageConfig.dvrBufferSeconds ||
                DEFAULT_DVR_BUFFER_SECONDS;

            var held = dvrBufferRawDepthFor(channel);

            if (held > 0) {
                var pct = target > 0
                    ? Math.min(100, (held / target) * 100)
                    : 0;

                parts.push(
                    'Mémoire ' +
                    dvrBufferLabel(Math.round(held)) +
                    ' / ' +
                    dvrBufferLabel(target) +
                    ' · ' +
                    Math.round(pct) + ' %' +
                    (
                        dvrSegmentsBytes > 0
                            ? ' · ' + formatBytes(dvrSegmentsBytes)
                            : ''
                    ) +
                    // Plein, la mémoire ne s'accumule plus : elle
                    // glisse. Ce n'est pas un défaut, c'est le
                    // régime normal, et il vaut d'être nommé.
                    (pct >= 99.5 ? ' · au maximum' : '')
                );
            } else {
                parts.push('Mémoire · en attente des premiers segments…');
            }
        }

        var vod = dvrVodInfoFor(channel);

        if (vod) {
            parts.push('VOD ' + dvrFormatReach(dvrVodDepthSeconds(vod)));
        }

        var text = parts.join('   ·   ');

        // Comparé avant d'écrire : ce tick tourne quatre fois par
        // seconde, et réécrire un textContent identique invalide
        // la mise en page pour rien.
        if (meta.textContent !== text) {
            meta.textContent = text;
        }
    }

    function dvrRefreshControls() {
        if (!dvrOverlay || !dvrVideo) return;
        if (!dvrLiveVideo || !dvrLiveVideo.isConnected) {
            dvrFindLivePlayer();
        }
        var liveButton = dvrQuery('.tp9dvr-live');
        if (liveButton) {
            var ended = dvrStreamEnded();
            var liveStarted = dvrHasLivePlaybackStarted(dvrLiveVideo);
            var liveNeedsRescue = dvrIsLive() && !dvrIsLivePaused() && !ended && !spAutoplayActive && (
                isLivePlayerBrokenOrStuck(dvrLiveVideo) ||
                Boolean(
                    dvrLiveVideo &&
                    liveStarted &&
                    dvrLiveVideo.paused &&
                    !isUserExplicitlyPausedLive() &&
                    !isIvsTransientRebufferPause(dvrLiveVideo)
                )
            );
            var shouldDisableLive = dvrIsLive() && !dvrIsLivePaused() && !liveNeedsRescue;
            if (!dvrIsLive() && !ended && typeof expVodLockLiveReturn === 'function' && expVodLockLiveReturn()) {
                shouldDisableLive = !(typeof expVodIsRewoundFromVodEdge === 'function' && expVodIsRewoundFromVodEdge());
            }
            if (liveButton.disabled !== shouldDisableLive) {
                liveButton.disabled = shouldDisableLive;
            }
            // Stream terminé : le bouton ramène à la fin, plus au direct.
            var html = '<span class="tp9dvr-live-dot"></span>' + (ended ? tt('FIN', 'END') : tt('DIRECT', 'LIVE'));
            var liveAria = ended
                ? tt('Revenir à la fin du stream', 'Back to the end of the stream')
                : (typeof expVodLockLiveReturn === 'function' && expVodLockLiveReturn()
                    ? tt('Revenir au bord de la VOD sans pub (~30 s)', 'Jump back to ad-free VOD edge (~30s)')
                    : tt('Revenir au direct', 'Back to live'));
            if (liveButton.innerHTML !== html) {
                liveButton.innerHTML = html;
                liveButton.classList.toggle('tp9dvr-live-ended', ended);
            }
            if (
                typeof liveButton.getAttribute === 'function' &&
                typeof liveButton.setAttribute === 'function' &&
                liveButton.getAttribute('aria-label') !== liveAria
            ) {
                liveButton.setAttribute('aria-label', liveAria);
            }
        }
        dvrRefreshNativeControls();
    }

    // ------------------------------------------------------------
    // JOURNAL DES SAUTS ET DES ARRÊTS DANS LE PASSÉ
    // ------------------------------------------------------------
    //
    // Deux questions restaient sans réponse : combien de temps met
    // l'image à revenir après un saut (et pourquoi), et pourquoi la
    // lecture du passé se fige parfois toute seule au bout d'un long
    // moment. Chaque cas laisse maintenant une ligne dans les Logs.

    // Saut en cours : l'image n'est pas encore revenue.
    var dvrJump = null;

    // Octets reçus par hls.js depuis le début du saut.
    var dvrJumpBytes = 0;

    var DVR_JUMP_GIVE_UP_MS = 30000;

    // Pause posée par NOUS (bouton, retour au direct…) : toute autre
    // pause vient du navigateur ou de Twitch.
    var dvrOwnPause = false;

    // Twitch a retiré notre vidéo de la page en reconstruisant son
    // lecteur (pub, changement de qualité) : le navigateur l'a mise
    // en pause. On la relance dès qu'elle est remise en place.
    var dvrResumeWhenBack = false;

    // Dernier accroc passager de hls.js : il ne coupe rien à lui
    // seul, mais explique souvent une image qui se fige.
    var dvrLastSoftError = null;

    var DVR_STALL_MS = 8000;

    var dvrStall = { time: -1, since: 0, reported: false, retried: false };

    function dvrPauseReplay() {
        if (!dvrVideo) return;
        if (!dvrVideo.paused) dvrOwnPause = true;
        try {
            dvrVideo.pause();
        } catch (e) {}
    }

    function dvrStartJump(offset) {
        dvrJump = { at: Date.now(), offset: offset };
        dvrJumpBytes = 0;
    }

    function dvrFormatSeconds(ms) {
        return (ms / 1000).toFixed(1).replace('.', ',') + ' s';
    }

    function dvrFormatMo(bytes) {
        return (bytes / (1024 * 1024)).toFixed(1).replace('.', ',') + ' Mo';
    }

    function dvrReplayKindLabel() {
        return dvrSourceKind === 'vod' ? 'VOD' : 'mémoire';
    }

    function dvrStallReset() {
        dvrStall = { time: -1, since: 0, reported: false, retried: false };
    }

    // Secondes déjà téléchargées devant la position de lecture.
    function dvrBufferedAhead() {
        try {
            var ranges = dvrVideo.buffered;
            var time = dvrVideo.currentTime;
            for (var i = 0; i < ranges.length; i++) {
                if (ranges.start(i) <= time + 0.2 && ranges.end(i) >= time) {
                    return ranges.end(i) - time;
                }
            }
        } catch (e) {}
        return 0;
    }

    // Ce qu'on sait de la vidéo au moment d'un problème : de quoi
    // distinguer un réseau trop lent d'un lecteur retiré de la page.
    function dvrReplayState() {
        var parts = [
            dvrFormatSeconds(dvrBufferedAhead() * 1000) + ' d\'avance chargée',
            'état ' + dvrVideo.readyState
        ];
        if (!dvrVideo.isConnected) {
            parts.push('lecteur retiré de la page');
        }
        if (dvrLastSoftError && (Date.now() - dvrLastSoftError.at) < 60000) {
            parts.push('dernier accroc : ' + dvrLastSoftError.detail);
        }
        return ' · ' + parts.join(' · ');
    }

    // L'image est revenue quand la source est prête et qu'elle a de
    // quoi jouer. Appelée par les événements de la vidéo ET par le
    // tick, au cas où l'un d'eux ne partirait pas.
    function dvrCheckJumpDone() {
        if (!dvrJump || !dvrVideo || dvrSwitching || dvrIsLive()) return;
        var ready = dvrVideo.paused
            ? dvrVideo.readyState >= 2
            : dvrVideo.readyState >= 3;
        if (!ready || dvrVideo.seeking) return;
        logEvent(
            'info',
            'Retour arrière : saut à ' + dvrFormatHover(dvrJump.offset) +
            ' (' + dvrReplayKindLabel() + ') · image revenue en ' +
            dvrFormatSeconds(Date.now() - dvrJump.at) + ' · ' +
            (dvrJumpBytes > 0
                ? dvrFormatMo(dvrJumpBytes) + ' téléchargés'
                : 'rien à télécharger, déjà chargé') +
            dvrVodRenditionLabel(),
            true
        );
        dvrJump = null;
        dvrStallReset();
        dvrWatchJumpPicture();
    }

    // « Image revenue » veut seulement dire que la vidéo a de quoi
    // jouer, pas qu'on voit quelque chose : sur Brave, un membre avait
    // un écran noir avec des sauts tous réussis. 1,5 s après le saut,
    // on vérifie que des images sont vraiment décodées et que notre
    // vidéo est à l'écran, et on le dit dans les Logs sinon.
    var dvrPictureTimer = 0;

    function dvrDecodedFrames() {
        try {
            if (dvrVideo.getVideoPlaybackQuality) {
                return dvrVideo.getVideoPlaybackQuality().totalVideoFrames;
            }
            if (typeof dvrVideo.webkitDecodedFrameCount === 'number') {
                return dvrVideo.webkitDecodedFrameCount;
            }
        } catch (e) {}
        return -1;
    }

    function dvrLevelSummary() {
        try {
            if (!dvrHls) return 'qualité inconnue';
            var levels = dvrQualityLevels();
            var level = levels[dvrHls.currentLevel];
            return 'qualité ' + (dvrHls.autoLevelEnabled ? 'Auto' : 'fixée') +
                (level
                    ? ' (' + dvrLevelName(level) + ', codec ' +
                        (level.videoCodec || '?') + ')'
                    : '');
        } catch (e) {
            return 'qualité inconnue';
        }
    }

    // Ce qui est dessiné au centre de notre vidéo, du dessus vers le
    // dessous. Notre calque laisse passer la souris, et le navigateur
    // ne « voit » alors pas notre vidéo à cet endroit : on la rend
    // touchable le temps de la mesure.
    function dvrStackAtCenter() {
        var rect = dvrVideo.getBoundingClientRect();
        if (rect.width < 10 || rect.height < 10 || !document.elementsFromPoint) return null;
        var previous = dvrVideo.style.pointerEvents;
        dvrVideo.style.pointerEvents = 'auto';
        var stack = [];
        var at = -1;
        try {
            // Sonde le centre + 2 points hors axe : en fin de live, l'écran
            // des streams précédents (grille de cartes VOD) peut laisser un espace
            // transparent exactement au pixel central (50 %, 50 %).
            var probes = [
                [0.5, 0.5],
                [0.3, 0.35],
                [0.7, 0.65]
            ];
            var seen = new Set();
            for (var p = 0; p < probes.length; p++) {
                var pts = document.elementsFromPoint(
                    rect.left + rect.width * probes[p][0],
                    rect.top + rect.height * probes[p][1]
                );
                var idx = pts.indexOf(dvrVideo);
                if (p === 0) at = idx;
                else if (at < 0 && idx >= 0) at = idx;
                var limit = idx >= 0 ? idx : pts.length;
                for (var j = 0; j < limit; j++) {
                    if (!seen.has(pts[j])) {
                        seen.add(pts[j]);
                        stack.push(pts[j]);
                    }
                }
            }
            if (at >= 0) {
                at = stack.length;
                stack.push(dvrVideo);
            }
        } catch (e) {}
        dvrVideo.style.pointerEvents = previous;
        return { stack: stack, at: at };
    }

    function dvrDescribeElement(el) {
        var tag = el.tagName.toLowerCase();
        var target = el.getAttribute('data-a-target') || el.getAttribute('data-test-selector');
        if (target) return tag + ' « ' + target + ' »';
        var cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/)[0] : '';
        return cls ? tag + '.' + cls : tag;
    }

    // Opaque : une image (vidéo, pub, iframe), un fond presque plein,
    // un dégradé/flou ou un écran de fin de stream / recommandations hors ligne.
    function dvrIsOpaque(el) {
        if (/^(VIDEO|CANVAS|IFRAME|IMG)$/.test(el.tagName)) return true;
        try {
            var cls = typeof el.className === 'string' ? el.className : '';
            var target = (el.getAttribute('data-a-target') || '') + ' ' + (el.getAttribute('data-test-selector') || '');
            if (
                /offline-recommendations|channel-status-info|end-of-stream|sad-overlay|content-gate|recommendations-video-card|offline-embeds/i.test(cls + ' ' + target)
            ) {
                return true;
            }
            var style = getComputedStyle(el);
            if (parseFloat(style.opacity) < 0.2 || style.visibility === 'hidden' || style.display === 'none') return false;
            if (style.backgroundImage && style.backgroundImage !== 'none') return true;
            if ((style.backdropFilter && style.backdropFilter !== 'none') || (style.webkitBackdropFilter && style.webkitBackdropFilter !== 'none')) return true;
            var bg = style.backgroundColor.match(/rgba?\(([^)]+)\)/);
            if (!bg) return false;
            var parts = bg[1].split(',');
            return (parts.length > 3 ? parseFloat(parts[3]) : 1) >= 0.45;
        } catch (e) {
            return false;
        }
    }

    // Jamais masqué : nos propres éléments, et tout ce qui porte les
    // commandes de Twitch (sinon la barre disparaîtrait avec).
    function dvrIsOwnOrControls(el) {
        return !!(
            (dvrOverlay && dvrOverlay.contains(el)) ||
            el.contains(dvrVideo) ||
            (spAutoplayOverlay && spAutoplayOverlay.contains(el)) ||
            el.closest(
                '.tp9dvr-native-bar, .tp9dvr-native-info, .tp9dvr-menu, .tp9dvr-vol-hint,' +
                '#tp9-sp-autoplay-overlay, #tp9-exp-vod-curtain, .tp9-sp-badge,' +
                '#tp9-dashboard, #tp9-toast, #tp9-tip, [data-a-target="player-controls"]'
            ) ||
            el.querySelector('[data-a-target="player-controls"], .tp9dvr-native-bar')
        );
    }

    // Ce qui recouvre notre vidéo au centre de l'image, s'il y a lieu.
    function dvrPictureCover() {
        if (!dvrVideo.isConnected) return 'notre vidéo a été retirée de la page';
        var rect = dvrVideo.getBoundingClientRect();
        if (rect.width < 10 || rect.height < 10) {
            return 'notre vidéo est réduite à ' + Math.round(rect.width) + 'x' + Math.round(rect.height);
        }
        var style = getComputedStyle(dvrVideo);
        if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) < 0.1) {
            return 'notre vidéo est masquée (' + style.display + ', ' + style.visibility + ', opacité ' + style.opacity + ')';
        }
        var found = dvrStackAtCenter();
        if (!found) return null;
        if (found.at < 0) return 'notre vidéo n\'est pas visible au centre de l\'image';
        for (var i = 0; i < found.at; i++) {
            var el = found.stack[i];
            if (!dvrIsOwnOrControls(el) && dvrIsOpaque(el)) {
                return 'recouverte par ' + dvrDescribeElement(el) +
                    (el.tagName === 'VIDEO' ? ' (une vidéo de Twitch)' : '');
            }
        }
        return null;
    }

    // ------------------------------------------------------------
    // CE QUE TWITCH POSE PAR-DESSUS LE PASSÉ
    // ------------------------------------------------------------
    //
    // Avant la PR, notre lecteur flottait au-dessus de toute la page :
    // une pub de Twitch pouvait passer dessous sans rien cacher.
    // Maintenant il vit DANS le lecteur de Twitch, et un calque de
    // Twitch (sa pub, un fond noir pendant qu'il reconstruit son
    // lecteur) peut le recouvrir : c'était l'écran noir d'un membre
    // sur Brave. Pendant le retour arrière, tout calque opaque posé
    // au-dessus de notre vidéo est masqué ; il revient au retour au
    // direct.
    var dvrCoverScanAt = 0;
    var dvrCoverLogged = {};
    var dvrPictureRecoveredAt = 0;

    function dvrUncoverPicture() {
        dvrCoverLogged = {};
        Array.prototype.forEach.call(
            document.querySelectorAll('[data-tp9-cover]'),
            function (el) {
                el.removeAttribute('data-tp9-cover');
            }
        );
    }

    function dvrCoverScan(force) {
        if (!dvrVideo || !dvrOverlay || dvrIsLive() || dvrSwitching) return;
        var now = Date.now();
        if (!force && (now - dvrCoverScanAt) < 1000) return;
        dvrCoverScanAt = now;
        var found = dvrStackAtCenter();
        if (!found || found.at < 0) return;
        for (var i = 0; i < found.at; i++) {
            var el = found.stack[i];
            if (el.hasAttribute('data-tp9-cover') || dvrIsOwnOrControls(el) || !dvrIsOpaque(el)) continue;
            el.setAttribute('data-tp9-cover', '');
            var what = dvrDescribeElement(el);
            if (dvrCoverLogged[what]) continue;
            dvrCoverLogged[what] = true;
            var adShown = null;
            try {
                adShown = document.querySelector(TWITCH_AD_OVERLAY);
            } catch (e) {}
            logEvent(
                'warn',
                'Retour arrière (' + dvrReplayKindLabel() + ') : Twitch posait ' + what +
                diagShortText(el) + ' par-dessus le passé' +
                (adShown
                    ? ' (pendant une pub Twitch · 🔎 repérée par ' + dvrDescribeElement(adShown) +
                        diagShortText(adShown) + ')'
                    : '') +
                ' → masqué le temps du retour arrière'
            );
        }
    }

    function dvrWatchJumpPicture() {
        clearTimeout(dvrPictureTimer);
        if (!dvrVideo) return;
        var frames = dvrDecodedFrames();
        var at = Date.now();
        dvrPictureTimer = setTimeout(function () {
            if (!dvrVideo || dvrIsLive() || dvrJump || dvrSwitching) return;
            // D'abord réparer ce qui se répare : un calque de Twitch.
            dvrCoverScan(true);
            var problems = [];
            var noPicture = false;
            var now = dvrDecodedFrames();
            if (!dvrVideo.videoWidth) {
                noPicture = true;
                problems.push('aucune image décodée (0x0)');
            } else if (!dvrVideo.paused && frames >= 0 && now >= 0 && now <= frames) {
                noPicture = true;
                problems.push('le son avance mais aucune nouvelle image depuis ' +
                    dvrFormatSeconds(Date.now() - at));
            }
            var cover = dvrPictureCover();
            if (cover) problems.push(cover);
            if (!problems.length) return;
            // Des données mais aucune image : on relance le décodeur,
            // une fois toutes les 30 s au plus.
            var retried = false;
            if (noPicture && dvrHls && (Date.now() - dvrPictureRecoveredAt) > 30000) {
                dvrPictureRecoveredAt = Date.now();
                try {
                    dvrHls.recoverMediaError();
                    retried = true;
                } catch (e) {}
            }
            logEvent(
                'error',
                'Retour arrière : écran noir probable (' + dvrReplayKindLabel() + ') · ' +
                problems.join(' · ') + ' · ' + dvrLevelSummary() +
                (dvrVideo.videoWidth ? ' · image ' + dvrVideo.videoWidth + 'x' + dvrVideo.videoHeight : '') +
                dvrReplayState() + dvrVodRenditionLabel() +
                (retried ? ' · décodeur relancé' : '')
            );
        }, 1500);
    }

    // Pause qu'on n'a pas demandée. Si Twitch a sorti notre vidéo de
    // la page, c'est lui la cause : on relancera. Sinon (touche
    // multimédia, image dans l'image…), on la respecte et on la note.
    function dvrOnReplayPause() {
        var own = dvrOwnPause;
        dvrOwnPause = false;
        if (own || !dvrOverlay || !dvrVideo || dvrIsLive() || dvrSwitching) return;
        if (!dvrVideo.isConnected) {
            dvrResumeWhenBack = true;
            return;
        }
        logEvent(
            'info',
            'Retour arrière : lecture mise en pause hors des boutons du lecteur (navigateur, touche multimédia ou image dans l\'image)' +
            ' · 🔎 passé à ' + dvrVideo.currentTime.toFixed(1) + ' s' +
            (dvrAtEndOfSource() ? ', au bout de ce qui est chargé' : '') +
            ' · lecteur Twitch : ' + adCleanVideoState(dvrLiveVideo) +
            (twitchSpy.content ? ', contenu ' + twitchSpy.content : '')
        );
    }

    // Tourne à chaque tick, une fois la vidéo remise à sa place.
    function dvrWatchReplay() {
        if (!dvrVideo || dvrIsLive()) {
            dvrJump = null;
            dvrResumeWhenBack = false;
            dvrStallReset();
            return;
        }

        if (dvrResumeWhenBack && dvrVideo.isConnected && !dvrSwitching) {
            dvrResumeWhenBack = false;
            var resumed = dvrVideo.play();
            if (resumed && resumed.catch) resumed.catch(function () {});
            logEvent(
                'warn',
                'Retour arrière (' + dvrReplayKindLabel() + ') : Twitch a reconstruit son lecteur (pub ou changement de qualité) et a coupé le passé, lecture relancée'
            );
        }

        var now = Date.now();

        if (dvrJump) {
            dvrCheckJumpDone();
            if (dvrJump && (now - dvrJump.at) > DVR_JUMP_GIVE_UP_MS) {
                logEvent(
                    'warn',
                    'Retour arrière : saut à ' + dvrFormatHover(dvrJump.offset) +
                    ' (' + dvrReplayKindLabel() + ') · image toujours pas revenue après ' +
                    dvrFormatSeconds(now - dvrJump.at) + ' · ' +
                    dvrFormatMo(dvrJumpBytes) + ' reçus' +
                    dvrReplayState() + dvrVodRenditionLabel()
                );
                dvrJump = null;
            }
            return;
        }

        if (dvrSwitching || dvrScrubbing || dvrVideo.paused || dvrVideo.ended) {
            dvrStallReset();
            return;
        }

        if (dvrVideo.currentTime !== dvrStall.time) {
            if (dvrStall.reported) {
                logEvent(
                    'success',
                    'Retour arrière (' + dvrReplayKindLabel() + ') : lecture repartie après ' +
                    dvrFormatSeconds(now - dvrStall.since) + ' d\'image figée'
                );
            }
            dvrStall = {
                time: dvrVideo.currentTime,
                since: now,
                reported: false,
                retried: false
            };
            return;
        }

        if ((now - dvrStall.since) < DVR_STALL_MS || dvrStall.retried) {
            return;
        }

        // Une seule relance par arrêt : si elle ne suffit pas, la ligne
        // du journal dit déjà tout, inutile d'en empiler d'autres.
        dvrStall.reported = true;
        dvrStall.retried = true;

        logEvent(
            'warn',
            'Retour arrière (' + dvrReplayKindLabel() + ') : image figée depuis ' +
            dvrFormatSeconds(now - dvrStall.since) +
            dvrReplayState() + dvrVodRenditionLabel() +
            ' · relance du chargement'
        );

        try {
            if (dvrHls) dvrHls.startLoad(dvrVideo.currentTime);
            dvrVideo.currentTime = dvrVideo.currentTime + 0.1;
        } catch (e) {}

        // Le petit décalage ne doit pas passer pour une reprise.
        dvrStall.time = dvrVideo.currentTime;
    }

    function dvrTick() {
        if (!dvrOverlay || !dvrVideo) {
            return;
        }

        if (!dvrLiveVideo || !dvrLiveVideo.isConnected) {
            dvrFindLivePlayer();
        } else {
            var latestLive = findPlaybackVideo();
            if (
                latestLive &&
                latestLive !== dvrLiveVideo &&
                (dvrLiveVideo.readyState === 0 || (dvrLiveVideo.paused && !latestLive.paused))
            ) {
                dvrLiveVideo = latestLive;
            }
        }

        dvrSyncVolumeFromPlayer();

        dvrSyncBarWithTwitch();

        dvrTickSettingsMenu();

        dvrUpdateBufferMeta();

        var pauseKind = dvrIsLive() ? dvrLivePauseKind() : null;

        if (pauseKind !== dvrLastPauseKind) {
            dvrLastPauseKind = pauseKind;
        }

        dvrRefreshControls();

        if (typeof dvrTickReplayChatSync === 'function') {
            dvrTickReplayChatSync();
        }

        var offset = dvrCurrentOffset();

        // La mémoire est un playlist vivant : la lecture peut
        // maintenant courir jusqu'au direct. Arrivé là, le lecteur
        // Twitch a l'image et le son — autant lui rendre la main.
        //
        // DEUX conditions, et non le seul retard calculé : celui-ci
        // dépend d'une horloge qui peut bouger, et il suffisait
        // d'une avance de buffer qui gonfle pour qu'un « -30 s »
        // tranquille reparte au direct sans rien demander.
        var lockVodEdgeTick = typeof expVodLockLiveReturn === 'function' && expVodLockLiveReturn() && !dvrStreamEnded();

        if (
            !lockVodEdgeTick &&
            !dvrIsLive() &&
            !dvrSwitching &&
            !dvrVideo.paused &&
            offset <= DVR_LIVE_EDGE_SECONDS &&
            dvrAtEndOfSource()
        ) {
            dvrEnterLiveMode();

            return;
        }

        if (
            !dvrIsLive() &&
            !dvrSwitching &&
            !dvrVideo.paused &&
            dvrPlaybackRate > 1 &&
            dvrSourceKind === 'vod' &&
            dvrAtEndOfSource() &&
            dvrAtVodEdge()
        ) {
            if (lockVodEdgeTick) {
                dvrSetPlaybackRate(1);
                dvrShowHint('<span>' + tt('Bord du VOD sans pub atteint (×1)', 'Ad-free VOD edge reached (1×)') + '</span>');
                return;
            }
            dvrEnterLiveMode();
            dvrShowHint('<span>' + tt('Fin du VOD : retour au direct', 'End of VOD: back to live') + '</span>');
            return;
        }

        // Le retard AFFICHÉ, qui n'est pas celui que la lecture
        // occupe pendant une bascule : voir dvrDisplayOffset.
        // Le retour au direct, lui, se décide sur le vrai.
        var shown = dvrDisplayOffset(offset);
        var expRewound = lockVodEdgeTick &&
            !dvrIsLive() &&
            typeof expVodIsRewoundFromVodEdge === 'function' &&
            expVodIsRewoundFromVodEdge();
        var expRelShown = (lockVodEdgeTick && !dvrIsLive())
            ? (expRewound && typeof expVodRelativeOffset === 'function' ? expVodRelativeOffset(shown) : 0)
            : shown;

        var label = dvrQuery('.tp9dvr-time');

        if (label) {

            // Gelé sur le direct, l'horloge compte le retard qu'on
            // prend : c'est exactement de là qu'on repartira.
            // En mode Bloqueur de pub (Experimental), au bord VOD (~30 s),
            // aucun retard n'est affiché ; en cas de recul/pause, on compte
            // le retard relatif au bord de la VOD.
            label.textContent = (dvrIsLive() && !dvrIsLivePaused()) || (lockVodEdgeTick && !dvrIsLive() && !expRewound)
                ? ''
                : dvrFormatOffset(expRelShown);
        }

        var timelineMax = dvrTimelineMax(dvrChannelInUse);

        if (!dvrScrubbing) {
            var seek = dvrQuery('.tp9dvr-seek');

            if (seek && timelineMax > 0) {
                var effectiveMax = (lockVodEdgeTick && !dvrIsLive())
                    ? Math.max(1, timelineMax - (typeof expVodCurrentEdgeOffset === 'function' ? expVodCurrentEdgeOffset() : 30))
                    : timelineMax;
                var ratio = (lockVodEdgeTick && !dvrIsLive() && !expRewound)
                    ? 1
                    : (1 - (expRelShown / effectiveMax));

                if (ratio < 0) {
                    ratio = 0;
                }

                if (ratio > 1) {
                    ratio = 1;
                }

                seek.value = String(Math.round(ratio * 1000));
            }
        }

        // APRÈS la position, et peinte même pendant un glissement :
        // le repère de lecture est dessiné par le calque, il se
        // calerait donc sur la position précédente — un quart de
        // seconde de retard sur la pastille qu'on tient.
        dvrPaintTimeline(timelineMax);

        positionDvrOverlay();

        dvrWatchReplay();

        dvrCoverScan();

        if (typeof expVodSyncHudIdle === 'function') {
            expVodSyncHudIdle();
        }
    }

    // ------------------------------------------------------------
    // Ce que la barre de position CONTIENT
    // ------------------------------------------------------------
    //
    // Deux zones peintes sur la piste, à l'échelle demandée : la
    // mémoire et le VOD, chacune à sa vraie place. Voir DVR_CSS pour
    // la façon dont les bornes descendent jusqu'à la piste.
    function dvrPaintTimeline(max) {
        if (!dvrOverlay) {
            return;
        }

        var wrap = dvrQuery('.tp9dvr-seek-wrap');

        var seek = dvrQuery('.tp9dvr-seek');

        if (!wrap || !seek) {
            return;
        }

        var buffer = dvrSourceWindow('buffer');

        var vod = dvrSourceWindow('vod');
        var lockPaint = !dvrStreamEnded() && typeof expVodLockLiveReturn === 'function' && expVodLockLiveReturn();
        var paintEdgeOff = lockPaint && typeof expVodCurrentEdgeOffset === 'function' ? expVodCurrentEdgeOffset() : 0;
        var paintMax = lockPaint ? Math.max(1, max - paintEdgeOff) : max;
        var vodPaintWin = (lockPaint && vod)
            ? { min: 0, max: Math.max(1, vod.max - paintEdgeOff) }
            : vod;
        var bufPaintWin = lockPaint ? null : buffer;

        // Aucune des deux sources n'a quoi que ce soit : mémoire
        // tout juste armée (moins de DVR_MIN_BUFFER_SECONDS
        // enregistrées), ou chaîne sans VOD et sans mémoire. La
        // barre promettait alors un passé qui n'existe pas, et
        // cliquer dedans ne donnait qu'un écran noir.
        var playable = !!(buffer || vod);

        seek.disabled = !playable;

        wrap.classList.toggle('tp9dvr-seek-off', !playable);

        dvrUpdateSeekWait(wrap, playable);

        var width = wrap.clientWidth;

        // Le retard croît vers la GAUCHE : le plus ancien instant
        // disponible est au bord gauche, le direct au bord droit.
        function place(zone, window) {
            if (!zone) {
                return;
            }

            if (!window || !(paintMax > 0) || !width) {
                zone.style.display = 'none';

                return;
            }

            var left = (1 - window.max / paintMax) * width;
            var right = (1 - window.min / paintMax) * width;

            if (left < 0) {
                left = 0;
            }

            if (right > width) {
                right = width;
            }

            zone.style.display = '';

            zone.style.left = left + 'px';

            // Plancher de 2 px : les toutes premières secondes
            // enregistrées ne pèsent pas un pixel, et c'est
            // justement celles qu'on guette.
            zone.style.width = Math.max(2, right - left) + 'px';
        }

        place(dvrQuery('.tp9dvr-zone-buf'), bufPaintWin);

        place(dvrQuery('.tp9dvr-zone-vod'), vodPaintWin);

        if (typeof dvrRenderAudioMarkers === 'function') {
            dvrRenderAudioMarkers(width, paintMax, lockPaint, paintEdgeOff);
        }

        var head = dvrQuery('.tp9dvr-head');

        if (head && width) {
            head.style.left =
                (
                    (parseInt(seek.value, 10) || 0) / 1000 * width
                ) + 'px';
        }

        // L'infobulle dit en toutes lettres ce que les couleurs
        // montrent : « violet » et « bleu » ne veulent rien dire
        // tout seuls. Elle est portée par le cadre et non par
        // l'input, qui ne reçoit plus le survol une fois inerte.
        var parts = [];

        if (bufPaintWin) {
            parts.push(
                tt('Violet : mémoire, ', 'Purple: memory, ') +
                dvrFormatReach(bufPaintWin.max - bufPaintWin.min)
            );
        }

        if (vod) {
            parts.push(tt('Disponible : ', 'Available: ') + dvrFormatReach(Math.max(1, vod.max - (lockPaint ? paintEdgeOff : vod.min))));
        }

        // Lorsque la barre est exploitable, la miniature + temps suivent le curseur
        // (.tp9dvr-preview) à la place de l'ancienne infobulle fixe au centre.
        wrap.dataset.tp9Tip = '';
        wrap.dataset.tp9TipSub = '';
        if (tooltipTarget === wrap) hideTooltip();

        // Une bulle n'est écrite qu'à l'arrivée de la souris :
        // « la mémoire enregistre 12 s » restait donc affiché
        // une minute plus tard. Elle est réécrite à chaque tick
        // tant qu'elle est à l'écran — refreshTooltipText ne
        // fait rien si la bulle pointe ailleurs.
        refreshTooltipText(wrap);
    }

    // Ce qui prend la place de la piste quand elle s'en va.
    //
    // Une seule chose mérite d'être dite : la mémoire en train
    // de se remplir, parce qu'il y a quelque chose à attendre
    // et qu'on peut dire combien de temps. Partout ailleurs —
    // chaîne sans VOD et sans mémoire, flux que la mémoire ne
    // sait pas rejouer — la place reste tenue mais vide :
    // l'infobulle du cadre dit déjà pourquoi, à qui la demande.
    function dvrUpdateSeekWait(wrap, playable) {
        var wait = wrap.querySelector('.tp9dvr-seek-wait');

        if (!wait) {
            return;
        }

        var channel = dvrChannelInUse;

        var waiting =
            !playable &&
            !!channel &&
            isDvrChannelArmed(channel) &&
            !dvrMemoryBlocked(channel) &&
            dvrUnsupportedChannel !== channel &&
            dvrBlobProbe !== false;

        wrap.classList.toggle('tp9dvr-seek-waiting', waiting);

        if (!waiting) {
            return;
        }

        var held = Math.round(dvrBufferRawDepthFor(channel));

        var text =
            tt('Mémoire en cours… ', 'Recording memory… ') + held + ' s / ' +
            DVR_MIN_BUFFER_SECONDS + ' s';

        var label = wait.querySelector('.tp9dvr-seek-wait-text');

        // Comparé avant d'écrire : ce tick tourne quatre fois
        // par seconde pour une valeur qui change une fois.
        if (label && label.textContent !== text) {
            label.textContent = text;
        }

        var fill = wait.querySelector('.tp9dvr-seek-wait-fill');

        if (fill) {
            fill.style.width =
                Math.min(
                    100,
                    (held / DVR_MIN_BUFFER_SECONDS) * 100
                ) + '%';
        }
    }

    // Le retard que la souris désigne, tant qu'elle est sur la
    // barre : « Position dans le passé » tout court ne disait pas où
    // l'on pointait, et il fallait cliquer pour le savoir.
    var dvrHoverOffset = null;

    // Un clic ferme la bulle partagée, où qu'il ait lieu (voir le
    // dernier écouteur d'attachTooltips), et rien ne la rouvre tant
    // que la souris n'ENTRE pas à nouveau sur un élément — un
    // mouseover ne part qu'au franchissement de la bordure.
    //
    // Sur la timeline, c'est intenable : on y clique précisément
    // sans bouger de place, et le temps survolé disparaissait donc
    // au premier déplacement demandé, pour ne revenir qu'après être
    // sorti du curseur puis revenu dessus.
    //
    // On la rallume au premier mouvement, ce qu'on fait de toute
    // façon en manipulant une barre de position. Réservé à la
    // timeline : sur un bouton, la bulle qui se rouvre juste après
    // le clic n'aurait rien à apprendre à personne.
    function dvrKeepSeekTooltip(wrap) {
        if (tooltipTarget === wrap) {
            return;
        }

        showTooltipFor(wrap);
    }

    // ------------------------------------------------------------
    // Miniatures au survol de la timeline DVR (façon TvSeekPreview XtraPlus)
    // ------------------------------------------------------------
    // Suit fluidement le curseur au-dessus de la barre DVR avec le temps
    // et l'heure locale encadrés juste sous la miniature.
    // Source 1 : planches storyboard Twitch (seekPreviewsURL / animatedPreviewURL).
    // Source 2 : si la VOD est encore en cours d'enregistrement (pas encore
    //            de storyboard) ou en mode mémoire RAM, un mini lecteur hls.js
    //            muet en basse qualité (160p/360p) décode l'image exacte puis
    //            se libère automatiquement 8 s après la fin du survol.

    var DVR_PREVIEW_W = 208;
    var DVR_PREVIEW_H = 117;
    var dvrPreviewState = {
        channel: '',
        infoUrl: null,
        board: null,
        boardLoadedAt: 0,
        boardLoading: false,
        boardMissing: false,
        sprites: Object.create(null),
        activeSpriteUrl: null,
        videoUrl: null,
        videoKind: null, // 'vod' | 'buffer'
        videoProbing: false,
        videoHls: null,
        videoReady: false,
        videoHasFrame: false,
        lastSeekAt: 0,
        pendingSeekSec: -1,
        seekTimer: null,
        releaseTimer: null,
        lastHoverCtx: null
    };

    function dvrPreviewReleaseVideo() {
        if (dvrPreviewState.seekTimer) {
            clearTimeout(dvrPreviewState.seekTimer);
            dvrPreviewState.seekTimer = null;
        }
        if (dvrPreviewState.releaseTimer) {
            clearTimeout(dvrPreviewState.releaseTimer);
            dvrPreviewState.releaseTimer = null;
        }
        if (dvrPreviewState.videoHls) {
            try { dvrPreviewState.videoHls.destroy(); } catch (e) {}
            dvrPreviewState.videoHls = null;
        }
        var vid = dvrQuery && dvrQuery('.tp9dvr-preview-video');
        if (vid) {
            try {
                vid.pause();
                vid.removeAttribute('src');
                vid.load();
            } catch (e2) {}
        }
        dvrPreviewState.videoReady = false;
        dvrPreviewState.videoHasFrame = false;
        dvrPreviewState.pendingSeekSec = -1;
    }

    function dvrPreviewResetForChannel(channel) {
        if (dvrPreviewState.channel === channel) return;
        dvrPreviewReleaseVideo();
        dvrPreviewState.channel = channel || '';
        dvrPreviewState.infoUrl = null;
        dvrPreviewState.board = null;
        dvrPreviewState.boardLoadedAt = 0;
        dvrPreviewState.boardLoading = false;
        dvrPreviewState.boardMissing = false;
        dvrPreviewState.sprites = Object.create(null);
        dvrPreviewState.activeSpriteUrl = null;
        dvrPreviewState.videoUrl = null;
        dvrPreviewState.videoKind = null;
        dvrPreviewState.videoProbing = false;
        dvrPreviewState.lastHoverCtx = null;
    }

    function dvrPreviewResolveInfoUrl(channel) {
        var entry = channel && dvrVodCache[channel];
        if (!entry) return null;
        if (entry.seekPreviewsURL) return entry.seekPreviewsURL;
        if (entry.animatedPreviewURL && entry.id && String(entry.id).indexOf('cf_') !== 0) {
            var cut = entry.animatedPreviewURL.lastIndexOf('/');
            if (cut > 0) {
                return entry.animatedPreviewURL.slice(0, cut) + '/' + entry.id + '-info.json';
            }
        }
        return null;
    }

    function dvrPreviewLoadBoard(channel, infoUrl) {
        if (!infoUrl || dvrPreviewState.boardLoading || dvrPreviewState.boardMissing) return;
        dvrPreviewState.infoUrl = infoUrl;
        dvrPreviewState.boardLoading = true;
        var base = infoUrl.slice(0, infoUrl.lastIndexOf('/'));
        dvrFetchWithTimeout(infoUrl, { method: 'GET', credentials: 'omit' }, 6000)
            .then(function (resp) {
                if (!resp || !resp.ok) {
                    if (resp && (resp.status === 403 || resp.status === 404)) {
                        dvrPreviewState.boardMissing = true;
                        dvrPreviewResolveLowResVideo(channel);
                    }
                    return null;
                }
                return resp.json();
            })
            .then(function (arr) {
                dvrPreviewState.boardLoading = false;
                if (dvrPreviewState.channel !== channel) return;
                if (!Array.isArray(arr) || !arr.length) {
                    if (dvrPreviewState.boardMissing) {
                        dvrPreviewResolveLowResVideo(channel);
                    }
                    return;
                }
                var entry = null;
                for (var i = 0; i < arr.length; i++) {
                    if (arr[i] && arr[i].quality === 'high') { entry = arr[i]; break; }
                }
                if (!entry) entry = arr[0];
                if (!entry || !Array.isArray(entry.images) || !entry.images.length) return;
                var imgs = entry.images.map(function (name) {
                    return /^https?:\/\//i.test(name) ? name : (base + '/' + name);
                });
                // Si le live est en cours, la dernière planche grandit : on la rafraîchit
                if (dvrPreviewState.board && imgs.length) {
                    delete dvrPreviewState.sprites[imgs[imgs.length - 1]];
                }
                dvrPreviewState.board = {
                    width: Number(entry.width) || 220,
                    height: Number(entry.height) || 124,
                    cols: Number(entry.cols) || 5,
                    rows: Number(entry.rows) || 10,
                    interval: Number(entry.interval) || 10,
                    images: imgs
                };
                dvrPreviewState.boardLoadedAt = Date.now();
                if (dvrPreviewState.lastHoverCtx) {
                    var hc = dvrPreviewState.lastHoverCtx;
                    dvrPreviewUpdate(hc.wrap, hc.cursorX, hc.barWidth, hc.ratio, hc.offsetSec);
                }
            })
            .catch(function () {
                dvrPreviewState.boardLoading = false;
            });
    }

    function dvrPreviewResolveLowResVideo(channel) {
        if (dvrPreviewState.videoUrl || dvrPreviewState.videoProbing) return;
        var vodInfo = dvrVodInfoFor(channel);
        var entry = channel && dvrVodCache[channel];
        var access = entry && entry.id ? dvrVodAccess[entry.id] : null;
        var folder = null;
        var infoUrl = dvrPreviewResolveInfoUrl(channel);
        if (infoUrl && infoUrl.indexOf('/storyboards/') > 0) {
            folder = infoUrl.slice(0, infoUrl.indexOf('/storyboards/'));
        } else if (access && access.base) {
            folder = access.base;
        } else if (vodInfo && vodInfo.url && vodInfo.url.indexOf('/index-dvr.m3u8') > 0) {
            folder = vodInfo.url.replace(/\/[^\/]+\/index-dvr\.m3u8.*$/i, '');
        }
        var cands = [];
        if (folder) {
            cands.push(folder + '/160p30/index-dvr.m3u8');
            cands.push(folder + '/360p30/index-dvr.m3u8');
            cands.push(folder + '/480p30/index-dvr.m3u8');
        }
        if (vodInfo && vodInfo.url && cands.indexOf(vodInfo.url) < 0) {
            cands.push(vodInfo.url);
        }
        if (!cands.length) {
            // Pas de VOD : si la mémoire RAM DVR est active, on l'utilise directement !
            if (dvrBufferDepthFor(channel) > 0 && dvrSegments.length >= 2) {
                dvrPreviewState.videoUrl = dvrMemoryPlaylistUrl();
                dvrPreviewState.videoKind = 'buffer';
                if (dvrPreviewState.lastHoverCtx) {
                    var hcBuf = dvrPreviewState.lastHoverCtx;
                    dvrPreviewUpdate(hcBuf.wrap, hcBuf.cursorX, hcBuf.barWidth, hcBuf.ratio, hcBuf.offsetSec);
                }
            }
            return;
        }
        dvrPreviewState.videoProbing = true;
        var idx = 0;
        var tryNext = function () {
            if (dvrPreviewState.channel !== channel) {
                dvrPreviewState.videoProbing = false;
                return;
            }
            if (idx >= cands.length) {
                dvrPreviewState.videoProbing = false;
                return;
            }
            var cand = cands[idx++];
            dvrFetchWithTimeout(cand, { method: 'GET', credentials: 'omit' }, 4500)
                .then(function (r) {
                    if (dvrPreviewState.channel !== channel) {
                        dvrPreviewState.videoProbing = false;
                        return;
                    }
                    if (r && r.ok) {
                        dvrPreviewState.videoUrl = cand;
                        dvrPreviewState.videoKind = 'vod';
                        dvrPreviewState.videoProbing = false;
                        if (dvrPreviewState.lastHoverCtx) {
                            var hc = dvrPreviewState.lastHoverCtx;
                            dvrPreviewUpdate(hc.wrap, hc.cursorX, hc.barWidth, hc.ratio, hc.offsetSec);
                        }
                        return;
                    }
                    tryNext();
                })
                .catch(function () { tryNext(); });
        };
        tryNext();
    }

    function dvrPreviewEnsureVideo(frameEl, targetMediaSec) {
        if (!dvrPreviewState.videoUrl) return;
        var vid = frameEl && frameEl.querySelector('.tp9dvr-preview-video');
        var lib = dvrHlsLib();
        if (!vid || !lib) return;

        if (!dvrPreviewState.videoHls) {
            var opts = {
                enableWorker: false,
                lowLatencyMode: false,
                maxBufferLength: 6,
                maxMaxBufferLength: 10,
                backBufferLength: 10,
                startLevel: 0,
                autoStartLoad: true
            };
            if (dvrPreviewState.videoKind === 'buffer') {
                opts.pLoader = dvrMemoryLoader;
            }
            if (isFinite(targetMediaSec) && targetMediaSec >= 0) {
                opts.startPosition = targetMediaSec;
            }
            var h = new lib(opts);
            dvrPreviewState.videoHls = h;
            dvrPreviewState.videoReady = false;
            dvrPreviewState.videoHasFrame = false;
            vid.muted = true;
            vid.volume = 0;
            if (!vid.__tp9PreviewBound) {
                vid.__tp9PreviewBound = true;
                var onFrame = function () {
                    dvrPreviewState.videoHasFrame = true;
                    var f = dvrQuery && dvrQuery('.tp9dvr-preview-frame');
                    if (f && dvrPreviewState.lastHoverCtx) {
                        f.classList.add('tp9dvr-preview-has-media', 'tp9dvr-preview-video-on');
                        dvrPreviewPlace(dvrPreviewState.lastHoverCtx.wrap, dvrPreviewState.lastHoverCtx.cursorX, dvrPreviewState.lastHoverCtx.barWidth);
                    }
                };
                vid.addEventListener('loadeddata', onFrame);
                vid.addEventListener('seeked', onFrame);
            }
            h.on(lib.Events.MANIFEST_PARSED, function () {
                dvrPreviewState.videoReady = true;
                try { vid.pause(); } catch (eP) {}
                if (dvrPreviewState.pendingSeekSec >= 0) {
                    dvrPreviewSeekVideo(vid, dvrPreviewState.pendingSeekSec, true);
                }
            });
            h.loadSource(dvrPreviewState.videoUrl);
            h.attachMedia(vid);
        }

        if (isFinite(targetMediaSec) && targetMediaSec >= 0) {
            dvrPreviewSeekVideo(vid, targetMediaSec, false);
        }
    }

    function dvrPreviewSeekVideo(vid, targetSec, immediate) {
        if (!vid || !isFinite(targetSec)) return;
        dvrPreviewState.pendingSeekSec = targetSec;
        var doSeek = function () {
            dvrPreviewState.seekTimer = null;
            if (!dvrPreviewState.videoHls || dvrPreviewState.pendingSeekSec < 0) return;
            var t = dvrPreviewState.pendingSeekSec;
            var dur = Number(vid.duration);
            if (isFinite(dur) && dur > 0) {
                t = Math.max(0, Math.min(dur - 0.5, t));
            }
            dvrPreviewState.lastSeekAt = Date.now();
            try {
                if (Math.abs((vid.currentTime || 0) - t) >= 1.2) {
                    vid.currentTime = t;
                }
            } catch (e) {}
        };
        var elapsed = Date.now() - dvrPreviewState.lastSeekAt;
        if (immediate || elapsed >= 180) {
            if (dvrPreviewState.seekTimer) {
                clearTimeout(dvrPreviewState.seekTimer);
                dvrPreviewState.seekTimer = null;
            }
            doSeek();
        } else if (!dvrPreviewState.seekTimer) {
            dvrPreviewState.seekTimer = setTimeout(doSeek, Math.max(40, 180 - elapsed));
        }
    }

    function dvrPreviewPlace(wrap, cursorX, barWidth) {
        var previewEl = wrap && wrap.querySelector('.tp9dvr-preview');
        if (!previewEl) return;
        var frameEl = previewEl.querySelector('.tp9dvr-preview-frame');
        var pillEl = previewEl.querySelector('.tp9dvr-preview-pill');
        var hasFrame = frameEl && frameEl.classList.contains('tp9dvr-preview-has-media');
        var cardW = hasFrame ? DVR_PREVIEW_W : Math.max(96, (pillEl && pillEl.offsetWidth) || 120);
        var half = cardW / 2;
        var clampedX = Math.max(half + 4, Math.min(Math.max(half + 4, barWidth - half - 4), cursorX));
        previewEl.style.left = clampedX.toFixed(1) + 'px';
    }

    function dvrPreviewHide() {
        dvrPreviewState.lastHoverCtx = null;
        var previewEl = dvrQuery && dvrQuery('.tp9dvr-preview');
        if (previewEl) {
            previewEl.classList.remove('tp9dvr-preview-on');
        }
        if (dvrPreviewState.releaseTimer) {
            clearTimeout(dvrPreviewState.releaseTimer);
        }
        if (dvrPreviewState.videoHls) {
            dvrPreviewState.releaseTimer = setTimeout(function () {
                dvrPreviewState.releaseTimer = null;
                if (!dvrPreviewState.lastHoverCtx) {
                    dvrPreviewReleaseVideo();
                }
            }, 8000);
        }
    }

    function dvrPreviewUpdate(wrap, cursorX, barWidth, ratio, offsetSec) {
        var previewEl = wrap && wrap.querySelector('.tp9dvr-preview');
        if (!previewEl) return;
        var channel = dvrChannelInUse;
        dvrPreviewResetForChannel(channel);
        if (dvrPreviewState.releaseTimer) {
            clearTimeout(dvrPreviewState.releaseTimer);
            dvrPreviewState.releaseTimer = null;
        }

        dvrPreviewState.lastHoverCtx = {
            wrap: wrap,
            cursorX: cursorX,
            barWidth: barWidth,
            ratio: ratio,
            offsetSec: offsetSec
        };

        // Met à jour le temps encadré + heure locale (ex. -6 min 55 s · 21:41)
        var deltaEl = previewEl.querySelector('.tp9dvr-preview-delta');
        var sepEl = previewEl.querySelector('.tp9dvr-preview-sep');
        var clockEl = previewEl.querySelector('.tp9dvr-preview-clock');
        var isLiveEdge = offsetSec < 1.5 && !(typeof expVodLockLiveReturn === 'function' && expVodLockLiveReturn());
        var deltaText = isLiveEdge ? tt('Direct', 'Live') : dvrFormatHover(offsetSec);
        if (deltaEl && deltaEl.textContent !== deltaText) deltaEl.textContent = deltaText;

        var targetWallMs = dvrLiveNow() - offsetSec * 1000;
        if (isFinite(targetWallMs) && targetWallMs > 0) {
            var dt = new Date(targetWallMs);
            var hh = dt.getHours();
            var mm = dt.getMinutes();
            var clockStr = (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
            if (clockEl && clockEl.textContent !== clockStr) clockEl.textContent = clockStr;
            if (sepEl) sepEl.style.display = '';
            if (clockEl) clockEl.style.display = '';
        } else {
            if (sepEl) sepEl.style.display = 'none';
            if (clockEl) clockEl.style.display = 'none';
        }

        previewEl.classList.add('tp9dvr-preview-on');

        var frameEl = previewEl.querySelector('.tp9dvr-preview-frame');
        var vodInfo = dvrVodInfoFor(channel);
        var vodStartWall = (vodInfo && isFinite(vodInfo.startWall)) ? vodInfo.startWall : NaN;
        var posVodSec = isFinite(vodStartWall) ? Math.max(0, (targetWallMs - vodStartWall) / 1000) : NaN;
        var bufSpan = dvrBufferDepthFor(channel);
        var bufStartWall = (bufSpan > 0 && dvrSegmentsEndWall) ? (dvrSegmentsEndWall - dvrSegmentsSpan * 1000) : NaN;
        var posBufSec = isFinite(bufStartWall) ? Math.max(0, (targetWallMs - bufStartWall) / 1000) : NaN;

        // 1) Tentative Storyboards Twitch (comme TvSeekPreview.loadBoard)
        var infoUrl = dvrPreviewResolveInfoUrl(channel);
        if (
            infoUrl &&
            !dvrPreviewState.boardMissing &&
            (!dvrPreviewState.board || (!dvrStreamEnded() && (Date.now() - dvrPreviewState.boardLoadedAt) > 60000))
        ) {
            dvrPreviewLoadBoard(channel, infoUrl);
        }

        var board = dvrPreviewState.board;
        var renderedSprite = false;
        if (board && isFinite(posVodSec) && board.interval > 0) {
            var perImg = board.cols * board.rows;
            var idx = Math.floor(posVodSec / board.interval);
            var sheetUrl = board.images[Math.floor(idx / perImg)] || null;
            if (sheetUrl) {
                var cell = idx % perImg;
                var col = cell % board.cols;
                var row = Math.floor(cell / board.cols);
                if (dvrPreviewState.sprites[sheetUrl] === true) {
                    if (frameEl) {
                        frameEl.classList.add('tp9dvr-preview-has-media');
                        frameEl.classList.remove('tp9dvr-preview-video-on');
                        frameEl.style.backgroundImage = 'url("' + sheetUrl.replace(/"/g, '\\"') + '")';
                        frameEl.style.backgroundSize = (board.cols * DVR_PREVIEW_W) + 'px ' + (board.rows * DVR_PREVIEW_H) + 'px';
                        frameEl.style.backgroundPosition = (-col * DVR_PREVIEW_W) + 'px ' + (-row * DVR_PREVIEW_H) + 'px';
                    }
                    renderedSprite = true;
                } else if (dvrPreviewState.sprites[sheetUrl] !== 'loading') {
                    dvrPreviewState.sprites[sheetUrl] = 'loading';
                    dvrPreviewState.activeSpriteUrl = sheetUrl;
                    var img = new Image();
                    img.onload = function () {
                        dvrPreviewState.sprites[sheetUrl] = true;
                        if (dvrPreviewState.channel === channel && dvrPreviewState.lastHoverCtx) {
                            var hc = dvrPreviewState.lastHoverCtx;
                            dvrPreviewUpdate(hc.wrap, hc.cursorX, hc.barWidth, hc.ratio, hc.offsetSec);
                        }
                    };
                    img.onerror = function () {
                        dvrPreviewState.sprites[sheetUrl] = false;
                    };
                    img.src = sheetUrl;
                }
            }
        }

        // 2) Repli vidéo basse qualité (live en cours sans storyboard, zone au-delà du storyboard, ou mémoire RAM)
        if (!renderedSprite) {
            var needVideoFallback =
                dvrPreviewState.boardMissing ||
                !infoUrl ||
                (board && isFinite(posVodSec) && Math.floor(posVodSec / board.interval) >= board.cols * board.rows * board.images.length);
            if (needVideoFallback) {
                if (!dvrPreviewState.videoUrl && !dvrPreviewState.videoProbing) {
                    dvrPreviewResolveLowResVideo(channel);
                }
                if (dvrPreviewState.videoUrl) {
                    var seekTarget = dvrPreviewState.videoKind === 'buffer' ? posBufSec : posVodSec;
                    if (isFinite(seekTarget)) {
                        dvrPreviewEnsureVideo(frameEl, seekTarget);
                    }
                    if (frameEl && dvrPreviewState.videoHasFrame) {
                        frameEl.classList.add('tp9dvr-preview-has-media', 'tp9dvr-preview-video-on');
                    }
                }
            }
        }

        dvrPreviewPlace(wrap, cursorX, barWidth);
    }

    // Appelée à chaque mouvement de souris sur la barre : elle
    // convertit l'abscisse du curseur en retard, puis met à jour la
    // miniature + temps encadré qui suivent le curseur.
    function dvrTrackHover(wrap, clientX) {

        // Barre inerte : elle n'a aucune position à désigner, et son
        // titre dit déjà pourquoi.
        if (wrap.classList.contains('tp9dvr-seek-off')) {
            dvrHoverOffset = null;
            dvrPreviewHide();

            return;
        }

        var max = dvrTimelineMax(dvrChannelInUse);

        var rect = wrap.getBoundingClientRect();

        if (!(max > 0) || !rect.width) {
            dvrHoverOffset = null;
            dvrPreviewHide();

            return;
        }

        var cursorX = clientX - rect.left;
        var ratio = cursorX / rect.width;

        if (ratio < 0) {
            ratio = 0;
        }

        if (ratio > 1) {
            ratio = 1;
        }

        // Le bord droit, c'est le direct (ou le bord VOD sans pub en mode Experimental) :
        // le retard croît vers la gauche.
        var hoverMax = (!dvrStreamEnded() && typeof expVodLockLiveReturn === 'function' && expVodLockLiveReturn())
            ? Math.max(1, max - (typeof expVodCurrentEdgeOffset === 'function' ? expVodCurrentEdgeOffset() : 30))
            : max;
        dvrHoverOffset = hoverMax * (1 - ratio);

        // Masque l'ancienne infobulle fixe au centre : la miniature + le temps suivent le curseur
        if (wrap.dataset.tp9Tip) {
            delete wrap.dataset.tp9Tip;
            delete wrap.dataset.tp9TipSub;
        }
        if (typeof hideTooltip === 'function' && tooltipTarget === wrap) {
            hideTooltip();
        }
        dvrPreviewUpdate(wrap, cursorX, rect.width, ratio, dvrHoverOffset);
    }

    // Pourquoi la barre ne répond pas. « Rien à rejouer » tout court
    // laisserait croire à une panne, alors qu'il n'y a le plus
    // souvent qu'à attendre quelques secondes.
    function dvrStartTicker() {
        dvrStopTicker();

        dvrTicker = setInterval(dvrTick, 250);
    }

    function dvrStopTicker() {
        if (dvrTicker) {
            clearInterval(dvrTicker);

            dvrTicker = null;
        }
    }

    // ------------------------------------------------------------
    // Position : l'habillage se cale sur le lecteur Twitch
    // ------------------------------------------------------------

    // 🔎 Diagnostic : Twitch retire ses commandes à la fin d'un stream.
    var dvrControlsDiag = 'ok';

    function dvrDiagControls(state) {
        if (state === dvrControlsDiag) return;
        dvrControlsDiag = state;
        if (state === 'none') {
            logEvent('warn', '🔎 Twitch a retiré la barre de commandes de son lecteur (ou sa vidéo) : plus aucune commande du retour arrière');
        } else if (state === 'left') {
            logEvent('warn', '🔎 Twitch a retiré ses commandes de gauche (lecture, volume) : les nôtres prennent le relais');
        } else {
            logEvent('info', '🔎 Les commandes du lecteur Twitch sont revenues');
        }
    }

    function positionDvrOverlay() {
        if (!dvrOverlay) return;
        if (dvrLiveVideo && !dvrLiveVideo.isConnected) {
            var refreshedLive = findPlaybackVideo();
            if (refreshedLive) dvrLiveVideo = refreshedLive;
        }
        var controls = dvrNativeControls();
        var video = (dvrLiveVideo && dvrLiveVideo.isConnected) ? dvrLiveVideo : findPlaybackVideo();
        var playerRoot = typeof dvrFindPlayerRoot === 'function' ? dvrFindPlayerRoot() : null;
        var host = null;
        if (video && video.isConnected && video.parentElement) {
            var vHostRect = video.parentElement.getBoundingClientRect();
            if (vHostRect.width > 100 && vHostRect.height > 100) {
                host = video.parentElement;
            }
        }
        if (!host && playerRoot) {
            host = playerRoot.querySelector('.video-player__container') || playerRoot;
        }
        if (!host) {
            if (!(typeof expVodIsStartupGateActive === 'function' && expVodIsStartupGateActive())) {
                dvrDiagControls('none');
            }
            return;
        }
        // En fin de live (ou quand Twitch démonte ses contrôles pour afficher l'écran
        // des précédents streams), on monte tout de même dvrOverlay par-dessus le lecteur
        // dès qu'on est en retour arrière, avec la barre autonome en bas de l'image.
        var isReplayingNow = !dvrIsLive();
        if (!controls && !isReplayingNow) {
            if (!(typeof expVodIsStartupGateActive === 'function' && expVodIsStartupGateActive())) {
                dvrDiagControls('none');
            }
            return;
        }
        if (isReplayingNow && dvrStreamEnded() && playerRoot) {
            // Fin de stream en lecture DVR : placer dvrOverlay dans la racine visible du lecteur
            // (au-dessus de l'écran hors ligne / streams précédents, sous les contrôles natifs).
            var endHost = playerRoot.querySelector('.video-player__container') || playerRoot;
            if (endHost && endHost.isConnected) {
                host = endHost;
            }
        }
        // Same stacking context as the video, after spAutoplayOverlay so DVR rewind sits on top of ads too.
        var afterVideoNode = (spAutoplayOverlay && spAutoplayOverlay.parentNode === host)
            ? spAutoplayOverlay.nextSibling
            : (video && video.parentElement === host ? video.nextSibling : null);
        if (dvrOverlay.parentNode !== host || (spAutoplayOverlay && spAutoplayOverlay.parentNode === host && dvrOverlay.nextSibling === spAutoplayOverlay)) {
            if (afterVideoNode) {
                host.insertBefore(dvrOverlay, afterVideoNode);
            } else {
                host.appendChild(dvrOverlay);
            }
        }
        if (!controls) {
            dvrNativeBar.classList.add('tp9dvr-standalone-bar');
            if (dvrNativeBar.parentNode !== dvrOverlay) {
                dvrOverlay.appendChild(dvrNativeBar);
            }
            var standaloneGroup = dvrEnsureFallbackGroup();
            if (standaloneGroup.parentNode !== dvrNativeBar) {
                dvrNativeBar.appendChild(standaloneGroup);
            }
            if (dvrNativeInfo.parentNode !== standaloneGroup) {
                standaloneGroup.appendChild(dvrNativeInfo);
            }
            dvrDiagControls('left');
            return;
        }
        dvrNativeBar.classList.remove('tp9dvr-standalone-bar');
        if (dvrNativeBar.parentNode !== controls) controls.prepend(dvrNativeBar);
        var leftControls = controls.querySelector('.player-controls__left-control-group');
        if (leftControls) {
            if (dvrFallbackGroup && dvrFallbackGroup.parentNode) dvrFallbackGroup.remove();
            if (dvrNativeInfo.parentNode !== leftControls) leftControls.appendChild(dvrNativeInfo);
        } else {
            // Fin de stream : Twitch retire lecture et volume. Les nôtres
            // prennent leur place, à gauche des boutons qui restent.
            var group = dvrEnsureFallbackGroup();
            var right = controls.querySelector('.player-controls__right-control-group');
            if (right && right.parentNode) {
                if (group.parentNode !== right.parentNode || group.nextSibling !== right) {
                    right.parentNode.insertBefore(group, right);
                }
            } else if (group.parentNode !== controls) {
                controls.appendChild(group);
            }
            if (dvrNativeInfo.parentNode !== group) group.appendChild(dvrNativeInfo);
        }
        dvrDiagControls(leftControls ? 'ok' : 'left');
    }

    // ------------------------------------------------------------
    // NORMALISATION DU SON (COMPRESSEUR MULTIBANDE)
    // ------------------------------------------------------------
    //
    // Même principe que le « Compresseur audio » de Xtra (Android,
    // DynamicsProcessing) : le son est coupé en bandes de
    // fréquences, chaque bande est compressée à part, puis tout est
    // ressommé et passé dans un limiteur. Un seuil très bas et un
    // genou très large tassent doucement tout ce qui dépasse : un
    // micro trop fort redescend, une vidéo trop faible remonte.
    //
    // createMediaElementSource est sans retour : une fois branchée,
    // une vidéo ne sort plus que par le graphe. Couper l'option ne
    // débranche donc rien, l'entrée part juste en direct vers la
    // sortie.

    // Coupures entre les quatre bandes, en Hz.
    var AUDIO_NORM_CROSSOVERS = [120, 800, 4000];

    // Réglages du compresseur multibande 4 bandes (Linkwitz-Riley 24 dB/oct) :
    // seuil abaissé, ratio 2.8:1 et gain de rattrapage (+3.5 dB) couplés à
    // une compensation Pre-Gain / Post-Gain du volume du lecteur pour que
    // les chuchotements remontent et que les cris soient plafonnés par le
    // limiteur (-1.5 dB) quelle que soit la position du curseur de volume.
    var AUDIO_NORM_BAND = {
        threshold: -56,
        knee: 34,
        ratio: 2.8,
        attack: 0.003,
        release: 0.22
    };

    var AUDIO_NORM_MAKEUP_DB = 3.5;

    var audioNormCtx = null;
    var audioNormInput = null;
    var audioNormChain = null;
    var audioNormPreGain = null;
    var audioNormPostGain = null;
    var audioNormVideos = new WeakSet();
    var audioNormConnectedVideos = new Set();
    var audioNormWaitingGesture = false;

    function audioNormDetach(video, releaseSourceRef) {
        if (!video) {
            return;
        }
        audioNormConnectedVideos.delete(video);
        audioNormVideos.delete(video);
        var sourceNode = video.__tp9AudioSource || null;
        if (sourceNode) {
            try {
                sourceNode.disconnect();
            } catch (e) {}
            if (releaseSourceRef) {
                video.__tp9AudioSource = null;
            }
        }
    }

    function audioNormBuildChain(ctx) {

        // Q de Butterworth (0,707). Web Audio le prend en dB pour
        // les passe-bas/passe-haut, mais tel quel pour le passe-tout.
        function filter(type, frequency) {
            var node = ctx.createBiquadFilter();
            node.type = type;
            node.frequency.value = frequency;
            node.Q.value = type === 'allpass'
                ? Math.SQRT1_2
                : 20 * Math.log10(Math.SQRT1_2);
            return node;
        }

        // Linkwitz-Riley 24 dB/oct : deux Butterworth en cascade. Le
        // grave et l'aigu d'une même coupure se ressomment à plat.
        function split(from, frequency) {
            return ['lowpass', 'highpass'].map(function (type) {
                var first = filter(type, frequency);
                var second = filter(type, frequency);
                from.connect(first);
                first.connect(second);
                return second;
            });
        }

        function compressBand(from) {
            var comp = ctx.createDynamicsCompressor();
            comp.threshold.value = AUDIO_NORM_BAND.threshold;
            comp.knee.value = AUDIO_NORM_BAND.knee;
            comp.ratio.value = AUDIO_NORM_BAND.ratio;
            comp.attack.value = AUDIO_NORM_BAND.attack;
            comp.release.value = AUDIO_NORM_BAND.release;
            from.connect(comp);
            comp.connect(sum);
        }

        var input = ctx.createGain();
        var preGain = ctx.createGain();
        var sum = ctx.createGain();
        var postGain = ctx.createGain();
        var cuts = AUDIO_NORM_CROSSOVERS;

        audioNormPreGain = preGain;
        audioNormPostGain = postGain;

        input.connect(preGain);

        // Coupure du milieu d'abord, puis chaque moitié en deux. Un
        // passe-tout sur chaque moitié lui donne la phase de la
        // coupure de l'autre moitié, sinon la somme se creuse autour
        // des fréquences de coupure.
        var halves = split(preGain, cuts[1]);

        var lowAligned = filter('allpass', cuts[2]);
        var highAligned = filter('allpass', cuts[0]);

        halves[0].connect(lowAligned);
        halves[1].connect(highAligned);

        split(lowAligned, cuts[0]).forEach(compressBand);
        split(highAligned, cuts[2]).forEach(compressBand);

        var makeup = ctx.createGain();
        makeup.gain.value = Math.pow(10, AUDIO_NORM_MAKEUP_DB / 20);

        // Limiteur brickwall : rattrape les crêtes et hurlements que la
        // somme des bandes peut encore produire.
        var limiter = ctx.createDynamicsCompressor();
        limiter.threshold.value = -1.5;
        limiter.knee.value = 0;
        limiter.ratio.value = 20;
        limiter.attack.value = 0.001;
        limiter.release.value = 0.08;

        sum.connect(makeup);
        makeup.connect(limiter);
        limiter.connect(postGain);
        postGain.connect(ctx.destination);

        return input;
    }

    // Compense l'atténuation de video.volume en entrée du compresseur
    // (Pre-Gain = 1 / volume) puis réapplique le volume choisi en sortie
    // du limiteur (Post-Gain = volume), afin que la normalisation et le
    // limiteur travaillent toujours au niveau nominal 100 % même quand
    // le volume du lecteur Twitch est réglé bas (ex: 10 % ou 20 %).
    function audioNormSyncVolumeGain(targetVideo) {
        if (!audioNormPreGain || !audioNormPostGain) {
            return;
        }
        // Toujours piloter le gain global partagé depuis le lecteur ACTIF au premier plan :
        // empêche un lecteur en coulisse/muet (ex. préchauffage Swap normal ou lecteur
        // principal coupé pendant une pub) de mettre audioNormPostGain à 0 et de couper le son.
        var fgVideo = getForegroundStreamVideo();
        var video = (targetVideo && fgVideo && targetVideo === fgVideo)
            ? targetVideo
            : (fgVideo || (
                targetVideo &&
                (targetVideo === dvrVideo || targetVideo === spAutoplayVideo || !isExcludedFromMainVolumeGuard(targetVideo))
                    ? targetVideo
                    : null
            ));
        var saved = getSavedChannelVolume(getEffectiveVolumeChannel());
        var savedBase = (saved !== null && Number.isFinite(saved)) ? Math.max(0, Math.min(1, saved)) : null;
        var vol;
        if (
            dvrAudioBridge &&
            video &&
            (video === spAutoplayVideo || video === dvrVideo)
        ) {
            var bridgeMuted = Boolean(dvrAudioBridge.muted || dvrUserExplicitMuted);
            vol = bridgeMuted ? 0 : (typeof dvrAudioBridge.volume === 'number' ? dvrAudioBridge.volume : (savedBase !== null ? savedBase : 1));
        } else {
            vol = (video && typeof video.volume === 'number')
                ? (video.muted ? 0 : video.volume)
                : (savedBase !== null ? savedBase : 1);
        }
        if (!isNativeVolumeUserActive() && savedBase !== null) {
            if (dvrUserExplicitMuted || savedBase === 0) {
                vol = 0;
            } else if (vol > savedBase + 0.02) {
                vol = savedBase;
            }
        }
        function setGainSmooth(param, targetVal) {
            if (!param) return;
            var cur = param.value;
            if (Math.abs(cur - targetVal) < 0.0005) return;
            try {
                if (audioNormCtx && typeof param.setTargetAtTime === 'function') {
                    var nowT = audioNormCtx.currentTime;
                    if (typeof param.cancelScheduledValues === 'function') {
                        param.cancelScheduledValues(nowT);
                    }
                    param.setTargetAtTime(targetVal, nowT, 0.015);
                    return;
                }
            } catch (eSmooth) {}
            param.value = targetVal;
        }
        if (
            vol <= 0.001 ||
            (typeof expVodIsStartupGateActive === 'function' && expVodIsStartupGateActive() && (!dvrOverlay || dvrIsLive()))
        ) {
            setGainSmooth(audioNormPreGain.gain, 1);
            setGainSmooth(audioNormPostGain.gain, 0);
            return;
        }
        var clamped = Math.max(0.08, Math.min(1, vol));
        setGainSmooth(audioNormPreGain.gain, 1 / clamped);
        setGainSmooth(audioNormPostGain.gain, clamped);
    }

    var audioBoostGain = null;

    function isAudioGraphNeeded() {
        return !SCRIPT_OFF_AT_LOAD && (
            !!pageConfig.audioNormalize ||
            (!!pageConfig.audioBoost && currentAudioBoostLevel > 1)
        );
    }

    function audioNormContext() {
        if (audioNormCtx) {
            return audioNormCtx;
        }

        var Ctx = window.AudioContext || window.webkitAudioContext;

        if (!Ctx) {
            return null;
        }

        try {
            audioNormCtx = new Ctx();
            audioNormInput = audioNormCtx.createGain();
            audioBoostGain = audioNormCtx.createGain();
            audioBoostGain.gain.value = (pageConfig.audioBoost && currentAudioBoostLevel > 1) ? currentAudioBoostLevel : 1;
            audioNormChain = audioNormBuildChain(audioNormCtx);
        } catch (e) {
            console.warn('[TwitchProxy][Audio] Web Audio indisponible :', e);
            audioNormCtx = null;
            return null;
        }

        audioNormRoute();

        audioNormCtx.addEventListener('statechange', function () {
            if (audioNormCtx.state === 'running') {
                audioNormStopWaiting();
                audioNormScan();
            }
        });

        return audioNormCtx;
    }

    function audioNormRoute() {
        if (!audioNormCtx) {
            return;
        }

        try {
            audioNormInput.disconnect();
        } catch (e) {}
        try {
            if (audioBoostGain) audioBoostGain.disconnect();
        } catch (e) {}

        var boostVal = (pageConfig.audioBoost && currentAudioBoostLevel > 1) ? currentAudioBoostLevel : 1;
        if (audioBoostGain) {
            audioBoostGain.gain.value = boostVal;
            audioNormInput.connect(audioBoostGain);
            audioBoostGain.connect(
                pageConfig.audioNormalize ? audioNormChain : audioNormCtx.destination
            );
        } else {
            audioNormInput.connect(
                pageConfig.audioNormalize ? audioNormChain : audioNormCtx.destination
            );
        }
    }

    // Le lecteur de Twitch, et le nôtre quand on rejoue le passé.
    // Les aperçus muets des vignettes restent en dehors.
    function audioNormIsTarget(video) {
        if (!video) return false;
        if (video === dvrVideo || video === spAutoplayVideo) {
            return true;
        }
        if (isExcludedFromMainVolumeGuard(video)) {
            return false;
        }
        if (video === findPlaybackVideo()) {
            return true;
        }
        // Pendant ou en sortie de coupure pub (Proxy), Twitch peut
        // instancier un nouveau <video> avant d'avoir retiré l'ancien du DOM :
        // on accepte tout <video> situé dans le conteneur du lecteur principal.
        return !!(video.closest && video.closest('.video-player, .persistent-player, [data-a-target="video-player"]'));
    }

    function audioNormAttach(video) {
        if (!video) {
            return;
        }

        var ctx = audioNormContext();

        if (!ctx) {
            return;
        }

        // Brancher sur un contexte suspendu (le navigateur attend un
        // clic avant d'autoriser le son) rendrait la vidéo muette :
        // elle sort en direct jusque-là.
        if (ctx.state !== 'running') {
            audioNormWaitForGesture();
            return;
        }

        if (!isMiniPlayerVideo(video) && !isOwnPlayerVideo(video)) {
            enforceSavedVolumeOnVideoSync(video);
        }
        audioNormSyncVolumeGain(video);

        if (audioNormVideos.has(video)) {
            return;
        }

        audioNormVideos.add(video);

        var normKindLabel = video === spAutoplayVideo
            ? 'autoplay sans pub'
            : (video === dvrVideo || isOwnPlayerVideo(video)
                ? 'retour arrière'
                : ((typeof getCurrentVodRouteId === 'function' && getCurrentVodRouteId()) ? 'VOD Twitch' : 'Twitch'));
        var sourceNode = video.__tp9AudioSource || null;
        try {
            if (!sourceNode) {
                sourceNode = ctx.createMediaElementSource(video);
                video.__tp9AudioSource = sourceNode;
            }
            sourceNode.connect(audioNormInput);
            audioNormConnectedVideos.add(video);
            if (!video.__tp9AudioLogged) {
                video.__tp9AudioLogged = true;
                logEvent('info', '🔊 Normalisation du son branchée sur le lecteur (' +
                    normKindLabel +
                    ') : son traité jusqu\'au prochain F5, même si l\'option est décochée');
            }
        } catch (e) {
            // Si createMediaElementSource a réussi mais que la connexion à
            // la chaîne a échoué, on relie la source directement à la sortie
            // pour ne jamais laisser la vidéo muette.
            if (sourceNode) {
                try {
                    sourceNode.connect(ctx.destination);
                    audioNormConnectedVideos.add(video);
                } catch (e2) {}
            }
            // Déjà prise par une autre extension : on n'insiste pas.
            logEvent('warn', '🔊 Normalisation du son impossible sur le lecteur (' +
                normKindLabel +
                ') : ' + ((e && e.message) || e) + ' (une autre extension traite peut-être déjà le son)');
        }
    }

    var vodLastVolumeSyncedKey = '';

    function syncVodChannelVolumeIfNeeded() {
        if (scriptIsOff()) return;
        var vodId = typeof getCurrentVodRouteId === 'function' ? getCurrentVodRouteId() : null;
        if (!vodId) {
            vodLastVolumeSyncedKey = '';
            return;
        }
        var vodOwner = getVodChannelLogin();
        if (
            vodOwner &&
            typeof loadBttvChannelEmotes === 'function' &&
            typeof bttvCurrentChannel !== 'undefined' &&
            bttvCurrentChannel !== vodOwner
        ) {
            loadBttvChannelEmotes(vodOwner);
        }
        var syncKey = vodId + ':' + (vodOwner || '');
        if (syncKey !== vodLastVolumeSyncedKey) {
            vodLastVolumeSyncedKey = syncKey;
            scheduleVolumeRestore(vodOwner || '', 1500);
        }
    }

    function audioNormSweepDetachedVideos() {
        if (!audioNormConnectedVideos.size) {
            return;
        }
        var stale = [];
        audioNormConnectedVideos.forEach(function (v) {
            if (!v) {
                stale.push(v);
                return;
            }
            if (v === dvrVideo || v === spAutoplayVideo) {
                return;
            }
            if (v.isConnected === false) {
                stale.push(v);
            }
        });
        for (var i = 0; i < stale.length; i++) {
            audioNormDetach(stale[i], false);
        }
    }

    function audioNormScan() {
        syncVodChannelVolumeIfNeeded();
        audioNormSweepDetachedVideos();

        if (!isAudioGraphNeeded()) {
            return;
        }

        if (audioNormCtx && audioNormCtx.state === 'suspended') {
            audioNormWake();
        }

        audioNormSyncVolumeGain();

        // Branche la vidéo principale active ainsi que toute nouvelle
        // balise <video> recréée par Twitch pendant/après une coupure pub.
        var mainVid = findPlaybackVideo();
        if (mainVid) {
            audioNormAttach(mainVid);
        }

        var playerVideos = document.querySelectorAll('.video-player video, .persistent-player video, [data-a-target="video-player"] video');
        for (var i = 0; i < playerVideos.length; i++) {
            var v = playerVideos[i];
            if (audioNormIsTarget(v) && (!v.paused || v === mainVid)) {
                audioNormAttach(v);
            }
        }

        if (dvrVideo && !dvrVideo.paused) {
            audioNormAttach(dvrVideo);
        }
        if (spAutoplayVideo && spAutoplayShouldHaveAudio() && !spAutoplayVideo.paused) {
            audioNormAttach(spAutoplayVideo);
        }
    }

    function audioNormWake() {
        if (!audioNormCtx || audioNormCtx.state !== 'suspended') {
            return;
        }

        try {
            var resumed = audioNormCtx.resume();
            if (resumed && resumed.catch) {
                resumed.catch(function () {});
            }
        } catch (e) {}
    }

    var AUDIO_NORM_GESTURE_EVENTS = ['pointerdown', 'mousedown', 'click', 'keydown', 'wheel', 'touchstart'];

    function audioNormStopWaiting() {
        if (!audioNormWaitingGesture) {
            return;
        }

        audioNormWaitingGesture = false;

        AUDIO_NORM_GESTURE_EVENTS.forEach(function (type) {
            document.removeEventListener(type, audioNormWake, true);
        });
    }

    // La reprise suffit parfois (Twitch a déjà le droit de jouer du
    // son), sinon on retente au premier clic, cran de molette ou touche.
    function audioNormWaitForGesture() {
        audioNormWake();

        if (audioNormWaitingGesture) {
            return;
        }

        audioNormWaitingGesture = true;

        AUDIO_NORM_GESTURE_EVENTS.forEach(function (type) {
            document.addEventListener(type, audioNormWake, true);
        });
    }

    function audioNormRefresh() {
        if (!isAudioGraphNeeded()) {
            audioNormRoute();
            return;
        }

        var ctx = audioNormContext();

        if (!ctx) {
            return;
        }

        audioNormRoute();

        if (ctx.state === 'running') {
            audioNormScan();
        } else {
            audioNormWaitForGesture();
        }
    }

    function setAudioNormalize(on) {
        pageConfig.audioNormalize = !!on;

        saveConfig(pageConfig);
        broadcastConfig();

        audioNormRefresh();

        console.log('[TwitchProxy][Audio] Normalisation du son ' + (on ? 'activée' : 'désactivée'));
    }

    // Les évènements de lecture et de volume ne remontent pas : on les capte
    // à la descente. Twitch recrée sa vidéo au fil de la navigation ou lors
    // des coupures pub (VAFT / Proxy), et la nôtre naît avec chaque retour arrière.
    function onAudioNormMediaEvent(event) {
        var video = event.target;
        if (
            isAudioGraphNeeded() &&
            video instanceof HTMLVideoElement &&
            audioNormIsTarget(video)
        ) {
            audioNormWake();
            audioNormAttach(video);
        }
    }
    document.addEventListener('play', onAudioNormMediaEvent, true);
    document.addEventListener('playing', onAudioNormMediaEvent, true);
    document.addEventListener('volumechange', function (event) {
        var video = event.target;
        if (video instanceof HTMLVideoElement && audioNormIsTarget(video)) {
            audioNormSyncVolumeGain();
        }
    }, true);

    // ------------------------------------------------------------
    // NOS COMMANDES DE GAUCHE, QUAND TWITCH RETIRE LES SIENNES
    // ------------------------------------------------------------
    var dvrFallbackGroup = null;
    var dvrFbVolDragging = false;

    function dvrCurrentVolume() {
        var video = (dvrAudioBridge && dvrAudioBridge.video) ||
            (dvrIsLive() ? dvrLiveVideo : dvrVideo) ||
            dvrLiveVideo || dvrVideo;
        return video
            ? { volume: video.volume, muted: video.muted }
            : { volume: 1, muted: false };
    }

    // Même chemin que les commandes de Twitch : dans le passé, le
    // détournement de volume de la vidéo Twitch fait suivre la nôtre.
    function dvrSetVolume(level, muted, quiet) {
        level = Math.max(0, Math.min(1, level));
        try {
            if (dvrAudioBridge) {
                dvrAudioBridge.video.volume = level;
                dvrAudioBridge.video.muted = muted;
            } else if (!dvrIsLive() && dvrVideo) {
                dvrVideo.volume = level;
                dvrVideo.muted = muted;
            } else if (dvrLiveVideo) {
                dvrLiveVideo.volume = level;
                dvrLiveVideo.muted = muted;
            }
        } catch (e) {}
        if (!quiet) dvrShowVolumeHint(level, muted || level === 0);
        dvrSyncFallbackControls();
    }

    function dvrEnsureFallbackGroup() {
        if (dvrFallbackGroup) return dvrFallbackGroup;
        var group = document.createElement('div');
        group.className = 'tp9dvr-fallback-left';
        group.innerHTML =
            '<button class="tp9dvr-btn tp9dvr-fb-play" type="button" aria-label="Lecture"></button>' +
            '<button class="tp9dvr-btn tp9dvr-fb-mute" type="button" aria-label="Couper le son"' +
            ' data-tp9-tip="Son" data-tp9-tip-sub="Coupe ou rétablit le son. La molette sur le lecteur règle le volume."></button>' +
            '<input type="range" class="tp9dvr-fb-vol" min="0" max="100" step="1" aria-label="Volume">';
        translateStatic(group);
        var play = group.querySelector('.tp9dvr-fb-play');
        var mute = group.querySelector('.tp9dvr-fb-mute');
        var range = group.querySelector('.tp9dvr-fb-vol');
        play.addEventListener('click', function () {
            dvrTogglePlayback();
            dvrSyncFallbackControls();
        });
        mute.addEventListener('click', function () {
            var current = dvrCurrentVolume();
            if (current.muted || current.volume === 0) {
                dvrSetVolume(current.volume || 0.3, false);
            } else {
                dvrSetVolume(current.volume, true);
            }
        });
        range.addEventListener('pointerdown', function () { dvrFbVolDragging = true; });
        ['pointerup', 'pointercancel', 'blur'].forEach(function (type) {
            range.addEventListener(type, function () { dvrFbVolDragging = false; });
        });
        range.addEventListener('input', function () {
            var level = Number(range.value) / 100;
            dvrSetVolume(level, level === 0, true);
        });
        attachTooltips(group);
        dvrFallbackGroup = group;
        dvrSyncFallbackControls();
        return group;
    }

    function dvrSyncFallbackControls() {
        var group = dvrFallbackGroup;
        if (!group || !group.isConnected || !dvrOverlay) return;
        var ended = dvrIsLive() && dvrStreamEnded();
        var paused = ended || (dvrIsLive()
            ? (dvrIsLivePaused() || !!(dvrLiveVideo && dvrLiveVideo.paused))
            : !!(dvrVideo && dvrVideo.paused));
        var play = group.querySelector('.tp9dvr-fb-play');
        var icon = paused ? 'play' : 'pause';
        if (play.dataset.icon !== icon) {
            play.dataset.icon = icon;
            play.innerHTML = DVR_ICONS[icon];
            play.setAttribute('aria-label', paused ? tt('Lecture', 'Play') : 'Pause');
        }
        if (play.disabled !== ended) play.disabled = ended;
        var tip = ended ? tt('Stream terminé', 'Stream ended') : (paused ? tt('Lecture (K)', 'Play (K)') : 'Pause (K)');
        if (play.getAttribute('data-tp9-tip') !== tip) {
            play.setAttribute('data-tp9-tip', tip);
            play.setAttribute(
                'data-tp9-tip-sub',
                ended ? tt('Recule avec ⟲30 ou la timeline pour revoir la fin.', 'Go back with ⟲30 or the timeline to rewatch the end.') : ''
            );
            refreshTooltipText(play);
        }
        var volume = dvrCurrentVolume();
        var level = volume.muted ? 'off' : dvrVolumeLevel(volume.volume);
        var mute = group.querySelector('.tp9dvr-fb-mute');
        if (mute.dataset.level !== level) {
            mute.dataset.level = level;
            mute.innerHTML = {
                off: DVR_ICONS.volumeOff,
                none: DVR_ICONS.volumeNone,
                low: DVR_ICONS.volumeLow,
                mid: DVR_ICONS.volumeMid,
                high: DVR_ICONS.volume
            }[level];
        }
        var range = group.querySelector('.tp9dvr-fb-vol');
        var value = String(volume.muted ? 0 : Math.round(volume.volume * 100));
        if (!dvrFbVolDragging && range.value !== value) range.value = value;
    }

    // ------------------------------------------------------------
    // Bouton ⏪ à côté du bouton du menu
    // ------------------------------------------------------------

    // ------------------------------------------------------------
    // PAUSE FAITE SUR LE LECTEUR DE TWITCH LUI-MÊME
    // ------------------------------------------------------------
    //
    // Mettre le vrai lecteur en pause puis le relancer renvoie au
    // direct : Twitch n'a aucune idée de ce qu'on vient de manquer.
    // Le VOD, lui, l'a — il continue de s'enregistrer pendant ce
    // temps-là.
    //
    // On ne détourne pas la reprise pour autant : une pause sert
    // souvent à partir, pas à revenir en arrière. On propose, un
    // clic suffit, et ne rien faire laisse le direct comme avant.
    //
    // Sans VOD il n'y a rien à proposer : la mémoire ne se remplit
    // pas non plus pendant que le lecteur est arrêté.

    var NATIVE_PAUSE_MIN_MS = 15000;
    var NATIVE_PAUSE_MAX_MS = 4 * 60 * 60 * 1000;

    var nativePauseVideo = null;
    var nativePauseWasPlaying = false;
    var nativePauseAt = 0;
    var nativePauseChannel = null;

    function watchNativeTwitchPause() {

        // La barre est ouverte : c'est elle qui pilote la pause,
        // voir dvrPauseLive. Lecteur custom coupé : rien à proposer.
        if (dvrOverlay || !isCustomPlayerOn()) {
            nativePauseAt = 0;

            return;
        }

        var channel = getTestChannel();

        var video = channel ? findPlaybackVideo() : null;

        if (!video || isAutoplayProtectedPause(video)) {
            nativePauseVideo = null;
            nativePauseAt = 0;

            return;
        }

        // Élément neuf (arrivée sur la chaîne, changement de
        // qualité, publicité) : on repart de ce qu'il fait sans
        // rien en conclure. Sinon la pause d'avant lecture, au
        // chargement de la page, passait pour une pause voulue.
        if (video !== nativePauseVideo) {
            nativePauseVideo = video;
            nativePauseWasPlaying = !video.paused;
            nativePauseAt = 0;
            nativePauseChannel = channel;

            return;
        }

        if (video.paused) {
            if (nativePauseWasPlaying && !nativePauseAt) {
                nativePauseAt = Date.now();
                nativePauseChannel = channel;
            }

            return;
        }

        nativePauseWasPlaying = true;

        if (!nativePauseAt) {
            return;
        }

        var pausedMs = Date.now() - nativePauseAt;

        var pausedChannel = nativePauseChannel;

        nativePauseAt = 0;

        if (
            pausedChannel !== channel ||
            pausedMs < NATIVE_PAUSE_MIN_MS ||
            pausedMs > NATIVE_PAUSE_MAX_MS
        ) {
            return;
        }

        if (!dvrVodInfoFor(channel)) {
            return;
        }

        showToast({
            icon: '⏪',

            title: tt("Reprendre où tu t'es arrêté ?", 'Resume where you stopped?'),

            text:
                tt('Le lecteur est reparti au direct, mais le VOD a les ', 'The player went back to live, but the VOD has the ') +
                dvrFormatReach(pausedMs / 1000) +
                tt(' que tu viens de manquer.', ' you just missed.'),

            ok: true,

            duration: 15000,

            actions: [
                {
                    label: tt('⏪ Rattraper', '⏪ Catch up'),
                    onClick: function () {
                        hideToast();

                        openDvr(pausedMs / 1000);
                    }
                }
            ]
        });
    }

    // Mount rewind as soon as the native live player is ready.
    function ensureDvrControls(channel) {
        if (scriptIsOff() || dvrOverlay || !isCustomPlayerOn() || !channel || !getWatchedChannel() || !dvrSupported()) return;
        var video = findPlaybackVideo();
        var player = video && video.closest('.video-player');
        if (!player || !player.querySelector('[data-a-target="player-controls"]')) return;
        openDvr();
    }

    // ------------------------------------------------------------
    // COMMANDES DU LECTEUR SUR LES PAGES DE VOD (/videos/...)
    // ------------------------------------------------------------
    // Intègre ⟲30, ⟳30, vitesse (0,5× à 2×) et réglages rapides audio
    // dans la barre gauche native de Twitch sans remplacer la timeline
    // native de la VOD (chapitres, miniatures de survol, repères).
    var vodNativeInfo = null;
    var vodSettingsFloat = null;
    var vodSpeedFloat = null;
    var vodMenuOpen = false;
    var vodOutsideClickWatched = false;
    var vodMediaStateWatched = false;
    var vodTicker = null;
    var vodPlaybackRate = 1;
    var vodAimedTime = null;
    var vodAimedFrom = null;
    var vodAimedAt = 0;
    var vodAimedVideo = null;
    var lastKnownVodRouteId = null;

    function vodCloseMenus() {
        if (vodSettingsFloat) vodSettingsFloat.classList.remove('tp9dvr-menu-on');
        if (vodSpeedFloat) vodSpeedFloat.classList.remove('tp9dvr-menu-on');
        vodMenuOpen = false;
        if (document.body) {
            document.body.classList.toggle('tp9dvr-menu-open', dvrMenusOpen());
        }
    }

    function watchVodMenuOutsideClick() {
        if (vodOutsideClickWatched) return;
        vodOutsideClickWatched = true;
        document.addEventListener('click', function (event) {
            if (!vodMenuOpen || !vodNativeInfo) return;
            var target = event.target;
            if (
                target &&
                target.closest &&
                (
                    target.closest('.tp9dvr-menu') ||
                    target.closest('.tp9-vod-native-info .tp9dvr-settings') ||
                    target.closest('.tp9-vod-native-info .tp9dvr-speed')
                )
            ) {
                return;
            }
            vodCloseMenus();
        }, true);
    }

    function vodSyncSpeedButton(video) {
        if (!vodNativeInfo) return;
        var v = video || findPlaybackVideo();
        var rate = (v && typeof v.playbackRate === 'number' && Number.isFinite(v.playbackRate) && v.playbackRate > 0)
            ? Math.round(v.playbackRate * 100) / 100
            : (vodPlaybackRate || 1);
        vodPlaybackRate = rate;
        var speedBtn = vodNativeInfo.querySelector('.tp9dvr-speed');
        if (speedBtn) {
            var label = dvrRateLabel(rate);
            if (speedBtn.textContent !== label) {
                speedBtn.textContent = label;
            }
        }
    }

    function vodSetPlaybackRate(rate) {
        if (!Number.isFinite(rate) || rate <= 0) return;
        vodPlaybackRate = rate;
        var video = findPlaybackVideo();
        var player = video && video.closest('.video-player, [data-a-target="video-player"]');
        var core = player ? twitchPlayerCore(player) : null;
        if (core && typeof core.setPlaybackRate === 'function') {
            try {
                core.setPlaybackRate(rate);
            } catch (e) {}
        }
        if (video) {
            try {
                video.defaultPlaybackRate = rate;
                video.playbackRate = rate;
            } catch (e2) {}
        }
        vodSyncSpeedButton(video);
        dvrShowHint(
            '<span>' + tt('Vitesse ', 'Speed ') +
            (rate === 1 ? tt('normale', 'normal') : dvrRateLabel(rate)) +
            '</span>'
        );
    }

    function vodToggleSpeedMenu() {
        if (!vodSpeedFloat || !vodNativeInfo) return;
        var wasOpen = vodSpeedFloat.classList.contains('tp9dvr-menu-on');
        vodCloseMenus();
        if (wasOpen) return;
        var video = findPlaybackVideo();
        vodSyncSpeedButton(video);
        vodSpeedFloat.innerHTML =
            '<div class="tp9dvr-set-head">' + tt('Vitesse', 'Speed') + '</div>' +
            DVR_RATES.map(function (rate) {
                return '<button type="button" data-rate="' + rate + '"' +
                    (Math.abs(rate - vodPlaybackRate) < 0.01 ? ' class="tp9dvr-menu-active"' : '') +
                    '>' + (rate === 1 ? tt('Normale', 'Normal') : dvrRateLabel(rate)) + '</button>';
            }).join('');
        Array.prototype.forEach.call(
            vodSpeedFloat.querySelectorAll('button[data-rate]'),
            function (btn) {
                btn.addEventListener('click', function () {
                    vodSetPlaybackRate(parseFloat(btn.getAttribute('data-rate')));
                    vodCloseMenus();
                });
            }
        );
        vodSpeedFloat.classList.add('tp9dvr-menu-on');
        vodMenuOpen = true;
        if (document.body) document.body.classList.add('tp9dvr-menu-open');
        dvrPlaceMenu(vodSpeedFloat, vodNativeInfo.querySelector('.tp9dvr-speed'));
    }

    function vodRenderSettingsMenu() {
        if (!vodSettingsFloat) return;
        var vodOwner = getVodChannelLogin();
        var headSuffix = vodOwner ? (' · ' + escapeHTML(vodOwner)) : '';
        vodSettingsFloat.innerHTML =
            '<div class="tp9dvr-set-head">' + tt('Audio & Volume', 'Audio & Volume') + headSuffix + '</div>' +
            '<div class="tp9dvr-set-block"' +
                ' data-tp9-tip="' + tt('Pas du volume à la molette', 'Mouse wheel volume step') + '"' +
                ' data-tp9-tip-sub="' + tt('De combien le son monte ou descend à chaque cran de molette sur le lecteur.', 'How much volume changes per mouse wheel notch on the player.') + '">' +
                '<div class="tp9dvr-set-line">' +
                    '<span class="tp9dvr-set-label">' + tt('Molette', 'Wheel') + '</span>' +
                    '<span class="tp9dvr-set-value">' + dvrWheelStep() + tt(' % par cran', '% per notch') + '</span>' +
                '</div>' +
                '<div class="tp9dvr-set-steps">' +
                    WHEEL_VOLUME_STEPS.map(function (step) {
                        return '<button type="button" class="tp9dvr-set-step' +
                            (step === dvrWheelStep() ? ' tp9dvr-set-step-on' : '') +
                            '" data-step="' + step + '">' + step + ' %</button>';
                    }).join('') +
                '</div>' +
            '</div>' +
            '<label class="tp9dvr-set-row"' +
                ' data-tp9-tip="' + tt('Normaliser le son', 'Normalize audio') + '"' +
                ' data-tp9-tip-sub="' + tt(
                    'Compresseur multibande : rapproche les sons forts et faibles sur la VOD.',
                    'Multiband compressor: balances loud and quiet sounds on the VOD.'
                ) + '">' +
                '<span class="tp9dvr-set-label">' + tt('Normaliser le son', 'Normalize audio') + '</span>' +
                '<span class="tp9dvr-set-switch">' +
                    '<input type="checkbox" class="tp9dvr-set-norm"' +
                    (pageConfig.audioNormalize ? ' checked' : '') + '>' +
                    '<span class="tp9dvr-set-track"></span>' +
                '</span>' +
            '</label>' +
            '<label class="tp9dvr-set-row"' +
                ' data-tp9-tip="' + tt('Boost Audio (jusqu\'à 200 %)', 'Audio Boost (up to 200%)') + '"' +
                ' data-tp9-tip-sub="' + tt(
                    'Permet de monter le volume au-dessus de 100 % avec la molette sur le lecteur.',
                    'Allows raising volume above 100% using the mouse wheel on the player.'
                ) + '">' +
                '<span class="tp9dvr-set-label">' + tt('Boost Audio (200 %)', 'Audio Boost (200%)') + '</span>' +
                '<span class="tp9dvr-set-switch">' +
                    '<input type="checkbox" class="tp9dvr-set-boost"' +
                    (pageConfig.audioBoost ? ' checked' : '') + '>' +
                    '<span class="tp9dvr-set-track"></span>' +
                '</span>' +
            '</label>';

        translateStatic(vodSettingsFloat);

        Array.prototype.forEach.call(
            vodSettingsFloat.querySelectorAll('.tp9dvr-set-step'),
            function (btn) {
                btn.addEventListener('click', function () {
                    pageConfig.wheelVolumeStep = parseInt(btn.getAttribute('data-step'), 10);
                    saveConfig(pageConfig);
                    broadcastConfig();
                    vodRenderSettingsMenu();
                    if (vodNativeInfo) {
                        dvrPlaceMenu(vodSettingsFloat, vodNativeInfo.querySelector('.tp9dvr-settings'));
                    }
                    if (dashboard) renderDashboardSettings();
                });
            }
        );

        var normBox = vodSettingsFloat.querySelector('.tp9dvr-set-norm');
        if (normBox) {
            normBox.addEventListener('change', function (e) {
                audioNormWake();
                setAudioNormalize(e.target.checked);
                if (dashboard) renderDashboardSettings();
            });
        }

        var boostBox = vodSettingsFloat.querySelector('.tp9dvr-set-boost');
        if (boostBox) {
            boostBox.addEventListener('change', function (e) {
                audioNormWake();
                pageConfig.audioBoost = !!e.target.checked;
                if (!pageConfig.audioBoost && currentAudioBoostLevel > 1) {
                    currentAudioBoostLevel = 1;
                    var curCh = getEffectiveVolumeChannel();
                    var curSaved = getSavedChannelVolume(curCh);
                    if (curSaved !== null) applyVolumeLevelToPlayer(Math.min(1, curSaved), false);
                }
                saveConfig(pageConfig);
                broadcastConfig();
                audioNormRefresh();
                if (dashboard) renderDashboardSettings();
            });
        }
    }

    function vodToggleSettingsMenu() {
        if (!vodSettingsFloat || !vodNativeInfo) return;
        var wasOpen = vodSettingsFloat.classList.contains('tp9dvr-menu-on');
        vodCloseMenus();
        if (wasOpen) return;
        vodRenderSettingsMenu();
        vodSettingsFloat.classList.add('tp9dvr-menu-on');
        vodMenuOpen = true;
        if (document.body) document.body.classList.add('tp9dvr-menu-open');
        dvrPlaceMenu(vodSettingsFloat, vodNativeInfo.querySelector('.tp9dvr-settings'));
    }

    function vodSeekRelative(deltaSeconds) {
        var video = findPlaybackVideo();
        if (!video) return;
        if (typeof audioNormWake === 'function') {
            audioNormWake();
        }
        var player = video.closest('.video-player, [data-a-target="video-player"]');
        var core = player ? twitchPlayerCore(player) : null;
        var now = Date.now();
        var corePos = (core && typeof core.getPosition === 'function') ? Number(core.getPosition()) : NaN;
        var curPos = (Number.isFinite(corePos) && corePos >= 0) ? corePos : (Number(video.currentTime) || 0);
        var baseTime;
        if (
            vodAimedVideo === video &&
            vodAimedTime !== null &&
            (now - vodAimedAt) < DVR_SKIP_ACCUM_MS &&
            (
                video.seeking ||
                (vodAimedFrom !== null && Math.abs(curPos - vodAimedFrom) < 2.5) ||
                Math.abs(curPos - vodAimedTime) < 2.5
            )
        ) {
            baseTime = vodAimedTime;
        } else {
            baseTime = curPos;
            vodAimedFrom = curPos;
        }
        var dur = (core && typeof core.getDuration === 'function') ? Number(core.getDuration()) : NaN;
        if (!Number.isFinite(dur) || dur <= 0) {
            dur = Number(video.duration);
        }
        var target = baseTime + deltaSeconds;
        if (Number.isFinite(dur) && dur > 0) {
            target = Math.min(Math.max(0, dur - 0.25), target);
        }
        target = Math.max(0, target);
        vodAimedVideo = video;
        if (vodAimedFrom === null) vodAimedFrom = curPos;
        vodAimedTime = target;
        vodAimedAt = now;
        dvrShowSkipHint(deltaSeconds < 0);
        var soughtViaCore = false;
        if (core && typeof core.seekTo === 'function') {
            try {
                core.seekTo(target);
                soughtViaCore = true;
            } catch (e) {}
        }
        if (!soughtViaCore) {
            try {
                video.currentTime = target;
            } catch (e2) {}
        }
    }

    function vodStopTicker() {
        if (vodTicker) {
            clearInterval(vodTicker);
            vodTicker = null;
        }
    }

    function vodRefreshNativeControls(videoOverride, controlsOverride) {
        if (!vodNativeInfo || dvrOverlay) return;
        var video = videoOverride || findPlaybackVideo();
        var player = video && video.closest('.video-player, [data-a-target="video-player"]');
        var controls = controlsOverride || (player && player.querySelector('[data-a-target="player-controls"]'));
        if (!controls) return;
        dvrInjectIconCSS();
        if (document.body && !document.body.classList.contains('tp9-own-icons')) {
            document.body.classList.add('tp9-own-icons');
        }
        if (document.body && video) {
            var pausedFlag = (video.paused || video.ended) ? '1' : '0';
            if (document.body.dataset.tp9Paused !== pausedFlag) {
                document.body.dataset.tp9Paused = pausedFlag;
            }
        }
        dvrSyncVolumeIcon();
        dvrSyncVolumeSlider(controls);
        vodSyncSpeedButton(video);
    }

    function watchVodMediaStateEvents() {
        if (vodMediaStateWatched) return;
        vodMediaStateWatched = true;
        ['play', 'playing', 'pause', 'ended'].forEach(function (evType) {
            document.addEventListener(evType, function (event) {
                if (!vodNativeInfo || dvrOverlay || !document.body) return;
                var v = findPlaybackVideo();
                if (v && (!event || !event.target || event.target === v)) {
                    var pausedFlag = (v.paused || v.ended) ? '1' : '0';
                    if (document.body.dataset.tp9Paused !== pausedFlag) {
                        document.body.dataset.tp9Paused = pausedFlag;
                    }
                }
            }, true);
        });
    }

    function closeVodPlayerControls() {
        vodStopTicker();
        vodCloseMenus();
        if (vodNativeInfo) {
            vodNativeInfo.remove();
            vodNativeInfo = null;
        }
        if (vodSettingsFloat) {
            vodSettingsFloat.remove();
            vodSettingsFloat = null;
        }
        if (vodSpeedFloat) {
            vodSpeedFloat.remove();
            vodSpeedFloat = null;
        }
        if (!dvrOverlay && typeof dvrRestoreNativeControls === 'function') {
            dvrRestoreNativeControls();
        }
    }

    function ensureVodPlayerControls() {
        var vodId = typeof getCurrentVodRouteId === 'function' ? getCurrentVodRouteId() : null;
        if (scriptIsOff() || !isCustomPlayerOn() || !vodId || dvrOverlay) {
            if (vodNativeInfo || vodSettingsFloat || vodSpeedFloat || vodTicker) {
                closeVodPlayerControls();
            }
            return;
        }
        var video = findPlaybackVideo();
        var player = video && video.closest('.video-player, [data-a-target="video-player"]');
        var controls = player && player.querySelector('[data-a-target="player-controls"]');
        var leftControls = controls && controls.querySelector('.player-controls__left-control-group');
        if (!leftControls) return;

        injectDvrCSS();
        dvrInjectIconCSS();

        if (!vodNativeInfo) {
            if (!lastKnownVodRouteId) {
                lastKnownVodRouteId = vodId;
            }
            vodNativeInfo = document.createElement('div');
            vodNativeInfo.className = 'tp9dvr-native-info tp9-vod-native-info';
            vodNativeInfo.innerHTML =
                '<button class="tp9dvr-btn tp9dvr-back" type="button" aria-label="' + tt('Reculer de 30 s', 'Rewind 30s') + '"' +
                ' data-tp9-tip="' + tt('Reculer de 30 s', 'Rewind 30s') + '"' +
                ' data-tp9-tip-sub="' + tt('Recule de 30 secondes dans la VOD.', 'Jumps 30 seconds back in the VOD.') + '">' +
                DVR_ICONS.back + '</button>' +
                '<button class="tp9dvr-btn tp9dvr-fwd" type="button" aria-label="' + tt('Avancer de 30 s', 'Forward 30s') + '"' +
                ' data-tp9-tip="' + tt('Avancer de 30 s', 'Forward 30s') + '"' +
                ' data-tp9-tip-sub="' + tt('Avance de 30 secondes dans la VOD.', 'Jumps 30 seconds forward in the VOD.') + '">' +
                DVR_ICONS.forward + '</button>' +
                '<button class="tp9dvr-btn tp9dvr-speed" type="button" aria-label="' + tt('Vitesse de lecture', 'Playback speed') + '"' +
                ' data-tp9-tip="' + tt('Vitesse de lecture', 'Playback speed') + '"' +
                ' data-tp9-tip-sub="' + tt('De x0,5 à x2 sur la VOD.', 'From 0.5x to 2x on the VOD.') + '">' +
                dvrRateLabel(vodPlaybackRate || 1) + '</button>' +
                '<button class="tp9dvr-btn tp9dvr-settings" type="button" aria-label="' + tt('Réglages du lecteur', 'Player settings') + '"' +
                ' data-tp9-tip="' + tt('Réglages du lecteur', 'Player settings') + '"' +
                ' data-tp9-tip-sub="' + tt('Normalisation du son, Boost audio et pas du volume à la molette.', 'Audio normalization, Audio Boost, and mouse wheel volume step.') + '">' +
                DVR_ICON_PLAYER_SETTINGS + '</button>';
            translateStatic(vodNativeInfo);
            attachTooltips(vodNativeInfo);
            vodNativeInfo.querySelector('.tp9dvr-back').addEventListener('click', function () {
                vodSeekRelative(-DVR_SKIP_SECONDS);
            });
            vodNativeInfo.querySelector('.tp9dvr-fwd').addEventListener('click', function () {
                vodSeekRelative(DVR_SKIP_SECONDS);
            });
            vodNativeInfo.querySelector('.tp9dvr-speed').addEventListener('click', vodToggleSpeedMenu);
            vodNativeInfo.querySelector('.tp9dvr-settings').addEventListener('click', vodToggleSettingsMenu);
            vodSettingsFloat = dvrMakeFloatingMenu('tp9dvr-settings-menu');
            vodSpeedFloat = dvrMakeFloatingMenu('tp9dvr-speed-menu');
            attachTooltips(vodSettingsFloat);
            watchVodMenuOutsideClick();
            watchVodMediaStateEvents();
        }

        if (vodNativeInfo.parentNode !== leftControls) {
            leftControls.appendChild(vodNativeInfo);
        }

        if (video && !video.__tp9VodRateBound) {
            video.__tp9VodRateBound = true;
            video.addEventListener('ratechange', function () {
                vodSyncSpeedButton(video);
            });
        }

        vodRefreshNativeControls(video, controls);
        if (typeof renderNativeVodAudioMarkers === 'function') {
            renderNativeVodAudioMarkers();
        }

        if (!vodTicker) {
            vodTicker = setInterval(function () {
                if (!getCurrentVodRouteId() || scriptIsOff() || !isCustomPlayerOn() || dvrOverlay) {
                    closeVodPlayerControls();
                    return;
                }
                ensureVodPlayerControls();
            }, 250);
        }
    }

    function handleVodRouteNavigation() {
        var vodId = typeof getCurrentVodRouteId === 'function' ? getCurrentVodRouteId() : null;
        if (!vodId && (vodNativeInfo || vodSettingsFloat || vodSpeedFloat)) {
            closeVodPlayerControls();
        }
        if (vodId === lastKnownVodRouteId) {
            return;
        }
        lastKnownVodRouteId = vodId;
        vodAimedTime = null;
        vodAimedFrom = null;
        vodAimedAt = 0;
        vodAimedVideo = null;
        vodPlaybackRate = 1;
        vodLastVolumeSyncedKey = '';
        if (typeof vodAudioClearState === 'function') {
            vodAudioClearState('native');
        }
        if (!vodId) {
            closeVodPlayerControls();
            return;
        }
        if (typeof liveVodMarkExplicitOpened === 'function') {
            liveVodMarkExplicitOpened(vodId);
        }
        syncVodChannelVolumeIfNeeded();
        if (typeof audioNormRefresh === 'function') {
            audioNormRefresh();
        }
        [120, 400, 900, 1800].forEach(function (delayMs) {
            setTimeout(function () {
                if (typeof getCurrentVodRouteId === 'function' && getCurrentVodRouteId() === vodId) {
                    syncVodChannelVolumeIfNeeded();
                    ensureVodPlayerControls();
                    if (typeof audioNormScan === 'function') {
                        audioNormScan();
                    }
                }
            }, delayMs);
        });
    }

    var dvrBasePositionPlayerUI = positionPlayerUI;

    positionPlayerUI = function () {
        dvrBasePositionPlayerUI();

        syncDvrMemorySuppression();

        if (typeof handleVodRouteNavigation === 'function') {
            handleVodRouteNavigation();
        }
        if (typeof syncVodChannelVolumeIfNeeded === 'function') {
            syncVodChannelVolumeIfNeeded();
        }

        ensureDvrControls(getTestChannel());
        ensureVodPlayerControls();
        if (typeof renderNativeVodAudioMarkers === 'function') {
            renderNativeVodAudioMarkers();
        }
    };

    // La molette règle le son sur tout le lecteur, barre ouverte ou
    // non : l'écouteur est donc posé une fois pour toutes.

    document.addEventListener(
        'fullscreenchange',
        function () {
            positionDvrOverlay();
            if (vodMenuOpen) {
                vodCloseMenus();
            }
        }
    );

    // Onglet fermé ou mis en cache arrière : le Worker peut
    // survivre à la page, ses Blob avec. On lui dit de tout rendre.
    window.addEventListener(
        'pagehide',
        function () {
            dvrSendClear();
        }
    );

    // ------------------------------------------------------------
    // Estimation mémoire du curseur de profondeur
    // ------------------------------------------------------------
    //
    // Calculée sur le débit RÉELLEMENT mesuré par le Worker quand il
    // y en a un : une table fixe se tromperait d'un facteur trois
    // entre du 480p et du 1080p60.

    function dvrEstimateBytes(seconds) {
        var bps =
            getLiveThroughputBps() ||
            DVR_FALLBACK_BYTES_PER_SECOND;

        return seconds * bps;
    }

    function injectDvrCSS() {
        if (document.getElementById('tp9-dvr-style')) {
            return;
        }

        var style = document.createElement('style');

        style.id = 'tp9-dvr-style';

        style.textContent = DVR_CSS;

        document.head.appendChild(style);
    }

    // ============================================================
    // BOUTON PLAYER
    // ============================================================

    function createPlayerButton() {
        if (dashboardButton) {
            return;
        }

        dashboardButton =
            document.createElement('button');

        dashboardButton.id = 'tp9-player-button';

        dashboardButton.innerHTML =
            '<svg width="16" height="16" viewBox="0 0 24 24" fill="white" xmlns="http://www.w3.org/2000/svg"><path d="M12 2L3 6v6c0 5.25 3.75 10.15 9 11.25C17.25 22.15 21 17.25 21 12V6L12 2z"/></svg>' +
            '<span class="tp9-update-badge" style="display:none;"></span>' +
            (scriptIsOff() ? '<span class="tp9-off-badge">OFF</span>' : '');
        dashboardButton.dataset.tp9Tip = scriptIsOff()
            ? tt('Twitch Guard · désactivé', 'Twitch Guard · disabled')
            : 'Twitch Guard';
        dashboardButton.dataset.tp9TipSub = tt('Alt + P pour ouvrir ou fermer', 'Alt + P to open or close');
        if (scriptIsOff()) {
            dashboardButton.classList.add('tp9-player-off');
        }

dashboardButton.style.visibility = 'hidden';

        dashboardButton.addEventListener(
            'click',
            function () {
                if (dashboardVisible) {
                    hideDashboard();
                } else {
                    showDashboard();
                }
            }
        );

        document.body.appendChild(dashboardButton);

        attachTooltips(dashboardButton);

        attachSpotlight(dashboardButton);

        createDashboard();

        positionPlayerUI();
    }

    function findPlayer() {
        var video =
            document.querySelector('video');

        if (!video) {
            return null;
        }

        var element = video;

        while (element && element !== document.body) {
            var rect = element.getBoundingClientRect();

            if (rect.width > 400 && rect.height > 200) {
                return element;
            }

            element = element.parentElement;
        }

        return video.parentElement;
    }

    // ============================================================
    // RECHERCHE DU BOUTON FOLLOW / COEUR
    // ============================================================

    // Colonne du tchat : on n'y cherche jamais le bouton Suivre.
    // En mode cinéma, un bouton du tchat passait pour lui et le
    // bouton du menu proxy se retrouvait posé au milieu des messages.
    var CHAT_COLUMN_SELECTOR =
        '.channel-root__right-column, .chat-shell, .chat-room, .stream-chat,' +
        '[data-test-selector="chat-room-component-layout"],' +
        '[data-a-target="right-column-chat-bar"]';

    function isInChatColumn(element) {
        try {
            if (element.closest(CHAT_COLUMN_SELECTOR)) {
                return true;
            }

            // Les noms de classe du tchat changent selon le mode
            // d'affichage : on se fie aussi à la géométrie. Tout ce
            // qui commence à droite du lecteur est dans la colonne
            // du tchat.
            var player = document.querySelector('.video-player');

            if (player) {
                var frame = player.getBoundingClientRect();
                var box = element.getBoundingClientRect();

                if (frame.width > 400 && box.width > 0 && box.left >= frame.right - 1) {
                    return true;
                }
            }

            return false;
        } catch (e) {
            return false;
        }
    }

    // Mode cinéma : l'étiquette du bouton de Twitch passe à
    // « Quitter le mode cinéma » / « Quitter le mode studio », et le lecteur
    // occupe toute la hauteur de la fenêtre (la barre du haut du site disparaît).
    function isTheatreMode() {
        if (document.fullscreenElement) {
            return false;
        }

        try {
            // En mode Normal, la barre de navigation du haut de Twitch (~50 px) est toujours visible.
            // En mode Théâtre / Studio, Twitch masque cette barre du haut pour que le lecteur prenne 100 % de la hauteur.
            var topNav = document.querySelector('[data-a-target="top-nav-container"], nav.top-nav, .top-nav');
            if (topNav) {
                var navCs = window.getComputedStyle(topNav);
                var navRect = topNav.getBoundingClientRect();
                if (
                    navCs.display !== 'none' &&
                    navCs.visibility !== 'hidden' &&
                    parseFloat(navCs.opacity) > 0.1 &&
                    navRect.height >= 30 &&
                    navRect.bottom >= 30
                ) {
                    return false;
                }
            }

            if (document.querySelector('.video-player--theatre, .persistent-player--theatre, .right-column--theatre, [data-a-player-state*="theatre" i]')) {
                return true;
            }

            var toggle = document.querySelector(
                '.persistent-player [data-a-target="player-theatre-mode-button"], ' +
                '.video-player [data-a-target="player-theatre-mode-button"], ' +
                '[data-a-target="player-theatre-mode-button"]'
            );

            if (toggle) {
                var btnEl = toggle.tagName === 'BUTTON' ? toggle : (toggle.querySelector('button') || toggle.closest('button') || toggle);
                var label = ((btnEl.getAttribute('aria-label') || '') + ' ' + (toggle.getAttribute('aria-label') || '')).toLowerCase();
                if (/quitter|exit|désactiver/.test(label)) {
                    return true;
                }
            }

            var player = document.querySelector('.persistent-player .video-player, .video-player');

            if (player) {
                var frame = player.getBoundingClientRect();

                if (frame.width > 400 && frame.top <= 5 && frame.bottom >= window.innerHeight - 5) {
                    return true;
                }
            }
        } catch (e) {}

        return false;
    }

    function findFollowButton() {
        if (
            !(typeof getTestChannel === 'function' && getTestChannel()) &&
            !(typeof getCurrentVodRouteId === 'function' && getCurrentVodRouteId())
        ) {
            return null;
        }

        var selectors = [
            '[data-a-target="follow-button"]',

            '[data-a-target="channel-follow-button"]',

            'button[data-a-target*="follow"]',

            'button[aria-label*="Follow"]',

            'button[aria-label*="follow"]',

            'button[aria-label*="Suivre"]',

            'button[aria-label*="suivre"]'
        ];

        for (var i = 0; i < selectors.length; i++) {
            var candidates =
                document.querySelectorAll(selectors[i]);

            for (var c = 0; c < candidates.length; c++) {
                if (candidates[c].offsetParent !== null && !isInChatColumn(candidates[c])) {
                    return candidates[c];
                }
            }
        }

        var followScope =
            document.querySelector('.channel-info-content, .channel-root__info, main') ||
            document;

        var buttons =
            followScope.querySelectorAll('button');

        for (var j = 0; j < buttons.length; j++) {
            var button = buttons[j];

            var aria =
                (button.getAttribute('aria-label') || '')
                    .toLowerCase();

            var text =
                (button.textContent || '')
                    .trim()
                    .toLowerCase();

            if (
                text !== 'follow' &&
                text !== 'suivre' &&
                aria.indexOf('follow') < 0 &&
                aria.indexOf('suivre') < 0
            ) {
                continue;
            }

            if (button.offsetParent === null || isInChatColumn(button)) {
                continue;
            }

            return button;
        }

        return null;
    }

    // Le mini-player Twitch (lecteur flottant qui persiste quand
    // on navigue ailleurs sur le site, ou qu'on scroll sur la page
    // de la chaîne) est toujours affiché en "position: fixed" et
    // dans un format nettement plus petit que le lecteur principal.
    function getFloatingPlayerContainer(video) {
        try {
            var element = video;

            while (element && element !== document.body) {
                var computed =
                    window.getComputedStyle(element);

                if (computed && computed.position === 'fixed') {
                    return element;
                }

                element = element.parentElement;
            }
        } catch (e) {}

        return null;
    }

    function isMiniPlayerVideo(video) {
        try {
            var rect = video.getBoundingClientRect();

            if (rect.width < 500) {
                return !!getFloatingPlayerContainer(video);
            }
        } catch (e) {}

        return false;
    }

    // Le bouton entre dans la rangée de Twitch, juste avant le bouton
    // Suivre : posé en fixe au-dessus de la page, il passait devant
    // les fenêtres de Twitch (chats privés). React ne connaît pas ce
    // nœud : s'il reconstruit la rangée, le bouton disparaît avec
    // elle, et le prochain passage le remet dans la nouvelle.
    function dockPlayerButton(followButton) {
        var row = followButton.closest('[data-target="channel-header-right"]');

        if (!row) {
            undockPlayerButton();
            return false;
        }

        if (dashboardButton.parentElement !== row) {
            row.insertBefore(dashboardButton, row.firstElementChild);
        }

        dashboardButton.classList.add('tp9-player-docked');
        dashboardButton.style.position = '';
        dashboardButton.style.left = '';
        dashboardButton.style.top = '';
        dashboardButton.style.bottom = '';

        return true;
    }

    function undockPlayerButton() {
        dashboardButton.classList.remove('tp9-player-docked');

        if (dashboardButton.parentElement !== document.body) {
            document.body.appendChild(dashboardButton);
        }
    }

    // Comme les menus de Twitch : au-dessus du bouton, bord droit calé
    // sur le sien. Sans la place au-dessus, le menu passe dessous, et
    // dans tous les cas il reste dans la fenêtre.
    function placeDashboardOnButton() {
        var gap = 8;
        var box = dashboardButton.getBoundingClientRect();
        var width = dashboard.offsetWidth || 460;
        var height = dashboard.offsetHeight || 540;
        var top = box.top - height - gap;

        if (top < gap && box.bottom + gap + height <= window.innerHeight - gap) {
            top = box.bottom + gap;
        }

        dashboard.style.position = 'fixed';

        dashboard.style.left = Math.max(
            gap,
            Math.min(box.right - width, window.innerWidth - width - gap)
        ) + 'px';

        dashboard.style.top = Math.max(
            gap,
            Math.min(top, window.innerHeight - height - gap)
        ) + 'px';
    }

    function positionPlayerUI() {
        if (spAutoplayOverlay && typeof spPositionAutoplayOverlay === 'function') {
            spPositionAutoplayOverlay();
        }
        ensureChatEmoteButton();
        ensurePlayerToolButtons();
        if (typeof syncChatOnLeftLayout === 'function') {
            syncChatOnLeftLayout();
        }

        if (!dashboardButton) {
            return;
        }

        placePlayerUI();

        // Caché dans la rangée, il y laisserait un trou.
        if (
            dashboardButton.style.visibility === 'hidden' &&
            dashboardButton.classList.contains('tp9-player-docked')
        ) {
            undockPlayerButton();
        }
    }

    function placePlayerUI() {

        // On ne veut le bouton QUE sur la page de la chaîne ou de la VOD en
        // cours de visionnage, jamais accroché à un follow button
        // qui traînerait ailleurs sur le site (accueil, grille de
        // chaînes recommandées, etc.).
        if (!getTestChannel() && !(typeof getCurrentVodRouteId === 'function' && getCurrentVodRouteId())) {
            dashboardButton.style.visibility = 'hidden';

            return;
        }

        // Mode cinéma, reconnu directement : le bouton va à gauche
        // de la roue dentée du tchat, ou se cache si elle n'est pas
        // à l'écran (tchat replié).
        if (isTheatreMode()) {
            if (!placePlayerUIInTheatre()) {
                dashboardButton.style.visibility = 'hidden';

                if (dashboardVisible) {
                    hideDashboard();
                }
            }

            return;
        }

    var followButton = findFollowButton();

    if (followButton) {
        var video =
            document.querySelector('video');

        if (video && isMiniPlayerVideo(video)) {
            dashboardButton.style.visibility = 'hidden';

            return;
        }

        if (video && followButtonOverVideo(followButton, video)) {

            // Mode cinéma : la ligne du bouton Suivre passe sur
            // l'image. Le bouton se range alors à gauche de la roue
            // dentée du tchat ; sans elle (tchat replié, plein
            // écran), il se cache.
            if (!placePlayerUIInTheatre()) {
                dashboardButton.style.visibility = 'hidden';

                if (dashboardVisible) {
                    hideDashboard();
                }
            }

            return;
        }

        dashboardButton.style.visibility = 'visible';

        var docked = dockPlayerButton(followButton);

        var followRect = followButton.getBoundingClientRect();

        if (!docked) {
            dashboardButton.style.position = 'fixed';

            dashboardButton.style.left =
                (
                    followRect.left -
                    44
                ) + 'px';

            dashboardButton.style.top =
                (
                    followRect.top +
                    (
                        followRect.height -
                        32
                    ) / 2
                ) + 'px';
        }

            if (dashboardVisible) {
                placeDashboardOnButton();
            }

            return;
        }

            dashboardButton.style.visibility = 'hidden';

    var player = findPlayer();

    if (!player) {
        dashboardButton.style.position = 'fixed';

        dashboardButton.style.left = '20px';

        dashboardButton.style.bottom = '20px';

        return;
    }

        var rect = player.getBoundingClientRect();

        dashboardButton.style.position = 'fixed';

        dashboardButton.style.left = rect.left + 'px';

        dashboardButton.style.top =
            (
                rect.bottom +
                8
            ) + 'px';

        if (dashboardVisible) {
            dashboard.style.position = 'fixed';

            dashboard.style.left = rect.left + 'px';

            dashboard.style.top =
                (
                    rect.bottom +
                    55
                ) + 'px';
        }
    }

    // Place le bouton (et le menu s'il est ouvert) à gauche du
    // bouton des réglages du tchat. Renvoie false si ce bouton n'est
    // pas à l'écran. Recalculé à chaque passage de positionPlayerUI,
    // donc il suit les redimensionnements de la fenêtre.
    function placePlayerUIInTheatre() {
        var anchor = null;

        try {
            var found = document.querySelectorAll(
                '[data-a-target="chat-settings"],' +
                'button[aria-label="Paramètres du chat"],' +
                'button[aria-label="Chat settings"],' +
                'button[aria-label="Chat Settings"]'
            );

            for (var i = 0; i < found.length; i++) {
                var box = found[i].getBoundingClientRect();

                if (
                    found[i].offsetParent !== null &&
                    box.width > 0 &&
                    box.height > 0 &&
                    box.right <= window.innerWidth + 1 &&
                    box.bottom <= window.innerHeight + 1
                ) {
                    anchor = box;

                    break;
                }
            }
        } catch (e) {}

        if (!anchor) {
            return false;
        }

        undockPlayerButton();

        dashboardButton.style.visibility = 'visible';

        dashboardButton.style.position = 'fixed';

        dashboardButton.style.bottom = '';

        var buttonWidth = dashboardButton.offsetWidth || 32;

        var buttonLeft = anchor.left - buttonWidth - 6;

        var buttonTop = anchor.top + (anchor.height - 32) / 2;

        dashboardButton.style.left = buttonLeft + 'px';

        dashboardButton.style.top = buttonTop + 'px';

        if (dashboardVisible) {

            // Tout en bas à droite de l'écran : le menu s'ouvre vers
            // le haut, bord droit calé sur le bouton, sans jamais
            // sortir de l'écran.
            var menuWidth = dashboard.offsetWidth || 460;
            var menuHeight = dashboard.offsetHeight || 540;

            var menuLeft = Math.max(
                8,
                Math.min(buttonLeft + buttonWidth - menuWidth, window.innerWidth - menuWidth - 8)
            );

            var menuTop = Math.max(8, buttonTop - menuHeight - 8);

            dashboard.style.position = 'fixed';

            dashboard.style.left = menuLeft + 'px';

            dashboard.style.top = menuTop + 'px';
        }

        return true;
    }

    // Le menu a trois écrans : le principal (mode, pubs, proxys), les
    // réglages et les nouveautés d'une mise à jour. Les deux derniers
    // reprennent l'en-tête, avec une flèche de retour.
    function setDashboardScreen(name) {
        if (!dashboard) return;
        if (name === 'settings') {
            name = 'main';
            switchDashboardTab('sys');
        }
        ['main', 'changelog'].forEach(function (screen) {
            var el = dashboard.querySelector('.tp9-screen-' + screen);
            if (el) el.style.display = screen === name ? '' : 'none';
        });
        dashboard.classList.toggle('tp9-on-sub', name !== 'main');
        var title = dashboard.querySelector('.tp9-screen-title');
        if (title) {
            title.textContent = tt('Nouveautés', 'What\'s new');
        }
        var scroller = dashboard.querySelector('.tp9-screen-' + name);
        if (scroller) scroller.scrollTop = 0;
        hideTooltip();
        positionPlayerUI();
    }

    function showDashboard() {
        dashboardVisible = true;

        dashboard.style.display = 'block';

        renderDashboard();

        positionPlayerUI();
    }

    function hideDashboard() {
        dashboardVisible = false;

        var pendingAsk = dashboard && dashboard.querySelector('.tp9-stats-ask');
        if (pendingAsk && pendingAsk.style.display === 'block') {
            pendingAsk.style.display = 'none';
            renderDashboardSettings();
        }
        setDashboardScreen('main');

        dashboard.style.display = 'none';
    }

    // ============================================================
    // ALERTE "LECTURE DIRECTE" (= pubs de retour)
    // ============================================================
    //
    // Quand tous les proxys échouent, le Worker bascule sur Twitch en
    // direct : c'est le seul moment où les pubs reviennent, donc
    // l'info la plus importante du script — elle ne doit pas rester
    // enterrée dans les logs d'un dashboard fermé.

    var toastElement = null;
    var toastTimer = null;
    var toastShowingDirect = false;

    // Un même stream peut rebasculer en direct plusieurs fois de
    // suite : on ne réalerte pas plus d'une fois par quart d'heure
    // pour la même chaîne.
    var DIRECT_TOAST_COOLDOWN_MS = 15 * 60 * 1000;
    var lastDirectToastAt = {};

    function ensureToast() {
        if (toastElement) {
            return toastElement;
        }

        // Idempotent : l'onglet dashboard n'appelle jamais
        // createDashboard(), donc le CSS du toast n'y serait pas
        // injecté et le toast s'afficherait sans aucun style.
        injectDashboardCSS();

        toastElement = document.createElement('div');
        toastElement.id = 'tp9-toast';

        toastElement.innerHTML =
            '<div class="tp9-toast-icon"></div>' +
            '<div class="tp9-toast-body">' +
                '<div class="tp9-toast-title"></div>' +
                '<div class="tp9-toast-text"></div>' +
                '<div class="tp9-toast-actions"></div>' +
            '</div>' +
            '<button type="button" class="tp9-toast-close" aria-label="Fermer">×</button>';

        toastElement
            .querySelector('.tp9-toast-close')
            .addEventListener('click', hideToast);

        attachSpotlight(toastElement);

        document.body.appendChild(toastElement);

        return toastElement;
    }

    function hideToast() {
        if (toastTimer) {
            clearTimeout(toastTimer);

            toastTimer = null;
        }

        toastShowingDirect = false;

        if (toastElement) {
            toastElement.classList.remove('tp9-toast-visible');
        }
    }

    function showToast(options) {
        var toast = ensureToast();

        toast.classList.toggle('tp9-toast-ok', !!options.ok);

        toast.querySelector('.tp9-toast-icon').textContent = options.icon;
        toast.querySelector('.tp9-toast-title').textContent = options.title;
        toast.querySelector('.tp9-toast-text').textContent = options.text;

        var actions = toast.querySelector('.tp9-toast-actions');

        actions.innerHTML = '';

        (options.actions || []).forEach(function (action) {
            var button = document.createElement('button');

            button.type = 'button';
            button.className = 'tp9-toast-btn';
            button.textContent = action.label;

            button.addEventListener('click', function () {
                action.onClick(button);
            });

            actions.appendChild(button);
        });

        actions.style.display = (options.actions || []).length ? 'flex' : 'none';

        // Relance l'animation d'entrée même si le toast était déjà
        // affiché (ex: direct -> proxy rétabli).
        toast.classList.remove('tp9-toast-visible');
        void toast.offsetWidth;
        toast.classList.add('tp9-toast-visible');

        if (toastTimer) {
            clearTimeout(toastTimer);
        }

        toastTimer = setTimeout(hideToast, options.duration || 9000);
    }

    function showDirectPlaybackToast(channel) {
        if (isDashboardOnlyTab || !document.body) {
            return;
        }

        var now = Date.now();

        if (
            lastDirectToastAt[channel] &&
            (now - lastDirectToastAt[channel]) < DIRECT_TOAST_COOLDOWN_MS
        ) {
            return;
        }

        lastDirectToastAt[channel] = now;

        showToast({
            icon: '⚠️',

            title: tt('Lecture directe Twitch', 'Direct Twitch playback'),

            text:
                tt('Aucun proxy n\'a répondu pour ' + channel + ' : le flux passe par Twitch, les pubs peuvent revenir.', 'No proxy answered for ' + channel + ': the stream goes through Twitch, ads may come back.'),

            duration: 12000,

            actions: [
                {
                    label: tt('🧪 Retester les proxys', '🧪 Retest proxies'),
                    onClick: function (button) {
                        if (testInProgress) {
                            return;
                        }

                        button.disabled = true;
                        button.textContent = tt('⏳ Test en cours...', '⏳ Testing...');

                        testAllProxies().finally(function () {
                            hideToast();
                        });
                    }
                }
            ]
        });

        toastShowingDirect = true;
    }

    // Un relais reprend la main alors qu'on venait d'alerter : on
    // referme la boucle plutôt que de laisser l'avertissement à
    // l'écran.
    function notifyProxyRecovered(proxyName) {
        if (!toastShowingDirect) {
            return;
        }

        showToast({
            icon: '✅',

            title: tt('Proxy rétabli', 'Proxy restored'),

            text: tt('Le flux repasse par ', 'The stream goes through ') + proxyName + '.',

            ok: true,

            duration: 5000
        });

        toastShowingDirect = false;
    }

