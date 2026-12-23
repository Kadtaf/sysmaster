// Linux command sheets (apt to df), English translation (French is the reference; see index.mjs).
export default {
  'linux-apt': {
    summary: 'Installs, updates and removes software on Debian, Ubuntu and their derivatives.',
    history: 'APT (Advanced Package Tool) appeared in Debian in 1998. The friendlier apt command was added in 2014 to bring apt-get and apt-cache together.',
    internals: 'apt downloads the indexes of the configured repositories (/etc/apt/sources.list.d), checks their signatures, works out the dependencies, downloads the .deb packages and has dpkg install them.',
    syntax: 'sudo apt <update|upgrade|install|remove|purge|autoremove> [package…]',
    why: 'Install software with its dependencies, receive security fixes and uninstall cleanly, from signed sources.',
    whenToUse: 'For any software available in the distribution’s repositories. In a script, prefer apt-get, whose output is stable. On Red Hat or Fedora, the equivalent is dnf.',
    context: 'Debian, Ubuntu and derivatives. Operations that change the system need root; apt search and apt show do not.',
    bestPractices: [
      'Always run apt update before install or upgrade.',
      'Read the list of packages to be removed before answering yes.',
      'Simulate with -s on an important server.',
      'Only add official vendor repositories, with their key in /etc/apt/keyrings.',
    ],
    commonErrors: [
      { cause: 'Another installation (often automatic updates) is running.', fix: "Wait for it to finish (ps aux | grep -E 'apt|dpkg'); do not delete the lock." },
      { cause: 'Index not refreshed, wrong name or missing repository.', fix: 'sudo apt update, then apt search name to find the exact name.' },
    ],
    risks: [
      'apt list, search and show are read only.',
      'An update can restart services or change the version of software an application depends on.',
      'apt remove or autoremove can take away dependencies that other software needs; read the list before confirming.',
      'Adding a third-party repository gives its publisher the power to install anything as root.',
    ],
    parameters: [
      'Refreshes the repository indexes (installs nothing).',
      'Updates installed packages without removing any.',
      ['install package', 'Installs a package and its dependencies.'],
      ['remove package', 'Uninstalls a package (keeps its configuration; purge removes that too).'],
      'Simulates the operation without changing anything.',
      'Lists the packages that have an update.',
    ],
    examples: [
      { title: 'Apply security fixes while controlling what changes', explanation: 'We first see what is going to change; upgrade never removes a package. Then check whether a reboot is requested (/var/run/reboot-required).' },
    ],
    alternatives: {
      'linux-systemctl': 'To restart or check a service after an update.',
    },
  },

  'linux-awk': {
    summary: 'Splits text into columns and computes on them: extract a field, filter, count or add up.',
    history: 'Created in 1977 at Bell Labs by Aho, Weinberger and Kernighan, whose initials make up the name. GNU awk (gawk) and mawk are the common versions on Linux.',
    internals: 'awk reads each line, splits it into fields ($1, $2…) according to a separator, then runs the pattern { action } blocks whose pattern matches. BEGIN and END blocks run before the first line and after the last, for example to print a total.',
    syntax: "awk [-F separator] 'pattern { action }' [file…]",
    why: 'Answer in one line “which IP addresses make the most requests?” or “how much memory do these processes use in total?” from a log or a command’s output.',
    whenToUse: 'To work on columns. To only filter lines, grep; to replace text, sed; beyond a few lines of logic, a real script (Python) becomes more readable.',
    context: 'Available everywhere. Never modifies the files it reads (output goes to the screen or to a redirection).',
    bestPractices: [
      'Put the program in single quotes so the shell does not interpret the $ signs.',
      'Set the separator with -F for CSV files or /etc/passwd (-F:).',
      'Test on head -20 of the file before running it on a large log.',
    ],
    commonErrors: [
      { error: 'The columns are shifted', cause: 'The default separator (spaces) does not match the format, or some fields contain spaces.', fix: 'Give the right separator with -F, or choose an unambiguous log format.' },
    ],
    risks: [
      'awk reads and prints; it does not modify its input files.',
      'A > redirection to the input file empties it before it is read: write to another file.',
    ],
    parameters: [
      ['-F sep', "Field separator (-F: , -F',')."],
      'First field, last field; $0 is the whole line.',
      'Number of the current line.',
      'Actions before reading and after the last line.',
      ['-v var=value', 'Passes a variable from the shell without injecting it into the program.'],
    ],
    examples: [
      { title: 'The ten most active IP addresses on the web server', explanation: 'The first field is the client address; awk counts requests per address, sort ranks them. An abnormal peak points to a bot or an attack.' },
      { title: 'Accounts with a login shell', explanation: 'The seventh field of /etc/passwd is the shell: we list the accounts that can open a session, to be checked during an audit.' },
    ],
    alternatives: {
      'linux-grep': 'To only filter lines.',
      'linux-sed': 'To replace text.',
    },
  },

  'linux-chattr': {
    summary: 'Sets special attributes on a file: immutable (nobody, not even root, can modify it) or append only.',
    history: 'Part of e2fsprogs since 1993; the attributes are now supported by ext4, XFS and Btrfs.',
    internals: 'Attributes are inode flags, separate from the rwx permissions. With +i, the kernel refuses any modification, deletion or renaming, even by root, until the attribute is removed. With +a, only appending to the end of the file is allowed. lsattr shows them.',
    syntax: 'sudo chattr +i|-i|+a|-a file   |   lsattr file',
    why: 'Protect a critical file against accidental modification, or a log against having its lines erased.',
    whenToUse: 'For a few sensitive files. To manage who can write, the usual permissions (chmod, chown) are enough in most cases.',
    context: 'Root, on a file system that supports these attributes.',
    bestPractices: [
      'Document each file made immutable and why.',
      'Think of lsattr when root gets “Operation not permitted”.',
      'Remove the attribute (-i) before an update, then put it back.',
    ],
    commonErrors: [
      { error: "rm: cannot remove 'file': Operation not permitted (even as root)", cause: 'The file has the immutable attribute (i).', fix: 'Check with lsattr file, then sudo chattr -i file if the change is intended.' },
    ],
    risks: [
      'A forgotten immutable file blocks package or configuration updates, with puzzling “Operation not permitted” errors, even for root.',
      'The attribute does not protect against an attacker with root, who can remove it: it is a safeguard, not absolute security.',
    ],
    parameters: [
      'Makes the file immutable, or removes this protection.',
      'Only allows appending to the end of the file.',
      'Recursive on a directory.',
      'Shows the attributes (related command).',
    ],
    examples: [
      { title: 'Understand an “Operation not permitted” as root', explanation: 'The i in lsattr explains the refusal. We only remove the attribute if the change is intended, knowing who set it and why.' },
    ],
    alternatives: {
      'linux-chmod': 'For the usual read and write permissions.',
      'linux-stat': 'For the file’s other metadata.',
    },
  },

  'linux-chmod': {
    summary: 'Changes the read, write and execute permissions of a file or directory.',
    history: 'Present since the first version of Unix. The symbolic notation (u+x) was added to avoid working out octal values.',
    internals: 'chmod calls chmod() or fchmodat() to rewrite the inode’s mode field: three rwx triplets (owner, group, others) and the special setuid, setgid and sticky bits.',
    syntax: 'chmod [options] mode file…   (mode: u+x, g-w, o=r or 750)',
    why: 'Permissions decide who can read a secret, change a configuration or run a script. A script without x does not run; an SSH key readable by everyone is refused by ssh.',
    whenToUse: 'To make a script executable, protect a sensitive file or fix a “Permission denied” whose cause you understand. If the owner is what is wrong, use chown.',
    context: 'Only the file’s owner (or root) can change its permissions.',
    bestPractices: [
      'Prefer the symbolic notation (u+x), which only touches what you ask for.',
      'Never “fix” a problem with 777: find out who needs which right.',
      'Private keys and secrets: 600. Scripts: 750 or 755. Shared directories: 2770 (setgid) rather than 777.',
      'Before a -R, list what will be affected with find path | head.',
    ],
    commonErrors: [
      { cause: 'ssh refuses a private key readable by anyone other than its owner.', fix: 'chmod 600 ~/.ssh/id_rsa' },
      { cause: 'The x bit is missing.', fix: 'chmod u+x script.sh (or run bash script.sh for a one-off test).' },
    ],
    risks: [
      'chmod 777 makes a file writable by any user or compromised service: an open door to code injection.',
      'chmod -R on the wrong path changes the permissions of thousands of files at once; there is no undo.',
    ],
    parameters: [
      'Adds, removes or sets a right for the owner (u), the group (g), others (o).',
      'Octal notation: 7=rwx, 5=r-x, 0=--- (owner, group, others).',
      'Recursive: applies to the whole content of the directory.',
      ['--reference=file', 'Copies the permissions of a reference file.'],
    ],
    examples: [
      { title: 'Make a script executable by its owner only', explanation: 'u+x only adds execution for the owner; ls -l lets you check the result.' },
      { title: 'Protect a secrets file', explanation: 'Read and write for the owner, nothing for anyone else. Then check that the service really runs as this owner.' },
    ],
    alternatives: {
      'linux-chown': 'When the problem comes from the owner or group, not the permissions.',
    },
  },

  'linux-chown': {
    summary: 'Changes the owner and group of a file or directory.',
    history: 'Present since the first Unix systems. Restricted to root on Linux to stop a user from getting around quotas by “giving away” their files.',
    internals: 'chown calls chown() or lchown() to rewrite the inode’s uid and gid. Changing the owner clears the setuid and setgid bits for safety.',
    syntax: 'sudo chown [options] user[:group] file…',
    why: 'A service runs under a dedicated account (www-data, postgres). If it does not own its files, it can neither read them nor write its logs, and it often fails with an unclear message.',
    whenToUse: 'After copying files as root for a service, or restoring a backup. If the owner is right but the permissions are insufficient, use chmod.',
    context: 'Requires root (sudo). The account and group must exist (id name to check).',
    bestPractices: [
      'Check the path with ls -ld before a -R.',
      'Give the group explicitly (user:group) so as not to rely on the default behaviour.',
      'Never use -R on a path containing an unchecked variable.',
    ],
    commonErrors: [
      { cause: 'Command run without root.', fix: 'Run it again with sudo, if the change is justified.' },
      { cause: 'The account does not exist, or a typo.', fix: 'Check with id name or getent passwd name.' },
    ],
    risks: [
      'Giving a sensitive file to an exposed service lets it modify the file if the service is compromised.',
      'chown -R on / or /usr breaks sudo, ssh and many services: the system can become unusable.',
    ],
    parameters: [
      'New owner and group; :group alone only changes the group.',
      'Recursive on the whole content.',
      ['--from=old', 'Only changes files belonging to this owner: limits the damage of a -R.'],
      'Acts on the symbolic link itself, not on its target.',
    ],
    examples: [
      { title: 'Give the upload folder back to its web service', explanation: 'The web service (www-data) must be able to write the uploaded files. We check the path before the -R.' },
    ],
    alternatives: {
      'linux-chmod': 'When the owner is right but the permissions are insufficient.',
    },
  },

  'linux-cp': {
    summary: 'Copies files and directories.',
    history: 'Present from the very first version of Unix (1971). GNU coreutils added --backup, --reflink and the -a option for backups.',
    internals: 'cp opens the source, creates or truncates the destination, then copies the data across (with copy_file_range or lightweight clones on file systems that allow it). Without -p or -a, the copy belongs to the user who runs it and gets new dates.',
    syntax: 'cp [options] source… destination',
    why: 'Making a safety copy of a file before changing it is the reflex that lets you go back in one command.',
    whenToUse: 'For a one-off local copy, especially before editing a configuration. To synchronise large volumes or copy to another machine, use rsync.',
    context: 'Available everywhere. You need to read the source and be able to write to the destination directory.',
    bestPractices: [
      'Before changing a file: cp -a file file.bak-$(date +%F).',
      'Add -i (asks before overwriting) or -n (never overwrites) when the destination might exist.',
      'Use -a to copy a tree while keeping permissions, owners, dates and links.',
    ],
    commonErrors: [
      { cause: 'A directory was given without the recursive option.', fix: 'Add -r, or better -a to keep the attributes.' },
      { error: 'The service no longer starts after its configuration was copied', cause: 'The copy belongs to root with default permissions; the service can no longer read it.', fix: 'Copy again with -a, or fix with chown and chmod using the original as reference.' },
    ],
    risks: [
      'By default, cp overwrites the destination without warning: an existing file with the same name is lost.',
      'Without -a, the original permissions and owner are not kept: a copied configuration can become unreadable for its service.',
    ],
    parameters: [
      'Archive mode: recursive, keeps permissions, owners, dates and symbolic links.',
      'Recursive copy of directories.',
      'Asks for confirmation before overwriting.',
      'Never overwrites an existing file.',
      'Keeps a numbered copy of each overwritten file.',
      'Shows each file copied.',
    ],
    examples: [
      { title: 'Back up a configuration before changing it', explanation: '-a keeps owner and permissions; the date in the name lets you keep several versions. If something goes wrong, just copy it back the other way.' },
    ],
    alternatives: {
      'linux-rsync': 'For large volumes, repeated copies or another machine: rsync only copies what has changed.',
      'linux-tar': 'To carry a tree away as a single archive file.',
    },
  },

  'linux-crontab': {
    summary: 'Shows or edits a user’s list of scheduled tasks, run by the cron daemon.',
    history: 'cron has existed since Unix Version 7 (1979); Paul Vixie’s version (1987) introduced per-user crontabs, still in use today.',
    internals: 'crontab -e opens a copy of the table in your editor, checks the syntax, then installs it in /var/spool/cron. Every minute, cron reads the tables and starts the tasks whose time matches, with a minimal environment (reduced PATH, no profile).',
    syntax: 'crontab [-u user] -l | -e | -r      line: minute hour day month weekday command',
    why: 'Automate a nightly backup, a purge or a report with no human intervention.',
    whenToUse: 'For a simple, regular task of one user. For a system service with dependencies, logging and catching up on missed runs, prefer a systemd timer.',
    context: 'Each user has their own table. -u to manage another account’s requires root. Access can be restricted by /etc/cron.allow and cron.deny.',
    bestPractices: [
      'Back up the table before editing it: crontab -l > ~/crontab.bak',
      'Use absolute paths: cron does not load your PATH.',
      'Redirect the output to a log (>> /var/log/task.log 2>&1) to know what happened.',
      'Check an expression with a translation tool before saving it.',
    ],
    commonErrors: [
      { error: 'The script works by hand but not in cron', cause: 'Different environment: reduced PATH, no profile variables, different working directory.', fix: 'Use absolute paths, set PATH at the top of the table, and log the output to see the error.' },
      { error: 'All the tasks have disappeared', cause: 'crontab -r was run instead of crontab -e.', fix: 'Restore with crontab ~/crontab.bak if a backup exists; otherwise, rebuild from the documentation or cron’s logs.' },
    ],
    risks: [
      'crontab -l only lists.',
      'crontab -r deletes the whole table without confirmation; the r key is next to e on the keyboard.',
      'A badly scheduled task (* instead of 0 in the minute field) runs 60 times an hour.',
    ],
    parameters: [
      'Shows the table.',
      'Edits the table in the editor, with a syntax check.',
      'Deletes the whole table.',
      ['-u user', 'Acts on another account’s table (root).'],
    ],
    examples: [
      { title: 'Logged nightly backup', explanation: 'The task runs every day at 2:30 am. Output and errors go to a log: without it, a failure goes unnoticed.' },
    ],
    alternatives: {
      'linux-systemctl': 'For systemd timers: catching up, dependencies and logging built in.',
      'linux-journalctl': 'To see whether cron did start the task (journalctl -u cron).',
    },
  },

  'linux-curl': {
    summary: 'Sends HTTP requests (and other protocols) and shows the response: ideal for testing an API or a website.',
    history: 'Created by Daniel Stenberg in 1998 (first called httpget). The libcurl library is now embedded in billions of devices.',
    internals: 'curl resolves the name, opens the TCP connection, negotiates TLS while checking the certificate, sends the request, then writes the response body to standard output. -v shows each step, which makes it a diagnostic tool.',
    syntax: 'curl [options] URL',
    why: 'Find out whether a service responds, with which code and how fast, without a browser or cache. The details of the TLS handshake and headers explain most “the site does not work” errors.',
    whenToUse: 'To test an HTTP endpoint, check a certificate or a redirect, call an API in a script. For name resolution alone, use dig; for raw network connectivity, ping and ss.',
    context: 'Available almost everywhere (including Windows 10 and later). No special rights.',
    bestPractices: [
      'Download an install script to a file, read it, then run it.',
      'Use -fsS in scripts: fails on HTTP error codes, silent except for errors.',
      'Do not put a token on the command line (visible in ps and the history): use -H @file or a variable read from a file.',
      'Do not leave -k in a script: fix the certificate or pass --cacert.',
    ],
    commonErrors: [
      { cause: 'The certificate is signed by an unknown authority (internal certificate, incomplete chain on the server side).', fix: 'Provide the authority with --cacert file.pem, or have the chain completed on the server; do not get around it with -k.' },
      { cause: 'The host responds but no service listens on that port.', fix: 'Check on the server that the service is running and listening (ss -ltnp), and the port requested.' },
    ],
    risks: [
      'A read-only GET request changes nothing on the client side.',
      'POST, PUT or DELETE requests act on the remote service like any other client.',
      '-k turns off certificate checking: you no longer know who you are talking to, and the credentials sent can be intercepted.',
      'curl URL | sh runs a downloaded script without reading it, with your rights (or root’s with sudo).',
    ],
    parameters: [
      'Only asks for the headers (HEAD request).',
      'Shows the connection, the TLS negotiation and the headers exchanged.',
      'Follows redirects.',
      ['-o file', 'Writes the response to a file.'],
      ['-X method', 'Chooses the HTTP method (POST, PUT, DELETE…).'],
      'Skips TLS certificate checking.',
      'Prints measurements after the request (code, timings).',
    ],
    examples: [
      { title: 'Measure where a slow request loses its time', explanation: 'If DNS takes 2 s, the problem is not the web server; if the first byte arrives late, the application is what is slow.' },
    ],
    alternatives: {
      'linux-dig': 'To isolate a name resolution problem.',
      'linux-ss': 'To check on the server that a service is listening on the port.',
    },
  },

  'linux-dd': {
    summary: 'Copies data block by block: create a bootable USB stick, clone a disk or make an image of it.',
    history: 'Present since Unix Version 5 (1974). Its option=value syntax comes from IBM mainframes’ JCL language; it is nicknamed “disk destroyer” because of its fatal mistakes.',
    internals: 'dd reads the input (if) in blocks of the requested size (bs) and writes them as they are to the output (of), regardless of file systems. Writing to a device replaces its content byte by byte, partition table included.',
    syntax: 'sudo dd if=source of=destination bs=4M status=progress conv=fsync',
    why: 'Copy a disk image exactly, byte for byte, where copying files is not enough (boot sector, partitions).',
    whenToUse: 'To write an image to a USB stick or make a raw image of a healthy disk. For a disk with errors, ddrescue, which handles unreadable sectors; to copy files, rsync.',
    context: 'Root to read or write a device. The destination disk must not be mounted.',
    bestPractices: [
      'Identify the destination device with lsblk just before, by its size and model.',
      'Re-read the whole line, especially of=, before pressing Enter.',
      'Add status=progress and conv=fsync.',
      'Check the source image’s checksum before writing it.',
    ],
    commonErrors: [
      { cause: 'Command run without root rights.', fix: 'Run it again with sudo, after checking the target again.' },
      { error: 'The system no longer boots after a dd', cause: 'The destination was the system disk (of=/dev/sda by mistake).', fix: 'Reinstall or restore from the backup; in future, check the target with lsblk just before.' },
    ],
    risks: [
      'Swapping if and of, or targeting /dev/sda instead of /dev/sdb, overwrites the system disk or data with no confirmation and no way back.',
      'Without conv=fsync, the command can finish while the data is still in memory: pulling the stick out too early gives a corrupted copy.',
    ],
    parameters: [
      ['if=source', 'File or device read.'],
      ['of=destination', 'File or device written, overwritten without confirmation.'],
      'Block size (speeds up the copy).',
      'Shows progress.',
      'Forces the physical write before finishing.',
    ],
    examples: [
      { title: 'Create an installation USB stick without picking the wrong disk', explanation: 'The TRAN column lets you recognise the USB stick; the checksum vouches for the image; conv=fsync makes sure everything is written before you pull the stick out.' },
    ],
    alternatives: {
      'linux-lsblk': 'To identify the target before writing.',
      'linux-rsync': 'To copy files rather than a whole disk.',
    },
  },

  'linux-df': {
    summary: 'Shows the space used and available on each mounted file system.',
    history: 'Short for “disk free”, present since Unix V1.',
    internals: 'df asks the kernel (statfs) about each mount point. It counts the allocated blocks, including those of deleted files still held open by a program.',
    syntax: 'df [-h] [-i] [path]',
    why: 'A full disk makes services fail without a clear message: database in read-only mode, logs no longer written, updates impossible. df tells you in a second whether that is the case.',
    whenToUse: 'As soon as a service fails for no obvious reason, or you see “No space left on device”. To find out which folder takes up the space, follow up with du.',
    context: 'No special rights.',
    bestPractices: [
      'Also look at inodes (df -i): a disk can be “full” of small files while gigabytes remain.',
      'If df and du disagree, look for deleted files still open: sudo lsof +L1.',
      'About 5% of each ext4 partition is reserved for root: a user can see 100% while root can still write.',
    ],
    commonErrors: [
      { error: 'df shows 100% but du does not find the files', cause: 'A deleted file is still open by a process (often a log): the space is only freed when it is closed.', fix: 'sudo lsof +L1 to find the process, then restart it cleanly.' },
    ],
    risks: ['Read only.'],
    parameters: [
      'Readable sizes (GB, MB).',
      'Shows inodes instead of blocks.',
      'Shows the file system type (ext4, xfs, tmpfs…).',
    ],
    examples: [
      { title: 'A PostgreSQL service refuses to write', explanation: 'We check the partition holding the data, in blocks then in inodes. If it is full, du will say what to clean up.' },
    ],
    alternatives: {
      'linux-du': 'To find which folder takes up the space once the full partition is identified.',
    },
  },
};
