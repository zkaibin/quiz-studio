# Realm Quest movement and guide checks

Run from the repository root with Node 24, Python Playwright and Chromium.

    npm run test:realm
    npm run test:realm-cast
    python scripts/check-realm-phase1.py --motion
    python scripts/check-realm-phase1.py --forest

The movement test exercises the actual controller with a simulated drop, a wall and a 700 ms frame. Ground travel is capped at 1.2 units per displayed frame. Normal walk and run speeds at 10 fps stay below the cap. The existing simulation budget still applies to gravity, attack clocks and flight. A jump starts on press. Leaving a ledge allows 100 ms of grace, and a press up to 120 ms before landing can start the next jump. Holding the control still activates flight.

The browser test runs in a new 390 × 844 touch context. It skips the tutorial after checking the lesson layout, taps Jump, holds Space for flight and releases to land. It places the avatar near Pia using the debug API and tests touch and keyboard interaction. Escape and Talk later keep the briefing open for another visit. Next awards 25 XP and unlocks the Street Phantom duel. The landscape check rotates to 640 × 360 while the dialog is open.

The 12 initial portrait frame intervals in the local SwiftShader run had a median of 191.5 ms and a nearest-rank p90 of 367 ms. The scene submitted 61 draw calls and 48,474 triangles. This is a software-rendering measurement. The 33 ms mobile target still needs physical device testing.
