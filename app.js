/**
 * SkyVision — Weather Forecast Application
 *
 * Fetches current weather and a 5-day forecast from OpenWeatherMap,
 * then renders them into #weatherContent. All state (unit preference,
 * recent cities) is kept client-side — no server required.
 *
 * API docs: https://openweathermap.org/api
 */

// ── Configuration ─────────────────────────────────────────────────────────────
const API_KEY       = 'bd5e378503939ddaee76f12ad7a97608';
const BASE_CURRENT  = 'https://api.openweathermap.org/data/2.5/weather';
const BASE_FORECAST = 'https://api.openweathermap.org/data/2.5/forecast';

// localStorage key and cap for the recent-cities list
const STORAGE_KEY = 'skyVisionRecentCities';
const MAX_RECENT  = 6;

// ── Module-level state ────────────────────────────────────────────────────────

// Persists the selected unit across city changes so switching to °F and then
// searching a new city still shows °F without the user having to toggle again.
let currentUnit = 'C';

// Tracks the most recent fetch parameters so the inline-error "Try Again"
// button can replay the exact same query without extra state passing.
let lastQuery = { type: 'city', value: 'New York' };

// ── DOM references ────────────────────────────────────────────────────────────
const weatherContentDiv = document.getElementById('weatherContent');
const cityInput         = document.getElementById('cityInput');
const searchBtn         = document.getElementById('searchBtn');
const locationBtn       = document.getElementById('locationBtn');
const recentDropdown    = document.getElementById('recentDropdown');
const recentList        = document.getElementById('recentList');
const clearAllBtn       = document.getElementById('clearAllBtn');

// ─────────────────────────────────────────────────────────────────────────────
// RECENT CITIES  (localStorage)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Read the stored city list from localStorage.
 * The try/catch guards against JSON.parse failing on corrupted storage data.
 * @returns {string[]} Array of city name strings, most-recent first.
 */
function getRecentCities() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch {
    return [];
  }
}

/**
 * Prepend a city to the recent list, remove any existing duplicate (case-
 * insensitive), and cap the list at MAX_RECENT entries.
 * We save the canonical name returned by the API (e.g. "New York City") rather
 * than the raw user input so the list always looks clean.
 * @param {string} cityName
 */
function saveRecentCity(cityName) {
  const cities = getRecentCities().filter(
    c => c.toLowerCase() !== cityName.toLowerCase()
  );
  cities.unshift(cityName);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(cities.slice(0, MAX_RECENT)));
}

/**
 * Remove a single city from the stored list by name (case-insensitive).
 * @param {string} cityName
 */
function removeRecentCity(cityName) {
  const cities = getRecentCities().filter(
    c => c.toLowerCase() !== cityName.toLowerCase()
  );
  localStorage.setItem(STORAGE_KEY, JSON.stringify(cities));
}

/** Wipe the entire recent-cities list from localStorage. */
function clearAllRecentCities() {
  localStorage.removeItem(STORAGE_KEY);
}

// ─────────────────────────────────────────────────────────────────────────────
// RECENT SEARCHES DROPDOWN
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Build and show the recent-cities dropdown.
 * If filterText is provided, only cities that start with that string are shown
 * (used when the user is mid-typing to act as a lightweight autocomplete).
 * Hides the dropdown automatically when the filtered list is empty.
 * @param {string} [filterText='']
 */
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

  // Attach click handlers after innerHTML is set so the elements exist in DOM
  recentList.querySelectorAll('.recent-item').forEach(item => {
    item.addEventListener('click', (e) => {
      // Guard: don't trigger a search when the remove (✕) button is clicked
      if (e.target.classList.contains('recent-item-remove')) return;
      const city = item.dataset.city;
      cityInput.value = city;
      hideDropdown();
      fetchWeatherData('city', city);
    });
  });

  recentList.querySelectorAll('.recent-item-remove').forEach(btn => {
    btn.addEventListener('click', (e) => {
      // Stop the click from bubbling up to the parent <li> search handler
      e.stopPropagation();
      removeRecentCity(btn.dataset.city);
      renderDropdown(cityInput.value.trim());
    });
  });

  showDropdown();
}

/** Make the dropdown visible by toggling the CSS class. */
function showDropdown() {
  recentDropdown.classList.add('visible');
}

/** Hide the dropdown by removing the visible class. */
function hideDropdown() {
  recentDropdown.classList.remove('visible');
}

// ─────────────────────────────────────────────────────────────────────────────
// WEATHER ALERTS
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Return an alert descriptor object if the temperature crosses a threshold,
 * or null if conditions are normal. Checks are against raw °C from the API
 * so the result is always accurate regardless of which unit the toggle shows.
 *
 * Thresholds:
 *   >= 40°C  → Extreme Heat  (red)
 *   >= 35°C  → Heat Warning  (orange)
 *   <= -10°C → Extreme Cold  (indigo)
 *   <=   0°C → Freezing      (blue)
 *
 * @param {number} tempC  Temperature in Celsius.
 * @returns {{ type: string, icon: string, title: string, message: string }|null}
 */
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

// ─────────────────────────────────────────────────────────────────────────────
// UI HELPERS
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Build the CDN URL for a weather condition icon.
 * Using @2x gives a 100×100 px image which is sharp on retina displays.
 * @param {string} iconCode  e.g. "10d" (day rain)
 * @returns {string}
 */
function getIconUrl(iconCode) {
  return `https://openweathermap.org/img/wn/${iconCode}@2x.png`;
}

/** Replace #weatherContent with a spinner while a fetch is in progress. */
function showLoading() {
  weatherContentDiv.innerHTML = `<div class="loading">🌀 Fetching latest forecast...</div>`;
}

// ─────────────────────────────────────────────────────────────────────────────
// TOAST NOTIFICATION SYSTEM
// ─────────────────────────────────────────────────────────────────────────────

// Maps toast type → display icon and heading shown in the notification.
const TOAST_META = {
  error:   { icon: '❌', title: 'Error' },
  warning: { icon: '⚠️', title: 'Warning' },
  info:    { icon: 'ℹ️',  title: 'Info' },
  success: { icon: '✅', title: 'Success' },
};

/**
 * Create and display a self-dismissing toast notification.
 *
 * The double requestAnimationFrame is intentional: the first rAF fires
 * after the element is appended to the DOM, and the second fires after the
 * browser has painted it (opacity: 0, translateX: 110%). Only then do we
 * add .visible so the CSS transition actually runs. Without the double rAF,
 * the element jumps straight to the visible state with no animation.
 *
 * @param {string} message   User-facing text.
 * @param {'error'|'warning'|'info'|'success'} [type='error']
 * @param {number} [duration=5000]  Auto-dismiss delay in ms.
 */
function showToast(message, type = 'error', duration = 5000) {
  const container = document.getElementById('toastContainer');
  const { icon, title } = TOAST_META[type] || TOAST_META.error;

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  // CSS reads --toast-duration to drive the progress-bar animation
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
  requestAnimationFrame(() => requestAnimationFrame(() => toast.classList.add('visible')));

  const dismiss = () => {
    toast.classList.remove('visible');
    // Remove the element only after the slide-out transition completes
    toast.addEventListener('transitionend', () => toast.remove(), { once: true });
  };

  const timer = setTimeout(dismiss, duration);
  toast.querySelector('.toast-close').addEventListener('click', () => {
    clearTimeout(timer);
    dismiss();
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// ERROR HANDLING
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Map an HTTP status code (or offline state) to a user-friendly message and
 * toast severity. Called before showing any error so all API error text is
 * consistent and lives in one place.
 *
 * @param {number} statusCode   HTTP response status (e.g. 404).
 * @param {string} [rawMessage] Message from the API JSON body (fallback only).
 * @returns {{ msg: string, type: string }}
 */
function getErrorInfo(statusCode, rawMessage = '') {
  if (!navigator.onLine) return {
    msg:  'No internet connection. Please check your network and try again.',
    type: 'warning',
  };

  const MAP = {
    401: { msg: 'Invalid API key. Please check the application configuration.',     type: 'error'   },
    404: { msg: 'City not found. Please check the spelling and try again.',         type: 'warning' },
    429: { msg: 'Too many requests. Please wait a moment before searching again.',  type: 'warning' },
  };

  if (MAP[statusCode]) return MAP[statusCode];

  if (statusCode >= 500) return {
    msg:  'The weather service is temporarily unavailable. Please try again later.',
    type: 'error',
  };

  return { msg: rawMessage || 'Something went wrong. Please try again.', type: 'error' };
}

/**
 * Render a full-panel error state inside #weatherContent with a retry button.
 * Used when a fetch fails and there is no previous weather data to keep
 * visible. The retry button replays lastQuery so no extra state is needed.
 * @param {string} message
 */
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

// ─────────────────────────────────────────────────────────────────────────────
// DATA FETCHING
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Fetch current weather and 5-day forecast in parallel, then hand the data
 * to renderWeatherUI(). Both requests fire at the same time with Promise.all
 * to minimise total wait time.
 *
 * Error strategy:
 *  - Non-OK HTTP responses → getErrorInfo() + showToast() + showInlineError()
 *  - Network failure (fetch throws) → check navigator.onLine for a specific msg
 *  - We never throw from inside the catch so the UI always reaches a stable state.
 *
 * @param {'city'|'coord'} queryType
 * @param {string|{lat:number,lon:number}} queryValue  City name or coordinates.
 * @param {boolean} [saveToRecent=true]  False on default startup and retry.
 */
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
      // .catch(()=>({})) prevents a second exception if the error body isn't JSON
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

    // Save using the API's canonical city name, not the raw user input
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

// ─────────────────────────────────────────────────────────────────────────────
// RENDERING
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Build and inject the full weather UI into #weatherContent.
 * All layout uses CSS class names (no inline styles) so the responsive
 * media queries in input.css can override them at every breakpoint.
 *
 * @param {object} current   Response from /data/2.5/weather
 * @param {object} forecast  Response from /data/2.5/forecast
 */
function renderWeatherUI(current, forecast) {
  // current.timezone is seconds offset from UTC for the queried city.
  // Adding it to a UTC timestamp gives the correct local date/time there,
  // which avoids showing the user's own timezone instead of the city's.
  const timezoneOffset = current.timezone;

  const cityName   = current.name;
  const country    = current.sys.country;
  const temp       = Math.round(current.main.temp);
  const feelsLike  = Math.round(current.main.feels_like);
  const condition  = current.weather[0].description;
  const iconCode   = current.weather[0].icon;
  const humidity   = current.main.humidity;
  // API returns wind speed in m/s; multiply by 3.6 to convert to km/h
  const windKmh    = (current.wind.speed * 3.6).toFixed(1);
  const pressure   = current.main.pressure;
  // API returns visibility in metres; divide by 1000 for km
  const visibility = (current.visibility / 1000).toFixed(1);

  // Construct the local date string using the city's own timezone offset
  const localDateObj  = new Date((current.dt + timezoneOffset) * 1000);
  const formattedDate = localDateObj.toLocaleDateString('en-US', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
  });

  // checkAlert uses raw °C so it's accurate regardless of the displayed unit
  const alert    = checkAlert(temp);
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
          <!--
            data-temp-c / data-feels-c store the raw °C values so the unit
            toggle can convert without making another API call.
          -->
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

  // ── 5-day forecast ────────────────────────────────────────────────────────
  //
  // The /forecast endpoint returns 40 data points at 3-hour intervals over
  // 5 days. We need one representative entry per day. Strategy: group by local
  // date, then pick the slot whose local hour is closest to 13:00 (1 pm).
  // Midday gives the most representative daytime conditions rather than a
  // late-night slot that might be abnormally cold.
  //
  const dailyMap = new Map(); // key: 'YYYY-MM-DD' → { item, diff }

  for (const item of forecast.list) {
    // Convert each slot's UTC timestamp to the city's local time
    const localItem = new Date(item.dt * 1000 + timezoneOffset * 1000);
    const year      = localItem.getUTCFullYear();
    const month     = String(localItem.getUTCMonth() + 1).padStart(2, '0');
    const day       = String(localItem.getUTCDate()).padStart(2, '0');
    const dateKey   = `${year}-${month}-${day}`;
    const diff      = Math.abs(localItem.getUTCHours() - 13);

    if (!dailyMap.has(dateKey) || diff < dailyMap.get(dateKey).diff) {
      dailyMap.set(dateKey, { item, diff });
    }
  }

  // Build today's key in the same timezone so we can exclude it
  const todayLocal = new Date((current.dt + timezoneOffset) * 1000);
  const todayKey   = `${todayLocal.getUTCFullYear()}-${String(todayLocal.getUTCMonth() + 1).padStart(2, '0')}-${String(todayLocal.getUTCDate()).padStart(2, '0')}`;

  const extendedItems = Array.from(dailyMap.entries())
    .filter(([date]) => date !== todayKey) // exclude today (shown in current card)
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
      const fullDate = localDay.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      const dayTemp  = Math.round(item.main.temp);
      const dayDesc  = item.weather[0].description;
      const dayIcon  = item.weather[0].icon;
      const dayWind  = (item.wind.speed * 3.6).toFixed(1); // m/s → km/h
      const dayHumid = item.main.humidity;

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

  // Wire up interactive elements that were just injected into the DOM
  applyUnitToggle();

  const dismissBtn = document.getElementById('dismissAlert');
  if (dismissBtn) {
    dismissBtn.addEventListener('click', () => {
      document.getElementById('weatherAlert').remove();
    });
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// UNIT TOGGLE  (°C / °F)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Wire up the °C/°F toggle buttons after each render and apply the currently
 * remembered unit immediately. Reads raw °C values from data attributes on
 * .temp-block so conversion is instant (no re-fetch needed). Only the current
 * weather temperature and feels-like line change — the 5-day forecast always
 * shows °C as a consistent reference.
 */
function applyUnitToggle() {
  const tempBlock     = document.querySelector('.temp-block');
  const currentTempEl = document.getElementById('currentTemp');
  const feelsLikeEl   = document.getElementById('feelsLikeTemp');
  const btnC          = document.getElementById('btnCelsius');
  const btnF          = document.getElementById('btnFahrenheit');
  if (!tempBlock) return;

  const tempC  = parseFloat(tempBlock.dataset.tempC);
  const feelsC = parseFloat(tempBlock.dataset.feelsC);

  function applyUnit(unit) {
    currentUnit = unit; // persist across city searches
    if (unit === 'C') {
      currentTempEl.textContent = `${Math.round(tempC)}°C`;
      feelsLikeEl.textContent   = `Feels like ${Math.round(feelsC)}°C`;
      btnC.classList.add('active');
      btnF.classList.remove('active');
    } else {
      const tempF  = Math.round(tempC  * 9 / 5 + 32);
      const feelsF = Math.round(feelsC * 9 / 5 + 32);
      currentTempEl.textContent = `${tempF}°F`;
      feelsLikeEl.textContent   = `Feels like ${feelsF}°F`;
      btnF.classList.add('active');
      btnC.classList.remove('active');
    }
  }

  applyUnit(currentUnit); // immediately reflect remembered preference
  btnC.addEventListener('click', () => applyUnit('C'));
  btnF.addEventListener('click', () => applyUnit('F'));
}

// ─────────────────────────────────────────────────────────────────────────────
// GEOLOCATION
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Called when the browser successfully resolves the user's position.
 * The input field is updated to show coordinates so the user can see what was
 * detected (helpful if the result looks unexpected).
 * @param {GeolocationPosition} position
 */
function onLocationSuccess(position) {
  const lat = position.coords.latitude;
  const lon = position.coords.longitude;
  cityInput.value = `Lat:${lat.toFixed(1)} Lon:${lon.toFixed(1)}`;
  fetchWeatherData('coord', { lat, lon });
}

/**
 * Called when geolocation fails. Shows a toast but does NOT wipe the weather
 * content — the user should still be able to see whatever was previously loaded.
 * Uses numeric err.code values instead of err.PERMISSION_DENIED constants
 * because those constants are properties of the error object itself and are
 * safer accessed as plain numbers (1/2/3) per the W3C Geolocation spec.
 * @param {GeolocationPositionError} err
 */
function onLocationError(err) {
  const MESSAGES = {
    1: 'Location access denied. Please allow location permission or search by city name.',
    2: 'Your current location is unavailable. Please search by city name.',
    3: 'Location request timed out. Please search by city name.',
  };
  const msg = MESSAGES[err.code] || 'Unable to retrieve your location. Please search manually.';
  showToast(msg, 'warning');
}

/**
 * Request the user's current location via the Geolocation API.
 * enableHighAccuracy:true gives a GPS fix where available (more accurate than
 * IP-based location). timeout:8000ms prevents an indefinite spinner.
 */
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

// ─────────────────────────────────────────────────────────────────────────────
// SEARCH
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Validate the input and trigger a city search. Re-focuses the input on empty
 * validation so the user can type immediately without clicking again.
 */
function searchCityWeather() {
  const city = cityInput.value.trim();
  if (!city) {
    showToast('Please enter a city name to search.', 'warning', 3000);
    cityInput.focus();
    return;
  }
  fetchWeatherData('city', city);
}

// ─────────────────────────────────────────────────────────────────────────────
// EVENT LISTENERS
// ─────────────────────────────────────────────────────────────────────────────

searchBtn.addEventListener('click', searchCityWeather);
locationBtn.addEventListener('click', getUserLocation);

// Allow submitting the search with the Enter key
cityInput.addEventListener('keypress', (e) => {
  if (e.key === 'Enter') searchCityWeather();
});

// Open recent-searches dropdown when the input gains focus
cityInput.addEventListener('focus', () => {
  renderDropdown(cityInput.value.trim());
});

// Filter the dropdown in real-time as the user types
cityInput.addEventListener('input', () => {
  renderDropdown(cityInput.value.trim());
});

// Close dropdown with the Escape key (accessibility convenience)
cityInput.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') hideDropdown();
});

// Wipe the entire recent-cities list
clearAllBtn.addEventListener('click', () => {
  clearAllRecentCities();
  hideDropdown();
});

// Close dropdown on any click that lands outside the search wrapper
document.addEventListener('click', (e) => {
  if (!e.target.closest('.search-wrapper')) {
    hideDropdown();
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// STARTUP
// ─────────────────────────────────────────────────────────────────────────────

// Load New York on startup so the page is never blank.
// saveToRecent = false so this default city doesn't pollute the recent list —
// only cities the user explicitly searches should appear there.
fetchWeatherData('city', 'New York', false);
