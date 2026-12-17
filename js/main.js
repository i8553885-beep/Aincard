
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.161.0/build/three.module.js";

const $ = (id) => document.getElementById(id);
const screens = ["main-menu", "loading-screen", "character-screen", "game-screen"];

const state = {
  name: "Путник",
  heroClass: "Мечник",
  level: 1,
  exp: 0,
  expNext: 100,
  hp: 100,
  maxHp: 100,
  stamina: 100,
  maxStamina: 100,
  gold: 120,
  attack: 12,
  defense: 5,
  speed: 5,
  inventory: ["Учебный меч", "Зелье здоровья ×2"],
  skills: ["Базовый удар"],
  quests: [
    {
      title: "Осмотрись вокруг",
      desc: "Исследуй тренировочное поле.",
      done: false
    }
  ],
  running: false,
  attacking: false,
  moving: { x: 0, z: 0 },
  jump: false,
  panel: null,
  worldReady: false
};

let scene, camera, renderer, player, clock, mixer;
let yaw = 0, pitch = -0.16, velocityY = 0, toastTimer;

const saveKey = "sao_chronicles_save_v1";

function showScreen(id) {
  screens.forEach(s => $(s).classList.toggle("hidden", s !== id));
}

function save() {
  localStorage.setItem(
    saveKey,
    JSON.stringify({
      ...state,
      worldReady: false,
      panel: null
    })
  );
}

function load() {
  try {
    const d = JSON.parse(localStorage.getItem(saveKey) || "null");
    if (d) {
      Object.assign(state, d);
      state.running = false;
    }
  } catch (e) {
    console.error("Ошибка загрузки сохранения:", e);
  }
}

function toast(message) {
  const el = $("game-toast");
  el.textContent = message;
  el.classList.remove("hidden");
  clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {
    el.classList.add("hidden");
  }, 2100);
}

function updateHud() {
  $("hud-name").textContent = state.name;
  $("hud-class").textContent = `${state.heroClass} · Уровень ${state.level}`;
  $("gold-value").textContent = state.gold;

  $("hp-fill").style.width = (state.hp / state.maxHp * 100) + "%";
  $("sta-fill").style.width = (state.stamina / state.maxStamina * 100) + "%";

  $("hp-text").textContent = `${state.hp}/${state.maxHp}`;
  $("sta-text").textContent = `${Math.round(state.stamina)}/${state.maxStamina}`;

  $("level-value").textContent = state.level;
  $("exp-value").textContent = `${state.exp} / ${state.expNext}`;
}

function loading(done) {
  showScreen("loading-screen");

  let p = 0;

  const tips = [
    "Сохраняй бдительность. Не каждый монстр безобиден.",
    "Исследуй мир: за его пределами скрываются тайны.",
    "Экипировка и навыки определяют стиль боя."
  ];

  $("loading-tip").textContent =
    "«" + tips[Math.floor(Math.random() * tips.length)] + "»";

  const timer = setInterval(() => {
    p = Math.min(100, p + Math.ceil(Math.random() * 8));

    $("progress-fill").style.width = p + "%";
    $("progress-value").textContent = p + "%";

    $("loading-status").textContent =
      p < 35 ? "Подготовка системы" :
      p < 75 ? "Создание игрового мира" :
      "Почти готово";

    if (p >= 100) {
      clearInterval(timer);
      setTimeout(done, 350);
    }
  }, 100);
}

function startGame() {
  state.name = $("character-name").value.trim() || "Путник";
  state.heroClass = $("character-class").value;

  save();

  loading(() => {
    showScreen("game-screen");

    if (!state.worldReady || !renderer) {
      initWorld();
    }

    updateHud();
  });
}

function initWorld() {
  const canvas = $("world-canvas");

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9bc6d4);
  scene.fog = new THREE.Fog(0x9bc6d4, 24, 90);

  camera = new THREE.PerspectiveCamera(
    65,
    innerWidth / innerHeight,
    0.1,
    180
  );

  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false
  });

  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const hemi = new THREE.HemisphereLight(
    0xdaf4ff,
    0x40513b,
    2.1
  );
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffedce, 2.5);
  sun.position.set(-12, 22, 10);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  scene.add(sun);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(180, 180),
    new THREE.MeshStandardMaterial({
      color: 0x527d59,
      roughness: 1
    })
  );

  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  makePath();
  makeTrees();
  makeRuins();
  makeCrystal();

  player = new THREE.Group();
  scene.add(player);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x263e65,
    roughness: 0.65
  });

  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.36, 0.8, 5, 10),
    bodyMat
  );

  body.position.y = 0.95;
  body.castShadow = true;
  player.add(body);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.27, 16, 12),
    new THREE.MeshStandardMaterial({ color: 0xf0c9a9 })
  );

  head.position.y = 1.72;
  head.castShadow = true;
  player.add(head);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
    new THREE.MeshStandardMaterial({ color: 0x253047 })
  );

  hair.position.y = 1.83;
  player.add(hair);

  const sword = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.85, 0.13),
    new THREE.MeshStandardMaterial({
      color: 0xc9e7f1,
      metalness: 0.8,
      roughness: 0.2
    })
  );

  sword.position.set(0.47, 1.05, -0.12);
  sword.rotation.z = -0.22;
  player.add(sword);

  player.position.set(0, 0, 5);

  for (let i = 0; i < 8; i++) {
    const m = makeMonster(
      -7 + (i % 4) * 4,
      -10 - Math.floor(i / 4) * 6
    );
    scene.add(m);
  }

  state.worldReady = true;
  clock = new THREE.Clock();

  animate();

  window.addEventListener("resize", resize);
}

function makePath() {
  const path = new THREE.Mesh(
    new THREE.PlaneGeometry(5, 80),
    new THREE.MeshStandardMaterial({
      color: 0xb8a47a,
      roughness: 1
    })
  );

  path.rotation.x = -Math.PI / 2;
  path.position.set(0, 0.015, -25);
  scene.add(path);
}

function makeTrees() {
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x60462e });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x285e4a });

  for (let i = 0; i < 65; i++) {
    const x = (Math.random() - 0.5) * 65;
    const z = (Math.random() - 0.5) * 75;

    if (Math.abs(x) < 4 && z < 8 && z > -45) continue;

    const h = 1.7 + Math.random() * 1.7;

    const t = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.22, h, 7),
      trunkMat
    );

    t.position.set(x, h / 2, z);
    t.castShadow = true;
    scene.add(t);

    const l = new THREE.Mesh(
      new THREE.ConeGeometry(0.9 + Math.random() * 0.5, 2.6, 7),
      leafMat
    );

    l.position.set(x, h + 1, z);
    l.castShadow = true;
    scene.add(l);
  }
}

function makeRuins() {
  const stone = new THREE.MeshStandardMaterial({
    color: 0x738a91,
    roughness: 0.9
  });

  for (let i = 0; i < 5; i++) {
    const p = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 2.8, 1.1),
      stone
    );

    p.position.set(6 + i * 1.1, 1.4, -20);
    p.castShadow = true;
    scene.add(p);
  }

  const arch = new THREE.Mesh(
    new THREE.BoxGeometry(7, 0.5, 1),
    stone
  );

  arch.position.set(8, 3, -20);
  scene.add(arch);
}

function makeCrystal() {
  const c = new THREE.Mesh(
    new THREE.OctahedronGeometry(1.1),
    new THREE.MeshStandardMaterial({
      color: 0x66e8ff,
      emissive: 0x147a9c,
      emissiveIntensity: 1.2,
      metalness: 0.35,
      roughness: 0.2
    })
  );

  c.position.set(0, 2, -30);
  scene.add(c);
}

const monsters = [];

function makeMonster(x, z) {
  const g = new THREE.Group();

  const mat = new THREE.MeshStandardMaterial({
    color: 0x8e5362,
    roughness: 0.8
  });

  const torso = new THREE.Mesh(
    new THREE.SphereGeometry(0.58, 12, 10),
    mat
  );

  torso.position.y = 0.7;
  torso.scale.y = 1.2;
  torso.castShadow = true;
  g.add(torso);

  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffd0a1 });

  for (const ex of [-0.2, 0.2]) {
    const e = new THREE.Mesh(
      new THREE.SphereGeometry(0.07, 8, 8),
      eyeMat
    );

    e.position.set(ex, 1.02, -0.48);
    g.add(e);
  }

  g.position.set(x, 0, z);

  g.userData = {
    hp: 35,
    maxHp: 35,
    alive: true
  };

  monsters.push(g);
  return g;
}

function resize() {
  if (!renderer || !camera) return;

  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();

  renderer.setSize(innerWidth, innerHeight, false);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
}

function animate() {
  if (!renderer) return;

  requestAnimationFrame(animate);

  const dt = Math.min(clock.getDelta(), 0.04);

  if (!player) {
    renderer.render(scene, camera);
    return;
  }

  const move = new THREE.Vector3(
    state.moving.x,
    0,
    state.moving.z
  );

  if (move.length() > 1) move.normalize();

  const isMoving = move.lengthSq() > 0.001;
  const speed = state.running && state.stamina > 0 ? 7.4 : 4.2;

  if (state.running && isMoving) {
    state.stamina = Math.max(0, state.stamina - 24 * dt);
  } else {
    state.stamina = Math.min(100, state.stamina + 15 * dt);
  }

  if (isMoving) {
    const direction = new THREE.Vector3(move.x, 0, move.z);
    const angle = Math.atan2(direction.x, direction.z);

    player.rotation.y = angle;

    player.position.x += direction.x * speed * dt;
    player.position.z += direction.z * speed * dt;
  }

  if (state.jump && player.position.y <= 0.001) {
    velocityY = 7.1;
  }

  state.jump = false;

  velocityY -= 18 * dt;

  player.position.y = Math.max(
    0,
    player.position.y + velocityY * dt
  );

  if (player.position.y === 0) velocityY = 0;

  player.position.x = THREE.MathUtils.clamp(player.position.x, -42, 42);
  player.position.z = THREE.MathUtils.clamp(player.position.z, -65, 30);

  const target = new THREE.Vector3(
    player.position.x,
    player.position.y + 2.2,
    player.position.z + 6.2
  );

  camera.position.lerp(target, 0.12);

  camera.lookAt(
    player.position.x,
    player.position.y + 1.15,
    player.position.z - 1.5
  );

  for (const m of monsters) {
    if (m.userData.alive) {
      m.rotation.y += dt * 0.35;
    }
  }

  updateHud();
  renderer.render(scene, camera);
}

function attack() {
  if (state.attacking || !player) return;

  state.attacking = true;

  const target = monsters.find(
    m => m.userData.alive &&
    m.position.distanceTo(player.position) < 3.3
  );

  if (target) {
    target.userData.hp -= state.attack;
    target.scale.setScalar(0.9);

    setTimeout(() => target.scale.setScalar(1), 110);

    if (target.userData.hp <= 0) {
      target.userData.alive = false;
      target.visible = false;

      state.gold += 15;
      state.exp += 25;

      toast("Монстр побеждён · +15 золота · +25 EXP");

      if (state.exp >= state.expNext) {
        state.exp -= state.expNext;
        state.level++;
        state.expNext = Math.round(state.expNext * 1.35);
        state.maxHp += 12;
        state.hp = state.maxHp;
        state.attack += 2;

        toast("Новый уровень! Уровень " + state.level);
      }
    } else {
      toast("Попадание! Осталось HP: " + target.userData.hp);
    }
  } else {
    toast("Рядом нет противников");
  }

  setTimeout(() => state.attacking = false, 430);
  save();
}

function showPanel(type) {
  state.panel = type;

  const content = $("panel-content");
  let html = "";

  const title = {
    character: "ПЕРСОНАЖ",
    inventory: "ИНВЕНТАРЬ",
    skills: "НАВЫКИ",
    quests: "ЗАДАНИЯ",
    system: "СИСТЕМА"
  }[type] || "СИСТЕМА";

  html = `
    <div class="eyebrow">PLAYER MENU · ${String(type).toUpperCase()}</div>
    <h2 class="panel-title">${title}</h2>
  `;

  if (type === "character") {
    html += `
      <p class="panel-sub">Текущий статус персонажа</p>
      ${row("Имя", state.name)}
      ${row("Класс", state.heroClass)}
      ${row("Уровень", state.level)}
      ${row("Атака", state.attack)}
      ${row("Защита", state.defense)}
      ${row("Золото", state.gold)}
      <button class="panel-action" id="heal-player">
        Восстановить HP (20 золота)
      </button>
    `;
  }

  if (type === "inventory") {
    html += `
      <p class="panel-sub">Предметы, которые находятся при тебе.</p>
      ${state.inventory.map((v, i) =>
        row(v, `<span>${i === 0 ? "Экипировано" : "В сумке"}</span>`)
      ).join("")}
      <button class="panel-action" id="use-potion">
        Использовать зелье здоровья
      </button>
    `;
  }

  if (type === "skills") {
    html += `
      <p class="panel-sub">Боевые техники персонажа.</p>
      ${state.skills.map((v, i) =>
        row(v, i === 0 ? "Изучено" : "Доступно")
      ).join("")}
      <button class="panel-action" id="skill-strike">
        Изучить усиленный удар · 50 золота
      </button>
    `;
  }

  if (type === "quests") {
    html += `
      <p class="panel-sub">Твои текущие поручения.</p>
      ${state.quests.map(q =>
        row(q.title, q.done ? "Выполнено" : "В процессе")
      ).join("")}
      <button class="panel-action" id="complete-quest">
        Отметить исследование выполненным
      </button>
    `;
  }

  if (type === "system") {
    html += `
      <p class="panel-sub">Настройки и сохранение.</p>
      ${row("Версия", "Prototype 0.1.0")}
      ${row("Режим", "Одиночный прототип")}
      ${row("Сохранение", "Локально на устройстве")}
      <button class="panel-action" id="save-game">СОХРАНИТЬ ИГРУ</button>
      <button class="panel-action" id="return-menu">В ГЛАВНОЕ МЕНЮ</button>
    `;
  }

  content.innerHTML = html;
  $("panel-backdrop").classList.remove("hidden");

  bindPanelButtons();
}

function row(a, b) {
  return `
    <div class="panel-row">
      <span>${a}</span>
      <b>${b}</b>
    </div>
  `;
}

function bindPanelButtons() {
  $("heal-player")?.addEventListener("click", () => {
    if (state.gold >= 20 && state.hp < state.maxHp) {
      state.gold -= 20;
      state.hp = state.maxHp;
      updateHud();
      save();
      showPanel("character");
    } else {
      toast("Недостаточно золота или HP уже полное");
    }
  });

  $("use-potion")?.addEventListener("click", () => {
    state.hp = Math.min(state.maxHp, state.hp + 40);
    updateHud();
    toast("Здоровье восстановлено");
    save();
  });

  $("skill-strike")?.addEventListener("click", () => {
    if (state.gold >= 50 && !state.skills.includes("Усиленный удар")) {
      state.gold -= 50;
      state.attack += 8;
      state.skills.push("Усиленный удар");
      save();
      showPanel("skills");
    } else {
      toast("Недостаточно золота или навык уже изучен");
    }
  });

  $("complete-quest")?.addEventListener("click", () => {
    const q = state.quests[0];

    if (q && !q.done) {
      q.done = true;
      state.exp += 40;
      state.gold += 30;

      toast("Задание выполнено · +40 EXP · +30 золота");

      save();
      showPanel("quests");
    } else {
      toast("Задание уже выполнено");
    }
  });

  $("save-game")?.addEventListener("click", () => {
    save();
    toast("Прогресс сохранён");
  });

  $("return-menu")?.addEventListener("click", () => {
    $("panel-backdrop").classList.add("hidden");
    showScreen("main-menu");
  });
}

function openModal(html) {
  $("modal-content").innerHTML = html;
  $("modal-backdrop").classList.remove("hidden");
}

function adminLogin() {
  openModal(`
    <div class="eyebrow">LOCAL DEVELOPMENT TOOLS</div>
    <h2 class="panel-title">Администратор</h2>
    <p class="panel-sub">
      Локальная панель прототипа. Временный пароль:
      <b>chronicles-dev</b>
    </p>
    <input id="admin-password" type="password" placeholder="Пароль администратора">
    <button class="primary-btn" id="admin-enter">ВОЙТИ</button>
  `);

  $("admin-enter").onclick = () => {
    if ($("admin-password").value === "chronicles-dev") {
      adminPanel();
    } else {
      toast("Неверный пароль");
    }
  };
}

function adminPanel() {
  openModal(`
    <div class="eyebrow">DEVELOPER CONSOLE · LOCAL ONLY</div>
    <h2 class="panel-title">Панель администратора</h2>
    <p class="panel-sub danger">
      Только локальные тестовые инструменты. Не использовать как онлайн-защиту.
    </p>
    <div class="admin-grid">
      <button id="admin-gold">+500 золота</button>
      <button id="admin-level">+1 уровень</button>
      <button id="admin-heal">Восстановить HP</button>
      <button id="admin-exp">+100 EXP</button>
      <button id="admin-reset">Сбросить сохранение</button>
      <button id="admin-save">Сохранить</button>
    </div>
  `);

  $("admin-gold").onclick = () => {
    state.gold += 500;
    save();
    toast("Выдано 500 золота");
  };

  $("admin-level").onclick = () => {
    state.level++;
    state.maxHp += 12;
    state.hp = state.maxHp;
    state.attack += 2;
    updateHud();
    save();
    toast("Уровень повышен");
  };

  $("admin-heal").onclick = () => {
    state.hp = state.maxHp;
    updateHud();
    save();
  };

  $("admin-exp").onclick = () => {
    state.exp += 100;
    save();
    toast("Выдано 100 EXP");
  };

  $("admin-reset").onclick = () => {
    localStorage.removeItem(saveKey);
    location.reload();
  };

  $("admin-save").onclick = () => {
    save();
    toast("Сохранено");
  };
}

function bindJoystick() {
  const joy = $("joystick");
  const knob = $("stick-knob");

  let active = false;
  let rect;

  const move = (e) => {
    if (!active) return;

    const p = e.touches ? e.touches[0] : e;

    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    let dx = p.clientX - cx;
    let dy = p.clientY - cy;

    const max = 34;
    const len = Math.hypot(dx, dy);

    if (len > max) {
      dx = dx / len * max;
      dy = dy / len * max;
    }

    knob.style.transform = `translate(${dx}px, ${dy}px)`;

    state.moving.x = dx / max;
    state.moving.z = dy / max;
  };

  const end = () => {
    active = false;
    knob.style.transform = "";
    state.moving.x = 0;
    state.moving.z = 0;
  };

  joy.addEventListener("pointerdown", e => {
    active = true;
    rect = joy.getBoundingClientRect();
    joy.setPointerCapture(e.pointerId);
    move(e);
  });

  joy.addEventListener("pointermove", move);
  joy.addEventListener("pointerup", end);
  joy.addEventListener("pointercancel", end);
}

$("new-game").onclick = () => {
  state.level = 1;
  state.exp = 0;
  state.expNext = 100;
  state.hp = 100;
  state.maxHp = 100;
  state.stamina = 100;
  state.gold = 120;
  state.attack = 12;
  state.inventory = ["Учебный меч", "Зелье здоровья ×2"];
  state.skills = ["Базовый удар"];

  showScreen("character-screen");
};

$("continue-game").onclick = () => {
  load();

  $("character-name").value = state.name;
  $("character-class").value = state.heroClass;

  startGame();
};

$("enter-world").onclick = startGame;

$("back-to-menu").onclick = () => {
  showScreen("main-menu");
};

$("open-admin-login").onclick = adminLogin;

// ИСПРАВЛЕНО: обработчик закрытия настроек создаётся
// только после того, как кнопка settings-ok появилась в DOM.
$("open-settings").onclick = () => {
  openModal(`
    <div class="eyebrow">SYSTEM SETTINGS</div>
    <h2 class="panel-title">Настройки</h2>
    <p class="panel-sub">
      Прототип оптимизирован для мобильных экранов.
      Громкость и графические пресеты добавим в следующей итерации.
    </p>
    <button class="panel-action" id="settings-ok">ЗАКРЫТЬ</button>
  `);

  $("settings-ok").onclick = () => {
    $("modal-backdrop").classList.add("hidden");
  };
};

$("pause-btn").onclick = () => showPanel("system");

$("close-panel").onclick = () => {
  $("panel-backdrop").classList.add("hidden");
};

$("close-modal").onclick = () => {
  $("modal-backdrop").classList.add("hidden");
};

document.querySelectorAll(".quick-menu button").forEach(b => {
  b.onclick = () => showPanel(b.dataset.panel);
});

$("attack-btn").addEventListener("pointerdown", attack);

$("jump-btn").addEventListener("pointerdown", () => {
  state.jump = true;
});

$("run-btn").addEventListener("pointerdown", () => {
  state.running = true;
});

["pointerup", "pointercancel", "pointerleave"].forEach(e => {
  $("run-btn").addEventListener(e, () => {
    state.running = false;
  });
});

$("interact-btn").onclick = () => {
  toast("Здесь позже появится взаимодействие с NPC и объектами.");
};

window.addEventListener("keydown", e => {
  if (e.key === "w" || e.key === "ArrowUp") state.moving.z = -1;
  if (e.key === "s" || e.key === "ArrowDown") state.moving.z = 1;
  if (e.key === "a" || e.key === "ArrowLeft") state.moving.x = -1;
  if (e.key === "d" || e.key === "ArrowRight") state.moving.x = 1;
  if (e.key === "Shift") state.running = true;
  if (e.key === " ") state.jump = true;
  if (e.key === "Escape") showPanel("system");

  if (e.key === " " || e.key.startsWith("Arrow")) {
    e.preventDefault();
  }
});

window.addEventListener("keyup", e => {
  if (["w", "s", "ArrowUp", "ArrowDown"].includes(e.key)) {
    state.moving.z = 0;
  }

  if (["a", "d", "ArrowLeft", "ArrowRight"].includes(e.key)) {
    state.moving.x = 0;
  }

  if (e.key === "Shift") state.running = false;
});

bindJoystick();
load();

if (localStorage.getItem(saveKey)) {
  $("continue-game").style.opacity = "1";
}
