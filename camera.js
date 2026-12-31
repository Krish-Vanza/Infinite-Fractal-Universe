// Zoom amounts are measured in octaves. Image-plane offsets keep the
// point under the cursor stationary through eased zoom gestures.
export const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi))
export function zoomAt(state,amount,anchor=[0,0]){
  const old=state.zoom
  let next=old*2**amount
  if(next>=128){
    next/=128
    state.cycle++
    state.offset=[0,0]
  }else if(next<1 && state.cycle>0){
    next*=128
    state.cycle--
    state.offset=[0,0]
  }else{
    next=Math.max(.54,next)
    const limit=Math.max(0,Math.min(.28,(1-1/next)*.35))
    state.offset=state.offset.map((v,i)=>clamp(v+anchor[i]*(1/old-1/next),-limit,limit))
  }
  state.zoom=next
}
export function orbit(state,dx,dy){
  if(state.world%2){
    state.yaw+=dx
    state.pitch=clamp(state.pitch-dy,-.59,.36)
  }else{
    state.yaw-=dx
    state.pitch+=dy
  }
}
