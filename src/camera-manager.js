import * as THREE from "three";

const DEFAULT_OFFSET = { x: 10, y: 10, z: 11 };
const DEFAULT_LOOK_OFFSET = { x: 0, y: 0.9, z: 0 };

export function createCameraManager(runtime, options = {}) {
  const offset = toVector3(options.offset, DEFAULT_OFFSET);
  const lookOffset = toVector3(options.lookOffset, DEFAULT_LOOK_OFFSET);
  const positionStiffness = Number.isFinite(options.positionStiffness) ? options.positionStiffness : 6.5;
  const lookStiffness = Number.isFinite(options.lookStiffness) ? options.lookStiffness : 8;
  const minDelta = Number.isFinite(options.minDelta) ? options.minDelta : 0.0001;
  const targetPosition = new THREE.Vector3();
  const desiredPosition = new THREE.Vector3();
  const desiredLookAt = new THREE.Vector3();
  const currentLookAt = new THREE.Vector3();
  let target = null;

  return {
    setTarget,
    update,
    resize,
    syncImmediate,
    debug
  };

  function setTarget(nextTarget) {
    target = nextTarget || null;
    return target;
  }

  function update(dt) {
    const camera = runtime.camera;
    if (!camera) return;
    resolveTargetPosition();
    desiredPosition.copy(targetPosition).add(offset);
    desiredLookAt.copy(targetPosition).add(lookOffset);

    const positionAlpha = smoothAlpha(positionStiffness, dt);
    const lookAlpha = smoothAlpha(lookStiffness, dt);
    if (camera.position.distanceToSquared(desiredPosition) > minDelta) {
      camera.position.lerp(desiredPosition, positionAlpha);
    }
    if (currentLookAt.distanceToSquared(desiredLookAt) > minDelta) {
      currentLookAt.lerp(desiredLookAt, lookAlpha);
    }
    camera.lookAt(currentLookAt);
    syncDebug();
  }

  function resize(width = window.innerWidth, height = window.innerHeight) {
    const camera = runtime.camera;
    const renderer = runtime.renderer;
    if (!camera || !renderer) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
  }

  function syncImmediate() {
    const camera = runtime.camera;
    if (!camera) return;
    resolveTargetPosition();
    desiredPosition.copy(targetPosition).add(offset);
    desiredLookAt.copy(targetPosition).add(lookOffset);
    camera.position.copy(desiredPosition);
    currentLookAt.copy(desiredLookAt);
    camera.lookAt(currentLookAt);
    syncDebug();
  }

  function debug() {
    return {
      target: target?.userData?.actorId || target?.name || null,
      x: runtime.camera?.position.x || 0,
      y: runtime.camera?.position.y || 0,
      z: runtime.camera?.position.z || 0,
      lookX: currentLookAt.x,
      lookY: currentLookAt.y,
      lookZ: currentLookAt.z
    };
  }

  function resolveTargetPosition() {
    if (target?.position) {
      targetPosition.copy(target.position);
    } else {
      targetPosition.set(0, 0, 0);
    }
  }

  function syncDebug() {
    if (runtime.state?.camera) runtime.state.camera = debug();
  }
}

function smoothAlpha(stiffness, dt) {
  return 1 - Math.exp(-stiffness * Math.max(0, dt || 0));
}

function toVector3(value, fallback) {
  const source = value || fallback;
  return new THREE.Vector3(source.x ?? fallback.x, source.y ?? fallback.y, source.z ?? fallback.z);
}
