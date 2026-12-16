# Realm Quest · Phase 4

1. After the tutorial, use Missions → Find dojo and enter the building. Punch the dummy for Jun’s target test or press E for the coach. The drills are punch–kick, guard–punch–kick and guard–kick–punch–kick. Each first completion pays 15 XP. Hold Guard or U through contact. Leave practice returns through the result screen.
2. Street Phantom closes with a rush. Verdant Fist retreats and uses a pulse. Peak Sovereign chains a dash and a kick. Watch the countdown, interrupt the wind-up or guard. The decision clock uses simulation time.
3. Missions → Skill paths gives one point per 25 lifetime XP, shared by avatars. Iron fist leads to Solar Dawn (G or Dawn). Stone guard leads to Reversal. Skills apply in duels and practice.
4. Missions → Jun’s shop & inventory gives one coin per five lifetime XP, less purchases. Buying equips an item. Switching owned gear is free. One belt and one charm apply in battle. These are stat bonuses, without outfit changes.
5. Missions → Visit Lantern Pier points to the western dock and then the pavilion. Lian patrols the deck and stops near visitors. Before Jun’s test she directs players to the workshop. Once Jun pays for the test, the delivery is available from Missions and Lian pays 30 XP once. It is separate from Lake Crossing.

## Verification

Run `node scripts/test-realm-training.mjs` for drill timing, attack patterns at two simulation rates, skills and gear. The Python Playwright scripts `check-realm-spar.py`, `check-realm-duel.py`, `check-realm-growth.py` and `check-realm-pier.py` use a local server by default. They start at selected checkpoints or with seeded saves. The duel script isolates the battle renderer. The pier test walks from the dock and checks a repeat visit. These checks do not simulate an uninterrupted campaign.
