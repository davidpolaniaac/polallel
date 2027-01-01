import { defineConfig } from 'tsup';

export default defineConfig({
    entry: ['src/index.ts', 'src/native.ts', 'src/reactive.ts', 'src/retry.ts'],
    outDir: 'lib',
    format: ['cjs', 'esm'],
    dts: true,
    clean: true,
    sourcemap: true,
    splitting: false,
    treeshake: true,
    target: 'es2022',
    external: ['rxjs']
});
