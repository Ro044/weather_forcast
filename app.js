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

// ── Fetch ────────────────────────────────────────────────────────────────────
async function fetchWeatherData(queryType, queryValue) {
  showLoading();
  try {
    let currentUrl, forecastUrl;

    if (queryType === 'city') {
      currentUrl  = `${BASE_CURRENT}?q=${encodeURIComponent(queryValue)}&appid=${API_KEY}&units=metric`;
      forecastUrl = `${BASE_FORECAST}?q=${encodeURIComponent(queryValue)}&appid=${API_KEY}&units=metric`;
    } else {
      const { lat, lon } = queryValue;
      currentUrl  = `${BASE_CURRENT}?lat=${lat}&lon=${lon}&appid=${API_KEY}&units=metric`;
      forecastUrl = `${BASE_FORECAST}?lat=${lat}&lon=${lon}&appid=${API_KEY}&units=metric`;
    }

    const [currentRes, forecastRes] = await Promise.all([fetch(currentUrl), fetch(forecastUrl)]);

    if (!currentRes.ok) {
      const err = await currentRes.json();
      throw new Error(err.message || 'City not found or API error');
    }
    if (!forecastRes.ok) throw new Error('Forecast data unavailable');

    const currentData  = await currentRes.json();
    const forecastData = await forecastRes.json();

    renderWeatherUI(currentData, forecastData);
  } catch (err) {
    console.error(err);
    showError(err.message || 'Unable to fetch weather. Check city name or network.');
  }
}
