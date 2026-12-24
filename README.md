# Survival Game

A game of tag in a dark medieval city for 2 to 8 players, in development in Unreal Engine 5. Whoever is caught joins the hunt. The last one free wins.

**Open the page: https://a-nelas.github.io/survival-game/**

| Folder | What it holds |
|---|---|
| `models/` | Rogue, Mage and Berserk as `.glb` files, and the alley behind them |
| `models/masks/` | The nine masks. Their origin is the middle of the head, in metres |
| `film/` | The characters in the game, filmed in a test copy, 33 seconds, in two sizes |
| `city/` | Interactive map of the city, with a first-person walk through it |
| `sounds/` | Listening page and the sounds, as lossless FLAC |
| `ink.js` | The drawn look: flat light, printed dots, pen strokes, ink lines and misprinted colours |
| `vendor/` | three.js and the mesh decoder |
| `fonts/` | New Rocker and IM Fell English |

The characters are the game's own models, with a standing and a running animation made for this page. The models use meshopt compression, so a program that opens them has to support it. three.js does.

## Run it on your computer

The page has no build step, but it needs a web server:

```
python3 -m http.server
```

Then open http://localhost:8000.

## Credits

- Surfaces of the city in the film and the game pictures: [Poly Haven](https://polyhaven.com/) (CC0)
- Sounds: built from CC0 recordings, listed with their creators in [`sounds/credits.csv`](sounds/credits.csv)
- [three.js](https://threejs.org/) and [meshoptimizer](https://github.com/zeux/meshoptimizer) (MIT)
- Fonts: SIL Open Font License, texts in `fonts/`
