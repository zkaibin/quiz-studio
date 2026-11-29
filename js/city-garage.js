// Garage persistence for City Driving: owned cars, paint and upgrades, paid for with quiz reward points.
import { CARS, UPGRADES, MAX_UPGRADE_LEVEL, defaultUpgrades, upgradeCost } from './city-cars.js';

const FS = 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';
const AUTH = 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';

/** Hard ceiling for a single City Drive payout (smash + mission + daily). */
export const MAX_DRIVE_CLAIM = 100;
/** Soft daily ceiling for all City Drive payouts combined. */
export const MAX_DRIVE_POINTS_PER_DAY = 400;
/** Keep recent claim keys so the garage doc stays bounded. */
const MAX_STORED_CLAIMS = 80;

const freshGarage = () => ({
  owned: ['civic'],
  selected: 'civic',
  colors: {},
  upgrades: {},
  meta: null,
  claims: {},
  economy: null
});

export function todayKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function clampClaimAmount(amount) {
  const n = Math.floor(Number(amount) || 0);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(MAX_DRIVE_CLAIM, n);
}

export function safeClaimId(id) {
  return String(id || '').replace(/[^a-zA-Z0-9:_-]/g, '').slice(0, 120);
}

/** Drop oldest claim entries when the map grows too large. */
export function pruneClaims(claims, max = MAX_STORED_CLAIMS) {
  const entries = Object.entries(claims || {});
  if (entries.length <= max) return { ...(claims || {}) };
  entries.sort((a, b) => (a[1]?.at | 0) - (b[1]?.at | 0));
  const keep = entries.slice(entries.length - max);
  return Object.fromEntries(keep);
}

/**
 * Pure ledger apply used by claimDriveReward (and unit tests).
 * Stores idempotent claim / daily keys on the garage doc so payouts work with
 * the already-deployed city_driving_garage + users Firestore rules.
 */
export function applyDriveClaim(garageIn, {
  claimId,
  amount = 0,
  dailyAmount = 0,
  dailyId = null,
  kind = 'drive',
  day = todayKey(),
  now = Date.now(),
  currentPoints = 0
} = {}) {
  const garage = {
    ...freshGarage(),
    ...garageIn,
    claims: { ...(garageIn?.claims || {}) },
    economy: garageIn?.economy && typeof garageIn.economy === 'object'
      ? { ...garageIn.economy }
      : null
  };
  const safeClaim = safeClaimId(claimId);
  if (!safeClaim) {
    return { garage, awarded: 0, reason: 'bad-claim', points: currentPoints, dayCapHit: false };
  }
  if (garage.claims[safeClaim]) {
    return { garage, awarded: 0, reason: 'duplicate', points: currentPoints, dayCapHit: false };
  }

  const base = clampClaimAmount(amount);
  const dailyKey = dailyId ? `daily_${safeClaimId(dailyId)}` : null;
  const dailyAlready = !!(dailyKey && garage.claims[dailyKey]);
  const dailyCredit = dailyKey && !dailyAlready ? clampClaimAmount(dailyAmount) : 0;
  const requested = clampClaimAmount(base + dailyCredit);

  const economy = garage.economy && garage.economy.day === day
    ? garage.economy
    : { day, awarded: 0 };
  const awardedToday = economy.awarded | 0;
  const room = Math.max(0, MAX_DRIVE_POINTS_PER_DAY - awardedToday);

  if (room <= 0 || requested <= 0) {
    garage.claims[safeClaim] = {
      amount: 0,
      day,
      kind,
      reason: requested <= 0 ? (dailyAlready ? 'daily-duplicate' : 'zero') : 'day-cap',
      at: now
    };
    garage.claims = pruneClaims(garage.claims);
    garage.economy = { day, awarded: awardedToday };
    return {
      garage,
      awarded: 0,
      reason: requested <= 0 ? (dailyAlready ? 'daily-duplicate' : 'zero') : 'day-cap',
      points: currentPoints,
      dayCapHit: room <= 0
    };
  }

  const awarded = Math.min(requested, room);
  garage.claims[safeClaim] = { amount: awarded, day, kind, at: now };
  if (dailyKey && dailyCredit > 0 && awarded > 0) {
    garage.claims[dailyKey] = {
      amount: Math.min(dailyCredit, awarded),
      day,
      kind: 'daily',
      at: now
    };
  }
  garage.claims = pruneClaims(garage.claims);
  garage.economy = { day, awarded: awardedToday + awarded };

  return {
    garage,
    awarded,
    reason: awarded < requested ? 'partial' : 'ok',
    points: currentPoints + awarded,
    dayCapHit: awarded < requested && room < requested
  };
}

function sanitize(data) {
  const garage = freshGarage();
  if (!data) return garage;
  const ids = CARS.map((c) => c.id);
  garage.owned = ['civic', ...(data.owned || []).filter((id) => ids.includes(id) && id !== 'civic')];
  garage.selected = garage.owned.includes(data.selected) ? data.selected : 'civic';
  garage.colors = data.colors || {};
  for (const id of garage.owned) {
    const saved = (data.upgrades && data.upgrades[id]) || {};
    garage.upgrades[id] = defaultUpgrades();
    for (const u of UPGRADES) garage.upgrades[id][u.id] = Math.max(0, Math.min(MAX_UPGRADE_LEVEL, saved[u.id] | 0));
  }
  garage.meta = data.meta && typeof data.meta === 'object' ? data.meta : null;
  // Preserve payout ledger fields used by claimDriveReward.
  garage.claims = data.claims && typeof data.claims === 'object' ? { ...data.claims } : {};
  garage.economy = data.economy && typeof data.economy === 'object'
    ? { day: String(data.economy.day || ''), awarded: data.economy.awarded | 0 }
    : null;
  return garage;
}

export function createGarageStore() {
  const store = { user: null, db: null, fs: null, points: 0, garage: sanitize(null), ready: null };

  store.loadError = '';

  // Auth and garage loading are separate so a Firestore failure never looks like being signed out.
  async function resolveUser() {
    await import('./firebase-config.js');
    store.fs = store.fs || await import(FS);
    store.db = window.FB_DB;
    const auth = window.FB_AUTH;
    if (typeof auth.authStateReady === 'function') await auth.authStateReady();
    store.user = auth.currentUser || await new Promise((resolve) => {
      const timeout = setTimeout(() => resolve(null), 6000);
      import(AUTH).then(({ onAuthStateChanged }) => {
        const off = onAuthStateChanged(auth, (u) => { clearTimeout(timeout); off(); resolve(u); });
      });
    });
  }

  store.init = async () => {
    store.loadError = '';
    try {
      if (!store.user) await resolveUser();
    } catch (error) {
      console.warn('City Driving auth unavailable.', error);
      store.user = null;
      return;
    }
    if (store.user) {
      try { await store.refresh(); } catch (error) {
        console.warn('City Driving data failed to load.', error);
        store.loadError = 'Signed in, but your garage could not be loaded. Please try again.';
      }
    }
  };

  store.ready = store.init();

  // Points and garage load independently so a garage failure never zeroes the points balance.
  store.refresh = async () => {
    const { doc, getDoc } = store.fs;
    store.loadError = '';
    const [userRes, garageRes] = await Promise.allSettled([
      getDoc(doc(store.db, 'users', store.user.uid)),
      getDoc(doc(store.db, 'city_driving_garage', store.user.uid))
    ]);
    if (userRes.status === 'fulfilled') {
      store.points = userRes.value.exists() ? (userRes.value.data().total_points || 0) : 0;
    } else {
      console.warn('City Driving points failed to load.', userRes.reason);
    }
    if (garageRes.status === 'fulfilled') {
      store.garage = sanitize(garageRes.value.exists() ? garageRes.value.data() : null);
    } else {
      console.warn('City Driving garage failed to load.', garageRes.reason);
      store.garage = sanitize(null);
      store.loadError = 'Signed in, but your garage could not be loaded. Showing the starter car; please try again.';
    }
  };

  /**
   * Idempotent City Drive payout.
   * Uses city_driving_garage + users (rules already live in production).
   * Separate city_driving_claims / economy collections are optional and were
   * failing with permission-denied before those rules were deployed.
   */
  store.claimDriveReward = async ({
    claimId,
    amount = 0,
    dailyAmount = 0,
    dailyId = null,
    kind = 'drive'
  } = {}) => {
    if (!store.user) return { ok: false, awarded: 0, reason: 'signed-out', points: store.points };
    const safeClaim = safeClaimId(claimId);
    if (!safeClaim) return { ok: false, awarded: 0, reason: 'bad-claim', points: store.points };

    const base = clampClaimAmount(amount);
    const dailyWanted = dailyId ? clampClaimAmount(dailyAmount) : 0;
    if (base <= 0 && dailyWanted <= 0) {
      return { ok: true, awarded: 0, reason: 'zero', points: store.points };
    }

    const { doc, runTransaction } = store.fs;
    const uid = store.user.uid;
    const garageRef = doc(store.db, 'city_driving_garage', uid);
    const userRef = doc(store.db, 'users', uid);
    const day = todayKey();

    const result = await runTransaction(store.db, async (tx) => {
      const [userSnap, garageSnap] = await Promise.all([tx.get(userRef), tx.get(garageRef)]);
      const currentPoints = userSnap.exists() ? (userSnap.data().total_points || 0) : 0;
      const garage = sanitize(garageSnap.exists() ? garageSnap.data() : null);
      const applied = applyDriveClaim(garage, {
        claimId: safeClaim,
        amount: base,
        dailyAmount: dailyWanted,
        dailyId,
        kind,
        day,
        currentPoints
      });
      tx.set(garageRef, applied.garage);
      if (applied.awarded > 0) {
        tx.set(userRef, { total_points: applied.points }, { merge: true });
      }
      return applied;
    });

    store.points = result.points;
    store.garage = result.garage;
    return { ok: true, awarded: result.awarded, reason: result.reason, points: result.points, dayCapHit: result.dayCapHit };
  };

  // Deprecated: always mint a unique claim id (not safe against farming). Prefer claimDriveReward.
  store.awardPoints = async (amount) => {
    console.warn('City Driving awardPoints is deprecated; use claimDriveReward.');
    return false;
  };

  store.save = async () => {
    if (!store.user) return;
    const { doc, setDoc } = store.fs;
    await setDoc(doc(store.db, 'city_driving_garage', store.user.uid), store.garage);
  };

  // Lightweight progression blob (streaks, best times without ghosts) merged into the garage doc.
  store.saveMeta = async (meta) => {
    if (!store.user || !meta) return;
    store.garage.meta = meta;
    const { doc, setDoc } = store.fs;
    await setDoc(doc(store.db, 'city_driving_garage', store.user.uid), { meta }, { merge: true });
  };

  // Atomically deducts points and applies the garage change.
  async function spend(cost, apply) {
    if (!store.user) throw new Error('Sign in to use points.');
    const { doc, runTransaction } = store.fs;
    const userRef = doc(store.db, 'users', store.user.uid);
    const garageRef = doc(store.db, 'city_driving_garage', store.user.uid);
    const result = await runTransaction(store.db, async (tx) => {
      const [userSnap, garageSnap] = await Promise.all([tx.get(userRef), tx.get(garageRef)]);
      const points = userSnap.exists() ? (userSnap.data().total_points || 0) : 0;
      if (points < cost) throw new Error('Not enough points.');
      const garage = sanitize(garageSnap.exists() ? garageSnap.data() : null);
      apply(garage);
      tx.set(userRef, { total_points: points - cost }, { merge: true });
      tx.set(garageRef, garage);
      return { points: points - cost, garage };
    });
    store.points = result.points;
    store.garage = result.garage;
  }

  store.buyCar = (car) => spend(car.price, (g) => {
    if (g.owned.includes(car.id)) throw new Error('Already owned.');
    g.owned.push(car.id);
    g.upgrades[car.id] = defaultUpgrades();
    g.selected = car.id;
  });

  store.buyUpgrade = (carId, upgradeId) => {
    const level = store.garage.upgrades[carId]?.[upgradeId] ?? 0;
    if (level >= MAX_UPGRADE_LEVEL) return Promise.reject(new Error('Max level.'));
    return spend(upgradeCost(upgradeId, level), (g) => {
      if (!g.owned.includes(carId)) throw new Error('Car not owned.');
      if (g.upgrades[carId][upgradeId] !== level) throw new Error('Garage changed, try again.');
      g.upgrades[carId][upgradeId] = level + 1;
    });
  };

  return store;
}
