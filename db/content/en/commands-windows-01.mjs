// Windows command sheets (arp to Get-ChildItem), English translation (French is the reference; see index.mjs).
// Windows shows its messages in the system language: error labels are given as an English Windows shows them.
export default {
  'windows-arp': {
    summary: 'Shows and manages the ARP cache: the mapping between local network IP addresses and physical (MAC) addresses.',
    history: 'Present in Windows since NT, as on every TCP/IP system. In PowerShell, Get-NetNeighbor offers the equivalent.',
    internals: 'To reach a machine on the same network, the computer must know its MAC address. It asks for it with an ARP broadcast, then keeps it in cache for a few minutes. arp -a shows this cache, interface by interface.',
    syntax: 'arp -a [address]   |   arp -d [address]',
    why: 'Diagnose an IP address conflict, find the device (and its manufacturer) behind an address, or spot ARP spoofing.',
    whenToUse: 'For a problem limited to the local network. Beyond the gateway, ARP no longer applies: use tracert or Test-NetConnection.',
    context: 'arp -a works without rights; deleting entries (-d) requires an administrator console.',
    bestPractices: [
      'Ping the address before arp -a so the entry is up to date.',
      'Compare the start of the MAC address with the manufacturer database to identify the device.',
      'Avoid static entries unless there is a documented need.',
    ],
    commonErrors: [
      { error: 'Two different MAC addresses for the same IP over time', cause: 'IP address conflict (two devices configured with the same one) or ARP spoofing.', fix: 'Identify both devices by their MAC (switch table), correct the static address at fault, or alert security if in doubt.' },
    ],
    risks: [
      'arp -a only reads.',
      'arp -d clears entries: they are requested again immediately, with no lasting consequence.',
      'arp -s creates a static entry: if the device changes network card, the computer can no longer reach it until the entry is removed.',
    ],
    parameters: [
      ['-a [address]', 'Shows the ARP cache (or a single entry).'],
      ['-d [address]', 'Deletes an entry, or the whole cache.'],
      ['-s address mac', 'Adds a static entry.'],
    ],
    examples: [
      { title: 'Who is using address 192.168.1.50?', explanation: 'The ping fills the cache; arp shows the matching MAC address. Its prefix gives the manufacturer, and the switch will tell which port it is on.' },
    ],
    alternatives: {
      'windows-ipconfig': 'For the computer’s own address and gateway.',
      'linux-ip': 'The equivalent on Linux (ip neigh).',
    },
  },

  'windows-bcdedit': {
    summary: 'Shows and changes the Windows boot configuration (BCD store).',
    history: 'Introduced with Windows Vista, when the boot.ini file was replaced by the BCD store.',
    internals: 'The BCD store is a registry-format database, kept on the EFI system partition (\\EFI\\Microsoft\\Boot\\BCD). The boot manager reads it to know which system to load and with which options.',
    syntax: 'bcdedit [/enum] [/export file] [/import file] [/set {id} option value]',
    why: 'Understand and fix a boot: missing entry, stuck safe mode, debugging options, dual boot.',
    whenToUse: 'Read only (/enum) to understand a boot. For changes, only after exporting the store and when WinRE’s automatic repair has failed.',
    context: 'Command prompt as administrator, or from the recovery environment (WinRE).',
    bestPractices: [
      'Always start with bcdedit /export C:\\bcd-backup.',
      'Read with /enum all before any change.',
      'Try the automatic startup repair in WinRE first.',
    ],
    commonErrors: [
      { error: 'The boot configuration data store could not be opened. Access is denied.', cause: 'Command prompt not run as administrator.', fix: 'Restart the prompt with “Run as administrator”.' },
      { error: 'The computer always restarts in safe mode', cause: 'The safeboot option was set and never removed.', fix: 'bcdedit /deletevalue {current} safeboot, then restart.' },
    ],
    risks: [
      '/enum is read only.',
      'A wrong option (for example /set safeboot) can lock the computer into an unexpected boot mode.',
      'Deleting or corrupting the {bootmgr} or {current} entry makes Windows unbootable; only restoring the store or repairing from installation media brings it back.',
    ],
    parameters: [
      'Lists the boot entries.',
      ['/export file', 'Backs up the store.'],
      ['/import file', 'Replaces the store with a backup.'],
      ['/set {id} option value', 'Changes a boot option.'],
      'Deletes a boot entry.',
    ],
    examples: [
      { title: 'Get out of a stuck safe mode', explanation: 'We back up, check that the safeboot option is indeed there, then remove it. The other options are not touched.' },
    ],
    alternatives: {
      'windows-sfc': 'When Windows boots but its files are damaged.',
    },
  },

  'windows-certutil': {
    summary: 'Examines certificates and certificate stores, checks a chain and its revocation, and computes a file’s hash.',
    history: 'Shipped with Windows 2000 certificate services, it is present on all recent versions of Windows.',
    internals: 'certutil reads the Windows certificate stores (machine and user), decodes certificate files and can build and check a chain by querying revocation lists (CRL) and OCSP responders.',
    syntax: 'certutil -hashfile file SHA256 | -dump certificate | -verify -urlfetch certificate | -store My',
    why: 'Check that a downloaded file is intact, understand why a certificate is refused (chain, revocation, expiry) or list a server’s certificates.',
    whenToUse: 'For a certificate diagnosis or a hash check. For day-to-day certificate management, the certlm.msc console or PowerShell cmdlets (Get-ChildItem Cert:) are easier to read.',
    context: 'Reading works without rights; the computer store and deletions require an administrator console.',
    bestPractices: [
      'Compare the SHA256 hash with the one the vendor published before installing a file.',
      'Use -verify -urlfetch to also test access to the revocation lists.',
      'Export a certificate (with its private key if needed, password-protected) before deleting it.',
      'Do not use certutil to download: use a real client (browser, Invoke-WebRequest).',
    ],
    commonErrors: [
      { error: 'The revocation function was unable to check revocation because the revocation server was offline (0x80092013)', cause: 'The computer cannot reach the CRL or OCSP addresses given in the certificate (proxy, firewall).', fix: 'Test these URLs from the computer (-verify -urlfetch shows them) and open the access needed.' },
    ],
    risks: [
      '-hashfile, -dump and -verify only read.',
      '-delstore deletes a certificate from a store: a site, a VPN or an authentication that depends on it stops working.',
      '-urlcache -f URL downloads files: a well-known misuse by attackers, often blocked or monitored by antivirus software.',
    ],
    parameters: [
      ['-hashfile file SHA256', 'Computes a file’s hash.'],
      ['-dump file', 'Decodes a certificate or PKCS file.'],
      ['-verify -urlfetch file', 'Checks the chain and revocation.'],
      'Lists the certificates in a store.',
      ['-delstore Store Id', 'Deletes a certificate.'],
    ],
    examples: [
      { title: 'Check an installer before running it', explanation: 'If the hash shown differs from the one the vendor published, the file is corrupt or has been altered: do not install it.' },
      { title: 'Why is this certificate refused?', explanation: 'The output shows each link of the chain and the result of each revocation check: you see which one is missing or unreachable.' },
    ],
    alternatives: {
      'linux-openssl': 'The equivalent on Linux to examine certificates and chains.',
    },
  },

  'windows-chkdsk': {
    summary: 'Checks the consistency of an NTFS file system and, on request, repairs logical errors and finds bad sectors.',
    history: 'Inherited from MS-DOS. Since Windows 8, NTFS fixes many errors online and /scan works without dismounting the volume.',
    internals: 'chkdsk checks the file table (MFT), the indexes and the security descriptors. /f fixes these structures; /r also reads every sector of the disk to move readable data away from bad sectors.',
    syntax: 'chkdsk [volume:] [/scan] [/f] [/r] [/spotfix]',
    why: 'Files that disappear, “file or directory is corrupted” errors or a boot that stops on a disk error can come from an inconsistent file system.',
    whenToUse: 'After a power cut, on a corruption message or an Ntfs event in the log. If the disk itself is dying (noises, SMART alert), back up first: /r puts heavy load on it.',
    context: 'Command prompt as administrator. The system volume cannot be repaired while in use: the repair is scheduled for the next restart.',
    bestPractices: [
      'Start with chkdsk C: /scan, which changes nothing.',
      'Back up before /f or /r if the data matters.',
      'On an SSD, /r makes no sense (the controller manages the cells): /f is enough.',
      'Then read the result in Event Viewer (source Chkdsk or Wininit).',
    ],
    commonErrors: [
      { error: 'Chkdsk cannot run because the volume is in use by another process', cause: 'System volume or open files.', fix: 'Accept scheduling at the next restart (Y), then restart.' },
    ],
    risks: [
      '/scan analyses without changing anything.',
      '/f can delete files that are too damaged (recovered in found.000) and makes the volume unavailable during the repair.',
      '/r reads the whole disk: on a failing hard drive it can take hours and bring the failure forward before the backup.',
    ],
    parameters: [
      'Online analysis, without repairing.',
      'Quickly fixes the errors already found by /scan.',
      'Fixes file system errors.',
      'Includes /f and looks for bad sectors (long).',
    ],
    examples: [
      { title: 'Ntfs error 55 in the System log', explanation: 'The analysis confirms the corruption without touching anything; /spotfix only fixes the points found, with a few seconds of downtime at restart.' },
    ],
    alternatives: {
      'windows-sfc': 'When it is Windows’ own files that are corrupt, not the file system.',
      'windows-get-winevent': 'To read chkdsk’s result after a restart.',
    },
  },

  'windows-diskpart': {
    summary: 'Manages disks, partitions and volumes from the command line: list, create, extend, format, clean.',
    history: 'Introduced with Windows 2000 (then built into Windows XP) to replace fdisk. Since Windows 8, PowerShell offers the Storage module cmdlets (Get-Disk, Resize-Partition).',
    internals: 'diskpart is an interpreter: you select an object (disk, partition, volume), then each command applies to the selected object. It goes through the Virtual Disk Service (VDS), which writes the partition table directly.',
    syntax: 'diskpart   then: list disk | select disk N | list partition | extend | clean | create partition primary | format fs=ntfs quick',
    why: 'Prepare a disk, extend a volume after a virtual disk was enlarged, or repair a disk that Disk Management cannot handle.',
    whenToUse: 'When the graphical interface is not enough (WinPE, Server Core, installation script). For a simple extension, Disk Management or Resize-Partition is less risky.',
    context: 'Administrator console. Also works from the Windows recovery environment.',
    bestPractices: [
      'Before any destructive command: list disk, identify the disk by its size, then detail disk to confirm.',
      'Re-read the line marked with an asterisk: it is the selected object.',
      'Have a verified backup before partitioning a disk that holds data.',
      'Prefer Disk Management or the Storage cmdlets when possible.',
    ],
    commonErrors: [
      { error: 'The volume cannot be extended because there is no contiguous free space', cause: 'A partition (often recovery) sits between the volume and the free space.', fix: 'Move or delete the recovery partition following Microsoft’s procedure, after a backup, or create a new volume in the free space.' },
      { error: 'A disk’s data disappeared after clean', cause: 'The wrong disk was selected.', fix: 'Stop all writes to this disk and call on a recovery tool or service; restore from the backup.' },
    ],
    risks: [
      'list disk, list volume and detail are read only.',
      'clean erases the selected disk’s partition table: all its data becomes inaccessible, without confirmation. Selecting the wrong disk number is the classic mistake.',
      'format and delete partition destroy the volume’s data.',
    ],
    parameters: [
      'Lists the disks or volumes.',
      'Selects the object the following commands will act on.',
      'Model, type and volumes of the selected disk.',
      'Extends the selected volume into the contiguous free space.',
      'Formats the selected volume.',
      'Erases the selected disk’s partition table.',
    ],
    examples: [
      { title: 'Extend C: after enlarging the virtual disk', explanation: 'We select the volume by its letter, which avoids mixing up numbers; extend uses the free space that immediately follows. No data is erased.' },
    ],
    alternatives: {
      'windows-chkdsk': 'To check the file system of an existing volume.',
      'linux-lsblk': 'To identify disks on Linux.',
    },
  },

  'windows-dism-restorehealth': {
    summary: 'Repairs the Windows component store (WinSxS) from Windows Update or a local source.',
    history: 'DISM (Deployment Image Servicing and Management) has replaced separate tools since Windows 7.',
    internals: 'Downloads or reads healthy components and rebuilds the store that SFC then uses.',
    syntax: 'DISM /Online /Cleanup-Image /RestoreHealth [/Source:wim:D:\\sources\\install.wim:1 /LimitAccess]',
    why: 'SFC repairs from the store: if the store is corrupt, SFC can do nothing. DISM repairs the source.',
    whenToUse: 'When SFC reports files it could not repair.',
    context: 'Administrator, Internet connection or an installation image of the same version.',
    bestPractices: [
      'Run /CheckHealth then /ScanHealth before /RestoreHealth',
      'Use /Source with an image of the same build',
    ],
    commonErrors: [
      { error: 'Error 0x800f081f: the source files could not be found', cause: 'No Windows Update access, or an image of a different version', fix: 'Provide a /Source that matches the build exactly' },
    ],
    risks: [
      'Can take a long time; an interruption leaves the store in an inconsistent state.',
    ],
    examples: [
      { title: 'Repair the store, then the system files', explanation: 'DISM first repairs the component store (the reference); SFC can then restore the system files from a healthy reference.' },
    ],
    alternatives: {
      'windows-sfc': 'If the component store is healthy, SFC is enough: it is faster and does not need Windows Update.',
    },
  },

  'windows-dsregcmd': {
    summary: 'Shows a computer’s registration state with Microsoft Entra ID (formerly Azure AD) and the local domain.',
    history: 'Shipped with Windows 10 to diagnose joining Azure AD, renamed Microsoft Entra ID in 2023.',
    internals: 'dsregcmd /status reads the local state: joined to Entra ID, to the Active Directory domain or both (hybrid), and whether the Primary Refresh Token (PRT) used for single sign-on to Microsoft 365 services is present.',
    syntax: 'dsregcmd /status',
    why: 'Understand why a user has to sign in to Microsoft 365 again and again, or why a computer does not show as compliant in conditional access.',
    whenToUse: 'For any single sign-on problem with Microsoft cloud services. For the local domain alone, nltest.',
    context: 'Command prompt, without administrator rights for /status.',
    bestPractices: [
      'Read AzureAdJoined, DomainJoined and AzureAdPrt first.',
      'Run the command in the affected user’s session: the PRT state depends on the user.',
      'Check the Diagnostic Data section if joining fails.',
    ],
    commonErrors: [
      { error: 'AzureAdPrt: NO', cause: 'The user has no Primary Refresh Token: incomplete join, network problem reaching Entra ID, or a changed password.', fix: 'Lock then unlock the session (or sign in again), check network access to the Microsoft endpoints, then run /status again.' },
    ],
    risks: [
      'Read only. The output contains device and tenant identifiers: review it before sharing.',
    ],
    parameters: [
      'Join and authentication state.',
      'Extra information (with /status).',
    ],
    examples: [
      { title: 'The user has to sign in to Teams all the time', explanation: 'A computer that is joined but has no PRT offers no single sign-on: that is the cause of the repeated sign-in prompts.' },
    ],
    alternatives: {
      'windows-nltest': 'For the relationship with the local Active Directory domain.',
      'windows-whoami': 'For the session’s account and groups.',
    },
  },

  'windows-enter-pssession': {
    summary: 'Opens an interactive PowerShell session on a remote computer; Invoke-Command runs a command on several at once.',
    history: 'Introduced with PowerShell 2.0 (2009) and WinRM remoting. PowerShell 7 can also go through SSH.',
    internals: 'The session goes through WinRM (ports 5985, HTTP encrypted by Kerberos, and 5986, HTTPS). Commands run on the remote machine and only the serialised results come back.',
    syntax: 'Enter-PSSession -ComputerName host [-Credential account]   |   Invoke-Command -ComputerName a,b -ScriptBlock { … }',
    why: 'Administer a server without opening a remote desktop, and run the same diagnosis on ten servers in one command.',
    whenToUse: 'In a domain where WinRM is enabled (the default on Windows Server). For a computer outside the domain, set up HTTPS or go through SSH.',
    context: 'WinRM active on the target, administration rights on it (or membership of the Remote Management Users group).',
    bestPractices: [
      'Test a command on one server before running it on the whole list.',
      'Use -WhatIf in the block when the cmdlet allows it.',
      'Prefer Kerberos (domain names) or HTTPS to adding hosts to TrustedHosts.',
      'For limited rights, use JEA (Just Enough Administration).',
    ],
    commonErrors: [
      { error: 'Connecting to remote server … failed: The WinRM client cannot process the request', cause: 'Connection by IP address (no Kerberos) or WinRM not configured on the target.', fix: 'Use the fully qualified domain name; otherwise enable WinRM (Enable-PSRemoting) and configure HTTPS.' },
    ],
    risks: [
      'Opening a session changes nothing.',
      'Invoke-Command on a list of servers applies the same action everywhere at once: a mistake is multiplied accordingly.',
      'Adding machines to TrustedHosts disables the check of their identity.',
    ],
    parameters: [
      'Remote computer (Invoke-Command: several).',
      'Account to use.',
      'Commands to run remotely (Invoke-Command).',
      'Goes through HTTPS (port 5986).',
    ],
    examples: [
      { title: 'Check disk space on all the web servers', explanation: 'The same read runs on each server and the results come back with the machine’s name (PSComputerName): a single table for the whole fleet.' },
    ],
    alternatives: {
      'linux-ssh': 'The equivalent on Linux.',
      'windows-test-netconnection': 'To check that the WinRM port (5985) answers.',
    },
  },

  'windows-get-aduser': {
    summary: 'Queries Active Directory user accounts: state, lockout, expiry, last logon, groups.',
    history: 'Part of the ActiveDirectory module, shipped with Windows Server 2008 R2 and the RSAT tools.',
    internals: 'The cmdlet queries a domain controller through Active Directory Web Services (port 9389). By default it returns only a few properties; -Properties adds the ones requested.',
    syntax: 'Get-ADUser identity [-Properties …]   |   Get-ADUser -Filter "…" [-SearchBase …]',
    why: 'Quickly answer “why can this user not sign in?” (locked, disabled, password expired) and audit inactive accounts.',
    whenToUse: 'For reading and auditing accounts. To unlock: Unlock-ADAccount; to change: Set-ADUser, with the delegated rights needed.',
    context: 'ActiveDirectory module (RSAT or server); reading is open to any domain user for most attributes.',
    bestPractices: [
      'Only request the properties needed (-Properties), not *.',
      'Filter on the server side with -Filter rather than with Where-Object.',
      'For the last logon date, use LastLogonTimestamp (replicated, accurate to about two weeks).',
    ],
    commonErrors: [
      { error: 'The term “Get-ADUser” is not recognized', cause: 'The ActiveDirectory module (RSAT) is not installed on the computer.', fix: 'Install the RSAT Active Directory tools (Windows optional features).' },
    ],
    risks: [
      'Get-ADUser only reads.',
      'Account exports contain personal data: limit them to the useful attributes and delete them after use.',
    ],
    parameters: [
      ['identity', 'Logon name, distinguished name or GUID.'],
      'Additional properties (LockedOut, PasswordExpired, LastLogonTimestamp…).',
      'Server-side search.',
      'Limits to an organisational unit.',
    ],
    examples: [
      { title: 'Why can the user not open a session?', explanation: 'In one line: account disabled, locked after too many attempts, password expired or account expired. You know which action to take.' },
      { title: 'Active accounts with no logon for 90 days', explanation: 'Dormant accounts are a way in: the list is the basis for a review before disabling them.' },
    ],
    alternatives: {
      'windows-net-user': 'For a quick read without the ActiveDirectory module (net user name /domain).',
      'windows-whoami': 'For the current session’s groups.',
    },
  },

  'windows-get-childitem': {
    summary: 'Lists files and folders (or registry keys, certificates), with filters by name, size or date, and recursively.',
    history: 'Present since PowerShell 1.0 (2006). Its aliases dir, ls and gci echo the historical commands.',
    internals: 'Get-ChildItem walks a PowerShell “provider”: file system, registry (HKLM:), certificates (Cert:). It returns objects whose properties (Length, LastWriteTime…) can be sorted and filtered. -Filter is applied by the file system, so it is faster than Where-Object.',
    syntax: 'Get-ChildItem [-Path] path [-Filter pattern] [-Recurse] [-File|-Directory] [-Force]',
    why: 'Find the large files filling a disk, the files changed just before an incident or all files of a type, then act on them in a script.',
    whenToUse: 'To explore or select files in PowerShell. For a bulk copy, robocopy; to read a file, Get-Content.',
    context: 'PowerShell. Inaccessible folders produce errors without stopping the walk.',
    bestPractices: [
      'Check the selection before any action: count it (Measure-Object) or display it, then Remove-Item -WhatIf.',
      'Prefer -Filter to Where-Object for a name filter.',
      'Add -Force to see hidden and system files.',
      'Only add -ErrorAction SilentlyContinue after checking that the errors did not matter.',
    ],
    commonErrors: [
      { error: 'Access to the path … is denied', cause: 'Protected folder or not allowed for the account.', fix: 'Normal for some system folders; run as administrator if the folder is part of the diagnosis.' },
    ],
    risks: [
      'Get-ChildItem on its own only lists.',
      'Piped into Remove-Item, a badly filtered selection deletes files in bulk, without a recycle bin.',
    ],
    parameters: [
      'Walks the subfolders.',
      ['-Filter pattern', 'Filters by name, applied by the file system (*.log).'],
      'Only files or only folders.',
      'Includes hidden and system files.',
      'Deletes what was selected.',
    ],
    examples: [
      { title: 'The twenty largest files on drive D:', explanation: 'You get the list of files taking the most space, with their date: enough to decide what to archive or delete, knowingly.' },
      { title: 'Purge logs older than 30 days, in two steps', explanation: '-WhatIf shows exactly what would be deleted; only remove this option after reviewing.' },
    ],
    alternatives: {
      'linux-find': 'The equivalent on Linux.',
      'windows-get-volume': 'For each volume’s free space.',
    },
  },
};
