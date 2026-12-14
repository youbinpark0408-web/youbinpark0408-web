/** Chromium flags that keep WebGL on the GPU when one exists and fall back to SwiftShader otherwise (CI). */
export function launchOptions() {
  const args = ['--ignore-gpu-blocklist', '--enable-webgl', '--enable-unsafe-swiftshader'];
  // NEXUS_GL=swiftshader forces the CPU renderer locally, to reproduce CI timings
  if (process.env.NEXUS_GL === 'swiftshader' || (process.env.CI && process.platform !== 'win32')) args.push('--use-angle=swiftshader', '--use-gl=angle');
  else if (process.platform === 'win32') args.push('--use-angle=d3d11', '--enable-gpu');
  return { headless: true, args };
}
