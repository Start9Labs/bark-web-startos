import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '0.13.0:0',
  releaseNotes: {
    en_US: `Updates Bark Web to 0.13.0 and the wallet daemon to 0.9.1.

**Upgrade**

This update changes the wallet database and blocks downgrades. Use Bark Web 0.13.0 or later to restore a wallet snapshot taken after updating.

**Security**

- Fixes a vulnerability that let an Ark server make the wallet lose the coins of a delegated refresh.
- The send screen shows a destination as Branta-verified only when Branta verified the address actually being paid.

**Changes**

- The send screen warns when a destination does not match the one its recipient registered with Branta, or when Branta cannot be reached. Sending to a mismatched destination takes a second confirmation.
- VTXOs are refreshed earlier before they expire.
- Discreet mode also hides the balance chart.
- The receive QR code stays fully visible on small screens.
- Settings shows the app version, and reports when deleting the wallet fails.

Full notes: https://gitlab.com/ark-bitcoin/bark-web/-/blob/v0.132.0/CHANGELOG.md • https://gitlab.com/ark-bitcoin/bark/-/releases/bark-0.9.1`,
    es_ES: `Actualiza Bark Web a 0.13.0 y el demonio del monedero a 0.9.1.

**Actualización**

Esta actualización cambia la base de datos del monedero e impide volver a versiones anteriores. Usa Bark Web 0.13.0 o una versión posterior para restaurar una copia del monedero creada después de actualizar.

**Seguridad**

- Corrige una vulnerabilidad que permitía a un servidor Ark hacer que el monedero perdiera las monedas de una renovación delegada.
- La pantalla de envío muestra un destino como verificado por Branta solo cuando Branta verificó la dirección que realmente se paga.

**Cambios**

- La pantalla de envío avisa cuando un destino no coincide con el que su destinatario registró en Branta, o cuando no se puede contactar con Branta. Enviar a un destino que no coincide requiere una segunda confirmación.
- Los VTXO se renuevan antes de que caduquen, con más margen.
- El modo discreto también oculta el gráfico del saldo.
- El código QR de recepción se ve entero en pantallas pequeñas.
- Ajustes muestra la versión de la app e informa cuando no se puede borrar el monedero.

Notas completas: https://gitlab.com/ark-bitcoin/bark-web/-/blob/v0.132.0/CHANGELOG.md • https://gitlab.com/ark-bitcoin/bark/-/releases/bark-0.9.1`,
    de_DE: `Aktualisiert Bark Web auf 0.13.0 und den Wallet-Daemon auf 0.9.1.

**Update**

Das Update ändert die Wallet-Datenbank. Ein Downgrade ist nicht möglich. Für die Wiederherstellung danach erstellter Wallet-Backups ist Bark Web 0.13.0 oder neuer erforderlich.

**Sicherheit**

- Behebt eine Schwachstelle, durch die ein Ark-Server die Wallet die Coins einer delegierten Erneuerung verlieren lassen konnte.
- Der Sendebildschirm zeigt ein Ziel nur dann als von Branta verifiziert, wenn Branta die tatsächlich bezahlte Adresse verifiziert hat.

**Änderungen**

- Der Sendebildschirm warnt, wenn ein Ziel nicht mit dem übereinstimmt, das der Empfänger bei Branta registriert hat, oder wenn Branta nicht erreichbar ist. Das Senden an ein abweichendes Ziel erfordert eine zweite Bestätigung.
- VTXOs werden früher vor ihrem Ablauf erneuert.
- Der diskrete Modus blendet auch das Guthabendiagramm aus.
- Der Empfangs-QR-Code bleibt auf kleinen Bildschirmen vollständig sichtbar.
- Die Einstellungen zeigen die App-Version und melden, wenn das Löschen der Wallet fehlschlägt.

Vollständige Hinweise: https://gitlab.com/ark-bitcoin/bark-web/-/blob/v0.132.0/CHANGELOG.md • https://gitlab.com/ark-bitcoin/bark/-/releases/bark-0.9.1`,
    pl_PL: `Aktualizuje Bark Web do 0.13.0 i demona portfela do 0.9.1.

**Aktualizacja**

Aktualizacja zmienia bazę danych portfela. Nie można wrócić do wcześniejszej wersji. Do przywrócenia kopii portfela utworzonej po aktualizacji użyj Bark Web 0.13.0 lub nowszej wersji.

**Bezpieczeństwo**

- Naprawia lukę, przez którą serwer Ark mógł sprawić, że portfel tracił monety z delegowanego odświeżenia.
- Ekran wysyłki pokazuje cel jako zweryfikowany przez Branta tylko wtedy, gdy Branta zweryfikowała adres, na który faktycznie idzie płatność.

**Zmiany**

- Ekran wysyłki ostrzega, gdy cel nie zgadza się z tym, który odbiorca zarejestrował w Branta, lub gdy Branta jest nieosiągalna. Wysłanie na niezgodny cel wymaga drugiego potwierdzenia.
- VTXO są odświeżane wcześniej przed wygaśnięciem.
- Tryb dyskretny ukrywa też wykres salda.
- Kod QR do odbioru pozostaje w całości widoczny na małych ekranach.
- Ustawienia pokazują wersję aplikacji i informują, gdy usunięcie portfela się nie powiedzie.

Pełne informacje: https://gitlab.com/ark-bitcoin/bark-web/-/blob/v0.132.0/CHANGELOG.md • https://gitlab.com/ark-bitcoin/bark/-/releases/bark-0.9.1`,
    fr_FR: `Met à jour Bark Web vers 0.13.0 et le démon du portefeuille vers 0.9.1.

**Mise à jour**

Cette mise à jour modifie la base de données du portefeuille et empêche de revenir à une version antérieure. Utilisez Bark Web 0.13.0 ou une version plus récente pour restaurer une sauvegarde du portefeuille effectuée après la mise à jour.

**Sécurité**

- Corrige une vulnérabilité qui permettait à un serveur Ark de faire perdre au portefeuille les pièces d'un rafraîchissement délégué.
- L'écran d'envoi n'indique une destination comme vérifiée par Branta que lorsque Branta a vérifié l'adresse réellement payée.

**Changements**

- L'écran d'envoi avertit lorsqu'une destination ne correspond pas à celle que son destinataire a enregistrée auprès de Branta, ou lorsque Branta est injoignable. Envoyer vers une destination non conforme demande une seconde confirmation.
- Les VTXO sont rafraîchis plus tôt avant leur expiration.
- Le mode discret masque aussi le graphique du solde.
- Le code QR de réception reste entièrement visible sur les petits écrans.
- Les paramètres affichent la version de l'application et signalent l'échec de la suppression du portefeuille.

Notes complètes : https://gitlab.com/ark-bitcoin/bark-web/-/blob/v0.132.0/CHANGELOG.md • https://gitlab.com/ark-bitcoin/bark/-/releases/bark-0.9.1`,
  },
  migrations: {
    // barkd before 0.9.1 cannot read BoardV2 checkpoints.
    down: IMPOSSIBLE,
  },
})
