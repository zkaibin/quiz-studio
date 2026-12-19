"""Optional portrait refresh: python scripts/import-chibi.py ../game-mini/assets

Extract only the Blender portraits from the Chibi Arena manga GLBs. The
compressed arrays keep the regular Realm builder independent of the other repo.
"""
import json
from pathlib import Path
import sys
import numpy as np

def portrait(path):
    blob = path.read_bytes()
    end = 20 + int.from_bytes(blob[12:16], 'little')
    gltf = json.loads(blob[20:end])
    def array(index):
        a = gltf['accessors'][index]
        v = gltf['bufferViews'][a['bufferView']]
        width = {'SCALAR':1, 'VEC3':3, 'VEC4':4}[a['type']]
        dtype = {5126:'<f4', 5123:'<u2', 5121:'u1'}[a['componentType']]
        offset = end + 8 + v.get('byteOffset',0) + a.get('byteOffset',0)
        return np.frombuffer(blob,dtype,count=width*a['count'],offset=offset).reshape(-1,width)

    points, colors, triangles = [], [], []
    def collect(node, origin):
        origin = origin + node.get('translation',[0,0,0])
        if 'mesh' in node:
            part = gltf['meshes'][node['mesh']]['primitives'][0]
            attrs = part['attributes']
            triangles.append(array(part['indices']).ravel().astype(int) + sum(map(len,points)))
            points.append(array(attrs['POSITION']) + origin)
            colors.append(array(attrs['COLOR_0'])[:,:3])
        for child in node.get('children',[]):
            collect(gltf['nodes'][child],origin)

    head = next(n for n in gltf['nodes'] if n.get('name')=='HeadJoint')
    for child in head['children']:
        collect(gltf['nodes'][child], np.zeros(3))
    # Z-up, facing -Y to Y-up, facing +Z. Keep the chin at the neck pivot.
    pos = np.vstack(points)[:,[0,2,1]] * [.54,.54,-.54]
    indices = np.concatenate(triangles)
    assert len(pos)<65536 and indices.max()<len(pos)
    return dict(points=pos.astype('f'),colors=np.vstack(colors),indices=indices.astype('<u2'))

for name in ['poppy','kai','mint']:
    data=portrait(Path(sys.argv[1])/(name+'-manga.glb'))
    np.savez_compressed(Path(__file__).with_name(name+'.npz'),**data)
