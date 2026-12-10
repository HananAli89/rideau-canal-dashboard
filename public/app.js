// Rideau Canal Skateway - Dashboard frontend
// Fetches data from the backend API and refreshes every 30 seconds.

(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const REFRESH_MS = 30000;
  const COLORS = { "Dow's Lake": "#7cc4e4", "Fifth Avenue": "#b9b9ed", NAC: "#e79ac1" };

  // Escape text before putting it into HTML
  const escape = (value) =>
    String(value).replace(/[&<>"']/g, (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  // Chart.js defaults to match the dark theme
  Chart.defaults.color = "#93aab6";
  Chart.defaults.borderColor = "#283a46";

  let iceChart;
  let tempChart;

  const fmt = (v, unit) => (v === undefined || v === null ? "—" : `${v} ${unit}`);

  // Build one location card from its latest aggregation
  function renderCard(doc) {
    const status = doc.safetyStatus || "No data";
    const statusClass = { Safe: "safe", Caution: "caution", Unsafe: "unsafe" }[status] || "neutral";
    const time = doc.windowEnd ? new Date(doc.windowEnd).toLocaleTimeString() : "—";

    return `
      <article class="panel">
        <div class="panel-heading">
          <div>
            <p class="eyebrow">LOCATION</p>
            <h2>${escape(doc.location)}</h2>
          </div>
          <span class="pill ${statusClass}">${escape(status.toUpperCase())}</span>
        </div>
        <dl class="metrics">
          <div><dt>Ice thickness (avg)</dt><dd>${fmt(doc.avgIceThickness, "cm")}
            <small>min ${fmt(doc.minIceThickness, "cm")} · max ${fmt(doc.maxIceThickness, "cm")}</small></dd></div>
          <div><dt>Surface temp (avg)</dt><dd>${fmt(doc.avgSurfaceTemperature, "°C")}
            <small>min ${fmt(doc.minSurfaceTemperature, "°C")} · max ${fmt(doc.maxSurfaceTemperature, "°C")}</small></dd></div>
          <div><dt>Snow accumulation (max)</dt><dd>${fmt(doc.maxSnowAccumulation, "cm")}</dd></div>
          <div><dt>External temp (avg)</dt><dd>${fmt(doc.avgExternalTemperature, "°C")}</dd></div>
        </dl>
        <p class="window-note">Window ending ${escape(time)} · ${doc.readingCount ?? 0} readings</p>
      </article>`;
  }

  // Turn the history response into one chart dataset per location
  function buildDatasets(history, field) {
    return Object.entries(history).map(([location, docs]) => ({
      label: location,
      data: docs.map((d) => ({
        x: new Date(d.windowEnd).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        y: d[field],
      })),
      borderColor: COLORS[location],
      backgroundColor: COLORS[location],
      tension: 0.3,
    }));
  }

  function drawChart(existing, canvasId, datasets) {
    if (existing) {
      existing.data.datasets = datasets; // update in place instead of redrawing
      existing.update();
      return existing;
    }
    return new Chart($(canvasId), { type: "line", data: { datasets }, options: { responsive: true } });
  }

  async function refresh() {
    try {
      const [latestRes, historyRes] = await Promise.all([
        fetch("/api/latest"),
        fetch("/api/history?minutes=60"),
      ]);
      if (!latestRes.ok || !historyRes.ok) throw new Error("API request failed");
      const latest = await latestRes.json();
      const history = await historyRes.json();

      // Overall status pill
      const overall = $("overall-status");
      const overallClass = { Safe: "safe", Caution: "caution", Unsafe: "unsafe" }[latest.overallStatus] || "neutral";
      overall.textContent = latest.overallStatus.toUpperCase();
      overall.className = `pill ${overallClass}`;

      // Location cards
      $("cards").innerHTML = latest.locations.map(renderCard).join("");

      // Charts
      iceChart = drawChart(iceChart, "ice-chart", buildDatasets(history, "avgIceThickness"));
      tempChart = drawChart(tempChart, "temp-chart", buildDatasets(history, "avgSurfaceTemperature"));

      $("last-updated").textContent = `Last updated ${new Date().toLocaleTimeString()}`;
      $("stale-message").hidden = true;
    } catch (err) {
      console.error("Refresh failed:", err);
      $("stale-message").hidden = false; // keep showing the last data, but warn it may be old
    }
  }

  refresh();
  setInterval(refresh, REFRESH_MS);
})();