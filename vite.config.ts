import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    // index.html é o sistema (React); escolheaqui.html é a landing, servida em "/" por public/_redirects
    rollupOptions: { input: { sistema: 'index.html', landing: 'escolheaqui.html' } },
  },
});
