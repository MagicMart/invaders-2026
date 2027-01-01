// Sound effects, generated with the Web Audio API so there are no audio files
/** @type {AudioContext | null} */
let audioCtx = null; // Created by initAudio, because browsers block audio until the user interacts with the page
/** @type {GainNode | null} */
let masterGain = null; // Every sound goes through this, so muting also silences sounds already playing
/** @type {AudioBuffer | null} */
let noiseBuffer = null;
const MUTED_STORAGE_KEY = 'spaceInvadersMuted';
let muted = loadMuted();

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
export function toggleMute() {
    muted = !muted;
    if (masterGain) masterGain.gain.value = muted ? 0 : 1;
    try {
        localStorage.setItem(MUTED_STORAGE_KEY, String(muted));
    } catch {
        // Storage is blocked, so the setting only lasts until the page closes
    }
    updateMuteLabel();
}

function updateMuteLabel() {
    const label = muted ? 'Unmute' : 'Mute';
    const muteLabelElement = document.getElementById('muteLabel');
    const touchMuteElement = document.getElementById('touchMute');
    if (muteLabelElement) muteLabelElement.textContent = label;
    if (touchMuteElement) touchMuteElement.textContent = label;
}

// Set up audio on the first call, and resume it if the browser has stopped it, such as during a phone call
export function initAudio() {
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
 */
export function playTone(type, startFreq, endFreq, duration, volume, delay = 0) {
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

// Show the saved mute setting
updateMuteLabel();
