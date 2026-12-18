//! Mises à jour automatiques (README « Réglages à fournir », réglage 6).
//!
//! Actives seulement dans un paquet construit avec la configuration `plugins.updater` (clé publique
//! et adresse du manifeste, ajoutées par le workflow « Bureau ») : rien ne peut les rediriger au
//! lancement. Chaque paquet téléchargé est refusé si sa signature ne correspond pas à la clé publique
//! intégrée, ou si elle a été faite pour une autre version que celle annoncée (`requireSignedVersion`).
//! La personne choisit d'installer : rien ne s'installe sans son accord.

use tauri::AppHandle;
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};
use tauri_plugin_updater::UpdaterExt;

/// Notes de version montrées au plus : la fenêtre du système n'est pas faite pour un long texte.
const MAX_NOTES: usize = 600;

/// Texte de la question posée quand une version plus récente est publiée.
pub fn prompt(current: &str, next: &str, notes: Option<&str>) -> String {
    let mut text = format!("La version {next} de SysMaster est disponible (vous avez la {current}).");
    if let Some(notes) = notes.map(str::trim).filter(|n| !n.is_empty()) {
        let short: String = notes.chars().take(MAX_NOTES).collect();
        let more = if notes.chars().count() > MAX_NOTES { "…" } else { "" };
        text.push_str(&format!("\n\nNouveautés :\n{short}{more}"));
    }
    text.push_str("\n\nL'application redémarrera après l'installation.");
    text
}

/// Cherche une mise à jour au lancement, sans bloquer la fenêtre. Une erreur (hors ligne, serveur
/// indisponible, signature refusée) est seulement notée : on réessaiera au prochain lancement.
pub fn check_in_background(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        if let Err(err) = check(&app).await {
            eprintln!("SysMaster : mise à jour non installée ({err})");
        }
    });
}

async fn check(app: &AppHandle) -> Result<(), String> {
    let updater = app.updater().map_err(|e| e.to_string())?;
    let Some(update) = updater.check().await.map_err(|e| e.to_string())? else {
        return Ok(());
    };
    let question = prompt(&update.current_version, &update.version, update.body.as_deref());
    let handle = app.clone();
    let accepted = tauri::async_runtime::spawn_blocking(move || {
        handle
            .dialog()
            .message(question)
            .title("Mise à jour de SysMaster")
            .kind(MessageDialogKind::Info)
            .buttons(MessageDialogButtons::OkCancelCustom("Installer et redémarrer".into(), "Plus tard".into()))
            .blocking_show()
    })
    .await
    .map_err(|e| e.to_string())?;
    if !accepted {
        return Ok(());
    }
    update.download_and_install(|_, _| {}, || {}).await.map_err(|e| e.to_string())?;
    app.restart();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn question_sans_notes() {
        let q = prompt("0.1.0", "0.2.0", None);
        assert!(q.starts_with("La version 0.2.0 de SysMaster est disponible (vous avez la 0.1.0)."));
        assert!(!q.contains("Nouveautés"));
        assert_eq!(prompt("0.1.0", "0.2.0", Some("  \n")), q);
    }

    #[test]
    fn notes_longues_coupees() {
        let notes = "é".repeat(MAX_NOTES + 50);
        let q = prompt("0.1.0", "0.2.0", Some(&notes));
        assert!(q.contains(&format!("{}…", "é".repeat(MAX_NOTES))));
        assert!(!q.contains(&"é".repeat(MAX_NOTES + 1)));
    }
}
