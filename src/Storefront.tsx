export function Storefront() {
  const blue = '#4078f6'
  const pale = '#d7e7ff'
  return <svg aria-hidden="true" viewBox="0 0 540 350" className="w-full" fill="white" stroke="#2859bd" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
    <defs>
      <pattern id="windows" width="17" height="24" patternUnits="userSpaceOnUse">
        <rect width="8" height="14" fill="#c8ddff" stroke="none"/>
      </pattern>
      <g id="plant">
        <path fill="#88b3ff" d="M0 0Q-39 -44 -26 -47Q-17 -50 -5 -19Q-15 -73 -1 -72Q10 -70 5 -24Q23 -62 29 -49Q33 -39 6 0Z"/>
        <path d="M-2 -42L1 0M-16 -30L0 0L19 -34" fill="none"/>
        <path d="M-19 0H19L14 34H-14Z" />
        <rect x="-22" y="-4" width="44" height="9" rx="2" fill={pale}/>
      </g>
    </defs>
    <g stroke="#b3cffc" strokeWidth="1.6">
      <path d="M28 95h88q0-13-17-12c-4-27-40-25-42-2q-22-4-29 14ZM384 47h76q-2-12-16-11c-6-25-34-22-38-2q-18-1-22 13Z"/>
      <path d="M51 103h25m339-48h28M181 37q6-1 10 6q4-7 10-6m9-11q6 0 9 5q4-6 9-5" fill="none"/>
      <path fill="#e3efff" d="M13 312V202h41v-62h53v38h59v134ZM376 312V166h42v-42h55v99h46v89Z"/>
      <path fill="url(#windows)" stroke="none" d="M17 312v-98h45v-65h40v59h34v104ZM430 312V140h36v98h47v74Z"/>
      <path d="M69 140v-12h23v12m342-16v-12h24v12m-12-12V89" fill="none"/>
    </g>
    <ellipse cx="271" cy="318" rx="227" ry="13" fill="#ccdeff" stroke="none"/>
    <path d="M14 313H525M53 324h23m362 2h37m-340 10h88"/>
    <rect x="115" y="94" width="310" height="215" fill={pale}/>
    <rect x="107" y="80" width="326" height="30" rx="5"/>
    <path d="M116 89h307" stroke="#adcaff"/>
    <rect x="132" y="162" width="158" height="126" fill="white"/>
    <path fill="#bdd8ff" d="M139 168h144v111H139Z"/>
    <path stroke="white" strokeWidth="7" d="M155 232l38-43m-19 48 27-31m44 43 25-28"/>
    <path d="M211 170v116M139 259h144"/>
    <path fill="#88afff" d="M146 278v-24h28v24m3 0v-37h27v37m22 0v-26h21v26m4 0v-17h26v17"/>
    <rect x="126" y="282" width="169" height="9" rx="2"/>
    <path fill="white" d="M308 309V165h99v144Z"/>
    <path fill="#b4d2ff" d="M316 298V181h83v117Z"/>
    <path stroke="white" strokeWidth="6" d="M347 275l38-44m-15 37 14-16"/>
    <path d="M326 236v21" strokeWidth="5"/>
    <g transform="rotate(-6 359 221)">
      <path d="M335 214l24-21 24 21" fill="none"/>
      <rect x="331" y="212" width="56" height="23" rx="3" fill={blue}/>
      <text x="359" y="228" fill="white" textAnchor="middle" fontSize="12" fontWeight="700" stroke="none">OPEN</text>
    </g>
    <rect x="107" y="305" width="326" height="8" rx="2"/>
    <path fill="#3460ad" opacity=".14" stroke="none" d="M115 153h310v43H115Z"/>
    {Array.from({length: 9}, (_, i) => {
      const x = 90 + i*40
      const top = 108 + i*36
      return <g key={i} fill={i%2 ? 'white' : blue}>
        <path d={`M${top} 104h36L${x+40} 154h-40Z`}/>
        <path d={`M${x} 154h40v8a20 20 0 0 1-40 0Z`} fill={i%2 ? '#eff6ff' : '#2862df'}/>
      </g>
    })}
    <use href="#plant" x="82" y="279"/>
    <use href="#plant" transform="translate(462 272) scale(1.2)"/>
    <g transform="translate(230 254)">
      <path d="M10 0h42l12 59H21Z" fill="#9dc2ff"/>
      <path d="M8 0h44l-9 59H-1Z"/>
      <path fill={blue} d="M13 6h32l-6 42H7Z"/>
      <path stroke="white" d="M19 20h17m-19 7h18m-15 7h10"/>
    </g>
  </svg>
}
