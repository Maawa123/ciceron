#!/bin/bash
# Envoie Cicéron sur App Store Connect (TestFlight), sans ouvrir Xcode.
# Usage, depuis le dossier du projet :  bash envoi/envoyer-ios.sh
# Il faut : Xcode installé, et ton compte Apple ajouté dans Xcode > Réglages > Comptes (une seule fois).
set -e
cd "$(dirname "$0")/.."
CLES="$HOME/ciceron-cle"; mkdir -p "$CLES"

# Vérifications avant de commencer
if ! xcodebuild -version >/dev/null 2>&1; then
  if [ -d "/Applications/Xcode.app" ]; then
    echo "Xcode est installé mais pas encore choisi. Lance cette ligne (ton mot de passe du Mac sera demandé), puis relance ce script :"
    echo "  sudo xcode-select -s /Applications/Xcode.app/Contents/Developer"
  else
    echo "Il faut d'abord installer Xcode : ouvre l'App Store du Mac, cherche « Xcode », installe-le, ouvre-le une fois, puis relance ce script."
  fi
  exit 1
fi
if ! command -v node >/dev/null 2>&1; then echo "Il faut installer Node.js (nodejs.org, version LTS), puis relancer ce script."; exit 1; fi

EQUIPE=$(cat "$CLES/equipe-apple.txt" 2>/dev/null || true)
until [[ "$EQUIPE" =~ ^[A-Z0-9]{10}$ ]]; do
  echo "Ton identifiant d'équipe Apple : 10 lettres et chiffres en majuscules, par exemple AB12CD34EF"
  echo "(developer.apple.com > Account > Membership details > Team ID). Colle-le puis appuie sur Entrée :"
  read -r EQUIPE; EQUIPE=$(echo "$EQUIPE" | tr -d '[:space:]' | tr a-z A-Z)
done
echo "$EQUIPE" > "$CLES/equipe-apple.txt"
BUILD=$(date +%y%m%d%H%M)

echo "1/4 Préparation de l'appli…"
npm install --silent
npm run --silent assembler
npx cap sync ios

echo "2/4 Fabrication (quelques minutes)…"
rm -rf build/ios && mkdir -p build/ios
xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Release \
  -destination 'generic/platform=iOS' -archivePath build/ios/Ciceron.xcarchive \
  -allowProvisioningUpdates DEVELOPMENT_TEAM="$EQUIPE" CODE_SIGN_STYLE=Automatic \
  CURRENT_PROJECT_VERSION="$BUILD" archive -quiet

echo "3/4 Envoi vers App Store Connect…"
cat > build/ios/options.plist <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>method</key><string>app-store-connect</string>
  <key>destination</key><string>upload</string>
  <key>teamID</key><string>$EQUIPE</string>
  <key>signingStyle</key><string>automatic</string>
</dict></plist>
PLIST
xcodebuild -exportArchive -archivePath build/ios/Ciceron.xcarchive \
  -exportOptionsPlist build/ios/options.plist -exportPath build/ios/export -allowProvisioningUpdates -quiet

echo "4/4 C'est envoyé ! (version $BUILD) Elle apparaît dans TestFlight d'ici 15 à 30 minutes."
