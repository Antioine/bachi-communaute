/* =========================================================
   Bachi Games — sauvegarde des jeux de la communauté sur le compte du joueur
   À ajouter tout en haut du <head> du jeu (avant ses autres scripts) :
     <script src="bachi.js" data-prefixe="monjeu"></script>
   data-prefixe : début des clés localStorage du jeu (ex. "monjeu" pour "monjeu-score", "monjeu-niveau"…).
   Le jeu continue d'utiliser localStorage normalement : ce script envoie une copie de ces clés
   à la page Bachi Games qui l'affiche, qui la range dans le compte du joueur connecté
   (et la renvoie au lancement, sur n'importe quel appareil).
   Le jeu ne voit jamais la session ni le compte : seulement ses propres données.
   Score (records de l'accueil) : appeler window.bachiScore(n) quand le score du joueur augmente.
   ========================================================= */
(() => {
  // Score : window.bachiScore(n) envoie le score du joueur (ex. total d'XP) à la page Bachi Games,
  // qui l'enregistre pour ce jeu dans les records si le joueur est connecté (sinon rien ne se passe).
  window.bachiScore = n => { if (window.parent !== window && Number.isFinite(+n) && +n > 0) try { window.parent.postMessage({ bachi: 1, type: 'score', score: Math.round(+n) }, '*'); } catch (e) {} };
  if (window.parent === window) return;                    // jeu ouvert seul : rien à faire
  const me = document.currentScript;
  const prefixe = (me && me.dataset.prefixe || '').trim();
  if (!prefixe) { console.warn('bachi.js : ajoute data-prefixe="…" (début des clés localStorage du jeu)'); return; }
  const MAX = 100 * 1024;                                    // 100 Ko par jeu
  let compte = null, dernier = null, minuteur = null;

  const lire = () => {
    const o = {};
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(prefixe)) o[k] = localStorage.getItem(k); } } catch (e) {}
    return JSON.stringify(o, Object.keys(o).sort());
  };
  const marque = () => 'bachi-sync~' + prefixe + '~' + compte;   // dernière version synchronisée sur cet appareil
  const envoyer = (type, extra) => { try { window.parent.postMessage(Object.assign({ bachi: 1, type, prefixe }, extra || {}), '*'); } catch (e) {} };

  function sauver(force) {
    if (!compte) return;
    const local = lire();
    if (!force && local === dernier) return;
    if (local.length > MAX) { console.warn('bachi.js : sauvegarde trop lourde (' + local.length + ' octets, maximum ' + MAX + ')'); return; }
    dernier = local;
    envoyer('sauver', { data: local });
    try { localStorage.setItem(marque(), local); } catch (e) {}
  }

  addEventListener('message', e => {
    if (e.source !== window.parent) return;
    const m = e.data;
    if (!m || m.bachi !== 1 || m.type !== 'donnees') return;
    if (!m.compte) { compte = null; return; }                 // pas connecté : sauvegarde dans le navigateur seulement
    compte = String(m.compte).slice(0, 64);
    const local = lire(), avant = localStorage.getItem(marque());
    const distant = typeof m.data === 'string' && m.data !== '{}' ? m.data : null;
    if (!distant) { dernier = null; sauver(true); }                                // rien en ligne : on envoie
    else if (distant === local) { dernier = local; try { localStorage.setItem(marque(), local); sessionStorage.removeItem('bachi-rl~' + prefixe); } catch (er) {} }
    else if (avant === null || avant === local) {                                   // rien joué ici depuis : la version en ligne gagne
      let d = {}; try { d = JSON.parse(distant); } catch (er) {}
      try {
        Object.keys(JSON.parse(local)).forEach(k => { if (!(k in d)) localStorage.removeItem(k); });
        Object.keys(d).forEach(k => { if (k.startsWith(prefixe)) localStorage.setItem(k, d[k]); });
        localStorage.setItem(marque(), distant);
      } catch (er) {}
      dernier = distant;
      const cle = 'bachi-rl~' + prefixe;
      if (!sessionStorage.getItem(cle)) { sessionStorage.setItem(cle, '1'); location.reload(); }   // le jeu relit sa progression
    } else sauver(true);                                                            // joué ici depuis : cet appareil gagne
    clearInterval(minuteur); minuteur = setInterval(() => sauver(false), 3000);
  });
  addEventListener('pagehide', () => sauver(false));
  document.addEventListener('visibilitychange', () => { if (document.hidden) sauver(false); });
  // La page Bachi Games peut ne pas encore écouter : on redemande jusqu'à recevoir une réponse (10 s maximum)
  let essais = 0, repondu = false;
  addEventListener('message', e => { if (e.source === window.parent && e.data && e.data.bachi === 1 && e.data.type === 'donnees') repondu = true; });
  (function demander() { if (repondu || essais++ > 20) return; envoyer('charger'); setTimeout(demander, 500); })();
})();
