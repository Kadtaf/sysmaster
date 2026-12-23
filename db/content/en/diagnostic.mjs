// Diagnostic engine knowledge, English translation (the French knowledge is the reference).
// Only the wording is translated: codes, probabilities, risks, regular expressions and the order of
// the action plan stay those of the French cause. Commands inside a step are kept as they are.
// Synonyms are the English words people use to describe the symptom; the French synonyms stay
// active too, because logs and pasted messages mix both languages.

export const symptoms = {
  // Windows
  after_bios_change: { label: 'After a BIOS/UEFI or overclocking change', synonyms: ['bios', 'uefi', 'overclock', 'xmp', 'expo profile'] },
  after_driver_update: { label: 'Started after a driver or Windows update', synonyms: ['driver update', 'windows update', 'after updating', 'new driver', 'after the update'] },
  bsod: { label: 'Blue screen before the restart', synonyms: ['blue screen', 'bsod', 'stop code', 'bugcheck'] },
  loud_fans: { label: 'Loud fans or a very hot PC', synonyms: ['fans', 'loud fan', 'noisy', 'overheat', 'too hot', 'very hot', 'gets hot', 'running hot'] },
  no_display_beep: { label: 'Beeps at startup or no display', synonyms: ['beep', 'beeps', 'no display', 'no picture', 'black screen', 'no signal'] },
  random_freeze: { label: 'Random freezes', synonyms: ['freeze', 'freezes', 'frozen', 'hangs', 'stuck', 'locks up'] },
  reboot_under_load: { label: 'Restarts during a game or a heavy task', synonyms: ['while gaming', 'in game', 'under load', 'rendering', 'compiling', 'gaming', 'playing'] },
  unexpected_reboot: { label: 'The PC restarts on its own', synonyms: ['restarts by itself', 'restarts on its own', 'reboots', 'random restart', 'reboot loop', 'restarts randomly'] },

  // Linux
  linux_after_config_change: { label: 'Started after a configuration change', synonyms: ['after changing', 'i changed', 'i edited', 'config change', 'changed the configuration', 'after editing', 'modified the config'] },
  linux_after_upgrade: { label: 'Started after a package update', synonyms: ['apt upgrade', 'dnf update', 'after the upgrade', 'after updating', 'after the update', 'upgraded', 'updated packages'] },
  linux_disk_full: { label: '“No space left on device” or full disk', synonyms: ['no space left', 'disk full', 'full disk', 'out of space', 'partition full', '100%'] },
  linux_dns_fail: { label: 'Host names no longer resolve', synonyms: ['temporary failure in name resolution', 'could not resolve', 'name resolution', 'dns', 'unknown host', 'cannot resolve'] },
  linux_permission_denied: { label: '“Permission denied” in the messages', synonyms: ['permission denied', 'access denied', 'operation not permitted', 'eacces', 'not allowed'] },
  linux_port_in_use: { label: '“Address already in use” at startup', synonyms: ['address already in use', 'port already in use', 'port in use', 'bind failed', 'eaddrinuse'] },
  linux_process_killed: { label: 'A process gets killed for no visible reason', synonyms: ['killed', 'oom', 'stops by itself', 'dies', 'disappears', 'got killed', 'crashes'] },
  linux_readonly_fs: { label: 'File system switched to read-only', synonyms: ['read-only file system', 'read only', 'readonly', 'remounted read-only'] },
  linux_service_failed: { label: 'A service does not start or has failed', synonyms: ['failed', 'does not start', "doesn't start", 'won’t start', "won't start", 'inactive (dead)', 'fails to start', 'service failed', 'start request repeated too quickly'] },
  linux_slow: { label: 'The server is very slow, high load', synonyms: ['very slow', 'slow', 'sluggish', 'load average', 'high load', 'cpu at 100', 'lagging'] },
  linux_ssh_unreachable: { label: 'Cannot connect over SSH', synonyms: ['ssh', 'connection refused', 'connection timed out', 'cannot connect', "can't connect", 'unable to connect'] },
  linux_swapping: { label: 'The machine is using a lot of swap', synonyms: ['swap', 'swapping', 'memory full', 'out of memory', 'ram full', 'no memory left'] },

  // Docker
  docker_after_image_update: { label: 'Started after an image update', synonyms: ['new version', 'new image', 'image update', 'after the pull', 'after pulling', 'new tag', 'latest'] },
  docker_data_lost: { label: 'Data gone after recreating the container', synonyms: ['data lost', 'data is gone', 'data gone', 'lost my data', 'empty database', 'database is empty', 'everything is gone', 'recreated'] },
  docker_dependency_refused: { label: 'The service cannot reach its database or another container', synonyms: ['econnrefused', 'could not connect', 'database not ready', 'connection refused', 'depends_on', 'cannot find the database', 'getaddrinfo'] },
  docker_exits_at_start: { label: 'The container stops as soon as it starts', synonyms: ['exited', 'exits immediately', 'stops immediately', 'stops right away', 'exit code', "doesn't stay up", 'does not start', "won't start"] },
  docker_no_space: { label: 'No space left for Docker', synonyms: ['no space left', 'out of space', 'disk full', '/var/lib/docker'] },
  docker_pull_fails: { label: 'The image does not download', synonyms: ['pull', 'manifest unknown', 'pull access denied', 'image not found', 'toomanyrequests', 'cannot download', "can't pull"] },
  docker_restart_loop: { label: 'The container keeps restarting', synonyms: ['restart loop', 'restarting', 'keeps restarting', 'crashloop', 'restarts constantly', 'restarts all the time'] },
  docker_slow_memory: { label: 'Slow container or high memory use', synonyms: ['slow', 'memory', 'high memory', 'sluggish', 'docker stats'] },
  docker_unreachable: { label: 'The container’s service cannot be reached from the host', synonyms: ['unreachable', 'not reachable', 'connection refused', 'empty reply', 'not responding', 'no response', 'localhost:'] },
};

export const causes = {
  // Windows
  bios_settings: {
    label: 'Unstable BIOS/UEFI settings',
    explanation: 'Overclocking, undervolting or a memory profile that is too aggressive make the machine unstable.',
    actionPlan: [
      { step: 'Load the BIOS defaults (Load Optimized Defaults)', why: 'Get back to a stable baseline' },
      { step: 'Update the BIOS if a stability fix exists', why: 'Fixes known bugs' },
    ],
    rules: {
      after_bios_change: 'Direct correlation.',
      bsod: 'WHEA_UNCORRECTABLE_ERROR is common with overclocking.',
      no_display_beep: 'A memory setting (XMP profile, frequency) or a voltage that is too aggressive prevents booting: the motherboard reports it with beeps.',
      reboot_under_load: 'Overclocking that is unstable under load.',
      unexpected_reboot: 'Configuration instability.',
    },
    evidence: { 'WHEA-Logger': 'WHEA-Logger' },
  },
  driver_fault: {
    label: 'Faulty driver',
    explanation: 'A kernel-mode driver causes a fatal error (blue screen); if automatic restart is on, the blue screen goes unnoticed.',
    actionPlan: [
      { step: 'Turn off automatic restart (Advanced system settings)', why: 'To read the stop code' },
      { step: 'Analyse the files in C:\\Windows\\Minidump', why: 'Identifies the faulty driver' },
      { step: 'Roll back to the previous driver version', why: 'Undoes the likely cause' },
    ],
    rules: {
      after_driver_update: 'Strong correlation in time.',
      bsod: 'Most common cause of blue screens.',
      loud_fans: 'Weakly related.',
      random_freeze: 'A driver hangs.',
      reboot_under_load: 'The graphics driver is heavily used in games.',
      unexpected_reboot: 'Blue screen followed by an automatic restart.',
    },
    evidence: { 'BugCheck pilote': 'Driver BugCheck' },
  },
  overheating: {
    label: 'Overheating',
    explanation: 'The processor or graphics card goes over its temperature limit: the motherboard cuts the power to avoid damage.',
    actionPlan: [
      { step: 'Measure temperatures under load (HWiNFO)', why: 'Confirm before taking anything apart' },
      { step: 'Dust the fans and heatsinks', why: 'Dust is the leading cause of overheating' },
      { step: 'Replace the thermal paste if the PC is more than 4 years old', why: 'It dries out and conducts heat poorly' },
    ],
    rules: {
      after_driver_update: 'Unrelated.',
      bsod: 'Rare: a thermal shutdown usually does not produce a blue screen.',
      loud_fans: 'Direct sign of high heat dissipation.',
      random_freeze: 'Extreme throttling.',
      reboot_under_load: 'Heat rises with the load.',
      unexpected_reboot: 'Thermal protection shutdown.',
    },
    evidence: { 'Thermal shutdown': 'Thermal shutdown' },
  },
  psu_failure: {
    label: 'Failing or undersized power supply',
    explanation: 'Under load, a weak or ageing power supply no longer delivers a stable voltage: a sudden cut, with no blue screen (Event ID 41 Kernel-Power).',
    actionPlan: [
      { step: 'Check for Event ID 41 in Event Viewer', why: 'Sign of a power cut without a clean shutdown' },
      { step: 'Work out the power the configuration needs', why: 'Rule out an undersized supply' },
      { step: 'Test with a power supply known to work', why: 'The only conclusive test' },
    ],
    rules: {
      bsod: 'A power cut leaves no time for a blue screen.',
      loud_fans: 'Weakly related.',
      no_display_beep: 'Not enough power during POST.',
      reboot_under_load: 'Power draw rises with the load.',
      unexpected_reboot: 'Voltage drop.',
    },
    evidence: { 'Kernel-Power 41': 'Kernel-Power 41' },
  },
  ram_fault: {
    label: 'Faulty memory (RAM)',
    explanation: 'Memory errors corrupt kernel data: varied blue screens, freezes and random restarts.',
    actionPlan: [
      { step: 'Run MemTest86 for several passes', why: 'Errors are sometimes intermittent' },
      { step: 'Turn off the XMP/EXPO profile', why: 'Unstable memory overclocking looks like faulty RAM' },
      { step: 'Test the memory sticks one at a time', why: 'Isolate the faulty stick' },
    ],
    rules: {
      after_bios_change: 'XMP profile turned on.',
      bsod: 'Blue screens with varied codes.',
      loud_fans: 'Unrelated.',
      no_display_beep: 'Beep codes often point to memory.',
      random_freeze: 'Memory corruption.',
      reboot_under_load: 'More memory accesses.',
      unexpected_reboot: 'Fatal memory corruption.',
    },
    evidence: { MEMORY_MANAGEMENT: 'MEMORY_MANAGEMENT' },
  },
  windows_update: {
    label: 'Scheduled Windows update',
    explanation: 'Windows restarts to install updates outside active hours: this is not a fault.',
    actionPlan: [
      { step: 'Look at the Windows Update history', why: 'Check whether it matches the restarts' },
      { step: 'Set the active hours', why: 'Avoid restarts while the PC is in use' },
    ],
    rules: {
      after_driver_update: 'Updates often come together.',
      bsod: 'An update restart is clean.',
      reboot_under_load: 'Independent of the load.',
      unexpected_reboot: 'Scheduled restart.',
    },
    evidence: { 'Redémarrage Windows Update': 'Windows Update restart' },
  },

  // Linux
  linux_config_syntax: {
    label: 'Error in a configuration file',
    explanation: 'The service reads its configuration again when it starts or reloads; a badly written directive (missing semicolon, unknown option, wrong path) makes it refuse to start. It is the most common cause of a service failing right after a change.',
    actionPlan: [
      { step: 'Read the last lines of the service’s log: journalctl -u <service> -n 50', why: 'The service almost always names the faulty file and line.' },
      { step: 'Validate the configuration with the service’s own tool (nginx -t, apachectl configtest, sshd -t…)', why: 'Confirms the error without touching the running service.' },
      { step: 'Fix, validate again, then reload (systemctl reload) rather than restart', why: 'A reload keeps the old configuration if the new one is rejected.' },
    ],
    rules: {
      linux_after_config_change: 'The failure directly follows a change: it is the first suspect.',
      linux_after_upgrade: 'An update can replace a directive or make it obsolete.',
      linux_port_in_use: 'Rare: a syntax error is reported before the ports are opened.',
      linux_service_failed: 'A service that does not understand its configuration refuses to start.',
      linux_ssh_unreachable: 'An error in sshd_config prevents sshd from restarting.',
    },
    evidence: { 'Erreur de syntaxe de configuration': 'Configuration syntax error', 'nginx [emerg]': 'nginx [emerg]' },
  },
  linux_disk_full: {
    label: 'Full partition',
    explanation: 'When a partition is full, writes fail: logs, temporary files, databases. Services stop or refuse to start, often with “No space left on device”. Exhausted inodes (many small files) give the same message with free space left.',
    actionPlan: [
      { step: 'Measure space and inodes: df -h then df -i', why: 'Know which partition is full, and whether it is bytes or inodes.' },
      { step: 'Find what takes the space: du -xh --max-depth=1 / | sort -h', why: 'Target the right folder before deleting anything.' },
      { step: 'Look for deleted files that are still open: lsof +L1', why: 'A deleted log that is still open keeps its space as long as the process lives.' },
      { step: 'Free space cleanly (journalctl --vacuum-size, logrotate, apt clean), then grow the disk if needed', why: 'Avoid deleting a useful file, and deal with the lasting cause.' },
    ],
    rules: {
      linux_disk_full: 'The message points directly to the lack of space.',
      linux_readonly_fs: 'A full partition stays writable; read-only comes from a file system error.',
      linux_service_failed: 'A service that can no longer write its PID file or its logs stops.',
      linux_slow: 'Weakly related: a full partition blocks more than it slows down.',
    },
    evidence: { 'No space left on device': 'No space left on device' },
  },
  linux_dns_resolution: {
    label: 'DNS resolution broken',
    explanation: 'If the server can no longer turn names into addresses, everything that calls another service by name fails: updates, API calls, database connections, sending mail. Connections by IP address keep working.',
    actionPlan: [
      { step: 'Compare a lookup by name with a connection by address: dig exemple.fr, then ping -c1 1.1.1.1', why: 'Separates a DNS failure from a network failure.' },
      { step: 'Read which resolver is used: resolvectl status (or /etc/resolv.conf)', why: 'An unreachable DNS server, or one replaced by DHCP, is the most common cause.' },
      { step: 'Fix the DNS server in the network configuration (netplan, NetworkManager), not directly in /etc/resolv.conf', why: 'That file is often rewritten at the next restart.' },
    ],
    rules: {
      linux_after_upgrade: 'An update of systemd-resolved or of the network stack can change the resolver.',
      linux_dns_fail: 'The symptom points directly to name resolution.',
      linux_slow: 'Resolution timeouts slow connections down (SSH taking 30 s to answer, for example).',
      linux_ssh_unreachable: 'Connecting by name fails, connecting by address works.',
    },
    evidence: { 'Résolution de noms impossible': 'Name resolution failure' },
  },
  linux_firewall_block: {
    label: 'Firewall blocking the connection',
    explanation: 'The service runs and listens, but the server’s firewall (ufw, nftables, firewalld) or the hosting provider’s rejects connections. Typical after turning on ufw without a rule for SSH.',
    actionPlan: [
      { step: 'Check that the service listens on all interfaces: ss -tlnp', why: 'A service on 127.0.0.1 is not a firewall problem.' },
      { step: 'Read the active rules: ufw status verbose or nft list ruleset', why: 'Find the missing rule or the “deny” policy.' },
      { step: 'Add a precise rule (port and source), with a rollback planned if you are remote', why: 'Avoid locking yourself out, and do not open everything.' },
    ],
    rules: {
      linux_after_config_change: 'A change to the rules often comes just before the cut.',
      linux_service_failed: 'The service runs: it is access that is blocked.',
      linux_ssh_unreachable: 'A firewall turned on without an SSH rule cuts remote access.',
    },
    evidence: { 'Paquets bloqués par le pare-feu': 'Packets blocked by the firewall' },
  },
  linux_fs_error: {
    label: 'File system or disk error',
    explanation: 'When the kernel detects an inconsistency or input/output errors, it remounts the partition read-only to protect the data. It is often the sign of a failing disk, or of a hard power-off.',
    actionPlan: [
      { step: 'Read the kernel messages: journalctl -k | grep -i -E "ext4|xfs|I/O error"', why: 'Tell a logical error from a failing disk.' },
      { step: 'Check the disk’s health: smartctl -a /dev/sdX', why: 'A rising count of reallocated sectors announces a coming failure.' },
      { step: 'Back up what can still be read before any repair', why: 'A repair can make losses worse on a dying disk.' },
      { step: 'Repair offline with fsck, partition unmounted (rescue mode)', why: 'fsck on a mounted partition corrupts data.' },
    ],
    rules: {
      linux_disk_full: 'Rare: the messages are different.',
      linux_readonly_fs: 'The kernel remounts the partition read-only after an error.',
      linux_service_failed: 'Services that write fail.',
      linux_slow: 'A disk that retries its reads slows everything down.',
    },
    evidence: { 'Erreur du système de fichiers': 'File system error' },
  },
  linux_oom: {
    label: 'Out of memory: the kernel kills processes',
    explanation: 'When memory and swap are exhausted, the kernel picks a process and kills it (OOM killer): often the biggest one, that is the database or the application. Before getting there, the machine swaps and slows down sharply.',
    actionPlan: [
      { step: 'Look for traces of the OOM killer: journalctl -k | grep -i -E "out of memory|killed process"', why: 'Confirms which process was killed and when.' },
      { step: 'Measure memory and the biggest consumers: free -h, then top sorted by memory', why: 'Tell a leak from a server that is simply too small.' },
      { step: 'Limit the faulty service (MemoryMax= in systemd, the application’s cache settings) or add memory', why: 'A limited service is killed on its own, without taking the rest of the machine down.' },
    ],
    rules: {
      linux_process_killed: 'That is exactly what the OOM killer does.',
      linux_service_failed: 'The killed service shows as failed in systemd.',
      linux_slow: 'Swapping makes everything very slow before the process is stopped.',
      linux_ssh_unreachable: 'A machine that swaps heavily may stop answering in time.',
      linux_swapping: 'The machine swaps before running out of memory completely.',
    },
    evidence: { 'OOM killer': 'OOM killer' },
  },
  linux_port_conflict: {
    label: 'Port already taken by another process',
    explanation: 'Two programs cannot listen on the same port. The second refuses to start with “Address already in use”: an old instance still alive, another web server installed by a package, a container publishing the same port.',
    actionPlan: [
      { step: 'Find who listens on the port: ss -tlnp | grep :80', why: 'The process name and PID tell you straight away where it comes from.' },
      { step: 'Stop and disable the extra service (systemctl disable --now <service>), or change the port of one of the two', why: 'Fixes the cause instead of killing the process, which would come back at the next boot.' },
    ],
    rules: {
      linux_after_config_change: 'A port change can land on a port that is already taken.',
      linux_after_upgrade: 'An update can install and start a second web server.',
      linux_port_in_use: 'The message points directly to the port conflict.',
      linux_service_failed: 'A service that cannot open its port stops at once.',
    },
    evidence: { 'Address already in use': 'Address already in use' },
  },
  linux_runaway_process: {
    label: 'Process hogging the processor or the disks',
    explanation: 'A scheduled job, a heavy query or a process stuck in a loop keeps the processor or the disks busy: the load climbs, everything slows down, with no particular error in the logs.',
    actionPlan: [
      { step: 'Identify the process: top (sorted by CPU), then iostat -x 2 for the disks', why: 'Know whether the processor, the memory or the disks are saturated.' },
      { step: 'Look at what it does before stopping it: ps -o pid,etime,args -p <PID>, the service’s log', why: 'A legitimate backup or indexing job should finish, not be killed.' },
      { step: 'Lower its priority (renice, ionice) or stop it cleanly (SIGTERM)', why: 'Gives the other services room again without losing data.' },
    ],
    rules: {
      linux_slow: 'A saturated resource slows the whole server down.',
      linux_ssh_unreachable: 'A saturated machine answers SSH slowly.',
      linux_swapping: 'Weakly related, unless the process also eats memory.',
    },
    evidence: {},
  },
  linux_selinux_denial: {
    label: 'Access denied by SELinux or AppArmor',
    explanation: 'On Rocky, RHEL or Fedora (SELinux) and Ubuntu (AppArmor), a security policy can deny access even when Unix permissions allow it: a moved file that keeps the wrong context, a non-standard port.',
    actionPlan: [
      { step: 'Look for denials: ausearch -m avc -ts recent (SELinux) or journalctl -k | grep apparmor="DENIED"', why: 'Confirms that the policy, not Unix permissions, is blocking.' },
      { step: 'Restore the expected context (restorecon -Rv <path>) or declare the port (semanage port -a)', why: 'Fixes the cause while keeping the protection on.' },
      { step: 'Do not turn off SELinux or AppArmor to “fix” the problem', why: 'That removes a protection for the whole machine instead of fixing one file.' },
    ],
    rules: {
      linux_after_config_change: 'Moving a file or changing a port often triggers a denial.',
      linux_permission_denied: 'The denial shows up as an ordinary “Permission denied”.',
      linux_service_failed: 'A service blocked by the policy does not start.',
    },
    evidence: { 'Refus SELinux ou AppArmor': 'SELinux or AppArmor denial' },
  },
  linux_upgrade_regression: {
    label: 'Incomplete or incompatible package update',
    explanation: 'An interrupted update, mixed repositories or a new version that changes a behaviour leave packages half installed, or a service that no longer starts with the old configuration.',
    actionPlan: [
      { step: 'Read the history: /var/log/apt/history.log or dnf history', why: 'Know exactly which packages changed and when.' },
      { step: 'Finish an interrupted installation: sudo dpkg --configure -a, then sudo apt -f install', why: 'Brings the packages back to a consistent state.' },
      { step: 'Compare the configuration with the new version shipped (.dpkg-dist, .rpmnew)', why: 'A renamed option often explains a refusal to start.' },
      { step: 'As a last resort, go back to the previous version of the package', why: 'Restores the service while you work out what happened.' },
    ],
    rules: {
      linux_after_upgrade: 'Direct correlation with the update.',
      linux_service_failed: 'The updated service rejects the old configuration, or a library is missing.',
      linux_ssh_unreachable: 'Rare, but an OpenSSH update can drop an old algorithm.',
    },
    evidence: { 'Paquets cassés': 'Broken packages' },
  },
  linux_wrong_permissions: {
    label: 'Wrong permissions or owner on a file',
    explanation: 'The service runs under a dedicated account (www-data, postgres…). A file copied by root, or a chmod that is too strict, prevents it from reading its configuration or its certificate, or from writing its data.',
    actionPlan: [
      { step: 'Read the exact denied path in the log, then ls -l on that path and on each of its parent folders', why: 'One parent folder without execute permission is enough to block access.' },
      { step: 'Check which account the service runs under (ps -o user= -p <PID> or User= in the unit)', why: 'Permissions are read for that account, not for root.' },
      { step: 'Give the file back to the right owner (chown) with minimal permissions (chmod 640 for a key)', why: 'Fix without opening too much: never chmod 777.' },
    ],
    rules: {
      linux_after_config_change: 'A file replaced by a copy often takes the owner of whoever copied it.',
      linux_after_upgrade: 'Rare: packages keep the permissions of their files.',
      linux_permission_denied: 'The message points directly to a denied access.',
      linux_service_failed: 'A service that cannot read its configuration or its key stops.',
    },
    evidence: { 'Permission denied': 'Permission denied' },
  },

  // Docker
  docker_bad_entrypoint: {
    label: 'Start command not found, or image built for another architecture',
    explanation: 'The command (CMD, ENTRYPOINT, compose command:) points to a file that is missing or not executable, or the image was built for another processor (arm64 versus amd64): the container stops immediately, with code 126, 127 or “exec format error”.',
    actionPlan: [
      { step: 'Read the exit code and the message: docker inspect, docker logs', why: '127 = command not found, 126 = not executable, exec format error = architecture.' },
      { step: 'Open a shell in the image: docker run --rm -it --entrypoint sh <image>', why: 'Check that the file exists and is executable.' },
      { step: 'Fix the command, or rebuild the image for the right platform (--platform linux/amd64)', why: 'Deals with the cause instead of restarting in a loop.' },
    ],
    rules: {
      docker_after_image_update: 'A new image can move its start script.',
      docker_exits_at_start: 'The container stops as soon as the command is launched.',
      docker_restart_loop: 'With a restart policy, the failure repeats.',
    },
    evidence: { 'Commande de démarrage introuvable': 'Start command not found' },
  },
  docker_dependency_not_ready: {
    label: 'Database or neighbouring service not ready yet, or wrongly named',
    explanation: 'The application starts before the database accepts connections (depends_on without a health condition), or it looks for “localhost” instead of the service name on the compose network.',
    actionPlan: [
      { step: 'Read in its log the address the application tries to reach', why: '“localhost” inside a container means the container itself, not the database.' },
      { step: 'Check that the database is ready: docker compose ps (healthy state) and its log', why: 'Tell a database that is slow to start from one that has failed.' },
      { step: 'Use the service name (db:5432) and depends_on with condition: service_healthy', why: 'The application waits for the database to answer instead of failing.' },
    ],
    rules: {
      docker_dependency_refused: 'It is the direct message of a failing database connection.',
      docker_exits_at_start: 'Many applications quit if the database is missing at startup.',
      docker_restart_loop: 'The application quits and restarts until the database is ready.',
      docker_unreachable: 'The application does not listen until it has its database.',
    },
    evidence: { 'Base injoignable': 'Database unreachable' },
  },
  docker_listen_localhost: {
    label: 'Port not published, or application listening only on localhost',
    explanation: 'The container runs, but the host cannot reach it: either the port is not published (“ports:” missing), or the application listens on 127.0.0.1 inside the container, an address nothing else can reach.',
    actionPlan: [
      { step: 'Check publishing: docker ps (PORTS column) or docker port <container>', why: 'Without a 0.0.0.0:8080->80/tcp line, nothing reaches the container.' },
      { step: 'Look at the listening address inside the container: docker exec <container> ss -tln (or the startup log)', why: '127.0.0.1 inside the container cannot be reached from the host.' },
      { step: 'Make the application listen on 0.0.0.0 and publish the port in the compose file', why: 'Both are needed to reach the service from the host.' },
    ],
    rules: {
      docker_after_image_update: 'A new version can change the default listening address.',
      docker_exits_at_start: 'Unrelated: the container keeps running.',
      docker_unreachable: 'That is exactly the symptom: the container runs but does not answer from outside.',
    },
    evidence: { 'Écoute sur localhost seulement': 'Listening on localhost only' },
  },
  docker_missing_env: {
    label: 'Missing or renamed environment variable',
    explanation: 'Many images require variables at startup (password, database URL). If one is missing, or a new version of the image renamed it, the program stops at once with a message that names it.',
    actionPlan: [
      { step: 'Read the end of the stopped container’s log: docker logs --tail 50 <container>', why: 'The program almost always names the missing variable.' },
      { step: 'Compare with the variables the image version expects (release notes, image documentation)', why: 'A variable renamed between two versions is a classic case.' },
      { step: 'Add the variable in the compose file or a .env file, then docker compose up -d', why: 'Recreates the container with the right configuration, without touching the image.' },
    ],
    rules: {
      docker_after_image_update: 'A new version renames a variable or makes it mandatory.',
      docker_dependency_refused: 'Weakly related, unless the missing variable is the database address.',
      docker_exits_at_start: 'The program checks its configuration at startup and stops if a value is missing.',
      docker_restart_loop: 'With a restart policy, the immediate stop becomes a loop.',
    },
    evidence: { 'Variable obligatoire absente': 'Required variable missing' },
  },
  docker_oom: {
    label: 'Container killed for exceeding its memory',
    explanation: 'If the container has a memory limit (mem_limit, deploy.resources), the kernel kills it as soon as it goes over: exit code 137 and OOMKilled set to true. Without a limit, the whole machine runs out of memory.',
    actionPlan: [
      { step: 'Read the state: docker inspect <container> --format "{{.State.ExitCode}} {{.State.OOMKilled}}"', why: '137 and true confirm a stop for memory.' },
      { step: 'Measure actual use: docker stats', why: 'Know whether it is a leak or a limit that is too low.' },
      { step: 'Adjust the limit, or the application’s memory settings (Java heap size, workers…)', why: 'A limit that matches actual use avoids stops without starving the machine.' },
    ],
    rules: {
      docker_exits_at_start: 'Rare at startup, unless the limit is very low.',
      docker_restart_loop: 'Each stop for memory triggers a restart.',
      docker_slow_memory: 'Memory use climbs before the stop.',
    },
    evidence: { OOMKilled: 'OOMKilled' },
  },
  docker_port_allocated: {
    label: 'Host port already in use',
    explanation: 'Docker cannot publish a host port already taken by another container or a service on the machine: the container is created but does not start.',
    actionPlan: [
      { step: 'Find who holds the port: docker ps --filter publish=<port>, then ss -tlnp | grep :<port>', why: 'Know whether it is another container or a host service.' },
      { step: 'Change the published port in the compose file ("8081:80"), or stop the duplicate service', why: 'Two programs cannot share a port.' },
    ],
    rules: {
      docker_exits_at_start: 'Startup fails when the port is published.',
      docker_restart_loop: 'Docker does not restart a container that never started.',
      docker_unreachable: 'The service cannot be reached since it never started.',
    },
    evidence: { 'Port déjà alloué': 'Port already allocated' },
  },
  docker_pull_error: {
    label: 'Image not found or registry access denied',
    explanation: 'The image name or tag is wrong, the image is private and Docker is not logged in to the registry, or the registry limits the number of downloads.',
    actionPlan: [
      { step: 'Read again the full image name and the tag in the error message', why: 'A typo or a removed tag is the most common cause.' },
      { step: 'For a private image: docker login <registry> with a read-only token', why: 'The registry refuses anonymous downloads.' },
      { step: 'If rate-limited: log in, or use a registry mirror', why: 'Anonymous downloads are limited per address.' },
    ],
    rules: {
      docker_after_image_update: 'A badly copied new tag does not exist.',
      docker_exits_at_start: 'Unrelated: the container is not even created.',
      docker_pull_fails: 'The symptom points directly to the download.',
    },
    evidence: { 'Erreur de registre': 'Registry error' },
  },
  docker_storage_full: {
    label: 'Docker storage full (images, containers, logs)',
    explanation: 'Old images, stopped containers, orphaned volumes and logs without rotation pile up in /var/lib/docker until the partition is full.',
    actionPlan: [
      { step: 'Measure: docker system df -v and df -h /var/lib/docker', why: 'Know whether images, volumes or logs take the space.' },
      { step: 'Remove unused images and containers: docker image prune -a, docker container prune', why: 'Frees space without touching the data in volumes.' },
      { step: 'Turn on log rotation (log-opts max-size and max-file in daemon.json)', why: 'Stops a chatty container from filling the disk again.' },
    ],
    rules: {
      docker_exits_at_start: 'A container that cannot write stops.',
      docker_no_space: 'The symptom points directly to the lack of space.',
      docker_pull_fails: 'A download fails for lack of space to unpack the layers.',
    },
    evidence: { 'Plus de place pour Docker': 'No space left for Docker' },
  },
  docker_volume_missing: {
    label: 'Data written outside a volume',
    explanation: 'Everything written in the container, outside a volume, disappears when it is recreated (image update, docker compose down then up). A volume path that does not match the image’s data folder gives the same result.',
    actionPlan: [
      { step: 'List the mounts: docker inspect <container> --format "{{json .Mounts}}"', why: 'Check that the image’s data folder is on a volume.' },
      { step: 'Look for the old volume before recreating anything: docker volume ls', why: 'The data is often in an anonymous volume that is still there.' },
      { step: 'Declare a named volume on the right path in the compose file, and never use down -v without a backup', why: 'Makes sure the data survives updates.' },
    ],
    rules: {
      docker_after_image_update: 'The update recreates the container, and that is when the data disappears.',
      docker_data_lost: 'It is the direct cause of data lost on recreation.',
    },
    evidence: {},
  },
};
