//! Pont ProPresenter — TRANSPORT UNIQUEMENT.
//!
//! Raison d'être : le webview ne peut pas appeler l'API ProPresenter (HTTP en clair
//! sur le réseau local) depuis une page servie en HTTPS — les navigateurs bloquent le
//! contenu mixte. Ce module fait la requête côté natif, où cette règle ne s'applique pas.
//!
//! ⚠️ Aucune connaissance du schéma JSON ici, VOLONTAIREMENT : on renvoie le corps brut.
//! Toute l'interprétation vit côté TypeScript (`src/lib/propresenter.ts`), testée et
//! ajustable sans recompiler la coquille. Cela rend aussi cette commande utilisable
//! comme SONDE : on peut interroger n'importe quel chemin de l'API et voir la réponse
//! réelle, ce qui est indispensable pour confirmer le schéma sur le poste de régie.

use serde::Serialize;

#[derive(Serialize)]
pub struct ProPresenterResponse {
    /// Code HTTP, ou 0 si la requête n'a pas abouti (hôte injoignable, refus de connexion…).
    pub status: u16,
    /// Corps brut de la réponse (JSON non interprété), vide en cas d'échec.
    pub body: String,
    /// Message d'erreur lisible, `null` si tout s'est bien passé.
    pub error: Option<String>,
    /// URL réellement appelée — précieux au diagnostic.
    pub url: String,
}

/// GET sur l'API ProPresenter du réseau local.
///
/// `host` : IP ou nom d'hôte du poste ProPresenter (ex. "192.168.1.42" ou "localhost")
/// `port` : port de l'API (visible dans ProPresenter → Préférences → Réseau)
/// `path` : chemin de l'API (ex. "/v1/presentation/current")
#[tauri::command]
pub async fn propresenter_get(host: String, port: u16, path: String) -> ProPresenterResponse {
    let path = if path.starts_with('/') { path } else { format!("/{path}") };
    let url = format!("http://{host}:{port}{path}");

    let client = match reqwest::Client::builder()
        // Un poste de régie qui ne répond pas ne doit JAMAIS figer le cockpit.
        .timeout(std::time::Duration::from_secs(3))
        .build()
    {
        Ok(c) => c,
        Err(e) => {
            return ProPresenterResponse {
                status: 0,
                body: String::new(),
                error: Some(format!("client HTTP indisponible : {e}")),
                url,
            }
        }
    };

    match client.get(&url).send().await {
        Ok(resp) => {
            let status = resp.status().as_u16();
            match resp.text().await {
                Ok(body) => ProPresenterResponse { status, body, error: None, url },
                Err(e) => ProPresenterResponse {
                    status,
                    body: String::new(),
                    error: Some(format!("lecture du corps impossible : {e}")),
                    url,
                },
            }
        }
        Err(e) => ProPresenterResponse {
            status: 0,
            body: String::new(),
            // Cas courants : ProPresenter éteint, API désactivée, mauvais port,
            // ou autorisation « réseau local » refusée à l'app (macOS 15+).
            error: Some(format!("connexion impossible : {e}")),
            url,
        },
    }
}
