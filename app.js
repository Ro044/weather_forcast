// ── Configuration ──────────────────────────────────────────────────────────
const API_KEY       = 'bd5e378503939ddaee76f12ad7a97608';
const BASE_CURRENT  = 'https://api.openweathermap.org/data/2.5/weather';
const BASE_FORECAST = 'https://api.openweathermap.org/data/2.5/forecast';
const STORAGE_KEY   = 'skyVisionRecentCities';
const MAX_RECENT    = 6;

// ── Unit preference (persists across city searches) ──────────────────────────
let currentUnit = 'C';

// ── Last query (used by inline-error retry button) ────────────────────────────
let lastQuery = { type: 'city', value: 'New York' };

// ── DOM refs ────────────────────────────────────────────────────────────────
const weatherContentDiv = document.getElementById('weatherContent');
const cityInput         = document.getElementById('cityInput');
const searchBtn         = document.getElementById('searchBtn');
const locationBtn       = document.getElementById('locationBtn');
const recentDropdown    = document.getElementById('recentDropdown');
const recentList        = document.getElementById('recentList');
const clearAllBtn       = document.getElementById('clearAllBtn');

// ── localStorage helpers ─────────────────────────────────────────────────────
function getRecentCities() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch {
    return [];
  }
}

function saveRecentCity(cityName) {
  const cities = getRecentCities().filter(
    c => c.toLowerCase() !== cityName.toLowerCase()   // remove duplicate
  );
  cities.unshift(cityName);                           // most recent first
  localStorage.setItem(STORAGE_KEY, JSON.stringify(cities.slice(0, MAX_RECENT)));
}

function removeRecentCity(cityName) {
  const cities = getRecentCities().filter(
    c => c.toLowerCase() !== cityName.toLowerCase()
  );
  localStorage.setItem(STORAGE_KEY, JSON.stringify(cities));
}

function clearAllRecentCities() {
  localStorage.removeItem(STORAGE_KEY);
}

// ── Dropdown UI ──────────────────────────────────────────────────────────────
function renderDropdown(filterText = '') {
  const cities = getRecentCities();

  const filtered = filterText
    ? cities.filter(c => c.toLowerCase().startsWith(filterText.toLowerCase()))
    : cities;

  if (filtered.length === 0) {
    hideDropdown();
    return;
  }

  recentList.innerHTML = filtered.map(city => `
    <li class="recent-item" data-city="${city}">
      <span class="recent-item-icon">📍</span>
      <span class="recent-item-name">${city}</span>
      <button class="recent-item-remove" data-city="${city}" title="Remove">✕</button>
    </li>
  `).join('');

  // City row click → fetch weather
  recentList.querySelectorAll('.recent-item').forEach(item => {
    item.addEventListener('click', (e) => {
      if (e.target.classList.contains('recent-item-remove')) return;
      const city = item.dataset.city;
      cityInput.value = city;
      hideDropdown();
      fetchWeatherData('city', city);
    });
  });

  // Remove button click
  recentList.querySelectorAll('.recent-item-remove').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      removeRecentCity(btn.dataset.city);
      renderDropdown(cityInput.value.trim());
    });
  });

  showDropdown();
}

function showDropdown() {
  recentDropdown.classList.add('visible');
}

function hideDropdown() {
  recentDropdown.classList.remove('visible');
}

// ── Weather alert logic ──────────────────────────────────────────────────────
function checkAlert(tempC) {
  if (tempC >= 40) return {
    type:    'alert-extreme-heat',
    icon:    '🔥',
    title:   'Extreme Heat Alert',
    message: `Temperature is ${tempC}°C. Stay indoors, stay hydrated, and avoid all outdoor activity.`
  };
  if (tempC >= 35) return {
    type:    'alert-heat',
    icon:    '☀️',
    title:   'Heat Warning',
    message: `Temperature is ${tempC}°C. Take precautions outdoors and drink plenty of water.`
  };
  if (tempC <= -10) return {
    type:    'alert-extreme-cold',
    icon:    '🧊',
    title:   'Extreme Cold Alert',
    message: `Temperature is ${tempC}°C. Risk of frostbite. Stay indoors and layer up.`
  };
  if (tempC <= 0) return {
    type:    'alert-cold',
    icon:    '❄️',
    title:   'Freezing Alert',
    message: `Temperature is ${tempC}°C. Below freezing — watch for ice and dress warmly.`
  };
  return null;
}

// ── Helpers ─────────────────────────────────────────────────────────────────
function getIconUrl(iconCode) {
  return `https://openweathermap.org/img/wn/${iconCode}@2x.png`;
}

function showLoading() {
  weatherContentDiv.innerHTML = `<div class="loading">🌀 Fetching latest forecast...</div>`;
}

// ── Toast notification system ────────────────────────────────────────────────
const TOAST_META = {
  error:   { icon: '❌', title: 'Error' },
  warning: { icon: '⚠️', title: 'Warning' },
  info:    { icon: 'ℹ️',  title: 'Info' },
  success: { icon: '✅', title: 'Success' },
};

function showToast(message, type = 'error', duration = 5000) {
  const container = document.getElementById('toastContainer');
  const { icon, title } = TOAST_META[type] || TOAST_META.error;

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.style.setProperty('--toast-duration', `${duration}ms`);
  toast.innerHTML = `
    <span class="toast-icon">${icon}</span>
    <div class="toast-body">
      <strong class="toast-title">${title}</strong>
      <span class="toast-msg">${message}</span>
    </div>
    <button class="toast-close" aria-label="Dismiss">✕</button>
    <div class="toast-progress"></div>`;

  container.appendChild(toast);
  // Double rAF ensures element is painted before transition starts
  requestAnimationFrame(() => requestAnimationFrame(() => toast.classList.add('visible')));

  const dismiss = () => {
    toast.classList.remove('visible');
    toast.addEventListener('transitionend', () => toast.remove(), { once: true });
  };
  const timer = setTimeout(dismiss, duration);
  toast.querySelector('.toast-close').addEventListener('click', () => {
    clearTimeout(timer);
    dismiss();
  });
}

// ── Error categorisation ─────────────────────────────────────────────────────
function getErrorInfo(statusCode, rawMessage = '') {
  if (!navigator.onLine) return {
    msg:  'No internet connection. Please check your network and try again.',
    type: 'warning',
  };
  const MAP = {
    401: { msg: 'Invalid API key. Please check the application configuration.',          type: 'error'   },
    404: { msg: 'City not found. Please check the spelling and try again.',              type: 'warning' },
    429: { msg: 'Too many requests. Please wait a moment before searching again.',       type: 'warning' },
  };
  if (MAP[statusCode]) return MAP[statusCode];
  if (statusCode >= 500) return {
    msg:  'The weather service is temporarily unavailable. Please try again later.',
    type: 'error',
  };
  return { msg: rawMessage || 'Something went wrong. Please try again.', type: 'error' };
}

// ── Inline error (replaces weatherContent when a fetch fails) ────────────────
function showInlineError(message) {
  weatherContentDiv.innerHTML = `
    <div class="inline-error">
      <div class="inline-error-icon">🌧️</div>
      <p class="inline-error-title">Couldn't load weather data</p>
      <p class="inline-error-msg">${message}</p>
      <button class="inline-error-retry" id="retryBtn">🔄 Try Again</button>
    </div>`;

  document.getElementById('retryBtn').addEventListener('click', () => {
    fetchWeatherData(lastQuery.type, lastQuery.value, false);
  });
}

// ── Fetch ────────────────────────────────────────────────────────────────────
async function fetchWeatherData(queryType, queryValue, saveToRecent = true) {
  lastQuery = { type: queryType, value: queryValue };
  showLoading();
  hideDropdown();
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
      const body = await currentRes.json().catch(() => ({}));
      const { msg, type } = getErrorInfo(currentRes.status, body.message);
      showToast(msg, type);
      showInlineError(msg);
      return;
    }
    if (!forecastRes.ok) {
      const { msg, type } = getErrorInfo(forecastRes.status);
      showToast(msg, type);
      showInlineError(msg);
      return;
    }

    const currentData  = await currentRes.json();
    const forecastData = await forecastRes.json();

    if (saveToRecent) saveRecentCity(currentData.name);
    renderWeatherUI(currentData, forecastData);

  } catch (err) {
    console.error(err);
    const msg = !navigator.onLine
      ? 'No internet connection. Please check your network and try again.'
      : 'Unable to reach the weather service. Please try again.';
    showToast(msg, !navigator.onLine ? 'warning' : 'error');
    showInlineError(msg);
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

  const alert = checkAlert(temp);
  const alertHtml = alert ? `
    <div class="weather-alert ${alert.type}" id="weatherAlert">
      <span class="alert-icon">${alert.icon}</span>
      <div class="alert-body">
        <strong class="alert-title">${alert.title}</strong>
        <span class="alert-msg">${alert.message}</span>
      </div>
      <button class="alert-dismiss" id="dismissAlert" title="Dismiss">✕</button>
    </div>` : '';

  const currentHtml = `
    <div class="current-weather">
      <div class="location-row">
        <div class="city-name">${cityName}, ${country}</div>
        <div class="date-badge">${formattedDate}</div>
      </div>
      ${alertHtml}
      <div class="weather-main">
        <div class="temp-section">
          <img class="weather-icon" src="${getIconUrl(iconCode)}" alt="${condition}" />
          <div class="temp-block" data-temp-c="${temp}" data-feels-c="${feelsLike}">
            <div class="temp-row">
              <span class="temperature" id="currentTemp">${temp}°C</span>
              <div class="unit-toggle">
                <button class="unit-btn ${currentUnit === 'C' ? 'active' : ''}" id="btnCelsius">°C</button>
                <button class="unit-btn ${currentUnit === 'F' ? 'active' : ''}" id="btnFahrenheit">°F</button>
              </div>
            </div>
            <div class="feels-like" id="feelsLikeTemp">Feels like ${feelsLike}°C</div>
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

  // ── 5-day forecast ──────────────────────────────────────────────────────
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
      const localDay  = new Date(item.dt * 1000 + timezoneOffset * 1000);
      const weekday   = localDay.toLocaleDateString('en-US', { weekday: 'short' });
      const fullDate  = localDay.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      const dayTemp   = Math.round(item.main.temp);
      const dayDesc   = item.weather[0].description;
      const dayIcon   = item.weather[0].icon;
      const dayWind   = (item.wind.speed * 3.6).toFixed(1);
      const dayHumid  = item.main.humidity;

      forecastCardsHtml += `
        <div class="forecast-card">
          <div class="fc-header">
            <span class="fc-weekday">${weekday}</span>
            <span class="fc-date">${fullDate}</span>
          </div>
          <img class="fc-icon" src="${getIconUrl(dayIcon)}" alt="${dayDesc}" />
          <div class="fc-desc">${dayDesc}</div>
          <div class="fc-divider"></div>
          <div class="fc-stats">
            <div class="fc-stat">
              <span class="fc-stat-icon">🌡️</span>
              <span class="fc-stat-val fc-temp-val">${dayTemp}°C</span>
            </div>
            <div class="fc-stat">
              <span class="fc-stat-icon">💨</span>
              <span class="fc-stat-val">${dayWind} km/h</span>
            </div>
            <div class="fc-stat">
              <span class="fc-stat-icon">💧</span>
              <span class="fc-stat-val">${dayHumid}%</span>
            </div>
          </div>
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
  applyUnitToggle();

  // Wire dismiss button if an alert was rendered
  const dismissBtn = document.getElementById('dismissAlert');
  if (dismissBtn) {
    dismissBtn.addEventListener('click', () => {
      document.getElementById('weatherAlert').remove();
    });
  }
}

// ── Unit toggle ──────────────────────────────────────────────────────────────
function applyUnitToggle() {
  const tempBlock     = document.querySelector('.temp-block');
  const currentTempEl = document.getElementById('currentTemp');
  const feelsLikeEl   = document.getElementById('feelsLikeTemp');
  const btnC          = document.getElementById('btnCelsius');
  const btnF          = document.getElementById('btnFahrenheit');
  if (!tempBlock) return;

  const tempC   = parseFloat(tempBlock.dataset.tempC);
  const feelsC  = parseFloat(tempBlock.dataset.feelsC);

  function applyUnit(unit) {
    currentUnit = unit;
    if (unit === 'C') {
      currentTempEl.textContent  = `${Math.round(tempC)}°C`;
      feelsLikeEl.textContent    = `Feels like ${Math.round(feelsC)}°C`;
      btnC.classList.add('active');
      btnF.classList.remove('active');
    } else {
      const tempF  = Math.round(tempC  * 9 / 5 + 32);
      const feelsF = Math.round(feelsC * 9 / 5 + 32);
      currentTempEl.textContent  = `${tempF}°F`;
      feelsLikeEl.textContent    = `Feels like ${feelsF}°F`;
      btnF.classList.add('active');
      btnC.classList.remove('active');
    }
  }

  // Apply remembered unit immediately after each render
  applyUnit(currentUnit);

  btnC.addEventListener('click', () => applyUnit('C'));
  btnF.addEventListener('click', () => applyUnit('F'));
}

// ── Geolocation ──────────────────────────────────────────────────────────────
function onLocationSuccess(position) {
  const lat = position.coords.latitude;
  const lon = position.coords.longitude;
  cityInput.value = `Lat:${lat.toFixed(1)} Lon:${lon.toFixed(1)}`;
  fetchWeatherData('coord', { lat, lon });
}

function onLocationError(err) {
  const MESSAGES = {
    1: 'Location access denied. Please allow location permission or search by city name.',
    2: 'Your current location is unavailable. Please search by city name.',
    3: 'Location request timed out. Please search by city name.',
  };
  const msg = MESSAGES[err.code] || 'Unable to retrieve your location. Please search manually.';
  // Toast only — keep existing weather data visible in the background
  showToast(msg, 'warning');
}

function getUserLocation() {
  if (!navigator.geolocation) {
    showToast('Geolocation is not supported by your browser. Please search by city name.', 'warning');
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
  if (!city) {
    showToast('Please enter a city name to search.', 'warning', 3000);
    cityInput.focus();
    return;
  }
  fetchWeatherData('city', city);
}

// ── Event listeners ──────────────────────────────────────────────────────────
searchBtn.addEventListener('click', searchCityWeather);
locationBtn.addEventListener('click', getUserLocation);

cityInput.addEventListener('keypress', (e) => {
  if (e.key === 'Enter') searchCityWeather();
});

// Show dropdown on focus if there are stored cities
cityInput.addEventListener('focus', () => {
  renderDropdown(cityInput.value.trim());
});

// Filter dropdown as user types
cityInput.addEventListener('input', () => {
  renderDropdown(cityInput.value.trim());
});

// Close dropdown on Escape key
cityInput.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') hideDropdown();
});

// Clear all button
clearAllBtn.addEventListener('click', () => {
  clearAllRecentCities();
  hideDropdown();
});

// Close dropdown when clicking anywhere outside the search wrapper
document.addEventListener('click', (e) => {
  if (!e.target.closest('.search-wrapper')) {
    hideDropdown();
  }
});

// ── Default load on startup (not saved to recent) ────────────────────────────
fetchWeatherData('city', 'New York', false);
