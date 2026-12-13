# 《风过旧石门》旅人造型和动画，坐标约定与遗迹生成脚本相同。
# 在已经保存的 Windward.blend 中建立单独的角色场景，重复执行只更新旅人。
import bpy
import math
import random
import os
from mathutils import Vector, Quaternion
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FILE = ROOT / 'art' / 'Windward.blend'
OUT = ROOT / 'public' / 'models' / 'traveler.glb'
if not bpy.data.filepath or Path(bpy.data.filepath).resolve() != FILE or 'Windward_Production' not in bpy.data.scenes:
    raise RuntimeError('此脚本必须在 Windward.blend 工程中使用')
world = bpy.data.scenes['Windward_Production']
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.data.scenes.get('02 | Wayfarer') or bpy.data.scenes.new('02 | Wayfarer')
bpy.context.window.scene = scene
scene.render.fps = 30
if bpy.context.object and bpy.context.object.mode != 'OBJECT':
    bpy.ops.object.mode_set(mode='OBJECT')
for obj in list(scene.objects):
    if obj.get('windward_actor'):
        bpy.data.objects.remove(obj,do_unlink=True)
for action in list(bpy.data.actions):
    if action.get('wayfarer_action'):
        bpy.data.actions.remove(action)
for old in list(bpy.data.meshes)+list(bpy.data.armatures):
    if old.users == 0:
        (bpy.data.meshes if isinstance(old,bpy.types.Mesh) else bpy.data.armatures).remove(old)
rng = random.Random(66191)
pi, tau, sin, cos = math.pi, math.tau, math.sin, math.cos


def xyz(point):
    """角色正面朝世界 -Z，换算为 Blender +Y。"""
    return Vector((point[0],-point[2],point[1]))


# 血色、亚麻布、赤陶染料与旧皮革的原色，明暗留给浏览器的卡通着色器。
SKIN, BLUSH, LIP = 0xffca91, 0xf59a6f, 0x9d513e
HAIR, RUSSET, DARK, HONEY = 0x57342c, 0x774332, 0x36252a, 0x9a5635
EYE, IRIS = 0x242432, 0x416c68
LINEN, CREAM, SEAM = 0xffedbc, 0xfff7df, 0xd4ad6c
NAVY, SLATE = 0x294156, 0x39556b
BOOT, LEATHER, FLAP, SOLE = 0x61372d, 0x925232, 0xb76b3b, 0x39272a
CAPE, FIRE, HEM, INNER = 0xce3923, 0xf05028, 0xffbc49, 0x912533
BRASS, JADE = 0xffce5a, 0x3bb6a0

# 关节端点以米为单位。每个关节均有真实的头、尾和父子关系。
joints = {
    'Root':((0,.783,0),(0,.928,0),None),
    'Chest':((0,.816,0),(0,1.273,0),'Root'),
    'Head':((0,1.292,0),(0,1.641,0),'Chest'),
    'Locks':((0,1.556,.042),(0,1.601,.24),'Head'),
    'Cape':((0,1.196,.183),(0,1.002,.271),'Chest'),
    'Hem':((0,1.002,.271),(0,.677,.382),'Cape')
}
for tag,s in [('L',-1),('R',1)]:
    joints.update({
        'Thigh_'+tag:((s*.109,.793,0),(s*.112,.447,-.011),'Root'),
        'Shin_'+tag:((s*.112,.447,-.011),(s*.117,.115,.0),'Thigh_'+tag),
        'Foot_'+tag:((s*.117,.115,.0),(s*.117,.065,-.147),'Shin_'+tag),
        'Arm_'+tag:((s*.19,1.218,0),(s*.264,.974,.007),'Chest'),
        'Sleeve_'+tag:((s*.264,.974,.007),(s*.279,.774,-.036),'Arm_'+tag),
        'Hand_'+tag:((s*.279,.774,-.036),(s*.279,.706,-.045),'Sleeve_'+tag)
    })
rigdata = bpy.data.armatures.new('Wayfarer bones')
rig = bpy.data.objects.new('Wayfarer',rigdata)
rig['windward_actor']=True
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active=rig
rig.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
for name,(start,end,parent) in joints.items():
    bone=rigdata.edit_bones.new(name)
    bone.head=xyz(start)
    bone.tail=xyz(end)
    if parent:
        bone.parent=rigdata.edit_bones[parent]
bpy.ops.object.mode_set(mode='OBJECT')
rig.show_in_front=True
rigdata.display_type='STICK'


class Piece:
    """保留不同服装部位的网格和骨骼权重，按面写入纯色画稿。"""
    def __init__(self,name):
        self.name=name
        self.vert=[]
        self.weights=[]
        self.faces=[]
        self.colors=[]

    def point(self,p,bone):
        """点可以绑定单一关节，也可以绑定按比例混合的多个关节。"""
        self.vert.append(xyz(p))
        self.weights.append({bone:1} if isinstance(bone,str) else bone)
        return len(self.vert)-1

    def face(self,points,color):
        self.faces.append(points)
        self.colors.append(color)

    def profile(self,bone,rows,color,n=16,power=1):
        """轮廓为一系列水平截面，可通过超椭圆指数控制衣褶与箱包的圆角。"""
        rings=[]
        for k,(x,y,z,w,d) in enumerate(rows):
            row=[]
            for i in range(n):
                a=tau*i/n
                dx=math.copysign(abs(sin(a))**power,sin(a))
                dz=math.copysign(abs(cos(a))**power,cos(a))
                row.append(self.point((x+w*dx,y,z-d*dz),bone[k] if isinstance(bone,list) else bone))
            rings.append(row)
        self.face(rings[0],color[0] if isinstance(color,list) else color)
        for k,(a,b) in enumerate(zip(rings,rings[1:])):
            for i in range(n):
                j=(i+1)%n
                self.face((a[i],b[i],b[j],a[j]),color[k] if isinstance(color,list) else color)
        self.face(list(reversed(rings[-1])),color[-1] if isinstance(color,list) else color)

    def ball(self,bone,center,scale,color,n=12,rows=9):
        """带连续法线的小体积，例如脸颊、手套或扣件。"""
        x,y,z=center
        w,h,d=scale
        ring=[]
        for j in range(rows+1):
            a=(j/rows-.5)*pi*.993
            ring.append((x,y+h*sin(a),z,w*cos(a),d*cos(a)))
        self.profile(bone,ring,color,n)

    def strand(self,bone,points,radii,color,squash=.72,n=7):
        """沿指定中心线扫出衣物滚边、皮带或逐渐收尖的发束。"""
        rings=[]
        for k,(point,r) in enumerate(zip(points,radii)):
            t=(Vector(points[min(k+1,len(points)-1)])-Vector(points[max(0,k-1)])).normalized()
            right=t.cross(Vector((0,0,1)))
            if right.length<.05:
                right=t.cross(Vector((0,1,0)))
            right.normalize()
            side=t.cross(right).normalized()
            rings.append([self.point(Vector(point)+right*(cos(tau*j/n)*r)+side*(sin(tau*j/n)*r*squash),bone) for j in range(n)])
        self.face(list(reversed(rings[0])),color)
        for a,b in zip(rings,rings[1:]):
            for j in range(n):
                self.face((a[j-1],a[j],b[j],b[j-1]),color)
        self.face(rings[-1],color)

    def finish(self):
        """将面色、顶点组与蒙皮修改器写入当前角色场景。"""
        data=bpy.data.meshes.new(self.name)
        data.from_pydata(self.vert,[],self.faces)
        data.update()
        paint=data.color_attributes.new('Dyestuff','FLOAT_COLOR','CORNER')
        for face,c in zip(data.polygons,self.colors):
            face.use_smooth=True
            col=((c>>16)/255,((c>>8)&255)/255,(c&255)/255,1)
            for k in face.loop_indices:
                paint.data[k].color_srgb=col
        obj=bpy.data.objects.new(self.name,data)
        scene.collection.objects.link(obj)
        obj['windward_actor']=True
        palette=bpy.data.materials.get('Travel cloth') or bpy.data.materials.new('Travel cloth')
        data.materials.append(palette)
        for name in joints:
            if any(name in w for w in self.weights):
                group=obj.vertex_groups.new(name=name)
                for i,w in enumerate(self.weights):
                    if w.get(name,0)>0:
                        group.add([i],w[name],'REPLACE')
        mod=obj.modifiers.new('Wayfarer rig','ARMATURE')
        mod.object=rig
        obj.parent=rig
        return obj


# 约五头身，四肢适度加粗以利高机位下的可读性。
clothes=Piece('01 - Linen tunic')
clothes.profile('Root',[(0,.677,0,.134,.111),(0,.735,0,.207,.148),(0,.834,0,.188,.137)],NAVY,16)
clothes.profile('Chest',[(0,.758,0,.226,.155),(0,.786,0,.23,.16),(0,.799,0,.223,.162),
    (0,.907,0,.184,.143),(0,1.068,.002,.178,.14),(0,1.206,0,.221,.152),
    (0,1.261,0,.191,.127),(0,1.294,0,.102,.094)],[SEAM,LINEN,CREAM,LINEN,CREAM,LINEN,LINEN],18)
clothes.profile('Chest',[(0,.869,0,.191,.152),(0,.882,0,.197,.157),(0,.922,0,.195,.153),
    (0,.933,0,.189,.15)],[LEATHER,BOOT,LEATHER],18)
clothes.ball('Chest',(0,.905,-.154),(.046,.033,.01),BRASS)
clothes.ball('Chest',(0,.905,-.164),(.026,.018,.007),LEATHER)
clothes.profile('Chest',[(0,1.233,0,.086,.072),(0,1.401,0,.084,.075)],SKIN,12)

limbs=Piece('02 - Sleeves and boots')
for tag,s in [('L',-1),('R',1)]:
    thigh,shin,foot='Thigh_'+tag,'Shin_'+tag,'Foot_'+tag
    arm,sleeve,hand='Arm_'+tag,'Sleeve_'+tag,'Hand_'+tag
    x=s*.112
    limbs.profile(thigh,[(x,.431,-.011,.068,.067),(x,.48,-.007,.083,.086),
        (x,.545,.003,.104,.104),(x,.69,0,.106,.114),(x,.793,0,.09,.101)],[SLATE,NAVY,NAVY,NAVY],14)
    limbs.ball(thigh,(x,.45,-.009),(.076,.076,.08),NAVY)
    limbs.profile(shin,[(x,.265,0,.065,.069),(x,.367,-.005,.072,.078),(x,.458,-.011,.072,.073)],LINEN,13)
    limbs.profile(shin,[(x,.083,0,.068,.071),(x,.14,.0,.071,.079),(x,.251,0,.078,.075),
        (x,.302,0,.092,.093),(x,.34,0,.087,.091),(x,.355,0,.092,.094)],[BOOT,BOOT,BOOT,LEATHER,SEAM],13)
    limbs.profile(foot,[(x,.012,-.048,.077,.132),(x,.034,-.052,.085,.142),(x,.059,-.057,.086,.143),
        (x,.097,-.056,.085,.132),(x,.127,-.021,.068,.099),(x,.161,-.003,.067,.074)],
        [SOLE,SOLE,BOOT,LEATHER,BOOT],16,.78)
    limbs.profile(shin,[(x,.17,0,.078,.082),(x,.19,0,.08,.081)],LEATHER)
    limbs.ball(shin,(x+.078*s,.182,-.03),(.014,.017,.015),BRASS,8,6)
    limbs.profile(arm,[(s*.262,.952,.006,.077,.076),(s*.254,1.028,.016,.083,.088),
        (s*.234,1.074,.002,.087,.09),(s*.204,1.158,0,.087,.083),(s*.189,1.224,.0,.063,.065),
        (s*.184,1.237,.0,.04,.047)],[LINEN,LINEN,CREAM,CREAM,LINEN],14)
    limbs.ball(arm,(s*.264,.974,.004),(.078,.077,.081),LINEN)
    limbs.profile(sleeve,[(s*.278,.81,-.029,.054,.06),(s*.279,.85,-.021,.071,.071),
        (s*.277,.893,-.011,.082,.085),(s*.264,.937,.002,.075,.083),(s*.264,.985,.007,.071,.073)],LINEN)
    limbs.profile(sleeve,[(s*.28,.755,-.036,.054,.057),(s*.28,.782,-.032,.058,.063),
        (s*.276,.856,-.018,.069,.072),(s*.274,.87,-.015,.071,.076)],[LEATHER,BOOT,LEATHER])
    limbs.ball(hand,(s*.281,.721,-.05),(.054,.078,.061),SKIN)
    limbs.ball(hand,(s*.254,.743,-.097),(.027,.046,.025),SKIN,9,6)
clothes.finish()
limbs.finish()

# 脸颊向下略收尖。眼神、眉毛、鼻尖和耳朵在拉近镜头时能读出朝向。
face=Piece('03 - Face')
face.profile('Head',[(0,1.304,-.055,.034,.059),(0,1.336,-.034,.108,.115),(0,1.39,-.021,.151,.15),
    (0,1.451,-.012,.17,.164),(0,1.531,0,.178,.17),(0,1.611,0,.158,.148),
    (0,1.66,.003,.085,.078)],SKIN,24)
for s in [-1,1]:
    face.ball('Head',(s*.163,1.407,.001),(.043,.056,.036),SKIN)
    face.ball('Head',(s*.182,1.414,-.021),(.022,.03,.017),BLUSH,10,6)
    face.ball('Head',(s*.071,1.449,-.163),(.032,.044,.011),CREAM)
    face.ball('Head',(s*.069,1.449,-.171),(.021,.038,.009),EYE)
    face.ball('Head',(s*.069,1.441,-.178),(.015,.022,.005),IRIS)
    face.ball('Head',(s*.064,1.463,-.182),(.008,.008,.005),CREAM,8,5)
    face.strand('Head',[(s*.038,1.502,-.172),(s*.068,1.511,-.169),(s*.107,1.506,-.146)],[.004,.008,.003],DARK)
    face.ball('Head',(s*.109,1.399,-.137),(.025,.01,.003),BLUSH,10,6)
face.strand('Head',[(-.023,1.369,-.168),(.004,1.364,-.171),(.028,1.369,-.167)],[.0015,.003,.0015],LIP)
face.ball('Head',(0,1.41,-.171),(.013,.015,.014),SKIN)
face.finish()

hair=Piece('04 - Chestnut locks')
hair.ball('Head',(0,1.551,.029),(.204,.175,.191),HAIR,20,13)
hair.ball('Head',(0,1.463,.084),(.187,.142,.141),DARK,19,11)
# 交叠的侧发和被风掀起的小撮发梢。
for i in range(15):
    a=i*tau/15+.087
    front=max(0,cos(a))
    y=1.337+.19*front**2+rng.uniform(-.045,.04)
    t=a-.21
    p1=(sin(a)*.079,1.699,-cos(a)*.068+.024)
    p2=(sin(t)*.164,1.606,-cos(t)*.156+.013)
    p3=(sin(t-.05)*.178,1.54-.075*(1-front),-cos(t-.05)*.184+.024)
    p4=(sin(t-.2)*(.196+rng.uniform(-.031,.033)),y,-cos(t-.2)*.199+.041)
    col=[RUSSET,HAIR,HAIR,0x653929,0x70412c][i%5]
    hair.strand('Head',[p1,p2,p3,p4],[.056,.079,.056,.005],col,.86)
for s in [-1,1]:
    hair.strand('Head',[(s*.13,1.592,-.108),(s*.17,1.495,-.079),(s*.169,1.389,-.067)],[.055,.036,.003],HAIR)
hair.strand('Head',[(.032,1.661,-.11),(-.015,1.58,-.175),(-.094,1.482,-.174)],[.066,.052,.004],RUSSET)
hair.strand('Locks',[(-.026,1.682,.021),(.048,1.727,.033),(.125,1.757,.107),(.161,1.748,.143)],
    [.036,.03,.017,.003],RUSSET)
hair.strand('Locks',[(0,1.522,.143),(.014,1.443,.219),(.038,1.371,.279),(.088,1.362,.304)],
    [.082,.066,.046,.005],HAIR,.92)
hair.ball('Locks',(.013,1.459,.209),(.069,.032,.048),HEM)
hair.finish()

# 斜披肩与下摆以两段骨骼混合，边沿错开，跑动时形成清晰的红色剪影。
cape=Piece('05 - Vermilion mantle')
cape.profile('Chest',[(0,1.139,.014,.329,.204),(0,1.169,.014,.336,.213),(0,1.25,0,.262,.178),
    (0,1.288,0,.16,.122)], [INNER,CAPE,FIRE],22)
cape.profile('Chest',[(0,1.238,0,.147,.14),(0,1.284,.006,.17,.154),(0,1.339,.012,.15,.14),
    (0,1.351,0,.107,.111)],[CAPE,FIRE,CAPE],20)
cape.ball('Chest',(-.061,1.196,-.197),(.044,.044,.016),BRASS)
cape.ball('Chest',(-.061,1.196,-.219),(.023,.023,.009),JADE)
rings=[]
steps=[0,.08,.19,.33,.49,.62,.72,.79,.82,.86,.935,.969,1.]
for i,t in enumerate(steps):
    row=[]
    for j in range(25):
        x=(j-12)/12
        split=max(0,1-abs(x+.29)*9)*.125
        scallop=(.018*cos(x*9.6)+.021*sin(x*3.4)+split)*t*t
        pos=(x*(.256+.215*t)-.062*t*t,1.285-t*(.643-.11*abs(x)) +scallop,
            .139+.218*t+.058*t**3-.112*x*x+(.013+.024*t)*sin(x*10.12+t*.37))
        w=min(1,max(0,(t-.39)/.34))
        root=max(0.,1.-t*3.45)
        row.append(cape.point(pos,{'Chest':root,'Cape':1-w-root,'Hem':w}))
    rings.append(row)
for i,(a,b) in enumerate(zip(rings,rings[1:])):
    for j in range(24):
        tone=HEM if i in (8,10) else (INNER if i==11 else CAPE if j%7<5 else 0xdb3b24)
        cape.face((a[j],b[j],b[j+1],a[j+1]),tone)
cape.finish()

# 旅行皮囊、铜扣、侧袋和捆在顶部的亚麻卷。
bag=Piece('06 - Field pack')
bag.profile('Chest',[(.03,.91,.248,.115,.07),(.03,.936,.25,.148,.089),(.03,1.168,.25,.144,.087),
    (.03,1.193,.243,.131,.067)],[BOOT,LEATHER,FLAP],16,.48)
bag.profile('Chest',[(.03,1.029,.296,.126,.059),(.03,1.058,.29,.151,.068),(.03,1.168,.29,.147,.061),
    (.03,1.191,.253,.135,.056)],[BOOT,FLAP,LEATHER],16,.47)
bag.profile('Chest',[(.03,.999,.353,.024,.011),(.03,1.109,.349,.024,.013)],BOOT,10,.33)
bag.ball('Chest',(.03,1.047,.367),(.026,.026,.01),BRASS)
for s in [-1,1]:
    bag.strand('Chest',[(s*.15,1.133,.261),(s*.182,1.259,.02),(s*.133,1.247,-.123),
        (s*.122,1.103,-.114),(s*.18,1.025,.002)],[.025,.025,.018,.023,.025],LEATHER,.6)
    bag.ball('Chest',(.03+.145*s,1.008,.241),(.061,.084,.069),BOOT)
bag.strand('Chest',[(-.151,1.212,.271),(-.126,1.212,.278),(.19,1.212,.278),(.214,1.212,.271)],
    [.045,.061,.061,.045],SEAM,1,12)
for s in [-1,1]:
    bag.strand('Chest',[(.02+s*.099,1.212,.278),(.044+s*.099,1.212,.278)],[.066,.066],BOOT,1,12)
# 皮囊随上层披肩轻微抬起，皮带仍然固定在胸前。
for i,p in enumerate(bag.vert):
    if p.y<-.186:
        p.y-=.04
        bag.weights[i]={'Chest':.29,'Cape':.71}
bag.finish()


# 先在场景坐标中设计摆动，再按每根骨的静止方向转换为局部四元数。
rest={b.name:b.matrix_local.to_quaternion() for b in rigdata.bones}


def rotation(name,x=0,y=0,z=0):
    """输入为 Y 向上坐标下的轴向弧度。"""
    q=Quaternion((0,0,1),y) @ Quaternion((1,0,0),x) @ Quaternion((0,-1,0),z)
    return rest[name].inverted() @ q @ rest[name]


def foot_angles(forward,drop):
    """给定脚踝位置，解由大腿、小腿和脚掌构成的平面逆运动学。"""
    a,b=.3462,.3323
    d=min(a+b-.0001,max(.19,math.hypot(forward,drop)))
    direction=math.atan2(forward,drop)
    angle=math.acos(min(1,(a*a+d*d-b*b)/(2*a*d)))
    bend=math.acos(min(1,(a*a+b*b-d*d)/(2*a*b)))
    return direction+angle-.032,bend-pi+.065


def animate(name,frames):
    """每个动作保留独立可编辑的 Action，同时导出对应的 GLB 动画。"""
    action=bpy.data.actions.new(name)
    action.use_fake_user=True
    action['wayfarer_action']=True
    rig.animation_data_create()
    rig.animation_data.action=action
    for f in range(frames+1):
        t=f/frames
        phase=t*tau
        walk=name=='Walk'
        run=name=='Run'
        jump=name=='Jump'
        pose={joint:(0.,0.,0.) for joint in joints}
        motion=Vector((0,0,0))
        if walk or run:
            # 足底在支撑相匀速后移，在腾空相加快前摆；奔跑的支撑相更短。
            stance=.326 if run else .502
            amplitude=.346 if run else .302
            bounce=cos(2*phase)
            bob=(-.042+.065*cos(2*phase+1.19)) if run else (-.052-.035*bounce)
            motion=Vector((.027*sin(phase),bob,0))
            pose['Chest']=(-.29 if run else -.096,.178*cos(phase),.028*sin(phase))
            pose['Head']=(.206 if run else .07,-.159*cos(phase),-.033*sin(phase))
            pose['Locks']=(.16*bounce,0,.063*sin(phase))
            pose['Cape']=(-.32 if run else -.169,.089*sin(phase),.055*cos(phase))
            pose['Hem']=((-.49 if run else -.21)+.104*sin(phase*2),.072*cos(phase),.061*sin(phase))
            for tag,k in [('L',0),('R',.5)]:
                q=(t+k)%1.
                swing=max(0,(q-stance)/(1-stance))
                if q<stance:
                    forward=amplitude*(1-2*q/stance)
                    lift=0
                else:
                    forward=-amplitude*cos(pi*swing)
                    lift=(.293 if run else .143)*sin(pi*swing)**1.38
                thigh,knee=foot_angles(forward,.678+bob-lift)
                roll=-(.68 if run else .41)*sin(pi*swing)**2
                pose['Thigh_'+tag]=(thigh,0,0)
                pose['Shin_'+tag]=(knee,0,0)
                pose['Foot_'+tag]=(-thigh-knee+roll,0,0)
                pose['Arm_'+tag]=(-(.87 if run else .52)*cos(q*tau)-(.32 if run else .08),0,(-1 if tag=='L' else 1)*.068)
                pose['Sleeve_'+tag]=((1.13 if run else .36)+.143*sin(q*tau),0,0)
        elif jump:
            flight=sin(pi*t)
            tuck=flight**1.45
            motion=Vector((0,-.022-.05*(1-flight),0))
            pose['Chest']=(-.11-.18*tuck,0,.026*flight)
            pose['Head']=(.18+.116*cos(pi*t),-.064*tuck,0)
            pose['Cape']=(-.152-.18*flight,0,0)
            pose['Hem']=(-.23-.46*flight-.13*sin(phase),.19*flight,0)
            pose['Locks']=(-.21*sin(phase),0,0)
            for tag,sign in [('L',-1),('R',1)]:
                pose['Thigh_'+tag]=(.41+tuck*(.29+sign*.69),0,sign*.07*tuck)
                pose['Shin_'+tag]=(-.82-.49*tuck,0,0)
                pose['Foot_'+tag]=(.41-.28*tuck,0,0)
                pose['Arm_'+tag]=(-.2-sign*.71*flight,0,sign*.94*flight)
                pose['Sleeve_'+tag]=(.49+.21*flight,0,0)
        else:
            # 安静呼吸，中段稍稍抬头侧望，始末首尾相接。
            look=max(0,-cos(phase))**2.5
            motion=Vector((.017*sin(phase),-.014+.008*sin(phase*2),0))
            pose['Chest']=(-.028+.021*sin(phase*2),.042*sin(phase),.015*sin(phase))
            pose['Head']=(.053+.08*look,-.052*sin(phase)+.37*look,.034*look)
            pose['Locks']=(.069*sin(phase*2+.5),0,0)
            pose['Cape']=(-.116+.043*sin(phase*2),.061*sin(phase),.016*cos(phase))
            pose['Hem']=(-.049+.087*sin(phase*2-1),.087*sin(phase-.26),.057*cos(phase))
            for tag,s in [('L',-1),('R',1)]:
                a,b=foot_angles(s*.047,.678+motion.y)
                pose['Thigh_'+tag]=(a,0,s*.029)
                pose['Shin_'+tag]=(b,0,0)
                pose['Foot_'+tag]=(-a-b,s*.108,0)
                pose['Arm_'+tag]=(-.057+s*.043*cos(phase),0,s*.034)
                pose['Sleeve_'+tag]=(.166+.037*sin(phase*2),0,0)
        root=rig.pose.bones['Root']
        root.location=rest['Root'].inverted() @ xyz(motion)
        root.keyframe_insert(data_path='location',frame=f+1,group='Root')
        for key,angles in pose.items():
            bone=rig.pose.bones[key]
            bone.rotation_mode='QUATERNION'
            bone.rotation_quaternion=rotation(key,*angles)
            bone.keyframe_insert(data_path='rotation_quaternion',frame=f+1,group=key)
    return action


idle=animate('Idle',168)
animate('Walk',24)
animate('Run',18)
animate('Jump',21)
rig.animation_data.action=idle
scene.frame_start=1
scene.frame_end=169
scene.frame_set(1)
bpy.ops.object.select_all(action='DESELECT')
for obj in scene.objects:
    if obj.get('windward_actor'):
        obj.select_set(True)
bpy.context.view_layer.objects.active=rig
bpy.ops.export_scene.gltf(filepath=str(OUT),export_format='GLB',use_selection=True,
    export_yup=True,export_extras=True,export_all_vertex_colors=True,export_vertex_color='ACTIVE',
    export_skins=True,export_animations=True,export_animation_mode='ACTIONS',
    export_force_sampling=True,export_anim_single_armature=True,export_frame_range=False)
bpy.ops.object.select_all(action='DESELECT')
# 用顶点色查看衣服与配件，不需要安装外部节点插件。
for area in bpy.context.screen.areas if bpy.context.screen else []:
    if area.type=='VIEW_3D':
        view=area.spaces.active
        view.overlay.show_overlays=False
        view.shading.color_type='VERTEX'
        view.shading.show_cavity=False
        view.region_3d.view_rotation=Vector((-.68,-1,-.28)).to_track_quat('-Z','Y')
        view.region_3d.view_location=(0,0,.89)
        view.region_3d.view_distance=2.65
        view.region_3d.view_perspective='ORTHO'
bpy.ops.wm.save_as_mainfile(filepath=str(FILE))
print('Wayfarer:',len(rigdata.bones),'bones,',len(bpy.data.actions),'actions')
