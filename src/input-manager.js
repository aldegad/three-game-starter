export const INPUT_ACTIONS = {
  MOVE_UP: "moveUp",
  MOVE_DOWN: "moveDown",
  MOVE_LEFT: "moveLeft",
  MOVE_RIGHT: "moveRight",
  JUMP: "jump",
  INTERACT: "interact",
  CANCEL: "cancel"
};

export const DEFAULT_INPUT_BINDINGS = {
  KeyW: INPUT_ACTIONS.MOVE_UP,
  ArrowUp: INPUT_ACTIONS.MOVE_UP,
  KeyS: INPUT_ACTIONS.MOVE_DOWN,
  ArrowDown: INPUT_ACTIONS.MOVE_DOWN,
  KeyA: INPUT_ACTIONS.MOVE_LEFT,
  ArrowLeft: INPUT_ACTIONS.MOVE_LEFT,
  KeyD: INPUT_ACTIONS.MOVE_RIGHT,
  ArrowRight: INPUT_ACTIONS.MOVE_RIGHT,
  Space: INPUT_ACTIONS.JUMP,
  KeyF: INPUT_ACTIONS.INTERACT,
  Escape: INPUT_ACTIONS.CANCEL
};

const KEY_FALLBACK_BINDINGS = {
  w: INPUT_ACTIONS.MOVE_UP,
  arrowup: INPUT_ACTIONS.MOVE_UP,
  s: INPUT_ACTIONS.MOVE_DOWN,
  arrowdown: INPUT_ACTIONS.MOVE_DOWN,
  a: INPUT_ACTIONS.MOVE_LEFT,
  arrowleft: INPUT_ACTIONS.MOVE_LEFT,
  d: INPUT_ACTIONS.MOVE_RIGHT,
  arrowright: INPUT_ACTIONS.MOVE_RIGHT,
  " ": INPUT_ACTIONS.JUMP,
  spacebar: INPUT_ACTIONS.JUMP,
  f: INPUT_ACTIONS.INTERACT,
  escape: INPUT_ACTIONS.CANCEL
};

const ONE_SHOT_ACTIONS = new Set([
  INPUT_ACTIONS.JUMP,
  INPUT_ACTIONS.INTERACT,
  INPUT_ACTIONS.CANCEL
]);

export function createInputManager(options = {}) {
  const state = options.state || {};
  const bindings = { ...DEFAULT_INPUT_BINDINGS, ...(options.bindings || {}) };
  const keyFallbacks = { ...KEY_FALLBACK_BINDINGS, ...(options.keyFallbacks || {}) };
  const handlers = options.handlers || {};
  const pressedInputs = new Map();
  const pressedActions = new Map();
  const target = options.target || null;
  let boundTarget = null;

  const manager = {
    bindings,
    keyFallbacks,
    state,
    bind,
    unbind,
    handleKeyDown,
    handleKeyUp,
    isDown,
    getActions,
    getInputs,
    reset
  };

  syncState();
  if (target) bind(target);
  return manager;

  function bind(nextTarget) {
    if (boundTarget === nextTarget) return manager;
    unbind();
    boundTarget = nextTarget;
    boundTarget.addEventListener("keydown", handleKeyDown);
    boundTarget.addEventListener("keyup", handleKeyUp);
    return manager;
  }

  function unbind() {
    if (!boundTarget) return manager;
    boundTarget.removeEventListener("keydown", handleKeyDown);
    boundTarget.removeEventListener("keyup", handleKeyUp);
    boundTarget = null;
    reset();
    return manager;
  }

  function handleKeyDown(event) {
    const normalized = normalizeKeyboardEvent(event, bindings, keyFallbacks);
    if (!normalized || isEditableTarget(event.target)) return;
    if (normalized.shouldPreventDefault) event.preventDefault();
    pressedInputs.set(normalized.inputId, normalized.action);
    ensureActionSource(normalized.action).add(normalized.inputId);
    syncState(normalized);
    if (ONE_SHOT_ACTIONS.has(normalized.action) && !event.repeat) {
      handlers[normalized.action]?.(event, normalized);
    }
  }

  function handleKeyUp(event) {
    const normalized = normalizeKeyboardEvent(event, bindings, keyFallbacks);
    if (!normalized) return;
    const action = pressedInputs.get(normalized.inputId) || normalized.action;
    pressedInputs.delete(normalized.inputId);
    const sources = pressedActions.get(action);
    if (sources) {
      sources.delete(normalized.inputId);
      if (!sources.size) pressedActions.delete(action);
    }
    syncState(normalized);
  }

  function isDown(action) {
    return pressedActions.has(action);
  }

  function getActions() {
    return [...pressedActions.keys()];
  }

  function getInputs() {
    return [...pressedInputs.keys()];
  }

  function reset() {
    pressedInputs.clear();
    pressedActions.clear();
    syncState();
  }

  function ensureActionSource(action) {
    if (!pressedActions.has(action)) pressedActions.set(action, new Set());
    return pressedActions.get(action);
  }

  function syncState(lastEvent = null) {
    state.keys = getInputs();
    state.actions = getActions();
    state.lastAction = lastEvent?.action || state.lastAction || null;
    state.lastInput = lastEvent?.inputId || state.lastInput || null;
    state.lastSource = lastEvent?.source || state.lastSource || null;
    state.composing = Boolean(lastEvent?.composing);
  }
}

export function normalizeKeyboardEvent(event, bindings = DEFAULT_INPUT_BINDINGS, keyFallbacks = KEY_FALLBACK_BINDINGS) {
  const code = event.code || "";
  const key = normalizeKey(event.key);
  const codeAction = bindings[code];
  const keyAction = !event.isComposing ? keyFallbacks[key] : null;
  const action = codeAction || keyAction;
  if (!action) return null;
  return {
    action,
    code,
    key,
    inputId: code || `key:${key}`,
    source: codeAction ? "code" : "key",
    composing: Boolean(event.isComposing),
    shouldPreventDefault: action !== INPUT_ACTIONS.CANCEL
  };
}

function normalizeKey(key = "") {
  return String(key).toLowerCase();
}

function isEditableTarget(target) {
  if (!target || target === window || target === document) return false;
  if (target.isContentEditable) return true;
  const tagName = target.tagName?.toLowerCase();
  return tagName === "input" || tagName === "textarea" || tagName === "select";
}
