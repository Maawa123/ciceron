#!/bin/bash
# Fabrique le fichier .aab de Cicéron pour Google Play, et le pose sur ton Bureau.
# Usage, depuis le dossier du projet :  bash envoi/fabriquer-android.sh
# Il faut : Android Studio installé et ouvert une fois (il installe les outils Android).
set -e
cd "$(dirname "$0")/.."
CLES="$HOME/ciceron-cle"; mkdir -p "$CLES"
# Les outils fournis par Android Studio (Java et le SDK Android), trouvés tout seuls.
[ -z "$ANDROID_HOME" ] && export ANDROID_HOME="$HOME/Library/Android/sdk"
if [ -z "$JAVA_HOME" ] || [ ! -x "$JAVA_HOME/bin/java" ]; then
  JAVA_HOME=""
  for d in "/Applications/Android Studio.app/Contents/jbr/Contents/Home" \
           "/Applications/Android Studio Preview.app/Contents/jbr/Contents/Home" \
           "$HOME/Applications/Android Studio.app/Contents/jbr/Contents/Home"; do
    [ -x "$d/bin/java" ] && { JAVA_HOME="$d"; break; }
  done
  export JAVA_HOME
fi
if [ -z "$JAVA_HOME" ]; then
  echo "Il faut d'abord installer Android Studio (developer.android.com/studio), l'ouvrir une fois et le laisser installer ce qu'il propose. Puis relance ce script."
  exit 1
fi
if [ ! -d "$ANDROID_HOME/platforms" ]; then
  echo "Android Studio est là, mais ses outils Android ne sont pas encore installés : ouvre Android Studio une fois, accepte l'installation proposée, puis relance ce script."
  exit 1
fi
if ! command -v node >/dev/null 2>&1; then echo "Il faut installer Node.js (nodejs.org, version LTS), puis relancer ce script."; exit 1; fi
export PATH="$JAVA_HOME/bin:$PATH"

# La clé de signature : créée une seule fois, rangée hors du projet (dans ~/ciceron-cle).
# GARDE ce dossier et ton mot de passe : sans eux, plus de mise à jour possible sur Google Play.
if [ ! -f "$CLES/ciceron.keystore" ]; then
  echo "Première fois : création de ta clé de signature Android."
  while true; do
    echo "Choisis un mot de passe (6 caractères minimum) et note-le bien. Rien ne s'affiche quand tu tapes, c'est normal :"
    read -rs MDP; echo
    echo "Retape-le pour confirmer :"
    read -rs MDP2; echo
    [ ${#MDP} -ge 6 ] && [ "$MDP" = "$MDP2" ] && break
    echo "Les deux ne sont pas identiques, ou il est trop court. On recommence."
  done
  keytool -genkeypair -v -keystore "$CLES/ciceron.keystore" -alias ciceron -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass "$MDP" -keypass "$MDP" -dname "CN=Ciceron, O=Ciceron, C=FR"
else
  echo "Mot de passe de ta clé Android (rien ne s'affiche quand tu tapes, c'est normal) :"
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
