// 坡面法线修正偏移和小半径 PCF。固定阴影与人物阴影相交时只保留较暗者。
uniform sampler2D uStoneShadow,uManShadow;
uniform mat4 uStoneMatrix,uManMatrix;
uniform vec2 uStoneTexel,uManTexel;
uniform sampler2D uLeafShadow;
uniform mat4 uLeafMatrix;
uniform vec2 uLeafTexel;
uniform vec3 uBoots[2];

// 云影中也保留鞋底与承托面的接触。离地后迅速消退。
float footLight(vec3 p){
    vec3 s=vec3(1.,1.43,1.);
    vec3 a=(p-uBoots[0])*s,b=(p-uBoots[1])*s;
    return 1.-.36*exp(-27.*min(dot(a,a),dot(b,b)));
}

float readShade(sampler2D tex,mat4 mat,vec2 delta,vec3 world,float bias){
    vec3 q=(mat*vec4(world,1.)).xyz*.5+.5;
    if(q.x<.002||q.y<.002||q.x>.998||q.y>.998||q.z<=0.||q.z>=1.)return 1.;
    float d=q.z-bias*delta.y;
    float s=0.;
    for(int j=-1;j<=1;j++){
        for(int i=-1;i<=1;i++){
            vec2 tap=q.xy+vec2(float(i),float(j))*delta.x*1.23;
            s+=step(d,textureLod(tex,tap,0.).r);
        }
    }
    return s/9.;
}

float silhouette(vec3 p,vec3 n){
    float fixedLight=readShade(uStoneShadow,uStoneMatrix,uStoneTexel,p+n*.029,.014);
    float playerLight=readShade(uManShadow,uManMatrix,uManTexel,p+n*.016,.013);
    // 薄叶透光，阴影比石门的稀浅。按顶点动画逐帧更新穗头和藤的投影。
    float filtered=readShade(uLeafShadow,uLeafMatrix,uLeafTexel,p+n*.043,.026);
    return min(fixedLight,playerLight)*mix(.53,1.,filtered);
}
