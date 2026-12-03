import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { chatExports } from './server/chatExports.ts'

// Bound to this machine only: the exports hold other people's messages and photos.
const host = '127.0.0.1'
// Fixed, because the browser keeps saved notes and stages per address, port included.
const port = 5173

export default defineConfig({
  plugins: [react(), chatExports()],
  server: { host, port, strictPort: true, watch: { ignored: ['**/*.zip', '**/chats/**'] } },
  preview: { host, port, strictPort: true },
})
