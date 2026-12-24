(() => {
  const languageKey = 'homepage-language';
  const languageSwitch = document.querySelector('.language-switch');
  const languageButtons = [...languageSwitch.querySelectorAll('button')];
  const textEntries = [...document.querySelectorAll('[data-en]')].map((element) => [element, element.textContent]);
  const labelEntries = [...document.querySelectorAll('[data-en-label]')].map((element) => [element, element.getAttribute('aria-label')]);
  const languageBlocks = [...document.querySelectorAll('[data-content-language]')];

  function applyLanguage(language) {
    document.documentElement.lang = language;
    const english = language === 'en';
    textEntries.forEach(([element, chinese]) => {
      element.textContent = english ? element.dataset.en : chinese;
    });
    labelEntries.forEach(([element, chinese]) => {
      element.setAttribute('aria-label', english ? element.dataset.enLabel : chinese);
    });
    languageBlocks.forEach((element) => {
      element.hidden = element.dataset.contentLanguage !== language;
    });
    languageButtons.forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.language === language));
    });
  }

  let initialLanguage = 'zh-CN';
  try {
    if (localStorage.getItem(languageKey) === 'en') initialLanguage = 'en';
  } catch {
    // The switch still works when storage is unavailable.
  }
  applyLanguage(initialLanguage);
  languageSwitch.hidden = false;
  languageButtons.forEach((button) => button.addEventListener('click', () => {
    const { language } = button.dataset;
    applyLanguage(language);
    updateTripLanguage();
    try {
      localStorage.setItem(languageKey, language);
    } catch {
      // The selected language stays active for this visit.
    }
    queueNavigationUpdate();
  }));

  const header = document.querySelector('.site-header');
  const navigation = [...document.querySelectorAll('.site-nav a')].map((link) => [link, document.querySelector(link.hash)]);
  let navigationFrame = 0;

  function updateNavigation() {
    navigationFrame = 0;
    const threshold = header.getBoundingClientRect().bottom + 24;
    let active = navigation[0][0];
    for (const [link, section] of navigation) {
      if (section.getBoundingClientRect().top > threshold) break;
      active = link;
    }
    const { scrollHeight, clientHeight } = document.documentElement;
    if (scrollHeight > clientHeight && scrollHeight - clientHeight - window.scrollY <= 2) {
      const linked = navigation.find(([link, section]) =>
        link.hash === window.location.hash && section.getBoundingClientRect().top >= threshold - 10);
      active = linked ? linked[0] : navigation.at(-1)[0];
    }
    for (const [link] of navigation) {
      if (link === active) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  }

  function queueNavigationUpdate() {
    if (!navigationFrame) navigationFrame = requestAnimationFrame(updateNavigation);
  }

  window.addEventListener('scroll', queueNavigationUpdate, { passive: true });
  window.addEventListener('resize', queueNavigationUpdate);
  window.addEventListener('hashchange', queueNavigationUpdate);
  if ('ResizeObserver' in window) new ResizeObserver(queueNavigationUpdate).observe(document.body);
  queueNavigationUpdate();

  const viewport = document.querySelector('.map-viewport');
  const layer = viewport.querySelector('.map-layer');
  const markers = viewport.querySelector('.map-markers');
  const controls = document.querySelector('.map-controls');
  const zoomIn = controls.querySelector('[data-map-action="in"]');
  const zoomOut = controls.querySelector('[data-map-action="out"]');
  const zoomReset = controls.querySelector('[data-map-action="reset"]');
  const zoomLevels = [1, 2, 4, 8, 16];
  let level = 0;
  let x = 0;
  let y = 0;
  let drag;
  let visibleWidth = viewport.clientWidth;
  let visibleHeight = viewport.clientHeight;
  let activeMarker;
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

  function renderMap() {
    const scale = zoomLevels[level];
    x = clamp(x, (1 - scale) * visibleWidth, 0);
    y = clamp(y, (1 - scale) * visibleHeight, 0);
    layer.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
    layer.style.setProperty('--marker-inverse', 1 / scale);
    viewport.classList.toggle('is-zoomed', level > 0);
    const focused = document.activeElement;
    zoomIn.disabled = level === zoomLevels.length - 1;
    zoomOut.disabled = level === 0;
    zoomReset.disabled = level === 0;
    if (level === 0 && (focused === zoomOut || focused === zoomReset)) zoomIn.focus({ preventScroll: true });
    if (zoomIn.disabled && focused === zoomIn) zoomOut.focus({ preventScroll: true });

    for (const marker of markers.children) {
      const left = Number(marker.dataset.left) * visibleWidth * scale + x;
      const top = Number(marker.dataset.top) * visibleHeight * scale + y;
      const onscreen = left >= 0 && left <= visibleWidth && top >= 0 && top <= visibleHeight;
      if (!onscreen && marker === focused) viewport.focus({ preventScroll: true });
      marker.tabIndex = onscreen ? 0 : -1;
    }
  }

  function changeZoom(delta) {
    const next = clamp(level + delta, 0, zoomLevels.length - 1);
    if (next === level) return;
    const ratio = zoomLevels[next] / zoomLevels[level];
    x = (x - visibleWidth / 2) * ratio + visibleWidth / 2;
    y = (y - visibleHeight / 2) * ratio + visibleHeight / 2;
    level = next;
    renderMap();
  }

  zoomIn.addEventListener('click', () => changeZoom(1));
  zoomOut.addEventListener('click', () => changeZoom(-1));
  zoomReset.addEventListener('click', () => {
    level = 0;
    x = y = 0;
    renderMap();
  });
  viewport.tabIndex = 0;
  viewport.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (['+', '=', 'Add'].includes(event.key)) changeZoom(1);
    else if (['-', '−', 'Subtract'].includes(event.key)) changeZoom(-1);
    else if (level > 0 && event.key === 'ArrowLeft') x += 36;
    else if (level > 0 && event.key === 'ArrowRight') x -= 36;
    else if (level > 0 && event.key === 'ArrowUp') y += 36;
    else if (level > 0 && event.key === 'ArrowDown') y -= 36;
    else return;
    event.preventDefault();
    renderMap();
  });

  viewport.addEventListener('pointerdown', (event) => {
    if (!level || drag || !event.isPrimary || event.button !== 0 || event.target.closest('.map-marker')) return;
    drag = { id: event.pointerId, left: event.clientX - x, top: event.clientY - y };
    viewport.setPointerCapture(event.pointerId);
    viewport.classList.add('is-dragging');
  });
  viewport.addEventListener('pointermove', (event) => {
    if (drag?.id !== event.pointerId) return;
    x = event.clientX - drag.left;
    y = event.clientY - drag.top;
    renderMap();
  });
  function endDrag(event) {
    if (drag?.id !== event.pointerId) return;
    drag = undefined;
    viewport.classList.remove('is-dragging');
  }
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) viewport.addEventListener(name, endDrag);

  function resizeMap() {
    const width = viewport.clientWidth;
    const height = viewport.clientHeight;
    if (visibleWidth) x *= width / visibleWidth;
    if (visibleHeight) y *= height / visibleHeight;
    visibleWidth = width;
    visibleHeight = height;
    renderMap();
  }
  if ('ResizeObserver' in window) new ResizeObserver(resizeMap).observe(viewport);
  else window.addEventListener('resize', resizeMap);
  renderMap();
  controls.hidden = false;

  const emptyMessage = document.getElementById('map-empty');
  const errorMessage = document.getElementById('map-error');
  const stats = document.querySelector('.map-stats');
  const detail = document.querySelector('.map-detail');
  const tripName = document.getElementById('trip-name');
  const tripDate = document.getElementById('trip-date');
  const tripNote = document.getElementById('trip-note');
  const countryFill = layer.querySelector('.map-country-fill');
  const cityList = document.querySelector('.map-city-list');
  const tripEntries = new Map();
  const validTypes = new Set(['travel', 'hiking', 'skiing']);
  const cleanText = (value) => typeof value === 'string' ? value.trim() : '';

  function readTrip(value) {
    if (!value || typeof value !== 'object') return null;
    const { lat, lng } = value;
    const name = cleanText(value.name);
    if (!name || !Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lng) || Math.abs(lng) > 180) return null;
    return {
      name, lat, lng,
      nameEn: cleanText(value.nameEn),
      type: validTypes.has(value.type) ? value.type : 'travel',
      city: cleanText(value.city),
      region: cleanText(value.region),
      date: cleanText(value.date),
      note: cleanText(value.note),
    };
  }

  function localizedName(trip) {
    return document.documentElement.lang === 'en' && trip.nameEn ? trip.nameEn : trip.name;
  }

  function updateTripLanguage() {
    for (const [marker, { trip, button }] of tripEntries) {
      const name = localizedName(trip);
      marker.setAttribute('aria-label', name);
      marker.title = name;
      if (button) button.textContent = name;
    }
    if (activeMarker) tripName.textContent = localizedName(tripEntries.get(activeMarker).trip);
  }

  function selectMarker(marker) {
    if (activeMarker) {
      activeMarker.setAttribute('aria-pressed', 'false');
      tripEntries.get(activeMarker).button?.setAttribute('aria-pressed', 'false');
    }
    activeMarker = marker;
    detail.hidden = !marker;
    if (!marker) return;
    const { trip, button } = tripEntries.get(marker);
    marker.setAttribute('aria-pressed', 'true');
    button?.setAttribute('aria-pressed', 'true');
    tripName.textContent = localizedName(trip);
    tripDate.textContent = trip.date;
    tripNote.textContent = trip.note;
  }

  function addMarker(trip) {
    const marker = document.createElement('button');
    const left = (trip.lng + 180) / 360;
    const top = (90 - trip.lat) / 180;
    marker.type = 'button';
    marker.className = 'map-marker';
    marker.dataset.type = trip.type;
    marker.dataset.left = left;
    marker.dataset.top = top;
    marker.style.left = `${left * 100}%`;
    marker.style.top = `${top * 100}%`;
    marker.setAttribute('aria-pressed', 'false');
    marker.addEventListener('click', () => selectMarker(activeMarker === marker ? undefined : marker));
    markers.append(marker);

    let button;
    if (trip.city) {
      const item = document.createElement('li');
      button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-pressed', 'false');
      button.addEventListener('click', () => {
        level = Math.max(level, zoomLevels.indexOf(8));
        const scale = zoomLevels[level];
        x = (.5 - left * scale) * visibleWidth;
        y = (.5 - top * scale) * visibleHeight;
        selectMarker(marker);
        renderMap();
      });
      item.append(button);
      cityList.append(item);
    }
    tripEntries.set(marker, { trip, button });
  }

  async function loadTripData() {
    try {
      const response = await fetch('footprints.json', { mode: 'same-origin', redirect: 'error' });
      if (!response.ok) throw new Error('Unable to load footprints');
      const data = await response.json();
      if (!Array.isArray(data)) throw new Error('Expected an array of footprints');
      const trips = data.map(readTrip).filter(Boolean);
      if (!trips.length) return;
      trips.forEach(addMarker);
      const count = (values) => new Set(values.filter(Boolean)).size;
      document.getElementById('city-count').textContent = count(trips.map((trip) => trip.city));
      document.getElementById('region-count').textContent = count(trips.map((trip) => trip.region));
      document.getElementById('ski-count').textContent = count(trips.filter((trip) => trip.type === 'skiing').map((trip) => trip.name));
      emptyMessage.hidden = true;
      countryFill.hidden = false;
      cityList.hidden = !cityList.childElementCount;
      stats.hidden = false;
      updateTripLanguage();
      renderMap();
    } catch {
      emptyMessage.hidden = true;
      errorMessage.hidden = false;
    }
  }

  loadTripData();
})();
