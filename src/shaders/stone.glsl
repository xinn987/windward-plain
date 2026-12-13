// 石面用两个主明暗级和一层窄亮边。低处的冷绿色回光承接地表。
varying vec4 vPigment;
varying vec3 vPos,vNorm;
uniform sampler2D uMarkTexture;
uniform mat4 uMarkMatrix;
uniform float uMarkStrength;

// 仅在石料显著位于角色前方时显色。保留石面明暗、纹理和草叶的真实遮挡。
vec3 reveal(vec3 rock,vec3 p){
    if(uMarkStrength<=0.)return rock;
    float d=dot(p-uHero-vec3(0.,.86,0.),normalize(uEye-uLook));
    if(d<.83)return rock;
    vec2 uv=(uMarkMatrix*vec4(p,1.)).xy*.5+.5;
    if(any(greaterThan(abs(uv-.5),vec2(.49))))return rock;
    vec2 shape=texture2D(uMarkTexture,uv).rg;
    if(shape.r<.001)return rock;
    vec2 r=vec2(.0086,0.);
    float line=1.-.25*(texture2D(uMarkTexture,uv+r).r+texture2D(uMarkTexture,uv-r).r+
                       texture2D(uMarkTexture,uv+r.yx).r+texture2D(uMarkTexture,uv-r.yx).r);
    vec3 dye=mix(vec3(.155,.145,.158),vec3(.726,.205,.088),shape.g);
    vec3 wash=mix(rock,dye,.366);
    wash=mix(wash,vec3(.997,.91,.68),smoothstep(.021,.405,line)*.43);
    return mix(rock,wash,uMarkStrength*smoothstep(.83,1.45,d)*shape.r);
}

void main(){
    vec3 n=normalize(vNorm);
    vec3 p=vPos;
    float sun=skyLight(p);
    float occ=silhouette(p,n);
    float height=vPigment.y;
    float kind=vPigment.z;
    // 主要切面各有独立的二维投影，消除竖面大理石式的拉长条纹。
    vec2 q=abs(n.y)>.68?p.xz:(abs(n.x)>.73?p.zy:p.xy);
    q+=.077*ink(q*2.7).xy;
    vec4 patches=ink(q*1.67);
    vec4 paint=ink(q*vec2(6.3,9.)+patches.ba*1.52);
    float level=dot(n,uSun);
    float light=smoothstep(-.02,.09,level)*occ;
    float grade=smoothstep(.57,.64,level);
    float open=smoothstep(-.72,1.,n.y);
    float dry=smoothstep(.009,.56,height);
    vec3 stone=mix(vec3(.813,.738,.548),vec3(.996,.945,.766),.20+.80*grade);
    vec3 cool=mix(vec3(.149,.24,.276),vec3(.468,.597,.588),open);
    cool+=vec3(.031,.032,.026)*smoothstep(-.49,-.25,level);
    vec3 rock=mix(cool,stone,sun*light);
    rock+=vec3(.081,.061,.032)*sun*(1.-light)*open;
    float daub=smoothstep(.456,.501,.69*patches.g+.31*paint.r);
    float age=(daub-.43)*.056+.095*(patches.b-.5)+.052*(paint.g-.5);
    rock*=.33+.72*vPigment.x;
    rock+=age+vPigment.w;
    rock*=.79+.21*dry;
    // 弱化厚重的等色石面，迎光一侧染上坡地暖色。
    float rebound=smoothstep(-.4,.6,n.x-.27*n.z);
    rock+=vec3(.042,.03,.007)*(1.-light)*sun*rebound;
    // 灰缝中的苔色和稀疏地衣，依照朝向与水分成片积聚。
    float growth=.65*patches.a+.26*paint.g+.09*ink(q*19.).g;
    float damp=1.-smoothstep(.03,.64,height);
    float patina=smoothstep(.58,.72,growth+.14*damp)*.8;
    vec3 stain=mix(vec3(.204,.365,.245),vec3(.575,.662,.253),sun*light);
    if(kind<2.5){
      float lichen=smoothstep(.712,.75,growth+.061*damp+.025*n.y);
      rock=mix(rock,stain,patina*.55+lichen*.43);
      rock+=vec3(.031,.034,.01)*smoothstep(.65,.69,paint.b)*patina;
    }
    if(kind>.5 && kind<1.5){
       rock=mix(rock,meadow(p,n,sun,occ,0.,.54,0.),.17);
       rock+=vec3(.036,.039,.046)*sun;
    }
    if(kind>2.5 && kind<3.5)rock*=.61;
    if(kind>3.5 && kind<4.5)rock+=vec3(.139,.125,.087);
    // 裂隙的色相从石块环境色中取，避免描出死黑的硬折线。
    if(kind>4.5){
       float exposed=sun*smoothstep(.4,.93,abs(n.y));
       rock=mix(vec3(.21,.277,.268),vec3(.501,.443,.259),exposed)+paint.b*.058;
       if(kind>5.5)rock=mix(vec3(.47,.622,.578),vec3(1.,.963,.724),exposed);
    }
    gl_FragColor=vec4(aerial(reveal(rock,p)*footLight(p),p),1.);
}
