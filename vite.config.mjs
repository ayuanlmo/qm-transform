import {fileURLToPath, URL} from 'node:url';
import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/postcss';
import autoprefixer from 'autoprefixer';

export default defineConfig({
    // Electron loads the production entry through file://.
    base: './',
    plugins: [react()],
    resolve: {
        alias: {
            '@': fileURLToPath(new URL('./src', import.meta.url))
        }
    },
    css: {
        devSourcemap: true,
        postcss: {
            plugins: [tailwindcss(), autoprefixer()]
        }
    },
    server: {
        port: Number(process.env.PORT) || 8088,
        strictPort: true
    },
    build: {
        outDir: 'build',
        assetsDir: 'static',
        assetsInlineLimit: 0,
        sourcemap: false,
        rollupOptions: {
            output: {
                entryFileNames: 'script/_lmo_script_[hash].qm.js',
                chunkFileNames: 'script/_lmo_script_[hash].chunk.qm.js',
                assetFileNames: (assetInfo) => {
                    const name = assetInfo.names?.[0] ?? assetInfo.name ?? '';

                    return name.endsWith('.css')
                        ? 'css/_lmo_style_[hash].qm.css'
                        : 'static/_lmo_static_[hash].qm[extname]';
                }
            }
        }
    }
});
