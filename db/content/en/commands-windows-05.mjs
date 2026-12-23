// Windows command sheets (sfc to winget), English translation (French is the reference; see index.mjs).
export default {
  'windows-sfc': {
    summary: 'Checks the integrity of Windows’ protected system files and replaces corrupt versions.',
    history: 'Introduced with Windows 98 (System File Checker), part of Windows Resource Protection (WRP) since Vista.',
    internals: 'Compares each protected file with the reference copy in the component store (WinSxS) and restores it if the hash differs. Results are logged in %windir%\\Logs\\CBS\\CBS.log.',
    syntax: 'sfc /scannow | sfc /verifyonly | sfc /scanfile=<path>',
    why: 'Corrupt system files cause blue screens, crashes of built-in applications or missing features. SFC is the first non-destructive check.',
    whenToUse: 'After an unexplained blue screen, an interrupted update or errors in native Windows applications.',
    context: 'Command prompt as administrator. If SFC fails to repair, run DISM /RestoreHealth first.',
    bestPractices: [
      'Run /verifyonly before /scannow to observe without changing anything',
      'Read CBS.log rather than rerunning it in a loop',
      'Do not interrupt the scan',
    ],
    commonErrors: [
      { error: 'Windows Resource Protection could not perform the requested operation', cause: 'Corrupt component store or TrustedInstaller service stopped', fix: 'Run DISM /Online /Cleanup-Image /RestoreHealth, then SFC again' },
    ],
    risks: [
      'Replaces system files: a deliberate change to a system file (customisation) will be undone.',
    ],
    parameters: [
      'Scans and repairs all protected files.',
      'Scans without changing anything.',
    ],
    examples: [
      { title: 'Check without changing anything', explanation: 'Lets you see the state before any repair.' },
    ],
    alternatives: {
      'windows-dism-restorehealth': 'If SFC cannot repair, first repair the store with DISM.',
    },
  },

  'windows-shutdown': {
    summary: 'Shuts down, restarts or logs off a computer, locally or remotely, with a delay and a reason.',
    history: 'Present since the Windows NT Resource Kit, built in since Windows XP. The reasons (/d) feed Windows Server’s shutdown event tracker.',
    internals: 'shutdown calls the InitiateSystemShutdownEx API, which warns the sessions, waits for a delay, asks applications to close, then stops the services. Event 1074 in the System log records who asked for the shutdown and why.',
    syntax: 'shutdown /r|/s|/l|/a [/t seconds] [/m \\\\computer] [/c "comment"] [/d p:x:y]',
    why: 'Restart a server remotely after an update, schedule a restart outside working hours, and leave a record of the reason.',
    whenToUse: 'For a scheduled or remote restart. To cancel a scheduled shutdown: shutdown /a. In PowerShell, Restart-Computer does the same.',
    context: 'Shutting down your own machine needs no special rights; a server or a remote machine needs the shutdown privilege (administrator in practice).',
    bestPractices: [
      'Give a delay (/t) and a comment (/c) to warn connected users.',
      'Give a reason with /d so it appears in event 1074.',
      'Double-check the machine name after /m.',
      'Do not power off (/s) a remote machine nobody can switch back on: prefer /r.',
    ],
    commonErrors: [
      { error: 'Access is denied (5) with /m', cause: 'The account does not have the remote shutdown privilege on the target machine.', fix: 'Use an administrator account of the target machine, or go through a remote session.' },
      { error: 'A system shutdown has already been scheduled (1190)', cause: 'A shutdown is already pending, for example after an update.', fix: 'Cancel it with shutdown /a if needed, then run the intended command again.' },
    ],
    risks: [
      'shutdown /a cancels a scheduled shutdown, with no other effect.',
      'Restarting a server cuts off all its users and services. With /m, a typo in the name targets another machine.',
      '/f forces applications to close: unsaved documents are lost.',
    ],
    parameters: [
      'Restarts.',
      'Shuts down.',
      'Logs off the current user.',
      'Cancels a scheduled shutdown.',
      ['/t seconds', 'Delay before the shutdown (up to 10 years; above 0, implies /f).'],
      ['/m \\\\computer', 'Targets a remote machine.'],
      'Forces applications to close.',
      ['/c "text"', 'Message shown to users and recorded in the log.'],
    ],
    examples: [
      { title: 'Restart a server after an update, with a warning', explanation: 'Users have 10 minutes to save; p:2:17 records an “Operating System: Upgrade (Planned)” reason, visible afterwards in event 1074.' },
    ],
    alternatives: {
      'windows-get-winevent': 'To find out who restarted a machine and why (events 1074, 6008, 41).',
      'linux-systemctl': 'The equivalent on Linux: systemctl reboot.',
    },
  },

  'windows-systeminfo': {
    summary: 'Shows a computer’s identity card: Windows version, installation date, last boot, memory, fixes and network adapters.',
    history: 'Introduced with Windows XP Professional and Windows Server 2003.',
    internals: 'systeminfo gathers information from WMI and the registry: system version and build, manufacturer and model, BIOS, last boot time, memory, domain, installed fixes and network configuration.',
    syntax: 'systeminfo [/s computer] [/fo table|list|csv]',
    why: 'Attach the exact Windows version to a ticket, find out how long since the computer last restarted or check that it is in the domain, in one command.',
    whenToUse: 'At the start of a diagnosis or an inventory. For specific information in a script, Get-ComputerInfo or Get-CimInstance are easier to filter.',
    context: 'Command prompt, without administrator rights. /s requires rights on the remote computer.',
    bestPractices: [
      'Filter with findstr to keep only the useful lines.',
      'Use /fo csv for an inventory in a spreadsheet.',
      'Read “System Boot Time” to know whether a requested restart took place.',
    ],
    commonErrors: [
      { error: 'The command seems stuck for many seconds', cause: 'systeminfo queries WMI and the list of fixes, which is slow on some computers.', fix: 'Wait; for a single piece of information, use a targeted command (Get-CimInstance Win32_OperatingSystem).' },
    ],
    risks: [
      'Read only. The output contains the computer’s name, the domain and addresses: review it before circulating it.',
    ],
    parameters: [
      'Output format (readable list or CSV).',
      ['/s computer', 'Queries a remote computer.'],
      ['/u domain\\name', 'Account to use with /s.'],
    ],
    examples: [
      { title: 'Version and last boot for a ticket', explanation: 'In a few lines you get the exact version and the last boot time, to attach to the support request.' },
    ],
    alternatives: {
      'windows-get-hotfix': 'For the list of fixes with their installation dates.',
      'linux-hostnamectl': 'Quick equivalent on Linux.',
    },
  },

  'windows-takeown': {
    summary: 'Takes ownership of a file or folder, so that its permissions can then be fixed.',
    history: 'Introduced with Windows Server 2003 and Vista. It puts into practice the “Take ownership of files” privilege reserved for administrators.',
    internals: 'The owner of an NTFS object can always change its permissions, even if they grant no access. takeown changes the owner to you or to the Administrators group; the permissions themselves do not change, icacls is needed afterwards.',
    syntax: 'takeown /f path [/r] [/a] [/d y|n]',
    why: 'Regain access to a folder whose permissions were broken, or to the files of a deleted account, when nobody can open them any more.',
    whenToUse: 'As a last resort, when icacls answers “Access is denied” even as administrator. Never on system folders (C:\\Windows).',
    context: 'Administrator console.',
    bestPractices: [
      'Target the exact folder, never a whole drive or system folder.',
      'Use /a to give ownership to the Administrators group rather than to your account.',
      'Back up the permissions first (icacls path /save file /t) and fix them right after with icacls.',
    ],
    commonErrors: [
      { error: 'Access is still denied after takeown', cause: 'takeown changes the owner but not the permissions.', fix: 'Then grant the right needed: icacls path /grant Administrators:F /t.' },
    ],
    risks: [
      'Changing the owner can break an application or service that relied on the previous owner.',
      'Applied recursively to system folders (C:\\Windows, C:\\Program Files\\WindowsApps), it can prevent Windows updates and repairs.',
    ],
    parameters: [
      ['/f path', 'Target file or folder (wildcards accepted).'],
      'Recursive: all of the folder’s content.',
      'Gives ownership to the Administrators group.',
      ['/d y|n', 'Default answer when a subfolder cannot be listed.'],
    ],
    examples: [
      { title: 'Recover the files of a former employee whose account was deleted', explanation: 'We back up the permissions, give ownership to the administrators, then grant read access to the group in charge of the handover, and to it alone.' },
    ],
    alternatives: {
      'windows-icacls': 'To fix the permissions once ownership is taken.',
      'linux-chown': 'The equivalent on Linux.',
    },
  },

  'windows-taskkill': {
    summary: 'Stops one or more processes by their PID or name.',
    history: 'Present since Windows XP Professional.',
    internals: 'Without /f, taskkill sends a close request (like clicking the cross) that the application can handle. With /f, it calls TerminateProcess: immediate stop, without saving.',
    syntax: 'taskkill /pid PID [/t] [/f]   |   taskkill /im name.exe [/f]',
    why: 'Close a frozen application without restarting the computer.',
    whenToUse: 'When an application no longer responds. For a Windows service, prefer stopping the service (Stop-Service or services.msc), which warns its dependencies.',
    context: 'You can stop your own processes; system processes and other users’ require administrator rights.',
    bestPractices: [
      'Target a PID rather than a name.',
      'Try without /f first.',
      'Check the PID with tasklist just before.',
    ],
    commonErrors: [
      { error: 'Access is denied', cause: 'Another user’s process, or a protected process.', fix: 'Run as administrator if justified; a protected process must not be stopped.' },
    ],
    risks: [
      'Unsaved work in the application is lost.',
      '/f on a system process (csrss.exe, wininit.exe, lsass.exe) causes a blue screen or an immediate restart. /im stops every instance with the same name, including other users’ on remote desktop.',
    ],
    parameters: [
      'Process to stop.',
      'All instances with this name.',
      'Also stops child processes.',
      'Forces an immediate stop.',
    ],
    examples: [
      { title: 'Close a frozen Excel', explanation: 'We target the frozen instance’s PID; if it does not close after a few seconds, we add /f, knowing that unsaved changes are lost.' },
    ],
    alternatives: {
      'windows-tasklist': 'To identify the right process before acting.',
      'linux-kill': 'The equivalent on Linux.',
    },
  },

  'windows-tasklist': {
    summary: 'Lists running processes with their identifier (PID), memory and, if needed, the services they host.',
    history: 'Present since Windows XP Professional.',
    internals: 'tasklist enumerates processes through the Windows API; /svc links each svchost.exe process to the services it hosts.',
    syntax: 'tasklist [/svc] [/v] [/fi "filter"]',
    why: 'Identify what is running, and above all which service hides behind an svchost.exe that uses too much.',
    whenToUse: 'For a quick view on the command line or remotely (/s). Task Manager is still more comfortable locally.',
    context: 'No special rights for your own processes; administrator to see the details of all of them.',
    bestPractices: [
      'tasklist /svc /fi "imagename eq svchost.exe" to find out which services the svchosts host.',
      'Note the PID before using taskkill.',
    ],
    risks: ['Read only.'],
    parameters: [
      'Services hosted by each process.',
      'Details: user, CPU time, window title.',
      ['/fi "filter"', 'Filter (e.g. "memusage gt 500000" in KB).'],
    ],
    examples: [
      { title: 'An svchost uses 2 GB of memory', explanation: 'Shows this process’s services; you can then restart only the faulty service rather than the machine.' },
    ],
    alternatives: {
      'windows-taskkill': 'To stop the process identified.',
      'linux-ps': 'The equivalent on Linux.',
    },
  },

  'windows-test-netconnection': {
    summary: 'Tests connectivity to a machine: ping, name resolution and opening a specific TCP port.',
    history: 'Introduced with Windows 8.1 and Windows Server 2012 R2 in the NetTCPIP module. It is a better replacement for telnet host port, often missing.',
    internals: 'The cmdlet resolves the name, sends an ICMP echo, then, with -Port, attempts a full TCP connection. The result is an object: TcpTestSucceeded shows whether the port answered.',
    syntax: 'Test-NetConnection [-ComputerName] host [-Port n] [-TraceRoute] [-InformationLevel Detailed]',
    why: 'Tell “the machine is unreachable” apart from “the machine answers but the service is closed or filtered”. A failed ping proves nothing: many servers block ICMP.',
    whenToUse: 'To check that a port (RDP 3389, SQL 1433, HTTPS 443) is reachable from a computer. For a simple echo test, ping is enough; for name resolution alone, nslookup.',
    context: 'PowerShell 4 or later. No administrator rights required.',
    bestPractices: [
      'Always give -Port: the service test is what counts, not the ping.',
      'Read PingSucceeded and TcpTestSucceeded together: ping refused but port open is a normal case.',
      'In a script, use -InformationLevel Quiet, which simply returns true or false.',
    ],
    commonErrors: [
      { cause: 'Nothing listens on this port, or a firewall blocks the connection (on the server or in between).', fix: 'Check on the server that the service listens (netstat -ano | findstr :port), then the Windows firewall and network rules.' },
    ],
    risks: [
      'Opens then closes a test connection: no effect on the remote machine. Bursts of tests on a server that is not yours can be taken for a port scan.',
    ],
    parameters: [
      'Name or address of the machine to test.',
      'TCP port to test.',
      'Shortcut: HTTP, RDP, SMB or WINRM.',
      'Adds the path taken (like tracert).',
      'Detailed for more information, Quiet for a simple boolean.',
    ],
    examples: [
      { title: 'Is remote desktop reachable?', explanation: 'If TcpTestSucceeded is False while name resolution works, the problem is the service or a firewall, not the network in general.' },
    ],
    alternatives: {
      'windows-ping': 'For a simple echo test.',
      'windows-nslookup': 'To isolate a name resolution problem.',
      'windows-netstat': 'To check on the server side that the port is listening.',
    },
  },

  'windows-tracert': {
    summary: 'Shows the routers crossed on the way to a destination and each one’s response time.',
    history: 'Windows version of traceroute (Van Jacobson, 1987).',
    internals: 'tracert sends packets with an increasing time to live (TTL): 1, 2, 3… Each router that decrements the TTL to zero sends back an ICMP “Time Exceeded” message, which reveals its address.',
    syntax: 'tracert [-d] [-h hops] destination',
    why: 'When ping fails, find out whether the problem is on the local network, at the provider or near the destination.',
    whenToUse: 'After a failed or very slow ping to a remote destination. For a name problem, use nslookup.',
    context: 'No special rights. Stars (*) on an isolated line are normal: some routers do not answer these packets.',
    bestPractices: [
      'Add -d to avoid name resolution, which is often very slow.',
      'Only look at the first line where everything stops for good, not at an isolated star.',
    ],
    risks: ['Read only; generates very little traffic.'],
    parameters: [
      'Does not show router names (much faster).',
      'Maximum number of hops (30 by default).',
    ],
    examples: [
      { title: 'A branch office’s server no longer answers', explanation: 'If everything stops after the local gateway, look at the VPN or inter-site link; if everything stops just before the server, look at its firewall.' },
    ],
    alternatives: {
      'windows-ping': 'For a simple reachability test.',
    },
  },

  'windows-w32tm': {
    summary: 'Checks and sets Windows time synchronisation (Windows Time service).',
    history: 'Shipped with the Windows Time service since Windows 2000, so that the time of a domain’s computers stays aligned, a requirement for Kerberos.',
    internals: 'In a domain, each computer synchronises with a domain controller, and the main controller (PDC emulator) with an external source. w32tm queries and configures the W32Time service: source, state, measured offset.',
    syntax: 'w32tm /query /status | /query /source | /resync | /config /manualpeerlist:"…" /syncfromflags:manual /update',
    why: 'A difference of more than five minutes breaks Kerberos authentication: logon, access to shares and applications fail with unclear errors.',
    whenToUse: 'When a computer’s time drifts or Kerberos errors appear. On a domain computer, only configure the source on the PDC emulator; the others follow the hierarchy.',
    context: 'Queries work without rights; /resync and /config require an administrator console.',
    bestPractices: [
      'Start with /query /source and /query /status to find out what the computer synchronises with.',
      'On a member computer, leave synchronisation on the domain hierarchy (/syncfromflags:domhier).',
      'Only configure an external NTP source on the PDC emulator.',
    ],
    commonErrors: [
      { cause: 'The computer synchronises with no source and drifts with its hardware clock.', fix: 'On a domain computer: w32tm /config /syncfromflags:domhier /update then w32tm /resync; check that UDP port 123 to the controller is open.' },
      { error: 'The computer did not resync because no time data was available', cause: 'The source does not answer (firewall, wrong name, service stopped).', fix: 'Check the source with /query /source, then test it with w32tm /stripchart /computer:source /samples:3.' },
    ],
    risks: [
      '/query only reads.',
      '/resync can make the clock jump if the difference is large: scheduled tasks and logs are affected.',
      'Configuring an external source on a domain controller other than the PDC emulator misaligns the whole domain’s time hierarchy.',
    ],
    parameters: [
      'State: source, last synchronisation, offset.',
      'Time source in use.',
      'Measures the difference with a machine.',
      'Forces an immediate synchronisation.',
      'Changes the service’s configuration.',
    ],
    examples: [
      { title: 'Kerberos errors on a computer: is the time right?', explanation: 'We check the source, measure the difference with the domain controller, then resynchronise. Beyond five minutes of difference, Kerberos refuses authentication.' },
    ],
    alternatives: {
      'linux-timedatectl': 'The equivalent on Linux.',
      'windows-get-winevent': 'For the Windows Time service’s events (Time-Service source).',
    },
  },

  'windows-whoami': {
    summary: 'Shows the current session’s account, its groups and its privileges.',
    history: 'Available in the Windows 2000 Resource Kit, built in since Windows Server 2003 and Vista.',
    internals: 'whoami reads the session’s access token: the account’s security identifier (SID), groups, integrity level and privileges. This token is created at logon: being added to a group only shows up after logging in again.',
    syntax: 'whoami [/user] [/groups] [/priv] [/all]',
    why: 'Understand an “Access is denied”: which account is the command really running as, and does that account have the expected group or privilege?',
    whenToUse: 'At the start of a permissions diagnosis, or to check that a console really is elevated as administrator. For a file’s permissions, icacls.',
    context: 'Command prompt or PowerShell, no special rights.',
    bestPractices: [
      'Look at the “Mandatory Level” in /groups: High means an administrator console, Medium a normal console.',
      'After being added to a group, log out and back in before concluding that it does not work.',
    ],
    commonErrors: [
      { error: 'The new group does not appear in whoami /groups', cause: 'The session’s token dates from before the group addition.', fix: 'Log out then back in (or, for a network share, disconnect from the share).' },
    ],
    risks: ['Read only.'],
    parameters: [
      'Account name and SID.',
      'Token groups and integrity level.',
      'Privileges and their state (enabled or disabled).',
      'Everything above.',
    ],
    examples: [
      { title: 'Is my console really administrator?', explanation: '“High Mandatory Level” confirms an elevated console; otherwise, administration commands will fail with “Access is denied”.' },
    ],
    alternatives: {
      'windows-icacls': 'To see the permissions granted on a file or folder.',
      'windows-gpresult': 'To see the groups taken into account by policies.',
    },
  },
};
