import * as THREE from 'three'
/** Written by the day cycle each frame, read by lights and lanterns. */
export const env = {
  night: 0, // 0 = full day, 1 = deep night
  hours: 12,
  sunDir: new THREE.Vector3(0.8, 0.6, -0.2).normalize(),
  /** world point the depth of field should keep sharp */
  focus: new THREE.Vector3(0, 1.6, 6),
}
