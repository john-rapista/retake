/* Retake engine: WebGL2 colour, masks, cut-out, warp */
const PK=['ex','co','hi','sh','te','ti','sa','cl','sm','sp','bl'];           // settings a mask can change
const GK=['wh','bk','vi','dz','fa','vg','gr','gw'];                          // whole-photo settings
const NM=8;
const P3=(()=>{try{const c=document.createElement('canvas');c.width=c.height=1;const x=c.getContext('2d',{colorSpace:'display-p3'});return x.getContextAttributes&&x.getContextAttributes().colorSpace==='display-p3'&&'drawingBufferColorSpace' in WebGL2RenderingContext.prototype&&'unpackColorSpace' in WebGL2RenderingContext.prototype}catch(e){return false}})();
const mk=(w,h)=>{const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));return c};
const c2=(c,read)=>c.getContext('2d',Object.assign({willReadFrequently:!!read},P3?{colorSpace:'display-p3'}:{}));
const free=c=>{if(c){c.width=c.height=1}};
const clamp=(v,a,b)=>v<a?a:v>b?b:v;

const VS=`#version 300 es
in vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;
const FS=`#version 300 es
precision highp float;precision highp int;precision highp sampler3D;
uniform sampler2D S,G,C,W,U;uniform sampler3D L;
${[...Array(NM)].map((_,i)=>`uniform sampler2D K${i};`).join('')}
uniform mat3 M;uniform vec4 R;uniform vec2 res,px,cropPx;uniform float unit;
uniform float A[${PK.length}],B[${GK.length}],MA[${NM*PK.length}],MI[${NM}],MO[${NM}];uniform int mn,show,bgm,cut;
uniform vec3 mix8[8],gr3[3];uniform float lutA,lutN,bgBlur;uniform int useMix,useW,raw,useU;
out vec4 o;
float lum(vec3 c){return dot(c,vec3(.2627,.678,.0593));}
vec3 lin(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));}
vec3 enc(vec3 c){c=max(c,0.);return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));}
float enc1(float c){c=max(c,0.);return c<.0031308?c*12.92:1.055*pow(c,1./2.4)-.055;}
float lin1(float c){return c<.04045?c/12.92:pow((c+.055)/1.055,2.4);}
vec3 rgb2hsv(vec3 c){vec4 K=vec4(0.,-1./3.,2./3.,-1.);vec4 p=mix(vec4(c.bg,K.wz),vec4(c.gb,K.xy),step(c.b,c.g));vec4 q=mix(vec4(p.xyw,c.r),vec4(c.r,p.yzx),step(p.x,c.r));float d=q.x-min(q.w,q.y);return vec3(abs(q.z+(q.w-q.y)/(6.*d+1e-6)),d/(q.x+1e-6),q.x);}
vec3 hue(float h){return clamp(abs(fract(h+vec3(0.,2./3.,1./3.))*6.-3.)-1.,0.,1.);}
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float subj(vec2 u){return useU==1?texture(U,u).a:1.;}
void main(){
 vec2 f=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y)/res;vec2 q=R.xy+f*R.zw;
 vec3 h=M*vec3(q,1.);vec2 u=h.xy/h.z;
 if(useW==1)u+=texture(W,u).rg;
 vec4 s0=texture(S,u);vec3 c=s0.rgb;float al=s0.a;
 if(raw==1){o=vec4(c*al,al);return;}
 float P[${PK.length}];for(int i=0;i<${PK.length};i++)P[i]=A[i];
 float mv[${NM}];
 ${[...Array(NM)].map((_,i)=>`mv[${i}]=${i}<mn?texture(K${i},u).a:0.;`).join('\n ')}
 for(int k=0;k<mn;k++){if(MI[k]>.5)mv[k]=1.-mv[k];mv[k]*=MO[k];for(int i=0;i<${PK.length};i++)P[i]+=mv[k]*MA[k*${PK.length}+i];}
 float su=subj(u);
 // lens blur (whole photo, masks, or behind the subject)
 float bw=bgm==1?bgBlur*(1.-su):0.;float br=clamp(max(P[10],0.)+bw,0.,1.);
 if(br>.004){float rad=br*br*unit*70.+br*unit*6.;float lod=max(0.,log2(rad/px.x/5.));vec3 a=vec3(0.);float w=0.;float rot=hash(gl_FragCoord.xy)*6.283;
  for(int i=0;i<56;i++){float t=(float(i)+.5)/56.;float an=float(i)*2.39996+rot;vec2 v=u+vec2(cos(an),sin(an))*sqrt(t)*rad*vec2(px.x/max(px.x,1e-9),px.y/px.x);
   v=clamp(v,0.,1.);vec3 e=textureLod(S,v,lod).rgb;float g=bgm==1?max(1.-subj(v),.002):1.;g*=1.+4.*pow(lum(e),6.);a+=e*g;w+=g;}
  a/=w;c=mix(c,a,smoothstep(0.,.06,br));}
 // smoothing that keeps edges
 float sm=clamp(P[8],0.,1.);
 if(sm>.004){float st=unit*(1.2+sm*3.2);vec3 a=c;float w=1.;float sg=.012+.055*sm;for(int i=0;i<28;i++){float t=(float(i)+.5)/28.;float an=float(i)*2.39996;vec2 d=vec2(cos(an),sin(an))*sqrt(t)*st*2.4;d.y*=px.y/px.x;vec3 e=texture(S,u+d).rgb;vec3 x=e-s0.rgb;float g=exp(-dot(x,x)/(2.*sg*sg*3.));a+=e*g;w+=g;}c=mix(c,a/w,min(1.,sm*1.6));}
 // sharpen
 float sp=P[9];if(abs(sp)>.004){float r=max(px.x,unit*.8);vec2 d=vec2(r,r*px.y/px.x);vec3 n=(texture(S,u+vec2(d.x,0.)).rgb+texture(S,u-vec2(d.x,0.)).rgb+texture(S,u+vec2(0.,d.y)).rgb+texture(S,u-vec2(0.,d.y)).rgb+texture(S,u+d).rgb+texture(S,u-d).rgb+texture(S,u+vec2(d.x,-d.y)).rgb+texture(S,u+vec2(-d.x,d.y)).rgb)/8.;float e=lum(s0.rgb-n);float th=sp>0.?smoothstep(.004,.03,abs(e)):1.;c+=clamp(e*sp*2.2*th,-.18,.18);}
 float L0=lum(s0.rgb);vec2 gd=texture(G,u).rg;float base=clamp(gd.x*L0+gd.y,0.,1.);
 float ex=P[0]*2.5;
 vec3 l=lin(max(c,0.))*exp2(ex);
 float te=P[4],ti=P[5];vec3 wb=vec3(1.+.32*te+.1*ti,1.-.2*ti+.02*te,1.-.38*te+.1*ti);wb/=lum(wb);l*=wb;c=enc(l);
 float bE=enc1(lin1(base)*exp2(ex));
 float dz=B[3];if(abs(dz)>.004){float hz=dz*.42*smoothstep(.05,.9,bE);c=(c-hz)/(1.-max(hz,-.5));c=mix(vec3(lum(c)),c,1.+dz*.25);}
 c*=exp2(P[3]*1.5*(1.-smoothstep(.0,.62,bE)))*exp2(P[2]*1.15*smoothstep(.38,1.,bE));
 float cl=P[7];if(abs(cl)>.004){float L=lum(c);c+=(L0-base)*cl*1.5*(1.-pow(abs(2.*clamp(L,0.,1.)-1.),3.));}
 float bk=-B[1]*.16,wh=1.-B[0]*.22;c=(c-bk)/(wh-bk);
 c=clamp(c,0.,1.);
 float co=P[1];if(co>0.)c+=co*(c*c*(3.-2.*c)-c)*1.25;else c=.5+(c-.5)*(1.+co*.7);
 c=clamp(c,0.,1.);
 c=vec3(texture(C,vec2(c.r*255./256.+.5/256.,.5)).r,texture(C,vec2(c.g*255./256.+.5/256.,.5)).g,texture(C,vec2(c.b*255./256.+.5/256.,.5)).b);
 if(useMix==1){vec3 v=rgb2hsv(c);float H=v.x*360.;float ctr[9]=float[9](0.,30.,60.,120.,180.,225.,275.,315.,360.);vec3 m=vec3(0.);for(int i=0;i<8;i++){if(H>=ctr[i]&&H<=ctr[i+1]){float t=smoothstep(0.,1.,(H-ctr[i])/(ctr[i+1]-ctr[i]));m=mix(mix8[i],mix8[i==7?0:i+1],t);break;}}
  float g=smoothstep(.03,.25,v.y);float L=lum(c);vec3 n=hue(fract(v.x+m.x*.11*g));n=v.z*mix(vec3(1.),n,v.y);n+=L-lum(n);n=mix(vec3(lum(n)),n,1.+m.y*g);n*=exp2(m.z*g*1.1);c=clamp(n,0.,1.);}
 float mx=max(c.r,max(c.g,c.b)),mi=min(c.r,min(c.g,c.b));float st=mx-mi;
 float sk=smoothstep(.0,.12,c.r-c.g)*smoothstep(.0,.1,c.g-c.b);
 float sf=max(0.,1.+P[6])*(1.+B[2]*(1.-smoothstep(0.,.75,st))*(1.-.45*sk*step(0.,B[2])));
 c=mix(vec3(lum(c)),c,sf);
 {float L=lum(clamp(c,0.,1.));float a=1.-smoothstep(0.,.55,L),b=smoothstep(.45,1.,L),m=1.-a-b;vec3 t=(hue(gr3[0].x)-lum(hue(gr3[0].x)))*gr3[0].y*a+(hue(gr3[1].x)-lum(hue(gr3[1].x)))*gr3[1].y*max(m,0.)+(hue(gr3[2].x)-lum(hue(gr3[2].x)))*gr3[2].y*b;c+=t*.32;}
 if(lutA>.004){vec3 k=clamp(c,0.,1.);c=mix(c,texture(L,(k*(lutN-1.)+.5)/lutN).rgb,lutA);}
 float gw=B[7];if(gw>.004){vec3 a=vec3(0.);for(int i=0;i<20;i++){float t=(float(i)+.5)/20.;float an=float(i)*2.39996;vec2 d=vec2(cos(an),sin(an))*sqrt(t)*unit*60.;d.y*=px.y/px.x;a+=textureLod(S,clamp(u+d,0.,1.),max(0.,log2(unit*14./px.x))).rgb;}a/=20.;a*=smoothstep(.25,.9,lum(a));c=1.-(1.-clamp(c,0.,1.))*(1.-a*gw*.75);}
 float fa=B[4];c=mix(c,c*.8+.12,max(fa,0.));
 vec2 v=(q-.5)*2.;float asp=cropPx.x/cropPx.y;v*=mix(vec2(1.),asp>1.?vec2(1.,1./asp):vec2(asp,1.),.35);
 float vg=B[5];c=vg<0.?c*(1.+vg*.95*smoothstep(.35,1.45,length(v))):mix(c,vec3(1.),vg*smoothstep(.45,1.5,length(v)));
 float gn=B[6];if(gn>.004){vec2 gp=q*cropPx/max(cropPx.x,cropPx.y)*1500.;vec2 i=floor(gp),r=fract(gp);r=r*r*(3.-2.*r);float n=mix(mix(hash(i),hash(i+vec2(1,0)),r.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),r.x),r.y)-.5;float L=lum(c);c+=n*gn*.42*(1.-.6*abs(2.*L-1.));}
 if(bgm==2)c=mix(vec3(lum(c)),c,su);
 c=clamp(c,0.,1.);
 if(bgm==3||cut==1)al*=su;
 if(show>=0){float m=show==99?su:mv[show]/max(MO[show],.001);c=mix(c,vec3(1.,.18,.28),m*.55);}
 o=vec4(c*al,al);
}`;

/* 3x3 helpers, row-major */
const mm=(a,b)=>{const r=[];for(let i=0;i<3;i++)for(let j=0;j<3;j++)r.push(a[i*3]*b[j]+a[i*3+1]*b[3+j]+a[i*3+2]*b[6+j]);return r};
const mp=(m,x,y)=>{const w=m[6]*x+m[7]*y+m[8];return[(m[0]*x+m[1]*y+m[2])/w,(m[3]*x+m[4]*y+m[5])/w]};
const minv=m=>{const[a,b,c,d,e,f,g,h,i]=m,A=e*i-f*h,B=c*h-b*i,C=b*f-c*e,D=a*A+d*B+g*C;return[A/D,B/D,C/D,(f*g-d*i)/D,(a*i-c*g)/D,(c*d-a*f)/D,(d*h-e*g)/D,(b*g-a*h)/D,(a*e-b*d)/D]};
/* frame (0..1 after rotating) -> source (0..1) */
function geoMat(g,w,h){
  const sw=g.rot&1,W=sw?h:w,H=sw?w:h,m=Math.max(W,H),an=(g.ang||0)*Math.PI/180;
  const build=z=>{let M=[W/m,0,-.5*W/m,0,H/m,-.5*H/m,0,0,1];
    M=mm([1,0,0,0,1,0,(g.ph||0)*.006,(g.pv||0)*.006,1],M);
    const c=Math.cos(an)/z,s=Math.sin(an)/z;M=mm([c,s,0,-s,c,0,0,0,1],M);
    if(g.fx)M=mm([-1,0,0,0,1,0,0,0,1],M);if(g.fy)M=mm([1,0,0,0,-1,0,0,0,1],M);
    for(let k=0;k<(g.rot&3);k++)M=mm([0,1,0,-1,0,0,0,0,1],M);
    return mm([m/w,0,.5,0,m/h,.5,0,0,1],M)};
  const ok=z=>{const M=build(z);return[[0,0],[1,0],[0,1],[1,1]].every(([x,y])=>{const[a,b]=mp(M,x,y);return a>-1e-6&&a<1+1e-6&&b>-1e-6&&b<1+1e-6})};
  let z=1;if(!ok(1)){let lo=1,hi=6;for(let i=0;i<24;i++){const t=(lo+hi)/2;ok(t)?hi=t:lo=t}z=hi}
  return build(z)}
const frameSize=(g,w,h)=>g.rot&1?[h,w]:[w,h];
const cropMat=(M,c)=>mm(M,[c[2],0,c[0],0,c[3],c[1],0,0,1]);

/* smooth curve through points -> 256 values */
function curveLUT(p){p=p.slice().sort((a,b)=>a[0]-b[0]);const n=p.length,o=new Float32Array(256);
  const d=[],m=[];for(let i=0;i<n-1;i++)d.push((p[i+1][1]-p[i][1])/Math.max(1e-5,p[i+1][0]-p[i][0]));
  for(let i=0;i<n;i++)m.push(i===0?d[0]:i===n-1?d[n-2]:d[i-1]*d[i]<=0?0:(d[i-1]+d[i])/2);
  for(let i=0;i<n-1;i++){if(!d[i]){m[i]=m[i+1]=0;continue}const a=m[i]/d[i],b=m[i+1]/d[i],s=a*a+b*b;if(s>9){const t=3/Math.sqrt(s);m[i]=t*a*d[i];m[i+1]=t*b*d[i]}}
  for(let k=0,i=0;k<256;k++){const x=k/255;if(x<=p[0][0]){o[k]=p[0][1];continue}if(x>=p[n-1][0]){o[k]=p[n-1][1];continue}while(x>p[i+1][0])i++;
    const h=p[i+1][0]-p[i][0],t=(x-p[i][0])/h,t2=t*t,t3=t2*t;o[k]=clamp((2*t3-3*t2+1)*p[i][1]+(t3-2*t2+t)*h*m[i]+(-2*t3+3*t2)*p[i+1][1]+(t3-t2)*h*m[i+1],0,1)}
  return o}

/* box mean through running sums */
function box(a,w,h,r){const t=new Float32Array(w*h),o=new Float32Array(w*h);
  for(let y=0;y<h;y++){let s=0,q=y*w;for(let x=0;x<Math.min(r,w);x++)s+=a[q+x];for(let x=0;x<w;x++){if(x+r<w)s+=a[q+x+r];if(x-r-1>=0)s-=a[q+x-r-1];t[q+x]=s/(Math.min(w-1,x+r)-Math.max(0,x-r)+1)}}
  for(let x=0;x<w;x++){let s=0;for(let y=0;y<Math.min(r,h);y++)s+=t[y*w+x];for(let y=0;y<h;y++){if(y+r<h)s+=t[(y+r)*w+x];if(y-r-1>=0)s-=t[(y-r-1)*w+x];o[y*w+x]=s/(Math.min(h-1,y+r)-Math.max(0,y-r)+1)}}
  return o}
/* guided filter coefficients: guide I, input p */
function guided(I,p,w,h,r,eps){const n=w*h,Ip=new Float32Array(n),II=new Float32Array(n);for(let i=0;i<n;i++){Ip[i]=I[i]*p[i];II[i]=I[i]*I[i]}
  const mI=box(I,w,h,r),mP=box(p,w,h,r),mIp=box(Ip,w,h,r),mII=box(II,w,h,r),a=new Float32Array(n),b=new Float32Array(n);
  for(let i=0;i<n;i++){a[i]=(mIp[i]-mI[i]*mP[i])/(mII[i]-mI[i]*mI[i]+eps);b[i]=mP[i]-a[i]*mI[i]}
  return[box(a,w,h,r),box(b,w,h,r)]}
function small(cv,m){const k=Math.min(1,m/Math.max(cv.width,cv.height)),c=mk(cv.width*k,cv.height*k),x=c2(c,1);x.imageSmoothingQuality='high';x.drawImage(cv,0,0,c.width,c.height);return c}
function lumaOf(c){const d=c2(c,1).getImageData(0,0,c.width,c.height).data,n=c.width*c.height,o=new Float32Array(n);for(let i=0;i<n;i++)o[i]=(.2627*d[i*4]+.678*d[i*4+1]+.0593*d[i*4+2])/255;return o}

class Engine{
  constructor(){
    this.cv=mk(4,4);const g=this.g=this.cv.getContext('webgl2',{alpha:true,premultipliedAlpha:true,preserveDrawingBuffer:true,antialias:false});
    if(!g)throw Error('nogl');
    if(P3){g.drawingBufferColorSpace='display-p3';g.unpackColorSpace='display-p3'}
    const sh=(t,s)=>{const o=g.createShader(t);g.shaderSource(o,s);g.compileShader(o);if(!g.getShaderParameter(o,g.COMPILE_STATUS)&&!g.isContextLost())throw Error(g.getShaderInfoLog(o));return o};
    const p=this.p=g.createProgram();g.attachShader(p,sh(g.VERTEX_SHADER,VS));g.attachShader(p,sh(g.FRAGMENT_SHADER,FS));g.bindAttribLocation(p,0,'a');g.linkProgram(p);
    if(!g.getProgramParameter(p,g.LINK_STATUS)&&!g.isContextLost())throw Error(g.getProgramInfoLog(p));
    g.useProgram(p);const b=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,b);g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),g.STATIC_DRAW);g.enableVertexAttribArray(0);g.vertexAttribPointer(0,2,g.FLOAT,false,0,0);
    this.loc={};this.max=g.getParameter(g.MAX_TEXTURE_SIZE);this.T={};
    ['S','G','C','W','U','L',...Array.from({length:NM},(_,i)=>'K'+i)].forEach((n,i)=>{const t=g.createTexture(),k=n==='L'?g.TEXTURE_3D:g.TEXTURE_2D;this.T[n]=[t,i,k];g.activeTexture(g.TEXTURE0+i);g.bindTexture(k,t);
      for(const w of[g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T,g.TEXTURE_WRAP_R])g.texParameteri(k,w,g.CLAMP_TO_EDGE);g.texParameteri(k,g.TEXTURE_MIN_FILTER,g.LINEAR);g.texParameteri(k,g.TEXTURE_MAG_FILTER,g.LINEAR);
      if(n==='L')g.texImage3D(k,0,g.RGBA8,1,1,1,0,g.RGBA,g.UNSIGNED_BYTE,new Uint8Array(4));else g.texImage2D(k,0,g.RGBA8,1,1,0,g.RGBA,g.UNSIGNED_BYTE,new Uint8Array(4));
      g.uniform1i(this.u(n),i)});
    g.pixelStorei(g.UNPACK_ALIGNMENT,1);this.sizes={}}
  u(n){return n in this.loc?this.loc[n]:this.loc[n]=this.g.getUniformLocation(this.p,n)}
  bind(n){const[t,i,k]=this.T[n];this.g.activeTexture(this.g.TEXTURE0+i);this.g.bindTexture(k,t);return k}
  source(cv,tone=true){const g=this.g,k=this.bind('S');g.texImage2D(k,0,g.RGBA8,g.RGBA,g.UNSIGNED_BYTE,cv);g.generateMipmap(k);g.texParameteri(k,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR);this.w=cv.width;this.h=cv.height;
    if(tone){const s=small(cv,512),l=lumaOf(s),w=s.width,h=s.height,[a,b]=guided(l,l,w,h,Math.round(Math.max(w,h)/26),.012),d=new Float32Array(w*h*2);for(let i=0;i<w*h;i++){d[i*2]=a[i];d[i*2+1]=b[i]}const q=this.bind('G');g.texImage2D(q,0,g.RG16F,w,h,0,g.RG,g.FLOAT,d)}}
  mask(n,cv){const g=this.g,k=this.bind(n);g.texImage2D(k,0,g.RGBA8,g.RGBA,g.UNSIGNED_BYTE,cv)}
  warp(f,n){const g=this.g,k=this.bind('W');g.texImage2D(k,0,g.RG16F,n,n,0,g.RG,g.FLOAT,f)}
  lut(d,n){const g=this.g,k=this.bind('L');g.texImage3D(k,0,g.RGBA8,n,n,n,0,g.RGBA,g.UNSIGNED_BYTE,d);this.lutN=n}
  /* e: flattened settings; region: [x,y,w,h] of the crop; W,H: pixels */
  draw(e,M,region,W,H,cropPx,opt={}){const g=this.g;W=Math.max(1,Math.round(W));H=Math.max(1,Math.round(H));
    if(this.cv.width!==W||this.cv.height!==H){this.cv.width=W;this.cv.height=H}
    g.viewport(0,0,W,H);g.uniformMatrix3fv(this.u('M'),true,M);g.uniform4fv(this.u('R'),region);g.uniform2f(this.u('res'),W,H);g.uniform2f(this.u('px'),1/this.w,1/this.h);
    g.uniform1f(this.u('unit'),Math.max(this.w,this.h)/2400/this.w);g.uniform2f(this.u('cropPx'),...cropPx);g.uniform1i(this.u('raw'),opt.raw?1:0);
    g.uniform1fv(this.u('A'),PK.map(k=>(e.adj[k]||0)/100));g.uniform1fv(this.u('B'),GK.map(k=>(e.adj[k]||0)/100));
    const ms=e.masks||[],ma=new Float32Array(NM*PK.length),mi=new Float32Array(NM),mo=new Float32Array(NM);ms.forEach((m,i)=>{PK.forEach((k,j)=>ma[i*PK.length+j]=(m.adj[k]||0)/100);mi[i]=m.inv?1:0;mo[i]=m.off?0:(m.amt??100)/100});
    g.uniform1i(this.u('mn'),ms.length);g.uniform1fv(this.u('MA'),ma);g.uniform1fv(this.u('MI'),mi);g.uniform1fv(this.u('MO'),mo);
    g.uniform1i(this.u('show'),opt.show??-1);g.uniform1i(this.u('cut'),opt.cut?1:0);
    const md=e.bg?e.bg.mode:'off';g.uniform1i(this.u('bgm'),md==='blur'?1:md==='bw'?2:md==='off'?0:3);g.uniform1f(this.u('bgBlur'),((e.bg&&e.bg.blur)??50)/100);g.uniform1i(this.u('useU'),e.hasSubj?1:0);
    const mx=e.mix,um=mx.some(v=>v[0]||v[1]||v[2]);g.uniform1i(this.u('useMix'),um?1:0);g.uniform3fv(this.u('mix8'),mx.flat().map(v=>v/100));
    g.uniform3fv(this.u('gr3'),e.grade.map(v=>[v[0]/360,v[1]/100,0]).flat());
    const ck=JSON.stringify(e.curves);if(ck!==this.ck){this.ck=ck;const m=curveLUT(e.curves[0]),c=e.curves.slice(1).map(curveLUT),d=new Uint8Array(1024);for(let i=0;i<256;i++){for(let j=0;j<3;j++){const v=c[j][i]*255,a=Math.floor(v),b=Math.min(255,a+1);d[i*4+j]=(m[a]+(m[b]-m[a])*(v-a))*255+.5}d[i*4+3]=255}
      const k=this.bind('C');const sp=P3?g.unpackColorSpace:0;if(P3)g.unpackColorSpace='srgb';g.texImage2D(k,0,g.RGBA8,256,1,0,g.RGBA,g.UNSIGNED_BYTE,d);if(P3)g.unpackColorSpace=sp}
    g.uniform1f(this.u('lutA'),e.lutA||0);g.uniform1f(this.u('lutN'),this.lutN||1);g.uniform1i(this.u('useW'),e.warp?1:0);
    g.clearColor(0,0,0,0);g.clear(g.COLOR_BUFFER_BIT);g.drawArrays(g.TRIANGLES,0,3);return this.cv}
}

/* ---------- masks ---------- */
const stampCache={};
function stamp(rad,hard){const r=Math.max(1,Math.round(rad)),k=r+'_'+Math.round(hard*20);if(stampCache[k])return stampCache[k];const c=mk(r*2,r*2),x=c.getContext('2d'),g=x.createRadialGradient(r,r,0,r,r,r);const h=clamp(hard,0,.97);for(let i=0;i<=8;i++){const t=i/8,p=h+(1-h)*t;g.addColorStop(p,`rgba(255,255,255,${(1-t)*(1-t)*(1+2*t)})`)}g.addColorStop(0,'#fff');x.fillStyle=g;x.fillRect(0,0,r*2,r*2);const ks=Object.keys(stampCache);if(ks.length>40)delete stampCache[ks[0]];return stampCache[k]=c}
/* stroke: {p:[x,y,...] 0..1, r: radius as share of long side, h: 0..1, e: erase} */
function strokeOn(x,W,H,s,from=0){const r=s.r*Math.max(W,H),st=stamp(r,s.h??.4),step=Math.max(1,r*.22);x.globalCompositeOperation=s.e?'destination-out':'source-over';
  const n=s.p.length/2,put=(a,b)=>x.drawImage(st,a-r,b-r,r*2,r*2);if(from===0)put(s.p[0]*W,s.p[1]*H);
  for(let i=Math.max(1,from);i<n;i++){const x0=s.p[i*2-2]*W,y0=s.p[i*2-1]*H,x1=s.p[i*2]*W,y1=s.p[i*2+1]*H,d=Math.hypot(x1-x0,y1-y0),k=Math.ceil(d/step);for(let j=1;j<=k;j++)put(x0+(x1-x0)*j/k,y0+(y1-y0)*j/k)}
  x.globalCompositeOperation='source-over'}
function alphaCanvas(a,w,h){const c=mk(w,h),x=c.getContext('2d'),d=x.createImageData(w,h);for(let i=0;i<w*h;i++){d.data[i*4]=d.data[i*4+1]=d.data[i*4+2]=255;d.data[i*4+3]=clamp(a[i],0,1)*255}x.putImageData(d,0,0);return c}
function rasterMask(m,src,subj){const k=1024/Math.max(src.width,src.height),W=Math.round(src.width*Math.min(1,k)),H=Math.round(src.height*Math.min(1,k));let c=mk(W,H),x=c.getContext('2d');
  if(m.t==='line'){const ax=m.a[0]*W,ay=m.a[1]*H,bx=m.b[0]*W,by=m.b[1]*H,g=x.createLinearGradient(ax,ay,bx,by);for(let i=0;i<=8;i++){const t=i/8;g.addColorStop(t,`rgba(255,255,255,${1-t*t*(3-2*t)})`)}x.fillStyle=g;x.fillRect(0,0,W,H)}
  else if(m.t==='round'){const L=Math.max(W,H);x.save();x.translate(m.a[0]*W,m.a[1]*H);x.rotate(m.rot||0);x.scale(m.rx*L,m.ry*L);const f=(m.f??60)/100,g=x.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,'#fff');for(let i=0;i<=8;i++){const t=i/8;g.addColorStop(clamp(1-f+f*t,0,1),`rgba(255,255,255,${1-t*t*(3-2*t)})`)}x.fillStyle=g;x.beginPath();x.arc(0,0,1,0,7);x.fill();x.restore()}
  else if(m.t==='subj'){if(subj)x.drawImage(subj,0,0,W,H)}
  else if(m.t==='colour'||m.t==='light'){const s=small(src,512),w=s.width,h=s.height,d=c2(s,1).getImageData(0,0,w,h).data,a=new Float32Array(w*h),tol=.04+(m.tol??35)/100*.45;
    const px=(clamp(Math.floor(m.a[1]*h),0,h-1)*w+clamp(Math.floor(m.a[0]*w),0,w-1))*4,f=i=>{const r=d[i]/255,g=d[i+1]/255,b=d[i+2]/255,y=.299*r+.587*g+.114*b;return[y,(b-y)*.9,(r-y)*1.1]},t=f(px);
    for(let i=0;i<w*h;i++){const v=f(i*4),e=m.t==='light'?Math.abs(v[0]-t[0]):Math.sqrt((v[0]-t[0])**2*.12+(v[1]-t[1])**2+(v[2]-t[2])**2);a[i]=1-clamp((e-tol*.45)/(tol*.55),0,1)}
    const l=lumaOf(s),[A,B]=guided(l,a,w,h,4,.0006);for(let i=0;i<w*h;i++)a[i]=A[i]*l[i]+B[i];x.imageSmoothingQuality='high';x.drawImage(alphaCanvas(a,w,h),0,0,W,H)}
  (m.s||[]).forEach(s=>strokeOn(x,W,H,s));return c}

/* ---------- subject ---------- */
let segP;
function person(cv){segP=segP||new Promise((ok,no)=>{const s=document.createElement('script');s.src='selfie_segmentation.js';s.onerror=()=>no(Error('load'));s.onload=()=>{try{const m=new SelfieSegmentation({locateFile:f=>f.endsWith('.data')?'data:application/octet-stream,':f});m.setOptions({modelSelection:0});ok(m)}catch(e){no(e)}};document.head.append(s)});
  segP.catch(()=>segP=0);
  return segP.then(m=>new Promise((ok,no)=>{const t=setTimeout(()=>no(Error('time')),45000);m.onResults(r=>{clearTimeout(t);const c=mk(256,256),x=c.getContext('2d',{willReadFrequently:true});x.drawImage(r.segmentationMask,0,0,256,256);const d=x.getImageData(0,0,256,256).data,a=new Float32Array(65536);let am=0;for(let i=0;i<65536;i++)am=Math.max(am,255-d[i*4+3]);for(let i=0;i<65536;i++)a[i]=(am>8?d[i*4+3]:d[i*4])/255;ok({a,w:256,h:256})});
    m.reset();m.send({image:small(cv,512)}).catch(e=>{clearTimeout(t);no(e)})}))}
function resample(a,w,h,W,H){const o=new Float32Array(W*H);for(let y=0;y<H;y++){const fy=clamp((y+.5)*h/H-.5,0,h-1),y0=fy|0,y1=Math.min(h-1,y0+1),ty=fy-y0;for(let x=0;x<W;x++){const fx=clamp((x+.5)*w/W-.5,0,w-1),x0=fx|0,x1=Math.min(w-1,x0+1),tx=fx-x0;o[y*W+x]=(a[y0*w+x0]*(1-tx)+a[y0*w+x1]*tx)*(1-ty)+(a[y1*w+x0]*(1-tx)+a[y1*w+x1]*tx)*ty}}return o}
/* smart brush: grows from what you paint to the edges of the object */
function grow(src,adds,dels){const s=small(src,360),w=s.width,h=s.height,d=c2(s,1).getImageData(0,0,w,h).data,n=w*h;
  const seed=l=>{const c=mk(w,h),x=c.getContext('2d',{willReadFrequently:true});l.forEach(k=>strokeOn(x,w,h,Object.assign({},k,{e:0,h:.9,r:k.r*.7})));const q=x.getImageData(0,0,w,h).data,o=new Uint8Array(n);for(let i=0;i<n;i++)o[i]=q[i*4+3]>120;return o};
  const F=seed(adds),D=seed(dels);let mean=[];{ // colours that were painted
    const hist=new Float32Array(4096),bh=new Float32Array(4096);let fn=0,bn=0;const bin=i=>(d[i*4]>>4)<<8|(d[i*4+1]>>4)<<4|d[i*4+2]>>4;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;if(F[i]){hist[bin(i)]++;fn++}else if(D[i]||x<3||y<3||x>=w-3||y>=h-3){bh[bin(i)]++;bn++}}
    const sm=H=>{const o=new Float32Array(4096);for(let r=0;r<16;r++)for(let g=0;g<16;g++)for(let b=0;b<16;b++){let t=0;for(let i=-1;i<2;i++)for(let j=-1;j<2;j++)for(let k=-1;k<2;k++){const R=r+i,G=g+j,B=b+k;if(R<0||G<0||B<0||R>15||G>15||B>15)continue;t+=H[R<<8|G<<4|B]/(1+3*(Math.abs(i)+Math.abs(j)+Math.abs(k)))}o[r<<8|g<<4|b]=t}return o};
    const f=sm(hist),b=sm(bh),pr=new Float32Array(4096);for(let i=0;i<4096;i++){const x=f[i]/fn,y=b[i]/Math.max(1,bn);pr[i]=(x+2e-5)/(x+y+4e-5)}mean=Array.from({length:n},(_,i)=>pr[bin(i)])}
  const dist=S=>{const o=new Float32Array(n);for(let i=0;i<n;i++)o[i]=S[i]?0:1e6;const cost=(i,j,k)=>{const a=(d[i*4]-d[j*4])/255,b=(d[i*4+1]-d[j*4+1])/255,c=(d[i*4+2]-d[j*4+2])/255,p=(mean[i]-mean[j]);return k*(.004+Math.sqrt(a*a+b*b+c*c)+1.6*Math.abs(p))};
    for(let it=0;it<3;it++){for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;let v=o[i];if(x){v=Math.min(v,o[i-1]+cost(i,i-1,1))}if(y){v=Math.min(v,o[i-w]+cost(i,i-w,1));if(x)v=Math.min(v,o[i-w-1]+cost(i,i-w-1,1.2));if(x<w-1)v=Math.min(v,o[i-w+1]+cost(i,i-w+1,1.2))}o[i]=v}
      for(let y=h-1;y>=0;y--)for(let x=w-1;x>=0;x--){const i=y*w+x;let v=o[i];if(x<w-1)v=Math.min(v,o[i+1]+cost(i,i+1,1));if(y<h-1){v=Math.min(v,o[i+w]+cost(i,i+w,1));if(x<w-1)v=Math.min(v,o[i+w+1]+cost(i,i+w+1,1.2));if(x)v=Math.min(v,o[i+w-1]+cost(i,i+w-1,1.2))}o[i]=v}}return o};
  const pm=box(Float32Array.from(mean),w,h,2);const Bk=new Uint8Array(n);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;Bk[i]=D[i]||((x<2||y<2||x>=w-2||y>=h-2)&&!F[i]&&mean[i]<.6)||(!F[i]&&pm[i]<.2)?1:0}
  const df=dist(F),db=dist(Bk),o=new Float32Array(n);for(let i=0;i<n;i++)o[i]=clamp(((db[i]+.001)/(df[i]+db[i]+.002)-.5)*8+.5,0,1);
  return{a:o,w,h}}
function subjectMask(src,auto,strokes){const s=small(src,800),w=s.width,h=s.height;let a=auto?resample(auto.a,auto.w,auto.h,w,h):new Float32Array(w*h);
  const sm=strokes.filter(k=>k.k==='smart');if(sm.length){const g=grow(src,sm,strokes.filter(k=>k.e)),r=resample(g.a,g.w,g.h,w,h);for(let i=0;i<w*h;i++)a[i]=Math.max(a[i],r[i])}
  if(auto||sm.length){const l=lumaOf(s),[A,B]=guided(l,a,w,h,Math.round(Math.max(w,h)/130),.0004);for(let i=0;i<w*h;i++)a[i]=clamp((A[i]*l[i]+B[i]-.5)*1.7+.5,0,1)}
  const k=Math.min(1,1400/Math.max(src.width,src.height)),W=Math.round(src.width*k),H=Math.round(src.height*k),c=mk(W,H),x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(alphaCanvas(a,w,h),0,0,W,H);
  strokes.filter(k=>k.k!=='smart').forEach(s=>strokeOn(x,W,H,s));return c}

/* ---------- warp ---------- */
const WN=192;
function warpField(list,w,h){const f=new Float32Array(WN*WN*2),L=Math.max(w,h),ax=w/L,ay=h/L;
  for(const s of list)for(let i=2;i<s.p.length||(s.k!=='push'&&i===2);i+=2){const X=s.k==='push'?s.p[i]:s.p[i-2],Y=s.k==='push'?s.p[i+1]:s.p[i-1],dx=s.k==='push'?s.p[i]-s.p[i-2]:0,dy=s.k==='push'?s.p[i+1]-s.p[i-1]:0,r=s.r;
    const x0=Math.max(0,Math.floor((X-r/ax)*WN)),x1=Math.min(WN-1,Math.ceil((X+r/ax)*WN)),y0=Math.max(0,Math.floor((Y-r/ay)*WN)),y1=Math.min(WN-1,Math.ceil((Y+r/ay)*WN));
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const u=(x+.5)/WN,v=(y+.5)/WN,a=(u-X)*ax,b=(v-Y)*ay,q=(a*a+b*b)/(r*r);if(q>=1)continue;const e=(1-q)*(1-q)*s.a,j=(y*WN+x)*2;
      if(s.k==='push'){f[j]-=dx*e;f[j+1]-=dy*e}else if(s.k==='back'){f[j]*=1-e*.35;f[j+1]*=1-e*.35}else{const z=(s.k==='big'?-1:1)*e*.09;f[j]+=(u-X)*z;f[j+1]+=(v-Y)*z}}}
  // keep the border fixed
  for(let y=0;y<WN;y++)for(let x=0;x<WN;x++){const e=Math.min(x,y,WN-1-x,WN-1-y)/6;if(e<1){const j=(y*WN+x)*2;f[j]*=e;f[j+1]*=e}}
  return f}

/* ---------- .cube looks ---------- */
function parseCube(t){let n=0,d=[];for(const l of t.split(/\r?\n/)){const m=l.match(/^LUT_3D_SIZE\s+(\d+)/);if(m){n=+m[1];continue}if(/^\s*-?[\d.]/.test(l)){const v=l.trim().split(/\s+/).map(Number);if(v.length>=3&&v.every(isFinite))d.push(v)}}
  if(n<2||n>65||d.length<n*n*n)return null;const o=new Uint8Array(n*n*n*4);for(let i=0;i<n*n*n;i++){for(let j=0;j<3;j++)o[i*4+j]=clamp(d[i][j],0,1)*255+.5;o[i*4+3]=255}return{n,d:o}}

/* ---------- keep the date a photo was taken ---------- */
function exifDate(b){try{const v=new DataView(b);if(v.getUint16(0)!==0xffd8)return null;let p=2;while(p<v.byteLength-10){const m=v.getUint16(p),l=v.getUint16(p+2);if(m===0xffe1&&v.getUint32(p+4)===0x45786966){const t=p+10,le=v.getUint16(t)===0x4949,u16=o=>v.getUint16(t+o,le),u32=o=>v.getUint32(t+o,le);const str=o=>{let s='';for(let i=0;i<19;i++)s+=String.fromCharCode(v.getUint8(t+o+i));return/^\d{4}:\d\d:\d\d \d\d:\d\d:\d\d$/.test(s)?s:null};
      const scan=(o,tag)=>{for(let i=0,n=u16(o);i<n;i++)if(u16(o+2+i*12)===tag)return u32(o+2+i*12+8)};const i0=u32(4),ex=scan(i0,0x8769);let d=ex&&scan(ex,0x9003);d=d||scan(i0,0x132);return d?str(d):null}
    if((m&0xff00)!==0xff00||m===0xffda)break;p+=2+l}}catch(e){}return null}
async function putDate(blob,s){if(!s||blob.type!=='image/jpeg')return blob;const b=await blob.arrayBuffer(),v=new DataView(b);const app=new Uint8Array(4+6+8+2+24+4+2+12+4+40),d=new DataView(app.buffer);d.setUint16(0,0xffe1);d.setUint16(2,app.length-2);[0x45,0x78,0x69,0x66,0,0].forEach((c,i)=>app[4+i]=c);const t=10,W=(o,x)=>d.setUint16(t+o,x),Q=(o,x)=>d.setUint32(t+o,x);
  W(0,0x4d4d);W(2,42);Q(4,8);W(8,2);W(10,0x132);W(12,2);Q(14,20);Q(18,56);W(22,0x8769);W(24,4);Q(26,1);Q(30,38);Q(34,0);W(38,1);W(40,0x9003);W(42,2);Q(44,20);Q(48,76);Q(52,0);for(let i=0;i<19;i++){app[t+56+i]=s.charCodeAt(i);app[t+76+i]=s.charCodeAt(i)}
  // after JFIF if there is one
  let p=2;if(v.getUint16(2)===0xffe0)p=4+v.getUint16(4);return new Blob([b.slice(0,p),app,b.slice(p)],{type:'image/jpeg'})}
