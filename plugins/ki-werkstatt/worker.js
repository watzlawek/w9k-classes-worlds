/* KI-Werkstatt – Training im Web Worker: die Oberfläche bleibt bedienbar, „■ Abbrechen“ beendet den Worker.
 * Rechnet mit demselben Kern (kern.js) wie ohne Worker – die Ergebnisse sind bitgleich. */
/* global importScripts, self */
importScripts('kern.js' + (self.location.search || ''));
self.onmessage = e => {
  const { x, ziele, nEin, verdeckt, nAus, startwert, durchlaeufe, lernrate } = e.data;
  const K = self.WG.kiw.kern;
  const netz = new K.Netz(nEin, verdeckt, nAus, startwert);
  let t0 = Date.now();
  const tr = K.trainiere(netz, x, ziele, durchlaeufe, lernrate, (d) => { if (Date.now() - t0 > 60) { self.postMessage({ fortschritt: (d + 1) / durchlaeufe }); t0 = Date.now(); } });
  self.postMessage({ fertig: true, gewichte: netz.gewichte(), kurve: tr.kurve, mittel: tr.mittel });
};
