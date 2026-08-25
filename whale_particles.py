import math
import random
import time
import tkinter as tk


WIDTH = 960
HEIGHT = 640
CENTER_X = WIDTH // 2
CENTER_Y = HEIGHT // 2 + 20


def clamp_color(value, offset=0):
    v = max(0, min(255, int(value) + offset))
    return f"{v:02x}"


class ParticleWhale:
    def __init__(self, count=1800):
        self.count = count
        self.particles = []
        self.base_time = time.time()

        random.seed(11)
        for _ in range(count):
            base = self._sample_whale_surface()
            # larger spread to create the initial "exploded particles" look
            off = (
                random.uniform(-3.6, 3.6),
                random.uniform(-3.2, 3.2),
                random.uniform(-3.0, 3.0),
            )
            self.particles.append({
                "base": base,
                "noise": off,
                "size": random.uniform(1.1, 3.6),
                "phase": random.random() * math.tau,
                "hue": random.random(),
            })

    def _sample_whale_surface(self):
        while True:
            u = random.random() * 2.0 - 1.0
            v = random.random() * 2.0 - 1.0
            # whale-like body distribution: body stretched along x, curved vertically
            body = 1.0 - (v * v) * 0.8
            radius = 1.1 + 0.6 * (1.0 - abs(u))
            x = u * 4.2
            y = v * (1.6 + 0.8 * abs(u))
            z = (random.random() - 0.5) * 1.6

            # create a tail-like sweep
            if x < -2.2:
                tail = (x + 2.2) * 0.9
                y *= 1.2 + tail * 0.6
                z *= 1.1 + abs(tail) * 0.5

            # create a head bulge and dorsel curve
            if x > 2.3:
                x += 0.6
                y *= 0.88

            # Body envelope check: keep points inside a smooth whale silhouette
            if abs(y) <= 1.7 and abs(z) <= 1.2 and abs(x) <= 4.5:
                if (x * x) / 19.0 + (y * y) / 2.8 + (z * z) / 1.5 <= 1.0 + 0.35 * abs(x) / 4.5:
                    return (x, y, z)

    def _rotate_y(self, x, y, z, angle):
        c = math.cos(angle)
        s = math.sin(angle)
        return x * c + z * s, y, -x * s + z * c

    def _rotate_x(self, x, y, z, angle):
        c = math.cos(angle)
        s = math.sin(angle)
        return x, y * c - z * s, y * s + z * c

    def _project(self, x, y, z, t):
        # stronger body motion for a floating whale
        x += math.sin(t * 0.9 + 1.3) * 0.12
        y += math.cos(t * 1.3 + 0.8) * 0.12

        # rotate in 3D to simulate a turning whale
        x, y, z = self._rotate_y(x, y, z, t * 0.9)
        x, y, z = self._rotate_x(x, y, z, 0.9 + math.sin(t * 0.7) * 0.6)

        # perspective projection
        scale = 180.0
        depth = 9.0 + z
        px = x * scale / depth
        py = y * scale / depth
        return px, py, depth

    def draw(self, canvas, t):
        canvas.delete("all")
        bg = canvas.create_rectangle(0, 0, WIDTH, HEIGHT, fill="#0b1118", outline="")
        canvas.tag_lower(bg)

        # subtle glow / ocean fog background
        for i in range(14):
            alpha = 20 + i * 6
            r = 120 + i * 30
            outline = "#" + clamp_color(alpha) + clamp_color(alpha) + clamp_color(alpha, 10)
            glow = canvas.create_oval(
                CENTER_X - r,
                CENTER_Y - r,
                CENTER_X + r,
                CENTER_Y + r,
                fill="",
                outline=outline,
                width=1,
            )
            canvas.tag_lower(glow)

        assemble = min(1.0, t * 0.18)
        drift = math.sin(t * 2.0)

        for p in self.particles:
            base_x, base_y, base_z = p["base"]
            nx, ny, nz = p["noise"]

            # exploded particle field -> slowly cluster into the whale shape
            local_x = base_x + nx * (1.0 - assemble) * 1.8
            local_y = base_y + ny * (1.0 - assemble) * 1.8
            local_z = base_z + nz * (1.0 - assemble) * 1.7

            # after assembly, the whale smoothly floats and sways
            local_x += math.sin(t * 1.6 + p["phase"]) * 0.20 * (0.35 + assemble)
            local_y += math.cos(t * 1.9 + p["phase"]) * 0.22 * (0.35 + assemble)
            local_z += math.sin(t * 2.5 + p["phase"]) * 0.22

            px, py, depth = self._project(local_x, local_y, local_z, t + p["phase"])
            x = CENTER_X + px * 1.5 + drift * 22
            y = CENTER_Y + py * 2.2 - 14

            brightness = max(0.15, min(1.0, 0.5 + assemble * 0.8 + (1.0 / depth) * 0.8))
            shade = int(155 + brightness * 85)
            if p["hue"] < 0.3:
                color = "#" + clamp_color(shade, 8) + clamp_color(shade, 18) + clamp_color(shade, 30)
            else:
                color = "#" + clamp_color(shade) + clamp_color(shade, 12) + clamp_color(shade, 24)

            r = p["size"] * (0.8 + assemble)
            canvas.create_oval(
                x - r,
                y - r,
                x + r,
                y + r,
                fill=color,
                outline="",
            )

        # large reflective accents to mimic glossy whale skin
        for i in range(8):
            ang = t * 0.75 + i * 1.35
            hx = CENTER_X + math.cos(ang) * 185
            hy = CENTER_Y + math.sin(ang * 1.3) * 70
            canvas.create_oval(hx - 6, hy - 6, hx + 6, hy + 6, fill="#f4f3f2", outline="")


def main():
    root = tk.Tk()
    root.title("Particle Whale")
    root.geometry(f"{WIDTH}x{HEIGHT}")
    root.configure(bg="#0b1118")

    canvas = tk.Canvas(root, width=WIDTH, height=HEIGHT, bg="#0b1118", highlightthickness=0)
    canvas.pack(fill=tk.BOTH, expand=True)

    whale = ParticleWhale(count=1200)
    start = time.time()

    def tick():
        elapsed = time.time() - start
        whale.draw(canvas, elapsed)
        root.after(30, tick)

    root.after(30, tick)
    root.mainloop()


if __name__ == "__main__":
    main()
