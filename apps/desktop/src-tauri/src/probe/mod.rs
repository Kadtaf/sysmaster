//! Lecture de l'état de la machine pour le diagnostic (docs/01 §10).
//!
//! En lecture seule : une liste fixe de commandes système, lancées sans interpréteur de commandes
//! (aucun argument ne vient de la page), chacune avec un délai maximal. Le nom de la personne, celui
//! de la machine et les adresses MAC sont masqués ici ; la page masque ensuite e-mails et secrets
//! (même règle que la lecture des captures), puis montre tout avant le moindre envoi.

mod mask;
mod plan;

use serde::Serialize;
use std::io::Read;
use std::process::{Command, Stdio};
use std::time::Duration;
use wait_timeout::ChildExt;

pub use mask::{Masker, MaskCounts};
pub use plan::{steps, Step};

/// Taille gardée par section, et pour tout le rapport : assez pour le diagnostic, pas un vidage complet.
pub const SECTION_MAX_CHARS: usize = 6_000;
pub const REPORT_MAX_CHARS: usize = 40_000;

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Section {
    pub id: &'static str,
    pub title: &'static str,
    /// Commande lancée, affichée telle quelle pour que la personne sache d'où vient le texte.
    pub command: String,
    pub output: String,
    /// Faux si la commande est absente, a échoué ou a dépassé son délai (la sortie dit pourquoi).
    pub ok: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Report {
    pub platform: &'static str,
    pub sections: Vec<Section>,
    pub masked: MaskCounts,
}

pub fn platform() -> &'static str {
    if cfg!(target_os = "windows") {
        "windows"
    } else if cfg!(target_os = "macos") {
        "macos"
    } else {
        "linux"
    }
}

/// Garde le début (ou la fin, pour un journal : le plus récent), coupé sur un caractère entier.
pub fn truncate(text: &str, max: usize, keep_tail: bool) -> String {
    let count = text.chars().count();
    if count <= max {
        return text.to_string();
    }
    if keep_tail {
        let kept: String = text.chars().skip(count - max).collect();
        format!("[… début coupé]\n{kept}")
    } else {
        let kept: String = text.chars().take(max).collect();
        format!("{kept}\n[… suite coupée]")
    }
}

/// Lance une étape et rend sa sortie (standard, puis erreurs), ou la raison de l'échec.
fn run(step: &Step) -> (String, bool) {
    let mut cmd = Command::new(step.program);
    cmd.args(step.args).stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
    // Messages en anglais stable sous Linux et macOS : les motifs de diagnostic les reconnaissent.
    cmd.env("LC_ALL", "C");
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    let mut child = match cmd.spawn() {
        Ok(c) => c,
        Err(e) => return (format!("[commande indisponible sur cette machine : {e}]"), false),
    };
    // Les sorties sont lues dans des fils à part : un tube plein bloquerait la commande.
    let mut out = child.stdout.take().expect("sortie standard");
    let mut err = child.stderr.take().expect("sortie d'erreur");
    let out_reader = std::thread::spawn(move || {
        let mut buf = Vec::new();
        let _ = out.read_to_end(&mut buf);
        buf
    });
    let err_reader = std::thread::spawn(move || {
        let mut buf = Vec::new();
        let _ = err.read_to_end(&mut buf);
        buf
    });
    let status = match child.wait_timeout(Duration::from_secs(step.timeout_secs)) {
        Ok(Some(status)) => Some(status),
        Ok(None) => {
            let _ = child.kill();
            let _ = child.wait();
            None
        }
        Err(e) => return (format!("[lecture impossible : {e}]"), false),
    };
    let stdout = String::from_utf8_lossy(&out_reader.join().unwrap_or_default()).trim_end().to_string();
    let stderr = String::from_utf8_lossy(&err_reader.join().unwrap_or_default()).trim_end().to_string();
    match status {
        None => (format!("[délai de {} s dépassé]\n{stdout}", step.timeout_secs).trim_end().to_string(), false),
        Some(s) => {
            let mut text = stdout;
            if !stderr.is_empty() {
                if !text.is_empty() {
                    text.push('\n');
                }
                text.push_str(&stderr);
            }
            if text.is_empty() {
                text = "[aucune sortie]".into();
            }
            (text, s.success())
        }
    }
}

/// Lit l'état de la machine, étape par étape, et masque ce qui identifie la personne.
pub fn collect(masker: &Masker) -> Report {
    let mut counts = MaskCounts::default();
    let mut total = 0;
    let mut sections = Vec::new();
    for step in steps() {
        let (raw, ok) = run(step);
        let (masked, c) = masker.mask(&raw);
        counts.add(&c);
        let budget = SECTION_MAX_CHARS.min(REPORT_MAX_CHARS.saturating_sub(total));
        if budget == 0 {
            break;
        }
        let output = truncate(&masked, budget, step.keep_tail);
        total += output.chars().count();
        sections.push(Section { id: step.id, title: step.title, command: step.display(), output, ok });
    }
    Report { platform: platform(), sections, masked: counts }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn coupe_sur_des_caracteres_entiers() {
        assert_eq!(truncate("abc", 5, false), "abc");
        assert_eq!(truncate("éééééé", 3, false), "ééé\n[… suite coupée]");
        assert_eq!(truncate("ligne1\nligne2", 6, true), "[… début coupé]\nligne2");
    }

    #[test]
    fn commande_absente_signalee_sans_planter() {
        let step = Step { id: "x", title: "x", program: "sysmaster-commande-qui-n-existe-pas", args: &[], timeout_secs: 2, keep_tail: false };
        let (text, ok) = run(&step);
        assert!(!ok);
        assert!(text.contains("commande indisponible"));
    }

    #[cfg(unix)]
    #[test]
    fn delai_depasse_arrete_la_commande() {
        let step = Step { id: "x", title: "x", program: "sleep", args: &["5"], timeout_secs: 1, keep_tail: false };
        let start = std::time::Instant::now();
        let (text, ok) = run(&step);
        assert!(!ok);
        assert!(text.contains("délai de 1 s dépassé"));
        assert!(start.elapsed() < Duration::from_secs(4));
    }

    #[cfg(unix)]
    #[test]
    fn sortie_et_erreurs_gardees() {
        let step = Step { id: "x", title: "x", program: "ls", args: &["/", "/sysmaster-absent"], timeout_secs: 5, keep_tail: false };
        let (text, ok) = run(&step);
        assert!(!ok);
        assert!(text.contains("sysmaster-absent"));
    }

    #[test]
    fn rapport_complet_et_borne() {
        let masker = Masker::new(Some("personne-test".into()), Some("machine-test".into()));
        let report = collect(&masker);
        assert_eq!(report.platform, platform());
        assert!(!report.sections.is_empty());
        let total: usize = report.sections.iter().map(|s| s.output.chars().count()).sum();
        assert!(total <= REPORT_MAX_CHARS + 100);
        for s in &report.sections {
            assert!(!s.output.contains("personne-test"));
        }
    }
}
