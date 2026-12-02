# Burning Legacy

Animation de soirée pour célébrer la fin du Legacy. Application front autonome,
sans dépendance, sans collecte de données et sans connexion à une infrastructure réelle.

## Démonstration

![Démonstration de la séquence Burning Legacy](./docs/extinction-legacy.gif)

## Lancement

Ouvrir [index.html](./index.html) dans un navigateur moderne, ou servir ce dossier
avec un serveur HTTP statique. Aucune installation ni compilation nécessaire.

1. Activer le plein écran avec le bouton en haut à droite (si le navigateur le permet).
2. Régler le volume de l’ordinateur, puis cliquer sur **SHUTDOWN LEGACY**
   ou appuyer sur **Entrée** depuis l’écran d’accueil.
3. L’alarme et le message **WARNING** durent 5 secondes, avec un compte à rebours
   de cinéma en arrière-plan (de 5 à 1, mire et balayage circulaire).
4. Les sept étapes s’exécutent successivement (environ 31 secondes), chacune avec
   une barre pleine largeur et une confirmation verte à 100 %.
   La dernière, **Vérification du bon fonctionnement de la prod**, est affichée
   en plus grand : sa barre se fige à 50 % et un overlay plein écran **Error PROD**
   apparaît pendant 5 secondes. Il disparaît ensuite et la progression reprend.
5. **LEGACY DOWN** s’accompagne de flammes et d’explosions pendant 10 secondes.
6. La page blanche révèle : **Le Legacy est Mort ! Vive Asteria le nouveau Legacy !**.

Le bouton **SON** coupe ou réactive l’audio synthétisé par le navigateur.
Le bouton **On la refait ?** remet la séquence à zéro.

Attention : alarme sonore et effets lumineux. La préférence système de réduction
des animations désactive le clignotement, le balayage et les particules, sans changer les durées.

## Image Docker et déploiement Azure Container Apps

L'image Nginx sert les fichiers statiques sur le port 8080 :

```sh
docker build -t burning-legacy .
docker run --rm -p 8080:8080 burning-legacy
```

Ouvrir ensuite <http://localhost:8080>.

Le workflow [Build and Publish Docker Image](.github/workflows/docker-image.yml)
construit l'image pour les pull requests sans la publier. Sur `main`, les tags
`v*` et les exécutions manuelles, il la publie dans GHCR sous
`ghcr.io/<propriétaire>/<dépôt>`, avec notamment un tag `sha-<7 caractères>`.

Le workflow [Deploy to GLAUDE](.github/workflows/deploy-aca.yml) se lance
manuellement avec un tag d'image existant (`latest` par défaut) et une cible :
`recette` ou `production`. Pour `latest`, il recherche le tag `sha-<7 caractères>`
de la même version dans GHCR et déploie ce tag à la place. Le déploiement échoue
si aucun tag correspondant n'existe. En recette, l'application Azure s'appelle
`burning-legacy-re7` et, en production, `burning-legacy`.

Le groupe de ressources `rg-glaude-xp-maifinno` et l'environnement Container
Apps `aca-glaude-xp-maifinno` doivent déjà exister. Configurer les environnements
GitHub `recette` et `production`, ainsi que les secrets suivants dans le dépôt
ou dans chacun de ces environnements :

- `GLAUDE_CLUSTER_UAI_LOGIN_CLIENT_ID`, `GLAUDE_CLUSTER_UAI_LOGIN_TENANT_ID`
  et `GLAUDE_CLUSTER_UAI_LOGIN_SUBSCRIPTION_ID` : identité Azure autorisée à
  créer ou mettre à jour l'application, avec une fédération OIDC GitHub pour
  chaque environnement.
- `GHCR_USERNAME` et `GHCR_TOKEN` : identifiant GitHub et jeton autorisé à lire
  le package GHCR, notamment un jeton classique avec `read:packages` pour une
  image privée. Ces secrets doivent être disponibles pour chaque environnement
  cible, y compris `production` ; un secret d'environnement prend priorité sur
  un secret de dépôt portant le même nom.

L'accès externe dépend aussi de la configuration réseau de l'environnement
Container Apps. Aucune base de données ni variable applicative n'est nécessaire.
