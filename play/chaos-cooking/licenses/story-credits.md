# The story ("The Hunger Awakens"): sources of the recordings, music and models

Everything in this folder was supplied by the game's developer for the intro story and
prepared for the web by `tools/pipeline/` (cut, levelled, decimated, compressed).

## Voices and sound effects

| File(s) | What | Source | Licence |
|---|---|---|---|
| `voice-narrator-*.mp3`, `voice-agent-*.mp3`, `voice-yes-*.mp3`, `voice-no-*.mp3`, `voice-think-*.mp3` | The narrator's and the agent's lines | ElevenLabs text to speech, voice "David - Raspy and Soft", made by the developer | ElevenLabs terms of the developer's plan (commercial use needs a paid plan) |
| `voice-finale-1.mp3` to `voice-finale-4.mp3` | The agent's lines in "The Last Recipe", the film before the last level (cut from one recording) | ElevenLabs text to speech, voice "David - Raspy and Soft", made by the developer | ElevenLabs terms of the developer's plan (commercial use needs a paid plan) |
| `voice-sigh.mp3`, `sfx-page-turn.mp3`, `sfx-page-flick.mp3`, `sfx-book-thud.mp3`, `sfx-papers.mp3` | Sigh, page turns, heavy leather book, old papers | ElevenLabs sound effects, made by the developer | as above |
| `sfx-deep-rumble.mp3` | Deep rumble at the start | "woosh_lowsub-1" by Cat-Fox_Alex, freesound.org sound 877870 | **To confirm** (must not be NonCommercial) |
| `sfx-screen-alarm.mp3` | The alarm from the big screen (first burst only, band-filtered) | "Volcano Warning" by BoulderDamStudios, https://freesound.org/people/BoulderDamStudios/sounds/181337/ | CC BY 3.0 (credit: BoulderDamStudios) |

## Music

Replaced in v35: the eruption used "Cinematic - 15 sec" by Lite Saturation (CC BY-ND, which does not allow music set to moving pictures) and the headquarters used "Cinematic Funk Edit 1" by Yeah Music (licence not confirmed).

| File | Where | Source | Licence |
|---|---|---|---|
| `music-story-volcano-v35.mp3` | The eruption (its big hit lands on the eruption, 1.29 s in) | Original music composed for Chaos Cooking in code (`scripts/30_compose_music.py`: synthesizers, drums and reverb; no recordings, samples or other people's music) | Made for this game, no third-party rights |
| `music-story-agent-v35.mp3` | The agent's headquarters (a 2-bar intro, then a 16-bar loop at 100 bpm) | As above | As above |

## 3D models and pictures

The monk agent (`monk_agent_3d_model.glb`) was tried as the agent and left out at the developer's
request; the agent is the game's own drawn character (`src/rendering/StoryModels.js`).

| File(s) | What | Source | Licence |
|---|---|---|---|
| `volcano.ccm`, `volcano-*.jpg` | The volcano, decimated to 36 000 triangles, lava glow taken from its colours | `volcano_3d_model.glb`, made by the developer with Tripo AI | Tripo terms of the developer's plan |
| `shelf.ccm`, `shelf-*.jpg/png` | The bookshelf (its right glass door split off so it can open) | "Old Soviet Bookshelf" (Sketchfab download), supplied by the developer | **Author and licence to fill in** (Sketchfab models are often CC BY: credit the author) |
| `book-cover.jpg`, `book-spine.jpg` | The recipe book's cover and spine; the generated title "THE GRIMOIRE ..." was painted out and replaced with "THE OLD RECIPES OF THE WORLD" (font: Lora, SIL Open Font License 1.1) | The developer's book model (base.obj + textures) | as for the developer's generator |

## "The Last Recipe" (the film before the last level)

Its music is the last level's own track (`src/assets/audio/lava-intense.mp3`, see the sound credits).
"Sound The Alarm, Alarm The Sound" by Rabbitry was offered for it and left out: it is licensed
CC BY-NC-SA 3.0, and a game with ads is commercial use. The Magma King's line has no recording yet;
the roar is the game's own `bossRoar` sound.
