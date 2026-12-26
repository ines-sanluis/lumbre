/**
 * Upgrades projects saved by older versions.
 *
 * Until version 3, layers used very short field names. Version 4 renamed them, so old
 * copies and autosaves are translated here before loading.
 */

/** Format written by this version. Increase it when saved data changes shape. */
export const PROJECT_VERSION = 4;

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

/** Returns the project in the current format. Does not modify the original. */
export function migrateProject(project) {
  if ((project.v ?? 0) >= PROJECT_VERSION) return project;
  return {
    ...project,
    v: PROJECT_VERSION,
    items: project.items.map(renameFields),
    media: project.media?.map((item) =>
      item.parts ? { ...item, parts: item.parts.map(renameFields) } : item,
    ),
    groups: project.groups?.map(renameFields),
    scenes: project.scenes?.map((scene) => ({ ...scene, st: scene.st.map(renameFields) })),
  };
}
