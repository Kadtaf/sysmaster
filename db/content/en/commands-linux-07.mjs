// Linux command sheets (strace to top), English translation (French is the reference; see index.mjs).
export default {
  'linux-strace': {
    summary: 'Shows a process’s system calls: files opened, connections, errors returned by the kernel.',
    history: 'Created in 1991 for SunOS, ported to Linux in 1992. It is the tool of last resort when a program fails without a useful message.',
    internals: 'strace attaches to the process with ptrace and intercepts each system call with its arguments and result. The program is heavily slowed down while traced.',
    syntax: 'strace [-f] [-e trace=…] [-o file] command   |   strace -p PID',
    why: 'When a program only says “error”, see which file it cannot open (ENOENT, EACCES) or which connection fails.',
    whenToUse: 'After the logs, when they say nothing. Avoid on a busy production process: the slowdown can be significant.',
    context: 'You can trace your own processes; other users’ require root. Some distributions restrict ptrace (kernel.yama.ptrace_scope).',
    bestPractices: [
      'Filter with -e trace=file, network or openat to reduce the output.',
      'Write to a file (-o) rather than to the screen.',
      'Also follow child processes with -f.',
      'Limit how long you trace a production process.',
    ],
    commonErrors: [
      { cause: 'ptrace restriction (Yama) or another user’s process.', fix: 'Run with sudo, knowing what you are doing.' },
    ],
    risks: [
      'The traced process is heavily slowed down: on a production service, users feel it.',
      'The trace contains the data exchanged (requests, passwords read from files): protect it and delete it after use.',
    ],
    parameters: [
      'Follows child processes.',
      'Only traces some families of calls.',
      'Attaches to a running process.',
      ['-o file', 'Writes the trace to a file.'],
      'Statistical summary of the calls instead of the details.',
    ],
    examples: [
      { title: 'The program fails without saying which file is missing', explanation: 'The last lines in error show the file not found (ENOENT) or forbidden (EACCES) that made the program fail.' },
    ],
    alternatives: {
      'linux-lsof': 'To see the files already open without slowing the process.',
      'linux-journalctl': 'To start with the service’s logs.',
    },
  },

  'linux-sudo': {
    summary: 'Runs a command with another user’s rights, most often root’s, according to rules set by the administrator.',
    history: 'Created in 1980 at the University of Buffalo; maintained by Todd C. Miller since the 1990s. It replaces working in a permanent root session.',
    internals: 'sudo is a setuid-root program. It reads /etc/sudoers (and /etc/sudoers.d), checks that the user may run this command, asks for their password (cached for a few minutes), logs the call, then runs the command under the target identity.',
    syntax: 'sudo [options] command',
    why: 'Work as an ordinary user and only raise your rights for the command that needs it. Each elevation is logged, so you know who did what.',
    whenToUse: 'For a specific administration command (install a package, restart a service). Not to “fix” a Permission denied in your own directory: the cause is elsewhere then.',
    context: 'The user must be authorised in sudoers (often through the sudo or wheel group).',
    bestPractices: [
      'Only prefix the command that needs it, never a whole pipeline out of habit.',
      'Edit the rules with visudo, which checks the syntax before saving.',
      'To write a protected file, use sudo tee file rather than sudo echo … > file (the redirection is done by your shell, without rights).',
      'Check your rights with sudo -l.',
    ],
    commonErrors: [
      { error: 'user is not in the sudoers file. This incident will be reported.', cause: 'The account has no sudo rule.', fix: 'Ask an administrator to add it to the intended group (usermod -aG sudo user); the attempt is logged.' },
      { error: 'bash: /etc/file: Permission denied with sudo echo … > /etc/file', cause: 'The > redirection is done by your unprivileged shell, not by sudo.', fix: 'echo … | sudo tee /etc/file > /dev/null' },
    ],
    risks: [
      'Any command run with sudo has full powers: a wrong path or a typo affects the whole system.',
      'sudo -i or sudo su opens a lasting root shell: the following commands are no longer logged one by one and the risk of mistakes increases.',
      'Editing /etc/sudoers directly: a syntax error can block all sudo access.',
    ],
    parameters: [
      'Lists the commands allowed for the user.',
      ['-u user', 'Runs as an account other than root (for example postgres).'],
      'Opens a login shell for the target user.',
      ['-e file', 'Edits a protected file with your editor (sudoedit).'],
      'Forgets the cached password.',
    ],
    examples: [
      { title: 'Run a command as a service account', explanation: 'psql runs under the postgres account, which has rights on the database, without opening a root session.' },
      { title: 'Add a line to a system file', explanation: 'tee runs with root rights and writes the file; echo stays an ordinary process.' },
    ],
    alternatives: {
      'linux-chown': 'When a file should simply belong to your account or the service.',
      'linux-chmod': 'When a specific right is missing, rather than doing everything as root.',
    },
  },

  'linux-systemctl': {
    summary: 'Drives systemd: start, stop, enable and inspect services and other units.',
    history: 'systemd has replaced SysV init since 2010 (Fedora 15) and became the standard on Debian, Ubuntu, RHEL and derivatives.',
    internals: 'systemctl talks to PID 1 over D-Bus. Units are described in /usr/lib/systemd/system and overridden in /etc/systemd/system.',
    syntax: 'systemctl [start|stop|restart|reload|enable|disable|status|is-failed] <unit>',
    why: 'It is the standard interface for managing services: knowing it avoids starting processes by hand that do not survive a reboot.',
    whenToUse: 'To start a service, make it persist at boot or understand why it failed.',
    context: 'Linux server or workstation with systemd, root rights (sudo) to change the state.',
    bestPractices: [
      'Always read systemctl status before restarting',
      'Use reload when the service supports it, to avoid an interruption',
      'Do not edit the files in /usr/lib: use systemctl edit',
    ],
    commonErrors: [
      { cause: 'Package not installed or wrong unit name', fix: 'systemctl list-unit-files | grep nginx' },
      { cause: 'Error in the service’s configuration', fix: 'journalctl -xeu x.service' },
    ],
    risks: [
      'stop or restart on a remote service (sshd, network) can cut your own access.',
    ],
    parameters: [
      'Enables at boot and starts immediately.',
      'Completely prevents the unit from starting, even as a dependency.',
    ],
    examples: [
      { title: 'Understand a failed service', explanation: 'Shows the state, the PID and the last log lines: this is the starting point.' },
      { title: 'Real case: nginx does not restart after a change', explanation: 'We validate the configuration before reloading: a reload with an invalid configuration is refused, a restart would cut the service.' },
    ],
    alternatives: {
      'linux-journalctl': 'To understand the cause of a failure: systemctl status only shows the last lines, journalctl gives everything.',
    },
  },

  'linux-systemd-analyze': {
    summary: 'Measures how long the boot takes and points out the services that slow it down; also checks unit files.',
    history: 'Shipped with systemd since 2012, it makes the parallel start-up of services visible.',
    internals: 'systemd records when each unit starts and finishes starting. blame ranks them by duration; critical-chain shows the chain of dependencies that actually delayed the end of the boot.',
    syntax: 'systemd-analyze [time|blame|critical-chain|verify file]',
    why: 'Understand why a server takes three minutes to become available after a reboot, and which of its services is responsible.',
    whenToUse: 'After a slow boot or before changing a systemd unit (verify). For the state of services, systemctl.',
    context: 'Systems with systemd, no special rights.',
    bestPractices: [
      'Read critical-chain rather than blame: a long service starting in parallel does not necessarily delay the rest.',
      'Check a modified unit with systemd-analyze verify before reloading it.',
      'A 90-second delay often signals a service waiting for a missing network or disk.',
    ],
    commonErrors: [
      { error: 'NetworkManager-wait-online.service at the top of blame', cause: 'The boot waits for the network to be configured (slow DHCP, unplugged interface).', fix: 'Check the interfaces; if no service needs the network at boot, disable this wait with care.' },
    ],
    risks: ['Reading and checking only.'],
    parameters: [
      'Total boot time (firmware, kernel, user space).',
      'Services ranked by start-up time.',
      ['critical-chain [unit]', 'Chain of dependencies that delayed the boot.'],
      ['verify file', 'Checks a unit file’s syntax.'],
    ],
    examples: [
      { title: 'The server takes too long to reboot', explanation: 'time gives the total, critical-chain the path that really delayed the boot, blame the longest services: you know which one to examine.' },
    ],
    alternatives: {
      'linux-systemctl': 'For a service’s state and its dependencies.',
      'linux-journalctl': 'For the boot messages (journalctl -b).',
    },
  },

  'linux-tail': {
    summary: 'Shows the end of a file and, with -f, follows the lines added to it live.',
    history: 'Appeared in Unix Version 7 (1979). GNU coreutils’ -F option follows a file even when log rotation replaces it.',
    internals: 'On an ordinary file, tail seeks near the end (lseek) and goes back up to the requested number of lines, without reading the whole file. With -f, it watches for additions via inotify when possible, otherwise by re-reading at regular intervals.',
    syntax: 'tail [options] [file…]',
    why: 'Recent events are at the end of a log. Following the log live while reproducing a problem shows exactly what the service writes at that moment.',
    whenToUse: 'To see the last lines of a text log or watch a service during a test. For a service managed by systemd, journalctl -u service -f does the same with more filters.',
    context: 'Available everywhere. Logs in /var/log often require root rights or membership of the adm group.',
    bestPractices: [
      'Prefer -F to -f for a log subject to rotation (logrotate): tail reopens the new file.',
      'Combine with grep --line-buffered to follow only the useful lines.',
      'Leave follow mode with Ctrl+C: it only stops tail, not the service.',
    ],
    commonErrors: [
      { error: 'Nothing shows up any more after midnight with tail -f', cause: 'Rotation renamed the file; tail -f keeps following the old one.', fix: 'Use tail -F, which follows the file’s name and not its descriptor.' },
    ],
    risks: ['Read only: tail does not change the file it follows.'],
    parameters: [
      'Shows the last N lines (10 by default). -n +N starts at line N.',
      'Follows the file and shows new lines as they come.',
      'Like -f, but reopens the file if it is replaced or recreated.',
      'With -f, stops when the given process ends.',
    ],
    examples: [
      { title: 'Watch a web server’s errors during a test', explanation: '-F survives rotation; --line-buffered makes each filtered line show up immediately instead of piling up.' },
    ],
    alternatives: {
      'linux-journalctl': 'For services managed by systemd: journalctl -u service -f.',
      'linux-grep': 'To search the whole file, not just the end.',
    },
  },

  'linux-tar': {
    summary: 'Bundles files into an archive (often compressed) or extracts its content.',
    history: '“Tape ARchiver”: created in 1979 to write to magnetic tape. Still the standard distribution format on Unix.',
    internals: 'tar concatenates the files with a header per file (name, permissions, owner, dates). Compression (gzip, xz, zstd) is applied to the whole stream.',
    syntax: 'tar -czf archive.tar.gz path…   |   tar -xzf archive.tar.gz -C destination',
    why: 'Back up a configuration before changing it, or move a tree while keeping permissions and owners.',
    whenToUse: 'Before any significant change to a configuration folder, or to transfer a set of files. For a real backup strategy (incremental, encrypted), use a dedicated tool.',
    context: 'No special rights, except to read system files or restore the original owners (root).',
    bestPractices: [
      'List the content before extracting: tar -tzf archive.tar.gz | head.',
      'Always extract into an empty folder chosen with -C.',
      'Date backup archives: config-$(date +%F).tar.gz.',
    ],
    commonErrors: [
      { cause: 'Normal message: tar stores relative paths so as not to overwrite the system when extracting.', fix: 'Nothing to do; only extract with -C / if that is really intended.' },
    ],
    risks: [
      'Creating an archive only reads the files.',
      'Extracting silently overwrites files with the same name in the destination. An archive from elsewhere may contain unexpected paths.',
    ],
    parameters: [
      'Create, extract or list.',
      'gzip, xz or zstd compression.',
      ['-f file', 'Archive name (required in practice).'],
      ['-C folder', 'Moves into this folder before acting.'],
      'Keeps the exact permissions when extracting.',
    ],
    examples: [
      { title: 'Back up the nginx configuration before changing it', explanation: 'A dated archive lets you go back in one command; the listing checks that it does contain the files.' },
    ],
    alternatives: {
      'linux-find': 'To select exactly which files to archive (find … -print0 | tar --null -T -).',
    },
  },

  'linux-tcpdump': {
    summary: 'Captures and shows the packets passing through a network interface, with precise filters.',
    history: 'Written at the Lawrence Berkeley Laboratory in 1988, with the libpcap library, which became the basis of Wireshark and many tools.',
    internals: 'tcpdump opens a capture socket on the interface and compiles the filter into a BPF program run in the kernel: only the packets kept are copied to user space. -w saves the raw packets in pcap format, readable by Wireshark.',
    syntax: 'sudo tcpdump [-i interface] [-n] [-c N] [-w file.pcap] [filter]',
    why: 'Prove what really travels: does the request go out? Does a reply come back? Does the firewall block it? It is the referee when every team says “everything is fine on my side”.',
    whenToUse: 'When simpler tools (ping, curl, ss) are not enough to explain a problem. To analyse a capture comfortably, open it in Wireshark afterwards.',
    context: 'Root or the CAP_NET_RAW and CAP_NET_ADMIN capabilities required. Capture only on a machine you administer, as part of your job.',
    bestPractices: [
      'Always filter (host, port) and limit with -c or a duration.',
      'Add -n so names are not resolved, which would add DNS traffic and slowness.',
      'With -w, rotate the files (-C size -W count) so the disk does not fill up.',
      'Only share a capture after cutting it down to the useful exchange; delete it once the problem is solved.',
    ],
    commonErrors: [
      { cause: 'Command run without sufficient rights.', fix: 'Run it again with sudo.' },
      { error: 'No packets captured although the traffic exists', cause: 'Wrong interface (the traffic goes through ens192, docker0, a VPN…).', fix: 'List the interfaces with tcpdump -D or ip -br link, or capture on -i any to check.' },
    ],
    risks: [
      'An unfiltered capture on a busy server uses CPU and can fill the disk with -w.',
      'Packets can contain personal data and credentials sent in clear text: a capture is sensitive data (GDPR) to protect and delete after use.',
    ],
    parameters: [
      ['-i interface', 'Interface to listen on (any for all).'],
      'Does not resolve names or ports.',
      'Stops after N packets.',
      ['-w file', 'Saves the raw packets to a pcap file.'],
      'Shows the packets’ content as text.',
      'BPF filters: host 10.0.0.5 and port 443.',
    ],
    examples: [
      { title: 'Does the database receive the application’s connections?', explanation: 'SYN packets with no SYN-ACK reply point to filtering or a missing service; RSTs point to an active refusal. You then know which side to look at.' },
    ],
    alternatives: {
      'linux-ss': 'To see established connections without capturing their content.',
      'linux-curl': 'To test an HTTP service before going down to packet level.',
    },
  },

  'linux-timedatectl': {
    summary: 'Shows and sets the machine’s time, time zone and NTP synchronisation.',
    history: 'Introduced with systemd in 2012 (systemd-timedated), it replaces editing /etc/localtime and some uses of date and hwclock.',
    internals: 'timedatectl queries systemd-timedated, which manages the /etc/localtime link to the chosen zone and enables the synchronisation service (systemd-timesyncd or chrony). The system clock is in UTC; the zone only changes the display.',
    syntax: 'timedatectl [status] | sudo timedatectl set-timezone Zone | sudo timedatectl set-ntp true',
    why: 'A wrong time breaks TLS (certificates “not yet valid”), Kerberos and scheduled tasks, and makes logs impossible to correlate between servers.',
    whenToUse: 'To check that the clock is synchronised or set the time zone. For synchronisation details, chronyc tracking or timedatectl timesync-status.',
    context: 'Systems with systemd. Reading needs no rights; settings need sudo.',
    bestPractices: [
      'Let NTP set the time (set-ntp true) rather than typing it in by hand.',
      'Keep servers in UTC to compare logs easily; the local zone is mostly for workstations.',
      'Check the “System clock synchronized: yes” line.',
    ],
    commonErrors: [
      { cause: 'No NTP service is active, or UDP port 123 to the time servers is blocked.', fix: 'sudo timedatectl set-ntp true, then check the firewall and timedatectl timesync-status.' },
    ],
    risks: [
      'Reading changes nothing.',
      'Setting the time by hand (set-time) makes the clock jump: scheduled tasks triggered or skipped, inconsistent logs.',
    ],
    parameters: [
      'Local time, UTC, time zone and synchronisation state.',
      'Lists the available time zones.',
      'Changes the time zone (Europe/Paris).',
      'Enables or disables automatic synchronisation.',
      ['set-time "YYYY-MM-DD HH:MM:SS"', 'Sets the time by hand (NTP must be off).'],
    ],
    examples: [
      { title: 'Certificates “not yet valid” on a server', explanation: 'If the clock is hours behind and not synchronised, recent certificates seem to come from the future. Re-enabling NTP corrects the time gently.' },
    ],
    alternatives: {
      'linux-journalctl': 'To see the synchronisation service’s messages (journalctl -u systemd-timesyncd).',
      'windows-w32tm': 'The equivalent on Windows.',
    },
  },

  'linux-tmux': {
    summary: 'Opens terminal sessions that survive disconnection, with several windows and panes.',
    history: 'Created by Nicholas Marriott in 2007 as a modern successor to GNU screen (1987).',
    internals: 'A tmux server keeps the sessions and their shells alive on the machine. The client attached to it is just a display: closing the terminal or losing the SSH connection detaches the client without stopping what is running.',
    syntax: 'tmux new -s name   |   tmux attach -t name   |   tmux ls   (inside tmux: Ctrl+b then d to detach)',
    why: 'Start a long upgrade or migration on a server without risking a network drop interrupting it halfway, and be able to take it back in hand.',
    whenToUse: 'For any long operation over SSH. For a scheduled or permanent task, a systemd service or cron.',
    context: 'tmux package, no special rights.',
    bestPractices: [
      'Name sessions (-s) after the operation in progress.',
      'Close the session (exit) once the work is done, especially if it holds a root shell.',
      'Open tmux before starting the long operation, not after.',
    ],
    commonErrors: [
      { cause: 'You are trying to open tmux from inside a tmux session.', fix: 'Switch window or session within the current session (Ctrl+b then s) instead of nesting one.' },
    ],
    risks: [
      'A forgotten session keeps its programs running, with the user’s rights (sometimes an open root shell).',
    ],
    parameters: [
      ['new -s name', 'Creates a named session.'],
      ['attach -t name', 'Reattaches to a session.'],
      'Lists the sessions.',
      ['Ctrl+b d', 'Detaches without stopping the session.'],
      ['kill-session -t name', 'Closes a session and what runs in it.'],
    ],
    examples: [
      { title: 'Upgrade a server without fearing an SSH drop', explanation: 'The upgrade continues in the session even if the connection drops; you find it in the state it was in, any pending questions included.' },
    ],
    alternatives: {
      'linux-nohup': 'For a simple command you do not need to take back in hand.',
      'linux-ssh': 'For the connection itself.',
    },
  },

  'linux-top': {
    summary: 'Shows the system load and the processes using the most CPU or memory, in real time.',
    history: 'Written by William LeFebvre in 1984 for BSD. The Linux version is part of procps; htop and btop are more visual variants.',
    internals: 'top re-reads /proc every few seconds and calculates, between two reads, each process’s share of CPU time. The header shows the load average (/proc/loadavg), memory (/proc/meminfo) and how CPU time is split.',
    syntax: 'top [-d seconds] [-p PID] [-u user] [-b -n N]',
    why: 'When a machine is sluggish, find out in a few seconds whether it is the CPU, memory or disk I/O, and which process is the cause.',
    whenToUse: 'For a live diagnosis. For a snapshot usable in a script or to attach to a ticket, use ps or top -b -n 1.',
    context: 'Available everywhere, no special rights. Actions from top (kill, change priority) are limited to your processes unless you are root.',
    bestPractices: [
      'Read the header first: high wa signals disk wait, not a lack of CPU.',
      'Sort by memory with M, by CPU with P.',
      'Compare the load average with the number of cores (nproc): 4 on 4 cores is full, 4 on 32 is calm.',
      'Prefer systemctl to stop a service rather than k in top.',
    ],
    commonErrors: [
      { error: 'A process at more than 100% CPU', cause: 'top counts per core: 250% means two and a half cores busy.', fix: 'Press Shift+I to switch to a percentage of the total, or compare with the number of cores.' },
    ],
    risks: [
      'The display is read only.',
      'The k key sends a signal to a process: on the wrong PID, as root, you stop a service or the system.',
    ],
    parameters: [
      ['-d seconds', 'Refresh interval.'],
      'Only follows the given processes.',
      ['-u user', 'Only shows an account’s processes.'],
      'Non-interactive mode, a single measurement: usable in a script.',
      ['k (key)', 'Sends a signal to the chosen process.'],
    ],
    examples: [
      { title: 'The server is sluggish: CPU, memory or disk?', explanation: 'High wa points to the disk, a low available column to memory, high us to a greedy process that you identify at the top of the list.' },
    ],
    alternatives: {
      'linux-ps': 'For a fixed, filterable list of processes.',
      'linux-free': 'For memory alone, with the available column.',
    },
  },
};
