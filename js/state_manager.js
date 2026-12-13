/* =========================================================================
   MONSTER BATTLES: TCG (NATIVE WEB PORT v2.6.0)
   ELEMENTOS (SIMPLES & DUPLOS), RARIDADES, GLIFOS REAIS, REGRAS DE DECK & ESTADO
   ========================================================================= */
window.ELEMENTS = {
  fire: { id: 'fire', name: 'Fogo', nameEN: 'Fire', nameES: 'Fuego', icon: '🔥', glyph: 'midia/ui/Fire_Glyph.png', color: '#ff5722', strongVs: 'plant', weakVs: 'water' },
  water: { id: 'water', name: 'Água', nameEN: 'Water', nameES: 'Agua', icon: '💧', glyph: 'midia/ui/Water_Glyph.png', color: '#29b6f6', strongVs: 'fire', weakVs: 'plant' },
  plant: { id: 'plant', name: 'Planta', nameEN: 'Plant', nameES: 'Planta', icon: '🌿', glyph: 'midia/ui/Plant_Glyph.png', color: '#66bb6a', strongVs: 'water', weakVs: 'fire' },
  electric: { id: 'electric', name: 'Elétrico', nameEN: 'Electric', nameES: 'Eléctrico', icon: '⚡', glyph: 'midia/ui/Electric_Glyph.png', color: '#ffeb3b', strongVs: 'wind', weakVs: 'earth' },
  wind: { id: 'wind', name: 'Vento', nameEN: 'Wind', nameES: 'Viento', icon: '🌪️', glyph: 'midia/ui/Wind_Glyph.png', color: '#80deea', strongVs: 'earth', weakVs: 'electric' },
  earth: { id: 'earth', name: 'Terra', nameEN: 'Earth', nameES: 'Tierra', icon: '🪨', glyph: 'midia/ui/Earth_Glyph.png', color: '#d4a373', strongVs: 'electric', weakVs: 'wind' },
  mystic: { id: 'mystic', name: 'Místico', nameEN: 'Mystic', nameES: 'Místico', icon: '🔮', glyph: 'midia/ui/Mystic_Glyph.png', color: '#ce93d8', strongVs: 'dragon', weakVs: 'mech' },
  dragon: { id: 'dragon', name: 'Dragão', nameEN: 'Dragon', nameES: 'Dragón', icon: '🐉', glyph: 'midia/ui/Dragon_Glyph.png', color: '#ff7043', strongVs: 'mech', weakVs: 'mystic' },
  mech: { id: 'mech', name: 'Mecânico', nameEN: 'Mech', nameES: 'Robot', icon: '⚙️', glyph: 'midia/ui/Mech_Glyph.png', color: '#90a4ae', strongVs: 'mystic', weakVs: 'dragon' },
  rainbow: { id: 'rainbow', name: 'Universal', nameEN: 'Universal', nameES: 'Universal', icon: '🌈', glyph: 'midia/ui/Evolution_Stone.png', color: '#ff80ab', strongVs: null, weakVs: null }
};

window.extractElementList = function (elOrUnit) {
  if (!elOrUnit) return [];
  if (Array.isArray(elOrUnit)) return elOrUnit;
  if (typeof elOrUnit === 'string') return [elOrUnit];
  if (Array.isArray(elOrUnit.elements) && elOrUnit.elements.length) return elOrUnit.elements;
  if (elOrUnit.element) return [elOrUnit.element];
  return [];
};

// Regra Oficial do APK (Tutorial Vídeo #1 7:00):
// Se A é forte contra B -> A causa +4 de dano extra (WEAK! em B) E reduz o ataque de B em 4 (STRONG! em A)!
window.getElementalModifier = function (attackerElOrUnit, defenderElOrUnit) {
  const atkEls = window.extractElementList(attackerElOrUnit);
  const defEls = window.extractElementList(defenderElOrUnit);
  if (!atkEls.length || !defEls.length) return 0;

  let hasAdv = false;
  let hasDis = false;
  for (const a of atkEls) {
    const elObj = window.ELEMENTS[a];
    if (!elObj) continue;
    for (const d of defEls) {
      if (elObj.strongVs === d) hasAdv = true;
      if (elObj.weakVs === d) hasDis = true;
    }
  }
  if (hasAdv && !hasDis) return 4;
  if (hasDis && !hasAdv) return -4;
  return 0;
};

window.RARITIES = [
  { id: 0, name: 'Common', color: '#b0bec5', atkBonus: 0, defBonus: 0, powBonus: 0, dupesNeeded: 2, goldCost: 120 },
  { id: 1, name: 'Uncommon', color: '#00e676', atkBonus: 2, defBonus: 4, powBonus: 1, dupesNeeded: 3, goldCost: 300 },
  { id: 2, name: 'Rare', color: '#29b6f6', atkBonus: 4, defBonus: 8, powBonus: 2, dupesNeeded: 4, goldCost: 650 },
  { id: 3, name: 'Epic', color: '#d500f9', atkBonus: 7, defBonus: 13, powBonus: 3, dupesNeeded: 5, goldCost: 1300 },
  { id: 4, name: 'Legendary', color: '#ffca28', atkBonus: 11, defBonus: 19, powBonus: 5, dupesNeeded: 6, goldCost: 2600 },
  { id: 5, name: 'Mega Legendary', color: '#ff4081', atkBonus: 16, defBonus: 27, powBonus: 7, dupesNeeded: null, goldCost: null }
];

window.ABILITY_META = {
  sharpshooting: { name: 'Sharpshooting', icon: '🎯', desc: 'Ataca PRIMEIRO em combate. Se abater o inimigo, não sofre dano!' },
  savage: { name: 'Savage', icon: '🩸', desc: 'Causa dano direto ou transfere dano excedente ao Treinador inimigo!' },
  poison: { name: 'Poison', icon: '☠️', desc: 'Aplica Veneno ou enfraquecimento ao inimigo.' },
  overheat: { name: 'Elemental Boost', icon: '🔥', desc: 'Concede bônus de ATK/DEF a monstros aliados.' },
  execution: { name: 'Execution', icon: '💀', desc: 'Destrói instantaneamente o monstro inimigo alvo.' },
  bounce: { name: 'Devolve', icon: '🌊', desc: 'Regride ou devolve o monstro alvo.' },
  armor: { name: 'Shell / Armor', icon: '🛡️', desc: 'Reduz ou bloqueia dano recebido.' },
  regen: { name: 'Heal / Regen', icon: '💚', desc: 'Restaura Vida de monstros aliados ou do seu Treinador.' },
  evolve: { name: 'Evolve', icon: '⬆️', desc: 'Evolui um monstro aliado curando 100% da Vida.' }
};

window.CARD_DB = (window.APK_DB && window.APK_DB.cards) || [];
window.CARD_MAP = {};
window.CARD_DB.forEach(c => { window.CARD_MAP[c.id] = c; });

window.parseCardRef = function (cardRef) {
  const str = String(cardRef || '');
  const isHidden = str.endsWith('#hidden');
  const cardId = isHidden ? str.slice(0, -7) : str;
  return { cardId, isHidden, ref: isHidden ? `${cardId}#hidden` : cardId };
};

window.makeCardRef = function (cardId, isHidden = false) {
  const cleanId = String(cardId || '').replace(/#hidden$/, '');
  return isHidden ? `${cleanId}#hidden` : cleanId;
};

window.getMonsterStageStats = function (cardDef, stageIndex, rarityId = 0, isHidden = false) {
  const useHidden = !!(isHidden && cardDef && cardDef.hiddenVariant);
  const src = useHidden ? cardDef.hiddenVariant : cardDef;
  const stagesArr = (src && src.stages && src.stages.length) ? src.stages : cardDef.stages;
  const maxIdx = Math.max(0, stagesArr.length - 1);
  const clampedIdx = Math.min(Math.max(0, stageIndex || 0), maxIdx);
  const st = stagesArr[clampedIdx] || stagesArr[0];
  const rarStage = (src.rarityVariants && src.rarityVariants[rarityId] && src.rarityVariants[rarityId][clampedIdx]) || null;

  const exactAtk = rarStage ? rarStage.atk : st.atk;
  const exactDef = rarStage ? rarStage.def : st.def;
  const rawAbs = rarStage
    ? (Array.isArray(rarStage.abilities) ? rarStage.abilities : (rarStage.ability ? [rarStage.ability] : []))
    : (Array.isArray(st.abilities) ? st.abilities : (st.ability ? [st.ability] : []));
  const clonedAbs = rawAbs.map(a => ({ ...a }));

  return {
    stage: st.stage,
    maxStages: maxIdx + 1,
    isHidden: useHidden,
    ap: src.ap || cardDef.ap || 1,
    deckLimit: src.deckLimit || cardDef.deckLimit || 2,
    edition: src.edition || cardDef.edition || 'edition_01',
    name: st.name,
    bg: st.bg || cardDef.bg,
    img: st.img || `midia/${cardDef.id}_s${st.stage}.png`,
    voice: st.voice || null,
    atk: exactAtk,
    def: exactDef,
    cardValue: (rarStage && rarStage.cardValue) || src.cardValue || cardDef.cardValue || 100,
    abilities: clonedAbs,
    ability: clonedAbs[0] || null
  };
};

window.formatAbilityText = function (abilityOrList) {
  const lang = (window.MB_I18N && window.MB_I18N.current) || 'pt';
  const list = Array.isArray(abilityOrList)
    ? abilityOrList.filter(Boolean)
    : (abilityOrList ? [abilityOrList] : []);

  if (!list.length) {
    if (lang === 'en') return '⚔️ Pure (±4 Elem.)';
    return '⚔️ Puro (±4 Elem.)';
  }
  return list.map(ability => {
    const icon = ability.icon || (window.ABILITY_META[ability.id] && window.ABILITY_META[ability.id].icon) || '✨';
    const locName = (window.MB_I18N && window.MB_I18N.locName) ? window.MB_I18N.locName(ability) : (ability.name || 'Ability');
    const badge = ability.badgeVal ? ` (${ability.badgeVal})` : '';
    return `${icon} ${locName}${badge}`;
  }).join(' • ');
};

window.formatAbilityLongDesc = function (abilityOrList) {
  const lang = (window.MB_I18N && window.MB_I18N.current) || 'pt';
  const list = Array.isArray(abilityOrList)
    ? abilityOrList.filter(Boolean)
    : (abilityOrList ? [abilityOrList] : []);

  if (!list.length) {
    if (lang === 'en') return 'Pure elemental fighter focused on raw stats and elemental advantage (+4 dealt / -4 taken).';
    if (lang === 'es') return 'Combatiente elemental puro enfocado en estadísticas brutas y ventaja elemental (+4 / -4).';
    return 'Combatente puro focado em status brutos de ATK/DEF e vantagem elemental (+4 causado / -4 sofrido).';
  }
  return list.map(ability => {
    const locName = (window.MB_I18N && window.MB_I18N.locName) ? window.MB_I18N.locName(ability) : (ability.name || '');
    const d = (window.MB_I18N && window.MB_I18N.locDesc) ? window.MB_I18N.locDesc(ability) : (ability.desc || '');
    return list.length > 1 ? `[${locName}] ${d}` : d;
  }).join(' | ');
};

/* =========================================================================
   GERADOR DE BUSTOS ANIME DE TREINADORES (ESTILO JOEY / JULIET / SANDOR DO APK!)
   ========================================================================= */
window.TrainerArt = {
  getBustHTML(heroSkuOrPlayer, isPlayer = false) {
    if (isPlayer) {
      const isGirl = window.GameState && window.GameState.data && window.GameState.data.playerGender === 'girl';
      return this.renderAnimeTrainerSVG({
        hair: isGirl ? '#ffb74d' : '#6d4c41',
        outfit: isGirl ? '#1e88e5' : '#e53935',
        cap: isGirl ? '#00acc1' : '#43a047',
        skin: '#ffd5b0',
        female: isGirl,
        isPlayer: true
      });
    }
    const hero = (window.APK_DB && window.APK_DB.heroes && window.APK_DB.heroes[heroSkuOrPlayer]) || null;
    if (hero && hero.img) {
      return `<img src="${hero.img}" alt="${hero.name}" style="width:100%;height:100%;object-fit:contain;filter:drop-shadow(0 4px 8px rgba(0,0,0,0.85));" />`;
    }
    const t = (hero && hero.theme) || { hair: '#d84315', outfit: '#1565c0', cap: '#ffb300', skin: '#ffe0bd' };
    return this.renderAnimeTrainerSVG({
      hair: t.hair,
      outfit: t.outfit,
      cap: t.cap,
      skin: t.skin,
      female: hero ? !!hero.female : false,
      isPlayer: false
    });
  },

  renderAnimeTrainerSVG(cfg) {
    if (cfg.isPlayer && !cfg.female) {
      return `
        <svg viewBox="0 0 140 155" xmlns="http://www.w3.org/2000/svg">
          <path d="M26,152 L34,104 Q70,92 106,104 L114,152 Z" fill="${cfg.outfit}" stroke="#1a1a1a" stroke-width="2.5"/>
          <path d="M54,104 L70,132 L86,104 Z" fill="#ffffff" stroke="#1a1a1a" stroke-width="1.8"/>
          <path d="M34,104 L52,102 L48,152 L28,152 Z" fill="#ffffff" opacity="0.22"/>
          <rect x="59" y="84" width="22" height="18" rx="6" fill="${cfg.skin}" stroke="#1a1a1a" stroke-width="2"/>
          <path d="M42,50 Q42,92 70,94 Q98,92 98,50 Z" fill="${cfg.skin}" stroke="#1a1a1a" stroke-width="2.4"/>
          <path d="M38,56 L30,44 L42,42 L36,30 L52,36 L92,36 L104,44 L98,58 Q82,46 56,48 Z" fill="${cfg.hair}" stroke="#1a1a1a" stroke-width="2.2"/>
          <path d="M38,44 Q70,14 102,44 Z" fill="${cfg.cap}" stroke="#1a1a1a" stroke-width="2.4"/>
          <path d="M36,43 Q72,32 110,45 Q84,50 38,46 Z" fill="#2e7d32" stroke="#1a1a1a" stroke-width="2.2"/>
          <circle cx="70" cy="31" r="6" fill="#ffffff" opacity="0.85"/>
          <ellipse cx="57" cy="64" rx="5" ry="6.5" fill="#1a1a1a"/>
          <ellipse cx="83" cy="64" rx="5" ry="6.5" fill="#1a1a1a"/>
          <circle cx="58.5" cy="62" r="2" fill="#fff"/><circle cx="84.5" cy="62" r="2" fill="#fff"/>
          <path d="M50,55 L63,57 M90,55 L77,57" stroke="#3e2723" stroke-width="2.5" stroke-linecap="round"/>
          <path d="M64,79 Q70,83 77,78" fill="none" stroke="#1a1a1a" stroke-width="2.2" stroke-linecap="round"/>
          <circle cx="116" cy="124" r="13" fill="#37474f" stroke="#111" stroke-width="2.4"/>
          <path d="M108,120 L124,120 M109,126 L123,126" stroke="#90a4ae" stroke-width="2"/>
        </svg>
      `;
    }
    if (!cfg.female) {
      // Male Rival / Gym Boss Bust (e.g. Sandor Kurr helmet/beard style or rival trainer)
      return `
        <svg viewBox="0 0 140 155" xmlns="http://www.w3.org/2000/svg">
          <path d="M22,152 L32,102 Q70,90 108,102 L118,152 Z" fill="${cfg.outfit}" stroke="#141414" stroke-width="2.6"/>
          <path d="M46,102 L46,152 M94,102 L94,152" stroke="#5d4037" stroke-width="6"/>
          <rect x="58" y="84" width="24" height="18" rx="5" fill="${cfg.skin}" stroke="#1a1a1a" stroke-width="2"/>
          <path d="M43,48 Q43,92 70,94 Q97,92 97,48 Z" fill="${cfg.skin}" stroke="#1a1a1a" stroke-width="2.4"/>
          <path d="M42,72 Q45,98 70,100 Q95,98 98,72 Q84,82 70,82 Q56,82 42,72 Z" fill="${cfg.hair}" stroke="#1a1a1a" stroke-width="2"/>
          <path d="M36,44 Q70,12 104,44 Z" fill="${cfg.cap}" stroke="#1a1a1a" stroke-width="2.5"/>
          <rect x="32" y="41" width="76" height="7" rx="3.5" fill="${cfg.cap}" stroke="#1a1a1a" stroke-width="2"/>
          <circle cx="70" cy="29" r="7" fill="#fff9c4" stroke="#1a1a1a" stroke-width="1.8"/>
          <ellipse cx="57" cy="62" rx="4.5" ry="5.5" fill="#1a1a1a"/>
          <ellipse cx="83" cy="62" rx="4.5" ry="5.5" fill="#1a1a1a"/>
          <circle cx="58" cy="60.5" r="1.7" fill="#fff"/><circle cx="84" cy="60.5" r="1.7" fill="#fff"/>
          <path d="M48,53 L63,56 M92,53 L77,56" stroke="#212121" stroke-width="3" stroke-linecap="round"/>
        </svg>
      `;
    }
    return `
      <svg viewBox="0 0 140 155" xmlns="http://www.w3.org/2000/svg">
        <path d="M32,52 L22,102 L48,96 L92,96 L118,102 L108,52 Z" fill="${cfg.hair}" stroke="#1a1a1a" stroke-width="2.2"/>
        <path d="M24,152 L34,102 Q70,92 106,102 L116,152 Z" fill="${cfg.outfit}" stroke="#1a1a1a" stroke-width="2.5"/>
        <path d="M52,100 L70,136 L88,100" fill="none" stroke="${cfg.cap}" stroke-width="6"/>
        <rect x="60" y="84" width="20" height="16" rx="5" fill="${cfg.skin}" stroke="#1a1a1a" stroke-width="2"/>
        <path d="M44,50 Q44,90 70,92 Q96,90 96,50 Z" fill="${cfg.skin}" stroke="#1a1a1a" stroke-width="2.3"/>
        <path d="M40,54 Q56,42 70,52 Q84,42 100,54 L96,40 L44,40 Z" fill="${cfg.hair}" stroke="#1a1a1a" stroke-width="2"/>
        <path d="M36,42 Q70,14 104,42 Z" fill="${cfg.cap}" stroke="#1a1a1a" stroke-width="2.4"/>
        <ellipse cx="70" cy="42" rx="38" ry="6" fill="#f8bbd0" stroke="#1a1a1a" stroke-width="2"/>
        <circle cx="70" cy="29" r="6.5" fill="#80deea" stroke="#1a1a1a" stroke-width="1.6"/>
        <ellipse cx="57" cy="64" rx="4.6" ry="6" fill="#1a1a1a"/>
        <ellipse cx="83" cy="64" rx="4.6" ry="6" fill="#1a1a1a"/>
        <circle cx="58.5" cy="62" r="1.8" fill="#fff"/><circle cx="84.5" cy="62" r="1.8" fill="#fff"/>
        <path d="M63,78 Q70,84 77,78" fill="none" stroke="#1a1a1a" stroke-width="2.2" stroke-linecap="round"/>
        <path d="M112,96 L118,74 M116,96 L124,76 M120,98 L129,82" stroke="${cfg.skin}" stroke-width="4.5" stroke-linecap="round"/>
        <circle cx="117" cy="99" r="9" fill="${cfg.skin}" stroke="#1a1a1a" stroke-width="2"/>
      </svg>
    `;
  }
};

/* =========================================================================
   GERENCIADOR DE ESTADO COMPLETO (MODO PROGRESSÃO DO ZERO: CAMPANHA & COLEÇÃO)
   ========================================================================= */
window.GameState = {
  STORAGE_KEY: 'MB_TCG_PROGRESSION_V300',
  data: null,

  getStarterDeckIds() {
    const pick = (id, fallbackIdx = 0) => window.CARD_MAP[id] ? id : (window.CARD_DB[fallbackIdx] && window.CARD_DB[fallbackIdx].id);
    const findCard = (fn) => {
      const c = window.CARD_DB.find(fn);
      return c ? c.id : window.CARD_DB[window.CARD_DB.length - 1].id;
    };
    const fireStone = window.CARD_MAP['a_stone_2'] ? 'a_stone_2' : findCard(x => x.type === 'evo' && x.validElements && x.validElements.length === 1 && x.validElements[0] === 'fire');
    const waterStone = window.CARD_MAP['a_stone_3'] ? 'a_stone_3' : findCard(x => x.type === 'evo' && x.validElements && x.validElements.length === 1 && x.validElements[0] === 'water');
    const plantStone = window.CARD_MAP['a_stone_6'] ? 'a_stone_6' : findCard(x => x.type === 'evo' && x.validElements && x.validElements.length === 1 && x.validElements[0] === 'plant');
    const elecStone = window.CARD_MAP['a_stone_4'] ? 'a_stone_4' : findCard(x => x.type === 'evo' && x.validElements && x.validElements.length === 1 && x.validElements[0] === 'electric');

    // Deck Inicial Clássico de 20 Cartas Common (Ruby Village — Nível 1 do Zero!)
    return [
      pick('m_monster_fire_1', 0),     // Sfire x2
      pick('m_monster_fire_1', 0),
      pick('m_monster_fire_2', 1),     // Suri x2
      pick('m_monster_fire_2', 1),
      pick('m_monster_water_1', 2),    // Chipi x2
      pick('m_monster_water_1', 2),
      pick('m_monster_water_2', 3),    // Octy x2
      pick('m_monster_water_2', 3),
      pick('m_monster_plant_1', 4),    // Sproty x2
      pick('m_monster_plant_1', 4),
      pick('m_monster_plant_2', 5),    // Vulnom x2
      pick('m_monster_plant_2', 5),
      pick('m_monster_electric_1', 6), // Kitchu x2
      pick('m_monster_electric_1', 6),
      fireStone,
      fireStone,
      waterStone,
      waterStone,
      plantStone,
      elecStone
    ].filter(Boolean).slice(0, 20);
  },

  init() {
    try {
      const raw = localStorage.getItem(this.STORAGE_KEY);
      if (raw) this.data = JSON.parse(raw);
    } catch (e) {
      console.warn('Erro ao ler save:', e);
    }

    if (!this.data || !this.data.collection || !Array.isArray(this.data.decks)) {
      this.resetToDefault();
    }

    if (!this.data.collectionHidden) this.data.collectionHidden = {};
    if (!this.data.selectedVariants) this.data.selectedVariants = {};
    if (!this.data.deckViewMode) this.data.deckViewMode = 'grouped';
    if (!this.data.firstClearClaimed) this.data.firstClearClaimed = {};
    if (!this.data.unlockedLevel) this.data.unlockedLevel = { normal: 1, hard: 0, expert: 0 };

    // Garante integridade de todas as cartas novas SEM desbloquear nada de graça (owned = 0!)
    window.CARD_DB.forEach(c => {
      if (!this.data.collection[c.id]) {
        this.data.collection[c.id] = { owned: 0, rarity: c.baseRarity || 0 };
      } else if (this.data.collection[c.id].rarity === undefined) {
        this.data.collection[c.id].rarity = c.baseRarity || 0;
      }

      if (c.hasHidden && c.hiddenVariant) {
        const hBase = c.hiddenVariant.baseRarity || 0;
        if (!this.data.collectionHidden[c.id]) {
          this.data.collectionHidden[c.id] = { owned: 0, rarity: hBase };
        } else if (this.data.collectionHidden[c.id].rarity === undefined) {
          this.data.collectionHidden[c.id].rarity = hBase;
        }
      }
    });

    if (!this.data.playerName) this.data.playerName = 'PLAYER';
    if (!this.data.settings) {
      this.data.settings = { master: true, voices: true, bgm: true };
    }
    if (!this.data.lang) this.data.lang = 'pt';
    if (window.MB_I18N) window.MB_I18N.current = this.data.lang;
    if (window.AudioEngine) window.AudioEngine.syncFromSettings(this.data.settings);

    // Mantém cada deck válido respeitando cópias possuídas e DECK LIMIT separado por variante
    this.data.decks.forEach(dk => {
      if (!Array.isArray(dk.cards)) dk.cards = [];
      const counts = {};
      const cleaned = [];
      for (const rawRef of dk.cards) {
        const { cardId, isHidden, ref } = window.parseCardRef(rawRef);
        const def = window.CARD_MAP[cardId];
        if (!def) continue;
        if (isHidden && !def.hasHidden) continue;
        const owned = this.getCardOwned(cardId, isHidden);
        const rawLim = (isHidden && def.hiddenVariant && def.hiddenVariant.deckLimit) || def.deckLimit || 2;
        const lim = Math.min(owned, rawLim);
        counts[ref] = (counts[ref] || 0) + 1;
        if (counts[ref] <= lim && cleaned.length < 20) cleaned.push(ref);
      }
      dk.cards = cleaned;
    });

    this.save();
  },

  resetToDefault() {
    const col = {};
    const colHidden = {};
    // TODAS as 435 cartas e 111 Hidden Abilities começam BLOQUEADAS (owned: 0)!
    window.CARD_DB.forEach(c => {
      col[c.id] = { owned: 0, rarity: c.baseRarity || 0 };
      if (c.hasHidden && c.hiddenVariant) {
        colHidden[c.id] = { owned: 0, rarity: c.hiddenVariant.baseRarity || 0 };
      }
    });

    // Libera APENAS as 20 cartas básicas do Deck Inicial Clássico!
    const starter = this.getStarterDeckIds();
    starter.forEach(id => {
      if (col[id]) col[id].owned = (col[id].owned || 0) + 1;
    });

    const decks = [
      { name: 'DECK 1', cards: [...starter] },
      { name: 'DECK 2', cards: [] },
      { name: 'DECK 3', cards: [] },
      { name: 'DECK 4', cards: [] },
      { name: 'DECK 5', cards: [] },
      { name: 'DECK 6', cards: [] }
    ];

    this.data = {
      progressionMode: true,
      playerName: 'PLAYER',
      gold: 100,
      gems: 10,
      tokens: 0,
      level: 1,
      xp: 0,
      pvpPoints: 0,
      playerGender: 'boy',
      lang: 'pt',
      difficulty: 'normal',
      selectedMapIdx: 0,
      activeDeckIdx: 0,
      deckViewMode: 'grouped',
      selectedVariants: {},
      unlockedLevel: { normal: 1, hard: 0, expert: 0 }, // Começa estritamente na Fase 1/375 Normal!
      firstClearClaimed: {},
      stars: { normal: {}, hard: {}, expert: {} },
      dungeonsWon: {},
      raidsWon: {},
      badgesClaimed: {},
      dailyDay: 1,
      dailyLastClaim: '',
      questStats: { wins: 0, evolves: 0, summons: 0, fusions: 0, packs: 0, stars: 0, pvpWins: 0, raidWins: 0 },
      questsClaimed: {},
      settings: { master: true, voices: true, bgm: true },
      collection: col,
      collectionHidden: colHidden,
      decks
    };
    this.save();
  },

  isLevelUnlocked(globalNum, diff = 'normal') {
    const maxUnl = (this.data && this.data.unlockedLevel && this.data.unlockedLevel[diff]) || 0;
    return globalNum <= maxUnl;
  },

  isDifficultyUnlocked(diff) {
    if (diff === 'normal') return true;
    const unl = (this.data && this.data.unlockedLevel) || { normal: 1, hard: 0, expert: 0 };
    if (diff === 'hard') return (unl.hard || 0) >= 1 || (unl.normal || 1) >= 16;
    if (diff === 'expert') return (unl.expert || 0) >= 1 || (unl.normal || 1) >= 46 || (unl.hard || 0) >= 16;
    return false;
  },

  isWorldUnlocked(worldNum) {
    if (worldNum === 1) return true;
    const normMax = (this.data && this.data.unlockedLevel && this.data.unlockedLevel.normal) || 1;
    return normMax >= 226; // Mundo 2 (Mapas 16..25) libera ao concluir o Mapa 15 (Fase 225)!
  },

  isArenaModeUnlocked(subMode) {
    const normMax = (this.data && this.data.unlockedLevel && this.data.unlockedLevel.normal) || 1;
    const lvl = (this.data && this.data.level) || 1;
    if (subMode === 'pvp') return normMax >= 6 || lvl >= 2;        // Libera ao concluir a Fase 5 ou Nível 2
    if (subMode === 'dungeons') return normMax >= 11 || lvl >= 3;  // Libera ao concluir a Fase 10 ou Nível 3
    if (subMode === 'raids') return normMax >= 16 || lvl >= 5;     // Libera ao concluir o Mapa 1 (Fase 15) ou Nível 5
    return true;
  },

  grantCardToCollection(cardId, copies = 1, minRarity = 0, isHidden = false) {
    const def = window.CARD_MAP[cardId];
    if (!def) return null;
    const useHidden = !!(isHidden && def.hasHidden && def.hiddenVariant);
    const entry = this.getCollectionEntry(cardId, useHidden);
    if (!entry) return null;
    const wasLocked = (entry.owned || 0) === 0;
    entry.owned = (entry.owned || 0) + copies;
    if (minRarity > (entry.rarity || 0)) entry.rarity = minRarity;
    return { entry, wasLocked, isHidden: useHidden };
  },

  save() {
    try {
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(this.data));
    } catch (e) { }
  },

  isHiddenSelected(cardId) {
    const def = window.CARD_MAP[cardId];
    if (!def || !def.hasHidden) return false;
    return !!(this.data.selectedVariants && this.data.selectedVariants[cardId] === 'hidden');
  },

  setVariantSelection(cardId, mode) {
    const def = window.CARD_MAP[cardId];
    if (!def || !def.hasHidden) return false;
    if (!this.data.selectedVariants) this.data.selectedVariants = {};
    this.data.selectedVariants[cardId] = mode === 'hidden' ? 'hidden' : 'normal';
    this.save();
    return this.data.selectedVariants[cardId] === 'hidden';
  },

  toggleVariantSelection(cardId) {
    const next = this.isHiddenSelected(cardId) ? 'normal' : 'hidden';
    return this.setVariantSelection(cardId, next);
  },

  getCollectionEntry(cardRefOrId, isHiddenOverride = null) {
    const parsed = window.parseCardRef(cardRefOrId);
    const useHidden = isHiddenOverride !== null ? !!isHiddenOverride : parsed.isHidden;
    const def = window.CARD_MAP[parsed.cardId];
    if (useHidden && def && def.hasHidden && def.hiddenVariant) {
      if (!this.data.collectionHidden) this.data.collectionHidden = {};
      if (!this.data.collectionHidden[parsed.cardId]) {
        this.data.collectionHidden[parsed.cardId] = { owned: 0, rarity: def.hiddenVariant.baseRarity || 0 };
      }
      return this.data.collectionHidden[parsed.cardId];
    }
    return this.data.collection[parsed.cardId] || null;
  },

  getActiveDeck() {
    const slot = this.data.decks[this.data.activeDeckIdx] || this.data.decks[0];
    return slot.cards;
  },

  countInActiveDeck(cardRef) {
    const normRef = window.parseCardRef(cardRef).ref;
    return this.getActiveDeck().filter(r => window.parseCardRef(r).ref === normRef).length;
  },

  getCardOwned(cardRefOrId, isHiddenOverride = null) {
    const entry = this.getCollectionEntry(cardRefOrId, isHiddenOverride);
    return (entry && entry.owned) || 0;
  },

  getCardRarity(cardRefOrId, isHiddenOverride = null) {
    const parsed = window.parseCardRef(cardRefOrId);
    const useHidden = isHiddenOverride !== null ? !!isHiddenOverride : parsed.isHidden;
    const def = window.CARD_MAP[parsed.cardId];
    const entry = this.getCollectionEntry(parsed.cardId, useHidden);
    if (entry && entry.rarity !== undefined) return entry.rarity;
    if (useHidden && def && def.hiddenVariant) return def.hiddenVariant.baseRarity || 0;
    return (def && def.baseRarity) || 0;
  },

  // Deck Rules (with SEPARATE deck limit for Common vs Hidden as requested!):
  // - 20 cards total
  // - DECK LIMIT: 2 (or 1 if Legendary/Mega) independently for Common ('id') and Hidden ('id#hidden')!
  // - Keystones: Max 2 Keystones per Deck, OR max 1 if Legendary / Mega-Legendary!
  canAddCardToDeck(deckArr, cardRef) {
    const { cardId, isHidden, ref } = window.parseCardRef(cardRef);
    const def = window.CARD_MAP[cardId];
    if (!def) return { ok: false, reason: 'Carta inválida.' };
    if (isHidden && !def.hasHidden) return { ok: false, reason: 'Este monstro não possui Hidden Ability.' };
    if (deckArr.length >= 20) {
      return { ok: false, reason: '⚠️ Você atingiu o limite máximo de 20 cartas por Deck!' };
    }
    const owned = this.getCardOwned(cardId, isHidden);
    if (owned <= 0) {
      return { ok: false, reason: '🔒 Carta bloqueada! Conquiste na Campanha, Pacotes da Loja ou Arena.' };
    }
    const rawLimit = (isHidden && def.hiddenVariant && def.hiddenVariant.deckLimit) || def.deckLimit || 2;
    const limit = Math.min(owned, rawLimit);
    const inDeck = deckArr.filter(r => window.parseCardRef(r).ref === ref).length;
    if (inDeck >= limit) {
      return {
        ok: false,
        reason: owned < rawLimit
          ? `⚠️ Você possui apenas ${owned} cópia(s) desta carta!`
          : `⚠️ Limite atingido para esta versão (DECK LIMIT: ${rawLimit}).`
      };
    }
    if (def.isKeystone) {
      const existingKeystones = deckArr.map(r => window.CARD_MAP[window.parseCardRef(r).cardId]).filter(c => c && c.isKeystone);
      const thisRar = this.getCardRarity(cardId, false);
      const hasLegendaryKeystone = existingKeystones.some(k => this.getCardRarity(k.id, false) >= 4);
      if (thisRar >= 4 && existingKeystones.length >= 1) {
        return { ok: false, reason: '⚠️ Keystones Lendárias permitem apenas 1 Keystone no Deck!' };
      }
      if (hasLegendaryKeystone && existingKeystones.length >= 1) {
        return { ok: false, reason: '⚠️ Seu Deck já possui 1 Keystone Lendária (máx. 1)!' };
      }
      if (existingKeystones.length >= 2) {
        return { ok: false, reason: '⚠️ Máximo de 2 Keystones por Deck!' };
      }
    }
    return { ok: true, reason: '' };
  },

  getDeckValue(deckArr) {
    return (deckArr || []).reduce((sum, rawRef) => {
      const { cardId, isHidden } = window.parseCardRef(rawRef);
      const def = window.CARD_MAP[cardId];
      if (!def) return sum;
      const rar = this.getCardRarity(cardId, isHidden);
      if (def.type === 'monster') {
        const st = window.getMonsterStageStats(def, 0, rar, isHidden);
        return sum + (st.cardValue || def.cardValue || 100);
      }
      return sum + (def.cardValue || 100);
    }, 0);
  },

  getXpNeeded(lvl) {
    return 100 + (lvl - 1) * 55;
  },

  addXp(amount) {
    this.data.xp += amount;
    let leveledUp = false;
    while (this.data.xp >= this.getXpNeeded(this.data.level)) {
      this.data.xp -= this.getXpNeeded(this.data.level);
      this.data.level += 1;
      this.data.gold += 100;
      this.data.gems += 5;
      leveledUp = true;
    }
    this.save();
    return leveledUp;
  },

  getTotalStars(diff = null) {
    let sum = 0;
    const diffs = diff ? [diff] : ['normal', 'hard', 'expert'];
    diffs.forEach(d => {
      const map = (this.data.stars && this.data.stars[d]) || {};
      Object.values(map).forEach(v => { sum += Number(v || 0); });
    });
    return sum;
  },

  getCurrentRank() {
    const ranks = (window.APK_DB && window.APK_DB.ranks) || [{ name: 'Novice', minPoints: 0 }];
    const pts = this.data.pvpPoints || 0;
    let curr = ranks[0];
    for (const r of ranks) {
      if (pts >= r.minPoints) curr = r;
    }
    return curr;
  },

  countFusionReady() {
    let count = 0;
    window.CARD_DB.forEach(c => {
      const e = this.data.collection[c.id];
      if (e) {
        const rInfo = window.RARITIES[e.rarity];
        if (rInfo && rInfo.dupesNeeded && e.owned >= rInfo.dupesNeeded) count++;
      }
      if (c.hasHidden && this.data.collectionHidden && this.data.collectionHidden[c.id]) {
        const eh = this.data.collectionHidden[c.id];
        const rhInfo = window.RARITIES[eh.rarity];
        if (rhInfo && rhInfo.dupesNeeded && eh.owned >= rhInfo.dupesNeeded) count++;
      }
    });
    return count;
  },

  countQuestsReady() {
    const quests = (window.APK_DB && window.APK_DB.quests) || [];
    let ready = 0;
    this.data.questStats.stars = this.getTotalStars();
    quests.forEach(q => {
      if (this.data.questsClaimed[q.id]) return;
      const prog = this.data.questStats[q.type] || 0;
      if (prog >= q.target) ready++;
    });
    const today = new Date().toISOString().slice(0, 10);
    if (this.data.dailyLastClaim !== today) ready++;
    return ready;
  },

  unitHasElement(unitOrCard, targetEl) {
    if (!targetEl || targetEl === 'rainbow') return true;
    const els = window.extractElementList(unitOrCard);
    return els.includes('rainbow') || els.includes(targetEl);
  },

  isStoneCompatibleWithMonster(stoneDef, monsterElOrUnit) {
    if (!stoneDef || (stoneDef.type !== 'evo' && !stoneDef.isFullPromote)) return false;
    const unitEls = window.extractElementList(monsterElOrUnit);
    if (stoneDef.validElements && stoneDef.validElements.length) {
      if (stoneDef.validElements.includes('rainbow')) return true;
      return unitEls.some(e => stoneDef.validElements.includes(e));
    }
    return stoneDef.element === 'rainbow' || unitEls.includes(stoneDef.element);
  }
};
