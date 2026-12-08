# Arpeggeddon

A chiptune generator for Windows and Linux. Pick a sound chip and a mood, press **Generate**, and it composes a new track, plays it through an emulation of that machine's sound hardware, and animates the screen in the style of that machine.

![Arpeggeddon playing an Amiga track](docs/screenshot.png)

## Download

Grab the latest build from [Releases](../../releases):

- **Windows:** unzip `Arpeggeddon-Windows-x64.zip` and run `Arpeggeddon.exe`. The build is unsigned, so SmartScreen may ask you to confirm.
- **Linux:** extract `Arpeggeddon-Linux-x64.tar.xz` and run `./run.sh`.

Everything runs offline.

## What it does

- **8 systems**, each with its own sound engine: C64 (SID), NES (2A03), Game Boy, Amiga (Paula), SNES (SPC700), Mega Drive (YM2612 FM), ZX Spectrum (AY-3-8910) and PC Engine (HuC6280).
- **12 temperatures:** chill, downtempo, happy, sad, euphoric, tense, speedy, upbeat, dreamy, heroic, spooky and boss fight. Each sets tempo, scale, chord progressions, rhythm and how the melody moves.
- **Seeds:** every track has a seed. The same seed and settings always give the same track.
- **Random and Auto:** let it pick the system and temperature for every new track and keep going when the playlist runs out.
- **Advanced:** a Cohesive-to-Varied slider, plus limits on tempo, length, time signature, scale, key, melody styles, swing, drums, intro, ending and key changes.
- **Screen:** 27 animated scenes drawn at each machine's native resolution and colour depth, in time with the music, with a tracker view of every voice. The scene changes as the song changes section.
- **1280×720 window**, ready to drop into a stream layout. F11 for full screen.
- **Save WAV** exports the current track.

![Some of the scenes](docs/scenes.png)

## Keys

| Key | Action |
|---|---|
| G | Generate |
| Space | Play / pause |
| Z X C V B | Previous, play, pause, stop, next |
| ← → | Seek 5 seconds |
| ↑ ↓ | Volume |
| N | Next scene |
| F11 | Full screen |

## Building from source

Requires Node.js 18 or later.

```sh
npm install
npm start          # build and run
npm test           # render every system × temperature and check the output
npm run package    # Windows and Linux builds into build/
```

The app is one self-contained HTML page (`dist/index.html`) inside a small Electron shell (`shell/`). Sources are in `src/`:

| File | Contents |
|---|---|
| `1-compose.js` | The composer: harmony, form, melody, bass and drums |
| `2-chips.js` | How each system arranges the song for its voices and instruments |
| `3-render.js` | The renderer, frame by frame like a real sound driver |
| `3v-viewer.js`, `3w-scenes.js`, `3x-games.js` | The Screen's scenes and transitions |
| `4-ui.js`, `index.html`, `style.css` | The player interface |

## License

[MIT](LICENSE). The bundled Departure Mono font is by Helena Zhang and is licensed under the SIL Open Font License 1.1.
