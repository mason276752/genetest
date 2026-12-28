import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  // 部署在 https://mason276752.github.io/genetest/
  base: '/genetest/',
  test: {
    include: ['src/**/*.test.js'],
  },
})
