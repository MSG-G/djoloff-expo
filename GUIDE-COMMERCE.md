# Djoloff Relax · Guide de l’équipe

## Sauvegardes

Dans Réglages, consultez la date de la dernière copie vérifiée et le dossier utilisé. Le serveur initialise la sauvegarde au premier accès à la base. Il contrôle ensuite chaque heure si une nouvelle copie est nécessaire. Le bouton Sauvegarder maintenant permet de faire une copie avant une opération importante.

Le dossier sauvegardes se trouve à côté de la base expo.sqlite, par défaut dans %LOCALAPPDATA%\DjoloffExpo. Chaque copie contient les données SQLite, y compris les visiteurs, les comptes en base, les produits et leurs photos, les commandes et les factures. Les identifiants locaux, les secrets de messagerie et les inscriptions en attente sur un téléphone sont exclus. Les copies ne sont pas chiffrées par l’application. Réservez leur accès aux administrateurs et conservez une copie sur un support chiffré distinct. Les fiches effacées peuvent subsister dans les anciennes copies pendant 30 jours.

### Restaurer sans écraser la base

1. Arrêter le serveur avant de basculer vers une base restaurée. Conserver le dossier d’origine entier.
2. Depuis le projet, exécuter `node scripts/restaurer.mjs "chemin-de-la-copie.sqlite" "nouveau-dossier"` avec le chemin réel de la copie et un dossier inexistant. Le script vérifie l’intégrité et le nombre de fiches.
3. Vérifier les données dans ce nouveau dossier avant de définir EXPO_DATA_DIR pour le serveur. Reconfigurer les accès locaux et les secrets séparément si nécessaire. Une ancienne copie peut rétablir d’anciens droits et perdre les opérations récentes. Vérifier les accès, la dernière référence de facture et les relances avant toute reprise.

## Du devis à la facture

1. Dans Catalogue, un administrateur ajoute chaque produit, sa catégorie, son prix en FCFA et éventuellement une photo. Décocher Disponible dans les devis permet d’archiver le produit.
2. Dans Suivi commercial, créer un devis PDF, choisir les articles dans Catalogue et ajuster les quantités. Fermer l’éditeur après l’enregistrement.
3. Dès que le client accepte, cliquer sur Créer une commande. Cette action compte la vente, conserve le devis et bloque les modifications du montant. Une fiche correspond à une commande. L’annulation est possible avant livraison et facturation.
4. Dans Commandes et factures, vérifier les articles, choisir Créer la facture et renseigner les coordonnées et mentions de l’entreprise. Le montant reprend celui du devis sans calcul de TVA. Faire valider les mentions et le traitement fiscal avant usage officiel. L’émission est définitive. Télécharger de nouveau le PDF avec son numéro FAC sans créer de doublon.
5. Confirmer la livraison et le règlement intégral uniquement après leur réalisation. Le bouton Marquer payée enregistre un état interne et ne déclenche aucun prélèvement.

## Équipe et relances

Dans Activité de l’équipe, choisir la période et le critère du classement. Les ventes sont comptées à la confirmation de la commande, indépendamment du paiement.

Le filtre des relances dues reste utilisable sans Meta. Pour l’envoi automatique, configurer le jeton, la version de l’API et WHATSAPP_FOLLOW_TEMPLATE côté serveur avec un modèle Meta approuvé comportant un seul paramètre pour le prénom. Renseigner le numéro émetteur et la langue dans Réglages, hors mode test. Dans la fiche, choisir la date et cocher la demande explicite du client. Le serveur tente un envoi par minute entre 9 h et 18 h à Dakar le jour prévu, au maximum une fois par numéro par jour. Les dossiers vendus ou perdus sont exclus. Les échecs ou dates manquées demandent un contrôle manuel.

## Téléphone

Ouvrir la page /equipe dans le navigateur et utiliser Ajouter à l’écran d’accueil si disponible. L’installation complète dépend du navigateur et d’une origine sécurisée. La connexion au serveur reste nécessaire.
