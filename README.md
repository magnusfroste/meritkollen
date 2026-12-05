# Meritkollen – ditt meritvärde och gymnasievalet

A Skolappar app for åk 7–9 (no build step, no packages): five stations and a final quiz about the
meritvärde, behörighet, the national programmes and how gymnasieantagningen works – tied to
mathematics and social studies.

## Stations
1. **Räknaren** – set your own (or invented) grades with steppers and see the meritvärde, the sum per
   grade and the mean per subject live. Challenge: grade values, a 16-grade card, the 17th grade
   (modern language), mean per subject, which meritvärde is impossible, a Kluring.
2. **Vad händer om …?** – predict first, then raise and lower grades; each + shows what the next step
   gives (+10 for F → E, +2,5 otherwise). Challenge: the value of a raise, which raise gives most,
   reach a target with as few raises as possible (on the board), how many steps at least.
3. **Behörig?** – toggle subjects between passed and F and see which programmes you are eligible for,
   with the reasoning step by step. Challenge: six invented grade cards, choose every programme group.
4. **Programmen** – the 18 national programmes (6 högskoleförberedande, 12 yrkesprogram) and what they
   lead to. Challenge: sort programmes, match jobs and further studies, facts.
5. **Antagningen** – an invented school: places, applicants and your meritvärde on sliders; the dot
   plot shows who gets in and the admission score. Challenge: admission score, will you get in,
   median, mean, why last year's score is not a requirement, how to rank your choices.
6. **Slutquiz** – 8 of 26 questions, an explanation for every wrong answer, misses come back once.

Every station ends with "Det här kan du nu". Wrong answers get an explanation of that mistake; a missed
task comes back once at the end of the round.

## Curriculum (Lgr22)
- MA.7-9.1.5 – Metoder för beräkningar med tal i bråk- och decimalform vid överslagsräkning, huvudräkning och skriftlig beräkning. Användning av digitala verktyg vid beräkningar.
- MA.7-9.4.4 – Lägesmått och spridningsmått samt hur de används för bedömning av resultat vid statistiska undersökningar.
- MA.7-9.6.1 – Strategier för att lösa matematiska problem i olika situationer och inom olika ämnesområden samt värdering av valda strategier och metoder.
- SH.7-9.2.4 – Arbetsmarknadens och arbetslivets förändringar och villkor, till exempel med avseende på lönebildning, arbetsmiljö och arbetsrätt.

Also in `curriculum.json`.

## Facts (source: Skolverket and gymnasieantagningen)
- Grade values A 20, B 17,5, C 15, D 12,5, E 10, F 0.
- Meritvärde = the 16 best grades (max 320) + modern language as språkval as a 17th grade (max 340).
- Yrkesprogram: pass in Swedish/Swedish as a second language, English, mathematics + at least 5 other subjects.
- Högskoleförberedande: the same three + at least 9 other subjects; Ekonomi, Humanistiska and
  Samhällsvetenskap also need geography, history, religion and social studies among them; Naturvetenskap
  and Teknik biology, physics and chemistry. Estetiska has no specific subjects.
- 18 national programmes, three years each. Eligibility is computed on the 16 subjects in the app.
- All pupils, schools, applicants and admission scores are invented and marked as examples; the app
  links to utbildningsinfo.se and tells the pupil to check their region's gymnasieantagning.

## Privacy
Nothing leaves the device. The grades in Räknaren are kept in `localStorage` (the app says so, with a
"Rensa" button); stars and the sound setting too. Play data via Skolappar's `kotten.js` snippet only
(`round_start`, `level`, `hint`, `round_done`, `sound_off`).

## Files
`index.html` (screens, teacher info), `app.js` (content and stations), `core.js` (the starter's engine,
unchanged), `style.css`, `icon.svg`, `manifest.webmanifest`, `card.png` (catalogue card).
