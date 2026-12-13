// 地表与草丛使用同一套坡面光色，远景逐渐减弱叶片内部的色差。
varying vec3 vPos,vNorm;
varying vec4 vTip;
varying vec2 vPatch;

void main(){
    vec3 n=normalize(vNorm);
    float cloud=skyLight(vPos);
    float shadow=silhouette(vPos,n);
    vec4 mark=groundMark(vPos.xz);
    float light=cloud*shadow;
    vec3 c=meadow(vPos,n,cloud,shadow,mark.r,mark.g,vTip.w);
    float flicker=(1.-vPatch.x*.78)*(.50+.50*smoothstep(.16,.87,ink(vPos.xz*.84).r));
    float shade=(vTip.x-.52)*.188+.099*(vTip.y-.5)+.049*(vTip.z-.5);
    float tips=smoothstep(.41,.94,vTip.x);
    vec3 stroke=mix(vec3(.51,.72,.57),vec3(1.,.84,.37),light);
    c+=flicker*(stroke*shade+tips*vec3(.065,.046,.031)*light*(.57+vTip.w*.94));
    c*=1.-.12*vPatch.y;
    gl_FragColor=vec4(aerial(c,vPos),1.);
}
