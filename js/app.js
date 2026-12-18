const searchUrl = "https://api.tvmaze.com/search/shows?q=";
const showUrl = "https://api.tvmaze.com/shows/";
const topPicksUrl = "https://api.tvmaze.com/shows?page=0";
const storageKey = "savedTasteList";
const bookmarkKey = "savedBookmarks";
const lastShowKey = "lastOpenedShow";
const openShowKey = "openShowOnHome";
const legacyFakeShowIds = new Set(["go-aceto", "drift-comodo", "get-in-cs", "shoot-till-escape"]);
const legacyFakeShowNames = new Set(["Go Aceto", "Drift Comodo", "Get in CS", "Shoot Till Escape"]);
const chartColors = {
  bar: "#76866c",
  highlight: "#c27e59",
  text: "#242923"
};

let lastQuery = "";
let selectedShow = null;
let searchResults = [];
let selectedYear = "";
let browseShows = [];
let browseShowsLoaded = false;
let browseShowsLoading = false;
let browseResultsRequested = false;
let isSearchMode = false;
let showsPageRequest = null;
const storedTasteList = loadList(storageKey);
const storedBookmarks = loadList(bookmarkKey);
let tasteList = storedTasteList.filter((show) => !legacyFakeShowIds.has(show.id));
let bookmarks = storedBookmarks.filter((show) => !legacyFakeShowIds.has(show.id));
let lastShow = loadLastShow();
let bookmarkFilter = "All";
let tasteMatchShows = null;
let browsePage = 1;
const showsPerPage = 20;

if (lastShow && legacyFakeShowNames.has(lastShow.name))
{
  lastShow = null;
  saveLastShow();
}

if (tasteList.length !== storedTasteList.length)
{
  saveList(storageKey, tasteList);
}

if (bookmarks.length !== storedBookmarks.length)
{
  saveList(bookmarkKey, bookmarks);
}

// Elements (a page only has the elements it uses)
const bookmarkCount = document.querySelector("#bookmarkCount");

const searchForm = document.querySelector("#searchForm");
const searchInput = document.querySelector("#showSearch");
const searchStatus = document.querySelector("#searchStatus");
const resultsSection = document.querySelector("#resultsSection");
const resultsTitle = document.querySelector("#resultsTitle");
const resultsList = document.querySelector("#resultsList");
const resultsFilterStatus = document.querySelector("#resultsFilterStatus");
const browsePagination = document.querySelector("#browsePagination");
const browsePaginationList = document.querySelector("#browsePaginationList");
const genreFilter = document.querySelector("#genreFilter");
const ratingFilter = document.querySelector("#ratingFilter");
const yearFilter = document.querySelector("#yearFilter");
const yearPicker = document.querySelector("#yearPicker");
const yearFilterLabel = document.querySelector("#yearFilterLabel");
const yearPickerMenu = document.querySelector("#yearPickerMenu");
const yearPickerOptions = document.querySelector("#yearPickerOptions");
const clearYearFilter = document.querySelector("#clearYearFilter");
const topPicksStatus = document.querySelector("#topPicksStatus");
const topPicksList = document.querySelector("#topPicksList");
const upcomingShowsStatus = document.querySelector("#upcomingShowsStatus");
const upcomingCarousel = document.querySelector("#upcomingCarousel");
const upcomingCarouselInner = document.querySelector("#upcomingCarouselInner");
const showModal = document.querySelector("#showModal");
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
const tasteMatchesStatus = document.querySelector("#tasteMatchesStatus");
const tasteMatchesList = document.querySelector("#tasteMatchesList");

const bookmarkList = document.querySelector("#bookmarkList");
const bookmarkEmpty = document.querySelector("#bookmarkEmpty");
const bookmarkFilterBox = document.querySelector("#bookmarkFilterBox");
const bookmarkFilters = document.querySelector("#bookmarkFilters");
const bookmarkSummary = document.querySelector("#bookmarkSummary");

function buildElement(tag, className, text)
{
  const element = document.createElement(tag);

  if (className)
  {
    element.className = className;
  }

  if (text !== undefined)
  {
    element.textContent = text;
  }

  return element;
}

function buildIcon(iconClass)
{
  const icon = buildElement("i", `${iconClass} me-2`);
  icon.setAttribute("aria-hidden", "true");
  return icon;
}

function setButtonContent(button, iconClass, text)
{
  button.replaceChildren(buildIcon(iconClass), document.createTextNode(text));
}

// TVmaze images can come back as http links, which a hosted https site blocks
function secureUrl(url)
{
  return url.replace(/^http:\/\//i, "https://");
}

function getGenres(show)
{
  return show.genres || [];
}

function cleanSummary(summary)
{
  if (!summary)
  {
    return "No description available.";
  }

  const text = new DOMParser().parseFromString(summary, "text/html").body.textContent.trim();
  return text || "No description available.";
}

function getMeta(show)
{
  const year = show.premiered ? show.premiered.slice(0, 4) : "Year unknown";
  const language = show.language || "Language unknown";
  return `${year} · ${language}`;
}

function describeShow(show)
{
  const genres = getGenres(show);
  const genreText = genres.length > 0 ? genres.join(", ") : "No genres listed";
  return `${getMeta(show)} · ${genreText}`;
}

function renderMessage(container, message, type, retryAction)
{
  container.replaceChildren();
  container.className = `status-message ${type}`;

  if (!message)
  {
    return;
  }

  if (type === "loading")
  {
    const spinner = buildElement("span", "spinner-border spinner-border-sm me-2");
    spinner.setAttribute("aria-hidden", "true");
    container.appendChild(spinner);
  }

  container.appendChild(buildElement("span", "", message));

  if (retryAction)
  {
    const retryButton = buildElement("button", "btn btn-outline-secondary btn-sm ms-3");
    retryButton.type = "button";
    setButtonContent(retryButton, "fa-solid fa-rotate-right", "Retry");
    retryButton.addEventListener("click", retryAction);
    container.appendChild(retryButton);
  }
}

function clearMessage(container)
{
  renderMessage(container, "", "");
}

// Saved Lists (taste list and bookmarks are kept in the browser)
function loadList(key)
{
  try
  {
    const saved = JSON.parse(localStorage.getItem(key));
    return Array.isArray(saved) ? saved : [];
  }
  catch (error)
  {
    return [];
  }
}

function saveList(key, list)
{
  try
  {
    localStorage.setItem(key, JSON.stringify(list));
  }
  catch (error)
  {
    // The lists still work for this visit if saving is blocked
  }
}

function loadLastShow()
{
  try
  {
    return JSON.parse(localStorage.getItem(lastShowKey));
  }
  catch (error)
  {
    return null;
  }
}

function saveLastShow()
{
  try
  {
    localStorage.setItem(lastShowKey, JSON.stringify(lastShow));
  }
  catch (error)
  {
    // The chart simply will not highlight a show if saving is blocked
  }
}

// Share TVmaze's first show page between browsing, top picks and taste matches.
function getShowsPage()
{
  if (!showsPageRequest)
  {
    showsPageRequest = fetch(topPicksUrl)
      .then((response) =>
      {
        if (!response.ok)
        {
          throw new Error(`Request failed with status ${response.status}`);
        }

        return response.json();
      })
      .then((shows) =>
      {
        if (!Array.isArray(shows))
        {
          throw new Error("The shows response was not a list.");
        }

        return shows;
      })
      .catch((error) =>
      {
        showsPageRequest = null;
        throw error;
      });
  }

  return showsPageRequest;
}

async function searchShows(query)
{
  lastQuery = query;
  isSearchMode = true;
  browseResultsRequested = false;
  searchResults = [];
  resultsList.replaceChildren();
  resultsSection.classList.add("d-none");
  clearMessage(resultsFilterStatus);
  renderMessage(searchStatus, "Searching for shows...", "loading");

  try
  {
    const response = await fetch(`${searchUrl}${encodeURIComponent(query)}`);

    if (!response.ok)
    {
      throw new Error(`Request failed with status ${response.status}`);
    }

    const results = await response.json();

    if (query !== lastQuery)
    {
      return;
    }

    if (results.length === 0)
    {
      updateGenreFilterOptions();
      updateYearPickerOptions();
      renderMessage(searchStatus, `No shows found for "${query}". Try a different title.`, "empty");
      return;
    }

    clearMessage(searchStatus);
    renderResults(results);
  }
  catch (error)
  {
    if (query !== lastQuery)
    {
      return;
    }

    renderMessage(searchStatus, "The search could not be completed. Check your connection and try again.", "error", () => searchShows(query));
  }
}

async function loadBrowseShows()
{
  if (browseShowsLoaded || browseShowsLoading)
  {
    return;
  }

  browseShowsLoading = true;
  updateYearPickerOptions();
  renderMessage(searchStatus, "Loading shows for the filters...", "loading");

  try
  {
    browseShows = await getShowsPage();
    browseShowsLoaded = true;

    if (!isSearchMode)
    {
      searchResults = browseShows;
      resultsTitle.textContent = "Browse shows";
      clearMessage(searchStatus);
      updateGenreFilterOptions();
      updateYearPickerOptions();

      if (browseResultsRequested)
      {
        resultsSection.classList.remove("d-none");
        renderFilteredResults();
      }
    }
  }
  catch (error)
  {
    if (!isSearchMode)
    {
      renderMessage(searchStatus, "Shows for the filters could not be loaded. Check your connection and try again.", "error", () => loadBrowseShows());
    }

    if (browseResultsRequested)
    {
      renderMessage(resultsFilterStatus, "Shows could not be loaded for these filters. Try again.", "error", () => loadBrowseShows());
    }
  }
  finally
  {
    browseShowsLoading = false;

    if (!browseShowsLoaded && !isSearchMode)
    {
      updateYearPickerOptions();
    }
  }
}

function showBrowseResults()
{
  lastQuery = "";
  isSearchMode = false;
  browseResultsRequested = true;
  browsePage = 1;

  if (!browseShowsLoaded)
  {
    loadBrowseShows();
    return;
  }

  searchResults = browseShows;
  resultsTitle.textContent = "Browse shows";
  clearMessage(searchStatus);
  updateGenreFilterOptions();
  updateYearPickerOptions();
  resultsSection.classList.remove("d-none");
  renderFilteredResults();
}

function renderResults(results)
{
  searchResults = results.map((result) => result.show);
  resultsTitle.textContent = "Search results";
  browsePage = 1;
  updateGenreFilterOptions();
  updateYearPickerOptions();
  resultsSection.classList.remove("d-none");
  renderFilteredResults();
}

function updateGenreFilterOptions()
{
  const selectedGenre = genreFilter.value;
  const genres = Array.from(new Set(searchResults.flatMap(getGenres)))
    .sort((a, b) => a.localeCompare(b));

  genreFilter.replaceChildren(buildElement("option", "", "All genres"));
  genreFilter.firstElementChild.value = "";

  genres.forEach((genre) =>
  {
    const option = buildElement("option", "", genre);
    option.value = genre;
    genreFilter.appendChild(option);
  });

  genreFilter.value = genres.includes(selectedGenre) ? selectedGenre : "";
}

function updateYearPickerOptions()
{
  const years = Array.from(new Set(searchResults
    .map((show) => show.premiered ? show.premiered.slice(0, 4) : "")
    .filter(Boolean)))
    .sort((a, b) => Number(b) - Number(a));

  if (!years.includes(selectedYear))
  {
    selectedYear = "";
  }

  yearFilterLabel.textContent = selectedYear || "Any year";
  yearPickerOptions.replaceChildren();

  if (years.length === 0)
  {
    let emptyMessage = "Loading available years...";

    if (isSearchMode)
    {
      emptyMessage = "No premiere years are available in these search results.";
    }
    else if (browseShowsLoaded)
    {
      emptyMessage = "No premiere years are available.";
    }
    else if (!browseShowsLoading)
    {
      emptyMessage = "Year choices are not available yet.";
    }

    yearPickerOptions.appendChild(buildElement("p", "year-picker-empty", emptyMessage));
    return;
  }

  years.forEach((year) =>
  {
    const isSelected = year === selectedYear;
    const button = buildElement("button", `year-option${isSelected ? " active" : ""}`, year);
    button.type = "button";
    button.setAttribute("aria-pressed", String(isSelected));
    button.addEventListener("click", () =>
    {
      selectedYear = year;
      browsePage = 1;
      updateYearPickerOptions();
      closeYearPicker();
      renderFilteredResults();
      yearFilter.focus();
    });
    yearPickerOptions.appendChild(button);
  });
}

function closeYearPicker()
{
  yearPickerMenu.classList.add("d-none");
  yearFilter.setAttribute("aria-expanded", "false");
}

function renderFilteredResults()
{
  if (!isSearchMode && !browseShowsLoaded)
  {
    browseResultsRequested = true;
    resultsSection.classList.remove("d-none");
    resultsList.replaceChildren();

    if (browseShowsLoading)
    {
      renderMessage(resultsFilterStatus, "Loading shows to apply these filters...", "loading");
    }
    else
    {
      renderMessage(resultsFilterStatus, "Shows could not be loaded for these filters. Try again.", "error", () => loadBrowseShows());
      loadBrowseShows();
    }

    return;
  }

  const selectedGenre = genreFilter.value;
  const minimumRating = ratingFilter.value ? Number(ratingFilter.value) : null;
  const filteredShows = searchResults.filter((show) =>
  {
    if (selectedGenre && !getGenres(show).includes(selectedGenre))
    {
      return false;
    }

    const showRating = show.rating ? Number(show.rating.average) : Number.NaN;
    if (minimumRating !== null && (!Number.isFinite(showRating) || showRating < minimumRating))
    {
      return false;
    }

    const showYear = show.premiered ? show.premiered.slice(0, 4) : "";
    return !selectedYear || showYear === selectedYear;
  });

  resultsList.replaceChildren();
  resultsTitle.textContent = isSearchMode ? "Search results" : "Browse shows";
  resultsSection.classList.remove("d-none");

  if (filteredShows.length === 0)
  {
    renderMessage(resultsFilterStatus, "No shows match these filters. Try changing a filter.", "empty");
    browsePagination.classList.add("d-none");
    return;
  }

  const pageCount = Math.ceil(filteredShows.length / showsPerPage);
  browsePage = Math.min(Math.max(browsePage, 1), pageCount);
  const pageStart = (browsePage - 1) * showsPerPage;
  const pageShows = filteredShows.slice(pageStart, pageStart + showsPerPage);

  const rangeStart = pageStart + 1;
  const rangeEnd = pageStart + pageShows.length;
  renderMessage(resultsFilterStatus, `Showing ${rangeStart}-${rangeEnd} of ${filteredShows.length} shows.`, "empty");
  pageShows.forEach((show) =>
  {
    const button = buildElement("button", "result-item");
    button.type = "button";

    const poster = buildElement("span", "result-poster");

    if (show.image && show.image.medium)
    {
      const image = buildElement("img", "result-image");
      image.src = secureUrl(show.image.medium);
      image.alt = `Poster for ${show.name}`;
      image.addEventListener("error", () => image.remove());
      poster.appendChild(image);
    }
    else
    {
      const placeholder = buildElement("i", "fa-solid fa-film result-placeholder");
      placeholder.setAttribute("aria-hidden", "true");
      poster.appendChild(placeholder);
    }

    const details = buildElement("span", "result-body");
    details.appendChild(buildElement("span", "result-title", show.name));
    details.appendChild(buildElement("span", "result-details d-block", describeShow(show)));
    details.appendChild(buildElement("span", "result-summary", cleanSummary(show.summary)));
    button.appendChild(poster);
    button.appendChild(details);
    button.addEventListener("click", () =>
    {
      selectShow(show);
    });
    resultsList.appendChild(button);
  });

  renderBrowsePagination(pageCount);
}

function renderBrowsePagination(pageCount)
{
  browsePaginationList.replaceChildren();

  if (pageCount <= 1)
  {
    browsePagination.classList.add("d-none");
    return;
  }

  const addPageItem = (label, page, disabled = false, active = false, iconClass = "") =>
  {
    const item = buildElement("li", `page-item${disabled ? " disabled" : ""}${active ? " active" : ""}`);
    const link = buildElement("button", "page-link");
    link.type = "button";
    link.disabled = disabled;
    link.setAttribute("aria-label", label);
    if (iconClass)
    {
      const icon = buildIcon(iconClass);
      icon.classList.remove("me-2");
      link.appendChild(icon);
    }
    else
    {
      link.appendChild(document.createTextNode(label));
    }
    if (active)
    {
      link.setAttribute("aria-current", "page");
    }
    link.addEventListener("click", () =>
    {
      browsePage = page;
      renderFilteredResults();
      resultsSection.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    item.appendChild(link);
    browsePaginationList.appendChild(item);
  };

  addPageItem("Previous page", browsePage - 1, browsePage === 1, false, "fa-solid fa-arrow-left");

  const startPage = Math.max(1, browsePage - 2);
  const endPage = Math.min(pageCount, startPage + 4);
  for (let page = startPage; page <= endPage; page += 1)
  {
    addPageItem(String(page), page, false, page === browsePage);
  }

  addPageItem("Next page", browsePage + 1, browsePage === pageCount, false, "fa-solid fa-arrow-right");
  browsePagination.classList.remove("d-none");
}

function renderImage(show)
{
  showImage.replaceChildren();

  if (!show.image || !show.image.medium)
  {
    showImage.hidden = true;
    return;
  }

  showImage.hidden = false;
  const image = buildElement("img", "poster-image");
  image.src = secureUrl(show.image.medium);
  image.alt = `Poster for ${show.name}`;
  image.addEventListener("error", () =>
  {
    showImage.replaceChildren();
    showImage.hidden = true;
  });
  showImage.appendChild(image);
}

function selectShow(show)
{
  selectedShow = show;
  lastShow = { name: show.name, genres: getGenres(show) };
  saveLastShow();

  showTitle.textContent = show.name;
  showMeta.textContent = getMeta(show);
  showSummary.textContent = cleanSummary(show.summary);
  renderImage(show);

  const genres = getGenres(show);
  showGenres.replaceChildren();

  if (genres.length === 0)
  {
    showGenres.appendChild(buildElement("p", "text-muted", "No genres listed."));
  }
  else
  {
    genres.forEach((genre) =>
    {
      showGenres.appendChild(buildElement("span", "genre-badge", genre));
    });
  }

  updateTasteButton();
  updateBookmarkButton();
  updateMatch();
  loadEpisodes(show);
  bootstrap.Modal.getOrCreateInstance(showModal).show();
}

// Episode Request (second request, uses the selected show ID)
async function loadEpisodes(show)
{
  episodeSummary.textContent = "";
  episodeAccordion.replaceChildren();

  renderMessage(episodeStatus, "Loading episodes...", "loading");

  try
  {
    const response = await fetch(`${showUrl}${show.id}/episodes`);

    if (!response.ok)
    {
      throw new Error(`Request failed with status ${response.status}`);
    }

    const episodes = await response.json();

    if (!selectedShow || selectedShow.id !== show.id)
    {
      return;
    }

    if (episodes.length === 0)
    {
      renderMessage(episodeStatus, "No episodes are listed for this show yet.", "empty");
      return;
    }

    clearMessage(episodeStatus);
    renderEpisodes(episodes);
  }
  catch (error)
  {
    if (!selectedShow || selectedShow.id !== show.id)
    {
      return;
    }

    renderMessage(episodeStatus, "The episodes could not be loaded. Check your connection and try again.", "error", () => loadEpisodes(show));
  }
}

function groupBySeason(episodes)
{
  const seasons = {};

  episodes.forEach((episode) =>
  {
    if (!seasons[episode.season])
    {
      seasons[episode.season] = [];
    }

    seasons[episode.season].push(episode);
  });

  return seasons;
}

function renderEpisodes(episodes)
{
  const seasons = groupBySeason(episodes);
  const seasonNumbers = Object.keys(seasons);

  episodeSummary.textContent = `${seasonNumbers.length} ${seasonNumbers.length === 1 ? "season" : "seasons"} · ${episodes.length} ${episodes.length === 1 ? "episode" : "episodes"}`;
  episodeAccordion.replaceChildren();

  seasonNumbers.forEach((seasonNumber, index) =>
  {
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

    seasonEpisodes.forEach((episode) =>
    {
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
function getGenreCounts()
{
  const counts = {};

  tasteList.forEach((show) =>
  {
    show.genres.forEach((genre) =>
    {
      counts[genre] = (counts[genre] || 0) + 1;
    });
  });

  return counts;
}

function getTopGenres(counts)
{
  return Object.keys(counts)
    .sort((a, b) => counts[b] - counts[a] || a.localeCompare(b))
    .slice(0, 8);
}

function toggleTaste()
{
  if (!selectedShow)
  {
    return;
  }

  const savedIndex = tasteList.findIndex((show) => show.id === selectedShow.id);

  if (savedIndex === -1)
  {
    tasteList.push({ id: selectedShow.id, name: selectedShow.name, genres: getGenres(selectedShow) });
  }
  else
  {
    tasteList.splice(savedIndex, 1);
  }

  saveList(storageKey, tasteList);
  updateTaste();
}

function removeFromTaste(showId)
{
  tasteList = tasteList.filter((show) => show.id !== showId);
  saveList(storageKey, tasteList);
  updateTaste();
}

function updateTasteButton()
{
  const isSaved = selectedShow && tasteList.some((show) => show.id === selectedShow.id);

  if (isSaved)
  {
    setButtonContent(tasteButton, "fa-solid fa-minus", "Remove from my taste list");
  }
  else
  {
    setButtonContent(tasteButton, "fa-solid fa-plus", "Add to my taste list");
  }
}

function renderTasteList()
{
  const counts = getGenreCounts();
  const topGenres = getTopGenres(counts);

  tasteSummary.replaceChildren();
  savedList.replaceChildren();

  if (topGenres.length === 0)
  {
    tasteSummary.appendChild(buildElement("li", "text-muted", "No genres yet. Add a show to build your taste profile."));
  }
  else
  {
    topGenres.forEach((genre) =>
    {
      tasteSummary.appendChild(buildElement("li", "", `${genre}: ${counts[genre]} ${counts[genre] === 1 ? "show" : "shows"}`));
    });
  }

  if (tasteList.length === 0)
  {
    savedList.appendChild(buildElement("li", "text-muted", "No saved shows yet."));
    return;
  }

  tasteList.forEach((show) =>
  {
    const item = buildElement("li");
    const removeButton = buildElement("button", "btn btn-outline-secondary btn-sm");
    removeButton.type = "button";
    removeButton.setAttribute("aria-label", `Remove ${show.name} from my taste list`);
    setButtonContent(removeButton, "fa-solid fa-xmark", "Remove");
    removeButton.addEventListener("click", () =>
    {
      removeFromTaste(show.id);
    });
    item.appendChild(buildElement("span", "", show.name));
    item.appendChild(removeButton);
    savedList.appendChild(item);
  });
}

function updateMatch()
{
  if (!selectedShow)
  {
    return;
  }

  const counts = getGenreCounts();
  const genres = getGenres(selectedShow);
  let percent = 0;
  let message = "";

  if (genres.length === 0)
  {
    message = "This show has no genres listed, so a match cannot be worked out.";
  }
  else if (tasteList.length === 0)
  {
    message = "Add a show to your taste list to see how this one matches.";
  }
  else
  {
    const matchingGenres = genres.filter((genre) => counts[genre]);
    percent = Math.round((matchingGenres.length / genres.length) * 100);
    message = `${matchingGenres.length} of ${genres.length} genres match your taste.`;

    if (matchingGenres.length > 0)
    {
      message += ` Matching: ${matchingGenres.join(", ")}.`;
    }
  }

  matchBar.style.width = `${percent}%`;
  matchProgress.setAttribute("aria-valuenow", String(percent));
  matchText.textContent = message;
}

function drawChart()
{
  const counts = getGenreCounts();
  const genres = getTopGenres(counts);
  const width = tasteChart.parentElement.clientWidth;
  const rowHeight = 30;
  const labelWidth = 120;

  if (width === 0)
  {
    return;
  }

  tasteChart.width = width;
  tasteChart.height = Math.max(genres.length, 1) * rowHeight + 10;

  const context = tasteChart.getContext("2d");
  context.font = "14px 'Segoe UI', Arial, sans-serif";
  context.textBaseline = "middle";
  context.fillStyle = chartColors.text;

  if (genres.length === 0)
  {
    context.fillText("No genres yet", 0, tasteChart.height / 2);
    return;
  }

  const maxCount = counts[genres[0]];
  const chartWidth = width - labelWidth - 40;
  const highlightedGenres = lastShow ? lastShow.genres : [];

  genres.forEach((genre, index) =>
  {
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

function updateChartNote()
{
  if (lastShow)
  {
    chartNote.textContent = `Highlighted bars are genres of "${lastShow.name}", the last show you opened.`;
  }
  else
  {
    chartNote.textContent = "Open a show on the home page to highlight its genres here.";
  }
}

function updateTaste()
{
  if (savedList)
  {
    renderTasteList();
    drawChart();
    updateChartNote();
  }

  if (tasteMatchesList)
  {
    renderTasteMatches();
  }

  if (tasteButton)
  {
    updateTasteButton();
    updateMatch();
  }
}

function renderTasteMatches()
{
  tasteMatchesList.replaceChildren();

  if (tasteList.length === 0)
  {
    renderMessage(tasteMatchesStatus, "Add shows to your taste list to get recommendations.", "empty");
    return;
  }

  if (!tasteMatchShows)
  {
    return;
  }

  const genreCounts = getGenreCounts();
  const recommendations = tasteMatchShows
    .filter((show) => !tasteList.some((saved) => saved.id === show.id))
    .map((show) =>
    {
      const matchingGenres = getGenres(show).filter((genre) => genreCounts[genre]);
      return {
        show,
        matchingGenres,
        matchPercent: getGenres(show).length > 0
          ? Math.round((matchingGenres.length / getGenres(show).length) * 100)
          : 0
      };
    })
    .filter((recommendation) => recommendation.matchingGenres.length > 0)
    .sort((a, b) => b.matchPercent - a.matchPercent
      || b.matchingGenres.length - a.matchingGenres.length
      || (b.show.rating && b.show.rating.average || 0) - (a.show.rating && a.show.rating.average || 0))
    .slice(0, 8);

  if (recommendations.length === 0)
  {
    renderMessage(tasteMatchesStatus, "No matching shows are available right now.", "empty");
    return;
  }

  clearMessage(tasteMatchesStatus);
  recommendations.forEach(({ show, matchingGenres, matchPercent }) =>
  {
    const column = buildElement("div", "col-6 col-md-4 col-lg-3");
    const card = buildElement("article", "pick-card");
    const body = buildElement("div", "pick-body");

    if (show.image && show.image.medium)
    {
      const image = buildElement("img", "pick-image");
      image.src = secureUrl(show.image.medium);
      image.alt = `Poster for ${show.name}`;
      image.addEventListener("error", () => image.remove());
      card.appendChild(image);
    }

    body.appendChild(buildElement("h3", "h6 pick-title", show.name));
    body.appendChild(buildElement("p", "pick-rating", `${matchPercent}% taste match`));
    body.appendChild(buildElement("p", "pick-genres", `Matches: ${matchingGenres.join(", ")}`));

    const viewButton = buildElement("button", "btn btn-primary btn-sm");
    viewButton.type = "button";
    viewButton.setAttribute("aria-label", `View details for ${show.name}`);
    setButtonContent(viewButton, "fa-solid fa-eye", "View details");
    viewButton.addEventListener("click", () => openShowOnHome(show));
    body.appendChild(viewButton);

    card.appendChild(body);
    column.appendChild(card);
    tasteMatchesList.appendChild(column);
  });
}

async function loadTasteMatches()
{
  if (!tasteMatchesList || tasteList.length === 0)
  {
    return;
  }

  renderMessage(tasteMatchesStatus, "Finding shows that match your taste...", "loading");

  try
  {
    tasteMatchShows = await getShowsPage();
    renderTasteMatches();
  }
  catch (error)
  {
    renderMessage(tasteMatchesStatus, "Matching shows could not be loaded. Check your connection and try again.", "error", () => loadTasteMatches());
  }
}

// Bookmarks
function createBookmark(show)
{
  return {
    id: show.id,
    name: show.name,
    genres: getGenres(show),
    premiered: show.premiered,
    language: show.language,
    image: show.image && show.image.medium ? { medium: show.image.medium, original: show.image.original } : null,
    summary: show.summary
  };
}

function toggleBookmark()
{
  if (!selectedShow)
  {
    return;
  }

  const savedIndex = bookmarks.findIndex((show) => show.id === selectedShow.id);

  if (savedIndex === -1)
  {
    bookmarks.push(createBookmark(selectedShow));
  }
  else
  {
    bookmarks.splice(savedIndex, 1);
  }

  saveList(bookmarkKey, bookmarks);
  updateBookmarks();
}

function removeBookmark(showId)
{
  bookmarks = bookmarks.filter((show) => show.id !== showId);
  saveList(bookmarkKey, bookmarks);
  updateBookmarks();
}

function updateBookmarkButton()
{
  const isBookmarked = selectedShow && bookmarks.some((show) => show.id === selectedShow.id);

  if (isBookmarked)
  {
    setButtonContent(bookmarkButton, "fa-solid fa-bookmark", "Remove bookmark");
  }
  else
  {
    setButtonContent(bookmarkButton, "fa-regular fa-bookmark", "Bookmark");
  }
}

function buildThumbnail(show)
{
  if (!show.image || !show.image.medium)
  {
    return null;
  }

  const image = buildElement("img", "bookmark-image");
  image.src = secureUrl(show.image.medium);
  image.alt = `Poster for ${show.name}`;
  image.addEventListener("error", () =>
  {
    if (show.image.original && image.src !== secureUrl(show.image.original))
    {
      image.src = secureUrl(show.image.original);
    }
    else
    {
      image.remove();
    }
  });
  return image;
}

// Opens a recommended show on the home page, where its episodes are loaded
function openShowOnHome(show)
{
  try
  {
    sessionStorage.setItem(openShowKey, JSON.stringify(show));
  }
  catch (error)
  {
    // The home page simply opens without the show if this is blocked
  }

  window.location.href = "index.html";
}

function openPendingShow()
{
  try
  {
    const pending = JSON.parse(sessionStorage.getItem(openShowKey));
    sessionStorage.removeItem(openShowKey);

    if (pending)
    {
      if (!legacyFakeShowIds.has(pending.id))
      {
        selectShow(pending);
      }
    }
  }
  catch (error)
  {
    // Nothing to open
  }
}

function getBookmarkGenres()
{
  const genres = [];

  bookmarks.forEach((show) =>
  {
    getGenres(show).forEach((genre) =>
    {
      if (!genres.includes(genre))
      {
        genres.push(genre);
      }
    });
  });

  return genres.sort();
}

function renderBookmarkFilters()
{
  const genres = getBookmarkGenres();

  if (bookmarkFilter !== "All" && !genres.includes(bookmarkFilter))
  {
    bookmarkFilter = "All";
  }

  bookmarkFilterBox.classList.toggle("d-none", bookmarks.length === 0);
  bookmarkFilters.replaceChildren();

  ["All", ...genres].forEach((genre) =>
  {
    const count = genre === "All" ? bookmarks.length : bookmarks.filter((show) => getGenres(show).includes(genre)).length;
    const isActive = genre === bookmarkFilter;
    const button = buildElement("button", `btn btn-sm filter-button${isActive ? " active" : ""}`, `${genre} (${count})`);
    button.type = "button";
    button.dataset.genre = genre;
    button.setAttribute("aria-pressed", String(isActive));
    button.addEventListener("click", () =>
    {
      bookmarkFilter = genre;
      renderBookmarks();
      Array.from(bookmarkFilters.children).find((item) => item.dataset.genre === genre).focus();
    });
    bookmarkFilters.appendChild(button);
  });
}

function renderBookmarks()
{
  renderBookmarkFilters();
  bookmarkList.replaceChildren();
  bookmarkEmpty.classList.toggle("d-none", bookmarks.length > 0);

  const visibleBookmarks = bookmarks.filter((show) => bookmarkFilter === "All" || getGenres(show).includes(bookmarkFilter));
  bookmarkSummary.textContent = bookmarkFilter === "All"
    ? `Showing all ${bookmarks.length} ${bookmarks.length === 1 ? "bookmark" : "bookmarks"}.`
    : `Showing ${visibleBookmarks.length} of ${bookmarks.length} ${bookmarks.length === 1 ? "bookmark" : "bookmarks"} with the taste "${bookmarkFilter}".`;

  visibleBookmarks.forEach((show) =>
  {
    const column = buildElement("div", "col-md-6 col-lg-4");
    const card = buildElement("article", "bookmark-card");
    const details = buildElement("div");
    const actions = buildElement("div", "d-flex flex-wrap gap-2");

    const viewButton = buildElement("button", "btn btn-primary btn-sm");
    viewButton.type = "button";
    setButtonContent(viewButton, "fa-solid fa-eye", "View details");
    viewButton.addEventListener("click", () =>
    {
      selectShow(show);
    });

    const removeButton = buildElement("button", "btn btn-outline-secondary btn-sm");
    removeButton.type = "button";
    removeButton.setAttribute("aria-label", `Remove ${show.name} from my bookmarks`);
    setButtonContent(removeButton, "fa-solid fa-bookmark", "Remove");
    removeButton.addEventListener("click", () =>
    {
      removeBookmark(show.id);
    });

    actions.appendChild(viewButton);
    actions.appendChild(removeButton);
    details.appendChild(buildElement("h2", "h6 bookmark-title", show.name));
    details.appendChild(buildElement("p", "bookmark-meta", describeShow(show)));
    details.appendChild(actions);
    const thumbnail = buildThumbnail(show);

    if (thumbnail)
    {
      card.appendChild(thumbnail);
    }

    card.appendChild(details);
    column.appendChild(card);
    bookmarkList.appendChild(column);
  });
}

function updateBookmarks()
{
  bookmarkCount.textContent = String(bookmarks.length);

  if (bookmarkList)
  {
    renderBookmarks();
  }

  if (bookmarkButton)
  {
    updateBookmarkButton();
  }
}

// Top Picks Request (the most watched shows with the best ratings)
async function loadTopPicks()
{
  topPicksList.replaceChildren();
  renderMessage(topPicksStatus, "Loading top picks...", "loading");

  try
  {
    const shows = await getShowsPage();

    // Keep the 40 most popular rated shows, then show the 8 with the best ratings
    const topPicks = shows
      .filter((show) => show.rating && show.rating.average)
      .sort((a, b) => (b.weight || 0) - (a.weight || 0))
      .slice(0, 40)
      .sort((a, b) => b.rating.average - a.rating.average)
      .slice(0, 8);

    if (topPicks.length === 0)
    {
      renderMessage(topPicksStatus, "No top picks are available right now.", "empty");
      return;
    }

    clearMessage(topPicksStatus);
    renderTopPicks(topPicks);
  }
  catch (error)
  {
    renderMessage(topPicksStatus, "The top picks could not be loaded. Check your connection and try again.", "error", () => loadTopPicks());
  }
}

function renderTopPicks(shows)
{
  shows.forEach((show) =>
  {
    const column = buildElement("div", "col-6 col-md-4 col-lg-3");
    const card = buildElement("article", "pick-card");
    const body = buildElement("div", "pick-body");

    if (show.image && show.image.medium)
    {
      const image = buildElement("img", "pick-image");
      image.src = secureUrl(show.image.medium);
      image.alt = `Poster for ${show.name}`;
      image.addEventListener("error", () =>
      {
        image.remove();
      });
      card.appendChild(image);
    }

    const rating = buildElement("p", "pick-rating");
    rating.appendChild(buildIcon("fa-solid fa-star"));
    rating.appendChild(document.createTextNode(`${Number(show.rating.average).toFixed(1)} / 10`));

    const genres = getGenres(show);
    const viewButton = buildElement("button", "btn btn-primary btn-sm");
    viewButton.type = "button";
    viewButton.setAttribute("aria-label", `View details for ${show.name}`);
    setButtonContent(viewButton, "fa-solid fa-eye", "View details");
    viewButton.addEventListener("click", () =>
    {
      selectShow(show);
    });

    const title = buildElement("h3", "h6 pick-title");
    const titleButton = buildElement("button", "pick-title-button", show.name);
    titleButton.type = "button";
    titleButton.setAttribute("aria-label", `View details for ${show.name}`);
    titleButton.addEventListener("click", () =>
    {
      selectShow(show);
    });
    title.appendChild(titleButton);

    body.appendChild(title);
    body.appendChild(rating);
    body.appendChild(buildElement("p", "pick-genres", genres.length > 0 ? genres.join(", ") : "No genres listed"));
    body.appendChild(viewButton);
    card.appendChild(body);
    column.appendChild(card);
    topPicksList.appendChild(column);
  });
}

function localDateString(date)
{
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

async function loadUpcomingShows()
{
  upcomingCarousel.classList.add("d-none");
  upcomingCarouselInner.replaceChildren();
  renderMessage(upcomingShowsStatus, "Loading upcoming shows...", "loading");

  try
  {
    const requests = [];
    for (let offset = 0; offset < 7; offset += 1)
    {
      const date = new Date();
      date.setDate(date.getDate() + offset);
      requests.push(fetch(`https://api.tvmaze.com/schedule?country=US&date=${localDateString(date)}`).then((response) =>
      {
        if (!response.ok)
        {
          throw new Error("Schedule request failed");
        }
        return response.json();
      }));
    }

    const scheduleDays = await Promise.all(requests);
    const showsById = new Map();
    scheduleDays.forEach((episodes) =>
    {
      episodes.forEach((episode) =>
      {
        if (episode.show && episode.show.id)
        {
          showsById.set(episode.show.id, episode.show);
        }
      });
    });

    const upcomingShows = Array.from(showsById.values()).slice(0, 9);
    if (upcomingShows.length === 0)
    {
      renderMessage(upcomingShowsStatus, "No upcoming shows are available right now.", "empty");
      return;
    }

    clearMessage(upcomingShowsStatus);
    renderUpcomingShows(upcomingShows);
  }
  catch (error)
  {
    renderMessage(upcomingShowsStatus, "Upcoming shows could not be loaded. Check your connection and try again.", "error", () => loadUpcomingShows());
  }
}

function renderUpcomingShows(shows)
{
  for (let start = 0; start < shows.length; start += 3)
  {
    const slide = buildElement("div", `carousel-item${start === 0 ? " active" : ""}`);
    const row = buildElement("div", "row g-4 upcoming-slide-row");

    shows.slice(start, start + 3).forEach((show) =>
    {
      const column = buildElement("div", "col-12 col-md-6 col-lg-4");
      const card = buildElement("article", "upcoming-card");

      if (show.image && show.image.medium)
      {
        const image = buildElement("img", "upcoming-image");
        image.src = secureUrl(show.image.medium);
        image.alt = `Poster for ${show.name}`;
        card.appendChild(image);
      }

      const body = buildElement("div", "upcoming-card-body");
      body.appendChild(buildElement("h3", "h5 upcoming-card-title", show.name));
      body.appendChild(buildElement("p", "upcoming-card-meta", getGenres(show).join(", ") || "No genres listed"));
      const viewButton = buildElement("button", "btn btn-primary btn-sm");
      viewButton.type = "button";
      setButtonContent(viewButton, "fa-solid fa-eye", "View show");
      viewButton.addEventListener("click", () => selectShow(show));
      body.appendChild(viewButton);
      card.appendChild(body);
      column.appendChild(card);
      row.appendChild(column);
    });

    slide.appendChild(row);
    upcomingCarouselInner.appendChild(slide);
  }

  upcomingCarousel.classList.remove("d-none");
}

// Events
if (searchForm)
{
  searchForm.addEventListener("submit", (event) =>
  {
    event.preventDefault();

    const query = searchInput.value.trim();

    if (query === "")
    {
      showBrowseResults();
      return;
    }

    searchShows(query);
  });
}

if (genreFilter && ratingFilter)
{
  genreFilter.addEventListener("change", () =>
  {
    browsePage = 1;
    renderFilteredResults();
  });
  ratingFilter.addEventListener("change", () =>
  {
    browsePage = 1;
    renderFilteredResults();
  });
}

if (yearPicker && yearFilter && yearPickerMenu && clearYearFilter)
{
  yearFilter.addEventListener("click", () =>
  {
    const isOpen = !yearPickerMenu.classList.contains("d-none");
    yearPickerMenu.classList.toggle("d-none", isOpen);
    yearFilter.setAttribute("aria-expanded", String(!isOpen));
  });

  clearYearFilter.addEventListener("click", () =>
  {
    selectedYear = "";
    browsePage = 1;
    updateYearPickerOptions();
    closeYearPicker();
    renderFilteredResults();
    yearFilter.focus();
  });

  yearPicker.addEventListener("keydown", (event) =>
  {
    if (event.key === "Escape")
    {
      closeYearPicker();
      yearFilter.focus();
    }
  });

  document.addEventListener("click", (event) =>
  {
    if (!yearPicker.contains(event.target))
    {
      closeYearPicker();
    }
  });

  updateYearPickerOptions();
}

if (tasteButton)
{
  tasteButton.addEventListener("click", toggleTaste);
}

if (bookmarkButton)
{
  bookmarkButton.addEventListener("click", toggleBookmark);
}

if (tasteChart)
{
  window.addEventListener("resize", drawChart);
}

if (showModal)
{
  showModal.addEventListener("shown.bs.modal", () => showTitle.focus());
}

updateTaste();
updateBookmarks();

if (searchForm)
{
  loadBrowseShows();
}

if (document.querySelector("#browsePage"))
{
  showBrowseResults();
}

if (tasteMatchesList)
{
  loadTasteMatches();
}

if (topPicksList)
{
  loadTopPicks();
}

if (upcomingCarousel)
{
  loadUpcomingShows();
}

if (showModal)
{
  openPendingShow();
}
