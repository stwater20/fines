// A small, reusable planar reflection of the static city. Dynamic lights and vehicles
// have their own contact effects, so they need not be rendered again on this layer.
import * as THREE from 'three';
import { ENV } from './env.js';

const STREET = 2;
const FLOOR = 0.03;

export function streetReflection(scene, world) {
  const { detail, sign, glow, lantern } = world.batches.mats;
  const lights = new Set([detail, sign, glow, lantern].filter(Boolean));
  scene.traverse(o => {
    if (o === world.sky || o.isLight || lights.has(o.material) || o.material?.userData?.windows) o.layers.enable(STREET);
  });
  const reflected = new THREE.PerspectiveCamera();
  reflected.layers.set(STREET);
  const target = new THREE.WebGLRenderTarget(384, 256);
  const last = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  let age = 0, lastNight = -1, lastRain = -1;

  return (renderer, camera, tier) => {
    const night = ENV.night.value, wet = ENV.wet.value;
    if (tier < 2 || (wet < 0.03 && night < 0.23) || camera.position.y > 12) {
      ENV.reflect.value = 0;
      return;
    }
    // Reproject world points into the last capture between updates. A parked car
    // with a fixed view doesn't need another render unless the light changes.
    const moved = last.distanceToSquared(camera.position) > 0.09;
    const turned = Math.abs(rotation.dot(camera.quaternion)) < 0.9995;
    const changed = Math.abs(lastNight - night) + Math.abs(lastRain - wet) > 0.04;
    if (ENV.reflect.value && !turned && reflected.aspect === camera.aspect && (++age < 3 || !(moved || changed))) return;
    age = 0; last.copy(camera.position); lastNight = night; lastRain = wet;
    reflected.position.copy(camera.position);
    reflected.position.y = 2 * FLOOR - camera.position.y;
    const q = rotation.copy(camera.quaternion);
    reflected.quaternion.set(-q.x, q.y, -q.z, q.w);
    reflected.aspect = camera.aspect;
    reflected.fov = Math.min(115, camera.fov + 14);
    reflected.far = camera.far;
    reflected.updateProjectionMatrix();
    reflected.updateMatrixWorld();
    ENV.project.value.multiplyMatrices(reflected.projectionMatrix, reflected.matrixWorldInverse);
    const old = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(target);
    renderer.render(scene, reflected);
    renderer.setRenderTarget(old);
    renderer.shadowMap.autoUpdate = auto;
    ENV.street.value = target.texture;
    ENV.reflect.value = 1;
  };
}
