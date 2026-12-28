/// <reference path="./types.js" />

const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('gameCanvas'));
const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));

// Your actual pixel art resolution
const NATIVE_WIDTH = 320;
const NATIVE_HEIGHT = 240;

// Set once, because setting the size clears the canvas and resets the context
canvas.width = NATIVE_WIDTH;
canvas.height = NATIVE_HEIGHT;

// Disable smoothing for crisp pixels
ctx.imageSmoothingEnabled = false;

// Fit the canvas into the space left by the body padding and the elements around it, by changing only its CSS size
function resizeCanvas() {
    const container = /** @type {HTMLElement} */ (document.getElementById('gameContainer'));
    const bodyStyle = getComputedStyle(document.body);
    const paddingX = Number.parseFloat(bodyStyle.paddingLeft) + Number.parseFloat(bodyStyle.paddingRight);
    const paddingY = Number.parseFloat(bodyStyle.paddingTop) + Number.parseFloat(bodyStyle.paddingBottom);
    const borderX = canvas.offsetWidth - canvas.clientWidth;
    // Score bar, instructions, margins and border. Measured in fractions, because offsetHeight rounds and could make the page scroll
    const surroundingsY = container.getBoundingClientRect().height - canvas.getBoundingClientRect().height + borderX;

    const scaleX = (window.innerWidth - paddingX - borderX) / NATIVE_WIDTH;
    const scaleY = (window.innerHeight - paddingY - surroundingsY) / NATIVE_HEIGHT;
    // Never below half size, even if the page then has to scroll
    let scale = Math.max(0.5, Math.min(scaleX, scaleY));
    // Whole numbers keep pixels even, but below 2 rounding down would waste too much of a small screen
    scale = scale >= 2 ? Math.floor(scale) : Math.floor(scale * 100) / 100;

    canvas.style.width = (NATIVE_WIDTH * scale) + 'px';
    canvas.style.height = (NATIVE_HEIGHT * scale) + 'px';
}

window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// Difficulty settings (speeds in pixels per second, shot delays in seconds)
// Shot delays are the time between shots for the whole wave, not for each alien
// campingDelay is how long the player can stay in one place before aliens aim at them, and then one in every aimedShotInterval shots is aimed, not counting shots from aliens too close to aim (aimedShotMinHeight)
const difficultySettings = {
    easy: { baseSpeed: 7.2, speedIncrement: 4.8, minShotDelay: 1.2, maxShotDelay: 2.4, campingDelay: 3, aimedShotInterval: 3 },
    medium: { baseSpeed: 12, speedIncrement: 7.2, minShotDelay: 0.7, maxShotDelay: 1.5, campingDelay: 2, aimedShotInterval: 2 },
    hard: { baseSpeed: 19.2, speedIncrement: 9.6, minShotDelay: 0.4, maxShotDelay: 0.9, campingDelay: 1.5, aimedShotInterval: 2 }
};

/** @type {'easy' | 'medium' | 'hard'} */
let currentDifficulty = 'medium';

// What the game is doing. A hit pause isn't a phase, because hitPauseTimer can also be running while paused or after game over
/** @type {GamePhase} */
let phase = 'menu';

// Game state
/** @type {GameState} */
let gameState = {
    score: 0,
    lives: 3,
    level: 1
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

// Alien sprites: two poses for each alien type, swapped on every march note. Each # is one native pixel, in a grid of alienWidth by alienHeight
/** @type {Record<number, Path2D[]>} */
const alienSprites = {
    // Octopus
    1: [
        createSprite([
            '.....######.....',
            '...##########...',
            '..############..',
            '.##############.',
            '.###...##...###.',
            '.###...##...###.',
            '.##############.',
            '.##############.',
            '...###....###...',
            '..##..####..##..',
            '.##..........##.',
            '##............##'
        ]),
        createSprite([
            '.....######.....',
            '...##########...',
            '..############..',
            '.##############.',
            '.###...##...###.',
            '.###...##...###.',
            '.##############.',
            '.##############.',
            '....##....##....',
            '...##.####.##...',
            '..##........##..',
            '...##......##...'
        ])
    ],
    // Crab
    2: [
        createSprite([
            '....#......#....',
            '.....#....#.....',
            '....########....',
            '...##########...',
            '..###..##..###..',
            '..###..##..###..',
            '.##############.',
            '.##############.',
            '.#.##########.#.',
            '.#.#........#.#.',
            '.#.#........#.#.',
            '.....######.....'
        ]),
        createSprite([
            '....#......#....',
            '.#...#....#...#.',
            '.#..########..#.',
            '.#.##########.#.',
            '.####..##..####.',
            '.####..##..####.',
            '.##############.',
            '..############..',
            '...##########...',
            '....#......#....',
            '...#........#...',
            '..#..........#..'
        ])
    ],
    // Squid
    3: [
        createSprite([
            '.......##.......',
            '......####......',
            '.....######.....',
            '....########....',
            '...##########...',
            '...##..##..##...',
            '...##########...',
            '...##########...',
            '.....#.##.#.....',
            '....#.#..#.#....',
            '...#.#....#.#...',
            '..#.#......#.#..'
        ]),
        createSprite([
            '.......##.......',
            '......####......',
            '.....######.....',
            '....########....',
            '...##########...',
            '...##..##..##...',
            '...##########...',
            '...##########...',
            '.....#.##.#.....',
            '....#......#....',
            '....#......#....',
            '.....#....#.....'
        ])
    ]
};
let alienFrame = 0; // Index of the pose all aliens are in, 0 or 1

// Alien bullets
/** @type {AlienBullet[]} */
let alienBullets = [];
const alienBulletSpeed = 72; // pixels per second
let alienShotTimer = 0; // Seconds until the wave's next shot, set by createAliens and after each shot

// Camping: staying in one place for too long makes aliens aim some of their shots
const campingDistance = 30; // Native pixels the player must move from campingX to stop camping
const aimedShotMinHeight = 72; // Aliens closer than this above the player never aim, because there is too little time to dodge
let campingX = player.x; // Where the player was when campingTimer started
let campingTimer = 0; // Seconds spent within campingDistance of campingX
let shotsUntilAimed = 0; // Straight shots left before the next aimed one

// Explosion particles
/** @type {Particle[]} */
let particles = [];
const particlesPerExplosion = 24;
const particleMaxSpeed = 60; // pixels per second
const particleMaxLife = 0.5; // Seconds

// Keys being held. Touch steering also sets the arrow keys here
/** @type {Record<string, boolean>} */
const keys = {};

// Touch state
/** @type {number | null} */
let movePointerId = null; // The touch steering the player, or null if there is none
let touchFiring = false; // True while the fire button is held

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
let deltaTime = 0; // Seconds since the last frame, at most MAX_DELTA_TIME
const MAX_DELTA_TIME = 0.1; // Cap at 100ms (10 FPS minimum)

// Alien march
const marchNotes = [98, 87, 78, 73]; // Hz
const marchInterval = 0.8; // Seconds between notes with a full wave, shortened as aliens are destroyed
let marchTimer = 0; // Seconds until the next note, set by createAliens and after each note
let marchStep = 0; // Index of the next note in marchNotes

/**
 * Play the next march note and swap the aliens' pose when the march timer runs out
 * @param {number} speedMultiplier How much faster the aliens are moving than with a full wave
 */
function updateMarch(speedMultiplier) {
    marchTimer -= deltaTime;
    if (marchTimer > 0) return;

    const freq = marchNotes[marchStep];
    playTone('square', freq, freq * 0.8, 0.12, 0.1);
    marchStep = (marchStep + 1) % marchNotes.length;
    marchTimer = marchInterval / speedMultiplier;
    alienFrame = 1 - alienFrame;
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

/**
 * Set the player's direction from the left stick or D-pad
 * @param {Gamepad} gamepad
 */
function pollGamepadMovement(gamepad) {
    // Left stick X-axis (index 0), from -1 to 1, or D-pad left and right (indices 14 and 15)
    const axisX = gamepad.axes[0];
    const dpadLeft = gamepad.buttons[14]?.pressed ?? false;
    const dpadRight = gamepad.buttons[15]?.pressed ?? false;

    // Stick positions within 0.3 of the center are ignored
    if (axisX < -0.3 || dpadLeft) {
        player.dx = -player.speed;
    } else if (axisX > 0.3 || dpadRight) {
        player.dx = player.speed;
    } else if (!keys['ArrowLeft'] && !keys['ArrowRight']) {
        // Only reset if the keyboard or touch pad isn't steering
        player.dx = 0;
    }
}

// Poll gamepad input
function pollGamepad() {
    const gamepads = navigator.getGamepads();
    const gamepad = gamepads[0];

    if (!gamepad) return;

    pollGamepadMovement(gamepad);

    // A button (index 0) - Shoot
    const shootButton = gamepad.buttons[0]?.pressed ?? false;
    if (shootButton && !gamepadState.shootPressed) {
        shoot();
    }
    gamepadState.shootPressed = shootButton;

    // Start button (index 9) - Pause
    const pauseButton = gamepad.buttons[9]?.pressed ?? false;
    if (pauseButton && !gamepadState.pausePressed) {
        togglePause();
    }
    gamepadState.pausePressed = pauseButton;

    // Select button (index 8) - Restart when game over
    const restartButton = gamepad.buttons[8]?.pressed ?? false;
    if (restartButton && !gamepadState.restartPressed) {
        if (phase === 'gameOver') {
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

// Start timing the player's stay from their current position
function resetCamping() {
    campingX = player.x;
    campingTimer = 0;
    shotsUntilAimed = 0;
}

/**
 * Check if the player has stayed in one place long enough for aliens to aim at them
 * @returns {boolean}
 */
function isCamping() {
    return campingTimer >= difficultySettings[currentDifficulty].campingDelay;
}

// Track how long the player has stayed in one place, and play a warning when aliens start aiming
function updateCamping() {
    if (Math.abs(player.x - campingX) >= campingDistance) {
        resetCamping();
        return;
    }

    const wasCamping = isCamping();
    campingTimer += deltaTime;
    if (!wasCamping && isCamping()) sounds.campingLock();
}

// Initialize aliens, their direction and their pose, the wave's shot timer, the march and camping. Uses the player's position, so set that first
function createAliens() {
    aliens = [];
    alienDirection = 1;
    resetCamping();
    alienShotTimer = randomShotDelay();
    marchTimer = marchInterval;
    marchStep = 0;
    alienFrame = 0;
    for (let row = 0; row < alienRows; row++) {
        // Different point values
        let type = 1;
        if (row < 1) {
            type = 3;
        } else if (row < 3) {
            type = 2;
        }

        for (let col = 0; col < alienCols; col++) {
            aliens.push({
                x: col * (alienWidth + alienPadding) + 20,
                y: row * (alienHeight + alienPadding) + 20,
                width: alienWidth,
                height: alienHeight,
                alive: true,
                type
            });
        }
    }
}

// Draw the player, as a green rectangle if the image is still loading or failed to load
function drawPlayer() {
    if (playerImage.complete && playerImage.naturalWidth > 0) {
        ctx.drawImage(playerImage, player.x, player.y, player.width, player.height);
    } else {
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
    if (type === 3) return '#f00';
    if (type === 2) return '#ff0';
    return '#0ff';
}

/**
 * Turn rows of text into a path that can be filled in any color
 * @param {string[]} rows Each # is a filled pixel, anything else is empty
 * @returns {Path2D}
 */
function createSprite(rows) {
    const path = new Path2D();
    rows.forEach((row, y) => {
        for (let x = 0; x < row.length; x++) {
            if (row[x] === '#') path.rect(x, y, 1, 1);
        }
    });
    return path;
}

/**
 * Draw an alien in its current pose and the color of its type, unless it has been destroyed
 * @param {Alien} alien
 */
function drawAlien(alien) {
    if (!alien.alive) return;

    ctx.save();
    // Whole pixels keep the sprite crisp
    ctx.translate(Math.round(alien.x), Math.round(alien.y));
    ctx.fillStyle = alienColor(alien.type);
    ctx.fill(alienSprites[alien.type][alienFrame]);
    ctx.restore();
}

/**
 * Draw one of the player's bullets
 * @param {Bullet} bullet
 */
function drawBullet(bullet) {
    ctx.fillStyle = '#fff';
    ctx.fillRect(bullet.x, bullet.y, bulletWidth, bulletHeight);
}

/**
 * Draw an alien bullet, magenta if it was aimed at the player and red otherwise
 * @param {AlienBullet} bullet
 */
function drawAlienBullet(bullet) {
    ctx.fillStyle = bullet.aimed ? '#f0f' : '#f00';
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

// Move all bullets, and remove the player's at the top of the screen and the aliens' at the bottom
function updateBullets() {
    bullets = bullets.filter(bullet => {
        bullet.y -= bulletSpeed * deltaTime;
        return bullet.y > 0;
    });

    alienBullets = alienBullets.filter(bullet => {
        bullet.x += bullet.dx * deltaTime;
        bullet.y += bullet.dy * deltaTime;
        return bullet.y < canvas.height;
    });
}

/**
 * Fire from an alien, straight down or, for some shots while the player is camping, at the player's current position
 * @param {Alien} shooter
 */
function alienShoot(shooter) {
    const x = shooter.x + shooter.width / 2;
    const y = shooter.y + shooter.height;
    let dx = 0;
    let dy = alienBulletSpeed;
    let aimed = false;

    if (isCamping() && player.y - y >= aimedShotMinHeight) {
        if (shotsUntilAimed > 0) {
            shotsUntilAimed--;
        } else {
            // Line up the centers of the bullet and the player, at the same overall speed as a straight shot
            const distanceX = player.x + player.width / 2 - (x + bulletWidth / 2);
            const distanceY = player.y + player.height / 2 - (y + bulletHeight / 2);
            const distance = Math.hypot(distanceX, distanceY);
            dx = distanceX / distance * alienBulletSpeed;
            dy = distanceY / distance * alienBulletSpeed;
            aimed = true;
            shotsUntilAimed = difficultySettings[currentDifficulty].aimedShotInterval - 1;
        }
    }

    alienBullets.push({ x, y, dx, dy, aimed });
    sounds.alienShot();
}

// Move the aliens, dropping and turning them around at the edges, and run the wave's march and shots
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
        alienShoot(aliveAliens[Math.floor(Math.random() * aliveCount)]);
        alienShotTimer = randomShotDelay();
    }

    if (hitEdge) {
        alienDirection *= -1;
        aliens.forEach(alien => {
            if (alien.alive) alien.y += alienDropDistance; // No deltaTime - instant drop
        });
    }
}

// Handle bullet hits, end the game if the aliens reach the player and start the next level when they are all destroyed
function checkCollisions() {
    // Player bullets vs aliens
    const bulletsToRemove = new Set();

    for (let bulletIndex = 0; bulletIndex < bullets.length; bulletIndex++) {
        const bullet = bullets[bulletIndex];

        for (const alien of aliens) {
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

    // Check if all aliens defeated, unless the last life was lost in the same frame
    if (phase === 'playing' && aliens.every(alien => !alien.alive)) {
        nextLevel();
    }
}

// Shoot a bullet, unless the game isn't being played, play is frozen after a hit or the last shot was less than playerShotDelay ago
function shoot() {
    if (phase !== 'playing' || hitPauseTimer > 0 || playerShotTimer > 0) return;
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

// Count down the hit pause, then move the player back to the center and restart the camping timer unless the game is over
function updateHitPause() {
    hitPauseTimer = Math.max(0, hitPauseTimer - deltaTime);
    if (hitPauseTimer === 0 && phase !== 'gameOver') {
        player.x = NATIVE_WIDTH / 2 - 10;
        resetCamping();
    }
}

/**
 * Switch to the paused or playing phase, and show the matching label on the touch button
 * @param {boolean} paused
 */
function setPaused(paused) {
    phase = paused ? 'paused' : 'playing';
    const touchPauseElement = document.getElementById('touchPause');
    if (touchPauseElement) touchPauseElement.textContent = paused ? 'Resume' : 'Pause';
}

// Pause or resume, if a game is being played
function togglePause() {
    if (phase === 'playing') {
        setPaused(true);
    } else if (phase === 'paused') {
        setPaused(false);
        initAudio(); // The browser may have stopped audio while the page was hidden
    }
}

// Start the next level, with a new wave of faster aliens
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

// End game. Can be called more than once in a frame, but only the first call does anything
function endGame() {
    if (phase === 'gameOver') return;
    phase = 'gameOver';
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
    alienSpeed = difficultySettings[difficulty].baseSpeed;

    gameState = {
        score: 0,
        lives: 3,
        level: 1
    };

    setPaused(false);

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
    phase = 'menu';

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

    if (phase === 'paused') {
        ctx.fillStyle = '#0f0';
        ctx.font = '20px Courier New';
        ctx.textAlign = 'center';
        ctx.fillText('PAUSED', canvas.width / 2, canvas.height / 2);
    }
}

/**
 * Run one frame and schedule the next. Never stops, so the gamepad also works after game over
 * @param {number} currentTime Milliseconds, from requestAnimationFrame
 */
function gameLoop(currentTime) {
    // Seconds since the last frame, capped to prevent huge jumps. 0 on the first frame, so nothing moves
    deltaTime = lastFrameTime === 0 ? 0 : Math.min((currentTime - lastFrameTime) / 1000, MAX_DELTA_TIME);
    lastFrameTime = currentTime;

    // Poll gamepad input every frame (even when game over for restart)
    pollGamepad();

    if (phase === 'menu') {
        // Waiting for difficulty selection
        requestAnimationFrame(gameLoop);
        return;
    }

    if (phase === 'gameOver') {
        // Let the flash from the final hit fade out
        if (hitPauseTimer > 0) {
            updateHitPause();
            draw();
        }
        // Keep polling for restart input
        requestAnimationFrame(gameLoop);
        return;
    }

    if (phase === 'playing' && deltaTime > 0) {
        if (hitPauseTimer > 0) {
            updateHitPause();
        } else {
            if (touchFiring) shoot();
            updatePlayer();
            updateCamping();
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
        shoot();
    } else if (e.key === 'p' || e.key === 'P') {
        togglePause();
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

/**
 * Steer the player from the touch pad, through the arrow key state so that pollGamepad doesn't stop the movement
 * @param {number} direction -1 for left, 1 for right, 0 to stop
 */
function setTouchDirection(direction) {
    keys['ArrowLeft'] = direction < 0;
    keys['ArrowRight'] = direction > 0;
    player.dx = direction * player.speed;

    const [left, right] = document.querySelectorAll('#touchMove span');
    left?.classList.toggle('pressed', direction < 0);
    right?.classList.toggle('pressed', direction > 0);
}

// Touch controls. The move pad is one element, so a thumb can slide between left and right without lifting
function setupTouchControls() {
    const movePad = document.getElementById('touchMove');
    const fireButton = document.getElementById('touchFire');
    if (!movePad || !fireButton) return;

    /** @param {PointerEvent} e */
    const steer = (e) => {
        const rect = movePad.getBoundingClientRect();
        setTouchDirection(e.clientX < rect.left + rect.width / 2 ? -1 : 1);
    };
    movePad.addEventListener('pointerdown', (e) => {
        movePointerId = e.pointerId; // The newest touch takes over
        steer(e);
    });
    movePad.addEventListener('pointermove', (e) => {
        if (e.pointerId === movePointerId) steer(e);
    });
    /** @param {PointerEvent} e */
    const stopMoving = (e) => {
        if (e.pointerId !== movePointerId) return;
        movePointerId = null;
        setTouchDirection(0);
    };
    movePad.addEventListener('pointerup', stopMoving);
    movePad.addEventListener('pointercancel', stopMoving);

    fireButton.addEventListener('pointerdown', () => {
        touchFiring = true;
        // Shoot now, because a quick tap can end before the next frame
        shoot();
    });
    const stopFiring = () => {
        touchFiring = false;
    };
    fireButton.addEventListener('pointerup', stopFiring);
    fireButton.addEventListener('pointercancel', stopFiring);

    // A long press would otherwise open a menu on some phones
    document.getElementById('touchControls')?.addEventListener('contextmenu', (e) => e.preventDefault());
}
setupTouchControls();

// Pause when the player leaves the game, and release every control because the release events can be missed
function pauseWhenAway() {
    movePointerId = null;
    touchFiring = false;
    setTouchDirection(0);
    if (phase === 'playing') setPaused(true);
}

// Switching tabs, or apps on a phone, hides the page. Switching windows on a desktop can leave it visible, so blur is needed too
document.addEventListener('visibilitychange', () => {
    if (document.hidden) pauseWhenAway();
});
window.addEventListener('blur', pauseWhenAway);

// Start game loop (waits for difficulty selection)
requestAnimationFrame(gameLoop);
