/** A presentation clock only. The roster and payment are committed before this runs. */
export const revealPhases=['arrive','awaken','open','portrait','results'] as const
export type RevealPhase=typeof revealPhases[number]
const beats=[0,1100,2900,3900] as const

export function recruitRevealTimeline(rarity:number,count:number,reduceMotion=false){
  const total=reduceMotion?0:(rarity>=4?7800:rarity===3?6900:5800)+(count>1?550:0)
  return revealPhases.map((phase,index)=>({phase,at:reduceMotion?0:(beats[index]??total)}))
}

// Divided into layers so the lock, lid and interior can move independently.
export function recruitmentChest(){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox','0 0 420 262')
  svg.setAttribute('class','vault-chest')
  svg.setAttribute('aria-hidden','true')
  // This is local artwork, not content interpolated from player data.
  svg.innerHTML=`
    <defs>
      <linearGradient id="vault-face" x1="0" y1="0" x2="0" y2="1" gradientUnits="objectBoundingBox">
        <stop stop-color="#596578"/><stop offset=".42" stop-color="#313746"/><stop offset=".96" stop-color="#111622"/>
      </linearGradient>
      <linearGradient id="vault-lid-metal" x1="0" y1="0" x2=".28" y2="1">
        <stop stop-color="#b3b2a1"/><stop offset=".26" stop-color="#665e5f"/><stop offset=".72" stop-color="#333846"/><stop offset="1" stop-color="#191c28"/>
      </linearGradient>
      <linearGradient id="vault-gold" x1="0" y1="0" x2=".75" y2="1">
        <stop stop-color="#f6dfac"/><stop offset=".28" stop-color="#ae875b"/><stop offset=".56" stop-color="#6c472d"/><stop offset=".77" stop-color="#bd9360"/><stop offset="1" stop-color="#463121"/>
      </linearGradient>
      <linearGradient id="vault-leather"><stop stop-color="#1a202e"/><stop offset=".4" stop-color="#444655"/><stop offset="1" stop-color="#1b1f2a"/></linearGradient>
      <radialGradient id="vault-core"><stop stop-color="#fff5d8"/><stop offset=".28" stop-color="var(--vault-ion)"/><stop offset="1" stop-color="var(--vault-dark)"/></radialGradient>
      <pattern id="vault-grain" width="11" height="11" patternUnits="userSpaceOnUse"><path d="M0 10 11 0M7 11 11 7" stroke="#a1b8cb" stroke-opacity=".09" stroke-width=".7"/></pattern>
    </defs>
    <ellipse class="vault-shadow" cx="214" cy="223" rx="147" ry="19" fill="#06060a" opacity=".63"/>
    <g class="vault-box">
      <path d="M77 135 100 116h233l22 16v59l-24 24H99l-22-22Z" fill="#151726" stroke="#0d1018" stroke-width="4"/>
      <path d="m328 135 28-8v63l-24 24-13-13Z" fill="#191b29" stroke="url(#vault-gold)" stroke-width="3"/>
      <path d="M79 136q0-10 13-10h242l-1 72q0 14-17 14H96q-17 0-17-15Z" fill="url(#vault-face)" stroke="url(#vault-gold)" stroke-width="4"/>
      <path d="M91 144h226v48H91Z" fill="url(#vault-grain)" stroke="#222330" stroke-width="2"/>
      <path d="M95 145h53l12 12h91l12-12h49M92 185h66l12-9h73l12 9h61" fill="none" stroke="#989087" stroke-opacity=".65"/>
      <path d="M96 166h47m121 0h43" stroke="#8fb1c2" stroke-opacity=".29"/>
      <path d="M91 132h23v71H91l-7-7v-55Zm210 0h23l5 10v54l-6 7h-22Z" fill="url(#vault-gold)"/>
      <path d="M97 139h10v56H97Zm211 0h9v56h-9Z" fill="url(#vault-leather)" stroke="#665240"/>
      <path d="m104 208 6 11h31l3-10m111 0 5 10h31l5-11" fill="#9a754e" stroke="#2a221e" stroke-width="3"/>
      <path d="M139 154l8 8-8 8-8-8zm129 0 8 8-8 8-8-8z" fill="#c4a477" opacity=".66"/>
      <path d="M204 153l-10 13 10 13 10-13Z" fill="#0b111b" stroke="#bc9c72"/>
    </g>
    <g class="vault-interior">
      <path d="m79 127 21-20h232l22 22-22 13H97Z" fill="#080d19" stroke="url(#vault-gold)" stroke-width="4"/>
      <path class="vault-cavity" d="m103 124 15-9h200l12 8-18 9H115Z" fill="url(#vault-core)"/>
    </g>
    <g class="vault-lid-svg">
      <path d="m78 111 21-43q7-13 22-13h191q14 0 25 12l19 47-22 17H90Z" fill="url(#vault-lid-metal)" stroke="#0f1320" stroke-width="4"/>
      <path d="M86 112 109 68h212l27 43-17 12H91Z" fill="none" stroke="url(#vault-gold)" stroke-width="4"/>
      <path d="M124 79h179l16 27H110Z" fill="url(#vault-grain)" stroke="#9b886d" stroke-width="1"/>
      <path d="m106 65 13-8h20l-21 66H97l-4-7Zm182-9h19l24 58-7 9h-21Z" fill="url(#vault-gold)" stroke="#5b422e"/>
      <path d="m207 75 14 12-14 12-14-12Z" fill="#171e2a" stroke="#d3ab74" stroke-width="1.5"/>
      <path d="M191 86h-37m69 0h44" stroke="#d7bd8a" stroke-opacity=".44"/>
    </g>
    <g class="vault-seal">
      <path d="m206 106 25 15v24l-25 17-25-17v-24Z" fill="#131c28" stroke="url(#vault-gold)" stroke-width="5"/>
      <path d="m206 112 18 12v17l-18 13-18-13v-17Z" fill="none" stroke="#c6a170" stroke-width="1"/>
      <path class="vault-gem" d="m206 119 11 13-11 15-11-15Z" fill="url(#vault-core)"/>
      <path d="m206 123 3 8-3 10-3-10Z" fill="#fff3d9" opacity=".78"/>
    </g>
  `
  return svg
}
