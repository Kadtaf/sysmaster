//! Masquage de ce que la machine dit de la personne : son nom de compte, le nom de la machine et les
//! adresses MAC (identifiant matériel unique). Adresses IP, chemins système et noms de services
//! restent : ils sont utiles au diagnostic et n'identifient personne seuls (même règle que
//! packages/contracts/src/pii.ts, appliqué ensuite par la page pour les e-mails et les secrets).

use regex::{NoExpand, Regex};
use serde::Serialize;

#[derive(Debug, Clone, Default, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct MaskCounts {
    pub user: usize,
    pub host: usize,
    pub mac: usize,
}

impl MaskCounts {
    pub fn add(&mut self, o: &MaskCounts) {
        self.user += o.user;
        self.host += o.host;
        self.mac += o.mac;
    }
}

/// Comptes système communs : les masquer cacherait l'information sans protéger personne.
const SYSTEM_ACCOUNTS: &[&str] = &["root", "admin", "administrator", "administrateur", "user", "system", "guest", "invité"];

pub struct Masker {
    user: Option<Regex>,
    host: Option<Regex>,
    mac: Regex,
}

fn word(value: &str) -> Option<Regex> {
    let v = value.trim();
    if v.chars().count() < 3 || SYSTEM_ACCOUNTS.contains(&v.to_lowercase().as_str()) {
        return None;
    }
    // Mot entier, sans tenir compte de la casse : « KAD-PC » et « kad-pc » désignent la même machine.
    Regex::new(&format!(r"(?i)(^|[^\w-]){}($|[^\w-])", regex::escape(v))).ok()
}

/// Remplace chaque occurrence du mot. Le motif consomme le séparateur qui l'entoure : deux
/// occurrences séparées d'un seul espace demandent donc un second passage.
fn replace_word(re: &Regex, text: &str, placeholder: &str) -> (String, usize) {
    let mut out = text.to_string();
    let mut total = 0;
    for _ in 0..3 {
        let n = re.find_iter(&out).count();
        if n == 0 {
            break;
        }
        total += n;
        out = re.replace_all(&out, |c: &regex::Captures| format!("{}{placeholder}{}", &c[1], &c[2])).into_owned();
    }
    (out, total)
}

impl Masker {
    pub fn new(user: Option<String>, host: Option<String>) -> Self {
        Masker {
            user: user.as_deref().and_then(word),
            host: host.as_deref().and_then(word),
            mac: Regex::new(r"(?i)\b(?:[0-9a-f]{2}[:-]){5}[0-9a-f]{2}\b").expect("motif MAC"),
        }
    }

    /// Nom de compte et de machine du système courant (variables d'environnement et nom d'hôte).
    pub fn from_system() -> Self {
        let user = std::env::var("USER").or_else(|_| std::env::var("USERNAME")).ok();
        let host = std::env::var("COMPUTERNAME").ok().or_else(|| {
            std::fs::read_to_string("/etc/hostname").ok().map(|h| h.trim().to_string()).filter(|h| !h.is_empty())
        }).or_else(|| {
            std::process::Command::new("hostname").output().ok().map(|o| String::from_utf8_lossy(&o.stdout).trim().to_string())
        });
        // Un nom de machine « kad-macbook.local » se retrouve aussi sans son domaine.
        let host = host.map(|h| h.split('.').next().unwrap_or(&h).to_string());
        Masker::new(user, host)
    }

    pub fn mask(&self, text: &str) -> (String, MaskCounts) {
        let mut counts = MaskCounts::default();
        let mut out = text.to_string();
        // La machine d'abord : son nom contient souvent celui de la personne (« kad-pc »).
        if let Some(re) = &self.host {
            (out, counts.host) = replace_word(re, &out, "<machine>");
        }
        if let Some(re) = &self.user {
            (out, counts.user) = replace_word(re, &out, "<utilisateur>");
        }
        counts.mac = self.mac.find_iter(&out).count();
        out = self.mac.replace_all(&out, NoExpand("[MAC masquée]")).into_owned();
        (out, counts)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn masque_compte_machine_et_mac() {
        let m = Masker::new(Some("kad".into()), Some("KAD-PC".into()));
        let (text, counts) = m.mask("kad-pc kernel: /home/kad/.cache plein ; eth0 UP 3c:22:fb:01:aa:9F ; kadmin reste");
        assert_eq!(text, "<machine> kernel: /home/<utilisateur>/.cache plein ; eth0 UP [MAC masquée] ; kadmin reste");
        assert_eq!(counts, MaskCounts { user: 1, host: 1, mac: 1 });
    }

    #[test]
    fn chemins_windows_et_debut_de_ligne() {
        let m = Masker::new(Some("Marie".into()), None);
        let (text, _) = m.mask("marie\nC:\\Users\\Marie\\AppData");
        assert_eq!(text, "<utilisateur>\nC:\\Users\\<utilisateur>\\AppData");
    }

    #[test]
    fn occurrences_voisines() {
        let m = Masker::new(Some("kad".into()), None);
        let (text, counts) = m.mask("kad kad kad");
        assert_eq!(text, "<utilisateur> <utilisateur> <utilisateur>");
        assert_eq!(counts.user, 3);
    }

    #[test]
    fn comptes_systeme_et_noms_courts_laisses() {
        let m = Masker::new(Some("root".into()), Some("pc".into()));
        let (text, counts) = m.mask("root@pc:~# systemctl");
        assert_eq!(text, "root@pc:~# systemctl");
        assert_eq!(counts, MaskCounts::default());
    }

    #[test]
    fn caracteres_speciaux_du_nom_echappes() {
        let m = Masker::new(Some("j.doe+1".into()), None);
        let (text, _) = m.mask("owner j.doe+1 and jXdoe+1");
        assert_eq!(text, "owner <utilisateur> and jXdoe+1");
    }
}
