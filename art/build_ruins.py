# 风过旧石门 | Blender 5.2 的原型石作和破损构件。
# 输入用场景米制坐标 (x,y,z)，写入 Blender 时换为 (x,-z,y)。
# 在独立进程中执行，保留命名构件以便手工编辑，网页负责最终着色。
import bpy
import math
import random
import os
from mathutils import Vector, Matrix
from itertools import combinations
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'models'
FILE = ROOT / 'art' / 'Windward.blend'
OUT.mkdir(parents=True, exist_ok=True)
scene = bpy.context.scene

# 防止误操作其他工程或仍含有用户工作内容的未保存窗口。
if bpy.data.filepath and Path(bpy.data.filepath).resolve() != FILE:
    raise RuntimeError('请从新建的独立实例运行')
if bpy.data.filepath:
    scene=bpy.data.scenes['Windward_Production']
    bpy.context.window.scene=scene
if not bpy.data.filepath and not bpy.app.background and scene.name != 'Windward_Production':
    raise RuntimeError('MCP 只允许在专用实例中运行')
if not bpy.data.filepath and set(bpy.data.objects.keys()) - {'Camera', 'Cube', 'Light'}:
    raise RuntimeError('当前未保存工程中有额外对象，请切换到本任务实例')
scene.name = 'Windward_Production'
scene.render.fps = 30
bpy.context.preferences.filepaths.save_version = 0
for old in list(bpy.data.objects):
    if not bpy.data.filepath or old.get('windward_stone'):
        bpy.data.objects.remove(old, do_unlink=True)
for data in list(bpy.data.meshes):
    if not data.users:
        bpy.data.meshes.remove(data)


def collection(name):
    """管理遗迹、刻纹和复用的小型石材。"""
    group = bpy.data.collections.get(name)
    if not group:
        group = bpy.data.collections.new(name)
        scene.collection.children.link(group)
    group.hide_viewport = False
    group.hide_render = False
    return group


GATE = collection('01 | Half-sun gate')
DETAIL = collection('02 | Carved relief')
KIT = collection('03 | Stone samples')
rng = random.Random(635021)


def material(name, tint):
    """Blender 视窗预览色。WebGL 另用顶点色调制受光面和裂面。"""
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.diffuse_color = (*tint, 1.0)
    mat.roughness = 1.0
    return mat


clay = material('Limestone', (.64, .59, .46))
dark = material('Recess', (.26, .26, .21))
rim = material('Incised rim', (.83, .74, .47))


def xyz(v):
    """右手系旋转，导出 GLTF 以后重新得到场景坐标。"""
    return (v[0], -v[2], v[1])


def mesh(name, verts, faces, center, group, mat=clay, spread=.056, base=1.0, kind='stone'):
    """保留平面法向及逐面的色差，避免三角面随机碎闪。"""
    data = bpy.data.meshes.new(name)
    data.from_pydata([xyz(v) for v in verts], [], faces)
    data.validate()
    data.update()
    obj = bpy.data.objects.new(name, data)
    obj.location = xyz(center)
    group.objects.link(obj)
    obj['windward_stone'] = True
    obj['surface'] = kind
    data.materials.append(mat)
    color = data.color_attributes.new('Wash', 'FLOAT_COLOR', 'CORNER')
    for poly in data.polygons:
        # 破损倒角稍亮，增加很窄的石灰色边。
        t = (.91+rng.uniform(-spread, spread)+(.045 if max(map(abs, poly.normal)) < .96 else 0)) * base
        warmth = rng.uniform(-.018,.018)
        for index in poly.loop_indices:
            color.data[index].color = (min(1, t+warmth), min(1, t), min(1, t-warmth), 1)
    return obj


def solid(planes):
    """多平面求交，得到可由切割方向直接设计、边缘共顶点的凸块。"""
    planes = [(Vector(n).normalized(), d/Vector(n).length) for n, d in planes]
    vertices, polygons = [], []
    for a, b, c in combinations(planes, 3):
        m = Matrix((a[0], b[0], c[0]))
        if abs(m.determinant()) < .0001:
            continue
        v = m.inverted() @ Vector((a[1], b[1], c[1]))
        if any(n.dot(v) > d+.00002 for n, d in planes):
            continue
        if all((u-v).length > .0001 for u in vertices):
            vertices.append(v)
    for n, d in planes:
        face = [i for i, v in enumerate(vertices) if abs(n.dot(v)-d) < .00004]
        if len(face) < 3:
            continue
        mid = sum((vertices[i] for i in face), Vector((0,0,0))) / len(face)
        e = (vertices[face[0]]-mid).normalized()
        f = n.cross(e)
        face.sort(key=lambda i: math.atan2(f.dot(vertices[i]-mid), e.dot(vertices[i]-mid)))
        polygons.append(face)
    return vertices, polygons


def block(name, center, size, bevel=.06, wear=.12, turn=(0,0,0), cuts=(), slant=0, tint=1, group=GATE):
    """将不等宽倒角、个别缺角和倾斜断面分成三种尺度处理。"""
    half = [v/2 for v in size]
    planes = []
    for axis in range(3):
        for sign in (-1, 1):
            n = [0,0,0]
            n[axis] = sign
            if axis == 1 and sign == 1:
                n[0] = slant
            planes.append((n, half[axis]))
    # 每条边的崩落幅度不同，竖直的石棱比水平灰缝宽。
    for i, j in combinations(range(3), 2):
        for a in (-1, 1):
            for b in (-1, 1):
                n = [0,0,0]
                n[i] = a * rng.uniform(.66, 1.45)
                n[j] = b
                n[3-i-j] = rng.uniform(-.32,.32)*bevel/half[3-i-j]
                amount = bevel * rng.uniform(.54,1.6) * (1.52 if (i,j)==(0,2) else 1)
                planes.append((n, abs(n[i])*half[i]+half[j]-amount))
    for a in (-1, 1):
        for b in (-1, 1):
            for c in (-1, 1):
                if rng.random() < .57:
                    n = (a*rng.uniform(.44,1.35), b, c*rng.uniform(.6,1.4))
                    planes.append((n, sum(abs(m)*h for m,h in zip(n,half)) - wear*rng.uniform(.55,1.92)))
    planes.extend(cuts)
    verts, faces = solid(planes)
    obj = mesh(name,verts,faces,center,group,base=tint)
    obj.rotation_euler = (turn[0], -turn[2], turn[1])
    return obj


# 石门主轮廓：宽脚向上收束，异形横梁在开口上方折断。
block('West | root',(-1.88,-.09,0),(2.04,1.14,1.96),.102,.245,(0,.024,0))
block('West | torus',(-1.875,.548,.02),(1.72,.212,1.67),.038,.091,(0,.012,0))
block('West | lower',(-1.872,1.07,.0),(1.39,.878,1.41),.054,.156,(0,-.023,.014))
block('West | monolith',(-1.925,2.50,.0),(1.31,2.03,1.32),.091,.173,(0,0,.031),
      [((-.65,-.27,1),1.07),((.8,.17,-1),1.14)])
block('West | neck',(-1.969,3.585,.0),(1.53,.185,1.5),.036,.078,(0,.012,-.008))
block('West | crown',(-1.95,3.814,0),(1.76,.32,1.62),.05,.12,(0,.014,-.01))
block('Lintel | last span',(-1.005,4.287,-.018),(3.96,.70,1.63),.071,.182,(.007,.012,-.029),
      [((1,-1.16,.27),1.47),((1,.45,-.38),1.693),((1,-.22,.93),2.082),((-.51,.84,.71),1.636)])
block('Lintel | lifted ridge',(-1.533,4.695,-.044),(2.85,.19,1.43),.041,.115,(-.016,.01,-.03),
      [((1,.14,.5),1.28),((-.47,0,-1),1.19)])
# 断柱的断口向门洞低垂，右侧的残墙逐级退入坡面。
block('East | buried foot',(1.882,-.043,.006),(2.01,1.26,1.97),.096,.2,(.024,-.04,-.04))
block('East | ring',(1.9,.66,.018),(1.71,.23,1.65),.042,.112,(.021,-.042,-.038))
block('East | lower',(1.93,1.171,.04),(1.385,.833,1.385),.058,.144,(.025,-.039,-.044))
block('East | break',(1.97,2.115,.047),(1.319,1.13,1.326),.068,.127,(.023,-.057,-.055),
      [((-.9,1,.11),.411),((.24,.97,.66),.585),((.75,.52,-.78),.819),((-.4,1,-.36),.349)])
block('Wing | end stone',(-3.47,-.186,-.245),(1.38,1.49,1.29),.11,.29,(.028,.128,.107))
block('Wing | fallen flake',(-4.21,-.44,.49),(.81,.78,1.03),.083,.188,(.29,.2,.34))
block('Wing | east return',(3.62,-.19,-.32),(1.89,1.83,1.54),.089,.21,(-.006,.079,-.09))
block('Wing | hinge',(3.43,.89,-.31),(1.49,.535,1.405),.089,.21,(-.009,.058,-.128),
      [((1,1,.21),.439)])
block('Wing | lost course',(5.13,-.579,-.71),(1.6,1.314,1.44),.115,.31,(-.045,.104,-.113))
block('Wing | loose keystone',(3.267,-.165,1.18),(1.34,1.38,1.31),.118,.32,(.272,-.375,-.31),
      [((1,1,.44),.8)])
block('Wing | sunken spear',(4.702,-.67,1.055),(.976,1.05,1.33),.124,.28,(-.154,.181,.413))


def carving(name, path, width, depth, mat):
    """断开的弧和雨线组成原创的日轮石刻，薄条与柱面同倾角。"""
    verts, faces = [], []
    for i,(x,y) in enumerate(path):
        p = Vector(path[max(i-1,0)])
        q = Vector(path[min(i+1,len(path)-1)])
        t = (q-p).normalized()
        for sign in [-1,1]:
            verts.append((x-t[1]*width*sign,y+t[0]*width*sign,depth))
        if i:
            faces.append((2*i-2,2*i,2*i+1,2*i-1))
    obj=mesh(name,verts,faces,(-1.925,2.50,.662),DETAIL,mat,0,1,'carving')
    obj.rotation_euler=(0,-.031,0)


for i, (lo, hi, rad) in enumerate([(-1.16,4.26,.36),(.12,3.03,.224)]):
    arc=[(math.cos(t)*rad,math.sin(t)*rad+.24) for t in [lo+(hi-lo)*j/26 for j in range(27)]]
    carving('Solar arc %02d'%i,arc,.035,0,dark)
    carving('Arc light %02d'%i,[(x,y-.028) for x,y in arc],.009,.002,rim)
for i, pts in enumerate([[(-.14,.22),(-.14,-.42),(-.30,-.59)],[(0,.29),(0,-.72)],[(.14,.22),(.14,-.42),(.30,-.59)]]):
    carving('Rain %02d'%i,pts,.026,0,dark)
    carving('Line light %02d'%i,[(x+.024,y) for x,y in pts],.008,.002,rim)


def slab(i):
    """平铺石使用不规则多边形及收口的上沿，保留能落脚的平面。"""
    verts, faces = [], []
    contour=[]
    for a,b in [(1,1),(-1,1),(-1,-1),(1,-1)]:
        k,l = rng.uniform(.066,.275),rng.uniform(.042,.25)
        pts = [(a*(.5-k),b*.5), (a*.5,b*(.5-l))]
        contour.extend(pts if a*b < 0 else reversed(pts))
    for h, scale in [(-.58,.90),(.245,1),(.5,.89)]:
        for x,z in contour:
            verts.append((x*scale+rng.uniform(-.017,.017),h,z*scale+rng.uniform(-.018,.018)))
    faces.append(list(range(8)))
    for j in range(2):
        for k in range(8):
            a, b = 8*j+k,8*j+(k+1)%8
            faces.extend([(a,b+8,b),(a,a+8,b+8)])
    faces.append(list(reversed(range(16,24))))
    mesh('Path_%02d'%i,verts,faces,(i*1.5,0,6),KIT,spread=.029,kind='slab')


for i in range(7):
    slab(i)
for i in range(9):
    planes=[]
    # 风蚀棱角石，以倾斜岩层取代正二十面体的均匀切面。
    for y,n in [(-.99,3),(-.22,6),(.51,4),(.96,2)]:
        off=rng.uniform(0,math.pi*2)
        for k in range(n):
            angle=off+math.tau*(k+rng.uniform(-.18,.18))/n
            r=math.sqrt(1-y*y)
            planes.append(((math.sin(angle)*r,y,math.cos(angle)*r),rng.uniform(.316,.51)))
    v,f=solid(planes)
    for k in range(3):
        low=min(p[k] for p in v)
        high=max(p[k] for p in v)
        for p in v:
            p[k]=(p[k]-low)/(high-low)-.5
    mesh('Shale_%02d'%i,v,f,(i*1.5,0,8),KIT,spread=.079,kind='rock')


def chip(target, location, dims, tilt):
    """用有棱的楔形体凿掉石边。切削只发生在独立工程中的命名石块上。"""
    stone=GATE.objects[target]
    cutter=block('Chisel',location,dims,.014,.035,tilt,group=DETAIL)
    bpy.context.view_layer.update()
    bpy.context.view_layer.objects.active=stone
    mod=stone.modifiers.new('Edge loss','BOOLEAN')
    mod.object=cutter
    mod.operation='DIFFERENCE'
    mod.solver='EXACT'
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.data.objects.remove(cutter,do_unlink=True)


# 断面的缺块跨过水平切线，先打破过于完整的矩形剪影。
chip('Lintel | last span',(.847,4.27,-.195),(.864,1.31,.196),(.34,-.49,.355))
chip('Lintel | last span',(-.51,3.93,.762),(.356,.33,.46),(.23,.18,.55))
chip('Lintel | last span',(-2.21,4.592,.824),(.46,.243,.35),(.297,.42,.15))
chip('Lintel | lifted ridge',(-.834,4.69,.687),(.248,.513,.343),(-.166,-.41,.635))
chip('Lintel | lifted ridge',(-1.542,4.802,-.757),(.39,.321,.45),(.24,.62,-.34))
chip('East | break',(1.97,2.61,-.19),(.249,.61,1.58),(.28,-.3,.365))
chip('East | lower',(2.505,1.59,.653),(.44,.372,.493),(.375,.621,-.28))
chip('West | root',(-2.438,.463,.894),(.38,.376,.564),(.41,-.27,.49))
chip('West | monolith',(-1.303,1.851,.662),(.269,.447,.323),(.451,.49,-.23))
chip('Wing | end stone',(-3.79,.588,.195),(.439,.371,.478),(.51,-.35,.21))
chip('Wing | loose keystone',(3.61,-.275,1.868),(.398,.45,.393),(.63,-.56,.45))


def fissure(name, owner, path, half, width, top=False):
    """沿石面凿刻逐渐变细的裂纹和小小的受光翻边。"""
    source=GATE.objects[owner]
    verts, faces=[],[]
    for i,(x,y) in enumerate(path):
        a=Vector(path[max(0,i-1)])
        b=Vector(path[min(i+1,len(path)-1)])
        u=(b-a).normalized()
        w=width*(.85+.16*math.cos(i*1.83))*(1-i/len(path))**.57
        for sign in [-1,1,1.54]:
            px,py=x+w*sign*u.y,y-w*sign*u.x
            h=half+.0021+(.001 if sign>1 else 0)
            verts.append((px,h,py) if top else (px,py,h))
        if i:
            k=i*3
            faces.append((k-3,k-2,k+1,k))
    edge=[tuple(v+1 for v in poly) for poly in faces]
    for label,polys,mat in [(' | fissure',faces,dark),(' | chipped rim',edge,rim)]:
        obj=mesh(name+label,verts,polys,(0,0,0),DETAIL,mat,0,1,'crack')
        obj.matrix_world=source.matrix_world


fissure('Top fault','Lintel | lifted ridge',[(.702,.557),(.694,.489),(.732,.433),(.746,.372),(.581,.192),(.625,.106),(.452,.04),(.393,-.128),(.411,-.272),(.453,-.34),(.385,-.49),(.398,-.619)],.095,.019,True)
fissure('Top branch','Lintel | lifted ridge',[(.59,.202),(.46,.195),(.32,.268),(.138,.214),(.055,.23)],.095,.011,True)
fissure('Under beam','Lintel | last span',[(.506,-.132),(.418,.016),(.442,.115),(.314,.245)],.815,.021)
fissure('Main seam','West | monolith',[(.522,-.464),(.367,-.319),(.426,-.266),(.364,-.147),(.391,-.061)],.66,.019)
fissure('Upper seam','West | monolith',[(-.35,.89),(-.36,.821),(-.19,.705),(-.23,.61)],.66,.016)
fissure('Lost course','East | lower',[(.357,.332),(.309,.203),(.072,.051),(.122,-.041),(-.022,-.219)],.6925,.026)
fissure('Wall seam','Wing | end stone',[(-.229,.308),(-.064,.091),(-.124,-.11),(-.023,-.223)],.745,.016,True)


def export(groups, name):
    """仅输出所选集合，保留模型的子件名、材质和顶点色。"""
    bpy.ops.object.select_all(action='DESELECT')
    for group in groups:
        for obj in group.objects:
            obj.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(OUT/name),export_format='GLB',use_selection=True,
        export_yup=True,export_extras=True,export_all_vertex_colors=True,
        export_vertex_color='ACTIVE',export_animations=False,export_cameras=False,export_lights=False)


export([GATE,DETAIL],'gate.glb')
export([KIT],'stones.glb')
bpy.ops.object.select_all(action='DESELECT')
KIT.hide_viewport=True
KIT.hide_render=True
# 提供一个适合观察造型的默认视口角度。
for area in bpy.context.screen.areas if bpy.context.screen else []:
    if area.type=='VIEW_3D':
        view=area.spaces.active
        view.overlay.show_overlays=False
        view.shading.color_type='MATERIAL'
        view.shading.show_cavity=True
        view.shading.cavity_type='BOTH'
        view.region_3d.view_rotation=Vector((.41,1,-.82)).to_track_quat('-Z','Y')
        view.region_3d.view_location=(.6,0,1.91)
        view.region_3d.view_distance=13.3
        view.region_3d.view_perspective='ORTHO'
bpy.ops.wm.save_as_mainfile(filepath=str(FILE))
print('Windward sculpt:',len(GATE.objects),'parts,',len(KIT.objects),'samples',str(FILE))
