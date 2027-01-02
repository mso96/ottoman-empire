# Ottoman Empire

You are the Sultan, seated on the throne. Your GitHub projects, or your AI agents, are the court standing before you.
The courtiers speak **English or Turkish**, whichever you pick on the start screen.

**[Enter the palace](https://ottoman-empire-634b.terminum.cloud)** in your browser and write your GitHub name: your projects fill the hall, open issues come as petitions, and the forgotten ones wait for the Executioner. Nothing to install, no sign-in.

To rule your own AI agents (Claude Code or Orca) from the same throne, see [Play](#play).

![The throne room, with a made-up court](docs/throne-room.jpg)

**Off with his head!** A bad idea, or a job you no longer want, goes to the Executioner. Your chats and files are never deleted. His chamber is not for everyone: the guard at the door asks for a password. Without it the axe still falls, but behind a closed door.

## Your GitHub as an empire

Your palace has an address of its own, the page's address with your GitHub name behind it: `…terminum.cloud/your-name`. Send it to anyone; they enter your hall, and can open their own from there. Any person or company on GitHub works.

| On GitHub | In the palace |
| --- | --- |
| your projects, alive and asleep | what the Grand Vizier reports |
| commits that carry your name | gold, one piece each (of a company: the commits of its three brightest projects) |
| stars | the Astrologer's sky |
| a project left half done | the Architect asks whether to go on |
| an open issue | a petition, read out by the Scribe, with the link |
| projects, the longest untouched first | the Executioner's list. A head that rolls gives you a death warrant to share |

Your browser reads what is public from GitHub's own API. There is no key, no account and no server of ours in between, and nothing changes on GitHub: an answer stays in the palace, and so does a beheading. Forks are left out. GitHub answers about 60 questions an hour for one connection; when they are used up the start screen says so. Code: `src/realm.ts`, `src/bridge/githubCourt.ts`.

## Play

You need [Node](https://nodejs.org) 20 or later and [Claude Code](https://code.claude.com/docs/en/setup) 2.1.257 or later. Then:

```
npx https://github.com/mso96/ottoman-empire/releases/latest/download/ottoman-empire.tgz
```

Or from the source, to change it as you like:

```
git clone https://github.com/mso96/ottoman-empire
cd ottoman-empire
npm install
npm run palace
```

Checked on a Mac only so far; on Windows or Linux, tell us how it went in the issues.

It finds the agents on this computer, opens the palace in your browser and asks, once, for your language and for two optional keys: ElevenLabs (voices, free conversation) and OpenAI (the Grand Vizier's mind). Everything it keeps is in `~/.ottoman`, readable by you alone; the server answers only this computer.

**Claude Code** (2.1.257 or later): background agents (`claude --bg "task"`) and conversations closed in the last three days take orders, in their own conversation. An order for a busy agent waits until its turn is over, as long as the palace stays open. A session open in a terminal is only shown: type `/background` in it to hand it over. An agent that asks for a permission is answered with `claude attach <id>`; the palace never approves anything by itself. Code: `server/claudeSource.mjs` (Orca: `server/orcaSource.mjs`; a new kind of agent needs the same `list, read, send, wait, stop`).

**They come by themselves.** *Open the door* under *… > Agents and keys* adds a small MCP server named `empire` to your Claude Code (`claude mcp add-json --scope user`, and `mcp__empire` among the allowed tools in its settings). Agents started after that can call `ask_the_sultan`: the courtier steps before the throne at once, the agent waits, and it goes on in the same turn with your answer. `tell_the_sultan` brings news without waiting, once a minute at most. If the palace is closed, or nobody answers for 25 minutes, the agent asks in its chat instead. An agent without a courtier is spoken for by the Grand Vizier. *Close the door* takes both out again. Code: `server/mcp.mjs`, `server/connect.mjs`.

## Languages

On the first visit the start screen asks: **Türkçe** or **English**. From then on everyone speaks that language, and every card, paper, picture and clip is written in it. Change it any time under *… > Language*; `?lang=tr` or `?lang=en` in the address does the same.

| English | Türkçe | in the code |
| --- | --- | --- |
| Grand Vizier | Sadrazam | `sadrazam` |
| Scribe | Kâtip | `katip` |
| Treasurer | Defterdar | `defterdar` |
| Architect Sinan | Mimar Sinan | `mimar` |
| Astrologer | Müneccimbaşı | `muneccim` |
| Executioner | Cellat | `cellat` |
| Decree, Council, Petition | Ferman, Divan, Arz | `ferman`, `divan`, `petition` |

What your agents write themselves stays in the language they wrote it in.

Texts stand in the code as pairs, `t('Türkçe', 'English')` (`src/lang.ts`), and what the court says in set words is in `src/phrases.ts`. The server answers in the language asked for with `?lang=` (`server/tongues.mjs`).

## Developing

```
npm install
npm run dev        # with Orca: your chats; ?mock: a made-up court
npm run build      # typecheck + production build
npm pack           # the package: builds, then tools/slim.mjs packs dist/ (78 MB to 39); public/ is not touched
```

## Playing

- **Take the throne** on the start screen: you come down the hall between the bowing court, turn and sit. A click or any key skips the way; *Enter quietly* leaves the sound off. Loading the page again puts you straight back on the throne.
- Move the mouse to look around (the head turns within a seated range), scroll to lean in.
- Click anyone (or the light where they stand) to summon them: they walk to the foot of the throne, bow and give their report with subtitles and a voice. The card on the right has their report and a chat. **Esc** dismisses them.
- Someone who steps forward and bows has news. News also appears as small pills at the top; click one to summon that courtier.
- **Decree** (or **F**): write a decree, seal it with wax. The recipient bows and answers, and you get the decree as a parchment picture to share or post on X.
- **Council** (or **V**): drums, letterbox, each council member steps forward and speaks; then a summary with the decisions. **Record 30 s recap** films a vertical video of it.
- The **Scribe**, standing by the throne with his tablet, whispers an idea every few minutes: *So be it* seals it, *To the Executioner* plays the execution: "Off with his head!" Without the password of his chamber you see his door and hear the axe. With it the scene cuts to the chamber, where the idea kneels at the block, and its head rolls in slow motion. It is recorded as a vertical clip you can share, and the idea's warrant joins the others on his wall.
- **Mood** (Content, Festive, Melancholy, Wrathful) changes the maqam and pace of the oud, the light and the colour grade. *… > Send everyone out* empties the hall, the same place calls them back.
- Day and night follow your local clock. Sound is synthesized in the browser; the start screen asks whether you want it, and *… > Voices* leaves only the subtitles.

## Walking

Press **Stand up** to leave the throne. **WASD** or the arrow keys walk, **Shift** runs, drag to look. Seen from the throne, the door in the left-hand wall leads to **III. Ahmed's Library** (press **E** or click the door). The book on the stand there calls the Astrologer. **Take the throne** sits you back down; a council or an execution does it for you. The court comes along: two ahead at either hand, the rest beside and behind, through the doors as well; they go back to their places when you sit (`src/escort.ts`). The Executioner stays in his chamber.

The door in the right-hand wall, further down, leads to the **Treasury**: glass cases, open chests and drifts of coin. Click the open ledger on the desk for the Treasurer's report.

The iron door further down the left-hand wall leads to the **Executioner's chamber**. It is locked: the password is asked for once in each browser (`src/lock.ts`). He waits there; from the throne, clicking his door (or a news pill of his) calls him up to the hall.

To add another room: extend `Area` in `src/store.ts`, add its doors and walkable floor in `src/walk.ts`, build it in `src/scene/`, and switch to it in `Scene.tsx`.

The start screen is the hall itself (`src/ui/Title.tsx`, the camera and the way to the throne in `src/entrance.ts`). Until it is loaded, a still of the same view stands there, `public/title/{wide,tall}-{day,night}.webp`; take them again when the hall changes: `HELP=1 SIZE=2016x960 node tools/drive.mjs <folder> 'mock&time=21&quality=high&lang=en' wait:12000 'js:for(const e of document.querySelectorAll("#root>*:not(.stage)"))e.remove()' shot:wide-night` (upright: `SIZE=800x1600`).

URL switches: `?quality=low|high`, `?time=21` (any hour), `?muted`, `?nohelp` (no start screen), `?look=x,y` (aim the head, -1..1), `?demo=summon:mimar|divan|cellat|ferman:mimar|disperse` (plays a scene), `?nofx=ao,bloom,grain`, `?walk=x,z,yawDegrees` (start standing), `?area=library|treasury|cellat` (`cellat` only where the password is known), `?lang=tr|en`.

## The court

Six people, each a different age and build, made with Blender from MakeHuman bodies: see `tools/characters/README.md`. If a file is missing, that courtier is a pool of light on their rug and can still be clicked.

| File in `public/models/` | Who | Role |
| --- | --- | --- |
| `sadrazam.glb` | Grand Vizier, about 70 | Chief of Staff & Product |
| `katip.glb` | Scribe, 22 | Executive Assistant |
| `defterdar.glb` | Treasurer, 45, stout | Growth & Revenue |
| `mimar.glb` | Architect Sinan, late fifties | CTO & Bot Architect |
| `muneccim.glb` | Astrologer, past eighty | Research, Social & Marketing |
| `cellat.glb` | Executioner, early thirties | QA Lead |
| `guard1.glb`, `guard2.glb` | janissaries, two at each door of the hall | |
| `mahkum.glb` | the condemned in the execution scene (body and head are separate meshes) | |

You can also swap in your own GLB files. Models are scaled to about 1.78 m unless you set `scale`. Animation clips are matched by name: `idle`, `walk`, `talk`/`speak`, `bow`/`greet`, `kneel`/`sit`, `attack`/`swing`/`chop` for the Executioner, `writ`/`typ`/`work`. To name them yourself, add to that agent in `src/data/agents.ts`:

```ts
model: { url: '/models/sadrazam.glb', scale: 1, clips: { idle: 'Idle', walk: 'Walking', talk: 'Talking', bow: 'Bow' } }
```

Faces: morph targets named `jawOpen`, `mouthOpen` or `viseme_aa` (Ready Player Me, ARKit, VRoid style) move with the speech; `eyeBlinkLeft/Right` or `blink` blink. In development a small badge in the corner says so when one of the 6 models is missing.

## Ruling by voice, and petitions

- **The Grand Vizier thinks for himself** with `OPENAI_API_KEY` in `.env.local` (`server/vizier.mjs`): ask him what to do first, for an idea, or anything else, by voice or under *Speak*. Each question sends OpenAI your words and the agents' latest messages, shortened, passwords masked, `store: false`. He only advises; he cannot send orders.

- **Gold is what you spend.** One token is one piece of gold. `server/gold.mjs` adds up the counts in Claude's own transcripts (`~/.claude/projects`): input, output and cache writes, each answer once; text read again from the cache is left out, and so are Codex and Grok. Only numbers are read, and the sum is kept in `server/.gold.json` (not in git). New gold is thrown into the chest as the agents work, and with some ceremony when a job is finished. A chest holds 50 million. The coin in the top left shows the sum; "How is the treasury?" asks for it.
- **The welcome:** on entering, the Grand Vizier says what was finished meanwhile, who is at work and how many petitions wait.
- Ask in your own words: "So, what did you all do today?" gathers the council and each courtier tells their own work; "Architect, how is it going?" asks one; "Who is working?" is for the Grand Vizier. Name the work instead of the person ("How is the map app?") and whoever carries it comes and answers from what the agent last said; only if you then say yes is the agent itself asked. The rest is answered by the palace and never sent to an agent.
- **The Executioner's wall** (*…* > *The Executioner's wall*, or *Go to his wall* on his card; both behind the password): every open job hangs there as a paper. Click one that rests and it is executed at once: it leaves the palace and can be pardoned in his **Agents** list. A job at work is asked about once more before it is stopped.
- **The Executioner**: "Executioner, send the old site away", "Stop the Architect", *To the Executioner* on a card, or his **Agents** list (every open agent, also those without a courtier). He always asks first. *Stop* tells a working agent to stop at once (`orca agent send --now`) and then checks whether it did; Orca has no command that forces it. *Remove* sends the agent away from the palace (`away` in `server/court.json`) and *Pardon* brings it back. Chats and files are never deleted.
- **Free conversation**: press the microphone (or **M**) once and talk as with people; press again, say "that is all, you may go", or stay silent for two minutes to end it. Whoever it concerns answers, you may interrupt, and talk not meant for the palace is ignored. An order is put on paper and sent only after a clear *yes*: the page checks that itself (`agreed` in `src/orders.ts`), whatever the AI thinks.
- It runs on an ElevenLabs agent named "Saray" (Turkish) or "Saray (English)", made in your account on first use (`server/live.mjs`; the page side is `src/live.ts`). It costs roughly 450 credits a minute. While it is open, your speech and short accounts of what the agents are doing go to ElevenLabs and the AI model it runs (Claude), passwords masked; no voice is recorded and transcripts are kept for a day.
- When free conversation is not available, one sentence at a time still works. Press, speak, fall silent: "Architect, run the tests." The courtier comes, the order is on the paper, and it goes to their real agent only after a clear *yes* (or **Send it**). Say a correction and the paper changes; say *never mind* and it is dropped. No name: the one before the throne gets it, otherwise the Grand Vizier asks whom you mean.
- "Architect!" calls someone. "Call the council", "Everyone out", "Come back", "You may go" and "Next" move the court.
- **Petitions:** an agent that ended its turn on a question (up to 3 days ago) brings it before the throne. *Yes*, *no*, or answer in your own words. **Later** keeps it under the Petitions button. The answer is refused if the question was already answered in Orca.
- Whoever got an order or an answer here walks up by himself and reports when he is done.
- An agent stopped on a permission button cannot be answered from here: Orca's command line has no way to press it. The court tells you; click it in Orca.
- What you say goes to ElevenLabs to be written down (`/voice/hear`), only while the microphone is open. Understanding is plain rules in `src/orders.ts`; the flow is in `src/command.ts`. Needs `ELEVENLABS_API_KEY`.

## Voices and clips

- Put `ELEVENLABS_API_KEY=...` in `.env.local` and restart the dev server: everyone, the Sultan too, speaks with their own ElevenLabs voice. The key stays on the server (`server/voice.mjs`); change who sounds like whom in `VOICES` there.
- What is spoken goes to ElevenLabs as text, so with real agents that means their reports. Passwords and keys are masked first, long answers are cut at about 420 characters, and every line is kept in `server/.voices/` (gitignored) so repeating it costs nothing.
- Without a key, or if ElevenLabs does not answer, the browser's own speech engine takes over.
- Clips are 1080x1920, filmed from the 3D view with subtitles and a title burnt in, saved as MP4 where the browser can (Safari, recent Chrome) and WebM otherwise. They carry the music, the effects and the court's voices (not the browser's fallback voice: web pages cannot capture that).
- The picture of a decree is 1080x1350 PNG. *Share picture* opens the phone's share sheet (TikTok, X, Instagram...) where the browser allows it, otherwise it downloads.

## The palace on the web

`npm run demo` builds what stands at the address above: GitHub empires, and a made-up court for who writes no name. Its lines are recorded beforehand (`demo/voices`, made with `tools/record-demo.mjs`); it needs no server and no keys. A push to `main` puts it online (`Dockerfile`, `tools/site.conf`); its address is in `.env.demo`.

A first visit loads about 27 MB, on a phone 16, nearly all of it models and textures. The start screen offers the other way too: *Install with npx*, and this page on GitHub. So that many visitors cost nothing, `npm run files` puts those on Cloudflare Pages, where traffic is free, and writes their address into `.env.demo` (`npx wrangler login` once; `FILES_PROJECT` for another name). Run it again when `public/` or `demo/voices` change: until then the build says so and the page sends its own copies, as it does for a visitor who cannot reach Cloudflare. While working on it: `npx vite --mode demo`.

## Not built yet

Sign-in, private projects, and the leaderboard.

## Your Orca agents

`npm run dev` finds Orca by itself and serves the real court at `/court` (`server/orcaCourt.mjs`), on this computer only. Add `?mock` to the address for the made-up court.

- The Architect, the Astrologer, the Treasurer, the Scribe and the Executioner each carry one Orca chat; the Grand Vizier sums up all of them. More than five chats: he lists the rest. Who carries what is in `server/court.json` (made on first run, not in git); swap the ids there to change seats.
- Reports, status and conversations are read from Orca every 4 seconds while the palace is open. When a chat finishes or needs you, its courtier steps forward.
- **Speak** and **Decree** send your words to that chat as your own message, exactly as written, and the agent acts on them. A busy agent takes it after its current turn.
- Permission requests are answered in Orca, not here. Agents running in terminals are not shown.
- Passwords and keys are masked by pattern before they reach the palace. Clips still show what your agents say, so watch one before you share it.

`npm test` checks the bridge against a stand-in Orca.

## Connecting other agents

The palace only ever talks to a `CourtBridge` (`src/bridge/types.ts`). Put this in `.env.local` and it switches to your server:

```
VITE_COURT_API=http://localhost:8787
```

Your server needs these endpoints (JSON, shapes in `src/types.ts`). Every call carries `?lang=tr` or `?lang=en`: answer in that language if you can.

| Method | Path | Returns |
| --- | --- | --- |
| GET | `/agents` | `AgentSnapshot[]` (status, note, latest report, chat) |
| POST | `/agents/:id/messages` `{text}` | `ChatMessage`, the agent's reply |
| POST | `/fermans` `{to, text}` | `{id}`; the agent should start on it |
| POST | `/divan` | `DivanSummary` (who said what, decisions) |
| GET | `/gold` | `{tokens, today}`, optional |
| GET | `/subjects` | `Subject[]`, every agent for the Executioner |
| POST | `/subjects/:id` `{do: "stop" \| "remove" \| "pardon"}` | `{told}` |
| GET | `/ideas/next` | `Idea` from the Scribe, or 204 |
| POST | `/ideas/:id` `{verdict: "accept" \| "reject"}` | 204 |
| GET | `/petitions` | `Petition[]`, questions waiting for an answer |
| POST | `/petitions/:id` `{answer}` | `{id}`, or 409 when it is no longer open |
| GET | `/events` | server-sent events, each `data:` line is a `CourtEvent` |

Agent ids are the ones in `src/data/agents.ts` (`sadrazam`, `katip`, `mimar`, `defterdar`, `muneccim`, `cellat`). Push `status` events when an agent starts or finishes, `notice` events for news (the agent steps forward and bows), `execution` events when QA kills a bug, and `mention` events (`{author, text}`) for posts on X: the Astrologer brings them, the court bows for praise and the Executioner stirs at complaints.

## Code map

```
src/
  types.ts              every shape the palace shows
  bridge/               how the palace talks to agents (made up, GitHub projects, or HTTP + SSE)
  realm.ts              a GitHub page, read as an empire
  data/agents.ts        the court: title, role, place in the hall, voice, optional model
  data/hall.ts          hall size, throne eye height, where audiences and the block are
  lang.ts / phrases.ts  the language of the palace, what the court says in set words
  controller.ts         audiences, decrees, news, ideas, the Executioner, the council, mood, dispersing
  motion.ts             who stands where and walks where
  camera.ts             the Sultan's head: look limits, focus, cinematic shots
  voice.ts              speech and mouth movement
  escort.ts             the court walking with the Sultan
  lock.ts               the password at the Executioner's door
  record.ts / share.ts  vertical clips, the picture of a decree
  scene/                the hall, furnishings, light, courtiers, seated camera, effects
  ui/                   HUD, subtitles, audience card, whispers, news, modals
  audio/ambience.ts     Web Audio: fountain, birds, oud in four maqams, drums
```

## Credits

- Tile panels, carpets, the inscription band, the illuminated medallions and the tughra in `public/art/` are cropped from photographs of real works, released as public domain (CC0) by [The Metropolitan Museum of Art](https://www.metmuseum.org/about-the-met/policies-and-documents/open-access) (objects 447013, 447014, 447015, 447016, 447017, 447608, 451474, 453237, 452309, 451286, 451288, 449533) and the [Cleveland Museum of Art](https://www.clevelandart.org/open-access) (object 172571).
- Chandelier, porcelain vase and brass vase models in `public/props/`, the marble, plaster, velvet, wood and weave textures and the interior HDRI are CC0 from [Poly Haven](https://polyhaven.com).
- Painted plaster, coffers, gilding, window lattice and calligraphy are drawn in code (`src/scene/art.ts`, `textures.ts`); the calligraphy uses the Amiri font.
- Characters: MakeHuman base mesh, skins, eyes, teeth, brows and face shapes (CC0); robe cloth from public-domain Met Museum textiles (object ids in `tools/characters/setup.sh`).
- The Executioner's chamber: stone, cobble and rough wood textures from Poly Haven (CC0).
