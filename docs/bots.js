// Two little machines. All geometry is local, including the tiny terminal.
export function bots({canvas,renderer,scene,camera,mat,flat,mesh,cube,Group,Dir,Cyl,screen}) {
  const light = new Dir('#ffe7ce', .83), rim = new Dir('#b5c9ff',1.2)
  light.position.set(1,6,8); rim.position.set(3,7,-4)
  scene.add(light,rim)
  const dark=mat('#212331'),black=mat('#10101c'),metal=mat('#717796'),paper=mat('#fff4d4')
  const teal=mat('#379882'), orange=mat('#eb5427'), mint=flat('#60ffd6'), fire=flat('#ffbc63')
  const ink=flat('#071419'), tin=mat('#bcbace'), white=flat('#ffffef')
  function box(g,m,x,y,z,w,h,d) { return mesh(cube(w,h,d),m,x,y,z,g) }
  function group(g,x,y,z) {
    const obj = new Group(); obj.position.set(x,y,z);g.add(obj);return obj
  }
  const sides=[-1,1]
  function robot(x,hot) {
    const shell=hot?orange:paper,glow=hot?fire:mint,accent=hot?dark:teal
    const root=group(scene,x,2.10,-.76)
    const head=group(root,0,1.97,0)
    box(root,black,0,.63,-.83,1.67,2,.39)
    box(root,accent,0,.38,0,1.25,1.11,.89)
    box(root,dark,0,1,0,.56,.52,.54)
    box(root,shell,0,.54,.46,.82,.64,.08)
    for(let i=0;i<3;i++)box(root,ink,-.21+i*.21,.57,.52,.11,.32,.04)
    // Stepped outer case, recessed CRT and the little chin.
    box(head,shell,0,0,0,1.97,1.41,1.32)
    box(head,shell,0,0,0,1.71,1.63,1.24)
    box(head,dark,0,.055,.666,1.68,1.14,.10)
    box(head,ink,0,.055,.73,1.52,1,.05)
    box(head,glow,.68,-.617,.682,.16,.05,.036)
    for(let i=0;i<5;i++)box(head,dark,-.68+.10*i,-.62,.681,.041,.07,.04)
    const eyes=group(head,0,.15,.77),hands=[]
    for(const side of sides) {
      box(head,metal,side*1.01,0,0,.16,.73,.62)
      box(head,accent,side*1.13,0,0,.21,.57,.56)
      box(head,glow,side*1.13,.07,.29,.11,.17,.02)
      const eye=group(eyes,side*.355,0,0)
      box(eye,glow,0,0,0,.155,.33,.028)
      if(hot)box(eye,fire,0,.253,.008,.43,.1,.03).rotation.z=side*.32
      else box(eye,white,-.02,.105,.02,.104,.091,.02)
      box(head,glow,side*.15,-.158,.77,.085,.077,.04)
      const arm=group(root,side*.795,.61,.23)
      box(arm,accent,0,0,.35,.36,.46,.72)
      box(arm,metal,0,-.1,.91,.31,.36,.64)
      box(arm,shell,0,-.11,1.3,.475,.42,.395)
      for(let i=-1;i<2;i++)box(arm,shell,i*.15,-.21,1.54,.127,.23,.22)
      hands.push(arm)
    }
    const mouth=box(head,glow,0,-.225,.773,.255,.072,.034)
    if(hot) {
      box(head,dark,.42,1,0,.077,.47,.077)
      box(head,fire,.42,1.26,0,.208,.208,.208)
      box(head,dark,0,.87,0,1.63,.123,.34)
      for(const side of sides)box(head,dark,side*1.065,.548,0,.135,.668,.34)
    } else {
      for(let i=0;i<4;i++)box(head,metal,-.55+.17*i,.823,0,.07,.03,.57)
    }
    const desk=group(scene,x,2.1,1.43)
    desk.rotation.y=hot?-.12:.12
    box(desk,metal,0,.05,-.16,1.92,.1,1)
    const lid=group(desk,0,.04,.29);lid.rotation.x=.19
    box(lid,dark,0,.492,0,1.91,1.04,.105)
    if(hot){
      box(lid,fire,0,.594,.064,.104,.24,.03)
      box(lid,fire,0,.35,.064,.104,.084,.03)
    }else{
      for(let i=-1;i<=1;i++)box(lid,mint,i*.025,.53+i*.121,.064,.36,.075,.03)
    }
    const bursts=Array.from({length:7},(_,i)=>box(root,i%2?white:glow,0,0,0,.088,.165,.095))
    return {root,head,eyes,mouth,hands,bursts,hot,at:-10}
  }
  const left=robot(-1.45,false),right=robot(1.45,true)
  // Desk lamp, coffee, and a well-used panic button.
  function tube(color,x,y,z,r,h) {return mesh(new Cyl(r,r,h,10),color,x,y,z)}
  tube(dark,-3.58,2.17,.78,.41,.115)
  box(scene,dark,-3.61,2.91,.78,.085,1.53,.085)
  box(scene,dark,-3.33,3.78,.78,.83,.105,.108).rotation.z=.45
  mesh(new Cyl(.18,.47,.45,8),mat('#ff9a27'),-3.02,3.76,.78).rotation.z=.62
  tube(paper,-2.92,2.408,1.61,.226,.6);tube(dark,-2.92,2.715,1.61,.203,.02)
  box(scene,paper,-3.16,2.43,1.61,.19,.32,.08)
  tube(black,3.14,2.21,1.52,.429,.2)
  const button=tube(mat('#ed3431'),3.14,2.38,1.52,.329,.203)
  for(let i=0;i<3;i++){
    tube(i===1?teal:metal,3.29+i*.28,2.445,.12+i*.281,.19,.68)
    tube(tin,3.29+i*.28,2.8,.12+i*.281,.19,.064)
  }
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  function resize(){
    const ratio=canvas.clientWidth/canvas.clientHeight
    if(!Number.isFinite(ratio)||!ratio)return
    renderer.setSize(Math.round(322*ratio),322,false)
    camera.aspect=ratio;camera.updateProjectionMatrix()
    camera.position.set(0,4.98,Math.max(8.7,11.4/ratio))
    camera.lookAt(0,3.55,-.2)
    draw(performance.now()/1000)
  }
  function paint(data) {
    const g=screen.g, arr=data.slice(-36)
    g.fillStyle='#0c0f18';g.fillRect(0,0,160,92)
    g.fillStyle='#fcf3d7'; g.font='bold 10px monospace';g.fillText('TEST '+arr.at(-1).c.toFixed(2),8,15)
    const min=Math.min(...arr.map(p=>p.l)), range=Math.max(...arr.map(p=>p.h))-min||1
    const y=v=>Math.round(85-(v-min)*59/range)
    arr.forEach(({o,c,h,l},i)=>{
      g.fillStyle=c>o?'#53f6b2':'#fa6847'
      g.fillRect(9+i*4,y(h),1,y(l)-y(h)+1)
      g.fillRect(8+i*4,Math.min(y(o),y(c)),3,Math.abs(y(o)-y(c))+1)
    })
    screen.t.needsUpdate=true
  }
  function draw(now){
    const t=reduced.matches?0:now
    for(const b of [left,right]){
      const {hot,head,eyes,mouth,hands,bursts}=b
      const age=t-b.at, active=age<1.55 && !reduced.matches
      const kick=active?Math.exp(-age*1.7)*Math.abs(Math.sin(age*11)):0
      const p=t+(hot?2.24:0)
      const slam=b.action==='down'
      head.position.y=1.97+.049*Math.sin(p*2.22)+kick*(slam?-.35:.65)
      head.rotation.set(.118+.074*Math.sin(p*1.95)+kick*(slam?.57:-.42),
        (hot?-1:1)*(.156+.117*Math.sin(p*1.4)),Math.sin(2*p)*.032+kick*.14)
      eyes.scale.y=p%4.3<.135 && t>0?.12:1
      mouth.scale.y=active?1+kick*7:1
      hands.forEach((arm,i)=>{arm.rotation.x=.17+Math.sin(9*p+i*3)*.039-kick*(slam?.31:.85)})
      bursts.forEach((s,i)=>{
        s.visible=active && age<.82
        const a=(i-3)*.43
        s.position.set(Math.sin(a)*(1.31+age),2.12+Math.cos(a)*(1.32+age),.24)
        s.rotation.z=-a;s.scale.setScalar(Math.max(0,1-age))
      })
      if(hot)button.position.y=2.38-(slam?.12*kick:0)
    }
    renderer.render(scene,camera)
  }
  new ResizeObserver(resize).observe(canvas)
  let last=0, visible=true
  if('IntersectionObserver' in window) new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting
  }).observe(canvas)
  function tick(ms){
    if(visible&&!document.hidden&&!reduced.matches&&ms-last>47){last=ms;draw(ms/1000)}
    requestAnimationFrame(tick)
  }
  resize(); requestAnimationFrame(tick)
  return (data,action)=>{
    paint(data)
    if(action){
      const b=action==='buy'?left:right
      b.at=performance.now()/1000
      b.action=action
    } else {left.at=right.at=-10}
    draw(performance.now()/1000)
  }
}
