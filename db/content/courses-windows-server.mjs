// Cours du parcours « Administrateur Windows Server » : annuaire, stratégies de groupe,
// partages et sauvegarde. Même format que ./courses-windows.mjs.
export default [
  {
    slug: 'windows-server-active-directory', title: 'Windows Server : Active Directory au quotidien', platform: 'windows', difficulty: 'intermediate', isPremium: false,
    summary: 'Organiser l’annuaire, donner les bons droits sans tout ouvrir, et vérifier qu’un domaine est en bonne santé avant qu’il ne tombe.',
    modules: [
      {
        title: 'Organiser l’annuaire',
        lessons: [
          {
            slug: 'ou-et-groupes', title: 'Unités d’organisation et groupes : qui sert à quoi', type: 'reading', estMinutes: 20, skills: ['windows.ad'],
            objectives: ['Distinguer une OU (pour gérer) d’un groupe (pour autoriser)', 'Appliquer la règle AGDLP sur un partage'],
            contentMd: `## Pourquoi

Un annuaire mal rangé se paie à chaque demande : droits donnés à la main, stratégies appliquées au mauvais endroit, comptes oubliés. Deux objets font presque tout le travail : l’**unité d’organisation** et le **groupe**.

## Comment

| Objet | Sert à | Exemple |
|---|---|---|
| Unité d’organisation (OU) | lier des GPO, déléguer l’administration | \`OU=Postes,OU=Lyon\` |
| Groupe global | regrouper des personnes par métier | \`GG_Comptabilite\` |
| Groupe de domaine local | porter une autorisation sur une ressource | \`DL_Partage_Compta_RW\` |

La règle **AGDLP** : les comptes (**A**) vont dans des groupes globaux (**G**), qui vont dans des groupes de domaine local (**DL**), qui reçoivent les autorisations (**P**).

\`\`\`powershell
New-ADGroup -Name GG_Comptabilite -GroupScope Global -Path "OU=Groupes,DC=exemple,DC=lan"
New-ADGroup -Name DL_Partage_Compta_RW -GroupScope DomainLocal -Path "OU=Groupes,DC=exemple,DC=lan"
Add-ADGroupMember DL_Partage_Compta_RW -Members GG_Comptabilite
\`\`\`

## Quand

À la création d’un service, d’un site ou d’un partage : on crée les groupes avant de donner le moindre droit.

## Risques

Donner un droit directement à un utilisateur marche le premier jour, puis personne ne sait plus pourquoi il l’a. Une OU n’accorde aucun droit sur les fichiers : ne pas confondre les deux.

## Alternatives

Pour un petit site, un seul niveau de groupes (globaux) suffit ; AGDLP prend tout son sens dès qu’il y a plusieurs domaines ou beaucoup de ressources.`,
          },
          {
            slug: 'deleguer-sans-admin', title: 'Déléguer sans donner les droits d’administrateur', type: 'interactive', estMinutes: 20, skills: ['windows.ad'],
            objectives: ['Déléguer la réinitialisation des mots de passe sur une OU', 'Vérifier une délégation existante'],
            contentMd: `## Pourquoi

Le support doit pouvoir débloquer un compte à 8 h du matin. Lui donner « Admins du domaine » pour cela ouvre tout le domaine à la moindre erreur ou au moindre vol de mot de passe.

## Comment

1. Console « Utilisateurs et ordinateurs Active Directory », clic droit sur l’OU, **Délégation de contrôle**.
2. Choisir le groupe \`GG_Support\`.
3. Cocher **Réinitialiser les mots de passe utilisateur et forcer leur changement à la prochaine ouverture de session**.

Pour relire ce qui a été délégué :

\`\`\`powershell
(Get-Acl "AD:OU=Utilisateurs,OU=Lyon,DC=exemple,DC=lan").Access |
  Where-Object IdentityReference -like "*GG_Support*"
\`\`\`

## Quand

Pour toute tâche répétitive confiée à une équipe : mots de passe, déverrouillage, ajout de postes au domaine.

## Risques

Déléguer au niveau du domaine plutôt que de l’OU touche aussi les comptes d’administration. Les comptes protégés (AdminSDHolder) ne reçoivent pas la délégation : c’est voulu.

## Alternatives

Pour les cas plus fins, un outil de gestion des accès privilégiés donne des droits à la demande et pour une durée limitée.`,
          },
        ],
      },
      {
        title: 'Santé du domaine',
        lessons: [
          {
            slug: 'dns-coeur-du-domaine', title: 'Le DNS, cœur du domaine', type: 'reading', estMinutes: 15, skills: ['windows.ad', 'network.dns'],
            objectives: ['Expliquer pourquoi un poste doit utiliser le DNS des contrôleurs', 'Vérifier les enregistrements SRV d’un domaine'],
            contentMd: `## Pourquoi

Un poste trouve son contrôleur de domaine par le DNS, grâce à des enregistrements **SRV**. Un poste qui interroge la box ou un DNS public ne trouve pas le domaine : ouverture de session lente, GPO absentes, erreurs de jonction.

## Comment

\`\`\`powershell
nslookup -type=SRV _ldap._tcp.dc._msdcs.exemple.lan
Resolve-DnsName _kerberos._tcp.exemple.lan -Type SRV
\`\`\`

Chaque contrôleur doit apparaître. Les postes doivent recevoir **uniquement** les DNS des contrôleurs (par DHCP) ; ce sont les contrôleurs qui transmettent vers Internet (redirecteurs).

## Quand

Dès qu’un poste dit « aucun contrôleur de domaine disponible », et après l’ajout ou le retrait d’un contrôleur.

## Risques

Ajouter un DNS public en second serveur sur les postes semble prudent, mais le poste peut l’interroger en premier et ne plus trouver le domaine.

## Alternatives

\`dcdiag /test:dns\` vérifie en une fois l’inscription et la délégation DNS de chaque contrôleur.`,
          },
          {
            slug: 'replication-dcdiag', title: 'Vérifier la réplication et la santé des contrôleurs', type: 'interactive', estMinutes: 25, skills: ['windows.ad', 'windows.eventlog'],
            objectives: ['Lire un résumé de réplication', 'Savoir quelles erreurs de dcdiag traiter en priorité'],
            contentMd: `## Pourquoi

Deux contrôleurs qui ne se répliquent plus donnent des réponses différentes : un mot de passe changé ici n’est pas connu là-bas, une GPO existe sur l’un et pas sur l’autre. Au-delà de la durée de vie des objets supprimés (180 jours), un contrôleur trop ancien doit être reconstruit.

## Comment

\`\`\`powershell
repadmin /replsummary          # échecs et plus grand délai par contrôleur
repadmin /showrepl * /csv | ConvertFrom-Csv | Where-Object "Number of Failures" -gt 0
dcdiag /e /q                   # seulement les erreurs, sur toute l’entreprise
\`\`\`

Ordre de traitement : DNS, puis réseau (ports RPC entre contrôleurs), puis horloge, puis SYSVOL (journal « DFS Replication »).

## Quand

Chaque semaine en routine, et avant toute opération lourde (mise à niveau, retrait d’un contrôleur).

## Risques

Forcer une réplication (\`repadmin /syncall\`) ne répare rien si la cause est un DNS ou un pare-feu : on relance juste l’erreur.

## Alternatives

Une supervision qui lit \`repadmin /replsummary\` chaque heure prévient avant que les utilisateurs ne s’en aperçoivent.`,
          },
          {
            slug: 'corbeille-ad', title: 'Restaurer un objet supprimé par erreur', type: 'case_study', estMinutes: 15, skills: ['windows.ad'],
            objectives: ['Activer la corbeille Active Directory', 'Restaurer un compte avec ses groupes'],
            contentMd: `## Pourquoi

Un compte de service supprimé par erreur arrête une application. Recréé à l’identique, il n’a pas le même identifiant de sécurité (SID) : les droits sur les fichiers et les bases ne le reconnaissent plus.

## Comment

Activer la corbeille une fois pour toutes (niveau fonctionnel 2008 R2 au moins) :

\`\`\`powershell
Enable-ADOptionalFeature "Recycle Bin Feature" -Scope ForestOrConfigurationSet -Target exemple.lan
\`\`\`

Restaurer :

\`\`\`powershell
Get-ADObject -Filter 'samAccountName -eq "svc-paie"' -IncludeDeletedObjects |
  Restore-ADObject
\`\`\`

Le compte revient avec son SID, ses attributs et ses appartenances aux groupes.

## Quand

Activer la corbeille dès la création du domaine. Restaurer dans les 180 jours qui suivent la suppression.

## Risques

L’activation est définitive. Sans corbeille, il ne reste que la restauration faisant autorité depuis une sauvegarde, bien plus lourde.

## Alternatives

Cocher « Protéger l’objet des suppressions accidentelles » sur les comptes et OU sensibles évite d’en arriver là.`,
          },
        ],
      },
    ],
  },
  {
    slug: 'windows-server-gpo', title: 'Windows Server : stratégies de groupe', platform: 'windows', difficulty: 'intermediate', isPremium: true,
    summary: 'Concevoir des GPO lisibles, prévoir laquelle l’emporte, et trouver en quelques minutes pourquoi une stratégie ne s’applique pas.',
    modules: [
      {
        title: 'Concevoir',
        lessons: [
          {
            slug: 'ordre-application', title: 'Qui l’emporte ? L’ordre d’application', type: 'reading', estMinutes: 20, skills: ['windows.gpo'],
            objectives: ['Citer l’ordre local, site, domaine, OU', 'Prévoir l’effet du blocage d’héritage et de l’option « Appliqué »'],
            contentMd: `## Pourquoi

Deux GPO qui règlent le même paramètre différemment, c’est inévitable. Savoir laquelle gagne évite des heures de recherche.

## Comment

Ordre **L-S-D-OU** : stratégie locale, puis site, puis domaine, puis OU parente, puis OU enfant. **La dernière appliquée l’emporte.**

| Réglage | Effet |
|---|---|
| Ordre des liens sur une même OU | le lien n° 1 est appliqué en dernier, donc gagne |
| Bloquer l’héritage (sur une OU) | ignore les GPO des niveaux supérieurs |
| Appliqué (sur un lien) | passe malgré le blocage et ne peut pas être écrasé plus bas |

## Quand

À la conception d’une nouvelle GPO, et dès qu’un paramètre « ne prend pas ».

## Risques

Multiplier les « Appliqué » et les blocages rend l’ensemble imprévisible. Gardez-les pour des cas rares et documentés (stratégie de sécurité du domaine, par exemple).

## Alternatives

Une GPO par besoin, nommée clairement (\`PC - Écran de veille\`, \`SRV - Pare-feu\`), se lit mieux qu’une grosse GPO fourre-tout.`,
          },
          {
            slug: 'filtrer-une-gpo', title: 'Cibler une partie d’une OU', type: 'interactive', estMinutes: 20, skills: ['windows.gpo'],
            objectives: ['Filtrer une GPO par groupe de sécurité', 'Choisir entre filtre WMI et ciblage des préférences'],
            contentMd: `## Pourquoi

Une OU contient souvent des machines différentes : portables et postes fixes, par exemple. Créer une OU par cas finit par tout compliquer.

## Comment

**Filtrage de sécurité** : retirer « Utilisateurs authentifiés » de la liste, ajouter le groupe \`GG_Portables\`, puis vérifier dans l’onglet **Délégation** que « Utilisateurs authentifiés » ou « Ordinateurs du domaine » garde le droit de **lecture** (sinon la GPO devient illisible pour tous).

**Filtre WMI** (plus coûteux, évalué à chaque application) :

\`\`\`
SELECT * FROM Win32_SystemEnclosure WHERE ChassisTypes = 9 OR ChassisTypes = 10
\`\`\`

**Ciblage au niveau de l’élément**, pour les préférences (lecteurs, imprimantes) : un critère par élément, sans toucher au reste de la GPO.

## Quand

Quand une différence de configuration concerne une partie stable des machines d’une OU.

## Risques

Retirer le droit de lecture à tous casse la GPO sans message clair. Un filtre WMI lent rallonge l’ouverture de session.

## Alternatives

Si la différence est durable et touche beaucoup de paramètres, une OU dédiée reste plus lisible.`,
          },
        ],
      },
      {
        title: 'Dépanner',
        lessons: [
          {
            slug: 'gpresult', title: 'Lire gpresult pour savoir ce qui s’applique', type: 'interactive', estMinutes: 20, skills: ['windows.gpo', 'windows.eventlog'],
            objectives: ['Produire un rapport gpresult HTML', 'Repérer une GPO refusée et sa raison'],
            contentMd: `## Pourquoi

« La GPO ne marche pas » recouvre des causes très différentes : mauvais lien, filtre, partie ordinateur sur une OU d’utilisateurs, réplication incomplète. Le rapport du poste dit laquelle.

## Comment

\`\`\`
gpupdate /force
gpresult /h C:\\Temp\\gp.html /f
\`\`\`

Dans le rapport :

| Rubrique | À lire |
|---|---|
| Objets de stratégie de groupe appliqués | la GPO est-elle là ? |
| Objets refusés | raison : « Accès refusé (filtrage de sécurité) », « Vide », « Filtre WMI faux » |
| Paramètre gagnant | quelle GPO a fixé la valeur finale |

Le journal **Microsoft-Windows-GroupPolicy/Operational** donne les durées et les erreurs de lecture de SYSVOL.

## Quand

Pour tout paramètre absent ou inattendu sur un poste.

## Risques

\`gpresult\` lancé sans élévation ne montre que la partie utilisateur. Lancez-le en administrateur pour voir la partie ordinateur.

## Alternatives

La console GPMC propose la **modélisation** (simulation avant déploiement) et les **résultats** à distance, sans ouvrir de session sur le poste.`,
          },
          {
            slug: 'gpo-ne-sapplique-pas', title: 'Cas : la nouvelle GPO ne s’applique à personne', type: 'case_study', estMinutes: 20, skills: ['windows.gpo', 'windows.ad'],
            objectives: ['Dérouler une vérification dans l’ordre', 'Distinguer partie ordinateur et partie utilisateur'],
            contentMd: `## Pourquoi

Le cas est fréquent et la cause rarement la même : une démarche fixe évite de modifier au hasard.

## Comment

Une GPO « Lecteurs réseau » (partie **utilisateur**) est liée à l’OU \`Postes\`, qui ne contient que des ordinateurs. Rien ne se passe.

1. Le lien existe-t-il, est-il activé ? (GPMC)
2. Les objets visés sont-ils dans cette OU ? Ici : seulement des ordinateurs.
3. La partie configurée correspond-elle aux objets ? Ici : non, la partie utilisateur ne s’applique qu’aux comptes utilisateurs de l’OU.
4. Filtrage et WMI ? Réplication SYSVOL ?

Corrections possibles : lier la GPO à l’OU des utilisateurs, ou activer le **traitement en boucle de rappel** (mode fusion) sur l’OU des postes, si l’on veut une configuration qui dépend de la machine.

## Quand

Avant tout autre changement sur une GPO qui ne s’applique pas.

## Risques

Le mode « remplacer » de la boucle de rappel supprime les GPO utilisateur habituelles sur ces machines : à réserver aux postes partagés (salles, kiosques).

## Alternatives

Commencer par \`gpresult\` sur un poste concerné : la rubrique « Objets refusés » donne souvent la réponse tout de suite.`,
          },
        ],
      },
    ],
  },
  {
    slug: 'windows-server-fichiers', title: 'Windows Server : partages, droits NTFS et sauvegarde', platform: 'windows', difficulty: 'intermediate', isPremium: true,
    summary: 'Donner les bons accès aux dossiers partagés, permettre aux utilisateurs de récupérer leurs fichiers, et prouver que la sauvegarde se restaure.',
    modules: [
      {
        title: 'Partager',
        lessons: [
          {
            slug: 'partage-et-ntfs', title: 'Droits de partage et droits NTFS', type: 'reading', estMinutes: 20, skills: ['windows.shares'],
            objectives: ['Calculer l’accès effectif à travers un partage', 'Choisir où restreindre : partage ou NTFS'],
            contentMd: `## Pourquoi

Un accès réseau passe deux contrôles : celui du **partage**, puis celui du **système de fichiers NTFS**. Le plus restrictif des deux gagne. Ne pas le savoir donne des « accès refusé » incompréhensibles.

## Comment

| Partage | NTFS | Accès réseau effectif |
|---|---|---|
| Lecture | Modification | **Lecture** |
| Contrôle total | Lecture | **Lecture** |
| Contrôle total (Utilisateurs authentifiés) | Modification (DL_Compta_RW) | **Modification** pour le groupe |

Pratique courante : partage en **Contrôle total pour les utilisateurs authentifiés**, et toute la finesse dans NTFS, qui s’applique aussi en local et en bureau à distance.

\`\`\`powershell
New-SmbShare -Name Compta -Path D:\\Partages\\Compta -FullAccess "Utilisateurs authentifiés"
icacls D:\\Partages\\Compta /grant "EXEMPLE\\DL_Compta_RW:(OI)(CI)M"
\`\`\`

## Quand

À la création de chaque partage, et pour expliquer tout « accès refusé » sur un dossier réseau.

## Risques

Donner « Contrôle total » NTFS aux utilisateurs leur permet de changer les droits eux-mêmes. « Modification » suffit presque toujours.

## Alternatives

L’**énumération basée sur l’accès** masque les dossiers qu’un utilisateur ne peut pas ouvrir : moins de questions au support.`,
          },
          {
            slug: 'acces-effectif', title: 'Trouver pourquoi un utilisateur n’a pas accès', type: 'interactive', estMinutes: 15, skills: ['windows.shares', 'windows.ad'],
            objectives: ['Lire l’onglet Accès effectif', 'Penser au jeton de session après un ajout de groupe'],
            contentMd: `## Pourquoi

Le cas le plus fréquent : l’utilisateur vient d’être ajouté au bon groupe, et l’accès est toujours refusé.

## Comment

1. Propriétés du dossier, **Sécurité**, **Avancé**, **Accès effectif** : choisir l’utilisateur, lire le résultat.
2. Si l’accès effectif est bon : l’utilisateur a sans doute gardé son ancien **jeton de session**. Les groupes sont lus à l’ouverture de session.

\`\`\`
whoami /groups        (sur le poste de l’utilisateur)
klist purge           (renouvelle les tickets Kerberos ; une fermeture de session reste plus sûre)
\`\`\`

3. Si l’accès effectif est mauvais : chercher un **refus explicite** (« Refuser » l’emporte sur « Autoriser ») ou un héritage coupé.

## Quand

Pour tout « accès refusé » sur un partage, avant de toucher aux droits.

## Risques

Ajouter l’utilisateur en direct sur le dossier « pour débloquer » contourne les groupes et laisse un droit que personne ne retirera.

## Alternatives

\`Get-Acl D:\\Partages\\Compta | Format-List\` liste toutes les entrées, utile pour comparer deux dossiers.`,
          },
        ],
      },
      {
        title: 'Protéger',
        lessons: [
          {
            slug: 'cliches-instantanes', title: 'Clichés instantanés : la restauration par l’utilisateur', type: 'interactive', estMinutes: 15, skills: ['windows.backup', 'windows.shares'],
            objectives: ['Activer les clichés instantanés d’un volume', 'Expliquer pourquoi ce n’est pas une sauvegarde'],
            contentMd: `## Pourquoi

La plupart des demandes de restauration portent sur un fichier écrasé ou supprimé la veille. Les clichés instantanés (VSS) permettent à l’utilisateur de le récupérer seul, par « Versions précédentes ».

## Comment

Propriétés du volume, onglet **Clichés instantanés**, activer, régler la planification (par exemple 7 h et 12 h) et réserver l’espace (10 % du volume pour commencer).

\`\`\`
vssadmin list shadows /for=D:
vssadmin list shadowstorage
\`\`\`

## Quand

Sur tous les volumes de partages utilisateurs.

## Risques

Les clichés sont sur **le même disque** : une panne du disque, un rançongiciel ou un administrateur malveillant les efface avec les données. Ce n’est **pas** une sauvegarde.

## Alternatives

Des sauvegardes hors du serveur, dont une copie hors ligne ou immuable, restent indispensables en plus.`,
          },
          {
            slug: 'tester-la-restauration', title: 'Une sauvegarde qui n’a jamais été restaurée n’existe pas', type: 'case_study', estMinutes: 25, skills: ['windows.backup', 'windows.ad'],
            objectives: ['Appliquer la règle 3-2-1', 'Planifier un test de restauration, y compris d’un contrôleur de domaine'],
            contentMd: `## Pourquoi

Une sauvegarde « réussie » chaque nuit peut être inutilisable : mauvais périmètre, chiffrement sans la clé, support illisible. On ne le découvre qu’en restaurant.

## Comment

Règle **3-2-1** : trois copies, sur deux supports différents, dont une hors site ; on ajoute aujourd’hui une copie **hors ligne ou immuable** contre les rançongiciels.

Test trimestriel, noté dans un registre :

1. Restaurer un dossier sur un autre emplacement et comparer.
2. Restaurer un serveur entier dans un réseau isolé, mesurer la durée.
3. Pour un contrôleur de domaine : sauvegarde **état du système** (\`wbadmin start systemstatebackup\`), restauration non autoritaire dans un réseau isolé.

## Quand

Après chaque changement de l’outil de sauvegarde, et au moins une fois par trimestre.

## Risques

Restaurer un contrôleur dans le réseau de production depuis une vieille image provoque une restauration de numéros de séquence (USN rollback) : toujours en réseau isolé.

## Alternatives

Un outil de sauvegarde qui vérifie automatiquement le démarrage des machines restaurées réduit le travail, sans remplacer un vrai test documenté.`,
          },
        ],
      },
    ],
  },
];
