import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { chatExports } from './server/chatExports.ts'

// Bound to this machine only: the exports hold other people's messages and photos.
const host = '127.0.0.1'

export default defineConfig({
  plugins: [react(), chatExports()],
  server: { host, watch: { ignored: ['**/*.zip', '**/chats/**'] } },
  preview: { host },
})
