/// <reference path="./types.js" />
import { initAudio, playMusicDrum, playMusicNote, playTone, sounds, toggleMusic, toggleMute } from './audio.js';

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
const playerWidth = 20;
const playerStartX = (NATIVE_WIDTH - playerWidth) / 2; // Centered
/** @type {Player} */
const player = {
    x: playerStartX,
    y: NATIVE_HEIGHT - 24,
    width: playerWidth,
    height: 12,
    speed: 72, // pixels per second
    dx: 0
};
// Each # is one native pixel, in a grid of the player's width by height
const playerSprite = createSprite([
    '.........##.........',
    '.........##.........',
    '........####........',
    '........####........',
    '..#....######....#..',
    '..#...###..###...#..',
    '.##..####..####..##.',
    '.##.############.##.',
    '.##################.',
    '####################',
    '####..########..####',
    '.##.....####.....##.'
]);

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
const alienDropDistance = 8; // Native pixels per drop
const alienSpeedUpMultiplier = 3; // Added to a base multiplier of 1 as aliens are destroyed, so the last alien moves at almost 4x alienSpeed

// Alien sprites: two poses for each alien type, swapped on every march note. Each # is one native pixel, in a grid of alienWidth by alienHeight
/** @type {Record<AlienType, Path2D[]>} */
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

// The ship's explosion at the end of the game. The game-over panel waits for it, because it would cover most of it
const shipExplosionDuration = 1.8; // Seconds
const shipBlastsEnd = 0.8; // Seconds before the end when the smaller blasts stop
const shipBlastInterval = 0.16; // Seconds between the smaller blasts
const shipShakeDistance = 5; // Native pixels at the start, fading to 0
const fireColors = ['#fff', '#ff0', '#f80', '#f00'];
let shipExplosionTimer = 0; // Seconds until the panel is shown
let shipBlastTimer = 0; // Seconds until the next smaller blast

// Keys being held. Touch steering also sets the arrow keys here
/** @type {Record<string, boolean>} */
const keys = {};

// Touch state
/** @type {number | null} */
let movePointerId = null; // The touch steering the player, or null if there is none
let touchFiring = false; // True while the fire button is held

// Gamepad state
/** @type {{shootPressed: boolean, pausePressed: boolean, restartPressed: boolean}} */
const gamepadState = {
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
const stepsPerMarchNote = 4; // Melody steps for each march note
let marchTimer = 0; // Seconds until the next melody step, set by createAliens and after each step
let marchStep = 0; // Melody steps played in this wave

// Music played over the march, which is its bass line
/** @type {Record<string, number>} */
const noteFrequencies = { // Hz
    D4: 293.7, Eb4: 311.1, F4: 349.2, 'F#4': 370, G4: 392, A4: 440, Bb4: 466.2,
    C5: 523.3, D5: 587.3, Eb5: 622.3, F5: 698.5, G5: 784
};
// One melody for each level, then around again. Each line is one round of marchNotes, each group is one march note, and . is a rest
const melodies = [
    createMelody([
        'G4 . Bb4 D5   C5 . A4 .    Bb4 . G4 Bb4   A4 . F#4 .',
        'G4 . Bb4 D5   F5 . C5 .    Eb5 . D5 Bb4   A4 . . .',
        'D5 . D5 Bb4   C5 . C5 A4   Bb4 . Bb4 G4   A4 . F#4 D4',
        'G4 Bb4 D5 G5  F5 . C5 A4   Bb4 G4 Eb4 G4  F#4 A4 D5 .'
    ]),
    createMelody([
        'G4 D4 G4 Bb4  F4 A4 C5 A4  Eb4 G4 Bb4 G4  D4 F#4 A4 F#4',
        'D5 . Bb4 G4   C5 . A4 F4   Bb4 . G4 Eb4   A4 . . .',
        'G4 Bb4 D5 Bb4 F4 A4 C5 A4  Eb4 G4 Bb4 G4  D4 F#4 A4 D5',
        'G5 . D5 .     F5 . C5 .    Eb5 . Bb4 .    D5 . A4 F#4'
    ])
];

/**
 * Turn lines of note names into a list of melody steps
 * @param {string[]} lines
 * @returns {number[]} Hz for each step, or 0 for a rest
 */
function createMelody(lines) {
    return lines.flatMap(line => {
        const names = line.split(/\s+/);
        console.assert(names.length === marchNotes.length * stepsPerMarchNote, 'Melody line should last one round of the march:', line);
        console.assert(names.every(name => name === '.' || name in noteFrequencies), 'Melody line has an unknown note:', line);
        return names.map(name => noteFrequencies[name] ?? 0);
    });
}

/**
 * Play the march and the music over it, and swap the aliens' pose on every march note
 * @param {number} speedMultiplier How much faster the aliens are moving than with a full wave
 */
function updateMarch(speedMultiplier) {
    const stepDuration = marchInterval / stepsPerMarchNote / speedMultiplier;
    marchTimer -= deltaTime;
    // Adding to the timer keeps the rhythm even between frames. A slow frame can be longer than a step, so it may play more than one
    while (marchTimer <= 0) {
        playMarchStep(stepDuration);
        marchTimer += stepDuration;
    }
}

/**
 * Play one melody step, with a march note on the first step of each group and a drum on the third
 * @param {number} stepDuration Seconds
 */
function playMarchStep(stepDuration) {
    const stepInGroup = marchStep % stepsPerMarchNote;
    if (stepInGroup === 0) {
        const freq = marchNotes[marchStep / stepsPerMarchNote % marchNotes.length];
        playTone('square', freq, freq * 0.8, 0.12, 0.1);
        alienFrame = 1 - alienFrame;
    } else if (stepInGroup === 2) {
        playMusicDrum();
    }

    const melody = melodies[(gameState.level - 1) % melodies.length];
    const melodyFreq = melody[marchStep % melody.length];
    if (melodyFreq > 0) playMusicNote(melodyFreq, stepDuration);
    marchStep++;
}

// Gamepad event listeners
window.addEventListener('gamepadconnected', (e) => {
    const event = /** @type {GamepadEvent} */ (e);
    console.log('Gamepad connected:', event.gamepad.id);
});

window.addEventListener('gamepaddisconnected', () => {
    console.log('Gamepad disconnected');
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

/**
 * Check if a gamepad button went down since the last poll, and remember its state for the next one
 * @param {Gamepad} gamepad
 * @param {number} index
 * @param {'shootPressed' | 'pausePressed' | 'restartPressed'} flag Where the button's state is kept in gamepadState
 * @returns {boolean}
 */
function wasJustPressed(gamepad, index, flag) {
    const pressed = gamepad.buttons[index]?.pressed ?? false;
    const wasPressed = gamepadState[flag];
    gamepadState[flag] = pressed;
    return pressed && !wasPressed;
}

// Poll gamepad input
function pollGamepad() {
    const gamepads = navigator.getGamepads();
    const gamepad = gamepads[0];

    if (!gamepad) return;

    pollGamepadMovement(gamepad);

    // A button (index 0) - Shoot
    if (wasJustPressed(gamepad, 0, 'shootPressed')) shoot();

    // Start button (index 9) - Pause
    if (wasJustPressed(gamepad, 9, 'pausePressed')) togglePause();

    // Select button (index 8) - Restart when game over. The phase is checked last, so that the button's state is always remembered
    if (wasJustPressed(gamepad, 8, 'restartPressed') && phase === 'gameOver') restartGame();
}

// Background image
const backgroundImage = new Image();
backgroundImage.src = 'images/game_background.jpg';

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
        /** @type {AlienType} */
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

// Draw the player's ship, unless it was destroyed by the game ending
function drawPlayer() {
    if (phase === 'gameOver') return;

    ctx.save();
    // Whole pixels keep the sprite crisp
    ctx.translate(Math.round(player.x), Math.round(player.y));
    ctx.fillStyle = '#0f0';
    ctx.fill(playerSprite);
    ctx.restore();
}

/**
 * Get the color for an alien type
 * @param {AlienType} type
 * @returns {string}
 */
function alienColor(type) {
    if (type === 3) return '#f00';
    if (type === 2) return '#ff0';
    return '#0ff';
}

/**
 * Turn rows of text into a path that can be filled in any color
 * @param {string[]} rows Each # is a filled pixel, anything else is empty. All rows must be the same length
 * @returns {Path2D}
 */
function createSprite(rows) {
    console.assert(rows.every(row => row.length === rows[0].length), 'Sprite rows must all be the same length');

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
 * Draw explosion particle, shrinking from 4 pixels to 1 over the last particleMaxLife seconds of its life
 * @param {Particle} particle
 */
function drawParticle(particle) {
    const size = Math.min(4, Math.ceil(particle.life / particleMaxLife * 4));
    ctx.fillStyle = particle.color;
    // Whole pixels keep the debris crisp
    ctx.fillRect(Math.round(particle.x), Math.round(particle.y), size, size);
}

/**
 * Add particles flying out from a point in all directions
 * @param {number} x
 * @param {number} y
 * @param {string[]} colors Used in turn
 * @param {number} [count]
 * @param {number} [maxSpeed] Pixels per second
 * @param {number} [maxLife] Seconds
 */
function burst(x, y, colors, count = particlesPerExplosion, maxSpeed = particleMaxSpeed, maxLife = particleMaxLife) {
    for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = (0.3 + Math.random() * 0.7) * maxSpeed;
        particles.push({
            x,
            y,
            dx: Math.cos(angle) * speed,
            dy: Math.sin(angle) * speed,
            life: (0.5 + Math.random() * 0.5) * maxLife,
            color: colors[i % colors.length]
        });
    }
}

/**
 * Burst an alien into particles flying out from its center
 * @param {Alien} alien
 */
function explodeAlien(alien) {
    const color = alienColor(alien.type);
    burst(alien.x + alien.width / 2, alien.y + alien.height / 2, ['#fff', color, color]);
}

// Blow up the player's ship with a shockwave, a fireball and pieces of the ship, and start the smaller blasts that follow
function explodeShip() {
    const x = player.x + player.width / 2;
    const y = player.y + player.height / 2;

    // The shockwave is a ring, because its particles all have the same speed
    const ringParticles = 64;
    const ringSpeed = 200; // pixels per second
    for (let i = 0; i < ringParticles; i++) {
        const angle = i / ringParticles * Math.PI * 2;
        particles.push({
            x,
            y,
            dx: Math.cos(angle) * ringSpeed,
            dy: Math.sin(angle) * ringSpeed,
            life: 0.7,
            color: '#fff'
        });
    }
    burst(x, y, fireColors, 120, 110, 1.4);
    burst(x, y, ['#0f0'], 50, 150, 1.8);

    shipExplosionTimer = shipExplosionDuration;
    shipBlastTimer = shipBlastInterval;
    sounds.shipDestroyed();
}

// Set off smaller blasts around the wreck, then show the game-over panel
function updateShipExplosion() {
    if (shipExplosionTimer === 0) return;
    shipExplosionTimer = Math.max(0, shipExplosionTimer - deltaTime);

    shipBlastTimer -= deltaTime;
    if (shipBlastTimer <= 0 && shipExplosionTimer > shipBlastsEnd) {
        shipBlastTimer = shipBlastInterval;
        const x = player.x + player.width / 2 + (Math.random() - 0.5) * 60;
        const y = player.y - Math.random() * 30;
        burst(x, y, fireColors, 30, 80, 0.8);
        sounds.shipBlast();
    }

    if (shipExplosionTimer === 0) {
        setPanelVisible('gameOver', true);
        sounds.gameOver();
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

    aliveAliens.forEach(alien => {
        alien.x += currentSpeed * alienDirection * deltaTime;

        // Only the edge ahead counts. After a slow frame the aliens can still be past the edge they just turned at, and would drop again every frame
        if (alienDirection < 0 ? alien.x <= 0 : alien.x + alien.width >= canvas.width) {
            hitEdge = true;
        }
    });

    // One random living alien shoots each time the wave's timer runs out
    alienShotTimer -= deltaTime;
    if (alienShotTimer <= 0) {
        console.assert(aliveCount > 0, 'A wave with no living aliens should already have been replaced');
        alienShoot(aliveAliens[Math.floor(Math.random() * aliveCount)]);
        alienShotTimer = randomShotDelay();
    }

    if (hitEdge) {
        alienDirection *= -1;
        aliveAliens.forEach(alien => {
            alien.y += alienDropDistance; // No deltaTime - instant drop
        });
    }
}

/**
 * Check if a bullet overlaps an alien or the player
 * @param {Bullet | AlienBullet} bullet
 * @param {Alien | Player} target
 * @returns {boolean}
 */
function bulletHits(bullet, target) {
    return bullet.x < target.x + target.width &&
        bullet.x + bulletWidth > target.x &&
        bullet.y < target.y + target.height &&
        bullet.y + bulletHeight > target.y;
}

// Handle bullet hits, end the game if the aliens reach the player and start the next level when they are all destroyed
function checkCollisions() {
    // Player bullets vs aliens. Each bullet can only hit one alien
    bullets = bullets.filter(bullet => {
        const hitAlien = aliens.find(alien => alien.alive && bulletHits(bullet, alien));
        if (!hitAlien) return true;

        hitAlien.alive = false;
        explodeAlien(hitAlien);
        sounds.alienHit();
        gameState.score += hitAlien.type * 10;
        updateScore();
        return false;
    });

    // Alien bullets vs player
    alienBullets = alienBullets.filter(bullet => {
        if (!bulletHits(bullet, player)) return true;

        loseLife();
        return false;
    });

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
        player.x = playerStartX;
        resetCamping();
    }
}

/**
 * Switch to the paused or playing phase, and show the matching label on the touch button
 * @param {boolean} paused
 */
function setPaused(paused) {
    phase = paused ? 'paused' : 'playing';
    setText('touchPause', paused ? 'Resume' : 'Pause');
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

/**
 * Set the text of a page element, if it exists
 * @param {string} id
 * @param {string | number} text
 */
function setText(id, text) {
    const element = document.getElementById(id);
    if (element) element.textContent = String(text);
}

/**
 * Show or hide a panel, if it exists
 * @param {string} id
 * @param {boolean} visible
 */
function setPanelVisible(id, visible) {
    const element = document.getElementById(id);
    if (element) element.style.display = visible ? 'block' : 'none';
}

// Update UI
function updateScore() {
    setText('score', gameState.score);
}

function updateLives() {
    setText('lives', gameState.lives);
}

function updateLevel() {
    setText('level', gameState.level);
}

// End the game and blow up the player's ship. updateShipExplosion shows the game-over panel afterwards. Can be called more than once in a frame, but only the first call does anything
function endGame() {
    if (phase === 'gameOver') return;
    phase = 'gameOver';
    hitPauseTimer = hitPauseDuration; // Also flash when the aliens reached the player without a hit
    setText('finalScore', gameState.score);
    explodeShip();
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

    player.x = playerStartX;
    bullets = [];
    alienBullets = [];
    particles = [];
    playerShotTimer = 0;
    hitPauseTimer = 0;
    shipExplosionTimer = 0;

    lastFrameTime = 0; // Makes deltaTime 0 on the first frame

    createAliens();
    updateScore();
    updateLives();
    updateLevel();

    setPanelVisible('difficultyMenu', false);
}

// Restart game - show difficulty menu again
function restartGame() {
    phase = 'menu';

    setPanelVisible('gameOver', false);
    setPanelVisible('difficultyMenu', true);
}

// Draw everything
function draw() {
    // Draw background image (or clear if still loading or failed to load)
    if (backgroundImage.complete && backgroundImage.naturalWidth > 0) {
        ctx.drawImage(backgroundImage, 0, 0, canvas.width, canvas.height);
    } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
    }

    // Shake everything except the background, whose edges would show
    ctx.save();
    const shake = shipShakeDistance * shipExplosionTimer / shipExplosionDuration;
    ctx.translate(Math.round((Math.random() * 2 - 1) * shake), Math.round((Math.random() * 2 - 1) * shake));

    drawPlayer();

    aliens.forEach(drawAlien);
    particles.forEach(drawParticle);
    bullets.forEach(drawBullet);
    alienBullets.forEach(drawAlienBullet);
    ctx.restore();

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

// Advance the game by one frame, or only the hit pause while it lasts
function updateGame() {
    if (hitPauseTimer > 0) {
        updateHitPause();
        return;
    }

    if (touchFiring) shoot();
    updatePlayer();
    updateCamping();
    updateBullets();
    updateAliens();
    updateParticles();
    checkCollisions();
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

    if (phase === 'gameOver') {
        // Play the ship's explosion, and keep going until the flash has faded and the last particles are gone
        if (shipExplosionTimer > 0 || hitPauseTimer > 0 || particles.length > 0) {
            updateParticles();
            updateShipExplosion();
            updateHitPause();
            draw();
        }
    } else if (phase !== 'menu') {
        if (phase === 'playing' && deltaTime > 0) updateGame();
        draw();
    }

    requestAnimationFrame(gameLoop);
}

// Buttons
const difficultyButtons = /** @type {NodeListOf<HTMLButtonElement>} */ (document.querySelectorAll('#difficultyMenu button'));
difficultyButtons.forEach((button) => {
    const difficulty = /** @type {'easy' | 'medium' | 'hard'} */ (button.dataset.difficulty);
    button.addEventListener('click', () => startGame(difficulty));
});
document.getElementById('playAgain')?.addEventListener('click', restartGame);
document.getElementById('touchPause')?.addEventListener('click', togglePause);
document.getElementById('touchMute')?.addEventListener('click', toggleMute);
document.getElementById('touchMusic')?.addEventListener('click', toggleMusic);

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
    } else if ((e.key === 'p' || e.key === 'P') && !e.repeat) {
        togglePause();
    } else if ((e.key === 'm' || e.key === 'M') && !e.repeat) {
        toggleMute();
    } else if ((e.key === 'n' || e.key === 'N') && !e.repeat) {
        toggleMusic();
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
