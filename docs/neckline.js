// The six mandible landmarks run left to right. The underside follows
// the moving jaw, the nape hinges with the skull, and the neckline stays
// pinned to the shoulders. UV coordinates refer to the original portrait.
import {Geometry,Attribute,Vec3} from './renderer.js?v=170'
import {mesh} from './mesh.js'

const shirt={
  jaw:[415,441,478,523,561,598],
  nape:[
    [-.408,1.404,.129,414,588],[-.29,1.228,.346,443,620],[-.11,1.151,.42,479,644],
    [.106,1.148,.425,522,644],[.281,1.228,.344,562,620],[.419,1.41,.141,610,586]
  ],
  // Each section includes the turned collar and both shoulder slopes.
  rows:[
    [[-1.037,.89,.072,225,691],[-.653,1.128,.178,377,639],[-.494,1.33,.221,402,594],
     [-.402,1.258,.273,413,618],[-.28,1.099,.396,445,643],[-.112,1.022,.47,481,668],
     [.116,1.022,.472,529,668],[.292,1.109,.404,577,643],[.411,1.26,.269,609,614],
     [.493,1.316,.211,623,626],[.667,1.116,.18,644,669],[1.035,.887,.071,738,711]],
    [[-1.069,.652,.196,211,753],[-.692,.857,.357,387,697],[-.504,1.039,.421,399,648],
     [-.372,1.012,.445,425,651],[-.26,.926,.506,460,678],[-.092,.843,.54,493,697],
     [.098,.839,.54,545,699],[.255,.921,.504,575,670],[.37,1.016,.452,600,654],
     [.511,1.048,.407,625,650],[.686,.865,.344,647,707],[1.08,.66,.174,731,766]],
    [[-1.009,.271,.257,231,825],[-.721,.43,.43,350,811],[-.511,.611,.531,397,741],
     [-.369,.658,.562,437,741],[-.274,.68,.582,454,735],[-.148,.647,.6,474,738],
     [.014,.603,.607,514,749],[.145,.648,.599,551,742],[.291,.67,.581,575,740],
     [.503,.606,.532,614,762],[.731,.459,.41,651,810],[1.009,.274,.272,710,822]],
    [[-.927,-.464,.256,231,833],[-.713,-.457,.383,344,834],[-.483,-.455,.482,400,833],
     [-.36,-.451,.51,425,833],[-.248,-.451,.545,448,833],[-.129,-.449,.56,468,833],
     [.001,-.45,.57,506,833],[.132,-.449,.558,551,833],[.26,-.451,.535,583,833],
     [.479,-.451,.492,613,833],[.709,-.452,.391,647,846],[.937,-.453,.235,693,860]]
  ]
}
const hoodie={
  jaw:[936,966,992,1028,1053,1082],
  nape:[
    [-.342,1.419,.105,960,614],[-.237,1.251,.311,970,626],[-.11,1.19,.382,992,634],
    [.093,1.194,.39,1024,636],[.257,1.245,.298,1061,609],[.352,1.446,.119,1096,577]
  ],
  rows:[
    [[-1.054,.865,.086,796,724],[-.691,1.245,.126,876,651],[-.41,1.414,.134,938,609],
     [-.354,1.234,.226,958,638],[-.239,1.155,.351,975,658],[-.097,1.052,.413,1000,676],
     [.083,1.05,.425,1033,684],[.249,1.149,.36,1071,648],[.363,1.255,.204,1101,609],
     [.428,1.507,.116,1112,582],[.723,1.311,.149,1197,617],[1.053,.899,.096,1341,712]],
    [[-1.097,.575,.18,799,781],[-.714,.862,.39,868,708],[-.561,1.032,.436,911,661],
     [-.374,.962,.456,951,674],[-.264,.922,.474,976,686],[-.096,.861,.491,1008,714],
     [.091,.854,.488,1069,713],[.235,.92,.462,1107,702],[.352,.953,.442,1136,673],
     [.57,1.047,.413,1172,696],[.748,.876,.37,1256,706],[1.096,.582,.179,1345,769]],
    [[-1.032,.289,.23,792,847],[-.767,.493,.416,866,783],[-.525,.591,.5,926,755],
     [-.346,.625,.538,965,764],[-.217,.701,.553,1004,749],[-.104,.712,.562,1020,743],
     [.049,.605,.58,1049,781],[.176,.74,.563,1087,745],[.296,.677,.538,1123,760],
     [.541,.599,.505,1167,755],[.742,.49,.434,1255,789],[1.029,.273,.244,1326,831]],
    [[-.949,-.475,.262,795,925],[-.729,-.47,.387,868,826],[-.497,-.464,.494,923,826],
     [-.347,-.461,.525,967,826],[-.219,-.46,.544,998,826],[-.103,-.459,.554,1021,826],
     [.027,-.459,.559,1049,826],[.161,-.46,.546,1088,826],[.303,-.463,.523,1124,826],
     [.519,-.465,.482,1181,827],[.732,-.464,.373,1247,832],[.948,-.465,.242,1310,891]]
  ]
}

export function neckline(torso,head,hot,material,lower,jawPosition){
  const {jaw,nape,rows}=hot?hoodie:shirt
  const anchors=jaw.map(x=>lower.points.findIndex(([u])=>u===x))
  // Start beneath the chin inside the shadow. Reusing the contour UVs
  // here would sample a sliver of sky when the jaw turns away.
  const rimUV=hot?[[965,607],[980,628],[1006,637],[1029,626],[1065,600],[1091,568]]
                 :[[419,588],[450,618],[481,641],[523,635],[564,610],[601,584]]
  const rim=rimUV.map(([u,v])=>[0,0,0,u,v])
  const vertices=[...rim,...nape,...rows.flat()]
  // Wrap both sides of the neck behind the jaw, including the extra
  // length exposed below the ear when the caller looks up and out.
  const triangles=[]
  const wings=[]
  for(const sign of [-1,1]){
    const left=sign===-1
    const base=vertices.length
    const j=left?0:5
    const cheek=lower.points.findIndex(([u])=>u===(hot?(left?908:1095):(left?393:627)))
    const [u,v]=hot?(left?[962,614]:[1093,590]):(left?[416,612]:[604,606])
    vertices.push([0,0,0,u,v],[0,0,0,u,v+20],[0,0,0,u-sign*4,v+30],
                  [sign*.293,1.175,-.076,u,v+22])
    triangles.push(j,base,6+j,base,base+1,6+j,base+1,base+2,6+j,
      6+j,base+2,15+j,base+2,base+3,15+j,base+1,base+3,base+2)
    wings.push({sign,base,cheek})
  }
  function join(a,b,n){
    for(let i=0;i<n-1;i++)triangles.push(a+i,b+i,b+i+1,a+i,b+i+1,a+i+1)
  }
  join(0,6,6)
  join(6,15,6)
  triangles.push(6,14,15,11,20,21)
  for(let k=12;k<12*rows.length;k+=12)join(k,k+12,12)
  const geo=new Geometry()
  const xyz=new Attribute(new Float32Array(vertices.flatMap(v=>v.slice(0,3))),3)
  const uv=new Attribute(new Float32Array(vertices.flatMap(v=>[v[3]/1448,1-v[4]/1086])),2)
  geo.setAttribute('position',xyz)
  geo.setAttribute('uv',uv)
  geo.setIndex(triangles)
  // Soft contact shading follows the chin. The shirt and hood use the
  // same lighting as the original artwork outside the occluded area.
  const shade=new Attribute(new Float32Array(vertices.length*3).fill(1),3)
  geo.setAttribute('color',shade)
  const cloth=material.clone()
  cloth.vertexColors=true
  mesh(torso,cloth,geo).frustumCulled=false
  const point=new Vec3(),pivot=new Vec3(0,2.335,.056)
  return ()=>{
    for(let j=0;j<6;j++){
      const i=anchors[j]
      point.fromBufferAttribute(jawPosition,i).applyQuaternion(head.quaternion).add(head.position)
      xyz.setXYZ(j,point.x,point.y,point.z)
      shade.setXYZ(j,.54,.455,.47)
      const [x,y,z]=nape[j]
      const side=Math.abs(x)/.425
      const w=.25+.26*side
      point.set(x,y,z).sub(pivot).applyQuaternion(head.quaternion).add(head.position)
      const cover=Math.min(.4,Math.max(.06,.24-(xyz.getY(j)-y)*.92))
      shade.setXYZ(6+j,1-cover,1-cover*1.18,1-cover*1.12)
      xyz.setXYZ(6+j,x+(point.x-x)*w,y+(point.y-y)*w,z+(point.z-z)*w)
    }
    for(const {sign,base,cheek} of wings){
      point.fromBufferAttribute(jawPosition,cheek).applyQuaternion(head.quaternion).add(head.position)
      xyz.setXYZ(base,point.x,point.y,point.z)
      shade.setXYZ(base,.52,.43,.45)
      shade.setXYZ(base+1,.66,.59,.62)
      point.set(sign*(hot?.316:.363),-.551,-.057).applyQuaternion(head.quaternion).add(head.position)
      xyz.setXYZ(base+1,point.x,point.y,point.z)
      xyz.setXYZ(base+2,sign*(hot?.328:.366)+head.position.x*.38,1.425,.009)
    }
    shade.needsUpdate=xyz.needsUpdate=true
  }
}
