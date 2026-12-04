#!/bin/bash
# Envoie Cicéron sur App Store Connect (TestFlight), sans ouvrir Xcode.
# Usage, depuis le dossier du projet :  bash envoi/envoyer-ios.sh
# Il faut : Xcode installé, et ton compte Apple ajouté dans Xcode > Réglages > Comptes (une seule fois).
set -e
cd "$(dirname "$0")/.."
CLES="$HOME/ciceron-cle"; mkdir -p "$CLES"
if [ ! -s "$CLES/equipe-apple.txt" ]; then
  echo "Ton identifiant d'équipe Apple (10 caractères, sur developer.apple.com > Account > Membership details) :"
  read -r EQUIPE; echo "$EQUIPE" > "$CLES/equipe-apple.txt"
fi
EQUIPE=$(cat "$CLES/equipe-apple.txt")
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
