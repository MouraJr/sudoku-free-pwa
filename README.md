# Sudoku Free PWA

An offline-playable Sudoku game that installs to your phone's home screen as a PWA.

## Features

- 5 difficulty levels: Very Easy, Easy, Medium, Hard, Expert
- Generated puzzles with a guaranteed unique solution
- Pencil notes, undo, hints, mistake tracking, and a timer with pause
- Best-time tracking per difficulty
- Fully offline after first load (service worker precache)
- Installable on Android, iOS, and desktop

## Running locally

Any static file server works, e.g.:

```sh
python3 -m http.server 8080
```

Then open http://localhost:8080. The app is plain HTML/CSS/JS with no build step or external dependencies.

## Installing

- Android/desktop Chrome: use the Install button in the header or the browser's install prompt.
- iOS Safari: Share → Add to Home Screen.
