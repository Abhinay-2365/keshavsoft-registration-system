// Notification sound (Web Audio API) and spoken announcement (Speech Synthesis API).
// Both are built into the browser, so no extra library or audio files are needed.
let audioContext = null;

/** Must run from a click: browsers block audio until the user interacts with the page. */
export const enableSound = () => {
    audioContext = new AudioContext();
    return audioContext.resume();
};

export const isSoundEnabled = () => audioContext !== null;

const playTone = (frequency, startAt, duration) => {
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(0.4, startAt + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
    oscillator.connect(gain).connect(audioContext.destination);
    oscillator.start(startAt);
    oscillator.stop(startAt + duration);
};

/** Two-tone "ding-dong" chime; resolves when it has finished. */
const playChime = () => {
    const t = audioContext.currentTime;
    playTone(880, t, 0.45);
    playTone(660, t + 0.4, 0.6);
    return new Promise((resolve) => setTimeout(resolve, 1000));
};

const speak = (text) => {
    if (!("speechSynthesis" in window)) return;
    speechSynthesis.cancel(); // a newer call replaces an unfinished announcement
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.9;
    speechSynthesis.speak(utterance);
};

export const announce = async ({ pk, name }) => {
    if (!isSoundEnabled()) return;
    await playChime();
    speak(`Token number ${pk}. ${name}, please proceed to the doctor.`);
};
