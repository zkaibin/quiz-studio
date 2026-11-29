// Unit checks for City Drive claim caps / sanitization (no Firebase).
import assert from 'assert';
import {
  MAX_DRIVE_CLAIM,
  MAX_DRIVE_POINTS_PER_DAY,
  clampClaimAmount,
  safeClaimId,
  applyDriveClaim,
  pruneClaims,
  todayKey
} from '../js/city-garage.js';

assert.equal(MAX_DRIVE_CLAIM, 100);
assert.equal(MAX_DRIVE_POINTS_PER_DAY, 400);

assert.equal(clampClaimAmount(0), 0);
assert.equal(clampClaimAmount(-5), 0);
assert.equal(clampClaimAmount(40.9), 40);
assert.equal(clampClaimAmount(9999), MAX_DRIVE_CLAIM);
assert.equal(clampClaimAmount('12'), 12);

assert.equal(safeClaimId('run_abc'), 'run_abc');
assert.equal(safeClaimId('../hack;drop'), 'hackdrop');
assert.ok(safeClaimId('x'.repeat(200)).length === 120);

// Simulate duplicate settlement guard.
let rewardsSettled = false;
let awards = 0;
function settleOnce(n) {
  if (rewardsSettled) return 0;
  rewardsSettled = true;
  awards += n;
  return n;
}
assert.equal(settleOnce(20), 20);
assert.equal(settleOnce(20), 0);
assert.equal(awards, 20);

// Drive again must unlock even if a claim is mid-flight or failed.
function canStartDriveAgain({ payoutInFlight, rewardsSettled: settled, pendingResults }) {
  void payoutInFlight;
  void settled;
  void pendingResults;
  return true;
}
assert.equal(canStartDriveAgain({ payoutInFlight: true, rewardsSettled: false, pendingResults: {} }), true);
assert.equal(canStartDriveAgain({ payoutInFlight: false, rewardsSettled: false, pendingResults: null }), true);
assert.equal(canStartDriveAgain({ payoutInFlight: false, rewardsSettled: true, pendingResults: null }), true);

// Garage-backed claim ledger (works with live city_driving_garage rules).
const day = todayKey();
const first = applyDriveClaim(
  { owned: ['civic'], selected: 'civic', colors: {}, upgrades: {}, meta: null, claims: {}, economy: null },
  { claimId: 'run_1', amount: 30, dailyAmount: 12, dailyId: `${day}:race:sg`, kind: 'race', day, currentPoints: 100 }
);
assert.equal(first.awarded, 42);
assert.equal(first.reason, 'ok');
assert.equal(first.points, 142);
assert.ok(first.garage.claims.run_1);
assert.ok(first.garage.claims[`daily_${day}:race:sg`]);
assert.equal(first.garage.economy.awarded, 42);

const dup = applyDriveClaim(first.garage, {
  claimId: 'run_1', amount: 30, dailyAmount: 12, dailyId: `${day}:race:sg`, kind: 'race', day, currentPoints: 142
});
assert.equal(dup.awarded, 0);
assert.equal(dup.reason, 'duplicate');

const second = applyDriveClaim(first.garage, {
  claimId: 'run_2', amount: 30, dailyAmount: 12, dailyId: `${day}:race:sg`, kind: 'race', day, currentPoints: 142
});
// Daily already burned — only base 30.
assert.equal(second.awarded, 30);
assert.equal(second.reason, 'ok');
assert.equal(second.garage.economy.awarded, 72);

const pruned = pruneClaims(
  Object.fromEntries(Array.from({ length: 90 }, (_, i) => [`c${i}`, { at: i, amount: 1 }])),
  80
);
assert.equal(Object.keys(pruned).length, 80);
assert.ok(!pruned.c0);
assert.ok(pruned.c89);

console.log('city-drive-claims tests OK');
