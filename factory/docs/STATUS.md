# What works, and what is not proven

Version 0.1.0, December 28, 2026. This page says what was tried and what was not. If something fails for you, open an issue and say which computer you have.

## Tried on a real Linux laptop

An empty home folder, with no Node, no ffmpeg and no browser that the installer could see.

| What | How it was tried |
| --- | --- |
| The one-line install | `curl … \| sh` with the real downloads: under 45 seconds on a fast line. It takes 0.9 GB of disk, and the voice 0.2 GB more with the first video. |
| From the message to the video | In the installed copy, with the real voice, drawing and sound. 1080 x 1920, 30 pictures a second, -14.4 LUFS. |
| A cut in the middle | The program was killed while it worked and opened again: the video goes on, and answers already given are not asked for again. |
| Update with a video half made | It refuses while a video is being made. After *Stop*, it updated and the video went on. |
| The phone | A second browser with the code makes a video. *New code* throws it out. *Turn it off* closes the door. |
| Attacks | From another computer without the code, from another web page open in the same browser, and with a model that answers with scripts and commands. None of them got in and nothing was run. The tests are in `test/attack.test.mjs`. |

## Finished videos

- With a paid brain (Codex): two, in 38 and 67 minutes. They are 66 and 75 seconds long and not good enough to post without work: the beginning is clear, and later the story is hard to follow.
- With a small local model (`llama3.1:8b`, without a graphics card): it wrote a story and did not reach a video.
- **With a free brain: none yet.** The free key from Google and copy and paste are written and tested with imitated answers. If you finish a video with one of them, tell us how it went.

## Windows, Mac and Linux

The installer is tried on the machines of GitHub every time it changes (`.github/workflows/install.yml`): install in an empty home, cut it in the middle, install again, open it, update it, hear the voice, and remove it.

| Computer | Install, cut, update, remove | The voice speaks |
| --- | --- | --- |
| Windows Server 2025, PowerShell 5.1 and 7, with and without Node | works | works |
| Windows 11 on ARM | works | works |
| Ubuntu | works | works |
| Mac with Intel | works | not proven: the voice library crashed on its way out, it was repaired, and that machine has not answered yet |
| Mac with Apple Silicon | works (also on a real MacBook Air) | works |

The last runs are in the [Actions](https://github.com/itzjk/explainkit/actions) tab. A machine of GitHub is not the computer of a person: the icon, the warnings of the system and the look of the page were not seen on Windows.

## Not tried

- A real phone: the camera, the *Share* button and the icon on the home screen. Neither were Safari and Firefox.
- Which is the smallest computer that works.

## Good to know

- Google says its free key is for people of 18 or more, outside the European Economic Area, Switzerland and the United Kingdom, for professional or business purposes and "not for consumer use" ([terms](https://aistudio.google.com/docs/terms)). The page asks you about the three. If one is not true for you, use copy and paste or a model on your computer.
- The download has a checksum and no signature. Whoever could change the download page could change both.
- The connection between the phone and the computer is plain http inside your home. Turn it off on a Wi-Fi you do not trust.
- The agents check their facts and can be wrong. Read the list before you post, and mark the video as made with AI where the platform asks for it.
