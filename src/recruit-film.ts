import openingMp4 from './art/recruit-film-opening.mp4?url'
import openingWebm from './art/recruit-film-opening.webm?url'
import entry from './art/recruit-film-entry.webp?url'
import lock from './art/recruit-film-seal.webp?url'
import opened from './art/recruit-film-open.webp?url'

// A short encoded film handles the three camera shots. Stills underneath
// keep the scene legible if a data saver or browser refuses video playback.
export function createRecruitFilm(useVideo=true){
  const scene=document.createElement('div')
  scene.className='vault-film'
  const posters=[entry,lock,opened]
  posters.forEach((source,index)=>{
    const plate=document.createElement('img')
    plate.src=source
    plate.alt=''
    plate.className='vault-film-plate vault-film-plate-'+index
    plate.draggable=false
    scene.append(plate)
  })
  const video=document.createElement('video')
  if(useVideo){
    video.preload='auto'
    video.muted=true
    video.defaultMuted=true
    video.playsInline=true
    video.setAttribute('muted','')
    video.setAttribute('playsinline','')
    video.disablePictureInPicture=true
    video.disableRemotePlayback=true
    video.poster=entry
    for(const [source,type] of [[openingWebm,'video/webm'],[openingMp4,'video/mp4']]){
      const option=document.createElement('source')
      option.src=source
      option.type=type
      video.append(option)
    }
    video.className='vault-film-player'
    scene.append(video)
  }
  return {scene,video}
}
