/** Chromium flags that keep WebGL on the GPU when one exists and fall back to SwiftShader otherwise (CI). */
export function launchOptions() {
  const args = ['--ignore-gpu-blocklist', '--enable-webgl', '--enable-unsafe-swiftshader'];
  if (process.platform === 'win32') args.push('--use-angle=d3d11', '--enable-gpu');
  else if (process.env.CI) args.push('--use-angle=swiftshader', '--use-gl=angle');
  return { headless: true, args };
}
