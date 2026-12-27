# Event pictures

An Event has two pictures. Both are uploaded in the Event form, under "Pictures and timeline tile". The numbers are in [eventTile.ts](../../functions/src/domain/eventTile.ts).

| | Tile | Banner |
| --- | --- | --- |
| Shown | In the Season timeline | Behind the next Event's panel, in the Event's panorama on the Events tab and at the top of the Event window |
| Proportions | 1:1, square | 16:9, wide |
| Best size | 1024 × 1024 pixels | 1920 × 1080 pixels |
| Smallest size | 1024 × 1024 | 1280 × 720 |
| File | PNG, JPEG or WebP, up to 20 MB | The same |

- The proportions may be off by up to 5 percent. The site then trims the edges evenly. Anything else is refused with the reason, and nothing is enlarged.
- The site stores a JPEG of at most 1024 or 1920 pixels in width, without transparency and without hidden data such as a prompt or a place.
- Without a banner the tile serves for both. Without a tile the timeline shows the icon.

## Composition

- **Tile.** It is 90 to 175 pixels wide on the page. One clear subject in the middle, inside the central 80 percent, with strong light against dark.
- **Banner.** The left half fades to dark brown behind the text, so the subject belongs in the right third. The Event window shows only a narrow strip from the middle of the height, so keep the subject at mid-height and nothing important at the top or bottom.
- **Both.** No text, numbers, logos or borders: the site adds title and frame. A concluded Event turns grey, so the picture should also read without colour.

## Prompts

Write the scene once and use it in both, so that the two pictures belong together.

> **Tile.** [Scene]. Late medieval setting, painterly realism like concept art of a historical strategy game, warm low light, deep browns and aged gold, muted colours. One clear subject in the centre, simple background, strong contrast. No text, no letters, no logo, no border. Square, 1:1, 1024 × 1024.

> **Banner.** [Scene]. The same setting, style and light as above. Wide landscape; the subject stands in the right third at mid-height, the left half is dark, calm and empty. Nothing important at the top or bottom edge. No text, no letters, no logo, no border. Wide, 16:9, 1920 × 1080.
