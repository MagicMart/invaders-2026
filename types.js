/**
 * Space Invaders Type Definitions
 */

/**
 * @typedef {Object} Bullet
 * @property {number} x
 * @property {number} y
 */

/**
 * @typedef {Object} Alien
 * @property {number} x
 * @property {number} y
 * @property {number} width
 * @property {number} height
 * @property {boolean} alive
 * @property {number} type
 * @property {number} shootTimer
 */

/**
 * @typedef {Object} Player
 * @property {number} x
 * @property {number} y
 * @property {number} width
 * @property {number} height
 * @property {number} speed
 * @property {number} dx
 */

/**
 * @typedef {Object} GameState
 * @property {number} score
 * @property {number} lives
 * @property {number} level
 * @property {boolean} paused
 * @property {boolean} gameOver
 */
