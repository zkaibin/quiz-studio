# Realm Quest improvement plan

Measured on 14 December 2026, about 10:41 AM Singapore, after #198 and #199 were on `main`. The machine has no discrete GPU. Chrome rendered with SwiftShader (`--use-gl=angle --use-angle=swiftshader`). Frame times below are that software path, not a phone GPU. A kid's phone will be faster than these numbers and still has to survive the same scene.

Screenshots from fixed or follow cameras are in `docs/realm-quest-improvement/`. The live play script `scripts/play-realm-live.mjs` was run on the same build. Its result is at the end of this file.

The loop for every item is the one in `gamedev-visual-iteration` and `gamedev-verification`: one change, the same camera, a number, and a screenshot before calling it done.

## What the play session showed

| Place | Follow distance | Vertical FOV | Fog density | Median frame | p90 frame | Draw calls | Triangles |
|---|---:|---:|---:|---:|---:|---:|---:|
| Painted plaza | 5.12 m | 53.1° | 0.012 | 683 ms | 767 ms | 326 | 198,106 |
| Forest clearing | 16.38 m | 53.1° | 0.012 | 1,133 ms | 1,183 ms | 196 | 169,476 |

A 60 fps frame is 16.7 ms. The plaza is about 40 times that budget on this software path. The clearing is about 68 times that budget, near 0.9 fps. One clearing frame took 2,233 ms. The clearing also had a 33 ms frame, so the median is not a single hitch.

The follow camera writes fog density `0.012` on every grounded frame. `enterClearing` sets `0.0035` once, and the next frame puts the thick fog back. The measured clearing density was `0.012`.

Lights in the painted world: one shadow-casting sun at intensity 1.55, a hemisphere light at 0.85, an ambient light at 0.22, and a rim at 0.35. No shader in the scene mentioned shafts or god rays (`shaftShaders: []`).

Holding W for 50 frames moved the hero 67 m. Per-frame speed readings swung from 0.9 m/s to 8.5 m/s because the frame time itself swung. One punch on the training dummy landed (`hits` 1, hp 3 to 2). During that window the camera moved 0.90 m. The frame saved just after shows an idle pose and no damage number.

On a 390×844 phone-sized viewport the lesson still says "Press W" while Punch, Kick, Blast, Dawn, and Jump are on screen. The goal pill sits on the hero's legs in the plaza, the hills, and the clearing.

![Plaza follow camera. The lesson card covers the mission text, and the goal pill covers the hero's feet.](realm-quest-improvement/plaza-follow.jpg)

![Phone layout. The lesson tells the player to press W above a row of touch buttons.](realm-quest-improvement/phone-hud.jpg)

![Forest follow camera, 16.4 m back. The hero is a small figure in the grass. Median frame 1,133 ms.](realm-quest-improvement/forest-follow.jpg)

![Fixed closer camera in the clearing. The goal pill still covers the feet. The canopy is a soft wash, not shafts.](realm-quest-improvement/forest-fixed-hero.jpg)

![Look up through the clearing. Flat blue, black slabs, no sun shaft cut by a trunk.](realm-quest-improvement/forest-canopy.jpg)

![After a connected punch the saved frame is an idle pose. The goal pill and the "E · Relic" prompt stack on the legs.](realm-quest-improvement/plaza-punch.jpg)

## Phase 1 — quick wins

### 1. Get the goal pill and the interact prompt off the body

**Problem.** The goal pill is drawn on top of the hero's legs in the plaza, on the hillside, and in the clearing. On the hillside it also stacks on "E · Relic", so the thing to touch and the direction to walk occupy the same spot.

**Evidence.** `plaza-follow.jpg`, `plaza-punch.jpg`, `forest-fixed-hero.jpg`.

**Skill.** `modern-web-guidance` for the overlay, and `gamedev-camera` for framing the body.

**Change.** Pin the goal pill to a corner that does not cover the hero. Place "E · Relic" above that pill with a clear gap. Check both 1280×800 and 390×844.

**Impact.** A child can see their feet and can tell the next step from the thing they can press.

**Effort.** S.

**Risk.** The phone screen is already full. Moving the pill can collide with the minimap or the zoom buttons.

**Gate.** At both viewports, the pill's box does not intersect the hero's screen rectangle or the interact prompt. Same-camera screenshots before and after.

### 2. Teach the phone with the buttons that are on screen

**Problem.** The first lesson says "Press W" on a phone that is showing a stick and Punch / Kick / Jump. On the desktop the lesson card covers the mission summary and the control line ("J punch · K kick…").

**Evidence.** `phone-hud.jpg` and `plaza-follow.jpg`. The mission summary's box is under the lesson card.

**Skill.** `modern-web-guidance`.

**Change.** When touch controls are visible, the lesson names the stick and the buttons. On a keyboard, keep W and the key names, and place the card so the mission summary stays readable.

**Impact.** A child on a phone is not told to press a key they do not have. A child on a laptop can still read the mission.

**Effort.** S.

**Risk.** Low. Copy and placement only.

**Gate.** With a coarse pointer, the visible lesson text does not contain "Press W". At 1280×800 the mission summary box is fully inside the viewport and not covered by the lesson card.

### 3. Let the clearing keep its fog, and give the hero a readable light

**Problem.** The world is lit almost evenly. Fill is a hemisphere at 0.85 plus ambient at 0.22 against a sun at 1.55, so the key-to-fill ratio is near 1:1. The plaza columns and the hero have little form. The clearing asks for a thinner fog (`0.0035`) and the follow camera writes `0.012` back every grounded frame.

**Evidence.** Measured clearing fog `0.012`. Light intensities in `js/realm-planet.js`. `plaza-follow.jpg` and `forest-canopy.jpg`.

**Skill.** `gamedev-lighting`.

**Change.** Stop the camera update from resetting fog while the clearing is active. Aim for about a 4:1 key-to-fill ratio, keep the cool rim, and leave enough light in the shadows that the goal arrow still reads.

**Impact.** The hero separates from the plaza and the grass. The forest stops looking like it is inside a milk bottle.

**Effort.** S.

**Risk.** A darker world can hide the path. Pull contrast back if the goal arrow disappears.

**Gate.** In the clearing, `scene.fog.density` stays at `0.0035` for 30 frames. A greyscale crop of the hero shows a lighter lit side and a darker side. The goal arrow is still readable in that crop.

### 4. Make a punch and a kick feel like they landed

**Problem.** A punch on the dummy did land in the numbers (hp 3 to 2) and the camera jumped 0.90 m, but the saved frame is an idle pose with no damage text. Explore combat only slows time to 20% for 70 ms and adds a random world-space shake of 0.28. Duels freeze for 70 ms with the same random shake on a fixed side camera. There is no contact flash, and the damage text is easy to miss under the goal pill.

**Evidence.** Punch result `{hits:1, hp:2, maxCamDelta:0.903}`. `plaza-punch.jpg`. `exploreHitPause` and `bumpShake(0.28)` in `js/realm-adventure.js`. Duel `hitStop = 0.07` and `shake = 0.28` in `js/realm-battle.js`.

**Skill.** `gamedev-vfx-impact`.

**Change.** On a confirmed hit, freeze the attacker and the target for 50–80 ms. Shake the camera 2–5 pixels, decaying, around 6–12 Hz, not a random metre-scale offset. Keep the damage text on screen for at least 400 ms, off the goal pill. Add a short flash at the contact point. Use the same timing for punches, kicks, and duels.

**Impact.** A child can tell a hit from a miss without reading a number that vanished between frames.

**Effort.** M.

**Risk.** A freeze on a machine that is already near 1 fps can feel like a stall. Keep the freeze in sim time, and skip the shake when the last frame was over 100 ms.

**Gate.** A scripted punch on the dummy, then a screenshot 200 ms later, shows the damage text. During the freeze the camera offset stays under 8 pixels. A miss still shows no freeze.

## Phase 2 — the forest and the feel of moving

### 5. Bring the forest camera in from 16 m

**Problem.** The plaza follow distance is 5.12 m. The clearing follow distance is 16.38 m because the view scale is 3.05. The hero is a speck in the grass. Camera collision is turned off whenever that scale is 1.4 or more, which is the whole clearing. An earlier cylinder collision pulled the camera into the splats, which is why the camera sits so far back.

**Evidence.** Distances above. `forest-follow.jpg` versus `forest-fixed-hero.jpg`. The pull-in guard is in `js/realm-explore.js` (`viewMul < 1.4`).

**Skill.** `gamedev-camera`.

**Change.** Target 5–7 m in the clearing. Pull the camera in using the splat depth, not the painted-tree cylinders. Keep the hero's head on screen during a strafe.

**Impact.** The child can see who they are playing, and can judge a step toward a relic.

**Effort.** M.

**Risk.** The last closer camera ended up inside the foliage. A bad pull-in will do that again.

**Gate.** Follow distance in the clearing stays between 4.5 m and 7.5 m for a 3 second walk. A same-camera strafe does not fill the lens with a splat that covers the hero. Screenshot the strafe.

### 6. Cut sun shafts with the trees

**Problem.** Looking up in the clearing is a flat blue wash and black slabs. Nothing in the render is a shaft broken by a trunk or a leaf. The painted hills have the same even fog and no sky-ray pass.

**Evidence.** `shaftShaders: []`. `forest-canopy.jpg`. `forest-follow.jpg`.

**Skill.** `3d-sky-rays` for the screen-space pass, and `light-shallow-focus-groves` for canopy gaps and a sun that the leaves actually block. Stay on Three.js r164. Do not add a second renderer.

**Change.** One sun direction for the directional light and the ray pass. A half-resolution pass, leaves in the occlusion mask, rays added before tone mapping. Turn the pass off when the previous frame was over 50 ms.

**Impact.** The forest reads as a place with a sun, which is the difference between a photo of grass and a place to walk.

**Effort.** L.

**Risk.** A full-screen pass on a scene that already takes 1,133 ms will make it worse if it cannot switch off.

**Gate.** The fixed canopy camera shows at least one bright gap broken by a dark trunk. With the pass forced off, the software-path median stays within 15% of the median after item 7. With the pass on, a frame over 50 ms disables it for the next frame.

### 7. Spend the frame budget on the clearing

**Problem.** Software-path median is 1,133 ms in the clearing and 683 ms in the plaza. The plaza already uses 326 draw calls, over the skill's starting cap of about 200, plus a 1024 shadow map. A phone (coarse pointer) that averages worse than 80 ms for 90 frames is sent back to the painted forest. On this machine the clearing is about 14 times that limit, so a low-end phone is at risk of never keeping the photoreal forest.

**Evidence.** The table above. The bailout is in `exploreFrame` in `js/realm-adventure.js`.

**Skill.** `gamedev-performance`.

**Change.** Measure splat count, shadow casters, and draw calls separately. Cut the largest one first. Prefer fewer shadow casters and a smaller splat set over a new effect. Do not add the shaft pass from item 6 until this gate moves.

**Impact.** The forest stays on screen long enough for a child to pick up a relic instead of being returned to the painted world.

**Effort.** L.

**Risk.** The clearing gets softer. That is acceptable. A crash or a missing relic is not.

**Gate.** Same fixed clearing camera: software-path median under 700 ms, and the three relics plus the exit ring are still visible. Draw calls in the plaza at or under 200. Re-check on a real phone when one is available; these numbers are SwiftShader only.

### 8. Make walk and jump survive a slow frame

**Problem.** Walk accel (28 m/s² toward 4.2 m/s) is already inside the skill's 20–60 m/s² range, so the curve is not the bug. The bug is a slow frame. The sim will advance up to 0.45 s in one displayed frame, and the measured speed swung from 0.9 to 8.5 m/s while W was held. Jump only works while already on the ground, gravity is 22 both up and down, and there is no coyote time or jump buffer.

**Evidence.** 50 frames of W moved the hero 67 m, with per-frame speeds `[4.38, 1.37, 4.19, 2.18, 2.52, 0.95, 0.92, 0.94, …]` and a peak of 8.49 m/s. Constants in `js/realm-explore.js`: `ACCEL`, `MAX_FRAME_DT`, `JUMP_V`, `GRAVITY`.

**Skill.** `gamedev-locomotion`.

**Change.** Add about 0.10 s of coyote time and 0.12 s of jump buffer. Use a higher gravity on the way down (about 1.5×). Keep the walk accel. Cap how far one displayed step can move, so a 700 ms frame does not hop the hero a metre, without going back to a 10 fps crawl.

**Impact.** Jumps come out when a child presses late at a ledge, and a stutter does not throw them across the plaza.

**Effort.** M.

**Risk.** The 0.45 s cap exists so a 10 fps machine still moves. A tighter cap can make that machine feel stuck. Tune it with a frame-time log, not by feel.

**Gate.** At a steady 1/60 s step, speed reaches 3.8 m/s within 250 ms of pressing forward. A jump pressed 80 ms after leaving the ground still takes off. One forced 700 ms frame moves the hero at most 1.2 m.

## Phase 3 — after the frame budget moves

### 9. Give the guide a few spoken lines

**Problem.** Meeting the guide, or any talk target, advances the mission immediately. There is no panel, no name, and no line of speech. The only words are a toast or the lesson card.

**Evidence.** `tryInteract` in `js/realm-adventure.js`: a talk mission calls `advanceMission` and returns. No dialog element in `realm-adventure.html`.

**Skill.** `modern-web-guidance`.

**Change.** A short panel: the speaker's name, one or two sentences, and a Next button. The mission advances when Next is pressed, not when the player walks up.

**Impact.** A child gets a reason to talk to the guide instead of a mission that skips itself.

**Effort.** M.

**Risk.** Another panel on a screen that is already crowded. It has to avoid the goal pill and the touch buttons.

**Gate.** Interacting with the guide opens the panel and does not complete the mission until Next. At 390×844 the panel does not cover the goal pill or the punch button. The panel is a real button, focusable, and closable.

### 10. One small room, only after the clearing is cheaper

**Problem.** The buildings are shells. You cannot walk through a door. The only photoreal space is the outdoor clearing, and it costs 1,133 ms a frame on this path. A new interior on top of that would miss.

**Evidence.** Plaza shots show facades and columns, not rooms. Forest cost is in the table above.

**Skill.** `build-ultra-realistic-game-interiors`.

**Change.** After item 7 passes, add one doorway room: a practical light you can see, something touching the floor, and a second space visible through the door. Lock the eye position and take one strafe. Do not start from the cyberpunk hotel references; match the realm's own rooms.

**Impact.** A child gets one place that feels solid when they step sideways, which the painted shells do not.

**Effort.** L.

**Risk.** A second heavy zone, and a photoreal room next to a flat-shaded plaza. Skip it if the clearing gate has not moved.

**Gate.** Do not start until the clearing median is under 700 ms on this software path. Then: the locked eye view and a one-step strafe both score, the practical light is in frame, and that room's software-path median stays under the clearing's new median.

## Order

1. Items 1 and 2 together. They are the same HUD pass.
2. Item 3. One lighting pass, same plaza camera and same canopy camera.
3. Item 4. Punch, kick, and one duel, with the freeze skipped when the frame is already over 100 ms.
4. Item 7 before items 5 and 6. A closer camera and a shaft pass on a 1,133 ms scene will not be playable.
5. Item 8 can sit beside item 7. It is player code, not a new effect.
6. Items 9 and 10 wait until a child can see the character and hold a frame rate.

## Live play script

`node scripts/play-realm-live.mjs` finished with `PLAY_OK` at 10:43 AM Singapore on this same software path.

- The VRM hero loaded and the fallback mesh stayed hidden (`fallbackVisible 0`).
- V turned the camera onto the guide (`faceKey` yaw error 0.13 rad).
- The goal pill received the click (`pillHit.onPill: true`), which matches the pill sitting on top of the play space.
- The guide's line in the HUD is "Walk ahead to the Realm Guide and say hello." There is still no speech panel (item 9).
- At 427×267 and 640×360 the goal pill, XP card, map, and zoom did not overlap each other. That check does not look at the hero, which the screenshots show is still under the pill.
- Forest frame median in the script was 1,117 ms over 12 frames, in line with the 1,133 ms median over 24 frames above.
- Three relics were picked up and the exit returned to the painted realm (`toast`: "Back in the painted realm.").

The play script proves the loop still completes. It does not prove the frame budget or the hit feel. Those gates are in the items above.
