(() => {
  const STORAGE_KEY = 'atlas-personal-maps-v1';
  const IS_GITHUB_PAGES = location.hostname.endsWith('.github.io');
  const id = prefix => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const fresh = () => ({ activeGameId: 'game-1', games: [{ id: 'game-1', name: 'Mi primer juego', activeMapId: 'map-1', maps: [{ id: 'map-1', name: 'Mapa principal', image: null, markers: [] }], objects: [] }] });
  let data;
  try { data = JSON.parse(localStorage.getItem(STORAGE_KEY)) || fresh(); } catch { data = fresh(); }
  let folderStorageReady = false, savedDataSnapshot = null, savedContentSnapshot = null, unsavedChanges = false, pendingNavigation = null;
  if (!Array.isArray(data.games)) {
    const old = data;
    const maps = Array.isArray(old.maps) ? old.maps : [];
    if (!maps.length) maps.push({ id: old.activeMapId || 'map-1', name: 'Mapa principal', image: old.mapImage || null, markers: [] });
    const legacyPoints = Array.isArray(old.markers) ? old.markers : Array.isArray(old.points) ? old.points : [];
    if (legacyPoints.length && !maps.some(map => Array.isArray(map.markers) && map.markers.length)) maps[0].markers = legacyPoints;
    data = { activeGameId: 'game-1', games: [{ id: 'game-1', name: old.gameName || 'Mi primer juego', activeMapId: old.activeMapId, maps, objects: Array.isArray(old.objects) ? old.objects : Array.isArray(old.items) ? old.items : [] }] };
  }
  data.accentColor ||= '#c3ef72';
  data.secondaryColor ||= '#1d221e';
  data.backgroundColor ||= '#101311';
  data.panelColor ||= '#171b18';
  data.lineColor ||= '#2a302b';
  data.sidebarHidden = !!data.sidebarHidden;
  data.games.forEach(game => {
    if (!Array.isArray(game.maps)) game.maps = [];
    if (!Array.isArray(game.objects)) game.objects = Array.isArray(game.items) ? game.items : [];
    if (!game.maps.length) game.maps.push({ id: id('map'), name: 'Mapa principal', image: null, markers: [] });
    game.maps.forEach(map => { if (!Array.isArray(map.markers) || (!map.markers.length && Array.isArray(map.points) && map.points.length)) map.markers = Array.isArray(map.points) ? map.points : []; if (!Array.isArray(map.routes)) map.routes = []; map.image ||= null; });
    const loosePoints = Array.isArray(game.points) ? game.points : Array.isArray(game.markers) ? game.markers : [];
    loosePoints.forEach(point => { const targetMap = game.maps.find(map => map.id === point.mapId) || game.maps[0]; if (targetMap && !targetMap.markers.some(existing => existing.id === point.id)) targetMap.markers.push(point); });
  });
  data.activeGameId ||= data.games[0]?.id || null;
  let activeGame = data.games.find(g => g.id === data.activeGameId) || data.games[0] || null;
  data.activeGameId = activeGame?.id || null;
  let activeMap = activeGame ? (activeGame.maps.find(m => m.id === activeGame.activeMapId) || activeGame.maps[0]) : null;
  let editingMarkerId = null, editingObjectId = null, editingGameId = null, detailMarkerId = null, pendingIcon = null, pendingSymbol = null, pendingImage = null, pendingColor = null, pendingColorCustomized = false, pendingObjectImage = null, pendingGameCover = null, gameCreateSource = 'home', coverTargetGameId = null, showingHome = true, placing = false, drawingRoute = false, draftRoutePoints = [], zoom = 1, pan = { x: 0, y: 0 }, panGesture = null;
  const expandedMarkerCategories = new Set();
  const uiThemes = {
    atlas: { accent: '#c3ef72', secondary: '#202720', background: '#101311', panel: '#171b18', line: '#2a302b' },
    ocean: { accent: '#74d7e7', secondary: '#1d272c', background: '#101518', panel: '#171e22', line: '#29353a' },
    amethyst: { accent: '#c6a0ff', secondary: '#27212e', background: '#131017', panel: '#1b1720', line: '#342b3c' },
    ember: { accent: '#f0ad70', secondary: '#2b241d', background: '#17120e', panel: '#201912', line: '#3a2d20' },
    black: { accent: '#c3ef72', secondary: '#000000', background: '#000000', panel: '#050505', line: '#171717' }
  };

  const $ = id => document.getElementById(id);
  const els = {
    mapTitle: $('mapTitle'), mapList: $('mapList'), mapScene: $('mapScene'), gameLibrary: $('gameLibrary'), homeEmpty: $('homeEmpty'), homeView: $('homeView'), mainArea: $('mainArea'), mapImage: $('mapImage'), emptyMap: $('emptyMap'), viewport: $('mapViewport'), markersLayer: $('markersLayer'), routeLayer: $('routeLayer'), mapTip: $('mapTip'), pointCount: $('pointCount'), markerCount: $('markerCount'), routeCount: $('routeCount'), routeList: $('routeList'), markerList: $('markerList'), markerEmpty: $('markerEmpty'), objectCount: $('objectCount'), objectList: $('objectList'), markerSearch: $('markerSearch'), mapFile: $('mapFile'), imageFile: $('imageFile'), gameImageFile: $('gameImageFile'), backupFile: $('backupFile'), markerDialog: $('markerDialog'), markerForm: $('markerForm'), detailsDialog: $('markerDetailsDialog'), objectDialog: $('objectDialog'), objectForm: $('objectForm'), routeDialog: $('routeDialog'), routeForm: $('routeForm'), gameDialog: $('gameDialog'), gameForm: $('gameForm'), mapActionsDialog: $('mapActionsDialog'), mapActionsForm: $('mapActionsForm'), mapThemeDialog: $('mapThemeDialog'), leaveDialog: $('leaveDialog'), noticeDialog: $('noticeDialog')
  };
  const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  function applyAppearance() {
    const accent = data.accentColor || '#c3ef72', secondary = data.secondaryColor || '#1d221e';
    document.documentElement.style.setProperty('--lime', accent);
    document.documentElement.style.setProperty('--panel2', secondary);
    document.documentElement.style.setProperty('--bg', data.backgroundColor || '#101311');
    document.documentElement.style.setProperty('--panel', data.panelColor || '#171b18');
    document.documentElement.style.setProperty('--line', data.lineColor || '#2a302b');
    $('mapAccentPicker').value = accent; $('mapSecondaryPicker').value = secondary;
    document.querySelectorAll('[data-ui-theme]').forEach(button => {
      const theme = uiThemes[button.dataset.uiTheme], selected = !!theme && theme.accent === accent && theme.secondary === secondary && theme.background === (data.backgroundColor || '#101311') && theme.panel === (data.panelColor || '#171b18') && theme.line === (data.lineColor || '#2a302b');
      button.classList.toggle('selected', selected); button.setAttribute('aria-pressed', String(selected));
    });
  }
  const currentGame = () => activeGame;
  const currentMap = () => activeMap;
  function contentSnapshot(value = data) {
    const snapshot = JSON.parse(JSON.stringify(value));
    delete snapshot.activeGameId; delete snapshot.sidebarHidden; delete snapshot.updatedAt;
    snapshot.games?.forEach(game => { delete game.activeMapId; });
    return JSON.stringify(snapshot);
  }
  function formatUpdatedAt(value) {
    if (!value) return 'Sin fecha de actualización';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? 'Sin fecha de actualización' : `Última actualización: ${new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeStyle: 'short' }).format(date)}`;
  }
  function updateSaveStatus() {
    const label = $('lastUpdatedLabel'), hint = $('saveStatusHint'), button = $('saveProjectBtn');
    if (label) label.textContent = formatUpdatedAt(data.updatedAt);
    if (hint) hint.textContent = IS_GITHUB_PAGES ? 'Se guarda automáticamente en este navegador. Exporta un respaldo para llevarlo a otro equipo.' : unsavedChanges ? 'Tienes cambios sin guardar.' : folderStorageReady ? 'Cambios guardados en la carpeta del proyecto.' : 'Conecta el servidor para guardar en el proyecto.';
    if (button) { button.hidden = IS_GITHUB_PAGES; button.disabled = !unsavedChanges || !folderStorageReady; button.textContent = unsavedChanges ? 'Guardar cambios' : 'Todo guardado'; }
    $('appShell')?.classList.toggle('has-unsaved-changes', unsavedChanges);
  }
  function save() {
    if (IS_GITHUB_PAGES) {
      data.updatedAt = new Date().toISOString();
      const snapshot = JSON.stringify(data);
      try { localStorage.setItem(STORAGE_KEY, snapshot); } catch { /* caché opcional */ }
      savedDataSnapshot = snapshot; savedContentSnapshot = contentSnapshot(data); unsavedChanges = false;
      updateSaveStatus();
      return;
    }
    const snapshot = JSON.stringify(data);
    try { localStorage.setItem(STORAGE_KEY, snapshot); } catch { /* caché opcional */ }
    unsavedChanges = savedContentSnapshot !== null && contentSnapshot(data) !== savedContentSnapshot;
    updateSaveStatus();
  }
  async function persistToProject(snapshot) {
    if (!folderStorageReady) return false;
    try {
      const response = await fetch('/api/data', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: snapshot });
      if (!response.ok) throw new Error('No se pudo escribir el archivo local.');
      return true;
    } catch { folderStorageReady = false; return false; }
  }
  async function saveProject() {
    if (!folderStorageReady) { updateSaveStatus(); showNotice('No se pudo guardar', 'Atlas no está conectado con el almacenamiento del proyecto. Mantén abierto el servidor local y vuelve a intentarlo.'); return false; }
    data.updatedAt = new Date().toISOString();
    const snapshot = JSON.stringify(data);
    const saved = await persistToProject(snapshot);
    if (!saved) { updateSaveStatus(); showNotice('No se pudo guardar', 'Atlas no está conectado con el almacenamiento del proyecto. Mantén abierto el servidor local y vuelve a intentarlo.'); return false; }
    savedDataSnapshot = snapshot; savedContentSnapshot = contentSnapshot(data); unsavedChanges = false;
    try { localStorage.setItem(STORAGE_KEY, snapshot); } catch { /* caché opcional */ }
    updateSaveStatus();
    return true;
  }
  function restoreLastSavedData() {
    if (!savedDataSnapshot) return;
    data = JSON.parse(savedDataSnapshot);
    activeGame = data.games.find(game => game.id === data.activeGameId) || data.games[0] || null;
    activeMap = activeGame ? (activeGame.maps.find(map => map.id === activeGame.activeMapId) || activeGame.maps[0]) : null;
    unsavedChanges = false;
    try { localStorage.setItem(STORAGE_KEY, savedDataSnapshot); } catch { /* caché opcional */ }
    updateSaveStatus(); render();
  }
  function requestNavigation(action) {
    if (!unsavedChanges) { action(); return; }
    pendingNavigation = action;
    els.leaveDialog.showModal();
  }
  async function loadProjectData() {
    const forceDemo = new URLSearchParams(location.search).get('demo') === '1';
    if (forceDemo || (IS_GITHUB_PAGES && !localStorage.getItem(STORAGE_KEY))) {
      try {
        const sitePath = location.pathname.endsWith('/') ? location.pathname : `${location.pathname}/`;
        const response = await fetch(`${sitePath}demo/atlas-demo.json`);
        if (!response.ok) throw new Error('No se pudo cargar la demo.');
        const backup = await response.json();
        data = backup.data || backup;
        activeGame = data.games.find(game => game.id === data.activeGameId) || data.games[0] || null;
        data.activeGameId = activeGame?.id || null;
        activeMap = activeGame ? (activeGame.maps.find(map => map.id === activeGame.activeMapId) || activeGame.maps[0]) : null;
        data.updatedAt ||= new Date().toISOString();
        savedDataSnapshot = JSON.stringify(data); savedContentSnapshot = contentSnapshot(data); unsavedChanges = false;
        try { localStorage.setItem(STORAGE_KEY, savedDataSnapshot); } catch { /* caché opcional */ }
        updateSaveStatus(); render();
        return;
      } catch { /* Si la demo no está disponible, intenta abrir Atlas normalmente. */ }
    }
    try {
      const response = await fetch('/api/data');
      if (!response.ok) throw new Error('Servidor local no disponible');
      const result = await response.json();
      folderStorageReady = true;
      if (result.data) { data = result.data; data.updatedAt ||= result.modifiedAt || null; }
      else {
        data.updatedAt ||= new Date().toISOString();
        const migration = await fetch('/api/data', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
        if (!migration.ok) throw new Error('No se pudo inicializar el almacenamiento del proyecto');
      }
      data.accentColor ||= '#c3ef72';
      data.secondaryColor ||= '#1d221e';
      data.backgroundColor ||= '#101311';
      data.panelColor ||= '#171b18';
      data.lineColor ||= '#2a302b';
      if (!Array.isArray(data.games)) data = fresh();
      activeGame = data.games.find(game => game.id === data.activeGameId) || data.games[0] || null;
      data.activeGameId = activeGame?.id || null;
      activeMap = activeGame ? (activeGame.maps.find(map => map.id === activeGame.activeMapId) || activeGame.maps[0]) : null;
      savedDataSnapshot = JSON.stringify(data); savedContentSnapshot = contentSnapshot(data); unsavedChanges = false;
      try { localStorage.setItem(STORAGE_KEY, savedDataSnapshot); } catch { /* caché opcional */ }
      updateSaveStatus(); render();
    } catch {
      folderStorageReady = false;
      updateSaveStatus();
    }
  }  function showNotice(title, text) { $('noticeTitle').textContent = title; $('noticeText').textContent = text; els.noticeDialog.showModal(); }
  function compressFile(file, maxSide = 1800, quality = .84, preservePng = false) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type.startsWith('image/')) return reject(new Error('Selecciona una imagen.'));
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('El archivo no es una imagen válida.'));
        img.onload = () => {
          const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
          const canvas = document.createElement('canvas'); canvas.width = Math.max(1, Math.round(img.width * scale)); canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d'); ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(maxSide <= 256 || (preservePng && file.type === 'image/png') ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', quality));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }
  function mapImageBounds() {
    const v = els.viewport.getBoundingClientRect(), img = els.mapScene.getBoundingClientRect();
    return { left: img.left - v.left, top: img.top - v.top, width: img.width, height: img.height };
  }
  function defaultSymbol(category) { return category === 'Lugar' ? '⌂' : category === 'Misión' ? '⚑' : category === 'Coleccionable' ? '✦' : category === 'Recurso' ? '◆' : category === 'NPC' ? '♙' : '⌖'; }
  function defaultMarkerColor(category) { return ({ Lugar: '#c3ef72', Coleccionable: '#58d6c0', 'Misión': '#ffbd69', Recurso: '#79b8ff', NPC: '#c69bff', Secreto: '#ff7e73', Personalizada: '#f48fb1' })[category] || '#c3ef72'; }
  function categoryArtwork(category) {
    const art = {
      Lugar: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540"><defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#517f91"/><stop offset="1" stop-color="#d9ae78"/></linearGradient><linearGradient id="ground" x2="0" y2="1"><stop stop-color="#68775a"/><stop offset="1" stop-color="#263c35"/></linearGradient></defs><rect width="960" height="540" fill="url(#sky)"/><circle cx="730" cy="150" r="65" fill="#f4d590" opacity=".9"/><path d="M0 330 170 190l135 128 140-170 175 190 145-148 195 157v193H0Z" fill="#435c58"/><path d="m0 370 170-95 110 98 180-150 160 150 140-106 200 120v153H0Z" fill="#344c47"/><path d="M0 384q180-42 335 8t300-5 325 12v141H0Z" fill="url(#ground)"/><path d="M0 470q190-57 390-7t570-18v95H0Z" fill="#253b34"/><path d="M410 390V286l70-60 70 60v112" fill="#bc9a70"/><path d="M391 294 480 216l89 78" fill="none" stroke="#e3c392" stroke-width="20" stroke-linejoin="round"/><rect x="438" y="315" width="36" height="75" rx="3" fill="#31423d"/><rect x="495" y="302" width="32" height="32" fill="#d8c399"/><path d="M0 420h960" stroke="#d7bd8c" stroke-opacity=".35" stroke-width="3"/><g fill="#d6be8a" opacity=".7"><circle cx="120" cy="415" r="4"/><circle cx="185" cy="445" r="3"/><circle cx="800" cy="410" r="4"/><circle cx="670" cy="450" r="3"/></g></svg>`,
      NPC: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540"><defs><linearGradient id="back" x2="1" y2="1"><stop stop-color="#57446e"/><stop offset="1" stop-color="#253c4a"/></linearGradient><linearGradient id="coat" x2="0" y2="1"><stop stop-color="#bc9b72"/><stop offset="1" stop-color="#695947"/></linearGradient></defs><rect width="960" height="540" fill="url(#back)"/><circle cx="770" cy="110" r="92" fill="#dbb777" opacity=".17"/><path d="M110 540q22-170 198-196h344q180 34 198 196" fill="url(#coat)"/><path d="m350 354 130 112 130-112 47 186H304Z" fill="#283b43"/><path d="M374 181q14-114 106-114t106 114v67q-17 111-106 111T374 248Z" fill="#d7ad87"/><path d="M366 189q-7-141 114-141 110 0 113 139l-31-19-26-67q-67 57-169 59Z" fill="#382f36"/><path d="M403 224q20-16 40 0m74 0q20-16 40 0" fill="none" stroke="#39343a" stroke-width="9" stroke-linecap="round"/><path d="M445 292q35 26 70 0" fill="none" stroke="#8f5550" stroke-width="8" stroke-linecap="round"/><path d="M478 242v23" stroke="#b77e68" stroke-width="7" stroke-linecap="round"/><path d="M110 540q35-111 160-151l210 110 210-110q124 34 160 151" fill="none" stroke="#e2c394" stroke-opacity=".45" stroke-width="5"/></svg>`
    }[category];
    return art ? `data:image/svg+xml,${encodeURIComponent(art)}` : null;
  }
  function safeMarkerColor(color, category) { return /^#[0-9a-f]{6}$/i.test(color || '') ? color : defaultMarkerColor(category); }
  function updateMapTransform() {
    if (!els.mapImage.naturalWidth || !els.mapImage.naturalHeight) return;
    const viewport = els.viewport.getBoundingClientRect();
    const fit = Math.min(viewport.width / els.mapImage.naturalWidth, viewport.height / els.mapImage.naturalHeight);
    els.mapScene.style.width = `${els.mapImage.naturalWidth * fit}px`;
    els.mapScene.style.height = `${els.mapImage.naturalHeight * fit}px`;
    els.mapScene.style.transform = `translate(-50%,-50%) translate(${pan.x}px,${pan.y}px) scale(${zoom})`;
    placeMarkers();
    renderRoutes();
  }
  function render() {
    renderHome();
    applyAppearance();
    els.homeView.hidden = !showingHome;
    els.mainArea.hidden = showingHome;
    $('appShell').classList.toggle('home-active', showingHome);
    if (showingHome) return;
    const map = currentMap();
    $('appShell').classList.toggle('sidebar-collapsed', data.sidebarHidden);
    $('activeGameContext').textContent = activeGame.name;
    $('activeGameContext').title = `Juego seleccionado: ${activeGame.name}`;
    els.mapTitle.textContent = map.name;
    els.mapScene.hidden = !map.image; els.emptyMap.hidden = !!map.image;
    if (map.image && els.mapImage.src !== map.image) els.mapImage.src = map.image;
    updateMapTransform();
    $('zoomLabel').textContent = `${Math.round(zoom * 100)}%`;
    els.mapList.innerHTML = activeGame.maps.map(m => `<div class="map-item-row"><button class="map-item ${m.id === map.id ? 'active' : ''}" data-map="${escapeHTML(m.id)}"><span class="mini-map">▧</span><span>${escapeHTML(m.name)}</span></button><button class="map-edit-button" data-edit-map="${escapeHTML(m.id)}" title="Editar ${escapeHTML(m.name)}" aria-label="Editar mapa">✎</button></div>`).join('');
    els.mapList.querySelectorAll('[data-map]').forEach(button => button.addEventListener('click', () => { endPlace(); activeMap = activeGame.maps.find(m => m.id === button.dataset.map); activeGame.activeMapId = activeMap.id; zoom = 1; pan = { x: 0, y: 0 }; $('sidebar').classList.remove('open'); save(); render(); }));
    els.mapList.querySelectorAll('[data-edit-map]').forEach(button => button.addEventListener('click', () => openMapDialog('edit', activeGame.maps.find(m => m.id === button.dataset.editMap))));
    els.pointCount.textContent = `${map.markers.length} ${map.markers.length === 1 ? 'punto' : 'puntos'} en este mapa`;
    els.markerCount.textContent = map.markers.length; els.markerEmpty.hidden = map.markers.length > 0;
    map.routes ||= [];
    els.routeCount.textContent = map.routes.length;
    els.routeList.innerHTML = map.routes.length ? map.routes.map(route => `<div class="route-row"><span class="route-swatch" style="--route-color:${safeRouteColor(route.color)}"></span><span class="route-name" title="${escapeHTML(route.name)}">${escapeHTML(route.name)}</span><button type="button" data-delete-route="${escapeHTML(route.id)}" title="Eliminar ruta" aria-label="Eliminar ruta ${escapeHTML(route.name)}">×</button></div>`).join('') : '<small>Aún no hay rutas.</small>';
    els.routeList.querySelectorAll('[data-delete-route]').forEach(button => button.addEventListener('click', () => { const route = map.routes.find(item => item.id === button.dataset.deleteRoute); if (!route || !confirm(`¿Eliminar la ruta “${route.name}”?`)) return; map.routes = map.routes.filter(item => item.id !== route.id); save(); render(); }));
    const otherMapWithPoints = activeGame.maps.find(item => item.id !== map.id && item.markers.length);
    $('markerEmptyTitle').textContent = otherMapWithPoints ? 'Hay puntos en otro mapa' : 'Aún no hay puntos en este mapa';
    $('markerEmptyHint').textContent = otherMapWithPoints ? `Abre “${otherMapWithPoints.name}” para verlos.` : 'Pulsa “Colocar punto” y luego elige un sitio del plano.';
    $('markerEmptyOtherMap').hidden = !otherMapWithPoints;
    $('markerEmptyOtherMap').textContent = 'Ver mapa con puntos';
    const term = els.markerSearch.value.trim().toLowerCase();
    const markers = map.markers.filter(m => `${m.name} ${m.category} ${m.description}`.toLowerCase().includes(term));
    const categoryInfo = { Lugar: ['Lugares', '⌂'], Coleccionable: ['Hallazgos', '✦'], 'Misión': ['Misiones', '⚑'], Recurso: ['Recursos', '◆'], NPC: ['NPC', '♙'], Secreto: ['Peligros y secretos', '☠'], Personalizada: ['Otros', '⊙'] };
    map.hiddenCategories ||= [];
    const groups = new Map();
    markers.forEach(marker => { const [label, symbol] = categoryInfo[marker.category] || [marker.category || 'Otros', defaultSymbol(marker.category)]; if (!groups.has(label)) groups.set(label, { symbol, category: marker.category, markers: [] }); groups.get(label).markers.push(marker); });
    els.markerList.innerHTML = [...groups].map(([label, group]) => {
      const open = term || expandedMarkerCategories.has(label);
      const hidden = map.hiddenCategories.includes(group.category);
      return `<section class="marker-category-group ${open ? 'expanded' : ''}"><div class="marker-category-heading"><button type="button" class="marker-category-toggle" data-category-toggle="${escapeHTML(label)}" aria-expanded="${open}"><span class="category-symbol">${escapeHTML(group.symbol)}</span><b>${escapeHTML(label)}</b><span class="count-pill">${group.markers.length}</span><span class="category-chevron">⌄</span></button><button type="button" class="category-visibility ${hidden ? 'is-hidden' : ''}" data-category-visibility="${escapeHTML(group.category)}" aria-pressed="${!hidden}" title="${hidden ? 'Mostrar' : 'Ocultar'} ${escapeHTML(label)} en el mapa" aria-label="${hidden ? 'Mostrar' : 'Ocultar'} categoría ${escapeHTML(label)}">${hidden ? '◌' : '◉'}</button></div><div class="marker-category-items" ${open ? '' : 'hidden'}>${group.markers.map(m => `<div class="marker-row ${m.visited ? 'marker-row-visited' : ''}" data-marker="${escapeHTML(m.id)}"><span class="marker-icon">${m.icon ? `<img src="${m.icon}" alt=""/>` : escapeHTML(m.symbol || defaultSymbol(m.category))}</span><span class="marker-row-info"><b>${escapeHTML(m.name)}</b><small>${escapeHTML(m.category)}${m.visited ? ' · Visitado' : ''}</small></span><button class="row-more ${m.visited ? 'visited-state' : ''}" data-visit="${escapeHTML(m.id)}" title="${m.visited ? 'Quitar visitado' : 'Marcar visitado'}" aria-label="${m.visited ? 'Visitado, quitar estado' : 'Marcar como visitado'}">${m.visited ? '✓' : '○'}</button><button class="row-delete" data-delete-marker="${escapeHTML(m.id)}" title="Eliminar punto" aria-label="Eliminar ${escapeHTML(m.name)}">×</button></div>`).join('')}</div></section>`;
    }).join('');
    els.markerList.querySelectorAll('[data-category-toggle]').forEach(button => button.addEventListener('click', () => { const label = button.dataset.categoryToggle; if (expandedMarkerCategories.has(label)) expandedMarkerCategories.delete(label); else expandedMarkerCategories.add(label); render(); }));
    els.markerList.querySelectorAll('[data-category-visibility]').forEach(button => button.addEventListener('click', () => { const category = button.dataset.categoryVisibility; if (map.hiddenCategories.includes(category)) map.hiddenCategories = map.hiddenCategories.filter(item => item !== category); else map.hiddenCategories.push(category); save(); render(); }));
    els.markerList.querySelectorAll('[data-marker]').forEach(row => row.addEventListener('click', event => { if (event.target.closest('[data-visit],[data-delete-marker]')) return; const m = map.markers.find(x => x.id === row.dataset.marker); if (m) openMarkerDetails(m); }));
    els.markerList.querySelectorAll('[data-visit]').forEach(button => button.addEventListener('click', event => { event.stopPropagation(); const m = map.markers.find(x => x.id === button.dataset.visit); m.visited = !m.visited; save(); render(); }));
    els.markerList.querySelectorAll('[data-delete-marker]').forEach(button => button.addEventListener('click', event => { event.stopPropagation(); const marker = map.markers.find(item => item.id === button.dataset.deleteMarker); if (marker) deleteMarker(marker); }));
    els.objectCount.textContent = activeGame.objects.length;
    $('objectEmpty').hidden = activeGame.objects.length > 0;
    $('objectEmpty').innerHTML = '<span>Aún no hay objetos registrados en este juego.</span>';
    els.objectList.innerHTML = activeGame.objects.map(o => { const linkedPoint = activeGame.maps.flatMap(item => item.markers).find(marker => marker.id === o.relatedMarkerId); return `<div class="object-row ${o.found ? 'object-row-found' : ''}" data-object="${escapeHTML(o.id)}"><span class="object-thumb">${o.image ? `<img src="${o.image}" alt=""/>` : '◈'}</span><span class="object-info"><b>${escapeHTML(o.name)}</b><small>${o.found ? 'Encontrado' : 'Pendiente'}${linkedPoint ? ` · ${escapeHTML(linkedPoint.name)}` : ''}${o.description ? ' · ' + escapeHTML(o.description) : ''}</small></span><button type="button" class="object-found-toggle ${o.found ? 'is-found' : ''}" data-object-found="${escapeHTML(o.id)}" aria-label="${o.found ? 'Marcar como pendiente' : 'Marcar como encontrado'}: ${escapeHTML(o.name)}" title="${o.found ? 'Marcar como pendiente' : 'Marcar como encontrado'}">${o.found ? '✓' : '○'}</button><button type="button" class="object-edit" data-edit-object="${escapeHTML(o.id)}" aria-label="Editar ${escapeHTML(o.name)}" title="Editar objeto">✎</button></div>`; }).join('');
    els.objectList.querySelectorAll('[data-object-found]').forEach(button => button.addEventListener('click', event => { event.stopPropagation(); const object = activeGame.objects.find(item => item.id === button.dataset.objectFound); if (!object) return; object.found = !object.found; save(); render(); }));
    els.objectList.querySelectorAll('[data-edit-object]').forEach(button => button.addEventListener('click', event => { event.stopPropagation(); const object = activeGame.objects.find(item => item.id === button.dataset.editObject); if (object) openObjectForm(object); }));
    placeMarkers();
  }
  function renderHome() {
    els.homeEmpty.hidden = data.games.length > 0;
    els.gameLibrary.innerHTML = data.games.map(game => `<article class="library-game-card"><button class="library-game-open" data-open-game="${escapeHTML(game.id)}"><span class="library-cover">${game.cover ? `<img src="${game.cover}" alt=""/>` : '🎮'}</span><span class="library-game-info"><b>${escapeHTML(game.name)}</b><small>${game.maps.length} ${game.maps.length === 1 ? 'mapa' : 'mapas'}</small></span><span class="open-arrow">↗</span></button><div class="library-game-actions"><button data-rename-game="${escapeHTML(game.id)}">✎ Renombrar</button><button data-cover-game="${escapeHTML(game.id)}">▧ Cambiar imagen</button><button class="delete-game-button" data-delete-game="${escapeHTML(game.id)}" title="Eliminar juego">× Eliminar</button></div></article>`).join('');
    els.gameLibrary.querySelectorAll('[data-open-game]').forEach(button => button.addEventListener('click', () => { activeGame = data.games.find(g => g.id === button.dataset.openGame); activeMap = activeGame.maps.find(m => m.id === activeGame.activeMapId) || activeGame.maps[0]; data.activeGameId = activeGame.id; showingHome = false; save(); render(); }));
    els.gameLibrary.querySelectorAll('[data-rename-game]').forEach(button => button.addEventListener('click', event => { event.stopPropagation(); const game = data.games.find(g => g.id === button.dataset.renameGame); if (game) openGameDialog('home', game); }));
    els.gameLibrary.querySelectorAll('[data-cover-game]').forEach(button => button.addEventListener('click', () => { coverTargetGameId = button.dataset.coverGame; els.gameImageFile.click(); }));
    els.gameLibrary.querySelectorAll('[data-delete-game]').forEach(button => button.addEventListener('click', event => {
      event.stopPropagation();
      const game = data.games.find(item => item.id === button.dataset.deleteGame);
      if (!game) return;
      const pointCount = game.maps.reduce((total, map) => total + map.markers.length, 0);
      const routeCount = game.maps.reduce((total, map) => total + (map.routes || []).length, 0);
      const details = [`${game.maps.length} ${game.maps.length === 1 ? 'mapa' : 'mapas'}`, `${pointCount} ${pointCount === 1 ? 'punto' : 'puntos'}`, `${game.objects.length} ${game.objects.length === 1 ? 'objeto' : 'objetos'}`];
      if (routeCount) details.push(`${routeCount} ${routeCount === 1 ? 'ruta' : 'rutas'}`);
      if (!confirm(`¿Eliminar “${game.name}” y todo su contenido (${details.join(', ')})? Esta acción no se puede deshacer. Después podrás agregar otro juego o importar un respaldo.`)) return;
      data.games = data.games.filter(item => item.id !== game.id);
      if (activeGame?.id === game.id) {
        activeGame = data.games[0] || null;
        activeMap = activeGame ? (activeGame.maps.find(map => map.id === activeGame.activeMapId) || activeGame.maps[0]) : null;
        data.activeGameId = activeGame?.id || null;
      }
      if (!data.games.length) showingHome = true;
      save(); render();
    }));
  }
  function safeRouteColor(color) { return /^#[0-9a-f]{6}$/i.test(color || '') ? color : '#79b8ff'; }
  function routeScreenPoint(point, bounds) { return `${bounds.left + point.x * bounds.width},${bounds.top + point.y * bounds.height}`; }
  function renderRoutes() {
    if (!els.routeLayer) return;
    const width = els.viewport.clientWidth, height = els.viewport.clientHeight;
    els.routeLayer.setAttribute('viewBox', `0 0 ${width} ${height}`); els.routeLayer.innerHTML = '';
    const map = currentMap(); if (!map?.image || !width || !height) return;
    const bounds = mapImageBounds();
    (map.routes || []).forEach(route => {
      if (!Array.isArray(route.points) || route.points.length < 2) return;
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
      line.setAttribute('points', route.points.map(point => routeScreenPoint(point, bounds)).join(' ')); line.setAttribute('fill', 'none'); line.setAttribute('stroke', safeRouteColor(route.color)); line.setAttribute('stroke-width', '4'); line.setAttribute('stroke-linecap', 'round'); line.setAttribute('stroke-linejoin', 'round'); line.setAttribute('vector-effect', 'non-scaling-stroke'); line.setAttribute('opacity', '.9');
      const title = document.createElementNS('http://www.w3.org/2000/svg', 'title'); title.textContent = route.name; line.append(title); els.routeLayer.append(line);
    });
    if (drawingRoute && draftRoutePoints.length > 1) {
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
      line.setAttribute('points', draftRoutePoints.map(point => routeScreenPoint(point, bounds)).join(' ')); line.setAttribute('fill', 'none'); line.setAttribute('stroke', '#c3ef72'); line.setAttribute('stroke-width', '4'); line.setAttribute('stroke-dasharray', '7 5'); line.setAttribute('stroke-linecap', 'round'); line.setAttribute('stroke-linejoin', 'round'); line.setAttribute('vector-effect', 'non-scaling-stroke'); line.setAttribute('opacity', '.95'); els.routeLayer.append(line);
    }
  }
  function placeMarkers() {
    const map = currentMap(); els.markersLayer.innerHTML = '';
    if (!map.image) { renderRoutes(); return; }
    map.hiddenCategories ||= [];
    const bounds = mapImageBounds();
    map.markers.forEach(m => {
      if (map.hiddenCategories.includes(m.category)) return;
      const pin = document.createElement('button'); pin.className = `marker-pin ${m.visited ? 'visited' : ''}`; pin.title = m.name; pin.style.left = `${bounds.left + m.x * bounds.width}px`; pin.style.top = `${bounds.top + m.y * bounds.height}px`; pin.style.setProperty('--marker-color', safeMarkerColor(m.color, m.category));
      pin.setAttribute('aria-label', `${m.name}${m.visited ? ' · Visitado' : ''}`); pin.title = `${m.name}${m.visited ? ' · Visitado' : ''}`;
      pin.innerHTML = `${m.icon ? `<img src="${m.icon}" alt=""/>` : `<span class="pin-symbol">${escapeHTML(m.symbol || defaultSymbol(m.category))}</span>`}${m.visited ? '<span class="pin-visited-badge" aria-hidden="true">✓</span>' : ''}`;
      pin.addEventListener('click', e => { e.stopPropagation(); if (drawingRoute) { draftRoutePoints.push({ x: m.x, y: m.y }); updateRouteTip(); renderRoutes(); } else openMarkerDetails(m); }); els.markersLayer.append(pin);
    });
    renderRoutes();
  }
  function beginPlace() {
    if (!currentMap().image) return showNotice('Primero carga un plano', 'Para colocar un punto, carga una imagen del mapa. Después haz clic en el lugar que quieras marcar.');
    drawingRoute = false; draftRoutePoints = []; placing = true; els.viewport.classList.add('placing'); $('mapTipText').textContent = 'Haz clic en el plano para colocar tu punto'; $('undoRoute').hidden = true; $('saveRoute').hidden = true; els.mapTip.hidden = false;
  }
  function beginRoute() {
    if (!currentMap().image) return showNotice('Primero carga un plano', 'Para crear una ruta, carga una imagen del mapa. Después marca los tramos con varios clics.');
    placing = false; drawingRoute = true; draftRoutePoints = []; els.viewport.classList.remove('placing'); $('mapTipText').textContent = 'Haz clic varias veces para dibujar el recorrido'; $('undoRoute').hidden = false; $('saveRoute').hidden = false; $('saveRoute').disabled = true; els.mapTip.hidden = false; renderRoutes();
  }
  function updateRouteTip() { $('undoRoute').disabled = draftRoutePoints.length === 0; $('saveRoute').disabled = draftRoutePoints.length < 2; $('mapTipText').textContent = `${draftRoutePoints.length} tramos marcados · agrega al menos 2 puntos`; }
  function endPlace() { placing = false; drawingRoute = false; draftRoutePoints = []; els.viewport.classList.remove('placing'); els.mapTip.hidden = true; renderRoutes(); }
  function openMarkerForm(marker = null, isNew = false, coords = null) {
    editingMarkerId = marker?.id || null; pendingIcon = marker?.icon || null; pendingSymbol = marker?.symbol || defaultSymbol(marker?.category || 'Lugar'); pendingImage = marker?.image || null; pendingColorCustomized = !!marker?.colorCustomized; pendingColor = safeMarkerColor(marker?.color, marker?.category || 'Lugar');
    const form = els.markerForm; form.reset();
    $('dialogEyebrow').textContent = marker ? 'PUNTO DEL MAPA' : 'NUEVO PUNTO'; $('dialogTitle').textContent = marker ? 'Editar punto' : 'Crear punto'; $('saveMarker').textContent = marker ? 'Guardar cambios' : 'Guardar punto';
    form.elements.name.value = marker?.name || ''; form.elements.category.value = marker?.category || 'Lugar'; form.elements.description.value = marker?.description || '';
    $('iconChoices').querySelectorAll('[data-symbol]').forEach(button => button.classList.toggle('selected', button.dataset.symbol === pendingSymbol && button.dataset.category === form.elements.category.value));
    showIconPreview(); updateMarkerImagePreview(); $('deleteMarkerFromForm').hidden = !marker; $('markerColor').value = pendingColor;
    els.markerDialog.dataset.new = isNew ? 'true' : 'false'; els.markerDialog.dataset.x = coords?.x ?? marker?.x ?? ''; els.markerDialog.dataset.y = coords?.y ?? marker?.y ?? '';
    els.markerDialog.showModal();
  }
  function showIconPreview() { const preview = $('iconPreview'); preview.innerHTML = pendingIcon ? `<img src="${pendingIcon}" alt=""/>` : escapeHTML(pendingSymbol || '⌖'); }
  function updateMarkerImagePreview() { showPreview($('imagePreview'), pendingImage || categoryArtwork(els.markerForm.elements.category.value), '▧'); $('clearImage').hidden = !pendingImage; }
  function openMarkerDetails(marker) {
    detailMarkerId = marker.id;
    $('detailsName').textContent = marker.name;
    $('detailsCategory').textContent = `${marker.category}${marker.visited ? ' · Visitado' : ''}`;
    $('detailsIcon').innerHTML = marker.icon ? `<img src="${marker.icon}" alt=""/>` : escapeHTML(marker.symbol || defaultSymbol(marker.category));
    $('detailsDescription').textContent = marker.description || 'Todavía no agregaste una descripción.';
    const image = $('detailsImage'), detailArtwork = marker.image || categoryArtwork(marker.category); image.hidden = !detailArtwork; if (detailArtwork) image.src = detailArtwork; image.alt = marker.image ? `Imagen de ${marker.name}` : `Ilustración predeterminada de ${marker.category}`;
    const linkedObjects = activeGame.objects.filter(object => object.relatedMarkerId === marker.id);
    $('detailsObjectCount').textContent = linkedObjects.length;
    $('detailsNoObjects').hidden = linkedObjects.length > 0;
    $('detailsObjectList').innerHTML = linkedObjects.map(object => `<div class="details-object ${object.found ? 'object-row-found' : ''}"><button type="button" class="details-object-open" data-related-object="${escapeHTML(object.id)}"><span class="details-object-thumb">${object.image ? `<img src="${object.image}" alt=""/>` : '◈'}</span><span class="details-object-info"><b>${escapeHTML(object.name)}</b><small><span data-related-state>${object.found ? 'Encontrado' : 'Pendiente'}</span>${object.description ? ` · ${escapeHTML(object.description)}` : ''}</small></span><span class="details-object-edit">✎</span></button><button type="button" class="object-found-toggle ${object.found ? 'is-found' : ''}" data-related-found="${escapeHTML(object.id)}" aria-label="${object.found ? 'Marcar como pendiente' : 'Marcar como encontrado'}: ${escapeHTML(object.name)}" title="${object.found ? 'Marcar como pendiente' : 'Marcar como encontrado'}">${object.found ? '✓' : '○'}</button></div>`).join('');
    $('detailsObjectList').querySelectorAll('[data-related-object]').forEach(button => button.addEventListener('click', () => { const object = activeGame.objects.find(item => item.id === button.dataset.relatedObject); if (!object) return; els.detailsDialog.close(); openObjectForm(object); }));
    $('detailsObjectList').querySelectorAll('[data-related-found]').forEach(button => button.addEventListener('click', event => {
      event.stopPropagation(); const object = activeGame.objects.find(item => item.id === button.dataset.relatedFound); if (!object) return;
      object.found = !object.found; save(); render();
      const row = button.closest('.details-object'); row.classList.toggle('object-row-found', object.found);
      row.querySelector('[data-related-state]').textContent = object.found ? 'Encontrado' : 'Pendiente';
      button.classList.toggle('is-found', object.found); button.textContent = object.found ? '✓' : '○';
      button.title = object.found ? 'Marcar como pendiente' : 'Marcar como encontrado';
      button.setAttribute('aria-label', `${button.title}: ${object.name}`);
    }));
    $('visitDetail').textContent = marker.visited ? 'Quitar visitado' : 'Marcar visitado';
    els.detailsDialog.showModal();
  }
  function deleteMarker(marker) {
    if (!confirm(`¿Eliminar el punto “${marker.name}”?`)) return;
    activeGame.maps.forEach(map => { map.markers = map.markers.filter(item => item.id !== marker.id); });
    activeGame.objects.forEach(object => { if (object.relatedMarkerId === marker.id) object.relatedMarkerId = null; });
    if (detailMarkerId === marker.id) detailMarkerId = null;
    if (els.markerDialog.open) els.markerDialog.close();
    if (els.detailsDialog.open) els.detailsDialog.close();
    save(); render();
  }
  function showPreview(container, src, fallback) { container.innerHTML = src ? `<img src="${src}" alt=""/>` : fallback; }
  function openObjectForm(object = null) { editingObjectId = object?.id || null; pendingObjectImage = object?.image || null; els.objectForm.reset(); els.objectForm.elements.name.value = object?.name || ''; els.objectForm.elements.description.value = object?.description || ''; els.objectForm.elements.found.checked = !!object?.found; showPreview($('objectImagePreview'), pendingObjectImage, '▧'); $('clearObjectImage').hidden = !pendingObjectImage; const select = $('objectRelatedMarker'); select.innerHTML = '<option value="">Sin asociar</option>'; activeGame.maps.forEach(map => map.markers.forEach(marker => { const option = document.createElement('option'); option.value = marker.id; option.textContent = `${marker.name} · ${map.name} · ${marker.category}`; select.append(option); })); select.value = object?.relatedMarkerId || ''; $('objectDialogTitle').textContent = object ? 'Editar objeto' : 'Registrar objeto'; $('saveObject').textContent = object ? 'Guardar cambios' : 'Guardar objeto'; els.objectDialog.showModal(); }
  function renderMapAfterImage() { requestAnimationFrame(() => { placeMarkers(); }); }

  $('emptyUpload').addEventListener('click', () => els.mapFile.click());
  els.mapImage.addEventListener('load', () => { updateMapTransform(); placeMarkers(); });
  els.mapFile.addEventListener('change', async () => { const file = els.mapFile.files[0]; els.mapFile.value = ''; if (!file) return; try { currentMap().image = await compressFile(file, 2600, .88); zoom = 1; pan = { x: 0, y: 0 }; save(); render(); renderMapAfterImage(); } catch { showNotice('No se pudo cargar el plano', 'Prueba con una imagen PNG, JPG o WEBP.'); } });
  $('placeModeBtn').addEventListener('click', beginPlace); $('routeModeBtn').addEventListener('click', beginRoute); $('cancelPlace').addEventListener('click', endPlace);
  $('undoRoute').addEventListener('click', () => { draftRoutePoints.pop(); updateRouteTip(); renderRoutes(); });
  $('saveRoute').addEventListener('click', () => { if (draftRoutePoints.length < 2) return; els.routeForm.reset(); els.routeForm.elements.name.value = `Ruta ${(currentMap().routes || []).length + 1}`; els.routeDialog.showModal(); });
  els.routeForm.addEventListener('submit', event => { if (event.submitter?.value === 'cancel') return; event.preventDefault(); if (draftRoutePoints.length < 2) return; const name = els.routeForm.elements.name.value.trim(); if (!name) return; const map = currentMap(); map.routes ||= []; map.routes.push({ id: id('route'), name, color: safeRouteColor(els.routeForm.elements.color.value), points: draftRoutePoints.map(point => ({ ...point })) }); els.routeDialog.close(); endPlace(); save(); render(); });
  els.viewport.addEventListener('click', e => {
    if (e.target.closest('.map-tip,.map-zoom')) return;
    const viewport = els.viewport.getBoundingClientRect(), width = els.mapScene.offsetWidth, height = els.mapScene.offsetHeight;
    const x = ((e.clientX - (viewport.left + viewport.width / 2 + pan.x)) / zoom + width / 2) / width;
    const y = ((e.clientY - (viewport.top + viewport.height / 2 + pan.y)) / zoom + height / 2) / height;
    if (!width || !height) return;
    if (x < 0 || y < 0 || x > 1 || y > 1) return;
    if (drawingRoute) { draftRoutePoints.push({ x, y }); updateRouteTip(); renderRoutes(); return; }
    if (placing) { endPlace(); openMarkerForm(null, true, { x, y }); }
  });
  els.viewport.addEventListener('wheel', event => {
    if (!currentMap().image) return;
    event.preventDefault();
    const rect = els.viewport.getBoundingClientRect();
    const cursorX = event.clientX - (rect.left + rect.width / 2), cursorY = event.clientY - (rect.top + rect.height / 2);
    const nextZoom = Math.max(.5, Math.min(3, zoom * Math.exp(-event.deltaY * .001)));
    const ratio = nextZoom / zoom;
    pan.x = cursorX - (cursorX - pan.x) * ratio; pan.y = cursorY - (cursorY - pan.y) * ratio; zoom = nextZoom;
    updateMapTransform(); $('zoomLabel').textContent = `${Math.round(zoom * 100)}%`;
  }, { passive: false });
  $('iconUpload').addEventListener('click', () => { $('imageFile').dataset.target = 'icon'; $('imageFile').click(); });
  $('iconChoices').querySelectorAll('[data-symbol]').forEach(button => button.addEventListener('click', () => { pendingSymbol = button.dataset.symbol; pendingIcon = null; els.markerForm.elements.category.value = button.dataset.category; if (!pendingColorCustomized) { pendingColor = defaultMarkerColor(button.dataset.category); $('markerColor').value = pendingColor; } $('iconChoices').querySelectorAll('[data-symbol]').forEach(item => item.classList.toggle('selected', item === button)); showIconPreview(); updateMarkerImagePreview(); }));
  els.markerForm.elements.category.addEventListener('change', updateMarkerImagePreview);
  $('markerColor').addEventListener('input', () => { pendingColor = $('markerColor').value; pendingColorCustomized = true; });
  $('resetMarkerColor').addEventListener('click', () => { pendingColorCustomized = false; pendingColor = defaultMarkerColor(els.markerForm.elements.category.value); $('markerColor').value = pendingColor; });
  $('imagePick').addEventListener('click', e => { if (e.target.id === 'clearImage') return; $('imageFile').dataset.target = 'marker'; $('imageFile').click(); });
  $('clearImage').addEventListener('click', e => { e.stopPropagation(); pendingImage = null; updateMarkerImagePreview(); });
  $('objectImagePick').addEventListener('click', e => { if (e.target.id === 'clearObjectImage') return; $('imageFile').dataset.target = 'object'; $('imageFile').click(); });
  $('clearObjectImage').addEventListener('click', e => { e.stopPropagation(); pendingObjectImage = null; showPreview($('objectImagePreview'), null, '▧'); e.currentTarget.hidden = true; });
  els.imageFile.addEventListener('change', async () => { const file = els.imageFile.files[0], target = els.imageFile.dataset.target; els.imageFile.value = ''; if (!file) return; try { const value = await compressFile(file, target === 'icon' ? 256 : 1100, .82); if (target === 'icon') { pendingIcon = value; pendingSymbol = null; showIconPreview(); } else if (target === 'marker') { pendingImage = value; updateMarkerImagePreview(); } else { pendingObjectImage = value; showPreview($('objectImagePreview'), value, '▧'); $('clearObjectImage').hidden = false; } } catch { showNotice('No se pudo cargar la imagen', 'Prueba con un archivo PNG, JPG o WEBP.'); } });
  els.markerForm.addEventListener('submit', e => {
    if (e.submitter?.value === 'cancel') return;
    e.preventDefault(); const form = els.markerForm, isNew = els.markerDialog.dataset.new === 'true';
    const marker = editingMarkerId ? currentMap().markers.find(m => m.id === editingMarkerId) : { id: id('point'), x: Number(els.markerDialog.dataset.x), y: Number(els.markerDialog.dataset.y), visited: false };
    marker.name = form.elements.name.value.trim(); marker.category = form.elements.category.value; marker.description = form.elements.description.value.trim(); marker.icon = pendingIcon; marker.symbol = pendingSymbol || defaultSymbol(marker.category); marker.image = pendingImage; marker.color = safeMarkerColor(pendingColor, marker.category); marker.colorCustomized = pendingColorCustomized;
    if (isNew) currentMap().markers.push(marker); save(); els.markerDialog.close(); render();
  });
  $('deleteMarkerFromForm').addEventListener('click', () => { const marker = currentMap().markers.find(item => item.id === editingMarkerId); if (marker) deleteMarker(marker); });
  $('addObject').addEventListener('click', openObjectForm);
  els.objectForm.addEventListener('submit', e => { if (e.submitter?.value === 'cancel') return; e.preventDefault(); const form = els.objectForm; const object = editingObjectId ? activeGame.objects.find(item => item.id === editingObjectId) : null; const values = { name: form.elements.name.value.trim(), description: form.elements.description.value.trim(), relatedMarkerId: form.elements.relatedMarkerId.value || null, image: pendingObjectImage, found: form.elements.found.checked }; if (object) Object.assign(object, values); else activeGame.objects.unshift({ id: id('object'), ...values }); editingObjectId = null; save(); els.objectDialog.close(); render(); });
  $('closeDetails').addEventListener('click', () => els.detailsDialog.close());
  $('editDetail').addEventListener('click', () => { const marker = currentMap().markers.find(m => m.id === detailMarkerId); els.detailsDialog.close(); if (marker) openMarkerForm(marker, false); });
  $('visitDetail').addEventListener('click', () => { const marker = currentMap().markers.find(m => m.id === detailMarkerId); if (!marker) return; marker.visited = !marker.visited; save(); render(); openMarkerDetails(marker); });
  function openMapDialog(mode, map = activeMap) {
    const editing = mode === 'edit';
    if (editing && map) { activeMap = map; activeGame.activeMapId = map.id; placing = false; save(); render(); }
    els.mapActionsDialog.dataset.mode = editing ? 'edit' : 'create';
    $('mapDialogTitle').textContent = editing ? 'Editar mapa' : 'Crear mapa';
    $('mapDialogSubtitle').textContent = editing ? 'Actualiza el nombre, la descripción o el plano de este mapa.' : 'Agrega un mapa secundario a este juego.';
    $('newMapField').hidden = editing; $('editMapFields').hidden = !editing;
    $('mapDialogSave').value = editing ? 'saveMap' : 'create';
    $('mapDialogSave').textContent = editing ? 'Guardar cambios' : '＋ Crear mapa';
    $('newMapName').value = ''; $('editMapName').value = editing ? activeMap.name : '';
    $('editMapDescription').value = editing ? (activeMap.description || '') : '';
    $('deleteMapButton').hidden = !editing;
    $('deleteMapButton').disabled = activeGame.maps.length <= 1;
    $('deleteMapButton').title = activeGame.maps.length <= 1 ? 'El juego debe conservar al menos un mapa.' : 'Eliminar este mapa';
    els.mapActionsDialog.showModal();
  }
  $('addMap').addEventListener('click', () => openMapDialog('create'));
  $('exportMapButton').addEventListener('click', exportCurrentMap);
  function exportCurrentMap() {
    const map = activeMap; if (!map) return;
    const markerIds = new Set((map.markers || []).map(marker => marker.id));
    const packageData = {
      format: 'atlas-map-package', version: 1, exportedAt: new Date().toISOString(),
      gameName: activeGame.name,
      map: JSON.parse(JSON.stringify(map)),
      objects: activeGame.objects.filter(object => markerIds.has(object.relatedMarkerId)).map(object => JSON.parse(JSON.stringify(object)))
    };
    const slug = `${activeGame.name}-${map.name}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'atlas-mapa';
    const blob = new Blob([JSON.stringify(packageData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob), anchor = document.createElement('a');
    anchor.href = url; anchor.download = `${slug}.atlas.json`; anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  $('deleteMapButton').addEventListener('click', () => {
    const map = activeMap;
    if (!map || activeGame.maps.length <= 1) return;
    const points = map.markers || [], pointIds = new Set(points.map(marker => marker.id));
    const linkedObjects = activeGame.objects.filter(object => pointIds.has(object.relatedMarkerId)).length;
    const detail = `${points.length} ${points.length === 1 ? 'punto' : 'puntos'}${linkedObjects ? ` y ${linkedObjects} ${linkedObjects === 1 ? 'objeto asociado' : 'objetos asociados'}` : ''}`;
    if (!confirm(`¿Eliminar el mapa “${map.name}” junto con su plano y ${detail}? Esta acción no se puede deshacer.`)) return;
    activeGame.objects.forEach(object => { if (pointIds.has(object.relatedMarkerId)) object.relatedMarkerId = null; });
    activeGame.maps = activeGame.maps.filter(item => item.id !== map.id);
    activeMap = activeGame.maps.find(item => item.id === activeGame.activeMapId) || activeGame.maps[0];
    activeGame.activeMapId = activeMap.id; zoom = 1; pan = { x: 0, y: 0 }; placing = false;
    save(); els.mapActionsDialog.close(); render();
  });
  $('markerEmptyOtherMap').addEventListener('click', () => { const next = activeGame.maps.find(item => item.id !== activeMap.id && item.markers.length); if (!next) return; activeMap = next; activeGame.activeMapId = next.id; zoom = 1; pan = { x: 0, y: 0 }; save(); render(); });
  els.mapActionsForm.addEventListener('submit', event => {
    const action = event.submitter?.value;
    if (action === 'cancel') return;
    event.preventDefault();
    if (action === 'saveMap') {
      const name = $('editMapName').value.trim(); if (!name) { $('editMapName').focus(); return; }
      activeMap.name = name; activeMap.description = $('editMapDescription').value.trim(); save(); els.mapActionsDialog.close(); render(); return;
    }
    if (action === 'create' && !$('newMapName').value.trim()) { $('newMapName').focus(); return; }
    els.mapActionsDialog.close();
    if (action === 'upload') { els.mapFile.click(); return; }
    const name = $('newMapName').value.trim(); if (!name) return;
    const map = { id: id('map'), name, image: null, markers: [] }; activeGame.maps.push(map); activeMap = map; activeGame.activeMapId = map.id; save(); render();
  });
  function openGameDialog(source = 'home', game = null) { gameCreateSource = source; editingGameId = game?.id || null; pendingGameCover = game?.cover || null; coverTargetGameId = null; els.gameForm.reset(); els.gameForm.elements.name.value = game?.name || ''; showPreview($('gameImagePreview'), pendingGameCover, '🎮'); $('clearGameImage').hidden = !pendingGameCover; $('gameDialogEyebrow').textContent = game ? 'BIBLIOTECA DE JUEGOS' : 'NUEVO JUEGO'; $('gameDialogTitle').textContent = game ? 'Renombrar juego' : 'Agregar juego'; $('saveGame').textContent = game ? 'Guardar cambios' : 'Crear juego'; els.gameDialog.showModal(); }
  $('homeAddGame').addEventListener('click', () => openGameDialog('home'));
  $('homeAppearanceBtn').addEventListener('click', () => els.mapThemeDialog.showModal());
  $('emptyAddGame').addEventListener('click', () => openGameDialog('home'));
  $('emptyImportBackup').addEventListener('click', () => els.backupFile.click());
  $('gameImagePick').addEventListener('click', event => { if (event.target.id !== 'clearGameImage') els.gameImageFile.click(); });
  $('clearGameImage').addEventListener('click', event => { event.stopPropagation(); pendingGameCover = null; showPreview($('gameImagePreview'), null, '🎮'); event.currentTarget.hidden = true; });
  els.gameImageFile.addEventListener('change', async () => { const file = els.gameImageFile.files[0]; els.gameImageFile.value = ''; if (!file) return; try { const cover = await compressFile(file, 700, .86, true); if (coverTargetGameId) { const game = data.games.find(g => g.id === coverTargetGameId); if (game) game.cover = cover; coverTargetGameId = null; save(); renderHome(); } else { pendingGameCover = cover; showPreview($('gameImagePreview'), cover, '🎮'); $('clearGameImage').hidden = false; } } catch { showNotice('No se pudo cargar la imagen', 'Prueba con un PNG, JPG o WEBP.'); } });
  els.gameForm.addEventListener('submit', event => { if (event.submitter?.value === 'cancel') return; event.preventDefault(); const name = els.gameForm.elements.name.value.trim(); if (!name) return; if (editingGameId) { const game = data.games.find(item => item.id === editingGameId); if (game) { game.name = name; game.cover = pendingGameCover; } editingGameId = null; } else { const game = { id: id('game'), name, cover: pendingGameCover, activeMapId: null, maps: [{ id: id('map'), name: 'Mapa principal', image: null, markers: [] }], objects: [] }; game.activeMapId = game.maps[0].id; data.games.push(game); if (gameCreateSource === 'map') { activeGame = game; activeMap = game.maps[0]; data.activeGameId = game.id; showingHome = false; } else { showingHome = true; } } $('sidebar').classList.remove('open'); save(); els.gameDialog.close(); render(); });
  els.markerSearch.addEventListener('input', render); $('zoomIn').addEventListener('click', () => { zoom = Math.min(3, zoom + .15); render(); }); $('zoomOut').addEventListener('click', () => { zoom = Math.max(.5, zoom - .15); render(); }); $('fitMap').addEventListener('click', () => { zoom = 1; pan = { x: 0, y: 0 }; render(); });
  $('mapHelp').addEventListener('click', () => showNotice('Cómo usar el mapa', 'Carga una imagen del plano, elige “Colocar punto” y haz clic en el lugar deseado. Los puntos guardan su posición relativa al plano y se mantienen al cambiar de tamaño o acercar la vista. El registro de objetos funciona por separado.'));
  $('mapThemeBtn').addEventListener('click', () => els.mapThemeDialog.showModal());
  $('closeMapTheme').addEventListener('click', () => els.mapThemeDialog.close());
  $('mapAccentPicker').addEventListener('input', () => { data.accentColor = $('mapAccentPicker').value; applyAppearance(); save(); });
  $('mapSecondaryPicker').addEventListener('input', () => { data.secondaryColor = $('mapSecondaryPicker').value; applyAppearance(); save(); });
  document.querySelectorAll('[data-ui-theme]').forEach(button => button.addEventListener('click', () => { const theme = uiThemes[button.dataset.uiTheme]; if (!theme) return; data.accentColor = theme.accent; data.secondaryColor = theme.secondary; data.backgroundColor = theme.background; data.panelColor = theme.panel; data.lineColor = theme.line; applyAppearance(); save(); }));
  $('menuToggle').addEventListener('click', () => {
    if (window.matchMedia('(max-width: 820px)').matches) $('sidebar').classList.toggle('open');
    else { data.sidebarHidden = !data.sidebarHidden; save(); render(); }
  });
  $('collapseSidebar').addEventListener('click', () => {
    if (window.matchMedia('(max-width: 820px)').matches) $('sidebar').classList.remove('open');
    else { data.sidebarHidden = true; save(); render(); }
  });
  $('closeSidebar').addEventListener('click', () => $('sidebar').classList.remove('open'));
  $('homeButton').addEventListener('click', () => requestNavigation(() => { showingHome = true; $('sidebar').classList.remove('open'); render(); }));
  $('homeButtonMap').addEventListener('click', () => requestNavigation(() => { showingHome = true; render(); }));
  $('emptyUploadButton').addEventListener('click', () => $('mapFile').click());
  $('addObjectMap').addEventListener('click', openObjectForm);
  $('saveProjectBtn').addEventListener('click', saveProject);
  $('stayEditingTop').addEventListener('click', () => { pendingNavigation = null; els.leaveDialog.close(); });
  $('stayEditing').addEventListener('click', () => { pendingNavigation = null; els.leaveDialog.close(); });
  $('discardChanges').addEventListener('click', () => { restoreLastSavedData(); els.leaveDialog.close(); const action = pendingNavigation; pendingNavigation = null; action?.(); });
  $('saveAndLeave').addEventListener('click', async event => {
    const button = event.currentTarget; button.disabled = true; button.textContent = 'Guardando…';
    const saved = await saveProject();
    button.disabled = false; button.textContent = 'Guardar y salir';
    if (!saved) return;
    els.leaveDialog.close(); const action = pendingNavigation; pendingNavigation = null; action?.();
  });
  els.leaveDialog.addEventListener('cancel', () => { pendingNavigation = null; });
  window.addEventListener('beforeunload', event => { if (!unsavedChanges) return; event.preventDefault(); event.returnValue = ''; });
  $('exportBtn').addEventListener('click', exportBackup); $('importBtn').addEventListener('click', () => els.backupFile.click());
  function exportBackup() { const blob = new Blob([JSON.stringify({ format: 'atlas-backup', version: 1, exportedAt: new Date().toISOString(), data }, null, 2)], { type: 'application/json' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'atlas-respaldo.json'; a.click(); URL.revokeObjectURL(url); }
  els.backupFile.addEventListener('change', async () => { const file = els.backupFile.files[0]; els.backupFile.value = ''; if (!file) return; try { const backup = JSON.parse(await file.text()); let next = backup.data || backup; if (!Array.isArray(next.games)) { if (!Array.isArray(next.maps) || !Array.isArray(next.objects)) throw new Error('Formato incorrecto'); next = { activeGameId: 'game-1', games: [{ id: 'game-1', name: next.gameName || 'Mi primer juego', activeMapId: next.activeMapId, maps: next.maps, objects: next.objects }] }; } if (!next.games.length) throw new Error('Sin juegos'); next.accentColor ||= '#c3ef72'; next.games.forEach(g => { if (!Array.isArray(g.maps)) g.maps = []; if (!Array.isArray(g.objects)) g.objects = []; if (!g.maps.length) g.maps.push({ id: id('map'), name: 'Mapa principal', markers: [], image: null }); g.maps.forEach(m => { if (!Array.isArray(m.markers)) m.markers = Array.isArray(m.points) ? m.points : []; }); }); data = next; activeGame = data.games.find(g => g.id === data.activeGameId) || data.games[0]; activeMap = activeGame.maps.find(m => m.id === activeGame.activeMapId) || activeGame.maps[0]; save(); render(); showNotice('Respaldo importado', 'Tus juegos, mapas, puntos y registros se cargaron correctamente.'); } catch { showNotice('No se pudo importar', 'Elige un respaldo Atlas válido en formato JSON.'); } });
  $('driveBtn').addEventListener('click', () => showNotice('Respaldo en Google Drive', 'La conexión directa con Google Drive requiere configurar una aplicación de Google y su autorización. Por ahora puedes usar “Exportar respaldo” y guardar atlas-respaldo.json en tu Drive. Luego podrás importarlo desde aquí.'));
  els.viewport.addEventListener('pointerdown', event => {
    if (!currentMap().image || placing || event.target.closest('.marker-pin,.map-zoom,.map-tip')) return;
    panGesture = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, x: pan.x, y: pan.y };
    els.viewport.classList.add('is-panning'); els.viewport.setPointerCapture(event.pointerId); event.preventDefault();
  });
  els.viewport.addEventListener('pointermove', event => {
    if (!panGesture || panGesture.pointerId !== event.pointerId) return;
    pan.x = panGesture.x + event.clientX - panGesture.startX; pan.y = panGesture.y + event.clientY - panGesture.startY; updateMapTransform(); event.preventDefault();
  });
  const finishPan = event => { if (panGesture && panGesture.pointerId === event.pointerId) { panGesture = null; els.viewport.classList.remove('is-panning'); } };
  els.viewport.addEventListener('pointerup', finishPan); els.viewport.addEventListener('pointercancel', finishPan);
  window.addEventListener('resize', updateMapTransform);
  render();
  loadProjectData();
})();

