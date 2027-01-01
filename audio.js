// Sound effects and music, generated with the Web Audio API so there are no audio files
/** @type {AudioContext | null} */
let audioCtx = null; // Created by initAudio, because browsers block audio until the user interacts with the page
/** @type {GainNode | null} */
let masterGain = null; // Every sound goes through this, so muting also silences sounds already playing
/** @type {GainNode | null} */
let musicGain = null; // Music goes through this and then masterGain, so it can be turned off without the effects
/** @type {AudioBuffer | null} */
let noiseBuffer = null;
const MUTED_STORAGE_KEY = 'spaceInvadersMuted';
const MUSIC_OFF_STORAGE_KEY = 'spaceInvadersMusicOff';
let muted = loadSetting(MUTED_STORAGE_KEY);
let musicOff = loadSetting(MUSIC_OFF_STORAGE_KEY);

/**
 * Read a saved on/off setting
 * @param {string} key
 * @returns {boolean} False if nothing is saved or storage is blocked
 */
function loadSetting(key) {
    try {
        return localStorage.getItem(key) === 'true';
    } catch {
        return false;
    }
}

/**
 * Save an on/off setting
 * @param {string} key
 * @param {boolean} value
 */
function saveSetting(key, value) {
    try {
        localStorage.setItem(key, String(value));
    } catch {
        // Storage is blocked, so the setting only lasts until the page closes
    }
}

// Turn sound on or off and save the choice
export function toggleMute() {
    muted = !muted;
    if (masterGain) masterGain.gain.value = muted ? 0 : 1;
    saveSetting(MUTED_STORAGE_KEY, muted);
    updateMuteLabel();
}

// Turn the music on or off, leaving the effects and the march, and save the choice
export function toggleMusic() {
    musicOff = !musicOff;
    if (musicGain) musicGain.gain.value = musicOff ? 0 : 1;
    saveSetting(MUSIC_OFF_STORAGE_KEY, musicOff);
    updateMusicLabel();
}

function updateMuteLabel() {
    const label = muted ? 'Unmute' : 'Mute';
    const muteLabelElement = document.getElementById('muteLabel');
    const touchMuteElement = document.getElementById('touchMute');
    if (muteLabelElement) muteLabelElement.textContent = label;
    if (touchMuteElement) touchMuteElement.textContent = label;
}

function updateMusicLabel() {
    const label = musicOff ? 'Music on' : 'Music off';
    const musicLabelElement = document.getElementById('musicLabel');
    const touchMusicElement = document.getElementById('touchMusic');
    if (musicLabelElement) musicLabelElement.textContent = label;
    if (touchMusicElement) touchMusicElement.textContent = label;
}

// Set up audio on the first call, and resume it if the browser has stopped it, such as during a phone call
export function initAudio() {
    if (!audioCtx) {
        audioCtx = new AudioContext();
        masterGain = audioCtx.createGain();
        masterGain.gain.value = muted ? 0 : 1;
        masterGain.connect(audioCtx.destination);
        musicGain = audioCtx.createGain();
        musicGain.gain.value = musicOff ? 0 : 1;
        musicGain.connect(masterGain);

        // One second of white noise, reused by playNoise
        noiseBuffer = audioCtx.createBuffer(1, audioCtx.sampleRate, audioCtx.sampleRate);
        const samples = noiseBuffer.getChannelData(0);
        for (let i = 0; i < samples.length; i++) {
            samples[i] = Math.random() * 2 - 1;
        }
    }
    if (audioCtx.state !== 'running') {
        // The game is playable without sound, and the next startGame or unpause tries again
        audioCtx.resume().catch((error) => console.warn('Could not resume audio:', error));
    }
}

/**
 * Play a tone that slides between two pitches and fades out
 * @param {OscillatorType} type
 * @param {number} startFreq Hz
 * @param {number} endFreq Hz, above 0 because an exponential ramp can't reach 0
 * @param {number} duration Seconds
 * @param {number} volume 0 to 1
 * @param {number} [delay] Seconds to wait before it starts
 * @param {GainNode | null} [output] What to play it through
 */
export function playTone(type, startFreq, endFreq, duration, volume, delay = 0, output = masterGain) {
    if (!audioCtx || !output) return;
    const start = audioCtx.currentTime + delay;
    const end = start + duration;

    const osc = audioCtx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, start);
    osc.frequency.exponentialRampToValueAtTime(endFreq, end);

    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, end); // An exponential ramp can't reach 0

    osc.connect(gain).connect(output);
    osc.start(start);
    osc.stop(end);
}

/**
 * Play a burst of noise that fades out
 * @param {number} duration Seconds, up to the 1 second length of noiseBuffer
 * @param {number} volume 0 to 1
 * @param {GainNode | null} [output] What to play it through
 */
function playNoise(duration, volume, output = masterGain) {
    if (!audioCtx || !output) return;
    const start = audioCtx.currentTime;
    const end = start + duration;

    const source = audioCtx.createBufferSource();
    source.buffer = noiseBuffer;

    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, end); // An exponential ramp can't reach 0

    source.connect(gain).connect(output);
    source.start(start);
    source.stop(end);
}

/**
 * Play a melody note, quieter than the effects
 * @param {number} freq Hz
 * @param {number} duration Seconds
 */
export function playMusicNote(freq, duration) {
    playTone('square', freq, freq, duration, 0.03, 0, musicGain);
}

// Play the music's short, quiet drum tick
export function playMusicDrum() {
    playNoise(0.04, 0.03, musicGain);
}

export const sounds = {
    playerShot: () => playTone('square', 880, 220, 0.15, 0.06),
    alienShot: () => playTone('sawtooth', 330, 110, 0.2, 0.04),
    campingLock: () => {
        [660, 880].forEach((freq, i) => playTone('square', freq, freq, 0.08, 0.06, i * 0.1));
    },
    alienHit: () => {
        playNoise(0.15, 0.1);
        playTone('square', 300, 60, 0.15, 0.06);
    },
    lifeLost: () => {
        playNoise(0.4, 0.12);
        playTone('sawtooth', 400, 50, 0.6, 0.1);
    },
    shipDestroyed: () => {
        playNoise(1, 0.25);
        playTone('sawtooth', 200, 25, 1.2, 0.15);
    },
    shipBlast: () => {
        playNoise(0.3, 0.12);
        playTone('square', 140, 30, 0.3, 0.06);
    },
    levelCleared: () => {
        [523, 659, 784, 1047].forEach((freq, i) => playTone('square', freq, freq, 0.12, 0.06, i * 0.1));
    },
    gameOver: () => {
        [392, 330, 262, 196].forEach((freq, i) => playTone('square', freq, freq * 0.9, 0.35, 0.08, i * 0.3));
    }
};

// Show the saved settings
updateMuteLabel();
updateMusicLabel();
