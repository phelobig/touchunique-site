# Coffre numérique — paquets chiffrés

Le site public est une arborescence **plate** (tous les fichiers à la racine du
dépôt `phelobig/touchunique-site`). Les paquets chiffrés générés par l’espace
studio (rubrique **Boutique → Coffre numérique**) doivent donc être déposés
**à la racine**, sous le nom `<RÉFÉRENCE>.json` (ex. `TUV-260528-A7K2.json`).

## Règles

- Un fichier `.json` par produit : référence, nom, nom du fichier d’origine,
  type MIME, sel, vecteur d’initialisation et données chiffrées
  (AES-GCM 256, PBKDF2 150 000 tours, SHA-256).
- **Aucun mot de passe n’est stocké dans le fichier public.** Le code est
  transmis au client par WhatsApp après validation réelle du paiement dans
  l’espace studio.
- Après chaque vente validée, le studio télécharge automatiquement le nouveau
  paquet : remplacez l’ancien `.json` par le nouveau **sous la même référence**.
  Le code du client précédent devient invalide, le nouveau code prend effet.
- La copie en clair du fichier reste **uniquement dans le navigateur du studio**
  (localStorage), car elle sert à rechiffrer à chaque vente. Elle n’est jamais
  publiée : le `.json` distribué ne contient que des données chiffrées.

## Publication

Déposez le `.json` à la racine du dépôt via l’interface web GitHub
(`Add file → Upload files`), puis `Commit changes`. Le client ouvre
`boutique.html#coffre`, saisit la référence et le code, et son fichier est
déchiffré puis téléchargé directement dans son navigateur.

## Limites

- 4 Mo maximum par fichier source (stockage local du navigateur studio).
- 60 produits maximum dans le coffre.
- Aucun paiement en ligne : la validation est manuelle et réelle, côté studio.
