export function createSpriteManager(runtime) {
  return {
    trackActor,
    syncActor
  };

  function trackActor(actor) {
    runtime.state.sprites[actor.id] = actorDebug(actor);
    runtime.state.characters.visibleIds.push(actor.id);
    (actor.animated ? runtime.state.characters.animatedIds : runtime.state.characters.staticIds).push(actor.id);
  }

  function syncActor(actor) {
    runtime.state.sprites[actor.id] = actorDebug(actor);
  }
}

export function actorDebug(actor) {
  return {
    state: actor.state,
    frameIndex: actor.frameIndex,
    frameTick: actor.frameTick,
    facingX: actor.facingX,
    flipX: actor.facingX < 0,
    behavior: actor.behavior,
    talkUntil: actor.talkUntil,
    x: actor.sprite.position.x,
    z: actor.sprite.position.z,
    degradedStatic: !actor.animated,
    animated: actor.animated,
    source: actor.billboard?.source || "",
    frame: actor.billboard?.lastFrame || null
  };
}
