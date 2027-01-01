/**
 * Space Invaders Type Definitions
 */

/**
 * @typedef {Object} Bullet
 * @property {number} x
 * @property {number} y
 */

/**
 * @typedef {Object} AlienBullet
 * @property {number} x
 * @property {number} y
 * @property {number} dx Pixels per second, 0 unless aimed
 * @property {number} dy Pixels per second
 * @property {boolean} aimed True if it was fired at a camping player, sets the color
 */

/**
 * @typedef {1 | 2 | 3} AlienType Sets the sprite, the color and the points (type * 10)
 */

/**
 * @typedef {Object} Alien
 * @property {number} x
 * @property {number} y
 * @property {number} width
 * @property {number} height
 * @property {boolean} alive
 * @property {AlienType} type
 */

/**
 * One piece of debris from a destroyed alien or the player's ship
 * @typedef {Object} Particle
 * @property {number} x
 * @property {number} y
 * @property {number} dx Pixels per second
 * @property {number} dy Pixels per second
 * @property {number} life Seconds until it disappears
 * @property {string} color
 */

/**
 * @typedef {Object} Player
 * @property {number} x
 * @property {number} y
 * @property {number} width
 * @property {number} height
 * @property {number} speed Pixels per second
 * @property {number} dx Pixels per second, negative when moving left
 */

/**
 * @typedef {'menu' | 'playing' | 'paused' | 'gameOver'} GamePhase
 */

/**
 * @typedef {Object} GameState
 * @property {number} score
 * @property {number} lives
 * @property {number} level
 */
