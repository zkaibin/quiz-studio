# Sun Court Dojo · Phase 3

After finishing or skipping the tutorial, select **Missions → Find dojo**. Walk through the golden arch and turn left into the lantern-lit building. Approach the target and land three punches or kicks. The dummy resets after 1.5 seconds. Practice grants no XP. Walk back through the open door to resume mission tracking.

## Verification

Run `python scripts/check-realm-phase1.py --dojo --quick` for the mobile drill. It selects the route, places the player near the entrance, walks in, taps the attack buttons, checks the reset and walks out. It does not test navigation all the way from spawn.

Run `python scripts/render-realm.py /tmp/court --benchmark` for repeatable stills and timing. The doorway view formerly faced a closed residence. The new entrance frames the target. At eye height 2.1 above the floor, the central view and lateral step both keep the target clear. Looking back shows the plaza. Visual review scored composition 3/3, lighting 2/3, materials 2/3 and detail 1/1. The baked lighting stays fixed and the mat lacks woven detail.

The first interior pass drew 62,148 triangles in 58 calls. Batching and hiding outdoor geometry when the entrance is out of view reduced this to 7,570 triangles in 15 calls. The plaza grew from 87 to 100 calls. Median warm render plus readback across 12 samples in Chromium SwiftShader at 390 × 844 and 0.7 pixel ratio was 90 ms inside and 169.5 ms in the current forest. The retired splat clearing is no longer available for comparison. These are isolated software-renderer timings, not phone frame rates.

## Jun’s target test

Choose **Missions → Jun’s workshop** after the tutorial. Walk to the counter across the plaza from the dojo and press E. Accept the test, finish a three-hit round in the dojo and speak to Jun again to collect 20 XP. The service counter is outdoors. Jun uses the Scout model. The shop and dojo are optional and do not change the campaign mission ID.

The local save stores the test in `flags.targetTest`. An absent flag means available. Accepting sets `testing`, completing a round sets `ready`, and claiming saves `done` alongside the reward. The mission menu can restore navigation to either location after a reload.

Run `python scripts/check-realm-phase1.py --workshop --motion --quick` to combine the workshop and guide checks. The test places the player near Jun and the doorway, walks in and out, checks the return waypoint, revisits Jun to check against duplicate rewards and continues to Pia.
