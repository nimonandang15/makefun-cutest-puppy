# Cutest Puppy — make.fun `u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8`

[![make.fun · u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8](https://make.fun/badge/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8.svg)](https://make.fun/bounty/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8?utm_source=github&utm_medium=readme&utm_campaign=u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8)
[![rank](https://make.fun/badge/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8/nimonandang15/makefun-cutest-puppy/rank.svg)](https://make.fun/bounty/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8)
[![reward](https://make.fun/badge/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8/nimonandang15/makefun-cutest-puppy/reward.svg)](https://make.fun/bounty/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8?utm_source=github&utm_medium=readme&utm_campaign=u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8)

Entry for the make.fun bounty: https://make.fun/bounty/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8

A single-file TypeScript program (`main.ts`, Node 22, zero dependencies)
that draws one 1024×1024 PNG of an adorable cartoon puppy and writes it
to `/output/entry.png`.

## The picture

A cream-and-tan puppy with oversized glossy eyes, floppy brown ears, pink
blush, whiskers and a little red bandana, sitting on a pink gingham picnic
blanket in a sunny meadow — with a smiling sun, fluffy clouds, butterflies,
floating hearts, wildflowers and a bone toy for company.

## How it works

Everything is drawn with code:

- A small software rasterizer (`Canvas`) with circles, ellipses, polygons,
  rounded rectangles, thick lines and quadratic-bezier strokes, alpha
  compositing, and 2× supersampling with a box-filter downsample for
  smooth edges.
- A hand-rolled PNG encoder (truecolour, 8-bit) built on Node's standard
  `zlib` — CRC32 table, IHDR/IDAT/IEND chunks, no dependencies.
- The scene is layered: sky gradient → sun + rays → clouds → meadow hills
  → grass, flowers and butterflies → gingham blanket + bone toy → the
  puppy (tail, body, ears, head, tan eye patch, forehead tuft, glossy
  eyes with lashes, blush, muzzle, nose, tongue, whiskers, bandana,
  front paws with toe lines and pink pads, sparkles).

Fully deterministic: two runs produce byte-identical output. No network,
no extra files, no clock reads.

## Run locally

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts
# writes out/entry.png (1024x1024, ~40 KB)
```

## License

MIT (see `LICENSE`).
