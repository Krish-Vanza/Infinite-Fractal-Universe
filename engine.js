export const palettes = [
  ['Supernova', [2.05,.82,.32], [.38,.19,1.56]],
  ['Lagoon', [1.4,.92,.55], [.03,.68,.79]],
  ['Cinder', [1.7,.42,.12], [.64,.06,.13]],
  ['Mirage', [1.6,.52,.23],[.68,.18,.76]],
  ['Glacier', [1.05,1.3,1.48],[.1,.31,.95]],
  ['Orchid', [1.22,.4,.75], [.35,.21,.94]],
  ['Chlorophyll',[1.34,1.24,.52],[.07,.78,.39]],
  ['Silver',[1.32,1.32,1.32],[.47,.5,.56]]
]
export const worlds = [
  ['Mandelbulb',8,0,.35,.38],
  ['Tidal Peaks',7,.3,0,-.035],
  ['Ember Vault',7,.08,.45,.7],
  ['Dusk Valley',5,2,0,-.03],
  ['Frost Bloom',5,.7,-.15,1.35]
]
export function preset(world){
  let [,power,twist,yaw,pitch]=worlds[world]
  return {world,power,twist,yaw,pitch,steps:world%2?9:11,lightAngle:.85,reflection:world%2?.92:.38,
    exposure:1.15,palette:world,zoom:1,cycle:0,offset:[0,0],speedTime:0,expression:'k'}
}

const vertex=`#version 300 es
void main(){
  vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(2.*p-1.,0.,1.);
}`
export async function engine(canvas){
  const gl=canvas.getContext('webgl2',{antialias:false,alpha:false,preserveDrawingBuffer:true})
  if(!gl)throw Error("This explorer needs WebGL 2. Enable hardware acceleration and reload.")
  const response=await fetch('./world.frag')
  if(!response.ok)throw Error('Could not load world.frag. Reload to try again.')
  const source=await response.text()
  function shader(type,code){
    const s=gl.createShader(type)
    gl.shaderSource(s,code)
    gl.compileShader(s)
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){
      const message=gl.getShaderInfoLog(s)
      gl.deleteShader(s)
      throw Error(message)
    }
    return s
  }
  const vs=shader(gl.VERTEX_SHADER,vertex)
  let program, uniforms
  function compile(formula){
    const fs=shader(gl.FRAGMENT_SHADER,source.replace('/*EXPRESSION*/',formula))
    const next=gl.createProgram()
    gl.attachShader(next,vs)
    gl.attachShader(next,fs)
    gl.linkProgram(next)
    gl.deleteShader(fs)
    if(!gl.getProgramParameter(next,gl.LINK_STATUS)){
      const message=gl.getProgramInfoLog(next)
      gl.deleteProgram(next)
      throw Error(message)
    }
    if(program)gl.deleteProgram(program)
    gl.useProgram(next)
    program=next
    uniforms={}
    for(let i=0;i<gl.getProgramParameter(program,gl.ACTIVE_UNIFORMS);i++){
      const {name,type}=gl.getActiveUniform(program,i)
      const location=gl.getUniformLocation(program,name)
      uniforms[name]=value=>{
        if(type===gl.FLOAT)gl.uniform1f(location,value)
        else if(type===gl.FLOAT_VEC3)gl.uniform3fv(location,value)
        else if(type===gl.FLOAT_VEC2)gl.uniform2fv(location,value)
        else gl.uniform1i(location,value)
      }
    }
  }
  compile('k')
  function resize(w,h){
    if(canvas.width!==w || canvas.height!==h){
      canvas.width=w
      canvas.height=h
    }
  }
  function paint(state,w,h,draft=false){
    gl.viewport(0,0,w,h)
    const [,keyColor,fillColor]=palettes[state.palette]
    const args={...state,resolution:[w,h],keyColor,fillColor,draft}
    for(const key in uniforms)uniforms[key](args[key])
    gl.drawArrays(gl.TRIANGLES,0,3)
  }
  function draw(state,w,h,draft=false){
    resize(w,h)
    paint(state,w,h,draft)
  }
  // Keep the interactive frame visible until every strip has been drawn.
  const buffer=gl.createRenderbuffer(), target=gl.createFramebuffer()
  let row=0
  function attach(w,h){
    gl.bindFramebuffer(gl.FRAMEBUFFER,target)
    gl.bindRenderbuffer(gl.RENDERBUFFER,buffer)
    gl.renderbufferStorage(gl.RENDERBUFFER,gl.RGBA8,w,h)
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.RENDERBUFFER,buffer)
  }
  function refine(state,w,h,budget){
    if(row===0)attach(w,h)
    else gl.bindFramebuffer(gl.FRAMEBUFFER,target)
    const rows=Math.max(1,Math.floor(budget/w))
    gl.enable(gl.SCISSOR_TEST)
    gl.scissor(0,row,w,rows)
    paint(state,w,h)
    gl.disable(gl.SCISSOR_TEST)
    row+=rows
    gl.bindFramebuffer(gl.FRAMEBUFFER,null)
    if(row>=h){
      resize(w,h)
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER,target)
      gl.blitFramebuffer(0,0,w,h,0,0,w,h,gl.COLOR_BUFFER_BIT,gl.NEAREST)
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER,null)
      row=0
    }
    signal()
    return row===0
  }
  // Generate thumbnails with the current device's WebGL implementation.
  // Call only between completed frames, before any user formula is active.
  function thumbnail(index){
    const w=168,h=120
    const s=preset(index)
    s.zoom=[1.38,1,1.45,1,1.42][index]
    attach(w,h)
    const pixels=new Uint8Array(4*w*h)
    try{
      paint(s,w,h)
      gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
    }finally{gl.bindFramebuffer(gl.FRAMEBUFFER,null)}
    const tile=document.createElement('canvas')
    tile.width=w
    tile.height=h
    const ctx=tile.getContext('2d')
    const image=ctx.createImageData(w,h)
    for(let y=0;y<h;y++){
      const from=(h-y-1)*4*w
      image.data.set(pixels.subarray(from,from+4*w),y*4*w)
    }
    ctx.putImageData(image,0,0)
    return tile.toDataURL()
  }
  // Allow one outstanding frame so slow devices don't accumulate input lag.
  let fence
  function busy(){
    if(!fence)return false
    if(gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED)return true
    gl.deleteSync(fence)
    fence=null
    return false
  }
  function submit(...args){
    row=0
    draw(...args)
    signal()
  }
  function signal(){
    fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
    gl.flush()
  }
  return {draw,compile,busy,submit,refine,thumbnail}
}
