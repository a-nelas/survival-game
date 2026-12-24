// The drawn look: dark ink crossed with a printed comic.
// The scene is drawn once into three pictures (light, surface direction + distance, own colour + number),
// then "print" turns light into flat steps, dots and pen strokes, and "press" adds ink lines and misprinted colours.
import * as T from 'three';

const quad = new T.Mesh(new T.PlaneGeometry(2, 2)), eye = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false;
const vert = 'varying vec2 uv_;void main(){uv_=uv;gl_Position=vec4(position.xy,0.,1.);}';
const common = `
precision highp float; varying vec2 uv_; uniform vec2 res; uniform float s;
float h1(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}`;

const print = new T.ShaderMaterial({
  depthTest: false, depthWrite: false, vertexShader: vert,
  uniforms: { tC: { value: null }, tN: { value: null }, tA: { value: null }, res: { value: new T.Vector2() }, s: { value: 1 }, moon: { value: new T.Vector3() }, fl: { value: [0, 1, 2, 3].map(() => new T.Vector4()) }, fc: { value: [0, 1, 2, 3].map(() => new T.Color()) } },
  fragmentShader: common + `
uniform sampler2D tC,tN,tA; uniform vec4 fl[4]; uniform vec3 fc[4]; uniform vec3 moon;
vec3 gam(vec3 x){return pow(clamp(x,0.,1.),vec3(1./2.2));}
vec3 tone(vec3 x){return gam((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14));}
float far(vec4 n){return n.w>0.?n.w:60.;}
vec3 lit(vec2 u){vec3 c=min(texture2D(tC,u).rgb,vec3(30.));float k=1.-exp(-max(far(texture2D(tN,u))-4.,0.)*.05);return tone(mix(c,vec3(.010,.010,.030),k)*1.6);}
float dots(vec2 p,float q){vec2 a=vec2(p.x+p.y,p.x-p.y)/1.414/q;return length(a-floor(a+.5));}
void main(){
  vec2 px=1./res,P=uv_*res; vec4 n=texture2D(tN,uv_),a=texture2D(tA,uv_); float z=far(n); bool sky=a.a<.02,em=!sky&&dot(n.xyz,n.xyz)<.2;
  vec3 x=lit(uv_); float o=1.3*s; vec3 b=x*2.+lit(uv_+px*vec2(o,0))+lit(uv_-px*vec2(o,0))+lit(uv_+px*vec2(0,o))+lit(uv_-px*vec2(0,o)); b/=6.;
  float l=lum(b),red=clamp((x.r-2.*max(x.g,x.b))/max(x.r,.04),0.,1.); l=clamp(l*(1.+1.5*red),0.,1.);
  float rg=(vn(P/(20.*s))-.5)*.10*smoothstep(11.,4.,z)+(vn(P/(4.*s)+7.)-.5)*.035;
  vec3 al=gam(a.rgb),hue=x/max(max(x.r,max(x.g,x.b)),.03),an=clamp(al/max(max(al.r,max(al.g,al.b)),.15),0.,1.); float w=.48;
  vec3 c=w*hue+(1.-w)*an*sqrt(hue); float m=lum(c); c=clamp(m+(c-m)*1.6,0.,1.);
  float k0=smoothstep(.132,.152,l+rg*.8),k1=smoothstep(.335,.36,l+rg),k2=smoothstep(.635,.66,l+rg);
  vec3 deep=vec3(.018,.017,.028),ink=deep+(vec3(.075,.020,.165)-deep)*(.35+.65*smoothstep(0.,.10,l));
  vec3 y=ink+c*(.27*k0+.25*k1+.34*k2)*1.18+smoothstep(.03,.15,l)*(1.-k0)*vec3(.11,.025,.20);
  float r=dots(P,8.2*s),t=smoothstep(.15,.66,l+rg*.4),f=smoothstep(.05,-.05,r-(.08+.54*t)),mid=k0*(1.-k2); y+=c*mid*(f*.31-(1.-f)*.12);
  y+=k2*smoothstep(.05,-.05,dots(P+vec2(4.*s,0),8.2*s)-.30*smoothstep(.72,1.,l))*.11;
  float q=(P.x*.75-P.y*.66)/(8.2*s)+(vn(P/(40.*s))-.5)*1.5,h=abs(q-floor(q+.5)); y*=1.-smoothstep(.25,.16,h)*smoothstep(.05,0.,abs(l+rg-.175)-.035)*.88;
  if(a.a>.25)y+=c*.2*smoothstep(.15,.07,h)*smoothstep(.035,0.,abs(l+rg*.6-.095)-.020);
  if(sky){float v=uv_.y;y=mix(vec3(.055,.030,.17),vec3(.020,.018,.075),v)+vec3(.05,.03,.12)*smoothstep(.05,-.05,dots(P,14.*s)-.38*(1.-v));float d=length((uv_-moon.xy)*res)/res.y;y=mix(y,vec3(.96,.92,.74),smoothstep(moon.z,moon.z-.004,d));y+=vec3(.42,.36,.42)*smoothstep(.04,-.04,dots(P,14.*s)-.5*exp(-max(d-moon.z,0.)*16.))*step(moon.z,d);}
  if(em)y=tone(texture2D(tC,uv_).rgb*.55);
  else for(int i=0;i<4;i++)if(fl[i].z>0.){ // printed glow round a flame that can be seen
    vec4 v=texture2D(tN,fl[i].xy);if(v.w>0.&&v.w<fl[i].w-.12)continue;
    float d=length((uv_-fl[i].xy)*res)/(fl[i].z*res.y),g=exp(-d*1.15)*.62; float K=smoothstep(.04,-.04,dots(P,13.*s)-g)*smoothstep(.05,.09,g);y=mix(y*(1.-K*.5),y+fc[i]*.62,K);}
  gl_FragColor=vec4(clamp(y,0.,1.),l);
}` });

const press = new T.ShaderMaterial({
  depthTest: false, depthWrite: false, vertexShader: vert,
  uniforms: { tP: { value: null }, tN: { value: null }, tA: { value: null }, res: { value: new T.Vector2() }, s: { value: 1 }, warn: { value: 0 } },
  fragmentShader: common + `
uniform sampler2D tP,tN,tA; uniform float warn;
float man(vec2 u){return step(.25,texture2D(tA,u).a);}
float far(vec2 u){float w=texture2D(tN,u).w;return w>0.?w:60.;}
void main(){
  vec2 px=1./res,P=uv_*res; vec4 p=texture2D(tP,uv_),n=texture2D(tN,uv_),a=texture2D(tA,uv_); vec3 y=p.rgb; float z=n.w>0.?n.w:60.,me=step(.25,a.a); bool em=a.a>.02&&dot(n.xyz,n.xyz)<.2;
  float k=smoothstep(4.6,9.,z)*.76,o=6.*s,q=2.*s;
  vec3 far3=vec3(texture2D(tP,uv_+px*vec2(o,-1)).r,y.g,texture2D(tP,uv_-px*vec2(o,-1)).b),near3=vec3(texture2D(tP,uv_+px*vec2(q,0)).r,y.g,texture2D(tP,uv_-px*vec2(q,0)).b);
  if(!em){y=mix(y,far3,k);y=mix(y,near3,.5);}
  // lines: thick round people, thin and uneven inside
  float wob=.55+.9*vn(P/(38.*s)),ol=0.,il=0.; float R=3.0*s,Q=.95*s*(.75+.5*wob);
  for(int i=0;i<12;i++){float t=float(i)*.5236;vec2 d=vec2(cos(t),sin(t))*px;ol+=abs(man(uv_+d*R)-me);}
  ol=smoothstep(.5,3.,ol);
  for(int i=0;i<4;i++){vec2 d=(i==0?vec2(1,0):i==1?vec2(0,1):i==2?vec2(.7,.7):vec2(.7,-.7))*Q*px;
    vec4 n1=texture2D(tN,uv_+d),n2=texture2D(tN,uv_-d),a1=texture2D(tA,uv_+d),a2=texture2D(tA,uv_-d),m1=texture2D(tN,uv_+d*2.),m2=texture2D(tN,uv_-d*2.); // a real edge is still there one step further out, a stray dot is not
    float b1=texture2D(tA,uv_+d*2.).a,b2=texture2D(tA,uv_-d*2.).a;
    float z1=n1.w>0.?n1.w:60.,z2=n2.w>0.?n2.w:60.,zz=min(z1,z2);
    il=max(il,smoothstep(.035,.07,min(abs(z1+z2-2.*z),abs(m1.w-m2.w)+abs(z1-z2))/zz)); il=max(il,smoothstep(.55,.95,min(distance(n1.xyz,n2.xyz),distance(m1.xyz,m2.xyz)))*(me>.5?.75:1.)*smoothstep(16.,6.,z)); il=max(il,smoothstep(.012,.03,min(abs(a1.a-a2.a),abs(b1-b2)))*.95);}
  il*=smoothstep(.25,.75,wob+.25);
  float ln=em?0.:clamp(max(ol,il*.95),0.,1.); y=mix(y,vec3(.018,.014,.030),ln);
  // coloured light along the edge of a person, only where light really falls
  if(me>.5&&!em){float lt=smoothstep(.06,.18,p.a),e=(1.-ln)*lt,w=6.5*s;float rr=(1.-man(uv_+vec2(w*px.x,0)))*smoothstep(.15,.35,n.x),ll=(1.-man(uv_-vec2(w*px.x,0)))*smoothstep(-.15,-.35,n.x);
    y+=rr*e*mix(vec3(0.,.72,.92),vec3(1.,.10,.10),warn)*.8+ll*e*mix(vec3(1.,.12,.50),vec3(1.,.10,.10),warn)*.72;}
  gl_FragColor=vec4(clamp(y,0.,1.),1.);
}` });

/** let a material write its direction, distance, own colour and number next to its light. n: 0 to 1, above .25 is a person */
export function inked(m, n, glow = false) {
  m.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', 'layout(location=1) out highp vec4 gN;\nlayout(location=2) out highp vec4 gA;\n#include <common>')
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>\ngN=vec4(${glow ? 'vec3(0.)' : 'normal'},vViewPosition.z);gA=vec4(diffuseColor.rgb,${n.toFixed(4)});`);
  };
  m.customProgramCacheKey = () => 'ink' + n.toFixed(4) + glow; return m;
}

export class Ink {
  constructor(ren) {
    this.ren = ren;
    this.rt = new T.WebGLRenderTarget(4, 4, { count: 3, samples: 4, type: T.HalfFloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter });
    this.rt.textures[0].minFilter = this.rt.textures[0].magFilter = T.LinearFilter; this.rt.textures[2].type = T.UnsignedByteType;
    this.mid = new T.WebGLRenderTarget(4, 4, { depthBuffer: false });
  }
  size(w, h, dpr) {
    this.rt.setSize(w, h); this.mid.setSize(w, h); const s = Math.max(h / 900, .8 * dpr);
    for (const m of [print, press]) { m.uniforms.res.value.set(w, h); m.uniforms.s.value = s; }
  }
  /** flames: up to 4 of {p: place, r: size in metres, c: colour, on} */
  render(scene, cam, flames, moonAt, warn) {
    const { ren, rt, mid } = this, u = print.uniforms, v = new T.Vector3(), px = 1 / (2 * Math.tan(cam.fov * Math.PI / 360));
    for (let i = 0; i < 4; i++) {
      const f = flames[i]; if (!f?.on) { u.fl.value[i].set(0, 0, 0, 0); continue; }
      v.copy(f.p).applyMatrix4(cam.matrixWorldInverse); const d = -v.z; v.copy(f.p).project(cam); u.fl.value[i].set(v.x / 2 + .5, v.y / 2 + .5, d > .1 ? f.r * px / d : 0, d); u.fc.value[i].copy(f.c);
    }
    v.copy(moonAt).project(cam); u.moon.value.set(v.x / 2 + .5, v.y / 2 + .5, .055);
    ren.setClearColor(0, 0); ren.setRenderTarget(rt); ren.clear(); ren.render(scene, cam);
    u.tC.value = rt.textures[0]; u.tN.value = rt.textures[1]; u.tA.value = rt.textures[2]; quad.material = print; ren.setRenderTarget(mid); ren.render(quad, eye);
    const w = press.uniforms; w.tP.value = mid.texture; w.tN.value = rt.textures[1]; w.tA.value = rt.textures[2]; w.warn.value = warn; quad.material = press; ren.setRenderTarget(null); ren.render(quad, eye);
  }
}
