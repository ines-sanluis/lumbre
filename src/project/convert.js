/**
 * Converts projects from before version 5.
 *
 * They were laid out on a photo and then lined up with the projector through points.
 * Now everything is laid out on the projector's own screen, so the old alignment is
 * applied once, here, to the layers.
 */
import { bakeLines } from '../layers/bake.js';
import { quadArea, rectQuad } from '../math/geometry.js';
import { homography } from '../math/linear.js';
import { loadImage } from '../media/files.js';

const SIZE = [1920, 1080];
/** Photos were reduced to this size, and positions are in reduced pixels. */
const OLD_MAX_PHOTO = 2600;

/** Mapping given by the aligned points, or null if there are not enough. */
function mapFromPoints(points) {
  const aligned = points.filter((p) => p.o);
  if (aligned.length < 4) return null;
  const f = homography(
    aligned.map((p) => [p.x, p.y]),
    aligned.map((p) => [p.o[0] * SIZE[0], p.o[1] * SIZE[1]]),
  );
  return f && aligned.every((p) => isFinite(f(p.x, p.y)[0]))
    ? (p) => f(p[0], p[1]).slice(0, 2)
    : null;
}

/** Returns a version 4 project as a version 5 one. */
export async function convertPhotoProject(project) {
  const image = await loadImage(URL.createObjectURL(project.photo)),
    k = Math.min(1, OLD_MAX_PHOTO / Math.max(image.naturalWidth, image.naturalHeight)),
    from = [Math.round(image.naturalWidth * k), Math.round(image.naturalHeight * k)],
    fit = Math.min(SIZE[0] / from[0], SIZE[1] / from[1]),
    whole = (p) => [0, 1].map((i) => (p[i] - from[i] / 2) * fit + SIZE[i] / 2),
    points = project.pts || [],
    main = mapFromPoints(points.filter((p) => !p.groupId)) || whole,
    frame = rectQuad(0, 0, ...from);

  /** Mapping of a layer: that of its group, if it had points of its own. */
  const mapOf = (groupId) =>
    (groupId && mapFromPoints(points.filter((p) => p.groupId === groupId))) || main;

  const items = project.items.map((item) => {
    const map = mapOf(item.groupId);
    if (item.kind === 'trazo') {
      const scale = Math.sqrt(quadArea(frame.map(map)) / quadArea(frame));
      return {
        ...item,
        ...bakeLines({ ...item, quad: item.quad || frame }, map, { from, to: SIZE, scale }),
      };
    }
    return item.quad ? { ...item, quad: item.quad.map(map) } : item;
  });

  // The photo stays as the guide, unless it was only a blank canvas.
  const back = homography(frame.map(main), frame),
    guide =
      !project.freeform && back
        ? {
            blob: project.photo,
            marks: rectQuad(0, 0, ...SIZE).map((p) => back(p[0], p[1]).slice(0, 2)),
          }
        : null;
  return {
    v: 5,
    w: SIZE[0],
    h: SIZE[1],
    guide,
    masks: (project.masks || []).map((area) => area.map(main)),
    groups: (project.groups || []).map((group) => ({ ...group, points: undefined })),
    scenes: project.scenes,
    autoB: project.autoB,
    media: project.media,
    items,
  };
}
