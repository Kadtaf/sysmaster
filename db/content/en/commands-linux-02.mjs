// Linux command sheets (dig to fsck), English translation (French is the reference; see index.mjs).
export default {
  'linux-dig': {
    summary: 'Queries DNS servers and shows their detailed answer.',
    history: 'Shipped with BIND (Internet Systems Consortium). “Domain Information Groper”.',
    internals: 'dig sends a DNS query (UDP 53, or TCP if the answer is too long) and shows the raw answer: return code, records, time to live (TTL) and the server that answered.',
    syntax: 'dig [@server] name [type] [+short]',
    why: 'Many “network failures” are name resolution failures. dig separates the two: if dig answers but the application fails, the problem is elsewhere.',
    whenToUse: 'When a site “does not work” although its IP address responds, after changing a DNS record, or to compare two DNS servers.',
    context: 'dnsutils package (Debian, Ubuntu) or bind-utils (Red Hat). No special rights.',
    bestPractices: [
      'Compare the local resolver with a public one: dig name, then dig @1.1.1.1 name.',
      'Read the status: NXDOMAIN (the name does not exist) does not have the same cause as SERVFAIL (the server could not answer).',
      'After a change, look at the TTL: it tells you how long caches will keep the old value.',
    ],
    commonErrors: [
      { cause: 'Package not installed.', fix: 'sudo apt install dnsutils (or dnf install bind-utils).' },
    ],
    risks: ['Read only.'],
    parameters: [
      ['@server', 'Queries this server instead of the configured resolver.'],
      'Record type requested.',
      'Only the answer.',
      'Follows the resolution from the root servers: shows where it breaks.',
    ],
    examples: [
      { title: 'The site responds on its IP but not on its name', explanation: 'If the internal resolver answers and the public one does not, it is a normal internal name. If neither answers, the record is missing.' },
    ],
    alternatives: {
      'linux-ip': 'When even the IP addresses do not respond: the problem is below DNS.',
      'windows-nslookup': 'The equivalent available on Windows.',
    },
  },

  'linux-dmesg': {
    summary: 'Shows the kernel’s messages: hardware detection, disk errors, out-of-memory kills.',
    history: 'Present since the first Unix systems (“display message”). The Linux version is part of util-linux and has shown readable dates since 2011.',
    internals: 'The kernel writes its messages to a circular buffer in memory (ring buffer). dmesg reads it through /dev/kmsg or syslog(2). The buffer has a fixed size: the oldest messages disappear; journald keeps them if it is active.',
    syntax: 'dmesg [-T] [-l levels] [-w] [-H]',
    why: 'Hardware and kernel problems (a disk returning I/O errors, a USB stick recognised or not, a process killed by the OOM killer) often appear nowhere else.',
    whenToUse: 'After plugging in hardware, an I/O error or an unexplained process stop. For history across several boots, journalctl -k -b -1.',
    context: 'On many recent distributions, reading is restricted to root (kernel.dmesg_restrict=1): use sudo.',
    bestPractices: [
      'Use -T for readable dates (approximate after a suspend).',
      'Filter the serious levels: dmesg -l err,crit,alert,emerg.',
      'Follow live with -w while plugging in a device.',
      'Do not clear the buffer on a machine with an ongoing incident.',
    ],
    commonErrors: [
      { cause: 'Reading the buffer is restricted to root on this distribution.', fix: 'sudo dmesg, or journalctl -k for a user in the adm or systemd-journal group.' },
    ],
    risks: [
      'Reading changes nothing.',
      'dmesg -C clears the buffer: messages useful for diagnosis are lost if they were not recorded elsewhere.',
    ],
    parameters: [
      'Readable dates instead of seconds since boot.',
      ['-l levels', 'Filters by level (err, warn, info…).'],
      'Follows new messages live.',
      'Readable display with paging and colours.',
      'Clears the message buffer.',
    ],
    examples: [
      { title: 'Is the disk failing?', explanation: 'Repeated “I/O error” messages or link resets on the same disk herald a failure: back up first, then check with smartctl.' },
    ],
    alternatives: {
      'linux-journalctl': 'For kernel messages from previous boots (journalctl -k -b -1).',
      'linux-free': 'To confirm a lack of memory after an OOM killer stop.',
    },
  },

  'linux-dnf': {
    summary: 'Installs, updates and removes software on Red Hat Enterprise Linux, Fedora, Rocky Linux and AlmaLinux.',
    history: 'Successor to yum, introduced in Fedora 22 (2015), then RHEL 8. It keeps the same syntax with a more reliable dependency resolver.',
    internals: 'dnf reads the metadata of the configured repositories (/etc/yum.repos.d), checks the GPG signatures, resolves dependencies with libsolv, downloads the RPM packages, then installs them in a transaction that it records in its history.',
    syntax: 'sudo dnf <install|upgrade|remove|search|info|history> [package…]',
    why: 'Install software with its dependencies from signed sources, apply security fixes and be able to undo a transaction.',
    whenToUse: 'On Red Hat family distributions. On Debian and Ubuntu, the equivalent is apt.',
    context: 'Root for any change; search, info and list do not need it.',
    bestPractices: [
      'Read the list of affected packages before answering yes.',
      'Look at dnf history to see what changed, and dnf history undo N to go back.',
      'For security fixes only: dnf upgrade --security.',
      'Then check whether a reboot is needed: dnf needs-restarting -r.',
    ],
    commonErrors: [
      { cause: 'Wrong name, or repository (EPEL, CodeReady) not enabled.', fix: 'Search with dnf search; enable the required repository if the package comes from EPEL.' },
      { error: 'The service no longer works after the update', cause: 'Version change incompatible with the configuration or the application.', fix: 'Find the transaction with dnf history, then dnf history undo N, and read the release notes before trying again.' },
    ],
    risks: [
      'search, info, list and check-update only read.',
      'An update can change the version of software an application depends on, or require a reboot (kernel, glibc).',
      'dnf remove also removes the packages that depend on the one being removed: read the list again before confirming.',
    ],
    parameters: [
      ['install package', 'Installs a package and its dependencies.'],
      'Updates everything, or only security fixes.',
      ['remove package', 'Removes a package and what depends on it.'],
      'Transaction history, and undo.',
      'Lists the available updates.',
    ],
    examples: [
      { title: 'Apply security fixes and know whether to reboot', explanation: 'We first see what is going to change, apply only the security fixes, then know whether a reboot is needed (kernel or core libraries).' },
    ],
    alternatives: {
      'linux-apt': 'The equivalent on Debian and Ubuntu.',
      'linux-systemctl': 'To restart a service after updating it.',
    },
  },

  'linux-du': {
    summary: 'Calculates the disk space taken up by files and folders.',
    history: 'Short for “disk usage”, present since Unix V1.',
    internals: 'du walks the tree and adds up the blocks actually allocated to each file (stat), which can differ from the apparent size for sparse files.',
    syntax: 'du [-sh] [--max-depth=N] path…',
    why: 'After df, which says which partition is full, du says which folder is responsible. You can then clean up the real cause instead of deleting at random.',
    whenToUse: 'To go down folder by folder to the source of a full disk. For the overall state of the partitions, df.',
    context: 'You need the right to read the folders walked: use sudo for system folders, otherwise the totals will be underestimated.',
    bestPractices: [
      'Go down one level at a time: du -h --max-depth=1 /var | sort -h.',
      'Add -x so as not to count other partitions mounted inside the folder.',
    ],
    risks: [
      'Read only.',
      'On a very large tree or a network share, du can put heavy load on the disks for several minutes.',
    ],
    parameters: [
      'A single total per argument.',
      'Readable sizes.',
      'One total per direct subfolder.',
      'Stays on the same file system.',
    ],
    examples: [
      { title: 'Find the folder that fills /var', explanation: 'The biggest folders appear at the bottom. Repeat on the biggest one until you find the cause, often logs or a cache.' },
    ],
    alternatives: {
      'linux-df': 'To find out first which partition is full.',
      'linux-find': 'To list the biggest files directly.',
    },
  },

  'linux-env': {
    summary: 'Shows the environment variables, or runs a command with a modified environment.',
    history: 'Present in Unix System III (1980) and standardised by POSIX. It is also used in the first line of scripts: #!/usr/bin/env python3.',
    internals: 'Each process receives a copy of its parent’s environment. env shows it, or adds, removes or clears variables before running the requested command, without touching the current shell’s environment.',
    syntax: 'env   |   env [-i] [-u NAME] [NAME=value…] command',
    why: 'Many “it works for me but not in the service” cases come from a different environment: PATH, language, proxy, configuration variables.',
    whenToUse: 'To compare a session’s environment with a service’s, or test a command with a different variable. For a systemd service, the actual environment can be read in /proc/PID/environ.',
    context: 'Available everywhere, no rights needed.',
    bestPractices: [
      'Filter with grep rather than displaying and sharing the whole environment.',
      'Use env -i to reproduce the minimal environment of a service or of cron.',
      'Do not store secrets in variables exported in the profile.',
    ],
    commonErrors: [
      { error: 'command not found in a service, although the command works in the terminal', cause: 'The service’s PATH is shorter than the interactive session’s.', fix: 'Compare with env -i PATH=/usr/bin:/bin command, then use absolute paths or set PATH in the service.' },
    ],
    risks: [
      'The output can reveal secrets (tokens, passwords passed as variables): do not paste it as is into a ticket.',
    ],
    parameters: [
      ['(no argument)', 'Shows every environment variable.'],
      ['NAME=value command', 'Runs the command with this extra variable.'],
      'Starts with an empty environment.',
      ['-u NAME', 'Removes a variable for this command.'],
    ],
    examples: [
      { title: 'Compare a service’s environment with the session’s', explanation: 'We compare the variables that often change behaviour: a missing proxy or a reduced PATH on the service side explains many failures.' },
    ],
    alternatives: {
      'linux-systemctl': 'To set a service’s environment (systemctl edit, Environment=).',
      'linux-crontab': 'For the minimal environment of scheduled tasks.',
    },
  },

  'linux-ethtool': {
    summary: 'Shows and adjusts a network card’s settings: link speed and duplex, driver, hardware errors.',
    history: 'Created in 1998 for Ethernet cards on Linux, now maintained with the kernel.',
    internals: 'ethtool talks to the card’s driver (the kernel’s ethtool interface, now via netlink). It exposes the negotiated speed, duplex, link state, driver and firmware version, and hardware-specific error counters.',
    syntax: 'ethtool interface   |   ethtool -S interface   |   ethtool -i interface',
    why: 'Detect a link negotiated at 100 Mb/s instead of 1 Gb/s, or CRC errors that betray a faulty cable or socket.',
    whenToUse: 'For network slowness limited to one machine. For addresses and routes, ip; for the network path, mtr.',
    context: 'Reading is often possible without root; changes (-s) require root.',
    bestPractices: [
      'Leave auto-negotiation enabled, on both sides.',
      'Compare the error counters (-S) a few minutes apart: what matters is whether they increase.',
      'Change the cable or port before changing settings.',
    ],
    commonErrors: [
      { error: 'Speed: 100Mb/s on a gigabit card', cause: 'Damaged or wrong-category cable, or a limited switch port.', fix: 'Change the cable, try another port, check the switch configuration.' },
    ],
    risks: [
      'ethtool, -i and -S only read.',
      'Forcing speed or duplex (-s) on a remote interface can cut the link and your access to the machine.',
    ],
    parameters: [
      ['(no option)', 'Speed, duplex, auto-negotiation, link state.'],
      'Driver and firmware.',
      'Detailed card statistics (errors, drops).',
      'Forces speed and duplex.',
    ],
    examples: [
      { title: 'The server is slow on the network: is the link good?', explanation: 'A lower speed than expected or non-zero error counters (CRC especially) point to a physical problem: cable, socket or port.' },
    ],
    alternatives: {
      'linux-ip': 'For addresses, routes and the logical state of interfaces.',
      'windows-get-netadapter': 'The equivalent on Windows.',
    },
  },

  'linux-find': {
    summary: 'Searches for files in a tree by name, type, size, date or permissions.',
    history: 'Appeared in Unix Version 5 (1974). The GNU version (findutils) adds -delete, -printf and many tests.',
    internals: 'find walks the tree recursively and evaluates an expression from left to right for each entry. Actions (-print, -exec, -delete) only apply to entries that pass the tests before them.',
    syntax: 'find [path…] [tests] [actions]',
    why: 'Find a configuration file, the large files filling a disk or the files changed just before a failure, without going through everything by hand.',
    whenToUse: 'For a search by criteria (size, date, name). To list a single folder, ls is enough. To search for text inside files, use grep -r.',
    context: 'Available everywhere. Folders you cannot read produce “Permission denied” errors without stopping the search.',
    bestPractices: [
      'Always run the same command with -print first, re-read the list, and only then add -delete.',
      'Put -delete last in the expression.',
      'Limit the depth with -maxdepth and stay on a single file system with -xdev.',
      'Only redirect permission errors (2>/dev/null) after checking that they hide nothing important.',
    ],
    commonErrors: [
      { cause: 'An unprotected pattern like *.log was expanded by the shell before reaching find.', fix: 'Put the pattern in quotes: find . -name "*.log".' },
      { error: 'The whole folder disappeared after a find -delete', cause: '-delete was placed before the -name test, so it applied to every entry.', fix: 'Restore from the backup. In future: test with -print, and always put -delete last.' },
    ],
    risks: [
      'Without an action, find only lists.',
      'With -delete or -exec rm, find deletes everything that matches, with no recycle bin. A misplaced test (for example -delete before -name) deletes the whole path walked.',
    ],
    parameters: [
      ['-name pattern', 'Name matching the pattern (case sensitive; -iname to ignore case).'],
      'Only files (f) or directories (d).',
      'Files larger than 100 MiB (- for “less than”).',
      'Modified less than a day ago (+7: more than 7 days ago).',
      'Does not go into other mounted file systems.',
      'Runs a command on the files found. The risk is that of the command run.',
      'Deletes the entries found, permanently.',
    ],
    examples: [
      { title: 'Find what fills the root partition', explanation: '-xdev stays on the partition concerned; ls -lh shows the size and date of the large files so you can decide what to do.' },
      { title: 'Purge application logs older than 30 days, in two steps', explanation: 'The first command shows exactly what would be deleted. The second only changes the action, placed last.' },
    ],
    alternatives: {
      'linux-ls': 'To look at a single folder.',
      'linux-du': 'To find which folder takes up the most space, before looking for files.',
    },
  },

  'linux-findmnt': {
    summary: 'Shows mounted file systems as a tree, and checks the syntax of /etc/fstab.',
    history: 'Added to util-linux in 2010, it replaces reading /proc/mounts and mount’s output raw.',
    internals: 'findmnt reads /proc/self/mountinfo (what is mounted) and /etc/fstab (what should be). --verify checks fstab: volumes not found, unknown options, missing mount points.',
    syntax: 'findmnt [mountpoint|device] [-t type]   |   sudo findmnt --verify',
    why: 'Know exactly what is mounted where and with which options (read only?), and avoid a mistake in fstab blocking the next boot.',
    whenToUse: 'To inspect mounts or after any change to /etc/fstab. For free space, df; for disks, lsblk.',
    context: 'Available everywhere, no rights needed for display.',
    bestPractices: [
      'Run findmnt --verify after each change to /etc/fstab, before rebooting.',
      'Check for the ro option on a volume that refuses writes.',
      'Filter by type (-t ext4,xfs) to hide virtual mounts.',
    ],
    commonErrors: [
      { cause: 'fstab refers to a volume that does not exist (disk removed, UUID copied wrongly).', fix: 'Fix the UUID (blkid) or add nofail if the volume is optional, before the next reboot.' },
    ],
    risks: ['Reading and checking only.'],
    parameters: [
      ['mountpoint', 'Shows a single mount point.'],
      ['-t type', 'Filters by file system type.'],
      'Checks /etc/fstab.',
      ['-o columns', 'Columns shown (TARGET, SOURCE, FSTYPE, OPTIONS).'],
    ],
    examples: [
      { title: 'The volume refuses writes: is it read only?', explanation: 'If OPTIONS starts with ro, the kernel has remounted the volume read only, often after errors: look at dmesg before anything else.' },
    ],
    alternatives: {
      'linux-mount': 'To mount or remount a volume.',
      'linux-df': 'For the free space of mounted volumes.',
    },
  },

  'linux-free': {
    summary: 'Shows RAM and swap space: total, used, available.',
    history: 'Part of procps since the early 1990s. The “available” column was added in 2014 to correct a misleading reading of “free”.',
    internals: 'free reads /proc/meminfo. The available column is the kernel’s estimate of the memory usable without resorting to swap: free memory plus reclaimable caches.',
    syntax: 'free [options]',
    why: 'Find out whether slowness or a process stop comes from a lack of memory. Linux uses free memory as disk cache: a free column close to zero is normal; available is what counts.',
    whenToUse: 'For a first look at memory. To find out which process uses it, use ps or top; for a sudden stop, look for “Out of memory” in the log.',
    context: 'Available everywhere, no special rights. In a container, free often shows the host’s memory, not the container’s limit.',
    bestPractices: [
      'Read the available column, not free.',
      'Use -h for readable units.',
      'If swap is heavily used and available is low, find the responsible process before adding memory.',
    ],
    commonErrors: [
      { error: '“Only 200 MB left free!”', cause: 'Reading the free column, which excludes the disk cache.', fix: 'Look at available: it is the memory actually usable. The cache is freed automatically when needed.' },
    ],
    risks: ['Read only.'],
    parameters: [
      'Readable units (Mi, Gi).',
      'Refreshes every N seconds.',
      'Splits buffers and cache into two columns.',
    ],
    examples: [
      { title: 'Did the server run out of memory?', explanation: 'free shows the current state; the kernel log tells you whether the OOM killer killed a process in the last 24 hours, and which one.' },
    ],
    alternatives: {
      'linux-ps': 'To find the processes using the memory (ps aux --sort=-rss).',
      'linux-journalctl': 'To find stops caused by a lack of memory.',
    },
  },

  'linux-fsck': {
    summary: 'Checks and repairs the structure of a file system (mainly ext4) after a sudden shutdown or disk errors.',
    history: 'Present since the Unix systems of the 1980s. On Linux, fsck is a front end that calls each file system’s own tool (e2fsck for ext2/3/4, xfs_repair for XFS).',
    internals: 'fsck walks the metadata: inodes, blocks, directories, link counts. It compares what is declared with what is actually used and fixes the inconsistencies; orphaned files are put in lost+found. On a file system mounted read-write, these fixes would conflict with the kernel.',
    syntax: 'sudo fsck [-n] [-y] device   (unmounted volume)',
    why: 'After a power cut or I/O errors, an inconsistent file system can switch to read only or lose data. fsck puts the structure back in order.',
    whenToUse: 'When the kernel reports file system errors, a volume switches to read only or the boot asks for it. If the disk itself is failing (hardware errors in dmesg), copy the data first.',
    context: 'Root, on an unmounted volume. For the root file system, at boot (rescue mode or fsck.mode=force) or from a rescue system.',
    bestPractices: [
      'Check that the volume is unmounted (findmnt device must return nothing).',
      'Start with fsck -n to measure the extent of the damage.',
      'On a disk returning hardware errors, make an image (ddrescue) and repair the copy.',
      'For XFS, use xfs_repair, not fsck.',
    ],
    commonErrors: [
      { cause: 'The volume is still mounted; e2fsck refuses so as not to corrupt it.', fix: 'Unmount it (umount), stopping the services that use it first; for the root file system, go through the boot.' },
      { error: 'The volume switches back to read only soon after the repair', cause: 'The disk itself is producing errors; the repair only treats the symptom.', fix: 'Read dmesg and the SMART status (smartctl -a), back up, then replace the disk.' },
    ],
    risks: [
      'fsck -n checks without changing anything.',
      'Running a repair on a volume mounted read-write corrupts the file system.',
      'Repairs can delete damaged files or move them into lost+found; on a failing disk, the extra activity can make the failure worse.',
    ],
    parameters: [
      'Checks without changing anything.',
      'Answers yes to every repair offered.',
      'Forces the check even if the file system seems clean.',
      'Checks every volume listed in /etc/fstab.',
    ],
    examples: [
      { title: 'A data disk switches to read only', explanation: 'dmesg says whether it is a structural problem or a failing disk. We stop the service, unmount, assess, then repair, and mount again.' },
    ],
    alternatives: {
      'linux-dmesg': 'To find out whether the error comes from the disk or the file system.',
      'windows-chkdsk': 'The equivalent on Windows.',
    },
  },
};
