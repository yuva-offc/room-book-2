import { defineConfig, type Plugin } from "vite";
import dyadComponentTagger from "@dyad-sh/react-vite-component-tagger";
import react from "@vitejs/plugin-react-swc";
import path from "path";

// Serves the files in api/ at /api/<name> during development, the same way
// Vercel serves them in production.
function apiRoutes(): Plugin {
  return {
    name: "roombook-api-routes",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const match = /^\/api\/([\w-]+)$/.exec(
          new URL(req.url ?? "/", "http://localhost").pathname,
        );
        if (!match) return next();
        try {
          const mod = await server.ssrLoadModule(`/api/${match[1]}.ts`);
          await mod.default(req, res);
        } catch (error) {
          console.error(error);
          if (!res.headersSent) {
            res.statusCode = 500;
            res.setHeader("content-type", "application/json");
            res.end(JSON.stringify({ error: "Something went wrong on the server" }));
          }
        }
      });
    },
  };
}

export default defineConfig(() => ({
  server: {
    host: "::",
    port: 8080,
  },
  plugins: [dyadComponentTagger(), react(), apiRoutes()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
