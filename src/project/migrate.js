/**
 * Upgrades projects saved by older versions.
 *
 * Until version 3, layers used very short field names. Version 4 renamed them, so old
 * copies and autosaves are translated here before loading. Version 5 changed what
 * positions mean: see convert.js.
 */

/** Format written by this version. Increase it when saved data changes shape. */
export const PROJECT_VERSION = 5;

const RENAMED_IN_V4 = {
  mid: 'mediaId',
  bd: 'border',
  ln: 'lines',
  lw: 'lineWidth',
  inn: 'inner',
  mset: 'blendFixed',
  op: 'opacity',
  g: 'groupId',
};

const renameFields = (record) =>
  Object.fromEntries(
    Object.entries(record).map(([key, value]) => [RENAMED_IN_V4[key] ?? key, value]),
  );

/** Returns the project with the field names of version 4. Does not modify the original. */
export function renameOldFields(project) {
  if ((project.v ?? 0) >= 4) return project;
  return {
    ...project,
    v: 4,
    items: project.items.map(renameFields),
    media: project.media?.map((item) =>
      item.parts ? { ...item, parts: item.parts.map(renameFields) } : item,
    ),
    groups: project.groups?.map(renameFields),
    scenes: project.scenes?.map((scene) => ({ ...scene, st: scene.st.map(renameFields) })),
  };
}
