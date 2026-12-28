import { expect, test } from '@playwright/test';
import { edgeStretch, quadAngle, rectQuad, rotationAbout } from '../src/math/geometry.js';
import { homography } from '../src/math/linear.js';
import { flatMesh, meshPoint, resampleMesh } from '../src/layers/mesh.js';
import { renameOldFields } from '../src/project/migrate.js';

test('homography sends each corner to its target', () => {
  const target = [
    [10, 5],
    [90, 15],
    [80, 70],
    [5, 60],
  ];
  const project = homography(rectQuad(0, 0, 1, 1), target);
  rectQuad(0, 0, 1, 1).forEach(([x, y], i) => {
    const [u, v] = project(x, y);
    expect(u).toBeCloseTo(target[i][0], 6);
    expect(v).toBeCloseTo(target[i][1], 6);
  });
});

test('stretching a side leaves the opposite one still', () => {
  const quad = rectQuad(0, 0, 100, 50);
  const stretched = quad.map(edgeStretch(quad, 1, [200, 25]));
  expect(stretched).toEqual(rectQuad(0, 0, 200, 50));
});

test('rotation is measured from the top side', () => {
  const quad = rectQuad(0, 0, 100, 50).map(rotationAbout([50, 25], Math.PI / 6));
  expect(quadAngle(quad)).toBeCloseTo(Math.PI / 6, 6);
});

test('fields from version 3 are renamed', () => {
  const old = {
    v: 3,
    items: [
      { id: 1, kind: 'olas', mid: 'fx:olas', op: 0.5, bd: { c: '#fff', w: 0.03, s: 'fija' } },
    ],
    media: [],
    groups: [{ id: 2, op: 1 }],
    scenes: [{ st: [{ id: 1, mid: 'fx:olas', op: 1 }] }],
  };
  const project = renameOldFields(old);
  expect(project.items[0]).toMatchObject({
    mediaId: 'fx:olas',
    opacity: 0.5,
    border: { s: 'fija' },
  });
  expect(project.groups[0].opacity).toBe(1);
  expect(project.scenes[0].st[0].mediaId).toBe('fx:olas');
  expect(old.items[0].mid).toBe('fx:olas');
});

test('a mesh passes through its points and keeps its bend when refined', () => {
  for (const smooth of [true, false]) {
    const mesh = flatMesh(3, smooth);
    expect(meshPoint(mesh, 0.37, 0.81)[0]).toBeCloseTo(0.37, 9);
    expect(meshPoint(mesh, 1.2, -0.1)[1]).toBeCloseTo(-0.1, 9);
    mesh.p[5] = [0.4, 0.25];
    expect(meshPoint(mesh, 1 / 3, 1 / 3)[0]).toBeCloseTo(0.4, 9);
    const fine = resampleMesh(mesh, 6);
    expect(fine.p).toHaveLength(49);
    const [u] = meshPoint(fine, 1 / 3, 1 / 3);
    expect(u).toBeCloseTo(0.4, 9);
  }
});
