// Linux command sheets (traceroute to xargs), English translation (French is the reference; see index.mjs).
export default {
  'linux-traceroute': {
    summary: 'Shows the routers crossed on the way to a destination and each one’s response time.',
    history: 'Written by Van Jacobson in 1987. mtr, which came later, combines traceroute and continuous ping.',
    internals: 'traceroute sends packets with an increasing time to live (TTL): 1, 2, 3… Each router that brings the TTL down to zero sends back an ICMP “Time Exceeded” message, which reveals its address. By default it sends UDP packets to high ports.',
    syntax: 'traceroute [-n] [-I|-T] [-p port] destination',
    why: 'Find out where traffic gets lost: in the local network, at the provider, or near the destination. Useful to send a ticket to the right team.',
    whenToUse: 'When the destination does not answer or latency is abnormal. For a continuous measure of losses per hop, mtr is clearer.',
    context: 'Often needs installing (traceroute package). -I and -T require root.',
    bestPractices: [
      'Add -n to go faster without name resolution.',
      'If UDP is filtered, try -T -p 443 (TCP) or -I (ICMP).',
      'Only draw conclusions from the first hop where everything stops, not from an isolated star.',
    ],
    commonErrors: [
      { error: '* * * lines in the middle of the path', cause: 'This router does not answer probes, but does forward the traffic (the following hops answer).', fix: 'Ignore isolated stars; only worry if all the following hops stay silent.' },
    ],
    risks: [
      'A few test packets, with no effect. Stars do not mean an outage: many routers simply do not answer these probes.',
    ],
    parameters: [
      'No name resolution.',
      'ICMP probes (like tracert on Windows).',
      'TCP probes to a port, useful through firewalls.',
      'Maximum number of hops (30 by default).',
    ],
    examples: [
      { title: 'The remote site is slow: where?', explanation: 'If latency rises sharply at a specific hop and stays high afterwards, the slowdown is located there. TCP 443 probes get through where UDP would be filtered.' },
    ],
    alternatives: {
      'linux-ping': 'To simply test whether the destination answers.',
      'windows-tracert': 'The equivalent on Windows.',
    },
  },

  'linux-trash-put': {
    summary: 'Moves files to the trash instead of deleting them permanently.',
    history: 'Tool from the trash-cli project, which implements the freedesktop.org Trash specification (the one desktop environments use).',
    internals: 'Moves the file to ~/.local/share/Trash/files and writes a .trashinfo file next to it (original path, date) so it can be restored.',
    syntax: 'trash-put <path>… | trash-list | trash-restore | trash-empty [days]',
    why: 'A deletion is often regretted within the minute. Going through the trash leaves time to check before it becomes permanent.',
    whenToUse: 'For any manual clean-up, especially of data that is not disposable. rm remains relevant for regenerable artefacts (build, cache) in a script.',
    context: 'trash-cli package (apt install trash-cli). Works without special rights on your own files.',
    bestPractices: [
      'Empty the trash by age (trash-empty 30) rather than entirely',
      'Check with trash-list before emptying',
    ],
    commonErrors: [
      { cause: 'No trash directory on this volume and not enough rights to create one', fix: 'Create /mnt/data/.Trash-$UID or move the file to the main volume' },
    ],
    risks: [
      'The files stay on disk: space is only freed when the trash is emptied.',
    ],
    parameters: [
      'Shows each file moved, to check what was done.',
    ],
    examples: [
      { title: 'Move to the trash, then restore', explanation: 'The file leaves the folder but stays recoverable; trash-restore offers the list and puts the file back in its original place.' },
    ],
    alternatives: {
      'linux-rm-rf': 'For regenerable artefacts in a script (build, cache), when space must be freed right away.',
    },
  },

  'linux-ufw': {
    summary: 'Simply configures the firewall of an Ubuntu or Debian machine: allow or block ports and addresses.',
    history: 'Uncomplicated Firewall was created for Ubuntu 8.04 (2008) to simplify iptables. Today it drives iptables or nftables depending on the system.',
    internals: 'ufw turns readable rules (allow 22/tcp) into kernel firewall chains, saves them in /etc/ufw and reloads them at boot. The default policy decides the fate of everything no rule allows.',
    syntax: 'sudo ufw <status|enable|disable|allow|deny|delete|reload> [rule]',
    why: 'Only expose the services needed: a web server only needs to open 80, 443 and administration access.',
    whenToUse: 'On an Ubuntu or Debian server for simple filtering. On Red Hat the equivalent is firewall-cmd; for complex rules, nftables directly.',
    context: 'Root required. Enabled remotely, ufw can cut your own SSH session if the port is not allowed first.',
    bestPractices: [
      'Allow SSH before enabling: sudo ufw allow OpenSSH.',
      'Restrict administration to known addresses: allow from 203.0.113.0/24 to any port 22.',
      'Check with ufw status numbered before and after each change.',
      'Keep a rescue console (hosting provider, KVM) open during the first activation.',
    ],
    commonErrors: [
      { error: 'SSH connection lost right after ufw enable', cause: 'No rule allowed the SSH port, and the default policy refuses incoming traffic.', fix: 'From the hosting provider’s console: sudo ufw allow OpenSSH, then check ufw status.' },
      { error: 'A Docker container stays reachable despite ufw deny', cause: 'Docker inserts its own rules before ufw’s for published ports.', fix: 'Publish the port on 127.0.0.1 only (-p 127.0.0.1:8080:80), or filter in the DOCKER-USER chain.' },
    ],
    risks: [
      'ufw status only lists.',
      'ufw enable without having allowed SSH cuts remote access: you then need a physical console or the hosting provider’s.',
      'ufw disable or an overly broad allow rule exposes all the machine’s services.',
    ],
    parameters: [
      'Shows the state, the policies and the numbered rules.',
      'Allows a port (allow 443/tcp) or a profile (allow OpenSSH).',
      'Blocks silently or by answering with a refusal.',
      'Deletes rule number N.',
      'Enables the firewall, at boot too.',
      'Disables all filtering.',
    ],
    examples: [
      { title: 'Protect a web server without cutting your own access', explanation: 'SSH is allowed before activation, then only the web and administration stay open. The final status confirms the rules in place.' },
    ],
    alternatives: {
      'linux-ss': 'To see which services listen before deciding what to open.',
      'windows-netsh-advfirewall': 'The equivalent for the Windows firewall.',
    },
  },

  'linux-uptime': {
    summary: 'Tells how long the machine has been running, how many users are logged in and the load average.',
    history: 'Present in BSD since 1980; the Linux version is part of procps.',
    internals: 'uptime reads /proc/uptime and /proc/loadavg. The load average counts processes ready to run or waiting for I/O, averaged over 1, 5 and 15 minutes.',
    syntax: 'uptime [-p] [-s]',
    why: 'Know in a second whether a machine rebooted recently (failure, update) and whether its load is rising or falling.',
    whenToUse: 'As a first reflex when arriving on a server. To understand a high load, follow up with top.',
    context: 'Available everywhere, no rights needed.',
    bestPractices: [
      'Compare the load with the number of cores (nproc).',
      'Read the three values together: 8, 4, 1 means the load is rising; 1, 4, 8 that it is falling.',
      'An unexpected recent reboot is confirmed in the logs (journalctl --list-boots).',
    ],
    commonErrors: [
      { error: 'Load of 20 while the CPU is almost idle', cause: 'Linux load also counts processes blocked waiting for disk or network (D state).', fix: 'Look at wa in top and search for processes in D state (ps -eo state,pid,cmd | grep ^D).' },
    ],
    risks: ['Read only.'],
    parameters: [
      'Readable duration (up 3 days, 4 hours).',
      'Date and time of the boot.',
    ],
    examples: [
      { title: 'Did the server reboot last night?', explanation: 'uptime -s gives the boot time; the list of boots lets you read the log of the previous boot (journalctl -b -1) to understand the shutdown.' },
    ],
    alternatives: {
      'linux-top': 'To see which processes create the load.',
      'linux-journalctl': 'To understand a reboot.',
    },
  },

  'linux-useradd': {
    summary: 'Creates a user account, with its home directory, shell and groups.',
    history: 'From the shadow-utils suite (1989), which moved encrypted passwords from /etc/passwd to /etc/shadow, readable by root only.',
    internals: 'useradd adds a line to /etc/passwd, /etc/shadow and /etc/group, picks a free identifier, then, with -m, creates the home directory by copying /etc/skel. Defaults come from /etc/default/useradd and /etc/login.defs.',
    syntax: 'sudo useradd [-m] [-s shell] [-G groups] [-c comment] name',
    why: 'Give each person and each service their own account, to trace who does what and limit what each can touch.',
    whenToUse: 'In a script or an installation recipe. On Debian and Ubuntu, adduser is more guided for creating by hand. To change an existing account, usermod.',
    context: 'Root required. The name must follow the distribution’s rules (lowercase, digits, hyphens).',
    bestPractices: [
      'Add -m to create the home directory (it is not the default everywhere).',
      'For a service account: --system --shell /usr/sbin/nologin, without a password.',
      'Prefer an SSH key to a password, placed in ~/.ssh/authorized_keys.',
      'Check the result with id name.',
    ],
    commonErrors: [
      { error: 'useradd: user \'name\' already exists', cause: 'The account already exists, possibly created by a package.', fix: 'Check with id name, then change the account with usermod rather than recreating it.' },
      { error: 'The user logs in without a home directory (/ as folder)', cause: 'The account was created without -m.', fix: 'sudo mkhomedir_helper name, or create the folder and give it to the account with chown.' },
    ],
    risks: [
      'Creating an account without a password or key does not yet allow logging in.',
      'Adding the account to the sudo, wheel or docker groups effectively gives it root rights.',
      'A service account with an interactive shell and a weak password becomes a way in.',
    ],
    parameters: [
      'Creates the home directory from /etc/skel.',
      'Login shell (/bin/bash, or /usr/sbin/nologin for a service).',
      ['-G groups', 'Secondary groups, separated by commas.'],
      'Service account: low identifier, no expiry.',
      ['-c "comment"', 'Full name or description.'],
    ],
    examples: [
      { title: 'Create a service account that cannot log in', explanation: 'The service runs under this dedicated account; nobody can open a session with it. id confirms the identifier and groups.' },
      { title: 'Create a named administrator account', explanation: 'One account per person makes actions traceable; the sudo group gives administration rights, to be granted only to the right people.' },
    ],
    alternatives: {
      'linux-sudo': 'To define exactly what the new account may run as root.',
      'linux-chown': 'To give the account the files it needs.',
    },
  },

  'linux-usermod': {
    summary: 'Changes an existing account: groups, shell, home directory, locking or expiry date.',
    history: 'Part of shadow-utils (1989), with useradd and userdel.',
    internals: 'usermod rewrites the account’s lines in /etc/passwd, /etc/shadow and /etc/group. Group changes only apply to new sessions: processes already running keep their old groups.',
    syntax: 'sudo usermod [options] name',
    why: 'Give an account access to a resource shared by a group, lock the account of someone who leaves, or fix a login shell.',
    whenToUse: 'To change an existing account. To create it, useradd; to change its password, passwd.',
    context: 'Root required. Some changes (identifier, name) fail if the user has running processes.',
    bestPractices: [
      'Always write -aG (append) and never -G alone to add a group.',
      'Check before and after with id name.',
      'To disable an account, combine -L and --expiredate 1, which also blocks key-based logins.',
    ],
    commonErrors: [
      { error: 'The user lost sudo access after usermod -G docker', cause: 'Without -a, the list of secondary groups was replaced by docker alone.', fix: 'Restore the groups from another administrator account: sudo usermod -aG sudo name; in future, always -aG.' },
      { error: 'The new group does not work', cause: 'The user’s session was opened before the addition.', fix: 'Log out and back in (or newgrp group for a one-off test).' },
    ],
    risks: [
      'usermod -G without -a replaces all secondary groups: the account loses sudo, for example, or access to its team’s folders.',
      'Adding an account to the sudo, wheel or docker groups effectively gives it root rights.',
      '-L locks the password but not necessarily SSH keys: the account can remain reachable.',
    ],
    parameters: [
      ['-aG group', 'Adds the account to secondary groups without removing the others.'],
      ['-G groups', 'Replaces the complete list of secondary groups.'],
      'Changes the login shell.',
      'Locks or unlocks the password.',
      ['--expiredate YYYY-MM-DD', 'Date from which the account is disabled (1: immediately).'],
    ],
    examples: [
      { title: 'Give access to the web group without removing the others', explanation: 'The second id must show the old groups plus www-data. The user will have to log in again.' },
      { title: 'Disable the account of someone leaving the team', explanation: 'The password is locked and the account expired, which also blocks SSH key logins. The files stay in place for the handover.' },
    ],
    alternatives: {
      'linux-useradd': 'To create the account.',
      'linux-passwd': 'To change a password or force it to be changed.',
    },
  },

  'linux-vmstat': {
    summary: 'Shows memory, swap, CPU and I/O state at regular intervals.',
    history: 'Appeared in 3BSD (1979). The Linux version is part of procps.',
    internals: 'vmstat reads /proc/stat, /proc/meminfo and /proc/vmstat. The first line is an average since boot; the following ones cover the elapsed interval, and they are the ones that reflect the current situation.',
    syntax: 'vmstat [-w] [interval [count]]',
    why: 'Tell apart in a few seconds a lack of memory (si/so: swapping), a saturated CPU (us, sy) or disks that are too slow (wa, b).',
    whenToUse: 'To qualify a general slowness. To find which process causes it, top; which disk, iostat.',
    context: 'Available everywhere, no rights needed.',
    bestPractices: [
      'Ignore the first line (average since boot).',
      'Run vmstat 2 10: ten measurements two seconds apart.',
      'Non-zero si and so values over time signal a real lack of memory.',
    ],
    commonErrors: [
      { error: 'Drawing wrong conclusions from the first line', cause: 'It is the average since boot, not the present state.', fix: 'Always give an interval and read the following lines.' },
    ],
    risks: ['Read only.'],
    parameters: [
      ['interval count', 'Measures every N seconds, M times.'],
      'Wide columns, easier to read.',
      'Units in megabytes.',
    ],
    examples: [
      { title: 'CPU, memory or disk?', explanation: 'r (ready processes) above the number of cores: CPU saturated; non-zero si/so: memory is short; high wa and b: the disks cannot keep up.' },
    ],
    alternatives: {
      'linux-top': 'To see which process consumes.',
      'linux-iostat': 'To find which disk is saturated.',
    },
  },

  'linux-watch': {
    summary: 'Reruns a command at regular intervals and shows the result full screen, highlighting what changes.',
    history: 'Part of procps since the 1990s.',
    internals: 'watch runs the command through sh -c every n seconds (2 by default) and redisplays its output. With -d, it compares with the previous display and highlights the differences.',
    syntax: 'watch [-n seconds] [-d] \'command\'',
    why: 'Follow how a state evolves during an operation: disk space being freed, connections rising, a service restarting, without rerunning the command by hand.',
    whenToUse: 'To watch a read command for a few minutes. For lasting measurement, real monitoring; to follow a file, tail -f.',
    context: 'Available everywhere. The watched command runs with your rights, at each interval.',
    bestPractices: [
      'Only watch read commands.',
      'Put the command in single quotes if it contains pipes or wildcards.',
      'Add -d to spot changes at a glance.',
      'Avoid very short intervals on expensive commands.',
    ],
    commonErrors: [
      { error: 'The pipe applies to watch and not to the command', cause: 'Without quotes, watch df -h | grep sda filters the output of watch itself.', fix: 'watch \'df -h | grep sda\'' },
    ],
    risks: [
      'With a read command (df, ss, systemctl status), watch has no effect.',
      'With a command that changes something, watch repeats it indefinitely: each interval reruns the deletion, the send or the restart.',
    ],
    parameters: [
      ['-n seconds', 'Interval between two runs.'],
      'Highlights the differences with the previous run.',
      'Stops as soon as the output changes.',
      'Stops if the command fails.',
    ],
    examples: [
      { title: 'Follow space being freed during a purge', explanation: 'Every 5 seconds, free space is redisplayed and the changing figures are highlighted: you see whether the purge is progressing.' },
    ],
    alternatives: {
      'linux-tail': 'To follow the new lines of a file.',
      'linux-top': 'To follow processes in real time.',
    },
  },

  'linux-wget': {
    summary: 'Downloads files over HTTP, HTTPS or FTP, resuming after a cut.',
    history: 'GNU Wget came out in 1996. It is designed to download autonomously and robustly, whereas curl is aimed more at exchanges with APIs.',
    internals: 'wget opens the connection, checks the TLS certificate, follows redirects and writes the response to a file named after the URL. With -c, it only requests the missing part of a file already started.',
    syntax: 'wget [options] URL',
    why: 'Fetch an installation archive, an image or a backup on a server with no interface, resuming if the connection drops.',
    whenToUse: 'To download a file. To test an API, examine headers or send data, curl is better suited.',
    context: 'Available on most distributions. No special rights.',
    bestPractices: [
      'Check the checksum published by the vendor after downloading: sha256sum file.',
      'Use -c to resume a large interrupted download.',
      'Do not disable certificate checking.',
      'Read a downloaded script before running it.',
    ],
    commonErrors: [
      { cause: 'The server’s certificate has expired, or the system’s certificate authorities are out of date.', fix: 'Update the ca-certificates package; if the server is at fault, tell its administrator rather than working around it.' },
    ],
    risks: [
      'A download writes a file in the current directory, possibly overwriting an older version depending on the options.',
      '--no-check-certificate disables TLS checking: the file may come from a malicious intermediary.',
      'wget -O- URL | sh runs a script without having read or checked it.',
    ],
    parameters: [
      ['-O file', 'Output file name (- for standard output).'],
      'Resumes a partial download.',
      'Quiet mode.',
      'Limits the rate so as not to saturate the link.',
      'Does not check the TLS certificate.',
    ],
    examples: [
      { title: 'Download an image and check that it is intact', explanation: '-c resumes after a cut; the checksum check guarantees the file is complete and is indeed the one the vendor published.' },
    ],
    alternatives: {
      'linux-curl': 'For APIs, headers and HTTP diagnosis.',
      'linux-scp': 'To fetch a file from a server reachable over SSH.',
    },
  },

  'linux-xargs': {
    summary: 'Turns a list received on standard input into arguments for another command, possibly in parallel.',
    history: 'Present since Unix System V (1980s) to get around the command line length limit.',
    internals: 'xargs reads items separated by whitespace (or null characters with -0), groups them into batches that respect the maximum allowed length, then runs the command for each batch. -P runs several batches in parallel.',
    syntax: 'command_that_lists | xargs [-0] [-n N] [-P N] [-r] command [arguments]',
    why: 'Apply an action to a long list produced by find, grep -l or a file, without writing a loop or exceeding the argument limit.',
    whenToUse: 'To chain a list and a command. With find, -exec … {} + often does the same more simply.',
    context: 'Available everywhere. The command launched runs with your rights.',
    bestPractices: [
      'Always pair find -print0 with xargs -0.',
      'Test first by replacing the command with echo: xargs -0 echo rm.',
      'Add -r so nothing runs if the list is empty.',
    ],
    commonErrors: [
      { cause: 'A name with a space (“My file.log”) was split into two arguments.', fix: 'Use find … -print0 | xargs -0 rm, or find … -delete after checking.' },
    ],
    risks: [
      'File names containing spaces are split into several arguments without -0: the command targets other files than intended.',
      'With rm or a destructive command, an unexpected list (empty, badly filtered) is applied at once to everything it contains.',
    ],
    parameters: [
      'Items separated by the null character (with find -print0).',
      'Runs nothing if the input is empty (GNU).',
      'At most N arguments per run.',
      'Runs up to N executions in parallel.',
      'Replaces {} with each item, one run per item.',
    ],
    examples: [
      { title: 'Compress logs older than 7 days, in parallel', explanation: 'The first pass shows the commands without running them. -0 protects names with spaces, -r avoids calling gzip without a file, -P 4 uses four cores.' },
    ],
    alternatives: {
      'linux-find': 'With -exec … {} +, often enough without xargs.',
    },
  },
};
