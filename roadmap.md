# Djoloff Expo

## Fonctionnalités disponibles
- [x] Formulaire, accueil, tableau de bord et QR code
- [x] Base SQLite partagée entre les navigateurs qui utilisent le même serveur
- [x] Connexion et déconnexion de l’équipe
- [x] Reprise des inscriptions hors ligne et actualisation toutes les cinq secondes
- [x] Export Excel des résultats filtrés
- [x] Intégration WhatsApp Cloud API et mode test

## Avant le salon
- [ ] Héberger une instance Node avec disque persistant, sauvegardes, HTTPS et limitation des requêtes publiques.
- [ ] Vérifier le QR code sur le domaine définitif avec deux appareils.
- [ ] Configurer le modèle approuvé et vérifier la réception avec un numéro consentant.
- [ ] Examiner séparément les anciennes fiches locales à conserver.

## Exploitation

Utiliser Node 22.22 ou une version récente avec node:sqlite. Installer les dépendances avec bun install --frozen-lockfile ou npm install. Lancer npm run dev en développement. Pour la production, exécuter npm run build puis npm start. Le déploiement cible Node avec un disque persistant. Les Workers Cloudflare sans disque ne conviennent pas à cette version.

Sous Windows, le compte local initial se consulte avec npm run acces depuis la session Windows de création. La commande affiche le mot de passe dans le terminal. Le fichier acces-windows.xml est chiffré pour cette session Windows. Ne jamais le publier. Sur une nouvelle installation, lancer npm run equipe -- adresse@exemple.sn pour générer un mot de passe et le conserver dans un gestionnaire. Pour le remplacer, ajouter --reset puis redémarrer le serveur pour fermer les sessions. Après remplacement, le fichier Windows initial devient obsolète. Les variables serveur TEAM_EMAIL et TEAM_PASSWORD (14 caractères minimum) remplacent le compte local si elles sont définies.

Les données sont dans EXPO_DATA_DIR ou, par défaut, %LOCALAPPDATA%/DjoloffExpo sous Windows et ~/.local/share/DjoloffExpo sous Linux. Restreindre les accès à ce dossier et sauvegarder SQLite avec ses journaux. Définir EXPO_SECURE=1 derrière un proxy HTTPS. Les sessions durent huit heures et expirent au redémarrage. Garder une seule instance. Les anciens enregistrements djoloff-expo:v1 restent dans chaque navigateur. Une saisie hors ligne exige que le formulaire soit déjà chargé. Garder la page ouverte jusqu’à confirmation.

Pour WhatsApp, configurer côté serveur WHATSAPP_TOKEN et WHATSAPP_VERSION au format vXX.X. Dans Réglages, saisir l’identifiant du numéro, la langue, le modèle et le numéro commercial. Le modèle doit prévoir quatre paramètres dans cet ordre (prénom, besoin, référence, numéro commercial). Vérifier le mode test avant toute activation. Seules les nouvelles inscriptions avec accord sont traitées. Les demandes en attente ou en échec ne sont pas renvoyées automatiquement. Le statut Envoyé indique une acceptation par Meta. Pour faire remonter la livraison, renseigner WHATSAPP_APP_SECRET et WHATSAPP_VERIFY_TOKEN sur le serveur puis abonner le compte WhatsApp Business aux événements messages avec la route publique HTTPS /api/expo/whatsapp. Les notifications signées sont associées au dernier identifiant de message Meta de la fiche. Les administrateurs peuvent relancer manuellement un envoi réel en attente ou en échec après vérification.

## Inscription par e-mail

Pour Gmail, configurer GMAIL_APP_PASSWORD et EXPO_MAIL_FROM sur le serveur. Pour utiliser Resend à la place, configurer RESEND_API_KEY et EXPO_MAIL_FROM dans les variables privées du processus Node puis redémarrer le serveur. Utiliser une adresse expéditrice autorisée par Resend. Ne pas utiliser le préfixe VITE_ pour ces variables. Sans configuration, la connexion administrateur par mot de passe reste disponible.

Depuis /connexion, ouvrir une session administrateur puis Utilisateurs. Autoriser chaque adresse individuellement. Le membre ouvre Inscription, indique son prénom et son adresse puis demande un code. Le code expire après dix minutes, cinq essais ou un redémarrage. Le premier accès déclenche un e-mail de bienvenue. Les connexions suivantes utilisent un nouveau code via Connexion. Retirer l’accès supprime le compte et invalide ses sessions. Tous les membres du profil Équipe peuvent enregistrer les visiteurs, modifier et exporter les fiches et suivre les devis et les ventes. Chaque personne dispose de ses propres indicateurs dans Mon activité. Les administrateurs gèrent aussi la suppression, les accès et les réglages. Le compte principal est protégé contre le retrait ou le changement de rôle.

### Configuration locale Windows avec Gmail

Après compilation, lancer npm run start:mail. L’adresse est lue depuis gmail-sender.txt dans le dossier de données ou demandée au premier démarrage. Activer la validation en deux étapes sur Google puis générer un mot de passe d’application sur https://myaccount.google.com/apppasswords. Le saisir uniquement dans le terminal. La commande vérifie la connexion SMTP puis enregistre la configuration chiffrée dans gmail-windows.xml pour cet utilisateur Windows. Utiliser npm run mail pour renouveler le mot de passe. Relancer npm run start:mail à chaque démarrage. Sous Windows, npm run dev et npm start utilisent aussi le coffre Gmail local à chaque envoi sans configuration explicite.


## Gestion du salon

Sur le tableau de bord, sélectionner un jour ou une étape pour filtrer les fiches. Les indicateurs de ventes cumulent les montants des ventes conclues. Le graphique indique les inscriptions sur 7, 14 ou 30 jours. Les relances dues excluent les ventes et les dossiers sans suite.

Dans Visiteurs ou Suivi commercial, ouvrir une fiche pour saisir le responsable, la prochaine relance, les notes internes et le montant du devis ou de la vente. Le passage au statut Devis envoyé sert au suivi et ne transmet aucun document au client. Les exports Excel reprennent les résultats filtrés et les notes internes. Le changement de numéro retire le consentement WhatsApp. La suppression vide la fiche et réserve son identifiant pour éviter une réinscription par synchronisation.

## Déploiement et envoi manuel

Construire le Dockerfile à la racine avec un moteur Docker Linux. Utiliser une seule instance, un volume persistant monté sur /data et un domaine public HTTPS relié au port 3000. Le processus utilise le compte node (UID 1000), qui doit pouvoir écrire sur le volume. Le conteneur active les cookies sécurisés. Fournir TEAM_EMAIL et TEAM_PASSWORD via le gestionnaire de secrets du serveur, ainsi que EXPO_MAIL_FROM et GMAIL_APP_PASSWORD pour Gmail. La base de données, les comptes et les secrets du poste Windows ne sont pas copiés dans l’image. Avant ouverture au public, transférer si nécessaire une sauvegarde SQLite cohérente sur le volume, contrôler les accès et tester le QR code avec le domaine définitif.

Dans WhatsApp ou Visiteurs, le bouton Envoyer sur WhatsApp ouvre la conversation avec le numéro et le texte préremplis. Vérifier le destinataire avant de confirmer dans WhatsApp. Aucun envoi n’est déclenché par simple ouverture et le statut automatique reste inchangé. En mode test, la conversation manuelle reste réelle.

## Devis PDF

Dans Suivi commercial, utiliser Créer un devis PDF sur une fiche synchronisée. Renseigner les articles, les quantités et les prix unitaires en FCFA puis enregistrer. Le document reste disponible depuis Devis PDF. Toute révision remplace la version enregistrée, conserver les PDF téléchargés pour archiver les versions précédentes. Le statut Devis créé devient Devis envoyé manuellement après transmission. Le calcul additionne les montants des lignes sans ajouter de taxe ni de remise.

## Devis WhatsApp

Le partage manuel nécessite une confirmation après envoi. Pour activer l’envoi direct, configurer WHATSAPP_TOKEN, WHATSAPP_VERSION et WHATSAPP_QUOTE_TEMPLATE côté serveur. Utiliser un modèle approuvé avec en-tête DOCUMENT et trois paramètres dans le corps (prénom, référence, montant sans unité). Dans Réglages, renseigner l’identifiant du numéro et la langue du modèle puis désactiver le mode test. L’acceptation par Meta ne garantit pas la livraison.
