    // ============================================================
    // DASHBOARD
    // ============================================================

    var dashboard = null;
    var dashboardButton = null;
    var dashboardVisible = false;

    var activeDashboardTab = 'flux';

    function switchDashboardTab(tabId) {
        if (!dashboard) return;
        activeDashboardTab = tabId || 'flux';
        var searchInput = dashboard.querySelector('.tp9-opt-search');
        if (searchInput && searchInput.value) {
            searchInput.value = '';
            filterDashboardOptions('');
        }
        dashboard.querySelectorAll('.tp9-rail-btn').forEach(function (btn) {
            btn.classList.toggle('tp9-rail-active', btn.getAttribute('data-tab') === activeDashboardTab);
        });
        dashboard.querySelectorAll('.tp9-tab-pane').forEach(function (pane) {
            pane.classList.toggle('tp9-pane-active', pane.getAttribute('data-pane') === activeDashboardTab);
        });
        var panesWrap = dashboard.querySelector('.tp9-panes');
        if (panesWrap) panesWrap.scrollTop = 0;
        if (activeDashboardTab === 'stats') {
            updateQuickStatsPane();
        }
    }

    var DASHBOARD_SEARCHABLE_ROW_SEL =
        '.tp9-toggle-row, .tp9-step-row, .tp9-select-grid, .tp9-lang-row, ' +
        '.tp9-data-actions, .tp9-vol-slider-wrap, .tp9-mode-switch, .tp9-kw-box';

    function filterDashboardOptions(rawQuery) {
        if (!dashboard) return;
        var q = (rawQuery || '').trim().toLowerCase();
        var mainScreen = dashboard.querySelector('.tp9-screen-main');
        if (!mainScreen) return;
        var panes = mainScreen.querySelectorAll('.tp9-tab-pane');
        if (!q) {
            mainScreen.classList.remove('tp9-searching-all');
            panes.forEach(function (pane) {
                pane.classList.toggle('tp9-pane-active', pane.getAttribute('data-pane') === activeDashboardTab);
                pane.querySelectorAll('.tp9-search-hidden').forEach(function (el) {
                    el.classList.remove('tp9-search-hidden');
                });
            });
            return;
        }
        mainScreen.classList.add('tp9-searching-all');
        panes.forEach(function (pane) {
            var hasMatch = false;
            pane.querySelectorAll('.tp9-bento-card').forEach(function (card) {
                var rows = card.querySelectorAll(DASHBOARD_SEARCHABLE_ROW_SEL);
                if (!rows.length) {
                    var matchCard = (card.textContent || '').toLowerCase().indexOf(q) !== -1;
                    card.classList.toggle('tp9-search-hidden', !matchCard);
                    if (matchCard) hasMatch = true;
                    return;
                }
                var headEl = card.querySelector('.tp9-bento-head');
                var headMatch = !!(headEl && (headEl.textContent || '').toLowerCase().indexOf(q) !== -1);
                var cardHasRow = false;
                rows.forEach(function (r) {
                    if (
                        r.style.display === 'none' ||
                        (dashboard.classList.contains('tp9-no-proxy') &&
                        (r.classList.contains('tp9-proxy-only') || r.classList.contains('tp9-proxy-ads-row')))
                    ) {
                        r.classList.add('tp9-search-hidden');
                        return;
                    }
                    var txt = (
                        (r.textContent || '') + ' ' +
                        (r.getAttribute('data-tp9-tip') || '') + ' ' +
                        (r.getAttribute('data-tp9-tip-sub') || '')
                    ).toLowerCase();
                    var m = headMatch || txt.indexOf(q) !== -1;
                    r.classList.toggle('tp9-search-hidden', !m);
                    if (m) cardHasRow = true;
                });
                card.classList.toggle('tp9-search-hidden', !cardHasRow);
                if (cardHasRow) hasMatch = true;
            });
            pane.classList.toggle('tp9-pane-active', hasMatch);
        });
    }

    function formatVolumePctLabel(level, withSpace) {
        var pct = Math.max(0, Math.round((level || 0) * 1000) / 10);
        var suffix = withSpace ? tt(' %', '%') : '%';
        if (pct > 0 && pct < 1) {
            return pct.toFixed(2) + suffix;
        }
        return Math.round(pct) + suffix;
    }

    function updateMenuVolumeUI(level, channel) {
        if (!dashboard) return;
        var ch = typeof getEffectiveVolumeChannel === 'function'
            ? getEffectiveVolumeChannel(channel)
            : (channel || getTestChannel() || '').toLowerCase();
        var saved = (typeof level === 'number') ? level : getSavedChannelVolume(ch);
        if (saved === null) {
            var v = findPlaybackVideo();
            if (v && !v.muted && v.volume > 0) {
                saved = v.volume;
            } else {
                var lsVol = parseFloat(localStorage.getItem('volume'));
                var lsMuted = localStorage.getItem('muted') === 'true';
                saved = lsMuted ? 0 : (Number.isFinite(lsVol) ? lsVol : 0.5);
            }
        }
        var maxPct = pageConfig.audioBoost ? 200 : 100;
        var pct = Math.max(0, Math.min(maxPct, Math.round(saved * 1000) / 10));
        var pctText = formatVolumePctLabel(pct / 100, false);
        var railCh = dashboard.querySelector('.tp9-rail-vol-ch');
        var railPct = dashboard.querySelector('.tp9-rail-vol-pct');
        if (railCh) railCh.textContent = ch || tt('Aucun stream', 'No stream');
        if (railPct) railPct.textContent = pctText;

        var labelEl = dashboard.querySelector('.tp9-vol-channel-label');
        if (labelEl) {
            labelEl.textContent = tt('Volume : ', 'Volume: ') + (ch || 'Twitch');
        }
        var badgeEl = dashboard.querySelector('.tp9-vol-badge');
        if (badgeEl) {
            badgeEl.textContent = pctText;
            badgeEl.classList.toggle('tp9-vol-boosted', pct > 100);
        }
        var sliderEl = dashboard.querySelector('.tp9-vol-slider');
        if (sliderEl) {
            sliderEl.max = String(maxPct);
            sliderEl.step = pct > 0 && pct < 1 ? '0.1' : '1';
            sliderEl.value = String(pct);
            var fillPct = Math.round((pct / maxPct) * 100);
            sliderEl.style.setProperty('--vol-fill', fillPct + '%');
        }
    }

    function updateQuickStatsPane() {
        if (!dashboard) return;
        try {
            var totals = (pageStats && pageStats.totals) || {};
            var wtEl = dashboard.querySelector('.tp9-quick-watchtime');
            var bwEl = dashboard.querySelector('.tp9-quick-bw');
            var adsEl = dashboard.querySelector('.tp9-quick-ads');
            var ptsEl = dashboard.querySelector('.tp9-quick-points');
            if (wtEl) wtEl.textContent = formatDuration(totals.watchTimeMsGlobal || 0);
            if (bwEl) bwEl.textContent = formatBytes(totals.bandwidthBytesGlobal || 0);
            if (adsEl) adsEl.textContent = String(totals.adPubsGlobal || totals.adsBlockedGlobal || 0);
            if (ptsEl) ptsEl.textContent = '+' + formatNumber(totals.channelPointsClaimed || 0);
            var ptsBadge = dashboard.querySelector('.tp9-points-badge');
            if (ptsBadge) {
                ptsBadge.textContent = '+' + formatNumber(totals.channelPointsClaimed || 0) + ' pts';
            }
        } catch (e) {}
    }

    function renderKeywordTags(type) {
        if (!dashboard) return;
        var isCat = type === 'cat';
        var isHl = type === 'hl';
        var listKey = isCat ? 'blockedCategories' : (isHl ? 'highlightWords' : 'blacklistWords');
        var container = dashboard.querySelector(isCat ? '.tp9-cat-tags' : (isHl ? '.tp9-hl-tags' : '.tp9-bl-tags'));
        if (!container) return;
        var words = Array.isArray(pageConfig[listKey]) ? pageConfig[listKey] : [];
        if (!words.length) {
            container.innerHTML = '<span class="tp9-tag-empty">' +
                (isCat ? tt('Aucune catégorie masquée', 'No hidden categories') : tt('Aucun mot configuré', 'No words configured')) +
            '</span>';
            return;
        }
        var tagCls = isCat ? 'tp9-kw-cat' : (isHl ? 'tp9-kw-hl' : 'tp9-kw-bl');
        container.innerHTML = words.map(function (w, idx) {
            return '<span class="tp9-kw-tag ' + tagCls + '" data-tp9-raw="1">' +
                escapeHTML(String(w)) +
                '<button type="button" class="tp9-kw-del" data-idx="' + idx + '" aria-label="' + tt('Supprimer', 'Delete') + '">×</button>' +
            '</span>';
        }).join('');
        container.querySelectorAll('.tp9-kw-del').forEach(function (btn) {
            btn.addEventListener('click', function (e) {
                e.stopPropagation();
                var idx = parseInt(btn.getAttribute('data-idx'), 10);
                if (Array.isArray(pageConfig[listKey]) && idx >= 0 && idx < pageConfig[listKey].length) {
                    var removed = pageConfig[listKey].splice(idx, 1)[0];
                    if (isCat && removed && pageConfig.blockedCategoryMeta && typeof normalizeCategoryKey === 'function') {
                        var normK = normalizeCategoryKey(removed);
                        if (normK && pageConfig.blockedCategoryMeta[normK]) {
                            delete pageConfig.blockedCategoryMeta[normK];
                        }
                    }
                    saveConfig(pageConfig);
                    broadcastConfig();
                    renderKeywordTags(type);
                    if (typeof syncBttvFeatures === 'function') syncBttvFeatures();
                }
            });
        });
    }

    function createDashboard() {
        if (dashboard) {
            return;
        }

        dashboard = document.createElement('div');

        dashboard.id = 'tp9-dashboard';

        dashboard.innerHTML = `
            <div class="tp9-header">
                <button class="tp9-settings-back tp9-icon-btn" type="button"
                    aria-label="Retour" data-tp9-tip="Retour">${tp9Icon(18, TP9_ICON_PATHS.back)}</button>

                <span class="tp9-screen-title"></span>

                <div class="tp9-brand">
                    <div class="tp9-brand-icon">
                        ${tp9Icon(15, TP9_ICON_PATHS.shield)}
                    </div>
                    <div class="tp9-brand-text">
                        <div class="tp9-title">Twitch Guard<span class="tp9-version">v${CURRENT_VERSION}</span></div>
                    </div>
                </div>

                <div class="tp9-search-box">
                    <span class="tp9-search-ico">${tp9Icon(13, TP9_ICON_PATHS.search)}</span>
                    <input type="text" class="tp9-opt-search" placeholder="Chercher une option…" autocomplete="off">
                </div>

                <div class="tp9-header-actions">
                    <button class="tp9-open-stats tp9-icon-btn" type="button"
                        aria-label="Ouvrir le dashboard" data-tp9-tip="Ouvrir le dashboard complet">${tp9Icon(16, TP9_ICON_PATHS.chart)}</button>
                    <button class="tp9-close tp9-icon-btn" type="button"
                        aria-label="Fermer">${tp9Icon(16, TP9_ICON_PATHS.close)}</button>
                </div>

                <div class="tp9-test-progress">
                    <div class="tp9-test-progress-fill"></div>
                </div>
            </div>

            <div class="tp9-update-banner" style="display:none;">
                <div class="tp9-update-text">
                    <div class="tp9-update-version"></div>
                    <button class="tp9-update-more" type="button">Voir les nouveautés</button>
                </div>
                <button class="tp9-update-btn" type="button">Mettre à jour</button>
            </div>

            <div class="tp9-backup-banner" style="display:none;"
                data-tp9-tip="Sauvegarde tes statistiques"
                data-tp9-tip-sub="Un nettoyage du navigateur les effacerait">
                <div class="tp9-update-text">
                    <div class="tp9-update-title">Sauvegarde tes statistiques</div>
                    <div class="tp9-update-version tp9-backup-text-sub"></div>
                </div>
                <button class="tp9-update-btn tp9-backup-btn-action" type="button">Sauvegarder</button>
            </div>

            <div class="tp9-content">
                <div class="tp9-screen tp9-screen-main tp9-unified-body">
                    <nav class="tp9-rail" aria-label="Catégories">
                        <button type="button" class="tp9-rail-btn tp9-rail-active" data-tab="flux">
                            <span class="tp9-rail-ico">${tp9Icon(15, TP9_ICON_PATHS.shield)}</span>
                            <span class="tp9-rail-lbl">Flux & Pubs</span>
                        </button>
                        <button type="button" class="tp9-rail-btn" data-tab="player">
                            <span class="tp9-rail-ico">${tp9Icon(15, TP9_ICON_PATHS.navPlayer)}</span>
                            <span class="tp9-rail-lbl">Lecteur & Son</span>
                        </button>
                        <button type="button" class="tp9-rail-btn" data-tab="emotes">
                            <span class="tp9-rail-ico">${tp9Icon(15, TP9_ICON_PATHS.navEmote)}</span>
                            <span class="tp9-rail-lbl">Émotes BTTV</span>
                            <span class="tp9-rail-pill">BTTV</span>
                        </button>
                        <button type="button" class="tp9-rail-btn" data-tab="chat">
                            <span class="tp9-rail-ico">${tp9Icon(15, TP9_ICON_PATHS.navChat)}</span>
                            <span class="tp9-rail-lbl">Tchat & Filtres</span>
                        </button>
                        <button type="button" class="tp9-rail-btn" data-tab="auto">
                            <span class="tp9-rail-ico">${tp9Icon(15, TP9_ICON_PATHS.navAuto)}</span>
                            <span class="tp9-rail-lbl">Auto & Épur.</span>
                        </button>
                        <button type="button" class="tp9-rail-btn" data-tab="stats">
                            <span class="tp9-rail-ico">${tp9Icon(15, TP9_ICON_PATHS.chart)}</span>
                            <span class="tp9-rail-lbl">Statistiques</span>
                        </button>
                        <button type="button" class="tp9-rail-btn" data-tab="sys">
                            <span class="tp9-rail-ico">${tp9Icon(15, TP9_ICON_PATHS.gear)}</span>
                            <span class="tp9-rail-lbl">Système</span>
                        </button>

                        <div class="tp9-rail-footer" data-tp9-tip="Volume mémorisé pour ce streamer" data-tp9-tip-sub="Clique pour régler le son de cette chaîne">
                            <div class="tp9-rail-vol-top">
                                <span class="tp9-rail-vol-dot"></span>
                                <span class="tp9-rail-vol-ch">Twitch</span>
                            </div>
                            <div class="tp9-rail-vol-sub">${tp9Icon(11, TP9_ICON_PATHS.speaker)} Son mémorisé <strong class="tp9-rail-vol-pct">100%</strong></div>
                        </div>
                    </nav>

                    <div class="tp9-panes">
                        <!-- ONGLET 1 : FLUX & PUBS -->
                        <div class="tp9-tab-pane tp9-pane-active" data-pane="flux">
                            <div class="tp9-bento-card tp9-bento-flush">
                                <div class="tp9-hero tp9-hero-idle">
                                    <span class="tp9-hero-dot"></span>
                                    <div class="tp9-hero-text">
                                        <div class="tp9-hero-value">En attente du flux…</div>
                                        <div class="tp9-hero-sub"></div>
                                    </div>
                                    <span class="tp9-hero-meta"></span>
                                </div>
                            </div>

                            <div class="tp9-bento-card tp9-block tp9-mode-block">
                                <div class="tp9-mode-switch" role="radiogroup" aria-label="Mode de lecture">
                                    <button type="button" class="tp9-mode-btn" data-mode="proxy" role="radio"
                                        data-tp9-tip="Mode Proxy"
                                        data-tp9-tip-sub="Le stream passe par des proxys situés dans un pays sans pub.">${tp9Icon(14, TP9_ICON_PATHS.globe)}<span>Proxy</span></button>
                                    <button type="button" class="tp9-mode-btn" data-mode="adblock" role="radio"
                                        data-tp9-tip="Mode Adblock"
                                        data-tp9-tip-sub="Twitch lu en direct, sans proxy. Pendant une pub, on passe sur un autre lecteur Twitch sans pub.">${tp9Icon(14, TP9_ICON_PATHS.shield)}<span>Adblock</span></button>
                                    <button type="button" class="tp9-mode-btn" data-mode="off" role="radio"
                                        data-tp9-tip="Désactivé"
                                        data-tp9-tip-sub="Aucun blocage de pub : Twitch fonctionne normalement. La page se recharge.">${tp9Icon(14, TP9_ICON_PATHS.power)}<span>Désactivé</span></button>
                                </div>

                                <label class="tp9-toggle-row tp9-proxy-ads-row tp9-proxy-only"
                                    data-tp9-tip="Proxy uniquement pour les pubs"
                                    data-tp9-tip-sub="Hors pub, lecture directe sur Twitch (qualité d'origine, 2K comprise) au lieu des proxys. Pendant une pub, un proxy prend le relais.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.proxyAds)}
                                        <span class="tp9-proxy-ads-text">Proxy uniquement pour les pubs</span>
                                        <span class="tp9-toggle-sub">2K/1080p direct hors pub · Proxy durant la pub</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-proxy-ads-only">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>

                                <div class="tp9-ab-modes" role="radiogroup" aria-label="Moteur Adblock">
                                    <button type="button" class="tp9-ab-mode-card" data-ab-mode="swap" role="radio" aria-checked="false"
                                        data-tp9-tip="Adblock (Swap)"
                                        data-tp9-tip-sub="Double lecteur sans pub pendant les coupures. Préserve le 1440p/HEVC ; peut descendre en 360p/480p durant la pub selon les flux disponibles.">
                                        <span class="tp9-ab-mode-icon">${tp9OptIcon(TP9_ICON_PATHS.proxyAds)}</span>
                                        <span class="tp9-ab-mode-body">
                                            <span class="tp9-ab-mode-title">Adblock (Swap)</span>
                                            <span class="tp9-ab-mode-desc">Qualité réduite possible (360p/480p) pendant les pubs · Compatible 1440p</span>
                                        </span>
                                        <span class="tp9-ab-radio" aria-hidden="true"></span>
                                    </button>
                                    <button type="button" class="tp9-ab-mode-card" data-ab-mode="swap_plus" role="radio" aria-checked="true"
                                        data-tp9-tip="Adblock (Swap+)"
                                        data-tp9-tip-sub="Session ombre anonyme avec flux unique reconstruit (H.264 1080p max, principal en embed avec repli site). Secours automatique sur Swap si l'ombre est indisponible.">
                                        <span class="tp9-ab-mode-icon">${tp9OptIcon(TP9_ICON_PATHS.shield)}</span>
                                        <span class="tp9-ab-mode-body">
                                            <span class="tp9-ab-mode-title">Adblock (Swap+)</span>
                                            <span class="tp9-ab-mode-desc">1080p pendant les pubs · Sans relance lecteur, fluide · 1440p incompatible</span>
                                        </span>
                                        <span class="tp9-ab-radio" aria-hidden="true"></span>
                                    </button>
                                    <button type="button" class="tp9-ab-mode-card" data-ab-mode="vod" role="radio" aria-checked="false"
                                        data-tp9-tip="Adblock (VOD)"
                                        data-tp9-tip-sub="Lit la VOD sans pub au plus près du direct (~30 s), synchronise le tchat et les raids, garde les Points/Drops actifs et bascule sur Swap s'il n'y a pas de VOD.">
                                        <span class="tp9-ab-mode-icon">${tp9OptIcon(TP9_ICON_PATHS.flask)}</span>
                                        <span class="tp9-ab-mode-body">
                                            <span class="tp9-ab-mode-title">Adblock (VOD)</span>
                                            <span class="tp9-ab-mode-desc">Aucune pub · Sans relance · Compatible 1440p · ~30 s de délai (tchat synchro)</span>
                                        </span>
                                        <span class="tp9-ab-radio" aria-hidden="true"></span>
                                    </button>
                                </div>

                                <label class="tp9-toggle-row tp9-exp-vod-chat-badge-row"
                                    data-tp9-tip="Afficher « Synchro tchat VOD »"
                                    data-tp9-tip-sub="Affiche la mention « Synchro tchat VOD » et le décalage exact (-XX s) en bas du tchat. La synchronisation du tchat reste active même si ce bandeau est caché.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.navChat)}
                                        <span class="tp9-exp-vod-chat-badge-text">Afficher « Synchro tchat VOD »</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-exp-vod-chat-badge">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>

                                <div class="tp9-off-card">
                                    <div class="tp9-off-title">Bloqueur de pub désactivé</div>
                                    <div class="tp9-off-text">Ni proxy ni Adblock : Twitch fonctionne comme sans le script. Choisis Proxy ou Adblock pour le réactiver.</div>
                                </div>

                                <div class="tp9-sans-proxy-card">
                                    <div class="tp9-sans-proxy-title">Bloqueur de pub actif</div>
                                    <div class="tp9-ab-stats">
                                        <div class="tp9-ab-stat"
                                            data-tp9-tip="Pubs bloquées sur ce stream"
                                            data-tp9-tip-sub="Depuis l'ouverture du stream. Dessous : les coupures.">
                                            <span class="tp9-ab-value tp9-ab-count">0</span>
                                            <span class="tp9-ab-label">sur ce stream</span>
                                            <span class="tp9-ab-sub tp9-ab-count-sub">0 coupure</span>
                                        </div>
                                        <div class="tp9-ab-stat"
                                            data-tp9-tip="Temps de pub évité"
                                            data-tp9-tip-sub="Durée cumulée des coupures pub bloquées sur ce stream.">
                                            <span class="tp9-ab-value tp9-ab-time">0 s</span>
                                            <span class="tp9-ab-label">de pub évitée</span>
                                            <span class="tp9-ab-sub">sur ce stream</span>
                                        </div>
                                        <div class="tp9-ab-stat"
                                            data-tp9-tip="Pubs bloquées sur cette chaîne"
                                            data-tp9-tip-sub="Depuis toujours, sur cette chaîne.">
                                            <span class="tp9-ab-value tp9-ab-total">0</span>
                                            <span class="tp9-ab-label">sur la chaîne</span>
                                            <span class="tp9-ab-sub tp9-ab-total-sub">0 coupure</span>
                                        </div>
                                    </div>
                                    <div class="tp9-ab-ratio"
                                        data-tp9-tip-info data-tp9-tip="Part de pub de cette chaîne"
                                        data-tp9-tip-sub="Temps de pub / temps regardé. Médaille après 30 min : 🏆 0 % · 🥇 &lt;3 % · 🥈 &lt;7 % · 🥉 &lt;12 % · 💩 ≥20 %">
                                        <div class="tp9-ab-ratio-line">
                                            <span class="tp9-ab-ratio-text">Le compte démarre avec la lecture</span>
                                            <span class="tp9-ab-ratio-medal"></span>
                                            <span class="tp9-ab-ratio-pct">—</span>
                                        </div>
                                        <div class="tp9-ab-ratio-bar"><span class="tp9-ab-ratio-fill"></span></div>
                                        <div class="tp9-ab-ratio-note"></div>
                                    </div>
                                    <div class="tp9-sans-proxy-notes">
                                        <div class="tp9-sans-proxy-note">Lecteur autoplay sans pub pendant les coupures</div>
                                        <div class="tp9-sans-proxy-note">Zéro blocage ni relance · recalage direct auto</div>
                                    </div>
                                </div>
                            </div>

                            <div class="tp9-bento-card tp9-block tp9-proxy-block tp9-proxy-only">
                                <div class="tp9-proxy-head">
                                    <span class="tp9-proxy-heading">
                                        <span class="tp9-proxy-heading-name">Proxys</span>
                                        <span class="tp9-proxy-count"></span>
                                    </span>
                                    <input
                                        type="text"
                                        class="tp9-proxy-search"
                                        placeholder="Rechercher un proxy…"
                                        aria-label="Rechercher un proxy…"
                                        autocomplete="off"
                                    >
                                    <button class="tp9-proxy-search-toggle tp9-icon-btn" type="button"
                                        aria-label="Rechercher un proxy…" data-tp9-tip="Rechercher un proxy…">${tp9Icon(15, TP9_ICON_PATHS.search)}</button>
                                    <button class="tp9-add-proxy tp9-icon-btn" type="button"
                                        aria-label="Ajouter un proxy" data-tp9-tip="Ajouter un proxy">${tp9Icon(16, TP9_ICON_PATHS.plus)}</button>
                                </div>
                                <div class="tp9-proxy-warning" style="display:none;"></div>
                                <div class="tp9-proxy-scroll">
                                    <div class="tp9-add-container"></div>
                                    <div class="tp9-proxy-list"></div>
                                </div>
                                <div class="tp9-actions tp9-main-actions">
                                    <button class="tp9-test tp9-proxy-only" type="button">
                                        <span class="tp9-btn-icon">${tp9Icon(15, TP9_ICON_PATHS.flask)}</span> Tester tous les proxys
                                    </button>
                                </div>
                            </div>
                        </div>

                        <!-- ONGLET 2 : LECTEUR & SON -->
                        <div class="tp9-tab-pane" data-pane="player">
                            <div class="tp9-bento-card">
                                <div class="tp9-bento-head">
                                    <span class="tp9-vol-channel-label">Volume du Streamer</span>
                                    <span class="tp9-vol-badge">100%</span>
                                </div>
                                <div class="tp9-vol-slider-wrap">
                                    <span class="tp9-vol-ico">${tp9Icon(15, TP9_ICON_PATHS.speaker)}</span>
                                    <input type="range" class="tp9-vol-slider" min="0" max="100" step="1" value="100">
                                </div>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Volume mémorisé par streamer"
                                    data-tp9-tip-sub="Chaque chaîne garde son propre volume et le restaure après chaque pub.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.userVol)}
                                        <span>Volume mémorisé par streamer</span>
                                        <span class="tp9-toggle-sub">Sauvegarde par chaîne + anti-reset pendant les pubs</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-per-streamer-vol">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                            </div>

                            <div class="tp9-bento-card">
                                <div class="tp9-bento-head">
                                    <span>Audio & Molette</span>
                                </div>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Boost Audio jusqu'à 200%"
                                    data-tp9-tip-sub="Amplifie les streams trop faibles via Web Audio GainNode.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.audioBoost)}
                                        <span>Boost Audio jusqu'à 200%</span>
                                        <span class="tp9-toggle-sub">Amplifie les streams faibles au-delà de 100%</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-audio-boost">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Normalisation du son"
                                    data-tp9-tip-sub="Compresseur multibande : remonte les voix basses et calme les cris.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.audioNorm)}
                                        <span>Compresseur & Normalisation</span>
                                        <span class="tp9-toggle-sub">Égalise les écarts entre chuchotements et cris</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-audio-norm">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Molette volume sur le lecteur"
                                    data-tp9-tip-sub="Bloque le défilement de la page quand la souris est sur la vidéo.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.mouseWheel)}
                                        <span>Molette volume sur le lecteur</span>
                                        <span class="tp9-toggle-sub">Réponse instantanée · Bloque le scroll sur la vidéo</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-wheel-lock">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <div class="tp9-step-row">
                                    <span class="tp9-step-lbl">${tp9OptIcon(TP9_ICON_PATHS.wheelStep)}<span>Pas de la molette</span></span>
                                    <div class="tp9-step-pills">
                                        <button type="button" class="tp9-wheel-step-btn" data-step="1">1%</button>
                                        <button type="button" class="tp9-wheel-step-btn" data-step="2">2%</button>
                                        <button type="button" class="tp9-wheel-step-btn" data-step="5">5%</button>
                                        <button type="button" class="tp9-wheel-step-btn" data-step="10">10%</button>
                                    </div>
                                </div>
                            </div>

                            <div class="tp9-bento-card">
                                <div class="tp9-bento-head">
                                    <span>Contrôles & Vidéo</span>
                                </div>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Lecteur custom (DVR)"
                                    data-tp9-tip-sub="Retour arrière sur le direct, ⟲30/⟳30, vitesse.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.dvr)}
                                        <span>Lecteur custom (DVR / Direct)</span>
                                        <span class="tp9-toggle-sub">Retour en arrière sur le live, sauts ±30s, vitesse</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-custom-player">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Qualité en arrière-plan"
                                    data-tp9-tip-sub="Garde la qualité maximale quand tu changes d'onglet.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.hdQuality)}
                                        <span>Qualité max en arrière-plan</span>
                                        <span class="tp9-toggle-sub">Empêche Twitch de baisser en 160p/480p</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-keep-quality">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Boutons Capture & PiP"
                                    data-tp9-tip-sub="Ajoute Capture PNG et Picture-in-Picture dans la barre du lecteur.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.cameraPip)}
                                        <span>Boutons Capture & PiP</span>
                                        <span class="tp9-toggle-sub">Capture d'écran PNG en 1 clic et lecteur flottant</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-player-tools">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Débloquer les VOD réservées aux abonnés"
                                    data-tp9-tip-sub="Débloque la lecture des VOD réservées aux abonnés directement via le CDN CloudFront (archives & temps forts).">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.vodUnlock)}
                                        <span>Débloquer les VOD réservées aux abonnés</span>
                                        <span class="tp9-toggle-sub">Lit les VOD sub-only sur /videos/ sans abonnement</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-vod-sub-bypass">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Récupérer l'audio coupé des VOD (DMCA)"
                                    data-tp9-tip-sub="Restaure les musiques coupées dans les VOD quand les segments originaux sont encore en cache, avec repères vert/rouge sur la barre.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.vodAudio)}
                                        <span>Récupérer l'audio coupé des VOD (DMCA)</span>
                                        <span class="tp9-toggle-sub">Restaure le son DMCA + repères vert/rouge sur la barre</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-vod-audio-recovery">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Exclure les lives de « Reprendre la lecture »"
                                    data-tp9-tip-sub="Empêche les lives regardés d'apparaître en VOD dans « Reprendre la lecture » (bloque le suivi pendant le live et nettoie l'historique Twitch sans toucher aux vraies VOD ouvertes sur /videos/).">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.vodHistoryOff)}
                                        <span>Exclure les lives de « Reprendre la lecture »</span>
                                        <span class="tp9-toggle-sub">Évite que les lives polluent « Reprendre la lecture » (PC, XtraPlus, mobile)</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-no-live-vod-resume">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                            </div>

                            <div class="tp9-bento-card">
                                <div class="tp9-bento-head">
                                    <span>Lecture Automatique</span>
                                </div>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Stopper l'autoplay de l'accueil"
                                    data-tp9-tip-sub="Empêche les vidéos de la page d'accueil de se lancer automatiquement.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.pauseCircle)}
                                        <span>Stopper l'autoplay de l'accueil</span>
                                        <span class="tp9-toggle-sub">Coupe la lecture auto des vidéos sur la page d'accueil</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-no-home-autoplay">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Stopper l'autoplay hors ligne"
                                    data-tp9-tip-sub="Empêche la vidéo de bienvenue ou le dernier stream de se lancer sur les chaînes hors ligne.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.autoplayOffline)}
                                        <span>Stopper l'autoplay des chaînes hors ligne</span>
                                        <span class="tp9-toggle-sub">Coupe la vidéo de bienvenue ou le dernier stream hors ligne</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-no-offline-autoplay">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Stopper l'autoplay des VOD"
                                    data-tp9-tip-sub="Empêche la lecture automatique des vidéos recommandées à la fin d'une VOD.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.autoplayVod)}
                                        <span>Stopper l'autoplay des VOD</span>
                                        <span class="tp9-toggle-sub">Coupe la lecture auto des vidéos recommandées sur les VOD</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-no-vod-autoplay">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                            </div>
                        </div>

                        <!-- ONGLET 3 : ÉMOTES BTTV / 7TV / FFZ -->
                        <div class="tp9-tab-pane" data-pane="emotes">
                            <div class="tp9-bento-card">
                                <div class="tp9-bento-head">
                                    <span>Sources d'Émotes</span>
                                    <span class="tp9-emotes-status-count tp9-badge-soft">BTTV · 7TV · FFZ</span>
                                </div>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Émotes BetterTTV (BTTV)"
                                    data-tp9-tip-sub="Affiche les émotes globales et de chaîne BetterTTV dans le tchat.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.navEmote)}
                                        <span>Émotes BetterTTV (BTTV)</span>
                                        <span class="tp9-toggle-sub">Émotes globales + chaîne (GIF & statiques)</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-bttv-emotes">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Émotes 7TV & FrankerFaceZ"
                                    data-tp9-tip-sub="Affiche aussi les émotes 7TV et FFZ globales et du streamer.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.emoteSparkles)}
                                        <span>Émotes 7TV & FrankerFaceZ (FFZ)</span>
                                        <span class="tp9-toggle-sub">Support complet des catalogues 7TV et FFZ</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-stv-emotes">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Émotes animées (GIF / WebP)"
                                    data-tp9-tip-sub="Active ou fige les émotes animées BTTV, 7TV et FFZ.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.emoteGif)}
                                        <span>Émotes animées (GIF / WebP)</span>
                                        <span class="tp9-toggle-sub">Affiche les animations ou les fige sur la 1re image</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-gif-emotes">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Émotes superposées (Zero-Width)"
                                    data-tp9-tip-sub="Superpose les chapeaux, lunettes, neige et effets 7TV/BTTV sur l'émote précédente.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.emoteLayers)}
                                        <span>Émotes superposées (Zero-Width)</span>
                                        <span class="tp9-toggle-sub">Empile les effets 7TV/BTTV sur l'émote précédente</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-zw-emotes">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                            </div>

                            <div class="tp9-bento-card">
                                <div class="tp9-bento-head">
                                    <span>Menu & Confort d'Émotes</span>
                                </div>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Bouton Menu d'Émotes BTTV"
                                    data-tp9-tip-sub="Remplace le bouton natif par un sélecteur complet avec favoris et recherche.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.emoteGrid)}
                                        <span>Bouton Menu d'Émotes dans le tchat</span>
                                        <span class="tp9-toggle-sub">Sélecteur complet avec recherche et favoris ⭐</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-emote-menu">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Auto-complétion Tab"
                                    data-tp9-tip-sub="Appuie sur Tab dans le tchat pour compléter les émotes.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.tabKey)}
                                        <span>Auto-complétion avec la touche Tab</span>
                                        <span class="tp9-toggle-sub">Complète rapidement le nom d'une émote avec Tab</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-tab-complete">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Menu flottant :émote"
                                    data-tp9-tip-sub="Ouvre une liste visuelle d'émotes dès que tu tapes : suivi de 2 lettres.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.colonPopup)}
                                        <span>Menu flottant :émote à la saisie</span>
                                        <span class="tp9-toggle-sub">Suggestions visuelles dès que tu tapes :code</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-colon-ac">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Aperçu géant au survol"
                                    data-tp9-tip-sub="Affiche l'émote en grand avec son nom et sa provenance au survol.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.zoomIn)}
                                        <span>Aperçu géant au survol</span>
                                        <span class="tp9-toggle-sub">Zoom HD, nom et origine (BTTV / 7TV / FFZ)</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-emote-hover">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Émotes géantes"
                                    data-tp9-tip-sub="Agrandit les émotes quand un message ne contient aucun texte.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.maximize)}
                                        <span>Émotes géantes (Messages 100% émotes)</span>
                                        <span class="tp9-toggle-sub">Double la taille des émotes isolées</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-big-emotes">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                            </div>
                        </div>

                        <!-- ONGLET 4 : TCHAT & FILTRES -->
                        <div class="tp9-tab-pane" data-pane="chat">
                            <div class="tp9-bento-card">
                                <div class="tp9-bento-head">
                                    <span>Lisibilité & Comportement</span>
                                </div>
                                <div class="tp9-toggle-row"
                                    data-tp9-tip="Lignes alternées (Split Chat)"
                                    data-tp9-tip-sub="Alterne la couleur de fond des messages un sur deux pour mieux lire le tchat rapide.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.splitChat)}
                                        <span>Lignes alternées (Split Chat)</span>
                                    </span>
                                    <span class="tp9-row-controls">
                                        <input type="color" class="tp9-color-pick tp9-split-color" value="#9147ff" data-tp9-tip="Couleur des lignes alternées" aria-label="Couleur des lignes alternées">
                                        <label class="tp9-switch">
                                            <input type="checkbox" class="tp9-split-chat">
                                            <span class="tp9-switch-track"></span>
                                        </label>
                                    </span>
                                </div>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Tchat à gauche du lecteur"
                                    data-tp9-tip-sub="Place la colonne de tchat à gauche de la vidéo comme dans BetterTTV.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.chatLeft)}
                                        <span>Tchat à gauche du lecteur</span>
                                        <span class="tp9-toggle-sub">Inverse la position de la vidéo et du tchat</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-chat-left">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Sens du tchat inversé"
                                    data-tp9-tip-sub="Fait apparaître les nouveaux messages en haut du tchat plutôt qu'en bas.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.reverseChat)}
                                        <span>Sens du tchat inversé (Haut → Bas)</span>
                                        <span class="tp9-toggle-sub">Les nouveaux messages arrivent par le haut</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-reverse-chat">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Tchat Anonyme (Mode Fantôme)"
                                    data-tp9-tip-sub="Se connecte au tchat en lecture anonyme (justinfan) pour ne pas apparaître dans la liste des spectateurs.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.anonGhost)}
                                        <span>Tchat Anonyme (Invisible dans la liste)</span>
                                        <span class="tp9-toggle-sub">Cache ta présence dans la liste des viewers du tchat</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-anon-chat">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Surligner Modos, VIP & Streamer"
                                    data-tp9-tip-sub="Ajoute un liseré coloré aux messages du Streamer, des Modérateurs, des VIP et des 1ers messages.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.crownRole)}
                                        <span>Surligner Streamer, Modos, VIP & 1er msg</span>
                                        <span class="tp9-toggle-sub">Repère d'un coup d'œil le staff et les nouveaux</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-role-hl">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Horodatage avec secondes"
                                    data-tp9-tip-sub="Affiche l'heure exacte (HH:MM:SS) devant chaque message du tchat.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.clockTs)}
                                        <span>Horodatage précis (HH:MM:SS)</span>
                                        <span class="tp9-toggle-sub">Affiche les heures, minutes et secondes</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-chat-ts">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Afficher les messages supprimés"
                                    data-tp9-tip-sub="Garde les messages modérés visibles en grisé/barré.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.trashRestore)}
                                        <span>Afficher les messages supprimés</span>
                                        <span class="tp9-toggle-sub">Conserve le texte barré au lieu de l'effacer</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-show-deleted">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Afficher les mots censurés (***)"
                                    data-tp9-tip-sub="Révèle automatiquement les mots masqués par des astérisques violets par le filtre du tchat Twitch.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.uncensorEye)}
                                        <span>Afficher les mots censurés (***)</span>
                                        <span class="tp9-toggle-sub">Démasque les *** violets du filtre de langage Twitch</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-uncensor-chat">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Couleurs de pseudos lisibles"
                                    data-tp9-tip-sub="Éclaircit automatiquement les pseudos trop sombres sur fond noir.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.contrastSun)}
                                        <span>Couleurs de pseudos lisibles</span>
                                        <span class="tp9-toggle-sub">Corrige les pseudos bleu foncé / noirs illisibles</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-readable-colors">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Anti-spam (Regrouper doublons)"
                                    data-tp9-tip-sub="Fusionne les messages identiques consécutifs avec un badge x2, x3…">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.antiSpam)}
                                        <span>Anti-spam (Compteur x2, x3…)</span>
                                        <span class="tp9-toggle-sub">Regroupe les copiés-collés consécutifs</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-anti-spam">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <div class="tp9-toggle-row"
                                    data-tp9-tip="Ralentir les tchats rapides"
                                    data-tp9-tip-sub="Limite la cadence des messages en direct sans retard (protège tes messages, @mentions, Streamer, Modos et VIP).">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.slowChat)}
                                        <span>Ralentir le tchat (Mode lent)</span>
                                        <span class="tp9-toggle-sub">Limite le débit sur les gros lives sans retard</span>
                                    </span>
                                    <span class="tp9-row-controls">
                                        <select class="tp9-inline-select tp9-slow-chat-rate" data-tp9-tip="Cadence maximale du tchat" aria-label="Cadence maximale du tchat">
                                            <option value="1">1 msg/s</option>
                                            <option value="2">2 msg/s</option>
                                            <option value="4">4 msg/s</option>
                                            <option value="6">6 msg/s</option>
                                        </select>
                                        <label class="tp9-switch">
                                            <input type="checkbox" class="tp9-slow-chat">
                                            <span class="tp9-switch-track"></span>
                                        </label>
                                    </span>
                                </div>
                                <div class="tp9-toggle-row"
                                    data-tp9-tip="Pause du tchat au survol"
                                    data-tp9-tip-sub="Fige le défilement au survol. « Garder si molette » ne redescend pas le tchat quand ta souris sort si tu as remonté à la molette.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.hoverPause)}
                                        <span>Pause du défilement au survol</span>
                                        <span class="tp9-toggle-sub">Empêche le tchat de sauter pendant que tu lis</span>
                                    </span>
                                    <span class="tp9-row-controls">
                                        <select class="tp9-inline-select tp9-hover-pause-mode" data-tp9-tip="Comportement à la sortie du tchat" aria-label="Comportement à la sortie du tchat">
                                            <option value="always">Reprendre en sortant</option>
                                            <option value="keep">Garder si molette</option>
                                        </select>
                                        <label class="tp9-switch">
                                            <input type="checkbox" class="tp9-hover-pause">
                                            <span class="tp9-switch-track"></span>
                                        </label>
                                    </span>
                                </div>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Historique flèche Haut ↑"
                                    data-tp9-tip-sub="Rappelle tes derniers messages envoyés avec les flèches ↑ et ↓.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.historyUp)}
                                        <span>Historique de saisie (Flèche ↑)</span>
                                        <span class="tp9-toggle-sub">Retrouve tes derniers messages envoyés</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-up-arrow">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Double-clic pour mentionner"
                                    data-tp9-tip-sub="Double-clique sur un message pour insérer @pseudo dans la zone de saisie.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.atReply)}
                                        <span>Double-clic pour @répondre</span>
                                        <span class="tp9-toggle-sub">Mentionne rapidement un utilisateur du tchat</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-dblclick-reply">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Suivi des réponses et @mentions"
                                    data-tp9-tip-sub="Affiche l'historique de l'échange au survol d'une réponse ou @mention et remonte au message parent d'un clic.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.replyThread)}
                                        <span>Suivi de discussion (survol & clic réponses)</span>
                                        <span class="tp9-toggle-sub">Aperçu du fil au survol et clic pour remonter au message</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-reply-nav">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Cacher les badges secondaires"
                                    data-tp9-tip-sub="Masque les badges Prime, Bits, Gifter et classements.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.badgeOff)}
                                        <span>Cacher les badges encombrants</span>
                                        <span class="tp9-toggle-sub">Garde uniquement Modérateur, VIP, Broadcaster et Sub</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-hide-badges">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Cacher les annonces système"
                                    data-tp9-tip-sub="Masque les alertes de Sub, Resub, Subgift et annonces dans le flux du tchat.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.bellOff)}
                                        <span>Cacher les alertes système (Subs, Dons)</span>
                                        <span class="tp9-toggle-sub">Ne garde que les vrais messages des spectateurs</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-hide-notices">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                            </div>

                            <div class="tp9-bento-card">
                                <div class="tp9-bento-head">
                                    <span>Mots-clés, Bots & Blacklist</span>
                                </div>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Surligner mes @mentions & réponses"
                                    data-tp9-tip-sub="Surligne automatiquement en rouge tous les messages qui te répondent ou contiennent ton pseudo.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.mentionRed)}
                                        <span>Surligner mes @mentions et réponses en rouge</span>
                                        <span class="tp9-toggle-sub">Met en rouge (façon BTTV) les messages qui te mentionnent ou te répondent</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-hl-mentions">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <div class="tp9-toggle-row"
                                    data-tp9-tip="Surligner les mots-clés"
                                    data-tp9-tip-sub="Met en évidence les messages contenant tes mots-clés.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.highlightKw)}
                                        <span>Mots-clés surlignés (Highlight)</span>
                                    </span>
                                    <span class="tp9-row-controls">
                                        <input type="color" class="tp9-color-pick tp9-hl-color" value="#9147ff" data-tp9-tip="Couleur du surlignage" aria-label="Couleur du surlignage">
                                        <label class="tp9-switch">
                                            <input type="checkbox" class="tp9-highlight-kw">
                                            <span class="tp9-switch-track"></span>
                                        </label>
                                    </span>
                                </div>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Son de notification"
                                    data-tp9-tip-sub="Joue un son discret lorsqu'un message surligné ou une @mention apparaît.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.bellRing)}
                                        <span>Son sur mention / mot-clé surligné</span>
                                        <span class="tp9-toggle-sub">Alerte sonore douce quand on te mentionne</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-hl-sound">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <div class="tp9-kw-editor">
                                    <div class="tp9-kw-tags tp9-hl-tags"></div>
                                    <div class="tp9-kw-input-row">
                                        <input type="text" class="tp9-kw-input tp9-hl-input" placeholder="Ajouter un mot à surligner…">
                                        <button type="button" class="tp9-kw-add tp9-hl-add">+</button>
                                    </div>
                                </div>

                                <label class="tp9-toggle-row" style="margin-top:6px;"
                                    data-tp9-tip="Badge [BOT] automatique"
                                    data-tp9-tip-sub="Ajoute un badge [BOT] aux robots connus (Nightbot, StreamElements, Moobot, Fossabot, Wizebot…).">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.botBadge)}
                                        <span>Badge [BOT] sur les bots connus</span>
                                        <span class="tp9-toggle-sub">Identifie Nightbot, StreamElements, Moobot, Wizebot…</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-bot-badges">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Masquer tous les bots"
                                    data-tp9-tip-sub="Cache automatiquement tous les messages postés par les bots de modération.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.botHide)}
                                        <span>Masquer les messages des bots</span>
                                        <span class="tp9-toggle-sub">Cache les rappels automatiques des bots</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-hide-bots">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>

                                <label class="tp9-toggle-row" style="margin-top:6px;"
                                    data-tp9-tip="Filtrer les mots bannis"
                                    data-tp9-tip-sub="Masque les messages du tchat contenant ces mots ou pseudos.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.blacklistBan)}
                                        <span>Mots & Pseudos filtrés (Blacklist)</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-blacklist-kw">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <div class="tp9-kw-editor">
                                    <div class="tp9-kw-tags tp9-bl-tags"></div>
                                    <div class="tp9-kw-input-row">
                                        <input type="text" class="tp9-kw-input tp9-bl-input" placeholder="Ajouter un mot ou bot à masquer…">
                                        <button type="button" class="tp9-kw-add tp9-bl-add">+</button>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <!-- ONGLET 5 : AUTO & ÉPUR. -->
                        <div class="tp9-tab-pane" data-pane="auto">
                            <div class="tp9-bento-card">
                                <div class="tp9-bento-head">
                                    <span>Automatisation</span>
                                    <span class="tp9-points-badge tp9-badge-green">+0 pts</span>
                                </div>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Coffres de points de chaîne auto"
                                    data-tp9-tip-sub="Clique automatiquement sur les coffres bonus (+50 pts) dès qu'ils apparaissent.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.chestPoints)}
                                        <span>Réclamer les coffres de points auto</span>
                                        <span class="tp9-toggle-sub">Récupère instantanément les bonus +50 pts</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-auto-points">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Drops Twitch automatiques"
                                    data-tp9-tip-sub="Réclame les Drops dès qu'ils atteignent 100%.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.trophyDrops)}
                                        <span>Réclamer les Drops Twitch auto</span>
                                        <span class="tp9-toggle-sub">Valide automatiquement les Drops terminés</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-auto-drops">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Anti-Raid automatique"
                                    data-tp9-tip-sub="Annule la redirection vers une autre chaîne en fin de stream.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.antiRaid)}
                                        <span>Anti-Raid automatique</span>
                                        <span class="tp9-toggle-sub">Reste sur la chaîne à la fin du live</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-anti-raid">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Fermer les bannières du tchat"
                                    data-tp9-tip-sub="Replie Hype Train, Sondages, Prédictions et messages épinglés.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.closeBanners)}
                                        <span>Fermer bannières (Hype Train, Sondages)</span>
                                        <span class="tp9-toggle-sub">Garde le haut du tchat propre et dégagé</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-close-banners">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                            </div>

                            <div class="tp9-bento-card">
                                <div class="tp9-bento-head">
                                    <span>Navigation & Épuration UI</span>
                                </div>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Aperçu live sans pub au survol"
                                    data-tp9-tip-sub="Joue le flux vidéo en direct (sans pub via lecteur autoplay VAFT) au survol de la barre latérale.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.sidebarPreview)}
                                        <span>Aperçu vidéo barre latérale (Sans Pub)</span>
                                        <span class="tp9-toggle-sub">Flux live direct sans pub au survol des chaînes suivies</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-sidebar-preview">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Déplier toutes les chaînes suivies"
                                    data-tp9-tip-sub="Clique automatiquement sur « Afficher plus » dans la barre latérale gauche.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.expandSidebar)}
                                        <span>Déplier toute la liste des chaînes suivies</span>
                                        <span class="tp9-toggle-sub">Ouvre automatiquement « Afficher plus » à gauche</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-expand-sidebar">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Déplier les chaînes live de l'accueil"
                                    data-tp9-tip-sub="Clique automatiquement sur « Afficher plus » sous « Chaînes live qui pourraient vous plaire » sur la page d'accueil.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.expandHomeLive)}
                                        <span>Toujours « Afficher plus » sur l'accueil</span>
                                        <span class="tp9-toggle-sub">Déplie automatiquement « Chaînes live qui pourraient vous plaire »</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-expand-home-live">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Cacher les chaînes hors ligne"
                                    data-tp9-tip-sub="Masque les chaînes « Déconnecté(e) » dans la liste des chaînes suivies à gauche.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.hideOffline)}
                                        <span>Cacher les chaînes suivies hors ligne</span>
                                        <span class="tp9-toggle-sub">N'affiche que les chaînes actuellement en direct à gauche</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-hide-offline">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Cacher « Pour vous » (barre latérale)"
                                    data-tp9-tip-sub="Masque l'en-tête « Pour vous », « Ouvrir les stories » et « Protégez votre série » au-dessus de tes chaînes suivies.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.hideForYou)}
                                        <span>Cacher la section « Pour vous »</span>
                                        <span class="tp9-toggle-sub">Masque Stories et Série de visionnage en haut à gauche</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-hide-for-you">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Cacher « Jouer sur Luna » (barre latérale)"
                                    data-tp9-tip-sub="Masque la section Amazon Luna et ses jeux cloud dans la barre latérale gauche.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.hideLuna)}
                                        <span>Cacher « Jouer sur Luna »</span>
                                        <span class="tp9-toggle-sub">Masque la section de jeux Amazon Luna à gauche</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-hide-luna">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Cacher chaînes recommandées"
                                    data-tp9-tip-sub="Masque les sections Recommandé et les extensions vidéo.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.hideRecom)}
                                        <span>Cacher chaînes recommandées & extensions</span>
                                        <span class="tp9-toggle-sub">Ne garde que tes chaînes suivies à gauche</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-hide-recom">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Masquer des catégories Twitch"
                                    data-tp9-tip-sub="Cache les catégories choisies ainsi que tous les streamers qui les diffusent (barre latérale, accueil, parcourir, recherche).">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.hideCategory)}
                                        <span>Masquer des catégories & leurs streams</span>
                                        <span class="tp9-toggle-sub">Cache la catégorie et tous les lives dessus partout sur Twitch</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-hide-categories">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <div class="tp9-kw-editor tp9-cat-editor">
                                    <div class="tp9-kw-tags tp9-cat-tags"></div>
                                    <div class="tp9-kw-input-row">
                                        <input type="text" class="tp9-kw-input tp9-cat-input" placeholder="Ajouter une catégorie (ex: Grand Theft Auto VI)…" autocomplete="off">
                                        <button type="button" class="tp9-kw-add tp9-cat-add">+</button>
                                    </div>
                                    <div class="tp9-cat-suggest" style="display:none;" data-tp9-raw="1"></div>
                                </div>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Offre « sans publicité »"
                                    data-tp9-tip-sub="Masque le bouton « Essayez 1 mois sans publicité » en haut de la page.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.hideTurbo)}
                                        <span>Cacher l'offre Twitch Turbo</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-hide-turbo">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Bits, sub offert, abonnement"
                                    data-tp9-tip-sub="Le bouton Suivre reste.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.hideSubs)}
                                        <span>Cacher Bits et boutons d'abonnement</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-hide-subs">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Bandeau promo"
                                    data-tp9-tip-sub="Masque le grand bandeau d'offre sous le lecteur (SUBtember, etc.).">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.hidePromo)}
                                        <span>Cacher le bandeau promo sous le lecteur</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-hide-promo">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Bannières & carrousel en haut du tchat"
                                    data-tp9-tip-sub="Masque le carrousel non fermable sous « Chat du stream » (Offrir un sub, Créer un clip, Classement) sans toucher aux sondages ni prédictions.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.hideChatCarousel)}
                                        <span>Cacher le carrousel promo du tchat</span>
                                        <span class="tp9-toggle-sub">Masque Offrir un sub, Créer un clip et Classement en haut du tchat</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-hide-chat-carousel">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                            </div>
                        </div>

                        <!-- ONGLET 6 : STATISTIQUES -->
                        <div class="tp9-tab-pane" data-pane="stats">
                            <div class="tp9-bento-card">
                                <div class="tp9-bento-head">
                                    <span>Aperçu Global</span>
                                </div>
                                <div class="tp9-mini-kpi-grid">
                                    <div class="tp9-mini-kpi">
                                        <div class="tp9-mini-kpi-val tp9-quick-watchtime">0 min</div>
                                        <div class="tp9-mini-kpi-lbl">Temps visionné</div>
                                    </div>
                                    <div class="tp9-mini-kpi">
                                        <div class="tp9-mini-kpi-val tp9-quick-bw" style="color:#4fc3f7">0 Mo</div>
                                        <div class="tp9-mini-kpi-lbl">Data échangée</div>
                                    </div>
                                    <div class="tp9-mini-kpi">
                                        <div class="tp9-mini-kpi-val tp9-quick-ads" style="color:#00e5a3">0</div>
                                        <div class="tp9-mini-kpi-lbl">Pubs évitées</div>
                                    </div>
                                    <div class="tp9-mini-kpi">
                                        <div class="tp9-mini-kpi-val tp9-quick-points" style="color:#ffd166">+0</div>
                                        <div class="tp9-mini-kpi-lbl">Points bonus</div>
                                    </div>
                                </div>
                                <button type="button" class="tp9-open-stats-big">
                                    ${tp9Icon(15, TP9_ICON_PATHS.chart)} <span>Ouvrir le Dashboard Complet</span>
                                </button>
                            </div>

                            <div class="tp9-bento-card">
                                <div class="tp9-bento-head">
                                    <span>Collecte & Sauvegarde</span>
                                </div>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Dashboard et statistiques"
                                    data-tp9-tip-sub="Coupé : plus aucune stat enregistrée.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.chart)}
                                        <span>Collecter les statistiques</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-stats-enabled">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <div class="tp9-stats-ask" style="display:none;">
                                    <div class="tp9-stats-ask-text">Supprimer aussi les statistiques déjà enregistrées ?</div>
                                    <div class="tp9-stats-ask-actions">
                                        <button type="button" class="tp9-stats-ask-delete">Supprimer</button>
                                        <button type="button" class="tp9-stats-ask-keep">Les garder</button>
                                    </div>
                                </div>
                                <label class="tp9-toggle-row tp9-auto-backup-row">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.autoBackup)}
                                        <span class="tp9-auto-backup-label">Sauvegarde auto des stats</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-auto-backup">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                            </div>
                        </div>

                        <!-- ONGLET 7 : SYSTÈME -->
                        <div class="tp9-tab-pane" data-pane="sys">
                            <div class="tp9-bento-card">
                                <div class="tp9-bento-head">
                                    <span>Réseau & Proxys</span>
                                </div>
                                <label class="tp9-toggle-row tp9-proxy-only"
                                    data-tp9-tip="Repli sur Twitch"
                                    data-tp9-tip-sub="Aucun proxy dispo → retour sur Twitch, avec les pubs.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.fallback)}
                                        <span>Fallback automatique sur Twitch</span>
                                        <span class="tp9-toggle-sub">Évite l'écran noir si tous les proxys tombent</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-fallback">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <div class="tp9-select-grid tp9-proxy-only">
                                    <label class="tp9-select-field">
                                        <span class="tp9-select-label">Timeout</span>
                                        <select class="tp9-timeout-select">
                                            <option value="2000">2 s</option>
                                            <option value="3000">3 s</option>
                                            <option value="4000">4 s</option>
                                            <option value="5000">5 s</option>
                                            <option value="8000">8 s</option>
                                            <option value="10000">10 s</option>
                                        </select>
                                    </label>
                                    <label class="tp9-select-field">
                                        <span class="tp9-select-label">Re-test auto</span>
                                        <select class="tp9-cache-select">
                                            <option value="5">5 min</option>
                                            <option value="10">10 min</option>
                                            <option value="20">20 min</option>
                                            <option value="30">30 min</option>
                                            <option value="60">1 heure</option>
                                            <option value="180">3 heures</option>
                                        </select>
                                    </label>
                                </div>
                            </div>

                            <div class="tp9-bento-card">
                                <div class="tp9-bento-head">
                                    <span>Préférences & Sauvegarde</span>
                                </div>
                                <label class="tp9-toggle-row"
                                    data-tp9-tip="Infobulles d'aide"
                                    data-tp9-tip-sub="Coupées : seules restent celles qui donnent un chiffre.">
                                    <span class="tp9-toggle-label">
                                        ${tp9OptIcon(TP9_ICON_PATHS.tooltips)}
                                        <span>Infobulles d'aide au survol</span>
                                    </span>
                                    <span class="tp9-switch">
                                        <input type="checkbox" class="tp9-tooltips-box">
                                        <span class="tp9-switch-track"></span>
                                    </span>
                                </label>
                                <div class="tp9-lang-row">
                                    <span class="tp9-lang-lbl">${tp9OptIcon(TP9_ICON_PATHS.globe)}<span>Langue de l'interface</span></span>
                                    <span class="tp9-lang-seg">
                                        <button type="button" class="tp9-lang-btn" data-lang="fr" data-tp9-raw aria-label="Français">
                                            <svg viewBox="0 0 3 2" width="14" height="10" aria-hidden="true">
                                                <rect width="1" height="2" fill="#0055A4"/>
                                                <rect x="1" width="1" height="2" fill="#fff"/>
                                                <rect x="2" width="1" height="2" fill="#EF4135"/>
                                            </svg>
                                            <span>FR</span>
                                        </button>
                                        <button type="button" class="tp9-lang-btn" data-lang="en" data-tp9-raw aria-label="English">
                                            <svg viewBox="0 0 60 30" width="14" height="10" preserveAspectRatio="none" aria-hidden="true">
                                                <path d="M0,0 v30 h60 v-30 z" fill="#012169"/>
                                                <path d="M0,0 L60,30 M60,0 L0,30" stroke="#fff" stroke-width="6"/>
                                                <path d="M0,0 L60,30 M60,0 L0,30" stroke="#C8102E" stroke-width="3.5"/>
                                                <path d="M30,0 v30 M0,15 h60" stroke="#fff" stroke-width="10"/>
                                                <path d="M30,0 v30 M0,15 h60" stroke="#C8102E" stroke-width="6"/>
                                            </svg>
                                            <span>EN</span>
                                        </button>
                                    </span>
                                </div>
                                <div class="tp9-actions tp9-data-actions">
                                    <button class="tp9-export" type="button">Exporter</button>
                                    <button class="tp9-import" type="button">Importer</button>
                                    <button class="tp9-reset" type="button">Reset</button>
                                </div>
                                <input
                                    type="file"
                                    class="tp9-import-file"
                                    accept="application/json"
                                    style="display:none;"
                                >
                            </div>
                        </div>
                    </div>
                </div>

                <div class="tp9-screen tp9-screen-changelog" style="display:none;">
                    <div class="tp9-changelog-list"></div>
                    <div class="tp9-actions tp9-changelog-actions">
                        <button class="tp9-update-now" type="button">Mettre à jour</button>
                    </div>
                </div>
            </div>
        `;

        document.body.appendChild(dashboard);

        document.addEventListener(
            'click',
            function (event) {
                if (!dashboardVisible) {
                    return;
                }
                if (event.target.closest('#tp9-dashboard') || event.target.closest('#tp9-player-button')) {
                    return;
                }
                hideDashboard();
            }
        );

        injectDashboardCSS();

        attachTooltips(dashboard);

        // Navigation rail
        dashboard.querySelectorAll('.tp9-rail-btn').forEach(function (btn) {
            btn.addEventListener('click', function (e) {
                e.stopPropagation();
                switchDashboardTab(btn.getAttribute('data-tab'));
            });
        });

        var railFooter = dashboard.querySelector('.tp9-rail-footer');
        if (railFooter) {
            railFooter.addEventListener('click', function (e) {
                e.stopPropagation();
                switchDashboardTab('player');
            });
        }

        // Recherche globale d'options
        var optSearch = dashboard.querySelector('.tp9-opt-search');
        if (optSearch) {
            optSearch.addEventListener('input', function (e) {
                filterDashboardOptions(e.target.value);
            });
            optSearch.addEventListener('keydown', function (e) {
                e.stopPropagation();
            });
        }

        // Curseur de volume par streamer dans le menu
        var volSlider = dashboard.querySelector('.tp9-vol-slider');
        if (volSlider) {
            volSlider.addEventListener('input', function (e) {
                var pct = parseFloat(e.target.value);
                if (!Number.isFinite(pct)) pct = 0;
                var level = pct / 100;
                var ch = typeof getEffectiveVolumeChannel === 'function'
                    ? getEffectiveVolumeChannel()
                    : (getTestChannel() || '').toLowerCase();
                dvrWheelTargetPct = pct;
                dvrWheelTargetTime = Date.now();
                dvrWheelTargetChannel = ch;
                saveChannelVolume(ch, level);
                applyVolumeLevelToPlayer(level, false);
            });
        }

        // Pas de la molette (1%, 2%, 5%, 10%)
        dashboard.querySelectorAll('.tp9-wheel-step-btn').forEach(function (btn) {
            btn.addEventListener('click', function (e) {
                e.stopPropagation();
                var st = parseInt(btn.getAttribute('data-step'), 10);
                if (WHEEL_VOLUME_STEPS.indexOf(st) >= 0) {
                    pageConfig.wheelVolumeStep = st;
                    saveConfig(pageConfig);
                    broadcastConfig();
                    renderDashboardSettings();
                }
            });
        });

        // Compresseur audio
        var audioNormBox = dashboard.querySelector('.tp9-audio-norm');
        if (audioNormBox) {
            audioNormBox.addEventListener('change', function (e) {
                setAudioNormalize(e.target.checked);
            });
        }

        // Boost Audio 200%
        var audioBoostBox = dashboard.querySelector('.tp9-audio-boost');
        if (audioBoostBox) {
            audioBoostBox.addEventListener('change', function (e) {
                pageConfig.audioBoost = e.target.checked;
                if (!pageConfig.audioBoost && currentAudioBoostLevel > 1) {
                    currentAudioBoostLevel = 1;
                    var resetCh = typeof getEffectiveVolumeChannel === 'function' ? getEffectiveVolumeChannel() : getTestChannel();
                    saveChannelVolume(resetCh, 1);
                    applyVolumeLevelToPlayer(1, false);
                }
                saveConfig(pageConfig);
                broadcastConfig();
                audioNormRefresh();
                renderDashboardSettings();
            });
        }

        // Interrupteurs BTTV / Lecteur / Tchat / Auto
        [
            ['.tp9-per-streamer-vol', 'perStreamerVolume'],
            ['.tp9-wheel-lock', 'wheelVolumeLock'],
            ['.tp9-player-tools', 'playerTools'],
            ['.tp9-vod-sub-bypass', 'vodSubOnlyBypass'],
            ['.tp9-vod-audio-recovery', 'vodAudioRecovery'],
            ['.tp9-no-live-vod-resume', 'noLiveVodResume'],
            ['.tp9-no-home-autoplay', 'noHomeAutoplay'],
            ['.tp9-no-offline-autoplay', 'noOfflineAutoplay'],
            ['.tp9-no-vod-autoplay', 'noVodAutoplay'],
            ['.tp9-bttv-emotes', 'bttvEmotes'],
            ['.tp9-stv-emotes', 'stvEmotes'],
            ['.tp9-gif-emotes', 'gifEmotes'],
            ['.tp9-zw-emotes', 'zeroWidthEmotes'],
            ['.tp9-emote-menu', 'emoteMenu'],
            ['.tp9-tab-complete', 'tabComplete'],
            ['.tp9-colon-ac', 'colonAutocomplete'],
            ['.tp9-emote-hover', 'emoteHover'],
            ['.tp9-big-emotes', 'bigEmotes'],
            ['.tp9-split-chat', 'splitChat'],
            ['.tp9-chat-left', 'chatOnLeft'],
            ['.tp9-reverse-chat', 'reverseChat'],
            ['.tp9-anon-chat', 'anonChat'],
            ['.tp9-role-hl', 'roleHighlights'],
            ['.tp9-chat-ts', 'chatTimestamps'],
            ['.tp9-show-deleted', 'showDeleted'],
            ['.tp9-uncensor-chat', 'uncensorChat'],
            ['.tp9-readable-colors', 'readableColors'],
            ['.tp9-anti-spam', 'antiSpam'],
            ['.tp9-slow-chat', 'slowChat'],
            ['.tp9-hover-pause', 'hoverPause'],
            ['.tp9-up-arrow', 'upArrowHistory'],
            ['.tp9-dblclick-reply', 'dblClickReply'],
            ['.tp9-reply-nav', 'replyThreadNav'],
            ['.tp9-hide-badges', 'hideBadges'],
            ['.tp9-hide-notices', 'hideChatNotices'],
            ['.tp9-hl-mentions', 'highlightMentions'],
            ['.tp9-highlight-kw', 'highlightKeywords'],
            ['.tp9-hl-sound', 'highlightSound'],
            ['.tp9-bot-badges', 'botBadges'],
            ['.tp9-hide-bots', 'hideBots'],
            ['.tp9-blacklist-kw', 'blacklistKeywords'],
            ['.tp9-auto-points', 'autoPoints'],
            ['.tp9-auto-drops', 'autoDrops'],
            ['.tp9-anti-raid', 'antiRaid'],
            ['.tp9-close-banners', 'closeBanners'],
            ['.tp9-sidebar-preview', 'sidebarPreview'],
            ['.tp9-expand-sidebar', 'autoExpandSidebar'],
            ['.tp9-expand-home-live', 'autoExpandHomeLive'],
            ['.tp9-hide-offline', 'hideOfflineChannels'],
            ['.tp9-hide-for-you', 'hideForYou'],
            ['.tp9-hide-luna', 'hideLuna'],
            ['.tp9-hide-recom', 'hideRecom'],
            ['.tp9-hide-categories', 'hideCategories'],
            ['.tp9-hide-chat-carousel', 'hideChatCarousel']
        ].forEach(function (pair) {
            var el = dashboard.querySelector(pair[0]);
            if (!el) return;
            el.addEventListener('change', function (event) {
                pageConfig[pair[1]] = event.target.checked;
                saveConfig(pageConfig);
                broadcastConfig();
                applyTwitchUIClasses();
                if (pair[1] === 'anonChat' && typeof handleAnonChatToggle === 'function') {
                    handleAnonChatToggle(event.target.checked);
                }
                if (pair[1] === 'autoExpandSidebar' && typeof handleExpandSidebarToggle === 'function') {
                    handleExpandSidebarToggle(event.target.checked);
                }
                if (pair[1] === 'autoExpandHomeLive' && typeof handleExpandHomeLiveToggle === 'function') {
                    handleExpandHomeLiveToggle(event.target.checked);
                }
                if (
                    (pair[1] === 'noHomeAutoplay' || pair[1] === 'noOfflineAutoplay' || pair[1] === 'noVodAutoplay') &&
                    typeof handleAutoplayOptionToggle === 'function'
                ) {
                    handleAutoplayOptionToggle(pair[1], event.target.checked);
                }
                if (pair[1] === 'vodAudioRecovery') {
                    if (vodAudioDvrSession && typeof vodAudioRecomputeSession === 'function') {
                        vodAudioRecomputeSession(vodAudioDvrSession, vodAudioRecoveryOn());
                    }
                    if (typeof renderNativeVodAudioMarkers === 'function') {
                        renderNativeVodAudioMarkers();
                    }
                }
                if (pair[1] === 'noLiveVodResume' && typeof liveVodHandleOptionToggle === 'function') {
                    liveVodHandleOptionToggle(event.target.checked);
                }
                if (typeof syncBttvFeatures === 'function') {
                    syncBttvFeatures();
                }
            });
        });

        // Sélecteurs de couleur pour Split Chat et Highlight
        [
            ['.tp9-split-color', 'splitChatColor'],
            ['.tp9-hl-color', 'highlightColor']
        ].forEach(function (pair) {
            var colInput = dashboard.querySelector(pair[0]);
            if (!colInput) return;
            colInput.addEventListener('click', function (e) { e.stopPropagation(); });
            colInput.addEventListener('input', function (e) {
                pageConfig[pair[1]] = e.target.value;
                saveConfig(pageConfig);
                broadcastConfig();
                applyTwitchUIClasses();
                if (typeof syncBttvFeatures === 'function') syncBttvFeatures();
            });
        });

        var slowRateSelect = dashboard.querySelector('.tp9-slow-chat-rate');
        if (slowRateSelect) {
            slowRateSelect.addEventListener('click', function (e) { e.stopPropagation(); });
            slowRateSelect.addEventListener('change', function (e) {
                var rVal = parseInt(e.target.value, 10);
                if (rVal === 1 || rVal === 2 || rVal === 4 || rVal === 6) {
                    pageConfig.slowChatRate = rVal;
                    saveConfig(pageConfig);
                    broadcastConfig();
                }
            });
        }

        var hoverModeSelect = dashboard.querySelector('.tp9-hover-pause-mode');
        if (hoverModeSelect) {
            hoverModeSelect.addEventListener('click', function (e) { e.stopPropagation(); });
            hoverModeSelect.addEventListener('change', function (e) {
                var mVal = e.target.value === 'keep' ? 'keep' : 'always';
                pageConfig.hoverPauseMode = mVal;
                if (mVal === 'always' && typeof clearChatManualScrollLatch === 'function') {
                    clearChatManualScrollLatch();
                }
                saveConfig(pageConfig);
                broadcastConfig();
            });
        }

        // Ajout de mots-clés (Highlight & Blacklist)
        function bindKeywordAdder(inputSel, btnSel, listKey, type) {
            var inp = dashboard.querySelector(inputSel);
            var btn = dashboard.querySelector(btnSel);
            if (!inp || !btn) return;
            var addWord = function () {
                var val = (inp.value || '').trim();
                if (!val) return;
                if (!Array.isArray(pageConfig[listKey])) pageConfig[listKey] = [];
                if (pageConfig[listKey].indexOf(val) === -1) {
                    pageConfig[listKey].push(val);
                    saveConfig(pageConfig);
                    broadcastConfig();
                    renderKeywordTags(type);
                    if (typeof syncBttvFeatures === 'function') syncBttvFeatures();
                }
                inp.value = '';
            };
            btn.addEventListener('click', function (e) {
                e.stopPropagation();
                addWord();
            });
            inp.addEventListener('keydown', function (e) {
                e.stopPropagation();
                if (e.key === 'Enter') {
                    e.preventDefault();
                    addWord();
                }
            });
        }
        bindKeywordAdder('.tp9-hl-input', '.tp9-hl-add', 'highlightWords', 'hl');
        bindKeywordAdder('.tp9-bl-input', '.tp9-bl-add', 'blacklistWords', 'bl');

        // Ajout de catégories masquées avec autocomplétion Twitch GraphQL (nom + jaquette + slug exact)
        (function bindCategoryAdder() {
            var inp = dashboard.querySelector('.tp9-cat-input');
            var btn = dashboard.querySelector('.tp9-cat-add');
            var sugBox = dashboard.querySelector('.tp9-cat-suggest');
            if (!inp || !btn) return;
            var sugItems = [];
            var sugIdx = -1;
            var sugTimer = null;
            var sugSeq = 0;

            function hideSuggestions() {
                sugItems = [];
                sugIdx = -1;
                if (sugBox) {
                    sugBox.style.display = 'none';
                    sugBox.innerHTML = '';
                }
            }

            function commitCategory(labelStr, metaObj) {
                var cleanLabel = (labelStr || '').trim();
                if (!cleanLabel) return;
                if (!Array.isArray(pageConfig.blockedCategories)) pageConfig.blockedCategories = [];
                if (!pageConfig.blockedCategoryMeta || typeof pageConfig.blockedCategoryMeta !== 'object') {
                    pageConfig.blockedCategoryMeta = {};
                }
                var normNew = typeof normalizeCategoryKey === 'function' ? normalizeCategoryKey(cleanLabel) : cleanLabel.toLowerCase();
                var already = pageConfig.blockedCategories.some(function (existing) {
                    var nEx = typeof normalizeCategoryKey === 'function' ? normalizeCategoryKey(existing) : String(existing).toLowerCase();
                    return nEx === normNew;
                });
                if (metaObj && normNew) {
                    pageConfig.blockedCategoryMeta[normNew] = {
                        slug: String(metaObj.slug || '').trim().toLowerCase(),
                        name: String(metaObj.name || cleanLabel).trim(),
                        displayName: String(metaObj.displayName || cleanLabel).trim()
                    };
                }
                if (!already) {
                    pageConfig.blockedCategories.push(cleanLabel);
                }
                saveConfig(pageConfig);
                broadcastConfig();
                renderKeywordTags('cat');
                if (typeof syncBttvFeatures === 'function') syncBttvFeatures();
                if (!metaObj && typeof resolveBlockedCategorySlugAsync === 'function') {
                    resolveBlockedCategorySlugAsync(cleanLabel);
                }
                inp.value = '';
                hideSuggestions();
            }

            function renderSuggestions() {
                if (!sugBox || !sugItems.length) {
                    hideSuggestions();
                    return;
                }
                sugBox.innerHTML = sugItems.map(function (it, i) {
                    var activeCls = i === sugIdx ? ' tp9-cat-sug-active' : '';
                    var imgHtml = it.boxArt
                        ? '<img class="tp9-cat-sug-art" src="' + escapeHTML(it.boxArt) + '" alt="">'
                        : '<span class="tp9-cat-sug-art tp9-cat-sug-art-empty"></span>';
                    var subTxt = (it.name && it.displayName && it.name.toLowerCase() !== it.displayName.toLowerCase())
                        ? '<span class="tp9-cat-sug-sub">' + escapeHTML(it.name) + '</span>'
                        : '';
                    return '<div class="tp9-cat-sug-item' + activeCls + '" data-sidx="' + i + '">' +
                        imgHtml +
                        '<span class="tp9-cat-sug-txt">' +
                            '<span class="tp9-cat-sug-title">' + escapeHTML(it.displayName || it.name) + '</span>' +
                            subTxt +
                        '</span>' +
                    '</div>';
                }).join('');
                sugBox.style.display = 'block';
                sugBox.querySelectorAll('.tp9-cat-sug-item').forEach(function (el) {
                    el.addEventListener('mousedown', function (ev) {
                        ev.preventDefault();
                        ev.stopPropagation();
                        var idx = parseInt(el.getAttribute('data-sidx'), 10);
                        var chosen = sugItems[idx];
                        if (chosen) {
                            commitCategory(chosen.displayName || chosen.name, chosen);
                        }
                    });
                });
            }

            inp.addEventListener('input', function () {
                var q = (inp.value || '').trim();
                if (sugTimer) clearTimeout(sugTimer);
                if (q.length < 2 || typeof searchTwitchCategoriesGql !== 'function') {
                    hideSuggestions();
                    return;
                }
                var mySeq = ++sugSeq;
                sugTimer = setTimeout(function () {
                    searchTwitchCategoriesGql(q, 6).then(function (results) {
                        if (mySeq !== sugSeq || (inp.value || '').trim() !== q) return;
                        sugItems = Array.isArray(results) ? results : [];
                        sugIdx = -1;
                        renderSuggestions();
                    });
                }, 220);
            });

            inp.addEventListener('keydown', function (e) {
                e.stopPropagation();
                if (sugItems.length > 0 && sugBox && sugBox.style.display !== 'none') {
                    if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        sugIdx = (sugIdx + 1) % sugItems.length;
                        renderSuggestions();
                        return;
                    }
                    if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        sugIdx = (sugIdx - 1 + sugItems.length) % sugItems.length;
                        renderSuggestions();
                        return;
                    }
                    if (e.key === 'Escape') {
                        e.preventDefault();
                        hideSuggestions();
                        return;
                    }
                    if (e.key === 'Enter' && sugIdx >= 0 && sugItems[sugIdx]) {
                        e.preventDefault();
                        var picked = sugItems[sugIdx];
                        commitCategory(picked.displayName || picked.name, picked);
                        return;
                    }
                }
                if (e.key === 'Enter') {
                    e.preventDefault();
                    commitCategory(inp.value, null);
                }
            });

            inp.addEventListener('blur', function () {
                setTimeout(hideSuggestions, 160);
            });

            btn.addEventListener('click', function (e) {
                e.stopPropagation();
                if (sugIdx >= 0 && sugItems[sugIdx]) {
                    var picked = sugItems[sugIdx];
                    commitCategory(picked.displayName || picked.name, picked);
                } else {
                    commitCategory(inp.value, null);
                }
            });
        })();

        dashboard
            .querySelector('.tp9-close')
            .addEventListener(
                'click',
                function () {
                    hideDashboard();
                }
            );

        dashboard
            .querySelector('.tp9-proxy-ads-only')
            .addEventListener('change', function (event) {
                setProxyAdsOnly(event.target.checked);
            });

        dashboard.querySelectorAll('.tp9-ab-mode-card').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var targetEngine = btn.getAttribute('data-ab-mode');
                if (typeof setAdblockEngine === 'function') {
                    setAdblockEngine(targetEngine);
                }
            });
        });

        var expVodChatBadgeToggle = dashboard.querySelector('.tp9-exp-vod-chat-badge');
        if (expVodChatBadgeToggle) {
            expVodChatBadgeToggle.addEventListener('change', function (event) {
                setShowVodChatSyncBadge(event.target.checked);
            });
        }

        dashboard
            .querySelector('.tp9-fallback')
            .addEventListener(
                'change',
                function (event) {
                    pageConfig.fallback = event.target.checked;
                    saveConfig(pageConfig);
                    broadcastConfig();
                    renderDashboard();
                }
            );

        [
            ['.tp9-hide-turbo', 'hideTwitchTurbo'],
            ['.tp9-hide-subs', 'hideTwitchSubButtons'],
            ['.tp9-hide-promo', 'hideTwitchPromo']
        ].forEach(function (pair) {
            dashboard
                .querySelector(pair[0])
                .addEventListener('change', function (event) {
                    pageConfig[pair[1]] = event.target.checked;
                    saveConfig(pageConfig);
                    broadcastConfig();
                    applyTwitchUIClasses();
                    scheduleTwitchUIScan();
                });
        });

        dashboard.querySelectorAll('.tp9-lang-btn').forEach(function (button) {
            button.addEventListener('click', function (event) {
                event.stopPropagation();
                setLanguage(button.getAttribute('data-lang'));
            });
        });

        dashboard
            .querySelector('.tp9-tooltips-box')
            .addEventListener('change', function (event) {
                pageConfig.tooltips = event.target.checked;
                saveConfig(pageConfig);
                broadcastConfig();
                if (!pageConfig.tooltips) hideTooltip();
            });

        dashboard
            .querySelector('.tp9-settings-back')
            .addEventListener('click', function () {
                setDashboardScreen('main');
            });

        var statsAsk = dashboard.querySelector('.tp9-stats-ask');

        dashboard
            .querySelector('.tp9-stats-enabled')
            .addEventListener('change', function (event) {
                if (event.target.checked) {
                    statsAsk.style.display = 'none';
                    setStatsEnabled(true, false);
                    return;
                }
                statsAsk.style.display = 'block';
            });

        dashboard
            .querySelector('.tp9-stats-ask-delete')
            .addEventListener('click', function () {
                statsAsk.style.display = 'none';
                setStatsEnabled(false, true);
            });

        dashboard
            .querySelector('.tp9-stats-ask-keep')
            .addEventListener('click', function () {
                statsAsk.style.display = 'none';
                setStatsEnabled(false, false);
            });

        dashboard.querySelectorAll('.tp9-mode-btn').forEach(function (button) {
            button.addEventListener('click', function (event) {
                event.stopPropagation();
                setPlayMode(button.getAttribute('data-mode'));
            });
        });

        dashboard
            .querySelector('.tp9-custom-player')
            .addEventListener('change', function (event) {
                pageConfig.customPlayer = event.target.checked;
                saveConfig(pageConfig);
                broadcastConfig();
                applyCustomPlayerState();
                renderDashboard();
            });

        dashboard
            .querySelector('.tp9-keep-quality')
            .addEventListener(
                'change',
                function (event) {
                    pageConfig.keepQualityInBackground = event.target.checked;
                    saveConfig(pageConfig);
                    renderDashboard();
                }
            );

        dashboard
            .querySelector('.tp9-auto-backup')
            .addEventListener(
                'change',
                function (event) {
                    pageConfig.autoBackupStats = event.target.checked;
                    saveConfig(pageConfig);
                    updateBackupUI();
                }
            );

        dashboard
            .querySelector('.tp9-backup-btn-action')
            .addEventListener(
                'click',
                function () {
                    if (!supportsFileBackup()) {
                        downloadStatsBackup();
                        return;
                    }
                    if (backupHandleCached) {
                        writeStatsBackup(false);
                    } else {
                        chooseStatsBackupFile();
                    }
                }
            );

        dashboard
            .querySelector('.tp9-timeout-select')
            .addEventListener(
                'change',
                function (event) {
                    pageConfig.timeout = parseInt(event.target.value, 10);
                    saveConfig(pageConfig);
                    broadcastConfig();
                }
            );

        dashboard
            .querySelector('.tp9-cache-select')
            .addEventListener(
                'change',
                function (event) {
                    pageConfig.cacheDelay = parseInt(event.target.value, 10);
                    saveConfig(pageConfig);
                    broadcastConfig();
                }
            );

        dashboard
            .querySelector('.tp9-test')
            .addEventListener(
                'click',
                function () {
                    if (testInProgress) {
                        alert(
                            tt('Un test est déjà en cours, merci de patienter.', 'A test is already running, please wait.')
                        );
                        return;
                    }
                    var btn = this;
                    setButtonBusy(btn, tt('Test en cours…', 'Testing…'));
                    testAllProxies().finally(
                        function () {
                            clearButtonBusy(btn);
                        }
                    );
                }
            );

        dashboard
            .querySelector('.tp9-reset')
            .addEventListener(
                'click',
                function () {
                    if (testInProgress) {
                        alert(
                            tt('Un test est déjà en cours, merci de patienter.', 'A test is already running, please wait.')
                        );
                        return;
                    }
                    if (
                        !confirm(
                            tt('Réinitialiser la configuration et les proxys ?\n\nLes proxys personnalisés seront supprimés.', 'Reset configuration and proxies?\n\nCustom proxies will be deleted.')
                        )
                    ) {
                        return;
                    }
                    var keepStats = pageConfig.statsEnabled !== false;
                    var keepLang = pageConfig.lang || 'auto';
                    pageConfig = buildConfigFromParsed(null);
                    pageConfig.statsEnabled = keepStats;
                    pageConfig.lang = keepLang;
                    if (typeof currentAudioBoostLevel === 'number' && currentAudioBoostLevel > 1) {
                        currentAudioBoostLevel = 1;
                    }
                    saveConfig(pageConfig);
                    broadcastConfig();
                    if (!!pageConfig.scriptOff !== SCRIPT_OFF_AT_LOAD) {
                        location.reload();
                        return;
                    }
                    if (typeof applyCustomPlayerState === 'function') applyCustomPlayerState();
                    if (typeof scheduleTwitchUIScan === 'function') scheduleTwitchUIScan();
                    if (typeof audioNormRefresh === 'function') audioNormRefresh();
                    if (typeof updateBackupUI === 'function') updateBackupUI();
                    renderDashboard();
                    applyTwitchUIClasses();
                    if (typeof syncBttvFeatures === 'function') syncBttvFeatures();
                    var btn = this;
                    setButtonBusy(btn, tt('Test en cours…', 'Testing…'));
                    testAllProxies().finally(
                        function () {
                            clearButtonBusy(btn);
                        }
                    );
                }
            );

        dashboard
            .querySelector('.tp9-export')
            .addEventListener(
                'click',
                function () {
                    exportConfig();
                }
            );

        dashboard
            .querySelector('.tp9-import')
            .addEventListener(
                'click',
                function () {
                    dashboard
                        .querySelector('.tp9-import-file')
                        .click();
                }
            );

        dashboard
            .querySelector('.tp9-import-file')
            .addEventListener(
                'change',
                function (event) {
                    var file = event.target.files && event.target.files[0];
                    if (!file) return;
                    if (
                        !confirm(
                            tt('Importer cette configuration ?\n\nElle remplacera entièrement la configuration actuelle.', 'Import this configuration?\n\nIt will fully replace the current configuration.')
                        )
                    ) {
                        event.target.value = '';
                        return;
                    }
                    importConfigFromFile(file);
                    event.target.value = '';
                }
            );

        dashboard
            .querySelector('.tp9-proxy-search')
            .addEventListener(
                'input',
                function (event) {
                    proxySearchQuery = event.target.value;
                    renderProxyList();
                }
            );

        dashboard
            .querySelector('.tp9-proxy-search-toggle')
            .addEventListener('click', function () {
                var head = dashboard.querySelector('.tp9-proxy-head');
                var field = dashboard.querySelector('.tp9-proxy-search');
                var open = head.classList.toggle('tp9-searching');
                if (open) {
                    field.focus();
                } else if (proxySearchQuery) {
                    field.value = '';
                    proxySearchQuery = '';
                    renderProxyList();
                }
            });

        dashboard
            .querySelector('.tp9-add-proxy')
            .addEventListener(
                'click',
                function () {
                    showAddProxyForm();
                    dashboard.querySelector('.tp9-proxy-scroll').scrollTop = 0;
                }
            );

        dashboard
            .querySelector('.tp9-open-stats')
            .addEventListener(
                'click',
                function () {
                    hideDashboard();
                    openStatsDashboardInNewTab();
                }
            );

        var openStatsBig = dashboard.querySelector('.tp9-open-stats-big');
        if (openStatsBig) {
            openStatsBig.addEventListener('click', function () {
                hideDashboard();
                openStatsDashboardInNewTab();
            });
        }

        dashboard
            .querySelector('.tp9-update-more')
            .addEventListener('click', function () {
                setDashboardScreen('changelog');
            });

        dashboard
            .querySelector('.tp9-update-now')
            .addEventListener('click', function () {
                dashboard.querySelector('.tp9-update-btn').click();
            });

        dashboard
            .querySelector('.tp9-update-btn')
            .addEventListener(
                'click',
                function () {
                    window.open(UPDATE_CHECK_URL, '_blank');
                    setTimeout(
                        function () {
                            if (
                                confirm(
                                    tt('As-tu terminé la mise à jour dans l\'autre onglet ?\n\nActualiser cette page maintenant pour appliquer la nouvelle version ?', 'Did you finish the update in the other tab?\n\nReload this page now to apply the new version?')
                                )
                            ) {
                                location.reload();
                            }
                        },
                        4000
                    );
                }
            );

        renderDashboard();

        updateUpdateUI();
    }

    // ------------------------------------------------------------
    // BADGE / BANNIÈRE DE MISE À JOUR
    // ------------------------------------------------------------

    function updateUpdateUI() {
        if (dashboardButton) {
            var badge =
                dashboardButton.querySelector('.tp9-update-badge');

            if (badge) {
                badge.style.display = availableUpdate ? 'block' : 'none';
            }
        }

        if (dashboard) {
            var banner =
                dashboard.querySelector('.tp9-update-banner');

            if (banner) {
                if (availableUpdate) {
                    banner.style.display = 'flex';

                    banner
                        .querySelector('.tp9-update-version')
                        .textContent =
                        'Version ' + availableUpdate.version +
                        tt(' disponible', ' available');
                } else {
                    banner.style.display = 'none';
                }
            }

            renderChangelog();

            updateBackupUI();
        }
    }

    function renderChangelog() {
        var versions = updateCheckState.changelog || [];
        var more = dashboard.querySelector('.tp9-update-more');
        var list = dashboard.querySelector('.tp9-changelog-list');

        if (!more || !list) {
            return;
        }

        // Fichier en ligne sans bloc de nouveautés : rien à ouvrir.
        more.style.display = versions.length ? '' : 'none';

        list.innerHTML = versions.map(function (entry) {
            var isNew = isNewerVersion(entry.version, CURRENT_VERSION);

            return '<div class="tp9-changelog-version">' +
                '<div class="tp9-changelog-head">Version ' + escapeHTML(entry.version) +
                    (isNew
                        ? '<span class="tp9-changelog-tag">' + tt('À installer', 'To install') + '</span>'
                        : '') +
                '</div>' +
                entry.items.map(function (item) {
                    return '<div class="tp9-changelog-item"><span>' +
                        escapeHTML(tt(item.fr, item.en)) +
                    '</span></div>';
                }).join('') +
            '</div>';
        }).join('');
    }

    // ============================================================
    // RENDU DASHBOARD
    // ============================================================

    function renderDashboard() {
        if (!dashboard) {
            return;
        }

        // Un proxy coche mais en quarantaine ne participe plus a la
        // course (voir getRaceableProxies) : le compter parmi les
        // « actifs » laissait croire qu'il tenait encore le flux.
        var raceableCount = getRaceableProxies().length;

        var quarantinedCount =
            pageConfig.proxies.filter(
                function (p) {
                    return p.enabled && isQuarantined(p);
                }
            ).length;

        var countBadge = dashboard.querySelector('.tp9-proxy-count');

        countBadge.textContent =
            raceableCount + ' / ' + pageConfig.proxies.length + tt(' actifs', ' active');

        countBadge.setAttribute('data-tp9-tip-info', '');

        countBadge.setAttribute(
            'data-tp9-tip',
            raceableCount + tt(' proxy(s) en course', raceableCount > 1 ? ' proxies racing' : ' proxy racing')
        );

        countBadge.setAttribute(
            'data-tp9-tip-sub',
            tt(
                'Sur ' + pageConfig.proxies.length + ' configurés' +
                (quarantinedCount
                    ? ', dont ' + quarantinedCount +
                        ' coché(s) mais en quarantaine, donc écarté(s) de la course.'
                    : '.'),
                'Out of ' + pageConfig.proxies.length + ' configured' +
                (quarantinedCount
                    ? ', including ' + quarantinedCount + ' checked but quarantined, so out of the race.'
                    : '.')
            )
        );

        renderProxyWarning(raceableCount);

        // En dessous d'une dizaine de proxys, un champ de recherche
        // est du décor : les groupes suffisent largement à s'y
        // retrouver.
        dashboard.querySelector('.tp9-proxy-search-toggle').style.display =
            pageConfig.proxies.length >= PROXY_SEARCH_MIN ? '' : 'none';

        renderProxyList();

        renderDashboardSettings();
        translateStatic(dashboard);
        syncLangFlags();
    }

    // Plus aucun proxy en course : le flux repartira chez Twitch
    // (donc avec les pubs), ou echouera si le repli est coupe. Le
    // menu ne le disait nulle part — seule une alerte au clic sur
    // « Tester » le signalait, donc trop tard et au mauvais endroit.
    function renderProxyWarning(raceableCount) {
        var warning = dashboard.querySelector('.tp9-proxy-warning');

        if (!warning) {
            return;
        }

        if (raceableCount > 0) {
            warning.style.display = 'none';

            return;
        }

        var enabledCount =
            pageConfig.proxies.filter(
                function (p) {
                    return p.enabled;
                }
            ).length;

        // Tout decoche et tout en quarantaine donnent le meme
        // resultat, mais pas la meme chose a faire : on nomme la
        // cause reelle plutot qu'un message unique et vague.
        var cause = enabledCount
            ? tt('Tous les proxys activés sont en quarantaine', 'All enabled proxies are quarantined')
            : tt('Aucun proxy activé', 'No proxy enabled');

        var consequence = pageConfig.fallback
            ? tt('la lecture repassera par Twitch, pubs comprises.', 'playback will go back through Twitch, ads included.')
            : tt('le repli étant désactivé, la lecture échouera.', 'fallback is off, so playback will fail.');

        warning.innerHTML =
            '<span>' +
                escapeHTML(cause + ' : ' + consequence) +
            '</span>';

        warning.style.display = 'flex';
    }

    // ------------------------------------------------------------
    // GROUPES DE PROXYS
    // ------------------------------------------------------------
    //
    // Treize proxys en une seule liste plate, c'était illisible. Ils
    // sont maintenant regroupés par région — l'information existait
    // déjà (getProxyRegion, qui se fie à l'id et pas au nom).
    //
    // Conséquence assumée : le tri automatique par ping ne classe
    // plus la liste entière, il classe l'intérieur de chaque groupe.
    // On perd « le plus rapide est tout en haut », on gagne de
    // pouvoir replier une région entière.

    var PROXY_GROUPS_KEY = 'twitchProxyGroupsV1';

    var PROXY_SEARCH_MIN = 10;

    var PROXY_GROUPS = [
        { id: 'eu', label: 'Europe', icon: '🇪🇺', accent: '#4fc3f7' },
        { id: 'na', label: 'Amérique du Nord', icon: '🇺🇸', accent: '#ff9d4d' },
        { id: 'as', label: 'Asie', icon: '🌏', accent: '#00d084' },
        // Plus aucun relais n'y tombe : lb-sa est à New York et sert
        // du CDN NA. Le groupe reste déclaré pour le jour où un vrai
        // relais sud-américain apparaîtrait — renderProxyList saute
        // de toute façon les groupes vides.
        { id: 'sa', label: 'Amérique du Sud', icon: '🌎', accent: '#ff8fd6' },
        { id: 'custom', label: 'Perso', icon: '⚙️', accent: '#bf94ff' },
        { id: 'other', label: 'Autres', icon: '📡', accent: '#9147ff' },
        { id: 'quarantine', label: 'En quarantaine', icon: '💤', accent: '#ffcf7a' }
    ];

    function loadCollapsedGroups() {
        try {
            var saved = localStorage.getItem(PROXY_GROUPS_KEY);

            if (saved) {
                return JSON.parse(saved) || {};
            }
        } catch (e) {}

        // La quarantaine est repliée d'office : ce sont justement
        // les proxys dont il n'y a rien à attendre.
        return { quarantine: true };
    }

    var collapsedGroups = loadCollapsedGroups();

    var proxySearchQuery = '';

    function saveCollapsedGroups() {
        try {
            localStorage.setItem(PROXY_GROUPS_KEY, JSON.stringify(collapsedGroups));
        } catch (e) {}
    }

    // La quarantaine passe avant tout le reste : un proxy écarté de
    // la course n'a plus rien à faire au milieu de sa région.
    function getProxyGroupId(proxy) {
        if (proxy.quarantine) {
            return 'quarantine';
        }

        if (proxy.custom) {
            return 'custom';
        }

        return getProxyRegion(proxy) || 'other';
    }

    function renderProxyList() {
        var list = dashboard.querySelector('.tp9-proxy-list');

        list.innerHTML = '';

        var query = proxySearchQuery.trim().toLowerCase();

        var buckets = {};

        pageConfig.proxies.forEach(function (proxy) {
            if (query && proxy.name.toLowerCase().indexOf(query) === -1) {
                return;
            }

            var groupId = getProxyGroupId(proxy);

            buckets[groupId] = buckets[groupId] || [];

            buckets[groupId].push(proxy);
        });

        var shown = 0;

        PROXY_GROUPS.forEach(function (group) {
            var proxies = buckets[group.id];

            if (!proxies || !proxies.length) {
                return;
            }

            shown += proxies.length;

            // Une recherche en cours déplie tout : cacher un
            // résultat derrière un groupe replié n'aurait aucun sens.
            var collapsed = !query && !!collapsedGroups[group.id];

            var groupEl = document.createElement('div');

            groupEl.className = 'tp9-group' + (collapsed ? ' tp9-group-collapsed' : '');

            groupEl.style.setProperty('--accent', group.accent);

            var groupEnabled = proxies.filter(function (proxy) {
                return proxy.enabled;
            }).length;

            groupEl.innerHTML =
                '<div class="tp9-group-head">' +
                    '<span class="tp9-group-caret">' + tp9Icon(13, TP9_ICON_PATHS.caret) + '</span>' +
                    '<span class="tp9-group-name">' +
                        escapeHTML(group.label) +
                    '</span>' +
                    '<button type="button" class="tp9-group-count"' +
                        ' data-tp9-tip="Tout activer ou tout désactiver"' +
                        ' data-tp9-tip-sub="' + tt('Agit sur les ' + proxies.length + ' proxys de ce groupe.', 'Applies to the ' + proxies.length + (proxies.length > 1 ? ' proxies' : ' proxy') + ' of this group.') + '">' +
                        groupEnabled + '/' + proxies.length +
                    '</button>' +
                '</div>' +
                '<div class="tp9-group-body"></div>';

            var body = groupEl.querySelector('.tp9-group-body');

            proxies.forEach(function (proxy) {
                body.appendChild(buildProxyRow(proxy));
            });

            groupEl
                .querySelector('.tp9-group-head')
                .addEventListener('click', function (event) {

                    // Même piège que partout dans ce menu : la ligne
                    // est reconstruite juste après, donc si le clic
                    // continuait à remonter, le listener global
                    // « clic en dehors » ne retrouverait plus son
                    // ancêtre #tp9-dashboard et fermerait tout.
                    event.stopPropagation();

                    collapsedGroups[group.id] = !collapsedGroups[group.id];

                    saveCollapsedGroups();

                    renderProxyList();
                });

            groupEl
                .querySelector('.tp9-group-count')
                .addEventListener('click', function (event) {

                    // Coupe aussi la remontée vers l'en-tête, sinon
                    // le groupe se replierait dans la foulée.
                    event.stopPropagation();

                    var turnOn = groupEnabled < proxies.length;

                    proxies.forEach(function (proxy) {
                        proxy.enabled = turnOn;
                    });

                    saveConfig(pageConfig);

                    broadcastConfig();

                    renderDashboard();
                });

            list.appendChild(groupEl);
        });

        if (!shown) {
            list.innerHTML = '<div class="tp9-empty">Aucun proxy ne correspond.</div>';
        }

        markCurrentProxy();

        translateStatic(list);
    }

    // Le proxy qui sert la lecture en ce moment, marqué dans sa ligne.
    function markCurrentProxy() {
        var currentId =
            activeProxyInfo &&
            !activeProxyInfo.sansProxy &&
            !activeProxyInfo.direct &&
            activeProxyInfo.channel === getTestChannel()
                ? activeProxyInfo.proxyId
                : null;

        dashboard.querySelectorAll('.tp9-proxy').forEach(function (row) {
            var current = !!currentId && row.getAttribute('data-proxy-id') === currentId;
            var status = row.querySelector('.tp9-status');

            row.classList.toggle('tp9-proxy-current', current);

            if (status) {
                status.setAttribute('data-current', tt('En cours · ', 'In use · '));
            }
        });
    }

    // Construit la ligne d'UN proxy. Sortie de renderDashboard pour
    // que renderProxyList puisse la réutiliser groupe par groupe.
    function buildProxyRow(proxy) {
                var row =
                    document.createElement('div');

                var lastTest = proxy.lastTest;
                var channelRefusesProxies =
                    !proxy.quarantine &&
                    lastTest &&
                    !lastTest.ok &&
                    lastTest.status === 403 &&
                    isChannelProxy403(getTestChannel());

                row.className =
                    'tp9-proxy' +
                    (proxy.enabled ? '' : ' tp9-proxy-disabled') +
                    (proxy.quarantine ? ' tp9-proxy-quarantined' : '') +
                    (lastTest
                        ? (lastTest.ok
                            ? ' tp9-proxy-ok'
                            : (channelRefusesProxies ? ' tp9-proxy-vaft403' : ' tp9-proxy-error'))
                        : '');

                row.setAttribute('data-proxy-id', proxy.id);

                row.style.setProperty('--accent', getProxyAccent(proxy));

                // Variable distincte de --accent, qui reste la
                // couleur de région : l'avatar et la case à cocher
                // doivent continuer à la porter.
                row.style.setProperty('--health', getProxyHealthColor(proxy));

                var statusText = tt('Non testé', 'Not tested');

                var statusClass = 'tp9-status-never';

                if (proxy.quarantine) {
                    statusText = tt('Quarantaine', 'Quarantined');

                    statusClass = 'tp9-status-quarantine';
                } else if (lastTest) {
                    if (lastTest.ok) {
                        statusText =
                            lastTest.latency +
                            ' ms';

                        statusClass = 'tp9-status-ok';
                    } else if (channelRefusesProxies) {
                        statusText = tt('Relais VAFT', 'VAFT relay');

                        statusClass = 'tp9-status-quarantine';
                    } else {
                        statusText = lastTest.status;

                        statusClass = 'tp9-status-error';
                    }
                }

                var lastTestTitle =
                    lastTest && lastTest.timestamp
                        ? ' title="' + escapeHTML(formatTestDate(lastTest.timestamp)) + '"'
                        : '';

                var customBadge =
                    proxy.custom
                        ? '<span class="tp9-custom">CUSTOM</span>'
                        : '';

                var releaseButton =
                    proxy.quarantine
                        ? '<button class="tp9-unquarantine" type="button"' +
                            ' data-tp9-tip="Sortir de la quarantaine"' +
                            ' data-tp9-tip-sub="Le proxy est protégé 24 h avant de pouvoir y' +
                            ' retourner."' +
                            ' aria-label="Sortir de la quarantaine">' + tp9Icon(14, TP9_ICON_PATHS.unlock) + '</button>'
                        : '';

                var customList = pageConfig.proxies.filter(function (p) {
                    return p.custom;
                });
                var customCount = customList.length;
                var customIndex = customList.indexOf(proxy);
                var priorityButtons =
                    (proxy.custom && customCount > 1)
                        ? '<button class="tp9-prio tp9-prio-up" type="button"' +
                            ' data-tp9-tip="Plus prioritaire"' +
                            ' data-tp9-tip-sub="Essayés un par un dans cet ordre, 3 s chacun, avant les autres."' +
                            (customIndex === 0 ? ' disabled' : '') +
                            ' aria-label="Monter">' + tp9Icon(14, TP9_ICON_PATHS.up) + '</button>' +
                          '<button class="tp9-prio tp9-prio-down" type="button"' +
                            ' data-tp9-tip="Moins prioritaire"' +
                            (customIndex === customCount - 1 ? ' disabled' : '') +
                            ' aria-label="Descendre">' + tp9Icon(14, TP9_ICON_PATHS.down) + '</button>'
                        : '';
                var deleteButton =
                    proxy.custom
                        ? `
                            <button
                                class="tp9-delete"
                                type="button"
                                data-tp9-tip="Supprimer ce proxy"
                                aria-label="Supprimer"
                            >
                                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                                    <path d="M4 7h16"/>
                                    <path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/>
                                    <path d="M6 7l1 13a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-13"/>
                                    <path d="M10 11v6"/>
                                    <path d="M14 11v6"/>
                                </svg>
                            </button>
                        `
                        : '';

                row.innerHTML = `

                    <div class="tp9-proxy-main">

                        <input
                            type="checkbox"
                            class="tp9-enabled"
                            ${proxy.enabled ? 'checked' : ''}
                        >

                        <span
                            class="tp9-proxy-dot"
                            ${getProxyTipAttrs(proxy)}
                        ></span>

                        <div class="tp9-proxy-info">

                            <div class="tp9-proxy-name">

                                <span class="tp9-proxy-name-text">${escapeHTML(proxy.name)}</span>

                                ${customBadge}

                            </div>

                            <div
                                class="tp9-status ${statusClass}"
                                data-status="${escapeHTML(proxy.id)}"
                                ${lastTestTitle}
                            >${escapeHTML(statusText)}</div>

                        </div>

                    </div>

                    ${
                        (proxy.custom || proxy.quarantine)
                            ? '<div class="tp9-move">' + priorityButtons + releaseButton + deleteButton + '</div>'
                            : ''
                    }

                `;

                [
                    ['.tp9-prio-up', -1],
                    ['.tp9-prio-down', 1]
                ].forEach(function (pair) {
                    var button = row.querySelector(pair[0]);
                    if (!button) return;
                    button.addEventListener('click', function (event) {
                        event.stopPropagation();
                        moveCustomProxy(proxy.id, pair[1]);
                    });
                });

                function toggleProxyEnabled() {
                    proxy.enabled = !proxy.enabled;

                    saveConfig(pageConfig);

                    broadcastConfig();

                    renderDashboard();
                }

                row
                    .querySelector('.tp9-enabled')
                    .addEventListener(
                        'click',
                        function (event) {

                            // Empêche le double-toggle : le clic sur
                            // la checkbox remonte aussi jusqu'au
                            // listener du "tp9-proxy-main" ci-dessous.
                            event.stopPropagation();
                        }
                    );

                row
                    .querySelector('.tp9-enabled')
                    .addEventListener(
                        'change',
                        function (event) {
                            proxy.enabled = event.target.checked;

                            saveConfig(pageConfig);

                            broadcastConfig();

                            renderDashboard();
                        }
                    );

                // Toute la ligne (avatar, nom, statut) est cliquable
                // pour cocher/décocher le proxy, pas seulement la
                // petite case à cocher.
                row
                    .querySelector('.tp9-proxy-main')
                    .addEventListener(
                        'click',
                        function (event) {

                            // Le clic recrée la ligne via
                            // renderDashboard() (elle est détachée
                            // du DOM), donc s'il continuait à
                            // remonter, le listener global "clic en
                            // dehors du menu" ne retrouverait plus
                            // son ancêtre #tp9-dashboard via
                            // closest() et fermerait le menu à tort.
                            event.stopPropagation();

                            toggleProxyEnabled();
                        }
                    );

                if (proxy.quarantine) {
                    row
                        .querySelector('.tp9-unquarantine')
                        .addEventListener(
                            'click',
                            function (event) {

                                // Même piège que le toggle : la ligne
                                // est reconstruite juste après, donc
                                // on coupe la remontée avant, sinon le
                                // listener global "clic en dehors"
                                // referme tout le menu.
                                event.stopPropagation();

                                releaseFromQuarantine(proxy, true);

                                saveConfig(pageConfig);

                                broadcastConfig();

                                renderDashboard();
                            }
                        );
                }

                if (proxy.custom) {
                    row
                        .querySelector('.tp9-delete')
                        .addEventListener(
                            'click',
                            function (event) {

                                // Même piège que le toggle d'activation
                                // ci-dessus : la ligne est détruite par
                                // renderDashboard() dans
                                // deleteCustomProxy(), donc il faut
                                // empêcher la remontée AVANT, sinon le
                                // listener global "clic en dehors du
                                // menu" ne retrouve plus son ancêtre
                                // #tp9-dashboard et ferme tout le menu.
                                event.stopPropagation();

                                deleteCustomProxy(proxy.id);
                            }
                        );
                }

                return row;
    }

    // Tout ce qui, dans le menu, n'est pas la liste des proxys :
    // interrupteurs, listes déroulantes, bannière de sauvegarde.
    function renderDashboardSettings() {
        dashboard
            .querySelector('.tp9-fallback')
            .checked = pageConfig.fallback;

        dashboard.querySelector('.tp9-proxy-ads-only').checked =
            !!pageConfig.proxyAdsOnly;

        // Option réservée uniquement au mode Proxy : en mode Adblock, seul
        // le bloqueur sans proxy (VAFT) est utilisé et cette ligne est masquée.
        var proxyAdsRow = dashboard.querySelector('.tp9-proxy-ads-row');
        if (proxyAdsRow) {
            var proxyAdsTitle = tt('Proxy uniquement pour les pubs', 'Proxy only for ads');
            proxyAdsRow.querySelector('.tp9-proxy-ads-text').textContent = proxyAdsTitle;
            proxyAdsRow.setAttribute('data-tp9-tip', proxyAdsTitle);
            proxyAdsRow.setAttribute(
                'data-tp9-tip-sub',
                tt('Hors pub, lecture directe sur Twitch (qualité d\'origine, 2K comprise) au lieu des proxys. Pendant une pub, un proxy prend le relais.', 'Outside ads, direct playback on Twitch (original quality, 2K included) instead of proxies. During an ad, a proxy takes over.')
            );
            proxyAdsRow.style.display = (!proxiesOn() || scriptIsOff()) ? 'none' : '';
        }

        // Mode Adblock : forcée (la relance de fin de pub en a besoin
        // quand l'onglet est caché), l'interrupteur est verrouillé.
        var keepQualityBox = dashboard.querySelector('.tp9-keep-quality');
        var keepQualityForced = directPlaybackOn() && !scriptIsOff();
        keepQualityBox.checked = keepQualityForced || !!pageConfig.keepQualityInBackground;
        keepQualityBox.disabled = keepQualityForced;
        var keepQualityRow = keepQualityBox.closest('.tp9-toggle-row');
        if (keepQualityRow) {
            keepQualityRow.classList.toggle('tp9-toggle-locked', keepQualityForced);
            keepQualityRow.setAttribute(
                'data-tp9-tip-sub',
                keepQualityForced
                    ? tt('Toujours active en Adblock : sinon le lecteur ne repart pas après une pub en arrière-plan.', 'Always on in Adblock mode: otherwise the player does not resume after an ad in the background.')
                    : tt('Garde la qualité quand tu changes d\'onglet.', 'Keeps the quality when you switch tabs.')
            );
        }

        var abModesWrap = dashboard.querySelector('.tp9-ab-modes');
        if (abModesWrap) {
            abModesWrap.style.display = (proxiesOn() || scriptIsOff()) ? 'none' : '';
            var activeAbMode = pageConfig.experimentalVodAdblock
                ? 'vod'
                : (pageConfig.swapPlus ? 'swap_plus' : 'swap');
            var abModeMeta = {
                swap: {
                    title: tt('Adblock (Swap)', 'Adblock (Swap)'),
                    desc: tt(
                        'Qualité réduite possible (360p/480p) pendant les pubs · Compatible 1440p',
                        'Lower quality possible (360p/480p) during ads · 1440p compatible'
                    ),
                    tipSub: tt(
                        'Double lecteur sans pub pendant les coupures. Préserve le 1440p/HEVC ; peut descendre en 360p/480p durant la pub selon les flux disponibles.',
                        'Dual ad-free backup player during ad breaks. Keeps 1440p/HEVC; may drop to 360p/480p during ads depending on available backup feeds.'
                    )
                },
                swap_plus: {
                    title: tt('Adblock (Swap+)', 'Adblock (Swap+)'),
                    desc: tt(
                        '1080p pendant les pubs · Sans relance lecteur, fluide · 1440p incompatible',
                        '1080p during ads · No player reload, smooth · 1440p incompatible'
                    ),
                    tipSub: tt(
                        'Session ombre anonyme avec flux unique reconstruit (H.264 1080p max, principal en embed avec repli site). Secours automatique sur Swap si l\'ombre est indisponible.',
                        'Anonymous shadow session with a single spliced stream (H.264 1080p max, embed primary with site fallback). Automatically falls back to Swap if unavailable.'
                    )
                },
                vod: {
                    title: tt('Adblock (VOD)', 'Adblock (VOD)'),
                    desc: tt(
                        'Aucune pub · Sans relance · Compatible 1440p · ~30 s de délai (tchat synchro)',
                        'No ads · No reload · 1440p compatible · ~30s delay (synced chat)'
                    ),
                    tipSub: tt(
                        'Lit la VOD sans pub au plus près du direct (~30 s), synchronise le tchat et les raids, garde les Points/Drops actifs et bascule sur Swap s\'il n\'y a pas de VOD.',
                        'Plays the ad-free VOD as close to live as possible (~30s), syncs chat and raids, keeps Channel Points/Drops active, and falls back to Swap if there is no VOD.'
                    )
                }
            };
            abModesWrap.querySelectorAll('.tp9-ab-mode-card').forEach(function (card) {
                var modeKey = card.getAttribute('data-ab-mode');
                var isSelected = modeKey === activeAbMode;
                card.classList.toggle('tp9-ab-mode-active', isSelected);
                card.setAttribute('aria-checked', isSelected ? 'true' : 'false');
                var meta = abModeMeta[modeKey];
                if (meta) {
                    var tEl = card.querySelector('.tp9-ab-mode-title');
                    var dEl = card.querySelector('.tp9-ab-mode-desc');
                    if (tEl) tEl.textContent = meta.title;
                    if (dEl) dEl.textContent = meta.desc;
                    card.setAttribute('data-tp9-tip', meta.title);
                    card.setAttribute('data-tp9-tip-sub', meta.tipSub);
                }
            });
        }

        var expVodChatBadgeBox = dashboard.querySelector('.tp9-exp-vod-chat-badge');
        if (expVodChatBadgeBox) {
            expVodChatBadgeBox.checked = !!pageConfig.showVodChatSyncBadge;
        }
        var expVodChatBadgeRow = dashboard.querySelector('.tp9-exp-vod-chat-badge-row');
        if (expVodChatBadgeRow) {
            var expVodChatBadgeTitle = tt('Afficher « Synchro tchat VOD »', 'Show "VOD chat sync" badge');
            var expVodChatBadgeTextEl = expVodChatBadgeRow.querySelector('.tp9-exp-vod-chat-badge-text');
            if (expVodChatBadgeTextEl) expVodChatBadgeTextEl.textContent = expVodChatBadgeTitle;
            expVodChatBadgeRow.setAttribute('data-tp9-tip', expVodChatBadgeTitle);
            expVodChatBadgeRow.setAttribute(
                'data-tp9-tip-sub',
                tt(
                    'Affiche la mention « Synchro tchat VOD » et le décalage exact (-XX s) en bas du tchat. La synchronisation du tchat reste active même si ce bandeau est caché.',
                    'Displays the "VOD chat sync" badge and exact delay (-XXs) at the bottom of chat. Chat sync stays active even when this badge is hidden.'
                )
            );
            expVodChatBadgeRow.style.display = (proxiesOn() || scriptIsOff() || !pageConfig.experimentalVodAdblock) ? 'none' : '';
        }

        var customPlayerBox = dashboard.querySelector('.tp9-custom-player');
        var customPlayerForced = typeof expVodAdblockOn === 'function' && expVodAdblockOn();
        customPlayerBox.checked = customPlayerForced || isCustomPlayerOn();
        customPlayerBox.disabled = customPlayerForced;
        var customPlayerRow = customPlayerBox.closest('.tp9-toggle-row');
        if (customPlayerRow) {
            customPlayerRow.classList.toggle('tp9-toggle-locked', customPlayerForced);
        }
        var modeSwitch = dashboard.querySelector('.tp9-mode-switch');
        var currentMode = scriptIsOff() ? 'off' : (proxiesOn() ? 'proxy' : 'adblock');
        modeSwitch.classList.toggle('tp9-mode-adblock', currentMode === 'adblock');
        modeSwitch.classList.toggle('tp9-mode-off', currentMode === 'off');
        modeSwitch.querySelectorAll('.tp9-mode-btn').forEach(function (button) {
            var on = button.getAttribute('data-mode') === currentMode;
            button.classList.toggle('tp9-mode-active', on);
            button.setAttribute('aria-checked', on ? 'true' : 'false');
        });
        dashboard.classList.toggle('tp9-no-proxy', !proxiesOn() || scriptIsOff());
        dashboard.classList.toggle('tp9-script-off', scriptIsOff());
        renderAdblockStats();

        var statsOn = pageConfig.statsEnabled !== false;
        var statsAskBox = dashboard.querySelector('.tp9-stats-ask');
        // Question en cours : la case reste décochée tant qu'on n'a pas répondu.
        dashboard.querySelector('.tp9-stats-enabled').checked =
            statsOn && !(statsAskBox && statsAskBox.style.display === 'block');
        var openStatsButton = dashboard.querySelector('.tp9-open-stats');
        if (openStatsButton) openStatsButton.style.display = statsOn ? '' : 'none';
        var openStatsBigBtn = dashboard.querySelector('.tp9-open-stats-big');
        if (openStatsBigBtn) openStatsBigBtn.style.display = statsOn ? '' : 'none';
        var backupRow = dashboard.querySelector('.tp9-auto-backup-row');
        if (backupRow) backupRow.style.display = statsOn ? '' : 'none';
        dashboard.querySelector('.tp9-hide-turbo').checked = !!pageConfig.hideTwitchTurbo;
        dashboard.querySelector('.tp9-hide-subs').checked = !!pageConfig.hideTwitchSubButtons;
        dashboard.querySelector('.tp9-hide-promo').checked = !!pageConfig.hideTwitchPromo;
        dashboard.querySelector('.tp9-tooltips-box').checked = pageConfig.tooltips !== false;

        dashboard
            .querySelector('.tp9-auto-backup')
            .checked = !!pageConfig.autoBackupStats;

        // Sans File System Access (Firefox), un script ne PEUT PAS
        // réécrire un fichier tout seul : ici `autoBackupStats` ne
        // pilote donc que la bannière de rappel. On renomme la
        // ligne pour dire ce qu'elle fait vraiment — la masquer
        // supprimerait le seul moyen de faire taire ce rappel.
        var autoBackupRow = dashboard.querySelector('.tp9-auto-backup-row');

        if (autoBackupRow) {
            var canWriteFile = supportsFileBackup();

            autoBackupRow.querySelector('.tp9-auto-backup-label').textContent =
                canWriteFile
                    ? tt('Sauvegarde auto des stats', 'Auto backup of stats')
                    : tt('Rappel de sauvegarde', 'Backup reminder');

            autoBackupRow.setAttribute(
                'data-tp9-tip',
                canWriteFile
                    ? tt('Sauvegarde automatique', 'Automatic backup')
                    : tt('Rappel de sauvegarde', 'Backup reminder')
            );

            autoBackupRow.setAttribute(
                'data-tp9-tip-sub',
                canWriteFile
                    ? tt('Réécrit ton fichier de sauvegarde toutes les 15 minutes.', 'Rewrites your backup file every 15 minutes.')
                    : tt('Ton navigateur bloque l\'écriture : le script te rappelle de sauvegarder.', 'Your browser blocks file writing: the script reminds you to back up.')
            );
        }

        updateBackupUI();

        dashboard
            .querySelector('.tp9-timeout-select')
            .value =
            String(pageConfig.timeout);

        dashboard
            .querySelector('.tp9-cache-select')
            .value =
            String(pageConfig.cacheDelay || DEFAULT_CACHE_DELAY);

        // Mise à jour des fonctionnalités BTTV / Lecteur / Tchat / Auto
        [
            ['.tp9-per-streamer-vol', pageConfig.perStreamerVolume !== false],
            ['.tp9-audio-boost', !!pageConfig.audioBoost],
            ['.tp9-audio-norm', !!pageConfig.audioNormalize],
            ['.tp9-wheel-lock', pageConfig.wheelVolumeLock !== false],
            ['.tp9-player-tools', pageConfig.playerTools !== false],
            ['.tp9-vod-sub-bypass', pageConfig.vodSubOnlyBypass !== false],
            ['.tp9-vod-audio-recovery', pageConfig.vodAudioRecovery !== false],
            ['.tp9-no-live-vod-resume', !!pageConfig.noLiveVodResume],
            ['.tp9-no-home-autoplay', !!pageConfig.noHomeAutoplay],
            ['.tp9-no-offline-autoplay', !!pageConfig.noOfflineAutoplay],
            ['.tp9-no-vod-autoplay', !!pageConfig.noVodAutoplay],
            ['.tp9-bttv-emotes', pageConfig.bttvEmotes !== false],
            ['.tp9-stv-emotes', pageConfig.stvEmotes !== false],
            ['.tp9-gif-emotes', pageConfig.gifEmotes !== false],
            ['.tp9-zw-emotes', pageConfig.zeroWidthEmotes !== false],
            ['.tp9-emote-menu', pageConfig.emoteMenu !== false],
            ['.tp9-tab-complete', pageConfig.tabComplete !== false],
            ['.tp9-colon-ac', pageConfig.colonAutocomplete !== false],
            ['.tp9-emote-hover', pageConfig.emoteHover !== false],
            ['.tp9-big-emotes', !!pageConfig.bigEmotes],
            ['.tp9-split-chat', pageConfig.splitChat !== false],
            ['.tp9-chat-left', !!pageConfig.chatOnLeft],
            ['.tp9-reverse-chat', !!pageConfig.reverseChat],
            ['.tp9-anon-chat', !!pageConfig.anonChat],
            ['.tp9-role-hl', pageConfig.roleHighlights !== false],
            ['.tp9-chat-ts', !!pageConfig.chatTimestamps],
            ['.tp9-show-deleted', pageConfig.showDeleted !== false],
            ['.tp9-uncensor-chat', pageConfig.uncensorChat !== false],
            ['.tp9-readable-colors', pageConfig.readableColors !== false],
            ['.tp9-anti-spam', pageConfig.antiSpam !== false],
            ['.tp9-slow-chat', !!pageConfig.slowChat],
            ['.tp9-hover-pause', pageConfig.hoverPause !== false],
            ['.tp9-up-arrow', pageConfig.upArrowHistory !== false],
            ['.tp9-dblclick-reply', !!pageConfig.dblClickReply],
            ['.tp9-reply-nav', pageConfig.replyThreadNav !== false],
            ['.tp9-hide-badges', !!pageConfig.hideBadges],
            ['.tp9-hide-notices', !!pageConfig.hideChatNotices],
            ['.tp9-hl-mentions', pageConfig.highlightMentions !== false],
            ['.tp9-highlight-kw', pageConfig.highlightKeywords !== false],
            ['.tp9-hl-sound', !!pageConfig.highlightSound],
            ['.tp9-bot-badges', pageConfig.botBadges !== false],
            ['.tp9-hide-bots', !!pageConfig.hideBots],
            ['.tp9-blacklist-kw', pageConfig.blacklistKeywords !== false],
            ['.tp9-auto-points', pageConfig.autoPoints !== false],
            ['.tp9-auto-drops', pageConfig.autoDrops !== false],
            ['.tp9-anti-raid', !!pageConfig.antiRaid],
            ['.tp9-close-banners', !!pageConfig.closeBanners],
            ['.tp9-sidebar-preview', pageConfig.sidebarPreview !== false],
            ['.tp9-expand-sidebar', !!pageConfig.autoExpandSidebar],
            ['.tp9-expand-home-live', !!pageConfig.autoExpandHomeLive],
            ['.tp9-hide-offline', !!pageConfig.hideOfflineChannels],
            ['.tp9-hide-for-you', !!pageConfig.hideForYou],
            ['.tp9-hide-luna', !!pageConfig.hideLuna],
            ['.tp9-hide-recom', !!pageConfig.hideRecom],
            ['.tp9-hide-categories', pageConfig.hideCategories !== false],
            ['.tp9-hide-chat-carousel', !!pageConfig.hideChatCarousel]
        ].forEach(function (pair) {
            var el = dashboard.querySelector(pair[0]);
            if (el) el.checked = pair[1];
        });

        var curStep = dvrWheelStep();
        dashboard.querySelectorAll('.tp9-wheel-step-btn').forEach(function (btn) {
            btn.classList.toggle('tp9-step-active', parseInt(btn.getAttribute('data-step'), 10) === curStep);
        });

        var splitColEl = dashboard.querySelector('.tp9-split-color');
        if (splitColEl) splitColEl.value = pageConfig.splitChatColor || '#9147ff';
        var hlColEl = dashboard.querySelector('.tp9-hl-color');
        if (hlColEl) hlColEl.value = pageConfig.highlightColor || '#9147ff';
        var slowRateEl = dashboard.querySelector('.tp9-slow-chat-rate');
        if (slowRateEl) slowRateEl.value = String(pageConfig.slowChatRate || 2);
        var hoverModeEl = dashboard.querySelector('.tp9-hover-pause-mode');
        if (hoverModeEl) hoverModeEl.value = pageConfig.hoverPauseMode === 'keep' ? 'keep' : 'always';

        updateMenuVolumeUI();
        updateQuickStatsPane();
        renderKeywordTags('hl');
        renderKeywordTags('bl');
        renderKeywordTags('cat');

        updateActiveProxyDisplay();
    }

    // ============================================================
    // DATE DU TEST
    // ============================================================

    function formatTestDate(timestamp) {
        try {
            var date = new Date(timestamp);

            return (
                tt('testé ', 'tested ') +
                date.toLocaleTimeString(uiLocale(),
                    {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit'
                    }
                )
            );
        } catch (e) {
            return '';
        }
    }

    // Affiche le proxy réellement utilisé par le Worker pour la
    // lecture en cours (remonté via BroadcastChannel), à ne pas
    // confondre avec les résultats de l'auto-test ci-dessus.
    function updateActiveProxyDisplay() {
        if (!dashboard) {
            return;
        }

        var hero =
            dashboard.querySelector('.tp9-hero');

        if (!hero) {
            return;
        }

        var valueEl = hero.querySelector('.tp9-hero-value');
        var subEl = hero.querySelector('.tp9-hero-sub');
        var metaEl = hero.querySelector('.tp9-hero-meta');

        var channel = getTestChannel();

        markCurrentProxy();

        hero.classList.remove('tp9-hero-live', 'tp9-hero-direct', 'tp9-hero-idle', 'tp9-hero-vaft403');

        subEl.textContent = '';

        if (scriptIsOff()) {
            hero.classList.add('tp9-hero-idle');

            valueEl.textContent = tt('Protection désactivée', 'Protection disabled');

            subEl.textContent = tt('Twitch fonctionne sans le script', 'Twitch runs without the script');

            metaEl.textContent = '';

            return;
        }

        // Chaîne qui refuse les proxys externes en erreur 403 (flux protégé) :
        // même si aucun message activeProxy n'est encore arrivé ou si on est
        // en mode Proxy / Proxy pendant les pubs, on affiche clairement que
        // le bloqueur interne sans proxy (VAFT) a pris le relais et pourquoi.
        var vaft403Active =
            channel &&
            (proxiesOn() || proxyAdsOnlyOn()) &&
            isChannelProxy403(channel) &&
            !(activeProxyInfo && activeProxyInfo.channel === channel && activeProxyInfo.proxyId && !activeProxyInfo.direct && !activeProxyInfo.sansProxy);

        if (vaft403Active) {
            hero.classList.add('tp9-hero-live', 'tp9-hero-vaft403');

            valueEl.textContent = tt(
                '🛡️ Relais Adblock (VAFT) actif sur ' + channel,
                '🛡️ Adblock Relay (VAFT) active on ' + channel
            );

            subEl.textContent = tt(
                'Twitch refuse les proxys sur cette chaîne (erreur 403 · flux protégé). Les pubs restent bloquées sans proxy et les proxys reprendront sur les autres chaînes.',
                'Twitch rejects proxies on this channel (error 403 · protected stream). Ads remain blocked without proxy and proxies will resume on other channels.'
            );

            metaEl.textContent = formatThroughput(getLiveThroughputBps()) || '';

            return;
        }

        // Rien remonté par le Worker pour CETTE chaîne : la lecture
        // n'a pas encore démarré. On le dit plutôt que de masquer la
        // carte — un haut de menu qui apparaît et disparaît ferait
        // sauter tout le reste sous le curseur.
        if (!activeProxyInfo || !channel || activeProxyInfo.channel !== channel) {
            if (channel && typeof expVodIsPlayingVod === 'function' && expVodIsPlayingVod()) {
                hero.classList.add('tp9-hero-live');
                valueEl.textContent = tt('Adblock VOD actif', 'VOD Adblock on');
                var expOff0 = Math.max(1, Math.round(dvrCurrentOffset()));
                subEl.textContent = tt(
                    'VOD sans pub (~' + expOff0 + ' s du direct) · Tchat synchronisé',
                    'Ad-free VOD (~' + expOff0 + 's behind live) · Synced chat'
                );
                metaEl.textContent = formatThroughput(getLiveThroughputBps()) || '';
                return;
            }
            hero.classList.add('tp9-hero-idle');

            valueEl.textContent = tt('En attente du flux…', 'Waiting for the stream…');

            metaEl.textContent = '';

            return;
        }

        if (activeProxyInfo.sansProxy) {
            hero.classList.add('tp9-hero-live');
            if (typeof expVodAdblockOn === 'function' && expVodAdblockOn()) {
                if (typeof expVodIsPlayingVod === 'function' && expVodIsPlayingVod()) {
                    var expOff = Math.max(1, Math.round(dvrCurrentOffset()));
                    valueEl.textContent = tt('Adblock VOD actif', 'VOD Adblock on');
                    subEl.textContent = tt(
                        'VOD sans pub (~' + expOff + ' s du direct) · Tchat synchronisé',
                        'Ad-free VOD (~' + expOff + 's behind live) · Synced chat'
                    );
                } else {
                    valueEl.textContent = tt('Adblock (Experimental)', 'Adblock (Experimental)');
                    subEl.textContent = tt(
                        'Pas de VOD prête · Repli VAFT classique actif',
                        'No VOD ready · Classic VAFT fallback active'
                    );
                }
                metaEl.textContent = formatThroughput(getLiveThroughputBps()) || '';
                return;
            }
            // En mode Adblock, seul VAFT est actif ("Adblock actif").
            // En mode Proxy avec l'option dédiée, le titre indique "Proxy pendant les pubs".
            valueEl.textContent = proxyAdsOnlyOn()
                ? tt('Proxy pendant les pubs', 'Proxy during ads')
                : tt('Adblock actif', 'Adblock on');
            subEl.textContent = tt('Lecture directe sur Twitch', 'Direct playback on Twitch');
            // La pub en cours se lit déjà sur le badge du lecteur et dans
            // l'encart Adblock plus bas : ici, le débit seul.
            metaEl.textContent = formatThroughput(getLiveThroughputBps()) || '';
            return;
        }
        if (activeProxyInfo.direct) {
            hero.classList.add('tp9-hero-direct');

            valueEl.textContent = tt('Twitch en direct', 'Twitch direct');

            subEl.textContent = tt('Aucun proxy disponible', 'No proxy available');

            metaEl.textContent = '';

            return;
        }

        hero.classList.add('tp9-hero-live');

        valueEl.textContent = activeProxyInfo.proxyName;

        var proxy =
            pageConfig.proxies.find(
                function (p) {
                    return p.id === activeProxyInfo.proxyId;
                }
            );

        // Latence de la course RÉELLEMENT gagnée par ce proxy si le
        // Worker l'a remontée : c'est ce que la lecture a vraiment
        // coûté. À défaut seulement, celle du dernier test provoqué.
        var latencyText = null;

        if (typeof activeProxyInfo.latency === 'number') {
            latencyText = activeProxyInfo.latency + ' ms';
        } else if (proxy && proxy.lastTest && proxy.lastTest.ok) {
            latencyText = proxy.lastTest.latency + ' ms';
        }

        // Le débit, lui, ne vient pas du proxy mais des octets que le
        // Worker remonte toutes les 5 s. La carte "Bande passante
        // totale" du dashboard précise elle-même qu'elle n'est pas le
        // débit actuel : le voici, au seul endroit où il a du sens.
        var throughputText = formatThroughput(getLiveThroughputBps());

        subEl.textContent =
            tt('Flux via le proxy', 'Stream through the proxy') +
            (latencyText ? ' · ' + latencyText : '');

        metaEl.textContent = throughputText || '';
    }

    // ============================================================
    // AJOUT PROXY
    // ============================================================

function showAddProxyForm() {
    if (!dashboard) {
        return;
    }

    var container =
        dashboard.querySelector('.tp9-add-container');

    if (!container) {
        return;
    }

    // Évite d'ouvrir plusieurs formulaires
    if (container.querySelector('.tp9-add-form')) {
        return;
    }

    container.innerHTML = `

        <div class="tp9-add-form">

            <div class="tp9-add-form-header">
                <span class="tp9-add-form-title">Ajouter un proxy</span>
            </div>

            <div class="tp9-add-field">

                <label for="tp9-new-name">
                    Nom
                </label>

                <input
                    id="tp9-new-name"
                    type="text"
                    class="tp9-new-name"
                    placeholder="Mon proxy"
                    autocomplete="off"
                >

            </div>

            <div class="tp9-add-field">

                <label for="tp9-new-url">
                    URL
                </label>

                <input
                    id="tp9-new-url"
                    type="text"
                    class="tp9-new-url"
                    placeholder="https://exemple.com/live/{channel}"
                    autocomplete="off"
                >

                <div class="tp9-help">
                    L'URL doit contenir
                    <code>{channel}</code>
                </div>

            </div>

            <div class="tp9-form-error"></div>

            <div class="tp9-add-form-actions">

                <button
                    class="tp9-cancel-add"
                    type="button"
                >
                    Annuler
                </button>

                <button
                    class="tp9-confirm-add"
                    type="button"
                >
                    Ajouter
                </button>

            </div>

        </div>

    `;

    translateStatic(container);

    var nameInput =
        container.querySelector('.tp9-new-name');

    var urlInput =
        container.querySelector('.tp9-new-url');

    var error =
        container.querySelector('.tp9-form-error');

    // ------------------------------------------------------------
    // ANNULER
    // ------------------------------------------------------------

    container
        .querySelector('.tp9-cancel-add')
        .addEventListener(
            'click',
            function (event) {

                // Le clic vide le conteneur (le bouton lui-même est
                // détaché du DOM) : s'il continuait à remonter, le
                // listener global "clic en dehors du menu" ne
                // retrouverait plus son ancêtre #tp9-dashboard via
                // closest() et fermerait tout le menu à tort.
                event.stopPropagation();

                container.innerHTML = '';

                renderDashboard();
            }
        );

    // ------------------------------------------------------------
    // AJOUTER
    // ------------------------------------------------------------

    container
        .querySelector('.tp9-confirm-add')
        .addEventListener(
            'click',
            function (event) {
                event.stopPropagation();

                var name = nameInput.value.trim();

                var url = urlInput.value.trim();

                // ------------------------------------------------
                // Validation nom
                // ------------------------------------------------

                if (!name) {
                    error.textContent = tt('Veuillez entrer un nom.', 'Please enter a name.');

                    nameInput.focus();

                    return;
                }

                // ------------------------------------------------
                // Validation URL
                // ------------------------------------------------

                if (!url) {
                    error.textContent = tt('Veuillez entrer une URL.', 'Please enter a URL.');

                    urlInput.focus();

                    return;
                }

                if (
                    url.indexOf(
                        '{channel}'
                    ) === -1
                ) {
                    error.textContent =
                        tt("L'URL doit contenir {channel}.", 'The URL must contain {channel}.');

                    urlInput.focus();

                    return;
                }

                // Même contrôle qu'à l'import : voir isProxyURLValid.
                if (!isProxyURLValid(url)) {
                    error.textContent = tt('URL invalide.', 'Invalid URL.');
                    urlInput.focus();
                    return;
                }
                if (/^http:\/\//i.test(url)) {
                    error.textContent =
                        tt(
                            'Adresse en http:// : Twitch étant en https, le navigateur la bloque. ' +
                        'Il faut une adresse en https:// avec un certificat valide.',
                            'http:// address: Twitch uses https, so the browser blocks it. ' +
                            'You need an https:// address with a valid certificate.'
                        );
                    urlInput.focus();
                    return;
                }
                // ------------------------------------------------
                // Empêche les doublons
                // ------------------------------------------------

                var duplicate =
                    pageConfig.proxies.some(
                        function (proxy) {
                            return (
                                proxy.url === url ||
                                (
                                    proxy.name &&
                                    proxy.name
                                        .toLowerCase() ===
                                    name.toLowerCase()
                                )
                            );
                        }
                    );

                if (duplicate) {
                    error.textContent =
                        tt('Un proxy avec ce nom ou cette URL existe déjà.', 'A proxy with this name or URL already exists.');

                    return;
                }

                // ------------------------------------------------
                // Création
                // ------------------------------------------------

                var newProxy = {
                    id:
                        generateCustomProxyId(),

                    name:
                        name,

                    url:
                        url,

                    enabled:
                        true,

                    custom:
                        true,

                    lastTest:
                        null
                };

                pageConfig.proxies.push(newProxy);

                saveConfig(pageConfig);

                broadcastConfig();

                /*
                 * Très important :
                 * on détruit uniquement le formulaire.
                 * Le reste du dashboard n'est jamais supprimé.
                 */

                container.innerHTML = '';

                renderDashboard();
            }
        );

    // ------------------------------------------------------------
    // ENTER = AJOUTER
    // ------------------------------------------------------------

    urlInput.addEventListener(
        'keydown',
        function (event) {
            if (event.key === 'Enter') {
                container
                    .querySelector('.tp9-confirm-add')
                    .click();
            }
        }
    );

    nameInput.focus();
}

    // ============================================================
    // SUPPRESSION PROXY CUSTOM
    // ============================================================

    function deleteCustomProxy(id) {
        var proxy =
            pageConfig.proxies.find(
                function (p) {
                    return p.id === id;
                }
            );

        if (!proxy) {
            return;
        }

        if (!proxy.custom) {
            return;
        }

        if (
            !confirm(
                tt('Supprimer le proxy "' + proxy.name + '" ?', 'Delete the proxy "' + proxy.name + '"?')
            )
        ) {
            return;
        }

        pageConfig.proxies =
            pageConfig.proxies.filter(
                function (p) {
                    return p.id !== id;
                }
            );

        saveConfig(pageConfig);

        broadcastConfig();

        renderDashboard();
    }

    // Le pictogramme 🗑 s'affiche en carré vide sur le système de
    // l'utilisateur, comme 🗓 avant lui : on réutilise l'icône
    // vectorielle déjà employée pour supprimer un proxy
    // personnalisé, identique partout et sans dépendance aux polices
    // emoji.
    function trashIconSVG(size) {
        return (
            '<svg width="' + size + '" height="' + size + '"' +
            ' viewBox="0 0 24 24" fill="none" stroke="currentColor"' +
            ' stroke-width="2.2" stroke-linecap="round"' +
            ' stroke-linejoin="round" aria-hidden="true">' +
                '<path d="M4 7h16"/>' +
                '<path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/>' +
                '<path d="M6 7l1 13a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-13"/>' +
                '<path d="M10 11v6"/>' +
                '<path d="M14 11v6"/>' +
            '</svg>'
        );
    }

    // ------------------------------------------------------------
    // INFOBULLES MAISON
    // ------------------------------------------------------------
    //
    // Les attributs `title` du navigateur ont trois défauts ici :
    // ils sont dessinés par le navigateur (donc impossibles à
    // styler), ils n'apparaissent qu'après environ une seconde, et
    // surtout ils disparaissent dès que le dashboard se rafraîchit
    // en silence — renderStatsDashboard(true) remplace tout le
    // contenu, donc l'élément survolé est détruit sous le curseur
    // (et son mouseleave ne part jamais).
    //
    // On les remplace par un attribut `data-tp9-tip` (+ un
    // `data-tp9-tip-sub` facultatif pour une seconde ligne) et une
    // bulle unique qui vit HORS du conteneur reconstruit, ancrée
    // au-dessus de l'élément qu'elle décrit.

    var tooltipElement = null;
    var tooltipTarget = null;

    // Dernière position connue du curseur : sert à retrouver
    // l'élément survolé après un rafraîchissement silencieux.
    var tooltipPointer = { x: -1, y: -1 };

    function ensureTooltip() {
        if (tooltipElement) {
            return tooltipElement;
        }

        // Feuille de style autonome : la bulle sert aussi bien au
        // popup qu'au dashboard, qui n'injectent pas le même CSS.
        if (!document.getElementById('tp9-tip-style')) {
            var style = document.createElement('style');

            style.id = 'tp9-tip-style';

            style.textContent = `

                #tp9-tip {
                    position: fixed;
                    left: 0;
                    top: 0;
                    z-index: 2147483647;
                    max-width: 260px;
                    padding: 6px 10px;
                    border-radius: 8px;
                    background: #17171c;
                    border: 1px solid rgba(255,255,255,.12);
                    box-shadow: 0 6px 18px rgba(0,0,0,.45);
                    color: #efeff1;
                    font-family: "Inter", Arial, sans-serif;
                    font-size: 11.5px;
                    line-height: 1.35;
                    pointer-events: none;
                    opacity: 0;
                    transform: translateY(3px);
                    transition: opacity .1s ease, transform .1s ease;
                }

                #tp9-tip.tp9-tip-visible {
                    opacity: 1;
                    transform: none;
                }

                .tp9-tip-title {
                    font-weight: 700;
                    white-space: nowrap;
                }

                .tp9-tip-sub {
                    margin-top: 2px;
                    color: #a9a9b0;
                    font-size: 11px;
                }

                .tp9-tip-sub:empty {
                    display: none;
                }

            `;

            document.head.appendChild(style);
        }

        tooltipElement = document.createElement('div');

        tooltipElement.id = 'tp9-tip';

        tooltipElement.innerHTML =
            '<div class="tp9-tip-title"></div>' +
            '<div class="tp9-tip-sub"></div>';

        document.body.appendChild(tooltipElement);

        return tooltipElement;
    }

    function positionTooltip(el, tip) {
        var rect = el.getBoundingClientRect();
        var tipRect = tip.getBoundingClientRect();

        var left = rect.left + (rect.width - tipRect.width) / 2;

        var top = rect.top - tipRect.height - 8;

        // Pas la place au-dessus (ligne tout en haut du panneau) :
        // on bascule en dessous plutôt que de sortir de l'écran.
        if (top < 4) {
            top = rect.bottom + 8;
        }

        var maxLeft = window.innerWidth - tipRect.width - 6;

        tip.style.left = Math.max(6, Math.min(left, maxLeft)) + 'px';
        tip.style.top = top + 'px';
    }

    // Réglage « Infobulles » coupé : seules restent les bulles qui
    // donnent une information (data-tp9-tip-info : temps survolé,
    // chiffres des graphiques, médailles…), pas celles qui expliquent.
    function tooltipsEnabled() {
        return typeof pageConfig === 'undefined' || !pageConfig ||
            pageConfig.tooltips !== false;
    }

    function showTooltipFor(el) {
        var text = el.getAttribute('data-tp9-tip');

        if (!text) {
            return;
        }

        if (!tooltipsEnabled() && !el.hasAttribute('data-tp9-tip-info')) {
            hideTooltip();
            return;
        }

        var tip = ensureTooltip();

        // Replacé en dernier dans son hôte : garantit qu'il passe
        // au-dessus du dashboard plein écran, qui peut avoir été
        // créé après lui et partage le même z-index.
        //
        // L'hôte n'est pas toujours <body> : en plein écran, le
        // navigateur ne dessine que le sous-arbre de l'élément
        // concerné, et une bulle restée dans <body> y serait donc
        // invisible — c'est le cas de la barre de retour arrière.
        var tipHost = document.fullscreenElement || document.body;

        if (tipHost.lastChild !== tip) {
            tipHost.appendChild(tip);
        }

        tooltipTarget = el;

        tip.querySelector('.tp9-tip-title').textContent = text;

        tip.querySelector('.tp9-tip-sub').textContent =
            el.getAttribute('data-tp9-tip-sub') || '';

        tip.classList.add('tp9-tip-visible');

        positionTooltip(el, tip);
    }

    // Change le texte d'une infobulle DÉJÀ affichée. Elle n'est
    // construite qu'au survol : écrire l'attribut ne suffit donc pas
    // tant qu'elle est à l'écran. C'est ce qui permet au temps
    // survolé de défiler sous la souris au lieu de n'apparaître
    // qu'au survol suivant.
    function refreshTooltipText(el) {
        if (!tooltipElement || tooltipTarget !== el) {
            return;
        }

        tooltipElement.querySelector('.tp9-tip-title').textContent =
            el.getAttribute('data-tp9-tip') || '';

        tooltipElement.querySelector('.tp9-tip-sub').textContent =
            el.getAttribute('data-tp9-tip-sub') || '';

        // Le titre s'allonge et se raccourcit au fil du survol : la
        // bulle est centrée sur son élément, elle doit se recaler.
        positionTooltip(el, tooltipElement);
    }

    function hideTooltip() {
        tooltipTarget = null;

        if (tooltipElement) {
            tooltipElement.classList.remove('tp9-tip-visible');
        }
    }

    // Après un rafraîchissement silencieux, l'élément survolé a été
    // détruit puis recréé à l'identique : on le retrouve sous le
    // curseur et on ré-ancre la bulle, au lieu de la laisser
    // pointer dans le vide ou disparaître.
    function refreshTooltipAnchor() {
        if (!tooltipTarget || tooltipPointer.x < 0) {
            return;
        }

        var under = document.elementFromPoint(
            tooltipPointer.x,
            tooltipPointer.y
        );

        var el = under ? closestElement(under, '[data-tp9-tip]') : null;

        if (el) {
            showTooltipFor(el);
        } else {
            hideTooltip();
        }
    }

    // Écoute déléguée sur un conteneur PERSISTANT : continue donc
    // de fonctionner sur les éléments recréés à chaque rendu.
    function attachTooltips(root) {
        if (!root || root.__tp9TipsAttached) {
            return;
        }

        root.__tp9TipsAttached = true;

        root.addEventListener('mouseover', function (event) {
            var el = closestElement(event.target, '[data-tp9-tip]');

            if (el && el !== tooltipTarget) {
                showTooltipFor(el);
            }
        });

        root.addEventListener('mouseout', function (event) {
            var el = closestElement(event.target, '[data-tp9-tip]');

            if (el && el === tooltipTarget) {
                hideTooltip();
            }
        });

        root.addEventListener('mousemove', function (event) {
            tooltipPointer.x = event.clientX;
            tooltipPointer.y = event.clientY;
        });

        root.addEventListener('mouseleave', hideTooltip);

        root.addEventListener('click', hideTooltip);

        // La bulle est en position fixe : un défilement du contenu
        // la laisserait accrochée dans le vide.
        root.addEventListener('scroll', hideTooltip, true);
    }

    // ------------------------------------------------------------
    // HALO QUI SUIT LE CURSEUR DANS LES BOUTONS
    // ------------------------------------------------------------
    //
    // Le survol d'un bouton éclairait toute sa surface d'un coup.
    // Ici la lumière se place SOUS le curseur et le suit : on écrit
    // sa position (en pixels, relative au bouton) dans --mx / --my,
    // et le CSS n'a plus qu'à y centrer un dégradé radial.
    //
    // Écoute déléguée sur les conteneurs PERSISTANTS, comme pour les
    // infobulles : le contenu du dashboard est reconstruit en
    // permanence, poser un écouteur sur chaque bouton serait à
    // refaire à chaque rendu.
    //
    // Cette liste doit rester alignée avec les sélecteurs des blocs
    // « HALO QUI SUIT LE CURSEUR » des deux feuilles de style (un
    // bloc pour les boutons, un second pour les surfaces).
    var SPOTLIGHT_SELECTOR = [
        '#tp9-player-button',
        '.tp9-toast-btn',
        '.tp9-toast-close',
        '.tp9s-nav-item',
        '.tp9s-close-btn',
        '.tp9s-topbar-actions button',
        '.tp9s-panel-link',
        '.tp9s-chart-range-btn',
        '.tp9s-backup-btn',
        '.tp9s-clear-logs',
        '.tp9s-msg-count',
        '.tp9s-streamer-delete',
        '.tp9-chat-modal-close',

        // Surfaces, et non boutons : la ligne d'un relais bascule
        // active/desactive, la ligne d'un reglage est un <label> qui
        // pilote son interrupteur, les cartes de la Vue d'ensemble
        // renvoient vers leur onglet. L'en-tete des tableaux est
        // exclu : c'est une ligne comme les autres pour le CSS, mais
        // rien n'y reagit au survol.
        //
        // .tp9-proxy (la ligne entiere) et non .tp9-proxy-main : la
        // zone cliquable est en retrait des bords a cause du padding
        // de la ligne, le halo s'y arretait donc avant le cadre.
        '.tp9s-card',
        '.tp9s-table-row:not(.tp9s-table-head)',
        '.tp9s-lead-row'
    ].join(',');

    // Une seule écriture de style par frame, pour tout le script :
    // un mousemove part à chaque pixel parcouru, et rien ne sert de
    // repositionner le halo plus souvent que le navigateur ne
    // repeint.
    var spotlightPending = null;
    var spotlightFrame = null;

    function applySpotlight() {
        spotlightFrame = null;

        if (!spotlightPending) {
            return;
        }

        var el = spotlightPending.el;

        var rect = el.getBoundingClientRect();

        if (rect.width) {
            el.style.setProperty('--mx', (spotlightPending.x - rect.left) + 'px');

            el.style.setProperty('--my', (spotlightPending.y - rect.top) + 'px');
        }

        spotlightPending = null;
    }

    function attachSpotlight(root) {
        if (!root || root.__tp9SpotAttached) {
            return;
        }

        root.__tp9SpotAttached = true;

        root.addEventListener('mousemove', function (event) {
            var el = closestElement(event.target, SPOTLIGHT_SELECTOR);

            if (!el) {
                return;
            }

            spotlightPending = {
                el: el,
                x: event.clientX,
                y: event.clientY
            };

            if (!spotlightFrame) {
                spotlightFrame = requestAnimationFrame(applySpotlight);
            }
        });
    }

    function escapeHTML(text) {
        return String(text)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    var DVR_CSS = `

        .tp9dvr {
            z-index: 2147483645;
            background: #000;
            overflow: hidden;
            display: flex;
            align-items: flex-end;
            font-family: Inter, Roobert, "Helvetica Neue", Arial, sans-serif;
        }

        .tp9dvr-video {
            position: absolute;
            inset: 0;
            width: 100%;
            height: 100%;
            object-fit: contain;
            background: #000;
        }

        .tp9dvr-status {
            position: absolute;
            inset: 0;
            display: none;
            align-items: center;
            justify-content: center;
            padding: 0 24px;
            color: rgba(255,255,255,.82);
            font-size: 13px;
            text-align: center;
            pointer-events: none;
        }

        /* La barre reste visible en permanence : ce mode est
           temporaire, masquer les commandes ferait perdre le
           bouton de retour au direct. */

        .tp9dvr-btn {
            flex: none;
            width: 28px;
            height: 28px;
            padding: 0;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            border: none;
            border-radius: 5px;
            background: transparent;
            color: #fff;
            font-size: 14px;
            line-height: 1;
            cursor: pointer;
            transition: background .15s ease;
        }

        .tp9dvr-btn:hover {
            background: rgba(255,255,255,.16);
        }

        .tp9dvr-time {
            flex: none;
            min-width: 52px;
            color: #fff;
            font-size: 12px;
            font-variant-numeric: tabular-nums;
            text-align: center;
        }

        .tp9dvr-seek {
            flex: 1 1 auto;
            min-width: 60px;
        }

        :is(.tp9dvr, .tp9dvr-native-bar, .tp9dvr-floating) input[type="range"] {
            -webkit-appearance: none;
            appearance: none;
            height: 4px;
            border-radius: 2px;
            background: rgba(255,255,255,.28);
            cursor: pointer;
        }

        :is(.tp9dvr, .tp9dvr-native-bar, .tp9dvr-floating) input[type="range"]::-webkit-slider-thumb {
            -webkit-appearance: none;
            appearance: none;
            width: 12px;
            height: 12px;
            border: none;
            border-radius: 50%;
            background: #9147ff;
        }

        :is(.tp9dvr, .tp9dvr-native-bar, .tp9dvr-floating) input[type="range"]::-moz-range-thumb {
            width: 12px;
            height: 12px;
            border: none;
            border-radius: 50%;
            background: #9147ff;
        }

        /* Dire d'où sort l'image évite la question « pourquoi je ne
           peux pas remonter plus loin ». */

        .tp9dvr-source {
            flex: none;
            padding: 2px 7px;
            border-radius: 4px;
            background: rgba(145,71,255,.24);
            color: #d3bdff;
            font-size: 10px;
            font-weight: 700;
            letter-spacing: .04em;
            text-transform: uppercase;
            white-space: nowrap;
        }

        .tp9dvr-live {
            flex: none;
            padding: 6px 11px;
            border: none;
            border-radius: 5px;
            background: rgba(255,255,255,.14);
            color: #fff;
            font-size: 11px;
            font-weight: 700;
            white-space: nowrap;
            cursor: pointer;
            transition: background .15s ease;
        }

        .tp9dvr-live:hover {
            background: #eb0400;
        }

        /* Le seul réglage de retour arrière qui reste ici : la
           profondeur gardée en mémoire se règle maintenant dans
           les réglages du lecteur perso, là où on s'en sert. */

        .tp9-dvr-auto-field {
            margin-top: 10px;
        }

        /* =====================================================
           MODE DIRECT
           -----------------------------------------------------
           La barre est posée sur le lecteur Twitch, qui joue
           toujours : la surface laisse donc passer les clics,
           le stream reste cliquable normalement.

           Seule la barre capte la souris, et elle se cale au
           RAS DU BAS du lecteur — exactement là où Twitch met
           la sienne. Les deux ne peuvent pas cohabiter : la
           décaler vers le haut la faisait flotter au milieu
           de l'image. La nôtre passe donc devant, et son fond
           est assez opaque pour que celle de Twitch ne
           transparaisse pas quand le survol la rappelle
           dessous.
        ===================================================== */

        .tp9dvr-live-mode {
            background: transparent;
            pointer-events: none;
        }

        .tp9dvr-live-mode .tp9dvr-video {
            display: none;
        }

        .tp9dvr-live-mode .tp9dvr-bar {
            pointer-events: auto;
            margin-bottom: 0;
            background: linear-gradient(
                to top,
                rgba(0,0,0,.97) 0%,
                rgba(0,0,0,.93) 55%,
                rgba(0,0,0,0) 100%
            );
        }

        /* Une commande sans objet sur le direct (pause, avance,
           retour au direct alors qu'on y est déjà) : elle reste
           à sa place, elle cesse juste de faire semblant. */

        .tp9dvr-btn:disabled,
        .tp9dvr-live:disabled {
            opacity: .3;
            cursor: default;
        }

        .tp9dvr-btn:disabled:hover,
        .tp9dvr-live:disabled:hover {
            background: transparent;
        }

        .tp9dvr-live:disabled:hover {
            background: rgba(255,255,255,.14);
        }

        /* La pastille de source passe au rouge sur le direct :
           c'est la couleur que Twitch lui donne partout. */

        .tp9dvr-source-live {
            background: rgba(235,4,0,.26);
            color: #ff9b98;
        }

        .tp9dvr-bar {
            transition:
                opacity .18s ease,
                transform .18s ease;
        }

        /* Trois classes plutôt que deux : « .tp9dvr-live-mode
           .tp9dvr-bar » rétablit « pointer-events: auto » et
           l'emporterait sur une règle à une seule classe. */

        .tp9dvr .tp9dvr-bar.tp9dvr-bar-hidden {
            opacity: 0;
            transform: translateY(10px);
            pointer-events: none;
        }

        /* =====================================================
           CURSEUR DE POSITION : UNE VRAIE ZONE DE PRISE
           -----------------------------------------------------
           Le trait fait 4 px de haut : il fallait viser au pixel
           près pour l'attraper. L'élément monte donc à 18 px —
           c'est lui qui reçoit la souris — tandis que le trait
           VISIBLE passe sur la piste (::-*-track) et garde sa
           finesse. Rien ne change à l'œil, tout change à la main.

           Sélecteurs en « input.tp9dvr-seek » et non en
           « .tp9dvr-seek » seul : les règles génériques plus
           haut sont écrites en « :is(.tp9dvr, .tp9dvr-native-bar, .tp9dvr-floating) input[type=range] »,
           donc plus spécifiques
           qu'une classe isolée.
        ===================================================== */

        :is(.tp9dvr, .tp9dvr-native-bar, .tp9dvr-floating) input.tp9dvr-seek {
            height: 18px;
            border-radius: 0;
            background: transparent;
        }

        :is(.tp9dvr, .tp9dvr-native-bar, .tp9dvr-floating) input.tp9dvr-seek::-webkit-slider-runnable-track {
            height: 4px;
            border-radius: 2px;
            background: rgba(255,255,255,.28);
        }

        :is(.tp9dvr, .tp9dvr-native-bar, .tp9dvr-floating) input.tp9dvr-seek::-moz-range-track {
            height: 4px;
            border-radius: 2px;
            background: rgba(255,255,255,.28);
        }

        /* Webkit ne recentre pas la pastille quand la piste est
           plus fine que l'élément : -5px = (14 - 4) / 2. */

        :is(.tp9dvr, .tp9dvr-native-bar, .tp9dvr-floating) input.tp9dvr-seek::-webkit-slider-thumb {
            width: 14px;
            height: 14px;
            margin-top: -5px;
        }

        :is(.tp9dvr, .tp9dvr-native-bar, .tp9dvr-floating) input.tp9dvr-seek::-moz-range-thumb {
            width: 14px;
            height: 14px;
        }

        @media (prefers-reduced-motion: reduce) {

            /* Le fondu reste : c'est de l'opacité, pas du
               mouvement. Seul le glissement part. */

            .tp9dvr-bar {
                transition: opacity .18s ease;
            }

            .tp9dvr .tp9dvr-bar.tp9dvr-bar-hidden {
                transform: none;
            }
        }

        /* =====================================================
           PICTOGRAMMES
           -----------------------------------------------------
           Les emoji étaient dessinés par la police du système :
           ni la même taille, ni la même couleur, ni le même
           alignement que les commandes de Twitch juste en
           dessous. Des tracés vectoriels prennent leur place,
           tous à la couleur du texte.
        ===================================================== */

        .tp9dvr-btn svg,
        .tp9dvr-live svg {
            display: block;
        }

        /* Le rouge de Twitch, et une pastille plutôt qu'un emoji
           🔴 : elle garde sa taille quelle que soit la police. */

        .tp9dvr-live {
            display: inline-flex;
            align-items: center;
            gap: 7px;
        }

        .tp9dvr-live-dot {
            width: 8px;
            height: 8px;
            border-radius: 50%;
            background: #eb0400;
        }

        /* =====================================================
           BARRE DE POSITION : CE QU'ELLE CONTIENT
           =====================================================

           Elle ne disait que « où je suis », jamais « ce qui est
           rejouable » — d'où les clics dans le vide et le
           sentiment de ne pas savoir où en est la mémoire.

           Les deux sources y sont donc peintes à leur vraie place,
           gauche = le plus ancien, droite = le direct : violet pour
           la mémoire, bleu pour le VOD, gris pour ce que personne
           ne couvre. Sans VOD, l'échelle est celle de la profondeur
           DEMANDÉE (voir dvrTimelineMax) : le violet grandit alors
           vers la gauche au fil du remplissage, et se lit comme une
           barre de progression.

           Elles vivaient DANS la piste, donc SOUS la pastille. Or
           celle-ci fait 14 px et se tient au bord droit (= le
           direct), pile là où la mémoire commence à se remplir :
           les 30 à 40 premières secondes enregistrées
           disparaissaient dessous, au moment précis où l'on
           regarde si ça enregistre.

           Elles sont maintenant peintes AU-DESSUS, dans un calque
           posé par-dessus le curseur (.tp9dvr-seek-paint, en
           pointer-events: none pour que le glissement continue
           d'aller à l'input). La pastille native devient
           transparente — elle garde ses 14 px, donc la même zone de
           prise — et c'est le calque qui dessine le repère de
           lecture : un trait de 4 px, qui ne cache plus rien.

           Les bornes arrivent en pixels depuis dvrPaintTimeline. */

        .tp9dvr-seek-wrap {
            position: relative;
            flex: 1 1 auto;
            min-width: 60px;
            display: flex;
            align-items: center;
        }

        :is(.tp9dvr, .tp9dvr-native-bar, .tp9dvr-floating) input.tp9dvr-seek {
            width: 100%;
            margin: 0;
        }

        :is(.tp9dvr, .tp9dvr-native-bar, .tp9dvr-floating) input.tp9dvr-seek::-webkit-slider-runnable-track {
            background: rgba(255,255,255,.16);
        }

        :is(.tp9dvr, .tp9dvr-native-bar, .tp9dvr-floating) input.tp9dvr-seek::-moz-range-track {
            background: rgba(255,255,255,.16);
        }

        /* Invisible, mais toujours là : c'est elle qui reçoit la
           souris, et la rétrécir rendrait la barre difficile à
           attraper. */

        :is(.tp9dvr, .tp9dvr-native-bar, .tp9dvr-floating) input.tp9dvr-seek::-webkit-slider-thumb {
            background: transparent;
        }

        :is(.tp9dvr, .tp9dvr-native-bar, .tp9dvr-floating) input.tp9dvr-seek::-moz-range-thumb {
            background: transparent;
        }

        .tp9dvr-seek-paint {
            position: absolute;
            left: 0;
            right: 0;
            top: 50%;
            height: 14px;
            transform: translateY(-50%);
            pointer-events: none;
        }

        .tp9dvr-zone {
            position: absolute;
            top: 50%;
            height: 4px;
            border-radius: 2px;
            transform: translateY(-50%);
        }

        .tp9dvr-zone-buf {
            background: rgba(145,71,255,.95);
        }

        .tp9dvr-zone-vod {
            background: rgba(59,130,246,.8);
        }

        /* Le repère de lecture : un trait fin plutôt qu'une bille,
           pour ne plus recouvrir ce qu'il désigne. */

        .tp9dvr-head {
            position: absolute;
            top: 50%;
            width: 4px;
            height: 14px;
            margin-left: -2px;
            border-radius: 2px;
            background: #fff;
            box-shadow: 0 0 5px rgba(0,0,0,.6);
            transform: translateY(-50%);
        }

        /* Rien à rejouer : la barre s'en va pour de bon.

           La laisser en place mais inerte promettait un passé
           qui n'existe pas : on voyait une piste, on cliquait
           dedans, rien ne bougeait. Elle disparaît donc — mais
           le CADRE, lui, reste : il porte la largeur (flex: 1)
           et l'infobulle, si bien qu'aucune commande de la
           barre ne bouge d'un pixel quand la piste revient.

           À sa place, une seule chose a quelque chose à dire :
           la mémoire en train de se remplir. Sans VOD ni
           mémoire armée, la place est tenue et rien n'est
           écrit — un message permanent là où il n'y a rien à
           attendre ne ferait que du bruit. */

        .tp9dvr-seek-off input.tp9dvr-seek,
        .tp9dvr-seek-off .tp9dvr-seek-paint {
            display: none;
        }

        .tp9dvr-seek-wait {
            position: absolute;
            left: 0;
            right: 0;
            top: 50%;
            transform: translateY(-50%);
            display: none;
            align-items: center;
            gap: 8px;
            pointer-events: none;
        }

        .tp9dvr-seek-waiting .tp9dvr-seek-wait {
            display: flex;
        }

        /* Le même trait de 4 px que la piste qu'il remplace :
           ce qui revient à sa place ne doit pas avoir l'air
           d'autre chose. */

        .tp9dvr-seek-wait-track {
            position: relative;
            flex: 0 0 auto;
            width: 56px;
            height: 4px;
            border-radius: 2px;
            background: rgba(255,255,255,.16);
            overflow: hidden;
        }

        .tp9dvr-seek-wait-fill {
            position: absolute;
            left: 0;
            top: 0;
            bottom: 0;
            width: 0;
            border-radius: 2px;
            background: rgba(145,71,255,.95);
            transition: width .4s linear;
        }

        .tp9dvr-seek-wait-text {
            min-width: 0;
            color: rgba(255,255,255,.5);
            font-size: 10.5px;
            font-variant-numeric: tabular-nums;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }

        @media (prefers-reduced-motion: reduce) {
            .tp9dvr-seek-wait-fill {
                transition: none;
            }
        }

        /* =====================================================
           ÉTAT DU BOUTON SOUS LE LECTEUR
           =====================================================

           Vert quand le lecteur perso est ouvert, gris sinon :
           l'état se lit d'un coup d'œil, sans survoler et sans
           ouvrir le menu. */

        /* =====================================================
           MENU DE QUALITÉ
           =====================================================

           Posé au-dessus de la barre, jamais dedans : elle est
           déjà pleine, et un menu qui pousse les commandes
           déplacerait le bouton sous le curseur au moment du
           clic. */

        .tp9dvr-menu {
            position: absolute;
            right: 12px;
            bottom: 58px;
            z-index: 4;
            min-width: 128px;
            max-height: 244px;
            overflow-y: auto;
            box-sizing: border-box;
            padding: 6px;
            border-radius: 10px;
            border: 1px solid rgba(255,255,255,.12);
            background: rgba(14,14,18,.97);
            box-shadow: 0 12px 32px rgba(0,0,0,.55);
            display: none;
            flex-direction: column;
            gap: 2px;
        }

        /* En mode direct l'habillage est en pointer-events: none
           pour laisser passer les clics vers Twitch : le menu, lui,
           doit les recevoir. */

        .tp9dvr-menu.tp9dvr-menu-on {
            display: flex;
            pointer-events: auto;
        }

        .tp9dvr-menu button {
            appearance: none;
            -webkit-appearance: none;
            border: 0;
            background: transparent;
            color: rgba(255,255,255,.82);
            font: inherit;
            font-size: 12.5px;
            text-align: left;
            padding: 7px 10px;
            border-radius: 7px;
            cursor: pointer;
        }

        .tp9dvr-menu button:hover {
            background: rgba(255,255,255,.1);
            color: #fff;
        }

        .tp9dvr-menu button.tp9dvr-menu-active {
            background: rgba(145,71,255,.3);
            color: #fff;
            font-weight: 700;
        }

        /* Le bouton porte du texte et non un tracé : il lui faut
           de la largeur, et pas la boîte carrée des autres. */

        /* =====================================================
           RÉGLAGES DU RETOUR ARRIÈRE
           -----------------------------------------------------
           Même panneau que le menu de qualité — mêmes coins, même
           fond, même placement au-dessus de son bouton — mais il
           contient des réglages et non une liste de choix, d'où
           des lignes plutôt que des boutons.
        ===================================================== */

        .tp9dvr-settings-menu {
            right: auto;
            min-width: 266px;
            max-width: 310px;
            max-height: 380px;
            padding: 10px 12px 12px;
            gap: 9px;
        }

        .tp9dvr-set-head {
            color: rgba(255,255,255,.5);
            font-size: 10px;
            font-weight: 700;
            letter-spacing: .08em;
            text-transform: uppercase;
        }

        .tp9dvr-set-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            padding: 7px 9px;
            border-radius: 8px;
            background: rgba(255,255,255,.05);
            cursor: pointer;
            transition: background-color .12s ease;
        }

        .tp9dvr-set-row:hover {
            background: rgba(255,255,255,.1);
        }

        .tp9dvr-set-label {
            min-width: 0;
            color: #efeff1;
            font-size: 12.5px;
            font-weight: 600;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }

        .tp9dvr-set-switch {
            position: relative;
            flex: none;
            width: 34px;
            height: 20px;
        }

        .tp9dvr-set-switch input {
            position: absolute;
            width: 0;
            height: 0;
            opacity: 0;
        }

        .tp9dvr-set-track {
            position: absolute;
            inset: 0;
            border-radius: 999px;
            background: rgba(255,255,255,.18);
            transition: background-color .15s ease;
        }

        .tp9dvr-set-track::before {
            content: '';
            position: absolute;
            top: 2px;
            left: 2px;
            width: 16px;
            height: 16px;
            border-radius: 50%;
            background: #ccc;
            transition:
                transform .15s ease,
                background-color .15s ease;
        }

        .tp9dvr-set-switch input:checked + .tp9dvr-set-track {
            background: linear-gradient(135deg, #a970ff, #772ce8);
        }

        .tp9dvr-set-switch input:checked + .tp9dvr-set-track::before {
            transform: translateX(14px);
            background: #fff;
        }

        .tp9dvr-set-switch input:disabled + .tp9dvr-set-track {
            opacity: .35;
        }

        .tp9dvr-set-block {
            padding: 8px 10px 10px;
            border-radius: 8px;
            background: rgba(255,255,255,.05);
        }

        /* Chaîne non armée : le curseur ne pilote rien pour
           l'instant, il doit le montrer plutôt que de laisser
           croire à un réglage actif. */

        .tp9dvr-set-block.tp9dvr-set-idle {
            opacity: .5;
        }

        .tp9dvr-set-line {
            display: flex;
            align-items: baseline;
            justify-content: space-between;
            gap: 8px;
            margin-bottom: 8px;
        }

        .tp9dvr-set-value {
            flex: none;
            color: #fff;
            font-size: 12px;
            font-weight: 700;
            font-variant-numeric: tabular-nums;
        }

        :is(.tp9dvr, .tp9dvr-native-bar, .tp9dvr-floating) input.tp9dvr-set-range {
            width: 100%;
            height: 4px;
            border-radius: 2px;
            background: rgba(255,255,255,.2);
        }

        .tp9dvr-set-hint {
            margin-top: 8px;
            color: rgba(255,255,255,.45);
            font-size: 10.5px;
            line-height: 1.4;
        }

        /* L'état, pas le réglage : ce que la mémoire et le VOD ont
           réellement à rejouer en ce moment. */

        .tp9dvr-set-foot {
            color: rgba(255,255,255,.4);
            font-size: 10.5px;
            line-height: 1.4;
        }

        .tp9dvr-set-foot:empty {
            display: none;
        }

        .tp9dvr-settings-menu select {
            flex: none;
            max-width: 136px;
            padding: 5px 7px;
            border: 1px solid rgba(255,255,255,.14);
            border-radius: 7px;
            background: #17171c;
            color: #efeff1;
            font: inherit;
            font-size: 11.5px;
            cursor: pointer;
            color-scheme: dark;
        }

        /* =====================================================
           ÉTAT DE LA MÉMOIRE, AU-DESSUS DE LA TIMELINE
           -----------------------------------------------------
           Il vivait dans le panneau de réglages : il fallait
           ouvrir un menu pour lire une valeur qui bouge à la
           seconde. Une ligne discrète au-dessus des commandes se
           lit sans rien ouvrir — et ne prend aucune place quand
           elle n'a rien à dire (:empty).

           La barre passe donc en colonne : la ligne d'état en
           haut, la rangée de commandes en dessous.
        ===================================================== */

        .tp9dvr-bar {
            flex-direction: column;
            align-items: stretch;
            gap: 3px;

            /* La ligne d etat prend la place que le degrade
               occupait en haut de la barre. */

            padding-top: 16px;
        }

        .tp9dvr-row {
            display: flex;
            align-items: center;
            gap: 8px;
        }

        .tp9dvr-meta {
            padding: 0 2px;
            color: rgba(255,255,255,.5);
            font-size: 10.5px;
            line-height: 1.3;
            font-variant-numeric: tabular-nums;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }

        .tp9dvr-meta:empty {
            display: none;
        }

        .tp9dvr-set-row.tp9dvr-set-row-off {
            opacity: .45;
            cursor: default;
        }

        .tp9dvr-set-row.tp9dvr-set-row-off:hover {
            background: rgba(255,255,255,.05);
        }

        .tp9dvr-set-steps {
            display: grid;
            grid-template-columns: repeat(4, minmax(0, 1fr));
            gap: 4px;
        }
        .tp9dvr-menu .tp9dvr-set-step {
            padding: 5px 0;
            text-align: center;
            border-radius: 6px;
            background: rgba(255,255,255,.06);
            font-size: 11.5px;
            font-variant-numeric: tabular-nums;
        }
        .tp9dvr-menu .tp9dvr-set-step.tp9dvr-set-step-on {
            background: rgba(145,71,255,.35);
            color: #fff;
            font-weight: 700;
        }

        /* Rewind extends the native controls without replacing their layout. */
        .tp9dvr.tp9dvr-integrated {
            position: absolute; inset: 0; z-index: auto;
            pointer-events: none; background: transparent;
        }
        .tp9dvr-native-bar {
            position: relative; padding: 0 10px; color: #fff;
            font: 12px Inter, Roobert, "Helvetica Neue", Arial, sans-serif;
        }
        .tp9dvr-native-bar .tp9dvr-seek-wrap {
            display: block; width: 100%; height: 16px; margin: 0;
        }
        .tp9dvr-native-bar .tp9dvr-seek {
            position: absolute; inset: 0; width: 100%; height: 16px;
            padding: 0; margin: 0; cursor: pointer;
        }
        .tp9dvr-native-info {
            display: flex; align-items: center; gap: 4px; height: 30px;
            margin-left: 6px; color: #fff; flex-shrink: 0;
        }
        .tp9dvr-native-info .tp9dvr-time { font-size: 12px; min-width: 0; }
        .tp9dvr-native-info .tp9dvr-time:empty { display: none; }
        .tp9dvr-native-info .tp9dvr-live {
            margin: 0; padding: 0 4px; height: 30px;
            border: 0; background: transparent; font-size: 11px;
        }
        .tp9dvr-native-info .tp9dvr-settings {
            width: 26px; height: 30px; padding: 5px; background: transparent;
        }
        .tp9dvr-native-bar .tp9dvr-menu { z-index: 10; max-height: 55vh; }
        .tp9dvr-native-bar .tp9dvr-seek:focus-visible { outline: 2px solid white; outline-offset: 2px; }
        /* Abonnés / Turbo : Twitch ajoute son propre retour arrière
           (seekbar + temps écoulé) sous le nôtre. Le conteneur visé
           est celui qui contient leur seekbar sans aucun bouton ni
           notre barre ; leurs noms de classes générés ne sont pas
           stables. Limité aux lecteurs où notre barre est montée :
           sans elle, celle de Twitch reste disponible. Règle CSS et
           non style inline, pour survivre aux remontages React. */
        .video-player:has(.tp9dvr-native-bar) [data-a-target="player-controls"] div:has([data-a-target="player-seekbar"]):not(:has(button, .tp9dvr-native-bar, .tp9dvr-native-info)) {
            display: none !important;
        }
        .video-player:not(.tp9-exp-hud-idle) .video-player__overlay:has(.tp9dvr-native-bar:hover, .tp9dvr-native-bar:focus-within, .tp9dvr-native-info:hover, .tp9dvr-native-info:focus-within, .tp9dvr-fallback-left:hover, .tp9dvr-fallback-left:focus-within, .tp9dvr-menu-on) > .tw-transition {
            opacity: 1 !important;
        }
        .video-player.tp9-exp-hud-idle,
        .video-player.tp9-exp-hud-idle * {
            cursor: none !important;
        }
        .video-player.tp9-exp-hud-idle .video-player__overlay > .tw-transition,
        .video-player.tp9-exp-hud-idle [data-a-target="player-controls"],
        .video-player.tp9-exp-hud-idle .player-controls,
        .video-player.tp9-exp-hud-idle .top-bar,
        .video-player.tp9-exp-hud-idle .player-controls__background,
        .video-player.tp9-exp-hud-idle .extension-container,
        .video-player.tp9-exp-hud-idle [data-a-target="player-overlay-ChannelHeader"],
        .video-player.tp9-exp-hud-idle .tp9dvr-native-bar,
        .video-player.tp9-exp-hud-idle .tp9dvr-native-info,
        .video-player.tp9-exp-hud-idle .tp9dvr-fallback {
            opacity: 0 !important;
            pointer-events: none !important;
            transition: opacity .05s ease-out !important;
        }
        .video-player.tp9-exp-hud-idle .player-overlay-background--theme-dark {
            background: transparent !important;
        }
        .tp9dvr-native-bar .tp9dvr-zone-vod { background: #9147ff; }
        .tp9dvr-native-bar .tp9dvr-head { width: 12px; height: 12px; margin-left: -6px; border-radius: 50%; }
        /* Calque de Twitch posé sur le passé : voir dvrCoverScan. */
        [data-tp9-cover] { visibility: hidden !important; opacity: 0 !important; pointer-events: none !important; }
        /* Fin de live : masquer l'écran hors ligne / streams précédents de Twitch pendant la lecture DVR */
        .tp9dvr.tp9dvr-integrated:not(.tp9dvr-live-mode) {
            z-index: 2;
            background: #000;
        }
        :is(.video-player, .channel-root__player):has(.tp9dvr:not(.tp9dvr-live-mode)) [data-a-target="player-overlay-end-of-stream"],
        :is(.video-player, .channel-root__player):has(.tp9dvr:not(.tp9dvr-live-mode)) [data-test-selector="sad-overlay"],
        :is(.video-player, .channel-root__player):has(.tp9dvr:not(.tp9dvr-live-mode)) .offline-recommendations-video-card,
        :is(.video-player, .channel-root__player):has(.tp9dvr:not(.tp9dvr-live-mode)) [class*="offline-recommendations"],
        :is(.video-player, .channel-root__player):has(.tp9dvr:not(.tp9dvr-live-mode)) .channel-status-info:not(:has([data-a-target="player-controls"])),
        :is(.video-player, .channel-root__player):has(.tp9dvr:not(.tp9dvr-live-mode)) .player-overlay-background:not(:has([data-a-target="player-controls"], .tp9dvr-native-bar)) {
            visibility: hidden !important;
            opacity: 0 !important;
            pointer-events: none !important;
        }
        :is(.video-player, .channel-root__player):has(.tp9dvr:not(.tp9dvr-live-mode)) .video-player__overlay,
        :is(.video-player, .channel-root__player):has(.tp9dvr:not(.tp9dvr-live-mode)) [data-a-target="player-controls"] {
            z-index: 5;
        }
        .tp9dvr-native-bar.tp9dvr-standalone-bar {
            position: absolute;
            left: 0;
            right: 0;
            bottom: 0;
            z-index: 30;
            pointer-events: auto;
            padding: 14px 12px 8px;
            background: linear-gradient(to top, rgba(0,0,0,.92) 0%, rgba(0,0,0,.6) 65%, transparent 100%);
        }
`;

