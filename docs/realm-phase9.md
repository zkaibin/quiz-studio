# Phase 9 · Coral Quay

After the tutorial, open Missions and take the ferry to Coral Quay. The return service goes to Lantern Pier. Fast travel lists the capital, Lantern Pier, Echo Hollow, the mountain shrine and Coral Quay. Discover stops on foot or by ferry. Completed campaign milestones unlock corresponding stops for returning players.

Enter the doors under blue awnings for journal clues or red awnings for gear. The shops share the existing coin balance and equipment. Walk to the counter and press E or tap the interaction button. Walk back to the door to leave. Reloading from an interior starts outdoors.

The striped lighthouse leads to the Tide Vault. Open the gate and restore the beacon for 40 XP once. After Light the Way Home, read the log on the ferry landing, check the restored beacon outside the lighthouse and return to the landing to duel the Gale Captain. The chapter pays 250 XP. Earlier puzzle progress counts.

## Checks

Run npm run test:realm and node scripts/test-realm-training.mjs for campaign and combat checks. The Playwright checks in scripts/check-realm-{isle,rooms,vault,travel,fleet}.py take an optional base URL. They use touch-enabled Chromium. The interiors and vault tests move to interaction points directly. The fleet test starts with a completed beacon and shortens the duel to verify the victory and save flow.
