"use client";
import { useEffect } from "react";

const vertex = `attribute vec2 position;varying vec2 uv;void main(){uv=position*.5+.5;gl_Position=vec4(position,0.,1.);}`;
const fragment = `precision highp float;
uniform sampler2D scene;uniform vec2 size;uniform float padding;varying vec2 uv;
void main(){
 vec2 p=(uv-.5)*size;
 float radius=min(20.,min(size.x,size.y)*.5);
 vec2 q=abs(p)-(size*.5-radius);
 float d=length(max(q,0.))+min(max(q.x,q.y),0.)-radius;
 float edge=1.-smoothstep(-1.,1.,d);if(edge<.01)discard;
 vec2 n;
 if(q.x>0.&&q.y>0.)n=normalize(max(q,0.))*sign(p);
 else n=q.x>q.y?vec2(sign(p.x),0.):vec2(0.,sign(p.y));
 float rim=1.-smoothstep(0.,32.,-d);
 // A convex lens has a quiet centre and a strongly compressed, rolled perimeter.
 vec2 bend=-n*(pow(rim,1.65)*11.)-p*.012;
 vec2 dimensions=size+padding*2.;
 vec2 sampleUV=(uv*size+padding)/dimensions;
 vec2 offset=bend/dimensions;
 vec3 color=texture2D(scene,sampleUV+offset).rgb;
 float light=pow(rim,9.)*(.16+.2*max(0.,dot(n,normalize(vec2(-1.,1.)))));
 color=mix(color,vec3(.92,.98,1.),light);
 gl_FragColor=vec4(color,edge);
}`;

export function RefractiveGlass() {
 useEffect(()=>{
  // One GPU context shared by every card avoids browser context limits farther down the page.
  const surface=document.createElement("canvas");
  const shared=surface.getContext("webgl",{alpha:true,premultipliedAlpha:false,antialias:true,preserveDrawingBuffer:true});
  if(!shared)return;
  const states: {el:HTMLElement;canvas:HTMLCanvasElement;gl:WebGLRenderingContext;source:HTMLCanvasElement;ctx:CanvasRenderingContext2D;texture:WebGLTexture;program:WebGLProgram}[]=[];
  const compile=(gl:WebGLRenderingContext,type:number,code:string)=>{const shader=gl.createShader(type)!;gl.shaderSource(shader,code);gl.compileShader(shader);return shader;};
  document.querySelectorAll<HTMLElement>(".water-glass").forEach(el=>{
   const canvas=document.createElement("canvas");canvas.className="liquid-lens";canvas.setAttribute("aria-hidden","true");
   const gl=shared;
   const source=document.createElement("canvas"),ctx=source.getContext("2d");if(!gl||!ctx)return;
   const program=gl.createProgram()!;gl.attachShader(program,compile(gl,gl.VERTEX_SHADER,vertex));gl.attachShader(program,compile(gl,gl.FRAGMENT_SHADER,fragment));gl.linkProgram(program);
   if(!gl.getProgramParameter(program,gl.LINK_STATUS))return;
   gl.useProgram(program);const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW);
   const position=gl.getAttribLocation(program,"position");gl.enableVertexAttribArray(position);gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);
   const texture=gl.createTexture()!;gl.bindTexture(gl.TEXTURE_2D,texture);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
   el.prepend(canvas);el.classList.add("has-liquid-lens");states.push({el,canvas,gl,source,ctx,texture,program});
  });
  let frame=0,last=0;
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  const draw=(now:number)=>{
   if(now-last>(reduced.matches?250:50)){
    last=now;
    const scenery=Array.from(document.querySelectorAll<HTMLCanvasElement>("canvas:not(.liquid-lens):not(.sand-drawing):not(.bioluminescence)"));
    for(const s of states){
     const r=s.el.getBoundingClientRect();if(r.bottom<0||r.top>innerHeight||!r.width||!r.height)continue;
     const pad=40,w=Math.round(r.width),h=Math.round(r.height);
     if(s.canvas.width!==w||s.canvas.height!==h){s.canvas.width=w;s.canvas.height=h;s.source.width=w+pad*2;s.source.height=h+pad*2;}
     const night=document.documentElement.dataset.oceanNight==="true";
     const habitat=s.el.closest<HTMLElement>(".habitat");
     const bounds=habitat?.getBoundingClientRect() ?? r;
     const style=habitat?getComputedStyle(habitat):getComputedStyle(s.el);
     const variable=(name:string,fallback:string)=>style.getPropertyValue(name).trim()||fallback;
     // Use one continuous world-space gradient, not a fresh gradient inside each card.
     const start=bounds.top-r.top+pad;
     const gradient=s.ctx.createLinearGradient(0,start,0,start+bounds.height);
     if(habitat?.classList.contains("deep-water")){
      gradient.addColorStop(0,variable("--deep-water-surface","#103e50"));
      gradient.addColorStop(.55,"#102538");
      gradient.addColorStop(1,variable("--deep-water-floor","#101f2c"));
     }else if(habitat?.classList.contains("lake")){
      const waterline=parseFloat(style.getPropertyValue("--waterline"))||160;
      const stop=(y:number,color:string)=>gradient.addColorStop(Math.max(0,Math.min(1,y/bounds.height)),color);
      stop(0,variable("--horizon","#b4d2c9"));
      if(night){stop(waterline,"#405b72");stop(bounds.height*.48,"#416d75");stop(bounds.height*.78,"#355f69");}
      else{stop(48,"#cbded7");stop(waterline,"#b4d2c9");stop(waterline+80,"#93c0b9");stop(bounds.height*.54,"#bcdccc");stop(bounds.height-95,"#9cc9bd");}
      stop(bounds.height,variable("--open-water-surface","#85b7ae"));
     }else{
      gradient.addColorStop(0,variable("--open-water-surface","#85b7ae"));
      if(night){gradient.addColorStop(.22,"#2e5965");gradient.addColorStop(.48,"#244e5d");gradient.addColorStop(.73,"#194454");}
      else{gradient.addColorStop(Math.min(.1,65/bounds.height),"#6ba49f");gradient.addColorStop(Math.min(.2,145/bounds.height),"#438388");gradient.addColorStop(Math.min(.3,224/bounds.height),"#286671");gradient.addColorStop(.65,"#185661");}
      gradient.addColorStop(1,variable("--deep-water-surface","#103e50"));
     }
     s.ctx.fillStyle=gradient;s.ctx.fillRect(0,0,s.source.width,s.source.height);
     if(habitat?.classList.contains("deep-water")){
      // Match the blue radial illumination and its vertical fade from .deep-water::after.
      const left=bounds.left-r.left+pad;
      s.ctx.save();
      s.ctx.translate(left,start);s.ctx.scale(bounds.width,bounds.height);
      const glow=s.ctx.createRadialGradient(.75,.28,0,.75,.28,.85);
      glow.addColorStop(0,"#2c517a76");glow.addColorStop(.6,"#2c517a00");
      s.ctx.restore();s.ctx.fillStyle=glow;
      for(let y=0;y<s.source.height;y+=2){
       const depth=(y-start)/bounds.height;
       s.ctx.globalAlpha=Math.max(0,Math.min(1,depth/.18,(1-depth)/.38));
       s.ctx.fillRect(0,y,s.source.width,2);
      }
      s.ctx.globalAlpha=1;
     }
     for(const image of scenery){const b=image.getBoundingClientRect();if(b.right<r.left-pad||b.left>r.right+pad||b.bottom<r.top-pad||b.top>r.bottom+pad||!image.width||!image.height)continue;
      try{s.ctx.drawImage(image,b.left-r.left+pad,b.top-r.top+pad,b.width,b.height);}catch{}
     }
     const gl=s.gl;
     if(surface.width!==w||surface.height!==h){surface.width=w;surface.height=h;}
     gl.useProgram(s.program);gl.viewport(0,0,w,h);gl.bindTexture(gl.TEXTURE_2D,s.texture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,s.source);
     gl.uniform2f(gl.getUniformLocation(s.program,"size"),w,h);gl.uniform1f(gl.getUniformLocation(s.program,"padding"),pad);gl.drawArrays(gl.TRIANGLES,0,6);
     const output=s.canvas.getContext("2d");
     if(output){output.clearRect(0,0,w,h);output.drawImage(surface,0,0,w,h);}
    }
   }
   frame=requestAnimationFrame(draw);
  };frame=requestAnimationFrame(draw);
  return()=>{cancelAnimationFrame(frame);for(const s of states){s.canvas.remove();s.el.classList.remove("has-liquid-lens");s.gl.deleteTexture(s.texture);s.gl.deleteProgram(s.program);}shared.getExtension("WEBGL_lose_context")?.loseContext();};
 },[]);
 return null;
}
