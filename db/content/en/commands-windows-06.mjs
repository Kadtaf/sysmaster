// Windows command sheet (winget), English translation (French is the reference; see index.mjs).
export default {
  'windows-winget': {
    summary: 'Installs, updates and uninstalls software from a repository, on the command line.',
    history: 'Windows Package Manager was announced in 2020 and shipped in Windows 10 and 11 through App Installer.',
    internals: 'winget reads manifests (winget and Microsoft Store sources) describing each piece of software: publisher, installer URL, SHA-256 hash and silent installation parameters. It downloads the installer, checks the hash, then runs it.',
    syntax: 'winget search|install|upgrade|uninstall|list [--id Publisher.Software] [--exact]',
    why: 'Install or update software reproducibly, without hunting for the right site or clicking through a wizard, and see what has a pending update.',
    whenToUse: 'To set up a computer or update it. On a managed fleet, go through the company’s deployment tool (Intune, Configuration Manager).',
    context: 'Windows 10 (1809 and later) and Windows 11. Some installers require elevation, which winget triggers.',
    bestPractices: [
      'Install by exact identifier: --id Publisher.Software --exact.',
      'Check the publisher with winget show before installing.',
      'Review the winget upgrade list before an --all on a production computer.',
    ],
    commonErrors: [
      { error: 'Multiple packages found matching input criteria', cause: 'The name given matches several pieces of software.', fix: 'Copy the exact identifier from winget search and add --exact.' },
    ],
    risks: [
      'search, show and list only read.',
      'Installing a package runs its publisher’s installer: an approximate name can install different software than intended.',
      'upgrade --all updates everything at once, including software for which a specific version is required.',
    ],
    parameters: [
      ['search term', 'Looks for software in the sources.'],
      'Shows the publisher, version and installer URL.',
      'Installs the software.',
      'Lists or applies the updates.',
      'Uninstalls the software.',
    ],
    examples: [
      { title: 'Update a computer while keeping control of the list', explanation: 'We first read what has an update, then update the software that needs it one by one, rather than everything at once.' },
    ],
    alternatives: {
      'linux-apt': 'The equivalent on Debian and Ubuntu.',
      'windows-get-hotfix': 'For updates to Windows itself.',
    },
  },
};
