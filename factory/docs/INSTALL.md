# Installing, updating, removing

For whoever publishes it. The person only sees one line to paste.

## What a person pastes

| System | Line |
| --- | --- |
| Mac, Linux | `curl -fsSL <address>/install.sh \| sh` |
| Windows 10 and 11 | `powershell -ExecutionPolicy ByPass -c "irm <address>/install.ps1 \| iex"` |

Pasting it again repairs, updates, or goes on after a cut. Nothing asks for an administrator password.

Say this next to the Mac line: *"If this Mac says 'Possible malware, Paste blocked', it is the warning it gives for any pasted line. You can read [what the line does](install.sh) first, and then choose Paste Anyway."* Do not promise that there are no warnings.

## Where things go

| Place | What | Removed with the program |
| --- | --- | --- |
| `~/.explainkit` | the program, Node and ffmpeg if they were missing, the drawing browser, the voice | yes, only what the installer made |
| `~/ExplainKit/videos` | the person's videos | never |
| `~/ExplainKit/settings.json` | settings, and the key if there is one. Only its owner can read it | yes |
| Desktop and Start menu, `~/Applications`, or the Linux menu | the icon | yes |

To remove it: `sh ~/.explainkit/uninstall.sh` on Mac and Linux, "Remove ExplainKit" in the Start menu on Windows.

## Making a version

1. Write the new version on top of `CHANGES.md`: `## 0.2.0 - 2027-01-15`, and one plain sentence per line. People read those sentences before updating.
2. `node install/make-release.mjs --kit <explainkit folder> --out <folder> --address https://your.address/explainkit`
3. Upload the folder, `latest.json` last. Keep the old files there.

The address is written inside `install.sh`, `install.ps1` and the `README.md` of that folder at that moment: publish that README, not the one here, which only says `@ADDRESS@`. For a test it can be a folder of your computer, and `EXPLAINKIT_SOURCE` changes it without making a version again. The command stops if a file holds your user name or your home folder.

## How an update goes

1. The page asks for `latest.json` and shows what changed.
2. The new version is downloaded, its checksum compared, and put in its own folder. The one in use is not touched.
3. It is started once apart, on another port and with an empty home. If it does not answer, nothing changes.
4. It is chosen, and the launcher starts it for real. If it does not answer, or dies within four seconds, the launcher goes back to the version before and gives back the settings as they were.

The files inside `videos/` are not copied before an update. A version that changes how they are written must be able to read the old ones, and must not break them for the version before.

## What decides that a download is good

- Node, and ffmpeg for Mac and for Windows on Intel or AMD: a checksum written in the installer.
- ffmpeg for Linux and for Windows on ARM: the checksum its makers publish that day.
- npm packages: the checksums of the lock files. No package runs a script while it is installed.
- The voice: a checksum written in `app/voice.mjs`.
- ExplainKit itself: the checksum in `latest.json`. It protects from a damaged download. Whoever can change your page can change both, so protect the account that publishes it. There is no signature yet.
- The drawing browser: Playwright's own installer, over https, with no checksum of ours.

## For tests

`EXPLAINKIT_MIRROR=<folder or address>` is looked at first for the big files of others (checksums still decide). `EXPLAINKIT_PORT`, `EXPLAINKIT_NO_BROWSER`, `EXPLAINKIT_DIR` and `EXPLAINKIT_HOME` move things out of the way. `test/journey.test.mjs` is the whole life of an installation; its first lines say how to run it. `.github-workflow-windows.yml.txt` is the job for real Windows machines, not run yet.
