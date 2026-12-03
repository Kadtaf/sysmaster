//! Adresses que la fenêtre peut ouvrir : le site, sa page de connexion et le paiement Stripe.
//! Tout autre lien part dans le navigateur de la personne.

use url::Url;

pub struct Origins {
    pub web: Url,
    allowed: Vec<String>,
}

pub fn origin(u: &Url) -> String {
    u.origin().ascii_serialization()
}

impl Origins {
    pub fn new(web: Url, auth: Url) -> Self {
        let allowed = vec![
            origin(&web),
            origin(&auth),
            "https://checkout.stripe.com".into(),
            "https://billing.stripe.com".into(),
        ];
        Origins { web, allowed }
    }

    pub fn inside(&self, u: &Url) -> bool {
        matches!(u.scheme(), "http" | "https") && self.allowed.contains(&origin(u))
    }
}

/// Adresse d'un réglage : variable d'environnement au lancement, sinon celle fixée à la construction, sinon la valeur locale.
pub fn setting(name: &str, built: Option<&'static str>, default: &str) -> Url {
    std::env::var(name)
        .ok()
        .or(built.map(String::from))
        .and_then(|v| Url::parse(v.trim()).ok())
        .filter(|u| matches!(u.scheme(), "http" | "https"))
        .unwrap_or_else(|| Url::parse(default).expect("adresse par défaut"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn site_connexion_et_paiement_seulement() {
        let o = Origins::new(Url::parse("https://sysmaster.example/").unwrap(), Url::parse("https://auth.sysmaster.example/realms/x").unwrap());
        for ok in ["https://sysmaster.example/diagnostic", "https://auth.sysmaster.example/realms/x/protocol", "https://checkout.stripe.com/c/pay"] {
            assert!(o.inside(&Url::parse(ok).unwrap()), "{ok}");
        }
        for ko in ["https://sysmaster.example.evil.test/", "http://sysmaster.example/", "https://github.com/", "file:///etc/passwd", "javascript:alert(1)"] {
            assert!(!o.inside(&Url::parse(ko).unwrap()), "{ko}");
        }
    }

    #[test]
    fn reglage_invalide_ignore() {
        assert_eq!(setting("SYSMASTER_TEST_ABSENT", Some("ftp://x"), "http://localhost:3000").as_str(), "http://localhost:3000/");
        assert_eq!(setting("SYSMASTER_TEST_ABSENT", Some("https://a.example"), "http://localhost:3000").as_str(), "https://a.example/");
    }
}
