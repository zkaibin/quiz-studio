// Open-city stability: drive pad vs building face, hill smoothness, free-drivable alignment.
import assert from 'assert';
import {
  setCity, FACE, FACE_ORGANIC, PITCH, GRID, isFreeDrivable, isDrivable, cellInfo, currentCity
} from '../js/city-map.js';
import {
  groundHeight, groundSlopeMagnitude, usesOrganicLayout, softKerbClamp, nearestRoad
} from '../js/city-terrain.js';

setCity('singapore');
assert.ok(usesOrganicLayout(currentCity()), 'singapore uses organic layout');
assert.ok(FACE_ORGANIC > FACE, 'organic face is set back from grid face');

// Find a built block (not park/landmark) so free-drivable reflects building pads.
let block = null;
for (let i = 1; i < GRID - 1 && !block; i++) {
  for (let j = 1; j < GRID - 1 && !block; j++) {
    const c = cellInfo(i, j);
    if (c.kind === 'downtown' || c.kind === 'shophouse' || c.kind === 'mixed' || c.kind === 'residential') {
      block = { i, j, kind: c.kind };
    }
  }
}
assert.ok(block, 'expected a built city block');

const at = (ox, oz = PITCH * 0.5) => ({
  x: block.i * PITCH + ox,
  z: block.j * PITCH + oz
});

// Sidewalk strip in front of organic building face stays walkable.
{
  const p = at(FACE + 1);
  assert.equal(isDrivable(p.x, p.z), false, 'frontage strip is not asphalt');
  assert.equal(isFreeDrivable(p.x, p.z), true, 'frontage sidewalk remains drivable');
}

// Just past FACE_ORGANIC is building volume — must be solid.
{
  const p = at(FACE_ORGANIC + 2);
  assert.equal(isDrivable(p.x, p.z), false, 'interior frontage is not asphalt');
  assert.equal(isFreeDrivable(p.x, p.z), false, 'must not ghost through building volume');
}

// Block centre stays blocked (centre towers).
{
  const p = at(PITCH * 0.5);
  assert.equal(isFreeDrivable(p.x, p.z), false, 'block centre is solid');
}

// Flat open-city drive surface (district-matched).
{
  let maxSlope = 0;
  let maxH = 0;
  for (let i = 0; i < 300; i++) {
    const x = i * 3;
    const z = i * 1.4;
    const slope = groundSlopeMagnitude(x, z, currentCity());
    const h = groundHeight(x, z, currentCity());
    if (slope > maxSlope) maxSlope = slope;
    if (h > maxH) maxH = h;
  }
  assert.equal(maxSlope, 0, `open-city slope must be flat, got ${maxSlope}`);
  assert.equal(maxH, 0, `open-city ground height must be 0, got ${maxH}`);
}

// Soft-kerb clamp returns a point on/near the carriageway (used by mid-speed capped pull).
{
  const deep = at(FACE_ORGANIC + 8);
  assert.equal(isFreeDrivable(deep.x, deep.z), false, 'deep pad sample blocked');
  const clamped = softKerbClamp(deep.x, deep.z, currentCity());
  const road = nearestRoad(clamped.x, clamped.z, currentCity());
  assert.ok(road.dist <= 14.5 + 1e-6, `soft kerb should land within drive limit, dist=${road.dist}`);
  const jump = Math.hypot(clamped.x - deep.x, clamped.z - deep.z);
  assert.ok(jump > 0.5, 'soft kerb should pull out of the pad');
}

console.log('test-open-city-stability: ok');
