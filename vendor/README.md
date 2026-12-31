# Vendored packages

## `smogon-calc-68de34c80.tgz`

`@smogon/calc`, the damage calculator, built from [smogon/damage-calc](https://github.com/smogon/damage-calc) (MIT, licence inside the archive).

- **Source:** the `calc/` folder at commit `1c8d037b818862259d3debbf4ac4ee363b9d8a7a`. The last change to its code is `68de34c80` (21 December 2026).
- **Why it is here:** the newest npm release, 0.12.0, has no Reg M-D. It lacks the new Pokémon, moves and items, and also the Champions maths of Choice Band, Choice Specs, Assault Vest and Transistor, so it would show wrong damage.
- **When to remove it:** when npm has a release with Reg M-D. Run `npm install @smogon/calc@<version>`, run `src/lib/analysis/__tests__/damage-calculator.test.ts`, then delete this folder.

To build it again: compile `calc/src` without `src/test` with **TypeScript 4.9.5**, the version that upstream uses, and without source maps. Version 5.9 hoists `exports.calculate`, and the calculator then calls itself without end. Pack `dist`, `LICENSE` and `package.json` with `npm pack`, and give the version the suffix `-dev.<commit>`.
