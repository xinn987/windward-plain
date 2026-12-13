// 旅人的阴面保留布料自身的色相，折起的衣角有一线暖光。
varying vec3 vPos,vNorm,vDye;
void main(){
    vec3 n=normalize(vNorm)*(gl_FrontFacing?1.:-1.);
    float key=dot(n,uSun);
    float sun=skyLight(vPos);
    float direct=silhouette(vPos,n)*sun;
    float band=smoothstep(-.14,-.048,key);
    float high=smoothstep(.46,.58,key);
    float rim=1.-abs(dot(n,normalize(uEye-uLook)));
    vec3 bounce=vec3(.034,.056,.093)*(.49+.51*max(0.,n.y));
    vec3 cool=vDye*vec3(.724,.688,.721)+bounce;
    vec3 warm=vDye*vec3(1.065,1.007,.90)+high*vec3(.056,.043,.028);
    vec3 c=mix(cool,warm,direct*band);
    // 披风在背光下仍会透过微量暖光，头发采用简洁的分组亮面。
    float red=smoothstep(.35,.58,vDye.r-vDye.g);
    float hair=smoothstep(1.24,1.49,vPos.y-uHero.y)*(1.-smoothstep(.38,.64,vDye.g));
    c+=vec3(.106,.015,.013)*red*sun*(1.-band);
    c+=vec3(.164,.071,.022)*hair*sun*smoothstep(.14,.28,key+.25*n.y);
    c+=smoothstep(.46,.76,rim)*direct*max(0.,key+.26)*vec3(.336,.205,.084);
    gl_FragColor=vec4(aerial(c,vPos),1.);
}
