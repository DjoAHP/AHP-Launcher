/**
 * Nomme l'exécutable « portable » à copier sur une clé USB.
 * La version est intégrée au nom pour reconnaître d'un coup d'œil la build
 * présente sur la clé et éviter d'écraser une version par une autre.
 */
export function portableFileName(version: string): string {
  return `AHP-Launcher-${version}-portable.exe`;
}
