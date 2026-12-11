import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '0.13.0:1',
  releaseNotes: {
    en_US:
      'After you save a Continuous Backups target, the wallet is copied to it straight away, and the Continuous Backup health check shows the copy in progress until it finishes.',
    es_ES:
      'Al guardar un destino de las copias continuas, el monedero se copia en él enseguida, y la comprobación de estado Copia continua muestra la copia en curso hasta que termina.',
    de_DE:
      'Nachdem du ein Ziel der kontinuierlichen Backups gespeichert hast, wird die Wallet sofort dorthin kopiert, und die Zustandsprüfung Kontinuierliches Backup zeigt die Kopie als laufend an, bis sie abgeschlossen ist.',
    pl_PL:
      'Po zapisaniu celu kopii ciągłych portfel jest od razu do niego kopiowany, a kontrola stanu Kopia ciągła pokazuje kopiowanie w toku, dopóki się nie zakończy.',
    fr_FR:
      'Après l’enregistrement d’une cible des sauvegardes continues, le portefeuille y est copié aussitôt, et le contrôle Sauvegarde continue indique la copie en cours jusqu’à ce qu’elle se termine.',
  },
  migrations: {
    // barkd before 0.9.1 cannot read BoardV2 checkpoints.
    down: IMPOSSIBLE,
  },
})
