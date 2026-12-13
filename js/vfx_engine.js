/* =========================================================================
   MONSTER BATTLES: TCG (NATIVE WEB PORT v2.6.0)
   MOTOR DE EFEITOS VISUAIS AUTÊNTICOS DO APK:
   - Abertura PLAYER VS OPPONENT & Banners YOUR TURN / OPPONENT TURN
   - Revelação da carta jogada pela IA com faixa superior
   - Estrelas amarelas dentadas de quadrinhos (-12, -0, STRONG!, WEAK!)
   - Popups verdes/vermelhos sobre Espada/Coração (+3, +5, +8)
   - Fumaça de Recall/Abate, Vórtice de Portal, Evolução e Projéteis!
   ========================================================================= */
window.BattleVFX = {
  getLayer() {
    return document.getElementById('battle-vfx-layer');
  },

  isHeadless() {
    const layer = this.getLayer();
    return !layer || typeof layer.getBoundingClientRect !== 'function';
  },

  sleep(ms) {
    if (window.Battle && window.Battle.sleep) return window.Battle.sleep(ms);
    return new Promise(r => setTimeout(r, ms));
  },

  getElementColor(element) {
    const el = window.ELEMENTS && window.ELEMENTS[element];
    return (el && el.color) || '#00e5ff';
  },

  getElementIcon(element) {
    const el = window.ELEMENTS && window.ELEMENTS[element];
    return (el && el.icon) || '✨';
  },

  getSlotCenter(sideKey, laneIdx) {
    const el = document.getElementById(`unit-${sideKey}-${laneIdx}`) ||
               document.getElementById(`slot-${sideKey}-${laneIdx}`);
    if (!el || typeof el.getBoundingClientRect !== 'function') {
      return { x: 460 + laneIdx * 200, y: sideKey === 'enemy' ? 200 : 420, el: null };
    }
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) {
      return { x: 460 + laneIdx * 200, y: sideKey === 'enemy' ? 200 : 420, el };
    }
    return {
      x: r.left + r.width * 0.5,
      y: r.top + r.height * 0.52,
      el
    };
  },

  getTrainerCenter(sideKey) {
    const landId = sideKey === 'enemy' ? 'land-enemy-card' : 'land-player-card';
    const portId = sideKey === 'enemy' ? 'port-enemy-hud' : 'port-player-hud';
    const landEl = document.getElementById(landId);
    const portEl = document.getElementById(portId);

    let targetEl = null;
    if (landEl && typeof landEl.getBoundingClientRect === 'function') {
      const lr = landEl.getBoundingClientRect();
      if (lr.width > 0 && lr.height > 0) targetEl = landEl;
    }
    if (!targetEl && portEl && typeof portEl.getBoundingClientRect === 'function') {
      const pr = portEl.getBoundingClientRect();
      if (pr.width > 0 && pr.height > 0) targetEl = portEl;
    }
    if (!targetEl) {
      return { x: 96, y: sideKey === 'enemy' ? 110 : 540, el: null };
    }
    const r = targetEl.getBoundingClientRect();
    return {
      x: r.left + r.width * 0.5,
      y: r.top + r.height * 0.45,
      el: targetEl
    };
  },

  spawnNode(html, x, y, lifeMs = 850, extraClass = '') {
    const layer = this.getLayer();
    if (!layer || !document.createElement) return null;
    const wrap = document.createElement('div');
    wrap.className = `vfx-node ${extraClass}`;
    if (x !== null && y !== null) {
      wrap.style.left = `${x}px`;
      wrap.style.top = `${y}px`;
    }
    wrap.innerHTML = html;
    layer.appendChild(wrap);
    setTimeout(() => {
      if (wrap && wrap.remove) wrap.remove();
    }, lifeMs);
    return wrap;
  },

  screenShake(heavy = false) {
    const scr = document.getElementById('battle-screen');
    if (!scr || !scr.classList) return;
    const cls = heavy ? 'vfx-screen-shake-heavy' : 'vfx-screen-shake';
    scr.classList.remove(cls);
    void scr.offsetWidth;
    scr.classList.add(cls);
    setTimeout(() => scr.classList.remove(cls), 420);
  },

  pulseTrainerHit(sideKey) {
    ['land-' + sideKey + '-card', 'port-' + sideKey + '-hud'].forEach(id => {
      const el = document.getElementById(id);
      if (el && el.classList) {
        el.classList.remove('vfx-trainer-hit');
        void el.offsetWidth;
        el.classList.add('vfx-trainer-hit');
        setTimeout(() => el.classList.remove('vfx-trainer-hit'), 480);
      }
    });
  },

  /* =====================================================================
     1. ABERTURA "PLAYER VS OPPONENT" & BANNER METÁLICO DE TURNO
     ===================================================================== */
  async playVsIntro(playerName, enemyName, heroSku) {
    if (this.isHeadless()) return;
    const box = document.getElementById('battle-vs-intro');
    if (!box) return;
    box.innerHTML = `
      <div class="vs-fighter vs-left">
        <div class="vs-bust">${window.TrainerArt ? TrainerArt.getBustHTML(null, true) : ''}</div>
        <div class="vs-plate vs-plate-blue">${playerName || 'PLAYER'}</div>
      </div>
      <div class="vs-emblem">VS</div>
      <div class="vs-fighter vs-right">
        <div class="vs-bust">${window.TrainerArt ? TrainerArt.getBustHTML(heroSku, false) : ''}</div>
        <div class="vs-plate vs-plate-red">${enemyName || 'OPPONENT'}</div>
      </div>
    `;
    box.classList.add('active');
    await this.sleep(950);
    box.classList.remove('active');
  },

  async playTurnBanner(ownerKey) {
    if (this.isHeadless()) return;
    const banner = document.getElementById('battle-turn-banner');
    if (!banner) return;
    const isPlayer = ownerKey === 'player';
    const txt = isPlayer
      ? (window.MB_I18N ? MB_I18N.t('your_turn') : 'YOUR TURN')
      : (window.MB_I18N ? MB_I18N.t('enemy_turn') : 'OPPONENT TURN');
    banner.className = `battle-turn-banner show ${isPlayer ? 'turn-player' : 'turn-enemy'}`;
    banner.innerHTML = `
      <span class="turn-orb ${isPlayer ? 'orb-blue' : 'orb-red'}"></span>
      <span class="turn-txt">${txt}</span>
    `;
    await this.sleep(680);
    banner.classList.remove('show');
  },

  /* =====================================================================
     2. REVELAÇÃO DE CARTA DE AÇÃO / PEDRA USADA PELO OPONENTE (COMO NOS VÍDEOS!)
     ===================================================================== */
  async playEnemyActionCardReveal(cardDef, rarityId = 0, targetSideKey = 'enemy', targetLaneIdx = 1) {
    if (this.isHeadless() || !cardDef || !window.UI) return;
    const dst = targetLaneIdx !== null ? this.getSlotCenter(targetSideKey, targetLaneIdx) : this.getSlotCenter('enemy', 1);
    const desc = window.MB_I18N ? MB_I18N.locDesc(cardDef) : (cardDef.desc || '');

    // Top metallic bar showing enemy action description
    const topBanner = document.getElementById('b-enemy-action-banner');
    if (topBanner) {
      topBanner.textContent = desc || cardDef.name;
      topBanner.classList.add('show');
    }

    const cardHTML = UI.renderCardComponentHTML(cardDef, rarityId, { hideCount: true, extraClass: 'vfx-revealed-enemy-card' });
    this.spawnNode(cardHTML, dst.x + 28, dst.y - 12, 760, 'vfx-enemy-card-float');
    await this.sleep(620);

    if (topBanner) topBanner.classList.remove('show');
  },

  /* =====================================================================
     3. ESTRELAS AMARELAS DENTADAS DE QUADRINHOS (-12, -0, STRONG!, WEAK!)
     ===================================================================== */
  spawnComicDamageSplat(sideKey, laneIdx, dmg, callout = '', isDirectTrainer = false) {
    if (this.isHeadless()) return;
    const pt = isDirectTrainer ? this.getTrainerCenter(sideKey) : this.getSlotCenter(sideKey, laneIdx);
    const valStr = dmg > 0 ? `-${dmg}` : `-0`;
    const isRedBurst = isDirectTrainer && dmg >= 25;

    if (isDirectTrainer) {
      // Replace previous trainer splat if accumulating consecutive direct hits!
      const existing = document.getElementById(`trainer-splat-${sideKey}`);
      if (existing && existing.remove) existing.remove();
    }

    const calloutHTML = callout
      ? `<div class="vfx-comic-callout ${callout === 'STRONG!' ? 'callout-strong' : 'callout-weak'}">${callout}</div>`
      : '';

    const node = this.spawnNode(
      `<div class="vfx-comic-splat ${isRedBurst ? 'splat-crimson' : 'splat-gold'}">
         <svg viewBox="0 0 120 120" class="splat-svg">
           <polygon points="60,4 73,28 101,14 91,42 118,54 93,71 108,98 78,91 64,117 48,92 18,104 29,74 4,60 28,44 16,17 46,29"
             fill="${isRedBurst ? '#ff1744' : '#ffca28'}" stroke="#1a1000" stroke-width="4.5" stroke-linejoin="round"/>
         </svg>
         <span class="splat-num">${valStr}</span>
       </div>
       ${calloutHTML}`,
      pt.x,
      pt.y - (isDirectTrainer ? 6 : 8),
      980
    );
    if (isDirectTrainer && node) node.id = `trainer-splat-${sideKey}`;
  },

  spawnStatPop(sideKey, laneIdx, atkDelta = 0, defDelta = 0) {
    if (this.isHeadless()) return;
    const pt = this.getSlotCenter(sideKey, laneIdx);
    if (atkDelta !== 0 || (atkDelta === 0 && defDelta === 0)) {
      const sign = atkDelta >= 0 ? '+' : '';
      const col = atkDelta >= 0 ? '#00e676' : '#ff5252';
      this.spawnNode(
        `<div class="vfx-stat-pop" style="color:${col};">${sign}${atkDelta}</div>`,
        pt.x - 36,
        pt.y + 24,
        900
      );
    }
    if (defDelta !== 0) {
      const sign = defDelta >= 0 ? '+' : '';
      const col = defDelta >= 0 ? '#00e676' : '#ff5252';
      this.spawnNode(
        `<div class="vfx-stat-pop" style="color:${col};">${sign}${defDelta}</div>`,
        pt.x + 36,
        pt.y + 24,
        900
      );
    }
  },

  playSmokePuff(sideKey, laneIdx, isRecall = false) {
    if (this.isHeadless()) return;
    const pt = this.getSlotCenter(sideKey, laneIdx);
    this.spawnNode(
      `<div class="vfx-smoke-puff ${isRecall ? 'smoke-recall' : 'smoke-ko'}">
         <span class="puff-c c1"></span>
         <span class="puff-c c2"></span>
         <span class="puff-c c3"></span>
         <span class="puff-c c4"></span>
       </div>`,
      pt.x,
      pt.y + 8,
      620
    );
  },

  /* =====================================================================
     4. MIRA, PROJÉTEIS E HABILIDADES ESPECÍFICAS
     ===================================================================== */
  showAbilityBanner(x, y, icon, title, color = '#ffd54f') {
    if (this.isHeadless()) return;
    this.spawnNode(
      `<div class="vfx-ability-banner" style="border-color:${color}; box-shadow:0 0 16px ${color}88;">
         <span class="vfx-ab-ico">${icon}</span>
         <span class="vfx-ab-txt">${title}</span>
       </div>`,
      x,
      y - 46,
      920
    );
  },

  showTargetLinkAndReticle(fromPt, toPt, color = '#ff5252', label = '') {
    if (this.isHeadless()) return;
    const dx = toPt.x - fromPt.x;
    const dy = toPt.y - fromPt.y;
    const dist = Math.max(10, Math.hypot(dx, dy));
    const angle = Math.atan2(dy, dx) * (180 / Math.PI);

    this.spawnNode(
      `<div class="vfx-aim-beam" style="width:${dist}px; transform:rotate(${angle}deg); background:linear-gradient(90deg, ${color}22 0%, ${color}dd 60%, #ffffff 100%); box-shadow:0 0 12px ${color};"></div>`,
      fromPt.x,
      fromPt.y,
      420,
      'vfx-origin-left'
    );

    this.spawnNode(
      `<div class="vfx-target-reticle" style="--ret-color:${color};">
         <svg viewBox="0 0 80 80">
           <circle cx="40" cy="40" r="30" fill="none" stroke="${color}" stroke-width="3" stroke-dasharray="10 6"/>
           <circle cx="40" cy="40" r="18" fill="${color}" fill-opacity="0.16" stroke="#ffffff" stroke-width="2"/>
         </svg>
         ${label ? `<div class="vfx-reticle-lbl" style="background:${color};">${label}</div>` : ''}
       </div>`,
      toPt.x,
      toPt.y,
      460
    );
  },

  async fireProjectile(fromPt, toPt, element = 'fire', opts = {}) {
    if (this.isHeadless()) return;
    const color = opts.color || this.getElementColor(element);
    const icon = opts.icon || this.getElementIcon(element);
    const dur = opts.duration || 220;
    const dx = toPt.x - fromPt.x;
    const dy = toPt.y - fromPt.y;
    const angle = Math.atan2(dy, dx) * (180 / Math.PI);

    const proj = this.spawnNode(
      `<div class="vfx-projectile" style="--proj-color:${color};">
         <div class="vfx-proj-tail" style="background:linear-gradient(90deg, transparent, ${color}, #fff); transform:rotate(${angle}deg);"></div>
         <div class="vfx-proj-head" style="box-shadow:0 0 18px ${color}, 0 0 32px ${color}; border-color:#fff; background:radial-gradient(circle, #fff 15%, ${color} 75%);">
           <span>${icon}</span>
         </div>
       </div>`,
      fromPt.x,
      fromPt.y,
      dur + 70
    );

    if (proj && proj.animate) {
      proj.animate(
        [
          { transform: 'translate(-50%, -50%) scale(0.75)', left: `${fromPt.x}px`, top: `${fromPt.y}px` },
          { transform: 'translate(-50%, -50%) scale(1.2)', left: `${toPt.x}px`, top: `${toPt.y}px` }
        ],
        { duration: dur, easing: 'cubic-bezier(0.22, 0.8, 0.36, 1)', fill: 'forwards' }
      );
    }
    await this.sleep(dur);
  },

  spawnImpactBurst(pt, element = 'fire', opts = {}) {
    if (this.isHeadless()) return;
    const color = opts.color || this.getElementColor(element);
    let sparksHTML = '';
    for (let i = 0; i < 8; i++) {
      const ang = (i * 45) * (Math.PI / 180);
      const tx = Math.cos(ang) * 44;
      const ty = Math.sin(ang) * 44;
      sparksHTML += `<span class="vfx-spark" style="--tx:${tx}px; --ty:${ty}px; background:${i % 2 === 0 ? '#ffffff' : color}; box-shadow:0 0 8px ${color};"></span>`;
    }

    const slashSVG = opts.doubleSlash ? `
      <svg class="vfx-slash-svg" viewBox="0 0 100 100">
        <path d="M12,86 Q50,44 88,14" stroke="#ffffff" stroke-width="7" stroke-linecap="round" fill="none"/>
        <path d="M12,86 Q50,44 88,14" stroke="${color}" stroke-width="13" stroke-linecap="round" fill="none" opacity="0.55"/>
        <path d="M14,16 Q50,54 86,86" stroke="#ffffff" stroke-width="6" stroke-linecap="round" fill="none"/>
      </svg>
    ` : `
      <svg class="vfx-slash-svg" viewBox="0 0 100 100">
        <path d="M12,84 Q48,42 88,14" stroke="${color}" stroke-width="14" stroke-linecap="round" fill="none" opacity="0.6"/>
        <path d="M12,84 Q48,42 88,14" stroke="#ffffff" stroke-width="6" stroke-linecap="round" fill="none"/>
      </svg>
    `;

    this.spawnNode(
      `<div class="vfx-impact-wrap">
         <div class="vfx-shockwave" style="border-color:${color}; box-shadow:0 0 20px ${color}, inset 0 0 14px ${color};"></div>
         ${slashSVG}
         ${sparksHTML}
       </div>`,
      pt.x,
      pt.y,
      500
    );

    if (opts.hasArmor) {
      this.spawnNode(`<div class="vfx-armor-dome">🛡️</div>`, pt.x, pt.y - 8, 560);
    }
  },

  async playSimultaneousClashVFX(laneIdx, pUnit, eUnit, dmgToEnemy, dmgToPlayer, calloutOnEnemy, calloutOnPlayer) {
    if (this.isHeadless()) return;
    const pPt = this.getSlotCenter('player', laneIdx);
    const ePt = this.getSlotCenter('enemy', laneIdx);
    const midPt = { x: (pPt.x + ePt.x) * 0.5, y: (pPt.y + ePt.y) * 0.5 };

    const pDom = document.getElementById(`unit-player-${laneIdx}`);
    const eDom = document.getElementById(`unit-enemy-${laneIdx}`);
    if (pDom && pDom.animate) {
      pDom.animate([
        { transform: 'translateY(0) scale(1)' },
        { transform: `translateY(${(midPt.y - pPt.y) * 0.45}px) scale(1.14)` },
        { transform: 'translateY(0) scale(1)' }
      ], { duration: 320, easing: 'cubic-bezier(0.2, 0.85, 0.35, 1)' });
    }
    if (eDom && eDom.animate) {
      eDom.animate([
        { transform: 'translateY(0) scale(1)' },
        { transform: `translateY(${(midPt.y - ePt.y) * 0.45}px) scale(1.14)` },
        { transform: 'translateY(0) scale(1)' }
      ], { duration: 320, easing: 'cubic-bezier(0.2, 0.85, 0.35, 1)' });
    }

    await this.sleep(150);
    this.spawnImpactBurst(ePt, pUnit.element, { doubleSlash: calloutOnEnemy === 'WEAK!' });
    this.spawnImpactBurst(pPt, eUnit.element, { doubleSlash: calloutOnPlayer === 'WEAK!' });
    this.spawnComicDamageSplat('enemy', laneIdx, dmgToEnemy, calloutOnEnemy, false);
    this.spawnComicDamageSplat('player', laneIdx, dmgToPlayer, calloutOnPlayer, false);
    this.screenShake(false);
    await this.sleep(240);
  },

  async playAttackSequence({ attackerKey, defenderKey, laneIdx, atkUnit, defUnit, isDirectTrainer, modAtk = 0, isSharpshoot = false, cumulativeDmg = null, callout = '' }) {
    if (this.isHeadless()) return;

    const fromPt = this.getSlotCenter(attackerKey, laneIdx);
    const toPt = isDirectTrainer
      ? this.getTrainerCenter(defenderKey)
      : this.getSlotCenter(defenderKey, laneIdx);

    const color = this.getElementColor(atkUnit.element);
    const atkDom = document.getElementById(`unit-${attackerKey}-${laneIdx}`);
    if (atkDom && atkDom.animate) {
      const dx = (toPt.x - fromPt.x) * 0.28;
      const dy = (toPt.y - fromPt.y) * 0.28;
      atkDom.animate(
        [
          { transform: 'translate(0, 0) scale(1)' },
          { transform: `translate(${dx}px, ${dy}px) scale(1.16)` },
          { transform: 'translate(0, 0) scale(1)' }
        ],
        { duration: 320, easing: 'cubic-bezier(0.2, 0.85, 0.35, 1)' }
      );
    }

    if (isSharpshoot) {
      this.showAbilityBanner(fromPt.x, fromPt.y, '🎯', 'Sharpshooting!', '#ffeb3b');
    }
    this.showTargetLinkAndReticle(fromPt, toPt, isDirectTrainer ? '#ff5252' : color, isSharpshoot ? '🎯 1º!' : '');
    await this.sleep(90);

    await this.fireProjectile(fromPt, toPt, atkUnit.element, {
      color: isSharpshoot ? '#ffeb3b' : color,
      icon: isSharpshoot ? '🎯' : this.getElementIcon(atkUnit.element),
      duration: isSharpshoot ? 170 : 210
    });

    this.spawnImpactBurst(toPt, atkUnit.element, {
      color: modAtk > 0 ? '#00e676' : color,
      doubleSlash: modAtk > 0 || isDirectTrainer
    });

    if (cumulativeDmg !== null) {
      this.spawnComicDamageSplat(defenderKey, laneIdx, cumulativeDmg, callout, isDirectTrainer);
    }

    if (isDirectTrainer) {
      this.pulseTrainerHit(defenderKey);
      this.screenShake(true);
    } else if (modAtk > 0) {
      this.screenShake(false);
    }
  },

  async playSavagePierceVFX(attackerKey, defenderKey, laneIdx, abilityName, power) {
    if (this.isHeadless()) return;
    const lanePt = laneIdx !== null ? this.getSlotCenter(attackerKey, laneIdx) : this.getTrainerCenter(attackerKey);
    const trainerPt = this.getTrainerCenter(defenderKey);
    this.showAbilityBanner(lanePt.x, lanePt.y, '🩸', `${abilityName || 'Savage'} (-${power})`, '#ff4081');
    await this.fireProjectile(lanePt, trainerPt, 'dragon', { color: '#ff1744', icon: '🩸', duration: 210 });
    this.spawnImpactBurst(trainerPt, 'fire', { color: '#ff1744', doubleSlash: true });
    this.spawnComicDamageSplat(defenderKey, 0, power, '', true);
    this.pulseTrainerHit(defenderKey);
    this.screenShake(false);
  },

  async playOverheatBuffVFX(actorKey, casterLaneIdx, targetLanes, abilityName, atkVal = 0, defVal = 0) {
    if (this.isHeadless()) return;
    const srcPt = casterLaneIdx !== null ? this.getSlotCenter(actorKey, casterLaneIdx) : this.getTrainerCenter(actorKey);
    if (abilityName) this.showAbilityBanner(srcPt.x, srcPt.y, '✨', abilityName, '#ffab00');
    const promises = targetLanes.map(async (l) => {
      const dst = this.getSlotCenter(actorKey, l);
      if (casterLaneIdx !== null && l !== casterLaneIdx) {
        await this.fireProjectile(srcPt, dst, 'fire', { color: '#ffca28', icon: '✨', duration: 180 });
      }
      this.spawnStatPop(actorKey, l, atkVal, defVal);
    });
    await Promise.all(promises);
  },

  async playHealWaveVFX(actorKey, casterLaneIdx, targetLanes, abilityName, healAmt) {
    if (this.isHeadless()) return;
    const srcPt = casterLaneIdx !== null ? this.getSlotCenter(actorKey, casterLaneIdx) : this.getTrainerCenter(actorKey);
    if (abilityName) this.showAbilityBanner(srcPt.x, srcPt.y, '💚', `${abilityName}`, '#00e676');
    const promises = targetLanes.map(async (l) => {
      const dst = this.getSlotCenter(actorKey, l);
      if (casterLaneIdx !== null && casterLaneIdx !== l) {
        await this.fireProjectile(srcPt, dst, 'plant', { color: '#00e676', icon: '💚', duration: 180 });
      }
      this.spawnStatPop(actorKey, l, 0, healAmt);
    });
    await Promise.all(promises);
  },

  async playPoisonVFX(casterKey, casterLaneIdx, victimKey, victimLaneIdx, abilityName, power, isTick = false) {
    if (this.isHeadless()) return;
    const isTrainerTarget = (victimLaneIdx === null || victimLaneIdx === undefined);
    const dst = isTrainerTarget ? this.getTrainerCenter(victimKey) : this.getSlotCenter(victimKey, victimLaneIdx);
    if (!isTick && casterKey !== null && casterLaneIdx !== null) {
      const src = this.getSlotCenter(casterKey, casterLaneIdx);
      this.showAbilityBanner(src.x, src.y, '☠️', `${abilityName || 'Poison'} (-${power}/t)`, '#ea80fc');
      await this.fireProjectile(src, dst, 'mystic', { color: '#d500f9', icon: '☠️', duration: 220 });
    }
    this.spawnNode(
      `<div class="vfx-poison-cloud"><span class="p-skull">☠️</span></div>`,
      dst.x, dst.y, 680
    );
    if (isTrainerTarget) {
      this.pulseTrainerHit(victimKey);
    }
    if (isTick) {
      this.spawnComicDamageSplat(victimKey, victimLaneIdx, power, isTrainerTarget ? '☠️ VENENO' : '', isTrainerTarget);
    }
  },

  async playExecutionVFX(casterKey, casterLaneIdx, oppKey, killedLanes, abilityName) {
    if (this.isHeadless()) return;
    if (casterKey && casterLaneIdx !== null) {
      const src = this.getSlotCenter(casterKey, casterLaneIdx);
      this.showAbilityBanner(src.x, src.y, '💀', abilityName || 'Destroy!', '#ff1744');
    }
    for (const l of killedLanes) {
      const dst = this.getSlotCenter(oppKey, l);
      this.spawnNode(`<div class="vfx-execution-strike"><div class="exec-beam"></div><div class="exec-skull">💀</div></div>`, dst.x, dst.y, 680);
    }
    if (killedLanes.length) {
      this.screenShake(true);
      await this.sleep(220);
    }
  },

  async playBounceVortexVFX(oppKey, laneIdx, abilityName) {
    if (this.isHeadless()) return;
    const dst = this.getSlotCenter(oppKey, laneIdx);
    if (abilityName) this.showAbilityBanner(dst.x, dst.y, '🌀', abilityName, '#00e5ff');
    this.spawnNode(`<div class="vfx-vortex-spin">🌀</div>`, dst.x, dst.y, 620);
    await this.sleep(220);
  },

  async playTempestLightningVFX(oppKey, hitLanes, cardName) {
    if (this.isHeadless()) return;
    const centerPt = this.getSlotCenter(oppKey, 1);
    this.showAbilityBanner(centerPt.x, centerPt.y - 20, '⚡', cardName || 'Tempest!', '#ffeb3b');
    hitLanes.forEach(l => {
      const dst = this.getSlotCenter(oppKey, l);
      this.spawnImpactBurst(dst, 'electric', { color: '#ffeb3b', doubleSlash: true });
    });
    this.screenShake(true);
  },

  async playEvolutionPillarVFX(actorKey, laneIdx, stageNum, color = '#00e5ff') {
    if (this.isHeadless()) return;
    const pt = this.getSlotCenter(actorKey, laneIdx);
    this.spawnNode(
      `<div class="vfx-evo-pillar" style="--evo-color:${color};">
         <div class="evo-beam"></div>
         <div class="evo-ring"></div>
       </div>`,
      pt.x, pt.y, 720
    );
  },

  async playSacrificeMeteorVFX(actorKey, oppKey, laneIdx, dmg) {
    if (this.isHeadless()) return;
    const src = this.getSlotCenter(actorKey, laneIdx);
    const dst = this.getTrainerCenter(oppKey);
    await this.fireProjectile(src, dst, 'fire', { color: '#ff3d00', icon: '☄️', duration: 250 });
    this.spawnImpactBurst(dst, 'fire', { color: '#ff3d00', doubleSlash: true });
    this.spawnComicDamageSplat(oppKey, 0, dmg, '', true);
    this.pulseTrainerHit(oppKey);
    this.screenShake(true);
  }
};
