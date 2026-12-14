(() => {
  "use strict";
  const proxyActivationKey = "mango-proxy-shortcut-activated";
  let proxyActivated = false;
  try { proxyActivated = localStorage.getItem(proxyActivationKey) === "yes"; } catch {}
  function makeProxyShortcut() {
    const proxyShortcut = document.createElement("a");
    proxyShortcut.className = "os-proxy-shortcut";
    proxyShortcut.href = "https://newly-struck-tried-independence.trycloudflare.com/";
    proxyShortcut.setAttribute("aria-label", "Open proxy");
    proxyShortcut.addEventListener("click", event => {
      if (event.detail === 0 && !proxyActivated) {
        event.preventDefault();
        return;
      }
      proxyActivated = true;
      try { localStorage.setItem(proxyActivationKey, "yes"); } catch {}
    });
    return proxyShortcut;
  }
  const homeProxySlot = document.getElementById("mangoHomeProxySlot");
  if (homeProxySlot) homeProxySlot.append(makeProxyShortcut());
  if (typeof MangoLab === "undefined") return;
  const M = MangoLab;
  const { E, B, I, S, L, R, app, get, set, open, close, toast } = M;
  const $ = id => document.getElementById(id);
  const hub = [
    ["friends", "Friends Chat", "💬"], ["school", "School Chat", "🏫"],
    ["alerts", "Inbox", "✉"], ["ai", "Mango AI", "✦"],
    ["account", "Mango Account", "🥭"], ["updates", "Updates", "📋"]
  ].map(([route, title, icon]) => ({id: "hub-" + route, route, title, icon, category: "Mango"}));
  const labels = {
    "game-library": "Games", "code-playground": "Code", records: "Records", music: "Music",
    "os-recorder": "Voice Recorder", "pixel-art": "Paint", "os-notepad": "Notepad",
    "os-clock": "Clock", "os-camera": "Camera", terminal2: "Terminal", "os-style": "Themes",
    "os-app-links": "Links", "os-shell-settings": "Settings", "os-browser": "Browser", files2: "Files"
  };
  const defaults = ["game-library", "hub-friends", "hub-alerts", "hub-ai", "code-playground",
    "records", "music", "hub-school", "os-recorder", "pixel-art", "os-notepad", "os-calculator",
    "os-clock", "calendar", "os-camera", "terminal2", "hub-account", "os-style", "os-app-links",
    "hub-updates", "os-browser", "os-drive", "os-writer", "files2"];
  const dockPins = ["os-browser", "hub-friends", "hub-alerts", "hub-account", "game-library", "files2", "os-shell-settings"];
  const walls = ["Mango, Apple & Banana", "Mango Grove", "Aurora", "Sunset", "Ocean", "Midnight", "Paper"];
  const catalog = () => [...M.apps, ...hub];
  const lookup = id => M.apps.find(entry => entry.id === id) || hub.find(entry => entry.id === id);
  const label = entry => labels[entry.id] || entry.title;
  const system = () => ({wall: walls[0], pinned: defaults, desktopNames: ["Main", "Play", "Create", "Study"], ...get("os-shell-settings", {})});
  const update = settings => set("os-shell-settings", settings);
  let mode = false;
  let panelKind = "";
  let dragged = null;
  let weatherRequest = 0;

  async function weather(place, cityQuery) {
    const request = ++weatherRequest;
    const fetchData = async url => {
      const response = await fetch(url, {credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(8000)});
      if (!response.ok) throw Error("Weather service unavailable");
      return response.json();
    };
    try {
      if (cityQuery) {
        const matches = await fetchData("https://geocoding-api.open-meteo.com/v1/search?count=1&name=" + encodeURIComponent(cityQuery));
        if (request !== weatherRequest) return;
        const city = matches.results?.[0];
        if (!city) return toast("City not found.");
        place = {name: city.name + ", " + city.country_code, latitude: city.latitude, longitude: city.longitude};
      }
      const params = new URLSearchParams({latitude: place.latitude, longitude: place.longitude, current: "temperature_2m,weather_code"});
      const forecast = await fetchData("https://api.open-meteo.com/v1/forecast?" + params);
      if (request !== weatherRequest) return;
      const reading = forecast.current;
      if (!Number.isFinite(reading?.temperature_2m)) throw Error();
      const code = reading.weather_code;
      const symbol = code === 0 ? "☀️" : code <= 3 ? "🌤️" : code <= 48 ? "🌫️" : code >= 95 ? "⛈️" : (code >= 71 && code <= 77 || code >= 85) ? "🌨️" : "🌧️";
      $("osTemperature").textContent = symbol + " " + Math.round(reading.temperature_2m) + "°C";
      $("osCity").textContent = place.name;
      if (cityQuery) update({...system(), weatherPlace: place});
    } catch {
      if (request !== weatherRequest || !mode) return;
      if (cityQuery) toast("Couldn’t load weather for that city.");
      else { $("osTemperature").textContent = "—"; $("osCity").textContent = place.name + " · offline"; }
    }
  }

  function hubLink(entry) {
    const link = E("a");
    link.href = "./index.html#mango-" + entry.route;
    link.target = "_blank";
    link.rel = "noopener";
    return link;
  }

  function dismiss() {
    if ($("osPanel").open) $("osPanel").close();
    panelKind = "";
  }

  function launch(id) {
    dismiss();
    open(id);
  }

  function tileIcon(entry) {
    const glyph = E("span", entry.icon, "os-glyph");
    glyph.setAttribute("aria-hidden", "true");
    let hue = 0;
    for (const char of entry.id) hue = (hue * 31 + char.charCodeAt(0)) % 360;
    glyph.style.setProperty("--hue", hue);
    return glyph;
  }

  function shortcut(entry, style, action) {
    const button = entry.route ? hubLink(entry) : B("", action || (() => launch(entry.id)));
    if (entry.route) button.onclick = dismiss;
    button.className = style;
    button.title = entry.title + (entry.route ? " (opens in a new tab)" : "");
    button.setAttribute("aria-label", button.title);
    button.append(tileIcon(entry), E("span", label(entry), "os-caption"));
    return button;
  }

  function drawGrid() {
    const settings = system();
    $("osWallpaper").dataset.wall = settings.wall;
    const items = settings.pinned.map(lookup).filter(Boolean).map(entry => {
      const icon = shortcut(entry, "os-icon");
      icon.draggable = true;
      icon.ondragstart = event => {
        dragged = entry.id;
        event.dataTransfer.setData("text/plain", entry.id);
      };
      icon.ondragend = () => { dragged = null; };
      icon.ondragover = event => event.preventDefault();
      icon.ondrop = event => {
        event.preventDefault();
        if (!dragged || dragged === entry.id) return;
        const pinned = system().pinned.filter(id => id !== dragged);
        pinned.splice(pinned.indexOf(entry.id), 0, dragged);
        update({...system(), pinned});
        drawGrid();
      };
      return icon;
    });
    $("osIcons").replaceChildren(...items);
  }

  function setDockVisibility() {
    const hidden = Boolean(system().dockHidden);
    $("osDock").hidden = hidden;
    $("osDockToggle").setAttribute("aria-pressed", String(!hidden));
    $("mangoDesktop").classList.toggle("dock-hidden", hidden);
  }

  function drawDock() {
    const tasks = M.desktop.tasks().filter(task => task.space === M.desktop.get());
    const active = tasks.find(task => task.focused && !task.minimized);
    $("osActive").textContent = active ? active.title : system().desktopNames[M.desktop.get()];
    const ids = new Set([...dockPins, ...tasks.map(task => task.id)]);
    const buttons = [...ids].map(id => {
      const task = tasks.find(item => item.id === id);
      const button = shortcut(lookup(id), "os-dock-icon", () => {
        if (task?.focused && !task.minimized) M.desktop.minimize(id);
        else launch(id);
      });
      button.classList.toggle("running", Boolean(task));
      button.classList.toggle("current", task?.focused && !task.minimized);
      return button;
    });
    $("osDockApps").replaceChildren(...buttons, makeProxyShortcut());
    setDockVisibility();
  }

  function refresh() {
    drawGrid();
    drawDock();
  }

  function toggle(next) {
    mode = Boolean(next);
    dismiss();
    document.body.classList.toggle("mango-desktop-mode", mode);
    $("mangoDesktop").hidden = !mode;
    $("osDock").hidden = !mode;
    document.title = mode ? "Mango OS — Desktop" : "Mango Workspace";
    history.replaceState(history.state, "", location.pathname + location.search + (mode ? "#desktop" : ""));
    if (mode) {
      refresh();
      if (system().weatherPlace) weather(system().weatherPlace);
      if (!sessionStorage.getItem("mango-desktop-entered")) showWelcome();
    } else {
      M.desktop.switch(0);
      $("desktopStart").focus();
    }
  }

  function showWelcome() {
    dismiss();
    $("osWelcome").showModal();
    $("osContinue").focus();
  }

  function panel(kind) {
    const dialog = $("osPanel");
    dismiss();
    panelKind = kind;
    dialog.className = "os-panel os-" + kind;
    dialog.replaceChildren();
    const heading = {launchpad: "Launchpad", search: "Search", controls: "Control Center"}[kind];
    dialog.setAttribute("aria-label", heading);
    if (kind === "controls") controls(dialog);
    else appPicker(dialog, kind === "search");
    dialog.showModal();
    (dialog.querySelector("input") || dialog.querySelector("button"))?.focus();
  }

  function appPicker(dialog, spotlight) {
    const search = I("search", "", spotlight ? "Search apps or enter a URL…" : "Search apps");
    search.setAttribute("aria-label", "Search apps");
    const filter = S(["All apps", "Favorites", "Recent", ...new Set(catalog().map(entry => entry.category))]);
    filter.setAttribute("aria-label", "Filter apps");
    const results = E("div", null, "os-results");
    const bar = E("div", null, "os-picker-bar");
    bar.append(search);
    if (!spotlight) bar.append(filter);
    bar.append(B("Close", dismiss));
    if (!spotlight) dialog.append(E("h2", "Launchpad"));
    dialog.append(bar, results);
    function draw() {
      const query = search.value.trim().toLowerCase();
      const recent = get("os-history", []);
      let entries = catalog().filter(entry =>
        (label(entry) + " " + entry.title).toLowerCase().includes(query) &&
        (filter.value === "All apps" || filter.value === entry.category ||
        filter.value === "Recent" && recent.includes(entry.id) ||
        filter.value === "Favorites" && M.state.favorites.includes(entry.id)));
      if (filter.value === "Recent") entries.sort((first, second) => recent.indexOf(first.id) - recent.indexOf(second.id));
      const pinned = system().pinned;
      results.replaceChildren(...entries.map(entry => {
        const row = E("div", null, "os-result");
        const button = shortcut(entry, "os-picker-app");
        if (spotlight) button.append(E("small", entry.category));
        row.append(button);
        if (!spotlight) {
          const selected = pinned.includes(entry.id);
          const pin = B(selected ? "★" : "☆", () => {
            const settings = system();
            update({...settings, pinned: selected ? settings.pinned.filter(id => id !== entry.id) : [...settings.pinned, entry.id]});
            drawGrid();
            draw();
            results.querySelectorAll(".os-pin")[entries.indexOf(entry)]?.focus();
          }, "os-pin");
          pin.title = (selected ? "Unpin " : "Pin ") + entry.title;
          pin.setAttribute("aria-label", pin.title);
          pin.setAttribute("aria-pressed", String(selected));
          row.append(pin);
        }
        return row;
      }));
      if (spotlight && /^https?:\/\//i.test(query)) {
        try {
          const url = new URL(search.value.trim());
          if (!url.username && !url.password) {
            const link = E("a", "Open " + url.hostname, "os-picker-app");
            link.href = url.href;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            link.onclick = dismiss;
            results.prepend(link);
          }
        } catch {}
      }
      if (!results.childElementCount) results.append(E("p", "No matching apps."));
    }
    search.oninput = filter.onchange = draw;
    dialog.onkeydown = event => {
      const buttons = Array.from(results.querySelectorAll(".os-picker-app"));
      const index = buttons.indexOf(document.activeElement);
      if (event.target === search && event.key === "Enter" && buttons[0]) {
        event.preventDefault();
        buttons[0].click();
      } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        buttons[Math.max(0, Math.min(buttons.length - 1, index + (event.key === "ArrowDown" ? 1 : -1)))]?.focus();
      }
    };
    draw();
  }

  function controls(dialog) {
    dialog.onkeydown = null;
    const settings = system();
    const wallpaper = S(walls, settings.wall);
    wallpaper.onchange = () => {
      update({...system(), wall: wallpaper.value});
      drawGrid();
    };
    const space = S(settings.desktopNames.map((name, index) => [String(index), name]), String(M.desktop.get()));
    space.onchange = () => M.desktop.switch(Number(space.value));
    const theme = S(["dark", "light", "berry", "winter", "summer"], M.state.prefs.theme);
    theme.onchange = () => { M.state.prefs.theme = theme.value; M.applyPrefs(); };
    const actions = E("div", null, "os-control-actions");
    actions.append(B("Fullscreen", () => $("full").click()), B("Lock screen", showWelcome),
      B("Notifications", () => launch("os-notices")), B("Tile windows", () => { dismiss(); M.tile(); }),
      B("Show desktop", () => { dismiss(); M.desktop.show(); }), B("Restore windows", () => { dismiss(); M.desktop.restore(); }),
      B("Desktop settings", () => launch("os-shell-settings")), B("Workspace", () => toggle(false)));
    function slider(key, min, initial) {
      const input = I("range", settings[key] ?? initial);
      input.min = min;
      input.max = 100;
      input.oninput = () => {
        update({...system(), [key]: Number(input.value)});
        applyBrightness();
      };
      return input;
    }
    dialog.append(R(E("h2", "Control Center"), B("Close", dismiss)), L("Desktop", space),
      L("Wallpaper", wallpaper), L("Theme", theme), L("Brightness", slider("brightness", 35, 100)),
      L("App sounds", slider("volume", 0, 100)), actions);
    const city = I("search", "", settings.weatherPlace?.name || "City name");
    const form = E("form");
    const submit = E("button", "Set city");
    form.onsubmit = event => {
      event.preventDefault();
      if (city.value.trim()) weather(null, city.value.trim());
    };
    const credit = E("a", "Open-Meteo");
    credit.href = "https://open-meteo.com/";
    credit.target = "_blank";
    credit.rel = "noopener";
    form.append(L("Weather city", city), submit, credit);
    dialog.append(form);
  }

  function applyBrightness() {
    document.body.style.setProperty("--os-shade", String(1 - (system().brightness ?? 100) / 100));
  }

  app("os-calculator", "Tools", "🧮", "Calculator", "Basic arithmetic and percentages.", box => {
    const pad = E("div", null, "os-calculator");
    const display = E("output", "0");
    let pending = "", stored = 0, fresh = true, lastOperator = "", lastOperand = 0;
    const operations = {
      "+": (first, second) => first + second, "−": (first, second) => first - second,
      "×": (first, second) => first * second, "÷": (first, second) => first / second
    };
    function show(value) {
      display.textContent = Number.isFinite(value) ? String(Number(value.toPrecision(12))) : "Error";
    }
    function press(key) {
      const value = Number(display.textContent);
      if (key === "AC") {
        pending = lastOperator = "";
        fresh = true;
        show(0);
      } else if (/^[0-9.]$/.test(key)) {
        const previous = fresh || !Number.isFinite(value) ? "0" : display.textContent;
        if (key === "." && previous.includes(".")) return;
        if (previous.length < 15) display.textContent = previous === "0" && key !== "." ? key : previous + key;
        fresh = false;
        lastOperator = "";
      } else if (key === "±" || key === "%") {
        show(key === "±" ? -value : value / 100);
        fresh = false;
      } else if (key === "=") {
        if (pending) {
          lastOperator = pending;
          lastOperand = value;
          show(operations[pending](stored, value));
        } else if (lastOperator) show(operations[lastOperator](value, lastOperand));
        pending = "";
        fresh = true;
      } else {
        if (pending && !fresh) show(operations[pending](stored, value));
        stored = Number(display.textContent);
        pending = key;
        fresh = true;
      }
    }
    pad.append(display);
    for (const key of ["AC","±","%","÷","7","8","9","×","4","5","6","−","1","2","3","+","0",".","="]) {
      pad.append(B(key, () => press(key), key === "0" ? "wide" : key in operations || key === "=" ? "operation" : ""));
    }
    box.append(pad);
  });

  function tick() {
    const now = new Date();
    $("osTime").textContent = now.toLocaleTimeString([], {hour:"numeric", minute:"2-digit", second:"2-digit"});
    $("osDate").textContent = now.toLocaleDateString([], {weekday:"short", month:"short", day:"numeric"});
    $("osWelcomeTime").textContent = now.toLocaleTimeString([], {hour:"numeric", minute:"2-digit"});
    $("osWelcomeDate").textContent = now.toLocaleDateString([], {weekday:"long", month:"long", day:"numeric"});
  }

app("os-notepad","Tools","📝","Mango Notepad","Write plain text, autosave locally, import and export text files.",box=>{const area=E("textarea"),filename=I("text","mango-note.txt"),file=I("file"),status=E("p","Autosaved in this browser.");area.value=get("os-notepad-text","");area.style.minHeight="320px";file.accept=".txt,.md,.csv,text/plain,text/markdown,text/csv";area.oninput=()=>{set("os-notepad-text",area.value);status.textContent="Saved locally"};file.onchange=async()=>{try{const f=file.files[0];if(!f||f.size>1000000)return toast("Choose a text file up to 1 MB.");area.value=await f.text();filename.value=f.name;area.oninput()}catch{toast("Couldn't read file.")}};box.append(R(filename,B("Export",()=>M.download(filename.value.trim()||"mango-note.txt",area.value))),file,area,status)});
app("os-taskmanager","Settings","📊","Mango Task Manager","Inspect and manage virtual Mango application windows.",(box,ctx)=>{const list=E("div"),status=E("p");function draw(){const tasks=M.desktop.tasks();status.textContent=tasks.length+" virtual processes · "+Math.round(new Blob([JSON.stringify(M.state)]).size/1024)+" KB local data";list.replaceChildren(...tasks.map(t=>R(E("span",t.icon+" "+t.title+" · Desktop "+(t.space+1)+(t.minimized?" · Minimized":"")),B("Switch",()=>M.desktop.activate(t.id)),B("Close app",()=>{if(t.id===ctx.id){close(t.id);return}close(t.id)}))))}window.addEventListener("mango-window-change",draw);ctx.cleanup(()=>window.removeEventListener("mango-window-change",draw));box.append(status,list,E("p","Mango processes only — this cannot inspect or terminate real computer processes."));draw()});
app("os-shell-settings","Settings","⚙️","Desktop & Dock Settings","Customize desktop wallpapers, names and shortcut organization.",box=>{let p=system(),style=S(walls,p.wall),names=p.desktopNames.map(x=>I("text",x));function save(){p=system();p.wall=style.value;p.desktopNames=names.map((i,j)=>i.value.trim().slice(0,16)||"Desktop "+(j+1));update(p);refresh();toast("Desktop settings saved")}box.append(L("Wallpaper",style),...names.map((i,j)=>L("Desktop "+(j+1)+" name",i)),R(B("Apply",save),B("Reset shortcut layout",()=>{update({...system(),pinned:defaults});refresh()}),B("More personalization",()=>open("os-style"))),E("p","Use the star next to any app in the launcher to pin it to your desktop."))});

  window.addEventListener("DOMContentLoaded", () => {
    applyBrightness();
    $("desktopStart").onclick = () => toggle(true);
    $("mangoStart").onclick = () => { toggle(true); if (!$("osWelcome").open) panel("launchpad"); };
    $("osLaunchpad").onclick = () => panel("launchpad");
    $("osSearch").onclick = () => panel("search");
    $("osControls").onclick = () => panel("controls");
    $("osWeather").onclick = () => { panel("controls"); $("osPanel").querySelector('input[type="search"]').focus(); };
    $("osBrand").onclick = () => panel("launchpad");
    $("osDockToggle").onclick = () => {
      update({...system(), dockHidden: !system().dockHidden});
      setDockVisibility();
    };
    $("osCalendar").onclick = () => launch("calendar");
    $("osShowDesktop").onclick = () => {
      if (M.desktop.tasks().some(task => task.space === M.desktop.get() && !task.minimized)) M.desktop.show();
      else M.desktop.restore();
    };
    $("osContinue").onclick = () => {
      sessionStorage.setItem("mango-desktop-entered", "1");
      $("osWelcome").close();
      $("osBrand").focus();
    };
    $("osWelcome").oncancel = event => { event.preventDefault(); $("osContinue").click(); };
    $("osPanel").onclick = event => {
      if (event.target !== $("osPanel")) return;
      const rect = event.target.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dismiss();
    };
    $("osPanel").onclose = () => { if (!$("osPanel").open) panelKind = ""; };
    window.addEventListener("mango-window-change", () => { if (mode) drawDock(); });
    window.addEventListener("keydown", event => {
      if ($("osWelcome").open || document.querySelector(".os-lock")) return;
      if (event.altKey && event.key.toLowerCase() === "m") {
        event.preventDefault();
        if (!mode) toggle(true);
        else if (panelKind === "launchpad") dismiss();
        else panel("launchpad");
      } else if (mode && (event.ctrlKey || event.metaKey) &&
          (event.code === "Space" || event.key.toLowerCase() === M.state.prefs.shortcuts.search)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (panelKind === "search") dismiss(); else panel("search");
      } else if (mode && event.ctrlKey && event.altKey && /^[1-4]$/.test(event.key)) {
        event.preventDefault();
        M.desktop.switch(Number(event.key) - 1);
      }
    }, true);
    tick();
    setInterval(tick, 1000);
    setInterval(() => { if (mode && !document.hidden && system().weatherPlace) weather(system().weatherPlace); }, 900000);
    window.addEventListener("hashchange", () => toggle(location.hash === "#desktop"));
    if (location.hash === "#desktop") toggle(true);
  });
})();
