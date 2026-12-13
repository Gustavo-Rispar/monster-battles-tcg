/* =========================================================================
   MONSTER BATTLES: TCG (NATIVE WEB PORT v2.6.0)
   CONTROLADOR DE INTERFACE NATIVA FIEL AOS VÍDEOS:
   - Mapa de Campanha com modos reais (Padrão, Contra o Tempo, Sobrevivência)
   - Blueprint Deck Builder (Deck Value, Deck Limit: 2, Keystones, Coluna 20/20 & Glifos)
   - Inspetor Sci-Fi Metálico de 3 Colunas (Todas as Habilidades EVO 1/2/3 + Evoluções)
   - Pedestais de Pedra Esculpidos, Arena, Fusão, Loja, Missões & Configurações
   ========================================================================= */
window.UI = {
  currentTab: 'campaign',
  selectedWorld: 1,
  selectedNodeLocalIdx: 0,
  arenaSubMode: 'pvp', // 'pvp' | 'dungeons' | 'raids'
  deckFilterType: 'monster',
  deckFilterEl: 'all',
  searchQuery: '',
  deferredInstallPrompt: null,
  toastTimer: null,

  init() {
    GameState.init();
    this.selectedWorld = GameState.data.selectedMapIdx >= 15 ? 2 : 1;

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this.deferredInstallPrompt = e;
    });

    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }

    const fill = document.getElementById('boot-bar-fill');
    if (fill) {
      setTimeout(() => { fill.style.width = '65%'; }, 80);
      setTimeout(() => { fill.style.width = '100%'; }, 420);
      setTimeout(() => {
        const splash = document.getElementById('boot-splash');
        if (splash) splash.classList.add('hidden');
      }, 760);
    }

    this.applyTranslationsToStaticDOM();
    this.renderElementFilterChips();
    this.refreshAll();
  },

  enterContinentFromTitle() {
    AudioEngine.init();
    AudioEngine.play('tap');
    const title = document.getElementById('title-screen');
    if (title) title.classList.add('hidden');
    this.refreshAll();
  },

  toggleFullscreen() {
    AudioEngine.play('tap');
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  },

  async triggerPwaInstall() {
    AudioEngine.play('tap');
    if (this.deferredInstallPrompt) {
      this.deferredInstallPrompt.prompt();
      await this.deferredInstallPrompt.userChoice.catch(() => {});
      this.deferredInstallPrompt = null;
    } else {
      this.toast('📲 Use "Instalar Aplicativo" no navegador ou execute iniciar_app.bat no PC!');
    }
  },

  setLanguage(lang) {
    AudioEngine.play('tap');
    GameState.data.lang = lang;
    MB_I18N.current = lang;
    GameState.save();
    this.applyTranslationsToStaticDOM();
    this.refreshAll();
    if (Battle.active) Battle.renderBattle();
  },

  applyTranslationsToStaticDOM() {
    const setTxt = (id, key) => { const el = document.getElementById(id); if (el) el.textContent = MB_I18N.t(key); };
    setTxt('title-play-btn', 'play');
    setTxt('title-sub-txt', 'tap_to_start');
    setTxt('nav-lbl-campaign', 'nav_campaign');
    setTxt('nav-lbl-arena', 'nav_arena');
    setTxt('nav-lbl-decks', 'nav_decks');
    setTxt('nav-lbl-fusion', 'nav_fusion');
    setTxt('nav-lbl-shop', 'nav_shop');
    setTxt('nav-lbl-quests', 'nav_quests');
  },

  toast(msg) {
    const el = document.getElementById('toast-msg');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
  },

  switchTab(tabId) {
    AudioEngine.play('tap');
    this.currentTab = tabId;
    document.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));
    const pane = document.getElementById(`tab-${tabId}`);
    if (pane) pane.classList.add('active');
    document.querySelectorAll('.nav-btn').forEach(b => {
      b.classList.toggle('active', b.getAttribute('data-tab') === tabId);
    });
    this.refreshAll();
  },

  refreshAll() {
    this.renderTopBar();
    this.renderCampaignTab();
    this.renderArenaTab();
    this.renderDecksTab();
    this.renderFusionTab();
    this.renderShopTab();
    this.renderQuestsTab();
  },

  renderTopBar() {
    const d = GameState.data;
    const needed = GameState.getXpNeeded(d.level);
    const rk = GameState.getCurrentRank();
    document.getElementById('ui-lvl').textContent = d.level;
    document.getElementById('ui-xp-txt').textContent = `NV ${d.level} • ★${GameState.getTotalStars()} • ${MB_I18N.locName(rk)}`;
    document.getElementById('ui-xp-bar').style.width = `${Math.min(100, (d.xp / needed) * 100)}%`;
    document.getElementById('ui-gold').textContent = d.gold;
    document.getElementById('ui-gems').textContent = d.gems;
    document.getElementById('ui-tokens').textContent = d.tokens;

    const fusReady = GameState.countFusionReady();
    const fBadge = document.getElementById('fusion-ready-badge');
    if (fBadge) {
      fBadge.style.display = fusReady > 0 ? 'inline-block' : 'none';
      fBadge.textContent = fusReady;
    }

    const qReady = GameState.countQuestsReady();
    const qBadge = document.getElementById('quests-ready-badge');
    if (qBadge) {
      qBadge.style.display = qReady > 0 ? 'inline-block' : 'none';
      qBadge.textContent = qReady;
    }
  },

  /* =====================================================================
     HELPERS VISUAIS: PEDESTAL DE PEDRA ESCULPIDO, ARENA & CARTA FIEL AO VÍDEO
     ===================================================================== */
  getCardArtStyle(element, elementsList = null) {
    const palettes = {
      fire:     { c1: '#ff7043', c2: '#bf360c', c3: '#3e1004' },
      water:    { c1: '#29b6f6', c2: '#0277bd', c3: '#03233d' },
      plant:    { c1: '#66bb6a', c2: '#2e7d32', c3: '#0a2912' },
      electric: { c1: '#ffee58', c2: '#f57f17', c3: '#422a00' },
      wind:     { c1: '#4dd0e1', c2: '#00838f', c3: '#052c36' },
      earth:    { c1: '#bcaaa4', c2: '#6d4c41', c3: '#2b1b14' },
      mystic:   { c1: '#ce93d8', c2: '#6a1b9a', c3: '#24063a' },
      dragon:   { c1: '#ff8a65', c2: '#ad1457', c3: '#320618' },
      mech:     { c1: '#b0bec5', c2: '#455a64', c3: '#141f26' },
      rainbow:  { c1: '#ff80ab', c2: '#00e5ff', c3: '#260e4d' }
    };
    if (Array.isArray(elementsList) && elementsList.length >= 2) {
      const p1 = palettes[elementsList[0]] || palettes.fire;
      const p2 = palettes[elementsList[1]] || palettes.water;
      return `background: linear-gradient(135deg, ${p1.c2} 0%, ${p1.c3} 48%, ${p2.c2} 52%, ${p2.c3} 100%);`;
    }
    const p = palettes[element] || palettes.fire;
    return `background: radial-gradient(circle at 50% 42%, ${p.c1}ee 0%, ${p.c2}f2 58%, ${p.c3} 100%);`;
  },

  // Pedestal de pedra esculpido idêntico aos Vídeos 1, 2 e 3 (com gravuras Espada / Círculo / Coração na borda!)
  getPedestalSVG(isEnemy, glowColor = null) {
    const glowFilter = glowColor ? `filter: drop-shadow(0 0 12px ${glowColor});` : '';
    const ringStroke = glowColor || '#5d4632';
    return `
      <svg class="pedestal-svg-base" style="${glowFilter}" viewBox="0 0 190 86" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="95" cy="72" rx="84" ry="13" fill="rgba(0,0,0,0.58)"/>
        <!-- Pedrinhas ao redor da base -->
        <circle cx="20" cy="70" r="3.5" fill="#7a5c3e" stroke="#2c1d10" stroke-width="1.2"/>
        <circle cx="29" cy="75" r="2.6" fill="#8d6e4c" stroke="#2c1d10" stroke-width="1"/>
        <circle cx="164" cy="73" r="4" fill="#7a5c3e" stroke="#2c1d10" stroke-width="1.2"/>
        <circle cx="173" cy="68" r="2.8" fill="#8d6e4c" stroke="#2c1d10" stroke-width="1"/>
        <!-- Corpo cilíndrico de pedra esculpida -->
        <path d="M22,44 L168,44 L175,64 C175,75 139,81 95,81 C51,81 15,75 15,64 Z" fill="#8b6b4a" stroke="#2b1d0e" stroke-width="2.4"/>
        <path d="M40,48 L37,74 M72,51 L71,79 M118,51 L119,79 M150,48 L153,74" stroke="#4a3520" stroke-width="2.2" stroke-linecap="round"/>
        <!-- Gravuras entalhadas na frente: Espada | Círculo | Coração -->
        <path d="M51,66 L59,56" stroke="#4a3520" stroke-width="2.5" stroke-linecap="round"/>
        <circle cx="95" cy="65" r="6.5" fill="#6d5136" stroke="#3e2b18" stroke-width="2"/>
        <path d="M135,60 C133,57 129,59 131,63 L135,67 L139,63 C141,59 137,57 135,60 Z" fill="#5c422a"/>
        <!-- Topo oval de pedra -->
        <ellipse cx="95" cy="43" rx="73" ry="18" fill="#a98660" stroke="#2b1d0e" stroke-width="2.4"/>
        <ellipse cx="95" cy="42" rx="58" ry="13" fill="#937250" stroke="${ringStroke}" stroke-width="2"/>
        <ellipse cx="95" cy="42" rx="34" ry="7.5" fill="#7d5f40" stroke="#4e3822" stroke-width="1.6"/>
      </svg>
    `;
  },

  renderArenaBackgroundHTML(element, isRaid = false, mapImg = null) {
    const themes = {
      earth:    { sky: '#2a1d12', topWall: '#3b2919', floorTop: '#8d6239', floorMid: '#78502b', floorBot: '#54361b' },
      fire:     { sky: '#2e1109', topWall: '#4a1b0e', floorTop: '#8c4327', floorMid: '#6e311b', floorBot: '#451c0e' },
      water:    { sky: '#0d263b', topWall: '#163c59', floorTop: '#3e789c', floorMid: '#2d5e7d', floorBot: '#1b3c52' },
      plant:    { sky: '#142e18', topWall: '#1f4726', floorTop: '#4e7d44', floorMid: '#3d6635', floorBot: '#274521' },
      wind:     { sky: '#1b3540', topWall: '#294e5c', floorTop: '#6c8b74', floorMid: '#56735e', floorBot: '#384d3e' },
      electric: { sky: '#24223b', topWall: '#373459', floorTop: '#7a6c4d', floorMid: '#61553b', floorBot: '#3d3524' },
      mystic:   { sky: '#241236', topWall: '#391e54', floorTop: '#6e4e7c', floorMid: '#553a63', floorBot: '#362240' },
      dragon:   { sky: '#2e121c', topWall: '#4a1d2d', floorTop: '#7d4b42', floorMid: '#633931', floorBot: '#40221d' },
      mech:     { sky: '#1c242b', topWall: '#2c3842', floorTop: '#5c6b73', floorMid: '#465359', floorBot: '#2c353b' },
      rainbow:  { sky: '#211238', topWall: '#381f5c', floorTop: '#634885', floorMid: '#4a3366', floorBot: '#2c1c40' }
    };
    const t = themes[isRaid ? 'rainbow' : element] || themes.earth;
    return `
      <svg viewBox="0 0 1280 720" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="arenaFloorGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="${t.sky}"/>
            <stop offset="16%" stop-color="${t.topWall}"/>
            <stop offset="22%" stop-color="${t.floorTop}"/>
            <stop offset="62%" stop-color="${t.floorMid}"/>
            <stop offset="100%" stop-color="${t.floorBot}"/>
          </linearGradient>
        </defs>
        <rect width="1280" height="720" fill="url(#arenaFloorGrad)"/>
        <!-- Estalactites / Borda superior de caverna/arena igual aos vídeos! -->
        <path d="M0,0 L1280,0 L1280,95 L1230,125 L1195,88 L1150,132 L1110,92 L1055,118 L1010,85 L955,128 L910,90 L850,122 L795,86 L740,130 L690,90 L635,124 L580,86 L525,130 L475,92 L415,126 L365,88 L305,132 L255,90 L195,125 L145,88 L85,128 L40,92 L0,118 Z"
              fill="#1b130c" opacity="0.72"/>
        <!-- Texturas suaves de solo na arena -->
        <ellipse cx="640" cy="390" rx="520" ry="170" fill="rgba(0,0,0,0.12)"/>
        <ellipse cx="640" cy="390" rx="340" ry="95" fill="rgba(255,255,255,0.03)"/>
      </svg>
    `;
  },

  getChampionGemSVG() {
    return `
      <svg viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg">
        <circle cx="18" cy="18" r="16" fill="#182438" stroke="#cfd8dc" stroke-width="2.5"/>
        <circle cx="18" cy="18" r="13" fill="#0a1626" stroke="#ffd54f" stroke-width="1.2"/>
        <polygon points="18,5 29,11.5 29,24.5 18,31 7,24.5 7,11.5" fill="#00b0ff" stroke="#e0f7fa" stroke-width="1.5"/>
        <polygon points="18,5 29,11.5 18,18 7,11.5" fill="#84ffff" opacity="0.85"/>
        <polygon points="18,18 29,11.5 29,24.5 18,31" fill="#00838f" opacity="0.85"/>
        <polygon points="18,10 24,14 24,22 18,26 12,22 12,14" fill="#e0f7fa" opacity="0.55"/>
      </svg>
    `;
  },

  renderCardComponentHTML(def, rarityId = 0, opts = {}) {
    const els = def.elements || (def.validElements && def.validElements.length === 2 ? def.validElements : [def.element]);
    const el = ELEMENTS[def.element] || ELEMENTS.rainbow;
    const rar = RARITIES[rarityId] || RARITIES[0];
    const isHidden = !!(opts.isHidden && def.type === 'monster' && def.hasHidden && def.hiddenVariant);

    let name = '';
    let imgSrc = '';
    let bottomOverlayHTML = '';
    let cardDeckLimit = def.deckLimit || 2;

    if (def.type === 'monster') {
      const stIdx = opts.stageIndex || 0;
      const st = getMonsterStageStats(def, stIdx, rarityId, isHidden);
      name = st.name;
      cardDeckLimit = st.deckLimit || def.deckLimit || 2;
      imgSrc = `midia/${def.id}_s${Math.min(stIdx + 1, def.stages.length)}.png`;
      const abs = st.abilities || (st.ability ? [st.ability] : []);
      const badgeTxt = abs[0] && abs[0].badgeVal && /^x\d+$/i.test(abs[0].badgeVal) ? abs[0].badgeVal : '';
      const centerIco = badgeTxt || (abs[0] ? abs[0].icon : el.icon);
      const dispAtk = Math.max(0, st.atk + (opts.bonusAtk || 0));
      const dispDef = Math.max(1, st.def + (opts.bonusDef || 0));
      bottomOverlayHTML = `
        <div class="card-authentic-stats">
          <span class="c-stat-num" style="${opts.bonusAtk ? 'color:#69f0ae;' : ''}"><i class="c-sword">🗡️</i>${dispAtk}</span>
          <span class="c-mid-badge" style="background:${isHidden ? 'linear-gradient(135deg,#00e5ff,#006064)' : el.color}; font-size:${badgeTxt ? '10px' : ''}; font-weight:900;">${centerIco}</span>
          <span class="c-stat-num" style="${opts.bonusDef ? 'color:#69f0ae;' : ''}">${dispDef}<i class="c-heart">❤️</i></span>
        </div>
      `;
    } else {
      name = MB_I18N.locName(def);
      imgSrc = def.img || 'midia/stones/stone_1.png';
      const subIco = def.isKeystone ? '🔮' : (def.type === 'evo' ? '⬆️' : '✨');
      bottomOverlayHTML = `
        <div class="card-authentic-stats stone-stats">
          <span class="c-mid-badge" style="background:${rar.color}; color:#081020;">${subIco}</span>
        </div>
      `;
    }

    const badgeHTML = (!opts.hideCount && opts.badgeText)
      ? `<div class="card-count-badge" style="${opts.badgeStyle || ''}">${opts.badgeText}</div>`
      : '';
    const infoBtnHTML = opts.showInfoBtn
      ? `<div class="card-info-mini" title="Inspecionar" onclick="event.stopPropagation(); AudioEngine.play('zoom'); UI.openCardInspector('${def.id}', ${rarityId}, ${opts.stageIndex || 0}, ${isHidden})">ⓘ</div>`
      : '';
    const championGemHTML = isHidden
      ? `<div class="champion-hex-badge" title="Hidden Ability (Champion Edition)">${this.getChampionGemSVG()}</div>`
      : '';
    const variantSwitchHTML = (opts.showVariantSwitch && def.type === 'monster' && def.hasHidden)
      ? `<button class="card-variant-switch-btn ${isHidden ? 'is-hidden-on' : ''}" title="Alternar entre Habilidade Comum e Hidden Ability" onclick="event.stopPropagation(); UI.onFlipCardVariant('${def.id}')">${isHidden ? '💠 HIDDEN ⇄' : '⚪ COMUM ⇄'}</button>`
      : '';
    const statBuffStr = (opts.bonusAtk || opts.bonusDef) ? `+${opts.bonusAtk || 0}/+${opts.bonusDef || 0}` : '';
    const hasApOverride = opts.overrideAp !== null && opts.overrideAp !== undefined;
    const baseApRef = opts.baseAp !== undefined ? opts.baseAp : (def.ap !== undefined ? def.ap : 1);
    const isApPenalty = hasApOverride && Number(opts.overrideAp) > baseApRef;
    let handBuffChipHTML = '';
    if (hasApOverride) {
      const chipBg = isApPenalty
        ? 'linear-gradient(135deg,#ff5252,#d50000)'
        : 'linear-gradient(135deg,#00e5ff,#2979ff)';
      const apLbl = isApPenalty ? `🔥 ${opts.overrideAp} AP!` : `${opts.overrideAp} AP!`;
      handBuffChipHTML = `<div class="hand-buff-chip" style="background:${chipBg};color:#fff;">${apLbl}${statBuffStr ? ` ${statBuffStr}` : ''}</div>`;
    } else if (statBuffStr) {
      handBuffChipHTML = `<div class="hand-buff-chip">${statBuffStr}</div>`;
    }
    const footerLimitHTML = opts.showDeckLimit
      ? `<div class="card-deck-limit-bar">DECK LIMIT: ${cardDeckLimit}</div>`
      : '';
    const lockedOverlayHTML = opts.deckLocked
      ? `<div class="card-limit-lock-overlay" onclick="event.stopPropagation(); AudioEngine.play('zoom'); UI.openCardInspector('${def.id}', ${rarityId}, 0, ${isHidden})"><span>🔒</span></div>`
      : '';

    const dragAttrs = opts.draggable
      ? `draggable="true" ondragstart="${opts.onDragStart || ''}"`
      : '';

    return `
      <div class="tcg-card ${isHidden ? 'champion-hidden-card' : ''} ${opts.extraClass || ''}" data-rarity="${rarityId}" style="${opts.cardStyle || ''}"
           onclick="${opts.onClick || ''}" ${dragAttrs}>
        ${infoBtnHTML}
        ${badgeHTML}
        ${variantSwitchHTML}
        ${handBuffChipHTML}
        <div class="card-art-box" style="${this.getCardArtStyle(def.element, els)}">
          ${championGemHTML}
          <img class="real-card-img" src="${imgSrc}" alt="${name}" loading="lazy" decoding="async" />
          ${bottomOverlayHTML}
        </div>
        ${opts.hideName ? '' : `<div class="card-name">${isHidden ? '💠 ' : ''}${name}</div>`}
        ${footerLimitHTML}
        ${lockedOverlayHTML}
      </div>
    `;
  },

  /* =====================================================================
     ABA 1: CAMPANHA OFICIAL (25 MAPAS, 375 FASES, MODOS TIMED/SURVIVE/DESTROY)
     ===================================================================== */
  setWorld(w) {
    if (!GameState.isWorldUnlocked(w)) {
      AudioEngine.play('error');
      this.toast('🔒 Mundo 2 bloqueado! Conclua todos os 15 Mapas do Mundo 1 (Fase #225) primeiro.');
      return;
    }
    AudioEngine.play('tap');
    this.selectedWorld = w;
    GameState.data.selectedMapIdx = w === 1 ? 0 : 15;
    this.selectedNodeLocalIdx = 0;
    GameState.save();
    this.renderCampaignTab();
  },

  selectMap(mapIdx) {
    AudioEngine.play('tap');
    GameState.data.selectedMapIdx = mapIdx;
    this.selectedNodeLocalIdx = 0;
    GameState.save();
    this.renderCampaignTab();
  },

  selectCampaignDiff(diff) {
    if (!GameState.isDifficultyUnlocked(diff)) {
      AudioEngine.play('error');
      const req = diff === 'hard'
        ? 'Conclua o Mapa 1 no modo Normal (Fase #15) para liberar o Difícil!'
        : 'Conclua o Mapa 3 no modo Normal (Fase #45) ou Mapa 1 no Difícil para liberar o Expert!';
      this.toast(`🔒 ${req}`);
      return;
    }
    AudioEngine.play('tap');
    GameState.data.difficulty = diff;
    GameState.save();
    this.renderCampaignTab();
  },

  selectNodePin(localIdx) {
    AudioEngine.play('tap');
    this.selectedNodeLocalIdx = localIdx;
    this.renderCampaignTab();
  },

  renderCampaignTab() {
    const container = document.getElementById('campaign-root');
    if (!container) return;

    let diff = GameState.data.difficulty || 'normal';
    if (!GameState.isDifficultyUnlocked(diff)) {
      diff = 'normal';
      GameState.data.difficulty = 'normal';
    }
    const maxUnlockedGlobal = (GameState.data.unlockedLevel && GameState.data.unlockedLevel[diff]) || 1;
    const mapIdx = GameState.data.selectedMapIdx || 0;
    const mapObj = APK_DB.maps[mapIdx] || APK_DB.maps[0];
    const worldMaps = APK_DB.maps.filter(m => m.world === this.selectedWorld);
    const w2Unlocked = GameState.isWorldUnlocked(2);
    const hardUnlocked = GameState.isDifficultyUnlocked('hard');
    const expertUnlocked = GameState.isDifficultyUnlocked('expert');

    let stripHTML = '';
    worldMaps.forEach(m => {
      const mZeroIdx = m.index - 1;
      const firstLvGlobal = (m.levels[0] && m.levels[0].globalNum) || 1;
      const mapUnlocked = firstLvGlobal <= maxUnlockedGlobal;
      stripHTML += `
        <button class="map-pill ${mZeroIdx === mapIdx ? 'active' : ''}" style="${mapUnlocked ? '' : 'opacity:0.48;'}" onclick="UI.selectMap(${mZeroIdx})">
          ${mapUnlocked ? '🗺️' : '🔒'} #${m.index} ${MB_I18N.locName(m)}
        </button>
      `;
    });

    let linesSVG = '';
    let pinsHTML = '';
    const starsDict = (GameState.data.stars && GameState.data.stars[diff]) || {};

    mapObj.levels.forEach((lv, idx) => {
      const isUnlocked = lv.globalNum <= maxUnlockedGlobal;
      if (idx > 0) {
        const prev = mapObj.levels[idx - 1];
        const strokeCol = isUnlocked ? 'rgba(255,235,160,0.85)' : 'rgba(144,164,174,0.35)';
        linesSVG += `<line x1="${prev.xPct}%" y1="${prev.yPct}%" x2="${lv.xPct}%" y2="${lv.yPct}%" stroke="${strokeCol}" stroke-width="3" stroke-dasharray="6 5"/>`;
      }
      const stCount = starsDict[lv.sku] || 0;
      const isSel = idx === this.selectedNodeLocalIdx;
      const modeCls = lv.gameMode === 'timed' ? 'pin-timed' : (lv.gameMode === 'survive' ? 'pin-survive' : 'pin-destroy');
      const lockStyle = isUnlocked ? '' : 'filter:grayscale(0.95); opacity:0.5;';

      pinsHTML += `
        <div class="map-node-pin ${modeCls} ${stCount > 0 ? 'completed' : ''} ${isSel ? 'selected-pin' : ''}"
             style="left:${lv.xPct}%; top:${lv.yPct}%; ${lockStyle}" onclick="UI.selectNodePin(${idx})">
          <span>${isUnlocked ? lv.globalNum : '🔒'}</span>
          ${stCount > 0 ? `<span class="pin-stars">${'★'.repeat(stCount)}</span>` : ''}
        </div>
      `;
    });

    const selLv = mapObj.levels[this.selectedNodeLocalIdx] || mapObj.levels[0];
    const selHero = APK_DB.heroes[selLv.heroSku] || { name: 'Guardian', sku: selLv.heroSku };
    const selUnlocked = selLv.globalNum <= maxUnlockedGlobal;
    const selStars = starsDict[selLv.sku] || 0;
    const diffMult = diff === 'expert' ? 1.55 : (diff === 'hard' ? 1.25 : 1.0);
    const rw = selLv.rewards[diff] || selLv.rewards.normal;
    const alreadyCleared = !!(GameState.data.firstClearClaimed && GameState.data.firstClearClaimed[`${diff}_${selLv.sku}`]);

    const dropPreview = (!alreadyCleared && rw.cards && rw.cards.length)
      ? `<div style="font-size:11px; color:#69f0ae;">🃏 1ª Vitória: <b>${[...new Set(rw.cards.map(c => { const d = CARD_MAP[c.id]; return d ? (d.type === 'monster' ? d.stages[0].name : MB_I18N.locName(d)) : c.id; }))].join(', ')}</b></div>`
      : '';

    let modeBadgeHTML = `<span style="color:#00e676; font-weight:900;">🎯 Padrão: Derrote ${MB_I18N.locName(selHero)}</span>`;
    if (selLv.gameMode === 'timed' && selLv.maxTurns) {
      modeBadgeHTML = `<span style="color:#40c4ff; font-weight:900;">⏱️ Contra o Tempo: Vença em até ${selLv.maxTurns} Turnos!</span>`;
    } else if (selLv.gameMode === 'survive' && selLv.maxTurns) {
      modeBadgeHTML = `<span style="color:#ffd54f; font-weight:900;">🛡️ Sobrevivência: Sobreviva por ${selLv.maxTurns} Turnos!</span>`;
    }

    let deckOptions = '';
    GameState.data.decks.forEach((dk, dIdx) => {
      deckOptions += `<option value="${dIdx}" ${dIdx === GameState.data.activeDeckIdx ? 'selected' : ''}>${dk.name} (${dk.cards.length}/20 • Val ${GameState.getDeckValue(dk.cards)})</option>`;
    });

    container.innerHTML = `
      <div class="campaign-top-controls">
        <div class="seg-group">
          <button class="seg-btn ${this.selectedWorld === 1 ? 'active' : ''}" onclick="UI.setWorld(1)">🌍 ${MB_I18N.t('world_1')}</button>
          <button class="seg-btn ${this.selectedWorld === 2 ? 'active' : ''}" style="${w2Unlocked ? '' : 'opacity:0.5;'}" onclick="UI.setWorld(2)">${w2Unlocked ? '🌀' : '🔒'} ${MB_I18N.t('world_2')}</button>
        </div>
        <div class="seg-group">
          <button class="seg-btn ${diff === 'normal' ? 'active' : ''}" onclick="UI.selectCampaignDiff('normal')">${MB_I18N.t('diff_normal')}</button>
          <button class="seg-btn ${diff === 'hard' ? 'active' : ''}" style="${hardUnlocked ? '' : 'opacity:0.5;'}" onclick="UI.selectCampaignDiff('hard')">${hardUnlocked ? '🔥' : '🔒'} ${MB_I18N.t('diff_hard')}</button>
          <button class="seg-btn ${diff === 'expert' ? 'active' : ''}" style="${expertUnlocked ? '' : 'opacity:0.5;'}" onclick="UI.selectCampaignDiff('expert')">${expertUnlocked ? '👑' : '🔒'} ${MB_I18N.t('diff_expert')}</button>
        </div>
      </div>

      <div class="maps-strip">${stripHTML}</div>

      <div class="campaign-workspace">
        <div class="map-board-canvas">
          <img class="map-bg-img" src="${mapObj.img}" alt="${MB_I18N.locName(mapObj)}" />
          <svg class="map-paths-svg">${linesSVG}</svg>
          ${pinsHTML}
        </div>

        <div class="stage-brief-card">
          <div>
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <span style="font-size:11px; font-weight:900; color:var(--accent);">LEVEL ${selLv.globalNum} / 375 • ${MB_I18N.locName(mapObj).toUpperCase()}</span>
              <span style="color:#ffd54f; font-size:16px;">${'★'.repeat(selStars)}${'☆'.repeat(3 - selStars)}</span>
            </div>
            <div style="margin-top:5px; font-size:12px;">${modeBadgeHTML}</div>
          </div>

          <div style="display:flex; align-items:center; gap:12px; background:rgba(0,0,0,0.42); padding:10px; border-radius:12px; border:1px solid rgba(255,255,255,0.12);">
            <div style="width:68px; height:74px; flex-shrink:0;">
              ${TrainerArt.getBustHTML(selLv.heroSku, false)}
            </div>
            <div style="display:flex; flex-direction:column; gap:4px; font-size:12px;">
              <div>👤 Rival: <b style="color:#fff;">${MB_I18N.locName(selHero)}</b></div>
              <div>❤️ SEU HP: <b style="color:#69f0ae;">${selLv.hp}</b> vs IA: <b style="color:#ff8a80;">${Math.round(selLv.aiHp * diffMult)} HP</b> (${selLv.aiAp} AP)</div>
              <div>🪙 Prêmio: <b style="color:#ffd54f;">+${rw.gold} Ouro</b> + <b>${rw.xp} XP</b></div>
              ${dropPreview}
            </div>
          </div>

          <div style="display:flex; flex-direction:column; gap:5px;">
            <label style="font-size:11px; font-weight:800; color:#b0bec5;">🃏 CUSTOM DECK SELECIONADO:</label>
            <select onchange="GameState.data.activeDeckIdx=Number(this.value); GameState.save(); UI.renderCampaignTab();"
                    style="padding:8px 10px; border-radius:9px; background:#090f20; color:#fff; border:1px solid var(--accent); font-weight:800; font-size:12px;">
              ${deckOptions}
            </select>
          </div>

          ${selUnlocked
            ? `<button class="btn-gold" style="width:100%; padding:13px; font-size:16px; background:linear-gradient(180deg, #00e676 0%, #00c853 100%); color:#031c0a;"
                       onclick="Battle.startCampaignLevel(${mapIdx}, ${this.selectedNodeLocalIdx})">
                 ▶ PLAY (LEVEL ${selLv.globalNum})
               </button>`
            : `<button class="btn-primary" disabled style="width:100%; padding:13px; font-size:13px; opacity:0.45; cursor:not-allowed;">
                 🔒 CONCLUA A FASE #${maxUnlockedGlobal} PRIMEIRO
               </button>`}
        </div>
      </div>
    `;
  },

  /* =====================================================================
     ABA 2: ARENA PVP RANQUEADA, DUNGEONS & RAIDS (BLOQUEIO POR PROGRESSÃO)
     ===================================================================== */
  setArenaSubMode(m) {
    AudioEngine.play('tap');
    this.arenaSubMode = m;
    this.renderArenaTab();
  },

  renderArenaTab() {
    const container = document.getElementById('arena-root');
    if (!container) return;

    const pvpOpen = GameState.isArenaModeUnlocked('pvp');
    const dngOpen = GameState.isArenaModeUnlocked('dungeons');
    const raidOpen = GameState.isArenaModeUnlocked('raids');

    let contentHTML = '';
    if (this.arenaSubMode === 'pvp') {
      if (!pvpOpen) {
        contentHTML = `
          <div class="stage-brief-card" style="text-align:center; align-items:center; padding:26px;">
            <div style="font-size:44px;">🔒</div>
            <h2 style="font-size:19px; color:#ffd54f;">Arena PvP Bloqueada</h2>
            <p style="font-size:12.5px; color:var(--text-dim); max-width:460px;">Conclua a <b>Fase #5 da Campanha</b> (ou alcance o <b>Nível 2</b>) para liberar os duelos PvP ranqueados!</p>
          </div>
        `;
      } else {
        const rk = GameState.getCurrentRank();
        const nextRk = APK_DB.ranks[rk.index + 1];
        const pts = GameState.data.pvpPoints || 0;
        contentHTML = `
          <div class="stage-brief-card" style="text-align:center; align-items:center; padding:20px;">
            <div style="font-size:40px;">🏅</div>
            <div style="font-size:12px; font-weight:900; color:var(--accent);">RANK ATUAL (${rk.index + 1} / ${APK_DB.ranks.length})</div>
            <h2 style="font-size:22px; color:#ffd54f;">${MB_I18N.locName(rk)}</h2>
            <div style="font-size:13px; color:#cbd8f8;">Pontos: <b>${pts} pts</b> ${nextRk ? `(Próximo: ${MB_I18N.locName(nextRk)} em ${nextRk.minPoints} pts)` : '(RANK MÁXIMO!)'}</div>
            <p style="font-size:12px; color:var(--text-dim); max-width:520px;">Duelos PvP com timer de 45s por turno contra os 54 Decks Oficiais do APK!</p>
            <button class="btn-gold" style="padding:13px 34px; font-size:15px;" onclick="Battle.startPvpMatch()">⚔️ Buscar Oponente PvP</button>
          </div>
        `;
      }
    } else if (this.arenaSubMode === 'dungeons') {
      if (!dngOpen) {
        contentHTML = `
          <div class="stage-brief-card" style="text-align:center; align-items:center; padding:26px;">
            <div style="font-size:44px;">🔒</div>
            <h2 style="font-size:19px; color:#ffd54f;">Masmorras Bloqueadas</h2>
            <p style="font-size:12.5px; color:var(--text-dim); max-width:460px;">Conclua a <b>Fase #10 da Campanha</b> (ou alcance o <b>Nível 3</b>) para desafiar as Masmorras!</p>
          </div>
        `;
      } else {
        let list = '';
        APK_DB.dungeons.forEach(d => {
          const won = GameState.data.dungeonsWon && GameState.data.dungeonsWon[d.sku];
          list += `
            <div class="portal-card">
              <div class="portal-left">
                <div class="portal-orb" style="background:rgba(255,202,40,0.18); border:2px solid #ffca28;">🏰</div>
                <div class="portal-info">
                  <div class="portal-stage-tag">${Math.min(5, d.levels.length)} LUTAS SEGUIDAS SEM CURA ${won ? '• <span style="color:#00e676;">★ VENCIDA</span>' : ''}</div>
                  <div class="portal-name">${MB_I18N.locName(d)}</div>
                  <div class="portal-meta"><span>🪙 +${d.goldReward}</span><span>💎 +${d.gemReward}</span><span>🔮 +${d.tokenReward}</span></div>
                </div>
              </div>
              <button class="btn-gold" onclick="Battle.startDungeon('${d.sku}', 0)">🏆 Entrar</button>
            </div>
          `;
        });
        contentHTML = `<div class="portal-list">${list}</div>`;
      }
    } else {
      if (!raidOpen) {
        contentHTML = `
          <div class="stage-brief-card" style="text-align:center; align-items:center; padding:26px;">
            <div style="font-size:44px;">🔒</div>
            <h2 style="font-size:19px; color:#ce93d8;">Chefes de Raid Bloqueados</h2>
            <p style="font-size:12.5px; color:var(--text-dim); max-width:460px;">Conclua o <b>Mapa 1 (Fase #15)</b> ou alcance o <b>Nível 5</b> para enfrentar os Titãs de Raid e conquistar cartas <b>💠 Hidden Ability</b>!</p>
          </div>
        `;
      } else {
        let list = '';
        APK_DB.raids.forEach(r => {
          const won = GameState.data.raidsWon && GameState.data.raidsWon[r.sku];
          const bossHp = r.levels[0]?.aiHp || 1000;
          list += `
            <div class="portal-card" style="border-color:rgba(206,147,216,0.4);">
              <div class="portal-left">
                <div class="portal-orb" style="background:rgba(206,147,216,0.2); border:2px solid #ce93d8;">👾</div>
                <div class="portal-info">
                  <div class="portal-stage-tag" style="color:#ce93d8;">RAID BOSS • ❤️ ${Math.min(1200, Math.max(350, bossHp))} HP ${won ? '• <span style="color:#00e676;">✓ ABATIDO</span>' : ''}</div>
                  <div class="portal-name">${MB_I18N.locName(r)}</div>
                  <div class="portal-meta"><span>🪙 +${r.goldReward}</span><span>💎 +${r.gemReward}</span><span>🔮 +${r.tokenReward} Fichas</span></div>
                </div>
              </div>
              <button class="btn-danger" onclick="Battle.startRaid('${r.sku}')">⚔️ Raid</button>
            </div>
          `;
        });
        contentHTML = `<div class="portal-list">${list}</div>`;
      }
    }

    container.innerHTML = `
      <div class="seg-group" style="align-self:flex-start;">
        <button class="seg-btn ${this.arenaSubMode === 'pvp' ? 'active' : ''}" onclick="UI.setArenaSubMode('pvp')">${pvpOpen ? '🏅' : '🔒'} ${MB_I18N.t('mode_pvp')}</button>
        <button class="seg-btn ${this.arenaSubMode === 'dungeons' ? 'active' : ''}" onclick="UI.setArenaSubMode('dungeons')">${dngOpen ? '🏰' : '🔒'} ${MB_I18N.t('mode_dungeons')}</button>
        <button class="seg-btn ${this.arenaSubMode === 'raids' ? 'active' : ''}" onclick="UI.setArenaSubMode('raids')">${raidOpen ? '👾' : '🔒'} ${MB_I18N.t('mode_raids')}</button>
      </div>
      ${contentHTML}
    `;
  },

  /* =====================================================================
     ABA 3: BLUEPRINT DECK BUILDER FIEL AO VÍDEO 3 (GLIFOS, DECK VALUE, 20/20)
     ===================================================================== */
  renderElementFilterChips() {
    const row = document.getElementById('deck-el-filters');
    if (!row) return;
    let html = `<button class="glyph-filter-btn active" data-el="all" onclick="UI.setDeckFilter('el', 'all')" title="Todos os Elementos">ALL</button>`;
    ['mystic', 'dragon', 'mech', 'fire', 'water', 'electric', 'plant', 'earth', 'wind'].forEach(elKey => {
      const el = ELEMENTS[elKey];
      html += `
        <button class="glyph-filter-btn" data-el="${el.id}" onclick="UI.setDeckFilter('el', '${el.id}')" title="${el.name}">
          <img src="${el.glyph}" alt="${el.name}" />
        </button>
      `;
    });
    row.innerHTML = html;
  },

  onSearchInput(val) {
    this.searchQuery = (val || '').trim().toLowerCase();
    this.renderDecksTab();
  },

  setDeckFilter(kind, val) {
    AudioEngine.play('tap');
    if (kind === 'type') this.deckFilterType = val;
    else this.deckFilterEl = val;
    this.renderDecksTab();
  },

  toggleDeckViewMode() {
    AudioEngine.play('tap');
    const cur = (GameState.data && GameState.data.deckViewMode) || 'grouped';
    GameState.data.deckViewMode = cur === 'grouped' ? 'split' : 'grouped';
    GameState.save();
    this.renderDecksTab();
    if (GameState.data.deckViewMode === 'split') {
      this.toast('🃏 Visão Separada: exibindo versões Comum e Hidden lado a lado (igual ao vídeo)!');
    } else {
      this.toast('🔀 Visão Chaveador: alterne entre ⚪ Comum e 💠 Hidden direto no card!');
    }
  },

  onFlipCardVariant(cardId) {
    const def = CARD_MAP[cardId];
    if (!def || !def.hasHidden) return;
    const nowHidden = GameState.toggleVariantSelection(cardId);
    AudioEngine.play('evolve');
    const rar = GameState.getCardRarity(cardId, nowHidden);
    const st = getMonsterStageStats(def, 0, rar, nowHidden);
    this.renderDecksTab();
    this.toast(`${nowHidden ? '💠 HIDDEN ABILITY' : '⚪ HABILIDADE COMUM'} — ${st.name} (${st.atk}/${st.def}): ${formatAbilityText(st.abilities)}`);
  },

  selectDeckSlot(slotIdx) {
    AudioEngine.play('tap');
    GameState.data.activeDeckIdx = slotIdx;
    GameState.save();
    this.renderDecksTab();
  },

  renderDecksTab() {
    const activeDeck = GameState.getActiveDeck();
    const viewMode = (GameState.data && GameState.data.deckViewMode) || 'grouped';

    const viewBtn = document.getElementById('deck-view-mode-btn');
    if (viewBtn) {
      viewBtn.classList.toggle('split-active', viewMode === 'split');
      viewBtn.innerHTML = viewMode === 'split' ? '🃏 Separadas (425)' : '🔀 Chaveador';
    }

    const valEl = document.getElementById('deck-value-num');
    if (valEl) valEl.textContent = GameState.getDeckValue(activeDeck);

    const ratioEl = document.getElementById('deck-count-ratio');
    if (ratioEl) ratioEl.textContent = `${activeDeck.length}/20`;

    const slotWrap = document.getElementById('deck-slots-bar');
    if (slotWrap) {
      slotWrap.innerHTML = GameState.data.decks.map((dk, idx) =>
        `<button class="seg-btn ${idx === GameState.data.activeDeckIdx ? 'active' : ''}" style="padding:4px 8px; font-size:10px;" onclick="UI.selectDeckSlot(${idx})">D${idx + 1}</button>`
      ).join('');
    }

    document.querySelectorAll('#deck-type-filters .bp-tab').forEach(b => {
      const ft = b.getAttribute('data-ftype');
      b.classList.toggle('active', ft === this.deckFilterType);
      const cntEl = b.querySelector('.bp-cnt');
      if (cntEl) {
        if (ft === 'monster') {
          const allM = CARD_DB.filter(c => c.type === 'monster');
          const ownM = allM.filter(c => GameState.getCardOwned(c.id, false) > 0).length;
          cntEl.textContent = `${ownM}/${allM.length}`;
        } else if (ft === 'hidden') {
          const allH = CARD_DB.filter(c => c.type === 'monster' && c.hasHidden);
          const ownH = allH.filter(c => GameState.getCardOwned(c.id, true) > 0).length;
          cntEl.textContent = `${ownH}/${allH.length}`;
        } else if (ft === 'stones') {
          const allS = CARD_DB.filter(c => c.type !== 'monster');
          const ownS = allS.filter(c => GameState.getCardOwned(c.id, false) > 0).length;
          cntEl.textContent = `${ownS}/${allS.length}`;
        }
      }
    });
    document.querySelectorAll('#deck-el-filters .glyph-filter-btn').forEach(b => {
      b.classList.toggle('active', b.getAttribute('data-el') === this.deckFilterEl);
    });

    // Right-hand Vertical Stack of cards currently in Active Deck (separates Common vs #hidden!)
    const stackEl = document.getElementById('deck-active-stack');
    if (stackEl) {
      const grouped = [];
      const seen = {};
      activeDeck.forEach(rawRef => {
        const { cardId, isHidden, ref } = parseCardRef(rawRef);
        if (!seen[ref]) {
          seen[ref] = { ref, cardId, isHidden, count: 0 };
          grouped.push(seen[ref]);
        }
        seen[ref].count += 1;
      });

      stackEl.innerHTML = grouped.length ? grouped.map(g => {
        const def = CARD_MAP[g.cardId];
        if (!def) return '';
        const rar = GameState.getCardRarity(g.cardId, g.isHidden);
        let img = def.img || 'midia/stones/stone_1.png';
        let nm = MB_I18N.locName(def);
        let statTxt = def.isKeystone ? 'KEY' : 'STONE';
        if (def.type === 'monster') {
          const st = getMonsterStageStats(def, 0, rar, g.isHidden);
          img = `midia/${def.id}_s1.png`;
          nm = st.name;
          statTxt = `${st.atk}/${st.def}`;
        }
        const hiddenPill = g.isHidden
          ? `<span style="color:#84ffff; font-size:9px; margin-left:3px;" title="Hidden Ability (Champion)">💠</span>`
          : '';
        return `
          <div class="deck-stack-row" style="${g.isHidden ? 'border-color:rgba(0,229,255,0.55); background:rgba(0,176,255,0.12);' : ''}" onclick="UI.removeOneFromActiveDeck('${g.ref}')" title="Clique para remover 1 cópia">
            <img src="${img}" alt="${nm}" class="stack-row-thumb" />
            <div class="stack-row-info">
              <div class="stack-row-name">${nm.toUpperCase()}${hiddenPill}</div>
              <div class="stack-row-sub">x${g.count} &nbsp;•&nbsp; ${statTxt}</div>
            </div>
          </div>
        `;
      }).join('') : `<div style="text-align:center; color:#90a4ae; font-size:11px; padding:18px 6px;">Deck vazio (0/20). Clique nas cartas ao lado para adicionar!</div>`;
    }

    const grid = document.getElementById('deck-cards-grid');
    if (!grid) return;

    const filtered = CARD_DB.filter(c => {
      if (this.deckFilterType === 'monster' && c.type !== 'monster') return false;
      if (this.deckFilterType === 'hidden' && !(c.type === 'monster' && c.hasHidden)) return false;
      if (this.deckFilterType === 'stones' && c.type === 'monster') return false;
      if (this.deckFilterEl !== 'all') {
        const matchEl = GameState.unitHasElement(c, this.deckFilterEl) || (c.validElements && c.validElements.includes(this.deckFilterEl));
        if (!matchEl) return false;
      }
      if (this.searchQuery) {
        if (c.type === 'monster') {
          const normHay = c.stages.map(s => s.name + ' ' + (s.abilities || []).map(a => a.name + ' ' + a.desc + ' ' + a.descEN).join(' ')).join(' ');
          const hidHay = c.hiddenVariant
            ? 'hidden champion ' + c.hiddenVariant.stages.map(s => s.name + ' ' + (s.abilities || []).map(a => a.name + ' ' + a.desc + ' ' + a.descEN).join(' ')).join(' ')
            : '';
          const hay = `${normHay} ${hidHay} ${c.bg}`.toLowerCase();
          if (!hay.includes(this.searchQuery)) return false;
        } else {
          const hay = `${c.name} ${c.nameEN || ''} ${c.desc} ${c.descEN || ''}`.toLowerCase();
          if (!hay.includes(this.searchQuery)) return false;
        }
      }
      return true;
    });

    // Build render entries according to Hybrid Mode (Opção C: Grouped Switcher vs. Split Side-by-Side!)
    const entriesToRender = [];
    filtered.forEach(c => {
      if (c.type === 'monster' && c.hasHidden && viewMode === 'split') {
        entriesToRender.push({ def: c, isHidden: false, showSwitch: false });
        entriesToRender.push({ def: c, isHidden: true, showSwitch: false });
      } else if (c.type === 'monster' && c.hasHidden) {
        // In 'hidden' filter tab + grouped mode, default to showing the Hidden side unless user explicitly set 'normal'
        const hasExplicit = GameState.data.selectedVariants && GameState.data.selectedVariants[c.id];
        const useHid = hasExplicit
          ? GameState.isHiddenSelected(c.id)
          : (this.deckFilterType === 'hidden' ? true : false);
        entriesToRender.push({ def: c, isHidden: useHid, showSwitch: true });
      } else {
        entriesToRender.push({ def: c, isHidden: false, showSwitch: false });
      }
    });

    // Ordena cartas desbloqueadas (owned > 0) no topo para montar o deck facilmente, e cartas bloqueadas abaixo como enciclopédia
    entriesToRender.sort((a, b) => {
      const oa = GameState.getCardOwned(a.def.id, a.isHidden);
      const ob = GameState.getCardOwned(b.def.id, b.isHidden);
      if ((ob > 0) !== (oa > 0)) return (ob > 0 ? 1 : 0) - (oa > 0 ? 1 : 0);
      return ob - oa;
    });

    let html = '';
    entriesToRender.forEach(({ def: c, isHidden, showSwitch }) => {
      const ref = makeCardRef(c.id, isHidden);
      const owned = GameState.getCardOwned(c.id, isHidden);
      const rar = GameState.getCardRarity(c.id, isHidden);
      const inDeck = GameState.countInActiveDeck(ref);
      const rawLimit = (isHidden && c.hiddenVariant && c.hiddenVariant.deckLimit) || c.deckLimit || 2;
      const limit = Math.min(owned, rawLimit);
      const isUnowned = owned <= 0;
      const reachedLimit = !isUnowned && inDeck >= limit;
      const availLeft = Math.max(0, owned - inDeck);

      html += this.renderCardComponentHTML(c, rar, {
        isHidden,
        showVariantSwitch: showSwitch,
        badgeText: isUnowned ? '🔒 0' : `X${availLeft}`,
        badgeStyle: isUnowned ? 'background:rgba(213,0,0,0.88); color:#fff;' : (inDeck > 0 ? 'background:#ffca28; color:#1a1000;' : ''),
        cardStyle: isUnowned ? 'opacity:0.42; filter:grayscale(0.88);' : '',
        showInfoBtn: true,
        showDeckLimit: true,
        deckLocked: isUnowned || reachedLimit,
        onClick: isUnowned
          ? `AudioEngine.play('error'); UI.toast('🔒 Carta bloqueada! Conquiste na Campanha, Loja ou Arena.'); UI.openCardInspector('${c.id}', ${rar}, 0, ${isHidden})`
          : `UI.onDeckCardToggle('${ref}')`
      });
    });
    grid.innerHTML = html;
  },

  onDeckCardToggle(cardRef) {
    const deck = GameState.getActiveDeck();
    const check = GameState.canAddCardToDeck(deck, cardRef);
    if (!check.ok) {
      AudioEngine.play('error');
      this.toast(check.reason);
      return;
    }
    AudioEngine.play('tap');
    deck.push(parseCardRef(cardRef).ref);
    GameState.save();
    this.renderDecksTab();
  },

  removeOneFromActiveDeck(cardRef) {
    AudioEngine.play('draw');
    const normRef = parseCardRef(cardRef).ref;
    const deck = GameState.getActiveDeck();
    const idx = deck.lastIndexOf(normRef);
    if (idx !== -1) {
      deck.splice(idx, 1);
      GameState.save();
      this.renderDecksTab();
    }
  },

  clearActiveDeck() {
    AudioEngine.play('tap');
    GameState.data.decks[GameState.data.activeDeckIdx].cards = [];
    GameState.save();
    this.renderDecksTab();
  },

  autoBuildActiveDeck() {
    AudioEngine.play('evolve');
    const col = GameState.data.collection;
    const newDeck = [];
    const targetEl = this.deckFilterEl !== 'all' ? this.deckFilterEl : null;
    const preferHidden = this.deckFilterType === 'hidden';

    const candidateRefs = [];
    CARD_DB.forEach(c => {
      if (c.type !== 'monster') return;
      if (targetEl && !GameState.unitHasElement(c, targetEl)) return;
      if (preferHidden) {
        if (c.hasHidden && (GameState.getCollectionEntry(c.id, true)?.owned || 0) > 0) {
          candidateRefs.push({ def: c, ref: `${c.id}#hidden`, rar: GameState.getCardRarity(c.id, true) });
        }
      } else {
        const hasHid = c.hasHidden && GameState.isHiddenSelected(c.id) && (GameState.getCollectionEntry(c.id, true)?.owned || 0) > 0;
        const hasNorm = (GameState.getCollectionEntry(c.id, false)?.owned || 0) > 0;
        if (hasHid) {
          candidateRefs.push({ def: c, ref: `${c.id}#hidden`, rar: GameState.getCardRarity(c.id, true) });
        } else if (hasNorm) {
          candidateRefs.push({ def: c, ref: c.id, rar: GameState.getCardRarity(c.id, false) });
        } else if (c.hasHidden && (GameState.getCollectionEntry(c.id, true)?.owned || 0) > 0) {
          candidateRefs.push({ def: c, ref: `${c.id}#hidden`, rar: GameState.getCardRarity(c.id, true) });
        }
      }
    });
    candidateRefs.sort((a, b) => b.rar - a.rar);

    const elsUsed = new Set();
    for (const item of candidateRefs) {
      for (let i = 0; i < 2 && newDeck.length < 13; i++) {
        if (GameState.canAddCardToDeck(newDeck, item.ref).ok) {
          newDeck.push(item.ref);
          extractElementList(item.def).forEach(e => elsUsed.add(e));
        }
      }
    }

    const ownedEvos = CARD_DB.filter(c => c.type === 'evo' && col[c.id]?.owned > 0);
    for (const s of ownedEvos) {
      const compat = [...elsUsed].some(el => GameState.isStoneCompatibleWithMonster(s, el));
      if (compat) {
        for (let i = 0; i < 2 && newDeck.length < 18; i++) {
          if (GameState.canAddCardToDeck(newDeck, s.id).ok) newDeck.push(s.id);
        }
      }
    }

    const ownedKeystones = CARD_DB.filter(c => c.isKeystone && col[c.id]?.owned > 0);
    for (const k of ownedKeystones) {
      const compat = [...elsUsed].some(el => (k.validElements && k.validElements.includes(el)) || k.validElements?.includes('rainbow'));
      if (compat && GameState.canAddCardToDeck(newDeck, k.id).ok && newDeck.length < 20) {
        newDeck.push(k.id);
      }
    }

    for (const c of CARD_DB) {
      while (newDeck.length < 20 && GameState.canAddCardToDeck(newDeck, c.id).ok) {
        newDeck.push(c.id);
      }
      if (c.type === 'monster' && c.hasHidden) {
        while (newDeck.length < 20 && GameState.canAddCardToDeck(newDeck, `${c.id}#hidden`).ok) {
          newDeck.push(`${c.id}#hidden`);
        }
      }
      if (newDeck.length >= 20) break;
    }

    GameState.data.decks[GameState.data.activeDeckIdx].cards = newDeck.slice(0, 20);
    GameState.save();
    this.renderDecksTab();
    this.toast('⚡ Deck 20/20 sugerido e salvo automaticamente!');
  },

  /* =====================================================================
     ABA 4: FUSÃO DE RARIDADE (6 NÍVEIS, COMUM & HIDDEN SEPARADOS) & RECICLAGEM
     ===================================================================== */
  renderFusionTab() {
    const grid = document.getElementById('fusion-cards-grid');
    if (!grid) return;

    const allItems = [];
    CARD_DB.forEach(c => {
      allItems.push({ def: c, isHidden: false, ref: c.id });
      if (c.type === 'monster' && c.hasHidden && c.hiddenVariant) {
        allItems.push({ def: c, isHidden: true, ref: `${c.id}#hidden` });
      }
    });

    allItems.sort((a, b) => {
      const ea = GameState.getCollectionEntry(a.def.id, a.isHidden) || { owned: 0, rarity: 0 };
      const eb = GameState.getCollectionEntry(b.def.id, b.isHidden) || { owned: 0, rarity: 0 };
      const hasA = (ea.owned || 0) > 0 ? 1 : 0;
      const hasB = (eb.owned || 0) > 0 ? 1 : 0;
      if (hasB !== hasA) return hasB - hasA;
      const ra = RARITIES[ea.rarity];
      const rb = RARITIES[eb.rarity];
      const readyA = (hasA && ra.dupesNeeded && ea.owned >= ra.dupesNeeded) ? 1 : 0;
      const readyB = (hasB && rb.dupesNeeded && eb.owned >= rb.dupesNeeded) ? 1 : 0;
      if (readyB !== readyA) return readyB - readyA;
      if (eb.owned !== ea.owned) return eb.owned - ea.owned;
      if (a.isHidden !== b.isHidden) return (b.isHidden ? 1 : 0) - (a.isHidden ? 1 : 0);
      return 0;
    });

    grid.innerHTML = allItems.map(it => {
      const entry = GameState.getCollectionEntry(it.def.id, it.isHidden) || { owned: 0, rarity: 0 };
      const rInfo = RARITIES[entry.rarity];
      const isUnowned = (entry.owned || 0) <= 0;
      const canFuse = !isUnowned && rInfo.dupesNeeded && entry.owned >= rInfo.dupesNeeded;
      return this.renderCardComponentHTML(it.def, entry.rarity, {
        isHidden: it.isHidden,
        badgeText: isUnowned ? '🔒 0' : (rInfo.dupesNeeded ? `${entry.owned}/${rInfo.dupesNeeded}` : `x${entry.owned} ★`),
        badgeStyle: isUnowned ? 'background:rgba(213,0,0,0.85); color:#fff;' : (canFuse ? 'background:#00e676; color:#041208;' : ''),
        cardStyle: canFuse ? 'box-shadow: 0 0 12px #00e676;' : (isUnowned ? 'opacity:0.36; filter:grayscale(0.9);' : ''),
        showInfoBtn: true,
        onClick: isUnowned
          ? `AudioEngine.play('error'); UI.toast('🔒 Você ainda não possui esta carta!'); UI.openCardInspector('${it.def.id}', ${entry.rarity}, 0, ${it.isHidden})`
          : `UI.openFusionModal('${it.ref}')`
      });
    }).join('');
  },

  openFusionModal(cardRef) {
    AudioEngine.play('tap');
    const { cardId, isHidden, ref } = parseCardRef(cardRef);
    const def = CARD_MAP[cardId];
    if (!def) return;
    const entry = GameState.getCollectionEntry(cardId, isHidden);
    if (!entry || (entry.owned || 0) <= 0) {
      this.toast('🔒 Você ainda não possui esta carta!');
      return;
    }
    const currRar = RARITIES[entry.rarity];
    const nextRar = RARITIES[entry.rarity + 1];
    const cardName = def.type === 'monster'
      ? `${isHidden ? '💠 ' : ''}${def.stages[0].name}${isHidden ? ' (Hidden / Champion)' : ''}`
      : MB_I18N.locName(def);
    const sellGoldBase = (isHidden && def.hiddenVariant && def.hiddenVariant.sellGold) || def.sellGold || 25;
    const sellPrice = sellGoldBase * (entry.rarity + 1);
    const canSell = entry.owned > 1;

    const fuseSection = nextRar ? `
      <div style="display:flex; align-items:center; justify-content:center; gap:12px;">
        <div style="width:115px;">${this.renderCardComponentHTML(def, entry.rarity, { isHidden, hideCount: true })}</div>
        <div style="font-size:22px; font-weight:900; color:var(--accent);">➔</div>
        <div style="width:115px;">${this.renderCardComponentHTML(def, entry.rarity + 1, { isHidden, hideCount: true })}</div>
      </div>
      <div style="background:rgba(255,255,255,0.06); padding:9px; border-radius:10px; font-size:12px;">
        📦 Cópias: <b>${entry.owned}/${currRar.dupesNeeded}</b> &nbsp;|&nbsp; 🪙 Custo: <b>${currRar.goldCost} Ouro</b>
      </div>
      <button class="btn-gold" ${(entry.owned >= currRar.dupesNeeded && GameState.data.gold >= currRar.goldCost) ? '' : 'disabled style="opacity:0.4;"'} onclick="UI.executeFusion('${ref}')">
        🧬 ${MB_I18N.t('fuse_btn')} (${nextRar.name})
      </button>
    ` : `<div style="color:#ff4081; font-weight:900;">🌟 Raridade Máxima (Mega Legendary)!</div>`;

    this.openModal(`
      <div style="text-align:center; display:flex; flex-direction:column; gap:11px;">
        <h3>🧬 ${cardName}</h3>
        ${fuseSection}
        <div style="border-top:1px solid rgba(255,255,255,0.12); padding-top:10px; display:flex; gap:8px;">
          <button class="btn-primary" style="flex:1; background:rgba(255,255,255,0.12); color:#fff;" ${canSell ? '' : 'disabled style="flex:1; opacity:0.4;"'} onclick="UI.sellExtraCopy('${ref}')">
            🪙 ${MB_I18N.t('recycle_btn')} (+${sellPrice} Ouro)
          </button>
          <button class="btn-primary" style="flex:1;" onclick="UI.openCardInspector('${cardId}', ${entry.rarity}, 0, ${isHidden})">🔍 Inspecionar</button>
        </div>
      </div>
    `);
  },

  executeFusion(cardRef) {
    const { cardId, isHidden, ref } = parseCardRef(cardRef);
    const entry = GameState.getCollectionEntry(cardId, isHidden);
    const currRar = entry && RARITIES[entry.rarity];
    if (!currRar || !currRar.dupesNeeded || entry.owned < currRar.dupesNeeded || GameState.data.gold < currRar.goldCost) return;

    AudioEngine.play('fusion');
    GameState.data.gold -= currRar.goldCost;
    entry.owned = Math.max(1, entry.owned - (currRar.dupesNeeded - 1));
    entry.rarity += 1;
    GameState.data.questStats.fusions = (GameState.data.questStats.fusions || 0) + 1;

    // Ajusta decks caso a fusão tenha consumido cópias além do limite possuído
    GameState.data.decks.forEach(dk => {
      while (dk.cards.filter(r => parseCardRef(r).ref === ref).length > entry.owned) {
        const lastIdx = dk.cards.map(r => parseCardRef(r).ref).lastIndexOf(ref);
        if (lastIdx !== -1) dk.cards.splice(lastIdx, 1);
        else break;
      }
    });

    GameState.save();
    this.refreshAll();
    this.openFusionModal(ref);
  },

  sellExtraCopy(cardRef) {
    const { cardId, isHidden, ref } = parseCardRef(cardRef);
    const def = CARD_MAP[cardId];
    const entry = GameState.getCollectionEntry(cardId, isHidden);
    if (!def || !entry || entry.owned <= 1) return;

    AudioEngine.play('cash');
    const sellGoldBase = (isHidden && def.hiddenVariant && def.hiddenVariant.sellGold) || def.sellGold || 25;
    const gain = sellGoldBase * (entry.rarity + 1);
    entry.owned -= 1;
    GameState.data.gold += gain;

    GameState.data.decks.forEach(dk => {
      while (dk.cards.filter(r => parseCardRef(r).ref === ref).length > entry.owned) {
        const lastIdx = dk.cards.map(r => parseCardRef(r).ref).lastIndexOf(ref);
        if (lastIdx !== -1) dk.cards.splice(lastIdx, 1);
        else break;
      }
    });

    GameState.save();
    this.refreshAll();
    this.toast(`🪙 Cópia reciclada por +${gain} Ouro!`);
    this.openFusionModal(ref);
  },

  /* =====================================================================
     ABA 5: LOJA DE PACOTES (EDIÇÕES & CHAMPION HIDDEN PACK) & OFERTAS
     ===================================================================== */
  getShopPacksList() {
    const base = (APK_DB && APK_DB.packs) ? [...APK_DB.packs] : [];
    if (!base.some(p => p.id === 'pack_champion')) {
      base.splice(3, 0, {
        id: 'pack_champion',
        name: 'Champion Hidden Ability Pack',
        nameEN: 'Champion Hidden Ability Pack',
        nameES: 'Sobre Champion Hidden',
        costType: 'gold',
        cost: 350,
        edition: 'champion',
        bonusRarity: 1,
        desc: '5 Cartas com 1 Monstro 💠 Hidden Ability (Champion Edition) GARANTIDO!',
        descEN: '5 Cards with 1 GUARANTEED 💠 Hidden Ability (Champion Edition) Monster!',
        descES: '5 Cartas con 1 Monstruo 💠 Hidden Ability GARANTIZADO!'
      });
    }
    return base;
  },

  renderShopTab() {
    const container = document.getElementById('shop-root');
    if (!container) return;

    const packsHTML = this.getShopPacksList().map(p => {
      const ico = p.costType === 'gold' ? '🪙' : (p.costType === 'gems' ? '💎' : '🔮');
      const isChamp = p.id === 'pack_champion';
      return `
        <div class="portal-card" style="${isChamp ? 'border-color:rgba(0,229,255,0.65); background:linear-gradient(135deg, rgba(0,229,255,0.14), rgba(13,19,38,0.96));' : ''}">
          <div class="portal-left">
            <div class="portal-orb" style="background:${isChamp ? 'rgba(0,229,255,0.24)' : 'rgba(0,229,255,0.16)'}; border:2px solid ${isChamp ? '#84ffff' : '#00e5ff'};">${isChamp ? '💠' : '🎁'}</div>
            <div class="portal-info">
              <div class="portal-stage-tag">${isChamp ? 'CHAMPION EDITION • 1 HIDDEN GARANTIDA' : 'BOOSTER PACK • 5 CARTAS'}</div>
              <div class="portal-name">${MB_I18N.locName(p)}</div>
              <div class="portal-meta"><span>${MB_I18N.locDesc(p)}</span></div>
            </div>
          </div>
          <button class="btn-gold" onclick="UI.buyBoosterPack('${p.id}')">${ico} ${p.cost}</button>
        </div>
      `;
    }).join('');

    const singlesHTML = (APK_DB.specialShop || []).map(s => {
      const def = CARD_MAP[s.cardId];
      if (!def) return '';
      const ico = s.costType === 'gold' ? '🪙' : '🔮';
      return `
        <div style="display:flex; flex-direction:column; gap:5px; background:rgba(0,0,0,0.35); padding:8px; border-radius:12px; border:1px solid var(--border-soft);">
          ${this.renderCardComponentHTML(def, s.rarity, { hideCount: true, showInfoBtn: true })}
          <button class="btn-primary" style="width:100%; padding:6px;" onclick="UI.buySingleCard('${s.id}')">${ico} ${s.cost}</button>
        </div>
      `;
    }).join('');

    container.innerHTML = `
      <div class="portal-list">${packsHTML}</div>
      <h3 style="font-size:14px; color:#ffd54f; margin-top:6px;">🏪 Ofertas Diretas (Quest Shop & Raid Vault)</h3>
      <div class="cards-grid">${singlesHTML}</div>
    `;
  },

  buyBoosterPack(packId) {
    const pack = this.getShopPacksList().find(p => p.id === packId);
    if (!pack) return;
    const d = GameState.data;
    if (pack.costType === 'gold' && d.gold < pack.cost) return this.toast('⚠️ Ouro insuficiente!');
    if (pack.costType === 'gems' && d.gems < pack.cost) return this.toast('⚠️ Gemas insuficientes!');
    if (pack.costType === 'tokens' && d.tokens < pack.cost) return this.toast('⚠️ Fichas insuficientes!');

    d[pack.costType] -= pack.cost;
    d.questStats.packs = (d.questStats.packs || 0) + 1;
    AudioEngine.play('packOpen');

    const hiddenPool = CARD_DB.filter(c => c.type === 'monster' && c.hasHidden);
    let pool = CARD_DB;
    if (pack.id === 'pack_core') {
      pool = CARD_DB.filter(c => c.edition === 'edition_01' || (c.type === 'evo' && (!c.validElements || c.validElements.length === 1)));
    } else if (pack.id === 'pack_origin') {
      pool = CARD_DB.filter(c => c.edition === 'edition_02' || c.isKeystone || (c.validElements && c.validElements.length === 2));
    } else if (pack.id === 'pack_portals') {
      pool = CARD_DB.filter(c => c.isPortal || (c.bg && (c.bg.includes('portal') || c.bg.includes('skin'))) || c.type === 'util');
    }
    if (!pool.length) pool = CARD_DB;

    const pulls = [];
    for (let i = 0; i < 5; i++) {
      const guaranteedHidden = pack.id === 'pack_champion' && i === 4;
      const hiddenChance = pack.id === 'pack_champion' ? 0.25 : (pack.bonusRarity >= 3 ? 0.35 : (pack.bonusRarity >= 2 ? 0.2 : 0.04));
      const rollHidden = hiddenPool.length > 0 && (guaranteedHidden || Math.random() < hiddenChance);
      const picked = rollHidden
        ? hiddenPool[Math.floor(Math.random() * hiddenPool.length)]
        : pool[Math.floor(Math.random() * pool.length)];

      const copies = pack.bonusRarity >= 2 ? 2 : 1;
      const baseMinRar = rollHidden
        ? (picked.hiddenVariant?.baseRarity || 0)
        : (picked.baseRarity || 0);
      const bonusRar = (pack.bonusRarity > 0 && Math.random() < 0.45) ? Math.min(5, Math.max(baseMinRar, pack.bonusRarity)) : baseMinRar;
      const res = GameState.grantCardToCollection(picked.id, copies, bonusRar, rollHidden);
      pulls.push({
        def: picked,
        isHidden: rollHidden,
        rarity: (res && res.entry) ? res.entry.rarity : bonusRar,
        copies,
        isNew: !!(res && res.wasLocked)
      });
    }

    GameState.save();
    this.refreshAll();

    const cardsHTML = pulls.map(p => this.renderCardComponentHTML(p.def, p.rarity, {
      isHidden: p.isHidden,
      badgeText: p.isNew ? `🆕 +${p.copies}` : `+${p.copies}`,
      badgeStyle: p.isHidden ? 'background:#00e5ff; color:#03121e;' : 'background:#00e676; color:#041208;'
    })).join('');
    this.openModal(`
      <div style="text-align:center; display:flex; flex-direction:column; gap:12px;">
        <h3 style="color:#ffd54f;">🎁 ${MB_I18N.locName(pack)}!</h3>
        <div style="display:grid; grid-template-columns:repeat(5, 1fr); gap:6px;">${cardsHTML}</div>
        <div style="display:flex; gap:8px;">
          <button class="btn-gold" style="flex:1;" onclick="UI.buyBoosterPack('${pack.id}')">🔄 Abrir Outro</button>
          <button class="btn-primary" style="flex:1;" onclick="UI.closeModal()">OK</button>
        </div>
      </div>
    `);
  },

  buySingleCard(offerId) {
    const offer = (APK_DB.specialShop || []).find(s => s.id === offerId);
    if (!offer) return;
    const d = GameState.data;
    if (d[offer.costType] < offer.cost) return this.toast('⚠️ Saldo insuficiente!');
    d[offer.costType] -= offer.cost;
    const res = GameState.grantCardToCollection(offer.cardId, 1, offer.rarity, false);
    AudioEngine.play('cash');
    GameState.save();
    this.refreshAll();
    this.toast(res && res.wasLocked ? '🆕 Nova carta desbloqueada e adicionada à coleção!' : '🃏 Carta adquirida!');
  },

  /* =====================================================================
     ABA 6: MISSÕES, 33 DIAS & 9 INSÍGNIAS
     ===================================================================== */
  renderQuestsTab() {
    const container = document.getElementById('quests-root');
    if (!container) return;

    const d = GameState.data;
    const today = new Date().toISOString().slice(0, 10);
    const canClaimDaily = d.dailyLastClaim !== today;
    const dayObj = APK_DB.dailyRewards[(d.dailyDay - 1) % APK_DB.dailyRewards.length] || { day: 1, gold: 100, gems: 5 };

    d.questStats.stars = GameState.getTotalStars();
    const questsHTML = APK_DB.quests.map(q => {
      const claimed = !!d.questsClaimed[q.id];
      const prog = Math.min(q.target, d.questStats[q.type] || 0);
      const ready = !claimed && prog >= q.target;
      return `
        <div class="portal-card" style="${ready ? 'border-color:#00e676;' : ''}">
          <div class="portal-left">
            <div class="portal-orb" style="background:rgba(0,230,118,0.15); border:2px solid #00e676;">📜</div>
            <div class="portal-info">
              <div class="portal-stage-tag">${prog} / ${q.target} ${claimed ? '• ✓ RESGATADA' : ''}</div>
              <div class="portal-name">${MB_I18N.locName(q)}</div>
              <div class="portal-meta"><span>${MB_I18N.locDesc(q)}</span><span>🪙+${q.gold} 💎+${q.gems}</span></div>
            </div>
          </div>
          ${claimed ? `<span style="font-size:11px; color:#00e676; font-weight:900;">✓ OK</span>`
                    : `<button class="btn-gold" ${ready ? '' : 'disabled style="opacity:0.4;"'} onclick="UI.claimQuest('${q.id}')">Resgatar</button>`}
        </div>
      `;
    }).join('');

    const badgesHTML = APK_DB.badges.map(b => {
      const reqLevel = b.mapRequired * 15;
      const unlocked = ((d.unlockedLevel && d.unlockedLevel.normal) || 1) > reqLevel;
      const claimed = !!d.badgesClaimed[b.sku];
      return `
        <div class="portal-card" style="padding:9px 11px; ${unlocked ? '' : 'opacity:0.55;'}">
          <div class="portal-left">
            <div class="portal-orb" style="background:rgba(255,202,40,0.18); border:2px solid #ffd54f;">${unlocked ? '🛡️' : '🔒'}</div>
            <div class="portal-info">
              <div class="portal-stage-tag">INSÍGNIA #${b.index} (Concluir Mapa ${b.mapRequired} — Fase #${reqLevel})</div>
              <div class="portal-name">${MB_I18N.locName(b)}</div>
              <div class="portal-meta"><span>🪙+${b.goldReward} 💎+${b.gemReward}</span></div>
            </div>
          </div>
          ${claimed ? `<span style="color:#ffd54f; font-weight:900;">★ ATIVA</span>`
                    : `<button class="btn-primary" ${unlocked ? '' : 'disabled style="opacity:0.4; cursor:not-allowed;"'} onclick="UI.claimBadge('${b.sku}')">${unlocked ? 'Obter' : '🔒 Bloqueada'}</button>`}
        </div>
      `;
    }).join('');

    container.innerHTML = `
      <div class="portal-card" style="border-color:var(--accent-gold); background:linear-gradient(135deg, rgba(255,202,40,0.18), rgba(16,24,48,0.95));">
        <div class="portal-left">
          <div class="portal-orb" style="background:rgba(255,202,40,0.25); border:2px solid #ffd54f;">📅</div>
          <div class="portal-info">
            <div class="portal-stage-tag" style="color:#ffd54f;">${MB_I18N.t('daily_rewards')} — DIA ${d.dailyDay}/33</div>
            <div class="portal-name">Bônus Diário: 🪙 +${dayObj.gold} Ouro ${dayObj.gems ? `• 💎 +${dayObj.gems} Gemas` : ''}</div>
          </div>
        </div>
        <button class="btn-gold" ${canClaimDaily ? '' : 'disabled style="opacity:0.45;"'} onclick="UI.claimDailyReward()">
          ${canClaimDaily ? '🎁 Coletar Hoje!' : '✓ Coletado'}
        </button>
      </div>
      <div class="portal-list">${questsHTML}</div>
      <h3 style="font-size:14px; color:#ffd54f; margin-top:6px;">🛡️ ${MB_I18N.t('badges_title')}</h3>
      <div class="portal-list">${badgesHTML}</div>
    `;
  },

  claimDailyReward() {
    const d = GameState.data;
    const today = new Date().toISOString().slice(0, 10);
    if (d.dailyLastClaim === today) return;
    const dayObj = APK_DB.dailyRewards[(d.dailyDay - 1) % APK_DB.dailyRewards.length] || { gold: 100, gems: 5, tokens: 0 };
    d.gold += dayObj.gold;
    d.gems += dayObj.gems || 0;
    d.tokens += dayObj.tokens || 0;
    d.dailyLastClaim = today;
    d.dailyDay = (d.dailyDay % 33) + 1;
    AudioEngine.play('cash');
    GameState.save();
    this.refreshAll();
    this.toast(`🎁 +${dayObj.gold} Ouro coletado!`);
  },

  claimQuest(qId) {
    const q = APK_DB.quests.find(x => x.id === qId);
    if (!q || GameState.data.questsClaimed[qId]) return;
    GameState.data.questStats.stars = GameState.getTotalStars();
    const prog = GameState.data.questStats[q.type] || 0;
    if (prog < q.target) {
      AudioEngine.play('error');
      this.toast(`🔒 Progresso insuficiente (${prog}/${q.target}) para resgatar esta missão!`);
      return;
    }
    GameState.data.questsClaimed[qId] = true;
    GameState.data.gold += q.gold;
    GameState.data.gems += q.gems;
    AudioEngine.play('cash');
    GameState.save();
    this.refreshAll();
    this.toast(`🎉 +${q.gold} Ouro & +${q.gems} Gemas!`);
  },

  claimBadge(bSku) {
    const b = APK_DB.badges.find(x => x.sku === bSku);
    if (!b || GameState.data.badgesClaimed[bSku]) return;
    const reqLevel = b.mapRequired * 15;
    if (((GameState.data.unlockedLevel && GameState.data.unlockedLevel.normal) || 1) <= reqLevel) {
      AudioEngine.play('error');
      this.toast(`🔒 Conclua o Mapa ${b.mapRequired} (Fase #${reqLevel}) para desbloquear esta Insígnia!`);
      return;
    }
    GameState.data.badgesClaimed[bSku] = true;
    GameState.data.gold += b.goldReward;
    GameState.data.gems += b.gemReward;
    AudioEngine.play('epicCard');
    GameState.save();
    this.refreshAll();
    this.toast(`🛡️ Insígnia ${MB_I18N.locName(b)} conquistada!`);
  },

  /* =====================================================================
     INSPETOR SCI-FI METÁLICO DE 3 COLUNAS + COMPARADOR COMUM ⇄ HIDDEN!
     ===================================================================== */
  switchInspectorLineage(cardId, toHidden, stageIdx = 0) {
    AudioEngine.play('evolve');
    GameState.setVariantSelection(cardId, toHidden ? 'hidden' : 'normal');
    if (this.currentTab === 'decks') this.renderDecksTab();
    const targetRar = GameState.getCardRarity(cardId, toHidden);
    this.openCardInspector(cardId, targetRar, stageIdx, toHidden);
  },

  openCardInspector(cardRefOrId, rarityId = null, highlightStageIdx = 0, isHiddenOverride = null) {
    const parsed = parseCardRef(cardRefOrId);
    const def = CARD_MAP[parsed.cardId];
    if (!def) return;
    const isHidden = (def.type === 'monster' && def.hasHidden && def.hiddenVariant)
      ? (isHiddenOverride !== null ? !!isHiddenOverride : (parsed.isHidden || GameState.isHiddenSelected(def.id)))
      : false;
    const rar = rarityId !== null ? rarityId : GameState.getCardRarity(def.id, isHidden);
    const rarInfo = RARITIES[rar] || RARITIES[0];
    const els = def.elements || [def.element];
    const el1 = ELEMENTS[els[0]] || ELEMENTS.rainbow;
    const el2 = els[1] ? ELEMENTS[els[1]] : null;

    const editionNames = {
      edition_01: 'Core Continent Cards',
      edition_02: 'Origins Expansion Cards',
      edition_14: 'Origins Expansion Cards',
      edition_21: 'Portal Expansion Cards',
      edition_41: 'Champion Expansion Card (Hidden Ability)',
      edition_42: 'Champion Expansion Card (Hidden Ability)'
    };
    const activeEd = (isHidden && def.hiddenVariant && def.hiddenVariant.edition) || def.edition;
    const edTitle = isHidden
      ? '💠 Champion Expansion Card — Hidden Ability'
      : (editionNames[activeEd] || 'Monster Battles Cards');

    let rarPills = '';
    RARITIES.forEach(rObj => {
      const isSelRar = rObj.id === rar;
      rarPills += `<button onclick="UI.openCardInspector('${def.id}', ${rObj.id}, ${highlightStageIdx}, ${isHidden})" class="scifi-rar-pill ${isSelRar ? 'active' : ''}" style="--rc:${rObj.color};">${rObj.name.split(' ')[0]}</button>`;
    });

    if (def.type === 'monster') {
      const stagesSrc = (isHidden && def.hiddenVariant) ? def.hiddenVariant.stages : def.stages;
      const maxSt = stagesSrc.length || 1;
      const safeStageIdx = Math.min(Math.max(0, highlightStageIdx || 0), maxSt - 1);
      const stCurr = getMonsterStageStats(def, safeStageIdx, rar, isHidden);
      if (stCurr.voice) AudioEngine.playVoice(stCurr.voice);

      // Dual-Lineage Switcher Banner when monster has BOTH Common and Hidden Abilities!
      let lineageSwitcherHTML = '';
      if (def.hasHidden && def.hiddenVariant) {
        const normRar = GameState.getCardRarity(def.id, false);
        const hidRar = GameState.getCardRarity(def.id, true);
        const normSt = getMonsterStageStats(def, safeStageIdx, normRar, false);
        const hidSt = getMonsterStageStats(def, safeStageIdx, hidRar, true);
        const normAbLbl = (normSt.abilities && normSt.abilities[0]) ? MB_I18N.locName(normSt.abilities[0]) : 'Puro (±4)';
        const hidAbLbl = (hidSt.abilities && hidSt.abilities[0]) ? MB_I18N.locName(hidSt.abilities[0]) : 'Puro (±4)';
        lineageSwitcherHTML = `
          <div class="scifi-lineage-switcher">
            <button class="scifi-lineage-btn ${!isHidden ? 'active-normal' : ''}" onclick="UI.switchInspectorLineage('${def.id}', false, ${safeStageIdx})">
              ⚪ Comum: <b>${normAbLbl}</b> (${normSt.atk}/${normSt.def})
            </button>
            <button class="scifi-lineage-btn ${isHidden ? 'active-hidden' : ''}" onclick="UI.switchInspectorLineage('${def.id}', true, ${safeStageIdx})">
              💠 Hidden: <b>${hidAbLbl}</b> (${hidSt.atk}/${hidSt.def})
            </button>
          </div>
        `;
      }

      // Left Column: ALL ABILITIES across evolutions (EVO 1, EVO 2, EVO 3)
      let abilitiesLeftHTML = '';
      for (let s = 0; s < maxSt; s++) {
        const stObj = getMonsterStageStats(def, s, rar, isHidden);
        const abs = stObj.abilities || [];
        const evoTag = maxSt > 1 ? ` (EVO ${s + 1})` : '';
        if (!abs.length) {
          abilitiesLeftHTML += `
            <div class="scifi-ab-block ${s === safeStageIdx ? 'focused' : ''}">
              <div class="scifi-ab-name">PURE ELEMENTAL${evoTag}</div>
              <div class="scifi-ab-desc">${formatAbilityLongDesc([])}</div>
            </div>
          `;
        } else {
          abs.forEach(ab => {
            abilitiesLeftHTML += `
              <div class="scifi-ab-block ${s === safeStageIdx ? 'focused' : ''}">
                <div class="scifi-ab-name">${ab.icon || '✨'} ${(MB_I18N.locName(ab) || ab.name).toUpperCase()}${evoTag}</div>
                <div class="scifi-ab-desc">${MB_I18N.locDesc(ab) || ab.desc}</div>
              </div>
            `;
          });
        }
      }

      // Right Column: DESCRIPTION + OTHER EVOLUTIONS mini cards!
      const strongEl = el1.strongVs ? ELEMENTS[el1.strongVs] : null;
      const weakEl = el1.weakVs ? ELEMENTS[el1.weakVs] : null;
      const elTypeLabel = els.map(e => (ELEMENTS[e]?.nameEN || e).toUpperCase()).join(' / ');

      let otherEvosHTML = '';
      if (maxSt > 1) {
        let evoCards = '';
        for (let s = 0; s < maxSt; s++) {
          const isCurr = s === safeStageIdx;
          evoCards += `
            <div class="scifi-evo-mini ${isCurr ? 'active' : ''}" onclick="UI.openCardInspector('${def.id}', ${rar}, ${s}, ${isHidden})">
              <div style="font-size:9px; font-weight:900; color:#ffd54f; text-align:center;">EVO ${s + 1}</div>
              ${this.renderCardComponentHTML(def, rar, { isHidden, stageIndex: s, hideCount: true, hideName: true })}
            </div>
          `;
        }
        otherEvosHTML = `
          <div class="scifi-other-evos">
            <div class="scifi-sec-title">OTHER EVOLUTIONS</div>
            <div class="scifi-evo-row">${evoCards}</div>
          </div>
        `;
      }

      this.openModal(`
        <div class="scifi-inspector-grid">
          <button class="scifi-close-btn" onclick="UI.closeModal()">✕</button>
          <div class="scifi-top-header">
            <div class="scifi-title-main">
              <img src="${el1.glyph}" alt="${el1.name}" class="scifi-hdr-glyph" />
              ${el2 ? `<img src="${el2.glyph}" alt="${el2.name}" class="scifi-hdr-glyph" />` : ''}
              <span>${isHidden ? '💠 ' : ''}${stCurr.name.toUpperCase()} (${elTypeLabel})</span>
            </div>
            <div class="scifi-title-sub" style="${isHidden ? 'color:#84ffff; font-weight:900;' : ''}">${edTitle}</div>
            ${lineageSwitcherHTML}
            <div class="scifi-rar-bar">${rarPills}</div>
          </div>

          <div class="scifi-col scifi-col-left">
            <div class="scifi-sec-title">${isHidden ? '💠 HIDDEN ABILITIES' : 'ABILITIES'}</div>
            <div class="scifi-ab-scroll">${abilitiesLeftHTML}</div>
          </div>

          <div class="scifi-col scifi-col-center">
            <div class="scifi-showcase-box" style="position:relative; ${isHidden ? 'box-shadow:0 0 24px rgba(0,229,255,0.4); border-color:#00e5ff;' : ''}">
              ${isHidden ? `<div class="champion-hex-badge" style="width:32px;height:32px;top:8px;right:8px;">${this.getChampionGemSVG()}</div>` : ''}
              <div class="scifi-sparkles"></div>
              <img src="midia/${def.id}_s${Math.min(safeStageIdx + 1, def.stages.length)}.png" alt="${stCurr.name}" class="scifi-big-art" />
            </div>
            <div class="scifi-center-stats">
              <span class="scifi-stat"><i class="ico-sword">🗡️</i>${stCurr.atk}</span>
              <button class="scifi-voice-btn" onclick="${stCurr.voice ? `AudioEngine.playVoice('${stCurr.voice}')` : ''}" title="Ouvir Voz">
                ${stCurr.voice ? '🔊' : el1.icon}
              </button>
              <span class="scifi-stat">${stCurr.def}<i class="ico-heart">❤️</i></span>
            </div>
          </div>

          <div class="scifi-col scifi-col-right">
            <div>
              <div class="scifi-sec-title">DESCRIPTION</div>
              <div class="scifi-desc-list">
                <div>VERSION: <b style="color:${isHidden ? '#84ffff' : '#eceff1'};">${isHidden ? '💠 HIDDEN (CHAMPION)' : '⚪ COMMON (CLASSIC)'}</b></div>
                <div>RARITY: <b style="color:${rarInfo.color};">${rarInfo.name.toUpperCase()}</b></div>
                <div>CARD VALUE: <b>${stCurr.cardValue || def.cardValue || 100}</b></div>
                <div>TYPE: <b>${elTypeLabel}</b></div>
                <div>DECK LIMIT: <b>${stCurr.deckLimit || def.deckLimit || 2} (Separado)</b></div>
                <div>STRONG VS.: <b style="color:#00e676;">${strongEl ? `${strongEl.icon} ${strongEl.name.toUpperCase()} (+4/-4)` : '—'}</b></div>
                <div>WEAK VS.: <b style="color:#ff5252;">${weakEl ? `${weakEl.icon} ${weakEl.name.toUpperCase()}` : '—'}</b></div>
              </div>
            </div>
            ${otherEvosHTML}
          </div>
        </div>
      `, true);
    } else {
      // Stone / Keystone / Relic 3-Column Sci-Fi Inspector (like AIR KEYSTONE at 01:19 of Video #3!)
      const validTxt = (def.validElements || ['rainbow']).map(e => (ELEMENTS[e]?.name || e).toUpperCase()).join(' / ');
      this.openModal(`
        <div class="scifi-inspector-grid">
          <button class="scifi-close-btn" onclick="UI.closeModal()">✕</button>
          <div class="scifi-top-header">
            <div class="scifi-title-main">
              <img src="${el1.glyph}" alt="" class="scifi-hdr-glyph" />
              <span>${MB_I18N.locName(def).toUpperCase()}</span>
            </div>
            <div class="scifi-title-sub">${def.isKeystone ? 'Portal Expansion Keystones' : 'Elemental Stones & Relics'}</div>
          </div>

          <div class="scifi-col scifi-col-left">
            <div class="scifi-sec-title">ABILITIES</div>
            <div class="scifi-ab-block focused">
              <div class="scifi-ab-name">${MB_I18N.locName(def).toUpperCase()}</div>
              <div class="scifi-ab-desc">${MB_I18N.locDesc(def)}</div>
            </div>
            ${def.isKeystone ? `
              <div class="scifi-ab-block">
                <div class="scifi-ab-name">KEYSTONE RULE</div>
                <div class="scifi-ab-desc">Keystone cards share the same type of card. (Maximum 2 cards per Deck or 1 Legendary & Mega-Legendary).</div>
              </div>` : ''}
          </div>

          <div class="scifi-col scifi-col-center">
            <div class="scifi-showcase-box">
              <div class="scifi-sparkles"></div>
              <img src="${def.img || 'midia/stones/stone_1.png'}" alt="${MB_I18N.locName(def)}" class="scifi-big-art" style="max-height:165px;" />
            </div>
          </div>

          <div class="scifi-col scifi-col-right">
            <div class="scifi-sec-title">DESCRIPTION</div>
            <div class="scifi-desc-list">
              <div>RARITY: <b style="color:${rarInfo.color};">${rarInfo.name.toUpperCase()}</b></div>
              <div>CARD VALUE: <b>${def.cardValue || 100}</b></div>
              <div>COMPATIBLE: <b>${validTxt}</b></div>
              <div>ACTION COST: <b>${def.ap} AP</b></div>
              ${def.loreEN ? `<div style="margin-top:8px; font-size:11px; color:#b0bec5; line-height:1.35;">${def.loreEN}</div>` : ''}
            </div>
          </div>
        </div>
      `, true);
    }
  },

  openSettingsModal() {
    AudioEngine.play('tap');
    const s = GameState.data.settings;
    const lang = GameState.data.lang || 'pt';
    const gender = GameState.data.playerGender || 'boy';

    this.openModal(`
      <div style="display:flex; flex-direction:column; gap:12px;">
        <h3 style="font-size:17px;">⚙️ ${MB_I18N.t('settings')}</h3>

        <div style="display:flex; flex-direction:column; gap:6px;">
          <span style="font-size:11.5px; font-weight:900; color:var(--accent);">🌐 ${MB_I18N.t('language_label')}</span>
          <div class="seg-group">
            <button class="seg-btn ${lang === 'pt' ? 'active' : ''}" style="flex:1;" onclick="UI.setLanguage('pt'); UI.openSettingsModal()">🇧🇷 Português</button>
            <button class="seg-btn ${lang === 'en' ? 'active' : ''}" style="flex:1;" onclick="UI.setLanguage('en'); UI.openSettingsModal()">🇺🇸 English</button>
            <button class="seg-btn ${lang === 'es' ? 'active' : ''}" style="flex:1;" onclick="UI.setLanguage('es'); UI.openSettingsModal()">🇪🇸 Español</button>
          </div>
        </div>

        <div style="display:flex; flex-direction:column; gap:6px;">
          <span style="font-size:11.5px; font-weight:900; color:var(--accent);">🧑 Treinador & Nome</span>
          <div style="display:flex; gap:6px;">
            <input type="text" maxlength="14" value="${GameState.data.playerName || 'PLAYER'}"
              onchange="GameState.data.playerName=this.value.trim()||'PLAYER'; GameState.save();"
              style="flex:1; padding:7px 10px; border-radius:8px; border:1px solid var(--accent); background:#081020; color:#fff; font-weight:900;">
            <button class="seg-btn ${gender === 'boy' ? 'active' : ''}" onclick="GameState.data.playerGender='boy'; GameState.save(); UI.openSettingsModal()">👦 Joey</button>
            <button class="seg-btn ${gender === 'girl' ? 'active' : ''}" onclick="GameState.data.playerGender='girl'; GameState.save(); UI.openSettingsModal()">👧 Jane</button>
          </div>
        </div>

        <div style="display:flex; flex-direction:column; gap:6px; background:rgba(255,255,255,0.05); padding:10px; border-radius:12px;">
          <label style="display:flex; justify-content:space-between; font-size:12.5px; font-weight:800; cursor:pointer;">
            <span>🔊 ${MB_I18N.t('audio_master')}</span>
            <input type="checkbox" ${s.master ? 'checked' : ''} onchange="UI.toggleAudioPref('master', this.checked)">
          </label>
          <label style="display:flex; justify-content:space-between; font-size:12.5px; font-weight:800; cursor:pointer;">
            <span>🎙️ ${MB_I18N.t('audio_voices')}</span>
            <input type="checkbox" ${s.voices ? 'checked' : ''} onchange="UI.toggleAudioPref('voices', this.checked)">
          </label>
          <label style="display:flex; justify-content:space-between; font-size:12.5px; font-weight:800; cursor:pointer;">
            <span>🎵 ${MB_I18N.t('audio_bgm')}</span>
            <input type="checkbox" ${s.bgm ? 'checked' : ''} onchange="UI.toggleAudioPref('bgm', this.checked)">
          </label>
        </div>

        <div style="display:flex; gap:8px;">
          <button class="btn-primary" style="flex:1;" onclick="UI.toggleFullscreen()">⛶ ${MB_I18N.t('fullscreen_btn')}</button>
          <button class="btn-gold" style="flex:1;" onclick="UI.triggerPwaInstall()">📲 ${MB_I18N.t('install_pwa_btn')}</button>
        </div>

        <div style="display:flex; gap:8px;">
          <button class="btn-primary" style="flex:1; background:rgba(255,255,255,0.12); color:#fff;" onclick="UI.exportSaveFile()">💾 ${MB_I18N.t('backup_export')}</button>
          <label class="btn-primary" style="flex:1; background:rgba(255,255,255,0.12); color:#fff; text-align:center; cursor:pointer;">
            📂 ${MB_I18N.t('backup_import')}
            <input type="file" accept=".json" style="display:none;" onchange="UI.importSaveFile(event)">
          </label>
        </div>

        <button class="btn-danger" onclick="UI.confirmResetProgress()">🔄 Reiniciar Progresso do Zero</button>
        <button class="btn-primary" onclick="UI.closeModal()">Concluir</button>
      </div>
    `);
  },

  confirmResetProgress() {
    AudioEngine.play('tap');
    this.openModal(`
      <div style="text-align:center; display:flex; flex-direction:column; gap:12px;">
        <h3 style="color:#ff5252;">⚠️ Reiniciar Jogo do Zero?</h3>
        <p style="font-size:12.5px; color:#dbe6ff;">Todo o seu progresso, cartas conquistadas, estrelas e ouro serão zerados para voltar à <b>Fase #1</b> com apenas o <b>Deck Inicial</b>.</p>
        <div style="display:flex; gap:8px;">
          <button class="btn-primary" style="flex:1; background:rgba(255,255,255,0.14); color:#fff;" onclick="UI.openSettingsModal()">Cancelar</button>
          <button class="btn-danger" style="flex:1;" onclick="GameState.resetToDefault(); UI.selectedWorld=1; UI.selectedNodeLocalIdx=0; UI.closeModal(); UI.switchTab('campaign'); UI.toast('🔄 Progresso zerado! Boa jornada a partir da Fase #1!');">Sim, Zerar Tudo</button>
        </div>
      </div>
    `);
  },

  toggleAudioPref(key, val) {
    GameState.data.settings[key] = val;
    GameState.save();
    AudioEngine.syncFromSettings(GameState.data.settings);
  },

  exportSaveFile() {
    const blob = new Blob([JSON.stringify(GameState.data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'monster_battles_save.json';
    a.click();
  },

  importSaveFile(ev) {
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        if (parsed && parsed.collection) {
          GameState.data = parsed;
          GameState.save();
          location.reload();
        }
      } catch (e) {
        this.toast('⚠️ Arquivo de save inválido.');
      }
    };
    reader.readAsText(file);
  },

  openRulesModal() {
    AudioEngine.play('help');
    let wheelHTML = '';
    Object.values(ELEMENTS).forEach(el => {
      if (!el.strongVs) return;
      const s = ELEMENTS[el.strongVs];
      wheelHTML += `<div style="font-size:11.5px; padding:2px 0;">${el.icon} <b>${el.name}</b> vence ${s.icon} ${s.name} (<b style="color:#00e676;">+4 Dano</b> e <b style="color:#80d8ff;">-4 Ataque Inimigo</b>)</div>`;
    });
    this.openModal(`
      <div style="display:flex; flex-direction:column; gap:10px;">
        <h3>📖 Regras Oficiais — Monster Battles: TCG</h3>
        <div style="font-size:12px; line-height:1.45; color:#dbe6ff;">
          • <b>1 AP por Carta:</b> Invocar Monstros, Portais, Pedras de Evolução ou Keystones custa sempre <b>1 AP</b>.<br>
          • <b>Evolução Cura 100%:</b> Evoluir restaura totalmente a Vida do monstro! Quando um monstro evoluído morre ou é recuado pelo <b>Botão Verde 🔄 (0 AP, 1x/turno)</b>, ele volta ao seu Deck <b>mantendo a evolução</b>!<br>
          • <b>Combate Simultâneo & Sharpshooting:</b> Monstros opostos golpeiam-se simultaneamente da esquerda para a direita, exceto quem possui <b>🎯 Sharpshooting</b> (ataca primeiro tanto no ataque quanto na defesa!).<br>
          • <b>3 Triângulos Elementais (+4 Dano / -4 Ataque Recebido):</b>
        </div>
        <div style="background:rgba(0,0,0,0.4); padding:8px 12px; border-radius:10px;">${wheelHTML}</div>
        <button class="btn-primary" onclick="UI.closeModal()">Entendido!</button>
      </div>
    `);
  },

  openModal(htmlContent, wideInspector = false) {
    const content = document.getElementById('modal-content');
    const backdrop = document.getElementById('modal-backdrop');
    if (content && backdrop) {
      content.classList.toggle('scifi-wide', !!wideInspector);
      content.innerHTML = htmlContent;
      backdrop.classList.add('active');
    }
  },

  closeModal() {
    const backdrop = document.getElementById('modal-backdrop');
    if (backdrop) backdrop.classList.remove('active');
  }
};

window.addEventListener('DOMContentLoaded', () => {
  window.UI.init();
});
