/**
 * Web Audio API Sound Synthesizer
 * Provides zero-dependency sound effects for cannon launches, peg bounces, bouncers, and winner fanfare.
 */
class SoundManager {
    constructor() {
        this.ctx = null;
        this.enabled = true;
    }

    initCtx() {
        if (!this.ctx) {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (AudioCtx) {
                this.ctx = new AudioCtx();
            }
        }
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume();
        }
    }

    // Cannon Launch Sound (Deep Boom + Pop)
    playCannonFire() {
        if (!this.enabled) return;
        this.initCtx();
        if (!this.ctx) return;

        const now = this.ctx.currentTime;

        // Oscillator for punch sound
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(300, now);
        osc.frequency.exponentialRampToValueAtTime(40, now + 0.25);

        gain.gain.setValueAtTime(0.4, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.25);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(now);
        osc.stop(now + 0.25);

        // Noise buffer for smoke/blast
        this.playNoise(now, 0.15, 0.2);
    }

    // Noise Generator helper
    playNoise(startTime, duration, vol) {
        if (!this.ctx) return;
        const bufferSize = this.ctx.sampleRate * duration;
        const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            data[i] = Math.random() * 2 - 1;
        }

        const noise = this.ctx.createBufferSource();
        noise.buffer = buffer;

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1000, startTime);
        filter.frequency.linearRampToValueAtTime(100, startTime + duration);

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(vol, startTime);
        gain.gain.exponentialRampToValueAtTime(0.01, startTime + duration);

        noise.connect(filter);
        filter.connect(gain);
        gain.connect(this.ctx.destination);

        noise.start(startTime);
        noise.stop(startTime + duration);
    }

    // Peg Bounce Sound (Metallic Pin Blip)
    playPegBounce(speedRatio = 1) {
        if (!this.enabled) return;
        this.initCtx();
        if (!this.ctx) return;

        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        const baseFreq = 500 + Math.random() * 400 + Math.min(speedRatio * 100, 400);
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(baseFreq, now);
        osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.5, now + 0.08);

        gain.gain.setValueAtTime(Math.min(0.15 * speedRatio, 0.25), now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(now);
        osc.stop(now + 0.08);
    }

    // Spring / Bouncer Sound (Boing Effect)
    playBouncerPad() {
        if (!this.enabled) return;
        this.initCtx();
        if (!this.ctx) return;

        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(180, now);
        osc.frequency.linearRampToValueAtTime(450, now + 0.12);
        osc.frequency.linearRampToValueAtTime(220, now + 0.25);

        gain.gain.setValueAtTime(0.3, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.25);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(now);
        osc.stop(now + 0.25);
    }

    // Marble Pass Drain Finish Line (Short Drop Tone)
    playDrainSound() {
        if (!this.enabled) return;
        this.initCtx();
        if (!this.ctx) return;

        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(320, now);
        osc.frequency.exponentialRampToValueAtTime(120, now + 0.15);

        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.15);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(now);
        osc.stop(now + 0.15);
    }

    // Victory Fanfare for Winner
    playWinnerFanfare() {
        if (!this.enabled) return;
        this.initCtx();
        if (!this.ctx) return;

        const notes = [
            { f: 523.25, t: 0, d: 0.15 },    // C5
            { f: 659.25, t: 0.15, d: 0.15 }, // E5
            { f: 783.99, t: 0.3, d: 0.15 },  // G5
            { f: 1046.50, t: 0.45, d: 0.4 }  // C6 (High triumph)
        ];

        const start = this.ctx.currentTime;

        notes.forEach(n => {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();

            osc.type = 'triangle';
            osc.frequency.setValueAtTime(n.f, start + n.t);

            gain.gain.setValueAtTime(0.35, start + n.t);
            gain.gain.exponentialRampToValueAtTime(0.001, start + n.t + n.d);

            osc.connect(gain);
            gain.connect(this.ctx.destination);

            osc.start(start + n.t);
            osc.stop(start + n.t + n.d);
        });
    }
}

const audioManager = new SoundManager();
