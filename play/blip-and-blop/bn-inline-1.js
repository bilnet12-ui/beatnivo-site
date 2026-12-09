// Single source of truth for the build version. Bump this and everything updates.
  window.VERSION = 19;
  document.getElementById('docTitle').textContent = "Blip's Grove v" + window.VERSION;
  document.getElementById('versionTag').innerHTML = 'GROVE&nbsp;RUN&nbsp;v' + window.VERSION;
