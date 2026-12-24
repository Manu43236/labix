import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    host: true, // listen on 0.0.0.0 so forwarded tunnels can reach it
    port: 5173,
    strictPort: true,
    // Allow VS Code / devtunnels and ngrok-style forwarded hosts.
    allowedHosts: ['.devtunnels.ms', '.inc1.devtunnels.ms', 'localhost', '127.0.0.1'],
    proxy: {
      // API calls hit the NestJS server at :3000 during dev.
      '/api': { target: 'http://localhost:3000', changeOrigin: true },
    },
  },
  preview: {
    host: true,
    port: 4173,
    strictPort: true,
    allowedHosts: ['.devtunnels.ms', '.inc1.devtunnels.ms', 'localhost', '127.0.0.1'],
  },
});
