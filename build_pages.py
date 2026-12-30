"""Publish a self-contained static snapshot under the repository's Pages path."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import sys

sys.dont_write_bytecode = True
root = Path(__file__).resolve().parent
os.chdir(root)
from server import APP, MINT

dest = root / "docs"
for line in Path("SHA256SUMS.txt").read_text(encoding="utf8").splitlines():
    digest, name = line.split("  ", 1)
    if hashlib.sha256(Path(name).read_bytes()).hexdigest() != digest:
        raise ValueError(f"Different source file: {name}")
for name, field in [("state", "feed"), ("chart", "candles"), ("sells", "trades")]:
    source = json.loads(Path(f"snapshot/{name}.json").read_bytes())
    if not isinstance(source[field], list) or source.get("mint", MINT) != MINT:
        raise ValueError(f"Unexpected snapshot: {name}")
shutil.copytree("public", dest, dirs_exist_ok=True)
shutil.copytree("snapshot", dest / "snapshot", dirs_exist_ok=True)
(dest / ".nojekyll").touch()
def patch(name, edits):
    file = dest / name
    content = APP.decode() if name.endswith(".js") else file.read_text(encoding="utf8")
    for old, new in edits:
        if old not in content:
            raise ValueError(f"Cannot patch {name}: {old}")
        content = content.replace(old,new)
    file.write_bytes(content.encode())

patch("index.html", [
    ('href="/', 'href="./'), ('src="/', 'src="./'),
    ("Live, day and night.", "Archived market dashboard."),
    ("Practice: real prices, no real money", "Loading snapshot…"),
    ("reacting to live trades", "archived dashboard"),
])
patch("style.css", [("url(/fonts/", "url(./fonts/")])
# Reuse the same scene, receipts and viewer fallback as the local server.
# A static host has no API. Read each snapshot once, in a defined order.
adapter = APP.decode().split("var Fr=")[0]
prefix = adapter[:adapter.index("// Keep the rest")]
patch("js/app.js", [
    (prefix, '''const marketParams = new URLSearchParams(location.search);
marketParams.delete("mint");
marketParams.delete("bot");
marketParams.set("site", "1");
const marketSnapshot = true;
function marketLabel(time) {
  return "Snapshot · " + new Date(time).toISOString().slice(0,16).replace("T"," ") + " UTC";
}
async function readMarket(path) {
  const name = path.split("?")[0].slice(5);
  if (!["state", "sells", "chart"].includes(name)) throw Error("Unknown resource");
  const response = await fetch(new URL("../snapshot/" + name + ".json", import.meta.url));
  if (!response.ok) throw Error("Snapshot unavailable");
  return response;
}
'''),
    ("url(/pfp.png)", "url(./pfp.png)"),
    ("当前浏览器无法运行 3D 场景，请启用 WebGL 2。", "Enable WebGL 2 for the 3D scene."),
    ("setTimeout(ql,hn===\"/api/state\"?3e3:1500)", "if(!Ur)setTimeout(ql,3000)"),
    ("setTimeout(Xl,2e3)", "if(!Ss)setTimeout(Xl,3000)"),
    ("setTimeout(Yl,6e3)", "if(!Ko.length)setTimeout(Yl,6000)"),
    ("hn&&ql(),hn&&ng(pi),Xl(),setTimeout(Yl,1200)", "hn&&ng(pi),Xl().then(()=>Promise.all([ql(),Yl()]))"),
    ("His trading is offline", "Archive unavailable"),
    ("Not started yet", "Snapshot unavailable"),
    ("Launching soon", "Loading archived trades…"),
])
