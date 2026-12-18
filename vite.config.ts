import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: './',
  build: {
    chunkSizeWarningLimit: 700,
    rolldownOptions: {
      output: {
        advancedChunks: { groups: [{ name: 'charts', test: /node_modules[\\/](recharts|d3-|victory|es-toolkit|immer|redux|reselect)/ }] },
      },
    },
  },
});
