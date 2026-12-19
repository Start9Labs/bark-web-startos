import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '0.14.0:0',
  releaseNotes: {
    en_US: `Updated Bark Web to 0.14.0 and barkd to 0.9.3.

- New: the send screen accepts \`lightning:\` URIs, LNURL-pay links and Money Badger QR codes, and an LNURL-pay link takes a message
- Fix: the wallet now gets its new VTXOs from a round it gave up on but the Ark server finished, instead of losing track of the inputs it had spent
- Fix: an interrupted restore from seed resumes on the next sync instead of leaving funds locked until a restart
- Fix: the send screen rejects, and says why, a destination for another Ark server or network and a payment URI whose amount does not match its invoice

[Full release notes](https://gitlab.com/ark-bitcoin/bark-web/-/blob/v0.14.0/CHANGELOG.md)`,
    es_ES: `Bark Web actualizado a 0.14.0 y barkd a 0.9.3.

- Nuevo: la pantalla de envío acepta URI \`lightning:\`, enlaces LNURL-pay y códigos QR de Money Badger, y un enlace LNURL-pay admite un mensaje
- Corrección: el monedero recibe ahora sus nuevos VTXO de una ronda que abandonó pero que el servidor Ark completó, en lugar de perder la pista de las entradas gastadas
- Corrección: una restauración desde la semilla interrumpida se reanuda en la siguiente sincronización en lugar de dejar fondos bloqueados hasta reiniciar
- Corrección: la pantalla de envío rechaza, explicando el motivo, un destino de otro servidor Ark u otra red y un URI de pago cuyo importe no coincide con su factura

[Notas completas](https://gitlab.com/ark-bitcoin/bark-web/-/blob/v0.14.0/CHANGELOG.md)`,
    de_DE: `Bark Web auf 0.14.0 und barkd auf 0.9.3 aktualisiert.

- Neu: Der Sendebildschirm akzeptiert \`lightning:\`-URIs, LNURL-pay-Links und Money-Badger-QR-Codes, und ein LNURL-pay-Link nimmt eine Nachricht an
- Behoben: Die Wallet erhält jetzt ihre neuen VTXOs aus einer Runde, die sie aufgegeben, der Ark-Server aber abgeschlossen hat, statt die ausgegebenen Eingänge aus den Augen zu verlieren
- Behoben: Eine unterbrochene Wiederherstellung aus dem Seed wird bei der nächsten Synchronisierung fortgesetzt, statt Guthaben bis zu einem Neustart gesperrt zu lassen
- Behoben: Der Sendebildschirm lehnt ein Ziel für einen anderen Ark-Server oder ein anderes Netzwerk und eine Zahlungs-URI, deren Betrag nicht zur Rechnung passt, mit Begründung ab

[Vollständige Versionshinweise](https://gitlab.com/ark-bitcoin/bark-web/-/blob/v0.14.0/CHANGELOG.md)`,
    pl_PL: `Zaktualizowano Bark Web do 0.14.0 i barkd do 0.9.3.

- Nowość: ekran wysyłania przyjmuje URI \`lightning:\`, linki LNURL-pay i kody QR Money Badger, a link LNURL-pay przyjmuje wiadomość
- Poprawka: portfel otrzymuje teraz nowe VTXO z rundy, z której zrezygnował, a którą serwer Ark ukończył, zamiast tracić z oczu wydane wejścia
- Poprawka: przerwane przywracanie z frazy seed jest wznawiane przy następnej synchronizacji, zamiast blokować środki do restartu
- Poprawka: ekran wysyłania odrzuca, z podaniem przyczyny, cel dla innego serwera Ark lub innej sieci oraz URI płatności, którego kwota nie zgadza się z fakturą

[Pełne informacje o wydaniu](https://gitlab.com/ark-bitcoin/bark-web/-/blob/v0.14.0/CHANGELOG.md)`,
    fr_FR: `Bark Web mis à jour vers 0.14.0 et barkd vers 0.9.3.

- Nouveau : l’écran d’envoi accepte les URI \`lightning:\`, les liens LNURL-pay et les codes QR Money Badger, et un lien LNURL-pay accepte un message
- Correctif : le portefeuille reçoit désormais ses nouveaux VTXO d’un tour qu’il a abandonné mais que le serveur Ark a terminé, au lieu de perdre la trace des entrées dépensées
- Correctif : une restauration depuis la phrase de récupération interrompue reprend à la synchronisation suivante au lieu de laisser des fonds bloqués jusqu’au redémarrage
- Correctif : l’écran d’envoi refuse, en expliquant pourquoi, une destination d’un autre serveur Ark ou d’un autre réseau et un URI de paiement dont le montant ne correspond pas à sa facture

[Notes de version complètes](https://gitlab.com/ark-bitcoin/bark-web/-/blob/v0.14.0/CHANGELOG.md)`,
  },
  migrations: {
    // barkd before 0.9.1 cannot read BoardV2 checkpoints.
    down: IMPOSSIBLE,
  },
})
