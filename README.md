# Operator Arena

A browser-based 3D process operator training simulator. Pick a map from the home page:

- **Portline**: a harbour industrial park with seven process units.
- **Kestrel Bay LNG**: a liquefied natural gas plant with a carrier at the jetty.
- **Northgate Ammonia**, **Halden Chemicals**, **Saltmarsh Hydrogen Hub** and **Skerry Deep Alpha**: ammonia, ethylene oxide and glycol, green hydrogen, and an offshore drilling platform.
- **Cape Harrow Nuclear** (`nuc/`): a nuclear power plant with a boiling water reactor, 1,100 MW, from the control rods to the cooling towers. A simplified teaching model.
- **Programs** (`programs/`): classes, job prep, a daily fault, crews, employers and a weekly challenge on one page. No server: sets and scores travel as codes. Payment links go in `programs/setup.js`; empty means not on sale.
- **Instrument Shop** (`inst/`): hands-on instrumentation training. Lessons, 16 scored jobs and random call-outs on the real tags of all seven maps. `engine/instlink.js` opens it from any transmitter faceplate.

Static site: open `index.html`, or serve the folder with any static host (GitHub Pages, Cloudflare Pages).
