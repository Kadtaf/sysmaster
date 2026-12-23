// Windows Server courses, English translation (the French course is the reference; see index.mjs).
// Backslashes are doubled: these are template literals.
export default {
  'windows-server-active-directory': {
    title: 'Windows Server: Active Directory day to day',
    summary: 'Organise the directory, grant the right permissions without opening everything, and check that a domain is healthy before it goes down.',
    modules: ['Organising the directory', 'Domain health'],
    lessons: {
      'ou-et-groupes': {
        title: 'Organisational units and groups: what each is for',
        objectives: ['Tell an OU (to manage) from a group (to authorise)', 'Apply the AGDLP rule to a share'],
        contentMd: `## Why

A badly organised directory costs you on every request: permissions granted by hand, policies applied in the wrong place, forgotten accounts. Two objects do almost all the work: the **organisational unit** and the **group**.

## How

| Object | Used to | Example |
|---|---|---|
| Organisational unit (OU) | link GPOs, delegate administration | \`OU=Postes,OU=Lyon\` |
| Global group | gather people by job | \`GG_Comptabilite\` |
| Domain local group | carry a permission on a resource | \`DL_Partage_Compta_RW\` |

The **AGDLP** rule: accounts (**A**) go into global groups (**G**), which go into domain local groups (**DL**), which receive the permissions (**P**).

\`\`\`powershell
New-ADGroup -Name GG_Comptabilite -GroupScope Global -Path "OU=Groupes,DC=exemple,DC=lan"
New-ADGroup -Name DL_Partage_Compta_RW -GroupScope DomainLocal -Path "OU=Groupes,DC=exemple,DC=lan"
Add-ADGroupMember DL_Partage_Compta_RW -Members GG_Comptabilite
\`\`\`

## When

When creating a department, a site or a share: create the groups before granting the slightest permission.

## Risks

Granting a permission directly to a user works on day one, then nobody knows any more why they have it. An OU grants no permission on files: do not confuse the two.

## Alternatives

For a small site, a single level of groups (global) is enough; AGDLP really pays off once there are several domains or many resources.`,
      },
      'deleguer-sans-admin': {
        title: 'Delegate without granting administrator rights',
        objectives: ['Delegate password resets on an OU', 'Check an existing delegation'],
        contentMd: `## Why

Support must be able to unlock an account at 8 a.m. Giving them “Domain Admins” for that opens the whole domain to the slightest mistake or stolen password.

## How

1. “Active Directory Users and Computers” console, right-click the OU, **Delegate Control**.
2. Choose the \`GG_Support\` group.
3. Tick **Reset user passwords and force password change at next logon**.

To review what has been delegated:

\`\`\`powershell
(Get-Acl "AD:OU=Utilisateurs,OU=Lyon,DC=exemple,DC=lan").Access |
  Where-Object IdentityReference -like "*GG_Support*"
\`\`\`

## When

For any repetitive task entrusted to a team: passwords, unlocking, joining computers to the domain.

## Risks

Delegating at domain level rather than OU level also affects administration accounts. Protected accounts (AdminSDHolder) do not receive the delegation: that is intended.

## Alternatives

For finer cases, a privileged access management tool grants rights on demand and for a limited time.`,
      },
      'dns-coeur-du-domaine': {
        title: 'DNS, the heart of the domain',
        objectives: ['Explain why a computer must use the controllers’ DNS', 'Check a domain’s SRV records'],
        contentMd: `## Why

A computer finds its domain controller through DNS, thanks to **SRV** records. A computer that queries the home router or a public DNS cannot find the domain: slow sign-in, missing GPOs, join errors.

## How

\`\`\`powershell
nslookup -type=SRV _ldap._tcp.dc._msdcs.exemple.lan
Resolve-DnsName _kerberos._tcp.exemple.lan -Type SRV
\`\`\`

Every controller must appear. Computers must receive **only** the controllers' DNS servers (through DHCP); the controllers forward to the Internet (forwarders).

## When

As soon as a computer says “no domain controller available”, and after adding or removing a controller.

## Risks

Adding a public DNS as a second server on computers looks cautious, but the computer may query it first and no longer find the domain.

## Alternatives

\`dcdiag /test:dns\` checks each controller's DNS registration and delegation in one go.`,
      },
      'replication-dcdiag': {
        title: 'Check replication and controller health',
        objectives: ['Read a replication summary', 'Know which dcdiag errors to handle first'],
        contentMd: `## Why

Two controllers that no longer replicate give different answers: a password changed here is unknown there, a GPO exists on one and not on the other. Beyond the tombstone lifetime (180 days), a controller that is too far behind must be rebuilt.

## How

\`\`\`powershell
repadmin /replsummary          # failures and largest delta per controller
repadmin /showrepl * /csv | ConvertFrom-Csv | Where-Object "Number of Failures" -gt 0
dcdiag /e /q                   # errors only, across the whole enterprise
\`\`\`

Order of handling: DNS, then network (RPC ports between controllers), then clock, then SYSVOL (“DFS Replication” log).

## When

Every week as routine, and before any heavy operation (upgrade, removing a controller).

## Risks

Forcing replication (\`repadmin /syncall\`) repairs nothing if the cause is DNS or a firewall: you just rerun the error.

## Alternatives

Monitoring that reads \`repadmin /replsummary\` every hour warns you before users notice.`,
      },
      'corbeille-ad': {
        title: 'Restore an object deleted by mistake',
        objectives: ['Enable the Active Directory Recycle Bin', 'Restore an account with its groups'],
        contentMd: `## Why

A service account deleted by mistake stops an application. Recreated identically, it does not have the same security identifier (SID): permissions on files and databases no longer recognise it.

## How

Enable the Recycle Bin once and for all (functional level 2008 R2 at least):

\`\`\`powershell
Enable-ADOptionalFeature "Recycle Bin Feature" -Scope ForestOrConfigurationSet -Target exemple.lan
\`\`\`

Restore:

\`\`\`powershell
Get-ADObject -Filter 'samAccountName -eq "svc-paie"' -IncludeDeletedObjects |
  Restore-ADObject
\`\`\`

The account comes back with its SID, its attributes and its group memberships.

## When

Enable the Recycle Bin as soon as the domain is created. Restore within 180 days of the deletion.

## Risks

Enabling it is permanent. Without the Recycle Bin, only an authoritative restore from a backup remains, which is far heavier.

## Alternatives

Ticking “Protect object from accidental deletion” on sensitive accounts and OUs avoids getting there.`,
      },
    },
  },

  'windows-server-gpo': {
    title: 'Windows Server: Group Policy',
    summary: 'Design readable GPOs, predict which one wins, and find out in a few minutes why a policy does not apply.',
    modules: ['Designing', 'Troubleshooting'],
    lessons: {
      'ordre-application': {
        title: 'Which one wins? The order of application',
        objectives: ['State the local, site, domain, OU order', 'Predict the effect of blocking inheritance and of the “Enforced” option'],
        contentMd: `## Why

Two GPOs setting the same parameter differently is inevitable. Knowing which one wins saves hours of searching.

## How

**L-S-D-OU** order: local policy, then site, then domain, then parent OU, then child OU. **The last one applied wins.**

| Setting | Effect |
|---|---|
| Link order on the same OU | link no. 1 is applied last, so it wins |
| Block inheritance (on an OU) | ignores GPOs from higher levels |
| Enforced (on a link) | gets through despite the block and cannot be overridden lower down |

## When

When designing a new GPO, and as soon as a setting “does not take”.

## Risks

Multiplying “Enforced” links and blocks makes the whole unpredictable. Keep them for rare, documented cases (the domain security policy, for example).

## Alternatives

One GPO per need, clearly named (\`PC - Screen saver\`, \`SRV - Firewall\`), reads better than one big catch-all GPO.`,
      },
      'filtrer-une-gpo': {
        title: 'Target part of an OU',
        objectives: ['Filter a GPO by security group', 'Choose between a WMI filter and preference targeting'],
        contentMd: `## Why

An OU often contains different machines: laptops and desktops, for example. Creating an OU for every case ends up complicating everything.

## How

**Security filtering**: remove “Authenticated Users” from the list, add the \`GG_Portables\` group, then check in the **Delegation** tab that “Authenticated Users” or “Domain Computers” keeps the **Read** permission (otherwise the GPO becomes unreadable for everyone).

**WMI filter** (more costly, evaluated on every application):

\`\`\`
SELECT * FROM Win32_SystemEnclosure WHERE ChassisTypes = 9 OR ChassisTypes = 10
\`\`\`

**Item-level targeting**, for preferences (drives, printers): one criterion per item, without touching the rest of the GPO.

## When

When a configuration difference concerns a stable subset of an OU's machines.

## Risks

Removing Read permission from everyone breaks the GPO without a clear message. A slow WMI filter lengthens sign-in.

## Alternatives

If the difference is lasting and affects many settings, a dedicated OU remains more readable.`,
      },
      gpresult: {
        title: 'Read gpresult to find out what applies',
        objectives: ['Produce an HTML gpresult report', 'Spot a denied GPO and the reason'],
        contentMd: `## Why

“The GPO does not work” covers very different causes: wrong link, filter, computer settings on an OU of users, incomplete replication. The computer's report says which.

## How

\`\`\`
gpupdate /force
gpresult /h C:\\Temp\\gp.html /f
\`\`\`

In the report:

| Section | What to read |
|---|---|
| Applied Group Policy Objects | is the GPO there? |
| Denied GPOs | reason: “Access Denied (Security Filtering)”, “Empty”, “False WMI Filter” |
| Winning GPO | which GPO set the final value |

The **Microsoft-Windows-GroupPolicy/Operational** log gives the durations and SYSVOL read errors.

## When

For any missing or unexpected setting on a computer.

## Risks

\`gpresult\` run without elevation only shows the user part. Run it as administrator to see the computer part.

## Alternatives

The GPMC console offers **modelling** (simulation before deployment) and remote **results**, without signing in on the computer.`,
      },
      'gpo-ne-sapplique-pas': {
        title: 'Case: the new GPO applies to nobody',
        objectives: ['Work through a check in order', 'Tell the computer part from the user part'],
        contentMd: `## Why

The case is common and the cause rarely the same: a fixed approach avoids changing things at random.

## How

A “Network drives” GPO (**user** part) is linked to the \`Postes\` OU, which only contains computers. Nothing happens.

1. Does the link exist, is it enabled? (GPMC)
2. Are the targeted objects in this OU? Here: only computers.
3. Does the configured part match the objects? Here: no, the user part only applies to user accounts in the OU.
4. Filtering and WMI? SYSVOL replication?

Possible fixes: link the GPO to the users' OU, or enable **loopback processing** (merge mode) on the computers' OU, if you want a configuration that depends on the machine.

## When

Before any other change to a GPO that does not apply.

## Risks

Loopback “replace” mode removes the usual user GPOs on those machines: keep it for shared computers (classrooms, kiosks).

## Alternatives

Start with \`gpresult\` on an affected computer: the “Denied GPOs” section often gives the answer straight away.`,
      },
    },
  },

  'windows-server-fichiers': {
    title: 'Windows Server: shares, NTFS permissions and backup',
    summary: 'Give the right access to shared folders, let users recover their files, and prove that the backup restores.',
    modules: ['Sharing', 'Protecting'],
    lessons: {
      'partage-et-ntfs': {
        title: 'Share permissions and NTFS permissions',
        objectives: ['Work out effective access through a share', 'Choose where to restrict: share or NTFS'],
        contentMd: `## Why

Network access goes through two checks: the **share**'s, then the **NTFS file system**'s. The more restrictive of the two wins. Not knowing this produces baffling “access denied” errors.

## How

| Share | NTFS | Effective network access |
|---|---|---|
| Read | Modify | **Read** |
| Full Control | Read | **Read** |
| Full Control (Authenticated Users) | Modify (DL_Compta_RW) | **Modify** for the group |

Common practice: share with **Full Control for Authenticated Users**, and all the fine-tuning in NTFS, which also applies locally and over remote desktop.

\`\`\`powershell
New-SmbShare -Name Compta -Path D:\\Partages\\Compta -FullAccess "Authenticated Users"
icacls D:\\Partages\\Compta /grant "EXEMPLE\\DL_Compta_RW:(OI)(CI)M"
\`\`\`

## When

When creating each share, and to explain any “access denied” on a network folder.

## Risks

Giving users NTFS “Full Control” lets them change the permissions themselves. “Modify” is almost always enough.

## Alternatives

**Access-based enumeration** hides the folders a user cannot open: fewer questions for support.`,
      },
      'acces-effectif': {
        title: 'Find out why a user has no access',
        objectives: ['Read the Effective Access tab', 'Think of the session token after a group addition'],
        contentMd: `## Why

The most common case: the user has just been added to the right group, and access is still denied.

## How

1. Folder properties, **Security**, **Advanced**, **Effective Access**: choose the user, read the result.
2. If effective access is right: the user has probably kept their old **session token**. Groups are read at sign-in.

\`\`\`
whoami /groups        (on the user's computer)
klist purge           (renews Kerberos tickets; signing out remains safer)
\`\`\`

3. If effective access is wrong: look for an **explicit deny** (“Deny” wins over “Allow”) or broken inheritance.

## When

For any “access denied” on a share, before touching the permissions.

## Risks

Adding the user directly on the folder “to unblock things” bypasses the groups and leaves a permission nobody will remove.

## Alternatives

\`Get-Acl D:\\Partages\\Compta | Format-List\` lists all entries, useful to compare two folders.`,
      },
      'cliches-instantanes': {
        title: 'Shadow copies: restore by the user',
        objectives: ['Enable shadow copies on a volume', 'Explain why it is not a backup'],
        contentMd: `## Why

Most restore requests concern a file overwritten or deleted the day before. Shadow copies (VSS) let users recover it themselves, through “Previous Versions”.

## How

Volume properties, **Shadow Copies** tab, enable, set the schedule (for example 7 a.m. and 12 p.m.) and reserve the space (10% of the volume to start with).

\`\`\`
vssadmin list shadows /for=D:
vssadmin list shadowstorage
\`\`\`

## When

On every volume holding user shares.

## Risks

Shadow copies are on **the same disk**: a disk failure, ransomware or a malicious administrator wipes them together with the data. It is **not** a backup.

## Alternatives

Backups outside the server, including an offline or immutable copy, remain essential on top.`,
      },
      'tester-la-restauration': {
        title: 'A backup that has never been restored does not exist',
        objectives: ['Apply the 3-2-1 rule', 'Plan a restore test, including of a domain controller'],
        contentMd: `## Why

A backup that “succeeds” every night can be unusable: wrong scope, encrypted without the key, unreadable media. You only find out by restoring.

## How

**3-2-1** rule: three copies, on two different media, one of them off site; today we add an **offline or immutable** copy against ransomware.

Quarterly test, recorded in a log:

1. Restore a folder to another location and compare.
2. Restore an entire server in an isolated network, measure the duration.
3. For a domain controller: **system state** backup (\`wbadmin start systemstatebackup\`), non-authoritative restore in an isolated network.

## When

After every change to the backup tool, and at least once a quarter.

## Risks

Restoring a controller into the production network from an old image causes a USN rollback: always in an isolated network.

## Alternatives

A backup tool that automatically checks that restored machines boot reduces the work, without replacing a real documented test.`,
      },
    },
  },
};
