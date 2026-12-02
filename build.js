'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const SRC_DIR = path.join(ROOT, 'src');
const OUT_FILE = path.join(ROOT, 'twitch-guard.user.js');

const PARTS = [
    '00-header-config.js',
    '10-stats-quarantine.js',
    '20-dashboard-ui.js',
    '30-dvr.js',
    '40-vod-audio-controls.js',
    '50-styles.js',
    '60-stats-fullscreen.js',
    '70-worker.js',
    '80-adblock-livevod.js',
    '90-hooks-navigation.js',
    '95-chat-bttv-auto.js'
];

const buffers = PARTS.map(function (name) {
    const filePath = path.join(SRC_DIR, name);
    if (!fs.existsSync(filePath)) {
        throw new Error('Missing source module: ' + filePath);
    }
    return fs.readFileSync(filePath);
});

const combined = Buffer.concat(buffers);
fs.writeFileSync(OUT_FILE, combined);

if (process.argv.indexOf('--sync-desktop') >= 0) {
    const desktopTarget = path.join(process.env.USERPROFILE || '', 'Desktop', 'proxytwitchuserscript2.js');
    if (desktopTarget && fs.existsSync(path.dirname(desktopTarget))) {
        fs.writeFileSync(desktopTarget, combined);
    }
}

const lineCount = combined.toString('utf8').split(/\r?\n/).length;
console.log('Built twitch-guard.user.js (' + lineCount + ' lines, ' + combined.length + ' bytes)');
