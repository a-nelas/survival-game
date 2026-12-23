# Survival Game

A game of tag in a dark medieval city, in development in Unreal Engine 5. Whoever is caught joins the hunt. The last one free wins.

**Open the page: https://a-nelas.github.io/survival-game/**

| Folder | What it holds |
|---|---|
| `models/` | Rogue, Mage and Berserk as `.glb` files, with a standing and a running animation |
| `city/` | Interactive map of the city, with a first-person walk through it |
| `sounds/` | Listening page and the sounds, as lossless FLAC |
| `vendor/` | three.js and the mesh decoder |
| `fonts/` | Pirata One and IM Fell English |

The models are lighter copies of the ones in the game: the same shapes, with 2K instead of 4K surfaces. They use meshopt compression and WebP pictures, so a program that opens them has to support both. three.js does.

## Run it on your computer

The page has no build step, but it needs a web server:

```
python3 -m http.server
```

Then open http://localhost:8000.

## Credits

- Character bodies: [MakeHuman](http://www.makehumancommunity.org/) (CC0)
- Surfaces: [Poly Haven](https://polyhaven.com/) (CC0)
- Sounds: built from CC0 recordings, listed with their creators in [`sounds/credits.csv`](sounds/credits.csv)
- [three.js](https://threejs.org/) and [meshoptimizer](https://github.com/zeux/meshoptimizer) (MIT)
- Fonts: SIL Open Font License, texts in `fonts/`
