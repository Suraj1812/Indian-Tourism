const state = {
  page: 1,
  limit: 24,
  latest: null,
  map: null,
  markers: [],
  suggestionAbort: null,
};

const byId = (id) => document.getElementById(id);
const escapeHtml = (value = "") =>
  value
    .toString()
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

const formatINR = (value = 0) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);

const getFormQuery = () => {
  const form = byId("searchForm");
  return {
    q: byId("queryInput").value.trim(),
    category: form.category.value,
    state: form.state.value,
    hasImage: byId("hasImageInput").checked ? "true" : "",
    sort: form.sort.value,
    page: state.page,
    limit: state.limit,
  };
};

const renderImage = (place) => `
  <div class="place-card-media">
    <img src="${escapeHtml(place.imageUrl)}" alt="${escapeHtml(place.name)}" loading="lazy" />
    <span class="photo-status ${place.hasRealImage ? "is-real" : ""}">
      ${place.hasRealImage ? "real photo" : "finding photo"}
    </span>
  </div>
`;

const renderCard = (place) => `
  <article class="place-card" data-id="${escapeHtml(place.id)}" data-needs-image="${place.hasRealImage ? "false" : "true"}">
    ${renderImage(place)}
    <div class="place-card-body">
      <p class="place-tag">${escapeHtml(place.category)} · ${escapeHtml(place.state)}</p>
      <h3>${escapeHtml(place.name)}</h3>
      <p>${escapeHtml(place.description || place.type || "Tourism place in India")}</p>
      <div class="place-meta">
        <span>${escapeHtml(place.bestSeason || "Year round")}</span>
        <span>${Number(place.days || 2)} days</span>
        <span>${formatINR(place.budget || 0)}</span>
      </div>
      <div class="card-footer-actions">
        <button class="btn btn-sm btn-dark open-place" type="button" data-id="${escapeHtml(place.id)}">
          View
        </button>
        ${
          place.hasRealImage
            ? `<a class="btn btn-sm btn-outline-dark" href="${escapeHtml(place.sourceUrl)}" target="_blank" rel="noreferrer">Source</a>`
            : `<button class="btn btn-sm btn-outline-dark enrich-image" type="button" data-id="${escapeHtml(place.id)}">Find photo</button>`
        }
      </div>
    </div>
  </article>
`;

const renderResults = (payload) => {
  const grid = byId("resultsGrid");
  const title = byId("resultsTitle");
  const status = byId("pageStatus");
  const prev = byId("prevPage");
  const next = byId("nextPage");

  state.latest = payload;
  title.textContent = `${payload.total.toLocaleString("en-IN")} places found`;
  grid.innerHTML = payload.results.length
    ? payload.results.map(renderCard).join("")
    : `<div class="simple-panel"><p>No places matched this search.</p></div>`;
  status.textContent = `Page ${payload.page} of ${payload.pages}`;
  prev.disabled = payload.page <= 1;
  next.disabled = payload.page >= payload.pages;
  updateMap(payload.results);
  enrichVisibleImages(payload.results);
};

const searchPlaces = async () => {
  const query = getFormQuery();
  const params = new URLSearchParams(query);
  const response = await fetch(`/api/search?${params.toString()}`);
  if (!response.ok) throw new Error("Search failed");
  renderResults(await response.json());
};

const enrichImage = async (id) => {
  const response = await fetch(`/api/places/${encodeURIComponent(id)}/enrich-image`, {
    method: "POST",
  });
  if (!response.ok) return null;
  return response.json();
};

const updateCardImage = (place) => {
  if (!place?.hasRealImage) return;
  const card = document.querySelector(`.place-card[data-id="${CSS.escape(place.id)}"]`);
  if (!card) return;
  const image = card.querySelector("img");
  const status = card.querySelector(".photo-status");
  const action = card.querySelector(".enrich-image");
  if (image) image.src = place.imageUrl;
  if (status) {
    status.textContent = "verified";
    status.classList.add("is-real");
  }
  if (action) {
    const source = place.imageSource || place.sourceUrl;
    action.outerHTML = source
      ? `<a class="btn btn-sm btn-outline-dark" href="${escapeHtml(source)}" target="_blank" rel="noreferrer">Image</a>`
      : "";
  }
  card.dataset.needsImage = "false";
};

const enrichVisibleImages = (places) => {
  const missing = places.filter((place) => !place.hasRealImage).slice(0, 6);
  for (const place of missing) {
    enrichImage(place.id)
      .then(updateCardImage)
      .catch(() => {});
  }
};

const initMap = () => {
  if (!window.L || state.map) return;
  state.map = L.map("map", {
    scrollWheelZoom: false,
  }).setView([22.9734, 78.6569], 5);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 18,
    attribution: "&copy; OpenStreetMap contributors",
  }).addTo(state.map);
};

const updateMap = (places) => {
  initMap();
  if (!state.map) return;
  for (const marker of state.markers) marker.remove();
  state.markers = [];

  const bounds = [];
  for (const place of places.slice(0, 60)) {
    if (!Number.isFinite(place.latitude) || !Number.isFinite(place.longitude)) continue;
    const marker = L.marker([place.latitude, place.longitude])
      .addTo(state.map)
      .bindPopup(`<strong>${escapeHtml(place.name)}</strong><br>${escapeHtml(place.state)}`);
    state.markers.push(marker);
    bounds.push([place.latitude, place.longitude]);
  }

  if (bounds.length) {
    state.map.fitBounds(bounds, { padding: [28, 28], maxZoom: 9 });
  }
};

const openPlace = async (id) => {
  const response = await fetch(`/api/places/${encodeURIComponent(id)}`);
  if (!response.ok) return;
  const place = await response.json();
  const modalContent = byId("placeModalContent");
  modalContent.innerHTML = `
    <button type="button" class="btn-close modal-close-button" data-bs-dismiss="modal" aria-label="Close"></button>
    <div class="place-modal-layout">
      <img src="${escapeHtml(place.imageUrl)}" alt="${escapeHtml(place.name)}" />
      <div class="place-modal-copy">
        <p class="place-tag">${escapeHtml(place.category)} · ${escapeHtml(place.state)}</p>
        <h2 id="placeModalTitle">${escapeHtml(place.name)}</h2>
        <p>${escapeHtml(place.detail || place.description || "No detailed notes saved yet.")}</p>
        <div class="place-meta">
          <span>${escapeHtml(place.type || "place")}</span>
          <span>${escapeHtml(place.bestSeason || "Year round")}</span>
          <span>${Number(place.days || 2)} days</span>
          <span>${formatINR(place.budget || 0)}</span>
        </div>
        <div class="d-flex flex-wrap gap-2">
          ${
            place.sourceUrl
              ? `<a class="btn btn-dark" href="${escapeHtml(place.sourceUrl)}" target="_blank" rel="noreferrer">Source</a>`
              : ""
          }
          ${
            place.imageSource
              ? `<a class="btn btn-outline-dark" href="${escapeHtml(place.imageSource)}" target="_blank" rel="noreferrer">Image</a>`
              : `<button class="btn btn-outline-dark enrich-modal-image" type="button" data-id="${escapeHtml(place.id)}">Find image</button>`
          }
        </div>
      </div>
    </div>
  `;
  bootstrap.Modal.getOrCreateInstance(byId("placeModal")).show();
};

const renderSuggestions = (box, results) => {
  if (!results.length) {
    box.classList.remove("is-open");
    box.innerHTML = "";
    return;
  }
  box.innerHTML = results
    .map(
      (place) => `
        <button class="suggestion-item" type="button" data-value="${escapeHtml(place.name)}">
          <img src="${escapeHtml(place.imageUrl)}" alt="" />
          <span>
            <strong>${escapeHtml(place.name)}</strong>
            <small>${escapeHtml(place.category)} · ${escapeHtml(place.state)}</small>
          </span>
        </button>
      `,
    )
    .join("");
  box.classList.add("is-open");
};

const setupSuggestions = (input, box) => {
  let timer;
  const load = () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const q = input.value.trim();
      if (state.suggestionAbort) state.suggestionAbort.abort();
      state.suggestionAbort = new AbortController();
      const params = new URLSearchParams({ q, limit: "8" });
      try {
        const response = await fetch(`/api/suggest?${params.toString()}`, {
          signal: state.suggestionAbort.signal,
        });
        if (!response.ok) return;
        const payload = await response.json();
        renderSuggestions(box, payload.results);
      } catch {
        box.classList.remove("is-open");
      }
    }, 160);
  };

  input.addEventListener("input", load);
  input.addEventListener("focus", load);
  box.addEventListener("click", (event) => {
    const item = event.target.closest(".suggestion-item");
    if (!item) return;
    input.value = item.dataset.value;
    byId("queryInput").value = item.dataset.value;
    byId("heroSearchInput").value = item.dataset.value;
    box.classList.remove("is-open");
    state.page = 1;
    document.querySelector("#search").scrollIntoView({ behavior: "smooth" });
    searchPlaces().catch(() => {});
  });
};

const formToObject = (form) => Object.fromEntries(new FormData(form).entries());

const postJson = async (url, payload) => {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(payload.adminKey ? { "x-admin-key": payload.adminKey } : {}),
    },
    body: JSON.stringify(payload),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = body.issues?.map((issue) => `${issue.path}: ${issue.message}`).join(", ");
    throw new Error(message || body.message || body.error || "Request failed");
  }
  return body;
};

const setStatus = (id, message, ok = true) => {
  const node = byId(id);
  node.textContent = message;
  node.className = `form-status ${ok ? "status-ok" : "status-error"}`;
};

const setupForms = () => {
  byId("heroSearchForm").addEventListener("submit", (event) => {
    event.preventDefault();
    byId("queryInput").value = byId("heroSearchInput").value.trim();
    state.page = 1;
    document.querySelector("#search").scrollIntoView({ behavior: "smooth" });
    searchPlaces().catch(() => {});
  });

  document.querySelectorAll("[data-search]").forEach((button) => {
    button.addEventListener("click", () => {
      byId("queryInput").value = button.dataset.search;
      byId("heroSearchInput").value = button.dataset.search;
      state.page = 1;
      document.querySelector("#search").scrollIntoView({ behavior: "smooth" });
      searchPlaces().catch(() => {});
    });
  });

  byId("searchForm").addEventListener("submit", (event) => {
    event.preventDefault();
    state.page = 1;
    searchPlaces().catch(() => {});
  });

  for (const id of ["categoryInput", "stateInput", "sortInput", "hasImageInput"]) {
    byId(id).addEventListener("change", () => {
      state.page = 1;
      searchPlaces().catch(() => {});
    });
  }

  let searchTimer;
  byId("queryInput").addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.page = 1;
      searchPlaces().catch(() => {});
    }, 250);
  });

  byId("prevPage").addEventListener("click", () => {
    if (state.page > 1) {
      state.page -= 1;
      searchPlaces().catch(() => {});
    }
  });

  byId("nextPage").addEventListener("click", () => {
    if (!state.latest || state.page >= state.latest.pages) return;
    state.page += 1;
    searchPlaces().catch(() => {});
  });

  byId("resultsGrid").addEventListener("click", (event) => {
    const button = event.target.closest(".open-place");
    if (button) openPlace(button.dataset.id);
    const imageButton = event.target.closest(".enrich-image");
    if (imageButton) {
      imageButton.textContent = "Finding...";
      enrichImage(imageButton.dataset.id).then(updateCardImage).catch(() => {
        imageButton.textContent = "Try again";
      });
    }
  });

  byId("placeModalContent").addEventListener("click", (event) => {
    const button = event.target.closest(".enrich-modal-image");
    if (!button) return;
    button.textContent = "Finding...";
    enrichImage(button.dataset.id)
      .then((place) => {
        if (!place?.hasRealImage) {
          button.textContent = "No image found";
          return;
        }
        const modalImage = byId("placeModalContent").querySelector(".place-modal-layout img");
        if (modalImage) modalImage.src = place.imageUrl;
        button.outerHTML = `<a class="btn btn-outline-dark" href="${escapeHtml(place.imageSource)}" target="_blank" rel="noreferrer">Image</a>`;
        updateCardImage(place);
      })
      .catch(() => {
        button.textContent = "Try again";
      });
  });

  document.querySelectorAll(".quick-open").forEach((button) => {
    button.addEventListener("click", () => openPlace(button.dataset.id));
  });

  byId("savePlaceForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.checkValidity()) {
      form.classList.add("was-validated");
      return;
    }
    try {
      const payload = formToObject(form);
      await postJson("/api/places", payload);
      setStatus("saveStatus", "Saved. Search index refreshed.");
      form.reset();
      form.classList.remove("was-validated");
      state.page = 1;
      await searchPlaces();
    } catch (error) {
      setStatus("saveStatus", error.message, false);
    }
  });

  byId("scrapeForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.checkValidity()) {
      form.classList.add("was-validated");
      return;
    }
    try {
      const payload = formToObject(form);
      await postJson("/api/scrape/wikipedia", payload);
      setStatus("scrapeStatus", "Scraped and saved.");
      form.reset();
      form.classList.remove("was-validated");
      state.page = 1;
      await searchPlaces();
    } catch (error) {
      setStatus("scrapeStatus", error.message, false);
    }
  });
};

document.addEventListener("DOMContentLoaded", () => {
  setupForms();
  setupSuggestions(byId("heroSearchInput"), byId("heroSuggestions"));
  setupSuggestions(byId("queryInput"), byId("searchSuggestions"));
  initMap();
  searchPlaces().catch(() => {
    byId("resultsGrid").innerHTML = `<div class="simple-panel"><p>Search failed to load.</p></div>`;
  });
});
