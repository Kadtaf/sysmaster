// PostgreSQL command sheets, English translation (French is the reference; see index.mjs).
export default {
  'postgresql-pg-dump': {
    summary: 'Backs up a PostgreSQL database to a consistent file, without stopping the service.',
    history: 'Shipped with PostgreSQL from the start. The “custom” format (-Fc), compressed and selectively restorable, is the most used.',
    internals: 'pg_dump opens a transaction with a snapshot: it sees the database as it was when it started, even if it changes during the backup. It produces the statements that create the objects and the data, without blocking writes.',
    syntax: 'pg_dump -h host -U user -d database -Fc -f backup.dump',
    why: 'Have a restorable copy before a migration, an upgrade or a data fix, and for regular backups of small and medium databases.',
    whenToUse: 'For one database or a few tables. For very large volumes or point-in-time recovery, a physical backup with WAL archiving (pgBackRest, Barman).',
    context: 'A role allowed to read every table. The pg_dump version must be at least the server’s.',
    bestPractices: [
      'Use the custom format (-Fc), compressed and restorable table by table.',
      'Test restoring regularly: a backup that has never been restored is not a backup.',
      'Protect the file (chmod 600, encryption) and do not leave it on the database server.',
      'Also back up global roles and rights with pg_dumpall --globals-only.',
    ],
    commonErrors: [
      { cause: 'pg_dump is older than the server.', fix: 'Use a pg_dump of the same major version as the server, or newer.' },
    ],
    risks: [
      'Read only for the database; extra read load during the backup.',
      'The file contains all the data, often personal data: it must be protected (permissions, encryption) and deleted according to the planned retention period.',
    ],
    parameters: [
      'Custom format, compressed, for pg_restore.',
      ['-f file', 'Output file.'],
      'Only some tables.',
      ['-j N (with -Fd)', 'Parallel backup (directory format).'],
      'Structure only, no data.',
    ],
    examples: [
      { title: 'Back up before a risky migration', explanation: 'The timestamped name avoids overwriting an earlier backup; pg_restore -l checks that the file is readable and contains the expected objects.' },
    ],
    alternatives: {
      'postgresql-pg-restore': 'To restore the file produced.',
      'linux-rsync': 'To copy the backup off the server.',
    },
  },

  'postgresql-pg-restore': {
    summary: 'Restores a pg_dump backup in custom or directory format, in whole or in part.',
    history: 'Shipped with PostgreSQL since version 7.1 (2001), together with pg_dump’s archive formats.',
    internals: 'pg_restore reads the archive’s table of contents and replays the creation statements, then the data load, in dependency order. With -j it loads several tables in parallel; with -L, only the items in a chosen list.',
    syntax: 'pg_restore -h host -U user -d database [--clean --if-exists] [-j N] backup.dump',
    why: 'Go back to the state before a mistake, clone a database for a test, or recover a single table deleted by mistake.',
    whenToUse: 'For pg_dump custom or directory archives. A plain SQL file is restored with psql -f.',
    context: 'A role allowed to create the objects in the target database.',
    bestPractices: [
      'Restore into a new database first, check, then switch over.',
      'Re-read the target (-h and -d) before running it.',
      'For a single table: generate the list with -l, edit it, then restore with -L.',
      'Use -j to speed up restoring large databases.',
    ],
    commonErrors: [
      { cause: 'The target database already contains these objects.', fix: 'Restore into an empty database, or add --clean --if-exists knowingly.' },
      { cause: 'The backup is a plain SQL file, not an archive.', fix: 'Restore it with psql -f file.sql.' },
    ],
    risks: [
      'pg_restore -l only reads the archive.',
      'Restoring into an existing database without --clean produces duplicates and errors; with --clean, existing objects are dropped first.',
      'Picking the wrong target database (-d production instead of test) replaces the real data with the backup’s.',
    ],
    parameters: [
      'Lists the archive’s contents.',
      ['-d database', 'Target database.'],
      'Drops existing objects before recreating them.',
      ['-L list', 'Restores only the items in the list.'],
      'Parallel restore.',
    ],
    examples: [
      { title: 'Recover a table deleted by mistake without touching the rest', explanation: 'The table is restored into a separate database; we check its contents before copying only what is missing into the production database.' },
    ],
    alternatives: {
      'postgresql-pg-dump': 'To produce the backup.',
      'postgresql-psql': 'To restore a plain SQL file or check the result.',
    },
  },

  'postgresql-psql': {
    summary: 'PostgreSQL’s command-line client: connect to a database, run queries and inspect it.',
    history: 'Shipped with PostgreSQL from the start (1996). Its meta-commands (\\d, \\l, \\x) make it a full administration tool.',
    internals: 'psql opens a connection to the server (local socket or TCP), authenticates according to pg_hba.conf, then sends each query and formats the result. Meta-commands starting with \\ are translated into queries on the system catalogue.',
    syntax: 'psql "host=… port=5432 dbname=… user=…"   |   psql -h host -U user -d database [-c query]',
    why: 'Check that a database responds, find blocking queries, or fix a piece of data knowing exactly what is run.',
    whenToUse: 'For administration and diagnosis. For an application change, go through the application or a versioned migration.',
    context: 'A PostgreSQL account and network access to the server. The rights are those of the role used.',
    bestPractices: [
      'Check the database and server at the start: \\conninfo.',
      'Open a transaction (BEGIN) before any change, check the number of rows, then COMMIT or ROLLBACK.',
      'Use a read-only role for diagnosis.',
      'Do not put the password in the command: use ~/.pgpass.',
    ],
    commonErrors: [
      { cause: 'The server does not allow this address, account or authentication method.', fix: 'Have a suitable rule added to pg_hba.conf (by the administrator), then reload the configuration.' },
      { error: 'UPDATE 48210 instead of UPDATE 1', cause: 'The WHERE clause was missing or too broad.', fix: 'If the transaction is open: ROLLBACK. Otherwise, restore from the backup. In future, always work inside BEGIN … COMMIT.' },
    ],
    risks: [
      'SELECT queries and the \\d meta-commands change nothing.',
      'An UPDATE or DELETE without WHERE affects every row of the table, committed immediately in autocommit mode.',
      'DROP or TRUNCATE on the wrong database (production instead of test) destroys the data with no way back except a backup.',
    ],
    parameters: [
      'Host, port, user and database.',
      ['-c "query"', 'Runs a query and exits.'],
      'Lists the tables, or describes a table.',
      'Vertical display, handy for wide rows.',
      'Reminds you of the connected database, user and server.',
    ],
    examples: [
      { title: 'Which queries are blocking the database right now?', explanation: 'The longest-running queries and what they are waiting for (lock, I/O): enough to identify the transaction blocking the others.' },
      { title: 'Fix a piece of data safely', explanation: 'Inside a transaction, we check the number of rows affected before committing; if anything is surprising, ROLLBACK cancels everything.' },
    ],
    alternatives: {
      'postgresql-pg-dump': 'To back up before any significant change.',
    },
  },
};
