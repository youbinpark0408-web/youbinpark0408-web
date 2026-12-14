# Graphics quality report

Everything below was measured on the actual files, not estimated. Captures use
`scripts/compare.mjs`, which shows an image exactly as GitHub's README column
shows it (846 CSS px wide) on a 2× display. The format table comes from
`scripts/encode-compare.mjs`, which encodes the same lossless master frames.

![Before / after, 2× zoom at GitHub display size](before-after-zoom.png)

## 1. Root cause

| Check | Before | Finding |
| --- | --- | --- |
| Final banner size | **1000 × 350** WebP | GitHub shows the banner at 846 CSS px, which is **1692 device px** on a 2× display. The browser upscaled the image about **1.7×**. |
| Final metropolis size | **680 × 340** | Displayed at 846 CSS px, so it was upscaled **2.5×** on a 2× display. |
| Source render | 1600 × 560 at DPR 1, downscaled by ffmpeg | Too few source pixels for one-pixel windows. Every frame was resized twice: canvas → ffmpeg scale → browser upscale. |
| Anti-aliasing | 4× MSAA only, no SSAA | MSAA does not anti-alias shader detail such as windows and stars, so it flickered. |
| Encoding | libwebp lossy **q55**, 4:2:0 chroma | Banner PSNR **35.4 dB**. The visible 8×8 blocks on the planet and smeared cyan/lavender edges come from 4:2:0 chroma at low quality. |
| Camera | Moving in all three renders | Every pixel changes every frame, so the encoder spends its bits on motion. This was what forced q55. |
| Star field | Procedural hash cells | Read as a pixel grid when zoomed in. |
| Planet / ring textures | 2K (2048 × 1024 / 2048 px ring) | The planet covers ~700 device px, so 2K was enough for the disc. The ring strip, however, was undersampled. |
| GIF | Rejected earlier | Re-tested below: 256 colours per frame. |
| GitHub proxy | camo serves the bytes unchanged | Verified: the bytes served match the committed file. |

**Conclusion:** the main loss came from **encoding (q55, 4:2:0) and output size (upscaled 1.7–2.5× on screen)**. The render itself (no supersampling, procedural stars) was second. Texture resolution was a minor factor.

## 2. What changed

**Pipeline**
- Each frame renders at **2× supersampling**: the banner is drawn at **3840 × 1344**, with 4× MSAA on top. Frames are downsampled once with **Lanczos-3** (sharp) to **lossless PNG masters**.
- Encoding happens once, straight from the masters, to animated WebP with **sharp-YUV** (smart chroma subsampling) at **q95 for the banner** and q84–86 for the other scenes. There is no intermediate lossy step.
- Locked-off cinematic cameras. Ships, traffic, beacons and stars still move, but static pixels are encoded once. This removed window shimmer and paid for the higher quality setting.
- The render driver advances twice per frame so HTML labels always match the camera.

**Scene**
- Sky: the real **8K Milky Way** panorama (Solar System Scope, CC BY 4.0) replaces the procedural star cells, sampled with `textureGrad` so there's no seam. A sparse layer of anti-aliased twinkling stars sits on top.
- Planet: **4096 × 2048** Saturn map, 192 segments, 16× anisotropic filtering, a softer terminator and less tint so the real bands show. The ring uses an **8192 px** alpha strip with forward scattering.
- Architecture: new twisting towers, pyramidal crowns, sky-bridges between towers, mechanical floors every 14 storeys, and a concrete façade style with punched windows and its own roughness and metalness. These come on top of the existing box, cylinder, tapered and hex towers, podiums, setbacks, HVAC units and spires.
- N8AO ambient occlusion in high-quality mode.

## 3. Animated format comparison (banner, 144 frames, 1920 × 672)

| Format | Size | PSNR frame 0 | PSNR frame 72 | Verdict |
| --- | --- | --- | --- | --- |
| WebP lossy q55, 4:2:0 (old settings) | 1.67 MB | 35.4 dB | 34.0 dB | visible blocks |
| WebP lossy q88, sharp-YUV | 2.78 MB | 40.9 dB | 38.1 dB | good |
| **WebP lossy q95, sharp-YUV (chosen)** | **4.11 MB** | **43.4 dB** | **39.7 dB** | visually clean |
| WebP near-lossless 60 | 38.84 MB | 51.2 dB | 47.7 dB | too large for a README |
| WebP lossless | 54.06 MB | exact | exact | too large |
| GIF, 256-colour palette + dither | 32.02 MB | 42.4 dB | 42.1 dB | dither noise in gradients, 8× larger |
| APNG (ffmpeg) | 232.48 MB | exact | exact | unusable |

GitHub renders animated WebP inline (checked on the live profile with Playwright in both light and dark mode). The README therefore uses q95 sharp-YUV WebP. The full real-time scene lives on GitHub Pages.

## 4. Resolution and size

| Asset | Before | After |
| --- | --- | --- |
| Banner | 1000 × 350, 120 frames, 3.81 MB (q55) | **1920 × 672** (rendered 3840 × 1344), 144 frames @ 12 fps, **4.11 MB** (q95) |
| Metropolis | 680 × 340, 192 frames, 5.81 MB (q48) | **1600 × 800** (rendered 3200 × 1600), 144 frames @ 12 fps, **4.06 MB** (q86) |
| Galaxy | 860 × 430, 240 frames, 4.48 MB (q60) | **1600 × 800** (rendered 3200 × 1600), 192 frames @ 8 fps, **4.49 MB** (q84) |
| Banner poster | 1600 × 560 JPEG, 4:2:0 | 1920 × 672 mozjpeg q92, 4:4:4 |
| Portals | 640 px JPEG | 960 × 540 (rendered 1920 × 1080), mozjpeg q90, 4:4:4 |

## 5. Remaining limits

- Everything is still procedural real-time WebGL rendered in a browser, not a path tracer. There is no Cycles or Octane-style global illumination or ray-traced reflections. Blender isn't installed here, and no free GLB city model with a redistribution licence matched the art direction closely enough to replace the data-driven towers, which have to stay generated because their heights come from real contributions.
- Façades facing the camera are lit from behind by the planet, so in the banner they read as dark silhouettes with lit windows. That choice was deliberate, but it hides some of the façade detail.
- The README carries roughly 15 MB of animation in total. GitHub lazy-loads images below the fold.

## 6. CI render cost and automation (follow-up)

Measured from GitHub Actions run history:

| Run | Pipeline | Duration |
| --- | --- | --- |
| Render cinematics, all jobs (push) | old 1× pipeline, banner + metropolis + galaxy + portals | 20.9 min |
| Render cinematics, metropolis + portals (dispatch) | old 1× pipeline | 4.9 min |
| Update data | fetch + cards + README | 0.6 min |
| Deploy Pages | build + deploy | 0.7–0.8 min |

At 2× supersampling a frame has about 3× as many pixels as before (3840 × 1344 vs 1600 × 560 for the banner), so an unconditional full CPU render would take about an hour. Changes:

- **Content keys** (`scripts/render-keys.mjs`): each job hashes the scene code, textures and render script it depends on. Metropolis and portals also hash the city-shaping data: active days, plus repo landmark height buckets and language mix. A job renders only when its key changes. The sliding 366-day calendar window and the bot's own daily commits no longer trigger a render. Before this, the data job's "city changed" check fired every day.
- **No seasonal 3D re-renders:** snow (Dec 15–31) and fireworks (Jan 1–7) run live on the Pages site by date. The README only swaps the SVG divider, regenerated by the daily data job in under a second.
- **Galaxy removed from the README:** it duplicated the Tech Stack section, so it now lives only on the Pages site. It is rendered only on explicit request. README animation weight drops from 12.66 MB (3 loops) to about 8 MB (2 loops).
- **Playwright browser cache**, and the browser/system-deps install is skipped entirely when no job is stale.
- **Measured per-frame cost of a 3200 × 1600 frame on SwiftShader** (forced locally with `NEXUS_GL=swiftshader`): 13.8 s with the full chain (N8AO + 4× MSAA), **5.5 s in `lite` mode**. The first CI run with the full chain hit Playwright's 30 s screenshot timeout. It failed safely: nothing was committed and the previous assets stayed live. README renders now use `lite` everywhere. The difference from the full chain is 41.2 dB (visually identical, mostly faint contact AO at tower bases) and 2× supersampling already anti-aliases. The per-frame timeout is 300 s.
- **Measured on GitHub Actions after the change:**
  - Forced metropolis render: **23.2 min** for 144 frames at 3200 × 1600, ~9 s/frame. Browser and deps install took 0.2 min, thanks to the cache.
  - Key check when nothing is stale: **15 s**, and the render steps are skipped.
  - Estimated banner re-render: about 25 min. It only runs on scene changes.
- **Failure safety:** frames render to a temp dir. The committed WebP is replaced only after a job finishes, and the workflow commits only on success, so a failed or timed-out run leaves the last good assets in place.
