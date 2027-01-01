/** The palace speaks aloud and films clips to share: passwords and keys stay in Orca. */
export function hideSecrets(s) {
  return s
    .replace(/((?:şifre|sifre|parola|password|passwd|passcode|secret|token|api[ _-]?key|anahtar)[^\s:=]*(?:[ \t]+[^\s:=]+){0,3}?[ \t]*[:=][*_]*\s*)[`"'*]*[^\s`"'*),;]+/giu, '$1•••')
    .replace(/\b(?:sk|pk|rk|phc|phx|ghp|gho|github_pat|xox[abp]|AKIA|AIza)[-_A-Za-z0-9]{12,}/g, '•••')
    .replace(/\bBearer\s+\S+/gi, 'Bearer •••')
    .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]+/g, '•••')
}
