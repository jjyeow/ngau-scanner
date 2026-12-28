import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import basicSsl from '@vitejs/plugin-basic-ssl'

// `npm run dev:phone` serves over https with a self-signed certificate. Phones only allow the
// in-app camera on https, so this is the way to try live scanning from a phone on the same wifi.
const https = process.env.NGAU_HTTPS === '1'

export default defineConfig({
    plugins: [react(), ...(https ? [basicSsl()] : [])],
    // onnxruntime-web loads its own .wasm/.mjs from public/ort at runtime.
    optimizeDeps: { exclude: ['onnxruntime-web'] },
})
