// 所有着色器共用的环境参数和世界空间噪声。颜色以最终画面的色值调配。
uniform float uTime, uZoom, uMapSize;
uniform vec3 uEye, uLook, uHero, uSun;
uniform sampler2D uNoise,uContact;
uniform vec4 uTrail[10];

vec4 ink(vec2 p) {
    vec2 v = floor(p);
    vec2 a = fract(p);
    return texture2D(uNoise,(v+a*a*(3.0-2.0*a)+.5)/256.);
}

vec4 groundMark(vec2 p){
    return texture2D(uContact,p/uMapSize+.5);
}

// 风头在坡面传播，第二段湍流给同一风区里的草簇留下局域差异。
vec3 breeze(vec2 p){
    vec2 flow=vec2(.897,-.442);
    vec2 t=vec2(dot(p,flow),dot(p,vec2(-flow.y,flow.x)));
    float gust=t.x-2.28*uTime;
    float slow=t.x-1.49*uTime;
    vec4 n=ink(vec2(gust*.37,t.y*.34+uTime*.036));
    float swell=sin(gust*1.23+sin(t.y*.83+.27*uTime)*1.18+1.32*n.y);
    float accent=sin(.83*slow+.43*sin(t.y*.68+n.x)+.94*n.z);
    float crest=smoothstep(.045,1.,swell)*(.39+.62*n.z);
    crest*=.50+.53*smoothstep(-.69,.72,accent);
    crest+=smoothstep(.4,1.,accent)*(.11+.16*n.x);
    // 较长的一阵沿坡越过石径，风头窄，风尾放缓。按空间相位弯成弧线。
    float d=mod(t.x+11.27-2.74*uTime+.83*sin(t.y*.61)+.77*n.x+15.,30.)-15.;
    float gustLine=(1.-smoothstep(.06,1.4,abs(d)))*(.63+.34*n.w);
    crest=min(1.35,crest*.79+gustLine*.88);
    return vec3(crest,n.x,n.w);
}

// 把三维位置沿阳光方向投向同一云层，移动的云缘呈重叠的大片团块。
float skyLight(vec3 position){
    vec2 p=position.xz-uSun.xz*(position.y/uSun.y);
    vec2 q=vec2(dot(p,vec2(.469,-.883)),dot(p,vec2(.883,.469)))+vec2(.595,.061)*(uTime+1.48);
    vec4 warp=ink(q*vec2(.133,.18)+vec2(32.7,8.3));
    vec4 tufts=ink(q*.338+warp.xy*.64);
    float offset=(warp.x-.5)*5.5+(tufts.z-.5)*1.96+.58*sin(q.y*1.15+warp.w*2.44)
                +.31*(ink(q*.86).x-.5);
    float edge=mod(q.x+22.46+offset,25.4)-12.7;
    float width=5.37+(warp.w-.5)*5.06+(tufts.y-.5)*1.77;
    float blur=.27+.93*tufts.x;
    float penumbra=smoothstep(width-blur,width+blur,abs(edge));
    float bounce=smoothstep(width-3.,width+1.,abs(edge));
    return .045+.845*penumbra+.11*bounce;
}

// 薄薄的一层空气透视，限定在取景的深处；远处高频色差也随之消退。
vec3 aerial(vec3 value,vec3 p){
    float d=dot(p-uLook,normalize(uLook-uEye));
    float amount=.33*smoothstep(-1.38,11.5,d);
    return mix(value,vec3(.70,.884,.848),amount);
}
