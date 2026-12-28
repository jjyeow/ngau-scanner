"""List every module.attribute a PyTorch .pt pickle would import, without loading it."""
import sys, zipfile, pickletools
path = sys.argv[1]
with zipfile.ZipFile(path) as z:
    name = next(n for n in z.namelist() if n.endswith("data.pkl"))
    data = z.read(name)
found, strings = set(), []
for op, arg, _ in pickletools.genops(data):
    if op.name in ("SHORT_BINUNICODE", "BINUNICODE", "UNICODE", "BINSTRING", "SHORT_BINSTRING"):
        strings.append(arg)
    elif op.name == "GLOBAL":
        found.add(arg.replace(" ", "."))
    elif op.name == "STACK_GLOBAL":
        found.add(f"{strings[-2]}.{strings[-1]}")
for g in sorted(found): print(g)
