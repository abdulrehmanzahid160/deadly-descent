# The trailer and the posters

1. `node scripts/trailer/film.mjs film all` films the shots in `shots.mjs` from the real game (dev server on 5174, `FFMPEG` set to an ffmpeg program).
2. `node scripts/trailer/cards.mjs art cards` draws the posters, titles and captions. `art` holds the pictures `tall.png`, `wide.png` and `war.png`. `LINK=…` changes the web address.
3. `python scripts/trailer/music.py track.wav` makes the music and sounds from scratch (numpy, scipy).
4. `python scripts/trailer/cut.py 0/1 film cards art trailer.mp4` cuts the pictures; ffmpeg then adds `track.wav`.
