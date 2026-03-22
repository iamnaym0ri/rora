---

*"Do the following, nothing else:*

*1. Read `src/main/main.css` and output the full CSS block contents for the two ranges: `(min-height: 1080px) and (max-height: 1199px)` and `(min-height: 1200px) and (max-height: 1400px)` so I can see them.*

*2. Update the outer `@media` width condition on ONLY those two blocks. Change the width gate from:*
```css
(min-width: 600px) and (max-width: 1399px) and (pointer: coarse)
```
*to:*
```css
(min-width: 810px) and (max-width: 1032px) and (pointer: coarse)
```
*Apply this to both the `pointer: coarse` and `hover: none` variants on those two blocks only. Leave R1, R2, R3 completely untouched.*

*3. Read `src/main/sections/OverviewSection.jsx` and output the full `TABLET_ORBIT_CONNECTORS_R4` and `TABLET_ORBIT_CONNECTORS_R5` arrays.*

*4. In `OverviewSection.jsx` update the height range detection `useEffect` — change the matchMedia query for ranges 4 and 5 to only fire within `min-width: 810px` and `max-width: 1032px` by adding those width conditions to the media query strings for those two entries only.*

*Do not rename anything, do not delete anything, do not touch any other range or file."*