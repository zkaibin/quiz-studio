// Reward/result helpers for City Driving.
// Pure helpers keep payout UI messages consistent while reducing game-loop noise.

export function normalizeResultsPayload(payload = {}) {
  const {
    title,
    summary,
    earned = 0,
    dailyBonus = 0,
    racing = false,
    rows = null
  } = payload;
  return { title, summary, earned, dailyBonus, racing, rows };
}

export function buildResultsBoardHTML(rows, formatTime) {
  return rows
    .map((r, i) => (
      `<li class="${r.you ? 'you' : ''}"><span>${i + 1}. ${r.you ? 'You' : `${r.name} · ${r.car}`}</span><span>${r.finished ? formatTime(r.time) : 'DNF'}</span></li>`
    ))
    .join('');
}

export function describeClaimOutcome({ claim, points }) {
  if (claim.reason === 'duplicate') return 'Rewards already claimed for this drive.';
  if (claim.reason === 'day-cap' || (claim.dayCapHit && claim.awarded === 0)) return 'Daily City Drive point limit reached.';
  if (claim.awarded <= 0) return 'No points this run';
  if (claim.reason === 'partial') return `+${claim.awarded} points (daily cap) · total ${points}`;
  return `+${claim.awarded} points · total ${points}`;
}

export function describeClaimFailure({ code, displayTotal }) {
  if (/permission|insufficient/i.test(String(code))) {
    return 'Permission denied saving points — try Drive again, or re-sign in.';
  }
  if (/timeout/i.test(String(code))) {
    return 'Saving points timed out. Tap Drive again to retry.';
  }
  return `+${displayTotal} points could not be saved. Tap Drive again to retry, or it will start a new drive.`;
}
