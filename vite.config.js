import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In local dev (`npm run dev`) this serves the /api/* Vercel functions
// from the Vite server, so you don't need `vercel dev` to try the app.
function devApi() {
  return {
    name: 'dev-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url.startsWith('/api/')) return next();
        const url = new URL(req.url, 'http://localhost');
        const name = url.pathname.replace(/^\/api\//, '');
        if (!/^[a-z-]+$/.test(name)) return next();
        try {
          const mod = await server.ssrLoadModule(`/api/${name}.js`);
          req.query = Object.fromEntries(url.searchParams);
          await mod.default(req, res);
        } catch (err) {
          console.error(err);
          res.statusCode = 500;
          res.end(JSON.stringify({ error: 'Server error' }));
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), devApi()],
});
