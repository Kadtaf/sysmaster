import { HELP } from '../../labs/domain/shell';

/**
 * Ce que le générateur de labs doit savoir du simulateur : les commandes réellement interprétées et
 * les vérifications disponibles. Tiré du code (aide du shell) et tenu ici à côté des règles de
 * publication : une nouvelle vérification s'ajoute ici en même temps que dans le domaine.
 */
const CHECKS = `Vérifications (champ « check » de chaque élément de validators_json) :
- {"kind":"service_active","service":"nginx"} : le service est démarré ("expected":false : arrêté).
- {"kind":"service_enabled","service":"nginx","expected":true} : activé (ou non) au démarrage.
- {"kind":"disk_usage_below","mount":"/","percent":90} : occupation du montage sous le seuil.
- {"kind":"path_exists","path":"/chemin","expected":false} : fichier ou répertoire présent (ou absent).
- {"kind":"file_has_line","path":"/etc/fichier","line":"texte exact","expected":true} : ligne active (non commentée) présente ou absente.
- {"kind":"host_reachable","target":"nom-ou-ip"} et {"kind":"name_resolves","name":"nom"}, {"kind":"reachable_after_reboot","target":"nom-ou-ip"} (routes relues dans /etc/network/interfaces) : exigent « network » dans la machine.
- {"kind":"container_running","name":"projet-app-1","expected":true}, {"kind":"container_autostart","name":"…","expected":false} : exigent « docker ».
- {"kind":"http_ok","url":"http://localhost:8080","contains":"texte"} : l'URL répond en 2xx (port publié par un conteneur, ou hôte du réseau simulé).
- {"kind":"file_mode_at_most","path":"/chemin","mode":"640"} : les droits n'accordent rien de plus que ce mode.
- {"kind":"file_readable_by","path":"/chemin","user":"www-data","expected":true} : lisible (ou non) par ce compte (propriétaire, groupe, /etc/group).
- {"kind":"firewall_allows","from":"203.0.113.45","port":22,"expected":false} : le pare-feu laisse passer (ou bloque) ; exige « firewall ».
- {"kind":"unit_setting","service":"api","key":"MemoryMax","min":"900M","max":"1536M"} (ou "oneOf":["on-failure","always"]) : réglage [Service], surcharges comprises, chargé et écrit ; exige l'unité dans /lib/systemd/system/api.service.
- {"kind":"ssh_login","user":"claire","method":"publickey","expected":true} : connexion SSH possible (ou non) ; method password, publickey ou any ; exige /etc/ssh/sshd_config et /etc/passwd.
- {"kind":"vg_free_at_least","vg":"vg_data","gib":10} et {"kind":"device_has_signature","device":"/dev/sdc","signature":"ext4"} : exigent « storage ».

Causes génériques d'échec au démarrage d'un service (aucun code à écrire) : un autre service actif écoute déjà
l'un de ses « ports » ; le montage qui porte son fichier « writes » a moins de 50 Mo libres ; un de ses
« needsFiles » est absent, ou illisible pour son compte « user » ; les limites MemoryMax ou LimitNOFILE de son unité sont sous ses « needs » (memoryMb, openFiles).
Fichiers : « mode » (octal, ex. "640", 644 par défaut), « owner », « group ». Un fichier sans « content » est
affiché comme des données binaires : donnez un contenu à tout ce que l'apprenant doit lire.`;

export function labReference(): string {
  return `${HELP}\n\n${CHECKS}`;
}
