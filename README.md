# WebGPU Plasma Ball

![Preview](preview.png)

Live demo: https://webgpu-plasma-ball.pages.dev/

An electric plasma globe built with Three.js and WebGPU. Lightning crawls over a sphere, flickers, and throws off a fresnel glow, a bit like those glass plasma balls you touch and the arcs follow your fingers.

## How it works

The lightning itself is not 3D geometry. It is a 2D texture, drawn at runtime on a canvas with random jagged bolts and branches:

```js
function drawLightningBolt(startX, startY, endY, thickness, branches = true) {
  let x = startX;
  let y = startY;

  while (y < endY) {
    x += (Math.random() - 0.5) * 40;
    y += Math.random() * 25 + 15;
    ctx.lineTo(x, y);

    if (branches && Math.random() > 0.7) {
      // draw a branch off the main bolt
    }
  }
}
```

That texture is projected onto the sphere from three directions at once (front/back, left/right, top/bottom), so there are no obvious seams or stretched poles:

```js
const uv1 = vec2(p.x, p.y);  // front/back
const uv2 = vec2(p.y, p.z);  // left/right
const uv3 = vec2(p.x, p.z);  // top/bottom

const lightning1 = texture(lightningTexture, scrollUv1).r;
const lightning2 = texture(lightningTexture, scrollUv2).r;
const lightning3 = texture(lightningTexture, scrollUv3).r;

const totalLightning = max(lightning1, max(lightning2, lightning3));
```

Value noise distorts the UVs so the arcs wobble instead of sliding in a straight line, the texture scrolls upward, and a time-based hash adds the flicker:

```js
const scrollUv1 = distUv1.add(vec2(0.0, time.mul(scrollSpeed)));
const flicker = hash(vec2(floor(time.mul(20.0)))).mul(0.3).add(0.7);
```

A fresnel term and occasional bright flashes finish the effect. All of the shading is written in TSL (Three.js Shading Language), so it compiles down to WGSL for WebGPU.

## Running it

You need a browser with WebGPU support (recent Chrome or Edge work well). The demo link above is the easiest way to see it.

To run it locally, clone the repo and serve the folder with any static server, since ES modules do not load from `file://`:

```bash
npx serve .
```

Then open the local address it prints. Three.js is loaded from a CDN through an import map in `index.html`, so there is nothing to install or build.

## Tech

Three.js (WebGPURenderer), TSL node materials, OrbitControls. Drag to orbit, scroll to zoom.
