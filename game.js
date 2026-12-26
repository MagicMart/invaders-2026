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
let alienDropDistance = 8;
const alienSpeedUpMultiplier = 3; // Added to a base multiplier of 1 as aliens are destroyed, so the last alien moves at almost 4x alienSpeed

// Alien bullets
/** @type {Bullet[]} */
let alienBullets = [];
const alienBulletSpeed = 72; // pixels per second
let alienShotTimer = 0; // Seconds until the wave's next shot, set by createAliens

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

// Initialize aliens and the wave's shot timer
function createAliens() {
    aliens = [];
    alienShotTimer = randomShotDelay();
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
 * Draw alien
 * @param {Alien} alien
 */
function drawAlien(alien) {
    if (!alien.alive) return;

    ctx.fillStyle = alien.type === 3 ? '#f00' : alien.type === 2 ? '#ff0' : '#0ff';

    // Simple alien shape (scaled to 40% of original)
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

// Shoot a bullet, unless the last shot was less than playerShotDelay ago
function shoot() {
    if (playerShotTimer > 0) return;
    playerShotTimer = playerShotDelay;

    bullets.push({
        x: player.x + player.width / 2 - bulletWidth / 2,
        y: player.y
    });
}

// Lose a life
function loseLife() {
    gameState.lives--;
    updateLives();

    if (gameState.lives <= 0) {
        endGame();
    } else {
        player.x = NATIVE_WIDTH / 2 - 10;
    }
}

// Next level
function nextLevel() {
    gameState.level++;
    alienSpeed += difficultySettings[currentDifficulty].speedIncrement;
    updateLevel();
    createAliens();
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

// End game
function endGame() {
    gameState.gameOver = true;
    const finalScoreElement = document.getElementById('finalScore');
    const gameOverElement = document.getElementById('gameOver');
    if (finalScoreElement) finalScoreElement.textContent = gameState.score.toString();
    if (gameOverElement) gameOverElement.style.display = 'block';
}

// Start game with selected difficulty
/** @param {'easy' | 'medium' | 'hard'} difficulty */
function startGame(difficulty) {
    currentDifficulty = difficulty;
    gameStarted = true;
    alienSpeed = difficultySettings[difficulty].baseSpeed;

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
    playerShotTimer = 0;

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
    bullets.forEach(drawBullet);
    alienBullets.forEach(drawAlienBullet);

    if (gameState.paused) {
        ctx.fillStyle = '#0f0';
        ctx.font = '20px Courier New';
        ctx.textAlign = 'center';
        ctx.fillText('PAUSED', canvas.width / 2, canvas.height / 2);
    }
}

// Game loop
/**
 * @param {number} currentTime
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
        // Keep polling for restart input
        requestAnimationFrame(gameLoop);
        return;
    }

    if (!gameState.paused && deltaTime > 0) {
        updatePlayer();
        updateBullets();
        updateAliens();
        checkCollisions();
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
    }
});

document.addEventListener('keyup', (e) => {
    keys[e.key] = false;

    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        player.dx = 0;
    }
});

// Start game loop (waits for difficulty selection)
requestAnimationFrame(gameLoop);
