// Dusk silhouette for the entry screen. Reuse a single window grid for both wings.
export function school() {
  const repeat = (n: number, draw: (i: number) => string) => Array.from({length:n}, (_,i) => draw(i)).join('');
  const wing = `<path fill="#25304a" d="M0 0h485v326H0z"/>
    ${repeat(6, row => `<g transform="translate(0 ${row*54})">
      <path fill="#101e36" d="M0 0h485v6H0z"/><path stroke="#ab8589" d="M0 0h485"/>
      ${repeat(10, col => `<g transform="translate(${col*48+5} 13)">
        <rect width="39" height="30" fill="${(col*13+row*17)%9 < 3 ? 'url(#warm)' : 'url(#cool)'}"/>
        <path stroke="#202d48" stroke-width="2" d="M13 0v30M26 0v30M0 8h39"/>
      </g>`)}
    </g>`)}`;
  return `<svg class="school" viewBox="0 0 1280 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="sky" x2="0" y2="1">
        <stop stop-color="#11203e"/><stop offset=".39" stop-color="#546395"/>
        <stop offset=".62" stop-color="#d78884"/><stop offset=".76" stop-color="#ffcc89"/>
      </linearGradient>
      <linearGradient id="warm" x2="0" y2="1"><stop stop-color="#fff4ba"/><stop offset="1" stop-color="#f79d64"/></linearGradient>
      <linearGradient id="cool" x2="0" y2="1"><stop stop-color="#495578"/><stop offset="1" stop-color="#937488"/></linearGradient>
      <linearGradient id="shade"><stop stop-color="#0e1626" stop-opacity="0"/><stop offset=".5" stop-color="#0e1626" stop-opacity=".18"/><stop offset="1" stop-color="#0e1626" stop-opacity=".96"/></linearGradient>
      <radialGradient id="moon"><stop stop-color="#fff4ca" stop-opacity=".32"/><stop offset="1" stop-color="#fff4ca" stop-opacity="0"/></radialGradient>
      <g id="wing">${wing}</g>
      <g id="tree"><path d="M-6 0l5-100L5 0z"/>
        ${repeat(24,i=>`<circle cx="${Math.sin(i*7)*30}" cy="${-70+Math.cos(i*9)*24}" r="${16+i%9}"/>`)}
      </g>
    </defs>
    <path fill="url(#sky)" d="M0 0h1280v800H0z"/>
    ${repeat(78, i => `<circle cx="${i*97%1100}" cy="${i*241%350}" r="${.5+i%3*.35}" fill="#fff" opacity=".55"/>`)}
    <circle fill="url(#moon)" cx="593" cy="154" r="108"/><circle fill="#fff2ce" cx="593" cy="154" r="26"/>
    <path fill="#ffceb2" opacity=".26" d="M0 350l234 20 280 3-217 6L0 364zM427 320l280-36 310-4-415 33zM86 412l580-21-373 27z"/>
    <path fill="#554e6c" d="M0 498l200 20 280-75 110 25 220-90 300 49v373H0z"/>
    <use href="#wing" transform="translate(-190 488) skewY(-6)"/><use href="#wing" transform="translate(410 438) skewY(7)"/>
    <path fill="#192740" d="M265 427h146v373H265z"/><path fill="#101e36" d="M411 427l47 16v357h-47z"/>
    <path fill="#b7857c" d="M255 420h164v7H255z"/>
    <circle cx="338" cy="471" r="28" fill="#ffdd9a"/><path d="M338 452v19l14 9" stroke="#33344e" stroke-width="4" fill="none"/>
    ${repeat(5,i=>`<rect x="${286+22*i}" y="523" width="16" height="213" fill="url(#warm)"/>`)}
    <path fill="#12213b" d="M236 705h204v95H236z"/>
    <g fill="#101e34">${repeat(20,i=>`<use href="#tree" transform="translate(${i*57} 811) scale(${.85+Math.abs(i-6)*.18})"/>`)}</g>
    <path fill="url(#shade)" d="M0 0h1280v800H0z"/>
  </svg>`;
}
