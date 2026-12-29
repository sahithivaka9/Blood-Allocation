export function SafetyNotice({ emergency = false }: { emergency?: boolean }) {
  return (
    <aside className="notice" aria-label="Important safety information">
      {emergency && <p className="notice-emergency"><strong>Emergency:</strong> contact your hospital now as well. Do not wait for this website. <a href="tel:112">Call 112</a></p>}
      <p><strong>Stock shown here is sample data, not real stock.</strong> Call the blood bank to confirm before you travel.</p>
      <p>The blood bank makes the final decision on compatibility, through testing and cross-matching.</p>
      <p>Blood bank details come from a 2018 government directory and may be out of date.</p>
    </aside>
  );
}
