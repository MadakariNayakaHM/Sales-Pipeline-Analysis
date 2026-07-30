const express = require("express");
const cors = require("cors");
const authRouter = require("./routes/auth");
const datasetsRouter = require("./routes/datasets");
const analysisRouter = require("./routes/analysis");

const app = express();

const DEFAULT_ALLOWED_ORIGINS = [
  "https://sales-pipeline-ai-h4qg.onrender.com",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
];

function parseAllowedOrigins() {
  const fromEnv = String(process.env.CORS_ORIGIN || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  return [...new Set([...DEFAULT_ALLOWED_ORIGINS, ...fromEnv])];
}

const allowedOrigins = parseAllowedOrigins();

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }

      callback(null, false);
    },
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

app.use(express.json());

app.get("/health", (_req, res) => {
  res.status(200).json({ status: "ok" });
});

app.use("/aggroso/api/v1/auth", authRouter);
app.use("/aggroso/api/v1/datasets", datasetsRouter);
app.use("/aggroso/api/v1/analysis", analysisRouter);

app.use((_req, res) => {
  res.status(404).json({ error: "Route not found" });
});

module.exports = app;
