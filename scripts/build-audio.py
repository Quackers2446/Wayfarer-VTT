"""Generate Wayfarer's original synthesized sound effects and seamless ambience."""
import hashlib
import json
import math
import random
import struct
import wave
from pathlib import Path

RATE = 24000
TAU = math.tau
OUTPUT = Path(__file__).resolve().parents[1] / "dist/assets/audio"
OUTPUT.mkdir(parents=True, exist_ok=True)
credits = []


def write(name, seconds, sample):
    path = OUTPUT / (name + ".wav")
    samples = [round(32767 * max(-1, min(1, sample(i / RATE)))) for i in range(round(seconds * RATE))]
    with wave.open(str(path), "wb") as clip:
        clip.setparams((1, 2, RATE, len(samples), "NONE", "not compressed"))
        clip.writeframes(struct.pack("<" + "h" * len(samples), *samples))
    credits.append({"file": "assets/audio/" + path.name, "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
                    "author": "Wayfarer", "source": "scripts/build-audio.py", "license": "CC0-1.0"})


def effect(name, duration, tones, hiss=0, bend=0):
    rng = random.Random(name)

    def sample(t):
        output = sum(weight * math.sin(TAU * frequency * (t + bend*t*t)) for frequency, weight in tones)
        return (output + hiss * (2*rng.random()-1)) * min(t/.009, 1) * math.exp(-5*t/duration)

    write(name, duration, sample)


effect("dice", .13, [(520, .24), (980, .17), (2040, .11)], .38)
effect("swing", .23, [(117, .1), (220, .08)], .4, -.65)
effect("hit", .24, [(85, .4), (145, .2), (397, .12)], .20, -.70)
effect("parry", .28, [(614, .19), (1374, .23), (2491, .18)], .10)
effect("critical", .39, [(49, .45), (96, .24), (240, .10)], .20, -.40)
effect("arcane", .55, [(392, .20), (587, .16), (784, .09)], .025)
effect("flame", .48, [(150, .19), (301, .11)], .29, -.15)
effect("frost", .45, [(760, .14), (1151, .11), (1912, .067)], .10)
effect("thunder", .48, [(62, .32), (94, .18), (245, .10)], .24, -.25)
effect("door", .53, [(70, .19), (173, .12), (310, .07)], .18, .26)
effect("lock", .20, [(448, .16), (1500, .17)], .17)
effect("coins", .31, [(1203, .12), (2065, .11), (2908, .09)], .09)
effect("turn", .48, [(523.25, .15), (784, .11), (1046.5, .07)])

for scene in ("tavern", "dungeon", "combat"):
    rng = random.Random(scene)
    length = 8
    frequencies = [(rng.randrange(1, 670) / length, rng.random() * TAU) for _ in range(30)]

    def bed(t):
        wind = sum(math.sin(TAU * f * t + phase) for f, phase in frequencies) / 30
        if scene == "tavern":
            murmur = math.sin(TAU * 91*t) * (math.sin(TAU * .75*t)**8 + math.cos(TAU * .375*t)**12)
            crackle = math.sin(TAU * 770*t) * max(0, math.cos(TAU * 1.625*t))**90
            return .19*wind + .039*murmur + .037*crackle
        if scene == "dungeon":
            drip_at = (t + .375) % 2
            drip = math.sin(TAU * (430*drip_at - 55*drip_at**2)) * math.exp(-18*drip_at)
            return .13*wind + .045*drip + .025*math.sin(TAU*37.5*t)
        return .085*wind + .096*math.sin(TAU * 53*t) * (.5 + .5*math.cos(TAU * t))**7

    write(scene, length, bed)

(OUTPUT / "credits.json").write_text(json.dumps({"clips": credits}, indent=2) + "\n")
