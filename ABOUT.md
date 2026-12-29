# About Stellar Realms

This file describes every page in the game and what it does. It is written
for design work, not for code. Use it to make new art, layouts and screen
ideas.

## The game in one minute

Stellar Realms is a small space game with a story.

You are a pilot in a black-and-white space world. You fly to worlds, play a
game on each one, and win. A real contract on the Stellar testnet checks your
win, then mints a collectible item for you. You can keep the item, trade it,
or buy items other players listed.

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
  hits. Nothing flashy.

## The pages, in the order a player sees them

### 1. Start screen

The first thing you see when you open the game.

- **What it does:** one big Play button takes you into the game. After that
  this page is gone. No link inside the game leads back to it.
- **Layout:** the art fills the whole screen. The Play button sits in the
  exact middle of the screen. The game title sits near the top. A one-line
  tagline sits under the title. A small line sits at the bottom.
- **Backdrop:** a huge round tunnel of ink lines. A small astronaut walks
  toward a black hole in the middle of it. This is the main key art.
- **Pieces:** game title "STELLAR REALMS", tagline "Win the fight. Prove it
  on chain. Own the relic.", big Play button with a play arrow, bottom line
  "Black-and-white space RPG · Stellar testnet".

### 2. Command hub (the galaxy map)

The home page after you press Play. The player comes back here from every
other page.

- **What it does:** it is the map of the game. Four planets open the four
  main places: boss fight, puzzle, collection and market. It also shows the
  pilot profile, level, XP bar, XLM balance and a mission log.
- **Layout:**
  - Top strip: pilot card (small astronaut portrait, pilot name, account
    type), level and XP bar, XLM currency box. If no account is connected, a
    row with two buttons: Play now and Connect wallet.
  - Left, big panel: galaxy map with a bright core star in the middle, thin
    orbit rings and four planets around it. Each planet has a small tag
    (Boss Fight, Puzzle World, Collection, Marketplace), a name, one line of
    text and a short status line.
  - Right panel: mission log. Four rows that match the four planets. Each row
    has a tag, a title, a line of text, a status line and a small arrow. Done
    missions get a filled dot and a "Complete" mark. A row of three small
    boxes at the bottom: 01 Play, 02 Verify, 03 Own.
- **Planets:**
  - The Realm Warden: striped planet with a ring. Boss fight.
  - Rune Sum: diagonally hatched planet. Puzzle.
  - Vault of Relics: lined planet with a ring. Collection.
  - Trade Station: vertical striped planet. Market.
- **Backdrop:** black starfield with the planet art faint in the back.
- **Pieces:** pilot portrait, four planets, core star, orbit rings, tags,
  status dots, arrows, XP bar, currency box, Play now and Connect wallet
  buttons, Explore galaxy button.

### 3. Boss fight: The Realm Warden

A real-time space duel. The main event of the game.

- **What the player does:** move the ship up and down to dodge shots, and
  shoot back. Three shot types:
  - Light: small, fast, 5 damage, 1 second cooldown.
  - Heavy: bigger, 15 damage, 3 second cooldown.
  - Special: huge, 50 damage, needs 30 points first. Light and heavy hits
    fill those points.
- **Goal:** break the warden's 350 hull before 120 seconds pass, and do not
  let your own 100 hull reach zero. Both ships fire at the same time.
- **Layout:**
  - Header: title, one line of rules, a badge that says if the fight counts
    for minting or is practice, and a Sound on / Sound off button.
  - Main stage: a wide battle view, 16:9.
    - Inside it: a dark space sky with stars, a huge planet curve at the
      bottom, a dashed lane line at the top and bottom.
    - Your ship on the left: white arrow shape with a white engine flame.
    - The warden on the right: dark hexagon with a bright eye, a white glow
      and three round rings turning around it.
    - Shots: white lines, glowing white balls.
    - Top bar in the stage: YOU hull bar, THE REALM WARDEN hull bar, POINTS
      counter, and a RECOIL bar in the middle.
    - Big white word banners: WARDEN DEFEATED and YOU FELL.
    - Floating damage numbers.
  - Under the stage: four stat boxes: Your hull, Warden hull, Points, Recoil.
  - Controls: Move up and Move down buttons, then three big shot buttons
    (Light, Heavy, Special) that show damage, points, cooldown and the key
    to press.
  - Win state: a result box with the fight time, a Claim item button, and
    Fight again. The claim shows live steps: preparing, waiting for your
    signature, submitting to testnet, confirmed. Then "Item #N minted for
    you." with links to the item, the collection and the transaction.
  - Lose state: a result box with the GAME OVER pixel art, a short tip and a
    Try again button.
  - Bottom: "Try to cheat" panel. It sends a losing move list to the real
    contract and shows the rejection message. It proves nobody can fake a
    win.
- **Backdrop:** the pixel spaceship bridge scene, faint behind the page.
- **Pieces:** player ship, warden, shots, engine flame, sparks, rings, hull
  bars, points bar, recoil bar, banners, game over art, bridge backdrop,
  stat boxes, shot buttons, sound button.

### 4. Rune Sum

A small puzzle. It shows that any game can use the same contract.

- **What the player does:** choose runes. Their values must add up to a
  target number.
- **Layout:** title, the same mint / practice badge as the boss fight, the
  target number, a row of rune tiles to tap, a running sum, and the claim or
  cheat panel under it.
- **Pieces:** rune tiles (each rune has a value), target display, sum
  display, the same claim box, the same "Try to cheat" panel.

### 5. Collection: Vault of Relics

Everything the player owns.

- **What it does:** lists items the player earned by winning, bought from
  another player, or got as a gift.
- **Layout:** title "My collection" with the short account name. A grid of
  item cards. Each card shows the item number, a badge "Earned by you" or
  "Bought or received", the quest name, who minted it, and two buttons:
  Open item and Open in market. Empty state shows a short line and links to
  the boss fight and the puzzle.
- **Pieces:** item cards, badges, item number, quest name, minted-by line,
  two buttons, empty state box.

### 6. Market: Trade Station

Where players buy and sell items.

- **What it does:**
  - Lists every item that is for sale. Each row shows the item number, the
    price in XLM, the short seller name and a Buy button. A Refresh button
    reloads the list.
  - Lets the owner load their own item and list it for a price in XLM,
    cancel the listing, or transfer the item to another account.
  - A seller sees "This is your listing." on their own row. A visitor who is
    not signed in sees "Connect a wallet to buy."
- **Buy step:** one transaction pays the seller and moves the item to the
  buyer. The buyer sees the live steps and a success line with the price and
  a transaction link.
- **Layout:** header with title and "Prices are in testnet XLM", the Items
  for sale panel, status and result boxes, then the item loader (type an
  item number), the item summary card (item number, quest, minted by, owner,
  price), and the owner panels: List for sale, Your listing, Buy this item,
  Transfer to another account.
- **Backdrop:** the pixel space station corridor art, faint behind the page.
- **Pieces:** sale rows, Buy button, price tag, status box, item card, list
  form, cancel button, transfer form, success and error boxes.

### 7. Item page

A public page for one item. No wallet needed to view it.

- **What it does:** shows everything about the item and proves the win again.
- **Layout:**
  - Title "Item #N" and a badge: Verified rules or Community rules.
  - Info card: quest name, rules contract, earner, owner, minted date,
    winning moves. Links open the Stellar explorer.
  - Replay card: for the boss fight, the rules replay the fight and show how
    long it took, your hull left, shot counts and hit counts, plus a list of
    steps. For the puzzle, the chosen runes, the sum and the target.
  - History card: the last 10 owners, oldest first, with small notes for the
    earner and the current owner.
  - Footer line with a link to open the item in the market.
- **Pieces:** item title, rule badge, info fields, replay list, history
  list, explorer links.

### 8. Galaxy explorer

A free-flight map. This is the demo "explore" page.

- **What it does:** fly a small ship through a dark galaxy with the keys or a
  touch pad. Fly near one of four stations to find it, then press Enter to
  open that page. Progress here is local only.
- **Layout:** full-screen star map, a HUD with ship status, a small minimap,
  a compass to the next goal, a pause screen, a discovery toast, and touch
  controls on a phone.
- **Pieces:** ship, station markers, star map, minimap, compass, toast card,
  pause card, touch pad.

## Shared pieces (on many pages)

- **Top bar (on every page except the start screen and the hub):** a
  "Command hub" back button on the left, and Play now / Connect wallet on
  the right, or the account name, XLM balance and Disconnect.
- **Footer:** "Testnet only. Contracts are unaudited. A proven win does not
  prove a human played."
- **Panels:** black boxes with thick white borders and a hard offset shadow.
- **Buttons:** white fill with black text for the main action. Black fill
  with a white border for the second action. A dashed border for the danger
  action.
- **Notices:** a box at the top of the action with the live step, then a
  success or error box with a link to the transaction.
- **Limits note:** a short line on the hub about what the game can and
  cannot prove.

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

- Four planet icons that read at a glance: warden planet, rune planet, vault
  planet, trade station planet.
- The player's ship and the Realm Warden boss ship.
- Shot styles for light, heavy and special, and their hit sparks.
- Rune tiles for Rune Sum: a set of clear white glyphs on black.
- An item card look: a relic badge, a frame, a tag for earned or bought.
- Small icons for hull, points, recoil, XLM and level.
- A market stall or trade table scene to replace the corridor if wanted.
- A collection vault interior for the Collection page.
- An item page header art that changes with the quest.
- Simple 1-bit patterns for the four planets on the map.

## Wording in the game (keep the same tone)

- Titles are short and bold: The Realm Warden, Rune Sum, Vault of Relics,
  Trade Station, Command hub.
- Buttons say what happens: Play, Play now, Connect wallet, Claim item, List
  item, Buy for X XLM, Cancel listing, Transfer item, Try again.
- The game never says a win is real before the network confirms it.
- The limits are always shown in plain words: a proven win does not prove a
  human played, extra wallets can claim extra items, contracts are
  unaudited and on testnet only, and all names and art are original.
