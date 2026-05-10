# Weather Forecast Application

## Overview

A responsive weather forecast web application built with vanilla JavaScript, HTML, and CSS. It fetches real-time weather data from the OpenWeatherMap API and presents it in a clean, user-friendly interface.

---

## Features

- **Current Weather** — Temperature, humidity, wind speed, pressure, visibility, sunrise/sunset times
- **5-Day Forecast** — Daily weather summary with high/low temperatures and conditions
- **Hourly Forecast** — Hour-by-hour breakdown for the current day
- **Location Search** — Look up any city by name
- **Geolocation** — Detect the user's current location automatically via the browser
- **Unit Toggle** — Switch between Celsius and Fahrenheit
- **Weather Icons** — Visual icons that match current conditions (sunny, cloudy, rain, etc.)
- **Responsive Design** — Works on desktop, tablet, and mobile

---

## Tech Stack

| Layer      | Technology                        |
|------------|-----------------------------------|
| Markup     | HTML5                             |
| Styling    | CSS3 (Flexbox, Grid, animations)  |
| Logic      | Vanilla JavaScript (ES6+)         |
| Weather API| OpenWeatherMap (free tier)        |
| Icons      | Font Awesome 6                    |

---

## Project Structure

```
weather_forcast/
├── index.html       # App shell and layout
├── style.css        # All styling and responsive rules
├── app.js           # API calls, DOM manipulation, state logic
└── README.md        # This file
```

---

## API Used

**OpenWeatherMap** — https://openweathermap.org/api

Endpoints consumed:
- `GET /weather` — Current weather by city name or coordinates
- `GET /forecast` — 5-day / 3-hour forecast data

A free API key is required. Sign up at https://openweathermap.org/api to get one.

---

## How to Run

1. Clone or download this repository.
2. Open `app.js` and replace `YOUR_API_KEY` with your OpenWeatherMap API key.
3. Open `index.html` in any modern browser — no build step or server required.

---

## What the App Does (User Flow)

1. User opens the app → sees a search bar.
2. User types a city name and hits Search **or** clicks the Location button.
3. App calls the OpenWeatherMap API and displays:
   - Current conditions (temperature, weather description, icon)
   - Detail grid (humidity, wind, pressure, visibility, sunrise, sunset)
   - 5-day forecast cards
   - Hourly forecast strip for today
4. User can toggle between °C and °F at any time without a new API call.
5. Errors (invalid city, no network, denied geolocation) are shown inline with a friendly message.

---

## Planned Enhancements (Out of Scope for v1)

- Search history / recent cities
- Dark / light theme toggle
- Weather map overlay
- Air quality index (AQI)
- Push notifications for severe weather

