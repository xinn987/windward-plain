// 草坡色稿。色块沿坡脊成片排布，小笔触由风向牵引，不在每片草上重复画高光。
vec3 meadow(vec3 p,vec3 n,float sun,float shadow,float ao,float wear,float wave){
    vec2 at=p.xz;
    vec4 broad=ink(at*vec2(.146,.212)+vec2(13.,3.2));
    vec4 wash=ink(at*vec2(.41,.68)+broad.zy*1.9);
    vec2 strip=vec2(dot(at,vec2(.898,-.44)),dot(at,vec2(.44,.898)));
    vec4 stroke=ink(strip*vec2(1.86,6.7)+wash.xz*1.31);
    float slope=dot(n,uSun);
    float glaze=.305*broad.x+.337*broad.z+.168*wash.r+.084*stroke.b+.04*stroke.w+.465*slope-.247;
    float bias=.43*glaze+.256*smoothstep(.344,.51,glaze)+.22*smoothstep(.462,.62,glaze);
    float tint=clamp(bias-.125*ao,0.,1.);
    // 迎光的草尖偏麦黄，低洼处保留偏蓝的石青。
    vec3 sunlit=mix(vec3(.138,.525,.366),vec3(.613,.809,.245),smoothstep(.007,.589,tint));
    sunlit=mix(sunlit,vec3(.903,.87,.373),smoothstep(.478,.937,tint));
    float islands=smoothstep(.484,.573,wash.w*.58+broad.r*.281+stroke.z*.139);
    sunlit+=vec3(.076,.038,.032)*(islands-.38);
    sunlit+=vec3(.05,.048,.013)*(smoothstep(.58,.676,slope)-.4);
    vec3 cool=mix(vec3(.072,.29,.352),vec3(.39,.63,.452),tint*.735+.233*wash.y);
    cool+=vec3(.029,.021,.04)*(islands-.5);
    float exposure=sun*shadow;
    vec3 shade=mix(cool,sunlit,exposure);
    shade*=mix(.81,1.,shadow*.79+.21*(1.-sun));
    shade=mix(shade,mix(vec3(.28,.44,.365),vec3(.731,.717,.371),exposure),wear*.4);
    // 风压过来时，颜色先变亮，再以一片窄小的笔触退出。
    float shine=wave*(.77+.4*wash.z);
    float fleck=smoothstep(.685,.775,.71*stroke.x+.29*wash.y);
    float head=smoothstep(.55,.693,shine+.14*stroke.y);
    shade+=mix(vec3(.079,.089,.078),vec3(.18,.114,.082),exposure)*shine;
    shade+=vec3(.127,.111,.061)*head*(.32+.68*fleck);
    shade+=vec3(.055,.057,.018)*fleck*(.49+.51*exposure);
    return shade*(1.-ao*.37)*footLight(p);
}
