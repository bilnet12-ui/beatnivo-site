# Beatnivo Developers portal (maintainer notes)

Static pages under `/developers/`, independent of the platform build:

- `dev.css`, `dev.js`: portal styles and small enhancements (menu, code highlighting and copy, table of contents).
- `submit.js`: manifest builder. When a submission inbox exists, set `SUBMIT.formUrl` or `SUBMIT.email` at the top
  (a shared, public address only) and the "Send your game" section switches on by itself.
- `bench.js`: the test bench. It answers the SDK the same way `assets/player.*.js` does; keep the two in step.
- `beatnivo-starter.zip`: starter template (Note Drop + a copy of `play/_sdk/bn-sdk.js`).
- `inter-var.woff2`, `logo.png`: copies, so the portal does not depend on hashed asset names.

The platform build (`scripts/build.mjs`) wipes its output folder. If the site is rebuilt from source,
copy this whole `developers/` folder to `src/public/developers/` first, or it disappears from the site.
