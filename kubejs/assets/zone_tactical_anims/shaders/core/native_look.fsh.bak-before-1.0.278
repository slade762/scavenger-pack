#version 150
// SCAVENGER native look (zone_tactical_anims 0.94): colour grade + Zone FX as one full-screen pass, used when no shader pack is on.
uniform sampler2D DiffuseSampler;
uniform sampler2D DepthSampler;     // the world's depth (snapshot before the hand pass)
uniform sampler2D MaskSampler;      // 0.95.3: copy of the hand pass target, alpha 1 = your hand/gun
uniform sampler2D HandSampler;      // depth after the hand pass: < 1 where your hand/held item is
uniform sampler2D DhDepthSampler;   // Distant Horizons' depth
uniform mat4 InvProj;               // Minecraft projection, inverted
uniform mat4 DhInvProj;             // Distant Horizons projection, inverted
uniform vec4 Haze;                  // rgb = horizon colour, a = density per block (0 = off)
uniform vec4 HazeH;                 // x = DH mode bits (1 on, 2 zero-to-one depth, 4 reverse Z), y = camera Y, z = height falloff, w = max
uniform vec3 UpView;                // world up, in view space
uniform sampler2D BloomA;            // 0.93.9ab soft bloom, 1/4 size
uniform sampler2D BloomB;            // wider, 1/8 size
uniform vec4 BloomK;                 // x = strength (0 = off)
uniform sampler2D HistSampler;      // last frame's finished picture
uniform vec4 HistW;                 // x = history weight (0 while the camera moves)
uniform vec4 SkyZen;                // 1.0.57: rgb = our sky's zenith colour (day/rain applied), w = 1 when our sky is on
uniform vec4 HazeC;                 // x = blur start, y = blur full (blocks), z = far haze boost (hazeFar)
uniform vec4 HazeB;                 // x = fog blur strength (0 = off), y = debug view
in vec2 texCoord;
out vec4 fragColor;
#define ZTA_SRC(uv) texture(DiffuseSampler, uv).rgb
vec3 applyFilmicTonemap(vec3 c, vec2 uv) { return c; }

// --- 0.93.9i distance haze: Minecraft terrain from its depth, Distant Horizons terrain from DH's depth ---
vec3 zta_viewpos(mat4 inv, float ndcZ, vec2 uv) {
    vec4 v = inv * vec4(uv * 2.0 - 1.0, ndcZ, 1.0);
    return v.xyz / v.w;
}
// 0.93.9ai: "is this pixel your hand/gun?" Only real near-camera geometry from the hand pass counts (within 3 blocks
// and in front of the world). Firing effects (muzzle flash, smoke) also write depth in the hand pass and used to
// switch the haze off wherever they covered the screen.
bool ztaTrusted = false;
bool zta_maskTrusted() {
    for (int i = 0; i < 5; i++) for (int j = 0; j < 4; j++)
        if (texture(MaskSampler, vec2(0.1 + 0.2 * float(i), 0.15 + 0.233 * float(j))).a < 0.85) return true;
    return false;
}

bool zta_hand(vec2 uv) {
    // 0.94.7: the main target's alpha was cleared just before the hand pass; your hand/gun/scope wrote it back
    // 0.94.8: only (nearly) opaque hand-pass pixels count: your arm and gun write ~1.0, while screen effects drawn in the
    // same pass (blood splats, mask/visor overlays) are mostly see-through and must keep the haze (blocky patches otherwise)
    // 0.95.1: only trust the alpha mask if the top corners (never your hand) came out clear. Something that redraws the
    // whole frame after the hand pass (RenderScale's upscale blit) writes alpha 1 everywhere, which made the entire
    // screen count as 'hand' in first person: no haze, no light shafts until F5. Then use the depth test below instead.
    // 1.0.4: ...but a titan's cockpit frame covers the top corners, which sent it to the depth test (< 3 blocks) and
    // hazed the cockpit gun reaching 3-9 blocks out. Trust the mask unless it covers the WHOLE screen (RenderScale's
    // case): any clear point on a 5x4 grid is enough (a cockpit's canopy window, the sky around a hand-held gun).
    // 1.0.5: in a titan's cockpit (HazeB.w) everything the hand pass drew is cockpit, whatever alpha its texture left
    if (HazeB.w > 0.5) {
        if (HazeB.z > 0.5 && texture(MaskSampler, uv).a > 0.02) return true;
        return texture(HandSampler, uv).r < 0.99999;
    }
    if (HazeB.z > 0.5 && ztaTrusted)
        return texture(MaskSampler, uv).a > 0.85;
    float h = texture(HandSampler, uv).r;
    if (h >= 0.99999) return false;
    if (h >= texture(DepthSampler, uv).r) return false;
    return length(zta_viewpos(InvProj, h * 2.0 - 1.0, uv)) < 3.0;
}

bool zta_scene(vec2 uv, out vec3 vp) {
    vp = vec3(0.0);
    // 1.0.32: texelFetch, not texture(): a linear-filtered depth read on a silhouette mixes terrain with the sky's 1.0 and
    // gives a made-up far distance (that pixel got far too much haze = the grainy outline)
    vec2 dsz = vec2(textureSize(DepthSampler, 0));
    float d = texelFetch(DepthSampler, ivec2(clamp(uv * dsz, vec2(0.0), dsz - 1.0)), 0).r;
    if (d < 0.99999) { vp = zta_viewpos(InvProj, d * 2.0 - 1.0, uv); return true; }
    int m = int(HazeH.x + 0.5);
    if ((m & 1) != 0) {
        vec2 hsz = vec2(textureSize(DhDepthSampler, 0));
        float dd = texelFetch(DhDepthSampler, ivec2(clamp(uv * hsz, vec2(0.0), hsz - 1.0)), 0).r;
        bool rev = (m & 4) != 0;
        bool empty = rev ? dd <= 0.00001 : dd >= 0.99999;
        if (!empty) { vp = zta_viewpos(DhInvProj, (m & 2) != 0 ? dd : dd * 2.0 - 1.0, uv); return true; }
    }
    vp = zta_viewpos(InvProj, 1.0, uv);   // sky: a point far along the view ray
    return false;
}

// --- 0.93.9j visible headlamp beams: march along the view ray through each lamp's cone ---
uniform mat4 ViewRotInv;            // view space -> world-aligned, camera-relative
uniform vec4 LampSelf;              // origin (camera-relative), w = brightness
uniform vec3 LampLook;
uniform vec3 LampTint;              // 1.0.254 (Ward 12/15): headlamp colour (FlareShade.feed, ColorLights headlampColor)
uniform vec4 LampCfg;               // range, angle, spill, intensity
uniform vec4 LampP0; uniform vec4 LampP1; uniform vec4 LampP2; uniform vec4 LampP3;
uniform vec4 LampD0; uniform vec4 LampD1; uniform vec4 LampD2; uniform vec4 LampD3;
uniform vec4 Beam;                  // x = density, y = darkness 0..1, z = any lamp lit (0/1), w = others' beams relative to yours
float zta_cone(vec3 toP, vec3 look, float ang) {   // 1.0.30: ang = cone half-angle (others' 0.8x yours)
    float d2 = dot(toP, toP);
    float d = sqrt(d2);
    if (d > LampCfg.x || d < 0.05) return 0.0;
    float c = dot(toP / d, look);
    float cone = smoothstep(cos(radians(ang)), cos(radians(ang * 0.45)), c);
    if (cone <= 0.0) return 0.0;
    float ref = LampCfg.x * 0.22;
    return cone / (1.0 + d2 / (ref * ref)) * (1.0 - smoothstep(LampCfg.x * 0.65, LampCfg.x, d));
}
float zta_beamOther(vec3 p, vec4 lp, vec4 ld) {
    if (lp.w <= 0.0) return 0.0;
    vec3 tp = p - lp.xyz;
    if (dot(tp, ld.xyz) > ld.w) return 0.0;
    return zta_cone(tp, ld.xyz, LampCfg.y * 0.8) * lp.w;
}
bool g_hand = false;   // 0.93.9ao: worked out once per pixel in main()
// 12/15 override (Ward: really harsh indoor daytime light): how indoors you are by day, from the sky light at your eye
// (0 = open sky or night, 1 = well inside). Tames the window bloom, the light-ray glow and the eye-adaptation glare
// indoors. Lamps at night are untouched. Tune live here + F3+T.
const float ZX_IN_BLOOM = 0.65;   // bloom taken away indoors by day (0 = off)
const float ZX_IN_RAYS  = 0.50;   // light-ray glow taken away indoors by day
const float ZX_IN_GLARE = 1.00;   // eye-adaptation glare taken away indoors by day
float g_indoor = 0.0;
float g_fogT = 1.0;    // 1.0.116: how much of this pixel still shows through haze + mist (1 = clear), for the bloom
vec3 zta_beams(vec3 c, vec2 uv) {
    if (g_hand) return c;
    if (Beam.z < 0.5 || Beam.x <= 0.0 || Beam.y <= 0.01) return c;
    vec3 vp;
    zta_scene(uv, vp);
    vec3 wp = (ViewRotInv * vec4(vp, 0.0)).xyz;
    float len = min(length(wp), LampCfg.x * 1.2);
    vec3 dir = normalize(wp);
    float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));   // fixed per-pixel offset (no flicker without TAA)
    float acc = 0.0;
    const int N = 12;
    for (int i = 0; i < N; i++) {
        vec3 p = dir * ((float(i) + j) / float(N) * len);
        float s = 0.0;
        if (LampSelf.w > 0.0) s += zta_cone(p - LampSelf.xyz, LampLook, LampCfg.y) * LampSelf.w;
        s += (zta_beamOther(p, LampP0, LampD0) + zta_beamOther(p, LampP1, LampD1) + zta_beamOther(p, LampP2, LampD2) + zta_beamOther(p, LampP3, LampD3)) * Beam.w;
        acc += s;
    }
    acc *= len / float(N) * Beam.x * Beam.y;
    return c + LampTint * clamp(acc, 0.0, 0.6) * (1.0 - c * 0.5);   // 1.0.254 (Ward 12/15): headlamp colour (was 0.92, 0.96, 1.0)
}


// --- 1.0.254 (Ward 12/15) road flares: a soft red halo round each flame. The light itself is real per-pixel light in the
// terrain / entity / plant shaders now (FlareShade, u_ZtaFlare*), so the old screen-space relight (zta_flares) is gone.
// Data from FlareShade (NativeLookFlareMixin): xyz = camera-relative, world-aligned; w = strength 0..1.
uniform vec4 FlareP0; uniform vec4 FlareP1; uniform vec4 FlareP2; uniform vec4 FlareP3;
uniform vec4 FlareCfg;   // x = reach (blocks), y = strength, z = your own flare in your hand (0..1), w = any lit (0/1)
float zfl_halo(vec3 dir, float sceneD, vec4 fp) {
    if (fp.w <= 0.0) return 0.0;
    float t = dot(fp.xyz, dir);
    if (t < 0.2 || t > sceneD + 0.4) return 0.0;   // behind you, or behind a wall
    float r = length(fp.xyz - dir * t) / max(t, 1.0) * 6.0;   // angular size, so it reads the same near and far
    return (exp(-r * r * 2.2) * 0.35 + exp(-r * r * 28.0) * 0.55) * fp.w;
}
vec3 zta_flareGlow(vec3 c, vec2 uv) {
    if (FlareCfg.w < 0.5) return c;
    vec3 vp;
    bool hit = zta_scene(uv, vp);
    vec3 wp = (ViewRotInv * vec4(vp, 0.0)).xyz;
    float sd = hit ? length(wp) : 1e6;
    if (g_hand) sd = 0.6;
    vec3 dir = normalize(wp);
    float h = zfl_halo(dir, sd, FlareP0) + zfl_halo(dir, sd, FlareP1) + zfl_halo(dir, sd, FlareP2) + zfl_halo(dir, sd, FlareP3);
    h = clamp(h * FlareCfg.y, 0.0, 1.2);
    return c + vec3(1.0, 0.18, 0.10) * h * (1.0 - c * 0.6);
}

// --- 0.93.9o light rays: worked out at quarter resolution (native_rays), blurred up here ---
uniform sampler2D RaysSampler;
uniform vec4 Rays;                  // x = on, zw = one ray-texel in uv
// 1.0.121 (Ward 12/08: bloom still pixelated, 8 px squares): smooth cubic (B-spline) upsample done by hand with
// texelFetch, so it doesn't depend on the small texture's GL filter mode (another mod's raw texture binds can leave it
// on NEAREST, which turned the 1/8 layer into flat squares). 16 fetches from a tiny, cache-friendly texture.
vec4 zb_w(float t) {
    float t2 = t * t, t3 = t2 * t;
    return vec4(1.0 - 3.0 * t + 3.0 * t2 - t3, 4.0 - 6.0 * t2 + 3.0 * t3, 1.0 + 3.0 * t + 3.0 * t2 - 3.0 * t3, t3) / 6.0;
}
vec4 zb_up4(sampler2D s, vec2 uv) {
    ivec2 sz = textureSize(s, 0);
    vec2 p = uv * vec2(sz) - 0.5;
    ivec2 b = ivec2(floor(p));
    vec2 f = p - vec2(b);
    vec4 wx = zb_w(f.x), wy = zb_w(f.y);
    ivec2 mx = sz - 1;
    vec4 c = vec4(0.0);
    for (int y = 0; y < 4; y++) {
        vec4 row = vec4(0.0);
        for (int x = 0; x < 4; x++) row += texelFetch(s, clamp(b + ivec2(x - 1, y - 1), ivec2(0), mx), 0) * wx[x];
        c += row * wy[y];
    }
    return c;
}
vec3 zb_up(sampler2D s, vec2 uv) {
    ivec2 sz = textureSize(s, 0);
    vec2 p = uv * vec2(sz) - 0.5;
    ivec2 b = ivec2(floor(p));
    vec2 f = p - vec2(b);
    vec4 wx = zb_w(f.x), wy = zb_w(f.y);
    ivec2 mx = sz - 1;
    vec3 c = vec3(0.0);
    for (int y = 0; y < 4; y++) {
        vec3 row = vec3(0.0);
        for (int x = 0; x < 4; x++) {
            row += texelFetch(s, clamp(b + ivec2(x - 1, y - 1), ivec2(0), mx), 0).rgb * wx[x];
        }
        c += row * wy[y];
    }
    return c;
}

// 1.0.232 (Ward 12/12: bloom blur): a wide, very soft layer from the 1/8 bloom, a 24-tap golden-angle disc with a
// gaussian falloff out to ~14 of its texels (~110 px at 1080p), so big light sources and bright sky get a broad halo.
vec3 zb_wide(sampler2D s, vec2 uv) {
    // 1.0.234 (Ward 12/13: bloom 'broken up into small pieces'): 32 fixed taps out to 20 texels left gaps, so the glow
    // showed as separate copies/streaks. Now 48 taps out to 16 texels, and the spiral is turned per screen pixel by a
    // fixed noise value (interleaved gradient noise), so the leftover gaps become a fine, still grain instead of bands.
    vec2 px = 1.0 / vec2(textureSize(s, 0));
    vec3 acc = zb_up(s, uv) * 0.5;
    float wsum = 0.5;
    const float GA = 2.39996323;
    float rot = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    for (int i = 1; i <= 160; i++) {   // 12/15 kubejs override (Ward: bloom wider, more blur): 160 taps out to 42 texels, gaussian /800 (1.0.240: 128 / 32, /460)
        float r = sqrt((float(i) - 0.5) / 160.0) * 42.0;
        float a = float(i) * GA + rot;
        float w = exp(-r * r / 800.0);
        acc += texture(s, uv + vec2(cos(a), sin(a)) * r * px).rgb * w;
        wsum += w;
    }
    return acc / wsum;
}

vec3 zta_rays(vec3 c, vec2 uv) {
    if (Rays.x <= 0.0) return c;
    if (g_hand) return c;
    vec2 o = Rays.zw;
    // 1.0.121: smooth cubic upsample by hand (filter-mode independent), was a 3x3 tent
    vec3 r = zb_up(RaysSampler, uv);
    return c + r * (1.0 - c * 0.55) * (1.0 - ZX_IN_RAYS * g_indoor);   // 12/15: less glow indoors by day
}


// 1.0.29: the DH-gap rule, shared by haze and mist. A far pixel takes the nearest of itself and its 4 neighbours (DH
// and real chunks flicker by a pixel where they overlap), but a SKY pixel only becomes terrain when terrain is on two
// opposite sides of it (a real gap). On a silhouette (terrain on one side only) it stays sky: that was the light rim
// drawn round Distant Horizons terrain against the sky.
bool zta_sceneNb(vec2 uv, out vec3 vp, out float dist, out float ew) {
    ew = 1.0;   // 1.0.31: how much of this pixel is terrain (edge pixels blend, no grain)
    bool hit = zta_scene(uv, vp);
    dist = hit ? length(vp) : 1e9;
    if (dist <= 48.0 || int(HazeH.x + 0.5) == 0) return hit;
    float dist0 = dist;
    vec2 px = 1.0 / vec2(textureSize(DepthSampler, 0));
    vec3 q[4]; bool h[4];
    h[0] = zta_scene(uv + vec2(px.x, 0.0), q[0]);
    h[1] = zta_scene(uv - vec2(px.x, 0.0), q[1]);
    h[2] = zta_scene(uv + vec2(0.0, px.y), q[2]);
    h[3] = zta_scene(uv - vec2(0.0, px.y), q[3]);
    bool gap = (h[0] && h[1]) || (h[2] && h[3]);
    if (!hit && !gap) {
        // 1.0.30: a silhouette pixel. DH's colour and depth can disagree by a pixel along its outline, so decide by
        // colour: does this pixel look like the terrain beside it or like the sky on the other side? (1.0.29 always
        // said sky, which left unhazed dark terrain pixels as a dark line round far hills.)
        vec2 off[4] = vec2[4](vec2(px.x, 0.0), vec2(-px.x, 0.0), vec2(0.0, px.y), vec2(0.0, -px.y));
        vec3 c0 = texture(DiffuseSampler, uv).rgb;
        for (int i = 0; i < 4; i++) {
            int o = (i == 0) ? 1 : (i == 1) ? 0 : (i == 2) ? 3 : 2;   // the opposite side
            if (!h[i] || h[o]) continue;
            vec3 cT = texture(DiffuseSampler, uv + off[i]).rgb;
            vec3 cS = texture(DiffuseSampler, uv + off[o]).rgb;
            vec3 dT = c0 - cT, dS = c0 - cS;
            float a = sqrt(dot(dT, dT)), b = sqrt(dot(dS, dS));
            // 1.0.31: a soft share instead of yes/no: an edge pixel is part terrain, part sky (DH's anti-aliasing),
            // so it takes that much of the haze; the 1.0.30 yes/no left a grainy outline
            ew = clamp(b / max(a + b, 1e-4) * 1.6 - 0.3, 0.0, 1.0);
            if (ew <= 0.0) return false;
            vp = q[i]; dist = length(q[i]); return true;
        }
        return false;
    }
    for (int i = 0; i < 4; i++) {
        if (!h[i]) continue;
        float l = length(q[i]);
        if (l < dist && (!hit || l > dist0 * 0.6)) { dist = l; vp = q[i]; }
    }
    if (hit) {
        // 1.0.32: a TERRAIN pixel on the silhouette can be mostly sky in colour (DH's depth and colour disagree by a
        // pixel), and hazing it fully gave the grainy outline. Same colour test as above, the other way round.
        vec2 off[4] = vec2[4](vec2(px.x, 0.0), vec2(-px.x, 0.0), vec2(0.0, px.y), vec2(0.0, -px.y));
        vec3 c0 = texture(DiffuseSampler, uv).rgb;
        for (int i = 0; i < 4; i++) {
            int o = (i == 0) ? 1 : (i == 1) ? 0 : (i == 2) ? 3 : 2;
            if (h[i] || !h[o]) continue;   // i = sky side, o = terrain side
            vec3 dS = c0 - texture(DiffuseSampler, uv + off[i]).rgb;
            vec3 dT = c0 - texture(DiffuseSampler, uv + off[o]).rgb;
            float a = sqrt(dot(dT, dT)), b = sqrt(dot(dS, dS));
            ew = min(ew, clamp(b / max(a + b, 1e-4) * 1.6 - 0.3, 0.0, 1.0));
        }
    }
    return true;
}

// 1.0.33 (Ward: "the outline against the sky"): where far, heavily hazed terrain meets the sky, soften the silhouette
// so the hill melts into the fog instead of ending in a hard edge. Only on such edges: a small blur of the HAZED
// picture (each sample hazed by its own distance), stronger the thicker the haze there.
uniform vec4 Mist;      // x = density, y = mist level (world Y), z = thinning height (blocks), w = patchiness 0..1
uniform vec4 MistB;     // x = samples, y = time (s), zw = wind (blocks/s, world x/z)
uniform vec4 MistCam;   // xyz = camera world position (x/z wrapped), w = how far the mist is marched
// 1.0.52: the height part of the mist along a ray (exact integral), shared by the mist and the far-layer blur.
float zta_mistOd(vec3 dir, float dist) {
    float H = max(Mist.z, 0.5);
    float a = MistCam.y - Mist.y;              // camera height above the mist level
    float dy = dir.y;
    float below, above;
    if (abs(dy) < 1e-4) { below = a <= 0.0 ? dist : 0.0; above = a <= 0.0 ? 0.0 : dist * exp(-a / H); }
    else {
        float tc = clamp(-a / dy, 0.0, dist);  // where the ray crosses the mist level
        if (dy > 0.0) {
            below = a < 0.0 ? tc : 0.0;
            float t1 = a < 0.0 ? tc : 0.0;
            above = H / dy * (exp(-max(a + t1 * dy, 0.0) / H) - exp(-max(a + dist * dy, 0.0) / H));
        } else {
            below = a < 0.0 ? dist : dist - tc;
            float t2 = a < 0.0 ? 0.0 : tc;
            above = H / -dy * (exp(-max(a + t2 * dy, 0.0) / H) - exp(-max(a, 0.0) / H));
        }
    }
    return max(below + above, 0.0);
}
// rough mist amount at a scene point (no drifting banks: their average), for the blur's samples
float zta_mistApprox(vec3 vp) {
    if (Mist.x <= 0.0) return 0.0;
    float dist = min(length(vp), MistCam.w);
    vec3 dir = normalize((ViewRotInv * vec4(normalize(vp), 0.0)).xyz);
    float od = zta_mistOd(dir, dist) * mix(1.0, 0.75, Mist.w);
    return clamp(1.0 - exp(-od * Mist.x), 0.0, 0.85);
}
// 1.0.51 (Ward 12/02, Photon side by side): far terrain fades toward the colour of the sky BEHIND it, not one fixed
// fog colour (at dusk the fog colour was paler than the sky, so the city came out lighter than the sky with a seam).
// Looks straight up the screen from the pixel for the first sky and takes that colour (3 taps, so a star doesn't
// count); no sky within reach (low ground) -> the fog colour. g_hazeTo is worked out once per pixel in zta_haze.
vec3 g_hazeTo = vec3(-1.0);
vec3 zta_skyCol(vec2 uv, float far) {
    if (far <= 0.0) return Haze.rgb;
    vec2 px = 1.0 / vec2(textureSize(DiffuseSampler, 0));
    vec3 q;
    for (int i = 1; i <= 28; i++) {
        vec2 u = uv + vec2(0.0, float(i) * 7.0 * px.y);
        if (u.y >= 1.0) break;
        if (!zta_scene(u, q)) {
            vec2 v = u + vec2(0.0, 4.0 * px.y);
            // 1.0.53: only OPEN sky counts (sky on both sides and above). Along a building's side DH leaves a 1-pixel
            // column that is sky by depth but building by colour; taking that as "the sky" drew dashed dark lines.
            vec2 sx = vec2(3.0 * px.x, 0.0);
            if (zta_scene(u + sx, q) || zta_scene(u - sx, q) || zta_scene(v, q) || zta_scene(v + sx, q) || zta_scene(v - sx, q)) continue;
            if (zta_hand(v) || zta_hand(v + sx) || zta_hand(v - sx)) continue;   // 1.0.54: not your gun/scope either (towers under the scope ring went black)
            // 1.0.55 (Ward 12/02: streaks in far buildings under a cloudy sky): average a WIDE patch of sky (about
            // 130 x 40 px), so neighbouring columns can't pick cloud here and blue there. Only real sky counts.
            vec3 sky = texture(DiffuseSampler, v).rgb; float sw = 1.0;
            for (int k = 0; k < 14; k++) {
                float fx = (float(k / 2) - 3.0) * 22.0;                   // -66 .. +66 px
                vec2 t = v + vec2(fx * px.x, (k % 2 == 0 ? 6.0 : 34.0) * px.y);
                if (t.x <= 0.0 || t.x >= 1.0 || t.y >= 1.0) continue;
                if (zta_scene(t, q) || zta_hand(t)) continue;
                sky += texture(DiffuseSampler, t).rgb; sw += 1.0;
            }
            sky /= sw;
            float reach = 1.0 - smoothstep(10.0, 28.0, float(i));   // far down the screen: lean on the fog colour
            return mix(Haze.rgb, sky, far * reach);
        }
    }
    return Haze.rgb;
}
// 1.0.56 (Ward 12/02: still some streaks): the lookup runs on a coarse grid (every 64 px across) and is blended
// smoothly between grid columns, so neighbouring columns of a building always get nearly the same sky colour.
vec3 zta_skyBehind(vec2 uv, float far) {
    if (far <= 0.0) return Haze.rgb;
    if (SkyZen.w > 0.5) {
        // 1.0.58 (Ward 12/02: 1.0.57 made far hills flat pale slabs): what a silhouette has to match is the sky at the
        // SKYLINE above this pixel, not at the pixel's own height. So: find the skyline by depth only (no colours read:
        // no clouds, no gun, no streaks), then take our sky's own gradient at that height. Far below the skyline it
        // leans back to the horizon colour, as in 1.0.54.
        vec2 px = 1.0 / vec2(textureSize(DiffuseSampler, 0));
        vec3 q;
        for (int i = 1; i <= 28; i++) {
            vec2 u = uv + vec2(0.0, float(i) * 7.0 * px.y);
            if (u.y >= 1.0) break;
            if (!zta_scene(u, q)) {
                // 1.0.59 (Ward: fog swelled in step with head bob): direction to the FAR point of the ray (q, from
                // zta_scene). The near point is ~0.1 block away, and view bobbing shifts the eye by about that much.
                float e = dot(normalize(q), UpView);
                vec3 sky = mix(Haze.rgb, SkyZen.rgb, pow(clamp(e, 0.0, 1.0), 0.45));
                return mix(Haze.rgb, sky, far * (1.0 - smoothstep(10.0, 28.0, float(i))));
            }
        }
        return Haze.rgb;
    }
    float cw = 64.0 / float(textureSize(DiffuseSampler, 0).x);
    float gx = uv.x / cw - 0.5;
    float x0 = (floor(gx) + 0.5) * cw;
    float t = fract(gx); t = t * t * (3.0 - 2.0 * t);
    vec3 a = zta_skyCol(vec2(clamp(x0, 0.002, 0.998), uv.y), far);
    vec3 b = zta_skyCol(vec2(clamp(x0 + cw, 0.002, 0.998), uv.y), far);
    return mix(a, b, t);
}
// 1.0.48 (Ward 12/02: "the haze is drawing from behind the terrain"): the debug view showed the far skyline is all
// Distant Horizons terrain against the sky. The low sky was hazed to the far limit while the buildings in front got
// much less (by distance, and even less higher up), so the haze sat BEHIND them. Far terrain now climbs to the same
// limit as the low sky (a far boost past ~400 blocks), and past ~250 blocks height no longer thins it.
float zta_hazeAmt(float dist, float y) {
    float hk = exp(-max(y - 62.0, 0.0) * HazeH.z);                // thinner air higher up (near only)
    float hgt = mix(0.35, 1.0, hk);   // 1.0.50: thinner higher up at every distance again (Photon: city tops stay readable, haze sits low)
    float od = dist * Haze.a + pow(max(dist - 150.0, 0.0) / 650.0, 2.0) * HazeC.z;   // 1.0.61: far boost is the hazeFar setting
    return clamp((1.0 - exp(-od)) * hgt, 0.0, HazeH.w);
}
float zta_hazeF(vec3 vp) {
    return zta_hazeAmt(length(vp), HazeH.y + dot(vp, UpView));
}
// 1.0.44 (Ward 12/02: "it's not applying to the sky, that's causing the outline"): the haze is in the air, so the sky
// low over the horizon gets it too. Low sky matches far terrain (judged at the distance of a far skyline), and it
// thins out as you look up, gone by ~35 degrees, so the open sky stays blue.
vec3 zta_skyDirV(vec2 uv) { return normalize(zta_viewpos(InvProj, 1.0, uv)); }
float zta_hazeSky(vec3 dirV) {
    // 1.0.46: full haze at the horizon (as thick as the farthest terrain gets), thinning by ~17 degrees up. No height
    // term: from up high it judged the horizon air "thin" and left the sky bluer than the hazed skyline (the cutout).
    float e = dot(dirV, UpView);                                  // sin(elevation)
    float f = zta_hazeAmt(1500.0, 62.0) * (1.0 - smoothstep(-0.02, 0.30, e));   // 1.0.48: same far limit as terrain
    return clamp(f, 0.0, HazeH.w);
}
vec3 zta_soften(vec3 c, vec2 uv) {
    // 1.0.50 far-layer blur (Ward 12/02, after Photon): everything past ~150 blocks and the sky right beside it is
    // softened together, so far silhouettes melt into the haze. Foreground (much nearer) samples are left out, so a
    // tree in front of the city stays crisp. Radius grows with distance and with fogBlur.
    if (Haze.a <= 0.0 || g_hand || HazeB.x <= 0.0) return c;
    vec2 px = 1.0 / vec2(textureSize(DiffuseSampler, 0));
    vec3 q;
    bool hit = zta_scene(uv, q);
    float d0 = hit ? length(q) : 1e9;
    float far0 = hit ? smoothstep(150.0, 600.0, d0) : 0.0;
    if (hit && far0 <= 0.0) return c;   // near terrain: untouched
    float R = 4.5 * HazeB.x * (hit ? mix(0.5, 1.0, far0) : 1.0);
    if (!hit) {   // sky: only near far terrain (a quick 4-tap look first, so open sky costs little)
        bool near = false;
        for (int i = 0; i < 4; i++) {
            vec2 o = (i == 0) ? vec2(R, 0.0) : (i == 1) ? vec2(-R, 0.0) : (i == 2) ? vec2(0.0, R) : vec2(0.0, -R);
            if (zta_scene(uv + o * px, q) && length(q) > 150.0) { near = true; break; }
        }
        if (!near) return c;
    }
    vec3 tgt = hit ? (g_hazeTo.r >= 0.0 ? g_hazeTo : Haze.rgb) : c;   // 1.0.51: on a sky pixel, the sky itself
    vec3 acc = c; float tw = 1.0; float farMax = far0;
    for (int i = 0; i < 18; i++) {   // 1.0.52: 3 rings (was 2) for a smoother blur
        float ring = i < 6 ? 0.34 : i < 12 ? 0.67 : 1.0;
        float a = float(i) * 1.0471976 + (i < 6 ? 0.0 : i < 12 ? 0.5236 : 0.2618);
        vec2 su = uv + vec2(cos(a), sin(a)) * R * ring * px;
        if (zta_hand(su)) continue;
        vec3 sc = texture(DiffuseSampler, su).rgb;
        if (zta_scene(su, q)) {
            float d = length(q);
            if (hit && d < d0 * 0.6) continue;           // foreground in front of far terrain: keep it out
            float fs = smoothstep(150.0, 600.0, d);
            if (!hit && fs <= 0.0) continue;             // sky beside NEAR terrain: no blur (tree against sky stays crisp)
            farMax = max(farMax, fs);
            float hf = zta_hazeF(q), mf = zta_mistApprox(q);   // 1.0.52: the samples carry the mist too (no dark line outside a misted skyline)
            sc = mix(sc, tgt, 1.0 - (1.0 - hf) * (1.0 - mf));
        }
        acc += sc; tw += 1.0;
    }
    float k = clamp((hit ? far0 : farMax) * HazeB.x * 0.75, 0.0, 0.9);
    return mix(c, acc / tw, k);
}

// --- 1.0.241 cinematic extras (Ward 12/13: eye adaptation, Purkinje night, distance desaturation, sun-side fog
// warmth, lens dirt, weather grade, health colour drain). Data from NativeLookExtrasMixin in spare uniform slots:
//   BloomK.yzw = sun direction (world; 0 = unknown), HistW.y = rain, HistW.z = thunder, HistW.w = eye adaptation ratio
//   ZtaFx4.z = 1 + sky light at the eye (0 = unknown), ZtaFx4.w = 1 + health fraction (0 = unknown)
// Strengths are the ZX_ constants below (0 = off). Tune live in Dev with the kubejs override + F3+T.
const float ZX_ADAPT = 0.5;    // eye adaptation (1 = full lag; 0 = old instant exposure)  12/15 (Ward: lights seem to update late): 1.0 -> 0.5
const float ZX_GLARE = 0.30;   // extra highlight glare while still dark-adapted (stepping outside)
const float ZX_PURK  = 0.70;   // Purkinje night: dark parts of the picture go blue-grey at night (outdoors only)
const float ZX_DIST  = 0.40;   // distance desaturation
const float ZX_SUNW  = 1.00;   // sun-side fog warmth
const float ZX_DIRT  = 0.35;   // lens dirt lit by bright lights / the sun (1.0.242: helmet visor only)
const float ZX_WX    = 1.00;   // weather grade (rain flatter + cooler, storm darker, clear day a touch warmer)
const float ZX_DRAIN = 0.60;   // health colour drain (starts at 75% health, full at 25%)
bool zx_hasSun() { return dot(BloomK.yzw, BloomK.yzw) > 0.25; }
float zx_day() { return zx_hasSun() ? smoothstep(-0.10, 0.25, BloomK.z) : 1.0; }
float zx_night() { return zx_hasSun() ? 1.0 - smoothstep(-0.18, 0.05, BloomK.z) : 0.0; }
vec3 zx_dirW(vec2 uv) { return normalize(mat3(ViewRotInv) * zta_skyDirV(uv)); }
// fog/haze colour: warmer (golden at low sun) looking toward the sun, a touch cooler looking away. Less in rain.
vec3 zx_hazeTint(vec3 col, vec2 uv) {
    if (ZX_SUNW <= 0.0 || !zx_hasSun() || col.r < 0.0) return col;
    vec3 sun = normalize(BloomK.yzw);
    float s = dot(zx_dirW(uv), sun);
    float k = ZX_SUNW * zx_day() * (1.0 - 0.8 * clamp(HistW.y, 0.0, 1.0));
    if (k <= 0.001) return col;
    float golden = 1.0 - smoothstep(0.12, 0.65, sun.y);
    float to = pow(max(s, 0.0), 3.0) * mix(0.55, 1.0, golden);
    float away = max(-s, 0.0);
    vec3 warm = mix(vec3(1.10, 0.98, 0.86), vec3(1.20, 0.94, 0.74), golden);
    col *= mix(vec3(1.0), warm, to * k);
    col += vec3(0.07, 0.045, 0.015) * pow(max(s, 0.0), 8.0) * k * dot(col, vec3(0.333));
    col *= mix(vec3(1.0), vec3(0.95, 0.985, 1.04), away * k * 0.7);
    return col;
}

vec3 zta_haze(vec3 c, vec2 uv) {
    if (Haze.a <= 0.0) return c;
    if (g_hand) return c;   // your hand / gun: no haze
    vec3 vp;
    float dist, ew;
    bool hit = zta_sceneNb(uv, vp, dist, ew);   // 0.93.9u/1.0.29: DH-gap rule (see zta_sceneNb)
    if (!hit) return c;   // 1.0.49 (Ward: haze only in front of things): the sky keeps its own colour (with the vanilla sky it already fades to the fog colour)
    float f = zta_hazeAmt(dist, HazeH.y + dot(vp, UpView));      // 1.0.48: shared with the sky edge softening
    g_hazeTo = zx_hazeTint(zta_skyBehind(uv, smoothstep(120.0, 450.0, dist)), uv);   // 1.0.51 (1.0.241: + sun-side warmth)
    // 0.93.9v fog blur: the further into the haze, the softer the picture
    float br = HazeB.x * smoothstep(HazeC.x, HazeC.y, dist);   // 1.0.40: own distances, not tied to the haze amount
    if (br > 0.01) {
        vec2 px = 1.0 / vec2(textureSize(DiffuseSampler, 0));
        float r = br * 2.6;
        vec3 acc = c; float tw = 1.0;
        for (int i = 0; i < 6; i++) {
            float a = float(i) * 1.0472 + 0.4;
            vec2 su = uv + vec2(cos(a), sin(a)) * r * px;
            vec3 sq; bool sh = zta_scene(su, sq);
            if (sh && length(sq) < dist * 0.7) continue;   // 0.93.9al: foreground doesn't bleed into the fog (no outline)
            if (!sh) continue;                                // 1.0.29: nor does the sky (a light rim round far terrain)
            if (zta_hand(su)) continue;                       // 0.94.6: nor does your gun/arm (ghost outline round the scope)
            acc += texture(DiffuseSampler, su).rgb; tw += 1.0;
        }
        c = mix(c, acc / tw, clamp(br, 0.0, 1.0));
    }
    // 1.0.241 distance desaturation: far terrain loses colour before the haze takes it (the skyline feels farther away)
    if (ZX_DIST > 0.0) {
        float dl = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(c, vec3(dl) * vec3(0.97, 1.0, 1.04), smoothstep(40.0, 520.0, dist) * ZX_DIST);
    }
    float hz = clamp(f, 0.0, HazeH.w) * max(ew, 0.85);
    g_fogT *= 1.0 - hz;   // 1.0.116
    return mix(c, g_hazeTo, hz);   // 1.0.49: edge pixels get (nearly) the full haze: a part share left a dark line now that sky and haze match
}


// --- 1.0.27 ground mist: drifting banks in low ground, marched along the view ray (Ward: "what's missing from our STALKER look")
float zm_hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float zm_noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(zm_hash(i), zm_hash(i + vec2(1.0, 0.0)), f.x), mix(zm_hash(i + vec2(0.0, 1.0)), zm_hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float zm_fbm(vec2 p) { return zm_noise(p) * 0.55 + zm_noise(p * 2.07 + 17.3) * 0.3 + zm_noise(p * 4.31 - 9.1) * 0.15; }
vec3 zta_mist(vec3 c, vec2 uv) {
    if (Mist.x <= 0.0 || g_hand) return c;
    if (texture(HandSampler, uv).r < 0.9999 && texture(DepthSampler, uv).r > texture(HandSampler, uv).r + 1e-5) return c;   // 1.0.28: belt and braces, your gun
    vec3 vp;
    float dist, ew;
    bool hit = zta_sceneNb(uv, vp, dist, ew);   // 1.0.29: shared DH-gap rule
    if (!hit) return c;   // 1.0.49: no mist on the sky either
    dist = min(dist, MistCam.w);
    vec3 dir = normalize((ViewRotInv * vec4(normalize(vp), 0.0)).xyz);
    // 1.0.35: no per-pixel jitter (that was the grain on near terrain). The height part of the mist is integrated
    // exactly along the ray; the drifting banks are read at 4 fixed points along it (they change over ~30 blocks,
    // so a few steady samples are enough and nothing flickers).
    float H = max(Mist.z, 0.5);
    float odH = zta_mistOd(dir, dist);   // 1.0.52: shared
    float bank = 0.0, bw = 0.0;
    for (int i = 0; i < 4; i++) {
        float t = (float(i) + 0.5) * 0.25 * dist;
        vec3 p = MistCam.xyz + dir * t;
        float d = exp(-max(p.y - Mist.y, 0.0) / H) + 1e-3;
        vec2 q = (p.xz - MistB.zw * MistB.y) * 0.03 + p.y * 0.05;
        bank += smoothstep(0.30, 0.78, zm_fbm(q)) * 1.7 * d;
        bw += d;
    }
    float od = odH * mix(1.0, bank / bw, Mist.w);
    float f = 1.0 - exp(-od * Mist.x);
    // 1.0.28: exactly the horizon colour (slightly greyed) so it meets the sky and DH's fog without a bright rim
    vec3 mc = mix(Haze.rgb, vec3(dot(Haze.rgb, vec3(0.3, 0.59, 0.11))), 0.12);
    // 1.0.52 (Ward 12/02: the mist brought the rim back): on far terrain the mist takes the colour of the sky behind
    // it, like the haze, so a misted skyline can't come out paler than the sky
    float mfar = smoothstep(120.0, 450.0, length(vp));
    if (g_hazeTo.r < 0.0) g_hazeTo = zx_hazeTint(zta_skyBehind(uv, mfar), uv);   // haze off: still find the sky behind
    mc = mix(mc, g_hazeTo, mfar);
    float mz = clamp(f, 0.0, 0.85) * max(ew, 0.85);
    g_fogT *= 1.0 - mz;   // 1.0.116
    return mix(c, mc, mz);
}

// --- SCAVENGER color grade (zone_tactical_anims) ---
uniform vec4 ZtaGradeA;      // saturation, contrast, gamma, strength
uniform vec3 ZtaGradeLift;
uniform vec3 ZtaGradeGain;
uniform vec3 ZtaGradeShadow;
uniform vec3 ZtaGradeHigh;
vec3 zta_grade(vec3 c) {
    if (ZtaGradeA.w <= 0.0005) return c;
    const vec3 L = vec3(0.2126, 0.7152, 0.0722);
    vec3 g = mix(vec3(dot(c, L)), c, ZtaGradeA.x);
    g = g * ZtaGradeGain + ZtaGradeLift * (1.0 - g);
    g = pow(clamp(g, 0.0, 1.0), vec3(max(ZtaGradeA.z, 0.05)));
    float l = dot(g, L);
    g += ZtaGradeShadow * (1.0 - smoothstep(0.0, 0.5, l)) + ZtaGradeHigh * smoothstep(0.45, 1.0, l);
    g = clamp(g, 0.0, 1.0);
    g = mix(g, g * g * (3.0 - 2.0 * g), ZtaGradeA.y);
    return mix(c, clamp(g, 0.0, 1.0), clamp(ZtaGradeA.w, 0.0, 1.0));
}


// --- SCAVENGER zone FX (zone_tactical_anims) ---
uniform vec4 ZtaFx0; // time, radiation, psi, emission
uniform vec4 ZtaFx1; // low health, heartbeat, lens wet, visor dirt
uniform vec4 ZtaFx2; // bloom, fog blur, vignette, aspect
uniform vec4 ZtaFx3; // world fog rgb, auto exposure gain (0.78.7)
uniform vec4 ZtaFx4; // visor wipe progress (0..1, 0 = none) (0.80)
float zfx_h(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
float zfx_n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(zfx_h(i), zfx_h(i + vec2(1.0, 0.0)), f.x), mix(zfx_h(i + vec2(0.0, 1.0)), zfx_h(i + vec2(1.0, 1.0)), f.x), f.y); }
vec3 zfx_src(vec2 uv) { uv = clamp(uv, vec2(0.001), vec2(0.999)); return zta_grade(clamp(applyFilmicTonemap(ZTA_SRC(uv), uv), 0.0, 1.0)); }
vec3 zta_fx(vec3 c, vec2 uv) {
    float t = ZtaFx0.x, rad = ZtaFx0.y, psi = ZtaFx0.z, em = ZtaFx0.w;
    float hp = ZtaFx1.x, beat = ZtaFx1.y, wet = ZtaFx1.z, visor = ZtaFx1.w;
    float ex = ZtaFx3.w;
    float zxAr = HistW.w > 0.01 ? mix(1.0, HistW.w, ZX_ADAPT) : 1.0;   // 1.0.241 eye adaptation (slow exposure / exposure)
    ex *= zxAr;
    if (abs(ex - 1.0) > 0.001) c = clamp(c * ex / (1.0 + (ex - 1.0) * c), 0.0, 1.0);   // 0.93.9al: <1 = rain dimming
    if (zxAr > 1.02) c = clamp(c + (zxAr - 1.0) * ZX_GLARE * (1.0 - ZX_IN_GLARE * g_indoor) * smoothstep(0.45, 1.0, dot(c, vec3(0.2126, 0.7152, 0.0722))) * (1.0 - c), 0.0, 1.0);
    float aspect = max(ZtaFx2.w, 0.1);
    float bloom = ZtaFx2.x, fblur = ZtaFx2.y;
    if (rad + psi + em + hp + wet + visor + ZtaFx2.z + bloom + fblur + ZtaFx4.x <= 0.0005) return c;
    const vec3 L = vec3(0.2126, 0.7152, 0.0722);
    vec2 d = uv - 0.5; float r = length(vec2(d.x * aspect, d.y)) / max(aspect * 0.5, 0.5) * 0.7071;
    vec2 ax = vec2(1.0 / aspect, 1.0);
    if (fblur > 0.001) {
        float fd = distance(c, ZtaFx3.rgb);
        float w = (1.0 - smoothstep(0.06, 0.30, fd)) * fblur;
        if (w > 0.02) {
            vec3 acc = c; float tw = 1.0, rr = 0.0045 * w;
            for (int i = 0; i < 6; i++) {
                float a = float(i) * 1.0472 + 0.3;
                vec3 sc = zfx_src(uv + vec2(cos(a), sin(a)) * rr * ax);
                float sw = 1.0 - smoothstep(0.06, 0.30, distance(sc, ZtaFx3.rgb));   // 0.93.9al: only fog-coloured samples (no dark halo round silhouettes)
                acc += sc * sw; tw += sw;
            }
            c = mix(c, acc / tw, clamp(w, 0.0, 1.0));
        }
    }
    if (bloom > 0.001) {
        vec3 bl = vec3(0.0); float tw = 0.0;
        for (int i = 0; i < 10; i++) {
            bool outer = i >= 5; float a = float(i) * 1.2566 + (outer ? 0.63 : 0.0);
            vec3 sc = zfx_src(uv + vec2(cos(a), sin(a)) * (outer ? 0.018 : 0.007) * ax);
            float l = dot(sc, L); float k = smoothstep(0.62, 0.95, l); float ww = outer ? 0.55 : 1.0;
            bl += sc * k * ww; tw += ww;
        }
        bl /= tw;
        c += bl * bloom * 0.55 * (1.0 - 0.6 * c);
    }
    if (psi > 0.001) {
        float em2 = smoothstep(0.30, 0.95, r);
        if (em2 > 0.001) {
            vec2 w = vec2(sin(t * 0.9 + uv.y * 7.0), cos(t * 0.7 + uv.x * 6.0)) * 0.0022 * psi * em2;
            vec2 ca = d * (0.008 + 0.016 * psi) * psi * em2;
            vec2 u = uv + w;
            vec3 s = vec3(zfx_src(u + ca).r, zfx_src(u).g, zfx_src(u - ca).b);
            c = mix(c, s, clamp(psi * 1.6 * em2, 0.0, 1.0));
        }
    }
    float wipe = ZtaFx4.x, wipeX = wipe * 1.35 - 0.2;
    if (wet > 0.001) {
        vec2 g = vec2(uv.x * aspect, uv.y) * 8.0;
        vec2 id = floor(g); vec2 f = fract(g) - 0.5;
        float h = zfx_h(id + 0.37);
        float life = fract(t * 0.11 + h * 7.0);
        vec2 off = (vec2(zfx_h(id + 3.1), zfx_h(id + 7.7)) - 0.5) * 0.55;
        vec2 q = f - off; q.y += life * life * 0.30 * step(0.55, h);
        float rr = mix(0.07, 0.20, zfx_h(id + 1.3)) * (1.0 - life * 0.5);
        float m = (1.0 - smoothstep(rr * 0.65, rr, length(q))) * step(h, wet * 0.85 + 0.05) * (1.0 - smoothstep(0.75, 1.0, life));
        if (wipe > 0.0) m *= smoothstep(wipeX - 0.02, wipeX + 0.04, uv.x + (uv.y - 0.5) * 0.25);
        if (m > 0.0) { vec3 refr = zfx_src(uv - q * vec2(1.0 / aspect, 1.0) / 8.0 * 1.8); c = mix(c, refr * 1.06 + 0.02, m * 0.85); }
    }
    if (wipe > 0.0 && wipe < 1.0) {
        float dx = uv.x + (uv.y - 0.5) * 0.25 - wipeX;
        float band = exp(-dx * dx * 900.0);
        vec3 sm = zfx_src(uv + vec2(0.012, 0.0)) * 0.5 + zfx_src(uv - vec2(0.012, 0.0)) * 0.5;
        c = mix(c, sm, smoothstep(-0.08, 0.0, dx) * (1.0 - smoothstep(0.0, 0.03, dx)) * 0.6);
        c *= 1.0 - band * 0.55;
    }
    if (visor > 0.001) {
        vec2 a = vec2(uv.x * aspect, uv.y);
        float dn = zfx_n(a * 5.0) * 0.5 + zfx_n(a * 13.0 + 7.0) * 0.3 + zfx_n(a * 37.0 + 3.0) * 0.2;
        float dirt = smoothstep(0.52, 0.82, dn) * (0.35 + 0.65 * smoothstep(0.15, 0.55, r));
        float lum = dot(c, L);
        c += dirt * visor * smoothstep(0.55, 1.0, lum) * vec3(1.0, 0.96, 0.88) * 0.24;
        c *= 1.0 - dirt * visor * 0.05;
    }
    if (em > 0.001) {
        float pulse = 0.5 + 0.5 * sin(t * 1.7);
        float lum = dot(c, L);
        c = mix(c, vec3(lum * 1.25, lum * 0.36, lum * 0.30), clamp(em * (0.28 + 0.22 * pulse), 0.0, 1.0));
        c *= 1.0 - em * 0.20 * (1.0 - pulse) * smoothstep(0.25, 0.85, r);
    }
    if (hp > 0.001) {
        float lum = dot(c, L);
        c = mix(c, vec3(lum), clamp(hp * 0.55, 0.0, 1.0));
        float v = smoothstep(0.28 - 0.10 * beat * hp, 0.90, r);
        c *= 1.0 - v * clamp(hp * (0.55 + 0.25 * beat), 0.0, 0.92);
        c = mix(c, c * vec3(1.06, 0.88, 0.88), hp * beat * 0.3);
    }
    float gr = max(rad, em * 0.6);
    if (gr > 0.001) {
        float n = zfx_h(floor(uv * vec2(1280.0 * aspect, 1280.0) * 0.5) + fract(t * 13.37) * 97.0) - 0.5;
        float lum = dot(c, L);
        c += n * gr * 0.17 * (0.30 + lum);
        c = mix(c, vec3(dot(c, L)), clamp(rad * 0.25, 0.0, 1.0));
        c *= 1.0 - rad * 0.08 * step(0.90, zfx_h(vec2(floor(t * 11.0), 3.7)));
    }
    c *= 1.0 - ZtaFx2.z * smoothstep(0.35, 1.0, r);
    return clamp(c, 0.0, 1.0);
}


// 1.0.241 weather grade, Purkinje night, health colour drain
float zx_sky() { return ZtaFx4.z > 0.5 ? clamp(ZtaFx4.z - 1.0, 0.0, 1.0) : 0.0; }
float zx_health() { return ZtaFx4.w > 0.5 ? clamp(ZtaFx4.w - 1.0, 0.0, 1.0) : 1.0; }
vec3 zx_extras(vec3 c, vec2 uv) {
    const vec3 L = vec3(0.2126, 0.7152, 0.0722);
    float sky = zx_sky();
    float rain = clamp(HistW.y, 0.0, 1.0), thun = clamp(HistW.z, 0.0, 1.0);
    if (ZX_WX > 0.0) {
        float w = rain * mix(0.4, 1.0, sky) * ZX_WX;
        if (w > 0.001) {
            float l = dot(c, L);
            c = mix(c, vec3(l), 0.22 * w);                          // flatter colour
            c *= mix(vec3(1.0), vec3(0.95, 0.985, 1.04), w);         // cooler
            c = mix(c, c * 0.88 + 0.035, 0.5 * w);                   // lifted blacks, softer highlights
        }
        float st = thun * mix(0.4, 1.0, sky) * ZX_WX;
        if (st > 0.001) {
            float l = dot(c, L);
            c *= 1.0 - 0.12 * st;                                    // storm: darker
            c = mix(c, vec3(l) * vec3(0.92, 1.0, 0.97), 0.15 * st);  // grey-green
        }
        float clr = (1.0 - rain) * zx_day() * sky * ZX_WX * 0.5;
        if (clr > 0.001) {
            float l = dot(c, L);
            c = mix(vec3(l), c, 1.0 + 0.10 * clr) * mix(vec3(1.0), vec3(1.03, 1.0, 0.97), clr);   // clear day: a touch warmer, richer
        }
    }
    if (ZX_PURK > 0.0) {
        float pk = zx_night() * sky * ZX_PURK;
        if (pk > 0.001) {
            float l = dot(c, L);
            vec3 scot = vec3(l) * vec3(0.78, 0.92, 1.18) * 1.08;
            c = mix(c, scot, clamp(pk * (1.0 - smoothstep(0.03, 0.30, l)), 0.0, 0.85));
        }
    }
    if (ZX_DRAIN > 0.0) {
        float dr = (1.0 - smoothstep(0.25, 0.75, zx_health())) * ZX_DRAIN;
        if (dr > 0.001) {
            c = mix(c, vec3(dot(c, L)), dr);
            c *= 1.0 - 0.08 * dr;
        }
    }
    return clamp(c, 0.0, 1.0);
}
// 1.0.241 lens dirt: smudges on the lens light up near bright lights (the bloom) and when looking toward the sun
vec3 zx_lensDirt(vec3 c, vec2 uv, float glowL) {
    if (ZX_DIRT <= 0.0 || g_hand || ZtaFx1.w <= 0.001) return c;   // 1.0.242: only while a visor helmet is worn (ZtaFx1.w = visor, eased)
    float sunA = 0.0;
    if (zx_hasSun()) sunA = pow(max(dot(zx_dirW(uv), normalize(BloomK.yzw)), 0.0), 18.0) * zx_day() * (1.0 - 0.8 * clamp(HistW.y, 0.0, 1.0));
    float light = (glowL * 1.4 + sunA * 0.55) * clamp(ZtaFx1.w, 0.0, 1.0);
    if (light <= 0.002) return c;
    float aspect = max(ZtaFx2.w, 0.1);
    vec2 a = vec2(uv.x * aspect, uv.y);
    float blot = smoothstep(0.55, 0.85, zfx_n(a * 3.1 + 11.0) * 0.6 + zfx_n(a * 7.3 - 4.0) * 0.4);
    float spk = smoothstep(0.80, 0.95, zfx_n(a * 41.0 + 2.0));
    float ring = smoothstep(0.62, 0.70, zfx_n(a * 9.0 + 31.0)) * (1.0 - smoothstep(0.70, 0.80, zfx_n(a * 9.0 + 31.0)));
    float dirt = blot * 0.7 + spk * 0.5 + ring * 0.6;
    return clamp(c + dirt * min(light, 1.2) * vec3(1.0, 0.95, 0.86) * ZX_DIRT * (1.0 - c), 0.0, 1.0);
}


vec3 zta_debug(int m, vec2 uv) {
    float d = texture(DepthSampler, uv).r;
    float hand = texture(HandSampler, uv).r;
    int mode = int(HazeH.x + 0.5);
    float dd = (mode & 1) != 0 ? texture(DhDepthSampler, uv).r : -1.0;
    bool dhEmpty = (mode & 4) != 0 ? dd <= 0.00001 : dd >= 0.99999;
    if (m == 1) {   // red = Minecraft depth hit, green = DH depth hit, blue = hand mask
        return vec3(d < 0.99999 ? 1.0 : 0.0, (mode & 1) != 0 && !dhEmpty ? 1.0 : 0.0, zta_hand(uv) ? 1.0 : 0.0);
    }
    vec3 vp;
    bool hit = zta_scene(uv, vp);
    float dist = hit ? length(vp) : 0.0;
    if (m == 2) return vec3(fract(dist / 64.0), fract(dist / 512.0), hit ? 0.0 : 1.0);   // distance bands
    return vec3(0.0);
}


// --- 1.0.244 our own ambient occlusion (Ward 12/13: indoors looked flat; LTBA's AO rendered oddly) ---
// Screen-space, from Minecraft's depth (taken before the hand pass): soft shading in creases, under furniture, along
// wall/floor edges. Skips your hand/gun, the sky and Distant Horizons terrain, fades out with distance (and under the
// haze, which comes after), and is weaker on brightly lit pixels so lamp pools and sunlit spots stay clean.
// Off in performance mode (haze and bloom both off). Tune live: edit these in the kubejs override + F3+T.
const float ZX_AO      = 0.85;   // strength (0 = off)
const float ZX_AO_R    = 0.80;   // reach in blocks
const float ZX_AO_FAR  = 40.0;   // fully faded by this distance (blocks)
const float ZX_AO_LIT  = 0.70;   // how much brightly lit pixels are spared (0 = not at all)
vec3 zao_vp(vec2 uv) { return zta_viewpos(InvProj, texture(DepthSampler, uv).r * 2.0 - 1.0, uv); }
float zta_ao(vec2 uv, vec3 col) {
    float d0 = texture(DepthSampler, uv).r;
    if (d0 >= 0.99999) return 1.0;
    vec3 p = zta_viewpos(InvProj, d0 * 2.0 - 1.0, uv);
    float dist = length(p);
    float fade = 1.0 - smoothstep(ZX_AO_FAR * 0.4, ZX_AO_FAR, dist);
    if (fade <= 0.0) return 1.0;
    vec2 px = 1.0 / vec2(textureSize(DepthSampler, 0));
    // normal from the nearer neighbour on each axis (no dark halos along depth edges)
    vec3 pr = zao_vp(uv + vec2(px.x, 0.0)), pl = zao_vp(uv - vec2(px.x, 0.0));
    vec3 pu = zao_vp(uv + vec2(0.0, px.y)), pd = zao_vp(uv - vec2(0.0, px.y));
    vec3 dx = abs(pr.z - p.z) < abs(pl.z - p.z) ? pr - p : p - pl;
    vec3 dy = abs(pu.z - p.z) < abs(pd.z - p.z) ? pu - p : p - pd;
    vec3 n = normalize(cross(dx, dy));
    if (dot(n, p) > 0.0) n = -n;
    // how big ZX_AO_R blocks is on screen at this depth
    vec3 p2 = zta_viewpos(InvProj, d0 * 2.0 - 1.0, uv + vec2(0.01, 0.0));
    float perUv = length(p2 - p) / 0.01;
    float rx = clamp(ZX_AO_R / max(perUv, 1e-4), 3.0 * px.x, 0.10);
    float aspect = px.y / px.x;
    float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    float bias = 0.12 + 0.004 * dist;
    float occ = 0.0;
    for (int i = 0; i < 12; i++) {
        float t = (float(i) + ign) / 12.0;
        float a = t * 6.2831853 * 4.618 + ign * 6.2831853;
        vec2 o = vec2(cos(a), sin(a) * aspect) * rx * mix(0.12, 1.0, t * t);
        vec2 su = uv + o;
        if (su.x <= 0.0 || su.y <= 0.0 || su.x >= 1.0 || su.y >= 1.0) continue;
        float sd = texture(DepthSampler, su).r;
        if (sd >= 0.99999) continue;
        vec3 v = zta_viewpos(InvProj, sd * 2.0 - 1.0, su) - p;
        float len = length(v);
        if (len < 1e-4) continue;
        float range = 1.0 - smoothstep(ZX_AO_R * 0.9, ZX_AO_R * 1.8, len);   // far-away geometry in front doesn't count
        occ += max(0.0, dot(v / len, n) - bias) * range;
    }
    occ /= 12.0;
    float ao = clamp(1.0 - ZX_AO * occ * 1.7, 0.3, 1.0);
    float lit = smoothstep(0.30, 0.75, dot(col, vec3(0.2126, 0.7152, 0.0722)));
    return mix(1.0, ao, fade * (1.0 - ZX_AO_LIT * lit));
}

float g_glowL = 0.0;
void main() {
    ztaTrusted = HazeB.z > 0.5 && zta_maskTrusted();
    int dbg = int(HazeB.y + 0.5);
    if (dbg > 0) { fragColor = vec4(zta_debug(dbg, texCoord), 1.0); return; }
    g_hand = zta_hand(texCoord);
    vec3 c = texture(DiffuseSampler, texCoord).rgb;
    // 1.0.106: your hand/gun as the hand pass drew it (a full-screen pass from another mod may have run in between)
    if (ZtaFx4.y > 0.5 && g_hand && HazeB.z > 0.5 && ztaTrusted && texture(MaskSampler, texCoord).a > 0.85) c = texture(MaskSampler, texCoord).rgb;
    // 1.0.121: Distant Horizons terrain in the sun's shadow (screen-space, worked out in the rays pass, alpha = lit)
    // 1.0.122: also real chunks whose sun is blocked by DH terrain; darker (0.42) to match normal sun shadows
    // 1.0.125: OFF (Ward 12/08: screen-space shading of far terrain gave false shadow wedges that move with the view;
    // the shaft fix in native_rays (sun behind DH terrain) stays). Kept for reference, switched off with 'false &&'.
    if (false && Rays.x > 0.0 && !g_hand) {
        vec3 dvp;
        if (zta_scene(texCoord, dvp)) {
            float lit = clamp(zb_up4(RaysSampler, texCoord).a, 0.0, 1.0);
            c *= mix(0.5, 1.0, lit);   // 1.0.123: matches normal sun shadows (strength 0.85 x fill 0.6)
        }
    }
    if (ZX_AO > 0.0 && !g_hand && (Haze.a > 0.0 || BloomK.x > 0.0)) c *= zta_ao(texCoord, c);   // 1.0.244
    c = zta_haze(c, texCoord);
    c = zta_soften(c, texCoord);   // 1.0.33
    c = zta_mist(c, texCoord);
    if (ZtaFx4.z > 0.5) g_indoor = (1.0 - smoothstep(0.86, 0.99, zx_sky())) * smoothstep(0.20, 0.50, zx_sky()) * zx_day() * (1.0 - 0.5 * clamp(HistW.y, 0.0, 1.0));   // 12/15
    c = zta_rays(c, texCoord);
    c = zta_beams(c, texCoord);
    c = zta_flareGlow(c, texCoord);   // 1.0.254
    if (BloomK.x > 0.0) {
        // 1.0.116: tent upsample (9 bilinear taps) instead of one stretched texel = no square blobs
        vec3 b = (zb_up(BloomA, texCoord) * 0.14 + zb_up(BloomB, texCoord) * 0.42 + zb_wide(BloomB, texCoord) * 1.85) * 0.85;   /* 12/15 override: core 0.22/0.55 -> 0.14/0.42, wide 1.7 -> 1.85 (softer, blurrier) */   /* 1.0.240: tight core down (0.45/0.9 -> 0.22/0.55), wide halo up (1.4 -> 1.7), all x0.85 */   /* 1.0.235: 1.1 -> 1.4 */   // 1.0.232: + wide blur layer (1.0.233: 0.8 -> 1.1)
        // 1.0.97 (Ward 12/04: strong bloom turned every light white): coloured bloom. The glow keeps (and slightly
        // deepens) the colour of what's glowing, its brightness rolls off instead of piling up, and it's laid over the
        // picture so a lit area tints toward the light's colour rather than clipping to white.
        float bL = dot(b, vec3(0.2126, 0.7152, 0.0722));
        b = max(mix(vec3(bL), b, 1.6), 0.0);
        vec3 bk = b * BloomK.x;
        float kL = dot(bk, vec3(0.2126, 0.7152, 0.0722));
        bk *= (kL > 1e-4) ? (kL / (1.0 + kL)) / kL * 1.25 : 1.0;
        // 1.0.116: your hand/gun gets no glow from the sky behind it; glow on fogged pixels is softened
        // (it was taken before the haze/mist and pasted over them at full strength)
        bk *= g_hand ? 0.0 : mix(0.4, 1.0, g_fogT);
        bk *= 1.0 - ZX_IN_BLOOM * g_indoor;   // 12/15: window glow indoors by day
        c = c + bk * (1.0 - c) * (1.0 - 0.35 * dot(c, vec3(0.333)));
        g_glowL = dot(bk, vec3(0.2126, 0.7152, 0.0722));   // 1.0.241: lens dirt
    }
    c = zta_fx(zta_grade(clamp(c, 0.0, 1.0)), texCoord);
    c = zx_lensDirt(zx_extras(c, texCoord), texCoord, g_glowL);   // 1.0.241
    // 0.93.9z: Distant Horizons' outlines wobble by a pixel every frame; while you stand still, average the far
    // picture with the last frame so the haze edges stop flickering (near terrain and your hand are untouched).
    if (HistW.x > 0.01 && !g_hand) {
        vec3 vp;
        bool hit = zta_scene(texCoord, vp);
        float far = hit ? smoothstep(40.0, 80.0, length(vp)) : 1.0;
        c = mix(c, texture(HistSampler, texCoord).rgb, HistW.x * far);
    }
    fragColor = vec4(c, 1.0);
}
