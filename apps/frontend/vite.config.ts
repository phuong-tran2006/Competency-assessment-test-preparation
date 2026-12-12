import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    target: 'es2022',
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return;
          if (id.includes('react-dom') || id.includes('react-router') || id.includes('/react/')) return 'react';
          return 'vendor';
        },
      },
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: false,
    // Cấu hình Proxy chuyển tiếp API gọi tới Backend NestJS
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3000', // Địa chỉ Backend NestJS
        changeOrigin: true,
      },
    },
  },
});