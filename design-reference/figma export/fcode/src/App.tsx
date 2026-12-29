import { useEffect, useState, type ReactNode } from 'react'

type Screen = 'start' | 'command' | 'explorer' | 'battle' | 'rune' | 'collection' | 'market' | 'item'
type Item = { id: string; name: string; kind: string; art: string; owner: string; price?: number; history: string[] }
const pilot = 'Pilot 07'
const routes = [
  { id: 'command', code: '01', name: 'Command Hub', desc: 'Plot a course. Read the mission logs.', icon: 'command' },
  { id: 'explorer', code: '02', name: 'Galaxy Explorer', desc: 'Chart the dark between the stars.', icon: 'explorer' },
  { id: 'collection', code: '03', name: 'Collection', desc: 'Inspect artifacts lost to deep space.', icon: 'collection' },
] as const
const planets = [
  { name: 'VESPER', tag: 'ABANDONED RELAY', x: 21, y: 29, r: 12, route: 'explorer' },
  { name: 'NULL GATE', tag: 'HOSTILE SIGNAL', x: 72, y: 29, r: 17, route: 'battle' },
  { name: 'KARST', tag: 'RUNE VAULT', x: 53, y: 67, r: 13, route: 'rune' },
  { name: 'UMBRA', tag: 'TRADING POST', x: 82, y: 76, r: 9, route: 'market' },
] as const
const initialItems: Item[] = [
  { id: '001', name: 'Echo Beacon', kind: 'RELAY TECH', art: 'beacon', owner: pilot, history: ['Recovered from Vesper relay · local demo'] },
  { id: '002', name: 'Hollow Compass', kind: 'NAVIGATION', art: 'compass', owner: 'Relay Exchange', price: 24, history: ['Listed by Relay Exchange · local demo'] },
  { id: '003', name: 'Umbra Shard', kind: 'ANOMALY', art: 'shard', owner: 'Morrow Station', price: 32, history: ['Listed by Morrow Station · local demo'] },
  { id: '004', name: 'Transit Key', kind: 'RELIC', art: 'key', owner: pilot, history: ['Issued to Pilot 07 · local demo'] },
]
const icons: Record<string, string> = {
  logo: 'M10 0h4v6h4v4h6v4h-6v4h-4v6h-4v-6H6v-4H0v-4h6V6h4z M10 10v4h4v-4z',
  command: 'M2 2h20v16H2z M4 4v12h16V4z M7 20h10v2H7z M6 7h2v2H6z M8 9h2v2H8z M6 11h2v2H6z M11 12h6v2h-6z',
  explorer: 'M10 0h4v3h4v2h3v4h3v6h-3v4h-3v2h-4v3h-4v-3H6v-2H3v-4H0V9h3V5h3V3h4z M8 5v2H5v4H2v2h3v4h3v2h8v-2h3v-4h3v-2h-3V7h-3V5z M14 7h3v3h-2v4h-3v3H7v-4h2v-3h5z',
  collection: 'M3 0h18v3h3v18h-3v3H3v-3H0V3h3z M4 5v14h16V5z M10 6h4v3h3v6h-3v3h-4v-3H7V9h3z M10 10v4h4v-4z',
  arrow: 'M12 4h3v3h3v3h4v4h-4v3h-3v3h-3v-5H2V9h10z',
  diagonal: 'M6 3h15v15h-3V8L5 21l-2-2L16 6H6z',
  market: 'M2 4h20v6h-2v11H4V10H2z M4 6v2h16V6z M6 12v7h5v-7z M13 12v7h5v-7z',
  cross: 'M11 0h2v7h-2z M11 17h2v7h-2z M0 11h7v2H0z M17 11h7v2h-7z M10 10h4v4h-4z',
}
const btn = 'inline-flex min-h-11 items-center justify-center gap-2 border-2 border-ink px-4 py-2 text-sm font-bold uppercase tracking-wide transition-colors disabled:opacity-55'
const lightBtn = `${btn} bg-paper text-ink enabled:hover:bg-ink enabled:hover:text-paper`
const darkBtn = `${btn} bg-ink text-paper enabled:hover:bg-paper enabled:hover:text-ink`
const panel = 'border-2 border-ink bg-paper shadow-[4px_4px_0_#151513]'
const label = 'text-sm font-bold uppercase tracking-[.12em]'
const title = 'font-pixel font-bold leading-[.92] tracking-[-.035em]'
const roll = (n: number) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v) }

function Icon({ name, size = 22 }: { name: string; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="shrink-0"><path fillRule="evenodd" d={icons[name] || icons.cross} /></svg>
}

const stars = Array.from({ length: 410 }, (_, i) => {
  const x = Math.floor(roll(i * 3) * 740), y = Math.floor(roll(i * 3 + 1) * 510), v = roll(i * 3 + 2)
  return <rect key={i} x={x} y={y} width={v > .93 ? 3 : 1.4} height={v > .93 ? 3 : 1.4} fill={v > .85 ? '#eeede7' : v > .5 ? '#777771' : '#383835'} />
})

function Astronaut({ x = 0, y = 0, scale = 1 }: { x?: number; y?: number; scale?: number }) {
  return <g transform={`translate(${x} ${y}) scale(${scale})`} shapeRendering="crispEdges">
    <path fill="#101010" stroke="#eeede7" strokeWidth="1" d="M24 2h28v4h8v6h6v23h-4v9h-7v5h15v6h8v13h6v13h-5v10h-9v-4h-5v15h-5v12h4v15h7v11H47v-6h-5v-14h-5v13h-5v8H9v-12h5v-14h5v-15h-4V87H7v-6H2V66h5V54h10v-6h9v-6h-7v-8h-5V16h4V8h6z" />
    <path fill="#eeede7" d="M27 6h23v4h9v7h4v16h-6v10H28v-5h-7v-8h-3V17h5v-7h4zM25 49h29v5h11v8h-7v23h3v12h-9v13h-9v-9H32v9h-9V95h-5V70h-6V58h8v-5h5zM68 59h7v12h5v12h-5v4h-5v-8h-6V67h4zM8 67h7v17H9v-5H5v-8h3zM22 111h10v11h-4v14H13v-7h5v-10h4zM46 112h11v9h4v10h6v5H51v-6h-5z" />
    <path fill="#9a9a94" d="M20 25h6v12h7v4h21v-4h7v-9h-4v6H30v-4H20zM21 79h7v11h23v-5h7v11h-8v9h-6v-8H31v8h-6V94h-4zM15 132h14v4H13v-4zM52 131h13v5H52zM11 60h8v8h-7zM70 74h7v9h-7z" />
    <path fill="#101010" d="M31 12h21v4h7v14h-5v5H32v-4h-6V18h5zM30 56h25v25H28V60h2zM22 92h35v4H22zM24 105h6v12h-6zM47 106h5v13h-5zM13 132h15v2H13zM52 132h14v2H52z" />
    <path fill="#eeede7" d="M34 15h17v3H34zM30 19h4v6h-4zM51 26h5v4h-5zM32 60h18v9H32zM32 73h3v4h-3zM38 73h3v4h-3zM45 73h5v4h-5z" />
    <path fill="#101010" d="M36 63h10v2H36zM20 57h3v11h-3zM60 55h3v9h-3zM10 75h5v2h-5zM72 76h6v2h-6z" />
    {Array.from({ length: 60 }, (_, i) => <rect key={i} x={23 + Math.floor(roll(i + 400) * 34)} y={83 + Math.floor(roll(i + 500) * 15)} width="1" height="1" fill="#101010" />)}
  </g>
}

const disk = Array.from({ length: 11200 }, (_, i) => {
  const a = roll(i * 7) * Math.PI * 2
  const band = i % 9
  const r = 1 + (band < 3 ? roll(i * 7 + 1) * .23 : Math.pow(roll(i * 7 + 1), 1.7) * 1.35) + Math.sin(a * 3 + band) * .025
  const spread = .63 + Math.sin(a + 1) * .12
  const dx = Math.cos(a) * 141 * r, dy = Math.sin(a) * 109 * r * spread
  const x = Math.round(348 + dx * .93 + dy * .36), y = Math.round(240 - dx * .36 + dy * .93)
  const v = roll(i * 7 + 2), front = Math.sin(a) > -.1
  const tone = r < 1.15 || (front && r < 1.48) ? (v > .23 ? '#eeede7' : '#999992') : v > .91 ? '#eeede7' : v > .54 ? '#92928c' : v > .2 ? '#50504c' : '#30302e'
  const w = v > .95 ? 3 : v > .45 ? 2 : 1
  return <rect key={i} x={x} y={y} width={w} height={v > .95 ? 2 : 1} fill={tone} />
})

function HeroArt() {
  return <svg viewBox="0 0 740 510" preserveAspectRatio="xMidYMid slice" className="h-full w-full" role="img" aria-label="A lone pixel-art astronaut floats before a dithered black hole">
    <defs><pattern id="hero-scan" width="4" height="4" patternUnits="userSpaceOnUse"><path d="M0 3.5h4" stroke="#000" strokeOpacity=".22" /></pattern></defs>
    <rect width="740" height="510" fill="#111110" />{stars}
    <ellipse cx="348" cy="240" rx="155" ry="95" transform="rotate(-21 348 240)" fill="#090909" />
    <g shapeRendering="crispEdges">{disk}</g>
    <ellipse cx="348" cy="240" rx="121" ry="57" transform="rotate(-21 348 240)" fill="#090909" />
    <g stroke="#eeede7" strokeWidth="2"><path d="M116 133h17m-8-8v17M619 130h18m-9-9v18M160 391h16m-8-8v16M522 76h9m-4-4v9M670 312h11m-5-5v11" /></g>
    <path d="M567 328l-32 29-44 6-22 29-42 12" fill="none" stroke="#a3a39b" strokeWidth="2" strokeDasharray="3 4" />
    <g transform="rotate(11 588 354)"><Astronaut x={526} y={254} scale={1.47} /></g>
    <rect width="740" height="510" fill="url(#hero-scan)" />
  </svg>
}

function SpaceArt({ type, className = '' }: { type: string; className?: string }) {
  const forms: Record<string, string> = {
    ship: 'M59 12h10v9h7v15h9v12h17v9h13v16H78v-7H50v7H13V57h13v-9h17V36h9V21h7z M59 32v15h10V32z M55 75h6v12h-6z M67 75h6v12h-6z',
    boss: 'M9 23h12v8h11v9h15V26h13v-9h8v9h13v14h15v-9h11v-8h12v32h-9v16H76v12H52V71H18V55H9z M28 50v9h17v-9z M83 50v9h17v-9z M55 51v12h18V51z',
    beacon: 'M59 12h10v10H59z M51 28h26v37H51z M39 36h8v20h-8z M81 36h8v20h-8z M31 39h5v14h-5z M92 39h5v14h-5z M56 70h16v10h12v7H44v-7h12z M57 34v11h14V34z',
    compass: 'M48 18h32v7h15v15h7v25h-7v15H80v7H48v-7H33V65h-7V40h7V25h15z M50 26v7H41v10h-7v19h7v10h9v7h28v-7h9V62h7V43h-7V33h-9v-7z M70 39h10v10h-7v12H61v7H49V56h7V45h14z',
    shard: 'M60 12h13v9h9v13h9v27h-9v13H72v10H54V73H43V61H33V46h9V33h9V23h9z M62 22v22H51v17h9V48h11V29h-5v-7z M73 54v14h-8v7h9V65h8V54z',
    key: 'M26 25h35v8h8v24h34v7h-9v13H82V65H65v10H26v-9h-8V34h8z M33 39v21h21V39z',
    rune: 'M58 10h12v12h12v12h12v12h13v12H94v12H82v12H70v12H58V82H46V70H34V58H21V46h13V34h12V22h12z M58 34v12H46v12h12v12h12V58h12V46H70V34z',
  }
  return <svg viewBox="0 0 128 100" className={className} aria-hidden="true" shapeRendering="crispEdges">
    <g fill="currentColor" opacity=".55">{Array.from({ length: 32 }, (_, i) => <rect key={i} x={Math.floor(roll(i) * 126)} y={Math.floor(roll(i + 99) * 98)} width={i % 5 ? 1 : 2} height={i % 5 ? 1 : 2} />)}</g>
    <path fill="currentColor" fillRule="evenodd" d={forms[type] || forms.rune} />
  </svg>
}

function Meter({ value, max = 100, name }: { value: number; max?: number; name: string }) {
  return <div className="h-3 border border-current p-px" role="meter" aria-label={name} aria-valuenow={value} aria-valuemax={max} aria-valuemin={0}><div className="h-full bg-current" style={{ width: `${value / max * 100}%` }} /></div>
}

function Panel({ heading, meta, children }: { heading: string; meta?: string; children: ReactNode }) {
  return <section className={panel}><div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-ink px-4 py-3"><h2 className={`${title} text-2xl uppercase`}>{heading}</h2>{meta && <span className="text-sm">{meta}</span>}</div>{children}</section>
}

function Galaxy({ ship }: { ship?: { x: number; y: number; angle: number } }) {
  return <svg viewBox="0 0 400 230" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 h-full w-full">
    <defs><pattern id="map-grid" width="20" height="23" patternUnits="userSpaceOnUse"><path d="M 20 0 H 0 V 23" fill="none" stroke="#373735"/></pattern><pattern id="map-dots" width="4" height="4" patternUnits="userSpaceOnUse"><path d="M0 0h2v2H0zM2 2h2v2H2z" fill="#aaa9a0"/></pattern></defs>
    <rect width="400" height="230" fill="#151513"/><rect width="400" height="230" fill="url(#map-grid)"/>
    {Array.from({ length: 92 }, (_, i) => <rect key={i} x={roll(i * 3) * 398} y={roll(i * 3 + 3) * 228} width={i % 10 ? 1 : 2} height={i % 10 ? 1 : 2} fill={i % 7 ? '#777771' : '#eeede7'}/>)}
    <path d="M84 67 212 154 288 67 328 175 212 154" stroke="#aaa9a0" strokeDasharray="3 5" fill="none" />
    {planets.map(p => <g key={p.name} transform={`translate(${p.x * 4} ${p.y * 2.3})`}><circle r={p.r + 6} fill="none" stroke="#777771" strokeDasharray="2 4"/><circle r={p.r} fill="url(#map-dots)" stroke="#eeede7" strokeWidth="1.5"/>{p.name === 'NULL GATE' && <ellipse rx="26" ry="6" transform="rotate(-20)" fill="none" stroke="#eeede7"/>}</g>)}
    {ship && <path transform={`translate(${ship.x * 4} ${ship.y * 2.3}) rotate(${ship.angle})`} d="M0-9 8 8 0 4-8 8z" fill="#eeede7" stroke="#151513" strokeWidth="1.5"/>}
  </svg>
}

function App() {
  const valid: Screen[] = ['start', 'command', 'explorer', 'battle', 'rune', 'collection', 'market', 'item']
  const fromHash = (): Screen => {
    const value = window.location.hash.slice(1) as Screen
    return valid.includes(value) ? value : 'start'
  }
  const [screen, setScreen] = useState<Screen>(fromHash)
  const [items, setItems] = useState(initialItems)
  const [itemId, setItemId] = useState('001')
  const [xp, setXp] = useState(0)
  const [credits, setCredits] = useState(80)
  const [log, setLog] = useState(['Flight terminal initialized.', 'Vesper relay beacon recovered.'])
  const [notice, setNotice] = useState('')
  const [hp, setHp] = useState(100)
  const [boss, setBoss] = useState(100)
  const [turn, setTurn] = useState(0)
  const [charge, setCharge] = useState(false)
  const [battleText, setBattleText] = useState('An unknown ship is drifting into range.')
  const [claimed, setClaimed] = useState(false)
  const [runes, setRunes] = useState<number[]>([])
  const [solved, setSolved] = useState(false)
  const [ship, setShip] = useState({ x: 42, y: 48, angle: 0 })
  const [survey, setSurvey] = useState<string[]>([])
  const [marketTab, setMarketTab] = useState<'buy' | 'sell' | 'transfer'>('buy')
  const [asset, setAsset] = useState('')
  const [replay, setReplay] = useState(0)
  const item = items.find(i => i.id === itemId) || items[0]
  const owned = items.filter(i => i.owner === pilot)
  const runeValues = [2, 7, 4, 9, 3, 6]
  const sum = runes.reduce((total, index) => total + runeValues[index], 0)
  const addLog = (text: string) => setLog(prev => [text, ...prev].slice(0, 8))
  const go = (next: Screen) => { setNotice(''); setScreen(next); window.location.hash = next === 'start' ? '' : next }
  const inspect = (id: string) => { setItemId(id); setReplay(0); go('item') }
  useEffect(() => {
    const onHash = () => { setScreen(fromHash()); setNotice('') }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  useEffect(() => { window.scrollTo(0, 0); document.title = 'Stellar Realms — Flight Terminal' }, [screen])

  function combat(action: 'fire' | 'shield' | 'charge') {
    if (!hp || !boss) return
    const damage = action === 'fire' ? (charge ? 43 : 24) : 0
    const remaining = Math.max(0, boss - damage)
    const hit = remaining ? (action === 'shield' ? 4 : [17, 20, 15][turn % 3]) : 0
    const hull = Math.max(0, hp - hit)
    setBoss(remaining); setHp(hull); setTurn(turn + 1)
    if (action !== 'shield') setCharge(action === 'charge')
    setBattleText(`${action === 'fire' ? `Direct hit: ${damage}.` : action === 'shield' ? 'Shield reinforced.' : 'Capacitor fully charged.'} ${remaining ? `Hull damage: ${hit}.` : 'Hostile signal lost in simulation.'}`)
    if (!remaining || !hull) addLog(!remaining ? 'Null Gate simulation cleared. Local reward available.' : 'Null Gate simulation ended: hull lost.')
  }

  function move(dx: number, dy: number) {
    setShip(prev => ({ x: Math.max(4, Math.min(96, prev.x + dx * 4)), y: Math.max(7, Math.min(93, prev.y + dy * 5)), angle: dx > 0 ? 90 : dx < 0 ? 270 : dy > 0 ? 180 : 0 }))
  }

  function scan() {
    const found = planets.find(p => Math.hypot(p.x - ship.x, p.y - ship.y) < 14)
    if (!found) { setNotice('No signals in range. Fly closer to a marked planet.'); return }
    if (survey.includes(found.name)) { setNotice(`${found.name} is already charted.`); return }
    setSurvey(prev => [...prev, found.name]); setXp(value => value + 15)
    addLog(`${found.name} charted · +15 XP.`); setNotice(`Signal charted: ${found.name}. +15 XP.`)
  }

  function buy(target: Item) {
    if (target.owner === pilot || target.price == null || credits < target.price) return
    const price = target.price
    setCredits(prev => prev - price)
    setItems(prev => prev.map(i => i.id === target.id ? { ...i, owner: pilot, price: undefined, history: [...i.history, `Acquired by ${pilot} for ${price} training credits · local demo`] } : i))
    setNotice(`Demo purchase recorded: ${target.name}. No funds moved.`)
    addLog(`Local acquisition: ${target.name}.`)
  }

  const activeNav = screen === 'battle' || screen === 'rune' ? 'command' : screen === 'item' ? 'collection' : screen
  const nav: { id: Screen; name: string }[] = [{ id: 'start', name: 'Start' }, { id: 'command', name: 'Command' }, { id: 'explorer', name: 'Explorer' }, { id: 'collection', name: 'Collection' }, { id: 'market', name: 'Market' }]
  const viewTitle: Record<Screen, [string, string, string]> = {
    start: ['00', 'Flight terminal', ''],
    command: ['01', 'Command Hub', 'Four signals on the scope. Pick a destination to set your course.'],
    explorer: ['02', 'Galaxy Explorer', 'Fly within range of a planet and scan its signal.'],
    collection: ['03', 'Collection', 'Artifacts in your local inventory.'],
    market: ['04', 'Marketplace', 'Trade simulated artifacts with training credits. No Stellar transaction is submitted.'],
    battle: ['01 / A', 'Null Gate', 'Intercept the unidentified vessel. Training simulation only.'],
    rune: ['01 / B', 'Rune Sum', 'Align the vault runes to match the target frequency.'],
    item: ['03 / FILE', item.name, 'Artifact records and local provenance.'],
  }

  function itemCard(entry: Item, trade = false) {
    return <article key={entry.id} className={panel}>
      <button type="button" onClick={() => inspect(entry.id)} className="block w-full border-b-2 border-ink bg-ink px-8 text-paper hover:bg-[#292927]" aria-label={`Inspect ${entry.name}`}><SpaceArt type={entry.art} className="mx-auto h-36 w-40" /></button>
      <div className="space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-sm">SR—{entry.id}</span><span className="border px-2 py-0.5 text-xs font-bold">{entry.owner === pilot ? 'LOCAL OWNERSHIP' : 'DEMO LISTING'}</span></div>
        <h3 className={`${title} text-3xl`}>{entry.name}</h3><p className="text-sm">{entry.kind}</p>
        {trade && entry.price != null && <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3"><strong>{entry.price} CR</strong><button className={darkBtn} disabled={entry.owner === pilot || credits < entry.price} onClick={() => buy(entry)}>{entry.owner === pilot ? 'Your listing' : credits < entry.price ? 'Insufficient CR' : 'Buy locally'}</button></div>}
        {!trade && <button className={lightBtn} onClick={() => inspect(entry.id)}>Inspect <Icon name="diagonal" size={13}/></button>}
      </div>
    </article>
  }

  return <div className="flex min-h-screen flex-col">
    <header className="border-b-2 border-ink bg-paper">
      <div className="mx-auto flex max-w-[1536px] flex-wrap items-center justify-between gap-x-5 px-4 sm:px-8 xl:px-14">
        <a href="#" onClick={() => go('start')} className="flex min-h-[70px] items-center gap-3" aria-label="Stellar Realms home"><span className="grid size-9 place-items-center bg-ink text-paper"><Icon name="logo" size={21}/></span><span className={`${title} text-[25px] uppercase leading-[.78]`}>Stellar<br/>Realms</span></a>
        <nav aria-label="Flight terminal" className="order-3 flex min-w-0 basis-full flex-wrap items-center gap-x-1 border-t border-ink/30 py-2 md:order-none md:basis-auto md:gap-x-2 md:border-0 md:py-0 lg:gap-x-4">
          {nav.map(n => <a key={n.id} href={n.id === 'start' ? '#' : `#${n.id}`} onClick={() => go(n.id)} aria-current={activeNav === n.id ? 'page' : undefined} className={`inline-flex min-h-11 items-center px-2 text-sm font-bold uppercase hover:underline sm:px-3 ${activeNav === n.id ? 'bg-ink text-paper' : ''}`}>{n.name}</a>)}
        </nav>
        <span className="inline-flex items-center gap-2 border border-ink px-2.5 py-1.5 text-xs font-bold uppercase tracking-wide"><span className="size-2 bg-ink"/> Local demo</span>
      </div>
    </header>

    <main className="mx-auto w-full max-w-[1536px] grow px-4 pt-5 pb-10 sm:px-8 xl:px-14">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm font-bold uppercase tracking-[.09em]"><span className="flex items-center gap-2"><Icon name="cross" size={15}/> SYS / {screen === 'start' ? '00 — FLIGHT TERMINAL' : `${viewTitle[screen][0]} — ${viewTitle[screen][1]}`}</span><span className="hidden sm:block">{screen === 'start' ? 'SECTOR 07  //  SIGNAL ACQUIRED' : 'PILOT 07  //  SESSION ACTIVE'}</span></div>
      {screen === 'start' ? <>
        <section className="relative grid overflow-hidden border-[3px] border-ink bg-[#111110] text-paper shadow-[6px_6px_0_#151513] lg:min-h-[488px] lg:grid-cols-[43%_57%]">
          <div className="relative z-10 flex flex-col items-start justify-center px-6 py-10 sm:px-10 lg:px-11 xl:px-13">
            <span className="mb-6 flex items-center gap-2.5 border border-[#a5a59d] px-2.5 py-1.5 text-xs font-bold uppercase tracking-[.12em]"><span className="size-2 bg-paper"/> Deep space transmission</span>
            <h1 className={`${title} text-[clamp(3.6rem,9vw,7.5rem)] uppercase lg:text-[clamp(4.6rem,7.85vw,7.5rem)]`}><span className="block">Stellar</span><span className="block">Realms<span className="text-[#a5a59d]">.</span></span></h1>
            <p className="mt-5 max-w-[32ch] text-sm leading-relaxed text-[#d4d3ca] sm:text-base">The stars went quiet.<br/>Something out there is still listening.</p>
            <button onClick={() => go('command')} className="mt-7 flex min-h-13 items-center gap-7 border-2 border-paper bg-paper px-5 text-ink shadow-[4px_4px_0_#111110,5px_5px_0_#eeede7] hover:bg-ink hover:text-paper"><span className={`${title} text-[25px] tracking-wide`}>PLAY</span><Icon name="arrow" size={19}/></button>
            <p className="mt-6 text-xs font-bold tracking-[.13em] text-[#bcbcb2]">01-BIT SPACE RPG</p>
          </div>
          <div className="relative min-h-[265px] border-t border-[#5e5e57] sm:min-h-[340px] lg:min-h-0 lg:border-t-0 lg:border-l">
            <div className="absolute inset-0"><HeroArt/></div>
            <div className="pointer-events-none absolute inset-3 flex flex-col justify-between border border-[#898981] sm:inset-4">
              <div className="flex items-start justify-between"><span className="-mt-px -ml-px border-r border-b border-[#898981] bg-[#111110] px-2 py-1 text-xs font-bold">FIG. 01</span><Icon name="cross" size={19}/></div>
              <div className="flex items-end justify-between"><span className="-mb-px -ml-px border-t border-r border-[#898981] bg-[#111110] px-2 py-1 text-xs font-bold tracking-wide">NULL GATE / EVENT HORIZON</span><span className="hidden bg-[#111110] px-2 py-1 text-xs sm:block">07.32 / −19.08</span></div>
            </div>
          </div>
        </section>
        <section className="mt-9">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2 border-b-2 border-ink pb-2"><h2 className={`${title} text-3xl uppercase`}>Flight Directory</h2><span className="text-sm font-bold tracking-wide">03 MODULES AVAILABLE</span></div>
          <div className="grid gap-4 md:grid-cols-3">
            {routes.map(route => <button key={route.id} onClick={() => go(route.id)} className={`${panel} group flex min-h-[112px] w-full items-center gap-4 p-3 text-left hover:bg-ink hover:text-paper sm:p-4`}>
              <span className="grid size-12 shrink-0 place-items-center border-2 border-current lg:size-14"><Icon name={route.icon} size={25}/></span>
              <span className="min-w-0 grow"><span className="block text-xs font-bold tracking-widest">MODULE {route.code}</span><span className={`${title} mt-1 block text-[clamp(1.45rem,2.3vw,2rem)]`}>{route.name}</span><span className="mt-1.5 block text-sm leading-snug">{route.desc}</span></span>
              <Icon name="diagonal" size={16}/>
            </button>)}
          </div>
        </section>
      </> : <>
        <div className="mb-6 border-y-2 border-ink bg-paper py-5 sm:py-7">
          <h1 className={`${title} text-[clamp(2.85rem,8vw,5.5rem)] uppercase`}>{viewTitle[screen][1]}</h1>
          <p className="mt-3 max-w-3xl text-sm sm:text-base">{viewTitle[screen][2]}</p>
        </div>
        {notice && <p role="status" className="mb-5 border-2 border-ink bg-ink px-4 py-3 text-sm text-paper">{notice}</p>}
        {screen === 'command' && <div className="grid gap-5 lg:grid-cols-[1.8fr_1fr]">
          <Panel heading="Sector map" meta="04 SIGNALS">
            <div className="relative h-64 bg-ink text-paper sm:h-96"><Galaxy/>{planets.map(p => <button key={p.name} onClick={() => go(p.route)} className="absolute flex min-h-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center px-2 pb-10 text-sm font-bold whitespace-nowrap hover:underline" style={{ left: `${p.x}%`, top: `${p.y}%` }} aria-label={`${p.name}: ${p.tag}`}><span className="bg-ink px-1">{p.name}</span></button>)}</div>
            <div className="grid grid-cols-2 border-t-2 md:grid-cols-4">{planets.map(p => <button key={p.name} onClick={() => go(p.route)} className="min-h-16 border-r border-b border-ink p-2 text-left hover:bg-ink hover:text-paper"><strong className="block text-sm">{p.name}</strong><span className="text-sm">{p.tag}</span></button>)}</div>
          </Panel>
          <div className="grid content-start gap-5">
            <Panel heading="Pilot profile" meta="NO. 07"><div className="p-4">
              <div className="mb-4 flex items-center gap-4"><div className="grid size-16 place-items-center bg-ink"><svg viewBox="12 0 57 47" className="h-12 w-12" aria-hidden="true"><Astronaut/></svg></div><div><strong className={`${title} text-3xl`}>{pilot}</strong><p className="text-sm">RANK {1 + Math.floor(xp / 100)} / SCOUT</p></div></div>
              <div className="mb-2 flex justify-between text-sm font-bold"><span>EXPERIENCE</span><span>{xp} XP TOTAL</span></div><Meter value={xp % 100} name="Progress to next rank"/>
              <dl className="mt-4 grid gap-2 border-t pt-4 text-sm"><div className="flex flex-wrap justify-between gap-2"><dt>STELLAR TESTNET XLM</dt><dd>Not connected</dd></div><div className="flex justify-between gap-2"><dt>TRAINING CREDITS</dt><dd>{credits} CR</dd></div></dl>
            </div></Panel>
            <Panel heading="Mission log" meta={`${String(log.length).padStart(2, '0')} ENTRIES`}><ol className="divide-y divide-ink">{log.map((line, idx) => <li key={`${idx}:${line}`} className="flex gap-3 p-3 text-sm"><span aria-hidden="true">›</span>{line}</li>)}</ol></Panel>
          </div>
        </div>}
        {screen === 'battle' && <Panel heading="Battle arena" meta={`TURN ${String(turn).padStart(2, '0')}`}>
          <div className="grid grid-cols-2 gap-4 border-b-2 bg-ink p-4 text-paper sm:p-6"><div><p className="mb-2 text-sm font-bold">PILOT HULL / {hp}%</p><Meter value={hp} name="Pilot hull"/></div><div><p className="mb-2 text-sm font-bold">HOSTILE HULL / {boss}%</p><Meter value={boss} name="Hostile hull"/></div></div>
          <div className="relative grid min-h-48 grid-cols-2 place-items-center overflow-hidden bg-ink text-paper sm:min-h-64"><svg viewBox="0 0 740 510" preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden="true">{stars}</svg><SpaceArt type="ship" className="z-10 w-36 rotate-90 sm:w-52"/><SpaceArt type="boss" className="z-10 w-36 -rotate-90 sm:w-52"/></div>
          <div className="grid gap-4 p-4 sm:p-6"><p aria-live="polite" className="text-sm">{battleText}</p>
            {hp > 0 && boss > 0 ? <div className="flex flex-wrap gap-3"><button className={darkBtn} onClick={() => combat('fire')}>{charge ? 'Fire charged shot' : 'Fire pulse'}</button><button className={lightBtn} onClick={() => combat('shield')}>Raise shield</button><button className={lightBtn} disabled={charge} onClick={() => combat('charge')}>{charge ? 'Charged' : 'Charge cannon'}</button></div> : <>
              <h3 className={`${title} text-3xl`}>{boss === 0 ? 'Simulation cleared' : 'Simulation failed'}</h3>
              <p className="text-sm">{boss === 0 ? `Claim status: ${claimed ? 'local reward recorded' : 'local reward available'}. No on-chain result confirmed.` : 'Claim status: no reward available.'}</p>
              <div className="flex flex-wrap gap-3">{boss === 0 && <button className={darkBtn} disabled={claimed} onClick={() => { setClaimed(true); setXp(x => x + 60); setCredits(x => x + 20); addLog('Local battle reward recorded · +60 XP, +20 CR.'); setNotice('Local reward recorded. No on-chain claim was made.') }}>{claimed ? 'Locally claimed' : 'Claim local reward'}</button>}<button className={lightBtn} onClick={() => { setHp(100); setBoss(100); setTurn(0); setCharge(false); setBattleText('A new training run has begun.'); setNotice('') }}>Restart simulation</button></div>
            </>}
          </div>
        </Panel>}
        {screen === 'rune' && <Panel heading="Karst vault" meta="SIGNAL LOCK">
          <div className="grid grid-cols-2 divide-x-2 border-b-2"><div className="p-4 sm:p-6"><p className={label}>Target sum</p><strong className={`${title} text-6xl`}>14</strong></div><div className="bg-ink p-4 text-paper sm:p-6"><p className={label}>Running sum</p><strong aria-live="polite" className={`${title} text-6xl`}>{sum}</strong></div></div>
          <div className="p-4 sm:p-6"><p className="mb-4 text-sm">Each rune can be used once. Select or deselect a tile, then submit your alignment.</p><div className="grid max-w-3xl grid-cols-3 gap-3 sm:grid-cols-6">
            {runeValues.map((n, i) => <button key={n} aria-pressed={runes.includes(i)} aria-label={`Rune ${n}`} disabled={solved} onClick={() => { setNotice(''); setRunes(prev => prev.includes(i) ? prev.filter(r => r !== i) : [...prev, i]) }} className={`grid min-h-24 place-items-center border-2 p-2 hover:underline ${runes.includes(i) ? 'bg-ink text-paper' : 'bg-paper'}`}><SpaceArt type={['rune','shard','beacon','compass','key','rune'][i]} className="h-11 w-14"/><span className={`${title} text-3xl`}>{n}</span></button>)}
          </div><div className="mt-5 flex flex-wrap gap-3"><button className={darkBtn} disabled={solved || !runes.length} onClick={() => { if (sum === 14) { setSolved(true); setXp(x => x + 30); addLog('Karst vault alignment solved · +30 XP.'); setNotice('Alignment accepted. Local vault opened. +30 XP.') } else setNotice(sum > 14 ? 'Signal too high. Remove a rune and try again.' : 'Signal too low. Add a rune and try again.') }}>{solved ? 'Vault open' : 'Submit alignment'}</button><button className={lightBtn} disabled={solved || !runes.length} onClick={() => { setRunes([]); setNotice('') }}>Clear tiles</button></div></div>
        </Panel>}
        {screen === 'collection' && <><p className={`${label} mb-4`}>{owned.length} locally held</p>{owned.length ? <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">{owned.map(entry => itemCard(entry))}</div> : <p className={`${panel} p-5`}>No artifacts held. Visit the marketplace to find a listing.</p>}</>}
        {screen === 'market' && <>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-4"><div role="group" aria-label="Marketplace mode" className="flex flex-wrap gap-2">{(['buy', 'sell', 'transfer'] as const).map(tab => <button key={tab} aria-pressed={marketTab === tab} onClick={() => { setMarketTab(tab); setAsset(''); setNotice('') }} className={marketTab === tab ? darkBtn : lightBtn}>{tab}</button>)}</div><strong className="text-sm">BALANCE: {credits} TRAINING CR</strong></div>
          {marketTab === 'buy' ? <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">{items.some(i => i.price != null) ? items.filter(i => i.price != null).map(entry => itemCard(entry, true)) : <p className="text-sm">No active demo listings.</p>}</div> : <Panel heading={marketTab === 'sell' ? 'List an artifact' : 'Transfer an artifact'} meta="LOCAL SESSION ONLY">
            {owned.length ? <form className="grid max-w-xl gap-4 p-4 sm:p-6" onSubmit={e => {
              e.preventDefault()
              const data = new FormData(e.currentTarget)
              const target = owned.find(i => i.id === asset)
              if (!target) return
              if (marketTab === 'sell') {
                const price = Number(data.get('price'))
                if (!Number.isInteger(price) || price < 1 || price > 9999) return
                setItems(prev => prev.map(i => i.id === target.id ? { ...i, price, history: [...i.history, `Listed for ${price} training credits · local demo`] } : i))
                setNotice(`${target.name} listed locally for ${price} CR. No proceeds recorded.`)
                addLog(`Local listing created: ${target.name}.`)
              } else {
                const recipient = String(data.get('recipient') || '').trim()
                if (!recipient || recipient.toLowerCase() === pilot.toLowerCase()) { setNotice('Enter a different demo pilot name.'); return }
                setItems(prev => prev.map(i => i.id === target.id ? { ...i, owner: recipient, price: undefined, history: [...i.history, `Transferred locally to ${recipient} · local demo`] } : i))
                setNotice(`Demo transfer recorded to ${recipient}. No on-chain transfer was made.`)
                addLog(`Local transfer recorded: ${target.name}.`)
              }
              e.currentTarget.reset(); setAsset('')
            }}>
              <label className="grid gap-2 text-sm font-bold">ARTIFACT<select required value={asset} onChange={e => setAsset(e.target.value)} className="min-h-11 border-2 px-3"><option value="">Select an artifact</option>{owned.map(i => <option key={i.id} value={i.id}>{i.name}{i.price != null ? ' (listed)' : ''}</option>)}</select></label>
              {marketTab === 'sell' ? <label className="grid gap-2 text-sm font-bold">ASKING PRICE (CR)<input required name="price" type="number" min="1" max="9999" step="1" placeholder="24" className="min-h-11 border-2 px-3"/></label> : <label className="grid gap-2 text-sm font-bold">DEMO RECIPIENT NAME<input required name="recipient" maxLength={32} placeholder="e.g. Pilot 12" className="min-h-11 border-2 px-3"/></label>}
              <div className="flex flex-wrap gap-2"><button className={darkBtn} type="submit">{marketTab === 'sell' ? 'Post local listing' : 'Transfer locally'}</button>{marketTab === 'sell' && owned.some(i => i.id === asset && i.price != null) && <button type="button" className={lightBtn} onClick={() => { setItems(prev => prev.map(i => i.id === asset ? { ...i, price: undefined, history: [...i.history, 'Listing withdrawn · local demo'] } : i)); setNotice('Local listing withdrawn.') }}>Withdraw listing</button>}</div>
            </form> : <p className="p-4 text-sm">You have no local artifacts to {marketTab}.</p>}
          </Panel>}
        </>}
        {screen === 'item' && <div className="grid gap-5 lg:grid-cols-2">
          <Panel heading="Artifact scan" meta={`SR—${item.id}`}><div className="grid min-h-64 place-items-center bg-ink text-paper"><SpaceArt type={item.art} className="w-56"/></div><div className="flex flex-wrap items-center justify-between gap-2 p-4"><span className="border-2 px-2 py-1 text-xs font-bold">NOT VERIFIED ON-CHAIN</span><button className={lightBtn} onClick={() => setReplay(replay === item.history.length ? 1 : replay + 1)}>{replay === 0 || replay === item.history.length ? 'Replay history' : 'Next replay entry'}</button></div>{replay > 0 && <p role="status" className="border-t p-4 text-sm">REPLAY {replay}/{item.history.length} — {item.history[replay - 1]}</p>}</Panel>
          <div className="grid content-start gap-5"><Panel heading="Metadata"><dl className="divide-y text-sm">{[['CLASS', item.kind], ['OWNER', item.owner], ['NETWORK', 'Stellar testnet (not connected)'], ['LISTING', item.price == null ? 'Not listed' : `${item.price} training CR`]].map(([key, value]) => <div key={key} className="grid grid-cols-[100px_1fr] gap-3 p-3"><dt className="font-bold">{key}</dt><dd className="break-words">{value}</dd></div>)}</dl></Panel><Panel heading="Ownership history"><ol className="divide-y">{item.history.map((event, i) => <li key={i} className="flex gap-3 p-3 text-sm"><span>{String(i + 1).padStart(2, '0')}</span><span className="min-w-0 break-words">{event}</span></li>)}</ol></Panel></div>
        </div>}
        {screen === 'explorer' && <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
          <Panel heading="Flight HUD" meta={`X ${String(ship.x).padStart(2, '0')} / Y ${String(ship.y).padStart(2, '0')}`}>
            <div tabIndex={0} aria-label="Flight map. Use arrow keys to steer and S to scan." onKeyDown={e => {
              const directions: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }
              if (directions[e.key]) { e.preventDefault(); move(...directions[e.key]) }
              if (e.key.toLowerCase() === 's') { e.preventDefault(); scan() }
            }} className="relative h-64 bg-ink text-paper focus-visible:outline-offset-[-4px] sm:h-96"><Galaxy ship={ship}/><span className="absolute top-2 left-2 bg-ink p-1 text-sm font-bold">N ↑</span>{planets.map(p => <span key={p.name} style={{ left: `${p.x}%`, top: `${p.y + 10}%` }} className="absolute -translate-x-1/2 bg-ink px-1 text-xs font-bold whitespace-nowrap">{p.name}</span>)}</div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 p-4 text-sm"><span>KEYBOARD: ARROWS / S TO SCAN</span><button className={darkBtn} onClick={scan}>Scan sector</button></div>
          </Panel>
          <div className="grid content-start gap-5"><Panel heading="Minimap" meta={`${survey.length} / 4 CHARTED`}><div className="relative h-36"><Galaxy ship={ship}/></div><p className="border-t-2 p-3 text-sm">COMPASS: {({0: 'NORTH', 90: 'EAST', 180: 'SOUTH', 270: 'WEST'} as Record<number, string>)[ship.angle]} / {ship.angle}°</p></Panel>
            <Panel heading="Touch controls"><div className="mx-auto grid w-fit grid-cols-3 gap-2 p-4">{([{ name: 'North', mark: '↑', x: 0, y: -1, css: 'col-start-2' }, { name: 'West', mark: '←', x: -1, y: 0, css: 'col-start-1 row-start-2' }, { name: 'South', mark: '↓', x: 0, y: 1, css: 'col-start-2 row-start-2' }, { name: 'East', mark: '→', x: 1, y: 0, css: 'col-start-3 row-start-2' }]).map(d => <button key={d.name} aria-label={`Fly ${d.name}`} onClick={() => move(d.x, d.y)} className={`${lightBtn} ${d.css} !min-h-12 !min-w-12 !px-2 !text-xl`}>{d.mark}</button>)}</div></Panel></div>
        </div>}
      </>}
    </main>
    <footer className="border-t-2 border-ink bg-paper"><div className="mx-auto flex max-w-[1536px] flex-wrap items-center justify-between gap-2 px-4 py-4 text-sm font-bold uppercase tracking-wide sm:px-8 xl:px-14"><span className="flex items-center gap-2"><Icon name="logo" size={14}/> Stellar Realms / Flight OS</span><span>Stellar testnet · offline</span></div></footer>
  </div>
}

export default App
