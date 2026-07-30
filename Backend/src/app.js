const express = require("express");
const cors = require("cors");
const authRouter = require("./routes/auth");
const datasetsRouter = require("./routes/datasets");
const analysisRouter = require("./routes/analysis");

const app = express();

const allowedOrigin = process.env.CORS_ORIGIN || "https://sales-pipeline-ai-h4qg.onrender.com";

app.use(
  cors({
    origin: allowedOrigin,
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
