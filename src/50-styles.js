    // ============================================================
    // CSS
    // ============================================================

    function injectDashboardCSS() {
        if (document.getElementById('tp9-style')) {
            return;
        }

        var style =
            document.createElement('style');

        style.id = 'tp9-style';

        style.textContent = `

            /* =====================================================
               BOUTON PROXY
            ===================================================== */

            #tp9-player-button {
                z-index: 2147483646;
                width: auto;
                height: 32px;
                min-width: 32px;
                min-height: 32px;
                padding: 0 12px;
                margin: 0;
                display: inline-flex;
                position: fixed;
                align-items: center;
                justify-content: center;
                vertical-align: middle;
                overflow: visible;
                text-decoration: none;
                white-space: nowrap;
                user-select: none;
                font-family:
                    "Inter",
                    "Noto Sans Arabic",
                    "Roobert",
                    "Helvetica Neue",
                    Helvetica,
                    Arial,
                    sans-serif;
                font-weight: 600;
                font-size: 16px;
                line-height: 1;
                border: 0;
                border-radius: 9000px;
                background-color:
                    rgba(83, 83, 95, .48);
                color: #efeff1;
                cursor: pointer;
                box-sizing: border-box;
                appearance: none;
                -webkit-appearance: none;
                outline: none;
                box-shadow: none;
                opacity: 1;
                transition:
                    background-color .12s ease,
                    color .12s ease;
            }

            #tp9-player-button:hover {
                background-color:
                    rgba(83, 83, 95, .7);
                color: #fff;
                transform: none;
                box-shadow: none;
            }

            #tp9-player-button:active {
                background-color:
                    rgba(0, 0, 0, .85);
                transform: none;
            }

            #tp9-player-button:focus-visible {
                outline:
                    2px solid #fff;
                outline-offset: 2px;
                box-shadow: none;
            }

            /* Posé dans la rangée de Twitch : il suit la page et passe
               sous les fenêtres de Twitch, comme le bouton Suivre. */
            #tp9-player-button.tp9-player-docked {
                position: relative;
                z-index: auto;
                flex: none;
                margin-right: 4px;
            }

            /* =====================================================
               DASHBOARD
            ===================================================== */

            #tp9-dashboard {
                display: none;
                z-index: 2147483647;
                width: 340px;
                max-height: 470px;
                overflow: hidden;
                color: #fff;
                background:
                    rgba(15,15,15,.97);
                border:
                    1px solid rgba(255,255,255,.15);
                border-radius: 12px;
                box-shadow:
                    0 10px 40px rgba(0,0,0,.65);
                font-family:
                    Arial,
                    sans-serif;
                font-size: 13px;
                backdrop-filter:
                    blur(12px);
            }

            .tp9-header {
                display: flex;
                align-items: center;
                justify-content: space-between;
                padding: 12px 15px;
                background: linear-gradient(180deg, rgba(145,71,255,.1), transparent);
                border-bottom:
                    1px solid rgba(255,255,255,.1);
            }

            .tp9-brand {
                display: flex;
                align-items: center;
                gap: 10px;
            }

            .tp9-brand-icon {
                flex: 0 0 auto;
                width: 32px;
                height: 32px;
                border-radius: 9px;
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: 15px;
                background: linear-gradient(135deg, #9147ff, #772ce8);
                box-shadow: 0 2px 10px rgba(145,71,255,.4);
            }

            .tp9-brand-text {
                display: flex;
                flex-direction: column;
                line-height: 1.2;
            }

            .tp9-title {
                font-size: 14px;
                font-weight: 800;
            }

            /* La version se lit d'un coup d'œil, sans ouvrir
               Tampermonkey : c'est la première chose qu'on
               demande à quelqu'un qui signale un bug. */
            .tp9-version {
                display: inline-block;
                margin-left: 6px;
                padding: 1px 5px;
                border-radius: 4px;
                background: rgba(145,71,255,.18);
                color: #bf94ff;
                font-size: 9px;
                font-weight: 700;
                letter-spacing: .4px;
                vertical-align: middle;
            }

            .tp9-subtitle {
                font-size: 9px;
                color: #888;
                font-weight: 700;
                letter-spacing: .6px;
            }

            .tp9-close {
                border: 0;
                background: transparent;
                color: #aaa;
                font-size: 22px;
                cursor: pointer;
            }

            .tp9-close:hover {
                color: white;
            }

            .tp9-content {
                padding: 12px;
                max-height: 400px;
                overflow-y: auto;
            }

            /* =====================================================
               MISE À JOUR
            ===================================================== */

            .tp9-update-badge {
                position: absolute;
                top: -2px;
                right: 4px;
                width: 10px;
                height: 10px;
                border-radius: 50%;
                background: #ff4d4f;
                border: 2px solid rgba(15,15,15,.97);
                box-shadow: 0 0 6px rgba(255,77,79,.8);
            }

            .tp9-update-banner {
                display: flex;
                align-items: center;
                gap: 10px;
                padding: 10px 12px;
                margin-bottom: 10px;
                border-radius: 9px;
                background: linear-gradient(135deg, rgba(255,77,79,.18), rgba(255,77,79,.05));
                border: 1px solid rgba(255,77,79,.35);
            }

            .tp9-update-icon {
                flex: 0 0 auto;
                font-size: 18px;
            }

            .tp9-update-text {
                flex: 1 1 auto;
                min-width: 0;
            }

            .tp9-update-title {
                font-size: 12px;
                font-weight: 700;
                color: #fff;
            }

            .tp9-update-version {
                font-size: 11px;
                color: #ff9d9e;
                margin-top: 1px;
            }

            .tp9-update-hint {
                font-size: 10px;
                color: #c98a8b;
                margin-top: 3px;
            }

            .tp9-update-btn {
                flex: 0 0 auto;
                border: 0;
                border-radius: 7px;
                padding: 6px 10px;
                background: #ff4d4f;
                color: #fff;
                font-size: 11px;
                font-weight: 700;
                cursor: pointer;
            }

            .tp9-update-btn:hover {
                background: #ff6b6d;
            }

            .tp9-backup-banner {
                display: flex;
                align-items: center;
                gap: 10px;
                padding: 10px 12px;
                margin-bottom: 10px;
                border-radius: 9px;
                background:
                    linear-gradient(135deg, rgba(145,71,255,.18), rgba(145,71,255,.05));
                border: 1px solid rgba(145,71,255,.35);
            }

            .tp9-backup-banner .tp9-update-version {
                color: #bf94ff;
            }

            .tp9-backup-banner .tp9-update-hint {
                color: #9d8ac2;
            }

            .tp9-backup-banner .tp9-update-btn {
                background: #9147ff;
            }

            .tp9-backup-banner .tp9-update-btn:hover {
                background: #a970ff;
            }

            .tp9-section-title {
                font-size: 10px;
                color: #888;
                letter-spacing: 1px;
                margin-bottom: 8px;
            }

            .tp9-proxy {
                --accent: #9147ff;
                position: relative;
                display: flex;
                align-items: center;
                justify-content: space-between;
                padding: 8px 10px 8px 12px;
                margin-bottom: 6px;
                border-radius: 9px;
                border: 1px solid rgba(255,255,255,.06);
                background:
                    rgba(255,255,255,.045);
                overflow: hidden;
                transition:
                    background-color .15s ease,
                    border-color .15s ease,
                    transform .15s ease,
                    box-shadow .15s ease;
            }

            .tp9-proxy::before {
                content: '';
                position: absolute;
                top: 0;
                bottom: 0;
                left: 0;
                width: 3px;
                background: var(--accent);
                opacity: .9;
            }

            .tp9-proxy:hover {
                background:
                    rgba(255,255,255,.08);
                border-color:
                    color-mix(in srgb, var(--accent) 45%, transparent);
                transform: translateX(1px);
                box-shadow: 0 4px 14px rgba(0,0,0,.28);
            }

            .tp9-proxy-disabled {
                opacity: .55;
            }

            .tp9-proxy-disabled .tp9-proxy-avatar {
                filter: grayscale(1);
            }

            .tp9-proxy-main {
                cursor: pointer;
                display: flex;
                align-items: center;
                min-width: 0;
                flex: 1;
                gap: 9px;
            }

            .tp9-enabled {
                flex: 0 0 auto;
                width: 15px;
                height: 15px;
                accent-color: var(--accent);
                cursor: pointer;
            }

            .tp9-proxy-avatar {
                flex: 0 0 auto;
                width: 28px;
                height: 28px;
                border-radius: 9px;
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: 13px;
                background:
                    color-mix(in srgb, var(--accent) 22%, transparent);
                box-shadow:
                    inset 0 0 0 1px
                    color-mix(in srgb, var(--accent) 35%, transparent);
                transition: filter .15s ease;
            }

            .tp9-proxy-info {
                min-width: 0;
            }

            .tp9-proxy-name {
                font-weight: 600;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }

            .tp9-custom {
                display: inline-block;
                margin-left: 6px;
                padding: 1px 5px;
                border-radius: 4px;
                background:
                    rgba(145,71,255,.18);
                color: #bf94ff;
                font-size: 8px;
                font-weight: bold;
                vertical-align: 2px;
            }

            .tp9-status {
                display: inline-flex;
                align-items: center;
                margin-top: 4px;
                padding: 2px 7px;
                border-radius: 999px;
                color: #999;
                background: rgba(255,255,255,.05);
                font-size: 10.5px;
                font-weight: 600;
                white-space: nowrap;
            }

            .tp9-status-ok {
                color: #00d084;
                background: rgba(0,208,132,.14);
            }

            .tp9-status-error {
                color: #ff6b6b;
                background: rgba(255,107,107,.14);
            }

            .tp9-status-never {
                color: #999;
                background: rgba(255,255,255,.05);
            }

            .tp9-status-quarantine {
                color: #ffcf7a;
                background: rgba(255,207,122,.14);
            }

            .tp9-proxy-quarantined::before {
                background: #ffcf7a !important;
            }

            .tp9-unquarantine {
                width: 28px;
                height: 28px;
                margin-right: 6px;
                padding: 0;
                display: flex;
                align-items: center;
                justify-content: center;
                border: 1px solid rgba(255,207,122,.25);
                border-radius: 50%;
                background: rgba(255,207,122,.1);
                font-size: 12px;
                cursor: pointer;
                transition:
                    background-color .15s ease,
                    border-color .15s ease,
                    transform .1s ease;
            }

            .tp9-unquarantine:hover {
                background: rgba(255,207,122,.22);
                border-color: rgba(255,207,122,.45);
            }

            .tp9-unquarantine:active {
                transform: scale(.92);
            }

            .tp9-test-time {
                margin-left: 5px;
                opacity: .6;
                font-size: 9px;
                font-weight: 400;
            }

            .tp9-move {
                display: flex;
                margin-left: 8px;
                flex: 0 0 auto;
            }

            .tp9-proxy-title-row {
                display: flex;
                align-items: center;
                justify-content: space-between;
            }

            .tp9-proxy-count {
                padding: 2px 7px;
                border-radius: 999px;
                background: rgba(145,71,255,.16);
                color: #bf94ff;
                font-size: 10px;
                font-weight: 700;
                letter-spacing: 0;
            }

            .tp9-delete {
                width: 28px;
                height: 28px;
                padding: 0;
                display: flex;
                align-items: center;
                justify-content: center;
                border: 1px solid rgba(255,255,255,.08);
                border-radius: 50%;
                background: rgba(255,255,255,.05);
                color: #b8899a !important;
                cursor: pointer;
                transition:
                    background-color .15s ease,
                    border-color .15s ease,
                    color .15s ease,
                    transform .1s ease;
            }

            .tp9-delete svg {
                display: block;
            }

            .tp9-delete:hover {
                background: rgba(255,70,70,.16) !important;
                border-color: rgba(255,70,70,.4);
                color: #ff8a8a !important;
            }

            .tp9-delete:active {
                transform: scale(.92);
            }

            .tp9-add-proxy {
                width: 100%;
                margin-top: 4px;
                padding: 8px;
                border: 1px dashed
                    rgba(255,255,255,.16);
                border-radius: 6px;
                background:
                    transparent;
                color: #aaa;
                cursor: pointer;
                font-size: 12px;
            }

            .tp9-add-proxy:hover {
                background:
                    rgba(255,255,255,.06);
                color: white;
                border-color:
                    rgba(255,255,255,.28);
            }

            .tp9-divider {
                height: 1px;
                background:
                    rgba(255,255,255,.1);
                margin:
                    12px 0;
            }

            .tp9-settings-list {
                display: flex;
                flex-direction: column;
                gap: 6px;
                margin-bottom: 12px;
            }

            .tp9-toggle-row {
                display: flex;
                align-items: center;
                justify-content: space-between;
                padding: 9px 10px;
                border-radius: 8px;
                background: rgba(255,255,255,.035);
                border: 1px solid rgba(255,255,255,.05);
                cursor: pointer;
                transition: background-color .12s ease, border-color .12s ease;
            }

            .tp9-toggle-row:hover {
                background: rgba(255,255,255,.07);
                border-color: rgba(255,255,255,.1);
            }

            .tp9-toggle-label {
                display: flex;
                align-items: center;
                gap: 8px;
                font-size: 12.5px;
                font-weight: 600;
                color: #ddd;
            }

            .tp9-toggle-icon {
                font-size: 14px;
            }

            .tp9-switch {
                position: relative;
                flex: 0 0 auto;
                width: 34px;
                height: 20px;
            }

            .tp9-switch input {
                position: absolute;
                width: 0;
                height: 0;
                opacity: 0;
            }

            .tp9-switch-track {
                position: absolute;
                inset: 0;
                border-radius: 999px;
                background: rgba(255,255,255,.14);
                transition: background-color .15s ease;
            }

            .tp9-switch-track::before {
                content: '';
                position: absolute;
                top: 2px;
                left: 2px;
                width: 16px;
                height: 16px;
                border-radius: 50%;
                background: #ccc;
                transition: transform .15s ease, background-color .15s ease;
            }

            .tp9-switch input:checked + .tp9-switch-track {
                background: rgba(145,71,255,.55);
            }

            .tp9-switch input:checked + .tp9-switch-track::before {
                transform: translateX(14px);
                background: #fff;
            }

            .tp9-switch input:focus-visible + .tp9-switch-track {
                outline: 2px solid #9147ff;
                outline-offset: 2px;
            }

            .tp9-select-grid {
                display: grid;
                grid-template-columns: 1fr 1fr;
                gap: 8px;
                margin-bottom: 4px;
            }

            .tp9-select-field {
                display: flex;
                flex-direction: column;
                gap: 4px;
            }

            .tp9-select-label {
                font-size: 10px;
                color: #888;
                font-weight: 700;
                letter-spacing: .3px;
            }

            .tp9-select-field select {
                width: 100%;
                color-scheme: dark;
                background: #1c1c22;
                color: white;
                border: 1px solid rgba(255,255,255,.1);
                border-radius: 7px;
                padding: 7px 8px;
                font-size: 12px;
                cursor: pointer;
                box-sizing: border-box;
            }

            .tp9-select-field select option {
                background: #1c1c22;
                color: white;
            }

            .tp9-select-field select:focus {
                outline: none;
                border-color: #9147ff;
            }

            .tp9-actions {
                display: flex;
                gap: 7px;
            }

            .tp9-actions button {
                flex: 1;
                display: flex;
                align-items: center;
                justify-content: center;
                gap: 6px;
                padding: 9px;
                border: 1px solid rgba(255,255,255,.08);
                border-radius: 8px;
                background:
                    rgba(255,255,255,.05);
                color: #ddd;
                font-size: 12.5px;
                font-weight: 600;
                cursor: pointer;
                transition:
                    background-color .12s ease,
                    border-color .12s ease,
                    transform .1s ease;
            }

            .tp9-actions button:hover {
                background:
                    rgba(255,255,255,.1);
            }

            .tp9-actions button:active {
                transform: scale(.97);
            }

            .tp9-actions button:disabled {
                opacity: .6;
                cursor: not-allowed;
                transform: none;
            }

            @keyframes tp9-spin {
                from { transform: rotate(0deg); }
                to { transform: rotate(360deg); }
            }

            .tp9-spin {
                display: inline-block;
                animation: tp9-spin .8s linear infinite;
            }

            .tp9-btn-icon {
                font-size: 13px;
            }

            .tp9-test {
                background: rgba(145,71,255,.18) !important;
                border-color: rgba(145,71,255,.4) !important;
                color: #bf94ff !important;
            }

            .tp9-test:hover {
                background: rgba(145,71,255,.28) !important;
            }

            .tp9-reset {
                color: #ff8a8a !important;
            }

            .tp9-reset:hover {
                background: rgba(255,70,70,.14) !important;
                border-color: rgba(255,70,70,.35) !important;
            }

            .tp9-actions-secondary {
                margin-top: 7px;
            }

            .tp9-open-stats {
                width: 100%;
                margin-top: 12px;
                padding: 10px;
                border: 0;
                border-radius: 8px;
                background:
                    linear-gradient(135deg, #9147ff, #772ce8);
                color: white;
                font-weight: 700;
                font-size: 12.5px;
                cursor: pointer;
                box-shadow: 0 4px 14px rgba(145,71,255,.3);
                transition: filter .12s ease, transform .1s ease;
            }

            .tp9-open-stats:hover {
                filter: brightness(1.1);
            }

            .tp9-open-stats:active {
                transform: scale(.98);
            }

            /* =====================================================
               FORMULAIRE AJOUT
            ===================================================== */

            .tp9-add-container {
                margin-top: 10px;
            }

            .tp9-add-form {
                display: flex;
                flex-direction: column;
                gap: 12px;
                padding: 14px;
                border-radius: 10px;
                background: rgba(145,71,255,.06);
                border: 1px solid rgba(145,71,255,.18);
            }

            .tp9-add-form-header {
                display: flex;
                align-items: center;
                gap: 8px;
            }

            .tp9-add-form-icon {
                flex: 0 0 auto;
                width: 24px;
                height: 24px;
                border-radius: 7px;
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: 12px;
                background: rgba(145,71,255,.18);
            }

            .tp9-add-form-title {
                font-size: 12.5px;
                font-weight: 700;
                color: #efeff1;
            }

            .tp9-add-field {
                display: flex;
                flex-direction: column;
                gap: 5px;
            }

            .tp9-add-field label {
                color: #999;
                font-size: 10.5px;
                font-weight: 700;
                letter-spacing: .3px;
                text-transform: uppercase;
            }

            .tp9-add-field input {
                width: 100%;
                min-height: 36px;
                padding: 8px 10px;
                border:
                    1px solid
                    rgba(255,255,255,.12);
                border-radius: 8px;
                outline: none;
                background: rgba(0,0,0,.35);
                color: white;
                font-family: Arial, sans-serif;
                font-size: 12.5px;
                box-sizing: border-box;
                transition: border-color .12s ease, background-color .12s ease;
            }

            .tp9-add-field input:focus {
                border-color: #9147ff;
                background: rgba(0,0,0,.5);
            }

            .tp9-help {
                color: #888;
                font-size: 10.5px;
            }

            .tp9-help code {
                color: #bf94ff;
                background:
                    rgba(255,255,255,.08);
                padding:
                    1px 4px;
                border-radius: 3px;
            }

            .tp9-form-error {
                min-height: 15px;
                color: #ff8a8a;
                font-size: 11px;
                font-weight: 600;
            }

            .tp9-add-form-actions {
                display: flex;
                gap: 8px;
            }

            .tp9-add-form-actions button {
                flex: 1;
                padding: 9px;
                border-radius: 8px;
                font-size: 12.5px;
                font-weight: 700;
                cursor: pointer;
                transition:
                    background-color .12s ease,
                    border-color .12s ease,
                    filter .12s ease,
                    transform .1s ease;
            }

            .tp9-add-form-actions button:active {
                transform: scale(.97);
            }

            .tp9-cancel-add {
                border: 1px solid rgba(255,255,255,.1);
                background: rgba(255,255,255,.05);
                color: #ccc;
            }

            .tp9-cancel-add:hover {
                background: rgba(255,255,255,.1);
                color: white;
            }

            .tp9-confirm-add {
                border: 0;
                background: linear-gradient(135deg, #9147ff, #772ce8);
                color: white;
                box-shadow: 0 4px 14px rgba(145,71,255,.3);
            }

            .tp9-confirm-add:hover {
                filter: brightness(1.1);
            }

            /* =====================================================
               ALERTE LECTURE DIRECTE
            ===================================================== */

            #tp9-toast {
                display: none;
                position: fixed;
                left: 20px;
                bottom: 20px;
                z-index: 2147483646;
                max-width: 340px;
                padding: 12px 14px;
                align-items: flex-start;
                gap: 10px;
                border-radius: 12px;
                background: rgba(15,15,15,.97);
                border: 1px solid rgba(255,77,79,.4);
                box-shadow: 0 10px 40px rgba(0,0,0,.6);
                color: #fff;
                font-family: Arial, sans-serif;
                font-size: 12.5px;
                backdrop-filter: blur(12px);
                animation: tp9-toast-in .25s ease;
            }

            @keyframes tp9-toast-in {
                from {
                    opacity: 0;
                    transform: translateY(10px);
                }

                to {
                    opacity: 1;
                    transform: none;
                }
            }

            .tp9-toast-visible {
                display: flex !important;
            }

            .tp9-toast-ok {
                border-color: rgba(0,208,132,.4) !important;
            }

            .tp9-toast-icon {
                flex: 0 0 auto;
                font-size: 18px;
                line-height: 1.2;
            }

            .tp9-toast-body {
                flex: 1 1 auto;
                min-width: 0;
            }

            .tp9-toast-title {
                font-size: 12.5px;
                font-weight: 800;
            }

            .tp9-toast-text {
                margin-top: 2px;
                color: #bbb;
                font-size: 11.5px;
                line-height: 1.45;
            }

            .tp9-toast-actions {
                display: flex;
                gap: 6px;
                margin-top: 9px;
            }

            .tp9-toast-btn {
                border: 1px solid rgba(255,255,255,.12);
                border-radius: 7px;
                padding: 5px 9px;
                background: rgba(255,255,255,.06);
                color: #ddd;
                font-size: 11px;
                font-weight: 700;
                cursor: pointer;
            }

            .tp9-toast-btn:hover {
                background: rgba(255,255,255,.12);
            }

            .tp9-toast-btn:disabled {
                opacity: .6;
                cursor: not-allowed;
            }

            .tp9-toast-close {
                flex: 0 0 auto;
                border: 0;
                padding: 0 2px;
                background: transparent;
                color: #888;
                font-size: 16px;
                line-height: 1;
                cursor: pointer;
            }

            .tp9-toast-close:hover {
                color: #fff;
            }

            /* =====================================================
               MICRO-INTERACTIONS
               -----------------------------------------------------
               Un seul jeu de variables pour tous les mouvements :
               il suffit de les neutraliser une fois pour respecter
               "réduire les animations" du système. Rien d'autre que
               transform / opacity / box-shadow, donc composé par le
               GPU et sans recalcul de mise en page — ça compte, le
               dashboard se reconstruit plusieurs fois par minute.
            ===================================================== */

            :root {
                --tp9-lift: translateY(-1px);
                --tp9-press: scale(.97);
                --tp9-press-wide: scale(.99);
                --tp9-pop: scale(1.08);
                --tp9-press-pop: scale(.9);
                --tp9-slide: translateX(2px);
            }

            /* Le bouton du lecteur : la règle d'origine annulait
               explicitement toute transformation, celle-ci arrive
               après et reprend la main. Pas de soulèvement au survol,
               comme les boutons de Twitch à côté de lui. */

            #tp9-player-button {
                transition:
                    background-color .12s ease,
                    color .12s ease,
                    transform .12s ease;
            }

            #tp9-player-button:active {
                transform: var(--tp9-press);
            }

            .tp9-close {
                transition: color .12s ease, transform .12s ease;
            }

            .tp9-close:hover {
                transform: var(--tp9-pop);
            }

            .tp9-close:active {
                transform: var(--tp9-press-pop);
            }

            .tp9-actions button:hover {
                transform: var(--tp9-lift);
                box-shadow: 0 3px 10px rgba(0,0,0,.28);
            }

            /* Écrit APRÈS le :hover : sans ça le survol, qui
               s'applique aussi pendant le clic, gagnerait la
               cascade et l'enfoncement ne se verrait jamais. */

            .tp9-actions button:active {
                transform: var(--tp9-press);
                box-shadow: none;
            }

            .tp9-add-proxy {
                transition:
                    background-color .12s ease,
                    border-color .12s ease,
                    color .12s ease,
                    transform .12s ease;
            }

            .tp9-add-proxy:hover {
                transform: var(--tp9-lift);
            }

            .tp9-add-proxy:active {
                transform: var(--tp9-press);
            }

            .tp9-toggle-row:hover {
                transform: var(--tp9-slide);
            }

            .tp9-open-stats:hover {
                filter: brightness(1.08);
                transform: var(--tp9-lift);
                box-shadow: 0 6px 18px rgba(145,71,255,.45);
            }

            .tp9-open-stats:active {
                transform: var(--tp9-press);
                box-shadow: 0 2px 8px rgba(145,71,255,.3);
            }

            .tp9-confirm-add:hover {
                transform: var(--tp9-lift);
                box-shadow: 0 6px 18px rgba(145,71,255,.4);
            }

            .tp9-cancel-add:hover {
                transform: var(--tp9-lift);
            }

            .tp9-add-form-actions button:active {
                transform: var(--tp9-press);
            }

            .tp9-unquarantine:hover,
            .tp9-delete:hover {
                transform: var(--tp9-pop);
            }

            .tp9-unquarantine:active,
            .tp9-delete:active {
                transform: var(--tp9-press-pop);
            }

            .tp9-update-btn {
                transition:
                    background-color .12s ease,
                    transform .12s ease,
                    box-shadow .12s ease;
            }

            .tp9-update-btn:hover {
                transform: var(--tp9-lift);
            }

            .tp9-update-btn:active {
                transform: var(--tp9-press);
            }

            .tp9-toast-btn {
                transition:
                    background-color .12s ease,
                    transform .12s ease;
            }

            .tp9-toast-btn:hover {
                transform: var(--tp9-lift);
            }

            .tp9-toast-btn:active {
                transform: var(--tp9-press);
            }

            .tp9-toast-close {
                transition: color .12s ease, transform .12s ease;
            }

            .tp9-toast-close:hover {
                transform: var(--tp9-pop);
            }

            .tp9-toast-close:active {
                transform: var(--tp9-press-pop);
            }

            @media (prefers-reduced-motion: reduce) {
                :root {
                    --tp9-lift: none;
                    --tp9-press: none;
                    --tp9-press-wide: none;
                    --tp9-pop: none;
                    --tp9-press-pop: none;
                    --tp9-slide: none;
                }

                /* Mouvements antérieurs aux variables. */

                .tp9-proxy:hover {
                    transform: none;
                }
            }

            /* =====================================================
               REDESIGN — relief, dégradés, carte de lecture
               -----------------------------------------------------
               Écrit APRÈS tout le reste : à spécificité égale la
               dernière règle gagne, donc ce bloc reprend la main
               sans qu'il faille retoucher les règles d'origine.

               Les effets reposent d'abord sur des DÉGRADÉS et des
               halos, pas seulement sur du mouvement : ils restent
               donc visibles quand le système demande de réduire les
               animations (cas fréquent sur Windows, où « Effets
               d'animation » désactivé neutralisait tout l'ancien
               jeu de micro-interactions).
            ===================================================== */

            :root {
                --tp9-lift: translateY(-2px);
                --tp9-press: scale(.96);
            }

            /* ---- ouverture du menu ---- */

            #tp9-dashboard {
                animation: tp9-panel-in .16s ease-out;
            }

            @keyframes tp9-panel-in {
                from {
                    opacity: 0;
                    transform: translateY(6px) scale(.985);
                }

                to {
                    opacity: 1;
                    transform: none;
                }
            }

            .tp9-header {
                background:
                    linear-gradient(180deg, rgba(145,71,255,.16), transparent);
            }

            /* =====================================================
               CARTE DE LECTURE EN COURS
               -----------------------------------------------------
               Remplace l'ancienne ligne "📡 Lecture actuelle : ...".
               Trois états, lisibles d'un coup d'œil sans lire le
               texte : pastille verte qui pulse (un relais tient le
               flux), ambre (Twitch en direct, donc les pubs
               reviennent), grise (rien encore).
            ===================================================== */

            .tp9-hero {
                display: flex;
                align-items: center;
                gap: 10px;
                margin-bottom: 10px;
                padding: 10px 12px;
                border-radius: 10px;
                background:
                    linear-gradient(135deg,
                        rgba(145,71,255,.22),
                        rgba(145,71,255,.04));
                border: 1px solid rgba(145,71,255,.3);
                box-shadow: inset 0 1px 0 rgba(255,255,255,.06);
            }

            .tp9-hero-dot {
                flex: 0 0 auto;
                width: 9px;
                height: 9px;
                border-radius: 50%;
                background: #6b6b73;
            }

            .tp9-hero-text {
                flex: 1 1 auto;
                min-width: 0;
            }

            .tp9-hero-label {
                font-size: 9px;
                font-weight: 700;
                letter-spacing: .9px;
                color: #9d8ac2;
            }

            .tp9-hero-value {
                margin-top: 2px;
                font-size: 13px;
                font-weight: 700;
                color: #fff;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }

            .tp9-hero-meta {
                flex: 0 0 auto;
                padding: 3px 8px;
                border-radius: 999px;
                background: rgba(145,71,255,.18);
                color: #bf94ff;
                font-size: 10.5px;
                font-weight: 700;
            }

            .tp9-hero-meta:empty {
                display: none;
            }

            .tp9-hero-live {
                background:
                    linear-gradient(135deg,
                        rgba(0,208,132,.2),
                        rgba(0,208,132,.03));
                border-color: rgba(0,208,132,.3);
            }

            .tp9-hero-live .tp9-hero-label {
                color: #7fcdae;
            }

            .tp9-hero-live .tp9-hero-meta {
                background: rgba(0,208,132,.16);
                color: #7ae8b0;
            }

            .tp9-hero-live .tp9-hero-dot {
                background: #00d084;
                animation: tp9-hero-pulse 2.4s ease-out infinite;
            }

            @keyframes tp9-hero-pulse {
                0% { box-shadow: 0 0 0 0 rgba(0,208,132,.55); }
                70% { box-shadow: 0 0 0 8px rgba(0,208,132,0); }
                100% { box-shadow: 0 0 0 0 rgba(0,208,132,0); }
            }

            .tp9-hero-direct {
                background:
                    linear-gradient(135deg,
                        rgba(255,207,122,.2),
                        rgba(255,207,122,.03));
                border-color: rgba(255,207,122,.32);
            }

            .tp9-hero-direct .tp9-hero-label {
                color: #d8b47c;
            }

            .tp9-hero-direct .tp9-hero-dot {
                background: #ffcf7a;
            }

            .tp9-hero-direct .tp9-hero-meta {
                background: rgba(255,207,122,.16);
                color: #ffcf7a;
            }

            .tp9-hero-idle {
                background:
                    linear-gradient(135deg,
                        rgba(255,255,255,.07),
                        rgba(255,255,255,.02));
                border-color: rgba(255,255,255,.08);
            }

            .tp9-hero-idle .tp9-hero-label {
                color: #8a8a93;
            }

            .tp9-hero-idle .tp9-hero-value {
                color: #aaa;
            }

            /* =====================================================
               BOUTON DASHBOARD — remonté juste sous la carte
            ===================================================== */

            .tp9-open-stats {
                display: flex;
                align-items: center;
                justify-content: center;
                gap: 7px;
                margin: 0 0 12px;
                padding: 11px;
                background:
                    linear-gradient(120deg, #a970ff, #772ce8 55%, #5b21b6);

                /* Le dégradé est deux fois plus large que le bouton :
                   au survol on le fait GLISSER au lieu d'éclaircir
                   la couleur, ce qui se voit nettement plus. */

                background-size: 200% 100%;
                background-position: 0 0;
                transition:
                    background-position .35s ease,
                    box-shadow .15s ease,
                    transform .12s ease;
            }

            .tp9-open-stats:hover {
                filter: none;
                background-position: 100% 0;
                transform: var(--tp9-lift);
                box-shadow: 0 8px 22px rgba(145,71,255,.5);
            }

            /* =====================================================
               BOUTONS D'ACTION
            ===================================================== */

            .tp9-actions button {
                background:
                    linear-gradient(135deg,
                        rgba(255,255,255,.1),
                        rgba(255,255,255,.03));
            }

            .tp9-actions button:hover {
                background:
                    linear-gradient(135deg,
                        rgba(255,255,255,.18),
                        rgba(255,255,255,.06));
                border-color: rgba(255,255,255,.18);
                transform: var(--tp9-lift);
                box-shadow: 0 5px 16px rgba(0,0,0,.38);
            }

            .tp9-test {
                background:
                    linear-gradient(135deg,
                        rgba(145,71,255,.34),
                        rgba(145,71,255,.1)) !important;
                border-color: rgba(145,71,255,.45) !important;
            }

            .tp9-test:hover {
                background:
                    linear-gradient(135deg,
                        rgba(145,71,255,.5),
                        rgba(145,71,255,.18)) !important;
                border-color: rgba(145,71,255,.6) !important;
                box-shadow: 0 5px 18px rgba(145,71,255,.35);
            }

            .tp9-reset:hover {
                background:
                    linear-gradient(135deg,
                        rgba(255,70,70,.3),
                        rgba(255,70,70,.07)) !important;
                border-color: rgba(255,70,70,.45) !important;
                box-shadow: 0 5px 18px rgba(255,70,70,.25);
            }

            .tp9-export:hover {
                border-color: rgba(122,210,255,.4);
                color: #7ad2ff;
                box-shadow: 0 5px 18px rgba(31,156,240,.22);
            }

            .tp9-import:hover {
                border-color: rgba(122,232,176,.4);
                color: #7ae8b0;
                box-shadow: 0 5px 18px rgba(0,208,132,.22);
            }

            .tp9-add-proxy:hover {
                background:
                    linear-gradient(135deg,
                        rgba(145,71,255,.16),
                        rgba(145,71,255,.03));
                border-color: rgba(145,71,255,.4);
                color: #d9c2ff;
            }

            /* =====================================================
               LIGNES DE PROXY
            ===================================================== */

            .tp9-proxy::before {
                transition: width .15s ease;
            }

            .tp9-proxy:hover {
                background:
                    linear-gradient(90deg,
                        color-mix(in srgb, var(--accent) 18%, transparent),
                        rgba(255,255,255,.05) 60%);
            }

            .tp9-proxy:hover::before {
                width: 5px;
            }

            .tp9-switch input:checked + .tp9-switch-track {
                background:
                    linear-gradient(135deg, #a970ff, #772ce8);
                box-shadow: 0 0 10px rgba(145,71,255,.45);
            }

            .tp9-toggle-row:hover {
                background:
                    linear-gradient(90deg,
                        rgba(145,71,255,.12),
                        rgba(255,255,255,.03) 70%);
                border-color: rgba(145,71,255,.22);
            }

            /* =====================================================
               ÉTATS ENFONCÉS
               -----------------------------------------------------
               Toujours APRÈS les :hover de ce bloc : le survol reste
               actif pendant le clic et, à spécificité égale, la
               dernière règle écrite gagne — un :active placé avant
               ne se verrait jamais.
            ===================================================== */

            .tp9-actions button:active,
            .tp9-open-stats:active,
            .tp9-add-proxy:active {
                transform: var(--tp9-press);
                box-shadow: none;
            }

            @media (prefers-reduced-motion: reduce) {
                :root {
                    --tp9-lift: none;
                    --tp9-press: none;
                }

                #tp9-dashboard {
                    animation: none;
                }

                /* La pastille reste identifiable sans clignoter. */

                .tp9-hero-live .tp9-hero-dot {
                    animation: none;
                    box-shadow: 0 0 0 3px rgba(0,208,132,.25);
                }
            }

            /* =====================================================
               FINITIONS — défilement et titres
               -----------------------------------------------------
               Le dashboard avait déjà sa barre de défilement fine,
               pas le menu : il gardait celle du système, large et
               grise, au milieu d'un panneau sombre.
            ===================================================== */

            .tp9-content::-webkit-scrollbar {
                width: 8px;
            }

            .tp9-content::-webkit-scrollbar-track {
                background: transparent;
            }

            .tp9-content::-webkit-scrollbar-thumb {
                border-radius: 8px;
                background: rgba(255,255,255,.12);
            }

            .tp9-content::-webkit-scrollbar-thumb:hover {
                background: rgba(145,71,255,.45);
            }

            /* Firefox n'a pas les pseudo-éléments ci-dessus. */

            .tp9-content {
                scrollbar-width: thin;
                scrollbar-color: rgba(255,255,255,.18) transparent;
            }

            /* Petit trait accentué devant « 📡 PROXYS » et
               « ⚙️ RÉGLAGES » : structure la colonne sans ajouter
               une ligne de séparation de plus. */

            .tp9-section-title {
                display: flex;
                align-items: center;
                gap: 7px;
                font-weight: 700;
            }

            .tp9-section-title::before {
                content: '';
                flex: 0 0 auto;
                width: 3px;
                height: 11px;
                border-radius: 2px;
                background:
                    linear-gradient(180deg, #a970ff, #772ce8);
            }

            /* La ligne des proxys porte aussi le compteur, calé à
               droite : son ::before ne doit pas casser ce placement. */

            .tp9-proxy-title-row {
                justify-content: flex-start;
            }

            .tp9-proxy-title-row .tp9-proxy-count {
                margin-left: auto;
            }

            /* =====================================================
               HALO QUI SUIT LE CURSEUR
               -----------------------------------------------------
               attachSpotlight() écrit la position de la souris dans
               --mx / --my ; le ::after n'est qu'un dégradé radial
               centré dessus.

               Ni transform ni animation : l'effet reste donc ENTIER
               quand le système demande de réduire les animations —
               c'est justement là que les anciens survols, qui ne
               reposaient que sur du mouvement, disparaissaient.

               Pas besoin de overflow: hidden : le ::after est calé
               sur inset: 0 avec border-radius: inherit, il épouse
               donc déjà les coins du bouton. C'est important pour le
               bouton flottant, dont la pastille de mise à jour
               dépasse volontairement du cadre et serait rognée.
            ===================================================== */

            .tp9-close,
            .tp9-update-btn,
            .tp9-open-stats,
            .tp9-actions button,
            .tp9-add-proxy,
            .tp9-unquarantine,
            .tp9-delete,
            .tp9-add-form-actions button,
            .tp9-toast-btn,
            .tp9-toast-close {
                position: relative;
            }

            #tp9-player-button::after,
            .tp9-toast-btn::after,
            .tp9-toast-close::after {
                content: '';
                position: absolute;
                inset: 0;
                border-radius: inherit;
                pointer-events: none;
                opacity: 0;
                background: radial-gradient(
                    circle var(--tp9-spot, 110px) at var(--mx, 50%) var(--my, 50%),
                    rgba(255,255,255,.2),
                    rgba(255,255,255,0) 72%
                );
                transition: opacity .15s ease;
            }

            #tp9-player-button:hover::after,
            .tp9-toast-btn:hover::after,
            .tp9-toast-close:hover::after {
                opacity: 1;
            }

            /* Un halo de 110 px sur un bouton rond de 28 px
               reviendrait à éclaircir toute sa surface : sur les
               petits, on resserre pour qu'il reste un point lumineux
               qui se déplace. */

            .tp9-close,
            .tp9-unquarantine,
            .tp9-delete,
            .tp9-toast-close {
                --tp9-spot: 26px;
            }

            #tp9-player-button {
                --tp9-spot: 34px;
            }

            /* Un bouton désactivé ne réagit plus au survol : son halo
               ne doit pas laisser croire le contraire. */

            .tp9-actions button:disabled::after,
            .tp9-toast-btn:disabled::after {
                opacity: 0 !important;
            }

            /* =====================================================
               HALO QUI SUIT LE CURSEUR — SURFACES
               -----------------------------------------------------
               Même mécanique que le bloc ci-dessus, mais sur des
               éléments qui ne sont pas des boutons et qui se
               cliquent quand même : la ligne d'un relais bascule
               activé / désactivé, la ligne d'un réglage est un
               <label> qui pilote son interrupteur.

               Le halo est posé sur .tp9-proxy, la ligne ENTIÈRE, et
               non sur sa seule zone cliquable .tp9-proxy-main : celle-
               ci est en retrait des bords à cause du padding de la
               ligne, et la lumière s'arrêtait donc visiblement avant
               le cadre. Conséquence assumée : survoler les boutons 🔓
               ou 🗑 au bout de la ligne allume les deux halos, le
               leur par-dessus celui de la ligne. .tp9-proxy est en
               overflow: hidden, le halo est de toute façon recadré
               sur ses coins arrondis.
            ===================================================== */

            .tp9-proxy,
            .tp9-toggle-row {
                position: relative;
                /* Deux bandes larges mais basses : un halo de 110 px
                   y éclairerait toute la hauteur d'un coup et on ne
                   le verrait plus se déplacer. */
            }

            /* =====================================================
               BLOCS, GROUPES ET VERRE
               -----------------------------------------------------
               Écrit en dernier, comme les autres blocs de refonte :
               à spécificité égale la dernière règle gagne.
            ===================================================== */

            /* Le menu était à 97 % d'opacité avec un flou de 12 px,
               donc opaque en pratique. Plus transparent + un flou
               plus large, ça devient vraiment du verre ; le dégradé
               interne rattrape la lisibilité sur un stream clair. */

            #tp9-dashboard {
                background:
                    linear-gradient(180deg,
                        rgba(22,22,28,.88),
                        rgba(10,10,13,.82));
                backdrop-filter: blur(20px) saturate(140%);
                -webkit-backdrop-filter: blur(20px) saturate(140%);
                border-color: rgba(255,255,255,.12);
            }

            /* Menu en deux écrans : la rangée Tester / Réglages suit
               directement le dernier bloc (qui porte déjà sa marge). */
            /* Drapeaux FR / EN à côté du titre. */
            .tp9-lang {
                display: inline-flex;
                gap: 5px;
                margin-left: 8px;
                vertical-align: middle;
            }
            .tp9-lang-btn {
                padding: 0;
                border: 0;
                background: none;
                line-height: 0;
                border-radius: 2px;
                cursor: pointer;
                opacity: .4;
                filter: grayscale(.6);
                transition: opacity .15s, filter .15s, box-shadow .15s;
            }
            .tp9-lang-btn:hover {
                opacity: .85;
                filter: none;
            }
            .tp9-lang-btn.tp9-lang-on {
                opacity: 1;
                filter: none;
                box-shadow: 0 0 0 1px rgba(255,255,255,.6);
            }
            .tp9-lang-btn svg {
                display: block;
                border-radius: 2px;
            }
            .tp9-settings-top {
                margin-bottom: 10px;
            }
            .tp9-data-actions {
                margin-top: 8px;
            }

            .tp9-block {
                margin-bottom: 10px;
                padding: 10px 10px 8px;
                border-radius: 11px;
                background: rgba(255,255,255,.028);
                border: 1px solid rgba(255,255,255,.055);
            }

            .tp9-block:last-child {
                margin-bottom: 0;
            }

            /* Le titre porte déjà sa marge basse, inutile d'en
               ajouter une au bloc. */

            .tp9-block .tp9-section-title {
                margin-bottom: 9px;
            }

            /* ---- champ de recherche ---- */

            .tp9-proxy-search {
                width: 100%;
                margin-bottom: 8px;
                padding: 7px 10px;
                box-sizing: border-box;
                border: 1px solid rgba(255,255,255,.1);
                border-radius: 8px;
                outline: none;
                background: rgba(0,0,0,.3);
                color: #efeff1;
                font-family: inherit;
                font-size: 12px;
                transition:
                    border-color .12s ease,
                    background-color .12s ease;
            }

            .tp9-proxy-search:focus {
                border-color: #9147ff;
                background: rgba(0,0,0,.45);
            }

            .tp9-proxy-search::placeholder {
                color: #6f6f7a;
            }

            /* ---- groupes ---- */

            .tp9-group {
                --accent: #9147ff;
                margin-bottom: 8px;
            }

            .tp9-group:last-child {
                margin-bottom: 0;
            }

            .tp9-group-head {
                position: relative;
                display: flex;
                align-items: center;
                gap: 7px;
                padding: 6px 8px;
                margin-bottom: 5px;
                border-radius: 8px;
                background:
                    linear-gradient(90deg,
                        color-mix(in srgb, var(--accent) 16%, transparent),
                        rgba(255,255,255,.02) 70%);
                border: 1px solid
                    color-mix(in srgb, var(--accent) 22%, transparent);
                cursor: pointer;
                user-select: none;
                --tp9-spot: 70px;
                transition: border-color .12s ease;
            }

            .tp9-group-head:hover {
                border-color:
                    color-mix(in srgb, var(--accent) 45%, transparent);
            }

            .tp9-group-caret {
                flex: 0 0 auto;
                width: 10px;
                color: color-mix(in srgb, var(--accent) 80%, #fff);
                font-size: 9px;
                line-height: 1;
                transition: transform .15s ease;
            }

            .tp9-group-collapsed .tp9-group-caret {
                transform: rotate(-90deg);
            }

            .tp9-group-icon {
                flex: 0 0 auto;
                font-size: 12px;
            }

            .tp9-group-name {
                flex: 1 1 auto;
                min-width: 0;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
                font-size: 11px;
                font-weight: 700;
                letter-spacing: .3px;
                color: #dcdce2;
            }

            .tp9-group-count {
                position: relative;
                flex: 0 0 auto;
                border: 0;
                padding: 2px 7px;
                border-radius: 999px;
                background:
                    color-mix(in srgb, var(--accent) 20%, transparent);
                color: color-mix(in srgb, var(--accent) 75%, #fff);
                font-family: inherit;
                font-size: 10px;
                font-weight: 700;
                cursor: pointer;
                --tp9-spot: 26px;
                transition: background-color .12s ease;
            }

            .tp9-group-count:hover {
                background:
                    color-mix(in srgb, var(--accent) 38%, transparent);
            }

            .tp9-group-collapsed .tp9-group-body {
                display: none;
            }

            /* Seul « Tester » reste en bas : rien à montrer en Adblock. */
            #tp9-dashboard.tp9-no-proxy .tp9-main-actions {
                display: none;
            }
            #tp9-dashboard.tp9-no-proxy .tp9-proxy-only {
                display: none !important;
            }
            #tp9-dashboard:not(.tp9-no-proxy) .tp9-sans-proxy-card {
                display: none;
            }
            .tp9-mode-switch {
                position: relative;
                display: grid;
                grid-template-columns: 1fr 1fr 1fr;
                padding: 3px;
                border-radius: 10px;
                background: rgba(0,0,0,.35);
                border: 1px solid rgba(255,255,255,.08);
            }
            /* Le curseur qui glisse d'un côté à l'autre : violet pour
               les proxys, vert pour l'Adblock — les couleurs de leur
               carte de lecture. */
            .tp9-mode-switch::before {
                content: '';
                position: absolute;
                top: 3px;
                bottom: 3px;
                left: 3px;
                width: calc((100% - 6px) / 3);
                border-radius: 7px;
                background: linear-gradient(135deg, #a970ff, #772ce8);
                box-shadow: 0 2px 10px rgba(145,71,255,.4);
                transition: transform .2s ease, background .2s ease, box-shadow .2s ease;
            }
            .tp9-mode-switch.tp9-mode-adblock::before {
                transform: translateX(100%);
                background: linear-gradient(135deg, #00e57a, #00a85a);
                box-shadow: 0 2px 10px rgba(0,229,122,.35);
            }
            .tp9-mode-switch.tp9-mode-off::before {
                transform: translateX(200%);
                background: linear-gradient(135deg, #7a7a85, #4d4d57);
                box-shadow: 0 2px 10px rgba(0,0,0,.35);
            }
            .tp9-off-card {
                display: none;
                margin-top: 8px;
                padding: 9px 11px;
                border-radius: 9px;
                background: rgba(255,255,255,.05);
                border: 1px solid rgba(255,255,255,.1);
            }
            .tp9-proxy-ads-row {
                margin-top: 8px;
            }
            #tp9-dashboard.tp9-no-proxy .tp9-proxy-ads-row,
            #tp9-dashboard.tp9-script-off .tp9-proxy-ads-row {
                display: none !important;
            }
            #tp9-dashboard.tp9-script-off .tp9-off-card {
                display: block;
            }
            #tp9-dashboard.tp9-script-off .tp9-sans-proxy-card {
                display: none !important;
            }
            .tp9-off-title {
                font-size: 12.5px;
                font-weight: 700;
                color: #e0e0e6;
                margin-bottom: 3px;
            }
            .tp9-off-text {
                font-size: 11.5px;
                line-height: 1.4;
                color: #9a9aa3;
            }
            #tp9-player-button.tp9-player-off svg {
                opacity: .45;
            }
            .tp9-off-badge {
                position: absolute;
                right: -2px;
                bottom: 0;
                padding: 0 3px;
                border-radius: 4px;
                background: #4d4d57;
                border: 1px solid rgba(15,15,15,.97);
                color: #fff;
                font-size: 8px;
                font-weight: 800;
                line-height: 11px;
                letter-spacing: .3px;
                pointer-events: none;
            }
            .tp9-mode-btn {
                position: relative;
                z-index: 1;
                padding: 7px 6px;
                border: 0;
                border-radius: 7px;
                background: transparent;
                color: #9a9aa3;
                font-family: inherit;
                font-size: 12.5px;
                font-weight: 700;
                cursor: pointer;
                transition: color .15s ease;
            }
            .tp9-mode-btn:hover:not(.tp9-mode-active) {
                color: #e0e0e6;
            }
            .tp9-mode-btn.tp9-mode-active {
                color: #fff;
                cursor: default;
            }
            .tp9-mode-btn:focus-visible {
                outline: 2px solid #fff;
                outline-offset: 1px;
            }
            .tp9-mode-block .tp9-sans-proxy-card {
                margin-top: 8px;
            }
            .tp9-ab-ratio {
                margin: 0 0 6px;
                padding: 6px 8px 7px;
                border-radius: 7px;
                background: rgba(0,0,0,.28);
                cursor: default;
            }
            .tp9-ab-ratio-line {
                display: flex;
                align-items: baseline;
                justify-content: space-between;
                gap: 8px;
                font-size: 10.5px;
                color: #9fe8c4;
            }
            .tp9-ab-ratio-text {
                min-width: 0;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
            }
            .tp9-ab-ratio-text b {
                color: #fff;
                font-weight: 700;
            }
            .tp9-ab-ratio-pct {
                flex: none;
                font-size: 12px;
                font-weight: 800;
                color: #fff;
                font-variant-numeric: tabular-nums;
            }
            .tp9-ab-ratio-medal {
                flex: none;
                margin-left: auto;
                font-size: 14px;
                line-height: 1;
            }
            .tp9-ab-ratio-medal:empty {
                display: none;
            }
            .tp9-ab-ratio-note {
                margin-top: 4px;
                font-size: 10px;
                color: #7fcdae;
            }
            .tp9-ab-ratio-note:empty {
                display: none;
            }
            .tp9-ab-ratio-bar {
                margin-top: 5px;
                height: 4px;
                border-radius: 2px;
                background: rgba(255,255,255,.08);
                overflow: hidden;
            }
            .tp9-ab-ratio-fill {
                display: block;
                width: 0;
                height: 100%;
                border-radius: inherit;
                background: linear-gradient(90deg, #00e57a, #00b862);
                transition: width .4s ease;
            }
            .tp9-ab-ratio-high .tp9-ab-ratio-fill {
                background: linear-gradient(90deg, #ffcf7a, #ff9f43);
            }
            .tp9-ab-ratio-high .tp9-ab-ratio-pct {
                color: #ffcf7a;
            }
            .tp9-toggle-row.tp9-toggle-locked {
                cursor: not-allowed;
            }
            .tp9-toggle-row.tp9-toggle-locked .tp9-switch {
                opacity: .5;
                pointer-events: none;
            }
            .tp9-toggle-row.tp9-toggle-locked .tp9-toggle-label::after {
                content: 'Adblock';
                margin-left: 6px;
                padding: 1px 5px;
                border-radius: 4px;
                background: rgba(0,229,122,.16);
                color: #00e57a;
                font-size: 9.5px;
                font-weight: 700;
                vertical-align: 1px;
            }
            .tp9-ab-stats {
                display: grid;
                grid-template-columns: repeat(3, minmax(0, 1fr));
                gap: 6px;
                margin: 7px 0 6px;
            }
            .tp9-ab-stat {
                padding: 7px 4px 6px;
                border-radius: 7px;
                background: rgba(0,0,0,.28);
                text-align: center;
                cursor: default;
            }
            .tp9-ab-value {
                display: block;
                font-size: 16px;
                font-weight: 800;
                color: #fff;
                font-variant-numeric: tabular-nums;
                white-space: nowrap;
            }
            .tp9-ab-label {
                display: block;
                margin-top: 2px;
                font-size: 9.5px;
                line-height: 1.25;
                color: #9fe8c4;
            }
            .tp9-ab-sub {
                display: block;
                margin-top: 1px;
                font-size: 9px;
                line-height: 1.25;
                color: #6fb894;
                font-variant-numeric: tabular-nums;
                white-space: nowrap;
            }
            .tp9-ab-live .tp9-sans-proxy-title {
                animation: tp9-ab-blink 1.2s ease-in-out infinite;
            }
            @keyframes tp9-ab-blink {
                50% { opacity: .55; }
            }
            @media (prefers-reduced-motion: reduce) {
                .tp9-mode-switch::before { transition: none; }
                .tp9-ab-live .tp9-sans-proxy-title { animation: none; }
            }
            .tp9-sans-proxy-card {
                padding: 9px 11px;
                border-radius: 8px;
                background:
                    linear-gradient(135deg,
                        rgba(0,229,122,.16),
                        rgba(0,229,122,.03));
                border: 1px solid rgba(0,229,122,.30);
                font-size: 11px;
                line-height: 1.45;
                color: #b9f5d8;
            }
            .tp9-sans-proxy-title {
                font-weight: 700;
                font-size: 12px;
                color: #00e57a;
                margin-bottom: 3px;
            }
            .tp9-sans-proxy-notes {
                display: flex;
                flex-direction: column;
                gap: 3px;
                margin-top: 7px;
                padding-top: 7px;
                border-top: 1px solid rgba(255,255,255,.08);
            }
            .tp9-sans-proxy-note {
                display: flex;
                align-items: center;
                gap: 6px;
                font-size: 10.5px;
                line-height: 1.35;
                color: #a9a9b0;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }
            .tp9-sans-proxy-note span {
                flex: none;
                width: 14px;
                text-align: center;
                font-size: 11px;
            }
            .tp9-proxy-warning {
                display: flex;
                align-items: flex-start;
                gap: 8px;
                margin-bottom: 8px;
                padding: 8px 10px;
                border-radius: 8px;
                background:
                    linear-gradient(135deg,
                        rgba(255,207,122,.18),
                        rgba(255,207,122,.04));
                border: 1px solid rgba(255,207,122,.32);
                color: #ffcf7a;
                font-size: 11px;
                line-height: 1.45;
            }

            .tp9-proxy-warning-icon {
                flex: 0 0 auto;
                font-size: 12px;
            }

            .tp9-empty {
                padding: 14px 8px;
                text-align: center;
                color: #6f6f7a;
                font-size: 12px;
            }

            /* Le halo suit déjà le curseur sur les lignes de proxy et
               les réglages : l'en-tête de groupe et son compteur sont
               deux surfaces cliquables de plus. */

            @media (prefers-reduced-motion: reduce) {
                .tp9-group-caret {
                    transition: none;
                }
            }

            /* =====================================================
               FINITION — typo, santé, densité
               -----------------------------------------------------
               Écrit tout en fin de feuille, comme les blocs de
               refonte précédents : à spécificité égale la dernière
               règle gagne, donc celui-ci reprend la main sans qu'il
               faille retoucher les règles d'origine.
            ===================================================== */

            /* ---- La même typo que le reste du site ----
               Le menu était en Arial alors que le dashboard, le
               bouton flottant et Twitch lui-même sont en Inter.
               Champs et listes déroulantes ne l'héritent pas seuls,
               d'où les deux sélecteurs explicites. */

            #tp9-dashboard,
            #tp9-toast {
                font-family:
                    "Inter",
                    "Roobert",
                    "Helvetica Neue",
                    Helvetica,
                    Arial,
                    sans-serif;
            }

            .tp9-add-field input,
            .tp9-select-field select {
                font-family: inherit;
            }

            /* Sans chiffres à chasse fixe, une latence qui passe de
               320 à 1180 ms élargit le nombre et fait sauter toute
               la ligne sous le curseur. */

            .tp9-status,
            .tp9-test-time,
            .tp9-proxy-count,
            .tp9-group-count,
            .tp9-hero-meta {
                font-variant-numeric: tabular-nums;
            }

            /* La pastille de droite passait devant le nom : « Twitch ·
               sans proxy » finissait en « Twitch · san… ». Elle monte
               sur la ligne de « LECTURE ACTUELLE », calée à droite :
               cette ligne-là est presque vide, et le nom garde toute
               la largeur en dessous. */

            .tp9-hero {
                position: relative;
            }

            .tp9-hero-label {
                white-space: nowrap;
            }

            .tp9-hero-meta {
                position: absolute;
                top: 7px;
                right: 10px;
                max-width: calc(100% - 140px);
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
            }

            /* ---- Le liseré dit l'état, pas la région
               (voir getProxyHealthColor) ---- */

            .tp9-proxy::before {
                background: var(--health, var(--accent));
            }

            /* ---- Le bouton dashboard reste bien visible, mais ne
               vole plus la vedette à la carte de lecture : même
               taille, même place, même violet — en contour plutôt
               qu'en aplat. ---- */

            .tp9-open-stats {
                background:
                    linear-gradient(135deg,
                        rgba(145,71,255,.18),
                        rgba(145,71,255,.05));
                background-size: auto;
                background-position: 0 0;
                border: 1px solid rgba(145,71,255,.45);
                color: #d9c2ff;
                box-shadow: none;
                transition:
                    background-color .12s ease,
                    border-color .12s ease,
                    color .12s ease,
                    box-shadow .15s ease,
                    transform .12s ease;
            }

            .tp9-open-stats:hover {
                background:
                    linear-gradient(135deg,
                        rgba(145,71,255,.34),
                        rgba(145,71,255,.12));
                background-position: 0 0;
                border-color: rgba(145,71,255,.7);
                color: #fff;
                filter: none;
                transform: var(--tp9-lift);
                box-shadow: 0 5px 18px rgba(145,71,255,.28);
            }

            .tp9-open-stats:active {
                transform: var(--tp9-press);
                box-shadow: none;
            }

            /* ---- Les blocs, affirmés ----
               Un fond à .028 sur un menu déjà translucide ne se
               voyait pratiquement pas : ils occupaient du padding
               sans rien structurer. */

            .tp9-block {
                margin-bottom: 8px;
                padding: 9px 9px 7px;
                background:
                    linear-gradient(180deg,
                        rgba(255,255,255,.065),
                        rgba(255,255,255,.022));
                border: 1px solid rgba(255,255,255,.09);
                box-shadow:
                    inset 0 1px 0 rgba(255,255,255,.05),
                    0 2px 10px rgba(0,0,0,.22);
            }

            /* ---- Densité ----
               Environ 8 px gagnés par ligne, soit une centaine sur
               treize proxys dans un menu haut de 470 px. */

            .tp9-proxy {
                padding: 6px 9px 6px 11px;
                margin-bottom: 5px;
            }

            .tp9-proxy-main {
                gap: 8px;
            }

            .tp9-proxy-avatar {
                width: 24px;
                height: 24px;
                border-radius: 8px;
                font-size: 12px;
            }

            .tp9-enabled {
                width: 14px;
                height: 14px;
            }

            .tp9-status {
                margin-top: 3px;
                padding: 1px 6px;
                font-size: 10px;
            }

            .tp9-unquarantine,
            .tp9-delete {
                width: 24px;
                height: 24px;
            }

            /* ---- Avancement de la salve de tests ---- */

            .tp9-test-progress {
                height: 2px;
                background: rgba(255,255,255,.06);
                opacity: 0;
                transition: opacity .2s ease;
            }

            .tp9-test-progress-on {
                opacity: 1;
            }

            .tp9-test-progress-fill {
                width: 0%;
                height: 100%;
                border-radius: 0 2px 2px 0;
                background:
                    linear-gradient(90deg, #bf94ff, #9147ff);
                box-shadow: 0 0 8px rgba(145,71,255,.55);
                transition: width .25s ease;
            }

            @media (prefers-reduced-motion: reduce) {
                .tp9-test-progress-fill {
                    transition: none;
                }
            }

            /* =====================================================
               MENU : DESSIN ACTUEL
               Dernière couche de la feuille : elle reprend la main sur
               les styles d'origine, plus bas dans l'historique.
            ===================================================== */

            #tp9-dashboard {
                --tg-bg: #18181b;
                --tg-surface: #1f1f23;
                --tg-raised: #26262c;
                --tg-button: #2f2f35;
                --tg-sunken: #0e0e10;
                --tg-line: #2c2c31;
                --tg-text: #efeff1;
                --tg-muted: #adadb8;
                --tg-accent: #9147ff;
                --tg-off: #3a3a40;
                width: 340px;
                height: min(520px, calc(100vh - 16px));
                max-height: none;
                box-sizing: border-box;
                color: var(--tg-text);
                background: var(--tg-bg);
                border: 1px solid #34343a;
                border-radius: 12px;
                box-shadow: 0 10px 40px rgba(0,0,0,.65);
                backdrop-filter: none;
                -webkit-backdrop-filter: none;
                font-family: Inter, Roobert, "Helvetica Neue", Arial, sans-serif;
                font-size: 13px;
                line-height: 1.3;
            }
            #tp9-dashboard.tp9-script-off {
                height: auto;
            }
            #tp9-dashboard *,
            #tp9-dashboard *::before {
                box-sizing: border-box;
            }

            /* Les halos et barres de couleur du dessin d'origine. */
            #tp9-dashboard .tp9-close::after,
            #tp9-dashboard .tp9-update-btn::after,
            #tp9-dashboard .tp9-open-stats::after,
            #tp9-dashboard .tp9-actions button::after,
            #tp9-dashboard .tp9-add-proxy::after,
            #tp9-dashboard .tp9-unquarantine::after,
            #tp9-dashboard .tp9-delete::after,
            #tp9-dashboard .tp9-add-form-actions button::after,
            #tp9-dashboard .tp9-proxy::after,
            #tp9-dashboard .tp9-toggle-row::after,
            #tp9-dashboard .tp9-group-head::after,
            #tp9-dashboard .tp9-group-count::after,
            #tp9-dashboard .tp9-proxy::before,
            #tp9-dashboard .tp9-section-title::before {
                display: none;
            }

            /* En-tête */
            #tp9-dashboard .tp9-header {
                position: relative;
                flex: none;
                height: 48px;
                padding: 0 8px 0 12px;
                gap: 8px;
                background: none;
                border-bottom: 1px solid var(--tg-line);
            }
            #tp9-dashboard .tp9-brand {
                flex: 1;
                min-width: 0;
                gap: 8px;
            }
            #tp9-dashboard .tp9-brand-icon {
                flex: none;
                width: 26px;
                height: 26px;
                display: flex;
                align-items: center;
                justify-content: center;
                border-radius: 7px;
                background: var(--tg-accent);
                box-shadow: none;
                color: #fff;
            }
            #tp9-dashboard .tp9-title {
                display: flex;
                align-items: baseline;
                gap: 6px;
                margin: 0;
                color: var(--tg-text);
                font-size: 14px;
                font-weight: 600;
                white-space: nowrap;
            }
            #tp9-dashboard .tp9-version {
                margin: 0;
                padding: 0;
                border: 0;
                background: none;
                color: var(--tg-muted);
                font-size: 11px;
                font-weight: 400;
            }
            .tp9-header-actions {
                flex: none;
                display: flex;
                align-items: center;
            }
            #tp9-dashboard .tp9-icon-btn {
                flex: none;
                width: 32px;
                height: 32px;
                min-width: 0;
                margin: 0;
                padding: 0;
                display: flex;
                align-items: center;
                justify-content: center;
                border: 0;
                border-radius: 6px;
                background: transparent;
                box-shadow: none;
                color: var(--tg-muted);
                cursor: pointer;
                transform: none;
                transition: background-color .12s ease, color .12s ease;
            }
            #tp9-dashboard .tp9-icon-btn:hover {
                background: var(--tg-raised);
                color: var(--tg-text);
                box-shadow: none;
                transform: none;
            }
            #tp9-dashboard .tp9-icon-btn:active {
                background: var(--tg-button);
                transform: none;
            }
            #tp9-dashboard .tp9-icon-btn:focus-visible,
            #tp9-dashboard .tp9-mode-btn:focus-visible,
            #tp9-dashboard .tp9-lang-btn:focus-visible,
            #tp9-dashboard .tp9-update-more:focus-visible {
                outline: 2px solid #fff;
                outline-offset: 1px;
            }
            #tp9-dashboard .tp9-settings-back {
                display: none;
                margin-left: -4px;
                color: var(--tg-text);
            }
            .tp9-screen-title {
                display: none;
                flex: 1;
                min-width: 0;
                font-size: 14px;
                font-weight: 600;
            }
            #tp9-dashboard.tp9-on-sub .tp9-settings-back {
                display: flex;
            }
            #tp9-dashboard.tp9-on-sub .tp9-screen-title {
                display: block;
            }
            #tp9-dashboard.tp9-on-sub .tp9-brand,
            #tp9-dashboard.tp9-on-sub .tp9-open-stats,
            #tp9-dashboard.tp9-on-sub .tp9-open-settings {
                display: none !important;
            }
            #tp9-dashboard .tp9-test-progress {
                position: absolute;
                left: 0;
                right: 0;
                top: 47px;
                z-index: 2;
                height: 2px;
                margin: 0;
                background: none;
            }
            #tp9-dashboard .tp9-test-progress-fill {
                background: var(--tg-accent);
                box-shadow: none;
            }

            /* Écrans */
            #tp9-dashboard .tp9-content {
                display: flex;
                flex-direction: column;
                height: calc(100% - 48px);
                max-height: none;
                padding: 0;
                overflow: hidden;
            }
            #tp9-dashboard.tp9-script-off .tp9-content {
                height: auto;
                max-height: min(470px, calc(100vh - 66px));
            }
            #tp9-dashboard .tp9-screen {
                flex: 1;
                min-height: 0;
                display: flex;
                flex-direction: column;
            }
            #tp9-dashboard .tp9-screen-main {
                overflow-y: auto;
                scrollbar-width: none;
            }
            #tp9-dashboard .tp9-screen-settings {
                display: block;
                padding: 4px 14px 14px;
                overflow-y: auto;
                scrollbar-width: thin;
                scrollbar-color: var(--tg-off) transparent;
            }

            /* Encarts mise à jour et sauvegarde */
            #tp9-dashboard .tp9-update-banner,
            #tp9-dashboard .tp9-backup-banner {
                flex: none;
                min-height: 48px;
                margin: 10px 12px 0;
                padding: 6px 8px 6px 12px;
                align-items: center;
                gap: 10px;
                border: 0;
                border-radius: 8px;
                background: #2a2140;
                box-shadow: none;
            }
            #tp9-dashboard .tp9-update-text {
                flex: 1;
                min-width: 0;
            }
            #tp9-dashboard .tp9-update-title,
            #tp9-dashboard .tp9-update-version {
                margin: 0;
                color: var(--tg-text);
                font-size: 13px;
                font-weight: 600;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }
            #tp9-dashboard .tp9-backup-banner .tp9-update-version {
                margin-top: 1px;
                color: #cdb4ff;
                font-size: 12px;
                font-weight: 400;
            }
            #tp9-dashboard .tp9-update-more {
                margin: 1px 0 0;
                padding: 0;
                border: 0;
                background: none;
                color: #cdb4ff;
                font-family: inherit;
                font-size: 12px;
                text-decoration: underline;
                cursor: pointer;
            }
            #tp9-dashboard .tp9-update-btn,
            #tp9-dashboard .tp9-backup-banner .tp9-update-btn {
                flex: none;
                height: 30px;
                margin: 0;
                padding: 0 10px;
                border: 0;
                border-radius: 6px;
                background: var(--tg-accent);
                box-shadow: none;
                color: #fff;
                font-family: inherit;
                font-size: 12.5px;
                font-weight: 600;
                transform: none;
            }
            #tp9-dashboard .tp9-update-btn:hover,
            #tp9-dashboard .tp9-backup-banner .tp9-update-btn:hover {
                background: #a970ff;
                box-shadow: none;
                transform: none;
            }

            /* État de la lecture */
            #tp9-dashboard .tp9-hero,
            #tp9-dashboard.tp9-script-off .tp9-hero {
                flex: none;
                display: flex;
                height: 48px;
                margin: 10px 12px 0;
                padding: 0 12px;
                align-items: center;
                gap: 10px;
                border: 0;
                border-radius: 8px;
                background: var(--tg-surface);
                box-shadow: none;
            }
            #tp9-dashboard .tp9-hero-dot {
                flex: none;
                width: 8px;
                height: 8px;
                border-radius: 50%;
                background: #7a7a85;
                box-shadow: none;
                animation: none;
            }
            #tp9-dashboard .tp9-hero-live .tp9-hero-dot,
            #tp9-dashboard .tp9-hero-direct .tp9-hero-dot {
                background: #3bd671;
                box-shadow: none;
                animation: none;
            }
            #tp9-dashboard .tp9-hero-direct .tp9-hero-dot {
                background: #ffb020;
            }
            #tp9-dashboard .tp9-hero-text {
                flex: 1;
                min-width: 0;
            }
            #tp9-dashboard .tp9-hero-value,
            #tp9-dashboard .tp9-hero-idle .tp9-hero-value {
                color: var(--tg-text);
                font-size: 13px;
                font-weight: 600;
                font-style: normal;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }
            .tp9-hero-sub {
                margin-top: 2px;
                color: var(--tg-muted);
                font-size: 12px;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }
            .tp9-hero-sub:empty {
                display: none;
            }
            #tp9-dashboard .tp9-hero.tp9-hero-vaft403 {
                height: auto;
                min-height: 48px;
                padding: 9px 12px;
                align-items: flex-start;
                border: 1px solid rgba(255, 207, 122, 0.28);
                background: rgba(255, 207, 122, 0.08);
            }
            #tp9-dashboard .tp9-hero.tp9-hero-vaft403 .tp9-hero-dot {
                margin-top: 5px;
                background: #ffcf7a;
                box-shadow: 0 0 6px rgba(255, 207, 122, 0.55);
            }
            #tp9-dashboard .tp9-hero.tp9-hero-vaft403 .tp9-hero-value {
                color: #ffe3b0;
                white-space: normal;
                line-height: 1.3;
            }
            #tp9-dashboard .tp9-hero.tp9-hero-vaft403 .tp9-hero-sub {
                margin-top: 4px;
                color: #d6d0e5;
                font-size: 11.2px;
                line-height: 1.35;
                white-space: normal;
                overflow: visible;
                text-overflow: clip;
            }
            #tp9-dashboard .tp9-hero.tp9-hero-vaft403 .tp9-hero-meta {
                margin-top: 1px;
            }
            #tp9-dashboard .tp9-hero-meta,
            #tp9-dashboard .tp9-hero-live .tp9-hero-meta,
            #tp9-dashboard .tp9-hero-direct .tp9-hero-meta {
                position: static;
                flex: none;
                margin: 0;
                padding: 0;
                border: 0;
                background: none;
                color: var(--tg-text);
                font-size: 12px;
                font-weight: 600;
                font-variant-numeric: tabular-nums;
            }

            /* Modes */
            #tp9-dashboard .tp9-block {
                margin: 0;
                padding: 0;
                border: 0;
                border-radius: 0;
                background: none;
                box-shadow: none;
            }
            #tp9-dashboard .tp9-mode-block {
                flex: none;
                padding: 8px 12px 0;
            }
            #tp9-dashboard .tp9-mode-switch {
                height: 40px;
                padding: 3px;
                gap: 0;
                border: 0;
                border-radius: 8px;
                background: var(--tg-sunken);
            }
            #tp9-dashboard .tp9-mode-switch::before,
            #tp9-dashboard .tp9-mode-switch.tp9-mode-adblock::before,
            #tp9-dashboard .tp9-mode-switch.tp9-mode-off::before {
                border-radius: 6px;
                background: var(--tg-accent);
                box-shadow: none;
            }
            #tp9-dashboard .tp9-mode-btn {
                display: flex;
                align-items: center;
                justify-content: center;
                gap: 5px;
                min-width: 0;
                padding: 0;
                color: var(--tg-muted);
                font-size: 12.5px;
                font-weight: 600;
                white-space: nowrap;
            }
            #tp9-dashboard .tp9-mode-btn:hover:not(.tp9-mode-active) {
                color: var(--tg-text);
            }
            #tp9-dashboard .tp9-mode-btn.tp9-mode-active {
                color: #fff;
            }

            /* Sélecteur 3 modes Adblock (Swap / Swap+ / VOD) */
            #tp9-dashboard .tp9-ab-modes {
                display: flex;
                flex-direction: column;
                gap: 6px;
                margin-top: 8px;
            }
            #tp9-dashboard .tp9-ab-mode-card {
                display: flex;
                align-items: center;
                gap: 10px;
                width: 100%;
                padding: 8px 10px;
                border-radius: 10px;
                border: 1px solid rgba(255, 255, 255, 0.08);
                background: rgba(255, 255, 255, 0.025);
                color: var(--tg-text);
                text-align: left;
                cursor: pointer;
                transition: background .14s ease, border-color .14s ease;
            }
            #tp9-dashboard .tp9-ab-mode-card:hover {
                background: rgba(255, 255, 255, 0.055);
                border-color: rgba(145, 71, 255, 0.4);
            }
            #tp9-dashboard .tp9-ab-mode-card.tp9-ab-mode-active {
                background: rgba(145, 71, 255, 0.14);
                border-color: rgba(145, 71, 255, 0.72);
            }
            #tp9-dashboard .tp9-ab-mode-icon {
                flex: none;
                display: inline-flex;
            }
            #tp9-dashboard .tp9-ab-mode-body {
                flex: 1;
                min-width: 0;
                display: flex;
                flex-direction: column;
                gap: 2px;
            }
            #tp9-dashboard .tp9-ab-mode-title {
                font-size: 12.5px;
                font-weight: 700;
                color: var(--tg-text);
                line-height: 1.25;
            }
            #tp9-dashboard .tp9-ab-mode-desc {
                font-size: 11px;
                color: var(--tg-muted);
                line-height: 1.35;
                white-space: normal;
            }
            #tp9-dashboard .tp9-ab-mode-card.tp9-ab-mode-active .tp9-ab-mode-desc {
                color: #cfcfe0;
            }
            #tp9-dashboard .tp9-ab-radio {
                flex: none;
                width: 16px;
                height: 16px;
                border-radius: 50%;
                border: 2px solid rgba(255, 255, 255, 0.28);
                position: relative;
                transition: border-color .14s ease, background .14s ease;
            }
            #tp9-dashboard .tp9-ab-mode-card.tp9-ab-mode-active .tp9-ab-radio {
                border-color: #a970ff;
                background: #9147ff;
                box-shadow: inset 0 0 0 3px #18181f;
            }

            /* Interrupteurs */
            #tp9-dashboard .tp9-toggle-row {
                min-height: 36px;
                margin: 0;
                padding: 0 2px;
                gap: 10px;
                border: 0;
                border-radius: 0;
                background: none;
                box-shadow: none;
                transform: none;
            }
            #tp9-dashboard .tp9-toggle-row:hover {
                background: none;
                box-shadow: none;
                transform: none;
            }
            #tp9-dashboard .tp9-toggle-label {
                min-width: 0;
                gap: 0;
                color: var(--tg-text);
                font-size: 13px;
                font-weight: 400;
            }
            #tp9-dashboard .tp9-proxy-ads-row {
                margin-top: 2px;
                min-height: 38px;
            }
            #tp9-dashboard .tp9-switch {
                display: inline-block;
                position: relative;
                flex: none;
                width: 34px;
                height: 20px;
                cursor: pointer;
            }
            #tp9-dashboard .tp9-switch-track {
                border: 0;
                border-radius: 10px;
                background: var(--tg-off);
                box-shadow: none;
            }
            #tp9-dashboard .tp9-switch-track::before {
                top: 2px;
                left: 2px;
                width: 16px;
                height: 16px;
                background: #fff;
                box-shadow: none;
            }
            #tp9-dashboard .tp9-switch input:checked + .tp9-switch-track {
                background: var(--tg-accent);
                box-shadow: none;
            }
            #tp9-dashboard .tp9-switch input:checked + .tp9-switch-track::before {
                transform: translateX(14px);
            }

            /* Bloc Adblock */
            #tp9-dashboard .tp9-sans-proxy-card,
            #tp9-dashboard .tp9-mode-block .tp9-sans-proxy-card {
                margin: 8px -12px 0;
                padding: 12px 12px 12px;
                border: 0;
                border-top: 1px solid var(--tg-line);
                border-radius: 0;
                background: none;
                box-shadow: none;
            }
            #tp9-dashboard .tp9-sans-proxy-title {
                display: none;
            }
            #tp9-dashboard .tp9-ab-live .tp9-sans-proxy-title {
                display: block;
                margin: 0 0 8px;
                color: var(--tg-text);
                font-size: 13px;
                font-weight: 600;
            }
            #tp9-dashboard .tp9-ab-stats {
                gap: 6px;
                margin: 0;
            }
            #tp9-dashboard .tp9-ab-stat {
                padding: 9px 4px;
                border: 0;
                border-radius: 8px;
                background: var(--tg-surface);
                box-shadow: none;
            }
            #tp9-dashboard .tp9-ab-value {
                color: var(--tg-text);
                font-size: 17px;
                font-weight: 700;
                font-variant-numeric: tabular-nums;
                white-space: nowrap;
            }
            #tp9-dashboard .tp9-ab-label,
            #tp9-dashboard .tp9-ab-sub {
                color: var(--tg-muted);
                font-size: 11.5px;
                text-transform: none;
                letter-spacing: 0;
            }
            #tp9-dashboard .tp9-ab-ratio {
                margin: 8px 0 0;
                padding: 10px 12px;
                border: 0;
                border-radius: 8px;
                background: var(--tg-surface);
            }
            #tp9-dashboard .tp9-ab-ratio-text {
                color: var(--tg-text);
                font-size: 12.5px;
            }
            #tp9-dashboard .tp9-ab-ratio-text b {
                color: var(--tg-text);
                font-weight: 600;
            }
            #tp9-dashboard .tp9-ab-ratio-pct {
                color: var(--tg-text);
                font-size: 13px;
                font-weight: 600;
            }
            #tp9-dashboard .tp9-ab-ratio-medal {
                display: none;
            }
            #tp9-dashboard .tp9-ab-ratio-bar {
                height: 5px;
                margin-top: 8px;
                border-radius: 3px;
                background: var(--tg-sunken);
            }
            #tp9-dashboard .tp9-ab-ratio-fill,
            #tp9-dashboard .tp9-ab-ratio-high .tp9-ab-ratio-fill {
                border-radius: 3px;
                background: var(--tg-accent);
            }
            #tp9-dashboard .tp9-ab-ratio-high .tp9-ab-ratio-pct {
                color: #ffb020;
            }
            #tp9-dashboard .tp9-ab-ratio-note {
                margin-top: 6px;
                color: var(--tg-muted);
                font-size: 12px;
            }
            #tp9-dashboard .tp9-sans-proxy-notes {
                margin: 8px 0 0;
                padding: 0 2px;
                gap: 3px;
                border: 0;
            }
            #tp9-dashboard .tp9-sans-proxy-note {
                color: var(--tg-muted);
                font-size: 12px;
                white-space: normal;
                overflow: visible;
                text-overflow: clip;
                line-height: 1.4;
            }

            /* Déblocage VOD sub-only : retire le bandeau verrouillé des miniatures */
            body.tp9-vod-sub-bypass .video-preview-card-restriction {
                display: none !important;
            }

            /* Repères audio DMCA (vert = récupéré, rouge = resté muet) sur les barres VOD */
            .tp9-vod-audio-markers {
                position: absolute;
                left: 0;
                right: 0;
                top: 50%;
                height: 5px;
                transform: translateY(-50%);
                pointer-events: none;
                z-index: 6;
                border-radius: 3px;
                overflow: hidden;
            }
            .tp9-vod-audio-seg {
                position: absolute;
                top: 0;
                bottom: 0;
                border-radius: 2px;
                pointer-events: none;
            }
            .tp9-vod-audio-seg-recovered {
                background: #00e57a;
                box-shadow: 0 0 6px rgba(0, 229, 122, 0.55);
                z-index: 2;
            }
            .tp9-vod-audio-seg-muted {
                background: #ff4d4f;
                box-shadow: 0 0 5px rgba(255, 77, 79, 0.45);
                z-index: 1;
            }
            .tp9-vod-audio-pill {
                display: inline-flex;
                align-items: center;
                gap: 4px;
                height: 22px;
                padding: 0 7px;
                margin-left: 4px;
                border-radius: 999px;
                font-size: 11px;
                font-weight: 700;
                line-height: 1;
                letter-spacing: 0.01em;
                white-space: nowrap;
                user-select: none;
                cursor: default;
                border: 1px solid transparent;
            }
            .tp9-vod-audio-pill.tp9-vod-audio-pill-ok {
                color: #00e57a;
                background: rgba(0, 229, 122, 0.14);
                border-color: rgba(0, 229, 122, 0.35);
            }
            .tp9-vod-audio-pill.tp9-vod-audio-pill-muted {
                color: #ff6b6d;
                background: rgba(255, 77, 79, 0.14);
                border-color: rgba(255, 77, 79, 0.35);
            }
            .tp9-vod-audio-pill.tp9-vod-audio-pill-mixed {
                color: #e8fff3;
                background: linear-gradient(90deg, rgba(0, 229, 122, 0.22), rgba(255, 77, 79, 0.22));
                border-color: rgba(0, 229, 122, 0.35);
            }
            .tp9dvr-audio-markers {
                position: absolute;
                left: 0;
                right: 0;
                top: 50%;
                height: 5px;
                transform: translateY(-50%);
                pointer-events: none;
                z-index: 3;
            }

            /* Miniatures de prévisualisation au survol de la timeline DVR (façon XtraPlus) */
            .tp9dvr-preview {
                position: absolute;
                bottom: calc(100% + 10px);
                left: 0;
                transform: translateX(-50%);
                display: none;
                flex-direction: column;
                align-items: center;
                gap: 6px;
                pointer-events: none;
                z-index: 30;
            }
            .tp9dvr-preview.tp9dvr-preview-on {
                display: flex;
            }
            .tp9dvr-preview-frame {
                position: relative;
                width: 208px;
                height: 117px;
                border-radius: 7px;
                background-color: #0b0b10;
                background-repeat: no-repeat;
                border: 2px solid rgba(255, 255, 255, 0.9);
                box-shadow: 0 8px 24px rgba(0, 0, 0, 0.72);
                overflow: hidden;
                display: none;
            }
            .tp9dvr-preview-frame.tp9dvr-preview-has-media {
                display: block;
            }
            .tp9dvr-preview-video {
                position: absolute;
                inset: 0;
                width: 100%;
                height: 100%;
                object-fit: cover;
                background: #000;
                display: none;
            }
            .tp9dvr-preview-frame.tp9dvr-preview-video-on .tp9dvr-preview-video {
                display: block;
            }
            .tp9dvr-preview-pill {
                display: inline-flex;
                align-items: center;
                gap: 6px;
                padding: 4px 10px;
                border-radius: 999px;
                background: rgba(16, 16, 24, 0.93);
                border: 1px solid rgba(255, 255, 255, 0.24);
                box-shadow: 0 4px 14px rgba(0, 0, 0, 0.55);
                color: #ffffff;
                font: 700 12px/1.15 Inter, Roobert, "Helvetica Neue", Arial, sans-serif;
                font-variant-numeric: tabular-nums;
                white-space: nowrap;
            }
            .tp9dvr-preview-delta {
                color: #c7a2ff;
            }
            .tp9dvr-preview-sep {
                color: rgba(255, 255, 255, 0.42);
                font-weight: 500;
            }
            .tp9dvr-preview-clock {
                color: rgba(255, 255, 255, 0.88);
                font-weight: 600;
            }

            /* Mode désactivé */
            #tp9-dashboard .tp9-off-card {
                margin: 12px -12px 0;
                padding: 16px 24px 20px;
                border: 0;
                border-top: 1px solid var(--tg-line);
                border-radius: 0;
                background: none;
                text-align: center;
            }
            #tp9-dashboard .tp9-off-title {
                margin: 0 0 8px;
                color: var(--tg-text);
                font-size: 14px;
                font-weight: 600;
            }
            #tp9-dashboard .tp9-off-text {
                color: var(--tg-muted);
                font-size: 12.5px;
                line-height: 1.5;
            }

            /* Proxys */
            #tp9-dashboard .tp9-proxy-block {
                flex: 1;
                min-height: 0;
                display: flex;
                flex-direction: column;
                margin-top: 4px;
                border-top: 1px solid var(--tg-line);
            }
            .tp9-proxy-head {
                flex: none;
                height: 38px;
                padding: 0 8px 0 14px;
                display: flex;
                align-items: center;
                gap: 2px;
            }
            .tp9-proxy-heading {
                flex: 1;
                min-width: 0;
                display: flex;
                align-items: baseline;
                gap: 6px;
                white-space: nowrap;
            }
            .tp9-proxy-heading-name {
                font-size: 13px;
                font-weight: 600;
            }
            #tp9-dashboard .tp9-proxy-count {
                margin: 0;
                padding: 0;
                border: 0;
                background: none;
                color: var(--tg-muted);
                font-size: 12px;
                font-weight: 400;
                font-variant-numeric: tabular-nums;
                letter-spacing: 0;
            }
            #tp9-dashboard .tp9-proxy-head .tp9-icon-btn {
                width: 28px;
                height: 28px;
            }
            #tp9-dashboard .tp9-proxy-search {
                display: none;
                flex: 1;
                min-width: 0;
                width: auto;
                height: 28px;
                margin: 0 2px 0 -4px;
                padding: 0 8px;
                border: 1px solid var(--tg-off);
                border-radius: 6px;
                outline: none;
                background: var(--tg-sunken);
                box-shadow: none;
                color: var(--tg-text);
                font-family: inherit;
                font-size: 12.5px;
            }
            #tp9-dashboard .tp9-proxy-search:focus {
                border-color: var(--tg-accent);
                box-shadow: none;
            }
            #tp9-dashboard .tp9-proxy-search::placeholder {
                color: var(--tg-muted);
            }
            .tp9-proxy-head.tp9-searching .tp9-proxy-heading {
                display: none;
            }
            #tp9-dashboard .tp9-proxy-head.tp9-searching .tp9-proxy-search {
                display: block;
            }
            #tp9-dashboard .tp9-proxy-warning {
                flex: none;
                margin: 0 12px 6px;
                padding: 6px 10px;
                border: 0;
                border-radius: 6px;
                background: #3a2a12;
                box-shadow: none;
                color: #ffd28a;
                font-size: 12px;
            }
            #tp9-dashboard .tp9-proxy-warning-icon {
                display: none;
            }
            .tp9-proxy-scroll {
                flex: 1;
                min-height: 60px;
                padding: 0 12px;
                overflow-y: auto;
                scrollbar-width: thin;
                scrollbar-color: var(--tg-off) transparent;
            }
            #tp9-dashboard .tp9-group {
                margin: 0;
                border: 0;
                background: none;
            }
            #tp9-dashboard .tp9-group-head {
                height: 30px;
                margin: 0;
                padding: 0 2px;
                gap: 6px;
                border: 0;
                border-radius: 0;
                background: none;
                box-shadow: none;
            }
            #tp9-dashboard .tp9-group-head:hover {
                background: none;
            }
            #tp9-dashboard .tp9-group-caret {
                flex: none;
                width: 13px;
                height: 13px;
                display: flex;
                color: var(--tg-muted);
                font-size: 0;
            }
            #tp9-dashboard .tp9-group-name {
                color: var(--tg-text);
                font-size: 12.5px;
                font-weight: 500;
                letter-spacing: 0;
                text-transform: none;
            }
            #tp9-dashboard .tp9-group-count {
                height: 22px;
                padding: 0 7px;
                border: 0;
                border-radius: 11px;
                background: var(--tg-raised);
                box-shadow: none;
                color: var(--tg-muted);
                font-size: 11.5px;
                font-weight: 400;
            }
            #tp9-dashboard .tp9-group-count:hover {
                background: var(--tg-button);
                color: var(--tg-text);
            }
            #tp9-dashboard .tp9-group-body {
                margin: 0;
                padding: 0;
                border: 0;
            }
            #tp9-dashboard .tp9-proxy {
                position: relative;
                min-height: 32px;
                margin: 0;
                padding: 0 2px 0 21px;
                border: 0;
                border-radius: 0;
                background: none;
                box-shadow: none;
                transform: none;
            }
            #tp9-dashboard .tp9-proxy:hover {
                background: none;
                box-shadow: none;
                transform: none;
            }
            #tp9-dashboard .tp9-proxy-disabled {
                opacity: .6;
            }
            #tp9-dashboard .tp9-proxy-main {
                display: flex;
                align-items: center;
                gap: 8px;
                width: 100%;
                min-height: 32px;
                padding: 0;
                cursor: pointer;
            }
            #tp9-dashboard .tp9-enabled {
                flex: none;
                width: 14px;
                height: 14px;
                margin: 0;
                accent-color: var(--tg-accent);
                cursor: pointer;
            }
            .tp9-proxy-dot {
                flex: none;
                width: 7px;
                height: 7px;
                border-radius: 50%;
                background: #7a7a85;
            }
            .tp9-proxy-ok .tp9-proxy-dot {
                background: #3bd671;
            }
            .tp9-proxy-error .tp9-proxy-dot {
                background: #ff6b6b;
            }
            #tp9-dashboard .tp9-proxy-quarantined .tp9-proxy-dot {
                background: #ffb020;
            }
            #tp9-dashboard .tp9-proxy-info {
                flex: 1;
                min-width: 0;
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 8px;
            }
            #tp9-dashboard .tp9-proxy-name {
                flex: 1;
                min-width: 0;
                display: flex;
                align-items: center;
                gap: 4px;
                margin: 0;
                color: var(--tg-text);
                font-size: 13px;
                font-weight: 400;
            }
            .tp9-proxy-name-text {
                min-width: 0;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }
            #tp9-dashboard .tp9-custom {
                flex: none;
                margin: 0;
                padding: 0 4px;
                border: 0;
                border-radius: 4px;
                background: var(--tg-raised);
                color: var(--tg-muted);
                font-size: 10.5px;
                font-weight: 600;
            }
            #tp9-dashboard .tp9-status,
            #tp9-dashboard .tp9-status-ok,
            #tp9-dashboard .tp9-status-error,
            #tp9-dashboard .tp9-status-never,
            #tp9-dashboard .tp9-status-quarantine {
                flex: none;
                margin: 0;
                padding: 0;
                border: 0;
                border-radius: 0;
                background: none;
                box-shadow: none;
                color: var(--tg-muted);
                font-size: 12px;
                font-weight: 400;
                font-variant-numeric: tabular-nums;
                white-space: nowrap;
            }
            #tp9-dashboard .tp9-proxy-current .tp9-status {
                color: #bf94ff;
            }
            #tp9-dashboard .tp9-proxy-current .tp9-status::before {
                content: attr(data-current);
            }
            #tp9-dashboard .tp9-move {
                position: absolute;
                top: 3px;
                right: 0;
                display: none;
                gap: 2px;
                margin: 0;
                padding-left: 6px;
                background: var(--tg-bg);
            }
            #tp9-dashboard .tp9-proxy:hover .tp9-move,
            #tp9-dashboard .tp9-proxy:focus-within .tp9-move {
                display: flex;
            }
            #tp9-dashboard .tp9-move button {
                width: 26px;
                height: 26px;
                min-width: 0;
                margin: 0;
                padding: 0;
                display: flex;
                align-items: center;
                justify-content: center;
                border: 0;
                border-radius: 6px;
                background: var(--tg-raised);
                box-shadow: none;
                color: var(--tg-text);
                transform: none;
            }
            #tp9-dashboard .tp9-move button:hover {
                background: var(--tg-button);
                box-shadow: none;
                transform: none;
            }
            #tp9-dashboard .tp9-move button:disabled {
                opacity: .4;
            }
            #tp9-dashboard .tp9-empty {
                padding: 16px 0;
                color: var(--tg-muted);
                font-size: 12.5px;
                text-align: center;
            }

            /* Boutons du bas */
            #tp9-dashboard .tp9-main-actions {
                flex: none;
                margin: 0;
                padding: 8px 12px;
                border-top: 1px solid var(--tg-line);
            }
            #tp9-dashboard .tp9-actions button {
                display: flex;
                align-items: center;
                justify-content: center;
                gap: 7px;
                height: 36px;
                margin: 0;
                padding: 0;
                border: 0;
                border-radius: 8px;
                background: var(--tg-button);
                box-shadow: none;
                color: var(--tg-text);
                font-family: inherit;
                font-size: 13px;
                font-weight: 600;
                transform: none;
            }
            #tp9-dashboard .tp9-actions button:hover {
                background: #3a3a42;
                box-shadow: none;
                transform: none;
            }
            #tp9-dashboard .tp9-actions button:active {
                background: var(--tg-raised);
                transform: none;
            }
            #tp9-dashboard .tp9-test {
                width: 100%;
                border: 0 !important;
                background: var(--tg-button) !important;
                box-shadow: none;
                color: var(--tg-text) !important;
            }
            #tp9-dashboard .tp9-actions button:disabled {
                opacity: 1;
                color: var(--tg-muted) !important;
                cursor: default;
            }
            #tp9-dashboard .tp9-test:hover {
                background: #3a3a42 !important;
                box-shadow: none;
            }
            #tp9-dashboard .tp9-btn-icon {
                display: inline-flex;
                margin: 0;
            }
            #tp9-dashboard .tp9-spin {
                width: 13px;
                height: 13px;
                border: 2px solid rgba(255,255,255,.3);
                border-top-color: #fff;
                border-radius: 50%;
                font-size: 0;
            }

            /* Ajout d'un proxy */
            /* Le formulaire couvre le menu sous l'en-tête : dans la
               liste, il n'aurait que quelques lignes de hauteur. */
            #tp9-dashboard .tp9-add-container {
                margin: 0;
            }
            #tp9-dashboard .tp9-add-container:not(:empty) {
                position: absolute;
                left: 0;
                right: 0;
                top: 48px;
                bottom: 0;
                z-index: 3;
                padding: 12px;
                overflow-y: auto;
                background: var(--tg-bg);
                scrollbar-width: thin;
                scrollbar-color: var(--tg-off) transparent;
            }
            #tp9-dashboard .tp9-add-form {
                margin: 0;
                padding: 0;
                border: 0;
                border-radius: 0;
                background: none;
                box-shadow: none;
            }
            #tp9-dashboard .tp9-add-form-header {
                margin: 0 0 8px;
            }
            #tp9-dashboard .tp9-add-form-title {
                color: var(--tg-text);
                font-size: 13px;
                font-weight: 600;
                letter-spacing: 0;
                text-transform: none;
            }
            #tp9-dashboard .tp9-add-field label {
                color: var(--tg-muted);
                font-size: 12px;
                font-weight: 600;
                letter-spacing: 0;
                text-transform: none;
            }
            #tp9-dashboard .tp9-add-field input {
                border: 1px solid var(--tg-off);
                border-radius: 6px;
                background: var(--tg-sunken);
                box-shadow: none;
                color: var(--tg-text);
                font-family: inherit;
            }
            #tp9-dashboard .tp9-add-form-actions button {
                height: 30px;
                padding: 0 10px;
                border: 0;
                border-radius: 6px;
                background: var(--tg-button);
                box-shadow: none;
                color: var(--tg-text);
                font-family: inherit;
                font-weight: 600;
                transform: none;
            }
            #tp9-dashboard .tp9-add-form-actions .tp9-confirm-add {
                background: var(--tg-accent);
                color: #fff;
            }

            /* Réglages */
            #tp9-dashboard .tp9-screen-settings .tp9-block {
                margin: 0;
            }
            #tp9-dashboard .tp9-section-title,
            #tp9-dashboard .tp9-block .tp9-section-title {
                display: block;
                margin: 14px 0 2px;
                padding: 0;
                color: var(--tg-muted);
                font-size: 12px;
                font-weight: 600;
                letter-spacing: 0;
                text-transform: none;
            }
            #tp9-dashboard .tp9-settings-list {
                display: block;
                margin: 0;
            }
            #tp9-dashboard .tp9-screen-settings .tp9-toggle-row,
            #tp9-dashboard .tp9-select-field,
            #tp9-dashboard .tp9-lang-row {
                min-height: 34px;
            }
            #tp9-dashboard .tp9-toggle-row.tp9-toggle-locked .tp9-toggle-label::after {
                background: #2a2140;
                color: #cdb4ff;
                font-size: 11px;
                font-weight: 500;
            }
            #tp9-dashboard .tp9-select-grid {
                display: block;
                margin: 0;
            }
            #tp9-dashboard .tp9-select-field {
                display: flex;
                flex-direction: row;
                align-items: center;
                justify-content: space-between;
                gap: 10px;
                min-height: 36px;
                margin: 0;
                padding: 0 2px;
            }
            #tp9-dashboard .tp9-select-label {
                margin: 0;
                color: var(--tg-text);
                font-size: 13px;
                font-weight: 400;
                letter-spacing: 0;
                text-transform: none;
            }
            #tp9-dashboard .tp9-select-field select {
                flex: none;
                width: 92px;
                height: 28px;
                padding: 0 6px;
                border: 0;
                border-radius: 6px;
                background: var(--tg-raised);
                box-shadow: none;
                color: var(--tg-text);
                color-scheme: dark;
                font-family: inherit;
                font-size: 12.5px;
            }
            #tp9-dashboard .tp9-lang-row {
                display: flex !important;
                align-items: center !important;
                justify-content: space-between !important;
                gap: 10px !important;
                min-height: 36px !important;
                padding: 6px 2px !important;
                font-size: 12.5px !important;
            }
            #tp9-dashboard .tp9-lang-seg {
                flex: none;
                display: inline-flex;
                align-items: center;
                gap: 3px;
                padding: 3px;
                border-radius: 8px;
                background: rgba(0, 0, 0, 0.38);
                border: 1px solid rgba(255, 255, 255, 0.08);
            }
            #tp9-dashboard .tp9-lang-btn {
                display: inline-flex !important;
                align-items: center !important;
                justify-content: center !important;
                gap: 5px !important;
                min-width: 48px !important;
                height: 24px !important;
                margin: 0 !important;
                padding: 0 9px !important;
                border: 0 !important;
                border-radius: 6px !important;
                background: transparent !important;
                color: #9e9eae !important;
                font-family: inherit !important;
                font-size: 11.5px !important;
                font-weight: 700 !important;
                line-height: 1 !important;
                text-align: center !important;
                opacity: 0.78 !important;
                filter: none !important;
                box-shadow: none !important;
                cursor: pointer !important;
                transition: background .15s ease, color .15s ease, opacity .15s ease, box-shadow .15s ease !important;
            }
            #tp9-dashboard .tp9-lang-btn svg {
                width: 14px !important;
                height: 10px !important;
                border-radius: 2px !important;
                flex: none !important;
                box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.35);
            }
            #tp9-dashboard .tp9-lang-btn:hover {
                opacity: 1 !important;
                color: #efeff1 !important;
                background: rgba(255, 255, 255, 0.06) !important;
            }
            #tp9-dashboard .tp9-lang-btn.tp9-lang-on {
                opacity: 1 !important;
                background: linear-gradient(135deg, #9147ff, #772ce8) !important;
                color: #fff !important;
                box-shadow: 0 2px 8px rgba(145, 71, 255, 0.38) !important;
            }
            #tp9-dashboard .tp9-data-actions {
                display: grid;
                grid-template-columns: repeat(3, minmax(0, 1fr));
                gap: 6px;
                margin: 8px 0 0;
                padding: 0;
            }
            #tp9-dashboard .tp9-data-actions button {
                height: 34px;
                font-size: 12.5px;
            }
            #tp9-dashboard .tp9-data-actions .tp9-reset {
                color: #ff8a8a;
            }
            #tp9-dashboard .tp9-stats-ask {
                margin: 4px 0;
                padding: 10px;
                border: 0;
                border-radius: 8px;
                background: var(--tg-surface);
            }

            /* Nouveautés */
            #tp9-dashboard .tp9-changelog-list {
                flex: 1;
                min-height: 0;
                padding: 4px 14px 12px;
                overflow-y: auto;
                scrollbar-width: thin;
                scrollbar-color: var(--tg-off) transparent;
            }
            .tp9-changelog-version {
                margin-top: 12px;
            }
            .tp9-changelog-head {
                display: flex;
                align-items: center;
                gap: 8px;
                font-size: 13px;
                font-weight: 600;
            }
            .tp9-changelog-tag {
                padding: 1px 7px;
                border-radius: 10px;
                background: #2a2140;
                color: #cdb4ff;
                font-size: 11.5px;
                font-weight: 400;
            }
            .tp9-changelog-item {
                display: flex;
                gap: 8px;
                margin-top: 6px;
                color: #d3d3da;
                font-size: 12.5px;
                line-height: 1.45;
            }
            .tp9-changelog-item::before {
                content: '';
                flex: none;
                width: 4px;
                height: 4px;
                margin-top: 7px;
                border-radius: 50%;
                background: var(--tg-accent);
            }
            #tp9-dashboard .tp9-changelog-actions {
                flex: none;
                margin: 0;
                padding: 8px 12px;
                border-top: 1px solid var(--tg-line);
            }
            #tp9-dashboard .tp9-changelog-actions button {
                width: 100%;
                background: var(--tg-accent);
                color: #fff;
            }
            #tp9-dashboard .tp9-changelog-actions button:hover {
                background: #a970ff;
            }

            /* =====================================================
               FORMAT POP-UP UNIFIÉ 490px + BTTV / 7TV / FFZ
            ===================================================== */
            #tp9-dashboard {
                width: 490px !important;
                height: 560px !important;
                max-height: min(560px, calc(100vh - 20px)) !important;
                border-radius: 16px !important;
                background: radial-gradient(120% 100% at 0% 0%, #191528 0%, #111118 55%, #0c0c12 100%) !important;
                border: 1px solid rgba(255, 255, 255, 0.11) !important;
                box-shadow: 0 22px 60px rgba(0, 0, 0, 0.78), 0 0 0 1px rgba(145, 71, 255, 0.15) !important;
                display: none;
                flex-direction: column;
            }
            #tp9-dashboard[style*="display: block"] {
                display: flex !important;
            }
            #tp9-dashboard .tp9-header {
                height: 48px !important;
                padding: 0 12px !important;
                gap: 8px !important;
                background: rgba(255, 255, 255, 0.02) !important;
                border-bottom: 1px solid rgba(255, 255, 255, 0.08) !important;
            }
            #tp9-dashboard .tp9-search-box {
                flex: 1;
                min-width: 0;
                position: relative;
                display: flex;
                align-items: center;
            }
            #tp9-dashboard.tp9-on-sub .tp9-search-box {
                display: none;
            }
            #tp9-dashboard .tp9-search-ico {
                position: absolute;
                left: 8px;
                color: #8b8b99;
                display: flex;
                pointer-events: none;
            }
            #tp9-dashboard .tp9-opt-search {
                width: 100%;
                height: 28px;
                padding: 0 8px 0 26px;
                border-radius: 8px;
                border: 1px solid rgba(255, 255, 255, 0.08);
                background: rgba(0, 0, 0, 0.35);
                color: #f2f2f7;
                font-size: 11.5px;
                font-family: inherit;
                outline: none;
                transition: border-color .15s, background .15s;
            }
            #tp9-dashboard .tp9-opt-search:focus {
                border-color: #9147ff;
                background: rgba(145, 71, 255, 0.08);
            }
            #tp9-dashboard .tp9-opt-search::placeholder {
                color: #7c7c8a;
            }
            #tp9-dashboard .tp9-content {
                flex: 1;
                min-height: 0;
                max-height: none !important;
                padding: 0 !important;
                overflow: hidden !important;
                display: flex;
                flex-direction: column;
            }
            #tp9-dashboard .tp9-unified-body {
                flex: 1;
                min-height: 0;
                display: grid !important;
                grid-template-columns: 146px 1fr;
                padding: 0 !important;
                overflow: hidden !important;
            }
            #tp9-dashboard.tp9-on-sub .tp9-unified-body,
            #tp9-dashboard .tp9-unified-body[style*="display: none"],
            #tp9-dashboard .tp9-unified-body[style*="display:none"] {
                display: none !important;
            }
            #tp9-dashboard .tp9-rail {
                background: rgba(0, 0, 0, 0.26);
                border-right: 1px solid rgba(255, 255, 255, 0.07);
                padding: 8px 6px;
                display: flex;
                flex-direction: column;
                gap: 3px;
                overflow-y: auto;
            }
            #tp9-dashboard .tp9-rail-btn {
                display: flex;
                align-items: center;
                gap: 7px;
                width: 100%;
                padding: 8px 9px;
                border: 0;
                border-radius: 9px;
                background: transparent;
                color: #a0a0b2;
                font-family: inherit;
                font-size: 12px;
                font-weight: 600;
                text-align: left;
                cursor: pointer;
                transition: background .14s, color .14s;
            }
            #tp9-dashboard .tp9-rail-btn:hover {
                background: rgba(255, 255, 255, 0.05);
                color: #efeff1;
            }
            #tp9-dashboard .tp9-rail-btn.tp9-rail-active {
                background: linear-gradient(135deg, rgba(145, 71, 255, 0.28), rgba(145, 71, 255, 0.1));
                color: #fff;
                box-shadow: inset 0 0 0 1px rgba(145, 71, 255, 0.42);
            }
            #tp9-dashboard .tp9-rail-ico {
                display: inline-flex;
                align-items: center;
                justify-content: center;
                width: 16px;
                height: 16px;
                color: #b4a5d9;
                flex: none;
                transition: color .14s;
            }
            #tp9-dashboard .tp9-rail-btn:hover .tp9-rail-ico,
            #tp9-dashboard .tp9-rail-btn.tp9-rail-active .tp9-rail-ico {
                color: #d6bfff;
            }
            #tp9-dashboard .tp9-rail-lbl {
                flex: 1;
                min-width: 0;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }
            #tp9-dashboard .tp9-rail-pill {
                font-size: 9px;
                font-weight: 800;
                padding: 1px 4px;
                border-radius: 5px;
                background: rgba(145, 71, 255, 0.24);
                color: #d4b8ff;
            }
            #tp9-dashboard .tp9-rail-footer {
                margin-top: auto;
                padding: 7px 8px;
                border-radius: 9px;
                background: rgba(255, 255, 255, 0.035);
                border: 1px solid rgba(255, 255, 255, 0.06);
                cursor: pointer;
                transition: border-color .15s, background .15s;
            }
            #tp9-dashboard .tp9-rail-footer:hover {
                border-color: rgba(145, 71, 255, 0.4);
                background: rgba(145, 71, 255, 0.08);
            }
            #tp9-dashboard .tp9-rail-vol-top {
                display: flex;
                align-items: center;
                gap: 6px;
                font-size: 11px;
                font-weight: 700;
                color: #efeff1;
            }
            #tp9-dashboard .tp9-rail-vol-dot {
                width: 6px;
                height: 6px;
                border-radius: 50%;
                background: #00e5a3;
                box-shadow: 0 0 6px #00e5a3;
                flex: none;
            }
            #tp9-dashboard .tp9-rail-vol-ch {
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }
            #tp9-dashboard .tp9-rail-vol-sub {
                display: flex;
                align-items: center;
                gap: 4px;
                margin-top: 2px;
                font-size: 10px;
                color: #9898a8;
            }
            #tp9-dashboard .tp9-rail-vol-sub svg {
                color: #b89aff;
                flex: none;
            }
            #tp9-dashboard .tp9-rail-vol-sub strong {
                color: #c8a6ff;
            }
            #tp9-dashboard .tp9-panes {
                flex: 1;
                min-height: 0;
                padding: 12px;
                overflow-y: auto;
                display: flex;
                flex-direction: column;
                gap: 10px;
                scrollbar-width: thin;
                scrollbar-color: rgba(255, 255, 255, 0.16) transparent;
            }
            #tp9-dashboard .tp9-tab-pane {
                display: none;
                flex-direction: column;
                gap: 10px;
            }
            #tp9-dashboard .tp9-tab-pane.tp9-pane-active {
                display: flex;
            }
            #tp9-dashboard .tp9-bento-card {
                background: rgba(255, 255, 255, 0.035);
                border: 1px solid rgba(255, 255, 255, 0.075);
                border-radius: 12px;
                padding: 10px 13px;
            }
            #tp9-dashboard .tp9-bento-flush {
                padding: 0;
                overflow: hidden;
            }
            #tp9-dashboard .tp9-bento-flush .tp9-hero {
                margin: 0 !important;
                border: 0 !important;
                background: transparent !important;
            }
            #tp9-dashboard .tp9-bento-head {
                display: flex;
                align-items: center;
                justify-content: space-between;
                margin-bottom: 6px;
                padding-bottom: 4px;
                border-bottom: 1px solid rgba(255, 255, 255, 0.06);
                font-size: 10.5px;
                font-weight: 800;
                text-transform: uppercase;
                letter-spacing: .6px;
                color: #b2b2c2;
            }
            /* Correction lisibilité & espacement des lignes d'options + icônes discrètes */
            #tp9-dashboard .tp9-toggle-row {
                display: flex !important;
                align-items: center !important;
                justify-content: space-between !important;
                gap: 12px !important;
                min-height: 36px !important;
                padding: 6px 2px !important;
                border-bottom: 1px solid rgba(255, 255, 255, 0.045) !important;
            }
            #tp9-dashboard .tp9-toggle-row:last-child {
                border-bottom: 0 !important;
            }
            #tp9-dashboard .tp9-search-hidden,
            #tp9-dashboard .tp9-toggle-row[style*="display: none"],
            #tp9-dashboard .tp9-toggle-row[style*="display:none"] {
                display: none !important;
            }
            #tp9-dashboard .tp9-toggle-label,
            #tp9-dashboard .tp9-step-lbl,
            #tp9-dashboard .tp9-lang-lbl {
                display: flex !important;
                align-items: center !important;
                gap: 9px !important;
                flex: 1 !important;
                min-width: 0 !important;
                font-size: 12.5px !important;
                font-weight: 500 !important;
                color: #f0f0f5 !important;
                line-height: 1.35 !important;
            }
            #tp9-dashboard .tp9-opt-ico {
                display: inline-flex;
                align-items: center;
                justify-content: center;
                width: 24px;
                height: 24px;
                border-radius: 6px;
                background: rgba(255, 255, 255, 0.045);
                border: 1px solid rgba(255, 255, 255, 0.07);
                color: #9e97b8;
                flex: none;
                transition: background .15s, color .15s, border-color .15s;
            }
            #tp9-dashboard .tp9-toggle-row:hover .tp9-opt-ico {
                background: rgba(145, 71, 255, 0.14);
                border-color: rgba(145, 71, 255, 0.28);
                color: #cfb5ff;
            }
            #tp9-dashboard .tp9-toggle-row:has(input[type="checkbox"]:checked) .tp9-opt-ico {
                background: rgba(145, 71, 255, 0.16);
                border-color: rgba(145, 71, 255, 0.32);
                color: #c8a8ff;
            }
            #tp9-dashboard .tp9-toggle-sub {
                display: none !important;
            }
            #tp9-dashboard .tp9-row-actions,
            #tp9-dashboard .tp9-row-controls {
                display: inline-flex;
                align-items: center;
                gap: 8px;
                flex: none;
            }
            #tp9-dashboard .tp9-color-pick {
                -webkit-appearance: none;
                appearance: none;
                width: 24px;
                height: 22px;
                padding: 0;
                border: 1px solid rgba(255, 255, 255, 0.25);
                border-radius: 6px;
                background: transparent;
                cursor: pointer;
                overflow: hidden;
            }
            #tp9-dashboard .tp9-color-pick::-webkit-color-swatch-wrapper {
                padding: 0;
            }
            #tp9-dashboard .tp9-color-pick::-webkit-color-swatch {
                border: 0;
                border-radius: 5px;
            }
            #tp9-dashboard .tp9-inline-select {
                height: 23px;
                padding: 0 5px;
                border-radius: 6px;
                border: 1px solid rgba(255, 255, 255, 0.14);
                background: rgba(255, 255, 255, 0.055);
                color: #dcdce6;
                font-family: inherit;
                font-size: 11px;
                font-weight: 600;
                outline: none;
                cursor: pointer;
                opacity: 0.65;
                transition: opacity .15s, border-color .15s, background .15s, color .15s;
            }
            #tp9-dashboard .tp9-inline-select:hover,
            #tp9-dashboard .tp9-inline-select:focus,
            #tp9-dashboard .tp9-toggle-row:has(input[type="checkbox"]:checked) .tp9-inline-select {
                opacity: 1;
                border-color: rgba(145, 71, 255, 0.45);
                background: rgba(145, 71, 255, 0.14);
                color: #efe8ff;
            }
            #tp9-dashboard .tp9-inline-select option {
                background: #181822;
                color: #f0f0f5;
            }
            #tp9-dashboard .tp9-vol-badge,
            #tp9-dashboard .tp9-badge-soft {
                padding: 1px 7px;
                border-radius: 6px;
                background: rgba(145, 71, 255, 0.2);
                color: #d2b3ff;
                font-size: 10.5px;
                font-weight: 700;
                text-transform: none;
            }
            #tp9-dashboard .tp9-vol-badge.tp9-vol-boosted {
                background: rgba(255, 176, 32, 0.22);
                color: #ffd166;
            }
            #tp9-dashboard .tp9-badge-green {
                padding: 1px 7px;
                border-radius: 6px;
                background: rgba(0, 229, 163, 0.16);
                color: #00e5a3;
                font-size: 10.5px;
                font-weight: 700;
                text-transform: none;
            }
            #tp9-dashboard .tp9-vol-slider-wrap {
                display: flex;
                align-items: center;
                gap: 8px;
                padding: 4px 0 6px;
            }
            #tp9-dashboard .tp9-vol-ico {
                display: inline-flex;
                align-items: center;
                justify-content: center;
                color: #bfa3ff;
                flex: none;
            }
            #tp9-dashboard .tp9-vol-slider {
                -webkit-appearance: none;
                appearance: none;
                flex: 1;
                height: 6px;
                border-radius: 99px;
                background: linear-gradient(90deg, #9147ff var(--vol-fill, 50%), rgba(255, 255, 255, 0.14) var(--vol-fill, 50%));
                outline: none;
                cursor: pointer;
            }
            #tp9-dashboard .tp9-vol-slider::-webkit-slider-thumb {
                -webkit-appearance: none;
                width: 14px;
                height: 14px;
                border-radius: 50%;
                background: #fff;
                box-shadow: 0 1px 5px rgba(0,0,0,.6);
                cursor: pointer;
            }
            #tp9-dashboard .tp9-step-row {
                display: flex;
                align-items: center;
                justify-content: space-between;
                padding-top: 8px;
                margin-top: 4px;
                border-top: 1px solid rgba(255, 255, 255, 0.06);
                font-size: 12.5px;
                color: #f0f0f5;
            }
            #tp9-dashboard .tp9-step-pills {
                display: flex;
                gap: 4px;
            }
            #tp9-dashboard .tp9-wheel-step-btn {
                padding: 3px 8px;
                border-radius: 6px;
                border: 1px solid rgba(255, 255, 255, 0.08);
                background: rgba(255, 255, 255, 0.05);
                color: #9e9eae;
                font-size: 11px;
                font-weight: 700;
                cursor: pointer;
            }
            #tp9-dashboard .tp9-wheel-step-btn.tp9-step-active {
                background: #9147ff;
                border-color: #a970ff;
                color: #fff;
            }
            #tp9-dashboard .tp9-kw-editor {
                margin-top: 6px;
                margin-bottom: 4px;
                padding: 7px 9px;
                border-radius: 8px;
                background: rgba(0, 0, 0, 0.25);
                border: 1px solid rgba(255, 255, 255, 0.06);
            }
            #tp9-dashboard .tp9-kw-tags {
                display: flex;
                flex-wrap: wrap;
                gap: 4px;
                margin-bottom: 6px;
            }
            #tp9-dashboard .tp9-tag-empty {
                font-size: 10.5px;
                color: #777788;
            }
            #tp9-dashboard .tp9-kw-tag {
                display: inline-flex;
                align-items: center;
                gap: 4px;
                padding: 2px 6px;
                border-radius: 5px;
                font-size: 10.5px;
                font-weight: 600;
            }
            #tp9-dashboard .tp9-kw-hl {
                background: rgba(145, 71, 255, 0.22);
                color: #d9bfff;
                border: 1px solid rgba(145, 71, 255, 0.35);
            }
            #tp9-dashboard .tp9-kw-bl {
                background: rgba(255, 92, 119, 0.18);
                color: #ff9eac;
                border: 1px solid rgba(255, 92, 119, 0.32);
            }
            #tp9-dashboard .tp9-kw-cat {
                background: rgba(255, 168, 52, 0.17);
                color: #ffd08a;
                border: 1px solid rgba(255, 168, 52, 0.34);
            }
            #tp9-dashboard .tp9-cat-editor {
                position: relative;
            }
            #tp9-dashboard .tp9-cat-suggest {
                margin-top: 5px;
                max-height: 196px;
                overflow-y: auto;
                border-radius: 7px;
                background: #14141d;
                border: 1px solid rgba(145, 71, 255, 0.38);
                box-shadow: 0 8px 22px rgba(0, 0, 0, 0.65);
                scrollbar-width: thin;
            }
            #tp9-dashboard .tp9-cat-sug-item {
                display: flex;
                align-items: center;
                gap: 8px;
                padding: 5px 8px;
                cursor: pointer;
                border-bottom: 1px solid rgba(255, 255, 255, 0.045);
                transition: background .12s;
            }
            #tp9-dashboard .tp9-cat-sug-item:last-child {
                border-bottom: 0;
            }
            #tp9-dashboard .tp9-cat-sug-item:hover,
            #tp9-dashboard .tp9-cat-sug-item.tp9-cat-sug-active {
                background: rgba(145, 71, 255, 0.22);
            }
            #tp9-dashboard .tp9-cat-sug-art {
                width: 20px;
                height: 27px;
                border-radius: 3px;
                object-fit: cover;
                background: rgba(255, 255, 255, 0.07);
                flex: none;
            }
            #tp9-dashboard .tp9-cat-sug-txt {
                display: flex;
                flex-direction: column;
                min-width: 0;
            }
            #tp9-dashboard .tp9-cat-sug-title {
                font-size: 11.5px;
                font-weight: 600;
                color: #f2f2f7;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }
            #tp9-dashboard .tp9-cat-sug-sub {
                font-size: 9.5px;
                color: #8f8fa3;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }
            #tp9-dashboard .tp9-kw-del {
                border: 0;
                background: transparent;
                color: inherit;
                font-size: 12px;
                line-height: 1;
                padding: 0 1px;
                cursor: pointer;
                opacity: .75;
            }
            #tp9-dashboard .tp9-kw-del:hover {
                opacity: 1;
            }
            #tp9-dashboard .tp9-kw-input-row {
                display: flex;
                gap: 5px;
            }
            #tp9-dashboard .tp9-kw-input {
                flex: 1;
                height: 26px;
                padding: 0 8px;
                border-radius: 6px;
                border: 1px solid rgba(255, 255, 255, 0.09);
                background: rgba(255, 255, 255, 0.04);
                color: #f2f2f7;
                font-size: 11.5px;
                outline: none;
            }
            #tp9-dashboard .tp9-kw-input:focus {
                border-color: #9147ff;
            }
            #tp9-dashboard .tp9-kw-add {
                width: 26px;
                height: 26px;
                border: 0;
                border-radius: 6px;
                background: #9147ff;
                color: #fff;
                font-weight: 800;
                cursor: pointer;
            }
            #tp9-dashboard .tp9-mini-kpi-grid {
                display: grid;
                grid-template-columns: 1fr 1fr;
                gap: 6px;
                margin: 6px 0 8px;
            }
            #tp9-dashboard .tp9-mini-kpi {
                padding: 8px 9px;
                border-radius: 9px;
                background: rgba(0, 0, 0, 0.26);
                border: 1px solid rgba(255, 255, 255, 0.06);
            }
            #tp9-dashboard .tp9-mini-kpi-val {
                font-size: 14px;
                font-weight: 800;
                color: #fff;
            }
            #tp9-dashboard .tp9-mini-kpi-lbl {
                font-size: 10px;
                color: #8e8e9e;
                margin-top: 2px;
            }
            #tp9-dashboard .tp9-open-stats-big {
                width: 100%;
                height: 33px;
                display: flex;
                align-items: center;
                justify-content: center;
                gap: 7px;
                border: 0;
                border-radius: 8px;
                background: linear-gradient(135deg, #9147ff, #772ce8);
                color: #fff;
                font-family: inherit;
                font-size: 12px;
                font-weight: 700;
                cursor: pointer;
                box-shadow: 0 4px 12px rgba(145, 71, 255, 0.32);
            }
            #tp9-dashboard .tp9-open-stats-big:hover {
                filter: brightness(1.08);
            }
            #tp9-dashboard .tp9-proxy-block {
                padding: 8px 0 0 !important;
            }
            #tp9-dashboard .tp9-proxy-scroll {
                max-height: 210px;
            }

            /* Empêche les iframes cross-origin des extensions vidéo Twitch (ex: Etoiles) d'avaler la molette de volume */
            body.tp9-wheel-lock-on:not(.tp9-ext-interactive) .video-player .extensions-video-overlay-size-container,
            body.tp9-wheel-lock-on:not(.tp9-ext-interactive) .video-player .extension-container,
            body.tp9-wheel-lock-on:not(.tp9-ext-interactive) .video-player iframe.extension-view__iframe,
            body.tp9-wheel-lock-on:not(.tp9-ext-interactive) .video-player iframe[src*="ext-twitch.tv"] {
                pointer-events: none !important;
            }
            /* Styles Tchat BTTV / 7TV / FFZ */
            body.tp9-bttv-split-chat .tp9-chat-alt {
                background-color: color-mix(in srgb, var(--tp9-split-color, #9147ff) 18%, rgba(255, 255, 255, 0.045)) !important;
                border-radius: 4px;
            }
            body.tp9-bttv-chat-left .side-nav,
            body.tp9-bttv-chat-left div:has(> .side-nav) {
                order: -2 !important;
                z-index: 20 !important;
            }
            body.tp9-bttv-chat-left .right-column,
            body.tp9-bttv-chat-left .tp9-right-col-target,
            body.tp9-bttv-chat-left div:has(> .channel-root__right-column) {
                order: -1 !important;
                position: relative !important;
                z-index: 15 !important;
                overflow: visible !important;
            }
            body.tp9-bttv-chat-left main.twilight-main {
                order: 1 !important;
                position: relative !important;
                z-index: 1 !important;
                overflow-x: hidden !important;
            }
            body.tp9-bttv-chat-left .root-scrollable {
                overflow-x: hidden !important;
            }
            body.tp9-bttv-chat-left .channel-root__right-column.channel-root__right-column--expanded {
                transform: translateX(0) !important;
                left: 0 !important;
                right: auto !important;
                inset-inline-start: 0 !important;
                inset-inline-end: auto !important;
                z-index: 15 !important;
                border-left: none !important;
                border-right: 1px solid rgba(255, 255, 255, 0.1) !important;
                visibility: visible !important;
            }
            body.tp9-bttv-chat-left .right-column--collapsed .channel-root__right-column,
            body.tp9-bttv-chat-left .channel-root__right-column:not(.channel-root__right-column--expanded) {
                transform: translateX(-100%) !important;
                visibility: hidden !important;
                pointer-events: none !important;
                width: 0 !important;
                min-width: 0 !important;
                overflow: hidden !important;
            }
            body.tp9-bttv-chat-left .right-column--theatre,
            body.tp9-bttv-chat-left .right-column--theatre .channel-root__right-column.channel-root__right-column--expanded {
                transform: translateX(0) !important;
                left: 0 !important;
                right: auto !important;
                inset-inline-start: 0 !important;
                inset-inline-end: auto !important;
                z-index: 2000 !important;
            }
            body.tp9-chat-left-active .persistent-player:not(.persistent-player--mini) {
                left: var(--tp9-chat-left-offset, 340px) !important;
                inset-inline-start: var(--tp9-chat-left-offset, 340px) !important;
                transform: none !important;
            }
            body.tp9-bttv-chat-left:not(.tp9-chat-left-active) .persistent-player:not(.persistent-player--mini) {
                left: 0px !important;
                inset-inline-start: 0px !important;
                transform: none !important;
            }
            body.tp9-chat-left-active .channel-root--watch-chat {
                transform: translateX(var(--tp9-chat-left-offset, 340px)) !important;
            }
            body.tp9-bttv-chat-left .right-column__toggle-visibility {
                transform: translateX(0) !important;
                left: 8px !important;
                right: auto !important;
                z-index: 25 !important;
            }
            body.tp9-bttv-chat-left .right-column--collapsed .right-column__toggle-visibility {
                transform: scaleX(-1) !important;
                left: 8px !important;
                right: auto !important;
                z-index: 25 !important;
            }
            body.tp9-bttv-reverse-chat .chat-scrollable-area__message-container,
            body.tp9-bttv-reverse-chat [data-test-selector="chat-scrollable-area__message-container"] {
                display: flex !important;
                flex-direction: column-reverse !important;
            }
            body.tp9-bttv-hide-notices .user-notice-line,
            body.tp9-bttv-hide-notices [data-test-selector="user-notice-line"],
            body.tp9-bttv-hide-notices [data-a-target="chat-WatchStreak-message"],
            body.tp9-bttv-hide-notices .chat-line__status {
                display: none !important;
            }
            body.tp9-bttv-hide-badges img.chat-badge:not([alt*="Broadcaster" i]):not([alt*="Diffuseur" i]):not([alt*="Moderator" i]):not([alt*="Modérateur" i]):not([alt*="VIP" i]):not([alt*="Subscriber" i]):not([alt*="Abonné" i]):not([alt*="Founder" i]):not([alt*="Fondateur" i]):not([alt*="Verified" i]):not([alt*="Vérifié" i]):not([alt*="Partner" i]):not([alt*="Partenaire" i]):not([alt*="Staff" i]) {
                display: none !important;
            }
            body.tp9-bttv-hide-offline .tp9-offline-channel-hidden,
            body.tp9-bttv-hide-offline .side-nav-card:has(.side-nav-card__avatar--offline),
            body.tp9-bttv-hide-offline .tw-transition:has(> .side-nav-card .side-nav-card__avatar--offline),
            body.tp9-bttv-hide-offline [data-test-selector="followed-channel"]:has(.side-nav-card__avatar--offline) {
                display: none !important;
            }
            body.tp9-hide-for-you .tp9-foryou-hidden,
            body.tp9-hide-for-you #side-nav button[aria-label*="stories" i]:not([data-a-target="side-nav-arrow"]),
            body.tp9-hide-for-you [data-a-target="side-nav-bar"] button[aria-label*="stories" i]:not([data-a-target="side-nav-arrow"]) {
                display: none !important;
            }
            body.tp9-hide-for-you .tp9-foryou-topbar-compact {
                justify-content: flex-end !important;
                min-height: 0 !important;
            }
            body.tp9-hide-for-you #side-nav [data-a-target="side-nav-arrow"],
            body.tp9-hide-for-you [data-a-target="side-nav-bar"] [data-a-target="side-nav-arrow"],
            body.tp9-hide-for-you #side-nav :has(> [data-a-target="side-nav-arrow"]),
            body.tp9-hide-for-you [data-a-target="side-nav-bar"] :has(> [data-a-target="side-nav-arrow"]) {
                z-index: 6 !important;
            }
            body.tp9-hide-for-you .tp9-foryou-followed-header-offset {
                width: calc(100% - 36px) !important;
                max-width: calc(100% - 36px) !important;
                margin-right: 36px !important;
                margin-left: 0 !important;
                align-self: flex-start !important;
                box-sizing: border-box !important;
            }
            body.tp9-hide-luna .tp9-luna-hidden,
            body.tp9-hide-luna #side-nav .side-nav-section:has(a[href*="luna.amazon." i]):not(:has(a[href^="/"])):not(:has(.side-nav-card)),
            body.tp9-hide-luna [data-a-target="side-nav-bar"] .side-nav-section:has(a[href*="luna.amazon." i]):not(:has(a[href^="/"])):not(:has(.side-nav-card)),
            body.tp9-hide-luna #side-nav a[href*="luna.amazon." i],
            body.tp9-hide-luna [data-a-target="side-nav-bar"] a[href*="luna.amazon." i],
            html:not([data-tp9-off="1"]) .tp9-sidebar-toggle-hidden {
                display: none !important;
            }
            body.tp9-hide-categories .tp9-blocked-category-hidden,
            body.tp9-hide-categories .tp9-blocked-shelf-hidden,
            body.tp9-hide-categories .side-nav .tp9-blocked-category-hidden,
            body.tp9-hide-categories .tw-transition:has(> .tp9-blocked-category-hidden),
            body.tp9-hide-categories [class*="ScTransition"]:has(> .tp9-blocked-category-hidden) {
                display: none !important;
            }
            body.tp9-hide-categories .tp9-row-capped-cards,
            body.tp9-hide-categories .tp9-flex-host-start {
                justify-content: flex-start !important;
            }
            body.tp9-hide-categories .tp9-row-capped-cards > *:not(.tp9-blocked-category-hidden):not(.tp9-blocked-shelf-hidden):not(.tw-tower__placeholder):not([class*="ScTowerPlaceholder"]) {
                flex-grow: 0 !important;
                flex-shrink: 0 !important;
                flex-basis: var(--tp9-card-slot-w, 25%) !important;
                width: var(--tp9-card-slot-w, 25%) !important;
                max-width: var(--tp9-card-slot-w, 25%) !important;
                min-width: 0 !important;
                box-sizing: border-box !important;
            }
            body.tp9-bttv-hide-recom [aria-label*="Chaînes recommandées" i],
            body.tp9-bttv-hide-recom [aria-label*="Recommended Channels" i],
            body.tp9-bttv-hide-recom .side-nav [aria-label="Chaînes en live" i],
            body.tp9-bttv-hide-recom .side-nav [aria-label="Live Channels" i],
            body.tp9-bttv-hide-recom [aria-label*="Catégories recommandées" i],
            body.tp9-bttv-hide-recom [aria-label*="Recommended Categories" i],
            body.tp9-bttv-hide-recom [aria-label*="regardent aussi" i],
            body.tp9-bttv-hide-recom [aria-label*="also watch" i],
            body.tp9-bttv-hide-recom .extension-container,
            body.tp9-bttv-hide-recom .extension-taskbar,
            body.tp9-bttv-hide-recom .extensions-dock__layout,
            body.tp9-bttv-hide-recom [data-a-target="right-column-chat-bar-accolade"] {
                display: none !important;
            }
            body.tp9-hide-chat-carousel .tp9-chat-carousel-hidden,
            body.tp9-hide-chat-carousel .channel-leaderboard,
            body.tp9-hide-chat-carousel [class*="channel-leaderboard" i],
            body.tp9-hide-chat-carousel [data-a-target*="channel-leaderboard" i],
            body.tp9-hide-chat-carousel [data-test-selector*="channel-leaderboard" i],
            body.tp9-hide-chat-carousel .stream-chat [data-test-selector*="leaderboard" i],
            body.tp9-hide-chat-carousel .chat-room [data-test-selector*="leaderboard" i],
            body.tp9-hide-chat-carousel [data-a-target*="community-highlights-marquee" i],
            body.tp9-hide-chat-carousel [data-test-selector*="community-highlights-marquee" i] {
                display: none !important;
            }
            body.tp9-bttv-close-banners .tp9-chat-banner-hidden,
            body.tp9-bttv-close-banners .community-highlight-stack__card--wide:has([data-test-selector*="hype-train" i], [data-a-target*="hype-train" i], [class*="hype-train" i], [data-test-selector*="celebration" i], [data-a-target*="celebration" i], [data-test-selector*="poll" i], [data-a-target*="poll" i], [data-test-selector*="prediction" i], [data-a-target*="prediction" i], [data-a-target="chat-pinned-message"], [data-test-selector*="pinned-chat" i], [class*="pinned-chat" i]),
            body.tp9-bttv-close-banners [class*="community-highlight-stack__card" i]:has([data-test-selector*="hype-train" i], [data-a-target*="hype-train" i], [class*="hype-train" i], [data-test-selector*="celebration" i], [data-a-target*="celebration" i], [data-test-selector*="poll" i], [data-a-target*="poll" i], [data-test-selector*="prediction" i], [data-a-target*="prediction" i], [data-a-target="chat-pinned-message"], [data-test-selector*="pinned-chat" i], [class*="pinned-chat" i]),
            body.tp9-bttv-close-banners [data-test-selector="community-prediction-highlight-header"],
            body.tp9-bttv-close-banners [data-a-target="chat-pinned-message"] {
                display: none !important;
            }
            .tp9-emote {
                display: inline-block;
                vertical-align: middle;
                height: 28px;
                width: auto;
                margin: -4px 2px;
                object-fit: contain;
                cursor: pointer;
            }
            .tp9-zw-wrap {
                position: relative;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                vertical-align: middle;
            }
            .tp9-emote-zw {
                position: absolute;
                left: 50%;
                top: 50%;
                transform: translate(-50%, -50%);
                margin: 0 !important;
                pointer-events: none;
                z-index: 2;
            }
            body.tp9-bttv-big-emotes .tp9-msg-only-emotes {
                padding-top: 4px !important;
                padding-bottom: 4px !important;
                line-height: 1.25 !important;
            }
            body.tp9-bttv-big-emotes .tp9-msg-only-emotes [data-a-target="chat-line-message-body"] {
                line-height: 1.25 !important;
                display: inline-block;
                vertical-align: middle;
            }
            body.tp9-bttv-big-emotes .tp9-msg-only-emotes .chat-image__container,
            body.tp9-bttv-big-emotes .tp9-msg-only-emotes .chat-line__message--emote-button,
            body.tp9-bttv-big-emotes .tp9-msg-only-emotes [data-test-selector="emote-button"],
            body.tp9-bttv-big-emotes .tp9-msg-only-emotes [data-a-target="emote-name"],
            body.tp9-bttv-big-emotes .tp9-msg-only-emotes .tp9-zw-wrap {
                height: auto !important;
                width: auto !important;
                max-height: none !important;
                max-width: none !important;
                margin: 2px 2px !important;
                vertical-align: middle !important;
                display: inline-flex !important;
                align-items: center !important;
            }
            body.tp9-bttv-big-emotes .tp9-msg-only-emotes .tp9-emote,
            body.tp9-bttv-big-emotes .tp9-msg-only-emotes .chat-image__container img,
            body.tp9-bttv-big-emotes .tp9-msg-only-emotes img.chat-line__message--emote,
            body.tp9-bttv-big-emotes .tp9-msg-only-emotes img.chat-image,
            body.tp9-bttv-big-emotes .tp9-msg-only-emotes [data-a-target="emote-name"] img,
            body.tp9-bttv-big-emotes .tp9-msg-only-emotes [data-test-selector="emote-button"] img {
                height: 48px !important;
                max-height: 48px !important;
                min-height: 44px !important;
                width: auto !important;
                max-width: none !important;
                object-fit: contain !important;
                image-rendering: auto !important;
                margin: 2px 3px !important;
            }
            body.tp9-bttv-big-emotes .tp9-msg-only-emotes .text-fragment,
            body.tp9-bttv-big-emotes .tp9-msg-only-emotes [data-a-target="chat-message-text"] {
                font-size: 34px !important;
                line-height: 1.25 !important;
                vertical-align: middle !important;
            }
            body.tp9-bttv-hl-kw .tp9-msg-highlighted {
                background: color-mix(in srgb, var(--tp9-hl-color, #9147ff) 25%, transparent) !important;
                border-left: 3px solid var(--tp9-hl-color, #9147ff) !important;
                padding-left: 6px !important;
                border-radius: 3px;
            }
            body.tp9-bttv-role-hl .tp9-role-broadcaster {
                border-left: 3px solid #eb0400 !important;
                background: rgba(235, 4, 0, 0.1) !important;
                padding-left: 6px !important;
                border-radius: 3px;
            }
            body.tp9-bttv-role-hl .tp9-role-mod {
                border-left: 3px solid #00ad03 !important;
                padding-left: 5px !important;
            }
            body.tp9-bttv-role-hl .tp9-role-vip {
                border-left: 3px solid #e005b9 !important;
                padding-left: 5px !important;
            }
            body.tp9-bttv-role-hl .tp9-role-first {
                border-left: 3px solid #00d4ff !important;
                background: rgba(0, 212, 255, 0.08) !important;
                padding-left: 5px !important;
                border-radius: 3px;
            }
            /* Surlignage en rouge (façon BetterTTV) des @mentions et réponses reçues */
            body.tp9-bttv-hl-mentions .chat-line__message.tp9-msg-mention-me,
            body.tp9-bttv-hl-mentions [data-a-target="chat-line-message"].tp9-msg-mention-me,
            body.tp9-bttv-hl-mentions .tp9-msg-mention-me {
                background: rgba(233, 25, 22, 0.24) !important;
                border-left: 3px solid #ff3b30 !important;
                padding-left: 6px !important;
                border-radius: 4px;
            }
            body.tp9-bttv-hl-mentions .tp9-msg-mention-me .tp9-self-mention-token,
            body.tp9-bttv-hl-mentions .tp9-msg-mention-me .chat-line__message-mention--me,
            body.tp9-bttv-hl-mentions .tp9-msg-mention-me .mention-fragment--recipient {
                background: rgba(255, 59, 48, 0.34) !important;
                color: #ffd7d5 !important;
                padding: 0 4px !important;
                border-radius: 3px !important;
                font-weight: 700 !important;
            }
            /* Démasquage des mots censurés côté client par Twitch (***) */
            body.tp9-bttv-uncensor .tp9-uncensored-word {
                color: inherit !important;
                background: rgba(169, 112, 255, 0.12) !important;
                border: none !important;
                border-radius: 3px !important;
                padding: 0 2px !important;
                font: inherit !important;
                text-decoration: underline dotted rgba(169, 112, 255, 0.7) !important;
                text-underline-offset: 2px !important;
                cursor: text !important;
            }
            body:not(.tp9-bttv-uncensor) span.tp9-uncensored-word:not(.tp9-uncensored-native-wrap) {
                color: #bf94ff;
                text-decoration: none;
            }
            /* Suivi de discussion : survol & clic sur réponses et @mentions */
            body.tp9-bttv-reply-nav .tp9-reply-header-nav {
                cursor: pointer !important;
                border-radius: 4px;
                transition: background-color 0.12s ease, color 0.12s ease;
            }
            body.tp9-bttv-reply-nav .tp9-reply-header-nav:hover {
                background-color: rgba(169, 112, 255, 0.20) !important;
                color: #efeff1 !important;
            }
            body.tp9-bttv-reply-nav .tp9-reply-header-nav:hover p,
            body.tp9-bttv-reply-nav .tp9-reply-header-nav:hover span {
                color: #efeff1 !important;
                text-decoration: underline;
            }
            body.tp9-bttv-reply-nav .chat-line__message .chat-line__message-mention,
            body.tp9-bttv-reply-nav .chat-line__message .mention-fragment,
            body.tp9-bttv-reply-nav .chat-line__message [data-a-target="chat-message-mention"],
            body.tp9-bttv-reply-nav [data-a-target="chat-line-message"] .chat-line__message-mention,
            body.tp9-bttv-reply-nav [data-a-target="chat-line-message"] .mention-fragment,
            body.tp9-bttv-reply-nav [data-a-target="chat-line-message"] [data-a-target="chat-message-mention"] {
                cursor: pointer !important;
                border-radius: 3px;
                transition: background-color 0.12s ease;
            }
            body.tp9-bttv-reply-nav .chat-line__message .chat-line__message-mention:hover,
            body.tp9-bttv-reply-nav .chat-line__message .mention-fragment:hover,
            body.tp9-bttv-reply-nav .chat-line__message [data-a-target="chat-message-mention"]:hover,
            body.tp9-bttv-reply-nav [data-a-target="chat-line-message"] .chat-line__message-mention:hover,
            body.tp9-bttv-reply-nav [data-a-target="chat-line-message"] .mention-fragment:hover,
            body.tp9-bttv-reply-nav [data-a-target="chat-line-message"] [data-a-target="chat-message-mention"]:hover {
                background-color: rgba(169, 112, 255, 0.28) !important;
                text-decoration: underline;
            }
            body.tp9-bttv-reply-nav .chat-line__message.tp9-msg-thread-peer,
            body.tp9-bttv-reply-nav [data-a-target="chat-line-message"].tp9-msg-thread-peer,
            body.tp9-bttv-reply-nav .tp9-msg-thread-peer {
                background: rgba(145, 71, 255, 0.20) !important;
                box-shadow: inset 3px 0 0 #a970ff !important;
                border-radius: 4px;
            }
            body.tp9-bttv-reply-nav .chat-line__message.tp9-msg-thread-parent-peer,
            body.tp9-bttv-reply-nav [data-a-target="chat-line-message"].tp9-msg-thread-parent-peer,
            body.tp9-bttv-reply-nav .tp9-msg-thread-parent-peer {
                background: rgba(255, 159, 10, 0.24) !important;
                box-shadow: inset 3px 0 0 #ff9f0a !important;
                border-radius: 4px;
            }
            @keyframes tp9ReplyJumpFlash {
                0% {
                    background-color: rgba(255, 69, 58, 0.52);
                    box-shadow: inset 4px 0 0 #ff453a, 0 0 0 1px rgba(255, 69, 58, 0.65);
                }
                35% {
                    background-color: rgba(255, 69, 58, 0.36);
                    box-shadow: inset 4px 0 0 #ff453a, 0 0 0 1px rgba(255, 69, 58, 0.42);
                }
                100% {
                    background-color: rgba(255, 69, 58, 0);
                    box-shadow: inset 0 0 0 transparent;
                }
            }
            .chat-line__message.tp9-msg-jump-flash,
            [data-a-target="chat-line-message"].tp9-msg-jump-flash,
            .tp9-msg-jump-flash {
                animation: tp9ReplyJumpFlash 2.4s cubic-bezier(0.22, 1, 0.36, 1) forwards !important;
                border-radius: 4px !important;
            }
            #tp9-reply-thread-card {
                position: fixed;
                z-index: 2147483645;
                width: 325px;
                max-width: calc(100vw - 20px);
                background: rgba(18, 18, 23, 0.97);
                border: 1px solid rgba(169, 112, 255, 0.40);
                border-radius: 10px;
                box-shadow: 0 14px 36px rgba(0, 0, 0, 0.72);
                padding: 9px 11px;
                color: #efeff1;
                font-family: Inter, Roobert, "Helvetica Neue", Arial, sans-serif;
                font-size: 12.5px;
                line-height: 1.42;
                pointer-events: none;
                display: none;
                backdrop-filter: blur(10px);
            }
            #tp9-reply-thread-card .tp9-rtc-head {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 8px;
                margin-bottom: 7px;
                padding-bottom: 5px;
                border-bottom: 1px solid rgba(255, 255, 255, 0.08);
            }
            #tp9-reply-thread-card .tp9-rtc-title {
                font-size: 11.5px;
                font-weight: 700;
                color: #d3b8ff;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }
            #tp9-reply-thread-card .tp9-rtc-hint {
                font-size: 10.5px;
                font-weight: 600;
                color: #adadb8;
                background: rgba(255, 255, 255, 0.07);
                padding: 1px 6px;
                border-radius: 999px;
                white-space: nowrap;
                flex-shrink: 0;
            }
            #tp9-reply-thread-card .tp9-rtc-list {
                display: flex;
                flex-direction: column;
                gap: 5px;
                max-height: 280px;
                overflow: hidden;
            }
            #tp9-reply-thread-card .tp9-rtc-item {
                padding: 5px 7px;
                border-radius: 6px;
                background: rgba(255, 255, 255, 0.04);
                border-left: 2.5px solid rgba(255, 255, 255, 0.18);
                word-break: break-word;
            }
            #tp9-reply-thread-card .tp9-rtc-item--parent {
                background: rgba(255, 159, 10, 0.14);
                border-left-color: #ff9f0a;
            }
            #tp9-reply-thread-card .tp9-rtc-item--current {
                background: rgba(145, 71, 255, 0.17);
                border-left-color: #a970ff;
            }
            #tp9-reply-thread-card .tp9-rtc-item--me {
                background: rgba(233, 25, 22, 0.22);
                border-left-color: #ff3b30;
            }
            #tp9-reply-thread-card .tp9-rtc-ts {
                color: #898996;
                font-size: 10.5px;
                font-variant-numeric: tabular-nums;
                margin-right: 5px;
            }
            #tp9-reply-thread-card .tp9-rtc-author {
                font-weight: 700;
                margin-right: 4px;
            }
            #tp9-reply-thread-card .tp9-rtc-body img {
                height: 20px;
                width: auto;
                vertical-align: middle;
                margin: -2px 2px;
                object-fit: contain;
            }
            #tp9-reply-thread-card .tp9-rtc-foot {
                margin-top: 6px;
                font-size: 10.5px;
                color: #adadb8;
                font-style: italic;
            }
            #tp9-chat-jump-back {
                position: fixed;
                z-index: 2147483640;
                display: none;
                align-items: center;
                gap: 5px;
                background: rgba(20, 20, 26, 0.96);
                border: 1px solid rgba(169, 112, 255, 0.48);
                border-radius: 999px;
                padding: 4px 8px;
                box-shadow: 0 8px 22px rgba(0, 0, 0, 0.65);
                font-family: Inter, Roobert, "Helvetica Neue", Arial, sans-serif;
                font-size: 11.5px;
                color: #efeff1;
                backdrop-filter: blur(8px);
            }
            #tp9-chat-jump-back .tp9-jb-btn {
                border: none;
                background: rgba(145, 71, 255, 0.24);
                color: #efeff1;
                font-size: 11px;
                font-weight: 600;
                padding: 3px 8px;
                border-radius: 999px;
                cursor: pointer;
                transition: background-color 0.12s ease;
            }
            #tp9-chat-jump-back .tp9-jb-btn:hover {
                background: rgba(145, 71, 255, 0.48);
            }
            #tp9-chat-jump-back .tp9-jb-close {
                border: none;
                background: transparent;
                color: #adadb8;
                font-size: 13px;
                line-height: 1;
                padding: 2px 4px;
                cursor: pointer;
                border-radius: 50%;
            }
            #tp9-chat-jump-back .tp9-jb-close:hover {
                color: #fff;
                background: rgba(255, 255, 255, 0.1);
            }
            .tp9-bot-badge {
                display: none;
                margin-right: 4px;
                padding: 1px 4px;
                border-radius: 3px;
                background: #5865f2;
                color: #fff;
                font-size: 9px;
                font-weight: 800;
                letter-spacing: 0.4px;
                vertical-align: middle;
                line-height: 1.2;
            }
            body.tp9-bttv-bot-badges .tp9-bot-badge {
                display: inline-block;
            }
            body.tp9-bttv-hide-bots .tp9-is-bot-msg {
                display: none !important;
            }
            .tp9-chat-ts-tag {
                display: none;
                margin-right: 5px;
                color: #adadb8;
                font-size: 11px;
                font-variant-numeric: tabular-nums;
                vertical-align: baseline;
            }
            body.tp9-bttv-chat-ts .tp9-chat-ts-tag {
                display: inline-block;
            }
            body.tp9-bttv-chat-ts .chat-line__timestamp,
            body.tp9-bttv-chat-ts [data-a-target="chat-timestamp"] {
                display: none !important;
            }
            /* Masquage du tiroir d'auto-complétion natif de Twitch quand notre menu :émote est ouvert */
            body.tp9-colon-ac-open .chat-input-tray__open,
            body.tp9-colon-ac-open [data-test-selector="autocomplete-tray-contents"],
            body.tp9-colon-ac-open [data-a-target="autocomplete-match-list"],
            body.tp9-colon-ac-open [data-a-target="chat-input-tray"],
            body.tp9-colon-ac-open .chat-input [role="listbox"],
            body.tp9-colon-ac-open .chat-input [role="dialog"],
            body.tp9-colon-ac-open .chat-input__textarea [role="listbox"],
            body.tp9-colon-ac-open .chat-input__textarea [role="dialog"],
            .tp9-hidden-native-ac {
                display: none !important;
                visibility: hidden !important;
                opacity: 0 !important;
                pointer-events: none !important;
            }
            /* Alignement propre du compte à rebours Mode lent natif Twitch (« Vous pourrez envoyer un autre message dans Xs ») */
            [data-tp9-slow-bar="1"] {
                position: relative !important;
                width: 100% !important;
                max-width: 100% !important;
                padding-top: var(--tp9-sb-pt, 20px) !important;
                box-sizing: border-box !important;
            }
            [data-tp9-slow-anc="1"] {
                position: static !important;
            }
            [data-tp9-slow-notice="1"] {
                position: absolute !important;
                top: var(--tp9-sb-top, 2px) !important;
                left: var(--tp9-sb-pl, 0px) !important;
                right: var(--tp9-sb-pr, 0px) !important;
                width: auto !important;
                max-width: calc(100% - var(--tp9-sb-pl, 0px) - var(--tp9-sb-pr, 0px)) !important;
                margin: 0 !important;
                padding: 0 !important;
                font-size: 11.5px !important;
                line-height: 16px !important;
                color: #adadb8 !important;
                text-align: right !important;
                white-space: nowrap !important;
                overflow: hidden !important;
                text-overflow: ellipsis !important;
                pointer-events: none !important;
                z-index: 2 !important;
            }
            [data-tp9-slow-notice="1"] div,
            [data-tp9-slow-notice="1"] span,
            [data-tp9-slow-notice="1"] p {
                display: inline !important;
                white-space: nowrap !important;
                font-size: inherit !important;
                line-height: inherit !important;
                color: inherit !important;
                margin: 0 !important;
                padding: 0 !important;
            }
            [data-tp9-slow-mixed="1"] {
                font-size: 0 !important;
            }
            [data-tp9-slow-mixed="1"] > * {
                font-size: 13px !important;
            }
            [data-tp9-slow-bar="1"][data-tp9-slow-text]::before {
                content: attr(data-tp9-slow-text);
                position: absolute;
                top: var(--tp9-sb-top, 2px);
                left: var(--tp9-sb-pl, 0px);
                right: var(--tp9-sb-pr, 0px);
                font-size: 11.5px;
                line-height: 16px;
                color: #adadb8;
                text-align: right;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
                pointer-events: none;
                z-index: 2;
            }
            [data-tp9-slow-row="1"] {
                display: block !important;
                width: 100% !important;
                max-width: 100% !important;
                box-sizing: border-box !important;
                font-size: 11.5px !important;
                line-height: 16px !important;
                color: #adadb8 !important;
                text-align: right !important;
                white-space: nowrap !important;
                overflow: hidden !important;
                text-overflow: ellipsis !important;
            }
            [data-tp9-slow-tooltip="1"] {
                left: auto !important;
                right: 0 !important;
                transform: none !important;
                max-width: min(300px, calc(100vw - 24px)) !important;
                white-space: normal !important;
                overflow-wrap: break-word !important;
                text-align: center !important;
            }
            .tp9-msg-deleted-kept {
                opacity: 0.72;
                text-decoration: line-through;
                color: #ff9d9e !important;
            }
            .tp9-spam-badge {
                display: inline-block;
                margin-left: 6px;
                padding: 0 5px;
                border-radius: 99px;
                background: rgba(145, 71, 255, 0.28);
                color: #dfccff;
                font-size: 10.5px;
                font-weight: 800;
                vertical-align: middle;
            }
            /* Tooltip Aperçu Émote Géant */
            #tp9-emote-hover-card {
                position: fixed;
                z-index: 2147483647;
                pointer-events: none;
                display: none;
                flex-direction: column;
                align-items: center;
                gap: 4px;
                padding: 10px 14px;
                border-radius: 12px;
                background: rgba(15, 15, 22, 0.96);
                border: 1px solid rgba(255, 255, 255, 0.14);
                box-shadow: 0 14px 36px rgba(0, 0, 0, 0.75);
                backdrop-filter: blur(12px);
                color: #fff;
                font-family: Inter, Arial, sans-serif;
                text-align: center;
            }
            #tp9-emote-hover-card img {
                max-width: 112px;
                max-height: 112px;
                object-fit: contain;
            }
            #tp9-emote-hover-card .tp9-eh-name {
                font-size: 13px;
                font-weight: 800;
                color: #fff;
                margin-top: 2px;
            }
            #tp9-emote-hover-card .tp9-eh-src {
                font-size: 10px;
                font-weight: 700;
                padding: 1px 6px;
                border-radius: 5px;
                background: rgba(145, 71, 255, 0.24);
                color: #d4b8ff;
            }
            /* Bouton Émote style Twitch (remplace l'icône native) */
            .tp9-emote-picker-btn {
                display: inline-flex !important;
                align-items: center !important;
                justify-content: center !important;
                width: 32px !important;
                height: 32px !important;
                padding: 0 !important;
                border: 0 !important;
                border-radius: 50% !important;
                background: transparent !important;
                color: #efeff1 !important;
                cursor: pointer !important;
                outline: none !important;
                box-shadow: none !important;
                transition: background .12s ease, color .12s ease !important;
            }
            .tp9-emote-picker-btn > *,
            .tp9-emote-picker-btn > * > * {
                background: transparent !important;
                border-radius: 50% !important;
                box-shadow: none !important;
            }
            .tp9-emote-picker-btn:hover,
            .tp9-emote-picker-btn:focus-visible,
            .tp9-emote-picker-btn.tp9-ep-btn-open {
                background: rgba(255, 255, 255, 0.13) !important;
                border-radius: 50% !important;
                color: #fff !important;
            }
            .tp9-emote-picker-btn svg {
                width: 20px !important;
                height: 20px !important;
                fill: currentColor !important;
            }
            /* Sélecteur d'Émotes & Émojis complet façon BetterTTV */
            .tp9-emote-picker {
                position: fixed;
                z-index: 2147483646;
                width: 392px;
                height: 448px;
                max-width: calc(100vw - 16px);
                max-height: calc(100vh - 16px);
                border-radius: 10px;
                background: #18181b;
                border: 1px solid rgba(255, 255, 255, 0.14);
                box-shadow: 0 20px 50px rgba(0, 0, 0, 0.85);
                display: none;
                flex-direction: column;
                overflow: hidden;
                color: #efeff1;
                font-family: Inter, Roobert, "Helvetica Neue", Arial, sans-serif;
            }
            .tp9-ep-head {
                padding: 8px 10px;
                background: #1f1f23;
                border-bottom: 1px solid rgba(255, 255, 255, 0.08);
                display: flex;
                gap: 6px;
                align-items: center;
            }
            .tp9-ep-search {
                flex: 1;
                height: 30px;
                padding: 0 10px;
                border-radius: 6px;
                border: 1px solid rgba(255, 255, 255, 0.14);
                background: #0e0e10;
                color: #fff;
                font-size: 12.5px;
                outline: none;
            }
            .tp9-ep-search:focus {
                border-color: #9147ff;
            }
            .tp9-ep-close {
                width: 28px;
                height: 28px;
                border: 0;
                border-radius: 6px;
                background: transparent;
                color: #adadb8;
                font-size: 15px;
                cursor: pointer;
                display: inline-flex;
                align-items: center;
                justify-content: center;
            }
            .tp9-ep-close:hover {
                background: rgba(255, 255, 255, 0.1);
                color: #fff;
            }
            .tp9-ep-body {
                flex: 1;
                min-height: 0;
                display: flex;
                overflow: hidden;
            }
            .tp9-ep-rail {
                width: 44px;
                background: #141417;
                border-right: 1px solid rgba(255, 255, 255, 0.07);
                padding: 6px 4px;
                display: flex;
                flex-direction: column;
                align-items: center;
                gap: 3px;
                flex: none;
                overflow-y: auto;
                overflow-x: hidden;
                scrollbar-width: none;
            }
            .tp9-ep-rail::-webkit-scrollbar {
                display: none;
            }
            .tp9-ep-rail-sep {
                width: 22px;
                height: 1px;
                background: rgba(255, 255, 255, 0.09);
                margin: 2px 0;
                flex: none;
            }
            .tp9-ep-cat {
                width: 34px;
                height: 32px;
                flex: none;
                border: 0;
                border-radius: 6px;
                background: transparent;
                color: #adadb8;
                font-size: 15px;
                cursor: pointer;
                display: flex;
                align-items: center;
                justify-content: center;
                transition: background .14s, color .14s;
                padding: 0;
            }
            .tp9-ep-cat img {
                width: 24px;
                height: 24px;
                border-radius: 5px;
                object-fit: cover;
                pointer-events: none;
            }
            .tp9-ep-cat svg {
                width: 18px;
                height: 18px;
                pointer-events: none;
            }
            .tp9-ep-cat:hover {
                background: rgba(255, 255, 255, 0.08);
                color: #fff;
            }
            .tp9-ep-cat.tp9-ep-active {
                background: rgba(145, 71, 255, 0.25);
                color: #d4b8ff;
                box-shadow: inset 0 0 0 1px rgba(145, 71, 255, 0.55);
            }
            .tp9-ep-scroll {
                flex: 1;
                min-width: 0;
                padding: 6px 8px 10px;
                overflow-y: auto;
                scrollbar-width: thin;
                scrollbar-color: rgba(255, 255, 255, 0.2) transparent;
            }
            .tp9-ep-sec-title {
                position: sticky;
                top: -6px;
                z-index: 2;
                background: rgba(24, 24, 27, 0.96);
                padding: 6px 4px 4px;
                margin-bottom: 4px;
                font-size: 10.5px;
                font-weight: 800;
                text-transform: uppercase;
                letter-spacing: .5px;
                color: #adadb8;
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 6px;
            }
            .tp9-ep-sec-title-left {
                display: inline-flex;
                align-items: center;
                gap: 6px;
                min-width: 0;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
            }
            .tp9-ep-sec-title-left img {
                width: 16px;
                height: 16px;
                border-radius: 3px;
                object-fit: cover;
                flex: none;
            }
            .tp9-ep-sec-count {
                font-size: 10px;
                font-weight: 600;
                color: #7a7a8c;
                flex: none;
            }
            .tp9-ep-sec-grid {
                display: grid;
                grid-template-columns: repeat(auto-fill, minmax(32px, 1fr));
                gap: 3px;
                margin-bottom: 10px;
            }
            .tp9-ep-item {
                height: 32px;
                border-radius: 5px;
                background: transparent;
                display: flex;
                align-items: center;
                justify-content: center;
                cursor: pointer;
                position: relative;
                user-select: none;
            }
            .tp9-ep-item:hover {
                background: rgba(255, 255, 255, 0.13);
            }
            .tp9-ep-item.tp9-ep-fav::after {
                content: '★';
                position: absolute;
                top: 0;
                right: 2px;
                font-size: 8px;
                color: #ffd166;
                pointer-events: none;
            }
            .tp9-ep-item.tp9-ep-locked {
                cursor: not-allowed;
            }
            .tp9-ep-item.tp9-ep-locked img {
                opacity: 0.44;
                filter: grayscale(0.2);
            }
            .tp9-ep-item.tp9-ep-locked::before {
                content: '🔒';
                position: absolute;
                bottom: 0;
                right: 0;
                font-size: 9px;
                line-height: 1;
                z-index: 1;
                pointer-events: none;
                filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.9));
            }
            .tp9-ep-item img {
                max-width: 26px;
                max-height: 26px;
                object-fit: contain;
                pointer-events: none;
            }
            .tp9-ep-emoji-fb {
                font-size: 20px;
                line-height: 1;
                pointer-events: none;
            }
            .tp9-ep-preview {
                height: 46px;
                padding: 0 12px;
                background: #1f1f23;
                border-top: 1px solid rgba(255, 255, 255, 0.08);
                display: flex;
                align-items: center;
                gap: 10px;
                flex: none;
            }
            .tp9-ep-prev-img {
                width: 32px;
                height: 32px;
                object-fit: contain;
                flex: none;
            }
            .tp9-ep-prev-meta {
                min-width: 0;
                flex: 1;
            }
            .tp9-ep-prev-name {
                font-size: 12.5px;
                font-weight: 700;
                color: #efeff1;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }
            .tp9-ep-prev-src {
                font-size: 10.5px;
                color: #adadb8;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }
            .tp9-ep-prev-lock {
                font-size: 13px;
                flex: none;
                opacity: 0.85;
            }
            .tp9-ep-foot {
                padding: 4px 10px;
                background: #141417;
                border-top: 1px solid rgba(255, 255, 255, 0.06);
                font-size: 10px;
                color: #8e8e9e;
                display: flex;
                justify-content: space-between;
                gap: 6px;
            }
            /* Autocomplétion Tab / :code au-dessus du tchat */
            #tp9-emote-autocomplete {
                position: fixed;
                z-index: 2147483646;
                width: 260px;
                max-height: 220px;
                overflow-y: auto;
                border-radius: 8px;
                background: #18181b;
                border: 1px solid rgba(255, 255, 255, 0.14);
                box-shadow: 0 12px 32px rgba(0, 0, 0, 0.78);
                display: none;
                flex-direction: column;
                padding: 4px;
                font-family: Inter, Arial, sans-serif;
            }
            .tp9-ac-item {
                display: flex;
                align-items: center;
                gap: 8px;
                padding: 5px 8px;
                border-radius: 6px;
                cursor: pointer;
                color: #efeff1;
                font-size: 12px;
            }
            .tp9-ac-item:hover,
            .tp9-ac-item.tp9-ac-active {
                background: rgba(145, 71, 255, 0.25);
            }
            .tp9-ac-item img {
                width: 22px;
                height: 22px;
                object-fit: contain;
                flex: none;
            }
            .tp9-ac-code {
                flex: 1;
                font-weight: 700;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }
            .tp9-ac-src {
                font-size: 9.5px;
                font-weight: 700;
                padding: 1px 5px;
                border-radius: 4px;
                background: rgba(145, 71, 255, 0.22);
                color: #d4b8ff;
            }
            /* Boutons lecteur Capture & PiP façon Twitch (rond gris uniquement au survol/focus) */
            .tp9-player-tool-btn {
                display: inline-flex !important;
                align-items: center !important;
                justify-content: center !important;
                width: 32px !important;
                height: 32px !important;
                margin: 0 1px !important;
                padding: 0 !important;
                border: 0 !important;
                border-radius: 50% !important;
                background: transparent !important;
                color: #fff !important;
                cursor: pointer !important;
                outline: none !important;
                box-shadow: none !important;
                transition: background 0.12s ease !important;
            }
            .tp9-player-tool-btn > *,
            .tp9-player-tool-btn > * > * {
                display: inline-flex !important;
                align-items: center !important;
                justify-content: center !important;
                width: 24px !important;
                height: 24px !important;
                background: transparent !important;
                border-radius: 50% !important;
                box-shadow: none !important;
            }
            .tp9-player-tool-btn:hover,
            .tp9-player-tool-btn:focus-visible {
                background: rgba(255, 255, 255, 0.13) !important;
                border-radius: 50% !important;
                color: #fff !important;
            }
            .tp9-player-tool-btn:active {
                background: rgba(255, 255, 255, 0.2) !important;
                border-radius: 50% !important;
            }
            .tp9-player-tool-btn svg {
                width: 24px !important;
                height: 24px !important;
                min-width: 24px !important;
                min-height: 24px !important;
                fill: currentColor !important;
                display: block !important;
                pointer-events: none !important;
            }
            /* Aperçu live vidéo barre latérale (Sans Pub via HLS autoplay) */
            #tp9-sidebar-preview-card {
                position: fixed;
                z-index: 2147483646;
                pointer-events: none;
                display: none;
                width: 260px;
                border-radius: 11px;
                overflow: hidden;
                background: #18181b;
                border: 1px solid rgba(255, 255, 255, 0.16);
                box-shadow: 0 16px 40px rgba(0, 0, 0, 0.85);
                color: #fff;
                font-family: Inter, Arial, sans-serif;
            }
            #tp9-sidebar-preview-card .tp9-sp-media {
                position: relative;
                width: 100%;
                height: 146px;
                background: #09090d;
                overflow: hidden;
            }
            #tp9-sidebar-preview-card .tp9-sp-media img,
            #tp9-sidebar-preview-card .tp9-sp-media video {
                position: absolute;
                inset: 0;
                width: 100%;
                height: 100%;
                border: 0;
                object-fit: cover;
                display: block;
            }
            #tp9-sidebar-preview-card .tp9-sp-media video {
                opacity: 0;
                transition: opacity .22s ease;
                z-index: 2;
            }
            #tp9-sidebar-preview-card .tp9-sp-live-pill {
                position: absolute;
                top: 7px;
                left: 7px;
                z-index: 3;
                padding: 1px 6px;
                border-radius: 4px;
                background: #eb0400;
                color: #fff;
                font-size: 10px;
                font-weight: 800;
                letter-spacing: .4px;
                text-transform: uppercase;
            }
            #tp9-sidebar-preview-card .tp9-sp-info {
                padding: 7px 10px;
                font-size: 11.5px;
                font-weight: 700;
                color: #efeff1;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }
            /* Blocage cosmétique identique à uBlock Origin (EasyList + uAssets filters/quick-fixes) :
               masque uniquement les vrais conteneurs SDA (sans toucher à la sonde 1x1 .adsbox ni aux classes
               .video-player--stream-display-ad_* du lecteur principal) et maintient le lecteur à 100 % en pur CSS
               sans jamais relancer le lecteur ni appeler .play()/.pause(). */
            html:not([data-tp9-off="1"]) .tp9-sda-hidden,
            html:not([data-tp9-off="1"]) .stream-display-ad__wrapper:not(.adsbox),
            html:not([data-tp9-off="1"]) [class^="stream-display-ad__"]:not(.adsbox),
            html:not([data-tp9-off="1"]) [class*=" stream-display-ad__"]:not(.adsbox),
            html:not([data-tp9-off="1"]) [data-test-selector="sda-wrapper"],
            html:not([data-tp9-off="1"]) [data-test-selector="sda-container"],
            html:not([data-tp9-off="1"]) [data-test-selector="sda-transform"],
            html:not([data-tp9-off="1"]) [data-test-selector="sda-frame"],
            html:not([data-tp9-off="1"]) [data-test-selector^="sda-iframe"],
            html:not([data-tp9-off="1"]) [data-test-selector="shoppable-sda-wrapper"],
            html:not([data-tp9-off="1"]) [data-a-target="sda-wrapper"],
            html:not([data-tp9-off="1"]) [data-a-target="sda-container"],
            html:not([data-tp9-off="1"]) [data-a-target="sda-frame"],
            html:not([data-tp9-off="1"]) [data-test-selector="sad-overlay"],
            html:not([data-tp9-off="1"]) [data-test-selector="ad-banner-default-text"],
            html:not([data-tp9-off="1"]) button[aria-label="Learn more about this ad"],
            html:not([data-tp9-off="1"]) button[aria-label*="En savoir plus sur cette pub"],
            html:not([data-tp9-off="1"]) iframe[src*="amazon-adsystem.com"],
            html:not([data-tp9-off="1"]) iframe[src*="imasdk.googleapis.com"],
            html:not([data-tp9-off="1"]) iframe[src*="doubleclick.net"] {
                display: none !important;
            }
            html:not([data-tp9-off="1"]) .stream-display-ad__wrapper + div > div[style^="position:"] > div[class^="Layout-sc-"]:has(video[src^="https://m.media-amazon.com"]),
            html:not([data-tp9-off="1"]) .chat-shell > div[class^="Layout-sc-"] > div[style^="transition:"]:has(video[src^="https://m.media-amazon.com"]),
            html:not([data-tp9-off="1"]) .video-player__overlay .player-overlay-background:has(> div[class^="Layout-"] > div[class^="Layout-"] > div[class^="Layout-"] > a:is([href*="/how-to-allow-ads-browser"], [href="https://www.twitch.tv/turbo"])) {
                display: none !important;
            }
            html:not([data-tp9-off="1"]) .video-player--stream-display-ad_lower-third,
            html:not([data-tp9-off="1"]) .video-player--stream-display-ad_squeezeback,
            html:not([data-tp9-off="1"]) .video-player--stream-display-ad_vertical-video,
            html:not([data-tp9-off="1"]) .video-player--stream-display-ad_left-third {
                width: 100% !important;
                height: 100% !important;
                max-width: 100% !important;
                max-height: 100% !important;
                inset: 0 !important;
                inset-inline-start: 0 !important;
                inset-inline-end: 0 !important;
                top: 0 !important;
                left: 0 !important;
                right: 0 !important;
                bottom: 0 !important;
                transform: none !important;
            }

        `;

        document.head.appendChild(style);
    }

    function injectStatsCSS() {
        if (document.getElementById('tp9s-style')) {
            return;
        }

        var style = document.createElement('style');

        style.id = 'tp9s-style';

        style.textContent = `

            #tp9-stats {
                display: none;
                position: fixed;
                inset: 0;
                z-index: 2147483647;
                font-family:
                    "Inter", Arial, sans-serif;
                color: #efeff1;
                background: #0a0a0c;
            }

            .tp9s-sidebar {
                width: 230px;
                flex: 0 0 auto;
                background: #0d0d10;
                border-right: 1px solid rgba(255,255,255,.08);
                padding: 18px 14px;
                display: flex;
                flex-direction: column;
                overflow-y: auto;
            }

            .tp9s-brand {
                display: flex;
                align-items: center;
                gap: 10px;
                margin-bottom: 22px;
                padding: 0 6px;
            }

            .tp9s-brand-icon {
                width: 34px;
                height: 34px;
                border-radius: 9px;
                background:
                    linear-gradient(135deg, #9147ff, #772ce8);
                display: flex;
                align-items: center;
                justify-content: center;
                font-weight: bold;
            }

            .tp9s-brand-title {
                font-size: 13px;
                font-weight: 800;
                letter-spacing: .5px;
            }

            /* La version se lit d'un coup d'œil, sans ouvrir
               Tampermonkey : c'est la première chose qu'on
               demande à quelqu'un qui signale un bug. */
            .tp9s-brand-version {
                display: inline-block;
                margin-left: 6px;
                padding: 1px 5px;
                border-radius: 4px;
                background: rgba(145,71,255,.18);
                color: #bf94ff;
                font-size: 9px;
                font-weight: 700;
                letter-spacing: .4px;
                vertical-align: middle;
            }

            .tp9s-brand-sub .tp9-lang {
                display: inline-flex;
                gap: 5px;
                margin-left: 7px;
                vertical-align: middle;
            }
            .tp9s-brand-sub .tp9-lang-btn {
                padding: 0;
                border: 0;
                background: none;
                line-height: 0;
                border-radius: 2px;
                cursor: pointer;
                opacity: .4;
                filter: grayscale(.6);
                transition: opacity .15s, filter .15s, box-shadow .15s;
            }
            .tp9s-brand-sub .tp9-lang-btn:hover {
                opacity: .85;
                filter: none;
            }
            .tp9s-brand-sub .tp9-lang-btn.tp9-lang-on {
                opacity: 1;
                filter: none;
                box-shadow: 0 0 0 1px rgba(255,255,255,.6);
            }
            .tp9s-brand-sub .tp9-lang-btn svg {
                display: block;
                border-radius: 2px;
            }

            .tp9s-brand-sub {
                font-size: 10px;
                color: #888;
                letter-spacing: .5px;
            }

            .tp9s-nav-group-title {
                font-size: 10px;
                color: #666;
                letter-spacing: 1px;
                margin: 14px 8px 6px;
            }

            .tp9s-nav-group {
                display: flex;
                flex-direction: column;
                gap: 2px;
            }

            .tp9s-nav-item {
                display: flex;
                align-items: center;
                gap: 10px;
                padding: 9px 10px;
                border: 0;
                border-radius: 8px;
                background: transparent;
                color: #ccc;
                font-size: 13px;
                font-weight: 600;
                text-align: left;
                cursor: pointer;
                width: 100%;
            }

            .tp9s-nav-item:hover {
                background: rgba(255,255,255,.06);
                color: white;
            }

            .tp9s-nav-active {
                background: rgba(145,71,255,.16) !important;
                color: #bf94ff !important;
            }

            .tp9s-nav-icon {
                width: 18px;
                text-align: center;
            }

            .tp9s-close-btn {
                margin-top: auto;
                padding: 10px;
                border: 1px solid rgba(255,255,255,.12);
                border-radius: 8px;
                background: transparent;
                color: #aaa;
                cursor: pointer;
                font-size: 12px;
            }

            .tp9s-close-btn:hover {
                background: rgba(255,255,255,.06);
                color: white;
            }

            .tp9s-main {
                flex: 1;
                display: flex;
                flex-direction: column;
                background: #0a0a0c;
                overflow: hidden;
                min-width: 0;
            }

            .tp9s-topbar {
                display: flex;
                align-items: center;
                justify-content: space-between;
                padding: 20px 28px;
                border-bottom: 1px solid rgba(255,255,255,.08);
            }

            .tp9s-page-title {
                font-size: 22px;
                font-weight: 800;
                letter-spacing: .5px;
            }

            .tp9s-page-sub {
                font-size: 12px;
                color: #888;
                margin-top: 3px;
            }

            .tp9s-topbar-actions {
                display: flex;
                align-items: center;
                gap: 10px;
            }

            .tp9s-topbar-actions button {
                display: flex;
                align-items: center;
                justify-content: center;
                border: 1px solid rgba(255,255,255,.09);
                background: rgba(255,255,255,.05);
                color: #ccc;
                width: 36px;
                height: 36px;
                border-radius: 9px;
                cursor: pointer;
                font-size: 15px;
                line-height: 1;
                transition:
                    background-color .15s ease,
                    border-color .15s ease,
                    color .15s ease,
                    transform .1s ease;
            }

            .tp9s-topbar-actions button:hover {
                background: rgba(255,255,255,.11);
                border-color: rgba(255,255,255,.18);
                color: white;
            }

            .tp9s-topbar-actions button:active {
                transform: scale(.92);
            }

            .tp9s-close {
                font-size: 19px;
                font-weight: 600;
            }

            .tp9s-refresh:hover {
                background: rgba(145,71,255,.16);
                border-color: rgba(145,71,255,.4);
                color: #bf94ff;
            }

            .tp9s-refresh.tp9s-spinning {
                animation: tp9s-spin .6s ease-in-out;
                pointer-events: none;
                background: rgba(145,71,255,.16);
                border-color: rgba(145,71,255,.4);
                color: #bf94ff;
            }

            @keyframes tp9s-spin {
                from { transform: rotate(0deg); }
                to { transform: rotate(360deg); }
            }

            .tp9s-reset-stats:hover {
                background: rgba(255,70,70,.14);
                border-color: rgba(255,70,70,.4);
                color: #ff8a8a;
            }

            .tp9s-content {
                flex: 1;
                overflow-y: auto;
                padding: 24px 28px;
            }

            .tp9s-cards {
                display: grid;
                grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
                gap: 14px;
                margin-bottom: 20px;
            }

            .tp9s-cards-secondary {
                margin-top: 16px;
                margin-bottom: 4px;
            }

            .tp9s-card-icon img {
                width: 100%;
                height: 100%;
                border-radius: 7px;
                object-fit: cover;
            }

            .tp9s-card {
                background: rgba(255,255,255,.04);
                border: 1px solid rgba(255,255,255,.06);
                border-radius: 12px;
                padding: 16px;
            }

            .tp9s-card-top {
                display: flex;
                align-items: center;
                justify-content: space-between;
                margin-bottom: 10px;
            }

            .tp9s-card-label {
                font-size: 10px;
                color: #888;
                letter-spacing: .5px;
                font-weight: 700;
            }

            .tp9s-card-icon {
                width: 26px;
                height: 26px;
                border-radius: 7px;
                background: rgba(145,71,255,.14);
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: 13px;
            }

            .tp9s-card-value {
                font-size: 26px;
                font-weight: 800;
            }

            .tp9s-card-top-right {
                display: flex;
                align-items: center;
                gap: 7px;
            }

            .tp9s-card-live {
                display: inline-flex;
                align-items: center;
                gap: 5px;
                padding: 3px 8px;
                border-radius: 999px;
                background: color-mix(in srgb, var(--accent) 20%, transparent);
                color: var(--accent);
                font-size: 10.5px;
                font-weight: 800;
                white-space: nowrap;
            }

            .tp9s-card-live-dot {
                width: 6px;
                height: 6px;
                border-radius: 50%;
                background: currentColor;
                animation: tp9s-live-pulse 2s ease-out infinite;
            }

            @keyframes tp9s-live-pulse {
                0% { opacity: 1; box-shadow: 0 0 0 0 currentColor; }
                70% { opacity: .55; box-shadow: 0 0 0 5px transparent; }
                100% { opacity: 1; box-shadow: 0 0 0 0 transparent; }
            }

            .tp9s-card-sub {
                font-size: 11px;
                color: #777;
                margin-top: 4px;
            }

            .tp9s-note {
                display: flex;
                align-items: flex-start;
                gap: 8px;
                background: rgba(145,71,255,.08);
                border: 1px solid rgba(145,71,255,.2);
                border-radius: 10px;
                padding: 11px 14px;
                margin-bottom: 16px;
                font-size: 11.5px;
                line-height: 1.5;
                color: #cbb8f2;
            }

            .tp9s-note strong {
                color: #efe0ff;
            }

            .tp9s-note-ok {
                background: rgba(0,208,132,.08);
                border-color: rgba(0,208,132,.22);
                color: #a6e3c6;
            }

            .tp9s-note-ok strong {
                color: #dcfff0;
            }

            .tp9s-panel {
                background: rgba(255,255,255,.03);
                border: 1px solid rgba(255,255,255,.06);
                border-radius: 12px;
                padding: 18px;
                margin-bottom: 16px;
            }

            .tp9s-panel-title-row {
                display: flex;
                align-items: center;
                justify-content: space-between;
                margin-bottom: 10px;
            }

            .tp9s-panel-title {
                font-size: 14px;
                font-weight: 700;
            }

            .tp9s-panel-sub {
                font-size: 11px;
                color: #888;
                margin-bottom: 12px;
            }

            .tp9s-rank-row {
                display: grid;
                grid-template-columns: 40px 1fr 90px 90px;
                align-items: center;
                padding: 10px 8px;
                border-bottom: 1px solid rgba(255,255,255,.05);
                font-size: 13px;
            }

            .tp9s-rank-row:last-child {
                border-bottom: 0;
            }

            .tp9s-rank-pos {
                color: #9147ff;
                font-weight: 700;
            }

            .tp9s-rank-latency {
                color: #00d084;
                font-weight: 600;
                text-align: right;
            }

            .tp9s-rank-usage {
                color: #888;
                font-size: 11px;
                text-align: right;
            }

            .tp9s-empty {
                padding: 30px 10px;
                text-align: center;
                color: #666;
                font-size: 13px;
            }

            .tp9s-table {
                width: 100%;
                overflow-x: auto;
            }

            .tp9s-table-row {
                display: grid;
                grid-template-columns: 34px 1.4fr 1fr 1fr 1fr 1.2fr;
                gap: 8px;
                padding: 10px 8px;
                border-bottom: 1px solid rgba(255,255,255,.05);
                font-size: 12px;
                align-items: center;
            }

            .tp9s-table-row-relais {
                grid-template-columns:
                    30px 1.2fr .5fr 1.15fr .8fr .85fr .6fr .7fr 1fr;
            }

            .tp9s-td-latency {
                display: flex;
                align-items: center;
                gap: 6px;
                font-weight: 700;
            }

            .tp9s-td-live {
                font-weight: 700;
            }

            .tp9s-spark-wrap {
                display: inline-flex;
                align-items: center;
                opacity: .75;
                transition: opacity .15s ease;
            }

            .tp9s-table-row:hover .tp9s-spark-wrap {
                opacity: 1;
            }

            .tp9s-spark {
                display: block;
                overflow: visible;
            }

            .tp9s-td-score {
                font-weight: 800;
                color: #bf94ff;
            }

            .tp9s-table-head .tp9s-td-score {
                font-weight: 700;
                color: #888;
            }

            .tp9s-td-rank {
                text-align: center;
                font-size: 13px;
                font-weight: 700;
                color: #777;
            }

            .tp9s-sortable {
                cursor: pointer;
                user-select: none;
                display: flex;
                align-items: center;
                gap: 4px;
                transition: color .12s ease;
            }

            .tp9s-sortable:hover {
                color: #ddd;
            }

            .tp9s-sort-active {
                color: #bf94ff;
            }

            .tp9s-sort-arrow {
                font-size: 8px;
            }

            .tp9s-table-row:last-child {
                border-bottom: 0;
            }

            .tp9s-table-head {
                color: #888;
                font-size: 10px;
                letter-spacing: .5px;
                font-weight: 700;
            }

            .tp9s-td-name {
                font-weight: 600;
                color: #fff;
            }

            .tp9s-clear-logs {
                border: 1px solid rgba(255,255,255,.12);
                background: transparent;
                color: #ff6b6b;
                border-radius: 6px;
                padding: 7px 10px;
                font-size: 11px;
                cursor: pointer;
            }

            .tp9s-clear-logs {
                display: inline-flex;
                align-items: center;
                gap: 6px;
            }

            .tp9s-clear-logs:hover {
                background: rgba(255,70,70,.12);
            }

            .tp9s-log-actions {
                display: flex;
                align-items: center;
                gap: 10px;
            }

            .tp9s-log-detailed {
                position: relative;
                display: inline-flex;
                align-items: center;
                gap: 8px;
                padding: 6px 10px;
                border: 1px solid rgba(255,255,255,.12);
                border-radius: 6px;
                color: #ccc;
                font-size: 11px;
                font-weight: 600;
                cursor: pointer;
                user-select: none;
                transition: background-color .12s ease;
            }

            .tp9s-log-detailed:hover {
                background: rgba(255,255,255,.06);
            }

            .tp9s-log-detailed input {
                position: absolute;
                width: 0;
                height: 0;
                opacity: 0;
            }

            .tp9s-log-detailed-track {
                position: relative;
                flex: none;
                width: 28px;
                height: 16px;
                border-radius: 999px;
                background: rgba(255,255,255,.16);
                transition: background-color .15s ease;
            }

            .tp9s-log-detailed-track::before {
                content: '';
                position: absolute;
                top: 2px;
                left: 2px;
                width: 12px;
                height: 12px;
                border-radius: 50%;
                background: #ccc;
                transition: transform .15s ease, background-color .15s ease;
            }

            .tp9s-log-detailed input:checked + .tp9s-log-detailed-track {
                background: linear-gradient(135deg, #a970ff, #772ce8);
            }

            .tp9s-log-detailed input:checked + .tp9s-log-detailed-track::before {
                transform: translateX(12px);
                background: #fff;
            }

            .tp9s-log-detailed input:focus-visible + .tp9s-log-detailed-track {
                outline: 2px solid #9147ff;
                outline-offset: 2px;
            }

            .tp9s-clear-logs svg,
            .tp9s-topbar-actions button svg {
                display: block;
            }

            .tp9s-table-row-streamers {
                grid-template-columns: 34px 1.4fr 1fr .8fr .8fr 1fr 1.2fr 44px;
            }

            .tp9s-table-row-antipub {
                grid-template-columns: 34px 1.4fr 1.3fr .8fr 1.1fr 1fr;
            }

            .tp9s-adshare {
                display: inline-flex;
                align-items: center;
                gap: 8px;
                font-variant-numeric: tabular-nums;
            }

            .tp9s-adshare-bar {
                flex: none;
                width: 52px;
                height: 5px;
                border-radius: 3px;
                background: rgba(255,255,255,.08);
                overflow: hidden;
            }

            .tp9s-adshare-bar i {
                display: block;
                height: 100%;
                border-radius: inherit;
                background: #00e57a;
            }

            .tp9s-adshare b {
                font-weight: 700;
            }

            .tp9-ad-medal {
                margin-left: 6px;
                font-size: 14px;
                line-height: 1;
                cursor: help;
            }

            .tp9s-adshare-high .tp9s-adshare-bar i {
                background: #ff9f43;
            }

            .tp9s-adshare-high b {
                color: #ffb561;
            }

            .tp9s-table-row-adlog {
                grid-template-columns: 1.1fr 1.2fr .8fr .7fr 1.4fr;
            }

            /* En cours de lecture. Un fond vert très dilué plutôt
               qu'une couleur de texte : la ligne se repère en
               balayant le tableau, sans rien rendre moins lisible,
               et le liseré de gauche la retrouve même quand le
               tableau défile sous l'en-tête. */

            .tp9s-table-row.tp9s-row-live {
                background:
                    linear-gradient(
                        90deg,
                        rgba(0, 208, 132, .16) 0%,
                        rgba(0, 208, 132, .05) 45%,
                        rgba(0, 208, 132, 0) 100%
                    );
                box-shadow: inset 2px 0 0 #00d084;
            }

            .tp9s-table-row.tp9s-row-live .tp9s-td-strong {
                color: #4dffb8;
            }

            /* Le point vert n'existe que sur ces lignes-là : ailleurs
               il ne dirait rien, et il prendrait quand même sa place
               à côté du nom. */

            .tp9s-live-dot {
                display: none;
                width: 7px;
                height: 7px;
                flex: none;
                border-radius: 50%;
                background: #00d084;
            }

            .tp9s-row-live .tp9s-live-dot {
                display: inline-block;
                animation: tp9s-live-pulse 1.6s ease-in-out infinite;
            }

            @keyframes tp9s-live-pulse {
                0%, 100% {
                    opacity: 1;
                    box-shadow: 0 0 0 0 rgba(0, 208, 132, .55);
                }

                50% {
                    opacity: .55;
                    box-shadow: 0 0 0 4px rgba(0, 208, 132, 0);
                }
            }

            @media (prefers-reduced-motion: reduce) {
                .tp9s-row-live .tp9s-live-dot {
                    animation: none;
                }
            }

            .tp9s-streamer-delete {
                width: 26px;
                height: 26px;
                padding: 0;
                display: flex;
                align-items: center;
                justify-content: center;
                border: 1px solid rgba(255,255,255,.08);
                border-radius: 50%;
                background: rgba(255,255,255,.04);
                color: #8a7580;
                cursor: pointer;
                transition:
                    background-color .15s ease,
                    border-color .15s ease,
                    color .15s ease,
                    transform .1s ease;
            }

            .tp9s-streamer-delete:hover {
                background: rgba(255,70,70,.16);
                border-color: rgba(255,70,70,.4);
                color: #ff8a8a;
            }

            .tp9s-streamer-delete:active {
                transform: scale(.92);
            }

            .tp9s-session-row {
                grid-template-columns: 150px 1fr 76px;
            }

            .tp9s-logs {
                max-height: 60vh;
                overflow-y: auto;
            }

            .tp9s-log-filters {
                display: flex;
                align-items: center;
                flex-wrap: wrap;
                gap: 10px;
                margin-bottom: 12px;
            }

            .tp9s-log-level-btn {
                display: inline-flex;
                align-items: center;
                gap: 6px;
            }

            .tp9s-log-level-count {
                opacity: .7;
                font-size: 10px;
                font-variant-numeric: tabular-nums;
            }

            .tp9s-log-search {
                flex: 1 1 200px;
                min-width: 160px;
                padding: 7px 11px;
                border: 1px solid rgba(255,255,255,.1);
                border-radius: 8px;
                outline: none;
                background: rgba(0,0,0,.3);
                color: #efeff1;
                font-family: inherit;
                font-size: 12px;
                transition:
                    border-color .12s ease,
                    background-color .12s ease;
            }

            .tp9s-log-search:focus {
                border-color: #9147ff;
                background: rgba(0,0,0,.45);
            }

            .tp9s-log-search::placeholder {
                color: #6f6f7a;
            }

            .tp9s-log-row {
                display: flex;
                align-items: baseline;
                gap: 8px;
                padding: 6px 4px;
                font-size: 12px;
                border-bottom: 1px solid rgba(255,255,255,.04);
            }

            .tp9s-log-time {
                color: #666;
                font-size: 10px;
                flex: 0 0 auto;
            }

            .tp9s-log-msg {
                color: #ccc;
            }

            .tp9s-log-error .tp9s-log-msg {
                color: #ff8a8a;
            }

            .tp9s-log-warn .tp9s-log-msg {
                color: #ffcf7a;
            }

            .tp9s-log-success .tp9s-log-msg {
                color: #7ae8b0;
            }

            /* =====================================================
               REDESIGN — animations, barres, accents, avatars
            ===================================================== */

            .tp9s-content::-webkit-scrollbar,
            .tp9s-logs::-webkit-scrollbar,
            .tp9s-sidebar::-webkit-scrollbar {
                width: 8px;
            }

            .tp9s-content::-webkit-scrollbar-thumb,
            .tp9s-logs::-webkit-scrollbar-thumb,
            .tp9s-sidebar::-webkit-scrollbar-thumb {
                background: rgba(255,255,255,.12);
                border-radius: 8px;
            }

            @keyframes tp9s-fade-in {
                from {
                    opacity: 0;
                    transform: translateY(6px);
                }

                to {
                    opacity: 1;
                    transform: translateY(0);
                }
            }

            .tp9s-fade {
                animation: tp9s-fade-in .28s ease;
            }

            .tp9s-card {
                position: relative;
                overflow: hidden;
                transition:
                    transform .18s ease,
                    box-shadow .18s ease,
                    border-color .18s ease;
                --accent: #9147ff;
            }

            .tp9s-card::before {
                content: '';
                position: absolute;
                top: 0;
                left: 0;
                right: 0;
                height: 3px;
                background: var(--accent);
                opacity: .85;
            }

            .tp9s-card:hover {
                transform: translateY(-3px);
                border-color: rgba(255,255,255,.14);
                box-shadow: 0 10px 24px rgba(0,0,0,.35);
            }

            .tp9s-card-icon {
                background: color-mix(in srgb, var(--accent) 22%, transparent);
                color: var(--accent);
            }

            .tp9s-card-value {
                background:
                    linear-gradient(135deg, #fff, rgba(255,255,255,.7));
                -webkit-background-clip: text;
                background-clip: text;
                -webkit-text-fill-color: transparent;
            }

            /* ---- classement en liste (Vue d'ensemble) ---- */

            .tp9s-lead-row {
                display: grid;
                grid-template-columns: 34px 1fr 90px 100px 70px;
                align-items: center;
                gap: 10px;
                padding: 10px 6px;
            }

            .tp9s-lead-row + .tp9s-lead-row {
                border-top: 1px solid rgba(255,255,255,.05);
            }

            .tp9s-lead-rank {
                display: flex;
                align-items: center;
                justify-content: center;
                width: 24px;
                height: 24px;
                margin: 0 auto;
                border-radius: 50%;
                background: rgba(255,255,255,.06);
                color: #777;
                font-size: 11px;
                font-weight: 700;
            }

            .tp9s-lead-row:nth-child(-n+3) .tp9s-lead-rank {
                background: transparent;
                font-size: 16px;
            }

            .tp9s-lead-name {
                font-size: 12.5px;
                font-weight: 600;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }

            .tp9s-lead-latency {
                font-size: 12.5px;
                font-weight: 700;
                text-align: right;
                white-space: nowrap;
            }

            .tp9s-lead-rate {
                font-size: 11px;
                color: #999;
                text-align: right;
                white-space: nowrap;
            }

            .tp9s-lead-usage {
                font-size: 10.5px;
                color: #888;
                text-align: right;
                white-space: nowrap;
            }

            /* ---- cartes / panneaux cliquables (Vue d'ensemble) ---- */

            .tp9s-card-clickable {
                cursor: pointer;
            }

            .tp9s-card-clickable:hover {
                border-color: color-mix(in srgb, var(--accent) 50%, transparent);
            }

            .tp9s-panel-link {
                flex: 0 0 auto;
                border: 0;
                background: transparent;
                padding: 4px 8px;
                border-radius: 999px;
                font-size: 11px;
                font-weight: 700;
                font-family: inherit;
                color: #bf94ff;
                white-space: nowrap;
                cursor: pointer;
                transition: background-color .12s ease;
            }

            .tp9s-panel-link:hover {
                background: rgba(145,71,255,.16);
            }

            /* ---- mini barre de progression (réussite / bande passante) ---- */

            .tp9s-progress {
                position: relative;
                height: 6px;
                width: 64px;
                border-radius: 4px;
                background: rgba(255,255,255,.08);
                overflow: hidden;
                display: inline-block;
                vertical-align: middle;
                margin-right: 6px;
            }

            .tp9s-progress-fill {
                position: absolute;
                inset: 0;
                width: 0%;
                border-radius: 4px;
                transition: width .5s ease;
            }

            .tp9s-progress-good .tp9s-progress-fill { background: #00d084; }
            .tp9s-progress-mid .tp9s-progress-fill  { background: #ffcf7a; }
            .tp9s-progress-bad .tp9s-progress-fill  { background: #ff6b6b; }

            .tp9s-td-flex {
                display: flex;
                align-items: center;
            }

            /* ---- avatars (bulle avec initiale) ---- */

            .tp9s-td-name-flex {
                display: flex;
                align-items: center;
                gap: 9px;
            }

            .tp9s-avatar {
                flex: 0 0 auto;
                width: 26px;
                height: 26px;
                border-radius: 50%;
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: 11px;
                font-weight: 800;
                color: #fff;
                background: linear-gradient(135deg, var(--accent, #9147ff), #4c1d95);
            }

            .tp9s-avatar-img {
                flex: 0 0 auto;
                width: 26px;
                height: 26px;
                border-radius: 50%;
                object-fit: cover;
            }

            /* ---- lignes de tableau modernisées ---- */

            .tp9s-table-row {
                border-radius: 8px;
                transition: background-color .12s ease;
            }

            .tp9s-table-row:not(.tp9s-table-head):hover {
                background: rgba(255,255,255,.035);
            }

            .tp9s-table-head {
                border-radius: 0;
            }

            /* ---- logs modernisés ---- */

            .tp9s-log-row {
                border-radius: 8px;
                padding: 9px 10px;
                transition: background-color .12s ease;
            }

            .tp9s-log-row:hover {
                background: rgba(255,255,255,.03);
            }

            .tp9s-log-icon {
                flex: 0 0 auto;
                width: 22px;
                height: 22px;
                border-radius: 50%;
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: 11px;
                background: rgba(255,255,255,.06);
            }

            /* ---- nav sidebar : indicateur actif ---- */

            .tp9s-nav-item {
                border-left: 3px solid transparent;
                transition:
                    background-color .12s ease,
                    border-color .12s ease,
                    color .12s ease;
            }

            .tp9s-nav-active {
                border-left-color: #9147ff;
            }

            /* ---- historique des messages (bouton + modale) ---- */

            .tp9s-backup-status {
                display: flex;
                align-items: flex-start;
                gap: 14px;
                padding-bottom: 14px;
                margin-bottom: 14px;
                border-bottom: 1px solid rgba(255,255,255,.06);
            }

            .tp9s-backup-icon {
                flex: 0 0 auto;
                width: 40px;
                height: 40px;
                border-radius: 11px;
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: 19px;
                background: color-mix(in srgb, var(--accent, #9147ff) 20%, transparent);
            }

            .tp9s-backup-desc {
                margin-top: 5px;
                color: #999;
                font-size: 12px;
                line-height: 1.5;
                max-width: 640px;
            }

            .tp9s-backup-hint {
                margin-top: 9px;
                padding: 8px 11px;
                border-radius: 8px;
                border-left: 2px solid var(--accent, #9147ff);
                background: rgba(255,255,255,.04);
                color: #a9a9a9;
                font-size: 11.5px;
                line-height: 1.45;
                max-width: 620px;
            }

            .tp9s-backup-meta {
                display: flex;
                flex-wrap: wrap;
                gap: 28px;
                margin-bottom: 16px;
            }

            .tp9s-backup-meta-label {
                display: block;
                font-size: 10px;
                font-weight: 700;
                letter-spacing: .5px;
                color: #777;
            }

            .tp9s-backup-meta-value {
                display: block;
                margin-top: 3px;
                font-size: 12.5px;
                font-weight: 600;
                color: #ddd;
            }

            .tp9s-backup-actions {
                display: flex;
                flex-wrap: wrap;
                gap: 8px;
            }

            .tp9s-backup-btn {
                border: 1px solid rgba(255,255,255,.1);
                border-radius: 9px;
                padding: 9px 14px;
                background: rgba(255,255,255,.05);
                color: #ddd;
                font-family: inherit;
                font-size: 12.5px;
                font-weight: 600;
                cursor: pointer;
                transition:
                    background-color .12s ease,
                    border-color .12s ease,
                    transform .1s ease;
            }

            .tp9s-backup-btn:hover {
                background: rgba(255,255,255,.1);
                border-color: rgba(255,255,255,.18);
            }

            .tp9s-backup-btn:active {
                transform: scale(.97);
            }

            .tp9s-backup-primary {
                background: linear-gradient(135deg, #9147ff, #772ce8) !important;
                border-color: transparent !important;
                color: #fff !important;
                box-shadow: 0 4px 14px rgba(145,71,255,.3);
            }

            .tp9s-backup-primary:hover {
                filter: brightness(1.1);
            }

            .tp9s-quarantine-badge {
                font-size: 11px;
                opacity: .85;
                cursor: help;
            }

            .tp9s-msg-count {
                border: 0;
                background: rgba(145,71,255,.14);
                color: #bf94ff;
                font: inherit;
                font-weight: 700;
                padding: 3px 9px;
                border-radius: 999px;
                cursor: pointer;
                transition: background-color .12s ease;
            }

            .tp9s-msg-count:hover {
                background: rgba(145,71,255,.26);
            }

            #tp9-chat-modal {
                display: none;
                position: fixed;
                inset: 0;
                z-index: 2147483647;
                align-items: center;
                justify-content: center;
                font-family: "Inter", Arial, sans-serif;
            }

            .tp9-chat-modal-backdrop {
                position: absolute;
                inset: 0;
                background: rgba(0,0,0,.6);
            }

            .tp9-chat-modal-box {
                position: relative;
                width: min(480px, 90vw);
                max-height: 70vh;
                display: flex;
                flex-direction: column;
                background: #0d0d10;
                border: 1px solid rgba(255,255,255,.1);
                border-radius: 14px;
                box-shadow: 0 20px 60px rgba(0,0,0,.6);
                overflow: hidden;
            }

            .tp9-chat-modal-header {
                display: flex;
                align-items: center;
                justify-content: space-between;
                padding: 14px 16px;
                border-bottom: 1px solid rgba(255,255,255,.08);
            }

            .tp9-chat-modal-title {
                font-size: 13px;
                font-weight: 700;
                color: #efeff1;
            }

            .tp9-chat-modal-close {
                border: 0;
                background: transparent;
                color: #aaa;
                font-size: 20px;
                cursor: pointer;
            }

            .tp9-chat-modal-close:hover {
                color: white;
            }

            .tp9-chat-modal-list {
                overflow-y: auto;
                max-height: 264px;
                padding: 8px 10px;
            }

            .tp9-chat-modal-row {
                display: flex;
                gap: 10px;
                padding: 7px 6px;
                border-bottom: 1px solid rgba(255,255,255,.04);
                font-size: 12.5px;
            }

            .tp9-chat-modal-row:last-child {
                border-bottom: 0;
            }

            .tp9-chat-modal-time {
                flex: 0 0 auto;
                color: #777;
                font-size: 10.5px;
                white-space: nowrap;
                padding-top: 1px;
            }

            .tp9-chat-modal-text {
                color: #ddd;
                word-break: break-word;
            }

            /* =====================================================
               HABITUDES — heatmap 7 jours x 24 heures
            ===================================================== */

            .tp9s-heat-grid {
                display: grid;
                grid-template-columns: 74px repeat(24, minmax(0, 1fr)) 58px;
                gap: 3px;
                align-items: center;
            }

            .tp9s-heat-day {
                font-size: 11px;
                color: #999;
                white-space: nowrap;
            }

            .tp9s-heat-hour {
                font-size: 9px;
                color: #666;
                text-align: center;
            }

            .tp9s-heat-cell {
                position: relative;
                aspect-ratio: 1 / 1;
                border-radius: 3px;
                background: rgba(255,255,255,.04);
                transition: transform .1s ease, box-shadow .1s ease;
            }

            .tp9s-heat-cell:hover {
                transform: scale(1.4);
                box-shadow: 0 0 0 1px rgba(255,255,255,.45);
                z-index: 1;
            }

            .tp9s-heat-l1 { background: rgba(145,71,255,.3); }
            .tp9s-heat-l2 { background: rgba(145,71,255,.52); }
            .tp9s-heat-l3 { background: rgba(145,71,255,.76); }
            .tp9s-heat-l4 { background: #a970ff; }

            .tp9s-heat-total {
                font-size: 10.5px;
                color: #888;
                text-align: right;
                white-space: nowrap;
            }

            .tp9s-heat-legend {
                display: flex;
                align-items: center;
                justify-content: flex-end;
                gap: 5px;
                margin-top: 12px;
                font-size: 10.5px;
                color: #777;
            }

            .tp9s-heat-legend .tp9s-heat-cell {
                display: inline-block;
                width: 11px;
                height: 11px;
                aspect-ratio: auto;
            }

            .tp9s-heat-legend .tp9s-heat-cell:hover {
                transform: none;
                box-shadow: none;
            }

            .tp9s-bar-row {
                display: grid;
                grid-template-columns: 96px 1fr 76px;
                gap: 12px;
                align-items: center;
                padding: 7px 0;
                font-size: 12px;
                color: #ccc;
            }

            .tp9s-bar-value {
                text-align: right;
                color: #bbb;
                font-weight: 600;
            }

            .tp9s-chart-controls {
                display: flex;
                align-items: center;
                flex-wrap: wrap;
                gap: 14px;
            }

            .tp9s-chart-range {
                display: flex;
                gap: 6px;
            }

            .tp9s-chart-range-btn {
                background: rgba(255,255,255,.05);
                border: 1px solid rgba(255,255,255,.08);
                color: #ccc;
                border-radius: 8px;
                padding: 5px 10px;
                font-size: 11px;
                font-weight: 600;
                cursor: pointer;
                transition: background .15s, color .15s;
            }

            .tp9s-chart-range-btn:hover {
                background: rgba(255,255,255,.1);
            }

            .tp9s-chart-range-active {
                background: var(--tp9-chart-color, #9147ff);
                border-color: var(--tp9-chart-color, #9147ff);
                color: #fff;
                box-shadow:
                    0 2px 10px var(--tp9-chart-glow, rgba(145,71,255,.45));
            }

            .tp9s-chart-canvas {
                position: relative;
                width: 100%;
                height: 160px;
                margin-top: 4px;
            }

            .tp9s-chart-svg {
                width: 100%;
                height: 100%;
                display: block;
                overflow: visible;
                cursor: crosshair;
            }

            .tp9s-chart-area {
                fill: url(#tp9sChartFill);
                stroke: none;
            }

            .tp9s-chart-line {
                fill: none;
                stroke: url(#tp9sChartStroke);
                stroke-width: 2.5px;
                stroke-linecap: round;
                stroke-linejoin: round;
                filter:
                    drop-shadow(0 2px 6px var(--tp9-chart-glow, rgba(145,71,255,.45)));
            }

            .tp9s-chart-axis-label {
                fill: #777;
                font-size: 9.5px;
                font-family: "Inter", Arial, sans-serif;
            }

            .tp9s-chart-axis-label-y {
                fill: #6b6b6b;
            }

            .tp9s-chart-grid-line {
                stroke: rgba(255,255,255,.07);
                stroke-width: 1px;
                stroke-dasharray: 3 5;
            }

            .tp9s-chart-grid-base {
                stroke: rgba(255,255,255,.12);
                stroke-dasharray: none;
            }

            .tp9s-chart-hover {
                opacity: 0;
                transition: opacity .12s ease;
                pointer-events: none;
            }

            .tp9s-chart-hovering .tp9s-chart-hover {
                opacity: 1;
            }

            .tp9s-chart-hover-line {
                stroke: rgba(255,255,255,.28);
                stroke-width: 1;
                stroke-dasharray: 3 3;
            }

            .tp9s-chart-hover-dot {
                fill: #fff;
                stroke: var(--tp9-chart-color, #9147ff);
                stroke-width: 2.5px;
                filter:
                    drop-shadow(0 0 4px var(--tp9-chart-glow-strong, rgba(145,71,255,.8)));
            }

            .tp9s-chart-tooltip {
                position: absolute;
                left: 0;
                top: 0;
                transform: translate(-50%, -130%);
                padding: 5px 9px;
                border-radius: 7px;
                background: #17171c;
                border: 1px solid rgba(255,255,255,.12);
                color: #efeff1;
                font-size: 11px;
                font-weight: 600;
                white-space: nowrap;
                pointer-events: none;
                opacity: 0;
                transition: opacity .12s ease;
                box-shadow: 0 6px 18px rgba(0,0,0,.4);
                z-index: 2;
            }

            .tp9s-chart-tooltip-left {
                transform: translate(-100%, -130%);
            }

            .tp9s-chart-hovering .tp9s-chart-tooltip {
                opacity: 1;
            }

            /* =====================================================
               MICRO-INTERACTIONS
               -----------------------------------------------------
               Un seul jeu de variables pour tous les mouvements :
               il suffit de les neutraliser une fois pour respecter
               "réduire les animations" du système. Rien d'autre que
               transform / opacity / box-shadow, donc composé par le
               GPU et sans recalcul de mise en page — ça compte, le
               dashboard se reconstruit plusieurs fois par minute.
            ===================================================== */

            :root {
                --tp9-lift: translateY(-1px);
                --tp9-press: scale(.97);
                --tp9-press-wide: scale(.99);
                --tp9-pop: scale(1.08);
                --tp9-press-pop: scale(.9);
                --tp9-slide: translateX(2px);
            }

            .tp9s-nav-item:hover {
                transform: var(--tp9-slide);
            }

            /* Toujours APRÈS le :hover : il reste actif pendant le
               clic et gagnerait sinon la cascade. */

            .tp9s-nav-item:active {
                transform: var(--tp9-press-wide);
            }

            .tp9s-close-btn {
                transition:
                    background-color .12s ease,
                    color .12s ease,
                    transform .12s ease;
            }

            .tp9s-close-btn:hover {
                transform: var(--tp9-lift);
            }

            .tp9s-close-btn:active {
                transform: var(--tp9-press-wide);
            }

            .tp9s-topbar-actions button:hover {
                transform: var(--tp9-pop);
            }

            .tp9s-topbar-actions button:active {
                transform: var(--tp9-press-pop);
            }

            .tp9s-panel-link {
                transition:
                    background-color .12s ease,
                    transform .12s ease;
            }

            .tp9s-panel-link:hover {
                transform: var(--tp9-lift);
            }

            .tp9s-panel-link:active {
                transform: var(--tp9-press);
            }

            .tp9s-chart-range-btn {
                transition:
                    background-color .12s ease,
                    border-color .12s ease,
                    color .12s ease,
                    box-shadow .12s ease,
                    transform .12s ease;
            }

            .tp9s-chart-range-btn:hover {
                transform: var(--tp9-lift);
            }

            .tp9s-chart-range-btn:active {
                transform: var(--tp9-press);
            }

            /* .tp9s-chart-range-btn:hover (0,2,0) l emporte sur
               .tp9s-chart-range-active (0,1,0) : sans cette regle,
               survoler le bouton actif lui ferait perdre la couleur
               de la courbe au profit du gris de survol. */

            .tp9s-chart-range-active:hover {
                background: var(--tp9-chart-color, #9147ff);
                filter: brightness(1.12);
            }

            .tp9s-backup-btn:hover {
                transform: var(--tp9-lift);
                box-shadow: 0 3px 10px rgba(0,0,0,.3);
            }

            .tp9s-backup-primary:hover {
                box-shadow: 0 6px 18px rgba(145,71,255,.45);
            }

            .tp9s-backup-btn:active {
                transform: var(--tp9-press);
                box-shadow: none;
            }

            .tp9s-clear-logs {
                transition:
                    background-color .12s ease,
                    transform .12s ease;
            }

            .tp9s-clear-logs:hover {
                transform: var(--tp9-lift);
            }

            .tp9s-clear-logs:active {
                transform: var(--tp9-press);
            }

            .tp9s-msg-count {
                transition:
                    background-color .12s ease,
                    transform .12s ease;
            }

            .tp9s-msg-count:hover {
                transform: var(--tp9-lift);
            }

            .tp9s-msg-count:active {
                transform: var(--tp9-press);
            }

            .tp9s-streamer-delete:hover {
                transform: var(--tp9-pop);
            }

            .tp9s-streamer-delete:active {
                transform: var(--tp9-press-pop);
            }

            .tp9s-table-row {
                transition:
                    background-color .12s ease,
                    transform .12s ease;
            }

            .tp9s-table-row:not(.tp9s-table-head):hover {
                transform: var(--tp9-slide);
            }

            .tp9s-sortable:active {
                transform: var(--tp9-press-wide);
            }

            .tp9s-card-clickable:active {
                transform: var(--tp9-lift);
            }

            .tp9-chat-modal-close {
                transition: color .12s ease, transform .12s ease;
            }

            .tp9-chat-modal-close:hover {
                transform: var(--tp9-pop);
            }

            .tp9-chat-modal-close:active {
                transform: var(--tp9-press-pop);
            }

            @media (prefers-reduced-motion: reduce) {
                :root {
                    --tp9-lift: none;
                    --tp9-press: none;
                    --tp9-press-wide: none;
                    --tp9-pop: none;
                    --tp9-press-pop: none;
                    --tp9-slide: none;
                }

                /* Mouvements antérieurs aux variables. */

                .tp9s-card:hover,
                .tp9s-heat-cell:hover {
                    transform: none;
                }

                /* La pastille de débit reste lisible sans clignoter. */

                .tp9s-card-live-dot {
                    animation: none;
                }
            }

            /* =====================================================
               REDESIGN — profondeur et dégradés
               -----------------------------------------------------
               Même principe que côté menu : bloc écrit en dernier,
               effets portés par la couleur autant que par le
               mouvement.
            ===================================================== */

            :root {
                --tp9-lift: translateY(-2px);
                --tp9-press: scale(.96);
            }

            /* Le gris #0a0a0c était parfaitement plat. Trois halos
               très diffus posés sur un dégradé sombre suffisent à
               donner de la profondeur — et comme cartes et panneaux
               sont translucides, c'est ce fond qu'on aperçoit à
               travers eux.

               Volontairement AUCUN backdrop-filter sur les cartes :
               derrière elles il n'y a qu'un dégradé lisse, un flou
               n'y changerait rien de visible alors qu'il coûte cher
               à repeindre — or le contenu de cet onglet est
               entièrement reconstruit à chaque resynchro entre
               onglets. Le flou est réservé à la barre latérale et à
               la barre du haut, qui elles ne bougent jamais. */

            #tp9-stats {
                background:
                    radial-gradient(1100px 620px at 6% -14%,
                        rgba(145,71,255,.2), transparent 60%),
                    radial-gradient(900px 520px at 104% 2%,
                        rgba(31,156,240,.12), transparent 58%),
                    radial-gradient(760px 520px at 52% 118%,
                        rgba(145,71,255,.1), transparent 60%),
                    linear-gradient(175deg, #101018, #0a0a0c 55%, #08080a);
            }

            .tp9s-main {
                background: transparent;
            }

            .tp9s-sidebar {
                background:
                    linear-gradient(180deg,
                        rgba(16,16,22,.8),
                        rgba(10,10,12,.62));
                backdrop-filter: blur(12px);
                border-right-color: rgba(255,255,255,.06);
            }

            .tp9s-topbar {
                background:
                    linear-gradient(180deg,
                        rgba(145,71,255,.1),
                        rgba(10,10,12,.2));
                backdrop-filter: blur(8px);
            }

            .tp9s-brand-icon {
                box-shadow: 0 4px 14px rgba(145,71,255,.4);
            }

            .tp9s-card {
                background:
                    linear-gradient(160deg,
                        rgba(255,255,255,.065),
                        rgba(255,255,255,.012));
                border-color: rgba(255,255,255,.08);
            }

            .tp9s-card::before {
                background:
                    linear-gradient(90deg,
                        var(--accent),
                        color-mix(in srgb, var(--accent) 8%, transparent));
            }

            .tp9s-card:hover {
                border-color:
                    color-mix(in srgb, var(--accent) 42%, transparent);
                box-shadow:
                    0 12px 28px rgba(0,0,0,.42),
                    0 0 20px -6px color-mix(in srgb, var(--accent) 45%, transparent);
            }

            .tp9s-panel {
                background:
                    linear-gradient(160deg,
                        rgba(255,255,255,.042),
                        rgba(255,255,255,.008));
                border-color: rgba(255,255,255,.07);
                transition: border-color .15s ease;
            }

            .tp9s-panel:hover {
                border-color: rgba(255,255,255,.1);
            }

            .tp9s-nav-item:hover {
                background:
                    linear-gradient(90deg,
                        rgba(255,255,255,.1),
                        rgba(255,255,255,.02));
            }

            .tp9s-nav-active {
                background:
                    linear-gradient(90deg,
                        rgba(145,71,255,.3),
                        rgba(145,71,255,.05)) !important;
                box-shadow: inset 0 0 0 1px rgba(145,71,255,.16);
            }

            .tp9s-topbar-actions button {
                background:
                    linear-gradient(135deg,
                        rgba(255,255,255,.09),
                        rgba(255,255,255,.03));
            }

            .tp9s-topbar-actions button:hover {
                background:
                    linear-gradient(135deg,
                        rgba(255,255,255,.18),
                        rgba(255,255,255,.06));
                transform: var(--tp9-pop);
            }

            /* PAS de translation ici : le conteneur .tp9s-table a
               overflow-x: auto, et une ligne décalée de 2 px dépasse
               sa largeur — ça faisait apparaître une barre de
               défilement horizontale sous le tableau à chaque survol.
               Le dégradé marque déjà la ligne. */

            .tp9s-table-row:not(.tp9s-table-head):hover {
                background:
                    linear-gradient(90deg,
                        rgba(145,71,255,.13),
                        rgba(255,255,255,.02) 55%);
                transform: none;
            }

            .tp9s-lead-row {
                border-radius: 8px;
                transition: background-color .12s ease;
            }

            .tp9s-lead-row:hover {
                background:
                    linear-gradient(90deg,
                        rgba(145,71,255,.12),
                        rgba(255,255,255,.02) 55%);
            }

            .tp9s-backup-primary {
                background:
                    linear-gradient(120deg, #a970ff, #772ce8 55%, #5b21b6) !important;
                background-size: 200% 100% !important;
                background-position: 0 0 !important;
                transition:
                    background-position .35s ease,
                    box-shadow .15s ease,
                    transform .12s ease !important;
            }

            .tp9s-backup-primary:hover {
                filter: none;
                background-position: 100% 0 !important;
                transform: var(--tp9-lift);
                box-shadow: 0 8px 22px rgba(145,71,255,.45);
            }

            .tp9s-backup-btn:hover {
                background:
                    linear-gradient(135deg,
                        rgba(255,255,255,.16),
                        rgba(255,255,255,.05));
            }

            .tp9s-chart-range-btn:hover {
                background:
                    linear-gradient(135deg,
                        rgba(255,255,255,.14),
                        rgba(255,255,255,.04));
            }

            /* Même raison qu'ailleurs : .tp9s-chart-range-btn:hover
               (0,2,0) l'emporterait sur .tp9s-chart-range-active
               (0,1,0), et survoler le bouton actif lui ferait perdre
               la couleur de la mesure en cours. */

            .tp9s-chart-range-active:hover {
                background: var(--tp9-chart-color, #9147ff);
                filter: brightness(1.12);
            }

            /* =====================================================
               ÉTATS ENFONCÉS — voir la note côté menu : toujours
               après les :hover de ce bloc.
            ===================================================== */

            .tp9s-nav-item:active {
                transform: var(--tp9-press-wide);
            }

            .tp9s-topbar-actions button:active {
                transform: var(--tp9-press-pop);
            }

            .tp9s-backup-btn:active,
            .tp9s-backup-primary:active,
            .tp9s-chart-range-btn:active {
                transform: var(--tp9-press);
                box-shadow: none;
            }

            @media (prefers-reduced-motion: reduce) {
                :root {
                    --tp9-lift: none;
                    --tp9-press: none;
                }
            }

            /* =====================================================
               RETOURS D'USAGE — barres par jour, modale tchat
            ===================================================== */

            .tp9s-bar-label {
                display: flex;
                align-items: center;
                gap: 8px;
            }

            /* --bar est posé sur la barre elle-même (voir
               renderStatsHabitudes) : le dégradé part d'une version
               éclaircie de la couleur du jour et y revient, ce qui
               garde du relief sans inventer une seconde teinte. */

            /* =====================================================
               MODALE — HISTORIQUE DES MESSAGES
            ===================================================== */

            .tp9-chat-modal-backdrop {
                background: rgba(0,0,0,.66);
                backdrop-filter: blur(3px);
            }

            .tp9-chat-modal-box {
                width: min(560px, 92vw);
                max-height: 76vh;
                border-radius: 16px;
                border-color: rgba(255,255,255,.12);
                background:
                    radial-gradient(600px 300px at 0% 0%,
                        rgba(145,71,255,.14), transparent 60%),
                    linear-gradient(180deg, #14141a, #0c0c10);
                box-shadow: 0 24px 70px rgba(0,0,0,.65);
                animation: tp9-chat-in .18s ease-out;
            }

            @keyframes tp9-chat-in {
                from {
                    opacity: 0;
                    transform: translateY(8px) scale(.985);
                }

                to {
                    opacity: 1;
                    transform: none;
                }
            }

            .tp9-chat-modal-header {
                padding: 14px 16px;
                border-bottom: 1px solid rgba(255,255,255,.07);
                background: linear-gradient(180deg,
                    rgba(145,71,255,.1), transparent);
            }

            .tp9-chat-modal-who {
                display: flex;
                align-items: center;
                gap: 11px;
                min-width: 0;
            }

            .tp9-chat-modal-avatar {
                flex: 0 0 auto;
                width: 36px;
                height: 36px;
                border-radius: 50%;
                overflow: hidden;
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: 14px;
                font-weight: 800;
                color: #fff;
                background: linear-gradient(135deg, #9147ff, #4c1d95);
            }

            .tp9-chat-modal-avatar img {
                width: 100%;
                height: 100%;
                object-fit: cover;
            }

            .tp9-chat-modal-ident {
                min-width: 0;
            }

            .tp9-chat-modal-title {
                font-size: 14.5px;
                font-weight: 800;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }

            .tp9-chat-modal-sub {
                margin-top: 1px;
                font-size: 11px;
                font-weight: 600;
                color: #9d8ac2;
            }

            .tp9-chat-modal-list {
                flex: 1 1 auto;
                max-height: none;
                padding: 6px 14px 14px;
                scrollbar-width: thin;
                scrollbar-color: rgba(255,255,255,.18) transparent;
            }

            .tp9-chat-modal-list::-webkit-scrollbar {
                width: 8px;
            }

            .tp9-chat-modal-list::-webkit-scrollbar-thumb {
                border-radius: 8px;
                background: rgba(255,255,255,.14);
            }

            /* ---- séparateur de journée ---- */

            .tp9-chat-day {
                display: flex;
                align-items: center;
                gap: 10px;
                margin: 14px 0 9px;
                font-size: 10px;
                font-weight: 700;
                letter-spacing: .6px;
                text-transform: uppercase;
                color: #7e7e8a;
            }

            .tp9-chat-day::before,
            .tp9-chat-day::after {
                content: '';
                flex: 1 1 auto;
                height: 1px;
                background: rgba(255,255,255,.07);
            }

            .tp9-chat-day:first-child {
                margin-top: 4px;
            }

            /* ---- une ligne = heure + bulle ---- */

            .tp9-chat-row {
                display: flex;
                align-items: flex-start;
                gap: 10px;
                padding: 3px 0;
            }

            .tp9-chat-time {
                flex: 0 0 auto;
                width: 36px;
                padding-top: 7px;
                color: #6f6f7a;
                font-size: 10.5px;
                font-variant-numeric: tabular-nums;
                text-align: right;
            }

            .tp9-chat-bubble {
                position: relative;
                max-width: 100%;
                padding: 7px 12px;
                border-radius: 12px 12px 12px 4px;
                background:
                    linear-gradient(135deg,
                        rgba(145,71,255,.24),
                        rgba(145,71,255,.1));
                border: 1px solid rgba(145,71,255,.22);
                color: #eee;
                font-size: 12.5px;
                line-height: 1.45;
                word-break: break-word;
                transition: border-color .12s ease;
            }

            .tp9-chat-row:hover .tp9-chat-bubble {
                border-color: rgba(145,71,255,.45);
            }

            .tp9-chat-row:hover .tp9-chat-time {
                color: #b9b9c4;
            }

            /* =====================================================
               HALO QUI SUIT LE CURSEUR
               -----------------------------------------------------
               Même mécanique que côté menu (voir le commentaire de
               la feuille du popup) : --mx / --my viennent de
               attachSpotlight(), le reste est un simple dégradé.
            ===================================================== */

            .tp9s-nav-item,
            .tp9s-close-btn,
            .tp9s-topbar-actions button,
            .tp9s-panel-link,
            .tp9s-chart-range-btn,
            .tp9s-backup-btn,
            .tp9s-clear-logs,
            .tp9s-msg-count,
            .tp9s-streamer-delete,
            .tp9-chat-modal-close {
                position: relative;
            }

            .tp9s-nav-item::after,
            .tp9s-close-btn::after,
            .tp9s-topbar-actions button::after,
            .tp9s-panel-link::after,
            .tp9s-chart-range-btn::after,
            .tp9s-backup-btn::after,
            .tp9s-clear-logs::after,
            .tp9s-msg-count::after,
            .tp9s-streamer-delete::after,
            .tp9-chat-modal-close::after {
                content: '';
                position: absolute;
                inset: 0;
                border-radius: inherit;
                pointer-events: none;
                opacity: 0;
                background:
                    radial-gradient(
                        circle var(--tp9-spot, 110px)
                            at var(--mx, 50%) var(--my, 50%),
                        rgba(255,255,255,.2),
                        rgba(255,255,255,0) 72%);
                transition: opacity .15s ease;
            }

            .tp9s-nav-item:hover::after,
            .tp9s-close-btn:hover::after,
            .tp9s-topbar-actions button:hover::after,
            .tp9s-panel-link:hover::after,
            .tp9s-chart-range-btn:hover::after,
            .tp9s-backup-btn:hover::after,
            .tp9s-clear-logs:hover::after,
            .tp9s-msg-count:hover::after,
            .tp9s-streamer-delete:hover::after,
            .tp9-chat-modal-close:hover::after {
                opacity: 1;
            }

            /* Petits boutons : halo resserré, sinon il couvre tout. */

            .tp9s-topbar-actions button,
            .tp9s-streamer-delete,
            .tp9-chat-modal-close {
                --tp9-spot: 30px;
            }

            .tp9s-msg-count,
            .tp9s-panel-link,
            .tp9s-chart-range-btn {
                --tp9-spot: 55px;
            }

            /* La nav est large mais peu haute : un halo trop grand y
               ressemblerait à un simple fond clair. */

            .tp9s-nav-item {
                --tp9-spot: 70px;
            }

            /* Sur les boutons déjà colorés (mesure/période actifs,
               bouton de sauvegarde principal), le blanc franc
               délaverait la couleur : on l'adoucit. */

            .tp9s-chart-range-active::after,
            .tp9s-backup-primary::after {
                background:
                    radial-gradient(
                        circle var(--tp9-spot, 110px)
                            at var(--mx, 50%) var(--my, 50%),
                        rgba(255,255,255,.28),
                        rgba(255,255,255,0) 70%);
            }

            /* =====================================================
               HALO QUI SUIT LE CURSEUR — CARTES ET LIGNES
               -----------------------------------------------------
               Les surfaces, pas seulement les boutons : cartes de la
               Vue d'ensemble et des Habitudes, lignes des tableaux
               Relais et Streamers.

               .tp9s-table-head est exclue partout : pour le CSS c'est
               une ligne comme les autres, mais rien n'y réagit au
               survol (même exclusion que sa règle de survol plus
               haut). Ni transform ni animation ici : c'est ce qui
               évite la barre de défilement fantôme sous les tableaux,
               et ce qui fait survivre l'effet à
               prefers-reduced-motion.
            ===================================================== */

            .tp9s-card,
            .tp9s-table-row:not(.tp9s-table-head),
            .tp9s-lead-row {
                position: relative;
            }

            .tp9s-card::after,
            .tp9s-table-row:not(.tp9s-table-head)::after,
            .tp9s-lead-row::after {
                content: '';
                position: absolute;
                inset: 0;
                border-radius: inherit;
                pointer-events: none;
                opacity: 0;
                background:
                    radial-gradient(
                        circle var(--tp9-spot, 110px)
                            at var(--mx, 50%) var(--my, 50%),
                        rgba(255,255,255,.2),
                        rgba(255,255,255,0) 72%);
                transition: opacity .15s ease;
            }

            .tp9s-card:hover::after,
            .tp9s-table-row:not(.tp9s-table-head):hover::after,
            .tp9s-lead-row:hover::after {
                opacity: 1;
            }

            /* Une carte est large ET haute : le halo peut y être plus
               généreux sans tout éclairer. Une ligne de tableau est
               une bande basse, on le resserre. */

            .tp9s-card {
                --tp9-spot: 150px;
            }

            .tp9s-table-row,
            .tp9s-lead-row {
                --tp9-spot: 90px;
            }

            /* =====================================================
               LIGNES À BARRES — sessions et jours de la semaine
               -----------------------------------------------------
               Deux défauts corrigés ici :

               - la colonne de date passait sur deux lignes ("sam.
                 19/09 14:28" ne tenait pas en 150 px), ce qui
                 désalignait toute la ligne ;
               - toutes les valeurs étaient données par une barre à
                 l'échelle du maximum, donc quand les jours se
                 ressemblent (5 h contre 6 h 30) elles paraissaient
                 toutes pleines. Le pourcentage à droite donne le
                 point de repère qui manquait.
            ===================================================== */

            .tp9s-bar-row {
                white-space: nowrap;
            }

            .tp9s-session-row {
                grid-template-columns: 112px 106px 1fr 62px;
            }

            .tp9s-bar-label {
                min-width: 0;
                overflow: hidden;
                text-overflow: ellipsis;
            }

            .tp9s-bar-range {
                color: #8b8b95;
                font-size: 11.5px;
                font-variant-numeric: tabular-nums;
            }

            .tp9s-bar-value {
                font-variant-numeric: tabular-nums;
            }

            /* Un jour sans visionnage : la couleur du jour n'a plus
               rien à signaler, elle ne doit pas attirer l'œil. */

            /* Le jour le plus chargé se repère sans lire les
               chiffres. */

            /* Une carte non cliquable affichait le curseur « texte »
               (la barre en I) dès qu'on passait sur ses libellés :
               elle se lit, elle ne s'édite pas. Le :not() sert deux
               fois — il laisse leur curseur main aux cartes
               cliquables, et il évite que cette règle, écrite après
               les leurs, ne l'écrase (à spécificité égale, la
               dernière gagne). */

            .tp9s-card:not(.tp9s-card-clickable) {
                cursor: default;
            }

            /* =====================================================
               LISIBILITÉ DES TABLEAUX
               -----------------------------------------------------
               Les deux tableaux affichaient jusqu'à huit colonnes
               dans le même blanc et la même graisse : rien n'y
               guidait l'œil, et le score n'était qu'un nombre nu
               sans échelle. Trois outils seulement, pour ne pas
               transformer un tableau en sapin de Noël : une pastille
               colorée pour le score, une unité atténuée derrière
               chaque nombre, et un gris pour les colonnes d'appoint.
            ===================================================== */

            /* Les colonnes de chiffres ne s'alignaient pas d'une
               ligne à l'autre : sans chasse fixe, « 1180 » est plus
               large que « 320 ». */

            .tp9s-table-row,
            .tp9s-lead-row {
                font-variant-numeric: tabular-nums;
            }

            .tp9s-unit {
                margin-left: 2px;
                font-size: .85em;
                font-weight: 600;
                opacity: .5;
            }

            .tp9s-td-dim {
                color: #86868f;
            }

            .tp9s-td-strong {
                color: #fff;
                font-weight: 700;
            }

            /* La pastille répond aux deux questions que posait le
               nombre nu : sur quelle échelle, et dans quel sens. */

            .tp9s-score-badge {
                display: inline-flex;
                align-items: center;
                justify-content: center;
                min-width: 34px;
                padding: 2px 8px;
                border-radius: 999px;
                background:
                    color-mix(in srgb, var(--tone) 18%, transparent);
                box-shadow:
                    inset 0 0 0 1px
                    color-mix(in srgb, var(--tone) 32%, transparent);
                color: var(--tone);
                font-size: 11.5px;
                font-weight: 800;
                cursor: help;
            }

            /* Le proxy principal d'un streamer était du texte comme
               le reste : en étiquette teintée de sa région, on le
               relie d'un coup d'œil au menu et au tableau Proxys. */

            .tp9s-tag {
                display: inline-flex;
                align-items: center;
                gap: 5px;
                max-width: 100%;
                padding: 2px 9px;
                border-radius: 999px;
                background:
                    color-mix(in srgb, var(--tone, #9147ff) 16%, transparent);
                box-shadow:
                    inset 0 0 0 1px
                    color-mix(in srgb, var(--tone, #9147ff) 28%, transparent);
                color:
                    color-mix(in srgb, var(--tone, #9147ff) 65%, #fff);
                font-size: 11px;
                font-weight: 700;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }

            /* Les pastilles de région du tableau Proxys : le dégradé
               d'origine partait vers un violet unique, qui écrasait
               justement la couleur qu'on vient d'y mettre. */

            .tp9s-table-row-relais .tp9s-avatar {
                background:
                    linear-gradient(135deg,
                        color-mix(in srgb, var(--accent) 34%, transparent),
                        color-mix(in srgb, var(--accent) 12%, transparent));
                box-shadow:
                    inset 0 0 0 1px
                    color-mix(in srgb, var(--accent) 40%, transparent);
                font-size: 12px;
            }

            /* =====================================================
               HABITUDES — frise des sessions, semaine en colonnes
               -----------------------------------------------------
               Deux graphiques qui ne disaient rien :

               - les sessions étaient des barres à l'échelle de la
                 plus longue, donc la première ligne était toujours
                 pleine par construction, et des longueurs qui
                 varient sur des lignes chronologiques se lisaient
                 comme un classement inexistant ;
               - la semaine était sept lignes à parcourir une par
                 une, là où sept colonnes se lisent d'un regard.
            ===================================================== */

            /* ---- frise horaire ---- */

            .tp9s-time-head {
                padding-bottom: 2px;
            }

            .tp9s-time-axis {
                display: flex;
                justify-content: space-between;
                font-size: 9.5px;
                font-variant-numeric: tabular-nums;
                color: #6f6f7a;
            }

            /* Un trait tous les quart de journée (0h, 6h, 12h, 18h) :
               assez pour situer « matin » ou « soir » sans quadriller
               la bande de vingt-quatre barreaux. */

            .tp9s-time-track {
                position: relative;
                height: 14px;
                border-radius: 5px;
                background:
                    repeating-linear-gradient(90deg,
                        rgba(255,255,255,.09) 0 1px,
                        transparent 1px 25%),
                    rgba(255,255,255,.045);
                box-shadow: inset 0 0 0 1px rgba(255,255,255,.04);
            }

            .tp9s-time-seg {
                position: absolute;
                top: 2px;
                bottom: 2px;
                min-width: 3px;
                border-radius: 4px;
                background:
                    linear-gradient(90deg,
                        color-mix(in srgb, var(--bar, #9147ff) 58%, #fff),
                        var(--bar, #9147ff));
                box-shadow: 0 0 9px -2px var(--bar, #9147ff);
                transition: filter .12s ease;
            }

            .tp9s-time-seg:hover {
                filter: brightness(1.18);
            }

            /* ---- semaine en colonnes ---- */

            .tp9s-week-chart {
                display: grid;
                grid-template-columns: repeat(7, minmax(0, 1fr));
                gap: 10px;
                align-items: end;
                padding-top: 4px;
            }

            .tp9s-week-col {
                display: flex;
                flex-direction: column;
                align-items: center;
                gap: 7px;
                min-width: 0;
            }

            .tp9s-week-value {
                font-size: 11.5px;
                font-weight: 700;
                font-variant-numeric: tabular-nums;
                white-space: nowrap;
            }

            .tp9s-week-bar-wrap {
                display: flex;
                align-items: flex-end;
                width: 100%;
                height: 132px;
            }

            .tp9s-week-bar {
                width: 100%;
                min-height: 3px;
                border-radius: 6px 6px 3px 3px;
                background:
                    linear-gradient(180deg,
                        color-mix(in srgb, var(--bar, #9147ff) 62%, #fff),
                        var(--bar, #9147ff));
                transition: height .5s ease, filter .12s ease;
            }

            .tp9s-week-col:hover .tp9s-week-bar {
                filter: brightness(1.15);
            }

            .tp9s-week-day {
                font-size: 11px;
                font-weight: 600;
                color: #9a9aa3;
            }

            /* Le jour le plus chargé se repère sans lire les
               chiffres. */

            .tp9s-week-top .tp9s-week-day {
                color: #fff;
                font-weight: 700;
            }

            .tp9s-week-top .tp9s-week-bar {
                box-shadow: 0 0 12px -2px var(--bar, #9147ff);
            }

            /* Un jour sans visionnage : sa couleur n'a plus rien à
               signaler, elle ne doit pas attirer l'œil. */

            .tp9s-week-empty .tp9s-week-value,
            .tp9s-week-empty .tp9s-week-day {
                opacity: .38;
            }

            .tp9s-week-empty .tp9s-week-bar {
                background: rgba(255,255,255,.08);
                box-shadow: none;
            }

            @media (prefers-reduced-motion: reduce) {
                .tp9s-week-bar {
                    transition: none;
                }
            }

        `;

        document.head.appendChild(style);
    }

