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

Depuis la 1.3.1 :

- la fenêtre garde la forme 16:9 des cartes (`setAspectRatio`) : la carte entière la remplit, ni rognée ni aplatie ;
- agrandir (bouton, double-clic sur la barre, Windows + ↑) passe en plein écran : un écran agrandi garde la barre des tâches
  et ne serait plus en 16:9 ; le bouton ⛶ du jeu, F11 ou le bouton « quitter le plein écran » en ressortent ;
- les boutons de Windows (réduire, agrandir, fermer) sont sur fond transparent : la barre du haut du jeu passe par-dessus la carte.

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
