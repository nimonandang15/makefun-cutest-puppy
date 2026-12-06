# Strategy note — Cutest Puppy

## Goal

Win the pairwise "aww at first glance" vote. The judge weighs, in order:
cuteness at first glance, craft, originality, fit to theme. So the image
must read as an irresistibly cute puppy in the first half-second, then
reward a longer look with detail.

## Approach

- **One unmistakable subject, dead centre, huge in frame.** A
  front-facing cartoon puppy fills most of the 1024×1024 canvas — no
  scenery competing for attention, no text, nothing to explain.
- **Cuteness levers, all at once:** oversized glossy eyes with big white
  highlights and lashes, a tan patch over one eye, floppy brown ears,
  pink blush, tiny pink tongue, whiskers, a forehead tuft, and a red
  bandana. Small paws with toe lines and pink pads sit at the bottom.
- **Warm, high-key scene.** Peach-to-cream sky, smiling sun, fluffy
  clouds, green meadow, butterflies, floating hearts and sparkles —
  everything says sunny, safe, happy. A pink gingham picnic blanket and
  a bone toy ground the puppy in a little story.
- **Craft:** every shape is drawn with code in a single TypeScript file
  (custom rasterizer: circles, ellipses, polygons, rounded rects, bezier
  strokes, alpha compositing, 2× supersampling with box-filter
  downsampling) plus a hand-rolled PNG encoder on Node's stdlib zlib.
  The render is fully deterministic — two runs are byte-identical.
  Output is a valid 1024×1024 PNG (~40 KB, well under the 1 MiB gate).

## Risks

- A flat cartoon style could lose to a more detailed/rich image; the
  meadow, blanket, sun, clouds, butterflies, hearts and bone add the
  density and colour the craft criterion rewards without crowding the
  puppy.
- The judge compares pairs, so first-glance charm matters more than
  novelty: the design deliberately uses the most universally cute
  puppy cues (big eyes, floppy ears, blush) rather than an exotic
  concept.
