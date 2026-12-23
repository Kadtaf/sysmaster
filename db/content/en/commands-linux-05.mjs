// Linux command sheets (nft to resolvectl), English translation (French is the reference; see index.mjs).
export default {
  'linux-nft': {
    summary: 'Configures nftables, the Linux kernel firewall: tables, chains, and filtering and address translation rules.',
    history: 'nftables was merged into kernel 3.13 (2014) to replace iptables, ip6tables and ebtables with a single tool. It is the default firewall on recent Debian, RHEL and Ubuntu.',
    internals: 'Rules are compiled into instructions run by a small virtual machine in the kernel. A table groups chains; a filter chain attached to a hook (input, forward, output) applies its rules in order, then its default policy. nft -f loads a rules file in a single atomic transaction.',
    syntax: 'sudo nft list ruleset | sudo nft add rule table chain expression | sudo nft -f file',
    why: 'Control exactly what goes in and out of a machine, beyond what ufw or firewalld allow, for example for a gateway or a router.',
    whenToUse: 'For complex rules or on a system without a front end. If ufw or firewalld is in place, go through them, otherwise their rules and yours contradict each other.',
    context: 'Root. Rules typed by hand are lost at reboot unless they are saved (/etc/nftables.conf and the nftables service).',
    bestPractices: [
      'Write the rules in a file and check it with nft -c -f file before loading it.',
      'Allow established connections and SSH before any drop policy.',
      'Plan an automatic rollback during remote tests (for example reloading the old file, scheduled in 5 minutes).',
      'Save the current state: nft list ruleset > backup.nft',
    ],
    commonErrors: [
      { cause: 'The given table or chain does not exist.', fix: 'List what exists with nft list ruleset, then create the table and chain, or fix their name.' },
      { error: 'SSH access lost after loading the rules', cause: 'drop policy with no rule for port 22 or for established connections.', fix: 'From the console, reload the backup (nft -f backup.nft) and fix the file.' },
    ],
    risks: [
      'nft list ruleset only reads.',
      'A drop policy on the input chain with no SSH rule, or a flush ruleset on a remote machine, cuts access immediately.',
      'An overly broad accept rule placed before the others cancels all the filtering that follows.',
    ],
    parameters: [
      'Shows every loaded rule.',
      ['-c -f file', 'Checks a rules file without loading it.'],
      ['-f file', 'Loads a rules file in one transaction.'],
      'Adds a rule at the end of a chain.',
      'Deletes every rule.',
    ],
    examples: [
      { title: 'Load a filtering policy safely', explanation: 'The backup lets you go back, -c catches syntax errors without applying anything, and the final read confirms the rules actually active.' },
    ],
    alternatives: {
      'linux-ufw': 'For simple filtering on Ubuntu and Debian.',
      'windows-netsh-advfirewall': 'The equivalent for the Windows firewall.',
    },
  },

  'linux-nmcli': {
    summary: 'Drives NetworkManager from the command line: connections, IP addresses, DNS, Wi-Fi.',
    history: 'Shipped with NetworkManager since 2010, it is the standard network configuration tool on Red Hat, Fedora and many Ubuntu desktops.',
    internals: 'nmcli talks to the NetworkManager daemon over D-Bus. A “connection” is a saved profile (in /etc/NetworkManager/system-connections) that you activate on an interface; changing the profile only takes effect after it is reactivated.',
    syntax: 'nmcli [general|device|connection] [status|show|modify|up|down] …',
    why: 'Configure a static address or DNS persistently, without editing files by hand, on systems managed by NetworkManager.',
    whenToUse: 'When NetworkManager manages the network (nmcli general status answers). On an Ubuntu server managed by netplan and systemd-networkd, edit netplan instead. For a diagnosis that changes nothing, ip is enough.',
    context: 'Reading is open to everyone; changes require root (or a polkit authorisation).',
    bestPractices: [
      'Keep a fallback console (hypervisor, hosting provider) before changing the administration interface.',
      'Chain modify and up in the same command to limit the interruption.',
      'Re-read the profile with nmcli connection show name before activating it.',
    ],
    commonErrors: [
      { error: 'The new address is not taken into account', cause: 'The profile was changed but not reactivated.', fix: 'sudo nmcli connection up name (or restart the interface).' },
      { cause: 'The profile is tied to an interface name that does not exist on this machine.', fix: 'Check the names with nmcli device, then fix connection.interface-name.' },
    ],
    risks: [
      'status and show only read.',
      'A wrong address or gateway makes the machine unreachable as soon as the profile is reactivated.',
      'connection down on the interface your SSH session uses cuts remote access immediately.',
    ],
    parameters: [
      'State of each interface and active profile.',
      ['connection show [name]', 'Lists the profiles, or details one.'],
      ['connection modify name ipv4.addresses … ipv4.method manual', 'Changes a profile (address, gateway, DNS).'],
      ['connection up name', 'Activates or reactivates a profile.'],
      ['connection down name', 'Deactivates a profile.'],
    ],
    examples: [
      { title: 'Switch an interface to a static address', explanation: 'The profile is changed and reactivated in one go. If you are connected through this interface, the session drops if the address changes: have the console ready.' },
    ],
    alternatives: {
      'linux-ip': 'For a diagnosis or a temporary setting, without a persistent profile.',
      'linux-ping': 'To check connectivity after the change.',
    },
  },

  'linux-nohup': {
    summary: 'Runs a command that keeps running after the terminal is closed or the SSH session drops.',
    history: 'Present since the first Unix systems. Its name comes from the SIGHUP signal (“hang up”) sent to processes when the terminal closes.',
    internals: 'nohup makes the command ignore SIGHUP and, if the output is a terminal, redirects it to nohup.out. Combined with &, the process runs in the background and survives the disconnection.',
    syntax: 'nohup command > log.log 2>&1 &',
    why: 'A copy or migration lasting several hours should not stop because the Wi-Fi or VPN connection dropped.',
    whenToUse: 'For a long, one-off task. To come back and check progress, tmux or screen are more comfortable; for a permanent service, a systemd unit.',
    context: 'Available everywhere, no special rights.',
    bestPractices: [
      'Always redirect the output to an explicit log.',
      'Note the PID shown ($!) so you can follow or stop the task.',
      'Prefer tmux for a task you want to be able to take back control of.',
    ],
    commonErrors: [
      { error: 'The task stopped anyway at disconnection', cause: 'Started without nohup, or systemd-logind kills the session’s processes when it closes (KillUserProcesses=yes).', fix: 'Use nohup or tmux; in the second case, start the task with systemd-run --user --scope or enable loginctl enable-linger.' },
    ],
    risks: [
      'The command continues unsupervised: an error is only visible in its log.',
      'A task forgotten in the background can keep writing, using memory or locking a file for days.',
    ],
    parameters: [
      ['command', 'The command to protect from SIGHUP.'],
      ['> file 2>&1', 'Redirects output and errors to a log (shell redirection).'],
      'Runs in the background (shell operator).',
    ],
    examples: [
      { title: 'Start a long copy that survives an SSH drop', explanation: 'The copy continues even if the session drops; the log and PID let you follow progress and check the result when you reconnect.' },
    ],
    alternatives: {
      'linux-systemctl': 'For a permanent job, better managed as a service.',
      'linux-ps': 'To find a task started in the background.',
    },
  },

  'linux-openssl': {
    summary: 'TLS toolbox: check a server’s certificate, read a certificate, generate a key or a certificate request.',
    history: 'Derived from SSLeay (Eric Young and Tim Hudson, 1995), OpenSSL was born in 1998. The Heartbleed flaw (2014) led to more funding and auditing.',
    internals: 'openssl is a set of subcommands on top of the libssl/libcrypto library. s_client opens a real TLS connection and shows the certificate chain received; x509 decodes a certificate; req and genpkey produce keys and signing requests.',
    syntax: 'openssl <s_client|x509|req|genpkey|verify> [options]',
    why: 'Most HTTPS errors (expired certificate, incomplete chain, wrong name) can be read directly in what the server sends. openssl shows it without a browser.',
    whenToUse: 'To diagnose a certificate, check an expiry date or prepare a certificate. For a simple HTTP test, curl -v is often enough; to get a public certificate, an ACME client (certbot) automates everything.',
    context: 'Available almost everywhere. No special rights, except to read protected private keys.',
    bestPractices: [
      'Pass -servername with s_client: without SNI, the server may send another certificate.',
      'Protect private keys: chmod 600, never in a repository.',
      'Monitor expiry dates rather than discovering them on the day.',
    ],
    commonErrors: [
      { cause: 'The server does not send the intermediate certificate, or the authority is unknown to the client.', fix: 'Configure the server with the full chain (fullchain); for an internal authority, pass -CAfile.' },
      { error: 'The site presents another domain’s certificate', cause: 'Several sites on the same address and a request without SNI, or the wrong configuration block.', fix: 'Test again with -servername; if the problem persists, fix the virtual server concerned.' },
    ],
    risks: [
      's_client, x509 -noout and verify only read.',
      'Writing a key with -out over an existing file overwrites the old one: the associated certificate becomes unusable.',
      'A private key generated without protection and left readable (644 permissions, Git repository) lets anyone impersonate the server.',
    ],
    parameters: [
      ['s_client -connect host:443', 'Opens a TLS connection and shows the chain received.'],
      ['-servername name', 'Sends the requested name (SNI).'],
      'Reads a certificate’s validity dates and subject.',
      ['genpkey -out key', 'Generates a private key.'],
      'Creates a signing request (CSR).',
    ],
    examples: [
      { title: 'When does the site’s certificate expire, and is the chain complete?', explanation: 'notAfter gives the expiry date; the issuer and s_client’s “Verify return code” line tell you whether the chain is recognised.' },
    ],
    alternatives: {
      'linux-curl': 'To test the site end to end (curl -v also shows the TLS negotiation).',
    },
  },

  'linux-passwd': {
    summary: 'Changes an account’s password, and lets root lock it or force a change.',
    history: 'Present since the first Unix systems. Password hashes moved from /etc/passwd to /etc/shadow in the late 1980s.',
    internals: 'passwd goes through PAM, which applies the configured complexity rules, computes a salted hash (yescrypt or SHA-512 depending on the distribution) and writes it to /etc/shadow. The plain-text password is never stored.',
    syntax: 'passwd [options] [name]',
    why: 'Change a compromised or initial password, or require a user to choose their own at first login.',
    whenToUse: 'For local accounts. Directory accounts (LDAP, Active Directory) are changed in the directory. For SSH access, prefer keys to passwords.',
    context: 'Anyone can change their own password; changing someone else’s or using -l, -u, -e requires root.',
    bestPractices: [
      'For a new account, set a temporary password then force a change with passwd -e.',
      'Send a temporary password through a different channel from the user name.',
      'Check an account’s state with passwd -S.',
    ],
    commonErrors: [
      { cause: 'The PAM rules (pwquality) refuse a password that is too similar, too short or too simple.', fix: 'Choose a longer, different passphrase; the rules are in /etc/security/pwquality.conf.' },
    ],
    risks: [
      'Changing your own password: think of the services that used it (mounts, scripts).',
      'Locking (-l) the wrong account blocks a person or a service; root can end up locked out if it has no other way to log in.',
    ],
    parameters: [
      ['(no option)', 'Changes the current user’s password, or name’s for root.'],
      'Expires the password: change required at next login.',
      'Locks or unlocks the password.',
      'Shows the password’s state (active, locked, last change date).',
    ],
    examples: [
      { title: 'Reset an account with a required change', explanation: 'The temporary password works only once: the user must choose a new one at login. -S confirms the state.' },
    ],
    alternatives: {
      'linux-usermod': 'To disable an account completely, SSH keys included (--expiredate).',
      'linux-ssh': 'To log in with a key rather than a password.',
    },
  },

  'linux-ping': {
    summary: 'Sends ICMP “echo” packets to a machine and measures response time and losses.',
    history: 'Written by Mike Muuss in 1983, named after the sound of a sonar. The Linux version is part of iputils.',
    internals: 'ping sends an ICMP Echo Request packet and waits for the Echo Reply. It shows each packet’s round-trip time, then a summary: losses, minimum, average and maximum time, and deviation (mdev).',
    syntax: 'ping [-c count] [-i interval] [-4|-6] host',
    why: 'Check in a few seconds that a machine is reachable, that the name resolves, and whether the link loses packets or has varying latency.',
    whenToUse: 'At the start of a network diagnosis. A failed ping does not prove the machine is off: many firewalls block ICMP. To test a service, use curl or a port test.',
    context: 'Available everywhere. On recent distributions, no root needed (unprivileged ICMP sockets or a capability granted to the binary).',
    bestPractices: [
      'Always limit it with -c: without it, ping runs until Ctrl+C.',
      'Test in order: gateway, DNS, then the Internet, to locate the failure.',
      'Look at mdev and the losses, not just the average time: an unstable link shows up there.',
    ],
    commonErrors: [
      { cause: 'The name does not resolve: a DNS problem, not necessarily a network one.', fix: 'Test with the IP address; if it responds, diagnose the resolution with dig.' },
      { cause: 'The gateway or the local machine finds no path (machine off on the same network, wrong route).', fix: 'Check the address, ip route and the gateway; test the gateway itself.' },
    ],
    risks: [
      'A few test packets, with no effect on the target machine.',
      'A very short interval (-i 0.01, -f as root) sends a flood that can saturate a slow link or be taken for an attack.',
    ],
    parameters: [
      'Sends N packets, then stops.',
      ['-i seconds', 'Interval between two packets (minimum 0.2 s without root).'],
      'Forces IPv4 or IPv6.',
      ['-s size', 'Data size, useful to test the MTU with -M do.'],
      ['-W seconds', 'Time to wait for a reply.'],
    ],
    examples: [
      { title: 'Locate an Internet access failure', explanation: 'Each step isolates one link: local network, Internet exit, then DNS. The first that fails points to the culprit.' },
    ],
    alternatives: {
      'linux-dig': 'When the name does not resolve.',
      'linux-curl': 'To test a web service when ICMP is filtered.',
      'windows-ping': 'The equivalent on Windows.',
    },
  },

  'linux-pkill': {
    summary: 'Sends a signal to processes chosen by name or other criteria; pgrep, its twin, only lists them.',
    history: 'Appeared in Solaris 7 (1998), taken up by procps on Linux.',
    internals: 'pgrep and pkill walk /proc and compare the name (or the full command line with -f) with a regular expression. pkill then sends the requested signal (SIGTERM by default) to each process found.',
    syntax: 'pgrep -a pattern   |   pkill [-signal] [-u user] [-f] pattern',
    why: 'Stop a stuck process without looking up its number, or ask a program to reload its configuration (HUP signal).',
    whenToUse: 'For processes that are not systemd services. For a service, systemctl stop or reload; for a single process known by its PID, kill.',
    context: 'You can only signal your own processes, unless you are root.',
    bestPractices: [
      'Always run pgrep -a with the same pattern first to see what will be affected.',
      'Anchor the pattern (^name$) or give the user (-u).',
      'Try SIGTERM before -9.',
      'Prefer systemctl for services.',
    ],
    commonErrors: [
      { error: 'The process restarts right after pkill', cause: 'It is managed by systemd or a supervisor that restarts it.', fix: 'Stop the service with systemctl stop rather than the process.' },
    ],
    risks: [
      'pgrep only lists.',
      'An overly broad pattern hits other processes: pkill -f python stops every Python program on the machine, system tools included.',
      'Signal -9 (KILL) does not let the program save its work or clean up its files.',
    ],
    parameters: [
      'Also shows the command line.',
      'Compares with the full command line, not just the name.',
      ['-u user', 'Limits to an account’s processes.'],
      'Often requests a configuration reload.',
      'Immediate stop, without clean-up.',
    ],
    examples: [
      { title: 'Stop stuck exports started by a service account', explanation: 'The same pattern is first displayed, then used: only that account’s processes for that script are stopped, cleanly (SIGTERM).' },
    ],
    alternatives: {
      'linux-kill': 'For a process known by its PID.',
      'linux-systemctl': 'To stop or reload a service.',
    },
  },

  'linux-ps': {
    summary: 'Shows running processes: ID (PID), owner, CPU and memory usage, command run.',
    history: 'Present since Unix V4. Linux accepts two inherited syntaxes: BSD (ps aux) and System V (ps -ef).',
    internals: 'ps reads /proc/<pid>/stat, status and cmdline for each process. It is a snapshot at a given moment, not continuous monitoring.',
    syntax: 'ps aux   |   ps -eo pid,user,%cpu,%mem,cmd --sort=-%cpu',
    why: 'Find out what is really running: is a service started, under which account, and who uses the CPU or memory?',
    whenToUse: 'When a machine is slow, to check that a service is running, or to find the PID to stop. To follow changes over time, use top or htop.',
    context: 'No special rights to read the list; some details of other users’ processes may be hidden (/proc hidepid option).',
    bestPractices: [
      'Sort by usage: ps aux --sort=-%mem | head.',
      'To look for a process, prefer pgrep -a name to ps | grep, which finds itself.',
    ],
    risks: [
      'Read only. Just do not share publicly an output that might contain passwords passed as arguments.',
    ],
    parameters: [
      'Every process of every user, with CPU and memory (BSD syntax).',
      'Every process with the parent PID (System V syntax), useful to see who started what.',
      ['-o columns', 'Chooses the columns shown.'],
      'Sorts by CPU, highest first.',
    ],
    examples: [
      { title: 'The five processes using the most memory', explanation: 'The RSS column is the physical memory actually used, in KiB. It is the first thing to look at when the kernel kills processes (OOM).' },
    ],
    alternatives: {
      'linux-kill': 'To stop a process once identified.',
      'linux-systemctl': 'For the state of a service managed by systemd, with its latest logs.',
    },
  },

  'linux-renice': {
    summary: 'Changes the priority of a running process; nice starts a command directly with a given priority.',
    history: 'nice has existed since Unix Version 4 (1973), renice since 4.2BSD (1983).',
    internals: 'The “nice” value goes from -20 (highest priority) to 19 (most self-effacing). The scheduler gives “nice” processes less CPU time when the CPU is contended; if it is free, they run normally. ionice plays the same role for disks.',
    syntax: 'nice -n 10 command   |   renice -n 10 -p PID',
    why: 'Let a compression, a backup or a calculation run without slowing down the application users are waiting for.',
    whenToUse: 'For a heavy but non-urgent task. For a service, set Nice= and IOSchedulingClass= in its systemd unit.',
    context: 'Anyone can lower their processes’ priority; raising it (negative value) requires root.',
    bestPractices: [
      'Prefer lowering the priority of background tasks rather than raising the application’s.',
      'Combine with ionice -c3 for a task that mostly uses the disk.',
      'Check the applied value in the NI column of top or ps.',
    ],
    commonErrors: [
      { cause: 'Attempt to raise the priority (lower value) without being root.', fix: 'Use sudo if justified, or rather lower the priority of the other tasks.' },
    ],
    risks: [
      'Lowering a task’s priority only slows it down when the CPU is busy.',
      'Giving a process a very high priority (-20) can starve the rest of the system, including your session, of CPU.',
    ],
    parameters: [
      ['-n value', 'Nice value (-20 to 19).'],
      'Target process (renice).',
      ['-u user', 'Every process of an account (renice).'],
    ],
    examples: [
      { title: 'Start a backup without bothering users', explanation: 'The compression only takes the CPU and disk when they are free; the application stays responsive.' },
      { title: 'Calm down a task already running', explanation: 'We lower the priority of the copy in progress without interrupting it.' },
    ],
    alternatives: {
      'linux-top': 'To see priority values (NI column) and the load.',
      'linux-systemctl': 'To set a service’s priority permanently.',
    },
  },

  'linux-resolvectl': {
    summary: 'Shows and tests DNS resolution managed by systemd-resolved: servers used per interface, cache, queries.',
    history: 'Shipped with systemd-resolved (2016), used by default on Ubuntu and Fedora. It replaces systemd-resolve.',
    internals: 'On these systems, /etc/resolv.conf points to a local resolver (127.0.0.53). systemd-resolved then picks the DNS servers according to the interface and the domain (VPN, corporate network), and caches the answers.',
    syntax: 'resolvectl status | resolvectl query name | sudo resolvectl flush-caches',
    why: 'When a name only resolves one way (with or without the VPN), find out which DNS server is actually queried for which domain.',
    whenToUse: 'On systems using systemd-resolved. To query a specific server and see the raw answer, dig.',
    context: 'Reading needs no rights; clearing the cache requires root.',
    bestPractices: [
      'Start with resolvectl status to see each interface’s servers and domains.',
      'Compare resolvectl query (the system’s path) with dig @server (a specific server).',
      'Do not edit /etc/resolv.conf by hand: the system manages it.',
    ],
    commonErrors: [
      { error: 'Internal names no longer resolve when the VPN is active', cause: 'The VPN does not declare the internal domain, or its DNS servers are not tied to that domain.', fix: 'Check the VPN interface’s “DNS Domain” entries in resolvectl status, and fix the VPN configuration.' },
    ],
    risks: [
      'status and query only read.',
      'flush-caches clears the cache: the next resolutions are slightly slower, with no other effect.',
    ],
    parameters: [
      'DNS servers and domains per interface.',
      ['query name', 'Resolves a name as the system would.'],
      'Cache statistics.',
      'Clears the local DNS cache.',
    ],
    examples: [
      { title: 'The internal site no longer opens from this machine', explanation: 'We see which server the system queries for this domain, then compare with the answer from the company’s DNS server: if only the latter answers, the local configuration is at fault.' },
    ],
    alternatives: {
      'linux-dig': 'To query a specific DNS server and see the detailed answer.',
      'windows-resolve-dnsname': 'The equivalent on Windows.',
    },
  },
};
