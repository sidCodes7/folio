# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A personal portfolio site: a React Three Fiber scene of a 3D Apple II computer whose CRT screen renders a fully
functional fake terminal (unix-like shell with a virtual file system). Scrolling zooms/pulls back the camera from
a tight close-up on the screen to the whole desk, then fades into an "About Me" HTML section. It's a from-scratch
TypeScript/React port of https://github.com/edhinrichsen/retro-computer-website (cloned into `reference/`,
gitignored — not part of the shipped app, but the best source of truth for "what should this look like/do"
questions; `reference/screenshots/` and `reference/animation.mov` show the target behavior).

## Commands

- `npm run dev` — start Vite dev server
- `npm run build` — typecheck (`tsc -b`) then production build via Vite
- `npm run preview` — preview a production build locally
- No test suite and no linter are configured.

## Architecture

### React vs. vanilla split (deliberate, not incidental)

The terminal/CRT rendering stack is **vanilla TypeScript, imperative, framework-agnostic** — it does not use React
state or JSX, and is not meant to be converted:

- `src/terminal/` — the shell: `bash.ts` (command dispatch + prompt), `fileSystemBash.ts` (virtual file system),
  `applications/` (one file per builtin command).
- `src/file-system/home/user/...` — the virtual file system's actual content, as `.md` files. `fileSystemBash.ts`
  uses `import.meta.glob` on `../file-system/**/*.md` (and `*.png`) at build time to generate the in-memory tree —
  adding a new terminal "file" means adding a file under `src/file-system/home/user/`, not editing code.
- `src/webgl/screen/` — renders the terminal's text as real 3D geometry into an offscreen scene
  (`textEngine.ts`), then runs that through a CRT post-process (noise/scanline/lag/bloom, `renderEngine.ts` +
  `shaders/*.frag/.vert`) to produce the texture that gets applied to the model's screen mesh. This is a
  render-to-texture pipeline with manual per-frame updates; it does not map onto React's render model.
- `src/webgl/loader.ts` — loads the `.glb` model, cubemap, and fonts through a single `THREE.LoadingManager` and
  retints each PBR material (`RETINT_COLORS`, keyed by material name) to match the original's flat warm-bake look.
- The only DOM element the terminal touches is the hidden `<input id="textarea">` in `App.tsx`, used purely to
  capture raw keyboard input (focus/selection tricks keep it invisible while still receiving keystrokes).

**Becomes React:** `App.tsx` (top-level layout/state), `Scene3D.tsx` (wraps r3f `<Canvas>`, owns the scroll-driven
camera/zoom/parallax animation in `useFrame`, and bridges `loadAssists()` progress into React state),
`LoadingScreen.tsx` (boot screen), `AboutMe.tsx` (the section scrolled into after the hero).

### Wiring order (Scene3D.tsx → webgl/screen/index.ts → terminal/index.ts)

`Scene3D`'s load effect calls `loadAssists()`, then `Screen(assists, gl)`, which internally constructs the
text/render engines and calls `Terminal(screenTextEngine)` — this is what wires up all the keyboard listeners and
the `Bash()` instance. `terminal/index.ts` selects the canvas via `document.querySelector("canvas.webgl")`, so
that class is added manually to `gl.domElement` in `Scene3D` (r3f's `className` prop on `<Canvas>` only reaches
the wrapping `<div>`, not the actual `<canvas>`).

### Adding a terminal command

Add a file under `src/terminal/applications/` following the shape of `ls.ts`/`cd.ts` (export a function taking
`(print, path)` and returning `{ docs, app }`), then register it in the `apps` map in
`src/terminal/applications/applications.ts`. `help` is auto-generated from every registered command's `docs`.

### Scroll-driven camera animation (Scene3D.tsx)

The close-up (scroll=0) camera framing is computed at model-load time from the screen mesh's actual world-space
bounding box and face normal — not hardcoded — so it stays correct if the model changes. The pulled-back (scroll=1)
framing is a set of hand-tuned constants (`CAMERA_BASE_POSITION`, `FAR_ZOOM_SCALE`, etc.) with extensive comments
explaining *why* each value is what it is (many were tuned against specific user feedback on the reference video)
— read those comments before changing camera/zoom constants, and preserve the shape of the `valMap` input domains
they describe as protected.

### Model asset hosting

`public/models/apple_ii_computer.glb` is gitignored (114MB, over GitHub's 100MB blob limit) and fetched at runtime
from a Cloudflare R2 bucket (`MODEL_URL` in `src/webgl/loader.ts`). If you need the actual file locally for
testing, it won't be in git — check whether it's already present under `public/models/` before assuming you need
to fetch it.

### Boot sequence / scroll lock

`App.tsx` locks scrolling (via `document.documentElement.style.overflow`, not `body` — see the comment there on
why) until `LoadingScreen`'s fade-out finishes and calls `onHidden`, which flips `bootComplete`. `Scene3D` uses
that same `bootComplete` flag as the sync point to re-read real scroll/viewport values into its refs, rather than
waiting for the next native scroll/resize event — don't reintroduce a click- or event-dependent path here, it was
deliberately replaced.
