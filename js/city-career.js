// Device-local XP has no exchange value in the points garage.
const fields = ['xp','metres','drives','missions','wins','peak','stage'];
export const driverLevel = xp => 1 + Math.floor(xp / 250);

export function readDriver(raw = {}) {
  return Object.fromEntries(fields.map(k => [k,
    Number.isFinite(raw?.[k]) ? Math.max(0, raw[k]) : 0]));
}

export function scoreDrive(driver, { metres, peak, mission, win, finish, stage }) {
  if (!(metres >= 1) && !mission && !finish) return driver;
  const advance = mission && stage === driver.stage + 1;
  const xp = (advance ? 75 : 0) + Math.floor(metres / 50) + (mission ? 50 : 0) + (finish ? 25 : 0) + (win ? 50 : 0);
  return {
    stage: driver.stage + Number(!!advance),
    xp: driver.xp + xp, metres: driver.metres + metres,
    peak: Math.max(driver.peak, peak), drives: driver.drives + 1,
    missions: driver.missions + Number(!!mission), wins: driver.wins + Number(!!win)
  };
}

export function createCareer() {
  const memory = new Map();
  let key, driver, volatile = false;
  function render() {
    const level = driverLevel(driver.xp);
    document.getElementById('driver-level').textContent = 'Driver · Level ' + level;
    document.getElementById('driver-xp').textContent = driver.xp % 250 + ' / 250 XP';
    document.getElementById('driver-bar').value = driver.xp % 250;
    document.getElementById('driver-stats').textContent =
      [driver.drives+(driver.drives===1?' drive':' drives'), (driver.metres/1000).toFixed(2)+' km',
       Math.round(driver.peak*3.6)+' km/h best', driver.missions+(driver.missions===1?' mission':' missions'), driver.wins+(driver.wins===1?' win':' wins')].join(' · ');
    document.getElementById('driver-save').textContent = volatile ? 'Session only · storage unavailable' :
      (key.endsWith(':guest') ? 'Guest' : 'Account') + ' · saved on this device';
  }
  function select(uid) {
    key = 'city:driver:1:' + (uid || 'guest');
    driver = memory.get(key);
    if (!driver) {
      try { driver = readDriver(JSON.parse(localStorage.getItem(key))); }
      catch { driver = readDriver(); volatile = true; }
    }
    render();
  }
  function record(trip) {
    const before = driver;
    driver = scoreDrive(driver, trip);
    memory.set(key, driver);
    try { localStorage.setItem(key, JSON.stringify(driver)); volatile = false; }
    catch { volatile = true; }
    render();
    const promoted = driverLevel(driver.xp) > driverLevel(before.xp);
    document.getElementById('driver-result').textContent =
      '+' + (driver.xp-before.xp) + ' XP · ' + (promoted?'Level up! ':'Level ') + driverLevel(driver.xp) +
      (driver.stage > before.stage ? ' · Stage ' + driver.stage + ' cleared (+75 XP included)' : '');
  }
  select();
  return {select, record, get level() { return driverLevel(driver.xp); }, get stage() { return driver.stage; }};
}
