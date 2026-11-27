/* =========================================================================
 * Turbo Bumper Cup · 玩法数值总表
 * 所有硬编码常量来自参考源码（PlayCanvas 场景 1223200.json + game-scripts.js），
 * 证据见 frame-manifest.json 同级说明；换算系数单独放在 unitScale，便于调手感。
 * 注释为中文，业务文案一律走 config/locales.js。
 * ========================================================================= */

export const GAME_CONFIG = {
  appId: "turbo-bumper-cup",
  slug: "turbo-bumper-cup",

  view: {
    width: 1280,               // config.json:application_properties.width
    height: 720,               // config.json:application_properties.height
    pxPerUnit: 18,             // 源码世界单位 -> 屏幕像素
    tiltY: 0.76,               // 俯视倾斜压缩，复现 Camera rot -62°
    centerX: 640,
    centerY: 372,
    cameraZoomOnReset: 1.1,    // game-scripts.js:80 zoomIn()
  },

  // 源码世界坐标（1223200.json 场景实体）
  field: {
    wallX: 36,                 // floor_collision halfExtents x=40，留出球门缓冲区
    wallY: 18,                 // floor_collision halfExtents z=20
    goalX: 32.862,             // goal_col_p1 / goal_col_p2.position.x
    goalHalfHeight: 5.083,     // goal_col_p1 collision.halfExtents.z
    aiClampX: 27,              // game-scripts.js:345
    aiClampY: 12,              // game-scripts.js:345
    ballSpawn: { x: 0, y: 0, height: 5 }, // game-scripts.js:216 Vec3(0,5,0)
    carSpawn: [
      { x: -15, y: -6.389, angle: 45 },  // Car_p1.position / rotation
      { x: 15, y: 6.389, angle: -135 },  // Car_p2.position / rotation（换算到 2D 朝向）
    ],
    carRadius: 2.5,
    ballRadius: 2,             // Ball_00.collision.radius
  },

  // 源码刚体参数，1:1 对齐，不做旧版物理手感改写
  physics: {
    gravity: -30,              // 1223200.json:settings.physics.gravity（俯视只用于表现层）
    car: {
      speed: 60,               // Car_p1.script.movement.speed
      rotSpeed: 40,            // Car_p1.script.movement.rot_speed
      maxSpeed: 50,            // Car_p1.script.movement.max_speed
      maxRotSpeed: 5,          // Car_p1.script.movement.max_rot_speed
      mass: 1, linearDamping: 0.95, angularDamping: 0.999,
      friction: 0, restitution: 0.9,
    },
    ball: {
      mass: 0.03, linearDamping: 0.3, angularDamping: 0,
      friction: 0.9305, restitution: 1,
    },
    floorRestitution: 0.5,     // floor_collision.rigidbody.restitution
    wallRestitution: 0.8,      // wall_collision.rigidbody.restitution
    fixedStep: 1 / 60,         // 固定步长逻辑帧，掉帧不变判定
    maxStepsPerFrame: 5,
    angularBrake: 16,          // 松开转向键后的角速度收敛速率（2D 换算补充参数）
  },

  // 源码 rot_speed 是 PlayCanvas 力矩冲量，2D 换算系数（唯一允许调的手感参数）
  // 注意：maxRotSpeed=5 是源码力矩量纲，绝不能当成 5 rad/s 直接使用，
  // 否则飞船每秒转 286°、按 W 只会原地画圈。angleSpeed 把它换算到 ~0.8 rad/s。
  unitScale: {
    thrustGain: 0.5,           // 源码 speed=60 是刚体力的量纲，直接当 2D 加速度会瞬间横穿全场
    steerGain: 0.9,
    angleSpeed: 0.26,          // 最大角速度约 1.3 rad/s（74°/s），转弯不拖沓
    maxSpeedScale: 0.45,       // 2D 限速 = maxSpeed * 0.45 ≈ 22 世界单位/s
    collisionTransfer: 0.9,
  },

  match: {
    goalsToWin: 3,             // game-scripts.js:206 scoreP1 < 3 && scoreP2 < 3
    goalResetDelay: 2,         // game-scripts.js:206 pc.timer.add(2, ...)
    winShowTime: 4,            // game-scripts.js:209 pc.timer.add(4, ...)
    countdownFrom: 3,          // game-scripts.js:253
    countdownStep: 1,          // game-scripts.js:255 pc.timer.add(1, ...)
    countdownShrink: 0.997,    // game-scripts.js:249 每帧缩放
    firstAdPlay: true,         // 源码 onPlay 首次进游戏先播插屏
  },

  // 球反弹表现（game-scripts.js:62-72 + Ball_00.curve_bounce）
  ball: {
    bounceDeltaThreshold: 1,
    bounceVolumeFactor: 0.1,
    bouncePitchBase: 0.75,
    bouncePitchRandom: 0.25,
    distortBase: 1.1,
    distortRandom: 0.1,
    distortDurationMs: 500,
    curveKeys: [0, 1, 0.309, 0, 0.995, 1],
    shadowYOffset: 0.05,
  },

  // 球影（game-scripts.js:437-440 + BallShadow.max/min_scale）
  shadow: { maxScale: 5, minScale: 2, minHeight: 2, maxHeight: 14 },

  // AI（game-scripts.js:337-357 + Car_p2.controls.error = 0.25）
  ai: {
    baseError: 0.25,
    randomOffset: 4,           // 源码 ±10 在 2D 换算后过大，会让 AI 追一个离球很远的点
    aimLead: 3,
    clampX: 27,
    clampY: 12,
    decisionInterval: 0.45,    // 瞄准点重算间隔，避免每帧抖动导致原地打转
    steerDeadzone: 12,         // 小于该夹角不转向，抑制左右抖动（度）
    steerSkipChance: 0.12,
    cornerY: 11,
    cornerX: 24,
    cornerDistance: 5,
    accelerateAngle: 45,       // 2D 转向变慢后放宽到 45°，避免长时间只转不推进
    arriveDistance: 4,         // 已站到球后方就直接冲球，避免贴着瞄准点原地转圈
    driftParticleThreshold: 1, // game-scripts.js:41
  },

  // 音层（game-scripts.js:41）
  feedback: {
    motorVolumeFactor: 0.3,
    motorPitchFactor: 0.5,
    driftVolumeFactor: 0.02,
    volumeFloor: -0.01,
    forceLerp: 4,
  },

  // 输入（game-scripts.js:322-335, 995-1028）
  input: {
    // 原作是赛车式（c_left/c_right 转向、c_up/c_down 沿 entity.right 施力，game-scripts.js:1780）。
    // 默认改为俯视四向直控：A/D 后退/前进、W/S 上/下，按哪个键就往哪个方向走。
    // 想 1:1 还原原作手感时改成 "tank"；CPU 始终使用赛车式 AI，不受此开关影响。
    controlMode: "direct",      // "direct" = 四向直控 | "tank" = 原作赛车式
    directTurnLerp: 6,          // 直控时车头视觉朝向跟随移动方向的平滑速率（不参与施力）
    directDeadzone: 0.18,       // 摇杆四向判定阈值
    schemes: {
      p1: { left: "KeyA", right: "KeyD", up: "KeyW", down: "KeyS" },
      p2: { left: "ArrowLeft", right: "ArrowRight", up: "ArrowUp", down: "ArrowDown" },
    },
    joystickRadius: 50,
    joystickDeadzone: 0.5,
    steerAngle: 30,
    preventKeys: ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"],
  },

  // 皮肤（源码 8 款，名称全部换成原创；解锁只影响外观，不影响数值）
  skins: {
    count: 8,
    defaultUnlocked: 1,
    unlockPlacement: "doubleCoins",
  },

  audio: {
    files: {
      bounce: "assets/audio/bounce.wav",
      click: "assets/audio/ui_click.wav",
      goal: "assets/audio/goal.wav",
      whistle: "assets/audio/whistle.wav",
      countdown: "assets/audio/countdown.wav",
      motor: "assets/audio/motor.wav",
      drift: "assets/audio/drift.wav",
      music: "assets/audio/music.wav",
    },
    musicVolume: 0.28,
    sfxVolume: 0.75,
  },
};

export default GAME_CONFIG;
