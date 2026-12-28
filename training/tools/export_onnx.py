"""Convert a YOLO .pt model to ONNX for the browser, plus the class-name list the app needs.

Usage (from Ngau/training):  .venv/bin/python tools/export_onnx.py downloaded/best.pt
"""
import json
import shutil
import sys
from pathlib import Path

from ultralytics import YOLO

src = Path(sys.argv[1]).resolve()
out_dir = Path(__file__).resolve().parents[2] / "public" / "model"
out_dir.mkdir(parents=True, exist_ok=True)

model = YOLO(str(src))
print("classes:", model.names)
onnx_path = model.export(format="onnx", imgsz=640, opset=17, simplify=True, dynamic=False)
shutil.copy(onnx_path, out_dir / "cards.onnx")
(out_dir / "classes.json").write_text(json.dumps([model.names[i] for i in range(len(model.names))]))
print("wrote", out_dir / "cards.onnx", "and classes.json")
