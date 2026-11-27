import {fileURLToPath, URL} from 'node:url';
import react from '@vitejs/plugin-react';
import {defineConfig} from 'vitest/config';

export default defineConfig({
    plugins: [react()],
    resolve: {
        alias: {
            '@': fileURLToPath(new URL('./src', import.meta.url))
        }
    },
    test: {
        environment: 'node',
        globals: false,
        include: ['tests/**/*.test.{ts,tsx}'],
        exclude: ['node_modules/**', 'build/**', 'dist/**', 'tests/integration/**'],
        setupFiles: ['./tests/setup.ts'],
        clearMocks: true,
        restoreMocks: true,
        unstubEnvs: true,
        unstubGlobals: true
    }
});
