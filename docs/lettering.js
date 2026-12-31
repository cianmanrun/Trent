// Comic lettering follows the projected lip, independent of the WebGL resolution.
const ink='#151126',paper='#fff5ce',mint='#78ffcf'
const clamp=x=>Math.min(1,Math.max(0,x))
const ease=x=>1-(1-clamp(x))**3
const glyphs={
  '#':[10,10,31,10,31,10,10], '@':[14,17,23,21,23,16,14],
  '!':[14,14,14,14,4,0,4], '%':[25,25,2,4,8,19,19],
  '?':[14,17,1,6,4,0,4], '&':[12,18,20,8,21,18,13],
  B:[30,17,17,30,17,17,30],U:[17,17,17,17,17,17,14],
  Y:[17,17,10,4,4,4,4],tick:[0,1,1,2,18,12,4]
}
function letter(g,char,x,y,unit,color,border=0){
  const mask=glyphs[char]
  for(let i=0;i<7;i++)for(let j=0;j<5;j++){
    if(!(mask[i]&(16>>j)))continue
    g.fillStyle=color
    g.fillRect(x+j*unit-border,y+i*unit-border,unit+.3+border*2,unit+.3+border*2)
  }
}
function burst(g,age,down,[x,y]){
  const color=down?'#ff6047':'#ffc232'
  // A hand-drawn four-prong stress mark, on the hairline opposite the horn.
  if(down){
    g.save()
    g.translate(x-119,y-148)
    const size=ease(age/.18)*clamp((2.24-age)/.36)*(1+.11*Math.sin(age*17))
    g.scale(size,size);g.rotate(-.28)
    for(let k=0;k<4;k++){
      g.rotate(Math.PI/2)
      g.beginPath();g.moveTo(6,-23);g.quadraticCurveTo(5,-5,23,-6)
      g.lineCap='square'
      for(const [paint,width] of [[ink,11],[color,6]]){
        g.strokeStyle=paint;g.lineWidth=width;g.stroke()
      }
    }
    g.restore()
  }
  const words=down?['#@%!','&#!?']:['!@#!','%&!!']
  for(let wave=0;wave<2;wave++)for(let i=0;i<4;i++){
    const t=age-wave*.95-i*.087-.045
    if(t<0||t>1.08)continue
    const c=words[wave][i]
    const u=ease(t/.56),drift=clamp((t-.66)/.42)
    const ax=Math.min(785,x+178-i*42),ay=150+i*22-15*(i%2)
    const px=x+(ax-x)*u+12*drift
    const py=y+(ay-y)*u-24*Math.sin(t*3)-50*drift
    const size=(.21+.79*ease(t/.19))*(1+.13*Math.sin(10*t+i))*(1-.45*drift)
    g.save();g.translate(px,py);g.rotate((i%2?.21:-.14)+.18*Math.sin(t*6+i)-.4*(1-u))
    g.scale(size,size);g.globalAlpha=1-drift**2
    letter(g,c,-15,-17,6,ink,5)
    letter(g,c,-15,-21,6,ink,4)
    letter(g,c,-15,-21,6,(i+wave)%2?paper:color)
    g.restore()
  }
}
function bought(g,age){
  const pop=ease(age/.27),exit=clamp((age-1.68)/.55)
  g.save()
  g.globalAlpha=1-exit
  g.translate(113,327+(1-pop)*100-23*exit+Math.sin(age*5)*3)
  const scale=.52+.48*pop+.085*Math.sin(pop*Math.PI)
  g.scale(scale,scale)
  const box=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)}
  box(-91,-32,182,76,ink);box(-84,-39,168,90,ink)
  box(-85,-26,170,55,mint);box(-79,-32,158,67,mint)
  box(-78,-21,156,44,ink);box(-73,-26,146,54,ink)
  letter(g,'tick',-65,-18,5,mint)
  for(let i=0;i<3;i++)letter(g,'BUY'[i],i*33-28,-18,5,paper)
  for(let i=0;i<8;i++){
    const p=(age*1.55+i*.367)%1
    const x=(i%2?-1:1)*(48+52*p),y=-42-57*p
    const w=5*Math.sin(p*Math.PI)
    box(x-w,y-w,w*2,w*2,i%3?mint:paper)
  }
  g.restore()
}
export function lettering(canvas,anchor,reduced){
  const g=canvas.getContext('2d')
  let call=-Infinity,bid=-Infinity,down=false,raf=0
  function clear(){
    cancelAnimationFrame(raf);raf=0
    call=bid=-Infinity
    g.clearRect(0,0,840,630)
    canvas.hidden=true
  }
  function draw(){
    raf=0
    const t=performance.now()/1000
    if(document.hidden||reduced.matches||t-Math.max(call,bid)>2.3)return clear()
    canvas.hidden=false
    g.clearRect(0,0,840,630)
    if(t-call<=2.3){
      const [x,y]=anchor()||[.703,.51]
      burst(g,t-call,down,[x*840,y*630])
    }
    if(t-bid<=2.23)bought(g,t-bid)
    raf=requestAnimationFrame(draw)
  }
  return {
    clear,
    fire(type){
      if(reduced.matches||document.hidden)return
      const t=performance.now()/1000
      if(type==='buy')bid=t
      else if(type==='up'||type==='down'){call=t;down=type==='down'}
      else return
      if(!raf)draw()
    }
  }
}
