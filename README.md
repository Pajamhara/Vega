# ✦ Vega

Ta **bibliothèque personnelle de tablatures** : chaque morceau avec ses accords, ses paroles et son fichier audio, pour jouer de la guitare sur les sons que tu aimes. Tout reste **en local** sur ton PC.

Même famille visuelle que Constellation, Astra, Atlas, Zenith et Orion (fond très sombre teinté, une seule couleur d'accent), déclinée en **vert citron**. Le logo est la constellation de la Lyre, avec l'étoile Vega en son sommet.

## Fonctionnalités (v1)

- **Recherche de morceaux** : titre, artiste, album, année, pochette et **extrait de 30 secondes**, via le catalogue iTunes. La pochette est téléchargée et conservée en local.
- **Tablatures dans le style Ultimate Guitar** : accords en couleur au-dessus des paroles, sections (`[Couplet]`, `[Refrain]`…), tablatures de notes. Passe la souris sur un accord pour voir son **diagramme**.
- **Import facile** : colle un texte, importe un fichier (`.txt`, `.cho`, `.chordpro`…) ou récupère les paroles d'un morceau pour y placer les accords. Les formats **Ultimate Guitar** (balises `[ch]…[/ch]`) et **ChordPro** (`[Am]Je marche`) sont convertis automatiquement.
- **Transposition** de −11 à +11 demi-tons (mémorisée par morceau), **capo** réglable (les accords s'adaptent), taille du texte, panneau des **accords du morceau** avec leurs diagrammes.
- **Lecteur audio intégré** pour tes fichiers (mp3, m4a, flac, wav, ogg…) : **vitesse de 0,5× à 1,5× sans changer la hauteur du son**, **boucle A–B** pour travailler un passage, volume, barre d'espace pour lecture / pause. Le lecteur reste actif quand tu changes de page.
- **Défilement automatique** de la tablature à la vitesse de ton choix, ou en **suivant la musique** : la page avance au rythme du morceau en cours de lecture (si tu déplaces la page à la main, le suivi se désactive). **Métronome** réglé sur le tempo du morceau.
- **Playlists** : range tes morceaux (« À apprendre », « Soirée feu de camp »…), réordonne-les avec ↑ ↓, filtre la bibliothèque par playlist et lis une playlist **à la suite** (⏮ ⏭ dans le lecteur ; les morceaux sans audio ni extrait sont sautés).
- **Mode concert** (🎤 sur la fiche d'un morceau, d'une playlist ou d'une setlist) : la tablature en très grand et en plein écran, avec défilement automatique, transposition à la volée, métronome au tempo du morceau et enchaînement des morceaux d'une setlist. Les barres se masquent d'elles-mêmes.
- **Setlists** : la liste ordonnée d'un concert ou d'une répétition. Chaque morceau a sa **note de scène** (« capo 2, intro seul ») et sa **transposition propre à la setlist** ; Vega affiche la **durée totale** et permet de l'**exporter en texte**. Les playlists et les setlists ont chacune leur page.
- **Paroles synchronisées** : « ⏱ Paroles synchronisées » récupère les paroles horodatées (base LRCLIB). Pendant la lecture (audio ou vidéo), la ligne en cours s'illumine ; un clic sur une ligne place la lecture à cet endroit.
- **Mini-lecteur vidéo** : quand tu fais défiler la tablature pendant que la vidéo joue, elle reste visible en petit, en bas à droite (sans être rechargée), avec un bouton pour revenir à elle.
- **Ta musique, automatiquement** : « 🎵 Associer ma musique » analyse le dossier de ton choix et relie chaque morceau à son fichier (titre et artiste retrouvés dans le nom du fichier ou du dossier, accents ignorés).
- **Vidéo YouTube intégrée** : chaque morceau peut avoir sa vidéo, lue **dans Vega** avec le lecteur officiel de YouTube (vitesse de 0,5× à 1,5×, plein écran). La tablature peut **suivre la vidéo** pendant qu'elle joue. Une seule source sonore à la fois : lancer la vidéo met l'audio en pause, et inversement.
- **Trouver la vidéo** : colle son lien YouTube, ou configure une **clé gratuite de l'API YouTube** pour que Vega la cherche tout seul et te propose les résultats. Si le propriétaire d'une vidéo interdit sa lecture hors de YouTube, Vega l'ouvre dans une **fenêtre de l'application** plutôt que dans ton navigateur.
- **Spotify** : bouton qui ouvre la recherche du morceau dans ton navigateur.
- **Bibliothèque** : recherche dans les titres, artistes **et paroles**, étiquettes, favoris, difficulté, tonalité, accordage, notes. Filtres « avec / sans accords », « avec audio ».
- **Export** d'une tablature en texte, **Sauvegarder / Restaurer** (un `.zip` avec la base et les pochettes), icône de notification, mises à jour automatiques via GitHub.

## Ce que Vega ne fait pas (volontairement)

- **Il ne récupère pas automatiquement** les tablatures d'Ultimate Guitar ou d'autres sites : leur contenu est protégé et leurs conditions d'utilisation interdisent l'extraction automatique. Tu retrouves une tablature sur le site de ton choix, tu **copies son texte** et tu le colles dans Vega, qui le met en forme et le garde dans ta bibliothèque.
- **Il ne télécharge pas les morceaux entiers** depuis des services de streaming ou de vidéo : copier de la musique protégée est interdit. Pour écouter en jouant, utilise **tes propres fichiers** (association automatique de ton dossier de musique), l'**extrait de 30 secondes** fourni par le catalogue iTunes, ou la **vidéo YouTube lue dans son lecteur officiel** (elle n'est pas téléchargée, publicités comprises).

Les paroles proviennent de la base communautaire [LRCLIB](https://lrclib.net). Elles restent la propriété de leurs auteurs : usage personnel uniquement.

## Utilisation

1. *Rechercher* : tape un titre, clique sur **＋ Ajouter** (la pochette et les infos sont récupérées).
2. Sur la fiche : **Modifier**, puis colle la tablature (ou importe un fichier, ou cherche les paroles et place les accords au-dessus).
3. Associe ta musique : un fichier par morceau (**Choisir un fichier…**) ou tout ton dossier d'un coup (**🎵 Associer ma musique** dans la Bibliothèque). Le bouton **▶ Écouter** apparaît.
4. Joue : ajuste la **vitesse**, pose une **boucle A–B** sur le passage difficile, lance le **défilement** (ou **🎧 Suivre l'audio**) et le **métronome**.
5. Pas de fichier audio ? Clique sur **▶ Vidéo YouTube** : choisis la vidéo parmi les résultats (avec une clé API) ou colle son lien, puis lance-la dans Vega.
6. Classe tes morceaux dans des **playlists** depuis leur fiche (**🎵 Playlists**) ou depuis la page Playlists.

### Format d'une tablature

```
[Couplet]
Am        F
Je marche seul
  C       G
sur le chemin
```

Les accords sont sur la ligne du dessus, alignés avec les paroles. Les lignes d'accords sont détectées automatiquement (`Am`, `F#m7`, `Bb`, `D/F#`, `Asus4`, `Cmaj7`, `Cadd9`…).

## Installation (développement)

Prérequis : [Node.js 22+](https://nodejs.org).

```bash
npm install
npm start
```

## Données

Stockées dans `%APPDATA%/Vega/` :

| Élément | Contenu |
|---|---|
| `vega.db` (SQLite) | morceaux, tablatures, playlists, étiquettes, favoris, écoutes |
| `covers/` | les pochettes téléchargées |
| `config.json` | `theme`, `currency`, `windowWidth`, `windowHeight`, `closeToTray`, et ta clé API YouTube si tu en as configuré une (elle reste sur ton ordinateur et n'est jamais affichée) |

Tes **fichiers audio ne sont pas copiés** : Vega retient leur emplacement. Si tu les déplaces, associe-les de nouveau. La sauvegarde `.zip` contient la base et les pochettes, pas l'audio.

## Publier une version

Rien à modifier dans `package.json` : **la version est déduite du tag**.

```bash
git tag v1.0.0
git push origin v1.0.0
```

(ou crée une release depuis l'interface GitHub). Le workflow `.github/workflows/release.yml` construit Windows, macOS et Linux en parallèle.

| Système | Fichiers |
|---|---|
| Windows | `.exe` (installeur, x64) et `.msi` (x64) |
| macOS | `.dmg` (Intel x64 et Apple Silicon arm64) |
| Linux | `.AppImage`, `.deb` et `.rpm` (x64) |

Les `*.blockmap` permettent des mises à jour différentielles et les `latest*.yml` indiquent la dernière version : ne pas les supprimer.

- **macOS** : application non signée. Premier lancement : clic droit, Ouvrir ; si macOS affiche « endommagée » : `xattr -cr /Applications/Vega.app`. Pas de mise à jour automatique : Vega ouvre la page de la release.
- **Windows** : les `.msi` ne gèrent pas les mises à jour automatiques ; l'exécutable n'est pas signé (avertissement SmartScreen possible).
- **Linux** : la fermeture en arrière-plan est désactivée par défaut.

## Personnaliser les couleurs

Toute la palette est dans `src/renderer/styles/theme.css` (sombre et clair).

## Raccourcis du mode concert

| Touche | Action |
|---|---|
| Espace | Démarrer / arrêter le défilement |
| ↑ / ↓ | Vitesse du défilement + / − |
| + / − | Taille du texte |
| T / Maj+T | Transposer d'un demi-ton plus bas / plus haut |
| → / ← | Morceau suivant / précédent (setlist) |
| M | Métronome |
| Début, Page ↑ / ↓ | Retour en haut, page précédente / suivante |
| Échap | Quitter |

## Vidéo YouTube : à savoir

- **Clé API (facultative)** : crée-la gratuitement dans la console Google Cloud (active « YouTube Data API v3 », puis crée une clé). Le quota gratuit permet environ 100 recherches par jour. Sans clé, tout fonctionne en collant le lien de la vidéo.
- **Vidéos non lisibles dans Vega** : certaines vidéos (souvent de maisons de disques) interdisent l'intégration. Vega le détecte et propose de les ouvrir dans une fenêtre de l'application.
- **Quitter la fiche arrête la vidéo** (contrairement à l'audio, qui continue dans le lecteur du bas).
- Vega s'identifie auprès de YouTube par l'adresse de son projet GitHub, comme l'exige YouTube pour les applications qui intègrent son lecteur.

## Idées pour la suite

Accordeur par le micro, diagrammes pour d'autres instruments (ukulélé, basse), détection de la tonalité et du tempo d'un fichier audio, mode scène plein écran, import PDF.

## Licence

MIT
