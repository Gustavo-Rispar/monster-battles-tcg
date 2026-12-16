/* =========================================================================
   MONSTER BATTLES: TCG (NATIVE WEB PORT v2.6.0)
   MOTOR TÁTICO DE BATALHA 1:1 COM OS VÍDEOS REAIS E MAINGAME.SWF:
   - Ciclo real do Deck (monstros mortos/recuados voltam mantendo a Evolução!)
   - Pedras/Keystones consumidas + Barra de 20 segmentos brancos do Deck
   - Botão Verde RECALL (0 AP, 1x por turno) & Movimento livre QUICK (0 AP)
   - Evolução curando 100% da Vida + Gatilhos exclusivos on_evolve (trig=6) & deploy (trig=5)
   - Seleção Manual de Alvos com Anéis Brancos Pulsantes + Trava na Mão + Drag & Drop
   - Combate Simultâneo (+4 Dano / -4 Ataque Inimigo) + Sharpshooting (Ataque & Defesa!)
   - Portais 0/12 com Vórtice, Fases por Turnos (TURNS) e Sobrevivência (SURVIVE)
   ========================================================================= */
window.Battle = {
  active: false,
  busy: false,
  mode: 'campaign', // 'campaign' | 'dungeon' | 'raid' | 'pvp'
  context: null,
  turnOwner: 'player',
  turnCount: 1,
  turnsRemaining: null,
  phase: 'play', // 'play' | 'attack'
  selectedHandIdx: null,
  quickMoveFromLane: null,
  pendingChoice: null, // { kind, prompt, validTargets: [{ side, laneIdx }], resolve, handIdx }
  recallUsedThisTurn: false,
  freeBoosterUsed: false,
  handHidden: false,
  dragState: null,
  inspectedTarget: null,
  shownDialogues: {},
  uidCounter: 1,
  pvpTimerSec: 45,
  pvpTimerHandle: null,
  player: null,
  enemy: null,

  sleep(ms) {
    return new Promise(res => setTimeout(res, ms));
  },

  shuffle(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  },

  validatePlayerDeck() {
    const deck = GameState.getActiveDeck();
    if (deck.length < 20) {
      UI.toast('⚠️ Seu Deck ativo precisa ter 20/20 cartas! Vá na aba DECK.');
      UI.switchTab('decks');
      return false;
    }
    return true;
  },

  hasPassive(unit, keyName) {
    if (!unit || !Array.isArray(unit.abilities)) {
      return !!(unit && unit.ability && unit.ability.keyName === keyName);
    }
    return unit.abilities.some(a => a && a.keyName === keyName);
  },

  getPassiveAbility(unit, keyName) {
    if (!unit) return null;
    if (Array.isArray(unit.abilities)) {
      const found = unit.abilities.find(a => a && a.keyName === keyName);
      if (found) return found;
    }
    return (unit.ability && unit.ability.keyName === keyName) ? unit.ability : null;
  },

  /* =====================================================================
     INICIALIZADORES DOS 4 MODOS OFICIAIS DO APK
     ===================================================================== */
  startCampaignLevel(mapIdx, levelLocalIdx) {
    if (!this.validatePlayerDeck()) return;
    const mapObj = APK_DB.maps[mapIdx];
    if (!mapObj) return;
    const lv = mapObj.levels[levelLocalIdx];
    if (!lv) return;

    const diff = GameState.data.difficulty || 'normal';
    if (!GameState.isLevelUnlocked(lv.globalNum, diff)) {
      AudioEngine.play('error');
      if (!GameState.isDifficultyUnlocked(diff)) {
        UI.toast(`🔒 Dificuldade ${diff.toUpperCase()} bloqueada! Avance primeiro na Campanha.`);
      } else {
        const curUnl = (GameState.data.unlockedLevel && GameState.data.unlockedLevel[diff]) || 1;
        UI.toast(`🔒 Fase #${lv.globalNum} bloqueada! Conclua primeiro até a Fase #${curUnl}.`);
      }
      return;
    }
    const diffMult = diff === 'expert' ? 1.55 : (diff === 'hard' ? 1.25 : 1.0);
    const rarBoost = diff === 'expert' ? 2 : (diff === 'hard' ? 1 : 0);
    const hero = APK_DB.heroes[lv.heroSku] || { name: 'Guardian', sku: lv.heroSku };

    const aiDeck = this.normalizeAiDeck(lv.aiDeck, rarBoost, mapIdx);
    const firstMonster = aiDeck.find(x => CARD_MAP[x.id] && CARD_MAP[x.id].type === 'monster');
    const enemyEl = (firstMonster && CARD_MAP[firstMonster.id].element) || 'earth';

    this.initMatch({
      mode: 'campaign',
      gameMode: lv.gameMode || 'destroy', // 'destroy' | 'timed' | 'survive' | 'sabotage'
      maxTurns: lv.maxTurns || null,
      mapIdx,
      levelLocalIdx,
      levelSku: lv.sku,
      globalNum: lv.globalNum,
      diff,
      mapImg: mapObj.img,
      enemyName: `${MB_I18N.locName(hero)} • #${lv.globalNum}`,
      enemyShortName: MB_I18N.locName(hero),
      heroSku: lv.heroSku,
      enemyElement: enemyEl,
      playerStartHp: lv.hp || 80,
      enemyMaxHp: Math.round((lv.aiHp || 80) * diffMult),
      playerBaseAp: lv.ap || 2,
      enemyBaseAp: lv.aiAp || 2,
      aiDeck,
      scoreTargets: lv.scoreTargets || { min: 500, med: 5000, max: 15000 },
      rewards: lv.rewards[diff] || lv.rewards.normal
    });
  },

  startDungeon(dungeonSku, roundIdx = 0, carryHp = null) {
    if (!this.validatePlayerDeck()) return;
    if (roundIdx === 0 && !GameState.isArenaModeUnlocked('dungeons')) {
      AudioEngine.play('error');
      UI.toast('🔒 Masmorras bloqueadas! Alcance a Fase 10 da Campanha ou Treinador Nível 3.');
      return;
    }
    const dng = APK_DB.dungeons.find(d => d.sku === dungeonSku);
    if (!dng || !dng.levels.length) return;
    const round = dng.levels[roundIdx];
    if (!round) return;

    if (roundIdx === 0) {
      const cost = dng.entryGold.normal || 0;
      if (GameState.data.gold < cost) {
        UI.toast('⚠️ Ouro insuficiente para inscrição na Masmorra!');
        return;
      }
      GameState.data.gold -= cost;
      GameState.save();
    }

    const hero = APK_DB.heroes[round.heroSku] || { name: 'Guardião', sku: round.heroSku };
    const aiDeck = this.normalizeAiDeck(round.aiDeck, 1, roundIdx + 3);
    const maxPlayerHp = round.hp + (GameState.data.level - 1) * 3;

    this.initMatch({
      mode: 'dungeon',
      gameMode: 'destroy',
      maxTurns: null,
      dungeonSku,
      roundIdx,
      totalRounds: Math.min(5, dng.levels.length),
      enemyName: `${MB_I18N.locName(hero)} (${roundIdx + 1}/${Math.min(5, dng.levels.length)})`,
      enemyShortName: MB_I18N.locName(hero),
      heroSku: round.heroSku,
      enemyElement: 'water',
      playerStartHp: carryHp !== null ? carryHp : maxPlayerHp,
      playerMaxHpOverride: maxPlayerHp,
      enemyMaxHp: round.aiHp,
      playerBaseAp: round.ap || 2,
      enemyBaseAp: round.aiAp || 2,
      aiDeck,
      dungeonObj: dng
    });
  },

  startRaid(raidSku) {
    if (!this.validatePlayerDeck()) return;
    if (!GameState.isArenaModeUnlocked('raids')) {
      AudioEngine.play('error');
      UI.toast('🔒 Raids bloqueadas! Conclua o Mapa 1 (Fase 15) ou alcance o Nível 5.');
      return;
    }
    const raid = APK_DB.raids.find(r => r.sku === raidSku);
    if (!raid || !raid.levels.length) return;
    const rl = raid.levels[0];
    const hero = APK_DB.heroes[rl.heroSku] || { name: MB_I18N.locName(raid), sku: rl.heroSku };
    const aiDeck = this.normalizeAiDeck(rl.aiDeck, 3, 15);

    this.initMatch({
      mode: 'raid',
      gameMode: 'destroy',
      maxTurns: null,
      raidSku,
      raidObj: raid,
      enemyName: `${MB_I18N.locName(raid)}`,
      enemyShortName: MB_I18N.locName(hero),
      heroSku: rl.heroSku,
      enemyElement: 'dragon',
      playerStartHp: Math.max(100, rl.hp + GameState.data.level * 5),
      enemyMaxHp: Math.min(1200, Math.max(350, rl.aiHp)),
      playerBaseAp: Math.max(2, rl.ap || 2),
      enemyBaseAp: Math.min(3, rl.aiAp || 3),
      corruptionDmg: 4 + (raid.index % 4),
      aiDeck
    });
  },

  startPvpMatch() {
    if (!this.validatePlayerDeck()) return;
    if (!GameState.isArenaModeUnlocked('pvp')) {
      AudioEngine.play('error');
      UI.toast('🔒 Arena PvP bloqueada! Conclua a Fase 5 da Campanha ou alcance o Nível 2.');
      return;
    }
    AudioEngine.play('pvpFound');
    const bots = APK_DB.pvpBots || [];
    const rankIdx = GameState.getCurrentRank().index || 0;
    const bot = bots[Math.floor(Math.random() * bots.length)] || { heroSku: 'hero_01', aiDeck: [] };
    const hero = APK_DB.heroes[bot.heroSku] || { name: 'Rival Online', sku: bot.heroSku };
    const rarBoost = Math.min(4, Math.floor(rankIdx / 5));
    const aiDeck = this.normalizeAiDeck(bot.aiDeck, rarBoost, rankIdx + 2);

    this.initMatch({
      mode: 'pvp',
      gameMode: 'destroy',
      maxTurns: null,
      enemyName: `${MB_I18N.locName(hero)} (PvP)`,
      enemyShortName: MB_I18N.locName(hero),
      heroSku: bot.heroSku,
      enemyElement: 'electric',
      playerStartHp: 90 + GameState.data.level * 2,
      enemyMaxHp: 90 + rankIdx * 5,
      playerBaseAp: 2,
      enemyBaseAp: 2,
      aiDeck
    });
  },

  normalizeAiDeck(rawAiList, rarBoost = 0, seedIdx = 1) {
    const list = [];
    (rawAiList || []).forEach(item => {
      if (CARD_MAP[item.id]) {
        list.push({ id: item.id, rarity: Math.min(5, (item.rarity || 0) + rarBoost) });
      }
    });
    const monsters = CARD_DB.filter(c => c.type === 'monster' && !c.isPortal);
    while (list.filter(x => CARD_MAP[x.id]?.type === 'monster').length < 13 && list.length < 15) {
      const m = monsters[(seedIdx * 7 + list.length * 13) % monsters.length];
      list.push({ id: m.id, rarity: Math.min(5, rarBoost) });
    }
    const usedEls = [...new Set(list.flatMap(x => extractElementList(CARD_MAP[x.id])).filter(Boolean))];
    const evoStones = CARD_DB.filter(c => c.type === 'evo' && !c.isFullPromote);
    while (list.length < 20) {
      const el = usedEls[list.length % Math.max(1, usedEls.length)] || 'fire';
      const st = evoStones.find(s => GameState.isStoneCompatibleWithMonster(s, el)) || evoStones[0];
      list.push({ id: st.id, rarity: 0 });
    }
    return list.slice(0, 20);
  },

  async initMatch(ctx) {
    AudioEngine.play('tap');
    this.stopPvpTimer();
    this.active = true;
    this.busy = true;
    this.mode = ctx.mode;
    this.context = ctx;
    this.turnOwner = 'player';
    this.turnCount = 1;
    this.turnsRemaining = ctx.maxTurns || null;
    this.phase = 'play';
    this.selectedHandIdx = null;
    this.quickMoveFromLane = null;
    this.pendingChoice = null;
    this.recallUsedThisTurn = false;
    this.freeBoosterUsed = false;
    this.handHidden = false;
    this.inspectedTarget = null;
    this.shownDialogues = {};
    this.uidCounter = 1;

    const pDeckObjs = this.shuffle(GameState.getActiveDeck().map(rawRef => {
      const { cardId, isHidden } = parseCardRef(rawRef);
      return {
        uid: this.uidCounter++,
        id: cardId,
        isHidden,
        rarity: GameState.getCardRarity(cardId, isHidden),
        evolvedStageIndex: 0,
        handBonusAtk: 0,
        handBonusDef: 0,
        overrideAp: null
      };
    }));
    const eDeckObjs = this.shuffle(ctx.aiDeck.map(c => {
      const parsed = parseCardRef(c.id);
      return {
        uid: this.uidCounter++,
        id: parsed.cardId,
        isHidden: !!(c.isHidden || parsed.isHidden),
        rarity: c.rarity || 0,
        evolvedStageIndex: 0,
        handBonusAtk: 0,
        handBonusDef: 0,
        overrideAp: null
      };
    }));

    const pMaxHp = ctx.playerMaxHpOverride || ctx.playerStartHp;
    this.player = {
      hp: ctx.playerStartHp,
      maxHp: pMaxHp,
      baseAp: ctx.playerBaseAp || 2,
      ap: ctx.playerBaseAp || 2,
      poison: 0,
      costModifiers: [],
      deck: pDeckObjs,
      hand: [],
      consumed: [],
      grave: [], // kept as alias for backward compat
      lanes: [null, null, null]
    };

    this.enemy = {
      hp: ctx.enemyMaxHp,
      maxHp: ctx.enemyMaxHp,
      baseAp: ctx.enemyBaseAp || 2,
      ap: ctx.enemyBaseAp || 2,
      poison: 0,
      costModifiers: [],
      deck: eDeckObjs,
      hand: [],
      consumed: [],
      grave: [],
      lanes: [null, null, null]
    };

    for (let i = 0; i < 5; i++) {
      this.drawOne(this.player);
      this.drawOne(this.enemy);
    }

    const screen = document.getElementById('battle-screen');
    if (screen) screen.classList.add('active');

    const bgLayer = document.getElementById('battle-bg-layer');
    if (bgLayer && window.UI) {
      bgLayer.innerHTML = UI.renderArenaBackgroundHTML(ctx.enemyElement, ctx.mode === 'raid', ctx.mapImg);
    }

    const eBust = document.getElementById('b-land-enemy-bust');
    const pBust = document.getElementById('b-land-player-bust');
    if (eBust && window.TrainerArt) eBust.innerHTML = TrainerArt.getBustHTML(ctx.heroSku, false);
    if (pBust && window.TrainerArt) pBust.innerHTML = TrainerArt.getBustHTML(null, true);

    this.renderBattle();

    if (window.BattleVFX && !BattleVFX.isHeadless()) {
      await BattleVFX.playVsIntro(GameState.data.playerName || 'PLAYER', (ctx.enemyShortName || 'OPPONENT').toUpperCase(), ctx.heroSku);
      await BattleVFX.playTurnBanner('player');
    }

    this.busy = false;
    this.renderBattle();
    this.checkStoryDialogue(1);
    if (this.mode === 'pvp') this.startPvpTimer();
  },

  startPvpTimer() {
    this.stopPvpTimer();
    if (this.mode !== 'pvp' || !this.active) return;
    this.pvpTimerSec = 45;
    this.pvpTimerHandle = setInterval(() => {
      if (!this.active || this.mode !== 'pvp') {
        this.stopPvpTimer();
        return;
      }
      if (this.turnOwner === 'player' && !this.busy) {
        this.pvpTimerSec = Math.max(0, this.pvpTimerSec - 1);
        const tEl = document.getElementById('b-turn-counter-val');
        if (tEl) tEl.textContent = `TIME ${this.pvpTimerSec}`;
        if (this.pvpTimerSec <= 0) {
          this.cancelPendingStates();
          this.onFightPressed();
        }
      }
    }, 1000);
  },

  stopPvpTimer() {
    if (this.pvpTimerHandle) {
      clearInterval(this.pvpTimerHandle);
      this.pvpTimerHandle = null;
    }
  },

  checkStoryDialogue(turnNum) {
    if (this.mode !== 'campaign' || !this.context.levelSku) return;
    const convs = APK_DB.conversations && APK_DB.conversations[this.context.levelSku];
    if (!convs || !convs.length) return;
    convs.forEach((c, idx) => {
      const key = `${turnNum}_${idx}`;
      if (c.turn === turnNum && !this.shownDialogues[key]) {
        this.shownDialogues[key] = true;
        AudioEngine.play('chat');
        const txt = MB_I18N.current === 'es' ? (c.textES || c.textEN) : c.textEN;
        this.showSpeechBubble('enemy', txt);
      }
    });
  },

  showSpeechBubble(sideKey, text) {
    const id = sideKey === 'player' ? 'b-player-speech' : 'b-enemy-speech';
    const el = document.getElementById(id);
    if (el) {
      el.textContent = text;
      el.classList.add('show');
      setTimeout(() => el.classList.remove('show'), 2600);
    } else if (window.UI) {
      UI.toast(`💬 ${text}`);
    }
  },

  /* =====================================================================
     CICLO REAL DO DECK: MONSTROS VOLTAM MANTENDO EVOLUÇÃO; PEDRAS GASTAS!
     ===================================================================== */
  findFreeHandSlot(handArr) {
    const used = new Set(handArr.map(h => h && h.slotIdx).filter(x => typeof x === 'number'));
    for (let s = 0; s < 5; s++) {
      if (!used.has(s)) return s;
    }
    return handArr.length;
  },

  drawOne(sideObj) {
    if (sideObj.hand.length >= 5) return false;
    if (sideObj.deck.length === 0) return false;
    const card = sideObj.deck.shift();
    card.slotIdx = this.findFreeHandSlot(sideObj.hand);
    sideObj.hand.push(card);
    return true;
  },

  drawUpToFive(sideObj) {
    let drew = 0;
    while (sideObj.hand.length < 5) {
      if (!this.drawOne(sideObj)) break;
      drew++;
    }
    if (drew > 0) AudioEngine.play('draw');
  },

  getBaseHandCardAp(handItem) {
    if (!handItem) return 1;
    const def = CARD_MAP[handItem.id];
    if (!def) return 1;
    if (handItem.isHidden && def.hiddenVariant && def.hiddenVariant.ap !== undefined) {
      return def.hiddenVariant.ap;
    }
    return def.ap !== undefined ? def.ap : 1;
  },

  matchesCostModifier(handItem, mod) {
    if (!handItem || !mod) return false;
    const def = CARD_MAP[handItem.id];
    if (!def) return false;

    const cat = mod.category || 'any';
    if (cat === 'stone' && def.type === 'monster') return false;
    if (cat === 'monster' && def.type !== 'monster') return false;

    if (mod.element) {
      if (def.type === 'monster') {
        if (!GameState.unitHasElement(def, mod.element)) return false;
      } else {
        const hasEl = def.element === mod.element ||
          (Array.isArray(def.validElements) && def.validElements.includes(mod.element));
        if (!hasEl) return false;
      }
    }
    return true;
  },

  findActiveCostModifierForCard(handItem, sideObj) {
    if (!handItem || !sideObj || !Array.isArray(sideObj.costModifiers) || !sideObj.costModifiers.length) {
      return null;
    }
    const baseAp = this.getBaseHandCardAp(handItem);
    const matching = sideObj.costModifiers.filter(m => {
      if (!this.matchesCostModifier(handItem, m)) return false;
      if (m.mode === 'fixed') return Number(m.value) !== baseAp;
      return Number(m.value) !== 0;
    });
    if (!matching.length) return null;

    // Newest applied modifier determines the resulting AP (e.g. Blessed Stone 0 AP overrides an earlier Scalded 2 AP, or vice-versa)
    const latest = matching[matching.length - 1];
    const targetEffAp = latest.mode === 'fixed'
      ? Math.max(0, Number(latest.value))
      : Math.max(0, baseAp + Number(latest.value));

    // Among matching modifiers yielding the same AP, consume the most specific one first (e.g. Mystic Stone before Mystic Any)
    const sameResult = matching.filter(m => {
      const res = m.mode === 'fixed' ? Math.max(0, Number(m.value)) : Math.max(0, baseAp + Number(m.value));
      return res === targetEffAp;
    });
    sameResult.sort((a, b) => {
      const specA = (a.category !== 'any' ? 2 : 0) + (a.element ? 1 : 0);
      const specB = (b.category !== 'any' ? 2 : 0) + (b.element ? 1 : 0);
      return specB - specA;
    });
    return sameResult[0];
  },

  getHandCardAp(handItem, sideObj = null) {
    if (!handItem) return 1;
    if (handItem.overrideAp !== null && handItem.overrideAp !== undefined) {
      return Math.max(0, Number(handItem.overrideAp));
    }
    const owner = sideObj ||
      (this.enemy && Array.isArray(this.enemy.hand) && this.enemy.hand.includes(handItem) ? this.enemy : this.player);
    const baseAp = this.getBaseHandCardAp(handItem);
    const mod = this.findActiveCostModifierForCard(handItem, owner);
    if (!mod) return baseAp;
    if (mod.mode === 'fixed') return Math.max(0, Number(mod.value));
    return Math.max(0, baseAp + Number(mod.value));
  },

  consumeCostModifierForPlayedCard(handItem, actor) {
    const effAp = this.getHandCardAp(handItem, actor);
    if (handItem && handItem.overrideAp !== null && handItem.overrideAp !== undefined) {
      handItem.overrideAp = null;
      return effAp;
    }
    const mod = this.findActiveCostModifierForCard(handItem, actor);
    if (mod && actor && Array.isArray(actor.costModifiers)) {
      const idx = actor.costModifiers.indexOf(mod);
      if (idx !== -1) actor.costModifiers.splice(idx, 1);
    }
    return effAp;
  },

  expireTurnCostModifiers(sideObj) {
    if (!sideObj || !Array.isArray(sideObj.costModifiers)) return;
    sideObj.costModifiers.forEach(m => { m.turnsLeft = (m.turnsLeft || 1) - 1; });
    sideObj.costModifiers = sideObj.costModifiers.filter(m => m.turnsLeft > 0);
    if (Array.isArray(sideObj.hand)) {
      sideObj.hand.forEach(h => { if (h) h.overrideAp = null; });
    }
  },

  formatCostModifierLabel(mod) {
    if (!mod) return '';
    const elObj = mod.element ? ELEMENTS[mod.element] : null;
    const elTxt = elObj ? ` ${elObj.icon} ${elObj.name}` : '';
    const catTxt = mod.category === 'stone'
      ? (elObj ? `Pedra${elTxt}` : 'Pedra')
      : (mod.category === 'monster' ? `Monstro${elTxt}` : (elObj ? `carta${elTxt} (Monstro/Pedra)` : 'carta'));
    if (mod.mode === 'fixed') {
      return `${mod.sourceName}: Próx. ${catTxt} = ${mod.value} AP (neste turno)`;
    }
    return `${mod.sourceName}: Próx. ${catTxt} ${mod.value >= 0 ? '+' : ''}${mod.value} AP (neste turno)`;
  },

  // Official Monster Battles Rule: Defeated or Recalled monsters shuffle back into your Deck RETAINING their Evolution Stage & Hidden Variant!
  returnMonsterToDeck(sideObj, unit) {
    if (!unit) return;
    const entry = {
      uid: unit.uid || (this.uidCounter++),
      id: unit.cardId,
      isHidden: !!unit.isHidden,
      rarity: unit.rarity || 0,
      evolvedStageIndex: unit.stageIndex || 0,
      handBonusAtk: 0,
      handBonusDef: 0,
      overrideAp: null
    };
    const insertAt = Math.floor(Math.random() * (sideObj.deck.length + 1));
    sideObj.deck.splice(insertAt, 0, entry);
  },

  // Official Monster Battles Rule: Played Evolution Stones & Keystones are consumed for the rest of the battle!
  consumeActionCard(sideObj, cardEntry) {
    if (!cardEntry) return;
    sideObj.consumed.push({ id: cardEntry.id, rarity: cardEntry.rarity || 0 });
  },

  createFieldUnit(cardId, rarity, startStageIndex = 0, uid = null, isHidden = false, handBonusAtk = 0, handBonusDef = 0) {
    const def = CARD_MAP[cardId];
    const useHidden = !!(isHidden && def.hasHidden && def.hiddenVariant);
    const stagesSrc = useHidden ? def.hiddenVariant.stages : def.stages;
    const maxStages = (stagesSrc && stagesSrc.length) || 1;
    const safeIdx = Math.min(Math.max(0, startStageIndex || 0), maxStages - 1);
    const st = getMonsterStageStats(def, safeIdx, rarity, useHidden);
    const abs = Array.isArray(st.abilities) ? st.abilities.map(a => ({ ...a })) : (st.ability ? [{ ...st.ability }] : []);
    const hasSlow = abs.some(a => a.keyName === 'SLOW');
    const bAtk = Number(handBonusAtk || 0);
    const bDef = Number(handBonusDef || 0);

    return {
      uid: uid || (this.uidCounter++),
      cardId,
      isHidden: useHidden,
      rarity: rarity || 0,
      element: def.element,
      elements: def.elements || [def.element],
      archetype: def.archetype,
      stageIndex: safeIdx,
      maxStages,
      isPortalStructure: !!def.isPortal && safeIdx === 0,
      fromPortal: !!def.isPortal && safeIdx > 0,
      name: st.name,
      voice: st.voice,
      atk: Math.max(0, st.atk + bAtk),
      def: Math.max(1, st.def + bDef),
      maxDef: Math.max(1, st.def + bDef),
      permAtkBonus: bAtk,
      permDefBonus: bDef,
      abilities: abs,
      ability: abs[0] || null,
      poison: 0,
      sleepTurns: 0,
      slowTurns: hasSlow ? 1 : 0,
      shellShield: false,
      tempUnblockable: false,
      justEvolved: false
    };
  },

  cancelPendingStates() {
    if (this.pendingChoice && this.pendingChoice.resolve) {
      const r = this.pendingChoice.resolve;
      this.pendingChoice = null;
      r(null);
    }
    this.pendingChoice = null;
    this.selectedHandIdx = null;
    this.quickMoveFromLane = null;
  },

  /* =====================================================================
     AÇÃO LIVRE (0 AP, 1x POR TURNO): BOTÃO VERDE DE RECALL & MOVIMENTO QUICK
     ===================================================================== */
  onRecallButtonTap() {
    if (this.busy || this.turnOwner !== 'player' || this.phase !== 'play') return;
    if (this.recallUsedThisTurn) {
      AudioEngine.play('error');
      UI.toast('⏳ Você já usou o retorno ao Deck neste turno (1x por turno)!');
      return;
    }

    if (this.pendingChoice && this.pendingChoice.kind === 'recall') {
      AudioEngine.play('tap');
      this.pendingChoice = null;
      this.renderBattle();
      return;
    }

    const occupied = [0, 1, 2]
      .filter(l => this.player.lanes[l] !== null)
      .map(l => ({ side: 'player', laneIdx: l }));

    if (!occupied.length) {
      AudioEngine.play('error');
      UI.toast('⚠️ Nenhum monstro no seu campo para devolver ao Deck!');
      return;
    }

    AudioEngine.play('tap');
    this.selectedHandIdx = null;
    this.quickMoveFromLane = null;
    this.pendingChoice = {
      kind: 'recall',
      prompt: MB_I18N.t('choose_recall'),
      validTargets: occupied,
      resolve: null
    };
    this.renderBattle();
  },

  executeFreeRecall(laneIdx) {
    const u = this.player.lanes[laneIdx];
    if (!u || this.recallUsedThisTurn) return;
    AudioEngine.play('draw');
    if (window.BattleVFX) BattleVFX.playSmokePuff('player', laneIdx, true);
    this.returnMonsterToDeck(this.player, u);
    this.player.lanes[laneIdx] = null;
    this.recallUsedThisTurn = true;
    this.pendingChoice = null;
    this.renderBattle();
  },

  executeQuickMove(fromLane, toLane) {
    if (fromLane === toLane || fromLane < 0 || fromLane > 2 || toLane < 0 || toLane > 2) return;
    const movingUnit = this.player.lanes[fromLane];
    if (!movingUnit || !this.hasPassive(movingUnit, 'FAST')) return;
    AudioEngine.play('summon');
    const other = this.player.lanes[toLane];
    this.player.lanes[toLane] = movingUnit;
    this.player.lanes[fromLane] = other;
    this.quickMoveFromLane = null;
    this.pendingChoice = null;
    this.renderBattle();
  },

  /* =====================================================================
     BOOSTERS DE CAMPANHA (CANTO SUPERIOR ESQUERDO — 1º GRÁTIS, EXTRA OURO)
     ===================================================================== */
  useCampaignBooster(kind) {
    if (this.mode === 'pvp' || this.busy || this.turnOwner !== 'player' || this.phase !== 'play') return;
    const cost = this.freeBoosterUsed ? 100 : 0;
    if (cost > 0 && GameState.data.gold < cost) {
      AudioEngine.play('error');
      UI.toast('⚠️ Precisa de 100 Ouro para usar outro Booster!');
      return;
    }
    if (cost > 0) {
      GameState.data.gold -= cost;
      GameState.save();
    } else {
      this.freeBoosterUsed = true;
    }

    AudioEngine.play('evolve');
    this.cancelPendingStates();

    if (kind === 'reshuffle') {
      while (this.player.hand.length > 0) {
        const h = this.player.hand.pop();
        this.player.deck.push({
          uid: h.uid,
          id: h.id,
          isHidden: !!h.isHidden,
          rarity: h.rarity,
          evolvedStageIndex: h.evolvedStageIndex || 0,
          handBonusAtk: h.handBonusAtk || 0,
          handBonusDef: h.handBonusDef || 0,
          overrideAp: null
        });
      }
      this.player.deck = this.shuffle(this.player.deck);
      this.drawUpToFive(this.player);
      UI.toast('🔄 Mão embaralhada! 5 novas cartas compradas!');
    } else if (kind === 'ap') {
      this.player.ap = Math.max(this.player.ap + 1, this.player.baseAp);
      UI.toast(`⚡ Pontos de Ação restaurados (${this.player.ap}/${this.player.baseAp} AP)!`);
    }
    this.renderBattle();
  },

  /* =====================================================================
     INTERAÇÃO COM CARTAS DA MÃO, DRAG & DROP E ESCOLHA DE ALVOS
     ===================================================================== */
  getValidTargetsForActionCard(actor, opp, actorKey, def) {
    const oppKey = actorKey === 'player' ? 'enemy' : 'player';
    if (!def) return [];

    if (def.type === 'evo') {
      return [0, 1, 2].filter(l => {
        const u = actor.lanes[l];
        if (!u) return false;
        const uDef = CARD_MAP[u.cardId];
        const maxIdx = uDef ? Math.max(0, uDef.stages.length - 1) : 0;
        return u.stageIndex < maxIdx && GameState.isStoneCompatibleWithMonster(def, u);
      }).map(l => ({ side: actorKey, laneIdx: l }));
    }

    const firstAb = (def.actionAbilities && def.actionAbilities[0]) || null;
    if (firstAb) {
      return this.getValidInteractiveTargets(actor, opp, null, actorKey, firstAb);
    }

    if (def.utilKind === 'void') {
      return [0, 1, 2].filter(l => opp.lanes[l] !== null).map(l => ({ side: oppKey, laneIdx: l }));
    }
    if (def.utilKind === 'sac') {
      return [0, 1, 2].filter(l => actor.lanes[l] !== null).map(l => ({ side: actorKey, laneIdx: l }));
    }
    return [];
  },

  isGlobalActionCard(def) {
    if (!def || def.type === 'monster' || def.type === 'evo') return false;
    const firstAb = (def.actionAbilities && def.actionAbilities[0]) || null;
    if (firstAb) {
      return !['11', '12', '20', '70'].includes(String(firstAb.targCode));
    }
    return ['origin', 'vital', 'tempest', 'buff_all'].includes(def.utilKind);
  },

  onHandCardTap(idx) {
    if (this.busy || this.turnOwner !== 'player' || this.phase !== 'play') return;
    if (this.pendingChoice && this.pendingChoice.kind === 'ability_target') return; // Hand is locked while resolving an ability!

    const item = this.player.hand[idx];
    if (!item) return;
    const def = CARD_MAP[item.id];
    if (!def) return;

    const effAp = this.getHandCardAp(item);

    // Toggle off if clicking the same card while selecting target
    if (this.selectedHandIdx === idx) {
      if (this.isGlobalActionCard(def) && this.player.ap >= effAp) {
        this.playGlobalUtility(this.player, this.enemy, idx, 'player');
        return;
      }
      AudioEngine.play('tap');
      this.selectedHandIdx = null;
      this.pendingChoice = null;
      this.renderBattle();
      return;
    }

    this.inspectedTarget = {
      source: 'hand',
      handIdx: idx,
      cardId: item.id,
      isHidden: !!item.isHidden,
      rarity: item.rarity,
      stageIndex: item.evolvedStageIndex || 0
    };

    if (this.player.ap < effAp) {
      AudioEngine.play('error');
      this.selectedHandIdx = null;
      this.pendingChoice = null;
      this.renderBattle();
      UI.toast(`⚡ AP insuficiente! Jogar esta carta custa ${effAp} AP.`);
      return;
    }

    this.quickMoveFromLane = null;
    this.selectedHandIdx = idx;

    if (def.type === 'monster') {
      const emptyTargets = [0, 1, 2].filter(l => this.player.lanes[l] === null).map(l => ({ side: 'player', laneIdx: l }));
      if (!emptyTargets.length) {
        AudioEngine.play('error');
        this.selectedHandIdx = null;
        UI.toast('⚠️ Todos os pedestais estão ocupados! Use o botão verde de Retorno (0 AP) na direita.');
        this.renderBattle();
        return;
      }
      AudioEngine.play('tap');
      this.pendingChoice = {
        kind: 'summon_card',
        handIdx: idx,
        prompt: `${MB_I18N.t('select_slot_summon')} — ${getMonsterStageStats(def, item.evolvedStageIndex || 0, item.rarity, !!item.isHidden).name}`,
        validTargets: emptyTargets
      };
      this.renderBattle();
      return;
    }

    if (this.isGlobalActionCard(def)) {
      AudioEngine.play('tap');
      this.pendingChoice = null;
      this.renderBattle();
      return;
    }

    const validTargets = this.getValidTargetsForActionCard(this.player, this.enemy, 'player', def);
    if (!validTargets.length) {
      AudioEngine.play('error');
      this.selectedHandIdx = null;
      this.pendingChoice = null;
      UI.toast('⚠️ Nenhum Monstro compatível em campo para esta Pedra/Keystone!');
      this.renderBattle();
      return;
    }

    AudioEngine.play('tap');
    const isEnemyTarget = validTargets[0].side === 'enemy';
    this.pendingChoice = {
      kind: 'action_card',
      handIdx: idx,
      prompt: `${isEnemyTarget ? MB_I18N.t('choose_enemy') : MB_I18N.t('choose_ally')} — ${MB_I18N.locDesc(def)}`,
      validTargets
    };
    this.renderBattle();
  },

  onHandDragStart(ev, idx) {
    if (this.busy || this.turnOwner !== 'player' || this.phase !== 'play') {
      ev.preventDefault();
      return;
    }
    if (this.pendingChoice && this.pendingChoice.kind === 'ability_target') {
      ev.preventDefault();
      return;
    }
    this.dragState = { source: 'hand', handIdx: idx };
    if (this.selectedHandIdx !== idx) {
      this.onHandCardTap(idx);
    }
  },

  onUnitDragStart(ev, sideKey, laneIdx) {
    if (sideKey !== 'player' || this.busy || this.turnOwner !== 'player' || this.phase !== 'play') {
      ev.preventDefault();
      return;
    }
    const u = this.player.lanes[laneIdx];
    if (!u || !this.hasPassive(u, 'FAST')) {
      ev.preventDefault();
      return;
    }
    this.dragState = { source: 'field_quick', fromLane: laneIdx };
    this.quickMoveFromLane = laneIdx;
    this.pendingChoice = {
      kind: 'quick_move',
      fromLane: laneIdx,
      prompt: MB_I18N.t('choose_quick_move'),
      validTargets: [0, 1, 2].filter(l => l !== laneIdx).map(l => ({ side: 'player', laneIdx: l }))
    };
    this.renderBattle();
  },

  onPedestalDrop(ev, sideKey, laneIdx) {
    ev.preventDefault();
    if (!this.dragState) return;
    const ds = this.dragState;
    this.dragState = null;

    if (ds.source === 'field_quick' && sideKey === 'player') {
      this.executeQuickMove(ds.fromLane, laneIdx);
      return;
    }
    if (ds.source === 'hand') {
      if (this.selectedHandIdx !== ds.handIdx) this.selectedHandIdx = ds.handIdx;
      const item = this.player.hand[ds.handIdx];
      const def = item && CARD_MAP[item.id];
      const effAp = this.getHandCardAp(item, this.player);
      if (def && this.isGlobalActionCard(def) && this.player.ap >= effAp) {
        this.playGlobalUtility(this.player, this.enemy, ds.handIdx, 'player');
        return;
      }
      this.onLaneSlotTap(sideKey, laneIdx);
    }
  },

  activateSelectedUtilityCard() {
    if (this.busy || this.turnOwner !== 'player' || this.phase !== 'play') return;
    if (this.selectedHandIdx === null) return;
    const item = this.player.hand[this.selectedHandIdx];
    if (!item) return;
    const def = CARD_MAP[item.id];
    const effAp = this.getHandCardAp(item, this.player);
    if (def && this.isGlobalActionCard(def) && this.player.ap >= effAp) {
      this.playGlobalUtility(this.player, this.enemy, this.selectedHandIdx, 'player');
    }
  },

  inspectSelectedHandCard() {
    if (this.selectedHandIdx === null) return;
    const item = this.player.hand[this.selectedHandIdx];
    if (item) {
      AudioEngine.play('zoom');
      UI.openCardInspector(item.id, item.rarity, item.evolvedStageIndex || 0);
    }
  },

  isValidTarget(targetSideKey, laneIdx) {
    if (!this.pendingChoice || !Array.isArray(this.pendingChoice.validTargets)) return false;
    return this.pendingChoice.validTargets.some(t => t.side === targetSideKey && t.laneIdx === laneIdx);
  },

  async onLaneSlotTap(sideKey, laneIdx) {
    // 1. Check if resolving an ability target choice (while busy === true!)
    if (this.pendingChoice && this.pendingChoice.kind === 'ability_target') {
      if (this.isValidTarget(sideKey, laneIdx)) {
        AudioEngine.play('tap');
        const res = this.pendingChoice.resolve;
        this.pendingChoice = null;
        if (res) res({ sideKey, laneIdx });
      }
      return;
    }

    if (this.busy) return;

    // 2. Check Free Recall targeting
    if (this.pendingChoice && this.pendingChoice.kind === 'recall') {
      if (this.isValidTarget(sideKey, laneIdx)) {
        this.executeFreeRecall(laneIdx);
      } else {
        this.pendingChoice = null;
        this.renderBattle();
      }
      return;
    }

    // 3. Check Quick Move targeting
    if (this.pendingChoice && this.pendingChoice.kind === 'quick_move') {
      if (sideKey === 'player' && laneIdx !== this.pendingChoice.fromLane) {
        this.executeQuickMove(this.pendingChoice.fromLane, laneIdx);
      } else {
        this.quickMoveFromLane = null;
        this.pendingChoice = null;
        this.renderBattle();
      }
      return;
    }

    // 4. Check Hand Card play onto valid Pedestal
    if (this.selectedHandIdx !== null && this.isValidTarget(sideKey, laneIdx)) {
      const handIdx = this.selectedHandIdx;
      const handItem = this.player.hand[handIdx];
      const def = handItem && CARD_MAP[handItem.id];
      if (!def) return;

      this.busy = true;
      this.selectedHandIdx = null;
      this.pendingChoice = null;

      if (def.type === 'monster') {
        await this.playSummonMonster(this.player, this.enemy, handIdx, laneIdx, 'player');
      } else if (def.type === 'evo') {
        await this.playEvoStone(this.player, this.enemy, handIdx, laneIdx, 'player');
      } else {
        await this.playTargetedUtility(this.player, this.enemy, handIdx, laneIdx, 'player');
      }

      this.busy = false;
      this.renderBattle();
      this.checkMatchEnd();
      return;
    }

    // 5. Clicking a unit on a pedestal when no card is targeting it:
    //    - If friendly unit has QUICK (FAST) during player play phase, offer Quick Move OR inspect!
    const clickedUnit = sideKey === 'player' ? this.player.lanes[laneIdx] : this.enemy.lanes[laneIdx];
    if (clickedUnit) {
      if (sideKey === 'player' && this.turnOwner === 'player' && this.phase === 'play' && this.hasPassive(clickedUnit, 'FAST') && this.quickMoveFromLane !== laneIdx) {
        AudioEngine.play('tap');
        this.selectedHandIdx = null;
        this.quickMoveFromLane = laneIdx;
        this.pendingChoice = {
          kind: 'quick_move',
          fromLane: laneIdx,
          prompt: `${MB_I18N.t('choose_quick_move')} (ou toque em ⓘ para inspecionar ${clickedUnit.name})`,
          validTargets: [0, 1, 2].filter(l => l !== laneIdx).map(l => ({ side: 'player', laneIdx: l }))
        };
        this.renderBattle();
        return;
      }

      AudioEngine.play('zoom');
      UI.openCardInspector(clickedUnit.cardId, clickedUnit.rarity, clickedUnit.stageIndex, !!clickedUnit.isHidden);
    }
  },

  /* =====================================================================
     INVOCAÇÃO (MANTENDO EVOLUÇÃO & HANDBUFF), EVOLUÇÃO (CURA 100%) & KEYSTONES
     ===================================================================== */
  async playSummonMonster(actor, opp, handIdx, laneIdx, actorKey) {
    const [played] = actor.hand.splice(handIdx, 1);
    const effAp = this.consumeCostModifierForPlayedCard(played, actor);
    actor.ap = Math.max(0, actor.ap - effAp);

    const startStage = played.evolvedStageIndex || 0;
    const unit = this.createFieldUnit(
      played.id,
      played.rarity,
      startStage,
      played.uid,
      !!played.isHidden,
      played.handBonusAtk || 0,
      played.handBonusDef || 0
    );
    actor.lanes[laneIdx] = unit;

    if (actorKey === 'player') {
      GameState.data.questStats.summons = (GameState.data.questStats.summons || 0) + 1;
      GameState.save();
    }

    AudioEngine.play('summon');
    if (unit.voice) AudioEngine.playVoice(unit.voice);

    this.renderBattle();
    await this.sleep(200);
    await this.executeUnitAbilities(actor, opp, laneIdx, actorKey, 'deploy');
  },

  async playEvoStone(actor, opp, handIdx, laneIdx, actorKey) {
    const [played] = actor.hand.splice(handIdx, 1);
    const stoneDef = CARD_MAP[played.id];
    const effAp = this.consumeCostModifierForPlayedCard(played, actor);
    actor.ap = Math.max(0, actor.ap - effAp);
    this.consumeActionCard(actor, played);

    const unit = actor.lanes[laneIdx];
    if (!unit) return;

    if (actorKey === 'enemy' && window.BattleVFX) {
      await BattleVFX.playEnemyActionCardReveal(stoneDef, played.rarity, 'enemy', laneIdx);
    }

    const unitDef = CARD_MAP[unit.cardId];
    const stagesSrc = (unit.isHidden && unitDef.hiddenVariant) ? unitDef.hiddenVariant.stages : unitDef.stages;
    const maxStageIdx = Math.max(0, (stagesSrc && stagesSrc.length ? stagesSrc.length : 1) - 1);
    if (unit.stageIndex >= maxStageIdx) return;

    AudioEngine.play('evolve');
    if (actorKey === 'player') {
      GameState.data.questStats.evolves = (GameState.data.questStats.evolves || 0) + 1;
      GameState.save();
    }

    // Save pre-evolution abilities to fire triggerIndex === '6' ('on_evolve', e.g. Merryt's Feathers & Portals!)
    const prevAbilities = Array.isArray(unit.abilities) ? [...unit.abilities] : [];
    const targetStageIdx = stoneDef.isFullPromote ? maxStageIdx : (unit.stageIndex + 1);
    const nextSt = getMonsterStageStats(unitDef, targetStageIdx, unit.rarity, !!unit.isHidden);

    const extraAtk = (stoneDef.bonusAtk || 0) + (unit.permAtkBonus || 0);
    const extraDef = (stoneDef.bonusDef || 0) + (unit.permDefBonus || 0);

    unit.stageIndex = targetStageIdx;
    unit.name = nextSt.name;
    unit.voice = nextSt.voice || unit.voice;
    unit.atk = Math.max(0, nextSt.atk + extraAtk);
    // Official Rule: Evolving a Monster FULLY RESTORES its Health to the evolved stage's max HP!
    unit.maxDef = Math.max(1, nextSt.def + extraDef);
    unit.def = unit.maxDef;
    unit.poison = 0;
    unit.sleepTurns = 0;
    unit.abilities = nextSt.abilities.map(a => ({ ...a }));
    unit.ability = unit.abilities[0] || null;
    if (unitDef.isPortal) {
      unit.isPortalStructure = false;
      unit.fromPortal = true;
    }
    unit.justEvolved = true;

    if (unit.voice) AudioEngine.playVoice(unit.voice);
    this.renderBattle();

    if (window.BattleVFX) {
      BattleVFX.playEvolutionPillarVFX(actorKey, laneIdx, unit.stageIndex + 1, ELEMENTS[unit.element]?.color || '#00e5ff');
    }
    await this.sleep(360);
    unit.justEvolved = false;

    // 1. Fire pre-evolution 'on_evolve' abilities (triggerIndex === 6, e.g. Merryt's Feathers, Portals!)
    for (const evAb of prevAbilities) {
      if (evAb && evAb.trigger === 'on_evolve' && actor.lanes[laneIdx]) {
        await this.executeSingleAbility(actor, opp, laneIdx, actorKey, evAb);
      }
    }
    // 2. Fire newly evolved stage's 'deploy' abilities (triggerIndex === 5, e.g. Spark II, Tail Sweep II!)
    await this.executeUnitAbilities(actor, opp, laneIdx, actorKey, 'deploy');
  },

  async playGlobalUtility(actor, opp, handIdx, actorKey) {
    const wasBusy = this.busy;
    this.busy = true;
    this.selectedHandIdx = null;
    this.pendingChoice = null;

    const [played] = actor.hand.splice(handIdx, 1);
    const def = CARD_MAP[played.id];
    const effAp = this.consumeCostModifierForPlayedCard(played, actor);
    actor.ap = Math.max(0, actor.ap - effAp);
    this.consumeActionCard(actor, played);
    const oppKey = actorKey === 'player' ? 'enemy' : 'player';

    if (actorKey === 'enemy' && window.BattleVFX) {
      await BattleVFX.playEnemyActionCardReveal(def, played.rarity, 'enemy', 1);
    }

    AudioEngine.play('utility');

    if (def.actionAbilities && def.actionAbilities.length > 0) {
      for (const ab of def.actionAbilities) {
        await this.executeSingleAbility(actor, opp, null, actorKey, ab, null);
      }
    } else if (def.utilKind === 'origin') {
      actor.ap += 1;
      this.drawOne(actor);
    } else if (def.utilKind === 'vital') {
      AudioEngine.play('heal');
      const healAmt = (def.power || 10) + played.rarity * 2;
      actor.hp = Math.min(actor.maxHp, actor.hp + 10);
      actor.poison = 0;
      for (let l = 0; l < 3; l++) {
        if (actor.lanes[l]) {
          actor.lanes[l].def = Math.min(actor.lanes[l].maxDef + healAmt, actor.lanes[l].def + healAmt);
          actor.lanes[l].poison = 0;
        }
      }
    } else if (def.utilKind === 'buff_all') {
      const bAmt = (def.power || 3) + played.rarity;
      for (let l = 0; l < 3; l++) {
        if (actor.lanes[l]) {
          actor.lanes[l].atk += bAmt;
          actor.lanes[l].def += bAmt;
          actor.lanes[l].maxDef += bAmt;
        }
      }
    } else if (def.utilKind === 'tempest') {
      AudioEngine.play('attack');
      const dmg = (def.power || 6) + played.rarity * 2;
      for (let l = 0; l < 3; l++) {
        if (opp.lanes[l]) opp.lanes[l].def -= dmg;
      }
      if (window.BattleVFX) await BattleVFX.playTempestLightningVFX(oppKey, [0, 1, 2], MB_I18N.locName(def));
      this.cleanupDeadUnits();
    }

    if (!wasBusy) this.busy = false;
    this.renderBattle();
    this.checkMatchEnd();
  },

  async playTargetedUtility(actor, opp, handIdx, laneIdx, actorKey) {
    const [played] = actor.hand.splice(handIdx, 1);
    const def = CARD_MAP[played.id];
    const effAp = this.consumeCostModifierForPlayedCard(played, actor);
    actor.ap = Math.max(0, actor.ap - effAp);
    this.consumeActionCard(actor, played);
    const oppKey = actorKey === 'player' ? 'enemy' : 'player';

    if (actorKey === 'enemy' && window.BattleVFX) {
      const revealSide = (def.utilKind === 'void' || (def.actionAbilities?.[0]?.targCode === '12')) ? oppKey : actorKey;
      await BattleVFX.playEnemyActionCardReveal(def, played.rarity, revealSide, laneIdx);
    }

    AudioEngine.play('utility');

    if (def.actionAbilities && def.actionAbilities.length > 0) {
      const targetSide = (def.actionAbilities[0].targCode === '12') ? oppKey : actorKey;
      const targetObj = targetSide === 'player' ? this.player : this.enemy;
      const explicitTarget = targetObj.lanes[laneIdx]
        ? [{ sideObj: targetObj, sideKey: targetSide, laneIdx, unit: targetObj.lanes[laneIdx] }]
        : [];
      for (const ab of def.actionAbilities) {
        await this.executeSingleAbility(actor, opp, null, actorKey, ab, explicitTarget);
      }
      return;
    }

    if (def.utilKind === 'void') {
      const enemyUnit = opp.lanes[laneIdx];
      if (enemyUnit) {
        if (window.BattleVFX) await BattleVFX.playBounceVortexVFX(oppKey, laneIdx, MB_I18N.locName(def));
        opp.lanes[laneIdx] = null;
        enemyUnit.stageIndex = 0;
        this.returnMonsterToDeck(opp, enemyUnit);
      }
    } else if (def.utilKind === 'sac') {
      const myUnit = actor.lanes[laneIdx];
      if (myUnit) {
        const burstDmg = myUnit.atk;
        if (window.BattleVFX) await BattleVFX.playSacrificeMeteorVFX(actorKey, oppKey, laneIdx, burstDmg);
        actor.lanes[laneIdx] = null;
        this.returnMonsterToDeck(actor, myUnit);
        opp.hp = Math.max(0, opp.hp - burstDmg);
        actor.ap += 1;
      }
    }
  },

  /* =====================================================================
     EXECUÇÃO UNIFICADA DE HABILIDADES (COMPOSTAS, MULTICAST, MÃO & ALVO MANUAL)
     ===================================================================== */
  rollStatRange(base, rand) {
    if (!rand) return base;
    const end = base + rand;
    const lo = Math.min(base, end);
    const hi = Math.max(base, end);
    return lo + Math.floor(Math.random() * (hi - lo + 1));
  },

  rollMulticastCount(multcasts) {
    if (!Array.isArray(multcasts) || !multcasts.length) return 1;
    const totalW = multcasts.reduce((s, m) => s + (m.weight || 1), 0);
    let r = Math.random() * totalW;
    for (const m of multcasts) {
      r -= (m.weight || 1);
      if (r <= 0) return m.times || 1;
    }
    return multcasts[multcasts.length - 1].times || 1;
  },

  computeCardMultiplier(actor, casterUnit, ab) {
    if (!ab || !ab.multMode || ab.multMode === 'none') return 1;
    const matchEls = (Array.isArray(ab.targetElements) && ab.targetElements.length)
      ? ab.targetElements
      : (ab.targetElement ? [ab.targetElement] : (casterUnit && casterUnit.element ? [casterUnit.element] : []));
    const hasMatchEl = (obj) => {
      if (!matchEls.length) return true;
      if (obj.type === 'monster' || obj.cardId) return matchEls.some(el => GameState.unitHasElement(obj, el));
      return matchEls.some(el => (obj.validElements && obj.validElements.includes(el)) || obj.element === el);
    };
    if (ab.multMode === 'hand') {
      // Count matching element cards currently in actor's hand! (Verified in Video #3 on Redius & Shikara!)
      const cnt = actor.hand.filter(h => {
        const d = CARD_MAP[h.id];
        return d && hasMatchEl(d);
      }).length;
      return cnt;
    }
    if (ab.multMode === 'field') {
      const cnt = actor.lanes.filter(u => u && u.def > 0 && hasMatchEl(u)).length;
      return Math.max(1, cnt);
    }
    return 1;
  },

  matchesAbilityElementFilter(u, ab) {
    if (!ab || !u) return true;
    if (Array.isArray(ab.targetElements) && ab.targetElements.length > 0) {
      return ab.targetElements.some(el => GameState.unitHasElement(u, el));
    }
    if (ab.targetElement) {
      return GameState.unitHasElement(u, ab.targetElement);
    }
    return true;
  },

  getValidInteractiveTargets(actor, opp, casterLaneIdx, actorKey, ab) {
    const oppKey = actorKey === 'player' ? 'enemy' : 'player';
    const code = String(ab.targCode || '');
    const filterEl = (u) => this.matchesAbilityElementFilter(u, ab);

    if (code === '11') {
      return [0, 1, 2].filter(l => {
        const u = actor.lanes[l];
        if (!u || u.def <= 0 || !filterEl(u)) return false;
        if (ab.keyName === 'BETTEREQUIP' || ab.keyName === 'FULLPROMOTE') {
          const maxIdx = Math.max(0, (CARD_MAP[u.cardId]?.stages.length || 1) - 1);
          return u.stageIndex < maxIdx;
        }
        return true;
      }).map(l => ({ side: actorKey, laneIdx: l }));
    }
    if (code === '70') {
      return [0, 1, 2].filter(l => {
        const u = actor.lanes[l];
        return l !== casterLaneIdx && u && u.def > 0 && filterEl(u);
      }).map(l => ({ side: actorKey, laneIdx: l }));
    }
    if (code === '12') {
      return [0, 1, 2].filter(l => {
        const u = opp.lanes[l];
        if (!u || u.def <= 0) return false;
        if (!filterEl(u)) return false;
        if (ab.descEN && ab.descEN.toLowerCase().includes('non-electric') && GameState.unitHasElement(u, 'electric')) return false;
        return true;
      }).map(l => ({ side: oppKey, laneIdx: l }));
    }
    if (code === '20') {
      const e = [0, 1, 2].filter(l => opp.lanes[l] && opp.lanes[l].def > 0 && filterEl(opp.lanes[l])).map(l => ({ side: oppKey, laneIdx: l }));
      const f = [0, 1, 2].filter(l => actor.lanes[l] && actor.lanes[l].def > 0 && filterEl(actor.lanes[l])).map(l => ({ side: actorKey, laneIdx: l }));
      return [...e, ...f];
    }
    return [];
  },

  requestPlayerTargetChoice(prompt, validTargets) {
    return new Promise(resolve => {
      this.pendingChoice = {
        kind: 'ability_target',
        prompt,
        validTargets,
        resolve
      };
      this.renderBattle();
    });
  },

  resolveAbilityTargets(actor, opp, casterLaneIdx, actorKey, ab) {
    const oppKey = actorKey === 'player' ? 'enemy' : 'player';
    const matchAllowedEl = (u) => this.matchesAbilityElementFilter(u, ab);

    const allFUnits = [0, 1, 2].filter(l => actor.lanes[l] && actor.lanes[l].def > 0)
      .map(l => ({ sideObj: actor, sideKey: actorKey, laneIdx: l, unit: actor.lanes[l] }));
    const fUnits = allFUnits.filter(x => matchAllowedEl(x.unit));
    const allEUnits = [0, 1, 2].filter(l => opp.lanes[l] && opp.lanes[l].def > 0)
      .map(l => ({ sideObj: opp, sideKey: oppKey, laneIdx: l, unit: opp.lanes[l] }));
    const eUnits = allEUnits.filter(x => matchAllowedEl(x.unit));

    const selfEntry = (casterLaneIdx !== null && actor.lanes[casterLaneIdx] && actor.lanes[casterLaneIdx].def > 0)
      ? [{ sideObj: actor, sideKey: actorKey, laneIdx: casterLaneIdx, unit: actor.lanes[casterLaneIdx] }]
      : [];
    const sameLaneEnemy = (casterLaneIdx !== null && opp.lanes[casterLaneIdx] && opp.lanes[casterLaneIdx].def > 0 && matchAllowedEl(opp.lanes[casterLaneIdx]))
      ? [{ sideObj: opp, sideKey: oppKey, laneIdx: casterLaneIdx, unit: opp.lanes[casterLaneIdx] }]
      : [];

    const code = String(ab.targCode || '16');
    switch (code) {
      case '0': return { units: [...fUnits, ...eUnits], trainers: [{ sideObj: actor, sideKey: actorKey }, { sideObj: opp, sideKey: oppKey }] };
      case '1': return { units: fUnits, trainers: [{ sideObj: actor, sideKey: actorKey }] };
      case '2': return { units: eUnits, trainers: [{ sideObj: opp, sideKey: oppKey }] };
      case '3': return { units: [], trainers: [{ sideObj: actor, sideKey: actorKey }, { sideObj: opp, sideKey: oppKey }] };
      case '4': return { units: [...fUnits, ...eUnits], trainers: [] };
      case '5': return { units: fUnits, trainers: [] };
      case '6': return { units: eUnits, trainers: [] };
      case '7': return { units: [], trainers: [{ sideObj: actor, sideKey: actorKey }] };
      case '8': return { units: [], trainers: [{ sideObj: opp, sideKey: oppKey }] };
      case '71': return { units: [], trainers: [] }; // Handbuff handled directly on actor.hand!
      case '9': {
        const pick = [...fUnits].sort((a, b) => (a.unit.def / a.unit.maxDef) - (b.unit.def / b.unit.maxDef))[0];
        return { units: pick ? [pick] : [], trainers: [{ sideObj: actor, sideKey: actorKey }] };
      }
      case '10': {
        if (!eUnits.length) return { units: [], trainers: [] };
        return { units: [eUnits[Math.floor(Math.random() * eUnits.length)]], trainers: [] };
      }
      case '11': {
        if (!fUnits.length) return { units: [], trainers: [] };
        if (ab.keyName === 'BETTEREQUIP' || ab.keyName === 'FULLPROMOTE') {
          const evolvable = fUnits.find(x => x.unit.stageIndex < (CARD_MAP[x.unit.cardId]?.stages.length || 1) - 1);
          return { units: evolvable ? [evolvable] : [], trainers: [] };
        }
        return { units: [fUnits[0]], trainers: [] };
      }
      case '12': {
        if (sameLaneEnemy.length) return { units: sameLaneEnemy, trainers: [] };
        if (!eUnits.length) return { units: [], trainers: [] };
        return { units: [[...eUnits].sort((a, b) => b.unit.atk - a.unit.atk)[0]], trainers: [] };
      }
      case '13': return { units: selfEntry, trainers: [] };
      case '16':
      case '17': return { units: sameLaneEnemy, trainers: [] };
      case '18': return { units: fUnits.filter(x => casterLaneIdx !== null && Math.abs(x.laneIdx - casterLaneIdx) === 1), trainers: [] };
      case '19':
      case '20': {
        const pool = (ab.healMod < 0 || ab.defMod < 0 || ab.atkMod < 0 || ab.destroy || ab.poison > 0)
          ? (eUnits.length ? eUnits : allFUnits)
          : [...eUnits, ...allFUnits];
        if (!pool.length) return { units: [], trainers: [] };
        return { units: [pool[Math.floor(Math.random() * pool.length)]], trainers: [] };
      }
      case '34':
      case '40': return { units: eUnits.length ? [[...eUnits].sort((a, b) => a.unit.atk - b.unit.atk)[0]] : [], trainers: [] };
      case '35':
      case '41': return { units: eUnits.length ? [[...eUnits].sort((a, b) => b.unit.atk - a.unit.atk)[0]] : [], trainers: [] };
      case '46':
      case '58': {
        if (!eUnits.length) return { units: [], trainers: [] };
        const weak = eUnits.filter(x => x.unit.def < x.unit.maxDef || x.unit.def <= 10);
        return { units: weak.length ? weak : [[...eUnits].sort((a, b) => a.unit.def - b.unit.def)[0]], trainers: [] };
      }
      case '48': return { units: fUnits.length ? [[...fUnits].sort((a, b) => a.unit.def - b.unit.def)[0]] : [], trainers: [] };
      case '52': return { units: eUnits.length ? [[...eUnits].sort((a, b) => a.unit.def - b.unit.def)[0]] : [], trainers: [] };
      case '62': return { units: fUnits.filter(x => x.laneIdx !== casterLaneIdx), trainers: [] };
      case '70': {
        const other = fUnits.find(x => x.laneIdx !== casterLaneIdx);
        return { units: other ? [other] : [], trainers: [] };
      }
      default: return { units: sameLaneEnemy, trainers: [] };
    }
  },

  async executeUnitAbilities(actor, opp, laneIdx, actorKey, triggerType) {
    const unit = actor.lanes[laneIdx];
    if (!unit || unit.def <= 0) return;
    const list = Array.isArray(unit.abilities) ? [...unit.abilities] : (unit.ability ? [unit.ability] : []);
    for (const ab of list) {
      if (!actor.lanes[laneIdx] || actor.lanes[laneIdx].def <= 0) break;
      if (ab && ab.trigger === triggerType) {
        await this.executeSingleAbility(actor, opp, laneIdx, actorKey, ab, null);
      }
    }
  },

  async executeSingleAbility(actor, opp, casterLaneIdx, actorKey, ab, explicitUnitTargets = null) {
    if (!ab) return;
    if (ab.ifLowHp && actor.hp >= opp.hp) return; // MERCENARY: only triggers if HP < opponent's HP!
    const casterUnit = casterLaneIdx !== null ? actor.lanes[casterLaneIdx] : null;
    const oppKey = actorKey === 'player' ? 'enemy' : 'player';
    const abTitle = MB_I18N && MB_I18N.locName ? MB_I18N.locName(ab) : ab.name;
    const elMult = this.computeCardMultiplier(actor, casterUnit, ab);
    if (elMult <= 0) return;

    const castTimes = this.rollMulticastCount(ab.multcasts);

    // Official APK Mechanic 1: FIXEDCOST & MODIFYCOST (Tooth's Gift, Summoning Stone, Blessed Stone, Electroboost, Scalded, etc.)
    // Applies a turn-scoped stackable cost modifier (duration: 1 turn) so the player can freely choose WHICH eligible card to play!
    if (ab.keyName === 'FIXEDCOST' || ab.keyName === 'MODIFYCOST') {
      const isEnemyCost = String(ab.targCode) === '69' || (ab.keyName === 'MODIFYCOST' && String(ab.targCode) === '71');
      const dstSide = isEnemyCost ? opp : actor;
      const dstKey = isEnemyCost ? oppKey : actorKey;
      if (!Array.isArray(dstSide.costModifiers)) dstSide.costModifiers = [];

      const rawCat = ab.fixedCostCategory || ab.fixedCostType || 'any';
      const normCat = (rawCat === 'stone' || rawCat === 'evo') ? 'stone' : (rawCat === 'monster' ? 'monster' : 'any');
      const costVal = Number(ab.fixedCostVal !== undefined ? ab.fixedCostVal : 0);
      const turnsDur = Math.max(1, Number(ab.duration || 1));

      for (let c = 0; c < castTimes; c++) {
        const modObj = {
          id: this.uidCounter++,
          mode: ab.keyName === 'MODIFYCOST' ? 'delta' : 'fixed',
          value: costVal,
          category: normCat,
          element: ab.targetElement || null,
          turnsLeft: turnsDur,
          sourceName: abTitle
        };
        dstSide.costModifiers.push(modObj);
        if (c === 0 && dstKey === 'player' && window.UI) {
          UI.toast(`${ab.icon || '💎'} ${this.formatCostModifierLabel(modObj)}`);
        }
      }

      const isPenalty = ab.keyName === 'FIXEDCOST' ? costVal >= 2 : costVal > 0;
      AudioEngine.play(isPenalty ? 'poison' : 'evolve');
      if (casterLaneIdx !== null) {
        const floatTxt = ab.keyName === 'FIXEDCOST'
          ? (isPenalty ? `🔥 PRÓX. PEDRA ${costVal} AP!` : `💎 PRÓX. CARTA ${costVal} AP!`)
          : `⚡ CUSTO ${costVal >= 0 ? '+' : ''}${costVal} AP!`;
        this.spawnFloatText(actorKey, casterLaneIdx, floatTxt, isPenalty ? '#ff7043' : '#84ffff');
      }
      this.renderBattle();
      await this.sleep(180);
      return;
    }

    // Special Champion Mechanic 2: targCode === '71' (HANDBUFF — Wind Soul, Radiance Flame, Wingmonger!)
    if (String(ab.targCode) === '71') {
      const targetEl = ab.targetElement || null;
      for (let c = 0; c < castTimes; c++) {
        let candidates = actor.hand.filter(h => {
          const d = CARD_MAP[h.id];
          return d && d.type === 'monster' && (!targetEl || GameState.unitHasElement(d, targetEl));
        });
        if (!candidates.length) {
          candidates = actor.hand.filter(h => CARD_MAP[h.id]?.type === 'monster');
        }
        if (candidates.length > 0) {
          const picked = candidates[Math.floor(Math.random() * candidates.length)];
          const dA = this.rollStatRange(ab.atkMod, ab.atkRand) * elMult;
          const dD = this.rollStatRange(ab.defMod, ab.defRand) * elMult;
          picked.handBonusAtk = (picked.handBonusAtk || 0) + dA;
          picked.handBonusDef = (picked.handBonusDef || 0) + dD;
          AudioEngine.play('evolve');
          const d = CARD_MAP[picked.id];
          const nm = d ? getMonsterStageStats(d, picked.evolvedStageIndex || 0, picked.rarity, !!picked.isHidden).name : '';
          if (casterLaneIdx !== null) {
            this.spawnFloatText(actorKey, casterLaneIdx, `🃏 ${nm} +${dA}/+${dD}!`, '#69f0ae');
          }
          if (actorKey === 'player' && window.UI) {
            UI.toast(`💠 ${abTitle}: ${nm} na sua mão recebeu +${dA} ATK / +${dD} ❤️!`);
          }
        }
      }
      this.renderBattle();
      await this.sleep(200);
      return;
    }

    // Interactive Player Target Prompt when required (just like Video #1 01:23 & Video #3!)
    let chosenTargets = explicitUnitTargets;
    if (!chosenTargets && actorKey === 'player' && ab.requiresChoice && window.BattleVFX && !BattleVFX.isHeadless()) {
      const valid = this.getValidInteractiveTargets(actor, opp, casterLaneIdx, actorKey, ab);
      if (valid.length === 0) return;
      const headLbl = ab.targCode === '12'
        ? MB_I18N.t('choose_enemy')
        : (ab.targCode === '20' ? MB_I18N.t('choose_any') : MB_I18N.t('choose_ally'));
      const picked = await this.requestPlayerTargetChoice(`${headLbl} — ${MB_I18N.locDesc(ab)}`, valid);
      if (!picked) return;
      const tSideObj = picked.sideKey === 'player' ? this.player : this.enemy;
      if (tSideObj.lanes[picked.laneIdx]) {
        chosenTargets = [{ sideObj: tSideObj, sideKey: picked.sideKey, laneIdx: picked.laneIdx, unit: tSideObj.lanes[picked.laneIdx] }];
      } else {
        return;
      }
    }

    for (let castIdx = 0; castIdx < castTimes; castIdx++) {
      const resolved = chosenTargets
        ? { units: chosenTargets.filter(t => t.sideObj.lanes[t.laneIdx] && t.unit.def > 0), trainers: [] }
        : this.resolveAbilityTargets(actor, opp, casterLaneIdx, actorKey, ab);

      const { units, trainers } = resolved;
      let didAct = false;

      if (ab.keyName === 'RECRUIT') {
        if (this.drawOne(actor)) {
          AudioEngine.play('draw');
          didAct = true;
        }
      }
      if (ab.apMod) {
        actor.ap = Math.max(0, actor.ap + ab.apMod);
        didAct = true;
      }

      if (ab.trainerHeal !== 0) {
        if (ab.trainerHeal > 0) {
          AudioEngine.play('heal');
          const hVal = ab.trainerHeal * elMult;
          actor.hp = Math.min(actor.maxHp, actor.hp + hVal);
        } else {
          const tDmg = Math.abs(ab.trainerHeal) * elMult;
          if (window.BattleVFX) await BattleVFX.playSavagePierceVFX(actorKey, oppKey, casterLaneIdx, abTitle, tDmg);
          opp.hp = Math.max(0, opp.hp - tDmg);
        }
        didAct = true;
      } else if (trainers.length > 0 && ab.healMod !== 0) {
        for (const tr of trainers) {
          const val = this.rollStatRange(ab.healMod, ab.healRand) * elMult;
          if (val < 0) {
            const tDmg = Math.abs(val);
            if (window.BattleVFX && tr.sideKey !== actorKey) {
              await BattleVFX.playSavagePierceVFX(actorKey, tr.sideKey, casterLaneIdx, abTitle, tDmg);
            }
            tr.sideObj.hp = Math.max(0, tr.sideObj.hp - tDmg);
          } else if (val > 0) {
            AudioEngine.play('heal');
            tr.sideObj.hp = Math.min(tr.sideObj.maxHp, tr.sideObj.hp + val);
          }
          didAct = true;
        }
      }

      if (trainers.length > 0 && ab.poison > 0) {
        const pDmg = ab.poison * elMult;
        for (const tr of trainers) {
          tr.sideObj.poison = Math.max(tr.sideObj.poison || 0, pDmg);
          AudioEngine.play('poison');
          if (window.BattleVFX) {
            await BattleVFX.playPoisonVFX(actorKey, casterLaneIdx, tr.sideKey, null, abTitle, pDmg, false);
          }
          if (window.UI) {
            if (tr.sideKey === 'enemy') {
              UI.toast(`☠️ ${abTitle}: Treinador inimigo envenenado (-${tr.sideObj.poison} HP/turno)!`);
            } else {
              UI.toast(`☠️ ${abTitle}: Você foi envenenado (-${tr.sideObj.poison} HP/turno)!`);
            }
          }
          didAct = true;
        }
      }

      if (trainers.length > 0 && (ab.keyName === 'MEDICAL' || ab.keyName === 'DISCIPLINE')) {
        for (const tr of trainers) {
          if (tr.sideObj.poison > 0) {
            tr.sideObj.poison = 0;
            didAct = true;
          }
        }
      }

      if (units.length > 0) {
        const buffedFriendlyLanes = [];
        const healedFriendlyLanes = [];
        const killedEnemyLanes = [];

        for (const target of units) {
          const { sideObj, sideKey, laneIdx: tLane, unit: tUnit } = target;
          if (!tUnit || tUnit.def <= 0) continue;

          if (ab.destroy) {
            if (tUnit.shellShield) {
              tUnit.shellShield = false;
            } else {
              if (sideKey === oppKey) killedEnemyLanes.push(tLane);
              AudioEngine.play('destroy');
              if (window.BattleVFX) BattleVFX.playSmokePuff(sideKey, tLane, false);
              sideObj.lanes[tLane] = null;
              this.returnMonsterToDeck(sideObj, tUnit);
            }
            didAct = true;
            continue;
          }

          if (ab.keyName === 'UNBLOCKABLE' || ab.keyName === 'MASSUNBLOCKABLE' || ab.keyName === 'PERMANENTUNBLOCKABLE') {
            tUnit.tempUnblockable = true;
            didAct = true;
          } else if (ab.keyName === 'RISING' || ab.keyName === 'SELFRISING') {
            tUnit.shellShield = true;
            didAct = true;
          } else if (ab.keyName === 'CAPTURED') {
            tUnit.sleepTurns = Math.max(tUnit.sleepTurns || 0, 1);
            AudioEngine.play('poison');
            didAct = true;
          } else if (ab.keyName === 'CONFUSION') {
            const selfDmg = Math.max(0, tUnit.atk);
            if (tUnit.shellShield) {
              tUnit.shellShield = false;
            } else {
              tUnit.def -= selfDmg;
              this.triggerUnitAnim(sideKey, tLane, 'hit-shake');
              if (window.BattleVFX) BattleVFX.spawnComicDamageSplat(sideKey, tLane, selfDmg, '', false);
            }
            didAct = true;
          } else if (ab.keyName === 'POLYMORPH') {
            const skipElectric = ab.descEN && ab.descEN.toLowerCase().includes('non-electric') && GameState.unitHasElement(tUnit, 'electric');
            if (!skipElectric) {
              if (ab.forceAtk !== null && ab.forceAtk !== undefined) tUnit.atk = ab.forceAtk;
              if (ab.forceDef !== null && ab.forceDef !== undefined) {
                tUnit.def = ab.forceDef;
                tUnit.maxDef = Math.max(1, ab.forceDef);
              }
              didAct = true;
            }
          } else if (ab.keyName === 'SWAPDAMAGEBYDEFENSE') {
            const prevA = tUnit.atk;
            tUnit.atk = Math.max(0, tUnit.def);
            tUnit.def = Math.max(1, prevA);
            tUnit.maxDef = Math.max(tUnit.maxDef, tUnit.def);
            didAct = true;
          } else if (ab.keyName === 'SCOUTDIVISION') {
            tUnit.slowTurns = 0;
            this.spawnFloatText(sideKey, tLane, `⚡ IMPULSO!`, '#ffeb3b');
            didAct = true;
          } else if (ab.keyName === 'DEMOTE' || ab.keyName === 'TOTALDEMOTE') {
            const tDef = CARD_MAP[tUnit.cardId];
            if (tUnit.stageIndex > 0 && tDef) {
              const newIdx = ab.keyName === 'TOTALDEMOTE' ? 0 : tUnit.stageIndex - 1;
              const newSt = getMonsterStageStats(tDef, newIdx, tUnit.rarity, !!tUnit.isHidden);
              tUnit.stageIndex = newIdx;
              tUnit.name = newSt.name;
              tUnit.voice = newSt.voice;
              tUnit.atk = newSt.atk;
              tUnit.def = Math.min(tUnit.def, newSt.def);
              tUnit.maxDef = newSt.def;
              tUnit.abilities = newSt.abilities.map(x => ({ ...x }));
              tUnit.ability = tUnit.abilities[0] || null;
              if (window.BattleVFX) await BattleVFX.playBounceVortexVFX(sideKey, tLane, abTitle);
              didAct = true;
            } else if (ab.keyName === 'TOTALDEMOTE') {
              if (window.BattleVFX) await BattleVFX.playBounceVortexVFX(sideKey, tLane, abTitle);
              sideObj.lanes[tLane] = null;
              tUnit.stageIndex = 0;
              this.returnMonsterToDeck(sideObj, tUnit);
              didAct = true;
              continue;
            }
          } else if (ab.keyName === 'BETTEREQUIP' || ab.keyName === 'FULLPROMOTE') {
            const tDef = CARD_MAP[tUnit.cardId];
            const tStages = (tUnit.isHidden && tDef && tDef.hiddenVariant) ? tDef.hiddenVariant.stages : (tDef && tDef.stages);
            const maxIdx = tStages ? Math.max(0, tStages.length - 1) : 0;
            if (tUnit.stageIndex < maxIdx && tDef) {
              const newIdx = ab.keyName === 'FULLPROMOTE' ? maxIdx : tUnit.stageIndex + 1;
              const nextSt = getMonsterStageStats(tDef, newIdx, tUnit.rarity, !!tUnit.isHidden);
              tUnit.stageIndex = newIdx;
              tUnit.name = nextSt.name;
              tUnit.voice = nextSt.voice || tUnit.voice;
              tUnit.atk = nextSt.atk + (tUnit.permAtkBonus || 0);
              tUnit.maxDef = nextSt.def + (tUnit.permDefBonus || 0);
              tUnit.def = tUnit.maxDef;
              tUnit.abilities = nextSt.abilities.map(x => ({ ...x }));
              tUnit.ability = tUnit.abilities[0] || null;
              if (tDef.isPortal) { tUnit.isPortalStructure = false; tUnit.fromPortal = true; }
              if (window.BattleVFX) BattleVFX.playEvolutionPillarVFX(sideKey, tLane, newIdx + 1, ELEMENTS[tUnit.element]?.color || '#00e5ff');
              didAct = true;
            }
          } else if (ab.keyName === 'MEDICAL' || ab.keyName === 'DISCIPLINE') {
            const tDef = CARD_MAP[tUnit.cardId];
            const baseSt = getMonsterStageStats(tDef, tUnit.stageIndex, tUnit.rarity, !!tUnit.isHidden);
            tUnit.maxDef = Math.max(tUnit.maxDef, baseSt.def);
            tUnit.def = tUnit.maxDef;
            tUnit.atk = Math.max(tUnit.atk, baseSt.atk);
            tUnit.poison = 0;
            tUnit.sleepTurns = 0;
            healedFriendlyLanes.push(tLane);
            didAct = true;
          } else if (ab.keyName === 'UNITSPY') {
            tUnit.abilities = [];
            tUnit.ability = null;
            didAct = true;
          }

          if (ab.poison > 0 && tUnit.def > 0) {
            const pDmg = ab.poison * elMult;
            tUnit.poison = Math.max(tUnit.poison || 0, pDmg);
            AudioEngine.play('poison');
            if (window.BattleVFX) await BattleVFX.playPoisonVFX(actorKey, casterLaneIdx, sideKey, tLane, abTitle, pDmg, false);
            didAct = true;
          }

          if (ab.healMod < 0 && tUnit.def > 0) {
            const dmg = Math.abs(this.rollStatRange(ab.healMod, ab.healRand)) * elMult;
            if (window.BattleVFX && !BattleVFX.isHeadless() && casterLaneIdx !== null) {
              const src = BattleVFX.getSlotCenter(actorKey, casterLaneIdx);
              const dst = BattleVFX.getSlotCenter(sideKey, tLane);
              const castEl = casterUnit ? casterUnit.element : 'electric';
              const elColor = (ELEMENTS[castEl] && ELEMENTS[castEl].color) || '#ff9100';
              if (target === units[0]) {
                BattleVFX.showAbilityBanner(src.x, src.y, ab.icon || '🔥', `${abTitle} (-${dmg})`, elColor);
              }
              await BattleVFX.fireProjectile(src, dst, castEl, { duration: 190 });
              BattleVFX.spawnImpactBurst(dst, castEl, { hasArmor: tUnit.shellShield });
            }
            AudioEngine.play('attack');
            if (tUnit.shellShield) {
              tUnit.shellShield = false;
              if (window.BattleVFX) BattleVFX.spawnComicDamageSplat(sideKey, tLane, 0, '', false);
            } else {
              tUnit.def -= dmg;
              this.triggerUnitAnim(sideKey, tLane, 'hit-shake');
              if (window.BattleVFX) BattleVFX.spawnComicDamageSplat(sideKey, tLane, dmg, '', false);
              const sevenLives = this.getPassiveAbility(tUnit, 'DAMAGETAKEN');
              if (tUnit.def > 0 && sevenLives) {
                const rec = Math.abs(sevenLives.healMod || 5);
                tUnit.def = Math.min(tUnit.maxDef, tUnit.def + rec);
                if (window.BattleVFX) BattleVFX.spawnStatPop(sideKey, tLane, 0, rec);
              }
            }
            didAct = true;
          } else if (ab.healMod > 0 && tUnit.def > 0) {
            const heal = Math.abs(this.rollStatRange(ab.healMod, ab.healRand)) * elMult;
            AudioEngine.play('heal');
            tUnit.def = Math.min(tUnit.maxDef, tUnit.def + heal);
            if (sideKey === actorKey) healedFriendlyLanes.push(tLane);
            if (window.BattleVFX) BattleVFX.spawnStatPop(sideKey, tLane, 0, heal);
            didAct = true;
          }

          if ((ab.atkMod !== 0 || ab.atkRand !== 0 || ab.defMod !== 0 || ab.defRand !== 0) && tUnit.def > 0) {
            const dA = this.rollStatRange(ab.atkMod, ab.atkRand) * elMult;
            const dD = this.rollStatRange(ab.defMod, ab.defRand) * elMult;
            if (dA !== 0) {
              tUnit.atk = Math.max(0, tUnit.atk + dA);
              if (dA > 0 && ab.duration === -1) tUnit.permAtkBonus = (tUnit.permAtkBonus || 0) + dA;
            }
            if (dD > 0) {
              tUnit.def += dD;
              tUnit.maxDef += dD;
              if (ab.duration === -1) tUnit.permDefBonus = (tUnit.permDefBonus || 0) + dD;
            } else if (dD < 0) {
              if (tUnit.shellShield) {
                tUnit.shellShield = false;
              } else {
                tUnit.def += dD;
                this.triggerUnitAnim(sideKey, tLane, 'hit-shake');
              }
            }
            if (window.BattleVFX) BattleVFX.spawnStatPop(sideKey, tLane, dA, dD);
            if (dA > 0 || dD > 0) {
              if (sideKey === actorKey) buffedFriendlyLanes.push(tLane);
            }
            didAct = true;
          }
        }

        if (killedEnemyLanes.length && window.BattleVFX) {
          await BattleVFX.playExecutionVFX(actorKey, casterLaneIdx, oppKey, killedEnemyLanes, abTitle);
        }
      }

      if (didAct) {
        this.cleanupDeadUnits();
        this.renderBattle();
        await this.sleep(180);
      }
      if (this.player.hp <= 0 || this.enemy.hp <= 0) break;
    }
  },

  async triggerOnEnterOrEvolve(actor, opp, laneIdx, actorKey) {
    await this.executeUnitAbilities(actor, opp, laneIdx, actorKey, 'deploy');
  },

  async runTurnEndAbilities(sideObj, oppObj, sideKey) {
    for (let l = 0; l < 3; l++) {
      if (sideObj.lanes[l] && sideObj.lanes[l].def > 0) {
        const hasTurnEnd = (sideObj.lanes[l].abilities || []).some(a => a && a.trigger === 'turn_end');
        if (hasTurnEnd) this.highlightLane(l, true);
        await this.executeUnitAbilities(sideObj, oppObj, l, sideKey, 'turn_end');
        if (hasTurnEnd) this.highlightLane(l, false);
      }
    }
  },

  /* =====================================================================
     FLUXO COMPLETO DE TURNO & COMBATE SIMULTÂNEO FIEL AOS VÍDEOS!
     ===================================================================== */
  async onFightPressed() {
    if (this.busy || this.turnOwner !== 'player' || this.phase !== 'play') return;
    if (this.pendingChoice && this.pendingChoice.kind === 'ability_target') return;

    this.cancelPendingStates();
    this.expireTurnCostModifiers(this.player); // Official duration: 1 turn expires when player ends their play phase!
    this.busy = true;
    this.phase = 'attack';
    this.handHidden = true; // Unplayed cards slide down during combat & opponent turn!
    AudioEngine.play('tap');
    this.renderBattle();

    await this.executeCombatPhase(this.player, this.enemy, 'player');
    if (this.checkMatchEnd()) { this.busy = false; return; }

    await this.runTurnEndAbilities(this.player, this.enemy, 'player');
    if (this.checkMatchEnd()) { this.busy = false; return; }

    // Decrement Turn Counter on Timed / Survive Levels!
    if (this.turnsRemaining !== null) {
      this.turnsRemaining = Math.max(0, this.turnsRemaining - 1);
      this.renderBattle();
      if (this.context.gameMode === 'survive' && this.turnsRemaining <= 0) {
        this.handleVictory();
        this.busy = false;
        return;
      }
      if (this.context.gameMode === 'timed' && this.turnsRemaining <= 0 && this.enemy.hp > 0) {
        this.offerContinueOrDefeat('turns');
        this.busy = false;
        return;
      }
    }

    // OPPONENT TURN
    this.turnOwner = 'enemy';
    this.phase = 'play';
    this.renderBattle();
    if (window.BattleVFX) await BattleVFX.playTurnBanner('enemy');

    await this.runEnemyTurn();
    if (this.checkMatchEnd()) { this.busy = false; return; }

    // NEXT PLAYER TURN
    this.turnOwner = 'player';
    this.turnCount += 1;
    this.phase = 'play';
    this.recallUsedThisTurn = false;
    this.pvpTimerSec = 45;

    if (window.BattleVFX) await BattleVFX.playTurnBanner('player');
    this.handHidden = false;
    await this.startTurnUpkeep(this.player, 'player');
    if (this.checkMatchEnd()) { this.busy = false; return; }

    this.busy = false;
    this.renderBattle();
    this.checkStoryDialogue(this.turnCount);
  },

  async startTurnUpkeep(sideObj, sideKey) {
    const oppObj = sideKey === 'player' ? this.enemy : this.player;
    sideObj.ap = sideObj.baseAp || 2; // Resets cleanly to baseAp (does not overflow)
    this.drawUpToFive(sideObj);       // Refills hand up to 5 cards!
    this.renderBattle();

    // Official Trainer Poison DoT (Venom Spore, Purple Tree, Thorns, Corrosive Poisoning, etc.)
    if (sideObj.poison > 0) {
      const pDmg = sideObj.poison;
      AudioEngine.play('poison');
      if (window.BattleVFX) await BattleVFX.playPoisonVFX(null, null, sideKey, null, 'Poison', pDmg, true);
      sideObj.hp = Math.max(0, sideObj.hp - pDmg);
      this.renderBattle();
      await this.sleep(220);
      if (sideObj.hp <= 0) return;
    }

    for (let l = 0; l < 3; l++) {
      const u = sideObj.lanes[l];
      if (!u) continue;
      u.tempUnblockable = false;
      if (u.poison > 0) {
        AudioEngine.play('poison');
        if (window.BattleVFX) await BattleVFX.playPoisonVFX(null, null, sideKey, l, 'Poison', u.poison, true);
        u.def -= u.poison;
        await this.sleep(150);
      }
    }
    this.cleanupDeadUnits();

    for (let l = 0; l < 3; l++) {
      if (sideObj.lanes[l] && sideObj.lanes[l].def > 0) {
        await this.executeUnitAbilities(sideObj, oppObj, l, sideKey, 'turn_start');
      }
    }

    this.cleanupDeadUnits();
    this.renderBattle();
  },

  async executeCombatPhase(attackerSide, defenderSide, attackerKey) {
    const defenderKey = attackerKey === 'player' ? 'enemy' : 'player';
    const directStrikeLanes = [];

    // PHASE 1: Monster-vs-Monster Blocked Clashes (Left -> Center -> Right)
    for (let l = 0; l < 3; l++) {
      let atkUnit = attackerSide.lanes[l];
      if (!atkUnit) continue;

      if (this.hasPassive(atkUnit, 'FORTIFICATION') || atkUnit.isPortalStructure) continue;

      if (atkUnit.sleepTurns > 0) {
        atkUnit.sleepTurns -= 1;
        this.renderBattle();
        await this.sleep(160);
        continue;
      }
      if (atkUnit.slowTurns > 0) {
        atkUnit.slowTurns -= 1;
        this.renderBattle();
        await this.sleep(160);
        continue;
      }

      this.highlightLane(l, true);
      const hadBlockerBeforeOnAttack = !!(defenderSide.lanes[l] && defenderSide.lanes[l].def > 0);
      await this.executeUnitAbilities(attackerSide, defenderSide, l, attackerKey, 'on_attack');
      atkUnit = attackerSide.lanes[l];
      if (!atkUnit || atkUnit.def <= 0) {
        this.highlightLane(l, false);
        if (defenderSide.hp <= 0 || attackerSide.hp <= 0) return;
        continue;
      }

      const defUnit = defenderSide.lanes[l];
      const isUnblockable = atkUnit.tempUnblockable ||
        this.hasPassive(atkUnit, 'PERMANENTUNBLOCKABLE') ||
        this.hasPassive(atkUnit, 'UNBLOCKABLE') ||
        this.hasPassive(atkUnit, 'MASSUNBLOCKABLE') ||
        (this.hasPassive(atkUnit, 'FLIGHT') && defUnit && !this.hasPassive(defUnit, 'FLIGHT'));

      // Official Combat Rule: If an on_attack ability (e.g. Nature Strike vs Water) destroyed the lane blocker,
      // that lane's combat is resolved — it does NOT grant an extra free direct hit to the enemy Trainer!
      if (hadBlockerBeforeOnAttack && !defUnit && !isUnblockable) {
        this.highlightLane(l, false);
        await this.sleep(160);
        continue;
      }

      if (!defUnit || isUnblockable) {
        this.highlightLane(l, false);
        directStrikeLanes.push(l);
        continue;
      }

      // Blocked Monster-vs-Monster Clash!
      const modAtk = getElementalModifier(atkUnit, defUnit); // +4 if atk beats def, -4 if atk weak to def
      const modDef = getElementalModifier(defUnit, atkUnit); // +4 if def beats atk, -4 if def weak to atk

      const atkMult = this.hasPassive(atkUnit, 'MACHINEGUNPLUS') ? 3 : (this.hasPassive(atkUnit, 'MACHINEGUN') ? 2 : 1);
      const effAtk = Math.max(0, atkUnit.atk * atkMult);

      const defReinforced = this.getPassiveAbility(defUnit, 'REINFORCED');
      const atkReinforced = this.getPassiveAbility(atkUnit, 'REINFORCED');
      const defShield = defReinforced ? (defReinforced.shield || 3) : 0;
      const atkShield = atkReinforced ? (atkReinforced.shield || 3) : 0;

      const dmgToDef = (effAtk === 0 || defShield >= 99) ? 0 : Math.max(0, effAtk + modAtk - defShield);
      const defCanCounter = !this.hasPassive(defUnit, 'FORTIFICATION') && !defUnit.isPortalStructure && !(defUnit.sleepTurns > 0) && defUnit.atk > 0;
      const dmgToAtk = (!defCanCounter || atkShield >= 99) ? 0 : Math.max(0, defUnit.atk + modDef - atkShield);

      const calloutOnDef = modAtk > 0 ? 'WEAK!' : (modAtk < 0 ? 'STRONG!' : '');
      const calloutOnAtk = modDef > 0 ? 'WEAK!' : (modDef < 0 ? 'STRONG!' : '');

      const atkHasSniper = this.hasPassive(atkUnit, 'SNIPER');
      const defHasSniper = this.hasPassive(defUnit, 'SNIPER') && defCanCounter;
      const defBeforeHit = defUnit.def;
      let defBlockedByShell = false;
      let atkBlockedByShell = false;

      if (atkHasSniper && !defHasSniper) {
        // Attacker First Strike!
        AudioEngine.play('sharpshoot');
        if (window.BattleVFX) {
          await BattleVFX.playAttackSequence({
            attackerKey, defenderKey, laneIdx: l, atkUnit, defUnit,
            isDirectTrainer: false, modAtk, isSharpshoot: true,
            cumulativeDmg: defUnit.shellShield ? 0 : dmgToDef, callout: calloutOnDef
          });
        }
        if (defUnit.shellShield && dmgToDef > 0) {
          defUnit.shellShield = false;
          defBlockedByShell = true;
        } else {
          defUnit.def -= dmgToDef;
          this.triggerUnitAnim(defenderKey, l, 'hit-shake');
        }
        this.renderBattle();

        if (defUnit.def > 0 && defCanCounter) {
          await this.sleep(150);
          AudioEngine.play('attack');
          if (window.BattleVFX) {
            await BattleVFX.playAttackSequence({
              attackerKey: defenderKey, defenderKey: attackerKey, laneIdx: l,
              atkUnit: defUnit, defUnit: atkUnit, isDirectTrainer: false,
              modAtk: modDef, cumulativeDmg: atkUnit.shellShield ? 0 : dmgToAtk, callout: calloutOnAtk
            });
          }
          if (atkUnit.shellShield && dmgToAtk > 0) {
            atkUnit.shellShield = false;
            atkBlockedByShell = true;
          } else {
            atkUnit.def -= dmgToAtk;
            this.triggerUnitAnim(attackerKey, l, 'hit-shake');
          }
        }
      } else if (defHasSniper && !atkHasSniper) {
        // Defender Pre-emptive Sniper Strike! (Verified in Video #4 vs GREGOLD!)
        AudioEngine.play('sharpshoot');
        if (window.BattleVFX) {
          await BattleVFX.playAttackSequence({
            attackerKey: defenderKey, defenderKey: attackerKey, laneIdx: l,
            atkUnit: defUnit, defUnit: atkUnit, isDirectTrainer: false,
            modAtk: modDef, isSharpshoot: true,
            cumulativeDmg: atkUnit.shellShield ? 0 : dmgToAtk, callout: calloutOnAtk
          });
        }
        if (atkUnit.shellShield && dmgToAtk > 0) {
          atkUnit.shellShield = false;
          atkBlockedByShell = true;
        } else {
          atkUnit.def -= dmgToAtk;
          this.triggerUnitAnim(attackerKey, l, 'hit-shake');
        }
        this.renderBattle();

        if (atkUnit.def > 0) {
          await this.sleep(150);
          AudioEngine.play('attack');
          if (window.BattleVFX) {
            await BattleVFX.playAttackSequence({
              attackerKey, defenderKey, laneIdx: l, atkUnit, defUnit,
              isDirectTrainer: false, modAtk,
              cumulativeDmg: defUnit.shellShield ? 0 : dmgToDef, callout: calloutOnDef
            });
          }
          if (defUnit.shellShield && dmgToDef > 0) {
            defUnit.shellShield = false;
            defBlockedByShell = true;
          } else {
            defUnit.def -= dmgToDef;
            this.triggerUnitAnim(defenderKey, l, 'hit-shake');
          }
        }
      } else {
        // Standard SIMULTANEOUS Clash! Both monsters strike each other at the exact same moment!
        if (modAtk > 0 || modDef > 0) AudioEngine.play('superEffective');
        else AudioEngine.play('attack');

        const shownDefDmg = defUnit.shellShield ? 0 : dmgToDef;
        const shownAtkDmg = atkUnit.shellShield ? 0 : dmgToAtk;

        if (window.BattleVFX && !BattleVFX.isHeadless()) {
          const pU = attackerKey === 'player' ? atkUnit : defUnit;
          const eU = attackerKey === 'player' ? defUnit : atkUnit;
          const dEnemy = attackerKey === 'player' ? shownDefDmg : shownAtkDmg;
          const dPlayer = attackerKey === 'player' ? shownAtkDmg : shownDefDmg;
          const cEnemy = attackerKey === 'player' ? calloutOnDef : calloutOnAtk;
          const cPlayer = attackerKey === 'player' ? calloutOnAtk : calloutOnDef;
          await BattleVFX.playSimultaneousClashVFX(l, pU, eU, dEnemy, dPlayer, cEnemy, cPlayer);
        }

        if (defUnit.shellShield && dmgToDef > 0) {
          defUnit.shellShield = false;
          defBlockedByShell = true;
        } else {
          defUnit.def -= dmgToDef;
        }
        if (atkUnit.shellShield && dmgToAtk > 0) {
          atkUnit.shellShield = false;
          atkBlockedByShell = true;
        } else if (defCanCounter) {
          atkUnit.def -= dmgToAtk;
        }
      }

      // Savage (BRUTALITY) Excess Trample Damage to Enemy Trainer!
      if (this.hasPassive(atkUnit, 'BRUTALITY') && !defBlockedByShell && dmgToDef > defBeforeHit) {
        const pierce = dmgToDef - defBeforeHit;
        if (window.BattleVFX) await BattleVFX.playSavagePierceVFX(attackerKey, defenderKey, l, 'Savage', pierce);
        defenderSide.hp = Math.max(0, defenderSide.hp - pierce);
        if (this.hasPassive(atkUnit, 'LEECH')) {
          attackerSide.hp = Math.min(attackerSide.maxHp, attackerSide.hp + pierce);
        }
      }

      // Seven Lives (DAMAGETAKEN)
      const defSeven = this.getPassiveAbility(defUnit, 'DAMAGETAKEN');
      if (defUnit.def > 0 && !defBlockedByShell && dmgToDef > 0 && defSeven) {
        const rec = Math.abs(defSeven.healMod || 5);
        defUnit.def = Math.min(defUnit.maxDef, defUnit.def + rec);
      }
      const atkSeven = this.getPassiveAbility(atkUnit, 'DAMAGETAKEN');
      if (atkUnit.def > 0 && !atkBlockedByShell && dmgToAtk > 0 && atkSeven) {
        const rec = Math.abs(atkSeven.healMod || 5);
        atkUnit.def = Math.min(atkUnit.maxDef, atkUnit.def + rec);
      }

      this.cleanupDeadUnits();
      this.renderBattle();
      this.highlightLane(l, false);
      await this.sleep(220);
      if (defenderSide.hp <= 0 || attackerSide.hp <= 0) return;
    }

    // PHASE 2: Unblocked / Dive Direct Hits on Enemy Trainer (Accumulating Starburst Sum like -14 -> -43 -> -55!)
    let cumulativeDirect = 0;
    for (const l of directStrikeLanes) {
      const atkUnit = attackerSide.lanes[l];
      if (!atkUnit || atkUnit.def <= 0) continue;
      const atkMult = this.hasPassive(atkUnit, 'MACHINEGUNPLUS') ? 3 : (this.hasPassive(atkUnit, 'MACHINEGUN') ? 2 : 1);
      const effAtk = Math.max(0, atkUnit.atk * atkMult);
      if (effAtk <= 0) continue;

      this.highlightLane(l, true);
      cumulativeDirect += effAtk;
      AudioEngine.play('attack');

      if (window.BattleVFX) {
        await BattleVFX.playAttackSequence({
          attackerKey, defenderKey, laneIdx: l, atkUnit, defUnit: null,
          isDirectTrainer: true, modAtk: 0, cumulativeDmg: cumulativeDirect
        });
      }

      defenderSide.hp = Math.max(0, defenderSide.hp - effAtk);
      if (this.hasPassive(atkUnit, 'LEECH')) {
        attackerSide.hp = Math.min(attackerSide.maxHp, attackerSide.hp + effAtk);
      }

      this.renderBattle();
      this.highlightLane(l, false);
      await this.sleep(180);
      if (defenderSide.hp <= 0) break;
    }

    if (attackerKey === 'player' && cumulativeDirect >= 30) {
      this.showSpeechBubble('player', 'NICE!');
    }
  },

  cleanupDeadUnits() {
    for (let l = 0; l < 3; l++) {
      const pu = this.player.lanes[l];
      if (pu && pu.def <= 0) {
        AudioEngine.play('destroy');
        if (window.BattleVFX) BattleVFX.playSmokePuff('player', l, false);
        this.player.lanes[l] = null;
        this.returnMonsterToDeck(this.player, pu);
      }
      const eu = this.enemy.lanes[l];
      if (eu && eu.def <= 0) {
        AudioEngine.play('destroy');
        if (window.BattleVFX) BattleVFX.playSmokePuff('enemy', l, false);
        this.enemy.lanes[l] = null;
        this.returnMonsterToDeck(this.enemy, eu);
      }
    }
  },

  /* =====================================================================
     IA TÁTICA DO OPONENTE (USA MONSTROS + PEDRAS DUPLAS/ARCO-ÍRIS REAIS!)
     ===================================================================== */
  async runEnemyTurn() {
    await this.startTurnUpkeep(this.enemy, 'enemy');
    if (this.checkMatchEnd()) return;

    if (this.mode === 'raid' && this.context.corruptionDmg) {
      const cdmg = this.context.corruptionDmg;
      AudioEngine.play('poison');
      for (let l = 0; l < 3; l++) {
        if (this.player.lanes[l]) {
          this.player.lanes[l].def -= cdmg;
          if (window.BattleVFX) BattleVFX.spawnComicDamageSplat('player', l, cdmg, '', false);
        }
      }
      this.cleanupDeadUnits();
      this.renderBattle();
      await this.sleep(260);
    }

    let safety = 0;
    while (safety < 8) {
      safety++;
      const move = this.pickBestEnemyAction();
      if (!move) break;

      if (move.kind === 'summon') {
        await this.playSummonMonster(this.enemy, this.player, move.handIdx, move.laneIdx, 'enemy');
      } else if (move.kind === 'evolve') {
        await this.playEvoStone(this.enemy, this.player, move.handIdx, move.laneIdx, 'enemy');
      } else if (move.kind === 'global_util') {
        await this.playGlobalUtility(this.enemy, this.player, move.handIdx, 'enemy');
      } else if (move.kind === 'target_util') {
        await this.playTargetedUtility(this.enemy, this.player, move.handIdx, move.laneIdx, 'enemy');
      }
      await this.sleep(300);
      if (this.checkMatchEnd()) return;
    }

    this.expireTurnCostModifiers(this.enemy); // Official duration: 1 turn expires when enemy ends its play phase!
    this.phase = 'attack';
    this.renderBattle();
    await this.sleep(200);
    await this.executeCombatPhase(this.enemy, this.player, 'enemy');
    if (this.checkMatchEnd()) return;
    await this.runTurnEndAbilities(this.enemy, this.player, 'enemy');
  },

  pickBestEnemyAction() {
    const hand = this.enemy.hand;

    // 1. Evolve an existing monster on board if compatible stone in hand!
    for (let i = 0; i < hand.length; i++) {
      const d = CARD_MAP[hand[i].id];
      if (d && d.type === 'evo' && this.getHandCardAp(hand[i], this.enemy) <= this.enemy.ap) {
        for (let l = 0; l < 3; l++) {
          const u = this.enemy.lanes[l];
          const maxStIdx = u && CARD_MAP[u.cardId] ? Math.max(0, CARD_MAP[u.cardId].stages.length - 1) : 0;
          if (u && u.stageIndex < maxStIdx && GameState.isStoneCompatibleWithMonster(d, u)) {
            return { kind: 'evolve', handIdx: i, laneIdx: l };
          }
        }
      }
    }

    // 2. Block player's occupied lanes with best elemental counter
    for (let l = 0; l < 3; l++) {
      const pU = this.player.lanes[l];
      const eU = this.enemy.lanes[l];
      if (pU && !eU) {
        let bestIdx = -1, bestScore = -999;
        hand.forEach((h, idx) => {
          const d = CARD_MAP[h.id];
          if (d && d.type === 'monster' && this.getHandCardAp(h, this.enemy) <= this.enemy.ap) {
            const mod = getElementalModifier(d, pU);
            const st = getMonsterStageStats(d, h.evolvedStageIndex || 0, h.rarity, !!h.isHidden);
            const score = mod * 4 + st.atk + st.def;
            if (score > bestScore) { bestScore = score; bestIdx = idx; }
          }
        });
        if (bestIdx !== -1) return { kind: 'summon', handIdx: bestIdx, laneIdx: l };
      }
    }

    // 3. Summon on any empty lane
    const emptyLane = [0, 1, 2].find(l => this.enemy.lanes[l] === null);
    if (emptyLane !== undefined) {
      const mIdx = hand.findIndex(h => CARD_MAP[h.id]?.type === 'monster' && this.getHandCardAp(h, this.enemy) <= this.enemy.ap);
      if (mIdx !== -1) return { kind: 'summon', handIdx: mIdx, laneIdx: emptyLane };
    }

    // 4. Play Keystone / Utility card
    for (let i = 0; i < hand.length; i++) {
      const d = CARD_MAP[hand[i].id];
      if (!d || d.type === 'monster' || d.type === 'evo' || this.getHandCardAp(hand[i], this.enemy) > this.enemy.ap) continue;
      if (this.isGlobalActionCard(d)) return { kind: 'global_util', handIdx: i };
      const valid = this.getValidTargetsForActionCard(this.enemy, this.player, 'enemy', d);
      if (valid.length > 0) return { kind: 'target_util', handIdx: i, laneIdx: valid[0].laneIdx };
    }
    return null;
  },

  /* =====================================================================
     ESTRELAS AO VIVO, CONTINUE BOOSTER, VITÓRIA COM SCORE & DERROTA
     ===================================================================== */
  getLiveStarCount() {
    if (!this.player) return 3;
    const hpRatio = this.player.hp / Math.max(1, this.player.maxHp);
    if (this.context && this.context.gameMode === 'timed' && this.context.maxTurns) {
      if (hpRatio >= 0.75) return 3;
      if (hpRatio >= 0.35) return 2;
      return 1;
    }
    if (hpRatio >= 0.75 && this.turnCount <= 6) return 3;
    if (hpRatio >= 0.35 && this.turnCount <= 10) return 2;
    return 1;
  },

  offerContinueOrDefeat(reason = 'hp') {
    const isTurns = reason === 'turns';
    const cost = this.freeBoosterUsed ? 150 : 0;
    const msg = isTurns ? MB_I18N.t('out_of_turns') : MB_I18N.t('out_of_lives');
    const bonusDesc = isTurns ? '+2 Turnos Extras' : '+25 ❤️ HP';

    UI.openModal(`
      <div style="text-align:center; display:flex; flex-direction:column; gap:12px;">
        <h3 style="color:#ffd54f; font-size:16px;">${msg}</h3>
        <div style="font-size:12.5px; color:#dbe6ff;">Booster de Continuação: <b style="color:#00e676;">${bonusDesc}</b> (${cost === 0 ? 'GRÁTIS!' : cost + ' Ouro'})</div>
        <button class="btn-gold" style="padding:12px; font-size:14px;" onclick="Battle.acceptContinueBooster('${reason}')">
          ✨ ${MB_I18N.t('keep_playing')} ${cost > 0 ? `(🪙 ${cost})` : '(GRÁTIS)'}
        </button>
        <button class="btn-primary" style="background:rgba(255,255,255,0.14); color:#fff;" onclick="UI.closeModal(); Battle.handleDefeat()">
          ${MB_I18N.t('finish_btn')}
        </button>
      </div>
    `);
  },

  acceptContinueBooster(reason) {
    const cost = this.freeBoosterUsed ? 150 : 0;
    if (cost > 0 && GameState.data.gold < cost) {
      UI.toast('⚠️ Ouro insuficiente!');
      return;
    }
    if (cost > 0) {
      GameState.data.gold -= cost;
      GameState.save();
    } else {
      this.freeBoosterUsed = true;
    }
    UI.closeModal();
    AudioEngine.play('heal');
    if (reason === 'turns') {
      this.turnsRemaining = (this.turnsRemaining || 0) + 2;
    } else {
      this.player.hp = Math.min(this.player.maxHp, 25);
    }
    this.active = true;
    this.turnOwner = 'player';
    this.phase = 'play';
    this.handHidden = false;
    this.drawUpToFive(this.player);
    this.player.ap = this.player.baseAp;
    this.renderBattle();
  },

  checkMatchEnd() {
    if (!this.active) return true;
    if (this.enemy.hp <= 0) {
      this.handleVictory();
      return true;
    }
    if (this.player.hp <= 0) {
      if (this.mode === 'campaign' && window.BattleVFX && !BattleVFX.isHeadless() && !this.freeBoosterUsed) {
        this.offerContinueOrDefeat('hp');
        return true;
      }
      this.handleDefeat();
      return true;
    }
    return false;
  },

  handleVictory() {
    this.active = false;
    this.stopPvpTimer();
    AudioEngine.play('victory');
    GameState.data.questStats.wins = (GameState.data.questStats.wins || 0) + 1;

    const stars = this.getLiveStarCount();
    const turnPts = Math.max(600, 2600 - (this.turnCount - 1) * 220);
    const deckPts = this.player.deck.length * 180;
    const hpPts = Math.round((this.player.hp / Math.max(1, this.player.maxHp)) * 12000);
    const totalScore = turnPts + deckPts + hpPts;

    let rewardLines = '';
    let nextBtnHTML = `<button class="btn-gold" style="width:100%; padding:12px;" onclick="Battle.closeBattleToHub()">OK</button>`;

    if (this.mode === 'campaign') {
      const { diff, levelSku, globalNum, rewards, mapIdx, levelLocalIdx } = this.context;
      const prevStars = GameState.data.stars[diff][levelSku] || 0;
      if (stars > prevStars) GameState.data.stars[diff][levelSku] = stars;

      // Avança o desbloqueio sequencial da Campanha (Fase N -> Fase N+1!)
      const curUnl = (GameState.data.unlockedLevel && GameState.data.unlockedLevel[diff]) || 1;
      let unlockedExtraMsg = '';
      if (globalNum >= curUnl && globalNum < 375) {
        GameState.data.unlockedLevel[diff] = globalNum + 1;
      }
      if (diff === 'normal' && globalNum >= 15 && (GameState.data.unlockedLevel.hard || 0) < 1) {
        GameState.data.unlockedLevel.hard = 1;
        unlockedExtraMsg += `<div style="color:#ffab40; font-weight:900;">🔥 DIFICULDADE DIFÍCIL (HARD) &amp; RAIDS DESBLOQUEADAS!</div>`;
      }
      if (((diff === 'normal' && globalNum >= 45) || (diff === 'hard' && globalNum >= 15)) && (GameState.data.unlockedLevel.expert || 0) < 1) {
        GameState.data.unlockedLevel.expert = 1;
        unlockedExtraMsg += `<div style="color:#ffd54f; font-weight:900;">👑 DIFICULDADE EXPERT DESBLOQUEADA!</div>`;
      }
      if (diff === 'normal' && globalNum === 225) {
        unlockedExtraMsg += `<div style="color:#ce93d8; font-weight:900;">🌀 MUNDO 2 (MAPAS 16–25) DESBLOQUEADO!</div>`;
      }

      const goldWon = rewards.gold || 50;
      const xpWon = rewards.xp || 40;
      const gemsWon = stars === 3 ? 5 : 2;
      GameState.data.gold += goldWon;
      GameState.data.gems += gemsWon;
      const leveledUp = GameState.addXp(xpWon);

      // Recompensas Oficiais de Cartas na 1ª Vitória da Fase!
      if (!GameState.data.firstClearClaimed) GameState.data.firstClearClaimed = {};
      const clearKey = `${diff}_${levelSku}`;
      const droppedNames = [];
      if (!GameState.data.firstClearClaimed[clearKey]) {
        GameState.data.firstClearClaimed[clearKey] = true;
        const dropList = (rewards.cards && rewards.cards.length > 0) ? rewards.cards : [];
        if (dropList.length > 0) {
          dropList.forEach(drop => {
            const res = GameState.grantCardToCollection(drop.id, 1, drop.rarity || 0, false);
            const cDef = CARD_MAP[drop.id];
            if (res && cDef) {
              const nm = cDef.type === 'monster' ? cDef.stages[0].name : MB_I18N.locName(cDef);
              droppedNames.push(`${res.wasLocked ? '🆕 ' : '+1 '}${nm}`);
            }
          });
        } else {
          // Fases sem lista fixa dão 1 carta do deck inimigo na 1ª vitória para a coleção crescer!
          const aiPool = (this.context.aiDeck || []).filter(x => CARD_MAP[x.id]);
          if (aiPool.length) {
            const pick = aiPool[Math.floor(Math.random() * aiPool.length)];
            const res = GameState.grantCardToCollection(pick.id, 1, Math.min(2, pick.rarity || 0), false);
            const cDef = CARD_MAP[pick.id];
            if (res && cDef) {
              const nm = cDef.type === 'monster' ? cDef.stages[0].name : MB_I18N.locName(cDef);
              droppedNames.push(`${res.wasLocked ? '🆕 ' : '+1 '}${nm}`);
            }
          }
        }
      }

      const dropHTML = droppedNames.length
        ? `<div style="color:#69f0ae; font-size:12px; background:rgba(0,230,118,0.12); border:1px solid rgba(0,230,118,0.35); border-radius:8px; padding:6px 8px;">🃏 <b>Cartas Desbloqueadas:</b> ${droppedNames.join(' • ')}</div>`
        : '';

      rewardLines = `
        <div style="font-size:28px; letter-spacing:6px; color:#ffd54f; text-shadow:0 2px 8px #000;">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</div>
        <div style="font-size:15px; font-weight:900; color:#fff;">SCORE: ${totalScore}</div>
        <div style="display:flex; justify-content:center; gap:14px; font-size:11.5px; color:#80d8ff; background:rgba(0,0,0,0.35); padding:6px 10px; border-radius:8px;">
          <span>⏱️ +${turnPts}</span>
          <span>🃏 +${deckPts}</span>
          <span>❤️ +${hpPts}</span>
        </div>
        <div>🪙 <b>+${goldWon} Ouro</b> &nbsp;|&nbsp; 💎 <b>+${gemsWon} Gemas</b> &nbsp;|&nbsp; ⭐ <b>+${xpWon} XP</b></div>
        ${dropHTML}
        ${unlockedExtraMsg}
        ${leveledUp ? `<div style="color:#00e5ff; font-weight:900;">🎉 LEVEL UP! Nível ${GameState.data.level}!</div>` : ''}
      `;

      const mapObj = APK_DB.maps[mapIdx];
      if (mapObj && mapObj.levels[levelLocalIdx + 1]) {
        nextBtnHTML = `
          <div style="display:flex; gap:8px;">
            <button class="btn-primary" style="flex:1; background:rgba(255,255,255,0.14); color:#fff;" onclick="Battle.closeBattleToHub()">🗺️ Mapa</button>
            <button class="btn-gold" style="flex:1;" onclick="UI.closeModal(); Battle.startCampaignLevel(${mapIdx}, ${levelLocalIdx + 1})">⚔️ Fase #${globalNum + 1}</button>
          </div>
        `;
      } else if (APK_DB.maps[mapIdx + 1]) {
        nextBtnHTML = `
          <div style="display:flex; gap:8px;">
            <button class="btn-primary" style="flex:1; background:rgba(255,255,255,0.14); color:#fff;" onclick="Battle.closeBattleToHub()">🗺️ Mapa</button>
            <button class="btn-gold" style="flex:1;" onclick="GameState.data.selectedMapIdx=${mapIdx + 1}; UI.selectedNodeLocalIdx=0; GameState.save(); Battle.closeBattleToHub();">🗺️ Ir ao Mapa #${mapIdx + 2}</button>
          </div>
        `;
      }
    } else if (this.mode === 'dungeon') {
      const { dungeonSku, roundIdx, totalRounds, dungeonObj } = this.context;
      if (roundIdx + 1 < totalRounds) {
        const remHp = this.player.hp;
        UI.openModal(`
          <div style="text-align:center; display:flex; flex-direction:column; gap:12px;">
            <h2 style="color:#00e676;">⚔️ Rodada ${roundIdx + 1}/${totalRounds} Vencida!</h2>
            <p style="font-size:13px;">HP Restante: <b style="color:#69f0ae;">${remHp}/${this.player.maxHp} HP</b></p>
            <button class="btn-gold" onclick="UI.closeModal(); Battle.startDungeon('${dungeonSku}', ${roundIdx + 1}, ${remHp})">🔥 Rodada ${roundIdx + 2}</button>
          </div>
        `);
        return;
      }
      GameState.data.gold += dungeonObj.goldReward;
      GameState.data.gems += dungeonObj.gemReward;
      GameState.data.tokens += dungeonObj.tokenReward;
      GameState.data.dungeonsWon[dungeonSku] = true;
      GameState.addXp(160);
      // Bônus de carta Rara/Hidden ao vencer Masmorra!
      const hidPool = CARD_DB.filter(c => c.type === 'monster' && c.hasHidden);
      const isHidDrop = hidPool.length > 0 && Math.random() < 0.35;
      const dropCard = isHidDrop
        ? hidPool[Math.floor(Math.random() * hidPool.length)]
        : CARD_DB[Math.floor(Math.random() * CARD_DB.length)];
      GameState.grantCardToCollection(dropCard.id, 1, isHidDrop ? (dropCard.hiddenVariant?.baseRarity || 2) : 2, isHidDrop);
      const dName = dropCard.type === 'monster' ? dropCard.stages[0].name : MB_I18N.locName(dropCard);
      rewardLines = `<div style="color:#ffd54f; font-weight:900;">🏆 MASMORRA CONCLUÍDA!</div><div>🪙 +${dungeonObj.goldReward} | 💎 +${dungeonObj.gemReward} | 🔮 +${dungeonObj.tokenReward}</div><div style="color:#69f0ae;">🃏 Carta Bônus: <b>${isHidDrop ? '💠 ' + dName + ' (Hidden)' : dName}</b></div>`;
    } else if (this.mode === 'raid') {
      const r = this.context.raidObj;
      GameState.data.gold += r.goldReward;
      GameState.data.gems += r.gemReward;
      GameState.data.tokens += r.tokenReward;
      GameState.data.raidsWon[r.sku] = true;
      GameState.data.questStats.raidWins = (GameState.data.questStats.raidWins || 0) + 1;
      GameState.addXp(220);
      // Raid Boss garante 1 Carta Champion Hidden Ability!
      const hidPool = CARD_DB.filter(c => c.type === 'monster' && c.hasHidden);
      let raidDropHtml = '';
      if (hidPool.length) {
        const dropCard = hidPool[Math.floor(Math.random() * hidPool.length)];
        GameState.grantCardToCollection(dropCard.id, 1, dropCard.hiddenVariant?.baseRarity || 3, true);
        raidDropHtml = `<div style="color:#84ffff;">💠 Carta Champion Desbloqueada: <b>${dropCard.stages[0].name} (Hidden)</b></div>`;
      }
      rewardLines = `<div style="color:#ce93d8; font-weight:900;">👾 RAID BOSS ABATIDO!</div><div>🪙 +${r.goldReward} | 💎 +${r.gemReward} | 🔮 +${r.tokenReward}</div>${raidDropHtml}`;
    } else if (this.mode === 'pvp') {
      const ptsGain = 35;
      GameState.data.pvpPoints = (GameState.data.pvpPoints || 0) + ptsGain;
      GameState.data.gold += 140;
      GameState.data.gems += 5;
      GameState.data.questStats.pvpWins = (GameState.data.questStats.pvpWins || 0) + 1;
      GameState.addXp(85);
      const rk = GameState.getCurrentRank();
      rewardLines = `<div style="color:#00e5ff; font-weight:900;">🏅 +${ptsGain} Pontos (${MB_I18N.locName(rk)})</div><div>🪙 +140 Ouro | 💎 +5 Gemas</div>`;
    }

    GameState.save();
    UI.openModal(`
      <div style="text-align:center; display:flex; flex-direction:column; gap:12px;">
        <h2 style="font-size:22px; color:#00e5ff; letter-spacing:1px;">🏆 ${MB_I18N.t('victory')}</h2>
        <div style="background:rgba(0, 229, 255, 0.09); border:1.5px solid rgba(0, 229, 255, 0.4); border-radius:12px; padding:12px; font-size:13px; display:flex; flex-direction:column; gap:8px;">
          ${rewardLines}
        </div>
        ${nextBtnHTML}
      </div>
    `);
  },

  handleDefeat() {
    this.active = false;
    this.stopPvpTimer();
    AudioEngine.play('defeat');
    const consolationGold = 30;
    GameState.data.gold += consolationGold;
    GameState.save();

    const retryBtn = this.mode === 'campaign'
      ? `<button class="btn-gold" style="flex:1;" onclick="UI.closeModal(); Battle.startCampaignLevel(${this.context.mapIdx}, ${this.context.levelLocalIdx})">🔄 RETRY</button>`
      : '';

    UI.openModal(`
      <div style="text-align:center; display:flex; flex-direction:column; gap:12px;">
        <h2 style="font-size:22px; color:#ff5252;">💔 ${MB_I18N.t('defeat')}</h2>
        <div style="font-size:14px; font-weight:900; color:#b0bec5;">SCORE: 0</div>
        <div style="background:rgba(255,255,255,0.06); padding:9px; border-radius:10px; font-size:12px;">
          🪙 Consolação: <b style="color:#ffca28;">+${consolationGold} Ouro</b>
        </div>
        <div style="display:flex; gap:8px;">
          <button class="btn-primary" style="flex:1;" onclick="Battle.closeBattleToHub()">🗺️ Mapa</button>
          ${retryBtn}
        </div>
      </div>
    `);
  },

  confirmRetreat() {
    if (!this.active) return;
    UI.openModal(`
      <div style="text-align:center; display:flex; flex-direction:column; gap:12px;">
        <h3>🏳️ ${MB_I18N.t('defeat_surrender')}?</h3>
        <p style="font-size:12px; color:#b0bec5;">Deseja encerrar ou reiniciar esta batalha?</p>
        <div style="display:flex; gap:8px;">
          <button class="btn-primary" style="flex:1; background:rgba(255,255,255,0.12); color:#fff;" onclick="UI.closeModal()">Cancelar</button>
          ${this.mode === 'campaign' ? `<button class="btn-gold" style="flex:1;" onclick="UI.closeModal(); Battle.startCampaignLevel(${this.context.mapIdx}, ${this.context.levelLocalIdx})">🔄 Reiniciar</button>` : ''}
          <button class="btn-danger" style="flex:1;" onclick="Battle.closeBattleToHub()">Sair</button>
        </div>
      </div>
    `);
  },

  closeBattleToHub() {
    this.active = false;
    this.busy = false;
    this.stopPvpTimer();
    this.cancelPendingStates();
    UI.closeModal();
    const scr = document.getElementById('battle-screen');
    if (scr) scr.classList.remove('active');
    UI.refreshAll();
  },

  /* =====================================================================
     RENDERIZAÇÃO FIEL AOS 3 VÍDEOS (PEDESTAIS LIMPOS, 20 BARRAS DE DECK, ANÉIS!)
     ===================================================================== */
  highlightLane(laneIdx, active) {
    const col = document.getElementById(`b-lane-col-${laneIdx}`);
    if (col) col.classList.toggle('combat-active', active);
  },

  triggerUnitAnim(sideKey, laneIdx, animClass) {
    const el = document.getElementById(`unit-${sideKey}-${laneIdx}`);
    if (!el) return;
    el.classList.remove(animClass);
    void el.offsetWidth;
    el.classList.add(animClass);
  },

  spawnFloatText(sideKey, laneIdx, text, color = '#ffffff') {
    const slot = document.getElementById(`slot-${sideKey}-${laneIdx}`);
    if (!slot || !document.createElement) return;
    const div = document.createElement('div');
    div.className = 'float-text';
    div.style.color = color;
    div.textContent = text;
    slot.appendChild(div);
    setTimeout(() => { if (div && div.remove) div.remove(); }, 1050);
  },

  renderUnitShieldBadgeHTML(unit) {
    const els = unit.elements || [unit.element];
    const el1 = ELEMENTS[els[0]] || ELEMENTS.fire;
    const el2 = els[1] ? ELEMENTS[els[1]] : null;

    const abs = Array.isArray(unit.abilities) ? unit.abilities : (unit.ability ? [unit.ability] : []);
    const primaryAb = abs[0] || null;
    const secondAb = abs[1] || null;

    const bgStyle = el2
      ? `background: linear-gradient(135deg, ${el1.color} 0%, ${el1.color} 49%, ${el2.color} 51%, ${el2.color} 100%);`
      : `background: radial-gradient(circle at 35% 30%, ${el1.color}, #101828);`;

    const mainIcon = primaryAb ? (primaryAb.icon || el1.icon) : el1.icon;
    const secondDot = secondAb ? `<span class="dual-ab-pip" title="${secondAb.name}">${secondAb.icon || '✨'}</span>` : '';

    return `
      <div class="mb-ability-shield" style="${bgStyle}" title="${formatAbilityText(abs)}"
           onclick="event.stopPropagation(); AudioEngine.play('zoom'); UI.openCardInspector('${unit.cardId}', ${unit.rarity}, ${unit.stageIndex}, ${!!unit.isHidden})">
        <span>${mainIcon}</span>
        ${secondDot}
      </div>
    `;
  },

  renderFieldUnitHTML(unit, sideKey, laneIdx, isTargetRing = false) {
    const el = ELEMENTS[unit.element] || ELEMENTS.fire;
    const imgSrc = `midia/${unit.cardId}_s${unit.stageIndex + 1}.png`;
    const canQuickDrag = sideKey === 'player' && this.turnOwner === 'player' && this.phase === 'play' && this.hasPassive(unit, 'FAST');
    const reinforcedAb = this.getPassiveAbility(unit, 'REINFORCED');

    // Authentic floating status visuals from the videos!
    let floatingEffects = '';
    if (unit.sleepTurns > 0) {
      floatingEffects += `<div class="unit-zzz-float"><span>z</span><span>Z</span><span>Z</span></div>`;
    }
    if (unit.poison > 0) {
      floatingEffects += `<div class="unit-poison-bubbles">☠️-${unit.poison}</div>`;
    }
    if (unit.shellShield || reinforcedAb) {
      const shTxt = unit.shellShield ? '🛡️' : `🛡️${reinforcedAb.shield >= 99 ? '∞' : reinforcedAb.shield}`;
      floatingEffects += `<div class="unit-shield-tag">${shTxt}</div>`;
    }
    if (canQuickDrag) {
      floatingEffects += `<div class="unit-quick-tag" title="Quick: Arraste para mover de pedestal (0 AP)">💨</div>`;
    }

    const portalVortexHTML = unit.fromPortal
      ? `<div class="portal-backdrop-vortex" style="--portal-col:${el.color};"></div>`
      : '';

    const targetRingHTML = isTargetRing
      ? `<div class="pedestal-target-ring"></div>`
      : '';

    const zeroAtkBan = (unit.atk === 0 && !unit.isPortalStructure)
      ? `<span class="disarm-ban-ico">🚫</span>`
      : '';

    const pedestalSVG = UI.getPedestalSVG(sideKey === 'enemy', isTargetRing ? '#ffffff' : null);

    return `
      <div class="field-unit ${unit.justEvolved ? 'evolving-glow' : ''} ${this.quickMoveFromLane === laneIdx && sideKey === 'player' ? 'quick-selected' : ''}"
           id="unit-${sideKey}-${laneIdx}"
           ${canQuickDrag ? `draggable="true" ondragstart="Battle.onUnitDragStart(event, '${sideKey}', ${laneIdx})"` : ''}>
        ${portalVortexHTML}
        <div class="field-unit-pedestal">${pedestalSVG}</div>
        <div class="unit-art">
          ${unit.isHidden ? `<div class="champion-hex-badge" style="width:20px;height:20px;top:0;left:6px;right:auto;" title="Hidden Ability (Champion)">${UI.getChampionGemSVG()}</div>` : ''}
          <img class="real-card-img" src="${imgSrc}" alt="${unit.name}" decoding="async" />
          ${floatingEffects}
          ${targetRingHTML}
        </div>
        <div class="unit-inspect-dot" title="Ver detalhes e evoluções"
             onclick="event.stopPropagation(); AudioEngine.play('zoom'); UI.openCardInspector('${unit.cardId}', ${unit.rarity}, ${unit.stageIndex}, ${!!unit.isHidden})">ⓘ</div>
        <div class="pedestal-front-stats">
          <div class="mb-stat-num stat-left-sword">
            <span class="ico-sword">🗡️</span>
            <span>${unit.atk}</span>
            ${zeroAtkBan}
          </div>
          ${this.renderUnitShieldBadgeHTML(unit)}
          <div class="mb-stat-num stat-right-heart">
            <span>${unit.def}</span>
            <span class="ico-heart">❤️</span>
          </div>
        </div>
      </div>
    `;
  },

  renderBattle() {
    if (!this.player || !this.enemy) return;

    const eEl = ELEMENTS[this.context.enemyElement] || ELEMENTS.fire;
    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    const setW = (id, pct) => { const el = document.getElementById(id); if (el) el.style.width = `${Math.max(0, Math.min(100, pct))}%`; };

    // Low HP danger screen vignette (like Video #67 at 8 HP!)
    const bScreen = document.getElementById('battle-screen');
    if (bScreen) {
      bScreen.classList.toggle('low-hp-danger', this.player.hp > 0 && this.player.hp <= Math.max(12, this.player.maxHp * 0.18));
    }

    // Portrait HUDs
    setTxt('b-enemy-avatar', this.mode === 'raid' ? '👾' : eEl.icon);
    setTxt('b-enemy-name', this.context.enemyName);
    setTxt('b-enemy-hp-txt', `${this.enemy.hp}/${this.enemy.maxHp} HP`);
    setW('b-enemy-hp-bar', (this.enemy.hp / this.enemy.maxHp) * 100);
    setTxt('b-enemy-hand', this.enemy.hand.length);
    setTxt('b-enemy-deck', this.enemy.deck.length);

    setTxt('b-player-title', GameState.data.playerName || 'PLAYER');
    setTxt('b-player-hp-txt', `${this.player.hp}/${this.player.maxHp} HP`);
    setW('b-player-hp-bar', (this.player.hp / this.player.maxHp) * 100);
    setTxt('b-player-deck', this.player.deck.length);

    // Authentic Landscape Left-Column HUD (Enemy & Player HP + Draining Red Bar + AP Capsule)
    setTxt('b-land-enemy-name', (this.context.enemyShortName || 'ENEMY').toUpperCase());
    setTxt('b-land-enemy-hp', this.enemy.hp);
    setTxt('b-land-enemy-ap', `${this.enemy.ap}/${this.enemy.baseAp}`);
    setW('b-land-enemy-hp-fill', (this.enemy.hp / Math.max(1, this.enemy.maxHp)) * 100);

    setTxt('b-land-player-name', (GameState.data.playerName || 'PLAYER').toUpperCase());
    setTxt('b-land-player-hp', this.player.hp);
    setTxt('b-land-player-ap', `${this.player.ap}/${this.player.baseAp}`);
    setW('b-land-player-hp-fill', (this.player.hp / Math.max(1, this.player.maxHp)) * 100);

    // Live Trainer Poison Badges (Landscape & Portrait HUDs)
    const updateTrainerPoisonUI = (sideObj, landBadgeId, portBadgeId, cardId) => {
      const pVal = sideObj.poison || 0;
      const landEl = document.getElementById(landBadgeId);
      if (landEl) {
        landEl.style.display = pVal > 0 ? 'inline-flex' : 'none';
        landEl.textContent = pVal > 0 ? `☠️ -${pVal}/t` : '';
      }
      const portEl = document.getElementById(portBadgeId);
      if (portEl) {
        portEl.style.display = pVal > 0 ? 'inline-flex' : 'none';
        portEl.textContent = pVal > 0 ? `☠️ -${pVal}` : '';
      }
      const cardEl = document.getElementById(cardId);
      if (cardEl) cardEl.classList.toggle('trainer-poisoned', pVal > 0);
    };
    updateTrainerPoisonUI(this.enemy, 'b-land-enemy-poison', 'b-enemy-poison-tag', 'land-enemy-card');
    updateTrainerPoisonUI(this.player, 'b-land-player-poison', 'b-player-poison-tag', 'land-player-card');

    // Top-Left Campaign Boosters visibility & opacity
    const boostWrap = document.getElementById('b-top-left-boosters');
    if (boostWrap) {
      boostWrap.style.display = this.mode === 'pvp' ? 'none' : 'flex';
      boostWrap.classList.toggle('boosters-dim', this.turnOwner !== 'player' || this.busy);
    }

    // Top-Right Live 3 Stars (Campaign)
    const starsBox = document.getElementById('b-live-stars');
    if (starsBox) {
      if (this.mode === 'campaign') {
        const sc = this.getLiveStarCount();
        starsBox.style.display = 'flex';
        starsBox.innerHTML = [1, 2, 3].map(i => `<span class="live-star ${i <= sc ? 'lit' : 'dim'}">★</span>`).join('');
      } else {
        starsBox.style.display = 'none';
      }
    }

    // Right-Edge Green Free Recall Button (0 AP, 1x per turn!)
    const recallBtn = document.getElementById('b-recall-btn');
    if (recallBtn) {
      const hasMyUnits = this.player.lanes.some(Boolean);
      const canRecall = !this.busy && this.turnOwner === 'player' && this.phase === 'play' && !this.recallUsedThisTurn && hasMyUnits;
      recallBtn.classList.toggle('recall-used', !canRecall);
      recallBtn.classList.toggle('recall-active', !!(this.pendingChoice && this.pendingChoice.kind === 'recall'));
    }

    // Turn Limit / PvP Timer Counter + Arc above FIGHT!
    const turnCounterWrap = document.getElementById('b-turn-counter-wrap');
    const defeatBtn = document.getElementById('b-land-defeat-btn');
    if (turnCounterWrap) {
      if (this.turnsRemaining !== null) {
        turnCounterWrap.style.display = 'flex';
        const lbl = this.context.gameMode === 'survive' ? `SURVIVE ${this.turnsRemaining}` : `TURNS ${this.turnsRemaining}`;
        setTxt('b-turn-counter-val', lbl);
      } else if (this.mode === 'pvp') {
        turnCounterWrap.style.display = 'flex';
        setTxt('b-turn-counter-val', this.turnOwner === 'player' ? `TIME ${this.pvpTimerSec}` : 'TIME --');
      } else {
        turnCounterWrap.style.display = 'none';
      }
    }
    if (defeatBtn) {
      defeatBtn.style.display = this.mode === 'pvp' ? 'none' : 'block';
      defeatBtn.textContent = (this.context && this.context.gameMode === 'timed') ? 'DEFEAT (TURNS)' : 'DEFEAT';
    }

    // FIGHT! Button: Yellow when actions remain, Pulsing Bright Green when AP === 0 and no 0-AP card is playable!
    const canFight = !(this.busy || this.turnOwner !== 'player' || this.phase !== 'play' || (this.pendingChoice && this.pendingChoice.kind === 'ability_target'));
    const hasAffordableCard = this.player.hand.some(h => this.getHandCardAp(h, this.player) <= this.player.ap);
    const noApLeft = this.player.ap === 0 && !hasAffordableCard;
    ['b-fight-btn', 'b-land-fight-btn'].forEach(id => {
      const btn = document.getElementById(id);
      if (btn) {
        btn.disabled = !canFight;
        btn.textContent = MB_I18N.t('fight');
        btn.classList.toggle('fight-ready-green', canFight && noApLeft);
      }
    });

    // Portrait AP Orbs
    const apBox = document.getElementById('b-ap-box');
    if (apBox) {
      apBox.innerHTML = `<span>${this.player.ap}/${this.player.baseAp} AP</span>`;
    }

    // 3 Lanes × 2 Sculpted Stone Pedestals
    const lanesGrid = document.getElementById('b-lanes-grid');
    let selectedCardDef = null;
    if (this.selectedHandIdx !== null && this.player.hand[this.selectedHandIdx]) {
      selectedCardDef = CARD_MAP[this.player.hand[this.selectedHandIdx].id];
    }

    let lanesHTML = '';
    for (let l = 0; l < 3; l++) {
      const eUnit = this.enemy.lanes[l];
      const pUnit = this.player.lanes[l];
      const eValid = this.isValidTarget('enemy', l);
      const pValid = this.isValidTarget('player', l);

      // Elemental directional arrow indicator between opposing pedestals
      let midArrow = '';
      const refPlayerObj = pUnit || (selectedCardDef && selectedCardDef.type === 'monster' ? selectedCardDef : null);
      if (eUnit && refPlayerObj) {
        const mod = getElementalModifier(refPlayerObj, eUnit);
        if (mod > 0) midArrow = `<span class="affinity-arrow adv">▲ +4 / -4</span>`;
        else if (mod < 0) midArrow = `<span class="affinity-arrow dis">▼ -4 / +4</span>`;
      }

      lanesHTML += `
        <div class="lane-col" id="b-lane-col-${l}">
          <div class="lane-slot enemy-pedestal ${eValid ? 'valid-enemy-target' : ''}"
               id="slot-enemy-${l}"
               onclick="Battle.onLaneSlotTap('enemy', ${l})"
               ondragover="event.preventDefault()"
               ondrop="Battle.onPedestalDrop(event, 'enemy', ${l})">
            ${eUnit
          ? this.renderFieldUnitHTML(eUnit, 'enemy', l, eValid)
          : `<div class="slot-rune-wrap">${UI.getPedestalSVG(true, eValid ? '#ff5252' : null)}${eValid ? '<div class="pedestal-target-ring"></div>' : ''}</div>`}
          </div>
          <div class="lane-mid-indicator">${midArrow}</div>
          <div class="lane-slot player-pedestal ${pValid ? 'valid-target' : ''}"
               id="slot-player-${l}"
               onclick="Battle.onLaneSlotTap('player', ${l})"
               ondragover="event.preventDefault()"
               ondrop="Battle.onPedestalDrop(event, 'player', ${l})">
            ${pUnit
          ? this.renderFieldUnitHTML(pUnit, 'player', l, pValid)
          : `<div class="slot-rune-wrap">${UI.getPedestalSVG(false, pValid ? '#ffee58' : null)}${pValid ? '<div class="pedestal-summon-ring"></div>' : ''}</div>`}
          </div>
        </div>
      `;
    }
    if (lanesGrid) lanesGrid.innerHTML = lanesHTML;

    // Target Selection Metallic Instruction Banner (above hand tray, like Video #1 01:23 & Video #2 00:58!)
    const targetBanner = document.getElementById('b-target-banner');
    if (targetBanner) {
      if (this.pendingChoice && this.pendingChoice.prompt) {
        const canCancel = this.pendingChoice.kind !== 'ability_target';
        targetBanner.style.display = 'flex';
        targetBanner.innerHTML = `
          <span>${this.pendingChoice.prompt}</span>
          ${canCancel ? `<button class="banner-cancel-btn" onclick="Battle.cancelPendingStates(); Battle.renderBattle();">✕</button>` : ''}
        `;
      } else if (selectedCardDef && this.isGlobalActionCard(selectedCardDef)) {
        const selItem = this.player.hand[this.selectedHandIdx];
        const selEffAp = this.getHandCardAp(selItem, this.player);
        targetBanner.style.display = 'flex';
        targetBanner.innerHTML = `
          <span>✨ ${MB_I18N.locName(selectedCardDef)}: ${MB_I18N.locDesc(selectedCardDef)}</span>
          <button class="btn-gold" style="padding:2px 10px; font-size:11px;" onclick="Battle.activateSelectedUtilityCard()">USAR (${selEffAp} AP)</button>
        `;
      } else if (this.turnOwner === 'player' && this.phase === 'play' && this.player.costModifiers && this.player.costModifiers.length > 0) {
        const modsTxt = this.player.costModifiers.map(m => `${m.value === 0 ? '💎' : '🔥'} ${this.formatCostModifierLabel(m)}`).join('  •  ');
        targetBanner.style.display = 'flex';
        targetBanner.innerHTML = `<span style="color:#84ffff;">${modsTxt}</span>`;
      } else {
        targetBanner.style.display = 'none';
      }
    }

    // 5 Fixed Metallic Hand Slots + Lock Overlays + Slide-down during Opponent Turn!
    const handRow = document.getElementById('b-hand-row');
    if (handRow) {
      const isHandLocked = !!(this.pendingChoice && this.pendingChoice.kind === 'ability_target');
      let slotsHTML = '';
      for (let s = 0; s < 5; s++) {
        const hIdx = this.player.hand.findIndex((h, idx) => (h.slotIdx !== undefined ? h.slotIdx === s : idx === s));
        const hItem = (!this.handHidden && hIdx !== -1) ? this.player.hand[hIdx] : null;

        if (!hItem) {
          slotsHTML += `<div class="hand-slot-frame empty-slot"></div>`;
        } else {
          const def = CARD_MAP[hItem.id];
          const isSel = this.selectedHandIdx === hIdx;
          const baseAp = this.getBaseHandCardAp(hItem);
          const effAp = this.getHandCardAp(hItem, this.player);
          const canAfford = this.player.ap >= effAp;
          const lockHTML = isHandLocked ? `<div class="hand-lock-overlay">🔒</div>` : '';
          const cardHTML = def ? UI.renderCardComponentHTML(def, hItem.rarity, {
            isHidden: !!hItem.isHidden,
            stageIndex: hItem.evolvedStageIndex || 0,
            bonusAtk: hItem.handBonusAtk || 0,
            bonusDef: hItem.handBonusDef || 0,
            baseAp,
            overrideAp: effAp !== baseAp ? effAp : null,
            extraClass: `hand-card ${isSel ? 'selected' : ''} ${!canAfford ? 'unplayable' : ''}`,
            onClick: `Battle.onHandCardTap(${hIdx})`,
            draggable: canAfford && !isHandLocked,
            onDragStart: `Battle.onHandDragStart(event, ${hIdx})`,
            showInfoBtn: true,
            hideCount: true
          }) : '';
          slotsHTML += `<div class="hand-slot-frame">${cardHTML}${lockHTML}</div>`;
        }
      }
      handRow.innerHTML = slotsHTML;
    }

    // Authentic 20-Segment White Deck Bar underneath the 5-Slot Hand Tray!
    const segBar = document.getElementById('b-deck-segments');
    if (segBar) {
      const totalSegs = 20;
      const litCount = Math.min(totalSegs, this.player.deck.length);
      let segsHTML = '';
      for (let i = 0; i < totalSegs; i++) {
        segsHTML += `<span class="deck-seg ${i < litCount ? 'lit' : ''}"></span>`;
      }
      segBar.innerHTML = segsHTML;
    }
  }
};
