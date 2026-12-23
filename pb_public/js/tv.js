const config = window.PARTY_CONFIG;

const BOARD_SETTINGS = {
  maxVisibleCards: 12,       // Max cards shown on the board at once
  maxOverlapRatio: 0.3,      // Replace a card if overlap exceeds threshold
  cycleIntervalMs: 5500,     // How often an off-board photo cycles in (when pool > visible)
  spotlightDurationMs: 7000  // How long a newly arrived photo stays centered + "NEW!"
};

document.getElementById("partyTitle").textContent = config.partyTitle;

const uploadUrl = window.location.origin + "/";
document.getElementById("qrImg").src =
  `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=6&data=${encodeURIComponent(uploadUrl)}`;

const pb = new PocketBase(window.location.origin);

const board = document.getElementById("board");
const emptyState = document.getElementById("emptyState");
const photoCounter = document.getElementById("photoCounter");

const CARD_W = 260;
const CARD_H = 280;

let photoPool = [];            // All photos (newest first)
let activeCards = [];          // [{ id, record, element, x, y, rot }]
let zCounter = 10;
let cycleIndex = 0;

function updateCounter() {
  const n = photoPool.length;
  photoCounter.textContent = `${n} photo${n === 1 ? "" : "s"}`;
}

function getImageUrl(record) {
  return pb.files.getUrl(record, record.image);
}

function getCardRect(x, y, margin = 16) {
  return {
    left: x - margin,
    right: x + CARD_W + margin,
    top: y - margin,
    bottom: y + CARD_H + margin
  };
}

function calcOverlapArea(a, b) {
  const dx = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const dy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  if (dx <= 0 || dy <= 0) return 0;
  return dx * dy;
}

// Finds a fresh spot on the board and reports how much it overlaps existing cards
function findBoardSpot(excludeCardId = null) {
  const minX = 36;
  const maxX = Math.max(minX + 40, window.innerWidth - CARD_W - 36);

  const minY = 96;
  const maxY = Math.max(minY + 40, window.innerHeight - CARD_H - 36);

  // Keep clear of bottom-right QR widget
  const qrLeft = window.innerWidth - 190;
  const qrTop = window.innerHeight - 195;

  const existingRects = activeCards
    .filter((c) => c.id !== excludeCardId)
    .map((c) => getCardRect(c.x, c.y, 14));

  const cardArea = CARD_W * CARD_H;
  let best = null;
  let lowestRatio = Infinity;

  for (let i = 0; i < 90; i++) {
    const x = minX + Math.random() * (maxX - minX);
    const y = minY + Math.random() * (maxY - minY);

    if (x + CARD_W + 14 > qrLeft && y + CARD_H + 14 > qrTop) continue;

    const candidateRect = getCardRect(x, y, 14);
    let maxSingleOverlap = 0;
    let totalOverlap = 0;

    for (const rect of existingRects) {
      const area = calcOverlapArea(candidateRect, rect);
      totalOverlap += area;
      if (area > maxSingleOverlap) maxSingleOverlap = area;
    }

    const ratio = maxSingleOverlap / cardArea;

    if (totalOverlap === 0) {
      best = { x, y, overlapRatio: 0 };
      lowestRatio = 0;
      break;
    }

    if (ratio < lowestRatio) {
      lowestRatio = ratio;
      best = { x, y, overlapRatio: ratio };
    }
  }

  const chosen = best || { x: minX, y: minY, overlapRatio: 1 };
  const rot = (Math.random() * 12 - 6).toFixed(2) + "deg";

  return {
    x: Math.round(chosen.x),
    y: Math.round(chosen.y),
    rot,
    overlapRatio: chosen.overlapRatio
  };
}

function buildCardElement(record, spot, { isNew = false, spotlight = false } = {}) {
  const card = document.createElement("article");
  card.className = "pin-card";
  card.dataset.id = record.id;

  zCounter += 1;
  card.style.zIndex = zCounter;
  card.style.setProperty("--x", `${spot.x}px`);
  card.style.setProperty("--y", `${spot.y}px`);
  card.style.setProperty("--rot", spot.rot);
  card.style.setProperty("--scale", "1");

  if (isNew) {
    const badge = document.createElement("div");
    badge.className = "badge-new";
    badge.textContent = "NEW!";
    card.appendChild(badge);
  }

  const img = document.createElement("img");
  img.src = getImageUrl(record);
  img.alt = record.caption || "Party photo";
  card.appendChild(img);

  if (record.caption) {
    const caption = document.createElement("div");
    caption.className = "pin-caption";
    caption.textContent = record.caption;
    card.appendChild(caption);
  }

  if (spotlight) {
    card.classList.add("spotlight");

    setTimeout(() => {
      card.classList.remove("spotlight");
      zCounter += 1;
      card.style.zIndex = zCounter;
      const badge = card.querySelector(".badge-new");
      if (badge) badge.remove();
    }, BOARD_SETTINGS.spotlightDurationMs);
  }

  return card;
}

function removeCardEntry(cardEntry) {
  activeCards = activeCards.filter((c) => c.id !== cardEntry.id);
  cardEntry.element.classList.add("fading");
  setTimeout(() => cardEntry.element.remove(), 550);
}

// Places a photo onto the board; if there is too much overlap or maxVisibleCards is reached,
// it replaces an existing card on screen using a newly found spot.
function placeOrReplaceCard(record, { isNew = false, spotlight = false } = {}) {
  emptyState.style.display = "none";

  // If already visible, move it to a fresh spot
  const existingEntry = activeCards.find((c) => c.id === record.id);
  if (existingEntry) {
    const freshSpot = findBoardSpot(record.id);
    existingEntry.x = freshSpot.x;
    existingEntry.y = freshSpot.y;
    existingEntry.rot = freshSpot.rot;
    zCounter += 1;
    existingEntry.element.style.zIndex = zCounter;
    existingEntry.element.style.setProperty("--x", `${freshSpot.x}px`);
    existingEntry.element.style.setProperty("--y", `${freshSpot.y}px`);
    existingEntry.element.style.setProperty("--rot", freshSpot.rot);
    return;
  }

  let spot = findBoardSpot();
  const atCapacity = activeCards.length >= BOARD_SETTINGS.maxVisibleCards;
  const tooMuchOverlap =
    activeCards.length > 0 && spot.overlapRatio > BOARD_SETTINGS.maxOverlapRatio;

  if (atCapacity || tooMuchOverlap) {
    // Replace the oldest visible card, then re-evaluate a fresh spot
    const cardToReplace = activeCards[0];
    removeCardEntry(cardToReplace);
    spot = findBoardSpot();
  }

  const element = buildCardElement(record, spot, { isNew, spotlight });
  board.appendChild(element);

  activeCards.push({
    id: record.id,
    record,
    element,
    x: spot.x,
    y: spot.y,
    rot: spot.rot
  });
}

// Cycles in a photo that isn't currently on screen to replace one that is
function cycleOffBoardPhoto() {
  if (photoPool.length <= activeCards.length || activeCards.length === 0) return;

  const visibleIds = new Set(activeCards.map((c) => c.id));
  const offBoardPhotos = photoPool.filter((p) => !visibleIds.has(p.id));
  if (offBoardPhotos.length === 0) return;

  const nextPhoto = offBoardPhotos[cycleIndex % offBoardPhotos.length];
  cycleIndex += 1;

  // Remove oldest card and place the off-board photo into a new spot
  const cardToReplace = activeCards[0];
  removeCardEntry(cardToReplace);

  const spot = findBoardSpot();
  const element = buildCardElement(nextPhoto, spot, { isNew: false, spotlight: false });
  board.appendChild(element);

  activeCards.push({
    id: nextPhoto.id,
    record: nextPhoto,
    element,
    x: spot.x,
    y: spot.y,
    rot: spot.rot
  });
}

async function init() {
  try {
    photoPool = await pb.collection(config.collection).getFullList({
      sort: "-created"
    });
    updateCounter();

    // Load initial board from oldest to newest up to maxVisibleCards
    const initialBatch = [...photoPool].slice(0, BOARD_SETTINGS.maxVisibleCards).reverse();
    for (const record of initialBatch) {
      placeOrReplaceCard(record, { isNew: false, spotlight: false });
    }
  } catch (err) {
    console.error("Failed to load photos:", err);
  }

  try {
    await pb.collection(config.collection).subscribe("*", (e) => {
      if (e.action === "create") {
        photoPool.unshift(e.record);
        updateCounter();
        placeOrReplaceCard(e.record, { isNew: true, spotlight: true });
      } else if (e.action === "delete") {
        photoPool = photoPool.filter((p) => p.id !== e.record.id);
        updateCounter();
        const existing = activeCards.find((c) => c.id === e.record.id);
        if (existing) removeCardEntry(existing);
        if (activeCards.length === 0 && photoPool.length === 0) {
          emptyState.style.display = "block";
        }
      }
    });
  } catch (err) {
    console.error("Realtime error:", err);
  }

  setInterval(cycleOffBoardPhoto, BOARD_SETTINGS.cycleIntervalMs);
}

init();
