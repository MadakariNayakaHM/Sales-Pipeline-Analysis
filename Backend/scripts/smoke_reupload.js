const fs = require("fs");
const path = require("path");
const dotenv = require("dotenv");
const mongoose = require("mongoose");

dotenv.config({ path: path.join(__dirname, "..", ".env") });

const app = require("../src/app");
const connectDB = require("../src/config/db");

function parseCsvToRecords(csvText) {
  const lines = csvText.trim().split(/\r?\n/);
  if (lines.length < 2) {
    return [];
  }

  const headers = lines[0].split(",").map((item) => item.trim());
  const records = [];

  for (let i = 1; i < lines.length; i += 1) {
    const row = lines[i].split(",");
    const record = {};
    headers.forEach((header, index) => {
      record[header] = (row[index] || "").trim();
    });
    records.push(record);
  }

  return records;
}

async function requestJson(baseUrl, pathName, { method = "GET", token, body } = {}) {
  const response = await fetch(`${baseUrl}${pathName}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(`${method} ${pathName} failed: ${payload?.error || response.status}`);
  }

  return payload?.data;
}

async function run() {
  const mongoUri = process.env.MONGODB_URI;
  if (!mongoUri) {
    throw new Error("MONGODB_URI is missing in Backend/.env");
  }

  await connectDB(mongoUri);

  const server = await new Promise((resolve) => {
    const started = app.listen(0, () => resolve(started));
  });

  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}/aggroso/api/v1`;

  try {
    const nonce = Date.now();
    const email = `smoke.reupload.${nonce}@example.com`;
    const password = "TestPass123!";

    const register = await requestJson(baseUrl, "/auth/register", {
      method: "POST",
      body: {
        full_name: "Smoke Reupload",
        email,
        password,
      },
    });

    const token = register.token;

    const samplePath = path.join(__dirname, "..", "sample-data", "sales_pipeline_sample.csv");
    const csvText = fs.readFileSync(samplePath, "utf8");
    const records = parseCsvToRecords(csvText);

    const ingest = await requestJson(baseUrl, "/datasets/ingest", {
      method: "POST",
      token,
      body: {
        dataset_name: `Smoke Reupload Dataset ${nonce}`,
        source_type: "csv",
        records,
      },
    });

    if (ingest?.dataset?.version_number !== 1) {
      throw new Error(`Expected initial version_number=1, got ${ingest?.dataset?.version_number}`);
    }

    const proposalsCreated = await requestJson(baseUrl, "/analysis/proposals", {
      method: "POST",
      token,
      body: {
        dataset_id: ingest.dataset.dataset_id,
      },
    });

    const firstProposal = (proposalsCreated?.proposals || [])[0];
    if (!firstProposal?.proposal_id) {
      throw new Error("No proposal returned for smoke test");
    }

    await requestJson(baseUrl, `/analysis/proposals/${firstProposal.proposal_id}/approve`, {
      method: "POST",
      token,
    });

    const runResult = await requestJson(baseUrl, "/analysis/run", {
      method: "POST",
      token,
      body: {
        proposal_id: firstProposal.proposal_id,
      },
    });

    await requestJson(baseUrl, `/analysis/sessions/${runResult.session.session_id}/save`, {
      method: "POST",
      token,
    });

    const updatedRecords = records.map((record, index) => {
      if (index !== 0) {
        return record;
      }

      return {
        ...record,
        stage: "Lost",
        owner: "Changed Owner",
        region: "Changed Region",
        closed_at: "2026-03-01",
      };
    });

    const reupload = await requestJson(baseUrl, `/datasets/${ingest.dataset.dataset_id}/reupload`, {
      method: "POST",
      token,
      body: {
        source_type: "csv",
        records: updatedRecords,
      },
    });

    if (reupload?.dataset?.version_number !== 2) {
      throw new Error(`Expected reupload version_number=2, got ${reupload?.dataset?.version_number}`);
    }

    const rerun = await requestJson(baseUrl, `/analysis/sessions/${runResult.session.session_id}/rerun`, {
      method: "POST",
      token,
      body: {},
    });

    console.log("SMOKE REUPLOAD RESULT");
    console.log(`- initial version: ${ingest.dataset.version_number}`);
    console.log(`- reupload version: ${reupload.dataset.version_number}`);
    console.log(`- rerun dataset version: ${rerun?.rerun_dataset?.version_number}`);
    console.log(`- previous session stale status after rerun: ${rerun?.previous_session_updated?.stale_status}`);
    console.log(`- rerun uses latest dataset: ${!rerun?.rerun_dataset?.based_on_previous_session_dataset}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await mongoose.connection.close();
  }
}

run().catch((error) => {
  console.error("SMOKE REUPLOAD FAILED");
  console.error(error.message);
  process.exit(1);
});
