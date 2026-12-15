// Local XP / level persistence for Realm Quest (schema-versioned for commercial sync).
import { REALM_SCHEMA_VERSION } from './realm/config.js';
import { createLocalPlayerId } from './realm/net.js';

const LOCAL_KEY = 'realmQuestProgress';
const XP_PER_LEVEL = 100;

export function xpForLevel(level) {
  return Math.max(1, level | 0) * XP_PER_LEVEL;
}

export function levelFromXp(xp) {
  let level = 1;
  let remaining = Math.max(0, xp | 0);
  while (remaining >= xpForLevel(level)) {
    remaining -= xpForLevel(level);
    level += 1;
    if (level > 99) break;
  }
  return { level, xpIntoLevel: remaining, xpToNext: xpForLevel(level) };
}

function fresh() {
  return {
    schemaVersion: REALM_SCHEMA_VERSION,
    playerId: createLocalPlayerId(),
    xp: 0,
    completedMissions: [],
    activeMissionId: 'plaza_briefing',
    relics: 0,
    wins: 0,
    avatarId: 'ren_kai',
    customAvatar: null,
    flags: {},
    // Reserved for cloud / multiplayer resume
    lastPosition: null,
    inventory: [],
    updatedAt: Date.now()
  };
}

function migrate(data) {
  const base = fresh();
  if (!data || typeof data !== 'object') return base;
  const version = data.schemaVersion | 0;
  // v0 → v1: add schema + playerId + inventory slots
  if (version < 1) {
    data = {
      ...base,
      ...data,
      schemaVersion: 1,
      playerId: data.playerId || base.playerId,
      inventory: Array.isArray(data.inventory) ? data.inventory : [],
      lastPosition: data.lastPosition || null
    };
  }
  return data;
}

function sanitize(data) {
  const migrated = migrate(data);
  const base = fresh();
  base.schemaVersion = REALM_SCHEMA_VERSION;
  base.playerId = typeof migrated.playerId === 'string' ? migrated.playerId : base.playerId;
  base.xp = Math.max(0, migrated.xp | 0);
  base.completedMissions = Array.isArray(migrated.completedMissions)
    ? [...new Set(migrated.completedMissions.filter((id) => typeof id === 'string'))]
    : [];
  base.activeMissionId = migrated.activeMissionId === null || typeof migrated.activeMissionId === 'string'
    ? migrated.activeMissionId
    : base.activeMissionId;
  base.relics = Math.max(0, migrated.relics | 0);
  base.wins = Math.max(0, migrated.wins | 0);
  const alias = {
    goku: 'ren_kai',
    vegeta: 'kael_voss',
    android17: 'mira_sol',
    android18: 'mira_sol',
    piccolo: 'orin_quill',
    frieza: 'vesper_lane'
  };
  const savedAvatar = typeof migrated.avatarId === 'string' ? migrated.avatarId : 'ren_kai';
  base.avatarId = alias[savedAvatar] || savedAvatar;
  base.customAvatar = migrated.customAvatar && typeof migrated.customAvatar === 'object'
    ? migrated.customAvatar
    : null;
  base.flags = migrated.flags && typeof migrated.flags === 'object' ? { ...migrated.flags } : {};
  base.lastPosition = migrated.lastPosition && typeof migrated.lastPosition === 'object'
    ? {
      x: +migrated.lastPosition.x || 0,
      y: +migrated.lastPosition.y || 0,
      z: +migrated.lastPosition.z || 0,
      yaw: +migrated.lastPosition.yaw || 0
    }
    : null;
  base.inventory = Array.isArray(migrated.inventory) ? migrated.inventory.slice(0, 64) : [];
  base.updatedAt = Date.now();
  return base;
}

export function loadProgress() {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    return sanitize(raw ? JSON.parse(raw) : null);
  } catch {
    return fresh();
  }
}

export function saveProgress(progress) {
  const clean = sanitize(progress);
  try { localStorage.setItem(LOCAL_KEY, JSON.stringify(clean)); } catch { /* ignore */ }
  return clean;
}

export function awardXp(progress, amount) {
  const next = sanitize(progress);
  next.xp += Math.max(0, amount | 0);
  return saveProgress(next);
}

export function completeMission(progress, missionId) {
  const next = sanitize(progress);
  if (!next.completedMissions.includes(missionId)) {
    next.completedMissions.push(missionId);
  }
  return saveProgress(next);
}

export function saveLastPosition(progress, transform) {
  const next = sanitize(progress);
  next.lastPosition = {
    x: +transform.x || 0,
    y: +transform.y || 0,
    z: +transform.z || 0,
    yaw: +transform.yaw || 0
  };
  return saveProgress(next);
}

/** Export blob suitable for future cloud sync APIs. */
export function exportProgressEnvelope(progress) {
  const clean = sanitize(progress);
  return {
    schemaVersion: clean.schemaVersion,
    playerId: clean.playerId,
    savedAt: clean.updatedAt,
    progress: clean
  };
}

export function resetProgress() {
  const blank = fresh();
  saveProgress(blank);
  return blank;
}
