// Coordinates in centimetres. Y points up and Z points forward.
type V = [number,number,number];
type Section = [number,number,number,number?];
type Paint = (origin:V,end:V,shape:Section[],color:number,axis?:V)=>void;
const add=(a:V,x:number,y:number,z:number):V=>[a[0]+x,a[1]+y,a[2]+z];
const along=(a:V,b:V,t:number):V=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
const diff=(a:V,b:V):V=>add(a,-b[0],-b[1],-b[2]);
const cross=(a:V,b:V):V=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function unit(v:V):V{
 const d=Math.hypot(...v)||1;
 return [v[0]/d,v[1]/d,v[2]/d];
}

const torso:Section[]=[[0,14,10],[.17,13,9],[.3,12,9],[.48,14,10],[.67,17,11],[.84,19,11],[.96,20,8],[1.04,12,6],[1.11,5,5]];
const thigh:Section[]=[[-.09,5,6],[0,8,9],[.23,8.8,10],[.44,8,9.5],[.67,6.7,8],[.85,5,6],[1,4.8,5],[1.07,3,3]];
const calf:Section[]=[[-.08,3,3],[0,4.6,5],[.14,5.3,6],[.32,5.7,6.6,-1],[.55,4.2,5,-1],[.83,2.6,3],[1,3,3.4]];
const arm:Section[]=[[-.15,3,3],[0,5.3,5.5],[.2,5,5.6],[.52,4.7,5.8],[.8,3.8,4.2],[1,3.2,3.4],[1.08,2,2]];
const fore:Section[]=[[-.08,2,2],[.08,3.9,4.1],[.26,4.3,4.6],[.5,3.5,3.6],[.87,2.5,2.3],[1,2.6,2]];
const head:Section[]=[[0,3.6,4.2,3],[.22,6.3,8,1],[.55,7.8,9.5],[.77,7.4,8.8],[.93,5,6],[1,1,1]];
const round=(w:number,d=w):Section[]=>Array.from({length:11},(_,i)=>{
 const a=i*Math.PI/10;
 return [(1-Math.cos(a))/2,w*Math.sin(a),d*Math.sin(a)];
});
const rod=(w:number):Section[]=>[[0,w,w],[1,w,w]];
const axis:V=[1,0,0];

function pose(draw:Paint,id:number,t:number,female:boolean){
 let hip:V=[0,94,0], shoulder:V=[0,148,0];
 const push=id===4||id===5, incline=id===5?34:0;
 const plank=id===2||id===3;
 if(id===0||id===1){
   const bend=t*(id===0?1.44:1.51);
   hip=[0,7+43*Math.cos(.33*t)+44*Math.cos(bend),43*Math.sin(.33*t)-44*Math.sin(bend)];
   shoulder=add(hip,0,54*Math.cos(.46*t),54*Math.sin(.46*t));
 }
 if(push||plank){
   const h=plank?(id===3?54:34):59-35*t+incline;
   const angle=Math.asin((h-7)/141);
   hip=[0,7+87*Math.sin(angle),-54*Math.cos(angle)];
   shoulder=[0,h,0];
 }
 if(id===8){
   shoulder=[0,127+45*t,0]; hip=add(shoulder,0,-54,0);
   draw([-47,185,8],[47,185,8],rod(2),9,[0,1,0]);
 }
 if(id===9||id===11){
   hip=[0,id===9?88:48,-31]; shoulder=add(hip,0,id===11?9:5,53);
 }
 if(id===10){
   shoulder=[0,10,-57];
   hip=add(shoulder,0,22*t,Math.sqrt(54*54-484*t*t));
 }
 const up=unit(diff(shoulder,hip));
 const right:V=id===3?[0,up[2],-up[1]]:axis;
 const front=cross(right,up);
 function local(p:V,x:number,y:number,z:number):V{
   return [0,1,2].map(i=>p[i]+x*right[i]+y*up[i]+z*front[i]) as V;
 }
 function oval(p:V,w:number,h:number,d:number,c:number){
   draw(local(p,0,-h,0),local(p,0,h,0),round(w,d),c,right);
 }
 const width=female?16:19;
 const bust:Section[]=female?[[0,15,10],[.18,13,9],[.34,11,8],[.6,13,9],[.77,15,12,2],[.9,16,10,1],[1,15,7],[1.1,5,5]]:torso;
 draw(hip,shoulder,bust,10,right);
 const look=id===10?[0,0,-1] as V:up;
 const neck=add(shoulder,look[0]*11,look[1]*11,look[2]*11);
 const crown=add(neck,look[0]*23,look[1]*23,look[2]*23);
 draw(shoulder,along(neck,crown,.25),rod(female?4:5),11,right);
 draw(neck,crown,head,12,right);
 if(female)oval(add(along(neck,crown,.95),0,-6*cross(right,look)[1],-6*cross(right,look)[2]),4.7,5,5,13);
 oval(hip,female?17:16,12,11,7);
 for(const s of [-1,1]){
   oval(local(hip,7*s,-1,-6),8.6,10,7,6);
   const socket=local(hip,8*s,0,0),joint=local(shoulder,width*s,-1,0);
   let knee:V=[s*10,50,0],foot:V=[s*11,7,0],elbow:V=[s*27,117,0],hand:V=[s*35,90,0];
   if(id===0||id===1){
     knee=[s*10,7+43*Math.cos(.33*t),43*Math.sin(.33*t)]; foot=[s*11,7,0];
     if(id===1&&s<0){
       knee=add(socket,0,-44*Math.cos(.31*t),-44*Math.sin(.31*t));
       foot=add(knee,0,-43*Math.cos(1.53*t),-43*Math.sin(1.53*t));
     }
     elbow=add(joint,0,-6,30);hand=add(elbow,0,6,27);
   }
   if(push||plank){
     knee=local(socket,0,-44,0);foot=local(socket,0,-87,0);
     hand=[s*24,5+incline,0];
     const dy=joint[1]-hand[1];
     elbow=add(along(joint,hand,.5),0,0,-Math.sqrt(Math.max(0,29*29-dy*dy/4)));
     if(id===2){elbow=[s*19,4,0];hand=add(elbow,0,0,27);}
     if(id===3){elbow=add(joint,0,s*30,0);hand=s<0?add(elbow,27,0,0):add(elbow,0,27,0);}
   }
   if(id===6){
     elbow=add(joint,2*s,-31,0);hand=add(elbow,0,-27*Math.cos(2.4*t+.1),27*Math.sin(2.4*t+.1));
   }
   if(id===7||id===8){
     const u=id===7?t:1-t;
     const rise=31*Math.sin(-.46+1.84*u);
     elbow=add(joint,s*Math.sqrt(961-rise*rise),rise,0);
     hand=id===7?add(elbow,-s*5,26,0):[s*30,185,8];
     if(id===8){
       const y=hand[1]-joint[1],z=Math.sqrt(Math.max(0,31*31-y*y/4-30));
       elbow=add(along(joint,hand,.5),z*s*.56,0,-z*.83);
       knee=add(socket,0,-43,6);foot=add(knee,0,-32,-29);
     }
   }
   if(id===9||id===11){
     knee=add(socket,0,-44,0);foot=add(knee,0,0,-43);
     hand=add(joint,0,-54,0);elbow=add(joint,0,-29,-7);
     if(id===9&&s>0){
       foot=add(knee,0,-39,-10);elbow=add(joint,0,-30*Math.cos(1.97*t),-30*Math.sin(1.97*t));hand=add(elbow,0,-27,0);
     }
     if(id===11&&s>0){
       knee=add(socket,0,-44*Math.cos(1.58*t),-44*Math.sin(1.58*t));foot=add(knee,0,43*Math.sin(1.58*t),-43*Math.cos(1.58*t));
     }
   }
   if(id===10){
     foot=[s*10,6,57];
     const v=unit(diff(foot,socket)),lift=Math.sqrt(44**2-(Math.hypot(...diff(foot,socket))/2)**2);
     knee=add(along(socket,foot,.5),0,v[2]*lift,-v[1]*lift);
     elbow=add(joint,4*s,-5,30);hand=add(elbow,4*s,0,27);
   }
   draw(socket,knee,thigh,0);
   draw(socket,along(socket,knee,.39),[[0,9,11],[.52,9.5,11.2],[1,9,10.6]],7);
   draw(knee,foot,calf,14);
   if(push||plank||id===11||id===9&&s<0||id===1&&s<0&&t>.5)
     draw(add(foot,0,-4,0),add(foot,0,12,-7),round(4.5,4),15);
   else draw(add(foot,0,0,-5),add(foot,0,-3,14),round(4.5,4),7);
   draw(joint,elbow,arm,3);
   oval(along(joint,elbow,.13),6.8,7.8,7,4);
   draw(elbow,hand,fore,16);
   draw(along(elbow,hand,.94),push||id===11||id===9&&s<0?add(hand,0,-1,13):along(elbow,hand,1.44),round(3.2,3.7),11);
   if(id===6||id===7||(id===9&&s>0)){
     const h=along(elbow,hand,1.18);
     draw(add(h,-11,0,0),add(h,11,0,0),rod(1.5),9,[0,1,0]);
     for(const k of [-1,1])draw(add(h,7*k,0,0),add(h,12*k,0,0),rod(6),8,[0,1,0]);
   }
 }
 if(id===5||id===9){
   const x=id===5?0:-13;
   const z=id===5?0:-17,w=id===5?39:15,d=id===5?17:64;
   draw([x,27,z],[x,34,z],[[0,w,d],[1,w,d]],9);
   for(const k of [-1,1])draw([x,0,z+k*d*.7],[x,28,z+k*d*.7],rod(4),9);
 }
}

function gpu(canvas:HTMLCanvasElement){
 const gl=canvas.getContext("webgl",{alpha:true,antialias:true,preserveDrawingBuffer:true});
 if(!gl)return null;
 const program=gl.createProgram();
 if(!program)return null;
 function compile(kind:number,src:string){
   if(!gl||!program)return;
   const shader=gl.createShader(kind);
   if(!shader)return;
   gl.shaderSource(shader,src);gl.compileShader(shader);gl.attachShader(program,shader);gl.deleteShader(shader);
 }
 compile(gl.VERTEX_SHADER,`
 attribute vec3 pos, normal, color;
 uniform vec4 camera;
 varying vec3 rgb;
 void main(){
   float c=cos(camera.x),s=sin(camera.x);
   mat3 rot=mat3(c,0.,-s,0.,1.,0.,s,0.,c);
   vec3 p=rot*pos;
   vec3 n=normalize(rot*normal);
   gl_Position=vec4((p.x-camera.w)/camera.z,(p.y-camera.y)/camera.z,-p.z/180.,1.);
   float key=max(dot(n,normalize(vec3(-.6,.75,.62))),0.);
   float fill=max(dot(n,normalize(vec3(.8,.3,.1))),0.);
   float rim=pow(1.-abs(n.z),3.);
   rgb=color*(.48+.56*key+.22*fill)+vec3(.16,.29,.22)*rim;
 }`);
 compile(gl.FRAGMENT_SHADER,`precision mediump float; varying vec3 rgb; void main(){gl_FragColor=vec4(rgb,1.);}`);
 gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))return null;
 gl.useProgram(program);
 gl.enable(gl.DEPTH_TEST);
 gl.clearColor(0,0,0,0);
 const camera=gl.getUniformLocation(program,"camera");
 const buf=gl.createBuffer(),indices=gl.createBuffer();
 gl.bindBuffer(gl.ARRAY_BUFFER,buf);
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indices);
 ["pos","normal","color"].forEach((key,i)=>{
   const loc=gl.getAttribLocation(program,key);
   gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,3,gl.FLOAT,false,36,i*12);
 });
 return {
   dispose(){gl.deleteBuffer(buf);gl.deleteBuffer(indices);gl.deleteProgram(program);},
   paint(v:Float32Array,f:Uint16Array,n:number,count:number,angle:number,cy:number,zoom:number,cx:number,changed:boolean){
     if(changed){
       gl.bufferData(gl.ARRAY_BUFFER,v.subarray(0,count),gl.DYNAMIC_DRAW);
       gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,f.subarray(0,n),gl.DYNAMIC_DRAW);
     }
     gl.uniform4f(camera,angle,cy,zoom,cx);
     gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
     gl.drawElements(gl.TRIANGLES,n,gl.UNSIGNED_SHORT,0);
   }
 };
}

// Rasterize the same indexed mesh when GPU contexts are unavailable.
function software(canvas:HTMLCanvasElement){
 const ctx=canvas.getContext("2d");
 if(!ctx)return null;
 const size=480;
 canvas.width=canvas.height=size;
 const image=ctx.createImageData(size,size);
 const depth=new Float32Array(size*size);
 const projected=new Float32Array(590000);
 return {
   dispose(){ctx.clearRect(0,0,size,size);},
   paint(v:Float32Array,f:Uint16Array,n:number,count:number,angle:number,cy:number,zoom:number,cx:number){
     const scale=size/(2*zoom),c=Math.cos(angle),s=Math.sin(angle),p=projected;
     depth.fill(-Infinity);image.data.fill(0);
     for(let j=0;j<count;j+=9){
       p[j]=size/2+scale*(c*v[j]+s*v[j+2]-cx);
       p[j+1]=size/2-scale*(v[j+1]-cy);
       p[j+2]=c*v[j+2]-s*v[j];
       const x=c*v[j+3]+s*v[j+5],y=v[j+4],z=c*v[j+5]-s*v[j+3];
       const len=Math.hypot(x,y,z)||1;
       const light=.48+.56*Math.max(0,(-.6*x+.75*y+.62*z)/len)+.22*Math.max(0,(.8*x+.3*y+.1*z)/len);
       const rim=(1-Math.abs(z)/len)**3;
       for(let k=0;k<3;k++)p[j+3+k]=255*(v[j+6+k]*light+rim*(k===1?.29:.16));
     }
     for(let i=0;i<n;i+=3){
       const a=f[i]*9,b=f[i+1]*9,d=f[i+2]*9;
       const dx=p[b]-p[a],dy=p[b+1]-p[a+1],ex=p[d]-p[a],ey=p[d+1]-p[a+1];
       const det=dx*ey-dy*ex;
       if(Math.abs(det)<.00001)continue;
       const left=Math.max(0,Math.ceil(Math.min(p[a],p[b],p[d])));
       const right=Math.min(size-1,Math.max(p[a],p[b],p[d]));
       const top=Math.max(0,Math.ceil(Math.min(p[a+1],p[b+1],p[d+1])));
       const bottom=Math.min(size-1,Math.max(p[a+1],p[b+1],p[d+1]));
       for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
         const u=((x-p[a])*ey-(y-p[a+1])*ex)/det;
         const w=(dx*(y-p[a+1])-dy*(x-p[a]))/det,h=1-u-w;
         if(Math.min(u,w,h)<-1e-6)continue;
         const pos=y*size+x,z=h*p[a+2]+u*p[b+2]+w*p[d+2];
         if(z<=depth[pos])continue;
         depth[pos]=z;
         for(let k=0;k<3;k++)image.data[4*pos+k]=h*p[a+3+k]+u*p[b+3+k]+w*p[d+3+k];
         image.data[4*pos+3]=255;
       }
     }
     ctx.putImageData(image,0,0);
   }
 };
}

export function renderer(canvas:HTMLCanvasElement){
 const display=gpu(canvas)??software(canvas);
 if(!display)return null;
 const vertices=new Float32Array(590000),faces=new Uint16Array(390000);
 const sides=40;
 let female=false;
 let pixels:ImageData|undefined;
 const detail=new Map<Section[],Section[]>();
 function smooth(shape:Section[],steps:number){
   if(detail.has(shape))return detail.get(shape)!;
   const out:Section[]=[];
   for(let j=0;j<=steps;j++){
     const t=shape[shape.length-1][0]*j/steps,hi=shape.findIndex(row=>row[0]>=t);
     const a=shape[Math.max(0,hi-1)],b=shape[hi];
     const mix=(t-a[0])/(b[0]-a[0]||1);
     out.push([t,a[1]+mix*(b[1]-a[1]),a[2]+mix*(b[2]-a[2]),(a[3]??0)+mix*((b[3]??0)-(a[3]??0))]);
   }
   if(shape===head||shape===torso)detail.set(shape,out);
   return out;
 }
 function sample(x:number,y:number,base:number[]){
   if(!pixels)return base;
   const i=4*(Math.round(y*pixels.height/800)*pixels.width+Math.round(x*pixels.width/800));
   const d=pixels.data;
   if(d[i]<12 && d[i+1]<54)return base;
   return [d[i]/220,d[i+1]/220,d[i+2]/220];
 }
 let count=0,n=0,highlight=0;
 const draw:Paint=(a,b,shape,color,ref=axis)=>{
   const y=unit(diff(b,a)),z=unit(cross(Math.abs(unit(diff(b,a))[0])>.999&&ref===axis?[0,1,0]:ref,y)),x=cross(y,z);
   const skin=[.82,.56,.39],suit=[.13,.30,.24],lime=[.69,.94,.23];
   const base=color===11?skin:color===13?[.16,.09,.05]:color===8?lime:color===9?[.4,.5,.46]:color===15?[.14,.17,.14]:suit;
   if(color===12||color===10)shape=smooth(shape,color===12?32:48);
   const len=Math.hypot(...diff(b,a));
   for(let j=0;j<shape.length;j++){
     const [u,w,d,offset=0]=shape[j],lo=shape[Math.max(j-1,0)],hi=shape[Math.min(j+1,shape.length-1)];
     const center=along(a,b,u);
     for(let i=0;i<sides;i++){
       const theta=i*Math.PI*2/sides,c=Math.cos(theta),s=Math.sin(theta);
       let col=base;
       if(color===12){
         const rear=s<0;
         const mid=female?101:rear?107:110;
         col=Math.abs(c)>.78?sample(502+s*d*2,(female?60:56)-u*(female?42:46),s<0?[.16,.09,.05]:skin):sample(mid+c*w*1.87,(rear?400:0)+(female?60:56)-u*(female?42:46),u>.86||rear?[.16,.09,.05]:skin);
       }else if(color===10){
         const rear=s<0;
         const mid=female?101:rear?107:110;
         col=sample(mid+c*w*1.8,(rear?400:0)+(female?153:165)-u*(female?86:99),suit);
         if((highlight===2&&!rear&&u>.64&&u<.94)||(highlight===1&&!rear&&u>.22&&u<.65&&Math.abs(c)<.6)||(highlight===5&&rear&&u>.3))col=lime;
       }else if(color===highlight)col=lime;
       else if([0,3,14,16,4].includes(color)&&i%10===3)col=[.55,.38,.18];
       const fit=female&&[3,4,14,16].includes(color)?.86:1;
       const slope=((hi[1]-lo[1])*c*c+(hi[2]-lo[2])*s*s)/((hi[0]-lo[0])*len);
       const k=count/9,l=k+(i===sides-1?1-sides:1);
       if(j){
         faces[n++]=k;faces[n++]=l;faces[n++]=k-sides;
         faces[n++]=l;faces[n++]=l-sides;faces[n++]=k-sides;
       }
       for(let h=0;h<3;h++)vertices[count++]=center[h]+x[h]*w*c*fit+z[h]*(d*s*fit+offset);
       for(let h=0;h<3;h++)vertices[count++]=x[h]*c+z[h]*s-y[h]*slope;
       for(let h=0;h<3;h++)vertices[count++]=col[h];
     }
   }
 };
 let last="";
 return {
   setModel(isFemale:boolean,image:ImageData){female=isFemale;pixels=image;last="";},
   render(angle:number,zone:number,id:number,t:number){
     const key=zone+"/"+id+"/"+t;
     const changed=key!==last;
     if(changed){
       count=0;n=0;highlight=zone;
       pose(draw,id,t,female);
       last=key;
     }
     const floor=id>=2&&id<=5||id===10||id===11;
     display.paint(vertices,faces,n,count,angle,id<0?94:floor?43:id===9?60:105,id<0?96:floor?120:id===9?96:116,floor&&id<6?-52*Math.sin(angle):0,changed);
   },
   dispose(){display.dispose();}
 };
}
