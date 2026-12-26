# Contributing

Issues and pull requests are welcome, in English or Spanish.

Before sending a pull request:

```sh
npm run format && npm run lint && npm test
```

Commit the rebuilt `dist/lumbre.html` too, because people download it directly.

## Add an effect

Effects live in [`src/effects/effects.js`](src/effects/effects.js). Each one draws a frame on a black canvas:

```js
EFFECTS.rayas = function (ctx, width, height, time, unit, color) {
  ctx.fillStyle = color;
  for (let x = (time * 60) % 80; x < width; x += 80) ctx.fillRect(x, 0, 30, height);
};
```

1. Add the function to `EFFECTS`. Use `unit` for sizes, so that it scales with the zone, and `pseudoRandom` instead of `Math.random`, so that each frame is repeatable.
2. Add its id to `EFFECT_KINDS` and its name to `KIND_NAMES` in [`src/layers/kinds.js`](src/layers/kinds.js).
3. If its color can change, add a default to `DEFAULT_EFFECT_COLOR`.
4. Add the English name to [`src/i18n/en.js`](src/i18n/en.js).

Avoid fast flashes over large areas: this is projected in dark rooms and can trigger seizures.

## Add or fix a translation

The Spanish text is the key and [`src/i18n/en.js`](src/i18n/en.js) has the English version. A test fails if a string has no translation. For a third language, add a file next to `en.js` and choose it in [`src/i18n/index.js`](src/i18n/index.js).

## Style

- Comments explain why, not what.
- No runtime dependencies, unless there is a very good reason.
- Call `recordUndo()` before every change the user makes.
