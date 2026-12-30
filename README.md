# Operator Arena

A browser-based 3D process operator training simulator. Pick a map from the home page:

- **Portline**: a harbour industrial park with seven process units.
- **Kestrel Bay LNG**: a liquefied natural gas plant with a carrier at the jetty.
- **Northgate Ammonia**, **Halden Chemicals**, **Saltmarsh Hydrogen Hub** and **Skerry Deep Alpha**: ammonia, ethylene oxide and glycol, green hydrogen, and an offshore drilling platform.
- **Cape Harrow Nuclear** (`nuc/`): a nuclear power plant with a boiling water reactor, 1,100 MW, from the control rods to the cooling towers. A simplified teaching model.
- **Programs** (`programs/`): classes, job prep, a daily fault, crews, employers and a weekly challenge on one page. Sets and scores travel as codes. What is for sale is in `server/worker.js`.
- **Incident Room** (`incident/`): short cases that start after a trip. Buy trends, alarms and a field report, then name what failed first. The data in `cases.js` was recorded from the maps' own simulators.
- **Ripple Map** (`ripple/`): pick one of 167 faults and watch it spread through a plant when nobody acts. Rebuild its data with `node tools/ripple/build.js` after a change to a plant.
- **Teach** (`teach/`): a page for instructors with a 50-minute class plan and three printable session sheets.
- **Instrument Shop** (`inst/`): hands-on instrumentation training. Lessons, 16 scored jobs and random call-outs on the real tags of all seven maps. `engine/instlink.js` opens it from any transmitter faceplate.

The plants need no server: open `index.html`, or serve the folder with any static host. Selling passes needs the Cloudflare Worker in `server/`; read `server/README.md`.

After a change to a plant, run `node test/check.js` (all plants, about 2 minutes) or `node test/check.js portline`. It plays every assignment's model solution, leaves each plant alone for an hour and checks that the level controllers settle.

The 3D library is served from the site itself: `assets/three-r128.min.js` is three.js r128, unchanged from the npm package `three@0.128.0` (MIT license).

The visit counter, `assets/visits.js`, is Cloudflare Web Analytics and is off until its token is filled in; the file says how. If the domain is ever proxied through Cloudflare with automatic Web Analytics, use only one of the two.
