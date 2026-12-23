// Linux command sheets (logrotate to nc), English translation (French is the reference; see index.mjs).
export default {
  'linux-logrotate': {
    summary: 'Rotates, compresses and deletes old logs according to rules, so they do not fill the disk.',
    history: 'Written by Erik Troan at Red Hat in 1996, present on almost every distribution.',
    internals: 'logrotate runs every day (systemd timer or cron). For each file described in /etc/logrotate.conf and /etc/logrotate.d, it renames the log, creates a new one, compresses the old ones and deletes those beyond the configured number. postrotate can ask the service to reopen its log.',
    syntax: 'sudo logrotate [-d] [-f] /etc/logrotate.d/file',
    why: 'An application log without rotation grows until it fills the disk and stops the service; rotation also sets how long the data it contains is kept (GDPR).',
    whenToUse: 'For any text log written by an application. systemd logs (journald) have their own limit (SystemMaxUse).',
    context: 'Root to test or force a rotation. The rules are in /etc/logrotate.d/.',
    bestPractices: [
      'Test each new rule with -d before relying on it.',
      'Align rotate and the frequency with the retention period decided.',
      'Plan postrotate (service reload) or copytruncate.',
      'Add missingok and notifempty to avoid needless errors.',
    ],
    commonErrors: [
      { cause: 'The log’s directory is writable by a group or by everyone.', fix: 'Fix the directory’s permissions, or add the su user group directive to the rule.' },
    ],
    risks: [
      '-d simulates and takes no action.',
      'A rule that is too short (rotate 1) deletes logs still useful for an investigation; too long, and it keeps personal data beyond the planned period.',
      'Without copytruncate or postrotate, the service keeps writing into the old, renamed file.',
    ],
    parameters: [
      'Detailed simulation, changing nothing.',
      'Forces an immediate rotation.',
      'Shows what is done.',
      'Directives: number of logs kept and frequency.',
    ],
    examples: [
      { title: 'Set up rotation for an application’s logs', explanation: 'Thirty days of compressed logs are kept, then deleted; the service reopens its file after each rotation. -d checks the rule without touching anything.' },
    ],
    alternatives: {
      'linux-journalctl': 'For systemd logs, managed by journald.',
      'linux-gzip': 'To compress old logs as a one-off.',
    },
  },

  'linux-ls': {
    summary: 'Lists a directory’s contents, with permissions, owner, size and date if needed.',
    history: 'Present from the very first version of Unix (1971), under a name inherited from Multics’ “list” command.',
    internals: 'ls reads the directory’s entries (getdents) then, in long format, calls stat() on each file to get permissions, owner, size and dates.',
    syntax: 'ls [options] [path…]',
    why: 'Before changing, copying or deleting anything, you need to see what is really there and who owns it. Most “file not found” or “permission denied” errors can be understood from one line of ls -l.',
    whenToUse: 'Before any file operation, to check a path, an owner or permissions. To search for a file in a tree, prefer find; for space used, du.',
    context: 'Any POSIX shell. No special rights: you only need read (r) and traverse (x) rights on the directory listed.',
    bestPractices: [
      'Use ls -la to also see hidden files (starting with a dot), often configuration files.',
      'Add -h for readable sizes (KB, MB).',
      'Do not parse ls output in a script: names with spaces break it. Use find or a loop over globs.',
    ],
    commonErrors: [
      { cause: 'The r (list) or x (traverse) right on the directory is missing.', fix: 'Check the parent directory’s permissions with ls -ld path, then ask for access or use sudo if justified.' },
    ],
    risks: ['Read only: changes nothing.'],
    parameters: [
      'Long format: type, permissions, link count, owner, group, size, date.',
      'Also shows hidden files, including . and ..',
      'Human-readable sizes (with -l).',
      'Sorts by modification date, most recent first.',
      'Shows the directory itself rather than its contents (useful with -l to see its permissions).',
    ],
    examples: [
      { title: 'See the recent files in a log folder', explanation: 'The most recently modified files appear first: that is where the current incident is.' },
      { title: 'Understand a “Permission denied”', explanation: 'Shows the permissions of the folder and the file: you need x on the folder to reach the file, and r on the file to read it.' },
    ],
    alternatives: {
      'linux-find': 'To search a whole tree for files by name, size or date.',
      'linux-du': 'To find out how much space a folder takes up.',
    },
  },

  'linux-lsblk': {
    summary: 'Lists disks, partitions and volumes with their size, type and mount point, as a tree.',
    history: 'Added to util-linux in 2010. It replaces reading /proc/partitions and fdisk -l by hand for a simple inventory.',
    internals: 'lsblk reads /sys/block and the udev database: it does not touch the disks themselves, which makes it safe and fast.',
    syntax: 'lsblk [options] [device…]',
    why: 'Before formatting, mounting or extending anything, you need to know which disk is which. Mixing up /dev/sdb and /dev/sdc is the mistake that wipes the wrong data.',
    whenToUse: 'To identify an added disk, check a partition’s size or the LVM and encryption stack. For a mounted file system’s free space, use df.',
    context: 'Available on all recent distributions. No rights needed for the inventory; some columns (UUID) may require root.',
    bestPractices: [
      'Use lsblk -f to also see the file system, label and UUID.',
      'Rely on size, model and serial number (lsblk -o NAME,SIZE,MODEL,SERIAL) rather than the sdX name, which can change at boot.',
      'Refer to disks by UUID in /etc/fstab.',
    ],
    commonErrors: [
      { error: 'The new disk does not appear', cause: 'On a virtual machine, the kernel has not yet seen the hot-added disk.', fix: 'Rescan the bus (echo "- - -" | sudo tee /sys/class/scsi_host/host*/scan) or reboot, then run lsblk again.' },
    ],
    risks: ['Read only: lsblk modifies no disk.'],
    parameters: [
      'Shows file system, label, UUID and space used.',
      ['-o columns', 'Chooses the columns (NAME, SIZE, TYPE, MOUNTPOINTS, MODEL, SERIAL…).'],
      'Shows full paths (/dev/sda1).',
      'Disks only, without their partitions.',
    ],
    examples: [
      { title: 'Identify the disk that has just been added', explanation: 'The new disk is the one with the right size, with no partition and no mount point: that one, and only that one, is the disk to partition.' },
    ],
    alternatives: {
      'linux-df': 'For the free space of mounted file systems.',
      'linux-mount': 'To mount a volume once identified.',
    },
  },

  'linux-lsof': {
    summary: 'Lists the files opened by processes: files, directories, network sockets and devices.',
    history: 'Written by Vic Abell in 1994, ported to most Unix systems. On Unix “everything is a file”, hence its usefulness well beyond ordinary files.',
    internals: 'lsof walks each process’s /proc/<pid>/fd and /proc/<pid>/maps and shows, for each descriptor, its type and target. Without root, it only sees your own processes.',
    syntax: 'lsof [-p PID] [-u user] [-i [:port]] [+D directory] [file]',
    why: 'Understand why a disk stays full after a large file was deleted, why a partition refuses to unmount, or which program holds a port.',
    whenToUse: 'To find who uses a file, a mount point or a port. For ports only, ss -ltnp is faster.',
    context: 'Often needs installing (lsof package). sudo is needed to see other users’ processes.',
    bestPractices: [
      'Always filter (a file, a port, a PID): the full output is huge.',
      'Add -n -P to avoid resolving names and ports.',
      'Look for files deleted but still open with lsof +L1.',
    ],
    commonErrors: [
      { error: 'df shows a full disk while du finds nothing', cause: 'A deleted file is still open by a process (often a log): the space is only freed when it is closed.', fix: 'sudo lsof +L1 to find the process, then restart it cleanly (or reload the service) to free the space.' },
    ],
    risks: [
      'Read only. On a machine with millions of open files, an unfiltered lsof can take a long time.',
    ],
    parameters: [
      'Connections and listening ports (all, or a specific port).',
      'Files opened by a process.',
      ['-u user', 'Files opened by an account’s processes.'],
      ['+D directory', 'Files opened under a directory (recursive, slow).'],
      'Files deleted but still open.',
      'No name or port resolution.',
    ],
    examples: [
      { title: 'Find the “ghost” disk space', explanation: 'The last lines show the largest files that are deleted but still open, and the process holding them. Restarting it frees the space.' },
      { title: 'Why does /mnt/usb refuse to unmount?', explanation: 'Shows the processes (often a shell sitting in that directory) using the mount; just close them or move out.' },
    ],
    alternatives: {
      'linux-ss': 'For network ports and connections only.',
      'linux-du': 'For the space taken up by visible files.',
    },
  },

  'linux-lvextend': {
    summary: 'Extends an LVM logical volume and, with -r, the file system it contains, without stopping the service.',
    history: 'LVM2 has been Linux’s logical volume manager since 2002; it lets you extend a volume live by adding space taken from a volume group.',
    internals: 'LVM stacks three levels: physical volumes (disks), volume group (pool of space) and logical volumes (flexible partitions). lvextend reserves extra extents from the group; -r then calls resize2fs or xfs_growfs so that the file system uses the new space.',
    syntax: 'sudo lvextend -r -L +size /dev/group/volume   |   -l +100%FREE',
    why: 'When a partition is full, extend it in a few seconds, without rebooting or moving data, if the group has free space.',
    whenToUse: 'On a system that uses LVM (lvs answers). If the group has no space left, add a disk first (pvcreate, vgextend). Shrinking a volume is another, risky operation, and impossible with XFS.',
    context: 'Root. The volume group must have free space (vgs, VFree column).',
    bestPractices: [
      'Always use -r to extend the file system in the same command.',
      'Write the size with + (add) to avoid any ambiguity.',
      'Check the free space (vgs) before, and the result (df -h) after.',
    ],
    commonErrors: [
      { cause: 'The volume group does not have enough free space left.', fix: 'Add a disk to the group (pvcreate then vgextend), or ask for less space.' },
    ],
    risks: [
      'Extending with -r loses no data and is done live for ext4 and XFS.',
      'Without -r, the volume grows but not the file system: df shows no gain.',
      'Confusing -L +10G (add) and -L 10G (final size) can attempt a shrink; lvextend refuses it, but lvresize or lvreduce would accept it and destroy data.',
    ],
    parameters: [
      'Adds the given size (+10G).',
      'Adds all the group’s free space.',
      'Also extends the file system.',
      'Simulates without changing anything.',
    ],
    examples: [
      { title: '/var is full: add 10 GB live', explanation: 'vgs confirms the group’s free space; -r extends the volume then the file system; df shows the new space, with no reboot.' },
    ],
    alternatives: {
      'linux-df': 'To check the space before and after.',
      'linux-lsblk': 'To see the stack of disks and LVM volumes.',
    },
  },

  'linux-mkfs': {
    summary: 'Creates a file system (formats) on a partition or volume: ext4, XFS, etc.',
    history: 'Present since the first Unix systems. On Linux, mkfs calls mkfs.ext4, mkfs.xfs and the others according to the -t option.',
    internals: 'mkfs writes the empty structures of a new file system: superblock, inode tables, journal. The old content is not erased byte by byte, but it becomes unreachable by normal means.',
    syntax: 'sudo mkfs.ext4 [-L label] device   |   sudo mkfs.xfs [-L label] device',
    why: 'Prepare a new disk or partition before files can be stored on it.',
    whenToUse: 'Only on a new volume or one whose content must go. To repair an existing file system, fsck; to extend it, resize2fs or xfs_growfs.',
    context: 'Root. The volume must not be mounted.',
    bestPractices: [
      'Identify the volume by its size, model and lack of a mount point with lsblk, just before the command.',
      'Check that it contains nothing useful: sudo blkid device must be empty for a new disk.',
      'Give a label (-L) so you can recognise it later.',
      'Type the device name last, after re-reading the line.',
    ],
    commonErrors: [
      { cause: 'The volume already contains a file system: it may be the wrong disk.', fix: 'Answer no, check again with lsblk -f, and only continue if that content really must go.' },
    ],
    risks: [
      'mkfs on the wrong device makes all its data unreachable, with no confirmation in most cases. Mixing up /dev/sdb and /dev/sdc is the classic mistake.',
    ],
    parameters: [
      ['-t type', 'File system type (with the generic mkfs).'],
      ['-L label', 'Readable name of the volume.'],
      'Simulates: shows what would be created without writing anything.',
      'Overwrites an existing file system without asking.',
    ],
    examples: [
      { title: 'Format the new data disk, and only that one', explanation: 'We confirm the target just before acting, then check that the volume carries the new file system and its label.' },
    ],
    alternatives: {
      'linux-lsblk': 'To identify the right volume before formatting.',
      'linux-mount': 'To mount the volume once formatted.',
      'windows-diskpart': 'The equivalent on Windows.',
    },
  },

  'linux-mount': {
    summary: 'Attaches a file system (disk, network share, image) to a directory in the tree, or lists mounts.',
    history: 'Present from the first Unix systems: a single tree where each disk is “mounted” on a directory. The Linux version is part of util-linux.',
    internals: 'mount calls mount() (or the newer fsopen/fsmount API): the kernel attaches the file system to the target directory, which then hides its previous content. Permanent mounts are described in /etc/fstab, read at boot.',
    syntax: 'sudo mount [-t type] [-o options] device directory',
    why: 'Make an added disk, an NFS share or an image accessible; or remount a file system read only to protect it during a repair.',
    whenToUse: 'To mount as a one-off or test a line before writing it to /etc/fstab. To list what is mounted readably, findmnt or df -h are clearer.',
    context: 'Mounting requires root (except fstab entries marked user). The target directory must exist.',
    bestPractices: [
      'After editing /etc/fstab, run sudo mount -a then findmnt --verify before any reboot.',
      'Add nofail to non-essential disks (data disks, network shares) so that their absence does not block the boot.',
      'Refer to volumes by UUID=… in fstab.',
      'Mount a disk to examine or recover read only (-o ro).',
    ],
    commonErrors: [
      { cause: 'Wrong file system type, missing client tool (nfs-common, cifs-utils) or damaged volume.', fix: 'Check the type with lsblk -f, install the client package, look at dmesg for details.' },
      { error: 'Boot stuck in emergency mode after editing fstab', cause: 'A line in /etc/fstab refers to a missing volume or an invalid option.', fix: 'In the emergency shell, remount / read-write (mount -o remount,rw /), fix or comment out the line, then reboot.' },
    ],
    risks: [
      'mount with no arguments only lists.',
      'Mounting on a non-empty directory hides its content: a service may then write to the wrong place, or seem to have lost its files.',
      'A wrong entry in /etc/fstab can stop the machine from booting.',
    ],
    parameters: [
      ['-t type', 'File system type (ext4, xfs, nfs, cifs…).'],
      'Read-only mount.',
      'Remounts an already mounted system with other options.',
      'Mounts everything described in /etc/fstab (also serves as a test).',
      'Makes a directory visible in a second location.',
    ],
    examples: [
      { title: 'Add a data disk permanently and safely', explanation: 'The UUID does not change if the disk changes name. nofail avoids a blocked boot. mount -a tests the line right away rather than at the next reboot.' },
    ],
    alternatives: {
      'linux-lsblk': 'To identify the right volume before mounting it.',
      'linux-df': 'To see the space on mounted volumes.',
    },
  },

  'linux-mtr': {
    summary: 'Combines traceroute and continuous ping: measures losses and latency live at each router on the path.',
    history: 'Written by Matt Kimball in 1997 (“Matt’s traceroute”), now maintained by Roger Wolff.',
    internals: 'mtr sends probes in a loop with increasing TTL, like traceroute, and accumulates statistics per hop: loss percentage, average, best and worst latency, and deviation.',
    syntax: 'mtr [-n] [-r -c N] [-T -P port] destination',
    why: 'Give the provider a report with figures showing at which hop the losses start, rather than “the Internet is slow”.',
    whenToUse: 'For intermittent losses or slowness. For a simple test, ping; for a one-off picture of the path, traceroute.',
    context: 'mtr package (or mtr-tiny), no special rights for everyday use.',
    bestPractices: [
      'Use report mode (-r -c 100) for a result to attach to a ticket.',
      'Add -n to avoid name resolution.',
      'Only take into account losses that persist all the way to the destination.',
      'Try -T -P 443 if ICMP is filtered.',
    ],
    commonErrors: [
      { error: '60% loss on one hop, 0% at the destination', cause: 'The router limits its ICMP replies but does forward the traffic.', fix: 'Ignore that hop; only losses that continue to the end matter.' },
    ],
    risks: [
      'Sends probes, with no effect. Losses on an intermediate hop that do not show up further along are not a problem.',
    ],
    parameters: [
      'Report mode after N probes per hop.',
      'No name resolution.',
      'TCP probes to a port.',
      'Wide report, full names.',
    ],
    examples: [
      { title: 'Prove to the provider where packets are lost', explanation: '200 probes per hop give reliable percentages; if losses start at a hop inside the provider and persist to the end, the report shows it clearly.' },
    ],
    alternatives: {
      'linux-traceroute': 'For a one-off picture of the path.',
      'windows-pathping': 'The equivalent on Windows.',
    },
  },

  'linux-mv': {
    summary: 'Moves or renames files and directories.',
    history: 'Present from the very first version of Unix (1971). Renaming and moving are the same operation: changing a file’s path.',
    internals: 'On the same file system, mv calls rename(): only the directory entry changes, which is instant and atomic. Between two file systems, mv copies then deletes the source, which can be slow and leave a partial copy if interrupted.',
    syntax: 'mv [options] source… destination',
    why: 'Rename a configuration to disable it, archive a log or replace a file atomically (write alongside, then rename).',
    whenToUse: 'To rename or reorganise files. To keep the original, use cp. To send large volumes to another disk or machine, rsync is safer.',
    context: 'You need write rights on the source directory and on the destination directory (not necessarily on the file itself).',
    bestPractices: [
      'Add -i or -n when the destination may exist.',
      'End a directory destination with /: mv file /srv/archives/ fails if the directory does not exist, instead of creating a file named archives.',
      'To replace a file read by a service, write the new version alongside, then rename it: the service never sees a half-written file.',
    ],
    commonErrors: [
      { cause: 'Write rights on the source or destination directory are missing.', fix: 'Check with ls -ld on both directories; only use sudo for system files.' },
    ],
    risks: [
      'mv overwrites the destination without warning if it already exists.',
      'A typo in the destination moves the file elsewhere or renames it: the service expecting it no longer finds it.',
    ],
    parameters: [
      'Asks for confirmation before overwriting.',
      'Never overwrites an existing file.',
      'Keeps a backup copy (~ suffix) of the overwritten file.',
      'Shows each move.',
      ['-t directory', 'Gives the destination directory first (handy with xargs).'],
    ],
    examples: [
      { title: 'Disable an nginx site without deleting it', explanation: 'nginx only loads .conf files; renaming disables the site and remains reversible. nginx -t checks the configuration before reloading.' },
    ],
    alternatives: {
      'linux-cp': 'To keep the original.',
      'linux-rsync': 'To move large volumes to another disk with the ability to resume (--remove-source-files).',
    },
  },

  'linux-nc': {
    summary: 'Netcat: opens a raw TCP or UDP connection to a port, or listens on a port, to test a service or a firewall.',
    history: 'Written by “Hobbit” in 1995, nicknamed the “TCP/IP Swiss army knife”. Several variants exist: OpenBSD netcat (the most common), ncat (Nmap).',
    internals: 'nc connects standard input and output to a socket: what you type goes out on the network, what arrives is displayed. With -z, it only tries to open the connection, without sending data.',
    syntax: 'nc [-v] [-z] [-w seconds] host port   |   nc -l [port]',
    why: 'Find out whether a port is reachable from a specific machine (“does the firewall let it through?”), without a client dedicated to the service.',
    whenToUse: 'For a port or firewall test. For an HTTP service, curl says more; to see listening ports locally, ss.',
    context: 'Often needs installing (netcat-openbsd). Listening on a port below 1024 requires root.',
    bestPractices: [
      'Add -w so you do not wait forever for a machine that does not respond.',
      'Only open a listening port for the duration of the test, then stop it.',
      'Do not send sensitive data through it: nothing is encrypted.',
    ],
    commonErrors: [
      { cause: 'The machine responds but no service listens on that port.', fix: 'Check on the server that the service is running and listening on the right address (ss -ltnp); 127.0.0.1 only accepts local connections.' },
      { error: 'No response, then a timeout', cause: 'A firewall drops the packets along the way or on the server.', fix: 'Check the firewall rules on both sides and on the devices in between.' },
    ],
    risks: [
      'nc -zv host port only tests opening the connection.',
      'nc -l leaves a port open with no authentication or encryption: anyone can connect to it while it runs.',
    ],
    parameters: [
      'Tests opening the connection without sending data.',
      'Shows the connection result.',
      ['-w seconds', 'Maximum wait time.'],
      'Uses UDP instead of TCP.',
      'Listens on a port instead of connecting.',
    ],
    examples: [
      { title: 'Can the application reach the database?', explanation: '“succeeded” proves that the network path and the firewall let it through; “refused” points to the service; a timeout to filtering.' },
      { title: 'Test a flow through a firewall before installing the service', explanation: 'We check the firewall opening before the application is even in place; then stop listening with Ctrl+C.' },
    ],
    alternatives: {
      'linux-curl': 'To test an HTTP service end to end.',
      'linux-ss': 'To check on the server side what is listening.',
      'windows-test-netconnection': 'The equivalent on Windows.',
    },
  },
};
