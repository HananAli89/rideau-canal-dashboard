# Rideau Canal Dashboard

Real-time web dashboard for the CST8916 final project. It reads the 5-minute aggregations that Azure Stream Analytics writes to Cosmos DB and shows current ice conditions and safety status for three Rideau Canal Skateway locations.

**Live dashboard:** https://rideau-dashboard-hali27-hbdue9fzbbexcaf6.canadacentral-01.azurewebsites.net

Part of the [Rideau Canal Monitoring System](https://github.com/HananAli89/rideau-canal-monitoring).

---

## 1. Overview

**Features**

- One card per location (Dow's Lake, Fifth Avenue, NAC) showing the latest 5-minute window: average, minimum and maximum ice thickness and surface temperature, maximum snow accumulation, average external temperature and reading count
- Safety status badges (Safe / Caution / Unsafe)
- Overall system status, which takes the worst status across all locations
- Line charts of average ice thickness and surface temperature for the last hour
- Automatic refresh every 30 seconds, with a "last updated" time and a warning if a refresh fails

**Technologies:** Node.js, [Express](https://expressjs.com/), [`@azure/cosmos`](https://www.npmjs.com/package/@azure/cosmos), [`dotenv`](https://www.npmjs.com/package/dotenv), HTML/CSS/JavaScript, [Chart.js](https://www.chartjs.org/docs/latest/) (loaded from a CDN). Hosted on Azure App Service (Linux, Free F1) and deployed with GitHub Actions.

## 2. Prerequisites

- Node.js 18 or later (the App Service runs Node 22 LTS)
- An Azure Cosmos DB for NoSQL account with database `RideauCanalDB` and container `SensorAggregations` (partition key `/location`), filled by the Stream Analytics job
- Optional: no Azure is needed to try the UI. Without Cosmos settings, the server runs in **sample mode** with generated data.

## 3. Installation

```powershell
git clone https://github.com/HananAli89/rideau-canal-dashboard.git
cd rideau-canal-dashboard
npm install
```

## 4. Configuration

Copy `.env.example` to `.env` and fill in the values from **Cosmos DB → Settings → Keys**:

| Variable | Description |
|---|---|
| `COSMOS_ENDPOINT` | Account URI, e.g. `https://<account>.documents.azure.com:443/` |
| `COSMOS_KEY` | Primary key |
| `COSMOS_DATABASE` | `RideauCanalDB` |
| `COSMOS_CONTAINER` | `SensorAggregations` |
| `PORT` | Local port (default `3000`). Don't set this on App Service; it provides its own. |

`.env` is excluded by `.gitignore`. If `COSMOS_ENDPOINT` is not set, the server starts in sample mode.

Run locally:

```powershell
npm start
```

The startup line shows the data source: `Dashboard running on http://localhost:3000 (data: Cosmos DB)` or `(data: sample)`. Open http://localhost:3000.

## 5. API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/latest` | Most recent aggregation for each location, plus the overall status |
| GET | `/api/history?minutes=60` | Aggregations from the last N minutes (default 60), grouped by location, oldest first |
| GET | `/health` | Health check; reports whether the data source is Cosmos DB or sample data |

Example request:

```bash
curl https://rideau-dashboard-hali27-hbdue9fzbbexcaf6.canadacentral-01.azurewebsites.net/api/latest
```

Full request and response examples: [`docs/api-documentation.md`](docs/api-documentation.md).

## 6. Deployment to Azure App Service

1. **Create the web app:** Create a resource → Web App
   - Publish: **Code** · Runtime stack: **Node 22 LTS** · OS: **Linux**
   - Region: Canada Central · Pricing plan: **Free F1**
   - Leave continuous deployment off during creation
2. **Add the app settings:** Web App → Settings → **Environment variables** → add `COSMOS_ENDPOINT`, `COSMOS_KEY`, `COSMOS_DATABASE` and `COSMOS_CONTAINER` → **Apply** → **Confirm**. The keys stay out of GitHub; App Service passes them to the app as environment variables.
3. **Connect GitHub:** Web App → Deployment → **Deployment Center**
   - Source: **GitHub** · Organization: `HananAli89` · Repository: `rideau-canal-dashboard` · Branch: `main`
   - Authentication type: **User-assigned identity**
   - **Save**. Azure commits a workflow file (`.github/workflows/main_rideau-dashboard-hali27.yml`) and GitHub Actions builds and deploys the app (about 3–5 minutes).
4. **Verify:** open the app's default domain and check `/health` returns `"dataSource":"cosmos"`.

App Service runs `npm start`, which starts `server.js` (set in `package.json`). Because the workflow file is committed by Azure, run `git pull` before pushing local changes.

## 7. Dashboard Features

**Real-time updates:** `public/app.js` calls `/api/latest` and `/api/history` together and re-renders the page; `setInterval` repeats this every 30 seconds. New 5-minute windows appear within about a minute of the window closing in Stream Analytics. If a request fails, the last data stays on screen and a warning is shown until the next successful refresh.

**Charts and visualisations:** two Chart.js line charts (average ice thickness in cm, average surface temperature in °C) with one line per location. Charts are created once and updated in place on later refreshes, so they don't flicker.

**Safety status indicators:** each card has a badge showing the status calculated in Stream Analytics:

| Status | Rule |
|---|---|
| Safe | Ice ≥ 30 cm **and** surface ≤ −2 °C |
| Caution | Ice ≥ 25 cm **and** surface ≤ 0 °C |
| Unsafe | All other conditions |

Badges use both colour and text, so the status isn't conveyed by colour alone. The overall status in the header shows the worst status across the three locations; for skater safety, one unsafe section is enough to flag the system.

## 8. Troubleshooting

| Problem | Fix |
|---|---|
| Dashboard shows sample data locally | The server didn't load `.env`: it was started before `.env` was saved, `.env` is in the wrong folder, or a variable name is misspelled. Stop the server and run `npm start` again; the startup line should say `Cosmos DB`. |
| Deployed site shows sample data | The App Service environment variables are missing or weren't applied. Add them and restart the app. |
| Cards show "No data" | No documents yet: check that the Stream Analytics job is **Running** and the simulator is sending. The first window appears about 5–6 minutes after starting. |
| Charts have only one or two points | Normal after a fresh start; one point is added per location every 5 minutes. |
| `npm install` fails with `EPERM` | The repository is in a OneDrive folder that is syncing `node_modules`. Pause OneDrive and run it again. |
| `git push` rejected | Azure committed the deployment workflow to `main`. Run `git pull`, then push. |
