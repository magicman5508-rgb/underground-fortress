import type Phaser from 'phaser'
export const workLampKey='field-work-lamp'
const width=112,height=56,axis=height/2
export function prepareWorkLamp(scene:Phaser.Scene){
  if(scene.textures.exists(workLampKey))return
  const texture=scene.textures.createCanvas(workLampKey,width,height)
  if(!texture)return
  const ctx=texture.context
  // Bake the beam once; in play each light is just one tinted sprite.
  const diffuse=ctx.createRadialGradient(58,axis,3,56,axis,56)
  diffuse.addColorStop(0,'rgba(255,241,200,.50)')
  diffuse.addColorStop(.54,'rgba(255,226,176,.23)')
  diffuse.addColorStop(1,'rgba(255,225,168,0)')
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(0,axis-2)
  ctx.quadraticCurveTo(49,9,102,2)
  ctx.quadraticCurveTo(121,axis,102,54)
  ctx.quadraticCurveTo(49,47,0,axis+2)
  ctx.closePath()
  ctx.clip()
  ctx.fillStyle=diffuse
  ctx.fillRect(0,0,width,height)
  ctx.restore()
  const halo=ctx.createRadialGradient(11,axis,1,11,axis,11)
  halo.addColorStop(0,'rgba(255,250,223,.62)')
  halo.addColorStop(1,'rgba(255,226,169,0)')
  ctx.fillStyle=halo
  ctx.fillRect(0,axis-11,22,22)
  texture.refresh()
}
