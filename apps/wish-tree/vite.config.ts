import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { bundledNotices } from './bundledNotices';

export default defineConfig({
      server: {
        port: 5202,
        host: '127.0.0.1',
        strictPort: true,
        // 开发预览只代理许愿树与统一登录接口。生产静态产物走主站同源 API，不包含本机地址。
        proxy: {
          '/api/v1/wish-trees': { target: process.env.WISH_TREE_DEV_API || 'http://127.0.0.1:5203' },
          '/api/v1/auth': { target: process.env.WISH_TREE_DEV_API || 'http://127.0.0.1:5203' },
        },
      },
      plugins: [react(), bundledNotices()],
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      }
});
