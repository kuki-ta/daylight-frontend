const API_BASE = "http://localhost:8000";
let lastLat = 30.27;
let lastLng = -97.74;

const canvas = document.getElementById("particles");
const ctx = canvas.getContext("2d");

function resizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
resizeCanvas();
window.addEventListener("resize", resizeCanvas);

const SKY_COLORS = {
  "sky-night":   ["rgba(100,108,200,", "rgba(80,88,180,",  "rgba(160,168,255,"],
  "sky-predawn": ["rgba(180,140,240,", "rgba(140,100,200,","rgba(220,180,255,"],
  "sky-sunrise": ["rgba(255,200,100,", "rgba(255,160,80,", "rgba(255,240,180,"],
  "sky-morning": ["rgba(100,180,220,", "rgba(80,160,210,", "rgba(200,230,255,"],
  "sky-golden":  ["rgba(255,200,60,",  "rgba(255,160,60,", "rgba(255,230,130,"],
  "sky-dusk":    ["rgba(255,100,120,", "rgba(210,70,150,", "rgba(255,170,200,"],
};

let currentSkyClass = "sky-morning";

function getSkyClass() {
  return currentSkyClass;
}

class Particle {
  constructor(initial) { this.reset(initial); }
  reset(initial) {
    this.x = Math.random() * canvas.width;
    this.y = initial ? Math.random() * canvas.height : canvas.height + 10;
    this.size = Math.random() * 3 + 1.5;
    this.speed = Math.random() * 0.5 + 0.2;
    this.opacity = Math.random() * 0.5 + 0.2;
    this.drift = (Math.random() - 0.5) * 0.3;
    this.colorIndex = Math.floor(Math.random() * 3);
  }
  update() {
    this.y -= this.speed;
    this.x += this.drift;
    if (this.y < -10) this.reset(false);
  }
  draw() {
    const colors = SKY_COLORS[getSkyClass()];
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
    ctx.fillStyle = colors[this.colorIndex] + this.opacity + ")";
    ctx.fill();
  }
}

const particles = Array.from({ length: 80 }, () => new Particle(true));

function animateParticles() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  particles.forEach(p => { p.update(); p.draw(); });
  requestAnimationFrame(animateParticles);
}
animateParticles();

function minutesToHoursAndMinutes(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}h ${m}m`;
}

function formatTime(isoString, timezone) {
  const date = new Date(isoString);
  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: timezone
  });
}

function setSky(sunriseISO, sunsetISO, goldenHourISO) {
  const now = Date.now();
  const sunrise = new Date(sunriseISO).getTime();
  const sunset = new Date(sunsetISO).getTime();
  const golden = new Date(goldenHourISO).getTime();
  const predawn = sunrise - 60 * 60 * 1000;
  const duskEnd = sunset + 30 * 60 * 1000;
  const sunriseEnd = sunrise + 60 * 60 * 1000;

  let sky;
  if (now < predawn) sky = "night";
  else if (now < sunrise) sky = "predawn";
  else if (now < sunriseEnd) sky = "sunrise";
  else if (now < golden) sky = "morning";
  else if (now < sunset) sky = "golden";
  else if (now < duskEnd) sky = "dusk";
  else sky = "night";

  currentSkyClass = `sky-${sky}`;
  const classes = ["sky-night","sky-predawn","sky-sunrise","sky-morning","sky-golden","sky-dusk"];
  document.body.classList.remove(...classes);
  document.body.classList.add(`sky-${sky}`);

  const sunIcon = document.getElementById("sun-icon");
  if (sky === "night" || sky === "predawn") {
    sunIcon.style.opacity = "0";
  } else {
    sunIcon.style.opacity = "1";
  }
}

function updateUI(data, timezone) {
  if (data.error) {
    document.getElementById("remaining-time").textContent = "—";
    return;
  }

  const remainingEl = document.getElementById("remaining-time");
  const labelEl = document.getElementById("remaining-label");

  if (data.status === "before_sunrise") {
    remainingEl.textContent = minutesToHoursAndMinutes(data.countdown_minutes);
    labelEl.textContent = "until sunrise";
  } else if (data.status === "after_sunset") {
    remainingEl.textContent = "Done";
    labelEl.textContent = "daylight done for today";
  } else {
    remainingEl.textContent = minutesToHoursAndMinutes(data.remaining_minutes);
    labelEl.textContent = "daylight remaining";
  }

  document.getElementById("total-daylight").textContent =
    minutesToHoursAndMinutes(data.total_daylight_minutes);
  document.getElementById("sunrise-time").textContent =
    formatTime(data.sunrise, timezone);
  document.getElementById("sunset-time").textContent =
    formatTime(data.sunset, timezone);
  document.getElementById("golden-hour-time").textContent =
    formatTime(data.golden_hour_start, timezone);
  document.getElementById("progress-bar").style.width =
    data.progress_percent + "%";

  setSky(data.sunrise, data.sunset, data.golden_hour_start);
}

async function fetchDaylight(lat, lng) {
  try {
    const [daylightRes, timezoneRes] = await Promise.all([
      fetch(`${API_BASE}/daylight?lat=${lat}&lng=${lng}`),
      fetch(`${API_BASE}/timezone?lat=${lat}&lng=${lng}`)
    ]);

    const data = await daylightRes.json();
    const tzData = await timezoneRes.json();

    updateUI(data, tzData.timezone);
  } catch (error) {
    document.getElementById("remaining-time").textContent = "error";
    console.error("Failed to fetch daylight data:", error);
  }
}

async function searchCity() {
  const query = document.getElementById("city-input").value.trim();
  if (!query) return;

  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&limit=1`,
      { headers: { "Accept-Language": "en" } }
    );
    const results = await response.json();

    if (results.length === 0) {
      document.getElementById("location-name").textContent = "City not found";
      return;
    }

    const lat = parseFloat(results[0].lat);
    const lng = parseFloat(results[0].lon);
    const name = results[0].display_name.split(",").slice(0, 2).join(",");

    lastLat = lat;
    lastLng = lng;
    document.getElementById("location-name").textContent = name;
    fetchDaylight(lat, lng);
  } catch (error) {
    document.getElementById("location-name").textContent = "Search failed";
    console.error(error);
  }
}

function getLocation() {
  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        lastLat = lat;
        lastLng = lng;
        document.getElementById("location-name").textContent =
          `${lat.toFixed(2)}, ${lng.toFixed(2)}`;
        fetchDaylight(lat, lng);
      },
      () => {
        document.getElementById("location-name").textContent = "Austin, TX";
        fetchDaylight(30.27, -97.74);
      }
    );
  } else {
    fetchDaylight(30.27, -97.74);
  }
}

getLocation();

document.getElementById("search-btn").addEventListener("click", searchCity);
document.getElementById("city-input").addEventListener("keydown", (e) => {
  if (e.key === "Enter") searchCity();
});

setInterval(() => {
  fetchDaylight(lastLat, lastLng);
}, 60000);