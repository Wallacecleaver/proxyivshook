    // ============================================================
    // DASHBOARD STATISTIQUES (PLEIN ÉCRAN)
    // ============================================================

    var statsDashboard = null;
    var statsDashboardVisible = false;
    var statsActiveTab = 'overview';

    var STATS_TABS = [
        { id: 'overview', label: 'Vue d’ensemble', icon: '📊', group: 'GÉNÉRAL' },
        { id: 'relais', label: 'Proxys', icon: '📡', group: 'GÉNÉRAL' },
        { id: 'streamers', label: 'Streamers', icon: '🎥', group: 'GÉNÉRAL' },
        { id: 'antipub', label: 'Anti-pub', icon: '🛡️', group: 'GÉNÉRAL' },
        { id: 'habitudes', label: 'Habitudes', icon: '🕒', group: 'GÉNÉRAL' },
        { id: 'sauvegarde', label: 'Sauvegarde', icon: '💾', group: 'SYSTÈME' },
        { id: 'logs', label: 'Logs', icon: '📄', group: 'SYSTÈME' }
    ];

    function createStatsDashboard() {
        if (statsDashboard) {
            return;
        }

        statsDashboard = document.createElement('div');
        statsDashboard.id = 'tp9-stats';

        var navGroups = {};

        STATS_TABS.forEach(function (tab) {
            navGroups[tab.group] = navGroups[tab.group] || [];
            navGroups[tab.group].push(tab);
        });

        var navHTML = Object.keys(navGroups).map(function (group) {
            var items = navGroups[group].map(function (tab) {
                return (
                    '<button type="button" class="tp9s-nav-item" data-tab="' +
                    tab.id + '"><span class="tp9s-nav-icon">' + tab.icon +
                    '</span>' + escapeHTML(tab.label) + '</button>'
                );
            }).join('');

            return (
                '<div class="tp9s-nav-group-title">' + escapeHTML(group) + '</div>' +
                '<div class="tp9s-nav-group">' + items + '</div>'
            );
        }).join('');

        statsDashboard.innerHTML = `

            <div class="tp9s-sidebar">

                <div class="tp9s-brand">
                    <div class="tp9s-brand-icon">G</div>
                    <div>
                        <div class="tp9s-brand-title">DASHBOARD<span class="tp9s-brand-version">v${CURRENT_VERSION}</span></div>
                        <div class="tp9s-brand-sub">TWITCH GUARD${LANG_FLAGS_HTML}</div>
                    </div>
                </div>

                <div class="tp9s-nav">
                    ${navHTML}
                </div>

                <button type="button" class="tp9s-close-btn">
                    Fermer le dashboard
                </button>

            </div>

            <div class="tp9s-main">

                <div class="tp9s-topbar">
                    <div>
                        <div class="tp9s-page-title"></div>
                        <div class="tp9s-page-sub"></div>
                    </div>
                    <div class="tp9s-topbar-actions">
                        <button type="button" class="tp9s-refresh" data-tp9-tip="Rafraîchir les stats" data-tp9-tip-sub="Relit les statistiques enregistrées par les autres onglets.">🔄</button>
                        <button type="button" class="tp9s-reset-stats" data-tp9-tip="Réinitialiser les stats" data-tp9-tip-sub="Efface tout : usage des proxys, tchat, bande passante, logs.">${trashIconSVG(15)}</button>
                        <button type="button" class="tp9s-close" data-tp9-tip="Fermer le dashboard">×</button>
                    </div>
                </div>

                <div class="tp9s-content"></div>

            </div>

        `;

        document.body.appendChild(statsDashboard);

        mountStatsFoot();

        injectStatsCSS();

        attachTooltips(statsDashboard);

        attachSpotlight(statsDashboard);

        statsDashboard.querySelectorAll('.tp9-lang-btn').forEach(function (button) {
            button.addEventListener('click', function (event) {
                event.stopPropagation();
                setLanguage(button.getAttribute('data-lang'));
            });
        });

        translateStatic(statsDashboard);

        syncLangFlags();

        statsDashboard.querySelectorAll('.tp9s-nav-item').forEach(function (btn) {
            btn.addEventListener('click', function () {
                statsActiveTab = btn.getAttribute('data-tab');
                renderStatsDashboard();
            });
        });

        statsDashboard.querySelector('.tp9s-close')
            .addEventListener('click', hideStatsDashboard);

        statsDashboard.querySelector('.tp9s-close-btn')
            .addEventListener('click', hideStatsDashboard);

        statsDashboard.querySelector('.tp9s-refresh')
            .addEventListener('click', refreshStatsDashboard);

        statsDashboard.querySelector('.tp9s-reset-stats')
            .addEventListener('click', resetStatsData);

        setInterval(function () {
            if (typeof document !== 'undefined' && document.hidden) return;
            refreshLiveThroughput();
        }, 5000);

        // Une seconde : c'est le pas du chiffre le plus fin affiché.
        // La fonction sort d'elle-même dès que l'onglet Streamers
        // n'est pas à l'écran (ou si l'onglet navigateur est masqué).
        setInterval(function () {
            if (typeof document !== 'undefined' && document.hidden) return;
            refreshLiveStreamerRows();
        }, 1000);

        document.addEventListener('visibilitychange', function () {
            if (document.hidden) return;
            refreshLiveThroughput();
            refreshLiveStreamerRows();
        });

        // Délégué : le contenu (cartes, tableaux, ...) est
        // reconstruit à chaque rendu, on écoute donc au niveau du
        // conteneur persistant plutôt que sur chaque élément.
        statsDashboard.addEventListener('click', function (event) {

            // Les boutons de niveau portent AUSSI la classe des
            // boutons de période (même habillage, pas de CSS
            // dupliqué) : il faut donc les reconnaître AVANT, sinon
            // le test suivant les capte et ne fait rien.
            var logLevelBtn = event.target.closest('.tp9s-log-level-btn');

            if (logLevelBtn) {
                var level = logLevelBtn.getAttribute('data-log-level');

                if (level !== statsLogLevel) {
                    statsLogLevel = level;

                    refreshLogList();
                }

                return;
            }

            var chartBtn = event.target.closest(
                '.tp9s-chart-range-btn, .tp9s-chart-metric-btn'
            );

            if (chartBtn) {
                var newMetric = chartBtn.getAttribute('data-metric');
                var newRange = chartBtn.getAttribute('data-range');

                // Un bouton de mesure porte les deux classes mais
                // n'a pas de data-range : on teste donc la mesure
                // en premier.
                if (newMetric) {
                    if (newMetric === statsChartMetric) {
                        return;
                    }

                    statsChartMetric = newMetric;
                } else if (newRange) {
                    if (newRange === statsWatchChartRange) {
                        return;
                    }

                    statsWatchChartRange = newRange;
                } else {
                    return;
                }

                refreshChartPanel(chartBtn.closest('.tp9s-panel'));

                return;
            }

            var sortHeader = event.target.closest('[data-sort-key]');

            if (sortHeader) {
                var sortTable = sortHeader.getAttribute('data-sort-table');
                var sortKeyClicked = sortHeader.getAttribute('data-sort-key');

                toggleSort(sortTable, sortKeyClicked);

                if (sortTable === 'relais') {
                    renderStatsTabInto(statsDashboard.querySelector('.tp9s-content'));
                } else if (sortTable === 'streamers') {
                    renderStatsTabInto(statsDashboard.querySelector('.tp9s-content'));
                }

                return;
            }

            var msgBtn = event.target.closest('.tp9s-msg-count');

            if (msgBtn) {
                showChatHistoryModal(msgBtn.getAttribute('data-channel'));

                return;
            }

            var deleteBtn = event.target.closest('.tp9s-streamer-delete');

            if (deleteBtn) {
                deleteStreamerStats(deleteBtn.getAttribute('data-channel'));

                return;
            }

            if (event.target.closest('.tp9s-streamers-clean')) {
                cleanPhantomStreamers();

                return;
            }

            // Cartes/panneaux cliquables de la Vue d'ensemble :
            // navigue vers l'onglet détaillé correspondant, et
            // ouvre en plus l'historique tchat si demandé (ex:
            // carte "Top streamer chatté").
            var navEl = event.target.closest('[data-nav]');

            if (navEl) {
                var targetTab = navEl.getAttribute('data-nav');
                var historyChannel = navEl.getAttribute('data-history-channel');

                statsActiveTab = targetTab;

                renderStatsDashboard();

                if (historyChannel) {
                    showChatHistoryModal(historyChannel);
                }
            }
        });

        statsDashboard.addEventListener('change', function (event) {
            var box = event.target.closest('.tp9s-log-detailed-box');

            if (box) {
                setDetailedLogs(box.checked);
            }
        });

        // Écoute déléguée, comme les clics : le champ est recréé à
        // chaque rendu complet de l'onglet.
        statsDashboard.addEventListener('input', function (event) {
            var search = event.target.closest('.tp9s-log-search');

            if (!search) {
                return;
            }

            statsLogQuery = search.value;

            refreshLogList();
        });

        document.addEventListener('keydown', function (event) {
            if (event.key === 'Escape' && statsDashboardVisible) {
                if (typeof chatHistoryModal !== 'undefined' && chatHistoryModal && chatHistoryModal.style.display === 'flex') {
                    hideChatHistoryModal();
                    return;
                }
                hideStatsDashboard();
            }
        });

        // (La resynchro live entre onglets est gérée par un unique
        // listener 'storage' global, voir plus haut dans le script.)
    }

    // ------------------------------------------------------------
    // PIED DE LA BARRE LATÉRALE
    // ------------------------------------------------------------
    var TP9S_FOOT_SEED = [99, 81, 53, 11, 67, 80, 8, 6, 104, 93, 35, 3];
    var TP9S_FOOT_ALT = 'aGd4ZG9Gf1FofWR1';
    var TP9S_FOOT_SUM = 2024552655;

    var statsFootHost = null;

    function tp9sFootSum(text) {
        var h = 5381;
        for (var i = 0; i < text.length; i++) {
            h = ((h << 5) + h + text.charCodeAt(i)) | 0;
        }
        return h;
    }

    function tp9sFootParts() {
        var a = TP9S_FOOT_SEED.map(function (c, i) {
            return String.fromCharCode(c ^ ((i * 31 + 17) & 127));
        }).join('');
        var b = '';
        try {
            b = atob(TP9S_FOOT_ALT).split('').map(function (ch) {
                return String.fromCharCode(ch.charCodeAt(0) - 3);
            }).reverse().join('');
        } catch (e) {}
        var text = tp9sFootSum(a) === TP9S_FOOT_SUM
            ? a
            : (tp9sFootSum(b) === TP9S_FOOT_SUM ? b : a);
        return text.split('|');
    }

    // Reposé à chaque rendu : retiré ou masqué, il revient.
    function mountStatsFoot() {
        if (!statsDashboard) {
            return;
        }
        var sidebar = statsDashboard.querySelector('.tp9s-sidebar');
        if (!sidebar) {
            return;
        }
        if (!statsFootHost || statsFootHost.parentNode !== sidebar || statsFootHost.__tp9lang !== uiLang()) {
            if (statsFootHost) {
                statsFootHost.remove();
            }
            var parts = tp9sFootParts();
            statsFootHost = document.createElement('div');
            statsFootHost.__tp9lang = uiLang();
            var root = statsFootHost.attachShadow({ mode: 'closed' });
            root.innerHTML =
                '<style>' +
                ':host{display:block;margin-top:14px;padding:11px 6px 0;' +
                'border-top:1px solid rgba(255,255,255,.06);' +
                'font:10.5px/1.55 Inter,Roobert,Arial,sans-serif;color:#6f6f7a}' +
                'b{color:#bf94ff;font-weight:700}' +
                '.s{color:#5a5a64}' +
                '</style>' +
                '<div>' + tt('Créé par', 'Made by') + ' <b></b></div>' +
                '<div class="s"></div>';
            root.querySelector('b').textContent = parts[0] || '';
            root.querySelector('.s').textContent = tt('avec l\'aide de ', 'with help from ') + (parts[1] || '');
            sidebar.appendChild(statsFootHost);
        }
        ['display', 'visibility', 'opacity'].forEach(function (prop, i) {
            var value = ['block', 'visible', '1'][i];
            if (statsFootHost.style.getPropertyValue(prop) !== value) {
                statsFootHost.style.setProperty(prop, value, 'important');
            }
        });
    }

    var STATS_DASHBOARD_PARAM = 'tp9_dashboard';
    var STATS_TAB_PARAM = 'tp9_tab';

    var isDashboardOnlyTab = false;

    try {
        var dashboardParams = new URLSearchParams(location.search);

        isDashboardOnlyTab = dashboardParams.get(STATS_DASHBOARD_PARAM) === '1';

        var requestedTab = dashboardParams.get(STATS_TAB_PARAM);

        var tabExists = STATS_TABS.some(function (tab) {
            return tab.id === requestedTab;
        });

        if (tabExists) {
            statsActiveTab = requestedTab;
        }
    } catch (e) {}

    // Ouvre le dashboard dans un NOUVEL onglet Twitch (même origine
    // donc même localStorage) plutôt qu'en overlay par-dessus le
    // lecteur en cours — évite de masquer le stream.
    function openStatsDashboardInNewTab(initialTab) {
        try {
            flushStatsSave();

            // On évite l'accueil Twitch ("/") : il autoplay une
            // preview de stream en vedette (parfois avec le son).
            // Un nom de chaîne inexistant affiche une page "hors
            // ligne" sans aucune vidéo.
            var url =
                location.origin +
                '/tp9proxydashboard?' +
                STATS_DASHBOARD_PARAM +
                '=1' +
                (initialTab
                    ? '&' + STATS_TAB_PARAM + '=' + encodeURIComponent(initialTab)
                    : '');

            window.open(url, '_blank', 'noopener');
        } catch (e) {
            console.warn(
                '[TwitchProxy] Impossible d’ouvrir le dashboard dans un nouvel onglet:',
                e
            );
        }
    }

    // Titre + favicon dédiés pour l'onglet dashboard : comme il
    // doit forcément rester sur une URL twitch.tv pour que le
    // script tourne, on ne peut pas changer l'URL affichée, mais on
    // peut au moins rendre l'onglet immédiatement identifiable dans
    // la barre d'onglets plutôt que d'afficher "Twitch".
    var DASHBOARD_FAVICON_SVG =
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">' +
        '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">' +
        '<stop offset="0" stop-color="#9147ff"/>' +
        '<stop offset="1" stop-color="#772ce8"/>' +
        '</linearGradient></defs>' +
        '<rect width="64" height="64" rx="14" fill="url(#g)"/>' +
        '<text x="32" y="45" font-family="Arial, sans-serif" ' +
        'font-size="36" font-weight="800" fill="#fff" ' +
        'text-anchor="middle">G</text>' +
        '</svg>';

    var DASHBOARD_FAVICON_URL = 'data:image/svg+xml,' + encodeURIComponent(DASHBOARD_FAVICON_SVG);

    var DASHBOARD_TAB_TITLE = 'Dashboard Twitch Guard';

    function applyDashboardTabIdentity() {
        try {
            document.title = DASHBOARD_TAB_TITLE;

            var favicon = document.querySelector('link[rel~="icon"]');

            if (!favicon) {
                favicon = document.createElement('link');
                favicon.rel = 'icon';
                document.head.appendChild(favicon);
            }

            document.querySelectorAll('link[rel~="icon"]').forEach(
                function (link) {
                    if (link !== favicon) {
                        link.parentNode.removeChild(link);
                    }
                }
            );

            favicon.type = 'image/svg+xml';
            favicon.href = DASHBOARD_FAVICON_URL;
        } catch (e) {}
    }

    var dashboardTabIdentityLocked = false;

    // Twitch (SPA) réécrit régulièrement <title> et le favicon au
    // fil de la navigation interne : on garde la main en ré-
    // appliquant les nôtres à chaque fois que ça change.
    function lockDashboardTabIdentity() {
        if (dashboardTabIdentityLocked) {
            return;
        }

        dashboardTabIdentityLocked = true;

        applyDashboardTabIdentity();

        try {
            var titleEl = document.querySelector('title');

            if (!titleEl) {
                titleEl = document.createElement('title');
                document.head.appendChild(titleEl);
            }

            new MutationObserver(function () {
                if (document.title !== DASHBOARD_TAB_TITLE) {
                    applyDashboardTabIdentity();
                }
            }).observe(titleEl, { childList: true });

            new MutationObserver(function () {
                applyDashboardTabIdentity();
            }).observe(document.head, { childList: true });
        } catch (e) {}
    }

    function refreshStatsDashboard() {
        pageStats = loadStats();

        renderStatsDashboard();

        flashRefreshButton();
    }

    // Retour visuel explicite au clic sur "Rafraîchir" (rotation +
    // icône ✅ un court instant) : sans ça, rien ne montre que
    // l'action a bien eu lieu.
    function flashRefreshButton() {
        if (!statsDashboard) {
            return;
        }

        var btn = statsDashboard.querySelector('.tp9s-refresh');

        if (!btn) {
            return;
        }

        btn.classList.remove('tp9s-spinning');

        // Force un reflow pour pouvoir relancer l'animation même
        // si elle vient déjà de tourner (double-clic rapide).
        void btn.offsetWidth;

        btn.classList.add('tp9s-spinning');

        var original = btn.textContent;

        btn.textContent = '✅';

        setTimeout(
            function () {
                btn.classList.remove('tp9s-spinning');
                btn.textContent = original;
            },
            600
        );
    }

    function resetStatsData() {
        if (
            !confirm(
                tt(
                    'Réinitialiser toutes les statistiques ?\n\n' +
                    'Cette action est irréversible (usage des proxys, tchat, bande passante, logs, ...).',
                    'Reset all stats?\n\n' +
                    'This cannot be undone (proxy usage, chat, bandwidth, logs, ...).'
                )
            )
        ) {
            return;
        }

        var previousEpoch = pageStats.epoch || 0;

        pageStats = defaultStats();

        clearLiveStreamerHeartbeats(null, true);

        // Le nouvel epoch dit aux autres onglets de jeter ce qu'ils
        // gardaient en mémoire : sinon leur prochaine sauvegarde
        // ferait réapparaître une partie des chiffres effacés.
        pageStats.epoch = previousEpoch + 1;

        saveStatsNow({ authoritative: true });

        logEvent('warn', 'Statistiques réinitialisées');

        renderStatsDashboard();

        var btn = statsDashboard && statsDashboard.querySelector('.tp9s-reset-stats');

        if (btn) {

            // innerHTML et pas textContent : le bouton contient une
            // icône SVG, que textContent effacerait définitivement.
            var original = btn.innerHTML;

            btn.innerHTML = '✅';

            setTimeout(
                function () {
                    btn.innerHTML = original;
                },
                800
            );
        }
    }

    function showStatsDashboard() {
        createStatsDashboard();

        statsDashboardVisible = true;

        statsDashboard.style.display = 'flex';

        renderStatsDashboard();
    }

    function hideStatsDashboard() {
        statsDashboardVisible = false;

        if (typeof hideChatHistoryModal === 'function') {
            hideChatHistoryModal();
        }

        if (statsDashboard) {
            statsDashboard.style.display = 'none';
        }

        // Cet onglet n'a été ouvert QUE pour afficher le dashboard
        // (via openStatsDashboardInNewTab) : fermer = fermer l'onglet.
        // window.close() ne fonctionne que sur un onglet ouvert par
        // du script, ce qui est justement le cas ici.
        if (isDashboardOnlyTab) {
            try {
                window.close();
            } catch (e) {}
        }
    }

    var STATS_TAB_META = {
        overview: { title: 'VUE D’ENSEMBLE', titleEn: 'OVERVIEW', sub: 'Ton activité Twitch et l\'état de tes proxys en un coup d\'œil', subEn: 'Your Twitch activity and proxy status at a glance' },
        relais: { title: 'PROXYS', titleEn: 'PROXIES', sub: 'Classement et utilisation de tes proxys', subEn: 'Ranking and usage of your proxies' },
        streamers: { title: 'STREAMERS', titleEn: 'STREAMERS', sub: 'Statistiques par chaîne regardée', subEn: 'Stats per watched channel' },
        antipub: { title: 'ANTI-PUB', titleEn: 'AD BLOCKING', sub: 'Pubs en cours de stream bloquées en mode Adblock · pubs de début non comptées', subEn: 'Mid-stream ads blocked in Adblock mode · pre-roll ads not counted' },
        habitudes: { title: 'HABITUDES', titleEn: 'HABITS', sub: 'Quand est-ce que tu regardes Twitch ?', subEn: 'When do you watch Twitch?' },
        sauvegarde: { title: 'SAUVEGARDE', titleEn: 'BACKUP', sub: 'Mettre tes statistiques à l\'abri d\'un nettoyage de navigateur', subEn: 'Keep your stats safe from a browser data wipe' },
        logs: { title: 'LOGS', titleEn: 'LOGS', sub: 'Journal des événements du script', subEn: 'The script\'s event log' }
    };

    // ------------------------------------------------------------
    // RAFRAÎCHISSEMENT SANS RECONSTRUCTION
    // ------------------------------------------------------------
    //
    // Le dashboard se rafraîchit dès que les données changent — donc
    // toutes les quelques secondes pendant un stream, puisque
    // l'onglet qui lit écrit ses stats en continu. Avant, chaque
    // rafraîchissement faisait `content.innerHTML = ...` : tout
    // l'onglet était détruit puis reconstruit, à chaque fois.
    //
    // Ce que ça coûtait, visiblement :
    //   - une micro-saccade (des centaines de nœuds recréés) ;
    //   - le halo qui saute : --mx / --my sont écrits SUR l'élément
    //     survolé, son remplaçant ne les a pas, la lumière repart
    //     donc au centre et le fondu du ::after rejoue ;
    //   - l'infobulle qui décroche (rattrapée après coup par
    //     refreshTooltipAnchor) ;
    //   - le graphique SVG entièrement redessiné pour rien.
    //
    // Maintenant on rend le nouvel état DANS UN CONTENEUR DÉTACHÉ,
    // puis on reporte sur l'affichage réel uniquement ce qui diffère :
    // les textes et les attributs. Les éléments survolés ne sont
    // jamais détruits — donc plus rien à recoller après coup, et la
    // fréquence de rafraîchissement n'est pas touchée.
    //
    // Si la structure a bougé pour de bon (une ligne apparaît, un
    // onglet change), la comparaison échoue franchement et on
    // retombe sur la reconstruction complète d'avant.

    // Contenu géré hors des fonctions de rendu : le graphique est
    // dessiné par renderWatchTimeChartSVG, qui a besoin d'une
    // largeur réelle. Dans le rendu en coulisse il reste donc vide —
    // le recopier effacerait le vrai. On n'y touche pas du tout,
    // attributs compris : la classe tp9s-chart-hovering y est posée
    // par le survol et serait sinon retirée sous le curseur.
    var DOM_PATCH_OPAQUE = 'tp9s-chart-canvas';

    function patchElementAttributes(live, next) {

        // La position du halo vit dans le style en ligne, écrite par
        // attachSpotlight. Recopier l'attribut style l'effacerait :
        // c'est exactement le saut qu'on cherche à supprimer.
        var mx = live.style && live.style.getPropertyValue('--mx');
        var my = live.style && live.style.getPropertyValue('--my');

        var i;
        var attr;

        for (i = next.attributes.length - 1; i >= 0; i--) {
            attr = next.attributes[i];

            if (live.getAttribute(attr.name) !== attr.value) {
                live.setAttribute(attr.name, attr.value);
            }
        }

        for (i = live.attributes.length - 1; i >= 0; i--) {
            attr = live.attributes[i];

            if (!next.hasAttribute(attr.name)) {
                live.removeAttribute(attr.name);
            }
        }

        if (mx) {
            live.style.setProperty('--mx', mx);
        }

        if (my) {
            live.style.setProperty('--my', my);
        }
    }

    // Renvoie false dès que les deux arbres divergent structurellement.
    // L'affichage peut alors être à moitié mis à jour : sans
    // importance, l'appelant reconstruit tout derrière.
    function patchDOMInPlace(live, next) {
        if (live.childNodes.length !== next.childNodes.length) {
            return false;
        }

        for (var i = 0; i < live.childNodes.length; i++) {
            var a = live.childNodes[i];
            var b = next.childNodes[i];

            if (a.nodeType !== b.nodeType) {
                return false;
            }

            if (a.nodeType === 3) {
                if (a.nodeValue !== b.nodeValue) {
                    a.nodeValue = b.nodeValue;
                }

                continue;
            }

            if (a.nodeType !== 1) {
                continue;
            }

            if (a.tagName !== b.tagName) {
                return false;
            }

            if (a.classList && a.classList.contains(DOM_PATCH_OPAQUE)) {
                continue;
            }

            patchElementAttributes(a, b);

            if (!patchDOMInPlace(a, b)) {
                return false;
            }
        }

        return true;
    }

    // Empreinte de ce que la vague AFFICHE réellement : c'est la
    // seule chose qui justifie de la redessiner.
    function currentChartSignature() {
        if (statsActiveTab !== 'overview') {
            return null;
        }

        return (
            statsChartMetric + '|' + statsWatchChartRange + '|' +
            getChartBuckets(statsWatchChartRange, statsChartMetric)
                .map(function (bucket) {
                    return bucket.ms;
                })
                .join(',')
        );
    }

    var lastRenderedHTML = null;
    var lastChartSignature = null;

    function renderStatsTabInto(target) {
        if (statsActiveTab === 'overview') {
            renderStatsOverview(target);
        } else if (statsActiveTab === 'relais') {
            renderStatsRelais(target);
        } else if (statsActiveTab === 'streamers') {
            renderStatsStreamers(target);
        } else if (statsActiveTab === 'antipub') {
            renderStatsAntipub(target);
        } else if (statsActiveTab === 'habitudes') {
            renderStatsHabitudes(target);
        } else if (statsActiveTab === 'sauvegarde') {
            renderStatsBackup(target);
                } else if (statsActiveTab === 'logs') {
            renderStatsLogs(target);
        }

        translateStatic(target);
    }

    function updateStatsContentInPlace(content) {
        var staging = document.createElement('div');

        renderStatsTabInto(staging);

        var html = staging.innerHTML;

        // Rien de visible n'a changé : la plupart des écritures de
        // stats ne déplacent aucun chiffre de l'onglet affiché.
        if (html === lastRenderedHTML) {
            return;
        }

        lastRenderedHTML = html;

        if (!patchDOMInPlace(content, staging)) {
            var scrollTop = content.scrollTop;

            // Reconstruction complète : un champ en cours de saisie
            // (la recherche dans les logs) perdrait le focus et le
            // curseur en plein milieu d'un mot. On les note pour les
            // rendre au champ recréé.
            var focused = document.activeElement;

            var focusKey =
                focused &&
                focused.getAttribute &&
                focused.getAttribute('data-tp9-keep-focus');

            var caret = focusKey ? focused.selectionStart : null;

            renderStatsTabInto(content);

            if (focusKey) {
                var restored = content.querySelector(
                    '[data-tp9-keep-focus="' + focusKey + '"]'
                );

                if (restored) {
                    restored.focus();

                    try {
                        restored.setSelectionRange(caret, caret);
                    } catch (e) {}
                }
            }

            content.scrollTop = scrollTop;

            lastChartSignature = currentChartSignature();

            // Reconstruction complète : l'élément survolé a bien été
            // détruit, il faut raccrocher l'infobulle à son
            // remplaçant.
            refreshTooltipAnchor();

            return;
        }

        var signature = currentChartSignature();

        if (signature !== lastChartSignature) {
            lastChartSignature = signature;

            renderWatchTimeChartSVG(content.querySelector('.tp9s-chart-canvas'));
        }
    }

    // Le débit ne transite pas par les statistiques : aucune
    // écriture localStorage ne vient donc déclencher la resynchro
    // habituelle. On redessine quand — et seulement quand — le texte
    // affiché changerait, y compris pour le faire DISPARAÎTRE quand
    // la lecture s'arrête (plus aucun message n'arrive alors : d'où
    // le minuteur, qui est le seul à pouvoir constater la péremption).
    // Les lignes en cours se réécrivent À LA CELLULE, une fois par
    // seconde. Un renderStatsDashboard(true) complet referait tout
    // le tableau au même rythme — l'infobulle survolée, la colonne
    // triée et le défilement compris — pour deux nombres qui
    // changent.
    function refreshLiveStreamerRows() {
        if (!statsDashboard || !statsDashboardVisible || statsActiveTab !== 'streamers') {
            return;
        }

        var rows = statsDashboard.querySelectorAll('.tp9s-table-row-streamers[data-channel]');

        for (var i = 0; i < rows.length; i++) {
            var row = rows[i];

            var channel = row.getAttribute('data-channel');

            var s = pageStats.streamers[channel];

            if (!s) {
                continue;
            }

            var live = isStreamerLive(channel);

            row.classList.toggle('tp9s-row-live', live);

            var dispWatchMs = live
                ? getStreamerLiveWatchMs(channel, s)
                : (s.watchTimeMs || 0);

            var dispBwBytes = live
                ? getStreamerLiveBandwidthBytes(channel, s)
                : (s.bandwidthBytes || 0);

            var watchCell = row.querySelector('[data-tp9-live-watch]');

            if (watchCell) {
                var watchText = live
                    ? formatDurationPrecise(dispWatchMs)
                    : formatDuration(dispWatchMs);

                // Comparé avant écriture : réécrire un textContent
                // identique casse une sélection de texte en cours.
                if (watchCell.textContent !== watchText) {
                    watchCell.textContent = watchText;
                }
            }

            var bwCell = row.querySelector('[data-tp9-live-bw]');

            if (bwCell) {
                var bwHTML = withUnit(
                    live
                        ? formatBytesPrecise(dispBwBytes)
                        : formatBytes(dispBwBytes)
                );

                if (bwCell.innerHTML !== bwHTML) {
                    bwCell.innerHTML = bwHTML;
                }
            }
        }
    }

    var lastThroughputText = null;

    function refreshLiveThroughput() {
        if (!statsDashboardVisible || statsActiveTab !== 'overview') {
            return;
        }

        var text = formatThroughput(getTotalLiveThroughputBps());

        if (text === lastThroughputText) {
            return;
        }

        lastThroughputText = text;

        renderStatsDashboard(true);
    }

    function renderStatsDashboard(silent) {
        if (!statsDashboard) {
            return;
        }

        mountStatsFoot();

        statsDashboard.querySelectorAll('.tp9s-nav-item').forEach(function (btn) {
            btn.classList.toggle(
                'tp9s-nav-active',
                btn.getAttribute('data-tab') === statsActiveTab
            );
        });

        var meta = STATS_TAB_META[statsActiveTab];

        statsDashboard.querySelector('.tp9s-page-title').textContent = tt(meta.title, meta.titleEn);
        statsDashboard.querySelector('.tp9s-page-sub').textContent = tt(meta.sub, meta.subEn);

        var content = statsDashboard.querySelector('.tp9s-content');

        // Resynchro entre onglets : mise à jour sur place, sans
        // détruire ce qui est sous le curseur. Voir le commentaire
        // de updateStatsContentInPlace.
        if (silent) {
            updateStatsContentInPlace(content);

            return;
        }

        renderStatsTabInto(content);

        // Reconstruction complète : la dernière empreinte connue ne
        // correspond plus à rien de comparable (le graphique vient
        // d'être dessiné pour de vrai, pas en coulisse).
        lastRenderedHTML = null;
        lastChartSignature = currentChartSignature();

        // Petite animation d'entrée à chaque changement d'onglet /
        // rafraîchissement manuel, pour un rendu plus vivant.
        content.classList.remove('tp9s-fade');
        void content.offsetWidth;
        content.classList.add('tp9s-fade');
    }

    // navTab (optionnel) : onglet vers lequel la carte navigue au
    // clic ("relais" / "streamers"). historyChannel (optionnel) :
    // en plus de naviguer, ouvre l'historique tchat de ce channel.
    // badge (optionnel, en dernier) : petit HTML déjà échappé, posé
    // à gauche de l'icône — sert à la pastille de débit en direct.
    function statCard(icon, label, value, sub, accent, navTab, historyChannel, badge) {
        var navAttrs = navTab
            ? ' data-nav="' + escapeHTML(navTab) + '"' +
              (historyChannel ? ' data-history-channel="' + escapeHTML(historyChannel) + '"' : '')
            : '';

        return (
            '<div class="tp9s-card' + (navTab ? ' tp9s-card-clickable' : '') + '"' +
                navAttrs +
                ' style="--accent:' + (accent || '#9147ff') + '">' +
                '<div class="tp9s-card-top">' +
                    '<div class="tp9s-card-label">' + escapeHTML(label) + '</div>' +
                    '<div class="tp9s-card-top-right">' +
                        (badge || '') +
                        '<div class="tp9s-card-icon">' + icon + '</div>' +
                    '</div>' +
                '</div>' +
                '<div class="tp9s-card-value">' + escapeHTML(String(value)) + '</div>' +
                '<div class="tp9s-card-sub">' + escapeHTML(sub || '') + '</div>' +
            '</div>'
        );
    }

    // ------------------------------------------------------------
    // GRAPHIQUE "TEMPS DE VISIONNAGE PAR JOUR"
    // ------------------------------------------------------------

    var MONTH_LABELS = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc'];
    var MONTH_LABELS_ABBR_DOT = ['Janv.', 'Févr.', 'Mars', 'Avr.', 'Mai', 'Juin', 'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.'];
    var DAY_LABELS_FULL = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];

    // Sous une colonne de graphique, « Mercredi » ne tient pas.
    var DAY_LABELS_SHORT = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];

    var MONTH_LABELS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    var DAY_LABELS_FULL_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    var DAY_LABELS_SHORT_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    function monthLabels() {
        return uiLang() === 'en' ? MONTH_LABELS_EN : MONTH_LABELS;
    }

    function monthLabelsAbbr() {
        return uiLang() === 'en' ? MONTH_LABELS_EN : MONTH_LABELS_ABBR_DOT;
    }

    function dayLabelsFull() {
        return uiLang() === 'en' ? DAY_LABELS_FULL_EN : DAY_LABELS_FULL;
    }

    function dayLabelsShort() {
        return uiLang() === 'en' ? DAY_LABELS_SHORT_EN : DAY_LABELS_SHORT;
    }

    var STATS_WATCH_RANGES = [
        { id: '24h', label: '24h' },
        { id: '7', label: '7 jours' },
        { id: '30', label: '30 jours' },
        { id: '365', label: '1 an' }
    ];

    var statsWatchChartRange = '24h';

    // 'watch' (temps de visionnage) ou 'bandwidth' (octets) :
    // voir STATS_CHART_METRICS.
    var statsChartMetric = 'watch';

    // range '24h' = fenêtre glissante des dernières 24 heures, un
    // point par heure (voir hourlyWatchTime / hourKeyFor). range
    // '365' regroupe par mois (12 barres), sinon un point par jour
    // (7 ou 30 barres) — sur 1 an, une barre par jour serait
    // illisible et de toute façon on ne conserve pas plus de 370
    // jours d'historique (voir pruneDailyMap).
    function getChartBuckets(range, metricId) {
        var metric =
            STATS_CHART_METRICS[metricId] ||
            STATS_CHART_METRICS.watch;

        var hourlyMap = pageStats[metric.hourly] || {};
        var dailyMap = pageStats[metric.daily] || {};

        var now = new Date();

        if (range === '24h') {
            var hourBuckets = [];

            for (var h = 23; h >= 0; h--) {
                var hourDate = new Date(now.getTime() - h * 60 * 60 * 1000);

                hourBuckets.push({
                    label: pad2(hourDate.getHours()) + 'h',
                    ms: hourlyMap[hourKeyFor(hourDate)] || 0
                });
            }

            return hourBuckets;
        }

        if (range === '365') {
            var monthBuckets = [];

            for (var m = 11; m >= 0; m--) {
                var d = new Date(now.getFullYear(), now.getMonth() - m, 1);

                var monthPrefix = d.getFullYear() + '-' + pad2(d.getMonth() + 1);

                var sum = 0;

                Object.keys(dailyMap).forEach(function (key) {
                    if (key.indexOf(monthPrefix) === 0) {
                        sum += dailyMap[key];
                    }
                });

                monthBuckets.push({
                    label: monthLabels()[d.getMonth()],
                    ms: sum
                });
            }

            return monthBuckets;
        }

        var days = parseInt(range, 10);

        var dayBuckets = [];

        for (var i = days - 1; i >= 0; i--) {
            var day = new Date(now);

            day.setDate(day.getDate() - i);

            var dayLabel;

            if (range === '7') {
                dayLabel = dayLabelsFull()[day.getDay()];
            } else {
                dayLabel = day.getDate() + ' ' + monthLabelsAbbr()[day.getMonth()];
            }

            dayBuckets.push({
                label: dayLabel,
                ms: dailyMap[dateKeyFor(day)] || 0
            });
        }

        return dayBuckets;
    }

    function buildWatchTimeChartHTML() {
        var metric = getChartMetric();

        var buckets = getChartBuckets(statsWatchChartRange, statsChartMetric);

        var rangeButtons = STATS_WATCH_RANGES.map(function (r) {
            return (
                '<button type="button" class="tp9s-chart-range-btn' +
                    (r.id === statsWatchChartRange ? ' tp9s-chart-range-active' : '') +
                    '" data-range="' + r.id + '">' + escapeHTML(r.label) + '</button>'
            );
        }).join('');

        // Les boutons de mesure portent AUSSI la classe des boutons
        // de période : même habillage, sans dupliquer le CSS.
        var metricButtons = Object.keys(STATS_CHART_METRICS).map(function (id) {
            return (
                '<button type="button" class="tp9s-chart-range-btn tp9s-chart-metric-btn' +
                    (id === statsChartMetric ? ' tp9s-chart-range-active' : '') +
                    '" data-metric="' + id + '">' +
                    escapeHTML(tt(STATS_CHART_METRICS[id].button, STATS_CHART_METRICS[id].buttonEn)) +
                '</button>'
            );
        }).join('');

        var total = buckets.reduce(function (acc, b) {
            return acc + b.ms;
        }, 0);

        return (
            '<div class="tp9s-panel">' +
                '<div class="tp9s-panel-title-row">' +
                    '<div>' +
                        '<div class="tp9s-panel-title">' +
                            escapeHTML(tt(metric.title, metric.titleEn)) +
                        '</div>' +
                        '<div class="tp9s-panel-sub">' +
                            escapeHTML(metric.format(total) + ' ' + tt(metric.suffix, metric.suffixEn)) +
                        '</div>' +
                    '</div>' +
                    '<div class="tp9s-chart-controls">' +
                        '<div class="tp9s-chart-range">' + metricButtons + '</div>' +
                        '<div class="tp9s-chart-range">' + rangeButtons + '</div>' +
                    '</div>' +
                '</div>' +
                '<div class="tp9s-chart-canvas"></div>' +
            '</div>'
        );
    }

    // Redessine le graphique d'un panneau DÉJÀ affiché, sans
    // reconstruire tout l'onglet : sinon le scroll saute et les
    // autres cartes se ré-animent à chaque clic sur une période ou
    // une mesure.
    function refreshChartPanel(panel) {
        if (!panel) {
            return;
        }

        var metric = getChartMetric();

        // Les boutons de mesure sont aussi des .tp9s-chart-range-btn
        // (voir plus haut) : cette première passe les désactive tous,
        // la seconde rallume le bon.
        panel.querySelectorAll('.tp9s-chart-range-btn').forEach(function (btn) {
            btn.classList.toggle(
                'tp9s-chart-range-active',
                btn.getAttribute('data-range') === statsWatchChartRange
            );
        });

        panel.querySelectorAll('.tp9s-chart-metric-btn').forEach(function (btn) {
            btn.classList.toggle(
                'tp9s-chart-range-active',
                btn.getAttribute('data-metric') === statsChartMetric
            );
        });

        var titleEl = panel.querySelector('.tp9s-panel-title');

        if (titleEl) {
            titleEl.textContent = tt(metric.title, metric.titleEn);
        }

        var subEl = panel.querySelector('.tp9s-panel-sub');

        if (subEl) {
            var total = getChartBuckets(statsWatchChartRange, statsChartMetric)
                .reduce(function (acc, b) {
                    return acc + b.ms;
                }, 0);

            subEl.textContent = metric.format(total) + ' ' + tt(metric.suffix, metric.suffixEn);
        }

        renderWatchTimeChartSVG(panel.querySelector('.tp9s-chart-canvas'));
    }

    // Spline cubique monotone (Hermite + correction Fritsch-Carlson,
    // la méthode utilisée par D3 "curveMonotoneX") plutôt qu'un
    // Catmull-Rom classique : donne l'effet "vague" demandé, MAIS
    // sans le défaut d'un Catmull-Rom simple, qui calcule chaque
    // tangente à partir des points voisins et peut donc faire
    // dépasser la courbe sous/au-dessus des valeurs réelles — par
    // exemple deux points à 0 juste avant une forte remontée se
    // retrouvaient reliés par un creux sous la ligne de base, alors
    // que la valeur ne descend jamais sous 0 entre ces deux points.
    // La version monotone garantit que la courbe reste toujours
    // comprise entre les valeurs des points qu'elle relie.
    function buildSmoothPath(points) {
        var n = points.length;

        if (n < 2) {
            return n === 1
                ? 'M' + points[0].x + ',' + points[0].y
                : '';
        }

        var dx = [];
        var dy = [];
        var slope = [];

        for (var i = 0; i < n - 1; i++) {
            dx[i] = points[i + 1].x - points[i].x;
            dy[i] = points[i + 1].y - points[i].y;
            slope[i] = dx[i] !== 0 ? dy[i] / dx[i] : 0;
        }

        var tangent = new Array(n);

        tangent[0] = slope[0];
        tangent[n - 1] = slope[n - 2];

        for (var i = 1; i < n - 1; i++) {
            var left = slope[i - 1];
            var right = slope[i];

            // Segment plat, ou changement de sens (pic/creux local) :
            // tangente nulle pour éviter tout dépassement autour de
            // ce point.
            if (left === 0 || right === 0 || (left < 0) !== (right < 0)) {
                tangent[i] = 0;
            } else {
                tangent[i] = (left + right) / 2;
            }
        }

        // Correction Fritsch-Carlson : ramène les tangentes dans la
        // zone où le segment reste monotone (ne dépasse pas y[i] ni
        // y[i+1]) sur chaque intervalle.
        for (var i = 0; i < n - 1; i++) {
            if (slope[i] === 0) {
                tangent[i] = 0;
                tangent[i + 1] = 0;

                continue;
            }

            var a = tangent[i] / slope[i];
            var b = tangent[i + 1] / slope[i];
            var h = Math.sqrt(a * a + b * b);

            if (h > 3) {
                var tau = 3 / h;

                tangent[i] = tau * a * slope[i];
                tangent[i + 1] = tau * b * slope[i];
            }
        }

        var d = 'M' + points[0].x + ',' + points[0].y;

        for (var i = 0; i < n - 1; i++) {
            var p0 = points[i];
            var p1 = points[i + 1];

            var cp1x = p0.x + dx[i] / 3;
            var cp1y = p0.y + (tangent[i] * dx[i]) / 3;
            var cp2x = p1.x - dx[i] / 3;
            var cp2y = p1.y - (tangent[i + 1] * dx[i]) / 3;

            d += ' C' + cp1x + ',' + cp1y + ' ' + cp2x + ',' + cp2y + ' ' + p1.x + ',' + p1.y;
        }

        return d;
    }

    var CHART_HEIGHT = 160;
    var CHART_PAD_X = 8;
    var CHART_PAD_TOP = 16;

    // Marge gauche réservée aux graduations de l'axe vertical
    // ("30 min", "2h", ...) : assez large pour le plus long libellé
    // possible à 9.5px sans que le texte ne déborde du panneau.
    var CHART_PAD_LEFT = 42;

    // Paliers "ronds" candidats pour l'axe vertical : on retient le
    // plus petit qui découpe le max de la période en ~4 graduations,
    // pour ne jamais afficher de libellés du genre "47 min" ou
    // "3h17" sur le côté.
    var CHART_AXIS_STEPS_MS = [1, 2, 5, 10, 15, 30]
        .map(function (min) {
            return min * 60 * 1000;
        })
        .concat(
            [1, 2, 3, 6, 12, 24, 48, 120, 240, 480, 1200, 2400, 4800]
                .map(function (hours) {
                    return hours * 60 * 60 * 1000;
                })
        );

    var CHART_AXIS_TARGET_TICKS = 4;

    // Libellé court pour l'axe : formatDuration() renverrait "1h00"
    // là où "1h" suffit, et "0 min" là où un simple "0" est plus
    // lisible au ras de la ligne de base.
    function formatAxisDuration(ms) {
        if (!ms) {
            return '0';
        }

        if (ms < 60 * 60 * 1000) {
            return Math.round(ms / 60000) + ' min';
        }

        var totalMinutes = Math.round(ms / 60000);

        var hours = Math.floor(totalMinutes / 60);
        var minutes = totalMinutes % 60;

        if (!minutes) {
            return hours + 'h';
        }

        return hours + 'h' + (minutes < 10 ? '0' : '') + minutes;
    }

    var MB_BYTES = 1024 * 1024;

    // Mêmes paliers "ronds" que CHART_AXIS_STEPS_MS, mais en
    // octets. La bascule Mo -> Go se fait à 1000 Mo, comme dans
    // formatBytes().
    var CHART_AXIS_STEPS_BYTES = [10, 25, 50, 100, 250, 500]
        .map(function (mb) {
            return mb * MB_BYTES;
        })
        .concat(
            [1, 2, 5, 10, 25, 50, 100, 250, 500, 1000, 2000, 5000]
                .map(function (gb) {
                    return gb * 1000 * MB_BYTES;
                })
        );

    // formatBytes() donnerait "1024.0 Mo" ou "2.00 Go" : trop long
    // et trop précis pour une graduation d'axe.
    function formatAxisBytes(bytes) {
        if (!bytes) {
            return '0';
        }

        var mb = bytes / MB_BYTES;

        if (mb >= 1000) {
            var gb = mb / 1000;

            return (
                (gb >= 10 ? Math.round(gb) : Math.round(gb * 10) / 10) +
                tt(' Go', ' GB')
            );
        }

        return Math.round(mb) + tt(' Mo', ' MB');
    }

    // Le graphique sert deux mesures : le temps de visionnage et la
    // bande passante. Tout le reste — découpage en périodes, axe à
    // paliers ronds, vague lissée, tooltip — est commun ; seules la
    // source des données, la mise en forme et l'échelle changent.
    // Le champ `ms` d'un point porte donc "la valeur" du point, en
    // millisecondes ou en octets selon la mesure choisie.
    var STATS_CHART_METRICS = {
        watch: {
            title: '🕒 Temps de visionnage', titleEn: '🕒 Watch time', buttonEn: '🕒 Time', suffixEn: 'total over the period',
            button: '🕒 Temps',
            daily: 'dailyWatchTime',
            hourly: 'hourlyWatchTime',
            format: formatDuration,
            axisFormat: formatAxisDuration,
            steps: CHART_AXIS_STEPS_MS,
            emptyTop: 60 * 60 * 1000,
            suffix: 'cumulées sur la période',
            color: '#9147ff',
            colorLight: '#bf94ff',
            glow: 'rgba(145,71,255,.45)',
            glowStrong: 'rgba(145,71,255,.8)'
        },

        // Bleu, et surtout PAS rouge : le rouge veut déjà dire
        // "erreur" partout ailleurs dans le dashboard (latence
        // mauvaise, logs, suppression), une simple mesure de
        // volume s'y lirait comme une alerte.
        bandwidth: {
            title: '📶 Bande passante', titleEn: '📶 Bandwidth', buttonEn: '📶 Data', suffixEn: 'used over the period',
            button: '📶 Données',
            daily: 'dailyBandwidth',
            hourly: 'hourlyBandwidth',
            format: formatBytes,
            axisFormat: formatAxisBytes,
            steps: CHART_AXIS_STEPS_BYTES,
            emptyTop: 1000 * MB_BYTES,
            suffix: 'consommés sur la période',
            color: '#1f9cf0',
            colorLight: '#7ad2ff',
            glow: 'rgba(31,156,240,.45)',
            glowStrong: 'rgba(31,156,240,.8)'
        }
    };

    function getChartMetric() {
        return (
            STATS_CHART_METRICS[statsChartMetric] ||
            STATS_CHART_METRICS.watch
        );
    }

    // Renvoie les graduations, de 0 jusqu'au premier palier rond
    // au-dessus du max de la période. L'échelle suit donc la vague :
    // elle est recalculée à chaque changement de filtre
    // (24h / 7j / 30j / 1 an) ET de mesure.
    function buildChartAxisTicks(max, metric) {

        // Aucune donnée sur la période : on affiche quand même une
        // échelle par défaut, sinon la grille se réduirait à une
        // seule ligne et le graphique aurait l'air cassé.
        var target = max > 0 ? max : metric.emptyTop;

        var rough = target / CHART_AXIS_TARGET_TICKS;

        var steps = metric.steps;

        var step = steps[steps.length - 1];

        for (var i = 0; i < steps.length; i++) {
            if (steps[i] >= rough) {
                step = steps[i];

                break;
            }
        }

        var top = Math.ceil(target / step) * step;

        var ticks = [];

        for (var value = 0; value <= top; value += step) {
            ticks.push({
                ms: value,
                label: metric.axisFormat(value)
            });
        }

        return ticks;
    }

    // Redessine le graphique quand la largeur du conteneur change
    // (redimensionnement de fenêtre, ouverture/fermeture de la
    // sidebar, ...) : indispensable maintenant que le viewBox est
    // calé sur cette largeur — sans ça il resterait figé sur la
    // largeur du tout premier rendu. Un seul observer par conteneur
    // (il persiste même quand son contenu est reconstruit par
    // innerHTML à chaque changement de période).
    function attachChartResizeObserver(container) {
        if (container.__tp9ChartObserved || typeof ResizeObserver === 'undefined') {
            return;
        }

        container.__tp9ChartObserved = true;

        var lastWidth = container.clientWidth;

        var observer = new ResizeObserver(function () {
            var width = container.clientWidth;

            if (width && width !== lastWidth) {
                lastWidth = width;

                renderWatchTimeChartSVG(container);
            }
        });

        observer.observe(container);
    }

    // Dessine le graphique en aire lissée directement en SVG (pas de
    // lib externe) et branche le survol souris/tactile pour la
    // tooltip — impossible à faire en pur innerHTML statique, donc
    // appelé juste après avoir inséré le conteneur dans le DOM.
    //
    // Le viewBox est calé sur la largeur RENDUE du conteneur (et non
    // sur une largeur logique fixe étirée via preserveAspectRatio=
    // "none") : sinon le repère x/y n'est plus carré, et tout ce qui
    // dépend de l'espace utilisateur SVG — stroke-width, le rayon du
    // point au survol, le filtre drop-shadow, le texte des axes — se
    // retrouve déformé/flou de façon non uniforme (cercle qui devient
    // une ellipse, texte étiré, halo pixelisé).
    function renderWatchTimeChartSVG(container) {
        if (!container) {
            return;
        }

        // Conteneur hors document : c'est le rendu en coulisse de
        // updateStatsContentInPlace(). Il n'a aucune largeur à
        // mesurer, et la nouvelle tentative programmée plus bas
        // tournerait en boucle sur un nœud que personne ne verra
        // jamais. Le vrai graphique, lui, est redessiné à part.
        if (container.isConnected === false) {
            return;
        }

        var chartWidth = Math.round(container.clientWidth || 0);

        if (!chartWidth) {

            // Conteneur pas encore mis en page (ex: premier rendu
            // avant que le navigateur n'ait calculé les tailles) :
            // on retente une frame plus tard plutôt que de dessiner
            // avec une largeur bidon qui serait de toute façon fausse.
            requestAnimationFrame(function () {
                renderWatchTimeChartSVG(container);
            });

            return;
        }

        attachChartResizeObserver(container);

        var metric = getChartMetric();

        // Le halo de la courbe, le point de survol ET les boutons
        // de mesure/période sont teintés par le CSS : on lui passe
        // la couleur de la mesure en cours.
        //
        // Les variables sont posées sur le PANNEAU et non sur le
        // canvas : les boutons sont des FRÈRES du canvas, et une
        // variable CSS n'hérite que vers le bas — portées par le
        // canvas elles ne les atteindraient jamais. Le canvas étant
        // un descendant du panneau, la courbe les voit toujours.
        var chartScope = container.closest('.tp9s-panel') || container;

        chartScope.style.setProperty('--tp9-chart-color', metric.color);
        chartScope.style.setProperty('--tp9-chart-glow', metric.glow);
        chartScope.style.setProperty('--tp9-chart-glow-strong', metric.glowStrong);

        var buckets = getChartBuckets(statsWatchChartRange, statsChartMetric);

        var showLabels = true;

        var bottomPad = showLabels ? 22 : 10;

        var innerW = chartWidth - CHART_PAD_LEFT - CHART_PAD_X;
        var innerH = CHART_HEIGHT - CHART_PAD_TOP - bottomPad;

        var max = buckets.reduce(function (acc, b) {
            return Math.max(acc, b.ms);
        }, 0);

        if (!buckets.length) {
            container.innerHTML = '<div class="tp9s-empty">' + tt('Aucune donnée.', 'No data.') + '</div>';

            return;
        }

        // Le sommet de la vague n'est plus calé sur la valeur max
        // brute (qui ne tombe presque jamais sur un palier lisible)
        // mais sur la dernière graduation : c'est ce qui rend les
        // libellés de gauche exploitables à l'oeil.
        var axisTicks = buildChartAxisTicks(max, metric);

        var axisTop = axisTicks[axisTicks.length - 1].ms || 1;

        var points = buckets.map(function (b, i) {
            var x = buckets.length > 1
                ? CHART_PAD_LEFT + (innerW * i) / (buckets.length - 1)
                : CHART_PAD_LEFT + innerW / 2;

            var y = CHART_PAD_TOP + innerH - (b.ms / axisTop) * innerH;

            return { x: x, y: y, ms: b.ms, label: b.label };
        });

        var linePath = buildSmoothPath(points);

        var baseline = CHART_PAD_TOP + innerH;

        var areaPath =
            linePath +
            ' L' + points[points.length - 1].x + ',' + baseline +
            ' L' + points[0].x + ',' + baseline +
            ' Z';

        // Grille horizontale + graduations : dessinées en premier
        // pour rester DERRIÈRE l'aire et la courbe.
        var gridSVG = axisTicks.map(function (t) {
            var y = Math.round(
                (CHART_PAD_TOP + innerH - (t.ms / axisTop) * innerH) * 10
            ) / 10;

            return (
                '<line class="tp9s-chart-grid-line' +
                    (t.ms === 0 ? ' tp9s-chart-grid-base' : '') +
                    '" x1="' + CHART_PAD_LEFT + '" y1="' + y +
                    '" x2="' + (CHART_PAD_LEFT + innerW) + '" y2="' + y +
                    '"></line>' +
                '<text x="' + (CHART_PAD_LEFT - 8) + '" y="' + y +
                    '" class="tp9s-chart-axis-label tp9s-chart-axis-label-y"' +
                    ' text-anchor="end" dominant-baseline="middle">' +
                    escapeHTML(t.label) + '</text>'
            );
        }).join('');

        var labelStep = points.length > 14 ? Math.ceil(points.length / 7) : 1;
        var labelsSVG = showLabels
            ? points.map(function (p, idx) {
                if (labelStep > 1 && (idx % labelStep !== 0) && idx !== points.length - 1) {
                    return '';
                }
                if (labelStep > 1 && idx === points.length - 1 && ((idx % labelStep) < Math.ceil(labelStep / 2))) {
                    return '';
                }
                return (
                    '<text x="' + p.x + '" y="' + (CHART_HEIGHT - 6) +
                    '" class="tp9s-chart-axis-label" text-anchor="middle">' +
                    escapeHTML(p.label) + '</text>'
                );
            }).join('')
            : '';

        container.innerHTML =
            '<svg class="tp9s-chart-svg" viewBox="0 0 ' + chartWidth + ' ' + CHART_HEIGHT + '">' +
                '<defs>' +
                    '<linearGradient id="tp9sChartFill" x1="0" y1="0" x2="0" y2="1">' +
                        '<stop offset="0%" stop-color="' + metric.color + '" stop-opacity="0.5"/>' +
                        '<stop offset="100%" stop-color="' + metric.color + '" stop-opacity="0"/>' +
                    '</linearGradient>' +
                    '<linearGradient id="tp9sChartStroke" x1="0" y1="0" x2="1" y2="0">' +
                        '<stop offset="0%" stop-color="' + metric.colorLight + '"/>' +
                        '<stop offset="100%" stop-color="' + metric.color + '"/>' +
                    '</linearGradient>' +
                '</defs>' +
                gridSVG +
                '<path class="tp9s-chart-area" d="' + areaPath + '"></path>' +
                '<path class="tp9s-chart-line" d="' + linePath + '"></path>' +
                labelsSVG +
                '<g class="tp9s-chart-hover">' +
                    '<line class="tp9s-chart-hover-line" x1="0" y1="' + CHART_PAD_TOP + '" x2="0" y2="' + baseline + '"></line>' +
                    '<circle class="tp9s-chart-hover-dot" r="4"></circle>' +
                '</g>' +
            '</svg>' +
            '<div class="tp9s-chart-tooltip"></div>';

        var svg = container.querySelector('.tp9s-chart-svg');
        var hoverLine = container.querySelector('.tp9s-chart-hover-line');
        var hoverDot = container.querySelector('.tp9s-chart-hover-dot');
        var tooltip = container.querySelector('.tp9s-chart-tooltip');

        // Le viewBox correspond exactement à la taille rendue du SVG
        // (mesurée plus haut) : un simple ratio position-souris /
        // taille-rendue, multiplié par cette même largeur, retombe
        // donc directement sur les coordonnées utilisées pour les
        // points, sans aucune distorsion x/y à compenser.
        function handleMove(clientX, clientY) {
            var rect = svg.getBoundingClientRect();

            if (!rect.width) {
                return;
            }

            var relX = ((clientX - rect.left) / rect.width) * chartWidth;

            var nearestIndex = 0;
            var nearestDist = Infinity;

            points.forEach(function (p, i) {
                var dist = Math.abs(p.x - relX);

                if (dist < nearestDist) {
                    nearestDist = dist;
                    nearestIndex = i;
                }
            });

            var point = points[nearestIndex];

            container.classList.add('tp9s-chart-hovering');

            hoverLine.setAttribute('x1', point.x);
            hoverLine.setAttribute('x2', point.x);

            hoverDot.setAttribute('cx', point.x);
            hoverDot.setAttribute('cy', point.y);

            tooltip.textContent = point.label + ' · ' + metric.format(point.ms);

            var tooltipLeftPct = (point.x / chartWidth) * 100;
            var tooltipTopPct = (point.y / CHART_HEIGHT) * 100;

            tooltip.style.left = tooltipLeftPct + '%';
            tooltip.style.top = tooltipTopPct + '%';

            tooltip.classList.toggle('tp9s-chart-tooltip-left', tooltipLeftPct > 60);
        }

        function handleLeave() {
            container.classList.remove('tp9s-chart-hovering');
        }

        svg.addEventListener('mousemove', function (event) {
            handleMove(event.clientX, event.clientY);
        });

        svg.addEventListener('mouseleave', handleLeave);

        svg.addEventListener('touchmove', function (event) {
            if (event.touches && event.touches[0]) {
                handleMove(event.touches[0].clientX, event.touches[0].clientY);
            }
        }, { passive: true });

        svg.addEventListener('touchend', handleLeave);
    }

    function renderStatsOverview(content) {
        var ranking = getProxyRanking24h();

        // Le classement est trié par score : la carte "meilleure
        // latence" doit donc chercher le minimum elle-même plutôt
        // que de prendre le premier de la liste.
        var bestProxy = ranking.reduce(function (best, p) {
            if (p.avgLatency === null) {
                return best;
            }

            return (!best || p.avgLatency < best.avgLatency) ? p : best;
        }, null);

        var mostUsed = getMostUsedProxy();

        var topWatched = getTopStreamerByWatchTime();

        var topChatted = getTopStreamerByChatMessages();

        var activeCount = pageConfig.proxies.filter(function (p) { return p.enabled; }).length;

        // Débit en cours, tous onglets qui lisent confondus. Null
        // dès qu'aucun n'a rien téléchargé depuis 20 s : la pastille
        // disparaît alors au lieu d'afficher une valeur morte.
        var liveThroughputText = formatThroughput(getTotalLiveThroughputBps());

        var directPlaybacks = getDirectPlaybacks7d();

        var lastDirect = directPlaybacks[directPlaybacks.length - 1];

        var topWatchedAvatar = topWatched ? getStreamerAvatarUrl(topWatched.channel) : null;
        var topChattedAvatar = topChatted ? getStreamerAvatarUrl(topChatted.channel) : null;

        if (topWatched) {
            ensureChannelMeta(topWatched.channel, onChannelMetaUpdated);
        }

        if (topChatted) {
            ensureChannelMeta(topChatted.channel, onChannelMetaUpdated);
        }

        // Rangée principale : l'essentiel en un coup d'œil.
        var primaryCards = [
            statCard(
                topWatchedAvatar
                    ? '<img src="' + escapeHTML(topWatchedAvatar) + '" alt="">'
                    : '🏆',
                'TOP STREAMER REGARDÉ',
                topWatched ? getStreamerDisplayName(topWatched.channel) : '—',
                topWatched ? formatDuration(topWatched.watchTimeMs) + tt(' cumulées', ' total') : 'aucune donnée',
                '#ff9d4d',
                'streamers'
            ),

            statCard(
                topChattedAvatar
                    ? '<img src="' + escapeHTML(topChattedAvatar) + '" alt="">'
                    : '🔥',
                'TOP STREAMER CHATTÉ',
                topChatted ? getStreamerDisplayName(topChatted.channel) : '—',
                topChatted ? topChatted.chatMessages + tt(' message(s) envoyés', ' message(s) sent') : 'aucune donnée',
                '#7ae8b0',
                'streamers',
                topChatted ? topChatted.channel : null
            ),

            statCard(
                '📶',
                'BANDE PASSANTE TOTALE',
                formatBytes(pageStats.totals.bandwidthBytesGlobal),
                bandwidthSourceLabel() + tt(' • cumulé depuis le début', ' • total since the start'),
                '#1f9cf0',
                null,
                null,
                liveThroughputText
                    ? '<span class="tp9s-card-live">' +
                        '<span class="tp9s-card-live-dot"></span>' +
                        escapeHTML(liveThroughputText) +
                      '</span>'
                    : ''
            ),

            statCard(
                '🕒',
                'TEMPS DE VISIONNAGE',
                formatDuration(pageStats.totals.watchTimeMsGlobal),
                'mesuré · lecture réelle • cumulé sur tous les streamers',
                '#bf94ff',
                'streamers'
            ),

            // La seule carte qui dise si le script a fait son
            // travail : chaque passage en direct est un moment où
            // les pubs ont pu revenir. Vert tant qu'il n'y en a
            // aucun, ambre dès le premier.
            statCard(
                directPlaybacks.length ? '⚠️' : '🛡️',
                'PASSAGES EN DIRECT (7J)',
                directPlaybacks.length,
                directPlaybacks.length
                    ? tt('dernier ', 'last ') + formatSessionDate(lastDirect.t) +
                        (lastDirect.tried
                            ? ' · ' + lastDirect.tried + tt(' proxys tentés', ' proxies tried')
                            : '')
                    : 'aucun · les proxys ont toujours tenu',
                directPlaybacks.length ? '#ffcf7a' : '#00d084'
            )
        ].join('');

        // Rangée secondaire, affichée SOUS le classement des relais
        // pour ne pas surcharger le haut de page.
        var secondaryCards = [
            statCard(
                '🛡️',
                'PUBS BLOQUÉES (ADBLOCK)',
                formatPubs(pageStats.totals.adPubsGlobal),
                formatCoupures(pageStats.totals.adsBlockedGlobal) + ' · ' +
                    formatAdSaved(pageStats.totals.adsBlockedMsGlobal || 0) + tt(' de pub évitée', ' of ads avoided'),
                '#00e57a',
                'antipub'
            ),

            statCard(
                '🧪',
                'TESTS EFFECTUÉS',
                pageStats.totals.testsCount,
                'depuis le début',
                '#4fc3f7',
                'relais'
            ),

            statCard(
                '💬',
                'TES MESSAGES TCHAT',
                pageStats.totals.chatMessagesGlobal,
                'tous streamers confondus',
                '#ff8fd6',
                'streamers'
            ),

            statCard(
                '🥇',
                'PROXY LE PLUS UTILISÉ',
                mostUsed ? mostUsed.name : '—',
                mostUsed ? mostUsed.count + tt(' fois', mostUsed.count === 1 ? ' time' : ' times') : 'aucune donnée',
                '#9147ff',
                'relais'
            ),

            statCard(
                '📡',
                'PROXYS ACTIFS',
                activeCount,
                tt('sur ', 'out of ') + pageConfig.proxies.length + tt(' configurés', ' configured'),
                '#9147ff',
                'relais'
            ),

            statCard(
                '⚡',
                'MEILLEURE LATENCE (7J)',
                bestProxy ? bestProxy.avgLatency + ' ms' : '—',
                bestProxy ? bestProxy.name : 'aucun test récent',
                '#00d084',
                'relais'
            )
        ].join('');

        var top = ranking.slice(0, 3);

        var medals = ['🥇', '🥈', '🥉'];

        var leaderboardRows = top.map(function (p, index) {
            return (
                '<div class="tp9s-lead-row">' +
                    '<div class="tp9s-lead-rank">' + (medals[index] || ('#' + (index + 1))) + '</div>' +
                    '<div class="tp9s-lead-name" data-tp9-raw>' + escapeHTML(p.name) + '</div>' +
                    '<div class="tp9s-lead-latency" style="color:' + latencyColor(p.avgLatency) + '">' +
                        (p.avgLatency !== null ? p.avgLatency + ' ms' : 'non testé') +
                    '</div>' +
                    '<div class="tp9s-lead-rate">' +
                        (p.successRate !== null ? p.successRate + tt('% réussite', '% success') : '—') +
                    '</div>' +
                    '<div class="tp9s-lead-usage">' +
                        (p.score !== null ? 'score ' + p.score : '—') +
                    '</div>' +
                '</div>'
            );
        }).join('');

        content.innerHTML = `

            <div class="tp9s-cards">${primaryCards}</div>

            ${buildMeasurementNoteHTML()}

            <div class="tp9s-panel">
                <div class="tp9s-panel-title-row">
                    <div>
                        <div class="tp9s-panel-title">🏆 Meilleurs proxys (7 jours)</div>
                        <div class="tp9s-panel-sub">Score combinant le taux de réussite et la latence moyenne</div>
                    </div>
                    <button type="button" class="tp9s-panel-link" data-nav="relais">Voir tous les proxys →</button>
                </div>
                <div class="tp9s-lead-list">
                    ${
                        leaderboardRows ||
                        '<div class="tp9s-empty">Lance un test pour voir le classement.</div>'
                    }
                </div>
            </div>

            ${buildWatchTimeChartHTML()}

            <div class="tp9s-cards tp9s-cards-secondary">${secondaryCards}</div>

        `;

        renderWatchTimeChartSVG(content.querySelector('.tp9s-chart-canvas'));
    }

    // Libellé de la provenance des octets comptabilisés, pour ne
    // pas faire passer une estimation pour une mesure (ni l'inverse).
    function bandwidthSourceLabel() {
        if (pageStats.bandwidthSource === 'network') {
            return tt('mesuré · réseau', 'measured · network');
        }

        if (pageStats.bandwidthSource === 'decoder') {
            return tt('mesuré · décodeur', 'measured · decoder');
        }

        return tt('estimation', 'estimate');
    }

    function buildMeasurementNoteHTML() {
        var measured =
            pageStats.bandwidthSource &&
            pageStats.bandwidthSource !== 'estimate';

        if (measured) {
            return (
                '<div class="tp9s-note tp9s-note-ok">' +
                    tt(
                        '✅ Ce ne sont pas des estimations : la bande passante compte les ' +
                        '<strong>octets réellement téléchargés</strong> (' +
                        escapeHTML(bandwidthSourceLabel()) + ') et le temps de visionnage suit la ' +
                        '<strong>progression réelle de la lecture</strong>. La bande passante ' +
                        'affichée reste un total cumulé, pas le débit instantané.',
                        '✅ These are not estimates: bandwidth counts the ' +
                        '<strong>bytes actually downloaded</strong> (' +
                        escapeHTML(bandwidthSourceLabel()) + ') and watch time follows the ' +
                        '<strong>real progress of playback</strong>. The bandwidth shown ' +
                        'is a running total, not the current bitrate.'
                    ) +
                '</div>'
            );
        }

        return (
            '<div class="tp9s-note">' +
                tt(
                    'ℹ️ Le temps de visionnage est mesuré sur la progression réelle de la ' +
                    'lecture, mais la bande passante n\'a pas pu être mesurée sur ce ' +
                    'navigateur : elle est <strong>estimée</strong> d\'après la résolution ' +
                    'vidéo. C\'est un <strong>total cumulé</strong>, pas le débit en cours.',
                    'ℹ️ Watch time is measured on the real progress of playback, but ' +
                    'bandwidth could not be measured on this browser: it is ' +
                    '<strong>estimated</strong> from the video resolution. It is a ' +
                    '<strong>running total</strong>, not the current bitrate.'
                ) +
            '</div>'
        );
    }

    function successRateClass(rate) {
        if (rate === null) return '';
        if (rate >= 80) return 'tp9s-progress-good';
        if (rate >= 50) return 'tp9s-progress-mid';
        return 'tp9s-progress-bad';
    }

    function latencyColor(latencyMs) {
        if (latencyMs === null) return '#888';
        if (latencyMs < 600) return '#00d084';
        if (latencyMs < 1000) return '#ffcf7a';
        return '#ff6b6b';
    }

    // ------------------------------------------------------------
    // MICRO-COURBE DE LATENCE (tableau Proxys)
    // ------------------------------------------------------------
    //
    // proxyHistory garde déjà 7 jours de tests et on n'en sortait
    // qu'une moyenne — or une moyenne noie exactement ce qu'on veut
    // voir : un proxy qui se dégrade lentement avant de tomber en
    // quarantaine. L'échelle est LOCALE à chaque proxy (min/max de sa
    // propre série) : la courbe montre une tendance, pas un niveau,
    // le niveau est déjà donné par le nombre juste à côté.
    //
    // La latence monte vers le HAUT : une courbe qui grimpe = un
    // proxy qui ralentit.

    var SPARK_W = 46;
    var SPARK_H = 15;

    function sparklineSVG(values, color) {
        if (!values || values.length < 2) {
            return '';
        }

        var min = Math.min.apply(null, values);
        var max = Math.max.apply(null, values);

        // Série parfaitement plate : sans ce garde, la division
        // donnerait NaN et le tracé disparaîtrait.
        var span = (max - min) || 1;

        var points = values.map(function (value, index) {
            var x = (SPARK_W * index) / (values.length - 1);

            var y =
                (SPARK_H - 1.5) -
                ((value - min) / span) * (SPARK_H - 3);

            return (
                (Math.round(x * 10) / 10) + ',' +
                (Math.round(y * 10) / 10)
            );
        }).join(' ');

        return (
            '<span class="tp9s-spark-wrap"' +
                ' data-tp9-tip-info data-tp9-tip="Tendance de la latence"' +
                ' data-tp9-tip-sub="' + values.length +
                tt(' derniers tests réussis · vers le haut = plus lent', ' latest successful tests · up = slower') + '">' +
                '<svg class="tp9s-spark" width="' + SPARK_W +
                    '" height="' + SPARK_H +
                    '" viewBox="0 0 ' + SPARK_W + ' ' + SPARK_H +
                    '" aria-hidden="true">' +
                    '<polyline points="' + points +
                        '" fill="none" stroke="' + color +
                        '" stroke-width="1.5" stroke-linecap="round"' +
                        ' stroke-linejoin="round"/>' +
                '</svg>' +
            '</span>'
        );
    }

    function initialLetter(text) {
        return escapeHTML((text || '?').charAt(0).toUpperCase());
    }

    // Sépare le nombre de son unité pour pouvoir atténuer la
    // seconde : à luminosité égale, « 3.2 Go » se lit moins vite
    // que « 3.2 » suivi d'un « Go » plus discret. Réservé aux
    // valeurs du type « 420 ms » / « 3.2 Go » — surtout pas aux
    // durées, où « 1h30 » serait coupé n'importe où.
    function withUnit(text) {
        var parts = String(text).match(/^([\d.,]+)\s*(.*)$/);

        if (!parts || !parts[2]) {
            return escapeHTML(String(text));
        }

        return (
            escapeHTML(parts[1]) +
            '<span class="tp9s-unit">' + escapeHTML(parts[2]) + '</span>'
        );
    }

    // Le score n'était qu'un nombre nu : rien ne disait sur quelle
    // échelle il se lit, ni si un grand chiffre est bon. Une pastille
    // colorée par palier répond aux deux d'un coup d'œil.
    function scoreTone(score) {
        if (score === null) return '#777';
        if (score >= 80) return '#00d084';
        if (score >= 55) return '#ffcf7a';

        return '#ff6b6b';
    }

    function scoreLabel(score) {
        if (score >= 80) return 'excellent';
        if (score >= 55) return tt('correct', 'fair');

        return tt('faible', 'weak');
    }

    // « positif = plus lent en vrai » demandait de retenir une
    // convention de signe pour lire une carte. Une phrase entière
    // coûte le même espace et ne se déchiffre pas.
    function describeLatencyGap(gapMs) {
        if (!gapMs) {
            return tt('aussi rapide en lecture qu\'aux tests', 'as fast in playback as in tests');
        }

        return tt(
            Math.abs(gapMs) + ' ms plus ' +
            (gapMs > 0 ? 'lent' : 'rapide') +
            ' en lecture qu\'aux tests',
            Math.abs(gapMs) + ' ms ' +
            (gapMs > 0 ? 'slower' : 'faster') +
            ' in playback than in tests'
        );
    }

    // ------------------------------------------------------------
    // TRI DES TABLEAUX "RELAIS" / "STREAMERS" (en-têtes cliquables)
    // ------------------------------------------------------------

    // Direction appliquée par défaut au premier clic sur une colonne
    // (avant ça, elle bascule juste asc<->desc sur re-clic) : pour
    // la latence, "petit = bon" donc croissant ; pour tout le reste
    // (réussite, tests, usage, bande passante, temps regardé,
    // messages), "grand = intéressant" donc décroissant.
    var RELAIS_SORT_DEFAULT_DIR = {
        score: 'desc',
        avgLatency: 'asc',
        liveLatency: 'asc',
        successRate: 'desc',
        testCount: 'desc',
        usage: 'desc',
        bandwidth: 'desc'
    };

    var STREAMERS_SORT_DEFAULT_DIR = {
        watchTimeMs: 'desc',
        chatMessages: 'desc',
        adPubs: 'desc',
        bandwidthBytes: 'desc'
    };

    var statsRelaisSortKey = 'score';
    var statsRelaisSortDir = 'desc';

    var statsStreamersSortKey = 'watchTimeMs';
    var statsStreamersSortDir = 'desc';

    var SORT_RANK_MEDALS = ['🥇', '🥈', '🥉'];

    function sortRankHTML(index) {
        return SORT_RANK_MEDALS[index] || ('#' + (index + 1));
    }

    // En-tête de colonne cliquable, avec petite flèche indiquant le
    // sens quand c'est la colonne triée actuellement.
    function sortableHeaderHTML(label, table, key, activeKey, activeDir, tip, tipSub) {
        var isActive = key === activeKey;

        var arrow = isActive
            ? '<span class="tp9s-sort-arrow">' + (activeDir === 'asc' ? '▲' : '▼') + '</span>'
            : '';

        // Une colonne dont le libellé ne suffit pas (Score, et les
        // deux latences qui ne mesurent pas la même chose) peut
        // s'expliquer là où on se pose la question : sur son titre.
        var tipAttrs = tip
            ? ' data-tp9-tip="' + escapeHTML(tip) + '"' +
                (tipSub ? ' data-tp9-tip-sub="' + escapeHTML(tipSub) + '"' : '')
            : '';

        return (
            '<div class="tp9s-td tp9s-sortable' + (isActive ? ' tp9s-sort-active' : '') + '"' +
                ' data-sort-table="' + table + '" data-sort-key="' + key + '"' +
                tipAttrs + '>' +
                escapeHTML(label) + arrow +
            '</div>'
        );
    }

    // Bascule asc/desc si on re-clique la colonne déjà triée, sinon
    // adopte la direction par défaut de la nouvelle colonne.
    function toggleSort(table, key) {
        if (table === 'relais') {
            if (statsRelaisSortKey === key) {
                statsRelaisSortDir = statsRelaisSortDir === 'asc' ? 'desc' : 'asc';
            } else {
                statsRelaisSortKey = key;
                statsRelaisSortDir = RELAIS_SORT_DEFAULT_DIR[key] || 'desc';
            }
        } else if (table === 'streamers') {
            if (statsStreamersSortKey === key) {
                statsStreamersSortDir = statsStreamersSortDir === 'asc' ? 'desc' : 'asc';
            } else {
                statsStreamersSortKey = key;
                statsStreamersSortDir = STREAMERS_SORT_DEFAULT_DIR[key] || 'desc';
            }
        }
    }

    function renderStatsRelais(content) {
        var ranking = getProxyRanking24h();

        // getProxyRanking24h() renvoie déjà les relais triés par
        // latence croissante (utilisé tel quel par le podium de la
        // Vue d'ensemble) : on re-trie une copie selon la colonne
        // actuellement sélectionnée dans CE tableau, sans affecter
        // ce classement partagé. null (jamais testé) reste toujours
        // en fin de liste, quel que soit le sens du tri.
        var key = statsRelaisSortKey;
        var dir = statsRelaisSortDir;

        var sorted = ranking.slice().sort(function (a, b) {
            var av = a[key];
            var bv = b[key];

            if (av === null && bv === null) return 0;
            if (av === null) return 1;
            if (bv === null) return -1;

            return dir === 'asc' ? av - bv : bv - av;
        });

        // ---- cartes ----

        var cutoff7d = Date.now() - STATS_HISTORY_MS;

        var totalTests = 0;
        var totalOk = 0;

        pageConfig.proxies.forEach(function (proxy) {
            (pageStats.proxyHistory[proxy.id] || []).forEach(function (entry) {
                if (entry.t < cutoff7d) {
                    return;
                }

                totalTests++;

                if (entry.ok) {
                    totalOk++;
                }
            });
        });

        var globalRate = totalTests
            ? Math.round((totalOk / totalTests) * 100)
            : null;

        var quarantined = pageConfig.proxies.filter(function (proxy) {
            return proxy.quarantine;
        }).length;

        // Le mieux classé pour lequel on a LES DEUX latences : c'est
        // le seul cas où la comparaison veut dire quelque chose.
        var gapProxy = ranking.filter(function (item) {
            return item.avgLatency !== null && item.liveLatency !== null;
        })[0] || null;

        var gapMs = gapProxy
            ? (gapProxy.liveLatency - gapProxy.avgLatency)
            : null;

        var leader = ranking[0] && ranking[0].score !== null ? ranking[0] : null;

        var proxyCards = [
            statCard(
                '🥇',
                'PROXY EN TÊTE',
                leader ? leader.name : '—',
                leader
                    ? 'score ' + leader.score + ' · ' + leader.avgLatency + ' ms'
                    : 'aucun test récent',
                '#bf94ff'
            ),

            statCard(
                '🎯',
                'RÉUSSITE GLOBALE (7J)',
                globalRate !== null ? globalRate + tt(' %', '%') : '—',
                totalTests
                    ? totalOk + tt(' réussis sur ', ' passed out of ') + totalTests + ' tests'
                    : 'aucun test sur la période',
                globalRate === null || globalRate >= 80
                    ? '#00d084'
                    : (globalRate >= 50 ? '#ffcf7a' : '#ff6b6b')
            ),

            statCard(
                '💤',
                'EN QUARANTAINE',
                quarantined,
                tt('sur ', 'out of ') + pageConfig.proxies.length + tt(' proxys configurés', ' configured proxies'),
                quarantined ? '#ffcf7a' : '#00d084'
            ),

            // Deux mesures du même proxy : si elles s'écartent, c'est
            // que les tests ne racontent pas ce que la lecture subit
            // vraiment.
            statCard(
                '⚖️',
                'ÉCART TEST ↔ RÉEL',
                gapMs === null
                    ? '—'
                    : (gapMs > 0 ? '+' : '') + gapMs + ' ms',
                gapProxy
                    ? gapProxy.name + tt(' : ', ': ') + describeLatencyGap(gapMs)
                    : 'il faut les deux mesures sur un même proxy',
                '#4fc3f7'
            )
        ].join('');

        var rows = sorted.map(function (p, index) {
            var rateCls = successRateClass(p.successRate);

            return (
                '<div class="tp9s-table-row tp9s-table-row-relais">' +
                    '<div class="tp9s-td tp9s-td-rank">' + sortRankHTML(index) + '</div>' +
                    '<div class="tp9s-td tp9s-td-name-flex">' +
                        '<div class="tp9s-avatar" style="--accent:' + p.accent + '"' +
                            p.tip + '>' +
                            p.icon +
                        '</div>' +
                        '<span data-tp9-raw>' + escapeHTML(p.name) + '</span>' +
                        (
                            p.quarantined
                                ? '<span class="tp9s-quarantine-badge"' +
                                    ' data-tp9-tip="Proxy en quarantaine"' +
                                    ' data-tp9-tip-sub="Aucune réponse depuis des jours : écarté de' +
                                    ' la course, mais re-testé automatiquement toutes les heures.">💤</span>'
                                : ''
                        ) +
                    '</div>' +
                    '<div class="tp9s-td tp9s-td-score">' +
                        (
                            p.score !== null
                                ? '<span class="tp9s-score-badge" style="--tone:' +
                                    scoreTone(p.score) + '"' +
                                    ' data-tp9-tip-info data-tp9-tip="Score ' + p.score + ' / 100 · ' +
                                    scoreLabel(p.score) + '"' +
                                    ' data-tp9-tip-sub="' + escapeHTML(tt(
                                        p.successRate + ' % de réussite et ' + p.avgLatency +
                                        ' ms de latence moyenne. Le score part du taux de' +
                                        ' réussite et le rabote à mesure que la latence' +
                                        ' dépasse 300 ms.',
                                        p.successRate + '% success and ' + p.avgLatency +
                                        ' ms average latency. The score starts from the' +
                                        ' success rate and drops as latency goes above 300 ms.'
                                    )) + '">' +
                                    p.score +
                                  '</span>'
                                : '<span class="tp9s-td-dim">—</span>'
                        ) +
                    '</div>' +
                    '<div class="tp9s-td tp9s-td-latency" style="color:' + latencyColor(p.avgLatency) + ';">' +
                        '<span>' +
                            (p.avgLatency !== null ? withUnit(p.avgLatency + ' ms') : '—') +
                        '</span>' +
                        sparklineSVG(p.latencySeries, latencyColor(p.avgLatency)) +
                    '</div>' +
                    '<div class="tp9s-td tp9s-td-live" style="color:' + latencyColor(p.liveLatency) + ';">' +
                        (p.liveLatency !== null ? withUnit(p.liveLatency + ' ms') : '—') +
                    '</div>' +
                    '<div class="tp9s-td tp9s-td-flex">' +
                        (
                            p.successRate !== null
                                ? '<span class="tp9s-progress ' + rateCls + '">' +
                                    '<span class="tp9s-progress-fill" style="width:' + p.successRate + '%"></span>' +
                                  '</span>' + p.successRate +
                                  '<span class="tp9s-unit">%</span>'
                                : '<span class="tp9s-td-dim">—</span>'
                        ) +
                    '</div>' +

                    // Colonnes d'appoint : atténuées, pour que l'œil
                    // tombe sur le nom et le score plutôt que sur
                    // huit nombres de même valeur visuelle.
                    '<div class="tp9s-td tp9s-td-dim">' + p.testCount + '</div>' +
                    '<div class="tp9s-td tp9s-td-dim">' + p.usage + '</div>' +
                    '<div class="tp9s-td tp9s-td-dim">' +
                        withUnit(formatBytes(p.bandwidth)) +
                    '</div>' +
                '</div>'
            );
        }).join('');

        content.innerHTML = `

            <div class="tp9s-cards">${proxyCards}</div>

            <div class="tp9s-panel">
                <div class="tp9s-panel-title">📡 Classement des proxys</div>
                <div class="tp9s-panel-sub">
                    Score = réussite pondérée par la latence, sur les 7 derniers jours ·
                    « latence test » = mesurée par les tests automatiques, « latence réelle » =
                    subie pendant la lecture · clique un en-tête pour trier
                </div>

                <div class="tp9s-table">
                    <div class="tp9s-table-row tp9s-table-row-relais tp9s-table-head">
                        <div class="tp9s-td"></div>
                        <div class="tp9s-td tp9s-td-name">Proxy</div>
                        ${sortableHeaderHTML('Score', 'relais', 'score', key, dir,
                            'Score sur 100 · plus il est haut, mieux c\'est',
                            'Réussite sur 7 jours, rabotée si la latence dépasse 300 ms.')}
                        ${sortableHeaderHTML('Latence test', 'relais', 'avgLatency', key, dir,
                            'Latence des tests provoqués',
                            'Moyenne des tests du script sur 7 jours.')}
                        ${sortableHeaderHTML('Latence réelle', 'relais', 'liveLatency', key, dir,
                            'Latence subie pendant la lecture',
                            'Temps de réponse du relais quand il a gagné la course.')}
                        ${sortableHeaderHTML('Réussite', 'relais', 'successRate', key, dir)}
                        ${sortableHeaderHTML('Tests 7j', 'relais', 'testCount', key, dir)}
                        ${sortableHeaderHTML('Utilisations', 'relais', 'usage', key, dir)}
                        ${sortableHeaderHTML('Bande passante (total)', 'relais', 'bandwidth', key, dir)}
                    </div>
                    ${
                        rows ||
                        '<div class="tp9s-empty">Aucun proxy configuré.</div>'
                    }
                </div>
            </div>

        `;
    }

    function renderStatsStreamers(content) {
        var channels = Object.keys(pageStats.streamers);

        var key = statsStreamersSortKey;
        var dir = statsStreamersSortDir;

        channels.sort(function (a, b) {
            var av = pageStats.streamers[a][key] || 0;
            var bv = pageStats.streamers[b][key] || 0;

            return dir === 'asc' ? av - bv : bv - av;
        });

        var maxBandwidth = channels.reduce(function (max, channel) {
            var st = pageStats.streamers[channel];
            return Math.max(max, getStreamerLiveBandwidthBytes(channel, st));
        }, 0);

        // ---- cartes ----

        var weekCutoff = Date.now() - STATS_HISTORY_MS;

        var seenThisWeek = channels.filter(function (channel) {
            return (pageStats.streamers[channel].lastSeen || 0) >= weekCutoff;
        }).length;

        // Seuls ceux réellement regardés : une fiche à 0 minute
        // tirerait la moyenne vers le bas sans rien vouloir dire.
        var watchedChannels = channels.filter(function (channel) {
            return pageStats.streamers[channel].watchTimeMs > 0;
        });

        var totalWatchMs = watchedChannels.reduce(function (acc, channel) {
            return acc + pageStats.streamers[channel].watchTimeMs;
        }, 0);

        var top3Ms = watchedChannels
            .map(function (channel) {
                return pageStats.streamers[channel].watchTimeMs;
            })
            .sort(function (a, b) {
                return b - a;
            })
            .slice(0, 3)
            .reduce(function (acc, ms) {
                return acc + ms;
            }, 0);

        var concentration = totalWatchMs
            ? Math.round((top3Ms / totalWatchMs) * 100)
            : null;

        // Messages envoyés par heure réellement regardée : la seule
        // façon de comparer deux périodes de durées différentes.
        var chatPerHour = totalWatchMs
            ? Math.round(
                (pageStats.totals.chatMessagesGlobal /
                    (totalWatchMs / 3600000)) * 10
              ) / 10
            : null;

        var streamerCards = [
            statCard(
                '🎥',
                'STREAMERS SUIVIS',
                channels.length,
                seenThisWeek + tt(' vu(s) ces 7 derniers jours', ' seen in the last 7 days'),
                '#9147ff'
            ),

            statCard(
                '🕒',
                'TEMPS MOYEN PAR STREAMER',
                watchedChannels.length
                    ? formatDuration(Math.round(totalWatchMs / watchedChannels.length))
                    : '—',
                watchedChannels.length
                    ? tt('sur ', 'over ') + watchedChannels.length + tt(' streamer(s) regardé(s)', ' streamer(s) watched')
                    : 'aucun visionnage enregistré',
                '#bf94ff'
            ),

            statCard(
                '🎯',
                'CONCENTRATION',
                concentration !== null ? concentration + tt(' %', '%') : '—',
                concentration !== null
                    ? 'de ton temps sur tes 3 streamers préférés'
                    : 'aucun visionnage enregistré',
                '#ff9d4d'
            ),

            statCard(
                '💬',
                'BAVARDAGE',
                chatPerHour !== null ? chatPerHour : '—',
                chatPerHour !== null
                    ? 'messages envoyés par heure regardée'
                    : 'aucun visionnage enregistré',
                '#ff8fd6'
            )
        ].join('');

        var AVATAR_COLORS = ['#9147ff', '#00d084', '#4fc3f7', '#ff8fd6', '#ffcf7a', '#ff6b6b'];

        var rows = channels.map(function (channel, index) {
            var s = pageStats.streamers[channel];

            var bestProxyId = null;
            var bestProxyCount = 0;

            Object.keys(s.proxyUsage || {}).forEach(function (id) {
                if (s.proxyUsage[id] > bestProxyCount) {
                    bestProxyCount = s.proxyUsage[id];
                    bestProxyId = id;
                }
            });

            var proxyObj = bestProxyId
                ? pageConfig.proxies.find(function (p) { return p.id === bestProxyId; })
                : null;

            var live = isStreamerLive(channel);

            var dispWatchMs = live
                ? getStreamerLiveWatchMs(channel, s)
                : (s.watchTimeMs || 0);

            var dispBwBytes = live
                ? getStreamerLiveBandwidthBytes(channel, s)
                : (s.bandwidthBytes || 0);

            var bwPercent = maxBandwidth
                ? Math.max(6, Math.round((dispBwBytes / maxBandwidth) * 100))
                : 0;

            var avatarColor = AVATAR_COLORS[index % AVATAR_COLORS.length];

            var displayName = getStreamerDisplayName(channel);

            var avatarUrl = getStreamerAvatarUrl(channel);

            // Manque encore en cache : on la déclenche ici aussi
            // (au cas où le streamer n'a jamais généré d'écriture
            // de stats en direct, ex: import d'anciennes stats).
            ensureChannelMeta(channel, onChannelMetaUpdated);

            var avatarHTML = avatarUrl
                ? '<img class="tp9s-avatar-img" src="' + escapeHTML(avatarUrl) + '" alt="">'
                : (
                    '<div class="tp9s-avatar" style="--accent:' + avatarColor + '">' +
                        initialLetter(displayName) +
                    '</div>'
                );

            return (
                '<div class="tp9s-table-row tp9s-table-row-streamers' +
                    (live ? ' tp9s-row-live' : '') +
                    '" data-channel="' + escapeHTML(channel) + '">' +
                    '<div class="tp9s-td tp9s-td-rank">' + sortRankHTML(index) + '</div>' +
                    '<div class="tp9s-td tp9s-td-name-flex">' +
                        avatarHTML +
                        '<span data-tp9-raw>' + escapeHTML(displayName) + '</span>' +
                        // Le point vert bat au rythme du tick de
                        // visionnage : il dit que la mesure tourne,
                        // pas seulement que la chaîne est en ligne.
                        '<span class="tp9s-live-dot"' +
                            ' data-tp9-tip="En cours de lecture"' +
                            ' data-tp9-tip-sub="Chiffres mis à jour en direct pendant la lecture."' +
                            '></span>' +
                    '</div>' +
                    // La colonne qui porte le classement par défaut :
                    // c'est elle qu'on vient lire, elle ne doit pas
                    // avoir le même poids que le reste de la ligne.
                    '<div class="tp9s-td tp9s-td-strong" data-tp9-live-watch>' +
                        escapeHTML(
                            live
                                ? formatDurationPrecise(dispWatchMs)
                                : formatDuration(dispWatchMs)
                        ) +
                    '</div>' +
                    '<div class="tp9s-td">' +
                        (
                            s.chatMessages > 0
                                ? '<button type="button" class="tp9s-msg-count" data-channel="' +
                                    escapeHTML(channel) + '">' + s.chatMessages + '</button>'
                                : '<span class="tp9s-td-dim">' + s.chatMessages + '</span>'
                        ) +
                    '</div>' +
                    '<div class="tp9s-td">' +
                        (
                            s.adsBlocked > 0
                                ? '<span class="tp9s-tag" style="--tone:#00e57a"' +
                                    ' data-tp9-tip-info data-tp9-tip="' + escapeHTML(formatPubs(s.adPubs) + ' · ' + formatCoupures(s.adsBlocked)) + '"' +
                                    ' data-tp9-tip-sub="' +
                                    escapeHTML(formatAdSaved(s.adsBlockedMs || 0) + tt(' de pub évitée sur cette chaîne, en mode Adblock.', ' of ads avoided on this channel, in Adblock mode.')) +
                                    '">🛡️ ' + (s.adPubs || 0) + '</span>' + adMedalHTML(s)
                                : '<span class="tp9s-td-dim">0</span>' + adMedalHTML(s)
                        ) +
                    '</div>' +
                    '<div class="tp9s-td tp9s-td-flex tp9s-td-dim">' +
                        '<span class="tp9s-progress">' +
                            '<span class="tp9s-progress-fill" style="width:' + bwPercent + '%;background:' + avatarColor + '"></span>' +
                        '</span>' +
                        '<span data-tp9-live-bw>' +
                            withUnit(
                                live
                                    ? formatBytesPrecise(dispBwBytes)
                                    : formatBytes(dispBwBytes)
                            ) +
                        '</span>' +
                    '</div>' +
                    '<div class="tp9s-td">' +
                        (
                            proxyObj
                                ? '<span class="tp9s-tag" style="--tone:' +
                                    getProxyAccent(proxyObj) + '">' +
                                    getProxyIcon(proxyObj) + ' ' +
                                    escapeHTML(proxyObj.name) +
                                  '</span>'
                                : '<span class="tp9s-td-dim">—</span>'
                        ) +
                    '</div>' +
                    '<div class="tp9s-td">' +
                        '<button type="button" class="tp9s-streamer-delete"' +
                            ' data-channel="' + escapeHTML(channel) + '"' +
                            ' data-tp9-tip="Supprimer cette fiche"' +
                            ' data-tp9-tip-sub="Retire ce streamer et sa part des totaux."' +
                            ' aria-label="Supprimer cette fiche">' +
                            trashIconSVG(13) +
                        '</button>' +
                    '</div>' +
                '</div>'
            );
        }).join('');

        content.innerHTML = `

            <div class="tp9s-cards">${streamerCards}</div>

            <div class="tp9s-panel">
                <div class="tp9s-panel-title-row">
                    <div>
                        <div class="tp9s-panel-title">🎥 Streamers suivis</div>
                        <div class="tp9s-panel-sub">
                            Temps de visionnage, tes messages tchat et bande passante par streamer ·
                            clique un en-tête pour trier, ou sur le nombre de messages pour voir l'historique
                        </div>
                    </div>
                    <button type="button" class="tp9s-panel-link tp9s-streamers-clean">
                        Nettoyer les fiches fantômes
                    </button>
                </div>

                <div class="tp9s-table">
                    <div class="tp9s-table-row tp9s-table-row-streamers tp9s-table-head">
                        <div class="tp9s-td"></div>
                        <div class="tp9s-td tp9s-td-name">Streamer</div>
                        ${sortableHeaderHTML('Temps regardé', 'streamers', 'watchTimeMs', key, dir)}
                        ${sortableHeaderHTML('Tes messages', 'streamers', 'chatMessages', key, dir)}
                        ${sortableHeaderHTML('Pubs bloquées', 'streamers', 'adPubs', key, dir,
                            'Pubs bloquées par le mode Adblock',
                            'Pubs en cours de stream. Survole un nombre pour le détail.')}
                        ${sortableHeaderHTML('Bande passante (total)', 'streamers', 'bandwidthBytes', key, dir)}
                        <div class="tp9s-td">Proxy principal</div>
                        <div class="tp9s-td"></div>
                    </div>
                    ${
                        rows ||
                        '<div class="tp9s-empty">Regarde un stream pour commencer à collecter des stats.</div>'
                    }
                </div>
            </div>

        `;
    }

    // ------------------------------------------------------------
    // ONGLET ANTI-PUB (pubs bloquées par le mode Adblock)
    // ------------------------------------------------------------

    var AD_BACKUP_LABELS_EN = {
        embed: 'Embedded player',
        popout: 'Popout player',
        autoplay: 'Autoplay player',
        vod: 'Ad-free VOD',
        proxy: 'Proxy',
        blank: 'Blank image'
    };

    function adBackupLabel(id) {
        return tt(AD_BACKUP_LABELS[id] || id, AD_BACKUP_LABELS_EN[id] || id);
    }

    var AD_BACKUP_LABELS = {
        embed: 'Lecteur intégré',
        popout: 'Lecteur popout',
        autoplay: 'Lecteur autoplay',
        vod: 'VOD sans pub',
        proxy: 'Proxy',
        blank: 'Image vide'
    };

    // « 1 pub », « 5 pubs » ; « 1 coupure », « 3 coupures ».
    function formatPubs(n) {
        n = n || 0;
        return n + tt(n > 1 ? ' pubs' : ' pub', n === 1 ? ' ad' : ' ads');
    }

    function formatCoupures(n) {
        n = n || 0;
        return n + tt(n > 1 ? ' coupures' : ' coupure', n === 1 ? ' break' : ' breaks');
    }

    // « 42 s », « 3 min 20 s », « 1h05 » : une pub dure rarement
    // plus d'une minute, l'arrondi à la minute ne dirait rien.
    function formatAdSaved(ms) {
        var total = Math.round((ms || 0) / 1000);
        if (total < 60) {
            return total + ' s';
        }
        if (total < 3600) {
            var rest = total % 60;
            return Math.floor(total / 60) + ' min' + (rest ? ' ' + rest + ' s' : '');
        }
        return formatDuration(ms);
    }

    function adBackupTag(entry) {
        if (!entry.backup) {
            return '<span class="tp9s-td-dim">—</span>';
        }
        var blank = entry.backup === 'blank';
        var isVod = entry.backup === 'vod';
        return (
            '<span class="tp9s-tag" style="--tone:' + (blank ? '#ffcf7a' : '#00e57a') + '"' +
                ' data-tp9-tip-info data-tp9-tip="' + escapeHTML(blank ? tt('Aucun flux sans pub trouvé', 'No ad-free stream found') : tt('Flux sans pub utilisé', 'Ad-free stream used')) + '"' +
                ' data-tp9-tip-sub="' + escapeHTML(
                    blank
                        ? tt('La pub a été remplacée par une image vide le temps de la coupure.', 'The ad was replaced by a blank image during the break.')
                        : isVod
                            ? tt('Lecture continue sur la VOD du live (~30 s du direct), sans aucune coupure pub.', 'Continuous playback on the live VOD (~30s behind live), with zero ad breaks.')
                            : tt('Le même stream, pris sur un autre lecteur Twitch sans pub.', 'The same stream, taken from another ad-free Twitch player.')
                ) + '">' +
                escapeHTML(adBackupLabel(entry.backup)) +
                (entry.quality ? ' · ' + escapeHTML(entry.quality) : '') +
            '</span>'
        );
    }

    function renderStatsAntipub(content) {
        var totals = pageStats.totals;
        var count = totals.adsBlockedGlobal || 0;
        var savedMs = totals.adsBlockedMsGlobal || 0;
        var events = pageStats.adBlocks || [];

        var weekCutoff = Date.now() - STATS_HISTORY_MS;
        var week = events.filter(function (e) {
            return e.t >= weekCutoff;
        });
        var weekPubs = week.reduce(function (acc, e) {
            return acc + (typeof e.pubs === 'number' ? e.pubs : 1);
        }, 0);
        var weekMs = week.reduce(function (acc, e) {
            return acc + (e.ms || 0);
        }, 0);

        var finished = events.filter(function (e) {
            return e.ms > 0;
        });
        var averageMs = finished.length
            ? finished.reduce(function (acc, e) { return acc + e.ms; }, 0) / finished.length
            : 0;
        var longest = finished.reduce(function (best, e) {
            return !best || e.ms > best.ms ? e : best;
        }, null);

        var backups = {};
        events.forEach(function (e) {
            if (e.backup) {
                backups[e.backup] = (backups[e.backup] || 0) + 1;
            }
        });
        var topBackup = null;
        Object.keys(backups).forEach(function (id) {
            if (id !== 'blank' && (!topBackup || backups[id] > backups[topBackup])) {
                topBackup = id;
            }
        });
        var blanks = backups.blank || 0;

        var cards = [
            statCard(
                '🛡️',
                'PUBS BLOQUÉES',
                formatPubs(totals.adPubsGlobal),
                formatCoupures(count) + ' · ' + formatPubs(weekPubs) + tt(' ces 7 derniers jours', ' in the last 7 days'),
                '#00e57a'
            ),

            statCard(
                '⏳',
                'TEMPS DE PUB ÉVITÉ',
                formatAdSaved(savedMs),
                averageMs
                    ? tt('environ ', 'about ') + formatAdSaved(averageMs) + tt(' par coupure', ' per break')
                    : 'aucune coupure terminée',
                '#4fc3f7'
            ),

            statCard(
                '📺',
                'PLUS LONGUE COUPURE',
                longest ? formatAdSaved(longest.ms) : '—',
                longest
                    ? getStreamerDisplayName(longest.channel) + ' · ' + formatSessionDate(longest.t)
                    : 'aucune donnée',
                '#bf94ff'
            ),

            statCard(
                '🔀',
                'FLUX DE SECOURS',
                topBackup ? adBackupLabel(topBackup) : '—',
                blanks
                    ? tt('image vide ', 'blank image ') + blanks + tt(' fois', blanks === 1 ? ' time' : ' times')
                    : (events.length ? tt('jamais d\'image vide', 'never a blank image') : 'aucune donnée'),
                blanks ? '#ffcf7a' : '#00d084'
            )
        ].join('');

        // ---- par streamer ----

        var lastByChannel = {};
        events.forEach(function (e) {
            if (!lastByChannel[e.channel] || e.t > lastByChannel[e.channel]) {
                lastByChannel[e.channel] = e.t;
            }
        });

        // Part de pub : sur le temps regardé en mode Adblock, et à
        // partir d'une minute (en dessous, une seule coupure ferait
        // 80 %). Du plus chargé en pub au moins chargé ; les chaînes
        // sans part calculable ferment la marche, par nombre de pubs.
        var shareOf = function (s) {
            return (s.adShareWatchMs || 0) >= 60000
                ? adShareOf(s)
                : null;
        };
        // Une chaîne regardée sans aucune pub mérite aussi sa ligne :
        // c'est elle qui aura la plus belle médaille.
        var channels = Object.keys(pageStats.streamers).filter(function (channel) {
            var s = pageStats.streamers[channel];
            return s.adsBlocked > 0 || (s.adShareWatchMs || 0) > 0;
        }).sort(function (a, b) {
            var sa = shareOf(pageStats.streamers[a]);
            var sb = shareOf(pageStats.streamers[b]);
            if ((sa === null) !== (sb === null)) {
                return sa === null ? 1 : -1;
            }
            if (sa !== null && sa !== sb) {
                return sb - sa;
            }
            return (pageStats.streamers[b].adPubs || 0) - (pageStats.streamers[a].adPubs || 0);
        });
        var shareCell = function (s) {
            var pct = shareOf(s);
            if (pct === null) {
                return (
                    '<span class="tp9s-td-dim" data-tp9-tip="Pas encore assez de visionnage"' +
                        ' data-tp9-tip-sub="Calculée à partir d\'1 min regardée en mode Adblock.">—</span>'
                );
            }
            var high = pct >= AD_SHARE_HIGH;
            return (
                '<span class="tp9s-adshare' + (high ? ' tp9s-adshare-high' : '') + '"' +
                    ' data-tp9-tip-info data-tp9-tip="' + escapeHTML(formatAdShare(pct) + tt(' du temps regardé était de la pub', ' of watch time was ads')) + '"' +
                    ' data-tp9-tip-sub="' + escapeHTML(
                        formatAdSaved(s.adShareAdMs || 0) + tt(' de pub sur ', ' of ads over ') +
                        formatDuration(s.adShareWatchMs) + tt(' regardées.', ' watched.') +
                        ((s.adShareWatchMs || 0) < AD_MEDAL_MIN_WATCH_MS
                            ? tt(' Médaille dans ', ' Medal in ') +
                                Math.max(1, Math.ceil((AD_MEDAL_MIN_WATCH_MS - s.adShareWatchMs) / 60000)) + ' min.'
                            : '')
                    ) + '">' +
                    '<span class="tp9s-adshare-bar"><i style="width:' + Math.min(100, pct).toFixed(1) + '%"></i></span>' +
                    '<b>' + escapeHTML(formatAdShare(pct)) + '</b>' +
                    adMedalHTML(s) +
                '</span>'
            );
        };

        var streamerRows = channels.map(function (channel, index) {
            var s = pageStats.streamers[channel];
            var displayName = getStreamerDisplayName(channel);
            var avatarUrl = getStreamerAvatarUrl(channel);

            ensureChannelMeta(channel, onChannelMetaUpdated);

            return (
                '<div class="tp9s-table-row tp9s-table-row-antipub">' +
                    '<div class="tp9s-td tp9s-td-rank">' + sortRankHTML(index) + '</div>' +
                    '<div class="tp9s-td tp9s-td-name-flex">' +
                        (avatarUrl
                            ? '<img class="tp9s-avatar-img" src="' + escapeHTML(avatarUrl) + '" alt="">'
                            : '<div class="tp9s-avatar" style="--accent:#00a85a">' + initialLetter(displayName) + '</div>') +
                        '<span data-tp9-raw>' + escapeHTML(displayName) + '</span>' +
                    '</div>' +
                    '<div class="tp9s-td"><span class="tp9s-td-strong">' + escapeHTML(formatPubs(s.adPubs)) + '</span>' +
                        '<span class="tp9s-td-dim"> · ' + escapeHTML(formatCoupures(s.adsBlocked)) + '</span></div>' +
                    '<div class="tp9s-td">' + escapeHTML(formatAdSaved(s.adsBlockedMs || 0)) + '</div>' +
                    '<div class="tp9s-td">' + shareCell(s) + '</div>' +
                    '<div class="tp9s-td tp9s-td-dim">' +
                        (lastByChannel[channel] ? escapeHTML(formatSessionDate(lastByChannel[channel])) : '—') +
                    '</div>' +
                '</div>'
            );
        }).join('');

        // ---- dernières coupures ----

        var recentRows = events.slice(-15).reverse().map(function (e) {
            var running =
                !e.ms &&
                (
                    (spCurrentAdKey &&
                        spCurrentAdKey.t === e.t &&
                        spCurrentAdKey.channel === e.channel) ||
                    (typeof expVodCommercialBreak !== 'undefined' &&
                        expVodCommercialBreak &&
                        expVodCommercialBreak.t === e.t &&
                        expVodCommercialBreak.channel === e.channel)
                );

            return (
                '<div class="tp9s-table-row tp9s-table-row-adlog">' +
                    '<div class="tp9s-td tp9s-td-dim">' + escapeHTML(formatSessionDate(e.t)) + '</div>' +
                    '<div class="tp9s-td tp9s-td-name" data-tp9-raw>' + escapeHTML(getStreamerDisplayName(e.channel)) + '</div>' +
                    '<div class="tp9s-td">' +
                        (e.ms
                            ? escapeHTML(formatAdSaved(e.ms))
                            : '<span class="tp9s-td-dim">' + (running ? tt('en cours…', 'playing…') : '—') + '</span>') +
                    '</div>' +
                    '<div class="tp9s-td">' +
                        (typeof e.pubs !== 'number'
                            ? '<span class="tp9s-td-dim" data-tp9-tip="Nombre de pubs inconnu"' +
                                ' data-tp9-tip-sub="Coupure enregistrée avant le comptage pub par pub : comptée comme 1 pub.">—</span>'
                            : e.pubs
                                ? escapeHTML(formatPubs(e.pubs))
                                : '<span class="tp9s-td-dim">' + (running ? '…' : '—') + '</span>') +
                    '</div>' +
                    '<div class="tp9s-td">' + adBackupTag(e) + '</div>' +
                '</div>'
            );
        }).join('');

        var olderNote = count > events.length
            ? '<div class="tp9s-note">ℹ️ ' + (count - events.length) + tt(
                ' coupure(s) pub ont été comptées avant l\'arrivée de cet onglet : elles sont dans les totaux, ' +
                'mais pas dans le détail par streamer ni dans la liste.',
                ' ad break(s) were counted before this tab existed: they are in the totals, ' +
                'but not in the per-streamer details or the list.') + '</div>'
            : '';

        content.innerHTML =
            '<div class="tp9s-cards">' + cards + '</div>' +
            olderNote +

            '<div class="tp9s-panel">' +
                '<div class="tp9s-panel-title">🎥 Par streamer</div>' +
                '<div class="tp9s-panel-sub">Les chaînes où le mode Adblock a bloqué des pubs, de la plus chargée en pub à la moins chargée</div>' +
                '<div class="tp9s-table">' +
                    '<div class="tp9s-table-row tp9s-table-row-antipub tp9s-table-head">' +
                        '<div class="tp9s-td"></div>' +
                        '<div class="tp9s-td tp9s-td-name">Streamer</div>' +
                        '<div class="tp9s-td" data-tp9-tip="Pubs et coupures" data-tp9-tip-sub="Chaque pub compte. Une coupure regroupe les pubs qui passent d\'affilée.">Pubs bloquées</div>' +
                        '<div class="tp9s-td">Temps évité</div>' +
                        '<div class="tp9s-td" data-tp9-tip="Part de pub" data-tp9-tip-sub="Temps de pub sur temps regardé, en mode Adblock.">Part de pub</div>' +
                        '<div class="tp9s-td">Dernière pub</div>' +
                    '</div>' +
                    (streamerRows ||
                        '<div class="tp9s-empty">Aucune pub bloquée pour l\'instant. ' +
                        'Le compteur tourne en mode Adblock (menu du script → 🔀 MODE).</div>') +
                '</div>' +
            '</div>' +

            '<div class="tp9s-panel">' +
                '<div class="tp9s-panel-title">🕒 Dernières coupures pub</div>' +
                '<div class="tp9s-panel-sub">Les 15 dernières coupures, avec leur nombre de pubs et le flux utilisé à la place</div>' +
                '<div class="tp9s-table">' +
                    '<div class="tp9s-table-row tp9s-table-row-adlog tp9s-table-head">' +
                        '<div class="tp9s-td">Quand</div>' +
                        '<div class="tp9s-td tp9s-td-name">Streamer</div>' +
                        '<div class="tp9s-td">Durée</div>' +
                        '<div class="tp9s-td">Pubs</div>' +
                        '<div class="tp9s-td">À la place</div>' +
                    '</div>' +
                    (recentRows || '<div class="tp9s-empty">Rien pour le moment.</div>') +
                '</div>' +
            '</div>';
    }

    // Retire une fiche streamer ET sa contribution aux totaux
    // globaux. L'historique journalier et la carte des habitudes ne
    // sont pas décomposables par streamer : ils restent inchangés,
    // et la confirmation le dit clairement.
    function deleteStreamerStats(channel) {
        var streamer = pageStats.streamers[channel];

        if (!streamer) {
            return;
        }

        if (
            !confirm(
                tt(
                    'Supprimer la fiche de ' + getStreamerDisplayName(channel) + ' ?\n\n' +
                    'Son temps de visionnage, ses messages et sa bande passante seront ' +
                    'retirés des totaux.\n' +
                    'Le graphique et la carte des habitudes ne sont pas décomposables ' +
                    'par streamer : ils resteront inchangés.',
                    'Delete the entry of ' + getStreamerDisplayName(channel) + '?\n\n' +
                    'Its watch time, messages and bandwidth will be removed from the totals.\n' +
                    'The chart and the habits map cannot be split per streamer: ' +
                    'they will stay unchanged.'
                )
            )
        ) {
            return;
        }

        subtractStreamerFromTotals(streamer);

        delete pageStats.streamers[channel];

        clearLiveStreamerHeartbeats(channel, true);

        saveStatsNow();

        logEvent('warn', 'Fiche streamer supprimée : ' + channel);

        renderStatsDashboard();
    }

    function subtractStreamerFromTotals(streamer) {
        pageStats.totals.watchTimeMsGlobal = Math.max(
            0,
            pageStats.totals.watchTimeMsGlobal - (streamer.watchTimeMs || 0)
        );

        pageStats.totals.chatMessagesGlobal = Math.max(
            0,
            pageStats.totals.chatMessagesGlobal - (streamer.chatMessages || 0)
        );

        pageStats.totals.bandwidthBytesGlobal = Math.max(
            0,
            pageStats.totals.bandwidthBytesGlobal - (streamer.bandwidthBytes || 0)
        );

        pageStats.totals.adsBlockedGlobal = Math.max(
            0,
            (pageStats.totals.adsBlockedGlobal || 0) - (streamer.adsBlocked || 0)
        );

        pageStats.totals.adsBlockedMsGlobal = Math.max(
            0,
            (pageStats.totals.adsBlockedMsGlobal || 0) - (streamer.adsBlockedMs || 0)
        );

        pageStats.totals.adPubsGlobal = Math.max(
            0,
            (pageStats.totals.adPubsGlobal || 0) - (streamer.adPubs || 0)
        );

        pageStats.totals.adblockWatchMsGlobal = Math.max(
            0,
            (pageStats.totals.adblockWatchMsGlobal || 0) - (streamer.adblockWatchMs || 0)
        );
    }

    // Fiches créées par un aperçu automatique (accueil, Parcourir)
    // avant que getActivePlayback() ne filtre ces lectures : de la
    // bande passante, mais aucun visionnage ni message.
    function cleanPhantomStreamers() {
        var phantoms = Object.keys(pageStats.streamers).filter(function (channel) {
            var s = pageStats.streamers[channel];

            return !s.watchTimeMs && !s.chatMessages && !s.adsBlocked;
        });

        if (!phantoms.length) {
            alert(
                tt(
                    'Aucune fiche fantôme : tous tes streamers ont du temps de ' +
                    'visionnage ou des messages.',
                    'No ghost entry: all your streamers have watch time or messages.'
                )
            );

            return;
        }

        var preview = phantoms.slice(0, 15).join(', ') +
            (phantoms.length > 15 ? ', …' : '');

        if (
            !confirm(
                tt(
                    'Supprimer ' + phantoms.length +
                    ' fiche(s) sans aucun visionnage ni message ?\n\n',
                    'Delete ' + phantoms.length +
                    ' entry(ies) with no watch time and no message?\n\n'
                ) + preview
            )
        ) {
            return;
        }

        phantoms.forEach(function (channel) {
            subtractStreamerFromTotals(pageStats.streamers[channel]);

            delete pageStats.streamers[channel];

            clearLiveStreamerHeartbeats(channel, true);
        });

        saveStatsNow();

        logEvent('warn', phantoms.length + ' fiche(s) streamer fantôme(s) supprimée(s)');

        renderStatsDashboard();
    }

    // ------------------------------------------------------------
    // ONGLET HABITUDES (heatmap 7 x 24)
    // ------------------------------------------------------------

    // Lundi en premier (getDay() renvoie 0 pour dimanche).
    var HEATMAP_DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

    // Échelle de la frise horaire des sessions.
    var MINUTES_PER_DAY = 24 * 60;

    // Une couleur par jour : sept barres du même violet ne se
    // distinguaient que par leur longueur, et l'œil devait faire
    // l'aller-retour jusqu'au libellé pour savoir à qui elles
    // appartenaient. Aucun rouge : il veut dire « erreur » partout
    // ailleurs dans le dashboard.
    var WEEKDAY_COLORS = {
        1: '#9147ff',
        2: '#4fc3f7',
        3: '#00d084',
        4: '#ffcf7a',
        5: '#ff9d4d',
        6: '#ff8fd6',
        0: '#2dd4bf'
    };

    function getSessionStats() {
        var counted = (pageStats.sessions || []).filter(function (s) {
            return s && s.ms > 0;
        });

        if (!counted.length) {
            return { count: 0, averageMs: 0, longest: null };
        }

        var totalMs = counted.reduce(function (acc, s) {
            return acc + s.ms;
        }, 0);

        var longest = counted.reduce(function (best, s) {
            return (!best || s.ms > best.ms) ? s : best;
        }, null);

        return {
            count: counted.length,
            averageMs: Math.round(totalMs / counted.length),
            longest: longest,
            recent: counted.slice(-10).reverse()
        };
    }

    // Jours consécutifs avec du visionnage, en remontant depuis
    // aujourd'hui. La journée en cours ne casse pas la série tant
    // qu'elle est vide : on repart alors d'hier. La boucle se termine
    // forcément, dailyWatchTime étant purgé au-delà d'un an.
    function getCurrentWatchStreak() {
        var streak = 0;

        var day = new Date();

        if (!pageStats.dailyWatchTime[dateKeyFor(day)]) {
            day.setDate(day.getDate() - 1);
        }

        while (pageStats.dailyWatchTime[dateKeyFor(day)]) {
            streak++;

            day.setDate(day.getDate() - 1);
        }

        return streak;
    }

    function heatmapLevelClass(ms, max) {
        if (!ms) {
            return '';
        }

        var ratio = ms / max;

        if (ratio > 0.75) return ' tp9s-heat-l4';
        if (ratio > 0.5) return ' tp9s-heat-l3';
        if (ratio > 0.25) return ' tp9s-heat-l2';

        return ' tp9s-heat-l1';
    }

    // Cumul par jour de semaine reconstruit depuis l'historique
    // JOURNALIER (jusqu'à 370 jours conservés) : contrairement à la
    // heatmap, qui ne peut se remplir qu'à partir de maintenant,
    // cette répartition est disponible immédiatement pour qui a déjà
    // de l'historique.
    function getWatchTimeByWeekday() {
        var totals = [0, 0, 0, 0, 0, 0, 0];

        Object.keys(pageStats.dailyWatchTime).forEach(function (key) {
            var parts = key.split('-');

            if (parts.length !== 3) {
                return;
            }

            var date = new Date(
                parseInt(parts[0], 10),
                parseInt(parts[1], 10) - 1,
                parseInt(parts[2], 10)
            );

            if (isNaN(date.getTime())) {
                return;
            }

            totals[date.getDay()] += pageStats.dailyWatchTime[key];
        });

        return totals;
    }

    // Date courte et lisible pour une session ("mar. 18/09 21:30").
    function formatSessionDate(timestamp) {
        try {
            return new Date(timestamp).toLocaleString(uiLocale(),
                {
                    weekday: 'short',
                    day: '2-digit',
                    month: '2-digit',
                    hour: '2-digit',
                    minute: '2-digit'
                }
            );
        } catch (e) {
            return '—';
        }
    }

    // "sam. 19/09" — la date SANS l'heure. formatSessionDate, qui
    // colle les deux, faisait passer la colonne sur deux lignes dans
    // le tableau des sessions ; ici l'heure est affichée à part,
    // sous forme de plage début → fin, ce qui dit bien plus que la
    // seule heure de démarrage.
    function formatSessionDay(timestamp) {
        try {
            return new Date(timestamp).toLocaleDateString(uiLocale(),
                { weekday: 'short', day: '2-digit', month: '2-digit' }
            );
        } catch (e) {
            return '—';
        }
    }

    function formatClock(timestamp) {
        var date = new Date(timestamp);

        return pad2(date.getHours()) + ':' + pad2(date.getMinutes());
    }

    function renderStatsHabitudes(content) {
        var sessionStats = getSessionStats();

        var streak = getCurrentWatchStreak();

        var heatmap = pageStats.watchHeatmap || {};

        var max = 0;
        var total = 0;

        var byDay = [0, 0, 0, 0, 0, 0, 0];
        var byHour = [];

        for (var h = 0; h < 24; h++) {
            byHour.push(0);
        }

        Object.keys(heatmap).forEach(function (key) {
            var ms = heatmap[key] || 0;

            var parts = key.split('-');

            var day = parseInt(parts[0], 10);
            var hour = parseInt(parts[1], 10);

            if (isNaN(day) || isNaN(hour)) {
                return;
            }

            total += ms;

            byDay[day] += ms;
            byHour[hour] += ms;

            if (ms > max) {
                max = ms;
            }
        });

        var bestDay = null;
        var bestHour = null;

        byDay.forEach(function (ms, day) {
            if (ms > 0 && (bestDay === null || ms > byDay[bestDay])) {
                bestDay = day;
            }
        });

        byHour.forEach(function (ms, hour) {
            if (ms > 0 && (bestHour === null || ms > byHour[bestHour])) {
                bestHour = hour;
            }
        });

        var cards = [
            statCard(
                '📅',
                'JOUR LE PLUS ACTIF',
                bestDay !== null ? dayLabelsFull()[bestDay] : '—',
                bestDay !== null ? formatDuration(byDay[bestDay]) + tt(' cumulées', ' total') : 'aucune donnée',
                '#bf94ff'
            ),

            statCard(
                '⏰',
                'HEURE DE POINTE',
                bestHour !== null ? pad2(bestHour) + 'h — ' + pad2((bestHour + 1) % 24) + 'h' : '—',
                bestHour !== null ? formatDuration(byHour[bestHour]) + tt(' cumulées', ' total') : 'aucune donnée',
                '#ff9d4d'
            ),

            statCard(
                '📆',
                'TOTAL CARTOGRAPHIÉ',
                formatDuration(total),
                'depuis la mise en place du suivi horaire',
                '#00d084'
            ),

            statCard(
                '🕒',
                'SESSION MOYENNE',
                sessionStats.count ? formatDuration(sessionStats.averageMs) : '—',
                sessionStats.count
                    ? sessionStats.count + tt(' session(s) enregistrée(s)', ' session(s) recorded')
                    : 'aucune session enregistrée',
                '#4fc3f7'
            ),

            statCard(
                '🏆',
                'PLUS LONGUE SESSION',
                sessionStats.longest
                    ? formatDuration(sessionStats.longest.ms)
                    : '—',
                sessionStats.longest
                    ? tt('le ', 'on ') + formatSessionDate(sessionStats.longest.start)
                    : 'aucune donnée',
                '#ff8fd6'
            ),

            statCard(
                '🔥',
                'SÉRIE EN COURS',
                streak ? streak + tt(' jour(s)', ' day(s)') : '—',
                streak
                    ? 'jours consécutifs avec du visionnage'
                    : 'aucune série en cours',
                '#ffcf7a'
            )
        ].join('');

        // ---- grille heatmap ----

        var headerCells = '<div></div>';

        for (var hour = 0; hour < 24; hour++) {
            headerCells +=
                '<div class="tp9s-heat-hour">' +
                    (hour % 3 === 0 ? pad2(hour) + 'h' : '') +
                '</div>';
        }

        headerCells += '<div></div>';

        var safeMax = max || 1;

        var rows = HEATMAP_DAY_ORDER.map(function (day) {
            var cells =
                '<div class="tp9s-heat-day">' +
                    escapeHTML(dayLabelsFull()[day]) +
                '</div>';

            for (var hour = 0; hour < 24; hour++) {
                var ms = heatmap[day + '-' + hour] || 0;

                // Deux lignes plutôt qu'un tiret cadratin : on
                // maîtrise le rendu de la bulle, autant s'en servir.
                var tipTitle =
                    dayLabelsFull()[day] + ' · ' + pad2(hour) + 'h — ' +
                    pad2((hour + 1) % 24) + 'h';

                var tipSub = ms
                    ? formatDuration(ms) + tt(' de visionnage', ' watched')
                    : 'aucun visionnage';

                cells +=
                    '<div class="tp9s-heat-cell' + heatmapLevelClass(ms, safeMax) +
                        '" data-tp9-tip-info data-tp9-tip="' + escapeHTML(tipTitle) + '"' +
                        ' data-tp9-tip-sub="' + escapeHTML(tipSub) + '"></div>';
            }

            cells +=
                '<div class="tp9s-heat-total">' +
                    (byDay[day] ? escapeHTML(formatDuration(byDay[day])) : '—') +
                '</div>';

            return cells;
        }).join('');

        var legend =
            '<div class="tp9s-heat-legend">' +
                '<span>Moins</span>' +
                '<span class="tp9s-heat-cell"></span>' +
                '<span class="tp9s-heat-cell tp9s-heat-l1"></span>' +
                '<span class="tp9s-heat-cell tp9s-heat-l2"></span>' +
                '<span class="tp9s-heat-cell tp9s-heat-l3"></span>' +
                '<span class="tp9s-heat-cell tp9s-heat-l4"></span>' +
                '<span>Plus</span>' +
            '</div>';

        // ---- répartition par jour de semaine (historique complet) ----

        // La barre ne compare plus chaque session à la plus longue :
        // cette référence était inutilisable (la première ligne ÉTAIT
        // la plus longue, donc toujours pleine), et des barres de
        // longueurs décroissantes sur des lignes chronologiques se
        // lisaient comme un classement qui n'en était pas un.
        //
        // Elle est devenue une frise : la POSITION donne l'heure de
        // début sur la journée, la LONGUEUR la durée. On lit donc
        // d'un coup d'œil « je regarde le soir » — ce qui est très
        // exactement le sujet de cet onglet.
        var sessionRows = (sessionStats.recent || []).map(function (s) {
            var startDate = new Date(s.start);

            var startMin = startDate.getHours() * 60 + startDate.getMinutes();

            // L'étendue réelle (début → fin), et non s.ms : c'est
            // elle que la plage horaire affichée à côté annonce. Les
            // deux diffèrent quand la lecture a été mise en pause au
            // milieu du bloc.
            var spanMin = Math.max(1, Math.round((s.end - s.start) / 60000));

            // Une session qui passe minuit donnerait une largeur
            // négative : on la coupe à la fin de la journée.
            var visibleMin = Math.min(spanMin, MINUTES_PER_DAY - startMin);

            var leftPct = (startMin / MINUTES_PER_DAY) * 100;

            // Plancher de largeur : sans lui, une session d'une
            // minute ne dessinerait rien du tout.
            var widthPct = Math.max(
                0.7,
                (visibleMin / MINUTES_PER_DAY) * 100
            );

            // Même code couleur que la répartition par jour de la
            // semaine juste en dessous : d'un panneau à l'autre, un
            // mardi reste bleu. La pastille, elle, a disparu — la
            // date était écrite juste à côté, la couleur travaille
            // mieux dans le segment lui-même.
            var color = WEEKDAY_COLORS[startDate.getDay()];

            return (
                '<div class="tp9s-bar-row tp9s-session-row">' +
                    '<div class="tp9s-bar-label">' +
                        escapeHTML(formatSessionDay(s.start)) +
                    '</div>' +
                    '<div class="tp9s-bar-range">' +
                        escapeHTML(formatClock(s.start)) + ' → ' +
                        escapeHTML(formatClock(s.end)) +
                    '</div>' +
                    '<div class="tp9s-time-track">' +
                        '<div class="tp9s-time-seg"' +
                            ' style="left:' + leftPct +
                            '%;width:' + widthPct +
                            '%;--bar:' + color + '"' +
                            ' data-tp9-tip-info data-tp9-tip="' +
                            escapeHTML(
                                formatSessionDay(s.start) + ' · ' +
                                formatClock(s.start) + ' → ' +
                                formatClock(s.end)
                            ) + '"' +
                            ' data-tp9-tip-sub="' +
                            escapeHTML(
                                formatDuration(s.ms) + tt(' de visionnage', ' watched')
                            ) + '"></div>' +
                    '</div>' +
                    '<div class="tp9s-bar-value" style="color:' + color + '">' +
                        escapeHTML(formatDuration(s.ms)) +
                    '</div>' +
                '</div>'
            );
        }).join('');

        var weekdayTotals = getWatchTimeByWeekday();

        var weekdayMax = weekdayTotals.reduce(function (acc, ms) {
            return Math.max(acc, ms);
        }, 0);

        var weekdayTotal = weekdayTotals.reduce(function (acc, ms) {
            return acc + ms;
        }, 0);

        // Sept jours dans un ordre naturel : c'est le cas d'école de
        // l'histogramme en colonnes, qui se lit comme UNE SEMAINE
        // d'un seul regard. En lignes, chaque jour occupait une
        // bande de quatre colonnes qu'il fallait parcourir une par
        // une — et l'empilement mangeait toute la hauteur du
        // panneau.
        //
        // Le pourcentage part dans l'infobulle : en vertical, la
        // comparaison des hauteurs le donne déjà à l'œil, l'afficher
        // en plus ne ferait que charger.
        var weekdayRows = HEATMAP_DAY_ORDER.map(function (day) {
            var ms = weekdayTotals[day];

            var percent = weekdayMax ? (ms / weekdayMax) * 100 : 0;

            var share = weekdayTotal
                ? Math.round((ms / weekdayTotal) * 100)
                : 0;

            var color = WEEKDAY_COLORS[day];

            return (
                '<div class="tp9s-week-col' +
                        (ms ? '' : ' tp9s-week-empty') +
                        (ms && ms === weekdayMax ? ' tp9s-week-top' : '') +
                        '"' +
                    ' data-tp9-tip-info data-tp9-tip="' + escapeHTML(dayLabelsFull()[day]) + '"' +
                    ' data-tp9-tip-sub="' +
                    escapeHTML(
                        ms
                            ? formatDuration(ms) + tt(' cumulées · ' + share + ' % de ton temps de visionnage', ' total · ' + share + '% of your watch time')
                            : 'aucun visionnage enregistré ce jour-là'
                    ) + '">' +
                    '<div class="tp9s-week-value" style="color:' + color + '">' +
                        escapeHTML(formatDuration(ms)) +
                    '</div>' +
                    '<div class="tp9s-week-bar-wrap">' +
                        '<div class="tp9s-week-bar" style="height:' + percent +
                            '%;--bar:' + color + '"></div>' +
                    '</div>' +
                    '<div class="tp9s-week-day">' +
                        escapeHTML(dayLabelsShort()[day]) +
                    '</div>' +
                '</div>'
            );
        }).join('');

        content.innerHTML = `

            <div class="tp9s-cards">${cards}</div>

            <div class="tp9s-panel">
                <div class="tp9s-panel-title">🔥 Carte de tes sessions</div>
                <div class="tp9s-panel-sub">
                    Chaque case = une heure de la semaine, plus elle est violette plus tu
                    regardes à ce moment-là · survole une case pour le détail
                </div>

                ${
                    total
                        ? '<div class="tp9s-heat-grid">' + headerCells + rows + '</div>' + legend
                        : '<div class="tp9s-empty">' +
                              'Cette carte se construit au fil de tes sessions : reviens dans quelques jours.' +
                          '</div>'
                }
            </div>

            <div class="tp9s-panel">
                <div class="tp9s-panel-title">🕒 Dernières sessions</div>
                <div class="tp9s-panel-sub">
                    Tes 10 derniers blocs de visionnage continu, placés sur la journée :
                    la position de la barre donne l'heure, sa longueur la durée
                </div>

                ${
                    sessionRows
                        ? '<div class="tp9s-bar-row tp9s-session-row tp9s-time-head">' +
                              '<div></div><div></div>' +
                              '<div class="tp9s-time-axis">' +
                                  '<span>0h</span><span>6h</span><span>12h</span>' +
                                  '<span>18h</span><span>24h</span>' +
                              '</div>' +
                              '<div></div>' +
                          '</div>' + sessionRows
                        : '<div class="tp9s-empty">Aucune session enregistrée pour le moment.</div>'
                }
            </div>

            <div class="tp9s-panel">
                <div class="tp9s-panel-title">📅 Répartition par jour de la semaine</div>
                <div class="tp9s-panel-sub">
                    ${escapeHTML(tt(formatDuration(weekdayTotal) + " au total sur tout l'historique conservé (jusqu'à un an) · survole une colonne pour le détail et sa part du total", formatDuration(weekdayTotal) + " in total over the whole kept history (up to a year) · hover a column for details and its share of the total"))}
                </div>

                ${
                    weekdayMax
                        ? '<div class="tp9s-week-chart">' + weekdayRows + '</div>'
                        : '<div class="tp9s-empty">Aucun historique de visionnage pour le moment.</div>'
                }
            </div>

        `;
    }

    // ------------------------------------------------------------
    // HISTORIQUE DES MESSAGES ENVOYÉS (modale, par streamer)
    // ------------------------------------------------------------

    var chatHistoryModal = null;

    function ensureChatHistoryModal() {
        if (chatHistoryModal) {
            return chatHistoryModal;
        }

        chatHistoryModal = document.createElement('div');
        chatHistoryModal.id = 'tp9-chat-modal';

        chatHistoryModal.innerHTML = `

            <div class="tp9-chat-modal-backdrop"></div>

            <div class="tp9-chat-modal-box">

                <div class="tp9-chat-modal-header">

                    <div class="tp9-chat-modal-who">
                        <div class="tp9-chat-modal-avatar"></div>
                        <div class="tp9-chat-modal-ident">
                            <div class="tp9-chat-modal-title"></div>
                            <div class="tp9-chat-modal-sub"></div>
                        </div>
                    </div>

                    <button type="button" class="tp9-chat-modal-close">×</button>

                </div>

                <div class="tp9-chat-modal-list"></div>

            </div>

        `;

        document.body.appendChild(chatHistoryModal);

        attachSpotlight(chatHistoryModal);

        chatHistoryModal
            .querySelector('.tp9-chat-modal-backdrop')
            .addEventListener('click', hideChatHistoryModal);

        chatHistoryModal
            .querySelector('.tp9-chat-modal-close')
            .addEventListener('click', hideChatHistoryModal);

        document.addEventListener('keydown', function (event) {
            if (
                event.key === 'Escape' &&
                chatHistoryModal &&
                chatHistoryModal.style.display === 'flex'
            ) {
                hideChatHistoryModal();
            }
        });

        return chatHistoryModal;
    }

    function hideChatHistoryModal() {
        if (chatHistoryModal) {
            chatHistoryModal.style.display = 'none';
        }
    }

    // Libellé de séparation entre deux journées de messages.
    function formatChatDay(date) {
        var key = dateKeyFor(date);

        var today = new Date();

        if (key === dateKeyFor(today)) {
            return tt("Aujourd'hui", 'Today');
        }

        today.setDate(today.getDate() - 1);

        if (key === dateKeyFor(today)) {
            return tt('Hier', 'Yesterday');
        }

        try {
            return date.toLocaleDateString(uiLocale(),
                { weekday: 'long', day: 'numeric', month: 'long' }
            );
        } catch (e) {
            return key;
        }
    }

    function showChatHistoryModal(channel) {
        var modal = ensureChatHistoryModal();

        var streamer = pageStats.streamers[channel];

        var messages = (streamer && streamer.messages) || [];

        var displayName = getStreamerDisplayName(channel);

        var avatarUrl = getStreamerAvatarUrl(channel);

        modal.querySelector('.tp9-chat-modal-avatar').innerHTML =
            avatarUrl
                ? '<img src="' + escapeHTML(avatarUrl) + '" alt="">'
                : initialLetter(displayName);

        modal.querySelector('.tp9-chat-modal-title').textContent = displayName;

        modal.querySelector('.tp9-chat-modal-sub').textContent =
            messages.length + ' message' + (messages.length > 1 ? 's' : '') +
            tt(' envoyé' + (messages.length > 1 ? 's' : ''), ' sent');

        // Les messages sont regroupés par journée : sans ça, la date
        // était répétée sur chaque ligne alors qu'une conversation
        // tient souvent sur quelques minutes.
        var lastDayKey = null;

        var rows = messages
            .map(function (entry) {
                var date = new Date(entry.t);

                var dayKey = dateKeyFor(date);

                var separator = '';

                if (dayKey !== lastDayKey) {
                    lastDayKey = dayKey;

                    separator =
                        '<div class="tp9-chat-day">' +
                            '<span>' + escapeHTML(formatChatDay(date)) + '</span>' +
                        '</div>';
                }

                return (
                    separator +
                    '<div class="tp9-chat-row">' +
                        '<span class="tp9-chat-time">' +
                            pad2(date.getHours()) + ':' + pad2(date.getMinutes()) +
                        '</span>' +
                        '<span class="tp9-chat-bubble">' +
                            escapeHTML(entry.text) +
                        '</span>' +
                    '</div>'
                );
            })
            .join('');

        var listEl = modal.querySelector('.tp9-chat-modal-list');

        listEl.innerHTML =
            rows ||
            '<div class="tp9s-empty">' + tt('Aucun message capturé pour ce streamer.', 'No message captured for this streamer.') + '</div>';

        // Le plus récent est en bas (ordre chronologique croissant) :
        // on scroll direct dessus à l'ouverture.
        listEl.scrollTop = listEl.scrollHeight;

        modal.style.display = 'flex';
    }

    // ------------------------------------------------------------
    // ONGLET SAUVEGARDE
    // ------------------------------------------------------------

    function renderStatsBackup(content) {
        var supported = supportsFileBackup();

        // backupHandleCached fait foi dès qu'il est chargé ; l'état
        // persistant sert de repli le temps que IndexedDB réponde.
        var configured =
            !!backupHandleCached ||
            (!!backupState.fileName && backupState.lastBackupMode === 'file');

        var statusIcon;
        var statusTitle;
        var statusText;
        var statusHint = '';
        var accent;

        // Une phrase pour l'état, une ligne d'astuce pour la marche
        // à suivre : un pavé de texte dans une interface, personne
        // ne le lit.
        if (!supported) {
            statusIcon = '📥';
            statusTitle = tt('Sauvegarde manuelle', 'Manual backup');
            accent = '#ffcf7a';
            statusText =
                tt('Ton navigateur ne laisse pas un script écrire dans un fichier : ' +
                'chaque sauvegarde part dans ton dossier Téléchargements.',
                'Your browser does not let a script write to a file: ' +
                'each backup goes to your Downloads folder.');
            statusHint =
                tt('Pour choisir où l\'enregistrer et remplacer l\'ancienne, active ' +
                '« Toujours demander où enregistrer les fichiers » dans ton navigateur.',
                'To choose where to save it and replace the old one, turn on ' +
                '"Always ask where to save files" in your browser.');
        } else if (backupNeedsPermission) {
            statusIcon = '🔐';
            statusTitle = tt('Autorisation à renouveler', 'Permission to renew');
            accent = '#ff6b6b';
            statusText =
                tt('Le navigateur a oublié l\'autorisation d\'écrire dans ton fichier.', 'The browser forgot the permission to write to your file.');
            statusHint =
                tt('Un clic sur « Sauvegarder maintenant » suffit à la redonner.', 'One click on "Back up now" gives it back.');
        } else if (configured) {
            statusIcon = '✅';
            statusTitle = tt('Sauvegarde automatique active', 'Automatic backup on');
            accent = '#00d084';
            statusText =
                tt('Réécrite dans ' + backupState.fileName + ' toutes les 15 minutes, ' +
                'tant qu\'un onglet Twitch est ouvert.',
                'Rewritten to ' + backupState.fileName + ' every 15 minutes, ' +
                'as long as a Twitch tab is open.');
        } else {
            statusIcon = '⚠️';
            statusTitle = tt('Aucune sauvegarde configurée', 'No backup set up');
            accent = '#ffcf7a';
            statusText =
                tt('Tes statistiques n\'existent que dans le stockage local de twitch.tv.', 'Your stats only exist in the local storage of twitch.tv.');
            statusHint =
                tt('Choisis un fichier une fois : le script y réécrira tout seul ensuite.', 'Pick a file once: the script will then rewrite it on its own.');
        }

        content.innerHTML = `

            <div class="tp9s-panel">

                <div class="tp9s-backup-status" style="--accent:${accent}">
                    <div class="tp9s-backup-icon">${statusIcon}</div>
                    <div>
                        <div class="tp9s-panel-title">${escapeHTML(statusTitle)}</div>
                        <div class="tp9s-backup-desc">${escapeHTML(statusText)}</div>
                        ${
                            statusHint
                                ? '<div class="tp9s-backup-hint">💡 ' +
                                    escapeHTML(statusHint) + '</div>'
                                : ''
                        }
                    </div>
                </div>

                <div class="tp9s-backup-meta">
                    <div>
                        <span class="tp9s-backup-meta-label">Dernière sauvegarde</span>
                        <span class="tp9s-backup-meta-value">
                            ${escapeHTML(formatBackupDate(backupState.lastBackupAt))}
                        </span>
                    </div>
                    <div>
                        <span class="tp9s-backup-meta-label">Fichier</span>
                        <span class="tp9s-backup-meta-value">
                            ${escapeHTML(backupState.fileName || '—')}
                        </span>
                    </div>
                </div>

                <div class="tp9s-backup-actions">

                    ${
                        supported
                            ? '<button type="button" class="tp9s-backup-btn tp9s-backup-primary" data-backup="choose">' +
                                (configured ? '💾 Sauvegarder maintenant' : '💾 Choisir le fichier de sauvegarde') +
                              '</button>'
                            : ''
                    }

                    <button type="button" class="tp9s-backup-btn" data-backup="download">
                        📤 Exporter un fichier
                    </button>

                    <button type="button" class="tp9s-backup-btn" data-backup="restore">
                        📥 Restaurer une sauvegarde
                    </button>

                    ${
                        configured
                            ? '<button type="button" class="tp9s-backup-btn" data-backup="forget">' +
                                '🔄 Changer de fichier' +
                              '</button>'
                            : ''
                    }

                </div>

                <input type="file" class="tp9s-backup-file" accept="application/json" style="display:none;">

            </div>

            <div class="tp9s-note">
                ℹ️ La restauration <strong>fusionne</strong> avec tes stats actuelles en
                gardant la valeur la plus complète : rien n'est jamais compté en double.
            </div>

        `;

        var fileInput = content.querySelector('.tp9s-backup-file');

        fileInput.addEventListener('change', function (event) {
            var file = event.target.files && event.target.files[0];

            if (file) {
                importStatsBackupFromFile(file);
            }

            event.target.value = '';
        });

        content.querySelectorAll('[data-backup]').forEach(function (button) {
            button.addEventListener('click', function () {
                var action = button.getAttribute('data-backup');

                if (action === 'choose') {
                    if (configured) {
                        writeStatsBackup(false);
                    } else {
                        chooseStatsBackupFile();
                    }
                } else if (action === 'download') {
                    downloadStatsBackup();
                } else if (action === 'restore') {
                    fileInput.click();
                } else if (action === 'forget') {
                    chooseStatsBackupFile();
                }
            });
        });
    }

    var LOG_LEVEL_META = {
        info: { icon: 'ℹ️', cls: 'tp9s-log-info' },
        success: { icon: '✅', cls: 'tp9s-log-success' },
        warn: { icon: '⚠️', cls: 'tp9s-log-warn' },
        error: { icon: '⛔', cls: 'tp9s-log-error' }
    };

    // 300 entrées sans filtre, c'est un mur : on trie par niveau et
    // par texte. Les deux filtres se combinent, et les compteurs des
    // boutons de niveau tiennent compte de la recherche en cours —
    // sinon ils annonceraient des résultats que le filtre texte
    // écarte.

    var LOG_FILTER_LEVELS = [
        { id: 'all', label: 'Tous' },
        { id: 'info', label: 'ℹ️' },
        { id: 'success', label: '✅' },
        { id: 'warn', label: '⚠️' },
        { id: 'error', label: '⛔' }
    ];

    var statsLogLevel = 'all';
    var statsLogQuery = '';

    function getQueryFilteredLogs() {
        var query = statsLogQuery.trim().toLowerCase();

        if (!query) {
            return pageStats.logs;
        }

        return pageStats.logs.filter(function (entry) {
            return String(entry.msg).toLowerCase().indexOf(query) !== -1;
        });
    }

    function getFilteredLogs() {
        if (statsLogLevel === 'all') {
            return getQueryFilteredLogs();
        }

        return getQueryFilteredLogs().filter(function (entry) {
            return (entry.level || 'info') === statsLogLevel;
        });
    }

    function countLogsForLevel(levelId) {
        var entries = getQueryFilteredLogs();

        if (levelId === 'all') {
            return entries.length;
        }

        return entries.filter(function (entry) {
            return (entry.level || 'info') === levelId;
        }).length;
    }

    function logCountLabel(shown) {
        if (shown === pageStats.logs.length) {
            return pageStats.logs.length + tt(' événement(s) enregistré(s)', ' event(s) recorded');
        }

        return (
            shown + tt(' événement(s) affiché(s) sur ', ' event(s) shown out of ') +
            pageStats.logs.length
        );
    }

    function buildLogRowsHTML(entries) {
        return entries.map(function (entry) {
            var meta = LOG_LEVEL_META[entry.level] || LOG_LEVEL_META.info;

            var time = new Date(entry.t).toLocaleTimeString(uiLocale(),
                { hour: '2-digit', minute: '2-digit', second: '2-digit' }
            );

            return (
                '<div class="tp9s-log-row ' + meta.cls + '">' +
                    '<span class="tp9s-log-icon">' + meta.icon + '</span>' +
                    '<span class="tp9s-log-time">' + time + '</span>' +
                    '<span class="tp9s-log-msg" data-tp9-raw>' + escapeHTML(entry.msg) + '</span>' +
                '</div>'
            );
        }).join('');
    }

    // Change juste la liste et les compteurs, sans toucher au champ
    // de recherche : le reconstruire en pleine frappe ferait perdre
    // le curseur à chaque lettre.
    function refreshLogList() {
        if (!statsDashboard) {
            return;
        }

        var content = statsDashboard.querySelector('.tp9s-content');

        var list = content.querySelector('.tp9s-logs');

        if (!list) {
            return;
        }

        var entries = getFilteredLogs();

                list.innerHTML =
            buildLogRowsHTML(entries) ||
            '<div class="tp9s-empty">Aucun événement ne correspond.</div>';

        translateStatic(list);

        var countEl = content.querySelector('.tp9s-log-count');

        if (countEl) {
            countEl.textContent = logCountLabel(entries.length);
        }

        content.querySelectorAll('.tp9s-log-level-btn').forEach(
            function (button) {
                var id = button.getAttribute('data-log-level');

                button.classList.toggle('tp9s-chart-range-active', id === statsLogLevel);

                var badge = button.querySelector('.tp9s-log-level-count');

                if (badge) {
                    badge.textContent = countLogsForLevel(id);
                }
            }
        );

        // L'affichage ne correspond plus au dernier rendu comparé :
        // sans ça, la prochaine resynchro le croirait déjà à jour et
        // ne rattraperait rien.
        lastRenderedHTML = null;
    }

    // Cet onglet ne lit aucun stream : sa copie des réglages peut
    // dater de son ouverture. On relit le stockage avant d'écrire,
    // pour ne pas écraser ce que l'onglet Twitch a changé entre-temps.
    function setDetailedLogs(on) {
        if (isDashboardOnlyTab) {
            pageConfig = loadConfig();
        }

        pageConfig.detailedLogs = !!on;

        saveConfig(pageConfig);

        logEvent('info', on ? 'Logs détaillés activés' : 'Logs détaillés désactivés');
    }

    function renderStatsLogs(content) {
        var entries = getFilteredLogs();

        var levelButtons = LOG_FILTER_LEVELS.map(function (level) {
            return (
                '<button type="button"' +
                    ' class="tp9s-chart-range-btn tp9s-log-level-btn' +
                    (level.id === statsLogLevel ? ' tp9s-chart-range-active' : '') +
                    '" data-log-level="' + level.id + '">' +
                    level.label +
                    '<span class="tp9s-log-level-count">' +
                        countLogsForLevel(level.id) +
                    '</span>' +
                '</button>'
            );
        }).join('');

        content.innerHTML = `

            <div class="tp9s-panel">
                <div class="tp9s-panel-title-row">
                    <div>
                        <div class="tp9s-panel-title">📄 Journal des événements</div>
                        <div class="tp9s-panel-sub tp9s-log-count">${escapeHTML(logCountLabel(entries.length))}</div>
                    </div>
                    <div class="tp9s-log-actions">
                        <label class="tp9s-log-detailed"
                            data-tp9-tip="Logs détaillés"
                            data-tp9-tip-sub="Lignes de diagnostic, pour chercher un bug.">
                            <input type="checkbox" class="tp9s-log-detailed-box"${pageConfig.detailedLogs ? ' checked' : ''}>
                            <span class="tp9s-log-detailed-track"></span>
                            📝 Logs détaillés
                        </label>
                        <button type="button" class="tp9s-clear-logs">${trashIconSVG(13)} Vider les logs</button>
                    </div>
                </div>

                <div class="tp9s-log-filters">
                    <div class="tp9s-chart-range">${levelButtons}</div>
                    <input
                        type="text"
                        class="tp9s-log-search"
                        data-tp9-keep-focus="logs"
                        placeholder="Rechercher dans les messages…"
                        value="${escapeHTML(statsLogQuery)}"
                    >
                </div>

                <div class="tp9s-logs">
                    ${
                        buildLogRowsHTML(entries) ||
                        '<div class="tp9s-empty">' +
                            (pageStats.logs.length
                                ? 'Aucun événement ne correspond.'
                                : 'Aucun événement pour le moment.') +
                        '</div>'
                    }
                </div>
            </div>

        `;

        var clearBtn = content.querySelector('.tp9s-clear-logs');

        if (clearBtn) {
            clearBtn.addEventListener('click', function () {
                pageStats.logs = [];
                scheduleStatsSave();
                renderStatsTabInto(content);
            });
        }
    }

    // Appelé par logEvent() pour rafraîchir l'onglet Logs en direct
    // s'il est actuellement affiché.
    function renderDashboardLogs() {
        if (!statsDashboard || !statsDashboardVisible || statsActiveTab !== 'logs') {
            return;
        }

        // Même moteur que la resynchro entre onglets : un nouvel
        // événement ne doit pas reconstruire tout le journal sous le
        // curseur.
        updateStatsContentInPlace(statsDashboard.querySelector('.tp9s-content'));
    }

    // ============================================================
    // TEST DES PROXYS
    // ============================================================

    // Empêche testAllProxies() et autoTestOnLoad() de tourner
    // en même temps et de se marcher dessus sur pageConfig.proxies
    var testInProgress = false;

    var NON_CHANNEL_PATHS = [
        'directory',
        'search',
        'downloads',
        'videos',
        'moderator',
        'subscriptions',
        'settings',
        'wallet',
        'drops',
        'inventory',
        'friends',
        'p',
        'payments',
        'popout',
        'jobs',
        'turbo',
        'prime',
        'store',

        // Ajoutés après coup : toute route absente de cette liste
        // est prise pour un nom de chaîne.
        'team',
        'u',
        'collections',
        'dashboard',
        'following',
        'subs',
        'bits',
        'broadcast',
        'activate',
        'checkout',
        'redeem',

        // Sans elles, un auto-test partait sur la « chaîne » login.
        'login',
        'signup',

        // URL bidon utilisée par openStatsDashboardInNewTab().
        'tp9proxydashboard'
    ];

    function getTestChannel() {
        try {
            var path =
                location.pathname
                    .split('/')
                    .filter(Boolean);

            if (path.length && path[0] && NON_CHANNEL_PATHS.indexOf(path[0].toLowerCase()) === -1) {
                return path[0].toLowerCase();
            }
        } catch (e) {}

        return null;
    }

    async function testProxy(
        proxy,
        channel
    ) {
        var url =
            proxy.url.replace(
                '{channel}',
                encodeURIComponent(channel)
            );

        var start = performance.now();

        try {
            var controller = new AbortController();

            var timer =
                setTimeout(
                    function () {
                        controller.abort();
                    },
                    pageConfig.timeout
                );

            var response =
                await fetch(
                    url,
                    {
                        method: 'GET',
                        signal:
                            controller.signal,
                        cache: 'no-store'
                    }
                );

            clearTimeout(timer);

            var elapsed =
                Math.round(performance.now() - start);

            if (!response.ok) {
                return {
                    ok: false,

                    status:
                        response.status,

                    latency:
                        elapsed
                };
            }

            var text = await response.text();

            var looksLikeHLS =
                text.indexOf(
                    '#EXTM3U'
                ) >= 0
                ||
                text.indexOf(
                    '#EXT-X-'
                ) >= 0;

            return {
                ok:
                    looksLikeHLS,

                status:
                    response.status,

                latency:
                    elapsed
            };
        } catch (error) {
            return {
                ok: false,

                status:
                    error &&
                    error.name ===
                    'AbortError'
                        ? 'TIMEOUT'
                        : 'ERR',

                latency:
                    Math.round(performance.now() - start)
            };
        }
    }

    // ------------------------------------------------------------
    // BOUTONS "OCCUPÉS" (Tester / Reset) — retour visuel + anti
    // double-clic pendant qu'un test tourne en arrière-plan.
    // ------------------------------------------------------------

    function setButtonBusy(button, busyLabel) {
        if (button.dataset.tp9Busy === '1') {
            return;
        }

        button.dataset.tp9Busy = '1';
        button.dataset.tp9OriginalHtml = button.innerHTML;

        button.disabled = true;

        button.innerHTML =
            '<span class="tp9-btn-icon tp9-spin"></span> ' +
            escapeHTML(busyLabel);
    }

    function clearButtonBusy(button) {
        if (button.dataset.tp9Busy !== '1') {
            return;
        }

        delete button.dataset.tp9Busy;

        button.disabled = false;

        button.innerHTML = button.dataset.tp9OriginalHtml;

        delete button.dataset.tp9OriginalHtml;
    }

    // Teste une liste de relais l'un après l'autre, puis passe la
    // salve complète à la logique de quarantaine (qui a besoin de
    // voir TOUS les résultats d'un coup pour savoir si la salve
    // était concluante).
    // ------------------------------------------------------------
    // AVANCEMENT DE LA SALVE DE TESTS
    // ------------------------------------------------------------
    //
    // Jusqu'ici, le seul retour pendant un test était le « 🟡
    // test... » qui traversait les lignes une à une : impossible de
    // savoir où on en était dans la salve, ni combien il restait.
    // Une barre de 2 px sous l'en-tête le dit sans rien ajouter à
    // l'écran.

    var testProgressTimer = null;

    function getTestProgressBar() {
        return dashboard
            ? dashboard.querySelector('.tp9-test-progress')
            : null;
    }

    function setTestProgress(done, total) {
        var bar = getTestProgressBar();

        if (!bar) {
            return;
        }

        if (testProgressTimer) {
            clearTimeout(testProgressTimer);

            testProgressTimer = null;
        }

        bar.classList.add('tp9-test-progress-on');

        bar.querySelector('.tp9-test-progress-fill').style.width =
            (total ? Math.round((done / total) * 100) : 0) + '%';
    }

    function endTestProgress() {
        var bar = getTestProgressBar();

        if (!bar) {
            return;
        }

        // La barre reste pleine un court instant : disparaître pile
        // au moment où elle atteint 100 % donnerait l'impression
        // qu'elle a été coupée avant la fin.
        testProgressTimer = setTimeout(
            function () {
                testProgressTimer = null;

                bar.classList.remove('tp9-test-progress-on');

                bar.querySelector('.tp9-test-progress-fill').style.width =
                    '0%';
            },
            500
        );
    }

    // Cherche une autre chaîne en direct dans la barre latérale lorsque
    // la chaîne actuelle refuse les proxys externes en HTTP 403 (flux protégé),
    // afin de tester la vraie santé des proxys sans les pénaliser.
    function findAlternativeLiveTestChannel(excludeChannel) {
        try {
            var excl = String(excludeChannel || '').toLowerCase();
            var links = document.querySelectorAll(
                '.side-nav-card__link, .side-nav-card a[href^="/"], [data-test-selector="followed-channel"], [data-a-target="side-nav-card"], #side-nav a[href^="/"], .side-nav a[href^="/"], [data-a-target*="side-nav"] a[href^="/"], nav a[href^="/"]'
            );
            for (var i = 0; i < links.length; i++) {
                var el = links[i];
                var link = (el.matches && el.matches('a[href^="/"]'))
                    ? el
                    : (el.querySelector && el.querySelector('a[href^="/"]'));
                if (!link) continue;
                var card = link.closest('.side-nav-card, [data-test-selector="followed-channel"], [data-a-target="side-nav-card"]') || link.parentElement || link;
                if (card.querySelector && card.querySelector('.side-nav-card__avatar--offline')) {
                    continue;
                }
                var text = ((card.textContent || '') + ' ' + (link.textContent || '')).toLowerCase();
                if (
                    text.indexOf('déconnecté') !== -1 ||
                    text.indexOf('hors ligne') !== -1 ||
                    text.indexOf('offline') !== -1
                ) {
                    continue;
                }
                var href = (link.getAttribute('href') || '').split('?')[0].split('#')[0];
                var m = href.match(/^\/([a-zA-Z0-9_]{2,30})$/);
                if (!m) continue;
                var login = m[1].toLowerCase();
                if (
                    login &&
                    login !== excl &&
                    NON_CHANNEL_PATHS.indexOf(login) === -1 &&
                    !spChannelProxy403[login]
                ) {
                    return login;
                }
            }
        } catch (e) {}
        return null;
    }

    async function runProxyTestRound(list, channel, updateUI, isRetry403) {
        var roundResults = new Array(list.length);
        var rawOutcomes = new Array(list.length);
        var doneCount = 0;
        var nextIndex = 0;
        var concurrency = Math.min(4, list.length || 1);

        if (updateUI) {
            setTestProgress(0, list.length);
        }

        async function worker(workerIdx) {
            // Léger décalage initial pour éviter de saturer le réseau d'un coup
            // et fausser la mesure de latence entre les 4 requêtes parallèles.
            if (workerIdx > 0) {
                await new Promise(function (r) { setTimeout(r, workerIdx * 40); });
            }
            while (nextIndex < list.length) {
                var i = nextIndex++;
                var proxy = list[i];

                if (updateUI) {
                    updateProxyStatus(proxy.id, tt('Test…', 'Testing…'));
                }

                var result = await testProxy(proxy, channel);
                rawOutcomes[i] = { proxy: proxy, result: result };

                doneCount++;

                if (updateUI) {
                    if (result.ok) {
                        updateProxyStatus(proxy.id, result.latency + ' ms');
                    } else if (result.status !== 403 || isRetry403) {
                        updateProxyStatus(proxy.id, result.status);
                    }
                    setTestProgress(doneCount, list.length);
                }
            }
        }

        var workers = [];
        for (var w = 0; w < concurrency; w++) {
            workers.push(worker(w));
        }
        await Promise.all(workers);

        // Si aucun proxy n'a réussi sur cette chaîne et qu'ils ont reçu HTTP 403
        // (flux protégé refusant les proxys externes sur cette chaîne),
        // ce ne sont pas les proxys qui sont en panne.
        var anyOk = rawOutcomes.some(function (o) { return o && o.result && o.result.ok; });
        var count403 = rawOutcomes.filter(function (o) { return o && o.result && o.result.status === 403; }).length;
        if (!anyOk && count403 > 0) {
            if (channel) {
                spChannelProxy403[String(channel).toLowerCase()] = Date.now();
            }
            if (updateUI) {
                updateActiveProxyDisplay();
            }
            var altChannel = !isRetry403 ? findAlternativeLiveTestChannel(channel) : null;
            if (altChannel) {
                logEvent(
                    'info',
                    '🛡️ La chaîne ' + channel + ' refuse les proxys externes (HTTP 403 · flux protégé) : ' +
                    'test des proxys redirigé sur ' + altChannel +
                    ' (le bloqueur interne sans proxy VAFT prend automatiquement le relais sur ' + channel + ')'
                );
                return await runProxyTestRound(list, altChannel, updateUI, true);
            }
            if (updateUI) {
                endTestProgress();
            }
            logEvent(
                'info',
                '🛡️ La chaîne ' + channel + ' refuse les proxys externes (HTTP 403 · flux protégé) : ' +
                'tes proxys ne sont ni pénalisés ni mis en quarantaine, et le bloqueur interne sans proxy (VAFT) prend le relais'
            );
            for (var k = 0; k < rawOutcomes.length; k++) {
                var item = rawOutcomes[k];
                var prevOk = item.proxy.lastTest && item.proxy.lastTest.ok;
                if (updateUI) {
                    if (prevOk && item.proxy.lastTest.latency) {
                        updateProxyStatus(item.proxy.id, item.proxy.lastTest.latency + ' ms');
                    } else {
                        updateProxyStatus(item.proxy.id, tt('Relais VAFT', 'VAFT relay'));
                    }
                }
                roundResults[k] = {
                    proxy: item.proxy,
                    ok: !!prevOk,
                    entry: null
                };
            }
            return roundResults;
        }

        if (anyOk && channel && !isRetry403) {
            delete spChannelProxy403[String(channel).toLowerCase()];
        }

        for (var j = 0; j < rawOutcomes.length; j++) {
            var out = rawOutcomes[j];
            var p = out.proxy;
            var res = out.result;

            p.lastTest = {
                ok: res.ok,
                status: res.ok ? 'OK' : res.status,
                latency: res.latency,
                timestamp: Date.now(),
                channel: channel
            };

            if (p.quarantine) {
                p.quarantine.lastProbe = Date.now();
            }

            var entry = recordProxyTest(
                p.id,
                res.ok,
                res.latency
            );

            roundResults[j] = {
                proxy: p,
                ok: res.ok,
                entry: entry
            };
        }

        if (updateUI) {
            endTestProgress();
        }

        applyQuarantineRules(roundResults);

        saveConfig(pageConfig);

        broadcastConfig();

        return roundResults;
    }

    async function testAllProxies() {
        if (!proxiesOn() && !proxyAdsOnlyOn()) {
            return;
        }

        if (testInProgress) {
            alert(
                tt('Un test est déjà en cours, merci de patienter.', 'A test is already running, please wait.')
            );

            return;
        }

        var channel = getTestChannel();

        if (!channel) {
            alert(
                tt('Impossible de déterminer la chaîne actuelle.', 'Could not find the current channel.')
            );

            return;
        }

        // Test lancé à la main : on teste TOUT ce qui est coché, y
        // compris les relais en quarantaine (c'est justement
        // l'occasion pour eux de s'en sortir).
        var enabled =
            pageConfig.proxies.filter(
                function (p) {
                    return p.enabled;
                }
            );

        if (!enabled.length) {
            alert(tt('Aucun proxy activé.', 'No proxy enabled.'));

            return;
        }

        testInProgress = true;

        try {
            console.log('[TwitchProxy] ===== TEST PROXYS =====');

            await runProxyTestRound(enabled, channel, true);

            renderDashboard();

            console.log('[TwitchProxy] ===== FIN TEST =====');
        } finally {
            testInProgress = false;
        }
    }

    function updateProxyStatus(
        id,
        text
    ) {
        if (!dashboard) {
            return;
        }

        // Un id importé qui contient un guillemet faisait lever une
        // exception au sélecteur.
        var element =
            dashboard.querySelector(
                '[data-status="' +
                (window.CSS && CSS.escape ? CSS.escape(id) : id) +
                '"]'
            );

        if (element) {
            element.textContent = text;
        }
    }

