// Windows command sheets (gpupdate to nltest), English translation (French is the reference; see index.mjs).
export default {
  'windows-gpupdate': {
    summary: 'Applies Group Policies (GPOs) to the computer and user immediately, without waiting for the automatic cycle.',
    history: 'Introduced with Windows XP and Windows Server 2003, it replaces secedit /refreshpolicy.',
    internals: 'gpupdate asks the Group Policy Client service to contact a domain controller, download the GPOs that apply and process them. Without this command, the refresh happens roughly every 90 minutes.',
    syntax: 'gpupdate [/target:computer|user] [/force] [/boot] [/logoff]',
    why: 'Check right away the effect of a changed policy (network drive, printer, firewall) instead of waiting, and confirm that a computer does receive its policies.',
    whenToUse: 'After a GPO change, or when a computer does not receive an expected setting. To find out which GPOs actually apply, use gpresult /r.',
    context: 'Computer that is a member of an Active Directory domain, with a reachable domain controller. The computer part requires an administrator console to be applied.',
    bestPractices: [
      'Start without /force: only the changed policies are reprocessed, which is faster.',
      'Check the result with gpresult /r, or gpresult /h report.html for a full report.',
      'Do not add /boot on a computer in use without warning.',
    ],
    commonErrors: [
      { error: 'The computer could not resolve the domain name', cause: 'The computer does not use the domain’s DNS servers or cannot reach the domain controller (VPN down, wrong network).', fix: 'Check ipconfig /all (DNS servers) and nslookup of the domain, then run it again.' },
    ],
    risks: [
      'Applies settings already decided by the domain administrator.',
      'Some policies (software installation, folder redirection) require a logoff or restart; /boot and /logoff trigger them immediately.',
    ],
    parameters: [
      'Only processes the computer or user part.',
      'Reapplies all policies, even unchanged ones.',
      'Logs off if a policy requires it.',
      'Restarts the computer if a policy requires it.',
    ],
    examples: [
      { title: 'The network drive set by GPO does not appear', explanation: 'gpupdate reapplies the user part; gpresult shows whether the drive’s GPO is among the policies applied or filtered, and why.' },
    ],
    alternatives: {
      'windows-get-winevent': 'To read policy processing errors (Microsoft-Windows-GroupPolicy/Operational log).',
      'windows-nslookup': 'To check that the domain resolves when gpupdate fails.',
    },
  },

  'windows-icacls': {
    summary: 'Shows, changes, backs up and restores NTFS permissions (access control lists) on files and folders.',
    history: 'Introduced with Windows Server 2003 SP2 and Vista, it replaces cacls and xcacls, which handled inheritance badly.',
    internals: 'Every NTFS file carries an access control list (DACL): “allow” or “deny” entries for accounts or groups, possibly inherited from the parent folder. icacls reads and rewrites these entries through the Windows security API.',
    syntax: 'icacls path [/grant|/remove|/deny account:(rights)] [/T] [/save|/restore file]',
    why: 'Understand why a user cannot access a folder, or grant precise access without going through the graphical interface on thousands of files.',
    whenToUse: 'To read or fix permissions in a script, or on many files. For a single folder, Explorer’s Security tab is easier to read.',
    context: 'Reading permissions only needs access to the file; changing them needs the “Change permissions” right on the object (often administrator or owner).',
    bestPractices: [
      'Back up the permissions before touching them: icacls D:\\Share /save acl.txt /T',
      'Grant rights to groups, never to named people.',
      'Avoid /deny: removing the permission is almost always enough.',
      'Use inheritance (OI)(CI) rather than setting rights file by file.',
    ],
    commonErrors: [
      { error: 'Access is denied. Successfully processed 0 files', cause: 'The account does not have the right to change permissions, or is not the owner.', fix: 'Run as administrator; if needed, take ownership with takeown /F path /R before fixing the permissions.' },
    ],
    risks: [
      'icacls path, with no option, only reads.',
      'A change with /T applies to the whole tree and has no undo: a /remove or /reset in the wrong place can cut a whole department’s access.',
      '/deny overrides permissions: a deny on a broad group (Users) also blocks the administrators who belong to it.',
    ],
    parameters: [
      ['/grant account:(OI)(CI)M', 'Grants a right; (OI)(CI) makes files and subfolders inherit it. M = modify, RX = read and execute, F = full control.'],
      ['/remove account', 'Removes all of an account’s entries.'],
      ['/deny account:right', 'Adds an explicit deny, which takes priority over permissions.'],
      'Enables, disables (by copying) or removes inheritance.',
      'Applies to the whole tree.',
      ['/save file /restore file', 'Backs up, then restores the permissions.'],
    ],
    examples: [
      { title: 'Give a group modify access, with a backup', explanation: 'The backup allows going back (/restore). (OI)(CI)M grants the modify right, inherited by all the content, to the group and not to individuals.' },
    ],
    alternatives: {
      'linux-chmod': 'The conceptual equivalent on Linux (rwx permissions).',
      'windows-robocopy': 'To copy files while keeping their permissions.',
    },
  },

  'windows-invoke-webrequest': {
    summary: 'Sends an HTTP or HTTPS request from PowerShell: test a site or an API, read the response code, download a file.',
    history: 'Introduced with PowerShell 3.0 (2012). In Windows PowerShell 5.1 the curl alias points to it, which surprises those expecting the real curl.',
    internals: 'The cmdlet uses the .NET HTTP stack: resolution, connection, TLS negotiation with certificate checking, then returns an object with the status code, headers and content. Invoke-RestMethod does the same and converts JSON directly into objects.',
    syntax: 'Invoke-WebRequest -Uri URL [-Method GET|POST…] [-OutFile file] [-UseBasicParsing]',
    why: 'Find out from a Windows server whether a site or an API answers, with which code, through the company proxy, without installing a tool.',
    whenToUse: 'To test or download in PowerShell. For a raw port test, Test-NetConnection; for JSON APIs, Invoke-RestMethod is handier.',
    context: 'PowerShell. No special rights. In Windows PowerShell 5.1, add -UseBasicParsing on servers without Internet Explorer.',
    bestPractices: [
      'Save a downloaded script with -OutFile, read it, check its hash, and only then run it.',
      'Read StatusCode rather than relying on the absence of an error.',
      'Do not disable certificate checking (-SkipCertificateCheck) outside a one-off test.',
    ],
    commonErrors: [
      { error: 'The request was aborted: Could not create SSL/TLS secure channel.', cause: 'Windows PowerShell 5.1 does not enable TLS 1.2 by default on older systems; the server refuses the connection.', fix: '[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 before the request, or use PowerShell 7.' },
    ],
    risks: [
      'A test GET request changes nothing on the computer.',
      'The POST, PUT and DELETE methods act on the remote service.',
      'Downloading then running a script without reading it (iwr URL | iex) runs any code with your rights.',
    ],
    parameters: [
      'Address to query.',
      'HTTP method (GET by default).',
      ['-OutFile file', 'Saves the response to a file.'],
      'Headers to send (token, content type).',
      'Simple parsing, without the Internet Explorer engine (5.1).',
    ],
    examples: [
      { title: 'Does the internal site answer from this server?', explanation: 'A 200 confirms that the site answers through this server’s network and proxy; an exception gives the cause (name not found, certificate, timeout).' },
    ],
    alternatives: {
      'linux-curl': 'The equivalent on Linux, also available on Windows 10 and later (curl.exe).',
      'windows-test-netconnection': 'To test only whether the port is open.',
    },
  },

  'windows-ipconfig': {
    summary: 'Shows the IP configuration of network adapters and manages the DNS cache and DHCP leases.',
    history: 'Present since Windows NT. Replaces winipcfg, the graphical tool from Windows 9x.',
    internals: 'ipconfig queries the TCP/IP stack and the DHCP client. /flushdns empties the DNS Client service’s cache (Dnscache); /renew asks the DHCP server for an address again.',
    syntax: 'ipconfig [/all] [/release] [/renew] [/flushdns] [/displaydns]',
    why: 'Know in ten seconds whether the computer has a valid address, a gateway and DNS servers. An address in 169.254.x.x means no DHCP server answered.',
    whenToUse: 'At the very start of a network diagnosis, and after a network or DNS change. For lasting changes, use the network settings or PowerShell (Set-NetIPAddress).',
    context: 'Command prompt or PowerShell. Reading needs no rights; /release, /renew and /flushdns work without administrator rights on recent versions.',
    bestPractices: [
      'Start with ipconfig /all: it also shows the DHCP server, the DNS servers and the physical (MAC) address.',
      'Never run /release remotely: chain “ipconfig /release && ipconfig /renew” on a single line if it is unavoidable.',
    ],
    commonErrors: [
      { error: 'IPv4 address in 169.254.x.x (APIPA)', cause: 'The computer received no DHCP reply: cable, Wi-Fi, VLAN or DHCP server down.', fix: 'Check the physical connection, then ipconfig /renew; if it keeps failing, look at the DHCP server.' },
    ],
    risks: [
      'ipconfig and ipconfig /all are read only.',
      '/flushdns only forces DNS lookups to be redone: harmless.',
      '/release immediately cuts the adapter’s network: over remote desktop, you lose the session until the /renew, which you will no longer be able to run.',
    ],
    parameters: [
      'Full configuration: DHCP, DNS, gateway, MAC address, lease.',
      'Empties the local DNS cache.',
      'Shows the local DNS cache.',
      'Asks the DHCP server for an address again.',
      'Gives back the DHCP address: the adapter no longer has an address.',
    ],
    examples: [
      { title: 'The computer “has no Internet any more”', explanation: 'We read the IPv4 address (169.254 = no DHCP), the default gateway (empty = no route) and the DNS servers.' },
      { title: 'A site changed address but the computer still goes to the old one', explanation: 'We empty the local cache, then check the new DNS answer.' },
    ],
    alternatives: {
      'windows-ping': 'To test connectivity once the configuration is checked.',
      'linux-ip': 'The equivalent on Linux.',
    },
  },

  'windows-manage-bde': {
    summary: 'Manages BitLocker volume encryption: state, protectors, recovery key, suspension.',
    history: 'Shipped with BitLocker in Windows Vista (2007). In PowerShell, the BitLocker module (Get-BitLockerVolume) offers the equivalent.',
    internals: 'BitLocker encrypts the volume with a volume key, itself protected by one or more protectors: TPM chip, PIN, numerical recovery password (48 digits). manage-bde reads and changes these protectors and the encryption state.',
    syntax: 'manage-bde -status [C:] | -protectors -get C: | -protectors -disable C: -RebootCount N | -on|-off C:',
    why: 'Check that a laptop is encrypted (a security and GDPR requirement in case of loss), find the recovery key’s identifier, or suspend BitLocker before a BIOS update.',
    whenToUse: 'For a diagnosis or a one-off operation. Across a fleet, drive BitLocker by policy and back the keys up to Active Directory or Entra ID.',
    context: 'Administrator console. Pro, Enterprise and Education editions of Windows.',
    bestPractices: [
      'Check that the recovery key is backed up (AD, Entra ID or vault) before any operation.',
      'Suspend with -protectors -disable C: -RebootCount 1 before a BIOS or firmware update.',
      'Never send the recovery key over an insecure channel.',
    ],
    commonErrors: [
      { error: 'The computer asks for the recovery key after a BIOS update', cause: 'The TPM measurements changed and BitLocker had not been suspended.', fix: 'Enter the recovery key, found by its identifier (shown on screen), then suspend BitLocker for future updates.' },
    ],
    risks: [
      '-status and -protectors -get only read. The recovery key shown is a secret: do not paste it into a ticket.',
      'Updating the BIOS or changing the boot without suspending BitLocker triggers a recovery key prompt at restart.',
      'Removing protectors or encrypting without having backed up the recovery key can make the data permanently inaccessible.',
    ],
    parameters: [
      'Encryption state of each volume.',
      'Lists the protectors and their identifiers.',
      'Suspends BitLocker for N restarts.',
      'Turns on encryption of the volume.',
      'Decrypts the volume.',
    ],
    examples: [
      { title: 'Prepare a BIOS update', explanation: 'The suspension only lasts one restart: the disk stays encrypted, but the key is not requested. The second -status confirms that protection is back.' },
    ],
    alternatives: {
      'windows-diskpart': 'For managing the volumes themselves.',
      'windows-systeminfo': 'For the computer’s general inventory.',
    },
  },

  'windows-net-use': {
    summary: 'Connects, lists and disconnects network drives (SMB shares).',
    history: 'Present since LAN Manager and MS-DOS (1980s). In PowerShell, New-SmbMapping and Get-SmbMapping offer the equivalent.',
    internals: 'net use asks the Workstation service to open an SMB session to the server, with the session’s credentials or those supplied, then maps a drive letter to the share for this user session.',
    syntax: 'net use [letter:] [\\\\server\\share] [/user:domain\\name] [/persistent:yes|no] | net use letter: /delete',
    why: 'Quickly map a share, diagnose a disconnected network drive or reconnect with another account.',
    whenToUse: 'For a one-off connection or a logon script. Across a fleet, distribute drives by GPO rather than by hand.',
    context: 'Command prompt, without administrator rights. Drives belong to each session and each elevation level: an administrator console does not see those of the normal session.',
    bestPractices: [
      'Put * instead of the password so it is prompted for without being shown.',
      'Use the server’s fully qualified DNS name rather than its IP address, so that Kerberos works.',
      'Do not leave a password in a logon script.',
    ],
    commonErrors: [
      { error: 'System error 1219: Multiple connections to a server or shared resource by the same user, using more than one user name, are not allowed', cause: 'A connection to this server already exists under another account.', fix: 'List with net use, delete the connections to this server (net use \\\\server\\share /delete), then reconnect.' },
      { error: 'System error 53: The network path was not found', cause: 'Server name not found, server off or SMB (port 445) blocked.', fix: 'Test the resolution (nslookup) and the port (Test-NetConnection server -Port 445).' },
    ],
    risks: [
      'net use with no argument only lists.',
      '/delete disconnects a drive: files opened from that drive can no longer be saved.',
      'A password written on the command line stays in the history and in scripts.',
    ],
    parameters: [
      ['letter: \\\\server\\share', 'Maps a letter to the share.'],
      ['/user:domain\\name *', 'Connects with another account; * prompts for the password.'],
      'Reconnects the drive at the next logon, or not.',
      'Disconnects a drive (or * for all).',
    ],
    examples: [
      { title: 'Restore a user’s S: drive', explanation: 'We first see the state (Disconnected, Unavailable), delete the old mapping, then recreate the drive with the fully qualified DNS name.' },
    ],
    alternatives: {
      'windows-test-netconnection': 'To check that the server’s SMB port 445 answers.',
      'windows-gpupdate': 'When the drive is normally distributed by GPO.',
    },
  },

  'windows-net-user': {
    summary: 'Shows, creates, changes or disables local user accounts, and reads a domain account’s information.',
    history: 'Present since LAN Manager. In PowerShell, the LocalAccounts module (Get-LocalUser, New-LocalUser) has complemented it since Windows 10.',
    internals: 'net user acts on the computer’s local account database (SAM). With /domain, it queries a domain controller read-only, which shows the state of an Active Directory account (locked, expired, last password change).',
    syntax: 'net user [name [password|*] [/add|/delete] [/active:yes|no] [/domain]]',
    why: 'Quickly find out whether an account is active, locked or expired, and manage the local accounts of a computer outside the domain.',
    whenToUse: 'For local accounts or a quick read of a domain account. To administer Active Directory, use the AD tools (Get-ADUser, Users and Computers console).',
    context: 'Reading works without rights; creating, changing or deleting a local account requires an administrator console.',
    bestPractices: [
      'Use * instead of the password so it is prompted for without being shown.',
      'Disable (/active:no) rather than delete an account you are unsure about.',
      'Do not leave a shared local administrator account: prefer LAPS for those passwords.',
    ],
    commonErrors: [
      { error: 'System error 5: Access is denied', cause: 'Account change in a non-administrator console.', fix: 'Restart the console as administrator.' },
      { error: 'The user name could not be found', cause: 'Domain account looked up without /domain, or a typo.', fix: 'Add /domain for an Active Directory account, or list local accounts with net user.' },
    ],
    risks: [
      'net user name and net user name /domain only read.',
      'A password typed in clear on the command line stays in the history and in scripts.',
      '/delete removes a local account and its security identifier: rights granted to that account are lost, even if it is recreated under the same name.',
    ],
    parameters: [
      ['name', 'Shows a local account’s details.'],
      ['name /domain', 'Shows a domain account’s details.'],
      ['name * /add', 'Creates a local account, password prompted for.'],
      'Disables the account without deleting it.',
      'Deletes the local account.',
    ],
    examples: [
      { title: 'Why can this user no longer sign in?', explanation: 'The “Account active”, “Account expires” and “Password last set” lines show whether the account is disabled, expired or whether its password has expired.' },
    ],
    alternatives: {
      'windows-whoami': 'To see the current session’s groups and privileges.',
      'linux-usermod': 'The equivalent on Linux to change or disable an account.',
    },
  },

  'windows-netsh-advfirewall': {
    summary: 'Views and changes Windows Defender Firewall: profiles, inbound and outbound rules, logging.',
    history: 'netsh’s advfirewall context appeared with Windows Vista and the firewall with advanced security. In PowerShell, Get-NetFirewallRule and New-NetFirewallRule have joined it since Windows 8.',
    internals: 'The firewall applies three profiles (domain, private, public) depending on the network detected. Each rule allows or blocks a program, a port or an address; an explicit block wins over an allow. netsh reads and writes these rules through the Windows Defender Firewall service.',
    syntax: 'netsh advfirewall show allprofiles | netsh advfirewall firewall add|delete|show rule name="…" [options]',
    why: 'Open exactly the port a service needs, check that a profile is not disabled, or understand why an inbound connection is blocked.',
    whenToUse: 'In a script or on Server Core. Across a fleet, manage the firewall by GPO; for exploring, the wf.msc console is easier to read.',
    context: 'Administrator console for any change. A GPO rule can override a local rule.',
    bestPractices: [
      'Open a specific port, for a specific program, on the Domain profile only if that is enough.',
      'Name rules clearly so you can find and delete them.',
      'Export the configuration before changing it: netsh advfirewall export C:\\temp\\fw.wfw',
      'Never disable the firewall “to see if it works”: add a targeted rule and delete it if it does not help.',
    ],
    commonErrors: [
      { error: 'The rule is created but the port stays closed', cause: 'The network is classified under another profile (Public instead of Domain), or nothing listens on the port.', fix: 'Check the active profile (show currentprofile) and that the service listens (netstat -ano), then adjust profile= in the rule.' },
    ],
    risks: [
      'show allprofiles and show rule only read.',
      'An overly broad rule (all programs, all addresses) exposes services that were meant to stay internal.',
      'set allprofiles state off disables all of the computer’s filtering; conversely, a badly prepared default block policy cuts remote access.',
    ],
    parameters: [
      'State and default policy of each profile.',
      'Lists the rules.',
      'Adds a rule (dir, protocol, localport, profile, remoteip).',
      'Deletes a rule by its name.',
      'Disables the firewall on all profiles.',
      ['export / import file.wfw', 'Backs up or restores the whole configuration.'],
    ],
    examples: [
      { title: 'Open SQL Server only to the application servers’ network', explanation: 'The port is only open to the applications that need it, on the Domain profile; the export allows returning to the previous state.' },
    ],
    alternatives: {
      'linux-ufw': 'Simple equivalent on Ubuntu and Debian.',
      'windows-netstat': 'To check that the service really listens before opening the port.',
    },
  },

  'windows-netstat': {
    summary: 'Shows open network connections, listening ports and the process behind each one.',
    history: 'Inherited from BSD Unix, present in Windows since the first versions of the TCP/IP stack. On Linux it has been replaced by ss.',
    internals: 'netstat reads the TCP and UDP connection tables kept by the Windows network stack. -o adds the owning process identifier (PID); -b resolves the executable’s name, which requires administrator rights.',
    syntax: 'netstat [-a] [-n] [-o] [-b] [-p protocol] [interval]',
    why: 'Find which program holds a port (“port 80 is already in use”), see where a computer connects to, or check that a service really listens.',
    whenToUse: 'For a quick diagnosis at the command prompt. In PowerShell, Get-NetTCPConnection gives the same information as filterable objects.',
    context: 'Command prompt or PowerShell. -b requires a console run as administrator; the rest works without rights.',
    bestPractices: [
      'Always add -n: without it, netstat tries to resolve every address into a name and becomes very slow.',
      'Combine -ano, then find the program with tasklist /fi "PID eq N".',
      'Filter with findstr to keep only one port: netstat -ano | findstr :443',
    ],
    commonErrors: [
      { error: 'The requested operation requires elevation.', cause: 'The -b option was used in a non-administrator console.', fix: 'Restart the console as administrator, or use -o and find the program with tasklist.' },
    ],
    risks: [
      'Read only. The list of connections reveals the servers contacted: review it before sharing.',
    ],
    parameters: [
      'All connections and all listening ports.',
      'Addresses and ports as numbers, without name resolution.',
      'Adds the owning process’s PID.',
      'Shows the executable’s name (administrator required).',
      'Limits to one protocol.',
      'Shows the routing table (like route print).',
    ],
    examples: [
      { title: 'Who already holds port 8080?', explanation: 'netstat’s last column gives the PID; tasklist turns it into a program name. You then know what to stop or reconfigure.' },
    ],
    alternatives: {
      'linux-ss': 'The equivalent on Linux (ss -ltnp).',
      'windows-tasklist': 'To find the program from the PID.',
      'windows-test-netconnection': 'To test a port on a remote machine.',
    },
  },

  'windows-nltest': {
    summary: 'Tests the relationship between a computer and its domain: controller used, secure channel, trusts.',
    history: 'Shipped with Windows NT in the Resource Kit, built in since Windows Server 2008 and the RSAT tools.',
    internals: 'Every computer in the domain has an account and a machine password, with which it establishes a secure channel to a domain controller. nltest queries the Netlogon service: which controller was found, and whether this channel is valid.',
    syntax: 'nltest /dsgetdc:domain   |   nltest /sc_query:domain   |   nltest /sc_reset:domain',
    why: 'Diagnose the error “the trust relationship between this workstation and the primary domain failed” and find out which controller the computer uses.',
    whenToUse: 'When a computer no longer authenticates to the domain. To repair the channel in PowerShell: Test-ComputerSecureChannel -Repair.',
    context: '/dsgetdc and /sc_query work without rights; /sc_reset requires an administrator console.',
    bestPractices: [
      'Start with /dsgetdc to check that a domain controller is found (DNS, site).',
      'Use /sc_query before repairing.',
      'If the machine password is out of sync, prefer Test-ComputerSecureChannel -Repair to leaving and rejoining the domain.',
    ],
    commonErrors: [
      { cause: 'The computer finds no domain controller: wrong DNS on the computer, network or VPN down.', fix: 'Check the DNS servers (ipconfig /all) and nslookup of the domain, then run /dsgetdc again.' },
    ],
    risks: [
      '/dsgetdc and /sc_query only read.',
      '/sc_reset resets the secure channel: brief interruption of the computer’s authentications.',
    ],
    parameters: [
      ['/dsgetdc:domain', 'Domain controller found and its properties.'],
      ['/sc_query:domain', 'State of the secure channel.'],
      ['/sc_reset:domain', 'Resets the secure channel.'],
      'Lists the trusted domains.',
    ],
    examples: [
      { title: 'The computer refuses domain logons', explanation: 'We check that a controller is found, then the state of the secure channel. If it is broken, Test-ComputerSecureChannel -Repair (as administrator, with a domain account) restores it without leaving the domain.' },
    ],
    alternatives: {
      'windows-gpresult': 'For the policies received once the link is restored.',
      'windows-w32tm': 'A time difference also breaks Kerberos authentication.',
    },
  },
};
