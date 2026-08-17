import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { Font, FontLoader } from "three/examples/jsm/loaders/FontLoader.js";

// apple_ii_computer.glb is 114MB, over GitHub's 100MB blob limit, so it's
// hosted on Cloudflare R2 instead of being tracked/bundled. (GitHub Release
// assets were tried first but don't send Access-Control-Allow-Origin, which
// a browser fetch/GLTFLoader needs for a cross-origin load.)
export const MODEL_URL =
  "https://pub-3c418a7dbdf7455a80e713dec7079e0a.r2.dev/apple_ii_computer.glb";

// Section 6a (PLAN.md): retint each of the model's per-part PBR materials to
// match the original's warm cream/orange bake palette (Option B). Colors were
// sampled from the reference bake-quality-5.jpg texture atlas and the
// bg 0xf6d4b1 / ambient 0.55 constants in Section 9.
// Reference-photo pass: the beige/gray plastic body colors above read as
// dull under this scene's warm light, so the light plastics (body, keyboard,
// monitor base, disk drive) are brightened toward a near-white with only a
// faint warm undertone - value up, saturation down. The amber trim colors
// (details/Monitor_details) are pushed the opposite way - more saturated/
// richer gold rather than washed-out tan - since they're the only place
// amber should read strongly (screen glow aside).
const RETINT_COLORS: Record<string, number> = {
  appleII_body_mat: 0xf8f5ef,
  appleII_details_mat: 0xe08c1f,
  plugs_mat: 0x2a2a2a,
  appleII_keyboard_mat: 0xf8f5ef,
  diskII_mat: 0xf5f0e6,
  monitor_base_mat: 0xf8f5ef,
  Monitor_details_mat: 0xe08c1f,
  // Placeholder "glass off" color - replaced with the CRT render-texture
  // material in Phase 5 once Screen(assists, renderer) is wired in.
  monitor_screen_mat: 0x141414,
  cable_mat: 0x2a2a2a,
};

const SCREEN_MESH_NAME = "Object_42";
// Section 6a's "Monitor group" container node (verified in Phase 3's scene
// graph dump) - used in Phase 7 for the substitute "screen wakes up" tilt
// tween in place of the missing crtMesh.morphTargetInfluences.
const MONITOR_GROUP_NAME = "monitor_base_19";

type Assists = {
  model: THREE.Group;
  screenMesh: THREE.Mesh;
  monitorGroup: THREE.Object3D;
  environmentMapTexture: THREE.CubeTexture;
  publicPixelFont: Font;
  chillFont: Font;
};

function retintModel(model: THREE.Object3D, environmentMap: THREE.CubeTexture) {
  const tintedMaterialUUIDs = new Set<string>();

  model.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;

    mesh.castShadow = true;
    mesh.receiveShadow = true;

    const material = mesh.material as THREE.MeshStandardMaterial;
    if (tintedMaterialUUIDs.has(material.uuid)) return;
    tintedMaterialUUIDs.add(material.uuid);

    const color = RETINT_COLORS[material.name];
    if (color === undefined) {
      console.warn(`[loader] No retint color for material "${material.name}"`);
      return;
    }

    material.color.setHex(color);
    // Flatten the PBR response closer to the original's unlit bake look,
    // per Section 6a #4 Option B ("adjust ... to flatten the shading").
    material.metalness = Math.min(material.metalness, 0.3);
    material.roughness = Math.max(material.roughness, 0.6);
    // A single flat ambient light alone leaves PBR materials reading as
    // flat/muddy (no light direction for the metalness/roughness response
    // to react to). A modest environment map gives subtle reflections
    // without fighting the retro-flat look - same env map the CRT screen
    // material already uses (renderEngine.ts), just also applied here now.
    material.envMap = environmentMap;
    material.envMapIntensity = 0.5;
  });
}

function loadAssists(
  onProgress: (itemsLoaded: number, itemsTotal: number, url: string) => void,
  onComplete: (assists: Assists) => void
) {
  const assists: Partial<Assists> = {};

  const manager = new THREE.LoadingManager();

  manager.onProgress = (url, itemsLoaded, itemsTotal) => {
    onProgress(itemsLoaded, itemsTotal, url);
  };

  manager.onLoad = () => {
    // Deferred until here (not inside the gltf callback below) because the
    // cubemap and glb load in parallel through the same manager - nothing
    // guarantees assists.environmentMapTexture is set yet at that point.
    // manager.onLoad only fires once every registered load has finished.
    retintModel(assists.model as THREE.Group, assists.environmentMapTexture as THREE.CubeTexture);
    onComplete(assists as Assists);
  };

  // Fonts
  const fontLoader = new FontLoader(manager);
  fontLoader.load("/fonts/public-pixel.json", (font) => {
    assists.publicPixelFont = font;
  });
  fontLoader.load("/fonts/chill.json", (font) => {
    assists.chillFont = font;
  });

  // Environment map - used only by the CRT screen material (Phase 5), not
  // the computer body, matching the original's usage in screen/renderEngine.ts.
  const cubeTextureLoader = new THREE.CubeTextureLoader(manager);
  cubeTextureLoader.load(
    [
      `/textures/environmentMap/px.jpg`,
      `/textures/environmentMap/nx.jpg`,
      `/textures/environmentMap/py.jpg`,
      `/textures/environmentMap/ny.jpg`,
      `/textures/environmentMap/pz.jpg`,
      `/textures/environmentMap/nz.jpg`,
    ],
    (tex) => {
      assists.environmentMapTexture = tex;
    }
  );

  // Mesh
  const gltfLoader = new GLTFLoader(manager);
  gltfLoader.load(MODEL_URL, (gltf) => {
    const screenMesh = gltf.scene.getObjectByName(SCREEN_MESH_NAME) as
      | THREE.Mesh
      | undefined;
    if (!screenMesh) {
      console.error(`[loader] ${SCREEN_MESH_NAME} not found in gltf.scene`);
    }

    const monitorGroup = gltf.scene.getObjectByName(MONITOR_GROUP_NAME);
    if (!monitorGroup) {
      console.error(`[loader] ${MONITOR_GROUP_NAME} not found in gltf.scene`);
    }

    assists.model = gltf.scene;
    assists.screenMesh = screenMesh as THREE.Mesh;
    assists.monitorGroup = monitorGroup as THREE.Object3D;
  });
}

export { loadAssists };
export type { Assists };
