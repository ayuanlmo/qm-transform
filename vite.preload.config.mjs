import {defineConfig} from 'vite';

export default defineConfig({
    build: {
        outDir: 'build/app',
        emptyOutDir: false,
        minify: false,
        lib: {
            entry: 'app/Preload.ts',
            formats: ['cjs'],
            fileName: () => 'Preload.js'
        },
        rollupOptions: {
            external: ['electron']
        }
    }
});
