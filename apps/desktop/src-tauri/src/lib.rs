//! Application de bureau SysMaster : le site dans une fenêtre, plus une seule fonction propre au
//! bureau, la lecture de l'état de la machine pour le diagnostic (module `probe`).

mod nav;
pub mod probe;
mod updates;

use nav::{setting, Origins};
use tauri::ipc::CapabilityBuilder;
use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};

const DEFAULT_WEB_URL: &str = "http://localhost:3000";
const DEFAULT_AUTH_URL: &str = "http://localhost:8080";

/**
 * Lit l'état de la machine et le rend à la page, qui le montre avant tout envoi.
 * La personne confirme d'abord dans une fenêtre du système : une page détournée ne peut pas lancer
 * la lecture sans qu'elle le voie. Renvoie null si elle refuse.
 */
#[tauri::command]
async fn collect_report(app: tauri::AppHandle) -> Result<Option<probe::Report>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let accepted = app
            .dialog()
            .message(
                "SysMaster va lire l'état de cette machine : services en échec, erreurs récentes des journaux, \
                 espace disque, mémoire et réseau. Rien n'est modifié, et rien n'est envoyé avant que vous \
                 ayez relu le résultat dans la page.",
            )
            .title("Lire l'état de cette machine ?")
            .kind(MessageDialogKind::Info)
            .buttons(MessageDialogButtons::OkCancelCustom("Lire l'état".into(), "Annuler".into()))
            .blocking_show();
        if !accepted {
            return None;
        }
        Some(probe::collect(&probe::Masker::from_system()))
    })
    .await
    .map_err(|e| e.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let web = setting("SYSMASTER_WEB_URL", option_env!("SYSMASTER_WEB_URL"), DEFAULT_WEB_URL);
    let auth = setting("SYSMASTER_AUTH_URL", option_env!("SYSMASTER_AUTH_URL"), DEFAULT_AUTH_URL);
    let origins = Origins::new(web.clone(), auth);

    let context = tauri::generate_context!();
    // Mises à jour seulement si le paquet a été construit avec leur configuration (clé publique et
    // adresse du manifeste) : sans elle, le module n'est pas chargé du tout.
    let updates_on = context.config().plugins.0.contains_key("updater");
    let mut builder = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init());
    if updates_on {
        builder = builder.plugin(tauri_plugin_updater::Builder::new().build());
    }
    builder
        .invoke_handler(tauri::generate_handler![collect_report])
        .setup(move |app| {
            // Seule l'origine du site peut demander la lecture ; ni la page de connexion ni Stripe.
            app.add_capability(
                CapabilityBuilder::new("site")
                    .remote(format!("{}/*", nav::origin(&origins.web)))
                    .window("main")
                    .permission("allow-collect-report"),
            )?;
            let start = origins.web.join("diagnostic").unwrap_or_else(|_| origins.web.clone());
            WebviewWindowBuilder::new(app, "main", WebviewUrl::External(start))
                .title("SysMaster")
                .inner_size(1200.0, 820.0)
                .min_inner_size(380.0, 520.0)
                .on_navigation(move |url| {
                    if origins.inside(url) {
                        return true;
                    }
                    if matches!(url.scheme(), "http" | "https" | "mailto") {
                        let _ = tauri_plugin_opener::open_url(url.as_str(), None::<&str>);
                    }
                    false
                })
                .build()?;
            if updates_on {
                updates::check_in_background(app.handle().clone());
            }
            Ok(())
        })
        .run(context)
        .expect("erreur au lancement de SysMaster");
}

