"""Dark calm ambient music loops (60 s, seamless) for the Pomodoro app.

Seamless-loop tricks:
  * every note that runs past the end wraps around to the start (add_wrap)
  * reverb is a CIRCULAR convolution (FFT over exactly one loop), so tails wrap too
  * filters run over two copies of the loop and keep the 2nd copy (steady state)
  * slow LFOs/drones use a whole number of cycles per loop
"""
import numpy as np
from scipy import signal

SR = 44100
LOOP = 60.0
N = int(SR * LOOP)
rng = np.random.default_rng(11)


def mtof(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def tvec(L):
    return np.arange(L) / SR


def pfilt(x, kind, f, order=2):
    sos = signal.butter(order, np.asarray(f) / (SR / 2), kind, output="sos")
    y = signal.sosfilt(sos, np.concatenate([x, x], 0), axis=0)
    return y[len(x):]


def lfo(cycles, phase=0.0):
    return np.sin(2 * np.pi * cycles * np.arange(N) / N + phase)


def add_wrap(buf, ev, pos, pan=0.0):
    pos = int(pos) % N
    th = (np.clip(pan, -1, 1) + 1) * np.pi / 4
    st = np.stack([ev * np.cos(th), ev * np.sin(th)], 1) * np.sqrt(2)
    L = len(ev)
    first = min(L, N - pos)
    buf[pos:pos + first] += st[:first]
    rest = L - first
    while rest > 0:                       # wrap (possibly more than once)
        k = min(rest, N)
        off = first + (L - first - rest)
        buf[:k] += st[off:off + k]
        rest -= k


def env_asr(L, att, rel):
    e = np.ones(L)
    a, r = int(att * SR), int(rel * SR)
    if a: e[:a] = 0.5 - 0.5 * np.cos(np.pi * np.arange(a) / a)
    if r: e[-r:] *= 0.5 + 0.5 * np.cos(np.pi * np.arange(r) / r)
    return e


# ---------------- instruments ----------------
_tables = {}


def wt(freq, L, bright, phase0=0.0, rolloff=1.0):
    """Band-limited saw-ish wavetable oscillator, softened by `bright` (Hz)."""
    key = (round(freq, 3), bright, rolloff)
    T = 4096
    if key not in _tables:
        K = int(min(15000 / freq, T / 2 - 1))
        k = np.arange(1, K + 1)
        amps = (1 / k ** rolloff) * np.exp(-k * freq / bright)
        keep = amps > 2e-4
        k, amps = k[keep], amps[keep]
        n = np.arange(T)
        _tables[key] = (amps[:, None] * np.sin(2 * np.pi * k[:, None] * n[None, :] / T)).sum(0)
    table = _tables[key]
    ph = ((phase0 + freq * np.arange(L) / SR) % 1.0) * T
    i0 = ph.astype(np.int64)
    fr = ph - i0
    return table[i0] * (1 - fr) + table[(i0 + 1) % T] * fr


def pad_note(buf, midi, start, dur, att, rel, bright, gain, voices=3, det=7.0, rolloff=1.0, loop_lock=False):
    f = mtof(midi)
    L = int(dur * SR)
    e = env_asr(L, att, rel) if not loop_lock else np.ones(L)
    for v in range(voices):
        c = (v - (voices - 1) / 2) * det
        fv = f * 2 ** (c / 1200)
        if loop_lock:                      # whole number of cycles per loop -> seamless drone
            fv = round(fv * LOOP) / LOOP
        x = wt(fv, L, bright, rng.random(), rolloff) * e * gain / voices
        pan = 0.0 if voices == 1 else (v - (voices - 1) / 2) / ((voices - 1) / 2) * 0.6
        add_wrap(buf, x, start * SR, pan)


def felt_piano(midi, dur, vel):
    f = mtof(midi)
    L = int(dur * SR); t = tvec(L)
    B = 0.00035
    bright = 600 + 1400 * vel
    out = np.zeros(L)
    for k in range(1, 12):
        fk = f * k * np.sqrt(1 + B * k * k)
        if fk > 7000: break
        amp = (1 / k ** 1.2) * np.exp(-k * f / bright)
        if amp < 1e-3: break
        dec = 0.5 + 0.35 * k + fk / 2500
        d = 0.75 * np.exp(-t * dec * 1.6) + 0.25 * np.exp(-t * dec * 0.35)
        ph = rng.uniform(0, 2 * np.pi)
        out += amp * d * 0.5 * (np.sin(2 * np.pi * fk * t + ph) + np.sin(2 * np.pi * fk * 1.0006 * t))
    # soft felt hammer thump
    th = int(0.03 * SR)
    out[:th] += np.convolve(rng.standard_normal(th), np.ones(40) / 40, "same") * np.exp(-tvec(th) * 120) * 0.06
    out *= np.minimum(1, np.arange(L) / (0.004 * SR)) * env_asr(L, 0, min(0.6, dur / 3))
    return out * vel


def e_piano(midi, dur, vel):
    """Rhodes-ish FM tine."""
    f = mtof(midi)
    L = int(dur * SR); t = tvec(L)
    I = (0.6 + 1.0 * vel) * np.exp(-t * 2.5) + 0.12
    x = np.sin(2 * np.pi * f * t + I * np.sin(2 * np.pi * f * t))
    x += 0.06 * vel * np.sin(2 * np.pi * f * 7 * t) * np.exp(-t * 20)
    x *= np.exp(-t * 0.45) * (1 + 0.12 * np.sin(2 * np.pi * 4.2 * t))
    x *= np.minimum(1, np.arange(L) / (0.004 * SR)) * env_asr(L, 0, 0.5)
    return x * vel


def pluck(midi, dur, vel, bright):
    f = mtof(midi)
    L = int(dur * SR); t = tvec(L)
    out = np.zeros(L)
    for k in range(1, 16):
        if k * f > 8000: break
        amp = (1 / k) * np.exp(-k * f / bright)
        if amp < 1e-3: break
        out += amp * np.exp(-t * (1.5 + k * f / 500)) * np.sin(2 * np.pi * k * f * t + rng.uniform(0, 6.28))
    out *= np.minimum(1, np.arange(L) / (0.003 * SR)) * env_asr(L, 0, 0.3)
    return out * vel


def sub(midi, dur, att, rel, gain):
    f = mtof(midi)
    L = int(dur * SR); t = tvec(L)
    x = np.sin(2 * np.pi * f * t) + 0.25 * np.sin(4 * np.pi * f * t)   # 2nd harmonic: audible on phones
    return x * env_asr(L, att, rel) * gain


def soft_kick(gain):
    L = int(0.6 * SR); t = tvec(L)
    f = 46 + 45 * np.exp(-t * 22)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 6)
    x *= np.minimum(1, np.arange(L) / 80)
    return x * gain


# ---------------- fx ----------------
def make_ir(decay, lp_hz=4500, pre=0.025):
    L = int(decay * 1.3 * SR); t = tvec(L)
    ir = rng.standard_normal((L, 2)) * np.exp(-6.9 * t / decay)[:, None]
    a = signal.sosfilt(signal.butter(2, lp_hz / (SR / 2), output="sos"), ir, axis=0)
    b = signal.sosfilt(signal.butter(2, lp_hz / 4 / (SR / 2), output="sos"), ir, axis=0)
    w = np.clip(t / decay, 0, 1)[:, None]          # tail gets darker over time
    ir = a * (1 - w) + b * w * 1.6
    ir = np.concatenate([np.zeros((int(pre * SR), 2)), ir])
    return ir / np.sqrt((ir ** 2).sum(0))


def reverb(x, ir, wet, dry=1.0):
    y = np.fft.irfft(np.fft.rfft(x, axis=0) * np.fft.rfft(ir, n=N, axis=0), n=N, axis=0)
    return dry * x + wet * y


def pingpong(x, d, fb, taps, mix, lp_hz=2200):
    m = x.mean(1)
    out = np.zeros((N, 2))
    for i in range(1, taps + 1):
        out[:, i % 2] += np.roll(m, int(i * d * SR)) * fb ** i
    return x + mix * pfilt(out, "low", lp_hz)


def fog(level_db):
    """Light 'foggy' air: dark, low-passed pink noise that slowly breathes. No hiss, no crackle."""
    X = np.fft.rfft(rng.standard_normal((N, 2)), axis=0)
    f = np.arange(X.shape[0])[:, None].astype(float); f[0] = 1
    n = np.fft.irfft(X / np.sqrt(f), n=N, axis=0)            # pink, perfectly periodic
    n = pfilt(pfilt(n, "low", 700, order=4), "high", 80)
    n /= np.sqrt(np.mean(n ** 2))
    n *= (1 + 0.35 * lfo(2, 1.0))[:, None]                   # slow breathing, 2x per loop
    return n * 10 ** (level_db / 20)


def master(x, rms_db=-20.0, fog_db=-33.0):
    x = pfilt(x - x.mean(0), "high", 28)
    x *= 10 ** (rms_db / 20) / np.sqrt(np.mean(x ** 2))
    x = np.tanh(x * 1.6) / 1.6                    # gentle warmth
    x *= 10 ** (rms_db / 20) / np.sqrt(np.mean(x ** 2))
    x += fog(rms_db + fog_db)
    pk = np.max(np.abs(x))
    if pk > 0.89: x *= 0.89 / pk
    return x


def humanize(t, amt=0.025):
    return t + rng.uniform(-amt, amt)


# ================= TRACKS =================
def locked_in():
    """D minor. Dark pad + sub + sparse felt piano. Free time, 15 s per chord."""
    pad = np.zeros((N, 2)); pno = np.zeros((N, 2)); low = np.zeros((N, 2))
    chords = [([50, 57, 60, 64, 65], 38),     # Dm9
              ([46, 53, 57, 62, 65], 34),     # Bbmaj7
              ([43, 50, 58, 62, 69], 31),     # Gm(add9)
              ([45, 52, 55, 60, 64], 33)]     # Am7
    melody = [[(1.0, 69), (3.5, 72), (5.2, 74), (9.0, 76), (11.6, 74)],
              [(1.0, 69), (3.5, 74), (5.2, 77), (9.0, 76), (11.6, 72)],
              [(1.0, 70), (3.5, 74), (5.2, 77), (9.0, 74), (11.6, 69)],
              [(1.0, 72), (3.5, 76), (5.2, 79), (9.0, 76), (11.6, 74)]]
    for i, (notes, root) in enumerate(chords):
        t0 = i * 15
        for m in notes:
            pad_note(pad, m, t0, 19, 3.5, 4.5, 900, 0.22)
        add_wrap(low, sub(root, 17, 2.5, 3.5, 0.5), t0 * SR)
        add_wrap(pno, felt_piano(notes[0], 6, 0.42), humanize(t0 + 0.2) * SR, -0.2)
        for (dt, m) in melody[i]:
            add_wrap(pno, felt_piano(m, 5, rng.uniform(0.35, 0.55)), humanize(t0 + dt, 0.06) * SR, (m - 72) / 14)
    # pad slowly opens and closes twice per loop
    m = (0.5 + 0.5 * lfo(2, -np.pi / 2))[:, None]
    pad = pfilt(pad, "low", 650) * (1 - m) + pfilt(pad, "low", 1800) * m
    pno = pfilt(pno, "low", 3000)
    ir = make_ir(5.5)
    mix = reverb(pad, ir, 0.55) + reverb(pno, ir, 0.75, 0.8) * 0.9 + low * 0.9
    return master(mix)


def night_drive():
    """E minor, 64 BPM, 16 bars. Plucked arp with ping-pong delay, pad, soft heartbeat kick."""
    beat = 60 / 64; bar = 4 * beat; eighth = beat / 2
    pad = np.zeros((N, 2)); arp = np.zeros((N, 2)); low = np.zeros((N, 2))
    chords = [([52, 59, 62, 66, 67], [64, 67, 71, 74, 78], 40),   # Em9
              ([48, 55, 59, 64], [64, 67, 71, 72, 76], 36),       # Cmaj7
              ([45, 52, 55, 59, 60], [60, 64, 67, 71, 72], 33),   # Am9
              ([47, 54, 57, 59, 64], [59, 64, 66, 69, 71], 35)]   # B7sus4
    pat_a = [0, 2, 4, 2, 1, 3, 4, 3]
    pat_b = [0, 2, 4, 3, 4, 2, 1, 2]
    vels = [1, .6, .8, .6, .9, .6, .8, .6]
    for i, (pv, an, root) in enumerate(chords):
        t0 = i * 4 * bar
        for m in pv:
            pad_note(pad, m, t0, 4 * bar + 4, 3, 4, 800, 0.16, voices=3, det=9)
        for b in range(4):
            pat = pat_b if b == 3 else pat_a
            for s in range(8):
                t = t0 + b * bar + s * eighth
                br = 700 + 900 * (0.5 - 0.5 * np.cos(2 * np.pi * t / LOOP))
                add_wrap(arp, pluck(an[pat[s]], 1.8, 0.32 * vels[s] * rng.uniform(0.85, 1.0), br),
                         humanize(t, 0.008) * SR, 0.25 if s % 2 else -0.25)
            for q in (0, 2):
                tq = t0 + b * bar + q * beat
                add_wrap(low, sub(root, 1.9, 0.03, 1.2, 0.45), tq * SR)
                add_wrap(low, soft_kick(0.35 if q == 0 else 0.25), tq * SR)
    arp = pingpong(arp, eighth * 1.5, 0.45, 6, 0.4)
    low = pfilt(low, "low", 180)
    ir = make_ir(4.0)
    mix = reverb(pfilt(pad, "low", 1200), ir, 0.5) + reverb(arp, ir, 0.45) + low
    return master(mix)


def deep_focus():
    """F# minor. Seamless drone + Rhodes chords + rare high bells. No beat."""
    drn = np.zeros((N, 2)); ep = np.zeros((N, 2)); low = np.zeros((N, 2))
    for m in (42, 49):                                   # F#2 + C#3 drone, cycle-locked
        pad_note(drn, m, 0, LOOP, 0, 0, 420, 0.35, voices=3, det=6, loop_lock=True)
    drn *= (1 + 0.25 * lfo(3))[:, None]
    chords = [([57, 61, 64, 68], 42),   # F#m9 (rootless)
              ([57, 61, 64, 66], 38),   # Dmaj9
              ([57, 61, 62, 66], 47),   # Bm9
              ([56, 59, 61, 64], 37)]   # C#m7
    for i, (notes, root) in enumerate(chords):
        t0 = i * 15
        add_wrap(low, sub(root, 16, 3, 4, 0.35), t0 * SR)
        for rep, (dt, vel) in enumerate(((0.3, 0.5), (7.8, 0.32))):
            for j, m in enumerate(notes):                # slow strum
                add_wrap(ep, e_piano(m, 7, vel * rng.uniform(0.85, 1.0)),
                         (t0 + dt + j * 0.045) * SR, -0.5 + j * 0.33)
    for (t, m) in ((4.5, 85), (12.0, 81), (20.0, 88), (33.5, 85), (41.0, 80), (52.0, 83)):
        add_wrap(ep, e_piano(m, 5, 0.18), t * SR, rng.uniform(-0.7, 0.7))
    ep = pfilt(ep, "low", 2400)
    ir = make_ir(6.5, lp_hz=4000)
    mix = reverb(drn, ir, 0.4) + reverb(ep, ir, 0.7, 0.85) + low * 0.8
    return master(mix)


def afterhours():
    """G minor, 64 BPM, 16 bars. Minimal felt-piano arpeggio over dark strings."""
    beat = 60 / 64; bar = 4 * beat; eighth = beat / 2
    strings = np.zeros((N, 2)); pno = np.zeros((N, 2)); low = np.zeros((N, 2))
    chords = [([43, 50, 55, 58, 62], [55, 62, 70, 69], [55, 62, 70, 69], 43, [(0, 74), (2, 77)]),   # Gm(add9)
              ([46, 51, 55, 58, 62], [55, 58, 62, 67], [55, 58, 62, 67], 39, [(0, 74), (2, 79)]),   # Ebmaj7
              ([48, 55, 58, 62, 63], [55, 58, 63, 62], [55, 58, 63, 62], 36, [(0, 75), (2, 74)]),   # Cm9
              ([50, 57, 60, 62, 67], [57, 60, 62, 67], [57, 60, 62, 66], 38, [(0, 72), (2, 78)])]   # Dsus4 -> D7
    pat = [0, 1, 2, 1, 3, 1, 2, 1]
    for i, (pv, a1, a2, lh, mel) in enumerate(chords):
        t0 = i * 4 * bar
        for m in pv:
            pad_note(strings, m, t0, 4 * bar + 5, 4, 5, 700, 0.15, voices=5, det=10)
        add_wrap(low, sub(lh - 12 if lh > 40 else lh, 4 * bar + 2, 2, 3, 0.35), t0 * SR)
        for b in range(4):
            an = a1 if b < 2 else a2
            add_wrap(pno, felt_piano(lh, 5, 0.42), humanize(t0 + b * bar, 0.01) * SR, -0.35)
            for s in range(8):
                v = (0.36 if s == 0 else 0.26) * rng.uniform(0.8, 1.05)
                add_wrap(pno, felt_piano(an[pat[s]], 2.6, v), humanize(t0 + b * bar + s * eighth, 0.012) * SR,
                         (an[pat[s]] - 62) / 16)
        for (bb, m) in mel:
            add_wrap(pno, felt_piano(m, 5, 0.5), humanize(t0 + bb * bar + 0.02, 0.01) * SR, 0.3)
    pno = pfilt(pno, "low", 2800)
    strings = pfilt(strings, "low", 1100) * (1 + 0.15 * lfo(4))[:, None]
    ir = make_ir(5.0)
    mix = reverb(strings, ir, 0.6) + reverb(pno, ir, 0.55, 0.9) + low * 0.8
    return master(mix)


if __name__ == "__main__":
    import sys, time
    from scipy.io import wavfile
    outdir = sys.argv[1]
    for name, fn in [("locked_in", locked_in), ("night_drive", night_drive),
                     ("deep_focus", deep_focus), ("afterhours", afterhours)]:
        t = time.time()
        y = fn().astype(np.float32)
        wavfile.write(f"{outdir}/{name}.wav", SR, y)
        print(f"{name}: peak {np.abs(y).max():.2f}  wrap jump {abs(y[-1,0]-y[0,0]):.4f}  ({time.time()-t:.1f}s)")
