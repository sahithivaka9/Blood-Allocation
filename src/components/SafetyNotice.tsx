export function SafetyNotice({ emergency = false }: { emergency?: boolean }) {
  return (
    <aside className="notice" aria-label="Important safety information">
      {emergency && <p className="notice-emergency"><strong>Emergency:</strong> contact your hospital now as well. Do not rely only on this website. <a href="tel:112">Call 112</a></p>}
      <p><strong>Always call the blood bank before you travel.</strong> Stock is what each blood bank last reported to e-RaktKosh, the government portal. It can be wrong or already used.</p>
      <p>The blood bank makes the final decision on compatibility, through testing and cross-matching.</p>
    </aside>
  );
}
