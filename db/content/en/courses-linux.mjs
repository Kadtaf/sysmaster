// Linux courses, English translation (the French course is the reference; see index.mjs).
export default {
  'linux-ligne-de-commande': {
    title: 'Linux: the command line, safely',
    summary: 'Find your way around, read permissions, understand processes and act without breaking anything: the reflexes that come before any administration.',
    modules: ['Find your way around', 'Processes and backups'],
    lessons: {
      arborescence: {
        title: 'The Linux file tree: what lives where',
        objectives: ['Place /etc, /var, /home, /usr and /tmp', 'Know where to look for a configuration or a log'],
        contentMd: `## Why it matters

On Linux, **everything is a file** and each kind of file has its place. Knowing where to look saves a great deal of time: a service's configuration is never in a random folder.

## How it is organised

| Folder | Contains | Example |
|---|---|---|
| \`/etc\` | the **configuration**, as text | \`/etc/ssh/sshd_config\` |
| \`/var\` | what **varies**: logs, databases, queues | \`/var/log\`, \`/var/lib/postgresql\` |
| \`/home\` | users' folders | \`/home/alice\` |
| \`/usr\` | programs installed by the system | \`/usr/bin/ls\` |
| \`/tmp\` | temporary files, often emptied at reboot | — |
| \`/proc\`, \`/sys\` | a **view of the kernel**, not real files | \`/proc/meminfo\` |

## When to use it

- A service misbehaves: its configuration is in \`/etc/<service>\`, its data in \`/var/lib/<service>\`.
- A disk is filling up: look at \`/var/log\` and \`/var/lib\` first.

## Risks

Do not edit files in \`/usr\` by hand: the package manager will overwrite them at the next update. Your settings go in \`/etc\`.

## Alternatives

\`man hier\` describes your distribution's complete file tree.`,
      },
      'lire-les-droits': {
        title: 'Read and fix permissions',
        objectives: ['Read a line of ls -l', 'Choose between chmod and chown to fix a “Permission denied”'],
        contentMd: `## Why

“Permission denied” is the most common error on Linux. It always has a precise explanation, readable in one line.

## How to read \`ls -l\`

\`\`\`
-rw-r----- 1 postgres postgres 4096 Mar  3 10:12 pg_hba.conf
│└┬┘└┬┘└┬┘   └──┬───┘ └──┬───┘
│ │  │  │      │        └ group
│ │  │  │      └ owner
│ │  │  └ others: no rights
│ │  └ group: read
│ └ owner: read, write
└ type: - file, d directory, l link
\`\`\`

For a **directory**, \`x\` means “traverse”: without it, no file inside can be reached, even a readable one.

## Diagnosis method

1. Who runs it? \`id\` (or \`ps -o user= -p PID\` for a service).
2. What does it ask for? Read, write, execute.
3. \`ls -ld\` on **every folder in the path**, then on the file.
4. Fix the smallest faulty element: the **owner** with \`chown\`, or the **permissions** with \`chmod\`.

## Risks

\`chmod 777\` “fixes” everything by opening everything: any compromised service can then modify the file. \`chown -R\` on the wrong path can break the system.

## Alternatives

To give access to one specific person without changing the group, **ACLs** (\`setfacl\`) are more precise.`,
      },
      'processus-et-signaux': {
        title: 'Processes and signals: stopping cleanly',
        objectives: ['Identify the process using a resource', 'Explain the difference between SIGTERM and SIGKILL'],
        contentMd: `## Why

A slow machine or a stuck program is dealt with by identifying **the** process at fault, not by restarting everything.

## How

1. **Identify**: \`ps aux --sort=-%cpu | head\` (or \`--sort=-%mem\`).
2. **Understand**: who owns it? Is it a service (\`systemctl status <pid>\` tells you)?
3. **Act** cleanly:
   - service → \`systemctl restart name\`;
   - other process → \`kill PID\` (SIGTERM), wait, check.

## SIGTERM or SIGKILL?

| Signal | Who acts | Consequence |
|---|---|---|
| SIGTERM (15) | the program | it closes its files, releases its locks, then stops |
| SIGKILL (9) | the kernel | immediate stop; nothing is cleaned up |

## Risks

- Stopping a process interrupts what it was doing: user sessions, jobs in progress.
- **-9** prevents any clean-up: locks and writes in progress can be left inconsistent. Only use it if SIGTERM had no effect, and never on a database.
- A PID can be reused: check it (\`ps -p PID -o cmd\`) just before acting.

## States to know

- **D**: blocked in the kernel (often a disk or a network share). Even -9 can do nothing: look for the I/O at fault.
- **Z**: zombie, already dead. Its parent has to reap it.

## Alternatives

\`top\` or \`htop\` to follow things live.`,
      },
      'sauvegarder-avant-modifier': {
        title: 'Back up before you change anything',
        objectives: ['Archive a configuration with tar before a change', 'Roll back in one command'],
        contentMd: `## Why

Most administration incidents come from a change. A 10-second copy allows an immediate rollback.

## How

\`\`\`bash
sudo tar -czf ~/nginx-$(date +%F-%H%M).tar.gz /etc/nginx
tar -tzf ~/nginx-*.tar.gz | head     # check the content
\`\`\`

Make the change, then **validate before reloading**: \`sudo nginx -t\` (most services have an equivalent).

Rollback:

\`\`\`bash
sudo tar -xzf ~/nginx-2026-11-23-1012.tar.gz -C /
sudo systemctl reload nginx
\`\`\`

## When

Before any change to \`/etc\`, before a major upgrade, before a script that writes many files.

## Risks

Extraction **overwrites** without asking. Always list an archive's content before extracting it, especially with \`-C /\`.

## Alternatives

\`etckeeper\` versions \`/etc\` with Git automatically: every change becomes a commit you can look at.`,
      },
    },
  },

  'linux-systemd': {
    title: 'Linux: services and systemd',
    summary: 'Units, dependencies, journald, diagnosing a service that will not start.',
    modules: ['Managing services'],
    lessons: {
      'systemctl-bases': {
        title: 'systemctl: start, stop, enable',
        objectives: ['Tell start and enable apart', 'Read the status of a failed unit'],
        contentMd: `
## Why

On Debian, Ubuntu, Fedora, Rocky or Arch, **systemd** starts and supervises services. Driving it properly avoids services that “worked before the reboot”.

## start ≠ enable

| Command | Effect | Survives a reboot? |
|---|---|---|
| \`systemctl start nginx\` | Starts now | No |
| \`systemctl enable nginx\` | Starts at the next boot | Yes, but not now |
| \`systemctl enable --now nginx\` | Both | Yes |

## Reading a status

\`\`\`
$ systemctl status nginx
● nginx.service - A high performance web server
     Active: failed (Result: exit-code) since …
    Process: 1234 ExecStartPre=/usr/sbin/nginx -t (code=exited, status=1/FAILURE)
\`\`\`

\`ExecStartPre … status=1\`: it is the **configuration check** that failed, not nginx itself. See the [systemctl](/commandes/linux-systemctl) entry.

## Risks

\`stop\` or \`restart\` on \`sshd\` or the network of a remote server can **cut your own access**. Prefer \`reload\` when the service supports it.

## Alternative

\`service nginx start\` still works (SysV compatibility) but hides the details: learn \`systemctl\`.
`,
      },
      'journalctl-diagnostic': {
        title: 'Understand why a service fails',
        objectives: ['Filter journald by unit, priority and boot', 'Go back to the first error, not the last'],
        contentMd: `
## Why

\`systemctl status\` only shows the last lines. The **cause** is often further up.

## How

\`\`\`
journalctl -u nginx -b --no-pager        # this boot, this unit
journalctl -u nginx -p err --since today  # errors only
journalctl -b -1 -p warning               # previous boot (after a crash)
\`\`\`

## Method

1. Find the **first** error message in time: the following ones are often its consequences.
2. Read it in full: file path, line number, permission denied…
3. Form a hypothesis **before** changing anything.

## When

On every service failure, and always after an unexpected reboot (\`-b -1\`).

## Risk

None: reading changes nothing. Be careful with shared logs, though: they can contain personal data.

## Alternative

On systems without a persistent journal, \`/var/log/syslog\` or \`/var/log/messages\`. See the [journalctl](/commandes/linux-journalctl) entry.
`,
      },
      'unite-personnalisee': {
        title: 'Write your first systemd unit',
        objectives: ['Write a minimal service unit', 'Choose a suitable restart policy'],
        contentMd: `
## Why

Starting a script with \`nohup … &\` survives neither a reboot nor a crash. A **unit** gives you: automatic start, restart, logs, resource limits.

## How

\`sudo systemctl edit --force --full monapp.service\`:

\`\`\`ini
[Unit]
Description=My application
After=network-online.target
Wants=network-online.target

[Service]
User=monapp
ExecStart=/opt/monapp/bin/serveur --port 8080
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
\`\`\`

Then \`sudo systemctl daemon-reload && sudo systemctl enable --now monapp\`.

## The choices explained

- \`User=monapp\`: never root without a reason (least privilege).
- \`Restart=on-failure\` rather than \`always\`: a deliberate stop does not restart the service.
- \`After=network-online.target\`: the application needs the network.

## Risk

\`Restart=always\` without \`RestartSec\` on a program that crashes immediately makes the service loop. systemd ends up giving up (\`start-limit-hit\`).

## Alternatives

A container (Docker, Podman) if the application has many dependencies; a systemd *timer* rather than cron for a scheduled task.
`,
      },
    },
  },

  'linux-reseau': {
    title: 'Linux: diagnosing the network',
    summary: 'A layer-by-layer method to find out whether the problem comes from the interface, the route, DNS or the service.',
    modules: ['Layer-by-layer method'],
    lessons: {
      'interface-et-route': {
        title: 'Interface, address and route',
        objectives: ['Check that an interface is up and has an address', 'Find the default route and the path a packet takes'],
        contentMd: `## Why

Before blaming the firewall or DNS, check the foundations: without an active interface and a route, nothing goes out.

## How, in order

\`\`\`bash
ip -br a                 # 1. interface UP with an address?
ip route                 # 2. a “default via …” line?
ip route get 1.1.1.1     # 3. path actually chosen
ping -c3 <gateway>       # 4. does the gateway answer?
\`\`\`

| Finding | Likely cause |
|---|---|
| Interface DOWN | cable, Wi-Fi, or interface disabled |
| No address | DHCP failure, missing configuration |
| No default route | gateway not configured |
| Silent gateway | local network, VLAN, equipment |

## When

At the very start of every network incident, even an “obvious” one.

## Risks

Reading costs nothing. Changing things (\`ip link set … down\`, \`ip route del\`) on the interface carrying your SSH session **cuts your access**. And these changes disappear at reboot.

## Alternatives

\`nmcli\` (NetworkManager) or \`networkctl\` (systemd-networkd) show the same thing and manage the **lasting** configuration.`,
      },
      'dns-ou-reseau': {
        title: 'DNS or network? Decide in two commands',
        objectives: ['Tell a DNS failure from a network failure', 'Read NXDOMAIN and SERVFAIL'],
        contentMd: `## Why

“The Internet is down” often means “names do not resolve”. The causes and the fixes are very different.

## How

\`\`\`bash
ping -c3 1.1.1.1          # does the network work?
dig +short exemple.fr     # does DNS answer?
dig @1.1.1.1 exemple.fr   # does another resolver answer?
\`\`\`

| IP | Local DNS | Public DNS | Conclusion |
|---|---|---|---|
| ✗ | ✗ | ✗ | network: check interface and route |
| ✓ | ✗ | ✓ | **local resolver** down or misconfigured |
| ✓ | ✗ | ✗ | the name does not exist, or the domain is down |

## Reading dig's answer

- **NOERROR** with no answer: the name exists, but not for this record type.
- **NXDOMAIN**: the name does not exist (typo, missing record).
- **SERVFAIL**: the server could not answer (DNSSEC, authoritative server unreachable).

## Where is the resolver configured?

\`resolvectl status\` on systems with systemd-resolved, otherwise \`/etc/resolv.conf\`.

## Risks

None for the diagnosis. Replacing a company server's resolver with a public DNS breaks the resolution of **internal** names.`,
      },
      'service-joignable': {
        title: 'Is the service listening?',
        objectives: ['Check a service’s port and listening address', 'Tell a stopped service from a closed firewall'],
        contentMd: `## Why

The network and DNS work, but the site does not answer. Three suspects remain: the service, its listening address, the firewall.

## How

\`\`\`bash
systemctl status nginx              # 1. is the service running?
sudo ss -tlnp 'sport = :443'        # 2. is it listening, and on which address?
curl -sv https://localhost/ -k      # 3. does it answer locally?
sudo ufw status  # or firewall-cmd --list-all   # 4. firewall
\`\`\`

| Finding | Conclusion |
|---|---|
| Service stopped | read \`journalctl -u nginx\` |
| Listening on 127.0.0.1 | it can only be reached locally: change the listening address |
| Answers locally, not from outside | firewall or cloud security group |

## When

After validating interface, route and DNS.

## Risks

Opening a port “to see” exposes the service to the Internet. Only open the port needed, and only to the addresses that need it.

## Alternatives

\`nc -zv host port\` tests a TCP port from another computer.`,
      },
    },
  },

  'linux-stockage': {
    title: 'Linux: full disk and storage',
    summary: 'Find what is filling a disk, free space without breaking anything, and stop it from happening again.',
    modules: ['Full disk'],
    lessons: {
      'disque-plein-methode': {
        title: 'Full disk: the df then du method',
        objectives: ['Identify the full partition', 'Work down to the folder responsible'],
        contentMd: `## Why

A full disk gives no warning: databases switch to read-only, logs stop, services fail with misleading messages.

## How

\`\`\`bash
df -h                                     # 1. which partition?
df -i                                     # 2. or is it the inodes?
sudo du -xh --max-depth=1 /var | sort -h  # 3. which folder?
\`\`\`

Repeat step 3 on the largest folder until you find the cause. The usual culprits:

- \`/var/log\`: logs not rotated;
- \`/var/lib/docker\`: images and stopped containers;
- \`/var/cache\`: downloaded packages;
- a dump file (\`core\`) or a forgotten backup.

## The trap: df and du disagree

A file that is **deleted but still open** keeps taking up space. \`sudo lsof +L1\` shows the process keeping it open; restart it cleanly.

## Risks

Deleting “whatever is big” without understanding can destroy a database. Never touch the files in \`/var/lib/postgresql\` or \`/var/lib/mysql\` by hand.

## Alternatives

\`ncdu\` offers interactive navigation through sizes.`,
      },
      'liberer-sans-casser': {
        title: 'Free up space without breaking anything',
        objectives: ['Clean logs, caches and images with the intended tools', 'Set a limit so it does not happen again'],
        contentMd: `## Why

Each kind of data has its own clean-up tool: it knows what is safe to delete, unlike \`rm\`.

## How

| Culprit | Safe clean-up | Prevention |
|---|---|---|
| journald | \`sudo journalctl --vacuum-size=500M\` | \`SystemMaxUse=500M\` in \`/etc/systemd/journald.conf\` |
| application logs | \`logrotate\` (check \`/etc/logrotate.d\`) | daily rotation and compression |
| apt cache | \`sudo apt clean\` | — |
| Docker | \`docker system df\` then \`docker image prune\` | limit the size of container logs |

## Real case

A web server stops on a Sunday. \`df -h\`: \`/\` at 100%. \`du\` leads to \`/var/log/nginx/access.log\`: 38 GB, rotation had been disabled. Immediate fix: \`sudo truncate -s 0\` on the log (and not \`rm\`, which leaves the file open by nginx). Lasting fix: re-enable logrotate.

## Risks

- \`docker system prune -a --volumes\` also deletes unused **volumes**, so data.
- \`rm\` on an open log frees nothing while the service is running.

## Alternatives

A monitoring alert at 80% usage avoids having to step in as an emergency.`,
      },
    },
  },

  'scripts-bash-production': {
    title: 'Bash scripts for production',
    summary: 'Write scripts that fail cleanly, can be rerun safely and leave readable traces.',
    modules: ['Failing cleanly', 'Rerunning safely'],
    lessons: {
      'mode-strict': {
        title: 'Strict mode: set -euo pipefail',
        objectives: ['Understand what each strict mode option changes'],
        contentMd: `## Why
A script that carries on after an error can do far more damage than the error itself.

## How
\`\`\`bash
set -euo pipefail
\`\`\`
- \`-e\`: stop at the first failing command;
- \`-u\`: an undefined variable is an error;
- \`-o pipefail\`: a pipeline fails if any of its commands fails.`,
      },
      'nettoyer-avec-trap': {
        title: 'Clean up with trap',
        objectives: ['Release temporary files and locks even when an error occurs'],
        contentMd: `## Why
A forgotten temporary file fills the disk; a forgotten lock blocks the next run.

## How
\`\`\`bash
tmp=$(mktemp)
trap 'rm -f "$tmp"' EXIT
\`\`\``,
      },
      idempotence: {
        title: 'Idempotent scripts',
        objectives: ['Write a script that can be rerun without risk'],
        contentMd: `## Why
A script rerun after a failure must neither duplicate nor break what it has already done.

## How
Check the state before acting: \`mkdir -p\`, \`grep -q … || echo … >>\`, \`id -u name || useradd name\`.`,
      },
    },
  },
};
