// 根部固定，风只推动中段和尖梢。脚迹通过一小段历史轨迹逐渐抬起。
attribute vec4 aForm,aRoot,aSlope;
attribute float aMargin;
varying vec3 vPos,vNorm;
varying vec4 vTip;
varying vec2 vPatch;

void main(){
    vec2 root=aRoot.xz;
    float t=position.y;
    float phase=aSlope.z;
    float orient=cos(phase),spin=sin(phase);
    vec2 fan=mat2(orient,spin,-spin,orient)*aForm.xy;
    vec3 motion=breeze(root);
    float crest=motion.x;
    float distanceBand=smoothstep(1.,11.,dot(aRoot.xyz-uLook,normalize(uLook-uEye)));
    float h=aRoot.w*position.z*(1.-.31*distanceBand);
    float ripple=sin(uTime*(2.72+aForm.z)+phase+3.*aForm.w)*.057;
    vec2 push=vec2(.9,-.442)*(.106+crest*.606+motion.y*.169+ripple);
    push+=vec2(.06,.21)*(motion.z-.5);
    float pressed=0.;
    vec2 stepDirection=vec2(0.);
    if(dot(root-uHero.xz,root-uHero.xz)<39.){
        for(int i=0;i<10;i++){
            vec2 delta=root-uTrail[i].xz;
            float force=(1.-smoothstep(.016,.153,dot(delta,delta)))*uTrail[i].w;
            if(force>pressed){pressed=force;stepDirection=delta*inversesqrt(.002+dot(delta,delta));}
        }
    }
    push+=stepDirection*pressed*.73;
    vec2 bend=push+fan;
    vec2 side=vec2(.93+.09*orient,(aForm.z-.5)*1.27+.19*spin);
    vec2 horizontal=(fan*(.09+.23*t)+side*position.x+bend*t*t*.84)*h;
    // 尖梢沿障碍物边界收束，整片叶仍由原来的根部发出。
    horizontal*=min(1.,aMargin*inversesqrt(dot(horizontal,horizontal)+.000001));
    float y=t*h*(1.-.31*min(1.,dot(bend,bend))*t-.51*pressed);
    vNorm=vec3(aSlope.x,sqrt(max(.01,1.-dot(aSlope.xy,aSlope.xy))),aSlope.y);
    vPos=aRoot.xyz+vec3(horizontal.x,y,horizontal.y);
    vTip=vec4(t,aSlope.w,aForm.z,crest);
    vPatch=vec2(distanceBand,pressed);
    gl_Position=projectionMatrix*viewMatrix*vec4(vPos,1.);
}
