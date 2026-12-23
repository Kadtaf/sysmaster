// Windows courses, English translation (the French course is the reference; see index.mjs).
// Backslashes are doubled: these are template literals.
export default {
  'windows-fondamentaux': {
    title: 'Windows: the fundamentals',
    summary: 'Understand the boot, services, logs and the built-in repair tools.',
    modules: ['How Windows boots', 'Repairing the system'],
    lessons: {
      'sequence-demarrage': {
        title: 'The boot sequence',
        objectives: ['Name the stages of the Windows boot', 'Match a symptom to the stage that fails'],
        contentMd: `
## Why it matters

When a PC “will not start”, the failure sits at **one precise stage**. Knowing which one avoids reinstalling everything out of habit.

## How it works

1. **Firmware (UEFI)**: tests the hardware (POST), then reads the EFI system partition.
2. **Boot manager** (\`bootmgfw.efi\`): reads the configuration (BCD) and picks the system.
3. **Loader** (\`winload.efi\`): loads the kernel and the boot drivers.
4. **Kernel** (\`ntoskrnl.exe\`): initialises memory and drivers, then starts the services.
5. **Session**: \`winlogon\`, sign-in screen, then your desktop.

## Which symptom for which stage?

| Symptom | Likely stage |
|---|---|
| Beeps, nothing on screen | 1 — hardware (RAM, graphics card) |
| “No bootable device” | 1 → 2 — disk not seen or EFI partition missing |
| Blue screen during the logo | 3 → 4 — boot driver |
| Black screen after sign-in | 5 — session or \`explorer.exe\` |

## Risks

Changing the BCD (\`bcdedit\`) without a backup can make the machine unbootable. Always run \`bcdedit /export C:\\bcd-backup\` first.

## Alternatives

The **recovery environment** (WinRE) offers an automatic *Startup Repair*: try it before any manual change.
`,
      },
      'journaux-evenements': {
        title: 'Reading Event Viewer',
        objectives: ['Filter the System log by level and by source', 'Recognise events 41, 1074 and 6008'],
        contentMd: `
## Why

Windows records almost everything that happens to it. Reading the log turns a guess (“it must be the RAM”) into a **finding**.

## How

1. \`Win + R\`, type \`eventvwr.msc\`.
2. *Windows Logs → System*, then **Filter Current Log**: *Critical* and *Error* levels.
3. Look at the **time** of the incident, not just the latest event.

## Three events to know

| ID | Source | What it means |
|---|---|---|
| **41** | Kernel-Power | Restart without a clean shutdown: power cut, power supply, overheating or a complete freeze |
| **1074** | User32 | Shutdown requested by a program or a user (e.g. Windows Update) |
| **6008** | EventLog | The previous shutdown was unexpected |

A 41 **on its own** does not say *why*: it only says Windows could not shut down cleanly. Look at what comes before it.

## When to use it

Before any repair, and every time you run a [diagnosis](/diagnostic): copy the relevant lines into the “log excerpt” field.

## Alternative

In PowerShell: \`Get-WinEvent -FilterHashtable @{LogName='System'; Level=1,2} -MaxEvents 20\`. Handy remotely or in a script.
`,
      },
      'sfc-dism': {
        title: 'Repair system files with SFC and DISM',
        objectives: ['Explain the difference between SFC and DISM', 'Choose the order of the tools and read CBS.log'],
        contentMd: `
## Why two tools?

- **SFC** checks the protected system files and replaces them with a healthy copy…
- … which it takes from the **component store** (\`WinSxS\`).
- **DISM** repairs that store.

If the store is damaged, SFC cannot repair anything: that is why the two are combined.

## How (command prompt as administrator)

1. Observe without changing anything: [\`sfc /verifyonly\`](/commandes/windows-sfc)
2. If problems are reported: \`sfc /scannow\`
3. If SFC did not repair everything: [\`DISM /Online /Cleanup-Image /RestoreHealth\`](/commandes/windows-dism-restorehealth), then run \`sfc /scannow\` again.

The details are in \`C:\\Windows\\Logs\\CBS\\CBS.log\`. Read it rather than running SFC again and again.

## When

Unexplained blue screens, built-in applications crashing, after an interrupted update.

## Risks

Low: SFC replaces system files. A deliberate customisation (modified theme) will be undone. Do not interrupt DISM.

## Alternatives

If both fail: *Reset this PC* while keeping files, or an in-place repair from the ISO of the same version.
`,
      },
      'points-de-restauration': {
        title: 'Case study: rolling back after a driver update',
        objectives: ['Choose between rolling back the driver and a restore point', 'Measure what a restore undoes'],
        contentMd: `
## The situation

Since the graphics driver was updated yesterday, Samia's PC shows a \`VIDEO_TDR_FAILURE\` blue screen in games.

## Reasoning

1. Strong **timing correlation** with the update: the driver is suspect no. 1.
2. The message points to video (\`TDR\` = the graphics driver's *Timeout Detection and Recovery*).

## Three options, from the most targeted to the broadest

| Option | What it undoes | When to choose it |
|---|---|---|
| **Roll back the driver** (Device Manager → Driver → *Roll Back Driver*) | Only this driver | First choice |
| **Restore point** | Drivers, registry, programs installed since | Several suspicious changes |
| **Reset Windows** | All programs | As a last resort |

A restore point **does not touch your documents**, but uninstalls the programs installed after it. Warn the user.

## Takeaway

Always start with the **most targeted** action that tests the hypothesis. If the blue screen disappears after rolling back the driver, the hypothesis is confirmed and the bug can be reported to the manufacturer.
`,
      },
    },
  },

  'windows-disques': {
    title: 'Windows: disks, system files and boot',
    summary: 'Check a disk, repair Windows files in the right order and get a stuck boot going again.',
    modules: ['Repairing in the right order'],
    lessons: {
      'chkdsk-sans-risque': {
        title: 'Check a disk without putting it at risk',
        objectives: ['Choose between /scan, /spotfix, /f and /r', 'Know when to back up before repairing'],
        contentMd: `## Why

A power cut or a worn disk can leave the file system inconsistent. But a repair started too quickly on a dying disk can lose the very data you wanted to save.

## How

| Step | Command | Effect |
|---|---|---|
| 1 | \`chkdsk C: /scan\` | analyses, changes nothing |
| 2 | \`chkdsk C: /spotfix\` | only fixes what was found |
| 3 | \`chkdsk C: /f\` | full repair (at restart for C:) |
| 4 | \`chkdsk C: /r\` | reads the whole disk: long, and hard on a failing disk |

## When to back up first

- abnormal noises, extreme slowness;
- **disk 7** or **153** events in the System log;
- SMART attributes in alert (\`Get-PhysicalDisk | Get-StorageReliabilityCounter\`).

In these cases, **copy the data before any repair**.

## Risks

\`/f\` can move files that are too damaged into \`found.000\`. \`/r\` can finish off a hard drive.

## Alternatives

On an SSD, \`/r\` adds nothing: the controller manages failing cells itself.`,
      },
      'chaine-de-reparation': {
        title: 'chkdsk, DISM then SFC: why this order',
        objectives: ['Explain what each tool repairs', 'Chain the repairs in the order that works'],
        contentMd: `## Why

The three tools repair **different layers**. Running them in the wrong order gives baffling failures.

## The layers

1. **File system** (chkdsk): the structure that lets any file be read.
2. **Component store** (DISM): the reference copies of Windows files, in \`C:\\Windows\\WinSxS\`.
3. **System files** (SFC): the files Windows uses, restored **from** the store.

## So

\`\`\`
chkdsk C: /scan
DISM /Online /Cleanup-Image /RestoreHealth
sfc /scannow
\`\`\`

If the store is damaged, SFC cannot repair: it no longer has a good copy to copy back. Hence DISM **before** SFC.

## When

Windows applications crashing, recurring blue screens with no driver at fault, updates that always fail.

## Risks

Low: these tools only replace Windows files with their original version. DISM needs Windows Update or a source (\`/Source\`).

## Alternatives

If everything fails, an **in-place reinstall** (upgrade with the same ISO) keeps files and applications.`,
      },
      'demarrage-bloque': {
        title: 'Get a stuck boot going again',
        objectives: ['Use the recovery environment (WinRE)', 'Back up and read the BCD store before changing it'],
        contentMd: `## Why

A computer that no longer starts does not necessarily need reinstalling: most stuck boots can be repaired from the recovery environment.

## How

1. Get into **WinRE**: three interrupted boots in a row, or hold Shift while clicking “Restart”.
2. *Troubleshoot → Advanced options → Startup Repair*: the automatic repair, **to try first**.
3. If it fails, *Command Prompt*:

\`\`\`
bcdedit /export C:\\bcd-backup
bcdedit /enum all
\`\`\`

## Real case

After an intervention, a computer keeps restarting in safe mode. \`bcdedit /enum {current}\` shows \`safeboot Minimal\`. Fix: \`bcdedit /deletevalue {current} safeboot\`. The computer restarts normally; the store backup was not needed, but it would have allowed going back.

## Risks

\`bcdedit /delete\` on the wrong entry makes Windows **unbootable**. Always export the store first, and only touch the option identified.

## Alternatives

\`bootrec /rebuildbcd\` rebuilds the store automatically; on a UEFI computer, \`bcdboot C:\\Windows\` recreates the boot files on the EFI partition.`,
      },
    },
  },

  'windows-reseau': {
    title: 'Windows: troubleshooting a computer’s network',
    summary: 'IP configuration, connectivity, DNS: a layer-by-layer method that solves most “no Internet” cases.',
    modules: ['Layer-by-layer method'],
    lessons: {
      'lire-ipconfig': {
        title: 'Reading ipconfig /all',
        objectives: ['Spot an APIPA address', 'Check the gateway and DNS servers'],
        contentMd: `## Why

The IP configuration already tells a lot: a computer with no valid address or no gateway can never get out, whatever the rest.

## How

\`ipconfig /all\`, then read for the active adapter:

| Line | What to check |
|---|---|
| IPv4 Address | **169.254.x.x** = no DHCP server answered |
| Default Gateway | empty = no way out |
| DNS Servers | the company's on a domain computer |
| DHCP Enabled / Lease Obtained | where the configuration comes from |

## When

First, for any network problem.

## Risks

Reading costs nothing. \`ipconfig /release\` cuts the adapter: never over remote desktop.

## Alternatives

In PowerShell, \`Get-NetIPConfiguration\` gives the same information, easier to use in a script.`,
      },
      'ping-par-couches': {
        title: 'Test layer by layer with ping and tracert',
        objectives: ['Locate a break between the computer and the Internet', 'Interpret a timeout without jumping to conclusions'],
        contentMd: `## Why

Each test that succeeds rules out a family of causes. In three commands, you know whether the problem is local, at the provider or on the DNS side.

## How

\`\`\`
ping 192.168.1.1      (gateway)
ping 1.1.1.1          (Internet by address)
ping www.exemple.fr   (Internet by name)
\`\`\`

| Gateway | 1.1.1.1 | Name | Conclusion |
|---|---|---|---|
| ✗ | ✗ | ✗ | local network: cable, Wi-Fi, adapter |
| ✓ | ✗ | ✗ | router, provider or outbound firewall |
| ✓ | ✓ | ✗ | **DNS** |
| ✓ | ✓ | ✓ | the network is fine: look at the application or the proxy |

If 1.1.1.1 fails, \`tracert -d 1.1.1.1\` shows the last device that answers.

## Careful

A “Request timed out” does not prove the machine is off: many firewalls, including Windows', block ping.

## Risks

None.`,
      },
      'resoudre-dns-windows': {
        title: 'Solving a DNS problem',
        objectives: ['Compare two DNS servers with nslookup', 'Know when to flush the DNS cache'],
        contentMd: `## Why

When addresses answer but names do not, there is no point restarting the router: it is name resolution that needs examining.

## How

\`\`\`
nslookup intranet.exemple.local
nslookup intranet.exemple.local 1.1.1.1
ipconfig /flushdns
\`\`\`

- The internal DNS answers, the public one does not: normal for an **internal** name.
- Neither answers: missing or misspelt record.
- nslookup answers but not the browser: local cache (\`/flushdns\`), \`hosts\` file, or proxy.

## Real case

After a server migration, some computers still open the old one. \`nslookup\` does give the new address: the faulty computers keep the old one in cache until its time to live (TTL) expires. \`ipconfig /flushdns\` fixes it immediately. For next time: lower the TTL a few days before a migration.

## Risks

Forcing a public DNS on a domain computer breaks sign-in and access to internal shares.`,
      },
    },
  },
};
