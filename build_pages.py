"""Extract the bundled Three.js r170 dependency, excluding original application code."""
from pathlib import Path

root = Path(__file__).resolve().parent
source = (root / 'public/js/app.js').read_text(encoding='utf8')
lib = source.index('var Ql=0,ec=')
end = source.index('var Jn=(i,t=0,e=1)',lib)
license = source.rindex('/*! Bundled license information:')
exports = """
export {xr as Renderer,vr as Scene,Me as Camera,Ge as Group,hi as Box,Yn as Cylinder,
En as Plane,We as Geometry,me as Attribute,Re as Mesh,Tr as Lambert,qn as Basic,
L as Vec3,vs as Sun,Ir as Light,Cr as Sky,_s as Texture,Te as Nearest,Zn as SRGB}
"""
(root / 'docs/renderer.js').write_bytes((source[license:] + source[lib:end] + exports).encode('utf8'))
