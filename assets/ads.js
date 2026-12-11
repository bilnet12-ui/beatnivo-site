/* Beatnivo video ads: Google H5 Games Ads (AdSense Ad Placement API).
   Turned on from data/catalog.json:
     "ads": { "enabled": true, "client": "ca-pub-XXXXXXXXXXXXXXXX", "test": false, "minSecondsBetween": 120 }
   While enabled is false or client is missing, nothing is loaded and no ads are shown.
   Consent in the EU/UK is handled by Google's own consent message (AdSense > Privacy & messaging),
   which loads together with the ad script. Without it, Google serves no ads to EU visitors.
   The player (assets/player.*.js) calls window.BNAds.show(kind, done) at natural pauses:
     kind 'midgame'  -> video between rounds   (adBreak type 'next')
     kind 'rewarded' -> reward video           (adBreak type 'reward')
     done(shown, rewarded) always runs, also when no ad was available. */
(function () {
  'use strict';
  var CLIENT_RE = /^ca-pub-\d{10,20}$/;

  function load(ads) {
    if (!ads || ads.enabled !== true || !CLIENT_RE.test(String(ads.client || ''))) return;
    window.adsbygoogle = window.adsbygoogle || [];
    var adBreak = function (o) { window.adsbygoogle.push(o); };
    window.adConfig = adBreak;

    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(ads.client);
    s.setAttribute('data-ad-client', ads.client);
    s.setAttribute('data-ad-frequency-hint', Math.max(30, Number(ads.minSecondsBetween) || 120) + 's');
    if (ads.test) s.setAttribute('data-adbreak-test', 'on');
    s.crossOrigin = 'anonymous';
    var failed = false;
    s.onerror = function () { failed = true; };
    document.head.appendChild(s);

    window.adConfig({ preloadAdBreaks: 'on', sound: 'on' });

    window.BNAds = {
      show: function (kind, done) {
        var finished = false, rewarded = false;
        if (failed) { setTimeout(function () { done(false, false); }, 0); return; }
        function end(shown) { if (finished) return; finished = true; done(!!shown, rewarded); }
        /* never leave the game paused if the ad script is blocked or silent */
        var guard = setTimeout(function () { end(false); }, 8000);
        var common = {
          name: kind === 'rewarded' ? 'reward' : 'between-rounds',
          beforeAd: function () { clearTimeout(guard); },
          adBreakDone: function (info) {
            clearTimeout(guard);
            end(info && info.breakStatus === 'viewed');
          }
        };
        try {
          if (kind === 'rewarded') {
            common.type = 'reward';
            common.beforeReward = function (showAdFn) { showAdFn(); };
            common.adViewed = function () { rewarded = true; };
            common.adDismissed = function () { rewarded = false; };
          } else {
            common.type = 'next';
          }
          adBreak(common);
        } catch (e) { clearTimeout(guard); end(false); }
      }
    };
  }

  fetch('/data/catalog.json?v=6565fe5f9f', { cache: 'force-cache' })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (c) { load(c && c.ads); })
    .catch(function () { /* no ads */ });
})();
