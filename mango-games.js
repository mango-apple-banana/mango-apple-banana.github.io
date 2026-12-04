(() => {
  const header = document.querySelector('header');
  if (!header || document.getElementById('gamesTab')) return;
  const style = document.createElement('style');
  style.textContent = `
    #games {max-width:1200px;margin:auto;padding:28px 22px}
    #games h1 {color:#ffbe55}
    .mango-game-grid {display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:20px;margin:24px 0}
    .mango-game-card {padding:24px;border:1px solid #494949;border-radius:20px;background:#292929}
    .mango-game-art {height:150px;border-radius:14px;display:grid;place-items:center;font-size:72px;background:radial-gradient(circle at 35% 30%,#71368a,#171329)}
    .mango-game-art.racing {background:radial-gradient(circle at 35% 30%,#c59a3b,#342913)}
    .mango-game-card p {color:#bbb;font-size:14px;line-height:1.6}
    .mango-player-toolbar {display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:12px}
    .mango-player-toolbar h2 {margin:0 auto 0 0;font-size:20px}
    #mangoGameFrame {display:block;width:100%;height:70dvh;min-height:420px;border:1px solid #444;border-radius:14px;background:#000}
    #mangoPlayer:fullscreen {background:#111;padding:12px;display:flex;flex-direction:column}
    #mangoPlayer:fullscreen #mangoGameFrame {flex:1;min-height:0;height:auto}
    #mangoGameStatus {font-size:13px;color:#bbb;line-height:1.6}
    #games a {color:#ffbe55}
    #games .mango-game-link {display:inline-block;padding:11px 14px;border-radius:10px;background:#ffbe55;color:#171717;font-weight:650;text-decoration:none}
  `;
  document.head.append(style);
  const tab = document.createElement('button');
  tab.id = 'gamesTab';
  tab.textContent = '🎮 Games';
  tab.setAttribute('aria-pressed', 'false');
  header.insertBefore(tab, document.getElementById('suggestTab'));
  const page = document.createElement('section');
  page.id = 'games';
  page.hidden = true;
  page.innerHTML = `
    <h1>🎮 Mango Games</h1>
    <p class="muted">Choose a game. These games are best played on a computer with a keyboard and mouse.</p>
    <div class="mango-game-grid">
      <article class="mango-game-card"><div class="mango-game-art" style="background:linear-gradient(135deg,#edcf9c,#795038);color:#2d241b" aria-hidden="true">♞</div><h2>Mango Chess</h2><p>Play a friend on the same device or challenge the computer at three difficulty levels. Tap pieces to move.</p><button id="playMangoChess" class="primary">▶ Play Chess</button><p class="small">Original game · Computer or local two-player</p></article>
      <article class="mango-game-card"><div class="mango-game-art" aria-hidden="true">🏹</div><h2>Ragdoll Archers (Original)</h2><p>Aim your bow, battle enemies, and try local two-player modes.</p><button id="playRealArchers" class="primary">▶ Play Ragdoll Archers</button></article>
      <article class="mango-game-card"><div class="mango-game-art" aria-hidden="true">🕷️</div><h2>Stickman Hook</h2><p>Swing from hook to hook and reach the finish!</p><button id="playStickmanHook" class="primary">▶ Play Stickman Hook</button></article>
      <article class="mango-game-card"><div class="mango-game-art" style="background:linear-gradient(135deg,#f3a649,#3f627d)" aria-hidden="true">🏍️</div><h2>Moto X3M</h2><p>Open your Moto X3M page inside Mango.</p><a href="moto-x3m.html" id="playMoto" class="mango-game-link">🏍️ Play Moto X3M</a></article>
      <article class="mango-game-card"><div class="mango-game-art" style="background:linear-gradient(135deg,#39b779,#123c36)" aria-hidden="true">🟩</div><h2>Paper.io</h2><p>Capture territory and protect your trail. Arrow keys on a computer or swipe on mobile.</p><button id="playPaper" class="primary">Play Paper.io</button></article>
      <article class="mango-game-card"><div class="mango-game-art racing" aria-hidden="true">🏎️</div><h2>Smash Karts</h2><p>Open your Smash Karts page inside Mango.</p><a href="smash-karts.html?v=player-3" id="playSmashKarts" class="mango-game-link">🏎️ Play Smash Karts</a></article>
      <article class="mango-game-card"><div class="mango-game-art" style="background:linear-gradient(135deg,#58b7b1,#efad69)" aria-hidden="true">🚀</div><h2>Mango Kart Training Ground</h2><p>Battle five computer-controlled karts in a 3D arena. Collect rockets, a blaster, mines, and shields. Most knockouts in three minutes wins.</p><button id="playKartArena" class="primary">Play Training Ground</button><p class="small">Single player · CPU opponents · Keyboard and touch controls</p></article>
      <article class="mango-game-card"><div class="mango-game-art" style="background:linear-gradient(135deg,#215260,#e7ac56)" aria-hidden="true">🏝️</div><h2>Mango Circuit</h2><p>A Mango original. Race fourteen original 3D courses with underground tunnels, mountain climbs, steep descents, loops, wall rides, barriers, and best-run ghosts. Low racing car, responsive steering, instant restarts, and keyboard or touch controls.</p><button id="playCircuit" class="primary">Play Mango Circuit</button><p class="small">Original game · Plays right here</p></article>
      <article class="mango-game-card"><div class="mango-game-art">🎯</div><h2>Void Runner</h2><p>Survive waves in a neon 3D arena. Move with WASD, aim with your mouse, and click to fire.</p><button id="playVoid" class="primary">Play Void Runner</button></article>
      <article class="mango-game-card"><div class="mango-game-art racing">🏎️</div><h2>PMNDRS Racing</h2><p>Drive a 3D car around a desert track. Use WASD or arrow keys, Shift for boost, and R to reset.</p><button id="playRacing" class="primary">Play Racing</button></article>
    </div>
    <div id="mangoPlayer" hidden>
      <div class="mango-player-toolbar"><h2 id="mangoGameTitle"></h2><button id="mangoFullscreen">⛶ Fullscreen</button><a id="mangoOpenGame" target="_blank" rel="noopener noreferrer">Open game separately ↗</a><button id="mangoCloseGame">Close game</button></div>
      <p id="mangoGameStatus" role="status"></p>
      <iframe id="mangoGameFrame" title="Mango game player" allow="fullscreen; autoplay; gamepad" allowfullscreen></iframe>
    </div>
    <p class="small">Mango Kart Training Ground and Mango Circuit are original games made for Mango. Void Runner and Racing run from their creators’ websites inside Mango. <a href="https://github.com/mheerspink75/void-runner" target="_blank" rel="noopener noreferrer">Void Runner source / MIT license</a> · <a href="https://github.com/pmndrs/racing-game" target="_blank" rel="noopener noreferrer">Racing source / licenses</a></p>
  `;
  document.querySelector('header').after(page);
  const $ = id => document.getElementById(id);
  function closeGame() {
    $('mangoGameFrame').removeAttribute('src');
    $('mangoPlayer').hidden = true;
  }
  function openGames() {
    for (const name of ['home', 'ai', 'friends', 'school']) {
      $(name).hidden = true;
      $(name + 'Tab').setAttribute('aria-pressed', 'false');
    }
    page.hidden = false;
    tab.setAttribute('aria-pressed', 'true');
  }
  tab.addEventListener('click', openGames);
  for (const id of ['homeTab','aiTab','friendsTab','schoolTab','openAI']) {
    $(id).addEventListener('click', () => {
      page.hidden = true;
      tab.setAttribute('aria-pressed', 'false');
      closeGame();
    });
  }
  // Stop GPU rendering if the main Mango script hides Games programmatically.
  new MutationObserver(() => {if (page.hidden) closeGame()})
    .observe(page, {attributes:true,attributeFilter:['hidden']});
  function play(title,path) {
    $('mangoGameTitle').textContent = title;
    $('mangoOpenGame').href = path;
    $('mangoGameFrame').title = title;
    $('mangoPlayer').hidden = false;
    $('mangoGameStatus').textContent = title === 'Mango Kart Training Ground' ? 'Kart battles with five CPU opponents. WASD / arrows drive · Space fires · Shift boosts · P pauses. Click inside the game to focus the controls.' : 'Click inside the game to give it keyboard focus. If mouse capture or fullscreen is blocked, use Open game separately. Press Esc to release the mouse.';
    $('mangoGameFrame').src = path;
    $('mangoPlayer').scrollIntoView({behavior:'smooth',block:'start'});
  }
  $('playMangoChess').onclick = () => {
    play('Mango Chess','./mango-chess.html');
    $('mangoGameStatus').textContent = 'Play the computer or a friend on the same device. Click or tap a piece, then a highlighted square.';
  };
  $('playSmashKarts').onclick = event => {event.preventDefault();play('Smash Karts','./smash-karts.html?v=player-3');};
  $('playPaper').onclick = () => play('Paper.io','https://bodhiprotocol.github.io/paper-io/');
  $('playMoto').onclick = event => {event.preventDefault();play('Moto X3M','./moto-x3m.html');};
  $('playStickmanHook').onclick = () => play('Stickman Hook','https://www.bubbleshooter.net/embed.php?id=1197');
  $('playRealArchers').onclick = () => play('Ragdoll Archers','https://funny-school.github.io/game/ragdollarchers/');
  $('playKartArena').onclick = () => play('Mango Kart Training Ground','./mango-kart-arena.html?v=training-3');
  $('playCircuit').onclick = () => play('Mango Circuit','./mango-circuit.html?v=smooth-10');
  // Ragdoll Hit uses the user-provided hosted game address.
  if (!document.getElementById("mangoRagdollHit")) {
    const card = document.createElement("article");
    card.className = "mango-game-card";
    card.innerHTML = '<div class="mango-game-art">🥊</div><h2>Ragdoll Hit</h2><p>Physics fighting game</p><button id="mangoRagdollHit" class="primary">▶ Play Ragdoll Hit</button>';
    page.querySelector(".mango-game-grid").appendChild(card);
    document.getElementById("mangoRagdollHit").onclick = () => {
      play("Ragdoll Hit", "https://shooryan.github.io/tautology/?id=44");
    };
  }
  $('playVoid').onclick = () => play('Void Runner','https://mheerspink75.github.io/void-runner/');
  $('playRacing').onclick = () => play('PMNDRS Racing','https://racing.pmnd.rs/');
  $('mangoCloseGame').onclick = closeGame;
  $('mangoFullscreen').onclick = async () => {
    try {
      if (!document.fullscreenElement) await $('mangoPlayer').requestFullscreen();
      else await document.exitFullscreen();
    } catch {
      $('mangoGameStatus').textContent = 'Fullscreen is unavailable here. Use Open game separately.';
    }
  };
})();
