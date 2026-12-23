#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
uuid=clima@rafaelchiareli
data=${XDG_DATA_HOME:-$HOME/.local/share}
dest="$data/gnome-shell/extensions/$uuid"
for tool in gjs gnome-extensions glib-compile-schemas; do
    command -v "$tool" >/dev/null || { echo "Falta instalar $tool. Consulte README.md."; exit 1; }
done
glib-compile-schemas --strict --dry-run schemas
gnome-extensions pack --force --extra-source=weather.js --extra-source=app.js --extra-source=icons.js .
install -d "$dest/schemas" "$data/applications"
install -m644 metadata.json extension.js weather.js icons.js app.js prefs.js "$dest/"
install -m644 schemas/*.xml "$dest/schemas/"
glib-compile-schemas --strict "$dest/schemas"
cat > "$data/applications/io.github.rafaelchiareli.Clima.desktop" <<END
[Desktop Entry]
Type=Application
Name=Clima
Comment=Previsão do tempo com Open-Meteo
Icon=weather-few-clouds-symbolic
Exec=gjs -m "$dest/app.js"
Categories=Utility;
Terminal=false
END
for file in extension.js app.js weather.js icons.js metadata.json; do
    cmp "$file" "$dest/$file"
done
echo "Feche o aplicativo Clima e encerre a sessão do GNOME. Entre novamente para carregar a atualização."
echo "Clima instalado em $dest"
if [[ ${1:-} != --no-enable ]]; then
    if ! gnome-extensions enable "$uuid" || ! gnome-extensions list --enabled | grep -Fxq "$uuid"; then
        echo "Encerre a sessão, entre novamente e execute gnome-extensions enable $uuid"
    fi
fi
