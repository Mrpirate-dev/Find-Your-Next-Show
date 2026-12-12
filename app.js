const searchUrl = "https://api.tvmaze.com/search/shows?q=";
const showUrl = "https://api.tvmaze.com/shows/";
const storageKey = "savedTasteList";
const bookmarkKey = "savedBookmarks";
const lastShowKey = "lastOpenedShow";
const openShowKey = "openShowOnHome";
const customShows = [
  {
    id: "go-aceto",
    name: "Go Aceto",
    category: "racing",
    genres: ["Racing"],
    summary: "A racing show.",
    image: { medium: "images/forza-drift.jpg" },
    featured: true
  },
  {
    id: "drift-comodo",
    name: "Drift Comodo",
    category: "racing",
    genres: ["Racing"],
    summary: "A racing show.",
    image: { medium: "images/forza-drift.jpg" },
    featured: true
  },
  {
    id: "get-in-cs",
    name: "Get in CS",
    category: "shooters",
    genres: ["Shooter"],
    summary: "A shooter show.",
    image: { medium: "images/counter-strike-2-match.jpg" },
    featured: true
  },
  {
    id: "shoot-till-escape",
    name: "Shoot Till Escape",
    category: "shooters",
    genres: ["Shooter"],
    summary: "A shooter show.",
    image: { medium: "images/counter-strike-2-match.jpg" },
    featured: true
  }
];
const categoryIcons = {
  racing: "fa-solid fa-flag-checkered",
  shooters: "fa-solid fa-crosshairs"
};
const chartColors = {
  bar: "#76866c",
  highlight: "#c27e59",
  text: "#242923"
};

let lastQuery = "";
let selectedShow = null;
let tasteList = loadList(storageKey);
let bookmarks = loadList(bookmarkKey);
let lastShow = loadLastShow();
let bookmarkFilter = "All";

// Elements (a page only has the elements it uses)
const bookmarkCount = document.querySelector("#bookmarkCount");

const searchForm = document.querySelector("#searchForm");
const searchInput = document.querySelector("#showSearch");
const searchStatus = document.querySelector("#searchStatus");
const resultsSection = document.querySelector("#resultsSection");
const resultsList = document.querySelector("#resultsList");
const categoryPanels = document.querySelectorAll(".category-panel");
const featuredPicks = document.querySelectorAll(".featured-picks");
const startMessage = document.querySelector("#startMessage");
const showPanel = document.querySelector("#showPanel");
const showImage = document.querySelector("#showImage");
const showTitle = document.querySelector("#showTitle");
const showMeta = document.querySelector("#showMeta");
const showGenres = document.querySelector("#showGenres");
const showSummary = document.querySelector("#showSummary");
const tasteButton = document.querySelector("#tasteButton");
const bookmarkButton = document.querySelector("#bookmarkButton");
const matchProgress = document.querySelector("#matchProgress");
const matchBar = document.querySelector("#matchBar");
const matchText = document.querySelector("#matchText");
const episodeSummary = document.querySelector("#episodeSummary");
const episodeStatus = document.querySelector("#episodeStatus");
const episodeAccordion = document.querySelector("#episodeAccordion");

const tasteChart = document.querySelector("#tasteChart");
const chartNote = document.querySelector("#chartNote");
const tasteSummary = document.querySelector("#tasteSummary");
const savedList = document.querySelector("#savedList");

const bookmarkList = document.querySelector("#bookmarkList");
const bookmarkEmpty = document.querySelector("#bookmarkEmpty");
const bookmarkFilterBox = document.querySelector("#bookmarkFilterBox");
const bookmarkFilters = document.querySelector("#bookmarkFilters");
const bookmarkSummary = document.querySelector("#bookmarkSummary");

function buildElement(tag, className, text) {
  const element = document.createElement(tag);

  if (className) {
    element.className = className;
  }

  if (text !== undefined) {
    element.textContent = text;
  }

  return element;
}

function buildIcon(iconClass) {
  const icon = buildElement("i", `${iconClass} me-2`);
  icon.setAttribute("aria-hidden", "true");
  return icon;
}

function setButtonContent(button, iconClass, text) {
  button.replaceChildren(buildIcon(iconClass), document.createTextNode(text));
}

function getGenres(show) {
  return show.genres || [];
}

function cleanSummary(summary) {
  if (!summary) {
    return "No description available.";
  }

  const text = new DOMParser().parseFromString(summary, "text/html").body.textContent.trim();
  return text || "No description available.";
}

function getMeta(show) {
  if (show.featured) {
    return "Featured pick";
  }

  const year = show.premiered ? show.premiered.slice(0, 4) : "Year unknown";
  const language = show.language || "Language unknown";
  return `${year} · ${language}`;
}

function describeShow(show) {
  const genres = getGenres(show);
  const genreText = genres.length > 0 ? genres.join(", ") : "No genres listed";
  return `${getMeta(show)} · ${genreText}`;
}

function renderMessage(container, message, type, retryAction) {
  container.replaceChildren();
  container.className = `status-message ${type}`;

  if (!message) {
    return;
  }

  if (type === "loading") {
    const spinner = buildElement("span", "spinner-border spinner-border-sm me-2");
    spinner.setAttribute("aria-hidden", "true");
    container.appendChild(spinner);
  }

  container.appendChild(buildElement("span", "", message));

  if (retryAction) {
    const retryButton = buildElement("button", "btn btn-outline-secondary btn-sm ms-3");
    retryButton.type = "button";
    setButtonContent(retryButton, "fa-solid fa-rotate-right", "Retry");
    retryButton.addEventListener("click", retryAction);
    container.appendChild(retryButton);
  }
}

function clearMessage(container) {
  renderMessage(container, "", "");
}

// Saved Lists (taste list and bookmarks are kept in the browser)
function loadList(key) {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    return Array.isArray(saved) ? saved : [];
  } catch (error) {
    return [];
  }
}

function saveList(key, list) {
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch (error) {
    // The lists still work for this visit if saving is blocked
  }
}

function loadLastShow() {
  try {
    return JSON.parse(localStorage.getItem(lastShowKey));
  } catch (error) {
    return null;
  }
}

function saveLastShow() {
  try {
    localStorage.setItem(lastShowKey, JSON.stringify(lastShow));
  } catch (error) {
    // The chart simply will not highlight a show if saving is blocked
  }
}

// Search Request (first request)
async function searchShows(query) {
  lastQuery = query;
  resultsList.replaceChildren();
  resultsSection.classList.add("d-none");
  renderMessage(searchStatus, "Searching for shows...", "loading");

  try {
    const response = await fetch(`${searchUrl}${encodeURIComponent(query)}`);

    if (!response.ok) {
      throw new Error(`Request failed with status ${response.status}`);
    }

    const results = await response.json();

    if (query !== lastQuery) {
      return;
    }

    if (results.length === 0) {
      renderMessage(searchStatus, `No shows found for "${query}". Try a different title.`, "empty");
      return;
    }

    clearMessage(searchStatus);
    renderResults(results);
  } catch (error) {
    if (query !== lastQuery) {
      return;
    }

    renderMessage(searchStatus, "The search could not be completed. Check your connection and try again.", "error", () => searchShows(query));
  }
}

function renderResults(results) {
  resultsSection.classList.remove("d-none");

  results.forEach((result) => {
    const show = result.show;
    const button = buildElement("button", "list-group-item list-group-item-action");
    button.type = "button";
    button.appendChild(buildElement("span", "result-title d-block", show.name));
    button.appendChild(buildElement("span", "result-details d-block", describeShow(show)));
    button.addEventListener("click", () => {
      selectShow(show);
    });
    resultsList.appendChild(button);
  });
}

function renderImage(show) {
  showImage.replaceChildren();

  if (!show.image || !show.image.medium) {
    showImage.hidden = true;
    return;
  }

  showImage.hidden = false;
  const image = buildElement("img", "poster-image");
  image.src = show.image.medium;
  image.alt = `Poster for ${show.name}`;
  image.addEventListener("error", () => {
    showImage.replaceChildren();
    showImage.hidden = true;
  });
  showImage.appendChild(image);
}

function selectShow(show) {
  selectedShow = show;
  lastShow = { name: show.name, genres: getGenres(show) };
  saveLastShow();
  startMessage.classList.add("d-none");
  showPanel.classList.remove("d-none");

  showTitle.textContent = show.name;
  showMeta.textContent = getMeta(show);
  showSummary.textContent = cleanSummary(show.summary);
  renderImage(show);

  const genres = getGenres(show);
  showGenres.replaceChildren();

  if (genres.length === 0) {
    showGenres.appendChild(buildElement("p", "text-muted", "No genres listed."));
  } else {
    genres.forEach((genre) => {
      showGenres.appendChild(buildElement("span", "genre-badge", genre));
    });
  }

  updateTasteButton();
  updateBookmarkButton();
  updateMatch();
  loadEpisodes(show);
  showTitle.focus();
}

// Episode Request (second request, uses the selected show ID)
async function loadEpisodes(show) {
  episodeSummary.textContent = "";
  episodeAccordion.replaceChildren();

  if (show.featured) {
    renderMessage(episodeStatus, "This featured pick is not on TVmaze, so there are no episodes to load.", "empty");
    return;
  }

  renderMessage(episodeStatus, "Loading episodes...", "loading");

  try {
    const response = await fetch(`${showUrl}${show.id}/episodes`);

    if (!response.ok) {
      throw new Error(`Request failed with status ${response.status}`);
    }

    const episodes = await response.json();

    if (!selectedShow || selectedShow.id !== show.id) {
      return;
    }

    if (episodes.length === 0) {
      renderMessage(episodeStatus, "No episodes are listed for this show yet.", "empty");
      return;
    }

    clearMessage(episodeStatus);
    renderEpisodes(episodes);
  } catch (error) {
    if (!selectedShow || selectedShow.id !== show.id) {
      return;
    }

    renderMessage(episodeStatus, "The episodes could not be loaded. Check your connection and try again.", "error", () => loadEpisodes(show));
  }
}

function groupBySeason(episodes) {
  const seasons = {};

  episodes.forEach((episode) => {
    if (!seasons[episode.season]) {
      seasons[episode.season] = [];
    }

    seasons[episode.season].push(episode);
  });

  return seasons;
}

function renderEpisodes(episodes) {
  const seasons = groupBySeason(episodes);
  const seasonNumbers = Object.keys(seasons);

  episodeSummary.textContent = `${seasonNumbers.length} ${seasonNumbers.length === 1 ? "season" : "seasons"} · ${episodes.length} ${episodes.length === 1 ? "episode" : "episodes"}`;
  episodeAccordion.replaceChildren();

  seasonNumbers.forEach((seasonNumber, index) => {
    const seasonEpisodes = seasons[seasonNumber];
    const collapseId = `seasonCollapse${seasonNumber}`;
    const isFirst = index === 0;

    const item = buildElement("div", "accordion-item");
    const header = buildElement("h5", "accordion-header");
    const button = buildElement("button", `accordion-button${isFirst ? "" : " collapsed"}`, `Season ${seasonNumber} · ${seasonEpisodes.length} ${seasonEpisodes.length === 1 ? "episode" : "episodes"}`);
    button.type = "button";
    button.setAttribute("data-bs-toggle", "collapse");
    button.setAttribute("data-bs-target", `#${collapseId}`);
    button.setAttribute("aria-expanded", String(isFirst));
    button.setAttribute("aria-controls", collapseId);
    header.appendChild(button);

    const collapse = buildElement("div", `accordion-collapse collapse${isFirst ? " show" : ""}`);
    collapse.id = collapseId;
    collapse.setAttribute("data-bs-parent", "#episodeAccordion");

    const body = buildElement("div", "accordion-body");
    const list = buildElement("ul", "episode-list");

    seasonEpisodes.forEach((episode) => {
      const number = episode.number ?? "Special";
      const name = episode.name || "Untitled episode";
      const airdate = episode.airdate || "Date unknown";
      const runtime = episode.runtime ? `${episode.runtime} min` : "Runtime unknown";
      list.appendChild(buildElement("li", "", `${number}. ${name} · ${airdate} · ${runtime}`));
    });

    body.appendChild(list);
    collapse.appendChild(body);
    item.appendChild(header);
    item.appendChild(collapse);
    episodeAccordion.appendChild(item);
  });
}

// Taste Profile
function getGenreCounts() {
  const counts = {};

  tasteList.forEach((show) => {
    show.genres.forEach((genre) => {
      counts[genre] = (counts[genre] || 0) + 1;
    });
  });

  return counts;
}

function getTopGenres(counts) {
  return Object.keys(counts)
    .sort((a, b) => counts[b] - counts[a] || a.localeCompare(b))
    .slice(0, 8);
}

function toggleTaste() {
  if (!selectedShow) {
    return;
  }

  const savedIndex = tasteList.findIndex((show) => show.id === selectedShow.id);

  if (savedIndex === -1) {
    tasteList.push({ id: selectedShow.id, name: selectedShow.name, genres: getGenres(selectedShow) });
  } else {
    tasteList.splice(savedIndex, 1);
  }

  saveList(storageKey, tasteList);
  updateTaste();
}

function removeFromTaste(showId) {
  tasteList = tasteList.filter((show) => show.id !== showId);
  saveList(storageKey, tasteList);
  updateTaste();
}

function updateTasteButton() {
  const isSaved = selectedShow && tasteList.some((show) => show.id === selectedShow.id);

  if (isSaved) {
    setButtonContent(tasteButton, "fa-solid fa-minus", "Remove from my taste list");
  } else {
    setButtonContent(tasteButton, "fa-solid fa-plus", "Add to my taste list");
  }
}

function renderTasteList() {
  const counts = getGenreCounts();
  const topGenres = getTopGenres(counts);

  tasteSummary.replaceChildren();
  savedList.replaceChildren();

  if (topGenres.length === 0) {
    tasteSummary.appendChild(buildElement("li", "text-muted", "No genres yet. Add a show to build your taste profile."));
  } else {
    topGenres.forEach((genre) => {
      tasteSummary.appendChild(buildElement("li", "", `${genre}: ${counts[genre]} ${counts[genre] === 1 ? "show" : "shows"}`));
    });
  }

  if (tasteList.length === 0) {
    savedList.appendChild(buildElement("li", "text-muted", "No saved shows yet."));
    return;
  }

  tasteList.forEach((show) => {
    const item = buildElement("li");
    const removeButton = buildElement("button", "btn btn-outline-secondary btn-sm");
    removeButton.type = "button";
    removeButton.setAttribute("aria-label", `Remove ${show.name} from my taste list`);
    setButtonContent(removeButton, "fa-solid fa-xmark", "Remove");
    removeButton.addEventListener("click", () => {
      removeFromTaste(show.id);
    });
    item.appendChild(buildElement("span", "", show.name));
    item.appendChild(removeButton);
    savedList.appendChild(item);
  });
}

function updateMatch() {
  if (!selectedShow) {
    return;
  }

  const counts = getGenreCounts();
  const genres = getGenres(selectedShow);
  let percent = 0;
  let message = "";

  if (genres.length === 0) {
    message = "This show has no genres listed, so a match cannot be worked out.";
  } else if (tasteList.length === 0) {
    message = "Add a show to your taste list to see how this one matches.";
  } else {
    const matchingGenres = genres.filter((genre) => counts[genre]);
    percent = Math.round((matchingGenres.length / genres.length) * 100);
    message = `${matchingGenres.length} of ${genres.length} genres match your taste.`;

    if (matchingGenres.length > 0) {
      message += ` Matching: ${matchingGenres.join(", ")}.`;
    }
  }

  matchBar.style.width = `${percent}%`;
  matchProgress.setAttribute("aria-valuenow", String(percent));
  matchText.textContent = message;
}

function drawChart() {
  const counts = getGenreCounts();
  const genres = getTopGenres(counts);
  const width = tasteChart.parentElement.clientWidth;
  const rowHeight = 30;
  const labelWidth = 120;

  if (width === 0) {
    return;
  }

  tasteChart.width = width;
  tasteChart.height = Math.max(genres.length, 1) * rowHeight + 10;

  const context = tasteChart.getContext("2d");
  context.font = "14px 'Segoe UI', Arial, sans-serif";
  context.textBaseline = "middle";
  context.fillStyle = chartColors.text;

  if (genres.length === 0) {
    context.fillText("No genres yet", 0, tasteChart.height / 2);
    return;
  }

  const maxCount = counts[genres[0]];
  const chartWidth = width - labelWidth - 40;
  const highlightedGenres = lastShow ? lastShow.genres : [];

  genres.forEach((genre, index) => {
    const y = index * rowHeight + rowHeight / 2 + 5;
    const barWidth = Math.max((counts[genre] / maxCount) * chartWidth, 4);

    context.fillStyle = chartColors.text;
    context.fillText(genre, 0, y, labelWidth - 10);
    context.fillStyle = highlightedGenres.includes(genre) ? chartColors.highlight : chartColors.bar;
    context.fillRect(labelWidth, y - 9, barWidth, 18);
    context.fillStyle = chartColors.text;
    context.fillText(String(counts[genre]), labelWidth + barWidth + 8, y);
  });
}

function updateChartNote() {
  if (lastShow) {
    chartNote.textContent = `Highlighted bars are genres of "${lastShow.name}", the last show you opened.`;
  } else {
    chartNote.textContent = "Open a show on the home page to highlight its genres here.";
  }
}

function updateTaste() {
  if (savedList) {
    renderTasteList();
    drawChart();
    updateChartNote();
  }

  if (tasteButton) {
    updateTasteButton();
    updateMatch();
  }
}

// Bookmarks
function createBookmark(show) {
  return {
    id: show.id,
    name: show.name,
    genres: getGenres(show),
    premiered: show.premiered,
    language: show.language,
    image: show.image && show.image.medium ? { medium: show.image.medium } : null,
    summary: show.summary,
    featured: show.featured
  };
}

function toggleBookmark() {
  if (!selectedShow) {
    return;
  }

  const savedIndex = bookmarks.findIndex((show) => show.id === selectedShow.id);

  if (savedIndex === -1) {
    bookmarks.push(createBookmark(selectedShow));
  } else {
    bookmarks.splice(savedIndex, 1);
  }

  saveList(bookmarkKey, bookmarks);
  updateBookmarks();
}

function removeBookmark(showId) {
  bookmarks = bookmarks.filter((show) => show.id !== showId);
  saveList(bookmarkKey, bookmarks);
  updateBookmarks();
}

function updateBookmarkButton() {
  const isBookmarked = selectedShow && bookmarks.some((show) => show.id === selectedShow.id);

  if (isBookmarked) {
    setButtonContent(bookmarkButton, "fa-solid fa-bookmark", "Remove bookmark");
  } else {
    setButtonContent(bookmarkButton, "fa-regular fa-bookmark", "Bookmark");
  }
}

function buildThumbnail(show) {
  if (!show.image || !show.image.medium) {
    return null;
  }

  const image = buildElement("img", "bookmark-image");
  image.src = show.image.medium;
  image.alt = `Poster for ${show.name}`;
  image.addEventListener("error", () => {
    image.remove();
  });
  return image;
}

// Opens a bookmarked show on the home page, where its episodes are loaded
function openShowOnHome(show) {
  try {
    sessionStorage.setItem(openShowKey, JSON.stringify(show));
  } catch (error) {
    // The home page simply opens without the show if this is blocked
  }

  window.location.href = "index.html";
}

function openPendingShow() {
  try {
    const pending = JSON.parse(sessionStorage.getItem(openShowKey));
    sessionStorage.removeItem(openShowKey);

    if (pending) {
      selectShow(pending);
    }
  } catch (error) {
    // Nothing to open
  }
}

function getBookmarkGenres() {
  const genres = [];

  bookmarks.forEach((show) => {
    getGenres(show).forEach((genre) => {
      if (!genres.includes(genre)) {
        genres.push(genre);
      }
    });
  });

  return genres.sort();
}

function renderBookmarkFilters() {
  const genres = getBookmarkGenres();

  if (bookmarkFilter !== "All" && !genres.includes(bookmarkFilter)) {
    bookmarkFilter = "All";
  }

  bookmarkFilterBox.classList.toggle("d-none", bookmarks.length === 0);
  bookmarkFilters.replaceChildren();

  ["All", ...genres].forEach((genre) => {
    const count = genre === "All" ? bookmarks.length : bookmarks.filter((show) => getGenres(show).includes(genre)).length;
    const isActive = genre === bookmarkFilter;
    const button = buildElement("button", `btn btn-sm filter-button${isActive ? " active" : ""}`, `${genre} (${count})`);
    button.type = "button";
    button.dataset.genre = genre;
    button.setAttribute("aria-pressed", String(isActive));
    button.addEventListener("click", () => {
      bookmarkFilter = genre;
      renderBookmarks();
      Array.from(bookmarkFilters.children).find((item) => item.dataset.genre === genre).focus();
    });
    bookmarkFilters.appendChild(button);
  });
}

function renderBookmarks() {
  renderBookmarkFilters();
  bookmarkList.replaceChildren();
  bookmarkEmpty.classList.toggle("d-none", bookmarks.length > 0);

  const visibleBookmarks = bookmarks.filter((show) => bookmarkFilter === "All" || getGenres(show).includes(bookmarkFilter));
  bookmarkSummary.textContent = bookmarkFilter === "All"
    ? `Showing all ${bookmarks.length} ${bookmarks.length === 1 ? "bookmark" : "bookmarks"}.`
    : `Showing ${visibleBookmarks.length} of ${bookmarks.length} ${bookmarks.length === 1 ? "bookmark" : "bookmarks"} with the taste "${bookmarkFilter}".`;

  visibleBookmarks.forEach((show) => {
    const column = buildElement("div", "col-md-6 col-lg-4");
    const card = buildElement("article", "bookmark-card");
    const details = buildElement("div");
    const actions = buildElement("div", "d-flex flex-wrap gap-2");

    const viewButton = buildElement("button", "btn btn-primary btn-sm");
    viewButton.type = "button";
    setButtonContent(viewButton, "fa-solid fa-eye", "View details");
    viewButton.addEventListener("click", () => {
      openShowOnHome(show);
    });

    const removeButton = buildElement("button", "btn btn-outline-secondary btn-sm");
    removeButton.type = "button";
    removeButton.setAttribute("aria-label", `Remove ${show.name} from my bookmarks`);
    setButtonContent(removeButton, "fa-solid fa-bookmark", "Remove");
    removeButton.addEventListener("click", () => {
      removeBookmark(show.id);
    });

    actions.appendChild(viewButton);
    actions.appendChild(removeButton);
    details.appendChild(buildElement("h2", "h6 bookmark-title", show.name));
    details.appendChild(buildElement("p", "bookmark-meta", describeShow(show)));
    details.appendChild(actions);
    const thumbnail = buildThumbnail(show);

    if (thumbnail) {
      card.appendChild(thumbnail);
    }

    card.appendChild(details);
    column.appendChild(card);
    bookmarkList.appendChild(column);
  });
}

function updateBookmarks() {
  bookmarkCount.textContent = String(bookmarks.length);

  if (bookmarkList) {
    renderBookmarks();
  }

  if (bookmarkButton) {
    updateBookmarkButton();
  }
}

// Featured Picks (shown under the racing and shooter panels)
featuredPicks.forEach((container) => {
  const category = container.dataset.category;

  customShows.filter((show) => show.category === category).forEach((show) => {
    const button = buildElement("button", "btn btn-outline-secondary btn-sm");
    button.type = "button";
    setButtonContent(button, categoryIcons[category], show.name);
    button.addEventListener("click", () => {
      selectShow(show);
    });
    container.appendChild(button);
  });
});

// Events
if (searchForm) {
  searchForm.addEventListener("submit", (event) => {
    event.preventDefault();

    const query = searchInput.value.trim();

    if (query === "") {
      lastQuery = "";
      resultsList.replaceChildren();
      resultsSection.classList.add("d-none");
      renderMessage(searchStatus, "Please enter a show title to search.", "empty");
      return;
    }

    searchShows(query);
  });
}

if (tasteButton) {
  tasteButton.addEventListener("click", toggleTaste);
}

if (bookmarkButton) {
  bookmarkButton.addEventListener("click", toggleBookmark);
}

// Category Panels (run a title search for the panel's word)
categoryPanels.forEach((panel) => {
  panel.addEventListener("click", async () => {
    searchInput.value = panel.dataset.query;
    await searchShows(panel.dataset.query);

    if (resultsSection.classList.contains("d-none")) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      resultsSection.scrollIntoView({ behavior: "smooth" });
    }
  });
});

if (tasteChart) {
  window.addEventListener("resize", drawChart);
}

updateTaste();
updateBookmarks();

if (showPanel) {
  openPendingShow();
}
