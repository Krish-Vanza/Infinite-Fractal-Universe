# Fracta · Infinite Fractal Universe

Explore six mathematical worlds in a WebGL 2 browser. Point at a fold in the Mandelbulb and scroll to approach it. The camera travels through the scene along the selected ray. Look around to see the surrounding ridges and valleys from your new position.

For a continuing descent, choose **Menger Sponge** (world 06) and select **Surface dive** from the menu beside Play. The camera approaches a fixed nonperiodic address in the sponge. The renderer can keep resolving smaller structures by changing its unit of length.

![The Fracta explorer with a violet and gold Mandelbulb in a star field](assets/explorer.webp)

## Run locally

Serve this directory with Python 3.

```sh
python3 -m http.server 3000 --bind 127.0.0.1
```

Open [localhost on port 3000](http://localhost:3000) in a WebGL 2 browser. Enable hardware acceleration for interactive frame rates. All shaders, fonts and artwork are served locally. A static host works too. Opening the HTML directly from disk can block JavaScript modules and shader loading.

## GitHub Pages

This static project can be hosted directly from the root of the main branch. Choose **Settings → Pages → Deploy from a branch**, select **main** and **/(root)** and save.

## Explore

| Control | Action |
| --- | --- |
| Drag or swipe | Orbit, or look around from the current position when close to the surface |
| Scroll, pinch, double-click or use + and − | Move toward the pointed-at surface or along the fixed sponge path |
| Shift-drag or right-drag | Shift the lens |
| Left and right arrows | Switch worlds |
| R | Reset the camera while keeping the current artwork |
| Sliders | Adjust power, twist, iteration count, light direction, reflections and exposure |
| Palette | Choose one of eight lighting schemes |
| Space | Play or pause the selected camera path |
| F | Toggle fullscreen where supported |
| Camera | Download a clean PNG |
| Escape | Close a panel or finish recording |

Switching worlds restores that world's starting settings. To keep a variation, capture it first. Camera motion includes **Auto orbit**, **Surface dive** and **Flyby**. The two landscape orbits sweep across the valley.

## Write a formula

Open **Formula** and try `k + 0.35 * sin(6 * r + t)`. Apply it and press Play to animate the ripples. On the Mandelbulb and Frost Bloom the expression changes the azimuth at each iteration. Ember Vault rotates its folds. Tidal Peaks and Dusk Valley warp the terrain coordinates. Menger Sponge applies the formula to the material color to keep its geometry exact.

| Symbol | Meaning |
| --- | --- |
| x, y, z | Current position |
| r | Radius |
| n | Iteration index, zero for terrain |
| t | Motion time in seconds, scaled by Speed |
| k, p | Twist and Power sliders |
| pi | Circle constant |

Use parentheses, `+ - * /`, single-argument `sin cos atan abs sign sqrt log exp floor fract`, and two-argument `min max mod pow`. Write multiplication explicitly. The parser accepts up to 200 characters and 85 tokens. It guards small divisors, limits exponents and emits scalar GLSL. If parsing or compilation fails, the last working shader stays active.

## Capture a journey

Select **Record**, choose a path, set the speed, and select adaptive resolution, 720p or 1080p. The width follows your window's aspect ratio. The exported video is silent and contains only the canvas.

- **Live recording** captures up to 30 fps with MediaRecorder. Use Manual control to pilot the camera yourself. Stop to save a WebM or MP4 depending on browser support.
- **Smooth export** uses WebCodecs to render 5, 10 or 20 seconds of VP9 WebM at 24 fps. It advances the camera in fixed steps, so slower devices take longer to export without dropping frames. Keep the tab open. Stop early to save a partial clip. This option needs a secure context such as HTTPS or localhost, a supported VP9 encoder and an automated camera path.

## How the geometry works

### Mandelbulb

For the default power 8, start with **z**₀ = **0**. At a sample **c**, convert **z** to spherical coordinates, raise the radius to the eighth power, multiply both angles by eight, convert to Cartesian coordinates and add **c**. The shader begins at **z**₁ = **c** and carries out up to 32 further iterations by default. Escape is tested at radius 4. For escaped points the surface distance estimate is ½ r log(r) / dr with the usual radial derivative recurrence. Orbits that have not escaped within the budget are treated as inside. This is a numerical approximation of a mathematical set. Nonzero twist and custom formulas change the map and can reduce the accuracy of the distance estimate.

The GPU traces a high-precision picking ray with the current shader, including custom formulas. Let E be the initial eye, P the picked point and m the approach factor. The new eye is P + (E − P) / m. The lens stays fixed as the eye advances, so nearer ridges move faster across the image than distant ones. A new target starts another path segment. Zooming out retraces the segments. The multiplier is cumulative and measures approach along the path, not a universal optical magnification. Below 1× the overview lens widens.

The Mandelbulb, Frost Bloom and Ember Vault stop at 4,096×. Terrain stops at 512×. These are practical limits for float32 coordinates. The tracer may stop earlier if a feature is too close. Changing a shape parameter can put the camera inside the new solid, so those edits return the camera to overview. A formula animated by motion time can move through the camera.

### Menger sponge

Start with a cube. At every subdivision split each axis into thirds and remove the seven cells having at least two middle coordinates. The ray marcher evaluates the remaining cube and the nested cross-shaped cuts. It truncates detail below a local size threshold or at 16 local subdivisions. Each frame is a finite approximation.

The focus lies on the front face. Its x and y ternary digits are twice the parity of the binary digit sums of i and i + 6 respectively, starting at i = 0. Every aligned digit pair is 02 or 20, so the point belongs to surviving cubes at every level. After each pair the point stays at least one quarter of a child width from either lateral edge.

Lengths are expressed in eye-to-focus distances. Once the current cube spans 288 such units, its chosen two-level descendant spans 32 units and has at least 8 units of lateral clearance. The primary trace reaches at most 5 units from the eye, which is 1 unit from focus. The secondary trace reaches at most 1.45 more. These bounds let the renderer discard the two enclosing levels outside the visible region and retain the exact same address tails. The front face stays at z = 0. Scale is stored logarithmically. There is no second scene, opacity transition or magnification reset.

### Lighting and performance

The renderer uses a perspective camera, world-space lights, GGX highlights, Schlick Fresnel reflectance, ambient occlusion, shadow rays and secondary reflections. The landscapes use a height field and a reflective water plane. Materials, atmospheric haze and sky colors are artistic choices. Illumination is approximate and does not solve full light transport.

Motion adapts the pixel budget and simplifies shadow and reflection sampling. Still views refine in interruptible strips. Hardware acceleration is strongly recommended, especially for recording and deeper zooms.

## Development

The app has no build step. For the tests use Node.js 20 or newer, with the local server running for the browser suite.

```sh
npm ci
npm test
npx playwright install chromium
npm run test:geometry
npm run test:browser
```

Set `CHROMIUM_PATH` to use an installed Chromium. Set `CAPTURE_DIR` to retain test downloads. The geometry suite reads back the depth of the same selected feature through 4,096×, checks the return to the starting viewpoint, compares both sides of a sponge coordinate change and renders two distinct views past 1,000 octaves. The browser suite checks changes to rendered pixels, formula validation, all worlds, reflections, palettes, PNG capture and live video.

Manrope is bundled under the [SIL Open Font License](assets/Manrope-LICENSE.txt). Gallery images and the loading artwork were rendered from this project's shaders.
