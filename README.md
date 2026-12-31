# Fracta · Infinite Fractal Universe

Explore five mathematical worlds in your browser. Drag the Mandelbulb until you find an interesting fold, zoom in, then choose **Infinity dive** from the menu beside Play. The camera travels through increasingly fine details before a new copy of the world emerges.

## Run locally

Serve this directory with Python 3.

```sh
python3 -m http.server 3000 --bind 127.0.0.1
```

Open [localhost on port 3000](http://localhost:3000) in a WebGL 2 browser. Enable hardware acceleration for interactive frame rates. Opening the HTML directly from disk can block JavaScript modules and shader loading.

## Publish on GitHub Pages

In **Settings → Pages**, choose **Deploy from a branch**, select **main** and **/(root)**, then save. Once the deployment completes, the project will be available at [krish-vanza.github.io/Infinite-Fractal-Universe](https://krish-vanza.github.io/Infinite-Fractal-Universe/). There is no build step.

## Explore

| Control | Action |
| --- | --- |
| Drag or swipe | Rotate a fractal or look around a landscape |
| Scroll, pinch, double-click or use + and − | Zoom toward a detail |
| Shift-drag or right-drag | Pan |
| Left and right arrows | Switch worlds |
| R | Reset the camera while keeping the current artwork |
| Sliders | Adjust power, twist, iteration count, light direction, reflections and exposure |
| Palette | Choose one of eight lighting schemes |
| Space | Play or pause the selected camera path |
| F | Toggle fullscreen where supported |
| Camera | Download a clean PNG |
| Escape | Close a panel or finish recording |

Switching worlds restores that world's starting settings. Capture a variation before switching if you want to keep it. Camera motion includes **Auto orbit**, **Infinity dive** and **Flyby**. The two landscape orbits sweep across the valley.

## Write a formula

Open **Formula** and try `k + 0.35 * sin(6 * r + t)`. Apply it and press Play to animate the ripples. On the Mandelbulb and Frost Bloom the expression changes the azimuth at each iteration. Ember Vault rotates its folds. Tidal Peaks and Dusk Valley warp the terrain coordinates.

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

## Rendering notes

The fragment shader marches rays against a spherical Mandelbulb distance estimate, a folded iterated function system or a multiscale terrain field. Orbit traps color the surface. Tetrahedral normals, ambient occlusion, soft shadows and secondary rays shape the light. A reflected height-field trace creates the lake reflections.

Motion adapts the pixel budget to the GPU. It simplifies shadows and uses environment reflections on fractals. Still views refine in interruptible strips with secondary reflection rays. Capture uses the full shader. Software rendering can be slow, especially for landscapes and high-resolution exports.

The zoom is a visual loop. During the last octave of each 128× cycle the shader blends in the next scale, keeping the camera within floating-point precision.

## Development

Use Node.js 20 or newer, with the local server running for the browser suite.

```sh
npm install
npm test
npx playwright install chromium
npm run test:browser
```

Set `CHROMIUM_PATH` to use an installed Chromium. Set `CAPTURE_DIR` to retain test downloads. The browser suite checks changes to rendered pixels, gallery previews, formula validation, all worlds, reflections, palettes, PNG capture, live video and smooth WebM export.

The browser generates gallery images using the project shaders and loads [Manrope](https://github.com/googlefonts/manrope) from jsDelivr with a system font fallback.
