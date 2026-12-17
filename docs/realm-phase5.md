# Realm Quest · Phase 5

Open Missions → World settings to switch between the automatic 12-minute day, noon, sunset and midnight. The automatic clock starts at noon on page load. Regional showers use a three-minute cycle and become snow in the mountains. Fixed weather overrides are clear, rain and snow. Reduced-motion users start with fixed daylight and clear skies. Settings are saved on this device.

Sora and Tao walk the plaza avenue. Nori patrols the western dock. Each pauses to talk at close range. The travellers use existing cast models and load within 38 world units.

Echo Hollow opens toward lower Z at (52, 38). Walk in from (52, 35) and press E at the chest. Its Echo Jewel grants 25 XP once and appears in the inventory. The cave is accessible before finishing the original campaign.

The Silent Bell continues after Peak Sovereign, including for saved games that previously reached free roam. Meet Sora, read the carving at Echo Hollow, talk to Lian and ring the bell at the mountain shrine. The chapter awards 145 XP independently of the treasure and Jun’s optional quest. Reading the carving grants the jewel if it was missed earlier. The chapter can be played in any weather or lighting.

## Verification

Run the Python Playwright scripts in scripts/ from the repository root. check-realm-sky.py compares saved display choices using the mobile menu. check-realm-town.py approaches Sora. check-realm-cave.py walks through the entrance and back out. check-realm-bell.py seeds a seven-mission save with the jewel and verifies each new conversation and award through free roam. Tests use controlled starting points and mobile emulation. The chapter test moves between locations directly, so it does not measure travel time.
