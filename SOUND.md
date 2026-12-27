# Sound

Open the game and select a mode to enable playback. If the browser ignores a controller gesture, press a key or tap the screen once. Audio stays on the device. No microphone or remote audio service is used during play.

## Recordings

OpenAI Sound generated the original instrumental score, room ambience, spoken calls, boot movements, breathing, padded impacts and steel sounds for this game. Two different catalog voices deliver the instructor's roll call and the volunteer's reply. The remaining effects layer those recordings with synthesized cloth friction, low impacts, metal resonances and wind.

| File under `public/sounds/` | Duration | Contents |
| --- | ---: | --- |
| `watch.mp3` | 69 s | Bowed strings, plucked bass and soft percussion |
| `gallery.mp3` | 25 s | Stereo crowd and distant bouts |
| `mat.mp3` | 35.852 s | 41 mono segments for speech and actions |

The files total 1,699,551 bytes. Both stereo loops crossfade into their openings. The [cue table](src/audio/clips.ts) gives the start and duration of each segment in milliseconds. Separate cuts cover four steps, four impacts, five breaths and two boot scrapes. Each cue selects a different take from the preceding one when possible. Voice lines keep their original speed.

## Playback

Create one [Sound](src/audio/index.ts) for the session. Call `unlock()` from input handlers. Set the scene before playing its first cue.

```ts
sound.setMix(0.86, 0.63, 0.94);
sound.setScene('gym');
sound.play('name', 0.17);
```

- `setMix(master, music, effects)` takes three gains from 0 to 1.
- `play(cue, pan, power)` takes a camera-relative pan from -1 to 1 and a strength from 0 to 1. Use `block` for unarmed contact and `parry` for metal.
- `setScene('quiet')` fades out the crowd, distant impacts and strings. Footwork, dialogue and close combat remain audible. The outdoor mix opens up the wind and score.
- `dispose()` releases the context and timers when the game closes. Rematches reuse the decoded sounds.

The [room model](src/audio/room.ts) adds four early reflections and a short stereo tail. A separate filtered channel places intermittent calls and impacts at other mats. Speech lowers the score and crowd. The effects bank starts loading at initialization. Playback and both stereo loops start after interaction. Touch browsers decode at 24 kHz and other browsers at 32 kHz when an offline decoder is available. A measured onset compensates for MP3 padding in WebKit. Hiding the page suspends the context.

## Checks

Check the files with FFmpeg from the project root.

```sh
for file in public/sounds/*.mp3; do
  ffprobe -v error -show_entries format=filename,duration:stream=sample_rate,channels "$file"
  ffmpeg -v error -i "$file" -f null -
done
```

The isolated audio checks exercised all 29 cue types, delayed loading, suspend and resume, mute and 20 rapid resets in Chrome, Firefox and WebKit using desktop and emulated touch profiles. Chrome also handled missing or damaged audio, disabled Web Audio and a missing offline decoder. A 30-second Chrome test mix with both calls, a takedown, the quiet transition and outdoor wind measured -22.4 LUFS integrated and -3.6 dB true peak at the gains above. Physical speaker and controller behavior was not measured.
