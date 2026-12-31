# About Stellar Realms

This file describes the visual design and the current pages. It is written
for design work, not for code. Use it for new art and layout ideas.

## The game in one minute

Stellar Realms is a small black-and-white space game.

You are a pilot in a 1-bit space world. You fly to worlds in the galaxy map,
play a game on each open world, and win. A real contract on Stellar testnet
checks your win, then mints a collectible artifact for you. You can keep the
artifact, trade it, or buy artifacts other players listed.

"Testnet" means play money. Nothing has real value.

## Look and feel

- **Palette:** black, white and paper gray only. No bright colour.
- **Style:** 1-bit pixel art, dither dots, thick ink lines, scan lines.
  Think old sci-fi comic books and retro arcade games.
- **Mood:** lonely, vast, a little eerie. A tiny pilot in a huge dark space.
- **Type:** a blocky pixel font for titles and buttons. A typewriter-style
  font for body text.
- **Shapes:** sharp square corners. Thick 2 px borders. Hard offset shadows
  (a solid block, not a soft blur).
- **Icons:** simple white shapes on black. Arrows, stars, small badges.
- **Motion:** slow twinkle on stars, slow float on planets, a little shake on
  hits. The explorer respects reduced-motion preferences.

## The pages

### 1. Start screen (`/`)

The first thing you see when you open the game.

- **What it does:** one big Play button takes you to the command hub. After
  that this page is not linked from inside the game. Reloading `/` shows it
  again.
- **Layout:** the art fills the whole screen. The Play button sits in the
  middle of the screen. The game title sits near the top, with a tagline under
  it. A small "Stellar testnet" line sits at the bottom.
- **Backdrop:** a huge round tunnel of ink lines. A small astronaut walks
  toward a black hole in the middle of it. This is the main key art.
- **Pieces:** game title "Stellar Realms", tagline "Win the fight. Prove it on
  chain. Own the relic.", big Play button with an arrow, bottom line "Stellar
  testnet".

### 2. Command hub (`/hub`)

The home page after you press Play.

- **What it does:** it is the map and status screen. The galaxy map shows six
  worlds for information; travel happens in Explore Galaxy. It also shows the
  pilot profile, a level and XP display derived from owned on-chain items, the
  XLM balance and a mission log.
- **Layout:**
  - Pilot HUD panel: pilot portrait, pilot name, account type, level and XP
    bar, and XLM currency box. If no account is connected, a row with Play
    now and Connect wallet buttons.
  - Left, big panel: galaxy map with a bright core star in the middle, orbit
    rings and six worlds. Each world has a small tag (Boss Fight, Puzzle
    World, New World, Collection, Marketplace), a name, a description and a
    short status line. An "Explore galaxy" button opens the explorer.
  - Right panel: mission log with four rows: boss fight, puzzle, collection
    and marketplace. When an account is active, the rows show counts from
    owned on-chain items. Without an account they ask the player to connect.
    A row of three small boxes at the bottom: 01 Play, 02 Verify, 03 Own.
- **Worlds:**
  - The Realm Warden: striped planet with a ring. Boss fight.
  - Rune Sum: diagonally hatched planet. Puzzle.
  - Aurora-9 and Vespera: new worlds marked "Under preparation".
  - Vault of Relics: lined planet with a ring. Collection.
  - Trade Station: vertical striped planet. Market.
- **Backdrop:** black starfield with the planet art faint in the back.
- **Pieces:** pilot portrait, six worlds, core star, orbit rings, tags,
  status dots, XP bar, currency box, Play now and Connect wallet buttons,
  Explore galaxy button.

### 3. Explore Galaxy (`/explore`)

A free-flight map. This is the demo exploration page.

- **What it does:** fly a small ship through a dark galaxy with WASD, arrow
  keys or a touch pad. Fly near one of six worlds to discover it. Fly near an
  open world and press Enter or E to open its page. Aurora-9 and Vespera show
  "under preparation" and have no route. Progress here is local to the
  browser only and can be reset from the page.
- **Layout:** full-screen star map, a HUD with ship status, a small minimap,
  a compass to the next goal, a pause screen, a discovery toast, and touch
  controls on a phone.
- **Pieces:** ship, world markers, star map, minimap, compass, toast card,
  pause card, touch pad.

### 4. Boss fight: The Realm Warden (`/boss`)

A real-time space duel. The main event of the game.

- **What the player does:** move the ship up and down to dodge shots, and
  shoot back. Three shot types:
  - Light: 5 damage, +2 points, 1 second recoil.
  - Heavy: 15 damage, +5 points, 3 second recoil.
  - Special: 50 damage, needs 30 points first, 2 second recoil. Light and
    heavy hits fill the points.
- **Goal:** break the Warden's 350 hull before 120 seconds pass, and do not let
  your own 100 hull reach zero.
- **Layout:**
  - Header: title, one line of rules, a badge that says if the fight counts
    for minting or is practice, and a Sound on / Sound off button.
  - Main stage: a wide battle view, 16:9.
    - Inside it: a dark space sky with stars, a huge planet curve, and lane
      lines at the top and bottom.
    - Your ship on the left and the Warden on the right.
    - Shots, hit sparks and floating damage numbers.
    - Top bar in the stage: YOU hull bar, THE REALM WARDEN hull bar, POINTS
      counter, and a RECOIL bar.
    - Big white word banners for the win and loss states.
  - Under the stage: four stat boxes: Your hull, Warden hull, Points, Recoil.
  - Controls: Move up and Move down buttons, then three big shot buttons
    (Light, Heavy, Special) that show damage, points, recoil and the key to
    press.
  - Win state: a result box with the fight time, a Claim item button, Fight
    again and Return to galaxy map. The claim shows live steps: preparing,
    waiting for your signature, submitting to testnet, confirmed. Then a
    minted card with links to the item, the collection and the transaction.
  - Lose state: a result box with the GAME OVER pixel art, a short tip and a
    Try again button.
- **Backdrop:** the pixel spaceship bridge scene, faint behind the page.
- **Pieces:** player ship, Warden, shots, engine flame, sparks, rings, hull
  bars, points bar, recoil bar, banners, game over art, bridge backdrop, stat
  boxes, shot buttons, sound button.

### 5. Rune Sum (`/puzzle`)

A small puzzle. It shows that any game can use the same registry.

- **What the player does:** choose runes. Their values must add up to a
  target number. Each rune can be used once.
- **Layout:** title, the same mint / practice badge as the boss fight, the
  target number, a grid of rune tiles to tap, a running sum, a Clear the runes
  button, and the claim panel.
- **Pieces:** rune tiles (each rune has a value), target display, sum display,
  and the same claim box as the boss fight.
- The current deployed puzzle contract uses the legacy puzzle format. New
  round-aware source exists for a future deploy.

### 6. Collection: Vault of Relics (`/collection`)

Everything the player owns.

- **What it does:** lists artifacts the player earned by winning, bought from
  another player, or got as a gift. Artifacts are grouped by type into cards.
- **Layout:** title "My collection" with the short account name. A summary line
  with total owned and listed counts. A responsive grid of grouped artifact
  cards. Each card starts collapsed and shows the artifact art, artifact name
  (Warden's Crest or Runic Relic), quantity owned and quest title.
- **Expanded card:** click Show items to expand that card only. It shows each
  individual item with its serial (for example `SR—4`), an "Earned by you" or
  "Bought or received" badge, who minted it, Open artifact and Open in market
  buttons. Listed items appear in a separate section and are not counted in
  the quantity owned. Click Hide items to collapse it. Neighbouring cards stay
  compact.
- **Empty state:** a short line and an Explore the galaxy button.

### 7. Market: Trade Station (`/market`)

Where players buy and sell items.

- **What it does:**
  - Lists every item that is for sale. Each row shows the artifact name,
    serial, price in XLM, short seller name and a Buy button. A Refresh button
    reloads the list.
  - Lets the owner load an item by number (or from a Collection or Item link)
    and list it for a price in XLM, cancel the listing, or transfer the item
    to another account.
  - A seller sees "This is your listing." on their own row. A visitor who is
    not signed in sees "Connect a wallet to buy."
- **Buy step:** one transaction pays the seller and moves the item to the
  buyer. The buyer sees live steps and a success line with the price and a
  transaction link.
- **Layout:** header with title and "Prices are in testnet XLM", the Items for
  sale panel, status and result boxes, then the item loader (type an item
  number), the artifact summary panel (name, serial, quest, minted by, owner,
  listing), and the owner panels: List for sale, Your listing, Buy this item,
  Transfer to another account.
- **Backdrop:** the pixel space station corridor art, faint behind the page.
- **Pieces:** sale rows, Buy button, price tag, status box, artifact card,
  list form, cancel button, transfer form, success and error boxes.

### 8. Item page (`/item/:id`)

A public page for one artifact. No wallet is needed to view it.

- **What it does:** shows everything about the artifact and proves the win
  again.
- **Layout:**
  - Title with the artifact name and a badge: Verified rules or Community
    rules.
  - Artifact record panel: artifact art, name, serial, quest name, rules
    contract, earner, owner, minted date, winning moves. Links open Stellar
    Expert.
  - Replay panel: for the boss fight, the rules replay the fight and show how
    long it took, your hull left, shot counts and hit counts, plus a list of
    steps. For the puzzle, it shows the chosen runes, the sum and the target.
    Legacy puzzle items use the old seed rule.
  - History panel: the last 10 owners, oldest first, with small labels for
    the earner and current owner.
  - Footer line with a link to open the artifact in the market.
- **Pieces:** artifact title, rule badge, info fields, replay list, history
  list, explorer links.

## Shared pieces

- **Top bar (on every page except the start screen, hub and explorer):** the
  Stellar Realms logo, navigation links (Command, Explorer, Collection,
  Market) and the account area. The account area shows Play now / Connect
  wallet, or the short account name, XLM balance and Disconnect.
- **Footer (same pages):** "Testnet only. Contracts are unaudited. A proven
  win does not prove a human played."
- **Panels:** paper boxes with thick ink borders and a hard ink offset shadow.
  The explorer and hub use dark panels with paper borders.
- **Buttons:** filled ink buttons for the main action, paper buttons with ink
  borders for the second action, and a danger style for cancel actions.
- **Notices:** a line with the live step, then a success or error box with a
  link to the transaction.
- **Limits note:** a short line on the hub about what the game can and cannot
  prove.

## Art and backdrop files in use now

| File | Shows | Used on |
| --- | --- | --- |
| `web/public/art/start.jpg` | Astronaut walking to a tunnel and black hole | Start screen, full screen |
| `web/public/art/boss.jpg` | Pixel spaceship bridge with alien crew and a window to space | Boss fight page, faint backdrop |
| `web/public/art/terminal.jpg` | Pixel space station corridor | Market page, faint backdrop |
| `web/public/art/game-over.jpg` | Pixel "GAME OVER" with a small ghost and a Play label | Boss fight lose box |
| `web/public/art/planet.jpg` | Dotted planet with clouds on black | Command hub, faint backdrop |
| `web/public/art/pilot.jpg` | Pixel astronaut helmet portrait | Pilot card on the hub |

## Art ideas that are still open

These pieces are drawn with shapes or simple styles today. They are good
places for new black-and-white art.

- Four planet icons that read at a glance: Warden planet, rune planet, vault
  planet, trade station planet, and marks for the two upcoming worlds.
- The player's ship and the Realm Warden boss ship.
- Shot styles for light, heavy and special, and their hit sparks.
- Rune tiles for Rune Sum: a set of clear white glyphs on black.
- An artifact card look: a relic badge, a frame, a tag for earned or bought.
- Small icons for hull, points, recoil, XLM and level.
- A market stall or trade table scene to replace the corridor if wanted.
- A collection vault interior for the Collection page.
- An item page header art that changes with the quest.
- Simple 1-bit patterns for the six worlds on the map.

## Wording in the game

- Titles are short and bold: The Realm Warden, Rune Sum, Vault of Relics,
  Trade Station, Command hub.
- Buttons say what happens: Play, Play now, Connect wallet, Claim item, List
  item, Buy for X XLM, Cancel listing, Transfer item, Try again.
- The game never says a win is real before the network confirms it.
- The limits are always shown in plain words: a proven win does not prove a
  human played, extra wallets can claim extra items, contracts are unaudited
  and on testnet only, and all names and art are original.
