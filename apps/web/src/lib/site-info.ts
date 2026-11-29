/**
 * Coordonnées de l'éditeur, lues sur le serveur à chaque requête (pas au build) : on les renseigne au
 * déploiement, sans reconstruire l'image (docs/08 et README, « Réglages à fournir »). Tant qu'elles
 * manquent, les pages affichent un texte à compléter. Ne pas importer depuis un composant client.
 */
const read = (name: 'LEGAL_NAME' | 'PRIVACY_CONTACT' | 'SALES_CONTACT') => process.env[name]?.trim() || null;

/** Raison sociale et adresse de l'éditeur (politique de confidentialité). */
export const legalName = () => read('LEGAL_NAME');
/** Adresse de contact pour les questions sur les données personnelles. */
export const privacyContact = () => read('PRIVACY_CONTACT');
/** Adresse e-mail du contact commercial (devis, grands comptes, bon de commande). */
export const salesContact = () => read('SALES_CONTACT');
