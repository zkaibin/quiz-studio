// The board ranks real runs saved on this device. No account IDs or names
// are stored alongside times, and each course has its own table.
export function topRuns(rows) {
  if (!Array.isArray(rows)) return [];
  return rows.filter(r => Number.isFinite(r?.time) && r.time > 0 && typeof r.car === 'string')
    .sort((a,b)=>a.time-b.time).slice(0,5);
}

export function createRecords(courses,progress) {
  const picker = document.getElementById('record-course');
  const board = document.getElementById('record-board');
  const badges = document.getElementById('driver-badges');
  const tables = new Map();
  for (const course of courses) {
    picker.add(new Option(course.name, course.id));
    let rows;
    try { rows = JSON.parse(localStorage.getItem('city:times:'+course.id)); } catch { /* empty */ }
    tables.set(course.id, topRuns(rows));
  }
  function render() {
    const rows = tables.get(picker.value) || [];
    board.replaceChildren();
    for (const row of rows) {
      const item = document.createElement('li');
      item.textContent = row.car + ' · ' + row.time.toFixed(2) + ' s';
      board.append(item);
    }
    if (!rows.length) board.textContent = 'Finish this course to post the first time.';
    const earned = progress.progress.milestones;
    badges.replaceChildren();
    for (const m of progress.milestones) {
      const item = document.createElement('li');
      item.classList.toggle('earned',!!earned[m.id]);
      item.textContent = (earned[m.id] ? '✓ ' : '○ ') + m.label + ' · ' + m.blurb;
      badges.append(item);
    }
    const n = progress.milestones.filter(m=>earned[m.id]).length;
    document.getElementById('record-count').textContent = n + '/' + progress.milestones.length;
  }
  function post(course,car,time) {
    if (!tables.has(course)) return;
    const rows = topRuns([...tables.get(course),{car,time}]);
    tables.set(course,rows);
    try { localStorage.setItem('city:times:'+course,JSON.stringify(rows)); }
    catch { document.getElementById('record-scope').textContent = 'Session only'; }
    picker.value = course;
    render();
  }
  picker.addEventListener('change',render);
  document.getElementById('record-panel').addEventListener('toggle',render);
  render();
  return {render,post};
}
