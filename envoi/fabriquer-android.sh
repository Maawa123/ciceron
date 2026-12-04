#!/bin/bash
# Fabrique le fichier .aab de Cicéron pour Google Play, et le pose sur ton Bureau.
# Usage, depuis le dossier du projet :  bash envoi/fabriquer-android.sh
# Il faut : Android Studio installé et ouvert une fois (il installe les outils Android).
set -e
cd "$(dirname "$0")/.."
CLES="$HOME/ciceron-cle"; mkdir -p "$CLES"
# Les outils fournis par Android Studio
[ -z "$ANDROID_HOME" ] && export ANDROID_HOME="$HOME/Library/Android/sdk"
if [ -z "$JAVA_HOME" ] && [ -d "/Applications/Android Studio.app/Contents/jbr/Contents/Home" ]; then
  export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
fi
export PATH="$JAVA_HOME/bin:$PATH"

# La clé de signature : créée une seule fois, rangée hors du projet (dans ~/ciceron-cle).
# GARDE ce dossier et ton mot de passe : sans eux, plus de mise à jour possible sur Google Play.
if [ ! -f "$CLES/ciceron.keystore" ]; then
  echo "Première fois : création de ta clé de signature Android."
  echo "Choisis un mot de passe (6 caractères minimum) et note-le bien :"
  read -rs MDP; echo
  keytool -genkeypair -v -keystore "$CLES/ciceron.keystore" -alias ciceron -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass "$MDP" -keypass "$MDP" -dname "CN=Ciceron, O=Ciceron, C=FR"
else
  echo "Mot de passe de ta clé Android :"
  read -rs MDP; echo
fi
VERSION=$(date +%y%m%d%H)

echo "1/3 Préparation de l'appli…"
npm install --silent
npm run --silent assembler
npx cap sync android
echo "sdk.dir=$ANDROID_HOME" > android/local.properties

echo "2/3 Fabrication (quelques minutes la première fois)…"
cd android
bash ./gradlew -q bundleRelease -PciceronVersionCode="$VERSION" \
  -Pandroid.injected.signing.store.file="$CLES/ciceron.keystore" \
  -Pandroid.injected.signing.store.password="$MDP" \
  -Pandroid.injected.signing.key.alias=ciceron \
  -Pandroid.injected.signing.key.password="$MDP"
cd ..

cp android/app/build/outputs/bundle/release/app-release.aab "$HOME/Desktop/ciceron-$VERSION.aab"
echo "3/3 C'est prêt : ciceron-$VERSION.aab est sur ton Bureau. Envoie-le dans Google Play Console."
