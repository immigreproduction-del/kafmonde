# Kafmonde pour Windows

Le Kafmonde dans sa propre fenêtre. L'appli ouvre le jeu en ligne (https://immigreprod.pages.dev/monde/) :
**une mise à jour du jeu ne demande pas de nouvel installeur**, les joueurs cliquent sur ⟳ (ou F5).

Ce que fait l'appli :

- sa page de connexion (se konnecter ou créer un kompte, le même que sur le site), gardée d'une fois sur l'autre ;
- une page « hors ligne » qui réessaie toute seule quand il n'y a pas d'internet ;
- F5 ou Ctrl+R recharger, F11 plein écran, Ctrl + / Ctrl − / Ctrl 0 le zoom, F12 les outils de développement ;
- la taille, la place et le zoom de la fenêtre sont gardés ; une seule fenêtre à la fois ;
- la musique démarre sans clic ; les liens vers le reste du site s'ouvrent dans le navigateur ;
- copier-coller au clic droit dans le tchat ;
- l'appli se met à jour toute seule quand une nouvelle version est publiée (voir plus bas).

## Version 2.0.0

Dans Réglages, ouvrir Mini-Kafmonde ou utiliser Ctrl+Maj+M (⌘⇧M sur Mac). La poignée déplace la petite fenêtre. Un double-clic dans la carte revient au jeu. L’opacité et la taille de la miniature sont mémorisées. L’icône dans la zone de notification ou la barre des menus donne accès au personnage, aux amis, aux messages et au mode Ne pas déranger. L’ouverture sur le bureau au démarrage est facultative et réservée à l’application installée.

Déposer doucement le personnage près du bord supérieur de la fenêtre active pour l’y asseoir. L’utilitaire de placement ne renvoie que trois coordonnées. Il se compile avec le Framework .NET de Windows ou les outils Xcode sur macOS avant la création du paquet. Pour les essais en développement, lancer `node build-edge.cjs` une fois. Le parapluie suit les averses d’Armadillo. Cliquer sur la lettre puis sur Répondre pour écrire directement depuis le bureau. Les cadeaux restent à confirmer dans le jeu.

Le menu Application et dépannage vérifie les mises à jour, propose un export JSON sans messages ni identifiants et peut vider le cache HTTP après confirmation. La fenêtre reprend après un plantage du rendu. Au troisième arrêt en une minute, elle propose le dépannage.

## Version 1.8.0

L’ouverture utilise les réponses IPv4 encore valables du lancement précédent. Le premier lancement utilise la résolution système. Le cache des cartes utilise la liste produite par `node scripts/monde-medias.mjs` dans le dépôt du site. Régénérer cette liste quand les médias changent.

Quand la fenêtre passe derrière, le jeu vise au maximum 24 images/s. Le réglage automatique dans Fluidité limite le jeu à 30 images/s sur batterie et adapte les effets en cas de ralentissement. Les jauges indiquent la cadence, le ping, la mémoire des processus et la fréquence de l’écran.

Chaque publication Mac conserve le DMG universel et ajoute deux téléchargements allégés, arm64 et x64. La vérification lance le DMG universel sur le Mac du workflow et contrôle la signature et l’architecture des deux autres.

## Version 1.7.0

Avec plusieurs moniteurs, le bouton « Écran suivant » des réglages de fluidité permet de passer d’un écran à l’autre en mode fenêtré. Les dimensions sont indiquées en points logiques. La fréquence affichée suit le déplacement de la fenêtre.

Au démarrage, au réveil ou après le débranchement d’un écran, le lanceur replace le jeu dans la zone disponible en conservant le format 16/9 et le minimum de 960 × 540. Le personnage du bureau suit le nouvel écran. Le jeu reste compatible avec les versions précédentes du lanceur.

Les contrôles de placement se lancent avec `node --test placement.test.cjs`.

Depuis la 1.1.0 :

- une fenêtre sans cadre : la barre du jeu sert de barre de titre (on la glisse pour déplacer la fenêtre), les boutons Windows restent à droite ;
- notifications Windows quand la fenêtre est en arrière-plan (chuchotement, demande d'ami) ; un clic ramène sur le jeu ;
- une pastille rouge sur l'icône de la barre des tâches, et l'icône qui clignote, tant qu'il y a des messages non lus ;
- un pont `window.kafmondeApp` (preload.js) que le jeu utilise : état de la fenêtre, plein écran, notifications, pastille.

Depuis la 1.2.0 :

- la fluidité au-delà de l'écran : choisir 144 images par seconde dans les réglages du jeu sur un écran plus lent lève
  la limite de Chromium (`disable-frame-rate-limit`, `disable-gpu-vsync`) au prochain lancement ; le jeu propose de
  redémarrer, le choix est gardé dans `reglages.json` (dossier de l'appli) et le jeu plafonne lui-même à 144 ;
- l'état de la fenêtre donne aussi la fréquence de l'écran (`displayHz`) et si la limite est levée.

Depuis la 1.3.0 :

- du 1er décembre au 6 janvier, la fenêtre, la barre des tâches et les notifications prennent l'icône avec un bonnet
  de Noël (`build/icon-noel.png`) ; le reste de l'année, l'icône normale. Le raccourci du Bureau garde l'icône de l'exe.

Depuis la 1.3.1 (et 1.3.2) :

- la fenêtre garde la forme 16:9 des cartes (`setAspectRatio`) : la carte entière la remplit, ni rognée ni aplatie ;
- agrandie, elle garde la barre des tâches : ce n'est plus tout à fait du 16:9, la carte reste entière et nette au milieu
  et le jeu prolonge ses bords, floutés, dans les quelques pixels qui restent sur les côtés (1.3.2) ;
- les boutons de Windows (réduire, agrandir, fermer) sont sur fond transparent : la barre du haut du jeu passe par-dessus la carte.

Depuis la 1.4.0 :

- appli réduite, le perso du joueur se promène sur la barre des tâches : une fenêtre transparente toujours devant, posée
  juste au-dessus de la barre, qui charge `/monde/bureau.html` (servie par le site, comme le jeu ; la souris la traverse
  sauf sur le perso). Il porte le compte des messages au-dessus de la tête. Clic : retour au jeu ; clic droit : il se
  range. Réglage `pet` dans `reglages.json`, depuis les réglages du jeu (`kafmondeApp.pet`) ;
- les images et les sons du site restent plus longtemps dans le cache (une semaine pour un fichier `?v=…`, puis vérifiés
  en fond), avec 1 Go de place : le jeu y télécharge une fois, en fond, les décors de toutes les cartes (`appli.js`).

Depuis la 1.4.1 : la fenêtre du perso couvre tout l'écran sans la barre des tâches (transparente, la souris la traverse
sauf sur lui) : on peut l'attraper, le lancer partout, il rebondit sur les bords. Double clic : retour au jeu.
Depuis la 1.4.2 : l'appli suit elle-même le curseur (`screen.getCursorScreenPoint`, 30 fois par seconde) et ne prend
la souris que sur le perso (sa place lui est dite par la page, `kafmonde:pet-box`) ; `setIgnoreMouseEvents` avec
`forward` ne transmettait pas les mouvements sur tous les PC (on ne pouvait pas l'attraper).

Depuis la 1.5.0 : une version **Mac** (`Kafmonde-Mac.dmg`, Intel et Apple Silicon), fabriquée par GitHub Actions
(`.github/workflows/mac.yml`) sur un Mac de GitHub et déposée dans la même Release. Une Release créée avec `gh` ne le
déclenche pas toute seule : après `gh release create vX.Y.Z …`, lancer
`gh workflow run mac.yml --repo immigreproduction-del/kafmonde -f tag=vX.Y.Z` (ou onglet Actions > « Appli Mac » > Run workflow). Sur Mac : les boutons ronds
à gauche (le jeu décale sa barre, `kafapp-mac`), un vrai menu (Cmd+Q, Cmd+C…), la pastille des messages sur l'icône du
Dock. Elle n'est pas signée par Apple (signature ad hoc) : à la première ouverture, Réglages système > Confidentialité et
sécurité > « Ouvrir quand même » ; et elle ne se remplace pas toute seule : elle lit la version de la dernière Release et
propose de télécharger la nouvelle.

Depuis la 1.6.0 : un relais générique entre le jeu et le perso du bureau (`kafmonde:pet-event` du jeu vers le perso,
`kafmonde:pet-ask` du perso vers le jeu ; `data.open` ramène d'abord le jeu). Le perso v3 (ami qui arrive, lettres,
nuit, nourriture) vit sur le site ; de nouvelles idées n'ont plus besoin d'un nouvel exe.

Publier sans lien mort pour Mac : `gh release create vX.Y.Z … --draft` (après avoir poussé le tag), lancer
`gh workflow run mac.yml -f tag=vX.Y.Z` et attendre la fin du contrôle Mac. Ce contrôle monte le DMG,
vérifie la signature, les deux architectures et la version, puis démarre l’appli et interroge sa fenêtre depuis
une page de test locale. Une fois le DMG déposé, publier avec `gh release edit vX.Y.Z --draft=false`.

Pour tester un Electron brut à côté de l'appli installée, ne pas lui laisser l'AppUserModelId `fr.immigreprod.kafmonde` :
Windows regrouperait sa fenêtre avec l'appli dans la barre des tâches, avec le logo d'Electron.

L'interface propre à l'appli (HUD, palette Ctrl K, roue des expressions, panneaux…) est servie par le site
(`public/monde/appli.css` et `appli.js`, activés quand l'agent contient « kafmonde/ ») : la changer ne demande pas de nouvel installeur.

## Essayer

```
npm install
node node_modules/electron/install.js
npm start
```

npm bloque le script d'installation d'Electron : la deuxième ligne télécharge le moteur Electron.
`npm run local` ouvre l'appli sur le banc de test local (http://127.0.0.1:8788/monde/?as=zorglub).

## Fabriquer l'installeur

```
npm run installeur
```

Résultat dans `dist/` : `Kafmonde-Setup.exe` (le fichier à partager), `latest.yml` et `Kafmonde-Setup.exe.blockmap`.
L'installeur s'installe en un clic, sans droits administrateur, crée les raccourcis Bureau et menu Démarrer,
et se désinstalle depuis Paramètres > Applications. Il n'est pas signé : Windows affiche « Windows a protégé
votre ordinateur », il faut cliquer sur « Informations complémentaires » puis « Exécuter quand même ».

## Où la télécharger

https://github.com/immigreproduction-del/kafmonde/releases/latest/download/Kafmonde-Setup.exe

(le dépôt GitHub public `immigreproduction-del/kafmonde`, qui garde aussi ce dossier).

## Publier une nouvelle version de l'appli

Seulement si ce dossier change (main.js, preload.js, les pages, l'icône) :

1. monter `version` dans `package.json` (1.0.0 → 1.0.1) ;
2. `npm run installeur` ;
3. pousser ce dossier, puis créer la Release avec les trois fichiers de `dist/` :

```
gh release create v1.0.1 dist/Kafmonde-Setup.exe dist/Kafmonde-Setup.exe.blockmap dist/latest.yml --title "Kafmonde 1.0.1" --notes "Ce qui change."
```

Les applis installées regardent la dernière Release au lancement puis toutes les 6 heures, téléchargent la nouvelle
version et proposent de redémarrer (sinon elle s'installe à la fermeture). L'installeur fait environ 100 Mo :
trop gros pour Cloudflare Pages (25 Mo par fichier), d'où GitHub.
