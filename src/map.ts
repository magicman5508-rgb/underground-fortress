import {stockFraction,undergroundWarehouseReady,undergroundWarehouseSeconds,visibleWarehouseFloors,warehouseBaseHeight,warehouseCapacity,warehouseCombinedCapacity,warehouseFillColors,warehouseFloorHeight,warehouseHeight,warehouseIngotCapacity,warehouseIngotColors,warehouseLevel,warehouseRoofHeight,warehouseStored,warehouseTargetRatio} from './warehouse.ts'
import {altarSite,forgeAt,forgeEntries,forgeKeys,forgeName,type ForgeKey,forgeConstructionWork,forgeLot,forgeLotWidth,forgeMapActivity,forgeReady,forgeSize,stoneRecipeType} from './facilities.ts'
import paintedStrata from './art/first-shift-strata.webp?url'
import paintedHorizon from './art/first-shift-horizon.webp?url'
import mineGate from './art/mine-gate.svg?url&no-inline'
import altarArtwork from './art/dragon-altar.svg?url'
import {apartmentArtKey,apartmentArtUrl,apartmentWidths} from './apartment-art.ts'
import smithArtwork from './art/guild-smithy.svg?url'
import dragonFlightArtwork from './art/tribute-dragon-flight.webp?url'
import dragonRestArtwork from './art/tribute-dragon-perched.webp?url'
import {DragonVisit,tributeFlight,type DragonPose} from './dragon-visit.ts'
import {dragonMotion} from './dragon-motion.ts'
import {createDragonSkin} from './dragon-skin.ts'
import {altarBadge,drawAltarBadgeIcon,drawDragonGround,drawDragonOffering,drawTribute,tributeTop} from './tribute-art.ts'
import {ingotNames,materials} from './expedition.ts'
import {housingCells,housingPlot,housingReady,housingTypes} from './organization.ts'
import Phaser from 'phaser'
import {cellSize as size,columns,rows,surface,origin,depot,carriedTribute,idAt,xAt,yAt,oreColors,digPlanState,terrainFor,workerToolWork,gateX,gateHalfWidth,ground,sealedSurfaceY,singleGate,starterPassage,soilAt,type World} from './world.ts'
import {depositHit,depositLayout} from './deposits.ts'
import {miningTutorialVein} from './tutorial-mining.ts'
import {drawDeposit} from './deposit-art.ts'
import {oreGround,oreUnits} from './ore-ground.ts'
import {createWorkerActor,forgeMotion,prepareWorkerArt,professionOf,updateWorkerActor,workerPose,type WorkerActor} from './worker-art.ts'
import {distance,pointOn,portion,trace,tunnelRadius,type Point} from './tunnel.ts'
import {excavationDotSpacing,excavationHit,tunnelPlans} from './excavation-hit.ts'
import {PileFloor,drawFloorPile,floorPileMarks,visibleTunnelCore} from './pile-floor.ts'
import {openingPainting,paintFrontier} from './scene-art.ts'
import {excavationChips,excavationMotion,impactLimit,lampLimit} from './excavation-motion.ts'
import {prepareWorkLamp,workLampKey} from './work-lamp.ts'
export type Mode='pan'|'dig'|'mine'
const landscapeTiles=24
const landscapeHeight=rows*size
const landscapeScale=8/9
// Phaser's WebGL circle command uses much denser arc tessellation than these
// sub-30px markers need. Keep the points on the same round footprint.
function paintDot(g:Phaser.GameObjects.Graphics,x:number,y:number,radius:number){
  return g.fillEllipse(x,y,radius*2,radius*2,radius<=4?12:24)
}
const landscapeKey=(left:number)=>'frontier-paint-'+left

export class MineMap extends Phaser.Scene {
  mode:Mode='pan'
  draft:Point[]=[]
  private planned:Point[]=[]
  private drawingPointer:number|null=null
  get hasDraft(){return this.drawingPointer===null&&this.draft.length>1}
  private tapStart:Point|null=null
  private excavationTap:Point|null=null
  private excavationSelection?:number
  private fingers=new Map<number,Point>()
  private deposits!:Phaser.GameObjects.Graphics
  private excavation!:Phaser.GameObjects.Graphics
  private gateMask!:Phaser.Display.Masks.GeometryMask
  private warehouseArt!:Phaser.GameObjects.Graphics
  private warehouseKey=''
  private warehouseFloorBadge?:Phaser.GameObjects.Text
  private actorLayer!:Phaser.GameObjects.Container
  private workerActors:WorkerActor[]=[]
  private lampLayer!:Phaser.GameObjects.Container
  private lamps:Phaser.GameObjects.Image[]=[]
  private sparks!:Phaser.GameObjects.Graphics
  private piles!:Phaser.GameObjects.Graphics
  private pileFloor!:PileFloor
  private pileKey:string|undefined
  private plans!:Phaser.GameObjects.Graphics
  private planKey=""
  private altarEffects!:Phaser.GameObjects.Graphics
  private altarEffectsKey=""
  private lastBuildingPreview?:MineMap["buildingPreview"]
  private lastPlanDraft?:Point[]
  private lastPileTime?:number
  private constructionLabels:Phaser.GameObjects.Text[]=[]
  private facilityArt=new Map<string,Phaser.GameObjects.Image>()
  private facilityLayer!:Phaser.GameObjects.Container
  private visibleFacilities=new Set<string>()
  private readonly dragonVisit=new DragonVisit()
  private readonly reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)')
  private dragonGround!:Phaser.GameObjects.Graphics
  private dragonFlight!:ReturnType<typeof createDragonSkin>
  private dragonRest!:ReturnType<typeof createDragonSkin>
  private dragonOffering!:Phaser.GameObjects.Graphics
  private altarArt?:Phaser.GameObjects.Image
  private altarHud?:{container:Phaser.GameObjects.Container;ink:Phaser.GameObjects.Graphics;labels:Phaser.GameObjects.Text[];key:string;width:number}
  private forgeBadges=new Map<ForgeKey,{container:Phaser.GameObjects.Container;icon:Phaser.GameObjects.Graphics;text:Phaser.GameObjects.Text;key:string}>()
  private terrainKey=''
  private depositKey=''
  private lastWorld?:World
  private buildingPreview?:{plots:ReadonlySet<number>;selected?:number;width:number;height:number;isForge:boolean;underground:boolean}
  constructor(private world:()=>World,private changed:()=>void,private selectDeposit:(id:number|null)=>void,private inspectHousing:(anchor:number)=>void,private inspectForge:(key:ForgeKey)=>void=()=>{},private chooseBuildingPlot:(anchor:number)=>void=()=>{},private inspectWarehouse:()=>void=()=>{},private paused:()=>boolean=()=>false,private inspectTribute:()=>void=()=>{},private selectExcavation:(id:number|undefined)=>void=()=>{}){super('mine')}
  preload(){
    this.load.image('first-shift-horizon',paintedHorizon)
    this.load.image('first-shift-strata',paintedStrata)
    this.load.svg('mine-gate',mineGate,{width:165,height:135})
    this.load.image('tribute-dragon-flight',dragonFlightArtwork)
    this.load.image('tribute-dragon-perched',dragonRestArtwork)
    this.load.svg('dragon-altar',altarArtwork,{width:288,height:216})
    for(const width of apartmentWidths)for(const groundFloor of [true,false])for(const roof of [true,false])
      this.load.image(apartmentArtKey(width,groundFloor,roof),apartmentArtUrl(width,groundFloor,roof))
    this.load.image('guild-smithy',smithArtwork)
  }
  create(){
    this.drawLandscape()
    this.excavation=this.add.graphics()
    const opening=this.make.graphics({x:0,y:0},false)
    opening.fillStyle(0xffffff)
      .fillRect(0,sealedSurfaceY,columns*size,rows*size-sealedSurfaceY)
      .fillRect(gateX-gateHalfWidth,ground-size,2*gateHalfWidth,sealedSurfaceY-ground+size)
    this.gateMask=opening.createGeometryMask()
    this.events.once(Phaser.Scenes.Events.SHUTDOWN,()=>{this.gateMask.destroy();opening.destroy()})
    this.deposits=this.add.graphics()
    this.add.image((xAt(origin)+.5)*size,ground,'mine-gate').setOrigin(.5,1).setDisplaySize(74,61)
    this.warehouseArt=this.add.graphics()
    this.altarArt=this.add.image(0,0,'dragon-altar').setOrigin(.5,1).setVisible(false)
    this.facilityLayer=this.add.container()
    this.facilityArt.clear()
    this.altarEffects=this.add.graphics()
    this.altarEffectsKey=""
    this.plans=this.add.graphics()
    this.planKey=""
    this.lastPileTime=undefined
    this.lampLayer=this.add.container()
    this.lamps=[]
    prepareWorkLamp(this)
    this.actorLayer=this.add.container()
    this.workerActors=[]
    this.constructionLabels=[]
    this.forgeBadges.clear()
    this.altarHud=undefined
    this.warehouseFloorBadge=undefined
    this.sparks=this.add.graphics()
    this.piles=this.add.graphics()
    this.dragonGround=this.add.graphics()
    this.dragonFlight=createDragonSkin(this,'tribute-dragon-flight','flight',482)
    this.dragonRest=createDragonSkin(this,'tribute-dragon-perched','perched',422)
    this.dragonOffering=this.add.graphics()
    prepareWorkerArt(this)
    this.cameras.main.setBackgroundColor(0x17263c)
    const center=()=>this.resetView()
    this.scale.on('resize',()=>{this.terrainKey='';this.zoom(0)})
    center()
    this.input.addPointer(2)
    this.input.on('pointerdown',(p:Phaser.Input.Pointer)=>{
      this.fingers.set(p.id,{x:p.x,y:p.y})
      this.setExcavationSelection(undefined)
      if(this.mode==='pan'||this.mode==='mine'){
        this.tapStart=this.fingers.size===1?{x:p.x,y:p.y}:null
        return
      }
      if(this.fingers.size>1){this.clearDraft();return}
      this.clearDraft()
      this.excavationTap={x:p.x,y:p.y}
      const point=this.worldPoint(p)
      this.drawingPointer=p.id
      this.extendDraft(point)
      this.changed()
    })
    this.input.on('pointermove',(p:Phaser.Input.Pointer)=>{
      const previous=this.fingers.get(p.id)
      if(!previous)return
      const other=[...this.fingers].find(([id])=>id!==p.id)?.[1]
      this.fingers.set(p.id,{x:p.x,y:p.y})
      const cam=this.cameras.main
      if(other){
        const before=Math.hypot(previous.x-other.x,previous.y-other.y)
        const after=Math.hypot(p.x-other.x,p.y-other.y)
        if(before>12)this.zoom(after/before-1,(p.x+other.x)/2,(p.y+other.y)/2)
        return
      }
      if(this.mode==='pan'||this.mode==='mine'){
        if(this.tapStart&&distance(this.tapStart,p)<8)return
        const start=this.tapStart??previous
        this.tapStart=null
        cam.scrollX+=(start.x-p.x)/cam.zoom
        cam.scrollY+=(start.y-p.y)/cam.zoom
        this.constrain()
        return
      }
      if(this.drawingPointer===p.id){
        if(this.excavationTap&&distance(this.excavationTap,p)>=8)this.excavationTap=null
        this.extendDraft(this.worldPoint(p))
      }
    })
    const up=(p:Phaser.Input.Pointer,inside:boolean)=>{
      if(inside&&(this.mode==='pan'||this.mode==='mine')&&this.tapStart&&this.fingers.size===1&&distance(this.tapStart,p)<8){
        const world=this.world()
        const point=this.worldPoint(p)
        if(this.buildingPreview){
          const column=Math.floor(point.x/size)
          const anchor=this.buildingPreview.underground?soilAt(point):[...this.buildingPreview.plots].filter(plot=>xAt(plot)===column).find(plot=>{
            const base=ground-(surface-yAt(plot))*size
            return point.y>=base-size+5&&point.y<=base+7
          })
          if(anchor!==undefined&&this.buildingPreview.plots.has(anchor))this.chooseBuildingPlot(anchor)
          this.tapStart=null
          this.fingers.delete(p.id)
          return
        }
        // A floating altar badge may overlap a nearby facility. Prefer the building itself.
        const foundry=this.mode==='pan'?forgeEntries(world).find(({forge})=>
          this.hitsSurface(point,forge.anchor,forgeSize(forge).width,forgeSize(forge).height)):undefined
        if(foundry){this.inspectForge(foundry.key);this.tapStart=null;this.fingers.delete(p.id);return}
        if(this.mode==='pan'&&world.specializedRoles&&this.hitsTribute(world,point)){
          this.inspectTribute();this.tapStart=null;this.fingers.delete(p.id);return
        }
        const warehouseX=xAt(depot)*size+size/2
        const warehouseTop=ground-warehouseHeight(warehouseLevel(world))
        const warehouseEdge=point.y>=warehouseTop+warehouseRoofHeight?49:(point.y-warehouseTop)*53/warehouseRoofHeight
        if(this.mode==='pan'&&Math.abs(point.x-warehouseX)<=warehouseEdge&&point.y<=ground){
          this.inspectWarehouse();this.tapStart=null;this.fingers.delete(p.id);return
        }
        if(this.mode==='pan'&&world.undergroundWarehouses?.some(site=>site.anchor===soilAt(point))){
          this.inspectWarehouse();this.tapStart=null;this.fingers.delete(p.id);return
        }
        const housing=world.housing.slice().reverse().find(h=>{
          const type=housingTypes[h.kind]
          return h.surface?this.hitsSurface(point,h.anchor,type.width,type.height,h.level):housingCells(h.anchor,h.kind).includes(soilAt(point))
        })
        if(this.mode==='pan'&&housing){this.inspectHousing(housingPlot(housing));this.tapStart=null;this.fingers.delete(p.id);return}
        const vein=point.y>=ground?depositHit(depositLayout(world),point,6/this.cameras.main.zoom):undefined
        if(this.mode==='pan'&&!vein){
          const id=excavationHit(world,point,this.cameras.main.zoom)
          if(id!==undefined){
            this.selectDeposit(null)
            this.setExcavationSelection(id)
          }else this.selectDeposit(null)
        }else this.selectDeposit(vein?.id??null)
      }
      this.tapStart=null
      if(this.drawingPointer===p.id){
        const point=this.worldPoint(p)
        const tap=inside&&!this.buildingPreview&&this.fingers.size===1&&this.excavationTap&&distance(this.excavationTap,p)<8
        const id=tap?excavationHit(this.world(),point,this.cameras.main.zoom):undefined
        if(id!==undefined){
          this.clearDraft()
          this.selectDeposit(null)
          this.setExcavationSelection(id)
        }else{
          this.extendDraft(point,true)
          this.drawingPointer=null
        }
      }
      this.excavationTap=null
      this.fingers.delete(p.id)
      this.changed()
    }
    this.input.on('pointerup',(p:Phaser.Input.Pointer)=>up(p,true))
    this.input.on('pointerupoutside',(p:Phaser.Input.Pointer)=>up(p,false))
    this.input.on('wheel',(p:Phaser.Input.Pointer,_items:unknown,_dx:number,dy:number)=>this.zoom(dy>0?-.13:.15,p.x,p.y))
  }
  resetView(){
    const camera=this.cameras.main
    const y=this.world().specializedRoles?Math.min(8.4*size,ground+(camera.height/2-119)/camera.zoom):8.4*size
    camera.centerOn(22*size,y);this.zoom(0)
  }
  focusTutorialDeposit(id:number){
    const camera=this.cameras.main
    if(!camera?.height||!camera.width)return
    const patch=depositLayout(this.world()).patches.find(item=>item.vein.id===id&&item.kind==='body')
    if(!patch)return
    camera.centerOn(patch.at.x,patch.at.y)
    this.constrain()
  }
  focusTributeVisit(){
    const camera=this.cameras.main
    if(!camera?.height||!camera.width||!this.world().specializedRoles)return
    const {anchor,width}=altarSite(this.world()),x=(xAt(anchor)+width/2)*size
    camera.setZoom(Math.min(1,camera.width/474,camera.height/233))
    camera.centerOn(x-123,ground-82)
    this.constrain()
  }
  focusWarehouse(){
    const camera=this.cameras.main
    if(!camera)return
    const height=warehouseHeight(warehouseLevel(this.world()))
    camera.setZoom(Phaser.Math.Clamp((camera.height-20)/height,.36,1.2))
    camera.centerOn(xAt(depot)*size+size/2,ground-height/2)
    this.constrain()
  }
  previewBuilding(plots:number[],selected:number|undefined,width:number,height:number,isForge:boolean,center=false,underground=false){
    this.setExcavationSelection(undefined)
    this.buildingPreview={plots:new Set(plots),selected,width,height,isForge,underground}
    if(center){
      const camera=this.cameras.main
      if(!camera)return
      camera.setZoom(Phaser.Math.Clamp(camera.zoom,.9,1.2))
      const target=selected??plots[0]
      camera.centerOn((xAt(target)+width/2)*size,ground-(surface-yAt(target))*size-height*size/3)
      this.constrain()
    }
  }
  clearBuildingPreview(){this.buildingPreview=undefined}
  setExcavationSelection(id:number|undefined){
    if(this.excavationSelection===id)return
    this.excavationSelection=id
    this.selectExcavation(id)
  }
  clearDraft(){
    this.draft=[];this.planned=[];this.drawingPointer=null;this.excavationTap=null
    this.setExcavationSelection(undefined)
    this.changed()
  }
  private extendDraft(point:Point,final=false){
    const previous=this.draft.at(-1)
    if(!previous||distance(previous,point)>=(final?.25:2)){
      this.draft.push(point)
      this.planned=trace(this.draft)
    }
  }
  private constrain(){
    const c=this.cameras.main
    const halfW=c.width/(2*c.zoom),halfH=c.height/(2*c.zoom)
    const clamp=(value:number,half:number,extent:number)=>Phaser.Math.Clamp(value,Math.min(half,extent/2),Math.max(extent-half,extent/2))
    c.scrollX=clamp(c.scrollX+c.width/2,halfW,columns*size)-c.width/2
    c.scrollY=clamp(c.scrollY+c.height/2,halfH,rows*size)-c.height/2
  }
  zoom(amount:number,x?:number,y?:number){
    const c=this.cameras.main
    if(!c)return
    x??=c.width/2;y??=c.height/2
    const old=c.zoom,next=Phaser.Math.Clamp(old*(1+amount),.36,1.75)
    c.scrollX+=(x-c.width/2)*(1/old-1/next)
    c.scrollY+=(y-c.height/2)*(1/old-1/next)
    c.setZoom(next)
    this.constrain()
  }
  private worldPoint(p:Point):Point{
    const c=this.cameras.main
    const x=c.scrollX+c.width/2+(p.x-c.width/2)/c.zoom
    const y=c.scrollY+c.height/2+(p.y-c.height/2)/c.zoom
    return {x:Phaser.Math.Clamp(x,0,columns*size-.01),y:Phaser.Math.Clamp(y,this.mode==='dig'?starterPassage[0].y:0,rows*size-.01)}
  }
  update(time:number){
    const world=this.world()
    const elapsed=this.dragonVisit.sample(world,world.tributeCollected,time/1000)
    const reduced=this.reducedMotion.matches
    const dragon=world.specializedRoles&&!world.over?tributeFlight(elapsed,reduced):undefined
    const layout=depositLayout(world)
    const lesson=this.mode==='mine'?miningTutorialVein(world):undefined
    const depositKey=layout.key+'|'+world.veins.map(v=>v.remaining).join(',')+'|'+lesson
    const key=terrainFor(world).revision+'|'+world.tunnels.map(t=>t.opened).join(',')
    if(world!==this.lastWorld||depositKey!==this.depositKey){
      const g=this.deposits.clear()
      for(const patch of layout.patches)drawDeposit(g,world,patch)
      if(lesson!==undefined){
        for(const patch of layout.patches){
          if(patch.kind!=='body'||patch.vein.id!==lesson)continue
          const {x,y}=patch.at
          g.lineStyle(4,0xf1b364,.21).strokeEllipse(x,y,43,34,24)
          g.lineStyle(1.5,0xffdc8c,.94).strokeEllipse(x,y,43,34,24)
        }
      }
      this.depositKey=depositKey
    }
    if(world!==this.lastWorld||key!==this.terrainKey){
      this.drawExcavation(world);this.terrainKey=key
    }
    this.drawWarehouse(world)
    this.drawAltarEffects(world,dragon)
    this.updatePlans(world,key)
    this.drawWorkers(world,reduced)
    this.drawPiles(world)
    this.lastWorld=world
    this.drawDragon(world,elapsed,reduced,dragon)
    this.drawForgeBadge(world)
    if(dragon)this.altarHud?.container.setVisible(false)
    else this.drawAltarHud(world)
  }
  private drawLandscape(){
    // Bake the whole illustration into four strips once, so pan and zoom use
    // ordinary cached textures instead of redrawing the scenery each frame.
    const source=(key:string)=>this.textures.exists(key)?this.textures.get(key).getSourceImage() as HTMLImageElement:undefined
    const skySource=source('first-shift-horizon'),stoneSource=source('first-shift-strata')
    const sky=skySource?openingPainting(skySource,ground,'horizon'):undefined
    const stone=stoneSource?openingPainting(stoneSource,480,'strata'):undefined
    for(let tile=0;tile<columns;tile+=landscapeTiles){
      const left=tile*size, width=Math.min(landscapeTiles,columns-tile)*size
      const key=landscapeKey(left)
      if(!this.textures.exists(key)){
        const texture=this.textures.createCanvas(key,width*landscapeScale,landscapeHeight*landscapeScale)
        if(!texture)continue
        const p=texture.getContext()
        p.setTransform(landscapeScale,0,0,landscapeScale,-left*landscapeScale,0)
        paintFrontier(p,left,width,ground,landscapeHeight,sky,stone)
        texture.refresh()
      }
      this.add.image(left,0,key).setOrigin(0).setScale(1/landscapeScale)
    }
  }
  private drawWarehouse(world:World){
    const level=warehouseLevel(world)
    const key=[level,warehouseCombinedCapacity(world),world.tribute,...world.stock,...world.ingots].join('/')
    if(this.warehouseKey===key)return
    this.warehouseKey=key
    const usage=stockFraction(warehouseStored(world),warehouseCombinedCapacity(world))
    const ingotCaps=warehouseIngotCapacity(world)
    const caps=warehouseCapacity(world)
    const x=xAt(depot)*size+size/2,y=ground,g=this.warehouseArt.clear()
    const baseHeight=warehouseBaseHeight-warehouseRoofHeight
    g.fillStyle(0x131a25,.64).fillEllipse(x,y-1,104,7)
    g.fillStyle(0x2d2937).fillRoundedRect(x-49,y-baseHeight,98,baseHeight,5)
    g.fillStyle(0x96765b).fillRect(x-46,y-baseHeight+3,92,baseHeight-5)
    g.fillStyle(0x584950).fillRect(x-47,y-11,94,10)
    g.fillStyle(0xccaa77).fillRect(x-49,y-12,98,2).fillRect(x-49,y-2,98,2)
    for(const post of [x-47,x+42]){
      g.fillStyle(0x62504c).fillRect(post,y-baseHeight,5,baseHeight-11)
      g.fillStyle(0xd0a875).fillRect(post+1,y-baseHeight+5,1,baseHeight-20)
      for(let offset=16;offset<baseHeight;offset+=14)g.fillStyle(0xc89667).fillCircle(post+2,y-offset,1.1)
    }
    // Cutaway: every resource keeps its own bay and threshold. No material
    // disappears into the aggregate or takes another material's display slot.
    g.fillStyle(0x222633).fillRoundedRect(x-44,y-70,88,60,3)
    for(let i=0;i<caps.length;i++){
      const left=x-42+i*12
      const ratio=stockFraction(world.stock[i],caps[i]),fill=Math.round(ratio*30)
      const color=warehouseFillColors[i]
      g.fillStyle(0x3b4253).fillRect(left,y-53,10,30)
      if(fill)g.fillStyle(color).fillRect(left+1,y-23-fill,8,fill)
      g.lineStyle(1,0x9ea3a8,.75).lineBetween(left,y-23-30*warehouseTargetRatio,left+10,y-23-30*warehouseTargetRatio)
      g.fillStyle(0x171b25).fillRect(left,y-20,10,10)
      this.drawBaySymbol(g,left+5,y-15,i,color)
    }
    for(let i=0;i<ingotCaps.length;i++){
      const left=x-42+i*29,y0=y-67
      const color=warehouseIngotColors[i],fraction=stockFraction(world.ingots[i],ingotCaps[i])
      g.fillStyle(color).fillPoints([{x:left,y:y0+8},{x:left+3,y:y0+3},{x:left+8,y:y0+3},{x:left+10,y:y0+8}],true)
      g.fillStyle(0x3b4253).fillRect(left+12,y0+4,14,4)
      if(fraction)g.fillStyle(color).fillRect(left+12,y0+4,14*fraction,4)
    }
    g.fillStyle(0x272b36).fillRoundedRect(x-43,y-80,86,7,2)
    if(usage>0)g.fillStyle(usage>=warehouseTargetRatio?0xffd184:0x85e4bc).fillRect(x-42,y-79,84*usage,5)
    g.lineStyle(1,0xffe6b4).lineBetween(x-42+84*warehouseTargetRatio,y-80,x-42+84*warehouseTargetRatio,y-73)
    const visible=Math.min(level,visibleWarehouseFloors)
    for(let floor=1;floor<visible;floor++){
      const top=y-baseHeight-warehouseFloorHeight*floor
      g.fillStyle(0x382f2e).fillRect(x-49,top,98,warehouseFloorHeight+1)
      g.fillStyle(0x88735c).fillRect(x-45,top+2,90,19)
      g.fillStyle(0x624b49).fillRect(x-45,top+21,90,2)
      g.fillStyle(0xc5a67e).fillRect(x-46,top+2,92,1)
      for(let window=-1;window<=1;window++){
        const center=x+window*25
        g.fillStyle(0x4e3e44).fillRoundedRect(center-8,top+4,16,14,4)
        g.fillStyle(0xe6ac6c).fillRoundedRect(center-6,top+6,12,10,3)
        g.fillStyle(0xffd797).fillRoundedRect(center-5,top+6,10,4,2)
        g.fillStyle(0x88604b).fillRect(center,top+6,1,10).fillRect(center-6,top+11,12,1)
      }
    }
    const roof=y-baseHeight-(visible-1)*warehouseFloorHeight
    g.fillStyle(0x273542).fillTriangle(x-52,roof,x,roof-warehouseRoofHeight,x+52,roof)
    g.fillStyle(0x536b75).fillTriangle(x-51,roof,x,roof-warehouseRoofHeight,x+9,roof)
    g.lineStyle(2,0x9aa795).lineBetween(x-52,roof,x,roof-warehouseRoofHeight)
    g.lineStyle(1,0x827870).lineBetween(x,roof-warehouseRoofHeight,x+52,roof)
    for(let line=8;line<warehouseRoofHeight;line+=6){
      const span=52*line/warehouseRoofHeight
      g.lineStyle(1,0x809099,.5).lineBetween(x-span,roof-warehouseRoofHeight+line,x+span,roof-warehouseRoofHeight+line)
    }
    g.fillStyle(0xb49069).fillRoundedRect(x-10,roof-14,20,13,3)
    g.fillStyle(0x3f3d4b).fillRoundedRect(x-8,roof-12,16,9,2)
    g.fillStyle(0xf5cf87).fillTriangle(x-4,roof-5,x,roof-11,x+4,roof-5)
    g.fillStyle(0x292d3b).fillRect(x-53,roof,106,3)
    if(level>visible){
      this.warehouseFloorBadge??=this.add.text(x,0,'',{fontFamily:'system-ui, sans-serif',fontSize:'13px',
        color:'#ffdf9e',backgroundColor:'#252833',padding:{x:4,y:2}}).setOrigin(.5).setDepth(2)
      this.warehouseFloorBadge.setPosition(x,roof+9).setText(level+'층').setVisible(true)
    }else this.warehouseFloorBadge?.setVisible(false)
  }
  private drawBaySymbol(g:Phaser.GameObjects.Graphics,x:number,y:number,ore:number,color:number){
    g.fillStyle(color)
    switch(ore){
      case 0:g.fillTriangle(x-4,y+3,x,y-4,x+4,y+3);break
      case 1:g.fillRect(x-3,y-3,6,6);break
      case 2:g.fillCircle(x,y,3.6);break
      case 3:g.fillCircle(x-2,y+1,2.4).fillCircle(x+2,y-1,2.4);break
      case 4:g.fillTriangle(x-4,y+3,x-2,y-3,x+4,y+3);break
      case 5:g.fillTriangle(x-4,y,x,y-4,x+4,y).fillTriangle(x-4,y,x,y+4,x+4,y);break
      case 6:g.fillCircle(x,y+2,2).fillCircle(x-3,y,1.5).fillCircle(x+2,y-2,1.4);break
    }
  }
  private stroke(g:Phaser.GameObjects.Graphics,points:readonly Point[],radius:number,color:number,opacity=1){
    if(!points.length)return
    g.lineStyle(radius*2,color,opacity).fillStyle(color,opacity)
    // Circles keep the cap and every joint round even on tight turns.
    if(points.length>1)g.strokePoints([...points])
    for(const {x,y} of points)paintDot(g,x,y,radius)
  }
  private drawExcavation(world:World){
    const g=this.excavation.clear()
    if(singleGate(world))g.setMask(this.gateMask)
    else g.clearMask()
    const passages=[starterPassage,...world.tunnels.filter(t=>t.opened>0).map(t=>portion(t.path,0,t.opened))]
    const rooms=world.cells.flatMap((cell,id)=>cell.room?[id]:[])
    const inset=tunnelRadius-visibleTunnelCore
    this.pileFloor=new PileFloor(passages,rooms.map(id=>({
      x:xAt(id)*size+inset,y:yAt(id)*size+inset,width:size-2*inset,height:size-2*inset,
    })),ground)
    this.pileKey=undefined
    this.lastPileTime=undefined
    for(const [radius,color] of [[tunnelRadius+2.4,0x936a60],[tunnelRadius,0x292637],[visibleTunnelCore,0x191c2a]]){
      for(const path of passages)this.stroke(g,path,radius,color)
      const margin=radius-tunnelRadius
      g.fillStyle(color)
      for(const id of rooms){
        g.fillRect(xAt(id)*size-margin,yAt(id)*size-margin,size+2*margin,size+2*margin)
      }
    }
    const terrain=terrainFor(world),ore=oreGround(world,terrain)
    for(const node of Object.keys(world.oreMined)){
      const nav=Number(node),tile=ore.tiles.get(nav)
      if(!tile||oreUnits(world,nav,tile)>0)continue
      const {x,y}=terrain.point(nav)
      g.fillStyle(0x211f2e).fillRect(x-3,y-3,6,6)
    }
  }
  private hitsSurface(point:Point,anchor:number,width:number,height:number,level=0){
    const x=xAt(anchor)*size,base=ground-level*size
    return point.x>=x&&point.x<x+width*size&&point.y>=base-height*size-10&&point.y<=base
  }
  private drawSurfaceBuilding(g:Phaser.GameObjects.Graphics,anchor:number,width:number,height:number,ready:boolean,forge=false,level=0,roof=true,preview=false,tint=0xffffff){
    const x=xAt(anchor)*size+3,base=ground-level*size,y=base-height*size,w=width*size-6
    if(!ready){
      g.lineStyle(2,0xd8ac70,.9).strokeRoundedRect(x,y+4,w,height*size-5,4)
      g.fillStyle(0xb58152,.8).fillRect(x+2,base-8,w-4,6)
      return
    }
    const art=forge?'guild-smithy':apartmentArtKey(width,level===0,roof)
    const key=(preview?'preview-':'')+(forge?'forge':'housing')+'-'+anchor+'-'+level
    this.visibleFacilities.add(key)
    let sprite=this.facilityArt.get(key)
    if(!sprite){
      sprite=this.add.image(x+w/2,base,art).setOrigin(.5,1)
      this.facilityLayer.add(sprite)
      this.facilityArt.set(key,sprite)
    }
    if(sprite.texture.key!==art)sprite.setTexture(art)
    sprite.setPosition(x+w/2,base).setDisplaySize(w+4,height*size+(forge?10:roof?7:0)).setAlpha(preview?.72:1).setTint(tint)
    if(forge){
      const crew=width===2?1:width===3?2:4
      for(let n=0;n<crew;n++){
        const spot=x+(n+.5)*w/crew
        g.fillStyle(0x382a3b).fillRoundedRect(spot+5,base-11,13,7,2)
        g.fillStyle(0xb08873).fillRect(spot+4,base-12,15,3)
        g.fillStyle(0xebad79).fillRect(spot+7,base-14,7,2)
      }
    }
  }
  private drawForgeBadge(world:World){
    for(const key of forgeKeys)this.drawOneForgeBadge(world,key)
  }
  private drawOneForgeBadge(world:World,foundry:ForgeKey){
    const forge=forgeAt(world,foundry)
    let badge=this.forgeBadges.get(foundry)
    if(!forge||!forgeReady(forge)){badge?.container.setVisible(false);return}
    const shape=forgeSize(forge),worldX=(xAt(forge.anchor)+shape.width/2)*size,worldY=ground-shape.height*size-9
    const view=this.cameras.main.worldView,margin=140/this.cameras.main.zoom
    if(worldX<view.left-margin||worldX>view.right+margin||worldY<view.top-margin||worldY>view.bottom+margin){
      badge?.container.setVisible(false);return
    }
    const state=forgeMapActivity(world,this.paused(),forge)
    if(!state&&foundry==='general'){badge?.container.setVisible(false);return}
    if(!badge){
      const icon=this.add.graphics()
      const text=this.add.text(0,0,'',{fontFamily:'system-ui, sans-serif',fontSize:'12px',fontStyle:'bold',color:'#f9f1e4'}).setOrigin(0,.5)
      badge={container:this.add.container(0,0,[icon,text]).setDepth(2),icon,text,key:''}
      this.forgeBadges.set(foundry,badge)
    }
    const {container,icon,text}=badge
    container.setPosition(worldX,worldY)
      .setScale(Math.max(.8,1/this.cameras.main.zoom)).setVisible(true)
    if(!state){
      if(badge.key!=='named'){
        badge.key='named'
        text.setText(forgeName(foundry))
        const w=text.width+18
        text.setPosition(-text.width/2,-12)
        icon.clear().fillStyle(0x242533,.94).fillRoundedRect(-w/2,-22,w,20,4)
          .lineStyle(1,foundry==='stone'?oreColors[4]:typeof foundry==='number'?oreColors[foundry]:0xe4b47a,.8).strokeRoundedRect(-w/2,-22,w,20,4)
      }
      return
    }
    const short={working:state.percent+'%',materials:'자재 대기',crew:'인부 대기',storage:'보관 가득',paused:'일시정지'}[state.state]
    const pick=state.material!==undefined
    const stone=!pick&&state.type===stoneRecipeType
    const caption=(pick?materials[state.material!].name+' 곡괭이':stone?'석재':ingotNames[state.type]??'주괴')+' '+short
    const key=state.type+':'+(state.material??'')+':'+state.state+':'+state.percent
    if(badge.key===key)return
    badge.key=key
    text.setText(caption)
    const color=pick?[0xc2bfb2,0xc6d2e6,0xe69368,0xf6c96f,0x80f2d0][state.material!]:stone?warehouseFillColors[stoneRecipeType]:warehouseIngotColors[state.type]??warehouseIngotColors[1]
    const width=Math.ceil(text.width)+31,left=-width/2
    text.setPosition(left+26,-14)
    icon.clear().fillStyle(0x232735,.97).fillRoundedRect(left,-26,width,24,5)
      .lineStyle(1,state.state==='working'?color:0xcaac79,.9).strokeRoundedRect(left,-26,width,24,5)
      .fillStyle(0x232735,.97).fillTriangle(-4,-3,4,-3,0,2)
    const x=left+6,y=-19
    if(pick)icon.lineStyle(2.5,0xb78157).lineBetween(x+4,y+13,x+11,y+3)
      .lineStyle(3,color).beginPath().moveTo(x+3,y+7).lineTo(x+10,y+2).lineTo(x+17,y+5).strokePath()
    else if(stone)icon.fillStyle(color).fillPoints([{x,y:y+11},{x:x+5,y:y+2},{x:x+10,y},{x:x+16,y:y+6},{x:x+18,y:y+11}],true)
    else icon.fillStyle(color).fillPoints([{x,y:y+8},{x:x+4,y:y+2},{x:x+12,y},{x:x+17,y:y+5},{x:x+13,y:y+11},{x:x+4,y:y+12}],true)
      .fillStyle(0xffffff,.45).fillPoints([{x,y:y+8},{x:x+4,y:y+2},{x:x+12,y},{x:x+17,y:y+5},{x:x+6,y:y+6}],true)
    icon.fillStyle(0x4b5363).fillRect(left+5,-6,width-10,2)
    if(state.percent>0)icon.fillStyle(color).fillRect(left+5,-6,(width-10)*state.percent/100,2)
  }
  private hitsTribute(world:World,point:Point){
    const {anchor,width}=altarSite(world),x=(xAt(anchor)+width/2)*size
    const badge=this.altarHud,scale=badge?.container.scale??1
    const onBuild=Math.abs(point.x-x)<width*size/2&&point.y>ground-tributeTop&&point.y<ground+5
    const onBadge=!!badge?.container.visible&&Math.abs(point.x-badge.container.x)<badge.width*scale/2
      &&point.y>=badge.container.y-26*scale&&point.y<=badge.container.y
    return onBuild||onBadge
  }
  private drawAltarHud(world:World){
    if(!world.specializedRoles||world.over){this.altarHud?.container.setVisible(false);return}
    const {anchor,width}=altarSite(world),x=(xAt(anchor)+width/2)*size
    const badge=altarBadge(world)
    const signature=[badge.kind,...badge.items.flatMap(item=>[item.index,item.ingot,item.amount])].join('/')
    if(!this.altarHud){
      const ink=this.add.graphics()
      this.altarHud={container:this.add.container(x,ground-tributeTop-12,[ink]).setDepth(5),ink,labels:[],key:'',width:0}
    }
    const hud=this.altarHud,c=this.cameras.main
    const scale=Math.max(1,.88/c.zoom)
    const cameraTop=c.scrollY+c.height/2-c.height/(2*c.zoom)
    const pin=()=>{
      const above=ground-tributeTop-12
      const crowded=above-26*scale<cameraTop+4/c.zoom
      const half=hud.width*scale/2
      const rightEdge=c.scrollX+c.width/2+c.width/(2*c.zoom)
      const side=x+width*size/2+half+5
      const badgeX=crowded?(side+half<rightEdge-6?side:x-width*size/2-half-5):x
      const badgeY=crowded?Math.max(ground-13,cameraTop+26*scale+4/c.zoom):above
      hud.container.setPosition(badgeX,badgeY).setScale(scale).setVisible(ground>=cameraTop)
    }
    if(hud.key===signature){pin();return}
    hud.key=signature
    hud.labels.forEach(label=>label.destroy());hud.labels=[]
    const addText=(s:string,x:number,y:number,color:string)=>{
      const item=this.add.text(x,y,s,{fontFamily:'system-ui, sans-serif',fontSize:'14px',fontStyle:'bold',color})
      item.setOrigin(0,.5);hud.container.add(item);hud.labels.push(item)
      return item
    }
    const color=badge.kind==='short'?'#ffb6ac':badge.kind==='waiting'?'#ffd792':'#bbf3cb'
    const label=addText(badge.label,0,-13,color)
    let offset=label.width+9
    const positions:number[]=[]
    for(const item of badge.items){
      positions.push(offset+7)
      const count=addText(String(item.amount),offset+17,-13,color)
      offset+=count.width+24
    }
    const content=badge.items.length?offset-7:label.width
    const left=-content/2
    hud.width=content+16
    for(const item of hud.labels)item.x+=left
    const edge=badge.kind==='short'?0xc27973:badge.kind==='waiting'?0xbb975e:0x82bc92
    hud.ink.clear().fillStyle(0x242634,.98).fillRoundedRect(-hud.width/2,-26,hud.width,26,6)
      .lineStyle(1,edge).strokeRoundedRect(-hud.width/2,-26,hud.width,26,6)
    positions.forEach((p,i)=>drawAltarBadgeIcon(hud.ink,left+p,-13,badge.items[i].index,badge.items[i].ingot))
    pin()
  }
  private drawDragon(world:World,elapsed:number,reduced:boolean,pose?:DragonPose){
    const collection=world.tributeCollected
    if(!collection||!pose){
      if(this.dragonRest.visible||this.dragonFlight.visible){
        this.dragonRest.hide();this.dragonFlight.hide()
        this.dragonOffering.clear();this.dragonGround.clear()
      }
      return
    }
    const {anchor,width}=altarSite(world),x=(xAt(anchor)+width/2)*size
    const px=x+44+pose.x,py=ground+pose.y
    const motion=dragonMotion(elapsed,pose,reduced)
    this.dragonFlight.show(px,py,pose.angle,1-pose.fold,motion)
    this.dragonRest.show(px,py,pose.angle,pose.fold,motion)
    drawDragonGround(this.dragonGround.clear(),x,ground,pose,elapsed,reduced)
    drawDragonOffering(this.dragonOffering.clear(),collection.items,x,ground,pose,elapsed,reduced)
  }
  private drawAltarEffects(world:World,dragon?:DragonPose){
    const camera=this.cameras.main
    if(!world.specializedRoles){
      this.altarArt?.setVisible(false)
      this.altarEffects.setVisible(false)
      return
    }
    const {anchor,width}=altarSite(world),x=(xAt(anchor)+width/2)*size
    this.altarArt?.setPosition(x,ground).setDisplaySize(width*size,tributeTop).setVisible(true)
    const view=camera.worldView,margin=width*size/2+30
    const visible=x>=view.left-margin&&x<=view.right+margin&&ground>=view.top-30&&ground-tributeTop<=view.bottom+30
    this.altarEffects.setVisible(visible)
    if(!visible)return
    const items=world.tributeCollected&&dragon&&!dragon.picked?world.tributeCollected.items:
      world.tributeAltar?.stage===world.tribute?world.tributeAltar.items:[]
    // The small flame effects do not need the display refresh rate; the dragon still does.
    const t=Math.floor(world.time*20)
    const key=anchor+'|'+width+'|'+t+'|'+items.map(i=>i.index+':'+i.count+':'+Number(i.ingot)).join(',')
    if(world===this.lastWorld&&key===this.altarEffectsKey)return
    this.altarEffectsKey=key
    drawTribute(this.altarEffects.clear(),world,x,ground,width*size,dragon)
  }
  private updatePlans(world:World,terrainKey:string){
    const percent=(progress:number,seconds:number)=>Math.floor(progress/seconds*100)
    const forges=forgeEntries(world).map(({forge})=>{
      const ready=forgeReady(forge),work=forgeConstructionWork(forge)
      return [forge.anchor,forge.kind,ready,ready?0:percent(work.progress,work.seconds)].join(',')
    }).join(';')
    const housing=world.housing.map(h=>{
      const ready=housingReady(h)
      return [h.anchor,h.kind,h.surface,h.level,ready,ready?0:percent(h.progress,housingTypes[h.kind].seconds)].join(',')
    }).join(';')
    const warehouses=world.undergroundWarehouses?.map(site=>[site.anchor,undergroundWarehouseReady(site),
      percent(site.progress,undergroundWarehouseSeconds)].join(',')).join(';')
    const orders=world.orders.flatMap(order=>order.kind==='bore'?[['b',order.digId,order.paused].join(',')]:
      order.kind==='room'||order.kind==='tunnel'?[[order.kind,order.id,order.paused,order.waiting,
        order.kind==='room'?order.cells.join(','):''].join(',')]:[]).join(';')
    const key=[this.cameras.main.zoom,terrainKey,this.mode,this.excavationSelection,forges,housing,warehouses,orders].join('|')
    if(world===this.lastWorld&&key===this.planKey&&this.buildingPreview===this.lastBuildingPreview&&this.planned===this.lastPlanDraft)return
    this.planKey=key
    this.lastBuildingPreview=this.buildingPreview
    this.lastPlanDraft=this.planned
    this.drawPlans(world)
  }
  private drawPlans(world:World){
    this.visibleFacilities.clear()
    const g=this.plans.clear()
    let labelIndex=0
    const showProgress=(anchor:number,width:number,top:number,progress:number,seconds:number)=>{
      let label=this.constructionLabels[labelIndex]
      if(!label){
        label=this.add.text(0,0,'',{
          fontFamily:'system-ui, sans-serif',fontSize:'15px',fontStyle:'bold',
          color:'#fff3d7',backgroundColor:'#282630',padding:{x:5,y:2},
        }).setOrigin(.5,1)
        this.constructionLabels.push(label)
      }
      labelIndex++
      const percent=Math.max(0,Math.min(99,Math.floor(progress/seconds*100)))
      label.setPosition((xAt(anchor)+width/2)*size,top-3).setVisible(true)
      label.setScale(Math.max(1,1/this.cameras.main.zoom))
      const text=percent+'%'
      if(text!==label.text)label.setText(text)
    }
    const lot=forgeLot(world)
    if(lot!==undefined){
      const occupied=world.forge?.anchor===lot?forgeSize(world.forge).width:0
      // The ground markings reserve even the currently unused expansion tiles.
      for(let i=occupied;i<forgeLotWidth;i++){
        const x=(xAt(lot)+i)*size
        g.fillStyle(0xf2bd84,.22).fillRect(x+2,ground-8,size-4,8)
        g.lineStyle(1,0xf2bd84,.8).lineBetween(x+3,ground-3,x+size-3,ground-3)
      }
    }
    for(const {key,forge} of forgeEntries(world)){
      const type=forgeSize(forge),ready=forgeReady(forge)
      const tint=key==='general'?0xffffff:key==='stone'?0xc4d2a6:[0xffde9d,0xc1dbff,0xffbea2][key]
      this.drawSurfaceBuilding(g,forge.anchor,type.width,type.height,ready,true,0,true,false,tint)
      if(!ready){
        const work=forgeConstructionWork(forge)
        showProgress(forge.anchor,type.width,ground-type.height*size,work.progress,work.seconds)
      }
    }
    const completedLodgings=world.housing.filter(h=>h.surface&&housingReady(h))
    for(const lodging of world.housing){
      const type=housingTypes[lodging.kind]
      const ready=housingReady(lodging)
      const top=lodging.surface?ground-((lodging.level??0)+type.height)*size:yAt(lodging.anchor)*size
      if(!ready)showProgress(lodging.anchor,type.width,top,lodging.progress,type.seconds)
      if(lodging.surface){
        const column=xAt(lodging.anchor),level=lodging.level??0
        const covered=ready&&completedLodgings.some(other=>other.level===level+type.height
          &&xAt(other.anchor)<column+type.width&&xAt(other.anchor)+housingTypes[other.kind].width>column)
        this.drawSurfaceBuilding(g,lodging.anchor,type.width,type.height,ready,false,level,!covered)
        continue
      }
      const x=xAt(lodging.anchor)*size,y=yAt(lodging.anchor)*size
      g.fillStyle(housingReady(lodging)?0x3d685c:0x775c45,.9)
        .fillRoundedRect(x+3,y+3,type.width*size-6,type.height*size-6,6)
      for(let i=0;i<type.width;i++){
        g.fillStyle(0xceba87).fillRoundedRect(x+9+i*size,y+10,19,6,2)
        g.fillStyle(0x92a9a0).fillRoundedRect(x+9+i*size,y+17,19,10,2)
      }
    }
    for(const site of world.undergroundWarehouses??[]){
      const x=(xAt(site.anchor)+.5)*size,y=(yAt(site.anchor)+.5)*size
      const ready=undergroundWarehouseReady(site)
      g.fillStyle(ready?0x534538:0x302c33).fillRoundedRect(x-14,y-10,28,20,3)
      g.lineStyle(1.5,ready?0xe2ba83:0xb69978).strokeRoundedRect(x-14,y-10,28,20,3)
      if(ready)for(let i=0;i<3;i++){
        const left=x-11+i*8
        g.fillStyle([0xb98a5e,0x86979f,0xc9a26e][i]).fillRect(left,y-4,6,9)
        g.fillStyle(0xf2d29f,.55).fillRect(left+1,y-3,4,2)
      }
      else showProgress(site.anchor,1,y-10,site.progress,undergroundWarehouseSeconds)
    }
    for(let i=labelIndex;i<this.constructionLabels.length;i++)this.constructionLabels[i].setVisible(false)
    for(const order of world.orders){
      if(order.kind!=='room')continue
      const bore=order.waiting?world.orders.find(o=>o.kind==='bore'&&o.digId===order.id):undefined
      const state=digPlanState(order,bore)
      if(!state)continue
      const color=state==='paused'?0x9b99a8:state==='boring'?0xee9b78:0xffce82
      g.fillStyle(color,.18)
      for(const id of order.cells)if(!world.cells[id].room)g.fillRect(xAt(id)*size,yAt(id)*size,size,size)
    }
    for(const {order,tunnel,state,length} of tunnelPlans(world)){
      const selected=order.id===this.excavationSelection
      const color=selected?0xaaebda:state==='paused'?0x9b99a8:state==='boring'?0xee9b78:0xffce82
      const tip=pointOn(tunnel.path,tunnel.opened)
      paintDot(g.fillStyle(color,selected?1:.8),tip.x,tip.y,selected?5:4)
      g.fillStyle(color,selected?.95:.52)
      for(let offset=excavationDotSpacing;offset<length;offset+=excavationDotSpacing){
        const p=pointOn(tunnel.path,tunnel.opened+offset)
        paintDot(g,p.x,p.y,selected?2.8:1.8)
      }
    }
    if(this.buildingPreview){
      const {plots,selected,width,height,isForge,underground}=this.buildingPreview
      for(const anchor of plots){
        const x=xAt(anchor)*size,base=ground-(surface-yAt(anchor))*size
        if(underground){
          const picked=anchor===selected
          g.fillStyle(picked?0x735e37:0x18382e,.92).fillRoundedRect(x+4,base-28,28,20,3)
          g.lineStyle(picked?2:1, picked?0xffdf9e:0x9debd0,1).strokeRoundedRect(x+4,base-28,28,20,3)
          g.fillStyle(picked?0xffdf9e:0xc4fae9,1).fillRect(x+13,base-23,10,10)
          continue
        }
        g.fillStyle(0x18382e,.92).fillRoundedRect(x+2,base-27,size-4,23,4)
        g.lineStyle(1,0x9debd0,1).strokeRoundedRect(x+2,base-27,size-4,23,4)
        g.fillStyle(0xc4fae9,1).fillTriangle(x+size/2,base-8,x+size/2-4,base-16,x+size/2+4,base-16)
      }
      if(selected!==undefined&&!underground){
        const level=surface-yAt(selected),base=ground-level*size,x=xAt(selected)*size,w=width*size
        this.drawSurfaceBuilding(g,selected,width,height,true,isForge,level,true,true)
        g.lineStyle(2,0xffdf9e,1).strokeRoundedRect(x+2,base-height*size+1,w-4,height*size-2,4)
        g.fillStyle(0xffdf9e,1).fillTriangle(x+size/2,base-3,x+size/2-6,base-13,x+size/2+6,base-13)
      }
    }
    for(const [key,sprite] of this.facilityArt)if(!this.visibleFacilities.has(key)){sprite.destroy();this.facilityArt.delete(key)}
    if(this.mode==='dig'&&this.planned.length){
      const points=this.planned
      const end=points.at(-1)!
      paintDot(g.fillStyle(0x9affdf,.16),end.x,end.y,tunnelRadius)
      this.stroke(g,points,2,0x9ff6df)
    }
  }
  private drawPiles(world:World){
    if(world===this.lastWorld&&world.time===this.lastPileTime)return
    this.lastPileTime=world.time
    const active=world.cells.filter(cell=>cell.site!==null&&cell.pile.some(Boolean))
    const signature=active.map(cell=>cell.site+':'+cell.pile.join(',')).join('/')
    if(signature===this.pileKey)return
    this.pileKey=signature
    const g=this.piles.clear()
    const sites=new Map<number,number[]>()
    for(const {site,pile} of active){
      const combined=sites.get(site!)
      if(combined)pile.forEach((count,type)=>{combined[type]=(combined[type]??0)+count})
      else sites.set(site!,[...pile])
    }
    const terrain=terrainFor(world)
    for(const mark of floorPileMarks(this.pileFloor,sites,id=>terrain.point(id)))drawFloorPile(g,mark)
  }
  private drawWorkers(world:World,reduced:boolean){
    const g=this.sparks.clear()
    let actorCount=0,lights=0,impacts=0
    const paused=this.paused()
    const terrain=terrainFor(world)
    const teams=new Map(world.teams.map(t=>[t.id,t]))
    const parts=new Map(world.parts.map(p=>[p.id,p]))
    const view=this.cameras.main.worldView
    for(const worker of world.workers){
      const at=terrain.point(worker.at),to=terrain.point(worker.next??worker.at)
      const x=Phaser.Math.Linear(at.x,to.x,worker.step)+(worker.id%3-1)*3
      const y=Phaser.Math.Linear(at.y,to.y,worker.step)+10
      if(x<view.left-30||x>view.right+30||y<view.top-30||y>view.bottom+30)continue
      const work=world.over?undefined:workerToolWork(worker)
      const team=worker.team===null?undefined:teams.get(worker.team)
      const role=professionOf(team?parts.get(team.part):undefined,team,worker,work?.kind==='mine')
      const {stride,facing,swing}=workerPose(world.time,worker,at,to,paused?undefined:work)
      const face=work?.kind==='dig'||work?.kind==='mine'?work.aim:undefined
      const axis=face?Math.atan2(face.y-(y-12),face.x-(x+facing*4)):0
      const motion=face&&!paused?excavationMotion(world.time,worker.id,axis,facing,work?.kind==='mine'?'mine':'dig',reduced):undefined
      if(face&&face.y>ground&&lights<lampLimit&&this.textures.exists(workLampKey)){
        const index=lights++
        const lamp=this.lamps[index]??(this.lamps[index]=this.add.image(0,0,workLampKey).setOrigin(.09,.5).setBlendMode(Phaser.BlendModes.ADD))
        if(lamp.parentContainer!==this.lampLayer)this.lampLayer.add(lamp)
        const lampX=x+facing*5,lampY=y-22
        const length=Math.max(52,Math.min(90,Math.hypot(face.x-lampX,face.y-lampY)+42))
        lamp.setVisible(true).setPosition(lampX,lampY).setRotation(Math.atan2(face.y-lampY,face.x-lampX))
          .setDisplaySize(length,Math.max(27,length*.47)).setAlpha(work?.kind==='mine'?.86:.76)
      }
      const tribute=carriedTribute(world,worker)
      const cargo=worker.forgeCargo??worker.forgeProduct??worker.load
      const actor=this.workerActors[actorCount]??(this.workerActors[actorCount]=createWorkerActor(this,this.actorLayer))
      actorCount++
      updateWorkerActor(actor,role,x+(motion?.lean??0),y,stride,facing,motion?.angle??swing,cargo?.type??tribute?.index,work?.kind==='smelt'&&work.recipe==='hammer')
      if(!paused&&!reduced&&work?.kind==='smelt'){
        const motion=forgeMotion(world.time,worker.id,work.recipe)
        if(motion.flash!==undefined){
          const t=motion.flash,tipX=x+4+Math.cos(motion.angle)*15,tipY=y-12+Math.sin(motion.angle)*15
          for(let i=0;i<3;i++)paintDot(g.fillStyle(i===1?0xffe8a3:0xffa155,1-t),
            tipX+(i-1)*(2+t*8),tipY-t*(6+i*3),1.5-t*.6)
        }
      }
      if(face&&motion?.impact!==undefined&&impacts<impactLimit){
        impacts++
        const t=motion.impact
        const ore=work?.kind==='mine'?world.veins[world.cells[work.cell]?.vein??-1]?.ore:undefined
        const color=ore===undefined?0xd39a67:oreColors[ore]
        if(t<.36){
          const flare=1-t/.36
          g.fillStyle(ore===undefined?0xf5bf88:0xffe9b5,flare*.55).fillEllipse(face.x,face.y,8+t*19,6+t*13,12)
        }
        if(ore===undefined){
          g.fillStyle(0xca946e,(1-t)*.25).fillEllipse(face.x-Math.cos(axis)*t*10,face.y-3-t*5,7+23*t,5+t*11,12)
        }
        for(const chip of excavationChips(t,worker.id,axis)){
          const cx=face.x+chip.x,cy=face.y+chip.y,r=chip.size
          g.fillStyle(color,chip.alpha).fillTriangle(cx-r,cy+r*.4,cx+r*.3,cy-r,cx+r,cy+r)
        }
      }
    }
    for(let i=lights;i<this.lamps.length;i++)this.lamps[i].setVisible(false)
    for(let i=actorCount;i<this.workerActors.length;i++)this.workerActors[i].view.setVisible(false)
  }
}
