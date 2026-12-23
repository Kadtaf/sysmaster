// Linux command sheets (getent to ln), English translation (French is the reference; see index.mjs).
export default {
  'linux-getent': {
    summary: 'Queries the system databases (accounts, groups, host names) exactly as programs do, directory included.',
    history: 'Comes from glibc and Solaris (1990s). It reflects the configuration of /etc/nsswitch.conf.',
    internals: 'getent goes through the Name Service Switch, which consults, in the configured order, the local files (/etc/passwd, /etc/hosts), DNS and possibly a directory (SSSD, LDAP, Active Directory).',
    syntax: 'getent passwd|group|hosts [key]',
    why: 'Understand why an application does not find a directory user or resolves a name differently from dig: getent sees what the application sees.',
    whenToUse: 'To check an account or a name as the system resolves it. To query a specific DNS server, dig; for a local account’s details, id.',
    context: 'Available everywhere, no rights needed.',
    bestPractices: [
      'Compare getent hosts name with dig name: a difference comes from /etc/hosts or from the order in nsswitch.conf.',
      'Use getent passwd user to check that a directory account is visible.',
      'Avoid getent passwd without a key on a large directory: the list can be very long.',
    ],
    commonErrors: [
      { error: 'getent passwd name returns nothing for a directory account', cause: 'SSSD or the link with the directory is not working, or the account is filtered out.', fix: 'Check the service (systemctl status sssd) and its logs; clear its cache (sss_cache -E) after fixing it.' },
    ],
    risks: ['Read only.'],
    parameters: [
      ['passwd [name]', 'User accounts.'],
      ['group [name]', 'Groups and their members.'],
      ['hosts name', 'Name resolution according to nsswitch.conf.'],
      ['ahosts name', 'Every address (IPv4 and IPv6).'],
    ],
    examples: [
      { title: 'The application resolves the database name to the wrong address', explanation: 'If getent and dig differ, an old /etc/hosts entry wins over DNS: that is the one to fix.' },
    ],
    alternatives: {
      'linux-dig': 'To query a DNS server directly.',
      'linux-resolvectl': 'To see which DNS servers the system uses.',
    },
  },

  'linux-grep': {
    summary: 'Shows the lines of a file or stream that contain a pattern (text or regular expression).',
    history: 'Written by Ken Thompson in 1973 for Unix Version 4. Its name comes from the ed editor’s g/re/p command: “global, regular expression, print”.',
    internals: 'grep reads its input line by line and compares each line with an automaton built from the pattern. GNU grep combines several algorithms (Boyer-Moore for fixed strings, finite automaton for expressions) to stay fast on large files.',
    syntax: 'grep [options] pattern [file…]',
    why: 'Nobody reads a log of several million lines: you search it for the error, IP address or request ID you care about. grep isolates the useful lines in a second.',
    whenToUse: 'To filter a file, a command’s output (with |) or a tree (-r). For systemd logs, journalctl -g filters directly at the source. To transform text, use sed or awk.',
    context: 'Available everywhere. You only need read rights on the files searched; unreadable files produce errors without stopping the search.',
    bestPractices: [
      'Put the pattern in single quotes so the shell does not interpret it.',
      'Use -F for a fixed string (IP address, path): dots are then no longer wildcards.',
      'Add -n for line numbers and -C 3 to see the context around each result.',
      'In a script, test the return code: 0 found, 1 nothing found, 2 error.',
    ],
    commonErrors: [
      { error: 'grep: directory: Is a directory', cause: 'A directory was given without the recursive option.', fix: 'Add -r (or -R to follow symbolic links): grep -rn "pattern" /etc/myapp.' },
      { error: 'Too many results for an IP address such as 10.0.0.1', cause: 'The dot is a wildcard in a regular expression: 10.0.0.1 also matches 10a0b0c1 or 10.0.0.12.', fix: 'Use grep -Fw "10.0.0.1": fixed string and whole word.' },
    ],
    risks: [
      'Read only. Just mind what is displayed: a grep on configuration files can bring passwords up on screen.',
    ],
    parameters: [
      'Ignores case.',
      'Walks directories recursively.',
      'Shows the number of each line found.',
      'Inverts: shows the lines that do not match.',
      'Extended regular expressions (alternatives with |, groups).',
      'Pattern taken literally, no regular expression.',
      'Shows N lines of context before and after each result.',
      'Counts the matching lines instead of showing them.',
    ],
    examples: [
      { title: 'Find a web server’s 500 errors', explanation: 'The spaces around 500 avoid matching a response size of 1500 bytes; tail keeps the most recent ones.' },
      { title: 'Which configuration file sets this port?', explanation: '-r walks the tree, --include limits it to .conf files, -n gives the line to fix.' },
    ],
    alternatives: {
      'linux-journalctl': 'To filter systemd logs directly at the source (journalctl -g pattern).',
      'linux-find': 'To search for files by name or date rather than by content.',
    },
  },

  'linux-gzip': {
    summary: 'Compresses or decompresses a file in .gz format.',
    history: 'Written by Jean-loup Gailly and Mark Adler in 1992 to replace compress, which was hampered by a patent. Its algorithm (DEFLATE) is also used by zip and HTTP compression.',
    internals: 'gzip compresses a single file, replaces the original with file.gz and keeps the name and date. For a directory, it is combined with tar (tar -czf).',
    syntax: 'gzip [-k] [-d] [-1…-9] file…   |   gunzip file.gz   |   zcat file.gz',
    why: 'Greatly reduce the space taken by text logs and exports before archiving or transferring them.',
    whenToUse: 'To compress individual files, especially logs. To bundle a directory, tar -czf; to read a compressed log, zcat or zgrep, without decompressing.',
    context: 'Available everywhere. You must be able to write to the file’s directory.',
    bestPractices: [
      'Use -k to keep the original.',
      'Do not compress by hand a log that is being written: let logrotate handle it.',
      'Read without decompressing with zcat, zless or zgrep.',
    ],
    commonErrors: [
      { cause: 'A compressed version already exists.', fix: 'Check which one is the right one before answering; rename one of the two if needed.' },
    ],
    risks: [
      'By default, the original is replaced by the compressed version; a program that expects the original no longer finds it.',
      'Compressing the log a service is writing: the service keeps writing into the old, deleted file, and those lines are lost.',
    ],
    parameters: [
      'Keeps the original file.',
      'Decompresses (like gunzip).',
      'Speed (1) or maximum compression (9).',
      'Shows the sizes and the compression ratio.',
      'Checks the integrity of a compressed file.',
    ],
    examples: [
      { title: 'Search logs that are already compressed', explanation: 'zgrep reads .gz files directly: we count the failed login attempts of past weeks without decompressing anything to disk.' },
    ],
    alternatives: {
      'linux-tar': 'To bundle and compress a whole directory.',
      'linux-grep': 'On uncompressed files; zgrep for .gz files.',
    },
  },

  'linux-hostnamectl': {
    summary: 'Shows or changes the machine’s name, along with the operating system, kernel and hardware type.',
    history: 'Introduced with systemd in 2012 (systemd-hostnamed) to replace editing /etc/hostname by hand and the hostname command.',
    internals: 'hostnamectl talks over D-Bus to systemd-hostnamed, which writes /etc/hostname and applies the name to the kernel. It distinguishes the static name (persistent), the transient name (given by DHCP) and a free-form “pretty” name.',
    syntax: 'hostnamectl [status] | sudo hostnamectl set-hostname name',
    why: 'The machine’s name appears in logs, the prompt, monitoring and certificates. A clear name avoids typing a command on the wrong server.',
    whenToUse: 'To quickly find out the distribution, kernel and machine type, or rename a server. Then remember /etc/hosts and DNS.',
    context: 'Systems with systemd. Reading needs no rights; changing needs sudo.',
    bestPractices: [
      'Update /etc/hosts at the same time (the 127.0.1.1 line on Debian and Ubuntu).',
      'Choose a lowercase name with no spaces that states the role and location (web01-par).',
      'Warn monitoring and DNS before renaming a production server.',
    ],
    commonErrors: [
      { cause: '/etc/hosts still contains the old name.', fix: 'Replace the old name with the new one in /etc/hosts.' },
    ],
    risks: [
      'hostnamectl (status) only reads.',
      'Renaming a machine can break what depends on its name: /etc/hosts entries, certificates, monitoring, domain or cluster membership.',
    ],
    parameters: [
      'Shows the name, system, kernel, architecture and machine type.',
      ['set-hostname name', 'Changes the static name.'],
      'Acts on the “pretty” name, free-form and with no technical effect.',
    ],
    examples: [
      { title: 'Rename a server cleanly', explanation: 'The name applies immediately and after reboot; /etc/hosts is fixed so that sudo and the services still resolve the local name.' },
    ],
    alternatives: {
      'linux-timedatectl': 'For the system’s other identity setting: time zone and time synchronisation.',
      'linux-ip': 'For the network identity: addresses and routes.',
    },
  },

  'linux-iostat': {
    summary: 'Measures each disk’s activity: throughput, number of operations, wait time and utilisation.',
    history: 'Part of sysstat, published by Sébastien Godard since 1999.',
    internals: 'iostat reads /proc/diskstats at regular intervals and calculates, for each device, reads and writes per second, the average response time (r_await, w_await) and the percentage of time busy (%util).',
    syntax: 'iostat -xz [interval [count]]',
    why: 'When vmstat or top show disk wait, find out which disk is involved and whether it responds slowly or is simply very busy.',
    whenToUse: 'To characterise a storage problem. To find out which process is writing, iotop or pidstat -d.',
    context: 'sysstat package to install. No special rights.',
    bestPractices: [
      'Use -x (extended statistics) and -z (hides idle disks).',
      'Ignore the first report, which is an average since boot.',
      'Read r_await and w_await: a few milliseconds for an SSD; much more signals a problem.',
      'On an SSD or a network volume, %util at 100% does not necessarily mean saturated: rely on the wait times.',
    ],
    commonErrors: [
      { cause: 'The sysstat package is not installed.', fix: 'Install sysstat (apt install sysstat or dnf install sysstat).' },
    ],
    risks: ['Read only.'],
    parameters: [
      'Extended statistics (await, %util…).',
      'Hides devices with no activity.',
      'Throughput in MB/s.',
      ['-p disk', 'Also details a disk’s partitions.'],
    ],
    examples: [
      { title: 'The database is slow: is the disk keeping up?', explanation: 'If the database disk shows w_await of several tens of milliseconds, storage is the bottleneck; if it stays fast, look at the queries.' },
    ],
    alternatives: {
      'linux-vmstat': 'For the overall view before going down to the disks.',
      'linux-df': 'For space, when room is what is missing rather than speed.',
    },
  },

  'linux-ip': {
    summary: 'Shows and changes the network configuration: interfaces, addresses, routes and neighbours.',
    history: 'Part of iproute2 (1999), which replaces ifconfig and route, now obsolete because they do not see all the kernel’s features.',
    internals: 'ip talks to the kernel over netlink. Changes are immediate but not persistent: they disappear at reboot, since the lasting configuration is managed by NetworkManager, systemd-networkd or netplan.',
    syntax: 'ip [-br] [-c] address|link|route [show|add|del] …',
    why: 'A network problem starts with three questions: is the interface up, does it have an address, and which way does traffic leave? ip answers them.',
    whenToUse: 'Read-only, for any network diagnosis. For changes, for a temporary trial; the permanent configuration is done in the distribution’s tool.',
    context: 'Reading needs no rights; any change needs root.',
    bestPractices: [
      'Use -br (brief) and -c (colours) for a readable view.',
      'Before a remote change, schedule a rollback (for example with at, or a sleep command followed by the restore).',
      'Make a change permanent in the distribution’s tool, not in a boot script.',
    ],
    commonErrors: [
      { cause: 'Change run without root.', fix: 'Run it again with sudo if the change is intended.' },
      { error: 'The configuration disappeared after a reboot', cause: 'Changes made with ip are temporary.', fix: 'Carry them over to NetworkManager (nmcli), netplan or systemd-networkd.' },
    ],
    risks: [
      'show commands are read only.',
      'ip link set down, ip addr del or ip route del on the interface you are connected through cut your SSH session: you then need console access.',
    ],
    parameters: [
      'One line per interface: state and addresses.',
      'Routing table; the default line gives the gateway.',
      'Which interface and gateway a packet to this address would leave through.',
      'Disables an interface.',
      'Adds or removes an address (temporary).',
    ],
    examples: [
      { title: 'The server can no longer reach the Internet', explanation: 'We check in order: interface UP with an address, presence of a default route, then the path actually chosen.' },
    ],
    alternatives: {
      'linux-ss': 'To see connections and listening ports, not the interface configuration.',
      'linux-dig': 'When the network works but names do not resolve.',
    },
  },

  'linux-journalctl': {
    summary: 'Queries the systemd journal (journald): kernel, service and boot messages.',
    history: 'Arrived with systemd; stores logs in an indexed binary format.',
    internals: 'Reads the files in /var/log/journal (persistent) or /run/log/journal (volatile) and filters by unit, priority and boot.',
    syntax: 'journalctl [-u unit] [-p err] [-b [-1]] [--since "1 hour ago"] [-f]',
    why: 'Logs explain the real cause of a failure: without them, you are guessing.',
    whenToUse: 'As soon as a service fails, after an unexpected reboot (journalctl -b -1) or to follow a problem live.',
    context: 'Member of the systemd-journal or adm group, or sudo.',
    bestPractices: [
      'Filter by unit and priority before reading everything',
      'Make the journal persistent on servers (Storage=persistent)',
    ],
    commonErrors: [
      { cause: 'Volatile journal, and a reboot since', fix: 'Enable Storage=persistent in /etc/systemd/journald.conf' },
    ],
    risks: [
      'Read only. Beware: the --vacuum-size and --vacuum-time options, on the other hand, delete logs.',
    ],
    parameters: [
      'Journal of the previous boot (useful after an unexpected reboot).',
      'Only messages of error priority or worse.',
    ],
    examples: [
      { title: 'Why did the server reboot?', explanation: 'Shows the last warnings before the previous reboot.' },
    ],
    alternatives: {
      'docker-logs': 'If the service runs in a container, its output is in docker logs rather than in the system journal.',
    },
  },

  'linux-kill': {
    summary: 'Sends a signal to a process, most often to ask it to stop.',
    history: 'Present since Unix V3. The name is misleading: kill sends any signal, not just the stop signal.',
    internals: 'kill calls kill(pid, signal). SIGTERM (15) asks for a clean stop that the program can intercept; SIGKILL (9) is applied by the kernel, without the program being able to react or clean up.',
    syntax: 'kill [-signal] PID…',
    why: 'Stop a stuck program or ask a service to re-read its configuration (SIGHUP), without rebooting the machine.',
    whenToUse: 'For a process not managed by systemd. For a service, prefer systemctl stop or restart, which respects its dependencies and restarts it if needed.',
    context: 'You can only signal your own processes; root can signal every process.',
    bestPractices: [
      'Always try SIGTERM first, wait a few seconds, and only use -9 as a last resort.',
      'Check the PID with ps -p PID -o pid,cmd just before: a PID can be reused by another program.',
      'Never send -9 to a database: use its own shutdown.',
    ],
    commonErrors: [
      { cause: 'The process belongs to another user.', fix: 'Check the owner with ps; only use sudo if stopping it is justified.' },
      { error: 'The process is still there after kill -9', cause: 'It is stuck in the kernel (state D, often disk or network I/O) or it is a zombie (state Z) that is already dead.', fix: 'For D: look for the disk or network share involved. For Z: the parent has to reap it.' },
    ],
    risks: [
      'SIGTERM stops the program: connected users lose their session.',
      'SIGKILL (-9) prevents any clean-up: temporary files, locks and writes in progress can be left inconsistent, to the point of corrupting a database.',
    ],
    parameters: [
      'Clean stop request (default signal).',
      'Many services re-read their configuration when they receive this signal.',
      'Immediate stop by the kernel, without clean-up.',
      'Lists the available signals.',
    ],
    examples: [
      { title: 'Cleanly stop a script that is stuck', explanation: 'We identify the PID, ask it to stop, then check. Only if the process is still there do we consider -9.' },
    ],
    alternatives: {
      'linux-systemctl': 'To stop or restart a service: systemd handles order, dependencies and restarting.',
      'linux-ps': 'To identify the right PID before acting.',
    },
  },

  'linux-less': {
    summary: 'Shows a file or an output page by page, with search, without loading it entirely.',
    history: 'Written by Mark Nudelman in 1983 as an improvement on more, which could not go back; hence the name (“less is more”).',
    internals: 'less reads the file as it displays it, which lets you open a log of several gigabytes instantly. It never modifies the file.',
    syntax: 'less [options] file   (inside less: /pattern, n, G, F, q)',
    why: 'Read a large log or configuration with no risk of changing it, unlike an editor opened out of habit.',
    whenToUse: 'To browse a file. For just the last lines, tail; to extract specific lines, grep.',
    context: 'Available everywhere. You need read rights on the file.',
    bestPractices: [
      'Search with /pattern, go to the next match with n.',
      'Go to the end with G, then F to follow the file like tail -f (Ctrl+C to stop following).',
      'Add -S so long lines are not wrapped, -N for line numbers.',
    ],
    commonErrors: [
      { error: 'The text is full of ESC[0;31m codes', cause: 'The output contains colour codes that less shows raw.', fix: 'Use less -R.' },
    ],
    risks: [
      'Read only.',
      'The v key opens the file in an editor, and ! runs a shell command: under sudo, these are root actions. Use sudo less with care.',
    ],
    parameters: [
      'Shows line numbers.',
      'Cuts long lines instead of wrapping them.',
      'Interprets colours.',
      'Opens directly in follow mode (like tail -f).',
      ['v (key)', 'Opens the file in the editor.'],
    ],
    examples: [
      { title: 'Browse a large log and jump to the errors', explanation: 'We start from the end, where the incident is, and go back from error to error without loading the whole file.' },
    ],
    alternatives: {
      'linux-tail': 'For just the end of the file, or to follow it.',
      'linux-grep': 'To extract the lines that contain a pattern.',
    },
  },

  'linux-ln': {
    summary: 'Creates a link to a file: a symbolic link (shortcut to a path) or a hard link (second name for the same file).',
    history: 'Present since the first Unix systems for hard links; symbolic links arrived with 4.2BSD (1983).',
    internals: 'A hard link is a second directory entry pointing to the same inode: the file is only erased when its last name disappears. A symbolic link is a small file containing a path, resolved at each access: it breaks if the target is moved.',
    syntax: 'ln [-s] [-f] [-n] target link_name',
    why: 'Enable a configuration without copying it (sites-enabled → sites-available), switch between two versions of an application by changing a single link, or make a tool reachable from the PATH.',
    whenToUse: 'To point to a file that must stay unique. For an independent copy, use cp.',
    context: 'You need write rights in the directory where the link is created. Hard links do not cross file systems and do not apply to directories.',
    bestPractices: [
      'Always put the target first and the link second (like cp).',
      'Check the result with ls -l: the arrow shows the target.',
      'To switch versions atomically: ln -sfn new_version current.',
      'Use absolute paths unless the whole set must be movable.',
    ],
    commonErrors: [
      { error: 'Red link in ls, or “No such file or directory” when following it', cause: 'The symbolic link points to a path that does not exist (target moved or relative path worked out wrongly).', fix: 'Check with readlink -f link, then recreate the link with the right path.' },
    ],
    risks: [
      'Creating a link does not change the target.',
      'ln -sf silently replaces an existing file with the link’s name.',
      'A relative path is resolved from the link’s directory, not from the one where you type the command: the link then points nowhere.',
    ],
    parameters: [
      'Creates a symbolic link (otherwise, a hard link).',
      'Replaces the existing file with the link’s name.',
      'Treats an existing link to a directory as a file (essential to replace it).',
      'Works out a relative path automatically.',
    ],
    examples: [
      { title: 'Enable an nginx site', explanation: 'The file stays unique in sites-available; disabling it just means deleting the link. nginx -t checks before reloading.' },
      { title: 'Switch to a new version of an application', explanation: 'The current link changes target in one operation; rolling back means pointing it at the previous version again.' },
    ],
    alternatives: {
      'linux-cp': 'For a copy independent of the original.',
      'linux-ls': 'To see where a link points (ls -l).',
    },
  },
};
