# Avatar and progression

Avatar → Color palettes & saved looks stores three named looks on this device. Storing a look saves a copy. Loading a look updates the draft. Use Preview & test moves before saving the avatar. Equipment is shared between looks.

In Missions, use Jun’s shop to equip a belt and a charm. Break crates along the capital avenue for cloth and on the western dock for brass. Crafting offers two mantles. Crafting equips the new mantle and switching costs no materials. The mantle, belt and charm bonuses stack during duels.

Achievements includes eight collectible medals. Each pays three coins once. Claim any three to unlock the Aurora palette. Eligibility checks existing completed missions, items and saved milestones.

Skill paths offers Attack, Defense, Flight and Energy. Each has three steps. All avatars share one point per 25 lifetime XP. Flight bonuses apply to duels.

## Checks

Run npm run test:realm and node scripts/test-realm-training.mjs. The Chromium checks in scripts/check-realm-{looks,wear,craft,awards,paths,kit}.py accept an optional base URL. They use isolated browser profiles. Some checks seed saved items and XP or move the player directly to a crate. The kit check starts a duel with specified gear and skills to verify the combined effects.
