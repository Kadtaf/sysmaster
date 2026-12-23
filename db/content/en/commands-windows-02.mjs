// Windows command sheets (Get-Content to gpresult), English translation (French is the reference; see index.mjs).
export default {
  'windows-get-content': {
    summary: 'Reads a text file’s content; with -Tail and -Wait, shows the end of a log and follows it live.',
    history: 'Present since PowerShell 1.0 (2006). -Tail was added with PowerShell 3.0 (2012).',
    internals: 'Get-Content reads the file line by line and returns each line as a text object. -Tail reads from the end without walking the whole file; -Wait keeps the file open and shows the lines added.',
    syntax: 'Get-Content path [-Tail N] [-Wait] [-Encoding …]',
    why: 'Read an application’s or IIS’s log on a server with no interface, and follow what is written while reproducing the problem.',
    whenToUse: 'For text logs. For Windows event logs, Get-WinEvent; to search for a pattern in many files, Select-String.',
    context: 'PowerShell. Read permission on the file is required.',
    bestPractices: [
      'Always add -Tail on a large log.',
      'Filter live with Select-String: Get-Content … -Wait | Select-String error.',
      'Specify -Encoding if accented characters display badly.',
    ],
    commonErrors: [
      { error: 'Strange characters instead of accented letters', cause: 'The file is not in the encoding PowerShell assumes.', fix: 'Specify -Encoding UTF8 (or Default for the old Windows encoding).' },
    ],
    risks: [
      'Read only. On a very large file, without -Tail, reading it all can take long and use memory.',
    ],
    parameters: [
      'Only shows the last N lines.',
      'Follows the file and shows new lines.',
      'Only shows the first N lines.',
      'File encoding.',
    ],
    examples: [
      { title: 'Follow an application log’s errors during a test', explanation: 'We show the last 50 lines, then every new line containing ERROR or WARN, live; Ctrl+C stops following.' },
    ],
    alternatives: {
      'linux-tail': 'The equivalent on Linux (tail -F).',
      'windows-get-winevent': 'For Windows event logs.',
    },
  },

  'windows-get-hotfix': {
    summary: 'Lists the Windows updates installed on a computer, with their KB number and installation date.',
    history: 'Present since PowerShell 2.0 (2009). It replaces reading the Win32_QuickFixEngineering WMI class by hand.',
    internals: 'Get-HotFix queries the Win32_QuickFixEngineering class. It lists system updates (security, cumulative) but not every application update, nor those installed by the Microsoft Store.',
    syntax: 'Get-HotFix [-Id KB…] [-ComputerName host]',
    why: 'Check that a specific security fix is installed, or link a problem that appeared on a date to the update installed that day.',
    whenToUse: 'For a quick check of fixes. For the full Windows Update history, use Settings > Windows Update > Update history or the logs.',
    context: 'PowerShell, without administrator rights for the local computer.',
    bestPractices: [
      'Sort by date to spot recent installations.',
      'Search for a specific fix with -Id rather than scrolling through the list.',
      'Remember that the list does not include driver or Store updates.',
    ],
    commonErrors: [
      { error: 'Get-HotFix : Cannot find the requested hotfix “KB…”', cause: 'The fix is not installed, or it has been superseded by a more recent cumulative update.', fix: 'Check in the Microsoft catalogue which cumulative update supersedes this KB, then look for that one.' },
    ],
    risks: ['Read only.'],
    parameters: [
      'Looks for one or more specific fixes.',
      'Queries another computer.',
      'Filters by type (Security Update, Update…).',
    ],
    examples: [
      { title: 'What was installed just before the failure?', explanation: 'The last five updates, with their date: if a problem appeared the same day, it is a lead to check before considering an uninstall.' },
    ],
    alternatives: {
      'windows-systeminfo': 'For the Windows version and the raw list of fixes.',
      'windows-get-winevent': 'For Windows Update installation errors.',
    },
  },

  'windows-get-netadapter': {
    summary: 'Lists network adapters with their state, link speed and physical address; Restart-NetAdapter restarts them.',
    history: 'Introduced with the NetAdapter module in Windows 8 and Windows Server 2012.',
    internals: 'Get-NetAdapter queries the network drivers through WMI (MSFT_NetAdapter). Status shows whether the link is up (Up), unplugged (Disconnected) or disabled (Disabled); LinkSpeed gives the speed negotiated with the switch.',
    syntax: 'Get-NetAdapter [-Name name] | Restart-NetAdapter',
    why: 'Tell an unplugged cable, a disabled adapter or a link negotiated too slowly (100 Mb/s instead of 1 Gb/s) apart from an addressing problem.',
    whenToUse: 'At the start of a connectivity diagnosis on a computer or server. For addresses and gateways, ipconfig or Get-NetIPConfiguration.',
    context: 'Reading needs no rights; enabling, disabling or restarting an adapter requires an administrator console.',
    bestPractices: [
      'Compare LinkSpeed with the expected speed: a 100 Mb/s link often signals a faulty cable or socket.',
      'Never disable or restart remotely the adapter carrying your session.',
      'Identify the adapter by its name or MAC address before acting.',
    ],
    commonErrors: [
      { cause: 'No physical link: cable, socket, disabled switch port or Wi-Fi turned off.', fix: 'Check the cable and socket; on the switch side, the port’s state.' },
    ],
    risks: [
      'Get-NetAdapter only reads.',
      'Restart-NetAdapter cuts the adapter’s network for a few seconds: current connections drop.',
      'Disable-NetAdapter on the adapter used for a remote session cuts access, with no way to re-enable it remotely.',
    ],
    parameters: [
      'Selects an adapter by name.',
      'Only physical adapters (not virtual ones).',
      'Restarts the adapter.',
      'Disables the adapter.',
    ],
    examples: [
      { title: 'The computer is slow on the network: what link speed?', explanation: 'A wired adapter at 100 Mbps instead of 1 Gbps explains transfers ten times slower: changing the cable or socket often solves the problem.' },
    ],
    alternatives: {
      'windows-ipconfig': 'For IP addresses, the gateway and DNS.',
      'linux-ip': 'The equivalent on Linux (ip link).',
    },
  },

  'windows-get-nettcpconnection': {
    summary: 'Lists TCP connections and listening ports as filterable PowerShell objects, with the owning process.',
    history: 'Introduced with the NetTCPIP module in Windows 8 and Windows Server 2012, as an object equivalent of netstat.',
    internals: 'The cmdlet reads the network stack’s TCP table and returns one object per connection: local and remote addresses and ports, state (Listen, Established…), and OwningProcess (PID).',
    syntax: 'Get-NetTCPConnection [-LocalPort n] [-State Listen|Established] [-RemoteAddress …]',
    why: 'Find out which program listens on a port or which servers a computer connects to, and filter it precisely in a script.',
    whenToUse: 'In PowerShell, in a script or remotely. At the command prompt, netstat -ano.',
    context: 'PowerShell, without administrator rights.',
    bestPractices: [
      'Add the process name with Get-Process -Id OwningProcess.',
      'Filter by state: Listen for open ports, Established for active connections.',
    ],
    commonErrors: [
      { error: 'Get-NetTCPConnection : No MSFT_NetTCPConnection objects found', cause: 'No connection matches the filter (port closed, nothing listening).', fix: 'That is the information you were looking for: the service does not listen on this port. Check that it is started.' },
    ],
    risks: [
      'Read only. The list of connections reveals the servers contacted: review it before sharing.',
    ],
    parameters: [
      'Local port.',
      'Connection state (Listen, Established, TimeWait…).',
      'Remote address.',
      'Filters by PID.',
    ],
    examples: [
      { title: 'Which program listens on port 443?', explanation: 'You directly get the name of the program holding the port, without going through tasklist.' },
    ],
    alternatives: {
      'windows-netstat': 'The equivalent at the command prompt.',
      'linux-ss': 'The equivalent on Linux.',
    },
  },

  'windows-get-process': {
    summary: 'Lists running processes with their CPU and memory use; with Stop-Process, stops them.',
    history: 'Present since PowerShell 1.0 (2006). It returns objects, easy to sort and filter, where tasklist returns text.',
    internals: 'Get-Process relies on the system’s counters for each process: identifier, working set (WS), cumulative CPU time (CPU), number of handles. -IncludeUserName adds the owner and requires an administrator console.',
    syntax: 'Get-Process [-Name name] [-Id PID] | Sort-Object … | Stop-Process',
    why: 'Find the program using the memory or CPU of a sluggish computer, and stop it cleanly if needed.',
    whenToUse: 'For a diagnosis in PowerShell or in a script. For a Windows service, rather use Get-Service and Restart-Service; for an interactive view, Task Manager.',
    context: 'PowerShell. Reading is open to everyone; stopping another user’s or the system’s process requires an administrator console.',
    bestPractices: [
      'Sort by memory or CPU to find the culprit: Sort-Object WS -Descending.',
      'Stop by -Id rather than by -Name, which targets every instance.',
      'Add -WhatIf to Stop-Process to see what would be stopped.',
      'For a service, go through Restart-Service.',
    ],
    commonErrors: [
      { error: 'Stop-Process : Cannot stop process … Access is denied', cause: 'The process belongs to another user or to the system.', fix: 'Restart PowerShell as administrator, after checking that it is reasonable to stop it.' },
    ],
    risks: [
      'Get-Process only reads.',
      'Stop-Process stops the program without letting it save its work.',
      'Stopping a system process (lsass, csrss, winlogon) causes an immediate restart or a blue screen.',
    ],
    parameters: [
      'Selects processes by name (wildcards accepted) or by identifier.',
      'Adds the owner (administrator required).',
      'Shows what would be stopped, without doing anything.',
      'Stops the processes received.',
    ],
    examples: [
      { title: 'The computer is sluggish: who is using the memory?', explanation: 'The ten processes using the most memory, in megabytes. You then know which application to close, or which service to restart.' },
    ],
    alternatives: {
      'windows-tasklist': 'The equivalent at the command prompt.',
      'windows-get-service': 'When the process belongs to a Windows service.',
      'linux-ps': 'The equivalent on Linux.',
    },
  },

  'windows-get-service': {
    summary: 'Lists Windows services and their state; with Restart-Service, Stop-Service and Start-Service, drives them.',
    history: 'Present since PowerShell 1.0 (2006). It replaces net start and sc query, whose output was text that was hard to filter.',
    internals: 'Get-Service queries the Service Control Manager (SCM), which keeps the list of services, their state and their dependencies. The *-Service cmdlets send orders to the SCM, which starts or stops the service’s process.',
    syntax: 'Get-Service [-Name] name | Restart-Service [-Force]',
    why: 'Know whether a service is stopped, why an application no longer responds, and restart it cleanly taking its dependencies into account.',
    whenToUse: 'To check or restart a service, locally or remotely. For the start type and the service’s account, use Get-CimInstance Win32_Service; for the cause of a stop, the logs.',
    context: 'PowerShell. Reading is open to everyone; starting, stopping or restarting a service requires an administrator console.',
    bestPractices: [
      'Look at the dependencies before stopping: Get-Service name -DependentServices.',
      'Warn users or pick the moment on a shared server.',
      'After a restart, check the state and read the System log if the service does not come back.',
    ],
    commonErrors: [
      { cause: 'The console was not run as administrator.', fix: 'Restart PowerShell with “Run as administrator”.' },
      { error: 'The service restarts then stops immediately', cause: 'The service crashes at start-up (configuration, account, dependency).', fix: 'Read the Service Control Manager errors (Id 7000, 7009, 7034) with Get-WinEvent.' },
    ],
    risks: [
      'Get-Service is read only.',
      'Stopping or restarting a service interrupts those that depend on it and cuts connected users off (print spooler, file server, SQL Server).',
    ],
    parameters: [
      'Short name of the service (Spooler); accepts wildcards.',
      'Name shown in the Services console.',
      'Lists the services that depend on this one.',
      'Queries another machine (Windows PowerShell 5.1).',
      'Restarts the service, also stopping its dependants.',
    ],
    examples: [
      { title: 'Unblock a print queue', explanation: 'We see the state, restart the spooler, then check that it is indeed Running. Stuck jobs are often released by the restart.' },
      { title: 'Spot automatic services that are stopped', explanation: 'A service meant to start automatically but stopped is often the cause of an application that no longer responds; ExitCode gives a lead.' },
    ],
    alternatives: {
      'linux-systemctl': 'The equivalent on Linux.',
      'windows-get-winevent': 'To understand why a service stopped.',
    },
  },

  'windows-get-smbshare': {
    summary: 'Lists a Windows server’s network shares and, with Get-SmbShareAccess, their share permissions.',
    history: 'Introduced with the SmbShare module in Windows 8 and Windows Server 2012. It replaces net share for scripting.',
    internals: 'A shared file is subject to two levels of permissions: the share’s (SMB) and the file system’s (NTFS). Effective access is the more restrictive of the two. Get-SmbShareAccess shows the first level, icacls the second.',
    syntax: 'Get-SmbShare [-Name name]   |   Get-SmbShareAccess -Name name',
    why: 'Understand why a user cannot write to a share although the NTFS permissions look right, or audit what is shared.',
    whenToUse: 'On the file server, or remotely with -CimSession. For NTFS permissions, icacls.',
    context: 'Administrator console on the file server.',
    bestPractices: [
      'Check both levels: share (Get-SmbShareAccess) and NTFS (icacls).',
      'Spot shares open to Everyone with Full access.',
      'Ignore administrative shares (C$, ADMIN$, IPC$), normal on any server.',
    ],
    commonErrors: [
      { error: 'The user can read but not write, although NTFS gives them Modify', cause: 'The share permission is limited to Read.', fix: 'Give the group concerned Change or Full on the share (Grant-SmbShareAccess) and control precisely through NTFS.' },
    ],
    risks: [
      'Get-SmbShare and Get-SmbShareAccess only read.',
      'The list of shares and their permissions is sensitive information for an attacker: do not circulate it.',
    ],
    parameters: [
      'A specific share.',
      'The share’s permissions.',
      ['-CimSession server', 'Queries another server.'],
    ],
    examples: [
      { title: 'Why can the user not write to the Accounting share?', explanation: 'We read the share’s permissions, then the folder’s: effective access is the more restrictive of the two, which often explains an unexpected refusal.' },
    ],
    alternatives: {
      'windows-icacls': 'For the shared folder’s NTFS permissions.',
      'windows-net-use': 'To connect to the share from a computer.',
    },
  },

  'windows-get-volume': {
    summary: 'Lists volumes with their letter, file system, health state, size and free space.',
    history: 'Introduced with the Storage module in Windows 8 and Windows Server 2012.',
    internals: 'Get-Volume queries the Windows storage provider (MSFT_Volume class). The HealthStatus column reflects the state reported by the file system and the driver: Healthy, Warning or Unhealthy.',
    syntax: 'Get-Volume [-DriveLetter X]',
    why: 'See at a glance which volume is almost full or reported in poor health, before an application fails for lack of space.',
    whenToUse: 'For an inventory or a quick check. To find which folders take the space, use Explorer or an analysis tool; to repair, chkdsk.',
    context: 'PowerShell, without administrator rights for reading.',
    bestPractices: [
      'Calculate the free percentage to spot volumes at risk.',
      'Watch HealthStatus: anything other than Healthy deserves a chkdsk or an examination of the disk.',
      'Query several servers at once with -CimSession.',
    ],
    commonErrors: [
      { error: 'A volume does not appear', cause: 'The volume has no letter or the disk is offline.', fix: 'Check with Get-Disk and Get-Partition, or in Disk Management.' },
    ],
    risks: ['Read only.'],
    parameters: [
      'Limits to one drive letter.',
      'Selects by volume name.',
      'Queries another server.',
    ],
    examples: [
      { title: 'Which volumes have less than 15% free space?', explanation: 'We spot the drives to watch before they fill up, with their health state.' },
    ],
    alternatives: {
      'windows-chkdsk': 'When a volume is reported in poor health.',
      'linux-df': 'The equivalent on Linux.',
    },
  },

  'windows-get-winevent': {
    summary: 'Reads Windows event logs from PowerShell, with precise filters.',
    history: 'Introduced with PowerShell 2.0 (2009). Replaces Get-EventLog, which cannot read modern logs (Applications and Services).',
    internals: 'Get-WinEvent uses the Windows Event Log API. With -FilterHashtable, the filter is applied by the logging service itself: much faster than reading everything and then filtering with Where-Object.',
    syntax: 'Get-WinEvent -FilterHashtable @{LogName=\'System\'; Level=1,2; StartTime=(Get-Date).AddDays(-1)}',
    why: 'Read the logs without a graphical interface, remotely or in a script, and keep only the events useful for the diagnosis.',
    whenToUse: 'For a remote diagnosis, on several computers, or to extract an excerpt to attach to a diagnosis. For a first exploration, Event Viewer is still more comfortable.',
    context: 'PowerShell. The Security log requires administrator rights; System and Application can be read by everyone.',
    bestPractices: [
      'Always filter with -FilterHashtable, never Get-WinEvent | Where-Object on a large log.',
      'Limit the number with -MaxEvents.',
      'Add StartTime to keep only the period of the incident.',
    ],
    commonErrors: [
      { error: 'No events were found that match the specified selection criteria', cause: 'Normal message when the filter finds nothing (not an error of the command).', fix: 'Widen the period or the levels; add -ErrorAction SilentlyContinue in a script.' },
    ],
    risks: [
      'Read only. Logs can contain user and machine names: review them before sharing.',
    ],
    parameters: [
      'Log: System, Application, Security, or an Applications and Services log.',
      '1 critical, 2 error, 3 warning, 4 information.',
      'Event identifier (41, 6008, 1074…).',
      'Only returns the N most recent.',
      'Reads another computer’s logs (rights and firewall needed).',
    ],
    examples: [
      { title: 'Unexpected restarts in the last week', explanation: '41 and 6008 signal a sudden shutdown; 1074 a requested shutdown (for example Windows Update). The dates let you link them to activity.' },
    ],
    alternatives: {
      'linux-journalctl': 'The equivalent for systemd logs on Linux.',
    },
  },

  'windows-gpresult': {
    summary: 'Shows the Group Policies (GPOs) actually applied to a computer and a user, and those that were filtered out.',
    history: 'Introduced with Windows XP and Windows Server 2003 to replace the Resource Kit tools. The HTML report (/h) appeared with Windows Vista.',
    internals: 'gpresult reads the Resultant Set of Policy (RSoP) recorded by the Group Policy Client service during the last processing: GPOs applied, GPOs denied and the reason for the denial (security filtering, WMI filter, disabled link).',
    syntax: 'gpresult [/r] [/scope user|computer] [/h report.html] [/user name] [/s computer]',
    why: 'When an expected setting does not reach a computer, find out whether the GPO is applied, denied or unknown before touching its configuration.',
    whenToUse: 'After a gpupdate that does not have the expected effect, or to check which GPOs apply to a computer. To force application, use gpupdate.',
    context: 'Domain member computer. The computer part (/scope computer) requires an administrator console.',
    bestPractices: [
      'Use /h report.html for a readable report, with the settings applied and the winning GPO.',
      'Run it in an administrator console to also see the computer part.',
      'Look at the “Denied GPOs” section: the reason for the denial is given there.',
    ],
    commonErrors: [
      { error: 'The user does not have RSoP data', cause: 'No policy processing has taken place yet for this user on this computer, or the session is local.', fix: 'Open a domain session, run gpupdate, then run gpresult again.' },
    ],
    risks: [
      'Read only. The report names groups and accounts: do not circulate it outside the team.',
    ],
    parameters: [
      'Text summary: GPOs applied and denied, security groups.',
      'Limits to the user or computer part.',
      ['/h file.html', 'Detailed HTML report.'],
      ['/user domain\\name', 'Report for another user who has opened a session on the computer.'],
      ['/s computer', 'Queries a remote computer.'],
    ],
    examples: [
      { title: 'Why does the “Wallpaper” GPO not apply?', explanation: 'The report shows whether the GPO is among those denied, and why: often security filtering that does not include the user’s group.' },
    ],
    alternatives: {
      'windows-gpupdate': 'To reapply the policies before checking.',
      'windows-whoami': 'To check the user’s groups, often the cause of filtering.',
    },
  },
};
