import * as THREE from "three";

export function createTerrainManager(runtime, options = {}) {
  const blockSize = Number.isFinite(options.blockSize) ? options.blockSize : 1;
  const blockHeight = Number.isFinite(options.blockHeight) ? options.blockHeight : blockSize;
  const maxStepHeight = Number.isFinite(options.maxStepHeight) ? options.maxStepHeight : blockHeight + 0.03;
  const radiusX = Number.isFinite(options.radiusX) ? options.radiusX : 14;
  const radiusZ = Number.isFinite(options.radiusZ) ? options.radiusZ : 10;
  const cells = buildIslandCells({ radiusX, radiusZ, blockHeight });

  return {
    cells,
    blockSize,
    blockHeight,
    maxStepHeight,
    radiusX,
    radiusZ,
    render,
    cellAt,
    topYAt,
    canStandAt,
    moveActor,
    debug
  };

  function render(scene, config) {
    const terrainMaterials = createIslandTerrainMaterials(config.colors.land);
    const edgeMaterial = new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.16 });
    const blockGeometry = new THREE.BoxGeometry(blockSize, blockHeight, blockSize);
    const edgeGeometry = new THREE.EdgesGeometry(blockGeometry);

    for (const cell of cells.values()) {
      for (let level = 0; level < cell.heightLevel; level += 1) {
        const tier = Math.min(level, terrainMaterials.length - 1);
        const block = new THREE.Mesh(blockGeometry, terrainMaterials[tier]);
        block.position.set(cell.x, level * blockHeight - blockHeight / 2, cell.z);
        block.userData.terrainCell = { x: cell.x, z: cell.z, level };
        scene.add(block);

        const edges = new THREE.LineSegments(edgeGeometry, edgeMaterial);
        edges.position.copy(block.position);
        scene.add(edges);
      }
    }

    syncDebug();
  }

  function cellAt(x, z) {
    return cells.get(cellKey(Math.round(x), Math.round(z))) || null;
  }

  function topYAt(x, z) {
    return cellAt(x, z)?.topY || 0;
  }

  function canStandAt(x, z, fromTopY = topYAt(x, z)) {
    const cell = cellAt(x, z);
    if (!cell) return false;
    return Math.abs(cell.topY - fromTopY) <= maxStepHeight;
  }

  function moveActor(actor, nextX, nextZ) {
    const currentTopY = topYAt(actor.sprite.position.x, actor.sprite.position.z);
    if (!canStandAt(nextX, nextZ, currentTopY)) return false;
    actor.sprite.position.x = nextX;
    actor.sprite.position.z = nextZ;
    actor.baseX = nextX;
    actor.baseZ = nextZ;
    actor.baseY = topYAt(nextX, nextZ) + actor.groundOffset;
    syncDebug();
    return true;
  }

  function debug() {
    const heights = [...cells.values()].reduce(
      (summary, cell) => {
        summary[cell.heightLevel] = (summary[cell.heightLevel] || 0) + 1;
        return summary;
      },
      {}
    );
    return { cellCount: cells.size, blockSize, blockHeight, maxStepHeight, radiusX, radiusZ, heights };
  }

  function syncDebug() {
    if (runtime.state?.world) runtime.state.world.terrain = debug();
  }
}

function buildIslandCells({ radiusX, radiusZ, blockHeight }) {
  const cells = new Map();
  for (let z = -radiusZ; z <= radiusZ; z += 1) {
    for (let x = -radiusX; x <= radiusX; x += 1) {
      const distance = Math.sqrt((x / radiusX) ** 2 + (z / radiusZ) ** 2);
      const edgeNoise = seededUnit(`edge:${x}`, z) > 0.82 && distance > 0.88 ? 0.08 : 0;
      if (distance + edgeNoise > 1.02) continue;
      const heightLevel = distance < 0.34 ? 3 : distance < 0.62 ? 2 : 1;
      cells.set(cellKey(x, z), {
        x,
        z,
        heightLevel,
        topY: (heightLevel - 1) * blockHeight
      });
    }
  }
  return cells;
}

function createIslandTerrainMaterials(baseColor) {
  const base = new THREE.Color(baseColor);
  const makeMaterial = (color, roughness = 0.78) => new THREE.MeshStandardMaterial({ color, roughness });
  const makeVariant = (lightnessOffset) => {
    const color = base.clone();
    color.offsetHSL(0, 0, lightnessOffset);
    return color;
  };

  return [
    [
      makeMaterial(makeVariant(-0.18), 0.86),
      makeMaterial(makeVariant(-0.18), 0.86),
      makeMaterial(makeVariant(-0.04), 0.8),
      makeMaterial(makeVariant(-0.32), 0.9),
      makeMaterial(makeVariant(-0.2), 0.86),
      makeMaterial(makeVariant(-0.2), 0.86)
    ],
    [
      makeMaterial(makeVariant(-0.12), 0.84),
      makeMaterial(makeVariant(-0.12), 0.84),
      makeMaterial(makeVariant(0.04), 0.78),
      makeMaterial(makeVariant(-0.28), 0.9),
      makeMaterial(makeVariant(-0.16), 0.84),
      makeMaterial(makeVariant(-0.16), 0.84)
    ],
    [
      makeMaterial(makeVariant(-0.06), 0.82),
      makeMaterial(makeVariant(-0.06), 0.82),
      makeMaterial(makeVariant(0.1), 0.76),
      makeMaterial(makeVariant(-0.24), 0.9),
      makeMaterial(makeVariant(-0.1), 0.82),
      makeMaterial(makeVariant(-0.1), 0.82)
    ]
  ];
}

function cellKey(x, z) {
  return `${x}:${z}`;
}

function seededUnit(id, salt) {
  let hash = 2166136261;
  const text = `${id}:${salt}`;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 10000) / 10000;
}
