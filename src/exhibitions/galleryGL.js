import {WebGLRenderer,Scene,OrthographicCamera,PlaneGeometry,Mesh,ShaderMaterial,Texture,Vector2,SRGBColorSpace,MathUtils} from 'three'

/*
  Selected Work gallery renderer.
  One scroll-aligned canvas draws each visible image from its DOM rectangle.
  The padded viewport leaves room for mesh deformation. The scissor keeps fragments
  inside the artwork so the motion cannot reach captions or other projects.
*/
const vertex=`
  uniform float velocity;
  uniform float hover;
  uniform vec2 cursor;
  uniform vec2 pad;
  varying vec2 vUv;
  void main(){
    vUv=uv;
    vec3 p=position;
    float arch=sin(uv.x*3.14159265);
    float ends=uv.y*2.0-1.0;
    float v=clamp(velocity,-1.3,1.3);
    // elastic scroll bend: the body leads, the sides lag, the frame leans and pinches slightly
    p.y+=v*0.092*arch*(0.62+0.38*cos(p.y*3.14159265));
    p.x+=v*0.018*ends*arch;
    p.x*=1.0-min(abs(v),1.0)*0.028*arch;
    // pointer: tilt toward the cursor and swell under it
    vec2 d=uv-cursor;
    float swell=hover*exp(-dot(d,d)*9.0);
    float z=hover*((uv.x-.5)*(cursor.x-.5)+(uv.y-.5)*(cursor.y-.5))*.18+swell*.05;
    p.xy*=1.0+hover*.012;
    gl_Position=vec4(p.xy*2.0*pad,0.,1.-z);
  }`

const fragment=`
  uniform sampler2D photo;
  uniform vec2 cover;
  uniform float biasY;
  uniform float slack;
  uniform float parallax;
  uniform vec2 cursor;
  uniform vec2 wake;
  uniform float aspect;
  uniform float velocity;
  uniform float hover;
  uniform float focus;
  uniform float reveal;
  varying vec2 vUv;
  float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
  void main(){
    float v=clamp(velocity,-1.3,1.3);
    vec2 d=vUv-cursor;
    d.x*=aspect;
    float lens=exp(-dot(d,d)*8.0)*hover;

    // cover-fit crop, entrance zoom, hover zoom and scroll parallax inside the frame
    float zoom=1.0+hover*.05+(1.0-reveal)*.2;
    vec2 uv=(vUv-.5)*cover/zoom+.5;
    uv.y+=biasY+parallax*slack*.28;
    uv-=(vUv-cursor)*lens*.045;
    uv+=wake*lens*.85;
    uv.y+=v*.026*sin(vUv.x*3.14159265);

    // channel separation follows scroll speed and the pointer wake
    float split=abs(v)*.0042*sin(vUv.x*1.5707963+.8)+lens*.0036+length(wake)*lens*.5;
    vec2 dir=normalize(vec2(.35,1.0));
    vec3 col;
    col.r=texture2D(photo,uv+dir*split).r;
    col.g=texture2D(photo,uv).g;
    col.b=texture2D(photo,uv-dir*split).b;

    // light motion blur only while the page is moving
    float blur=clamp(abs(v),0.,1.)*.012;
    if(blur>.0016){
      vec3 a=texture2D(photo,uv+vec2(0.,blur)).rgb;
      vec3 b=texture2D(photo,uv-vec2(0.,blur)).rgb;
      col=mix(col,(col+a+b)/3.,.65);
    }

    // focus pull: neighbouring frames recede while one is held
    float others=focus*(1.0-hover);
    float luma=dot(col,vec3(.2126,.7152,.0722));
    col=mix(vec3(luma),col,1.0-others*.5);
    col*=1.0-others*.34;
    // champagne light under the pointer, soft vignette
    col+=vec3(.89,.72,.42)*lens*.05;
    vec2 q=vUv-.5;
    col*=mix(.82,1.0,1.0-dot(q,q)*1.1);

    gl_FragColor=vec4(col,1.);
    #include <colorspace_fragment>
    gl_FragColor.rgb+=(hash(gl_FragCoord.xy)-.5)*(.018+abs(v)*.02);

    // entrance curtain: rises diagonally from the lower left
    float curtain=reveal*1.4;
    float mask=smoothstep(0.,.22,curtain-vUv.y-vUv.x*.12);
    gl_FragColor=vec4(gl_FragColor.rgb*mask,mask);
  }`

export function attachGallery(root,canvas){
  const scroll=root.closest('dialog')||window
  const page=scroll===window
  const readY=()=>page?window.scrollY:scroll.scrollTop
  let renderer
  try{renderer=new WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'})}catch{return}
  const scene=new Scene(),camera=new OrthographicCamera(-1,1,1,-1,0,2),geometry=new PlaneGeometry(1,1,40,24)
  const uniforms={
    photo:{value:null},cover:{value:new Vector2(1,1)},biasY:{value:0},slack:{value:0},parallax:{value:0},
    cursor:{value:new Vector2(.5,.5)},wake:{value:new Vector2()},pad:{value:new Vector2(1,1)},aspect:{value:1},
    velocity:{value:0},hover:{value:0},focus:{value:0},reveal:{value:1}
  }
  const material=new ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms})
  scene.add(new Mesh(geometry,material))
  renderer.autoClear=false
  renderer.setClearColor(0,0)
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5))
  const anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy())
  const wake=uniforms.wake.value
  const textures=new Map()
  let frame=0,disposed=false,width=0,height=0,lastY=readY(),last=performance.now(),velocity=0,target=0,change=0,springSpeed=0
  let pointerX=-1,pointerY=-1,lastPointerX=-1,lastPointerY=-1,hover=0
  const request=()=>{if(!disposed&&!frame)frame=requestAnimationFrame(draw)}

  // Textures swap in place: the previous bitmap stays on screen until the new one is ready.
  function load(img,item){
    const src=img.currentSrc
    item.loading=true
    createImageBitmap(img,{imageOrientation:'flipY'}).then(bitmap=>{
      if(disposed||textures.get(img)!==item){bitmap.close();return}
      const texture=new Texture(bitmap)
      texture.flipY=false
      texture.colorSpace=SRGBColorSpace
      texture.anisotropy=anisotropy
      texture.needsUpdate=true
      item.texture?.dispose();item.bitmap?.close()
      item.texture=texture;item.bitmap=bitmap;item.src=src;item.loading=false
      request()
    }).catch(()=>{
      item.loading=false;item.src=src
      if(!item.texture)delete img.dataset.gl
    })
  }

  function draw(now){
    frame=0
    const viewport=page?{left:0,top:0}:scroll.getBoundingClientRect()
    const w=page?document.documentElement.clientWidth:scroll.clientWidth
    const h=page?window.innerHeight:scroll.clientHeight
    const bounds=root.getBoundingClientRect()
    // Scroll the canvas with the cards, including between native scroll events and the next WebGL frame.
    // Anchor the page canvas to the layout edge even when Chrome restores a prior horizontal offset.
    canvas.style.left=(viewport.left-bounds.left-(page?window.scrollX:0))+'px'
    canvas.style.top=(viewport.top-bounds.top)+'px'
    if(w!==width||h!==height){width=w;height=h;renderer.setSize(w,h,true)}
    const elapsed=Math.min(45,now-last),dt=elapsed/1000,delta=readY()-lastY
    if(delta){
      target=MathUtils.clamp(delta/Math.max(elapsed,12)*.42,-1.25,1.25)
      change=now
    }
    if(now-change>32)target=0
    for(let time=dt;time>0;){
      const step=Math.min(time,1/120)
      springSpeed+=((target-velocity)*240-springSpeed*20)*step
      velocity+=springSpeed*step
      time-=step
    }
    lastY=readY();last=now
    const moveX=pointerX<0||lastPointerX<0?0:pointerX-lastPointerX,moveY=pointerY<0||lastPointerY<0?0:pointerY-lastPointerY
    lastPointerX=pointerX;lastPointerY=pointerY
    wake.x=MathUtils.damp(wake.x,MathUtils.clamp(moveX/380,-.05,.05),5,dt)
    wake.y=MathUtils.damp(wake.y,MathUtils.clamp(-moveY/380,-.05,.05),5,dt)

    renderer.setScissorTest(false);renderer.clear()
    renderer.setScissorTest(true)
    const images=new Set(root.querySelectorAll('.work-art img'))
    for(const [img,item] of textures)if(!images.has(img)){item.texture?.dispose();item.bitmap?.close();textures.delete(img);delete img.dataset.gl}
    uniforms.velocity.value=velocity
    uniforms.focus.value=hover
    const drawn=new Set()
    let activeHover=false,animating=false
    for(const img of images){
      if(!img.complete||!img.naturalWidth)continue
      const rect=img.getBoundingClientRect()
      const x=Math.round(rect.left-viewport.left),y=Math.round(rect.top-viewport.top),iw=Math.round(rect.width),ih=Math.round(rect.height)
      // images inside a generous margin are prepared early; only images in view are drawn
      if(iw<2||ih<2||y+ih<-h*.6||y>h*1.6)continue
      let item=textures.get(img)
      if(!item){
        item={src:'',texture:null,bitmap:null,amount:0,t:.39,loading:false}
        textures.set(img,item)
      }
      if(!item.loading&&item.src!==img.currentSrc)load(img,item)
      if(!item.texture)continue
      const padX=Math.round(iw*.07),padY=Math.round(ih*.17)
      if(y+ih<=0||y>=h||x+iw<=0||x>=w)continue
      const inside=pointerX>=rect.left&&pointerX<=rect.right&&pointerY>=rect.top&&pointerY<=rect.bottom
      activeHover ||=inside
      item.amount=MathUtils.damp(item.amount,inside?1:0,7,dt)
      if(Math.abs(item.amount-(inside?1:0))>.004)animating=true
      if(item.t<1){item.t=Math.min(1,item.t+dt/1.25);animating=true}
      const crop=img.naturalWidth/img.naturalHeight/(iw/ih)
      const cx=Math.min(1,1/crop),cy=Math.min(1,crop)
      uniforms.cover.value.set(cx,cy)
      uniforms.slack.value=(1-cy)*.5
      uniforms.biasY.value=0
      uniforms.parallax.value=-MathUtils.clamp((y+ih/2-h/2)/(h/2+ih/2),-1,1)
      uniforms.cursor.value.set(MathUtils.clamp((pointerX-rect.left)/iw,0,1),1-MathUtils.clamp((pointerY-rect.top)/ih,0,1))
      uniforms.aspect.value=iw/ih
      uniforms.hover.value=item.amount
      uniforms.reveal.value=1-Math.pow(1-item.t,3)
      uniforms.pad.value.set(iw/(iw+padX*2),ih/(ih+padY*2))
      uniforms.photo.value=item.texture
      const vx=x-padX,vw=iw+padX*2,top=y-padY,bottom=y+ih+padY
      const sx=Math.max(0,Math.ceil(rect.left-viewport.left)),sr=Math.min(w,Math.floor(rect.right-viewport.left))
      const st=Math.max(0,Math.ceil(rect.top-viewport.top)),sb=Math.min(h,Math.floor(rect.bottom-viewport.top))
      if(sr<=sx||sb<=st)continue
      renderer.setViewport(vx,h-bottom,vw,bottom-top)
      renderer.setScissor(sx,h-sb,sr-sx,sb-st)
      renderer.render(scene,camera)
      drawn.add(img)
      img.dataset.gl='1'
    }
    for(const img of images)if(!drawn.has(img))delete img.dataset.gl
    canvas.dataset.drawn=String(drawn.size)
    hover=MathUtils.damp(hover,activeHover?1:0,6,dt)
    root.style.setProperty('--atmosphere-drift',Math.min(145,Math.max(0,viewport.top-bounds.top)*.065)+'px')
    canvas.dataset.velocity=velocity.toFixed(3)
    canvas.dataset.textures=String([...textures.values()].filter(item=>item.texture).length)
    const wakeBusy=Math.abs(wake.x)+Math.abs(wake.y)>.0005
    if(animating||wakeBusy||Math.abs(springSpeed)>.02||Math.abs(velocity)>.003||Math.abs(hover-(activeHover?1:0))>.005||now-change<35)request()
  }
  const move=event=>{if(event.pointerType!=='mouse')return;pointerX=event.clientX;pointerY=event.clientY;request()}
  const leave=()=>{pointerX=-1;pointerY=-1;request()}
  // If the GL context is lost, hand the pictures back to the DOM so nothing goes blank.
  const lost=()=>{disposed=true;cancelAnimationFrame(frame);canvas.hidden=true;for(const img of textures.keys())delete img.dataset.gl}
  const resize=new ResizeObserver(request);resize.observe(page?document.documentElement:scroll);resize.observe(root)
  const mutations=new MutationObserver(request);mutations.observe(root,{childList:true,subtree:true})
  root.addEventListener('load',request,true);root.addEventListener('pointermove',move);root.addEventListener('pointerleave',leave)
  scroll.addEventListener('scroll',request,{passive:true})
  canvas.addEventListener('webglcontextlost',lost)
  request()
  return ()=>{
    disposed=true;cancelAnimationFrame(frame);resize.disconnect();mutations.disconnect()
    root.removeEventListener('load',request,true);root.removeEventListener('pointermove',move);root.removeEventListener('pointerleave',leave);scroll.removeEventListener('scroll',request)
    canvas.removeEventListener('webglcontextlost',lost)
    for(const img of root.querySelectorAll('.work-art img'))delete img.dataset.gl
    for(const {texture,bitmap} of textures.values()){texture?.dispose();bitmap?.close()}
    geometry.dispose();material.dispose();renderer.dispose()
    renderer.forceContextLoss()
  }
}
