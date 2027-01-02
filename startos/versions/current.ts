import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '0.14.2:0',
  releaseNotes: {
    en_US: `Updated Bark Web to 0.14.2.

- Fix: an on-chain send or an offboard that the Ark server is slow to complete is shown as in progress instead of failed, so you are not prompted to send again and risk paying twice
- Fix: an amount of more than 20 digits is no longer read as 1 sat
- Fix: the menu button opens the navigation at every window width
- QR codes on the receive screen are sharper and easier to scan
- Branta verification now contacts api.branta.pro instead of guardrail.branta.pro. If you filter outgoing traffic, allow the new host

[Full release notes](https://gitlab.com/ark-bitcoin/bark-web/-/blob/v0.14.2/CHANGELOG.md)`,
    es_ES: `Bark Web actualizado a 0.14.2.

- Corrección: un envío on-chain o un offboard que el servidor Ark tarda en completar se muestra como en curso en lugar de fallido, para que no vuelvas a enviarlo y te arriesgues a pagar dos veces
- Corrección: un importe de más de 20 dígitos ya no se interpreta como 1 sat
- Corrección: el botón de menú abre la navegación con cualquier ancho de ventana
- Los códigos QR de la pantalla de recepción son más nítidos y fáciles de escanear
- La verificación de Branta se conecta ahora a api.branta.pro en lugar de guardrail.branta.pro. Si filtras el tráfico saliente, permite el nuevo host

[Notas completas](https://gitlab.com/ark-bitcoin/bark-web/-/blob/v0.14.2/CHANGELOG.md)`,
    de_DE: `Bark Web auf 0.14.2 aktualisiert.

- Behoben: Eine On-Chain-Zahlung oder ein Offboarding, das der Ark-Server nur langsam abschließt, wird als laufend statt als fehlgeschlagen angezeigt, damit Sie nicht erneut senden und womöglich doppelt zahlen
- Behoben: Ein Betrag mit mehr als 20 Ziffern wird nicht mehr als 1 sat gelesen
- Behoben: Die Menütaste öffnet die Navigation bei jeder Fensterbreite
- QR-Codes auf dem Empfangsbildschirm sind schärfer und leichter zu scannen
- Die Branta-Prüfung verbindet sich jetzt mit api.branta.pro statt mit guardrail.branta.pro. Wenn Sie ausgehenden Datenverkehr filtern, erlauben Sie den neuen Host

[Vollständige Versionshinweise](https://gitlab.com/ark-bitcoin/bark-web/-/blob/v0.14.2/CHANGELOG.md)`,
    pl_PL: `Zaktualizowano Bark Web do 0.14.2.

- Poprawka: wysyłka on-chain lub offboarding, które serwer Ark kończy z opóźnieniem, są pokazywane jako trwające, a nie nieudane, dzięki czemu nie wyślesz ich ponownie i nie ryzykujesz podwójnej płatności
- Poprawka: kwota mająca ponad 20 cyfr nie jest już odczytywana jako 1 sat
- Poprawka: przycisk menu otwiera nawigację przy każdej szerokości okna
- Kody QR na ekranie odbioru są ostrzejsze i łatwiejsze do zeskanowania
- Weryfikacja Branta łączy się teraz z api.branta.pro zamiast z guardrail.branta.pro. Jeśli filtrujesz ruch wychodzący, zezwól na nowy host

[Pełne informacje o wydaniu](https://gitlab.com/ark-bitcoin/bark-web/-/blob/v0.14.2/CHANGELOG.md)`,
    fr_FR: `Bark Web mis à jour vers 0.14.2.

- Correctif : un envoi on-chain ou un offboard que le serveur Ark tarde à terminer s’affiche comme en cours au lieu d’échoué, ce qui évite de le renvoyer et de risquer de payer deux fois
- Correctif : un montant de plus de 20 chiffres n’est plus lu comme 1 sat
- Correctif : le bouton de menu ouvre la navigation quelle que soit la largeur de la fenêtre
- Les QR codes de l’écran de réception sont plus nets et plus faciles à scanner
- La vérification Branta contacte désormais api.branta.pro au lieu de guardrail.branta.pro. Si vous filtrez le trafic sortant, autorisez le nouvel hôte

[Notes de version complètes](https://gitlab.com/ark-bitcoin/bark-web/-/blob/v0.14.2/CHANGELOG.md)`,
  },
  migrations: {
    // barkd before 0.9.1 cannot read BoardV2 checkpoints.
    down: IMPOSSIBLE,
  },
})
