import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  base: '/',
  plugins: [react(), tailwindcss()],
  build: {
    target: 'esnext',
    outDir: '../static/studio',
    emptyOutDir: true,
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three', 'three/webgpu', 'three/tsl', '@react-three/fiber', '@react-three/drei'],
          xyflow: ['@xyflow/react'],
          ui: ['lucide-react', 'zustand'],
        },
      },
    },
  },
  optimizeDeps: {
    esbuildOptions: { target: 'esnext' },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://127.0.0.1:8765',
      '/ws': { target: 'ws://127.0.0.1:8765', ws: true },
      '/models.bin': 'http://127.0.0.1:8765',
      '/mockups': 'http://127.0.0.1:8765',
      '/vendor': 'http://127.0.0.1:8765',
    },
  },
});
