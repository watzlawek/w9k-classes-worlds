/* Gitea-Erweiterung – Voreinstellungen der Installation (in dieser freien Kopie leer).
 * url:      Adresse der Gitea-Instanz (ohne / am Ende), z. B. 'https://gitea.example.org'
 * clientId: Client-ID der dort registrierten OAuth2-Anwendung (öffentlicher Client, PKCE, kein Secret)
 *           Redirect-URI der Anwendung: <Adresse der IDE>/plugins/gitea/callback.html
 * Ohne Voreinstellung tragen Benutzer die Instanz im Anmeldedialog unter „Andere Instanz“ ein
 * (Anmeldung dann z. B. mit einem persönlichen Zugriffstoken). */
window.WG = window.WG || {};
WG.GITEA_CONFIG = {
  url: '',
  clientId: '',
  // write:user wird von Gitea zum Anlegen eigener Repos verlangt, write:organization für Repos in Organisationen
  scope: 'write:repository write:user write:organization',
  // frühere Berechtigungen – für „Mit bisherigen Rechten anmelden“, falls Gitea „a grant exists with different scope“ meldet
  legacyScope: 'write:repository read:user',
  // Git ▾ → „Updates der Lehrervorlage holen…“ für Forks (Gitea ≥ 1.23); false blendet die Funktion ganz aus
  upstreamSync: true,
};
