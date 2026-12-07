// Local XP / level persistence for Realm Quest.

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
    xp: 0,
    completedMissions: [],
    activeMissionId: 'plaza_briefing',
    relics: 0,
    wins: 0,
    avatarId: 'scout',
    customAvatar: null,
    flags: {}
  };
}

function sanitize(data) {
  const base = fresh();
  if (!data || typeof data !== 'object') return base;
  base.xp = Math.max(0, data.xp | 0);
  base.completedMissions = Array.isArray(data.completedMissions)
    ? [...new Set(data.completedMissions.filter((id) => typeof id === 'string'))]
    : [];
  base.activeMissionId = typeof data.activeMissionId === 'string'
    ? data.activeMissionId
    : base.activeMissionId;
  base.relics = Math.max(0, data.relics | 0);
  base.wins = Math.max(0, data.wins | 0);
  base.avatarId = typeof data.avatarId === 'string' ? data.avatarId : 'scout';
  base.customAvatar = data.customAvatar && typeof data.customAvatar === 'object'
    ? data.customAvatar
    : null;
  base.flags = data.flags && typeof data.flags === 'object' ? { ...data.flags } : {};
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

export function resetProgress() {
  const blank = fresh();
  saveProgress(blank);
  return blank;
}
