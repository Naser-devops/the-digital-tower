// Join an authored route from a free-walking position. Edges use the live
// capsule sweep, with support checks to keep the search on the same landing.
export function approachPath(from,to,clear){
  if(clear(from,to))return [to]
  const stride=.65,open=[],visited=new Map()
  const key=(x,z)=>x+','+z
  const distance=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2])
  const first={x:0,z:0,p:from,g:0,f:distance(from,to)}
  open.push(first);visited.set(key(0,0),0)
  for(let count=0;open.length&&count<850;count++){
    open.sort((a,b)=>b.f-a.f)
    const n=open.pop()
    if(n.g!==visited.get(key(n.x,n.z)))continue
    if(distance(n.p,to)<2&&clear(n.p,to)){
      const result=[to]
      for(let a=n;a.parent;a=a.parent)result.unshift(a.p)
      return result
    }
    for(const [i,j] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){
      const x=n.x+i,z=n.z+j,id=key(x,z),g=n.g+stride*Math.hypot(i,j)
      if((visited.get(id)??Infinity)<=g)continue
      const p=[from[0]+x*stride,to[1],from[2]+z*stride]
      if(p[0]<3.94||p[0]>18||p[2]<-14||p[2]>0||!clear(n.p,p))continue
      visited.set(id,g);open.push({x,z,p,g,f:g+distance(p,to),parent:n})
    }
  }
  return null
}
