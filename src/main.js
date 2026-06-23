import './style.css';
import * as THREE from 'three';
import bgImage from './assets/bg.png';
import explosionAudioSrc from './assets/explosion.mp3';

// --- GAME STATE & CONSTANTS ---
const GAME_SPEED = 1.0;
const GRAVITY = -40; 
const JUMP_FORCE = 18;
const PLAYER_SPEED = 12;
const BULLET_SPEED = 30;

const state = {
  keys: { w: false, a: false, s: false, d: false, space: false },
  playerVelocity: new THREE.Vector3(0, 0, 0),
  isGrounded: false,
  isDucking: false,
  bullets: [],
  enemies: [],
  tanks: [],
  platforms: [],
  bombs: [],
  explosions: [],
  invincibleTimer: 0,
  plane: { active: false, timer: 5, dropTimer: 0 },
  facingRight: true,
  goal: null
};

let currentLevelIdx = 1; // 1 to 10
let score = 0;
let checkpointScore = 0;
let lives = 3;
let playerHealth = 100;
let isPaused = false;

const explosionAudioTemplate = new Audio(explosionAudioSrc);

function playExplosionSound() {
    const snd = explosionAudioTemplate.cloneNode();
    snd.volume = 0.6; // Epic explosion might be loud
    snd.play().catch(e => {
        console.log("Audio play blocked by browser until user interaction");
    });
}

function updateUI() {
  const livesEl = document.getElementById('livesDisplay');
  const levelEl = document.getElementById('levelDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  if(livesEl) livesEl.innerText = `Lives: ${lives}`;
  if(levelEl) levelEl.innerText = `Level: ${currentLevelIdx} / 10`;
  if(scoreEl) scoreEl.innerText = `Score: ${score}`;
}

function takeDamage(amount) {
    if (state.invincibleTimer > 0) return;
    playerHealth -= amount;
    state.invincibleTimer = 1.0; 
    updateUI();
    if (playerHealth <= 0) {
        playerDeath();
    }
}

// --- SCENE SETUP (Designed Environment) ---
const scene = new THREE.Scene();
const textureLoader = new THREE.TextureLoader();
const bgTexture = textureLoader.load(bgImage);
bgTexture.colorSpace = THREE.SRGBColorSpace;
scene.background = bgTexture;
scene.fog = new THREE.Fog(0x332211, 20, 80);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

// Lights
const ambientLight = new THREE.AmbientLight(0xffffff, 0.4);
scene.add(ambientLight);

const dirLight = new THREE.DirectionalLight(0xffaaee, 1.0); // Pinkish/Fire light
dirLight.position.set(10, 20, 10);
dirLight.castShadow = true;
dirLight.shadow.camera.left = -30;
dirLight.shadow.camera.right = 30;
dirLight.shadow.camera.top = 20;
dirLight.shadow.camera.bottom = -20;
scene.add(dirLight);

// --- GAME ENTITIES ---

// Player (Humanoid Figure)
const player = new THREE.Group();
const skinMat = new THREE.MeshStandardMaterial({ color: 0xffccaa, roughness: 0.4 });
const shirtMat = new THREE.MeshStandardMaterial({ color: 0xeeeeee, roughness: 0.8 });
const pantMat = new THREE.MeshStandardMaterial({ color: 0x1144aa, roughness: 0.8 });

const bodyGeo = new THREE.BoxGeometry(0.8, 0.8, 0.5);
const bodyMesh = new THREE.Mesh(bodyGeo, shirtMat);
bodyMesh.position.set(0, 1.2, 0); 
bodyMesh.castShadow = true;
player.add(bodyMesh);

const headGeo = new THREE.BoxGeometry(0.5, 0.5, 0.5);
const headMesh = new THREE.Mesh(headGeo, skinMat);
headMesh.position.set(0, 1.85, 0); 
headMesh.castShadow = true;
player.add(headMesh);

const limbGeo = new THREE.BoxGeometry(0.2, 0.8, 0.2);
const leftArm = new THREE.Mesh(limbGeo, skinMat);
leftArm.position.set(-0.5, 1.2, 0);
leftArm.castShadow = true;
player.add(leftArm);

const rightArm = new THREE.Mesh(limbGeo, skinMat);
rightArm.position.set(0.5, 1.2, 0);
rightArm.castShadow = true;
player.add(rightArm);

const leftLeg = new THREE.Mesh(limbGeo, pantMat);
leftLeg.position.set(-0.2, 0.4, 0); 
leftLeg.castShadow = true;
player.add(leftLeg);

const rightLeg = new THREE.Mesh(limbGeo, pantMat);
rightLeg.position.set(0.2, 0.4, 0); 
rightLeg.castShadow = true;
player.add(rightLeg);

scene.add(player);

const cameraOffset = new THREE.Vector3(0, 4, 15);

// Level Assets
const platformGeo = new THREE.BoxGeometry(1, 1, 1);
const platformMat = new THREE.MeshStandardMaterial({ color: 0x3b2f2f, roughness: 0.9, metalness: 0.1 }); // Mud/Dirt Brown

function createPlatform(x, y, z, width = 10) {
  const mesh = new THREE.Mesh(platformGeo, platformMat);
  mesh.scale.set(width, 1, 3);
  mesh.position.set(x, y, z);
  mesh.receiveShadow = true;
  scene.add(mesh);
  
  state.platforms.push({ mesh, width, height: 1, depth: 3 });
}

// Enemies (Soldiers)
const enemySkinMat = new THREE.MeshStandardMaterial({ color: 0xbbccbb, roughness: 0.6 }); // Pale
const enemyShirtMat = new THREE.MeshStandardMaterial({ color: 0x882222, roughness: 0.8 }); // Dark red
const enemyPantMat = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.8 }); // Black

function createEnemy(x, y, z, shootMin, shootMax) {
  const group = new THREE.Group();
  
  const eBody = new THREE.Mesh(bodyGeo, enemyShirtMat);
  eBody.position.set(0, 1.2, 0);
  eBody.castShadow = true;
  group.add(eBody);

  const eHead = new THREE.Mesh(headGeo, enemySkinMat);
  eHead.position.set(0, 1.85, 0);
  eHead.castShadow = true;
  group.add(eHead);
  
  const elArm = new THREE.Mesh(limbGeo, enemyShirtMat);
  elArm.position.set(-0.5, 1.2, 0);
  elArm.castShadow = true;
  group.add(elArm);
  
  const erArm = new THREE.Mesh(limbGeo, enemyShirtMat);
  erArm.position.set(0.5, 1.2, 0);
  erArm.castShadow = true;
  group.add(erArm);
  
  const elLeg = new THREE.Mesh(limbGeo, enemyPantMat);
  elLeg.position.set(-0.2, 0.4, 0);
  elLeg.castShadow = true;
  group.add(elLeg);
  
  const erLeg = new THREE.Mesh(limbGeo, enemyPantMat);
  erLeg.position.set(0.2, 0.4, 0);
  erLeg.castShadow = true;
  group.add(erLeg);

  // Health Bar
  const hpBarGroup = new THREE.Group();
  const hpBgGeo = new THREE.PlaneGeometry(1.5, 0.2);
  const hpBgMat = new THREE.MeshBasicMaterial({ color: 0xff0000, side: THREE.DoubleSide });
  const hpBg = new THREE.Mesh(hpBgGeo, hpBgMat);
  hpBarGroup.add(hpBg);
  
  const hpFgGeo = new THREE.PlaneGeometry(1.5, 0.2);
  hpFgGeo.translate(0.75, 0, 0); 
  const hpFgMat = new THREE.MeshBasicMaterial({ color: 0x00ff00, side: THREE.DoubleSide });
  const hpFg = new THREE.Mesh(hpFgGeo, hpFgMat);
  hpFg.position.x = -0.75;
  hpBarGroup.add(hpFg);
  
  hpBarGroup.position.set(0, 2.5, 0); 
  group.add(hpBarGroup);

  group.position.set(x, y, z);
  scene.add(group);
  state.enemies.push({ 
    mesh: group, 
    active: true, 
    hp: 2,
    maxHp: 2,
    hpFg: hpFg,
    shootTimer: shootMin + Math.random() * (shootMax - shootMin),
    shootMin: shootMin,
    shootMax: shootMax
  });
}

// Tanks
const tankBodyGeo = new THREE.BoxGeometry(3, 1.5, 2);
const tankTurretGeo = new THREE.BoxGeometry(1.5, 1, 1.5);
const tankBarrelGeo = new THREE.CylinderGeometry(0.2, 0.2, 2);
tankBarrelGeo.rotateZ(Math.PI / 2);
const tankMat = new THREE.MeshStandardMaterial({ color: 0x4b5320, roughness: 0.9, metalness: 0.4 }); // Olive Drab

function createTank(x, y, z) {
    const group = new THREE.Group();
    const body = new THREE.Mesh(tankBodyGeo, tankMat);
    body.position.y = 0.75;
    body.castShadow = true;
    group.add(body);
    
    const turret = new THREE.Mesh(tankTurretGeo, tankMat);
    turret.position.y = 2.0;
    turret.castShadow = true;
    group.add(turret);
    
    const barrel = new THREE.Mesh(tankBarrelGeo, tankMat);
    barrel.position.set(-1.5, 2.0, 0); // pointing left
    barrel.castShadow = true;
    group.add(barrel);
    
    // Health Bar
    const hpBarGroup = new THREE.Group();
    const hpBgGeo = new THREE.PlaneGeometry(3, 0.3);
    const hpBgMat = new THREE.MeshBasicMaterial({ color: 0xff0000, side: THREE.DoubleSide });
    const hpBg = new THREE.Mesh(hpBgGeo, hpBgMat);
    hpBarGroup.add(hpBg);
    
    const hpFgGeo = new THREE.PlaneGeometry(3, 0.3);
    hpFgGeo.translate(1.5, 0, 0); 
    const hpFgMat = new THREE.MeshBasicMaterial({ color: 0x00ff00, side: THREE.DoubleSide });
    const hpFg = new THREE.Mesh(hpFgGeo, hpFgMat);
    hpFg.position.x = -1.5;
    hpBarGroup.add(hpFg);
    
    hpBarGroup.position.set(0, 3.5, 0); 
    group.add(hpBarGroup);

    group.position.set(x, y, z);
    scene.add(group);
    
    state.tanks.push({
        mesh: group,
        hp: 5,
        maxHp: 5,
        hpFg: hpFg,
        active: true,
        shootTimer: 2.0 + Math.random(),
        barrel: barrel,
        patrolCenter: x,
        patrolTime: Math.random() * 10
    });
}

// Fighter Plane
const planeGeo = new THREE.ConeGeometry(1, 4, 8); 
planeGeo.rotateZ(-Math.PI / 2); // point right
const planeMat = new THREE.MeshStandardMaterial({ color: 0x444444, metalness: 0.8, emissive: 0x111111 });
const planeMesh = new THREE.Mesh(planeGeo, planeMat);
scene.add(planeMesh);
planeMesh.visible = false;

const bombGeo = new THREE.SphereGeometry(0.4, 8, 8);
const bombMat = new THREE.MeshStandardMaterial({ color: 0x111111, metalness: 0.9, roughness: 0.1 });


// Goal Object
const goalGeo = new THREE.SphereGeometry(1, 16, 16);
const goalMat = new THREE.MeshStandardMaterial({ color: 0x00ff00, emissive: 0x00aa00, wireframe: true });
let goalMesh = null;

function createGoal(x, y, z) {
  goalMesh = new THREE.Mesh(goalGeo, goalMat);
  goalMesh.position.set(x, y + 1, z);
  scene.add(goalMesh);
  state.goal = { mesh: goalMesh, active: true };
}

// Bullets
const bulletGeo = new THREE.SphereGeometry(0.2, 8, 8);
const playerBulletMat = new THREE.MeshBasicMaterial({ color: 0xffff00 });
const enemyBulletMat = new THREE.MeshBasicMaterial({ color: 0xff0000 });

function fireBullet(origin, dir, isPlayer) {
  const bullet = new THREE.Mesh(bulletGeo, isPlayer ? playerBulletMat : enemyBulletMat);
  bullet.position.copy(origin);
  bullet.position.x += dir * 1.0; // spawn slightly ahead
  scene.add(bullet);
  state.bullets.push({ mesh: bullet, dir: dir, life: 1.5, isPlayer });
}

const explosionGeo = new THREE.SphereGeometry(1, 16, 16);
const explosionMat = new THREE.MeshBasicMaterial({ color: 0xff8800, transparent: true, opacity: 0.8 });

function createExplosion(pos) {
    playExplosionSound();
    const exp = new THREE.Mesh(explosionGeo, explosionMat.clone()); // clone material so opacity can drop individually
    exp.position.copy(pos);
    scene.add(exp);
    state.explosions.push({ mesh: exp, life: 0.3, maxLife: 0.3, hitPlayer: false });
}

// --- PROCEDURAL LEVEL GENERATION ---
function generateLevelData(levelNum) {
  const levelParams = {
    length: 50 + (levelNum * 20), 
    platformWidthMin: Math.max(2, 8 - levelNum * 0.5), 
    platformWidthMax: Math.max(4, 12 - levelNum * 0.5),
    gapMin: 1 + (levelNum * 0.2), 
    gapMax: 3 + (levelNum * 0.3), 
    heightVar: 2 + (levelNum * 0.8), 
    enemyChance: Math.min(0.9, 0.4 + (levelNum * 0.08)), 
    enemyShootMin: Math.max(0.5, 2.5 - (levelNum * 0.2)), 
    enemyShootMax: Math.max(1.0, 4.0 - (levelNum * 0.3)),
  };

  const platforms = [];
  const enemies = [];
  const tanks = [];
  
  // Safe starting platform
  platforms.push({ x: 0, y: -0.5, w: 15 });
  
  let currentX = 15;
  let currentY = -0.5;

  while(currentX < levelParams.length) {
    // Gap
    const gap = levelParams.gapMin + Math.random() * (levelParams.gapMax - levelParams.gapMin);
    currentX += gap;
    
    // Height change
    const hChange = (Math.random() * 2 - 1) * levelParams.heightVar;
    currentY += hChange;
    // clamp Y
    currentY = Math.max(-10, Math.min(15, currentY));
    
    // Platform width
    const w = levelParams.platformWidthMin + Math.random() * (levelParams.platformWidthMax - levelParams.platformWidthMin);
    
    platforms.push({ x: currentX + w/2, y: currentY, w: w });
    
    // Spawn enemies or tanks
    if (w >= 6 && Math.random() < levelParams.enemyChance * 0.4) {
        // Tank needs wide platform
        tanks.push({ x: currentX + w/2, y: currentY });
    } else if (Math.random() < levelParams.enemyChance) {
        // Standard Enemy
        enemies.push({ 
           x: currentX + w/2 + (Math.random()*w/2 - w/4), 
           y: currentY,
           shootMin: levelParams.enemyShootMin,
           shootMax: levelParams.enemyShootMax
        });
    }
    
    currentX += w;
  }

  const goal = { x: currentX + 5, y: currentY };
  return { platforms, enemies, tanks, goal };
}

function updateLevelColors(levelNum) {
  const fogColor = new THREE.Color(0x332211);
  fogColor.r += levelNum * 0.02; // Gets slightly redder/darker each level
  scene.fog.color = fogColor;
  dirLight.color.setHex(0xffaa88);
}

function loadLevel(idx) {
  // Clear old
  for (let p of state.platforms) {
    scene.remove(p.mesh);
  }
  state.platforms = [];

  for (let e of state.enemies) {
    scene.remove(e.mesh);
  }
  state.enemies = [];

  for (let t of state.tanks) {
    scene.remove(t.mesh);
  }
  state.tanks = [];

  for (let b of state.bullets) {
    scene.remove(b.mesh);
  }
  state.bullets = [];

  for (let b of state.bombs) {
    scene.remove(b.mesh);
  }
  state.bombs = [];
  
  for (let exp of state.explosions) {
    scene.remove(exp.mesh);
  }
  state.explosions = [];

  state.plane.active = false;
  planeMesh.visible = false;
  state.plane.timer = 5 + Math.random() * 5;

  if (state.goal && state.goal.mesh) {
    scene.remove(state.goal.mesh);
    state.goal = null;
  }

  // Generate and Load new
  const levelData = generateLevelData(idx);
  updateLevelColors(idx);

  for (let p of levelData.platforms) {
    createPlatform(p.x, p.y, 0, p.w);
  }
  for (let e of levelData.enemies) {
    createEnemy(e.x, e.y, 0, e.shootMin, e.shootMax);
  }
  for (let t of levelData.tanks) {
    createTank(t.x, t.y, 0);
  }
  createGoal(levelData.goal.x, levelData.goal.y, 0);

  // Reset Player
  player.position.set(0, 5, 0);
  state.playerVelocity.set(0,0,0);
  state.facingRight = true;
  state.isGrounded = false;
  state.isDucking = false;

  updateUI();
}

let gameActive = true;

function gameOver() {
    gameActive = false;
    updateUI();
    const vs = document.getElementById('victoryScreen');
    const fs = document.getElementById('finalScore');
    const et = document.getElementById('endTitle');
    if (vs && fs && et) {
        vs.style.display = 'block';
        et.innerText = "GAME OVER";
        et.style.color = "#ff0000";
        fs.innerText = `Final Score: ${score}`;
    }
}

function playerDeath() {
  lives--;
  playerHealth = 100;
  if (lives <= 0) {
      gameOver();
  } else {
      score = checkpointScore; // Reset score to start of level
      loadLevel(currentLevelIdx);
  }
}

function levelComplete() {
  score += 500; // Bonus points
  checkpointScore = score;
  currentLevelIdx++;
  
  if (currentLevelIdx > 10) {
      // Victory
      gameActive = false;
      updateUI();
      const vs = document.getElementById('victoryScreen');
      const fs = document.getElementById('finalScore');
      const et = document.getElementById('endTitle');
      if (vs && fs && et) {
          vs.style.display = 'block';
          et.innerText = "VICTORY!";
          et.style.color = "#00ff55";
          fs.innerText = `Final Score: ${score}`;
      }
      return;
  }
  loadLevel(currentLevelIdx);
}

// Initialize game
loadLevel(currentLevelIdx);


// --- INPUT HANDLING ---
window.addEventListener('keydown', (e) => {
  if (!gameActive) return;
  const key = e.key.toLowerCase();
  if (state.keys.hasOwnProperty(key) || key === ' ') {
    if (key === ' ') {
        if (!state.keys.space) {
            const origin = player.position.clone();
            origin.y += state.isDucking ? 0.4 : 1.2; 
            const dir = state.facingRight ? 1 : -1; 
            fireBullet(origin, dir, true);
        }
        state.keys.space = true;
    } else {
        state.keys[key] = true;
        if (key === 'a') state.facingRight = false;
        if (key === 'd') state.facingRight = true;
    }
  }
});

window.addEventListener('keyup', (e) => {
  const key = e.key.toLowerCase();
  if (state.keys.hasOwnProperty(key) || key === ' ') {
    if (key === ' ') state.keys.space = false;
    else state.keys[key] = false;
  }
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// --- PHYSICS & COLLISION ---
function checkAABB(pos1, size1, pos2, size2) {
  return Math.abs(pos1.x - pos2.x) * 2 < (size1.x + size2.x) &&
         Math.abs(pos1.y - pos2.y) * 2 < (size1.y + size2.y) &&
         Math.abs(pos1.z - pos2.z) * 2 < (size1.z + size2.z);
}

// --- GAME LOOP ---
const clock = new THREE.Clock();

function updatePhysics(dt) {
  if (!gameActive || isPaused) return;
  if (dt > 0.1) dt = 0.1; // clamp dt

  // Ducking Logic
  state.isDucking = state.keys.s && state.isGrounded;
  let playerSizeY = 2.1;

  if (state.isDucking) {
      bodyMesh.scale.y = 0.5; bodyMesh.position.y = 0.6; 
      headMesh.position.y = 1.0; 
      leftArm.scale.y = 0.5; leftArm.position.y = 0.6;
      rightArm.scale.y = 0.5; rightArm.position.y = 0.6;
      leftLeg.scale.y = 0.5; leftLeg.position.y = 0.2;
      rightLeg.scale.y = 0.5; rightLeg.position.y = 0.2;
      playerSizeY = 1.0; 
  } else {
      bodyMesh.scale.y = 1.0; bodyMesh.position.y = 1.2;
      headMesh.position.y = 1.85;
      leftArm.scale.y = 1.0; leftArm.position.y = 1.2;
      rightArm.scale.y = 1.0; rightArm.position.y = 1.2;
      leftLeg.scale.y = 1.0; leftLeg.position.y = 0.4;
      rightLeg.scale.y = 1.0; rightLeg.position.y = 0.4;
      playerSizeY = 2.1;
  }

  // Player Movement
  let moveDir = 0;
  if (state.keys.a && !state.isDucking) moveDir -= 1; 
  if (state.keys.d && !state.isDucking) moveDir += 1;
  
  player.position.x += moveDir * PLAYER_SPEED * dt;

  // Gravity
  state.playerVelocity.y += GRAVITY * dt;
  player.position.y += state.playerVelocity.y * dt;

  // Platform Collisions (Bottom collision)
  state.isGrounded = false;
  const playerSize = { x: 1.0, y: playerSizeY, z: 1.0 };
  
  for (let p of state.platforms) {
    const pSize = { x: p.width, y: p.height, z: p.depth };
    
    if (state.playerVelocity.y <= 0) {
       if (Math.abs(player.position.x - p.mesh.position.x) * 2 < (playerSize.x + pSize.x)) {
         const playerBottom = player.position.y;
         const platformTop = p.mesh.position.y + pSize.y / 2;
         
         // If bottom is near top
         if (playerBottom <= platformTop && playerBottom > platformTop - 1) {
            player.position.y = platformTop;
            state.playerVelocity.y = 0;
            state.isGrounded = true;
         }
       }
    }
  }

  // Jump
  if (state.keys.w && state.isGrounded && !state.isDucking) {
    state.playerVelocity.y = JUMP_FORCE;
    state.isGrounded = false;
  }

  // Fall off world -> death
  if (player.position.y < -20) {
      playerDeath();
      return; 
  }

  // Bullets Update
  for (let i = state.bullets.length - 1; i >= 0; i--) {
      let b = state.bullets[i];
      b.mesh.position.x += b.dir * BULLET_SPEED * dt;
      b.life -= dt;
      if (b.life <= 0) {
          scene.remove(b.mesh);
          state.bullets.splice(i, 1);
      }
  }

  const pCenter = player.position.clone();
  pCenter.y += playerSizeY / 2; 

  // Fighter Plane Logic
  if (!state.plane.active) {
      state.plane.timer -= dt;
      if (state.plane.timer <= 0) {
          state.plane.active = true;
          planeMesh.visible = true;
          planeMesh.position.set(player.position.x - 30, player.position.y + 15, 0);
          state.plane.dropTimer = 0;
      }
  } else {
      planeMesh.position.x += 18 * dt; // Plane flies fast
      
      // Drop bombs
      state.plane.dropTimer -= dt;
      if (state.plane.dropTimer <= 0) {
          state.plane.dropTimer = 0.4 + Math.random() * 0.8; 
          // Drop if vaguely near player
          if (planeMesh.position.x > player.position.x - 20 && planeMesh.position.x < player.position.x + 30) {
              const bomb = new THREE.Mesh(bombGeo, bombMat);
              bomb.position.copy(planeMesh.position);
              scene.add(bomb);
              state.bombs.push({ mesh: bomb, velocityY: 0 });
          }
      }

      // Despawn
      if (planeMesh.position.x > player.position.x + 50) {
          state.plane.active = false;
          planeMesh.visible = false;
          state.plane.timer = 5 + Math.random() * 10;
      }
  }

  // Bombs Update
  for (let i = state.bombs.length - 1; i >= 0; i--) {
      let b = state.bombs[i];
      b.velocityY += GRAVITY * dt;
      b.mesh.position.y += b.velocityY * dt;

      const bSize = { x: 0.8, y: 0.8, z: 0.8 };
      
      if (checkAABB(pCenter, playerSize, b.mesh.position, bSize)) {
          createExplosion(b.mesh.position);
          takeDamage(50);
          scene.remove(b.mesh);
          state.bombs.splice(i, 1);
          continue;
      }

      let hitGround = false;
      for (let p of state.platforms) {
          const pSize = { x: p.width, y: p.height, z: p.depth };
          const pTop = p.mesh.position.y + pSize.y / 2;
          if (Math.abs(b.mesh.position.x - p.mesh.position.x) * 2 < pSize.x && 
              b.mesh.position.y <= pTop && b.mesh.position.y > pTop - 2) {
              hitGround = true;
              break;
          }
      }

      if (hitGround) {
          createExplosion(b.mesh.position);
          scene.remove(b.mesh);
          state.bombs.splice(i, 1);
      } else if (b.mesh.position.y < -20) {
          scene.remove(b.mesh);
          state.bombs.splice(i, 1);
      }
  }

  // Explosions Update
  for (let i = state.explosions.length - 1; i >= 0; i--) {
      let exp = state.explosions[i];
      exp.life -= dt;
      exp.mesh.scale.addScalar(15 * dt);
      
      let newOpacity = (exp.life / exp.maxLife) * 0.8;
      exp.mesh.material.opacity = Math.max(0, newOpacity);

      // Check damage
      if (!exp.hitPlayer && player.position.distanceTo(exp.mesh.position) < exp.mesh.scale.x + 1.0) {
          takeDamage(50);
          exp.hitPlayer = true;
      }

      if (exp.life <= 0) {
          scene.remove(exp.mesh);
          state.explosions.splice(i, 1);
      }
  }

  // Tanks Update
  for (let i = state.tanks.length - 1; i >= 0; i--) {
      let t = state.tanks[i];
      if (!t.active) continue;

      // Patrol
      t.patrolTime += dt;
      t.mesh.position.x = t.patrolCenter + Math.sin(t.patrolTime) * 1.5;

      const tCenter = t.mesh.position.clone();
      tCenter.y += 1.5; 
      const tSize = { x: 3, y: 3, z: 2 };

      // Face player
      const dist = player.position.x - t.mesh.position.x;
      const dir = Math.sign(dist) || 1;
      t.barrel.position.x = dir * 1.5; 

      // Shoot
      t.shootTimer -= dt;
      if (t.shootTimer <= 0) {
         t.shootTimer = 2.0 + Math.random();
         if (Math.abs(dist) < 40) {
             const origin = t.mesh.position.clone();
             origin.y += 2.0; 
             origin.x += dir * 1.6;
             fireBullet(origin, dir, false);
         }
      }

      // Check collision with player bullets
      for (let j = state.bullets.length - 1; j >= 0; j--) {
          let b = state.bullets[j];
          if (!b.isPlayer) continue; 

          const bSize = { x: 0.4, y: 0.4, z: 0.4 }; 
          
          if (checkAABB(tCenter, tSize, b.mesh.position, bSize)) {
              t.hp--;
              t.hpFg.scale.x = Math.max(0, t.hp / t.maxHp);
              
              scene.remove(b.mesh);
              state.bullets.splice(j, 1);
              
              if (t.hp <= 0) {
                  createExplosion(tCenter);
                  scene.remove(t.mesh);
                  t.active = false;
                  state.tanks.splice(i, 1);
                  score += 300;
                  updateUI();
              }
              break;
          }
      }
  }


  // Enemy Update & Bullet collision
  for (let i = state.enemies.length - 1; i >= 0; i--) {
      let e = state.enemies[i];
      if (!e.active) continue;
      
      const eCenter = e.mesh.position.clone();
      eCenter.y += 1.05; 
      const eSize = { x: 1.2, y: 2.1, z: 1.0 };

      // Enemy AI (Shooting)
      e.shootTimer -= dt;
      if (e.shootTimer <= 0) {
         e.shootTimer = e.shootMin + Math.random() * (e.shootMax - e.shootMin);
         
         const dist = player.position.x - e.mesh.position.x;
         if (Math.abs(dist) < 30) {
             const dir = Math.sign(dist) || 1;
             const origin = e.mesh.position.clone();
             origin.y += 1.2; 
             fireBullet(origin, dir, false);
         }
      }
      
      // Check collision with player bullets
      for (let j = state.bullets.length - 1; j >= 0; j--) {
          let b = state.bullets[j];
          if (!b.isPlayer) continue; 

          const bSize = { x: 0.4, y: 0.4, z: 0.4 }; 
          
          if (checkAABB(eCenter, eSize, b.mesh.position, bSize)) {
              e.hp--;
              e.hpFg.scale.x = Math.max(0, e.hp / e.maxHp);
              
              scene.remove(b.mesh);
              state.bullets.splice(j, 1);
              
              if (e.hp <= 0) {
                  scene.remove(e.mesh);
                  e.active = false;
                  state.enemies.splice(i, 1);
                  score += 100;
                  updateUI();
              }
              break;
          }
      }
  }

  // Check collision between player and enemy bullets
  for (let j = state.bullets.length - 1; j >= 0; j--) {
    let b = state.bullets[j];
    if (b.isPlayer) continue; 

    const bSize = { x: 0.4, y: 0.4, z: 0.4 }; 
    
    if (checkAABB(pCenter, playerSize, b.mesh.position, bSize)) {
        takeDamage(25);
        scene.remove(b.mesh);
        state.bullets.splice(j, 1);
    }
  }

  // Invincibility Blinking
  if (state.invincibleTimer > 0) {
      state.invincibleTimer -= dt;
      player.visible = Math.floor(state.invincibleTimer * 10) % 2 === 0;
  } else {
      player.visible = true;
  }

  // Check collision between player and Goal
  if (state.goal && state.goal.active) {
     if (state.goal.mesh) {
         state.goal.mesh.rotation.y += 2 * dt; 
         state.goal.mesh.rotation.x += 1 * dt;
     }

     const gCenter = state.goal.mesh.position.clone();
     const gSize = { x: 2, y: 2, z: 2 };
     if (checkAABB(pCenter, playerSize, gCenter, gSize)) {
         levelComplete();
         return;
     }
  }

  // Update light position
  dirLight.position.x = player.position.x + 10;

  // Camera Follow
  const targetCamX = player.position.x + cameraOffset.x;
  const targetCamY = Math.max(player.position.y + cameraOffset.y, 4);
  
  camera.position.x += (targetCamX - camera.position.x) * 5 * dt;
  camera.position.y += (targetCamY - camera.position.y) * 5 * dt;
  camera.position.z = player.position.z + cameraOffset.z;
  
  // Look slightly ahead of player
  camera.lookAt(camera.position.x, player.position.y + 2, player.position.z);

  // Update Floating Health Bar Position
  const healthOverlay = document.getElementById('floatingHealth');
  if (gameActive) {
      healthOverlay.style.display = 'block';
      const screenPos = pCenter.clone();
      screenPos.y += (playerSizeY / 2) + 0.5; 
      
      screenPos.project(camera);
      
      const x = (screenPos.x *  0.5 + 0.5) * window.innerWidth;
      const y = (screenPos.y * -0.5 + 0.5) * window.innerHeight;
      
      healthOverlay.style.left = `${x}px`;
      healthOverlay.style.top = `${y}px`;
      
      const fill = document.getElementById('healthFill');
      if (fill) {
          fill.style.width = `${Math.max(0, playerHealth)}%`;
          fill.style.backgroundColor = playerHealth > 50 ? '#00ff00' : (playerHealth > 25 ? '#ffff00' : '#ff0000');
      }
  } else {
      if (healthOverlay) healthOverlay.style.display = 'none';
  }
}

function animate() {
  requestAnimationFrame(animate);
  const dt = clock.getDelta();
  updatePhysics(dt);
  renderer.render(scene, camera);
}

animate();

// --- RESTART BUTTON ---
document.getElementById('restartBtn').addEventListener('click', () => {
    document.getElementById('victoryScreen').style.display = 'none';
    lives = 3;
    playerHealth = 100;
    score = 0;
    checkpointScore = 0;
    currentLevelIdx = 1;
    gameActive = true;
    isPaused = false;
    document.getElementById('playBtn').style.display = 'none';
    document.getElementById('pauseBtn').style.display = 'inline-block';
    
    for (let k in state.keys) {
        state.keys[k] = false;
    }
    
    loadLevel(currentLevelIdx);
});

// --- TOP UI CONTROLS ---
document.getElementById('pauseBtn').addEventListener('click', () => {
    isPaused = true;
    document.getElementById('pauseBtn').style.display = 'none';
    document.getElementById('playBtn').style.display = 'inline-block';
});

document.getElementById('playBtn').addEventListener('click', () => {
    isPaused = false;
    document.getElementById('playBtn').style.display = 'none';
    document.getElementById('pauseBtn').style.display = 'inline-block';
});

document.getElementById('hardRestartBtn').addEventListener('click', () => {
    document.getElementById('victoryScreen').style.display = 'none';
    lives = 3;
    playerHealth = 100;
    score = 0;
    checkpointScore = 0;
    currentLevelIdx = 1;
    gameActive = true;
    isPaused = false;
    document.getElementById('playBtn').style.display = 'none';
    document.getElementById('pauseBtn').style.display = 'inline-block';
    
    for (let k in state.keys) {
        state.keys[k] = false;
    }
    
    loadLevel(currentLevelIdx);
});
