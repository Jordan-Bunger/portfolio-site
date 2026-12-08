/**
 * TutorialGuide — Interactive 6-Step Souls-Like Onboarding with 6-Locale Spoken Scripts
 *
 * Tracks real-time mastery of 3D fluid locomotion, cavitation dodge, 3-hit combo,
 * Piezo-Deflect parry, lock-on combat, and Droste strange-loop traversal.
 * Dynamically adapts every button prompt between Xbox Controller and KB + Mouse,
 * and supplies localized Translator Relay narration across en, de, es, ja, zh, ko.
 */

export const TUTORIAL_STEPS = Object.freeze([
  {
    id: 'swim',
    title: '3D Fluid Locomotion',
    kbm: 'Hold [W A S D] to glide and [Space] / [C] to ascend or descend in dense fluid.',
    gamepad: 'Move with [Left Stick] and hold [A] / [LT] to ascend or descend in dense fluid.',
    hint: 'Click the canvas for pointer-lock mouse look, or use [Right Stick] on Xbox.',
    voice: {
      en: 'Resonant link established. Glide through the abyssal fluid and adjust depth to calibrate your silicate fins.',
      de: 'Resonanzverbindung aktiv. Gleite durch das dichte Fluid und steige auf oder ab, um deine Flossen zu kalibrieren.',
      es: 'Enlace resonante activo. Deslízate por el fluido abisal y asciende o desciende para calibrar tus aletas.',
      ja: '共鳴リンク確立。流体の中を滑空し、上昇と下降で珪素フィンを調整してください。',
      zh: '共振链路已建立。在深海流体中滑行并上下浮潜，校准你的硅基翼鳍。',
      ko: '공명 링크 연결됨. 심해 유체 속에서 활공하며 상승과 하강으로 지느러미를 보정하세요.',
    },
  },
  {
    id: 'dodge',
    title: 'Cavitation Impulse Dodge',
    kbm: 'Press [Shift] while moving to hydro-dash with invulnerability frames.',
    gamepad: 'Press [B] while moving to hydro-dash with invulnerability frames.',
    hint: 'Dashing leaves a cavitation ring and consumes Piezo-Charge.',
    voice: {
      en: 'Trigger a cavitation impulse dash to slip cleanly through incoming strikes with invulnerability frames.',
      de: 'Löse einen Kavitations-Impuls aus, um Angriffen mit Unverwundbarkeit auszuweichen.',
      es: 'Activa el impulso de cavitación para esquivar ataques con fotogramas de invulnerabilidad.',
      ja: 'キャビテーション回避を発動し、無敵時間で敵の攻撃をすり抜けてください。',
      zh: '触发空化冲刺闪避，利用无敌帧穿透敌方攻击。',
      ko: '캐비테이션 회피를 발동해 무적 프레임으로 적의 공격을 피하세요.',
    },
  },
  {
    id: 'combo',
    title: '3-Hit Piezo Combo',
    kbm: 'Tap [Left Click] 3 times in rhythm to chain into the extended Piezo-Lance.',
    gamepad: 'Tap [RB] 3 times in rhythm to chain into the extended Piezo-Lance.',
    hint: 'Attacking right after a dodge performs a lunging Cavitation Dash-Strike.',
    voice: {
      en: 'Chain three rhythmic piezo slashes to finish with a piercing Piezo-Lance.',
      de: 'Verkette drei rhythmische Piezo-Schläge zur durchschlagenden Piezo-Lanze.',
      es: 'Encadena tres cortes piezoeléctricos en ritmo para rematar con la Lanza Piezo.',
      ja: 'リズムよく3連ピエゾ斬撃を繋ぎ、貫通するピエゾランスを放ちましょう。',
      zh: '有节奏地连击三次压电斩，终结技将释放贯穿压电枪。',
      ko: '리듬에 맞춰 3연속 피에조 베기를 이어 관통 피에조 창으로 마무리하세요.',
    },
  },
  {
    id: 'parry',
    title: 'Piezo-Deflect (Resonant Parry)',
    kbm: 'Press [E] to raise your golden crystal barrier dome.',
    gamepad: 'Press [LB] to raise your golden crystal barrier dome.',
    hint: 'Time it right before a Shard Stalker lunge or Sentinel wave to Stagger & refund +50 Charge!',
    voice: {
      en: 'Raise your golden Piezo-Deflect dome right before impact to stagger hostiles and refund fifty charge.',
      de: 'Aktiviere die goldene Piezo-Abwehr kurz vor dem Treffer, um Gegner zu taumeln und Ladung zurückzugewinnen.',
      es: 'Alza tu cúpula dorada justo antes del impacto para aturdir al enemigo y recuperar carga.',
      ja: '攻撃直前に黄金のピエゾ反射ドームを展開し、敵を怯ませてチャージを回復しましょう。',
      zh: '在攻击命中瞬间展开金色压电弹反护盾，震晕敌人并返还充能。',
      ko: '공격 직전에 황금 피에조 반사 방벽을 펼쳐 적을 경직시키고 충전을 회복하세요.',
    },
  },
  {
    id: 'lockon',
    title: 'Spatial Lock-On & Strike',
    kbm: 'Press [Tab] (or Middle Click) to lock onto a Shard Stalker and land a strike.',
    gamepad: 'Click [R3] (Right Stick) to lock onto a Shard Stalker and strike with [RB] or [RT].',
    hint: 'Staggered crystals pulse gold and take 1.75× critical damage.',
    voice: {
      en: 'Lock onto a nearby Shard Stalker to orient your chassis in three dimensions and shatter its carapace.',
      de: 'Visiere einen Splitterpirscher an, um dein Chassis dreidimensional auszurichten und zuzuschlagen.',
      es: 'Fija un Acechador de Esquirlas para orientar tu chasis en tres dimensiones y fracturarlo.',
      ja: 'シャードストーカーをロックオンし、三次元戦闘で結晶殻を粉砕してください。',
      zh: '锁定附近的裂片潜行者，在三维空间中精准切入并击碎其晶体外壳。',
      ko: '파편 추적자를 록온하여 3차원 공간에서 정확히 타격하세요.',
    },
  },
  {
    id: 'droste',
    title: 'Droste Strange-Loop & Plunge',
    kbm: 'Swim into the glowing cyan live-camera portal ring in the trench, then press [RMB] / [F] to Plunge Slam!',
    gamepad: 'Swim into the glowing cyan live-camera portal ring, then press [RT] to Plunge Slam the Sentinel!',
    hint: 'Completing this unlocks The Crystalline Nexus at the Resonant Monolith!',
    voice: {
      en: 'Swim through the cyan Droste portal to fold upward with momentum, then unleash a Plunge Slam. Completing this unseals The Crystalline Nexus.',
      de: 'Schwimme durch das cyanfarbene Droste-Portal für einen Sturzschlag. Danach öffnet sich der Kristalline Nexus am Monolithen.',
      es: 'Cruza el portal Droste cian para ejecutar un impacto en picada y desbloquear el Nexo Cristalino.',
      ja: 'シアンのドロステ・ポータルをくぐり落下攻撃を決めましょう。完了すると結晶ネクサスが解放されます。',
      zh: '穿过青色德罗斯特传送门获得动量并施放坠落重击，完成后将在共鸣巨石解锁晶簇枢纽。',
      ko: '청록색 드로스테 포털을 통과해 낙하 강타를 발동하세요. 완료하면 결정 넥서스가 개방됩니다.',
    },
  },
]);

export const NEXUS_VOICE_LINES = Object.freeze({
  unlocked: {
    en: 'Tutorial complete. The Crystalline Nexus is now unsealed at the Resonant Monolith.',
    de: 'Tutorial abgeschlossen. Der Kristalline Nexus ist nun am Resonanzmonolithen geöffnet.',
    es: 'Tutorial completado. El Nexo Cristalino ya está abierto en el Monolito Resonante.',
    ja: 'チュートリアル完了。共鳴モノリスから結晶ネクサスへ移動できるようになりました。',
    zh: '教学完成。晶簇枢纽现已在共鸣巨石处解封。',
    ko: '튜토리얼 완료. 공명 모놀리스에서 결정 넥서스가 개방되었습니다.',
  },
  welcomeNexus: {
    en: 'Welcome to The Crystalline Nexus. Tune your five silicon axes at the central lattice, spar to the west, commune with the Archivist to the east, or choose your Depth at the northern conduit.',
    de: 'Willkommen im Kristallinen Nexus. Stimme deine fünf Achsen am Gitter ab, trainiere im Westen, sprich mit dem Archivar im Osten oder wähle deine Tiefe im Norden.',
    es: 'Bienvenido al Nexo Cristalino. Ajusta tus cinco ejes en la red central, entrena al oeste, consulta al Archivista al este o elige tu Profundidad al norte.',
    ja: '結晶ネクサスへようこそ。中央の格子で5つの珪素能力を強化し、西で訓練、東で記録者と対話、北の導管で深度を選択できます。',
    zh: '欢迎来到晶簇枢纽。在中央晶格强化五大硅基属性，西侧可安全演练弹反与坠击，东侧拜访记录者，北侧传送门可选择无尽深度。',
    ko: '결정 넥서스에 오신 것을 환영합니다. 중앙 격자에서 5대 능력을 강화하고, 서쪽에서 훈련, 동쪽에서 기록자와 대화, 북쪽에서 깊이를 선택하세요.',
  },
});

export class TutorialGuide {
  constructor() {
    this.enabled = true;
    this.completed = false;
    this.stepIndex = 0;
    this._moveAccum = 0;
    this._vertAccum = 0;
  }

  toggle() {
    this.enabled = !this.enabled;
    return this.enabled;
  }

  skip() {
    this.completed = true;
    this.enabled = false;
  }

  reset() {
    this.enabled = true;
    this.completed = false;
    this.stepIndex = 0;
    this._moveAccum = 0;
    this._vertAccum = 0;
  }

  getCurrentStep() {
    if (this.completed) return null;
    return TUTORIAL_STEPS[this.stepIndex] || null;
  }

  getVoiceLineForStep(step, locale = 'en') {
    if (!step?.voice) return '';
    return step.voice[locale] || step.voice.en || '';
  }

  recordEvent(type, payload = {}) {
    if (!this.enabled || this.completed) return false;
    const step = this.getCurrentStep();
    if (!step) return false;

    let advance = false;
    if (step.id === 'swim' && type === 'move') {
      this._moveAccum += payload.horiz || 0;
      this._vertAccum += payload.vert || 0;
      if (this._moveAccum >= 0.45 && this._vertAccum >= 0.25) {
        advance = true;
      }
    } else if (step.id === 'dodge' && type === 'dodge') {
      advance = true;
    } else if (step.id === 'combo' && type === 'attack' && payload.comboStep >= 3) {
      advance = true;
    } else if (step.id === 'parry' && type === 'parry') {
      advance = true;
    } else if (step.id === 'lockon' && type === 'hit' && payload.lockedOn) {
      advance = true;
    } else if (step.id === 'droste' && type === 'drosteLoop') {
      advance = true;
    }

    if (advance) {
      this.stepIndex += 1;
      if (this.stepIndex >= TUTORIAL_STEPS.length) {
        this.completed = true;
      }
      return true;
    }
    return false;
  }

  getSnapshot(activeDevice = 'kbm') {
    const step = this.getCurrentStep();
    return {
      enabled: this.enabled,
      completed: this.completed,
      stepIndex: this.stepIndex,
      total: TUTORIAL_STEPS.length,
      step: step
        ? {
            ...step,
            instruction: activeDevice === 'gamepad' ? step.gamepad : step.kbm,
          }
        : null,
    };
  }
}
