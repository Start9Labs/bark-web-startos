import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '0.14.1:1',
  releaseNotes: {
    en_US: `Continuous backups can use a StartOS shared volume.

- Grant Bark read/write on the volume, then choose it in Configure Continuous Backups
- An attached drive or a network share counts as an external target. A folder on this server's data drive does not
- The StartOS backup stores which volume was selected. It does not copy the snapshots on that volume`,
    es_ES: `Las copias continuas pueden usar un volumen compartido de StartOS.

- Concede a Bark lectura y escritura sobre el volumen y luego elígelo en Configurar copias continuas
- Un disco conectado o un recurso de red cuenta como destino externo. Una carpeta en el disco de datos de este servidor no
- La copia de StartOS guarda qué volumen se eligió. No copia las instantáneas de ese volumen`,
    de_DE: `Kontinuierliche Backups können ein gemeinsames StartOS-Volume verwenden.

- Gewähre Bark Lese- und Schreibzugriff auf das Volume und wähle es dann unter Kontinuierliche Backups konfigurieren
- Ein angeschlossenes Laufwerk oder eine Netzwerkfreigabe zählt als externes Ziel. Ein Ordner auf dem Datenlaufwerk dieses Servers nicht
- Das StartOS-Backup speichert, welches Volume gewählt wurde. Es kopiert die Snapshots auf diesem Volume nicht`,
    pl_PL: `Kopie ciągłe mogą używać woluminu współdzielonego StartOS.

- Przyznaj Barkowi odczyt i zapis woluminu, a potem wybierz go w Skonfiguruj kopie ciągłe
- Podłączony dysk lub udział sieciowy liczy się jako cel zewnętrzny. Folder na dysku danych tego serwera nie
- Kopia zapasowa StartOS zapisuje, który wolumin wybrano. Nie kopiuje migawek z tego woluminu`,
    fr_FR: `Les sauvegardes continues peuvent utiliser un volume partagé StartOS.

- Accordez à Bark la lecture et l’écriture sur le volume, puis choisissez-le dans Configurer les sauvegardes continues
- Un disque connecté ou un partage réseau compte comme cible externe. Un dossier sur le disque de données de ce serveur ne compte pas
- La sauvegarde StartOS enregistre le volume choisi. Elle ne copie pas les instantanés présents sur ce volume`,
  },
  migrations: {
    // barkd before 0.9.1 cannot read BoardV2 checkpoints.
    down: IMPOSSIBLE,
  },
})
