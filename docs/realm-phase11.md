# Realm Quest phase 11

Use Missions after the tutorial. Press N to open the map when outdoors. Pick a landmark to track or use fast travel for a discovered stop. Tracking is temporary. Resume mission clears the pin.

World settings has separate music and ambience volumes. Music defaults to 26 and ambience to 18 so action sound effects stay forward. A saved slider value, including mute at zero, is kept. The five scores cover town, coast, grove, mountain and cave regions. Ambience responds to region and storms. These settings leave action sound effects unchanged.

World events appear near the capital avenue, the western dock or Coral Quay. From World settings, start an event there, end it or disable future events. Catch a turquoise spirit for 10 XP or gather three stars for 15 XP. Each event lasts 60 seconds of active outdoor play. Leaving the area ends it without penalty. Manual starts have a 60 second cooldown.

Companion lets you choose Pip the sky fox, Lumi the moon rabbit or Solo. The choice is saved locally. Companions follow exploration and do not change combat stats.

Daily challenges rotate at local midnight. Three objectives are drawn from seven tasks. Claim XP in Missions before the reset. Each challenge pays 10 XP. The third also pays a 20 XP bonus. Daily state uses the same local browser save as the campaign.

## Verification

Run the Node scripts test-realm-events.mjs and test-realm-daily.mjs in scripts/ for simulated timing and reward checks. The Python Playwright checks check-realm-{atlas,sound,events,pets,daily}.py accept an optional site base URL. They run with isolated touch-enabled Chromium profiles. The sound check measures the audio signal. The event check moves to the stars directly. The companion check relocates the player and holds the flight key.
