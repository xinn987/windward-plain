// 使用 GLB 内的关节、权重和面色。统一的世界法线支持迎光边。
#include <common>
#include <skinning_pars_vertex>
varying vec3 vPos,vNorm,vDye;
void main(){
    #include <skinbase_vertex>
    #include <beginnormal_vertex>
    #include <skinnormal_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>
    vNorm=normalize(mat3(modelMatrix)*objectNormal);
    vPos=(modelMatrix*vec4(transformed,1.)).xyz;
    vDye=pow(color.rgb,vec3(.454545));
    gl_Position=projectionMatrix*viewMatrix*vec4(vPos,1.);
}
