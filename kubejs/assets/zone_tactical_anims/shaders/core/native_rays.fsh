#version 150
// SCAVENGER native look 0.93.9o: light rays (sun shafts) at quarter resolution; native_look blurs them up and adds them.
uniform sampler2D DepthSampler;
uniform sampler2D DhDepthSampler;
uniform mat4 InvProj;
uniform mat4 DhInvProj;
uniform vec4 HazeH;                 // x = DH mode bits
uniform mat4 ViewRotInv;
in vec2 texCoord;
out vec4 fragColor;
vec3 zta_viewpos(mat4 inv, float ndcZ, vec2 uv) {
    vec4 v = inv * vec4(uv * 2.0 - 1.0, ndcZ, 1.0);
    return v.xyz / v.w;
}
// nearest depth of the 2x2 full-res pixels under this quarter-res pixel's centre would be nicer; one tap is fine here
bool zta_scene(vec2 uv, out vec3 vp) {
    vp = vec3(0.0);
    float d = texture(DepthSampler, uv).r;
    if (d < 0.99999) { vp = zta_viewpos(InvProj, d * 2.0 - 1.0, uv); return true; }
    int m = int(HazeH.x + 0.5);
    if ((m & 1) != 0) {
        float dd = texture(DhDepthSampler, uv).r;
        bool rev = (m & 4) != 0;
        bool empty = rev ? dd <= 0.00001 : dd >= 0.99999;
        if (!empty) { vp = zta_viewpos(DhInvProj, (m & 2) != 0 ? dd : dd * 2.0 - 1.0, uv); return true; }
    }
    vp = zta_viewpos(InvProj, 1.0, uv);
    return false;
}
uniform sampler2DShadow ShadowSampler;
uniform mat4 ShadowMat;             // camera-relative world -> light clip space
uniform vec3 ShadowOff;             // camera now - camera when the map was drawn
uniform vec3 SunDirW;               // toward the sun (or moon), world
uniform vec3 SunCol;
uniform vec4 Rays;                  // x = strength (0 = off), y = shadow map radius
uniform vec4 RayMist;               // 1.0.63: x = extra light-catching air near the ground (rayMist), y = its level relative to the camera (blocks), z = thinning height
// 1.0.119 (Ward 12/08: shafts shining through a hill): the shadow map only holds real chunks (render distance), never
// Distant Horizons terrain. With a low sun behind a DH hill, nothing in the map blocks the light, so the air in front
// of you read as sunlit. Check the sun on screen instead: if it sits behind DH terrain, the sun can't reach the air
// around you from there, so the shafts go. (Near trees/walls are real chunks: the map handles those, shafts stay.)
float zta_sunBehindFar() {
    int m = int(HazeH.x + 0.5);
    if ((m & 1) == 0) return 0.0;                       // no Distant Horizons
    vec3 sv = transpose(mat3(ViewRotInv)) * SunDirW;    // sun direction in view space
    vec4 cl = inverse(InvProj) * vec4(sv * 1000.0, 1.0);
    if (cl.w <= 0.0) return 0.0;                        // sun behind you: can't tell, leave the shafts
    vec2 su = cl.xy / cl.w * 0.5 + 0.5;
    vec2 ts = vec2(textureSize(DepthSampler, 0));
    // 1.0.286 (Ward 12/22: shafts flicker hard at sunrise/sunset): 9 taps in a tiny ring meant one leaf or ridge pixel moving
    // changed the brightness of every shaft by a big step. 25 taps spread over a wider disc, soft at its edge = small steps.
    // 12/29 (Ward: moonlight through trees flickers): 40 taps over a disc twice as wide, DH edges wobble a pixel every frame
    vec2 rr = vec2(0.06 * ts.y / ts.x, 0.06);
    bool rev = (m & 4) != 0;
    float far = 0.0, n = 0.0;
    for (int i = 0; i < 40; i++) {
        float r = sqrt((float(i) + 0.5) / 40.0);
        vec2 q = su + vec2(cos(float(i) * 2.39996), sin(float(i) * 2.39996)) * r * rr;
        if (any(lessThan(q, vec2(0.0))) || any(greaterThan(q, vec2(1.0)))) continue;
        float w = 1.0 - 0.7 * r * r;
        n += w;
        // 1.0.120: don't stop at a real chunk in front (a near tree hid the DH hill behind it from this check);
        // DH keeps its own depth, so ask it directly whether its terrain sits in front of the sun
        float dd = texture(DhDepthSampler, q).r;
        if (rev ? dd > 0.00001 : dd < 0.99999) far += w;    // DH terrain in front of the sun
    }
    return n > 0.0 ? far / n : 0.0;
}
// 12/29: one tap per step caught or missed single gaps between swaying leaves, and the shadow map is only redrawn every few
// frames, so shafts jumped in steps. Now every step averages 8 taps over a patch just under two blocks wide, turned a little
// further each step: gaps in the leaves become soft light, trunks and walls still cut clear shafts.
float zta_soft(vec3 q, float turn) {
    float rad = 0.9 / max(Rays.y, 1.0) * 0.5;            // 0.9 blocks in shadow-map units (the map is 2 * Rays.y wide)
    float s = 0.0;
    for (int k = 0; k < 8; k++) {
        float a = turn + float(k) * 2.39996;
        s += texture(ShadowSampler, vec3(q.xy + vec2(cos(a), sin(a)) * rad * sqrt((float(k) + 0.5) / 8.0), q.z - 0.0008));
    }
    return s / 8.0;
}
vec3 zta_rays(vec2 uv) {
    vec3 c = vec3(0.0);
    if (Rays.x <= 0.0) return c;
    vec3 vp;
    zta_scene(uv, vp);
    vec3 wp = (ViewRotInv * vec4(vp, 0.0)).xyz;
    float dist = length(wp);
    vec3 dir = wp / max(dist, 0.001);
    float len = min(dist, Rays.y * 0.95);
    float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    const int N = 20;
    float lit = 0.0;
    for (int i = 0; i < N; i++) {
        float t = (float(i) + j) / float(N);
        t *= t;                                  // more samples close to you, where shafts are sharpest
        vec3 p = dir * (t * len) + ShadowOff;
        vec4 sp = ShadowMat * vec4(p, 1.0);
        vec3 q = sp.xyz * 0.5 + 0.5;
        float edge = max(abs(sp.x), abs(sp.y));
        float s = (edge >= 1.0 || q.z >= 1.0 || q.z <= 0.0) ? 1.0 : zta_soft(q, float(i) * 1.7 + j * 6.2832);
        // 1.0.63 (Ward 12/02: "more volumetric mist to carry the light"): the air is thicker near the ground for the
        // rays only, so shafts through trees and gaps stand out without thickening the visible mist
        float air = 1.0 + RayMist.x * exp(-max(p.y - ShadowOff.y - RayMist.y, 0.0) / max(RayMist.z, 1.0));
        lit += s * air * (2.0 * t + 0.06);       // weight = ray length each (squared-spaced) sample covers
    }
    lit /= float(N) * (1.0 + 0.06);
    lit *= 1.0 - smoothstep(0.1, 0.9, zta_sunBehindFar());   // 1.0.119, softer 1.0.286
    float cs = dot(dir, SunDirW);
    const float g = 0.62;
    float phase = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * cs, 1.5);   // forward scattering: bright toward the sun
    float amt = lit * len * Rays.x * 0.0022 * phase;
    return SunCol * clamp(amt, 0.0, 0.6);
}

// 1.0.121 (Ward 12/08: the Distant Horizons hill still looks sunlit with the sun behind it): DH terrain never gets our
// shadow map, so give DH pixels screen-space shadows. From the pixel's spot, step toward the sun (12 steps, ~2 to ~350
// blocks); project each step onto the screen and, if the terrain drawn there is in front of the step (but not absurdly
// far in front), the sun is blocked. Only works for blockers that are on screen - which is the case that looks wrong
// (a hill between you and a low sun). Result goes in the alpha channel (1 = lit), native_look darkens DH pixels by it.
float zta_dhShadow(vec2 uv) {
    int m = int(HazeH.x + 0.5);
    if ((m & 1) == 0 || Rays.x <= 0.0) return 1.0;
    bool rev = (m & 4) != 0;
    // 1.0.122: real-chunk pixels too (Ward: patches of nearby chunks still sunlit with a DH hill in front of the sun).
    // For those only DH terrain can block here: real blockers are already in the shadow map.
    float md = texture(DepthSampler, uv).r;
    bool real = md < 0.99999;
    float dd = texture(DhDepthSampler, uv).r;
    bool sky = !real && (rev ? dd <= 0.00001 : dd >= 0.99999);
    vec3 P = real ? zta_viewpos(InvProj, md * 2.0 - 1.0, uv)
                  : zta_viewpos(DhInvProj, (m & 2) != 0 ? dd : dd * 2.0 - 1.0, uv);
    vec3 N = normalize(cross(dFdx(P), dFdy(P)));                       // face normal from depth (view space)
    if (sky || SunDirW.y < 0.0) return 1.0;
    vec3 sv = normalize(transpose(mat3(ViewRotInv)) * SunDirW);
    if (real) {
        // 1.0.123 (Ward: shadows darker when facing the sun): don't shade twice. Real-chunk faces turned away from
        // the sun, or already in the shadow map's shadow, are already darkened by the terrain shader.
        if (dot(N, sv) * sign(dot(N, -P)) <= 0.0) return 1.0;
        vec4 sp = ShadowMat * vec4((ViewRotInv * vec4(P, 0.0)).xyz + ShadowOff, 1.0);
        vec3 sq = sp.xyz * 0.5 + 0.5;
        if (max(abs(sp.x), abs(sp.y)) < 1.0 && sq.z > 0.0 && sq.z < 1.0
            && texture(ShadowSampler, vec3(sq.xy, sq.z - 0.0006)) < 0.5) return 1.0;
    }
    mat4 proj = inverse(InvProj);
    float dist = length(P);
    float t = 2.0 + dist * 0.01;
    for (int i = 0; i < 12; i++) {
        vec3 Q = P + sv * t;
        t *= 1.6;
        vec4 cl = proj * vec4(Q, 1.0);
        if (cl.w <= 0.0) break;
        vec2 q = cl.xy / cl.w * 0.5 + 0.5;
        if (any(lessThan(q, vec2(0.0))) || any(greaterThan(q, vec2(1.0)))) break;   // left the screen: can't tell
        vec3 S;
        if (real) {
            float dq = texture(DhDepthSampler, q).r;
            if (rev ? dq <= 0.00001 : dq >= 0.99999) continue;
            S = zta_viewpos(DhInvProj, (m & 2) != 0 ? dq : dq * 2.0 - 1.0, q);
        } else if (!zta_scene(q, S)) continue;
        // 1.0.124 (Ward: false shadow wedges on the right side): a NEARER ridge covering the step on screen doesn't
        // mean it blocks the sun - the ray can pass behind it in open air. Only count terrain at least as far away
        // as this point (a hill beyond you, between you and the sun), and assume it is less thick.
        if (length(S) < dist * 0.9) continue;
        float front = (-Q.z) - (-S.z);
        if (front > 1.5 + 0.02 * dist && front < 30.0 + 0.08 * dist) return 0.0;
    }
    return 1.0;
}

void main() {
    fragColor = vec4(zta_rays(texCoord), 1.0);   // 1.0.125: DH screen-space shade off (zta_dhShadow unused, kept for reference)
}
