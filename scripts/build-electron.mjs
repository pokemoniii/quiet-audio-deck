import * as esbuild from 'esbuild';
import path from 'node:path';

const root = process.cwd();

async function build() {
  const common = {
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node20',
    external: ['electron'],
    sourcemap: false,
    logLevel: 'info',
  };

  await Promise.all([
    esbuild.build({
      ...common,
      entryPoints: [path.join(root, 'src/main/index.ts')],
      outfile: path.join(root, 'dist-electron/main.cjs'),
    }),
    esbuild.build({
      ...common,
      entryPoints: [path.join(root, 'src/preload/index.ts')],
      outfile: path.join(root, 'dist-electron/preload.cjs'),
    }),
  ]);
}

build().catch((err) => {
  console.error(err);
  process.exit(1);
});
