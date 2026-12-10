# Beatnivo Games SDK v2

Include `../_sdk/bn-sdk.js` in the game's `index.html`. Everything is optional; a game that calls nothing still works.

| Call | What it does |
| --- | --- |
| `BN.ready(cb)` | Runs `cb` when saved data and the mute setting have arrived. |
| `BN.loadingProgress(p)` | Loading progress from 0 to 1, shown as a percentage on the platform. 1 counts as loaded. |
| `BN.loaded()` / `BN.gameLoadingFinished()` | The game is ready to play. |
| `BN.gameplayStart()` / `BN.gameplayStop()` | A round starts or ends. Ads, if ever turned on, only come between rounds. |
| `BN.levelStart(n)` / `BN.levelComplete(n)` | Level events for anonymous statistics (where players stop). |
| `BN.score(value, label, higherIsBetter)` | Reports a finished run. The platform keeps the best one. |
| `BN.happyTime()` | A highlight moment (a win, a record). Counted, nothing is shown. |
| `BN.save(key, value)` / `BN.load(key, fallback)` | Saved progress, kept in the player's browser. |
| `BN.commercialBreak(done)` | Ad break between rounds. `done(shown)` always runs: at once while ads are off. |
| `BN.rewardedBreak(done)` | Rewarded ad. `done(rewarded)` is `false` while ads are off, so hide the button then. |
| `BN.onMute(cb)` / `BN.onPause(cb)` | Platform mute and pause (tab hidden, ad playing). |
| `BN.error(msg)` | Reports an error. Uncaught errors are reported automatically. |

Ads are off (`ads.enabled: false` in `data/catalog.json`). Turning them on needs an ad provider that sets `window.BNAds = { show(kind, cb) }` on the game page, a consent banner and an updated privacy policy.
