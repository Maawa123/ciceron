# Essayer Cicéron sur ton iPhone (avec ton Mac)

Compte environ 30 à 45 minutes la première fois, surtout à cause des téléchargements.

## 1. Installer les outils (une seule fois)
1. **Xcode** : ouvre l'App Store du Mac, cherche « Xcode », installe-le (c'est gros : prévois du temps). Ouvre-le une fois et accepte ce qu'il propose.
2. **Node.js** : va sur https://nodejs.org, télécharge la version « LTS » et installe-la.
3. **GitHub Desktop** : https://desktop.github.com, installe-le et connecte-toi avec ton compte GitHub.
4. **CocoaPods** : ouvre l'app **Terminal** et colle : `sudo gem install cocoapods` (il te demande le mot de passe du Mac ; rien ne s'affiche quand tu le tapes, c'est normal).

## 2. Récupérer l'appli
1. Dans GitHub Desktop : **File → Clone Repository**, choisis `Maawa123/ciceron`, clique **Clone**.
2. Dans Terminal, colle ces lignes (une par une) :
   ```
   cd ~/Documents/GitHub/ciceron
   npm install
   npm run assembler
   npx cap sync ios
   npx cap open ios
   ```
   Xcode s'ouvre avec le projet.

## 3. L'installer sur ton iPhone
1. Branche ton iPhone au Mac avec un câble. Sur l'iPhone, accepte « Faire confiance à cet ordinateur ».
2. Sur l'iPhone : **Réglages → Confidentialité et sécurité → Mode développeur → activer** (l'iPhone redémarre).
3. Dans Xcode, à gauche, clique sur **App** (l'icône bleue), puis l'onglet **Signing & Capabilities** : dans **Team**, choisis ton compte Apple Developer.
4. En haut de la fenêtre, choisis ton iPhone dans la liste des appareils, puis clique sur le bouton **▶︎**.
5. Cicéron s'installe et s'ouvre sur ton iPhone. 🎉

## Ensuite, à chaque mise à jour
Dans GitHub Desktop : **Fetch origin** puis **Pull**. Puis dans Terminal :
```
cd ~/Documents/GitHub/ciceron
npm run assembler && npx cap sync ios
```
et **▶︎** dans Xcode.

## Pour Android (plus tard)
Installe **Android Studio** (https://developer.android.com/studio), puis `npx cap sync android && npx cap open android`, branche un téléphone Android et clique **▶︎**.
