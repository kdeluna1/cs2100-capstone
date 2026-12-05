const API_KEY = "53632f7030cac32ed1df9f8a19010344";
const BASE_URL = "https://api.openweathermap.org/data/2.5/forecast";
const STORAGE_KEY = "horizonSavedCities";
const UNIT_STORAGE_KEY = "horizonSelectedUnit";

class WeatherDataModel {
  constructor(rawApiResponse) {
    this.city = rawApiResponse.city.name;
    this.country = rawApiResponse.city.country;
    this.forecast = this.cleanForecastList(rawApiResponse.list);
  }

  cleanForecastList(listArray) {
    return listArray.map(item => {
      return {
        timestamp: item.dt,
        formattedTime: new Date(item.dt * 1000).toLocaleString(),
        feelsLike: Math.round(item.main.feels_like),
        temperature: Math.round(item.main.temp),
        tempMin: Math.round(item.main.temp_min),
        tempMax: Math.round(item.main.temp_max),
        humidity: item.main.humidity,
        windSpeed: Math.round(item.wind.speed),
        windDeg: item.wind.deg,
        condition: item.weather[0].description,
        iconCode: item.weather[0].icon
      };
    });
  }
}

const elements = {
  cityForm: document.querySelector("#city-form"),
  cityInput: document.querySelector("#city-input"),
  cityError: document.querySelector("#city-error"),
  status: document.querySelector("#status-message"),
  cityName: document.querySelector("#detail-city-name"),
  temperature: document.querySelector("#detail-temp"),
  condition: document.querySelector("#detail-condition"),
  feelsLike: document.querySelector("#detail-feels-like"),
  humidityWind: document.querySelector("#detail-humidity-wind"),
  forecastList: document.querySelector("#forecast-list"),
  resultsCount: document.querySelector("#results-count"),
  filterForm: document.querySelector("#filter-form"),
  conditionFilter: document.querySelector("#condition-filter"),
  conditionError: document.querySelector("#condition-error"),
  minTemp: document.querySelector("#min-temp"),
  minError: document.querySelector("#min-error"),
  maxTemp: document.querySelector("#max-temp"),
  maxError: document.querySelector("#max-error"),
  sortOrder: document.querySelector("#sort-order"),
  clearFilters: document.querySelector("#clear-filters"),
  saveButton: document.querySelector("#save-button"),
  imperialButton: document.querySelector("#unit-imperial"),
  metricButton: document.querySelector("#unit-metric"),
  hourlyCanvas: document.querySelector("#hourlyChart"),
  dailyCanvas: document.querySelector("#dailyChart"),
  savedCitiesList: document.querySelector("#saved-cities-list"),
  savedCitiesCount: document.querySelector("#saved-cities-count"),
  clearSavedButton: document.querySelector("#clear-saved-cities"),
  addForm: document.querySelector("#add-form"),
  addInput: document.querySelector("#add-input"),
  addError: document.querySelector("#add-error"),
  addButton: document.querySelector("#add-button"),
  savedStatus: document.querySelector("#saved-status-message")
};

let weatherData = null;
let hourlyChart = null;
let dailyChart = null;
let savedCities = loadSavedCities();
let selectedUnit = loadSelectedUnit();

function loadSelectedUnit() {
  const savedUnit = localStorage.getItem(UNIT_STORAGE_KEY);
  return savedUnit === "imperial" ? "imperial" : "metric";
}

function persistSelectedUnit(unit) {
  localStorage.setItem(UNIT_STORAGE_KEY, unit);
}

function getUnitSymbols() {
  return selectedUnit === "imperial"
    ? { temp: "°F", speed: "mph" }
    : { temp: "°C", speed: "m/s" };
}

function getWindDirection(deg) {
  if (deg === undefined || deg === null) {
    return "";
  }
  const directions = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return directions[Math.round(deg / 45) % 8];
}

function formatCondition(condition) {
  return condition.replace(/\b\w/g, char => char.toUpperCase());
}

function convertTemp(value, fromUnit, toUnit) {
  if (fromUnit === toUnit) return value;
  return toUnit === "metric"
    ? Math.round(((value - 32) * 5) / 9)
    : Math.round((value * 9) / 5 + 32);
}

function convertWindSpeed(value, fromUnit, toUnit) {
  if (fromUnit === toUnit) return value;
  return toUnit === "metric"
    ? Math.round(value * 0.44704)
    : Math.round(value / 0.44704);
}

function createEmptyMessage(text) {
  const message = document.createElement("p");
  message.className = "empty-state";
  message.textContent = text;
  return message;
}

async function fetchWeather(city) {
  const url = `${BASE_URL}?q=${encodeURIComponent(city)}&units=${selectedUnit}&appid=${API_KEY}`;
  const response = await fetch(url);

  if (!response.ok) {
    if (response.status === 404) {
      throw new Error(`City "${city}" not found. Check the spelling and try again.`);
    }
    throw new Error(`Unable to fetch weather data (Status: ${response.status}).`);
  }

  const rawData = await response.json();
  return new WeatherDataModel(rawData);
}

function renderSelectedCity(model) {
  if (!elements.cityName || !elements.temperature) {
    return;
  }
  const current = model.forecast[0];
  const units = getUnitSymbols();
  const windDir = getWindDirection(current.windDeg);

  elements.cityName.textContent = `${model.city.toUpperCase()}, ${model.country.toUpperCase()}`;
  elements.temperature.textContent = `${current.temperature}${units.temp}`;
  elements.condition.textContent = current.condition.replace(/\b\w/g, char => char.toUpperCase());
  elements.feelsLike.textContent = `Feels Like ${current.feelsLike}${units.temp}`;
  elements.humidityWind.textContent = `Humidity ${current.humidity}% | Wind ${current.windSpeed} ${units.speed} ${windDir}`.trim();
  updateSaveButtonState();
}

function renderCharts(model = weatherData) {
  if (!model || typeof Chart === "undefined") {
    return;
  }

  const units = getUnitSymbols();

  const upcoming = model.forecast.slice(0, 8);
  const hourlyLabels = upcoming.map(item =>
    new Date(item.timestamp * 1000).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
  );
  const hourlyTemps = upcoming.map(item => item.temperature);

  const dailyMap = new Map();
  model.forecast.forEach(item => {
    const date = new Date(item.timestamp * 1000).toLocaleDateString([], {
      weekday: "short",
      month: "short",
      day: "numeric"
    });
    if (!dailyMap.has(date)) {
      dailyMap.set(date, { min: item.tempMin, max: item.tempMax });
    } else {
      const currDay = dailyMap.get(date);
      currDay.min = Math.min(currDay.min, item.tempMin);
      currDay.max = Math.max(currDay.max, item.tempMax);
    }
  });

  const dailyLabels = Array.from(dailyMap.keys()).slice(0, 5);
  const dailyHighs = dailyLabels.map(day => dailyMap.get(day).max);
  const dailyLows = dailyLabels.map(day => dailyMap.get(day).min);

  if (hourlyChart) {
    hourlyChart.destroy();
  }

  if (dailyChart) {
    dailyChart.destroy();
  }

  if (elements.hourlyCanvas) {
    hourlyChart = new Chart(elements.hourlyCanvas, {
      type: "line",
      data: {
        labels: hourlyLabels,
        datasets: [
          {
            label: `Temperature (${units.temp})`,
            data: hourlyTemps,
            borderColor: "#818cf8",
            backgroundColor: "rgba(129, 140, 248, 0.2)",
            borderWidth: 2,
            tension: 0.35,
            fill: true,
            pointBackgroundColor: "#f8fafc",
            pointRadius: 4
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            labels: { color: "#f8fafc" }
          }
        },
        scales: {
          x: {
            ticks: { color: "#cbd5e1" },
            grid: { color: "rgba(148, 163, 184, 0.15)" }
          },
          y: {
            ticks: {
              color: "#cbd5e1",
              callback: value => `${value}${units.temp}`
            },
            grid: { color: "rgba(148, 163, 184, 0.15)" }
          }
        }
      }
    });
  }

  if (elements.dailyCanvas) {
    dailyChart = new Chart(elements.dailyCanvas, {
      type: "bar",
      data: {
        labels: dailyLabels,
        datasets: [
          {
            label: `High (${units.temp})`,
            data: dailyHighs,
            backgroundColor: "#818cf8",
            borderRadius: 6
          },
          {
            label: `Low (${units.temp})`,
            data: dailyLows,
            backgroundColor: "#475569",
            borderRadius: 6
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            labels: { color: "#f8fafc" }
          }
        },
        scales: {
          x: {
            ticks: { color: "#cbd5e1" },
            grid: { display: false }
          },
          y: {
            ticks: {
              color: "#cbd5e1",
              callback: value => `${value}${units.temp}`
            },
            grid: { color: "rgba(148, 163, 184, 0.15)" }
          }
        }
      }
    });
  }
}

async function executePipeline(city) {
  if (!elements.cityName && !elements.forecastList) {
    return;
  }

  if (elements.status) {
    elements.status.textContent = `Loading forecast for ${city}…`;
  }
  if (elements.cityError) {
    elements.cityError.textContent = "";
  }

  try {
    weatherData = await fetchWeather(city);
    renderSelectedCity(weatherData);
    renderForecastCards(weatherData.forecast);
    renderCharts(weatherData);
    if (elements.status) {
      elements.status.textContent = `Showing forecast for ${weatherData.city}, ${weatherData.country}.`;
    }
  } catch (error) {
    if (elements.status) {
      elements.status.textContent = error.message;
    }
    if (elements.resultsCount) {
      elements.resultsCount.textContent = "0 forecast intervals";
    }
  }
}

if (elements.cityForm) {
  elements.cityForm.addEventListener("submit", event => {
    event.preventDefault();
    const query = elements.cityInput.value.trim();
    if (!query) {
      elements.cityError.textContent = "Please enter a city name.";
      elements.cityInput.focus();
      return;
    }
    executePipeline(query);
  });
}


function updateUnitButtons() {
  if (!elements.imperialButton || !elements.metricButton) {
    return;
  }
  const unit = selectedUnit === "imperial";
  elements.imperialButton.classList.toggle("active", unit);
  elements.metricButton.classList.toggle("active", !unit);
  elements.imperialButton.setAttribute("aria-pressed", String(unit));
  elements.metricButton.setAttribute("aria-pressed", String(!unit));
  document.querySelectorAll(".unit-label").forEach(label => {
    label.textContent = getUnitSymbols().temp;
  });
}

if (elements.imperialButton) {
  elements.imperialButton.addEventListener("click", async () => {
    if (selectedUnit === "imperial") {
      return;
    }
    selectedUnit = "imperial";
    persistSelectedUnit(selectedUnit);
    updateUnitButtons();
    renderSavedCities();
    if (weatherData) await executePipeline(weatherData.city);
  });
}

if (elements.metricButton) {
  elements.metricButton.addEventListener("click", async () => {
    if (selectedUnit === "metric") {
      return;
    }
    selectedUnit = "metric";
    persistSelectedUnit(selectedUnit);
    updateUnitButtons();
    renderSavedCities();
    if (weatherData) {
      await executePipeline(weatherData.city);
    }
  });
}


function renderForecastCards(forecastItems = weatherData ? weatherData.forecast : []) {
  if (!elements.forecastList) {
    return;
  }
  if (!weatherData) {
    elements.forecastList.replaceChildren(createEmptyMessage("Your forecast cards will load here."));
    if (elements.resultsCount) {
      elements.resultsCount.textContent = "Forecast entries will appear here.";
    }
    return;
  }

  const units = getUnitSymbols();
  const fragment = document.createDocumentFragment();

  if (forecastItems.length === 0) {
    fragment.append(createEmptyMessage("No forecast intervals available."));
  } else {
    forecastItems.forEach(item => {
      const card = document.createElement("article");
      card.className = "forecast-card";

      const time = document.createElement("p");
      time.className = "forecast-date";
      time.textContent = item.formattedTime;

      const icon = document.createElement("img");
      icon.src = `https://openweathermap.org/img/wn/${item.iconCode}@2x.png`;
      icon.alt = item.condition;
      icon.width = 64;
      icon.height = 64;

      const temp = document.createElement("p");
      temp.className = "forecast-card-temp";
      temp.textContent = `${item.temperature}${units.temp}`;

      const condition = document.createElement("p");
      condition.className = "forecast-condition";
      condition.textContent = formatCondition(item.condition);

      const meta = document.createElement("p");
      meta.className = "forecast-meta";
      meta.textContent = `Low ${item.tempMin}${units.temp} · High ${item.tempMax}${units.temp} · Humidity ${item.humidity}%`;

      card.append(time, icon, temp, condition, meta);
      fragment.append(card);
    });
  }

  elements.forecastList.replaceChildren(fragment);
  if (elements.resultsCount) {
    elements.resultsCount.textContent = `Showing ${forecastItems.length} of ${weatherData.forecast.length} forecast intervals`;
  }
}

function validateFilters() {
  let isValid = true;
  if (!elements.conditionFilter || !elements.minTemp || !elements.maxTemp) {
    return true;
  }
  const conditionText = elements.conditionFilter.value.trim();
  const minText = elements.minTemp.value.trim();
  const maxText = elements.maxTemp.value.trim();

  if (conditionText.length > 40) {
    elements.conditionError.textContent = "Condition filter must be 40 characters or fewer.";
    isValid = false;
  }

  const minNum = minText === "" ? null : Number(minText);
  const maxNum = maxText === "" ? null : Number(maxText);

  if (minText !== "" && Number.isNaN(minNum)) {
    elements.minError.textContent = "Enter a valid minimum temperature.";
    isValid = false;
  }

  if (maxText !== "" && Number.isNaN(maxNum)) {
    elements.maxError.textContent = "Enter a valid maximum temperature.";
    isValid = false;
  }

  if (isValid && minNum !== null && maxNum !== null && minNum > maxNum) {
    elements.maxError.textContent = "Maximum temperature must be at least the minimum temperature.";
    isValid = false;
  }

  return isValid;
}

function sortForecasts(items = weatherData ? weatherData.forecast : []) {
  if (!weatherData) {
    return;
  }

  const sortMode = elements.sortOrder.value;
  return [...items].sort((a, b) => {
    if (sortMode === "temp-asc") {
      return a.temperature - b.temperature;
    }
    if (sortMode === "temp-desc") {
      return b.temperature - a.temperature;
    }
    return a.timestamp - b.timestamp;
  });
}

function filterForecasts() {
  if (!weatherData) {
    return;
  }

  const conditionQuery = elements.conditionFilter.value.trim().toLowerCase();
  const minText = elements.minTemp.value.trim();
  const maxText = elements.maxTemp.value.trim();
  const minNum = minText === "" ? null : Number(minText);
  const maxNum = maxText === "" ? null : Number(maxText);

  const filtered = weatherData.forecast.filter(item => {
    const matchesCondition = !conditionQuery || item.condition.toLowerCase().includes(conditionQuery);
    const matchesMin = minNum === null || Number.isNaN(minNum) || item.temperature >= minNum;
    const matchesMax = maxNum === null || Number.isNaN(maxNum) || item.temperature <= maxNum;
    return matchesCondition && matchesMin && matchesMax;
  });

  return filtered;

}

function applyFiltersAndSort() {
  if (!weatherData) {
    renderForecastCards([]);
    return;
  }

  const filtered = filterForecasts();
  const sorted = sortForecasts(filtered);
  renderForecastCards(sorted);
}

if (elements.filterForm) {
  elements.filterForm.addEventListener("submit", event => {
    event.preventDefault();
    if (!validateFilters()) {
      return;
    }

    elements.minError.textContent = "";
    elements.maxError.textContent = "";
    elements.conditionError.textContent = "";

    applyFiltersAndSort();
  });

  elements.clearFilters.addEventListener("click", () => {
    elements.filterForm.reset();
    applyFiltersAndSort();
  });

  elements.sortOrder.addEventListener("change", () => {
    applyFiltersAndSort();
  });
}

function loadSavedCities() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistSavedCities() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(savedCities));
}

function getCityKey(city, country = "") {
  return `${city.trim().toLowerCase()}|${country.trim().toLowerCase()}`;
}

function saveWeatherModelToStorage(model) {
  const current = model.forecast[0];
  const units = getUnitSymbols();
  const entry = {
    city: model.city,
    country: model.country,
    temperature: current.temperature,
    unit: selectedUnit,
    condition: formatCondition(current.condition),
    humidity: current.humidity,
    windSpeed: current.windSpeed,
    windUnit: units.speed,
    windDir: getWindDirection(current.windDeg),
    iconCode: current.iconCode,
    savedAt: new Date().toLocaleString()
  };

  const key = getCityKey(model.city, model.country);
  const existingIndex = savedCities.findIndex(item => getCityKey(item.city, item.country) === key);

  if (existingIndex >= 0) {
    savedCities[existingIndex] = entry;
  } else {
    savedCities.unshift(entry);
  }

  persistSavedCities();
  updateSaveButtonState();
  return entry;
}

function renderSavedCities() {
  if (!elements.savedCitiesList) return;

  if (elements.savedCitiesCount) {
    const count = savedCities.length;
    elements.savedCitiesCount.textContent = `${count} ${count === 1 ? "city" : "cities"} saved`;
  }

  if (savedCities.length === 0) {
    elements.savedCitiesList.replaceChildren(
      createEmptyMessage("No saved cities yet. Search a city on Home or add one above.")
    );
    return;
  }

  const fragment = document.createDocumentFragment();
  const units = getUnitSymbols();

  savedCities.forEach(item => {
    const sourceUnit = item.unit || "imperial";
    const displayTemp = convertTemp(item.temperature, sourceUnit, selectedUnit);
    const displayWind = convertWindSpeed(item.windSpeed, sourceUnit, selectedUnit);

    const card = document.createElement("article");
    card.className = "forecast-card saved-city-card";

    const header = document.createElement("div");
    header.className = "saved-card-header";

    const title = document.createElement("h3");
    title.className = "saved-city-name";
    title.textContent = `${item.city}, ${item.country}`;

    const icon = document.createElement("img");
    icon.src = `https://openweathermap.org/img/wn/${item.iconCode}@2x.png`;
    icon.alt = item.condition;
    icon.width = 48;
    icon.height = 48;

    const temp = document.createElement("p");
    temp.className = "forecast-card-temp";
    temp.textContent = `${displayTemp}${units.temp}`;

    const condition = document.createElement("p");
    condition.className = "forecast-condition";
    condition.textContent = item.condition;

    const meta = document.createElement("p");
    meta.className = "forecast-meta";
    meta.textContent = `Humidity ${item.humidity}% · Wind ${displayWind} ${units.speed} ${item.windDir || ""}`.trim();

    const updated = document.createElement("p");
    updated.className = "saved-timestamp";
    updated.textContent = `Saved: ${item.savedAt}`;

    const actions = document.createElement("div");
    actions.className = "saved-card-actions";

    const viewLink = document.createElement("a");
    viewLink.className = "btn-primary saved-action-btn";
    viewLink.href = `index.html?city=${encodeURIComponent(item.city)}`;
    viewLink.textContent = "DETAILS VIEW";

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "btn-unit saved-action-btn";
    removeBtn.textContent = "REMOVE";
    removeBtn.addEventListener("click", () => {
      removeSavedCity(item.city, item.country);
    });

    header.append(title, icon);
    actions.append(viewLink, removeBtn);
    card.append(header, temp, condition, meta, updated, actions);
    fragment.append(card);
  });

  elements.savedCitiesList.replaceChildren(fragment);
}

function isCitySaved(city, country = "") {
  const targetKey = getCityKey(city, country);
  return savedCities.some(item =>
    country
      ? getCityKey(item.city, item.country) === targetKey
      : item.city.toLowerCase() === city.trim().toLowerCase()
  );
}

function updateSaveButtonState() {
  if (!elements.saveButton) return;
  if (!weatherData) {
    elements.saveButton.textContent = "SAVE";
    elements.saveButton.disabled = true;
    return;
  }

  elements.saveButton.disabled = false;
  const alreadySaved = isCitySaved(weatherData.city, weatherData.country);
  elements.saveButton.textContent = alreadySaved ? "SAVED" : "SAVE";
  elements.saveButton.classList.toggle("saved", alreadySaved);
}

function removeSavedCity(city, country) {
  const key = getCityKey(city, country);
  savedCities = savedCities.filter(item => getCityKey(item.city, item.country) !== key);
  persistSavedCities();
  renderSavedCities();
  updateSaveButtonState();
}

if (elements.addForm) {
  elements.addForm.addEventListener("submit", async event => {
    event.preventDefault();
    const cityQuery = elements.addInput.value.trim();
    elements.addError.textContent = "";

    if (!cityQuery) {
      elements.addError.textContent = "Please enter a city name to add.";
      elements.addInput.focus();
      return;
    }

    if (elements.savedStatus) {
      elements.savedStatus.textContent = `Fetching and saving ${cityQuery}…`;
    }

    try {
      const model = await fetchWeather(cityQuery);
      const alreadyExists = isCitySaved(model.city, model.country);
      const saved = saveWeatherModelToStorage(model);
      renderSavedCities();
      elements.addInput.value = "";
      if (elements.savedStatus) {
        elements.savedStatus.textContent = alreadyExists
          ? `${saved.city}, ${saved.country} has already been saved.`
          : `Saved ${saved.city}, ${saved.country} to Saved Cities.`;
      }
    } catch (error) {
      elements.addError.textContent = error.message;
      if (elements.savedStatus) {
        elements.savedStatus.textContent = "Unable to add city.";
      }
    }
  });
}

if (elements.saveButton) {
  elements.saveButton.addEventListener("click", () => {
    if (!weatherData) return;
    const alreadyExists = isCitySaved(weatherData.city, weatherData.country);
    const saved = saveWeatherModelToStorage(weatherData);
    if (elements.status) {
      elements.status.textContent = alreadyExists
        ? `${saved.city}, ${saved.country} has already been saved.`
        : `Saved ${saved.city}, ${saved.country} to Saved Cities.`;
    }
  });
}

if (elements.clearSavedButton) {
  elements.clearSavedButton.addEventListener("click", () => {
    savedCities = [];
    persistSavedCities();
    renderSavedCities();
    updateSaveButtonState();
    if (elements.savedStatus) {
      elements.savedStatus.textContent = "Cleared all saved cities.";
    }
  });
}

if (elements.cityName || elements.forecastList) {
  const params = new URLSearchParams(window.location.search);
  const initialCity = params.get("city")?.trim() || "Atlanta";
  executePipeline(initialCity);
}

if (elements.savedCitiesList) {
  renderSavedCities();
}

updateUnitButtons();