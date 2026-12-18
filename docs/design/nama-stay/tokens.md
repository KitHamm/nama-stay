# Design tokens

Every value used by the screens extracted from `docs/design/source/nama-stay.html`, most used first.

Raw material, not the project's tokens: the spec writer maps them onto the `@theme` tokens in `globals.css`,
merging near-duplicates (greys a shade apart, map colours used once) into a few named roles. A project's first
designed feature sets the tokens up.

## Colours

| Colour | Uses |
| --- | --- |
| `#FFF` | 4 |
| `#24527A` | 3 |
| `#2C6445` | 3 |
| `#3B4A42` | 3 |
| `#3E5C4C` | 3 |
| `#56635B` | 3 |
| `#6E4A00` | 3 |
| `#8F4A33` | 3 |
| `#A03526` | 3 |
| `#DCE8F2` | 3 |
| `#DCEBDD` | 3 |
| `#DDE7DD` | 3 |
| `#EFE9DD` | 3 |
| `#F1DDD2` | 3 |
| `#F6DCD6` | 3 |
| `#F7F3EC` | 3 |
| `#F8E8C4` | 3 |
| `#222B26` | 2 |
| `#2B5D8E` | 2 |
| `#324B3E` | 2 |
| `#857F6D` | 2 |
| `#872B1E` | 2 |
| `#D9E1D8` | 2 |
| `#DDD5C5` | 2 |
| `#FBF8F2` | 2 |
| `#FFFEFB` | 2 |
| `#243A2E` | 1 |
| `#7A2217` | 1 |
| `#7A3E2A` | 1 |
| `#CFD9CF` | 1 |
| `#DFE8DB` | 1 |
| `#E4DFD0` | 1 |
| `#E9DFCC` | 1 |
| `#E9EFE8` | 1 |
| `#F3ECDD` | 1 |
| `#F5F0E6` | 1 |

## Colours with transparency

Usually a solid colour above at a lower opacity.

| Colour | Uses |
| --- | --- |
| `rgb(344338/0.04)` | 2 |
| `rgb(344338/0.05)` | 2 |
| `rgb(344338/0.06)` | 2 |
| `rgb(344338/0.08)` | 2 |
| `rgb(344338/0.09)` | 2 |
| `rgb(344338/0.18)` | 2 |
| `rgb(247243236/.22)` | 1 |
| `rgb(344338/.45)` | 1 |
| `rgb(629276/.12)` | 1 |

## Fonts

| Font family | Uses |
| --- | --- |
| `var(--font-sans)` | 13 |
| `var(--font-display)` | 9 |
| `ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
code{font-size:.9em` | 1 |
| `var(--font-${f === 'display' ? 'display' : 'sans'})` | 1 |

## Font sizes

| Size | Uses |
| --- | --- |
| `.8125rem` | 1 |
| `.9em` | 1 |

## Font weights

| Weight | Uses |
| --- | --- |
| `600` | 21 |
| `500` | 10 |
| `700` | 9 |
| `400` | 3 |
| `300` | 1 |

## Corner radii

| Radius | Uses |
| --- | --- |
| `9px` | 2 |
| `3px` | 1 |
| `999px` | 1 |
