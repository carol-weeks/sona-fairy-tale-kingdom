# SPDX-License-Identifier: AGPL-3.0-or-later
# Sona Fairy Tale Kingdom. Copyright (C) 2026 Carol and Josh (jhdrummer3).
{ lib, stdenv, gjs, gtk3, gobject-introspection, wrapGAppsHook3, gst_all_1, at-spi2-core
, gsettings-desktop-schemas, python3, espeak-ng, procps }:

stdenv.mkDerivation {
  pname = "sona-fairy-tale-kingdom";
  version = "1.0.0";
  src = lib.cleanSource ./.;
  nativeBuildInputs = [ wrapGAppsHook3 gobject-introspection ];
  buildInputs = [ gjs gtk3 at-spi2-core gsettings-desktop-schemas gst_all_1.gstreamer gst_all_1.gst-plugins-base gst_all_1.gst-plugins-good ];
  dontBuild = true;
  installPhase = ''
    runHook preInstall
    d=$out/share/sona-fairy-tale-kingdom
    mkdir -p $d/www $d/linux $out/bin
    cp www/tales.js www/kingdom.js www/sounds.js www/draw.js $d/www/
    cp linux/main.js linux/makesounds.js linux/speak_helper.py linux/app_voices.py $d/linux/
    cat > $out/bin/sona-fairy-tale-kingdom <<SH
    #!${stdenv.shell}
    exec ${gjs}/bin/gjs $d/linux/main.js "\$@"
    SH
    chmod +x $out/bin/sona-fairy-tale-kingdom
    install -Dm644 data/org.sona.FairyTaleKingdom.desktop $out/share/applications/org.sona.FairyTaleKingdom.desktop
    install -Dm644 data/org.sona.FairyTaleKingdom.svg $out/share/icons/hicolor/scalable/apps/org.sona.FairyTaleKingdom.svg
    runHook postInstall
  '';
  preFixup = ''
    gappsWrapperArgs+=(--prefix PATH : ${lib.makeBinPath [ python3 espeak-ng procps gjs ]})
  '';
  meta = {
    description = "Sona Fairy Tale Kingdom: seven fairy tale games with 150 levels each, for blind and sighted kids";
    license = lib.licenses.agpl3Plus;
    mainProgram = "sona-fairy-tale-kingdom";
    platforms = lib.platforms.linux;
  };
}
