import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import { assertPhysicalBackupGeometry, physicalBackupGeometry, physicalBackupPoint } from '../tests/lib/backup-geometry-oracle.mjs';

const frozen = JSON.parse(readFileSync(new URL('../fixtures/backups/current-dirty-geometry.json', import.meta.url), 'utf8'));

test('fixture oracle scales both lattice and off-grid nodes as exact fractions',()=>{
  assert.deepEqual(physicalBackupPoint(['l','216','-192'],1.5),['l','324','-288']);
  assert.deepEqual(physicalBackupPoint(['l','1','-1'],1.5),['q','1','160','-1','160']);
  assert.deepEqual(physicalBackupPoint(['q','1','1200','1','1200'],5),['l','1','1']);
});

test('fixture oracle preserves topology and rejects a changed material or node',()=>{
  const preserved=structuredClone(frozen);
  const expected=physicalBackupGeometry(frozen.after,5);
  assert.deepEqual(expected.plan_graph.edges,frozen.after.plan_graph.edges);
  assert.deepEqual(expected.plan_graph.rooms,frozen.after.plan_graph.rooms);
  assert.deepEqual(frozen,preserved);
  assertPhysicalBackupGeometry(expected,expected);
  const changedPoint=structuredClone(expected);
  changedPoint.plan_graph.nodes[0].p[1]='9999';
  assert.throws(()=>assertPhysicalBackupGeometry(changedPoint,expected));
  const changedWall=structuredClone(expected);
  changedWall.walls[0].cm++;
  assert.throws(()=>assertPhysicalBackupGeometry(changedWall,expected));
});
