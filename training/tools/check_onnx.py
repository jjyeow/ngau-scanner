"""Runs public/model/cards.onnx on an image with the same preprocessing/decoding as src/detector.js."""
import json, sys
from pathlib import Path
import numpy as np
import onnxruntime as ort
from PIL import Image

root = Path(__file__).resolve().parents[2]
session = ort.InferenceSession(str(root / "public/model/cards.onnx"))
codes = json.loads((root / "public/model/classes.json").read_text())
inp, out = session.get_inputs()[0], session.get_outputs()[0]
print("input", inp.name, inp.shape, "output", out.name, out.shape)

img = Image.open(sys.argv[1]).convert("RGB")
w, h = img.size
scale = min(640 / w, 640 / h)
dw, dh = round(w * scale), round(h * scale)
canvas = Image.new("RGB", (640, 640), (114, 114, 114))
canvas.paste(img.resize((dw, dh)), ((640 - dw) // 2, (640 - dh) // 2))
x = (np.asarray(canvas, dtype=np.float32) / 255).transpose(2, 0, 1)[None]
y = session.run(None, {inp.name: x})[0][0]          # [4+classes, anchors]
scores = y[4:]
best = scores.argmax(0); conf = scores.max(0)
found = {}
for i in np.where(conf > 0.45)[0]:
    code = codes[best[i]]
    found[code] = max(found.get(code, 0), float(conf[i]))
print(len(found), "distinct cards:", ", ".join(f"{c} {v:.2f}" for c, v in sorted(found.items(), key=lambda kv: -kv[1])))
