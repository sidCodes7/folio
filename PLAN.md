# Hero Section Rebuild Plan (React + Three.js)

**Read this whole document before writing any code. Ask the user to confirm the open items at the bottom before starting Phase 1.**

---

## 1. Scope — what this task IS and IS NOT

**IN SCOPE (build this):**
- The hero section only: the 3D retro-computer model, the CRT screen with a fully working terminal rendered on it, and the "Booting..." loading screen with progress bar.
- A different `.glb` 3D model than the original (already prepared by me), but visually and behaviorally matching the original as closely as possible: same color palette, same CRT shader effects (noise/bloom/scanline lag), same scroll-driven zoom/parallax, same terminal functionality.

**OUT OF SCOPE (do not build, do not touch):**
- Nav bar, mobile menu, any "work" or "projects" listing sections outside the terminal, page routing, or any content sections that exist below/around the hero on the original site. These will be built separately later.
- Do not port `nav.css`, navigation DOM, or any non-hero markup from the reference repo.
- Do not modify the actual terminal content (about.md, contact.md, project .md files) — keep the original placeholder text as-is. The user will edit this content later themselves.

If a task instruction seems to require touching something outside this list, stop and ask rather than guessing.

---

## 2. Reference materials

- Live reference site: https://edh.dev/
- Reference source repo: https://github.com/edhinrichsen/retro-computer-website (MIT licensed, TypeScript + Three.js + Vite, no framework)
- Reference screenshots: title screen (dithered portrait + boot text), "about" terminal output, `ls` directory listing, `help` command output, all-commands listing, the "Booting..." loading screen with progress bar
- Reference video: shows the scroll-driven zoom/tilt animation and the CRT screen content live
- **Replacement model: confirmed.** "Apple II Computer" by dark_igorek on Sketchfab (https://sketchfab.com/3d-models/apple-ii-computer-b5d316548d634f16a72dd503db0aa01b), licensed **CC-BY-4.0**. This license requires attribution — add a visible credit line somewhere on the site (footer, credits page, or an `about`/`credits` terminal command) crediting "dark_igorek" and linking back to the Sketchfab source. Do not ship this model without that credit. Actual mesh inventory and required code changes are in Section 6a below.

---

## 3. Tech stack & exact dependency versions

New project: **fresh Vite + React + TypeScript scaffold** (`npm create vite@latest -- --template react-ts`).

**Known landmine — read carefully:** the reference repo pins `"three": "^0.134.0"`, a fairly old version. It uses `THREE.sRGBEncoding`, `renderer.outputEncoding`, and `THREE.RGBFormat` — all of which were **removed** in modern Three.js (replaced by `renderer.outputColorSpace` / `THREE.SRGBColorSpace`, and `RGBFormat` no longer exists as of r158+). `BufferGeometryUtils.mergeBufferGeometries` was also later renamed to `mergeGeometries` in newer three.

**Decision: pin the old version to match the reference exactly, don't chase the latest.**

```json
"dependencies": {
  "three": "0.134.0",
  "@react-three/fiber": "^8.0.0",
  "@react-three/drei": "^9.0.0",
  "react": "^18.x",
  "react-dom": "^18.x"
}
"devDependencies": {
  "@types/three": "^0.136.1",
  "typescript": "^5.x",
  "vite": "^5.x"
}
```

`@react-three/fiber` has no hard dependency on a specific three.js version — it just wraps whatever three APIs exist — but its own peer-dependency `three` version range still needs to overlap 0.134.0. **Checkpoint before writing any app code:** run `npm install`, then `npm run dev` with a completely empty `<Canvas>` containing just a spinning test cube, and confirm no console errors about peer dependencies or missing three exports. If `@react-three/fiber@8.0.0` refuses to resolve against `three@0.134.0`, try the next few patch/minor r3f releases before giving up on the pin — do not silently upgrade three to `latest` without telling the user, since that reopens the deprecated-API problem across `renderEngine.ts`.

Keep `stats.js` and `lil-gui` as direct dependencies too, matching the original (used for the `#debug` hash mode).

---

## 4. Architecture split: React vs. vanilla TypeScript

This is the single most important decision in this project. Follow it exactly.

**Stays 100% vanilla TypeScript, called imperatively, NOT converted to React:**
| Folder/file | What it does | Why it stays vanilla |
|---|---|---|
| `terminal/` (bash.ts, fileSystemBash.ts, index.ts, applications/*) | The UNIX shell logic | Pure logic, no DOM/React dependency, works with any renderer |
| `file-system/` (all .md content) | Terminal file contents | Static content, not UI |
| `webgl/screen/` (textEngine.ts, renderEngine.ts, shaderToScreen.ts, lag.ts) | Renders terminal text as actual Three.js geometry into an offscreen scene, then runs it through the CRT shader (noise/bloom/lag) to produce the texture that goes on the screen mesh | This is a render-to-texture pipeline with manual per-frame geometry updates — does not map to React's render model, and doesn't need to |
| `webgl/shaders/` (*.frag, *.vert) | CRT shader code | Just shader source, framework-agnostic |
| `webgl/loader.ts` | Loads model/textures/fonts | Adapt only the progress-reporting mechanism (see Section 6), logic stays the same |
| `DeltaTime.ts` | Frame timing utility | Pure utility function |

**Important detail confirmed from the source:** `Terminal(screenTextEngine)` in `webgl/screen/index.ts` wires the terminal directly into the WebGL text-rendering engine. The terminal's visual output is NOT a DOM element — it is rendered as 3D geometry inside an offscreen scene and baked into a texture. The only DOM element involved is a hidden `<textarea>` used purely to capture raw keyboard input. Do not attempt to render terminal output as HTML/React elements — it must stay part of the WebGL render pipeline exactly as structured.

**Becomes React:**
| Component | Responsibility |
|---|---|
| `App.tsx` | Top-level layout, mounts the loading screen and the 3D canvas |
| `<Scene3D />` | Wraps `<Canvas>` from `@react-three/fiber`. On mount, replicates the original `loadAssists()` → build `computerGroup` → `Screen(assists, renderer)` → `Terminal(screenTextEngine)` sequence, using `useThree()` to get the renderer instead of creating one manually. Camera movement and the scroll-driven zoom/parallax logic move into a `useFrame` callback. |
| `<LoadingScreen progress={...} currentFile={...} />` | Renders the "Booting..." text and progress bar, driven by React state instead of direct DOM manipulation |

---

## 5. Bridging problem: loading progress into React state

The original `loader.ts` writes directly to the DOM by element ID (`loadingBarDOM.style.transform = ...`). That has to change since `<LoadingScreen>` is now a React component.

**Approach:** Keep `loadAssists()` as a plain function (not a hook), but change its signature to accept an `onProgress` callback instead of touching the DOM:

```ts
function loadAssists(
  onProgress: (itemsLoaded: number, itemsTotal: number, url: string) => void,
  onComplete: (assists: Assists) => void
) { ... }
```

In `<Scene3D />`, call `loadAssists` inside a `useEffect`, and have `onProgress` update a small piece of state (either lifted to `App.tsx` and passed down as props, or a tiny Zustand store if prop-drilling gets awkward — either is fine for something this small, don't over-engineer it). `<LoadingScreen>` reads that state to render its progress bar and the "N of 12 File Loaded: /path" text exactly as in the reference screenshots.

---

## 6. The 3D model contract — read before touching the new .glb

The original code finds specific named children on the loaded GLTF scene and assumes specific properties exist on them (`Screen`, `Computer`, `CRT`, `Keyboard`, `ShadowPlane`, plus a morph target on `CRT` and one shared baked texture). **None of this matches the provided Apple II model out of the box.** Section 6a below is the real, verified inventory — treat Section 6a as authoritative over the generic contract description, and update `loader.ts` to match 6a, not the original's flat `children.find(m => m.name === "...")` calls.

### 6a. Actual model inventory (Apple II Computer, gltfjsx export inspected)

**Do not use the pasted `gltfjsx` component as the actual `<Scene3D />` code.** It's an auto-generated React component that hardcodes every mesh/material as JSX — that conflicts with this plan's architecture, where model loading stays in vanilla `webgl/loader.ts` doing manual traversal (Section 4). Treat the gltfjsx output purely as a **naming reference** for what's inside the `.glb`, then write the equivalent manual lookups in `loader.ts`.

The model is organized as four nested groups plus three loose meshes — not five flat top-level meshes like the original:

| Group (position, scale 0.138) | Contains | Closest original equivalent |
|---|---|---|
| Body group `[-0.059, 0.095, -0.025]` | `Object_4`/`Object_10` (`appleII_body_mat`), `Object_6`/`Object_12`/`Object_16` (`appleII_details_mat`), `Object_8` (`plugs_mat`), `Object_14` (`appleII_keyboard_mat`) | `Computer` + `Keyboard` combined — the keyboard is NOT a separate top-level mesh here, it's `Object_14` nested inside this group |
| Disk II drive #1 `[0.247, 0.055, -0.068]` | `Object_24`/`Object_28` (`diskII_mat`), `Object_26` (`plugs_mat`) | No equivalent in the original — this is an extra part |
| Disk II drive #2 `[0.247, 0.157, -0.068]` | `Object_30`/`Object_34` (`diskII_mat`), `Object_32` (`plugs_mat`) | No equivalent in the original — extra part |
| Monitor group `[-0.044, 0.203, -0.065]` | `Object_36` (`monitor_base_mat`), `Object_38` (`Monitor_details_mat`), `Object_40` (`plugs_mat`), `Object_42` (`monitor_screen_mat`) | `CRT` (bezel) — and `Object_42` is the **screen candidate** |
| Loose: `Object_18`, `Object_20`, `Object_22` | all `cable_mat` | No equivalent — extra decorative cables |

**Gaps against the original contract, and the decision needed for each:**

1. **No `ShadowPlane` mesh exists in this model at all.** The original's ground-shadow mesh is not something this Sketchfab asset includes. → Recommended fix: don't try to source this from the `.glb` — create a simple `THREE.PlaneGeometry` procedurally in `loader.ts`/`Scene3D`, positioned under the computer, textured with the ported `bake_floor-quality-3.jpg` (or a new floor shadow texture matching the Apple II's footprint). This is the simplest and most robust option — confirm you're OK with a procedural plane rather than a modeled shadow mesh.
2. **No morph target found on any mesh** — gltfjsx would have exposed a `morphTargetDictionary`/`morphTargetInfluences` prop if one existed, and none is present. The original's scroll-driven "CRT tilts open" animation (`crtMesh.morphTargetInfluences[0]`) has nothing to act on. → Recommended fix: drop that specific line and, if you still want a comparable "screen wakes up" beat at the same scroll point, substitute a simple property animation instead (e.g. a small scale/rotation tween on the monitor group, or an opacity fade-in on the screen texture) rather than leaving the code silently reading `undefined`. Confirm which you'd prefer, or confirm you're fine dropping the beat entirely.
3. **`Object_42` (`monitor_screen_mat`) is the screen candidate, but its UVs are unverified.** The original requires the Screen mesh's UVs to be a clean planar rectangle for the render-texture to look undistorted. gltfjsx output alone doesn't tell us the UV layout — this needs a visual check once the model is actually loaded (Phase 3 in Section 8: load it in isolation, apply a test checkerboard/UV-grid texture to `Object_42` specifically, and look for stretching or non-rectangular unwrapping before wiring in the real terminal render texture).
4. **Materials are per-part PBR materials (`appleII_body_mat`, `appleII_details_mat`, `plugs_mat`, `appleII_keyboard_mat`, `diskII_mat`, `monitor_base_mat`, `Monitor_details_mat`, `monitor_screen_mat`, `cable_mat`), not one shared flat-baked texture** like the original's `bake-quality-5.jpg`. Since you want the exact same warm cream/orange color scheme, using these materials as-imported will almost certainly look different (proper PBR shading vs. the original's flat toon-like bake look). Two real options, pick one before Phase 4:
   - **Option A (closer to "exact same," more work):** re-bake this model down to a single flat lightmap texture in the same warm palette as `bake-quality-5.jpg`, in a DCC tool, and use it the same way the original does (`MeshBasicMaterial({ map: bakeTexture })` across all parts). This is the most faithful to "I don't want any changes in the colour scheme."
   - **Option B (faster, less exact):** keep the individual PBR materials, but recolor/retint them in Blender (or via `MeshStandardMaterial` color overrides in code) to match the reference palette, and adjust the ambient light / environment map exposure to flatten the shading closer to the original's look. Faster iteration, but a PBR-lit Apple II will read as more "3D-rendered" and less "retro bake" than the original by default.
   - Tell me which option before Phase 4 starts — this materially changes what `loader.ts`'s material-assignment code looks like.
5. **Disk drives and cable meshes have no equivalent in the original silhouette.** Decide: keep them as bonus detail (fine, just make sure they get the same texture/material treatment as the rest so they don't look out of place), or strip them out for a closer 1:1 match to the original's simpler four-part silhouette. Either is a reasonable call — just confirm which.

---

## 7. File-by-file migration map

| Source (original repo) | Destination (new project) | Treatment |
|---|---|---|
| `public/models/Commodore710_33.5.glb` | `public/models/apple_ii_computer.glb` | Replace with the Apple II model — see Section 6a for its actual internal structure (nested groups, not flat named meshes) |
| `public/textures/bake-quality-5.jpg`, `bake_floor-quality-3.jpg` | `public/textures/` | Depends on Section 6a decision #4 (Option A: replace with a new single bake; Option B: drop these, use per-part materials instead) |
| `public/textures/environmentMap/*` | `public/textures/environmentMap/` | Copy as-is (lighting/reflections, model-independent) |
| `public/fonts/*` | `public/fonts/` | Copy as-is |
| `src/DeltaTime.ts` | `src/DeltaTime.ts` | Copy as-is |
| `src/webgl/loader.ts` | `src/webgl/loader.ts` | Adapt: callback-based progress (Section 5); rewrite the mesh lookup to traverse into the body/monitor/disk-drive groups per Section 6a instead of a flat `children.find(name === ...)`; add a procedural `ShadowPlane` since none exists in the model (6a #1); guard or replace the `CRT` morph-target line (6a #2); apply whichever material strategy is chosen in 6a #4 |
| `src/webgl/index.ts` | `src/components/Scene3D.tsx` | Rewrite as React component using `useThree`/`useFrame`, same logic |
| `src/webgl/screen/*` | `src/webgl/screen/*` | Copy as-is, unchanged |
| `src/webgl/shaders/*` | `src/webgl/shaders/*` | Copy as-is, unchanged |
| `src/terminal/*` | `src/terminal/*` | Copy as-is, unchanged |
| `src/file-system/*` | `src/file-system/*` | Copy as-is, unchanged (placeholder content stays per user's answer) |
| Loading screen markup/CSS from `index.html`/`main.css` | `src/components/LoadingScreen.tsx` + its CSS | Rewrite as React component, same visual output |
| Canvas + scroll-based hero container markup | `src/App.tsx` | Rewrite as React, same visual output |

---

## 8. Phased build order — test after every phase, commit after every phase

1. **Scaffold check.** Fresh Vite+React+TS project, install pinned dependencies, confirm `npm run dev` works with a placeholder spinning cube in `<Canvas>`. Confirms the three/r3f version pin is viable before any real work starts.
2. **Port static, unchanged modules.** Copy `terminal/`, `file-system/`, `webgl/screen/`, `webgl/shaders/`, `DeltaTime.ts` into the new project verbatim. No integration yet, just confirm they compile under the new TS config.
3. **Model contract verification.** Load `apple_ii_computer.glb` in isolation (a throwaway test scene), confirm the group/mesh names match Section 6a's inventory, and apply a UV-grid checker texture specifically to `Object_42` (the screen candidate) to verify it's a clean planar unwrap before trusting it with the render texture. Do not proceed to full integration until this passes or the mismatches/gaps in 6a are explicitly resolved.
4. **`<Scene3D />` skeleton.** Port `loader.ts` (with callback-based progress) and rebuild `webgl/index.ts`'s scene/camera/lighting/model-loading logic as a React component. Get the model rendering with correct materials, no terminal yet.
5. **Wire in the terminal.** Call `Screen(assists, renderer)` and `Terminal(screenTextEngine)` exactly as the original does. Verify text renders correctly on the `Screen` mesh — check for stretching/misalignment given the new model's UVs.
6. **`<LoadingScreen />`.** Build the React loading UI, connect it to the progress callback, confirm it matches the reference screenshots (progress bar, "N of 12 File Loaded" text, fade-out on complete).
7. **Scroll/zoom/parallax + CRT morph animation.** Port the scroll-listener-driven camera and `computerGroup` transforms into `useFrame`, and the `crtMesh.morphTargetInfluences[0]` tilt animation. Verify against the reference video.
8. **Polish pass.** Compare side-by-side with edh.dev and the reference screenshots for color accuracy, camera framing, and timing. Adjust `computerGroup` position/scale and camera z-range for the new model's proportions.

Commit after each numbered phase completes and visually checks out. If something breaks, you roll back one phase, not the whole build.

---

## 9. Explicit "do not change" list

- CRT shader code (noise/bloom/lag effect) — copy `webgl/screen/*` and `webgl/shaders/*` verbatim
- Color scheme / background color (`0xf6d4b1`) and ambient light intensity (`0.55`)
- Terminal command set and behavior (`ls`, `cd`, `show`, `echo`, `pwd`, `mkdir`, `touch`, `hello`)
- Terminal placeholder content (per user's decision — leave as-is for now)
- Scroll-to-zoom timing/easing values (the `valMap` ranges in the original `tick()`)
- Loading screen text and progress format ("Booting...", "N of 12 File Loaded: /path")

---

## 10. Open items — confirm before Phase 1 starts

- [x] ~~Attach replacement model~~ — done: Apple II Computer by dark_igorek (Sketchfab, CC-BY-4.0). Attribution credit still needs to be added somewhere on the site (Section 2).
- [ ] **Texture strategy (6a #4):** Option A (re-bake to one flat texture matching the original palette, closer to "exact same colour scheme") or Option B (keep/retint the model's own PBR materials, faster but less exact)?
- [ ] **Shadow plane (6a #1):** confirm OK to generate this procedurally in code rather than sourcing it from the model
- [ ] **CRT tilt animation (6a #2):** since there's no morph target, drop the "screen opens" beat entirely, or substitute a simple property animation (scale/rotation/opacity) at the same scroll point?
- [ ] **Screen mesh UV check (6a #3):** pending — verify in Phase 3 once the model's loaded, flag back if `Object_42`'s UVs turn out to be non-planar
- [ ] **Disk drives + cable meshes (6a #5):** keep as extra detail, or strip out for a closer match to the original's simpler silhouette?
