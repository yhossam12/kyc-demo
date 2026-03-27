import express, { type Request, Response, NextFunction } from "express";
import { registerRoutes } from "./routes";
import { storage } from "./storage";
import { seedBasicTranslations } from "./seedTranslations";
import { setupVite, serveStatic, log } from "./vite";
import path from "path";
import { fileURLToPath } from "url";
import { dirname } from "path";
import cors from "cors";
import { startBillingScheduler } from "./scheduler";
import walletRouter from "./walletRoutes";
import ticketRouter from "./ticketRoutes";
import promotionRouter from "./promotionRoutes";
import meetingRouter from "./meetingRoutes";
import productRequestRoutes from "./productRequestRoutes";
import { scheduler } from "./scheduler";
import { createSitemapRoute } from "./sitemap";
import { getTranslationsRoute } from "./translationManager";
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

console.log("🚀 Starting server...");

const app = express();
// Raw body middleware for Stripe webhook
app.use("/webhook/stripe", express.raw({ type: "application/json" }));
app.use(express.json({ limit: "10mb" }));
import { config } from "./config";

app.use(
  cors({
    origin:
      process.env.NODE_ENV === "production"
        ? [config.clientUrl, process.env.REPL_URL].filter(Boolean)
        : true,
    credentials: true,
  }),
);

// Health check endpoint for deployment services
app.get("/health", (req, res) => {
  res.status(200).json({
    status: "ok",
    message: "Server is running",
    timestamp: new Date().toISOString(),
    env: app.get("env"),
  });
});

// Serve static files from uploads directory
app.use("/uploads", express.static(path.join(__dirname, "../uploads")));

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse: Record<string, any> | undefined = undefined;

  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }

      if (logLine.length > 80) {
        logLine = logLine.slice(0, 79) + "…";
      }

      log(logLine);
    }
  });

  next();
});

(async () => {
  try {
    // Register specific routers BEFORE registerRoutes to avoid catch-all route conflicts
    app.use("/api/wallet", walletRouter);
    app.use("/api/tickets", ticketRouter);
    app.use("/api", promotionRouter);
    app.use("/api/meetings", meetingRouter);
    app.use("/api", productRequestRoutes);

    // Register routes and start server first for faster startup
    const server = await registerRoutes(app);
    // Start the billing scheduler with all cron jobs
    startBillingScheduler();
    // Seed basic translations in background (non-blocking)
    // seedBasicTranslations().catch(error => {
    //   console.error('Failed to seed translations:', error);
    // });
    app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
      const status = err.status || err.statusCode || 500;
      const message = err.message || "Internal Server Error";
      res.status(status).json({ message });
      console.error("Server error:", err);
    });
    // URL redirect middleware - handles stored redirects before serving frontend
    app.use(async (req: Request, res: Response, next: NextFunction) => {
      if (req.path.startsWith("/api") || req.path.startsWith("/uploads") || req.path.startsWith("/webhook")) {
        return next();
      }
      try {
        const activeRedirects = await storage.getActiveRedirects();
        const match = activeRedirects.find((r) => r.oldUrl === req.path || r.oldUrl === req.url);
        if (match) {
          storage.incrementRedirectHit(match.id).catch(() => {});
          return res.redirect(match.redirectType, match.newUrl);
        }
      } catch {
      }
      next();
    });

    // importantly only setup vite in development and after
    // setting up all the other routes so the catch-all route
    // doesn't interfere with the other routes
    if (app.get("env") === "development") {
      await setupVite(app, server);
    } else {
      serveStatic(app);
    }
    // Keep the process alive
    process.on("SIGTERM", () => {
      console.log("Received SIGTERM, shutting down gracefully");
      server.close(() => {
        console.log("Server closed");
        process.exit(0);
      });
    });

    process.on("uncaughtException", (error) => {
      console.error("Uncaught Exception:", error);
      // Don't exit - just log the error
    });

    process.on("unhandledRejection", (reason, promise) => {
      console.error("Unhandled Rejection at:", promise, "reason:", reason);
      // Don't exit - just log the error
    });
  } catch (error) {
    console.error("Failed to start server:", error);
    process.exit(1);
  }
})();
