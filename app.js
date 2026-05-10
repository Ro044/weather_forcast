// ── Configuration ──────────────────────────────────────────────────────────
const API_KEY       = 'bd5e378503939ddaee76f12ad7a97608';
const BASE_CURRENT  = 'https://api.openweathermap.org/data/2.5/weather';
const BASE_FORECAST = 'https://api.openweathermap.org/data/2.5/forecast';

// ── DOM refs ────────────────────────────────────────────────────────────────
const weatherContentDiv = document.getElementById('weatherContent');
const cityInput         = document.getElementById('cityInput');
const searchBtn         = document.getElementById('searchBtn');
const locationBtn       = document.getElementById('locationBtn');

// ── Helpers ─────────────────────────────────────────────────────────────────
function getIconUrl(iconCode) {
  return `https://openweathermap.org/img/wn/${iconCode}@2x.png`;
}

function showError(message) {
  weatherContentDiv.innerHTML = `<div class="error-msg">⚠️ ${message}</div>`;
}

function showLoading() {
  weatherContentDiv.innerHTML = `<div class="loading">🌀 Fetching latest forecast...</div>`;
}
