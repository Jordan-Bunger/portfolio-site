/**
 * TutorialGuide — Standalone Level 0 Strictly One-at-a-Time Control Sequence (P11.2)
 *
 * Introduces EVERY control from `src/game/underfluid/README.md` strictly one-at-a-time
 * with cumulative unlocking: controls from steps 0..stepIndex stay active while later
 * controls remain gated inside Level 0 until introduced.
 *
 * Dynamically adapts every button prompt between Xbox Controller and KB + Mouse,
 * and supplies localized Translator Relay narration across en, de, es, fr, pt-BR, ja, zh, ko.
 */

export const TUTORIAL_STEPS = Object.freeze([
  {
    id: 'look',
    controlKey: 'look',
    title: '01 · Camera Look',
    kbm: 'Click the canvas (or Right-Drag) and sweep the mouse to look around the Calibration Chamber.',
    gamepad: 'Tilt [Right Stick] to sweep the camera around the Calibration Chamber.',
    hint: 'Pointer-lock mouse look keeps 360° fluid steering smooth.',
    hintGamepad: 'Smooth Right Stick sweeps keep 360° fluid steering locked on target.',
    voiceKbm: {
      en: 'Calibration Chamber online. Click the canvas and sweep your mouse to orient your sensors.',
    },
    voiceGamepad: {
      en: 'Calibration Chamber online. Tilt the Right Stick to orient your sensors.',
    },
    voice: {
      en: 'Calibration Chamber online. Sweep your camera with the mouse or Right Stick to orient your sensors.',
      de: 'Kalibrierungskammer aktiv. Bewege die Kamera mit der Maus oder dem rechten Stick.',
      es: 'Cámara de calibración activa. Mueve la cámara con el ratón o el stick derecho.',
      fr: 'Chambre de calibration active. Orientez la caméra à la souris ou au stick droit.',
      'pt-BR': 'Câmara de calibração ativa. Mova a câmera com o mouse ou o analógico direito.',
      ja: '較正チャンバー起動。マウスまたは右スティックで視点を動かしてください。',
      zh: '校准室已上线。移动鼠标或右摇杆环顾四周以校准传感器。',
      ko: '보정실 가동. 마우스나 오른쪽 스틱으로 카메라를 돌려 주변을 확인하세요.',
    },
  },
  {
    id: 'move',
    controlKey: 'move',
    title: '02 · 3D Fluid Locomotion',
    kbm: 'Hold [W A S D] to glide horizontally through the dense abyssal fluid.',
    gamepad: 'Push [Left Stick] to glide horizontally through the dense abyssal fluid.',
    hint: 'Movement is always camera-relative.',
    voiceKbm: {
      en: 'Good. Now hold W, A, S, or D to glide forward and strafe.',
    },
    voiceGamepad: {
      en: 'Good. Now push the Left Stick to glide forward and strafe.',
    },
    voice: {
      en: 'Good. Now hold W, A, S, D or push the Left Stick to glide forward and strafe.',
      de: 'Gut. Halte nun W, A, S, D oder bewege den linken Stick zum Gleiten.',
      es: 'Bien. Ahora mantén W, A, S, D o mueve el stick izquierdo para deslizarte.',
      fr: 'Bien. Maintenez W, A, S, D ou poussez le stick gauche pour glisser.',
      'pt-BR': 'Ótimo. Agora segure W, A, S, D ou mova o analógico esquerdo para deslizar.',
      ja: '良好です。W A S Dキーまたは左スティックで水平に滑空しましょう。',
      zh: '很好。按住 W A S D 或推动左摇杆在流体中水平滑行。',
      ko: '좋습니다. 이제 W A S D 또는 왼쪽 스틱으로 수평 활공하세요.',
    },
  },
  {
    id: 'ascend',
    controlKey: 'ascend',
    title: '03 · Ascend Vertically',
    kbm: 'Hold [Space] to ascend vertically through the fluid column.',
    gamepad: 'Hold [A] to ascend vertically through the fluid column.',
    hint: 'Vertical trim lets you climb over attacks and reach upper conduits.',
    voiceKbm: {
      en: 'Hold Space to rise upward through the fluid column.',
    },
    voiceGamepad: {
      en: 'Hold A to rise upward through the fluid column.',
    },
    voice: {
      en: 'Hold Space or A to rise upward through the fluid column.',
      de: 'Halte Leertaste oder A, um im Fluid aufzusteigen.',
      es: 'Mantén Espacio o A para ascender por la columna de fluido.',
      fr: 'Maintenez Espace ou A pour monter dans le fluide.',
      'pt-BR': 'Segure Espaço ou A para subir na coluna de fluido.',
      ja: 'SpaceキーまたはAボタン長押しで上昇しましょう。',
      zh: '按住空格键或 A 键在流体中垂直上升。',
      ko: 'Space 또는 A 버튼을 길게 눌러 상승하세요.',
    },
  },
  {
    id: 'descend',
    controlKey: 'descend',
    title: '04 · Descend Vertically',
    kbm: 'Hold [C] to dive downward through the fluid column.',
    gamepad: 'Hold [LT] to dive downward through the fluid column.',
    hint: 'Combine [Space] and [C] for full 6-degree 3D traversal.',
    hintGamepad: 'Combine [A] and [LT] for full 6-degree 3D traversal.',
    voiceKbm: {
      en: 'Now hold C to dive back down.',
    },
    voiceGamepad: {
      en: 'Now hold Left Trigger to dive back down.',
    },
    voice: {
      en: 'Now hold C or Left Trigger to dive back down.',
      de: 'Halte nun C oder LT, um abzutauchen.',
      es: 'Ahora mantén C o LT para sumergirte hacia abajo.',
      fr: 'Maintenez maintenant C ou LT pour plonger vers le bas.',
      'pt-BR': 'Agora segure C ou LT para mergulhar para baixo.',
      ja: '次はCキーまたはLT長押しで下降してみましょう。',
      zh: '现在按住 C 键或 LT 向下潜航。',
      ko: '이제 C 키 또는 LT를 길게 눌러 하강하세요.',
    },
  },
  {
    id: 'dodge',
    controlKey: 'dodge',
    title: '05 · Cavitation Impulse Dodge',
    kbm: 'Press [Shift] while moving to hydro-dash with invulnerability frames.',
    gamepad: 'Press [B] while moving to hydro-dash with invulnerability frames.',
    hint: 'Dashing leaves a cavitation ring and consumes Piezo-Charge.',
    voiceKbm: {
      en: 'Press Shift to trigger a cavitation impulse dash with invulnerability frames.',
    },
    voiceGamepad: {
      en: 'Press B to trigger a cavitation impulse dash with invulnerability frames.',
    },
    voice: {
      en: 'Press Shift or B to trigger a cavitation impulse dash with invulnerability frames.',
      de: 'Drücke Shift oder B für einen Kavitations-Impuls mit Unverwundbarkeit.',
      es: 'Pulsa Shift o B para realizar un impulso de cavitación con invulnerabilidad.',
      fr: 'Appuyez sur Maj ou B pour effectuer une esquive par cavitation.',
      'pt-BR': 'Pressione Shift ou B para disparar uma esquiva de cavitação.',
      ja: 'ShiftキーまたはBボタンで無敵時間付きのキャビテーション回避を発動しましょう。',
      zh: '按 Shift 或 B 键触发带无敌帧的空化冲刺闪避。',
      ko: 'Shift 또는 B 버튼으로 무적 프레임이 있는 캐비테이션 회피를 발동하세요.',
    },
  },
  {
    id: 'lightCombo',
    controlKey: 'lightCombo',
    title: '06 · Light Piezo-Slash (3-Hit Combo)',
    kbm: 'Tap [Left Click] 3 times in rhythm to complete the 3-hit Piezo-Lance combo.',
    gamepad: 'Tap [RB] 3 times in rhythm to complete the 3-hit Piezo-Lance combo.',
    hint: 'Attacking right after a dodge performs a lunging Cavitation Dash-Strike.',
    voiceKbm: {
      en: 'Tap Left Click three times in rhythm to chain into the piercing Piezo-Lance.',
    },
    voiceGamepad: {
      en: 'Tap Right Bumper three times in rhythm to chain into the piercing Piezo-Lance.',
    },
    voice: {
      en: 'Tap Left Click or RB three times in rhythm to chain into the piercing Piezo-Lance.',
      de: 'Drücke dreimal Linksklick oder RB im Rhythmus für die 3er-Piezo-Kombo.',
      es: 'Pulsa Clic Izquierdo o RB tres veces con ritmo para completar el combo de 3 golpes.',
      fr: 'Cliquez gauche ou appuyez sur RB trois fois en rythme pour le combo Piezo.',
      'pt-BR': 'Clique com o botão esquerdo ou RB três vezes em ritmo para o combo de 3 golpes.',
      ja: '左クリックまたはRBをリズムよく3回押してピエゾランス連撃を決めましょう。',
      zh: '有节奏地连按三次左键或 RB，释放贯穿压电枪三连击。',
      ko: '좌클릭 또는 RB를 리듬에 맞춰 3번 눌러 3연속 피에조 콤보를 완성하세요.',
    },
  },
  {
    id: 'heavyPulse',
    controlKey: 'heavyPulse',
    title: '07 · Heavy Shatter / Ranged Pulse',
    kbm: 'Press [Right Click], [F], or [X] to unleash a Heavy Shatter or Ranged Pulse.',
    gamepad: 'Press [RT] to unleash a Heavy Shatter or Biome Ranged Pulse.',
    hint: 'Heavy strikes shatter armor and stagger targets.',
    voiceKbm: {
      en: 'Press Right Click, F, or X to fire a heavy shatter or ranged pulse.',
    },
    voiceGamepad: {
      en: 'Press Right Trigger to fire a heavy shatter or ranged pulse.',
    },
    voice: {
      en: 'Press Right Click, F, X, or Right Trigger to fire a heavy shatter or ranged pulse.',
      de: 'Drücke Rechtsklick, F, X oder RT für einen schweren Impulsschlag.',
      es: 'Pulsa Clic Derecho, F, X o RT para lanzar un pulso pesado.',
      fr: 'Appuyez sur Clic Droit, F, X ou RT pour libérer une impulsion lourde.',
      'pt-BR': 'Pressione Botão Direito, F, X ou RT para disparar um pulso pesado.',
      ja: '右クリック・F・XまたはRTでヘビーシャッター・遠距離パルスを放ちましょう。',
      zh: '按右键、F、X 或 RT 释放重击粉碎或远程脉冲。',
      ko: '우클릭, F, X 또는 RT로 강공격 또는 원거리 펄스를 발사하세요.',
    },
  },
  {
    id: 'parry',
    controlKey: 'parry',
    title: '08 · Piezo-Deflect (Resonant Parry)',
    kbm: 'Press [E] to raise your golden Piezo-Deflect barrier dome.',
    gamepad: 'Press [LB] to raise your golden Piezo-Deflect barrier dome.',
    hint: 'Timed right before an enemy wave, Parry staggers hostiles & refunds +50 Charge!',
    voiceKbm: {
      en: 'Press E to project your golden Piezo-Deflect parry dome.',
    },
    voiceGamepad: {
      en: 'Press Left Bumper to project your golden Piezo-Deflect parry dome.',
    },
    voice: {
      en: 'Press E or LB to project your golden Piezo-Deflect parry dome.',
      de: 'Drücke E oder LB, um die goldene Piezo-Abwehrkuppel zu aktivieren.',
      es: 'Pulsa E o LB para desplegar tu cúpula dorada de desvío.',
      fr: 'Appuyez sur E ou LB pour déployer votre dôme de parade doré.',
      'pt-BR': 'Pressione E ou LB para erguer sua cúpula dourada de aparo.',
      ja: 'EキーまたはLBで黄金のピエゾ反射ドームを展開しましょう。',
      zh: '按 E 键或 LB 展开金色压电弹反护盾。',
      ko: 'E 키 또는 LB로 황금 피에조 반사 방벽을 전개하세요.',
    },
  },
  {
    id: 'lockon',
    controlKey: 'lockon',
    title: '09 · Spatial Lock-On',
    kbm: 'Press [Tab] (or Middle Click) near the Resonance Dummy to lock on in 3D space.',
    gamepad: 'Click [R3] (Right Stick) near the Resonance Dummy to lock on in 3D space.',
    hint: 'Lock-on keeps your chassis oriented toward submerged threats in 3D space.',
    voiceKbm: {
      en: 'Swim toward the Resonance Dummy and press Tab or Middle Click to lock on.',
    },
    voiceGamepad: {
      en: 'Swim toward the Resonance Dummy and click the Right Stick to lock on.',
    },
    voice: {
      en: 'Swim toward the Resonance Dummy and press Tab, Middle Click, or R3 to lock on.',
      de: 'Schwimme zur Attrappe und drücke Tab, Mittelklick oder R3 zum Anvisieren.',
      es: 'Acércate al señuelo y pulsa Tab, Clic Central o R3 para fijar el objetivo.',
      fr: 'Approchez du mannequin et appuyez sur Tab, Clic Molette ou R3 pour verrouiller.',
      'pt-BR': 'Aproxime-se do boneco de treino e pressione Tab, Botão do Meio ou R3 para travar a mira.',
      ja: 'ダミーに近づきTab・中クリックまたはR3で立体ロックオンしましょう。',
      zh: '靠近共振靶标并按 Tab、鼠标中键或 R3 进行三维锁定。',
      ko: '훈련 더미에 다가가 Tab, 휠 클릭 또는 R3로 공간 록온하세요.',
    },
  },
  {
    id: 'heal',
    controlKey: 'heal',
    title: '10 · Piezo-Mend Flask (Heal)',
    kbm: 'Press [Q] to channel your Piezo-Mend Flask and restore hull integrity.',
    gamepad: 'Press [Y] to channel your Piezo-Mend Flask and restore hull integrity.',
    hint: 'Flasks recharge whenever you attune at a Resonant Monolith.',
    voiceKbm: {
      en: 'Press Q to activate a Piezo-Mend healing flask.',
    },
    voiceGamepad: {
      en: 'Press Y to activate a Piezo-Mend healing flask.',
    },
    voice: {
      en: 'Press Q or Y to activate a Piezo-Mend healing flask.',
      de: 'Drücke Q oder Y, um deine Piezo-Heilflasche zu nutzen.',
      es: 'Pulsa Q o Y para usar tu frasco de curación Piezo.',
      fr: 'Appuyez sur Q ou Y pour activer votre fiole de soin Piezo.',
      'pt-BR': 'Pressione Q ou Y para usar seu frasco de cura Piezo.',
      ja: 'QキーまたはYボタンでピエゾ回復フラスコを使いましょう。',
      zh: '按 Q 键或 Y 键使用压电修复瓶恢复完整度。',
      ko: 'Q 키 또는 Y 버튼으로 피에조 회복 플라스크를 사용하세요.',
    },
  },
  {
    id: 'droneStance',
    controlKey: 'droneStance',
    title: '11 · Helper Drone Tactical Stance',
    kbm: 'Press [G] (or [1 / 2 / 3 / 4]) to switch your Helper Drone tactical stance.',
    gamepad: 'Press any [D-Pad] direction to switch your Helper Drone tactical stance.',
    hint: 'Vanguard assaults, Aegis shields, Flank orbits, and Recall regroups.',
    voiceKbm: {
      en: 'Command your Helper Drone squad: press G or keys 1 through 4 to switch stance.',
    },
    voiceGamepad: {
      en: 'Command your Helper Drone squad: press any D-Pad direction to switch stance.',
    },
    voice: {
      en: 'Command your Helper Drone squad: press G, 1 through 4, or the D-Pad to switch stance.',
      de: 'Wechsle die Drohnen-Formation mit G, 1 bis 4 oder dem Steuerkreuz.',
      es: 'Cambia la formación de tus drones con G, 1 a 4 o la cruceta.',
      fr: 'Changez la posture de vos drones avec G, 1 à 4 ou la croix directionnelle.',
      'pt-BR': 'Altere a postura dos drones com G, 1 a 4 ou o direcional digital.',
      ja: 'Gキー・1〜4または十字キーでヘルパードローンの戦術陣形を切り替えましょう。',
      zh: '按 G 键、数字 1-4 或十字键切换辅助无人机战术姿态。',
      ko: 'G, 1~4 키 또는 십자 패드로 보조 드론 전술 태세를 전환하세요.',
    },
  },
  {
    id: 'droneBurst',
    controlKey: 'droneBurst',
    title: '12 · Helper Drone Squad Combo Burst',
    kbm: 'Press [V] to unleash your Helper Drone Squad Combo Burst.',
    gamepad: 'Press [L3] (or [LB + RB]) to unleash your Helper Drone Squad Combo Burst.',
    hint: 'Coordinate squad bursts when an enemy is staggered for massive damage.',
    voiceKbm: {
      en: 'Now press V to fire a synchronized Drone Squad Combo Burst.',
    },
    voiceGamepad: {
      en: 'Now press L3 or both bumpers together to fire a synchronized Drone Squad Combo Burst.',
    },
    voice: {
      en: 'Now press V, L3, or LB plus RB to fire a synchronized Drone Squad Combo Burst.',
      de: 'Drücke nun V, L3 oder LB + RB für den Drohnen-Kombo-Ausbruch.',
      es: 'Ahora pulsa V, L3 o LB + RB para detonar el ataque combinado del escuadrón.',
      fr: 'Appuyez sur V, L3 ou LB + RB pour déclencher la salve combinée des drones.',
      'pt-BR': 'Agora pressione V, L3 ou LB + RB para disparar o combo do esquadrão de drones.',
      ja: 'Vキー・L3またはLB+RBでドローン分隊コンボバーストを発動しましょう。',
      zh: '现在按 V、L3 或 LB+RB 释放无人机小队合击爆发。',
      ko: '이제 V, L3 또는 LB+RB로 드론 분대 콤보 버스트를 발동하세요.',
    },
  },
  {
    id: 'interactPortal',
    controlKey: 'interactPortal',
    title: '13 · Interact / Attune & Droste Portal',
    kbm: 'Press [R] near the Calibration Beacon, then swim through the glowing cyan Droste Portal.',
    gamepad: 'Press [X] near the Calibration Beacon, then swim through the glowing cyan Droste Portal.',
    hint: 'Droste Portals fold space upward and grant Plunge Slam momentum!',
    voiceKbm: {
      en: 'Press R at the glowing beacon to attune, then glide through the cyan Droste portal ring.',
    },
    voiceGamepad: {
      en: 'Press X at the glowing beacon to attune, then glide through the cyan Droste portal ring.',
    },
    voice: {
      en: 'Press R or X at the glowing beacon to attune, then glide through the cyan Droste portal ring.',
      de: 'Drücke R oder X am Leuchtfeuer und schwimme dann durch das cyanfarbene Droste-Portal.',
      es: 'Pulsa R o X en la baliza y luego atraviesa el portal Droste cian.',
      fr: 'Appuyez sur R ou X à la balise, puis traversez le portail Droste cyan.',
      'pt-BR': 'Pressione R ou X no farol e atravesse o portal Droste ciano.',
      ja: 'ビーコンでRまたはXを押して同調し、シアンのドロステポータルをくぐりましょう。',
      zh: '在信标处按 R 或 X 同调，然后游过青色德罗斯特传送门。',
      ko: '비콘에서 R 또는 X로 조율한 뒤 청록색 드로스테 포털을 통과하세요.',
    },
  },
  {
    id: 'codex',
    controlKey: 'codex',
    title: '14 · Field Codex (3D Encyclopedia)',
    kbm: 'Press [J] to open the Field Codex and inspect decrypted 3D dossiers (press [J] or [Esc] to close).',
    gamepad: 'Press [LB + View] (or [View] then [RB] to Codex) to inspect decrypted 3D dossiers.',
    hint: 'Encountering and defeating species progressively unlocks full 3D Field Codex entries.',
    voiceKbm: {
      en: 'Press J to inspect your 3D Field Codex.',
    },
    voiceGamepad: {
      en: 'Press Left Bumper plus View to inspect your 3D Field Codex.',
    },
    voice: {
      en: 'Press J or LB plus View to inspect your 3D Field Codex.',
      de: 'Drücke J oder LB + View, um den 3D-Feldkodex zu öffnen.',
      es: 'Pulsa J o LB + View para abrir el Códice de Campo 3D.',
      fr: 'Appuyez sur J ou LB + View pour ouvrir le Codex de terrain 3D.',
      'pt-BR': 'Pressione J ou LB + View para abrir o Códice de Campo 3D.',
      ja: 'JキーまたはLB+Viewで3Dフィールドコーデックスを開いて確認しましょう。',
      zh: '按 J 键或 LB + View 打开三维野外图鉴。',
      ko: 'J 키 또는 LB + View로 3D 필드 코덱스를 열어 확인하세요.',
    },
  },
  {
    id: 'loadoutPause',
    controlKey: 'loadoutPause',
    title: '15 · Loadout & Pause Menu (Final Check)',
    kbm: 'Open Loadout with [I], then open Menu with [Esc] or [P] (close it when ready to deploy to Level 1!).',
    gamepad: 'Open the Expedition Hub with [View/Back], then open Menu with [Menu/Start] (close it when ready to deploy!).',
    hint: 'Once both are checked, closing the menu deploys you into Level 1.',
    voiceKbm: {
      en: 'Final check: open Loadout with I, then open Menu with Escape or P to launch into the abyssal world.',
    },
    voiceGamepad: {
      en: 'Final check: open the Expedition Hub with View, then open Menu with Start to launch into the abyssal world.',
    },
    voice: {
      en: 'Final check: open Loadout with I or View, then Pause with P, Escape, or Menu to launch into the abyssal world.',
      de: 'Letzter Test: Öffne Ausrüstung mit I oder View und Pause mit P, Esc oder Menü.',
      es: 'Último paso: abre Equipo con I o View y Pausa con P, Esc o Menú para comenzar.',
      fr: 'Dernier contrôle : ouvrez Équipement avec I ou View puis Pause avec P, Échap ou Menu.',
      'pt-BR': 'Verificação final: abra Equipamento com I ou View e Pause com P, Esc ou Menu.',
      ja: '最終確認です。I/Viewで装備画面、P/Esc/Menuでポーズメニューを開けばレベル0完了です。',
      zh: '最后一步：按 I 或 View 打开装备栏，再按 P、Esc 或 Menu 打开暂停菜单即可完成第 0 关。',
      ko: '마지막 확인입니다. I/View로 장비창을 열고 P/Esc/Menu로 일시정지를 열면 레벨 0이 완료됩니다.',
    },
  },
]);

export const NEXUS_VOICE_LINES = Object.freeze({
  unlocked: {
    en: 'Level 0 calibration complete. Deploying to the Sanctuary Tunnel — The Crystalline Nexus is unsealed.',
    de: 'Level 0 abgeschlossen. Einsatz im Zufluchtstunnel — der Kristalline Nexus ist offen.',
    es: 'Calibración del Nivel 0 completada. Desplegando al Túnel Santuario.',
    fr: 'Calibration du Niveau 0 terminée. Déploiement vers le Tunnel Sanctuaire.',
    'pt-BR': 'Calibração do Nível 0 concluída. Implantando no Túnel Santuário.',
    ja: 'レベル0較正完了。サンクチュアリ・トンネルへ出撃します。',
    zh: '第 0 关校准完成。正在部署至庇护通道——晶簇枢纽已解封。',
    ko: '레벨 0 보정 완료. 성소 터널로 출격합니다 — 결정 넥서스가 개방되었습니다.',
  },
  welcomeNexus: {
    en: 'Welcome to The Crystalline Nexus. Tune your five silicon axes at the central lattice, spar to the west, commune with the Archivist to the east, or choose your Depth at the northern conduit.',
    de: 'Willkommen im Kristallinen Nexus. Stimme deine fünf Achsen am Gitter ab, trainiere im Westen, sprich mit dem Archivar im Osten oder wähle deine Tiefe im Norden.',
    es: 'Bienvenido al Nexo Cristalino. Ajusta tus cinco ejes en la red central, entrena al oeste, consulta al Archivista al este o elige tu Profundidad al norte.',
    fr: 'Bienvenue dans le Nexus Cristallin. Ajustez vos cinq axes sur le treillis central, entraînez-vous à l’ouest ou choisissez votre profondeur au nord.',
    'pt-BR': 'Bem-vindo ao Nexo Cristalino. Ajuste seus cinco eixos na grade central ou escolha sua profundidade ao norte.',
    ja: '結晶ネクサスへようこそ。中央の格子で5つの珪素能力を強化し、西で訓練、東で記録者と対話、北の導管で深度を選択できます。',
    zh: '欢迎来到晶簇枢纽。在中央晶格强化五大硅基属性，西侧可安全演练弹反与坠击，东侧拜访记录者，北侧传送门可选择无尽深度。',
    ko: '결정 넥서스에 오신 것을 환영합니다. 중앙 격자에서 5대 능력을 강화하고, 서쪽에서 훈련, 동쪽에서 기록자와 대화, 북쪽에서 깊이를 선택하세요.',
  },
});

const STEP_INDEX_BY_KEY = new Map(TUTORIAL_STEPS.map((s, idx) => [s.controlKey, idx]));

export class TutorialGuide {
  constructor() {
    this.enabled = true;
    this.completed = false;
    this.stepIndex = 0;
    this._lookAccum = 0;
    this._moveAccum = 0;
    this._ascendAccum = 0;
    this._descendAccum = 0;
    this._interactedBeacon = false;
    this._passedDroste = false;
    this._openedLoadout = false;
    this._openedPause = false;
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
    this._lookAccum = 0;
    this._moveAccum = 0;
    this._ascendAccum = 0;
    this._descendAccum = 0;
    this._interactedBeacon = false;
    this._passedDroste = false;
    this._openedLoadout = false;
    this._openedPause = false;
  }

  getCurrentStep() {
    if (this.completed) return null;
    return TUTORIAL_STEPS[this.stepIndex] || null;
  }

  /**
   * Returns true if `controlKey` has been unlocked in the cumulative one-at-a-time Level 0 sequence.
   */
  isControlUnlocked(controlKey) {
    if (this.completed || !this.enabled) return true;
    const reqIdx = STEP_INDEX_BY_KEY.get(controlKey);
    if (reqIdx === undefined) return true;
    return this.stepIndex >= reqIdx;
  }

  /**
   * Filters a raw `InputController.poll()` frame inside Level 0 so previously taught
   * controls stay active while controls not yet introduced remain cleanly gated.
   */
  filterInput(rawInput) {
    if (!rawInput || this.completed || !this.enabled) return rawInput;
    const actions = { ...(rawInput.actions || {}) };

    const canMove = this.isControlUnlocked('move');
    const canAscend = this.isControlUnlocked('ascend');
    const canDescend = this.isControlUnlocked('descend');

    const forward = canMove ? rawInput.forward : 0;
    const right = canMove ? rawInput.right : 0;
    let vertical = rawInput.vertical || 0;
    if (vertical > 0 && !canAscend) vertical = 0;
    if (vertical < 0 && !canDescend) vertical = 0;

    if (!canAscend) actions.jump = false;
    if (!this.isControlUnlocked('dodge')) actions.dodge = false;
    if (!this.isControlUnlocked('lightCombo')) actions.lightAttack = false;
    if (!this.isControlUnlocked('heavyPulse')) {
      actions.heavyAttack = false;
      actions.rangedPulse = false;
    }
    if (!this.isControlUnlocked('parry')) actions.parry = false;
    if (!this.isControlUnlocked('lockon')) actions.lockOn = false;
    if (!this.isControlUnlocked('heal')) actions.heal = false;
    if (!this.isControlUnlocked('droneStance')) {
      actions.cycleDroneStance = false;
      actions.droneStance = null;
    }
    if (!this.isControlUnlocked('droneBurst')) actions.droneCombo = false;
    if (!this.isControlUnlocked('interactPortal')) actions.interact = false;
    if (!this.isControlUnlocked('codex')) actions.toggleCodex = false;
    if (!this.isControlUnlocked('loadoutPause')) {
      actions.toggleLoadout = false;
      actions.toggleHub = false;
      // Pause/Esc always stays usable if user wants to pause/skip, except we only score it at step 15
    }

    return {
      ...rawInput,
      forward,
      right,
      vertical,
      actions,
    };
  }

  getVoiceLineForStep(step, locale = 'en', activeDevice = 'kbm') {
    if (!step) return '';
    const devicePool = activeDevice === 'gamepad' ? step.voiceGamepad : step.voiceKbm;
    if (devicePool && devicePool[locale]) return devicePool[locale];
    if (locale === 'en' && devicePool?.en) return devicePool.en;
    if (!step.voice) return '';
    return step.voice[locale] || step.voice.en || '';
  }

  recordEvent(type, payload = {}) {
    if (!this.enabled || this.completed) return false;
    const step = this.getCurrentStep();
    if (!step) return false;

    let advance = false;
    if (step.id === 'look' && type === 'look') {
      this._lookAccum += Math.abs(payload.delta || 0);
      if (this._lookAccum >= 0.35) advance = true;
    } else if (step.id === 'move' && type === 'move') {
      this._moveAccum += payload.horiz || 0;
      if (this._moveAccum >= 0.45) advance = true;
    } else if (step.id === 'ascend' && type === 'ascend') {
      this._ascendAccum += payload.vert || 0;
      if (this._ascendAccum >= 0.25) advance = true;
    } else if (step.id === 'descend' && type === 'descend') {
      this._descendAccum += payload.vert || 0;
      if (this._descendAccum >= 0.25) advance = true;
    } else if (step.id === 'dodge' && type === 'dodge') {
      advance = true;
    } else if (step.id === 'lightCombo' && type === 'attack' && (payload.comboStep || 0) >= 3) {
      advance = true;
    } else if (step.id === 'heavyPulse' && (type === 'heavyAttack' || type === 'rangedPulse')) {
      advance = true;
    } else if (step.id === 'parry' && type === 'parry') {
      advance = true;
    } else if (step.id === 'lockon' && type === 'lockon') {
      advance = true;
    } else if (step.id === 'heal' && type === 'heal') {
      advance = true;
    } else if (step.id === 'droneStance' && type === 'droneStance') {
      advance = true;
    } else if (step.id === 'droneBurst' && type === 'droneBurst') {
      advance = true;
    } else if (step.id === 'interactPortal') {
      if (type === 'interact') this._interactedBeacon = true;
      if (type === 'drosteLoop') this._passedDroste = true;
      if (this._interactedBeacon && this._passedDroste) advance = true;
    } else if (step.id === 'codex' && type === 'codex') {
      advance = true;
    } else if (step.id === 'loadoutPause') {
      if (type === 'loadout') this._openedLoadout = true;
      if (type === 'pause') this._openedPause = true;
      if (this._openedLoadout && this._openedPause) advance = true;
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
      subProgress:
        step?.id === 'interactPortal'
          ? { beacon: this._interactedBeacon, portal: this._passedDroste }
          : step?.id === 'loadoutPause'
            ? { loadout: this._openedLoadout, pause: this._openedPause }
            : null,
      step: step
        ? {
            ...step,
            instruction: activeDevice === 'gamepad' ? step.gamepad : step.kbm,
            hint:
              activeDevice === 'gamepad' && step.hintGamepad ? step.hintGamepad : step.hint,
          }
        : null,
    };
  }
}
