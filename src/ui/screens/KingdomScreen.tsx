/** Bleibt dauerhaft eingehängt; bei `active = false` pausiert die Szene. */
export function KingdomScreen({ active }: { active: boolean }) {
  return <div hidden={!active} />;
}
