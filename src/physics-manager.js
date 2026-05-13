export function createPhysicsManager(runtime, options = {}) {
  const groundSnap = options.groundSnap !== false;

  return {
    moveActor,
    snapActorToGround
  };

  function moveActor(actor, nextX, nextZ) {
    const moved = runtime.terrainManager.moveActor(actor, nextX, nextZ);
    if (groundSnap) snapActorToGround(actor);
    return moved;
  }

  function snapActorToGround(actor) {
    if (!actor?.sprite) return false;
    const topY = runtime.terrainManager.topYAt(actor.sprite.position.x, actor.sprite.position.z);
    actor.baseY = topY + actor.groundOffset;
    if (!actor.jumpUntil) actor.sprite.position.y = actor.baseY;
    return true;
  }
}
