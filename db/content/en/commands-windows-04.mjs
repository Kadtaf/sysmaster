// Windows command sheets (nslookup to Set-ExecutionPolicy), English translation (French is the reference; see index.mjs).
export default {
  'windows-nslookup': {
    summary: 'Queries a DNS server for a name’s address (or an address’s name).',
    history: 'Shipped with BIND in the 1980s, built into Windows since NT.',
    internals: 'nslookup queries a DNS server directly, bypassing Windows’ local cache and the hosts file. It can therefore answer differently from an application.',
    syntax: 'nslookup [-type=A|MX|TXT] name [server]',
    why: 'Tell a network failure apart from a name resolution failure, and check what each DNS server answers.',
    whenToUse: 'When a ping by IP works but not by name, after a DNS change, or to check an Active Directory domain’s records.',
    context: 'No special rights.',
    bestPractices: [
      'Compare the internal server with a public one: nslookup name, then nslookup name 1.1.1.1.',
      'If nslookup answers but the application does not, check the hosts file and empty the cache (ipconfig /flushdns).',
    ],
    commonErrors: [
      { cause: 'The configured DNS server does not answer.', fix: 'Check the DNS address in ipconfig /all and whether that server is reachable.' },
      { cause: 'The name does not exist on this server (NXDOMAIN).', fix: 'Check the spelling and the DNS suffix, or create the record.' },
    ],
    risks: ['Read only.'],
    parameters: [
      'Record type (A, AAAA, MX, TXT, SRV…).',
      ['server', 'Queries this DNS server instead of the configured one.'],
    ],
    examples: [
      { title: 'Computers can no longer find the domain controller', explanation: 'Computers find domain controllers through these SRV records; if they are missing, logon fails.' },
    ],
    alternatives: {
      'linux-dig': 'More detailed equivalent on Linux.',
      'windows-ipconfig': 'To check which DNS servers the computer uses.',
    },
  },

  'windows-pathping': {
    summary: 'Combines tracert and ping: traces the path to a destination, then measures losses and latency at each router.',
    history: 'Introduced with Windows 2000. It addresses tracert’s limit, which only measures each hop three times.',
    internals: 'pathping first discovers the path like tracert, then for about 25 seconds per hop (100 requests by default) sends echoes to each router. It calculates the losses specific to each link and each router.',
    syntax: 'pathping [-n] [-q count] [-p delay] destination',
    why: 'Prove where intermittent packet loss happens, to send a ticket to the provider or the network team with figures.',
    whenToUse: 'For intermittent drops or slowness. To only find out which way traffic goes, tracert is faster.',
    context: 'Command prompt, without administrator rights. The measurement takes several minutes.',
    bestPractices: [
      'Add -n to save time without name resolution.',
      'Only take into account losses that carry over to all the following hops.',
      'Run the measurement while the problem is happening.',
    ],
    commonErrors: [
      { error: '100% loss on an intermediate router, but 0% at the destination', cause: 'This router does not answer echoes (or rate-limits them), but does forward the traffic.', fix: 'Ignore this hop: only losses that persist to the destination count.' },
    ],
    risks: [
      'Sends test packets, with no effect. A router that rate-limits its ICMP replies can show losses without real traffic suffering.',
    ],
    parameters: [
      'No name resolution.',
      ['-q count', 'Number of requests per hop (100 by default).'],
      ['-h hops', 'Maximum number of hops.'],
      'Delay between two requests.',
    ],
    examples: [
      { title: 'Video calls drop: where are the packets lost?', explanation: 'If losses start at a specific hop and persist to the end, that link is at fault. The report, with figures, can be attached to the ticket with the provider.' },
    ],
    alternatives: {
      'windows-tracert': 'To only see the path, faster.',
      'linux-traceroute': 'The equivalent on Linux (mtr for continuous measurement).',
    },
  },

  'windows-ping': {
    summary: 'Checks that a machine answers on the network and measures the round-trip time.',
    history: 'Written by Mike Muuss in 1983, by analogy with sonar. Present on every system.',
    internals: 'ping sends ICMP Echo Request packets and waits for Echo Replies. Many firewalls block ICMP: no answer does not prove the machine is off.',
    syntax: 'ping [-n count] [-t] [-4|-6] destination',
    why: 'Separate the layers of a problem: does the gateway answer? a public IP? a name? Each answer rules out a family of causes.',
    whenToUse: 'In order: gateway, then public IP (1.1.1.1), then a name. To find where the path stops, use tracert.',
    context: 'No special rights. Windows Firewall blocks incoming ping replies by default: a Windows computer may not answer while being reachable.',
    bestPractices: [
      'Test in steps: gateway → 1.1.1.1 → domain name.',
      'If the IP answers and the name does not, the problem is DNS (nslookup).',
      'Use -t to watch an intermittent drop, and Ctrl+C for the statistics.',
    ],
    commonErrors: [
      { error: 'Request timed out', cause: 'No answer: machine off, missing route, or ICMP blocked by a firewall.', fix: 'Try the gateway, then another test (open the service, tracert) before concluding.' },
      { error: 'Ping request could not find host', cause: 'The name does not resolve: a DNS problem, not connectivity.', fix: 'nslookup name, then check the DNS servers in ipconfig /all.' },
    ],
    risks: ['Only sends a few small packets.'],
    parameters: [
      'Sends N packets (4 by default).',
      'Sends continuously until Ctrl+C.',
      'Forces IPv4 or IPv6.',
    ],
    examples: [
      { title: 'Layer-by-layer method', explanation: 'Gateway OK but 1.1.1.1 fails: a problem at the provider or the router. 1.1.1.1 OK but the name fails: a DNS problem.' },
    ],
    alternatives: {
      'windows-tracert': 'To see at which router the path stops.',
      'windows-nslookup': 'When addresses answer but names do not.',
    },
  },

  'windows-reg': {
    summary: 'Reads, changes, exports and imports Windows registry keys and values from the command line.',
    history: 'Shipped with Windows XP (previously in the Resource Kit). It lets you do in a script what Registry Editor does by hand.',
    internals: 'The registry is a hierarchical database: hives (HKLM for the machine, HKCU for the user), keys and typed values (REG_SZ, REG_DWORD…). reg goes through the registry API, with the rights of the account running the command.',
    syntax: 'reg query|add|delete|export|import Key [/v Value] [/t Type] [/d Data] [/f]',
    why: 'Check or apply a setting that only exists in the registry, on a computer or in a script, and back up a key before changing it.',
    whenToUse: 'For a setting documented by the vendor. Across a fleet, prefer a GPO (registry preferences) to keep a record and be able to roll back.',
    context: 'HKCU can be changed by the user; HKLM requires an administrator console.',
    bestPractices: [
      'Export the key before any change: reg export Key backup.reg',
      'Only apply settings documented by Microsoft or the vendor.',
      'Avoid /f, which removes the confirmation prompt.',
      'Across a fleet, go through GPO rather than reg scripts.',
    ],
    commonErrors: [
      { error: 'ERROR: Access is denied.', cause: 'Change under HKLM in a non-administrator console, or a protected key.', fix: 'Restart the console as administrator; do not change a system key’s permissions to get around it.' },
      { error: 'ERROR: The system was unable to find the specified registry key or value.', cause: 'Badly written path (HKLM abbreviation, quotes around spaces) or missing value.', fix: 'Check with reg query on the parent key and put the path in quotes.' },
    ],
    risks: [
      'reg query and reg export only read.',
      'A wrong value can stop a service, a driver or logon from working.',
      'reg delete /f on a system key removes the whole tree without confirmation and can make Windows unusable.',
    ],
    parameters: [
      ['query Key [/v Value] [/s]', 'Reads a value, or the whole key (/s: recursive).'],
      ['export Key file.reg', 'Backs up a key.'],
      ['add Key /v Value /t Type /d Data', 'Creates or changes a value.'],
      ['delete Key [/v Value]', 'Deletes a value or a whole key.'],
      ['import file.reg', 'Reimports a backup.'],
      'Shows no confirmation.',
    ],
    examples: [
      { title: 'Check then fix a setting, with a backup', explanation: 'We read the current value (1 = remote desktop refused), back up the key, then change a single value. If there is a problem: reg import of the exported file.' },
    ],
    alternatives: {
      'windows-gpresult': 'To find out whether a GPO already enforces this setting (it would overwrite it).',
      'windows-gpupdate': 'To apply a setting distributed by GPO rather than by hand.',
    },
  },

  'windows-resolve-dnsname': {
    summary: 'Queries DNS from PowerShell: addresses, aliases, MX or TXT records, with the server of your choice.',
    history: 'Introduced with Windows 8 and Windows Server 2012 in the DnsClient module. Unlike nslookup, it uses the same DNS client as the rest of the system.',
    internals: 'By default, Resolve-DnsName goes through the Windows DNS client (cache, hosts file, domain suffixes). With -Server, it queries the given server directly; -DnsOnly ignores hosts and the cache.',
    syntax: 'Resolve-DnsName name [-Type A|MX|TXT|CNAME…] [-Server server] [-DnsOnly]',
    why: 'Find out whether a name resolves, to which address and according to which server, to separate a DNS problem from a network or application problem.',
    whenToUse: 'For any DNS test in PowerShell. nslookup is still useful everywhere, but does not use the Windows DNS client and can give a different answer from the one applications see.',
    context: 'PowerShell, no special rights.',
    bestPractices: [
      'Compare the answer without -Server (what the computer sees) and with -Server (what the reference server says).',
      'Add -DnsOnly to rule out the effect of the hosts file and the cache.',
      'Empty the local cache (Clear-DnsClientCache) after a fix on the server side.',
    ],
    commonErrors: [
      { error: 'Resolve-DnsName : name : DNS name does not exist', cause: 'The name does not exist in the zone, or the expected domain suffix was not added.', fix: 'Try the fully qualified name (FQDN); check the record on the DNS server.' },
    ],
    risks: ['Read only: a few DNS requests.'],
    parameters: [
      'Record type (A, AAAA, CNAME, MX, TXT, SRV…).',
      'DNS server to query directly.',
      'Ignores the hosts file and the cache.',
      'Only ignores the hosts file.',
    ],
    examples: [
      { title: 'Does the computer see the same address as the DNS server?', explanation: 'If the two answers differ, the computer uses another server, a hosts file entry or a stale cache: the fix is on the computer, not on the server.' },
    ],
    alternatives: {
      'windows-nslookup': 'Classic tool, available everywhere.',
      'linux-dig': 'The equivalent on Linux.',
    },
  },

  'windows-robocopy': {
    summary: 'Copies or synchronises directories robustly, with resume, logging and preservation of permissions.',
    history: 'Appeared in the Windows NT 4 Resource Kit (1997), built into Windows since Vista. Its name means “Robust File Copy”.',
    internals: 'robocopy compares each file’s size and date and only copies those that differ. It retries after a network error and can copy NTFS attributes (permissions, owner, auditing) with /COPY or /COPYALL.',
    syntax: 'robocopy source destination [files] [options]',
    why: 'Migrate a file share, make an incremental backup or copy across an unstable network without starting over.',
    whenToUse: 'For large volumes, repeated copies or copies that must keep NTFS permissions. For a single file, copy is enough.',
    context: 'Command prompt or PowerShell. Copying permissions and owners (/COPYALL, /B) requires an administrator console.',
    bestPractices: [
      'Do a trial run with /L (list without copying) before any /MIR.',
      'Write a log with /LOG:file and read it.',
      'Reduce /R and /W (for example /R:2 /W:5): by default robocopy retries a million times, 30 seconds apart.',
      'Remember that return codes 0 to 7 mean success; 8 and above, failures.',
    ],
    commonErrors: [
      { error: 'ERROR 5 (0x00000005) … Access is denied', cause: 'The account does not have the right to read the source or write the destination.', fix: 'Run as administrator with /B (backup mode), or fix the permissions with icacls.' },
      { error: 'The backup script reports a failure although everything was copied', cause: 'The script treats any non-zero return code as an error; robocopy returns 1 when files were copied.', fix: 'Only treat a code of 8 or more as an error.' },
    ],
    risks: [
      'Without /MIR or /PURGE, robocopy adds and updates but deletes nothing.',
      '/MIR makes the destination identical to the source: everything that does not exist in the source is deleted. Swapping source and destination erases the data.',
    ],
    parameters: [
      'Copies subdirectories, including empty ones.',
      'Mirror: /E plus deletion of what no longer exists in the source.',
      'Lists what would be done, without copying or deleting anything.',
      'Copies data, attributes, dates, permissions, owner and auditing.',
      'Restartable mode: resumes an interrupted large file.',
      'Number of retries and delay between them, in seconds.',
      ['/LOG:file', 'Writes the report to a file.'],
    ],
    examples: [
      { title: 'Migrate a share to a new server while keeping permissions', explanation: '/L does a dress rehearsal; /COPYALL keeps the NTFS permissions so everyone keeps their access; /R and /W avoid getting stuck for hours on a locked file.' },
    ],
    alternatives: {
      'linux-rsync': 'The equivalent on Linux.',
      'windows-icacls': 'To check or fix permissions after the copy.',
    },
  },

  'windows-route': {
    summary: 'Shows and changes the IP routing table: through which gateway packets leave for each network.',
    history: 'Inherited from BSD Unix, present in Windows since NT. In PowerShell, Get-NetRoute and New-NetRoute replace it.',
    internals: 'For each packet, Windows picks the route with the longest prefix containing the destination, then the lowest metric in case of a tie. route print reads this table; route add and delete change it, in memory or persistently with -p.',
    syntax: 'route print | route [-p] add network mask netmask gateway [metric n] [if interface] | route delete network',
    why: 'Understand why a remote network is unreachable while the Internet works (VPN, two network adapters, missing route), and fix the path.',
    whenToUse: 'To read the table during a diagnosis, or add a route to an internal network. For a lasting configuration across a fleet, prefer DHCP, the VPN configuration or a GPO.',
    context: 'route print is open to everyone; add, change and delete require an administrator console.',
    bestPractices: [
      'Save the table before changing it: route print > %TEMP%\\routes-before.txt',
      'Test a route without -p first: it disappears at restart if it is wrong.',
      'Never touch the 0.0.0.0 route from a remote session.',
    ],
    commonErrors: [
      { error: 'The requested operation requires elevation.', cause: 'route add or delete run in a non-administrator console.', fix: 'Restart the console as administrator.' },
      { error: 'The internal network is only reachable once the VPN is disconnected', cause: 'The VPN announces a more specific route (or a default route) that captures internal traffic.', fix: 'Compare route print with and without the VPN; fix the tunnel configuration (split tunnelling) rather than adding routes by hand.' },
    ],
    risks: [
      'route print only reads.',
      'A wrong route sends a whole network to the wrong gateway: the service becomes unreachable for this computer.',
      'Deleting or replacing the default route (0.0.0.0) remotely cuts the current session and all of the computer’s network access.',
    ],
    parameters: [
      'Shows the IPv4 and IPv6 routing table.',
      ['add network mask netmask gateway', 'Adds a route.'],
      'Makes the route persist across restarts.',
      ['delete network', 'Deletes a route.'],
      'Route cost; the lowest wins for an equal prefix.',
    ],
    examples: [
      { title: 'Reach a monitoring network through a second gateway', explanation: 'The temporary route is tested before being made persistent; the table backup allows going back.' },
    ],
    alternatives: {
      'windows-tracert': 'To see the path packets actually follow.',
      'linux-ip': 'The equivalent on Linux (ip route).',
    },
  },

  'windows-sc': {
    summary: 'Queries and configures Windows services: state, start type, account, recovery actions.',
    history: 'Present since Windows NT (Resource Kit), then built into Windows XP. In PowerShell, the sc alias means Set-Content: you have to type sc.exe.',
    internals: 'sc talks directly to the Service Control Manager (SCM). It gives access to settings Get-Service does not expose: recovery actions, dependencies, the service’s security descriptor.',
    syntax: 'sc.exe query|qc|start|stop|config|failure name [options]',
    why: 'Find out why a service does not start (account, path, dependency), and set it to restart automatically when it crashes.',
    whenToUse: 'For a service’s advanced settings. To start, stop or list, Get-Service and Restart-Service are simpler.',
    context: 'query and qc work without rights; config, failure, start and stop require an administrator console. Note: the syntax requires a space after each equals sign (start= auto).',
    bestPractices: [
      'Read the configuration (sc.exe qc name) before changing it, and note the original values.',
      'Type sc.exe in PowerShell, not sc.',
      'Never use sc delete on a service you did not create yourself.',
      'For a critical service, define recovery actions rather than watching it by hand.',
    ],
    commonErrors: [
      { error: '[SC] OpenService FAILED 5: Access is denied.', cause: 'Change command run in a non-administrator console.', fix: 'Restart the console as administrator.' },
      { error: 'sc config ignores the option', cause: 'The space after the equals sign is missing (start=auto instead of start= auto).', fix: 'Write option= value, with a space after the equals sign.' },
    ],
    risks: [
      'query and qc only read.',
      'config start= disabled on a needed service (driver, security, network) can prevent essential functions, or even the boot.',
      'sc delete removes the service’s declaration: the software no longer works and only a reinstall restores it.',
    ],
    parameters: [
      ['query name', 'State of the service.'],
      ['qc name', 'Configuration: start type, path, account, dependencies.'],
      ['config name start= auto|demand|disabled', 'Changes the start type.'],
      ['failure name reset= 86400 actions= restart/60000', 'Actions when it crashes.'],
      ['delete name', 'Deletes the service’s declaration.'],
    ],
    examples: [
      { title: 'Make a crashing agent restart automatically', explanation: 'After reading the configuration, we ask for two automatic restarts one minute apart, with the counter reset every day; qfailure confirms the setting.' },
    ],
    alternatives: {
      'windows-get-service': 'For a service’s state and a simple restart.',
      'linux-systemctl': 'The equivalent on Linux (Restart= in the unit).',
    },
  },

  'windows-schtasks': {
    summary: 'Creates, lists, runs and deletes Windows scheduled tasks, locally or remotely.',
    history: 'Introduced with Windows XP to replace at.exe. Task Scheduler 2.0 (Vista) added event triggers and conditions.',
    internals: 'schtasks talks to the Task Scheduler service, which stores each task as XML in C:\\Windows\\System32\\Tasks and runs it according to its triggers, under the given account.',
    syntax: 'schtasks /query | /create | /run | /end | /change | /delete [options]',
    why: 'Automate a backup, a maintenance script or a report, and check when a task last ran and with what result.',
    whenToUse: 'To manage tasks in a script or remotely. For a one-off exploration, the Task Scheduler console is easier to read; in PowerShell, Get-ScheduledTask and Register-ScheduledTask.',
    context: 'Listing your tasks is open to everyone; creating a task that runs as SYSTEM or another account requires an administrator console.',
    bestPractices: [
      'Put the scripts a task runs in a folder only administrators can change.',
      'Use a dedicated service account rather than SYSTEM when possible.',
      'Check “Last Result” (0 = success) with /query /v.',
      'Export the task (/query /xml) before changing it.',
    ],
    commonErrors: [
      { error: 'Last result 0x1 or 0x2 although the script works by hand', cause: 'Start directory, relative path or account different from those of the manual test.', fix: 'Use absolute paths and launch the interpreter explicitly (powershell.exe -File C:\\scripts\\x.ps1); test with /run.' },
    ],
    risks: [
      '/query only lists.',
      'A task running as SYSTEM runs its program with full powers: if others can change the script, it is a privilege escalation.',
      '/delete removes the task without confirmation with /f; it will no longer run, without anyone noticing.',
    ],
    parameters: [
      'Detailed list: next run, last result, account.',
      ['/create /tn name /tr command /sc schedule', 'Creates a task (DAILY, WEEKLY, ONSTART…).'],
      'Runs the task under the system account.',
      ['/run /tn name', 'Runs the task immediately.'],
      ['/delete /tn name /f', 'Deletes the task without confirmation.'],
    ],
    examples: [
      { title: 'Did the nightly backup run?', explanation: 'We read the time of the last run and its result code: 0 means success, any other value is worth a look at the script’s log.' },
    ],
    alternatives: {
      'linux-crontab': 'The equivalent on Linux.',
      'windows-get-winevent': 'For the task history (Microsoft-Windows-TaskScheduler/Operational log).',
    },
  },

  'windows-set-executionpolicy': {
    summary: 'Sets PowerShell’s execution policy: which scripts may run (none, signed only, local…).',
    history: 'Present since PowerShell 1.0 (2006). On Windows client computers the default is Restricted (no scripts); on Windows Server, RemoteSigned.',
    internals: 'The policy is read at several levels (GPO, process, user, machine), the highest priority winning. RemoteSigned requires a signature for scripts marked as coming from the Internet (Mark of the Web). It is not a security boundary: it is a safeguard against running scripts unintentionally.',
    syntax: 'Get-ExecutionPolicy -List   |   Set-ExecutionPolicy RemoteSigned -Scope CurrentUser',
    why: 'Be able to run your own administration scripts while keeping protection against scripts downloaded by mistake.',
    whenToUse: 'When a script refuses to run (“running scripts is disabled”). Across a fleet, set it by GPO.',
    context: 'Scope CurrentUser without rights; LocalMachine as administrator. A GPO can enforce a value that cannot be changed locally.',
    bestPractices: [
      'Choose RemoteSigned with -Scope CurrentUser rather than a machine-wide setting.',
      'For a one-off need, -Scope Process only lasts as long as the console.',
      'Do not use Unrestricted or Bypass permanently.',
      'Unblock a trusted downloaded script with Unblock-File after reading it.',
    ],
    commonErrors: [
      { error: 'File script.ps1 cannot be loaded because running scripts is disabled on this system.', cause: 'Restricted policy (the default on client computers).', fix: 'Set-ExecutionPolicy RemoteSigned -Scope CurrentUser, then run it again.' },
      { error: 'The setting has no effect', cause: 'A GPO enforces another policy, which takes priority.', fix: 'Check with Get-ExecutionPolicy -List (MachinePolicy and UserPolicy lines) and talk to the domain administrator.' },
    ],
    risks: [
      'Get-ExecutionPolicy -List only reads.',
      'RemoteSigned allows all local scripts: a malicious script dropped on the computer will be able to run.',
      'Unrestricted or Bypass at machine level removes the safeguard for all users and all scripts.',
    ],
    parameters: [
      'Shows the policy at each level.',
      'Local scripts allowed, Internet scripts only if signed.',
      'Only signed scripts run.',
      'No restriction (Bypass: without any warning).',
      'Level at which the policy applies.',
    ],
    examples: [
      { title: 'Be able to run your scripts without opening everything', explanation: 'We check that no GPO already enforces a value, then allow local scripts for our own account only; downloaded scripts stay blocked if they are not signed.' },
    ],
    alternatives: {
      'windows-gpresult': 'To find out whether a GPO enforces the policy.',
      'windows-certutil': 'To check a downloaded script’s hash before unblocking it.',
    },
  },
};
