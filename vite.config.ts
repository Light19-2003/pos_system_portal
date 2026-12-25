import { defineConfig, type ViteDevServer, type PreviewServer } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { portal } from './portal.mjs'

function setup(server: ViteDevServer | PreviewServer) {
  server.middlewares.use(portal({local:true}))
}
export default defineConfig({
  server:{cors:false,host:'127.0.0.1'},
  preview:{cors:false,host:'127.0.0.1'},
  build:{assetsInlineLimit:0},
  plugins:[react(),tailwindcss(),{name:'portal',configureServer:setup,configurePreviewServer:setup}]
})
