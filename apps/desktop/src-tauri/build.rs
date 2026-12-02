fn main() {
    // La commande de collecte est soumise aux permissions : seule l'origine du site configurée la reçoit.
    tauri_build::try_build(
        tauri_build::Attributes::new().app_manifest(tauri_build::AppManifest::new().commands(&["collect_report"])),
    )
    .expect("échec de la préparation de Tauri");
}
