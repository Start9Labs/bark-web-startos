import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '0.14.1:0',
  releaseNotes: {
    en_US: `Updated Bark Web to 0.14.1. After updating, reload or close any Bark Wallet browser tabs that were already open.

- Fix: settings, the wallet name, tags, contacts and emergency exit addresses stay in step across browser tabs, instead of an older tab overwriting newer changes
- Fix: an amount typed before the bitcoin price loads keeps its value instead of being read as USD or EUR
- Fix: the dialog asking for an emergency exit address no longer opens right after an exit is claimed

[Full release notes](https://gitlab.com/ark-bitcoin/bark-web/-/blob/v0.14.1/CHANGELOG.md)`,
    es_ES: `Bark Web actualizado a 0.14.1. Después de actualizar, recarga o cierra las pestañas del navegador con Bark Wallet que ya estuvieran abiertas.

- Corrección: los ajustes, el nombre del monedero, las etiquetas, los contactos y las direcciones de salida de emergencia se mantienen sincronizados entre pestañas, en lugar de que una pestaña antigua sobrescriba cambios más recientes
- Corrección: un importe escrito antes de que cargue el precio de bitcoin conserva su valor en lugar de interpretarse como USD o EUR
- Corrección: el diálogo que pide una dirección de salida de emergencia ya no se abre justo después de reclamar una salida

[Notas completas](https://gitlab.com/ark-bitcoin/bark-web/-/blob/v0.14.1/CHANGELOG.md)`,
    de_DE: `Bark Web auf 0.14.1 aktualisiert. Laden Sie nach dem Update bereits geöffnete Browser-Tabs mit Bark Wallet neu oder schließen Sie sie.

- Behoben: Einstellungen, Wallet-Name, Tags, Kontakte und Notausstiegsadressen bleiben zwischen Browser-Tabs synchron, statt dass ein älterer Tab neuere Änderungen überschreibt
- Behoben: Ein Betrag, der vor dem Laden des Bitcoin-Preises eingegeben wird, behält seinen Wert, statt als USD oder EUR gelesen zu werden
- Behoben: Der Dialog, der nach einer Notausstiegsadresse fragt, öffnet sich nicht mehr direkt nach dem Einfordern eines Ausstiegs

[Vollständige Versionshinweise](https://gitlab.com/ark-bitcoin/bark-web/-/blob/v0.14.1/CHANGELOG.md)`,
    pl_PL: `Zaktualizowano Bark Web do 0.14.1. Po aktualizacji odśwież lub zamknij otwarte wcześniej karty przeglądarki z Bark Wallet.

- Poprawka: ustawienia, nazwa portfela, tagi, kontakty i adresy wyjścia awaryjnego pozostają zgodne między kartami przeglądarki, zamiast być nadpisywane przez starszą kartę
- Poprawka: kwota wpisana przed wczytaniem ceny bitcoina zachowuje swoją wartość, zamiast być odczytywana jako USD lub EUR
- Poprawka: okno z prośbą o adres wyjścia awaryjnego nie otwiera się już zaraz po odebraniu środków z wyjścia

[Pełne informacje o wydaniu](https://gitlab.com/ark-bitcoin/bark-web/-/blob/v0.14.1/CHANGELOG.md)`,
    fr_FR: `Bark Web mis à jour vers 0.14.1. Après la mise à jour, rechargez ou fermez les onglets Bark Wallet déjà ouverts dans votre navigateur.

- Correctif : les réglages, le nom du portefeuille, les étiquettes, les contacts et les adresses de sortie d’urgence restent synchronisés entre les onglets, au lieu qu’un ancien onglet écrase des modifications plus récentes
- Correctif : un montant saisi avant le chargement du prix du bitcoin conserve sa valeur au lieu d’être lu en USD ou en EUR
- Correctif : la fenêtre demandant une adresse de sortie d’urgence ne s’ouvre plus juste après la réclamation d’une sortie

[Notes de version complètes](https://gitlab.com/ark-bitcoin/bark-web/-/blob/v0.14.1/CHANGELOG.md)`,
  },
  migrations: {
    // barkd before 0.9.1 cannot read BoardV2 checkpoints.
    down: IMPOSSIBLE,
  },
})
