// Linux command sheets (rm -rf to stat), English translation (French is the reference; see index.mjs).
export default {
  'linux-rm-rf': {
    summary: 'Deletes files and directories recursively and without confirmation.',
    history: 'rm has existed since Unix v1 (1971).',
    internals: 'Calls unlink/rmdir on each entry; there is no recycle bin: the blocks are freed immediately.',
    syntax: 'rm -rf <path>',
    why: 'Useful for cleaning up temporary directories or large build artefacts.',
    whenToUse: 'Only when the path has been checked and a backup exists or the data is disposable.',
    context: 'Always with a checked absolute path, never with an unchecked variable.',
    bestPractices: [
      'Run ls on the exact path first',
      'Prefer rm -ri for an interactive deletion',
      'Use set -u in scripts to block empty variables',
    ],
    commonErrors: [
      { cause: 'Insufficient rights', fix: 'Check the owner; do not add sudo out of reflex' },
    ],
    risks: [
      'Permanent deletion with no recycle bin. An empty variable (rm -rf $DIR/) can target the root.',
    ],
    examples: [
      { title: 'Delete a build directory, carefully', explanation: 'We first check what the path refers to. The path is relative and explicit, and “--” prevents a name starting with a dash from being read as an option.' },
    ],
    alternatives: {
      'linux-trash-put': 'As soon as the data is not disposable: the recycle bin lets you go back.',
    },
  },

  'linux-rsync': {
    summary: 'Synchronises files locally or to another machine, transferring only the differences.',
    history: 'Created by Andrew Tridgell and Paul Mackerras in 1996. Its rolling checksum algorithm became the basis of many backup tools.',
    internals: 'rsync compares size and modification date (or a checksum with -c). For a changed file, it splits the remote version into blocks, computes rolling checksums and only sends the missing blocks. Remotely, it goes through SSH by default.',
    syntax: 'rsync [options] source… destination   (remote: user@host:path)',
    why: 'Copy 200 GB once, then only what changed; resume an interrupted transfer; keep a faithful mirror of a directory. It is the standard tool for server backups and migrations.',
    whenToUse: 'For large volumes, repeated copies or between machines. For a one-off copy of a small file, cp or scp are enough.',
    context: 'rsync must be installed on both sides for a remote copy, with SSH access. Keeping owners (-a run as root) requires root rights on the destination.',
    bestPractices: [
      'Always do a trial run with -n (--dry-run) and -v before a --delete.',
      'Check the source’s trailing slash every time.',
      'Use -a to keep permissions, dates and links, and -h --info=progress2 to follow progress.',
      'For a backup, prefer --backup --backup-dir or snapshots to a plain mirror with --delete.',
    ],
    commonErrors: [
      { error: 'The destination contains /srv/data/data/… instead of /srv/data/…', cause: 'The source was written without a trailing slash: rsync copied the folder itself into the destination.', fix: 'Write the source with a trailing slash (rsync -a src/ dest/) and remove the extra level after checking.' },
      { cause: 'rsync is not installed on the remote machine, or the SSH connection fails.', fix: 'First test ssh user@host, then install rsync on the remote machine.' },
    ],
    risks: [
      'Without --delete, rsync adds and updates but deletes nothing.',
      'With --delete, everything that does not exist in the source is deleted from the destination. An empty or mistyped source empties the destination.',
      'The trailing slash changes the meaning: src/ copies the content, src copies the folder itself. A mistake creates a nested tree or, with --delete, erases data.',
    ],
    parameters: [
      'Archive mode: recursive, keeps permissions, dates, links, owners (as root).',
      'Simulation: shows what would be done without changing anything.',
      'Shows the files processed.',
      'Compresses the data during the network transfer.',
      'Deletes from the destination what no longer exists in the source.',
      ['--exclude=pattern', 'Ignores the files matching the pattern.'],
      'Keeps partially transferred files to resume faster.',
    ],
    examples: [
      { title: 'Migrate a site to a new server, in two passes', explanation: 'The simulation shows what will be sent. The first copy is long; the last one only transfers the changes, which shortens the interruption at switch-over time.' },
    ],
    alternatives: {
      'linux-cp': 'For a one-off local copy.',
      'linux-tar': 'To produce a single archive to keep or send.',
    },
  },

  'linux-scp': {
    summary: 'Copies files between machines over an encrypted SSH connection.',
    history: 'Inspired by rcp (BSD, 1982), which had no encryption. Since OpenSSH 9.0 (2022), scp uses the SFTP protocol by default rather than the old SCP protocol, considered fragile.',
    internals: 'scp opens an SSH session to the remote machine, authenticates like ssh, then transfers the files in the encrypted channel. It always copies the whole file, with no resume or comparison.',
    syntax: 'scp [options] source… destination   (remote: user@host:path)',
    why: 'Send a configuration file or fetch a log from a server in one command, with the same access as SSH.',
    whenToUse: 'For a few files, now and then. For large volumes, repeated transfers or resuming after a drop, use rsync.',
    context: 'SSH access to the remote machine. The rights are those of the remote account used.',
    bestPractices: [
      'Check the remote path before sending: ssh host ls -l path.',
      'Use -p to keep dates and permissions.',
      'Switch to rsync as soon as the volume or frequency grows.',
    ],
    commonErrors: [
      { cause: 'The remote account cannot write to that directory.', fix: 'Copy to an accessible folder (/tmp or the home directory), then move it with sudo on the server.' },
    ],
    risks: [
      'The copy is encrypted end to end.',
      'scp silently overwrites a remote file with the same name.',
    ],
    parameters: [
      'Recursive copy of directories.',
      'Keeps dates and permissions.',
      'SSH port (capital P, unlike ssh -p).',
      ['-J bastion', 'Goes through an intermediate machine.'],
      ['-i key', 'Private key to use.'],
    ],
    examples: [
      { title: 'Fetch a log to analyse it locally', explanation: 'The remote file is copied to the current directory under a name that recalls where it came from.' },
    ],
    alternatives: {
      'linux-rsync': 'For large volumes, repeated transfers or the ability to resume.',
      'linux-ssh': 'To act directly on the server rather than copy.',
    },
  },

  'linux-sed': {
    summary: 'Transforms text line by line: replace, delete or extract lines, in a stream or directly in a file.',
    history: 'Written by Lee McMahon at Bell Labs in 1973-1974. Its name means “stream editor”: it applies the ed editor’s commands to a stream.',
    internals: 'sed reads a line into its pattern space, applies the sequence of commands, writes the result, then moves on to the next line. With -i, GNU sed writes to a temporary file, then renames it over the original.',
    syntax: "sed [-n] [-E] [-i[suffix]] 'command' [file…]",
    why: 'Change the same line in a hundred files, fix a value in a configuration from a script, or extract a range of lines from a log.',
    whenToUse: 'For simple, repeatable replacements. For structured files (YAML, JSON), a dedicated tool (yq, jq) avoids breaking the syntax; for plain searches, grep is enough.',
    context: 'Available everywhere. The -i syntax differs between GNU sed (Linux) and BSD sed (macOS).',
    bestPractices: [
      'Test without -i and re-read the output (or compare it with diff) before changing the file.',
      'Use -i.bak to keep a copy of the original.',
      'Anchor patterns (^ and $) to only touch the intended lines.',
      'Change the delimiter for paths: s#/old#/new# avoids escaping each slash.',
    ],
    commonErrors: [
      { cause: 'The pattern or the replacement contains the / delimiter, for example a path.', fix: "Choose another delimiter: sed 's#/var/www#/srv/www#'." },
      { error: 'The service no longer starts after a sed -i', cause: 'The replacement touched other lines than intended (unanchored pattern, commented-out line).', fix: 'Restore from the .bak copy, then redo it with an anchored pattern, tested without -i.' },
    ],
    risks: [
      'Without -i, sed only prints the result and changes nothing.',
      'With -i, the file is rewritten in place; an overly broad expression changes unexpected lines, with no undo.',
    ],
    parameters: [
      ['s/pattern/replacement/g', 'Replaces the pattern (g: every occurrence on the line).'],
      'Only prints the lines explicitly requested.',
      'Extended regular expressions.',
      'Edits the file in place, with a backup copy if a suffix is given.',
      ['/pattern/d', 'Deletes the matching lines (in the output, or in the file with -i).'],
    ],
    examples: [
      { title: 'Change a configuration setting in two steps', explanation: 'diff shows exactly what would change; -i.bak keeps the original; sshd -t checks the syntax before reloading, so you do not lock yourself out.' },
      { title: 'Extract a time range from a log', explanation: '-n and p only print the lines between the two patterns: the quarter of an hour of the incident.' },
    ],
    alternatives: {
      'linux-grep': 'To only find lines, without transforming them.',
      'linux-cp': 'To back up a file before an in-place change.',
    },
  },

  'linux-smartctl': {
    summary: 'Reads the SMART health status of a hard disk or SSD and runs its self-tests.',
    history: 'Part of smartmontools, published since 2002. SMART is the self-monitoring technology built into disks since the 1990s.',
    internals: 'smartctl queries the disk’s firmware: counters of reallocated or pending sectors, errors, power-on hours, wear (SSD and NVMe). Self-tests are run by the disk itself, in the background.',
    syntax: 'sudo smartctl -H|-a|-t short device',
    why: 'Find out whether a disk producing errors is failing, so you can replace it before data is lost.',
    whenToUse: 'After I/O errors in dmesg, or as regular monitoring (smartd service). Disks behind some RAID controllers need a -d option.',
    context: 'Root, smartmontools package.',
    bestPractices: [
      'Look at Reallocated_Sector_Ct, Current_Pending_Sector and Offline_Uncorrectable: a rising value heralds a failure.',
      'Do not be reassured by a “PASSED”: many disks die with that status.',
      'Back up first, diagnose afterwards, when a disk shows errors.',
      'Enable smartd to be alerted automatically.',
    ],
    commonErrors: [
      { cause: 'The disk is behind a hardware RAID controller.', fix: 'Add the -d option suited to the controller (megaraid,N; cciss,N…).' },
    ],
    risks: [
      '-H and -a only read.',
      'A long self-test keeps the disk busy for hours and can slow down the service.',
    ],
    parameters: [
      'Overall health verdict.',
      'All information and attributes.',
      'Starts a short or long self-test.',
      'Self-test results.',
      ['-d type', 'Access type (RAID controllers, USB enclosures).'],
    ],
    examples: [
      { title: 'dmesg shows errors: is the disk at the end of its life?', explanation: 'Non-zero reallocated or pending sectors, especially if they increase, mean the disk is degrading: plan its replacement after a backup.' },
    ],
    alternatives: {
      'linux-dmesg': 'For I/O errors as seen by the kernel.',
      'linux-fsck': 'To repair the file system once the disk is healthy or replaced.',
    },
  },

  'linux-sort': {
    summary: 'Sorts lines of text, alphabetically, numerically or by a column; with uniq, counts duplicates.',
    history: 'Present from the very first version of Unix (1971). Paired with uniq, it forms one of the most used pipelines in administration.',
    internals: 'sort reads every line, then sorts them by the requested key and order. For large volumes, it splits the work into sorted temporary files that it merges afterwards. Alphabetical order depends on the language (LC_ALL variable).',
    syntax: 'sort [-n] [-r] [-k column] [-t separator] [-u] [file…]',
    why: 'Turn a raw list (IP addresses, error codes, sizes) into a ranking: what comes up most, the biggest, the most recent.',
    whenToUse: 'In a pipeline with grep, awk or du. For more complex calculations on columns, awk.',
    context: 'Available everywhere. Large sorts use /tmp: make sure there is room.',
    bestPractices: [
      'Add -n for numbers, otherwise 10 comes before 9.',
      'Use -h for the readable sizes (2K, 1G) of du -h.',
      'Combine sort | uniq -c | sort -rn to rank occurrences.',
      'Set LC_ALL=C for a fast sort that is identical on every machine.',
    ],
    commonErrors: [
      { error: '100 appears before 20 in the ranking', cause: 'Alphabetical sort by default: the text “100” comes before “20”.', fix: 'Add -n (or -h for sizes with a unit).' },
    ],
    risks: [
      'sort prints the result and does not change the file read.',
      'sort file > file empties the file before reading it: use -o file to sort in place.',
    ],
    parameters: [
      'Numeric sort.',
      'Sorts readable sizes (K, M, G).',
      'Reverse order.',
      'Sorts by column N.',
      ['-t sep', 'Column separator.'],
      'Removes duplicates.',
      ['-o file', 'Writes the result to a file (can be the input file).'],
    ],
    examples: [
      { title: 'Which folders take up the most space?', explanation: '-h understands du -h’s units and -r puts the biggest first: you know where to look first.' },
      { title: 'A log’s most frequent errors', explanation: 'uniq -c counts identical lines (which must be adjacent, hence the first sort); the second sort ranks them.' },
    ],
    alternatives: {
      'linux-awk': 'To add up or calculate on columns.',
      'linux-du': 'To get the sizes to sort.',
    },
  },

  'linux-ss': {
    summary: 'Lists sockets: listening ports and established connections, with the associated process.',
    history: 'Part of iproute2, it replaces netstat, which is slower on very busy servers.',
    internals: 'ss queries the kernel over netlink (sock_diag) instead of reading /proc/net/tcp, which stays fast even with tens of thousands of connections.',
    syntax: 'ss [-t] [-u] [-l] [-n] [-p] [filter]',
    why: 'Answer “is my service really listening?”, “on which address?” and “who already holds this port?”.',
    whenToUse: 'When a service does not respond, a start-up fails with “Address already in use”, or to count connections to a database.',
    context: 'Reading needs no rights; the -p option (processes) only shows other users’ processes with sudo.',
    bestPractices: [
      'The most useful combination: sudo ss -tlnp (TCP, listening, numeric, processes).',
      'Look at the listening address: 127.0.0.1 can only be reached locally, 0.0.0.0 or [::] from outside.',
    ],
    commonErrors: [
      { error: 'The service listens but stays unreachable from another machine', cause: 'It listens on 127.0.0.1, or a firewall blocks the port.', fix: 'Change the listening address in its configuration, or open the port in the firewall (ufw, firewalld).' },
    ],
    risks: [
      'Read only.',
      'The -K option closes connections: do not use it without a specific reason.',
    ],
    parameters: [
      'TCP / UDP.',
      'Only listening sockets.',
      'Addresses and ports as numbers, with no name resolution (faster and unambiguous).',
      'Process owning each socket.',
      'Closes the sockets matching the filter (root).',
    ],
    examples: [
      { title: '“Address already in use” when starting nginx', explanation: 'Shows which process already holds port 80 (often another instance or Apache).' },
    ],
    alternatives: {
      'linux-ip': 'For the configuration of interfaces and routes.',
      'linux-ps': 'To learn more about the process found.',
    },
  },

  'linux-ssh': {
    summary: 'Opens an encrypted session on a remote machine, or runs a command on it.',
    history: 'Created in 1995 by Tatu Ylönen to replace telnet and rsh, which sent passwords in clear text. OpenSSH, from OpenBSD (1999), is the reference implementation.',
    internals: 'The client negotiates a key exchange (Diffie-Hellman), checks the server’s fingerprint in ~/.ssh/known_hosts, then authenticates the user by public key or password. Everything else in the session (terminal, commands, tunnels) goes through the encrypted channel.',
    syntax: 'ssh [options] [user@]host [command]',
    why: 'Administer a server remotely without exposing your credentials. It is also the transport for rsync, scp and git.',
    whenToUse: 'For any remote administration of a Linux machine or network device. To copy files, rsync goes over SSH.',
    context: 'The server must run sshd and be reachable (port 22 by default). Access depends on the remote account and its configuration; no special local rights are required.',
    bestPractices: [
      'Use a key (ssh-keygen -t ed25519) protected by a passphrase rather than a password.',
      'Check the fingerprint shown at the first connection with the server’s administrator.',
      'Prefer ProxyJump (-J) to agent forwarding to go through a bastion.',
      'Group hosts, users and ports in ~/.ssh/config rather than typing them again.',
    ],
    commonErrors: [
      { cause: 'The server’s key no longer matches the recorded one: server reinstalled, address reassigned, or interception.', fix: 'Check with the administrator that the change is expected, then remove the old key with ssh-keygen -R host.' },
      { cause: 'The server only accepts keys and no valid key was presented (wrong key, permissions too open, key missing from authorized_keys).', fix: 'Run again with -v to see the keys tried; check chmod 600 on the private key and the content of ~/.ssh/authorized_keys on the server.' },
    ],
    risks: [
      'Connecting changes nothing; what matters is the commands run afterwards.',
      'Accepting an unknown host fingerprint without checking it exposes you to a man-in-the-middle attack.',
      'Agent forwarding (-A) lets an administrator of the remote machine use your keys while the session is open.',
    ],
    parameters: [
      ['-p port', 'Server port if it is not 22.'],
      ['-i key', 'Private key to use.'],
      ['-J bastion', 'Goes through an intermediate machine (ProxyJump).'],
      ['-L local:host:port', 'Tunnel: a local port forwarded to a service reachable from the server.'],
      'Forwards the SSH agent to the remote machine.',
      'Verbose mode, to diagnose a failing connection.',
    ],
    examples: [
      { title: 'Run a diagnosis without opening an interactive session', explanation: 'The quoted command runs on the server and its output comes back locally: handy for checking several servers in a row.' },
      { title: 'Reach a private database through a tunnel', explanation: 'Local port 5433 is connected to port 5432 of db.interne through the bastion; the database is never exposed on the Internet. -N opens no shell.' },
    ],
    alternatives: {
      'linux-rsync': 'To copy files over SSH.',
    },
  },

  'linux-ssh-keygen': {
    summary: 'Creates and manages SSH key pairs, and removes old known host fingerprints.',
    history: 'Shipped with SSH since 1995 and with OpenSSH since 1999. The Ed25519 type, added in 2014, is now the recommended choice.',
    internals: 'ssh-keygen produces a private key (to keep secret) and a public key (.pub) to put on servers. The passphrase encrypts the private key on disk; ssh-agent keeps it unlocked in memory during the session.',
    syntax: 'ssh-keygen -t ed25519 -C "comment"   |   ssh-keygen -R host   |   ssh-keygen -lf key.pub',
    why: 'A key protected by a passphrase is far stronger than a password, and lets you turn off password authentication on servers.',
    whenToUse: 'To create your personal key, or clean up known_hosts after a server is reinstalled. To put the key on a server, ssh-copy-id.',
    context: 'Available with OpenSSH, no special rights. Keys go in ~/.ssh.',
    bestPractices: [
      'Choose -t ed25519 and protect the key with a passphrase.',
      'One key per person and per machine, never shared.',
      'Add an explicit comment (-C "firstname@laptop-2026") so you can remove it from servers later.',
      'Keep the private key at 600 and never put it in a repository.',
    ],
    commonErrors: [
      { cause: 'A key with the same name already exists.', fix: 'Answer n, then choose another name with -f, unless the old one really must be replaced everywhere.' },
    ],
    risks: [
      'Creating a new key changes no server.',
      'Generating a key with the same name overwrites the old one: servers that only know the old one then refuse the connection.',
      'A private key without a passphrase, copied or stolen, gives access to every server that accepts it.',
    ],
    parameters: [
      'Recommended key type.',
      ['-C "comment"', 'Comment written in the public key.'],
      ['-f file', 'Key file name.'],
      ['-R host', 'Removes a host from known_hosts.'],
      ['-lf file', 'Shows a key’s fingerprint.'],
      'Changes an existing key’s passphrase.',
    ],
    examples: [
      { title: 'Create your key and install it on a server', explanation: 'The key is created with a passphrase, the public part is added to authorized_keys on the server, then the connection uses the key.' },
    ],
    alternatives: {
      'linux-ssh': 'To use the key and diagnose a connection (ssh -v).',
      'linux-chmod': 'To fix the permissions of a key refused for being too open.',
    },
  },

  'linux-stat': {
    summary: 'Shows every detail of a file: size, permissions, owner, inode and the three dates (access, modification, change).',
    history: 'Added to GNU coreutils in 2001; it directly exposes what the stat() system call returns.',
    internals: 'stat queries the file’s inode. The modification date (mtime) changes when the content changes; the change date (ctime) when the content or metadata (permissions, owner) change; the access date (atime) depends on mount options (relatime).',
    syntax: 'stat [-c format] file…',
    why: 'Know exactly when a file was modified or when its permissions changed: a key clue to link an incident to a change.',
    whenToUse: 'To investigate a specific file. For an overview of several files, ls -l is enough; to search for files by date, find -mtime.',
    context: 'Available everywhere, no special rights on the file itself (only the right to traverse its directory).',
    bestPractices: [
      'Compare Modify and Change: a recent Change without Modify signals a change of permissions or owner.',
      'Use -c to extract a single field in a script (stat -c %U file gives the owner).',
      'Do not rely on Access to know whether a file is read: relatime does not always update it.',
    ],
    commonErrors: [
      { error: 'The access date does not change when I read the file', cause: 'The relatime mount option (the default) only updates atime occasionally.', fix: 'That is normal; to track reads, use kernel auditing (auditd), not atime.' },
    ],
    risks: ['Read only.'],
    parameters: [
      ['-c format', 'Only shows the requested fields (%U owner, %a octal permissions, %y modification date…).'],
      'Follows symbolic links.',
      'Information about the file system rather than the file.',
    ],
    examples: [
      { title: 'Was this configuration touched just before the failure?', explanation: 'The modification and change dates, compared with the time of the incident, tell you whether a file was edited or its permissions changed at that moment.' },
    ],
    alternatives: {
      'linux-ls': 'For an overview of several files.',
      'linux-find': 'To find every file modified during a period.',
    },
  },
};
