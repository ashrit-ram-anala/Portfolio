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
 vec4 sampled=texture2D(scene,sampleUV+offset);
 vec3 color=sampled.rgb;
 float light=pow(rim,9.)*(.16+.2*max(0.,dot(n,normalize(vec2(-1.,1.)))));
 color=mix(color,vec3(.92,.98,1.),light);
 gl_FragColor=vec4(color,edge*sampled.a);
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
   const texture=gl.createTexture()!;gl.bindTexture(gl.TEXTURE_2D,texture);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
   el.prepend(canvas);el.classList.add("has-liquid-lens");states.push({el,canvas,gl,source,ctx,texture,program});
  });
  const clipped = new Map<HTMLCanvasElement,string>();
  let frame=0,last=0;
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  const draw=(now:number)=>{
   if(now-last>(reduced.matches?250:50)){
    last=now;
    const scenery=Array.from(document.querySelectorAll<HTMLCanvasElement>("canvas:not(.liquid-lens):not(.sand-drawing):not(.bioluminescence)"));
    // Hide originals only beneath lenses. drawImage still reads their unmasked pixels,
    // so each creature is displayed once: normally outside, refracted inside.
    for (const image of scenery) {
      const b=image.getBoundingClientRect();if(!b.width||!b.height)continue;
      let path=`M0 0H${b.width}V${b.height}H0Z`;
      for(const state of states){
        const r=state.el.getBoundingClientRect();
        if(r.right<=b.left||r.left>=b.right||r.bottom<=b.top||r.top>=b.bottom)continue;
        const x=r.left-b.left,y=r.top-b.top,w=r.width,h=r.height,a=Math.min(20,w/2,h/2);
        path+=`M${x+a} ${y}H${x+w-a}Q${x+w} ${y} ${x+w} ${y+a}V${y+h-a}Q${x+w} ${y+h} ${x+w-a} ${y+h}H${x+a}Q${x} ${y+h} ${x} ${y+h-a}V${y+a}Q${x} ${y} ${x+a} ${y}Z`;
      }
      if(!clipped.has(image))clipped.set(image,image.style.clipPath);
      const value=`path(evenodd, "${path}")`;
      if(image.style.clipPath!==value)image.style.clipPath=value;
    }
    for(const s of states){
     const r=s.el.getBoundingClientRect();if(r.bottom<0||r.top>innerHeight||!r.width||!r.height)continue;
     const pad=40,w=Math.round(r.width),h=Math.round(r.height);
     if(s.canvas.width!==w||s.canvas.height!==h){s.canvas.width=w;s.canvas.height=h;s.source.width=w+pad*2;s.source.height=h+pad*2;}
     // Keep the actual CSS ocean visible. An opaque reconstruction was darkening
     // Education and Stack once the first GPU frame replaced the native background.
     s.ctx.clearRect(0,0,s.source.width,s.source.height);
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
  return()=>{cancelAnimationFrame(frame);for(const [image,original] of clipped)image.style.clipPath=original;for(const s of states){s.canvas.remove();s.el.classList.remove("has-liquid-lens");s.gl.deleteTexture(s.texture);s.gl.deleteProgram(s.program);}shared.getExtension("WEBGL_lose_context")?.loseContext();};
 },[]);
 return null;
}
