// Seven-segment readout. Keep a plain-text value for selection and assistive technology.
const masks={0:63,1:6,2:91,3:79,4:102,5:109,6:125,7:7,8:127,9:111,'—':64}
const paths=[
  'M1.5 1 2.5 0H11L12 1 10.4 2.7H3Z',
  'M12.5 1.5 13.5 2.5V9.7L12.2 11 10.7 9.5V3.4Z',
  'M12.2 11.6 13.5 12.9V20L12.5 21 10.7 19V13.1Z',
  'M1.5 21.5 3 19.8H10.4L12 21.5 11 22.5H2.5Z',
  'M1.3 11.6 2.8 13.1V19L1 21 0 20V12.9Z',
  'M1 1.5 2.8 3.4V9.5L1.3 11 0 9.7V2.5Z',
  'M1.9 11.25 3.3 9.95H10.2L11.6 11.25 10.2 12.55H3.3Z'
]
function element(name,cls,text){
  const el=document.createElement(name)
  el.className=cls
  if(text!==undefined)el.textContent=text
  return el
}
const svgNS='http://www.w3.org/2000/svg'
function digit(c){
  const svg=document.createElementNS(svgNS,'svg')
  svg.setAttribute('viewBox',c==='.'?'0 0 4 22.5':'0 0 13.5 22.5')
  if(c==='.'){
    const dot=document.createElementNS(svgNS,'circle')
    dot.setAttribute('cx',2);dot.setAttribute('cy',20.7);dot.setAttribute('r',1.8)
    svg.append(dot)
  }else paths.forEach((path,i)=>{
    const segment=document.createElementNS(svgNS,'path')
    segment.setAttribute('d',path)
    if(!(masks[c]&(1<<i)))segment.setAttribute('opacity','.085')
    svg.append(segment)
  })
  return svg
}
export function readout(el,value){
  const text=String(value)
  const [digits,scale]=text.split(' / ')
  if(!/^(?:\d+(?:\.\d+)?|—)$/.test(digits)){el.textContent=text;return}
  const face=element('span','display')
  face.setAttribute('aria-hidden','true')
  const figures=element('span','digits')
  figures.append(...[...digits].map(digit))
  face.append(figures)
  if(scale)face.append(element('span','scale','/ '+scale))
  el.replaceChildren(element('span','sr-value',text),face)
}
