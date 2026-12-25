"""Retired Arena sculpt stage.

Shared fighters now use the Realm Quest GLBs in assets/realm/cast.
This script no longer writes per-game copies or Arena-only fighters.
"""
raise SystemExit(
    'arena-sculpt.py is retired. Rebuild shared fighters with '
    'python scripts/build-realm-cast.py or python scripts/build-arena.py.'
)
