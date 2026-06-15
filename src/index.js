require("dotenv").config();
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const rateLimit = require("express-rate-limit");

const { initializeDatabase } = require("./models/db");
const profileRoutes = require("./routes/profileRoutes");

const app = express();
const PORT = process.env.PORT || 3000;

// ── Security & middleware ────────────────────────────────────────────────────
app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(morgan("dev"));

// Rate limiting
app.use(
  "/api",
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: parseInt(process.env.RATE_LIMIT_MAX) || 100,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: "Too many requests, please try again later." },
  })
);

// ── Routes ───────────────────────────────────────────────────────────────────
app.get("/", (req, res) => {
  res.json({
    success: true,
    name: "GitHub Profile Analyzer API",
    version: "1.0.0",
    endpoints: {
      "POST /api/analyze/:username":   "Fetch & store a GitHub user's profile + insights",
      "GET  /api/profiles":            "List all analyzed profiles (supports ?page, ?limit, ?sort, ?order)",
      "GET  /api/profiles/:username":  "Get full stored profile & insights for a user",
      "GET  /api/profiles/search":     "Search profiles by name/username (?q=keyword)",
      "DELETE /api/profiles/:username":"Remove a profile from the database",
      "GET  /api/stats":               "Aggregate stats across all stored profiles",
    },
  });
});

app.use("/api", profileRoutes);

// 404 handler
app.use((req, res) => {
  res.status(404).json({ success: false, message: `Route ${req.method} ${req.path} not found` });
});

// Global error handler
app.use((err, req, res, _next) => {
  console.error(err.stack);
  res.status(500).json({ success: false, message: "Internal server error" });
});

// ── Start ────────────────────────────────────────────────────────────────────
const start = async () => {
  try {
    await initializeDatabase();
    app.listen(PORT, () => {
      console.log(`\n🚀 GitHub Analyzer API running on http://localhost:${PORT}`);
      console.log(`📖 Docs at http://localhost:${PORT}/\n`);
    });
  } catch (err) {
    console.error("❌ Failed to start server:", err.message);
    process.exit(1);
  }
};

start();
