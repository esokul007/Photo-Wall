const config = window.PARTY_CONFIG;

document.getElementById("partyTitle").textContent = config.partyTitle;

const uploadUrl = window.location.origin + "/";
document.getElementById("qrImg").src =
  `https://api.qrserver.com/v1/create-qr-code/?size=260x260&margin=6&data=${encodeURIComponent(uploadUrl)}`;

const pb = new PocketBase(window.location.origin);

const stage = document.getElementById("stage");
const emptyState = document.getElementById("emptyState");
const photoCounter = document.getElementById("photoCounter");

let allPhotos = [];
let priorityQueue = [];
let slideIndex = 0;
let currentTimer = null;

function updateCounter() {
  const count = allPhotos.length;
  photoCounter.textContent = `${count} photo${count === 1 ? "" : "s"}`;
}

function getImageUrl(record) {
  return pb.files.getUrl(record, record.image);
}

function showPhoto(record, isNew = false) {
  emptyState.style.display = "none";

  const existing = stage.querySelector(".polaroid");
  if (existing) {
    existing.classList.add("exit");
    setTimeout(() => existing.remove(), 600);
  }

  const card = document.createElement("div");
  card.className = "polaroid";
  const tilt = (Math.random() * 5 - 2.5).toFixed(2) + "deg";
  card.style.setProperty("--tilt", tilt);

  if (isNew) {
    const badge = document.createElement("div");
    badge.className = "badge-new";
    badge.textContent = "JUST IN!";
    card.appendChild(badge);
  }

  const img = document.createElement("img");
  img.src = getImageUrl(record);
  img.alt = record.caption || "Party photo";
  card.appendChild(img);

  if (record.caption) {
    const cap = document.createElement("div");
    cap.className = "caption";
    cap.textContent = record.caption;
    card.appendChild(cap);
  }

  stage.appendChild(card);
}

function scheduleNext(delayMs) {
  clearTimeout(currentTimer);
  currentTimer = setTimeout(tick, delayMs);
}

function tick() {
  if (priorityQueue.length > 0) {
    const nextNew = priorityQueue.shift();
    showPhoto(nextNew, true);
    scheduleNext(config.newPhotoDurationMs);
  } else if (allPhotos.length > 0) {
    const photo = allPhotos[slideIndex % allPhotos.length];
    slideIndex++;
    showPhoto(photo, false);
    scheduleNext(config.slideshowDurationMs);
  } else {
    scheduleNext(2000);
  }
}

async function init() {
  try {
    allPhotos = await pb.collection(config.collection).getFullList({
      sort: "-created"
    });
    updateCounter();
    tick();
  } catch (err) {
    console.error("Error loading photos:", err);
  }

  pb.collection(config.collection).subscribe("*", (e) => {
    if (e.action === "create") {
      allPhotos.unshift(e.record);
      priorityQueue.push(e.record);
      updateCounter();

      if (allPhotos.length === 1) {
        tick();
      }
    } else if (e.action === "delete") {
      allPhotos = allPhotos.filter((p) => p.id !== e.record.id);
      priorityQueue = priorityQueue.filter((p) => p.id !== e.record.id);
      updateCounter();
    }
  });
}

init();
