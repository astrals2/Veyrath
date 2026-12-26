/**
 * Things that do not move. Three.js goes through the whole scene every frame and works every matrix out again, moved or not:
 * with ten thousand batches of plants that was half of the CPU time of a frame.
 */

/** `root` and everything below it stay where they are: placed now, and the scene stops looking in there. */
export function still(root) {
  root.updateMatrixWorld(true);
  root.updateMatrixWorld = () => {};
  return root;
}

/** While `root` is hidden its bones are left alone; the frame that shows it puts them in place again. */
export function whenShown(root) {
  const real = root.updateMatrixWorld;
  root.updateMatrixWorld = function (force) { if (this.visible) real.call(this, force); };
  return root;
}
