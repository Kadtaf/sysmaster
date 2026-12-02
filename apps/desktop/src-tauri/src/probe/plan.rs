//! Ce qui est lu sur chaque système. Liste fermée : ajouter une lecture se fait ici, relu en revue,
//! jamais depuis la page. Rien n'écrit ni ne demande de droits d'administrateur.

#[derive(Debug, Clone)]
pub struct Step {
    pub id: &'static str,
    pub title: &'static str,
    pub program: &'static str,
    pub args: &'static [&'static str],
    pub timeout_secs: u64,
    /// Journal : garder la fin (le plus récent) si la sortie est trop longue.
    pub keep_tail: bool,
}

impl Step {
    /// Commande telle qu'on la taperait, montrée à la personne avec la sortie.
    pub fn display(&self) -> String {
        if self.program == "powershell.exe" {
            return format!("PowerShell : {}", self.args.last().copied().unwrap_or_default().trim_start_matches(PS_PRELUDE));
        }
        std::iter::once(self.program).chain(self.args.iter().copied()).collect::<Vec<_>>().join(" ")
    }
}

const fn step(id: &'static str, title: &'static str, program: &'static str, args: &'static [&'static str]) -> Step {
    Step { id, title, program, args, timeout_secs: 10, keep_tail: false }
}

const fn journal(id: &'static str, title: &'static str, program: &'static str, args: &'static [&'static str]) -> Step {
    Step { id, title, program, args, timeout_secs: 25, keep_tail: true }
}

/// Sortie en UTF-8, quelle que soit la page de code de la console.
const PS_PRELUDE: &str = "[Console]::OutputEncoding=[Text.Encoding]::UTF8; ";

macro_rules! ps {
    ($id:expr, $title:expr, $script:expr) => {
        Step {
            id: $id,
            title: $title,
            program: "powershell.exe",
            args: &["-NoProfile", "-NonInteractive", "-Command", concat!("[Console]::OutputEncoding=[Text.Encoding]::UTF8; ", $script)],
            timeout_secs: 25,
            keep_tail: false,
        }
    };
}

#[allow(dead_code)]
static LINUX: &[Step] = &[
    step("system", "Système", "uname", &["-srm"]),
    step("distribution", "Distribution", "cat", &["/etc/os-release"]),
    step("uptime", "Démarrage et charge", "uptime", &[]),
    step("failed_units", "Services en échec", "systemctl", &["--failed", "--no-legend", "--plain", "--no-pager"]),
    journal("journal_errors", "Erreurs du journal depuis le démarrage", "journalctl", &["-p", "err", "-b", "--no-pager", "-n", "150", "-o", "short-iso"]),
    step("disk", "Espace disque", "df", &["-hP", "-x", "tmpfs", "-x", "devtmpfs", "-x", "squashfs", "-x", "overlay"]),
    step("memory", "Mémoire", "free", &["-m"]),
    step("addresses", "Interfaces réseau", "ip", &["-brief", "address"]),
    step("routes", "Routes réseau", "ip", &["route"]),
    step("dns", "Résolution DNS", "cat", &["/etc/resolv.conf"]),
];

#[allow(dead_code)]
static MACOS: &[Step] = &[
    step("system", "Système", "sw_vers", &[]),
    step("uptime", "Démarrage et charge", "uptime", &[]),
    step("disk", "Espace disque", "df", &["-h", "-l"]),
    step("memory", "Mémoire", "vm_stat", &[]),
    step("power", "Batterie et énergie", "pmset", &["-g", "batt"]),
    step("routes", "Routes réseau", "netstat", &["-rn", "-f", "inet"]),
    step("dns", "Résolution DNS", "scutil", &["--dns"]),
    journal(
        "log_errors",
        "Erreurs et défaillances de la dernière heure",
        "log",
        &["show", "--last", "1h", "--style", "compact", "--predicate", "messageType == fault OR messageType == error"],
    ),
];

#[allow(dead_code)]
static WINDOWS: &[Step] = &[
    ps!(
        "system",
        "Système",
        "Get-CimInstance Win32_OperatingSystem | Select-Object Caption,Version,BuildNumber,LastBootUpTime,@{n='MemoireLibreMo';e={[int]($_.FreePhysicalMemory/1024)}},@{n='MemoireTotaleMo';e={[int]($_.TotalVisibleMemorySize/1024)}} | Format-List"
    ),
    ps!(
        "stopped_services",
        "Services automatiques arrêtés",
        "Get-CimInstance Win32_Service -Filter \"StartMode='Auto' AND State<>'Running'\" | Select-Object Name,DisplayName,State,ExitCode | Format-Table -AutoSize | Out-String -Width 200"
    ),
    Step {
        keep_tail: true,
        ..ps!(
            "system_events",
            "Journal Système : erreurs des dernières 24 h",
            "Get-WinEvent -FilterHashtable @{LogName='System';Level=1,2;StartTime=(Get-Date).AddDays(-1)} -MaxEvents 60 -ErrorAction SilentlyContinue | Sort-Object TimeCreated | ForEach-Object { '{0:s} | Event ID {1} | {2} | {3}' -f $_.TimeCreated,$_.Id,$_.ProviderName,(($_.Message -replace '\\s+',' ') | ForEach-Object { if ($_.Length -gt 240) { $_.Substring(0,240) } else { $_ } }) }"
        )
    },
    Step {
        keep_tail: true,
        ..ps!(
            "application_events",
            "Journal Application : erreurs des dernières 24 h",
            "Get-WinEvent -FilterHashtable @{LogName='Application';Level=1,2;StartTime=(Get-Date).AddDays(-1)} -MaxEvents 40 -ErrorAction SilentlyContinue | Sort-Object TimeCreated | ForEach-Object { '{0:s} | Event ID {1} | {2} | {3}' -f $_.TimeCreated,$_.Id,$_.ProviderName,(($_.Message -replace '\\s+',' ') | ForEach-Object { if ($_.Length -gt 240) { $_.Substring(0,240) } else { $_ } }) }"
        )
    },
    ps!(
        "disk",
        "Espace disque",
        "Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' | Select-Object DeviceID,@{n='TailleGo';e={[math]::Round($_.Size/1GB,1)}},@{n='LibreGo';e={[math]::Round($_.FreeSpace/1GB,1)}} | Format-Table -AutoSize | Out-String -Width 200"
    ),
    ps!(
        "disk_health",
        "État des disques",
        "Get-PhysicalDisk -ErrorAction SilentlyContinue | Select-Object FriendlyName,MediaType,HealthStatus,OperationalStatus | Format-Table -AutoSize | Out-String -Width 200"
    ),
    ps!(
        "network",
        "Réseau",
        "Get-NetIPConfiguration -ErrorAction SilentlyContinue | ForEach-Object { '{0} | IPv4 {1} | passerelle {2} | DNS {3}' -f $_.InterfaceAlias,($_.IPv4Address.IPAddress -join ','),($_.IPv4DefaultGateway.NextHop -join ','),($_.DNSServer.ServerAddresses -join ',') }"
    ),
    ps!(
        "updates",
        "Dernières mises à jour installées",
        "Get-HotFix -ErrorAction SilentlyContinue | Sort-Object InstalledOn -Descending | Select-Object -First 5 HotFixID,Description,InstalledOn | Format-Table -AutoSize | Out-String -Width 200"
    ),
];

/// Étapes du système courant.
pub fn steps() -> &'static [Step] {
    if cfg!(target_os = "windows") {
        WINDOWS
    } else if cfg!(target_os = "macos") {
        MACOS
    } else {
        LINUX
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn listes_fermees_et_sans_interpreteur_de_commandes() {
        for list in [LINUX, MACOS, WINDOWS] {
            let mut ids = std::collections::HashSet::new();
            for s in list {
                assert!(ids.insert(s.id), "identifiant en double : {}", s.id);
                assert!(!["sh", "bash", "zsh", "cmd.exe", "sudo"].contains(&s.program), "{} : pas d'interpréteur", s.id);
                assert!(s.timeout_secs > 0 && s.timeout_secs <= 30);
            }
        }
    }

    #[test]
    fn powershell_en_lecture_seule() {
        // Uniquement des verbes de lecture : Get-, Select-, Format-, Sort-, ForEach-, Out-String.
        let verb = regex::Regex::new(r"\b([A-Z][a-z]+)-[A-Z][A-Za-z]+").unwrap();
        for s in WINDOWS {
            let script = s.args.last().unwrap();
            for c in verb.captures_iter(script) {
                assert!(["Get", "Select", "Format", "Sort", "ForEach", "Out"].contains(&&c[1]), "{} : verbe {} interdit", s.id, &c[1]);
            }
            assert!(s.args.contains(&"-NonInteractive"));
        }
    }

    #[test]
    fn affichage_de_la_commande() {
        assert_eq!(LINUX[0].display(), "uname -srm");
        assert!(WINDOWS[0].display().starts_with("PowerShell : Get-CimInstance"));
    }
}
