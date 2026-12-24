import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))

// https://vitejs.dev/config/
export default defineConfig({
    plugins: [react()],
    define: { __APP_VERSION__: JSON.stringify(version) },
    build: {
        rollupOptions: {
            output: {
                manualChunks: {
                    'react-vendor': ['react', 'react-dom'],
                    'motion': ['framer-motion'],
                    'icons': ['react-icons/io5', 'react-icons/hi2', 'react-icons/pi', 'react-icons/lu'],
                    'axios': ['axios']
                }
            }
        },
        minify: 'esbuild',
        sourcemap: false,
        chunkSizeWarningLimit: 1000,
        target: 'es2015',
        cssCodeSplit: true,
        reportCompressedSize: false,
        commonjsOptions: {
            transformMixedEsModules: true
        }
    },
    esbuild: {
        logOverride: { 'this-is-undefined-in-esm': 'silent' },
        legalComments: 'none',
        treeShaking: true
    },
    optimizeDeps: {
        include: ['react', 'react-dom', 'framer-motion', 'axios'],
        exclude: []
    },
    server: {
        host: '0.0.0.0',
        port: 5173,
        strictPort: false,
        hmr: {
            clientPort: 5173,
            host: process.env.VITE_HMR_HOST || 'localhost',
        },
    },
})
