import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '0.14.1:2',
  releaseNotes: {
    en_US: `A restore no longer treats an unreadable shared volume as an empty one.

- Restore waits until this wallet's copy has been read from an enabled shared volume
- After a restore, grant the volume to Bark again. On a new server, choose the volume and its folder again
- The shared volume is mounted for restore only while a restore is waiting, so a NAS going offline does not restart the wallet`,
    es_ES: `Una restauración ya no trata un volumen compartido ilegible como si estuviera vacío.

- La restauración espera hasta haber leído la copia de esta cartera desde un volumen compartido activado
- Después de restaurar, concede de nuevo el volumen a Bark. En un servidor nuevo, elige otra vez el volumen y su carpeta
- El volumen compartido se monta para restaurar solo mientras hay una restauración pendiente, así que si el NAS se desconecta la cartera no se reinicia`,
    de_DE: `Eine Wiederherstellung behandelt ein unlesbares gemeinsames Volume nicht mehr als leer.

- Die Wiederherstellung wartet, bis die Kopie dieser Wallet von einem aktivierten gemeinsamen Volume gelesen wurde
- Gewähre Bark das Volume nach einer Wiederherstellung erneut. Auf einem neuen Server wähle das Volume und seinen Ordner erneut
- Das gemeinsame Volume wird für die Wiederherstellung nur eingehängt, solange eine Wiederherstellung wartet. Geht das NAS offline, startet die Wallet deshalb nicht neu`,
    pl_PL: `Przywracanie nie traktuje już nieczytelnego woluminu współdzielonego jak pustego.

- Przywracanie czeka, aż kopia tego portfela zostanie odczytana z włączonego woluminu współdzielonego
- Po przywróceniu ponownie przyznaj Barkowi dostęp do woluminu. Na nowym serwerze wybierz ponownie wolumin i jego folder
- Wolumin współdzielony jest montowany do przywracania tylko wtedy, gdy przywracanie czeka, więc utrata NAS nie restartuje portfela`,
    fr_FR: `Une restauration ne traite plus un volume partagé illisible comme un volume vide.

- La restauration attend d’avoir lu la copie de ce portefeuille depuis un volume partagé activé
- Après une restauration, accordez à nouveau le volume à Bark. Sur un nouveau serveur, choisissez à nouveau le volume et son dossier
- Le volume partagé n’est monté pour la restauration que pendant qu’une restauration attend, donc une coupure du NAS ne redémarre pas le portefeuille`,
  },
  migrations: {
    // barkd before 0.9.1 cannot read BoardV2 checkpoints.
    down: IMPOSSIBLE,
  },
})
