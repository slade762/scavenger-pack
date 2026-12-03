#version 150
// SCAVENGER (11/29): ZTA headlamps baked in (zta also patches at compile time; this works even if that hook misses)

in float vertexDistance;

in vec2 texUV;

uniform sampler2D Sampler0;   // the block atlas (the tuft sprite lives in it)
uniform vec4 ColorModulator;
uniform float FogStart;
uniform float FogEnd;
uniform vec4 FogColor;

out vec4 fragColor;

in vec3 zta_kjPos;
in vec3 zta_kjBase;
in float zta_kjLm;
in vec2 zta_kjSkyBlock;
// SCAVENGER (zta 1.0.31): sun shadows on plants, from the terrain's shadow map (two-sided: no facing term)
uniform mat4 u_ZtaShadowMat;
uniform vec4 u_ZtaShadow;          // on, strength, 1/resolution, horizon fade
uniform vec3 u_ZtaShadowOffset;    // camera now - camera when the map was drawn
uniform sampler2DShadow u_ZtaShadowTex;
uniform vec3 u_ZtaSunDir;
float zta_plantShadow(vec3 pos, float sky, float block) {
    if (u_ZtaShadow.x < 0.5) return 1.0;
    float skyv = smoothstep(0.55, 0.95, sky);
    if (skyv <= 0.0) return 1.0;
    vec4 sp = u_ZtaShadowMat * vec4(pos + u_ZtaShadowOffset + u_ZtaSunDir * 0.15, 1.0);
    vec3 p = sp.xyz * 0.5 + 0.5;
    float edge = max(abs(sp.x), abs(sp.y));
    if (edge >= 1.0 || p.z >= 1.0 || p.z <= 0.0) return 1.0;
    float lit = texture(u_ZtaShadowTex, vec3(p.xy, p.z - 0.0008));
    lit = mix(lit, 1.0, smoothstep(0.80, 1.0, edge));
    float dark = (1.0 - lit) * u_ZtaShadow.y * u_ZtaShadow.w * skyv * (1.0 - 0.75 * smoothstep(0.25, 1.0, block)) * 0.60;
    return 1.0 - dark;
}

in vec4 vertexColor;
uniform vec4 u_ZtaLampSelf;
uniform vec3 u_ZtaLampLook;
uniform vec4 u_ZtaLampCfg;
uniform int u_ZtaLampCount;
uniform vec4 u_ZtaLampP[8];
uniform vec4 u_ZtaLampD[8];
float zta_spotK(vec3 toFrag, vec3 look, float ang) {
    float range = u_ZtaLampCfg.x;
    float d2 = dot(toFrag, toFrag);
    float d = sqrt(d2);
    if (d > range || d < 1e-3) return 0.0;
    float c = dot(toFrag / d, look);
    float outer = cos(radians(ang));
    float inner = cos(radians(ang * 0.45));
    float spill = cos(radians(min(ang * 2.2, 89.0)));
    float cone = smoothstep(outer, inner, c);
    cone += u_ZtaLampCfg.z * smoothstep(spill, outer, c) * (1.0 - cone);
    if (cone <= 0.0) return 0.0;
    float ref = range * 0.22;
    float fall = 1.0 / (1.0 + d2 / (ref * ref));
    fall *= 1.0 - smoothstep(range * 0.65, range, d);
    return cone * fall * 0.8;   // grass blades: two-sided, no facing term
}
float zta_kjLamps() {
    float t = 0.0;
    if (u_ZtaLampSelf.w > 0.0) t += zta_spotK(zta_kjPos - u_ZtaLampSelf.xyz, u_ZtaLampLook, u_ZtaLampCfg.y) * u_ZtaLampSelf.w;
    for (int i = 0; i < 8; i++) {
        if (i >= u_ZtaLampCount) break;
        vec4 lp = u_ZtaLampP[i], ld = u_ZtaLampD[i];
        if (lp.w <= 0.0) continue;
        vec3 tf = zta_kjPos - lp.xyz;
        float along = dot(tf, ld.xyz);
        if (along > ld.w) continue;
        t += zta_spotK(tf, ld.xyz, u_ZtaLampCfg.y * 0.8) * lp.w * (1.0 - smoothstep(ld.w - 1.5, ld.w, along));
    }
    return t * u_ZtaLampCfg.w;
}

void main() {
    vec3 col = vertexColor.rgb;
    // how many texels of the tuft texture one screen pixel covers (derivatives are taken before any branch)
    vec2 duv = dFdx(texUV);
    vec2 dvv = dFdy(texUV);
    if (texUV.x >= 0.0) {
        // textured tuft: alpha = the leaf mask (the share of the texel the leaf covers), grey = the colour (level 0 only: the atlas gets no mip levels here)
        vec2 sz = vec2(textureSize(Sampler0, 0));
        vec2 fx = duv * sz;
        vec2 fy = dvv * sz;
        float foot = max(dot(fx, fx), dot(fy, fy));   // (texels per pixel)^2
        if (foot <= 1.5) {
            // the texels are as big as the pixels or bigger (near): one tap, the pixels / leaves exactly as drawn, no blending between them
            vec4 tx = textureLod(Sampler0, texUV, 0.0);
            if (tx.a < 0.5) {
                discard;
            }
            col *= tx.rgb;
        } else {
            // smaller than a pixel (far): thin leaves would flicker with a single tap. Four taps spread over the pixel (a rotated grid, never further than
            // 1.5 texels from the centre: the 6 texel gutters of the atlas keep the neighbour sprites out) average the coverage, so a thin leaf gets thinner
            // and steady instead of blinking; a leaf that covers 40% of the pixel is kept
            float k = min(1.0, 3.0 / sqrt(foot));
            vec2 ux = duv * k;
            vec2 uy = dvv * k;
            vec4 acc = vec4(0.0);
            vec4 t0 = textureLod(Sampler0, texUV + ux * 0.125 + uy * 0.375, 0.0);
            vec4 t1 = textureLod(Sampler0, texUV - ux * 0.125 - uy * 0.375, 0.0);
            vec4 t2 = textureLod(Sampler0, texUV + ux * 0.375 - uy * 0.125, 0.0);
            vec4 t3 = textureLod(Sampler0, texUV - ux * 0.375 + uy * 0.125, 0.0);
            acc = vec4(t0.rgb * t0.a + t1.rgb * t1.a + t2.rgb * t2.a + t3.rgb * t3.a, t0.a + t1.a + t2.a + t3.a);
            if (acc.a < 1.6) {
                discard;
            }
            col *= acc.rgb / acc.a;
        }
    }

    vec3 zta_base = col;
    col *= zta_plantShadow(zta_kjPos, zta_kjSkyBlock.x, zta_kjSkyBlock.y);   // SCAVENGER 1.0.31 (the lamp still lights shade fully)
    if (u_ZtaLampSelf.w > 0.0 || u_ZtaLampCount > 0) {
        vec3 zta_tex = zta_base / max(vertexColor.rgb, vec3(1e-4));
        col += zta_kjBase * zta_tex * vec3(0.92, 0.96, 1.0) * zta_kjLamps() * (1.0 - 0.85 * zta_kjLm);
    }
    vec4 color = vec4(col, 1.0) * ColorModulator;
    if (FogColor.a >= 0.999 && vertexDistance >= FogEnd) {
        discard;      // fully inside the fog = the colour of the fog, so it is not drawn: the terrain is not there either (grass must not float beyond the render distance)
    }
    float fogValue = vertexDistance <= FogStart ? 0.0 : (vertexDistance < FogEnd ? smoothstep(FogStart, FogEnd, vertexDistance) : 1.0);
    fragColor = vec4(mix(color.rgb, FogColor.rgb, fogValue * FogColor.a), color.a);
}
