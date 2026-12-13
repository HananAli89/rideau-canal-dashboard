# API Documentation

Base URL (Azure): `https://rideau-dashboard-hali27-hbdue9fzbbexcaf6.canadacentral-01.azurewebsites.net`
Base URL (local): `http://localhost:3000`

All endpoints are `GET` requests and return JSON. Data comes from Cosmos DB (`RideauCanalDB` / `SensorAggregations`), or from generated sample data when `COSMOS_ENDPOINT` isn't configured.

---

## GET `/api/latest`

Returns the most recent 5-minute aggregation for each location and the overall system status.

For each location, the server runs a query filtered on the partition key, so each query reads a single partition:

```sql
SELECT TOP 1 * FROM c WHERE c.location = @loc ORDER BY c.windowEnd DESC
```

**Example request**

```bash
curl http://localhost:3000/api/latest
```

**Example response** `200 OK` (shortened to one location)

```json
{
  "overallStatus": "Unsafe",
  "locations": [
    {
      "id": "Fifth Avenue-2026-12-11T02:25:00.0000000Z",
      "location": "Fifth Avenue",
      "windowEnd": "2026-12-11T02:25:00.0000000Z",
      "avgIceThickness": 30.41,
      "minIceThickness": 29.7,
      "maxIceThickness": 31.37,
      "avgSurfaceTemperature": -5.3,
      "minSurfaceTemperature": -5.77,
      "maxSurfaceTemperature": -4.73,
      "maxSnowAccumulation": 3.51,
      "avgExternalTemperature": -1.56,
      "readingCount": 29,
      "safetyStatus": "Safe"
    }
  ]
}
```

Cosmos system properties (`_rid`, `_self`, `_etag`, `_ts`, `_attachments`) are also included in each document.

**Fields**

| Field | Description |
|---|---|
| `overallStatus` | Worst status across locations: `Unsafe` > `Caution` > `Safe`; `No data` if nothing is stored yet |
| `locations[]` | One document per location; a location with no data returns `{ "location": "...", "safetyStatus": "No data" }` |
| `windowEnd` | End time of the 5-minute tumbling window (UTC) |
| `readingCount` | Number of readings in the window (about 30 for a full window: one every 10 s) |

---

## GET `/api/history`

Returns all aggregations from the last N minutes, grouped by location and sorted oldest first. Used for the charts.

**Query parameters**

| Parameter | Type | Default | Description |
|---|---|---|---|
| `minutes` | integer | `60` | How far back to look |

**Example request**

```bash
curl "http://localhost:3000/api/history?minutes=60"
```

**Example response** `200 OK` (shortened)

```json
{
  "Dow's Lake": [
    { "location": "Dow's Lake", "windowEnd": "2026-12-11T02:20:00.0000000Z", "avgIceThickness": 32.73, "avgSurfaceTemperature": -8.47, "safetyStatus": "Safe" },
    { "location": "Dow's Lake", "windowEnd": "2026-12-11T02:25:00.0000000Z", "avgIceThickness": 32.27, "avgSurfaceTemperature": -7.87, "safetyStatus": "Safe" }
  ],
  "Fifth Avenue": [ ],
  "NAC": [ ]
}
```

Each entry is a full aggregation document (same fields as `/api/latest`).

---

## GET `/health`

Simple health check for App Service and debugging.

**Example response** `200 OK`

```json
{ "status": "ok", "dataSource": "cosmos" }
```

`dataSource` is `"sample"` when no Cosmos endpoint is configured.

---

## Errors

If a Cosmos DB query fails, the API returns `500` and logs the error on the server:

```json
{ "error": "Failed to read latest data" }
```

```json
{ "error": "Failed to read history" }
```

The frontend keeps showing the last successful data and displays a warning until the next refresh succeeds.
