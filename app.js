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

// ── Render ───────────────────────────────────────────────────────────────────
function renderWeatherUI(current, forecast) {
  const timezoneOffset = current.timezone;

  const cityName   = current.name;
  const country    = current.sys.country;
  const temp       = Math.round(current.main.temp);
  const feelsLike  = Math.round(current.main.feels_like);
  const condition  = current.weather[0].description;
  const iconCode   = current.weather[0].icon;
  const humidity   = current.main.humidity;
  const windKmh    = (current.wind.speed * 3.6).toFixed(1);
  const pressure   = current.main.pressure;
  const visibility = (current.visibility / 1000).toFixed(1);

  const localDateObj  = new Date((current.dt + timezoneOffset) * 1000);
  const formattedDate = localDateObj.toLocaleDateString('en-US', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
  });

  // All layout uses CSS classes — no inline styles — so media queries can override
  const currentHtml = `
    <div class="current-weather">
      <div class="location-row">
        <div class="city-name">${cityName}, ${country}</div>
        <div class="date-badge">${formattedDate}</div>
      </div>
      <div class="weather-main">
        <div class="temp-section">
          <img class="weather-icon" src="${getIconUrl(iconCode)}" alt="${condition}" />
          <div>
            <div class="temperature">${temp}°C</div>
            <div class="feels-like">Feels like ${feelsLike}°C</div>
          </div>
        </div>
        <div class="condition-desc">${condition}</div>
      </div>
      <div class="details-grid">
        <div class="detail-item">
          <span class="detail-label">💧 Humidity</span>
          <span class="detail-value">${humidity}%</span>
        </div>
        <div class="detail-item">
          <span class="detail-label">🌬️ Wind</span>
          <span class="detail-value">${windKmh} km/h</span>
        </div>
        <div class="detail-item">
          <span class="detail-label">🔽 Pressure</span>
          <span class="detail-value">${pressure} hPa</span>
        </div>
        <div class="detail-item">
          <span class="detail-label">👁️ Visibility</span>
          <span class="detail-value">${visibility} km</span>
        </div>
      </div>
    </div>`;

  // ── 5-day forecast: pick midday representative per day ──────────────────
  const dailyMap = new Map();

  for (const item of forecast.list) {
    const localItem = new Date(item.dt * 1000 + timezoneOffset * 1000);
    const year  = localItem.getUTCFullYear();
    const month = String(localItem.getUTCMonth() + 1).padStart(2, '0');
    const day   = String(localItem.getUTCDate()).padStart(2, '0');
    const dateKey = `${year}-${month}-${day}`;
    const diff    = Math.abs(localItem.getUTCHours() - 13);

    if (!dailyMap.has(dateKey) || diff < dailyMap.get(dateKey).diff) {
      dailyMap.set(dateKey, { item, diff });
    }
  }

  const todayLocal = new Date((current.dt + timezoneOffset) * 1000);
  const todayKey   = `${todayLocal.getUTCFullYear()}-${String(todayLocal.getUTCMonth() + 1).padStart(2, '0')}-${String(todayLocal.getUTCDate()).padStart(2, '0')}`;

  const extendedItems = Array.from(dailyMap.entries())
    .filter(([date]) => date !== todayKey)
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(0, 5)
    .map(([, { item }]) => item);

  let forecastCardsHtml = '';
  if (extendedItems.length === 0) {
    forecastCardsHtml = '<p class="no-forecast">Extended forecast not available.</p>';
  } else {
    for (const item of extendedItems) {
      const localDay = new Date(item.dt * 1000 + timezoneOffset * 1000);
      const weekday  = localDay.toLocaleDateString('en-US', { weekday: 'short' });
      const monthDay = localDay.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      const dayTemp  = Math.round(item.main.temp);
      const dayDesc  = item.weather[0].description;
      const dayIcon  = item.weather[0].icon;
      forecastCardsHtml += `
        <div class="forecast-card">
          <div class="forecast-day">${weekday}<br><span class="forecast-date">${monthDay}</span></div>
          <img class="forecast-icon" src="${getIconUrl(dayIcon)}" alt="${dayDesc}" />
          <div class="forecast-temp">${dayTemp}°C</div>
          <div class="forecast-desc">${dayDesc}</div>
        </div>`;
    }
  }

  const extendedHtml = `
    <div class="forecast-section">
      <div class="forecast-title">
        📅 5-Day Extended Forecast <span class="forecast-subtitle">(daily average)</span>
      </div>
      <div class="forecast-cards-wrap">
        ${forecastCardsHtml}
      </div>
    </div>`;

  weatherContentDiv.innerHTML = currentHtml + extendedHtml;
}

// ── Geolocation ──────────────────────────────────────────────────────────────
function onLocationSuccess(position) {
  const lat = position.coords.latitude;
  const lon = position.coords.longitude;
  cityInput.value = `Lat:${lat.toFixed(1)} Lon:${lon.toFixed(1)}`;
  fetchWeatherData('coord', { lat, lon });
}

function onLocationError(err) {
  let msg = 'Unable to retrieve your location. ';
  if (err.code === err.PERMISSION_DENIED)         msg += 'Permission denied.';
  else if (err.code === err.POSITION_UNAVAILABLE) msg += 'Position unavailable.';
  else                                            msg += 'Something went wrong.';
  showError(msg);
  const fallback = cityInput.value.trim() || 'New York';
  fetchWeatherData('city', fallback);
}

function getUserLocation() {
  if (!navigator.geolocation) {
    showError('Geolocation not supported. Please search manually.');
    return;
  }
  showLoading();
  navigator.geolocation.getCurrentPosition(onLocationSuccess, onLocationError, {
    enableHighAccuracy: true,
    timeout: 8000,
  });
}

// ── Search handler ───────────────────────────────────────────────────────────
function searchCityWeather() {
  const city = cityInput.value.trim();
  if (!city) { showError('Please enter a city name.'); return; }
  fetchWeatherData('city', city);
}

// ── Event listeners ──────────────────────────────────────────────────────────
searchBtn.addEventListener('click', searchCityWeather);
locationBtn.addEventListener('click', getUserLocation);
cityInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') searchCityWeather(); });

// ── Default load on startup ──────────────────────────────────────────────────
fetchWeatherData('city', 'New York');
