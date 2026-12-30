/* Object removal: multi-scale PatchMatch fill, run off the main thread */
const R=3,KK=56;
function half(im,mk,w,h){const W=w>>1,H=h>>1,o=new Float32Array(W*H*3),m=new Uint8Array(W*H);for(let y=0;y<H;y++)for(let x=0;x<W;x++){let n=0,a=0,b=0,c=0;for(let j=0;j<2;j++)for(let i=0;i<2;i++){const q=(y*2+j)*w+x*2+i;if(!mk[q]){a+=im[q*3];b+=im[q*3+1];c+=im[q*3+2];n++}}const p=y*W+x;if(n<3)m[p]=1;if(n){o[p*3]=a/n;o[p*3+1]=b/n;o[p*3+2]=c/n}}return[o,m,W,H]}
function solve(im,mk,w,h,seed){let rs=seed;const rnd=()=>{rs=(rs*1664525+1013904223)>>>0;return rs/4294967296};
  const L=[[im,mk,w,h]];const thick=(m,w,h)=>{let c=0;for(let i=0;i<w*h;i++)c+=m[i];return c};
  while(Math.min(L.at(-1)[2],L.at(-1)[3])>KK&&thick(L.at(-1)[1],L.at(-1)[2],L.at(-1)[3])>24){L.push(half(...L.at(-1)))}
  let nn=null,pw,ph;
  for(let l=L.length-1;l>=0;l--){const[I0,m,W,H]=L[l],I=Float32Array.from(I0),n=W*H;
    // valid sources: whole patch outside the hole
    const bad=new Uint8Array(n);for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=y*W+x;if(x<R||y<R||x>=W-R||y>=H-R){bad[i]=1;continue}if(m[i])for(let b=-R;b<=R;b++)for(let a=-R;a<=R;a++){const X=x+a,Y=y+b;if(X>=0&&Y>=0&&X<W&&Y<H)bad[Y*W+X]=1}}
    const ok=[];for(let i=0;i<n;i++)if(!bad[i])ok.push(i);if(ok.length<8){if(l===0)return null;continue}
    const tg=[];for(let y=0;y<H;y++)for(let x=0;x<W;x++){let t=0;for(let b=-R;b<=R&&!t;b++)for(let a=-R;a<=R;a++){const X=x+a,Y=y+b;if(X>=0&&Y>=0&&X<W&&Y<H&&m[Y*W+X]){t=1;break}}if(t)tg.push(y*W+x)}
    const N=new Int32Array(n).fill(-1),D=new Float32Array(n);
    for(const i of tg){const x=i%W,y=i/W|0;let s=-1;if(nn){const px=Math.min(pw-1,x>>1),py=Math.min(ph-1,y>>1),q=nn[py*pw+px];if(q>=0){const sx=(q%pw)*2+(x&1),sy=(q/pw|0)*2+(y&1),c=sy*W+sx;if(sx<W&&sy<H&&!bad[c])s=c}}if(s<0)s=ok[rnd()*ok.length|0];N[i]=s}
    const near=(x,y,a,b)=>((x-a)**2+(y-b)**2)/(W*W+H*H)*260;
    // how deep inside the hole each pixel is: the edge leads, the middle follows
    const dp=new Float32Array(n);for(let i=0;i<n;i++)dp[i]=m[i]?99:0;for(let y=1;y<H;y++)for(let x=1;x<W;x++){const i=y*W+x;dp[i]=Math.min(dp[i],dp[i-1]+1,dp[i-W]+1)}for(let y=H-2;y>=0;y--)for(let x=W-2;x>=0;x--){const i=y*W+x;dp[i]=Math.min(dp[i],dp[i+1]+1,dp[i+W]+1)}
    if(nn){for(const i of tg)if(m[i]){const s=N[i]*3;I[i*3]=I[s];I[i*3+1]=I[s+1];I[i*3+2]=I[s+2]}}
    else{ // coarsest size: start from the surrounding colours spread smoothly across the hole
      const f=new Uint8Array(n);let left=0;for(let i=0;i<n;i++){f[i]=m[i]?0:1;left+=m[i]}
      while(left>0){const add=[];for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=y*W+x;if(f[i])continue;let c=0,r=0,g=0,b=0;for(const[a,e]of[[1,0],[-1,0],[0,1],[0,-1]]){const X=x+a,Y=y+e;if(X>=0&&Y>=0&&X<W&&Y<H&&f[Y*W+X]){const q=(Y*W+X)*3;r+=I[q];g+=I[q+1];b+=I[q+2];c++}}if(c)add.push([i,r/c,g/c,b/c])}
        if(!add.length)break;for(const[i,r,g,b]of add){I[i*3]=r;I[i*3+1]=g;I[i*3+2]=b;f[i]=1;left--}}
      for(let t=0;t<400;t++)for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){const i=y*W+x;if(!m[i])continue;for(let c=0;c<3;c++){const q=i*3+c;I[q]+=1.7*((I[q-3]+I[q+3]+I[q-W*3]+I[q+W*3])/4-I[q])}}}
    const dist=(t,s,lim)=>{const tx=t%W,ty=t/W|0;let d=0,c=0;for(let b=-R;b<=R;b++){const Y=ty+b;if(Y<0||Y>=H)continue;for(let a=-R;a<=R;a++){const X=tx+a;if(X<0||X>=W)continue;const p=(Y*W+X)*3,q=(s+b*W+a)*3,k=m[Y*W+X]?1:1.6,x=I[p]-I[q],y=I[p+1]-I[q+1],z=I[p+2]-I[q+2];d+=k*(x*x+y*y+z*z);c+=k}if(d>lim*79)return 1e9}return d/c+near(tx,ty,s%W,s/W|0)};
    const em=l===0?3:l===1?5:8;
    for(let e=0;e<em;e++){for(const i of tg)D[i]=dist(i,N[i],1e9);
      for(let it=0;it<(l===0?3:4);it++){const rev=it&1,dd=rev?1:-1;for(let k=0;k<tg.length;k++){const i=tg[rev?tg.length-1-k:k],x=i%W,y=i/W|0;let best=N[i],bd=D[i];
          const tr=s=>{if(s<0||s>=n||bad[s]||s===best)return;const d=dist(i,s,bd);if(d<bd){bd=d;best=s}};
          if(x+dd>=0&&x+dd<W&&N[i+dd]>=0)tr(N[i+dd]-dd);if(y+dd>=0&&y+dd<H&&N[i+dd*W]>=0)tr(N[i+dd*W]-dd*W);
          for(let r=Math.max(W,H);r>=1;r*=.45){const bx=best%W,by=best/W|0,X=Math.round(bx+(rnd()*2-1)*r),Y=Math.round(by+(rnd()*2-1)*r);if(X>=0&&Y>=0&&X<W&&Y<H)tr(Y*W+X)}
          N[i]=best;D[i]=bd}}
      // vote
      const S=new Float32Array(n*4);const ds=tg.map(i=>D[i]).sort((a,b)=>a-b),sg=Math.max(4,ds[ds.length*.5|0])*(e===em-1?.35:1);
      for(const i of tg){const x=i%W,y=i/W|0,s=N[i],k=(Math.exp(-D[i]/(2*sg))+1e-4)*Math.pow(1.3,-Math.min(dp[i],24));for(let b=-R;b<=R;b++)for(let a=-R;a<=R;a++){const X=x+a,Y=y+b;if(X<0||Y<0||X>=W||Y>=H)continue;const p=Y*W+X;if(!m[p])continue;const q=(s+b*W+a)*3,kk=k/(1+a*a+b*b);S[p*4]+=I[q]*kk;S[p*4+1]+=I[q+1]*kk;S[p*4+2]+=I[q+2]*kk;S[p*4+3]+=kk}}
      for(const i of tg)if(m[i]&&S[i*4+3]){const v=S[i*4+3];I[i*3]=S[i*4]/v;I[i*3+1]=S[i*4+1]/v;I[i*3+2]=S[i*4+2]/v}}
    nn=N;pw=W;ph=H;if(l===0)return{N,I}}
  return null}
/* small marks: copy the best nearby texture, then bend its colour to meet the edge */
function spot({full,W,H,cx,cy,r,fmask}){const N=96,ring=[];for(let i=0;i<N;i++){const a=i/N*Math.PI*2;ring.push([Math.round(cx+Math.cos(a)*r),Math.round(cy+Math.sin(a)*r)])}
  const inn=(x,y)=>x>=0&&y>=0&&x<W&&y<H,G=(x,y,c)=>full[(Math.min(H-1,Math.max(0,y))*W+Math.min(W-1,Math.max(0,x)))*4+c];const rs=ring.filter(p=>inn(...p));if(rs.length<12)return null;
  const q=Math.max(1,Math.round(r/9)),av=(x,y)=>{const o=[0,0,0];for(let b=-2;b<3;b++)for(let a=-2;a<3;a++)for(let c=0;c<3;c++)o[c]+=G(x+a*q,y+b*q,c);return o.map(v=>v/25)},rough=l=>{let s=0;for(const[x,y]of l)for(let c=0;c<3;c++)s+=Math.abs(G(x,y,c)-G(x+q,y+q,c));return s/l.length},R0=rs.map(p=>av(...p)),t0=rough(rs),mean=R0.reduce((s,v)=>s.map((z,c)=>z+v[c]/R0.length),[0,0,0]);
  let best=null,bd=1e18;for(const k of[2.05,2.4,2.9,3.4])for(let t=0;t<40;t++){const a=t/40*Math.PI*2,dx=Math.round(Math.cos(a)*r*k),dy=Math.round(Math.sin(a)*r*k);if(!inn(cx+dx-r,cy+dy-r)||!inn(cx+dx+r,cy+dy+r))continue;
      // brightness may differ (it is corrected later); hue, structure and texture may not
      const V=rs.map(([x,y])=>av(x+dx,y+dy)),mv=V.reduce((s,v)=>s.map((z,c)=>z+v[c]/V.length),[0,0,0]),sh=v=>{const t=v[0]+v[1]+v[2]+30;return v.map(z=>z/t*600)},A=sh(mean),B=sh(mv);let d=0,dc=0,hu=0;for(let c=0;c<3;c++){dc+=(mv[c]-mean[c])**2;hu+=(A[c]-B[c])**2}
      V.forEach((v,i)=>{for(let c=0;c<3;c++)d+=(v[c]-mv[c]-R0[i][c]+mean[c])**2});d/=V.length;const inside=[];for(let j=0;j<90;j++){const an=j*2.4,rr=r*.95*Math.sqrt(j/90);inside.push([Math.round(cx+dx+Math.cos(an)*rr),Math.round(cy+dy+Math.sin(an)*rr)])}
      let w=0;for(const p of inside){const v=av(...p);w=Math.max(w,Math.min(...V.map(m=>(v[0]-m[0])**2+(v[1]-m[1])**2+(v[2]-m[2])**2)))}d=(d+dc*.12+hu*3+w*5+(rough(inside)-t0)**2*5+4)*(1+.1*k);if(d<bd){bd=d;best=[dx,dy]}}
  if(!best)return null;const[dx,dy]=best,out=new Uint8ClampedArray(full),df=rs.map(([x,y])=>[0,1,2].map(c=>{let s=0,n=0;for(let b=-1;b<2;b++)for(let a=-1;a<2;a++){s+=G(x+a,y+b,c)-G(x+a+dx,y+b+dy,c);n++}return s/n}));
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const p=y*W+x,al=fmask[p]/255;if(!al)continue;let s=[0,0,0],w=0;for(let i=0;i<rs.length;i++){const d=(x-rs[i][0])**2+(y-rs[i][1])**2+.5,k=1/(d*Math.sqrt(d));w+=k;s[0]+=df[i][0]*k;s[1]+=df[i][1]*k;s[2]+=df[i][2]*k}for(let c=0;c<3;c++)out[p*4+c]=full[p*4+c]*(1-al)+(G(x+dx,y+dy,c)+s[c]/w)*al}
  return out}
onmessage=e=>{if(e.data.spot){const out=spot(e.data);postMessage(out?{out}:{fail:1},out?[out.buffer]:[]);return}const{small,mask,w,h,full,W,H,fmask}=e.data;const n=w*h,im=new Float32Array(n*3);for(let i=0;i<n;i++){im[i*3]=small[i*4];im[i*3+1]=small[i*4+1];im[i*3+2]=small[i*4+2]}
  const r=solve(im,mask,w,h,12345);if(!r){postMessage({fail:1});return}
  const{N,I}=r,out=new Uint8ClampedArray(full),kx=W/w,ky=H/h;
  // copy real full-size detail using the match found at the small size
  const lowAt=(x,y,c)=>{const fx=Math.min(w-1.001,Math.max(0,x)),fy=Math.min(h-1.001,Math.max(0,y)),a=fx|0,b=fy|0,t=fx-a,u=fy-b,q=(b*w+a)*3+c;return(I[q]*(1-t)+I[q+3]*t)*(1-u)+(I[q+w*3]*(1-t)+I[q+w*3+3]*t)*u};
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const p=y*W+x,al=fmask[p];if(!al)continue;const fx=(x+.5)/kx-.5,fy=(y+.5)/ky-.5,x0=Math.floor(fx),y0=Math.floor(fy);let R0=0,G=0,B=0,S=0;
    for(let j=0;j<2;j++)for(let i=0;i<2;i++){const a=x0+i,b=y0+j;if(a<0||b<0||a>=w||b>=h)continue;const s=N[b*w+a];if(s<0)continue;const k=(i?fx-x0:1-fx+x0)*(j?fy-y0:1-fy+y0);if(k<=0)continue;const sx=Math.min(W-1,Math.max(0,Math.round(x+((s%w)-a)*kx))),sy=Math.min(H-1,Math.max(0,Math.round(y+((s/w|0)-b)*ky))),q=(sy*W+sx)*4;R0+=full[q]*k;G+=full[q+1]*k;B+=full[q+2]*k;S+=k}
    let c;if(S>.01){c=[R0/S,G/S,B/S]}else c=[0,1,2].map(k=>lowAt(fx,fy,k));const t=al/255,q=p*4;for(let k=0;k<3;k++)out[q+k]=full[q+k]*(1-t)+c[k]*t}
  postMessage({out},[out.buffer])}
