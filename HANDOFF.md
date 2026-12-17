# Handoff: WashU PhD in Imaging Science redesign

**Assignment:** Optional extra credit. Redesign one WashU graduate program page using the real content. Mark anything unpublished as a placeholder. The page must work on phones and still read as WashU.
**Original page:** https://engineering.washu.edu/academics/programs/imaging-science/index.html
**Status:** Built and tested in a browser at desktop width and at a 375px phone width. Not deployed or committed yet.

## Run it
Plain static HTML, CSS and JS. There is no build step and no dependencies apart from Google Fonts.
```bash
cd washu-imaging-science && python3 -m http.server 5178
```
Then open http://localhost:5178.

## Files
- `index.html`: all the content. Sections: hero, breadcrumb, Overview with an at-a-glance facts table, What you'll study, Curriculum (light), Faculty and students, Funding (solid WashU red), Careers, How to apply (light), FAQ, final call to action, footer.
- `css/style.css`: the whole design. Breakpoints at 1080, 900 and 600px. Respects `prefers-reduced-motion`.
- `js/ascii.js`: the `AsciiRenderer` class plus the `drawCamera`, `drawLens` and `drawIris` scenes. Each frame draws a vector scene onto a small offscreen canvas with one pixel per character cell, reads the pixels back, and redraws them as coloured monospace glyphs. Also handles the cursor glitch and the "data" dissolve.
- `js/main.js`: maps hero scroll progress `p` (0 to 1 over a 460vh sticky section) to aperture, zoom, pan and data, and drives the HUD and the scrambling tagline. Also handles the nav, scroll reveals, counters, elective tabs, the Fall/Spring switch and lazy-loaded YouTube embeds.
- `images/washu-logo*.svg`: WashU's real logo from their site. The `-white` version has the black and green parts changed to white for the dark background.
- Asset links carry `?v=12` to bust the cache. Bump it after edits, because python's http.server lets the browser cache the old JS.

## Design intent (from the user)
- Hero based on a TikTok of an ASCII image effect: a camera drawn in ASCII. Scrolling zooms into the lens, the image dissolves into red binary, and then the tagline "Behind every image is data." appears.
- Overall style is a dark, cinematic, high-end tech site rather than other universities' pages.
- Brand: WashU Red `#BA0C2F` and Dark Red `#971B2F`, both taken from washu.edu's CSS. WashU's fonts (IvyPresto and IvyStyle) are licensed to washu.edu only, so the page uses Inter Tight and JetBrains Mono instead. This is noted in a comment in `<head>`.

## Content rules followed
- All facts come from the program's own pages: the index, courses, faculty, FAQ and program-and-application pages, plus the shared deadlines page. Prose was rewritten rather than copied.
- No placeholders remain; unpublished figures (stipend amount, placement percentages, unannounced info session dates) are omitted rather than shown as placeholder blocks.
- The footer says this is a student concept, not an official WashU page.

## Worth a reviewer's look
1. **Fact accuracy.** Check the copy against the source pages. One overclaim ("the only place…") was already removed. Watch for others.
2. **Source page problems:**
   - The courses page lists "Computational Methods for Imaging Science" under both BME 5933 and ESE 5932.
   - Its progression table names ESE 5933 "Theoretical Imaging Science", which isn't in the core list.
   - The page follows the core list.
3. **Missing content.** The Sensors and Translational elective tabs have no course lists, because none were captured from the source. The student profile links go to the original page.
4. **Performance.** The hero calls `fillText` once per cell, up to about 15k cells per frame on large screens. It hasn't been profiled on low-end phones. A glyph atlas would be the next optimization if it's slow.
5. **Accessibility.** The canvas is `aria-hidden`. The h1 holds the tagline plus a "WashU · PhD in Imaging Science" kicker. Contrast on the small mono labels against dark backgrounds hasn't been formally checked.
6. **Not deployed.** The user will choose a host later. No git repo exists yet.

## De-slop pass (Dec 16)
The page was reworked to look less AI-made:
- Removed the numbered mono section labels ("01 — Overview"), the slogan headlines, and the red mono eyebrows on every card.
- Swapped the count-up stats for a facts table, and the card grids for ruled lists.
- Added a real McKelvey breadcrumb, and made the Funding band solid WashU red.
- Tabs are now underlined, buttons no longer lift on hover, and reveals are a plain fade with no stagger.
Backups of the files from before this pass are in the session scratchpad (not part of the project).
