# Kitty Catwalk

Dress up fabulous cats to fit a silly theme, then send them strutting down the runway, mismatched shoes and all. It's cozy and
creative: the fun is in choosing, showing off, and laughing at the results.

There are two modes, picked in the lobby (the `mode` option in `src/manifest.ts`):

- **Mystery Makeover** (the default), for 1 to 8: everyone is on one team, and each player dresses different parts of the same cat
  without seeing what the others pick. Alone, you dress the whole cat.
- **Style Contest,** for 3 to 8: everyone dresses their own cat, and the players vote for the best one. With fewer than 3 in the lobby, Play is off
  and says why.

The plan is issue #496, built in three stages: Mystery Makeover (#497), Style Contest (#498), and the last seven themes, silly titles, music and
sounds (#499). All three are here.

There are **no bots** in either mode. In the game browser it's tagged Party and Quick.

**Beta only for now:** the manifest sets `testOnly: true`, so the game browser hides it and the server won't start it unless
test tools are on (see the README).

Its version is in `package.json`, read by `src/manifest.ts`.

## Mystery Makeover

A game of either mode is **5 rounds**, each with a theme, out of 10. No theme comes up twice in a game.

| Phase | How long | What happens |
|---|---|---|
| `theme` | 4.5 s (7.5 s before the first round) | A card shows the theme, the clue and which parts are yours. The cat waits on the runway, with a question mark in their color on each part a teammate has. |
| `dress` | 20 s, and 5 s more for each part you have beyond your first | Everyone picks, blind. It ends early once everyone is done. |
| `walk` | 6 s | The finished cat struts out (4.2 s), then twirls and poses. |
| `reveal` | 14 s | The secret outfit walks up beside it, and the eight parts are counted one by one, each with who dressed it, both items and its points. |
| `over` | 18 s | The team's stars, whether they earned a win, its total, each round's points and the silly titles. Then everyone goes back to the lobby. |

Everyone still here at the end finishes together, and the stars say how well it went. **3 stars or more earns a win:** everyone still here gets a 👑
beside their name in the lobby. With 1 or 2 stars nobody does. It's the same alone. Once the stars have lit up, a line under them says which it was:
"👑 That earns a win!" or "Nice try! 3 stars earns a 👑 win." On a phone with silly titles to show, that line takes the place of the one at the bottom
("Can you beat it next time?"), so everything fits.

Back in the lobby, the message gives the stars, whether or not they earned a win: "Sam and Alex got 2 out of 5 stars in Kitty Catwalk!"

### The eight parts

| Part | What goes on it |
|---|---|
| Head | A hat, sometimes with something for the face |
| Top | A shirt, vest or jacket |
| Pants | Pants or shorts |
| Tail | A tail decoration |
| Front left, front right, back left and back right paw | A shoe each. The cat stands on its back legs, so it wears shoes on its hands too. |

Left and right are as you see them on screen.

### Who dresses what

- **All eight parts are always covered,** and everyone has at least one. With 8 players that's one each.
- **Parts move round every round.** Nobody keeps a part from the round before, except where it can't be helped with 2 or 3
  players. How many each player has changes too (with 8 it's always one).
- **It's fair:** nobody has more than two parts more than anyone else in a round, and it evens out over the game.
- The server makes 300 random deals each round and uses the best one by those rules (`assignParts` in `deal.ts`).

### Picking

- **Six items for each part, shuffled:** 3 that fit the theme and 3 that clearly don't. All four paws have the same six.
- **You can change your mind** until you press Done!, which works once all your parts have something on. You see your own picks
  on the cat as you try them.
- **Picks are blind.** Teammates only see that you're done (a ✔ by your name).
- **When your time runs out,** whatever you've tried on counts, and the game picks a random one of the six for the rest. Those
  show as "🎲 Random" in the reveal. They score like any other pick. Players with fewer parts run out of time first.

### The secret outfit and its clue

- **The server picks an outfit that fits the theme,** out of the items on offer.
- **Shoes are usually a matching set.** One time in four they're odd on purpose, with two kinds: the front pair and the back pair
  differ, left and right differ, or just one is the odd one out.
- **One short clue goes to the whole team.** With odd shoes it always says which way they're odd ("Front and back shoes don't
  match!"). Otherwise it's one of these, chosen at random by kind:

  | Kind | Example | What it means |
  |---|---|---|
  | none | "Nothing blue!", "No stripes today!" | No part has any of it |
  | lots | "She's feeling sparkly today!", "She's in a pink mood!" | At least 4 of the 8 parts have it |
  | paws | "Gold on every paw!" | All four shoes have it |
  | part | "Something green on her head!" | That part has it |
  | match | "All four shoes match today!" | Only used when no other clue would help |

- **It's always true,** and always helps: a clue is only used if a team going along with it would match at least 0.45 more parts, on
  average, than one guessing among the items that fit (`worth` in `clues.ts`).
- **It's true of what you see, too.** A clue goes by the colors and looks listed for each item in `items.ts`, and the models can only
  be painted with those colors.

### Points and stars

Each part scores **3** for the exact item, **1** for a different one that fits the theme, and **0** for one that doesn't. That's up to 24 a
round and 120 a game.

| Stars | Share of all the points | Points |
|---|---|---|
| 5 | 72% | 87 or more |
| 4 | 60% | 72 to 86 |
| 3 | 48% | 58 to 71 |
| 2 | 35% | 42 to 57 |
| 1 | less | up to 41 |

These came from 800 simulated games of each: picking at random averages 33 points, picking anything that fits averages 67, and going along with the
clue as well averages 77. So knowing the theme is worth about 3 stars, using the clue 4, and 5 takes some luck.

A round of 12 points or more gets confetti and a happy dance, and so does the end of the game.

### Silly titles

At the end, like achievements. Tied players share a title, and one nobody earned is left out.

| Title | Who gets it |
|---|---|
| 🎯 Purrfect Taste | The highest accuracy |
| 🙀 Fashion Cat-astrophe | The lowest accuracy, unless everyone's level |
| ⚡ Quick Whiskers | The least time for each part they had. Not pressing Done! counts as all the time you had |
| 👟 Sole Mate | The highest accuracy with shoes |
| 💤 Cat Nap | The most random picks |
| 🛸 Ahead of Their Time | The most picks that didn't fit the theme |

- **Accuracy is the share of your own picks that matched** the secret outfit, so having more parts is no advantage.
- **Random picks don't count** toward anything but Cat Nap. Someone who never picked for themselves can't get any other title.
- **Only people still here** at the end get one, and alone there are none, as there's nobody to compare with.

### People leaving

What they'd tried on stays on, and the game picks for the rest of their parts. Nobody waits for them. From the next round the others
cover all eight parts. If they leave before the dressing starts, the parts are shared out again right away. Someone who loses
their connection and comes back carries on where the round is.

## Style Contest

| Phase | How long | What happens |
|---|---|---|
| `theme` | 4.5 s (7.5 s before the first round) | A card shows the theme. Your bare cat waits on the runway. |
| `dress` | 60 s | Everyone dresses their own cat. It ends early once everyone is done. |
| `runway` | 5.5 s for each cat | The house lights go down, and the cats strut out one at a time in a random order (3 s), then twirl and pose. Each is only "Cat 2 of 5". Your own says it's yours, just to you. |
| `vote` | 20 s | Everyone picks a favorite from the photos. |
| `results` | 10 s | The names go up with the votes, and the winner dances. If it's a tie, the tied cats take turns. |
| `over` | 18 s | Everyone's points and silly titles, and the winner. Then everyone goes back to the lobby. |

### Dressing your own cat

- **You dress all eight parts,** and can wear anything in the closet (`closet` in `items.ts`): every item there is, whether or not it fits the theme.
  They're always in the same order, and the game doesn't say which ones fit.
- **You can change anything** until you press Done!. Until everything's on, that button is **Next ▸** instead, which goes to your next empty part. Picking
  something doesn't move you on by itself like in Mystery Makeover, so you can try lots of things.
- **On a paw, the ring starts on the last shoe you chose,** so a matching set is quick with keys or a controller.
- **When time runs out** the cat goes on as it is, and any empty part gets a random item from the whole closet.

### Fur

The 🎨 tab, first in the row, has 7 colors (cream, ginger, gray, black, white, pink and blue) and 5 patterns (patches, plain, stripes, spots and tuxedo). They're in
`coats.ts`, and drawn by `groom` in `cat.ts`. A white cat's tuxedo is the other way round, in ginger.

**Every cat starts each round bare, in random fur.** If fur carried over, everyone would know whose cat was whose after the first round. In Mystery Makeover the
cat is always cream with patches.

### Voting and winning

- **One vote each,** and not for your own cat: it's grayed out and says "Yours". The server checks too.
- **You can change your vote** until the votes are in. Once everyone has voted there's 1.5 s left, to see it land or fix a slip. Not voting costs nothing.
- **Choosing a cat puts it on the stage,** to see it properly. With keys or a controller you can look at each one before voting.
- **Each vote is 1 point.** The most points after 5 rounds wins, and ties share the win.
- **Back in the lobby** the message says who won, "Sam won Kitty Catwalk!", or that they tied: "Sam and Alex tied at Kitty Catwalk!"
- **Names stay secret until the votes are in.** The dressing and voting screens only show who's done.

### Silly titles

**Everyone still here ends with one, all different** (`starTitles` in `titles.ts`). There are 16 for being the most something:

> ✨ Most Sparkles, 🎩 Bravest Hat (hats that don't fit the theme), 🌈 Walking Rainbow (most colors), 👟 Oddest Shoes, 🎯 Totally On Theme,
> 🛸 Ahead of Their Time (least on theme), 🎨 Fur Stylist (most fur changes), 🛍️ Tried on Everything (most changes of clothes), 🦓 Earned Their
> Stripes, 🐞 Spot On, 🌸 Pretty in Pink, 🏅 Good as Gold, 🐾 Perfectly Paired Paws (most matching sets), ⚡ Quick Whiskers, 💤 Cat Nap (most
> parts left to the game) and 💖 Showstopper (most votes in one round).

- **They're shared out so that as many players as possible get one they earned.** If two tie for one, it goes to whichever of them needs it for that.
- **Anyone who wasn't the most anything** gets a spare, such as The Cat's Whiskers or Catwalk Legend.
- They add up over the whole game, and only count what you chose yourself.

### People leaving

- **While dressing,** their cat goes with them, and nobody waits for them.
- **Once the show has started,** their cat stays in it until the end of the round, or its going would say whose it was. A vote they'd cast still counts.
- **They can't win.** With 2 players left it carries on. With only one left the game ends there, and they win.

## Themes and items

There are 152 items: 27 shoes, 30 pants, 31 tops, 33 tail decorations and 31 for the head. Each is tagged in `items.ts` with the themes it fits
and its colors, main one first. It also says whether it's `sparkly`, `stripy` or `spotty`.

| Theme | Shoes | Pants | Tops | Tail | Head |
|---|---|---|---|---|---|
| **Royal picnic** | Buckle shoes, strawberry shoes, picnic-blanket sneakers, crystal slippers | Picnic-blanket pants, velvet bloomers, frosted cake pants, royal stripes | Royal robe, ball-gown top, fancy vest, picnic-blanket shirt, pearl party top | Satin bow, picnic basket, cupcake, rose garland | Crown, garden-party hat, top hat and monocle, flower crown, gumdrop crown, ice tiara |
| **Space pirate** | Pirate boots, moon boots, rocket boots, alien slippers | Ragged pirate pants, astronaut pants, galaxy pants, robot pants, moon and star pants | Pirate coat, space suit, laser vest, deckhand shirt | Pirate flag, rocket, ringed planet, little flying saucer | Pirate hat and eyepatch, space helmet, alien antennae, star bandana and eyepatch |
| **Mermaid party** | Crystal slippers, flippers, seashell shoes, fish slippers | Mermaid-scale leggings, seaweed pants, bubble shorts, seashell shorts | Seashell top, mermaid-scale vest, coral jacket, pearl party top | Mermaid fin, starfish, jellyfish, big seashell | Snorkel and mask, seaweed wig, octopus hat, coral crown |
| **Rainy day detective** | Puddle boots, gumshoes, shoes with spats | Tweed pants, raindrop pants, pinstripe pants | Trench coat, raincoat, tweed jacket and tie | Magnifying glass, umbrella, little rain cloud | Top hat and monocle, deerstalker, fedora and mustache, rain hat |
| **Rock star** | Pirate boots, platform boots, lightning sneakers, studded boots | Galaxy pants, studded pants, flame pants, ripped jeans, lightning pants | Pirate coat, laser vest, studded jacket, guitar shirt, sequin jacket | Pirate flag, electric guitar, microphone, music note, lightning bolt | Star bandana and eyepatch, mohawk and shades, big headphones, star glasses |
| **Candy kingdom** | Strawberry shoes, gumdrop shoes, candy-cane boots | Frosted cake pants, candy-stripe pants, donut shorts | Gumdrop sweater, candy-cane shirt, gingerbread vest | Cupcake, giant lollipop, wrapped candy, donut, ice-cream cone | Lollipop headband, ice-cream hat, gumdrop crown |
| **Snow princess** | Crystal slippers, moon boots, fluffy snow boots, ice skates | Velvet bloomers, snowflake leggings, icicle shorts, fluffy snow pants | Royal robe, ball-gown top, pearl party top, snowflake cape, fluffy white coat | Satin bow, snowflake, little snowman, pair of mittens | Crown, ice tiara, fluffy earmuffs, bobble hat |
| **Wizard school** | Buckle shoes, curly-toed shoes, dragon slippers, winged boots | Galaxy pants, moon and star pants, dragon-scale pants, school uniform pants | Starry wizard robe, school sweater and scarf, potion vest | Broomstick, spell book, bubbling potion | Wizard hat, owl friend, scholar’s cap and glasses |
| **Beach vacation** | Flippers, seashell shoes, fish slippers, flip-flops, sandals | Bubble shorts, seashell shorts, palm-tree shorts, swimming-ring trunks | Seashell top, coral jacket, tropical shirt, life vest | Starfish, big seashell, beach ball, ice-cream cone, bucket and spade | Garden-party hat, flower crown, snorkel and mask, star glasses, ice-cream hat, palm-tree hat |
| **Superhero** | Rocket boots, lightning sneakers, hero boots, winged boots | Flame pants, hero tights, lightning pants | Laser vest, hero suit and cape, lightning suit, paw-power suit | Lightning bolt, hero shield, Pow! burst | Hero mask, hero cowl, winged helmet |

Plenty of items fit two or three themes, such as the crown (royal picnic and snow princess) and the snorkel (mermaid party and beach vacation). **An item that could pass for a theme must be tagged with it,** or it could come up as one that
"clearly doesn't fit".

**To add an item:** add it to `ITEMS` with its themes, colors and looks, then build its model in `itemModels.ts` or `themeModels.ts` using only those colors.
The tests check that every item has a model, that it uses every color listed, and that each theme has at least 3 that fit and 3 that don't for every part.
**To add a theme:** add it to `THEMES` and `THEME_NAMES`, then look through every item for ones that fit it.

## Controls

Everything is a button with a picture on it, so choosing needs no reading. `docs/CONTROLS.md` has the table.

- **Touch or mouse:** tap a picture to try it on, a part to go to it, and Done!.
- **Keyboard:** arrows or WASD move a blue ring round the buttons, Enter or Space presses, and Q and E change part.
- **Controller:** the d-pad or left stick moves the ring (a push of at least half way), ✕ (A) presses, and L1 (LB) and R1 (RB) change part. Held, a direction
  repeats after 0.4 s, then every 0.13 s.
- **Moving on (Mystery Makeover):** 0.5 s after your first pick for a part, your next empty part comes up by itself, or the ring goes to Done! if they're all
  dressed. Changing a pick doesn't move you on.
- **Next ▸ and 🎨 (Style Contest):** see "Dressing your own cat" and "Fur" above.
- **Voting (Style Contest):** tap a cat's photo, or move the ring to it and press.
- **Enter and Space** go to the browser's own focused button if there is one, such as Mute. Clicking in the game doesn't take the focus.
- M and T are left alone, for voice chat.

## Sounds

All made from simple waves in the browser, so there are no sound files. There's nothing you have to hear to play.

- **The runway beat** (`music.ts`) is one eight-bar tune of our own with a swing to it, played three ways: quietly at 104 beats a minute with a
  walking bass while dressing, voting and counting, with the whole band at 126 for the runway, and with a higher part on top for good news and the end. While
  dressing, the tune sits out every other time round so it doesn't get tiring.
- **On the runway:** a meow as each cat sets off, camera clicks, and the crowd goes "ooooh" when it stops to pose. In a Style Contest each cat's
  voice goes by its place in the show, so it doesn't give away whose it is.
- **While dressing:** a pop for trying something on, a tap for changing part, a chime and a meow for Done!, and ticks for your last 5 seconds.
- **The counting:** three notes for an exact match, one for something that fits and a low one for neither. Then clapping, or a droopy little tune under 12 points.
- **The rest:** a flourish for the round's card, a thump as the lights go down between cats, a blip for a vote, a rising note for each star, and clapping and
  meows for a round's winner and the end.

## What it looks like

- **The cat** is drawn with three.js from simple shapes: big head, small body, on its back legs, with its tail out to one side so
  you can see what's on it. It breathes, blinks and twitches an ear. Its walk bounces once a beat, in time with the music: it squashes as it lands,
  stretches as it springs up, sways its hips and flops its ears.
- **The stage** is a pink runway with a gold edge and flashing bulbs, curtains, two spotlights and a crowd of cats who jump about more for a
  better score.
- **Camera flashes** go off in the crowd while a cat is on the runway and at the end, each with a click. They're small, and at least 0.35 s apart.
- **Confetti** in pinks, purples and gold falls for a good round, a round's winner and the end of the game, where it falls again every 5 s.
- **With the browser's "reduce motion" setting** there's no confetti and no flashes.
- **On a phone held upright** the cat is at the top and the pictures below. On a wide screen, including a phone on its side, the
  pictures are down the right. The camera fits the cat into whatever space is left, and leans toward the part you're dressing, which has a gold ring.
- **Little cat icons** light up the parts someone has, so nobody has to read which paw is which.
- **Names** have a 🗣️ by them while that player is talking in voice chat.

## Tuning

| What | Value | Where |
|---|---|---|
| Rounds, phase times, time to dress | see the tables above | `tuning.ts` |
| Late picks still counted after time's up | 0.4 s | `DRESS_GRACE_MS`, `tuning.ts` |
| Choices for each part | 3 that fit, 3 that don't | `tuning.ts` |
| Points | 3 exact, 1 fits | `tuning.ts` |
| Style Contest: dressing, each cat's walk, voting, results | 60 s, 5.5 s, 20 s, 10 s | `tuning.ts` |
| Style Contest: time left once everyone has voted | 1.5 s | `VOTES_IN_MS`, `tuning.ts` |
| Style Contest: fewest players | 3 | `manifest.ts` |
| Fur colors | 7, each with a color for its marks | `COAT_PAINT`, `coats.ts` |
| Odd shoes | 25% of rounds | `ODD_SHOES`, `tuning.ts` |
| What "lots" means in a clue | 4 of 8 parts | `LOTS`, `tuning.ts` |
| Stars | 35, 48, 60 and 72% | `STAR_SHARES`, `tuning.ts` |
| Stars that earn a win | 3 | `WIN_STARS`, `tuning.ts` |
| How much a clue must help | 0.45 parts | `WORTH`, `clues.ts` |
| Fairness of the deal | at most 2 parts apart, 300 tries | `deal.ts` |
| Moving on after a pick | 0.5 s | `NEXT_PART_MS`, `mystery.ts` |
| The walk and the counting | 4.2 s, then 0.75 s a part | `mystery.ts` |
| The music's speed, and the walk's | 104 beats a minute dressing, 126 on the runway | `DRESS_BPM` and `STRUT_BPM`, `tuning.ts` |
| Least time between camera flashes | 0.35 s | `FLASH_GAP_MS`, `tuning.ts` |
| Camera flashes, and how often confetti falls at the end | 1 to 2.6 a second, 5 s | `mystery.ts`, `contestScreen.ts` |
| Style Contest: the strut, and the lights between cats | 3 s, 0.28 s | `contestScreen.ts` |

## How it's built

| File | What it does |
|---|---|
| `parts.ts`, `items.ts` | The eight parts, the themes and every item's tags |
| `deal.ts`, `clues.ts` | Setting up a round: themes, who has what, the secret outfit, the choices and the clue |
| `match.ts` | Mystery Makeover's rules: phases, picks, deadlines, scoring, and what each player may see |
| `contest.ts` | The same for a Style Contest, with the votes |
| `titles.ts` | The silly titles, and who gets each one |
| `coats.ts` | Fur colors and patterns |
| `server.ts` | Starts the mode that was picked, checks what browsers send, wakes up at each deadline, and tells the lobby how it went |
| `shared.ts`, `tuning.ts` | The messages, the star rating and the numbers |
| `client.ts` | Opens the screens for the mode being played |
| `studio.ts` | What both modes' screens share: the stage, the camera, the names, the round's card, and when the music and the cameras play |
| `music.ts`, `sounds.ts` | The runway beat, and every other sound |
| `picker.ts`, `icons.ts`, `style.css` | The panel of pictures, which is the voting screen too |
| `mystery.ts` | Mystery Makeover's screens and the counting |
| `contestScreen.ts` | A Style Contest's screens |
| `focus.ts`, `controls.ts`, `gamepad.ts` | Moving round the buttons with keys or a controller |
| `cat.ts`, `shapes.ts`, `paint.ts` | The cat, and what it and the clothes are made of |
| `itemModels.ts`, `themeModels.ts`, `modelParts.ts` | The first three themes' clothes, the other seven's, and the plain shoes, shirts and so on they start from |
| `pictures.ts` | Photos of the items, the fur and whole cats for the buttons |
| `stage.ts` | The runway, crowd, lights and confetti |

- **Secrets stay on the server.** `view()` sends you only your own parts' choices and picks. The team's outfit is sent when the walk starts, and
  the secret outfit and the points when the reveal does. A test lists every key that's sent, so nothing new slips out unnoticed.
- **So is whose cat is whose.** In a Style Contest `view()` sends the cats in a random order with no names, and only tells you which is yours. `results`, with the names,
  is sent once the votes are in. Another test checks that, and lists every key.
- **The lobby's message goes by the mode,** not just the manifest's `coop`. The game finishes with `team: true` and the `stars` in Mystery Makeover,
  and `team: false` in a Style Contest (`GameResult` in `packages/game-sdk`). The stars come with their own list of who got them, as `winnerIds` is
  empty when the team didn't earn a win.
- **There's no game loop.** Nothing on the server moves between deadlines, so it sleeps with `ctx.after` until the next one, instead of ticking with
  `Pace`. The browser gets how long is left and runs its own clock and animations. Joining partway through a phase starts partway through its animation.
- **The pictures are photos** of the real models, taken in the browser on an invisible cat, one a frame while the first theme shows. So there are no image
  files, and a picture always matches what goes on the cat.
- **Only one cat is on the stage in a Style Contest.** It changes clothes while the lights are down, which is also when its photo is taken for the voting, so they aren't all taken at once.
- **Keeping it fast:** each item, the stage and each cat in the crowd is joined into one mesh per color, about 80 to 170 draw calls in all. Chromebooks and 2-core laptops start with fewer pixels, no edge smoothing
  and half the crowd. Any device that can't hold 38 frames a second gets fewer pixels, a step at a time.

## Known issues

- In a Style Contest there are about 30 things for each part, so the pictures scroll.
- Three of the items on offer always fit the theme. Where a theme only has three for a part, those are the ones you'll see.
- With 8 players a Style Contest's runway takes 44 s a round.
- With only 2 left in a Style Contest, they can only vote for each other.
- The clue has to be read. The rest works by pictures.
- With 2 or 3 players someone sometimes keeps a part from the round before.
