# Chest models

Supplied by the game's developer (Sketchfab downloads), all under
[CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). Changes made for the game by
`tools/pipeline/build-chests.mjs`: turned to face the camera, scaled, the lid split off so it can
open, textures reduced to 1024 px (colour) and 512 px (normal map); the scanned chest was also
reduced to 14 000 triangles.

| In the game | File | Model | Author | Source |
|---|---|---|---|---|
| Painted Chest | `chest-crate.*` | "Old wood chest" | Alexey.inc | https://sketchfab.com/3d-models/old-wood-chest-a7a7b9cea2524926b4f11251ac8eca3d |
| Old Oak Chest | `chest-old.*` | "Wood Chest Photoscan PBR" | Kless Gyzen | https://sketchfab.com/3d-models/wood-chest-photoscan-pbr-114d3c43e9b64f2bafb410cb39901d6c |
| Supply Box | `chest-strongbox.*` | "Weapon_box" | ilarioseb | https://sketchfab.com/3d-models/weapon-box-77e3c9c24aeb443184f7c912bd02258b |
| Royal Treasure | `chest-treasure.*` | "Animated Old Chest" | NOT_Lonely | https://sketchfab.com/3d-models/animated-old-chest-4477ee9446b34d8e857906816ca5245a |

The Supply Box's stencilled words ("WEAPON RECHARGE") were painted out of its texture: the game is
for children. The Royal Treasure's own opening animation is not used; its lid is swung by the game.

# Chest sounds

| File | What | Source |
|---|---|---|
| `../sfx/chestShake.mp3` | The chest shaking while it charges (first 3.3 s) | The developer's recording "Chest shaking: wooden treasure chest shaking", made with Adobe Firefly |

The other sounds of the opening are the game's existing sounds, as placeholders (`src/config/chestSounds.js`).
