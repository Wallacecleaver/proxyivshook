# 🛡️ Twitch Guard

**An all-in-one userscript for Twitch: ad blocking (Swap+ / Swap / VOD & Proxies), live stream rewind (DVR) with hover thumbnails, subscriber-only VOD unlock, DMCA VOD audio recovery, BTTV/7TV/FFZ emotes, chat filters, UI cleanup, and a full stats dashboard.**

Twitch Guard runs in Tampermonkey directly on `twitch.tv` (Firefox & Chromium). No extra extension, no account required. All your settings and stats stay locally in your browser.

<p align="center">
  <img src="screenshots/menu-adblock.jpg" width="380" alt="Twitch Guard menu">
  &nbsp;&nbsp;
  <img src="screenshots/lecteur.png" width="490" alt="Player with live rewind timeline">
</p>

---

## Contents

- [Installation](#-installation)
- [Ad Blocking (Adblock & Proxy modes)](#-ad-blocking-adblock--proxy-modes)
- [Player, Live Rewind (DVR) & VOD Tools](#-player-live-rewind-dvr--vod-tools)
- [Emotes (BTTV / 7TV / FFZ) & Chat Filters](#-emotes-bttv--7tv--ffz--chat-filters)
- [Automation & Clean UI](#-automation--clean-ui)
- [Stats & Full Dashboard](#-stats--full-dashboard)
- [Backing up your stats](#-backing-up-your-stats)
- [Privacy](#-privacy)
- [FAQ](#-faq)
- [Credits](#-credits)

---

## 📥 Installation

1. Install the **[Tampermonkey](https://www.tampermonkey.net/)** extension for your browser (Firefox, Chrome, Edge, Brave, Opera…).
2. Click this link: **[Install Twitch Guard](https://raw.githubusercontent.com/razeNFR/twitch-guard/main/twitch-guard.user.js)**.
3. Tampermonkey opens an install page: click **Install**.
4. Open (or reload) Twitch. The 🛡️ button appears next to the **Follow** button (or press **Alt + P**).

> [!IMPORTANT]
> **Upgrading from the old `proxyivshook` / `Twitch HLS Proxy` script?**
> Because the repository, filename (`twitch-guard.user.js`), and script `@name` (`Twitch Guard`) were renamed for a clean start, please **remove the old `Twitch HLS Proxy` script** in Tampermonkey after installing `Twitch Guard` so both don't run at the same time.

> **Auto-updates**: Twitch Guard checks for new versions on its own. When an update is available, a red dot appears on the 🛡️ button and a banner shows up in the menu with the full changelog.

---

## 🛡️ Ad Blocking (Adblock & Proxy modes)

Pick **Adblock** (default), **Proxy**, or **Off** at the top of **Stream & Ads** (`Flux & Pubs`). You can switch at any time.

<p align="center">
  <img src="screenshots/menu-adblock.jpg" width="400" alt="Stream & Ads menu">
</p>

### 🛡️ Adblock mode *(default — no proxy)*

Twitch plays directly from your own connection, with **3 selectable engines**:

| Mode | Quality during ads | Reloads | 1440p / HEVC | Notes |
|---|---|---|---|---|
| **Adblock (Swap+)** *(default)* | **1080p** | **None** (smooth) | Incompatible (H.264 1080p max) | Single spliced HLS stream via an anonymous background shadow session (`frontpage → embed → popout → thunderdome → autoplay`), auto HD upgrade & auto fallback to Swap. |
| **Adblock (Swap)** | Up to 1080p (360p/480p fallback possible) | **None** (accelerated drain) | **Compatible** | Dual ad-free backup player during breaks, preserves native 1440p/HEVC on the main stream. |
| **Adblock (VOD)** | **Zero ads** | **None** | **Compatible** | Plays the ongoing ad-free VOD ~30s behind live with **synced chat & raids**, keeping Channel Points & Drops active. |

A **compact single-line badge** in the top-left corner of the player (`Pub 3/8 · 1080p · 24s`) shows the current break progress and time remaining, with full engine details in a hover tooltip.

<p align="center">
  <img src="screenshots/badge-pub.png" width="440" alt="Ad blocking badge during an ad break">
</p>

The menu also tracks **ads blocked** on the current stream and on the channel, total ad time avoided, and each channel's **ad share medal** after 30 minutes of watching: 🏆 zero ads · 🥇 · 🥈 · 🥉 · 💩 lots of ads.

### 🌐 Proxy mode

Routes the stream (or **ads only**, keeping native 1440p/4K outside ad breaks) through proxies in ad-free regions:

- **13 built-in proxies** grouped by region (Europe, North America, Asia) with **parallel race** selection.
- **Automatic latency & success-rate testing**, sorting fastest-first, plus **automatic quarantine** with hourly retests.
- **Custom proxies** with custom priority order, **freeze watchdog**, and optional fallback to direct Twitch.

---

## ⏪ Player, Live Rewind (DVR) & VOD Tools

Twitch Guard integrates its controls directly into the native Twitch player bar without breaking Twitch's interface.

<p align="center">
  <img src="screenshots/lecteur.png" width="720" alt="Player bar with the live rewind timeline">
</p>

<p align="center">
  <img src="screenshots/menu-player.jpg" width="380" alt="Player & Audio menu">
  &nbsp;&nbsp;
  <img src="screenshots/lecteur-reglages.png" width="340" alt="Quick player settings">
</p>

### ⏪ Live Rewind (DVR)
- **Interactive rewind timeline** above the player controls with **cursor-following hover preview thumbnails** (Twitch storyboards + automatic low-res live/RAM video frame fallback) and a framed timestamp + local clock.
- **⟲30 / ⟳30** skip buttons (quick clicks add up) and **0.5× to 2×** playback speed in the past.
- **Pause on live** & **post-pause catch-up**: resume right where you left off instead of jumping to the live edge.
- **End-of-stream replay**: keep rewinding even after the streamer goes offline.
- **Two seamless sources**: the channel's ongoing **VOD** (full stream) or **RAM memory buffer** (30 s to 30 min, shown in purple on the timeline) when a channel doesn't save VODs.

### 🎬 VOD Unlock & DMCA Audio Recovery
- **Subscriber-only VOD unlock**: plays sub-only VODs on `/videos/...` directly via CloudFront (multi-quality `chunked` → `160p` + `audio_only`, H.264/HEVC/AV1, archives & highlights) and hides locked thumbnail overlays.
- **DMCA-muted VOD audio recovery**: recovers muted music segments across `/videos/...`, live DVR rewind, and Adblock (VOD) whenever unmuted originals (`N-unmuted` or plain `N`) are still cached on CloudFront, with transparent per-segment fallback to `-muted` on 403/404/410.
- **Green / Red seekbar markers**: displays **green** (recovered audio) and **red** (still muted) ranges right on Twitch's VOD seekbar and the DVR timeline, with a compact status pill (`♪ +15m00`) in the control bar.

### 🔊 Audio, Video & Autoplay
- **Per-streamer memorized volume**, **Audio Boost up to 200%**, **Multiband Compressor & Normalization**, and **mouse-wheel volume** over the player (1%, 2%, 5% or 10% step).
- **Max quality in background tabs** (prevents Twitch from dropping to 160p/480p when switching tabs).
- **1-click PNG Screenshot & Picture-in-Picture** buttons right in the player bar.
- **Autoplay blocker** with independent toggles for the homepage, offline channels, and recommended VODs.

---

## 😀 Emotes (BTTV / 7TV / FFZ) & Chat Filters

Built-in third-party emotes and chat enhancements — no separate emote extension required.

<p align="center">
  <img src="screenshots/menu-emotes.jpg" width="380" alt="Emotes BTTV / 7TV / FFZ menu">
  &nbsp;&nbsp;
  <img src="screenshots/menu-chat.jpg" width="380" alt="Chat & Filters menu">
</p>

- **Emote sources**: global & channel **BetterTTV (BTTV)**, **7TV**, and **FrankerFaceZ (FFZ)** emotes, animated GIF/WebP toggle, and **Zero-Width** overlay emotes.
- **Emote UX**: dedicated Emote Picker button in chat, **Tab** auto-completion, floating `:emote` popup while typing, giant hover preview, and giant emote-only messages.
- **Chat readability & controls**: Split Chat (customizable color), Chat on the left, reversed chat, Anonymous chat, Role highlights (Streamer / Mod / VIP / 1st message), `HH:MM:SS` timestamps, **show deleted messages**, **uncensor `***` words**, readable username colors, **anti-spam** (`x2`, `x3` counter), slow-down mode, hover/wheel scroll pause, Up-arrow message history, double-click reply, reply thread navigation, keyword highlight/blacklist, and bot badges.

---

## ⚡ Automation & Clean UI

<p align="center">
  <img src="screenshots/menu-auto.jpg" width="390" alt="Automation & Clean UI menu">
</p>

- **Automation**: auto-claim **Channel Points** chests (with total counter), auto-claim **Twitch Drops**, **Anti-Raid**, and auto-close Hype Train / Poll banners.
- **Navigation & UI cleanup**: **ad-free live video preview** on sidebar hover, auto-expand followed channels, auto "Show more" on home, hide offline channels, hide "For You" / Luna / Recommendations / Turbo / Bits & Subscribe buttons / Promo banners / Chat promo carousel, and **hide specific categories & their streams** across all of Twitch.

---

## 📊 Stats & Full Dashboard

Click **Open Full Dashboard** (`Ouvrir le Dashboard Complet`) from the **Stats** tab to view all your stats in a dedicated tab without interrupting your stream.

<p align="center">
  <img src="screenshots/menu-stats.jpg" width="360" alt="Stats tab overview">
</p>

<p align="center">
  <img src="screenshots/dashboard.png" width="880" alt="Full stats dashboard">
</p>

| Tab | What you'll find |
|---|---|
| **Overview** | Most watched & most chatted streamer, bandwidth, watch time, ads blocked, best proxies, and watch-time / data charts (24 h, 7 d, 30 d, 1 y). |
| **Proxies** | Full proxy ranking: score, test vs real playback latency, trend line, success rate, usage count. |
| **Streamers** | Per-channel watch time, sent messages (with history), ads blocked, bandwidth, main proxy — live channels update in real time. |
| **Ad blocking** | Each channel's ad share & medal, longest break, backup streams used, and the last 15 ad breaks. |
| **Habits** | Hour-by-hour weekly heatmap, recent sessions timeline, weekday split, and consecutive-day streak. |
| **Backup** | Automatic backups, manual export/import, and merge-safe restore. |
| **Logs** | Searchable & filterable live log of everything the script does, with a **Detailed logs** toggle for troubleshooting. |

<p align="center">
  <img src="screenshots/dashboard-streamers.png" width="430" alt="Streamers tab">
  &nbsp;&nbsp;
  <img src="screenshots/dashboard-habits.png" width="430" alt="Habits tab">
</p>

Stats across multiple open Twitch tabs aggregate cleanly without double-counting.

---

## 💾 Backing up your stats

Your stats live in your browser's local storage. To keep them safe if you ever clear browsing data or switch machines:

- **Chrome, Edge, Brave, Opera**: pick a backup file once and Twitch Guard rewrites it automatically **every 15 minutes**.
- **Firefox**: a periodic reminder lets you download a backup in one click.
- **Restore** merges the backup with your current stats and always keeps the highest/most complete values — nothing is lost or double-counted.

---

## 🔒 Privacy

- All stats and settings stay **strictly in your browser** — nothing is ever sent to any analytics or tracking server.
- In **Adblock mode**, traffic stays directly between your browser and Twitch (plus public emote APIs BTTV/7TV/FFZ if enabled).
- In **Proxy mode**, the selected proxy only sees the channel login — **never your cookies or Twitch account token**.
- The script only talks to Twitch, enabled emote providers (BTTV/7TV/FFZ), proxies (in Proxy mode), and GitHub (for version checks).

---

## ❓ FAQ

**The 🛡️ button doesn't show up.**
Make sure **Twitch Guard** is enabled in Tampermonkey and reload the page. You can also open the menu anytime with **Alt + P**. In theatre mode, the button sits next to the chat settings gear.

**I want 1440p / HEVC during streams.**
In **Stream & Ads → Adblock**, switch from **Adblock (Swap+)** to **Adblock (Swap)** or **Adblock (VOD)** — both preserve 1440p/HEVC.

**Rewind is greyed out on a live channel.**
The channel doesn't save VODs and RAM memory isn't enabled. Enable memory in the player settings (sliders icon); it needs 30 seconds of recording before you can rewind.

**How do I report a bug?**
Enable **Detailed logs** (Dashboard → Logs), reproduce the issue, and share the relevant log lines along with your script version and browser.

---

## 🙏 Credits

- Classic Swap adblock is inspired by [TwitchAdSolutions (vaft)](https://github.com/pixeltris/TwitchAdSolutions).
- Swap+, DMCA VOD audio recovery, and live DVR hover thumbnails are inspired by [XtraPlus](https://github.com/razeNFR/XtraPlus).
- Subscriber-only VOD unlock is inspired by [TwitchNoSub](https://github.com/besuper/TwitchNoSub).
- VOD & DVR playback powered by [hls.js](https://github.com/video-dev/hls.js).

> This project is not affiliated with or endorsed by Twitch. It is provided as is, without any warranty.
