export interface RawPpgFrame {
  red: number;
  green: number;
  blue: number;
  timestamp: number; // ms
}

export type SignalQuality = 'none' | 'poor' | 'fair' | 'good';

export interface PpgAnalysisResult {
  fingerDetected: boolean;
  fingerHint: string;
  signalQuality: SignalQuality;
  waveform: number[]; // Normalized recent filtered AC waveform points
  bpm: number | null;
  progress: number; // 0..100
  completed: boolean;
  finalBpm: number | null;
  beatDetected: boolean;
}

const SAMPLE_RATE_HZ = 30;
const WINDOW_SECONDS = 6; // Sliding analysis window for BPM calculation
const TARGET_LOCK_SECONDS = 12; // Total clean finger-on-lens duration for final reading
const MIN_BPM = 45;
const MAX_BPM = 190;

export class PpgSignalProcessor {
  private samples: { t: number; v: number }[] = [];
  private bpmHistory: number[] = [];
  private cleanDurationMs = 0;
  private lastTimestamp: number | null = null;
  private lastPeakTimestamp = 0;
  private filteredWave: number[] = [];
  private completed = false;
  private finalBpm: number | null = null;

  public reset(): void {
    this.samples = [];
    this.bpmHistory = [];
    this.cleanDurationMs = 0;
    this.lastTimestamp = null;
    this.lastPeakTimestamp = 0;
    this.filteredWave = [];
    this.completed = false;
    this.finalBpm = null;
  }

  /**
   * Determines whether a human fingertip is physically covering the rear camera
   * lens with the LED flash illuminating the tissue.
   * Blood-perfused tissue transmits red light strongly while absorbing green/blue.
   */
  public static isFingerCoveringLens(frame: RawPpgFrame): { detected: boolean; hint: string } {
    const { red, green, blue } = frame;

    if (red < 110) {
      return {
        detected: false,
        hint: 'Too dark — place your fingertip gently over BOTH the rear camera lens and flash.',
      };
    }

    // White wall / ambient room light has high green & blue relative to red
    const redDominanceGreen = red / Math.max(green, 1);
    const redDominanceBlue = red / Math.max(blue, 1);

    if (redDominanceGreen < 1.35 || redDominanceBlue < 1.35) {
      return {
        detected: false,
        hint: 'Cover the rear camera lens completely with your fingertip so light passes through your skin.',
      };
    }

    if (green > 175 && blue > 175) {
      return {
        detected: false,
        hint: 'Too much glare — rest your fingertip flat over the camera lens.',
      };
    }

    return {
      detected: true,
      hint: 'Finger detected — hold still without pressing too hard.',
    };
  }

  public processFrame(frame: RawPpgFrame): PpgAnalysisResult {
    if (this.completed && this.finalBpm !== null) {
      return {
        fingerDetected: true,
        fingerHint: 'Measurement complete!',
        signalQuality: 'good',
        waveform: this.filteredWave.slice(-75),
        bpm: this.finalBpm,
        progress: 100,
        completed: true,
        finalBpm: this.finalBpm,
        beatDetected: false,
      };
    }

    const fingerCheck = PpgSignalProcessor.isFingerCoveringLens(frame);
    const now = frame.timestamp;

    if (!fingerCheck.detected) {
      // Finger lifted or not placed: pause progress and clear short-term window
      this.samples = [];
      this.lastTimestamp = null;
      this.filteredWave = [];
      return {
        fingerDetected: false,
        fingerHint: fingerCheck.hint,
        signalQuality: 'none',
        waveform: [],
        bpm: this.getMedianBpm(),
        progress: Math.min(99, Math.round((this.cleanDurationMs / (TARGET_LOCK_SECONDS * 1000)) * 100)),
        completed: false,
        finalBpm: null,
        beatDetected: false,
      };
    }

    // Track elapsed clean time
    if (this.lastTimestamp !== null) {
      const dt = now - this.lastTimestamp;
      if (dt > 0 && dt < 500) {
        this.cleanDurationMs += dt;
      }
    }
    this.lastTimestamp = now;

    // Append raw red intensity (inverted because systolic blood surge increases absorption -> lowers red)
    this.samples.push({ t: now, v: -frame.red });

    // Keep sliding window of last WINDOW_SECONDS + 1s
    const cutoff = now - (WINDOW_SECONDS + 1) * 1000;
    while (this.samples.length > 0 && this.samples[0].t < cutoff) {
      this.samples.shift();
    }

    // Need at least 2 seconds of data before filtering & BPM estimation
    const spanMs =
      this.samples.length > 1 ? this.samples[this.samples.length - 1].t - this.samples[0].t : 0;

    if (spanMs < 1500 || this.samples.length < 25) {
      return {
        fingerDetected: true,
        fingerHint: 'Calibrating optical signal — keep your fingertip steady...',
        signalQuality: 'fair',
        waveform: this.filteredWave.slice(-75),
        bpm: null,
        progress: Math.min(99, Math.round((this.cleanDurationMs / (TARGET_LOCK_SECONDS * 1000)) * 100)),
        completed: false,
        finalBpm: null,
        beatDetected: false,
      };
    }

    // 1. Uniformly resample to 30 Hz
    const uniform = this.resampleUniform(this.samples, SAMPLE_RATE_HZ);

    // 2. Bandpass filter (DC removal ~0.7s moving average + 5-tap low-pass smoothing)
    const filtered = this.bandpassFilter(uniform);

    // Keep latest filtered waveform points for live visualization
    if (filtered.length > 0) {
      const latestVal = filtered[filtered.length - 1];
      this.filteredWave.push(latestVal);
      if (this.filteredWave.length > 90) {
        this.filteredWave.shift();
      }
    }

    // 3. Detect real-time systolic beat peak for haptic/heart-icon sync
    let beatDetected = false;
    if (filtered.length >= 7) {
      const n = filtered.length;
      const mid = filtered[n - 3];
      const isLocalMax =
        mid > filtered[n - 5] &&
        mid > filtered[n - 4] &&
        mid > filtered[n - 2] &&
        mid > filtered[n - 1];
      const stdDev = this.computeStdDev(filtered.slice(-60));
      if (isLocalMax && mid > stdDev * 0.65 && now - this.lastPeakTimestamp > 330) {
        this.lastPeakTimestamp = now;
        beatDetected = true;
      }
    }

    // 4. Autocorrelation BPM estimator (requires >= 3 seconds of uniform signal)
    let signalQuality: SignalQuality = 'fair';
    if (filtered.length >= SAMPLE_RATE_HZ * 3) {
      const { bpm, confidence } = this.estimateBpmAutocorrelation(filtered, SAMPLE_RATE_HZ);
      if (bpm !== null && confidence >= 0.32) {
        this.bpmHistory.push(bpm);
        if (this.bpmHistory.length > 25) {
          this.bpmHistory.shift();
        }
        signalQuality = confidence >= 0.52 ? 'good' : 'fair';
      } else {
        signalQuality = 'poor';
      }
    }

    const medianBpm = this.getMedianBpm();
    const progress = Math.min(
      100,
      Math.round((this.cleanDurationMs / (TARGET_LOCK_SECONDS * 1000)) * 100)
    );

    if (progress >= 100 && medianBpm !== null) {
      this.completed = true;
      this.finalBpm = medianBpm;
    }

    return {
      fingerDetected: true,
      fingerHint:
        signalQuality === 'poor'
          ? 'Weak pulse signal — relax your finger pressure slightly and hold still.'
          : 'Reading real capillary pulse — hold steady...',
      signalQuality,
      waveform: this.filteredWave.slice(-75),
      bpm: medianBpm,
      progress: this.completed ? 100 : Math.min(99, progress),
      completed: this.completed,
      finalBpm: this.finalBpm,
      beatDetected,
    };
  }

  private resampleUniform(samples: { t: number; v: number }[], fs: number): number[] {
    const startT = samples[0].t;
    const endT = samples[samples.length - 1].t;
    const stepMs = 1000 / fs;
    const out: number[] = [];

    let idx = 0;
    for (let t = startT; t <= endT; t += stepMs) {
      while (idx < samples.length - 2 && samples[idx + 1].t < t) {
        idx++;
      }
      const p0 = samples[idx];
      const p1 = samples[idx + 1];
      const span = p1.t - p0.t;
      const alpha = span > 0 ? (t - p0.t) / span : 0;
      out.push(p0.v + (p1.v - p0.v) * Math.max(0, Math.min(1, alpha)));
    }
    return out;
  }

  private bandpassFilter(signal: number[]): number[] {
    const n = signal.length;
    if (n < 15) return [];

    // High-pass: subtract 21-sample (~0.7s) centered moving average to strip DC & slow drift
    const hpWindow = 21;
    const halfHp = Math.floor(hpWindow / 2);
    const detrended: number[] = new Array(n).fill(0);

    for (let i = 0; i < n; i++) {
      const start = Math.max(0, i - halfHp);
      const end = Math.min(n - 1, i + halfHp);
      let sum = 0;
      for (let j = start; j <= end; j++) {
        sum += signal[j];
      }
      detrended[i] = signal[i] - sum / (end - start + 1);
    }

    // Low-pass: 5-tap triangular filter [1, 2, 3, 2, 1] / 9 (~3.5 Hz cutoff)
    const smoothed: number[] = [];
    for (let i = 2; i < n - 2; i++) {
      const val =
        (detrended[i - 2] +
          2 * detrended[i - 1] +
          3 * detrended[i] +
          2 * detrended[i + 1] +
          detrended[i + 2]) /
        9;
      smoothed.push(val);
    }
    return smoothed;
  }

  private estimateBpmAutocorrelation(
    signal: number[],
    fs: number
  ): { bpm: number | null; confidence: number } {
    const n = signal.length;
    // Normalize zero-mean
    let mean = 0;
    for (let i = 0; i < n; i++) mean += signal[i];
    mean /= n;

    const centered = signal.map((v) => v - mean);
    let energy = 0;
    for (let i = 0; i < n; i++) energy += centered[i] * centered[i];
    if (energy < 1e-6) return { bpm: null, confidence: 0 };

    const minLag = Math.floor((fs * 60) / MAX_BPM); // ~9 samples
    const maxLag = Math.min(Math.floor(n / 2), Math.ceil((fs * 60) / MIN_BPM)); // ~40 samples
    if (maxLag <= minLag + 2) return { bpm: null, confidence: 0 };

    const corr: number[] = new Array(maxLag + 2).fill(0);
    for (let lag = minLag - 1; lag <= maxLag + 1; lag++) {
      let sum = 0;
      const limit = n - lag;
      for (let i = 0; i < limit; i++) {
        sum += centered[i] * centered[i + lag];
      }
      // Normalize by overlapping energy
      corr[lag] = sum / (energy * (limit / n));
    }

    let bestLag = -1;
    let bestCorr = -Infinity;
    for (let lag = minLag; lag <= maxLag; lag++) {
      if (corr[lag] > bestCorr && corr[lag] >= corr[lag - 1] && corr[lag] >= corr[lag + 1]) {
        bestCorr = corr[lag];
        bestLag = lag;
      }
    }

    if (bestLag === -1 || bestCorr < 0.25) {
      return { bpm: null, confidence: Math.max(0, bestCorr) };
    }

    // Parabolic interpolation around bestLag for sub-sample accuracy
    const y0 = corr[bestLag - 1];
    const y1 = corr[bestLag];
    const y2 = corr[bestLag + 1];
    const denom = 2 * (y0 - 2 * y1 + y2);
    const delta = Math.abs(denom) > 1e-6 ? (y0 - y2) / denom : 0;
    const refinedLag = bestLag + Math.max(-0.5, Math.min(0.5, delta));

    const bpm = Math.round((fs * 60) / refinedLag);
    if (bpm < MIN_BPM || bpm > MAX_BPM) {
      return { bpm: null, confidence: 0 };
    }

    return { bpm, confidence: bestCorr };
  }

  private getMedianBpm(): number | null {
    if (this.bpmHistory.length === 0) return null;
    const sorted = [...this.bpmHistory].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted[mid];
  }

  private computeStdDev(arr: number[]): number {
    if (arr.length === 0) return 0;
    const mean = arr.reduce((a, b) => a + b, 0) / arr.length;
    const variance = arr.reduce((sum, v) => sum + (v - mean) * (v - mean), 0) / arr.length;
    return Math.sqrt(variance);
  }
}
