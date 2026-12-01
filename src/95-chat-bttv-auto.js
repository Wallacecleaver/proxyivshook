    // ============================================================
    // MOTEUR BETTERTTV (BTTV) + 7TV + FRANKERFACEZ + AUTOMATISATION
    // ============================================================

    var bttvEmoteMap = new Map();
    var bttvGlobalEmotes = [];
    var bttvChannelEmotes = [];
    var bttvGlobalsLoaded = false;
    var bttvCurrentChannel = null;
    var twitchGlobalEmotes = [];
    var twitchChannelEmotes = [];
    var twitchChannelMeta = { login: '', displayName: '', avatar: '' };
    var twitchRawUserChannelSets = [];
    var twitchSubscribedSections = [];
    var twitchUnlockedEmotes = [];
    var twitchUnlockedEmoteMap = new Map();
    var twitchGlobalsLoaded = false;
    var twitchUserEmotesAuthUsed = false;
    var twitchUserOwnedEmoteIds = new Set();
    var twitchUserOwnedSetIds = new Set();
    var emojiCatalogSections = null;
    var emojiCatalogFlat = null;
    var emojiCatalogByCode = null;
    var bttvPickerObserver = null;
    var bttvPickerItemMap = new Map();
    var bttvChatObserver = null;
    var bttvChatResizeObserver = null;
    var bttvObservedChatNode = null;
    var bttvChatBannerObserver = null;
    var bttvObservedBannerRoot = null;
    var bttvBannerSweepTimer = null;
    var bttvLastSpamNorm = '';
    var bttvLastSpamEl = null;
    var bttvLastSpamCount = 1;
    var bttvLastSpamAt = 0;
    var bttvSentHistory = [];
    var bttvSentHistoryIdx = -1;
    var bttvTabMatches = [];
    var bttvTabIdx = 0;
    var bttvTabPrefix = '';
    var bttvHoverCard = null;
    var bttvPickerEl = null;
    var bttvPickerTab = 'channel';
    var bttvSidebarCard = null;
    var bttvSidebarHoverLogin = '';
    var bttvSidebarIframeTimer = null;
    var bttvSidebarHls = null;
    var bttvChatHoverPaused = false;
    var bttvChatManualScrolled = false;
    var bttvChatNotifiedTwitchPause = false;
    var bttvHoverActiveScroller = null;
    var bttvHoverLockedScrollTop = 0;
    var bttvHoverAnchorEl = null;
    var bttvHoverAnchorOffset = 0;
    var bttvHoverFallbackAnchorEl = null;
    var bttvHoverFallbackOffset = 0;
    var bttvHoverOrigOverflowAnchor = '';
    var bttvHoverOverflowAnchorSaved = false;
    var bttvInternalScrollWrite = false;
    var bttvManualMovedAway = false;
    var bttvManualScrollLatched = false;
    var bttvLastAwayWheelAt = 0;
    var bttvScrollIntoViewHooked = false;
    var bttvSplitAlt = false;
    var bttvSavedChatRange = null;
    var bttvAcEl = null;
    var bttvAcMatches = [];
    var bttvAcIdx = 0;
    var bttvLastBeepAt = 0;
    var bttvAnonWsHooked = false;
    var bttvActiveIrcSockets = [];
    var bttvCurrentAnonNick = '';
    var bttvDetectedUserLogin = '';
    var bttvDetectedUserDisplayLower = '';
    var bttvUserCookieCheckedAt = 0;
    var bttvCachedCookieLogin = '';
    var bttvCachedCookieDisplayLower = '';
    var bttvSlowChatTokens = 1.6;
    var bttvSlowChatLastRefillAt = 0;
    var bttvSlowChatLastIrcAt = 0;
    var bttvOrigMsgDataGet = null;
    var bttvChatMsgById = new Map();
    var bttvChatMsgsByAuthor = new Map();
    var bttvChatThreadIndex = new Map();
    var bttvPendingIrcQueue = [];
    var bttvChatRecordSeq = 0;
    var bttvSyntheticMsgSeq = 0;
    var bttvReplyThreadCard = null;
    var bttvCurrentHoverTarget = null;
    var bttvHighlightedPeerEls = [];
    var bttvJumpBackPill = null;
    var bttvJumpOriginMsgEl = null;
    var bttvLastJumpFlashEl = null;
    var bttvJumpFlashTimer = null;

    var BTTV_ZERO_WIDTH_CODES = {
        cvHazmat: true,
        cvMask: true,
        SoSnowy: true,
        IceCold: true,
        TopHat: true,
        SantaHat: true,
        ReinDeer: true,
        CandyCane: true
    };

    var KNOWN_TWITCH_BOTS = {
        nightbot: true,
        streamelements: true,
        moobot: true,
        fossabot: true,
        wizebot: true,
        streamlabs: true,
        sery_bot: true,
        ankhbot: true,
        deepbot: true,
        phantombot: true,
        stay_hydrated_bot: true,
        soundalerts: true,
        pokemoncommunitygame: true,
        kofistreambot: true,
        own3d: true,
        commanderroot: true,
        creatisbot: true,
        botrixoficial: true
    };

    function getCurrentTwitchUserLogins() {
        var now = Date.now();
        if (now - bttvUserCookieCheckedAt > 5000) {
            bttvUserCookieCheckedAt = now;
            try {
                var cookieStr = document.cookie || '';
                var twMatch = cookieStr.match(/(?:^|;\s*)twilight-user=([^;]+)/);
                if (twMatch && twMatch[1]) {
                    var parsedUser = JSON.parse(decodeURIComponent(twMatch[1]));
                    if (parsedUser && typeof parsedUser === 'object') {
                        if (parsedUser.login) {
                            bttvCachedCookieLogin = String(parsedUser.login).trim().toLowerCase();
                        }
                        if (parsedUser.displayName) {
                            bttvCachedCookieDisplayLower = String(parsedUser.displayName).trim().toLowerCase();
                        }
                    }
                }
                if (!bttvCachedCookieLogin) {
                    var lgMatch = cookieStr.match(/(?:^|;\s*)login=([^;]+)/);
                    if (lgMatch && lgMatch[1]) {
                        bttvCachedCookieLogin = decodeURIComponent(lgMatch[1]).trim().toLowerCase();
                    }
                }
            } catch (e) {}
            if (!bttvCachedCookieLogin || !bttvCachedCookieDisplayLower) {
                try {
                    var lsRaw = typeof localStorage !== 'undefined' && localStorage ? localStorage.getItem('twilight.user') : null;
                    if (lsRaw) {
                        var lsUser = JSON.parse(lsRaw);
                        if (lsUser && typeof lsUser === 'object') {
                            if (!bttvCachedCookieLogin && lsUser.login) {
                                bttvCachedCookieLogin = String(lsUser.login).trim().toLowerCase();
                            }
                            if (!bttvCachedCookieDisplayLower && lsUser.displayName) {
                                bttvCachedCookieDisplayLower = String(lsUser.displayName).trim().toLowerCase();
                            }
                        }
                    }
                } catch (eLs) {}
            }
        }
        var login = bttvDetectedUserLogin || bttvCachedCookieLogin || '';
        var displayLower = bttvDetectedUserDisplayLower || bttvCachedCookieDisplayLower || login;
        return { login: login, displayLower: displayLower };
    }

    function bodyMentionsUsername(msgBodyLower, uname) {
        if (!uname || uname.length < 2 || !msgBodyLower) return false;
        var idx = msgBodyLower.indexOf(uname);
        while (idx !== -1) {
            var prev = idx > 0 ? msgBodyLower.charAt(idx - 1) : '';
            var end = idx + uname.length;
            var next = end < msgBodyLower.length ? msgBodyLower.charAt(end) : '';
            var validStart = (idx === 0 || prev === '@' || !/[a-z0-9_]/.test(prev));
            var validEnd = (end === msgBodyLower.length || !/[a-z0-9_]/.test(next));
            if (validStart && validEnd) return true;
            idx = msgBodyLower.indexOf(uname, idx + 1);
        }
        return false;
    }

    function isExemptPriorityChatMessage(
        senderLogin,
        senderDisplayLower,
        channelLogin,
        badgesRaw,
        isModFlag,
        isHighlightedRedeem,
        msgBodyLower,
        replyParentLoginLower
    ) {
        if (isModFlag || isHighlightedRedeem) return true;
        if (channelLogin && senderLogin && senderLogin === channelLogin) return true;
        if (badgesRaw && (
            badgesRaw.indexOf('broadcaster/') !== -1 ||
            badgesRaw.indexOf('moderator/') !== -1 ||
            badgesRaw.indexOf('lead_moderator/') !== -1 ||
            badgesRaw.indexOf('vip/') !== -1 ||
            badgesRaw.indexOf('staff/') !== -1 ||
            badgesRaw.indexOf('admin/') !== -1 ||
            badgesRaw.indexOf('global_mod/') !== -1
        )) {
            return true;
        }
        var me = getCurrentTwitchUserLogins();
        if (me.login) {
            if (senderLogin === me.login || senderDisplayLower === me.login) return true;
            if (replyParentLoginLower && replyParentLoginLower === me.login) return true;
            if (bodyMentionsUsername(msgBodyLower, me.login)) return true;
        }
        if (me.displayLower && me.displayLower !== me.login) {
            if (senderDisplayLower === me.displayLower || senderLogin === me.displayLower) return true;
            if (replyParentLoginLower && replyParentLoginLower === me.displayLower) return true;
            if (bodyMentionsUsername(msgBodyLower, me.displayLower)) return true;
        }
        if (pageConfig.highlightKeywords !== false && Array.isArray(pageConfig.highlightWords) && pageConfig.highlightWords.length && msgBodyLower) {
            for (var h = 0; h < pageConfig.highlightWords.length; h++) {
                var hw = String(pageConfig.highlightWords[h] || '').trim().toLowerCase();
                if (hw && msgBodyLower.indexOf(hw) !== -1) {
                    return true;
                }
            }
        }
        return false;
    }

    function isPreDroppedChatMessage(senderLogin, senderDisplayLower, msgBodyLower) {
        if (pageConfig.hideBots && (
            (senderLogin && KNOWN_TWITCH_BOTS[senderLogin]) ||
            (senderDisplayLower && KNOWN_TWITCH_BOTS[senderDisplayLower])
        )) {
            return true;
        }
        if (pageConfig.blacklistKeywords !== false && Array.isArray(pageConfig.blacklistWords) && pageConfig.blacklistWords.length) {
            for (var b = 0; b < pageConfig.blacklistWords.length; b++) {
                var bw = String(pageConfig.blacklistWords[b] || '').trim().toLowerCase();
                if (bw && (
                    (msgBodyLower && msgBodyLower.indexOf(bw) !== -1) ||
                    (senderLogin && senderLogin === bw) ||
                    (senderDisplayLower && senderDisplayLower === bw)
                )) {
                    return true;
                }
            }
        }
        return false;
    }

    function consumeSlowChatSlot() {
        var now = Date.now();
        var rate = Number(pageConfig.slowChatRate);
        if (!Number.isFinite(rate) || rate <= 0) rate = 2;
        var maxTokens = rate <= 1 ? 1.0 : 1.6;
        if (!bttvSlowChatLastRefillAt || now < bttvSlowChatLastRefillAt) {
            bttvSlowChatLastRefillAt = now;
            bttvSlowChatTokens = maxTokens;
        } else {
            var elapsedMs = now - bttvSlowChatLastRefillAt;
            bttvSlowChatLastRefillAt = now;
            bttvSlowChatTokens = Math.min(maxTokens, bttvSlowChatTokens + (elapsedMs * rate) / 1000);
        }
        if (bttvSlowChatTokens >= 1.0) {
            bttvSlowChatTokens -= 1.0;
            return true;
        }
        return false;
    }

    function unescapeIrcTagValue(val) {
        if (!val || val.indexOf('\\') === -1) return val || '';
        return val.replace(/\\([s;\\rn])/g, function (_, c) {
            if (c === 's') return ' ';
            if (c === ';') return ';';
            if (c === '\\') return '\\';
            if (c === 'n') return ' ';
            return '';
        });
    }

    function normalizeChatBodyForMatch(str) {
        var s = (str || '').replace(/\s+/g, ' ').trim().toLowerCase();
        return s;
    }

    function stripLeadingMentionForMatch(normStr, targetLogin, targetDisplayLower) {
        if (!normStr || normStr.charAt(0) !== '@') return normStr;
        var sp = normStr.indexOf(' ');
        if (sp <= 1) return normStr;
        var lead = normStr.slice(1, sp).replace(/[,.:;!?)]+$/, '');
        if (!targetLogin && !targetDisplayLower) {
            return normStr.slice(sp + 1).trim();
        }
        if ((targetLogin && lead === targetLogin) || (targetDisplayLower && lead === targetDisplayLower)) {
            return normStr.slice(sp + 1).trim();
        }
        return normStr;
    }

    function registerIrcPrivmsgMeta(parsed) {
        if (!parsed) return;
        var now = Date.now();
        while (bttvPendingIrcQueue.length > 0 && (bttvPendingIrcQueue.length >= 80 || (now - bttvPendingIrcQueue[0].createdAt) > 10000)) {
            bttvPendingIrcQueue.shift();
        }

        // Réconcilie immédiatement un message optimiste déjà rendu dans le DOM (ex: propre message envoyé par l'utilisateur)
        // afin d'éviter la création d'un doublon (dom-X + vrai UUID IRC) dans l'historique et les fils de réponses
        var authorKey = (parsed.senderLogin || parsed.senderDisplayLower || '').trim();
        if (parsed.msgId && authorKey && bttvChatMsgsByAuthor.has(authorKey)) {
            var existingList = bttvChatMsgsByAuthor.get(authorKey);
            var incomingClean = normalizeChatBodyForMatch(parsed.cleanBody || parsed.msgBody || '');
            var incomingRaw = normalizeChatBodyForMatch(parsed.msgBody || '');
            for (var e = existingList.length - 1; e >= 0; e--) {
                var ex = existingList[e];
                if (!ex || !ex.id || !/^dom-/.test(ex.id)) continue;
                if ((now - (ex.createdAt || 0)) > 12000) continue;
                var exNorm = normalizeChatBodyForMatch(ex.bodyText || '');
                var exStripped = stripLeadingMentionForMatch(exNorm, parsed.replyParentUserLogin, (parsed.replyParentDisplayName || '').toLowerCase());
                if (
                    incomingClean &&
                    (exNorm === incomingClean || exNorm === incomingRaw || (exStripped && exStripped === incomingClean))
                ) {
                    bttvChatMsgById.delete(ex.id);
                    ex.id = parsed.msgId;
                    ex.rawBody = parsed.msgBody || ex.rawBody || '';
                    ex.uncensoredBody = parsed.cleanBody || parsed.msgBody || ex.uncensoredBody || '';
                    ex.uncensoredRawBody = parsed.msgBody || ex.uncensoredRawBody || '';
                    ex.ircFlags = parsed.flagsRaw || ex.ircFlags || '';
                    ex.parentMsgId = parsed.replyParentMsgId || ex.parentMsgId || '';
                    ex.parentUserLogin = parsed.replyParentUserLogin || ex.parentUserLogin || '';
                    ex.parentDisplayName = parsed.replyParentDisplayName || ex.parentDisplayName || '';
                    ex.parentMsgBody = parsed.replyParentMsgBody || ex.parentMsgBody || '';
                    ex.threadId = parsed.replyThreadParentMsgId || parsed.replyParentMsgId || ex.threadId || '';
                    ex.matchedDom = Boolean(ex.msgEl && ex.msgEl.isConnected);
                    if (ex.msgEl) {
                        ex.msgEl.setAttribute('data-tp9-msg-id', parsed.msgId);
                        if (ex.parentMsgId) ex.msgEl.setAttribute('data-tp9-reply-parent-id', ex.parentMsgId);
                        if (ex.threadId) ex.msgEl.setAttribute('data-tp9-thread-id', ex.threadId);
                        if (ex.msgEl.__tp9Meta) {
                            ex.msgEl.__tp9Meta.id = parsed.msgId;
                            ex.msgEl.__tp9Meta.parentMsgId = ex.parentMsgId;
                            ex.msgEl.__tp9Meta.parentUserLogin = ex.parentUserLogin;
                            ex.msgEl.__tp9Meta.parentDisplayName = ex.parentDisplayName;
                            ex.msgEl.__tp9Meta.parentMsgBody = ex.parentMsgBody;
                            ex.msgEl.__tp9Meta.threadId = ex.threadId;
                        }
                    }
                    bttvChatMsgById.set(parsed.msgId, ex);
                    if (ex.threadId) {
                        var tArr = bttvChatThreadIndex.get(ex.threadId);
                        if (!tArr) {
                            tArr = [];
                            bttvChatThreadIndex.set(ex.threadId, tArr);
                            var rRoot = bttvChatMsgById.get(ex.threadId);
                            if (rRoot && rRoot !== ex) tArr.push(rRoot);
                        }
                        if (tArr.indexOf(ex) === -1) tArr.push(ex);
                    }
                    if (!ex.matchedDom) {
                        bttvPendingIrcQueue.push(ex);
                    }
                    return;
                }
            }
        }

        var rec = {
            id: parsed.msgId || ('irc-' + (++bttvSyntheticMsgSeq)),
            authorLogin: parsed.senderLogin || '',
            authorDisplay: parsed.senderDisplay || parsed.senderLogin || '',
            authorColor: parsed.color || '',
            rawBody: parsed.msgBody || '',
            bodyText: parsed.cleanBody || parsed.msgBody || '',
            uncensoredBody: parsed.cleanBody || parsed.msgBody || '',
            uncensoredRawBody: parsed.msgBody || '',
            ircFlags: parsed.flagsRaw || '',
            sentTs: parsed.sentTs || 0,
            parts: null,
            tsText: '',
            createdAt: now,
            seq: 0,
            parentMsgId: parsed.replyParentMsgId || '',
            parentUserLogin: parsed.replyParentUserLogin || '',
            parentDisplayName: parsed.replyParentDisplayName || '',
            parentMsgBody: parsed.replyParentMsgBody || '',
            threadId: parsed.replyThreadParentMsgId || parsed.replyParentMsgId || '',
            msgEl: null,
            matchedDom: false
        };
        bttvPendingIrcQueue.push(rec);
        if (parsed.msgId) {
            if (!bttvChatMsgById.has(parsed.msgId)) {
                while (bttvChatMsgById.size >= 500) {
                    var oldestKey = bttvChatMsgById.keys().next().value;
                    var evicted = bttvChatMsgById.get(oldestKey);
                    if (evicted) evicted.msgEl = null;
                    bttvChatMsgById.delete(oldestKey);
                }
                bttvChatMsgById.set(parsed.msgId, rec);
            }
        }
    }

    function parseSingleIrcLine(line) {
        if (!line) return null;
        if (line.indexOf('USERSTATE') !== -1 && line.charCodeAt(0) === 64) {
            var spU = line.indexOf(' ');
            if (spU > 1) {
                var dm = line.slice(1, spU).match(/(?:^|;)display-name=([^;]+)/);
                if (dm && dm[1] && !/^justinfan\d+$/i.test(dm[1])) {
                    bttvDetectedUserDisplayLower = unescapeIrcTagValue(dm[1]).trim().toLowerCase();
                }
            }
            return null;
        }

        var tagsStr = '';
        var rest = line;
        if (line.charCodeAt(0) === 64) {
            var spIdx = line.indexOf(' ');
            if (spIdx === -1) return null;
            tagsStr = line.slice(1, spIdx);
            rest = line.slice(spIdx + 1);
        }

        var privIdx = rest.indexOf(' PRIVMSG #');
        if (privIdx === -1) return null;

        var bangIdx = rest.indexOf('!');
        var senderLogin = (rest.charCodeAt(0) === 58 && bangIdx > 1 && bangIdx < privIdx)
            ? rest.slice(1, bangIdx).toLowerCase()
            : '';

        var chanStart = privIdx + 10;
        var colonIdx = rest.indexOf(' :', chanStart);
        var channelLogin = (colonIdx !== -1 ? rest.slice(chanStart, colonIdx) : rest.slice(chanStart)).trim().toLowerCase();
        var msgBody = colonIdx !== -1 ? rest.slice(colonIdx + 2) : '';
        if (msgBody.charCodeAt(0) === 1 && msgBody.indexOf('ACTION ') === 1) {
            msgBody = msgBody.slice(8, msgBody.charCodeAt(msgBody.length - 1) === 1 ? -1 : msgBody.length);
        }

        var msgId = '';
        var badgesRaw = '';
        var senderDisplay = '';
        var senderDisplayLower = '';
        var color = '';
        var isModFlag = false;
        var isHighlightedRedeem = false;
        var replyParentMsgId = '';
        var replyParentUserLogin = '';
        var replyParentDisplayName = '';
        var replyParentMsgBody = '';
        var replyThreadParentMsgId = '';
        var flagsRaw = '';
        var sentTs = 0;

        if (tagsStr) {
            var tagParts = tagsStr.split(';');
            for (var t = 0; t < tagParts.length; t++) {
                var kv = tagParts[t];
                var eq = kv.indexOf('=');
                if (eq === -1) continue;
                var k = kv.slice(0, eq);
                var v = kv.slice(eq + 1);
                if (k === 'id') {
                    msgId = v;
                } else if (k === 'badges') {
                    badgesRaw = v.toLowerCase();
                } else if (k === 'display-name') {
                    senderDisplay = unescapeIrcTagValue(v).trim();
                    senderDisplayLower = senderDisplay.toLowerCase();
                } else if (k === 'color') {
                    color = v;
                } else if (k === 'mod') {
                    if (v === '1') isModFlag = true;
                } else if (k === 'user-type') {
                    if (v === 'mod' || v === 'global_mod' || v === 'admin' || v === 'staff') isModFlag = true;
                } else if (k === 'msg-id') {
                    if (v === 'highlighted-message') isHighlightedRedeem = true;
                } else if (k === 'custom-reward-id') {
                    if (v) isHighlightedRedeem = true;
                } else if (k === 'flags') {
                    flagsRaw = v;
                } else if (k === 'tmi-sent-ts') {
                    sentTs = parseInt(v, 10) || 0;
                } else if (k === 'reply-parent-msg-id') {
                    replyParentMsgId = v;
                } else if (k === 'reply-parent-user-login') {
                    replyParentUserLogin = unescapeIrcTagValue(v).trim().toLowerCase();
                } else if (k === 'reply-parent-display-name') {
                    replyParentDisplayName = unescapeIrcTagValue(v).trim();
                } else if (k === 'reply-parent-msg-body') {
                    replyParentMsgBody = unescapeIrcTagValue(v).trim();
                } else if (k === 'reply-thread-parent-msg-id') {
                    replyThreadParentMsgId = v;
                }
            }
        }

        var cleanBody = msgBody;
        if (replyParentMsgId && cleanBody.charAt(0) === '@') {
            var spReply = cleanBody.indexOf(' ');
            if (spReply > 1) {
                var leadMention = cleanBody.slice(1, spReply).toLowerCase();
                if (
                    (replyParentUserLogin && leadMention === replyParentUserLogin) ||
                    (replyParentDisplayName && leadMention === replyParentDisplayName.toLowerCase())
                ) {
                    cleanBody = cleanBody.slice(spReply + 1);
                }
            }
        }

        return {
            msgId: msgId,
            senderLogin: senderLogin,
            senderDisplay: senderDisplay,
            senderDisplayLower: senderDisplayLower,
            channelLogin: channelLogin,
            color: color,
            badgesRaw: badgesRaw,
            isModFlag: isModFlag,
            isHighlightedRedeem: isHighlightedRedeem,
            msgBody: msgBody,
            cleanBody: cleanBody,
            msgBodyLower: msgBody.toLowerCase(),
            flagsRaw: flagsRaw,
            sentTs: sentTs,
            replyParentMsgId: replyParentMsgId,
            replyParentUserLogin: replyParentUserLogin,
            replyParentDisplayName: replyParentDisplayName,
            replyParentMsgBody: replyParentMsgBody,
            replyThreadParentMsgId: replyThreadParentMsgId
        };
    }

    function shouldKeepSingleIrcLine(line, bypassRate) {
        if (!line) return true;
        var parsed = parseSingleIrcLine(line);
        if (!parsed) return true;

        if (!pageConfig.slowChat || scriptIsOff()) {
            if (!scriptIsOff()) {
                registerIrcPrivmsgMeta(parsed);
            }
            return true;
        }

        bttvSlowChatLastIrcAt = Date.now();

        if (isExemptPriorityChatMessage(
            parsed.senderLogin,
            parsed.senderDisplayLower,
            parsed.channelLogin,
            parsed.badgesRaw,
            parsed.isModFlag,
            parsed.isHighlightedRedeem,
            parsed.msgBodyLower,
            parsed.replyParentUserLogin
        )) {
            registerIrcPrivmsgMeta(parsed);
            return true;
        }

        if (isPreDroppedChatMessage(parsed.senderLogin, parsed.senderDisplayLower, parsed.msgBodyLower)) {
            return false;
        }

        if (bypassRate || consumeSlowChatSlot()) {
            registerIrcPrivmsgMeta(parsed);
            return true;
        }
        return false;
    }

    function filterIrcPayloadForSlowChat(rawText, bypassRate) {
        if (typeof rawText !== 'string' || !rawText) return rawText;
        if (rawText.indexOf('PRIVMSG #') === -1 && rawText.indexOf('USERSTATE') === -1) {
            return rawText;
        }
        if (!pageConfig.slowChat || scriptIsOff()) {
            var pLines = rawText.split('\r\n');
            for (var u = 0; u < pLines.length; u++) {
                if (pLines[u] && (pLines[u].indexOf('PRIVMSG #') !== -1 || pLines[u].indexOf('USERSTATE') !== -1)) {
                    shouldKeepSingleIrcLine(pLines[u], true);
                }
            }
            return rawText;
        }
        var lines = rawText.split('\r\n');
        var kept = [];
        var droppedAny = false;
        for (var i = 0; i < lines.length; i++) {
            var ln = lines[i];
            if (!ln) continue;
            if (shouldKeepSingleIrcLine(ln, bypassRate)) {
                kept.push(ln);
            } else {
                droppedAny = true;
            }
        }
        if (!droppedAny) return rawText;
        if (!kept.length) return '';
        return kept.join('\r\n') + '\r\n';
    }

    function evaluateEventIrcFilter(ev, rawVal) {
        if (!ev || typeof ev !== 'object') return rawVal;
        if (ev.__tp9IrcEvaluated) {
            return ev.__tp9FilteredIrcData !== undefined ? ev.__tp9FilteredIrcData : rawVal;
        }
        ev.__tp9IrcEvaluated = true;
        if (typeof rawVal !== 'string' || !rawVal) return rawVal;
        var currentRaw = rawVal;
        if (!ev.__tp9SyntheticReplay && typeof expVodObserveIncomingIrcEvent === 'function') {
            expVodObserveIncomingIrcEvent(ev.__tp9Ws || null, ev, currentRaw);
        }
        if (
            !ev.__tp9SyntheticReplay &&
            typeof expVodShouldDelayChat === 'function' &&
            expVodShouldDelayChat() &&
            typeof expVodFilterIncomingIrc === 'function'
        ) {
            currentRaw = expVodFilterIncomingIrc(ev, currentRaw);
            if (!currentRaw) {
                ev.__tp9FilteredIrcData = '';
                return '';
            }
        }
        if (currentRaw.indexOf('PRIVMSG #') === -1 && currentRaw.indexOf('USERSTATE') === -1) {
            if (currentRaw !== rawVal) {
                ev.__tp9FilteredIrcData = currentRaw;
            }
            return currentRaw;
        }
        var filtered = filterIrcPayloadForSlowChat(currentRaw, Boolean(ev.__tp9BypassSlowRate));
        if (filtered !== rawVal) {
            ev.__tp9FilteredIrcData = filtered;
        }
        return filtered;
    }

    function shouldDropEntireIrcEvent(ws, ev) {
        try {
            if (scriptIsOff() || !ev) return false;
            if (ws && ws.url && ws.url.indexOf('irc-ws') === -1) return false;
            if (ws) {
                try { ev.__tp9Ws = ws; } catch (eWs) {}
            }
            var delayChatOn = typeof expVodShouldDelayChat === 'function' && expVodShouldDelayChat();
            if (!pageConfig.slowChat && !delayChatOn) {
                if (!ev.__tp9SyntheticReplay && typeof expVodObserveIncomingIrcEvent === 'function') {
                    var obsRaw = bttvOrigMsgDataGet ? bttvOrigMsgDataGet.call(ev) : ev.data;
                    if (typeof obsRaw === 'string' && (obsRaw.indexOf('PRIVMSG #') !== -1 || obsRaw.indexOf('USERNOTICE #') !== -1)) {
                        expVodObserveIncomingIrcEvent(ws, ev, obsRaw);
                    }
                }
                return false;
            }
            var raw = bttvOrigMsgDataGet ? bttvOrigMsgDataGet.call(ev) : ev.data;
            if (typeof raw !== 'string') return false;
            if (
                raw.indexOf('PRIVMSG #') === -1 &&
                (!delayChatOn || (
                    raw.indexOf('USERNOTICE #') === -1 &&
                    raw.indexOf('CLEARCHAT #') === -1 &&
                    raw.indexOf('CLEARMSG #') === -1
                ))
            ) {
                return false;
            }
            var res = evaluateEventIrcFilter(ev, raw);
            return res === '';
        } catch (e) {
            return false;
        }
    }

    function attachTwitchPubsubListener(ws) {
        if (!ws || ws.__tp9PubsubHooked) return;
        if (ws.url && ws.url.indexOf('irc-ws') !== -1) return;
        ws.__tp9PubsubHooked = true;
        try {
            ws.addEventListener('message', function (ev) {
                if (ev && ev.__tp9MsgSeen) return;
                if (ev) {
                    try { ev.__tp9MsgSeen = true; } catch (e0) {}
                }
                if (typeof handleTwitchPubsubMessage === 'function') {
                    handleTwitchPubsubMessage(ev);
                }
            });
        } catch (e) {}
    }

    function installAnonChatWebSocketHook() {
        if (bttvAnonWsHooked || typeof window.WebSocket !== 'function') return;
        bttvAnonWsHooked = true;

        // 1. Intercepte MessageEvent.prototype.data pour capter les messages des WebSockets / Workers (Hermes / PubSub / IRC)
        // même si Twitch a ouvert la connexion WebSocket AVANT l'injection du userscript ou dans un Worker
        try {
            if (typeof window.MessageEvent === 'function' && window.MessageEvent.prototype) {
                var msgDataDesc = Object.getOwnPropertyDescriptor(window.MessageEvent.prototype, 'data');
                if (msgDataDesc && typeof msgDataDesc.get === 'function' && !msgDataDesc.get.__tp9Hooked) {
                    var origMsgDataGet = msgDataDesc.get;
                    bttvOrigMsgDataGet = origMsgDataGet;
                    var hookedMsgDataGet = function () {
                        var val = origMsgDataGet.call(this);
                        try {
                            if (this && !this.__tp9MsgSeen) {
                                this.__tp9MsgSeen = true;
                                if (typeof val === 'string') {
                                    if (
                                        val.indexOf('claim-available') !== -1 ||
                                        val.indexOf('claim-claimed') !== -1 ||
                                        val.indexOf('points-earned') !== -1 ||
                                        val.indexOf('community-points') !== -1 ||
                                        val.indexOf('commercial') !== -1
                                    ) {
                                        if (typeof handleTwitchPubsubMessage === 'function') {
                                            handleTwitchPubsubMessage({ data: val });
                                        }
                                    }
                                } else if (val && typeof val === 'object' && typeof handleTwitchPubsubMessage === 'function') {
                                    if (
                                        val.type === 'claim-available' ||
                                        val.type === 'claim-claimed' ||
                                        val.type === 'points-earned' ||
                                        val.type === 'commercial' ||
                                        (val.data && (val.data.claim || val.data.point_gain))
                                    ) {
                                        handleTwitchPubsubMessage({ data: JSON.stringify(val) });
                                    }
                                }
                            }
                            if (
                                this &&
                                typeof val === 'string' &&
                                (
                                    val.indexOf('PRIVMSG #') !== -1 ||
                                    val.indexOf('USERNOTICE #') !== -1 ||
                                    val.indexOf('USERSTATE') !== -1 ||
                                    (typeof expVodShouldDelayChat === 'function' && expVodShouldDelayChat() && (
                                        val.indexOf('USERNOTICE #') !== -1 ||
                                        val.indexOf('CLEARCHAT #') !== -1 ||
                                        val.indexOf('CLEARMSG #') !== -1
                                    ))
                                )
                            ) {
                                return evaluateEventIrcFilter(this, val);
                            }
                        } catch (e) {}
                        return val;
                    };
                    hookedMsgDataGet.__tp9Hooked = true;
                    Object.defineProperty(window.MessageEvent.prototype, 'data', {
                        configurable: true,
                        enumerable: msgDataDesc.enumerable,
                        get: hookedMsgDataGet
                    });
                }
            }
        } catch (e) {}

        // 2. Intercepte Response.prototype.json et Response.prototype.text pour capter 100 % des réponses GraphQL
        // même si le client Apollo de Twitch avait mis en cache window.fetch avant le chargement du script
        try {
            if (typeof window.Response === 'function' && window.Response.prototype) {
                var origResJson = window.Response.prototype.json;
                if (typeof origResJson === 'function' && !origResJson.__tp9Hooked) {
                    var hookedResJson = function () {
                        var selfRes = this;
                        var p = origResJson.apply(this, arguments);
                        if (selfRes && selfRes.__tp9GqlInspected) {
                            return p;
                        }
                        if (selfRes) {
                            try { selfRes.__tp9GqlInspected = true; } catch (e0) {}
                        }
                        if (p && typeof p.then === 'function') {
                            p.then(function (data) {
                                try {
                                    var u = (selfRes && selfRes.url) || '';
                                    if ((!u || u.indexOf('gql.twitch.tv') !== -1) && typeof inspectGqlForAutoClaims === 'function') {
                                        inspectGqlForAutoClaims(data);
                                    }
                                } catch (e) {}
                            }).catch(function () {});
                        }
                        return p;
                    };
                    hookedResJson.__tp9Hooked = true;
                    window.Response.prototype.json = hookedResJson;
                }
                var origResText = window.Response.prototype.text;
                if (typeof origResText === 'function' && !origResText.__tp9Hooked) {
                    var hookedResText = function () {
                        var selfRes = this;
                        var p = origResText.apply(this, arguments);
                        if (selfRes && selfRes.__tp9GqlInspected) {
                            return p;
                        }
                        if (p && typeof p.then === 'function') {
                            p.then(function (txt) {
                                try {
                                    if (selfRes && selfRes.__tp9GqlInspected) return;
                                    var u = (selfRes && selfRes.url) || '';
                                    if (
                                        (!u || u.indexOf('gql.twitch.tv') !== -1) &&
                                        typeof txt === 'string' &&
                                        (txt.indexOf('CommunityPoints') !== -1 ||
                                            txt.indexOf('communityPoints') !== -1 ||
                                            txt.indexOf('availableClaim') !== -1 ||
                                            txt.indexOf('dropCampaigns') !== -1 ||
                                            txt.indexOf('dropCurrentSession') !== -1) &&
                                        typeof inspectGqlForAutoClaims === 'function'
                                    ) {
                                        if (selfRes) {
                                            try { selfRes.__tp9GqlInspected = true; } catch (e0) {}
                                        }
                                        inspectGqlForAutoClaims(JSON.parse(txt));
                                    }
                                } catch (e) {}
                            }).catch(function () {});
                        }
                        return p;
                    };
                    hookedResText.__tp9Hooked = true;
                    window.Response.prototype.text = hookedResText;
                }
            }
        } catch (e) {}

        var origSend = window.WebSocket.prototype.send;
        var origAddEv = window.WebSocket.prototype.addEventListener;
        var origRemoveEv = window.WebSocket.prototype.removeEventListener;
        if (typeof origAddEv === 'function') {
            window.WebSocket.prototype.addEventListener = function (type, listener, options) {
                try {
                    if (type === 'message') {
                        attachTwitchPubsubListener(this);
                        if (typeof listener === 'function') {
                            var wrappedListener = listener.__tp9WsMsgWrap;
                            if (!wrappedListener) {
                                wrappedListener = function (ev) {
                                    if (shouldDropEntireIrcEvent(this, ev)) return;
                                    return listener.call(this, ev);
                                };
                                listener.__tp9WsMsgWrap = wrappedListener;
                            }
                            return origAddEv.call(this, type, wrappedListener, options);
                        }
                    }
                } catch (e) {}
                return origAddEv.call(this, type, listener, options);
            };
        }
        if (typeof origRemoveEv === 'function') {
            window.WebSocket.prototype.removeEventListener = function (type, listener, options) {
                if (type === 'message' && typeof listener === 'function' && listener.__tp9WsMsgWrap) {
                    return origRemoveEv.call(this, type, listener.__tp9WsMsgWrap, options);
                }
                return origRemoveEv.call(this, type, listener, options);
            };
        }
        try {
            var wsOnMsgDesc = Object.getOwnPropertyDescriptor(window.WebSocket.prototype, 'onmessage');
            if (wsOnMsgDesc && typeof wsOnMsgDesc.set === 'function' && !wsOnMsgDesc.set.__tp9Hooked) {
                var origWsOnMsgGet = wsOnMsgDesc.get;
                var origWsOnMsgSet = wsOnMsgDesc.set;
                var hookedWsOnMsgSet = function (fn) {
                    if (typeof fn !== 'function') {
                        this.__tp9OrigOnMsg = null;
                        return origWsOnMsgSet.call(this, fn);
                    }
                    this.__tp9OrigOnMsg = fn;
                    return origWsOnMsgSet.call(this, function (ev) {
                        if (shouldDropEntireIrcEvent(this, ev)) return;
                        return fn.call(this, ev);
                    });
                };
                hookedWsOnMsgSet.__tp9Hooked = true;
                Object.defineProperty(window.WebSocket.prototype, 'onmessage', {
                    configurable: true,
                    enumerable: wsOnMsgDesc.enumerable,
                    get: function () {
                        return this.__tp9OrigOnMsg !== undefined ? this.__tp9OrigOnMsg : origWsOnMsgGet.call(this);
                    },
                    set: hookedWsOnMsgSet
                });
            }
        } catch (e) {}
        if (typeof origSend !== 'function') return;
        window.WebSocket.prototype.send = function (data) {
            try {
                attachTwitchPubsubListener(this);
                if (this && this.url && this.url.indexOf('irc-ws') !== -1 && this.url.indexOf('twitch.tv') !== -1) {
                    if (typeof data === 'string') {
                        var realNickMatch = data.match(/^NICK\s+(?!justinfan)([^\r\n\s]+)/mi);
                        if (realNickMatch && realNickMatch[1]) {
                            bttvDetectedUserLogin = realNickMatch[1].trim().toLowerCase();
                        }
                    }
                    if (bttvActiveIrcSockets.indexOf(this) === -1) {
                        bttvActiveIrcSockets.push(this);
                        var selfWs = this;
                        this.addEventListener('close', function () {
                            var idx = bttvActiveIrcSockets.indexOf(selfWs);
                            if (idx !== -1) bttvActiveIrcSockets.splice(idx, 1);
                        });
                    }
                    if (pageConfig.anonChat && !scriptIsOff() && typeof data === 'string') {
                        var modified = false;
                        if (/^PASS\s+/m.test(data)) {
                            data = data.replace(/^PASS\s+[^\r\n]+/gm, 'PASS SCHMOOPIIE');
                            modified = true;
                        }
                        if (/^NICK\s+(?!justinfan)/m.test(data)) {
                            bttvCurrentAnonNick = 'justinfan' + Math.floor(10000 + Math.random() * 89999);
                            data = data.replace(/^NICK\s+[^\r\n]+/gm, 'NICK ' + bttvCurrentAnonNick);
                            modified = true;
                        }
                        if (modified) {
                            logEvent('info', '🕵️ Tchat anonyme actif : connecté en spectateur invisible (' + (bttvCurrentAnonNick || 'justinfan') + ')');
                            setTimeout(syncAnonChatBadge, 150);
                        }
                    } else if (!pageConfig.anonChat && typeof data === 'string' && /^NICK\s+(?!justinfan)/m.test(data)) {
                        bttvCurrentAnonNick = '';
                        setTimeout(syncAnonChatBadge, 150);
                    }
                }
            } catch (e) {}
            return origSend.call(this, data);
        };
    }

    function syncAnonChatBadge() {
        var existing = document.getElementById('tp9-anon-chat-badge');
        if (!pageConfig.anonChat || scriptIsOff()) {
            if (existing) existing.remove();
            return;
        }
        var inputContainer = document.querySelector('.chat-input__textarea, [data-a-target="chat-input"]');
        if (!inputContainer) return;
        var host = inputContainer.closest('.chat-input') || inputContainer.parentElement;
        if (!host) return;
        if (!existing) {
            existing = document.createElement('div');
            existing.id = 'tp9-anon-chat-badge';
            existing.style.cssText =
                'display:flex;align-items:center;justify-content:space-between;gap:6px;' +
                'margin:0 10px 6px 10px;padding:4px 9px;border-radius:6px;' +
                'background:rgba(145,71,255,0.14);border:1px solid rgba(145,71,255,0.35);' +
                'color:#d8b4fe;font-size:11px;font-weight:600;line-height:1.3;user-select:none;';
            host.insertBefore(existing, host.firstChild);
        }
        var nickLabel = bttvCurrentAnonNick ? ' (' + bttvCurrentAnonNick + ')' : ' (spectateur invisible)';
        existing.innerHTML =
            '<span style="display:inline-flex;align-items:center;gap:5px;">' +
            '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="#c084fc" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12h20"/><path d="M5 12l2-7h10l2 7"/><circle cx="8.5" cy="16.5" r="2.5"/><circle cx="15.5" cy="16.5" r="2.5"/><path d="M11 16.5h2"/></svg>' +
            '<span>Mode Anonyme actif' + nickLabel + '</span>' +
            '</span>' +
            '<span style="font-size:10px;color:#a1a1aa;font-weight:500;">Invisible dans la liste</span>';
    }

    function handleAnonChatToggle(enabled) {
        if (!enabled) {
            bttvCurrentAnonNick = '';
        } else if (!bttvCurrentAnonNick) {
            bttvCurrentAnonNick = 'justinfan' + Math.floor(10000 + Math.random() * 89999);
        }
        syncAnonChatBadge();
        // Force la reconnexion immédiate du WebSocket IRC de Twitch pour basculer entre le vrai compte et justinfan sans rafraîchir la page
        var sockets = bttvActiveIrcSockets.slice();
        bttvActiveIrcSockets = [];
        for (var i = 0; i < sockets.length; i++) {
            try {
                if (sockets[i] && sockets[i].readyState <= 1) {
                    sockets[i].close();
                }
            } catch (e) {}
        }
    }

    // Installe le hook WebSocket IRC immédiatement au document-start avant que Twitch n'ouvre sa connexion IRC
    installAnonChatWebSocketHook();

    function playBttvHighlightSound() {
        if (!pageConfig.highlightSound) return;
        var now = Date.now();
        if (now - bttvLastBeepAt < 2500) return;
        bttvLastBeepAt = now;
        try {
            var AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return;
            var ctx = new AudioCtx();
            var osc = ctx.createOscillator();
            var gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
            osc.frequency.setValueAtTime(880, ctx.currentTime + 0.08); // A5
            gain.gain.setValueAtTime(0.08, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.24);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + 0.25);
            setTimeout(function () {
                try { ctx.close(); } catch (e) {}
            }, 400);
        } catch (e) {}
    }

    function resolveEmoteDisplayUrl(em, isBig) {
        if (!em) return '';
        var raw = isBig ? (em.url3x || em.url1x) : em.url1x;
        if (pageConfig.gifEmotes === false && em.animated) {
            if (em.source === 'BTTV') {
                return raw.replace(/\.webp$/i, '.png');
            }
            if (em.source === '7TV') {
                return raw.replace('/1x.webp', '/1x_static.webp').replace('/3x.webp', '/3x_static.webp');
            }
            if (em.source === 'Twitch') {
                return raw.replace('/default/dark/', '/static/dark/');
            }
        }
        return raw;
    }

    function isChatMessageRowVisibleForSplit(msgEl, container) {
        if (!msgEl || msgEl.nodeType !== 1 || msgEl.isConnected === false) return false;
        if (
            msgEl.parentElement &&
            msgEl.parentElement.closest &&
            msgEl.parentElement.closest('.chat-line__message, [data-a-target="chat-line-message"]')
        ) {
            return false;
        }
        if (msgEl.__tp9HiddenBySpam || msgEl.__tp9HiddenBySlow || msgEl.__tp9HiddenByBlacklist || msgEl.__tp9HiddenBySeek) return false;
        if (pageConfig.hideBots && msgEl.classList && msgEl.classList.contains('tp9-is-bot-msg')) return false;
        if (pageConfig.hideChatNotices) {
            if (msgEl.classList && (msgEl.classList.contains('chat-line__status') || msgEl.classList.contains('user-notice-line'))) {
                return false;
            }
            if (msgEl.closest && msgEl.closest('.user-notice-line, [data-test-selector="user-notice-line"], [data-a-target="chat-WatchStreak-message"]')) {
                return false;
            }
        }
        var cur = msgEl;
        while (cur && cur !== container && cur !== document.body && cur !== document.documentElement) {
            if (cur.hidden || (cur.style && cur.style.display === 'none')) return false;
            if (cur.getAttribute && cur.getAttribute('data-tp9-hide')) return false;
            cur = cur.parentElement;
        }
        return true;
    }

    function reapplySplitChatOnExisting(optContainer) {
        var container =
            optContainer ||
            bttvObservedChatNode ||
            document.querySelector('.chat-scrollable-area__message-container, [data-test-selector="chat-scrollable-area__message-container"]');
        if (!container || !container.querySelectorAll) return;
        var msgs = container.querySelectorAll('.chat-line__message, [data-a-target="chat-line-message"]');
        if (!msgs.length) return;

        var visible = [];
        for (var i = 0; i < msgs.length; i++) {
            var m = msgs[i];
            if (isChatMessageRowVisibleForSplit(m, container)) {
                visible.push(m);
            } else {
                m.classList.remove('tp9-chat-alt');
                m.__tp9SplitAssigned = false;
            }
        }
        if (!visible.length) {
            bttvSplitAlt = false;
            return;
        }

        // Ancre la parité sur la première ligne visible déjà assignée afin d'éviter tout clignotement
        // lorsque Twitch évince les anciens messages en haut du tchat (~150 lignes max)
        var firstAlt = null;
        for (var k = 0; k < visible.length; k++) {
            if (visible[k].__tp9SplitAssigned) {
                var anchorAlt = visible[k].classList.contains('tp9-chat-alt');
                firstAlt = (k % 2 === 0) ? anchorAlt : !anchorAlt;
                break;
            }
        }
        if (firstAlt === null) {
            firstAlt = true;
        }

        for (var v = 0; v < visible.length; v++) {
            var wantAlt = (v % 2 === 0) ? firstAlt : !firstAlt;
            visible[v].classList.toggle('tp9-chat-alt', wantAlt);
            visible[v].__tp9SplitAssigned = true;
        }
        bttvSplitAlt = visible[visible.length - 1].classList.contains('tp9-chat-alt');
    }

    var bttvEmoteMapRevision = 0;

    function rescanExistingChatForEmotes() {
        if (!bttvEmoteMap.size || (pageConfig.bttvEmotes === false && pageConfig.stvEmotes === false)) return;
        var container = document.querySelector('.chat-scrollable-area__message-container, [data-test-selector="chat-scrollable-area__message-container"]');
        if (!container) return;
        var msgs = container.querySelectorAll('.chat-line__message, [data-a-target="chat-line-message"]');
        for (var i = 0; i < msgs.length; i++) {
            var msgEl = msgs[i];
            if (msgEl.__tp9EmoteRev === bttvEmoteMapRevision) continue;
            msgEl.__tp9EmoteRev = bttvEmoteMapRevision;
            var textFrags = msgEl.querySelectorAll('.text-fragment, [data-a-target="chat-message-text"]');
            textFrags.forEach(function (fragEl) {
                var childNodes = Array.prototype.slice.call(fragEl.childNodes);
                childNodes.forEach(function (node) {
                    if (node.nodeType === 3) {
                        replaceTextNodeWithEmotes(node);
                    }
                });
            });
            var savedHtml = extractMessageOnlyHtml(msgEl);
            if (savedHtml && !msgEl.__tp9DeletedRestored) {
                msgEl.__tp9OrigBodyHtml = savedHtml;
            }
            updateMessageOnlyEmotesState(msgEl);
        }
    }

    function rebuildBttvEmoteMap() {
        bttvEmoteMap.clear();
        bttvEmoteMapRevision++;
        var allowBttv = pageConfig.bttvEmotes !== false;
        var allowStv = pageConfig.stvEmotes !== false;

        function addList(list) {
            for (var i = 0; i < list.length; i++) {
                var e = list[i];
                if (!e || !e.code) continue;
                if (e.source === 'BTTV' && !allowBttv) continue;
                if ((e.source === '7TV' || e.source === 'FFZ') && !allowStv) continue;
                bttvEmoteMap.set(e.code, e);
            }
        }
        addList(bttvGlobalEmotes);
        addList(bttvChannelEmotes);

        if (dashboard) {
            var badge = dashboard.querySelector('.tp9-emotes-status-count');
            if (badge) {
                var totalAvailable = bttvEmoteMap.size + twitchUnlockedEmoteMap.size;
                badge.textContent = totalAvailable + ' émotes';
            }
        }
        if (bttvEmoteMap.size > 0) {
            rescanExistingChatForEmotes();
        }
        if (typeof updateChatInputEmoteMirror === 'function') {
            updateChatInputEmoteMirror();
        }
        if (bttvPickerEl && bttvPickerEl.style.display === 'flex' && typeof renderEmotePickerGrid === 'function') {
            renderEmotePickerGrid();
        }
    }

    function fetchJsonSafe(url) {
        return fetch(url, { credentials: 'omit' })
            .then(function (r) { return r.ok ? r.json() : null; })
            .catch(function () { return null; });
    }

    function buildTwitchEmoteObj(rawEm, opts) {
        if (!rawEm) return null;
        var id = String(rawEm.id || '');
        var code = String(rawEm.token || rawEm.code || '');
        if (!id || !code) return null;
        var o = opts || {};
        return {
            id: id,
            setID: rawEm.setID ? String(rawEm.setID) : '',
            code: code,
            url1x: 'https://static-cdn.jtvnw.net/emoticons/v2/' + encodeURIComponent(id) + '/default/dark/1.0',
            url3x: 'https://static-cdn.jtvnw.net/emoticons/v2/' + encodeURIComponent(id) + '/default/dark/3.0',
            source: 'Twitch',
            subSource: o.subSource || 'de Twitch Global',
            isChannel: !!o.isChannel,
            animated: rawEm.assetType === 'ANIMATED',
            locked: !!o.locked,
            tierLabel: o.tierLabel || '',
            zeroWidth: false
        };
    }

    function reconcileTwitchEmoteState() {
        twitchUnlockedEmoteMap.clear();
        var curLogin = (bttvCurrentChannel || '').toLowerCase();

        // 1. Déverrouille sur la chaîne courante toute émote possédée dans currentUser.emoteSets
        // et fusionne les éventuelles émotes possédées supplémentaires (ex: paliers Bits débloqués)
        var chById = new Map();
        for (var i = 0; i < twitchChannelEmotes.length; i++) {
            var ce = twitchChannelEmotes[i];
            if (ce.id && (twitchUserOwnedEmoteIds.has(ce.id) || (ce.setID && twitchUserOwnedSetIds.has(ce.setID)))) {
                ce.locked = false;
            }
            if (ce.id) chById.set(ce.id, ce);
        }

        twitchSubscribedSections = [];
        for (var s = 0; s < twitchRawUserChannelSets.length; s++) {
            var sec = twitchRawUserChannelSets[s];
            if (!sec || !sec.items || !sec.items.length) continue;
            if (curLogin && sec.login === curLogin) {
                if (!twitchChannelMeta.avatar && sec.avatar) twitchChannelMeta.avatar = sec.avatar;
                if (!twitchChannelMeta.displayName && sec.displayName) twitchChannelMeta.displayName = sec.displayName;
                for (var k = 0; k < sec.items.length; k++) {
                    var ownEm = sec.items[k];
                    if (ownEm.id && chById.has(ownEm.id)) {
                        chById.get(ownEm.id).locked = false;
                    } else if (ownEm.id) {
                        var extraCopy = Object.assign({}, ownEm, { locked: false, isChannel: true });
                        twitchChannelEmotes.push(extraCopy);
                        chById.set(extraCopy.id, extraCopy);
                    }
                }
            } else {
                twitchSubscribedSections.push(sec);
            }
        }

        function registerUnlocked(list) {
            for (var idx = 0; idx < list.length; idx++) {
                var item = list[idx];
                if (item && item.code && !item.locked && !twitchUnlockedEmoteMap.has(item.code)) {
                    twitchUnlockedEmoteMap.set(item.code, item);
                }
            }
        }
        registerUnlocked(twitchChannelEmotes);
        for (var subIdx = 0; subIdx < twitchSubscribedSections.length; subIdx++) {
            registerUnlocked(twitchSubscribedSections[subIdx].items);
        }
        registerUnlocked(twitchUnlockedEmotes);
        registerUnlocked(twitchGlobalEmotes);

        if (dashboard) {
            var badge = dashboard.querySelector('.tp9-emotes-status-count');
            if (badge) {
                badge.textContent = (bttvEmoteMap.size + twitchUnlockedEmoteMap.size) + ' émotes';
            }
        }
        if (typeof updateChatInputEmoteMirror === 'function') {
            updateChatInputEmoteMirror();
        }
        if (bttvPickerEl && bttvPickerEl.style.display === 'flex' && typeof renderEmotePickerGrid === 'function') {
            renderEmotePickerGrid();
        }
    }

    function sendTwitchEmoteGql(bodyObj) {
        if (typeof sendAuthenticatedTwitchGql === 'function') {
            return sendAuthenticatedTwitchGql(bodyObj);
        }
        return fetch('https://gql.twitch.tv/gql', {
            method: 'POST',
            headers: {
                'Client-ID': 'kimne78kx3ncx6brgo4mv6wki5h1ko',
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(bodyObj)
        }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
    }

    function loadTwitchGlobalAndUserEmotes(forceAuthRetry) {
        var hasAuthNow = Boolean(typeof getTwitchAuthHeaderFallback === 'function' && getTwitchAuthHeaderFallback());
        if (twitchGlobalsLoaded && !(forceAuthRetry && hasAuthNow && !twitchUserEmotesAuthUsed)) {
            return;
        }
        twitchGlobalsLoaded = true;
        if (hasAuthNow) {
            twitchUserEmotesAuthUsed = true;
        }

        // Restauration instantanée depuis sessionStorage au F5
        if (!forceAuthRetry) {
            try {
                var rawGlob = sessionStorage.getItem('tp9_twitch_glob_v1');
                if (rawGlob) {
                    var parsedGlob = JSON.parse(rawGlob);
                    if (parsedGlob && Array.isArray(parsedGlob.items) && parsedGlob.items.length) {
                        twitchGlobalEmotes = parsedGlob.items;
                    }
                }
                var rawUser = sessionStorage.getItem('tp9_twitch_user_v1');
                if (rawUser) {
                    var parsedUser = JSON.parse(rawUser);
                    if (parsedUser && Array.isArray(parsedUser.ownedIds)) {
                        parsedUser.ownedIds.forEach(function (id) { twitchUserOwnedEmoteIds.add(id); });
                        (parsedUser.ownedSets || []).forEach(function (sid) { twitchUserOwnedSetIds.add(sid); });
                        twitchRawUserChannelSets = Array.isArray(parsedUser.channelSets) ? parsedUser.channelSets : [];
                        twitchUnlockedEmotes = Array.isArray(parsedUser.unlocked) ? parsedUser.unlocked : [];
                    }
                }
                if (twitchGlobalEmotes.length) {
                    reconcileTwitchEmoteState();
                }
            } catch (e) {}
        }

        sendTwitchEmoteGql({
            query: 'query{emoteSet(id:"0"){id emotes{id token setID assetType}}currentUser{id emoteSets{id owner{id login displayName profileImageURL(width:70)}emotes{id token setID assetType}}}}'
        }).then(function (res) {
            var data = res && res.data;
            var globRaw = data && data.emoteSet && Array.isArray(data.emoteSet.emotes) ? data.emoteSet.emotes : null;
            var userSets = data && data.currentUser && Array.isArray(data.currentUser.emoteSets) ? data.currentUser.emoteSets : null;

            var finishWithGlobals = function (globItems) {
                if (globItems && globItems.length) {
                    twitchGlobalEmotes = globItems;
                    try {
                        sessionStorage.setItem('tp9_twitch_glob_v1', JSON.stringify({ ts: Date.now(), items: globItems }));
                    } catch (e) {}
                }
                var globalIds = new Set();
                twitchGlobalEmotes.forEach(function (ge) { if (ge.id) globalIds.add(ge.id); });

                if (userSets) {
                    twitchUserEmotesAuthUsed = true;
                    var byOwner = new Map();
                    var unlockedList = [];
                    var seenUnlocked = new Set();
                    userSets.forEach(function (setObj) {
                        if (!setObj || !Array.isArray(setObj.emotes)) return;
                        var sid = String(setObj.id || '');
                        if (sid) twitchUserOwnedSetIds.add(sid);
                        setObj.emotes.forEach(function (em) {
                            if (em && em.id) twitchUserOwnedEmoteIds.add(String(em.id));
                        });
                        if (sid === '0') return;
                        if (setObj.owner && setObj.owner.login) {
                            var oLogin = String(setObj.owner.login).toLowerCase();
                            var oName = setObj.owner.displayName || setObj.owner.login;
                            var oAvatar = setObj.owner.profileImageURL || '';
                            if (!byOwner.has(oLogin)) {
                                byOwner.set(oLogin, {
                                    id: 'tw_sub_' + oLogin,
                                    login: oLogin,
                                    displayName: oName,
                                    avatar: oAvatar,
                                    seen: new Set(),
                                    items: []
                                });
                            }
                            var bucket = byOwner.get(oLogin);
                            if (!bucket.avatar && oAvatar) bucket.avatar = oAvatar;
                            setObj.emotes.forEach(function (em) {
                                var built = buildTwitchEmoteObj(em, {
                                    subSource: 'de ' + oName,
                                    isChannel: false,
                                    locked: false
                                });
                                if (built && !bucket.seen.has(built.id)) {
                                    bucket.seen.add(built.id);
                                    bucket.items.push(built);
                                }
                            });
                        } else {
                            setObj.emotes.forEach(function (em) {
                                var builtU = buildTwitchEmoteObj(em, {
                                    subSource: 'Débloquée Twitch',
                                    isChannel: false,
                                    locked: false
                                });
                                if (builtU && !globalIds.has(builtU.id) && !seenUnlocked.has(builtU.id)) {
                                    seenUnlocked.add(builtU.id);
                                    unlockedList.push(builtU);
                                }
                            });
                        }
                    });
                    twitchRawUserChannelSets = Array.from(byOwner.values()).map(function (b) {
                        return { id: b.id, login: b.login, displayName: b.displayName, avatar: b.avatar, items: b.items };
                    });
                    twitchUnlockedEmotes = unlockedList;
                    try {
                        sessionStorage.setItem('tp9_twitch_user_v1', JSON.stringify({
                            ts: Date.now(),
                            ownedIds: Array.from(twitchUserOwnedEmoteIds),
                            ownedSets: Array.from(twitchUserOwnedSetIds),
                            channelSets: twitchRawUserChannelSets,
                            unlocked: twitchUnlockedEmotes
                        }));
                    } catch (e2) {}
                }
                reconcileTwitchEmoteState();
            };

            if (globRaw && globRaw.length) {
                var mappedGlob = [];
                globRaw.forEach(function (em) {
                    var b = buildTwitchEmoteObj(em, { subSource: 'de Twitch Global', isChannel: false, locked: false });
                    if (b) mappedGlob.push(b);
                });
                finishWithGlobals(mappedGlob);
            } else if (!twitchGlobalEmotes.length) {
                fetchJsonSafe('https://api.ivr.fi/v2/twitch/emotes/sets?set_id=0').then(function (ivrArr) {
                    var list = ivrArr && ivrArr[0] && Array.isArray(ivrArr[0].emoteList) ? ivrArr[0].emoteList : [];
                    var mapped = [];
                    list.forEach(function (em) {
                        var b = buildTwitchEmoteObj(em, { subSource: 'de Twitch Global', isChannel: false, locked: false });
                        if (b) mapped.push(b);
                    });
                    finishWithGlobals(mapped);
                });
            } else {
                finishWithGlobals(null);
            }
        });
    }

    function loadBttvGlobalEmotes() {
        loadTwitchGlobalAndUserEmotes(false);
        if (bttvGlobalsLoaded) return;
        bttvGlobalsLoaded = true;

        // 0. Restauration instantanée (0 ms) depuis sessionStorage au refresh F5
        try {
            var rawCache = sessionStorage.getItem('tp9_emotes_global_v1');
            if (rawCache) {
                var parsed = JSON.parse(rawCache);
                if (parsed && Array.isArray(parsed.items) && parsed.items.length) {
                    bttvGlobalEmotes = parsed.items;
                    rebuildBttvEmoteMap();
                    if (parsed.ts && (Date.now() - parsed.ts) < 30 * 60 * 1000) {
                        return;
                    }
                }
            }
        } catch (e) {}

        var collected = [];

        // 1. BetterTTV Global
        var p1 = fetchJsonSafe('https://api.betterttv.net/3/cached/emotes/global').then(function (data) {
            if (!Array.isArray(data)) return;
            data.forEach(function (em) {
                if (!em || !em.code || !em.id) return;
                collected.push({
                    code: em.code,
                    url1x: 'https://cdn.betterttv.net/emote/' + em.id + '/1x.webp',
                    url3x: 'https://cdn.betterttv.net/emote/' + em.id + '/3x.webp',
                    source: 'BTTV',
                    isChannel: false,
                    animated: !!(em.animated || em.imageType === 'gif'),
                    zeroWidth: !!(em.modifier || BTTV_ZERO_WIDTH_CODES[em.code])
                });
            });
        });

        // 2. 7TV Global
        var p2 = fetchJsonSafe('https://7tv.io/v3/emote-sets/global').then(function (data) {
            if (!data || !Array.isArray(data.emotes)) return;
            data.emotes.forEach(function (em) {
                if (!em || !em.name || !em.id) return;
                var host = (em.data && em.data.host && em.data.host.url)
                    ? ('https:' + em.data.host.url)
                    : ('https://cdn.7tv.app/emote/' + em.id);
                var isZw = !!(((em.flags || 0) & 1) === 1 || (em.data && ((em.data.flags || 0) & 256) === 256));
                collected.push({
                    code: em.name,
                    url1x: host + '/1x.webp',
                    url3x: host + '/3x.webp',
                    source: '7TV',
                    isChannel: false,
                    animated: !!(em.data && em.data.animated),
                    zeroWidth: isZw
                });
            });
        });

        // 3. FrankerFaceZ Global
        var p3 = fetchJsonSafe('https://api.frankerfacez.com/v1/set/global').then(function (data) {
            if (!data || !data.sets) return;
            Object.keys(data.sets).forEach(function (setId) {
                var setObj = data.sets[setId];
                if (!setObj || !Array.isArray(setObj.emoticons)) return;
                setObj.emoticons.forEach(function (em) {
                    if (!em || !em.name || !em.urls) return;
                    var u1 = em.urls['1'] || em.urls['2'];
                    var u3 = em.urls['4'] || em.urls['2'] || u1;
                    if (!u1) return;
                    if (u1.indexOf('//') === 0) u1 = 'https:' + u1;
                    if (u3.indexOf('//') === 0) u3 = 'https:' + u3;
                    collected.push({
                        code: em.name,
                        url1x: u1,
                        url3x: u3,
                        source: 'FFZ',
                        isChannel: false,
                        animated: !!em.animated,
                        zeroWidth: !!em.modifier
                    });
                });
            });
        });

        Promise.all([p1, p2, p3]).then(function () {
            if (collected.length) {
                bttvGlobalEmotes = collected;
                rebuildBttvEmoteMap();
                try {
                    sessionStorage.setItem('tp9_emotes_global_v1', JSON.stringify({ ts: Date.now(), items: collected }));
                } catch (e) {}
            }
        });
    }

    function resolveTwitchChannelId(login) {
        // Lance en parallèle GQL Twitch (ID + avatar + émotes natives du streamer + état follow/sub), FFZ et IVR (paliers Bits / secours)
        var pGql = sendTwitchEmoteGql({
            query: 'query($login:String!){user(login:$login){id login displayName profileImageURL(width:70) channel{localEmoteSets{id emotes{id token setID assetType}}} subscriptionProducts{id tier emotes{id token setID assetType}} self{subscriptionBenefit{tier} follower{followedAt}}}}',
            variables: { login: login }
        }).then(function (gql) {
            return gql && gql.data && gql.data.user ? gql.data.user : null;
        }).catch(function () { return null; });

        var pFfz = fetchJsonSafe('https://api.frankerfacez.com/v1/room/' + encodeURIComponent(login));
        var pIvr = fetchJsonSafe('https://api.ivr.fi/v2/twitch/emotes/channel/' + encodeURIComponent(login));

        return Promise.all([pGql, pFfz, pIvr]).then(function (arr) {
            var gqlUser = arr[0];
            var ffzData = arr[1];
            var ivrData = arr[2];
            var gqlId = gqlUser && gqlUser.id ? String(gqlUser.id) : null;
            var ffzId = ffzData && ffzData.room && ffzData.room.twitch_id ? String(ffzData.room.twitch_id) : null;
            return { twitchId: gqlId || ffzId, gqlUser: gqlUser, ffzData: ffzData, ivrData: ivrData };
        });
    }

    function loadBttvChannelEmotes(channel) {
        var login = (channel || '').trim().toLowerCase();
        if (!login) {
            bttvCurrentChannel = null;
            bttvChannelEmotes = [];
            twitchChannelEmotes = [];
            twitchChannelMeta = { login: '', displayName: '', avatar: '' };
            rebuildBttvEmoteMap();
            reconcileTwitchEmoteState();
            return;
        }
        bttvCurrentChannel = login;
        if (!twitchGlobalsLoaded || (!twitchUserEmotesAuthUsed && typeof getTwitchAuthHeaderFallback === 'function' && getTwitchAuthHeaderFallback())) {
            loadTwitchGlobalAndUserEmotes(true);
        }

        // 0. Restauration instantanée (0 ms) depuis sessionStorage au refresh F5,
        // ou purge immédiate des émotes de la chaîne précédente lors d'un changement de stream
        var cacheKey = 'tp9_emotes_ch_' + login;
        var twCacheKey = 'tp9_tw_emotes_ch_' + login;
        var restoredFromCache = false;
        try {
            var rawChCache = sessionStorage.getItem(cacheKey);
            if (rawChCache) {
                var parsedCh = JSON.parse(rawChCache);
                if (parsedCh && Array.isArray(parsedCh.items)) {
                    bttvChannelEmotes = parsedCh.items;
                    restoredFromCache = true;
                    rebuildBttvEmoteMap();
                }
            }
            var rawTwChCache = sessionStorage.getItem(twCacheKey);
            if (rawTwChCache) {
                var parsedTwCh = JSON.parse(rawTwChCache);
                if (parsedTwCh && Array.isArray(parsedTwCh.items)) {
                    twitchChannelEmotes = parsedTwCh.items;
                    twitchChannelMeta = parsedTwCh.meta || { login: login, displayName: login, avatar: '' };
                    reconcileTwitchEmoteState();
                } else {
                    twitchChannelEmotes = [];
                    twitchChannelMeta = { login: login, displayName: login, avatar: '' };
                }
            } else {
                twitchChannelEmotes = [];
                twitchChannelMeta = { login: login, displayName: login, avatar: '' };
                reconcileTwitchEmoteState();
            }
        } catch (e) {}
        if (!restoredFromCache && bttvChannelEmotes.length > 0) {
            bttvChannelEmotes = [];
            rebuildBttvEmoteMap();
        }

        resolveTwitchChannelId(login).then(function (info) {
            if (bttvCurrentChannel !== login) return;

            // Extraction complète des émotes Twitch natives du streamer (Follower + Abonnés Tier 1/2/3 + Bits)
            var gqlUser = info.gqlUser;
            var ivrData = info.ivrData;
            var dispName = (gqlUser && gqlUser.displayName) || login;
            var avatarUrl = (gqlUser && gqlUser.profileImageURL) || (info.ffzData && info.ffzData.room && info.ffzData.room.moderator_badge) || '';
            twitchChannelMeta = { login: login, displayName: dispName, avatar: avatarUrl };

            var isBroadcasterSelf = Boolean(bttvDetectedUserLogin && bttvDetectedUserLogin.toLowerCase() === login);
            var domFollows = Boolean(document.querySelector('[data-a-target="unfollow-button"]'));
            var gqlFollows = Boolean(gqlUser && gqlUser.self && gqlUser.self.follower);
            var userSubTier = 0;
            if (isBroadcasterSelf) {
                userSubTier = 3000;
            } else if (gqlUser && gqlUser.self && gqlUser.self.subscriptionBenefit && gqlUser.self.subscriptionBenefit.tier) {
                userSubTier = parseInt(gqlUser.self.subscriptionBenefit.tier, 10) || 1000;
            }
            var hasAuth = Boolean(typeof getTwitchAuthHeaderFallback === 'function' && getTwitchAuthHeaderFallback());
            var followerUnlocked = isBroadcasterSelf || gqlFollows || domFollows || userSubTier > 0;

            var nativeCollected = [];
            var seenNativeIds = new Set();
            function pushNative(rawEm, opts) {
                var built = buildTwitchEmoteObj(rawEm, opts);
                if (!built || seenNativeIds.has(built.id)) return;
                if (twitchUserOwnedEmoteIds.has(built.id) || (built.setID && twitchUserOwnedSetIds.has(built.setID))) {
                    built.locked = false;
                }
                seenNativeIds.add(built.id);
                nativeCollected.push(built);
            }

            // 1) Follower emotes (GQL localEmoteSets ou IVR localEmotes)
            var localSets = (gqlUser && gqlUser.channel && Array.isArray(gqlUser.channel.localEmoteSets))
                ? gqlUser.channel.localEmoteSets
                : (ivrData && Array.isArray(ivrData.localEmotes) ? ivrData.localEmotes : []);
            localSets.forEach(function (ls) {
                if (!ls || !Array.isArray(ls.emotes)) return;
                ls.emotes.forEach(function (em) {
                    pushNative(em, {
                        subSource: 'de ' + dispName + ' (Follower)',
                        isChannel: true,
                        locked: hasAuth ? !followerUnlocked : true,
                        tierLabel: 'Follower'
                    });
                });
            });

            // 2) Subscription Tier 1 / Tier 2 / Tier 3 emotes (GQL subscriptionProducts ou IVR subProducts)
            var subProds = (gqlUser && Array.isArray(gqlUser.subscriptionProducts) && gqlUser.subscriptionProducts.length)
                ? gqlUser.subscriptionProducts
                : (ivrData && Array.isArray(ivrData.subProducts) ? ivrData.subProducts : []);
            subProds.forEach(function (prod) {
                if (!prod || !Array.isArray(prod.emotes)) return;
                var tierNum = parseInt(prod.tier, 10) || 1000;
                var tierName = tierNum >= 3000 ? 'Sub Tier 3' : (tierNum >= 2000 ? 'Sub Tier 2' : 'Abonné');
                var isUnlockedTier = userSubTier >= tierNum;
                prod.emotes.forEach(function (em) {
                    pushNative(em, {
                        subSource: 'de ' + dispName,
                        isChannel: true,
                        locked: !isUnlockedTier,
                        tierLabel: tierName
                    });
                });
            });

            // 3) Bits tier emotes (IVR bitEmotes)
            if (ivrData && Array.isArray(ivrData.bitEmotes)) {
                ivrData.bitEmotes.forEach(function (em) {
                    pushNative(em, {
                        subSource: 'de ' + dispName + ' (Bits)',
                        isChannel: true,
                        locked: !isBroadcasterSelf,
                        tierLabel: 'Bits'
                    });
                });
            }

            twitchChannelEmotes = nativeCollected;
            reconcileTwitchEmoteState();
            try {
                sessionStorage.setItem(twCacheKey, JSON.stringify({
                    ts: Date.now(),
                    meta: twitchChannelMeta,
                    items: twitchChannelEmotes
                }));
            } catch (eTw) {}

            var collected = [];

            if (info.ffzData && info.ffzData.sets) {
                Object.keys(info.ffzData.sets).forEach(function (setId) {
                    var s = info.ffzData.sets[setId];
                    if (!s || !Array.isArray(s.emoticons)) return;
                    s.emoticons.forEach(function (em) {
                        if (!em || !em.name || !em.urls) return;
                        var u1 = em.urls['1'] || em.urls['2'];
                        var u3 = em.urls['4'] || em.urls['2'] || u1;
                        if (!u1) return;
                        if (u1.indexOf('//') === 0) u1 = 'https:' + u1;
                        if (u3.indexOf('//') === 0) u3 = 'https:' + u3;
                        collected.push({
                            code: em.name,
                            url1x: u1,
                            url3x: u3,
                            source: 'FFZ',
                            isChannel: true,
                            animated: !!em.animated,
                            zeroWidth: !!em.modifier
                        });
                    });
                });
            }

            if (!info.twitchId) {
                bttvChannelEmotes = collected;
                rebuildBttvEmoteMap();
                return;
            }

            var pBttv = fetchJsonSafe('https://api.betterttv.net/3/cached/users/twitch/' + info.twitchId).then(function (data) {
                if (!data) return;
                var all = [].concat(data.channelEmotes || [], data.sharedEmotes || []);
                all.forEach(function (em) {
                    if (!em || !em.code || !em.id) return;
                    collected.push({
                        code: em.code,
                        url1x: 'https://cdn.betterttv.net/emote/' + em.id + '/1x.webp',
                        url3x: 'https://cdn.betterttv.net/emote/' + em.id + '/3x.webp',
                        source: 'BTTV',
                        isChannel: true,
                        animated: !!(em.animated || em.imageType === 'gif'),
                        zeroWidth: !!(em.modifier || BTTV_ZERO_WIDTH_CODES[em.code])
                    });
                });
            });

            var p7tv = fetchJsonSafe('https://7tv.io/v3/users/twitch/' + info.twitchId).then(function (data) {
                var emotes = data && data.emote_set && Array.isArray(data.emote_set.emotes) ? data.emote_set.emotes : [];
                emotes.forEach(function (em) {
                    if (!em || !em.name || !em.id) return;
                    var host = (em.data && em.data.host && em.data.host.url)
                        ? ('https:' + em.data.host.url)
                        : ('https://cdn.7tv.app/emote/' + em.id);
                    var isZw = !!(((em.flags || 0) & 1) === 1 || (em.data && ((em.data.flags || 0) & 256) === 256));
                    collected.push({
                        code: em.name,
                        url1x: host + '/1x.webp',
                        url3x: host + '/3x.webp',
                        source: '7TV',
                        isChannel: true,
                        animated: !!(em.data && em.data.animated),
                        zeroWidth: isZw
                    });
                });
            });

            Promise.all([pBttv, p7tv]).then(function () {
                if (bttvCurrentChannel !== login) return;
                bttvChannelEmotes = collected;
                rebuildBttvEmoteMap();
                try {
                    sessionStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), items: collected }));
                } catch (e) {}
            });
        });
    }

    var UNICODE_EMOJI_DETECT_RE = /(?:\p{Extended_Pictographic}|\p{Emoji_Presentation}|[\u2600-\u27BF]|[\uD83C-\uDBFF][\uDC00-\uDFFF])/u;
    var UNICODE_EMOJI_STRIP_RE = /(?:\p{Extended_Pictographic}|\p{Emoji_Presentation}|\p{Emoji_Modifier}|[\u2600-\u27BF]|[\uD83C-\uDBFF][\uDC00-\uDFFF]|[\uFE00-\uFE0F\u200D\u20E3]|[\u{1F1E6}-\u{1F1FF}]|[\u{E0020}-\u{E007F}])/gu;

    function promoteEmoteScaleUrl(url) {
        if (!url || typeof url !== 'string') return '';
        var u = url.trim();
        if (!u) return '';
        if (/\/(?:1|2)\.0(\?|$)/.test(u)) {
            return u.replace(/\/(?:1|2)\.0(\?|$)/, '/3.0$1');
        }
        if (/([\/_])(?:1|2)x\.(webp|gif|png|avif)(\?|$)/i.test(u)) {
            return u.replace(/([\/_])(?:1|2)x\.(webp|gif|png|avif)(\?|$)/i, '$13x.$2$3');
        }
        if (/(cdn\.frankerfacez\.com\/emoticon\/\d+\/)(?:1|2)(\?|$)/i.test(u)) {
            return u.replace(/(cdn\.frankerfacez\.com\/emoticon\/\d+\/)(?:1|2)(\?|$)/i, '$14$2');
        }
        return u;
    }

    function resolveNativeEmoteBigUrl(curSrc, curSrcset) {
        var bestUrl = '';
        var bestScale = 0;
        if (curSrcset && typeof curSrcset === 'string') {
            var entries = curSrcset.split(',');
            for (var i = 0; i < entries.length; i++) {
                var part = entries[i].trim();
                if (!part) continue;
                var tokens = part.split(/\s+/);
                var candUrl = tokens[0] || '';
                if (!candUrl) continue;
                var scale = 1;
                if (tokens[1]) {
                    var sm = tokens[1].match(/^(\d+(?:\.\d+)?)x$/i);
                    if (sm) scale = parseFloat(sm[1]) || 1;
                }
                if (scale >= bestScale) {
                    bestScale = scale;
                    bestUrl = candUrl;
                }
            }
        }
        var base = bestUrl || curSrc || '';
        return promoteEmoteScaleUrl(base);
    }

    function restoreNativeEmoteImgOriginal(img) {
        if (!img || !img.hasAttribute || !img.hasAttribute('data-tp9-orig-src')) return;
        var origSrc = img.getAttribute('data-tp9-orig-src') || '';
        var origSrcset = img.getAttribute('data-tp9-orig-srcset') || '';
        if (origSrcset) {
            if (img.getAttribute('srcset') !== origSrcset) {
                img.setAttribute('srcset', origSrcset);
            }
        } else if (img.hasAttribute('srcset')) {
            img.removeAttribute('srcset');
        }
        if (origSrc && img.getAttribute('src') !== origSrc) {
            img.src = origSrc;
        }
        img.removeAttribute('data-tp9-orig-src');
        img.removeAttribute('data-tp9-orig-srcset');
    }

    function restoreAllBigEmoteSources() {
        if (typeof document === 'undefined' || !document.querySelectorAll) return;
        var upgraded = document.querySelectorAll('img[data-tp9-orig-src]');
        for (var i = 0; i < upgraded.length; i++) {
            restoreNativeEmoteImgOriginal(upgraded[i]);
        }
    }

    function updateMessageOnlyEmotesState(msgEl) {
        if (!msgEl || msgEl.nodeType !== 1) return false;
        var emoteImgs = msgEl.querySelectorAll(
            'img.tp9-emote, ' +
            '.chat-image__container img, ' +
            'img.chat-line__message--emote, ' +
            'img.chat-image, ' +
            '[data-a-target="emote-name"] img, ' +
            '[data-test-selector="emote-button"] img'
        );
        var hasEmoteImg = emoteImgs.length > 0;
        var bodyScope = msgEl.querySelector('[data-a-target="chat-line-message-body"]') || msgEl;
        var replyHdr = (bodyScope === msgEl && typeof findReplyHeaderElement === 'function')
            ? findReplyHeaderElement(msgEl)
            : null;
        var mentionSel = (typeof CHAT_MENTION_TOKEN_SEL === 'string' && CHAT_MENTION_TOKEN_SEL)
            ? CHAT_MENTION_TOKEN_SEL
            : '.chat-line__message-mention, .mention-fragment, [data-a-target="chat-message-mention"]';
        var textSel =
            '.text-fragment, [data-a-target="chat-message-text"], ' +
            mentionSel + ', ' +
            'a.link-fragment, [data-a-target="chat-message-link"], ' +
            '.tp9-uncensored-word';
        var textNodes = bodyScope.querySelectorAll(textSel);
        var rawText = '';
        for (var i = 0; i < textNodes.length; i++) {
            var tn = textNodes[i];
            if (!tn) continue;
            if (replyHdr && (tn === replyHdr || (replyHdr.contains && replyHdr.contains(tn)))) continue;
            if (tn.style && tn.style.display === 'none') continue;
            if (tn.closest && tn.closest(
                '.tp9-reply-header-nav, .chat-author__display-name, [data-a-target="chat-message-username"], ' +
                '.chat-line__username-container, .tp9-chat-ts-tag, .chat-line__timestamp, [data-a-target="chat-timestamp"], ' +
                '.tp9-bot-badge, .tp9-spam-badge, [hidden]'
            )) {
                continue;
            }
            if (tn.parentElement && tn.parentElement !== bodyScope && tn.parentElement.matches && tn.parentElement.matches(textSel)) {
                continue;
            }
            rawText += (tn.textContent || '');
        }
        var hasUnicodeEmoji = false;
        if (rawText) {
            try {
                hasUnicodeEmoji = UNICODE_EMOJI_DETECT_RE.test(rawText);
            } catch (e) {
                hasUnicodeEmoji = /[\u2600-\u27BF]|[\uD83C-\uDBFF][\uDC00-\uDFFF]/.test(rawText);
            }
        }
        var isOnlyEmotes = false;
        if (hasEmoteImg || hasUnicodeEmoji) {
            var stripped = rawText;
            try {
                stripped = stripped.replace(UNICODE_EMOJI_STRIP_RE, '');
            } catch (e) {
                stripped = stripped.replace(/[\u2600-\u27BF]|[\uD83C-\uDBFF][\uDC00-\uDFFF]|[\uFE00-\uFE0F\u200D\u20E3]/g, '');
            }
            stripped = stripped.replace(/[\s\u00A0\u200B-\u200D\uFEFF]+/g, '');
            if (!stripped) {
                isOnlyEmotes = true;
            }
        }
        msgEl.classList.toggle('tp9-msg-only-emotes', isOnlyEmotes);

        // Si le mode Émotes géantes est actif et que le message est 100 % émotes,
        // bascule les images d'émotes Twitch et BTTV/7TV vers leur version haute définition (3x/4x)
        // en forçant également srcset afin que React / DPR=1 ne retombe jamais sur la miniature 28x28 (1.0)
        var useBigHd = !scriptIsOff() && isOnlyEmotes && !!pageConfig.bigEmotes;
        for (var j = 0; j < emoteImgs.length; j++) {
            var img = emoteImgs[j];
            if (img.classList && img.classList.contains('tp9-emote')) {
                var code = img.getAttribute('data-tp9-emote-code');
                var em = code && bttvEmoteMap.get(code);
                if (em) {
                    var targetSrc = resolveEmoteDisplayUrl(em, useBigHd);
                    if (img.hasAttribute && img.hasAttribute('srcset')) {
                        img.removeAttribute('srcset');
                    }
                    if (targetSrc && img.getAttribute('src') !== targetSrc) {
                        img.src = targetSrc;
                    }
                }
            } else {
                var curSrc = img.getAttribute('src') || '';
                var curSrcset = img.getAttribute('srcset') || '';
                if (useBigHd) {
                    if ((curSrc || curSrcset) && !img.hasAttribute('data-tp9-orig-src')) {
                        img.setAttribute('data-tp9-orig-src', curSrc);
                        img.setAttribute('data-tp9-orig-srcset', curSrcset);
                    }
                    var origSrcRef = img.getAttribute('data-tp9-orig-src') || '';
                    var origSrcsetRef = img.getAttribute('data-tp9-orig-srcset') || '';
                    var hdUrl = resolveNativeEmoteBigUrl(
                        origSrcRef || curSrc,
                        origSrcsetRef || curSrcset
                    );
                    if (hdUrl) {
                        var hdSrcset = hdUrl + ' 1x, ' + hdUrl + ' 2x, ' + hdUrl + ' 4x';
                        if (img.getAttribute('data-tp9-emote-big') !== hdUrl) {
                            img.setAttribute('data-tp9-emote-big', hdUrl);
                        }
                        if (img.hasAttribute && img.hasAttribute('sizes')) {
                            img.removeAttribute('sizes');
                        }
                        if (img.getAttribute('srcset') !== hdSrcset) {
                            img.setAttribute('srcset', hdSrcset);
                        }
                        if (img.getAttribute('src') !== hdUrl) {
                            img.src = hdUrl;
                        }
                        if (!img.__tp9BigFallbackBound && typeof img.addEventListener === 'function') {
                            img.__tp9BigFallbackBound = true;
                            img.addEventListener('error', function () {
                                var selfImg = this;
                                if (selfImg && selfImg.hasAttribute && selfImg.hasAttribute('data-tp9-orig-src')) {
                                    var fbSrc = selfImg.getAttribute('data-tp9-orig-src') || '';
                                    if (fbSrc && selfImg.getAttribute('src') !== fbSrc) {
                                        restoreNativeEmoteImgOriginal(selfImg);
                                    }
                                }
                            });
                        }
                    }
                } else if (img.hasAttribute && img.hasAttribute('data-tp9-orig-src')) {
                    restoreNativeEmoteImgOriginal(img);
                }
            }
            if ((useBigHd || (img.classList && img.classList.contains('tp9-emote'))) && !img.__tp9LiveLoadBound && typeof img.addEventListener === 'function') {
                img.__tp9LiveLoadBound = true;
                img.addEventListener('load', function () {
                    if (!msgEl.isConnected || scriptIsOff()) return;
                    if (typeof resolveChatScroller === 'function' && typeof isChatScrollerNearLiveEdge === 'function' && typeof scheduleChatLiveEdgePin === 'function') {
                        var sc = resolveChatScroller(bttvObservedChatNode);
                        if (sc && isChatScrollerNearLiveEdge(sc, 95)) {
                            scheduleChatLiveEdgePin(sc);
                        }
                    }
                });
            }
        }
        return isOnlyEmotes;
    }

    function rgbToHsl(r, g, b) {
        r /= 255;
        g /= 255;
        b /= 255;
        var max = Math.max(r, g, b), min = Math.min(r, g, b);
        var h = 0, s = 0, l = (max + min) / 2;
        if (max !== min) {
            var d = max - min;
            s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
            switch (max) {
                case r: h = (g - b) / d + (g < b ? 6 : 0); break;
                case g: h = (b - r) / d + 2; break;
                case b: h = (r - g) / d + 4; break;
            }
            h /= 6;
        }
        return [h * 360, s, l];
    }

    function hslToRgbArray(h, s, l) {
        h = ((h % 360) + 360) % 360 / 360;
        var r, g, b;
        if (s === 0) {
            r = g = b = l;
        } else {
            var hue2rgb = function (p, q, t) {
                if (t < 0) t += 1;
                if (t > 1) t -= 1;
                if (t < 1 / 6) return p + (q - p) * 6 * t;
                if (t < 1 / 2) return q;
                if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
                return p;
            };
            var q = l < 0.5 ? l * (1 + s) : l + s - l * s;
            var p = 2 * l - q;
            r = hue2rgb(p, q, h + 1 / 3);
            g = hue2rgb(p, q, h);
            b = hue2rgb(p, q, h - 1 / 3);
        }
        return [
            Math.round(Math.min(Math.max(0, r * 255), 255)),
            Math.round(Math.min(Math.max(0, g * 255), 255)),
            Math.round(Math.min(Math.max(0, b * 255), 255))
        ];
    }

    function hslToRgbString(h, s, l) {
        var rgb = hslToRgbArray(h, s, l);
        return 'rgb(' + rgb[0] + ', ' + rgb[1] + ', ' + rgb[2] + ')';
    }

    function parseCssColorToRgb(colorStr) {
        if (!colorStr || typeof colorStr !== 'string') return null;
        var s = colorStr.trim();
        var m = s.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
        if (m) {
            return [parseInt(m[1], 10), parseInt(m[2], 10), parseInt(m[3], 10)];
        }
        var hx = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
        if (hx) {
            var h = hx[1];
            if (h.length === 3) {
                h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
            }
            return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
        }
        return null;
    }

    function isTwitchChatDarkMode(refEl) {
        try {
            var root = document.documentElement;
            if (root && root.classList) {
                if (root.classList.contains('tw-root--theme-light')) return false;
                if (root.classList.contains('tw-root--theme-dark')) return true;
            }
            if (typeof resolveInputContainerBackground === 'function') {
                var bgRgb = parseCssColorToRgb(resolveInputContainerBackground(refEl || document.body));
                if (bgRgb) {
                    var bgYiq = (bgRgb[0] * 299 + bgRgb[1] * 587 + bgRgb[2] * 114) / 1000;
                    return bgYiq < 128;
                }
            }
        } catch (e) {}
        return true;
    }

    // Algorithme exact de BetterTTV (src/utils/colors.js : calculateColor) :
    // n'éclaircit (ou n'assombrit en thème clair) que les couleurs dont la luminance YIQ est insuffisante (< 128 sur fond sombre),
    // par pas progressifs de 10 % en luminosité HSL sans jamais altérer la saturation ni décolorer les pseudos déjà lisibles.
    var bttvReadableColorCache = new Map();

    function bttvRgbToHsl01(r, g, b) {
        r /= 255;
        g /= 255;
        b /= 255;
        var max = Math.max(r, g, b);
        var min = Math.min(r, g, b);
        var l = Math.min(Math.max(0, (max + min) / 2), 1);
        var d = Math.min(Math.max(0, max - min), 1);
        if (d === 0) return [0, 0, l];
        var h = 0;
        switch (max) {
            case r: h = Math.min(Math.max(0, (g - b) / d + (g < b ? 6 : 0)), 6); break;
            case g: h = Math.min(Math.max(0, (b - r) / d + 2), 6); break;
            case b: h = Math.min(Math.max(0, (r - g) / d + 4), 6); break;
        }
        h /= 6;
        var s = l > 0.5 ? d / (2 * (1 - l)) : d / (2 * l);
        return [h, Math.min(Math.max(0, s), 1), l];
    }

    function bttvHsl01ToRgb(h, s, l) {
        if (s === 0) {
            var v = Math.round(Math.min(Math.max(0, 255 * l), 255));
            return [v, v, v];
        }
        var hueToRgb = function (pp, qq, t) {
            if (t < 0) t += 1;
            if (t > 1) t -= 1;
            if (t < 1 / 6) return pp + (qq - pp) * 6 * t;
            if (t < 1 / 2) return qq;
            if (t < 2 / 3) return pp + (qq - pp) * (2 / 3 - t) * 6;
            return pp;
        };
        var q = l < 0.5 ? l * (1 + s) : l + s - l * s;
        var p = 2 * l - q;
        return [
            Math.round(Math.min(Math.max(0, 255 * hueToRgb(p, q, h + 1 / 3)), 255)),
            Math.round(Math.min(Math.max(0, 255 * hueToRgb(p, q, h)), 255)),
            Math.round(Math.min(Math.max(0, 255 * hueToRgb(p, q, h - 1 / 3)), 255))
        ];
    }

    function calculateBetterTtvReadableRgb(r, g, b, darkenedMode) {
        var cacheKey = r + ',' + g + ',' + b + ':' + (darkenedMode ? '1' : '0');
        if (bttvReadableColorCache.has(cacheKey)) {
            return bttvReadableColorCache.get(cacheKey);
        }
        var curR = r;
        var curG = g;
        var curB = b;
        var adjusted = false;
        for (var step = 20; step >= 0; step--) {
            var yiq = (curR * 299 + curG * 587 + curB * 114) / 1000;
            var bgColor = yiq >= 128 ? 'dark' : 'light';
            if ((bgColor === 'dark' && darkenedMode) || (bgColor === 'light' && !darkenedMode)) {
                break;
            }
            adjusted = true;
            var light = bgColor === 'light';
            var factor = light ? 0.1 : -0.1;
            var hsl = bttvRgbToHsl01(curR, curG, curB);
            var nextL = light ? (1 - (1 - factor) * (1 - hsl[2])) : ((1 + factor) * hsl[2]);
            nextL = Math.min(Math.max(0, nextL), 1);
            var nextRgb = bttvHsl01ToRgb(hsl[0], hsl[1], nextL);
            curR = nextRgb[0];
            curG = nextRgb[1];
            curB = nextRgb[2];
        }
        var out = adjusted ? ('rgb(' + curR + ', ' + curG + ', ' + curB + ')') : null;
        bttvReadableColorCache.set(cacheKey, out);
        if (bttvReadableColorCache.size > 1000) {
            var firstKey = bttvReadableColorCache.keys().next().value;
            if (firstKey !== undefined) bttvReadableColorCache.delete(firstKey);
        }
        return out;
    }

    function restoreAllReadableUsernameColors() {
        var nodes = document.querySelectorAll('[data-tp9-orig-color]');
        for (var i = 0; i < nodes.length; i++) {
            var el = nodes[i];
            if (el.__tp9ColorBrightened) {
                el.__tp9ColorBrightened = false;
                var orig = el.getAttribute('data-tp9-orig-color') || '';
                if (orig) el.style.setProperty('color', orig);
            }
        }
    }

    function syncUsernameReadableColor(msgEl) {
        if (!msgEl || msgEl.nodeType !== 1) return;
        var authorEls = msgEl.querySelectorAll(
            '.chat-author__display-name, ' +
            '[data-a-target="chat-message-username"], ' +
            '.chat-line__username'
        );
        if (!authorEls.length) return;
        var enabled = !scriptIsOff() && pageConfig.readableColors !== false;
        var darkenedMode = enabled ? isTwitchChatDarkMode(msgEl) : true;

        for (var i = 0; i < authorEls.length; i++) {
            var el = authorEls[i];
            if (!el.hasAttribute('data-tp9-orig-color')) {
                var inlineColor = (el.style && el.style.getPropertyValue('color')) || '';
                if (!parseCssColorToRgb(inlineColor)) {
                    try {
                        inlineColor = window.getComputedStyle(el).color || '';
                    } catch (e) {}
                }
                if (inlineColor) {
                    el.setAttribute('data-tp9-orig-color', inlineColor);
                }
            }
            var origColor = el.getAttribute('data-tp9-orig-color') || '';
            if (!origColor) continue;

            if (!enabled) {
                if (el.__tp9ColorBrightened) {
                    el.__tp9ColorBrightened = false;
                    el.style.setProperty('color', origColor);
                }
                continue;
            }

            var rgb = parseCssColorToRgb(origColor);
            if (!rgb) continue;

            var adjustedRgb = calculateBetterTtvReadableRgb(rgb[0], rgb[1], rgb[2], darkenedMode);
            if (adjustedRgb) {
                el.style.setProperty('color', adjustedRgb, 'important');
                el.__tp9ColorBrightened = true;
            } else if (el.__tp9ColorBrightened) {
                el.__tp9ColorBrightened = false;
                el.style.setProperty('color', origColor);
            }
        }
    }

    function replaceTextNodeWithEmotes(textNode) {
        var text = textNode.nodeValue;
        if (!text || !text.trim() || !bttvEmoteMap.size) return false;
        var parts = text.split(/(\s+)/);
        var hasMatch = false;
        for (var i = 0; i < parts.length; i++) {
            if (bttvEmoteMap.has(parts[i])) {
                hasMatch = true;
                break;
            }
        }
        if (!hasMatch) return false;

        var frag = document.createDocumentFragment();
        var lastEmoteImg = null;
        var lastEmoteWrap = null;

        var parentIsBigMsg = Boolean(
            !scriptIsOff() &&
            pageConfig.bigEmotes &&
            textNode.parentElement &&
            textNode.parentElement.closest &&
            textNode.parentElement.closest('.tp9-msg-only-emotes')
        );

        for (var j = 0; j < parts.length; j++) {
            var tok = parts[j];
            var em = bttvEmoteMap.get(tok);
            if (em) {
                var img = document.createElement('img');
                img.className = 'tp9-emote';
                var u1 = resolveEmoteDisplayUrl(em, false);
                var u3 = resolveEmoteDisplayUrl(em, true);
                img.src = parentIsBigMsg ? (u3 || u1) : u1;
                if (u1 !== em.url1x) {
                    img.onerror = (function (fallbackUrl) {
                        return function () {
                            this.onerror = null;
                            this.src = fallbackUrl;
                        };
                    })(em.url1x);
                }
                img.alt = em.code;
                img.setAttribute('data-tp9-emote-code', em.code);
                img.setAttribute('data-tp9-emote-src', em.source);
                img.setAttribute('data-tp9-emote-big', u3);

                if (em.zeroWidth && pageConfig.zeroWidthEmotes !== false && lastEmoteImg) {
                    img.classList.add('tp9-emote-zw');
                    if (!lastEmoteWrap) {
                        lastEmoteWrap = document.createElement('span');
                        lastEmoteWrap.className = 'tp9-zw-wrap';
                        if (lastEmoteImg.parentNode) {
                            lastEmoteImg.parentNode.replaceChild(lastEmoteWrap, lastEmoteImg);
                        }
                        lastEmoteWrap.appendChild(lastEmoteImg);
                    }
                    lastEmoteWrap.appendChild(img);
                } else {
                    frag.appendChild(img);
                    lastEmoteImg = img;
                    lastEmoteWrap = null;
                }
            } else if (tok) {
                if (tok.trim()) {
                    lastEmoteImg = null;
                    lastEmoteWrap = null;
                } else if (lastEmoteImg && j + 1 < parts.length) {
                    var nextEm = bttvEmoteMap.get(parts[j + 1]);
                    if (nextEm && nextEm.zeroWidth && pageConfig.zeroWidthEmotes !== false) {
                        continue;
                    }
                }
                frag.appendChild(document.createTextNode(tok));
            }
        }
        if (textNode.parentNode) {
            textNode.parentNode.replaceChild(frag, textNode);
        }
        return true;
    }

    function buildMessageSignature(msgEl) {
        var bodyEl = msgEl.querySelector('[data-a-target="chat-line-message-body"], .chat-line__message-container') || msgEl;
        var sig = '';
        var nodes = bodyEl.querySelectorAll('.text-fragment, [data-a-target="chat-message-text"], img.chat-image, img.tp9-emote');
        if (nodes.length) {
            nodes.forEach(function (n) {
                if (n.tagName === 'IMG') {
                    sig += ' :' + (n.getAttribute('alt') || '') + ': ';
                } else {
                    sig += ' ' + (n.textContent || '');
                }
            });
        } else {
            sig = bodyEl.textContent || '';
        }
        return sig.replace(/\s+/g, ' ').trim().toLowerCase();
    }

    function extractMessageOnlyHtml(msgEl) {
        if (!msgEl) return '';
        var explicitBody = msgEl.querySelector('[data-a-target="chat-line-message-body"]');
        if (explicitBody) return explicitBody.innerHTML;
        var frags = msgEl.querySelectorAll('.text-fragment, [data-a-target="chat-message-text"], .tp9-emote, .tp9-zw-wrap, .chat-image__container');
        if (frags.length) {
            var html = '';
            frags.forEach(function (f) {
                if (f.closest('.tp9-zw-wrap') && f !== f.closest('.tp9-zw-wrap')) return;
                html += f.outerHTML;
            });
            return html;
        }
        return '';
    }

    function checkAndRestoreDeletedMessage(msgEl) {
        if (!msgEl || pageConfig.showDeleted === false || !msgEl.__tp9OrigBodyHtml || msgEl.__tp9DeletedRestored) return;
        var deletedNotice = msgEl.querySelector(
            '.chat-line__message--deleted-notice, ' +
            '[data-a-target="chat-deleted-message-placeholder"], ' +
            '.chat-line__message--deleted'
        );
        if (deletedNotice) {
            msgEl.__tp9DeletedRestored = true;
            var span = document.createElement('span');
            span.className = 'tp9-msg-deleted-kept';
            span.innerHTML = msgEl.__tp9OrigBodyHtml;
            deletedNotice.replaceWith(span);
        }
    }

    function extractChatMessagePlainText(msgEl) {
        if (!msgEl) return '';
        var parts = [];
        var bodyRoot = msgEl.querySelector('[data-a-target="chat-line-message-body"]');
        if (bodyRoot) {
            var walkBodyPlain = function (node) {
                if (!node) return;
                if (node.nodeType === 3) {
                    parts.push(node.nodeValue || '');
                    return;
                }
                if (node.nodeType !== 1) return;
                if (node.classList && node.classList.contains('tp9-emote-zw')) return;
                if (node.tagName === 'IMG') {
                    parts.push(node.getAttribute('data-tp9-emote-code') || node.getAttribute('alt') || '');
                    return;
                }
                var ch = node.childNodes;
                for (var c = 0; c < ch.length; c++) {
                    walkBodyPlain(ch[c]);
                }
            };
            walkBodyPlain(bodyRoot);
            return parts.join(' ').replace(/\s+/g, ' ').trim();
        }
        var fallbackSel =
            '.text-fragment, [data-a-target="chat-message-text"], ' +
            (typeof CHAT_MENTION_TOKEN_SEL === 'string' ? CHAT_MENTION_TOKEN_SEL + ', ' : '') +
            'a.link-fragment, [data-a-target="chat-message-link"], ' +
            'img.tp9-emote, .chat-image__container img, img.chat-line__message--emote';
        var frags = msgEl.querySelectorAll(fallbackSel);
        if (frags.length) {
            for (var i = 0; i < frags.length; i++) {
                var f = frags[i];
                if (f.parentElement && f.parentElement !== msgEl && f.parentElement.matches && f.parentElement.matches(fallbackSel)) {
                    continue;
                }
                if (f.tagName === 'IMG') {
                    parts.push(f.getAttribute('data-tp9-emote-code') || f.getAttribute('alt') || '');
                } else {
                    parts.push(f.textContent || '');
                }
            }
            return parts.join(' ').replace(/\s+/g, ' ').trim();
        }
        var cloneTxt = (msgEl.textContent || '');
        var hdrSkip = msgEl.__tp9ReplyHdrEl || msgEl.querySelector('.tp9-reply-header-nav');
        if (hdrSkip && hdrSkip.textContent) {
            var hTxt = hdrSkip.textContent;
            var hPos = cloneTxt.indexOf(hTxt);
            if (hPos !== -1) {
                cloneTxt = cloneTxt.slice(0, hPos) + ' ' + cloneTxt.slice(hPos + hTxt.length);
            }
        }
        return cloneTxt.replace(/\s+/g, ' ').trim();
    }

    var CHAT_MENTION_TOKEN_SEL =
        '.chat-line__message-mention, ' +
        '.mention-fragment, ' +
        '[data-a-target="chat-message-mention"], ' +
        '[class*="mention-fragment" i], ' +
        '[class*="message-mention" i]';

    var CHAT_REPLY_HEADER_RE =
        /^(?:R[ée]pond(?:\s+[àa])?|Replying\s+to|En\s+r[ée]ponse\s+[àa])\s+@?([a-zA-Z0-9_\u00C0-\u024F]{2,35})(?:\s*:\s*([\s\S]*))?$/i;

    function syncReplyHeaderNativeTitles(replyHdrEl, suppress) {
        if (!replyHdrEl || replyHdrEl.nodeType !== 1) return;
        var nodes = [replyHdrEl];
        if (replyHdrEl.querySelectorAll) {
            var sub = replyHdrEl.querySelectorAll('[title], [data-tp9-orig-reply-title]');
            for (var i = 0; i < sub.length; i++) {
                nodes.push(sub[i]);
            }
        }
        for (var j = 0; j < nodes.length; j++) {
            var n = nodes[j];
            if (!n || !n.getAttribute) continue;
            var curTitle = n.getAttribute('title');
            if (curTitle && !n.hasAttribute('data-tp9-orig-reply-title')) {
                n.setAttribute('data-tp9-orig-reply-title', curTitle);
            }
            if (suppress) {
                if (curTitle !== null) {
                    n.removeAttribute('title');
                }
            } else {
                var saved = n.getAttribute('data-tp9-orig-reply-title');
                if (saved && curTitle === null) {
                    n.setAttribute('title', saved);
                }
            }
        }
    }

    function syncAllReplyHeaderNativeTitles() {
        if (typeof document === 'undefined' || !document.querySelectorAll) return;
        var suppress = !scriptIsOff() && pageConfig.replyThreadNav !== false;
        var hdrs = document.querySelectorAll('.tp9-reply-header-nav');
        for (var i = 0; i < hdrs.length; i++) {
            syncReplyHeaderNativeTitles(hdrs[i], suppress);
        }
    }

    function readReplyHeaderSavedTitle(replyHdrEl) {
        if (!replyHdrEl || !replyHdrEl.getAttribute) return '';
        var own = replyHdrEl.getAttribute('data-tp9-orig-reply-title') || replyHdrEl.getAttribute('title') || '';
        if (own) return own.replace(/\s+/g, ' ').trim();
        if (replyHdrEl.querySelector) {
            var sub = replyHdrEl.querySelector('[data-tp9-orig-reply-title], [title]');
            if (sub) {
                var st = sub.getAttribute('data-tp9-orig-reply-title') || sub.getAttribute('title') || '';
                return st.replace(/\s+/g, ' ').trim();
            }
        }
        return '';
    }

    function findReplyHeaderElement(msgEl) {
        if (!msgEl || msgEl.nodeType !== 1) return null;
        if (msgEl.__tp9ReplyHdrEl && msgEl.contains(msgEl.__tp9ReplyHdrEl)) {
            return msgEl.__tp9ReplyHdrEl;
        }
        var authorOrBody = msgEl.querySelector(
            '.chat-author__display-name, [data-a-target="chat-message-username"], [data-a-target="chat-line-message-body"]'
        );
        var explicit = msgEl.querySelector(
            '[data-a-target*="reply" i], [data-test-selector*="reply" i], [class*="message-reply" i], [class*="reply-line" i], ' +
            'p[title*="Répond" i], p[title*="Replying" i], span[title*="Répond" i], span[title*="Replying" i], ' +
            'p[data-tp9-orig-reply-title*="Répond" i], p[data-tp9-orig-reply-title*="Replying" i], ' +
            'span[data-tp9-orig-reply-title*="Répond" i], span[data-tp9-orig-reply-title*="Replying" i]'
        );
        if (explicit && (!authorOrBody || (!explicit.contains(authorOrBody) && !authorOrBody.contains(explicit)))) {
            var cur = explicit;
            while (
                cur.parentElement &&
                cur.parentElement !== msgEl &&
                (!authorOrBody || !cur.parentElement.contains(authorOrBody)) &&
                !(cur.parentElement.classList && cur.parentElement.classList.contains('tp9-chat-ts-tag'))
            ) {
                cur = cur.parentElement;
            }
            msgEl.__tp9ReplyHdrEl = cur;
            return cur;
        }

        // Parcours rapide O(1) des frères précédant le bloc auteur/message
        var spine = authorOrBody;
        while (spine && spine !== msgEl) {
            var prev = spine.previousElementSibling;
            while (prev) {
                if (!prev.classList || (!prev.classList.contains('tp9-chat-ts-tag') && !prev.classList.contains('tp9-bot-badge'))) {
                    var savedT = readReplyHeaderSavedTitle(prev);
                    var textT = (prev.textContent || '').replace(/\s+/g, ' ').trim();
                    if ((savedT && CHAT_REPLY_HEADER_RE.test(savedT)) || (textT && CHAT_REPLY_HEADER_RE.test(textT))) {
                        msgEl.__tp9ReplyHdrEl = prev;
                        return prev;
                    }
                }
                prev = prev.previousElementSibling;
            }
            spine = spine.parentElement;
        }
        return null;
    }

    function extractChatMsgMetaFromFiber(msgEl) {
        if (!msgEl || typeof msgEl !== 'object') return null;
        var fiber = null;
        try {
            var keys = Object.keys(msgEl);
            for (var i = 0; i < keys.length; i++) {
                var k = keys[i];
                if (k.indexOf('__reactFiber$') === 0 || k.indexOf('__reactInternalInstance$') === 0) {
                    fiber = msgEl[k];
                    break;
                }
            }
            if (!fiber) {
                for (var pIdx = 0; pIdx < keys.length; pIdx++) {
                    if (keys[pIdx].indexOf('__reactProps$') === 0 && msgEl[keys[pIdx]]) {
                        fiber = { memoizedProps: msgEl[keys[pIdx]], return: null, child: null };
                        break;
                    }
                }
            }
        } catch (e) {}
        if (!fiber) return null;

        var readMsgObj = function (f) {
            if (!f) return null;
            var mp = f.memoizedProps || f.pendingProps;
            var cand = (mp && (mp.message || mp.msg)) || (f.stateNode && f.stateNode.props && f.stateNode.props.message) || null;
            if (cand && typeof cand === 'object' && (cand.id || cand.msgid || cand.reply || cand.user)) {
                return cand;
            }
            if (mp && typeof mp === 'object' && mp.reply && typeof mp.reply === 'object') {
                return mp;
            }
            return null;
        };

        var found = null;
        var cur = fiber;
        for (var up = 0; up < 8 && cur; up++) {
            found = readMsgObj(cur);
            if (found) break;
            cur = cur.return;
        }
        if (!found && fiber.child) {
            var ch = fiber.child;
            for (var dn = 0; dn < 4 && ch; dn++) {
                found = readMsgObj(ch);
                if (found) break;
                ch = ch.child;
            }
        }
        if (!found) return null;

        var u = found.user || found.sender || {};
        var rep = found.reply || null;
        var rawMsgText = '';
        if (typeof found.messageBody === 'string' && found.messageBody) {
            rawMsgText = found.messageBody;
        } else if (typeof found.message === 'string' && found.message) {
            rawMsgText = found.message;
        } else if (found.content && typeof found.content.text === 'string' && found.content.text) {
            rawMsgText = found.content.text;
        } else if (Array.isArray(found.messageParts) || Array.isArray(found.tokens)) {
            var arrT = found.messageParts || found.tokens;
            var accT = '';
            for (var ti = 0; ti < arrT.length; ti++) {
                var tk = arrT[ti];
                if (!tk) continue;
                if (typeof tk === 'string') accT += tk;
                else if (typeof tk.content === 'string') accT += tk.content;
                else if (typeof tk.text === 'string') accT += tk.text;
                else if (tk.content && typeof tk.content.text === 'string') accT += tk.content.text;
                else if (tk.content && typeof tk.content.alt === 'string') accT += tk.content.alt;
                else if (typeof tk.alt === 'string') accT += tk.alt;
            }
            if (accT && accT.indexOf('**') === -1) rawMsgText = accT;
        }
        return {
            id: String(found.id || found.msgid || ''),
            authorLogin: String(u.userLogin || u.login || found.userLogin || '').trim().toLowerCase(),
            authorDisplay: String(u.userDisplayName || u.displayName || found.userDisplayName || '').trim(),
            authorColor: String(u.color || found.color || '').trim(),
            uncensoredBody: rawMsgText,
            parentMsgId: rep ? String(rep.parentMsgId || rep.parentId || '') : '',
            parentUserLogin: rep ? String(rep.parentUserLogin || '').trim().toLowerCase() : '',
            parentDisplayName: rep ? String(rep.parentDisplayName || '').trim() : '',
            parentMsgBody: rep ? String(rep.parentMessageBody || rep.parentMsgBody || '').trim() : '',
            threadId: rep ? String(rep.threadParentMsgId || rep.parentMsgId || '') : ''
        };
    }

    function buildMaskedIrcMatchRegex(normBody, exactMaskLen) {
        if (!normBody || normBody.indexOf('**') === -1) return null;
        try {
            var parts = normBody.split(/(\*{2,})/);
            var pattern = '^';
            for (var i = 0; i < parts.length; i++) {
                var p = parts[i];
                if (!p) continue;
                if (/^\*{2,}$/.test(p)) {
                    pattern += exactMaskLen ? ('[\\s\\S]{' + p.length + '}') : '[\\s\\S]+?';
                } else {
                    var esc = p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
                    pattern += esc;
                }
            }
            pattern += '$';
            return new RegExp(pattern, 'i');
        } catch (e) {
            return null;
        }
    }

    function consumeMatchingPendingIrc(authorLogin, authorLower, bodyText, domReplyUserLower) {
        if (!bttvPendingIrcQueue.length) return null;
        var now = Date.now();
        var normBody = (bodyText || '').replace(/\s+/g, ' ').trim().toLowerCase();
        var normBodyNoMention = stripLeadingMentionForMatch(normBody, domReplyUserLower, '');
        var maskedExactRe = normBody.indexOf('**') !== -1 ? buildMaskedIrcMatchRegex(normBody, true) : null;
        var maskedFlexRe = normBody.indexOf('**') !== -1 ? buildMaskedIrcMatchRegex(normBody, false) : null;
        var bestIdx = -1;
        var bestScore = 0;
        for (var i = bttvPendingIrcQueue.length - 1; i >= 0; i--) {
            var item = bttvPendingIrcQueue[i];
            if (item.matchedDom || (now - item.createdAt) > 10000) continue;
            var itemAuthor = item.authorLogin || (item.authorDisplay ? item.authorDisplay.toLowerCase() : '');
            var sameAuthor =
                (authorLogin && itemAuthor === authorLogin) ||
                (authorLower && (itemAuthor === authorLower || (item.authorDisplay && item.authorDisplay.toLowerCase() === authorLower)));
            if (!sameAuthor) continue;
            var itemClean = ((item.uncensoredBody || item.bodyText) || '').replace(/\s+/g, ' ').trim().toLowerCase();
            var itemRaw = ((item.uncensoredRawBody || item.rawBody) || '').replace(/\s+/g, ' ').trim().toLowerCase();
            var itemStripped = stripLeadingMentionForMatch(itemRaw, item.parentUserLogin, (item.parentDisplayName || '').toLowerCase());
            if (
                normBody &&
                (
                    itemClean === normBody ||
                    itemRaw === normBody ||
                    (normBodyNoMention && (itemClean === normBodyNoMention || itemStripped === normBodyNoMention))
                )
            ) {
                bestIdx = i;
                bestScore = 4;
                break;
            }
            if (maskedExactRe && (maskedExactRe.test(itemClean) || maskedExactRe.test(itemRaw)) && bestScore < 3) {
                bestIdx = i;
                bestScore = 3;
                break;
            }
            if (maskedFlexRe && (maskedFlexRe.test(itemClean) || maskedFlexRe.test(itemRaw)) && bestScore < 2) {
                bestIdx = i;
                bestScore = 2;
            }
            if (!normBody && bestScore < 1) {
                if (!domReplyUserLower || item.parentUserLogin === domReplyUserLower) {
                    bestIdx = i;
                    bestScore = 1;
                }
            }
        }
        if (bestIdx !== -1) {
            var matched = bttvPendingIrcQueue[bestIdx];
            matched.matchedDom = true;
            return matched;
        }
        return null;
    }

    function doesBodyMatchReplySnippet(rawBody, cleanSnip, cleanNoLead) {
        if (!cleanSnip) return true;
        var rb = (rawBody || '').replace(/\s+/g, ' ').trim().toLowerCase();
        if (!rb) return false;
        var rbNoLead = rb.charAt(0) === '@' ? stripLeadingMentionForMatch(rb, '', '') : rb;
        if (rb.indexOf(cleanSnip) === 0 || (rb.length >= 2 && cleanSnip.indexOf(rb) === 0)) return true;
        if (rbNoLead && (rbNoLead.indexOf(cleanSnip) === 0 || (rbNoLead.length >= 2 && cleanSnip.indexOf(rbNoLead) === 0))) return true;
        if (cleanNoLead) {
            if (rb.indexOf(cleanNoLead) === 0 || (rb.length >= 2 && cleanNoLead.indexOf(rb) === 0)) return true;
            if (rbNoLead && (rbNoLead.indexOf(cleanNoLead) === 0 || (rbNoLead.length >= 2 && cleanNoLead.indexOf(rbNoLead) === 0))) return true;
        }
        if (cleanSnip.length >= 8 && rb.indexOf(cleanSnip) !== -1) return true;
        if (cleanNoLead && cleanNoLead.length >= 8 && rb.indexOf(cleanNoLead) !== -1) return true;
        return false;
    }

    function findParentRecordInHistory(parentUserLower, parentSnippet, beforeSeq) {
        if (!parentUserLower) return null;
        var arr = bttvChatMsgsByAuthor.get(parentUserLower);
        if (!arr || !arr.length) return null;
        var cleanSnip = (parentSnippet || '')
            .replace(/(?:\.\.\.|…)+\s*$/, '')
            .replace(/\s+/g, ' ')
            .trim()
            .toLowerCase();
        var cleanNoLead = '';
        if (cleanSnip.charAt(0) === '@') {
            var sp = cleanSnip.indexOf(' ');
            if (sp > 1) cleanNoLead = cleanSnip.slice(sp + 1).trim();
        }
        if (cleanSnip) {
            for (var i = arr.length - 1; i >= 0; i--) {
                var r = arr[i];
                if (beforeSeq && r.seq && r.seq >= beforeSeq) continue;
                if (doesBodyMatchReplySnippet(r.bodyText || '', cleanSnip, cleanNoLead)) {
                    return r;
                }
            }
            // Important : si un extrait du message parent est connu et qu'aucun message en mémoire
            // ne lui correspond, ne JAMAIS retomber aveuglément sur un autre message récent de cet auteur
            // (sinon on mélange la discussion avec une autre conversation eue avec un autre membre).
            return null;
        }
        for (var k = arr.length - 1; k >= 0; k--) {
            if (!beforeSeq || !arr[k].seq || arr[k].seq < beforeSeq) {
                return arr[k];
            }
        }
        return null;
    }

    function ensureChatMessageMeta(msgEl, preBodyText) {
        if (!msgEl || msgEl.nodeType !== 1) return null;
        if (msgEl.__tp9Meta) return msgEl.__tp9Meta;

        var authorEl = msgEl.querySelector('.chat-author__display-name, [data-a-target="chat-message-username"]');
        var authorDisplay = authorEl ? (authorEl.textContent || '').trim() : '';
        var parenM = authorDisplay.match(/\(([a-zA-Z0-9_]+)\)\s*$/);
        var authorLogin = (
            msgEl.getAttribute('data-a-user') ||
            (authorEl && authorEl.getAttribute('data-a-user')) ||
            (parenM ? parenM[1] : '')
        ).trim().toLowerCase();
        var authorLower = authorDisplay.toLowerCase();
        var authorColor = authorEl ? (authorEl.style.color || '') : '';

        var replyHdrEl = findReplyHeaderElement(msgEl);
        var domReplyUser = '';
        var domReplyDisplay = '';
        var domReplyBody = '';
        if (replyHdrEl) {
            replyHdrEl.classList.add('tp9-reply-header-nav');
            var savedHdrTitle = readReplyHeaderSavedTitle(replyHdrEl);
            var hdrTextOnly = (replyHdrEl.textContent || '').replace(/\s+/g, ' ').trim();
            var hmTitle = savedHdrTitle ? savedHdrTitle.match(CHAT_REPLY_HEADER_RE) : null;
            var hmText = hdrTextOnly ? hdrTextOnly.match(CHAT_REPLY_HEADER_RE) : null;
            if (hmTitle) {
                domReplyDisplay = hmTitle[1].trim();
                domReplyUser = domReplyDisplay.toLowerCase();
                domReplyBody = (hmTitle[2] || '').trim();
            } else if (hmText) {
                domReplyDisplay = hmText[1].trim();
                domReplyUser = domReplyDisplay.toLowerCase();
                var textSnippet = (hmText[2] || '').trim();
                // Twitch place souvent uniquement le texte complet du message parent dans title="..."
                // tandis que textContent contient « Répond à @pseudo : extrait... »
                if (savedHdrTitle && savedHdrTitle.toLowerCase() !== ('@' + domReplyUser) && savedHdrTitle.toLowerCase() !== domReplyUser) {
                    domReplyBody = savedHdrTitle;
                } else {
                    domReplyBody = textSnippet;
                }
            }
            syncReplyHeaderNativeTitles(replyHdrEl, !scriptIsOff() && pageConfig.replyThreadNav !== false);
        }

        var fiberMeta = extractChatMsgMetaFromFiber(msgEl);
        var bodyTxt = preBodyText !== undefined ? preBodyText : extractChatMessagePlainText(msgEl);
        var ircRec = null;
        if (fiberMeta && fiberMeta.id && bttvChatMsgById.has(fiberMeta.id)) {
            ircRec = bttvChatMsgById.get(fiberMeta.id);
            ircRec.matchedDom = true;
        } else {
            ircRec = consumeMatchingPendingIrc(
                (fiberMeta && fiberMeta.authorLogin) || authorLogin,
                authorLower,
                bodyTxt,
                (fiberMeta && fiberMeta.parentUserLogin) || domReplyUser
            );
        }

        var msgId =
            (fiberMeta && fiberMeta.id) ||
            (ircRec && ircRec.id) ||
            msgEl.getAttribute('data-id') ||
            ('dom-' + (++bttvSyntheticMsgSeq));
        var finalAuthorLogin =
            authorLogin ||
            (fiberMeta && fiberMeta.authorLogin) ||
            (ircRec && ircRec.authorLogin) ||
            authorLower;
        var finalAuthorDisplay =
            authorDisplay ||
            (fiberMeta && fiberMeta.authorDisplay) ||
            (ircRec && ircRec.authorDisplay) ||
            finalAuthorLogin;
        var finalColor =
            authorColor ||
            (fiberMeta && fiberMeta.authorColor) ||
            (ircRec && ircRec.authorColor) ||
            '';

        var parentMsgId = (fiberMeta && fiberMeta.parentMsgId) || (ircRec && ircRec.parentMsgId) || '';
        var parentUserLogin = (fiberMeta && fiberMeta.parentUserLogin) || (ircRec && ircRec.parentUserLogin) || domReplyUser || '';
        var parentDisplayName = (fiberMeta && fiberMeta.parentDisplayName) || (ircRec && ircRec.parentDisplayName) || domReplyDisplay || '';
        var parentMsgBody = (fiberMeta && fiberMeta.parentMsgBody) || (ircRec && ircRec.parentMsgBody) || domReplyBody || '';
        var threadId = (fiberMeta && fiberMeta.threadId) || (ircRec && ircRec.threadId) || parentMsgId || '';

        if (!parentMsgId && parentUserLogin) {
            var guessedParent = findParentRecordInHistory(parentUserLogin, parentMsgBody, 0);
            if (guessedParent) {
                parentMsgId = guessedParent.id;
                if (!threadId) {
                    threadId = guessedParent.threadId || guessedParent.id;
                }
                if (!parentDisplayName && guessedParent.authorDisplay) {
                    parentDisplayName = guessedParent.authorDisplay;
                }
                if ((!parentMsgBody || /(?:\.\.\.|…)\s*$/.test(parentMsgBody)) && guessedParent.bodyText) {
                    parentMsgBody = guessedParent.bodyText;
                }
            }
        } else if (parentMsgId && bttvChatMsgById.has(parentMsgId)) {
            var knownParent = bttvChatMsgById.get(parentMsgId);
            if (!threadId) {
                threadId = knownParent.threadId || knownParent.id;
            }
        }

        if (msgId) msgEl.setAttribute('data-tp9-msg-id', msgId);
        if (finalAuthorLogin) msgEl.setAttribute('data-tp9-author', finalAuthorLogin);
        if (parentMsgId) msgEl.setAttribute('data-tp9-reply-parent-id', parentMsgId);
        if (threadId) msgEl.setAttribute('data-tp9-thread-id', threadId);

        var uncensoredBody =
            (ircRec && ircRec.uncensoredBody) ||
            (fiberMeta && fiberMeta.uncensoredBody) ||
            '';
        var uncensoredRawBody =
            (ircRec && ircRec.uncensoredRawBody) ||
            uncensoredBody ||
            '';

        var meta = {
            id: msgId,
            authorLogin: finalAuthorLogin,
            authorLower: authorLower || finalAuthorLogin,
            authorDisplay: finalAuthorDisplay,
            authorColor: finalColor,
            uncensoredBody: uncensoredBody,
            uncensoredRawBody: uncensoredRawBody,
            ircFlags: (ircRec && ircRec.ircFlags) || '',
            sentTs: (ircRec && ircRec.sentTs) || 0,
            parentMsgId: parentMsgId,
            parentUserLogin: parentUserLogin,
            parentDisplayName: parentDisplayName,
            parentDisplayLower: parentDisplayName ? parentDisplayName.toLowerCase() : parentUserLogin,
            parentMsgBody: parentMsgBody,
            threadId: threadId,
            ircRec: ircRec
        };
        msgEl.__tp9Meta = meta;
        return meta;
    }

    function extractUncensoredWordFromTokenFiber(el, maskLen) {
        if (!el || typeof el !== 'object') return '';
        try {
            var keys = Object.keys(el);
            var fiber = null;
            for (var i = 0; i < keys.length; i++) {
                var k = keys[i];
                if (k.indexOf('__reactFiber$') === 0 || k.indexOf('__reactInternalInstance$') === 0) {
                    fiber = el[k];
                    break;
                }
            }
            if (!fiber) {
                for (var p = 0; p < keys.length; p++) {
                    if (keys[p].indexOf('__reactProps$') === 0 && el[keys[p]]) {
                        fiber = { memoizedProps: el[keys[p]], return: null };
                        break;
                    }
                }
            }
            var cur = fiber;
            for (var up = 0; up < 6 && cur; up++) {
                var mp = cur.memoizedProps || cur.pendingProps;
                if (mp && typeof mp === 'object') {
                    var cands = [
                        mp.text,
                        mp.word,
                        mp.content,
                        mp.rawText,
                        mp.originalText,
                        mp.token && (mp.token.text || mp.token.content || mp.token.word),
                        mp.fragment && (mp.fragment.text || mp.fragment.content)
                    ];
                    for (var c = 0; c < cands.length; c++) {
                        var v = cands[c];
                        if (typeof v === 'string' && v.length > 0 && !/^\*+$/.test(v.trim())) {
                            if (!maskLen || v.length === maskLen || Math.abs(v.length - maskLen) <= 2) {
                                return v;
                            }
                        }
                    }
                }
                cur = cur.return;
            }
        } catch (e) {}
        return '';
    }

    function formatUncensoredTooltip(maskStr) {
        var prefix = (typeof uiLang === 'function' && uiLang() === 'en')
            ? 'Uncensored word (filtered by Twitch): '
            : 'Mot démasqué (censuré par Twitch) : ';
        return prefix + (maskStr || '***');
    }

    function applyUncensoredSpanState(spanEl, showUncensored) {
        if (!spanEl || spanEl.nodeType !== 1) return;
        var maskStr = spanEl.getAttribute('data-tp9-censored-mask') || '';
        var realStr = spanEl.getAttribute('data-tp9-uncensored-text') || '';
        var leadWs = spanEl.getAttribute('data-tp9-lead-ws') || '';
        var trailWs = spanEl.getAttribute('data-tp9-trail-ws') || '';
        if (!maskStr || !realStr) return;
        var targetTxt = showUncensored ? (leadWs + realStr + trailWs) : (leadWs + maskStr + trailWs);
        if (spanEl.textContent !== targetTxt) {
            spanEl.textContent = targetTxt;
        }
        if (showUncensored) {
            spanEl.setAttribute('title', formatUncensoredTooltip(maskStr));
        } else {
            var origTitle = spanEl.getAttribute('data-tp9-orig-title');
            if (origTitle) {
                spanEl.setAttribute('title', origTitle);
            } else {
                spanEl.removeAttribute('title');
            }
        }
    }

    function bindUncensoredClickShield(el) {
        if (!el || el.__tp9UncensorClickBound || typeof el.addEventListener !== 'function') return;
        el.__tp9UncensorClickBound = true;
        el.addEventListener('click', function (e) {
            if (!scriptIsOff() && pageConfig.uncensorChat !== false) {
                e.stopPropagation();
            }
        }, true);
    }

    function alignMasksWithRawSource(segments, maskEntries, rawSources) {
        if (!maskEntries.length || !rawSources.length) return false;
        var buildRegex = function (exactLengths, allowLeadMention) {
            var pat = allowLeadMention ? '^\\s*(?:@\\S+\\s+)?' : '^\\s*';
            var prevWasImg = false;
            for (var s = 0; s < segments.length; s++) {
                var seg = segments[s];
                if (seg.kind === 'mask') {
                    var mLen = seg.entry.maskStr.length;
                    pat += exactLengths ? ('([\\s\\S]{' + mLen + '})') : '([\\s\\S]+?)';
                    prevWasImg = false;
                } else if (seg.kind === 'img') {
                    if (seg.text) {
                        var escImg = seg.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                        pat += '\\s*' + escImg + '\\s*';
                    }
                    prevWasImg = true;
                } else if (seg.text) {
                    var txt = seg.text;
                    if (prevWasImg) txt = txt.replace(/^\s+/, '');
                    if (s + 1 < segments.length && segments[s + 1].kind === 'img') {
                        txt = txt.replace(/\s+$/, '');
                    }
                    if (s === 0) txt = txt.replace(/^\s+/, '');
                    if (s === segments.length - 1) txt = txt.replace(/\s+$/, '');
                    if (txt) {
                        var subParts = txt.split(/(\s+)/);
                        for (var sp = 0; sp < subParts.length; sp++) {
                            var chunk = subParts[sp];
                            if (!chunk) continue;
                            if (/^\s+$/.test(chunk)) {
                                pat += '\\s+';
                            } else {
                                pat += chunk.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                            }
                        }
                    }
                    prevWasImg = false;
                }
            }
            pat += '\\s*$';
            try {
                return new RegExp(pat, 'i');
            } catch (e) {
                return null;
            }
        };

        var attempts = [
            buildRegex(true, false),
            buildRegex(false, false),
            buildRegex(true, true),
            buildRegex(false, true)
        ];

        for (var r = 0; r < rawSources.length; r++) {
            var src = rawSources[r];
            if (!src) continue;
            for (var a = 0; a < attempts.length; a++) {
                var re = attempts[a];
                if (!re) continue;
                var m = src.match(re);
                if (m && m.length === maskEntries.length + 1) {
                    var anyReal = false;
                    for (var idx = 0; idx < maskEntries.length; idx++) {
                        var captured = m[idx + 1] || '';
                        if (captured && !/^\*+$/.test(captured.trim())) {
                            maskEntries[idx].resolved = captured;
                            anyReal = true;
                        }
                    }
                    if (anyReal) return true;
                }
            }
        }
        return false;
    }

    function uncensorChatMessageNode(msgEl) {
        if (!msgEl || msgEl.nodeType !== 1) return false;
        var showUncensored = !scriptIsOff() && pageConfig.uncensorChat !== false;

        var existingSpans = msgEl.querySelectorAll('.tp9-uncensored-word');
        if (existingSpans.length > 0) {
            for (var ex = 0; ex < existingSpans.length; ex++) {
                applyUncensoredSpanState(existingSpans[ex], showUncensored);
            }
            return true;
        }

        if (msgEl.__tp9UncensorChecked) return false;

        var bodyRoot = msgEl.querySelector('[data-a-target="chat-line-message-body"]');
        var scopeRoot = bodyRoot || msgEl;
        if ((scopeRoot.textContent || '').indexOf('**') === -1) {
            msgEl.__tp9UncensorChecked = true;
            return false;
        }

        var meta = ensureChatMessageMeta(msgEl);
        var replyHdr = (!bodyRoot && typeof findReplyHeaderElement === 'function') ? findReplyHeaderElement(msgEl) : null;
        var segments = [];
        var maskEntries = [];
        var textNodeGroups = [];

        var walk = function (node) {
            if (!node) return;
            if (node.nodeType === 3) {
                var val = node.nodeValue || '';
                if (!val) return;
                if (!bodyRoot && segments.length === 0 && /^\s*:\s*$/.test(val)) return;
                if (/\*{2,}/.test(val)) {
                    var group = { node: node, text: val, matches: [] };
                    var reMask = /\*{2,}/g;
                    var lastIdx = 0;
                    var mm;
                    while ((mm = reMask.exec(val)) !== null) {
                        if (mm.index > lastIdx) {
                            segments.push({ kind: 'text', text: val.slice(lastIdx, mm.index) });
                        }
                        var mEntry = {
                            type: 'textMatch',
                            maskStr: mm[0],
                            index: mm.index,
                            length: mm[0].length,
                            resolved: ''
                        };
                        group.matches.push(mEntry);
                        maskEntries.push(mEntry);
                        segments.push({ kind: 'mask', entry: mEntry });
                        lastIdx = mm.index + mm[0].length;
                    }
                    if (lastIdx < val.length) {
                        segments.push({ kind: 'text', text: val.slice(lastIdx) });
                    }
                    textNodeGroups.push(group);
                } else {
                    segments.push({ kind: 'text', text: val });
                }
                return;
            }
            if (node.nodeType !== 1) return;
            if (replyHdr && (node === replyHdr || (replyHdr.contains && replyHdr.contains(node)))) return;
            if (node.classList && (
                node.classList.contains('tp9-reply-header-nav') ||
                node.classList.contains('tp9-chat-ts-tag') ||
                node.classList.contains('tp9-bot-badge') ||
                node.classList.contains('tp9-spam-badge') ||
                node.classList.contains('tp9-emote-zw') ||
                node.classList.contains('chat-author__display-name') ||
                node.classList.contains('chat-line__username-container') ||
                node.classList.contains('chat-line__username') ||
                node.classList.contains('chat-line__timestamp') ||
                node.classList.contains('chat-line__message--badges') ||
                node.classList.contains('chat-line__message--colon')
            )) {
                return;
            }
            var aTarget = node.getAttribute ? (node.getAttribute('data-a-target') || '') : '';
            if (
                aTarget === 'chat-message-username' ||
                aTarget === 'chat-timestamp' ||
                aTarget === 'chat-badge'
            ) {
                return;
            }
            if (node.tagName === 'IMG') {
                if (node.classList && node.classList.contains('chat-badge')) return;
                var code = node.getAttribute('data-tp9-emote-code') || node.getAttribute('alt') || '';
                segments.push({ kind: 'img', text: code });
                return;
            }
            if (
                node !== scopeRoot &&
                !(node.matches && node.matches('.text-fragment, [data-a-target="chat-message-text"], [data-a-target="chat-line-message-body"]')) &&
                !(node.querySelector && node.querySelector('img'))
            ) {
                var rawElemTxt = node.textContent || '';
                if (/^\s*\*{2,}\s*$/.test(rawElemTxt)) {
                    var leadWs = (rawElemTxt.match(/^\s*/) || [''])[0];
                    var trailWs = (rawElemTxt.match(/\s*$/) || [''])[0];
                    var coreMask = rawElemTxt.trim();
                    if (leadWs) segments.push({ kind: 'text', text: leadWs });
                    var elemEntry = {
                        type: 'maskElem',
                        el: node,
                        maskStr: coreMask,
                        leadWs: leadWs,
                        trailWs: trailWs,
                        resolved: extractUncensoredWordFromTokenFiber(node, coreMask.length)
                    };
                    maskEntries.push(elemEntry);
                    segments.push({ kind: 'mask', entry: elemEntry });
                    if (trailWs) segments.push({ kind: 'text', text: trailWs });
                    return;
                }
            }
            var ch = node.childNodes;
            for (var c = 0; c < ch.length; c++) {
                walk(ch[c]);
            }
        };

        walk(scopeRoot);
        msgEl.__tp9UncensorChecked = true;
        if (!maskEntries.length) return false;

        var rawSources = [];
        if (meta && meta.uncensoredBody) rawSources.push(meta.uncensoredBody);
        if (meta && meta.uncensoredRawBody && meta.uncensoredRawBody !== meta.uncensoredBody) {
            rawSources.push(meta.uncensoredRawBody);
        }
        if (rawSources.length) {
            alignMasksWithRawSource(segments, maskEntries, rawSources);
        }

        var changedAny = false;
        for (var eIdx = 0; eIdx < maskEntries.length; eIdx++) {
            var ent = maskEntries[eIdx];
            if (ent.type === 'maskElem' && ent.resolved && !/^\*+$/.test(ent.resolved.trim())) {
                var el = ent.el;
                var origTitle = el.getAttribute('title') || '';
                el.classList.add('tp9-uncensored-word', 'tp9-uncensored-native-wrap');
                el.setAttribute('data-tp9-censored-mask', ent.maskStr);
                el.setAttribute('data-tp9-uncensored-text', ent.resolved);
                if (ent.leadWs) el.setAttribute('data-tp9-lead-ws', ent.leadWs);
                if (ent.trailWs) el.setAttribute('data-tp9-trail-ws', ent.trailWs);
                if (origTitle) el.setAttribute('data-tp9-orig-title', origTitle);
                bindUncensoredClickShield(el);
                applyUncensoredSpanState(el, showUncensored);
                changedAny = true;
            }
        }

        for (var gIdx = 0; gIdx < textNodeGroups.length; gIdx++) {
            var grp = textNodeGroups[gIdx];
            var hasResolvedInGroup = false;
            for (var mI = 0; mI < grp.matches.length; mI++) {
                if (grp.matches[mI].resolved && !/^\*+$/.test(grp.matches[mI].resolved.trim())) {
                    hasResolvedInGroup = true;
                    break;
                }
            }
            if (!hasResolvedInGroup || !grp.node.parentNode) continue;

            var frag = document.createDocumentFragment();
            var cursor = 0;
            for (var k = 0; k < grp.matches.length; k++) {
                var mt = grp.matches[k];
                if (mt.index > cursor) {
                    frag.appendChild(document.createTextNode(grp.text.slice(cursor, mt.index)));
                }
                if (mt.resolved && !/^\*+$/.test(mt.resolved.trim())) {
                    var sp = document.createElement('span');
                    sp.className = 'tp9-uncensored-word';
                    sp.setAttribute('data-tp9-censored-mask', mt.maskStr);
                    sp.setAttribute('data-tp9-uncensored-text', mt.resolved);
                    applyUncensoredSpanState(sp, showUncensored);
                    frag.appendChild(sp);
                    changedAny = true;
                } else {
                    frag.appendChild(document.createTextNode(mt.maskStr));
                }
                cursor = mt.index + mt.length;
            }
            if (cursor < grp.text.length) {
                frag.appendChild(document.createTextNode(grp.text.slice(cursor)));
            }
            grp.node.parentNode.replaceChild(frag, grp.node);
        }

        return changedAny;
    }

    function syncUncensoredChatDomState() {
        if (typeof document === 'undefined' || !document.querySelectorAll) return;
        var showUncensored = !scriptIsOff() && pageConfig.uncensorChat !== false;
        if (showUncensored) {
            var uncheckedMsgs = document.querySelectorAll('.chat-line__message, [data-a-target="chat-line-message"]');
            for (var u = 0; u < uncheckedMsgs.length; u++) {
                if (!uncheckedMsgs[u].__tp9UncensorChecked) {
                    uncensorChatMessageNode(uncheckedMsgs[u]);
                }
            }
        }
        var spans = document.querySelectorAll('.tp9-uncensored-word');
        var touchedMsgs = [];
        for (var i = 0; i < spans.length; i++) {
            applyUncensoredSpanState(spans[i], showUncensored);
            var parentMsg = spans[i].closest ? spans[i].closest('.chat-line__message, [data-a-target="chat-line-message"]') : null;
            if (parentMsg && touchedMsgs.indexOf(parentMsg) === -1) {
                touchedMsgs.push(parentMsg);
            }
        }
        for (var m = 0; m < touchedMsgs.length; m++) {
            evaluateMessageDynamicRules(touchedMsgs[m]);
        }
    }

    function doesMessageMentionOrReplyToUser(msgEl, meta, lowerBody, me) {
        if (!me || (!me.login && !me.displayLower)) return false;
        var aLogin = (meta && meta.authorLogin) || '';
        var aLower = (meta && meta.authorLower) || '';
        if (me.login && (aLogin === me.login || aLower === me.login)) return false;
        if (me.displayLower && (aLower === me.displayLower || aLogin === me.displayLower)) return false;

        if (msgEl.querySelector('.chat-line__message-mention--me, .mention-fragment--recipient')) {
            return true;
        }
        if (meta && (meta.parentUserLogin || meta.parentDisplayLower)) {
            if (me.login && (meta.parentUserLogin === me.login || meta.parentDisplayLower === me.login)) {
                return true;
            }
            if (me.displayLower && (meta.parentUserLogin === me.displayLower || meta.parentDisplayLower === me.displayLower)) {
                return true;
            }
        }

        var mentionSpans = msgEl.querySelectorAll(CHAT_MENTION_TOKEN_SEL);
        var matchedSpan = false;
        for (var mIdx = 0; mIdx < mentionSpans.length; mIdx++) {
            var sp = mentionSpans[mIdx];
            var mName = (sp.textContent || '').replace(/^@+/, '').replace(/[,.:;!?)]+$/, '').trim().toLowerCase();
            if (mName && ((me.login && mName === me.login) || (me.displayLower && mName === me.displayLower))) {
                sp.classList.add('tp9-self-mention-token');
                matchedSpan = true;
            }
        }
        if (matchedSpan) return true;

        if (me.login && bodyMentionsUsername(lowerBody, me.login)) return true;
        if (me.displayLower && me.displayLower !== me.login && bodyMentionsUsername(lowerBody, me.displayLower)) return true;
        return false;
    }

    function extractSafeMessagePreviewParts(msgEl, fallbackText) {
        var parts = [];
        var pushText = function (txt) {
            if (!txt) return;
            if (parts.length && parts[parts.length - 1].t === 'text') {
                parts[parts.length - 1].v += txt;
            } else {
                parts.push({ t: 'text', v: txt });
            }
        };
        var walk = function (node) {
            if (!node) return;
            if (node.nodeType === 3) {
                pushText(node.nodeValue || '');
                return;
            }
            if (node.nodeType !== 1) return;
            if (node.classList && (
                node.classList.contains('tp9-emote-zw') ||
                node.classList.contains('tp9-chat-ts-tag') ||
                node.classList.contains('tp9-spam-badge') ||
                node.classList.contains('tp9-reply-header-nav')
            )) {
                return;
            }
            if (node.tagName === 'IMG') {
                var src = node.getAttribute('src') || '';
                var alt = node.getAttribute('data-tp9-emote-code') || node.getAttribute('alt') || '';
                if (/^https:\/\//i.test(src)) {
                    parts.push({ t: 'img', src: src, alt: alt });
                } else if (alt) {
                    pushText(alt);
                }
                return;
            }
            var ch = node.childNodes;
            for (var c = 0; c < ch.length; c++) {
                walk(ch[c]);
            }
        };

        var bodyRoot = msgEl ? msgEl.querySelector('[data-a-target="chat-line-message-body"]') : null;
        if (bodyRoot) {
            walk(bodyRoot);
        } else if (msgEl) {
            var frags = msgEl.querySelectorAll(
                '.text-fragment, [data-a-target="chat-message-text"], ' + CHAT_MENTION_TOKEN_SEL + ', img.tp9-emote, .chat-image__container img, img.chat-line__message--emote'
            );
            if (frags.length) {
                for (var i = 0; i < frags.length; i++) {
                    var f = frags[i];
                    if (f.parentElement && f.parentElement.matches && f.parentElement.matches('.text-fragment, [data-a-target="chat-message-text"]')) {
                        continue;
                    }
                    walk(f);
                }
            }
        }
        if (!parts.length && fallbackText) {
            parts.push({ t: 'text', v: fallbackText });
        }
        return parts;
    }

    function pruneChatHistoryMapRefs() {
        while (bttvChatMsgById.size > 500) {
            var oldestK = bttvChatMsgById.keys().next().value;
            var oldR = bttvChatMsgById.get(oldestK);
            if (oldR) oldR.msgEl = null;
            bttvChatMsgById.delete(oldestK);
        }
    }

    function finalizeChatMessageHistoryRecord(msgEl) {
        if (!msgEl || msgEl.nodeType !== 1) return;
        var meta = ensureChatMessageMeta(msgEl);
        if (!meta) return;

        var bodyText = extractChatMessagePlainText(msgEl);
        var tsNode = msgEl.querySelector('.tp9-chat-ts-tag, .chat-line__timestamp, [data-a-target="chat-timestamp"]');
        var tsText = tsNode ? (tsNode.textContent || '').trim() : '';
        var authorEl = msgEl.querySelector('.chat-author__display-name, [data-a-target="chat-message-username"]');
        var liveColor = (authorEl && authorEl.style && authorEl.style.color) || meta.authorColor || '';

        var rec = (meta.id && bttvChatMsgById.get(meta.id)) || meta.ircRec || null;
        var authorKey = (meta.authorLogin || (meta.authorDisplay || '').toLowerCase()).trim();
        var normBodyNow = normalizeChatBodyForMatch(bodyText || '');

        // Fusionne avec un éventuel enregistrement optimiste récent (dom-X ou nœud remplacé par Twitch)
        // du même auteur et au contenu identique afin d'empêcher tout message en double
        if (authorKey && normBodyNow && bttvChatMsgsByAuthor.has(authorKey)) {
            var candAuthorArr = bttvChatMsgsByAuthor.get(authorKey);
            var nowMerge = Date.now();
            for (var dupI = candAuthorArr.length - 1; dupI >= 0; dupI--) {
                var prevRec = candAuthorArr[dupI];
                if (!prevRec || prevRec === rec) continue;
                if ((nowMerge - (prevRec.createdAt || 0)) > 12000) continue;
                var prevNorm = normalizeChatBodyForMatch(prevRec.bodyText || '');
                var prevStripped = stripLeadingMentionForMatch(prevNorm, meta.parentUserLogin || prevRec.parentUserLogin, '');
                var curStripped = stripLeadingMentionForMatch(normBodyNow, meta.parentUserLogin || prevRec.parentUserLogin, '');
                var sameBody =
                    prevNorm === normBodyNow ||
                    (prevStripped && curStripped && prevStripped === curStripped);
                if (!sameBody) continue;
                var prevIsSynthetic = Boolean(prevRec.id && /^dom-/.test(prevRec.id));
                var curIsSynthetic = Boolean(meta.id && /^dom-/.test(meta.id));
                var prevDisconnected = Boolean(!prevRec.msgEl || prevRec.msgEl.isConnected === false || prevRec.msgEl === msgEl);
                if (prevIsSynthetic || curIsSynthetic || prevDisconnected) {
                    if (!rec) {
                        if (prevRec.id && prevRec.id !== meta.id && !curIsSynthetic) {
                            bttvChatMsgById.delete(prevRec.id);
                        }
                        rec = prevRec;
                    } else {
                        // Remplace prevRec par rec en conservant le numéro de séquence d'origine
                        if (prevRec.seq && (!rec.seq || prevRec.seq < rec.seq)) {
                            rec.seq = prevRec.seq;
                        }
                        if (prevRec.id && prevRec.id !== rec.id) {
                            bttvChatMsgById.delete(prevRec.id);
                        }
                        candAuthorArr.splice(dupI, 1);
                        var prevTid = prevRec.threadId || prevRec.parentMsgId || '';
                        if (prevTid && bttvChatThreadIndex.has(prevTid)) {
                            var pThread = bttvChatThreadIndex.get(prevTid);
                            var ptIdx = pThread.indexOf(prevRec);
                            if (ptIdx !== -1) {
                                if (pThread.indexOf(rec) === -1) {
                                    pThread[ptIdx] = rec;
                                } else {
                                    pThread.splice(ptIdx, 1);
                                }
                            }
                        }
                    }
                    break;
                }
            }
        }

        if (!rec) {
            rec = {
                id: meta.id,
                createdAt: Date.now()
            };
        }
        if (meta.id && (!rec.id || /^dom-/.test(rec.id) || !/^dom-/.test(meta.id))) {
            rec.id = meta.id;
        }
        rec.authorLogin = meta.authorLogin;
        rec.authorDisplay = meta.authorDisplay || meta.authorLogin;
        rec.authorColor = liveColor;
        rec.bodyText = bodyText || rec.bodyText || '';
        if (meta.uncensoredBody && !rec.uncensoredBody) {
            rec.uncensoredBody = meta.uncensoredBody;
        }
        if (meta.uncensoredRawBody && !rec.uncensoredRawBody) {
            rec.uncensoredRawBody = meta.uncensoredRawBody;
        }
        rec.parts = extractSafeMessagePreviewParts(msgEl, rec.bodyText);
        rec.tsText = tsText || rec.tsText || '';
        if (!rec.seq) {
            rec.seq = ++bttvChatRecordSeq;
        }
        rec.parentMsgId = meta.parentMsgId || rec.parentMsgId || '';
        rec.parentUserLogin = meta.parentUserLogin || rec.parentUserLogin || '';
        rec.parentDisplayName = meta.parentDisplayName || rec.parentDisplayName || '';
        rec.parentMsgBody = meta.parentMsgBody || rec.parentMsgBody || '';
        rec.threadId = meta.threadId || rec.threadId || rec.parentMsgId || '';
        rec.msgEl = msgEl;
        rec.matchedDom = true;
        msgEl.__tp9HistoryRec = rec;

        if (rec.id) {
            bttvChatMsgById.set(rec.id, rec);
            pruneChatHistoryMapRefs();
        }

        authorKey = (rec.authorLogin || (rec.authorDisplay || '').toLowerCase()).trim();
        if (authorKey) {
            var uList = bttvChatMsgsByAuthor.get(authorKey);
            if (!uList) {
                while (bttvChatMsgsByAuthor.size >= 300) {
                    var oldAuthor = bttvChatMsgsByAuthor.keys().next().value;
                    bttvChatMsgsByAuthor.delete(oldAuthor);
                }
                uList = [];
                bttvChatMsgsByAuthor.set(authorKey, uList);
            }
            for (var p = 0; p < uList.length; p++) {
                if (uList[p].msgEl && uList[p].msgEl.isConnected === false) {
                    uList[p].msgEl = null;
                }
            }
            if (uList.indexOf(rec) === -1) {
                uList.push(rec);
                if (uList.length > 14) {
                    var droppedU = uList.shift();
                    if (droppedU && droppedU.msgEl && droppedU.msgEl.isConnected === false) {
                        droppedU.msgEl = null;
                    }
                }
            }
        }

        var tRootId = rec.threadId || rec.parentMsgId || '';
        if (tRootId) {
            var tList = bttvChatThreadIndex.get(tRootId);
            if (!tList) {
                while (bttvChatThreadIndex.size >= 150) {
                    var oldTid = bttvChatThreadIndex.keys().next().value;
                    bttvChatThreadIndex.delete(oldTid);
                }
                tList = [];
                bttvChatThreadIndex.set(tRootId, tList);
                var rootRec = bttvChatMsgById.get(tRootId);
                if (rootRec && rootRec !== rec) {
                    rootRec.threadId = tRootId;
                    if (rootRec.msgEl && rootRec.msgEl.isConnected) {
                        rootRec.msgEl.setAttribute('data-tp9-thread-id', tRootId);
                    }
                    tList.push(rootRec);
                }
            }
            if (rec.parentMsgId && rec.parentMsgId !== tRootId) {
                var directParent = bttvChatMsgById.get(rec.parentMsgId);
                if (directParent && tList.indexOf(directParent) === -1) {
                    directParent.threadId = tRootId;
                    tList.push(directParent);
                }
            }
            if (tList.indexOf(rec) === -1) {
                tList.push(rec);
                if (tList.length > 25) {
                    tList.shift();
                }
            }
        }
    }

    function evaluateMessageDynamicRules(msgEl) {
        if (!msgEl || msgEl.nodeType !== 1) return false;
        var authorEl = msgEl.querySelector('.chat-author__display-name, [data-a-target="chat-message-username"]');
        var author = authorEl ? (authorEl.textContent || '').trim() : '';
        var authorLogin = (msgEl.getAttribute('data-a-user') || (authorEl && authorEl.getAttribute('data-a-user')) || '').trim().toLowerCase();
        var authorLower = author.toLowerCase();
        var bodyText = extractChatMessagePlainText(msgEl);
        var lowerBody = bodyText.toLowerCase();
        var meta = ensureChatMessageMeta(msgEl, bodyText);
        if (meta && meta.authorLogin && !authorLogin) {
            authorLogin = meta.authorLogin;
        }
        if (meta && meta.sentTs > 0 && Math.abs(Date.now() - meta.sentTs) > 90000) {
            var histTsEl = msgEl.querySelector('.tp9-chat-ts-tag');
            if (histTsEl && !histTsEl.__tp9HistTsSet) {
                var hd = new Date(meta.sentTs);
                if (isFinite(hd.getTime())) {
                    histTsEl.textContent =
                        String(hd.getHours()).padStart(2, '0') + ':' +
                        String(hd.getMinutes()).padStart(2, '0') + ':' +
                        String(hd.getSeconds()).padStart(2, '0');
                    histTsEl.__tp9HistTsSet = true;
                }
            }
        }

        // 1. Blacklist (corps du message + codes d'émotes + pseudo)
        var isBlacklisted = false;
        if (pageConfig.blacklistKeywords !== false && Array.isArray(pageConfig.blacklistWords) && pageConfig.blacklistWords.length) {
            for (var b = 0; b < pageConfig.blacklistWords.length; b++) {
                var bw = String(pageConfig.blacklistWords[b] || '').trim().toLowerCase();
                if (bw && (lowerBody.indexOf(bw) !== -1 || authorLower === bw || (authorLogin && authorLogin === bw))) {
                    isBlacklisted = true;
                    break;
                }
            }
        }
        if (isBlacklisted) {
            msgEl.__tp9HiddenByBlacklist = true;
            msgEl.style.display = 'none';
            return true;
        } else {
            msgEl.__tp9HiddenByBlacklist = false;
            if (!msgEl.__tp9HiddenBySpam && !msgEl.__tp9HiddenBySeek) {
                if (!pageConfig.slowChat && msgEl.__tp9HiddenBySlow) {
                    msgEl.__tp9HiddenBySlow = false;
                }
                if (!msgEl.__tp9HiddenBySlow) {
                    msgEl.style.display = '';
                }
            }
        }

        // 2a. Surlignage rouge (façon BetterTTV) des réponses reçues et @mentions de l'utilisateur courant
        var me = getCurrentTwitchUserLogins();
        var mentionsMe = doesMessageMentionOrReplyToUser(msgEl, meta, lowerBody, me);
        msgEl.classList.toggle('tp9-msg-mention-me', mentionsMe);

        // 2b. Highlight mots-clés personnalisés (uniquement sur le corps du message / émotes, jamais sur l'horodatage ou le badge BOT)
        var highlighted = false;
        if (pageConfig.highlightKeywords !== false && Array.isArray(pageConfig.highlightWords) && pageConfig.highlightWords.length) {
            for (var h = 0; h < pageConfig.highlightWords.length; h++) {
                var hw = String(pageConfig.highlightWords[h] || '').trim().toLowerCase();
                if (hw && lowerBody.indexOf(hw) !== -1) {
                    highlighted = true;
                    break;
                }
            }
        }
        msgEl.classList.toggle('tp9-msg-highlighted', highlighted);

        // 3. Couleurs de pseudos lisibles (mise à jour temps réel à l'activation/désactivation)
        syncUsernameReadableColor(msgEl);

        // 4. Émotes/Émojis géants si message 100 % émotes/émojis
        updateMessageOnlyEmotesState(msgEl);

        return false;
    }

    function processChatMessageNode(msgEl, isInitialBatch) {
        if (!msgEl || msgEl.nodeType !== 1) return;

        if (msgEl.__tp9Processed) {
            checkAndRestoreDeletedMessage(msgEl);
            return;
        }

        var authorEl = msgEl.querySelector('.chat-author__display-name, [data-a-target="chat-message-username"]');
        var author = authorEl ? (authorEl.textContent || '').trim() : '';
        var authorLower = author.toLowerCase();
        var authorLogin = (msgEl.getAttribute('data-a-user') || (authorEl && authorEl.getAttribute('data-a-user')) || '').trim().toLowerCase();

        // Fallback DOM pour le mode lent local (ex: tchat de VOD ou flux hors WebSocket IRC)
        if (!isInitialBatch && pageConfig.slowChat && !scriptIsOff() && (Date.now() - bttvSlowChatLastIrcAt) > 5000) {
            var hasRoleBadge = !!msgEl.querySelector(
                'img.chat-badge[alt*="Broadcaster" i], img.chat-badge[alt*="Diffuseur" i], ' +
                'img.chat-badge[alt*="Moderator" i], img.chat-badge[alt*="Modérateur" i], ' +
                'img.chat-badge[alt*="VIP" i], img.chat-badge[alt*="Staff" i]'
            );
            var hasSelfMentionOrRedeem = !!msgEl.querySelector(
                '.chat-line__message-mention--me, .mention-fragment--recipient, [data-a-target="chat-highlighted-message"]'
            ) || msgEl.classList.contains('chat-line__message--highlighted');
            var domBodyText = extractChatMessagePlainText(msgEl);
            var domBodyLower = domBodyText.toLowerCase();
            var preMeta = ensureChatMessageMeta(msgEl, domBodyText);
            var curChan = (getTestChannel() || '').toLowerCase();
            if (!isExemptPriorityChatMessage(
                authorLogin || authorLower,
                authorLower,
                curChan,
                hasRoleBadge ? 'moderator/1' : '',
                hasRoleBadge,
                hasSelfMentionOrRedeem,
                domBodyLower,
                preMeta ? preMeta.parentUserLogin : ''
            )) {
                if (isPreDroppedChatMessage(authorLogin || authorLower, authorLower, domBodyLower) || !consumeSlowChatSlot()) {
                    msgEl.__tp9Processed = true;
                    msgEl.__tp9HiddenBySlow = true;
                    msgEl.style.display = 'none';
                    return;
                }
            }
        }

        msgEl.__tp9Processed = true;

        // 0b. Détection des Bots connus (Badge [BOT] et classe de masquage)
        var isBot = !!(authorLower && KNOWN_TWITCH_BOTS[authorLower]);
        if (isBot) {
            msgEl.classList.add('tp9-is-bot-msg');
            if (authorEl && !msgEl.querySelector('.tp9-bot-badge')) {
                var botBadge = document.createElement('span');
                botBadge.className = 'tp9-bot-badge';
                botBadge.textContent = 'BOT';
                authorEl.parentNode.insertBefore(botBadge, authorEl);
            }
        }

        // 0c. Horodatage précis HH:MM:SS (toujours préparé, affiché via body.tp9-bttv-chat-ts qui masque l'horodatage natif)
        if (!msgEl.querySelector('.tp9-chat-ts-tag')) {
            var d = new Date();
            var hh = String(d.getHours()).padStart(2, '0');
            var mm = String(d.getMinutes()).padStart(2, '0');
            var ss = String(d.getSeconds()).padStart(2, '0');
            var tsSpan = document.createElement('span');
            tsSpan.className = 'tp9-chat-ts-tag';
            tsSpan.textContent = hh + ':' + mm + ':' + ss;
            msgEl.insertBefore(tsSpan, msgEl.firstChild);
        }

        // 0d. Surlignage des rôles (Broadcaster, Modérateur, VIP, 1er message)
        if (msgEl.querySelector('img.chat-badge[alt*="Broadcaster" i], img.chat-badge[alt*="Diffuseur" i]')) {
            msgEl.classList.add('tp9-role-broadcaster');
        } else if (msgEl.querySelector('img.chat-badge[alt*="Moderator" i], img.chat-badge[alt*="Modérateur" i]')) {
            msgEl.classList.add('tp9-role-mod');
        } else if (msgEl.querySelector('img.chat-badge[alt*="VIP" i]')) {
            msgEl.classList.add('tp9-role-vip');
        } else if (msgEl.querySelector('[data-a-target="chat-highlighted-message"]') || msgEl.classList.contains('chat-line__message--highlighted')) {
            msgEl.classList.add('tp9-role-first');
        }

        // 0e. Démasquage des mots censurés côté client par Twitch (***)
        uncensorChatMessageNode(msgEl);

        // 1 & 2. Blacklist + Highlight mentions / mots-clés
        if (evaluateMessageDynamicRules(msgEl)) {
            return;
        }
        if (
            !isInitialBatch &&
            (
                (pageConfig.highlightKeywords !== false && msgEl.classList.contains('tp9-msg-highlighted')) ||
                (pageConfig.highlightMentions !== false && msgEl.classList.contains('tp9-msg-mention-me'))
            )
        ) {
            playBttvHighlightSound();
        }

        // 3. Couleurs de pseudos lisibles
        syncUsernameReadableColor(msgEl);

        // 4. Remplacement des émotes BTTV / 7TV / FFZ
        var textFrags = msgEl.querySelectorAll('.text-fragment, [data-a-target="chat-message-text"]');
        if ((pageConfig.bttvEmotes !== false || pageConfig.stvEmotes !== false) && bttvEmoteMap.size > 0) {
            msgEl.__tp9EmoteRev = bttvEmoteMapRevision;
            textFrags.forEach(function (fragEl) {
                var childNodes = Array.prototype.slice.call(fragEl.childNodes);
                childNodes.forEach(function (node) {
                    if (node.nodeType === 3) {
                        replaceTextNodeWithEmotes(node);
                    }
                });
            });
        }

        // 4b. Indexation dans l'historique des fils de réponses et @mentions (après rendu des émotes)
        finalizeChatMessageHistoryRecord(msgEl);

        // 5. Émotes/Émojis géants HD si le message ne contient que des émotes ou émojis
        // (exécuté avant la sauvegarde HTML des messages supprimés afin de conserver les URLs HD 3x/3.0)
        updateMessageOnlyEmotesState(msgEl);

        // Sauvegarde du corps du message pour "Afficher les messages supprimés"
        var savedHtml = extractMessageOnlyHtml(msgEl);
        if (savedHtml) {
            msgEl.__tp9OrigBodyHtml = savedHtml;
        }

        // 6. Anti-spam (regroupement des doublons consécutifs texte + émotes)
        var sig = buildMessageSignature(msgEl);
        if (pageConfig.antiSpam !== false && sig.length >= 2) {
            var now = Date.now();
            if (sig === bttvLastSpamNorm && bttvLastSpamEl && bttvLastSpamEl.isConnected && (now - bttvLastSpamAt) < 15000) {
                bttvLastSpamCount++;
                bttvLastSpamAt = now;
                var badge = bttvLastSpamEl.querySelector('.tp9-spam-badge');
                if (!badge) {
                    badge = document.createElement('span');
                    badge.className = 'tp9-spam-badge';
                    bttvLastSpamEl.appendChild(badge);
                }
                badge.textContent = 'x' + bttvLastSpamCount;
                msgEl.__tp9HiddenBySpam = true;
                msgEl.style.display = 'none';
                return;
            } else {
                bttvLastSpamNorm = sig;
                bttvLastSpamEl = msgEl;
                bttvLastSpamCount = 1;
                bttvLastSpamAt = now;
            }
        }

        // 7. Lignes alternées (Split Chat) — calculé APRÈS tous les filtres de visibilité
        // (blacklist, masquage des bots, anti-spam, mode lent) pour garantir 1 ligne sur 2 stricte
        if (!isInitialBatch) {
            var splitContainer =
                (msgEl.closest && msgEl.closest('.chat-scrollable-area__message-container, [data-test-selector="chat-scrollable-area__message-container"]')) ||
                msgEl.parentElement;
            if (typeof reapplySplitChatOnExisting === 'function' && splitContainer && splitContainer.querySelectorAll) {
                reapplySplitChatOnExisting(splitContainer);
            } else if (typeof isChatMessageRowVisibleForSplit !== 'function' || isChatMessageRowVisibleForSplit(msgEl, null)) {
                bttvSplitAlt = !bttvSplitAlt;
                msgEl.classList.toggle('tp9-chat-alt', bttvSplitAlt);
                msgEl.__tp9SplitAssigned = true;
            }
        }
    }

    var bttvChatResumeTimer = null;
    var bttvChatResumeToken = 0;

    var CHAT_PAUSE_FOOTER_SEL =
        '[data-a-target="chat-scroller-footer"], ' +
        '[data-a-target="chat-paused-footer"], ' +
        '[data-test-selector="chat-paused-footer"], ' +
        '[data-test-selector="chat-scrollable-area__message-container-pause-footer"], ' +
        '.chat-paused-footer, ' +
        '.chat-list__more-messages-placeholder';

    var CHAT_PAUSE_TEXT_RE =
        /t?chat\s+(?:mis\s+)?en\s+pause|voir\s+les\s+nouveaux\s+messages|plus\s+de\s+messages|nouveaux\s+messages\s+ci-dessous|reprendre\s+le\s+d[ée]filement|chat\s+paused|more\s+messages\s+below|see\s+new\s+messages|new\s+messages\s+below|resume\s+scroll/i;

    var bttvNativeScrollTopDesc = (function () {
        try {
            return Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop') ||
                   Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollTop') ||
                   null;
        } catch (e) {
            return null;
        }
    })();

    function getRawChatScrollTop(el) {
        if (!el) return 0;
        if (bttvNativeScrollTopDesc && bttvNativeScrollTopDesc.get) {
            try { return bttvNativeScrollTopDesc.get.call(el); } catch (e) {}
        }
        return el.scrollTop || 0;
    }

    function setRawChatScrollTop(el, val) {
        if (!el) return;
        bttvInternalScrollWrite = true;
        try {
            if (bttvNativeScrollTopDesc && bttvNativeScrollTopDesc.set) {
                bttvNativeScrollTopDesc.set.call(el, val);
            } else {
                el.scrollTop = val;
            }
        } catch (e) {}
        bttvInternalScrollWrite = false;
    }

    function isChatHoverScrollLocked(scroller) {
        if (!bttvChatHoverPaused || bttvChatManualScrolled) return false;
        if (scriptIsOff() || pageConfig.hoverPause === false) return false;
        if (scroller && bttvHoverActiveScroller && scroller !== bttvHoverActiveScroller) return false;
        return true;
    }

    function resolveChatScroller(container) {
        if (!container) return null;
        var p = container.parentElement;
        while (p && p !== document.body && p !== document.documentElement) {
            if (p.classList && p.classList.contains('simplebar-scroll-content')) {
                return p;
            }
            try {
                var ov = window.getComputedStyle(p).overflowY;
                if (ov === 'scroll' || ov === 'auto' || ov === 'overlay') {
                    return p;
                }
            } catch (e) {}
            p = p.parentElement;
        }
        p = container.parentElement;
        while (p && p !== document.body && p !== document.documentElement) {
            if (p.scrollHeight > p.clientHeight + 2) return p;
            p = p.parentElement;
        }
        var fallback = container.closest('.simplebar-scroll-content') ||
                       container.closest('[data-a-target="chat-scroller"]');
        if (fallback && fallback !== container) return fallback;
        return container.parentElement;
    }

    function resolveChatHoverZone(container, scroller) {
        if (!container) return null;
        var listWrap = container.closest(
            '.chat-list--default, .chat-list--other, [data-test-selector="chat-scrollable-area__message-container-wrapper"]'
        );
        if (
            listWrap &&
            !listWrap.querySelector('[data-a-target="chat-input"]') &&
            !listWrap.querySelector('[data-a-target="stream-chat-header"]')
        ) {
            return listWrap;
        }
        var scrollerAttr = container.closest('[data-a-target="chat-scroller"]');
        if (
            scrollerAttr &&
            scrollerAttr.parentElement &&
            !scrollerAttr.parentElement.querySelector('[data-a-target="chat-input"]') &&
            !scrollerAttr.parentElement.querySelector('[data-a-target="stream-chat-header"]')
        ) {
            return scrollerAttr.parentElement;
        }
        return scrollerAttr || scroller || container;
    }

    function ensureChatScrollIntoViewHook() {
        if (bttvScrollIntoViewHooked) return;
        bttvScrollIntoViewHooked = true;
        try {
            var origSiv = Element.prototype.scrollIntoView;
            if (typeof origSiv === 'function') {
                Element.prototype.scrollIntoView = function () {
                    if (
                        isChatHoverScrollLocked(null) &&
                        bttvObservedChatNode &&
                        this &&
                        (this === bttvObservedChatNode || bttvObservedChatNode.contains(this))
                    ) {
                        return;
                    }
                    return origSiv.apply(this, arguments);
                };
            }
        } catch (e) {}
    }

    function installScrollerHoverGuard(scroller) {
        if (!scroller || scroller.__tp9ScrollGuarded) return;
        scroller.__tp9ScrollGuarded = true;
        ensureChatScrollIntoViewHook();
        if (bttvNativeScrollTopDesc && bttvNativeScrollTopDesc.get && bttvNativeScrollTopDesc.set) {
            try {
                Object.defineProperty(scroller, 'scrollTop', {
                    configurable: true,
                    enumerable: true,
                    get: function () {
                        return bttvNativeScrollTopDesc.get.call(this);
                    },
                    set: function (val) {
                        if (!bttvInternalScrollWrite && isChatHoverScrollLocked(this)) {
                            return;
                        }
                        bttvNativeScrollTopDesc.set.call(this, val);
                    }
                });
            } catch (e) {}
        }
        ['scrollTo', 'scrollBy', 'scroll'].forEach(function (fnName) {
            try {
                var origFn = scroller[fnName];
                if (typeof origFn === 'function') {
                    scroller[fnName] = function () {
                        if (!bttvInternalScrollWrite && isChatHoverScrollLocked(this)) return;
                        return origFn.apply(this, arguments);
                    };
                }
            } catch (e) {}
        });
    }

    function captureChatHoverAnchor(container, scroller) {
        bttvHoverAnchorEl = null;
        bttvHoverFallbackAnchorEl = null;
        if (!container || !scroller) return;

        bttvHoverLockedScrollTop = getRawChatScrollTop(scroller);
        var scRect = scroller.getBoundingClientRect();
        if (scRect.height <= 0) return;

        var msgs = container.querySelectorAll('.chat-line__message, [data-a-target="chat-line-message"]');
        if (!msgs.length) return;

        var isRev = !!pageConfig.reverseChat;
        var chosen = null;
        var fallback = null;

        for (var i = msgs.length - 1; i >= 0; i--) {
            var r = msgs[i].getBoundingClientRect();
            if (r.height <= 0) continue;
            if (r.top < scRect.bottom - 2 && r.bottom > scRect.top + 2) {
                if (!chosen) {
                    chosen = msgs[i];
                } else {
                    fallback = msgs[i];
                    break;
                }
            }
        }
        if (!chosen) chosen = msgs[msgs.length - 1];
        var chosenTop = chosen.getBoundingClientRect().top;
        bttvHoverAnchorEl = chosen;
        bttvHoverAnchorOffset = isRev ? (chosenTop - scRect.top) : (scRect.bottom - chosenTop);
        if (fallback) {
            var fbTop = fallback.getBoundingClientRect().top;
            bttvHoverFallbackAnchorEl = fallback;
            bttvHoverFallbackOffset = isRev ? (fbTop - scRect.top) : (scRect.bottom - fbTop);
        }
    }

    function syncHoverPausePosition() {
        if (!isChatHoverScrollLocked(null)) return;
        var container = bttvObservedChatNode;
        var scroller = bttvHoverActiveScroller || resolveChatScroller(container);
        if (!container || !scroller || !scroller.isConnected) return;

        var isRev = !!pageConfig.reverseChat;

        // Tant que le tchat n'a pas encore assez de messages pour déborder, on actualise l'ancre
        if (scroller.scrollHeight <= scroller.clientHeight + 2) {
            captureChatHoverAnchor(container, scroller);
            return;
        }

        var scRect = scroller.getBoundingClientRect();
        if (scRect.height <= 0) return;

        var anchor = bttvHoverAnchorEl;
        var savedOff = bttvHoverAnchorOffset;
        if (!anchor || !anchor.isConnected || !container.contains(anchor)) {
            if (bttvHoverFallbackAnchorEl && bttvHoverFallbackAnchorEl.isConnected && container.contains(bttvHoverFallbackAnchorEl)) {
                anchor = bttvHoverFallbackAnchorEl;
                savedOff = bttvHoverFallbackOffset;
                bttvHoverAnchorEl = anchor;
                bttvHoverAnchorOffset = savedOff;
                bttvHoverFallbackAnchorEl = null;
            } else {
                captureChatHoverAnchor(container, scroller);
                return;
            }
        }

        var aRect = anchor.getBoundingClientRect();
        if (aRect.height > 0) {
            var expectedTop = isRev ? (scRect.top + savedOff) : (scRect.bottom - savedOff);
            var drift = aRect.top - expectedTop;
            if (Math.abs(drift) > 0.25) {
                var curSt = getRawChatScrollTop(scroller);
                var maxSt = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
                var unclampedSt = curSt + drift;
                var nextSt = Math.max(0, Math.min(maxSt, unclampedSt));
                setRawChatScrollTop(scroller, nextSt);
                bttvHoverLockedScrollTop = getRawChatScrollTop(scroller);
                if (unclampedSt < -0.5 || unclampedSt > (maxSt + 0.5)) {
                    var afterTop = anchor.getBoundingClientRect().top;
                    bttvHoverAnchorOffset = isRev ? (afterTop - scRect.top) : (scRect.bottom - afterTop);
                }
            } else {
                bttvHoverLockedScrollTop = getRawChatScrollTop(scroller);
            }
        }

        if (!bttvHoverFallbackAnchorEl || !bttvHoverFallbackAnchorEl.isConnected) {
            var nextMsg = anchor.nextElementSibling;
            while (nextMsg && !(nextMsg.matches && nextMsg.matches('.chat-line__message, [data-a-target="chat-line-message"]'))) {
                nextMsg = nextMsg.nextElementSibling;
            }
            if (nextMsg) {
                var fbRect = nextMsg.getBoundingClientRect();
                if (fbRect.height > 0) {
                    bttvHoverFallbackAnchorEl = nextMsg;
                    bttvHoverFallbackOffset = isRev ? (fbRect.top - scRect.top) : (scRect.bottom - fbRect.top);
                }
            }
        }

        // Notifie Twitch sans déplacer scrollTop dès que de nouveaux messages se sont accumulés sous la zone visible
        if (!bttvChatNotifiedTwitchPause) {
            var distFromLive = isRev
                ? bttvHoverLockedScrollTop
                : (scroller.scrollHeight - bttvHoverLockedScrollTop - scroller.clientHeight);
            if (distFromLive >= 32) {
                bttvChatNotifiedTwitchPause = true;
                try {
                    scroller.dispatchEvent(new Event('scroll', { bubbles: true }));
                } catch (e) {}
                requestAnimationFrame(function () {
                    syncHoverPausePosition();
                });
            }
        }
    }

    function markChatManualScrollWhileHovered(scroller) {
        if (!bttvChatHoverPaused || bttvChatManualScrolled) return;
        bttvChatManualScrolled = true;
        bttvHoverAnchorEl = null;
        bttvHoverFallbackAnchorEl = null;
        if (scroller && bttvHoverOverflowAnchorSaved) {
            try {
                scroller.style.overflowAnchor = bttvHoverOrigOverflowAnchor;
            } catch (e) {}
            bttvHoverOverflowAnchorSaved = false;
        }
    }

    function getChatRoomScope(container) {
        if (container && container.closest) {
            var room = container.closest(
                '.stream-chat, [data-a-target="stream-chat"], .chat-room, ' +
                '[data-test-selector="chat-room-component-layout"], ' +
                '.channel-root__right-column, [data-a-target="right-column-chat-bar"]'
            );
            if (room) return room;
            var list = container.closest(
                '.chat-list--default, .chat-list--other, [data-test-selector="chat-scrollable-area__message-container-wrapper"]'
            );
            if (list) return list;
        }
        if (container && container.parentElement) {
            return container.parentElement.parentElement || container.parentElement;
        }
        return document;
    }

    function isElementVisibleForChatBanner(el) {
        if (!el || el.nodeType !== 1) return false;
        if (el.isConnected === false) return false;
        if (el.style && (el.style.display === 'none' || el.style.visibility === 'hidden')) return false;
        if (typeof el.getBoundingClientRect === 'function') {
            try {
                var r = el.getBoundingClientRect();
                if (r.width <= 0 || r.height <= 0 || r.height > 110) return false;
            } catch (e) {}
        }
        return true;
    }

    function findChatPauseFloatingAncestor(el, container) {
        if (!el || el.nodeType !== 1) return null;
        if (el.closest) {
            var known = el.closest(CHAT_PAUSE_FOOTER_SEL);
            if (known) return known;
        }
        if (container && container.contains && container.contains(el)) return null;
        if (el.closest && el.closest(
            '.chat-line__message, [data-a-target="chat-line-message"], ' +
            '.chat-input, [data-a-target="chat-input"], ' +
            '.stream-chat-header, [data-a-target="stream-chat-header"]'
        )) {
            return null;
        }
        var cur = el;
        var depth = 0;
        while (cur && cur.nodeType === 1 && depth < 6 && cur !== document.body) {
            if (container && cur.contains && cur.contains(container)) break;
            var txt = (cur.textContent || '').trim();
            if (txt.length >= 8 && txt.length <= 140 && CHAT_PAUSE_TEXT_RE.test(txt)) {
                if (isElementVisibleForChatBanner(cur)) {
                    var btn = cur.closest ? cur.closest('button, [role="button"], [tabindex="0"]') : null;
                    if (btn && !(container && btn.contains && btn.contains(container))) {
                        return btn;
                    }
                    return cur;
                }
            }
            cur = cur.parentElement;
            depth++;
        }
        return null;
    }

    function findBestTwitchChatPauseBannerTarget(container) {
        var scope = getChatRoomScope(container);
        var roots = [scope];
        if (scope !== document && document) {
            roots.push(document);
        }

        // 1. Sélecteurs explicites connus (anciens et nouveaux attributs/classes Twitch)
        for (var rIdx = 0; rIdx < roots.length; rIdx++) {
            var root = roots[rIdx];
            if (!root) continue;
            if (typeof root.querySelectorAll === 'function') {
                var footers = root.querySelectorAll(CHAT_PAUSE_FOOTER_SEL);
                for (var i = 0; i < footers.length; i++) {
                    var f = footers[i];
                    if (!isElementVisibleForChatBanner(f)) continue;
                    var innerBtn = (f.matches && f.matches('button, [role="button"]'))
                        ? f
                        : (f.querySelector && f.querySelector('button, [role="button"], [tabindex="0"]'));
                    return innerBtn || f;
                }
            }
            if (typeof root.querySelector === 'function') {
                var legacyBtn = root.querySelector('[data-a-target="chat-scroller-footer"] button');
                if (legacyBtn && isElementVisibleForChatBanner(legacyBtn)) return legacyBtn;
                var legacyFooter = root.querySelector('[data-a-target="chat-scroller-footer"]');
                if (legacyFooter && isElementVisibleForChatBanner(legacyFooter)) {
                    var lb = legacyFooter.querySelector && legacyFooter.querySelector('button, [role="button"]');
                    return lb || legacyFooter;
                }
            }
        }

        // 2. Parcours rapide hors liste des messages pour les bandeaux CoreUI ("Chat mis en pause à cause du défilement", etc.)
        if (!scope || scope === document) return null;
        var bestInteractive = null;
        var bestLeaf = null;

        var inspectNode = function (el) {
            if (!el || el.nodeType !== 1 || el === container) return;
            if (el.matches && el.matches(
                '.chat-scrollable-area__message-container, [data-test-selector="chat-scrollable-area__message-container"], ' +
                '.chat-line__message, [data-a-target="chat-line-message"], ' +
                '.chat-input, [data-a-target="chat-input"], ' +
                '.stream-chat-header, [data-a-target="stream-chat-header"], a[href]'
            )) {
                return;
            }
            if (el.style && (el.style.display === 'none' || el.style.visibility === 'hidden')) return;

            var wrapsContainer = Boolean(container && el.contains && el.contains(container));
            if (!wrapsContainer) {
                var txt = (el.textContent || '').trim();
                if (txt.length >= 8 && txt.length <= 140 && CHAT_PAUSE_TEXT_RE.test(txt) && isElementVisibleForChatBanner(el)) {
                    var tag = el.tagName;
                    var isInteractive =
                        tag === 'BUTTON' ||
                        (el.getAttribute && (el.getAttribute('role') === 'button' || el.getAttribute('tabindex') === '0')) ||
                        (el.matches && el.matches('button, [role="button"], [tabindex="0"]'));
                    if (isInteractive) {
                        bestInteractive = el;
                    } else {
                        bestLeaf = el;
                    }
                }
            }

            var ch = el.children;
            if (ch && ch.length) {
                for (var c = 0; c < ch.length; c++) {
                    inspectNode(ch[c]);
                }
            }
        };

        inspectNode(scope);
        return bestInteractive || bestLeaf || null;
    }

    function triggerChatResumeElementClick(target) {
        if (!target) return false;
        try {
            if (typeof MouseEvent === 'function') {
                target.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, view: window }));
                target.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true, view: window }));
            }
        } catch (e) {}
        try {
            if (typeof target.click === 'function') {
                target.click();
                return true;
            }
        } catch (e) {}
        try {
            var ev = typeof MouseEvent === 'function'
                ? new MouseEvent('click', { bubbles: true, cancelable: true, view: window })
                : new Event('click', { bubbles: true });
            target.dispatchEvent(ev);
            return true;
        } catch (e) {}
        return false;
    }

    function clickTwitchChatResumeBanner(container) {
        var target = findBestTwitchChatPauseBannerTarget(container);
        return target ? triggerChatResumeElementClick(target) : false;
    }

    function unpauseTwitchChatFiber(scroller, container) {
        var scope = getChatRoomScope(container);
        var startEl = scroller || container;
        if (!startEl) return false;

        var getFiber = function (node) {
            if (typeof getReactFiberFromDom === 'function') {
                return getReactFiberFromDom(node);
            }
            if (!node || typeof node !== 'object') return null;
            try {
                var keys = Object.keys(node);
                for (var i = 0; i < keys.length; i++) {
                    if (keys[i].indexOf('__reactFiber$') === 0 || keys[i].indexOf('__reactInternalInstance$') === 0) {
                        return node[keys[i]];
                    }
                }
            } catch (e) {}
            return null;
        };

        var fiber = getFiber(startEl) || (container && container !== startEl ? getFiber(container) : null);
        var acted = false;
        var guard = 0;
        while (fiber && guard++ < 35) {
            var sn = fiber.stateNode;
            if (sn && sn.nodeType === 1 && scope && scope !== document && scope.contains && !scope.contains(sn)) {
                break;
            }
            if (sn && typeof sn === 'object' && !sn.nodeType) {
                try {
                    var statePaused = Boolean(
                        sn.state && (
                            sn.state.isPaused === true ||
                            sn.state.paused === true ||
                            sn.state.isAutoScrollPaused === true ||
                            sn.state.scrollPaused === true
                        )
                    );
                    if (typeof sn.unpause === 'function') {
                        sn.unpause();
                        acted = true;
                    } else if (typeof sn.handleUnpause === 'function') {
                        sn.handleUnpause();
                        acted = true;
                    } else if (typeof sn.onUnpause === 'function') {
                        sn.onUnpause();
                        acted = true;
                    } else if (typeof sn.resumeScroll === 'function') {
                        sn.resumeScroll();
                        acted = true;
                    }
                    if ((acted || statePaused) && typeof sn.scrollToBottom === 'function') {
                        sn.scrollToBottom();
                        acted = true;
                    }
                    if (!acted && statePaused && typeof sn.setState === 'function') {
                        sn.setState({ isPaused: false });
                        acted = true;
                    }
                } catch (e) {}
            }
            var props = fiber.memoizedProps;
            if (props && typeof props === 'object') {
                try {
                    if (props.isPaused === true || props.isAutoScrollPaused === true || props.paused === true) {
                        if (typeof props.onUnpause === 'function') {
                            props.onUnpause();
                            acted = true;
                        } else if (typeof props.unpause === 'function') {
                            props.unpause();
                            acted = true;
                        }
                        if (typeof props.scrollToBottom === 'function') {
                            props.scrollToBottom();
                            acted = true;
                        }
                    }
                } catch (e) {}
            }
            if (acted) break;
            fiber = fiber.return;
        }
        return acted;
    }

    function resumeTwitchChatToLive(container, scroller) {
        var activeContainer = container || bttvObservedChatNode;
        var sc = scroller || resolveChatScroller(activeContainer);
        var token = ++bttvChatResumeToken;
        if (bttvChatResumeTimer) {
            clearTimeout(bttvChatResumeTimer);
            bttvChatResumeTimer = null;
        }

        var clicked = clickTwitchChatResumeBanner(activeContainer);
        if (!clicked && sc) {
            unpauseTwitchChatFiber(sc, activeContainer);
        }

        if (sc) {
            var isRev = !!pageConfig.reverseChat;
            setRawChatScrollTop(sc, isRev ? 0 : sc.scrollHeight);
            try {
                sc.dispatchEvent(new Event('scroll', { bubbles: true }));
            } catch (e) {}
        }

        requestAnimationFrame(function () {
            if (token !== bttvChatResumeToken || bttvChatHoverPaused) return;
            var curContainer = bttvObservedChatNode || activeContainer;
            var sc2 = resolveChatScroller(curContainer) || sc;
            var hz = resolveChatHoverZone(curContainer, sc2);
            if (hz && hz.__tp9MouseInside) return;

            var clickedRaf = clickTwitchChatResumeBanner(curContainer);
            if (clickedRaf && sc2) {
                unpauseTwitchChatFiber(sc2, curContainer);
            }
            if (sc2 && sc2.isConnected !== false) {
                var isRev2 = !!pageConfig.reverseChat;
                setRawChatScrollTop(sc2, isRev2 ? 0 : sc2.scrollHeight);
                try {
                    sc2.dispatchEvent(new Event('scroll', { bubbles: true }));
                } catch (e) {}
            }
        });

        if (typeof setTimeout === 'function') {
            bttvChatResumeTimer = setTimeout(function () {
                bttvChatResumeTimer = null;
                if (token !== bttvChatResumeToken || bttvChatHoverPaused) return;
                var curContainer = bttvObservedChatNode || activeContainer;
                var sc3 = resolveChatScroller(curContainer) || sc;
                if (!sc3 || sc3.isConnected === false) return;
                var hz = resolveChatHoverZone(curContainer, sc3);
                if (hz && hz.__tp9MouseInside) return;

                var isRev3 = !!pageConfig.reverseChat;
                var curSt3 = getRawChatScrollTop(sc3);
                var dist3 = isRev3 ? curSt3 : (sc3.scrollHeight - curSt3 - sc3.clientHeight);
                var stillBanner = clickTwitchChatResumeBanner(curContainer);
                if (stillBanner) {
                    unpauseTwitchChatFiber(sc3, curContainer);
                }
                if (stillBanner || dist3 > 5) {
                    setRawChatScrollTop(sc3, isRev3 ? 0 : sc3.scrollHeight);
                    try {
                        sc3.dispatchEvent(new Event('scroll', { bubbles: true }));
                    } catch (e) {}
                }
            }, 60);
        }
    }

    function clearChatManualScrollLatch() {
        bttvManualScrollLatched = false;
    }

    function releaseChatHoverPause(snapToLive) {
        var wasPaused = bttvChatHoverPaused;
        var wasManual = bttvChatManualScrolled;
        var wasNotified = bttvChatNotifiedTwitchPause;
        var activeContainer = bttvObservedChatNode;
        var scroller = bttvHoverActiveScroller || resolveChatScroller(activeContainer);

        bttvChatHoverPaused = false;
        bttvChatManualScrolled = false;
        bttvChatNotifiedTwitchPause = false;
        bttvManualMovedAway = false;
        bttvHoverAnchorEl = null;
        bttvHoverFallbackAnchorEl = null;

        if (scroller && bttvHoverOverflowAnchorSaved) {
            try {
                scroller.style.overflowAnchor = bttvHoverOrigOverflowAnchor;
            } catch (e) {}
        }
        bttvHoverOverflowAnchorSaved = false;
        bttvHoverOrigOverflowAnchor = '';
        bttvHoverActiveScroller = null;

        if (snapToLive === false) return;
        bttvManualScrollLatched = false;
        if (typeof hideChatJumpBackPill === 'function') {
            hideChatJumpBackPill();
        }
        if (!wasPaused || !scroller || scroller.isConnected === false) return;

        var isRev = !!pageConfig.reverseChat;
        var curSt = getRawChatScrollTop(scroller);
        var distFromLive = isRev
            ? curSt
            : (scroller.scrollHeight - curSt - scroller.clientHeight);

        if (wasManual || wasNotified || Math.abs(distFromLive) > 2 || findBestTwitchChatPauseBannerTarget(activeContainer)) {
            resumeTwitchChatToLive(activeContainer, scroller);
            return;
        }
        setRawChatScrollTop(scroller, isRev ? 0 : scroller.scrollHeight);
    }

    var bttvLivePinRaf = 0;

    function isChatScrollerNearLiveEdge(scroller, maxDist) {
        if (!scroller || scroller.isConnected === false || scriptIsOff()) return false;
        if (bttvManualScrollLatched || bttvChatHoverPaused || bttvChatManualScrolled || isChatHoverScrollLocked(scroller)) return false;
        if (typeof bttvJumpBackPill !== 'undefined' && bttvJumpBackPill && bttvJumpBackPill.style && bttvJumpBackPill.style.display !== 'none') {
            return false;
        }
        if (typeof findBestTwitchChatPauseBannerTarget === 'function' && findBestTwitchChatPauseBannerTarget(bttvObservedChatNode)) {
            return false;
        }
        if (scroller.scrollHeight <= scroller.clientHeight + 2) return true;
        var isRev = !!pageConfig.reverseChat;
        var curSt = getRawChatScrollTop(scroller);
        var dist = isRev ? curSt : (scroller.scrollHeight - curSt - scroller.clientHeight);
        return dist <= (typeof maxDist === 'number' ? maxDist : 85);
    }

    function scheduleChatLiveEdgePin(scroller) {
        if (!scroller || scroller.isConnected === false || scriptIsOff()) return;
        if (bttvManualScrollLatched || bttvChatHoverPaused || bttvChatManualScrolled || isChatHoverScrollLocked(scroller)) return;
        var isRev = !!pageConfig.reverseChat;
        setRawChatScrollTop(scroller, isRev ? 0 : scroller.scrollHeight);
        if (typeof requestAnimationFrame === 'function' && !bttvLivePinRaf) {
            bttvLivePinRaf = requestAnimationFrame(function () {
                bttvLivePinRaf = 0;
                var activeSc = resolveChatScroller(bttvObservedChatNode) || scroller;
                if (!activeSc || activeSc.isConnected === false || scriptIsOff()) return;
                if (isChatScrollerNearLiveEdge(activeSc, 140)) {
                    var revNow = !!pageConfig.reverseChat;
                    setRawChatScrollTop(activeSc, revNow ? 0 : activeSc.scrollHeight);
                }
            });
        }
    }

    function ensureChatObserver() {
        var container = document.querySelector('.chat-scrollable-area__message-container, [data-test-selector="chat-scrollable-area__message-container"]');
        if (!container || container === bttvObservedChatNode) return;
        bttvManualScrollLatched = false;
        if (bttvChatHoverPaused) {
            releaseChatHoverPause(false);
        }
        bttvObservedChatNode = container;
        if (bttvChatObserver) {
            bttvChatObserver.disconnect();
        }
        if (bttvChatResizeObserver) {
            bttvChatResizeObserver.disconnect();
            bttvChatResizeObserver = null;
        }
        bttvChatObserver = new MutationObserver(function (records) {
            if (scriptIsOff()) return;
            var scBefore = resolveChatScroller(container);
            var wasAtLive = scBefore ? isChatScrollerNearLiveEdge(scBefore, 85) : false;
            var needsLiveRepin = false;
            var hadChildListChange = false;
            var inspectProcessedMsg = function (mEl) {
                if (!mEl || mEl.nodeType !== 1) return;
                if (
                    mEl.classList.contains('tp9-msg-only-emotes') ||
                    (mEl.querySelector && mEl.querySelector('img.tp9-emote'))
                ) {
                    needsLiveRepin = true;
                }
            };
            for (var i = 0; i < records.length; i++) {
                var rec = records[i];
                if (rec.type === 'attributes') {
                    if (pageConfig.bigEmotes && rec.target && rec.target.tagName === 'IMG' && rec.target.closest) {
                        var attrMsg = rec.target.closest('.chat-line__message.tp9-msg-only-emotes, [data-a-target="chat-line-message"].tp9-msg-only-emotes');
                        if (attrMsg && attrMsg.__tp9Processed) {
                            var expectedBig = rec.target.getAttribute('data-tp9-emote-big') || '';
                            var expectedSrcset = expectedBig ? (expectedBig + ' 1x, ' + expectedBig + ' 2x, ' + expectedBig + ' 4x') : '';
                            var curAttrSrc = rec.target.getAttribute('src') || '';
                            var curAttrSrcset = rec.target.getAttribute('srcset') || '';
                            var isTp9Emote = Boolean(rec.target.classList && rec.target.classList.contains('tp9-emote'));
                            if (
                                !expectedBig ||
                                curAttrSrc !== expectedBig ||
                                (!isTp9Emote && curAttrSrcset !== expectedSrcset)
                            ) {
                                updateMessageOnlyEmotesState(attrMsg);
                            }
                        }
                    }
                    continue;
                }
                if ((rec.addedNodes && rec.addedNodes.length > 0) || (rec.removedNodes && rec.removedNodes.length > 0)) {
                    hadChildListChange = true;
                }
                var targetMsg = rec.target && rec.target.nodeType === 1 && rec.target.closest
                    ? rec.target.closest('.chat-line__message, [data-a-target="chat-line-message"]')
                    : null;
                if (targetMsg && targetMsg.__tp9Processed) {
                    checkAndRestoreDeletedMessage(targetMsg);
                    if (pageConfig.bigEmotes || (targetMsg.classList && targetMsg.classList.contains('tp9-msg-only-emotes'))) {
                        updateMessageOnlyEmotesState(targetMsg);
                    }
                }
                for (var j = 0; j < rec.addedNodes.length; j++) {
                    var n = rec.addedNodes[j];
                    if (n.nodeType !== 1) continue;
                    if (n.matches && n.matches('.chat-line__message, [data-a-target="chat-line-message"]')) {
                        processChatMessageNode(n);
                        inspectProcessedMsg(n);
                    } else if (n.querySelectorAll) {
                        var msgs = n.querySelectorAll('.chat-line__message, [data-a-target="chat-line-message"]');
                        for (var k = 0; k < msgs.length; k++) {
                            processChatMessageNode(msgs[k]);
                            inspectProcessedMsg(msgs[k]);
                        }
                        var parentMsg = n.closest && n.closest('.chat-line__message, [data-a-target="chat-line-message"]');
                        if (parentMsg) {
                            processChatMessageNode(parentMsg);
                            inspectProcessedMsg(parentMsg);
                        }
                    }
                }
            }
            if (hadChildListChange && typeof reapplySplitChatOnExisting === 'function') {
                reapplySplitChatOnExisting(container);
            }
            if (isChatHoverScrollLocked(null)) {
                syncHoverPausePosition();
            } else if (wasAtLive && needsLiveRepin && scBefore) {
                scheduleChatLiveEdgePin(scBefore);
            }
        });
        bttvChatObserver.observe(container, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['src', 'srcset']
        });

        if (typeof ResizeObserver === 'function') {
            bttvChatResizeObserver = new ResizeObserver(function () {
                if (isChatHoverScrollLocked(null)) {
                    syncHoverPausePosition();
                }
            });
            try { bttvChatResizeObserver.observe(container); } catch (e) {}
            var initScroller = resolveChatScroller(container);
            if (initScroller && initScroller !== container) {
                initScroller.__tp9ResizeObserved = true;
                try { bttvChatResizeObserver.observe(initScroller); } catch (e) {}
            }
        }

        var existing = container.querySelectorAll('.chat-line__message, [data-a-target="chat-line-message"]');
        for (var m = 0; m < existing.length; m++) {
            processChatMessageNode(existing[m], true);
        }
        if (typeof reapplySplitChatOnExisting === 'function') {
            reapplySplitChatOnExisting(container);
        }

        var scrollerForBind = resolveChatScroller(container);
        var hoverZone = resolveChatHoverZone(container, scrollerForBind);
        if (hoverZone) {
            hoverZone.__tp9MouseInside = false;
        }
        if (hoverZone && !hoverZone.__tp9HoverBound) {
            hoverZone.__tp9HoverBound = true;

            var bindScrollerScrollHandler = function (sc) {
                if (!sc || sc.__tp9HoverScrollListenerBound) return;
                sc.__tp9HoverScrollListenerBound = true;
                sc.addEventListener('scroll', function () {
                    if (typeof bttvJumpBackPill !== 'undefined' && bttvJumpBackPill && bttvJumpBackPill.style.display !== 'none' && !bttvInternalScrollWrite) {
                        var isRevJb = !!pageConfig.reverseChat;
                        var stJb = getRawChatScrollTop(sc);
                        var distJb = isRevJb ? stJb : (sc.scrollHeight - stJb - sc.clientHeight);
                        if (distJb <= 10 && typeof hideChatJumpBackPill === 'function') {
                            hideChatJumpBackPill();
                        }
                    }
                    if (bttvInternalScrollWrite) return;
                    var isRev = !!pageConfig.reverseChat;
                    var curSt = getRawChatScrollTop(sc);
                    var distFromLive = isRev
                        ? curSt
                        : (sc.scrollHeight - curSt - sc.clientHeight);
                    if (bttvManualScrollLatched && distFromLive <= 8 && Date.now() > bttvLastAwayWheelAt + 120) {
                        bttvManualScrollLatched = false;
                    }
                    if (!bttvChatHoverPaused) return;
                    if (bttvChatManualScrolled) {
                        if (distFromLive > 18) {
                            bttvManualMovedAway = true;
                            bttvManualScrollLatched = true;
                        } else if (bttvManualMovedAway && distFromLive <= 6 && Date.now() > bttvLastAwayWheelAt + 120) {
                            bttvManualMovedAway = false;
                            bttvManualScrollLatched = false;
                            bttvChatManualScrolled = false;
                            if (!bttvHoverOverflowAnchorSaved) {
                                bttvHoverOrigOverflowAnchor = sc.style.overflowAnchor || '';
                                bttvHoverOverflowAnchorSaved = true;
                                try { sc.style.overflowAnchor = 'none'; } catch (e) {}
                            }
                            captureChatHoverAnchor(bttvObservedChatNode || container, sc);
                        }
                    }
                }, { passive: true });
            };

            var chatScopeForResumeClick = getChatRoomScope(container);
            if (chatScopeForResumeClick && chatScopeForResumeClick.addEventListener && !chatScopeForResumeClick.__tp9ResumeBannerClickBound) {
                chatScopeForResumeClick.__tp9ResumeBannerClickBound = true;
                chatScopeForResumeClick.addEventListener('click', function (ev) {
                    if (!bttvManualScrollLatched) return;
                    var t = ev && ev.target;
                    if (t && t.nodeType === 1 && findChatPauseFloatingAncestor(t, bttvObservedChatNode || container)) {
                        bttvManualScrollLatched = false;
                    }
                }, true);
            }

            var engageChatHoverPause = function () {
                if (scriptIsOff() || pageConfig.hoverPause === false) return;
                bttvChatResumeToken++;
                if (bttvChatResumeTimer) {
                    clearTimeout(bttvChatResumeTimer);
                    bttvChatResumeTimer = null;
                }

                var activeContainer = bttvObservedChatNode || container;
                var scroller = resolveChatScroller(activeContainer);
                if (!scroller) return;

                installScrollerHoverGuard(scroller);
                bindScrollerScrollHandler(scroller);
                if (bttvChatResizeObserver && !scroller.__tp9ResizeObserved) {
                    scroller.__tp9ResizeObserved = true;
                    try { bttvChatResizeObserver.observe(scroller); } catch (e) {}
                }

                var isRev = !!pageConfig.reverseChat;
                var curSt = getRawChatScrollTop(scroller);
                var distFromLive = isRev
                    ? curSt
                    : (scroller.scrollHeight - curSt - scroller.clientHeight);

                bttvHoverActiveScroller = scroller;
                bttvChatHoverPaused = true;

                // Si le tchat était déjà remonté plus haut (ou verrouillé en mode « Garder si molette »),
                // on conserve le mode défilement manuel sans figer l'ancre.
                if (distFromLive > 35 || (pageConfig.hoverPauseMode === 'keep' && bttvManualScrollLatched && distFromLive > 8)) {
                    bttvChatManualScrolled = true;
                    bttvChatNotifiedTwitchPause = true;
                    bttvManualMovedAway = true;
                    return;
                }
                bttvManualScrollLatched = false;

                bttvChatManualScrolled = false;
                bttvChatNotifiedTwitchPause = false;
                bttvManualMovedAway = false;

                if (!bttvHoverOverflowAnchorSaved) {
                    bttvHoverOrigOverflowAnchor = scroller.style.overflowAnchor || '';
                    bttvHoverOverflowAnchorSaved = true;
                    try { scroller.style.overflowAnchor = 'none'; } catch (e) {}
                }

                // 0px de mouvement : aucun décalage artificiel de scrollTop au survol
                captureChatHoverAnchor(activeContainer, scroller);
            };

            var handleChatHoverLeave = function () {
                hoverZone.__tp9MouseInside = false;
                var keepManual = pageConfig.hoverPauseMode === 'keep';
                var activeContainer = bttvObservedChatNode || container;
                var sc = bttvHoverActiveScroller || resolveChatScroller(activeContainer);
                if (keepManual && sc) {
                    var isRevKeep = !!pageConfig.reverseChat;
                    var curStKeep = getRawChatScrollTop(sc);
                    var distKeep = isRevKeep ? curStKeep : (sc.scrollHeight - curStKeep - scrollerClientHeightSafe(sc));
                    if ((bttvManualScrollLatched || (bttvChatManualScrolled && bttvManualMovedAway) || (bttvChatManualScrolled && distKeep > 14)) && distKeep > 8) {
                        bttvManualScrollLatched = true;
                        releaseChatHoverPause(false);
                        return;
                    }
                }
                if (bttvChatHoverPaused) {
                    releaseChatHoverPause(true);
                    return;
                }
                if (!scriptIsOff() && pageConfig.hoverPause !== false) {
                    if (sc) {
                        var isRev = !!pageConfig.reverseChat;
                        var curSt = getRawChatScrollTop(sc);
                        var dist = isRev ? curSt : (sc.scrollHeight - curSt - sc.clientHeight);
                        if (keepManual && bttvManualScrollLatched && dist > 8) {
                            return;
                        }
                        if (dist > 5 || findBestTwitchChatPauseBannerTarget(activeContainer)) {
                            bttvManualScrollLatched = false;
                            resumeTwitchChatToLive(activeContainer, sc);
                        }
                    }
                }
            };

            var scrollerClientHeightSafe = function (el) {
                return (el && el.clientHeight) || 0;
            };

            var handleManualPauseBannerClick = function () {
                var activeContainer = bttvObservedChatNode || container;
                var sc = bttvHoverActiveScroller || resolveChatScroller(activeContainer);
                bttvChatHoverPaused = false;
                bttvChatManualScrolled = false;
                bttvManualMovedAway = false;
                bttvManualScrollLatched = false;
                if (sc) {
                    setRawChatScrollTop(sc, pageConfig.reverseChat ? 0 : sc.scrollHeight);
                }
                requestAnimationFrame(function () {
                    if (hoverZone.__tp9MouseInside && !scriptIsOff() && pageConfig.hoverPause !== false) {
                        engageChatHoverPause();
                    }
                });
            };

            hoverZone.addEventListener('mouseenter', function () {
                hoverZone.__tp9MouseInside = true;
                if (!bttvChatHoverPaused) {
                    engageChatHoverPause();
                }
            });

            hoverZone.addEventListener('mousemove', function () {
                if (!hoverZone.__tp9MouseInside) {
                    hoverZone.__tp9MouseInside = true;
                    if (!bttvChatHoverPaused) {
                        engageChatHoverPause();
                    }
                }
            }, { passive: true });

            hoverZone.addEventListener('mouseleave', function (e) {
                var rel = e && e.relatedTarget;
                if (rel && rel.nodeType === 1) {
                    if (hoverZone.contains(rel)) return;
                    var activeContainer = bttvObservedChatNode || container;
                    var pauseBannerEl = findChatPauseFloatingAncestor(rel, activeContainer);
                    var floatingEl = pauseBannerEl || (rel.closest && rel.closest(
                        '[data-a-target="viewer-card"], .viewer-card, [role="tooltip"], .tw-balloon, #tp9-chat-jump-back, #tp9-reply-thread-card'
                    ));
                    if (floatingEl && !hoverZone.contains(floatingEl)) {
                        var onFloatClick = pauseBannerEl ? function () {
                            handleManualPauseBannerClick();
                        } : null;
                        var onFloatLeave = function (ev2) {
                            floatingEl.removeEventListener('mouseleave', onFloatLeave);
                            if (onFloatClick) {
                                floatingEl.removeEventListener('click', onFloatClick, true);
                            }
                            var nextRel = ev2 && ev2.relatedTarget;
                            if (nextRel && nextRel.nodeType === 1 && hoverZone.contains(nextRel)) {
                                return;
                            }
                            handleChatHoverLeave();
                        };
                        if (onFloatClick) {
                            floatingEl.addEventListener('click', onFloatClick, true);
                        }
                        floatingEl.addEventListener('mouseleave', onFloatLeave);
                        return;
                    }
                }
                handleChatHoverLeave();
            });

            hoverZone.addEventListener('wheel', function (e) {
                if (!bttvChatHoverPaused) return;
                if (Math.abs(e.deltaY) > 0) {
                    var isRev = !!pageConfig.reverseChat;
                    var movingAway = isRev ? (e.deltaY > 0) : (e.deltaY < 0);
                    if (movingAway) {
                        bttvLastAwayWheelAt = Date.now();
                    }
                    markChatManualScrollWhileHovered(bttvHoverActiveScroller || resolveChatScroller(bttvObservedChatNode || container));
                }
            }, { passive: true });

            hoverZone.addEventListener('touchmove', function () {
                if (!bttvChatHoverPaused) return;
                markChatManualScrollWhileHovered(bttvHoverActiveScroller || resolveChatScroller(bttvObservedChatNode || container));
            }, { passive: true });

            hoverZone.addEventListener('mousedown', function (e) {
                if (!bttvChatHoverPaused) return;
                var sc = bttvHoverActiveScroller || resolveChatScroller(bttvObservedChatNode || container);
                var t = e.target;
                if (t && t.closest && t.closest('.simplebar-track, .simplebar-scrollbar')) {
                    bttvManualMovedAway = true;
                    markChatManualScrollWhileHovered(sc);
                    return;
                }
                if (sc && t === sc && sc.offsetWidth > sc.clientWidth) {
                    var sr = sc.getBoundingClientRect();
                    if (e.clientX >= sr.left + sc.clientWidth - 2 || e.clientX <= sr.left + (sc.offsetWidth - sc.clientWidth) + 2) {
                        bttvManualMovedAway = true;
                        markChatManualScrollWhileHovered(sc);
                    }
                }
            }, { passive: true });

            hoverZone.addEventListener('keydown', function (e) {
                if (!bttvChatHoverPaused) return;
                if (e.target && e.target.closest && e.target.closest('input, textarea, [contenteditable="true"], [data-a-target="chat-input"]')) {
                    return;
                }
                if (
                    e.key === 'PageUp' || e.key === 'PageDown' ||
                    e.key === 'Home' || e.key === 'End' ||
                    e.key === 'ArrowUp' || e.key === 'ArrowDown'
                ) {
                    bttvManualMovedAway = true;
                    markChatManualScrollWhileHovered(bttvHoverActiveScroller || resolveChatScroller(bttvObservedChatNode || container));
                }
            }, true);

            hoverZone.addEventListener('click', function (e) {
                if (!bttvChatHoverPaused) return;
                if (findChatPauseFloatingAncestor(e.target, bttvObservedChatNode || container)) {
                    handleManualPauseBannerClick();
                }
            }, true);
        }
    }

    // Gestion de la zone de saisie du tchat Twitch façon BetterTTV :
    // le texte tapé reste du texte brut (aucun remplacement automatique d'émote pendant la frappe),
    // avec désactivation du soulignement orthographique et suivi d'historique / d'autocomplétion :code.
    var bttvInputMirrorEl = null;
    var bttvObservedInputEl = null;
    var bttvInputMutationObs = null;

    function resolveInputContainerBackground(input) {
        var cur = input;
        while (cur && cur !== document.body) {
            try {
                var bg = window.getComputedStyle(cur).backgroundColor;
                if (bg && bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)') {
                    return bg;
                }
            } catch (e) {}
            cur = cur.parentElement;
        }
        return '#18181b';
    }

    function updateChatInputEmoteMirror() {
        var input = document.querySelector('[data-a-target="chat-input"]');
        if (input) {
            input.classList.remove('tp9-has-input-emotes');
        }
        if (bttvInputMirrorEl) {
            try { bttvInputMirrorEl.remove(); } catch (e) {}
            bttvInputMirrorEl = null;
        }
        if (bttvInputMutationObs) {
            try { bttvInputMutationObs.disconnect(); } catch (e) {}
            bttvInputMutationObs = null;
        }
        if (!input || scriptIsOff()) {
            return;
        }
        if (input !== bttvObservedInputEl) {
            bttvObservedInputEl = input;
            // Désactive le soulignement rouge du correcteur orthographique sur les codes d'émotes (ex: catKISS, KEKW)
            input.setAttribute('spellcheck', 'false');
            input.spellcheck = false;
            input.addEventListener('input', function (ev) {
                if (ev && ev.isTrusted) {
                    bttvSentHistoryIdx = -1;
                }
                if (!scriptIsOff() && typeof updateColonAutocompleteFromInput === 'function') {
                    updateColonAutocompleteFromInput(input);
                }
            });
        }
    }

    // Recalage propre du compte à rebours Mode lent natif de Twitch (« Vous pourrez envoyer un autre message dans Xs »)
    var bttvSlowInputAreaNode = null;
    var bttvSlowInputObserver = null;
    var SLOW_SEND_COOLDOWN_RE =
        /(?:vous\s+pourr?ez\s+envoyer\s+un\s+(?:autre\s+)?message\s+dans|you\s+(?:can|may)\s+send\s+(?:another|a)\s+message\s+in|enviar\s+otro\s+mensaje\s+en|weitere\s+nachricht\s+in)/i;

    function resolveChatInputAreaRoot() {
        var direct = document.querySelector('.chat-input, [data-test-selector="chat-input-container"]');
        if (direct) return direct;
        var editorEl = document.querySelector('[data-a-target="chat-input"]');
        var sendBtn = document.querySelector('[data-a-target="chat-send-button"], [data-a-target="chat-settings"]');
        if (editorEl && sendBtn) {
            var cur = editorEl.parentElement;
            var guard = 0;
            while (cur && cur !== document.body && guard++ < 10) {
                if (cur.contains(sendBtn)) return cur;
                cur = cur.parentElement;
            }
        }
        return null;
    }

    function resolveChatButtonsContainer(chatInputRoot) {
        if (!chatInputRoot) return null;
        var known = chatInputRoot.querySelector('[data-test-selector="chat-input-buttons-container"], .chat-input__buttons-container');
        if (known) return known;
        var sendBtn = chatInputRoot.querySelector('[data-a-target="chat-send-button"], [data-a-target="chat-settings"]');
        var editorEl = chatInputRoot.querySelector(
            '[data-a-target="chat-input"], [role="textbox"], [contenteditable="true"], textarea, .chat-wysiwyg-input__editor, [data-a-target="chat-emote-picker-button"]'
        );
        if (sendBtn) {
            var cur = sendBtn;
            while (cur.parentElement && cur.parentElement !== chatInputRoot && (!editorEl || !cur.parentElement.contains(editorEl))) {
                cur = cur.parentElement;
            }
            if (cur !== sendBtn) return cur;
            return sendBtn.parentElement;
        }
        return null;
    }

    function cleanupChatInputSlowModeLayout(scopeRoot) {
        var root = scopeRoot || document;
        if (!root || typeof root.querySelectorAll !== 'function') return;
        root.querySelectorAll('[data-tp9-slow-bar]').forEach(function (el) {
            el.removeAttribute('data-tp9-slow-bar');
            el.removeAttribute('data-tp9-slow-text');
            if (el.style && typeof el.style.removeProperty === 'function') {
                el.style.removeProperty('--tp9-sb-pt');
                el.style.removeProperty('--tp9-sb-top');
                el.style.removeProperty('--tp9-sb-pl');
                el.style.removeProperty('--tp9-sb-pr');
            }
        });
        ['data-tp9-slow-anc', 'data-tp9-slow-notice', 'data-tp9-slow-mixed', 'data-tp9-slow-row', 'data-tp9-slow-tooltip'].forEach(function (attr) {
            root.querySelectorAll('[' + attr + ']').forEach(function (el) {
                el.removeAttribute(attr);
            });
        });
    }

    function applySlowBarHostPadding(barHost) {
        if (!barHost) return;
        if (barHost.getAttribute('data-tp9-slow-bar') !== '1') {
            var origPt = 0;
            var pl = '0px';
            var pr = '0px';
            try {
                var bcs = window.getComputedStyle(barHost);
                origPt = parseFloat(bcs.paddingTop) || 0;
                pl = bcs.paddingLeft || '0px';
                pr = bcs.paddingRight || '0px';
            } catch (e) {}
            if (barHost.style && typeof barHost.style.setProperty === 'function') {
                barHost.style.setProperty('--tp9-sb-pt', (origPt + 19) + 'px');
                barHost.style.setProperty('--tp9-sb-top', Math.max(2, origPt) + 'px');
                barHost.style.setProperty('--tp9-sb-pl', pl);
                barHost.style.setProperty('--tp9-sb-pr', pr);
            }
            barHost.setAttribute('data-tp9-slow-bar', '1');
        }
    }

    function syncChatInputSlowModeLayout(chatInputRoot) {
        var root = chatInputRoot || resolveChatInputAreaRoot();
        if (!root || scriptIsOff()) {
            cleanupChatInputSlowModeLayout(root);
            return;
        }

        var matchedEl = null;
        var mixedParent = null;
        var mixedRawText = '';

        var inspect = function (el) {
            if (!el || el.nodeType !== 1) return;
            if (el.id && el.id.indexOf('tp9') === 0) return;
            if (el.matches && el.matches(
                '[data-a-target="chat-input"], [contenteditable="true"], textarea, input, [role="listbox"], [role="dialog"], [data-test-selector="chat-input-tray"], .chat-input-tray__open'
            )) {
                return;
            }
            if (el.style && (el.style.display === 'none' || el.style.visibility === 'hidden')) return;

            var hasInteractiveChild = Boolean(
                el.querySelector && el.querySelector('button, input, textarea, [contenteditable="true"], [data-a-target="chat-input"]')
            );
            if (!hasInteractiveChild) {
                var txt = (el.textContent || '').trim();
                if (txt.length >= 10 && txt.length <= 140 && SLOW_SEND_COOLDOWN_RE.test(txt)) {
                    var visible = true;
                    if (typeof el.getBoundingClientRect === 'function') {
                        try {
                            visible = el.getBoundingClientRect().height > 0;
                        } catch (e) {}
                    }
                    if (visible) {
                        matchedEl = el;
                    }
                }
            } else if (el.childNodes && el.childNodes.length) {
                for (var n = 0; n < el.childNodes.length; n++) {
                    var cn = el.childNodes[n];
                    if (cn.nodeType === 3) {
                        var raw = (cn.nodeValue || '').trim();
                        if (raw.length >= 10 && raw.length <= 140 && SLOW_SEND_COOLDOWN_RE.test(raw)) {
                            mixedParent = el;
                            mixedRawText = raw;
                        }
                    }
                }
            }

            var ch = el.children;
            if (ch && ch.length) {
                for (var i = 0; i < ch.length; i++) {
                    inspect(ch[i]);
                }
            }
        };

        inspect(root);

        if (!matchedEl && !mixedParent) {
            cleanupChatInputSlowModeLayout(root);
            return;
        }

        var buttonsBar = resolveChatButtonsContainer(root);

        // Cas 1 : Élément dédié contenant le texte de compte à rebours (cas standard CoreUI Twitch)
        if (matchedEl) {
            var leafText = (matchedEl.textContent || '').trim();
            var noticeBox = matchedEl;
            while (
                noticeBox.parentElement &&
                noticeBox.parentElement !== buttonsBar &&
                noticeBox.parentElement !== root
            ) {
                var p = noticeBox.parentElement;
                if (p.querySelector && p.querySelector('button, input, textarea, [contenteditable="true"], [data-a-target="chat-input"]')) {
                    break;
                }
                if ((p.textContent || '').trim() !== leafText) {
                    break;
                }
                noticeBox = p;
            }

            if (noticeBox.__tp9OrigFloating === undefined) {
                var isBalloon = Boolean(noticeBox.closest && noticeBox.closest('[role="tooltip"], .tw-balloon'));
                var pos = '';
                try { pos = window.getComputedStyle(noticeBox).position; } catch (e) {}
                noticeBox.__tp9OrigFloating = isBalloon || pos === 'absolute' || pos === 'fixed';
            }

            if (noticeBox.__tp9OrigFloating) {
                var overflowsLeft = noticeBox.getAttribute('data-tp9-slow-tooltip') === '1';
                if (!overflowsLeft && typeof noticeBox.getBoundingClientRect === 'function' && typeof root.getBoundingClientRect === 'function') {
                    try {
                        overflowsLeft = noticeBox.getBoundingClientRect().left < root.getBoundingClientRect().left - 2;
                    } catch (e) {}
                }
                cleanupChatInputSlowModeLayout(root);
                if (overflowsLeft) {
                    noticeBox.setAttribute('data-tp9-slow-tooltip', '1');
                }
                return;
            }

            if (buttonsBar && buttonsBar.contains(noticeBox)) {
                applySlowBarHostPadding(buttonsBar);
                buttonsBar.removeAttribute('data-tp9-slow-text');
                root.querySelectorAll('[data-tp9-slow-anc], [data-tp9-slow-mixed], [data-tp9-slow-row], [data-tp9-slow-tooltip]').forEach(function (el) {
                    el.removeAttribute('data-tp9-slow-anc');
                    el.removeAttribute('data-tp9-slow-mixed');
                    el.removeAttribute('data-tp9-slow-row');
                    el.removeAttribute('data-tp9-slow-tooltip');
                });
                root.querySelectorAll('[data-tp9-slow-notice]').forEach(function (el) {
                    if (el !== noticeBox) el.removeAttribute('data-tp9-slow-notice');
                });
                var anc = noticeBox.parentElement;
                while (anc && anc !== buttonsBar && anc !== root) {
                    anc.setAttribute('data-tp9-slow-anc', '1');
                    anc = anc.parentElement;
                }
                noticeBox.setAttribute('data-tp9-slow-notice', '1');
                return;
            }

            cleanupChatInputSlowModeLayout(root);
            noticeBox.setAttribute('data-tp9-slow-row', '1');
            return;
        }

        // Cas 2 : Nœud #text brut partagé avec un bouton dans le même conteneur parent
        if (mixedParent && buttonsBar && buttonsBar.contains(mixedParent)) {
            applySlowBarHostPadding(buttonsBar);
            buttonsBar.setAttribute('data-tp9-slow-text', mixedRawText);
            mixedParent.setAttribute('data-tp9-slow-mixed', '1');
        }
    }

    function ensureChatInputSlowModeObserver() {
        var root = resolveChatInputAreaRoot();
        if (!root) return;
        if (root !== bttvSlowInputAreaNode) {
            if (bttvSlowInputObserver) {
                try { bttvSlowInputObserver.disconnect(); } catch (e) {}
            }
            bttvSlowInputAreaNode = root;
            bttvSlowInputObserver = new MutationObserver(function (records) {
                if (scriptIsOff()) return;
                var relevant = false;
                for (var i = 0; i < records.length; i++) {
                    var rt = records[i].target;
                    var el = rt && rt.nodeType === 1 ? rt : (rt && rt.parentElement);
                    if (!el) continue;
                    if (el.id === 'tp9-chat-input-mirror' || (el.closest && el.closest('[data-a-target="chat-input"], #tp9-chat-input-mirror'))) {
                        continue;
                    }
                    relevant = true;
                    break;
                }
                if (relevant) {
                    syncChatInputSlowModeLayout(root);
                }
            });
            try {
                bttvSlowInputObserver.observe(root, { childList: true, subtree: true, characterData: true });
            } catch (e) {}
        }
        syncChatInputSlowModeLayout(root);
    }

    // Insertion de texte dans le champ de tchat Twitch (compatible Slate contenteditable & React textarea)
    function insertTextIntoTwitchChat(textToInsert, replaceAll) {
        var input = document.querySelector('[data-a-target="chat-input"]');
        if (!input) return false;
        input.focus();

        if (input.tagName === 'TEXTAREA' || input.tagName === 'INPUT') {
            var cur = input.value || '';
            var val = replaceAll ? (textToInsert ? textToInsert + ' ' : '') : (cur + (cur && !cur.endsWith(' ') ? ' ' : '') + textToInsert + ' ');
            var proto = input.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
            var setter = Object.getOwnPropertyDescriptor(proto, 'value') && Object.getOwnPropertyDescriptor(proto, 'value').set;
            if (setter) setter.call(input, val);
            else input.value = val;
            input.dispatchEvent(new Event('input', { bubbles: true }));
            updateChatInputEmoteMirror();
            return true;
        }

        // Éditeur Slate contenteditable de Twitch
        try {
            var sel = window.getSelection();
            var existingText = (input.textContent || '');
            var prefix = (!replaceAll && existingText.trim().length > 0 && !existingText.endsWith(' ')) ? ' ' : '';
            var finalStr = replaceAll ? (textToInsert ? textToInsert + ' ' : '') : (prefix + textToInsert + ' ');

            if (replaceAll) {
                // Vide la ligne courante dans le modèle interne de Slate avant d'insérer le texte de remplacement
                if (sel) {
                    var endR = document.createRange();
                    endR.selectNodeContents(input);
                    endR.collapse(false);
                    sel.removeAllRanges();
                    sel.addRange(endR);
                }
                input.dispatchEvent(new InputEvent('beforeinput', {
                    bubbles: true,
                    cancelable: true,
                    inputType: 'deleteHardLineBackward'
                }));
                input.dispatchEvent(new InputEvent('beforeinput', {
                    bubbles: true,
                    cancelable: true,
                    inputType: 'deleteHardLineForward'
                }));
                if ((input.textContent || '').trim().length > 0) {
                    document.execCommand('selectAll', false, null);
                    document.execCommand('delete', false, null);
                }
            } else if (sel) {
                if (bttvSavedChatRange && input.contains(bttvSavedChatRange.commonAncestorContainer)) {
                    sel.removeAllRanges();
                    sel.addRange(bttvSavedChatRange);
                } else {
                    var endRange = document.createRange();
                    endRange.selectNodeContents(input);
                    endRange.collapse(false);
                    sel.removeAllRanges();
                    sel.addRange(endRange);
                }
            }

            if (finalStr) {
                var beforeEv = new InputEvent('beforeinput', {
                    bubbles: true,
                    cancelable: true,
                    inputType: 'insertText',
                    data: finalStr
                });
                input.dispatchEvent(beforeEv);
                if (!beforeEv.defaultPrevented) {
                    document.execCommand('insertText', false, finalStr);
                }
            }
            if (sel && sel.rangeCount > 0) {
                bttvSavedChatRange = sel.getRangeAt(0).cloneRange();
            }
            updateChatInputEmoteMirror();
            setTimeout(updateChatInputEmoteMirror, 25);
            return true;
        } catch (e) {}
        return false;
    }

    var EMOJI_COMPACT_DB = {
        people: [
            "😀:grinning,smile,happy;😃:smiley,happy,joy;😄:smile,happy,joy;😁:grin;😆:laughing,satisfied,happy,haha",
            "😅:sweat_smile,hot;🤣:rofl,lol,laughing;😂:joy,tears;🙂:slightly_smiling_face;🙃:upside_down_face",
            "🫠:melting_face,sarcasm,dread;😉:wink,flirt;😊:blush,proud;😇:innocent,angel",
            "🥰:smiling_face_with_three_hearts,love;😍:heart_eyes,love,crush;🤩:star_struck,eyes;😘:kissing_heart,flirt",
            "😗:kissing;☺\ufe0f:relaxed,blush,pleased;😚:kissing_closed_eyes;😙:kissing_smiling_eyes;🥲:smiling_face_with_tear",
            "😋:yum,tongue,lick;😛:stuck_out_tongue;😜:stuck_out_tongue_winking_eye,prank,silly;🤪:zany_face,goofy,wacky",
            "😝:stuck_out_tongue_closed_eyes,prank;🤑:money_mouth_face,rich;🤗:hugs;🤭:hand_over_mouth,quiet,whoops",
            "🫢:face_with_open_eyes_and_hand_over_mouth,gasp,shock;🫣:face_with_peeking_eye;🤫:shushing_face,silence,quiet",
            "🤔:thinking;🫡:saluting_face,respect;🤐:zipper_mouth_face,silence,hush;🤨:raised_eyebrow,suspicious",
            "😐:neutral_face,meh;😑:expressionless;😶:no_mouth,mute,silence;🫥:dotted_line_face,invisible",
            "😶\u200d🌫\ufe0f:face_in_clouds;😏:smirk,smug;😒:unamused,meh;🙄:roll_eyes;😬:grimacing;😮\u200d💨:face_exhaling",
            "🤥:lying_face,liar;🫨:shaking_face,shock;😌:relieved,whew;😔:pensive;😪:sleepy,tired;🤤:drooling_face",
            "😴:sleeping,zzz;😷:mask,sick,ill;🤒:face_with_thermometer,sick;🤕:face_with_head_bandage,hurt",
            "🤢:nauseated_face,sick,barf;🤮:vomiting_face,barf,sick;🤧:sneezing_face,achoo,sick;🥵:hot_face,heat,sweating",
            "🥶:cold_face,freezing,ice;😵:dizzy_face;🥴:woozy_face,groggy;😵\u200d💫:face_with_spiral_eyes",
            "🤯:exploding_head,mind,blown;🤠:cowboy_hat_face;🥳:partying_face,celebration,birthday;🥸:disguised_face",
            "😎:sunglasses,cool;🤓:nerd_face,geek,glasses;🧐:monocle_face;😕:confused;🫤:face_with_diagonal_mouth,confused",
            "😟:worried,nervous;🙁:slightly_frowning_face;☹\ufe0f:frowning_face;😮:open_mouth,surprise,impressed",
            "😯:hushed,silence,speechless;😲:astonished,amazed,gasp;😳:flushed;🥺:pleading_face,puppy,eyes",
            "🥹:face_holding_back_tears,tears,gratitude;😦:frowning;😧:anguished,stunned;😨:fearful,scared,shocked",
            "😰:cold_sweat,nervous;😥:disappointed_relieved,phew,sweat;😢:cry,sad,tear;😭:sob,sad,cry",
            "😱:scream,horror,shocked;😖:confounded;😣:persevere,struggling;😞:disappointed,sad;😓:sweat;😩:weary,tired",
            "😫:tired_face,upset,whine;🥱:yawning_face;😤:triumph,smug;😡:rage,pout,angry;😠:angry,mad,annoyed",
            "🤬:cursing_face,foul;😈:smiling_imp,devil,evil;👿:imp,angry,devil;💀:skull,dead,danger",
            "☠\ufe0f:skull_and_crossbones,danger,pirate;💩:hankey,poop,shit,crap;🤡:clown_face;👹:japanese_ogre,monster",
            "👺:japanese_goblin;👻:ghost,halloween;👽:alien,ufo;👾:space_invader,game,retro;🤖:robot;😺:smiley_cat",
            "😸:smile_cat;😹:joy_cat;😻:heart_eyes_cat;😼:smirk_cat;😽:kissing_cat;🙀:scream_cat,horror",
            "😿:crying_cat_face,sad,tear;😾:pouting_cat;🙈:see_no_evil,monkey,blind;🙉:hear_no_evil,monkey,deaf",
            "🙊:speak_no_evil,monkey,mute;💌:love_letter,email,envelope;💘:cupid,love,heart;💝:gift_heart,chocolates",
            "💖:sparkling_heart;💗:heartpulse;💓:heartbeat;💞:revolving_hearts;💕:two_hearts;💟:heart_decoration",
            "❣\ufe0f:heavy_heart_exclamation;💔:broken_heart;❤\ufe0f\u200d🔥:heart_on_fire;❤\ufe0f\u200d🩹:mending_heart;❤\ufe0f:heart,love;🩷:pink_heart",
            "🧡:orange_heart;💛:yellow_heart;💚:green_heart;💙:blue_heart;🩵:light_blue_heart;💜:purple_heart;🤎:brown_heart",
            "🖤:black_heart;🩶:grey_heart;🤍:white_heart;💋:kiss,lipstick;💯:100,score,perfect;💢:anger,angry",
            "💥:boom,collision,explode;💫:dizzy,star;💦:sweat_drops,water,workout;💨:dash,wind,blow;🕳\ufe0f:hole",
            "💬:speech_balloon,comment;👁\ufe0f\u200d🗨\ufe0f:eye_speech_bubble;🗨\ufe0f:left_speech_bubble;🗯\ufe0f:right_anger_bubble",
            "💭:thought_balloon,thinking;💤:zzz,sleeping;👋:wave,goodbye;🤚:raised_back_of_hand",
            "🖐\ufe0f:raised_hand_with_fingers_splayed;✋:hand,raised_hand,highfive,stop;🖖:vulcan_salute,prosper,spock",
            "🫱:rightwards_hand;🫲:leftwards_hand;🫳:palm_down_hand;🫴:palm_up_hand;🫷:leftwards_pushing_hand",
            "🫸:rightwards_pushing_hand;👌:ok_hand;🤌:pinched_fingers;🤏:pinching_hand;✌\ufe0f:v,victory,peace",
            "🤞:crossed_fingers,luck,hopeful;🫰:hand_with_index_finger_and_thumb_crossed;🤟:love_you_gesture;🤘:metal",
            "🤙:call_me_hand;👈:point_left;👉:point_right;👆:point_up_2;🖕:middle_finger,fu;👇:point_down;☝\ufe0f:point_up",
            "🫵:index_pointing_at_the_viewer;👍:+1,thumbsup,approve,ok;👎:-1,thumbsdown,disapprove,bury",
            "✊:fist_raised,fist,power;👊:fist_oncoming,facepunch,punch,attack;🤛:fist_left;🤜:fist_right",
            "👏:clap,praise,applause;🙌:raised_hands,hooray;🫶:heart_hands,love;👐:open_hands;🤲:palms_up_together",
            "🤝:handshake,deal;🙏:pray,please,hope;✍\ufe0f:writing_hand;💅:nail_care,beauty,manicure;🤳:selfie",
            "💪:muscle,flex,bicep;🦾:mechanical_arm;🦿:mechanical_leg;🦵:leg;🦶:foot;👂:ear,hear,sound",
            "🦻:ear_with_hearing_aid;👃:nose,smell;🧠:brain;🫀:anatomical_heart;🫁:lungs;🦷:tooth;🦴:bone;👀:eyes,look,see",
            "👁\ufe0f:eye;👅:tongue,taste;👄:lips,kiss;🫦:biting_lip;👶:baby,child,newborn;🧒:child;👦:boy,child;👧:girl,child",
            "🧑:adult;👱:blond_haired_person;👨:man,mustache,father;🧔:bearded_person;🧔\u200d♂\ufe0f:man_beard;🧔\u200d♀\ufe0f:woman_beard",
            "👨\u200d🦰:red_haired_man;👨\u200d🦱:curly_haired_man;👨\u200d🦳:white_haired_man;👨\u200d🦲:bald_man;👩:woman,girls",
            "👩\u200d🦰:red_haired_woman;🧑\u200d🦰:person_red_hair;👩\u200d🦱:curly_haired_woman;🧑\u200d🦱:person_curly_hair",
            "👩\u200d🦳:white_haired_woman;🧑\u200d🦳:person_white_hair;👩\u200d🦲:bald_woman;🧑\u200d🦲:person_bald",
            "👱\u200d♀\ufe0f:blond_haired_woman,blonde_woman;👱\u200d♂\ufe0f:blond_haired_man;🧓:older_adult;👴:older_man;👵:older_woman",
            "🙍:frowning_person;🙍\u200d♂\ufe0f:frowning_man;🙍\u200d♀\ufe0f:frowning_woman;🙎:pouting_face;🙎\u200d♂\ufe0f:pouting_man;🙎\u200d♀\ufe0f:pouting_woman",
            "🙅:no_good,stop,halt;🙅\u200d♂\ufe0f:no_good_man,ng_man,stop,halt;🙅\u200d♀\ufe0f:no_good_woman,ng_woman,stop,halt;🙆:ok_person",
            "🙆\u200d♂\ufe0f:ok_man;🙆\u200d♀\ufe0f:ok_woman;💁:tipping_hand_person,information_desk_person",
            "💁\u200d♂\ufe0f:tipping_hand_man,sassy_man,information;💁\u200d♀\ufe0f:tipping_hand_woman,sassy_woman,information;🙋:raising_hand",
            "🙋\u200d♂\ufe0f:raising_hand_man;🙋\u200d♀\ufe0f:raising_hand_woman;🧏:deaf_person;🧏\u200d♂\ufe0f:deaf_man;🧏\u200d♀\ufe0f:deaf_woman",
            "🙇:bow,respect,thanks;🙇\u200d♂\ufe0f:bowing_man,respect,thanks;🙇\u200d♀\ufe0f:bowing_woman,respect,thanks;🤦:facepalm",
            "🤦\u200d♂\ufe0f:man_facepalming;🤦\u200d♀\ufe0f:woman_facepalming;🤷:shrug;🤷\u200d♂\ufe0f:man_shrugging;🤷\u200d♀\ufe0f:woman_shrugging",
            "🧑\u200d⚕\ufe0f:health_worker;👨\u200d⚕\ufe0f:man_health_worker,doctor,nurse;👩\u200d⚕\ufe0f:woman_health_worker,doctor,nurse;🧑\u200d🎓:student",
            "👨\u200d🎓:man_student,graduation;👩\u200d🎓:woman_student,graduation;🧑\u200d🏫:teacher;👨\u200d🏫:man_teacher,school,professor",
            "👩\u200d🏫:woman_teacher,school,professor;🧑\u200d⚖\ufe0f:judge;👨\u200d⚖\ufe0f:man_judge,justice;👩\u200d⚖\ufe0f:woman_judge,justice;🧑\u200d🌾:farmer",
            "👨\u200d🌾:man_farmer;👩\u200d🌾:woman_farmer;🧑\u200d🍳:cook;👨\u200d🍳:man_cook,chef;👩\u200d🍳:woman_cook,chef;🧑\u200d🔧:mechanic",
            "👨\u200d🔧:man_mechanic;👩\u200d🔧:woman_mechanic;🧑\u200d🏭:factory_worker;👨\u200d🏭:man_factory_worker;👩\u200d🏭:woman_factory_worker",
            "🧑\u200d💼:office_worker;👨\u200d💼:man_office_worker,business;👩\u200d💼:woman_office_worker,business;🧑\u200d🔬:scientist",
            "👨\u200d🔬:man_scientist,research;👩\u200d🔬:woman_scientist,research;🧑\u200d💻:technologist;👨\u200d💻:man_technologist,coder",
            "👩\u200d💻:woman_technologist,coder;🧑\u200d🎤:singer;👨\u200d🎤:man_singer,rockstar;👩\u200d🎤:woman_singer,rockstar;🧑\u200d🎨:artist",
            "👨\u200d🎨:man_artist,painter;👩\u200d🎨:woman_artist,painter;🧑\u200d✈\ufe0f:pilot;👨\u200d✈\ufe0f:man_pilot;👩\u200d✈\ufe0f:woman_pilot",
            "🧑\u200d🚀:astronaut;👨\u200d🚀:man_astronaut,space;👩\u200d🚀:woman_astronaut,space;🧑\u200d🚒:firefighter;👨\u200d🚒:man_firefighter",
            "👩\u200d🚒:woman_firefighter;👮:police_officer,cop,law;👮\u200d♂\ufe0f:policeman,law,cop;👮\u200d♀\ufe0f:policewoman,law,cop",
            "🕵\ufe0f:detective,sleuth;🕵\ufe0f\u200d♂\ufe0f:male_detective,sleuth;🕵\ufe0f\u200d♀\ufe0f:female_detective,sleuth;💂:guard;💂\u200d♂\ufe0f:guardsman",
            "💂\u200d♀\ufe0f:guardswoman;🥷:ninja;👷:construction_worker,helmet;👷\u200d♂\ufe0f:construction_worker_man,helmet",
            "👷\u200d♀\ufe0f:construction_worker_woman,helmet;🫅:person_with_crown;🤴:prince,crown,royal;👸:princess,crown,royal",
            "👳:person_with_turban;👳\u200d♂\ufe0f:man_with_turban;👳\u200d♀\ufe0f:woman_with_turban;👲:man_with_gua_pi_mao",
            "🧕:woman_with_headscarf,hijab;🤵:person_in_tuxedo,groom,marriage;🤵\u200d♂\ufe0f:man_in_tuxedo;🤵\u200d♀\ufe0f:woman_in_tuxedo",
            "👰:person_with_veil,marriage,wedding;👰\u200d♂\ufe0f:man_with_veil;👰\u200d♀\ufe0f:woman_with_veil,bride_with_veil;🤰:pregnant_woman",
            "🫃:pregnant_man;🫄:pregnant_person;🤱:breast_feeding,nursing;👩\u200d🍼:woman_feeding_baby;👨\u200d🍼:man_feeding_baby",
            "🧑\u200d🍼:person_feeding_baby;👼:angel;🎅:santa,christmas;🤶:mrs_claus,santa;🧑\u200d🎄:mx_claus;🦸:superhero",
            "🦸\u200d♂\ufe0f:superhero_man;🦸\u200d♀\ufe0f:superhero_woman;🦹:supervillain;🦹\u200d♂\ufe0f:supervillain_man;🦹\u200d♀\ufe0f:supervillain_woman",
            "🧙:mage,wizard;🧙\u200d♂\ufe0f:mage_man,wizard;🧙\u200d♀\ufe0f:mage_woman,wizard;🧚:fairy;🧚\u200d♂\ufe0f:fairy_man;🧚\u200d♀\ufe0f:fairy_woman",
            "🧛:vampire;🧛\u200d♂\ufe0f:vampire_man;🧛\u200d♀\ufe0f:vampire_woman;🧜:merperson;🧜\u200d♂\ufe0f:merman;🧜\u200d♀\ufe0f:mermaid;🧝:elf;🧝\u200d♂\ufe0f:elf_man",
            "🧝\u200d♀\ufe0f:elf_woman;🧞:genie;🧞\u200d♂\ufe0f:genie_man;🧞\u200d♀\ufe0f:genie_woman;🧟:zombie;🧟\u200d♂\ufe0f:zombie_man;🧟\u200d♀\ufe0f:zombie_woman",
            "🧌:troll;💆:massage,spa;💆\u200d♂\ufe0f:massage_man,spa;💆\u200d♀\ufe0f:massage_woman,spa;💇:haircut,beauty;💇\u200d♂\ufe0f:haircut_man",
            "💇\u200d♀\ufe0f:haircut_woman;🚶:walking;🚶\u200d♂\ufe0f:walking_man;🚶\u200d♀\ufe0f:walking_woman;🧍:standing_person;🧍\u200d♂\ufe0f:standing_man",
            "🧍\u200d♀\ufe0f:standing_woman;🧎:kneeling_person;🧎\u200d♂\ufe0f:kneeling_man;🧎\u200d♀\ufe0f:kneeling_woman;🧑\u200d🦯:person_with_probing_cane",
            "👨\u200d🦯:man_with_probing_cane;👩\u200d🦯:woman_with_probing_cane;🧑\u200d🦼:person_in_motorized_wheelchair",
            "👨\u200d🦼:man_in_motorized_wheelchair;👩\u200d🦼:woman_in_motorized_wheelchair;🧑\u200d🦽:person_in_manual_wheelchair",
            "👨\u200d🦽:man_in_manual_wheelchair;👩\u200d🦽:woman_in_manual_wheelchair;🏃:runner,running,exercise,workout",
            "🏃\u200d♂\ufe0f:running_man,exercise,workout;🏃\u200d♀\ufe0f:running_woman,exercise,workout;💃:woman_dancing,dancer,dress",
            "🕺:man_dancing,dancer;🕴\ufe0f:business_suit_levitating;👯:dancers,bunny;👯\u200d♂\ufe0f:dancing_men,bunny",
            "👯\u200d♀\ufe0f:dancing_women,bunny;🧖:sauna_person,steamy;🧖\u200d♂\ufe0f:sauna_man,steamy;🧖\u200d♀\ufe0f:sauna_woman,steamy",
            "🧗:climbing,bouldering;🧗\u200d♂\ufe0f:climbing_man,bouldering;🧗\u200d♀\ufe0f:climbing_woman,bouldering;🤺:person_fencing",
            "🏇:horse_racing;⛷\ufe0f:skier;🏂:snowboarder;🏌\ufe0f:golfing;🏌\ufe0f\u200d♂\ufe0f:golfing_man;🏌\ufe0f\u200d♀\ufe0f:golfing_woman;🏄:surfer",
            "🏄\u200d♂\ufe0f:surfing_man;🏄\u200d♀\ufe0f:surfing_woman;🚣:rowboat;🚣\u200d♂\ufe0f:rowing_man;🚣\u200d♀\ufe0f:rowing_woman;🏊:swimmer",
            "🏊\u200d♂\ufe0f:swimming_man;🏊\u200d♀\ufe0f:swimming_woman;⛹\ufe0f:bouncing_ball_person,basketball",
            "⛹\ufe0f\u200d♂\ufe0f:bouncing_ball_man,basketball_man;⛹\ufe0f\u200d♀\ufe0f:bouncing_ball_woman,basketball_woman;🏋\ufe0f:weight_lifting,gym,workout",
            "🏋\ufe0f\u200d♂\ufe0f:weight_lifting_man,gym,workout;🏋\ufe0f\u200d♀\ufe0f:weight_lifting_woman,gym,workout;🚴:bicyclist;🚴\u200d♂\ufe0f:biking_man",
            "🚴\u200d♀\ufe0f:biking_woman;🚵:mountain_bicyclist;🚵\u200d♂\ufe0f:mountain_biking_man;🚵\u200d♀\ufe0f:mountain_biking_woman;🤸:cartwheeling",
            "🤸\u200d♂\ufe0f:man_cartwheeling;🤸\u200d♀\ufe0f:woman_cartwheeling;🤼:wrestling;🤼\u200d♂\ufe0f:men_wrestling;🤼\u200d♀\ufe0f:women_wrestling",
            "🤽:water_polo;🤽\u200d♂\ufe0f:man_playing_water_polo;🤽\u200d♀\ufe0f:woman_playing_water_polo;🤾:handball_person",
            "🤾\u200d♂\ufe0f:man_playing_handball;🤾\u200d♀\ufe0f:woman_playing_handball;🤹:juggling_person;🤹\u200d♂\ufe0f:man_juggling",
            "🤹\u200d♀\ufe0f:woman_juggling;🧘:lotus_position,meditation;🧘\u200d♂\ufe0f:lotus_position_man,meditation",
            "🧘\u200d♀\ufe0f:lotus_position_woman,meditation;🛀:bath,shower;🛌:sleeping_bed;🧑\u200d🤝\u200d🧑:people_holding_hands,couple,date",
            "👭:two_women_holding_hands,couple,date;👫:couple,date;👬:two_men_holding_hands,couple,date;💏:couplekiss",
            "👩\u200d❤\ufe0f\u200d💋\u200d👨:couplekiss_man_woman;👨\u200d❤\ufe0f\u200d💋\u200d👨:couplekiss_man_man;👩\u200d❤\ufe0f\u200d💋\u200d👩:couplekiss_woman_woman",
            "💑:couple_with_heart;👩\u200d❤\ufe0f\u200d👨:couple_with_heart_woman_man;👨\u200d❤\ufe0f\u200d👨:couple_with_heart_man_man",
            "👩\u200d❤\ufe0f\u200d👩:couple_with_heart_woman_woman;👪:family,home,parents;👨\u200d👩\u200d👦:family_man_woman_boy",
            "👨\u200d👩\u200d👧:family_man_woman_girl;👨\u200d👩\u200d👧\u200d👦:family_man_woman_girl_boy;👨\u200d👩\u200d👦\u200d👦:family_man_woman_boy_boy",
            "👨\u200d👩\u200d👧\u200d👧:family_man_woman_girl_girl;👨\u200d👨\u200d👦:family_man_man_boy;👨\u200d👨\u200d👧:family_man_man_girl",
            "👨\u200d👨\u200d👧\u200d👦:family_man_man_girl_boy;👨\u200d👨\u200d👦\u200d👦:family_man_man_boy_boy;👨\u200d👨\u200d👧\u200d👧:family_man_man_girl_girl",
            "👩\u200d👩\u200d👦:family_woman_woman_boy;👩\u200d👩\u200d👧:family_woman_woman_girl;👩\u200d👩\u200d👧\u200d👦:family_woman_woman_girl_boy",
            "👩\u200d👩\u200d👦\u200d👦:family_woman_woman_boy_boy;👩\u200d👩\u200d👧\u200d👧:family_woman_woman_girl_girl;👨\u200d👦:family_man_boy",
            "👨\u200d👦\u200d👦:family_man_boy_boy;👨\u200d👧:family_man_girl;👨\u200d👧\u200d👦:family_man_girl_boy;👨\u200d👧\u200d👧:family_man_girl_girl",
            "👩\u200d👦:family_woman_boy;👩\u200d👦\u200d👦:family_woman_boy_boy;👩\u200d👧:family_woman_girl;👩\u200d👧\u200d👦:family_woman_girl_boy",
            "👩\u200d👧\u200d👧:family_woman_girl_girl;🗣\ufe0f:speaking_head;👤:bust_in_silhouette,user;👥:busts_in_silhouette,users,group",
            "🫂:people_hugging;👣:footprints,feet,tracks"
        ].join(';'),
        nature: [
            "🐵:monkey_face;🐒:monkey;🦍:gorilla;🦧:orangutan;🐶:dog,pet;🐕:dog2;🦮:guide_dog;🐕\u200d🦺:service_dog",
            "🐩:poodle,dog;🐺:wolf;🦊:fox_face;🦝:raccoon;🐱:cat,pet;🐈:cat2;🐈\u200d⬛:black_cat;🦁:lion;🐯:tiger;🐅:tiger2",
            "🐆:leopard;🐴:horse;🫎:moose,canada;🫏:donkey,mule;🐎:racehorse,speed;🦄:unicorn;🦓:zebra;🦌:deer;🦬:bison",
            "🐮:cow;🐂:ox;🐃:water_buffalo;🐄:cow2;🐷:pig;🐖:pig2;🐗:boar;🐽:pig_nose;🐏:ram;🐑:sheep;🐐:goat",
            "🐪:dromedary_camel,desert;🐫:camel;🦙:llama;🦒:giraffe;🐘:elephant;🦣:mammoth;🦏:rhinoceros;🦛:hippopotamus",
            "🐭:mouse;🐁:mouse2;🐀:rat;🐹:hamster,pet;🐰:rabbit,bunny;🐇:rabbit2;🐿\ufe0f:chipmunk;🦫:beaver;🦔:hedgehog;🦇:bat",
            "🐻:bear;🐻\u200d❄\ufe0f:polar_bear;🐨:koala;🐼:panda_face;🦥:sloth;🦦:otter;🦨:skunk;🦘:kangaroo;🦡:badger",
            "🐾:feet,paw_prints;🦃:turkey,thanksgiving;🐔:chicken;🐓:rooster;🐣:hatching_chick;🐤:baby_chick;🐥:hatched_chick",
            "🐦:bird;🐧:penguin;🕊\ufe0f:dove,peace;🦅:eagle;🦆:duck;🦢:swan;🦉:owl;🦤:dodo;🪶:feather;🦩:flamingo;🦚:peacock",
            "🦜:parrot;🪽:wing,fly;🐦\u200d⬛:black_bird;🪿:goose,honk;🐸:frog;🐊:crocodile;🐢:turtle,slow;🦎:lizard;🐍:snake",
            "🐲:dragon_face;🐉:dragon;🦕:sauropod,dinosaur;🦖:t-rex,dinosaur;🐳:whale,sea;🐋:whale2;🐬:dolphin,flipper",
            "🦭:seal;🐟:fish;🐠:tropical_fish;🐡:blowfish;🦈:shark;🐙:octopus;🐚:shell,sea,beach;🪸:coral;🪼:jellyfish",
            "🐌:snail,slow;🦋:butterfly;🐛:bug;🐜:ant;🐝:bee,honeybee;🪲:beetle;🐞:lady_beetle,bug;🦗:cricket;🪳:cockroach",
            "🕷\ufe0f:spider;🕸\ufe0f:spider_web;🦂:scorpion;🦟:mosquito;🪰:fly;🪱:worm;🦠:microbe,germ;💐:bouquet,flowers",
            "🌸:cherry_blossom,flower,spring;💮:white_flower;🪷:lotus;🏵\ufe0f:rosette;🌹:rose,flower;🥀:wilted_flower;🌺:hibiscus",
            "🌻:sunflower;🌼:blossom;🌷:tulip,flower;🪻:hyacinth;🌱:seedling,plant;🪴:potted_plant;🌲:evergreen_tree,wood",
            "🌳:deciduous_tree,wood;🌴:palm_tree;🌵:cactus;🌾:ear_of_rice;🌿:herb;☘\ufe0f:shamrock;🍀:four_leaf_clover,luck",
            "🍁:maple_leaf,canada;🍂:fallen_leaf,autumn;🍃:leaves,leaf;🪹:empty_nest;🪺:nest_with_eggs;🍄:mushroom,fungus"
        ].join(';'),
        food: [
            "🍇:grapes;🍈:melon;🍉:watermelon;🍊:tangerine,orange,mandarin;🍋:lemon;🍌:banana,fruit;🍍:pineapple;🥭:mango",
            "🍎:apple;🍏:green_apple,fruit;🍐:pear;🍑:peach;🍒:cherries,fruit;🍓:strawberry,fruit;🫐:blueberries",
            "🥝:kiwi_fruit;🍅:tomato;🫒:olive;🥥:coconut;🥑:avocado;🍆:eggplant,aubergine;🥔:potato;🥕:carrot;🌽:corn",
            "🌶\ufe0f:hot_pepper,spicy;🫑:bell_pepper;🥒:cucumber;🥬:leafy_green;🥦:broccoli;🧄:garlic;🧅:onion;🥜:peanuts",
            "🫘:beans;🌰:chestnut;🫚:ginger_root;🫛:pea_pod;🍞:bread,toast;🥐:croissant;🥖:baguette_bread;🫓:flatbread",
            "🥨:pretzel;🥯:bagel;🥞:pancakes;🧇:waffle;🧀:cheese;🍖:meat_on_bone;🍗:poultry_leg,meat,chicken;🥩:cut_of_meat",
            "🥓:bacon;🍔:hamburger,burger;🍟:fries;🍕:pizza;🌭:hotdog;🥪:sandwich;🌮:taco;🌯:burrito;🫔:tamale",
            "🥙:stuffed_flatbread;🧆:falafel;🥚:egg;🍳:fried_egg,breakfast;🥘:shallow_pan_of_food,paella,curry;🍲:stew",
            "🫕:fondue;🥣:bowl_with_spoon;🥗:green_salad;🍿:popcorn;🧈:butter;🧂:salt;🥫:canned_food;🍱:bento;🍘:rice_cracker",
            "🍙:rice_ball;🍚:rice;🍛:curry;🍜:ramen,noodle;🍝:spaghetti,pasta;🍠:sweet_potato;🍢:oden;🍣:sushi",
            "🍤:fried_shrimp,tempura;🍥:fish_cake;🥮:moon_cake;🍡:dango;🥟:dumpling;🥠:fortune_cookie;🥡:takeout_box;🦀:crab",
            "🦞:lobster;🦐:shrimp;🦑:squid;🦪:oyster;🍦:icecream;🍧:shaved_ice;🍨:ice_cream;🍩:doughnut;🍪:cookie",
            "🎂:birthday,party;🍰:cake,dessert;🧁:cupcake;🥧:pie;🍫:chocolate_bar;🍬:candy,sweet;🍭:lollipop;🍮:custard",
            "🍯:honey_pot;🍼:baby_bottle,milk;🥛:milk_glass;☕:coffee,cafe,espresso;🫖:teapot;🍵:tea,green,breakfast;🍶:sake",
            "🍾:champagne,bottle,bubbly;🍷:wine_glass;🍸:cocktail,drink;🍹:tropical_drink,summer,vacation;🍺:beer,drink",
            "🍻:beers,drinks;🥂:clinking_glasses,cheers,toast;🥃:tumbler_glass,whisky;🫗:pouring_liquid;🥤:cup_with_straw",
            "🧋:bubble_tea;🧃:beverage_box;🧉:mate;🧊:ice_cube;🥢:chopsticks;🍽\ufe0f:plate_with_cutlery,dining,dinner",
            "🍴:fork_and_knife,cutlery;🥄:spoon;🔪:hocho,knife,cut,chop;🫙:jar;🏺:amphora"
        ].join(';'),
        activities: [
            "🎃:jack_o_lantern,halloween;🎄:christmas_tree;🎆:fireworks,festival,celebration;🎇:sparkler;🧨:firecracker",
            "✨:sparkles,shiny;🎈:balloon,party,birthday;🎉:tada,hooray,party;🎊:confetti_ball;🎋:tanabata_tree;🎍:bamboo",
            "🎎:dolls;🎏:flags;🎐:wind_chime;🎑:rice_scene;🧧:red_envelope;🎀:ribbon;🎁:gift,present,birthday",
            "🎗\ufe0f:reminder_ribbon;🎟\ufe0f:tickets;🎫:ticket;🎖\ufe0f:medal_military;🏆:trophy,award,contest;🏅:medal_sports,gold,winner",
            "🥇:1st_place_medal,gold;🥈:2nd_place_medal,silver;🥉:3rd_place_medal,bronze;⚽:soccer,sports;⚾:baseball,sports",
            "🥎:softball;🏀:basketball,sports;🏐:volleyball;🏈:football,sports;🏉:rugby_football;🎾:tennis,sports",
            "🥏:flying_disc;🎳:bowling;🏏:cricket_game;🏑:field_hockey;🏒:ice_hockey;🥍:lacrosse;🏓:ping_pong;🏸:badminton",
            "🥊:boxing_glove;🥋:martial_arts_uniform;🥅:goal_net;⛳:golf;⛸\ufe0f:ice_skate,skating;🎣:fishing_pole_and_fish",
            "🤿:diving_mask;🎽:running_shirt_with_sash,marathon;🎿:ski;🛷:sled;🥌:curling_stone;🎯:dart,target;🪀:yo_yo",
            "🪁:kite;🔫:gun,shoot,weapon;🎱:8ball,pool,billiards;🔮:crystal_ball,fortune;🪄:magic_wand",
            "🎮:video_game,play,controller;🕹\ufe0f:joystick;🎰:slot_machine;🎲:game_die,dice,gambling;🧩:jigsaw;🧸:teddy_bear",
            "🪅:pinata;🪩:mirror_ball,disco,party;🪆:nesting_dolls;♠\ufe0f:spades;♥\ufe0f:hearts;♦\ufe0f:diamonds;♣\ufe0f:clubs;♟\ufe0f:chess_pawn",
            "🃏:black_joker;🀄:mahjong;🎴:flower_playing_cards;🎭:performing_arts,theater,drama;🖼\ufe0f:framed_picture",
            "🎨:art,design,paint;🧵:thread;🪡:sewing_needle;🧶:yarn;🪢:knot"
        ].join(';'),
        travel: [
            "🌍:earth_africa,globe,world;🌎:earth_americas,globe,world;🌏:earth_asia,globe,world",
            "🌐:globe_with_meridians,world,global;🗺\ufe0f:world_map,travel;🗾:japan;🧭:compass;🏔\ufe0f:mountain_snow;⛰\ufe0f:mountain",
            "🌋:volcano;🗻:mount_fuji;🏕\ufe0f:camping;🏖\ufe0f:beach_umbrella;🏜\ufe0f:desert;🏝\ufe0f:desert_island;🏞\ufe0f:national_park",
            "🏟\ufe0f:stadium;🏛\ufe0f:classical_building;🏗\ufe0f:building_construction;🧱:bricks;🪨:rock;🪵:wood;🛖:hut;🏘\ufe0f:houses",
            "🏚\ufe0f:derelict_house;🏠:house;🏡:house_with_garden;🏢:office;🏣:post_office;🏤:european_post_office;🏥:hospital",
            "🏦:bank;🏨:hotel;🏩:love_hotel;🏪:convenience_store;🏫:school;🏬:department_store;🏭:factory;🏯:japanese_castle",
            "🏰:european_castle;💒:wedding,marriage;🗼:tokyo_tower;🗽:statue_of_liberty;⛪:church;🕌:mosque;🛕:hindu_temple",
            "🕍:synagogue;⛩\ufe0f:shinto_shrine;🕋:kaaba;⛲:fountain;⛺:tent,camping;🌁:foggy,karl;🌃:night_with_stars",
            "🏙\ufe0f:cityscape,skyline;🌄:sunrise_over_mountains;🌅:sunrise;🌆:city_sunset;🌇:city_sunrise;🌉:bridge_at_night",
            "♨\ufe0f:hotsprings;🎠:carousel_horse;🛝:playground_slide;🎡:ferris_wheel;🎢:roller_coaster;💈:barber;🎪:circus_tent",
            "🚂:steam_locomotive,train;🚃:railway_car;🚄:bullettrain_side,train;🚅:bullettrain_front,train;🚆:train2;🚇:metro",
            "🚈:light_rail;🚉:station;🚊:tram;🚝:monorail;🚞:mountain_railway;🚋:train;🚌:bus;🚍:oncoming_bus;🚎:trolleybus",
            "🚐:minibus;🚑:ambulance;🚒:fire_engine;🚓:police_car;🚔:oncoming_police_car;🚕:taxi;🚖:oncoming_taxi",
            "🚗:car,red_car;🚘:oncoming_automobile;🚙:blue_car;🛻:pickup_truck;🚚:truck;🚛:articulated_lorry;🚜:tractor",
            "🏎\ufe0f:racing_car;🏍\ufe0f:motorcycle;🛵:motor_scooter;🦽:manual_wheelchair;🦼:motorized_wheelchair;🛺:auto_rickshaw",
            "🚲:bike,bicycle;🛴:kick_scooter;🛹:skateboard;🛼:roller_skate;🚏:busstop;🛣\ufe0f:motorway;🛤\ufe0f:railway_track",
            "🛢\ufe0f:oil_drum;⛽:fuelpump;🛞:wheel;🚨:rotating_light,911,emergency;🚥:traffic_light",
            "🚦:vertical_traffic_light,semaphore;🛑:stop_sign;🚧:construction,wip;⚓:anchor,ship;🛟:ring_buoy,life preserver",
            "⛵:boat,sailboat;🛶:canoe;🚤:speedboat,ship;🛳\ufe0f:passenger_ship,cruise;⛴\ufe0f:ferry;🛥\ufe0f:motor_boat;🚢:ship",
            "✈\ufe0f:airplane,flight;🛩\ufe0f:small_airplane,flight;🛫:flight_departure;🛬:flight_arrival;🪂:parachute;💺:seat",
            "🚁:helicopter;🚟:suspension_railway;🚠:mountain_cableway;🚡:aerial_tramway;🛰\ufe0f:artificial_satellite,orbit,space",
            "🚀:rocket,ship,launch;🛸:flying_saucer,ufo;🛎\ufe0f:bellhop_bell;🧳:luggage;⌛:hourglass,time",
            "⏳:hourglass_flowing_sand,time;⌚:watch,time;⏰:alarm_clock,morning;⏱\ufe0f:stopwatch;⏲\ufe0f:timer_clock",
            "🕰\ufe0f:mantelpiece_clock;🕛:clock12;🕧:clock1230;🕐:clock1;🕜:clock130;🕑:clock2;🕝:clock230;🕒:clock3;🕞:clock330",
            "🕓:clock4;🕟:clock430;🕔:clock5;🕠:clock530;🕕:clock6;🕡:clock630;🕖:clock7;🕢:clock730;🕗:clock8;🕣:clock830",
            "🕘:clock9;🕤:clock930;🕙:clock10;🕥:clock1030;🕚:clock11;🕦:clock1130;🌑:new_moon;🌒:waxing_crescent_moon",
            "🌓:first_quarter_moon;🌔:moon,waxing_gibbous_moon;🌕:full_moon;🌖:waning_gibbous_moon;🌗:last_quarter_moon",
            "🌘:waning_crescent_moon;🌙:crescent_moon,night;🌚:new_moon_with_face;🌛:first_quarter_moon_with_face",
            "🌜:last_quarter_moon_with_face;🌡\ufe0f:thermometer;☀\ufe0f:sunny,weather;🌝:full_moon_with_face;🌞:sun_with_face,summer",
            "🪐:ringed_planet;⭐:star;🌟:star2;🌠:stars;🌌:milky_way;☁\ufe0f:cloud;⛅:partly_sunny,weather,cloud",
            "⛈\ufe0f:cloud_with_lightning_and_rain;🌤\ufe0f:sun_behind_small_cloud;🌥\ufe0f:sun_behind_large_cloud;🌦\ufe0f:sun_behind_rain_cloud",
            "🌧\ufe0f:cloud_with_rain;🌨\ufe0f:cloud_with_snow;🌩\ufe0f:cloud_with_lightning;🌪\ufe0f:tornado;🌫\ufe0f:fog;🌬\ufe0f:wind_face",
            "🌀:cyclone,swirl;🌈:rainbow;🌂:closed_umbrella,weather,rain;☂\ufe0f:open_umbrella;☔:umbrella,rain,weather",
            "⛱\ufe0f:parasol_on_ground,beach_umbrella;⚡:zap,lightning,thunder;❄\ufe0f:snowflake,winter,cold",
            "☃\ufe0f:snowman_with_snow,winter,christmas;⛄:snowman,winter;☄\ufe0f:comet;🔥:fire,burn;💧:droplet,water;🌊:ocean,sea"
        ].join(';'),
        objects: [
            "👓:eyeglasses,glasses;🕶\ufe0f:dark_sunglasses;🥽:goggles;🥼:lab_coat;🦺:safety_vest;👔:necktie,shirt,formal",
            "👕:shirt,tshirt;👖:jeans,pants;🧣:scarf;🧤:gloves;🧥:coat;🧦:socks;👗:dress;👘:kimono;🥻:sari",
            "🩱:one_piece_swimsuit;🩲:swim_brief;🩳:shorts;👙:bikini,beach;👚:womans_clothes;🪭:folding_hand_fan,sensu",
            "👛:purse;👜:handbag,bag;👝:pouch,bag;🛍\ufe0f:shopping,bags;🎒:school_satchel;🩴:thong_sandal;👞:mans_shoe,shoe",
            "👟:athletic_shoe,sneaker,sport;🥾:hiking_boot;🥿:flat_shoe;👠:high_heel,shoe;👡:sandal,shoe;🩰:ballet_shoes",
            "👢:boot;🪮:hair_pick;👑:crown,king,queen;👒:womans_hat;🎩:tophat,hat,classy;🎓:mortar_board,education,college",
            "🧢:billed_cap;🪖:military_helmet;⛑\ufe0f:rescue_worker_helmet;📿:prayer_beads;💄:lipstick,makeup",
            "💍:ring,wedding,marriage;💎:gem,diamond;🔇:mute,sound,volume;🔈:speaker;🔉:sound,volume;🔊:loud_sound,volume",
            "📢:loudspeaker,announcement;📣:mega;📯:postal_horn;🔔:bell,sound,notification;🔕:no_bell,volume,off",
            "🎼:musical_score;🎵:musical_note;🎶:notes,music;🎙\ufe0f:studio_microphone,podcast;🎚\ufe0f:level_slider;🎛\ufe0f:control_knobs",
            "🎤:microphone,sing;🎧:headphones,music,earphones;📻:radio,podcast;🎷:saxophone;🪗:accordion;🎸:guitar,rock",
            "🎹:musical_keyboard,piano;🎺:trumpet;🎻:violin;🪕:banjo;🥁:drum;🪘:long_drum;🪇:maracas,shaker;🪈:flute,recorder",
            "📱:iphone,smartphone,mobile;📲:calling,call,incoming;☎\ufe0f:phone,telephone;📞:telephone_receiver,phone,call",
            "📟:pager;📠:fax;🔋:battery,power;🪫:low_battery;🔌:electric_plug;💻:computer,desktop,screen;🖥\ufe0f:desktop_computer",
            "🖨\ufe0f:printer;⌨\ufe0f:keyboard;🖱\ufe0f:computer_mouse;🖲\ufe0f:trackball;💽:minidisc;💾:floppy_disk,save;💿:cd;📀:dvd;🧮:abacus",
            "🎥:movie_camera,film,video;🎞\ufe0f:film_strip;📽\ufe0f:film_projector;🎬:clapper,film;📺:tv;📷:camera,photo",
            "📸:camera_flash,photo;📹:video_camera;📼:vhs;🔍:mag,search,zoom;🔎:mag_right;🕯\ufe0f:candle;💡:bulb,idea,light",
            "🔦:flashlight;🏮:izakaya_lantern,lantern;🪔:diya_lamp;📔:notebook_with_decorative_cover;📕:closed_book",
            "📖:book,open_book;📗:green_book;📘:blue_book;📙:orange_book;📚:books,library;📓:notebook;📒:ledger",
            "📃:page_with_curl;📜:scroll,document;📄:page_facing_up,document;📰:newspaper,press;🗞\ufe0f:newspaper_roll,press",
            "📑:bookmark_tabs;🔖:bookmark;🏷\ufe0f:label,tag;💰:moneybag,dollar,cream;🪙:coin;💴:yen;💵:dollar,money;💶:euro",
            "💷:pound;💸:money_with_wings,dollar;💳:credit_card,subscription;🧾:receipt;💹:chart;✉\ufe0f:envelope,letter,email",
            "📧:email,e-mail;📨:incoming_envelope;📩:envelope_with_arrow;📤:outbox_tray;📥:inbox_tray;📦:package,shipping",
            "📫:mailbox;📪:mailbox_closed;📬:mailbox_with_mail;📭:mailbox_with_no_mail;📮:postbox;🗳\ufe0f:ballot_box;✏\ufe0f:pencil2",
            "✒\ufe0f:black_nib;🖋\ufe0f:fountain_pen;🖊\ufe0f:pen;🖌\ufe0f:paintbrush;🖍\ufe0f:crayon;📝:memo,pencil,document,note",
            "💼:briefcase,business;📁:file_folder,directory;📂:open_file_folder;🗂\ufe0f:card_index_dividers",
            "📅:date,calendar,schedule;📆:calendar,schedule;🗒\ufe0f:spiral_notepad;🗓\ufe0f:spiral_calendar;📇:card_index",
            "📈:chart_with_upwards_trend,graph,metrics;📉:chart_with_downwards_trend,graph,metrics;📊:bar_chart,stats,metrics",
            "📋:clipboard;📌:pushpin,location;📍:round_pushpin,location;📎:paperclip;🖇\ufe0f:paperclips;📏:straight_ruler",
            "📐:triangular_ruler;✂\ufe0f:scissors,cut;🗃\ufe0f:card_file_box;🗄\ufe0f:file_cabinet;🗑\ufe0f:wastebasket,trash",
            "🔒:lock,security,private;🔓:unlock,security;🔏:lock_with_ink_pen;🔐:closed_lock_with_key,security",
            "🔑:key,lock,password;🗝\ufe0f:old_key;🔨:hammer,tool;🪓:axe;⛏\ufe0f:pick;⚒\ufe0f:hammer_and_pick;🛠\ufe0f:hammer_and_wrench",
            "🗡\ufe0f:dagger;⚔\ufe0f:crossed_swords;💣:bomb,boom;🪃:boomerang;🏹:bow_and_arrow,archery;🛡\ufe0f:shield;🪚:carpentry_saw",
            "🔧:wrench,tool;🪛:screwdriver;🔩:nut_and_bolt;⚙\ufe0f:gear;🗜\ufe0f:clamp;⚖\ufe0f:balance_scale;🦯:probing_cane;🔗:link",
            "⛓\ufe0f:chains;🪝:hook;🧰:toolbox;🧲:magnet;🪜:ladder;⚗\ufe0f:alembic;🧪:test_tube;🧫:petri_dish;🧬:dna",
            "🔬:microscope,science,laboratory;🔭:telescope;📡:satellite,signal;💉:syringe,health,hospital;🩸:drop_of_blood",
            "💊:pill,health,medicine;🩹:adhesive_bandage;🩼:crutch;🩺:stethoscope;🩻:x_ray;🚪:door;🛗:elevator;🪞:mirror",
            "🪟:window;🛏\ufe0f:bed;🛋\ufe0f:couch_and_lamp;🪑:chair;🚽:toilet,wc;🪠:plunger;🚿:shower,bath;🛁:bathtub;🪤:mouse_trap",
            "🪒:razor;🧴:lotion_bottle;🧷:safety_pin;🧹:broom;🧺:basket;🧻:roll_of_paper,toilet;🪣:bucket;🧼:soap;🫧:bubbles",
            "🪥:toothbrush;🧽:sponge;🧯:fire_extinguisher;🛒:shopping_cart;🚬:smoking,cigarette;⚰\ufe0f:coffin,funeral",
            "🪦:headstone;⚱\ufe0f:funeral_urn;🧿:nazar_amulet;🪬:hamsa;🗿:moyai,stone;🪧:placard;🪪:identification_card"
        ].join(';'),
        symbols: [
            "🏧:atm;🚮:put_litter_in_its_place;🚰:potable_water;♿:wheelchair,accessibility;🚹:mens;🚺:womens",
            "🚻:restroom,toilet;🚼:baby_symbol;🚾:wc,toilet,restroom;🛂:passport_control;🛃:customs;🛄:baggage_claim,airport",
            "🛅:left_luggage;⚠\ufe0f:warning,wip;🚸:children_crossing;⛔:no_entry,limit;🚫:no_entry_sign,block,forbidden",
            "🚳:no_bicycles;🚭:no_smoking;🚯:do_not_litter;🚱:non-potable_water;🚷:no_pedestrians;📵:no_mobile_phones",
            "🔞:underage;☢\ufe0f:radioactive;☣\ufe0f:biohazard;⬆\ufe0f:arrow_up;↗\ufe0f:arrow_upper_right;➡\ufe0f:arrow_right;↘\ufe0f:arrow_lower_right",
            "⬇\ufe0f:arrow_down;↙\ufe0f:arrow_lower_left;⬅\ufe0f:arrow_left;↖\ufe0f:arrow_upper_left;↕\ufe0f:arrow_up_down;↔\ufe0f:left_right_arrow",
            "↩\ufe0f:leftwards_arrow_with_hook,return;↪\ufe0f:arrow_right_hook;⤴\ufe0f:arrow_heading_up;⤵\ufe0f:arrow_heading_down",
            "🔃:arrows_clockwise;🔄:arrows_counterclockwise,sync;🔙:back;🔚:end;🔛:on;🔜:soon;🔝:top;🛐:place_of_worship",
            "⚛\ufe0f:atom_symbol;🕉\ufe0f:om;✡\ufe0f:star_of_david;☸\ufe0f:wheel_of_dharma;☯\ufe0f:yin_yang;✝\ufe0f:latin_cross;☦\ufe0f:orthodox_cross",
            "☪\ufe0f:star_and_crescent;☮\ufe0f:peace_symbol;🕎:menorah;🔯:six_pointed_star;🪯:khanda;♈:aries;♉:taurus;♊:gemini;♋:cancer",
            "♌:leo;♍:virgo;♎:libra;♏:scorpius;♐:sagittarius;♑:capricorn;♒:aquarius;♓:pisces;⛎:ophiuchus",
            "🔀:twisted_rightwards_arrows,shuffle;🔁:repeat,loop;🔂:repeat_one;▶\ufe0f:arrow_forward;⏩:fast_forward",
            "⏭\ufe0f:next_track_button;⏯\ufe0f:play_or_pause_button;◀\ufe0f:arrow_backward;⏪:rewind;⏮\ufe0f:previous_track_button",
            "🔼:arrow_up_small;⏫:arrow_double_up;🔽:arrow_down_small;⏬:arrow_double_down;⏸\ufe0f:pause_button;⏹\ufe0f:stop_button",
            "⏺\ufe0f:record_button;⏏\ufe0f:eject_button;🎦:cinema,film,movie;🔅:low_brightness;🔆:high_brightness",
            "📶:signal_strength,wifi;🛜:wireless,wifi;📳:vibration_mode;📴:mobile_phone_off,mute,off;♀\ufe0f:female_sign",
            "♂\ufe0f:male_sign;⚧\ufe0f:transgender_symbol;✖\ufe0f:heavy_multiplication_x;➕:heavy_plus_sign;➖:heavy_minus_sign",
            "➗:heavy_division_sign;🟰:heavy_equals_sign;♾\ufe0f:infinity;‼\ufe0f:bangbang;⁉\ufe0f:interrobang;❓:question,confused",
            "❔:grey_question;❕:grey_exclamation;❗:exclamation,heavy_exclamation_mark,bang;〰\ufe0f:wavy_dash;💱:currency_exchange",
            "💲:heavy_dollar_sign;⚕\ufe0f:medical_symbol;♻\ufe0f:recycle,environment,green;⚜\ufe0f:fleur_de_lis;🔱:trident;📛:name_badge",
            "🔰:beginner;⭕:o;✅:white_check_mark;☑\ufe0f:ballot_box_with_check;✔\ufe0f:heavy_check_mark;❌:x",
            "❎:negative_squared_cross_mark;➰:curly_loop;➿:loop;〽\ufe0f:part_alternation_mark;✳\ufe0f:eight_spoked_asterisk",
            "✴\ufe0f:eight_pointed_black_star;❇\ufe0f:sparkle;©\ufe0f:copyright;®\ufe0f:registered;™\ufe0f:tm,trademark;#\ufe0f\u20e3:hash,number;*\ufe0f\u20e3:asterisk",
            "0\ufe0f\u20e3:zero;1\ufe0f\u20e3:one;2\ufe0f\u20e3:two;3\ufe0f\u20e3:three;4\ufe0f\u20e3:four;5\ufe0f\u20e3:five;6\ufe0f\u20e3:six;7\ufe0f\u20e3:seven;8\ufe0f\u20e3:eight;9\ufe0f\u20e3:nine;🔟:keycap_ten",
            "🔠:capital_abcd,letters;🔡:abcd;🔢:1234,numbers;🔣:symbols;🔤:abc,alphabet;🅰\ufe0f:a;🆎:ab;🅱\ufe0f:b;🆑:cl;🆒:cool",
            "🆓:free;ℹ\ufe0f:information_source;🆔:id;Ⓜ\ufe0f:m;🆕:new,fresh;🆖:ng;🅾\ufe0f:o2;🆗:ok,yes;🅿\ufe0f:parking;🆘:sos,help,emergency",
            "🆙:up;🆚:vs;🈁:koko;🈂\ufe0f:sa;🈷\ufe0f:u6708;🈶:u6709;🈯:u6307;🉐:ideograph_advantage;🈹:u5272;🈚:u7121;🈲:u7981",
            "🉑:accept;🈸:u7533;🈴:u5408;🈳:u7a7a;㊗\ufe0f:congratulations;㊙\ufe0f:secret;🈺:u55b6;🈵:u6e80;🔴:red_circle",
            "🟠:orange_circle;🟡:yellow_circle;🟢:green_circle;🔵:large_blue_circle;🟣:purple_circle;🟤:brown_circle",
            "⚫:black_circle;⚪:white_circle;🟥:red_square;🟧:orange_square;🟨:yellow_square;🟩:green_square;🟦:blue_square",
            "🟪:purple_square;🟫:brown_square;⬛:black_large_square;⬜:white_large_square;◼\ufe0f:black_medium_square",
            "◻\ufe0f:white_medium_square;◾:black_medium_small_square;◽:white_medium_small_square;▪\ufe0f:black_small_square",
            "▫\ufe0f:white_small_square;🔶:large_orange_diamond;🔷:large_blue_diamond;🔸:small_orange_diamond",
            "🔹:small_blue_diamond;🔺:small_red_triangle;🔻:small_red_triangle_down;💠:diamond_shape_with_a_dot_inside",
            "🔘:radio_button;🔳:white_square_button;🔲:black_square_button"
        ].join(';'),
        flags: [
            "🏁:checkered_flag,milestone,finish;🚩:triangular_flag_on_post;🎌:crossed_flags;🏴:black_flag;🏳\ufe0f:white_flag",
            "🏳\ufe0f\u200d🌈:rainbow_flag,pride;🏳\ufe0f\u200d⚧\ufe0f:transgender_flag;🏴\u200d☠\ufe0f:pirate_flag;🇦🇨:ascension_island;🇦🇩:andorra",
            "🇦🇪:united_arab_emirates;🇦🇫:afghanistan;🇦🇬:antigua_barbuda;🇦🇮:anguilla;🇦🇱:albania;🇦🇲:armenia",
            "🇦🇴:angola;🇦🇶:antarctica;🇦🇷:argentina;🇦🇸:american_samoa;🇦🇹:austria;🇦🇺:australia;🇦🇼:aruba",
            "🇦🇽:aland_islands;🇦🇿:azerbaijan;🇧🇦:bosnia_herzegovina;🇧🇧:barbados;🇧🇩:bangladesh;🇧🇪:belgium",
            "🇧🇫:burkina_faso;🇧🇬:bulgaria;🇧🇭:bahrain;🇧🇮:burundi;🇧🇯:benin;🇧🇱:st_barthelemy;🇧🇲:bermuda;🇧🇳:brunei",
            "🇧🇴:bolivia;🇧🇶:caribbean_netherlands;🇧🇷:brazil;🇧🇸:bahamas;🇧🇹:bhutan;🇧🇻:bouvet_island;🇧🇼:botswana",
            "🇧🇾:belarus;🇧🇿:belize;🇨🇦:canada;🇨🇨:cocos_islands,keeling;🇨🇩:congo_kinshasa",
            "🇨🇫:central_african_republic;🇨🇬:congo_brazzaville;🇨🇭:switzerland;🇨🇮:cote_divoire,ivory;🇨🇰:cook_islands",
            "🇨🇱:chile;🇨🇲:cameroon;🇨🇳:cn,china;🇨🇴:colombia;🇨🇵:clipperton_island;🇨🇷:costa_rica;🇨🇺:cuba",
            "🇨🇻:cape_verde;🇨🇼:curacao;🇨🇽:christmas_island;🇨🇾:cyprus;🇨🇿:czech_republic;🇩🇪:de,flag,germany",
            "🇩🇬:diego_garcia;🇩🇯:djibouti;🇩🇰:denmark;🇩🇲:dominica;🇩🇴:dominican_republic;🇩🇿:algeria",
            "🇪🇦:ceuta_melilla;🇪🇨:ecuador;🇪🇪:estonia;🇪🇬:egypt;🇪🇭:western_sahara;🇪🇷:eritrea;🇪🇸:es,spain",
            "🇪🇹:ethiopia;🇪🇺:eu,european_union;🇫🇮:finland;🇫🇯:fiji;🇫🇰:falkland_islands;🇫🇲:micronesia",
            "🇫🇴:faroe_islands;🇫🇷:fr,france,french;🇬🇦:gabon;🇬🇧:gb,uk,flag,british;🇬🇩:grenada;🇬🇪:georgia",
            "🇬🇫:french_guiana;🇬🇬:guernsey;🇬🇭:ghana;🇬🇮:gibraltar;🇬🇱:greenland;🇬🇲:gambia;🇬🇳:guinea",
            "🇬🇵:guadeloupe;🇬🇶:equatorial_guinea;🇬🇷:greece;🇬🇸:south_georgia_south_sandwich_islands;🇬🇹:guatemala",
            "🇬🇺:guam;🇬🇼:guinea_bissau;🇬🇾:guyana;🇭🇰:hong_kong;🇭🇲:heard_mcdonald_islands;🇭🇳:honduras;🇭🇷:croatia",
            "🇭🇹:haiti;🇭🇺:hungary;🇮🇨:canary_islands;🇮🇩:indonesia;🇮🇪:ireland;🇮🇱:israel;🇮🇲:isle_of_man;🇮🇳:india",
            "🇮🇴:british_indian_ocean_territory;🇮🇶:iraq;🇮🇷:iran;🇮🇸:iceland;🇮🇹:it,italy;🇯🇪:jersey;🇯🇲:jamaica",
            "🇯🇴:jordan;🇯🇵:jp,japan;🇰🇪:kenya;🇰🇬:kyrgyzstan;🇰🇭:cambodia;🇰🇮:kiribati;🇰🇲:comoros",
            "🇰🇳:st_kitts_nevis;🇰🇵:north_korea;🇰🇷:kr,korea;🇰🇼:kuwait;🇰🇾:cayman_islands;🇰🇿:kazakhstan;🇱🇦:laos",
            "🇱🇧:lebanon;🇱🇨:st_lucia;🇱🇮:liechtenstein;🇱🇰:sri_lanka;🇱🇷:liberia;🇱🇸:lesotho;🇱🇹:lithuania",
            "🇱🇺:luxembourg;🇱🇻:latvia;🇱🇾:libya;🇲🇦:morocco;🇲🇨:monaco;🇲🇩:moldova;🇲🇪:montenegro;🇲🇫:st_martin",
            "🇲🇬:madagascar;🇲🇭:marshall_islands;🇲🇰:macedonia;🇲🇱:mali;🇲🇲:myanmar,burma;🇲🇳:mongolia;🇲🇴:macau",
            "🇲🇵:northern_mariana_islands;🇲🇶:martinique;🇲🇷:mauritania;🇲🇸:montserrat;🇲🇹:malta;🇲🇺:mauritius",
            "🇲🇻:maldives;🇲🇼:malawi;🇲🇽:mexico;🇲🇾:malaysia;🇲🇿:mozambique;🇳🇦:namibia;🇳🇨:new_caledonia;🇳🇪:niger",
            "🇳🇫:norfolk_island;🇳🇬:nigeria;🇳🇮:nicaragua;🇳🇱:netherlands;🇳🇴:norway;🇳🇵:nepal;🇳🇷:nauru;🇳🇺:niue",
            "🇳🇿:new_zealand;🇴🇲:oman;🇵🇦:panama;🇵🇪:peru;🇵🇫:french_polynesia;🇵🇬:papua_new_guinea;🇵🇭:philippines",
            "🇵🇰:pakistan;🇵🇱:poland;🇵🇲:st_pierre_miquelon;🇵🇳:pitcairn_islands;🇵🇷:puerto_rico",
            "🇵🇸:palestinian_territories;🇵🇹:portugal;🇵🇼:palau;🇵🇾:paraguay;🇶🇦:qatar;🇷🇪:reunion;🇷🇴:romania",
            "🇷🇸:serbia;🇷🇺:ru,russia;🇷🇼:rwanda;🇸🇦:saudi_arabia;🇸🇧:solomon_islands;🇸🇨:seychelles;🇸🇩:sudan",
            "🇸🇪:sweden;🇸🇬:singapore;🇸🇭:st_helena;🇸🇮:slovenia;🇸🇯:svalbard_jan_mayen;🇸🇰:slovakia;🇸🇱:sierra_leone",
            "🇸🇲:san_marino;🇸🇳:senegal;🇸🇴:somalia;🇸🇷:suriname;🇸🇸:south_sudan;🇸🇹:sao_tome_principe;🇸🇻:el_salvador",
            "🇸🇽:sint_maarten;🇸🇾:syria;🇸🇿:swaziland;🇹🇦:tristan_da_cunha;🇹🇨:turks_caicos_islands;🇹🇩:chad",
            "🇹🇫:french_southern_territories;🇹🇬:togo;🇹🇭:thailand;🇹🇯:tajikistan;🇹🇰:tokelau;🇹🇱:timor_leste",
            "🇹🇲:turkmenistan;🇹🇳:tunisia;🇹🇴:tonga;🇹🇷:tr,turkey;🇹🇹:trinidad_tobago;🇹🇻:tuvalu;🇹🇼:taiwan",
            "🇹🇿:tanzania;🇺🇦:ukraine;🇺🇬:uganda;🇺🇲:us_outlying_islands;🇺🇳:united_nations;🇺🇸:us,flag,united",
            "🇺🇾:uruguay;🇺🇿:uzbekistan;🇻🇦:vatican_city;🇻🇨:st_vincent_grenadines;🇻🇪:venezuela",
            "🇻🇬:british_virgin_islands;🇻🇮:us_virgin_islands;🇻🇳:vietnam;🇻🇺:vanuatu;🇼🇫:wallis_futuna;🇼🇸:samoa",
            "🇽🇰:kosovo;🇾🇪:yemen;🇾🇹:mayotte;🇿🇦:south_africa;🇿🇲:zambia;🇿🇼:zimbabwe;🏴\udb40\udc67\udb40\udc62\udb40\udc65\udb40\udc6e\udb40\udc67\udb40\udc7f:england",
            "🏴\udb40\udc67\udb40\udc62\udb40\udc73\udb40\udc63\udb40\udc74\udb40\udc7f:scotland;🏴\udb40\udc67\udb40\udc62\udb40\udc77\udb40\udc6c\udb40\udc73\udb40\udc7f:wales"
        ].join(';')
    };

    var PICKER_ICONS = {
        freq: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="10" cy="10" r="7.5"/><path stroke-linecap="round" stroke-linejoin="round" d="M10 5.8v4.4l3 1.8"/></svg>',
        fav: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7"><path stroke-linejoin="round" d="M10 2.6l2.3 4.7 5.2.75-3.75 3.65.88 5.15L10 14.4l-4.63 2.45.88-5.15L2.5 8.05l5.2-.75L10 2.6z"/></svg>',
        ch_3p: '<svg viewBox="0 0 20 20" fill="none"><circle cx="10" cy="10" r="8.5" fill="#9147ff"/><path d="M10.8 4.5L6.2 10.8h3.3l-.5 4.7 4.8-6.3h-3.3l.3-4.7z" fill="#fff"/></svg>',
        bttv: '<svg viewBox="0 0 20 20" fill="none"><circle cx="10" cy="10" r="8.5" fill="#d5001c"/><circle cx="10" cy="10" r="5.2" stroke="#fff" stroke-width="1.7"/><path d="M6.3 13.7l7.4-7.4" stroke="#fff" stroke-width="1.7" stroke-linecap="round"/></svg>',
        ffz: '<svg viewBox="0 0 20 20" fill="none"><rect x="2" y="2" width="16" height="16" rx="4.5" fill="#5f459b"/><path d="M5.2 13.5c0-2.6 1.5-5.2 2.4-5.2.6 0 1.2 1.2 2.4 1.2s1.8-1.2 2.4-1.2c.9 0 2.4 2.6 2.4 5.2H5.2z" fill="#fff"/></svg>',
        stv: '<svg viewBox="0 0 20 20" fill="none"><rect x="2" y="2" width="16" height="16" rx="4.5" fill="#0d2535"/><path d="M5.2 6.5h6.1l-3.2 7h-2.5l3.1-5H5.2v-2zm6.2 2h3.4l-2.3 5h-2.4l1.3-3h-1.2l1.2-2z" fill="#29b6f6"/></svg>',
        tw_unlocked: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="4.2" y="9" width="11.6" height="8" rx="2"/><path stroke-linecap="round" d="M7 9V6.2a3 3 0 0 1 5.8-1"/></svg>',
        tw_global: '<svg viewBox="0 0 20 20" fill="currentColor"><path d="M4.2 2.5L2.5 5.4v10.2h3.8v2h2.2l2-2h3.1l3.9-3.9V2.5H4.2zm11.6 8.5l-2.2 2.2H9.9l-2 2v-2H5V4.2h10.8V11zm-3.3-4.3v4.2h-1.7V6.7h1.7zm-4.2 0v4.2H6.6V6.7h1.7z"/></svg>',
        tw_fallback: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="10" cy="7.2" r="3.2"/><path stroke-linecap="round" d="M4.2 16.5c.8-2.8 3-4.3 5.8-4.3s5 1.5 5.8 4.3"/></svg>',
        people: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="10" cy="10" r="7.5"/><circle cx="7.5" cy="8.3" r=".9" fill="currentColor" stroke="none"/><circle cx="12.5" cy="8.3" r=".9" fill="currentColor" stroke="none"/><path stroke-linecap="round" d="M6.9 12.1c.7 1.3 1.8 1.9 3.1 1.9s2.4-.6 3.1-1.9"/></svg>',
        nature: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7"><path stroke-linejoin="round" d="M15.8 4.2C9.5 4.2 5 8 5 13.5c0 .8.2 1.5.5 2C11 15.5 15.8 11.2 15.8 4.2z"/><path stroke-linecap="round" d="M4.2 16.2c2.5-2.5 5.3-4.8 8.3-6.4"/></svg>',
        food: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7"><path stroke-linejoin="round" d="M6.5 9.5L10 17.2l3.5-7.7H6.5z"/><path d="M6.2 9.5a3.8 3.8 0 1 1 7.6 0"/></svg>',
        activities: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="10" cy="10" r="7.5"/><path d="M10 2.5c2 2.4 2 12.6 0 15M2.8 8.2c4.5 1.6 9.9 1.6 14.4 0"/></svg>',
        travel: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7"><path stroke-linejoin="round" d="M4 11l1.6-4.5h8.8L16 11v4.2h-1.8v-1.4H5.8v1.4H4V11z"/><circle cx="6.6" cy="12.1" r="1" fill="currentColor" stroke="none"/><circle cx="13.4" cy="12.1" r="1" fill="currentColor" stroke="none"/></svg>',
        objects: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7"><path stroke-linecap="round" stroke-linejoin="round" d="M7.6 13.6c-.9-.9-1.6-2.1-1.6-3.6a4 4 0 1 1 8 0c0 1.5-.7 2.7-1.6 3.6-.4.4-.6.9-.6 1.4H8.2c0-.5-.2-1-.6-1.4z"/><path stroke-linecap="round" d="M8.3 17h3.4"/></svg>',
        symbols: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="3" width="5.5" height="5.5" rx="1"/><circle cx="14.2" cy="5.8" r="2.8"/><path stroke-linejoin="round" d="M5.8 11.5l3 5.5H2.8l3-5.5z"/><path stroke-linecap="round" d="M12 12l4.5 4.5M16.5 12L12 16.5"/></svg>',
        flags: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7"><path stroke-linecap="round" stroke-linejoin="round" d="M5 17V3.5m0 .5h9.8l-1.8 3.2 1.8 3.3H5"/></svg>'
    };

    function emojiToTwemojiCp(str) {
        var clean = str.indexOf('\u200D') < 0 ? str.replace(/\uFE0F/g, '') : str;
        var cps = [];
        for (var i = 0; i < clean.length; i++) {
            var c = clean.codePointAt(i);
            cps.push(c.toString(16));
            if (c > 0xffff) i++;
        }
        return cps.join('-');
    }

    function ensureEmojiCatalog() {
        if (emojiCatalogSections) {
            return { sections: emojiCatalogSections, flat: emojiCatalogFlat, byCode: emojiCatalogByCode };
        }
        var defs = [
            { key: 'people', id: 'em_people', title: 'Personnes & Corps', iconKey: 'people' },
            { key: 'nature', id: 'em_nature', title: 'Animaux & Nature', iconKey: 'nature' },
            { key: 'food', id: 'em_food', title: 'Nourriture & Boissons', iconKey: 'food' },
            { key: 'activities', id: 'em_activities', title: 'Activités', iconKey: 'activities' },
            { key: 'travel', id: 'em_travel', title: 'Voyages & Lieux', iconKey: 'travel' },
            { key: 'objects', id: 'em_objects', title: 'Objets', iconKey: 'objects' },
            { key: 'symbols', id: 'em_symbols', title: 'Symboles', iconKey: 'symbols' },
            { key: 'flags', id: 'em_flags', title: 'Drapeaux', iconKey: 'flags' }
        ];
        var secs = [];
        var flat = [];
        var map = new Map();
        for (var d = 0; d < defs.length; d++) {
            var def = defs[d];
            var rawStr = EMOJI_COMPACT_DB[def.key] || '';
            var entries = rawStr ? rawStr.split(';') : [];
            var items = [];
            for (var i = 0; i < entries.length; i++) {
                var entry = entries[i];
                var colonPos = entry.indexOf(':');
                if (colonPos <= 0) continue;
                var ch = entry.slice(0, colonPos);
                var aliases = entry.slice(colonPos + 1).split(',');
                var primary = aliases[0];
                if (!ch || !primary) continue;
                var code = ':' + primary + ':';
                var cp = emojiToTwemojiCp(ch);
                var url = 'https://cdn.jsdelivr.net/gh/jdecked/twemoji@15.1.0/assets/72x72/' + cp + '.png';
                var obj = {
                    code: code,
                    insertText: ch,
                    searchTerms: (':' + aliases.join(': :') + ':').toLowerCase(),
                    url1x: url,
                    url3x: url,
                    source: 'Emoji',
                    subSource: 'de BetterTTV Emojis · ' + def.title,
                    isChannel: false,
                    isEmoji: true,
                    animated: false,
                    locked: false,
                    zeroWidth: false
                };
                items.push(obj);
                flat.push(obj);
                if (!map.has(code)) map.set(code, obj);
            }
            secs.push({
                id: def.id,
                title: def.title,
                iconHtml: PICKER_ICONS[def.iconKey],
                isEmojiSec: true,
                items: items
            });
        }
        emojiCatalogSections = secs;
        emojiCatalogFlat = flat;
        emojiCatalogByCode = map;
        return { sections: secs, flat: flat, byCode: map };
    }

    function describePickerEmoteSource(em) {
        if (!em) return '';
        var base = em.subSource || '';
        if (!base) {
            if (em.isChannel) {
                base = 'Émote ' + em.source + ' de la chaîne';
            } else if (em.source === 'BTTV') {
                base = 'de BetterTTV Global';
            } else if (em.source === 'FFZ') {
                base = 'de FrankerFaceZ Global';
            } else if (em.source === '7TV') {
                base = 'de 7TV Global';
            } else {
                base = 'Émote ' + em.source;
            }
        }
        if (em.locked) {
            return base + ' · ' + (em.tierLabel || 'Abonnement') + ' requis';
        }
        return base;
    }

    function recordFrequentEmote(code) {
        if (!code) return;
        if (!Array.isArray(pageConfig.frequentEmotes)) pageConfig.frequentEmotes = [];
        var idx = pageConfig.frequentEmotes.indexOf(code);
        if (idx !== -1) pageConfig.frequentEmotes.splice(idx, 1);
        pageConfig.frequentEmotes.unshift(code);
        if (pageConfig.frequentEmotes.length > 36) pageConfig.frequentEmotes.length = 36;
        saveConfig(pageConfig);
    }

    var bttvPickerNextKey = 1;

    function buildPickerSectionItemsHtml(items, favSet) {
        var out = new Array(items.length);
        for (var i = 0; i < items.length; i++) {
            var em = items[i];
            var k = bttvPickerNextKey++;
            bttvPickerItemMap.set(k, em);
            var isFav = favSet.has(em.code);
            var cls = 'tp9-ep-item' + (isFav ? ' tp9-ep-fav' : '') + (em.locked ? ' tp9-ep-locked' : '');
            var u1 = resolveEmoteDisplayUrl(em, false);
            if (em.isEmoji) {
                out[i] = '<div class="' + cls + '" data-ep-k="' + k + '" data-code="' + escapeHTML(em.code) + '">' +
                    '<img class="tp9-ep-emoji-img" src="' + escapeHTML(u1) + '" alt="' + escapeHTML(em.code) + '" decoding="async">' +
                    '<span class="tp9-ep-emoji-fb" style="display:none">' + escapeHTML(em.insertText) + '</span>' +
                '</div>';
            } else {
                out[i] = '<div class="' + cls + '" data-ep-k="' + k + '" data-code="' + escapeHTML(em.code) + '">' +
                    '<img src="' + escapeHTML(u1) + '" alt="' + escapeHTML(em.code) + '" loading="lazy" decoding="async">' +
                '</div>';
            }
        }
        return out.join('');
    }

    function hydratePickerSection(secEl) {
        if (!secEl || !secEl.__tp9LazyItems) return;
        var grid = secEl.querySelector('.tp9-ep-sec-grid');
        if (grid) {
            grid.removeAttribute('data-ep-lazy');
            grid.style.minHeight = '';
            grid.innerHTML = buildPickerSectionItemsHtml(secEl.__tp9LazyItems, secEl.__tp9FavSet || new Set());
        }
        secEl.__tp9LazyItems = null;
        if (bttvPickerObserver) {
            try { bttvPickerObserver.unobserve(secEl); } catch (e) {}
        }
    }

    function updatePickerPreviewFromEmote(em) {
        if (!bttvPickerEl || !em) return;
        var prevImg = bttvPickerEl.querySelector('.tp9-ep-prev-img');
        var prevEmoji = bttvPickerEl.querySelector('.tp9-ep-prev-emoji');
        var prevName = bttvPickerEl.querySelector('.tp9-ep-prev-name');
        var prevSrc = bttvPickerEl.querySelector('.tp9-ep-prev-src');
        var prevLock = bttvPickerEl.querySelector('.tp9-ep-prev-lock');
        if (prevEmoji) prevEmoji.style.display = 'none';
        if (prevImg) {
            prevImg.__tp9FallbackEmoji = em.isEmoji ? em.insertText : '';
            prevImg.style.display = '';
            prevImg.style.visibility = 'visible';
            prevImg.src = resolveEmoteDisplayUrl(em, true);
            prevImg.alt = em.code;
        }
        if (prevName) prevName.textContent = em.code;
        if (prevSrc) prevSrc.textContent = describePickerEmoteSource(em);
        if (prevLock) prevLock.style.display = em.locked ? 'inline-block' : 'none';
    }

    function togglePickerFavoriteEmote(em) {
        if (!em || !em.code || !bttvPickerEl) return;
        if (!Array.isArray(pageConfig.favoriteEmotes)) pageConfig.favoriteEmotes = [];
        var idx = pageConfig.favoriteEmotes.indexOf(em.code);
        var added = idx < 0;
        if (added) {
            pageConfig.favoriteEmotes.push(em.code);
        } else {
            pageConfig.favoriteEmotes.splice(idx, 1);
        }
        saveConfig(pageConfig);
        bttvPickerEl.querySelectorAll('.tp9-ep-item').forEach(function (node) {
            if (node.getAttribute('data-code') === em.code) {
                node.classList.toggle('tp9-ep-fav', added);
            }
        });
        var prevSrc = bttvPickerEl.querySelector('.tp9-ep-prev-src');
        if (prevSrc) {
            prevSrc.textContent = added ? '⭐ Ajouté aux favoris' : 'Retiré des favoris';
        }
    }

    // Sélecteur complet d'Émotes & Émojis façon BetterTTV (barre verticale gauche + sections continues + barre d'aperçu bas)
    function ensureEmotePickerPopup() {
        if (bttvPickerEl) return bttvPickerEl;
        bttvPickerEl = document.createElement('div');
        bttvPickerEl.className = 'tp9-emote-picker';
        bttvPickerEl.innerHTML =
            '<div class="tp9-ep-head">' +
                '<input type="text" class="tp9-ep-search" placeholder="Rechercher une émote ou :emoji: (ex: 4Head, rofl)…">' +
                '<button type="button" class="tp9-ep-close" title="Fermer">✕</button>' +
            '</div>' +
            '<div class="tp9-ep-body">' +
                '<div class="tp9-ep-rail"></div>' +
                '<div class="tp9-ep-scroll"></div>' +
            '</div>' +
            '<div class="tp9-ep-preview">' +
                '<img class="tp9-ep-prev-img" src="" alt="" style="visibility:hidden">' +
                '<span class="tp9-ep-prev-emoji" style="display:none;font-size:24px;line-height:1;width:32px;text-align:center;flex:none;"></span>' +
                '<div class="tp9-ep-prev-meta">' +
                    '<div class="tp9-ep-prev-name">Survolez une émote</div>' +
                    '<div class="tp9-ep-prev-src">Twitch · BetterTTV · 7TV · FFZ · Emojis</div>' +
                '</div>' +
                '<span class="tp9-ep-prev-lock" style="display:none" title="Émote verrouillée">🔒</span>' +
            '</div>' +
            '<div class="tp9-ep-foot">' +
                '<span><b>Shift</b> : plusieurs · <b>Alt+Clic</b> / Clic droit : ⭐</span>' +
            '</div>';
        document.body.appendChild(bttvPickerEl);

        // Empêche la propagation vers le lecteur vidéo en arrière-plan
        ['mousedown', 'mouseup', 'click', 'dblclick', 'wheel'].forEach(function (evName) {
            bttvPickerEl.addEventListener(evName, function (e) {
                e.stopPropagation();
            });
        });

        var searchInp = bttvPickerEl.querySelector('.tp9-ep-search');
        searchInp.addEventListener('input', function () {
            renderEmotePickerGrid();
        });
        searchInp.addEventListener('keydown', function (e) { e.stopPropagation(); });

        bttvPickerEl.querySelector('.tp9-ep-close').addEventListener('click', function () {
            bttvPickerEl.style.display = 'none';
            var btn = document.querySelector('.tp9-emote-picker-btn');
            if (btn) btn.classList.remove('tp9-ep-btn-open');
        });

        var railEl = bttvPickerEl.querySelector('.tp9-ep-rail');
        var scrollEl = bttvPickerEl.querySelector('.tp9-ep-scroll');
        var prevImg = bttvPickerEl.querySelector('.tp9-ep-prev-img');
        var prevEmoji = bttvPickerEl.querySelector('.tp9-ep-prev-emoji');

        if (prevImg) {
            prevImg.addEventListener('error', function () {
                if (prevImg.__tp9FallbackEmoji && prevEmoji) {
                    prevImg.style.display = 'none';
                    prevEmoji.textContent = prevImg.__tp9FallbackEmoji;
                    prevEmoji.style.display = 'inline-block';
                }
            });
        }

        // Repli automatique vers le glyphe Unicode natif si le CDN Twemoji est hors ligne
        scrollEl.addEventListener('error', function (e) {
            var img = e.target;
            if (img && img.tagName === 'IMG' && img.classList.contains('tp9-ep-emoji-img')) {
                img.style.display = 'none';
                if (img.nextElementSibling && img.nextElementSibling.classList.contains('tp9-ep-emoji-fb')) {
                    img.nextElementSibling.style.display = 'inline';
                }
            }
        }, true);

        railEl.addEventListener('mousedown', function (e) { e.preventDefault(); });
        railEl.addEventListener('click', function (e) {
            var catBtn = e.target && e.target.closest && e.target.closest('.tp9-ep-cat');
            if (!catBtn) return;
            var sec = catBtn.getAttribute('data-epsec');
            railEl.querySelectorAll('.tp9-ep-cat').forEach(function (b) {
                b.classList.toggle('tp9-ep-active', b === catBtn);
            });
            var allSecs = scrollEl.querySelectorAll('.tp9-ep-section');
            var targetSec = null;
            for (var i = 0; i < allSecs.length; i++) {
                if (allSecs[i].__tp9LazyItems) {
                    hydratePickerSection(allSecs[i]);
                }
                if (allSecs[i].getAttribute('data-ep-section') === sec) {
                    targetSec = allSecs[i];
                    break;
                }
            }
            if (targetSec) {
                scrollEl.scrollTop = Math.max(0, targetSec.offsetTop - 4);
            }
        });

        scrollEl.addEventListener('mouseover', function (e) {
            var itemEl = e.target && e.target.closest && e.target.closest('.tp9-ep-item');
            if (!itemEl) return;
            var k = parseInt(itemEl.getAttribute('data-ep-k'), 10);
            var em = bttvPickerItemMap.get(k);
            if (em) updatePickerPreviewFromEmote(em);
        });

        scrollEl.addEventListener('mousedown', function (e) {
            if (e.target && e.target.closest && e.target.closest('.tp9-ep-item')) {
                // Conserve le focus et la sélection de Slate dans le champ de tchat
                e.preventDefault();
            }
        });

        scrollEl.addEventListener('click', function (e) {
            var itemEl = e.target && e.target.closest && e.target.closest('.tp9-ep-item');
            if (!itemEl) return;
            e.stopPropagation();
            var k = parseInt(itemEl.getAttribute('data-ep-k'), 10);
            var em = bttvPickerItemMap.get(k);
            if (!em) return;
            if (e.altKey) {
                togglePickerFavoriteEmote(em);
                return;
            }
            if (em.locked) {
                updatePickerPreviewFromEmote(em);
                var prevSrc = bttvPickerEl.querySelector('.tp9-ep-prev-src');
                if (prevSrc) {
                    prevSrc.textContent = '🔒 Émote verrouillée (' + (em.tierLabel || 'Abonnement') + ' requis)';
                }
                return;
            }
            recordFrequentEmote(em.code);
            insertTextIntoTwitchChat(em.insertText || em.code, false);
            if (!e.shiftKey) {
                bttvPickerEl.style.display = 'none';
                var btn = document.querySelector('.tp9-emote-picker-btn');
                if (btn) btn.classList.remove('tp9-ep-btn-open');
            }
        });

        scrollEl.addEventListener('contextmenu', function (e) {
            var itemEl = e.target && e.target.closest && e.target.closest('.tp9-ep-item');
            if (!itemEl) return;
            e.preventDefault();
            e.stopPropagation();
            var k = parseInt(itemEl.getAttribute('data-ep-k'), 10);
            var em = bttvPickerItemMap.get(k);
            if (em) togglePickerFavoriteEmote(em);
        });

        scrollEl.addEventListener('scroll', function () {
            var st = scrollEl.scrollTop;
            var viewBottom = st + (scrollEl.clientHeight || 350) + 320;
            var secNodes = scrollEl.querySelectorAll('.tp9-ep-section');
            var activeId = null;
            for (var i = 0; i < secNodes.length; i++) {
                var sNode = secNodes[i];
                if (sNode.__tp9LazyItems && sNode.offsetTop <= viewBottom) {
                    hydratePickerSection(sNode);
                }
                if (sNode.offsetTop <= st + 28) {
                    activeId = sNode.getAttribute('data-ep-section');
                }
            }
            if (!activeId && secNodes.length) {
                activeId = secNodes[0].getAttribute('data-ep-section');
            }
            if (activeId) {
                railEl.querySelectorAll('.tp9-ep-cat').forEach(function (b) {
                    b.classList.toggle('tp9-ep-active', b.getAttribute('data-epsec') === activeId);
                });
            }
        });

        document.addEventListener('mousedown', function (e) {
            if (!bttvPickerEl || bttvPickerEl.style.display !== 'flex') return;
            if (e.target.closest('.tp9-emote-picker') || e.target.closest('.tp9-emote-picker-btn')) return;
            bttvPickerEl.style.display = 'none';
            var btn = document.querySelector('.tp9-emote-picker-btn');
            if (btn) btn.classList.remove('tp9-ep-btn-open');
        }, true);

        return bttvPickerEl;
    }

    function renderEmotePickerGrid() {
        if (!bttvPickerEl) return;
        var railEl = bttvPickerEl.querySelector('.tp9-ep-rail');
        var scrollEl = bttvPickerEl.querySelector('.tp9-ep-scroll');
        var qRaw = (bttvPickerEl.querySelector('.tp9-ep-search').value || '').trim().toLowerCase();
        var qClean = qRaw.replace(/^:+|:+$/g, '');
        if (qRaw && !qClean) qClean = qRaw;

        var favs = Array.isArray(pageConfig.favoriteEmotes) ? pageConfig.favoriteEmotes : [];
        var freqs = Array.isArray(pageConfig.frequentEmotes) ? pageConfig.frequentEmotes : [];
        var favSet = new Set(favs);
        var emojiCat = ensureEmojiCatalog();

        function matchesSearch(em) {
            if (!em || !em.code) return false;
            if (em.source === 'BTTV' && pageConfig.bttvEmotes === false) return false;
            if ((em.source === '7TV' || em.source === 'FFZ') && pageConfig.stvEmotes === false) return false;
            if (!qClean) return true;
            if (em.isEmoji) {
                return em.searchTerms.indexOf(qClean) !== -1 || em.insertText === qRaw;
            }
            return em.code.toLowerCase().indexOf(qClean) !== -1;
        }

        function filterList(list) {
            var res = [];
            for (var i = 0; i < list.length; i++) {
                if (matchesSearch(list[i])) res.push(list[i]);
            }
            return res;
        }

        // Table globale de résolution par code (Fréquentes & Favoris : Twitch + BTTV + 7TV + FFZ + Emojis)
        var byCode = new Map();
        function indexForLookup(list) {
            for (var i = 0; i < list.length; i++) {
                var em = list[i];
                if (!em || !em.code) continue;
                if (em.source === 'BTTV' && pageConfig.bttvEmotes === false) continue;
                if ((em.source === '7TV' || em.source === 'FFZ') && pageConfig.stvEmotes === false) continue;
                var prev = byCode.get(em.code);
                if (!prev || (prev.locked && !em.locked)) {
                    byCode.set(em.code, em);
                }
            }
        }
        indexForLookup(bttvChannelEmotes);
        indexForLookup(twitchChannelEmotes);
        for (var subIdx = 0; subIdx < twitchSubscribedSections.length; subIdx++) {
            indexForLookup(twitchSubscribedSections[subIdx].items);
        }
        indexForLookup(twitchUnlockedEmotes);
        indexForLookup(bttvGlobalEmotes);
        indexForLookup(twitchGlobalEmotes);
        indexForLookup(emojiCat.flat);

        var sections = [];
        if (!qClean) {
            var freqItems = freqs.map(function (c) { return byCode.get(c); }).filter(Boolean);
            if (freqItems.length) {
                sections.push({ id: 'freq', title: 'Fréquemment utilisées', iconHtml: PICKER_ICONS.freq, items: freqItems });
            }
            var favItems = favs.map(function (c) { return byCode.get(c); }).filter(Boolean);
            if (favItems.length) {
                sections.push({ id: 'fav', title: 'Favoris', iconHtml: PICKER_ICONS.fav, items: favItems });
            }
        }

        var ch3pItems = filterList(bttvChannelEmotes);
        if (ch3pItems.length) {
            var chLabel = (twitchChannelMeta.displayName || bttvCurrentChannel || 'Chaîne') + ' (BTTV / 7TV / FFZ)';
            sections.push({ id: 'ch_3p', title: chLabel, iconHtml: PICKER_ICONS.ch_3p, items: ch3pItems });
        }

        var bttvGlob = filterList(bttvGlobalEmotes.filter(function (e) { return e.source === 'BTTV'; }));
        if (bttvGlob.length) {
            sections.push({ id: 'bttv', title: 'BetterTTV Global', iconHtml: PICKER_ICONS.bttv, items: bttvGlob });
        }

        var ffzGlob = filterList(bttvGlobalEmotes.filter(function (e) { return e.source === 'FFZ'; }));
        if (ffzGlob.length) {
            sections.push({ id: 'ffz', title: 'FrankerFaceZ Global', iconHtml: PICKER_ICONS.ffz, items: ffzGlob });
        }

        var stvGlob = filterList(bttvGlobalEmotes.filter(function (e) { return e.source === '7TV'; }));
        if (stvGlob.length) {
            sections.push({ id: 'stv', title: '7TV Global', iconHtml: PICKER_ICONS.stv, items: stvGlob });
        }

        var twChItems = filterList(twitchChannelEmotes);
        if (twChItems.length) {
            var stTitle = twitchChannelMeta.displayName || bttvCurrentChannel || 'Chaîne Twitch';
            var stIcon = twitchChannelMeta.avatar
                ? ('<img src="' + escapeHTML(twitchChannelMeta.avatar) + '" alt="' + escapeHTML(stTitle) + '">')
                : PICKER_ICONS.tw_fallback;
            sections.push({ id: 'tw_ch', title: stTitle, iconHtml: stIcon, items: twChItems });
        }

        for (var s = 0; s < twitchSubscribedSections.length; s++) {
            var subSec = twitchSubscribedSections[s];
            var subFiltered = filterList(subSec.items || []);
            if (subFiltered.length) {
                var subIcon = subSec.avatar
                    ? ('<img src="' + escapeHTML(subSec.avatar) + '" alt="' + escapeHTML(subSec.displayName) + '">')
                    : PICKER_ICONS.tw_fallback;
                sections.push({ id: subSec.id, title: subSec.displayName, iconHtml: subIcon, items: subFiltered });
            }
        }

        var twUnl = filterList(twitchUnlockedEmotes);
        if (twUnl.length) {
            sections.push({ id: 'tw_unlocked', title: 'Débloquées', iconHtml: PICKER_ICONS.tw_unlocked, items: twUnl });
        }

        var twGlob = filterList(twitchGlobalEmotes);
        if (twGlob.length) {
            sections.push({ id: 'tw_global', title: 'Twitch Global', iconHtml: PICKER_ICONS.tw_global, items: twGlob });
        }

        for (var ec = 0; ec < emojiCat.sections.length; ec++) {
            var emSec = emojiCat.sections[ec];
            var emFiltered = qClean ? filterList(emSec.items) : emSec.items;
            if (emFiltered.length) {
                sections.push({
                    id: emSec.id,
                    title: emSec.title,
                    iconHtml: emSec.iconHtml,
                    isEmojiSec: true,
                    items: emFiltered
                });
            }
        }

        if (bttvPickerObserver) {
            bttvPickerObserver.disconnect();
            bttvPickerObserver = null;
        }
        bttvPickerItemMap.clear();
        bttvPickerNextKey = 1;

        if (!sections.length) {
            railEl.innerHTML = '';
            scrollEl.innerHTML = '<div style="text-align:center;padding:36px 12px;color:#8e8e9e;font-size:12px;">Aucune émote ni émoji trouvé</div>';
            return;
        }

        // Barre latérale gauche dynamique façon BetterTTV (avec séparateur avant les Emojis)
        var railHtml = [];
        var insertedEmojiSep = false;
        for (var r = 0; r < sections.length; r++) {
            var rSec = sections[r];
            if (rSec.isEmojiSec && !insertedEmojiSep && r > 0) {
                insertedEmojiSep = true;
                railHtml.push('<div class="tp9-ep-rail-sep"></div>');
            }
            railHtml.push(
                '<button type="button" class="tp9-ep-cat' + (r === 0 ? ' tp9-ep-active' : '') + '" ' +
                'data-epsec="' + escapeHTML(rSec.id) + '" title="' + escapeHTML(rSec.title) + '">' +
                rSec.iconHtml +
                '</button>'
            );
        }
        railEl.innerHTML = railHtml.join('');

        // Hydratation immédiate des premières sections visibles + hydratation progressive au scroll pour les milliers suivantes
        var canLazyObserve = typeof IntersectionObserver === 'function';
        var immediateBudget = 220;
        var renderedCount = 0;

        scrollEl.innerHTML = sections.map(function (sec, idx) {
            var hydrateNow = !canLazyObserve || idx === 0 || renderedCount < immediateBudget;
            var gridInner = '';
            var lazyAttrs = '';
            if (hydrateNow) {
                renderedCount += sec.items.length;
                gridInner = buildPickerSectionItemsHtml(sec.items, favSet);
            } else {
                var estRows = Math.max(1, Math.ceil(sec.items.length / 9));
                lazyAttrs = ' data-ep-lazy="1" style="min-height:' + (estRows * 35) + 'px"';
            }
            return '<div class="tp9-ep-section" data-ep-section="' + escapeHTML(sec.id) + '">' +
                '<div class="tp9-ep-sec-title">' +
                    '<span class="tp9-ep-sec-title-left">' + sec.iconHtml + '<span>' + escapeHTML(sec.title) + '</span></span>' +
                    '<span class="tp9-ep-sec-count">' + sec.items.length + '</span>' +
                '</div>' +
                '<div class="tp9-ep-sec-grid"' + lazyAttrs + '>' + gridInner + '</div>' +
            '</div>';
        }).join('');

        scrollEl.scrollTop = 0;

        if (canLazyObserve) {
            bttvPickerObserver = new IntersectionObserver(function (entries) {
                for (var ei = 0; ei < entries.length; ei++) {
                    if (entries[ei].isIntersecting) {
                        hydratePickerSection(entries[ei].target);
                    }
                }
            }, { root: scrollEl, rootMargin: '360px 0px' });
        }

        var secDomNodes = scrollEl.querySelectorAll('.tp9-ep-section');
        for (var si = 0; si < secDomNodes.length; si++) {
            var domSec = secDomNodes[si];
            var gridEl = domSec.querySelector('.tp9-ep-sec-grid');
            if (gridEl && gridEl.getAttribute('data-ep-lazy') === '1' && sections[si]) {
                domSec.__tp9LazyItems = sections[si].items;
                domSec.__tp9FavSet = favSet;
                if (bttvPickerObserver) {
                    bttvPickerObserver.observe(domSec);
                }
            }
        }

        var firstEm = sections[0] && sections[0].items[0];
        var prevImg = bttvPickerEl.querySelector('.tp9-ep-prev-img');
        if (firstEm && prevImg && prevImg.style.visibility === 'hidden') {
            updatePickerPreviewFromEmote(firstEm);
        }
    }

    function ensureChatEmoteButton() {
        var nativePickerBtn = document.querySelector('[data-a-target="emote-picker-button"]');
        if (scriptIsOff() || pageConfig.emoteMenu === false) {
            var oldBtn = document.querySelector('.tp9-emote-picker-btn');
            if (oldBtn) oldBtn.remove();
            if (nativePickerBtn && nativePickerBtn.__tp9HiddenByUs) {
                nativePickerBtn.style.display = '';
                nativePickerBtn.__tp9HiddenByUs = false;
            }
            return;
        }
        if (!nativePickerBtn || !nativePickerBtn.parentElement) return;
        if (!nativePickerBtn.__tp9HiddenByUs) {
            nativePickerBtn.style.display = 'none';
            nativePickerBtn.__tp9HiddenByUs = true;
        }
        if (document.querySelector('.tp9-emote-picker-btn')) return;

        // Clone le bouton natif de Twitch pour hériter à 100% de son icône SVG officielle et de ses classes Twitch
        var btn = nativePickerBtn.cloneNode(true);
        btn.type = 'button';
        btn.removeAttribute('data-a-target');
        btn.removeAttribute('title');
        btn.querySelectorAll('[title]').forEach(function (el) { el.removeAttribute('title'); });
        btn.style.display = '';
        btn.classList.add('tp9-emote-picker-btn');
        btn.setAttribute('aria-label', 'Émotes & Émojis (Twitch / BTTV / 7TV / FFZ)');
        btn.setAttribute('data-tp9-tip', 'Émotes & Émojis (Twitch / BTTV / 7TV / FFZ)');
        if (typeof attachTooltips === 'function') {
            attachTooltips(btn);
        }

        btn.addEventListener('mousedown', function (e) {
            // Garde la position du curseur active dans l'éditeur Slate du tchat
            e.preventDefault();
        });
        btn.addEventListener('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            var popup = ensureEmotePickerPopup();
            if (popup.style.display === 'flex') {
                popup.style.display = 'none';
                btn.classList.remove('tp9-ep-btn-open');
                return;
            }
            if (!twitchGlobalsLoaded || !twitchUserEmotesAuthUsed) {
                loadTwitchGlobalAndUserEmotes(true);
            }
            var curChan = (typeof getTestChannel === 'function' ? getTestChannel() : '') || '';
            if (curChan && curChan.toLowerCase() !== bttvCurrentChannel) {
                loadBttvChannelEmotes(curChan);
            }
            btn.classList.add('tp9-ep-btn-open');
            var rect = btn.getBoundingClientRect();
            popup.style.display = 'flex';
            popup.style.left = Math.max(8, Math.min(rect.right - 392, window.innerWidth - 400)) + 'px';
            popup.style.top = Math.max(8, rect.top - 456) + 'px';
            renderEmotePickerGrid();
        });
        nativePickerBtn.parentElement.insertBefore(btn, nativePickerBtn);
    }

    // Boutons Capture d'écran PNG et Picture-in-Picture au style natif des contrôles du lecteur Twitch
    function buildNativeStyledPlayerButton(extraClass, labelText, svgInnerHtml) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'tp9-player-tool-btn ' + extraClass;
        btn.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" focusable="false" aria-hidden="true" role="presentation">' + svgInnerHtml + '</svg>';
        btn.setAttribute('aria-label', labelText);
        btn.setAttribute('data-tp9-tip', labelText);
        if (typeof attachTooltips === 'function') {
            attachTooltips(btn);
        }
        return btn;
    }

    function ensurePlayerToolButtons() {
        if (scriptIsOff() || pageConfig.playerTools === false) {
            document.querySelectorAll('.tp9-player-tool-btn').forEach(function (b) { b.remove(); });
            return;
        }
        var rightGroup = document.querySelector('.player-controls__right-control-group, [data-a-target="player-controls"] .player-controls__right-control-group');
        if (!rightGroup) return;

        var settingsBtn = rightGroup.querySelector('[data-a-target="player-settings-button"]');
        var settingsItem = settingsBtn;
        while (settingsItem && settingsItem.parentElement && settingsItem.parentElement !== rightGroup) {
            settingsItem = settingsItem.parentElement;
        }

        var existingSnap = rightGroup.querySelector('.tp9-snap-btn');
        var existingPip = rightGroup.querySelector('.tp9-pip-btn');
        if (existingSnap && existingPip) {
            // Maintient toujours nos boutons immédiatement à droite de la molette de paramètre Twitch
            if (settingsItem && settingsItem.parentElement === rightGroup && settingsItem.nextElementSibling !== existingSnap) {
                var refAfter = settingsItem.nextSibling;
                rightGroup.insertBefore(existingSnap, refAfter);
                rightGroup.insertBefore(existingPip, refAfter);
            }
            return;
        }

        var snapLabel = tt('Capturer une image du stream (PNG)', 'Capture stream screenshot (PNG)');
        // Cadre 20x16 (x=2..22, y=4..20 dans viewBox 24x24, rx=2, trait 2px) identique au pixel près au bouton voisin
        var snapSvg =
            '<path fill-rule="evenodd" d="M2 6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6zm2 0h16v12H4V6zm8 9.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zm0-1.8a1.7 1.7 0 1 1 0-3.4 1.7 1.7 0 0 1 0 3.4zM17.5 9a1 1 0 1 0 0-2 1 1 0 0 0 0 2z" clip-rule="evenodd"></path>';
        var snapBtn = buildNativeStyledPlayerButton('tp9-snap-btn', snapLabel, snapSvg);
        snapBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            snapBtn.blur();
            var video = getForegroundStreamVideo();
            if (!video || !video.videoWidth) return;
            try {
                var canvas = document.createElement('canvas');
                canvas.width = video.videoWidth;
                canvas.height = video.videoHeight;
                var ctx = canvas.getContext('2d');
                ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                canvas.toBlob(function (blob) {
                    if (!blob) return;
                    var url = URL.createObjectURL(blob);
                    var a = document.createElement('a');
                    var ch = getEffectiveVolumeChannel() || 'vod';
                    a.href = url;
                    a.download = 'twitch-' + ch + '-' + Date.now() + '.png';
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
                    dvrShowHint('<span>Capture PNG enregistrée</span>');
                }, 'image/png');
            } catch (err) {}
        });

        var pipLabel = tt('Mode Picture-in-Picture (PiP)', 'Picture-in-Picture (PiP)');
        // Cadre 20x16 (x=2..22, y=4..20 dans viewBox 24x24, rx=2, trait 2px) identique au pixel près au bouton voisin + mini-écran PiP
        var pipSvg =
            '<path fill-rule="evenodd" d="M2 6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6zm2 0h16v12H4V6zm7 5.5a.5.5 0 0 1 .5-.5h6.5a.5.5 0 0 1 .5.5v4.5a.5.5 0 0 1-.5.5h-6.5a.5.5 0 0 1-.5-.5v-4.5z" clip-rule="evenodd"></path>';
        var pipBtn = buildNativeStyledPlayerButton('tp9-pip-btn', pipLabel, pipSvg);
        pipBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            pipBtn.blur();
            var video = getForegroundStreamVideo();
            if (!video) return;
            try {
                if (document.pictureInPictureElement) {
                    document.exitPictureInPicture();
                } else if (video.requestPictureInPicture) {
                    video.requestPictureInPicture();
                }
            } catch (err) {}
        });

        if (settingsItem && settingsItem.parentElement === rightGroup) {
            var afterSettings = settingsItem.nextSibling;
            rightGroup.insertBefore(snapBtn, afterSettings);
            rightGroup.insertBefore(pipBtn, afterSettings);
        } else {
            rightGroup.insertBefore(pipBtn, rightGroup.firstElementChild);
            rightGroup.insertBefore(snapBtn, rightGroup.firstElementChild);
        }
    }

    function stopSidebarAdFreeStream() {
        if (bttvSidebarHls) {
            try { bttvSidebarHls.destroy(); } catch (e) {}
            bttvSidebarHls = null;
        }
        if (bttvSidebarCard) {
            var vid = bttvSidebarCard.querySelector('video');
            if (vid) {
                vid.style.opacity = '0';
                try {
                    vid.pause();
                    vid.removeAttribute('src');
                    vid.load();
                } catch (e) {}
            }
        }
    }

    // Construit des en-têtes GQL strictement anonymes et isolés (sans Authorization ni cookies)
    // pour l'aperçu live sans pub de la barre latérale.
    var bttvSidebarAnonDeviceId = null;
    function buildSidebarVaftGqlHeaders(forceRotate) {
        if (typeof spBuildAutoplayGqlHeaders === 'function') {
            return spBuildAutoplayGqlHeaders(!!forceRotate);
        }
        if (forceRotate || !bttvSidebarAnonDeviceId || bttvSidebarAnonDeviceId === spDeviceId) {
            var chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
            var nextId = '';
            for (var i = 0; i < 32; i++) {
                nextId += chars.charAt(Math.floor(Math.random() * chars.length));
            }
            bttvSidebarAnonDeviceId = nextId;
        }
        return {
            'Client-ID': TWITCH_GQL_CLIENT_ID || 'kimne78kx3ncx6brgo4mv6wki5h1ko',
            'X-Device-Id': bttvSidebarAnonDeviceId,
            'Device-ID': bttvSidebarAnonDeviceId,
            'Content-Type': 'application/json'
        };
    }

    function fetchSidebarTokenUsherUrl(login, playerType, rotateDevice) {
        var nativeFetch = typeof spNativeFetch === 'function' ? spNativeFetch : window.fetch;
        return nativeFetch('https://gql.twitch.tv/gql', {
            method: 'POST',
            credentials: 'omit',
            headers: buildSidebarVaftGqlHeaders(!!rotateDevice),
            body: JSON.stringify({
                operationName: 'PlaybackAccessToken',
                variables: {
                    isLive: true,
                    login: login,
                    isVod: false,
                    vodID: '',
                    playerType: playerType,
                    platform: playerType === 'autoplay' ? 'android' : 'web'
                },
                extensions: {
                    persistedQuery: {
                        version: 1,
                        sha256Hash: 'ed230aa1e33e07eebb8928504583da78a5173989fadfb1ac94be06a04f3cdbe9'
                    }
                }
            })
        })
            .then(function (r) { return r.ok ? r.json() : null; })
            .then(function (res) {
                var token = res && res.data && res.data.streamPlaybackAccessToken;
                if (!token || !token.value || !token.signature) return null;
                return (
                    'https://usher.ttvnw.net/api/channel/hls/' + encodeURIComponent(login) + '.m3u8' +
                    '?allow_source=true&allow_audio_only=true&fast_bread=true' +
                    '&p=' + Math.floor(Math.random() * 999999) +
                    '&player_backend=mediaplayer&playlist_include_framerate=true&reassignments_supported=true' +
                    '&sig=' + encodeURIComponent(token.signature) +
                    '&supported_codecs=avc1&token=' + encodeURIComponent(token.value) +
                    '&cdm=wv&player_version=1.28.0'
                );
            })
            .catch(function () { return null; });
    }

    function getSidebarFallbackProxyUrls(login) {
        var urls = [];
        if (!proxiesOn() || scriptIsOff()) return urls;
        if (pageConfig && Array.isArray(pageConfig.proxies)) {
            for (var i = 0; i < pageConfig.proxies.length; i++) {
                var p = pageConfig.proxies[i];
                if (p && p.enabled && !p.quarantine && p.url && p.url.indexOf('{channel}') !== -1) {
                    urls.push(p.url.replace('{channel}', encodeURIComponent(login)));
                    if (urls.length >= 2) break;
                }
            }
        }
        return urls;
    }

    var bttvSidebarHoverSeq = 0;

    // Lance l'aperçu live dans la barre latérale sans aucune pub (autoplay VAFT -> embed -> proxy + blocage strict de stitched-ad)
    function startSidebarAdFreeStream(login, videoEl, hoverSeq) {
        stopSidebarAdFreeStream();
        if (!login || !videoEl) return;
        var activeSeq = typeof hoverSeq === 'number' ? hoverSeq : bttvSidebarHoverSeq;

        var candidateTypes = ['autoplay', 'embed', 'popout'];
        var proxyUrls = getSidebarFallbackProxyUrls(login);
        var stepIdx = 0;
        var proxyIdx = 0;
        var streamCleanVerified = false;

        function isSessionAlive() {
            return (
                bttvSidebarHoverSeq === activeSeq &&
                bttvSidebarHoverLogin === login &&
                Boolean(bttvSidebarCard && bttvSidebarCard.style.display !== 'none')
            );
        }

        function tryNextCandidate() {
            if (!isSessionAlive()) return;
            if (stepIdx < candidateTypes.length) {
                var isRetryAfterAd = stepIdx > 0;
                var pType = candidateTypes[stepIdx++];
                fetchSidebarTokenUsherUrl(login, pType, isRetryAfterAd).then(function (usherUrl) {
                    if (!isSessionAlive()) return;
                    if (!usherUrl) {
                        tryNextCandidate();
                        return;
                    }
                    bootSidebarHlsOnUrl(usherUrl);
                });
            } else if (proxyIdx < proxyUrls.length) {
                var pUrl = proxyUrls[proxyIdx++];
                bootSidebarHlsOnUrl(pUrl);
            }
        }

        function bootSidebarHlsOnUrl(sourceUrl) {
            if (!isSessionAlive()) return;
            if (bttvSidebarHls) {
                try { bttvSidebarHls.stopLoad(); bttvSidebarHls.destroy(); } catch (e) {}
                bttvSidebarHls = null;
            }
            streamCleanVerified = false;
            videoEl.style.opacity = '0';

            var HlsLib = typeof dvrHlsLib === 'function' ? dvrHlsLib() : window.Hls;
            if (HlsLib && HlsLib.isSupported && HlsLib.isSupported()) {
                var hls = new HlsLib({
                    enableWorker: false,
                    lowLatencyMode: true,
                    maxBufferLength: 6,
                    maxMaxBufferLength: 10,
                    startLevel: 0,
                    xhrSetup: function (xhr) {
                        try { xhr.withCredentials = false; } catch (eXhr) {}
                    },
                    fetchSetup: function (context, initParams) {
                        var nextInit = Object.assign({}, initParams || {}, { credentials: 'omit' });
                        return new Request(context.url, nextInit);
                    }
                });
                bttvSidebarHls = hls;
                hls.loadSource(sourceUrl);
                hls.attachMedia(videoEl);

                hls.on(HlsLib.Events.MANIFEST_PARSED, function () {
                    if (!isSessionAlive() || bttvSidebarHls !== hls) return;
                    if (hls.levels && hls.levels.length > 1) {
                        var targetLevel = 0;
                        for (var l = 0; l < hls.levels.length; l++) {
                            var h = hls.levels[l].height || 0;
                            if (h >= 360 && h <= 540) {
                                targetLevel = l;
                                break;
                            }
                        }
                        hls.currentLevel = targetLevel;
                    }
                });

                hls.on(HlsLib.Events.LEVEL_LOADED, function (ev, data) {
                    if (!isSessionAlive() || bttvSidebarHls !== hls) return;
                    var rawM3u8 = (data && data.details && data.details.m3u8) || '';
                    var hasAdMarker = rawM3u8.indexOf('stitched-ad') !== -1 || rawM3u8.indexOf('twitch-ad') !== -1;
                    if (!hasAdMarker && data && data.details && Array.isArray(data.details.fragments)) {
                        for (var f = 0; f < data.details.fragments.length; f++) {
                            var frag = data.details.fragments[f];
                            var title = (frag && frag.title) || '';
                            if (title && title.indexOf('live') === -1 && title.indexOf('Amazon') !== -1) {
                                hasAdMarker = true;
                                break;
                            }
                        }
                    }
                    if (hasAdMarker) {
                        // Cette source contient une pub : détruit l'instance HLS actuelle et bascule immédiatement sur la source de secours suivante
                        videoEl.style.opacity = '0';
                        try { videoEl.pause(); } catch (e) {}
                        try { hls.stopLoad(); hls.destroy(); } catch (e2) {}
                        if (bttvSidebarHls === hls) bttvSidebarHls = null;
                        tryNextCandidate();
                        return;
                    }
                    streamCleanVerified = true;
                    videoEl.muted = true;
                    var p = videoEl.play();
                    if (p && typeof p.catch === 'function') p.catch(function () {});
                    if (!videoEl.paused && videoEl.readyState >= 2) {
                        videoEl.style.opacity = '1';
                    }
                });

                hls.on(HlsLib.Events.ERROR, function (ev, data) {
                    if (data && data.fatal && isSessionAlive() && bttvSidebarHls === hls) {
                        try { hls.stopLoad(); hls.destroy(); } catch (e2) {}
                        if (bttvSidebarHls === hls) bttvSidebarHls = null;
                        tryNextCandidate();
                    }
                });

                videoEl.onplaying = function () {
                    if (isSessionAlive() && streamCleanVerified) {
                        videoEl.style.opacity = '1';
                    }
                };
            }
        }

        tryNextCandidate();
    }

    function hideSidebarLivePreview() {
        bttvSidebarHoverSeq++;
        bttvSidebarHoverLogin = '';
        if (bttvSidebarIframeTimer) {
            clearTimeout(bttvSidebarIframeTimer);
            bttvSidebarIframeTimer = null;
        }
        stopSidebarAdFreeStream();
        if (bttvSidebarCard && bttvSidebarCard.style.display !== 'none') {
            bttvSidebarCard.style.display = 'none';
        }
    }

    // Menu flottant d'autocomplétion :émote au-dessus du champ de tchat
    function suppressNativeTwitchColonTray(input, hide) {
        if (document.body) {
            document.body.classList.toggle('tp9-colon-ac-open', !!hide);
        }
        if (!hide) {
            document.querySelectorAll('.tp9-hidden-native-ac').forEach(function (el) {
                el.classList.remove('tp9-hidden-native-ac');
            });
            return;
        }
        if (!input) return;
        var chatInputRoot = input.closest('.chat-input, [data-test-selector="chat-input-container"]') || input.parentElement;
        if (!chatInputRoot) return;
        var inputRect = input.getBoundingClientRect();
        // Masque tout tiroir flottant que Twitch affiche juste au-dessus du champ de saisie pour :code
        chatInputRoot.querySelectorAll('div, ul').forEach(function (el) {
            if (el === input || el.id === 'tp9-chat-input-mirror' || el.contains(input)) return;
            if (el.closest('#tp9-chat-input-mirror')) return;
            var r = el.getBoundingClientRect();
            if (r.height >= 24 && r.height <= 360 && r.width >= 120 && r.bottom <= inputRect.top + 14 && r.bottom >= inputRect.top - 40) {
                el.classList.add('tp9-hidden-native-ac');
            }
        });
    }

    function hideColonAutocompletePopup() {
        bttvAcMatches = [];
        bttvAcIdx = 0;
        suppressNativeTwitchColonTray(null, false);
        if (bttvAcEl && bttvAcEl.style.display !== 'none') {
            bttvAcEl.style.display = 'none';
        }
    }

    function applyColonAutocompleteChoice(em, input) {
        if (!em || !input) return;
        var currentText = (input.value !== undefined ? input.value : input.textContent) || '';
        var insertVal = em.insertText || em.code;
        var replaced = currentText.replace(/:([a-zA-Z0-9_+-]{1,32})\s*$/, insertVal);
        recordFrequentEmote(em.code);
        hideColonAutocompletePopup();
        insertTextIntoTwitchChat(replaced, true);
    }

    function renderColonAutocompletePopup(input) {
        if (!bttvAcMatches.length) {
            hideColonAutocompletePopup();
            return;
        }
        suppressNativeTwitchColonTray(input, true);
        if (!bttvAcEl) {
            bttvAcEl = document.createElement('div');
            bttvAcEl.id = 'tp9-emote-autocomplete';
            document.body.appendChild(bttvAcEl);
            ['mousedown', 'mouseup', 'click', 'wheel'].forEach(function (evName) {
                bttvAcEl.addEventListener(evName, function (e) { e.stopPropagation(); });
            });
            bttvAcEl.addEventListener('error', function (e) {
                var img = e.target;
                if (img && img.tagName === 'IMG' && img.nextElementSibling && img.nextElementSibling.classList.contains('tp9-ep-emoji-fb')) {
                    img.style.display = 'none';
                    img.nextElementSibling.style.display = 'inline';
                }
            }, true);
        }
        bttvAcEl.innerHTML = bttvAcMatches.map(function (em, idx) {
            var u1 = resolveEmoteDisplayUrl(em, false);
            var dispCode = em.code.charAt(0) === ':' ? em.code : (':' + em.code + ':');
            var fbSpan = em.isEmoji ? ('<span class="tp9-ep-emoji-fb" style="display:none;font-size:18px;width:22px;text-align:center;">' + escapeHTML(em.insertText) + '</span>') : '';
            return '<div class="tp9-ac-item' + (idx === bttvAcIdx ? ' tp9-ac-active' : '') + '" data-ac-idx="' + idx + '">' +
                '<img src="' + escapeHTML(u1) + '" alt="' + escapeHTML(em.code) + '">' + fbSpan +
                '<span class="tp9-ac-code">' + escapeHTML(dispCode) + '</span>' +
                '<span class="tp9-ac-src">' + escapeHTML(em.source) + '</span>' +
            '</div>';
        }).join('');

        bttvAcEl.querySelectorAll('.tp9-ac-item').forEach(function (row) {
            row.addEventListener('mousedown', function (e) {
                e.preventDefault();
                e.stopPropagation();
                var i = parseInt(row.getAttribute('data-ac-idx'), 10);
                if (bttvAcMatches[i]) {
                    applyColonAutocompleteChoice(bttvAcMatches[i], input);
                }
            });
        });

        var rect = input.getBoundingClientRect();
        bttvAcEl.style.display = 'flex';
        var h = bttvAcEl.offsetHeight || 180;
        bttvAcEl.style.left = Math.max(8, Math.min(rect.left, window.innerWidth - 268)) + 'px';
        bttvAcEl.style.top = Math.max(8, rect.top - h - 6) + 'px';
        setTimeout(function () {
            if (bttvAcEl && bttvAcEl.style.display === 'flex') {
                suppressNativeTwitchColonTray(input, true);
            }
        }, 30);
    }

    function updateColonAutocompleteFromInput(input) {
        if (scriptIsOff() || pageConfig.colonAutocomplete === false || !input) {
            hideColonAutocompletePopup();
            return;
        }
        var currentText = (input.value !== undefined ? input.value : input.textContent) || '';
        var m = currentText.match(/(?:^|\s):(\+1|-1|[a-zA-Z0-9_+-]{2,28})$/);
        if (!m) {
            hideColonAutocompletePopup();
            return;
        }
        var q = m[1].toLowerCase();
        var matches = [];
        var seenCodes = new Set();

        function pushCandidate(em, rank) {
            if (!em || !em.code || seenCodes.has(em.code)) return;
            seenCodes.add(em.code);
            matches.push({ em: em, rank: rank, len: em.code.length });
        }

        if (pageConfig.bttvEmotes !== false || pageConfig.stvEmotes !== false) {
            bttvEmoteMap.forEach(function (em) {
                var lc = em.code.toLowerCase();
                var idx = lc.indexOf(q);
                if (idx !== -1) {
                    pushCandidate(em, idx === 0 ? 0 : 2);
                }
            });
        }

        twitchUnlockedEmoteMap.forEach(function (em) {
            var lc = em.code.toLowerCase();
            var idx = lc.indexOf(q);
            if (idx !== -1) {
                pushCandidate(em, idx === 0 ? 0 : 2);
            }
        });

        if (typeof ensureEmojiCatalog === 'function') {
            var emojiCat = ensureEmojiCatalog();
            var qPref = ':' + q;
            for (var i = 0; i < emojiCat.flat.length; i++) {
                var eItem = emojiCat.flat[i];
                var terms = eItem.searchTerms;
                if (terms.indexOf(q) === -1) continue;
                var primaryClean = eItem.code.slice(1, -1);
                var rank = primaryClean.indexOf(q) === 0 ? 0 : (terms.indexOf(qPref) !== -1 ? 1 : 3);
                pushCandidate(eItem, rank);
            }
        }

        matches.sort(function (a, b) {
            if (a.rank !== b.rank) return a.rank - b.rank;
            return a.len - b.len;
        });
        bttvAcMatches = matches.slice(0, 10).map(function (x) { return x.em; });
        bttvAcIdx = 0;
        renderColonAutocompletePopup(input);
    }

    function ensureReplyThreadCard() {
        if (!bttvReplyThreadCard) {
            bttvReplyThreadCard = document.createElement('div');
            bttvReplyThreadCard.id = 'tp9-reply-thread-card';
            bttvReplyThreadCard.innerHTML =
                '<div class="tp9-rtc-head">' +
                    '<span class="tp9-rtc-title"></span>' +
                    '<span class="tp9-rtc-hint"></span>' +
                '</div>' +
                '<div class="tp9-rtc-list"></div>' +
                '<div class="tp9-rtc-foot" style="display:none;"></div>';
            document.body.appendChild(bttvReplyThreadCard);
        }
        return bttvReplyThreadCard;
    }

    function clearReplyThreadPeers() {
        for (var i = 0; i < bttvHighlightedPeerEls.length; i++) {
            var el = bttvHighlightedPeerEls[i];
            if (el && el.classList) {
                el.classList.remove('tp9-msg-thread-peer');
                el.classList.remove('tp9-msg-thread-parent-peer');
            }
        }
        bttvHighlightedPeerEls.length = 0;
    }

    function addReplyThreadPeerHighlight(el, isParent) {
        if (!el || !el.classList || el.isConnected === false) return;
        el.classList.add(isParent ? 'tp9-msg-thread-parent-peer' : 'tp9-msg-thread-peer');
        if (bttvHighlightedPeerEls.indexOf(el) === -1) {
            bttvHighlightedPeerEls.push(el);
        }
    }

    function clearReplyThreadHover(alsoHideJumpBack) {
        bttvCurrentHoverTarget = null;
        clearReplyThreadPeers();
        if (bttvReplyThreadCard && bttvReplyThreadCard.style.display !== 'none') {
            bttvReplyThreadCard.style.display = 'none';
        }
        if (alsoHideJumpBack) {
            hideChatJumpBackPill();
        }
    }

    function hideChatJumpBackPill() {
        bttvJumpOriginMsgEl = null;
        if (bttvJumpBackPill && bttvJumpBackPill.style.display !== 'none') {
            bttvJumpBackPill.style.display = 'none';
        }
    }

    function showChatJumpBackPill(scroller, container, originMsgEl) {
        bttvJumpOriginMsgEl = originMsgEl || null;
        if (!bttvJumpBackPill) {
            bttvJumpBackPill = document.createElement('div');
            bttvJumpBackPill.id = 'tp9-chat-jump-back';
            var btnOrigin = document.createElement('button');
            btnOrigin.type = 'button';
            btnOrigin.className = 'tp9-jb-btn tp9-jb-origin';
            var btnLive = document.createElement('button');
            btnLive.type = 'button';
            btnLive.className = 'tp9-jb-btn tp9-jb-live';
            var btnClose = document.createElement('button');
            btnClose.type = 'button';
            btnClose.className = 'tp9-jb-close';
            btnClose.textContent = '\u00d7';

            btnOrigin.addEventListener('click', function (ev) {
                ev.preventDefault();
                ev.stopPropagation();
                var orig = bttvJumpOriginMsgEl;
                hideChatJumpBackPill();
                if (orig && orig.isConnected) {
                    jumpToChatMessageElement(orig, null);
                } else {
                    resumeTwitchChatToLive(bttvObservedChatNode, null);
                }
            });
            btnLive.addEventListener('click', function (ev) {
                ev.preventDefault();
                ev.stopPropagation();
                hideChatJumpBackPill();
                var curCont = bttvObservedChatNode;
                var curSc = resolveChatScroller(curCont);
                bttvChatHoverPaused = false;
                bttvChatManualScrolled = false;
                bttvManualMovedAway = false;
                resumeTwitchChatToLive(curCont, curSc);
            });
            btnClose.addEventListener('click', function (ev) {
                ev.preventDefault();
                ev.stopPropagation();
                hideChatJumpBackPill();
            });

            bttvJumpBackPill.appendChild(btnOrigin);
            bttvJumpBackPill.appendChild(btnLive);
            bttvJumpBackPill.appendChild(btnClose);
            document.body.appendChild(bttvJumpBackPill);
        }

        var originBtn = bttvJumpBackPill.querySelector('.tp9-jb-origin');
        var liveBtn = bttvJumpBackPill.querySelector('.tp9-jb-live');
        if (originBtn) {
            originBtn.textContent = tt('\u21a9 Retour r\u00e9ponse', '\u21a9 Back to reply');
            originBtn.style.display = (originMsgEl && originMsgEl.isConnected) ? 'inline-block' : 'none';
        }
        if (liveBtn) {
            liveBtn.textContent = tt('\u2193 Direct', '\u2193 Live');
        }

        bttvJumpBackPill.style.display = 'inline-flex';
        var refEl = scroller || container || bttvObservedChatNode;
        if (refEl && typeof refEl.getBoundingClientRect === 'function') {
            var r = refEl.getBoundingClientRect();
            if (r.width > 0 && r.height > 0) {
                var pw = bttvJumpBackPill.offsetWidth || 190;
                var ph = bttvJumpBackPill.offsetHeight || 30;
                var left = Math.max(8, Math.min(r.left + (r.width - pw) / 2, window.innerWidth - pw - 8));
                var top = Math.max(8, Math.min(r.bottom - ph - 38, window.innerHeight - ph - 8));
                bttvJumpBackPill.style.left = left + 'px';
                bttvJumpBackPill.style.top = top + 'px';
            }
        }
    }

    function appendSafePreviewPartsToNode(bodySpan, rec) {
        var parts = rec && Array.isArray(rec.parts) && rec.parts.length ? rec.parts : null;
        if (parts) {
            for (var i = 0; i < parts.length; i++) {
                var p = parts[i];
                if (p.t === 'img' && p.src && /^https:\/\//i.test(p.src)) {
                    var img = document.createElement('img');
                    img.src = p.src;
                    img.alt = p.alt || '';
                    bodySpan.appendChild(img);
                } else if (p.v) {
                    bodySpan.appendChild(document.createTextNode(p.v));
                }
            }
            return;
        }
        var raw = (rec && rec.bodyText) || '';
        if (!raw) return;
        if (bttvEmoteMap && bttvEmoteMap.size > 0) {
            var tokens = raw.split(/(\s+)/);
            for (var t = 0; t < tokens.length; t++) {
                var tok = tokens[t];
                var em = bttvEmoteMap.get(tok);
                if (em && em.url1x && /^https:\/\//i.test(em.url1x)) {
                    var eImg = document.createElement('img');
                    eImg.src = resolveEmoteDisplayUrl(em, false);
                    eImg.alt = em.code;
                    bodySpan.appendChild(eImg);
                } else if (tok) {
                    bodySpan.appendChild(document.createTextNode(tok));
                }
            }
        } else {
            bodySpan.appendChild(document.createTextNode(raw));
        }
    }

    function positionReplyThreadCardNear(anchorEl) {
        if (!bttvReplyThreadCard || !anchorEl || typeof anchorEl.getBoundingClientRect !== 'function') return;
        var ar = anchorEl.getBoundingClientRect();
        var chatCol = anchorEl.closest(
            '.stream-chat, [data-a-target="stream-chat"], .chat-room, .channel-root__right-column, [data-a-target="right-column-chat-bar"]'
        ) || bttvObservedChatNode || anchorEl;
        var cr = chatCol && typeof chatCol.getBoundingClientRect === 'function' ? chatCol.getBoundingClientRect() : ar;
        var cw = bttvReplyThreadCard.offsetWidth || 325;
        var ch = bttvReplyThreadCard.offsetHeight || 120;
        var vw = window.innerWidth || 1280;
        var vh = window.innerHeight || 720;

        var left;
        var top;
        if (!pageConfig.chatOnLeft && cr.left >= cw + 16) {
            left = cr.left - cw - 10;
            top = Math.max(8, Math.min(ar.top - 8, vh - ch - 8));
        } else if (pageConfig.chatOnLeft && (vw - cr.right) >= cw + 16) {
            left = cr.right + 10;
            top = Math.max(8, Math.min(ar.top - 8, vh - ch - 8));
        } else if (cr.left >= cw + 16) {
            left = cr.left - cw - 10;
            top = Math.max(8, Math.min(ar.top - 8, vh - ch - 8));
        } else if ((vw - cr.right) >= cw + 16) {
            left = cr.right + 10;
            top = Math.max(8, Math.min(ar.top - 8, vh - ch - 8));
        } else {
            left = Math.max(8, Math.min(cr.left + 8, vw - cw - 8));
            top = ar.top >= ch + 14 ? (ar.top - ch - 8) : Math.min(vh - ch - 8, ar.bottom + 8);
        }
        bttvReplyThreadCard.style.left = Math.round(left) + 'px';
        bttvReplyThreadCard.style.top = Math.round(Math.max(8, top)) + 'px';
    }

    function renderReplyThreadPreviewCard(titleText, hintText, items, currentRec, parentRec, footerText, anchorEl) {
        var card = ensureReplyThreadCard();
        var titleEl = card.querySelector('.tp9-rtc-title');
        var hintEl = card.querySelector('.tp9-rtc-hint');
        var listEl = card.querySelector('.tp9-rtc-list');
        var footEl = card.querySelector('.tp9-rtc-foot');

        if (titleEl) titleEl.textContent = titleText || '';
        if (hintEl) {
            hintEl.textContent = hintText || '';
            hintEl.style.display = hintText ? 'inline-block' : 'none';
        }
        if (listEl) {
            listEl.textContent = '';
            var me = getCurrentTwitchUserLogins();
            for (var i = 0; i < items.length; i++) {
                var it = items[i];
                if (!it) continue;
                var row = document.createElement('div');
                row.className = 'tp9-rtc-item';
                var itLogin = (it.authorLogin || '').toLowerCase();
                var isMe = Boolean(
                    (me.login && itLogin === me.login) ||
                    (me.displayLower && (itLogin === me.displayLower || (it.authorDisplay || '').toLowerCase() === me.displayLower))
                );
                if (parentRec && it === parentRec) {
                    row.classList.add('tp9-rtc-item--parent');
                } else if (currentRec && it === currentRec) {
                    row.classList.add('tp9-rtc-item--current');
                } else if (isMe) {
                    row.classList.add('tp9-rtc-item--me');
                }

                if (it.tsText) {
                    var ts = document.createElement('span');
                    ts.className = 'tp9-rtc-ts';
                    ts.textContent = it.tsText;
                    row.appendChild(ts);
                }
                var au = document.createElement('span');
                au.className = 'tp9-rtc-author';
                au.textContent = (it.authorDisplay || it.authorLogin || '?') + ':';
                au.style.color = it.authorColor || '#bf94ff';
                row.appendChild(au);

                var bd = document.createElement('span');
                bd.className = 'tp9-rtc-body';
                appendSafePreviewPartsToNode(bd, it);
                row.appendChild(bd);

                listEl.appendChild(row);
            }
        }
        if (footEl) {
            if (footerText) {
                footEl.textContent = footerText;
                footEl.style.display = 'block';
            } else {
                footEl.textContent = '';
                footEl.style.display = 'none';
            }
        }
        card.style.display = 'block';
        positionReplyThreadCardNear(anchorEl);
    }

    function findPrecedingDomMessageMatching(refMsgEl, userLower, snippetText) {
        if (!refMsgEl || !userLower) return null;
        var cleanSnip = (snippetText || '')
            .replace(/(?:\.\.\.|…)+\s*$/, '')
            .replace(/\s+/g, ' ')
            .trim()
            .toLowerCase();
        var cleanNoLead = '';
        if (cleanSnip.charAt(0) === '@') {
            var sp = cleanSnip.indexOf(' ');
            if (sp > 1) cleanNoLead = cleanSnip.slice(sp + 1).trim();
        }

        var prev = refMsgEl.previousElementSibling;
        var steps = 0;
        while (prev && steps < 250) {
            steps++;
            if (prev.matches && prev.matches('.chat-line__message, [data-a-target="chat-line-message"]')) {
                var pMeta = ensureChatMessageMeta(prev);
                var pUser = (pMeta && pMeta.authorLogin) || (prev.getAttribute('data-tp9-author') || '').toLowerCase();
                var pDisp = (pMeta && pMeta.authorLower) || '';
                if (pUser === userLower || pDisp === userLower) {
                    if (!cleanSnip) return prev;
                    var pBody = extractChatMessagePlainText(prev);
                    if (doesBodyMatchReplySnippet(pBody, cleanSnip, cleanNoLead)) {
                        return prev;
                    }
                }
            }
            prev = prev.previousElementSibling;
        }
        return null;
    }

    function dedupePreviewRecords(items, curRec, parentRec) {
        if (!items || !items.length) return [];
        var out = [];
        var isSynth = function (id) {
            return !id || /^(?:dom-|irc-|synthetic-)/.test(id);
        };
        for (var i = 0; i < items.length; i++) {
            var it = items[i];
            if (!it) continue;
            var itAuthor = (it.authorLogin || it.authorDisplay || '').toLowerCase();
            var itNorm = normalizeChatBodyForMatch(it.bodyText || '');
            var itStripped = stripLeadingMentionForMatch(itNorm, it.parentUserLogin || '', '');
            var dupIdx = -1;
            for (var j = 0; j < out.length; j++) {
                var ex = out[j];
                if (ex === it || (ex.id && it.id && ex.id === it.id)) {
                    dupIdx = j;
                    break;
                }
                var exAuthor = (ex.authorLogin || ex.authorDisplay || '').toLowerCase();
                if (!itAuthor || itAuthor !== exAuthor || !itNorm) continue;
                var exNorm = normalizeChatBodyForMatch(ex.bodyText || '');
                var exStripped = stripLeadingMentionForMatch(exNorm, ex.parentUserLogin || '', '');
                var sameText =
                    exNorm === itNorm ||
                    (exStripped && itStripped && exStripped === itStripped);
                if (!sameText) continue;
                var closeInTime =
                    !ex.createdAt || !it.createdAt || Math.abs(it.createdAt - ex.createdAt) <= 12000;
                if (isSynth(ex.id) || isSynth(it.id) || closeInTime) {
                    dupIdx = j;
                    break;
                }
            }
            if (dupIdx === -1) {
                out.push(it);
            } else {
                var kept = out[dupIdx];
                // Préserve la référence exacte de parentRec ou curRec pour le style visuel dans la carte
                var preferIt =
                    (it === parentRec || it === curRec) ||
                    (kept !== parentRec && kept !== curRec && isSynth(kept.id) && !isSynth(it.id));
                var winner = preferIt ? it : kept;
                var loser = preferIt ? kept : it;
                if ((!winner.msgEl || winner.msgEl.isConnected === false) && loser.msgEl) {
                    winner.msgEl = loser.msgEl;
                }
                if (!winner.tsText && loser.tsText) winner.tsText = loser.tsText;
                if ((!winner.parts || !winner.parts.length) && loser.parts && loser.parts.length) {
                    winner.parts = loser.parts;
                }
                out[dupIdx] = winner;
            }
        }
        return out;
    }

    function filterReplyBranchRecords(rawThread, curRec, parentRec, rootId) {
        if (!rawThread || !rawThread.length) return [];
        var byId = new Map();
        for (var i = 0; i < rawThread.length; i++) {
            var r0 = rawThread[i];
            if (r0 && r0.id) byId.set(r0.id, r0);
        }

        var branchSet = new Set();
        var ancestorIds = new Set();
        var descendantIds = new Set();
        var participants = new Set();
        var addParticipant = function (u) {
            if (u) participants.add(String(u).toLowerCase());
        };

        // 1. Chaîne ascendante directe de la réponse survolée (curRec -> parentRec -> ... -> racine)
        var stepAnc = curRec;
        var hops = 0;
        while (stepAnc && hops < 25) {
            hops++;
            if (branchSet.has(stepAnc)) break;
            branchSet.add(stepAnc);
            if (stepAnc.id) ancestorIds.add(stepAnc.id);
            addParticipant(stepAnc.authorLogin || stepAnc.authorDisplay);
            addParticipant(stepAnc.parentUserLogin);
            var nextPid = stepAnc.parentMsgId;
            if (!nextPid) break;
            var nextAnc = byId.get(nextPid) || bttvChatMsgById.get(nextPid) || null;
            if (!nextAnc && stepAnc === curRec && parentRec) {
                nextAnc = parentRec;
            }
            stepAnc = nextAnc;
        }
        if (parentRec && !branchSet.has(parentRec)) {
            branchSet.add(parentRec);
            if (parentRec.id) ancestorIds.add(parentRec.id);
            addParticipant(parentRec.authorLogin || parentRec.authorDisplay);
        }
        if (curRec && curRec.id) {
            descendantIds.add(curRec.id);
        }

        // 2. Réponses descendantes directes de curRec (suite de CE sous-fil)
        var changed = true;
        while (changed) {
            changed = false;
            for (var d = 0; d < rawThread.length; d++) {
                var rd = rawThread[d];
                if (!rd || branchSet.has(rd)) continue;
                if (rd.parentMsgId && descendantIds.has(rd.parentMsgId)) {
                    branchSet.add(rd);
                    if (rd.id) descendantIds.add(rd.id);
                    addParticipant(rd.authorLogin || rd.authorDisplay);
                    changed = true;
                }
            }
        }

        // 3. Réponses sœurs entre les MÊMES participants de cette branche (ex: double réponse à la racine M0 par le même interlocuteur),
        // tout en excluant strictement les conversations parallèles avec d'autres membres sur la même racine M0
        for (var s = 0; s < rawThread.length; s++) {
            var rs = rawThread[s];
            if (!rs || branchSet.has(rs)) continue;
            var rsAuthor = (rs.authorLogin || rs.authorDisplay || '').toLowerCase();
            var rsTarget = (rs.parentUserLogin || '').toLowerCase();
            var rsPid = rs.parentMsgId || '';
            if (!rsAuthor || !participants.has(rsAuthor)) continue;
            if (rsTarget && !participants.has(rsTarget)) continue;
            if (rsPid && !ancestorIds.has(rsPid) && !descendantIds.has(rsPid) && rsPid !== rootId) continue;
            branchSet.add(rs);
            if (rs.id) descendantIds.add(rs.id);
        }

        var filtered = [];
        for (var k = 0; k < rawThread.length; k++) {
            if (branchSet.has(rawThread[k])) {
                filtered.push(rawThread[k]);
            }
        }
        return filtered;
    }

    function resolveParentRecordAndElementForReply(msgEl) {
        if (!msgEl) return { parentRec: null, parentEl: null, meta: null };
        var meta = ensureChatMessageMeta(msgEl);
        if (!meta) return { parentRec: null, parentEl: null, meta: null };

        var curRec = msgEl.__tp9HistoryRec || (meta.id && bttvChatMsgById.get(meta.id)) || null;
        var parentRec = meta.parentMsgId ? bttvChatMsgById.get(meta.parentMsgId) : null;
        var parentEl = (parentRec && parentRec.msgEl && parentRec.msgEl.isConnected) ? parentRec.msgEl : null;

        if (!parentEl && meta.parentMsgId) {
            var container = msgEl.closest('.chat-scrollable-area__message-container, [data-test-selector="chat-scrollable-area__message-container"]') || bttvObservedChatNode;
            if (container && container.querySelectorAll) {
                var allMsgs = container.querySelectorAll('.chat-line__message, [data-a-target="chat-line-message"]');
                for (var i = 0; i < allMsgs.length; i++) {
                    var m = allMsgs[i];
                    if (
                        m.getAttribute('data-tp9-msg-id') === meta.parentMsgId ||
                        m.getAttribute('data-id') === meta.parentMsgId
                    ) {
                        parentEl = m;
                        if (!m.__tp9HistoryRec) finalizeChatMessageHistoryRecord(m);
                        parentRec = m.__tp9HistoryRec || parentRec;
                        break;
                    }
                }
            }
        }

        if (!parentRec && meta.parentUserLogin) {
            parentRec = findParentRecordInHistory(
                meta.parentUserLogin,
                meta.parentMsgBody,
                curRec ? curRec.seq : 0
            );
            if (parentRec && parentRec.msgEl && parentRec.msgEl.isConnected) {
                parentEl = parentRec.msgEl;
            }
        }

        if (!parentEl && meta.parentUserLogin) {
            var domMatch = findPrecedingDomMessageMatching(msgEl, meta.parentUserLogin, meta.parentMsgBody);
            if (domMatch) {
                parentEl = domMatch;
                if (!domMatch.__tp9HistoryRec) finalizeChatMessageHistoryRecord(domMatch);
                if (!parentRec) parentRec = domMatch.__tp9HistoryRec || null;
            }
        }

        if (!parentRec && (meta.parentUserLogin || meta.parentDisplayName || meta.parentMsgBody)) {
            parentRec = {
                id: meta.parentMsgId || 'synthetic-parent',
                authorLogin: meta.parentUserLogin || '',
                authorDisplay: meta.parentDisplayName || meta.parentUserLogin || '?',
                authorColor: '#ff9f0a',
                bodyText: meta.parentMsgBody || '',
                parts: null,
                tsText: '',
                seq: 0,
                msgEl: parentEl
            };
        }

        return { parentRec: parentRec, parentEl: parentEl, meta: meta, curRec: curRec };
    }

    function showReplyThreadHoverForHeader(msgEl, replyHdrEl) {
        if (!msgEl || !replyHdrEl) return;
        if (bttvCurrentHoverTarget === replyHdrEl && bttvReplyThreadCard && bttvReplyThreadCard.style.display === 'block') {
            return;
        }
        clearReplyThreadPeers();
        bttvCurrentHoverTarget = replyHdrEl;

        if (!msgEl.__tp9HistoryRec) {
            finalizeChatMessageHistoryRecord(msgEl);
        }
        var resolved = resolveParentRecordAndElementForReply(msgEl);
        var parentRec = resolved.parentRec;
        var parentEl = resolved.parentEl;
        var meta = resolved.meta;
        var curRec = resolved.curRec || msgEl.__tp9HistoryRec;

        var threadItems = [];
        var tId = (meta && (meta.threadId || meta.parentMsgId)) || '';
        if (tId && bttvChatThreadIndex.has(tId)) {
            var rawThread = bttvChatThreadIndex.get(tId);
            var isolatedBranch = filterReplyBranchRecords(rawThread, curRec, parentRec, tId);
            for (var i = 0; i < isolatedBranch.length; i++) {
                threadItems.push(isolatedBranch[i]);
            }
        }
        if (parentRec && threadItems.indexOf(parentRec) === -1) {
            threadItems.unshift(parentRec);
        }
        if (curRec && threadItems.indexOf(curRec) === -1) {
            threadItems.push(curRec);
        }
        threadItems = dedupePreviewRecords(threadItems, curRec, parentRec);

        for (var h = 0; h < threadItems.length; h++) {
            var tr = threadItems[h];
            if (tr && tr.msgEl && tr.msgEl.isConnected) {
                addReplyThreadPeerHighlight(tr.msgEl, tr === parentRec || tr.msgEl === parentEl);
            }
        }
        if (parentEl) {
            addReplyThreadPeerHighlight(parentEl, true);
        }
        addReplyThreadPeerHighlight(msgEl, false);

        if (threadItems.length > 6) {
            var curIdx = curRec ? threadItems.indexOf(curRec) : (threadItems.length - 1);
            var sliced = [];
            if (parentRec) sliced.push(parentRec);
            var start = Math.max(0, curIdx - 3);
            var end = Math.min(threadItems.length, start + 5);
            for (var s = start; s < end; s++) {
                if (sliced.indexOf(threadItems[s]) === -1) {
                    sliced.push(threadItems[s]);
                }
            }
            threadItems = sliced;
        }

        if (!threadItems.length) {
            clearReplyThreadHover();
            return;
        }

        var pLabel = (meta && (meta.parentDisplayName || meta.parentUserLogin)) || (parentRec && parentRec.authorDisplay) || '';
        var title = tt('\u21a9 Fil de r\u00e9ponse', '\u21a9 Reply thread') + (pLabel ? ' \u00b7 @' + pLabel : '');
        var canJump = Boolean(parentEl && parentEl.isConnected);
        var hint = canJump ? tt('Clic : remonter', 'Click: jump up') : tt('Hors \u00e9cran', 'Scrolled off');
        var foot = (!canJump && parentRec)
            ? tt('Le message parent a quitt\u00e9 le tchat actif (conserv\u00e9 ci-dessus).', 'Parent message scrolled out of live DOM (preserved above).')
            : '';

        renderReplyThreadPreviewCard(title, hint, threadItems, curRec, parentRec, foot, replyHdrEl);
    }

    function findLatestUserMessageBefore(userLower, refMsgEl) {
        if (!userLower) return null;
        if (refMsgEl) {
            var prec = findPrecedingDomMessageMatching(refMsgEl, userLower, '');
            if (prec && prec.isConnected) return prec;
        }
        var uList = bttvChatMsgsByAuthor.get(userLower);
        if (uList && uList.length) {
            var refSeq = (refMsgEl && refMsgEl.__tp9HistoryRec && refMsgEl.__tp9HistoryRec.seq) || 0;
            for (var i = uList.length - 1; i >= 0; i--) {
                var r = uList[i];
                if (r.msgEl && r.msgEl !== refMsgEl && r.msgEl.isConnected) {
                    if (!refSeq || !r.seq || r.seq < refSeq) {
                        return r.msgEl;
                    }
                }
            }
            for (var j = uList.length - 1; j >= 0; j--) {
                if (uList[j].msgEl && uList[j].msgEl !== refMsgEl && uList[j].msgEl.isConnected) {
                    return uList[j].msgEl;
                }
            }
        }
        var container = (refMsgEl && refMsgEl.closest && refMsgEl.closest('.chat-scrollable-area__message-container, [data-test-selector="chat-scrollable-area__message-container"]')) || bttvObservedChatNode;
        if (container && container.querySelectorAll) {
            var msgs = container.querySelectorAll('.chat-line__message, [data-a-target="chat-line-message"]');
            for (var k = msgs.length - 1; k >= 0; k--) {
                var m = msgs[k];
                if (m === refMsgEl) continue;
                var mm = ensureChatMessageMeta(m);
                if (mm && (mm.authorLogin === userLower || mm.authorLower === userLower)) {
                    return m;
                }
            }
        }
        return null;
    }

    function showUserMentionHoverPreview(msgEl, mentionEl, mentionedUserLower) {
        if (!mentionEl || !mentionedUserLower) return;
        if (bttvCurrentHoverTarget === mentionEl && bttvReplyThreadCard && bttvReplyThreadCard.style.display === 'block') {
            return;
        }
        clearReplyThreadPeers();
        bttvCurrentHoverTarget = mentionEl;

        var targetJumpEl = findLatestUserMessageBefore(mentionedUserLower, msgEl);
        var container = (msgEl && msgEl.closest && msgEl.closest('.chat-scrollable-area__message-container, [data-test-selector="chat-scrollable-area__message-container"]')) || bttvObservedChatNode;
        if (container && container.querySelectorAll) {
            var domMsgs = container.querySelectorAll('.chat-line__message, [data-a-target="chat-line-message"]');
            for (var d = 0; d < domMsgs.length; d++) {
                var dm = domMsgs[d];
                var dMeta = ensureChatMessageMeta(dm);
                if (dMeta && (dMeta.authorLogin === mentionedUserLower || dMeta.authorLower === mentionedUserLower)) {
                    if (!dm.__tp9HistoryRec) finalizeChatMessageHistoryRecord(dm);
                    addReplyThreadPeerHighlight(dm, dm === targetJumpEl);
                }
            }
        }

        var uList = bttvChatMsgsByAuthor.get(mentionedUserLower) || [];
        if (!uList.length) {
            clearReplyThreadHover();
            return;
        }

        var dedupedUList = dedupePreviewRecords(uList, null, (targetJumpEl && targetJumpEl.__tp9HistoryRec) || null);
        var previewItems = dedupedUList.slice(Math.max(0, dedupedUList.length - 5));
        var targetRec = (targetJumpEl && targetJumpEl.__tp9HistoryRec) || previewItems[previewItems.length - 1] || null;
        var dispName = (targetRec && targetRec.authorDisplay) || (mentionEl.textContent || '').replace(/^@+/, '').trim() || mentionedUserLower;
        var canJump = Boolean(targetJumpEl && targetJumpEl.isConnected);
        var title = tt('Messages de @', 'Messages from @') + dispName;
        var hint = canJump ? tt('Clic : remonter', 'Click: jump up') : tt('Historique', 'History');
        var foot = !canJump
            ? tt('Messages plus anciens conserv\u00e9s en m\u00e9moire.', 'Older messages preserved in memory.')
            : '';

        renderReplyThreadPreviewCard(title, hint, previewItems, null, targetRec, foot, mentionEl);
    }

    function jumpToChatMessageElement(targetMsgEl, originMsgEl) {
        if (!targetMsgEl || targetMsgEl.isConnected === false) return false;
        var container = (targetMsgEl.closest && targetMsgEl.closest(
            '.chat-scrollable-area__message-container, [data-test-selector="chat-scrollable-area__message-container"]'
        )) || bttvObservedChatNode;
        var scroller = resolveChatScroller(container);

        if (scroller) {
            if (bttvChatHoverPaused) {
                markChatManualScrollWhileHovered(scroller);
            }
            bttvManualMovedAway = true;
            bttvChatNotifiedTwitchPause = true;

            var curSt = getRawChatScrollTop(scroller);
            var desiredSt = curSt;
            var scRect = typeof scroller.getBoundingClientRect === 'function' ? scroller.getBoundingClientRect() : null;
            var tgRect = typeof targetMsgEl.getBoundingClientRect === 'function' ? targetMsgEl.getBoundingClientRect() : null;
            if (scRect && tgRect && scRect.height > 0 && tgRect.height > 0) {
                var deltaY = (tgRect.top - scRect.top) - Math.max(24, (scRect.height - tgRect.height) * 0.40);
                var maxSt = Math.max(0, (scroller.scrollHeight || 0) - (scroller.clientHeight || 0));
                desiredSt = Math.max(0, Math.min(maxSt, curSt + deltaY));
            } else if (typeof targetMsgEl.offsetTop === 'number') {
                var maxStFallback = Math.max(0, (scroller.scrollHeight || 0) - (scroller.clientHeight || 0));
                desiredSt = Math.max(0, Math.min(maxStFallback, targetMsgEl.offsetTop - Math.max(24, ((scroller.clientHeight || 300) * 0.40))));
            }
            setRawChatScrollTop(scroller, desiredSt);
            try {
                scroller.dispatchEvent(new Event('scroll', { bubbles: true }));
            } catch (e) {}
        } else if (typeof targetMsgEl.scrollIntoView === 'function') {
            try {
                targetMsgEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
            } catch (e2) {}
        }

        if (bttvJumpFlashTimer) {
            clearTimeout(bttvJumpFlashTimer);
            bttvJumpFlashTimer = null;
        }
        if (bttvLastJumpFlashEl && bttvLastJumpFlashEl.classList) {
            bttvLastJumpFlashEl.classList.remove('tp9-msg-jump-flash');
        }
        bttvLastJumpFlashEl = targetMsgEl;
        void targetMsgEl.offsetWidth;
        targetMsgEl.classList.add('tp9-msg-jump-flash');
        bttvJumpFlashTimer = setTimeout(function () {
            bttvJumpFlashTimer = null;
            if (bttvLastJumpFlashEl && bttvLastJumpFlashEl.classList) {
                bttvLastJumpFlashEl.classList.remove('tp9-msg-jump-flash');
            }
            bttvLastJumpFlashEl = null;
        }, 2500);

        if (originMsgEl) {
            showChatJumpBackPill(scroller, container, originMsgEl);
        }
        return true;
    }

    function resetBttvChatThreadHistory() {
        clearReplyThreadHover(true);
        if (bttvJumpFlashTimer) {
            clearTimeout(bttvJumpFlashTimer);
            bttvJumpFlashTimer = null;
        }
        if (bttvLastJumpFlashEl && bttvLastJumpFlashEl.classList) {
            bttvLastJumpFlashEl.classList.remove('tp9-msg-jump-flash');
            bttvLastJumpFlashEl = null;
        }
        bttvChatMsgById.forEach(function (r) { if (r) r.msgEl = null; });
        bttvChatMsgById.clear();
        bttvChatMsgsByAuthor.clear();
        bttvChatThreadIndex.clear();
        bttvPendingIrcQueue.length = 0;
    }

    // Aperçu géant d'émote au survol + Suivi de discussion + Aperçu live vidéo de la barre latérale
    function setupBttvHoverAndChatListeners() {
        // Sauvegarde de la position du curseur dans l'éditeur Slate du tchat
        function saveChatRangeIfInside() {
            var input = document.querySelector('[data-a-target="chat-input"]');
            if (!input) return;
            var sel = window.getSelection();
            if (sel && sel.rangeCount > 0) {
                var r = sel.getRangeAt(0);
                if (input.contains(r.commonAncestorContainer)) {
                    bttvSavedChatRange = r.cloneRange();
                }
            }
        }
        document.addEventListener('keyup', function (e) {
            saveChatRangeIfInside();
            var input = e.target && e.target.closest && e.target.closest('[data-a-target="chat-input"]');
            if (input && e.key !== 'ArrowUp' && e.key !== 'ArrowDown' && e.key !== 'Enter' && e.key !== 'Tab' && e.key !== 'Escape') {
                updateColonAutocompleteFromInput(input);
            }
        }, true);
        document.addEventListener('mouseup', saveChatRangeIfInside, true);

        // 1. Survol d'émote dans le tchat + Survol barre latérale gauche
        document.addEventListener('mouseover', function (e) {
            if (scriptIsOff()) return;
            var t = e.target;
            if (!t || !t.closest) return;

            if (pageConfig.emoteHover !== false) {
                var emoteImg = t.closest('.tp9-emote, .chat-image__container img, .chat-line__message--emote');
                if (emoteImg) {
                    if (!bttvHoverCard) {
                        bttvHoverCard = document.createElement('div');
                        bttvHoverCard.id = 'tp9-emote-hover-card';
                        bttvHoverCard.innerHTML = '<img src="" alt=""><div class="tp9-eh-name"></div><div class="tp9-eh-src"></div>';
                        document.body.appendChild(bttvHoverCard);
                    }
                    var code = emoteImg.getAttribute('data-tp9-emote-code') || emoteImg.getAttribute('alt') || 'Emote';
                    var src = emoteImg.getAttribute('data-tp9-emote-src') || 'Twitch';
                    var bigUrl =
                        emoteImg.getAttribute('data-tp9-emote-big') ||
                        resolveNativeEmoteBigUrl(
                            emoteImg.getAttribute('src') || emoteImg.src || '',
                            emoteImg.getAttribute('srcset') || ''
                        ) ||
                        emoteImg.src;
                    if (src === 'Twitch' && bigUrl) {
                        bigUrl = bigUrl.replace('/1.0', '/3.0').replace('/2.0', '/3.0');
                    }
                    bttvHoverCard.querySelector('img').src = bigUrl;
                    bttvHoverCard.querySelector('.tp9-eh-name').textContent = code;
                    bttvHoverCard.querySelector('.tp9-eh-src').textContent = src;
                    bttvHoverCard.style.display = 'flex';
                    var r = emoteImg.getBoundingClientRect();
                    var cw = bttvHoverCard.offsetWidth || 130;
                    var ch = bttvHoverCard.offsetHeight || 140;
                    bttvHoverCard.style.left = Math.max(8, Math.min(r.left + r.width / 2 - cw / 2, window.innerWidth - cw - 8)) + 'px';
                    bttvHoverCard.style.top = Math.max(8, r.top - ch - 8) + 'px';
                    if (bttvSidebarHoverLogin) {
                        hideSidebarLivePreview();
                    }
                    if (bttvCurrentHoverTarget) {
                        clearReplyThreadHover();
                    }
                    return;
                }
            }
            if (bttvHoverCard && bttvHoverCard.style.display !== 'none') {
                bttvHoverCard.style.display = 'none';
            }

            // 1b. Suivi de discussion (aperçu au survol des bannières « Répond à @… » et des @mentions dans le tchat)
            if (pageConfig.replyThreadNav !== false) {
                var inChatMsg = t.closest('.chat-line__message, [data-a-target="chat-line-message"]');
                if (inChatMsg) {
                    var replyHdr = t.closest('.tp9-reply-header-nav');
                    if (!replyHdr) {
                        var candHdr = findReplyHeaderElement(inChatMsg);
                        if (candHdr && candHdr.contains(t)) {
                            candHdr.classList.add('tp9-reply-header-nav');
                            replyHdr = candHdr;
                        }
                    }
                    if (replyHdr) {
                        syncReplyHeaderNativeTitles(replyHdr, true);
                        if (bttvSidebarHoverLogin) hideSidebarLivePreview();
                        showReplyThreadHoverForHeader(inChatMsg, replyHdr);
                        return;
                    }
                    var mentionTok = t.closest(CHAT_MENTION_TOKEN_SEL);
                    if (mentionTok && inChatMsg.contains(mentionTok)) {
                        var mentionedUser = (mentionTok.textContent || '')
                            .replace(/^@+/, '')
                            .replace(/[,.:;!?)]+$/, '')
                            .trim()
                            .toLowerCase();
                        if (mentionedUser && mentionedUser.length >= 2) {
                            if (bttvSidebarHoverLogin) hideSidebarLivePreview();
                            showUserMentionHoverPreview(inChatMsg, mentionTok, mentionedUser);
                            return;
                        }
                    }
                }
            }
            if (bttvCurrentHoverTarget) {
                clearReplyThreadHover();
            }

            // 2. Aperçu live vidéo animé sans pub (via flux HLS autoplay façon VAFT) au survol de la barre latérale gauche
            if (pageConfig.sidebarPreview !== false) {
                var sideLink = t.closest('.side-nav-card__link, [data-test-selector="followed-channel"], [data-a-target="side-nav-card"]');
                if (sideLink) {
                    var sideCardRoot = (sideLink.closest && sideLink.closest('.side-nav-card, [data-test-selector="followed-channel"], [data-a-target="side-nav-card"]')) || sideLink;
                    var isBlockedSideCat = Boolean(
                        (sideCardRoot.classList && sideCardRoot.classList.contains('tp9-blocked-category-hidden')) ||
                        (typeof isSidebarCardBlockedByCategory === 'function' && isSidebarCardBlockedByCategory(sideCardRoot))
                    );
                    var isOffline = isSidebarCardOffline(sideLink);
                    var href = sideLink.getAttribute('href') || (sideLink.querySelector('a') && sideLink.querySelector('a').getAttribute('href')) || '';
                    var m = href.match(/^\/([a-zA-Z0-9_]{2,30})$/);
                    if (m && !isOffline && !isBlockedSideCat) {
                        var login = m[1].toLowerCase();
                        if (!bttvSidebarCard) {
                            bttvSidebarCard = document.createElement('div');
                            bttvSidebarCard.id = 'tp9-sidebar-preview-card';
                            bttvSidebarCard.innerHTML =
                                '<div class="tp9-sp-media">' +
                                    '<span class="tp9-sp-live-pill">LIVE</span>' +
                                    '<img src="" alt="">' +
                                    '<video class="tp9-sidebar-preview-video" muted autoplay playsinline></video>' +
                                '</div>' +
                                '<div class="tp9-sp-info"></div>';
                            document.body.appendChild(bttvSidebarCard);
                        }
                        var sr = sideLink.getBoundingClientRect();
                        bttvSidebarCard.style.left = Math.min(sr.right + 10, window.innerWidth - 270) + 'px';
                        bttvSidebarCard.style.top = Math.max(8, Math.min(sr.top - 20, window.innerHeight - 190)) + 'px';
                        bttvSidebarCard.style.display = 'block';

                        if (bttvSidebarHoverLogin !== login) {
                            stopSidebarAdFreeStream();
                            var seq = ++bttvSidebarHoverSeq;
                            bttvSidebarHoverLogin = login;
                            var cacheBust = Math.floor(Date.now() / 15000);
                            var imgEl = bttvSidebarCard.querySelector('img');
                            var vidEl = bttvSidebarCard.querySelector('video');
                            imgEl.src = 'https://static-cdn.jtvnw.net/previews-ttv/live_user_' + login + '-320x180.jpg?t=' + cacheBust;
                            if (vidEl) {
                                vidEl.style.opacity = '0';
                            }
                            var sideCatInfo = typeof extractSidebarCardCategory === 'function'
                                ? extractSidebarCardCategory(sideCardRoot)
                                : null;
                            var gameNamePreview = (sideCatInfo && sideCatInfo.name) || '';
                            if (!gameNamePreview) {
                                var gameEl = sideLink.querySelector('[data-a-target="side-nav-game-title"], [data-a-target="side-nav-card-metadata"] p, .side-nav-card__metadata p');
                                gameNamePreview = gameEl ? (gameEl.getAttribute('title') || gameEl.textContent || '').trim() : '';
                            }
                            var gameTxt = gameNamePreview ? (' · ' + gameNamePreview) : '';
                            bttvSidebarCard.querySelector('.tp9-sp-info').textContent = '🔴 ' + m[1] + gameTxt;

                            if (bttvSidebarIframeTimer) clearTimeout(bttvSidebarIframeTimer);
                            bttvSidebarIframeTimer = setTimeout(function () {
                                if (bttvSidebarHoverSeq !== seq || bttvSidebarHoverLogin !== login || !bttvSidebarCard || bttvSidebarCard.style.display === 'none') return;
                                var vid = bttvSidebarCard.querySelector('video');
                                if (vid) {
                                    startSidebarAdFreeStream(login, vid, seq);
                                }
                            }, 200);
                        }
                        return;
                    }
                }
            }
            hideSidebarLivePreview();
        }, true);

        var clearFloatingHoverCards = function () {
            hideSidebarLivePreview();
            clearReplyThreadHover();
            if (bttvHoverCard && bttvHoverCard.style.display !== 'none') {
                bttvHoverCard.style.display = 'none';
            }
        };
        window.addEventListener('blur', clearFloatingHoverCards);
        document.addEventListener('mouseleave', clearFloatingHoverCards);

        // 2b. Clic sur une réponse (« Répond à @… ») ou une @mention pour remonter directement au message parent dans le tchat
        document.addEventListener('click', function (e) {
            if (scriptIsOff() || pageConfig.replyThreadNav === false) return;
            if (e.button !== 0 || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
            var t = e.target;
            if (!t || !t.closest) return;
            var msgEl = t.closest('.chat-line__message, [data-a-target="chat-line-message"]');
            if (!msgEl) return;

            var replyHdr = t.closest('.tp9-reply-header-nav');
            if (!replyHdr) {
                var candHdr = findReplyHeaderElement(msgEl);
                if (candHdr && candHdr.contains(t)) {
                    candHdr.classList.add('tp9-reply-header-nav');
                    replyHdr = candHdr;
                }
            }
            if (replyHdr) {
                var resolved = resolveParentRecordAndElementForReply(msgEl);
                e.preventDefault();
                e.stopPropagation();
                e.stopImmediatePropagation();
                if (resolved.parentEl && resolved.parentEl.isConnected) {
                    clearReplyThreadHover();
                    jumpToChatMessageElement(resolved.parentEl, msgEl);
                } else {
                    showReplyThreadHoverForHeader(msgEl, replyHdr);
                }
                return;
            }

            var mentionTok = t.closest(CHAT_MENTION_TOKEN_SEL);
            if (mentionTok && msgEl.contains(mentionTok)) {
                var mentionedUser = (mentionTok.textContent || '')
                    .replace(/^@+/, '')
                    .replace(/[,.:;!?)]+$/, '')
                    .trim()
                    .toLowerCase();
                if (mentionedUser && mentionedUser.length >= 2) {
                    var targetMsgEl = findLatestUserMessageBefore(mentionedUser, msgEl);
                    if (targetMsgEl && targetMsgEl.isConnected) {
                        e.preventDefault();
                        e.stopPropagation();
                        e.stopImmediatePropagation();
                        clearReplyThreadHover();
                        jumpToChatMessageElement(targetMsgEl, msgEl);
                    }
                }
            }
        }, true);

        // 3. Double-clic sur un message pour @répondre
        document.addEventListener('dblclick', function (e) {
            if (scriptIsOff() || !pageConfig.dblClickReply) return;
            var t = e.target;
            if (t && t.closest && t.closest('a, button')) return;
            var msgEl = t && t.closest && t.closest('.chat-line__message, [data-a-target="chat-line-message"]');
            if (!msgEl) return;
            var authorEl = msgEl.querySelector('.chat-author__display-name, [data-a-target="chat-message-username"]');
            var loginAttr = (msgEl.getAttribute('data-a-user') || (authorEl && authorEl.getAttribute('data-a-user')) || '').trim();
            var rawDisplay = authorEl ? (authorEl.textContent || '').trim() : '';
            var parenMatch = rawDisplay.match(/\(([a-zA-Z0-9_]+)\)\s*$/);
            var username = loginAttr || (parenMatch ? parenMatch[1] : rawDisplay);
            if (username) {
                insertTextIntoTwitchChat('@' + username, false);
            }
        }, true);

        // 4. Auto-complétion :code, Tab et Historique Flèche Haut/Bas dans le champ de tchat
        document.addEventListener('keydown', function (e) {
            if (scriptIsOff()) return;
            var input = e.target && e.target.closest && e.target.closest('[data-a-target="chat-input"]');
            if (!input) return;

            var currentText = (input.value !== undefined ? input.value : input.textContent) || '';

            // Navigation dans le menu flottant :émote s'il est ouvert
            if (bttvAcEl && bttvAcEl.style.display === 'flex' && bttvAcMatches.length > 0) {
                if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    e.stopPropagation();
                    e.stopImmediatePropagation();
                    bttvAcIdx = (bttvAcIdx + 1) % bttvAcMatches.length;
                    renderColonAutocompletePopup(input);
                    return;
                }
                if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    e.stopPropagation();
                    e.stopImmediatePropagation();
                    bttvAcIdx = (bttvAcIdx - 1 + bttvAcMatches.length) % bttvAcMatches.length;
                    renderColonAutocompletePopup(input);
                    return;
                }
                if (e.key === 'Enter' || e.key === 'Tab') {
                    e.preventDefault();
                    e.stopPropagation();
                    e.stopImmediatePropagation();
                    applyColonAutocompleteChoice(bttvAcMatches[bttvAcIdx] || bttvAcMatches[0], input);
                    return;
                }
                if (e.key === 'Escape') {
                    e.preventDefault();
                    e.stopPropagation();
                    e.stopImmediatePropagation();
                    hideColonAutocompletePopup();
                    return;
                }
            }

            if (e.key === 'Enter' && !e.shiftKey) {
                var trimmed = currentText.trim();
                if (trimmed && pageConfig.upArrowHistory !== false) {
                    if (bttvSentHistory[0] !== trimmed) {
                        bttvSentHistory.unshift(trimmed);
                        if (bttvSentHistory.length > 40) bttvSentHistory.pop();
                    }
                    bttvSentHistoryIdx = -1;
                }
                bttvTabMatches = [];
                hideColonAutocompletePopup();
                return;
            }

            if (e.key === 'Tab' && pageConfig.tabComplete !== false) {
                var words = currentText.trimEnd().split(/\s+/);
                var lastWord = words[words.length - 1] || '';
                if (lastWord.charAt(0) === '@' || lastWord.charAt(0) === '/') {
                    bttvTabMatches = [];
                    return;
                }
                var hadColon = lastWord.charAt(0) === ':';
                var cleanPrefix = lastWord.replace(/^:/, '').toLowerCase();
                if (cleanPrefix.length >= 2) {
                    if (!bttvTabMatches.length || bttvTabPrefix !== cleanPrefix) {
                        var freshMatches = [];
                        var seenTab = new Set();
                        var addTab = function (val) {
                            if (val && !seenTab.has(val)) {
                                seenTab.add(val);
                                freshMatches.push(val);
                            }
                        };
                        if (pageConfig.bttvEmotes !== false || pageConfig.stvEmotes !== false) {
                            bttvEmoteMap.forEach(function (em) {
                                if (em.code.toLowerCase().indexOf(cleanPrefix) === 0) {
                                    addTab(em.code);
                                }
                            });
                        }
                        twitchUnlockedEmoteMap.forEach(function (em) {
                            if (em.code.toLowerCase().indexOf(cleanPrefix) === 0) {
                                addTab(em.code);
                            }
                        });
                        if (hadColon && typeof ensureEmojiCatalog === 'function') {
                            var tabEmojiCat = ensureEmojiCatalog();
                            for (var ei = 0; ei < tabEmojiCat.flat.length; ei++) {
                                var eObj = tabEmojiCat.flat[ei];
                                if (eObj.code.slice(1, -1).indexOf(cleanPrefix) === 0) {
                                    addTab(eObj.insertText);
                                }
                            }
                        }
                        if (!freshMatches.length) {
                            bttvTabMatches = [];
                            return;
                        }
                        bttvTabPrefix = cleanPrefix;
                        bttvTabIdx = 0;
                        bttvTabMatches = freshMatches;
                    } else {
                        var delta = e.shiftKey ? -1 : 1;
                        bttvTabIdx = (bttvTabIdx + delta + bttvTabMatches.length) % bttvTabMatches.length;
                    }
                    if (bttvTabMatches.length) {
                        e.preventDefault();
                        e.stopPropagation();
                        var chosen = bttvTabMatches[bttvTabIdx];
                        words[words.length - 1] = chosen;
                        bttvTabPrefix = String(chosen).replace(/^:/, '').toLowerCase();
                        insertTextIntoTwitchChat(words.join(' '), true);
                        return;
                    }
                }
                return;
            } else if (e.key !== 'Shift' && e.key !== 'Control' && e.key !== 'Alt' && e.key !== 'Meta') {
                bttvTabMatches = [];
            }

            if (
                (e.key === 'ArrowUp' || e.key === 'ArrowDown') &&
                pageConfig.upArrowHistory !== false &&
                bttvSentHistory.length > 0 &&
                !isChatAutocompleteOpen()
            ) {
                if (e.key === 'ArrowUp' && (!currentText.trim() || bttvSentHistoryIdx >= 0)) {
                    e.preventDefault();
                    bttvSentHistoryIdx = Math.min(bttvSentHistory.length - 1, bttvSentHistoryIdx + 1);
                    insertTextIntoTwitchChat(bttvSentHistory[bttvSentHistoryIdx], true);
                } else if (e.key === 'ArrowDown' && bttvSentHistoryIdx >= 0) {
                    e.preventDefault();
                    bttvSentHistoryIdx--;
                    if (bttvSentHistoryIdx >= 0) {
                        insertTextIntoTwitchChat(bttvSentHistory[bttvSentHistoryIdx], true);
                    } else {
                        insertTextIntoTwitchChat('', true);
                    }
                }
            }
        }, true);
    }

    // Suivi des IDs de coffres, soldes exacts par chaîne et Drops déjà réclamés (DOM + GraphQL + PubSub/Hermes)
    var bttvClaimedPointIds = {};
    var bttvClaimedDropIds = {};
    var bttvLastChestCreditAt = 0;
    var bttvLastChestPointsAdded = 0;
    var bttvLastPassiveCreditAt = 0;
    var bttvLastPassivePointsAdded = 0;
    var bttvBonusClickHooked = false;
    var bttvBonusSummaryObserver = null;
    var bttvBonusSummaryNode = null;
    var bttvChannelPointBalances = {};
    var bttvCreditedSinceLastGqlPoll = {};
    var bttvLastGqlPointsPollAt = 0;
    var bttvGqlPointsPollCount = 0;
    var bttvGqlPointsPollInFlight = false;
    var bttvServerAvailableClaimId = null;

    function addPointsToStatsTotals(pts, isChest) {
        if (!pageStats || !pageStats.totals || !(pts > 0)) return;
        pageStats.totals.channelPointsClaimed = (pageStats.totals.channelPointsClaimed || 0) + pts;
        if (isChest) {
            pageStats.totals.channelPointsChests = (pageStats.totals.channelPointsChests || 0) + 1;
        }
        var ch = (getTestChannel() || '').toLowerCase();
        if (ch) {
            bttvCreditedSinceLastGqlPoll[ch] = (bttvCreditedSinceLastGqlPoll[ch] || 0) + pts;
        }
        saveStatsNow();
        updateQuickStatsPane();
    }

    function creditChannelPointsGain(pointsAmount, isChest, sourceLabel, claimId, fromBalanceDelta) {
        var pts = (typeof pointsAmount === 'number' && pointsAmount > 0) ? Math.round(pointsAmount) : (isChest ? 50 : 10);
        if (pts <= 0 || pts > 10000) return;
        var now = Date.now();

        if (fromBalanceDelta) {
            // Le delta serveur (communityPoints.balance) a déjà soustrait bttvCreditedSinceLastGqlPoll : on crédite directement la différence réelle
            if (!pageStats || !pageStats.totals) return;
            pageStats.totals.channelPointsClaimed = (pageStats.totals.channelPointsClaimed || 0) + pts;
            if (isChest && (now - bttvLastChestCreditAt >= 12000)) {
                bttvLastChestCreditAt = now;
                bttvLastChestPointsAdded = pts;
                pageStats.totals.channelPointsChests = (pageStats.totals.channelPointsChests || 0) + 1;
                logEvent('success', '🎁 Coffre de points de chaîne récupéré (+' + pts + ' pts · GQL)');
            } else {
                bttvLastPassiveCreditAt = now;
                bttvLastPassivePointsAdded = pts;
            }
            saveStatsNow();
            updateQuickStatsPane();
            return;
        }

        if (isChest) {
            if (claimId && bttvClaimedPointIds[claimId] === 'credited') {
                return;
            }
            if (now - bttvLastChestCreditAt < 12000) {
                if (claimId) bttvClaimedPointIds[claimId] = 'credited';
                if (pts > bttvLastChestPointsAdded) {
                    var diff = pts - bttvLastChestPointsAdded;
                    bttvLastChestPointsAdded = pts;
                    addPointsToStatsTotals(diff, false);
                }
                return;
            }
            bttvLastChestCreditAt = now;
            bttvLastChestPointsAdded = pts;
            if (claimId) bttvClaimedPointIds[claimId] = 'credited';
            addPointsToStatsTotals(pts, true);
            logEvent('success', '🎁 Coffre de points de chaîne récupéré automatiquement (+' + pts + ' pts' + (sourceLabel ? ' · ' + sourceLabel : '') + ')');
        } else {
            if (now - bttvLastChestCreditAt < 10000) {
                if (pts > bttvLastChestPointsAdded) {
                    var chestDiff = pts - bttvLastChestPointsAdded;
                    bttvLastChestPointsAdded = pts;
                    addPointsToStatsTotals(chestDiff, false);
                }
                return;
            }
            if (now - bttvLastPassiveCreditAt < 8000) {
                if (pts > bttvLastPassivePointsAdded) {
                    var passDiff = pts - bttvLastPassivePointsAdded;
                    bttvLastPassivePointsAdded = pts;
                    addPointsToStatsTotals(passDiff, false);
                }
                return;
            }
            bttvLastPassiveCreditAt = now;
            bttvLastPassivePointsAdded = pts;
            addPointsToStatsTotals(pts, false);
        }
    }

    function creditClaimedChannelPoints(sourceLabel, pointsAmount, claimId) {
        creditChannelPointsGain(pointsAmount || 50, true, sourceLabel, claimId);
    }

    function getTwitchAuthHeaderFallback() {
        if (spHeaders && spHeaders['Authorization']) return spHeaders['Authorization'];
        try {
            var twUser = localStorage.getItem('twilight.user');
            if (twUser) {
                var parsed = JSON.parse(twUser);
                if (parsed && parsed.authToken) {
                    return 'OAuth ' + parsed.authToken;
                }
            }
        } catch (e) {}
        try {
            var m = document.cookie.match(/(?:^|;\s*)auth-token=([^;]+)/);
            if (m && m[1]) {
                return 'OAuth ' + decodeURIComponent(m[1]);
            }
        } catch (e) {}
        return null;
    }

    function getTwitchDeviceIdFallback() {
        if (spDeviceId) return spDeviceId;
        try {
            var lsId = localStorage.getItem('local_copy_unique_id');
            if (lsId) return lsId.replace(/^"|"$/g, '');
        } catch (e) {}
        try {
            var cm = document.cookie.match(/(?:^|;\s*)unique_id=([^;]+)/);
            if (cm && cm[1]) return decodeURIComponent(cm[1]);
        } catch (e2) {}
        return null;
    }

    function sendAuthenticatedTwitchGql(bodyObj) {
        var authHeader = getTwitchAuthHeaderFallback();
        var devId = getTwitchDeviceIdFallback();
        var headers = {
            'Content-Type': 'text/plain;charset=UTF-8',
            'Client-ID': (spHeaders && spHeaders['Client-ID']) || SP_CLIENT_ID
        };
        if (authHeader) headers['Authorization'] = authHeader;
        if (devId) headers['X-Device-Id'] = devId;
        SP_HEADER_NAMES.forEach(function (name) {
            if (spHeaders && spHeaders[name]) headers[name] = spHeaders[name];
        });
        return spNativeFetch('https://gql.twitch.tv/gql', {
            method: 'POST',
            headers: headers,
            body: JSON.stringify(bodyObj)
        }).then(function (r) { return r.json(); }).catch(function () { return null; });
    }

    function isRightSideChatActionBtn(btn) {
        if (!btn || btn.nodeType !== 1) return true;
        if (btn.id && btn.id.indexOf('tp9') === 0) return true;
        var dt = (btn.getAttribute('data-a-target') || '').toLowerCase();
        if (
            dt === 'chat-send-button' ||
            dt === 'chat-settings' ||
            dt === 'emote-picker-button' ||
            dt.indexOf('badge') !== -1 ||
            dt.indexOf('viewer-list') !== -1 ||
            dt.indexOf('collapse') !== -1
        ) {
            return true;
        }
        return false;
    }

    // Trouve la barre d'outils inférieure du tchat (celle sous "Envoyer un message" contenant le solde [◊ 0  🟡 19,1 k] à gauche et [⚙️ Envoyer] à droite)
    function findChatBottomBar() {
        var sendBtn = document.querySelector('[data-a-target="chat-send-button"], [data-a-target="chat-settings"]');
        var chatInput = document.querySelector('[data-a-target="chat-input"], .chat-input__textarea');
        if (sendBtn) {
            var cur = sendBtn;
            while (cur.parentElement && (!chatInput || !cur.parentElement.contains(chatInput))) {
                cur = cur.parentElement;
                var r = cur.getBoundingClientRect();
                if (r.width >= 180 && r.height > 0 && r.height <= 90) {
                    if (chatInput && cur.parentElement && cur.parentElement.contains(chatInput)) {
                        return cur;
                    }
                }
            }
            if (cur && cur !== sendBtn) return cur;
        }
        return document.querySelector('[data-test-selector="chat-input-buttons-container"], .chat-input__buttons-container, .chat-input');
    }

    // Localise le bouton de solde de Points de chaîne (ou bouton combiné Bits + Points [◊ 0  🟡 19,1 k]), qu'il ait une icône <img> custom ou <svg>
    function findChannelPointsBalanceButton() {
        var customIcon = document.querySelector('img[src*="channel-points-icons"], [data-test-selector="copo-balance-string"], .copo-balance-string');
        if (customIcon && customIcon.closest('button')) {
            return customIcon.closest('button');
        }
        var summary = document.querySelector('[data-test-selector="community-points-summary"], .community-points-summary');
        if (summary) {
            var firstBtn = summary.querySelector('button');
            if (firstBtn) return firstBtn;
        }
        var bar = findChatBottomBar();
        if (!bar) return null;
        var btns = bar.querySelectorAll('button');
        for (var i = 0; i < btns.length; i++) {
            var b = btns[i];
            if (isRightSideChatActionBtn(b)) continue;
            var aria = ((b.getAttribute('aria-label') || '') + ' ' + (b.getAttribute('title') || '')).toLowerCase();
            if (/points de cha|channel points|bits et points|bits and points|power-ups|récompenses|rewards|défis|challenges/i.test(aria) && !/bonus|réclamer|claim/i.test(aria)) {
                return b;
            }
            var txt = (b.textContent || '').replace(/[\u00a0\u202f]/g, ' ').trim();
            if (/\d/.test(txt) && !/^\+\s*\d+$/.test(txt) && (b.querySelector('img') || b.querySelector('svg'))) {
                return b;
            }
        }
        return null;
    }

    function findChannelPointsWidgetRoot() {
        var summary = document.querySelector('[data-test-selector="community-points-summary"], .community-points-summary');
        if (summary) return summary;
        var bar = findChatBottomBar();
        if (bar) return bar;
        var balBtn = findChannelPointsBalanceButton();
        return balBtn ? (balBtn.parentElement && balBtn.parentElement.parentElement) || balBtn.parentElement : null;
    }

    function isNonBonusMenuOrRewardButton(el) {
        if (!el || el.nodeType !== 1) return true;
        if (el.getAttribute('aria-haspopup') || el.getAttribute('aria-expanded') !== null) return true;
        var aria = (
            (el.getAttribute('aria-label') || '') + ' ' +
            (el.getAttribute('title') || '') + ' ' +
            (el.getAttribute('data-a-target') || '') + ' ' +
            (el.getAttribute('data-test-selector') || '')
        ).toLowerCase();
        if (
            /drops|bits|récompenses|rewards|points de cha|channel points|power-ups|défis|challenges|inventaire|inventory|pokémon|pokemon|échanger|extension|cadeau|gift|sub|abonner|celebration|célébration|hype/i.test(aria) &&
            !/réclamer un bonus|récupérer un bonus|réclamer le bonus|récupérer le bonus|bonus spécial|claim bonus|claim special bonus/i.test(aria)
        ) {
            return true;
        }
        return false;
    }

    function isBonusChestButton(btn) {
        if (!btn || btn.nodeType !== 1) return false;
        var el = btn.tagName === 'BUTTON' ? btn : (btn.closest && btn.closest('button'));
        if (!el || isRightSideChatActionBtn(el) || isNonBonusMenuOrRewardButton(el)) return false;
        if (
            el.querySelector('.claimable-bonus__icon, [class*="claimable-bonus" i], svg path[d="M13 12h-2v2h2v-2Z"]') ||
            (el.matches && el.matches('[class*="claimable-bonus" i]'))
        ) {
            return true;
        }
        var aria = (el.getAttribute('aria-label') || '') + ' ' + (el.getAttribute('title') || '');
        if (/réclamer un bonus|récupérer un bonus|réclamer le bonus|récupérer le bonus|bonus spécial|claim bonus|claim special bonus/i.test(aria)) {
            return true;
        }
        var summary = el.closest('[data-test-selector="community-points-summary"], .community-points-summary');
        if (summary) {
            if (/bonus/i.test(aria) || /CoreButtonSuccess|ScCoreButtonSuccess/i.test(el.className || '')) {
                return true;
            }
        }
        return false;
    }

    function findBonusChestButton() {
        var candidates = document.querySelectorAll(
            '.claimable-bonus__icon, ' +
            '[class*="claimable-bonus" i], ' +
            'svg path[d="M13 12h-2v2h2v-2Z"], ' +
            'button[aria-label*="Réclamer un bonus" i], ' +
            'button[aria-label*="Récupérer un bonus" i], ' +
            'button[aria-label*="Réclamer le bonus" i], ' +
            'button[aria-label*="Récupérer le bonus" i], ' +
            'button[aria-label*="Bonus spécial" i], ' +
            'button[aria-label*="Claim Bonus" i], ' +
            'button[aria-label*="Claim Special Bonus" i], ' +
            '[data-test-selector="community-points-summary"] button[aria-label*="bonus" i], ' +
            '.community-points-summary button[aria-label*="bonus" i], ' +
            '[data-test-selector="community-points-summary"] button[class*="CoreButtonSuccess"], ' +
            '.community-points-summary button[class*="CoreButtonSuccess"], ' +
            '[data-test-selector="community-points-summary"] button[class*="ScCoreButtonSuccess"], ' +
            '.community-points-summary button[class*="ScCoreButtonSuccess"]'
        );
        for (var i = 0; i < candidates.length; i++) {
            var c = candidates[i];
            var btn = c.tagName === 'BUTTON' ? c : (c.closest('button') || c.querySelector('button') || c);
            if (btn && !isRightSideChatActionBtn(btn) && !isNonBonusMenuOrRewardButton(btn)) {
                var r = btn.getBoundingClientRect();
                if (r.width > 0 && r.height > 0) {
                    return btn;
                }
            }
        }
        return null;
    }

    function getReactFiberFromDom(el) {
        if (!el || typeof el !== 'object') return null;
        try {
            var keys = Object.keys(el);
            for (var i = 0; i < keys.length; i++) {
                var k = keys[i];
                if (k.indexOf('__reactFiber$') === 0 || k.indexOf('__reactInternalInstance$') === 0) {
                    return el[k];
                }
            }
        } catch (e) {}
        return null;
    }

    function updateChannelPointsExactBalance(chKey, exactBalance, hasAvailableClaim) {
        if (!chKey || typeof exactBalance !== 'number' || !isFinite(exactBalance) || exactBalance < 0) return;
        var prevBal = bttvChannelPointBalances[chKey];
        var alreadyCredited = bttvCreditedSinceLastGqlPoll[chKey] || 0;
        if (typeof prevBal === 'number') {
            var delta = exactBalance - prevBal;
            if (delta > alreadyCredited && delta <= 5000) {
                var uncredited = delta - alreadyCredited;
                var looksLikeChest = (uncredited >= 50 && uncredited <= 100 && !hasAvailableClaim);
                creditChannelPointsGain(uncredited, looksLikeChest, 'Twitch', null, true);
            }
        }
        bttvChannelPointBalances[chKey] = exactBalance;
        bttvCreditedSinceLastGqlPoll[chKey] = 0;
    }

    // Inspecte directement les composants React de Twitch (CommunityPointsSummary / ClaimableBonus / RewardCenter)
    function syncChannelPointsFromReactFiber() {
        if (scriptIsOff()) return;
        var chKey = (getTestChannel() || '').toLowerCase();
        var rootEl = document.querySelector('[data-test-selector="community-points-summary"], .community-points-summary, [data-test-selector="copo-balance-string"]') || findChannelPointsBalanceButton();
        if (!rootEl) return;

        var balBtn = rootEl.tagName === 'BUTTON' ? rootEl : (rootEl.closest('button') || rootEl.querySelector('button'));
        var startFiber = getReactFiberFromDom(rootEl) || (balBtn && getReactFiberFromDom(balBtn));
        var foundExactFiberBalance = false;

        if (startFiber) {
            var visited = [];
            var checkFiberNode = function (f) {
                if (!f || visited.indexOf(f) !== -1) return;
                visited.push(f);
                try {
                    var sn = f.stateNode;
                    var mp = f.memoizedProps || (sn && sn.props);

                    // A. Instance ClaimableBonus (module 310059 : stateNode.getClaim() & stateNode.onClick())
                    if (sn && typeof sn.getClaim === 'function' && typeof sn.onClick === 'function') {
                        var activeClaim = sn.getClaim();
                        if (activeClaim && activeClaim.id && pageConfig.autoPoints !== false) {
                            if (!bttvClaimedPointIds[activeClaim.id]) {
                                var cPts = activeClaim.pointsEarnedTotal || activeClaim.pointsEarnedBaseline || 50;
                                try { sn.onClick(); } catch (e) {}
                                creditChannelPointsGain(cPts, true, 'React', activeClaim.id);
                            }
                        }
                    }

                    // B. Instance CommunityPointsSummary (module 924813 : stateNode.state.animationQueue & props.balance)
                    if (sn && sn.state && Array.isArray(sn.state.animationQueue)) {
                        var q = sn.state.animationQueue;
                        for (var qi = 0; qi < q.length; qi++) {
                            var anim = q[qi];
                            if (anim && !anim.__tp9Counted && anim.type === 'add-points' && anim.event && anim.event.point_gain) {
                                anim.__tp9Counted = true;
                                var pg = anim.event.point_gain;
                                var pgPts = pg.total_points || pg.baseline_points || 0;
                                if (pgPts > 0) {
                                    creditChannelPointsGain(pgPts, pg.reason_code === 'CLAIM', 'Twitch');
                                }
                            }
                        }
                    }

                    // C. Solde exact en entier (props.balance ou context value.balance)
                    if (chKey && mp) {
                        var exactBal = (typeof mp.balance === 'number') ? mp.balance : (mp.value && typeof mp.value.balance === 'number' ? mp.value.balance : null);
                        if (typeof exactBal === 'number' && exactBal >= 0) {
                            var fiberCh = (mp.channelLogin || (mp.value && mp.value.channelLogin) || chKey).toLowerCase();
                            if (fiberCh === chKey) {
                                foundExactFiberBalance = true;
                                updateChannelPointsExactBalance(chKey, exactBal, Boolean(sn && sn.state && sn.state.isClaimAvailable));
                            }
                        }
                    }
                } catch (e) {}
            };

            // Remonte les parents (CommunityPointsSummary / Context.Provider) et parcourt les enfants proches (ClaimableBonus)
            var cur = startFiber;
            for (var up = 0; up < 18 && cur; up++) {
                checkFiberNode(cur);
                cur = cur.return;
            }
            var rootSummaryFiber = visited[visited.length - 1] || startFiber;
            var stack = [startFiber, rootSummaryFiber];
            var steps = 0;
            while (stack.length > 0 && steps < 60) {
                steps++;
                var node = stack.pop();
                if (!node) continue;
                checkFiberNode(node);
                if (node.child && visited.indexOf(node.child) === -1) stack.push(node.child);
                if (node.sibling && visited.indexOf(node.sibling) === -1) stack.push(node.sibling);
            }
        }

        // Repli sur l'aria-label UNIQUEMENT si React Fiber n'a pas fourni le solde entier,
        // et uniquement si le texte ne contient ni Bits ni abréviation k/M (ex: "19,1 k").
        if (!foundExactFiberBalance && balBtn && chKey) {
            var aria = balBtn.getAttribute('aria-label') || '';
            if (!/\b(?:bits?|cheers?)\b/i.test(aria)) {
                var ariaMatch = aria.match(/(?:vous avez|you have)\s+([\d\s\u00a0\u202f]+)(?!\s*[.,]\s*\d|\s*[kKmM]\b)/i);
                if (ariaMatch && ariaMatch[1]) {
                    var digitsOnly = ariaMatch[1].replace(/[^\d]/g, '');
                    if (digitsOnly.length > 0) {
                        var parsedAriaBal = parseInt(digitsOnly, 10);
                        if (parsedAriaBal > 0) {
                            updateChannelPointsExactBalance(chKey, parsedAriaBal, false);
                        }
                    }
                }
            }
        }
    }

    function findAndClickBonusChestDOM(expectedPts) {
        if (scriptIsOff() || pageConfig.autoPoints === false) return false;
        syncChannelPointsFromReactFiber();
        var clickable = findBonusChestButton();
        if (!clickable) return false;
        var now = Date.now();
        if (!clickable.__tp9ClaimedAt || (now - clickable.__tp9ClaimedAt) > 5000) {
            clickable.__tp9ClaimedAt = now;
            bttvServerAvailableClaimId = null;
            try { clickable.click(); } catch (e) {}
            creditChannelPointsGain(expectedPts || 50, true, 'DOM');
            return true;
        }
        return false;
    }

    // Détecte les animations natives "+10", "+50", etc. (texte "+10" dans CommunityPointsSummary ET bloc vert var(--color-text-success) + icône SVG "+" + "10" dans RewardCenter)
    function scanChannelPointsWidgetForGains() {
        if (scriptIsOff()) return;
        syncChannelPointsFromReactFiber();
        var root = findChannelPointsWidgetRoot();
        if (!root) return;
        var nodes = root.querySelectorAll('div, span, p, strong, b');
        for (var i = 0; i < nodes.length; i++) {
            var el = nodes[i];
            if (el.__tp9PointsCounted) continue;
            if (el.id && el.id.indexOf('tp9') === 0) continue;
            var txt = (el.textContent || '').replace(/[\u00a0\u202f\s]/g, '').trim();
            var m = txt.match(/^\+(\d{1,4})$/);
            if (!m) {
                var styleAttr = el.getAttribute('style') || '';
                if (styleAttr.indexOf('--color-text-success') !== -1 && el.querySelector('svg')) {
                    m = txt.match(/^\+?(\d{1,4})$/);
                }
            }
            if (m) {
                el.__tp9PointsCounted = true;
                if (el.parentElement) el.parentElement.__tp9PointsCounted = true;
                var sub = el.querySelectorAll('*');
                for (var s = 0; s < sub.length; s++) sub[s].__tp9PointsCounted = true;
                var val = parseInt(m[1], 10);
                if (val > 0 && val <= 2500) {
                    var isChestVal = (val >= 50 && val <= 100) && (Date.now() - bttvLastChestCreditAt < 10000);
                    creditChannelPointsGain(val, isChestVal, 'DOM');
                }
            }
        }
    }

    function ensureBonusPointsObserver() {
        if (!bttvBonusClickHooked && typeof document !== 'undefined') {
            bttvBonusClickHooked = true;
            document.addEventListener('click', function (e) {
                if (scriptIsOff()) return;
                var t = e && e.target;
                if (!t || !t.closest) return;
                var btn = t.closest('button');
                if (btn && isBonusChestButton(btn)) {
                    creditChannelPointsGain(50, true, 'DOM');
                }
            }, true);
        }
        var summaryEl = findChannelPointsWidgetRoot();
        if (summaryEl && summaryEl !== bttvBonusSummaryNode) {
            if (bttvBonusSummaryObserver) {
                try { bttvBonusSummaryObserver.disconnect(); } catch (e) {}
            }
            bttvBonusSummaryNode = summaryEl;
            bttvBonusSummaryObserver = new MutationObserver(function () {
                if (scriptIsOff()) return;
                if (pageConfig.autoPoints !== false) {
                    findAndClickBonusChestDOM();
                }
                scanChannelPointsWidgetForGains();
            });
            try {
                bttvBonusSummaryObserver.observe(summaryEl, { childList: true, subtree: true, characterData: true });
            } catch (e) {}
        }
    }

    function claimChannelPointsViaGql(channelId, claimId, expectedPts) {
        if (!channelId || !claimId || bttvClaimedPointIds[claimId]) return;
        bttvClaimedPointIds[claimId] = 'pending';
        sendAuthenticatedTwitchGql({
            operationName: 'ClaimCommunityPoints',
            variables: {
                input: {
                    channelID: String(channelId),
                    claimID: String(claimId)
                }
            },
            extensions: {
                persistedQuery: {
                    version: 1,
                    sha256Hash: '46aaeebe02c99afdf4fc97c7c0cba964124bf6b0af229395f1f6d1feed05b3d0'
                }
            }
        }).then(function (res) {
            var claimRes = res && res.data && res.data.claimCommunityPoints;
            if (claimRes && !claimRes.error && (claimRes.claim || claimRes.currentPoints !== undefined)) {
                var c = claimRes.claim;
                var pts = (c && (c.pointsEarnedTotal || c.pointsEarnedBaseline)) || expectedPts || 50;
                bttvServerAvailableClaimId = null;
                creditChannelPointsGain(pts, true, 'GQL', claimId);
            } else {
                delete bttvClaimedPointIds[claimId];
                findAndClickBonusChestDOM(expectedPts);
            }
        });
    }

    var bttvLastPubsubRaw = '';
    var bttvLastPubsubAt = 0;

    function handleTwitchPubsubMessage(ev) {
        if (scriptIsOff() || !ev || typeof ev.data !== 'string') return;
        var raw = ev.data;
        var firstCh = raw.charCodeAt(0);
        if (firstCh !== 123 && raw.trim().charCodeAt(0) !== 123) {
            return;
        }
        if (
            raw.indexOf('claim-available') === -1 &&
            raw.indexOf('claim-claimed') === -1 &&
            raw.indexOf('points-earned') === -1 &&
            raw.indexOf('commercial') === -1
        ) {
            return;
        }
        var now = Date.now();
        if (raw === bttvLastPubsubRaw && now - bttvLastPubsubAt < 250) {
            return;
        }
        bttvLastPubsubRaw = raw;
        bttvLastPubsubAt = now;
        try {
            var outer = JSON.parse(raw);
            var topicStr =
                (outer && outer.data && typeof outer.data.topic === 'string' && outer.data.topic) ||
                (outer && outer.notification && outer.notification.subscription && typeof outer.notification.subscription.pubsubTopic === 'string' && outer.notification.subscription.pubsubTopic) ||
                (outer && outer.notification && typeof outer.notification.topic === 'string' && outer.notification.topic) ||
                '';
            var innerStr =
                (outer && outer.data && outer.data.message) ||
                (outer && outer.notification && outer.notification.pubsub) ||
                null;
            var msg = typeof innerStr === 'string' ? JSON.parse(innerStr) : outer;
            if (!msg || !msg.type) return;

            if (msg.type === 'claim-available' && msg.data && msg.data.claim) {
                var claim = msg.data.claim;
                var expectedPts = (claim.point_gain && (claim.point_gain.total_points || claim.point_gain.baseline_points)) || 50;
                bttvServerAvailableClaimId = claim.id || 'avail';
                if (pageConfig.autoPoints !== false) {
                    setTimeout(function () { findAndClickBonusChestDOM(expectedPts); }, 120);
                    setTimeout(function () { findAndClickBonusChestDOM(expectedPts); }, 400);
                    setTimeout(function () {
                        if (!findAndClickBonusChestDOM(expectedPts) && claim.channel_id && claim.id) {
                            claimChannelPointsViaGql(claim.channel_id, claim.id, expectedPts);
                        }
                    }, 900);
                }
            } else if (msg.type === 'claim-claimed' && msg.data && msg.data.claim) {
                var c = msg.data.claim;
                var cPts = (c.point_gain && (c.point_gain.total_points || c.point_gain.baseline_points)) || 50;
                bttvServerAvailableClaimId = null;
                creditChannelPointsGain(cPts, true, 'PubSub', c.id);
            } else if (msg.type === 'points-earned' && msg.data && msg.data.point_gain) {
                var pg = msg.data.point_gain;
                var earnedPts = pg.total_points || pg.baseline_points || 0;
                if (earnedPts > 0) {
                    var isChestReason = (pg.reason_code === 'CLAIM');
                    creditChannelPointsGain(earnedPts, isChestReason, 'PubSub');
                }
            } else if (msg.type === 'commercial' && typeof expVodOnPubsubCommercial === 'function') {
                var topicMatch = topicStr.match(/(?:video-playback-by-id|broadcast-settings-update|ad-break|commercial)[.:](\d+)/i);
                var topicChannelId = (topicMatch && topicMatch[1]) || (msg.channel_id ? String(msg.channel_id) : '');
                var commLen = msg.length !== undefined ? msg.length : (msg.data && msg.data.length);
                var commSrv = msg.server_time !== undefined ? msg.server_time : (msg.data && msg.data.server_time);
                expVodOnPubsubCommercial(commLen, commSrv, topicChannelId);
            }
        } catch (e) {}
    }

    function claimDropViaGql(dropInstanceId, dropName) {
        if (!dropInstanceId || bttvClaimedDropIds[dropInstanceId]) return;
        bttvClaimedDropIds[dropInstanceId] = true;
        sendAuthenticatedTwitchGql({
            operationName: 'DropsPage_ClaimDropRewards',
            variables: {
                input: {
                    dropInstanceID: String(dropInstanceId)
                }
            },
            extensions: {
                persistedQuery: {
                    version: 1,
                    sha256Hash: 'a455deea71bdc9015b78eb49f4acfbce8baa7ccbedd28e549bb025bd0f751930'
                }
            }
        }).then(function (res) {
            if (res && res.data && res.data.claimDropRewards) {
                logEvent('success', '🏆 Drop Twitch réclamé automatiquement' + (dropName ? ' (' + dropName + ')' : '') + ' via GQL');
            }
        });
    }

    function inspectGqlForAutoClaims(payload, polledChannelLogin) {
        if (scriptIsOff() || !payload) return;
        var items = Array.isArray(payload) ? payload : [payload];
        items.forEach(function (item) {
            var d = item && item.data;
            if (!d) return;

            // 0. Réponse d'une réclamation de coffre de points (ClaimCommunityPoints) — crédite les points bonus exacts
            if (d.claimCommunityPoints && d.claimCommunityPoints.claim && !d.claimCommunityPoints.error) {
                var cObj = d.claimCommunityPoints.claim;
                var earnedPts = (typeof cObj.pointsEarnedTotal === 'number' && cObj.pointsEarnedTotal > 0)
                    ? cObj.pointsEarnedTotal
                    : ((typeof cObj.pointsEarnedBaseline === 'number' && cObj.pointsEarnedBaseline > 0) ? cObj.pointsEarnedBaseline : 50);
                bttvServerAvailableClaimId = null;
                creditChannelPointsGain(earnedPts, true, 'GQL', cObj.id);
            }

            // 1. Détection GQL du solde exact (communityPoints.balance) et des coffres disponibles (availableClaim)
            var userNode = d.user || d.community;
            var chObj = (userNode && userNode.channel) || d.channel || userNode;
            var selfPts = chObj && chObj.self && chObj.self.communityPoints;
            if (selfPts) {
                var payloadLogin =
                    (userNode && userNode.login) ||
                    (chObj && chObj.login) ||
                    (chObj && chObj.name) ||
                    (d.channel && (d.channel.login || d.channel.name)) ||
                    '';
                var chKey = (payloadLogin || polledChannelLogin || getTestChannel() || '').toLowerCase();
                var currentCh = (getTestChannel() || '').toLowerCase();
                var isCurrentWatchedChannel = Boolean(chKey && (!currentCh || chKey === currentCh));
                if (isCurrentWatchedChannel && typeof selfPts.balance === 'number') {
                    updateChannelPointsExactBalance(chKey, selfPts.balance, Boolean(selfPts.availableClaim && selfPts.availableClaim.id));
                }

                var avail = selfPts.availableClaim;
                if (isCurrentWatchedChannel) {
                    if (avail && avail.id) {
                        bttvServerAvailableClaimId = avail.id;
                        if (pageConfig.autoPoints !== false) {
                            var availPts = avail.pointsEarnedTotal || avail.pointsEarnedBaseline ||
                                (avail.pointGain && (avail.pointGain.totalPoints || avail.pointGain.baselinePoints)) || 50;
                            if (!findAndClickBonusChestDOM(availPts) && chObj.id) {
                                claimChannelPointsViaGql(chObj.id, avail.id, availPts);
                            }
                        }
                    } else {
                        bttvServerAvailableClaimId = null;
                    }
                }
            }

            // 2. Détection GQL des Drops Twitch (Inventory / dropCampaignsInProgress)
            if (pageConfig.autoDrops !== false && d.currentUser) {
                var sess = d.currentUser.dropCurrentSession;
                if (
                    sess &&
                    sess.dropInstanceID &&
                    sess.requiredMinutesWatched > 0 &&
                    sess.currentMinutesWatched >= sess.requiredMinutesWatched
                ) {
                    claimDropViaGql(sess.dropInstanceID, sess.Channel && sess.Channel.displayName);
                }
                var inv = d.currentUser.inventory;
                var campaigns = (inv && inv.dropCampaignsInProgress) || d.currentUser.dropCampaignsInProgress;
                if (Array.isArray(campaigns)) {
                    campaigns.forEach(function (camp) {
                        var drops = camp && camp.timeBasedDrops;
                        if (!Array.isArray(drops)) return;
                        drops.forEach(function (dr) {
                            if (
                                dr &&
                                dr.self &&
                                !dr.self.isClaimed &&
                                dr.self.dropInstanceID &&
                                dr.requiredMinutesWatched > 0 &&
                                dr.self.currentMinutesWatched >= dr.requiredMinutesWatched
                            ) {
                                claimDropViaGql(dr.self.dropInstanceID, dr.name || (camp && camp.name));
                            }
                        });
                    });
                }
            }
        });
    }

    // Sondage GQL officiel (persistedQuery ChannelPointsContext + ViewerDropsDashboard) toutes les 15s
    function pollChannelPointsAndDropsViaGql() {
        if (scriptIsOff() || bttvGqlPointsPollInFlight) return;
        var wantPoints = (pageConfig.autoPoints !== false) || (pageConfig.statsEnabled !== false);
        var wantDrops = (pageConfig.autoDrops !== false);
        if (!wantPoints && !wantDrops) return;
        var now = Date.now();
        if (now - bttvLastGqlPointsPollAt < 15000) return;
        var ch = (getTestChannel() || '').toLowerCase();
        if (!ch) return;
        if (!getTwitchAuthHeaderFallback()) return;

        bttvLastGqlPointsPollAt = now;
        bttvGqlPointsPollInFlight = true;
        bttvGqlPointsPollCount++;

        var includeDrops = wantDrops && (bttvGqlPointsPollCount % 4 === 1);
        var batchBody = [];
        if (wantPoints) {
            batchBody.push({
                operationName: 'ChannelPointsContext',
                variables: { channelLogin: ch },
                extensions: {
                    persistedQuery: {
                        version: 1,
                        sha256Hash: '374314de591e69925fce3ddc2bcf085796f56ebb8cad67a0daa3165c03adc345'
                    }
                }
            });
        }
        if (includeDrops) {
            batchBody.push({
                operationName: 'ViewerDropsDashboard',
                variables: { fetchRewardCampaigns: false },
                extensions: {
                    persistedQuery: {
                        version: 1,
                        sha256Hash: '5a4da2ab3d5b47c9f9ce864e727b2cb346af1e3ea8b897fe8f704a97ff017619'
                    }
                }
            });
        }
        if (batchBody.length === 0) {
            bttvGqlPointsPollInFlight = false;
            return;
        }

        sendAuthenticatedTwitchGql(batchBody).then(function (res) {
            bttvGqlPointsPollInFlight = false;
            if (res) {
                inspectGqlForAutoClaims(res, ch);
            }
        }).catch(function () {
            bttvGqlPointsPollInFlight = false;
        });
    }

    function isProtectedChatBannerNode(el, headerEl, msgListEl, inputAreaEl) {
        if (!el || el.nodeType !== 1) return true;
        if (el.id && el.id.indexOf('tp9') === 0) return true;
        if (el.classList && (
            el.classList.contains('tp9-emote-picker') ||
            el.classList.contains('tp9-colon-ac') ||
            el.classList.contains('simplebar-track') ||
            el.classList.contains('simplebar-placeholder') ||
            el.classList.contains('scrollable-trigger__wrapper')
        )) return true;
        if (headerEl && (el === headerEl || headerEl.contains(el))) return true;
        if (msgListEl && (el === msgListEl || msgListEl.contains(el))) return true;
        if (inputAreaEl && (el === inputAreaEl || inputAreaEl.contains(el))) return true;
        if (el.matches && el.matches(
            '[class*="simplebar-"], ' +
            '.stream-chat-header, ' +
            '[data-a-target="stream-chat-header"], ' +
            CHAT_PAUSE_FOOTER_SEL + ', ' +
            '[data-test-selector="chat-viewer-list"], ' +
            '[data-a-target="emote-picker"], ' +
            '[role="dialog"], ' +
            '.chat-line__message, ' +
            '[data-a-target="chat-line-message"]'
        )) return true;
        // Protège la barre de titre « Chat du stream » / « Stream Chat » et le bandeau de pause du défilement même si leurs classes changent
        var txt = (el.textContent || '').trim();
        if (/^(chat du stream|stream chat)$/i.test(txt)) return true;
        if (txt.length >= 8 && txt.length <= 140 && CHAT_PAUSE_TEXT_RE.test(txt)) return true;
        if (el.querySelector && el.querySelector(
            '[data-a-target="stream-chat-header-label"], ' +
            '[data-a-target="right-column__toggle-collapse-btn"], ' +
            '[data-a-target="chat-viewer-list"]'
        )) {
            var hr = el.getBoundingClientRect();
            if (hr.height > 0 && hr.height <= 62) return true;
        }
        // Si autoDrops est actif et qu'une bannière de Drop non réclamée est présente, laisse autoDrops cliquer dessus d'abord
        if (pageConfig.autoDrops !== false && el.querySelector) {
            var dropCallout = (el.matches && el.matches('[data-test-selector="chat-private-callout-queue__callout-container"]'))
                ? el
                : el.querySelector('[data-test-selector="chat-private-callout-queue__callout-container"]');
            if (dropCallout && dropCallout.querySelector('button')) {
                var dTxt = (dropCallout.textContent || '').toLowerCase();
                if (dTxt.indexOf('drop') !== -1) return true;
            }
        }
        return false;
    }

    function containsProtectedChatTarget(el, headerEl, msgListEl, inputAreaEl) {
        if (!el || el.nodeType !== 1) return false;
        if (headerEl && (el === headerEl || el.contains(headerEl))) return true;
        if (msgListEl && (el === msgListEl || el.contains(msgListEl))) return true;
        if (inputAreaEl && (el === inputAreaEl || el.contains(inputAreaEl))) return true;
        if (el.querySelector && el.querySelector(
            '.stream-chat-header, ' +
            '[data-a-target="stream-chat-header"], ' +
            '[data-a-target="stream-chat-header-label"], ' +
            '[data-a-target="right-column__toggle-collapse-btn"], ' +
            '.chat-scrollable-area__message-container, ' +
            '[data-test-selector="chat-scrollable-area__message-container"], ' +
            '[data-a-target="chat-input"], ' +
            CHAT_PAUSE_FOOTER_SEL + ', ' +
            '[data-test-selector="chat-viewer-list"], ' +
            '[data-a-target="emote-picker"], ' +
            '[role="dialog"], ' +
            '.chat-line__message, ' +
            '[data-a-target="chat-line-message"]'
        )) return true;
        return false;
    }

    var CHAT_PROMO_CAROUSEL_TEXT_RE =
        /offrez\s+[\s\S]{0,28}?\babonnements?\b|\boffrir\s+\d*\s*abonnements?\b|pour\s+devenir\s+1\s*er|devenez\s+1\s*er|gift\s+[\s\S]{0,28}?\bsubs?(?:cription)?s?\b|to\s+(?:take|become)\s+#?1\b|faire\s+un\s+clip\s+des\s+meilleurs\s+moments|\bcréer\s+un\s+clip\b|clip\s+the\s+best\s+moments|\b(?:create|make)\s+a\s+clip\b|\btop\s+(?:gifters?|cheerers?)\b|meilleurs?\s+(?:donateurs?|gifters?|encouragements?)|(?:envoyez|encourager\s+avec|cheer)\s+[\s\S]{0,28}?\bbits\b/i;

    var CHAT_PROMO_CAROUSEL_SEL =
        '.channel-leaderboard, ' +
        '[class*="channel-leaderboard" i], ' +
        '[data-a-target*="channel-leaderboard" i], ' +
        '[data-test-selector*="channel-leaderboard" i], ' +
        '[data-test-selector*="leaderboard" i], ' +
        '[data-a-target*="community-highlights-marquee" i], ' +
        '[data-test-selector*="community-highlights-marquee" i]';

    var CHAT_PROMO_CAROUSEL_EXCLUSIVE_TEXT_RE =
        /pour\s+devenir\s+1\s*er|devenez\s+1\s*er|to\s+(?:take|become)\s+#?1\b|faire\s+un\s+clip\s+des\s+meilleurs\s+moments|\bcréer\s+un\s+clip\b|clip\s+the\s+best\s+moments|\b(?:create|make)\s+a\s+clip\b|\btop\s+(?:gifters?|cheerers?)\b|meilleurs?\s+(?:donateurs?|gifters?|encouragements?)/i;

    var CHAT_EVENT_BANNER_SEL =
        '[data-test-selector="community-prediction-highlight-header"], ' +
        '[data-test-selector*="community-prediction" i], ' +
        '[data-a-target*="prediction" i], ' +
        '[data-test-selector*="poll" i], ' +
        '[data-a-target*="poll" i], ' +
        '[data-a-target="chat-pinned-message"], ' +
        '[data-test-selector*="pinned-chat" i], ' +
        '[class*="pinned-chat" i], ' +
        '[data-test-selector*="hype-train" i], ' +
        '[data-a-target*="hype-train" i], ' +
        '[class*="hype-train" i], ' +
        '[data-test-selector*="hype_train" i], ' +
        '[data-a-target*="hype_train" i], ' +
        '[data-test-selector*="celebration-banner" i], ' +
        '[data-a-target*="celebration-banner" i], ' +
        '[data-test-selector*="celebration" i][class*="banner" i]';

    var CHAT_EVENT_BANNER_TEXT_RE =
        /train de la hype|hype[\s-]*train|train au trésor|treasure train|golden kappa|kappa doré|\bhy{2,}p+e(?![a-z])|\bhype\s*!|\bsondage\b|\bpoll\b|\bprédiction\b|\bprediction\b|message épinglé|pinned by|épinglé par/i;

    function getEffectiveBannerRect(el) {
        if (!el || typeof el.getBoundingClientRect !== 'function') {
            return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
        }
        var r = el.getBoundingClientRect();
        if (r && r.height >= 18) return r;
        var kids = el.children;
        if (!kids || !kids.length) return r;
        var minTop = Infinity;
        var maxBottom = -Infinity;
        var minLeft = Infinity;
        var maxRight = -Infinity;
        var found = false;
        for (var i = 0; i < kids.length; i++) {
            var k = kids[i];
            if (!k || k.nodeType !== 1) continue;
            var kr = k.getBoundingClientRect ? k.getBoundingClientRect() : null;
            if ((!kr || kr.height <= 0 || kr.width <= 0) && k.children && k.children.length) {
                for (var j = 0; j < k.children.length; j++) {
                    var gc = k.children[j];
                    var gcr = gc && gc.getBoundingClientRect ? gc.getBoundingClientRect() : null;
                    if (gcr && gcr.height > 0 && gcr.width > 0) {
                        if (gcr.top < minTop) minTop = gcr.top;
                        if (gcr.bottom > maxBottom) maxBottom = gcr.bottom;
                        if (gcr.left < minLeft) minLeft = gcr.left;
                        if (gcr.right > maxRight) maxRight = gcr.right;
                        found = true;
                    }
                }
            } else if (kr && kr.height > 0 && kr.width > 0) {
                if (kr.top < minTop) minTop = kr.top;
                if (kr.bottom > maxBottom) maxBottom = kr.bottom;
                if (kr.left < minLeft) minLeft = kr.left;
                if (kr.right > maxRight) maxRight = kr.right;
                found = true;
            }
        }
        if (!found) return r;
        return {
            left: minLeft,
            top: minTop,
            right: maxRight,
            bottom: maxBottom,
            width: Math.max(0, maxRight - minLeft),
            height: Math.max(0, maxBottom - minTop)
        };
    }

    function resolveChatTopContext() {
        var chatCol = document.querySelector(
            '.stream-chat, [data-a-target="stream-chat"], .chat-room, [data-test-selector="chat-room-component-layout"], .channel-root__right-column, [data-a-target="right-column-chat-bar"]'
        );
        if (!chatCol) return null;

        var msgListEl = chatCol.querySelector(
            '.chat-scrollable-area__message-container, [data-test-selector="chat-scrollable-area__message-container"], [role="log"]'
        ) || chatCol.querySelector('[data-a-target="chat-scroller"]');

        var headerEl = chatCol.querySelector(
            '.stream-chat-header, [data-a-target="stream-chat-header"], #stream-chat-header'
        );
        if (!headerEl) {
            var headerBtn = chatCol.querySelector(
                '[data-a-target="stream-chat-header-label"], [data-a-target="chat-viewer-list"], [data-a-target="right-column__toggle-collapse-btn"]'
            );
            if (headerBtn) {
                var curH = headerBtn;
                while (curH.parentElement && curH.parentElement !== chatCol) {
                    var hr = curH.parentElement.getBoundingClientRect();
                    if (hr.height > 0 && hr.height <= 60 && (!msgListEl || !curH.parentElement.contains(msgListEl))) {
                        curH = curH.parentElement;
                    } else {
                        break;
                    }
                }
                headerEl = curH;
            }
        }

        var inputEl = chatCol.querySelector('[data-a-target="chat-input"]');
        var inputAreaEl = chatCol.querySelector('.chat-input') || (inputEl && inputEl.closest('.chat-input')) || inputEl;

        var colRect = chatCol.getBoundingClientRect();
        var chatTopLimit = (headerEl ? headerEl.getBoundingClientRect().bottom : colRect.top) + 260;

        return {
            chatCol: chatCol,
            msgListEl: msgListEl,
            headerEl: headerEl,
            inputAreaEl: inputAreaEl,
            colRect: colRect,
            chatTopLimit: chatTopLimit
        };
    }

    function isRaidOrDropBanner(el) {
        if (!el || el.nodeType !== 1) return false;
        var raidSel = '[data-test-selector="raid-banner"], button[aria-label*="Quitter le raid" i], button[aria-label*="Leave raid" i]';
        if (el.matches && el.matches(raidSel)) return true;
        if (el.querySelector && el.querySelector(raidSel)) return true;
        var rawTxt = (el.textContent || '').trim();
        if (!rawTxt || rawTxt.length > 600) return false;
        if (/quitter le raid|leave raid/i.test(rawTxt)) return true;
        if (/\bdrops?\b/i.test(rawTxt) && /réclamer|claim|inventaire|inventory|\d+\s*%/i.test(rawTxt)) return true;
        return false;
    }

    function isCommunityEventBanner(el) {
        if (!el || el.nodeType !== 1) return false;
        if (el.matches && el.matches(CHAT_EVENT_BANNER_SEL)) return true;
        if (el.querySelector && el.querySelector(CHAT_EVENT_BANNER_SEL)) return true;
        var rawTxt = (el.textContent || '').trim();
        if (!rawTxt || rawTxt.length > 900) return false;
        var cleanedTxt = rawTxt.replace(
            /faire\s+un\s+clip\s+des\s+meilleurs\s+moments\s+de\s+\S+|clip\s+the\s+best\s+moments\s+from\s+\S+/gi,
            ''
        );
        return CHAT_EVENT_BANNER_TEXT_RE.test(cleanedTxt);
    }

    function containsPromoCarouselBanner(el) {
        if (!el || el.nodeType !== 1) return false;
        if (el.matches && el.matches(CHAT_PROMO_CAROUSEL_SEL)) return true;
        if (el.querySelector && el.querySelector(CHAT_PROMO_CAROUSEL_SEL)) return true;
        var rawTxt = (el.textContent || '').trim();
        return rawTxt.length >= 6 && rawTxt.length <= 800 && CHAT_PROMO_CAROUSEL_TEXT_RE.test(rawTxt);
    }

    // Détecte si un conteneur regroupe À LA FOIS un événement (Hype Train / Sondage) ET une vraie carte carrousel promo distincte,
    // sans confondre le texte d'appel aux dons interne d'un Hype Train (« Offrez 1 abonnement / Envoyez des Bits ») avec le carrousel promo
    function containsSeparatePromoCarousel(el) {
        if (!el || el.nodeType !== 1) return false;
        if (!isCommunityEventBanner(el)) {
            return containsPromoCarouselBanner(el);
        }
        if (el.matches && (el.matches(CHAT_EVENT_BANNER_SEL) || el.matches('.community-highlight-stack__card--wide, [class*="community-highlight-stack__card" i]'))) {
            return false;
        }
        if (el.querySelector && el.querySelector(CHAT_PROMO_CAROUSEL_SEL)) {
            return true;
        }
        if (!el.querySelectorAll) return false;
        var subNodes = el.querySelectorAll('div, section, aside');
        for (var i = 0; i < subNodes.length; i++) {
            var d = subNodes[i];
            if (!d || isCommunityEventBanner(d)) continue;
            if (d.closest && d.closest(CHAT_EVENT_BANNER_SEL)) continue;
            var dRect = getEffectiveBannerRect(d);
            if (hasCarouselSideArrows(d, dRect)) return true;
            var dTxt = (d.textContent || '').trim();
            if (dTxt.length >= 6 && dTxt.length <= 500 && CHAT_PROMO_CAROUSEL_EXCLUSIVE_TEXT_RE.test(dTxt)) {
                return true;
            }
        }
        return false;
    }

    function hasCarouselSideArrows(el, elRect) {
        if (!el || !el.querySelectorAll || !elRect) return false;
        if (elRect.height < 32 || elRect.height > 210 || elRect.width < 180) return false;
        if (el.querySelector && el.querySelector(
            'button[aria-label*="Précédent" i], button[aria-label*="Suivant" i], ' +
            'button[aria-label*="Previous" i], button[aria-label*="Next" i], ' +
            'button[aria-label*="carrousel" i], button[aria-label*="carousel" i], ' +
            '[data-a-target*="carousel" i]'
        )) {
            return true;
        }
        var btns = el.querySelectorAll('button');
        if (!btns || btns.length < 2) return false;
        var hasLeftArrow = false;
        var hasRightArrow = false;
        for (var i = 0; i < btns.length; i++) {
            var b = btns[i];
            if ((b.textContent || '').trim().length > 2) continue;
            var br = b.getBoundingClientRect();
            if (br.width <= 0 || br.width > 42 || br.height <= 0 || br.height > 60) continue;
            if (br.left - elRect.left <= 22) hasLeftArrow = true;
            if (elRect.right - br.right <= 22) hasRightArrow = true;
            if (hasLeftArrow && hasRightArrow) return true;
        }
        return false;
    }

    // Option dédiée « Cacher le carrousel promo du tchat » : masque uniquement Offrir un sub, Créer un clip et Classement
    function sweepChatPromoCarousel() {
        if (scriptIsOff() || !pageConfig.hideChatCarousel) {
            var prevHidden = document.querySelectorAll('.tp9-chat-carousel-hidden');
            for (var p = 0; p < prevHidden.length; p++) {
                prevHidden[p].classList.remove('tp9-chat-carousel-hidden');
            }
            return;
        }

        var ctx = resolveChatTopContext();
        if (!ctx) return;
        var chatCol = ctx.chatCol;
        var msgListEl = ctx.msgListEl;
        var headerEl = ctx.headerEl;
        var inputAreaEl = ctx.inputAreaEl;
        var chatTopLimit = ctx.chatTopLimit;
        var preserveEvents = !pageConfig.closeBanners;

        var currentlyHidden = chatCol.querySelectorAll('.tp9-chat-carousel-hidden');
        for (var chIdx = 0; chIdx < currentlyHidden.length; chIdx++) {
            var hNode = currentlyHidden[chIdx];
            if (
                isProtectedChatBannerNode(hNode, headerEl, msgListEl, inputAreaEl) ||
                containsProtectedChatTarget(hNode, headerEl, msgListEl, inputAreaEl) ||
                isRaidOrDropBanner(hNode) ||
                (preserveEvents && isCommunityEventBanner(hNode))
            ) {
                hNode.classList.remove('tp9-chat-carousel-hidden');
            }
        }

        var candidates = chatCol.querySelectorAll('div, section, aside');
        for (var k = 0; k < candidates.length; k++) {
            var el = candidates[k];
            if (el.classList.contains('tp9-chat-carousel-hidden') || (el.closest && el.closest('.tp9-chat-carousel-hidden'))) continue;
            if (isProtectedChatBannerNode(el, headerEl, msgListEl, inputAreaEl)) continue;
            if (containsProtectedChatTarget(el, headerEl, msgListEl, inputAreaEl)) continue;
            if (isRaidOrDropBanner(el)) continue;
            if (preserveEvents && isCommunityEventBanner(el)) continue;

            var cr = getEffectiveBannerRect(el);
            if (cr.height < 18 || cr.height > 230 || cr.top > chatTopLimit) continue;

            var precedesMsgList = Boolean(
                !msgListEl || (el.compareDocumentPosition(msgListEl) & Node.DOCUMENT_POSITION_FOLLOWING)
            );
            if (!precedesMsgList && cr.bottom > chatTopLimit - 30) continue;

            var cText = (el.textContent || '').trim();
            var matchedPromo =
                (cText.length >= 6 && cText.length <= 420 && CHAT_PROMO_CAROUSEL_TEXT_RE.test(cText)) ||
                Boolean(el.matches && el.matches(CHAT_PROMO_CAROUSEL_SEL)) ||
                (precedesMsgList && hasCarouselSideArrows(el, cr) && !isCommunityEventBanner(el));

            if (!matchedPromo) continue;

            var targetBanner = el;
            while (
                targetBanner.parentElement &&
                targetBanner.parentElement !== chatCol &&
                !containsProtectedChatTarget(targetBanner.parentElement, headerEl, msgListEl, inputAreaEl) &&
                !isProtectedChatBannerNode(targetBanner.parentElement, headerEl, msgListEl, inputAreaEl) &&
                !isRaidOrDropBanner(targetBanner.parentElement) &&
                !(preserveEvents && isCommunityEventBanner(targetBanner.parentElement))
            ) {
                var pr = getEffectiveBannerRect(targetBanner.parentElement);
                if (pr.height > 0 && pr.height <= 240 && pr.top <= chatTopLimit) {
                    targetBanner = targetBanner.parentElement;
                } else {
                    break;
                }
            }
            targetBanner.classList.add('tp9-chat-carousel-hidden');
        }
    }

    // Option « Fermer bannières (Hype Train, Sondages) » : masque intégralement Hype Train (y compris l'animation « Hyyyyype »), Sondages, Prédictions et Messages épinglés
    function sweepChatTopBanners() {
        if (scriptIsOff() || !pageConfig.closeBanners) {
            var hidden = document.querySelectorAll('.tp9-chat-banner-hidden');
            for (var h = 0; h < hidden.length; h++) {
                hidden[h].classList.remove('tp9-chat-banner-hidden');
            }
            return;
        }

        var ctx = resolveChatTopContext();
        if (!ctx) return;
        var chatCol = ctx.chatCol;
        var msgListEl = ctx.msgListEl;
        var headerEl = ctx.headerEl;
        var inputAreaEl = ctx.inputAreaEl;
        var chatTopLimit = ctx.chatTopLimit;
        var preservePromoCarousel = !pageConfig.hideChatCarousel;

        var currentlyHidden = chatCol.querySelectorAll('.tp9-chat-banner-hidden');
        for (var chIdx = 0; chIdx < currentlyHidden.length; chIdx++) {
            var hNode = currentlyHidden[chIdx];
            if (
                isProtectedChatBannerNode(hNode, headerEl, msgListEl, inputAreaEl) ||
                containsProtectedChatTarget(hNode, headerEl, msgListEl, inputAreaEl) ||
                isRaidOrDropBanner(hNode) ||
                !isCommunityEventBanner(hNode) ||
                (preservePromoCarousel && containsSeparatePromoCarousel(hNode))
            ) {
                hNode.classList.remove('tp9-chat-banner-hidden');
            }
        }

        var candidates = chatCol.querySelectorAll('div, section, aside');
        for (var k = 0; k < candidates.length; k++) {
            var el = candidates[k];
            if (el.classList.contains('tp9-chat-banner-hidden') || (el.closest && el.closest('.tp9-chat-banner-hidden'))) continue;
            if (isProtectedChatBannerNode(el, headerEl, msgListEl, inputAreaEl)) continue;
            if (containsProtectedChatTarget(el, headerEl, msgListEl, inputAreaEl)) continue;
            if (isRaidOrDropBanner(el)) continue;
            if (preservePromoCarousel && containsSeparatePromoCarousel(el)) continue;

            var explicitEventNode = Boolean(
                (el.matches && el.matches(CHAT_EVENT_BANNER_SEL)) ||
                (el.querySelector && el.querySelector(CHAT_EVENT_BANNER_SEL))
            );
            var cr = getEffectiveBannerRect(el);
            if (!explicitEventNode) {
                if (cr.height < 18 || cr.height > 380 || cr.top > chatTopLimit) continue;
            } else {
                if (cr.height > 380 || (cr.height > 0 && cr.top > chatTopLimit + 80)) continue;
            }

            if (!isCommunityEventBanner(el)) continue;

            var targetBanner = el;
            while (
                targetBanner.parentElement &&
                targetBanner.parentElement !== chatCol &&
                !containsProtectedChatTarget(targetBanner.parentElement, headerEl, msgListEl, inputAreaEl) &&
                !isProtectedChatBannerNode(targetBanner.parentElement, headerEl, msgListEl, inputAreaEl) &&
                !isRaidOrDropBanner(targetBanner.parentElement) &&
                !(preservePromoCarousel && containsSeparatePromoCarousel(targetBanner.parentElement))
            ) {
                var pr = getEffectiveBannerRect(targetBanner.parentElement);
                if (pr.height >= 0 && pr.height <= 380 && (pr.height === 0 || pr.top <= chatTopLimit + 80)) {
                    targetBanner = targetBanner.parentElement;
                } else {
                    break;
                }
            }
            targetBanner.classList.add('tp9-chat-banner-hidden');
        }
    }

    function disconnectChatBannerObserver() {
        if (bttvBannerSweepTimer) {
            clearTimeout(bttvBannerSweepTimer);
            bttvBannerSweepTimer = null;
        }
        if (bttvChatBannerObserver) {
            try { bttvChatBannerObserver.disconnect(); } catch (e) {}
            bttvChatBannerObserver = null;
        }
        bttvObservedBannerRoot = null;
    }

    function ensureChatBannerObserver() {
        if (typeof MutationObserver !== 'function' || typeof document === 'undefined' || !document.querySelector) return;
        if (scriptIsOff() || (!pageConfig.closeBanners && !pageConfig.hideChatCarousel)) {
            disconnectChatBannerObserver();
            return;
        }
        var chatCol = document.querySelector(
            '.stream-chat, [data-a-target="stream-chat"], .chat-room, [data-test-selector="chat-room-component-layout"]'
        );
        if (!chatCol) {
            disconnectChatBannerObserver();
            return;
        }
        if (bttvChatBannerObserver && bttvObservedBannerRoot === chatCol) return;
        disconnectChatBannerObserver();
        bttvObservedBannerRoot = chatCol;
        bttvChatBannerObserver = new MutationObserver(function (records) {
            if (scriptIsOff() || (!pageConfig.closeBanners && !pageConfig.hideChatCarousel)) return;
            var relevant = false;
            for (var i = 0; i < records.length; i++) {
                var t = records[i].target;
                if (!t || t.nodeType !== 1) continue;
                if (t.closest && t.closest('.chat-scrollable-area__message-container, [data-test-selector="chat-scrollable-area__message-container"], .chat-input, [data-a-target="chat-input"]')) {
                    continue;
                }
                relevant = true;
                break;
            }
            if (!relevant || bttvBannerSweepTimer) return;
            bttvBannerSweepTimer = setTimeout(function () {
                bttvBannerSweepTimer = null;
                if (scriptIsOff()) return;
                sweepChatPromoCarousel();
                sweepChatTopBanners();
            }, 16);
        });
        try {
            bttvChatBannerObserver.observe(chatCol, { childList: true, subtree: true });
        } catch (e) {}
    }

    // Boucle 1 seconde pour Coffres de points, Drops, Anti-Raid, Auto-Theater, Autoplay accueil, Barre latérale
    function bttvOneSecondTick() {
        if (scriptIsOff()) return;

        ensureSdaObserver();
        sweepStreamDisplayAds();
        ensureChatObserver();
        ensureChatBannerObserver();
        ensureChatEmoteButton();
        ensurePlayerToolButtons();
        updateChatInputEmoteMirror();
        ensureChatInputSlowModeObserver();
        syncAnonChatBadge();

        // 0. Déplier automatiquement la barre latérale des chaînes suivies (« Afficher plus ») et les chaînes live de l'accueil
        if (pageConfig.autoExpandSidebar) {
            expandFollowedSidebarStep();
        }
        if (pageConfig.autoExpandHomeLive) {
            expandHomeRecommendedLiveShelf(false);
        }
        sweepOfflineSidebarChannels();
        sweepSidebarForYouSection();
        sweepSidebarLunaSection();

        // 1. Réclamation et suivi automatique des coffres de points de chaîne (+50 pts / multiplicateur sub / gains +10/+20)
        ensureBonusPointsObserver();
        if (pageConfig.autoPoints !== false) {
            findAndClickBonusChestDOM();
        }
        scanChannelPointsWidgetForGains();
        pollChannelPointsAndDropsViaGql();

        // 2. Réclamation automatique des Drops Twitch (DOM + bannière de notification tchat + page inventaire)
        if (pageConfig.autoDrops !== false) {
            var dropBtns = document.querySelectorAll(
                'button[data-test-selector="DropsCampaignInProgressRewardPresentation-claim-button"], ' +
                '[data-test-selector="chat-private-callout-queue__callout-container"] button, ' +
                'button[aria-label*="Réclamer le drop" i], ' +
                'button[aria-label*="Claim Drop" i]'
            );
            dropBtns.forEach(function (dropBtn) {
                if (dropBtn.__tp9DropClaimed) return;
                if (dropBtn.closest('[data-test-selector="chat-private-callout-queue__callout-container"]')) {
                    var cardText = (dropBtn.closest('[data-test-selector="chat-private-callout-queue__callout-container"]').textContent || '').toLowerCase();
                    var btnText = ((dropBtn.textContent || '') + ' ' + (dropBtn.getAttribute('aria-label') || '')).toLowerCase();
                    if (cardText.indexOf('drop') < 0 || (btnText.indexOf('réclamer') < 0 && btnText.indexOf('claim') < 0)) {
                        return;
                    }
                }
                dropBtn.__tp9DropClaimed = true;
                try { dropBtn.click(); } catch (e) {}
                logEvent('success', '🏆 Drop Twitch réclamé automatiquement');
            });
            if ((location.pathname || '').indexOf('/drops/inventory') === 0) {
                var invBtns = document.querySelectorAll('main button');
                for (var dIdx = 0; dIdx < invBtns.length; dIdx++) {
                    var ib = invBtns[dIdx];
                    if (ib.__tp9DropClaimed || ib.disabled) continue;
                    var ibTxt = (ib.textContent || '').trim();
                    if (/^(réclamer|réclamer maintenant|claim|claim now)$/i.test(ibTxt)) {
                        ib.__tp9DropClaimed = true;
                        try { ib.click(); } catch (e) {}
                        logEvent('success', '🏆 Drop Twitch réclamé automatiquement (Inventaire)');
                    }
                }
            }
        }

        // 2b. Fermer/masquer les bannières et le carrousel promo du haut du tchat
        sweepChatPromoCarousel();
        sweepChatTopBanners();

        // 3. Anti-Raid automatique
        if (pageConfig.antiRaid) {
            var raidCandidates = document.querySelectorAll(
                'button[aria-label*="Quitter le raid" i], ' +
                'button[aria-label*="Leave raid" i], ' +
                '[data-test-selector="raid-banner"] button'
            );
            for (var rIdx = 0; rIdx < raidCandidates.length; rIdx++) {
                var rBtn = raidCandidates[rIdx];
                if (!rBtn || rBtn.__tp9RaidCancelled || rBtn.disabled) continue;
                var rLabel = (
                    (rBtn.textContent || '') + ' ' +
                    (rBtn.getAttribute('aria-label') || '') + ' ' +
                    (rBtn.getAttribute('data-a-target') || '') + ' ' +
                    (rBtn.getAttribute('data-test-selector') || '')
                ).trim();
                if (/rejoindre|join|raid\s*now|maintenant/i.test(rLabel)) continue;
                if (/quitter|annuler|leave|cancel|rester|stay|fermer|close/i.test(rLabel)) {
                    rBtn.__tp9RaidCancelled = true;
                    try { rBtn.click(); } catch (e) {}
                    logEvent('info', '🛑 Raid entrant annulé automatiquement (Anti-Raid)');
                    break;
                }
            }
        }

        // 4. Contrôle de la lecture automatique (Accueil, Chaînes hors ligne, VOD recommandées)
        enforceAutoplayPolicies(false);

        // 5. Masquage des catégories choisies et des streamers qui les diffusent
        sweepBlockedCategories();
        sweepSidebarRedundantShowMoreButtons();
    }

    function syncBttvFeatures() {
        applyTwitchUIClasses();
        rebuildBttvEmoteMap();
        ensureChatEmoteButton();
        ensurePlayerToolButtons();
        updateChatInputEmoteMirror();

        // Réévalue en temps réel les messages déjà présents dans le tchat (mots-clés, blacklist, émotes statiques/animées)
        var container = document.querySelector('.chat-scrollable-area__message-container, [data-test-selector="chat-scrollable-area__message-container"]');
        if (container) {
            var msgs = container.querySelectorAll('.chat-line__message, [data-a-target="chat-line-message"]');
            for (var i = 0; i < msgs.length; i++) {
                evaluateMessageDynamicRules(msgs[i]);
            }
            container.querySelectorAll('img.tp9-emote').forEach(function (img) {
                var code = img.getAttribute('data-tp9-emote-code');
                var em = code && bttvEmoteMap.get(code);
                if (em) {
                    var isBig = !!pageConfig.bigEmotes && !!img.closest('.tp9-msg-only-emotes');
                    img.src = resolveEmoteDisplayUrl(em, isBig);
                    img.setAttribute('data-tp9-emote-big', resolveEmoteDisplayUrl(em, true));
                }
            });
            reapplySplitChatOnExisting(container);
        } else {
            reapplySplitChatOnExisting();
        }
        sweepChatPromoCarousel();
        sweepChatTopBanners();
        ensureChatBannerObserver();
        syncBlockedCategoriesState();
    }

    var bttvSidebarExpandTimer = null;
    var bttvSidebarLastCardCount = 0;
    var bttvSidebarStagnantCount = 0;

    var SIDEBAR_ALL_SECTION_HEADINGS_RE = /^(pour\s+vous|for\s+you|cha[îi]nes\s+suivies|followed\s+channels|jouer\s+sur\s+luna|play\s+on\s+luna|amazon\s+luna|cha[îi]nes\s+live|cha[îi]nes\s+en\s+live|live\s+channels|cha[îi]nes\s+recommand[ée]es|recommended\s+channels|cat[ée]gories\s+recommand[ée]es|recommended\s+categories|les\s+spectateurs\s+regardent\s+aussi|viewers\s+also\s+watch)$/i;
    var SIDEBAR_SHOW_TOGGLE_RE = /\b(afficher\s+plus|afficher\s+moins|voir\s+plus|voir\s+moins|show\s+more|show\s+less|load\s+more|fewer)\b/i;

    // Découpe précisément une section de la barre latérale gauche par ordre du DOM entre son titre
    // et le titre de la section suivante (indépendant des conteneurs <nav aria-label="Pour vous"> de Twitch).
    function collectSidebarSectionSlice(sideNav, targetHeadingRe) {
        if (!sideNav || !sideNav.querySelectorAll) return null;
        var raw = sideNav.querySelectorAll('h1, h2, h3, h4, h5, p, span');
        var sectionHeadings = [];
        for (var i = 0; i < raw.length; i++) {
            var n = raw[i];
            if (!n || (n.children && n.children.length > 0)) continue;
            if (n.closest && n.closest('button, a, .side-nav-card, [data-test-selector="followed-channel"], [data-a-target="side-nav-card"]')) {
                continue;
            }
            var txt = (n.textContent || '').trim();
            if (txt && txt.length <= 55 && SIDEBAR_ALL_SECTION_HEADINGS_RE.test(txt)) {
                sectionHeadings.push({ el: n, text: txt });
            }
        }

        var startIdx = -1;
        for (var s = 0; s < sectionHeadings.length; s++) {
            if (targetHeadingRe.test(sectionHeadings[s].text)) {
                startIdx = s;
                break;
            }
        }
        if (startIdx === -1) return null;

        var startHeading = sectionHeadings[startIdx].el;
        var endHeading = (startIdx + 1 < sectionHeadings.length) ? sectionHeadings[startIdx + 1].el : null;

        function inRange(node) {
            if (!node || node === startHeading || (node.contains && node.contains(startHeading))) return false;
            if (endHeading && (node === endHeading || (node.contains && node.contains(endHeading)))) return false;
            if (typeof startHeading.compareDocumentPosition === 'function' && typeof Node !== 'undefined') {
                if (!(startHeading.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING)) {
                    return false;
                }
                if (endHeading && !(node.compareDocumentPosition(endHeading) & Node.DOCUMENT_POSITION_FOLLOWING)) {
                    return false;
                }
                return true;
            }
            return false;
        }

        return {
            startHeading: startHeading,
            endHeading: endHeading,
            inRange: inRange
        };
    }

    function getFollowedSectionCards(sideNav) {
        if (!sideNav || !sideNav.querySelectorAll) return [];
        var slice = collectSidebarSectionSlice(sideNav, /^(cha[îi]nes\s+suivies|followed\s+channels)$/i);
        var all = sideNav.querySelectorAll('.side-nav-card, [data-test-selector="followed-channel"], [data-a-target="side-nav-card"]');
        var out = [];
        var seen = new Set();
        for (var i = 0; i < all.length; i++) {
            var rawCard = all[i];
            var card = (rawCard.closest && rawCard.closest('.side-nav-card, [data-test-selector="followed-channel"]')) || rawCard;
            if (seen.has(card)) continue;
            if (slice && !slice.inRange(card)) continue;
            seen.add(card);
            out.push(card);
        }
        return out;
    }

    function getFollowedSectionRoot() {
        var sideNav = document.querySelector('[data-a-target="side-nav-bar"], .side-nav, #side-nav');
        if (!sideNav) return null;
        var sec = sideNav.querySelector('.side-nav-section[aria-label*="Chaînes suivies" i], .side-nav-section[aria-label*="Followed" i]');
        return sec || sideNav;
    }

    function findSidebarShowMoreOrLessButton(wantLess) {
        var sideNav = document.querySelector('[data-a-target="side-nav-bar"], .side-nav, #side-nav');
        if (!sideNav) return null;

        var followedSlice = collectSidebarSectionSlice(sideNav, /^(cha[îi]nes\s+suivies|followed\s+channels)$/i);
        var targetAttr = wantLess
            ? '[data-a-target="side-nav-show-less-button"], [data-test-selector="ShowLess"]'
            : '[data-a-target="side-nav-show-more-button"], [data-test-selector="ShowMore"]';

        var candidates = Array.prototype.slice.call(
            sideNav.querySelectorAll(targetAttr + ', .side-nav-show-more-toggle__button button, button')
        );

        var textRegex = wantLess
            ? /\b(afficher\s+moins|voir\s+moins|show\s+less|fewer)\b/i
            : /\b(afficher\s+plus|voir\s+plus|show\s+more|load\s+more)\b/i;

        for (var i = 0; i < candidates.length; i++) {
            var el = candidates[i];
            var btn = el.tagName === 'BUTTON' ? el : (el.querySelector('button') || el.closest('button') || el);
            if (!btn || btn.disabled) continue;

            if (followedSlice) {
                if (!followedSlice.inRange(btn)) continue;
            } else {
                var sec = btn.closest('.side-nav-section');
                if (sec && sec !== sideNav) {
                    var secHeader = sec.querySelector('h2, h3, h4, h5');
                    var secLabel = ((sec.getAttribute('aria-label') || '') + ' ' + (secHeader ? secHeader.textContent : '')).toLowerCase();
                    if (/pour vous|for you|stories|luna|recommand|recommend|regardent aussi|also watch|chaînes en live|live channels|catégories|categories/.test(secLabel)) {
                        continue;
                    }
                }
            }

            var rect = btn.getBoundingClientRect();
            if (rect.width <= 0 || rect.height <= 0) continue;

            var dt = ((btn.getAttribute('data-a-target') || '') + ' ' + (el.getAttribute('data-a-target') || '')).toLowerCase();
            var label = ((btn.textContent || '') + ' ' + (btn.getAttribute('aria-label') || '') + ' ' + (el.getAttribute('aria-label') || '')).trim();

            if (wantLess) {
                if (dt.indexOf('show-less') !== -1 || textRegex.test(label)) {
                    return btn;
                }
            } else {
                if (dt.indexOf('show-more') !== -1 || (textRegex.test(label) && !/\b(moins|less)\b/i.test(label))) {
                    return btn;
                }
            }
        }
        return null;
    }

    function isSidebarCardOffline(card) {
        if (!card) return false;
        if (card.querySelector('.side-nav-card__avatar--offline')) {
            return true;
        }
        // Si un point rouge ou indicateur live est présent, la chaîne est en direct
        if (
            card.querySelector(
                '.tw-channel-status-indicator, ' +
                '[class*="channel-status-indicator"], ' +
                '[data-a-target="side-nav-live-status"] .tw-channel-status-indicator'
            )
        ) {
            return false;
        }
        var statusNode = card.querySelector(
            '[data-a-target="side-nav-live-status"], ' +
            '.side-nav-card__live-status, ' +
            '.side-nav-card__metadata'
        );
        if (statusNode) {
            var txt = (statusNode.textContent || '').trim();
            if (/^(déconnecté(?:\(e\))?|hors\s*ligne|offline)$/i.test(txt)) {
                return true;
            }
        }
        return false;
    }

    function sweepOfflineSidebarChannels() {
        var sideNav = document.querySelector('[data-a-target="side-nav-bar"], .side-nav, #side-nav');
        if (!sideNav) return;

        if (!pageConfig.hideOfflineChannels) {
            var prevHidden = sideNav.querySelectorAll('.tp9-offline-channel-hidden');
            for (var p = 0; p < prevHidden.length; p++) {
                prevHidden[p].classList.remove('tp9-offline-channel-hidden');
            }
            return;
        }

        var cards = sideNav.querySelectorAll(
            '.side-nav-card, ' +
            '[data-test-selector="followed-channel"], ' +
            '[data-a-target="side-nav-card"]'
        );
        for (var i = 0; i < cards.length; i++) {
            var card = cards[i];
            var offline = isSidebarCardOffline(card);
            var wrap = (
                card.parentElement &&
                card.parentElement.classList &&
                card.parentElement.classList.contains('tw-transition') &&
                card.parentElement.children.length === 1
            ) ? card.parentElement : card;

            card.classList.toggle('tp9-offline-channel-hidden', offline);
            if (wrap !== card) {
                wrap.classList.toggle('tp9-offline-channel-hidden', offline);
            }
        }
    }

    var bttvHadForYouMarks = false;

    function clearSidebarForYouDomMarks() {
        if (!bttvHadForYouMarks || typeof document === 'undefined' || !document.querySelectorAll) return;
        var hiddenNodes = document.querySelectorAll('.tp9-foryou-hidden');
        for (var i = 0; i < hiddenNodes.length; i++) {
            hiddenNodes[i].classList.remove('tp9-foryou-hidden');
        }
        var compactBars = document.querySelectorAll('.tp9-foryou-topbar-compact');
        for (var j = 0; j < compactBars.length; j++) {
            compactBars[j].classList.remove('tp9-foryou-topbar-compact');
        }
        var offsetHeaders = document.querySelectorAll('.tp9-foryou-followed-header-offset');
        for (var k = 0; k < offsetHeaders.length; k++) {
            offsetHeaders[k].classList.remove('tp9-foryou-followed-header-offset');
        }
        bttvHadForYouMarks = false;
    }

    // Masque la section « Pour vous » (en-tête + Ouvrir les stories + Protégez votre série + son bouton Afficher plus)
    // tout en préservant à 100 % la flèche de repli de la barre latérale (<-|) et le conteneur scrollable des chaînes suivies
    // (attention : Twitch place aria-label="Pour vous" sur le <nav>/conteneur scrollable entier de la barre latérale !).
    function sweepSidebarForYouSection() {
        if (typeof document === 'undefined' || !document.querySelector) return;
        clearSidebarForYouDomMarks();
        if (scriptIsOff() || !pageConfig.hideForYou) {
            return;
        }
        var sideNav = document.querySelector('[data-a-target="side-nav-bar"], #side-nav, .side-nav, nav[aria-label*="latérale" i], nav[aria-label*="Side" i]');
        if (!sideNav || !sideNav.querySelectorAll) return;

        var collapseBtn = sideNav.querySelector(
            '[data-a-target="side-nav-arrow"], ' +
            'button[aria-label*="Replier" i], button[aria-label*="Collapse" i], ' +
            'button[aria-label*="Développer" i], button[aria-label*="Expand" i]'
        );

        var followedHeadingEl = null;
        var firstOtherSectionHeadingEl = null;
        var headingCandidates = sideNav.querySelectorAll('h1, h2, h3, h4, h5, h6, p, span, div, [data-a-target="followed-channels-header"]');
        for (var fh = 0; fh < headingCandidates.length; fh++) {
            var hc = headingCandidates[fh];
            if (hc.children && hc.children.length > 2) continue;
            if (hc.tagName === 'DIV' && hc.children && hc.children.length > 0 && hc.getAttribute('data-a-target') !== 'followed-channels-header') continue;
            var fhTxt = (hc.textContent || '').trim();
            if (/^(chaînes\s+suivies|chaines\s+suivies|followed\s+channels)$/i.test(fhTxt)) {
                followedHeadingEl = hc;
                break;
            }
            if (!firstOtherSectionHeadingEl && /^(cha[îi]nes\s+live|cha[îi]nes\s+en\s+live|live\s+channels|cha[îi]nes\s+recommand[ée]es|recommended\s+channels)$/i.test(fhTxt)) {
                firstOtherSectionHeadingEl = hc;
            }
        }
        var followedAnchor = followedHeadingEl || sideNav.querySelector('[data-test-selector="followed-channel"], .side-nav-card, [data-a-target="side-nav-card"]');

        function isScrollOrMultiSectionWrapper(el) {
            if (!el || el === sideNav || el === document.body) return true;
            var cls = typeof el.className === 'string' ? el.className : '';
            if (/scroller|simplebar|side-nav__overlay|side-nav-contents/i.test(cls)) return true;
            var dt = (el.getAttribute && el.getAttribute('data-a-target')) || '';
            if (/scroller|side-nav-bar/i.test(dt)) return true;
            if (el.tagName === 'NAV' || (el.getAttribute && el.getAttribute('role') === 'navigation')) return true;
            if (collapseBtn && (el === collapseBtn || (el.contains && el.contains(collapseBtn)))) return true;
            if (followedAnchor && (el === followedAnchor || (el.contains && el.contains(followedAnchor)) || (followedAnchor.contains && followedAnchor.contains(el)))) {
                return true;
            }
            if (el.querySelector && el.querySelector('.side-nav-card, [data-test-selector="followed-channel"], [data-a-target="side-nav-card"], a[href^="/"]')) {
                return true;
            }
            if (el.getBoundingClientRect) {
                var r = el.getBoundingClientRect();
                if (r.height > 260) return true;
            }
            return false;
        }

        function precedesFollowedSection(el) {
            if (!followedAnchor || !el) return false;
            if (el === followedAnchor || (el.contains && el.contains(followedAnchor)) || (followedAnchor.contains && followedAnchor.contains(el))) {
                return false;
            }
            if (typeof el.compareDocumentPosition === 'function' && typeof Node !== 'undefined') {
                return Boolean(el.compareDocumentPosition(followedAnchor) & Node.DOCUMENT_POSITION_FOLLOWING);
            }
            return false;
        }

        function climbSafeStoryItemBox(node, maxHeightPx) {
            if (!node || isScrollOrMultiSectionWrapper(node)) return null;
            var limitH = maxHeightPx || 220;
            var cur = node;
            var guard = 0;
            while (
                cur.parentElement &&
                cur.parentElement !== sideNav &&
                !isScrollOrMultiSectionWrapper(cur.parentElement) &&
                (!followedAnchor || precedesFollowedSection(cur.parentElement)) &&
                guard++ < 8
            ) {
                if (cur.parentElement.getBoundingClientRect) {
                    var pr = cur.parentElement.getBoundingClientRect();
                    if (pr.height > limitH) break;
                }
                cur = cur.parentElement;
            }
            cur.classList.add('tp9-foryou-hidden');
            bttvHadForYouMarks = true;
            return cur;
        }

        var hidAnyStoryOrStreak = false;
        var nodes = sideNav.querySelectorAll('h1, h2, h3, h4, h5, p, span, button, a, div');
        for (var i = 0; i < nodes.length; i++) {
            var el = nodes[i];
            if (!el || (el.classList && el.classList.contains('tp9-foryou-hidden'))) continue;
            if (el.closest && el.closest('.tp9-foryou-hidden')) continue;
            if (collapseBtn && (el === collapseBtn || (el.contains && el.contains(collapseBtn)))) continue;

            // A. En-tête texte « Pour vous » / « For You » uniquement sur l'élément feuille du titre (ne jamais masquer <nav aria-label="Pour vous"> !)
            if ((!el.children || el.children.length === 0) && el.tagName !== 'NAV') {
                var leafTxt = (el.textContent || '').trim();
                if (/^(pour\s+vous|for\s+you)$/i.test(leafTxt)) {
                    if (!followedAnchor || precedesFollowedSection(el)) {
                        var titleTarget = el;
                        while (
                            titleTarget.parentElement &&
                            titleTarget.parentElement !== sideNav &&
                            titleTarget.parentElement.children &&
                            titleTarget.parentElement.children.length === 1 &&
                            !isScrollOrMultiSectionWrapper(titleTarget.parentElement)
                        ) {
                            var tr = titleTarget.parentElement.getBoundingClientRect ? titleTarget.parentElement.getBoundingClientRect() : { height: 24 };
                            if (tr.height > 56) break;
                            titleTarget = titleTarget.parentElement;
                        }
                        titleTarget.classList.add('tp9-foryou-hidden');
                        bttvHadForYouMarks = true;
                        var topRow = titleTarget.parentElement;
                        if (
                            topRow &&
                            collapseBtn &&
                            topRow.contains &&
                            topRow.contains(collapseBtn) &&
                            (!followedAnchor || !topRow.contains(followedAnchor))
                        ) {
                            var topRowRect = topRow.getBoundingClientRect ? topRow.getBoundingClientRect() : { height: 40 };
                            if (topRowRect.height <= 64) {
                                topRow.classList.add('tp9-foryou-topbar-compact');
                                bttvHadForYouMarks = true;
                            }
                        }
                    }
                    continue;
                }
            }

            // B. Bouton / ligne « Ouvrir les stories » (mode déplié ou icône barre repliée)
            var elAria = ((el.getAttribute && el.getAttribute('aria-label')) || '').trim();
            var elDt = ((el.getAttribute && el.getAttribute('data-a-target')) || '').trim();
            if (
                ((el.tagName === 'BUTTON' || el.tagName === 'A') && /\bstories\b/i.test(elAria + ' ' + elDt)) ||
                ((!el.children || el.children.length === 0) && /^(ouvrir\s+les\s+stories|open\s+stories|cr[ée]er\s+une\s+story)$/i.test((el.textContent || '').trim()))
            ) {
                if (!followedAnchor || precedesFollowedSection(el)) {
                    if (climbSafeStoryItemBox(el, 220)) {
                        hidAnyStoryOrStreak = true;
                    }
                }
                continue;
            }

            // C. Ligne « Protégez votre série » au-dessus de « Chaînes suivies »
            if ((!el.children || el.children.length === 0) && /^(prot[ée]gez\s+votre\s+s[ée]rie|protect\s+your\s+streak)$/i.test((el.textContent || '').trim())) {
                if (!followedAnchor || precedesFollowedSection(el)) {
                    if (climbSafeStoryItemBox(el, 220)) {
                        hidAnyStoryOrStreak = true;
                    }
                }
                continue;
            }
        }

        // D. Bouton « Afficher plus » propre à la section « Pour vous » (strictement au-dessus de « Chaînes suivies »)
        if (followedAnchor && hidAnyStoryOrStreak) {
            var sideBtns = sideNav.querySelectorAll('button');
            for (var sb = 0; sb < sideBtns.length; sb++) {
                var btn = sideBtns[sb];
                if (!btn || btn === collapseBtn || (btn.closest && btn.closest('.tp9-foryou-hidden'))) continue;
                if (!precedesFollowedSection(btn)) continue;
                var bLabel = ((btn.textContent || '') + ' ' + (btn.getAttribute('aria-label') || '')).trim();
                if (SIDEBAR_SHOW_TOGGLE_RE.test(bLabel)) {
                    climbSafeStoryItemBox(btn, 70);
                }
            }
        }

        // E. Décale l'en-tête « Chaînes suivies » (et son bouton de tri ⇅) de 36px sur la droite pour qu'il ne chevauche
        //    plus jamais la flèche de repli « <-| » positionnée en absolu en haut à droite de la barre latérale
        //    (y compris si l'utilisateur scrolle la barre latérale vers le bas puis remonte tout en haut) :
        var topSectionHeading = followedHeadingEl || firstOtherSectionHeadingEl;
        var sideNavRect = sideNav.getBoundingClientRect ? sideNav.getBoundingClientRect() : { width: 240 };
        if (topSectionHeading && collapseBtn && (sideNavRect.width >= 120 || sideNavRect.width === 0)) {
            var headerRow = topSectionHeading;
            var hGuard = 0;
            while (
                headerRow.parentElement &&
                headerRow.parentElement !== sideNav &&
                hGuard++ < 6
            ) {
                var hp = headerRow.parentElement;
                if (collapseBtn && hp.contains && hp.contains(collapseBtn)) break;
                if (hp.querySelector && hp.querySelector('.side-nav-card, [data-test-selector="followed-channel"], [data-a-target="side-nav-card"], a[href^="/"]')) {
                    break;
                }
                var hpCls = typeof hp.className === 'string' ? hp.className : '';
                if (/scroller|simplebar|side-nav__overlay|side-nav-contents/i.test(hpCls)) break;
                if (hp.tagName === 'NAV') break;
                var hpRect = hp.getBoundingClientRect ? hp.getBoundingClientRect() : { height: 36 };
                if (hpRect.height > 58) break;
                headerRow = hp;
            }
            headerRow.classList.add('tp9-foryou-followed-header-offset');
            bttvHadForYouMarks = true;
        }
    }

    var bttvHadLunaMarks = false;

    function clearSidebarLunaDomMarks() {
        if (!bttvHadLunaMarks || typeof document === 'undefined' || !document.querySelectorAll) return;
        var prev = document.querySelectorAll('.tp9-luna-hidden');
        for (var i = 0; i < prev.length; i++) {
            prev[i].classList.remove('tp9-luna-hidden');
        }
        bttvHadLunaMarks = false;
    }

    // Masque intégralement la section « Jouer sur Luna » / « Play on Luna » à gauche
    // (en-tête + liste de jeux Amazon Luna + son propre bouton « Afficher plus », en mode déplié ou icônes)
    // sans jamais affecter le conteneur scrollable, « Chaînes suivies », « Chaînes live », ni un streamer nommé Luna.
    function sweepSidebarLunaSection() {
        if (typeof document === 'undefined' || !document.querySelector) return;
        clearSidebarLunaDomMarks();
        if (scriptIsOff() || !pageConfig.hideLuna) {
            return;
        }
        var sideNav = document.querySelector('[data-a-target="side-nav-bar"], #side-nav, .side-nav, nav[aria-label*="latérale" i], nav[aria-label*="Side" i]');
        if (!sideNav || !sideNav.querySelectorAll) return;

        var collapseBtn = sideNav.querySelector(
            '[data-a-target="side-nav-arrow"], ' +
            'button[aria-label*="Replier" i], button[aria-label*="Collapse" i], ' +
            'button[aria-label*="Développer" i], button[aria-label*="Expand" i]'
        );

        var OTHER_SECTION_TEXT_RE = /pour\s+vous|for\s+you|cha[îi]nes\s+suivies|followed\s+channels|cha[îi]nes\s+live|cha[îi]nes\s+en\s+live|live\s+channels|cha[îi]nes\s+recommand|recommended\s+channels|cat[ée]gories\s+recommand|recommended\s+categories|regardent\s+aussi|also\s+watch|ouvrir\s+les\s+stories|open\s+stories/i;
        var LUNA_HEADING_RE = /^(jouer\s+sur\s+luna|play\s+on\s+luna|amazon\s+luna)$/i;

        function hasTwitchChannelContent(container) {
            if (!container || !container.querySelectorAll) return false;
            if (container.querySelector('[data-test-selector="followed-channel"], .tw-channel-status-indicator, [data-a-target="side-nav-live-status"], .side-nav-card__avatar--offline')) {
                return true;
            }
            var links = container.querySelectorAll('a[href]');
            for (var i = 0; i < links.length; i++) {
                var href = (links[i].getAttribute('href') || '').trim();
                // Une carte de streamer Twitch a un chemin mono-segment "/pseudo" (ex: "/twiks", "/luna_tv")
                var slugPart = href.replace(/\//g, '').toLowerCase();
                if (/^\/[a-zA-Z0-9_]+\/?$/.test(href) && (typeof NON_CHANNEL_PATHS === 'undefined' || NON_CHANNEL_PATHS.indexOf(slugPart) === -1)) {
                    return true;
                }
            }
            return false;
        }

        function hasOtherSidebarSectionHeading(container) {
            if (!container) return false;
            var cls = typeof container.className === 'string' ? container.className : '';
            if (/scroller|simplebar|side-nav__overlay|side-nav-contents/i.test(cls)) return true;
            if (container.tagName === 'NAV' || (container.getAttribute && container.getAttribute('role') === 'navigation')) return true;
            var aria = ((container.getAttribute && container.getAttribute('aria-label')) || '').trim();
            if (aria && OTHER_SECTION_TEXT_RE.test(aria)) return true;
            if (!container.querySelectorAll) return false;
            var nodes = container.querySelectorAll('h1, h2, h3, h4, h5, p, span, [aria-label]');
            for (var i = 0; i < nodes.length; i++) {
                var n = nodes[i];
                var nAria = ((n.getAttribute && n.getAttribute('aria-label')) || '').trim();
                if (nAria && OTHER_SECTION_TEXT_RE.test(nAria)) return true;
                if ((!n.children || n.children.length <= 2) && n.textContent) {
                    var t = n.textContent.trim();
                    if (t && t.length <= 60 && OTHER_SECTION_TEXT_RE.test(t)) return true;
                }
            }
            return false;
        }

        function isProtectedFromLunaHide(el) {
            if (!el || el === sideNav || el === document.body) return true;
            if (collapseBtn && (el === collapseBtn || (el.contains && el.contains(collapseBtn)))) return true;
            if (hasTwitchChannelContent(el)) return true;
            if (hasOtherSidebarSectionHeading(el)) return true;
            return false;
        }

        function climbAndMarkLunaBox(node, maxHeightPx) {
            if (!node || isProtectedFromLunaHide(node)) return null;
            var cur = node;
            var guard = 0;
            while (
                cur.parentElement &&
                cur.parentElement !== sideNav &&
                !isProtectedFromLunaHide(cur.parentElement) &&
                guard++ < 10
            ) {
                if (maxHeightPx && cur.parentElement.getBoundingClientRect) {
                    var pr = cur.parentElement.getBoundingClientRect();
                    if (pr.height > maxHeightPx) break;
                }
                cur = cur.parentElement;
            }
            cur.classList.add('tp9-luna-hidden');
            bttvHadLunaMarks = true;
            return cur;
        }

        // 1. Découpe exacte par position DOM entre le titre « Jouer sur Luna » et la section suivante (« Chaînes live », etc.) :
        //    garantit le masquage à 100 % du bouton « Afficher plus » de Luna même avec des spans cachés ScVisuallyHidden !
        var lunaSlice = collectSidebarSectionSlice(sideNav, LUNA_HEADING_RE);
        if (lunaSlice) {
            climbAndMarkLunaBox(lunaSlice.startHeading, 80);
            var sliceNodes = sideNav.querySelectorAll('a, button, .side-nav-card, [data-a-target="side-nav-card"], .side-nav-show-more-toggle__button');
            for (var sn = 0; sn < sliceNodes.length; sn++) {
                var sNode = sliceNodes[sn];
                if (!sNode || (sNode.closest && sNode.closest('.tp9-luna-hidden'))) continue;
                if (lunaSlice.inRange(sNode)) {
                    climbAndMarkLunaBox(sNode, 420);
                }
            }
        }

        // 2. Couvre aussi la barre latérale repliée en icônes 50px (sans titre h2/h3 visible) via les liens/attributs Amazon Luna :
        var candidates = sideNav.querySelectorAll('a[href*="luna.amazon." i], [data-a-target*="luna" i], [data-test-selector*="luna" i], [aria-label]');
        for (var i = 0; i < candidates.length; i++) {
            var el = candidates[i];
            if (!el || (el.closest && el.closest('.tp9-luna-hidden'))) continue;
            var href = (el.getAttribute && el.getAttribute('href')) || '';
            var aria = ((el.getAttribute && el.getAttribute('aria-label')) || '').trim();
            var dt = ((el.getAttribute && el.getAttribute('data-a-target')) || '') + ' ' +
                ((el.getAttribute && el.getAttribute('data-test-selector')) || '');
            if (
                /luna\.amazon\./i.test(href) ||
                /\bluna\b/i.test(dt) ||
                (el.tagName !== 'NAV' && LUNA_HEADING_RE.test(aria))
            ) {
                climbAndMarkLunaBox(el, 420);
            }
        }
    }

    var bttvHadSidebarToggleMarks = false;
    var bttvFollowedTopUpLastAt = 0;
    var bttvFollowedTopUpLastTotal = 0;
    var bttvFollowedTopUpStagnant = 0;

    function clearSidebarToggleMarks() {
        if (!bttvHadSidebarToggleMarks || typeof document === 'undefined' || !document.querySelectorAll) return;
        var prev = document.querySelectorAll('.tp9-sidebar-toggle-hidden');
        for (var i = 0; i < prev.length; i++) {
            prev[i].classList.remove('tp9-sidebar-toggle-hidden');
        }
        bttvHadSidebarToggleMarks = false;
    }

    // Masque les boutons « Afficher plus » / « Afficher moins » devenus inutiles sur les listes de streamers à gauche
    // lorsque des chaînes ont été masquées (catégories bloquées comme GTA VI ou chaînes hors ligne) et qu'il n'y a plus
    // aucun live visible supplémentaire à charger ni plus de 10 chaînes visibles à replier.
    function sweepSidebarRedundantShowMoreButtons() {
        if (typeof document === 'undefined' || !document.querySelector) return;
        clearSidebarToggleMarks();
        if (scriptIsOff()) return;

        var hasCategoryFilter = Boolean(
            pageConfig.hideCategories !== false &&
            (bttvBlockedCatNormSet.size > 0 || bttvBlockedCatSlugSet.size > 0)
        );
        if (!pageConfig.autoExpandSidebar && !pageConfig.hideOfflineChannels && !hasCategoryFilter) {
            return;
        }

        var sideNav = document.querySelector('[data-a-target="side-nav-bar"], #side-nav, .side-nav, nav[aria-label*="latérale" i], nav[aria-label*="Side" i]');
        if (!sideNav || !sideNav.querySelectorAll) return;

        function hideToggleButtonCleanly(btn, keepSiblingBtn) {
            if (!btn) return;
            var target = btn;
            var guard = 0;
            while (
                target.parentElement &&
                target.parentElement !== sideNav &&
                guard++ < 5
            ) {
                var p = target.parentElement;
                if (keepSiblingBtn && p.contains && p.contains(keepSiblingBtn)) break;
                if (p.querySelector && p.querySelector('.side-nav-card, [data-test-selector="followed-channel"], [data-a-target="side-nav-card"], h1, h2, h3')) {
                    break;
                }
                var pr = p.getBoundingClientRect ? p.getBoundingClientRect() : { height: 30 };
                if (pr.height > 65) break;
                target = p;
            }
            target.classList.add('tp9-sidebar-toggle-hidden');
            bttvHadSidebarToggleMarks = true;
        }

        function processChannelSection(sectionRegex, isFollowedSection) {
            var slice = collectSidebarSectionSlice(sideNav, sectionRegex);
            if (!slice) return;

            var allCards = sideNav.querySelectorAll('.side-nav-card, [data-test-selector="followed-channel"], [data-a-target="side-nav-card"]');
            var seen = new Set();
            var totalCards = 0;
            var offlineCards = 0;
            var hiddenCards = 0;

            for (var i = 0; i < allCards.length; i++) {
                var rawCard = allCards[i];
                var card = (rawCard.closest && rawCard.closest('.side-nav-card, [data-test-selector="followed-channel"]')) || rawCard;
                if (seen.has(card) || !slice.inRange(card)) continue;
                seen.add(card);
                totalCards++;

                var isOff = isSidebarCardOffline(card);
                if (isOff) offlineCards++;

                var isHidden = Boolean(
                    (card.classList && (card.classList.contains('tp9-offline-channel-hidden') || card.classList.contains('tp9-blocked-category-hidden'))) ||
                    (card.closest && card.closest('.tp9-offline-channel-hidden, .tp9-blocked-category-hidden'))
                );
                if (isHidden) hiddenCards++;
            }

            var visibleCards = totalCards - hiddenCards;
            var showMoreBtn = null;
            var showLessBtn = null;

            var btns = sideNav.querySelectorAll('button');
            for (var b = 0; b < btns.length; b++) {
                var btn = btns[b];
                if (!btn || !slice.inRange(btn)) continue;
                if (btn.closest && btn.closest('.side-nav-card, [data-test-selector="followed-channel"], .tp9-luna-hidden, .tp9-foryou-hidden')) continue;
                var dt = (btn.getAttribute('data-a-target') || '').toLowerCase();
                var lbl = ((btn.textContent || '') + ' ' + (btn.getAttribute('aria-label') || '')).trim();
                if (dt.indexOf('show-less') !== -1 || /\b(afficher\s+moins|voir\s+moins|show\s+less|fewer)\b/i.test(lbl)) {
                    if (!showLessBtn) showLessBtn = btn;
                } else if (dt.indexOf('show-more') !== -1 || (/\b(afficher\s+plus|voir\s+plus|show\s+more|load\s+more)\b/i.test(lbl) && !/\b(moins|less)\b/i.test(lbl))) {
                    if (!showMoreBtn) showMoreBtn = btn;
                }
            }

            if (!showMoreBtn && !showLessBtn) return;

            if (isFollowedSection) {
                // Si des streamers suivis ont été masqués (ex: GTA VI) et qu'il reste moins de 10 lives visibles
                // alors qu'aucune chaîne hors ligne n'est encore atteinte, on clique une fois sur « Afficher plus »
                // pour faire remonter les éventuels autres streamers suivis en live restés sous le seuil des 10 :
                if (
                    showMoreBtn &&
                    hiddenCards > 0 &&
                    visibleCards < 10 &&
                    !(pageConfig.hideOfflineChannels && offlineCards > 0)
                ) {
                    var now = Date.now();
                    if (totalCards !== bttvFollowedTopUpLastTotal) {
                        bttvFollowedTopUpLastTotal = totalCards;
                        bttvFollowedTopUpStagnant = 0;
                    }
                    if (bttvFollowedTopUpStagnant < 2 && (now - bttvFollowedTopUpLastAt) > 850) {
                        bttvFollowedTopUpLastAt = now;
                        bttvFollowedTopUpStagnant++;
                        try { showMoreBtn.click(); } catch (e) {}
                        return;
                    }
                } else if (totalCards !== bttvFollowedTopUpLastTotal) {
                    bttvFollowedTopUpLastTotal = totalCards;
                    bttvFollowedTopUpStagnant = 0;
                }

                var hideMore = Boolean(
                    (pageConfig.hideOfflineChannels && offlineCards > 0) ||
                    bttvFollowedTopUpStagnant >= 2 ||
                    (pageConfig.autoExpandSidebar && bttvSidebarStagnantCount > 2)
                );
                var hideLess = Boolean(
                    pageConfig.autoExpandSidebar ||
                    (hiddenCards > 0 && visibleCards <= 10)
                );

                if (hideMore && hideLess) {
                    hideToggleButtonCleanly(showMoreBtn || showLessBtn, null);
                    if (showLessBtn && showMoreBtn) hideToggleButtonCleanly(showLessBtn, null);
                } else if (hideMore && showMoreBtn) {
                    hideToggleButtonCleanly(showMoreBtn, showLessBtn);
                } else if (hideLess && showLessBtn) {
                    hideToggleButtonCleanly(showLessBtn, showMoreBtn);
                }
            } else {
                // Section « Chaînes live » / « Chaînes recommandées » : masque « Afficher moins » s'il y a <= 10 chaînes visibles
                if (showLessBtn && hiddenCards > 0 && visibleCards <= 10) {
                    hideToggleButtonCleanly(showLessBtn, showMoreBtn);
                }
            }
        }

        processChannelSection(/^(cha[îi]nes\s+suivies|followed\s+channels)$/i, true);
        processChannelSection(/^(cha[îi]nes\s+live|cha[îi]nes\s+en\s+live|live\s+channels|cha[îi]nes\s+recommand[ée]es|recommended\s+channels)$/i, false);
    }

    var bttvHomeLiveExpandTimer = null;
    var bttvHomeLiveExpandLastAt = 0;
    var bttvHomeLiveExpandClicks = 0;
    var bttvHomeLiveLastCardCount = 0;
    var bttvHomeLiveStagnantCount = 0;

    function isHomeLiveRecommendedHeadingText(txt) {
        var norm = normalizeCategoryKey(txt || '');
        if (!norm) return false;
        return (
            norm.indexOf('chaines live qui pourraient vous plaire') !== -1 ||
            norm.indexOf('live channels we think you') !== -1 ||
            norm.indexOf('live channels you may like') !== -1
        );
    }

    function expandHomeRecommendedLiveShelf(forceImmediate) {
        if (typeof document === 'undefined' || !document.querySelector) return false;
        var pathNow = (typeof location !== 'undefined' && location.pathname) || '/';
        if (pathNow !== '/' && pathNow !== '') {
            bttvHomeLiveExpandClicks = 0;
            bttvHomeLiveLastCardCount = 0;
            bttvHomeLiveStagnantCount = 0;
            return false;
        }
        if (scriptIsOff() || !pageConfig.autoExpandHomeLive) return false;
        var now = Date.now();
        if (!forceImmediate && (now - bttvHomeLiveExpandLastAt) < 900) {
            return false;
        }
        if (bttvHomeLiveExpandClicks >= 6) {
            return false;
        }
        var mainEl = document.querySelector('main');
        if (!mainEl || !mainEl.querySelectorAll) return false;

        var headings = mainEl.querySelectorAll('h1, h2, h3, [role="heading"]');
        var targetHeading = null;
        for (var h = 0; h < headings.length; h++) {
            var hd = headings[h];
            if (!hd || (hd.closest && hd.closest('article, [class*="preview-card"], [data-a-target*="preview-card"]'))) continue;
            if (isHomeLiveRecommendedHeadingText(hd.textContent || '')) {
                targetHeading = hd;
                break;
            }
        }
        if (!targetHeading) return false;

        // Remonte jusqu'au conteneur de la rangée « Chaînes live qui pourraient vous plaire »
        // sans jamais englober une autre section (h2/h3 distinct) de la page d'accueil.
        var shelfScope = targetHeading;
        var guard = 0;
        while (shelfScope.parentElement && shelfScope.parentElement !== mainEl && guard++ < 10) {
            var p = shelfScope.parentElement;
            var pHeadings = p.querySelectorAll('h1, h2, h3, [role="heading"]');
            var shelfTitleCount = 0;
            for (var ph = 0; ph < pHeadings.length; ph++) {
                var phEl = pHeadings[ph];
                if (phEl.closest && phEl.closest('article, [class*="preview-card"], [data-a-target*="preview-card"]')) continue;
                if (phEl.parentElement && phEl.parentElement.closest && phEl.parentElement.closest('h1, h2, h3, [role="heading"]')) continue;
                shelfTitleCount++;
            }
            if (shelfTitleCount > 1) break;
            shelfScope = p;
        }

        // Collecte les conteneurs de cette étagère (supporte à la fois une section englobante et des frères plats Header + Grille + Séparateur)
        var searchScopes = [shelfScope];
        var sib = shelfScope.nextElementSibling;
        var sibSteps = 0;
        while (sib && sibSteps++ < 3) {
            var sibHasOtherTitle = false;
            if (sib.matches && sib.matches('h1, h2, h3, [role="heading"]')) {
                sibHasOtherTitle = true;
            } else if (sib.querySelectorAll) {
                var sibHds = sib.querySelectorAll('h1, h2, h3, [role="heading"]');
                for (var sh = 0; sh < sibHds.length; sh++) {
                    if (!sibHds[sh].closest || !sibHds[sh].closest('article, [class*="preview-card"], [data-a-target*="preview-card"]')) {
                        sibHasOtherTitle = true;
                        break;
                    }
                }
            }
            if (sibHasOtherTitle) break;
            searchScopes.push(sib);
            sib = sib.nextElementSibling;
        }

        var showMoreBtn = null;
        var cardCount = 0;
        for (var s = 0; s < searchScopes.length; s++) {
            var sc = searchScopes[s];
            if (!sc || !sc.querySelectorAll) continue;
            var scCards = sc.querySelectorAll('[data-a-target="preview-card-image-link"], article, [class*="preview-card"]');
            cardCount += scCards.length;
            if (showMoreBtn) continue;
            var btns = sc.querySelectorAll(
                'button[data-a-target*="show-more" i], button[data-test-selector*="ShowMore" i], button'
            );
            for (var b = 0; b < btns.length; b++) {
                var btn = btns[b];
                if (!btn || btn.tagName !== 'BUTTON' || btn.disabled) continue;
                if (btn.closest && btn.closest('article, [class*="preview-card"], [data-a-target*="preview-card"]')) continue;
                var dt = ((btn.getAttribute('data-a-target') || '') + ' ' + (btn.getAttribute('data-test-selector') || '')).toLowerCase();
                var bTxt = (btn.textContent || '').replace(/[\u25bc\u25be\u2304\s]+/g, ' ').trim();
                var bAria = (btn.getAttribute('aria-label') || '').trim();
                var isShowMore =
                    dt.indexOf('show-more') !== -1 ||
                    dt.indexOf('showmore') !== -1 ||
                    /^(afficher\s+plus|voir\s+plus|show\s+more)$/i.test(bTxt) ||
                    /^(afficher\s+plus|voir\s+plus|show\s+more)/i.test(bAria);
                if (!isShowMore || /moins|less|tout|\ball\b/i.test(bTxt)) continue;
                var r = btn.getBoundingClientRect ? btn.getBoundingClientRect() : { width: 10, height: 10 };
                if (r.width <= 0 || r.height <= 0) continue;
                showMoreBtn = btn;
                break;
            }
        }

        if (!showMoreBtn) return false;

        if (bttvHomeLiveExpandClicks > 0 && cardCount > 0 && cardCount === bttvHomeLiveLastCardCount) {
            bttvHomeLiveStagnantCount++;
            if (bttvHomeLiveStagnantCount >= 2) {
                return false;
            }
        } else {
            bttvHomeLiveLastCardCount = cardCount;
            bttvHomeLiveStagnantCount = 0;
        }

        bttvHomeLiveExpandLastAt = now;
        bttvHomeLiveExpandClicks++;
        try {
            showMoreBtn.click();
        } catch (e) {}

        // Masque immédiatement les éventuels streams de catégories bloquées nouvellement chargés
        if (typeof requestAnimationFrame === 'function') {
            requestAnimationFrame(function () {
                sweepBlockedCategories();
            });
        }
        setTimeout(sweepBlockedCategories, 120);
        setTimeout(sweepBlockedCategories, 350);
        return true;
    }

    function handleExpandHomeLiveToggle(enabled) {
        if (bttvHomeLiveExpandTimer) {
            clearInterval(bttvHomeLiveExpandTimer);
            bttvHomeLiveExpandTimer = null;
        }
        bttvHomeLiveExpandClicks = 0;
        bttvHomeLiveLastCardCount = 0;
        bttvHomeLiveStagnantCount = 0;
        bttvHomeLiveExpandLastAt = 0;
        if (!enabled) return;
        expandHomeRecommendedLiveShelf(true);
        var steps = 0;
        bttvHomeLiveExpandTimer = setInterval(function () {
            steps++;
            var clicked = expandHomeRecommendedLiveShelf(true);
            if (!clicked || steps >= 8 || !pageConfig.autoExpandHomeLive) {
                clearInterval(bttvHomeLiveExpandTimer);
                bttvHomeLiveExpandTimer = null;
            }
        }, 350);
    }

    // ============================================================
    // MASQUAGE DE CATÉGORIES TWITCH & DES STREAMERS ASSOCIÉS
    // ============================================================

    var KNOWN_TWITCH_CATEGORY_ALIASES = [
        { slug: 'grand-theft-auto-vi', names: ['grand theft auto vi', 'gta vi', 'gta 6', 'gtavi', 'gta6'] },
        { slug: 'grand-theft-auto-v', names: ['grand theft auto v', 'gta v', 'gta 5', 'gtav', 'gta5'] },
        { slug: 'league-of-legends', names: ['league of legends', 'lol'] },
        { slug: 'counter-strike', names: ['counter strike', 'counter strike 2', 'cs2', 'cs go', 'csgo'] },
        { slug: 'call-of-duty-warzone', names: ['call of duty warzone', 'warzone'] },
        { slug: 'ea-sports-fc-25', names: ['ea sports fc 25', 'fc 25', 'fc25'] },
        { slug: 'ea-sports-fc-26', names: ['ea sports fc 26', 'fc 26', 'fc26'] },
        { slug: 'just-chatting', names: ['just chatting', 'discussion', 'discussions'] },
        { slug: 'special-events', names: ['special events', 'evenements speciaux', 'evenement special'] },
        { slug: 'music', names: ['music', 'musique', 'musiques'] },
        { slug: 'art', names: ['art', 'arts'] },
        { slug: 'sports', names: ['sports', 'sport'] },
        { slug: 'food-and-drink', names: ['food and drink', 'food drink', 'cuisine', 'nourriture et boissons'] },
        { slug: 'travel-and-outdoors', names: ['travel and outdoors', 'travel outdoors', 'voyages et nature'] },
        { slug: 'science-and-technology', names: ['science and technology', 'science technology', 'science et technologie', 'sciences et technologie'] },
        { slug: 'talk-shows-and-podcasts', names: ['talk shows and podcasts', 'talk shows podcasts', 'discussions et podcasts', 'talk shows et podcasts'] },
        { slug: 'animals-aquariums-and-zoos', names: ['animals aquariums and zoos', 'animaux', 'animaux aquariums et zoos'] },
        { slug: 'retro', names: ['retro', 'jeux retro'] },
        { slug: 'asmr', names: ['asmr'] },
        { slug: 'irl', names: ['irl'] }
    ];

    var bttvBlockedCatNormSet = new Set();
    var bttvBlockedCatSlugSet = new Set();
    var bttvBlockedCatSignature = '';
    var bttvBlockedCatStyleEl = null;
    var bttvHadBlockedCatMarks = false;
    var bttvCarouselLastSkipAt = 0;
    var bttvCarouselSkipCount = 0;

    function normalizeCategoryKey(str) {
        if (!str || typeof str !== 'string') return '';
        var s = str.trim().toLowerCase();
        if (!s) return '';
        try {
            s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        } catch (e) {}
        return s.replace(/['\u2019`]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
    }

    function slugifyCategoryName(str) {
        var norm = normalizeCategoryKey(str);
        return norm ? norm.replace(/\s+/g, '-') : '';
    }

    function extractCategorySlugFromHref(href) {
        if (!href || typeof href !== 'string') return '';
        var m = href.match(/\/directory\/category\/([^/?#]+)/i);
        if (m && m[1]) {
            try { return decodeURIComponent(m[1]).trim().toLowerCase(); } catch (e) { return m[1].trim().toLowerCase(); }
        }
        var mg = href.match(/\/directory\/game\/([^/?#]+)/i);
        if (mg && mg[1]) {
            try { return slugifyCategoryName(decodeURIComponent(mg[1])); } catch (e2) { return slugifyCategoryName(mg[1]); }
        }
        return '';
    }

    function searchTwitchCategoriesGql(queryStr, limit) {
        var q = (queryStr || '').trim();
        if (!q) return Promise.resolve([]);
        return sendTwitchEmoteGql({
            query: 'query($query:String!,$first:Int){searchCategories(query:$query,first:$first){edges{node{id name displayName slug boxArtURL(width:40,height:54)}}}}',
            variables: { query: q, first: limit || 6 }
        }).then(function (res) {
            var edges = res && res.data && res.data.searchCategories && Array.isArray(res.data.searchCategories.edges)
                ? res.data.searchCategories.edges
                : [];
            var out = [];
            for (var i = 0; i < edges.length; i++) {
                var n = edges[i] && edges[i].node;
                if (!n || (!n.name && !n.displayName)) continue;
                out.push({
                    id: n.id ? String(n.id) : '',
                    name: String(n.name || n.displayName || '').trim(),
                    displayName: String(n.displayName || n.name || '').trim(),
                    slug: String(n.slug || slugifyCategoryName(n.name || n.displayName)).trim().toLowerCase(),
                    boxArt: n.boxArtURL ? String(n.boxArtURL) : ''
                });
            }
            return out;
        }).catch(function () {
            return [];
        });
    }

    function resolveBlockedCategorySlugAsync(rawLabel) {
        var normTarget = normalizeCategoryKey(rawLabel);
        if (!normTarget) return;
        searchTwitchCategoriesGql(rawLabel, 5).then(function (items) {
            if (!items || !items.length) return;
            var best = null;
            for (var i = 0; i < items.length; i++) {
                var it = items[i];
                if (
                    normalizeCategoryKey(it.displayName) === normTarget ||
                    normalizeCategoryKey(it.name) === normTarget ||
                    it.slug === slugifyCategoryName(rawLabel)
                ) {
                    best = it;
                    break;
                }
            }
            if (!best) return;
            if (!pageConfig.blockedCategoryMeta || typeof pageConfig.blockedCategoryMeta !== 'object') {
                pageConfig.blockedCategoryMeta = {};
            }
            pageConfig.blockedCategoryMeta[normTarget] = {
                slug: best.slug,
                name: best.name,
                displayName: best.displayName
            };
            saveConfig(pageConfig);
            broadcastConfig();
            syncBlockedCategoriesState();
        });
    }

    function rebuildBlockedCategoryIndex() {
        bttvBlockedCatNormSet.clear();
        bttvBlockedCatSlugSet.clear();
        if (scriptIsOff() || pageConfig.hideCategories === false || !Array.isArray(pageConfig.blockedCategories) || !pageConfig.blockedCategories.length) {
            return;
        }
        var metaMap = (pageConfig.blockedCategoryMeta && typeof pageConfig.blockedCategoryMeta === 'object')
            ? pageConfig.blockedCategoryMeta
            : {};

        for (var i = 0; i < pageConfig.blockedCategories.length; i++) {
            var raw = String(pageConfig.blockedCategories[i] || '').trim();
            if (!raw) continue;
            var pastedSlug = extractCategorySlugFromHref(raw);
            if (pastedSlug) {
                bttvBlockedCatSlugSet.add(pastedSlug);
                bttvBlockedCatNormSet.add(pastedSlug.replace(/-/g, ' '));
            }
            var norm = normalizeCategoryKey(raw);
            if (norm) {
                bttvBlockedCatNormSet.add(norm);
                var autoSlug = norm.replace(/\s+/g, '-');
                if (autoSlug) bttvBlockedCatSlugSet.add(autoSlug);

                var m = metaMap[norm];
                if (m && typeof m === 'object') {
                    if (m.slug) bttvBlockedCatSlugSet.add(String(m.slug).trim().toLowerCase());
                    if (m.name) {
                        var mNorm = normalizeCategoryKey(m.name);
                        if (mNorm) {
                            bttvBlockedCatNormSet.add(mNorm);
                            bttvBlockedCatSlugSet.add(mNorm.replace(/\s+/g, '-'));
                        }
                    }
                    if (m.displayName) {
                        var dNorm = normalizeCategoryKey(m.displayName);
                        if (dNorm) bttvBlockedCatNormSet.add(dNorm);
                    }
                }
            }
            for (var a = 0; a < KNOWN_TWITCH_CATEGORY_ALIASES.length; a++) {
                var al = KNOWN_TWITCH_CATEGORY_ALIASES[a];
                if (al.slug === pastedSlug || al.slug === slugifyCategoryName(raw) || al.names.indexOf(norm) !== -1) {
                    bttvBlockedCatSlugSet.add(al.slug);
                    for (var nIdx = 0; nIdx < al.names.length; nIdx++) {
                        bttvBlockedCatNormSet.add(al.names[nIdx]);
                    }
                }
            }
        }
    }

    function isCategoryBlocked(catName, catSlug) {
        if (!bttvBlockedCatNormSet.size && !bttvBlockedCatSlugSet.size) return false;
        if (catSlug) {
            var cleanSlug = String(catSlug).trim().toLowerCase();
            if (cleanSlug && bttvBlockedCatSlugSet.has(cleanSlug)) return true;
        }
        if (catName) {
            var norm = normalizeCategoryKey(catName);
            if (norm && (bttvBlockedCatNormSet.has(norm) || bttvBlockedCatSlugSet.has(norm.replace(/\s+/g, '-')))) {
                return true;
            }
        }
        return false;
    }

    function syncBlockedCategoriesStyleSheet() {
        if (typeof document === 'undefined' || !document.head) return;
        var sig = (scriptIsOff() || pageConfig.hideCategories === false)
            ? ''
            : Array.from(bttvBlockedCatSlugSet).sort().join('|');
        if (sig === bttvBlockedCatSignature && bttvBlockedCatStyleEl) return;
        bttvBlockedCatSignature = sig;

        if (!sig) {
            if (bttvBlockedCatStyleEl) {
                bttvBlockedCatStyleEl.textContent = '';
            }
            return;
        }
        if (!bttvBlockedCatStyleEl) {
            bttvBlockedCatStyleEl = document.getElementById('tp9-blocked-categories-style');
            if (!bttvBlockedCatStyleEl) {
                bttvBlockedCatStyleEl = document.createElement('style');
                bttvBlockedCatStyleEl.id = 'tp9-blocked-categories-style';
                document.head.appendChild(bttvBlockedCatStyleEl);
            }
        }

        var linkSelectors = [];
        bttvBlockedCatSlugSet.forEach(function (slug) {
            if (!slug || !/^[a-z0-9][a-z0-9_-]{0,120}$/.test(slug)) return;
            linkSelectors.push('a[href="/directory/category/' + slug + '" i]');
            linkSelectors.push('a[href^="/directory/category/' + slug + '?" i]');
            linkSelectors.push('a[href^="/directory/category/' + slug + '/" i]');
            linkSelectors.push('a[href$="/directory/category/' + slug + '" i]');
        });

        if (!linkSelectors.length) {
            bttvBlockedCatStyleEl.textContent = '';
            return;
        }

        var joined = linkSelectors.join(', ');
        bttvBlockedCatStyleEl.textContent =
            'body.tp9-hide-categories .tw-tower > div:not(:has(.tw-tower)):not(:has(.video-player)):has(' + joined + '),' +
            'body.tp9-hide-categories [class*="ScTower"] > div:not(:has([class*="ScTower"])):not(:has(.video-player)):has(' + joined + '),' +
            'body.tp9-hide-categories .shelf-card__impression-wrapper:not(:has(.video-player)):has(' + joined + '),' +
            'body.tp9-hide-categories [data-test-selector="shelf-card-selector"]:not(:has(.video-player)):has(' + joined + '),' +
            'body.tp9-hide-categories [data-a-target="search-result-live-channel"]:has(' + joined + '),' +
            'body.tp9-hide-categories [data-a-target="search-result-category"]:has(' + joined + '),' +
            'body.tp9-hide-categories [class*="box-art-card"]:not(:has(.video-player)):has(' + joined + '),' +
            'body.tp9-hide-categories [data-a-target*="box-art-card"]:not(:has(.video-player)):has(' + joined + '),' +
            'body.tp9-hide-categories article:not(:has(article)):not(:has(.video-player)):has(' + joined + ') {' +
                'display: none !important;' +
            '}' +
            'body.tp9-hide-categories .tw-tower:not(:has(.tw-tower)):not(:has(h2)):not(:has(h3)):not(:has([role="heading"])):has(> div:not(:has(.video-player)):has(' + joined + ')) > div:not(.tw-tower__placeholder):not([class*="ScTowerPlaceholder"]),' +
            'body.tp9-hide-categories [class*="ScTower"]:not(:has([class*="ScTower"])):not(:has(h2)):not(:has(h3)):not(:has([role="heading"])):has(> div:not(:has(.video-player)):has(' + joined + ')) > div:not(.tw-tower__placeholder):not([class*="ScTowerPlaceholder"]) {' +
                'flex-grow: 0 !important;' +
                'max-width: var(--tp9-card-slot-w, 380px) !important;' +
            '}';
    }

    function extractCategoryFromFiberGameObj(gameObj) {
        if (!gameObj || typeof gameObj !== 'object') return null;
        var name = gameObj.displayName || gameObj.name || '';
        var slug = gameObj.slug || '';
        if ((typeof name === 'string' && name.trim()) || (typeof slug === 'string' && slug.trim())) {
            return {
                name: typeof name === 'string' ? name.trim() : '',
                slug: typeof slug === 'string' ? slug.trim().toLowerCase() : ''
            };
        }
        return null;
    }

    function extractReactTextDeep(node, depth) {
        var d = depth || 0;
        if (!node || d > 5) return '';
        if (typeof node === 'string') return node.trim();
        if (typeof node === 'number') return String(node);
        if (Array.isArray(node)) {
            for (var i = 0; i < node.length; i++) {
                var sub = extractReactTextDeep(node[i], d + 1);
                if (sub) return sub;
            }
            return '';
        }
        if (typeof node === 'object' && node.props && typeof node.props === 'object') {
            if (typeof node.props.title === 'string' && node.props.title.trim()) {
                return node.props.title.trim();
            }
            return extractReactTextDeep(node.props.children, d + 1);
        }
        return '';
    }

    function getDomReactFiberOrProps(el) {
        if (!el || typeof el !== 'object') return { fiber: null, props: null };
        var fiber = typeof getReactFiberFromDom === 'function' ? getReactFiberFromDom(el) : null;
        var props = null;
        try {
            var keys = Object.keys(el);
            for (var k = 0; k < keys.length; k++) {
                var key = keys[k];
                if (!fiber && (key.indexOf('__reactFiber$') === 0 || key.indexOf('__reactInternalInstance$') === 0)) {
                    fiber = el[key];
                } else if (!props && key.indexOf('__reactProps$') === 0) {
                    props = el[key];
                }
            }
        } catch (e) {}
        return { fiber: fiber, props: props };
    }

    function extractSidebarCardCategory(card) {
        if (!card || isSidebarCardOffline(card)) return { name: '', slug: '' };

        // 1. Sélecteurs DOM directs de la barre latérale Twitch (actuels : side-nav-card-metadata / side-nav-card__metadata + anciens : side-nav-game-title)
        if (card.querySelectorAll) {
            var metaCandidates = card.querySelectorAll(
                '[data-a-target="side-nav-game-title"], ' +
                '[data-a-target="side-nav-card-metadata"] p, ' +
                '.side-nav-card__metadata p, ' +
                '[data-a-target="side-nav-card-metadata"], ' +
                '.side-nav-card__metadata'
            );
            for (var m = 0; m < metaCandidates.length; m++) {
                var mc = metaCandidates[m];
                if (!mc) continue;
                // Si le conteneur possède un <p> enfant, on privilégie le <p> pour ne pas concaténer « Série de visionnage… »
                if (mc.tagName !== 'P' && mc.querySelector && mc.querySelector('p')) continue;
                var mTitle = (mc.getAttribute && mc.getAttribute('title')) ? mc.getAttribute('title').trim() : '';
                if (mTitle) return { name: mTitle, slug: '' };
                var mTxt = (mc.textContent || '').trim();
                if (mTxt) return { name: mTxt, slug: '' };
            }
        } else if (card.querySelector) {
            var singleMeta = card.querySelector('[data-a-target="side-nav-game-title"], [data-a-target="side-nav-card-metadata"], .side-nav-card__metadata');
            if (singleMeta) {
                var smTxt = ((singleMeta.getAttribute && singleMeta.getAttribute('title')) || singleMeta.textContent || '').trim();
                if (smTxt) return { name: smTxt, slug: '' };
            }
        }

        // 2. Parcours React Fiber / __reactProps$ (couvre aussi la barre latérale réduite en icônes 50px et les classes CoreUI obfusquées)
        var now = Date.now();
        if (card.__tp9CatCache && (now - card.__tp9CatCache.ts) < 4000) {
            return card.__tp9CatCache.val;
        }
        var found = { name: '', slug: '' };
        var startInfo = getDomReactFiberOrProps(card);
        var fiber = startInfo.fiber;
        if (!fiber && card.querySelector) {
            var innerLink = card.querySelector('a[href]');
            if (innerLink) {
                fiber = getDomReactFiberOrProps(innerLink).fiber;
            }
        }
        var depth = 0;
        while (fiber && depth++ < 24) {
            var sn = fiber.stateNode;
            if (sn && sn.nodeType === 1 && sn !== card && sn.querySelectorAll) {
                var multiCards = sn.querySelectorAll('.side-nav-card, [data-a-target="side-nav-card"]');
                if (multiCards && multiCards.length > 1) break;
            }
            var p = fiber.memoizedProps;
            if (p && typeof p === 'object') {
                var gCand =
                    extractCategoryFromFiberGameObj(p.game) ||
                    extractCategoryFromFiberGameObj(p.stream && p.stream.game) ||
                    extractCategoryFromFiberGameObj(p.content && p.content.stream && p.content.stream.game) ||
                    extractCategoryFromFiberGameObj(p.user && p.user.stream && p.user.stream.game) ||
                    extractCategoryFromFiberGameObj(p.channel && p.channel.stream && p.channel.stream.game) ||
                    extractCategoryFromFiberGameObj(p.broadcaster && p.broadcaster.stream && p.broadcaster.stream.game) ||
                    extractCategoryFromFiberGameObj(p.broadcaster && p.broadcaster.broadcastSettings && p.broadcaster.broadcastSettings.game);
                if (gCand) {
                    found = gCand;
                    break;
                }
                if (typeof p.gameName === 'string' && p.gameName.trim()) {
                    found = { name: p.gameName.trim(), slug: '' };
                    break;
                }
                if (typeof p.gameTitle === 'string' && p.gameTitle.trim()) {
                    found = { name: p.gameTitle.trim(), slug: '' };
                    break;
                }
                if (typeof p.categoryName === 'string' && p.categoryName.trim()) {
                    found = { name: p.categoryName.trim(), slug: '' };
                    break;
                }
                if (p.metadata) {
                    var metaStr = extractReactTextDeep(p.metadata, 0);
                    if (metaStr && !/^(déconnecté(?:\(e\))?|hors\s*ligne|offline)$/i.test(metaStr)) {
                        found = { name: metaStr, slug: '' };
                        break;
                    }
                }
            }
            fiber = fiber.return;
        }
        card.__tp9CatCache = { ts: now, val: found };
        return found;
    }

    function isSidebarCardBlockedByCategory(card) {
        if (!card || (!bttvBlockedCatNormSet.size && !bttvBlockedCatSlugSet.size)) return false;
        if (isSidebarCardOffline(card)) return false;
        var info = extractSidebarCardCategory(card);
        if (isCategoryBlocked(info.name, info.slug)) return true;

        // Secours universel indépendant des classes : teste les sous-textes / attributs [title] / aria-label de la carte
        // (en ignorant le pseudo du streamer et le compteur de spectateurs) au cas où Twitch change ses classes CoreUI
        var titleNode = card.querySelector ? card.querySelector('.side-nav-card__title, [data-a-target="side-nav-title"]') : null;
        var authorTxt = titleNode ? normalizeCategoryKey(titleNode.textContent || '') : '';
        if (card.querySelectorAll) {
            var leafNodes = card.querySelectorAll('p, span, [title]');
            for (var i = 0; i < leafNodes.length; i++) {
                var ln = leafNodes[i];
                if (!ln) continue;
                if (titleNode && (ln === titleNode || (titleNode.contains && titleNode.contains(ln)))) continue;
                if (ln.closest && ln.closest('.side-nav-card__title, [data-a-target="side-nav-title"], [data-a-target="side-nav-live-status"], .side-nav-card__live-status')) {
                    continue;
                }
                var tAttr = (ln.getAttribute && ln.getAttribute('title')) ? ln.getAttribute('title').trim() : '';
                if (tAttr && normalizeCategoryKey(tAttr) !== authorTxt && isCategoryBlocked(tAttr, '')) {
                    return true;
                }
                if ((!ln.children || ln.children.length === 0) && ln.textContent) {
                    var lTxt = ln.textContent.trim();
                    if (lTxt && normalizeCategoryKey(lTxt) !== authorTxt && isCategoryBlocked(lTxt, '')) {
                        return true;
                    }
                }
            }
        }
        var linkNode = (card.getAttribute && card.getAttribute('aria-label')) ? card : (card.querySelector && card.querySelector('[aria-label]'));
        if (linkNode && linkNode.getAttribute) {
            var ariaVal = linkNode.getAttribute('aria-label') || '';
            if (ariaVal) {
                var ariaParts = ariaVal.split(/\s*(?:[-•·|\n])\s*/);
                for (var ap = 0; ap < ariaParts.length; ap++) {
                    var seg = ariaParts[ap].trim();
                    if (seg && normalizeCategoryKey(seg) !== authorTxt && isCategoryBlocked(seg, '')) {
                        return true;
                    }
                }
            }
        }
        return false;
    }

    var SINGLE_CARD_BOUNDARY_SEL =
        '.shelf-card__impression-wrapper, ' +
        '[data-test-selector="shelf-card-selector"], ' +
        '[data-a-target="search-result-live-channel"], ' +
        '[data-a-target="search-result-category"], ' +
        '[class*="box-art-card"], ' +
        '[data-a-target*="box-art-card"], ' +
        '[class*="game-card"], ' +
        'article';

    function isAvatarImageElement(imgEl) {
        if (!imgEl || imgEl.nodeType !== 1) return false;
        var cls = typeof imgEl.className === 'string' ? imgEl.className : '';
        if (/avatar/i.test(cls)) return true;
        if (imgEl.closest && imgEl.closest('[class*="avatar" i], [data-a-target*="avatar" i], .tw-avatar')) {
            return true;
        }
        if (imgEl.getBoundingClientRect) {
            var r = imgEl.getBoundingClientRect();
            if (r.width > 0 && r.width <= 64 && r.height > 0 && r.height <= 64) {
                return true;
            }
        }
        return false;
    }

    // Détecte le visuel principal unique d'une carte (miniature 16:9 de stream ou jaquette de catégorie),
    // en excluant strictement le petit avatar rond du streamer afin de ne JAMAIS confondre le sous-bloc
    // « avatar + métadonnées » d'une carte avec une seconde carte sœur à l'intérieur du même <article> !
    function elementHasPrimaryCardMedia(node) {
        if (!node || node.nodeType !== 1) return false;
        if (node.tagName === 'ARTICLE') return true;
        if (node.tagName === 'IMG') return !isAvatarImageElement(node);
        if (node.matches && node.matches(
            '[data-a-target="preview-card-image-link"], ' +
            '[data-a-target="tw-card-title"], ' +
            '[data-a-target*="box-art"], ' +
            '[class*="box-art-card"], ' +
            '[class*="game-card"], ' +
            '[class*="preview-card-thumbnail"], ' +
            '[class*="ScAspectRatio"], ' +
            '[class*="tw-aspect"]'
        )) {
            return !node.closest || !node.closest('[class*="avatar" i], [data-a-target*="avatar" i]');
        }
        if (!node.querySelector) return false;
        if (node.querySelector(
            'article, ' +
            '[data-a-target="preview-card-image-link"], ' +
            '[data-a-target="tw-card-title"], ' +
            '[data-a-target*="box-art"], ' +
            '[class*="box-art-card"], ' +
            '[class*="game-card"], ' +
            '[class*="preview-card-thumbnail"]'
        )) {
            return true;
        }
        if (node.querySelectorAll) {
            var aspectEls = node.querySelectorAll('[class*="ScAspectRatio"], [class*="tw-aspect"]');
            for (var a = 0; a < aspectEls.length; a++) {
                if (!aspectEls[a].closest || !aspectEls[a].closest('[class*="avatar" i], [data-a-target*="avatar" i]')) {
                    return true;
                }
            }
            var imgs = node.querySelectorAll('img');
            for (var i = 0; i < imgs.length; i++) {
                if (!isAvatarImageElement(imgs[i])) return true;
            }
        }
        return false;
    }

    function elementContainsCardVisual(node) {
        return elementHasPrimaryCardMedia(node);
    }

    function findHideableCategoryCardWrapper(el, scopeRoot) {
        if (!el || el.nodeType !== 1) return null;
        if (el.closest && el.closest('.channel-info-content, [data-a-target="stream-game-link"], .video-player, .stream-chat, #tp9-dashboard')) {
            return null;
        }
        // Ne jamais traiter un lien situé dans un en-tête d'étagère (<h2>GTA6</h2>) comme une carte de stream :
        // les étagères dédiées sont gérées proprement par hideEmptyCategoryShelf (.tp9-blocked-shelf-hidden).
        if (
            el.closest &&
            el.closest('h1, h2, h3, [role="heading"]') &&
            !el.closest(SINGLE_CARD_BOUNDARY_SEL + ', [class*="preview-card"], [data-a-target*="preview-card"], [data-a-target="tw-card-title"]')
        ) {
            return null;
        }
        var origHref = (el.getAttribute && el.getAttribute('href')) || '';
        var cur = el;
        var best = null;

        // Étape 1 : remonte d'abord directement jusqu'à l'enveloppe de carte explicite la plus haute
        // (<article>, .shelf-card__impression-wrapper, .box-art-card, etc.) pour ne JAMAIS s'arrêter sur
        // un sous-bloc interne (comme ScTextWrapper à côté de ScAvatar dans la même carte !).
        var probe = el;
        var pGuard = 0;
        while (probe && probe !== scopeRoot && probe !== document.body && probe !== document.documentElement && pGuard++ < 12) {
            if (probe.querySelector && probe.querySelector('.video-player, .stream-chat')) break;
            if (countShelfHeadingsOutsideCards(probe) > 0) break;
            if (probe.matches && probe.matches(SINGLE_CARD_BOUNDARY_SEL)) {
                var innerArticles = probe.querySelectorAll ? probe.querySelectorAll('article') : [];
                if (!innerArticles || innerArticles.length <= 1) {
                    cur = probe;
                    best = probe;
                }
            }
            probe = probe.parentElement;
        }

        // Étape 2 : remonte ensuite à travers les enveloppes unitaires (ScTransitionBase, cellule Layout-sc)
        // jusqu'à atteindre l'enfant DIRECT de la rangée horizontale de cartes !
        var guard = 0;
        while (cur && cur !== scopeRoot && cur !== document.body && cur !== document.documentElement && guard++ < 15) {
            var p = cur.parentElement;
            if (!p) break;
            if (cur.querySelector && cur.querySelector('.video-player, .stream-chat')) break;
            if (countShelfHeadingsOutsideCards(cur) > 0) break;

            var pCls = typeof p.className === 'string' ? p.className : '';
            var pRole = (p.getAttribute && p.getAttribute('role')) || '';
            var curHasMedia = Boolean(best || elementHasPrimaryCardMedia(cur));

            if (countShelfHeadingsOutsideCards(p) > 0) {
                var multiInCur = cur.querySelectorAll ? cur.querySelectorAll('article, [data-a-target="preview-card-image-link"], [class*="box-art-card"]') : [];
                if (multiInCur && multiInCur.length > 1) return best;
                return best || (cur !== el && curHasMedia ? cur : null);
            }

            if ((pCls.indexOf('tw-tower') !== -1 || pCls.indexOf('ScTower') !== -1 || pRole === 'list') && curHasMedia) {
                return cur;
            }

            if (cur !== el && curHasMedia && p.children && p.children.length > 1) {
                var hasSiblingCard = false;
                for (var s = 0; s < p.children.length; s++) {
                    var sib = p.children[s];
                    if (!sib || sib === cur || sib.nodeType !== 1) continue;
                    var sibCls = typeof sib.className === 'string' ? sib.className : '';
                    if (sibCls.indexOf('tw-tower__placeholder') !== -1 || sibCls.indexOf('ScTowerPlaceholder') !== -1) {
                        continue;
                    }
                    if (elementHasPrimaryCardMedia(sib)) {
                        hasSiblingCard = true;
                        break;
                    }
                    if (sib.querySelector) {
                        var sibCatLink = sib.querySelector('a[href*="/directory/category/"], a[href*="/directory/game/"]');
                        if (sibCatLink && (!origHref || sibCatLink.getAttribute('href') !== origHref)) {
                            hasSiblingCard = true;
                            break;
                        }
                    }
                }
                if (hasSiblingCard) {
                    return cur;
                }
            }

            if (p === scopeRoot || p.tagName === 'MAIN') {
                var manyInCur = cur.querySelectorAll ? cur.querySelectorAll('article, [data-a-target="preview-card-image-link"], [class*="box-art-card"]') : [];
                if (manyInCur && manyInCur.length > 1) return best;
                return best || (cur !== el && curHasMedia ? cur : null);
            }

            // Si `p` est déjà le conteneur de rangée directement sous une section titrée (cas d'une rangée à 1 seule carte),
            // on s'arrête sur `cur` (la cellule) pour que `p` reste la rangée inspectée par syncMainShelvesAndCardRowWidths.
            if (curHasMedia && p.parentElement && countShelfHeadingsOutsideCards(p.parentElement) > 0) {
                return cur;
            }

            if (best && p.children && p.children.length === 1) {
                best = p;
            }
            cur = p;
        }
        return best;
    }

    function clearRowCardCapStyle(rowEl) {
        if (!rowEl || !rowEl.classList) return;
        rowEl.classList.remove('tp9-row-capped-cards');
        rowEl.classList.remove('tp9-grid-capped-cards');
        rowEl.classList.remove('tp9-flex-host-start');
        if (rowEl.style && typeof rowEl.style.removeProperty === 'function') {
            rowEl.style.removeProperty('--tp9-card-slot-w');
            if (rowEl.__tp9GridCapped) {
                rowEl.style.removeProperty('grid-template-columns');
                rowEl.__tp9GridCapped = false;
            }
        }
    }

    function clearAllBlockedCategoryDomMarks() {
        if (!bttvHadBlockedCatMarks || typeof document === 'undefined' || !document.querySelectorAll) return;
        var prev = document.querySelectorAll('.tp9-blocked-category-hidden');
        for (var i = 0; i < prev.length; i++) {
            prev[i].classList.remove('tp9-blocked-category-hidden');
        }
        var prevShelves = document.querySelectorAll('.tp9-blocked-shelf-hidden');
        for (var s = 0; s < prevShelves.length; s++) {
            prevShelves[s].classList.remove('tp9-blocked-shelf-hidden');
        }
        var prevRows = document.querySelectorAll('.tp9-row-capped-cards, .tp9-grid-capped-cards, .tp9-flex-host-start');
        for (var r = 0; r < prevRows.length; r++) {
            clearRowCardCapStyle(prevRows[r]);
        }
        bttvHadBlockedCatMarks = false;
    }

    function containerHasVisibleCategoryCards(container) {
        if (!container || !container.querySelectorAll) return false;
        var visuals = container.querySelectorAll(
            'article, ' +
            '[data-a-target="preview-card-image-link"], ' +
            '[data-a-target*="box-art"], ' +
            '[class*="box-art-card"], ' +
            '[class*="game-card"], ' +
            '[class*="preview-card"]'
        );
        for (var i = 0; i < visuals.length; i++) {
            var v = visuals[i];
            if (!v) continue;
            if (v.classList && v.classList.contains('tp9-blocked-category-hidden')) continue;
            if (v.closest && v.closest('.tp9-blocked-category-hidden')) continue;
            return true;
        }
        return false;
    }

    var SHELF_DIVIDER_ACTION_RE = /\b(afficher\s+tout|afficher\s+toutes|afficher\s+plus|voir\s+tout|voir\s+toutes|voir\s+plus|show\s+all|show\s+more|see\s+all|view\s+all|load\s+more)\b/i;

    function countShelfHeadingsOutsideCards(container) {
        if (!container || !container.querySelectorAll) return 0;
        var hds = container.querySelectorAll('h1, h2, h3, [role="heading"]');
        var count = 0;
        for (var i = 0; i < hds.length; i++) {
            var h = hds[i];
            if (h.closest && h.closest('article, [class*="preview-card"], [data-a-target*="preview-card"], [class*="box-art"], [data-a-target*="box-art"]')) {
                continue;
            }
            // Ne compte pas en double un <h2> imbriqué dans un <div role="heading"> (ou l'inverse)
            if (h.parentElement && h.parentElement.closest && h.parentElement.closest('h1, h2, h3, [role="heading"]')) {
                continue;
            }
            count++;
        }
        return count;
    }

    function isShelfDividerElement(el) {
        if (!el || el.nodeType !== 1) return false;
        if (containerHasVisibleCategoryCards(el)) return false;
        if (countShelfHeadingsOutsideCards(el) > 0) return false;
        if (el.querySelector && el.querySelector('.featured-content-carousel, .video-player, .stream-chat')) return false;

        var rawTxt = (el.textContent || '').replace(/[>\u203a\u25bc\u25be\u2304\s]+/g, ' ').trim();
        if (!rawTxt) return true;
        if (rawTxt.length <= 160 && SHELF_DIVIDER_ACTION_RE.test(rawTxt)) {
            return true;
        }
        if (el.querySelectorAll) {
            var actions = el.querySelectorAll('a, button');
            if (actions.length >= 1 && actions.length <= 2) {
                for (var i = 0; i < actions.length; i++) {
                    var act = actions[i];
                    var aStr = ((act.textContent || '') + ' ' + (act.getAttribute('aria-label') || '')).trim();
                    if (SHELF_DIVIDER_ACTION_RE.test(aStr)) {
                        return true;
                    }
                }
            }
        }
        return false;
    }

    function isEmptyCardRowOrShelfDivider(el) {
        if (!el || el.nodeType !== 1) return false;
        if (containerHasVisibleCategoryCards(el)) return false;
        if (countShelfHeadingsOutsideCards(el) > 0) return false;
        if (el.querySelector && el.querySelector('.featured-content-carousel, .video-player, .stream-chat')) return false;
        // Rangée dont 100 % des cartes sont masquées (.tp9-blocked-category-hidden)
        if (el.querySelector && el.querySelector('.tp9-blocked-category-hidden')) {
            return true;
        }
        return isShelfDividerElement(el);
    }

    function hideEmptyCategoryShelf(startNode, mainEl) {
        if (!startNode || startNode === mainEl || startNode === document.body) return;
        var shelfBox = startNode;
        var guard = 0;
        while (
            shelfBox.parentElement &&
            shelfBox.parentElement !== mainEl &&
            shelfBox.parentElement !== document.body &&
            guard++ < 12
        ) {
            var p = shelfBox.parentElement;
            if (p.querySelector && p.querySelector('.featured-content-carousel, .video-player, .stream-chat')) {
                break;
            }
            if (containerHasVisibleCategoryCards(p)) {
                break;
            }
            if (countShelfHeadingsOutsideCards(p) > 1) {
                break;
            }
            shelfBox = p;
        }
        shelfBox.classList.add('tp9-blocked-shelf-hidden');
        bttvHadBlockedCatMarks = true;

        // Cas où Twitch monte l'en-tête (« GTA6 »), la grille et le séparateur (« Afficher tout > ») en frères adjacents
        // (y compris avec texte lecteur d'écran « Afficher tout GTA6 » ou sous-conteneur intermédiaire) :
        var walkAnchor = shelfBox;
        for (var upLvl = 0; upLvl < 2 && walkAnchor && walkAnchor !== mainEl; upLvl++) {
            if (countShelfHeadingsOutsideCards(walkAnchor) === 0) {
                var prevSib = walkAnchor.previousElementSibling;
                var prevSteps = 0;
                while (prevSib && prevSteps++ < 2) {
                    if (containerHasVisibleCategoryCards(prevSib)) break;
                    if (prevSib.querySelector && prevSib.querySelector('.featured-content-carousel, .video-player, .stream-chat')) break;
                    var prevHeadings = countShelfHeadingsOutsideCards(prevSib);
                    if (prevHeadings === 1) {
                        prevSib.classList.add('tp9-blocked-shelf-hidden');
                        break;
                    } else if (prevHeadings === 0 && isEmptyCardRowOrShelfDivider(prevSib)) {
                        prevSib.classList.add('tp9-blocked-shelf-hidden');
                        prevSib = prevSib.previousElementSibling;
                    } else {
                        break;
                    }
                }
            }

            var nextSib = walkAnchor.nextElementSibling;
            var nextSteps = 0;
            while (nextSib && nextSteps++ < 4) {
                if (isEmptyCardRowOrShelfDivider(nextSib)) {
                    nextSib.classList.add('tp9-blocked-shelf-hidden');
                    nextSib = nextSib.nextElementSibling;
                } else {
                    break;
                }
            }

            if (
                walkAnchor.parentElement &&
                walkAnchor.parentElement !== mainEl &&
                !containerHasVisibleCategoryCards(walkAnchor.parentElement) &&
                countShelfHeadingsOutsideCards(walkAnchor.parentElement) <= 1
            ) {
                walkAnchor = walkAnchor.parentElement;
            } else {
                break;
            }
        }
    }

    function syncMainShelvesAndCardRowWidths(mainEl) {
        if (!mainEl || !mainEl.querySelectorAll) return;

        // A. Réévalue les étagères précédemment masquées : si une carte visible non bloquée y est apparue, on la réaffiche
        var prevShelves = mainEl.querySelectorAll('.tp9-blocked-shelf-hidden');
        for (var ps = 0; ps < prevShelves.length; ps++) {
            prevShelves[ps].classList.remove('tp9-blocked-shelf-hidden');
        }

        // B. Détecte les étagères thématiques dédiées à une catégorie masquée (ex: « GTA6 » + « Afficher tout > »)
        var shelfHeadings = mainEl.querySelectorAll('h2, h3');
        for (var sh = 0; sh < shelfHeadings.length; sh++) {
            var hd = shelfHeadings[sh];
            if (!hd || (hd.closest && hd.closest('article, [class*="preview-card"], [data-a-target*="preview-card"], .tp9-blocked-category-hidden, .tp9-blocked-shelf-hidden'))) {
                continue;
            }
            var hdLink = hd.querySelector ? hd.querySelector('a[href*="/directory/category/"], a[href*="/directory/game/"]') : null;
            var hdSlug = hdLink ? extractCategorySlugFromHref(hdLink.getAttribute('href') || '') : '';
            var hdCleanTxt = (hd.textContent || '').replace(/\b(afficher\s+tout|voir\s+tout|show\s+all|see\s+all)\b/gi, '').trim();
            if (isCategoryBlocked(hdCleanTxt, hdSlug)) {
                // Masque aussi les cartes éventuellement rattachées à cette étagère dédiée si elles n'avaient pas encore de lien catégorie
                if (!containerHasVisibleCategoryCards(hd.parentElement || hd)) {
                    hideEmptyCategoryShelf(hd, mainEl);
                }
            }
        }

        // C. Inspecte chaque rangée contenant des cartes masquées :
        //    - 0 carte visible restante -> masque toute l'étagère (titre + « Afficher tout > »)
        //    - >= 1 carte visible restante -> plafonne la largeur (flex-grow: 0) à sa taille normale d'origine (1/N)
        var hiddenCards = mainEl.querySelectorAll('.tp9-blocked-category-hidden');
        var affectedRows = new Set();
        for (var hc = 0; hc < hiddenCards.length; hc++) {
            var hCard = hiddenCards[hc];
            if (!hCard || (hCard.classList && hCard.classList.contains('featured-content-carousel'))) continue;
            var rowParent = hCard.parentElement;
            if (rowParent && rowParent !== mainEl && rowParent !== document.body) {
                affectedRows.add(rowParent);
            }
        }

        // Nettoie les rangées anciennement plafonnées qui n'ont plus aucune carte masquée
        var prevCappedRows = mainEl.querySelectorAll('.tp9-row-capped-cards, .tp9-grid-capped-cards');
        for (var pr = 0; pr < prevCappedRows.length; pr++) {
            if (!affectedRows.has(prevCappedRows[pr])) {
                clearRowCardCapStyle(prevCappedRows[pr]);
            }
        }

        affectedRows.forEach(function (rowEl) {
            if (!rowEl || !rowEl.children) return;
            var hiddenCount = 0;
            var visibleCount = 0;
            var sampleCard = null;
            var isBoxArtRow = false;
            var containsShelfSectionChild = false;

            for (var k = 0; k < rowEl.children.length; k++) {
                var ch = rowEl.children[k];
                if (!ch || ch.nodeType !== 1) continue;
                var chCls = typeof ch.className === 'string' ? ch.className : '';
                if (chCls.indexOf('tw-tower__placeholder') !== -1 || chCls.indexOf('ScTowerPlaceholder') !== -1) {
                    continue;
                }
                var chTag = ch.tagName;
                if (chTag === 'H1' || chTag === 'H2' || chTag === 'H3' || chTag === 'HEADER') {
                    containsShelfSectionChild = true;
                    continue;
                }
                if (countShelfHeadingsOutsideCards(ch) > 0) {
                    containsShelfSectionChild = true;
                    continue;
                }

                if (ch.classList && ch.classList.contains('tp9-blocked-category-hidden')) {
                    hiddenCount++;
                    if (!sampleCard) sampleCard = ch;
                } else if (elementContainsCardVisual(ch) || (ch.querySelector && ch.querySelector('a[href]'))) {
                    visibleCount++;
                    sampleCard = ch;
                }
            }

            if (visibleCount === 0 && hiddenCount > 0) {
                clearRowCardCapStyle(rowEl);
                if (!containsShelfSectionChild || countShelfHeadingsOutsideCards(rowEl) <= 1) {
                    hideEmptyCategoryShelf(rowEl, mainEl);
                }
                return;
            }

            if (containsShelfSectionChild) {
                clearRowCardCapStyle(rowEl);
                return;
            }

            if (sampleCard) {
                var sCls = typeof sampleCard.className === 'string' ? sampleCard.className : '';
                if (
                    sCls.indexOf('box-art') !== -1 ||
                    (sampleCard.querySelector && sampleCard.querySelector('[class*="box-art"], [data-a-target*="box-art"]'))
                ) {
                    isBoxArtRow = true;
                }
            }

            if (visibleCount >= 1 && hiddenCount >= 1) {
                var totalCards = visibleCount + hiddenCount;
                var layoutHost = rowEl;
                var cs = (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function')
                    ? window.getComputedStyle(layoutHost)
                    : null;
                if (cs && cs.display === 'contents' && layoutHost.parentElement && layoutHost.parentElement !== mainEl) {
                    layoutHost = layoutHost.parentElement;
                    cs = window.getComputedStyle(layoutHost);
                }
                var disp = cs ? String(cs.display || '').toLowerCase() : '';
                var flexDir = cs ? String(cs.flexDirection || '').toLowerCase() : '';
                var isHorizontalFlexRow = (disp.indexOf('flex') !== -1 && flexDir.indexOf('column') !== 0);
                var isGridContainer = (disp.indexOf('grid') !== -1);
                // Ne plafonne JAMAIS un conteneur vertical (flex-direction: column) ni un bloc standard !
                if (!isHorizontalFlexRow && !isGridContainer) {
                    clearRowCardCapStyle(rowEl);
                    if (layoutHost !== rowEl) clearRowCardCapStyle(layoutHost);
                    return;
                }

                var rowRect = layoutHost.getBoundingClientRect ? layoutHost.getBoundingClientRect() : { width: 0 };
                var rowW = rowRect.width || 0;
                var flexWrap = cs ? (cs.flexWrap || '') : '';
                var gapPx = cs ? (parseFloat(cs.columnGap || cs.gap) || 0) : 0;
                var minSlotPx = isBoxArtRow ? 145 : 250;
                var maxSingleRowSlots = isBoxArtRow ? 9 : 6;
                var cols = 4;

                if (flexWrap === 'nowrap' && totalCards >= 2) {
                    cols = totalCards;
                } else if (totalCards >= 2 && totalCards <= maxSingleRowSlots && (rowW <= 0 || (rowW / totalCards) >= minSlotPx)) {
                    cols = totalCards;
                } else {
                    var basisPx = 0;
                    if (sampleCard && typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
                        var cardCs = window.getComputedStyle(sampleCard);
                        var fb = cardCs ? (cardCs.flexBasis || '') : '';
                        if (fb && fb.indexOf('px') !== -1) {
                            basisPx = parseFloat(fb) || 0;
                        }
                    }
                    if (basisPx >= 120 && rowW > basisPx) {
                        cols = Math.max(2, Math.floor((rowW + gapPx) / (basisPx + gapPx)));
                    } else if (isBoxArtRow) {
                        cols = rowW >= 1600 ? 8 : (rowW >= 1280 ? 6 : (rowW >= 900 ? 5 : 4));
                    } else {
                        cols = rowW >= 1850 ? 5 : (rowW >= 1280 ? 4 : (rowW >= 880 ? 3 : 2));
                    }
                }

                // Plancher minimal selon la largeur réelle de la rangée : empêche tout stream géant (50 % / 100 %)
                // même si Twitch n'a renvoyé que 2 ou 3 cartes dans une étagère sur grand écran !
                var naturalMinCols = isBoxArtRow
                    ? (rowW >= 1600 ? 8 : (rowW >= 1250 ? 6 : (rowW >= 900 ? 5 : 4)))
                    : (rowW >= 1850 ? 5 : (rowW >= 1250 ? 4 : (rowW >= 880 ? 3 : 2)));
                if (rowW > 0 && cols < naturalMinCols) {
                    cols = naturalMinCols;
                }

                // Garde-fou maximal : ne jamais écraser des cartes de live sous ~240px de large (ou > 6 colonnes)
                var hardMaxCols = isBoxArtRow ? 10 : 6;
                if (rowW > 0) {
                    var fitMaxCols = Math.max(2, Math.floor((rowW + gapPx) / ((isBoxArtRow ? 140 : 240) + gapPx)));
                    hardMaxCols = Math.min(hardMaxCols, fitMaxCols);
                }
                cols = Math.max(2, Math.min(cols, hardMaxCols));

                var slotWidthExpr = gapPx > 0.5
                    ? ('calc((100% - ' + ((cols - 1) * gapPx).toFixed(1) + 'px) / ' + cols + ')')
                    : ((100 / cols).toFixed(4) + '%');

                if (isGridContainer) {
                    clearRowCardCapStyle(rowEl);
                    if (layoutHost.style && typeof layoutHost.style.setProperty === 'function') {
                        layoutHost.classList.add('tp9-grid-capped-cards');
                        layoutHost.style.setProperty('grid-template-columns', 'repeat(' + cols + ', minmax(0, 1fr))', 'important');
                        layoutHost.__tp9GridCapped = true;
                    }
                } else {
                    rowEl.classList.add('tp9-row-capped-cards');
                    if (layoutHost !== rowEl && layoutHost.classList) {
                        layoutHost.classList.add('tp9-flex-host-start');
                    }
                    if (rowEl.style && typeof rowEl.style.setProperty === 'function') {
                        rowEl.style.setProperty('--tp9-card-slot-w', slotWidthExpr);
                    }
                }
                bttvHadBlockedCatMarks = true;
            }
        });

        // D. Filet de sécurité final contre toute barre « Afficher tout > » / « Afficher plus » orpheline
        //    (par ex. restée juste sous une étagère masquée ou pointant vers une catégorie bloquée)
        var actionLinksAndBtns = mainEl.querySelectorAll('a[href], button');
        for (var al = 0; al < actionLinksAndBtns.length; al++) {
            var actEl = actionLinksAndBtns[al];
            if (!actEl || (actEl.closest && actEl.closest('.tp9-blocked-category-hidden, .tp9-blocked-shelf-hidden, article, [class*="preview-card"], [data-a-target*="preview-card"]'))) {
                continue;
            }
            var actLabel = ((actEl.textContent || '') + ' ' + (actEl.getAttribute('aria-label') || '')).trim();
            if (!SHELF_DIVIDER_ACTION_RE.test(actLabel)) continue;

            // Trouve la barre de séparation englobante de ce bouton/lien « Afficher tout > »
            var dividerBar = actEl;
            var dGuard = 0;
            while (
                dividerBar.parentElement &&
                dividerBar.parentElement !== mainEl &&
                dividerBar.parentElement !== document.body &&
                isShelfDividerElement(dividerBar.parentElement) &&
                dGuard++ < 8
            ) {
                dividerBar = dividerBar.parentElement;
            }
            if (!isShelfDividerElement(dividerBar)) continue;

            var actHref = actEl.getAttribute('href') || '';
            var actSlug = extractCategorySlugFromHref(actHref);
            var strippedActName = actLabel
                .replace(/\b(afficher\s+tout|afficher\s+toutes|afficher\s+plus|voir\s+tout|voir\s+plus|show\s+all|show\s+more|see\s+all|view\s+all|pour|les\s+chaînes|de|for|channels)\b/gi, '')
                .replace(/[>\u203a\u25bc\u25be\u2304:·-]+/g, ' ')
                .trim();

            var directlyBlockedDivider = isCategoryBlocked(strippedActName, actSlug);

            // Ou bien l'étagère/rangée immédiatement au-dessus de cette barre vient d'être masquée (.tp9-blocked-shelf-hidden)
            var prevSibCheck = dividerBar.previousElementSibling;
            var hadHiddenPrevShelf = Boolean(
                prevSibCheck &&
                prevSibCheck.classList &&
                prevSibCheck.classList.contains('tp9-blocked-shelf-hidden')
            );

            if (directlyBlockedDivider || hadHiddenPrevShelf) {
                dividerBar.classList.add('tp9-blocked-shelf-hidden');
                bttvHadBlockedCatMarks = true;
            }
        }
    }

    function sweepBlockedCategories() {
        if (typeof document === 'undefined' || !document.querySelectorAll) return;
        var active = Boolean(
            !scriptIsOff() &&
            pageConfig.hideCategories !== false &&
            (bttvBlockedCatNormSet.size > 0 || bttvBlockedCatSlugSet.size > 0)
        );
        if (!active) {
            clearAllBlockedCategoryDomMarks();
            return;
        }

        // 1. Barre latérale gauche (Chaînes suivies + Chaînes recommandées + Regardent aussi, mode déplié ou icônes)
        var sideNav = document.querySelector('[data-a-target="side-nav-bar"], #side-nav, .side-nav, nav[aria-label*="latérale" i], nav[aria-label*="Side" i]');
        if (sideNav) {
            var rawSideNodes = sideNav.querySelectorAll(
                '.side-nav-card, ' +
                '[data-test-selector="followed-channel"], ' +
                '[data-a-target="side-nav-card"], ' +
                'a.side-nav-card__link'
            );
            var seenSideCards = new Set();
            for (var i = 0; i < rawSideNodes.length; i++) {
                var node = rawSideNodes[i];
                var card = (node.closest && node.closest('.side-nav-card, [data-test-selector="followed-channel"]')) || node;
                if (seenSideCards.has(card)) continue;
                seenSideCards.add(card);

                var blockedSide = isSidebarCardBlockedByCategory(card);
                var pCard = card.parentElement;
                var pCardCls = (pCard && typeof pCard.className === 'string') ? pCard.className : '';
                var wrap = (
                    pCard &&
                    pCard !== sideNav &&
                    pCard.children &&
                    pCard.children.length === 1 &&
                    (
                        pCardCls.indexOf('tw-transition') !== -1 ||
                        pCardCls.indexOf('ScTransition') !== -1 ||
                        (pCard.getAttribute && pCard.getAttribute('role') === 'listitem')
                    )
                ) ? pCard : card;

                if (blockedSide) bttvHadBlockedCatMarks = true;
                card.classList.toggle('tp9-blocked-category-hidden', blockedSide);
                if (wrap !== card) {
                    wrap.classList.toggle('tp9-blocked-category-hidden', blockedSide);
                } else if (!blockedSide && pCard && pCard.classList) {
                    pCard.classList.remove('tp9-blocked-category-hidden');
                }
                if (blockedSide && bttvSidebarHoverLogin) {
                    var linkEl = (card.getAttribute && card.getAttribute('href')) ? card : (card.querySelector && card.querySelector('a[href]'));
                    var hrefVal = linkEl ? (linkEl.getAttribute('href') || '') : '';
                    if (hrefVal.toLowerCase() === '/' + bttvSidebarHoverLogin) {
                        hideSidebarLivePreview();
                    }
                }
            }
        }

        // 2. Contenu principal (Parcourir /directory, Accueil /, Recherche /search, Suivis /directory/following)
        var mainEl = document.querySelector('main');
        if (!mainEl) return;

        // Réévalue d'abord les cartes déjà masquées au cas où la catégorie d'un streamer a changé
        if (bttvHadBlockedCatMarks) {
            var prevMain = mainEl.querySelectorAll('.tp9-blocked-category-hidden');
            for (var pm = 0; pm < prevMain.length; pm++) {
                var markedEl = prevMain[pm];
                if (markedEl.classList && markedEl.classList.contains('featured-content-carousel')) continue;
                var subLinks = markedEl.querySelectorAll(
                    '[data-a-target="preview-card-game-link"], [data-a-target="tw-card-title"], a[href*="/directory/category/"], a[href*="/directory/game/"]'
                );
                var stillBlocked = false;
                for (var sl = 0; sl < subLinks.length; sl++) {
                    var slEl = subLinks[sl];
                    var slSlug = extractCategorySlugFromHref(slEl.getAttribute('href') || '');
                    var slTxt = (slEl.textContent || '').trim();
                    if (isCategoryBlocked(slTxt, slSlug)) {
                        stillBlocked = true;
                        break;
                    }
                }
                if (!stillBlocked) {
                    markedEl.classList.remove('tp9-blocked-category-hidden');
                }
            }
        }

        var catLinks = mainEl.querySelectorAll(
            '[data-a-target="preview-card-game-link"], [data-a-target="tw-card-title"], a[href*="/directory/category/"], a[href*="/directory/game/"]'
        );
        for (var c = 0; c < catLinks.length; c++) {
            var cl = catLinks[c];
            if (cl.closest && cl.closest('.tp9-blocked-category-hidden, .featured-content-carousel, .channel-info-content')) continue;
            var href = cl.getAttribute('href') || '';
            var slug = extractCategorySlugFromHref(href);
            var txt = (cl.textContent || '').trim();
            if (!isCategoryBlocked(txt, slug)) continue;
            var cardWrap = findHideableCategoryCardWrapper(cl, mainEl);
            if (cardWrap) {
                cardWrap.classList.add('tp9-blocked-category-hidden');
                bttvHadBlockedCatMarks = true;
            }
        }

        // 2b. Masque les étagères devenues entièrement vides (ex: « GTA6 » + « Afficher tout > »)
        //     et empêche les cartes restantes de s'étirer en 50 % / 100 % de largeur sur l'accueil
        syncMainShelvesAndCardRowWidths(mainEl);

        // 3. Carrousel principal en haut de la page d'accueil ('/') : coupe le son et passe au stream suivant si la catégorie est masquée
        var pathNow = (typeof location !== 'undefined' && location.pathname) || '';
        if (pathNow === '/' || pathNow === '') {
            var heroCarousel = mainEl.querySelector('.featured-content-carousel, [data-a-target="featured-content-carousel"]');
            if (heroCarousel && !heroCarousel.classList.contains('tp9-blocked-category-hidden')) {
                var heroCatLinks = heroCarousel.querySelectorAll('a[href*="/directory/category/"], a[href*="/directory/game/"], [data-a-target="player-info-game-name"]');
                var heroBlocked = false;
                for (var h = 0; h < heroCatLinks.length; h++) {
                    var hl = heroCatLinks[h];
                    var hSlug = extractCategorySlugFromHref(hl.getAttribute('href') || '');
                    var hTxt = (hl.textContent || '').trim();
                    if (isCategoryBlocked(hTxt, hSlug)) {
                        heroBlocked = true;
                        break;
                    }
                }
                if (heroBlocked) {
                    var heroVids = heroCarousel.querySelectorAll('video');
                    for (var hv = 0; hv < heroVids.length; hv++) {
                        try {
                            heroVids[hv].muted = true;
                            if (!heroVids[hv].paused) heroVids[hv].pause();
                        } catch (e) {}
                    }
                    var nowTs = Date.now();
                    if (bttvCarouselSkipCount < 6 && (nowTs - bttvCarouselLastSkipAt) > 1400) {
                        var nextBtn = heroCarousel.querySelector(
                            '[data-a-target="carousel-nav-next"], button[aria-label*="Suivant" i], button[aria-label*="Next" i]'
                        );
                        if (nextBtn) {
                            bttvCarouselLastSkipAt = nowTs;
                            bttvCarouselSkipCount++;
                            try { nextBtn.click(); } catch (e2) {}
                        } else {
                            heroCarousel.classList.add('tp9-blocked-category-hidden');
                            bttvHadBlockedCatMarks = true;
                        }
                    } else if (bttvCarouselSkipCount >= 6) {
                        heroCarousel.classList.add('tp9-blocked-category-hidden');
                        bttvHadBlockedCatMarks = true;
                    }
                }
            }
        } else {
            bttvCarouselSkipCount = 0;
        }
    }

    function syncBlockedCategoriesState() {
        rebuildBlockedCategoryIndex();
        syncBlockedCategoriesStyleSheet();
        if (document && document.body) {
            document.body.classList.toggle(
                'tp9-hide-categories',
                !scriptIsOff() && pageConfig.hideCategories !== false && (bttvBlockedCatNormSet.size > 0 || bttvBlockedCatSlugSet.size > 0)
            );
        }
        sweepBlockedCategories();
    }

    function expandFollowedSidebarStep() {
        var sideNav = document.querySelector('[data-a-target="side-nav-bar"], .side-nav, #side-nav');
        if (!sideNav) return false;

        var cards = getFollowedSectionCards(sideNav);
        var cardCount = cards.length;

        // Si l'utilisateur masque les chaînes hors ligne et qu'au moins une chaîne hors ligne
        // est déjà chargée dans la liste (Twitch trie toujours les lives en premier),
        // inutile de continuer à cliquer sur « Afficher plus » pour charger d'autres chaînes hors ligne.
        if (pageConfig.hideOfflineChannels && cardCount > 0) {
            for (var cIdx = 0; cIdx < cardCount; cIdx++) {
                if (isSidebarCardOffline(cards[cIdx])) {
                    bttvSidebarStagnantCount = 0;
                    sweepOfflineSidebarChannels();
                    sweepSidebarRedundantShowMoreButtons();
                    return false;
                }
            }
        }

        var btn = findSidebarShowMoreOrLessButton(false);
        if (!btn) {
            bttvSidebarStagnantCount = 0;
            return false;
        }

        if (cardCount > 0 && cardCount === bttvSidebarLastCardCount) {
            bttvSidebarStagnantCount++;
            if (bttvSidebarStagnantCount > 3) {
                return false;
            }
        } else {
            bttvSidebarLastCardCount = cardCount;
            bttvSidebarStagnantCount = 0;
        }

        try {
            btn.click();
        } catch (e) {}
        return true;
    }

    function handleExpandSidebarToggle(enabled) {
        if (bttvSidebarExpandTimer) {
            clearInterval(bttvSidebarExpandTimer);
            bttvSidebarExpandTimer = null;
        }
        bttvSidebarLastCardCount = 0;
        bttvSidebarStagnantCount = 0;

        if (enabled) {
            // Si la barre latérale gauche est repliée en mode icônes (hors mode cinéma), l'ouvre d'abord
            var sideNav = document.querySelector('[data-a-target="side-nav-bar"], .side-nav, #side-nav');
            if (sideNav && !isTheatreMode() && sideNav.getBoundingClientRect().width < 80) {
                var expandArrow = document.querySelector('[data-a-target="side-nav-arrow"]');
                if (expandArrow) {
                    try { expandArrow.click(); } catch (e) {}
                }
            }
            var steps = 0;
            bttvSidebarExpandTimer = setInterval(function () {
                steps++;
                var clicked = expandFollowedSidebarStep();
                if (!clicked || steps >= 30 || !pageConfig.autoExpandSidebar) {
                    clearInterval(bttvSidebarExpandTimer);
                    bttvSidebarExpandTimer = null;
                }
            }, 90);
        } else {
            // Replie la liste avec « Afficher moins » quand on désactive l'option
            var foldSteps = 0;
            bttvSidebarExpandTimer = setInterval(function () {
                foldSteps++;
                var lessBtn = findSidebarShowMoreOrLessButton(true);
                if (!lessBtn || foldSteps >= 30 || pageConfig.autoExpandSidebar) {
                    clearInterval(bttvSidebarExpandTimer);
                    bttvSidebarExpandTimer = null;
                    return;
                }
                try {
                    lessBtn.click();
                } catch (e) {}
            }, 80);
        }
    }

    function onBttvChannelChange(channel) {
        bttvLastSpamNorm = '';
        bttvLastSpamEl = null;
        bttvLastSpamCount = 1;
        bttvSlowChatTokens = 1.6;
        bttvSlowChatLastRefillAt = 0;
        bttvServerAvailableClaimId = null;
        bttvLastGqlPointsPollAt = 0;
        resetBttvChatThreadHistory();
        loadBttvChannelEmotes(channel);
    }

    function initBttvEngine() {
        installAnonChatWebSocketHook();
        loadBttvGlobalEmotes();
        var ch = getTestChannel();
        if (ch) {
            loadBttvChannelEmotes(ch);
            setTimeout(function () {
                scheduleVolumeRestore(ch, 2500);
            }, 600);
        }
        setupBttvHoverAndChatListeners();
    }

    var uiInitialized = false;

    function initUI() {
        if (uiInitialized) {
            return;
        }
        if (!document.body || !document.head) {
            setTimeout(initUI, 25);

            return;
        }
        uiInitialized = true;

        // Cet onglet a été ouvert uniquement pour afficher le
        // dashboard (bouton "📊 Dashboard" du popup) : on l'affiche
        // direct, pas besoin du bouton flottant / auto-test proxy.
        if (isDashboardOnlyTab) {
            lockDashboardTabIdentity();

            showStatsDashboard();

            startAutoBackup();

            return;
        }

        lastKnownChannel = getTestChannel();

        dvrInjectIconCSS();
        applyTwitchUIClasses();
        startTwitchUIHider();
        initBttvEngine();
        expVodInstallRaidSyncHook();
        expVodInstallHudIdleListeners();
        expVodInstallHoverPrefetch();

        createPlayerButton();

        setupMenuShortcut();

        // Rafale rapide au démarrage pour accrocher immédiatement les boutons
        // (Bouclier, Émotes, Capture, PiP) dès la 1re frame où React les monte
        [80, 200, 400, 750, 1200, 2000].forEach(function (delayMs) {
            setTimeout(positionPlayerUI, delayMs);
        });

        // Applique tout de suite le badge si une mise à jour était
        // déjà connue depuis un check précédent (avant même le
        // premier fetch de cette session).
        updateUpdateUI();

        // Lancement du test auto après 3 secondes
        // (laisse le temps à la page de charger)
        setTimeout(function () {
            autoTestOnLoad();
        }, 3000);

        // Vérification de mise à jour : toujours forcée à chaque
        // chargement/refresh de page (l'utilisateur veut être fixé
        // immédiatement, pas attendre le cooldown d'1h), puis on
        // relance le check périodiquement (celui-ci respecte le
        // cooldown) pour couvrir les sessions qui restent ouvertes
        // longtemps sans reload.
        checkForScriptUpdate(true);

        setInterval(
            function () {
                checkForScriptUpdate();
            },
            UPDATE_CHECK_INTERVAL_MS
        );

        // Le chat Twitch déclenche des dizaines de mutations DOM
        // par seconde sur document.body : on throttle l'appel à
        // positionPlayerUI() pour éviter de le relancer en boucle
        // (les mutations de chat n'affectent quasiment jamais la
        // position réelle du bouton, un léger délai ne se voit pas).
        var positionUIThrottleTimer = null;
        var positionUILastRun = 0;
        var POSITION_UI_THROTTLE_MS = 300;

        function throttledPositionPlayerUI() {
            var now = Date.now();
            var elapsed = now - positionUILastRun;

            if (elapsed >= POSITION_UI_THROTTLE_MS) {
                positionUILastRun = now;
                positionPlayerUI();
                return;
            }

            if (positionUIThrottleTimer) {
                return;
            }

            positionUIThrottleTimer = setTimeout(
                function () {
                    positionUIThrottleTimer = null;
                    positionUILastRun = Date.now();
                    positionPlayerUI();
                },
                POSITION_UI_THROTTLE_MS - elapsed
            );
        }

        // Pour scroll/resize, la position DOIT suivre en temps réel
        // (le bouton est en position: fixed et doit rester collé au
        // bouton Follow pendant le scroll) : on cale l'appel sur
        // requestAnimationFrame plutôt que sur un délai fixe, pour
        // rester fluide (~60fps) tout en évitant les appels
        // redondants si plusieurs events arrivent avant la frame.
        var positionUIRafPending = false;

        function rafPositionPlayerUI() {
            if (positionUIRafPending) {
                return;
            }

            positionUIRafPending = true;

            requestAnimationFrame(function () {
                positionUIRafPending = false;
                positionPlayerUI();
            });
        }

        // Boucle unique à 1 seconde : regroupe les timers qui tournaient
        // séparément chaque seconde (chien de garde, détection pub, spy,
        // fin de stream, mesure de temps de visionnage, pause native et BTTV).
        var ONE_SECOND_TICKS = [
            watchdogTick,
            detectTwitchAdOverlay,
            adCleanWatchTick,
            twitchSpyTick,
            diagTwitchVideoTick,
            streamEndTick,
            trackBandwidthAndWatchTime,
            watchNativeTwitchPause,
            audioNormScan,
            spLiveEdgeKeepUpTick,
            expVodTick,
            bttvOneSecondTick
        ];
        setInterval(function () {
            for (var i = 0; i < ONE_SECOND_TICKS.length; i++) {
                try {
                    ONE_SECOND_TICKS[i]();
                } catch (e) {}
            }
        }, BANDWIDTH_TICK_MS);

        setInterval(sansProxyBufferTick, 600);

        var observer = new MutationObserver(function (records) {
            // Un message de tchat ne déplace pas le bouton.
            if (mutationsOnlyInChat(records)) {
                return;
            }
            throttledPositionPlayerUI();
        });

        observer.observe(document.body, {
            childList: true,
            subtree: true
        });

        window.addEventListener('resize', rafPositionPlayerUI);
        window.addEventListener('scroll', rafPositionPlayerUI, true);

        setInterval(positionPlayerUI, 1500);

        // Re-test périodique en arrière-plan : autoTestOnLoad()
        // gère déjà lui-même le cooldown via "Re-test auto",
        // on l'appelle juste régulièrement pour qu'il puisse
        // se déclencher sans changement de chaîne ni refresh.
        setInterval(function () {
            autoTestOnLoad();
        }, 60 * 1000);

        startAutoBackup();
    }

    // Arme immédiatement le rideau anti-direct à document-start (0 ms)
    // si Bloqueur de pub (Experimental) est actif sur une chaîne live.
    expVodInitEarlyStartupGate();

    // Démarre l'injection UI dès que document.body existe (souvent ~1s avant DOMContentLoaded sur Twitch)
    initUI();
    if (document.readyState === 'loading') {
        document.addEventListener(
            'DOMContentLoaded',
            initUI,
            {
                once: true
            }
        );
    }

    console.log('[TwitchProxy] ===== HOOK INSTALLE =====');
})();
