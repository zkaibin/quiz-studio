/**
 * Shared learning helpers for the older games.
 * Rewards use the site's existing points currency (QuizRewards / total_points).
 */
(function (global) {
  const POINTS_KEY = 'quizStudioPoints';
  const DAILY_KEY = 'quizStudioGamePointsDay';
  const DAILY_CAP = 30;
  const MISS_PREFIX = 'quizStudioMissed:';

  function todayStamp() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }

  function readJson(key, fallback) {
    try {
      const parsed = JSON.parse(localStorage.getItem(key) || 'null');
      return parsed == null ? fallback : parsed;
    } catch (error) {
      return fallback;
    }
  }

  function localTotal() {
    return Math.max(0, parseInt(localStorage.getItem(POINTS_KEY) || '0', 10) || 0);
  }

  function dailyState() {
    const saved = readJson(DAILY_KEY, null);
    if (!saved || saved.date !== todayStamp()) return { date: todayStamp(), earned: 0 };
    return { date: saved.date, earned: Math.max(0, saved.earned | 0) };
  }

  function refreshPointsUi() {
    document.querySelectorAll('[data-points-total]').forEach((node) => {
      node.textContent = String(localTotal());
    });
  }

  function missedItems(game) {
    const list = readJson(MISS_PREFIX + game, []);
    return Array.isArray(list) ? list : [];
  }

  function rememberMiss(game, item) {
    if (!item || !item.id) return;
    const list = missedItems(game).filter((entry) => entry.id !== item.id);
    list.unshift(item);
    localStorage.setItem(MISS_PREFIX + game, JSON.stringify(list.slice(0, 30)));
  }

  function clearMiss(game, id) {
    localStorage.setItem(MISS_PREFIX + game, JSON.stringify(missedItems(game).filter((entry) => entry.id !== id)));
  }

  function pointsForScore(score, total) {
    if (global.QuizRewards && total > 0) {
      return global.QuizRewards.calculatePoints(score, total);
    }
    return Math.max(0, score | 0);
  }

  async function syncCloudPoints(amount) {
    if (!amount || !global.FB_AUTH || !global.FB_DB || !global.FB_AUTH.currentUser) return;
    try {
      const { doc, runTransaction } = await import('https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js');
      const userRef = doc(global.FB_DB, 'users', global.FB_AUTH.currentUser.uid);
      await runTransaction(global.FB_DB, async (tx) => {
        const snap = await tx.get(userRef);
        const data = snap.exists() ? snap.data() : { total_points: 0 };
        tx.set(userRef, {
          total_points: (data.total_points || 0) + amount,
          updated_at: new Date().toISOString()
        }, { merge: true });
      });
    } catch (error) {
      console.warn('Could not sync game points.', error);
    }
  }

  function awardGamePoints(requested) {
    const want = Math.max(0, requested | 0);
    const day = dailyState();
    const room = Math.max(0, DAILY_CAP - day.earned);
    const awarded = Math.min(want, room);
    if (awarded > 0) {
      localStorage.setItem(POINTS_KEY, String(localTotal() + awarded));
      day.earned += awarded;
      localStorage.setItem(DAILY_KEY, JSON.stringify(day));
      syncCloudPoints(awarded);
    }
    refreshPointsUi();
    return {
      awarded,
      requested: want,
      capped: awarded < want,
      dailyEarned: day.earned,
      dailyCap: DAILY_CAP,
      total: localTotal()
    };
  }

  function rewardSummary(result) {
    if (!result) return '';
    if (result.awarded <= 0 && result.requested > 0) {
      return `Daily points limit reached (${result.dailyCap}). Total points: ${result.total}.`;
    }
    const capNote = result.capped ? ` Daily limit ${result.dailyEarned}/${result.dailyCap}.` : ` Today ${result.dailyEarned}/${result.dailyCap}.`;
    return `You earned ${result.awarded} point${result.awarded === 1 ? '' : 's'}.${capNote} Total points: ${result.total}.`;
  }

  function reviewButton(game, startFn) {
    const count = missedItems(game).length;
    if (!count) return '';
    return `<button class="btn review-missed-btn" type="button" onclick="${startFn}">Review missed (${count})</button>`;
  }

  global.GameLearning = {
    DAILY_CAP,
    localTotal,
    dailyState,
    refreshPointsUi,
    missedItems,
    rememberMiss,
    clearMiss,
    pointsForScore,
    awardGamePoints,
    rewardSummary,
    reviewButton
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', refreshPointsUi);
  } else {
    refreshPointsUi();
  }
})(window);
