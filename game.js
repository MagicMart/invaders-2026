/// <reference path="./types.js" />

const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('gameCanvas'));
const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));

// Your actual pixel art resolution
const NATIVE_WIDTH = 320;
const NATIVE_HEIGHT = 240;

// Disable smoothing for crisp pixels
ctx.imageSmoothingEnabled = false;

function resizeCanvas() {
    // Calculate integer scale factor
    const scaleX = Math.floor(window.innerWidth / NATIVE_WIDTH);
    const scaleY = Math.floor(window.innerHeight / NATIVE_HEIGHT);
    const scale = Math.max(1, Math.min(scaleX, scaleY));

    // Set display size (CSS)
    canvas.style.width = (NATIVE_WIDTH * scale) + 'px';
    canvas.style.height = (NATIVE_HEIGHT * scale) + 'px';

    // Set actual canvas resolution
    canvas.width = NATIVE_WIDTH;
    canvas.height = NATIVE_HEIGHT;

    // Re-apply context settings after resize
    ctx.imageSmoothingEnabled = false;
}

window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// Difficulty settings (speeds in pixels per second, shot delays in seconds)
// Shot delays are the time between shots for the whole wave, not for each alien
const difficultySettings = {
    easy: { baseSpeed: 7.2, speedIncrement: 4.8, minShotDelay: 1.2, maxShotDelay: 2.4 },
    medium: { baseSpeed: 12, speedIncrement: 7.2, minShotDelay: 0.7, maxShotDelay: 1.5 },
    hard: { baseSpeed: 19.2, speedIncrement: 9.6, minShotDelay: 0.4, maxShotDelay: 0.9 }
};

/** @type {'easy' | 'medium' | 'hard'} */
let currentDifficulty = 'medium';
let gameStarted = false;

// Game state
/** @type {GameState} */
let gameState = {
    score: 0,
    lives: 3,
    level: 1,
    paused: false,
    gameOver: false
};

// Player
/** @type {Player} */
const player = {
    x: NATIVE_WIDTH / 2 - 10,
    y: NATIVE_HEIGHT - 24,
    width: 20,
    height: 12,
    speed: 72, // pixels per second
    dx: 0
};

// Freeze and screen flash when the player is hit
const hitPauseDuration = 0.4; // Seconds
const hitFlashOpacity = 0.7; // Opacity at the moment of the hit, fading to 0 over the pause
let hitPauseTimer = 0; // Seconds until play resumes

// Bullets
/** @type {Bullet[]} */
let bullets = [];
const bulletSpeed = 120; // pixels per second
const bulletWidth = 2;
const bulletHeight = 6;
const playerShotDelay = 0.3; // Minimum seconds between player shots
let playerShotTimer = 0; // Seconds until the player can shoot again

// Aliens
/** @type {Alien[]} */
let aliens = [];
const alienRows = 5;
const alienCols = 11;
const alienWidth = 16;
const alienHeight = 12;
const alienPadding = 4;
let alienSpeed = 12; // pixels per second
let alienDirection = 1;
let alienDropDistance = 8; // Native pixels per drop
const alienSpeedUpMultiplier = 3; // Added to a base multiplier of 1 as aliens are destroyed, so the last alien moves at almost 4x alienSpeed

// Alien bullets
/** @type {Bullet[]} */
let alienBullets = [];
const alienBulletSpeed = 72; // pixels per second
let alienShotTimer = 0; // Seconds until the wave's next shot, set by createAliens and after each shot

// Explosion particles
/** @type {Particle[]} */
let particles = [];
const particlesPerExplosion = 24;
const particleMaxSpeed = 60; // pixels per second
const particleMaxLife = 0.5; // Seconds

// Keyboard state
/** @type {Record<string, boolean>} */
const keys = {};

// Gamepad state
/** @type {{connected: boolean, shootPressed: boolean, pausePressed: boolean, restartPressed: boolean}} */
const gamepadState = {
    connected: false,
    shootPressed: false,
    pausePressed: false,
    restartPressed: false
};

// Timing
let lastFrameTime = 0; // Will be initialized on first frame
let deltaTime = 0;
const MAX_DELTA_TIME = 0.1; // Cap at 100ms (10 FPS minimum)

// Sound effects, generated with the Web Audio API so there are no audio files
/** @type {AudioContext | null} */
let audioCtx = null; // Created by initAudio, because browsers block audio until the user interacts with the page
/** @type {GainNode | null} */
let masterGain = null; // Every sound goes through this, so muting also silences sounds already playing
/** @type {AudioBuffer | null} */
let noiseBuffer = null;
const MUTED_STORAGE_KEY = 'spaceInvadersMuted';
let muted = loadMuted();

// Alien march
const marchNotes = [98, 87, 78, 73]; // Hz
const marchInterval = 0.8; // Seconds between notes with a full wave, shortened as aliens are destroyed
let marchTimer = 0; // Seconds until the next note, set by createAliens and after each note
let marchStep = 0; // Index of the next note in marchNotes

/**
 * Read the saved mute setting
 * @returns {boolean} False if nothing is saved or storage is blocked
 */
function loadMuted() {
    try {
        return localStorage.getItem(MUTED_STORAGE_KEY) === 'true';
    } catch {
        return false;
    }
}

// Turn sound on or off and save the choice
function toggleMute() {
    muted = !muted;
    if (masterGain) masterGain.gain.value = muted ? 0 : 1;
    try {
        localStorage.setItem(MUTED_STORAGE_KEY, String(muted));
    } catch {
        // Storage is blocked, so the setting only lasts until the page closes
    }
    updateMuteLabel();
}

// Set up audio on the first call, and resume it if the browser has suspended it
function initAudio() {
    if (!audioCtx) {
        audioCtx = new AudioContext();
        masterGain = audioCtx.createGain();
        masterGain.gain.value = muted ? 0 : 1;
        masterGain.connect(audioCtx.destination);

        // One second of white noise, reused by playNoise
        noiseBuffer = audioCtx.createBuffer(1, audioCtx.sampleRate, audioCtx.sampleRate);
        const samples = noiseBuffer.getChannelData(0);
        for (let i = 0; i < samples.length; i++) {
            samples[i] = Math.random() * 2 - 1;
        }
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
}

/**
 * Play a tone that slides between two pitches and fades out
 * @param {OscillatorType} type
 * @param {number} startFreq Hz
 * @param {number} endFreq Hz
 * @param {number} duration Seconds
 * @param {number} volume 0 to 1
 * @param {number} [delay] Seconds to wait before it starts
 */
function playTone(type, startFreq, endFreq, duration, volume, delay = 0) {
    if (!audioCtx || !masterGain) return;
    const start = audioCtx.currentTime + delay;
    const end = start + duration;

    const osc = audioCtx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, start);
    osc.frequency.exponentialRampToValueAtTime(endFreq, end);

    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, end); // An exponential ramp can't reach 0

    osc.connect(gain).connect(masterGain);
    osc.start(start);
    osc.stop(end);
}

/**
 * Play a burst of noise that fades out
 * @param {number} duration Seconds, up to the 1 second length of noiseBuffer
 * @param {number} volume 0 to 1
 */
function playNoise(duration, volume) {
    if (!audioCtx || !masterGain) return;
    const start = audioCtx.currentTime;
    const end = start + duration;

    const source = audioCtx.createBufferSource();
    source.buffer = noiseBuffer;

    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, end); // An exponential ramp can't reach 0

    source.connect(gain).connect(masterGain);
    source.start(start);
    source.stop(end);
}

const sounds = {
    playerShot: () => playTone('square', 880, 220, 0.15, 0.06),
    alienShot: () => playTone('sawtooth', 330, 110, 0.2, 0.04),
    alienHit: () => {
        playNoise(0.15, 0.1);
        playTone('square', 300, 60, 0.15, 0.06);
    },
    lifeLost: () => {
        playNoise(0.4, 0.12);
        playTone('sawtooth', 400, 50, 0.6, 0.1);
    },
    levelCleared: () => {
        [523, 659, 784, 1047].forEach((freq, i) => playTone('square', freq, freq, 0.12, 0.06, i * 0.1));
    },
    gameOver: () => {
        [392, 330, 262, 196].forEach((freq, i) => playTone('square', freq, freq * 0.9, 0.35, 0.08, i * 0.3));
    }
};

/**
 * Play the next march note when its timer runs out
 * @param {number} speedMultiplier How much faster the aliens are moving than with a full wave
 */
function updateMarch(speedMultiplier) {
    marchTimer -= deltaTime;
    if (marchTimer > 0) return;

    const freq = marchNotes[marchStep];
    playTone('square', freq, freq * 0.8, 0.12, 0.1);
    marchStep = (marchStep + 1) % marchNotes.length;
    marchTimer = marchInterval / speedMultiplier;
}

// Gamepad event listeners
window.addEventListener('gamepadconnected', (e) => {
    const event = /** @type {GamepadEvent} */ (e);
    console.log('Gamepad connected:', event.gamepad.id);
    gamepadState.connected = true;
});

window.addEventListener('gamepaddisconnected', () => {
    console.log('Gamepad disconnected');
    gamepadState.connected = false;
});

// Poll gamepad input
function pollGamepad() {
    const gamepads = navigator.getGamepads();
    const gamepad = gamepads[0];

    if (!gamepad) return;

    // Left stick X-axis (index 0) or D-pad
    const axisX = gamepad.axes[0];
    const dpadLeft = gamepad.buttons[14]?.pressed ?? false;
    const dpadRight = gamepad.buttons[15]?.pressed ?? false;

    // Movement: left stick or D-pad
    if (axisX < -0.3 || dpadLeft) {
        player.dx = -player.speed;
    } else if (axisX > 0.3 || dpadRight) {
        player.dx = player.speed;
    } else if (!keys['ArrowLeft'] && !keys['ArrowRight']) {
        // Only reset if keyboard isn't being used
        player.dx = 0;
    }

    // A button (index 0) - Shoot
    const shootButton = gamepad.buttons[0]?.pressed ?? false;
    if (shootButton && !gamepadState.shootPressed) {
        if (!gameState.paused && !gameState.gameOver) {
            shoot();
        }
    }
    gamepadState.shootPressed = shootButton;

    // Start button (index 9) - Pause
    const pauseButton = gamepad.buttons[9]?.pressed ?? false;
    if (pauseButton && !gamepadState.pausePressed) {
        if (!gameState.gameOver) {
            gameState.paused = !gameState.paused;
        }
    }
    gamepadState.pausePressed = pauseButton;

    // Select button (index 8) - Restart when game over
    const restartButton = gamepad.buttons[8]?.pressed ?? false;
    if (restartButton && !gamepadState.restartPressed) {
        if (gameState.gameOver) {
            restartGame();
        }
    }
    gamepadState.restartPressed = restartButton;
}

// Background image
const backgroundImage = new Image();
backgroundImage.src = 'images/game_background.jpg';

// Player image
const playerImage = new Image();
playerImage.src = 'images/player.png';

/**
 * Pick a random delay before the wave's next shot, within the current difficulty's range
 * @returns {number} Delay in seconds
 */
function randomShotDelay() {
    const { minShotDelay, maxShotDelay } = difficultySettings[currentDifficulty];
    return minShotDelay + Math.random() * (maxShotDelay - minShotDelay);
}

// Initialize aliens, the wave's shot timer and the march
function createAliens() {
    aliens = [];
    alienShotTimer = randomShotDelay();
    marchTimer = marchInterval;
    marchStep = 0;
    for (let row = 0; row < alienRows; row++) {
        for (let col = 0; col < alienCols; col++) {
            aliens.push({
                x: col * (alienWidth + alienPadding) + 20,
                y: row * (alienHeight + alienPadding) + 20,
                width: alienWidth,
                height: alienHeight,
                alive: true,
                type: row < 1 ? 3 : row < 3 ? 2 : 1 // Different point values
            });
        }
    }
}

// Draw player
function drawPlayer() {
    if (playerImage.complete && playerImage.naturalWidth > 0) {
        ctx.drawImage(playerImage, player.x, player.y, player.width, player.height);
    } else {
        // Fallback to rectangle if image is still loading or failed to load
        ctx.fillStyle = '#0f0';
        ctx.fillRect(player.x, player.y, player.width, player.height);
    }
}

/**
 * Get the color for an alien type
 * @param {number} type
 * @returns {string}
 */
function alienColor(type) {
    return type === 3 ? '#f00' : type === 2 ? '#ff0' : '#0ff';
}

/**
 * Draw alien
 * @param {Alien} alien
 */
function drawAlien(alien) {
    if (!alien.alive) return;

    ctx.fillStyle = alienColor(alien.type);

    // Simple alien shape
    ctx.fillRect(alien.x + 2, alien.y, 12, 8);
    ctx.fillRect(alien.x, alien.y + 4, 16, 6);
    ctx.fillRect(alien.x + 4, alien.y + 10, 2, 2);
    ctx.fillRect(alien.x + 10, alien.y + 10, 2, 2);
}

/**
 * Draw bullet
 * @param {Bullet} bullet
 */
function drawBullet(bullet) {
    ctx.fillStyle = '#fff';
    ctx.fillRect(bullet.x, bullet.y, bulletWidth, bulletHeight);
}

/**
 * Draw alien bullet
 * @param {Bullet} bullet
 */
function drawAlienBullet(bullet) {
    ctx.fillStyle = '#f00';
    ctx.fillRect(bullet.x, bullet.y, bulletWidth, bulletHeight);
}

/**
 * Draw explosion particle, shrinking to 1 pixel as its life runs out
 * @param {Particle} particle
 */
function drawParticle(particle) {
    const size = Math.ceil(particle.life / particleMaxLife * 4);
    ctx.fillStyle = particle.color;
    // Whole pixels keep the debris crisp
    ctx.fillRect(Math.round(particle.x), Math.round(particle.y), size, size);
}

/**
 * Burst an alien into particles flying out from its center
 * @param {Alien} alien
 */
function explodeAlien(alien) {
    for (let i = 0; i < particlesPerExplosion; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = (0.3 + Math.random() * 0.7) * particleMaxSpeed;
        particles.push({
            x: alien.x + alien.width / 2,
            y: alien.y + alien.height / 2,
            dx: Math.cos(angle) * speed,
            dy: Math.sin(angle) * speed,
            life: (0.5 + Math.random() * 0.5) * particleMaxLife,
            color: i % 3 === 0 ? '#fff' : alienColor(alien.type)
        });
    }
}

// Move explosion particles and remove expired ones
function updateParticles() {
    particles = particles.filter(particle => {
        particle.x += particle.dx * deltaTime;
        particle.y += particle.dy * deltaTime;
        particle.life -= deltaTime;
        return particle.life > 0;
    });
}

// Update player position and shot cooldown
function updatePlayer() {
    playerShotTimer = Math.max(0, playerShotTimer - deltaTime);
    player.x += player.dx * deltaTime;

    // Boundaries
    if (player.x < 0) player.x = 0;
    if (player.x + player.width > canvas.width) {
        player.x = canvas.width - player.width;
    }
}

// Update bullets
function updateBullets() {
    bullets = bullets.filter(bullet => {
        bullet.y -= bulletSpeed * deltaTime;
        return bullet.y > 0;
    });

    alienBullets = alienBullets.filter(bullet => {
        bullet.y += alienBulletSpeed * deltaTime;
        return bullet.y < canvas.height;
    });
}

// Update aliens
function updateAliens() {
    let hitEdge = false;

    // Speed up as aliens are destroyed
    const aliveAliens = aliens.filter(a => a.alive);
    const aliveCount = aliveAliens.length;
    const totalAliens = alienRows * alienCols;
    const speedMultiplier = 1 + ((totalAliens - aliveCount) / totalAliens) * alienSpeedUpMultiplier;
    const currentSpeed = alienSpeed * speedMultiplier;
    updateMarch(speedMultiplier);

    aliens.forEach(alien => {
        if (!alien.alive) return;

        alien.x += currentSpeed * alienDirection * deltaTime;

        if (alien.x <= 0 || alien.x + alien.width >= canvas.width) {
            hitEdge = true;
        }
    });

    // One random living alien shoots each time the wave's timer runs out
    alienShotTimer -= deltaTime;
    if (alienShotTimer <= 0) {
        const shooter = aliveAliens[Math.floor(Math.random() * aliveCount)];
        alienBullets.push({
            x: shooter.x + shooter.width / 2,
            y: shooter.y + shooter.height
        });
        sounds.alienShot();
        alienShotTimer = randomShotDelay();
    }

    if (hitEdge) {
        alienDirection *= -1;
        aliens.forEach(alien => {
            if (alien.alive) alien.y += alienDropDistance; // No deltaTime - instant drop
        });
    }
}

// Check collisions
function checkCollisions() {
    // Player bullets vs aliens
    const bulletsToRemove = new Set();

    for (let bulletIndex = 0; bulletIndex < bullets.length; bulletIndex++) {
        const bullet = bullets[bulletIndex];

        for (let alienIndex = 0; alienIndex < aliens.length; alienIndex++) {
            const alien = aliens[alienIndex];

            if (alien.alive &&
                bullet.x < alien.x + alien.width &&
                bullet.x + bulletWidth > alien.x &&
                bullet.y < alien.y + alien.height &&
                bullet.y + bulletHeight > alien.y) {

                alien.alive = false;
                explodeAlien(alien);
                sounds.alienHit();
                bulletsToRemove.add(bulletIndex);
                gameState.score += alien.type * 10;
                updateScore();
                break; // Bullet can only hit one alien
            }
        }
    }

    // Remove hit bullets
    bullets = bullets.filter((_, index) => !bulletsToRemove.has(index));

    // Alien bullets vs player
    const alienBulletsToRemove = new Set();

    for (let index = 0; index < alienBullets.length; index++) {
        const bullet = alienBullets[index];

        if (bullet.x < player.x + player.width &&
            bullet.x + bulletWidth > player.x &&
            bullet.y < player.y + player.height &&
            bullet.y + bulletHeight > player.y) {

            alienBulletsToRemove.add(index);
            loseLife();
        }
    }

    alienBullets = alienBullets.filter((_, index) => !alienBulletsToRemove.has(index));

    // Check if aliens reached the top of the player's ship
    aliens.forEach(alien => {
        if (alien.alive && alien.y + alien.height >= player.y) {
            endGame();
        }
    });

    // Check if all aliens defeated
    if (aliens.every(alien => !alien.alive)) {
        nextLevel();
    }
}

// Shoot a bullet, unless the menu is showing, play is frozen after a hit or the last shot was less than playerShotDelay ago
function shoot() {
    if (!gameStarted || hitPauseTimer > 0 || playerShotTimer > 0) return;
    playerShotTimer = playerShotDelay;

    bullets.push({
        x: player.x + player.width / 2 - bulletWidth / 2,
        y: player.y
    });
    sounds.playerShot();
}

// Lose a life and start the hit pause and flash
function loseLife() {
    gameState.lives--;
    hitPauseTimer = hitPauseDuration;
    updateLives();

    if (gameState.lives <= 0) {
        endGame();
    } else {
        sounds.lifeLost();
    }
}

// Count down the hit pause, then move the player back to the center unless the game is over
function updateHitPause() {
    hitPauseTimer = Math.max(0, hitPauseTimer - deltaTime);
    if (hitPauseTimer === 0 && !gameState.gameOver) {
        player.x = NATIVE_WIDTH / 2 - 10;
    }
}

// Next level
function nextLevel() {
    gameState.level++;
    alienSpeed += difficultySettings[currentDifficulty].speedIncrement;
    updateLevel();
    createAliens();
    sounds.levelCleared();
}

// Update UI
function updateScore() {
    const scoreElement = document.getElementById('score');
    if (scoreElement) scoreElement.textContent = gameState.score.toString();
}

function updateLives() {
    const livesElement = document.getElementById('lives');
    if (livesElement) livesElement.textContent = gameState.lives.toString();
}

function updateLevel() {
    const levelElement = document.getElementById('level');
    if (levelElement) levelElement.textContent = gameState.level.toString();
}

function updateMuteLabel() {
    const muteLabelElement = document.getElementById('muteLabel');
    if (muteLabelElement) muteLabelElement.textContent = muted ? 'Unmute' : 'Mute';
}

// End game. Can be called more than once in a frame, but only the first call does anything
function endGame() {
    if (gameState.gameOver) return;
    gameState.gameOver = true;
    sounds.gameOver();
    const finalScoreElement = document.getElementById('finalScore');
    const gameOverElement = document.getElementById('gameOver');
    if (finalScoreElement) finalScoreElement.textContent = gameState.score.toString();
    if (gameOverElement) gameOverElement.style.display = 'block';
}

// Start game with selected difficulty
/** @param {'easy' | 'medium' | 'hard'} difficulty */
function startGame(difficulty) {
    initAudio();
    currentDifficulty = difficulty;
    gameStarted = true;
    alienSpeed = difficultySettings[difficulty].baseSpeed;
    alienDirection = 1;

    gameState = {
        score: 0,
        lives: 3,
        level: 1,
        paused: false,
        gameOver: false
    };

    player.x = NATIVE_WIDTH / 2 - 10;
    bullets = [];
    alienBullets = [];
    particles = [];
    playerShotTimer = 0;
    hitPauseTimer = 0;

    // Reset timing
    lastFrameTime = 0;
    deltaTime = 0;

    createAliens();
    updateScore();
    updateLives();
    updateLevel();

    const difficultyMenu = document.getElementById('difficultyMenu');
    if (difficultyMenu) difficultyMenu.style.display = 'none';
}

// Restart game - show difficulty menu again
function restartGame() {
    gameStarted = false;

    const gameOverElement = document.getElementById('gameOver');
    if (gameOverElement) gameOverElement.style.display = 'none';

    const difficultyMenu = document.getElementById('difficultyMenu');
    if (difficultyMenu) difficultyMenu.style.display = 'block';
}

// Draw everything
function draw() {
    // Draw background image (or clear if still loading or failed to load)
    if (backgroundImage.complete && backgroundImage.naturalWidth > 0) {
        ctx.drawImage(backgroundImage, 0, 0, canvas.width, canvas.height);
    } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
    }

    drawPlayer();

    aliens.forEach(drawAlien);
    particles.forEach(drawParticle);
    bullets.forEach(drawBullet);
    alienBullets.forEach(drawAlienBullet);

    if (hitPauseTimer > 0) {
        const opacity = hitFlashOpacity * hitPauseTimer / hitPauseDuration;
        ctx.fillStyle = `rgba(255, 255, 255, ${opacity})`;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    if (gameState.paused) {
        ctx.fillStyle = '#0f0';
        ctx.font = '20px Courier New';
        ctx.textAlign = 'center';
        ctx.fillText('PAUSED', canvas.width / 2, canvas.height / 2);
    }
}

// Game loop
/**
 * @param {number} currentTime Milliseconds, from requestAnimationFrame
 */
function gameLoop(currentTime) {
    // Calculate delta time
    if (lastFrameTime === 0) {
        // First frame - don't update physics
        lastFrameTime = currentTime;
        deltaTime = 0;
    } else {
        deltaTime = (currentTime - lastFrameTime) / 1000; // Convert to seconds
        lastFrameTime = currentTime;

        // Clamp delta time to prevent huge jumps
        if (deltaTime > MAX_DELTA_TIME) {
            deltaTime = MAX_DELTA_TIME;
        }
    }

    // Poll gamepad input every frame (even when game over for restart)
    pollGamepad();

    if (!gameStarted) {
        // Waiting for difficulty selection
        requestAnimationFrame(gameLoop);
        return;
    }

    if (gameState.gameOver) {
        // Let the flash from the final hit fade out
        if (hitPauseTimer > 0) {
            updateHitPause();
            draw();
        }
        // Keep polling for restart input
        requestAnimationFrame(gameLoop);
        return;
    }

    if (!gameState.paused && deltaTime > 0) {
        if (hitPauseTimer > 0) {
            updateHitPause();
        } else {
            updatePlayer();
            updateBullets();
            updateAliens();
            updateParticles();
            checkCollisions();
        }
    }

    draw();
    requestAnimationFrame(gameLoop);
}

// Keyboard controls
document.addEventListener('keydown', (e) => {
    keys[e.key] = true;

    if (e.key === 'ArrowLeft') {
        player.dx = -player.speed;
    } else if (e.key === 'ArrowRight') {
        player.dx = player.speed;
    } else if (e.key === ' ') {
        e.preventDefault();
        if (!gameState.paused && !gameState.gameOver) {
            shoot();
        }
    } else if (e.key === 'p' || e.key === 'P') {
        if (!gameState.gameOver) {
            gameState.paused = !gameState.paused;
        }
    } else if ((e.key === 'm' || e.key === 'M') && !e.repeat) {
        toggleMute();
    }
});

document.addEventListener('keyup', (e) => {
    keys[e.key] = false;

    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        player.dx = 0;
    }
});

// Show the saved mute setting
updateMuteLabel();

// Start game loop (waits for difficulty selection)
requestAnimationFrame(gameLoop);
