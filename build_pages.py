"""Re-use the original Three.js room shell, without the old character, market or data loader."""
from pathlib import Path

root = Path(__file__).resolve().parent
source = (root / 'public/js/app.js').read_text(encoding='utf8')
lib = source.index('var Ql=0,ec=')
room = source.index('function Pl(i){')
desk = source.index('let E=new Ge;E.position.set(0,2.1,1.25)', room)
license = source.rindex('/*! Bundled license information:')
output = (source[license:] + source[lib:room] +
          'export function createRoom(i,bots){' + source[room+len('function Pl(i){'):desk] +
          'return bots({canvas:i,renderer:t,scene:e,camera:n,mat:a,flat:c,mesh:u,cube:d,Group:Ge,Dir:vs,Cyl:Yn,screen:f})}\n')
(root / 'docs/renderer.js').write_bytes(output.replace("\r\n", "\n").encode("utf8"))
