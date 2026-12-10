/**
 * Rideau Canal Skateway - Dashboard backend
 * Serves the dashboard (public/) and a small API that reads the
 * 5-minute aggregations Stream Analytics writes to Cosmos DB.
 */
require("dotenv").config();
const express = require("express");
const path = require("path");
const { CosmosClient } = require("@azure/cosmos");

const app = express();
const PORT = process.env.PORT || 3000;
const LOCATIONS = ["Dow's Lake", "Fifth Avenue", "NAC"];

// If no Cosmos endpoint is set, the API serves generated sample data,
// so the frontend can be developed and tested without Azure.
const USE_SAMPLE_DATA = !process.env.COSMOS_ENDPOINT;

let container;
if (!USE_SAMPLE_DATA) {
  const client = new CosmosClient({
    endpoint: process.env.COSMOS_ENDPOINT,
    key: process.env.COSMOS_KEY,
  });
  container = client
    .database(process.env.COSMOS_DATABASE || "RideauCanalDB")
    .container(process.env.COSMOS_CONTAINER || "SensorAggregations");
}

app.use(express.static(path.join(__dirname, "public")));

// Overall status = the worst status across the three locations
function overallStatus(statuses) {
  if (statuses.includes("Unsafe")) return "Unsafe";
  if (statuses.includes("Caution")) return "Caution";
  if (statuses.includes("Safe")) return "Safe";
  return "No data";
}

// GET /api/latest - most recent aggregation for each location + overall status
app.get("/api/latest", async (req, res) => {
  try {
    let latest;
    if (USE_SAMPLE_DATA) {
      latest = LOCATIONS.map((loc) => sampleHistory(loc).at(-1));
    } else {
      // One small query per location; each stays inside one partition (/location)
      latest = await Promise.all(
        LOCATIONS.map(async (loc) => {
          const { resources } = await container.items
            .query({
              query: "SELECT TOP 1 * FROM c WHERE c.location = @loc ORDER BY c.windowEnd DESC",
              parameters: [{ name: "@loc", value: loc }],
            })
            .fetchAll();
          return resources[0] || { location: loc, safetyStatus: "No data" };
        })
      );
    }
    res.json({
      overallStatus: overallStatus(latest.map((d) => d.safetyStatus)),
      locations: latest,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to read latest data" });
  }
});

// GET /api/history?minutes=60 - aggregations from the last N minutes, oldest first
app.get("/api/history", async (req, res) => {
  const minutes = parseInt(req.query.minutes, 10) || 60;
  const since = new Date(Date.now() - minutes * 60 * 1000).toISOString();
  try {
    let docs;
    if (USE_SAMPLE_DATA) {
      docs = LOCATIONS.flatMap(sampleHistory).filter((d) => d.windowEnd >= since);
    } else {
      const { resources } = await container.items
        .query({
          query: "SELECT * FROM c WHERE c.windowEnd >= @since ORDER BY c.windowEnd ASC",
          parameters: [{ name: "@since", value: since }],
        })
        .fetchAll();
      docs = resources;
    }
    // Group by location so the frontend gets one series per location
    const history = {};
    LOCATIONS.forEach((loc) => (history[loc] = docs.filter((d) => d.location === loc)));
    res.json(history);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to read history" });
  }
});

// GET /health - simple check for App Service
app.get("/health", (req, res) => {
  res.json({ status: "ok", dataSource: USE_SAMPLE_DATA ? "sample" : "cosmos" });
});

// ---- Sample data (only used when COSMOS_ENDPOINT is not set) ----
function sampleHistory(location) {
  const base = { "Dow's Lake": [33, -5], "Fifth Avenue": [28, -1.5], NAC: [25, -0.5] }[location];
  const now = Math.floor(Date.now() / 300000) * 300000; // align to 5-minute windows
  return Array.from({ length: 12 }, (_, i) => {
    const ice = +(base[0] + Math.sin(i / 2) * 0.8).toFixed(2);
    const surface = +(base[1] + Math.cos(i / 3) * 0.6).toFixed(2);
    const status =
      ice >= 30 && surface <= -2 ? "Safe" : ice >= 25 && surface <= 0 ? "Caution" : "Unsafe";
    return {
      location,
      windowEnd: new Date(now - (11 - i) * 300000).toISOString(),
      avgIceThickness: ice,
      minIceThickness: +(ice - 0.4).toFixed(2),
      maxIceThickness: +(ice + 0.4).toFixed(2),
      avgSurfaceTemperature: surface,
      minSurfaceTemperature: +(surface - 0.3).toFixed(2),
      maxSurfaceTemperature: +(surface + 0.3).toFixed(2),
      maxSnowAccumulation: +(3 + i * 0.1).toFixed(2),
      avgExternalTemperature: +(base[1] - 4).toFixed(2),
      readingCount: 30,
      safetyStatus: status,
    };
  });
}

app.listen(PORT, () => {
  console.log(`Dashboard running on http://localhost:${PORT} (data: ${USE_SAMPLE_DATA ? "sample" : "Cosmos DB"})`);
});