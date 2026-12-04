import Phaser from 'phaser'
import {dragonSkinPoint,type DragonMotion,type DragonSkin} from './dragon-motion.ts'

type Skin={
  readonly visible:boolean
  hide:()=>void
  show:(x:number,y:number,angle:number,alpha:number,motion:DragonMotion)=>void
}

export function createDragonSkin(scene:Phaser.Scene,key:string,kind:DragonSkin,width:number):Skin{
  const frame=scene.textures.getFrame(key)
  const height=frame.height*width/frame.width*(kind==='flight'?.88:1)

  if(scene.sys.game.renderer.type!==Phaser.WEBGL){
    // Retain a readable lightweight rendering in software/canvas-only browsers.
    const image=scene.add.image(0,0,key).setOrigin(1,1).setFlipX(true).setVisible(false)
    return {
      get visible(){return image.visible},
      hide:()=>{image.setVisible(false)},
      show(x,y,angle,alpha,motion){
        if(alpha<=0){image.setVisible(false);return}
        const movement=kind==='flight'?motion.wing*.105:motion.breath*.014-motion.drop*.04
        image.setVisible(true).setPosition(x,y).setAlpha(alpha).setAngle(angle).setDisplaySize(width,height*(1+movement))
      },
    }
  }
  const mesh=scene.add.mesh(0,0,key).setVisible(false).setActive(false)
  mesh.hideCCW=false
  mesh.ignoreDirtyCache=true
  mesh.setOrtho(mesh.width,mesh.height)
  const cols=12,rows=8
  const vertices:number[]=[],uvs:number[]=[],indices:number[]=[]
  for(let row=0;row<=rows;row++)for(let col=0;col<=cols;col++){
    const u=col/cols,v=row/rows
    vertices.push(-u*width,(1-v)*height)
    uvs.push(u,v)
  }
  for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
    const i=row*(cols+1)+col
    indices.push(i,i+1,i+cols+1,i+1,i+cols+2,i+cols+1)
  }
  mesh.addVertices(vertices,uvs,indices)
  const coords=indices.map(i=>({u:(i%(cols+1))/cols,v:Math.floor(i/(cols+1))/rows}))
  return {
    get visible(){return mesh.visible},
    hide:()=>{mesh.setVisible(false).setActive(false)},
    show(x,y,angle,alpha,motion){
      if(alpha<=0){mesh.setVisible(false).setActive(false);return}
      mesh.setActive(true).setVisible(true).setPosition(x,y).setAngle(angle).setAlpha(alpha)
      for(const [i,{u,v}] of coords.entries()){
        const point=dragonSkinPoint(kind,u,v,width,height,motion),vertex=mesh.vertices[i]
        vertex.x=point.x
        vertex.y=point.y
      }

    },
  }
}
