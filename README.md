# Drivo — "4:32 PM → 9:00 PM" (Three.js)

## Run it on your computer
Browsers block 3D models/modules when you double-click index.html, so use a tiny local server:
- Mac/Linux: `./start.sh`   - Windows: double-click `start.bat`   (needs Python 3)
- or: `python3 -m http.server 8080` then open http://localhost:8080

## Edit things
- Text/prices/FAQ: `index.html` (plain HTML, every section is labelled).
- Calculator maths: `assets/js/app.js` (WEEKS, formula in `calc()`).
- Form: sends to contact@vorqen.pro through FormSubmit (`FORM_URL` in `assets/js/app.js`). The first submission emails an activation link to that address; click it once.
- Legal pages: `privacy.html` and `terms.html`.
- Colours: top of `assets/css/site.css`; sky colours: `KEYS` in `assets/js/app.js`.
- Car: `assets/drivo.glb` (Three.js r160, GLTF + meshopt).

## Credit (required by the licence)
"Drivo" is based on "Porsche Macan - Kaban" by animanyarty, CC BY 4.0
(https://creativecommons.org/licenses/by/4.0/). Modified: re-coloured, re-branded, simplified. The credit is in the footer — keep it.
