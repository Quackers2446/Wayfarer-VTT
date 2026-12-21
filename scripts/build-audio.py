"""Generate Wayfarer's original synthesized sound effects.

Short physical sounds only: a quick transient, a few damped resonances and a low body.
No ambience loops, no chimes and no hiss tails.
"""
import hashlib
import json
import math
import random
import struct
import wave
from pathlib import Path

RATE = 44100
TAU = math.tau
OUTPUT = Path(__file__).resolve().parents[1] / "dist/assets/audio"
OUTPUT.mkdir(parents=True, exist_ok=True)
credits = []


def write(name, samples, peak):
    """Normalise to `peak` and save as 16-bit mono."""
    scale = peak / (max(map(abs, samples)) or 1)
    path = OUTPUT / (name + ".wav")
    data = [round(32767 * sample * scale) for sample in samples]
    with wave.open(str(path), "wb") as clip:
        clip.setparams((1, 2, RATE, len(data), "NONE", "not compressed"))
        clip.writeframes(struct.pack("<" + "h" * len(data), *data))
    credits.append({"file": "assets/audio/" + path.name, "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
                    "author": "Wayfarer", "source": "scripts/build-audio.py", "license": "CC0-1.0"})


def silence(seconds):
    return [0.0] * round(seconds * RATE)


def filtered(samples, kind, cutoff, q=.707):
    """A biquad low-pass or band-pass.  `cutoff` is in Hz, or a function of time for sweeps."""
    x1 = x2 = y1 = y2 = 0.0
    out = []
    for index, x in enumerate(samples):
        frequency = cutoff(index / RATE) if callable(cutoff) else cutoff
        w = TAU * frequency / RATE
        alpha, cos = math.sin(w) / (2 * q), math.cos(w)
        if kind == "low":
            b0, b1, b2 = (1 - cos) / 2, 1 - cos, (1 - cos) / 2
        else:
            b0, b1, b2 = alpha, 0.0, -alpha
        y = (b0 * x + b1 * x1 + b2 * x2 + 2 * cos * y1 - (1 - alpha) * y2) / (1 + alpha)
        x2, x1, y2, y1 = x1, x, y1, y
        out.append(y)
    return out


def noise(rng, seconds):
    return [2 * rng.random() - 1 for _ in silence(seconds)]


def shaped(samples, attack, decay):
    """Rounded attack, exponential decay, and a short fade so no clip ends on a click."""
    total = len(samples) / RATE
    out = []
    for index, sample in enumerate(samples):
        t = index / RATE
        rise = .5 - .5 * math.cos(math.pi * min(t / attack, 1))
        fall = math.exp(-t / decay) * min((total - t) / .025, 1)
        out.append(sample * rise * fall)
    return out


def tone(seconds, frequency, attack, decay, glide=0):
    """A damped sine; `glide` is the fraction of the pitch lost by the end."""
    phase, out = 0.0, []
    for index in range(round(seconds * RATE)):
        phase += TAU * frequency * (1 - glide * index / RATE / seconds) / RATE
        out.append(math.sin(phase))
    return shaped(out, attack, decay)


def mix(seconds, *layers):
    """Each layer is (samples, gain) or (samples, gain, start_seconds)."""
    out = silence(seconds)
    for samples, gain, *start in layers:
        offset = round((start[0] if start else 0) * RATE)
        for index, sample in enumerate(samples[:len(out) - offset]):
            out[offset + index] += sample * gain
    # A few milliseconds of fade so no clip is cut off with a click.
    tail = round(.006 * RATE)
    for index in range(tail):
        out[-1 - index] *= index / tail
    return out


def air(rng, seconds, cutoff, attack, decay, kind="low", q=.707):
    return shaped(filtered(noise(rng, seconds), kind, cutoff, q), attack, decay)


def snap(rng, frequency, decay=.0018, q=.9):
    """The crisp edge of an impact: a few milliseconds of banded noise."""
    return air(rng, max(.012, decay * 8), frequency, .0004, decay, "band", q)


def struck(seconds, *modes, attack=.0008):
    """Resonances of a struck object; each mode is (frequency, decay, gain)."""
    return mix(seconds, *((tone(seconds, f, attack, d), g) for f, d, g in modes))


rng = random.Random("wayfarer-crisp")


# Dice on a wooden table: click, a woody ring, and the weight underneath.  Three takes.
for name, pitch in (("dice-a", 1.0), ("dice-b", .91), ("dice-c", 1.1)):
    write(name, mix(.09,
                    (snap(rng, 3400 * pitch), 1.3),
                    (struck(.06, (1180 * pitch, .0085, .75), (1930 * pitch, .0055, .4), (3050 * pitch, .003, .18)), 1),
                    (tone(.09, 215 * pitch, .001, .017, .25), .65)), .6)

swing = filtered(noise(rng, .15), "band", lambda t: 700 + 1500 * math.sin(math.pi * t / .15), 3.2)
write("swing", [s * math.sin(math.pi * i / len(swing)) ** 2 for i, s in enumerate(swing)], .22)

write("hit", mix(.18, (snap(rng, 2300, .003), .9), (struck(.08, (430, .016, .5), (760, .009, .25)), 1),
                 (tone(.18, 150, .0015, .042, .45), 1.1)), .5)

write("parry", mix(.16, (snap(rng, 4200), .8),
                   (struck(.16, (1450, .034, 1), (2330, .026, .65), (3810, .014, .35), (310, .016, .4)), 1)), .34)

write("critical", mix(.4, (snap(rng, 2600, .004), 1), (struck(.14, (1450, .03, .35), (2330, .022, .25)), 1),
                      (tone(.4, 110, .002, .1, .5), 1.2), (struck(.1, (420, .02, .5), (760, .012, .25)), 1),
                      (snap(rng, 1400, .006), .5, .045)), .58)

# Spells without an element: a tight snap and a soft push of weight, nothing tonal.
write("arcane", mix(.24, (snap(rng, 1900, .0035), .8), (air(rng, .2, 650, .006, .035, "band", 1.4), 1.1, .012),
                    (tone(.22, 135, .004, .05, .4), .9, .012)), .36)

flame = air(rng, .32, lambda t: 380 + 1100 * math.sin(math.pi * min(t / .24, 1)), .024, .075)
write("flame", mix(.34, (flame, 1), (tone(.3, 92, .012, .07, .3), .35),
                   (snap(rng, 2600, .0012), .3, .035), (snap(rng, 3200, .001), .25, .092),
                   (snap(rng, 2200, .0012), .2, .15)), .36)

write("frost", mix(.2, *((snap(rng, f, .0022, 2.4), g, at) for f, g, at in
                         ((4200, 1, 0), (3100, .7, .024), (5200, .55, .041), (2600, .8, .075))),
                   (struck(.08, (2650, .011, .25), (240, .02, .5)), 1, .002)), .34)

write("thunder", mix(.6, (snap(rng, 1500, .009, .6), .8), (tone(.6, 72, .003, .17, .4), 1.1),
                     (air(rng, .5, 240, .006, .11), 1.4)), .55)

thunk = mix(.16, (snap(rng, 1300, .0025), .5), (struck(.12, (185, .028, 1), (415, .018, .5), (690, .01, .25)), 1))
write("door", mix(.3, (thunk, .7), (thunk, 1, .11)), .4)

click = mix(.05, (snap(rng, 4600, .0012), .9), (struck(.04, (2550, .004, .6), (1480, .006, .5)), 1))
write("lock", mix(.16, (click, .7), (click, 1, .085)), .3)

coin = mix(.08, (snap(rng, 5200, .001), .4), (struck(.08, (2250, .016, .7), (3130, .013, 1), (4470, .008, .45)), 1))
write("coins", mix(.22, (coin, 1), (coin, .65, .055), (coin, .8, .098)), .24)

knock = mix(.15, (snap(rng, 2100, .0018), .35), (struck(.14, (520, .034, 1), (1180, .016, .4), (2010, .007, .15)), 1))
write("turn", mix(.3, (knock, .75), (knock, 1, .13)), .34)

# ---- The tavern's gambling corner.  A separate generator, so the clips above never change. ----
casino = random.Random("wayfarer-casino")

# A card slid across felt: a papery flick and a soft slap on the cloth.
write("card", mix(.14, (air(casino, .1, lambda t: 5200 - 3600 * min(t / .05, 1), .002, .02, "band", .9), 1),
                  (snap(casino, 2300, .0025), .55, .028), (tone(.1, 150, .002, .016, .3), .5, .03)), .34)

# A clay chip set down on a stack or on the cloth: a dry click and a short ring.
chip = mix(.1, (snap(casino, 4300, .0012), .9), (struck(.1, (2900, .011, .8), (4200, .007, .45), (1750, .015, .4)), 1),
           (tone(.07, 330, .001, .012, .2), .35))
write("chip", mix(.16, (chip, 1), (chip, .35, .052)), .3)


def bezier(x1, y1, x2, y2, points=800):
    """CSS cubic-bezier(x1, y1, x2, y2) as a lookup table, to match the wheel's own easing."""
    def at(u, a, b):
        return 3 * (1 - u) ** 2 * u * a + 3 * (1 - u) * u * u * b + u ** 3
    table = []
    for index in range(points + 1):
        u = index / points
        table.append((at(u, x1, x2), at(u, y1, y2)))

    def ease(x):
        if x <= 0:
            return 0.0
        if x >= 1:
            return 1.0
        low, high = 0, len(table) - 1
        while high - low > 1:
            mid = (low + high) // 2
            if table[mid][0] < x:
                low = mid
            else:
                high = mid
        (xa, ya), (xb, yb) = table[low], table[high]
        return ya + (yb - ya) * (x - xa) / ((xb - xa) or 1)
    return ease


# The roulette wheel, cue for cue with the 4.3 second spin on screen (ROULETTE_DURATION):
# the rotor whirring up and slowing, the ball racing round the rim, dropping in at 69%, then clattering
# from pocket to pocket and bouncing twice before it settles at 95%.
SPIN = 4.3
rotor_ease = bezier(.12, .63, .24, 1)
ball_ease = bezier(.12, .58, .26, 1)
ROTOR_DEGREES, BALL_DEGREES, POCKET = 1380.0, 1466.0, 360 / 37
total = SPIN + .55
frames = round(total * RATE)


def speed(ease, t, span=.012):
    return max(0.0, (ease(min(1.0, (t + span) / SPIN)) - ease(max(0.0, (t - span) / SPIN))) / (2 * span / SPIN))


# Rotor: a low wooden whirr that follows the wheel's speed.
whirr = filtered(noise(casino, total), "band", lambda t: 150 + 260 * speed(rotor_ease, t) / 4, 1.1)
whirr = [sample * min(1, speed(rotor_ease, index / RATE) / 2.2) * (1 if index / RATE < SPIN else math.exp(-(index / RATE - SPIN) * 9))
         for index, sample in enumerate(whirr)]
# Ball on the rim: a hard, bright roll, louder the faster it goes, rattling once a lap.
roll = filtered(noise(casino, total), "band", lambda t: 1500 + 1900 * min(1, speed(ball_ease, t) / 6), 1.8)
rolling = []
for index, sample in enumerate(roll):
    t = index / RATE
    lap = ball_ease(t / SPIN) * BALL_DEGREES / 360
    fade = 1 if t < SPIN * .66 else max(0.0, 1 - (t - SPIN * .66) / (SPIN * .06))
    rattle = .55 + .45 * math.sin(TAU * lap * 7) ** 2
    rolling.append(sample * min(1, .3 + speed(ball_ease, t) / 3.2) * rattle * fade)

layers = [(whirr, .5), (rolling, .75)]
# Tossing the ball in, a little snap at the start.
layers.append((mix(.08, (snap(casino, 2600, .002), .8), (tone(.08, 420, .001, .014, .2), .4)), .8, .06))
# Pocket ticks: every pocket the ball crosses once it has dropped.
previous = None
for index in range(round(SPIN * .69 * RATE), round(SPIN * .96 * RATE)):
    t = index / RATE
    relative = rotor_ease(t / SPIN) * ROTOR_DEGREES + ball_ease(t / SPIN) * BALL_DEGREES
    crossed = math.floor(relative / POCKET)
    if previous is not None and crossed != previous:
        progress = (t / SPIN - .69) / .27
        pitch = casino.uniform(.85, 1.2)
        loud = .35 + .45 * math.sin(math.pi * min(1, progress * 1.15)) + casino.uniform(-.06, .06)
        layers.append((mix(.05, (snap(casino, 3300 * pitch, .0011), .8),
                           (struck(.05, (2150 * pitch, .006, .7), (3400 * pitch, .004, .35)), 1)), loud * .8, t))
    previous = crossed
# The drop, two bounces out of a pocket, and the last settling knock.
for at, weight in ((.69, .9), (.835, 1.5), (.89, 1.2), (.945, 1.1)):
    for burst in range(3 if at < .9 else 2):
        layers.append((mix(.09, (snap(casino, 2000 + 300 * burst, .0025), .7),
                           (struck(.09, (1450, .012, .8), (2300, .008, .5), (980, .016, .4)), 1),
                           (tone(.07, 240, .001, .012, .25), .5)), weight * (.8 ** burst) * .8, SPIN * at + burst * .017))
layers.append((mix(.25, (tone(.25, 130, .001, .05, .25), .8), (snap(casino, 1500, .004), .6)), .7, SPIN * .96))
write("wheel", mix(total, *layers), .6)

credits_path = OUTPUT / "credits.json"
existing = json.loads(credits_path.read_text()).get("clips", []) if credits_path.exists() else []
external = [clip for clip in existing if clip.get("source") != "scripts/build-audio.py"]
credits_path.write_text(json.dumps({"clips": [*credits, *external]}, indent=2) + "\n")
